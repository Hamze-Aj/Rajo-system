import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createUserFormSchema,
  describeRequirementMode,
  formatCompletionStat,
  lessonRequirementFormSchema,
  levelFormSchema,
  nextScoringRuleVersion,
  resolveEffectiveRequirement,
  resolveEffectiveScoringRule,
  scoringRuleFormSchema,
  settingsFormSchema,
  shiftIsoDate,
  studentFormSchema,
} from "@/features/admin/adminSchemas";
import { AssessmentSheet } from "@/features/teacher/AssessmentSheet";
import type {
  LessonRequirement,
  ScoringRule,
  TeacherBoardRow,
} from "@/types/database.types";

describe("adminSchemas validation", () => {
  it("requires either date_of_birth or age_at_enrollment for students", () => {
    const validUuid = "11111111-1111-4111-8111-111111111111";
    const missingBoth = studentFormSchema.safeParse({
      full_name: "Axmed Cali",
      date_of_birth: "",
      age_at_enrollment: "",
      guardian_name: "Cali Xasan",
      guardian_phone: "+252611111111",
      enrollment_date: "2026-12-24",
      current_level_id: validUuid,
      chapters_completed: 2,
      status: "active",
    });
    expect(missingBoth.success).toBe(false);

    const withAge = studentFormSchema.safeParse({
      full_name: "Axmed Cali",
      date_of_birth: "",
      age_at_enrollment: 12,
      guardian_name: "Cali Xasan",
      guardian_phone: "+252611111111",
      enrollment_date: "2026-12-24",
      current_level_id: validUuid,
      chapters_completed: 2,
      status: "active",
    });
    expect(withAge.success).toBe(true);
  });

  it("rejects level where max_chapters < min_chapters", () => {
    const bad = levelFormSchema.safeParse({
      name: "Test",
      sort_order: 6,
      min_chapters: 10,
      max_chapters: 5,
      is_active: true,
    });
    expect(bad.success).toBe(false);
  });

  it("validates lesson requirement modes (weekdays & weekly_target)", () => {
    const missingDays = lessonRequirementFormSchema.safeParse({
      lesson_type: "subac",
      level_id: "all",
      mode: "weekdays",
      weekdays: [],
      weekly_target: "",
      effective_from: "2026-12-24",
    });
    expect(missingDays.success).toBe(false);

    const validTarget = lessonRequirementFormSchema.safeParse({
      lesson_type: "subac",
      level_id: "all",
      mode: "weekly_target",
      weekdays: [],
      weekly_target: 3,
      effective_from: "2026-12-24",
    });
    expect(validTarget.success).toBe(true);
  });

  it("validates scoring rule Subac floor <= starting score", () => {
    const badSubac = scoringRuleFormSchema.safeParse({
      lesson_type: "subac",
      min_score: 0,
      max_score: 100,
      strong_threshold: 70,
      subac_starting_score: 50,
      subac_deduction_per_ayah: 5,
      subac_floor: 60,
      effective_from: "2026-12-24",
    });
    expect(badSubac.success).toBe(false);
  });

  it("validates user creation and institution settings", () => {
    expect(
      createUserFormSchema.safeParse({
        full_name: "Ustadh Test",
        email: "ustadh@example.com",
        password: "short",
        role: "teacher",
      }).success,
    ).toBe(false);

    expect(
      settingsFormSchema.safeParse({
        timezone: "Africa/Mogadishu",
        week_start_day: 6,
        teaching_days: [],
        teacher_edit_window_days: 1,
        attendance_present_points: 10,
        attendance_absent_points: 0,
        attendance_late_deduction: 3,
        ranking_tie_method: "dense_rank",
        absent_in_rankings: true,
      }).success,
    ).toBe(false);
  });
});

