import * as React from "react";
import { ArrowRight, ChevronLeft, ChevronRight, GraduationCap } from "lucide-react";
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
  adminPromoteOrDemoteStudent,
  fetchAllLevels,
  fetchPromotionHistory,
} from "@/lib/adminApi";
import { fetchActiveStudents } from "@/lib/api";
import { toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import type { Level, Student, StudentLevelHistory } from "@/types/database.types";

const PAGE_SIZE = 15;

export function AdminPromotionsPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [history, setHistory] = React.useState<StudentLevelHistory[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [students, setStudents] = React.useState<Student[]>([]);
  const [levels, setLevels] = React.useState<Level[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [selectedStudentId, setSelectedStudentId] = React.useState("");
  const [toLevelId, setToLevelId] = React.useState("");
  const [effectiveDate, setEffectiveDate] = React.useState(todayIso);
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [histRes, stus, lvls] = await Promise.all([
        fetchPromotionHistory({ page, pageSize: PAGE_SIZE }),
        fetchActiveStudents(),
        fetchAllLevels(),
      ]);
      setHistory(histRes.rows);
      setTotal(histRes.total);
      setStudents(stus);
      setLevels(lvls);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const studentMap = React.useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );
  const levelMap = React.useMemo(
    () => new Map(levels.map((l) => [l.id, l])),
    [levels],
  );
  const activeLevels = React.useMemo(
    () => levels.filter((l) => l.is_active),
    [levels],
  );

  function openMoveDialog() {
    const firstStu = students[0];
    setSelectedStudentId(firstStu?.id ?? "");
    const otherLevel = activeLevels.find(
      (l) => l.id !== firstStu?.current_level_id,
    );
    setToLevelId(otherLevel?.id ?? "");
    setEffectiveDate(todayIso);
    setNote("");
    setDialogOpen(true);
  }

  async function handleSaveMove(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudentId || !toLevelId) return;
    setSaving(true);
    try {
      await adminPromoteOrDemoteStudent({
        studentId: selectedStudentId,
        toLevelId,
        effectiveDate,
        note,
      });
      toast.success("Student level updated and recorded in history");
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  const selectedStudent = studentMap.get(selectedStudentId);
  const currentLevel = selectedStudent
    ? levelMap.get(selectedStudent.current_level_id)
    : null;
  const targetLevel = levelMap.get(toLevelId);
  const moveDirection =
    currentLevel && targetLevel
      ? targetLevel.sort_order > currentLevel.sort_order
        ? "Promotion"
        : "Demotion (Admin)"
      : "Level change";

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Promotions & Level History"
        description="Review all placements, promotions, and admin level adjustments. Past attendance and assessments keep each student's historical level."
        badge={<Badge variant="primary">{total} records</Badge>}
        actions={
          <Button onClick={openMoveDialog} disabled={students.length === 0}>
            <GraduationCap className="mr-2 h-4 w-4" />
            Promote / Demote Student
          </Button>
        }
      />

      {loading ? (
        <LoadingState label="Loading promotion history…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Effective Date</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Transition</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((row) => {
                  const stu = studentMap.get(row.student_id);
                  const fromLv = row.from_level_id
                    ? levelMap.get(row.from_level_id)
                    : null;
                  const toLv = levelMap.get(row.to_level_id);
                  const isDemotion =
                    fromLv && toLv && toLv.sort_order < fromLv.sort_order;
                  const isInitial = !row.from_level_id;
                  return (
                    <tr key={row.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {row.effective_date}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {stu?.full_name ?? row.student_id.slice(0, 8)}
                        </p>
                        {stu ? (
                          <p className="text-xs text-muted-foreground">
                            {stu.student_code}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-sm">
                          <span className="text-muted-foreground">
                            {fromLv?.name ?? "New enrollment"}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-semibold text-foreground">
                            {toLv?.name ?? "—"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            isInitial
                              ? "muted"
                              : isDemotion
                                ? "weak"
                                : "strong"
                          }
                        >
                          {isInitial
                            ? "Placement"
                            : isDemotion
                              ? "Demotion"
                              : "Promotion"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {row.note ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} ({total} records)
            </span>
            <div className="flex items-center gap-2">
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
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Promote or Demote Student</DialogTitle>
            <DialogDescription>
              Administrators can promote students to higher levels or adjust
              them to a lower level. Historical records are never rewritten.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSaveMove(e)} className="mt-4 space-y-4">
            <div>
              <Label htmlFor="promo-student">Student</Label>
              <select
                id="promo-student"
                value={selectedStudentId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setSelectedStudentId(sid);
                  const st = studentMap.get(sid);
                  const alt = activeLevels.find(
                    (l) => l.id !== st?.current_level_id,
                  );
                  if (alt) setToLevelId(alt.id);
                }}
                className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name} ({st.student_code}) —{" "}
                    {levelMap.get(st.current_level_id)?.name ?? "—"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="promo-level">New Level ({moveDirection})</Label>
              <select
                id="promo-level"
                value={toLevelId}
                onChange={(e) => setToLevelId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
              >
                {activeLevels
                  .filter((lv) => lv.id !== selectedStudent?.current_level_id)
                  .map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.name} ({lv.min_chapters}–{lv.max_chapters} Juz)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <Label htmlFor="promo-date">Effective Date</Label>
              <Input
                id="promo-date"
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="promo-note">Note (optional)</Label>
              <Input
                id="promo-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Completed Juz 5 recitation exam"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !toLevelId}>
                {saving ? "Saving…" : `Confirm ${moveDirection}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
