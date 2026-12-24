import type { AttendanceTrendRow } from "@/types/database.types";

export interface TrendChartPoint {
  date: string;
  fullDate: string;
  /** null = no data (no records or non-teaching day); rendered as a gap, never 0%. */
  rate: number | null;
  recorded: number;
  present: number;
  absent: number;
  late: number;
  isTeachingDay: boolean;
}

/**
 * Maps attendance-trend rows to chart points.
 * Days without attendance records and non-teaching days become null so the
 * chart draws a gap instead of dropping to 0%.
 */
export function buildTrendChartData(
  trend: AttendanceTrendRow[],
): TrendChartPoint[] {
  return trend.map((row) => {
    const recorded = row.total_recorded ?? 0;
    const isTeachingDay = row.is_teaching_day ?? true;
    const rawRate = row.rate_pct;
    const rate =
      recorded > 0 && isTeachingDay && rawRate !== null && rawRate !== undefined
        ? Number(rawRate)
        : null;
    return {
      date: row.attendance_date.slice(5),
      fullDate: row.attendance_date,
      rate,
      recorded,
      present: row.present_count ?? 0,
      absent: row.absent_count ?? 0,
      late: row.late_count ?? 0,
      isTeachingDay,
    };
  });
}

export function countRecordedTrendDays(points: TrendChartPoint[]): number {
  return points.filter((p) => p.rate !== null).length;
}
