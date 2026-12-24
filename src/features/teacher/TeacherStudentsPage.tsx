import * as React from "react";
import { BookOpen, ChevronRight, Search, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fetchActiveLevels, fetchActiveStudents } from "@/lib/api";
import { cn } from "@/lib/cn";
import { toFriendlyError } from "@/lib/errors";
import type { Level, Student } from "@/types/database.types";

export function TeacherStudentsPage() {
  const [students, setStudents] = React.useState<Student[]>([]);
  const [levels, setLevels] = React.useState<Level[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const [selectedLevelId, setSelectedLevelId] = React.useState<string>("all");

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [studentRows, levelRows] = await Promise.all([
        fetchActiveStudents(),
        fetchActiveLevels(),
      ]);
      setStudents(studentRows);
      setLevels(levelRows);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const levelMap = React.useMemo(
    () => new Map(levels.map((lv) => [lv.id, lv])),
    [levels],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedLevelId !== "all" && s.current_level_id !== selectedLevelId) {
        return false;
      }
      if (q) {
        return (
          s.full_name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q) ||
          (s.guardian_name ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, selectedLevelId, query]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Students"
        description={`${students.length} active students across ${levels.length} levels`}
      />

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by student name, ID, or guardian…"
          className="pl-10"
          aria-label="Search students"
        />
      </div>

      {/* Level filter chips */}
      {!loading && !error && levels.length > 0 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedLevelId("all")}
            className={cn(
              "min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors",
              selectedLevelId === "all"
                ? "bg-primary text-white"
                : "border border-border bg-surface text-foreground hover:bg-surface-muted",
            )}
          >
            All ({students.length})
          </button>
          {levels.map((lv) => {
            const count = students.filter(
              (s) => s.current_level_id === lv.id,
            ).length;
            return (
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
                {lv.name} ({count})
              </button>
            );
          })}
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Loading students…" variant="cards" />
      ) : error ? (
        <ErrorState
          title="Could not load students"
          message={error}
          onRetry={() => void loadData()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No students found"
          description={
            students.length === 0
              ? "No active students are registered yet."
              : "No students match your current search or level filter."
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((student) => {
            const lv = levelMap.get(student.current_level_id);
            return (
              <Link
                key={student.id}
                to={`/teacher/students/${student.id}`}
                className="block"
              >
                <Card className="transition-colors hover:border-primary/40">
                  <CardContent className="flex items-center justify-between gap-3 p-3.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {student.full_name}
                        </p>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {student.student_code}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {lv ? <Badge variant="primary">{lv.name}</Badge> : null}
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="h-3.5 w-3.5" />
                          {student.chapters_completed} / 30 Juz
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
