-- Phase 2 / Migration 2: Auth helpers, RLS policies, privilege hardening, audit triggers

-- ---------------------------------------------------------------------------
-- 1. Private helper functions (non-exposed schema, SECURITY DEFINER, fixed search_path)
-- ---------------------------------------------------------------------------
create or replace function private.institution_today()
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (
    now() at time zone coalesce(
      (select timezone from public.institution_settings where id = 1),
      'Africa/Mogadishu'
    )
  )::date;
$$;

create or replace function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.is_active = true;
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.current_app_role()) = 'admin'::public.app_role, false);
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.current_app_role()) in ('admin'::public.app_role, 'teacher'::public.app_role);
$$;

create or replace function private.is_within_teacher_edit_window(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_date <= (select private.institution_today())
    and p_date >= (
      (select private.institution_today())
      - coalesce((select teacher_edit_window_days from public.institution_settings where id = 1), 1)
    );
$$;

revoke all on function private.institution_today() from public, anon, authenticated;
revoke all on function private.current_app_role() from public, anon, authenticated;
revoke all on function private.is_admin() from public, anon, authenticated;
revoke all on function private.is_staff() from public, anon, authenticated;
revoke all on function private.is_within_teacher_edit_window(date) from public, anon, authenticated;

grant usage on schema private to authenticated, service_role;
grant execute on function private.institution_today() to authenticated, service_role;
grant execute on function private.current_app_role() to authenticated, service_role;
grant execute on function private.is_admin() to authenticated, service_role;
grant execute on function private.is_staff() to authenticated, service_role;
grant execute on function private.is_within_teacher_edit_window(date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Auth user -> profile trigger (always defaults to 'teacher', never trusts user_metadata for role)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if v_name is null then
    v_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Staff User');
  end if;

  insert into public.profiles (id, full_name, role, is_active)
  values (new.id, v_name, 'teacher'::public.app_role, true)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Guard trigger on profiles: teachers can never self-elevate or toggle is_active;
--    and the last active admin can never be demoted or deactivated.
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_privileged boolean;
  v_other_admins integer;
begin
  if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
    v_is_privileged :=
      current_user in ('postgres', 'supabase_admin', 'service_role')
      or (select private.is_admin());

    if not v_is_privileged then
      raise exception 'Only administrators may change role or active status'
        using errcode = '42501';
    end if;

    if old.role = 'admin'::public.app_role and old.is_active = true
       and (new.role <> 'admin'::public.app_role or new.is_active = false) then
      select count(*) into v_other_admins
      from public.profiles
      where role = 'admin'::public.app_role
        and is_active = true
        and id <> old.id;

      if v_other_admins = 0 then
        raise exception 'Cannot demote or deactivate the last active administrator'
          using errcode = 'P0001';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_profile_privileged_columns() from public, anon, authenticated;

create trigger trg_profiles_guard_privileged
  before update on public.profiles
  for each row execute function public.guard_profile_privileged_columns();

-- ---------------------------------------------------------------------------
-- 4. Append-only audit trigger
-- ---------------------------------------------------------------------------
create or replace function public.record_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_record_id text;
begin
  select p.id into v_actor
  from public.profiles p
  where p.id = (select auth.uid());

  if tg_op = 'DELETE' then
    v_record_id := to_jsonb(old) ->> 'id';
    insert into public.audit_log (actor_id, action, table_name, record_id, old_data, new_data)
    values (v_actor, lower(tg_op), tg_table_name, v_record_id, to_jsonb(old), null);
    return old;
  elsif tg_op = 'UPDATE' then
    v_record_id := to_jsonb(new) ->> 'id';
    insert into public.audit_log (actor_id, action, table_name, record_id, old_data, new_data)
    values (v_actor, lower(tg_op), tg_table_name, v_record_id, to_jsonb(old), to_jsonb(new));
    return new;
  else
    v_record_id := to_jsonb(new) ->> 'id';
    insert into public.audit_log (actor_id, action, table_name, record_id, old_data, new_data)
    values (v_actor, lower(tg_op), tg_table_name, v_record_id, null, to_jsonb(new));
    return new;
  end if;
end;
$$;

revoke all on function public.record_audit_log() from public, anon, authenticated;

create trigger trg_audit_profiles
  after insert or update or delete on public.profiles
  for each row execute function public.record_audit_log();

create trigger trg_audit_students
  after insert or update or delete on public.students
  for each row execute function public.record_audit_log();

create trigger trg_audit_levels
  after insert or update or delete on public.levels
  for each row execute function public.record_audit_log();

create trigger trg_audit_student_level_history
  after insert or update or delete on public.student_level_history
  for each row execute function public.record_audit_log();

create trigger trg_audit_scoring_rules
  after insert or update or delete on public.scoring_rules
  for each row execute function public.record_audit_log();

create trigger trg_audit_lesson_requirements
  after insert or update or delete on public.lesson_requirements
  for each row execute function public.record_audit_log();

create trigger trg_audit_institution_settings
  after insert or update or delete on public.institution_settings
  for each row execute function public.record_audit_log();

create trigger trg_audit_attendance
  after insert or update or delete on public.attendance
  for each row execute function public.record_audit_log();

create trigger trg_audit_assessments
  after insert or update or delete on public.assessments
  for each row execute function public.record_audit_log();

-- ---------------------------------------------------------------------------
-- 5. Least-privilege table & column grants (zero access for anon / PUBLIC)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

grant usage on schema public to authenticated, service_role;

-- service_role gets full access for Edge Functions
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- authenticated grants (narrowed further by RLS)
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

grant select, insert, update, delete on public.levels to authenticated;
grant select, insert, update, delete on public.students to authenticated;
grant usage, select on sequence public.students_code_seq to authenticated;
grant select, insert, update, delete on public.student_level_history to authenticated;
grant select, insert, update, delete on public.scoring_rules to authenticated;
grant select, insert, update, delete on public.lesson_requirements to authenticated;
grant select, update on public.institution_settings to authenticated;
grant select, insert, update, delete on public.attendance to authenticated;
grant select, insert, update, delete on public.assessments to authenticated;
grant select, insert, update, delete on public.subac_entries to authenticated;
grant select on public.audit_log to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Enable RLS on every public table
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.levels enable row level security;
alter table public.students enable row level security;
alter table public.student_level_history enable row level security;
alter table public.scoring_rules enable row level security;
alter table public.lesson_requirements enable row level security;
alter table public.institution_settings enable row level security;
alter table public.attendance enable row level security;
alter table public.assessments enable row level security;
alter table public.subac_entries enable row level security;
alter table public.audit_log enable row level security;

-- ---------------------------------------------------------------------------
-- 7. RLS Policies
-- ---------------------------------------------------------------------------

-- profiles
create policy profiles_select_staff on public.profiles
  for select to authenticated
  using ((select private.is_staff()));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using ((select private.is_staff()) and id = (select auth.uid()))
  with check ((select private.is_staff()) and id = (select auth.uid()));

create policy profiles_update_admin on public.profiles
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- levels (staff read, admin write)
create policy levels_select_staff on public.levels
  for select to authenticated
  using ((select private.is_staff()));

create policy levels_admin_insert on public.levels
  for insert to authenticated
  with check ((select private.is_admin()));

create policy levels_admin_update on public.levels
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy levels_admin_delete on public.levels
  for delete to authenticated
  using ((select private.is_admin()));

-- students (staff read, admin write; teacher promotions go through rpc_promote_student)
create policy students_select_staff on public.students
  for select to authenticated
  using ((select private.is_staff()));

create policy students_admin_insert on public.students
  for insert to authenticated
  with check ((select private.is_admin()));

create policy students_admin_update on public.students
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy students_admin_delete on public.students
  for delete to authenticated
  using ((select private.is_admin()));

-- student_level_history (staff read, admin write; teachers use rpc_promote_student)
create policy slh_select_staff on public.student_level_history
  for select to authenticated
  using ((select private.is_staff()));

create policy slh_admin_insert on public.student_level_history
  for insert to authenticated
  with check ((select private.is_admin()));

create policy slh_admin_update on public.student_level_history
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy slh_admin_delete on public.student_level_history
  for delete to authenticated
  using ((select private.is_admin()));

-- scoring_rules (staff read, admin write)
create policy scoring_rules_select_staff on public.scoring_rules
  for select to authenticated
  using ((select private.is_staff()));

create policy scoring_rules_admin_insert on public.scoring_rules
  for insert to authenticated
  with check ((select private.is_admin()));

create policy scoring_rules_admin_update on public.scoring_rules
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy scoring_rules_admin_delete on public.scoring_rules
  for delete to authenticated
  using ((select private.is_admin()));

-- lesson_requirements (staff read, admin write)
create policy lesson_req_select_staff on public.lesson_requirements
  for select to authenticated
  using ((select private.is_staff()));

create policy lesson_req_admin_insert on public.lesson_requirements
  for insert to authenticated
  with check ((select private.is_admin()));

create policy lesson_req_admin_update on public.lesson_requirements
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy lesson_req_admin_delete on public.lesson_requirements
  for delete to authenticated
  using ((select private.is_admin()));

-- institution_settings (staff read, admin update)
create policy settings_select_staff on public.institution_settings
  for select to authenticated
  using ((select private.is_staff()));

create policy settings_admin_update on public.institution_settings
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- attendance (staff read; teachers write within edit window; admin full)
create policy attendance_select_staff on public.attendance
  for select to authenticated
  using ((select private.is_staff()));

create policy attendance_insert_staff on public.attendance
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and recorded_by = (select auth.uid())
      and (select private.is_within_teacher_edit_window(attendance_date))
    )
  );

