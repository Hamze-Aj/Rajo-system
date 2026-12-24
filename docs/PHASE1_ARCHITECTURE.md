# RAJO Madrasah — Phase 1: Architecture, Database Design & Implementation Plan

Status: **Proposal for review.** Nothing in this document has been built or applied yet.
Scope: Phase 1 only (inspection, architecture, schema design, open questions, plan). No app code, no migrations, no Supabase changes.

---

## 1. Repository inspection findings

### 1.1 Rajo-system
| Check | Finding |
|---|---|
| Path | /home/hamze/repos/Rajo-system (laptop hamze-XPS-9315) |
| Git | Initialised, branch main, **no commits**, no files |
| package.json / configs / src | **None** |

The spec assumes an existing React + TypeScript + Vite project. **There isn't one.** Nothing can be reused or overwritten, so the proposal is to **scaffold a fresh Vite React-TS project** in this repo (npm create vite@latest . -- --template react-ts) and add the spec's libraries. This is not a deviation from the spec; it is the spec's intended stack, started from scratch.

Local toolchain on the laptop: Node v20.20.2, npm 10.8.2, git 2.43, Docker 29.8, psql 16. **Not installed:** Supabase CLI, Vercel CLI, GitHub CLI (gh), pnpm. The Supabase CLI can be used through npx supabase (or as a dev dependency) and needs Docker for the local database and pgTAP tests. Docker is available.

### 1.2 RAJO brand assets (read-only inspection)
Sources: /home/hamze/repos/RAJO-CHARITY (Next.js 16 + Tailwind CSS v4 site), public/rajo-logo-removebg-preview.png, ~/Downloads/rajo-logo.jpeg, ~/Downloads/rajo-logo.svg, ~/Downloads/Rajo Charity_V1.png.

