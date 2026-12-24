-- Phase 2 / Migration 3: Calendar helpers, rule resolution, scoring triggers, transactional RPCs

-- ---------------------------------------------------------------------------
-- 1. Calendar helpers (institution timezone & configurable week start)
-- ---------------------------------------------------------------------------
create or replace function public.institution_today()
returns date
language sql
stable
set search_path = ''
as $$
  select private.institution_today();
$$;

create or replace function public.week_bounds(p_date date)
returns table (week_start date, week_end date)
language sql
stable
set search_path = ''
as $$
  with cfg as (
    select coalesce((select week_start_day from public.institution_settings where id = 1), 6)::int as ws
  ),
  calc as (
    select
      p_date - (((extract(isodow from p_date)::int - cfg.ws + 7) % 7)) as w_start
    from cfg
  )
  select w_start as week_start, (w_start + 6) as week_end
  from calc;
$$;

create or replace function public.month_bounds(p_date date)
returns table (month_start date, month_end date)
language sql
stable
set search_path = ''
as $$
  select
    date_trunc('month', p_date)::date as month_start,
    (date_trunc('month', p_date) + interval '1 month - 1 day')::date as month_end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Effective-dated config & level resolution helpers
-- ---------------------------------------------------------------------------
create or replace function public.get_scoring_rule(
  p_lesson_type public.lesson_type,
  p_date date
)
returns public.scoring_rules
language sql
stable
set search_path = ''
as $$
  select sr.*
  from public.scoring_rules sr
  where sr.lesson_type = p_lesson_type
    and sr.effective_from <= p_date
  order by sr.effective_from desc, sr.version desc
  limit 1;
$$;

create or replace function public.get_lesson_requirement(
  p_level_id uuid,
  p_lesson_type public.lesson_type,
  p_date date
)
returns public.lesson_requirements
language sql
stable
set search_path = ''
as $$
  select lr.*
  from public.lesson_requirements lr
  where lr.lesson_type = p_lesson_type
    and (lr.level_id = p_level_id or lr.level_id is null)
    and lr.effective_from <= p_date
  order by
    (lr.level_id is not null) desc,
    lr.effective_from desc
  limit 1;
$$;

create or replace function public.is_lesson_required_on(
  p_level_id uuid,
  p_lesson_type public.lesson_type,
  p_date date
)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_teaching_days smallint[];
  v_dow smallint;
  v_req public.lesson_requirements;
