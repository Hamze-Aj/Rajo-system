import * as React from "react";
import { ClipboardCheck, Search, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchInstitutionSettings,
  fetchScoringRulesForDate,
  fetchTeacherDailyBoard,
  type ScoringRulesByLesson,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  DEFAULT_TIMEZONE,
  formatInstitutionDate,
  toIsoDateInZone,
} from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import { AssessmentSheet } from "@/features/teacher/AssessmentSheet";
import {
  formatScore,
  getEditableDates,
  getLessonBadgeState,
  isAttended,
  getStudentCardState,
  LESSON_LABELS,
  LESSON_ORDER,
  parseBoardLessons,
  type BoardLessonItem,
} from "@/features/teacher/teacherLogic";
import type { LessonType, TeacherBoardRow } from "@/types/database.types";

function LessonIndicator({
  lessonType,
  item,
}: {
  lessonType: LessonType;
  item: BoardLessonItem;
}) {
  const badgeState = getLessonBadgeState(item);

  const label = LESSON_LABELS[lessonType].short;
  let valueText = "Pending";
  if (badgeState === "strong" || badgeState === "weak") {
    valueText = `${formatScore(item.final_score)}/${formatScore(item.max_score)}`;
  } else if (badgeState === "not_required") {
    valueText = "N/A";
  } else if (badgeState === "absent") {
    valueText = "—";
  } else if (badgeState === "attendance_pending") {
    valueText = "—";
  }

  return (
    <div
      data-lesson={lessonType}
      data-state={badgeState}
      className={cn(
        "flex items-center justify-between gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium",
        badgeState === "strong" &&
          "border-strong/30 bg-strong-soft text-strong",
        badgeState === "weak" && "border-weak/30 bg-weak-soft text-weak",
        badgeState === "not_done" &&
          "border-dashed border-accent/60 bg-accent-soft/60 text-foreground",
        badgeState === "not_required" &&
          "border-border/70 bg-surface-muted/70 text-muted-foreground",
        (badgeState === "absent" || badgeState === "attendance_pending") &&
          "border-border/60 bg-surface-muted/50 text-muted-foreground",
      )}
    >
      <span className="truncate">{label}</span>
      <span className="shrink-0 font-semibold">{valueText}</span>
    </div>
  );
}

