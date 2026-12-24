begin;
select plan(13);

-- Setup admin, teacher, and 2 Alifley students (where Subac is NOT required)
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin6@rajo.test', '{"full_name":"Admin 6"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher6@rajo.test', '{"full_name":"Teacher 6"}');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- Clear any seed students in this transaction so completion numbers are exact
delete from public.students;

insert into public.students (id, full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id) values
  ('40000000-0000-0000-0000-000000000001', 'Comp Student 1', 9, 'G1', '+252610000601', (select id from public.levels where name = 'Alifley')),
  ('40000000-0000-0000-0000-000000000002', 'Comp Student 2', 9, 'G2', '+252610000602', (select id from public.levels where name = 'Alifley'));

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);

-- Both present on Monday 2026-12-21; Cashir completed for both (100%), Dambeed for 1 of 2 (50%), Subac not required (NULL = N/A)
select * from public.rpc_save_attendance(
  '2026-12-21',
  jsonb_build_array(
    jsonb_build_object('student_id', '40000000-0000-0000-0000-000000000001', 'status', 'present'),
    jsonb_build_object('student_id', '40000000-0000-0000-0000-000000000002', 'status', 'present')
  )
);
select * from public.rpc_save_assessment('40000000-0000-0000-0000-000000000001', '2026-12-21', 'cashir', 9, null, null);
select * from public.rpc_save_assessment('40000000-0000-0000-0000-000000000002', '2026-12-21', 'cashir', 8, null, null);
select * from public.rpc_save_assessment('40000000-0000-0000-0000-000000000001', '2026-12-21', 'cashir_dambeed', 16, null, null);

-- 1. Lesson completion stats: Cashir 100%, Cashir Dambeed 50%, Subac NULL (N/A, never 0%)
select is(
  (select completion_pct from public.rpc_lesson_completion('2026-12-21', '2026-12-21', 'lesson') where lesson_type = 'cashir'),
  100.0::numeric,
  'Cashir completion = 100.0%'
);
select is(
  (select completion_pct from public.rpc_lesson_completion('2026-12-21', '2026-12-21', 'lesson') where lesson_type = 'cashir_dambeed'),
  50.0::numeric,
  'Cashir Dambeed completion = 50.0%'
);
select is(
  (select completion_pct from public.rpc_lesson_completion('2026-12-21', '2026-12-21', 'lesson') where lesson_type = 'subac'),
  null::numeric,
  'Subac completion = NULL (N/A) when not required, never 0%'
);

-- 2. Teacher activity week (admin-only)
select is(
  (select cashir_pct from public.rpc_teacher_activity_week('2026-12-21') where activity_date = '2026-12-21'),
  100.0::numeric,
  'Teacher activity Monday Cashir = 100.0%'
);
select is(
  (select subac_pct from public.rpc_teacher_activity_week('2026-12-21') where activity_date = '2026-12-21'),
  null::numeric,
  'Teacher activity Monday Subac = NULL (N/A)'
);
select is(
  (select missing_required_assessments from public.rpc_teacher_activity_week('2026-12-21') where activity_date = '2026-12-21'),
  1,
  'Teacher activity reports 1 missing required assessment'
);

-- 3. Admin overview returns accurate counts
select is(
  ((public.rpc_admin_overview('2026-12-21') -> 'students' ->> 'active')::int),
  2,
  'Admin overview reports 2 active students'
);

-- 4. Teacher cannot call admin-only monitoring / overview / delete RPCs
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
select throws_ok(
  $$ select * from public.rpc_teacher_activity_week('2026-12-21') $$,
  '42501',
  null,
  'Teacher cannot call rpc_teacher_activity_week'
);
select throws_ok(
  $$ select public.rpc_admin_overview('2026-12-21') $$,
  '42501',
  null,
  'Teacher cannot call rpc_admin_overview'
);

-- 5. Confirmed hard delete with cascade & removal from rankings
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);

-- Wrong code rejected
select throws_ok(
  $$ select public.rpc_admin_delete_student('40000000-0000-0000-0000-000000000001', 'STD-WRONG') $$,
  'P0001',
  null,
  'Delete rejected when confirmation student_code does not match'
);

-- Matching code deletes student & cascades
select ok(
  public.rpc_admin_delete_student(
    '40000000-0000-0000-0000-000000000001',
    (select student_code from public.students where id = '40000000-0000-0000-0000-000000000001')
  ),
  'Admin delete succeeds with matching student_code'
);

select is(
  (select count(*)::int from public.assessments where student_id = '40000000-0000-0000-0000-000000000001'),
  0,
  'Cascade delete removed student assessments'
);

select is(
  (select count(*)::int from public.rpc_rankings('daily', '2026-12-21', 'overall', null)
   where student_id = '40000000-0000-0000-0000-000000000001'),
  0,
  'Deleted student drops out of rankings'
);

select * from finish();
rollback;