begin
  select coalesce(s.teaching_days, array[6, 7, 1, 2, 3, 4]::smallint[])
    into v_teaching_days
  from public.institution_settings s
  where s.id = 1;

  v_dow := extract(isodow from p_date)::smallint;

  if not (v_dow = any(v_teaching_days)) then
    return false;
  end if;

  v_req := public.get_lesson_requirement(p_level_id, p_lesson_type, p_date);

  if v_req.id is null or v_req.mode = 'not_required'::public.requirement_mode then
    return false;
  elsif v_req.mode = 'daily'::public.requirement_mode then
    return true;
  elsif v_req.mode = 'weekdays'::public.requirement_mode then
    return v_dow = any(v_req.weekdays);
  elsif v_req.mode = 'weekly_target'::public.requirement_mode then
    if v_req.weekdays is not null and array_length(v_req.weekdays, 1) > 0 then
      return v_dow = any(v_req.weekdays);
    end if;
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.student_level_on(
  p_student_id uuid,
  p_date date
)
returns uuid
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select h.to_level_id
      from public.student_level_history h
      where h.student_id = p_student_id
        and h.status = 'approved'::public.promotion_status
        and h.effective_date <= p_date
      order by h.effective_date desc, h.created_at desc
      limit 1
    ),
    (
      select s.current_level_id
      from public.students s
      where s.id = p_student_id
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Attendance & Assessment scoring triggers
-- ---------------------------------------------------------------------------
create or replace function public.trg_attendance_before_write_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_present_pts numeric(6,2);
  v_absent_pts numeric(6,2);
  v_has_assessments boolean;
  v_is_admin_correction boolean;
begin
  select
    coalesce(s.attendance_present_points, 10),
    coalesce(s.attendance_absent_points, 0)
  into v_present_pts, v_absent_pts
  from public.institution_settings s
  where s.id = 1;

  if tg_op = 'INSERT' then
    if new.level_at_time is null then
      new.level_at_time := public.student_level_on(new.student_id, new.attendance_date);
    end if;
    if new.recorded_by is null then
      new.recorded_by := (select auth.uid());
    end if;
  else
    -- Prevent switching present -> absent if assessments already exist (unless admin correction)
    if old.status = 'present'::public.attendance_status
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
  else
    new.points := v_absent_pts;
  end if;

  return new;
end;
$$;

create trigger trg_attendance_before_write
  before insert or update on public.attendance
  for each row execute function public.trg_attendance_before_write_fn();

create or replace function public.trg_assessments_before_write_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_att public.attendance;
  v_rule public.scoring_rules;
  v_is_admin_correction boolean;
  v_subac_score numeric(6,2);
begin
  v_is_admin_correction := coalesce(current_setting('app.admin_correction', true), '') = 'true';

  select a.* into v_att
  from public.attendance a
  where a.student_id = new.student_id
    and a.attendance_date = new.assessment_date;

  if v_att.id is null then
    raise exception 'Attendance must be recorded before assessing student % on %', new.student_id, new.assessment_date
      using errcode = 'P0001';
  end if;

  if v_att.status = 'absent'::public.attendance_status and not v_is_admin_correction then
    raise exception 'Absent students cannot receive lesson assessments unless an administrator authorizes a correction'
      using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    new.level_at_time := v_att.level_at_time;
    if new.recorded_by is null then
      new.recorded_by := (select auth.uid());
    end if;
  else
    new.level_at_time := old.level_at_time;
    new.updated_by := coalesce((select auth.uid()), new.updated_by);
  end if;

  v_rule := public.get_scoring_rule(new.lesson_type, new.assessment_date);
  if v_rule.id is null then
    raise exception 'No scoring rule configured for lesson % on %', new.lesson_type, new.assessment_date
      using errcode = 'P0001';
  end if;

  new.scoring_rule_version := v_rule.version;
  new.is_required_at_time := public.is_lesson_required_on(new.level_at_time, new.lesson_type, new.assessment_date);

  if new.lesson_type in ('cashir'::public.lesson_type, 'cashir_dambeed'::public.lesson_type) then
    if new.raw_score is null or new.raw_score < v_rule.min_score or new.raw_score > v_rule.max_score then
      raise exception 'Score % is outside the configured range [%, %] for %',
        new.raw_score, v_rule.min_score, v_rule.max_score, new.lesson_type
        using errcode = '22003';
    end if;

    new.deduction := null;
    new.final_score := new.raw_score;
    new.max_score_at_time := v_rule.max_score;
    new.strong_threshold_at_time := coalesce(v_rule.strong_threshold, round(v_rule.max_score * 0.70, 2));
  else
    -- Subac: daily starting score minus (missed_ayahs * deduction_per_ayah), clamped at floor if configured
    if new.missed_ayahs is null or new.missed_ayahs < 0 then
      raise exception 'missed_ayahs must be >= 0 for Subac'
        using errcode = '22003';
    end if;

    new.deduction := new.missed_ayahs * v_rule.subac_deduction_per_ayah;
    v_subac_score := v_rule.subac_starting_score - new.deduction;
    if v_rule.subac_floor is not null then
      v_subac_score := greatest(v_rule.subac_floor, v_subac_score);
    end if;

    new.final_score := v_subac_score;
    new.max_score_at_time := v_rule.subac_starting_score;
    new.strong_threshold_at_time := coalesce(v_rule.strong_threshold, round(v_rule.subac_starting_score * 0.70, 2));
  end if;

  return new;
end;
$$;

create trigger trg_assessments_before_write
  before insert or update on public.assessments
  for each row execute function public.trg_assessments_before_write_fn();

-- ---------------------------------------------------------------------------
-- 4. Transactional write RPCs
-- ---------------------------------------------------------------------------

-- Bulk save attendance for a date (atomic)
create or replace function public.rpc_save_attendance(
  p_date date,
  p_entries jsonb
)
returns setof public.attendance
language plpgsql
set search_path = ''
as $$
declare
  v_entry jsonb;
  v_student_id uuid;
  v_status public.attendance_status;
  v_actor uuid := (select auth.uid());
begin
  if not (select private.is_staff()) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array' then
    raise exception 'p_entries must be a JSON array' using errcode = '22023';
  end if;

  for v_entry in select * from jsonb_array_elements(p_entries)
  loop
    v_student_id := (v_entry ->> 'student_id')::uuid;
    v_status := (v_entry ->> 'status')::public.attendance_status;

    insert into public.attendance (student_id, attendance_date, status, level_at_time, recorded_by)
    values (
      v_student_id,
      p_date,
      v_status,
      public.student_level_on(v_student_id, p_date),
      v_actor
    )
    on conflict (student_id, attendance_date)
    do update set
      status = excluded.status,
      updated_by = v_actor;
  end loop;

  return query
    select a.*
    from public.attendance a
    where a.attendance_date = p_date
    order by a.created_at;
end;
$$;

-- Save (upsert) a single lesson assessment (Cashir, Cashir Dambeed, or direct Subac total)
create or replace function public.rpc_save_assessment(
  p_student_id uuid,
  p_date date,
  p_lesson_type public.lesson_type,
  p_raw_score numeric default null,
  p_missed_ayahs smallint default null,
  p_note text default null
)
returns public.assessments
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.assessments;
begin
  if not (select private.is_staff()) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;

  insert into public.assessments (
    student_id, assessment_date, lesson_type,
    raw_score, missed_ayahs, note, recorded_by
  )
  values (
    p_student_id, p_date, p_lesson_type,
    p_raw_score, p_missed_ayahs, p_note, v_actor
  )
  on conflict (student_id, assessment_date, lesson_type)
  do update set
    raw_score = excluded.raw_score,
    missed_ayahs = excluded.missed_ayahs,
    note = coalesce(excluded.note, public.assessments.note),
    updated_by = v_actor
  returning * into v_row;

  return v_row;
end;
$$;

-- Record a Subac entry cumulatively against the student's same-day Subac starting score (default 100)
create or replace function public.rpc_record_subac_entry(
  p_student_id uuid,
  p_date date,
  p_missed_ayahs smallint,
  p_note text default null
)
returns public.assessments
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_assessment public.assessments;
  v_total_missed integer;
begin
  if not (select private.is_staff()) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;

  if p_missed_ayahs is null or p_missed_ayahs < 0 then
    raise exception 'missed_ayahs must be >= 0' using errcode = '22003';
  end if;

  -- Ensure parent daily Subac assessment row exists
  select a.* into v_assessment
  from public.assessments a
  where a.student_id = p_student_id
    and a.assessment_date = p_date
    and a.lesson_type = 'subac'::public.lesson_type
  for update;

  if v_assessment.id is null then
    insert into public.assessments (
      student_id, assessment_date, lesson_type,
      missed_ayahs, note, recorded_by
    )
    values (
      p_student_id, p_date, 'subac'::public.lesson_type,
      p_missed_ayahs, p_note, v_actor
    )
    returning * into v_assessment;

    insert into public.subac_entries (assessment_id, missed_ayahs, note, recorded_by)
    values (v_assessment.id, p_missed_ayahs, p_note, v_actor);
  else
    insert into public.subac_entries (assessment_id, missed_ayahs, note, recorded_by)
    values (v_assessment.id, p_missed_ayahs, p_note, v_actor);

    select coalesce(sum(se.missed_ayahs), 0) into v_total_missed
    from public.subac_entries se
    where se.assessment_id = v_assessment.id;

    update public.assessments
    set
      missed_ayahs = v_total_missed::smallint,
      note = coalesce(p_note, note),
      updated_by = v_actor
    where id = v_assessment.id
    returning * into v_assessment;
  end if;

  return v_assessment;
end;
$$;

-- Promote (or admin-only demote) a student atomically, preserving historical level_at_time
create or replace function public.rpc_promote_student(
  p_student_id uuid,
  p_to_level_id uuid,
  p_effective_date date default null,
  p_note text default null
)
returns public.student_level_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_student public.students;
  v_from_order smallint;
  v_to_order smallint;
  v_eff_date date;
  v_history public.student_level_history;
begin
  if not (select private.is_staff()) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;

  select * into v_student
  from public.students
  where id = p_student_id
  for update;

  if v_student.id is null then
    raise exception 'Student not found' using errcode = 'P0002';
  end if;

  if v_student.current_level_id = p_to_level_id then
    raise exception 'Student is already in the target level' using errcode = 'P0001';
  end if;

  select sort_order into v_from_order from public.levels where id = v_student.current_level_id;
  select sort_order into v_to_order from public.levels where id = p_to_level_id and is_active = true;

  if v_to_order is null then
    raise exception 'Target level not found or inactive' using errcode = 'P0002';
  end if;

  -- Upward promotions: any active teacher or admin. Downward demotions: admin-only.
  if v_to_order < v_from_order and not (select private.is_admin()) then
    raise exception 'Only administrators may demote a student to a lower level'
      using errcode = '42501';
  end if;

  v_eff_date := coalesce(p_effective_date, private.institution_today());

  insert into public.student_level_history (
    student_id, from_level_id, to_level_id, effective_date,
    status, requested_by, approved_by, approved_at, note
  )
  values (
    p_student_id, v_student.current_level_id, p_to_level_id, v_eff_date,
    'approved'::public.promotion_status, v_actor, v_actor, now(), p_note
  )
  returning * into v_history;

  update public.students
  set current_level_id = p_to_level_id
  where id = p_student_id;

  return v_history;
end;
$$;

-- Admin-only attendance correction (allows changing present->absent with optional assessment cleanup)
create or replace function public.rpc_admin_correct_attendance(
  p_student_id uuid,
  p_date date,
  p_new_status public.attendance_status,
  p_delete_assessments boolean default true
)
returns public.attendance
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.attendance;
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may perform attendance corrections' using errcode = '42501';
  end if;

  perform set_config('app.admin_correction', 'true', true);

  if p_new_status = 'absent'::public.attendance_status and p_delete_assessments then
    delete from public.assessments
    where student_id = p_student_id
      and assessment_date = p_date;
  end if;

  insert into public.attendance (student_id, attendance_date, status, level_at_time, recorded_by)
  values (p_student_id, p_date, p_new_status, public.student_level_on(p_student_id, p_date), v_actor)
  on conflict (student_id, attendance_date)
  do update set
    status = excluded.status,
    updated_by = v_actor
  returning * into v_row;

  return v_row;
end;
$$;

-- Admin-only confirmed student hard delete (cascades to attendance, assessments, subac_entries, level_history)
create or replace function public.rpc_admin_delete_student(
  p_student_id uuid,
  p_confirm_student_code text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may delete students' using errcode = '42501';
  end if;

  select student_code into v_code
  from public.students
  where id = p_student_id;

  if v_code is null then
    raise exception 'Student not found' using errcode = 'P0002';
  end if;

  if trim(coalesce(p_confirm_student_code, '')) <> v_code then
    raise exception 'Confirmation student code does not match (% expected)', v_code
      using errcode = 'P0001';
  end if;

  delete from public.students where id = p_student_id;
  return true;
end;
$$;

-- Admin-only profile role / active status update (used by admin UI / Edge Function)
create or replace function public.rpc_admin_update_profile_role(
  p_profile_id uuid,
  p_role public.app_role,
  p_is_active boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators may update staff roles' using errcode = '42501';
  end if;

  update public.profiles
  set role = p_role,
      is_active = p_is_active
  where id = p_profile_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

-- Explicit execute grants (never to PUBLIC or anon)
revoke all on function public.institution_today() from public, anon;
revoke all on function public.week_bounds(date) from public, anon;
revoke all on function public.month_bounds(date) from public, anon;
revoke all on function public.get_scoring_rule(public.lesson_type, date) from public, anon;
revoke all on function public.get_lesson_requirement(uuid, public.lesson_type, date) from public, anon;
revoke all on function public.is_lesson_required_on(uuid, public.lesson_type, date) from public, anon;
revoke all on function public.student_level_on(uuid, date) from public, anon;
revoke all on function public.rpc_save_attendance(date, jsonb) from public, anon;
revoke all on function public.rpc_save_assessment(uuid, date, public.lesson_type, numeric, smallint, text) from public, anon;
revoke all on function public.rpc_record_subac_entry(uuid, date, smallint, text) from public, anon;
revoke all on function public.rpc_promote_student(uuid, uuid, date, text) from public, anon;
revoke all on function public.rpc_admin_correct_attendance(uuid, date, public.attendance_status, boolean) from public, anon;
revoke all on function public.rpc_admin_delete_student(uuid, text) from public, anon;
revoke all on function public.rpc_admin_update_profile_role(uuid, public.app_role, boolean) from public, anon;

grant execute on function public.institution_today() to authenticated, service_role;
grant execute on function public.week_bounds(date) to authenticated, service_role;
grant execute on function public.month_bounds(date) to authenticated, service_role;
grant execute on function public.get_scoring_rule(public.lesson_type, date) to authenticated, service_role;
grant execute on function public.get_lesson_requirement(uuid, public.lesson_type, date) to authenticated, service_role;
grant execute on function public.is_lesson_required_on(uuid, public.lesson_type, date) to authenticated, service_role;
grant execute on function public.student_level_on(uuid, date) to authenticated, service_role;
grant execute on function public.rpc_save_attendance(date, jsonb) to authenticated, service_role;
grant execute on function public.rpc_save_assessment(uuid, date, public.lesson_type, numeric, smallint, text) to authenticated, service_role;
grant execute on function public.rpc_record_subac_entry(uuid, date, smallint, text) to authenticated, service_role;
grant execute on function public.rpc_promote_student(uuid, uuid, date, text) to authenticated, service_role;
grant execute on function public.rpc_admin_correct_attendance(uuid, date, public.attendance_status, boolean) to authenticated, service_role;
grant execute on function public.rpc_admin_delete_student(uuid, text) to authenticated, service_role;
grant execute on function public.rpc_admin_update_profile_role(uuid, public.app_role, boolean) to authenticated, service_role;
