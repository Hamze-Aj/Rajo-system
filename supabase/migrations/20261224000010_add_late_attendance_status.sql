-- Late attendance status (confirmed 2026-12-24).
-- ALTER TYPE ... ADD VALUE cannot be used in the same transaction that uses the new
-- value, so the enum value is added in its own migration; everything that references
-- 'late' lives in 20261224000011.
alter type public.attendance_status add value if not exists 'late';
