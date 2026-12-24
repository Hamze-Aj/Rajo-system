import * as React from "react";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  fetchTeacherActivityByStaff,
  fetchTeacherActivityWeek,
} from "@/lib/adminApi";
import { toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import {
  formatCompletionStat,
  shiftIsoDate,
} from "@/features/admin/adminSchemas";
import type {
  StaffActivityRow,
  TeacherActivityRow,
} from "@/types/database.types";

export function AdminTeacherActivityPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [anchorDate, setAnchorDate] = React.useState(todayIso);
  const [weekRows, setWeekRows] = React.useState<TeacherActivityRow[]>([]);
  const [staffRows, setStaffRows] = React.useState<StaffActivityRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wk, stf] = await Promise.all([
        fetchTeacherActivityWeek(anchorDate),
        fetchTeacherActivityByStaff(anchorDate),
      ]);
      setWeekRows(wk);
      setStaffRows(stf);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [anchorDate]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalPresent = weekRows.reduce(
    (a, r) => a + r.present_students + (r.late_students ?? 0),
    0,
  );
  const totalLate = weekRows.reduce((a, r) => a + (r.late_students ?? 0), 0);
  const totalAssessed = weekRows.reduce(
    (a, r) => a + r.present_students_assessed,
    0,
  );
  const totalMissing = weekRows.reduce(
    (a, r) => a + r.missing_required_assessments,
    0,
  );

  const weekRangeLabel =
    weekRows.length > 0
      ? `${weekRows[0].activity_date} → ${weekRows[weekRows.length - 1].activity_date}`
      : anchorDate;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teacher Activity"
        description="Track daily lesson recording completeness and per-teacher activity across the week."
        badge={<Badge variant="primary">{weekRangeLabel}</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAnchorDate((d) => shiftIsoDate(d, -7))}
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              Prev week
            </Button>
            <Input
              aria-label="Select week date"
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
              className="h-9 w-36 text-xs"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAnchorDate((d) => shiftIsoDate(d, 7))}
            >
              Next week
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        }
      />

      {/* Explicit separation of unrecorded vs poor performance */}
      <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary-soft/50 px-4 py-3 text-xs text-primary">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong>Unrecorded lessons are tracked separately from student performance.</strong>{" "}
          Missing counts below show required lessons not yet entered for present
          students — never weak scores. Days or lessons with zero required
          assessments display <strong>N/A</strong> rather than 0%.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading teacher activity…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Attended Student-Days"
              value={totalPresent}
              helper={`${totalLate} late · ${totalAssessed} assessed (at least 1 lesson)`}
              tone="primary"
            />
            <StatCard
              label="Unrecorded Required Lessons"
              value={totalMissing}
              helper="Required assessments still missing this week"
              tone={totalMissing > 0 ? "accent" : "strong"}
            />
            <StatCard
              label="Active Staff Contributors"
              value={
                staffRows.filter(
                  (s) => s.total_assessments > 0 || s.attendance_records_count > 0,
                ).length
              }
              helper={`Out of ${staffRows.length} staff profiles`}
              tone="secondary"
            />
          </div>

          {/* Weekly Day × Lesson Matrix */}
          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-display text-base font-semibold text-foreground">
                Weekly Recording Completeness (Day × Lesson)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Day</th>
                    <th className="px-4 py-3 font-medium">Present / Late / Absent</th>
                    <th className="px-4 py-3 font-medium">Assessed</th>
                    <th className="px-4 py-3 font-medium">Cashir</th>
                    <th className="px-4 py-3 font-medium">Cashir Dambeed</th>
                    <th className="px-4 py-3 font-medium">Subac</th>
                    <th className="px-4 py-3 font-medium">Unrecorded Req.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {weekRows.map((row) => {
                    const c = formatCompletionStat(
                      row.cashir_completed,
                      row.cashir_required,
                      row.cashir_pct,
                    );
                    const cd = formatCompletionStat(
                      row.cashir_dambeed_completed,
                      row.cashir_dambeed_required,
                      row.cashir_dambeed_pct,
                    );
                    const sb = formatCompletionStat(
                      row.subac_completed,
                      row.subac_required,
                      row.subac_pct,
                    );
                    return (
                      <tr
                        key={row.activity_date}
                        className="hover:bg-surface-muted/30"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">
                            {row.day_name}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {row.activity_date}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {row.present_students} / {row.late_students ?? 0} / {row.absent_students}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {row.present_students + (row.late_students ?? 0) > 0
                            ? `${row.present_students_assessed} / ${row.present_students + (row.late_students ?? 0)}`
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={c.isNA ? "muted" : "default"}>
                            {c.label}
                          </Badge>
                          {!c.isNA ? (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              ({c.detail})
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={cd.isNA ? "muted" : "default"}>
                            {cd.label}
                          </Badge>
                          {!cd.isNA ? (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              ({cd.detail})
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={sb.isNA ? "muted" : "default"}>
                            {sb.label}
                          </Badge>
                          {!sb.isNA ? (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              ({sb.detail})
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          {row.missing_required_assessments > 0 ? (
                            <Badge variant="accent">
                              {row.missing_required_assessments} missing
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              0
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Per-Teacher Breakdown (by recorded_by) */}
          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-display text-base font-semibold text-foreground">
                Per-Staff Recording Breakdown (This Week)
              </h2>
              <p className="text-xs text-muted-foreground">
                Attributed by who recorded each attendance and assessment entry.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Staff Member</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Attendance Days</th>
                    <th className="px-4 py-3 font-medium">Cashir</th>
                    <th className="px-4 py-3 font-medium">Dambeed</th>
                    <th className="px-4 py-3 font-medium">Subac</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Total Assessments
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {staffRows.map((st) => (
                    <tr
                      key={st.profile_id}
                      className="hover:bg-surface-muted/30"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {st.full_name}
                        </p>
                        {!st.is_active ? (
                          <Badge variant="muted">Inactive</Badge>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 capitalize text-muted-foreground">
                        {st.role}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {st.attendance_days_recorded}d (
                        {st.attendance_records_count} rows)
                      </td>
                      <td className="px-4 py-3">{st.cashir_count}</td>
                      <td className="px-4 py-3">{st.cashir_dambeed_count}</td>
                      <td className="px-4 py-3">{st.subac_count}</td>
                      <td className="px-4 py-3 text-right font-semibold text-primary">
                        {st.total_assessments}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
