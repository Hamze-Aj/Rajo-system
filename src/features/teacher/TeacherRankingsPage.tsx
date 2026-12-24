import * as React from "react";
import { Medal, Trophy } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { fetchActiveLevels, fetchRankings } from "@/lib/api";
import { cn } from "@/lib/cn";
import { toFriendlyError } from "@/lib/errors";
import {
  annotateRankingTies,
  formatScore,
} from "@/features/teacher/teacherLogic";
import type { Level, RankingRow } from "@/types/database.types";

type Period = "daily" | "weekly" | "monthly";
type Scope = "overall" | "level";

export function TeacherRankingsPage() {
  const [period, setPeriod] = React.useState<Period>("daily");
  const [scope, setScope] = React.useState<Scope>("overall");
  const [levels, setLevels] = React.useState<Level[]>([]);
  const [selectedLevelId, setSelectedLevelId] = React.useState<string>("");

  const [rows, setRows] = React.useState<RankingRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void fetchActiveLevels()
      .then((list) => {
        setLevels(list);
        if (list.length > 0) {
          setSelectedLevelId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {
        // Handled when loading rankings
      });
  }, []);

  const loadRankings = React.useCallback(async () => {
    if (scope === "level" && !selectedLevelId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRankings({
        period,
        scope,
        levelId: scope === "level" ? selectedLevelId : undefined,
      });
      setRows(data);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [period, scope, selectedLevelId]);

  React.useEffect(() => {
    void loadRankings();
  }, [loadRankings]);

  const ranked = React.useMemo(() => annotateRankingTies(rows), [rows]);
  const periodRange =
    rows.length > 0
      ? rows[0].period_start === rows[0].period_end
        ? rows[0].period_start
        : `${rows[0].period_start} to ${rows[0].period_end}`
      : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rankings"
        description={
          periodRange
            ? `${period[0].toUpperCase() + period.slice(1)} standings · ${periodRange}`
            : "Daily, weekly, and monthly student standings"
        }
      />

      {/* Period tabs */}
      <div
        className="grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-muted p-1"
        role="tablist"
        aria-label="Ranking period"
      >
        {(["daily", "weekly", "monthly"] as const).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={period === p}
            onClick={() => setPeriod(p)}
            className={cn(
              "min-h-10 rounded-xl text-xs font-semibold capitalize transition-all",
              period === p
                ? "bg-surface text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Scope toggle */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setScope("overall")}
          className={cn(
            "min-h-10 flex-1 rounded-xl text-xs font-semibold transition-colors",
            scope === "overall"
              ? "bg-primary text-white"
              : "border border-border bg-surface text-foreground hover:bg-surface-muted",
          )}
        >
          Overall Madrasah
        </button>
        <button
          type="button"
          onClick={() => setScope("level")}
          className={cn(
            "min-h-10 flex-1 rounded-xl text-xs font-semibold transition-colors",
            scope === "level"
              ? "bg-primary text-white"
              : "border border-border bg-surface text-foreground hover:bg-surface-muted",
          )}
        >
          By Level
        </button>
      </div>

      {/* Level picker when scope === "level" */}
      {scope === "level" && levels.length > 0 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {levels.map((lv) => (
            <button
              key={lv.id}
              type="button"
              onClick={() => setSelectedLevelId(lv.id)}
              className={cn(
                "min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors",
                selectedLevelId === lv.id
                  ? "bg-secondary text-white"
                  : "border border-border bg-surface text-foreground hover:bg-surface-muted",
              )}
            >
              {lv.name}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Calculating rankings…" variant="cards" />
      ) : error ? (
        <ErrorState
          title="Could not load rankings"
          message={error}
          onRetry={() => void loadRankings()}
        />
      ) : ranked.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No ranking data yet"
          description="Record attendance and lesson assessments to populate rankings for this period."
        />
      ) : (
        <div className="space-y-2.5" data-testid="rankings-list">
          {ranked.map((row) => {
            const isTop3 = row.rank_position <= 3;
            return (
              <Card
                key={row.student_id}
                className={cn(
                  row.rank_position === 1 && "border-accent/60 bg-accent-soft/25",
                )}
              >
                <CardContent className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl font-display text-sm font-bold",
                        row.rank_position === 1 &&
                          "bg-accent text-accent-foreground",
                        row.rank_position === 2 &&
                          "bg-secondary/15 text-secondary",
                        row.rank_position === 3 &&
                          "bg-primary-soft text-primary",
                        !isTop3 && "bg-surface-muted text-muted-foreground",
                      )}
                    >
                      {row.rank_position === 1 ? (
                        <Medal className="h-4 w-4" />
                      ) : null}
                      <span>#{row.rank_position}</span>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {row.full_name}
                        </p>
                        {row.isTied ? (
                          <Badge
                            variant="accent"
                            className="px-1.5 py-0 text-[10px]"
                          >
                            Tied
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {row.level_name} · {row.student_code}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Att {formatScore(row.attendance_points)} · Cashir{" "}
                        {formatScore(row.cashir_points)} · Dambeed{" "}
                        {formatScore(row.cashir_dambeed_points)}
                        {row.subac_points > 0
                          ? ` · Subac ${formatScore(row.subac_points)}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-display text-lg font-bold text-primary">
                      {formatScore(row.total_points)}
                    </p>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      pts
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
