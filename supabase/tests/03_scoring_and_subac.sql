begin;
select plan(15);

-- Setup admin, teacher, and 2 students
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin3@rajo.test', '{"full_name":"Admin 3"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher3@rajo.test', '{"full_name":"Teacher 3"}');

update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

insert into public.students (id, full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id) values
  ('10000000-0000-0000-0000-000000000001', 'Present Student', 12, 'Guard 1', '+252610000301', (select id from public.levels where name = 'Kore')),
  ('10000000-0000-0000-0000-000000000002', 'Absent Student',  12, 'Guard 2', '+252610000302', (select id from public.levels where name = 'Kore'));

-- Configure Kore Subac as daily
insert into public.lesson_requirements (lesson_type, level_id, mode, effective_from)
values ('subac', (select id from public.levels where name = 'Kore'), 'daily', '2020-01-01')
on conflict do nothing;

-- Act as teacher on today (use a guaranteed teaching day: pick most recent Saturday..Thursday <= today)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);

-- Save attendance: Student 1 present, Student 2 absent
select * from public.rpc_save_attendance(
  public.institution_today(),
  jsonb_build_array(
    jsonb_build_object('student_id', '10000000-0000-0000-0000-000000000001', 'status', 'present'),
    jsonb_build_object('student_id', '10000000-0000-0000-0000-000000000002', 'status', 'absent')
  )
);

-- 1. Attendance points
select is(
  (select points from public.attendance where student_id = '10000000-0000-0000-0000-000000000001' and attendance_date = public.institution_today()),
  10::numeric,
  'Present attendance awards 10 points'
);
select is(
  (select points from public.attendance where student_id = '10000000-0000-0000-0000-000000000002' and attendance_date = public.institution_today()),
  0::numeric,
  'Absent attendance awards 0 points'
);

-- 2. Absent student cannot be assessed
select throws_ok(
  $$ select * from public.rpc_save_assessment('10000000-0000-0000-0000-000000000002', public.institution_today(), 'cashir', 8, null, null) $$,
  'P0001',
  null,
  'Absent student cannot receive lesson assessments'
);

-- 3. Cashir & Cashir Dambeed valid & out-of-range
select is(
  (select final_score from public.rpc_save_assessment('10000000-0000-0000-0000-000000000001', public.institution_today(), 'cashir', 9, null, 'Good')),
  9::numeric,
  'Cashir score 9/15 saved'
);
select throws_ok(
  $$ select * from public.rpc_save_assessment('10000000-0000-0000-0000-000000000001', public.institution_today(), 'cashir', 16, null, null) $$,
  '22003',
  null,
  'Cashir score > 15 rejected'
);
select is(
  (select final_score from public.rpc_save_assessment('10000000-0000-0000-0000-000000000001', public.institution_today(), 'cashir_dambeed', 18, null, null)),
  18::numeric,
  'Cashir Dambeed score 18/20 saved'
);
select throws_ok(
  $$ select * from public.rpc_save_assessment('10000000-0000-0000-0000-000000000001', public.institution_today(), 'cashir_dambeed', 21, null, null) $$,
  '22003',
  null,
  'Cashir Dambeed score > 20 rejected'
);

-- 4. Subac cumulative daily deductions from 55 with floor 0 (100-point day scheme)
-- Entry 1: 2 missed -> deduction 10 -> score 45
select is(
  (select final_score from public.rpc_record_subac_entry('10000000-0000-0000-0000-000000000001', public.institution_today(), 2::smallint, 'Round 1')),
  45::numeric,
  'Subac entry 1 (2 missed) => 45 points (55 - 10)'
);

-- Entry 2: 3 more missed -> cumulative 5 missed -> deduction 25 -> score 30
select is(
  (select final_score from public.rpc_record_subac_entry('10000000-0000-0000-0000-000000000001', public.institution_today(), 3::smallint, 'Round 2')),
  30::numeric,
  'Subac entry 2 (+3 missed = 5 total) => 30 points (cumulative)'
);
select is(
  (select missed_ayahs from public.assessments where student_id = '10000000-0000-0000-0000-000000000001' and assessment_date = public.institution_today() and lesson_type = 'subac'),
  5::smallint,
  'Cumulative missed_ayahs stored as 5'
);
select is(
  (select count(*)::int from public.subac_entries),
  2,
  '2 individual subac_entries logged'
);

-- Entry 3: 20 more missed -> cumulative 25 missed -> deduction 125 -> floored at 0 (never negative)
select is(
  (select final_score from public.rpc_record_subac_entry('10000000-0000-0000-0000-000000000001', public.institution_today(), 20::smallint, 'Round 3')),
  0::numeric,
  'Subac score stops at floor 0 and never goes negative'
);

-- 5. Teacher cannot flip present -> absent when assessments exist
select throws_ok(
  $$ select * from public.rpc_save_attendance(
       public.institution_today(),
       jsonb_build_array(jsonb_build_object('student_id', '10000000-0000-0000-0000-000000000001', 'status', 'absent'))
     ) $$,
  'P0001',
  null,
  'Cannot mark student absent when assessments exist without admin correction'
);

-- 6. Admin correction succeeds and cleans up assessments
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select is(
  (select status::text from public.rpc_admin_correct_attendance('10000000-0000-0000-0000-000000000001', public.institution_today(), 'absent', true)),
  'absent',
  'Admin correction changes attendance to absent'
);
select is(
  (select count(*)::int from public.assessments where student_id = '10000000-0000-0000-0000-000000000001' and assessment_date = public.institution_today()),
  0,
  'Admin correction removed invalid assessments for absent student'
);

select * from finish();
rollback;
