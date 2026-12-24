-- Phase 2 / Migration 4: Views, lesson states, teacher daily board, rankings, completion & teacher activity

-- ---------------------------------------------------------------------------
-- 1. Daily points view (security_invoker = true so caller RLS applies)
--    Note: Non-required lessons may be recorded for notes/tracking, but only
--    required lessons (is_required_at_time = true) contribute to ranked points.
-- ---------------------------------------------------------------------------
create or replace view public.v_student_daily_points
with (security_invoker = true)
as
select
  att.student_id,
  att.attendance_date as record_date,
  att.level_at_time,
  att.status as attendance_status,
  att.points as attendance_points,
  coalesce(sum(a.final_score) filter (where a.lesson_type = 'cashir' and a.is_required_at_time), 0)::numeric(8,2) as cashir_points,
  coalesce(sum(a.final_score) filter (where a.lesson_type = 'cashir_dambeed' and a.is_required_at_time), 0)::numeric(8,2) as cashir_dambeed_points,
  coalesce(sum(a.final_score) filter (where a.lesson_type = 'subac' and a.is_required_at_time), 0)::numeric(8,2) as subac_points,
  (
    att.points
    + coalesce(sum(a.final_score) filter (where a.is_required_at_time), 0)
  )::numeric(8,2) as total_points
from public.attendance att
left join public.assessments a
  on a.student_id = att.student_id
 and a.assessment_date = att.attendance_date
group by
  att.student_id,
  att.attendance_date,
  att.level_at_time,
  att.status,
  att.points;

grant select on public.v_student_daily_points to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Student lesson states for a date (implements the 4 core states + attendance_pending)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_student_lesson_states(p_date date default null)
returns table (
  student_id uuid,
  student_code text,
  full_name text,
  level_id uuid,
  level_name text,
  lesson_type public.lesson_type,
  attendance_status public.attendance_status,
  is_required boolean,
  lesson_state text,
  performance text,
  final_score numeric,
  max_score numeric,
  missed_ayahs smallint,
  deduction numeric
)
language sql
stable
set search_path = ''
as $$
  with d as (
    select coalesce(p_date, private.institution_today()) as dt
  ),
  lessons as (
    select unnest(enum_range(null::public.lesson_type)) as lt
  ),
  base as (
    select
      s.id as student_id,
      s.student_code,
      s.full_name,
      coalesce(att.level_at_time, public.student_level_on(s.id, d.dt)) as level_id,
      lessons.lt as lesson_type,
      att.status as attendance_status,
      a.id as assessment_id,
      a.final_score,
      a.max_score_at_time as max_score,
      a.strong_threshold_at_time as strong_threshold,
      a.missed_ayahs,
      a.deduction,
      public.is_lesson_required_on(
        coalesce(att.level_at_time, public.student_level_on(s.id, d.dt)),
        lessons.lt,
        d.dt
      ) as is_required
    from d
    cross join lessons
    join public.students s on s.status = 'active'::public.student_status
    left join public.attendance att
      on att.student_id = s.id and att.attendance_date = d.dt
    left join public.assessments a
      on a.student_id = s.id and a.assessment_date = d.dt and a.lesson_type = lessons.lt
    where (select private.is_staff())
  )
  select
    b.student_id,
    b.student_code,
    b.full_name,
    b.level_id,
    lv.name as level_name,
    b.lesson_type,
    b.attendance_status,
    b.is_required,
    case
      when b.attendance_status is null then 'attendance_pending'
      when b.attendance_status = 'absent'::public.attendance_status then 'absent'
      when b.assessment_id is not null then 'completed'
      when b.is_required then 'not_assessed'
      else 'not_required'
    end as lesson_state,
    case
      when b.assessment_id is null then null
      when b.final_score >= coalesce(b.strong_threshold, 0) then 'strong'
      else 'weak'
    end as performance,
    b.final_score,
    b.max_score,
    b.missed_ayahs,
    b.deduction
  from base b
  join public.levels lv on lv.id = b.level_id
  order by lv.sort_order, b.full_name, b.lesson_type;