- **Logo** (transparent PNG and JPEG): crescent moon in turquoise/teal (roughly #208090–#30b0b0), sprout leaves in mint/leaf green (roughly #50c090–#60c090), soil/earth in warm brown (roughly #503020–#604020), a light grey-white hand, and the wordmark "Rajo" in mint green with "charity" in brown. The stamp version (Rajo Charity_V1.png) is black on white. The SVG is a traced copy with many grey shades and is about 960 KB, so it is not suitable for the web as-is.
- **RAJO-CHARITY site tokens** (app/globals.css): --teal #0d766e, --green #357a54, --ink #1e293b, --muted #53616d, --line #dfe7e5, --soft #f5f8f7, --white #ffffff; darker teal hover #095e58.
- **Fonts:** DM Sans (body), Lora (display/headings), Noto Naskh Arabic (Arabic/Quran text).
- The RAJO-CHARITY code is Next.js, so its components are not reusable directly, but its **colours, fonts and logo are** the brand reference.

Proposed resolution of the brand vs spec difference: the spec asks for "deep green primary, warm cream background, gold accents", while the existing brand is teal/mint. Use a **deep green derived from the RAJO green (#0f5132 / #14532d range, close to #357a54)** as the primary for buttons and navigation, **RAJO teal #0d766e** as the secondary, and a **warm gold** accent. The mint/turquoise logo colours stay in the logo only. See section 9.

### 1.3 Supabase account (read-only)
- Organisation: **Codeon**.
- Projects: **mario pos**, region eu-west-1 (Ireland), status **INACTIVE** (paused). It belongs to a different product.
- **Recommendation: create a new, dedicated Supabase project for RAJO Madrasah** (for example rajo-madrasah, production) and optionally a second one or a branch for staging. Do not reuse "mario pos". Region: eu-west-1 or eu-central-1 are the closest to the Horn of Africa among common options; confirm at creation. Project creation is a billable/account action and needs the owner's approval. Nothing was created in Phase 1.
- The free tier pauses inactive projects, which is what happened to "mario pos". For a school used daily this is usually fine, but plan limits should be checked before go-live.

### 1.4 Hosting status
- No GitHub remote is configured for Rajo-system, and no commits exist. gh is not installed or logged in on the laptop.
- No Vercel project is linked.

---

## 2. Stack and architecture

### 2.1 Stack (as specified)
| Layer | Choice |
|---|---|
| Frontend | React 19, TypeScript (strict), Vite, Tailwind CSS v4, shadcn/ui (Radix primitives), React Router, Zustand (only for auth/session + small UI state), React Hook Form + Zod, Recharts, Lucide React |
| Data access | @supabase/supabase-js (typed with generated database.types.ts) |
| Backend | Supabase: PostgreSQL, Auth, RLS, functions, views, triggers, Edge Functions (only where needed) |
| Hosting | Vercel (SPA), Supabase, GitHub |

No separate Node/Express server.

### 2.2 Architectural separation
- **Database = source of truth for business rules.** Scoring (including Subac deductions), lesson requirements, the four lesson states, daily points, rankings, completion statistics and teacher activity are computed in Postgres functions/views. The frontend displays results and never recomputes scores.
- **RLS + SECURITY DEFINER functions = authorization.** UI route guards are only for user experience.
- **Edge Functions** only for operations that need the service role (user management) or privileged orchestration.
- **Frontend** handles presentation, input validation (Zod mirrors DB constraints for fast feedback, but the DB remains authoritative) and optimistic UI where safe.

### 2.3 Proposed folder structure
~~~
Rajo-system/
├─ docs/
│  ├─ PHASE1_ARCHITECTURE.md
│  └─ DEPLOYMENT.md                 (Phase 7)
├─ public/
│  ├─ rajo-logo.png                 (copied from RAJO-CHARITY, transparent)
│  └─ favicon / icons
├─ src/
│  ├─ app/                          # router, providers, route guards
│  │  ├─ router.tsx
│  │  ├─ providers.tsx
│  │  └─ guards/ (RequireAuth, RequireRole)
│  ├─ components/
│  │  ├─ ui/                        # shadcn/ui primitives
│  │  ├─ layout/                    # TeacherShell (bottom nav), AdminShell (sidebar)
│  │  └─ common/                    # EmptyState, ErrorState, ConfirmDialog, DatePicker
│  ├─ features/
│  │  ├─ auth/
│  │  ├─ teacher/
│  │  │  ├─ daily-board/            # student cards, lesson indicators
│  │  │  ├─ attendance/
│  │  │  ├─ assessment/             # assessment panel: Cashir, Cashir Dambeed, Subac
│  │  │  ├─ rankings/
│  │  │  └─ students/
│  │  ├─ admin/
│  │  │  ├─ overview/  ├─ students/  ├─ levels/  ├─ lesson-config/
│  │  │  ├─ scoring-config/  ├─ rankings/  ├─ reports/  ├─ teacher-activity/
│  │  │  └─ users/  └─ settings/
│  │  └─ promotions/
│  ├─ lib/
│  │  ├─ supabase.ts                # client from VITE_ env vars (anon/publishable key only)
│  │  ├─ dates.ts                   # institution timezone helpers
│  │  ├─ format.ts
│  │  └─ errors.ts                  # map Postgres errors to friendly messages
│  ├─ stores/                       # auth store (Zustand)
│  ├─ types/database.types.ts       # generated: supabase gen types
│  ├─ styles/index.css              # Tailwind v4 @theme tokens
│  └─ main.tsx
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                   # timestamped SQL: schema, functions, RLS, seeds
│  ├─ seed.sql                      # dev/demo data only
│  ├─ tests/                        # pgTAP tests
│  └─ functions/
│     ├─ admin-create-user/
│     ├─ admin-update-user/
│     └─ admin-reset-password/
├─ .env.example
├─ vercel.json                      # SPA rewrites
└─ package.json
~~~

### 2.4 Data fetching
- One RPC per screen where possible, for example rpc_teacher_daily_board(date) returns all students with attendance, lesson states, scores and completed count in a single call. This avoids N+1 requests on phones.
- After saving an assessment or attendance, re-fetch only that day's board (or patch the returned row from the RPC response) so cards update immediately without a page refresh.
- Supabase Realtime is optional. It isn't needed for ~35 students and one or a few teachers; a simple refetch after each save is enough. It can be added later if several teachers work at the same time.
- No offline sync (online-only release). If a save fails, the UI shows an error and a retry, keeps the entered value, and never reports success before the database confirms it.

---

## 3. Database schema

Conventions: uuid primary keys (gen_random_uuid()), timestamptz for audit timestamps, date for the institution's calendar day (computed in the institution timezone), numeric for scores, and enums or check-constrained text for statuses. All tables have RLS enabled.

### 3.1 Enums
~~~sql
create type app_role        as enum ('admin', 'teacher');
create type student_status  as enum ('active', 'inactive', 'graduated', 'suspended');
create type attendance_status as enum ('present', 'absent');      -- extendable: 'late', 'excused' (open question)
create type lesson_type     as enum ('cashir', 'cashir_dambeed', 'subac');
create type requirement_mode as enum ('daily', 'weekdays', 'weekly_target', 'not_required');
create type promotion_status as enum ('pending', 'approved', 'rejected');
~~~

### 3.2 profiles (staff accounts)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | FK → auth.users(id) ON DELETE CASCADE |
| full_name | text NOT NULL | |
| role | app_role NOT NULL DEFAULT 'teacher' | never writable by the user directly |
| is_active | boolean NOT NULL DEFAULT true | deactivated accounts lose access |
| phone | text NULL | optional |
| created_at / updated_at | timestamptz | |

- Created by a trigger on auth.users insert (handle_new_user), always with role teacher unless an admin-only path sets admin. Public sign-up is **disabled** in Supabase Auth; accounts are created by admins.
- Column privileges: REVOKE UPDATE ON profiles FROM authenticated, then GRANT UPDATE (full_name, phone). Role and is_active change only through an admin RPC/Edge Function.
- A trigger blocks role/is_active changes unless the caller is an active admin (defence in depth on top of grants).

### 3.3 levels
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text NOT NULL UNIQUE | Alifley, Hoose, Dhex Hoose, Dhex Kore, Kore |
| sort_order | smallint NOT NULL UNIQUE | display/progression order |
| min_chapters | numeric(5,2) NOT NULL | configurable |
| max_chapters | numeric(5,2) NOT NULL | configurable |
| is_active | boolean NOT NULL DEFAULT true | levels are deactivated, not deleted, once referenced |
| created_at / updated_at | timestamptz | |

- CHECK (min_chapters >= 0 AND max_chapters >= min_chapters).
- Overlaps are allowed or rejected depending on the answer to open question 14. Suggested: warn, don't block, because ranges are guidance only and never trigger promotion.
- Seed (proposal only): Alifley 0–1, Hoose 1–5, Dhex Hoose 6–14, Dhex Kore 15–22, Kore 23–30. The 1-chapter overlap between Alifley and Hoose is flagged.

### 3.4 students
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | internal key |
| student_code | text NOT NULL UNIQUE | STD-0001 … generated from a sequence, never reused |
| full_name | text NOT NULL CHECK (length(trim(full_name)) > 0) | |
| date_of_birth | date NULL | preferred; age is derived |
| age_at_enrollment | smallint NULL CHECK (age_at_enrollment BETWEEN 3 AND 99) | fallback when DOB unknown |
| guardian_name | text NOT NULL | |
| guardian_phone | text NOT NULL | validated format (lenient, Somali/Ethiopian numbers) |
| enrollment_date | date NOT NULL DEFAULT current institution date | |
| current_level_id | uuid NOT NULL FK → levels(id) ON DELETE RESTRICT | changed only by promotion RPC |
| chapters_completed | numeric(5,2) NOT NULL DEFAULT 0 CHECK (>= 0) | |
| previous_progress_note | text NULL | "previous memorization progress" |
| status | student_status NOT NULL DEFAULT 'active' | |
| created_by | uuid FK → profiles(id) | |
| created_at / updated_at | timestamptz | |
| archived_at | timestamptz NULL | only if soft delete is chosen (open question 8) |

- CHECK (date_of_birth IS NOT NULL OR age_at_enrollment IS NOT NULL).
- Student code generation:
~~~sql
create sequence students_code_seq start 1;
-- BEFORE INSERT trigger:
new.student_code := 'STD-' || lpad(nextval('students_code_seq')::text, 4, '0');
~~~
  A sequence never hands out the same number twice, even under concurrent inserts, and deleted numbers are not reused. After STD-9999 the code simply grows to 5 digits.
- Indexes: (status), (current_level_id), (full_name) for search; trigram index optional (unnecessary at 35 rows).
- Teachers get read access only; insert/update/delete are admin-only (except promotion, see 3.5).

### 3.5 student_level_history (promotions)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| student_id | uuid NOT NULL FK → students(id) ON DELETE CASCADE | |
| from_level_id | uuid NULL FK → levels(id) ON DELETE RESTRICT | NULL for the initial placement |
| to_level_id | uuid NOT NULL FK → levels(id) ON DELETE RESTRICT | |
| effective_date | date NOT NULL | the day the new level applies |
| status | promotion_status NOT NULL DEFAULT 'pending' | supports multi-teacher approval workflow |
| requested_by | uuid FK → profiles(id) | teacher or admin |
| approved_by | uuid NULL FK → profiles(id) | |
| approved_at | timestamptz NULL | |
| note | text NULL | |
| created_at | timestamptz | |

- Index: (student_id, effective_date DESC).
- Promotion RPC promote_student(student_id, to_level_id, effective_date, note) runs in one transaction: checks the caller is an active teacher or admin (per the approval rule in question 6), inserts the history row as approved, and updates students.current_level_id. Direct UPDATE of students.current_level_id is not granted to the app roles except admins doing a correction, which is also logged.
- Nothing promotes automatically from chapters_completed.
- Historical level for any record comes from the record's own level_at_time snapshot, so later promotions never change past rankings.

### 3.6 attendance
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| student_id | uuid NOT NULL FK → students(id) ON DELETE CASCADE | |
| attendance_date | date NOT NULL | |
| status | attendance_status NOT NULL | present / absent (late/excused if approved) |
| points | numeric(6,2) NOT NULL | snapshot computed by trigger from scoring config at save time |
| level_at_time | uuid NOT NULL FK → levels(id) ON DELETE RESTRICT | snapshot of the student's level that day |
| scoring_rule_version | int | which scoring config produced points |
| recorded_by | uuid NOT NULL FK → profiles(id) | teacher activity |
| created_at / updated_at | timestamptz | |
| updated_by | uuid NULL FK → profiles(id) | |

- **UNIQUE (student_id, attendance_date)**: prevents duplicate attendance.
- Indexes: (attendance_date), (student_id, attendance_date), (recorded_by, attendance_date).
- Saved in bulk through RPC save_attendance(date, jsonb[{student_id, status}]) using INSERT … ON CONFLICT (student_id, attendance_date) DO UPDATE, in one transaction.
- Changing present → absent when assessments already exist that day is rejected unless it is an admin-authorised correction (question 5).

### 3.7 assessments
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| student_id | uuid NOT NULL FK → students(id) ON DELETE CASCADE | |
| assessment_date | date NOT NULL | |
| lesson_type | lesson_type NOT NULL | |
| level_at_time | uuid NOT NULL FK → levels(id) ON DELETE RESTRICT | **snapshot**; historical rankings use this |
| raw_score | numeric(6,2) NULL | Cashir / Cashir Dambeed score entered by teacher |
| missed_ayahs | smallint NULL CHECK (missed_ayahs >= 0) | Subac only |
| deduction | numeric(6,2) NULL | Subac: missed_ayahs × deduction_per_missed (snapshot) |
| final_score | numeric(6,2) NOT NULL | points contributed; computed by trigger |
| max_score_at_time | numeric(6,2) NULL | snapshot of the configured maximum (NULL if Subac has none) |
| is_required_at_time | boolean NOT NULL | whether the lesson was required for this level on that day |
| scoring_rule_version | int NOT NULL | |
| note | text NULL | |
| recorded_by | uuid NOT NULL FK → profiles(id) | |
| created_at / updated_at | timestamptz | |
| updated_by | uuid NULL FK → profiles(id) | |

- **UNIQUE (student_id, assessment_date, lesson_type)**: one assessment per lesson per student per day; re-saving edits the same row (upsert).
- CHECK: Cashir/Cashir Dambeed require raw_score and missed_ayahs IS NULL; Subac requires missed_ayahs.
- Indexes: (assessment_date, lesson_type), (student_id, assessment_date), (level_at_time, assessment_date), (recorded_by, assessment_date).
- BEFORE INSERT/UPDATE trigger:
  1. Rejects if the student is not active on that date (optional) or has no attendance record.
  2. Rejects if attendance = absent, unless app.admin_correction is set by an admin RPC.
  3. Fills level_at_time from the student's level (or from history for back-dated entries).
  4. Validates the score against the scoring config in force on that date.
  5. Computes final_score (Subac deduction automatically).
  6. Sets recorded_by = auth.uid() and enforces the edit window for past dates.

### 3.8 Scoring configuration
**scoring_rules** (versioned, effective-dated so changes never rewrite history)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| version | int NOT NULL | increments per change |
| lesson_type | lesson_type NOT NULL | |
| min_score | numeric(6,2) NOT NULL DEFAULT 0 | |
| max_score | numeric(6,2) NULL | Cashir 10, Cashir Dambeed 20; Subac NULL until decided |
| subac_starting_score | numeric(6,2) NULL | Subac only; configurable; NULL = "no starting score" mode (question 1) |
| subac_deduction_per_missed | numeric(6,2) NULL | 5 by default, still stored as config |
| subac_floor | numeric(6,2) NULL | NULL = no floor imposed (question 1) |
| strong_threshold | numeric(6,2) NULL | card colour "strong" (question 3) |
| effective_from | date NOT NULL | |
| created_by / created_at | | |

- UNIQUE (lesson_type, effective_from).
- Attendance points live in **institution_settings** or in a scoring row for attendance: present_points = 10, absent_points = 0 (configurable).

### 3.9 Lesson requirements configuration
**lesson_requirements** (per lesson type, per level, effective-dated)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| lesson_type | lesson_type NOT NULL | |
| level_id | uuid NULL FK → levels(id) ON DELETE CASCADE | NULL = applies to all levels |
| mode | requirement_mode NOT NULL | daily / weekdays / weekly_target / not_required |
| weekdays | smallint[] NULL | ISO weekday numbers (1=Mon … 7=Sun) when mode = weekdays |
| weekly_target | smallint NULL CHECK (weekly_target BETWEEN 0 AND 7) | number of Subac sessions per week when mode = weekly_target |
| effective_from | date NOT NULL | |
| created_by / created_at | | |

- UNIQUE (lesson_type, level_id, effective_from). A level-specific row overrides the all-levels row.
- Seed proposal: Cashir daily for all levels; Cashir Dambeed daily for all levels; Subac rows per level **left unconfigured or set to a clearly marked placeholder** until question 2 is answered. Until Subac is configured, Subac shows as "not configured" rather than assuming required or not required.

### 3.10 Institution settings
**institution_settings** (single row, id = 1)
| Column | Type | Default / note |
|---|---|---|
| timezone | text | 'Africa/Mogadishu' (question 11) |
| week_start_day | smallint | Saturday = 6 proposed (question 10) |
| teaching_days | smallint[] | which weekdays classes run (question 13) |
| attendance_present_points | numeric | 10 |
| attendance_absent_points | numeric | 0 |
| teacher_edit_window_days | int | e.g. 0 = today only (question 5) |
| ranking_tie_method | text | 'dense_rank' |
| absent_in_rankings | boolean | include absent students with 0 attendance points (question 16) |
| retention_months | int NULL | NULL = keep indefinitely; ~2 months is the viewing window, not deletion (question 7) |
| auto_delete_enabled | boolean | **false**, locked until confirmed |
| updated_by / updated_at | | |

Admin-only writes. Readable by teachers where needed (timezone, week start).

### 3.11 Audit log / teacher activity
**audit_log**
| Column | Type | Notes |
|---|---|---|
| id | bigint identity PK | |
| actor_id | uuid NULL FK → profiles(id) ON DELETE SET NULL | |
| action | text NOT NULL | insert / update / delete / promote / role_change / correction / config_change |
| table_name | text NOT NULL | |
| record_id | text | |
| old_data / new_data | jsonb | |
| created_at | timestamptz NOT NULL DEFAULT now() | |

- Filled by triggers on attendance, assessments, students, levels, scoring_rules, lesson_requirements, institution_settings, profiles.
- Index: (created_at DESC), (actor_id, created_at DESC), (table_name, record_id).
- Admin read-only; nobody can update or delete audit rows through the API.
- Teacher activity itself is **derived** from attendance.recorded_by / assessments.recorded_by and timestamps, so no separate activity table is needed.

### 3.12 Archive (only if retention requires it)
archive_attendance and archive_assessments with the same columns, or a single archive schema. Moving rows is a manual, admin-confirmed action, and is never automatic in v1.

### 3.13 Relationships and cascades
~~~
auth.users 1─1 profiles
levels 1─* students (current_level_id, RESTRICT)
students 1─* student_level_history (CASCADE)
students 1─* attendance (CASCADE)        attendance *─1 levels (level_at_time, RESTRICT)
students 1─* assessments (CASCADE)      assessments *─1 levels (level_at_time, RESTRICT)
levels 1─* lesson_requirements (CASCADE)
profiles 1─* attendance/assessments (recorded_by, RESTRICT or SET NULL — see question 8)
~~~
Hard-deleting a student removes their attendance, assessments and level history (as the spec's cascade intends). If soft delete is chosen instead, the student is hidden and records are kept. Level deletion is blocked while referenced.

---

## 4. Row Level Security and permissions

Helper functions (SECURITY DEFINER, STABLE, fixed search_path):
~~~sql
current_app_role()  -- returns role of auth.uid() if is_active, else NULL
is_admin()          -- current_app_role() = 'admin'
is_staff()          -- current_app_role() in ('admin','teacher')
~~~
Using SECURITY DEFINER helpers avoids recursive RLS on profiles.

### 4.1 Policy matrix
| Table | Teacher SELECT | Teacher INSERT | Teacher UPDATE | Teacher DELETE | Admin |
|---|---|---|---|---|---|
| profiles | own row + staff list (names) | no | own full_name/phone only (column grant); **never role / is_active** | no | all; role changes via admin function |
| students | yes (read) | no | no (except via promotion RPC if teachers approve) | no | full CRUD |
| levels | yes | no | no | no | full (deactivate instead of delete when referenced) |
| student_level_history | yes | via promotion RPC | no | no | full |
| attendance | yes | yes, within edit window, recorded_by = auth.uid() | yes within edit window / own records | no | full, incl. corrections to past dates |
| assessments | yes | yes, within edit window, if student present | yes within edit window | own within window (undo mistaken entry) | full |
| scoring_rules | yes (read, needed to show max scores) | no | no | no | full |
| lesson_requirements | yes (read) | no | no | no | full |
| institution_settings | yes (read) | no | no | no | update |
| audit_log | no | no (triggers only) | no | no | read |

- Anonymous users have no access to any table.
- Inactive profiles (is_active = false) fail is_staff() and lose all access.
- Views are created with security_invoker = true (Postgres 15+) so the caller's RLS applies. Report RPCs are SECURITY DEFINER only when they must aggregate across restricted tables, and they check is_staff()/is_admin() internally.
- Edit-window rule enforced in WITH CHECK / trigger: teachers may write rows where attendance_date/assessment_date is between today − teacher_edit_window_days and today (institution timezone). Future dates are rejected.
- **Teacher self-elevation is prevented** by: no INSERT policy on profiles for users, column-level UPDATE revoked for role and is_active, a guard trigger, and role changes only through an admin-only Edge Function/RPC. Roles are not read from user-editable JWT metadata for authorization; the profiles table is authoritative.

---

## 5. Database functions and views

### 5.1 Calendar helpers
- institution_today() → date in institution_settings.timezone.
- week_bounds(d) → (start, end) using week_start_day.
- month_bounds(d).

### 5.2 Requirement resolution
- lesson_requirement_for(level_id, lesson_type, date) → mode, weekdays, weekly_target (level-specific row, else all-levels row, effective on that date).
- is_lesson_required_on(student/level, lesson_type, date) → boolean.
  - daily → true on teaching days.
  - weekdays → date's weekday ∈ weekdays.
  - weekly_target → **question 2/17**: either (a) required on configured days, or (b) counted per week: the weekly target is met when the number of Subac assessments in the week ≥ target, and daily "required" is only shown on scheduled days. Proposed: allow both modes in config.

### 5.3 Scoring
- compute_assessment_score(...) trigger function:
  - Cashir / Cashir Dambeed: final_score = raw_score; CHECK min_score ≤ raw_score ≤ max_score of the rule effective that day.
  - Subac: deduction = missed_ayahs × subac_deduction_per_missed. If subac_starting_score is configured: final_score = starting − deduction, then apply floor only if subac_floor is configured. If no starting score is configured: the stored value is the deduction (see question 1 for how it enters rankings).
- Attendance points trigger: present → attendance_present_points, absent → attendance_absent_points.

### 5.4 The four lesson states
View/function student_lesson_states(date) returns one row per active student × lesson type:
| State | Condition |
|---|---|
| absent | attendance recorded and status = absent |
| completed | present and an assessment exists for that lesson |
| not_required | present, no assessment, lesson not required for the level on that date |
| not_assessed | present, no assessment, lesson required |
| attendance_pending | no attendance recorded yet for that student today |
| not_configured | Subac requirement not configured for that level |

Card fields:
- completed_count = number of lesson types with an assessment today (0–3), as the spec defines the big number.
- required_count and missing_required_count for "unfinished lessons" indicators.
- performance = strong / weak per completed lesson, from strong_threshold (question 3). Colours apply only to completed lessons.
- Absent students: greyed-out, disabled card.

RPC rpc_teacher_daily_board(p_date) returns all of the above in one result.

### 5.5 Daily points and rankings
- v_student_daily_points: per student per date:
  points = attendance.points + Σ assessments.final_score (only recorded assessments; missing or non-required lessons add nothing and are not treated as failures).
  Also carries level_for_day = attendance.level_at_time (fallback: level from history).
- rpc_rankings(p_period 'daily'|'weekly'|'monthly', p_anchor_date, p_scope 'overall'|'level', p_level_id NULL):
  - Resolves the period range in the institution timezone.
  - Sums daily points over the range.
  - Level rankings group by the level in effect during the period. If a student changed level mid-period, points earned at each level count in that level's ranking (question 15).
  - Excludes deleted students; includes or excludes inactive/suspended/graduated per question 16.
  - Rank = dense_rank() OVER (ORDER BY total_points DESC) (ties share a rank, next rank is consecutive). Option to use rank() if preferred.
  - Returns student code, name, level, total points, attendance points, per-lesson points, rank.
- Most improved (admin): difference between current period points and previous period points, only when both periods have data.

### 5.6 Completion and teacher activity
- rpc_lesson_completion(p_from, p_to, p_group_by 'day'|'week'|'level'):
  For each lesson type: required = count of (student, day) where the student was present and the lesson was required; completed = those with an assessment; completion_pct = completed / required. **If required = 0 → NULL, displayed as N/A, never 0%.**
- rpc_teacher_activity_week(p_week_start): per day and per teacher: attendance taken (x / active students), Cashir %, Cashir Dambeed %, Subac % (or N/A), present students assessed, required assessments missing, last entry time.
- Unrecorded required assessments are reported as "missing records", separate from student performance scores.
- Subac weekly targets: completion = sessions done / weekly target per student, capped at 100%, aggregated per level.

### 5.7 Admin overview
- rpc_admin_overview(p_date): student counts by status; today's attendance (present, absent, rate); today's/this week's/this month's points; points by level; completion per lesson; top students; attendance trend series (for charts) over a date range.
- Aggregations run in SQL; the browser never downloads raw history.

### 5.8 Transactions
- save_attendance, save_assessment (upsert), promote_student, admin_correct_attendance, and delete_student run as single-statement or plpgsql functions, so multi-row changes are atomic.

---

## 6. Edge Functions

| Function | Why | Authorization |
|---|---|---|
| admin-create-user | Creating Auth users needs the service role (auth.admin.createUser / invite). The service role stays server-side only. | Verify caller JWT, check profiles.role = admin and is_active, then create the user and set profile role. |
| admin-update-user | Change role, activate/deactivate, change email | Same admin check; refuse to demote/deactivate the last active admin |
| admin-reset-password | Send reset or set a temporary password | Admin check |
| archive-history (later, optional) | Only if a retention/archiving policy is approved | Admin check; disabled by default |

Everything else (attendance, assessments, rankings, reports, promotions) is handled by Postgres RPCs under RLS.

---

## 7. Frontend routes

### 7.1 Public
- /login: email + password (no public sign-up)
- /reset-password
- / → redirects by role: teacher → /teacher, admin → /admin

### 7.2 Teacher (mobile-first, bottom navigation: Today · Students · Rankings · Me)
| Route | Purpose |
|---|---|
| /teacher | Daily dashboard: date, attendance status, "Take attendance" / "Continue to board", quick summary (present/absent, missing required lessons) |
| /teacher/attendance | Attendance list: big Present/Absent toggles per active student, save all |
| /teacher/board | Daily student board: cards with big completed count, lesson indicators, absent cards greyed out; tap card → assessment panel (bottom sheet, no page change) |
| /teacher/board?student=ID | Same board with the assessment panel open (deep link / back button friendly) |
| /teacher/students | Active students list + search |
| /teacher/students/:id | Simple student profile: ID, name, age, guardian, level, progress, attendance and performance stats; "Propose/approve promotion" if allowed |
| /teacher/rankings | Daily / weekly / monthly, overall / by level |
| /teacher/history/:date | View a past day (edit only within the allowed window) |
| /teacher/account | Profile, change password, sign out |

Assessment panel: three lesson tiles (Cashir, Cashir Dambeed, Subac) with current state; tapping one opens a numeric score pad (Cashir 0–10, Cashir Dambeed 0–20) or a missed-Ayahs counter for Subac with the computed deduction shown; Save → returns to the panel/board with the card updated.

### 7.3 Admin (desktop-first, responsive sidebar; collapses to drawer on mobile)
| Route | Purpose |
|---|---|
| /admin | Overview dashboard: student counts, points, attendance, completion, top students, teacher activity summary |
| /admin/students | Table with search, status and level filters, pagination |
| /admin/students/new, /admin/students/:id/edit | Registration / edit |
| /admin/students/:id | Profile + history; delete with typed confirmation |
| /admin/levels | Level definitions and ranges |
| /admin/promotions | Pending promotions (if approval workflow needs it) and promotion history |
| /admin/lesson-config | Requirements per lesson and level, Subac schedules/targets |
| /admin/scoring | Scoring rules (max scores, Subac starting score/deduction/floor, strong thresholds, attendance points), version history |
| /admin/attendance | Attendance records by date, corrections |
| /admin/rankings | Daily/weekly/monthly, overall/level, most improved |
| /admin/reports | Performance, attendance trends, lesson completion, date filters, CSV export (optional) |
| /admin/teacher-activity | Daily and weekly teacher completion table (N/A aware) |
| /admin/users | Accounts, roles, activation |
| /admin/settings | Timezone, week start, teaching days, edit window, retention (view only until decided) |
| /admin/audit | Audit log viewer (optional) |

Admins can also open the teacher views if they need to record on a teacher's behalf (question 18).

---

## 8. Design tokens (from RAJO brand + spec direction)

~~~css
@theme {
  /* Brand */
  --color-primary: #14532d;        /* deep green (spec), harmonised with RAJO green #357a54 */
  --color-primary-hover: #0f3f23;
  --color-secondary: #0d766e;      /* RAJO teal from RAJO-CHARITY */
  --color-accent: #c8a24a;         /* warm gold */
  --color-brand-mint: #5dca9a;     /* logo mint, decorative only */

  /* Surfaces */
  --color-background: #faf6ee;     /* warm cream */
  --color-surface: #ffffff;
  --color-surface-muted: #f5f1e8;
  --color-border: #e6e0d3;

  /* Text */
  --color-foreground: #1e293b;     /* ink from RAJO-CHARITY */
  --color-muted-foreground: #53616d;

  /* Lesson states */
  --color-strong: #2e7d4f;         /* green */
  --color-weak: #c2413a;           /* red */
  --color-not-done: #94a3b8;       /* neutral grey outline */
  --color-na: #cbd5e1;             /* N/A */
  --color-absent: #e5e7eb;         /* greyed card */

  /* Shape */
  --radius-card: 1rem;
  --shadow-card: 0 1px 2px rgb(30 41 59 / 6%), 0 4px 12px rgb(30 41 59 / 5%);

  /* Type */
  --font-sans: "DM Sans", system-ui, sans-serif;
  --font-display: "Lora", Georgia, serif;
  --font-arabic: "Noto Naskh Arabic", serif;
}
~~~
- Touch targets ≥ 44×44 px on teacher screens; score entry via large number buttons.
- Lesson states also use icons/labels, not colour alone (accessibility).
- Logo: use the transparent PNG (public/rajo-logo-removebg-preview.png from RAJO-CHARITY). Consider a compressed/WebP version.
- Final colour values to be confirmed visually against the logo in Phase 3.

---

## 9. Testing approach

### 9.1 Database (pgTAP via supabase test db, runs locally in Docker)
- Schema: unique constraints (attendance per student/date, assessment per student/date/lesson), student_code format and uniqueness, FK cascades on student delete.
- Scoring: Cashir range 0–10, Cashir Dambeed 0–20, out-of-range rejected; Subac deduction 0/1/2 missed → 0/5/10; starting score and floor only applied when configured.
- Attendance: absent student cannot receive assessments; admin correction path works.
- Requirements: the four states; Subac not required → not_required, excluded from completion denominator; required = 0 → N/A.
- Promotions: no automatic promotion; promotion writes history and updates level; level_at_time on old assessments unchanged.
- Rankings: daily/weekly/monthly ranges, week start day, timezone boundary, ties (dense_rank), level vs overall, deleted students excluded, historical levels respected.
- Teacher activity: per-day percentages, N/A vs 0%.
- RLS: as teacher, cannot update own role, cannot write scoring/levels/settings, cannot edit outside window, cannot read audit log; as anon, no access; as admin, full access. Tests use set local role authenticated with simulated JWT claims.

### 9.2 Frontend (Vitest + React Testing Library)
- Utility functions (date/period formatting in institution timezone, state → colour mapping).
- Components: attendance list, student card states, assessment panel validation (Zod), confirmation dialogs.
- Route guards: teacher cannot open /admin/*.

### 9.3 End-to-end / manual (Phase 6)
- Optional Playwright for the teacher daily flow on mobile viewport sizes (360×800 Android, 390×844 iPhone) and admin dashboard at desktop and tablet widths.
- Manual checks on a real phone over a normal connection.

---

## 10. Phased implementation plan

| Phase | Work | Exit criteria |
|---|---|---|
| 1 | This document | Owner approves architecture and answers open questions |
| 2 Database & backend | Scaffold repo + Supabase CLI config; migrations for enums, tables, sequences, triggers, functions, views, RLS; seed levels and defaults; pgTAP tests; Edge Functions for user management; generate TS types | All pgTAP tests pass locally; RLS verified per role |
| 3 Foundation | Vite React-TS scaffold, Tailwind v4 tokens, shadcn/ui setup, router, auth screens, role guards, teacher/admin shells, shared states (loading/error/empty/confirm) | Login → correct role home; guards enforced |
| 4 Teacher | Daily dashboard, attendance, board cards, assessment panel (Cashir, Cashir Dambeed, Subac), instant updates, rankings, student list/profile | Full daily flow works on a phone without refresh |
| 5 Admin | Overview, students, levels, promotions, lesson config, scoring config, rankings, reports, teacher activity, users, settings | Admin can configure rules and see institution performance |
| 6 Testing & QA | Full test list from spec §19 Phase 6, mobile responsiveness, error handling | Tests pass; issues fixed |
| 7 Deployment | Initial commit and GitHub repo (owner creates/approves), Vercel project with SPA rewrites and env vars, Supabase production project + migrations pushed, Auth settings (disable sign-up, redirect URLs), first admin account bootstrap, docs/DEPLOYMENT.md | Production works end to end |

Environment variables (frontend): VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY (or anon key). The service role key is only an Edge Function secret on Supabase, never in Vercel frontend env with a VITE_ prefix.

Deployment notes: no GitHub remote or Vercel project exists yet; creating them needs the owner's accounts and approval. vercel.json will rewrite all routes to /index.html for React Router.

---

## 11. Open business-rule questions (need the owner's decision)

1. **Subac scoring:** What is the Subac starting/maximum score, if any? If none, should Subac contribute to rankings as a negative deduction, as 0 unless configured, or not at all? Is there a floor (e.g. 0), or can the Subac score go negative?
2. **Subac schedule per level:** For each level (Alifley, Hoose, Dhex Hoose, Dhex Kore, Kore): is Subac required, and is it daily, on specific weekdays, or a weekly target (how many sessions per week)?
3. **Strong vs weak thresholds:** For card colours, what score counts as "strong" (green) for Cashir (out of 10), Cashir Dambeed (out of 20) and Subac (e.g. max missed Ayahs)?
4. **Attendance statuses:** Are Present/Absent enough, or are Late and/or Excused needed? If so, how many points does each give?
5. **Editing past days:** Can teachers edit attendance/assessments from earlier days? For how long (today only, 1 day, a week)? Can a teacher change a student from present to absent after assessments were recorded, or is that an admin-only correction?
6. **Promotion approval with multiple teachers:** Can any teacher approve a promotion, only the student's teacher, or must an admin approve? Can teachers promote downward (demote)?
7. **Retention:** Keep all history indefinitely, archive after N months, or delete after N months? Is "two months" only the default viewing window? (No automatic deletion will be built until confirmed.)
8. **Deletion policy:** Hard delete students with cascade to their records (as the spec suggests), or soft delete/archive so records remain for reporting? Should deleted students' points disappear from past rankings and statistics?
9. **Optional lessons:** If a student does a lesson that was not required that day (e.g. Subac on a non-Subac day), can it be recorded, and do its points count?
10. **Week start:** Which day starts the week for weekly rankings and reports (Saturday, Sunday or Monday)?
11. **Timezone:** Use Africa/Mogadishu (UTC+3) as the institution timezone? (It is the same offset as Africa/Addis_Ababa.)
12. **UI language:** Somali, English, or both (with a switch)? Should lesson names stay as Cashir, Cashir Dambeed, Subac?
13. **Teaching days:** Which days of the week does the Madrasah hold classes? Are there holidays that should be excluded from completion statistics?
14. **Level ranges:** The proposed ranges overlap at 1 chapter (Alifley "1 or less", Hoose "1–5"). Which level does exactly 1 chapter belong to? Are fractional chapters (e.g. 1.5) used?
15. **Level ranking after promotion:** If a student changes level mid-week/month, should their points in level rankings be split by the level at the time, or all counted under their current level?
16. **Ranking eligibility:** Do absent students appear in daily rankings (with attendance 0)? Are inactive, suspended or graduated students included in rankings for periods when they were active?
17. **Completed count on cards:** The big number counts completed lesson types (0–3). Should it also show how many were required (e.g. "2 of 2") when Subac is not required?
18. **Admin recording:** Should admins be able to record attendance and assessments themselves, or only teachers?
19. **Accounts:** Will teachers log in with email + password, or is phone/username preferred? Who creates the first admin account?
20. **Supabase project:** Approve creating a new dedicated Supabase project (the only existing one, "mario pos", is paused and unrelated)? Which region?

---

## 12. Decisions proposed by default (applied only if the owner agrees)
- New dedicated Supabase project; fresh Vite React-TS scaffold.
- Business rules in Postgres; one RPC per screen.
- dense_rank for ties; snapshot level_at_time and scoring values on every record.
- Versioned, effective-dated scoring and requirement configuration.
- No automatic deletion; retention configurable and disabled.
- Public sign-up disabled; admins create accounts via Edge Function.

---

## 13. Phase 2 Confirmed Rule Decisions (Implemented)

All values below are stored in versioned/admin-configurable tables (`institution_settings`, `scoring_rules`, `lesson_requirements`, `levels`) and never hardcoded:

- **Subac scoring:** Each student starts each day at `100` (`subac_starting_score = 100`). Each missed Ayah deducts `5` (`subac_deduction_per_ayah = 5`). Multiple Subac entries on the same day are logged in `subac_entries` and deduct cumulatively from that same daily 100 via `rpc_record_subac_entry`. Score floor is `0` (`subac_floor = 0`), never negative: `max(floor, start - deduction * total_missed)`.
- **Subac schedule:** Admin-configurable per level (`daily`, `weekdays`, `weekly_target`, or `not_required`). Defaults to `not_required` until configured per level.
- **Non-required lessons:** May be recorded for tracking, with `is_required_at_time = false`. They do **not** count toward required-completion denominators and do **not** inflate ranked points in `v_student_daily_points` / `rpc_rankings`.
- **Defaults adopted:**
  - Strong threshold: `70%` of max/starting score (Cashir 7/10, Cashir Dambeed 14/20, Subac 70/100).
  - Attendance: `Present` (10 pts) and `Absent` (0 pts). Absent students cannot receive lesson assessments unless an admin uses `rpc_admin_correct_attendance`.
  - Teacher edit window: `1` day (today and yesterday); admins have no restriction.
  - Calendar: week starts **Saturday** (`week_start_day = 6`), teaching days **Sat–Thu** (`[6,7,1,2,3,4]`), timezone `Africa/Mogadishu`.
  - Levels: non-overlapping ranges (`Alifley` 0–1, `Hoose` 2–5, `Dhex Hoose` 6–14, `Dhex Kore` 15–22, `Kore` 23–30); exactly 1 chapter = `Alifley`.
  - Promotions: upward promotions approved by any active teacher or admin via `rpc_promote_student`; downward demotions are admin-only. Historical `level_at_time` snapshots are never rewritten.
  - Deletion: confirmed hard delete via `rpc_admin_delete_student(student_id, confirm_student_code)` with cascade; deleted students drop out of rankings and `STD-xxxx` codes are never reused.
  - Auth: email + password, public sign-up disabled, staff managed via the `admin-users` Edge Function (service-role key server-side only).

---

## 14. Scoring Update: 100-Point Day (Confirmed 2026-12-24)

The institution changed the daily scoring so that every student can earn at most **100 points per day**:

| Component | Points | Notes |
|---|---|---|
| Attendance | 10 present / 0 absent | Unchanged |
| Cashir | 0–15 (was 0–10) | Scored by the teacher; strong threshold 70% = 10.5 |
| Cashir Dambeed | 0–20 | Unchanged; strong threshold 14 |
| Subac | starts at 55 (was 100) | −5 per missed Ayah, floor 0; strong threshold 70% = 38.5 |

- Subac deductions only reduce the Subac portion (55). The other 45 points (attendance + Cashir + Cashir Dambeed) are never touched, so a student whose Subac reaches the floor still keeps up to 45.
- Subac still counts only for levels where an administrator has enabled it (`lesson_requirements`). A student in a level without Subac can reach at most 45 per day unless Subac is enabled for that level.
- Applied as new effective-dated `scoring_rules` versions (effective 2026-12-24) in migration `20261224000009_scoring_100_point_day.sql`. Earlier versions remain, and existing assessments keep their recorded rule version and max score, so history is not rewritten.
- Unchanged: dense_rank ties, versioned/effective-dated configuration, admin editability of all values.

---

## 15. Ranking Subac Display and Late Attendance (Confirmed 2026-12-24)

### Subac on ranking cards
- Ranking rows (teacher Rankings cards and the admin Rankings table; daily, weekly and monthly; overall and by level) show the Subac points next to attendance, Cashir and Cashir Dambeed: `Att 10 · Cashir 15 · Dambeed 20 · Subac 55`.
- The Subac value is the remaining Subac points (starting score minus 5 per missed Ayah, floor 0; 55 under the 100-point day).
- Daily: `Subac N/A` when Subac is not required for the student's level that day; `Subac —` when it is required but not yet assessed; otherwise the remaining points.
- Weekly/monthly: the sum of Subac points over the period; `Subac N/A` only if Subac was never required in that period.
- `rpc_rankings` returns `subac_required` and `subac_assessed` (plus `days_late`) for this display.

### Late attendance
- Attendance statuses: `present` (10 pts), `late` (present points minus the late deduction: 10 − 3 = 7 pts), `absent` (0 pts).
- The late deduction is stored in `institution_settings.attendance_late_deduction` (default 3), next to the present/absent points, and is editable by admins on the Scoring page. Like the other attendance points it is not versioned and applies to attendance saved afterwards.
- Late students are treated like present students: they can be assessed, their required lessons count, they appear normally on the board with a small "Late" marker, and they count as attended in attendance rates. Late counts are shown next to present/absent counts (teacher Today and Attendance, admin overview, trend tooltip, Teacher Activity, Reports).
- Changing present ↔ late is allowed and recomputes the stored points. Changing late → absent follows the present → absent rule: blocked when assessments exist unless an administrator uses attendance correction.
- Teacher attendance uses a three-way Present / Late / Absent control; "Mark all present" still marks everyone present.
