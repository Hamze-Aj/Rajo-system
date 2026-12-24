import { z } from "zod";
import type { LessonRequirement, LessonType, ScoringRule } from "@/types/database.types";

export const ISO_WEEKDAYS: { value: number; short: string; label: string }[] = [
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 7, short: "Sun", label: "Sunday" },
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
];

export const STUDENT_STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "graduated", label: "Graduated" },
  { value: "suspended", label: "Suspended" },
] as const;

export const studentFormSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name is required"),
    date_of_birth: z.string().trim().optional().default(""),
    age_at_enrollment: z
      .union([z.coerce.number().int().min(3).max(99), z.literal(""), z.nan()])
      .optional()
      .transform((val) =>
        val === "" || val === undefined || (typeof val === "number" && Number.isNaN(val))
          ? null
          : Number(val),
      ),
    guardian_name: z.string().trim().min(2, "Guardian name is required"),
    guardian_phone: z.string().trim().min(6, "Guardian phone must be at least 6 characters"),
    enrollment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date is required"),
    current_level_id: z.string().uuid("Select a memorization level"),
    chapters_completed: z.coerce
      .number()
      .min(0, "Chapters must be between 0 and 30")
      .max(30, "Chapters must be between 0 and 30"),
    previous_progress_note: z.string().trim().max(500).optional().default(""),
    status: z.enum(["active", "inactive", "graduated", "suspended"]).default("active"),
  })
  .refine(
    (data) => Boolean(data.date_of_birth?.trim()) || data.age_at_enrollment !== null,
    {
      message: "Provide either Date of Birth or Age at Enrollment",
      path: ["age_at_enrollment"],
    },
  );

export type StudentFormValues = z.input<typeof studentFormSchema>;
export type StudentFormOutput = z.output<typeof studentFormSchema>;

export const levelFormSchema = z
  .object({
    name: z.string().trim().min(1, "Level name is required").max(80),
    sort_order: z.coerce.number().int().min(1, "Sort order must be at least 1").max(99),
    min_chapters: z.coerce.number().min(0, "Minimum chapters must be ≥ 0").max(30),
    max_chapters: z.coerce.number().min(0, "Maximum chapters must be ≥ 0").max(30),
    is_active: z.boolean().default(true),
  })
  .refine((data) => data.max_chapters >= data.min_chapters, {
    message: "Max chapters must be greater than or equal to min chapters",
    path: ["max_chapters"],
  });

export type LevelFormValues = z.input<typeof levelFormSchema>;

export const lessonRequirementFormSchema = z
  .object({
    lesson_type: z.enum(["cashir", "cashir_dambeed", "subac"]),
    level_id: z.string().optional().default("all"),
    mode: z.enum(["daily", "weekdays", "weekly_target", "not_required"]),
    weekdays: z.array(z.number().int().min(1).max(7)).default([]),
    weekly_target: z
      .union([z.coerce.number().int().min(1).max(7), z.literal(""), z.nan()])
      .optional()
      .transform((val) =>
        val === "" || val === undefined || (typeof val === "number" && Number.isNaN(val))
          ? null
          : Number(val),
      ),
    effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Effective date is required"),
  })
  .refine(
    (data) => data.mode !== "weekdays" || data.weekdays.length > 0,
    {
      message: "Select at least one weekday",
      path: ["weekdays"],
    },
  )
  .refine(
    (data) =>
      data.mode !== "weekly_target" ||
      (data.weekly_target !== null && data.weekly_target >= 1 && data.weekly_target <= 7),
    {
      message: "Weekly target must be between 1 and 7 days",
      path: ["weekly_target"],
    },
  );

export type LessonRequirementFormValues = z.input<typeof lessonRequirementFormSchema>;

export const scoringRuleFormSchema = z
  .object({
    lesson_type: z.enum(["cashir", "cashir_dambeed", "subac"]),
    min_score: z.coerce.number().min(0, "Min score must be ≥ 0"),
    max_score: z.coerce.number().min(1, "Max score must be ≥ 1"),
    strong_threshold: z.coerce.number().min(0, "Strong threshold must be ≥ 0"),
    subac_starting_score: z.coerce.number().min(1).optional().default(55),
    subac_deduction_per_ayah: z.coerce.number().min(0).optional().default(5),
    subac_floor: z.coerce.number().min(0).optional().default(0),
    effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Effective date is required"),
  })
  .refine((data) => data.max_score >= data.min_score, {
    message: "Max score must be ≥ min score",
    path: ["max_score"],
  })
  .refine(
    (data) =>
      data.lesson_type !== "subac" ||
      data.subac_starting_score >= data.subac_floor,
    {
      message: "Subac starting score must be ≥ floor",
      path: ["subac_floor"],
    },
  );

