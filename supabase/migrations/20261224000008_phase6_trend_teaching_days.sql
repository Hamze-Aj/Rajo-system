-- Phase 6 / Migration 8: attendance trend marks teaching days so charts can show
-- non-teaching days (and days without records) as gaps instead of 0%.

drop function if exists public.rpc_admin_attendance_trend(integer, date);

create function public.rpc_admin_attendance_trend(
  p_days integer default 30,
  p_anchor_date date default null
)
returns table (
  attendance_date date,
  present_count integer,
  absent_count integer,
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
      -- No records, or a non-teaching day: no rate (chart shows a gap, never 0%)
      when coalesce(ag.total_cnt, 0) = 0 then null
      when not (extract(isodow from d.dt)::smallint = any(v_teaching_days)) then null
      else round((ag.present_cnt::numeric / ag.total_cnt) * 100, 1)
    end as rate_pct,
    (extract(isodow from d.dt)::smallint = any(v_teaching_days)) as is_teaching_day
  from days d
  left join agg ag on ag.dt = d.dt
  order by d.dt asc;
end;
$$;

revoke all on function public.rpc_admin_attendance_trend(integer, date) from public, anon;
grant execute on function public.rpc_admin_attendance_trend(integer, date) to authenticated, service_role;
