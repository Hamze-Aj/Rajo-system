-- Late attendance + Subac on rankings (confirmed 2026-12-24)
--
-- 1. Late attendance: Late = present points - late deduction (10 - 3 = 7 by default).
--    The late deduction is stored in institution_settings next to the present/absent
--    points (those points are not versioned, so the deduction is not either).
--    Late students are treated like present students: they can be assessed, their
--    lessons are required, and they count as attended in attendance rates.
-- 2. rpc_rankings also returns Subac flags so the UI can show "Subac N/A" (not
--    required) and "Subac —" (required but not yet assessed, daily only).
--
-- No existing attendance, assessment or Subac rows are modified.

-- ---------------------------------------------------------------------------
-- 1. Late deduction setting (default 3 points)
-- ---------------------------------------------------------------------------
alter table public.institution_settings
  add column if not exists attendance_late_deduction numeric(6,2) not null default 3
  check (attendance_late_deduction >= 0);

-- ---------------------------------------------------------------------------
-- 2. Attendance trigger: late points, and late -> absent blocked like present -> absent
-- ---------------------------------------------------------------------------
create or replace function public.trg_attendance_before_write_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_present_pts numeric(6,2);
  v_absent_pts numeric(6,2);
  v_late_deduction numeric(6,2);
  v_has_assessments boolean;
  v_is_admin_correction boolean;
begin
  select
    coalesce(s.attendance_present_points, 10),
    coalesce(s.attendance_absent_points, 0),
    coalesce(s.attendance_late_deduction, 3)
  into v_present_pts, v_absent_pts, v_late_deduction
  from public.institution_settings s
  where s.id = 1;

  v_present_pts := coalesce(v_present_pts, 10);
  v_absent_pts := coalesce(v_absent_pts, 0);
  v_late_deduction := coalesce(v_late_deduction, 3);

  if tg_op = 'INSERT' then
    if new.level_at_time is null then
      new.level_at_time := public.student_level_on(new.student_id, new.attendance_date);
    end if;
    if new.recorded_by is null then
      new.recorded_by := (select auth.uid());
    end if;
  else
    -- Prevent switching an attended status (present or late) -> absent if assessments
    -- already exist (unless admin correction). Present <-> late is always allowed.
    if old.status in ('present'::public.attendance_status, 'late'::public.attendance_status)
       and new.status = 'absent'::public.attendance_status then
      select exists (
        select 1 from public.assessments a
        where a.student_id = new.student_id
          and a.assessment_date = new.attendance_date
      ) into v_has_assessments;

      v_is_admin_correction := coalesce(current_setting('app.admin_correction', true), '') = 'true';

      if v_has_assessments and not v_is_admin_correction then
        raise exception 'Cannot mark student absent when assessments already exist for this date; use admin correction'
          using errcode = 'P0001';
      end if;
    end if;

    new.level_at_time := old.level_at_time;
    new.updated_by := coalesce((select auth.uid()), new.updated_by);
  end if;

  if new.status = 'present'::public.attendance_status then
    new.points := v_present_pts;
  elsif new.status = 'late'::public.attendance_status then
    new.points := greatest(0, v_present_pts - v_late_deduction);
  else
    new.points := v_absent_pts;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Rankings: add Subac required / assessed flags (return type changes -> drop)
-- ---------------------------------------------------------------------------
drop function if exists public.rpc_rankings(text, date, text, uuid);

