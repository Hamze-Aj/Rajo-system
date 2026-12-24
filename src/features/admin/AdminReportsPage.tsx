import * as React from "react";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  fetchAllLevels,
  fetchDailyReport,
  fetchLevelPerformance,
  fetchStudentSummaryReport,
} from "@/lib/adminApi";
import { fetchInstitutionSettings } from "@/lib/api";
import { toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import {
  formatCompletionStat,
  shiftIsoDate,
} from "@/features/admin/adminSchemas";
import { formatScore } from "@/features/teacher/teacherLogic";
import type {
  DailyReportRow,
  InstitutionSettings,
  Level,
  LevelPerformanceRow,
  StudentSummaryRow,
} from "@/types/database.types";

type ReportTab = "daily" | "student" | "level";
const PAGE_SIZE = 15;

export function AdminReportsPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [tab, setTab] = React.useState<ReportTab>("daily");
  const [fromDate, setFromDate] = React.useState(() =>
    shiftIsoDate(todayIso, -29),
  );
  const [toDate, setToDate] = React.useState(todayIso);
  const [levelId, setLevelId] = React.useState<string>("all");
  const [page, setPage] = React.useState(1);

  const [levels, setLevels] = React.useState<Level[]>([]);
  const [settings, setSettings] = React.useState<InstitutionSettings | null>(
    null,
  );
  const [dailyRows, setDailyRows] = React.useState<DailyReportRow[]>([]);
  const [dailyTotal, setDailyTotal] = React.useState(0);
  const [studentRows, setStudentRows] = React.useState<StudentSummaryRow[]>([]);
  const [studentTotal, setStudentTotal] = React.useState(0);
  const [levelRows, setLevelRows] = React.useState<LevelPerformanceRow[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    Promise.all([fetchAllLevels(), fetchInstitutionSettings()])
      .then(([lvls, inst]) => {
        setLevels(lvls);
        setSettings(inst);
      })
      .catch(() => {});
  }, []);

  const loadReport = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "daily") {
        const res = await fetchDailyReport({
          from: fromDate,
          to: toDate,
          levelId,
          page,
          pageSize: PAGE_SIZE,
        });
        setDailyRows(res.rows);
        setDailyTotal(res.total);
      } else if (tab === "student") {
        const res = await fetchStudentSummaryReport({
          from: fromDate,
          to: toDate,
          levelId,
          page,
          pageSize: PAGE_SIZE,
        });
        setStudentRows(res.rows);
        setStudentTotal(res.total);
      } else {
        const res = await fetchLevelPerformance(fromDate, toDate);
        setLevelRows(res);
      }
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [tab, fromDate, toDate, levelId, page]);

  React.useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const totalCount = tab === "daily" ? dailyTotal : studentTotal;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Historical Records"
        description="Filter attendance and assessment records by date range and level, or view per-student and per-level summaries."
        badge={<Badge variant="primary">{fromDate} → {toDate}</Badge>}
      />

      {/* Retention Policy Display (Auto-delete strictly OFF) */}
      <Card className="flex flex-wrap items-center justify-between gap-3 border-primary/20 bg-primary-soft/40 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="text-xs">
            <p className="font-semibold text-foreground">
              Data Retention Policy:{" "}
              {settings?.retention_months
                ? `${settings.retention_months} months`
                : "Indefinite (keep all records)"}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              Automatic deletion is <strong>OFF</strong> pending institutional
              policy approval. Historical records are never pruned automatically.
            </p>
          </div>
        </div>
        <Badge variant="strong">Auto-delete: OFF</Badge>
      </Card>

      {/* Filters & Tabs */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1">
            {(
              [
                { id: "daily", label: "Daily Records" },
                { id: "student", label: "Per-Student" },
                { id: "level", label: "Per-Level" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  tab === t.id
                    ? "bg-primary text-white"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <Input
              aria-label="From date"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-36 text-xs"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              aria-label="To date"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-36 text-xs"
            />
            {tab !== "level" ? (
              <select
                aria-label="Filter report by level"
                value={levelId}
                onChange={(e) => {
                  setLevelId(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground"
              >
                <option value="all">All levels</option>
                {levels.map((lv) => (
                  <option key={lv.id} value={lv.id}>
                    {lv.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading report…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadReport()} />
      ) : tab === "daily" ? (
        dailyRows.length === 0 ? (
          <EmptyState
            title="No daily records in this date range"
            description="Widen the date range or clear the level filter."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Level (at time)</th>
                    <th className="px-4 py-3 font-medium">Attendance</th>
                    <th className="px-4 py-3 font-medium">Cashir</th>
                    <th className="px-4 py-3 font-medium">Dambeed</th>
                    <th className="px-4 py-3 font-medium">Subac</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dailyRows.map((row) => (
                    <tr
                      key={`${row.record_date}-${row.student_id}`}
                      className="hover:bg-surface-muted/30"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {row.record_date}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {row.full_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {row.student_code}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {row.level_name}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            row.attendance_status === "present"
                              ? "strong"
                              : row.attendance_status === "late"
                                ? "accent"
                                : "muted"
                          }
                        >
                          {row.attendance_status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {formatScore(row.cashir_points)}
                      </td>
                      <td className="px-4 py-3">
                        {formatScore(row.cashir_dambeed_points)}
                      </td>
                      <td className="px-4 py-3">
                        {formatScore(row.subac_points)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-primary">
                        {formatScore(row.total_points)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page {page} of {totalPages} ({dailyTotal} records)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        )
      ) : tab === "student" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Level</th>
                  <th className="px-4 py-3 font-medium">Present / Late / Absent</th>
                  <th className="px-4 py-3 font-medium">Attendance %</th>
                  <th className="px-4 py-3 font-medium">Avg / Day</th>
                  <th className="px-4 py-3 text-right font-medium">
                    Total Points
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {studentRows.map((row) => (
                  <tr
                    key={row.student_id}
                    className="hover:bg-surface-muted/30"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {row.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.student_code} · {row.status}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {row.level_name}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {row.present_days} / {row.late_days ?? 0} / {row.absent_days}
                    </td>
                    <td className="px-4 py-3">
                      {row.attendance_rate_pct !== null
                        ? `${row.attendance_rate_pct}%`
                        : "N/A"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {row.avg_daily_points !== null
                        ? formatScore(row.avg_daily_points)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-primary">
                      {formatScore(row.total_points)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} ({studentTotal} students)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Level</th>
                  <th className="px-4 py-3 font-medium">Active</th>
                  <th className="px-4 py-3 font-medium">Attendance</th>
                  <th className="px-4 py-3 font-medium">Cashir</th>
                  <th className="px-4 py-3 font-medium">Dambeed</th>
                  <th className="px-4 py-3 font-medium">Subac</th>
                  <th className="px-4 py-3 text-right font-medium">
                    Total Points
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {levelRows.map((lv) => {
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
                      <td className="px-4 py-3 text-right font-semibold text-primary">
                        {formatScore(lv.total_points)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
