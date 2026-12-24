import * as React from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  RefreshCw,
  Save,
  Users,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  fetchInstitutionSettings,
  fetchTeacherDailyBoard,
  saveAttendance,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  DEFAULT_TIMEZONE,
  formatInstitutionDate,
  toIsoDateInZone,
} from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import {
  buildAttendanceDraft,
  getEditableDates,
  markAllPresentInDraft,
  setStudentAttendanceInDraft,
  summarizeAttendanceDraft,
  type AttendanceDraft,
} from "@/features/teacher/teacherLogic";
import type { TeacherBoardRow } from "@/types/database.types";

export function TeacherAttendancePage() {
  const [timezone, setTimezone] = React.useState(DEFAULT_TIMEZONE);
  const [editWindowDays, setEditWindowDays] = React.useState(1);
  const [todayIso, setTodayIso] = React.useState(() =>
    toIsoDateInZone(new Date(), DEFAULT_TIMEZONE),
  );
  const [selectedDate, setSelectedDate] = React.useState(() =>
    toIsoDateInZone(new Date(), DEFAULT_TIMEZONE),
  );

  const [board, setBoard] = React.useState<TeacherBoardRow[]>([]);
  const [draft, setDraft] = React.useState<AttendanceDraft>({});
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [savedAt, setSavedAt] = React.useState<string | null>(null);
  const inFlightRef = React.useRef(false);

  const loadBoard = React.useCallback(async (dateIso?: string) => {
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    try {
      const settings = await fetchInstitutionSettings();
      const tz = settings?.timezone ?? DEFAULT_TIMEZONE;
      const today = toIsoDateInZone(new Date(), tz);
      const targetDate = dateIso ?? today;

      setTimezone(tz);
      setEditWindowDays(settings?.teacher_edit_window_days ?? 1);
      setTodayIso(today);
      if (!dateIso) setSelectedDate(today);

      const rows = await fetchTeacherDailyBoard(targetDate);
      setBoard(rows);
      setDraft(buildAttendanceDraft(rows));
    } catch (err) {
      setLoadError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    setSavedAt(null);
    void loadBoard(newDate);
  };

  const studentIds = React.useMemo(
    () => board.map((row) => row.student_id),
    [board],
  );
  const summary = React.useMemo(
    () => summarizeAttendanceDraft(draft, studentIds),
    [draft, studentIds],
  );
  const dateOptions = React.useMemo(
    () => getEditableDates(todayIso, editWindowDays),
    [todayIso, editWindowDays],
  );

  const handleMarkAllPresent = () => {
    setDraft(markAllPresentInDraft(studentIds));
    setSavedAt(null);
    setSaveError(null);
  };

  const handleSave = async () => {
    if (inFlightRef.current || saving) return;
    if (summary.markedEntries.length === 0) {
      setSaveError("Mark at least one student Present, Late or Absent before saving.");
      return;
    }

    inFlightRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await saveAttendance(selectedDate, summary.markedEntries);
      const refreshed = await fetchTeacherDailyBoard(selectedDate);
      setBoard(refreshed);
      setDraft(buildAttendanceDraft(refreshed));
      const nowLabel = new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: timezone,
      }).format(new Date());
      setSavedAt(nowLabel);
      toast.success(
        `Attendance saved (${summary.present} present, ${summary.late} late, ${summary.absent} absent)`,
      );
    } catch (err) {
      const message = toFriendlyError(err);
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
      inFlightRef.current = false;
    }
  };

  return (
    <div className="space-y-4 pb-20">
      <PageHeader
        title="Daily Attendance"
        description={formatInstitutionDate(selectedDate + "T12:00:00Z", timezone)}
      />

      {/* Date switcher + Mark all present */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" role="group" aria-label="Select date">
          {dateOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleDateChange(opt.value)}
              disabled={loading || saving}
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

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleMarkAllPresent}
          disabled={loading || saving || board.length === 0}
        >
          <CheckCheck className="h-4 w-4 text-strong" />
          Mark all present
        </Button>
      </div>

      {/* Live summary strip */}
      {!loading && !loadError && board.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="strong">Present: {summary.present}</Badge>
          <Badge variant="accent">Late: {summary.late}</Badge>
          <Badge variant="weak">Absent: {summary.absent}</Badge>
          {summary.unmarked > 0 ? (
            <Badge variant="accent">Unmarked: {summary.unmarked}</Badge>
          ) : (
            <Badge variant="primary">All {board.length} marked</Badge>
          )}
        </div>
      ) : null}

      {/* Saved feedback banner */}
      {savedAt ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-strong/30 bg-strong-soft px-4 py-3 text-sm text-strong"
        >
          <span className="font-medium">
            Attendance saved at {savedAt}.
          </span>
          <Link
            to="/teacher/board"
            className="text-xs font-semibold underline underline-offset-2"
          >
            Go to Student Board →
          </Link>
        </div>
      ) : null}

      {/* Save error banner with retry */}
      {saveError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-weak-soft px-4 py-3 text-sm text-weak"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleSave()}
            disabled={saving}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Loading students for attendance…" variant="cards" />
      ) : loadError ? (
        <ErrorState
          title="Could not load attendance"
          message={loadError}
          onRetry={() => void loadBoard(selectedDate)}
        />
      ) : board.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No active students"
          description="There are no active students to take attendance for."
        />
      ) : (
        <div className="space-y-2.5">
          {board.map((student) => {
            const status = draft[student.student_id];
            const isPresent = status === "present";
            const isLate = status === "late";
            const isAbsent = status === "absent";
            const choose = (next: "present" | "late" | "absent") => {
              setDraft((prev) =>
                setStudentAttendanceInDraft(prev, student.student_id, next),
              );
              setSavedAt(null);
            };
            const baseBtn =
              "inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60";
            const idleBtn =
              "border border-border bg-surface text-foreground hover:bg-surface-muted";

            return (
              <Card
                key={student.student_id}
                className={cn(
                  "transition-colors",
                  isAbsent && "border-weak/30 bg-weak-soft/20",
                  isPresent && "border-strong/25",
                  isLate && "border-accent/40",
                )}
              >
                <CardContent className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {student.full_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {student.level_name} · {student.student_code}
                    </p>
                  </div>

                  <div
                    className="grid w-full shrink-0 grid-cols-3 gap-1.5 sm:w-auto sm:min-w-[300px]"
                    role="group"
                    aria-label={`Attendance for ${student.full_name}`}
                  >
                    <button
                      type="button"
                      aria-pressed={isPresent}
                      disabled={saving}
                      onClick={() => choose("present")}
                      className={cn(
                        baseBtn,
                        isPresent ? "bg-strong text-white shadow-xs" : idleBtn,
                      )}
                    >
                      <Check className="h-4 w-4 shrink-0" />
                      Present
                    </button>

                    <button
                      type="button"
                      aria-pressed={isLate}
                      disabled={saving}
                      onClick={() => choose("late")}
                      className={cn(
                        baseBtn,
                        isLate ? "bg-accent text-foreground shadow-xs" : idleBtn,
                      )}
                    >
                      <Clock className="h-4 w-4 shrink-0" />
                      Late
                    </button>

                    <button
                      type="button"
                      aria-pressed={isAbsent}
                      disabled={saving}
                      onClick={() => choose("absent")}
                      className={cn(
                        baseBtn,
                        isAbsent ? "bg-weak text-white shadow-xs" : idleBtn,
                      )}
                    >
                      <X className="h-4 w-4 shrink-0" />
                      Absent
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Sticky save bar above bottom nav */}
      {!loading && !loadError && board.length > 0 ? (
        <div className="fixed inset-x-0 bottom-[68px] z-20 px-4 pb-2">
          <div className="mx-auto max-w-3xl">
            <Button
              type="button"
              size="lg"
              className="w-full shadow-lg"
              disabled={saving || summary.markedEntries.length === 0}
              onClick={() => void handleSave()}
            >
              <Save className="h-5 w-5" />
              {saving
                ? "Saving Attendance…"
                : `Save Attendance (${summary.markedEntries.length}/${board.length})`}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