export type ScoringRuleFormValues = z.input<typeof scoringRuleFormSchema>;

export const createUserFormSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email address is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(["teacher", "admin"]),
  phone: z.string().trim().max(30).optional().default(""),
});

export type CreateUserFormValues = z.input<typeof createUserFormSchema>;

export const resetPasswordFormSchema = z.object({
  new_password: z.string().min(8, "Password must be at least 8 characters"),
});

export type ResetPasswordFormValues = z.input<typeof resetPasswordFormSchema>;

export const settingsFormSchema = z.object({
  timezone: z.string().trim().min(3, "Timezone is required"),
  week_start_day: z.coerce.number().int().min(1).max(7),
  teaching_days: z
    .array(z.number().int().min(1).max(7))
    .min(1, "Select at least one teaching day"),
  teacher_edit_window_days: z.coerce.number().int().min(0).max(30),
  attendance_present_points: z.coerce.number().min(0).max(100),
  attendance_absent_points: z.coerce.number().min(0).max(100),
  attendance_late_deduction: z.coerce.number().min(0).max(100),
  ranking_tie_method: z.enum(["dense_rank", "rank"]),
  absent_in_rankings: z.boolean(),
});

export type SettingsFormValues = z.input<typeof settingsFormSchema>;

// ---------------------------------------------------------------------------
// Pure display & rule-resolution helpers (unit-tested)
// ---------------------------------------------------------------------------

/** Format a completion cell as "XX.X% (done/req)" or "N/A" when nothing is required. */
export function formatCompletionStat(
  completed: number,
  required: number,
  pct: number | null,
): { label: string; isNA: boolean; detail: string } {
  if (required <= 0 || pct === null) {
    return { label: "N/A", isNA: true, detail: "Not required" };
  }
  const rounded = Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
  return {
    label: rounded,
    isNA: false,
    detail: `${completed}/${required}`,
  };
}

/** Resolve the currently effective scoring rule for a lesson type on a date. */
export function resolveEffectiveScoringRule(
  rules: ScoringRule[],
  lessonType: LessonType,
  asOfDate: string,
): ScoringRule | null {
  const candidates = rules
    .filter((r) => r.lesson_type === lessonType && r.effective_from <= asOfDate)
    .sort((a, b) => {
      if (a.effective_from !== b.effective_from) {
        return b.effective_from.localeCompare(a.effective_from);
      }
      return b.version - a.version;
    });
  return candidates[0] ?? null;
}

/** Compute next version number for a lesson type's scoring rule. */
export function nextScoringRuleVersion(
  rules: ScoringRule[],
  lessonType: LessonType,
): number {
  const max = rules
    .filter((r) => r.lesson_type === lessonType)
    .reduce((acc, r) => Math.max(acc, r.version), 0);
  return max + 1;
}

/** Resolve effective lesson requirement for a level (falling back to all-levels default). */
export function resolveEffectiveRequirement(
  requirements: LessonRequirement[],
  lessonType: LessonType,
  levelId: string,
  asOfDate: string,
): LessonRequirement | null {
  const levelSpecific = requirements
    .filter(
      (r) =>
        r.lesson_type === lessonType &&
        r.level_id === levelId &&
        r.effective_from <= asOfDate,
    )
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from));

  if (levelSpecific.length > 0) return levelSpecific[0];

  const fallback = requirements
    .filter(
      (r) =>
        r.lesson_type === lessonType &&
        r.level_id === null &&
        r.effective_from <= asOfDate,
    )
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from));

  return fallback[0] ?? null;
}

export function describeRequirementMode(req: LessonRequirement | null): string {
  if (!req || req.mode === "not_required") return "Not required";
  if (req.mode === "daily") return "Daily (teaching days)";
  if (req.mode === "weekly_target") {
    return `${req.weekly_target ?? 1}× per week`;
  }
  const days = (req.weekdays ?? [])
    .map((d) => ISO_WEEKDAYS.find((w) => w.value === d)?.short ?? String(d))
    .join(", ");
  return `Weekdays: ${days || "—"}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}
