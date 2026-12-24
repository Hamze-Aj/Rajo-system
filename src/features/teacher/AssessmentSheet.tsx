import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertCircle, CheckCircle2, Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  recordSubacEntry,
  saveAssessment,
  type ScoringRulesByLesson,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { toFriendlyError } from "@/lib/errors";
import {
  buildScoreQuickPicks,
  computeSubacPreview,
  formatScore,
  getLessonBadgeState,
  LESSON_LABELS,
  LESSON_ORDER,
  parseBoardLessons,
} from "@/features/teacher/teacherLogic";
import type { LessonType, TeacherBoardRow } from "@/types/database.types";

export interface AssessmentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: TeacherBoardRow | null;
  date: string;
  rules: ScoringRulesByLesson | null;
  onSaved: () => Promise<void>;
}

const SUBAC_QUICK_PICKS = [0, 1, 2, 3, 4, 5, 6, 8, 10] as const;

export function AssessmentSheet({
  open,
  onOpenChange,
  student,
  date,
  rules,
  onSaved,
}: AssessmentSheetProps) {
  const lessons = React.useMemo(
    () => (student ? parseBoardLessons(student.lessons) : null),
    [student],
  );

  const [selectedLesson, setSelectedLesson] = React.useState<LessonType>("cashir");
  const [rawScore, setRawScore] = React.useState<number>(0);
  const [missedAyahs, setMissedAyahs] = React.useState<number>(0);
  const [subacMode, setSubacMode] = React.useState<"add" | "replace">("add");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlightRef = React.useRef(false);

  // Choose first unassessed required lesson when opening a student
  React.useEffect(() => {
    if (!open || !lessons) return;
    const firstMissing = LESSON_ORDER.find(
      (lt) => lessons[lt].state === "not_assessed",
    );
    setSelectedLesson(firstMissing ?? "cashir");
    setError(null);
    setNote("");
  }, [open, student?.student_id, lessons]);

  // Sync score inputs when lesson tab or student data changes
  React.useEffect(() => {
    if (!open || !lessons || !rules) return;
    const current = lessons[selectedLesson];
    const rule = rules[selectedLesson];
    setError(null);
    setNote("");

    if (selectedLesson === "subac") {
      if (current.state === "completed") {
        setSubacMode("add");
        setMissedAyahs(0);
      } else {
        setSubacMode("add");
        setMissedAyahs(0);
      }
    } else {
      const defaultScore =
        current.final_score !== null
          ? current.final_score
          : (rule.strong_threshold ?? rule.max_score ?? 10);
      setRawScore(defaultScore);
    }
  }, [open, selectedLesson, student?.student_id, lessons, rules]);

  if (!student || !lessons || !rules) {
    return null;
  }

  const currentLesson = lessons[selectedLesson];
  const currentRule = rules[selectedLesson];
  const minScore = currentRule.min_score ?? 0;
  const maxScore = currentRule.max_score ?? (selectedLesson === "cashir" ? 10 : 20);
  const strongThreshold = currentRule.strong_threshold ?? Math.ceil(maxScore * 0.7);
  const quickPicks = buildScoreQuickPicks(minScore, maxScore);

  const existingSubacMissed =
    selectedLesson === "subac" && currentLesson.state === "completed"
      ? (currentLesson.missed_ayahs ?? 0)
      : 0;
  const effectiveSubacMissed =
    subacMode === "add" ? existingSubacMissed + missedAyahs : missedAyahs;
  const subacPreview = computeSubacPreview(effectiveSubacMissed, rules.subac);
  const deltaDeduction = missedAyahs * (rules.subac.subac_deduction_per_ayah ?? 5);

  const stepScore = (delta: number) => {
    setRawScore((prev) => {
      const next = Math.round((prev + delta) * 2) / 2;
      return Math.max(minScore, Math.min(maxScore, next));
    });
  };

  const stepMissed = (delta: number) => {
    setMissedAyahs((prev) => Math.max(0, Math.min(200, prev + delta)));
  };

  const handleSave = async () => {
    if (inFlightRef.current || saving) return;
    inFlightRef.current = true;
    setSaving(true);
    setError(null);

    try {
      if (selectedLesson === "subac") {
        if (subacMode === "add") {
          await recordSubacEntry({
            studentId: student.student_id,
            date,
            missedAyahs,
            note,
          });
        } else {
          await saveAssessment({
            studentId: student.student_id,
            date,
            lessonType: "subac",
            missedAyahs,
            note,
          });
        }
      } else {
        await saveAssessment({
          studentId: student.student_id,
          date,
          lessonType: selectedLesson,
          rawScore,
          note,
        });
      }

      await onSaved();
      toast.success(
        `Saved ${LESSON_LABELS[selectedLesson].full} for ${student.full_name}`,
      );
      onOpenChange(false);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setSaving(false);
      inFlightRef.current = false;
    }
  };

  const isScoreStrong = rawScore >= strongThreshold;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/45 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby="assessment-sheet-desc"
          className="safe-bottom fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-border bg-surface p-5 shadow-2xl focus:outline-none"
        >
          {/* Drag handle visual */}
          <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-border" />

          {/* Header */}
          <div className="flex items-start justify-between gap-3 pr-2">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-display truncate text-lg font-semibold text-foreground">
                {student.full_name}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description
                id="assessment-sheet-desc"
                className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
              >
                <span>{student.level_name}</span>
                <span>·</span>
                <span>{student.student_code}</span>
                <span>·</span>
                <span className="font-semibold text-primary">
                  {formatScore(student.daily_points)} pts today
                </span>
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              aria-label="Close assessment panel"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>

          {/* Lesson Tabs */}
          <div
            className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-muted p-1"
            role="tablist"
            aria-label="Select lesson"
          >
            {LESSON_ORDER.map((lt) => {
              const item = lessons[lt];
              const badgeState = getLessonBadgeState(item);
              const active = selectedLesson === lt;

              return (
                <button
                  key={lt}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedLesson(lt)}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs font-semibold transition-all",
                    active
                      ? "bg-surface text-primary shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        badgeState === "strong" && "bg-strong",
                        badgeState === "weak" && "bg-weak",
                        badgeState === "not_done" && "bg-accent",
                        badgeState === "not_required" && "bg-muted-foreground/40",
                      )}
                    />
                    {LESSON_LABELS[lt].short}
                  </span>
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {badgeState === "strong" || badgeState === "weak"
                      ? `${formatScore(item.final_score)}/${formatScore(item.max_score)}`
                      : badgeState === "not_required"
                        ? "N/A"
                        : "Pending"}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Optional/Not-required notice */}
          {!currentLesson.is_required ? (
            <div className="mt-3 rounded-xl border border-border bg-surface-muted/60 px-3 py-2 text-xs text-muted-foreground">
              {LESSON_LABELS[selectedLesson].full} is{" "}
              <strong className="text-foreground">not required</strong> for{" "}
              {student.level_name} today. You can still record it, but it will
              not add ranking points.
            </div>
          ) : null}

          {/* Score Controls */}
          {selectedLesson !== "subac" ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-border bg-surface-muted/40 p-3.5">
                <button
                  type="button"
                  aria-label="Decrease score"
                  onClick={() => stepScore(-1)}
                  disabled={saving || rawScore <= minScore}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-muted disabled:opacity-40"
                >
                  <Minus className="h-5 w-5" />
                </button>

                <div className="text-center">
                  <div className="font-display text-3xl font-bold text-foreground">
                    {formatScore(rawScore)}
                    <span className="text-base font-medium text-muted-foreground">
                      {" "}
                      / {formatScore(maxScore)}
                    </span>
                  </div>
                  <div className="mt-1">
                    <Badge variant={isScoreStrong ? "strong" : "weak"}>
                      {isScoreStrong ? "Strong" : "Weak"} (≥ {strongThreshold})
                    </Badge>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Increase score"
                  onClick={() => stepScore(1)}
                  disabled={saving || rawScore >= maxScore}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-muted disabled:opacity-40"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              {/* Quick-pick score chips */}
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Quick pick
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {quickPicks.map((val) => {
                    const isPicked = rawScore === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        disabled={saving}
                        onClick={() => setRawScore(val)}
                        className={cn(
                          "min-h-10 min-w-10 rounded-xl px-3 text-sm font-semibold transition-colors",
                          isPicked
                            ? val >= strongThreshold
                              ? "bg-strong text-white"
                              : "bg-weak text-white"
                            : "border border-border bg-surface text-foreground hover:bg-surface-muted",
                        )}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* Subac Controls */
            <div className="mt-4 space-y-4">
              {currentLesson.state === "completed" ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary-soft/60 px-3 py-2 text-xs">
                  <span className="font-medium text-primary">
                    Already recorded: {existingSubacMissed} missed →{" "}
                    {formatScore(currentLesson.final_score)}/
                    {subacPreview.startingScore}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSubacMode("add");
                        setMissedAyahs(0);
                      }}
                      className={cn(
                        "rounded-lg px-2 py-1 text-[11px] font-semibold",
                        subacMode === "add"
                          ? "bg-primary text-white"
                          : "bg-surface text-foreground",
                      )}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubacMode("replace");
                        setMissedAyahs(existingSubacMissed);
                      }}
                      className={cn(
                        "rounded-lg px-2 py-1 text-[11px] font-semibold",
                        subacMode === "replace"
                          ? "bg-primary text-white"
                          : "bg-surface text-foreground",
                      )}
                    >
                      Replace total
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-between rounded-2xl border border-border bg-surface-muted/40 p-3.5">
                <button
                  type="button"
                  aria-label="Decrease missed Ayahs"
                  onClick={() => stepMissed(-1)}
                  disabled={saving || missedAyahs <= 0}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-muted disabled:opacity-40"
                >
                  <Minus className="h-5 w-5" />
                </button>

                <div className="text-center">
                  <p className="text-xs font-medium text-muted-foreground">
                    {subacMode === "add" && currentLesson.state === "completed"
                      ? "Additional Missed Ayahs"
                      : "Missed Ayahs"}
                  </p>
                  <div className="font-display text-3xl font-bold text-foreground">
                    {missedAyahs}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    −{deltaDeduction} pts ({subacPreview.deductionPerAyah} per Ayah)
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Increase missed Ayahs"
                  onClick={() => stepMissed(1)}
                  disabled={saving}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-muted disabled:opacity-40"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              {/* Quick-pick missed Ayahs */}
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Quick pick missed Ayahs
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUBAC_QUICK_PICKS.map((count) => {
                    const isSelected = Number(missedAyahs) === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={isSelected}
                        data-selected={isSelected ? "true" : "false"}
                        disabled={saving}
                        onClick={() => setMissedAyahs(count)}
                        className={cn(
                          "min-h-10 min-w-10 rounded-xl border px-3 text-sm font-semibold",
                          isSelected
                            ? "border-primary bg-primary text-white"
                            : "border-border bg-surface text-foreground hover:bg-surface-muted",
                        )}
                      >
                        {count}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Computed Deduction & Remaining Score Preview */}
              <div
                data-testid="subac-preview"
                className="rounded-2xl border border-border bg-surface-muted/50 p-3.5 text-sm"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Daily starting score</span>
                  <span className="font-semibold text-foreground">
                    {subacPreview.startingScore}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Total deduction ({subacPreview.missedAyahs} ×{" "}
                    {subacPreview.deductionPerAyah})
                  </span>
                  <span className="font-semibold text-weak">
                    −{subacPreview.totalDeduction}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                  <span className="font-medium text-foreground">
                    Remaining Subac score
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-lg font-bold text-foreground">
                      {subacPreview.remainingScore} / {subacPreview.startingScore}
                    </span>
                    <Badge variant={subacPreview.isStrong ? "strong" : "weak"}>
                      {subacPreview.isStrong ? "Strong" : "Weak"}
                    </Badge>
                  </div>
                </div>
                {subacPreview.hitFloor ? (
                  <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">
                    Minimum floor ({subacPreview.floor}) reached — score cannot
                    go below {subacPreview.floor}.
                  </p>
                ) : null}
              </div>
            </div>
          )}

          {/* Optional note */}
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="assessment-note">Note (optional)</Label>
            <Input
              id="assessment-note"
              placeholder="e.g. Surah Al-Baqarah, strong tajweed"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={saving}
              maxLength={240}
            />
          </div>

          {/* Server validation error */}
          {error ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/30 bg-weak-soft px-3 py-2.5 text-xs font-medium text-weak"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Save CTA */}
          <div className="mt-5 flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-28"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="lg"
              className="flex-1"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              <CheckCircle2 className="h-5 w-5" />
              {saving
                ? "Saving…"
                : `Save ${LESSON_LABELS[selectedLesson].full}`}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
