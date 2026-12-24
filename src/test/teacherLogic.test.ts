import { describe, expect, it } from "vitest";
import {
  annotateRankingTies,
  buildAttendanceDraft,
  buildScoreQuickPicks,
  computeSubacPreview,
  getEditableDates,
  getLessonBadgeState,
  getStudentCardState,
  markAllPresentInDraft,
  parseBoardLessons,
  setStudentAttendanceInDraft,
  summarizeAttendanceDraft,
} from "@/features/teacher/teacherLogic";
import type { RankingRow, TeacherBoardRow } from "@/types/database.types";

function makeBoardRow(overrides: Partial<TeacherBoardRow> = {}): TeacherBoardRow {
  return {
    student_id: "stu-1",
    student_code: "STD-0001",
    full_name: "Demo Student Amina",
    level_id: "lvl-1",
    level_name: "Alifley",
    level_sort_order: 1,
    attendance_status: "present",
    attendance_points: 10,
    completed_count: 1,
    required_count: 2,
    missing_required_count: 1,
    daily_points: 19,
    lessons: {
      cashir: {
        state: "completed",
        performance: "strong",
        final_score: 9,
        max_score: 10,
        missed_ayahs: null,
        deduction: null,
        is_required: true,
      },
      cashir_dambeed: {
        state: "not_assessed",
        performance: null,
        final_score: null,
        max_score: null,
        missed_ayahs: null,
        deduction: null,
        is_required: true,
      },
      subac: {
        state: "not_required",
        performance: null,
        final_score: null,
        max_score: null,
        missed_ayahs: null,
        deduction: null,
        is_required: false,
      },
    },
    ...overrides,
  };
}

describe("Teacher card & lesson state mapping", () => {
  it("maps all 6 lesson badge states accurately", () => {
    const lessons = parseBoardLessons(makeBoardRow().lessons);
    expect(getLessonBadgeState(lessons.cashir)).toBe("strong");
    expect(getLessonBadgeState(lessons.cashir_dambeed)).toBe("not_done");
    expect(getLessonBadgeState(lessons.subac)).toBe("not_required");

    expect(
      getLessonBadgeState({
        ...lessons.cashir,
        state: "completed",
        performance: "weak",
      }),
    ).toBe("weak");
    expect(
      getLessonBadgeState({ ...lessons.cashir, state: "absent", performance: null }),
    ).toBe("absent");
    expect(
      getLessonBadgeState({
        ...lessons.cashir,
        state: "attendance_pending",
        performance: null,
      }),
    ).toBe("attendance_pending");
  });

  it("maps absent, attendance_pending, in_progress, and complete card states", () => {
    expect(
      getStudentCardState(makeBoardRow({ attendance_status: "absent" })),
    ).toEqual({ state: "absent", interactive: false });

    expect(
      getStudentCardState(
        makeBoardRow({
          attendance_status: null as unknown as TeacherBoardRow["attendance_status"],
        }),
      ),
    ).toEqual({ state: "attendance_pending", interactive: false });

    expect(
      getStudentCardState(
        makeBoardRow({
          attendance_status: "present",
          missing_required_count: 1,
          required_count: 2,
        }),
      ),
    ).toEqual({ state: "in_progress", interactive: true });

    expect(
      getStudentCardState(
        makeBoardRow({
          attendance_status: "present",
          missing_required_count: 0,
          required_count: 2,
        }),
      ),
    ).toEqual({ state: "complete", interactive: true });
  });
});