export function TeacherBoardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [timezone, setTimezone] = React.useState(DEFAULT_TIMEZONE);
  const [editWindowDays, setEditWindowDays] = React.useState(1);
  const [todayIso, setTodayIso] = React.useState(() =>
    toIsoDateInZone(new Date(), DEFAULT_TIMEZONE),
  );
  const [selectedDate, setSelectedDate] = React.useState(() =>
    toIsoDateInZone(new Date(), DEFAULT_TIMEZONE),
  );

  const [board, setBoard] = React.useState<TeacherBoardRow[]>([]);
  const [rules, setRules] = React.useState<ScoringRulesByLesson | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [filterMode, setFilterMode] = React.useState<string>("all");
  const [query, setQuery] = React.useState("");
  const [activeStudentId, setActiveStudentId] = React.useState<string | null>(
    null,
  );

  const loadBoard = React.useCallback(async (dateIso?: string) => {
    setLoading(true);
    setError(null);
    try {
      const settings = await fetchInstitutionSettings();
      const tz = settings?.timezone ?? DEFAULT_TIMEZONE;
      const today = toIsoDateInZone(new Date(), tz);
      const targetDate = dateIso ?? today;

      setTimezone(tz);
      setEditWindowDays(settings?.teacher_edit_window_days ?? 1);
      setTodayIso(today);
      if (!dateIso) setSelectedDate(today);

      const [rows, scoringRules] = await Promise.all([
        fetchTeacherDailyBoard(targetDate),
        fetchScoringRulesForDate(targetDate),
      ]);
      setBoard(rows);
      setRules(scoringRules);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  // Open assessment sheet if navigated with ?student=<id>
  React.useEffect(() => {
    const paramId = searchParams.get("student");
    if (!paramId || board.length === 0) return;
    const match = board.find((r) => r.student_id === paramId);
    if (match && isAttended(match.attendance_status)) {
      setActiveStudentId(match.student_id);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, board, setSearchParams]);

  const refreshBoardQuietly = React.useCallback(async () => {
    const rows = await fetchTeacherDailyBoard(selectedDate);
    setBoard(rows);
  }, [selectedDate]);

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    setActiveStudentId(null);
    void loadBoard(newDate);
  };

  const levelNames = React.useMemo(() => {
    const seen = new Map<string, number>();
    for (const row of board) {
      if (!seen.has(row.level_name)) {
        seen.set(row.level_name, row.level_sort_order);
      }
    }
    return Array.from(seen.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([name]) => name);
  }, [board]);

  const filteredBoard = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return board.filter((row) => {
      if (filterMode === "missing") {
        if (
          !isAttended(row.attendance_status) ||
          row.missing_required_count === 0
        ) {
          return false;
        }
      } else if (filterMode !== "all" && row.level_name !== filterMode) {
        return false;
      }

      if (q) {
        return (
          row.full_name.toLowerCase().includes(q) ||
          row.student_code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [board, filterMode, query]);

  const activeStudent = React.useMemo(
    () => board.find((r) => r.student_id === activeStudentId) ?? null,
    [board, activeStudentId],
  );

  const pendingAttendanceCount = board.filter(
    (r) => r.attendance_status === null,
  ).length;
  const missingCount = board.filter(
    (r) => isAttended(r.attendance_status) && r.missing_required_count > 0,
  ).length;
  const dateOptions = React.useMemo(
    () => getEditableDates(todayIso, editWindowDays),
    [todayIso, editWindowDays],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Student Board"
        description={formatInstitutionDate(selectedDate + "T12:00:00Z", timezone)}
      />

      {/* Date switcher + search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5"
          role="group"
          aria-label="Select date"
        >
          {dateOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleDateChange(opt.value)}
              disabled={loading}
              className={cn(
                "min-h-10 rounded-xl px-3.5 text-xs font-semibold transition-colors",
                selectedDate === opt.value
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-foreground hover:bg-surface-muted",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[160px] flex-1 sm:max-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search student…"
            className="h-10 pl-9 text-xs"
            aria-label="Search students on board"
          />
        </div>
      </div>

      {/* Attendance pending callout */}
      {!loading && !error && pendingAttendanceCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/40 bg-accent-soft/70 px-4 py-3 text-xs text-foreground">
          <span>
            <strong>{pendingAttendanceCount}</strong> student
            {pendingAttendanceCount === 1 ? "" : "s"} awaiting attendance before
            lessons can be recorded.
          </span>
          <Button asChild size="sm" variant="primary">
            <Link to="/teacher/attendance">
              <ClipboardCheck className="h-3.5 w-3.5" />
              Take Attendance
            </Link>
          </Button>
        </div>
      ) : null}

      {/* Filter chips */}
      {!loading && !error && board.length > 0 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={cn(
              "min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors",
              filterMode === "all"
                ? "bg-primary text-white"
                : "border border-border bg-surface text-foreground hover:bg-surface-muted",
            )}
          >
            All ({board.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("missing")}
            className={cn(
              "min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors",
              filterMode === "missing"
                ? "bg-accent text-accent-foreground"
                : "border border-border bg-surface text-foreground hover:bg-surface-muted",
            )}
          >
            Missing ({missingCount})
          </button>
          {levelNames.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setFilterMode(lvl)}
              className={cn(
                "min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors",
                filterMode === lvl
                  ? "bg-secondary text-white"
                  : "border border-border bg-surface text-foreground hover:bg-surface-muted",
              )}
            >
              {lvl}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Loading student board…" variant="cards" />
      ) : error ? (
        <ErrorState
          title="Could not load student board"
          message={error}
          onRetry={() => void loadBoard(selectedDate)}
        />
      ) : board.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No active students"
          description="No active students are registered yet."
        />
      ) : filteredBoard.length === 0 ? (
        <EmptyState
          icon={<Search className="h-6 w-6" />}
          title="No matching students"
          description="Try clearing the search or switching filters."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setFilterMode("all");
                setQuery("");
              }}
            >
              Show all students
            </Button>
          }
        />
      ) : (
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3"
          data-testid="teacher-board-grid"
        >
          {filteredBoard.map((row) => {
            const lessons = parseBoardLessons(row.lessons);
            const { state: cardState, interactive } = getStudentCardState(row);
            const isAbsent = cardState === "absent";
            const isPending = cardState === "attendance_pending";
            const isLate = row.attendance_status === "late";

            return (
              <button
                key={row.student_id}
                type="button"
                disabled={!interactive}
                aria-disabled={!interactive}
                data-testid={`student-card-${row.student_code}`}
                data-card-state={cardState}
                onClick={() => {
                  if (interactive) {
                    setActiveStudentId(row.student_id);
                  }
                }}
                className={cn(
                  "group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  interactive &&
                    "cursor-pointer border-border bg-surface shadow-[var(--shadow-card)] hover:border-primary/40 active:scale-[0.99]",
                  cardState === "complete" && "border-strong/35",
                  isAbsent &&
                    "cursor-not-allowed border-border/70 bg-surface-muted/80 opacity-60 grayscale",
                  isPending &&
                    "cursor-not-allowed border-dashed border-border bg-surface-muted/40 opacity-80",
                )}
              >
                {/* Large subtle background completed count */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "font-display pointer-events-none absolute -right-1 -top-2 select-none text-6xl font-bold leading-none",
                    cardState === "complete"
                      ? "text-strong/12"
                      : isAbsent || isPending
                        ? "text-muted-foreground/10"
                        : "text-primary/10",
                  )}
                >
                  {row.completed_count}
                </span>

                {/* Top info */}
                <div className="relative z-10 space-y-1">
                  <div className="flex items-start justify-between gap-1">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
                      {row.full_name}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {row.level_name}
                    </span>
                    {isAbsent ? (
                      <Badge variant="muted" className="px-1.5 py-0 text-[10px]">
                        Absent
                      </Badge>
                    ) : isPending ? (
                      <Badge variant="accent" className="px-1.5 py-0 text-[10px]">
                        Pending
                      </Badge>
                    ) : (
                      <>
                        {isLate ? (
                          <Badge variant="accent" className="px-1.5 py-0 text-[10px]">
                            Late
                          </Badge>
                        ) : null}
                        <span className="text-[11px] font-semibold text-primary">
                          · {formatScore(row.daily_points)} pts
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Lesson state indicators */}
                <div className="relative z-10 mt-3 space-y-1">
                  {LESSON_ORDER.map((lt) => (
                    <LessonIndicator
                      key={lt}
                      lessonType={lt}
                      item={lessons[lt]}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <AssessmentSheet
        open={Boolean(activeStudent)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setActiveStudentId(null);
        }}
        student={activeStudent}
        date={selectedDate}
        rules={rules}
        onSaved={refreshBoardQuietly}
      />
    </div>
  );
}
