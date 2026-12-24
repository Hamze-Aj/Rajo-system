import type { z } from "zod";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateInstitutionSettings } from "@/lib/adminApi";
import { fetchInstitutionSettings } from "@/lib/api";
import { toFriendlyError } from "@/lib/errors";
import {
  ISO_WEEKDAYS,
  settingsFormSchema,
  type SettingsFormValues,
} from "@/features/admin/adminSchemas";
import type { InstitutionSettings } from "@/types/database.types";

const COMMON_TIMEZONES = [
  "Africa/Mogadishu",
  "Africa/Addis_Ababa",
  "Africa/Nairobi",
  "Asia/Riyadh",
  "Europe/London",
  "UTC",
];

export function AdminSettingsPage() {
  const [settings, setSettings] = React.useState<InstitutionSettings | null>(
    null,
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const form = useForm<SettingsFormValues, unknown, z.output<typeof settingsFormSchema>>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: {
      timezone: "Africa/Mogadishu",
      week_start_day: 6,
      teaching_days: [6, 7, 1, 2, 3, 4],
      teacher_edit_window_days: 1,
      attendance_present_points: 10,
      attendance_absent_points: 0,
      attendance_late_deduction: 3,
      ranking_tie_method: "dense_rank",
      absent_in_rankings: true,
    },
  });

  const loadSettings = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchInstitutionSettings();
      if (!data) throw new Error("Institution settings row not found.");
      setSettings(data);
      form.reset({
        timezone: data.timezone,
        week_start_day: data.week_start_day,
        teaching_days: data.teaching_days,
        teacher_edit_window_days: data.teacher_edit_window_days,
        attendance_present_points: data.attendance_present_points,
        attendance_absent_points: data.attendance_absent_points,
        attendance_late_deduction: data.attendance_late_deduction ?? 3,
        ranking_tie_method:
          data.ranking_tie_method === "rank" ? "rank" : "dense_rank",
        absent_in_rankings: data.absent_in_rankings,
      });
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [form]);

  React.useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const watchedDays = form.watch("teaching_days") ?? [];

  function toggleTeachingDay(day: number) {
    const set = new Set(watchedDays);
    if (set.has(day)) set.delete(day);
    else set.add(day);
    form.setValue("teaching_days", Array.from(set), { shouldValidate: true });
  }

  const onSubmit = form.handleSubmit(async (raw) => {
    const parsed = settingsFormSchema.parse(raw);
    setSaving(true);
    try {
      const updated = await updateInstitutionSettings({
        timezone: parsed.timezone,
        week_start_day: parsed.week_start_day,
        teaching_days: parsed.teaching_days,
        teacher_edit_window_days: parsed.teacher_edit_window_days,
        attendance_present_points: parsed.attendance_present_points,
        attendance_absent_points: parsed.attendance_absent_points,
        attendance_late_deduction: parsed.attendance_late_deduction,
        ranking_tie_method: parsed.ranking_tie_method,
        absent_in_rankings: parsed.absent_in_rankings,
      });
      setSettings(updated);
      toast.success("Institution settings saved");
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setSaving(false);
    }
  });

  if (loading) return <LoadingState label="Loading institution settings…" />;
  if (error || !settings) {
    return (
      <ErrorState
        message={error ?? "Settings not found."}
        onRetry={() => void loadSettings()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institution Settings"
        description="Configure calendar rules, timezone, teacher edit window, and ranking behavior."
        badge={<Badge variant="primary">Database-enforced</Badge>}
      />

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-6">
        <Card className="p-5">
          <h2 className="font-display text-base font-semibold text-foreground">
            Calendar &amp; Teaching Schedule
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="set-tz">Institution timezone</Label>
              <select
                id="set-tz"
                {...form.register("timezone")}
                className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="set-week-start">Week starts on</Label>
              <select
                id="set-week-start"
                {...form.register("week_start_day")}
                className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
              >
                {ISO_WEEKDAYS.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <Label>Teaching days</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ISO_WEEKDAYS.map((day) => {
                  const active = watchedDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleTeachingDay(day.value)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                        active
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-surface text-foreground hover:bg-surface-muted"
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
              {form.formState.errors.teaching_days ? (
                <p className="mt-1 text-xs text-destructive">
                  {form.formState.errors.teaching_days.message}
                </p>
              ) : null}
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-display text-base font-semibold text-foreground">
            Teacher Permissions &amp; Ranking Rules
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="set-edit-win">
                Teacher edit window (days back from today)
              </Label>
              <Input
                id="set-edit-win"
                type="number"
                min={0}
                max={30}
                {...form.register("teacher_edit_window_days")}
                className="mt-1"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                0 = today only; 1 = today and yesterday.
              </p>
            </div>

            <div>
              <Label htmlFor="set-tie">Ranking tie handling</Label>
              <select
                id="set-tie"
                {...form.register("ranking_tie_method")}
                className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
              >
                <option value="dense_rank">
                  Shared rank, no gaps (1, 2, 2, 3)
                </option>
                <option value="rank">
                  Competition rank (1, 2, 2, 4)
                </option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-2.5 text-sm text-foreground">
                <input
                  type="checkbox"
                  {...form.register("absent_in_rankings")}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                Include absent students in period rankings (with 0 points on
                absent days)
              </label>
            </div>
          </div>
        </Card>

        {/* Retention Policy Display (Read-only; auto-delete OFF) */}
        <Card className="border-primary/20 bg-primary-soft/40 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <h2 className="font-display text-base font-semibold text-foreground">
                  Data Retention Policy
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Current retention setting:{" "}
                  <strong className="text-foreground">
                    {settings.retention_months
                      ? `${settings.retention_months} months`
                      : "Keep indefinitely"}
                  </strong>
                  . Automatic deletion is explicitly{" "}
                  <strong className="text-foreground">OFF</strong> pending
                  institutional approval — no historical records are ever
                  deleted automatically.
                </p>
              </div>
            </div>
            <Badge variant="strong">Auto-delete: OFF</Badge>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
