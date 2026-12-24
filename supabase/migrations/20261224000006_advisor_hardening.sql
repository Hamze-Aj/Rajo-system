-- Phase 4 hardening from Supabase security & performance advisors

-- 1. Trigger function should not be directly executable via PostgREST RPC
revoke all on function public.log_initial_student_level() from public, anon, authenticated;

-- 2. Merge multiple permissive UPDATE policies on public.profiles into one
drop policy if exists profiles_update_self on public.profiles;
drop policy if exists profiles_update_admin on public.profiles;

create policy profiles_update_authenticated on public.profiles
  for update to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_staff()) and id = (select auth.uid()))
  )
  with check (
    (select private.is_admin())
    or ((select private.is_staff()) and id = (select auth.uid()))
  );

-- 3. Add covering indexes for foreign keys flagged by performance advisor
create index if not exists assessments_updated_by_idx on public.assessments (updated_by);
create index if not exists attendance_updated_by_idx on public.attendance (updated_by);
create index if not exists institution_settings_updated_by_idx on public.institution_settings (updated_by);
create index if not exists lesson_requirements_created_by_idx on public.lesson_requirements (created_by);
create index if not exists lesson_requirements_level_id_idx on public.lesson_requirements (level_id);
create index if not exists scoring_rules_created_by_idx on public.scoring_rules (created_by);
create index if not exists student_level_history_approved_by_idx on public.student_level_history (approved_by);
create index if not exists student_level_history_from_level_id_idx on public.student_level_history (from_level_id);
create index if not exists student_level_history_requested_by_idx on public.student_level_history (requested_by);
create index if not exists student_level_history_to_level_id_idx on public.student_level_history (to_level_id);
create index if not exists students_created_by_idx on public.students (created_by);
create index if not exists subac_entries_recorded_by_idx on public.subac_entries (recorded_by);