describe("Subac computed display", () => {
  const defaultRule = {
    subac_starting_score: 100,
    subac_deduction_per_ayah: 5,
    subac_floor: 0,
    strong_threshold: 70,
  };

  it("computes deduction and remaining score from configured rule", () => {
    const zero = computeSubacPreview(0, defaultRule);
    expect(zero.totalDeduction).toBe(0);
    expect(zero.remainingScore).toBe(100);
    expect(zero.isStrong).toBe(true);
    expect(zero.hitFloor).toBe(false);

    const three = computeSubacPreview(3, defaultRule);
    expect(three.totalDeduction).toBe(15);
    expect(three.remainingScore).toBe(85);
    expect(three.isStrong).toBe(true);
    expect(three.hitFloor).toBe(false);

    const weak = computeSubacPreview(7, defaultRule);
    expect(weak.totalDeduction).toBe(35);
    expect(weak.remainingScore).toBe(65);
    expect(weak.isStrong).toBe(false);
  });

  it("clamps score at floor and never goes below zero", () => {
    const heavy = computeSubacPreview(25, defaultRule);
    expect(heavy.totalDeduction).toBe(125);
    expect(heavy.remainingScore).toBe(0);
    expect(heavy.hitFloor).toBe(true);
    expect(heavy.isStrong).toBe(false);
  });

  it("respects custom admin-configured Subac rules", () => {
    const custom = computeSubacPreview(4, {
      subac_starting_score: 50,
      subac_deduction_per_ayah: 10,
      subac_floor: 5,
      strong_threshold: 35,
    });
    expect(custom.totalDeduction).toBe(40);
    expect(custom.remainingScore).toBe(10);
    expect(custom.isStrong).toBe(false);

    const floored = computeSubacPreview(6, {
      subac_starting_score: 50,
      subac_deduction_per_ayah: 10,
      subac_floor: 5,
      strong_threshold: 35,
    });
    expect(floored.remainingScore).toBe(5);
    expect(floored.hitFloor).toBe(true);
  });
});

describe("Attendance form draft logic", () => {
  it("builds initial draft, marks all present, toggles one absent, and summarizes", () => {
    const rows = [
      makeBoardRow({
        student_id: "s1",
        attendance_status: null as unknown as TeacherBoardRow["attendance_status"],
      }),
      makeBoardRow({ student_id: "s2", attendance_status: "present" }),
      makeBoardRow({ student_id: "s3", attendance_status: "absent" }),
    ];
    const ids = rows.map((r) => r.student_id);

    const initial = buildAttendanceDraft(rows);
    expect(summarizeAttendanceDraft(initial, ids)).toEqual({
      present: 1,
      late: 0,
      absent: 1,
      unmarked: 1,
      markedEntries: [
        { student_id: "s2", status: "present" },
        { student_id: "s3", status: "absent" },
      ],
    });

    const allPresent = markAllPresentInDraft(ids);
    const toggled = setStudentAttendanceInDraft(allPresent, "s3", "absent");
    const summary = summarizeAttendanceDraft(toggled, ids);
    expect(summary.present).toBe(2);
    expect(summary.absent).toBe(1);
    expect(summary.unmarked).toBe(0);
    expect(summary.markedEntries).toHaveLength(3);
  });
});

describe("Rankings ties, dates, and quick picks", () => {
  it("annotates tied rank positions", () => {
    const sample: RankingRow[] = [
      {
        rank_position: 1,
        student_id: "a",
        student_code: "STD-0001",
        full_name: "Student A",
        level_id: "l1",
        level_name: "Kore",
        total_points: 120,
        attendance_points: 10,
        cashir_points: 10,
        cashir_dambeed_points: 20,
        subac_points: 80,
        days_present: 1,
        days_late: 0,
        subac_required: true,
        subac_assessed: true,
        period_start: "2026-12-24",
        period_end: "2026-12-24",
      },
      {
        rank_position: 1,
        student_id: "b",
        student_code: "STD-0002",
        full_name: "Student B",
        level_id: "l1",
        level_name: "Kore",
        total_points: 120,
        attendance_points: 10,
        cashir_points: 10,
        cashir_dambeed_points: 20,
        subac_points: 80,
        days_present: 1,
        days_late: 0,
        subac_required: true,
        subac_assessed: true,
        period_start: "2026-12-24",
        period_end: "2026-12-24",
      },
      {
        rank_position: 2,
        student_id: "c",
        student_code: "STD-0003",
        full_name: "Student C",
        level_id: "l1",
        level_name: "Kore",
        total_points: 100,
        attendance_points: 10,
        cashir_points: 10,
        cashir_dambeed_points: 15,
        subac_points: 65,
        days_present: 1,
        days_late: 0,
        subac_required: true,
        subac_assessed: true,
        period_start: "2026-12-24",
        period_end: "2026-12-24",
      },
    ];

    const annotated = annotateRankingTies(sample);
    expect(annotated.map((r) => r.isTied)).toEqual([true, true, false]);
  });

  it("generates Today and Yesterday for editWindowDays = 1 and clean score quick picks", () => {
    expect(getEditableDates("2026-12-24", 1)).toEqual([
      { value: "2026-12-24", label: "Today" },
      { value: "2026-12-23", label: "Yesterday" },
    ]);
    expect(buildScoreQuickPicks(0, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(buildScoreQuickPicks(0, 20)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  });
});
