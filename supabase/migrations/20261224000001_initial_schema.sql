-- Phase 2 / Migration 1: Core schema, enums, tables, constraints, sequences, indexes
-- Follows docs/PHASE1_ARCHITECTURE.md and Supabase Postgres Best Practices.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'teacher');
create type public.student_status as enum ('active', 'inactive', 'graduated', 'suspended');
create type public.attendance_status as enum ('present', 'absent');
create type public.lesson_type as enum ('cashir', 'cashir_dambeed', 'subac');
create type public.requirement_mode as enum ('daily', 'weekdays', 'weekly_target', 'not_required');
create type public.promotion_status as enum ('pending', 'approved', 'rejected');

-- ---------------------------------------------------------------------------
-- 2. Shared updated_at trigger function
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Staff profiles (1-to-1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  role public.app_role not null default 'teacher',
  is_active boolean not null default true,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_active_idx on public.profiles (role, is_active);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Quran memorization levels (configurable ranges, never hardcoded)
-- ---------------------------------------------------------------------------
create table public.levels (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  sort_order smallint not null unique check (sort_order > 0),
  min_chapters numeric(5,2) not null check (min_chapters >= 0),
  max_chapters numeric(5,2) not null check (max_chapters >= min_chapters),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_levels_updated_at
  before update on public.levels
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Institution settings (single-row config, id = 1)
-- ---------------------------------------------------------------------------
create table public.institution_settings (
  id smallint primary key default 1 check (id = 1),
  timezone text not null default 'Africa/Mogadishu',
  week_start_day smallint not null default 6 check (week_start_day between 1 and 7),
  teaching_days smallint[] not null default array[6, 7, 1, 2, 3, 4]::smallint[],
  attendance_present_points numeric(6,2) not null default 10 check (attendance_present_points >= 0),
  attendance_absent_points numeric(6,2) not null default 0 check (attendance_absent_points >= 0),
  teacher_edit_window_days integer not null default 1 check (teacher_edit_window_days >= 0),
  ranking_tie_method text not null default 'dense_rank' check (ranking_tie_method in ('dense_rank', 'rank')),
  absent_in_rankings boolean not null default true,
  retention_months integer check (retention_months is null or retention_months > 0),
  auto_delete_enabled boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create trigger trg_institution_settings_updated_at
  before update on public.institution_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Students (STD-0001 sequence, never reused)
-- ---------------------------------------------------------------------------
create sequence public.students_code_seq start with 1 increment by 1 no cycle;

create table public.students (
  id uuid primary key default gen_random_uuid(),
  student_code text not null unique,
  full_name text not null check (length(trim(full_name)) > 0),
  date_of_birth date,
  age_at_enrollment smallint check (age_at_enrollment is null or age_at_enrollment between 3 and 99),
  guardian_name text not null check (length(trim(guardian_name)) > 0),
  guardian_phone text not null check (length(trim(guardian_phone)) >= 6),
  enrollment_date date not null default current_date,
  current_level_id uuid not null references public.levels (id) on delete restrict,
  chapters_completed numeric(5,2) not null default 0 check (chapters_completed >= 0 and chapters_completed <= 30),
  previous_progress_note text,
  status public.student_status not null default 'active',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_age_or_dob_chk check (date_of_birth is not null or age_at_enrollment is not null)
);

create index students_status_idx on public.students (status);
create index students_current_level_idx on public.students (current_level_id);
create index students_full_name_idx on public.students (lower(full_name));

create or replace function public.generate_student_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.student_code is null or length(trim(new.student_code)) = 0 then
    new.student_code := 'STD-' || lpad(nextval('public.students_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create trigger trg_students_generate_code
  before insert on public.students
  for each row execute function public.generate_student_code();

create trigger trg_students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Student level history (promotions & initial placement)
-- ---------------------------------------------------------------------------
create table public.student_level_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  from_level_id uuid references public.levels (id) on delete restrict,
  to_level_id uuid not null references public.levels (id) on delete restrict,
  effective_date date not null default current_date,
  status public.promotion_status not null default 'approved',
  requested_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  constraint student_level_history_diff_chk check (from_level_id is null or from_level_id <> to_level_id)
);

create index student_level_history_student_date_idx
  on public.student_level_history (student_id, effective_date desc, created_at desc);

-- Record initial placement automatically when a student is registered
create or replace function public.log_initial_student_level()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.student_level_history (
    student_id, from_level_id, to_level_id, effective_date,
    status, requested_by, approved_by, approved_at, note
  ) values (
    new.id, null, new.current_level_id, new.enrollment_date,
    'approved', new.created_by, new.created_by, now(), 'Initial placement'
  );
  return new;
end;
$$;

create trigger trg_students_initial_level
  after insert on public.students
  for each row execute function public.log_initial_student_level();

-- ---------------------------------------------------------------------------
-- 8. Scoring rules (versioned, effective-dated; never rewrites history)
-- ---------------------------------------------------------------------------
create table public.scoring_rules (
  id uuid primary key default gen_random_uuid(),
  version integer not null check (version > 0),
  lesson_type public.lesson_type not null,
  min_score numeric(6,2) not null default 0,
  max_score numeric(6,2),
  subac_starting_score numeric(6,2),
  subac_deduction_per_ayah numeric(6,2),
  subac_floor numeric(6,2),
  strong_threshold numeric(6,2),
  effective_from date not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (lesson_type, effective_from),
  unique (lesson_type, version),
  constraint scoring_rules_range_chk check (max_score is null or max_score >= min_score),
  constraint scoring_rules_subac_chk check (
    (lesson_type <> 'subac' and max_score is not null)
    or
    (lesson_type = 'subac' and subac_starting_score is not null and subac_deduction_per_ayah is not null and subac_deduction_per_ayah >= 0)
  )
);

create index scoring_rules_lookup_idx
  on public.scoring_rules (lesson_type, effective_from desc);

-- ---------------------------------------------------------------------------
-- 9. Lesson requirements (per lesson & level, effective-dated)
-- ---------------------------------------------------------------------------
create table public.lesson_requirements (
  id uuid primary key default gen_random_uuid(),
  lesson_type public.lesson_type not null,
  level_id uuid references public.levels (id) on delete cascade,
  mode public.requirement_mode not null,
  weekdays smallint[],
  weekly_target smallint check (weekly_target is null or weekly_target between 0 and 7),
  effective_from date not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint lesson_requirements_mode_chk check (
    (mode = 'weekdays' and weekdays is not null and array_length(weekdays, 1) > 0)
    or (mode = 'weekly_target' and weekly_target is not null and weekly_target > 0)
    or (mode in ('daily', 'not_required'))
  )
);

-- Separate unique indexes so NULL level_id (all-levels default) is also unique per (lesson_type, effective_from)
create unique index lesson_requirements_level_uniq
  on public.lesson_requirements (lesson_type, level_id, effective_from)
  where level_id is not null;

create unique index lesson_requirements_default_uniq
  on public.lesson_requirements (lesson_type, effective_from)
  where level_id is null;

create index lesson_requirements_lookup_idx
  on public.lesson_requirements (lesson_type, level_id, effective_from desc);

-- ---------------------------------------------------------------------------
-- 10. Attendance (unique per student per date)
-- ---------------------------------------------------------------------------
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  attendance_date date not null,
  status public.attendance_status not null,
  points numeric(6,2) not null default 0,
  level_at_time uuid not null references public.levels (id) on delete restrict,
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, attendance_date)
);

create index attendance_date_idx on public.attendance (attendance_date);
create index attendance_student_date_idx on public.attendance (student_id, attendance_date desc);
create index attendance_level_date_idx on public.attendance (level_at_time, attendance_date);
create index attendance_recorded_by_date_idx on public.attendance (recorded_by, attendance_date);

create trigger trg_attendance_updated_at
  before update on public.attendance
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 11. Assessments (one daily summary row per student/date/lesson + snapshots)
-- ---------------------------------------------------------------------------
create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  assessment_date date not null,
  lesson_type public.lesson_type not null,
  level_at_time uuid not null references public.levels (id) on delete restrict,
  raw_score numeric(6,2),
  missed_ayahs smallint check (missed_ayahs is null or missed_ayahs >= 0),
  deduction numeric(6,2),
  final_score numeric(6,2) not null,
  max_score_at_time numeric(6,2),
  strong_threshold_at_time numeric(6,2),
  is_required_at_time boolean not null default true,
  scoring_rule_version integer not null,
  note text,
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, assessment_date, lesson_type),
  constraint assessments_lesson_fields_chk check (
    (lesson_type in ('cashir', 'cashir_dambeed') and raw_score is not null and missed_ayahs is null)
    or
    (lesson_type = 'subac' and missed_ayahs is not null and raw_score is null)
  )
);

create index assessments_date_lesson_idx on public.assessments (assessment_date, lesson_type);
create index assessments_student_date_idx on public.assessments (student_id, assessment_date desc);
create index assessments_level_date_idx on public.assessments (level_at_time, assessment_date);
create index assessments_recorded_by_date_idx on public.assessments (recorded_by, assessment_date);

create trigger trg_assessments_updated_at
  before update on public.assessments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 12. Subac entries (supports multiple cumulative Subac entries per day)
-- ---------------------------------------------------------------------------
create table public.subac_entries (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  missed_ayahs smallint not null check (missed_ayahs >= 0),
  note text,
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index subac_entries_assessment_idx on public.subac_entries (assessment_id, created_at);

-- ---------------------------------------------------------------------------
-- 13. Audit log (append-only via triggers, admin read-only)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);
create index audit_log_table_record_idx on public.audit_log (table_name, record_id);
