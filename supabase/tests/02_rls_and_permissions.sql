begin;
select plan(19);

-- Setup test users: admin, teacher, inactive teacher
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@rajo.test', '{"full_name":"Admin User"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher@rajo.test', '{"full_name":"Teacher User"}'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'inactive@rajo.test', '{"full_name":"Inactive Teacher"}');

-- Verify handle_new_user defaulted everyone to teacher
select is(
  (select role::text from public.profiles where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  'teacher',
  'New auth user defaults to teacher role'
);

-- Elevate admin & deactivate third user as superuser
update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.profiles set is_active = false where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

-- Create a test student as superuser
insert into public.students (id, full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id)
values (
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  'RLS Student',
  10,
  'RLS Guardian',
  '+252610000201',
  (select id from public.levels where name = 'Alifley')
);

-- 1. Anon has ZERO access
set local role anon;
select throws_ok(
  $$ select * from public.students $$,
  '42501',
  null,
  'anon cannot read students'
);
select throws_ok(
  $$ select * from public.rpc_teacher_daily_board(current_date) $$,
  '42501',
  null,
  'anon cannot call rpc_teacher_daily_board'
);

-- 2. Inactive teacher gets 0 rows and cannot write
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', true);
select is(
  (select count(*)::int from public.students),
  0,
  'Deactivated staff sees 0 students'
);

-- 3. Active teacher permissions
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);

select ok(
  (select count(*) >= 1 from public.students),
  'Teacher can read students'
);

-- Teacher CANNOT self-elevate role (blocked by column privilege)
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  '42501',
  null,
  'Teacher cannot self-elevate role on profiles'
);

-- Teacher CANNOT change is_active
select throws_ok(
  $$ update public.profiles set is_active = false where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  '42501',
  null,
  'Teacher cannot modify is_active on profiles'
);

-- Teacher CAN update own full_name
select lives_ok(
  $$ update public.profiles set full_name = 'Teacher Updated' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  'Teacher can update own full_name'
);

-- Teacher CANNOT write scoring_rules, levels, institution_settings, or students
select throws_ok(
  $$ insert into public.levels (name, sort_order, min_chapters, max_chapters) values ('Fake', 99, 50, 55) $$,
  '42501',
  null,
  'Teacher cannot insert levels'
);

with u as (
  update public.scoring_rules set max_score = 50 where lesson_type = 'cashir' returning id
)
select is(
  (select count(*)::int from u),
  0,
  'Teacher UPDATE on scoring_rules affects 0 rows under RLS'
);

select throws_ok(
  $$ insert into public.scoring_rules (version, lesson_type, min_score, max_score, effective_from)
     values (99, 'cashir', 0, 50, '2027-01-01') $$,
  '42501',
  null,
  'Teacher cannot insert new scoring_rules'
);

-- Confirm scoring_rules was not modified by teacher
select is(
  (select max_score from public.scoring_rules where lesson_type = 'cashir' and version = 1),
  10::numeric,
  'scoring_rules remains unchanged after teacher update attempt'
);

select throws_ok(
  $$ insert into public.students (full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id)
     values ('Blocked Student', 9, 'G', '+252610000299', (select id from public.levels where name = 'Alifley')) $$,
  '42501',
  null,
  'Teacher cannot register new students'
);

-- Teacher cannot read audit_log (0 rows)
select is(
  (select count(*)::int from public.audit_log),
  0,
  'Teacher cannot read audit_log'
);

-- Teacher CAN record attendance for today and yesterday (edit_window_days = 1)
select lives_ok(
  $$ select * from public.rpc_save_attendance(
       public.institution_today(),
       jsonb_build_array(jsonb_build_object('student_id', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'status', 'present'))
     ) $$,
  'Teacher can record attendance for today'
);

select lives_ok(
  $$ select * from public.rpc_save_attendance(
       public.institution_today() - 1,
       jsonb_build_array(jsonb_build_object('student_id', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'status', 'present'))
     ) $$,
  'Teacher can record attendance for yesterday (within edit window)'
);

-- Teacher CANNOT record attendance for 2 days ago (outside edit window)
select throws_ok(
  $$ select * from public.rpc_save_attendance(
       public.institution_today() - 2,
       jsonb_build_array(jsonb_build_object('student_id', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'status', 'present'))
     ) $$,
  '42501',
  null,
  'Teacher cannot record attendance outside edit window (2 days ago)'
);

-- 4. Admin permissions & last-admin protection
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);

select lives_ok(
  $$ select * from public.rpc_save_attendance(
       public.institution_today() - 5,
       jsonb_build_array(jsonb_build_object('student_id', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'status', 'present'))
     ) $$,
  'Admin can record attendance for older dates outside teacher edit window'
);

select throws_ok(
  $$ select * from public.rpc_admin_update_profile_role('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'teacher', true) $$,
  'P0001',
  'Cannot demote or deactivate the last active administrator',
  'Cannot demote the last active administrator'
);

select * from finish();
rollback;
