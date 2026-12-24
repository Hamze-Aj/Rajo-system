import * as React from "react";
import {
  Award,
  BookOpenCheck,
  CalendarCheck2,
  RefreshCw,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { LoadingState } from "@/components/common/LoadingState";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  fetchAdminOverview,
  fetchAttendanceTrend,
  fetchLevelPerformance,
  fetchMostImproved,
  type AdminOverviewData,
} from "@/lib/adminApi";
import { formatInstitutionDate, toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import {
  formatCompletionStat,
  shiftIsoDate,
} from "@/features/admin/adminSchemas";
import {
  buildTrendChartData,
  countRecordedTrendDays,
} from "@/features/admin/trendChart";
import { formatScore, LESSON_LABELS } from "@/features/teacher/teacherLogic";
import type {
  AttendanceTrendRow,
  LevelPerformanceRow,
  MostImprovedRow,
} from "@/types/database.types";

export function AdminOverviewPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [overview, setOverview] = React.useState<AdminOverviewData | null>(null);
  const [trend, setTrend] = React.useState<AttendanceTrendRow[]>([]);
  const [levelPerf, setLevelPerf] = React.useState<LevelPerformanceRow[]>([]);
  const [mostImproved, setMostImproved] = React.useState<MostImprovedRow[]>([]);

  const loadData = React.useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const from30 = shiftIsoDate(todayIso, -29);
        const [ov, tr, lp, mi] = await Promise.all([
          fetchAdminOverview(todayIso),
          fetchAttendanceTrend(30, todayIso),
          fetchLevelPerformance(from30, todayIso),
          fetchMostImproved(todayIso, 5),
        ]);
        setOverview(ov);
        setTrend(tr);
        setLevelPerf(lp);
        setMostImproved(mi);
      } catch (err) {
        setError(toFriendlyError(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [todayIso],
  );

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading) return <LoadingState label="Loading institutional overview…" />;
  if (error || !overview) {
    return (
      <ErrorState
        message={error ?? "Unable to load overview."}
        onRetry={() => void loadData()}
      />
    );
  }

  const trendChartData = buildTrendChartData(trend);

  const recordedDaysCount = countRecordedTrendDays(trendChartData);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institutional Overview"
        description={formatInstitutionDate(new Date())}
        badge={<Badge variant="primary">Live metrics</Badge>}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        }
      />

      {/* Primary KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active Students"
          value={overview.students.active}
          helper={`${overview.students.total} total · ${overview.students.inactive} inactive · ${overview.students.graduated} graduated · ${overview.students.suspended} suspended`}
          icon={<Users className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Attendance Today"
          value={
            overview.attendance_today.rate_pct !== null
              ? `${overview.attendance_today.rate_pct}%`
              : "N/A"
          }
          helper={
            overview.attendance_today.total_recorded > 0
              ? `${overview.attendance_today.present} present · ${overview.attendance_today.late ?? 0} late · ${overview.attendance_today.absent} absent`
              : "No attendance recorded yet today"
          }
          icon={<CalendarCheck2 className="h-5 w-5" />}
          tone="secondary"
        />
        <StatCard
          label="Points Today"
          value={formatScore(overview.points.daily)}
          helper={`Weekly: ${formatScore(overview.points.weekly)} · Monthly: ${formatScore(overview.points.monthly)}`}
          icon={<Award className="h-5 w-5" />}
          tone="accent"
        />
        <StatCard
          label="Lessons Completed Today"
          value={(() => {
            const req = overview.completion_today.reduce(
              (acc, r) => acc + r.required_count,
              0,
            );
            const done = overview.completion_today.reduce(
              (acc, r) => acc + r.completed_count,
              0,
            );
            return req > 0 ? `${Math.round((done / req) * 100)}%` : "N/A";
          })()}
          helper={(() => {
            const req = overview.completion_today.reduce(
              (acc, r) => acc + r.required_count,
              0,
            );
            const done = overview.completion_today.reduce(
              (acc, r) => acc + r.completed_count,
              0,
            );
            return req > 0
              ? `${done} of ${req} required assessments`
              : "No required lessons recorded today";
          })()}
          icon={<BookOpenCheck className="h-5 w-5" />}
          tone="strong"
        />
      </div>

      {/* Attendance Trend + Today's Lesson Completion */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                30-Day Attendance Trend
              </h2>
              <p className="text-xs text-muted-foreground">
                Daily attendance rate (%) across {recordedDaysCount} recorded{" "}
                {recordedDaysCount === 1 ? "day" : "days"} in the past 30 days
              </p>
            </div>
            <Badge variant="default">Last 30 days</Badge>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trendChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="attFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14532d" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#14532d" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6e0d3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: "#53616d" }}
                  interval={4}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#53616d" }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  formatter={(value: number, _name, item) => {
                    const p = item.payload as {
                      present: number;
                      late?: number;
                      absent: number;
                      recorded: number;
                      isTeachingDay: boolean;
                    };
                    if (!p.recorded)
                      return [
                        p.isTeachingDay ? "No records" : "No records (non-teaching day)",
                        "Attendance",
                      ];
                    if (!p.isTeachingDay)
                      return ["Non-teaching day", "Attendance"];
                    return [
                      `${value}% (${p.present} present, ${p.late ?? 0} late, ${p.absent} absent)`,
                      "Attendance",
                    ];
                  }}
                  labelFormatter={(label) => `Date: ${label}`}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#14532d"
                  strokeWidth={2}
                  fill="url(#attFill)"
                  connectNulls={false}
                  dot={{ r: 3, fill: "#14532d", strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-display text-base font-semibold text-foreground">
            Today&apos;s Lesson Completion
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Completed vs required among present and late students
          </p>

          <div className="mt-4 space-y-4">
            {overview.completion_today.map((row) => {
              const stat = formatCompletionStat(
                row.completed_count,
                row.required_count,
                row.completion_pct,
              );
              const pctNum = stat.isNA ? 0 : Math.min(100, row.completion_pct ?? 0);
              return (
                <div key={row.lesson_type} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-foreground">
                      {LESSON_LABELS[row.lesson_type].full}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {stat.detail}
                      </span>
                      <Badge variant={stat.isNA ? "muted" : "primary"}>
                        {stat.label}
                      </Badge>
                    </div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className={`h-full rounded-full ${
                        stat.isNA ? "bg-na" : "bg-primary"
                      }`}
                      style={{ width: `${pctNum}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Performance by Level */}
      <Card className="overflow-hidden">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-display text-base font-semibold text-foreground">
            Performance by Memorization Level (Last 30 Days)
          </h2>
          <p className="text-xs text-muted-foreground">
            Historical records remain attributed to each student&apos;s level at the time of assessment.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Level</th>
                <th className="px-4 py-3 font-medium">Active</th>
                <th className="px-4 py-3 font-medium">Attendance</th>
                <th className="px-4 py-3 font-medium">Total Pts</th>
                <th className="px-4 py-3 font-medium">Avg / Day</th>
                <th className="px-4 py-3 font-medium">Cashir</th>
                <th className="px-4 py-3 font-medium">Dambeed</th>
                <th className="px-4 py-3 font-medium">Subac</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {levelPerf.map((lv) => {
                const c = formatCompletionStat(
                  lv.cashir_completed,
                  lv.cashir_required,
                  lv.cashir_pct,
                );
                const cd = formatCompletionStat(
                  lv.cashir_dambeed_completed,
                  lv.cashir_dambeed_required,
                  lv.cashir_dambeed_pct,
                );
                const sb = formatCompletionStat(
                  lv.subac_completed,
                  lv.subac_required,
                  lv.subac_pct,
                );
                return (
                  <tr key={lv.level_id} className="hover:bg-surface-muted/30">
                    <td className="px-4 py-3 font-medium text-foreground">
                      {lv.level_name}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {lv.active_students}
                    </td>
                    <td className="px-4 py-3">
                      {lv.attendance_rate_pct !== null
                        ? `${lv.attendance_rate_pct}%`
                        : "N/A"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-foreground">
                      {formatScore(lv.total_points)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {lv.avg_daily_points !== null
                        ? formatScore(lv.avg_daily_points)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={c.isNA ? "muted" : "default"}>
                        {c.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={cd.isNA ? "muted" : "default"}>
                        {cd.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={sb.isNA ? "muted" : "default"}>
                        {sb.label}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Top Students + Most Improved */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-accent" />
              <h2 className="font-display text-base font-semibold text-foreground">
                Top Students (This Week)
              </h2>
            </div>
            <Badge variant="accent">Weekly</Badge>
          </div>
          {overview.top_students_week.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No points recorded yet this week.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {overview.top_students_week.map((st) => (
                <div
                  key={st.student_id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-soft text-xs font-bold text-primary">
                      #{st.rank_position}
                    </span>
                    <div>
                      <p className="font-medium text-foreground">
                        {st.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {st.student_code} · {st.level_name}
                      </p>
                    </div>
                  </div>
                  <span className="font-display font-semibold text-primary">
                    {formatScore(st.total_points)} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-strong" />
              <h2 className="font-display text-base font-semibold text-foreground">
                Most Improved (Week-over-Week)
              </h2>
            </div>
            <Badge variant="default">Avg daily pts</Badge>
          </div>
          {mostImproved.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-6 text-center">
              <p className="text-sm font-medium text-foreground">
                Not enough historical data yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Week-over-week improvement appears once students have recorded
                attendance and assessments across two consecutive weeks.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {mostImproved.map((st) => (
                <div
                  key={st.student_id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">{st.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {st.student_code} · {st.level_name} ·{" "}
                      {formatScore(st.previous_avg)} → {formatScore(st.current_avg)} pts/day
                    </p>
                  </div>
                  <Badge variant="strong">
                    +{formatScore(st.delta_points)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
