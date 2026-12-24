begin;
select plan(13);

-- Setup admin, teacher, and 3 students in Alifley + 1 in Hoose
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin5@rajo.test', '{"full_name":"Admin 5"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'teacher5@rajo.test', '{"full_name":"Teacher 5"}');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

insert into public.students (id, full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id) values
  ('30000000-0000-0000-0000-000000000001', 'Rank Alpha', 9,  'G1', '+252610000501', (select id from public.levels where name = 'Alifley')),
  ('30000000-0000-0000-0000-000000000002', 'Rank Beta',  9,  'G2', '+252610000502', (select id from public.levels where name = 'Alifley')),
  ('30000000-0000-0000-0000-000000000003', 'Rank Gamma', 9,  'G3', '+252610000503', (select id from public.levels where name = 'Alifley')),
  ('30000000-0000-0000-0000-000000000004', 'Rank Delta', 11, 'G4', '+252610000504', (select id from public.levels where name = 'Hoose'));

-- Verify Saturday week_bounds: Thu 2026-12-24 -> week Sat 2026-12-19 .. Fri 2026-12-25
select is(
  (select week_start from public.week_bounds('2026-12-24')),
  '2026-12-19'::date,
  'Week starts on Saturday (2026-12-19 for Thu 2026-12-24)'
);
select is(
  (select week_end from public.week_bounds('2026-12-24')),
  '2026-12-25'::date,
  'Week ends on Friday (2026-12-25)'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);

-- Record Saturday 2026-12-19: Alpha & Beta tie at 30 pts (10+10+10), Gamma gets 25 (10+5+10), Delta (Hoose) gets 40 (10+10+20)
select * from public.rpc_save_attendance(
  '2026-12-19',
  jsonb_build_array(
    jsonb_build_object('student_id', '30000000-0000-0000-0000-000000000001', 'status', 'present'),
    jsonb_build_object('student_id', '30000000-0000-0000-0000-000000000002', 'status', 'present'),
    jsonb_build_object('student_id', '30000000-0000-0000-0000-000000000003', 'status', 'present'),
    jsonb_build_object('student_id', '30000000-0000-0000-0000-000000000004', 'status', 'present')
  )
);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000001', '2026-12-19', 'cashir', 10, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000001', '2026-12-19', 'cashir_dambeed', 10, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000002', '2026-12-19', 'cashir', 10, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000002', '2026-12-19', 'cashir_dambeed', 10, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000003', '2026-12-19', 'cashir', 5, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000003', '2026-12-19', 'cashir_dambeed', 10, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000004', '2026-12-19', 'cashir', 10, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000004', '2026-12-19', 'cashir_dambeed', 20, null, null);

-- 1. Daily overall rankings with dense_rank ties: Delta #1 (40), Alpha & Beta #2 (30), Gamma #3 (25)
select is(
  (select rank_position from public.rpc_rankings('daily', '2026-12-19', 'overall', null)
   where student_id = '30000000-0000-0000-0000-000000000004'),
  1::bigint,
  'Overall daily #1 is Delta (40 pts)'
);
select is(
  (select rank_position from public.rpc_rankings('daily', '2026-12-19', 'overall', null)
   where student_id = '30000000-0000-0000-0000-000000000001'),
  2::bigint,
  'Overall daily #2 (tie) is Alpha (30 pts)'
);
select is(
  (select rank_position from public.rpc_rankings('daily', '2026-12-19', 'overall', null)
   where student_id = '30000000-0000-0000-0000-000000000002'),
  2::bigint,
  'Overall daily #2 (tie) is Beta (30 pts)'
);
select is(
  (select rank_position from public.rpc_rankings('daily', '2026-12-19', 'overall', null)
   where student_id = '30000000-0000-0000-0000-000000000003'),
  3::bigint,
  'dense_rank gives Gamma #3 (not #4) after tie at #2'
);

-- 2. Teacher promotes Alpha from Alifley -> Hoose on 2026-12-21
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);

select lives_ok(
  $$ select * from public.rpc_promote_student(
       '30000000-0000-0000-0000-000000000001',
       (select id from public.levels where name = 'Hoose'),
       '2026-12-21',
       'Completed Juz Amma'
     ) $$,
  'Teacher can approve upward promotion'
);

-- Teacher CANNOT demote Alpha back to Alifley
select throws_ok(
  $$ select * from public.rpc_promote_student(
       '30000000-0000-0000-0000-000000000001',
       (select id from public.levels where name = 'Alifley'),
       '2026-12-22',
       'Demote attempt'
     ) $$,
  '42501',
  null,
  'Teacher cannot demote student to lower level (admin-only)'
);

-- Confirm student_level_history has 2 rows (initial + promotion) and current_level_id updated
select is(
  (select count(*)::int from public.student_level_history where student_id = '30000000-0000-0000-0000-000000000001'),
  2,
  'student_level_history preserves initial placement + promotion'
);
select is(
  (select l.name from public.students s join public.levels l on l.id = s.current_level_id where s.id = '30000000-0000-0000-0000-000000000001'),
  'Hoose',
  'Alpha current_level_id updated to Hoose'
);

-- 3. Historical level_at_time preserved: Alpha STILL appears in Alifley ranking for 2026-12-19!
select is(
  (select rank_position from public.rpc_rankings('daily', '2026-12-19', 'level', (select id from public.levels where name = 'Alifley'))
   where student_id = '30000000-0000-0000-0000-000000000001'),
  1::bigint,
  'Historical Alifley ranking on 2026-12-19 still includes Alpha (level_at_time preserved)'
);

-- Record Monday 2026-12-21 for Alpha (now in Hoose) -> 35 pts
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select * from public.rpc_save_attendance(
  '2026-12-21',
  jsonb_build_array(jsonb_build_object('student_id', '30000000-0000-0000-0000-000000000001', 'status', 'present'))
);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000001', '2026-12-21', 'cashir', 10, null, null);
select * from public.rpc_save_assessment('30000000-0000-0000-0000-000000000001', '2026-12-21', 'cashir_dambeed', 15, null, null);

-- Weekly overall for Alpha = 30 (Sat) + 35 (Mon) = 65; monthly also 65
select is(
  (select total_points from public.rpc_rankings('weekly', '2026-12-24', 'overall', null)
   where student_id = '30000000-0000-0000-0000-000000000001'),
  65::numeric,
  'Weekly overall ranking sums both days (65 pts)'
);
select is(
  (select total_points from public.rpc_rankings('monthly', '2026-12-24', 'overall', null)
   where student_id = '30000000-0000-0000-0000-000000000001'),
  65::numeric,
  'Monthly overall ranking sums month points (65 pts)'
);

select * from finish();
rollback;
