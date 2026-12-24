import type { z } from "zod";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info, Plus } from "lucide-react";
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
  createLessonRequirementVersion,
  fetchAllLevels,
  fetchLessonRequirements,
} from "@/lib/adminApi";
import { toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import {
  describeRequirementMode,
  ISO_WEEKDAYS,
  lessonRequirementFormSchema,
  resolveEffectiveRequirement,
  type LessonRequirementFormValues,
} from "@/features/admin/adminSchemas";
import { LESSON_LABELS, LESSON_ORDER } from "@/features/teacher/teacherLogic";
import type {
  LessonRequirement,
  LessonType,
  Level,
  RequirementMode,
} from "@/types/database.types";

export function AdminLessonConfigPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [levels, setLevels] = React.useState<Level[]>([]);
  const [requirements, setRequirements] = React.useState<LessonRequirement[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lvls, reqs] = await Promise.all([
        fetchAllLevels(),
        fetchLessonRequirements(),
      ]);
      setLevels(lvls);
      setRequirements(reqs);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeLevels = React.useMemo(
    () => levels.filter((l) => l.is_active),
    [levels],
  );
  const levelMap = React.useMemo(
    () => new Map(levels.map((l) => [l.id, l.name])),
    [levels],
  );

  const form = useForm<LessonRequirementFormValues, unknown, z.output<typeof lessonRequirementFormSchema>>({
    resolver: zodResolver(lessonRequirementFormSchema),
    defaultValues: {
      lesson_type: "subac",
      level_id: "all",
      mode: "daily",
      weekdays: [6, 7, 1, 2, 3, 4],
      weekly_target: 3,
      effective_from: todayIso,
    },
  });

  const watchedMode = form.watch("mode");
  const watchedWeekdays = form.watch("weekdays") ?? [];

  function openNewVersion(preset?: {
    lessonType?: LessonType;
    levelId?: string;
    current?: LessonRequirement | null;
  }) {
    form.reset({
      lesson_type: preset?.lessonType ?? "subac",
      level_id: preset?.levelId ?? "all",
      mode: (preset?.current?.mode ?? "daily") as RequirementMode,
      weekdays: preset?.current?.weekdays ?? [6, 7, 1, 2, 3, 4],
      weekly_target: preset?.current?.weekly_target ?? 3,
      effective_from: todayIso,
    });
    setOpen(true);
  }

  function toggleWeekday(day: number) {
    const set = new Set(watchedWeekdays);
    if (set.has(day)) set.delete(day);
    else set.add(day);
    form.setValue("weekdays", Array.from(set), { shouldValidate: true });
  }

  const onSubmit = form.handleSubmit(async (raw) => {
    const parsed = lessonRequirementFormSchema.parse(raw);
    setSaving(true);
    try {
      await createLessonRequirementVersion({
        lesson_type: parsed.lesson_type,
        level_id:
          !parsed.level_id || parsed.level_id === "all"
            ? null
            : parsed.level_id,
        mode: parsed.mode,
        weekdays: parsed.mode === "weekdays" ? parsed.weekdays : null,
        weekly_target:
          parsed.mode === "weekly_target" ? parsed.weekly_target : null,
        effective_from: parsed.effective_from,
      });
      toast.success(
        `Saved effective-dated requirement for ${LESSON_LABELS[parsed.lesson_type].full} from ${parsed.effective_from}`,
      );
      setOpen(false);
      await loadData();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setSaving(false);
    }
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lesson Requirements"
        description="Configure which memorization levels require Cashir, Cashir Dambeed, and Subac, and on what schedule."
        badge={<Badge variant="primary">Effective-dated</Badge>}
        actions={
          <Button onClick={() => openNewVersion()}>
            <Plus className="mr-2 h-4 w-4" />
            New requirement version
          </Button>
        }
      />

      <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary-soft/60 px-4 py-3 text-xs text-primary">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Requirement changes are versioned by <strong>effective date</strong>.
          Past completion rates and historical lesson states always use the rule
          that was active on that date.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading lesson requirements…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <>
          {/* Current Effective Matrix */}
          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-display text-base font-semibold text-foreground">
                Current Effective Schedule (as of {todayIso})
              </h2>
              <p className="text-xs text-muted-foreground">
                Click any cell to schedule a new effective-dated rule for that
                level and lesson.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Level</th>
                    {LESSON_ORDER.map((lt) => (
                      <th key={lt} className="px-4 py-3 font-medium">
                        {LESSON_LABELS[lt].full}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeLevels.map((lv) => (
                    <tr key={lv.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-3 font-medium text-foreground">
                        {lv.name}
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({lv.min_chapters}–{lv.max_chapters} Juz)
                        </span>
                      </td>
                      {LESSON_ORDER.map((lt) => {
                        const eff = resolveEffectiveRequirement(
                          requirements,
                          lt,
                          lv.id,
                          todayIso,
                        );
                        const isNotReq = !eff || eff.mode === "not_required";
                        return (
                          <td key={lt} className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                openNewVersion({
                                  lessonType: lt,
                                  levelId: lv.id,
                                  current: eff,
                                })
                              }
                              className="group flex flex-col items-start gap-1 rounded-xl border border-transparent px-2.5 py-1.5 text-left transition-colors hover:border-border hover:bg-surface"
                            >
                              <Badge variant={isNotReq ? "muted" : "strong"}>
                                {describeRequirementMode(eff)}
                              </Badge>
                              <span className="text-[11px] text-muted-foreground">
                                {eff?.level_id
                                  ? `Override · from ${eff.effective_from}`
                                  : eff
                                    ? `Default · from ${eff.effective_from}`
                                    : "Not configured"}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Full Version History */}
          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-display text-base font-semibold text-foreground">
                Version History
              </h2>
              <p className="text-xs text-muted-foreground">
                All configured lesson requirement versions in reverse
                chronological order.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Effective From</th>
                    <th className="px-4 py-3 font-medium">Lesson</th>
                    <th className="px-4 py-3 font-medium">Scope</th>
                    <th className="px-4 py-3 font-medium">Schedule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {requirements.map((req) => (
                    <tr key={req.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {req.effective_from}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        {LESSON_LABELS[req.lesson_type].full}
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {req.level_id
                          ? (levelMap.get(req.level_id) ?? "Level")
                          : "All levels (default)"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            req.mode === "not_required" ? "muted" : "default"
                          }
                        >
                          {describeRequirementMode(req)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* New Requirement Version Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Lesson Requirement Version</DialogTitle>
            <DialogDescription>
              Creates an effective-dated rule. Historical attendance and
              completion statistics before this date remain unchanged.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="req-lesson">Lesson type</Label>
                <select
                  id="req-lesson"
                  {...form.register("lesson_type")}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {LESSON_ORDER.map((lt) => (
                    <option key={lt} value={lt}>
                      {LESSON_LABELS[lt].full}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="req-level">Target level</Label>
                <select
                  id="req-level"
                  {...form.register("level_id")}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  <option value="all">All levels (default)</option>
                  {activeLevels.map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="req-mode">Requirement mode</Label>
                <select
                  id="req-mode"
                  {...form.register("mode")}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  <option value="daily">Daily (every teaching day)</option>
                  <option value="weekdays">Specific weekdays</option>
                  <option value="weekly_target">Weekly target</option>
                  <option value="not_required">Not required</option>
                </select>
              </div>

              <div>
                <Label htmlFor="req-effective">Effective from</Label>
                <Input
                  id="req-effective"
                  type="date"
                  {...form.register("effective_from")}
                  className="mt-1"
                />
              </div>
            </div>

            {watchedMode === "weekdays" ? (
              <div>
                <Label>Required weekdays</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ISO_WEEKDAYS.map((day) => {
                    const active = watchedWeekdays.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleWeekday(day.value)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                          active
                            ? "border-primary bg-primary text-white"
                            : "border-border bg-surface text-foreground hover:bg-surface-muted"
                        }`}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
                {form.formState.errors.weekdays ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.weekdays.message}
                  </p>
                ) : null}
              </div>
            ) : null}

            {watchedMode === "weekly_target" ? (
              <div>
                <Label htmlFor="req-target">Target days per week (1–7)</Label>
                <Input
                  id="req-target"
                  type="number"
                  min={1}
                  max={7}
                  {...form.register("weekly_target")}
                  className="mt-1"
                />
                {form.formState.errors.weekly_target ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.weekly_target.message}
                  </p>
                ) : null}
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save version"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
