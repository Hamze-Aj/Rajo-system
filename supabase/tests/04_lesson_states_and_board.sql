begin;
select plan(12);

-- Setup teacher and 3 active students on a fixed teaching day: Thursday 2026-12-24 (ISODOW = 4)
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin4@rajo.test', '{"full_name":"Admin 4"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher4@rajo.test', '{"full_name":"Teacher 4"}');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- Make sure Alifley has Subac not_required and Kore has Subac daily
insert into public.lesson_requirements (lesson_type, level_id, mode, effective_from)
values ('subac', (select id from public.levels where name = 'Kore'), 'daily', '2020-01-01')
on conflict do nothing;

insert into public.students (id, full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id) values
  ('20000000-0000-0000-0000-000000000001', 'Board Alifley', 8,  'G1', '+252610000401', (select id from public.levels where name = 'Alifley')),
  ('20000000-0000-0000-0000-000000000002', 'Board Kore',    14, 'G2', '+252610000402', (select id from public.levels where name = 'Kore')),
  ('20000000-0000-0000-0000-000000000003', 'Board Absent',  10, 'G3', '+252610000403', (select id from public.levels where name = 'Hoose'));

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);

-- Attendance on Thursday 2026-12-24
select * from public.rpc_save_attendance(
  '2026-12-24',
  jsonb_build_array(
    jsonb_build_object('student_id', '20000000-0000-0000-0000-000000000001', 'status', 'present'),
    jsonb_build_object('student_id', '20000000-0000-0000-0000-000000000002', 'status', 'present'),
    jsonb_build_object('student_id', '20000000-0000-0000-0000-000000000003', 'status', 'absent')
  )
);

-- Assessments:
-- Board Alifley: Cashir 8 (weak < 10.5 of 15), Cashir Dambeed 10 (weak < 14), Subac not required
select * from public.rpc_save_assessment('20000000-0000-0000-0000-000000000001', '2026-12-24', 'cashir', 8, null, null);
select * from public.rpc_save_assessment('20000000-0000-0000-0000-000000000001', '2026-12-24', 'cashir_dambeed', 10, null, null);

-- Board Kore: Cashir 10 (strong), Cashir Dambeed not assessed, Subac not assessed (required)
select * from public.rpc_save_assessment('20000000-0000-0000-0000-000000000002', '2026-12-24', 'cashir', 10, null, null);

-- Verify all 4 lesson states + strong/weak performance
select is(
  (select lesson_state from public.rpc_student_lesson_states('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000001' and lesson_type = 'cashir'),
  'completed',
  'Alifley Cashir state = completed'
);
select is(
  (select performance from public.rpc_student_lesson_states('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000001' and lesson_type = 'cashir'),
  'weak',
  'Cashir 8/15 => weak (< 70% of 15 = 10.5)'
);
select is(
  (select performance from public.rpc_student_lesson_states('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000001' and lesson_type = 'cashir_dambeed'),
  'weak',
  'Cashir Dambeed 10/20 => weak (< 70%)'
);
select is(
  (select lesson_state from public.rpc_student_lesson_states('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000001' and lesson_type = 'subac'),
  'not_required',
  'Alifley Subac state = not_required (never treated as missing)'
);
select is(
  (select lesson_state from public.rpc_student_lesson_states('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000002' and lesson_type = 'subac'),
  'not_assessed',
  'Kore Subac state = not_assessed (required today)'
);
select is(
  (select lesson_state from public.rpc_student_lesson_states('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000003' and lesson_type = 'cashir'),
  'absent',
  'Absent student lesson state = absent'
);

-- Verify rpc_teacher_daily_board card counts & points
select is(
  (select completed_count from public.rpc_teacher_daily_board('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000001'),
  2,
  'Alifley card big number completed_count = 2'
);
select is(
  (select missing_required_count from public.rpc_teacher_daily_board('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000001'),
  0,
  'Alifley missing_required_count = 0 (Subac not required)'
);
select is(
  (select missing_required_count from public.rpc_teacher_daily_board('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000002'),
  2,
  'Kore missing_required_count = 2 (Cashir Dambeed + Subac)'
);
select is(
  (select daily_points from public.rpc_teacher_daily_board('2026-12-24')
   where student_id = '20000000-0000-0000-0000-000000000001'),
  28::numeric,
  'Alifley daily_points = 10 (attendance) + 8 (cashir) + 10 (dambeed) = 28'
);

-- Recording an optional (not_required) Subac for Alifley does NOT inflate ranked daily_points
select * from public.rpc_record_subac_entry('20000000-0000-0000-0000-000000000001', '2026-12-24', 0::smallint, 'Optional practice');
select is(
  (select is_required_at_time from public.assessments
   where student_id = '20000000-0000-0000-0000-000000000001' and assessment_date = '2026-12-24' and lesson_type = 'subac'),
  false,
  'Optional Subac stored with is_required_at_time = false'
);
select is(
  (select total_points from public.v_student_daily_points
   where student_id = '20000000-0000-0000-0000-000000000001' and record_date = '2026-12-24'),
  28::numeric,
  'Non-required Subac does not inflate ranked daily points (remains 28)'
);

select * from finish();
rollback;
