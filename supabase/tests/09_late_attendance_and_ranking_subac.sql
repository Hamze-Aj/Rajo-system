-- Late attendance (7 pts) and Subac flags on rankings (migrations 10 and 11).
begin;
select plan(25);

select ok(exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
  where t.typname = 'attendance_status' and e.enumlabel = 'late'),
  'attendance_status enum has late');
select is((select attendance_late_deduction from public.institution_settings where id = 1), 3::numeric,
  'Default late deduction is 3');

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin9@rajo.test', '{"full_name":"Admin 9"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher9@rajo.test', '{"full_name":"Teacher 9"}');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

insert into public.lesson_requirements (lesson_type, level_id, mode, effective_from)
values ('subac', (select id from public.levels where name = 'Kore'), 'daily', '2020-01-01')
on conflict do nothing;

insert into public.students (id, full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id, enrollment_date) values
  ('90000000-0000-0000-0000-000000000001', 'Late Perfect Kore', 14, 'G1', '+252610000901', (select id from public.levels where name = 'Kore'),  '2026-12-01'),
  ('90000000-0000-0000-0000-000000000002', 'Present Kore',      14, 'G2', '+252610000902', (select id from public.levels where name = 'Kore'),  '2026-12-01'),
  ('90000000-0000-0000-0000-000000000003', 'Late Hoose',        11, 'G3', '+252610000903', (select id from public.levels where name = 'Hoose'), '2026-12-01'),
  ('90000000-0000-0000-0000-000000000004', 'Absent Kore',       14, 'G4', '+252610000904', (select id from public.levels where name = 'Kore'),  '2026-12-01');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);

select * from public.rpc_save_attendance('2026-12-24', '[
  {"student_id":"90000000-0000-0000-0000-000000000001","status":"late"},
  {"student_id":"90000000-0000-0000-0000-000000000002","status":"present"},
  {"student_id":"90000000-0000-0000-0000-000000000003","status":"late"},
  {"student_id":"90000000-0000-0000-0000-000000000004","status":"absent"}
]'::jsonb);

select is((select points from public.attendance where student_id = '90000000-0000-0000-0000-000000000001' and attendance_date = '2026-12-24'),
  7::numeric, 'Late = 7 points (10 - 3)');
select is((select points from public.attendance where student_id = '90000000-0000-0000-0000-000000000004' and attendance_date = '2026-12-24'),
  0::numeric, 'Absent stays 0');

-- Late students can be assessed
select lives_ok(
  $$ select * from public.rpc_save_assessment('90000000-0000-0000-0000-000000000001', '2026-12-24', 'cashir', 15, null, null) $$,
  'A late student can receive a Cashir assessment');
select * from public.rpc_save_assessment('90000000-0000-0000-0000-000000000001', '2026-12-24', 'cashir_dambeed', 20, null, null);
select * from public.rpc_record_subac_entry('90000000-0000-0000-0000-000000000001', '2026-12-24', 0::smallint, null);
select is((select total_points from public.v_student_daily_points where student_id = '90000000-0000-0000-0000-000000000001' and record_date = '2026-12-24'),
  97::numeric, 'Perfect day with Late = 97 (7 + 15 + 20 + 55)');

-- Late students appear normally on the board with required lessons
select is((select lesson_state from public.rpc_student_lesson_states('2026-12-24')
   where student_id = '90000000-0000-0000-0000-000000000003' and lesson_type = 'cashir'),
  'not_assessed', 'Late student lessons are required (not_assessed, not absent)');
select is((select missing_required_count from public.rpc_teacher_daily_board('2026-12-24')
   where student_id = '90000000-0000-0000-0000-000000000003'),
  2, 'Late Hoose student has 2 required lessons missing on the board');

-- Present -> late recomputes points; late -> absent blocked when assessed
select * from public.rpc_save_assessment('90000000-0000-0000-0000-000000000002', '2026-12-24', 'cashir', 10, null, null);
select * from public.rpc_save_attendance('2026-12-24', '[{"student_id":"90000000-0000-0000-0000-000000000002","status":"late"}]'::jsonb);
select is((select points from public.attendance where student_id = '90000000-0000-0000-0000-000000000002' and attendance_date = '2026-12-24'),
  7::numeric, 'Changing present -> late recomputes points to 7');
