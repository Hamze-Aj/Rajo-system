import type {
  AttendanceStatus,
  Json,
  LessonType,
  RankingRow,
  ScoringRule,
  TeacherBoardRow,
} from "@/types/database.types";

export type RawLessonState =
  | "completed"
  | "not_assessed"
  | "not_required"
  | "absent"
  | "attendance_pending";

export interface BoardLessonItem {
  state: RawLessonState;
  performance: "strong" | "weak" | null;
  final_score: number | null;
  max_score: number | null;
  missed_ayahs: number | null;
  deduction: number | null;
  is_required: boolean;
}

export type LessonBadgeState =
  | "strong"
  | "weak"
  | "not_done"
  | "not_required"
  | "absent"
  | "attendance_pending";

export type StudentCardState =
  | "absent"
  | "attendance_pending"
  | "complete"
  | "in_progress";

export const LESSON_ORDER: readonly LessonType[] = [
  "cashir",
  "cashir_dambeed",
  "subac",
] as const;

export const LESSON_LABELS: Record<LessonType, { full: string; short: string }> = {
  cashir: { full: "Cashir", short: "Cashir" },
  cashir_dambeed: { full: "Cashir Dambeed", short: "Dambeed" },
  subac: { full: "Subac", short: "Subac" },
};

const EMPTY_LESSON: BoardLessonItem = {
  state: "attendance_pending",
  performance: null,
  final_score: null,
  max_score: null,
  missed_ayahs: null,
  deduction: null,
  is_required: false,
};

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseSingleLesson(raw: unknown): BoardLessonItem {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...EMPTY_LESSON };
  }
  const obj = raw as Record<string, unknown>;
  const rawState = obj.state;
  const state: RawLessonState =
    rawState === "completed" ||
    rawState === "not_assessed" ||
    rawState === "not_required" ||
    rawState === "absent" ||
    rawState === "attendance_pending"
      ? rawState
      : "attendance_pending";

  const performance =
    obj.performance === "strong" || obj.performance === "weak"
      ? obj.performance
      : null;

  return {
    state,
    performance,
    final_score: toNumberOrNull(obj.final_score),
    max_score: toNumberOrNull(obj.max_score),
    missed_ayahs: toNumberOrNull(obj.missed_ayahs),
    deduction: toNumberOrNull(obj.deduction),
    is_required: Boolean(obj.is_required),
  };
}

export function parseBoardLessons(
  lessonsJson: Json,
): Record<LessonType, BoardLessonItem> {
  const map =
    lessonsJson && typeof lessonsJson === "object" && !Array.isArray(lessonsJson)
      ? (lessonsJson as Record<string, unknown>)
      : {};

  return {
    cashir: parseSingleLesson(map.cashir),
    cashir_dambeed: parseSingleLesson(map.cashir_dambeed),
    subac: parseSingleLesson(map.subac),
  };
}

export function getLessonBadgeState(item: BoardLessonItem): LessonBadgeState {
  switch (item.state) {
    case "completed":
      return item.performance === "weak" ? "weak" : "strong";
    case "not_assessed":
      return "not_done";
    case "not_required":
      return "not_required";
    case "absent":
      return "absent";
    case "attendance_pending":
    default:
      return "attendance_pending";
  }
}

export function getStudentCardState(row: TeacherBoardRow): {
  state: StudentCardState;
  interactive: boolean;
} {
  if (row.attendance_status === "absent") {
    return { state: "absent", interactive: false };
  }
  if (!row.attendance_status) {
    return { state: "attendance_pending", interactive: false };
  }
  if (row.missing_required_count === 0 && row.required_count > 0) {
    return { state: "complete", interactive: true };
  }
  return { state: "in_progress", interactive: true };
}