$$;

-- ---------------------------------------------------------------------------
-- 3. Teacher daily board (one RPC per screen; avoids N+1 queries on phones)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_teacher_daily_board(p_date date default null)
returns table (
  student_id uuid,
  student_code text,
  full_name text,
  level_id uuid,
  level_name text,
  level_sort_order smallint,
  attendance_status public.attendance_status,
  attendance_points numeric,
  completed_count integer,
  required_count integer,
  missing_required_count integer,
  daily_points numeric,
  lessons jsonb
)
language sql
stable
set search_path = ''
as $$
  with d as (
    select coalesce(p_date, private.institution_today()) as dt
  ),
  states as (
    select * from public.rpc_student_lesson_states((select dt from d))
  )
  select
    s.id as student_id,
    s.student_code,
    s.full_name,
    lv.id as level_id,
    lv.name as level_name,
    lv.sort_order as level_sort_order,
    att.status as attendance_status,
    coalesce(att.points, 0)::numeric(6,2) as attendance_points,
    count(*) filter (where st.lesson_state = 'completed')::integer as completed_count,
    count(*) filter (where st.is_required)::integer as required_count,
    count(*) filter (where st.lesson_state = 'not_assessed')::integer as missing_required_count,
    coalesce(dp.total_points, 0)::numeric(8,2) as daily_points,
    jsonb_object_agg(
      st.lesson_type::text,
      jsonb_build_object(
        'state', st.lesson_state,
        'performance', st.performance,
        'final_score', st.final_score,
        'max_score', st.max_score,
        'missed_ayahs', st.missed_ayahs,
        'deduction', st.deduction,
        'is_required', st.is_required
      )
    ) as lessons
  from d
  join public.students s on s.status = 'active'::public.student_status
  join states st on st.student_id = s.id
  join public.levels lv on lv.id = st.level_id
  left join public.attendance att
    on att.student_id = s.id and att.attendance_date = d.dt
  left join public.v_student_daily_points dp
    on dp.student_id = s.id and dp.record_date = d.dt
  where (select private.is_staff())
  group by
    s.id, s.student_code, s.full_name,
    lv.id, lv.name, lv.sort_order,
    att.status, att.points, dp.total_points
  order by lv.sort_order, s.full_name;
$$;

