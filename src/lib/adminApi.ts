import { supabase } from "@/lib/supabase";
import type {
  AppRole,
  AttendanceTrendRow,
  Database,
  DailyReportRow,
  InstitutionSettings,
  LessonCompletionRow,
  LessonRequirement,
  LessonType,
  Level,
  LevelPerformanceRow,
  MostImprovedRow,
  Profile,
  RankingRow,
  RequirementMode,
  ScoringRule,
  StaffActivityRow,
  Student,
  StudentLevelHistory,
  StudentStatus,
  StudentSummaryRow,
  TeacherActivityRow,
} from "@/types/database.types";

export interface AdminOverviewData {
  date: string;
  students: {
    total: number;
    active: number;
    inactive: number;
    graduated: number;
    suspended: number;
  };
  attendance_today: {
    present: number;
    late?: number;
    absent: number;
    total_recorded: number;
    rate_pct: number | null;
  };
  points: {
    daily: number;
    weekly: number;
    monthly: number;
  };
  completion_today: LessonCompletionRow[];
  top_students_week: RankingRow[];
}

export async function fetchAdminOverview(
  date?: string,
): Promise<AdminOverviewData> {
  const { data, error } = await supabase.rpc(
    "rpc_admin_overview",
    date ? { p_date: date } : {},
  );
  if (error) throw error;
  return data as unknown as AdminOverviewData;
}

export async function fetchAttendanceTrend(
  days = 30,
  anchorDate?: string,
): Promise<AttendanceTrendRow[]> {
  const { data, error } = await supabase.rpc("rpc_admin_attendance_trend", {
    p_days: days,
    p_anchor_date: anchorDate,
  });
  if (error) throw error;
  return data ?? [];
}

