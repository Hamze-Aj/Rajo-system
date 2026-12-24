import * as React from "react";
import {
  ArrowLeft,
  ArrowUpCircle,
  BookOpen,
  Calendar,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { StatCard } from "@/components/common/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fetchStudentProfile,
  promoteStudent,
  type StudentProfileData,
} from "@/lib/api";
import { toFriendlyError } from "@/lib/errors";
import { formatScore, isAttended, LESSON_LABELS } from "@/features/teacher/teacherLogic";

export function TeacherStudentProfilePage() {
  const { studentId: id } = useParams<{ studentId: string }>();
  const [data, setData] = React.useState<StudentProfileData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [targetLevelId, setTargetLevelId] = React.useState("");
  const [promotionNote, setPromotionNote] = React.useState("");
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [promoting, setPromoting] = React.useState(false);

  const loadProfile = React.useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchStudentProfile(id);
      setData(result);
      if (result?.level) {
        const nextLevel = result.levels.find(
          (lv) => lv.sort_order > result.level!.sort_order,
        );
        setTargetLevelId(nextLevel?.id ?? "");
      }
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleConfirmPromotion = async () => {
    if (!data || !targetLevelId || promoting) return;
    setPromoting(true);
    try {
      await promoteStudent({
        studentId: data.student.id,
        toLevelId: targetLevelId,
        note: promotionNote,
      });
      toast.success(`${data.student.full_name} promoted successfully`);
      setPromotionNote("");
      setConfirmOpen(false);
      await loadProfile();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setPromoting(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading student profile…" variant="cards" />;
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load student profile"
        message={error}
        onRetry={() => void loadProfile()}
      />
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon={<User className="h-6 w-6" />}
        title="Student not found"
        description="This student record could not be found."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/teacher/students">Back to Students</Link>
          </Button>
        }
      />
    );
  }

  const { student, level, levels, levelHistory, recentPoints, recentAssessments } =
    data;
  const levelMap = new Map(levels.map((lv) => [lv.id, lv.name]));

  const daysPresent = recentPoints.filter((p) =>
    isAttended(p.attendance_status),
  ).length;
  const daysLate = recentPoints.filter(
    (p) => p.attendance_status === "late",
  ).length;
  const daysAbsent = recentPoints.filter(
    (p) => p.attendance_status === "absent",
  ).length;
  const totalPoints = recentPoints.reduce(
    (sum, p) => sum + (p.total_points ?? 0),
    0,
  );
  const avgPoints = daysPresent > 0 ? totalPoints / daysPresent : 0;

  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((student.chapters_completed / 30) * 100)),
  );

  const promotableLevels = level
    ? levels.filter((lv) => lv.sort_order > level.sort_order)
    : [];
  const selectedTargetLevel = levels.find((lv) => lv.id === targetLevelId);

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/teacher/students"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Students
        </Link>
      </div>

      {/* Header card */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-semibold text-foreground">
                {student.full_name}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                {student.student_code} · Enrolled {student.enrollment_date}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {level ? <Badge variant="primary">{level.name}</Badge> : null}
              <Badge
                variant={student.status === "active" ? "strong" : "muted"}
              >
                {student.status}
              </Badge>
            </div>
          </div>

          {/* Quran progress bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <BookOpen className="h-3.5 w-3.5 text-primary" />
                Memorization Progress
              </span>
              <span className="font-semibold text-primary">
                {student.chapters_completed} / 30 Juz ({progressPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Details grid */}
          <div className="grid grid-cols-1 gap-2.5 border-t border-border pt-3 text-sm sm:grid-cols-2">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Calendar className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Age at enrollment:{" "}
                <strong className="text-foreground">
                  {student.age_at_enrollment ?? "—"}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <User className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Guardian:{" "}
                <strong className="text-foreground">
                  {student.guardian_name || "—"}
                </strong>
              </span>
            </div>
            {student.guardian_phone ? (
              <div className="flex items-center gap-2 text-muted-foreground sm:col-span-2">
                <Phone className="h-4 w-4 shrink-0 text-primary" />
                <a
                  href={`tel:${student.guardian_phone}`}
                  className="font-medium text-primary hover:underline"
                >
                  {student.guardian_phone}
                </a>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Basic stats (last 30 recorded days) */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          label="Days Attended"
          value={daysPresent}
          helper={`${daysLate} late · ${daysAbsent} absent (last 30 records)`}
          tone="strong"
        />
        <StatCard
          label="Total Points"
          value={formatScore(totalPoints)}
          helper={`Avg ${avgPoints.toFixed(1)} / attended day`}
          tone="primary"
        />
      </div>

      {/* Promotion Card */}
      {student.status === "active" && promotableLevels.length > 0 ? (
        <Card className="border-primary/25">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-2">
              <ArrowUpCircle className="h-5 w-5 text-primary" />
              <div>
                <h2 className="font-display text-base font-semibold text-foreground">
                  Approve Level Promotion
                </h2>
                <p className="text-xs text-muted-foreground">
                  Historical scores stay tied to {level?.name}; future lessons
                  use the new level.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="promote-level-select">Target level</Label>
              <select
                id="promote-level-select"
                value={targetLevelId}
                onChange={(e) => setTargetLevelId(e.target.value)}
                className="flex h-11 w-full rounded-xl border border-input bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {promotableLevels.map((lv) => (
                  <option key={lv.id} value={lv.id}>
                    {lv.name} ({lv.min_chapters}–{lv.max_chapters} Juz)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="promote-note">Note (optional)</Label>
              <Input
                id="promote-note"
                value={promotionNote}
                onChange={(e) => setPromotionNote(e.target.value)}
                placeholder="e.g. Completed required Juz smoothly"
                maxLength={200}
              />
            </div>

            <Button
              type="button"
              variant="primary"
              className="w-full"
              disabled={!targetLevelId || promoting}
              onClick={() => setConfirmOpen(true)}
            >
              <ShieldCheck className="h-4 w-4" />
              Promote to {selectedTargetLevel?.name ?? "Next Level"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Recent Assessments */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-display text-base font-semibold text-foreground">
            Recent Assessments
          </h2>
          {recentAssessments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No assessments recorded yet for this student.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">
              {recentAssessments.map((a) => {
                const isStrong =
                  a.final_score >= (a.strong_threshold_at_time ?? 0);
                return (
                  <li
                    key={a.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {LESSON_LABELS[a.lesson_type].full}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {a.assessment_date}
                        {a.lesson_type === "subac" && a.missed_ayahs !== null
                          ? ` · ${a.missed_ayahs} missed Ayahs`
                          : ""}
                      </p>
                    </div>
                    <Badge variant={isStrong ? "strong" : "weak"}>
                      {formatScore(a.final_score)}/
                      {formatScore(a.max_score_at_time)}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Level History */}
      {levelHistory.length > 0 ? (
        <Card>
          <CardContent className="space-y-2.5 p-4">
            <h2 className="font-display text-base font-semibold text-foreground">
              Level History
            </h2>
            <ul className="divide-y divide-border/70 text-xs">
              {levelHistory.map((h) => (
                <li
                  key={h.id}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {h.from_level_id
                        ? `${levelMap.get(h.from_level_id) ?? "Previous"} → ${levelMap.get(h.to_level_id) ?? "New"}`
                        : `Placed in ${levelMap.get(h.to_level_id) ?? "Level"}`}
                    </p>
                    {h.note ? (
                      <p className="text-muted-foreground">{h.note}</p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-muted-foreground">
                    {h.effective_date}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Promote ${student.full_name}?`}
        description={`This will move ${student.full_name} from ${level?.name ?? "current level"} to ${selectedTargetLevel?.name ?? "the selected level"}. Past scores and rankings will remain tied to their previous level.`}
        confirmLabel="Approve Promotion"
        loading={promoting}
        onConfirm={handleConfirmPromotion}
      />
    </div>
  );
}