create policy attendance_update_staff on public.attendance
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and (select private.is_within_teacher_edit_window(attendance_date))
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and (select private.is_within_teacher_edit_window(attendance_date))
    )
  );

create policy attendance_delete_admin on public.attendance
  for delete to authenticated
  using ((select private.is_admin()));

-- assessments (staff read; teachers write within edit window; teachers may delete own within window)
create policy assessments_select_staff on public.assessments
  for select to authenticated
  using ((select private.is_staff()));

create policy assessments_insert_staff on public.assessments
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and recorded_by = (select auth.uid())
      and (select private.is_within_teacher_edit_window(assessment_date))
    )
  );

create policy assessments_update_staff on public.assessments
  for update to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and (select private.is_within_teacher_edit_window(assessment_date))
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and (select private.is_within_teacher_edit_window(assessment_date))
    )
  );

create policy assessments_delete_staff on public.assessments
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and recorded_by = (select auth.uid())
      and (select private.is_within_teacher_edit_window(assessment_date))
    )
  );

-- subac_entries (mirrors assessments)
create policy subac_entries_select_staff on public.subac_entries
  for select to authenticated
  using ((select private.is_staff()));

create policy subac_entries_insert_staff on public.subac_entries
  for insert to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and recorded_by = (select auth.uid())
      and exists (
        select 1 from public.assessments a
        where a.id = assessment_id
          and (select private.is_within_teacher_edit_window(a.assessment_date))
      )
    )
  );

create policy subac_entries_delete_staff on public.subac_entries
  for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_staff())
      and recorded_by = (select auth.uid())
      and exists (
        select 1 from public.assessments a
        where a.id = assessment_id
          and (select private.is_within_teacher_edit_window(a.assessment_date))
      )
    )
  );

-- audit_log (admin read-only; written only by SECURITY DEFINER triggers)
create policy audit_log_select_admin on public.audit_log
  for select to authenticated
  using ((select private.is_admin()));
