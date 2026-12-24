-- Phase 6: coverage for migrations 7 & 8
-- - Level chapter ranges may not overlap among active levels (migration 7 trigger)
-- - Phase 5 admin analytics RPCs are admin-only (teacher, inactive staff, anon denied)
-- - Attendance trend returns NULL rate (not 0) for days without records and non-teaching days (migration 8)
begin;
select plan(29);

-- Users
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin7@rajo.test', '{"full_name":"Admin Seven"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher7@rajo.test', '{"full_name":"Teacher Seven"}'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'inactive7@rajo.test', '{"full_name":"Inactive Seven"}');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.profiles set is_active = false where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

-- ---------------------------------------------------------------------------
-- 1. Level non-overlap (as superuser, so only the trigger is under test)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.levels (name, sort_order, min_chapters, max_chapters) values ('Overlap A', 90, 4, 7) $$,
  '23P01',
  null,
  'Inserting a level whose range overlaps an active level is rejected'
);

select throws_ok(
  $$ insert into public.levels (name, sort_order, min_chapters, max_chapters) values ('Overlap B', 91, 0, 0.5) $$,
  '23P01',
  null,
  'Inserting a level contained inside an active level range is rejected'
);

select lives_ok(
  $$ insert into public.levels (name, sort_order, min_chapters, max_chapters) values ('Extra', 92, 31, 35) $$,
  'Inserting a non-overlapping level succeeds'
);

select throws_ok(
  $$ update public.levels set min_chapters = 20 where name = 'Extra' $$,
  '23P01',
  null,
  'Updating a level range into an overlap is rejected'
);

select throws_ok(
  $$ update public.levels set max_chapters = 32 where name = 'Kore' $$,
  '23P01',
  null,
  'Extending a level range into a neighbour is rejected'
);

select lives_ok(
  $$ insert into public.levels (name, sort_order, min_chapters, max_chapters, is_active) values ('Old Extra', 93, 4, 7, false) $$,
  'An inactive level may share a range with an active level'
);

select throws_ok(
  $$ update public.levels set is_active = true where name = 'Old Extra' $$,
  '23P01',
  null,
  'Re-activating a level that overlaps an active level is rejected'
);

select lives_ok(
  $$ update public.levels set max_chapters = 30 where name = 'Kore' $$,
  'Updating a level without changing its range overlap is allowed (self is excluded)'
);

-- ---------------------------------------------------------------------------
-- 2. Teacher cannot use admin RPCs (migration 7)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);

select throws_ok($$ select * from public.rpc_admin_attendance_trend(30, null) $$, '42501', null,
  'Teacher cannot call rpc_admin_attendance_trend');
select throws_ok($$ select * from public.rpc_admin_level_performance(current_date - 30, current_date) $$, '42501', null,
  'Teacher cannot call rpc_admin_level_performance');
select throws_ok($$ select * from public.rpc_admin_most_improved(current_date, 10) $$, '42501', null,
  'Teacher cannot call rpc_admin_most_improved');
select throws_ok($$ select * from public.rpc_admin_daily_report(current_date - 7, current_date, null, null, 50, 0) $$, '42501', null,
  'Teacher cannot call rpc_admin_daily_report');
select throws_ok($$ select * from public.rpc_admin_student_summary(current_date - 7, current_date, null, 50, 0) $$, '42501', null,
  'Teacher cannot call rpc_admin_student_summary');
select throws_ok($$ select * from public.rpc_teacher_activity_by_staff(null) $$, '42501', null,
  'Teacher cannot call rpc_teacher_activity_by_staff');

-- Teacher cannot insert a non-overlapping level (RLS, not the overlap trigger)
select throws_ok(
  $$ insert into public.levels (name, sort_order, min_chapters, max_chapters) values ('Teacher Level', 95, 40, 45) $$,
  '42501',
  null,
  'Teacher cannot insert a non-overlapping level (RLS)'
);

-- Inactive staff cannot use admin RPCs
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', true);
select throws_ok($$ select * from public.rpc_admin_attendance_trend(30, null) $$, '42501', null,
  'Deactivated staff cannot call rpc_admin_attendance_trend');
select throws_ok($$ select * from public.rpc_teacher_activity_by_staff(null) $$, '42501', null,
  'Deactivated staff cannot call rpc_teacher_activity_by_staff');

-- anon cannot execute admin RPCs
reset role;
set local role anon;
select throws_ok($$ select * from public.rpc_admin_attendance_trend(30, null) $$, '42501', null,
  'anon cannot execute rpc_admin_attendance_trend');
select throws_ok($$ select * from public.rpc_admin_daily_report(current_date - 7, current_date, null, null, 50, 0) $$, '42501', null,
  'anon cannot execute rpc_admin_daily_report');

-- ---------------------------------------------------------------------------
-- 3. Admin can use the RPCs; trend gaps (migration 8)
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);

select lives_ok($$ select * from public.rpc_admin_level_performance(current_date - 30, current_date) $$,
  'Admin can call rpc_admin_level_performance');
select lives_ok($$ select * from public.rpc_admin_most_improved(current_date, 10) $$,
  'Admin can call rpc_admin_most_improved');
select lives_ok($$ select * from public.rpc_admin_daily_report(current_date - 7, current_date, null, null, 50, 0) $$,
  'Admin can call rpc_admin_daily_report');
select lives_ok($$ select * from public.rpc_admin_student_summary(current_date - 7, current_date, null, 50, 0) $$,
  'Admin can call rpc_admin_student_summary');
select lives_ok($$ select * from public.rpc_teacher_activity_by_staff(null) $$,
  'Admin can call rpc_teacher_activity_by_staff');

select is(
  (select count(*)::int from public.rpc_admin_attendance_trend(30, null)),
  30,
  'Trend returns one row per day for 30 days'
);

-- Anchor on a known Friday (2026-12-25 is a Friday, ISO dow 5, non-teaching by default)
select is(
  (select is_teaching_day from public.rpc_admin_attendance_trend(7, date '2026-12-25') where attendance_date = date '2026-12-25'),
  false,
  'Friday is flagged as a non-teaching day'
);
select is(
  (select is_teaching_day from public.rpc_admin_attendance_trend(7, date '2026-12-25') where attendance_date = date '2026-12-24'),
  true,
  'Thursday is flagged as a teaching day'
);
select is(
  (select count(*)::int from public.rpc_admin_attendance_trend(30, null) where total_recorded = 0 and rate_pct is not null),
  0,
  'Days without attendance records have NULL rate (never 0%)'
);
select is(
  (select count(*)::int from public.rpc_admin_attendance_trend(30, null) where not is_teaching_day and rate_pct is not null),
  0,
  'Non-teaching days have NULL rate'
);

select * from finish();
rollback;