create function public.rpc_rankings(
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
  period_end date,
  subac_required boolean,
  subac_assessed boolean,
  days_late integer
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
  with daily as (
    select
      dp.*,
      public.is_lesson_required_on(dp.level_at_time, 'subac'::public.lesson_type, dp.record_date) as subac_req,
      exists (
        select 1 from public.assessments a
        where a.student_id = dp.student_id
          and a.assessment_date = dp.record_date
          and a.lesson_type = 'subac'::public.lesson_type
      ) as subac_done
    from public.v_student_daily_points dp
    where dp.record_date between v_start and v_end
      and (p_scope = 'overall' or dp.level_at_time = p_level_id)
  ),
  scoped as (
    select
      dp.student_id,
      case when p_scope = 'level' then dp.level_at_time else st.current_level_id end as display_level_id,
      count(*) filter (where dp.attendance_status in ('present'::public.attendance_status, 'late'::public.attendance_status))::integer as days_present,
      count(*) filter (where dp.attendance_status = 'late'::public.attendance_status)::integer as days_late,
      coalesce(sum(dp.attendance_points), 0)::numeric(10,2) as attendance_points,
      coalesce(sum(dp.cashir_points), 0)::numeric(10,2) as cashir_points,
      coalesce(sum(dp.cashir_dambeed_points), 0)::numeric(10,2) as cashir_dambeed_points,
      coalesce(sum(dp.subac_points), 0)::numeric(10,2) as subac_points,
      coalesce(sum(dp.total_points), 0)::numeric(10,2) as total_points,
      coalesce(bool_or(dp.subac_req), false) as subac_required,
      coalesce(bool_or(dp.subac_done and dp.subac_req), false) as subac_assessed
    from daily dp
    join public.students st on st.id = dp.student_id
    group by
      dp.student_id,
      case when p_scope = 'level' then dp.level_at_time else st.current_level_id end
    having v_absent_in_rankings
      or count(*) filter (where dp.attendance_status in ('present'::public.attendance_status, 'late'::public.attendance_status)) > 0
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
    v_end as period_end,
    sc.subac_required,
    sc.subac_assessed,
    sc.days_late
  from scoped sc
  join public.students st on st.id = sc.student_id
  join public.levels lv on lv.id = sc.display_level_id
  order by rank_position asc, sc.total_points desc, st.full_name asc;
end;
$$;

revoke all on function public.rpc_rankings(text, date, text, uuid) from public, anon;
grant execute on function public.rpc_rankings(text, date, text, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Stats: late counts as attended; late counts exposed alongside present/absent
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
      and att.status in ('present'::public.attendance_status, 'late'::public.attendance_status)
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

drop function if exists public.rpc_teacher_activity_week(date);

create function public.rpc_teacher_activity_week(p_anchor_date date default null)
returns table (
  activity_date date,
  day_name text,
  present_students integer,
  absent_students integer,
  late_students integer,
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
      count(*) filter (where att.status = 'late'::public.attendance_status)::integer as late_cnt,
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
      and att.status in ('present'::public.attendance_status, 'late'::public.attendance_status)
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
    coalesce(ad.late_cnt, 0) as late_students,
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
        'late', count(*) filter (where status = 'late'),
        'absent', count(*) filter (where status = 'absent'),
        'total_recorded', count(*),
        'rate_pct', case when count(*) = 0 then null else round((count(*) filter (where status in ('present', 'late')))::numeric / count(*) * 100, 1) end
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

drop function if exists public.rpc_admin_attendance_trend(integer, date);

create function public.rpc_admin_attendance_trend(
  p_days integer default 30,
  p_anchor_date date default null
)
returns table (
  attendance_date date,
  present_count integer,
  absent_count integer,
  late_count integer,
  total_recorded integer,
  rate_pct numeric(5,1),
  is_teaching_day boolean
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_end date := coalesce(p_anchor_date, private.institution_today());
  v_days integer := greatest(1, least(coalesce(p_days, 30), 365));
  v_start date := v_end - (v_days - 1);
  v_teaching_days smallint[];
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view attendance trends' using errcode = '42501';
  end if;

  select coalesce(s.teaching_days, array[6, 7, 1, 2, 3, 4]::smallint[])
    into v_teaching_days
  from public.institution_settings s
  where s.id = 1;
  v_teaching_days := coalesce(v_teaching_days, array[6, 7, 1, 2, 3, 4]::smallint[]);

  return query
  with days as (
    select gs::date as dt
    from generate_series(v_start, v_end, interval '1 day') gs
  ),
  agg as (
    select
      a.attendance_date as dt,
      count(*) filter (where a.status = 'present'::public.attendance_status)::integer as present_cnt,
      count(*) filter (where a.status = 'absent'::public.attendance_status)::integer as absent_cnt,
      count(*) filter (where a.status = 'late'::public.attendance_status)::integer as late_cnt,
      count(*)::integer as total_cnt
    from public.attendance a
    where a.attendance_date between v_start and v_end
    group by a.attendance_date
  )
  select
    d.dt as attendance_date,
    coalesce(ag.present_cnt, 0) as present_count,
    coalesce(ag.absent_cnt, 0) as absent_count,
    coalesce(ag.late_cnt, 0) as late_count,
    coalesce(ag.total_cnt, 0) as total_recorded,
    case
      -- No records, or a non-teaching day: no rate (chart shows a gap, never 0%)
      when coalesce(ag.total_cnt, 0) = 0 then null
      when not (extract(isodow from d.dt)::smallint = any(v_teaching_days)) then null
      else round(((ag.present_cnt + ag.late_cnt)::numeric / ag.total_cnt) * 100, 1)
    end as rate_pct,
    (extract(isodow from d.dt)::smallint = any(v_teaching_days)) as is_teaching_day
  from days d
  left join agg ag on ag.dt = d.dt
  order by d.dt asc;
end;
$$;

drop function if exists public.rpc_admin_level_performance(date, date);

create function public.rpc_admin_level_performance(
  p_from date,
  p_to date
)
returns table (
  level_id uuid,
  level_name text,
  sort_order smallint,
  active_students integer,
  present_count integer,
  absent_count integer,
  late_count integer,
  attendance_rate_pct numeric(5,1),
  total_points numeric(10,2),
  avg_daily_points numeric(8,2),
  cashir_required integer,
  cashir_completed integer,
  cashir_pct numeric(5,1),
  cashir_dambeed_required integer,
  cashir_dambeed_completed integer,
  cashir_dambeed_pct numeric(5,1),
  subac_required integer,
  subac_completed integer,
  subac_pct numeric(5,1)
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view level performance' using errcode = '42501';
  end if;

  return query
  with stu_counts as (
    select s.current_level_id as lvl_id, count(*)::integer as active_cnt
    from public.students s
    where s.status = 'active'::public.student_status
    group by s.current_level_id
  ),
  att_agg as (
    select
      a.level_at_time as lvl_id,
      count(*) filter (where a.status = 'present'::public.attendance_status)::integer as present_cnt,
      count(*) filter (where a.status = 'absent'::public.attendance_status)::integer as absent_cnt,
      count(*) filter (where a.status = 'late'::public.attendance_status)::integer as late_cnt,
      count(*)::integer as total_cnt
    from public.attendance a
    where a.attendance_date between p_from and p_to
    group by a.level_at_time
  ),
  pts_agg as (
    select
      dp.level_at_time as lvl_id,
      coalesce(sum(dp.total_points), 0)::numeric(10,2) as sum_pts,
      case when count(*) = 0 then null else round(avg(dp.total_points), 2)::numeric(8,2) end as avg_pts
    from public.v_student_daily_points dp
    where dp.record_date between p_from and p_to
    group by dp.level_at_time
  ),
  lessons as (
    select unnest(enum_range(null::public.lesson_type)) as lt
  ),
  slots as (
    select
      att.level_at_time as lvl_id,
      lessons.lt,
      public.is_lesson_required_on(att.level_at_time, lessons.lt, att.attendance_date) as is_req,
      (asm.id is not null) as is_done
    from public.attendance att
    cross join lessons
    left join public.assessments asm
      on asm.student_id = att.student_id
     and asm.assessment_date = att.attendance_date
     and asm.lesson_type = lessons.lt
    where att.attendance_date between p_from and p_to
      and att.status in ('present'::public.attendance_status, 'late'::public.attendance_status)
  ),
  comp_agg as (
    select
      sl.lvl_id,
      count(*) filter (where sl.lt = 'cashir' and sl.is_req)::integer as c_req,
      count(*) filter (where sl.lt = 'cashir' and sl.is_req and sl.is_done)::integer as c_done,
      count(*) filter (where sl.lt = 'cashir_dambeed' and sl.is_req)::integer as cd_req,
      count(*) filter (where sl.lt = 'cashir_dambeed' and sl.is_req and sl.is_done)::integer as cd_done,
      count(*) filter (where sl.lt = 'subac' and sl.is_req)::integer as sb_req,
      count(*) filter (where sl.lt = 'subac' and sl.is_req and sl.is_done)::integer as sb_done
    from slots sl
    group by sl.lvl_id
  )
  select
    l.id as level_id,
    l.name as level_name,
    l.sort_order,
    coalesce(sc.active_cnt, 0) as active_students,
    coalesce(aa.present_cnt, 0) as present_count,
    coalesce(aa.absent_cnt, 0) as absent_count,
    coalesce(aa.late_cnt, 0) as late_count,
    case when coalesce(aa.total_cnt, 0) = 0 then null else round(((aa.present_cnt + aa.late_cnt)::numeric / aa.total_cnt) * 100, 1) end as attendance_rate_pct,
    coalesce(pa.sum_pts, 0)::numeric(10,2) as total_points,
    pa.avg_pts as avg_daily_points,
    coalesce(ca.c_req, 0) as cashir_required,
    coalesce(ca.c_done, 0) as cashir_completed,
    case when coalesce(ca.c_req, 0) = 0 then null else round((ca.c_done::numeric / ca.c_req) * 100, 1) end as cashir_pct,
    coalesce(ca.cd_req, 0) as cashir_dambeed_required,
    coalesce(ca.cd_done, 0) as cashir_dambeed_completed,
    case when coalesce(ca.cd_req, 0) = 0 then null else round((ca.cd_done::numeric / ca.cd_req) * 100, 1) end as cashir_dambeed_pct,
    coalesce(ca.sb_req, 0) as subac_required,
    coalesce(ca.sb_done, 0) as subac_completed,
    case when coalesce(ca.sb_req, 0) = 0 then null else round((ca.sb_done::numeric / ca.sb_req) * 100, 1) end as subac_pct
  from public.levels l
  left join stu_counts sc on sc.lvl_id = l.id
  left join att_agg aa on aa.lvl_id = l.id
  left join pts_agg pa on pa.lvl_id = l.id
  left join comp_agg ca on ca.lvl_id = l.id
  where l.is_active = true
  order by l.sort_order asc;
end;
$$;

drop function if exists public.rpc_admin_student_summary(date, date, uuid, integer, integer);

create function public.rpc_admin_student_summary(
  p_from date,
  p_to date,
  p_level_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  student_id uuid,
  student_code text,
  full_name text,
  status public.student_status,
  level_name text,
  present_days integer,
  absent_days integer,
  late_days integer,
  attendance_rate_pct numeric(5,1),
  total_points numeric(10,2),
  avg_daily_points numeric(8,2),
  total_count bigint
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_lim integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_off integer := greatest(0, coalesce(p_offset, 0));
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view student summaries' using errcode = '42501';
  end if;

  return query
  with agg as (
    select
      dp.student_id,
      count(*) filter (where dp.attendance_status = 'present'::public.attendance_status)::integer as present_cnt,
      count(*) filter (where dp.attendance_status = 'absent'::public.attendance_status)::integer as absent_cnt,
      count(*) filter (where dp.attendance_status = 'late'::public.attendance_status)::integer as late_cnt,
      count(*)::integer as total_days,
      coalesce(sum(dp.total_points), 0)::numeric(10,2) as sum_pts,
      case when count(*) = 0 then null else round(avg(dp.total_points), 2)::numeric(8,2) end as avg_pts
    from public.v_student_daily_points dp
    where dp.record_date between p_from and p_to
    group by dp.student_id
  )
  select
    s.id as student_id,
    s.student_code,
    s.full_name,
    s.status,
    l.name as level_name,
    coalesce(ag.present_cnt, 0) as present_days,
    coalesce(ag.absent_cnt, 0) as absent_days,
    coalesce(ag.late_cnt, 0) as late_days,
    case when coalesce(ag.total_days, 0) = 0 then null else round(((ag.present_cnt + ag.late_cnt)::numeric / ag.total_days) * 100, 1) end as attendance_rate_pct,
    coalesce(ag.sum_pts, 0)::numeric(10,2) as total_points,
    ag.avg_pts as avg_daily_points,
    count(*) over()::bigint as total_count
  from public.students s
  join public.levels l on l.id = s.current_level_id
  left join agg ag on ag.student_id = s.id
  where (p_level_id is null or s.current_level_id = p_level_id)
  order by coalesce(ag.sum_pts, 0) desc, s.full_name asc
  limit v_lim
  offset v_off;
end;
$$;

-- Re-apply explicit execute grants for recreated functions (never to PUBLIC or anon)
revoke all on function public.rpc_teacher_activity_week(date) from public, anon;
revoke all on function public.rpc_admin_attendance_trend(integer, date) from public, anon;
revoke all on function public.rpc_admin_level_performance(date, date) from public, anon;
revoke all on function public.rpc_admin_student_summary(date, date, uuid, integer, integer) from public, anon;
grant execute on function public.rpc_teacher_activity_week(date) to authenticated, service_role;
grant execute on function public.rpc_admin_attendance_trend(integer, date) to authenticated, service_role;
grant execute on function public.rpc_admin_level_performance(date, date) to authenticated, service_role;
grant execute on function public.rpc_admin_student_summary(date, date, uuid, integer, integer) to authenticated, service_role;
