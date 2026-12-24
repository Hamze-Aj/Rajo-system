import { describe, expect, it } from "vitest";
import {
  buildTrendChartData,
  countRecordedTrendDays,
} from "@/features/admin/trendChart";
import { toFriendlyError } from "@/lib/errors";
import { toIsoDateInZone } from "@/lib/dates";
import {
  computeSubacPreview,
  getEditableDates,
  annotateRankingTies,
} from "@/features/teacher/teacherLogic";
import type { AttendanceTrendRow } from "@/types/database.types";

const row = (
  date: string,
  recorded: number,
  rate: number | null,
  teaching = true,
): AttendanceTrendRow => ({
  attendance_date: date,
  present_count: recorded ? Math.round((recorded * (rate ?? 0)) / 100) : 0,
  absent_count: 0,
  late_count: 0,
  total_recorded: recorded,
  rate_pct: rate,
  is_teaching_day: teaching,
});

describe("Admin attendance trend chart data", () => {
  it("maps days without records to null (gap), never 0%", () => {
    const pts = buildTrendChartData([
      row("2026-12-21", 0, null),
      row("2026-12-22", 12, 83.3),
    ]);
    expect(pts[0].rate).toBeNull();
    expect(pts[1].rate).toBe(83.3);
  });

  it("maps non-teaching days to null even if records exist", () => {
    const pts = buildTrendChartData([row("2026-12-25", 10, 90, false)]);
    expect(pts[0].rate).toBeNull();
    expect(pts[0].isTeachingDay).toBe(false);
  });

  it("treats a genuine 0% day (all absent) as 0, not a gap", () => {
    const pts = buildTrendChartData([row("2026-12-23", 12, 0)]);
    expect(pts[0].rate).toBe(0);
  });

  it("counts only days that have a plotted rate", () => {
    const pts = buildTrendChartData([
      row("2026-12-21", 0, null),
      row("2026-12-22", 12, 50),
      row("2026-12-25", 0, null, false),
      row("2026-12-24", 12, 83.3),
    ]);
    expect(countRecordedTrendDays(pts)).toBe(2);
  });

  it("uses MM-DD labels", () => {
    expect(buildTrendChartData([row("2026-12-24", 1, 100)])[0].date).toBe("12-24");
  });
});

describe("Friendly error messages", () => {
  it("maps invalid credentials", () => {
    expect(toFriendlyError({ message: "Invalid login credentials" })).toMatch(
      /Incorrect email or password/,
    );
  });

  it("maps network failures to a connection message", () => {
    expect(toFriendlyError({ message: "TypeError: Failed to fetch" })).toMatch(
      /check your internet connection/,
    );
    expect(toFriendlyError(new TypeError("NetworkError when attempting to fetch resource."))).toMatch(
      /check your internet connection/,
    );
  });

  it("maps permission errors", () => {
    expect(toFriendlyError({ code: "42501", message: "permission denied" })).toBe(
      "You do not have permission to perform this action.",
    );
  });

  it("maps duplicate errors", () => {
    expect(toFriendlyError({ code: "23505", message: "duplicate key" })).toBe(
      "A matching record already exists.",
    );
  });

  it("falls back for empty errors", () => {
    expect(toFriendlyError(null)).toMatch(/Something went wrong/);
  });
});

describe("Institution date handling", () => {
  it("uses Africa/Mogadishu (UTC+3) day boundaries", () => {
    // 22:30 UTC on 23 Dec is 01:30 on 24 Dec in Mogadishu
    expect(toIsoDateInZone(new Date("2026-12-23T22:30:00Z"))).toBe("2026-12-24");
    expect(toIsoDateInZone(new Date("2026-12-24T20:59:00Z"))).toBe("2026-12-24");
    expect(toIsoDateInZone(new Date("2026-12-24T21:00:00Z"))).toBe("2026-12-25");
  });
});

describe("Teacher logic edge cases", () => {
  it("Subac with 25 missed Ayahs is 0, never negative", () => {
    const p = computeSubacPreview(25, {
      subac_starting_score: 100,
      subac_deduction_per_ayah: 5,
      subac_floor: 0,
    } as never);
    expect(p.remainingScore).toBe(0);
  });

  it("edit window of 1 day offers today and yesterday only", () => {
    const dates = getEditableDates("2026-12-24", 1);
    expect(dates.map((d) => d.value)).toEqual(["2026-12-24", "2026-12-23"]);
  });

  it("edit window of 0 offers today only", () => {
    expect(getEditableDates("2026-12-24", 0).map((d) => d.value)).toEqual([
      "2026-12-24",
    ]);
  });

  it("annotates ties consistently", () => {
    const rows = annotateRankingTies([
      { rank_position: 1 },
      { rank_position: 2 },
      { rank_position: 2 },
      { rank_position: 3 },
    ] as never);
    expect(rows.map((r) => r.isTied)).toEqual([false, true, true, false]);
  });
});
