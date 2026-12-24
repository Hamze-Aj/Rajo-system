-- 100-point day scheme (migration 9): Attendance 10 + Cashir 15 + Cashir Dambeed 20 + Subac 55.
begin;
select plan(20);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin8@rajo.test', '{"full_name":"Admin 8"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher8@rajo.test', '{"full_name":"Teacher 8"}');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- Kore requires Subac; Hoose does not (default)
insert into public.lesson_requirements (lesson_type, level_id, mode, effective_from)
values ('subac', (select id from public.levels where name = 'Kore'), 'daily', '2020-01-01')
on conflict do nothing;

insert into public.students (id, full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id, enrollment_date) values
  ('80000000-0000-0000-0000-000000000001', 'Perfect Kore',  14, 'G1', '+252610000801', (select id from public.levels where name = 'Kore'),  '2026-12-01'),
  ('80000000-0000-0000-0000-000000000002', 'Two Missed',    14, 'G2', '+252610000802', (select id from public.levels where name = 'Kore'),  '2026-12-01'),
  ('80000000-0000-0000-0000-000000000003', 'Three Missed',  14, 'G3', '+252610000803', (select id from public.levels where name = 'Kore'),  '2026-12-01'),
  ('80000000-0000-0000-0000-000000000004', 'Floor Kore',    14, 'G4', '+252610000804', (select id from public.levels where name = 'Kore'),  '2026-12-01'),
  ('80000000-0000-0000-0000-000000000005', 'Perfect Hoose', 11, 'G5', '+252610000805', (select id from public.levels where name = 'Hoose'), '2026-12-01'),
  ('80000000-0000-0000-0000-000000000006', 'History Kore',  14, 'G6', '+252610000806', (select id from public.levels where name = 'Kore'),  '2026-12-01');

-- 1. Effective rules
select is((select max_score from public.get_scoring_rule('cashir', '2026-12-24')), 15::numeric,
  'Cashir max is 15 from 2026-12-24');
select is((select strong_threshold from public.get_scoring_rule('cashir', '2026-12-24')), 10.5::numeric,
  'Cashir strong threshold stays 70% (10.5 of 15)');
select is((select max_score from public.get_scoring_rule('cashir_dambeed', '2026-12-24')), 20::numeric,
  'Cashir Dambeed max stays 20');
select is((select subac_starting_score from public.get_scoring_rule('subac', '2026-12-24')), 55::numeric,
  'Subac starts at 55 from 2026-12-24');
select is((select subac_deduction_per_ayah from public.get_scoring_rule('subac', '2026-12-24')), 5::numeric,
  'Subac deduction stays 5 per missed Ayah');
select is((select subac_floor from public.get_scoring_rule('subac', '2026-12-24')), 0::numeric,
  'Subac floor stays 0');
select is((select max_score from public.get_scoring_rule('cashir', '2026-12-23')), 10::numeric,
  'Earlier dates keep the previous Cashir rule (history preserved)');
select is((select subac_starting_score from public.get_scoring_rule('subac', '2026-12-23')), 100::numeric,
  'Earlier dates keep the previous Subac rule (history preserved)');
select is((select count(*)::int from public.scoring_rules where effective_from > '2026-12-24'), 0,
  'No future-dated scoring versions can override the new scheme');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);

-- Attendance on 2026-12-24 (all present)
select * from public.rpc_save_attendance('2026-12-24', (
  select jsonb_agg(jsonb_build_object('student_id', id, 'status', 'present'))
  from public.students where id::text like '80000000-%'
));

-- 2. Cashir range
select lives_ok(
  $$ select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000001', '2026-12-24', 'cashir', 15, null, null) $$,
  'Cashir 15 is accepted');
select throws_ok(
  $$ select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000002', '2026-12-24', 'cashir', 16, null, null) $$,
  '22003', null, 'Cashir 16 is rejected');

-- 3. Subac deductions
select is(
  (select final_score from public.rpc_record_subac_entry('80000000-0000-0000-0000-000000000003', '2026-12-24', 3::smallint, null)),
  40::numeric, 'Subac 3 missed Ayahs => 40 (55 - 15)');
select is(
  (select final_score from public.rpc_record_subac_entry('80000000-0000-0000-0000-000000000004', '2026-12-24', 11::smallint, null)),
  0::numeric, 'Subac 11 missed Ayahs => 0 (floor, never negative)');
select is(
  (select final_score from public.rpc_record_subac_entry('80000000-0000-0000-0000-000000000004', '2026-12-24', 9::smallint, null)),
  0::numeric, 'Subac stays at 0 after further misses');

-- 4. Daily totals
select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000001', '2026-12-24', 'cashir_dambeed', 20, null, null);
select * from public.rpc_record_subac_entry('80000000-0000-0000-0000-000000000001', '2026-12-24', 0::smallint, null);
select is(
  (select total_points from public.v_student_daily_points where student_id = '80000000-0000-0000-0000-000000000001' and record_date = '2026-12-24'),
  100::numeric, 'Perfect day (10 + 15 + 20 + 55) = 100');

select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000002', '2026-12-24', 'cashir', 15, null, null);
select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000002', '2026-12-24', 'cashir_dambeed', 20, null, null);
select * from public.rpc_record_subac_entry('80000000-0000-0000-0000-000000000002', '2026-12-24', 2::smallint, null);
select is(
  (select total_points from public.v_student_daily_points where student_id = '80000000-0000-0000-0000-000000000002' and record_date = '2026-12-24'),
  90::numeric, 'Perfect other lessons + 2 missed Subac = 90');

select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000003', '2026-12-24', 'cashir', 15, null, null);
select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000003', '2026-12-24', 'cashir_dambeed', 20, null, null);
select is(
  (select total_points from public.v_student_daily_points where student_id = '80000000-0000-0000-0000-000000000003' and record_date = '2026-12-24'),
  85::numeric, 'Perfect other lessons + 3 missed Subac = 85');

select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000004', '2026-12-24', 'cashir', 15, null, null);
select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000004', '2026-12-24', 'cashir_dambeed', 20, null, null);
select is(
  (select total_points from public.v_student_daily_points where student_id = '80000000-0000-0000-0000-000000000004' and record_date = '2026-12-24'),
  45::numeric, 'Subac at floor leaves the other 45 points untouched');

select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000005', '2026-12-24', 'cashir', 15, null, null);
select * from public.rpc_save_assessment('80000000-0000-0000-0000-000000000005', '2026-12-24', 'cashir_dambeed', 20, null, null);
select is(
  (select total_points from public.v_student_daily_points where student_id = '80000000-0000-0000-0000-000000000005' and record_date = '2026-12-24'),
  45::numeric, 'Hoose (Subac not required) perfect Cashir + Dambeed = 45');

-- 5. History: a record dated before the change uses the old rule
select * from public.rpc_save_attendance('2026-12-23', jsonb_build_array(jsonb_build_object('student_id', '80000000-0000-0000-0000-000000000006', 'status', 'present')));
select is(
  (select max_score_at_time from public.rpc_save_assessment('80000000-0000-0000-0000-000000000006', '2026-12-23', 'cashir', 10, null, null)),
  10::numeric, 'Assessment dated before 2026-12-24 keeps max 10');

select * from finish();
rollback;
