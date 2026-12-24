# RAJO Madrasah

Purpose-built management system for **RAJO Madrasah** (Quran-teaching institution).

## Architecture & Phase Status

- **Phase 1 (Complete):** Architecture, schema design, RLS matrix, and phased plan in `docs/PHASE1_ARCHITECTURE.md`.
- **Phase 2 (Complete):** Supabase PostgreSQL migrations, Row Level Security, scoring & ranking functions, `admin-users` Edge Function, and pgTAP test suite (90/90 passing).
- **Phase 3 (Complete):** Vite + React + TypeScript + Tailwind CSS v4 application foundation, RAJO design system, typed Supabase client & data layer, email/password auth + password reset + deactivated-user guard, role-based routing, mobile Teacher shell, desktop Admin shell, and shared UI components.
- **Phase 4 (Complete):** Live Teacher mobile-first workflow (Today summary, Daily Attendance, Student Board with live Cashir / Cashir Dambeed / Subac bottom-sheet scoring, Students & Promotions, and Rankings) connected to the Supabase cloud backend.
- **Phase 5 (Complete):** Full Administrator desktop-first & responsive dashboard (Overview with 30-day trend & level performance, Students CRUD + typed-code deletion, Levels with DB non-overlap enforcement, Promotions, versioned Lesson Requirements & Scoring Rules, Rankings, paginated Reports with retention policy display, Teacher Activity with N/A vs % and per-staff breakdown, Staff Accounts via `admin-users` Edge Function, and Institution Settings) plus Subac quick-pick highlight fix.

- **Rankings + Late (2026-12-24):** ranking rows now show Subac points (`Subac 55`, remaining after deductions; `Subac N/A` when not required; `Subac —` when required but not yet assessed on daily). New `late` attendance status = present points − late deduction (10 − 3 = 7), deduction editable by admins on the Scoring page; late students are treated as attended (migrations 10 and 11).
- **Scoring update (2026-12-24):** 100-point day = Attendance 10 + Cashir 15 + Cashir Dambeed 20 + Subac 55 (Subac −5 per missed Ayah, floor 0). Applied as effective-dated scoring rule versions in migration 9 (`20261224000009_scoring_100_point_day.sql`).
- **Phase 6 (Complete):** QA pass. Fixed the 30-day attendance trend (days with no records and non-teaching days now show as gaps, never 0%; migration 8 adds is_teaching_day), the admin sidebar background on long pages (full-height background with a sticky menu), route-level code splitting (teacher phones no longer download admin screens or Recharts), the teacher My Account / Sign Out route (/teacher/account was missing), the teacher student profile route param mismatch (profile stuck on loading), admin Teacher Activity week controls overflowing at 390 px, and a friendly error page with "Try again" when a lazy route chunk fails to load (e.g. offline). pgTAP suite extended to 119 assertions (level non-overlap, Phase 5 admin RPCs admin-only, trend gaps).

## Manual Supabase dashboard step (before production)

- **Leaked password protection** is currently disabled (Supabase security advisor warning auth_leaked_password_protection). It cannot be changed through migrations or the MCP tools. Enable it in the Supabase Dashboard: Authentication -> Sign In / Providers -> Email -> "Prevent use of leaked passwords" (HaveIBeenPwned check). Note: Supabase offers this on paid plans; on the free plan it may be unavailable.

## Running the Frontend Locally

Requirements: Node.js 20+ and npm 10+.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase URL and publishable/anon key

# 3. Start the dev server
npm run dev
```

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite development server |
| `npm run build` | Type-check and build production bundle (`dist/`) |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across the codebase |
| `npm test` | Run Vitest unit and component tests |
| `npm run preview` | Preview the production build locally |

## Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

- `VITE_SUPABASE_URL` — Supabase project URL (e.g. `http://127.0.0.1:54321` for local Supabase CLI, or your hosted `https://<ref>.supabase.co`).
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable (or anon) key. **Never** put the `service_role` key in any `VITE_` variable.
- Edge Function secrets (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are configured server-side only via `supabase secrets set`.

## Backend Layout (`supabase/`)

- `supabase/config.toml` — Local Supabase CLI configuration (Postgres 17, public sign-up disabled).
- `supabase/migrations/` — Sequential SQL migrations:
  1. `20261224000001_initial_schema.sql` — `private` schema, enums, tables, `STD-0001` sequence, constraints, indexes.
  2. `20261224000002_rls_and_security.sql` — Role helpers, auth profile trigger, privilege hardening, audit triggers, RLS policies.
  3. `20261224000003_scoring_and_business_logic.sql` — Calendar helpers, rule resolution, scoring & Subac triggers, transactional write RPCs.
  4. `20261224000004_views_rankings_and_reports.sql` — `v_student_daily_points`, lesson states, teacher daily board, rankings, completion stats, teacher activity, admin overview.
  5. `20261224000005_seed_defaults.sql` — Default institution settings, 5 initial levels, versioned scoring & lesson rules.
- `supabase/seed.sql` — Local development demo data only (no real personal data).
- `supabase/functions/admin-users/index.ts` — Admin-only Edge Function for creating/updating staff accounts and resetting passwords.
- `supabase/tests/*.sql` — pgTAP test suites verifying schema, RLS, scoring/Subac, lesson states, rankings/promotions, completion/activity, and cascade deletion.

## Running Local Supabase & Database Tests

On a machine with Docker and the Supabase CLI:

```bash
supabase start
supabase db reset
supabase test db
```

Regenerating TypeScript database types after schema changes:

```bash
supabase gen types typescript --local > src/types/database.types.ts
```


## Removing Temporary Test Accounts & Demo Data (Before Production Use)

During Phase 4 verification, two clearly fake test staff accounts (`teacher.test@rajo-madrasah.test` and `admin.test@rajo-madrasah.test`) and 12 demo students (`Demo Student %`) were seeded into the cloud Supabase project. **Remove them before real institutional use** by running the following SQL in the Supabase SQL Editor:

```sql
begin;

-- 1. Delete demo students (cascades attendance, assessments, subac_entries, level history)
delete from public.students
where full_name like 'Demo Student %';

-- 2. Reset the student code sequence if no real students exist yet
-- select setval('public.student_code_seq', 1, false);

-- 3. Remove temporary Subac test overrides if you want to reconfigure from scratch
-- delete from public.lesson_requirements where lesson_type = 'subac' and level_id is not null;

-- 4. Delete temporary test staff accounts (cascades public.profiles)
delete from auth.users
where email in (
  'teacher.test@rajo-madrasah.test',
  'admin.test@rajo-madrasah.test'
);

commit;
```
