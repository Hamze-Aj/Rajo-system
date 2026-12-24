-- Phase 2 / Migration 5: Default institutional configuration, initial 5 levels, default scoring & lesson rules
-- All values here are admin-editable configuration, never hardcoded in application logic.

-- 1. Institution settings (id = 1)
insert into public.institution_settings (
  id,
  timezone,
  week_start_day,
  teaching_days,
  attendance_present_points,
  attendance_absent_points,
  teacher_edit_window_days,
  ranking_tie_method,
  absent_in_rankings,
  retention_months,
  auto_delete_enabled
)
values (
  1,
  'Africa/Mogadishu',
  6,                             -- Saturday
  array[6, 7, 1, 2, 3, 4]::smallint[],  -- Sat-Thu (Fri off)
  10,
  0,
  1,                             -- Today and yesterday
  'dense_rank',
  true,
  null,                          -- Keep indefinitely until retention policy is approved
  false
)
on conflict (id) do nothing;

-- 2. Initial 5 Quran memorization levels (non-overlapping; exactly 1 chapter = Alifley)
insert into public.levels (name, sort_order, min_chapters, max_chapters, is_active)
values
  ('Alifley',    1,  0,  1, true),
  ('Hoose',      2,  2,  5, true),
  ('Dhex Hoose', 3,  6, 14, true),
  ('Dhex Kore',  4, 15, 22, true),
  ('Kore',       5, 23, 30, true)
on conflict (name) do nothing;

-- 3. Default scoring rules (effective from 2020-01-01; admin can add new versions anytime)
insert into public.scoring_rules (
  version, lesson_type, min_score, max_score,
  subac_starting_score, subac_deduction_per_ayah, subac_floor,
  strong_threshold, effective_from
)
values
  (1, 'cashir',         0, 10, null, null, null,  7, '2020-01-01'),
  (1, 'cashir_dambeed', 0, 20, null, null, null, 14, '2020-01-01'),
  (1, 'subac',          0, 100, 100,    5,    0, 70, '2020-01-01')
on conflict (lesson_type, version) do nothing;

-- 4. Default lesson requirements
--    Cashir & Cashir Dambeed: daily for all levels (level_id IS NULL).
--    Subac: defaults to not_required until administrators configure each level's Subac schedule.
insert into public.lesson_requirements (lesson_type, level_id, mode, weekdays, weekly_target, effective_from)
values
  ('cashir',         null, 'daily',        null, null, '2020-01-01'),
  ('cashir_dambeed', null, 'daily',        null, null, '2020-01-01'),
  ('subac',          null, 'not_required', null, null, '2020-01-01')
on conflict do nothing;
