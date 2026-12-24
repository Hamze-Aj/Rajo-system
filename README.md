# RAJO Madrasah

Purpose-built management system for RAJO Madrasah (Quran-teaching institution).

## Architecture & Phase Status

- **Phase 1 (Complete):** Architecture, schema design, RLS matrix, and phased plan in `docs/PHASE1_ARCHITECTURE.md`.
- **Phase 2 (Complete):** Supabase PostgreSQL migrations, Row Level Security, scoring & ranking functions, `admin-users` Edge Function, and pgTAP test suite.
- **Phase 3+ (Upcoming):** React + TypeScript + Vite frontend (Teacher mobile-first workflow & Admin dashboard).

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

## Environment Variables

Copy `.env.example` to `.env.local` when setting up the frontend (Phase 3):

- `VITE_SUPABASE_URL` — Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable (or anon) key. **Never** put the service-role key in any `VITE_` variable.
- Edge Function secrets (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are configured server-side via `supabase secrets set`.

## Running Database Tests Locally

With Supabase CLI + Docker:

```bash
supabase start
supabase db reset
supabase test db
```