export async function fetchLevelPerformance(
  from: string,
  to: string,
): Promise<LevelPerformanceRow[]> {
  const { data, error } = await supabase.rpc("rpc_admin_level_performance", {
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return data ?? [];
}

export async function fetchMostImproved(
  anchorDate?: string,
  limit = 5,
): Promise<MostImprovedRow[]> {
  const { data, error } = await supabase.rpc("rpc_admin_most_improved", {
    p_anchor_date: anchorDate,
    p_limit: limit,
  });
  if (error) throw error;
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Students (server-side filtering & pagination)
// ---------------------------------------------------------------------------
export interface PaginatedStudentsResult {
  rows: Student[];
  total: number;
}

export async function fetchAdminStudents(params: {
  search?: string;
  status?: StudentStatus | "all";
  levelId?: string | "all";
  page: number;
  pageSize: number;
}): Promise<PaginatedStudentsResult> {
  const from = Math.max(0, (params.page - 1) * params.pageSize);
  const to = from + params.pageSize - 1;

  let query = supabase
    .from("students")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("full_name", { ascending: true });

  if (params.status && params.status !== "all") {
    query = query.eq("status", params.status);
  }
  if (params.levelId && params.levelId !== "all") {
    query = query.eq("current_level_id", params.levelId);
  }
  const q = params.search?.trim();
  if (q) {
    const escaped = q.replace(/[%_,]/g, "");
    if (escaped.length > 0) {
      query = query.or(
        `full_name.ilike.%${escaped}%,student_code.ilike.%${escaped}%,guardian_name.ilike.%${escaped}%,guardian_phone.ilike.%${escaped}%`,
      );
    }
  }

  const { data, error, count } = await query.range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export interface StudentCreateInput {
  full_name: string;
  date_of_birth: string | null;
  age_at_enrollment: number | null;
  guardian_name: string;
  guardian_phone: string;
  enrollment_date: string;
  current_level_id: string;
  chapters_completed: number;
  previous_progress_note: string | null;
  status: StudentStatus;
}

export async function createStudent(input: StudentCreateInput): Promise<Student> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("students")
    .insert({
      student_code: "", // Generated automatically by trg_students_generate_code (STD-0001)
      full_name: input.full_name.trim(),
      date_of_birth: input.date_of_birth || null,
      age_at_enrollment: input.age_at_enrollment,
      guardian_name: input.guardian_name.trim(),
      guardian_phone: input.guardian_phone.trim(),
      enrollment_date: input.enrollment_date,
      current_level_id: input.current_level_id,
      chapters_completed: input.chapters_completed,
      previous_progress_note: input.previous_progress_note?.trim() || null,
      status: input.status,
      created_by: user?.id ?? null,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateStudent(
  studentId: string,
  input: Partial<StudentCreateInput>,
): Promise<Student> {
  const patch: Database["public"]["Tables"]["students"]["Update"] = {};
  if (input.full_name !== undefined) patch.full_name = input.full_name.trim();
  if (input.date_of_birth !== undefined)
    patch.date_of_birth = input.date_of_birth || null;
  if (input.age_at_enrollment !== undefined)
    patch.age_at_enrollment = input.age_at_enrollment;
  if (input.guardian_name !== undefined)
    patch.guardian_name = input.guardian_name.trim();
  if (input.guardian_phone !== undefined)
    patch.guardian_phone = input.guardian_phone.trim();
  if (input.enrollment_date !== undefined)
    patch.enrollment_date = input.enrollment_date;
  if (input.current_level_id !== undefined)
    patch.current_level_id = input.current_level_id;
  if (input.chapters_completed !== undefined)
    patch.chapters_completed = input.chapters_completed;
  if (input.previous_progress_note !== undefined)
    patch.previous_progress_note = input.previous_progress_note?.trim() || null;
  if (input.status !== undefined) patch.status = input.status;

  const { data, error } = await supabase
    .from("students")
    .update(patch)
    .eq("id", studentId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteStudentConfirmed(
  studentId: string,
  confirmStudentCode: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("rpc_admin_delete_student", {
    p_student_id: studentId,
    p_confirm_student_code: confirmStudentCode.trim(),
  });
  if (error) throw error;
  return Boolean(data);
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------
export async function fetchAllLevels(): Promise<Level[]> {
  const { data, error } = await supabase
    .from("levels")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createLevel(input: {
  name: string;
  sort_order: number;
  min_chapters: number;
  max_chapters: number;
  is_active: boolean;
}): Promise<Level> {
  const { data, error } = await supabase
    .from("levels")
    .insert({
      name: input.name.trim(),
      sort_order: input.sort_order,
      min_chapters: input.min_chapters,
      max_chapters: input.max_chapters,
      is_active: input.is_active,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function updateLevel(
  id: string,
  input: Partial<{
    name: string;
    sort_order: number;
    min_chapters: number;
    max_chapters: number;
    is_active: boolean;
  }>,
): Promise<Level> {
  const patch: Database["public"]["Tables"]["levels"]["Update"] = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;
  if (input.min_chapters !== undefined) patch.min_chapters = input.min_chapters;
  if (input.max_chapters !== undefined) patch.max_chapters = input.max_chapters;
  if (input.is_active !== undefined) patch.is_active = input.is_active;

  const { data, error } = await supabase
    .from("levels")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Promotions
// ---------------------------------------------------------------------------
export interface PromotionHistoryRow extends StudentLevelHistory {
  student?: Pick<Student, "id" | "full_name" | "student_code" | "status"> | null;
}

export async function fetchPromotionHistory(params: {
  page: number;
  pageSize: number;
}): Promise<{ rows: StudentLevelHistory[]; total: number }> {
  const from = Math.max(0, (params.page - 1) * params.pageSize);
  const to = from + params.pageSize - 1;

  const { data, error, count } = await supabase
    .from("student_level_history")
    .select("*", { count: "exact" })
    .order("effective_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function adminPromoteOrDemoteStudent(params: {
  studentId: string;
  toLevelId: string;
  effectiveDate?: string;
  note?: string;
}): Promise<StudentLevelHistory> {
  const { data, error } = await supabase.rpc("rpc_promote_student", {
    p_student_id: params.studentId,
    p_to_level_id: params.toLevelId,
    p_effective_date: params.effectiveDate || undefined,
    p_note: params.note?.trim() || undefined,
  });
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Lesson Requirements (versioned, effective-dated)
// ---------------------------------------------------------------------------
export async function fetchLessonRequirements(): Promise<LessonRequirement[]> {
  const { data, error } = await supabase
    .from("lesson_requirements")
    .select("*")
    .order("effective_from", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createLessonRequirementVersion(input: {
  lesson_type: LessonType;
  level_id: string | null;
  mode: RequirementMode;
  weekdays: number[] | null;
  weekly_target: number | null;
  effective_from: string;
}): Promise<LessonRequirement> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("lesson_requirements")
    .insert({
      lesson_type: input.lesson_type,
      level_id: input.level_id,
      mode: input.mode,
      weekdays: input.mode === "weekdays" ? input.weekdays : null,
      weekly_target: input.mode === "weekly_target" ? input.weekly_target : null,
      effective_from: input.effective_from,
      created_by: user?.id ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Scoring Rules (versioned, effective-dated; never rewrites history)
// ---------------------------------------------------------------------------
export async function fetchAllScoringRules(): Promise<ScoringRule[]> {
  const { data, error } = await supabase
    .from("scoring_rules")
    .select("*")
    .order("lesson_type", { ascending: true })
    .order("effective_from", { ascending: false })
    .order("version", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createScoringRuleVersion(input: {
  lesson_type: LessonType;
  version: number;
  min_score: number;
  max_score: number | null;
  subac_starting_score: number | null;
  subac_deduction_per_ayah: number | null;
  subac_floor: number | null;
  strong_threshold: number | null;
  effective_from: string;
}): Promise<ScoringRule> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("scoring_rules")
    .insert({
      lesson_type: input.lesson_type,
      version: input.version,
      min_score: input.min_score,
      max_score: input.max_score,
      subac_starting_score: input.subac_starting_score,
      subac_deduction_per_ayah: input.subac_deduction_per_ayah,
      subac_floor: input.subac_floor,
      strong_threshold: input.strong_threshold,
      effective_from: input.effective_from,
      created_by: user?.id ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
export async function fetchDailyReport(params: {
  from: string;
  to: string;
  levelId?: string;
  studentId?: string;
  page: number;
  pageSize: number;
}): Promise<{ rows: DailyReportRow[]; total: number }> {
  const offset = Math.max(0, (params.page - 1) * params.pageSize);
  const { data, error } = await supabase.rpc("rpc_admin_daily_report", {
    p_from: params.from,
    p_to: params.to,
    p_level_id: params.levelId && params.levelId !== "all" ? params.levelId : undefined,
    p_student_id: params.studentId && params.studentId !== "all" ? params.studentId : undefined,
    p_limit: params.pageSize,
    p_offset: offset,
  });
  if (error) throw error;
  const rows = data ?? [];
  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  return { rows, total };
}

export async function fetchStudentSummaryReport(params: {
  from: string;
  to: string;
  levelId?: string;
  page: number;
  pageSize: number;
}): Promise<{ rows: StudentSummaryRow[]; total: number }> {
  const offset = Math.max(0, (params.page - 1) * params.pageSize);
  const { data, error } = await supabase.rpc("rpc_admin_student_summary", {
    p_from: params.from,
    p_to: params.to,
    p_level_id: params.levelId && params.levelId !== "all" ? params.levelId : undefined,
    p_limit: params.pageSize,
    p_offset: offset,
  });
  if (error) throw error;
  const rows = data ?? [];
  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  return { rows, total };
}

// ---------------------------------------------------------------------------
// Teacher Activity
// ---------------------------------------------------------------------------
export async function fetchTeacherActivityWeek(
  anchorDate?: string,
): Promise<TeacherActivityRow[]> {
  const { data, error } = await supabase.rpc("rpc_teacher_activity_week", {
    p_anchor_date: anchorDate,
  });
  if (error) throw error;
  return data ?? [];
}

export async function fetchTeacherActivityByStaff(
  anchorDate?: string,
): Promise<StaffActivityRow[]> {
  const { data, error } = await supabase.rpc("rpc_teacher_activity_by_staff", {
    p_anchor_date: anchorDate,
  });
  if (error) throw error;
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Staff Profiles & admin-users Edge Function
// ---------------------------------------------------------------------------
export async function fetchAllProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("role", { ascending: true })
    .order("full_name", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

async function invokeAdminUsers<T>(body: Record<string, unknown>): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error("You must be signed in as an administrator.");
  }

  const { data, error } = await supabase.functions.invoke("admin-users", {
    body,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  if (error) {
    // Extract error message from Edge Function response if present
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const parsed = (await ctx.json()) as { error?: string };
        if (parsed?.error) throw new Error(parsed.error);
      } catch (inner) {
        if (inner instanceof Error && inner.message !== error.message) {
          throw inner;
        }
      }
    }
    throw error;
  }

  if (data && typeof data === "object" && "error" in data && data.error) {
    throw new Error(String((data as { error: unknown }).error));
  }

  return data as T;
}

export async function adminCreateUser(input: {
  email: string;
  password: string;
  full_name: string;
  role: AppRole;
  phone?: string | null;
}): Promise<{ profile: Profile }> {
  return invokeAdminUsers<{ profile: Profile }>({
    action: "create",
    email: input.email.trim().toLowerCase(),
    password: input.password,
    full_name: input.full_name.trim(),
    role: input.role,
    phone: input.phone?.trim() || null,
  });
}

export async function adminUpdateUser(input: {
  user_id: string;
  role?: AppRole;
  is_active?: boolean;
  full_name?: string;
  phone?: string | null;
}): Promise<{ profile: Profile }> {
  return invokeAdminUsers<{ profile: Profile }>({
    action: "update",
    ...input,
  });
}

export async function adminResetUserPassword(input: {
  user_id: string;
  new_password: string;
}): Promise<{ ok: boolean }> {
  return invokeAdminUsers<{ ok: boolean }>({
    action: "reset_password",
    user_id: input.user_id,
    new_password: input.new_password,
  });
}

// ---------------------------------------------------------------------------
// Institution Settings
// ---------------------------------------------------------------------------
export async function updateInstitutionSettings(
  patch: Partial<
    Pick<
      InstitutionSettings,
      | "timezone"
      | "week_start_day"
      | "teaching_days"
      | "attendance_present_points"
      | "attendance_absent_points"
      | "attendance_late_deduction"
      | "teacher_edit_window_days"
      | "ranking_tie_method"
      | "absent_in_rankings"
    >
  >,
): Promise<InstitutionSettings> {
  const { data, error } = await supabase
    .from("institution_settings")
    .update(patch)
    .eq("id", 1)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}
