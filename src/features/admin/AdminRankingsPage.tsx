import * as React from "react";
import { Trophy } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fetchActiveLevels, fetchRankings } from "@/lib/api";
import { toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import { formatRankingSubac, formatScore } from "@/features/teacher/teacherLogic";
import type { Level, RankingRow } from "@/types/database.types";

type Period = "daily" | "weekly" | "monthly";

export function AdminRankingsPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [period, setPeriod] = React.useState<Period>("weekly");
  const [scope, setScope] = React.useState<"overall" | "level">("overall");
  const [levelId, setLevelId] = React.useState<string>("");
  const [anchorDate, setAnchorDate] = React.useState<string>(todayIso);

  const [levels, setLevels] = React.useState<Level[]>([]);
  const [rows, setRows] = React.useState<RankingRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetchActiveLevels()
      .then((lvls) => {
        setLevels(lvls);
        if (lvls[0] && !levelId) setLevelId(lvls[0].id);
      })
      .catch(() => {});
  }, [levelId]);

  const loadRankings = React.useCallback(async () => {
    if (scope === "level" && !levelId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRankings({
        period,
        anchorDate,
        scope,
        levelId: scope === "level" ? levelId : undefined,
      });
      setRows(data);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [period, anchorDate, scope, levelId]);

  React.useEffect(() => {
    void loadRankings();
  }, [loadRankings]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institutional Rankings"
        description="Daily, weekly, and monthly rankings overall or within each memorization level. Tied students share a rank."
        badge={<Badge variant="accent">{period}</Badge>}
      />

      {/* Controls */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1">
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                  period === p
                    ? "bg-primary text-white"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1">
            <button
              type="button"
              onClick={() => setScope("overall")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                scope === "overall"
                  ? "bg-primary text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Overall
            </button>
            <button
              type="button"
              onClick={() => setScope("level")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                scope === "level"
                  ? "bg-primary text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              By level
            </button>
          </div>

          {scope === "level" ? (
            <select
              aria-label="Select level"
              value={levelId}
              onChange={(e) => setLevelId(e.target.value)}
              className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground"
            >
              {levels.map((lv) => (
                <option key={lv.id} value={lv.id}>
                  {lv.name}
                </option>
              ))}
            </select>
          ) : null}

          <div className="ml-auto flex items-center gap-2">
            <label
              htmlFor="rank-anchor-date"
              className="text-xs font-medium text-muted-foreground"
            >
              Anchor date
            </label>
            <Input
              id="rank-anchor-date"
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
              className="h-9 w-40 text-xs"
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Computing rankings…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadRankings()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No ranking data for this period"
          description="Try choosing another date or period with recorded attendance and assessments."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Rank</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Level</th>
                  <th className="px-4 py-3 font-medium">Present</th>
                  <th className="px-4 py-3 font-medium">Attendance Pts</th>
                  <th className="px-4 py-3 font-medium">Cashir</th>
                  <th className="px-4 py-3 font-medium">Dambeed</th>
                  <th className="px-4 py-3 font-medium">Subac</th>
                  <th className="px-4 py-3 text-right font-medium">Total Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.student_id} className="hover:bg-surface-muted/30">
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${
                          r.rank_position === 1
                            ? "bg-accent-soft text-foreground"
                            : r.rank_position <= 3
                              ? "bg-primary-soft text-primary"
                              : "bg-surface-muted text-muted-foreground"
                        }`}
                      >
                        {r.rank_position === 1 ? (
                          <Trophy className="h-3.5 w-3.5 text-accent" />
                        ) : (
                          `#${r.rank_position}`
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {r.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {r.student_code}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {r.level_name}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {r.days_present}d
                    </td>
                    <td className="px-4 py-3">{formatScore(r.attendance_points)}</td>
                    <td className="px-4 py-3">{formatScore(r.cashir_points)}</td>
                    <td className="px-4 py-3">
                      {formatScore(r.cashir_dambeed_points)}
                    </td>
                    <td className="px-4 py-3">
                      {formatRankingSubac(r, period).replace(/^Subac /, "")}
                    </td>
                    <td className="px-4 py-3 text-right font-display font-bold text-primary">
                      {formatScore(r.total_points)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
