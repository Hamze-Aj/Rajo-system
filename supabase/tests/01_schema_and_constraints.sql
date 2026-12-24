begin;
select plan(18);

-- 1. Core tables exist
select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'levels', 'levels table exists');
select has_table('public', 'students', 'students table exists');
select has_table('public', 'student_level_history', 'student_level_history table exists');
select has_table('public', 'attendance', 'attendance table exists');
select has_table('public', 'assessments', 'assessments table exists');
select has_table('public', 'subac_entries', 'subac_entries table exists');
select has_table('public', 'scoring_rules', 'scoring_rules table exists');
select has_table('public', 'lesson_requirements', 'lesson_requirements table exists');
select has_table('public', 'institution_settings', 'institution_settings table exists');
select has_table('public', 'audit_log', 'audit_log table exists');

-- 2. RLS enabled on every public table
select is(
  (select count(*)::int from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0,
  'RLS is enabled on all public tables'
);

-- 3. View v_student_daily_points has security_invoker = true
select ok(
  exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'v_student_daily_points'
      and 'security_invoker=true' = any(coalesce(c.reloptions, array[]::text[]))
  ),
  'v_student_daily_points uses security_invoker = true'
);

-- 4. Default levels seeded cleanly & non-overlapping (1 chapter = Alifley)
select is((select count(*)::int from public.levels), 5, '5 initial levels seeded');
select is(
  (select name from public.levels where 1 between min_chapters and max_chapters),
  'Alifley',
  'Exactly 1 chapter maps uniquely to Alifley'
);

-- 5. Student code generation STD-0001.. sequence and non-reuse
insert into public.students (full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id)
values ('Test Seq A', 9, 'Guard A', '+252610000101', (select id from public.levels where name = 'Alifley'));

insert into public.students (full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id)
values ('Test Seq B', 10, 'Guard B', '+252610000102', (select id from public.levels where name = 'Hoose'));

select ok(
  (select student_code ~ '^STD-[0-9]{4,}$' from public.students where full_name = 'Test Seq A'),
  'student_code matches STD-0001 format'
);

-- Delete Test Seq B and insert Test Seq C: code must NOT be reused
with del as (
  delete from public.students where full_name = 'Test Seq B' returning student_code
),
ins as (
  insert into public.students (full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id)
  values ('Test Seq C', 11, 'Guard C', '+252610000103', (select id from public.levels where name = 'Hoose'))
  returning student_code
)
select isnt(
  (select student_code from ins),
  (select student_code from del),
  'Deleted student_code is never reused'
);

-- 6. Attendance uniqueness constraint
insert into auth.users (id, email, raw_user_meta_data)
values ('11111111-1111-1111-1111-111111111111', 't1@rajo.test', '{"full_name":"Teacher One"}');

insert into public.attendance (student_id, attendance_date, status, recorded_by)
values (
  (select id from public.students where full_name = 'Test Seq A'),
  '2026-12-20',
  'present',
  '11111111-1111-1111-1111-111111111111'
);

select throws_ok(
  $$
    insert into public.attendance (student_id, attendance_date, status, recorded_by)
    values (
      (select id from public.students where full_name = 'Test Seq A'),
      '2026-12-20',
      'absent',
      '11111111-1111-1111-1111-111111111111'
    )
  $$,
  '23505',
  null,
  'Duplicate attendance for same student and date is rejected'
);

select * from finish();
rollback;
