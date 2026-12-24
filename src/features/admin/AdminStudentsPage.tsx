import type { z } from "zod";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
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
  createStudent,
  deleteStudentConfirmed,
  fetchAdminStudents,
  fetchAllLevels,
  updateStudent,
} from "@/lib/adminApi";
import { fetchStudentProfile, type StudentProfileData } from "@/lib/api";
import { toIsoDateInZone } from "@/lib/dates";
import { toFriendlyError } from "@/lib/errors";
import {
  STUDENT_STATUS_OPTIONS,
  studentFormSchema,
  type StudentFormValues,
} from "@/features/admin/adminSchemas";
import { formatScore } from "@/features/teacher/teacherLogic";
import type { Level, Student, StudentStatus } from "@/types/database.types";

const PAGE_SIZE = 10;

const statusVariant: Record<
  StudentStatus,
  "strong" | "muted" | "accent" | "weak"
> = {
  active: "strong",
  inactive: "muted",
  graduated: "accent",
  suspended: "weak",
};

export function AdminStudentsPage() {
  const todayIso = React.useMemo(() => toIsoDateInZone(), []);
  const [levels, setLevels] = React.useState<Level[]>([]);
  const [rows, setRows] = React.useState<Student[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StudentStatus | "all">(
    "all",
  );
  const [levelFilter, setLevelFilter] = React.useState<string>("all");

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Create/Edit modal state
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Student | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Profile modal state
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [profileLoading, setProfileLoading] = React.useState(false);
  const [profileData, setProfileData] =
    React.useState<StudentProfileData | null>(null);

  // Delete confirm state
  const [deletingStudent, setDeletingStudent] = React.useState<Student | null>(
    null,
  );
  const [deleteLoading, setDeleteLoading] = React.useState(false);

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(id);
  }, [search]);

  const loadLevelsAndStudents = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lvls, stuRes] = await Promise.all([
        fetchAllLevels(),
        fetchAdminStudents({
          search: debouncedSearch,
          status: statusFilter,
          levelId: levelFilter,
          page,
          pageSize: PAGE_SIZE,
        }),
      ]);
      setLevels(lvls);
      setRows(stuRes.rows);
      setTotal(stuRes.total);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, levelFilter, page]);

  React.useEffect(() => {
    void loadLevelsAndStudents();
  }, [loadLevelsAndStudents]);

  const levelMap = React.useMemo(
    () => new Map(levels.map((l) => [l.id, l.name])),
    [levels],
  );
  const activeLevels = React.useMemo(
    () => levels.filter((l) => l.is_active),
    [levels],
  );

  const form = useForm<StudentFormValues, unknown, z.output<typeof studentFormSchema>>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      full_name: "",
      date_of_birth: "",
      age_at_enrollment: "",
      guardian_name: "",
      guardian_phone: "",
      enrollment_date: todayIso,
      current_level_id: "",
      chapters_completed: 0,
      previous_progress_note: "",
      status: "active",
    },
  });

  function openCreate() {
    setEditing(null);
    form.reset({
      full_name: "",
      date_of_birth: "",
      age_at_enrollment: "",
      guardian_name: "",
      guardian_phone: "",
      enrollment_date: todayIso,
      current_level_id: activeLevels[0]?.id ?? "",
      chapters_completed: 0,
      previous_progress_note: "",
      status: "active",
    });
    setFormOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    form.reset({
      full_name: student.full_name,
      date_of_birth: student.date_of_birth ?? "",
      age_at_enrollment:
        student.age_at_enrollment !== null ? student.age_at_enrollment : "",
      guardian_name: student.guardian_name,
      guardian_phone: student.guardian_phone,
      enrollment_date: student.enrollment_date,
      current_level_id: student.current_level_id,
      chapters_completed: student.chapters_completed,
      previous_progress_note: student.previous_progress_note ?? "",
      status: student.status,
    });
    setFormOpen(true);
  }

  async function openProfile(student: Student) {
    setProfileOpen(true);
    setProfileLoading(true);
    setProfileData(null);
    try {
      const data = await fetchStudentProfile(student.id);
      setProfileData(data);
    } catch (err) {
      toast.error(toFriendlyError(err));
      setProfileOpen(false);
    } finally {
      setProfileLoading(false);
    }
  }

  const onSubmit = form.handleSubmit(async (rawValues) => {
    const parsed = studentFormSchema.parse(rawValues);
    setSaving(true);
    try {
      if (editing) {
        await updateStudent(editing.id, {
          full_name: parsed.full_name,
          date_of_birth: parsed.date_of_birth || null,
          age_at_enrollment: parsed.age_at_enrollment,
          guardian_name: parsed.guardian_name,
          guardian_phone: parsed.guardian_phone,
          enrollment_date: parsed.enrollment_date,
          current_level_id: parsed.current_level_id,
          chapters_completed: parsed.chapters_completed,
          previous_progress_note: parsed.previous_progress_note || null,
          status: parsed.status,
        });
        toast.success(`Updated ${parsed.full_name}`);
      } else {
        const created = await createStudent({
          full_name: parsed.full_name,
          date_of_birth: parsed.date_of_birth || null,
          age_at_enrollment: parsed.age_at_enrollment,
          guardian_name: parsed.guardian_name,
          guardian_phone: parsed.guardian_phone,
          enrollment_date: parsed.enrollment_date,
          current_level_id: parsed.current_level_id,
          chapters_completed: parsed.chapters_completed,
          previous_progress_note: parsed.previous_progress_note || null,
          status: parsed.status,
        });
        toast.success(
          `Registered ${created.full_name} (${created.student_code})`,
        );
      }
      setFormOpen(false);
      await loadLevelsAndStudents();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setSaving(false);
    }
  });

  async function handleQuickStatus(student: Student, nextStatus: StudentStatus) {
    if (student.status === nextStatus) return;
    try {
      await updateStudent(student.id, { status: nextStatus });
      toast.success(`${student.full_name} marked ${nextStatus}`);
      await loadLevelsAndStudents();
    } catch (err) {
      toast.error(toFriendlyError(err));
    }
  }

  async function handleConfirmDelete() {
    if (!deletingStudent) return;
    setDeleteLoading(true);
    try {
      await deleteStudentConfirmed(
        deletingStudent.id,
        deletingStudent.student_code,
      );
      toast.success(
        `Deleted ${deletingStudent.full_name} (${deletingStudent.student_code})`,
      );
      setDeletingStudent(null);
      await loadLevelsAndStudents();
    } catch (err) {
      toast.error(toFriendlyError(err));
    } finally {
      setDeleteLoading(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        description="Register students, update memorization details, change enrollment status, or safely remove records."
        badge={<Badge variant="primary">{total} total</Badge>}
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Add student
          </Button>
        }
      />

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search students"
              placeholder="Search name, STD code, guardian, phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StudentStatus | "all");
              setPage(1);
            }}
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
          >
            <option value="all">All statuses</option>
            {STUDENT_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by level"
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
          >
            <option value="all">All levels</option>
            {levels.map((lv) => (
              <option key={lv.id} value={lv.id}>
                {lv.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* Table */}
      {loading ? (
        <LoadingState label="Loading students…" />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => void loadLevelsAndStudents()}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No students match your filters"
          description="Try clearing the search or filter, or register a new student."
          action={
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add student
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Level</th>
                  <th className="px-4 py-3 font-medium">Chapters</th>
                  <th className="px-4 py-3 font-medium">Guardian</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((st) => (
                  <tr key={st.id} className="hover:bg-surface-muted/30">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">
                      {st.student_code}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {st.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Enrolled {st.enrollment_date}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {levelMap.get(st.current_level_id) ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {st.chapters_completed} Juz
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-foreground">{st.guardian_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {st.guardian_phone}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Status for ${st.full_name}`}
                        value={st.status}
                        onChange={(e) =>
                          void handleQuickStatus(
                            st,
                            e.target.value as StudentStatus,
                          )
                        }
                        className="rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-foreground"
                      >
                        {STUDENT_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`View ${st.full_name}`}
                          onClick={() => void openProfile(st)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${st.full_name}`}
                          onClick={() => openEdit(st)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${st.full_name}`}
                          onClick={() => setDeletingStudent(st)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} ({total} students)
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

      {/* Create / Edit Student Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? `Edit Student (${editing.student_code})`
                : "Register New Student"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Update student profile details. To record a formal level promotion with history, use the Promotions page."
                : "The student code (STD-XXXX) is generated automatically by the database."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="stu-full-name">Full name</Label>
                <Input
                  id="stu-full-name"
                  {...form.register("full_name")}
                  placeholder="e.g. Maxamed Axmed Cali"
                />
                {form.formState.errors.full_name ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.full_name.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="stu-dob">Date of birth (optional)</Label>
                <Input
                  id="stu-dob"
                  type="date"
                  {...form.register("date_of_birth")}
                />
              </div>

              <div>
                <Label htmlFor="stu-age">Age at enrollment</Label>
                <Input
                  id="stu-age"
                  type="number"
                  min={3}
                  max={99}
                  {...form.register("age_at_enrollment")}
                  placeholder="e.g. 11"
                />
                {form.formState.errors.age_at_enrollment ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.age_at_enrollment.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="stu-guardian-name">Guardian name</Label>
                <Input
                  id="stu-guardian-name"
                  {...form.register("guardian_name")}
                  placeholder="e.g. Axmed Cali"
                />
                {form.formState.errors.guardian_name ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.guardian_name.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="stu-guardian-phone">Guardian phone</Label>
                <Input
                  id="stu-guardian-phone"
                  {...form.register("guardian_phone")}
                  placeholder="+252 61 0000000"
                />
                {form.formState.errors.guardian_phone ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.guardian_phone.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="stu-enrollment-date">Enrollment date</Label>
                <Input
                  id="stu-enrollment-date"
                  type="date"
                  {...form.register("enrollment_date")}
                />
              </div>

              <div>
                <Label htmlFor="stu-level">Memorization level</Label>
                <select
                  id="stu-level"
                  {...form.register("current_level_id")}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {activeLevels.map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.name} ({lv.min_chapters}–{lv.max_chapters} Juz)
                    </option>
                  ))}
                </select>
                {form.formState.errors.current_level_id ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.current_level_id.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="stu-chapters">Chapters completed (Juz)</Label>
                <Input
                  id="stu-chapters"
                  type="number"
                  step="0.5"
                  min={0}
                  max={30}
                  {...form.register("chapters_completed")}
                />
                {form.formState.errors.chapters_completed ? (
                  <p className="mt-1 text-xs text-destructive">
                    {form.formState.errors.chapters_completed.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="stu-status">Status</Label>
                <select
                  id="stu-status"
                  {...form.register("status")}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {STUDENT_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="stu-note">
                  Previous memorization / progress note (optional)
                </Label>
                <Input
                  id="stu-note"
                  {...form.register("previous_progress_note")}
                  placeholder="e.g. Completed Juz Amma at prior dugsi"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? "Saving…"
                  : editing
                    ? "Save changes"
                    : "Register student"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Student Profile Modal */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {profileData?.student.full_name ?? "Student Profile"}
            </DialogTitle>
            <DialogDescription>
              {profileData
                ? `${profileData.student.student_code} · ${profileData.level?.name ?? "—"} · ${profileData.student.chapters_completed} Juz`
                : "Loading student record…"}
            </DialogDescription>
          </DialogHeader>

          {profileLoading || !profileData ? (
            <LoadingState label="Loading profile…" />
          ) : (
            <div className="mt-4 space-y-5 text-sm">
              <div className="grid gap-3 rounded-xl border border-border bg-surface-muted/40 p-4 sm:grid-cols-2">
                <div>
                  <span className="text-xs text-muted-foreground">Status</span>
                  <div className="mt-1">
                    <Badge variant={statusVariant[profileData.student.status]}>
                      {profileData.student.status}
                    </Badge>
                  </div>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">
                    Enrollment Date
                  </span>
                  <p className="font-medium text-foreground">
                    {profileData.student.enrollment_date}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">
                    Guardian
                  </span>
                  <p className="font-medium text-foreground">
                    {profileData.student.guardian_name} (
                    {profileData.student.guardian_phone})
                  </p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">
                    Age / DOB
                  </span>
                  <p className="font-medium text-foreground">
                    {profileData.student.date_of_birth ??
                      (profileData.student.age_at_enrollment
                        ? `${profileData.student.age_at_enrollment} yrs at enrollment`
                        : "—")}
                  </p>
                </div>
                {profileData.student.previous_progress_note ? (
                  <div className="sm:col-span-2">
                    <span className="text-xs text-muted-foreground">
                      Progress note
                    </span>
                    <p className="text-foreground">
                      {profileData.student.previous_progress_note}
                    </p>
                  </div>
                ) : null}
              </div>

              <div>
                <h3 className="font-display text-sm font-semibold text-foreground">
                  Level History
                </h3>
                <div className="mt-2 space-y-1.5">
                  {profileData.levelHistory.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                    >
                      <span>
                        {h.from_level_id
                          ? `${levelMap.get(h.from_level_id) ?? "—"} → `
                          : "Initial: "}
                        <strong>{levelMap.get(h.to_level_id) ?? "—"}</strong>
                        {h.note ? ` · ${h.note}` : ""}
                      </span>
                      <span className="text-muted-foreground">
                        {h.effective_date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-sm font-semibold text-foreground">
                  Recent Daily Points
                </h3>
                {profileData.recentPoints.length === 0 ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No daily records yet.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {profileData.recentPoints.slice(0, 7).map((pt) => (
                      <div
                        key={`${pt.student_id}-${pt.record_date}`}
                        className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                      >
                        <span className="font-medium">{pt.record_date}</span>
                        <span className="text-muted-foreground">
                          {pt.attendance_status} · Cashir{" "}
                          {formatScore(pt.cashir_points)} · Dambeed{" "}
                          {formatScore(pt.cashir_dambeed_points)} · Subac{" "}
                          {formatScore(pt.subac_points)}
                        </span>
                        <span className="font-semibold text-primary">
                          {formatScore(pt.total_points)} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Safe Delete Confirmation with Typed STD Code */}
      <ConfirmDialog
        open={Boolean(deletingStudent)}
        onOpenChange={(open) => {
          if (!open) setDeletingStudent(null);
        }}
        destructive
        title={`Delete ${deletingStudent?.full_name ?? "student"}?`}
        description="This permanently removes the student and cascades their attendance, assessments, Subac entries, and level history. This cannot be undone."
        confirmPhrase={deletingStudent?.student_code}
        confirmLabel="Permanently delete"
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