select throws_ok(
  $$ select * from public.rpc_save_attendance('2026-12-24', '[{"student_id":"90000000-0000-0000-0000-000000000002","status":"absent"}]'::jsonb) $$,
  'P0001', null, 'Changing late -> absent is blocked when assessments exist');
select * from public.rpc_save_attendance('2026-12-24', '[{"student_id":"90000000-0000-0000-0000-000000000002","status":"present"}]'::jsonb);
select is((select points from public.attendance where student_id = '90000000-0000-0000-0000-000000000002' and attendance_date = '2026-12-24'),
  10::numeric, 'Changing late -> present recomputes points to 10');

-- Duplicate prevention: saving again updates the same row
select * from public.rpc_save_attendance('2026-12-24', '[{"student_id":"90000000-0000-0000-0000-000000000003","status":"late"}]'::jsonb);
select is((select count(*)::int from public.attendance where student_id = '90000000-0000-0000-0000-000000000003' and attendance_date = '2026-12-24'),
  1, 'Saving late twice keeps a single attendance row');

-- Rankings: Subac column and flags
select * from public.rpc_save_assessment('90000000-0000-0000-0000-000000000003', '2026-12-24', 'cashir', 15, null, null);
select * from public.rpc_save_assessment('90000000-0000-0000-0000-000000000003', '2026-12-24', 'cashir_dambeed', 20, null, null);

select is((select subac_points from public.rpc_rankings('daily', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000001'),
  55::numeric, 'Rankings return Subac 55 when nothing was deducted');
select ok((select subac_required and subac_assessed from public.rpc_rankings('daily', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000001'),
  'Kore student with Subac recorded: required and assessed');
select ok((select not subac_required from public.rpc_rankings('daily', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000003'),
  'Hoose student: Subac not required (N/A)');
select is((select rank_position from public.rpc_rankings('daily', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000001'),
  1::bigint, 'Late perfect Kore (97) ranks first');
select is((select days_late from public.rpc_rankings('daily', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000001'),
  1, 'Rankings count late days');

select * from public.rpc_record_subac_entry('90000000-0000-0000-0000-000000000002', '2026-12-24', 2::smallint, null);
select is((select subac_points from public.rpc_rankings('daily', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000002'),
  45::numeric, 'Rankings return remaining Subac 45 after 2 missed Ayahs');

-- Admin stats include late counts and count late as attended
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select is(((public.rpc_admin_overview('2026-12-24') -> 'attendance_today' ->> 'late')::int), 2,
  'Admin overview reports 2 late today');
select is(((public.rpc_admin_overview('2026-12-24') -> 'attendance_today' ->> 'rate_pct')::numeric), 75.0::numeric,
  'Attendance rate counts late as attended (3 of 4 = 75%)');
select is((select late_students from public.rpc_teacher_activity_week('2026-12-24') where activity_date = '2026-12-24'), 2,
  'Teacher activity reports late students');
select is((select late_count from public.rpc_admin_attendance_trend(7, '2026-12-24') where attendance_date = '2026-12-24'), 2,
  'Attendance trend reports late count');

-- Config change applies: late deduction 4 -> late = 6
update public.institution_settings set attendance_late_deduction = 4 where id = 1;
select * from public.rpc_save_attendance('2026-12-24', '[{"student_id":"90000000-0000-0000-0000-000000000003","status":"late"}]'::jsonb);
select is((select points from public.attendance where student_id = '90000000-0000-0000-0000-000000000003' and attendance_date = '2026-12-24'),
  6::numeric, 'Config change applies: late deduction 4 gives 6 points');
update public.institution_settings set attendance_late_deduction = 3 where id = 1;

-- Weekly: Hoose never requires Subac -> not required; Kore required
select ok((select not subac_required from public.rpc_rankings('weekly', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000003'),
  'Weekly: Hoose Subac never required (N/A)');
select ok((select subac_required from public.rpc_rankings('monthly', '2026-12-24', 'overall', null) where student_id = '90000000-0000-0000-0000-000000000001'),
  'Monthly: Kore Subac required');

select * from finish();
rollback;
