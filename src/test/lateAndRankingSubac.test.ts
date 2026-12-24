import { describe, expect, it } from "vitest";
import {
  formatRankingSubac,
  getStudentCardState,
  isAttended,
  markAllPresentInDraft,
  setStudentAttendanceInDraft,
  summarizeAttendanceDraft,
} from "@/features/teacher/teacherLogic";
import type { TeacherBoardRow } from "@/types/database.types";

describe("Ranking Subac label", () => {
  it("daily: shows remaining Subac points out of 55", () => {
    expect(formatRankingSubac({ subac_points: 55, subac_required: true, subac_assessed: true }, "daily")).toBe("Subac 55");
    expect(formatRankingSubac({ subac_points: 45, subac_required: true, subac_assessed: true }, "daily")).toBe("Subac 45");
    expect(formatRankingSubac({ subac_points: 0, subac_required: true, subac_assessed: true }, "daily")).toBe("Subac 0");
  });

  it("daily: N/A when not required, dash when required but not assessed", () => {
    expect(formatRankingSubac({ subac_points: 0, subac_required: false, subac_assessed: false }, "daily")).toBe("Subac N/A");
    expect(formatRankingSubac({ subac_points: 0, subac_required: true, subac_assessed: false }, "daily")).toBe("Subac —");
  });

  it("weekly/monthly: shows the sum, N/A only if never required", () => {
    expect(formatRankingSubac({ subac_points: 150, subac_required: true, subac_assessed: true }, "weekly")).toBe("Subac 150");
    expect(formatRankingSubac({ subac_points: 0, subac_required: true, subac_assessed: false }, "monthly")).toBe("Subac 0");
    expect(formatRankingSubac({ subac_points: 0, subac_required: false, subac_assessed: false }, "monthly")).toBe("Subac N/A");
  });
});

describe("Late attendance", () => {
  it("late counts as attended, absent does not", () => {
    expect(isAttended("late")).toBe(true);
    expect(isAttended("present")).toBe(true);
    expect(isAttended("absent")).toBe(false);
    expect(isAttended(null)).toBe(false);
  });

  it("a late student card is interactive and not absent", () => {
    const row = {
      attendance_status: "late",
      missing_required_count: 1,
      required_count: 2,
    } as unknown as TeacherBoardRow;
    expect(getStudentCardState(row)).toEqual({ state: "in_progress", interactive: true });
  });

  it("draft summary counts late separately and includes it in saved entries", () => {
    const ids = ["s1", "s2", "s3"];
    let draft = markAllPresentInDraft(ids);
    draft = setStudentAttendanceInDraft(draft, "s2", "late");
    const summary = summarizeAttendanceDraft(draft, ids);
    expect(summary).toMatchObject({ present: 2, late: 1, absent: 0, unmarked: 0 });
    expect(summary.markedEntries).toContainEqual({ student_id: "s2", status: "late" });
  });
});
