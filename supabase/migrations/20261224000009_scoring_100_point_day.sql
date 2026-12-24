-- Scoring update (confirmed by the institution, 2026-12-24):
-- Each day is out of 100 = Attendance 10 + Cashir 15 + Cashir Dambeed 20 + Subac 55.
--   * Cashir maximum 15 (was 10); strong threshold 70% = 10.5.
--   * Cashir Dambeed maximum 20 (unchanged); strong threshold 14.
--   * Subac starts at 55 (was 100), minus 5 per missed Ayah, floor 0; strong threshold 70% = 38.5.
--     Subac deductions only reduce the Subac portion, so a student keeps the other 45 points.
-- Applied through the app's versioned, effective-dated scoring_rules mechanism, effective
-- 2026-12-24. Earlier versions stay in place, and assessments keep the rule version and
-- max score recorded at the time, so history is not rewritten.

-- 1. Any scoring version scheduled to take effect after 2026-12-24 for Cashir or Subac would
--    override the new values later. None exist on the cloud project at the time of writing;
--    on a fresh install there are none either. Remove such future versions if present so the
--    confirmed scheme stays in effect (they were never effective, so no history depends on them).
delete from public.scoring_rules
where lesson_type in ('cashir'::public.lesson_type, 'cashir_dambeed'::public.lesson_type, 'subac'::public.lesson_type)
  and effective_from > date '2026-12-24';

-- 2. New versions effective 2026-12-24 (idempotent).
insert into public.scoring_rules (
  version, lesson_type, min_score, max_score,
  subac_starting_score, subac_deduction_per_ayah, subac_floor,
  strong_threshold, effective_from
)
select
  (select coalesce(max(version), 0) + 1 from public.scoring_rules where lesson_type = 'cashir'),
  'cashir', 0, 15, null, null, null, 10.5, date '2026-12-24'
where not exists (
  select 1 from public.scoring_rules where lesson_type = 'cashir' and effective_from = date '2026-12-24'
);

insert into public.scoring_rules (
  version, lesson_type, min_score, max_score,
  subac_starting_score, subac_deduction_per_ayah, subac_floor,
  strong_threshold, effective_from
)
select
  (select coalesce(max(version), 0) + 1 from public.scoring_rules where lesson_type = 'cashir_dambeed'),
  'cashir_dambeed', 0, 20, null, null, null, 14, date '2026-12-24'
where not exists (
  select 1 from public.scoring_rules where lesson_type = 'cashir_dambeed' and effective_from = date '2026-12-24'
);

insert into public.scoring_rules (
  version, lesson_type, min_score, max_score,
  subac_starting_score, subac_deduction_per_ayah, subac_floor,
  strong_threshold, effective_from
)
select
  (select coalesce(max(version), 0) + 1 from public.scoring_rules where lesson_type = 'subac'),
  'subac', 0, 55, 55, 5, 0, 38.5, date '2026-12-24'
where not exists (
  select 1 from public.scoring_rules where lesson_type = 'subac' and effective_from = date '2026-12-24'
);
