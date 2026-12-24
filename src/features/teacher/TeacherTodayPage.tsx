import * as React from "react";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  LayoutGrid,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fetchInstitutionSettings, fetchTeacherDailyBoard } from "@/lib/api";
import {
  DEFAULT_TIMEZONE,
  formatInstitutionDate,
  toIsoDateInZone,
} from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import { isAttended } from "@/features/teacher/teacherLogic";
import { useAuthStore } from "@/stores/authStore";
import type { TeacherBoardRow } from "@/types/database.types";

export function TeacherTodayPage() {
  const { profile } = useAuthStore();
  const [timezone, setTimezone] = React.useState(DEFAULT_TIMEZONE);
  const [todayIso, setTodayIso] = React.useState(() =>
    toIsoDateInZone(new Date(), DEFAULT_TIMEZONE),
  );
  const [board, setBoard] = React.useState<TeacherBoardRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const settings = await fetchInstitutionSettings();
      const tz = settings?.timezone ?? DEFAULT_TIMEZONE;
      const iso = toIsoDateInZone(new Date(), tz);
      setTimezone(tz);
      setTodayIso(iso);

      const rows = await fetchTeacherDailyBoard(iso);
      setBoard(rows);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const presentCount = board.filter(
    (r) => r.attendance_status === "present",
  ).length;
  const lateCount = board.filter(
    (r) => r.attendance_status === "late",
  ).length;
  const absentCount = board.filter(
    (r) => r.attendance_status === "absent",
  ).length;
  const pendingAttendanceCount = board.filter(
    (r) => r.attendance_status === null,
  ).length;
  const missingLessonsTotal = board.reduce(
    (sum, r) => sum + (r.missing_required_count ?? 0),
    0,
  );
  const studentsMissingLessons = board.filter(
    (r) => isAttended(r.attendance_status) && r.missing_required_count > 0,
  );
  const attendanceTaken = board.length > 0 && pendingAttendanceCount === 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Today's Teaching"
        description={
          profile
            ? `Assalamu Alaikum, ${profile.full_name} · ${formatInstitutionDate(todayIso + "T12:00:00Z", timezone)}`
            : formatInstitutionDate(todayIso + "T12:00:00Z", timezone)
        }
      />

      {/* Primary Action Card */}
      <Card className="border-primary/20 bg-gradient-to-br from-primary to-primary-hover text-primary-foreground shadow-[var(--shadow-card)]">
        <CardContent className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-white">
                <CalendarDays className="h-3.5 w-3.5" />
                {attendanceTaken ? "Attendance Recorded" : "Step 1 · Daily Roll Call"}
              </div>
              <h2 className="font-display text-xl font-semibold text-white">
                {attendanceTaken
                  ? "Ready for Quran Assessments"
                  : "Start with Daily Attendance"}
              </h2>
              <p className="text-sm text-white/85">
                {attendanceTaken
                  ? `${presentCount} present, ${lateCount} late and ${absentCount} absent today. Open the board to record lessons.`
                  : pendingAttendanceCount > 0
                    ? `${pendingAttendanceCount} of ${board.length} active students still need attendance marked.`
                    : "Mark present, late and absent students before recording lessons."}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              asChild
              size="lg"
              variant="gold"
              className="w-full sm:flex-1"
            >
              <Link to="/teacher/attendance">
                <ClipboardCheck className="h-5 w-5" />
                {attendanceTaken ? "Update Attendance" : "Take Attendance"}
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="w-full border-white/30 bg-white/10 text-white hover:bg-white/20 sm:flex-1"
            >
              <Link to="/teacher/board">
                <LayoutGrid className="h-5 w-5" />
                Open Student Board
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading today's summary…" variant="cards" />
      ) : error ? (
        <ErrorState
          title="Could not load today's summary"
          message={error}
          onRetry={() => void loadData()}
        />
      ) : board.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No active students yet"
          description="Ask an administrator to register students before taking attendance."
        />
      ) : (
        <>
          {/* Quick Counts */}
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              label="Present"
              value={presentCount}
              helper={
                pendingAttendanceCount > 0
                  ? `${pendingAttendanceCount} pending`
                  : `of ${board.length} active`
              }
              tone="strong"
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <StatCard
              label="Late"
              value={lateCount}
              helper="Attended, −3 pts"
              tone={lateCount > 0 ? "accent" : "default"}
              icon={<Clock className="h-4 w-4" />}
            />
            <StatCard
              label="Absent"
              value={absentCount}
              helper={
                absentCount === 0
                  ? "Full attendance so far"
                  : "Excluded from today's board"
              }
              tone={absentCount > 0 ? "weak" : "default"}
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              label="Missing Lessons"
              value={missingLessonsTotal}
              helper={
                studentsMissingLessons.length > 0
                  ? `Across ${studentsMissingLessons.length} students`
                  : presentCount + lateCount > 0
                    ? "All required lessons done"
                    : "Mark attendance first"
              }
              tone={missingLessonsTotal > 0 ? "accent" : "strong"}
              icon={<AlertCircle className="h-4 w-4" />}
            />
          </div>

          {/* Students Missing Required Lessons */}
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-foreground">
                    Remaining Required Lessons
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Present and late students who still have unassessed required lessons
                  </p>
                </div>
                <Link
                  to="/teacher/board"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Board
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {studentsMissingLessons.length === 0 ? (
                <div className="rounded-xl bg-surface-muted/60 px-3.5 py-4 text-center text-sm text-muted-foreground">
                  {presentCount + lateCount === 0
                    ? "Take attendance to see today's required lessons."
                    : "Every present or late student has completed today's required lessons."}
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {studentsMissingLessons.slice(0, 6).map((student) => (
                    <li key={student.student_id}>
                      <Link
                        to={`/teacher/board?student=${student.student_id}`}
                        className="flex min-h-12 items-center justify-between gap-3 py-2.5 transition-colors hover:bg-surface-muted/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {student.full_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {student.level_name} · {student.student_code}
                          </p>
                        </div>
                        <Badge variant="accent">
                          {student.missing_required_count} missing
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {studentsMissingLessons.length > 6 ? (
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link to="/teacher/board">
                    View all {studentsMissingLessons.length} students on board
                  </Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
