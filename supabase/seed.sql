-- Local development demo seed ONLY (no real personal data).
-- Runs automatically on 'supabase db reset' when [db.seed].enabled = true.

do $$
declare
  v_alifley uuid;
  v_hoose uuid;
  v_dhex_hoose uuid;
  v_kore uuid;
begin
  select id into v_alifley    from public.levels where name = 'Alifley';
  select id into v_hoose      from public.levels where name = 'Hoose';
  select id into v_dhex_hoose from public.levels where name = 'Dhex Hoose';
  select id into v_kore       from public.levels where name = 'Kore';

  -- Example Subac schedule for local dev (admin-editable):
  -- Dhex Hoose: Sat, Mon, Wed (ISODOW 6, 1, 3); Kore: daily
  insert into public.lesson_requirements (lesson_type, level_id, mode, weekdays, weekly_target, effective_from)
  values
    ('subac', v_dhex_hoose, 'weekdays', array[6, 1, 3]::smallint[], null, '2020-01-01'),
    ('subac', v_kore,       'daily',    null,                       null, '2020-01-01')
  on conflict do nothing;

  -- Clearly fake demo students (skip if already seeded)
  if not exists (select 1 from public.students) then
    insert into public.students (full_name, age_at_enrollment, guardian_name, guardian_phone, current_level_id, chapters_completed, status)
    values
      ('Demo Student One',   8,  'Demo Guardian A', '+252610000001', v_alifley,    0.5, 'active'),
      ('Demo Student Two',   10, 'Demo Guardian B', '+252610000002', v_hoose,      3,   'active'),
      ('Demo Student Three', 12, 'Demo Guardian C', '+252610000003', v_dhex_hoose, 9,   'active'),
      ('Demo Student Four',  14, 'Demo Guardian D', '+252610000004', v_kore,       25,  'active'),
      ('Demo Student Five',  15, 'Demo Guardian E', '+252610000005', v_kore,       30,  'graduated');
  end if;
end $$;
