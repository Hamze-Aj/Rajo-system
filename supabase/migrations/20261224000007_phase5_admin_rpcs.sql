-- Phase 5 / Migration 7: Admin analytics RPCs, paginated reports, staff activity breakdown, and level non-overlap enforcement

-- ---------------------------------------------------------------------------
-- 1. Enforce non-overlapping chapter ranges among active levels in the DB
-- ---------------------------------------------------------------------------
create or replace function public.trg_levels_no_overlap_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_conflict text;
begin
  if new.is_active then
    select l.name into v_conflict
    from public.levels l
    where l.is_active = true
      and l.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and l.min_chapters <= new.max_chapters
      and l.max_chapters >= new.min_chapters
    limit 1;

    if v_conflict is not null then
      raise exception 'Chapter range [%, %] overlaps with active level "%"',
        new.min_chapters, new.max_chapters, v_conflict
        using errcode = '23P01';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_levels_no_overlap on public.levels;
create trigger trg_levels_no_overlap
  before insert or update of min_chapters, max_chapters, is_active
  on public.levels
  for each row
  execute function public.trg_levels_no_overlap_fn();

-- ---------------------------------------------------------------------------
-- 2. Admin 30-day (configurable) attendance trend RPC
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_attendance_trend(
  p_days integer default 30,
  p_anchor_date date default null
)
returns table (
  attendance_date date,
  present_count integer,
  absent_count integer,
  total_recorded integer,
  rate_pct numeric(5,1)
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_end date := coalesce(p_anchor_date, private.institution_today());
  v_days integer := greatest(1, least(coalesce(p_days, 30), 365));
  v_start date := v_end - (v_days - 1);
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view attendance trends' using errcode = '42501';
  end if;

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
      count(*)::integer as total_cnt
    from public.attendance a
    where a.attendance_date between v_start and v_end
    group by a.attendance_date
  )
  select
    d.dt as attendance_date,
    coalesce(ag.present_cnt, 0) as present_count,
    coalesce(ag.absent_cnt, 0) as absent_count,
    coalesce(ag.total_cnt, 0) as total_recorded,
    case
      when coalesce(ag.total_cnt, 0) = 0 then null
      else round((ag.present_cnt::numeric / ag.total_cnt) * 100, 1)
    end as rate_pct
  from days d
  left join agg ag on ag.dt = d.dt
  order by d.dt asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Admin performance by level RPC (preserves historical level_at_time)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_level_performance(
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
      and att.status = 'present'::public.attendance_status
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
    case when coalesce(aa.total_cnt, 0) = 0 then null else round((aa.present_cnt::numeric / aa.total_cnt) * 100, 1) end as attendance_rate_pct,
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

-- ---------------------------------------------------------------------------
-- 4. Admin most improved students RPC (week-over-week average daily points)
--    Returns empty set when not enough multi-week history exists.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_most_improved(
  p_anchor_date date default null,
  p_limit integer default 5
)
returns table (
  student_id uuid,
  student_code text,
  full_name text,
  level_name text,
  current_avg numeric(8,2),
  previous_avg numeric(8,2),
  delta_points numeric(8,2),
  current_days integer,
  previous_days integer
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_date date := coalesce(p_anchor_date, private.institution_today());
  v_cur_start date;
  v_cur_end date;
  v_prev_start date;
  v_prev_end date;
  v_lim integer := greatest(1, least(coalesce(p_limit, 5), 50));
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view improvement rankings' using errcode = '42501';
  end if;

  select wb.week_start, wb.week_end into v_cur_start, v_cur_end from public.week_bounds(v_date) wb;
  select wb.week_start, wb.week_end into v_prev_start, v_prev_end from public.week_bounds(v_cur_start - 1) wb;

  return query
  with cur_w as (
    select
      dp.student_id,
      round(avg(dp.total_points), 2)::numeric(8,2) as avg_pts,
      count(*)::integer as days_cnt
    from public.v_student_daily_points dp
    where dp.record_date between v_cur_start and v_cur_end
      and dp.attendance_status = 'present'::public.attendance_status
    group by dp.student_id
  ),
  prev_w as (
    select
      dp.student_id,
      round(avg(dp.total_points), 2)::numeric(8,2) as avg_pts,
      count(*)::integer as days_cnt
    from public.v_student_daily_points dp
    where dp.record_date between v_prev_start and v_prev_end
      and dp.attendance_status = 'present'::public.attendance_status
    group by dp.student_id
  )
  select
    s.id as student_id,
    s.student_code,
    s.full_name,
    l.name as level_name,
    c.avg_pts as current_avg,
    p.avg_pts as previous_avg,
    round(c.avg_pts - p.avg_pts, 2)::numeric(8,2) as delta_points,
    c.days_cnt as current_days,
    p.days_cnt as previous_days
  from cur_w c
  join prev_w p on p.student_id = c.student_id
  join public.students s on s.id = c.student_id
  join public.levels l on l.id = s.current_level_id
  where c.avg_pts > p.avg_pts
  order by (c.avg_pts - p.avg_pts) desc, c.avg_pts desc
  limit v_lim;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Admin paginated daily records report RPC
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_daily_report(
  p_from date,
  p_to date,
  p_level_id uuid default null,
  p_student_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  record_date date,
  student_id uuid,
  student_code text,
  full_name text,
  level_id uuid,
  level_name text,
  attendance_status public.attendance_status,
  attendance_points numeric(6,2),
  cashir_points numeric(6,2),
  cashir_dambeed_points numeric(6,2),
  subac_points numeric(6,2),
  total_points numeric(8,2),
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
    raise exception 'Only administrators may view daily reports' using errcode = '42501';
  end if;

  return query
  select
    dp.record_date,
    dp.student_id,
    s.student_code,
    s.full_name,
    dp.level_at_time as level_id,
    l.name as level_name,
    dp.attendance_status,
    dp.attendance_points::numeric(6,2),
    dp.cashir_points::numeric(6,2),
    dp.cashir_dambeed_points::numeric(6,2),
    dp.subac_points::numeric(6,2),
    dp.total_points::numeric(8,2),
    count(*) over()::bigint as total_count
  from public.v_student_daily_points dp
  join public.students s on s.id = dp.student_id
  join public.levels l on l.id = dp.level_at_time
  where dp.record_date between p_from and p_to
    and (p_level_id is null or dp.level_at_time = p_level_id)
    and (p_student_id is null or dp.student_id = p_student_id)
  order by dp.record_date desc, s.full_name asc
  limit v_lim
  offset v_off;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Admin paginated per-student report summary RPC
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_student_summary(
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
    case when coalesce(ag.total_days, 0) = 0 then null else round((ag.present_cnt::numeric / ag.total_days) * 100, 1) end as attendance_rate_pct,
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

-- ---------------------------------------------------------------------------
-- 7. Admin per-teacher weekly activity breakdown (by recorded_by)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_teacher_activity_by_staff(
  p_anchor_date date default null
)
returns table (
  profile_id uuid,
  full_name text,
  role public.app_role,
  is_active boolean,
  attendance_days_recorded integer,
  attendance_records_count integer,
  cashir_count integer,
  cashir_dambeed_count integer,
  subac_count integer,
  total_assessments integer,
  last_activity_at timestamptz
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_date date := coalesce(p_anchor_date, private.institution_today());
  v_start date;
  v_end date;
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may view staff activity breakdown' using errcode = '42501';
  end if;

  select wb.week_start, wb.week_end into v_start, v_end from public.week_bounds(v_date) wb;

  return query
  with att_by_staff as (
    select
      att.recorded_by as staff_id,
      count(distinct att.attendance_date)::integer as days_cnt,
      count(*)::integer as rec_cnt,
      max(att.updated_at) as last_at
    from public.attendance att
    where att.attendance_date between v_start and v_end
    group by att.recorded_by
  ),
  asm_by_staff as (
    select
      asm.recorded_by as staff_id,
      count(*) filter (where asm.lesson_type = 'cashir'::public.lesson_type)::integer as c_cnt,
      count(*) filter (where asm.lesson_type = 'cashir_dambeed'::public.lesson_type)::integer as cd_cnt,
      count(*) filter (where asm.lesson_type = 'subac'::public.lesson_type)::integer as sb_cnt,
      count(*)::integer as tot_cnt,
      max(asm.updated_at) as last_at
    from public.assessments asm
    where asm.assessment_date between v_start and v_end
    group by asm.recorded_by
  )
  select
    p.id as profile_id,
    p.full_name,
    p.role,
    p.is_active,
    coalesce(at.days_cnt, 0) as attendance_days_recorded,
    coalesce(at.rec_cnt, 0) as attendance_records_count,
    coalesce(am.c_cnt, 0) as cashir_count,
    coalesce(am.cd_cnt, 0) as cashir_dambeed_count,
    coalesce(am.sb_cnt, 0) as subac_count,
    coalesce(am.tot_cnt, 0) as total_assessments,
    greatest(at.last_at, am.last_at) as last_activity_at
  from public.profiles p
  left join att_by_staff at on at.staff_id = p.id
  left join asm_by_staff am on am.staff_id = p.id
  order by (coalesce(am.tot_cnt, 0) + coalesce(at.rec_cnt, 0)) desc, p.full_name asc;
end;
$$;

-- Explicit execute grants (never to PUBLIC or anon)
revoke all on function public.rpc_admin_attendance_trend(integer, date) from public, anon;
revoke all on function public.rpc_admin_level_performance(date, date) from public, anon;
revoke all on function public.rpc_admin_most_improved(date, integer) from public, anon;
revoke all on function public.rpc_admin_daily_report(date, date, uuid, uuid, integer, integer) from public, anon;
revoke all on function public.rpc_admin_student_summary(date, date, uuid, integer, integer) from public, anon;
revoke all on function public.rpc_teacher_activity_by_staff(date) from public, anon;

grant execute on function public.rpc_admin_attendance_trend(integer, date) to authenticated, service_role;
grant execute on function public.rpc_admin_level_performance(date, date) to authenticated, service_role;
grant execute on function public.rpc_admin_most_improved(date, integer) to authenticated, service_role;
grant execute on function public.rpc_admin_daily_report(date, date, uuid, uuid, integer, integer) to authenticated, service_role;
grant execute on function public.rpc_admin_student_summary(date, date, uuid, integer, integer) to authenticated, service_role;
grant execute on function public.rpc_teacher_activity_by_staff(date) to authenticated, service_role;
