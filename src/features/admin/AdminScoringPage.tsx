import type { z } from "zod";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createScoringRuleVersion,
  fetchAllScoringRules,
  updateInstitutionSettings,
} from "@/lib/adminApi";
import { fetchInstitutionSettings } from "@/lib/api";
import { toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import {
  nextScoringRuleVersion,
  resolveEffectiveScoringRule,
  scoringRuleFormSchema,
  type ScoringRuleFormValues,
} from "@/features/admin/adminSchemas";
import { LESSON_LABELS, LESSON_ORDER } from "@/features/teacher/teacherLogic";
import type {
  InstitutionSettings,
  LessonType,
  ScoringRule,
} from "@/types/database.types";

export function AdminScoringPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [rules, setRules] = React.useState<ScoringRule[]>([]);
  const [settings, setSettings] = React.useState<InstitutionSettings | null>(
    null,
  );
  const [presentPts, setPresentPts] = React.useState<number>(10);
  const [absentPts, setAbsentPts] = React.useState<number>(0);
  const [lateDeduction, setLateDeduction] = React.useState<number>(3);
  const [savingAttPts, setSavingAttPts] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [savingRule, setSavingRule] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allRules, inst] = await Promise.all([
        fetchAllScoringRules(),
        fetchInstitutionSettings(),
      ]);
      setRules(allRules);
      setSettings(inst);
      if (inst) {
        setPresentPts(inst.attendance_present_points);
        setAbsentPts(inst.attendance_absent_points);
        setLateDeduction(inst.attendance_late_deduction ?? 3);
      }
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const form = useForm<ScoringRuleFormValues, unknown, z.output<typeof scoringRuleFormSchema>>({
    resolver: zodResolver(scoringRuleFormSchema),
    defaultValues: {
      lesson_type: "subac",
      min_score: 0,
      max_score: 55,
      strong_threshold: 38.5,
      subac_starting_score: 55,
      subac_deduction_per_ayah: 5,
      subac_floor: 0,
      effective_from: todayIso,
    },
  });

  const watchedLesson = form.watch("lesson_type");

  function openNewRuleDialog(lessonType: LessonType) {
    const current = resolveEffectiveScoringRule(rules, lessonType, todayIso);
    form.reset({
      lesson_type: lessonType,
      min_score: current?.min_score ?? 0,
      max_score:
        current?.max_score ??
        (lessonType === "cashir" ? 15 : lessonType === "cashir_dambeed" ? 20 : 55),
      strong_threshold:
        current?.strong_threshold ??
        (lessonType === "cashir" ? 10.5 : lessonType === "cashir_dambeed" ? 14 : 38.5),
      subac_starting_score: current?.subac_starting_score ?? 55,
      subac_deduction_per_ayah: current?.subac_deduction_per_ayah ?? 5,
      subac_floor: current?.subac_floor ?? 0,
      effective_from: todayIso,
    });
    setDialogOpen(true);
  }

  const onSubmitRule = form.handleSubmit(async (raw) => {
    const parsed = scoringRuleFormSchema.parse(raw);
    const nextVer = nextScoringRuleVersion(rules, parsed.lesson_type);
    setSavingRule(true);
    try {
      await createScoringRuleVersion({
        lesson_type: parsed.lesson_type,
        version: nextVer,
        min_score: parsed.min_score,
        max_score:
          parsed.lesson_type === "subac"
            ? parsed.subac_starting_score
            : parsed.max_score,
        subac_starting_score:
          parsed.lesson_type === "subac" ? parsed.subac_starting_score : null,
        subac_deduction_per_ayah:
          parsed.lesson_type === "subac"
            ? parsed.subac_deduction_per_ayah
            : null,
        subac_floor:
          parsed.lesson_type === "subac" ? parsed.subac_floor : null,
        strong_threshold: parsed.strong_threshold,
        effective_from: parsed.effective_from,
      });
      toast.success(
        `Created v${nextVer} for ${LESSON_LABELS[parsed.lesson_type].full} effective ${parsed.effective_from}`,
      );
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setSavingRule(false);
    }
  });

  async function handleSaveAttendancePoints(e: React.FormEvent) {
    e.preventDefault();
    setSavingAttPts(true);
    try {
      const updated = await updateInstitutionSettings({
        attendance_present_points: Number(presentPts),
        attendance_absent_points: Number(absentPts),
        attendance_late_deduction: Number(lateDeduction),
      });
      setSettings(updated);
      toast.success("Attendance point values updated");
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setSavingAttPts(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scoring Configuration"
        description="Configure Cashir, Cashir Dambeed, Subac starting score / deduction / floor, strong thresholds, and attendance points."
        badge={<Badge variant="primary">Versioned</Badge>}
      />

      {/* Explicit Historical Integrity Warning */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent-soft/70 px-4 py-3 text-xs text-foreground"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p>
          <strong>Historical scores are never rewritten.</strong> Every scoring
          change creates a new version with an <strong>effective date</strong>.
          Existing assessments remain linked to the scoring rule version that
          was active when they were recorded.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading scoring rules…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <>
          {/* Current Active Rules Cards */}
          <div className="grid gap-4 lg:grid-cols-3">
            {LESSON_ORDER.map((lt) => {
              const eff = resolveEffectiveScoringRule(rules, lt, todayIso);
              return (
                <Card key={lt} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-base font-semibold text-foreground">
                        {LESSON_LABELS[lt].full}
                      </h2>
                      <Badge variant="primary">
                        v{eff?.version ?? "—"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Effective from {eff?.effective_from ?? "—"}
                    </p>

                    <dl className="mt-4 space-y-2 text-sm">
                      {lt === "subac" ? (
                        <>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">
                              Daily starting score
                            </dt>
                            <dd className="font-semibold text-foreground">
                              {eff?.subac_starting_score ?? "—"}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">
                              Deduction per missed Ayah
                            </dt>
                            <dd className="font-semibold text-weak">
                              −{eff?.subac_deduction_per_ayah ?? 5}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">
                              Minimum floor
                            </dt>
                            <dd className="font-semibold text-foreground">
                              {eff?.subac_floor ?? 0}
                            </dd>
                          </div>
                        </>
                      ) : (
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">Score range</dt>
                          <dd className="font-semibold text-foreground">
                            {eff?.min_score ?? 0} – {eff?.max_score ?? 0}
                          </dd>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">
                          Strong threshold
                        </dt>
                        <dd className="font-semibold text-strong">
                          ≥ {eff?.strong_threshold ?? "—"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-5 w-full"
                    onClick={() => openNewRuleDialog(lt)}
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    New {LESSON_LABELS[lt].short} version
                  </Button>
                </Card>
              );
            })}
          </div>

          {/* Attendance Points */}
          {settings ? (
            <Card className="p-5">
              <h2 className="font-display text-base font-semibold text-foreground">
                Attendance Points
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Applied to newly recorded attendance entries (past attendance
                rows retain their stored points).
              </p>
              <form
                onSubmit={(e) => void handleSaveAttendancePoints(e)}
                className="mt-4 flex flex-wrap items-end gap-4"
              >
                <div className="w-44">
                  <Label htmlFor="att-present-pts">Present points</Label>
                  <Input
                    id="att-present-pts"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={presentPts}
                    onChange={(e) => setPresentPts(Number(e.target.value))}
                    className="mt-1"
                  />
                </div>
                <div className="w-44">
                  <Label htmlFor="att-absent-pts">Absent points</Label>
                  <Input
                    id="att-absent-pts"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={absentPts}
                    onChange={(e) => setAbsentPts(Number(e.target.value))}
                    className="mt-1"
                  />
                </div>
                <div className="w-44">
                  <Label htmlFor="att-late-deduction">Late deduction</Label>
                  <Input
                    id="att-late-deduction"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={lateDeduction}
                    onChange={(e) => setLateDeduction(Number(e.target.value))}
                    className="mt-1"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Late = {Math.max(0, Number(presentPts) - Number(lateDeduction))} pts
                  </p>
                </div>
                <Button type="submit" disabled={savingAttPts}>
                  <Save className="mr-2 h-4 w-4" />
                  {savingAttPts ? "Saving…" : "Save attendance points"}
                </Button>
              </form>
            </Card>
          ) : null}

          {/* Version History Table */}
          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-display text-base font-semibold text-foreground">
                Scoring Rule Version History
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Lesson</th>
                    <th className="px-4 py-3 font-medium">Version</th>
                    <th className="px-4 py-3 font-medium">Effective From</th>
                    <th className="px-4 py-3 font-medium">Rule Details</th>
                    <th className="px-4 py-3 font-medium">Strong ≥</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rules.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-3 font-medium text-foreground">
                        {LESSON_LABELS[r.lesson_type].full}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        v{r.version}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {r.effective_from}
                      </td>
                      <td className="px-4 py-3 text-xs text-foreground">
                        {r.lesson_type === "subac"
                          ? `Start ${r.subac_starting_score} · −${r.subac_deduction_per_ayah}/Ayah · Floor ${r.subac_floor}`
                          : `Range ${r.min_score} – ${r.max_score}`}
                      </td>
                      <td className="px-4 py-3 font-medium text-strong">
                        {r.strong_threshold ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* New Scoring Rule Version Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              New Scoring Rule Version ({LESSON_LABELS[watchedLesson].full})
            </DialogTitle>
            <DialogDescription>
              Applies only to assessments on or after the effective date. Past
              assessments are never modified.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => void onSubmitRule(e)}
            className="mt-4 space-y-4"
          >
            <div>
              <Label htmlFor="sr-effective">Effective from</Label>
              <Input
                id="sr-effective"
                type="date"
                {...form.register("effective_from")}
                className="mt-1"
              />
            </div>

            {watchedLesson === "subac" ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="sr-start">Starting score</Label>
                  <Input
                    id="sr-start"
                    type="number"
                    min={1}
                    {...form.register("subac_starting_score")}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="sr-deduct">Deduction / Ayah</Label>
                  <Input
                    id="sr-deduct"
                    type="number"
                    min={0}
                    step="0.5"
                    {...form.register("subac_deduction_per_ayah")}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="sr-floor">Floor</Label>
                  <Input
                    id="sr-floor"
                    type="number"
                    min={0}
                    {...form.register("subac_floor")}
                    className="mt-1"
                  />
                  {form.formState.errors.subac_floor ? (
                    <p className="mt-1 text-xs text-destructive">
                      {form.formState.errors.subac_floor.message}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="sr-min">Min score</Label>
                  <Input
                    id="sr-min"
                    type="number"
                    min={0}
                    {...form.register("min_score")}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="sr-max">Max score</Label>
                  <Input
                    id="sr-max"
                    type="number"
                    min={1}
                    {...form.register("max_score")}
                    className="mt-1"
                  />
                  {form.formState.errors.max_score ? (
                    <p className="mt-1 text-xs text-destructive">
                      {form.formState.errors.max_score.message}
                    </p>
                  ) : null}
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="sr-strong">Strong threshold (≥)</Label>
              <Input
                id="sr-strong"
                type="number"
                min={0}
                step="0.5"
                {...form.register("strong_threshold")}
                className="mt-1"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={savingRule}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingRule}>
                {savingRule ? "Saving…" : "Save new version"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