export function formatScore(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export interface SubacPreview {
  startingScore: number;
  deductionPerAyah: number;
  floor: number;
  missedAyahs: number;
  totalDeduction: number;
  remainingScore: number;
  hitFloor: boolean;
  isStrong: boolean;
  strongThreshold: number;
}

export function computeSubacPreview(
  missedAyahs: number,
  rule: Pick<
    ScoringRule,
    | "subac_starting_score"
    | "subac_deduction_per_ayah"
    | "subac_floor"
    | "strong_threshold"
  >,
): SubacPreview {
  const safeMissed = Math.max(0, Math.floor(Number.isFinite(missedAyahs) ? missedAyahs : 0));
  const startingScore = rule.subac_starting_score ?? 55;
  const deductionPerAyah = rule.subac_deduction_per_ayah ?? 5;
  const floor = rule.subac_floor ?? 0;
  const strongThreshold = rule.strong_threshold ?? 70;

  const rawDeduction = safeMissed * deductionPerAyah;
  const unclamped = startingScore - rawDeduction;
  const remainingScore = Math.max(floor, unclamped);
  const hitFloor = unclamped <= floor && rawDeduction > 0;

  return {
    startingScore,
    deductionPerAyah,
    floor,
    missedAyahs: safeMissed,
    totalDeduction: rawDeduction,
    remainingScore,
    hitFloor,
    isStrong: remainingScore >= strongThreshold,
    strongThreshold,
  };
}

export type AttendanceDraft = Record<string, AttendanceStatus | undefined>;

export function buildAttendanceDraft(board: TeacherBoardRow[]): AttendanceDraft {
  const draft: AttendanceDraft = {};
  for (const row of board) {
    draft[row.student_id] = row.attendance_status ?? undefined;
  }
  return draft;
}

export function markAllPresentInDraft(
  studentIds: string[],
): AttendanceDraft {
  const draft: AttendanceDraft = {};
  for (const id of studentIds) {
    draft[id] = "present";
  }
  return draft;
}

export function setStudentAttendanceInDraft(
  draft: AttendanceDraft,
  studentId: string,
  status: AttendanceStatus,
): AttendanceDraft {
  return {
    ...draft,
    [studentId]: status,
  };
}

export function summarizeAttendanceDraft(
  draft: AttendanceDraft,
  studentIds: string[],
): {
  present: number;
  late: number;
  absent: number;
  unmarked: number;
  markedEntries: { student_id: string; status: AttendanceStatus }[];
} {
  let present = 0;
  let late = 0;
  let absent = 0;
  let unmarked = 0;
  const markedEntries: { student_id: string; status: AttendanceStatus }[] = [];

  for (const id of studentIds) {
    const status = draft[id];
    if (status === "present" || status === "late" || status === "absent") {
      if (status === "present") present += 1;
      else if (status === "late") late += 1;
      else absent += 1;
      markedEntries.push({ student_id: id, status });
    } else {
      unmarked += 1;
    }
  }

  return { present, late, absent, unmarked, markedEntries };
}

export function annotateRankingTies(
  rows: RankingRow[],
): (RankingRow & { isTied: boolean })[] {
  const counts = new Map<number, number>();
  for (const row of rows) {
    counts.set(row.rank_position, (counts.get(row.rank_position) ?? 0) + 1);
  }
  return rows.map((row) => ({
    ...row,
    isTied: (counts.get(row.rank_position) ?? 0) > 1,
  }));
}

export function getEditableDates(
  todayIso: string,
  editWindowDays: number = 1,
): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [
    { value: todayIso, label: "Today" },
  ];
  const [y, m, d] = todayIso.split("-").map(Number);
  const maxBack = Math.max(0, Math.min(editWindowDays, 7));
  for (let offset = 1; offset <= maxBack; offset += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d - offset));
    const iso = dt.toISOString().slice(0, 10);
    options.push({
      value: iso,
      label: offset === 1 ? "Yesterday" : iso,
    });
  }
  return options;
}

export function buildScoreQuickPicks(minScore: number, maxScore: number): number[] {
  const span = maxScore - minScore;
  if (span <= 10) {
    const picks: number[] = [];
    for (let s = minScore; s <= maxScore; s += 1) {
      picks.push(s);
    }
    return picks;
  }
  // e.g. 0..20 -> clean 2-point / key steps covering weak & strong range
  const step = span <= 20 ? 2 : Math.max(5, Math.round(span / 8));
  const picks: number[] = [];
  for (let s = minScore; s <= maxScore; s += step) {
    picks.push(s);
  }
  if (picks[picks.length - 1] !== maxScore) {
    picks.push(maxScore);
  }
  return picks;
}

/** Late and present students are both "attended" and can be assessed. */
export function isAttended(status: AttendanceStatus | null | undefined): boolean {
  return status === "present" || status === "late";
}

/**
 * Subac text for ranking rows.
 * Daily: "Subac N/A" when not required, "Subac —" when required but not assessed,
 * otherwise the remaining Subac points (e.g. "Subac 55").
 * Weekly/monthly: the sum of Subac points, or "Subac N/A" if never required in the period.
 */
export function formatRankingSubac(
  row: Pick<RankingRow, "subac_points" | "subac_required" | "subac_assessed">,
  period: "daily" | "weekly" | "monthly",
): string {
  if (!row.subac_required) return "Subac N/A";
  if (period === "daily" && !row.subac_assessed) return "Subac —";
  return `Subac ${formatScore(row.subac_points)}`;
}