-- ---------------------------------------------------------------------------
-- 4. Rankings (daily / weekly / monthly, overall or level-specific, dense_rank ties)
--    Preserves historical level_at_time so promotions never distort past rankings.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_rankings(
  p_period text,
  p_anchor_date date default null,
  p_scope text default 'overall',
  p_level_id uuid default null
)
returns table (
  rank_position bigint,
  student_id uuid,
  student_code text,
  full_name text,
  level_id uuid,
  level_name text,
  days_present integer,
  attendance_points numeric,
  cashir_points numeric,
  cashir_dambeed_points numeric,
  subac_points numeric,
  total_points numeric,
  period_start date,
  period_end date
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_anchor date := coalesce(p_anchor_date, private.institution_today());
  v_start date;
  v_end date;
  v_tie_method text;
  v_absent_in_rankings boolean;
begin
  if not (select private.is_staff()) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;

  if p_period = 'daily' then
    v_start := v_anchor;
    v_end := v_anchor;
  elsif p_period = 'weekly' then
    select wb.week_start, wb.week_end into v_start, v_end from public.week_bounds(v_anchor) wb;
  elsif p_period = 'monthly' then
    select mb.month_start, mb.month_end into v_start, v_end from public.month_bounds(v_anchor) mb;
  else
    raise exception 'Invalid period % (expected daily, weekly, or monthly)', p_period using errcode = '22023';
  end if;

  if p_scope not in ('overall', 'level') then
    raise exception 'Invalid scope % (expected overall or level)', p_scope using errcode = '22023';
  end if;

  if p_scope = 'level' and p_level_id is null then
    raise exception 'p_level_id is required when p_scope = level' using errcode = '22023';
  end if;

  select
    coalesce(s.ranking_tie_method, 'dense_rank'),
    coalesce(s.absent_in_rankings, true)
  into v_tie_method, v_absent_in_rankings
  from public.institution_settings s
  where s.id = 1;

  return query
  with scoped as (
    select
      dp.student_id,
      case when p_scope = 'level' then dp.level_at_time else st.current_level_id end as display_level_id,
      count(*) filter (where dp.attendance_status = 'present'::public.attendance_status)::integer as days_present,
      coalesce(sum(dp.attendance_points), 0)::numeric(10,2) as attendance_points,
      coalesce(sum(dp.cashir_points), 0)::numeric(10,2) as cashir_points,
      coalesce(sum(dp.cashir_dambeed_points), 0)::numeric(10,2) as cashir_dambeed_points,
      coalesce(sum(dp.subac_points), 0)::numeric(10,2) as subac_points,
      coalesce(sum(dp.total_points), 0)::numeric(10,2) as total_points
    from public.v_student_daily_points dp
    join public.students st on st.id = dp.student_id
    where dp.record_date between v_start and v_end
      and (p_scope = 'overall' or dp.level_at_time = p_level_id)
    group by
      dp.student_id,
      case when p_scope = 'level' then dp.level_at_time else st.current_level_id end
    having v_absent_in_rankings or count(*) filter (where dp.attendance_status = 'present'::public.attendance_status) > 0
  )
  select
    case
      when v_tie_method = 'rank' then rank() over (order by sc.total_points desc)
      else dense_rank() over (order by sc.total_points desc)
    end as rank_position,
    st.id as student_id,
    st.student_code,
    st.full_name,
    lv.id as level_id,
    lv.name as level_name,
    sc.days_present,
    sc.attendance_points,
    sc.cashir_points,
    sc.cashir_dambeed_points,
    sc.subac_points,
    sc.total_points,
    v_start as period_start,
    v_end as period_end
  from scoped sc
  join public.students st on st.id = sc.student_id
  join public.levels lv on lv.id = sc.display_level_id
  order by rank_position asc, sc.total_points desc, st.full_name asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Lesson completion statistics (returns NULL pct -> N/A when required = 0)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_lesson_completion(
  p_from date,
  p_to date,
  p_group_by text default 'lesson'
)
returns table (
  group_key text,
  lesson_type public.lesson_type,
  required_count integer,
  completed_count integer,
  missing_count integer,
  completion_pct numeric
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (select private.is_staff()) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;

  if p_group_by not in ('lesson', 'day', 'level') then
    raise exception 'Invalid p_group_by % (expected lesson, day, or level)', p_group_by using errcode = '22023';
  end if;

  return query
  with lessons as (
    select unnest(enum_range(null::public.lesson_type)) as lt
  ),
  slots as (
    select
      att.attendance_date,
      att.level_at_time,
      lv.name as level_name,
      lessons.lt as lesson_type,
      public.is_lesson_required_on(att.level_at_time, lessons.lt, att.attendance_date) as is_req,
      (a.id is not null) as is_done
    from public.attendance att
    join public.levels lv on lv.id = att.level_at_time
    cross join lessons
    left join public.assessments a
      on a.student_id = att.student_id
     and a.assessment_date = att.attendance_date
     and a.lesson_type = lessons.lt
    where att.attendance_date between p_from and p_to
      and att.status = 'present'::public.attendance_status
  ),
  grouped as (
    select
      case
        when p_group_by = 'day' then to_char(slots.attendance_date, 'YYYY-MM-DD')
        when p_group_by = 'level' then slots.level_name
        else 'all'
      end as grp,
      slots.lesson_type,
      count(*) filter (where slots.is_req)::integer as req_cnt,
      count(*) filter (where slots.is_req and slots.is_done)::integer as done_cnt
    from slots
    group by 1, 2
  )
  select
    g.grp as group_key,
    g.lesson_type,
    g.req_cnt as required_count,
    g.done_cnt as completed_count,
    (g.req_cnt - g.done_cnt)::integer as missing_count,
    case
      when g.req_cnt = 0 then null
      else round((g.done_cnt::numeric / g.req_cnt::numeric) * 100, 1)
    end as completion_pct
  from grouped g
  order by g.grp, g.lesson_type;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Teacher activity weekly summary (N/A when Subac not required, never 0%)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_teacher_activity_week(p_anchor_date date default null)
returns table (
  activity_date date,
  day_name text,
  present_students integer,
  absent_students integer,
  present_students_assessed integer,
  cashir_required integer,
  cashir_completed integer,
  cashir_pct numeric,
  cashir_dambeed_required integer,
  cashir_dambeed_completed integer,
  cashir_dambeed_pct numeric,
  subac_required integer,
  subac_completed integer,
  subac_pct numeric,
  missing_required_assessments integer,
  last_entry_at timestamptz
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_anchor date := coalesce(p_anchor_date, private.institution_today());
  v_start date;
  v_end date;
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view teacher activity monitoring' using errcode = '42501';
  end if;

  select wb.week_start, wb.week_end into v_start, v_end from public.week_bounds(v_anchor) wb;

  return query
  with days as (
    select gs::date as dt
    from generate_series(v_start, v_end, interval '1 day') gs
  ),
  att_day as (
    select
      att.attendance_date as dt,
      count(*) filter (where att.status = 'present'::public.attendance_status)::integer as present_cnt,
      count(*) filter (where att.status = 'absent'::public.attendance_status)::integer as absent_cnt,
      max(att.updated_at) as att_last
    from public.attendance att
    where att.attendance_date between v_start and v_end
    group by att.attendance_date
  ),
  lessons as (
    select unnest(enum_range(null::public.lesson_type)) as lt
  ),
  slots as (
    select
      att.attendance_date as dt,
      att.student_id,
      lessons.lt,
      public.is_lesson_required_on(att.level_at_time, lessons.lt, att.attendance_date) as is_req,
      (a.id is not null) as is_done,
      a.updated_at as a_updated
    from public.attendance att
    cross join lessons
    left join public.assessments a
      on a.student_id = att.student_id
     and a.assessment_date = att.attendance_date
     and a.lesson_type = lessons.lt
    where att.attendance_date between v_start and v_end
      and att.status = 'present'::public.attendance_status
  ),
  slot_agg as (
    select
      s.dt,
      count(distinct s.student_id) filter (where s.is_done)::integer as assessed_students,
      count(*) filter (where s.lt = 'cashir' and s.is_req)::integer as c_req,
      count(*) filter (where s.lt = 'cashir' and s.is_req and s.is_done)::integer as c_done,
      count(*) filter (where s.lt = 'cashir_dambeed' and s.is_req)::integer as cd_req,
      count(*) filter (where s.lt = 'cashir_dambeed' and s.is_req and s.is_done)::integer as cd_done,
      count(*) filter (where s.lt = 'subac' and s.is_req)::integer as sb_req,
      count(*) filter (where s.lt = 'subac' and s.is_req and s.is_done)::integer as sb_done,
      count(*) filter (where s.is_req and not s.is_done)::integer as missing_req,
      max(s.a_updated) as a_last
    from slots s
    group by s.dt
  )
  select
    d.dt as activity_date,
    trim(to_char(d.dt, 'Day')) as day_name,
    coalesce(ad.present_cnt, 0) as present_students,
    coalesce(ad.absent_cnt, 0) as absent_students,
    coalesce(sa.assessed_students, 0) as present_students_assessed,
    coalesce(sa.c_req, 0) as cashir_required,
    coalesce(sa.c_done, 0) as cashir_completed,
    case when coalesce(sa.c_req, 0) = 0 then null else round((sa.c_done::numeric / sa.c_req) * 100, 1) end as cashir_pct,
    coalesce(sa.cd_req, 0) as cashir_dambeed_required,
    coalesce(sa.cd_done, 0) as cashir_dambeed_completed,
    case when coalesce(sa.cd_req, 0) = 0 then null else round((sa.cd_done::numeric / sa.cd_req) * 100, 1) end as cashir_dambeed_pct,
    coalesce(sa.sb_req, 0) as subac_required,
    coalesce(sa.sb_done, 0) as subac_completed,
    case when coalesce(sa.sb_req, 0) = 0 then null else round((sa.sb_done::numeric / sa.sb_req) * 100, 1) end as subac_pct,
    coalesce(sa.missing_req, 0) as missing_required_assessments,
    greatest(ad.att_last, sa.a_last) as last_entry_at
  from days d
  left join att_day ad on ad.dt = d.dt
  left join slot_agg sa on sa.dt = d.dt
  order by d.dt;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Admin overview dashboard RPC (all aggregations in SQL)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_overview(p_date date default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_date date := coalesce(p_date, private.institution_today());
  v_w_start date;
  v_w_end date;
  v_m_start date;
  v_m_end date;
  v_result jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view institutional overview' using errcode = '42501';
  end if;

  select wb.week_start, wb.week_end into v_w_start, v_w_end from public.week_bounds(v_date) wb;
  select mb.month_start, mb.month_end into v_m_start, v_m_end from public.month_bounds(v_date) mb;

  select jsonb_build_object(
    'date', v_date,
    'students', (
      select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where status = 'active'),
        'inactive', count(*) filter (where status = 'inactive'),
        'graduated', count(*) filter (where status = 'graduated'),
        'suspended', count(*) filter (where status = 'suspended')
      )
      from public.students
    ),
    'attendance_today', (
      select jsonb_build_object(
        'present', count(*) filter (where status = 'present'),
        'absent', count(*) filter (where status = 'absent'),
        'total_recorded', count(*),
        'rate_pct', case when count(*) = 0 then null else round((count(*) filter (where status = 'present'))::numeric / count(*) * 100, 1) end
      )
      from public.attendance
      where attendance_date = v_date
    ),
    'points', jsonb_build_object(
      'daily', (select coalesce(sum(total_points), 0) from public.v_student_daily_points where record_date = v_date),
      'weekly', (select coalesce(sum(total_points), 0) from public.v_student_daily_points where record_date between v_w_start and v_w_end),
      'monthly', (select coalesce(sum(total_points), 0) from public.v_student_daily_points where record_date between v_m_start and v_m_end)
    ),
    'completion_today', (
      select coalesce(jsonb_agg(to_jsonb(lc)), '[]'::jsonb)
      from public.rpc_lesson_completion(v_date, v_date, 'lesson') lc
    ),
    'top_students_week', (
      select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb)
      from (select * from public.rpc_rankings('weekly', v_date, 'overall', null) limit 5) r
    )
  ) into v_result;

  return v_result;
end;
$$;

-- Explicit execute grants (never to PUBLIC or anon)
revoke all on function public.rpc_student_lesson_states(date) from public, anon;
revoke all on function public.rpc_teacher_daily_board(date) from public, anon;
revoke all on function public.rpc_rankings(text, date, text, uuid) from public, anon;
revoke all on function public.rpc_lesson_completion(date, date, text) from public, anon;
revoke all on function public.rpc_teacher_activity_week(date) from public, anon;
revoke all on function public.rpc_admin_overview(date) from public, anon;

grant execute on function public.rpc_student_lesson_states(date) to authenticated, service_role;
grant execute on function public.rpc_teacher_daily_board(date) to authenticated, service_role;
grant execute on function public.rpc_rankings(text, date, text, uuid) to authenticated, service_role;
grant execute on function public.rpc_lesson_completion(date, date, text) to authenticated, service_role;
grant execute on function public.rpc_teacher_activity_week(date) to authenticated, service_role;
grant execute on function public.rpc_admin_overview(date) to authenticated, service_role;