describe("admin pure helpers", () => {
  it("formats completion as N/A when required is 0, never 0%", () => {
    expect(formatCompletionStat(0, 0, null)).toEqual({
      label: "N/A",
      isNA: true,
      detail: "Not required",
    });
    expect(formatCompletionStat(3, 4, 75)).toEqual({
      label: "75%",
      isNA: false,
      detail: "3/4",
    });
  });

  it("resolves effective-dated scoring rules and next version", () => {
    const rules: ScoringRule[] = [
      {
        id: "r1",
        version: 1,
        lesson_type: "subac",
        min_score: 0,
        max_score: 100,
        subac_starting_score: 100,
        subac_deduction_per_ayah: 5,
        subac_floor: 0,
        strong_threshold: 70,
        effective_from: "2020-01-01",
        created_by: null,
        created_at: "2020-01-01T00:00:00Z",
      },
      {
        id: "r2",
        version: 2,
        lesson_type: "subac",
        min_score: 0,
        max_score: 100,
        subac_starting_score: 100,
        subac_deduction_per_ayah: 10,
        subac_floor: 0,
        strong_threshold: 70,
        effective_from: "2027-01-01",
        created_by: null,
        created_at: "2026-12-24T00:00:00Z",
      },
    ];

    expect(resolveEffectiveScoringRule(rules, "subac", "2026-12-24")?.version).toBe(1);
    expect(resolveEffectiveScoringRule(rules, "subac", "2027-01-01")?.version).toBe(2);
    expect(nextScoringRuleVersion(rules, "subac")).toBe(3);
  });

  it("resolves level-specific requirement over all-levels default", () => {
    const reqs: LessonRequirement[] = [
      {
        id: "d1",
        lesson_type: "subac",
        level_id: null,
        mode: "not_required",
        weekdays: null,
        weekly_target: null,
        effective_from: "2020-01-01",
        created_by: null,
        created_at: "2020-01-01T00:00:00Z",
      },
      {
        id: "l1",
        lesson_type: "subac",
        level_id: "lvl-kore",
        mode: "weekdays",
        weekdays: [6, 1, 3],
        weekly_target: null,
        effective_from: "2026-12-01",
        created_by: null,
        created_at: "2026-12-01T00:00:00Z",
      },
    ];

    const kore = resolveEffectiveRequirement(reqs, "subac", "lvl-kore", "2026-12-24");
    expect(kore?.id).toBe("l1");
    expect(describeRequirementMode(kore)).toBe("Weekdays: Sat, Mon, Wed");

    const alifley = resolveEffectiveRequirement(reqs, "subac", "lvl-alif", "2026-12-24");
    expect(alifley?.id).toBe("d1");
    expect(describeRequirementMode(alifley)).toBe("Not required");
  });

  it("shifts ISO dates accurately", () => {
    expect(shiftIsoDate("2026-12-24", -7)).toBe("2026-12-17");
    expect(shiftIsoDate("2026-12-24", 7)).toBe("2026-12-31");
  });
});

describe("AssessmentSheet Subac quick-pick highlight fix", () => {
  it("highlights chip 3 (and not chip 0) when missed Ayahs is stepped to 3", async () => {
    const user = userEvent.setup();
    const student: TeacherBoardRow = {
      student_id: "stu-1",
      student_code: "STD-0010",
      full_name: "Demo Student Liban",
      level_id: "lvl-kore",
      level_name: "Kore",
      level_sort_order: 5,
      attendance_status: "present",
      attendance_points: 10,
      daily_points: 10,
      required_count: 3,
      completed_count: 2,
      missing_required_count: 1,
      lessons: {
        cashir: { state: "completed", is_required: true, final_score: 9, max_score: 10, missed_ayahs: null, is_strong: true },
        cashir_dambeed: { state: "completed", is_required: true, final_score: 18, max_score: 20, missed_ayahs: null, is_strong: true },
        subac: { state: "not_assessed", is_required: true, final_score: null, max_score: 100, missed_ayahs: null, is_strong: null },
      },
    };
    const baseRule = (lt: "cashir" | "cashir_dambeed" | "subac"): ScoringRule => ({
      id: lt,
      version: 1,
      lesson_type: lt,
      min_score: 0,
      max_score: lt === "cashir" ? 10 : lt === "cashir_dambeed" ? 20 : 100,
      subac_starting_score: lt === "subac" ? 100 : null,
      subac_deduction_per_ayah: lt === "subac" ? 5 : null,
      subac_floor: lt === "subac" ? 0 : null,
      strong_threshold: lt === "cashir" ? 7 : lt === "cashir_dambeed" ? 14 : 70,
      effective_from: "2020-01-01",
      created_by: null,
      created_at: "2020-01-01T00:00:00Z",
    });

    render(
      <AssessmentSheet
        open={true}
        onOpenChange={vi.fn()}
        student={student}
        date="2026-12-24"
        rules={{
          cashir: baseRule("cashir"),
          cashir_dambeed: baseRule("cashir_dambeed"),
          subac: baseRule("subac"),
        }}
        onSaved={vi.fn(async () => {})}
      />,
    );

    const plusBtn = screen.getByRole("button", { name: "Increase missed Ayahs" });
    await user.click(plusBtn);
    await user.click(plusBtn);
    await user.click(plusBtn);

    const chip0 = screen.getByRole("button", { name: "0" });
    const chip3 = screen.getByRole("button", { name: "3" });
    expect(chip0).toHaveAttribute("aria-pressed", "false");
    expect(chip0).toHaveAttribute("data-selected", "false");
    expect(chip3).toHaveAttribute("aria-pressed", "true");
    expect(chip3).toHaveAttribute("data-selected", "true");
    expect(chip3.className).toContain("bg-primary");
    expect(chip0.className).not.toContain("bg-primary");
  });
});
