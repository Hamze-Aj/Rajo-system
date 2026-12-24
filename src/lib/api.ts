import { supabase } from "@/lib/supabase";
import type {
  Assessment,
  Attendance,
  AttendanceStatus,
  Database,
  InstitutionSettings,
  LessonType,
  Level,
  Profile,
  RankingRow,
  ScoringRule,
  Student,
  StudentLevelHistory,
  TeacherBoardRow,
} from "@/types/database.types";

export type DailyPointsRow =
  Database["public"]["Views"]["v_student_daily_points"]["Row"];

export interface ScoringRulesByLesson {
  cashir: ScoringRule;
  cashir_dambeed: ScoringRule;
  subac: ScoringRule;
}

export interface AttendanceEntryInput {
  student_id: string;
  status: AttendanceStatus;
}

export interface StudentProfileData {
  student: Student;
  level: Level | null;
  levels: Level[];
  levelHistory: StudentLevelHistory[];
  recentPoints: DailyPointsRow[];
  recentAssessments: Assessment[];
}

export async function fetchProfileById(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function fetchActiveLevels(): Promise<Level[]> {
  const { data, error } = await supabase
    .from("levels")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function fetchInstitutionSettings(): Promise<InstitutionSettings | null> {
  const { data, error } = await supabase
    .from("institution_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function fetchActiveStudents(): Promise<Student[]> {
  const { data, error } = await supabase
    .from("students")
    .select("*")
    .eq("status", "active")
    .order("full_name", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function fetchTeacherDailyBoard(
  date?: string,
): Promise<TeacherBoardRow[]> {
  const { data, error } = await supabase.rpc(
    "rpc_teacher_daily_board",
    date ? { p_date: date } : {},
  );

  if (error) throw error;
  return data ?? [];
}

export async function fetchScoringRulesForDate(
  date: string,
): Promise<ScoringRulesByLesson> {
  const [cashirRes, dambeedRes, subacRes] = await Promise.all([
    supabase.rpc("get_scoring_rule", {
      p_lesson_type: "cashir",
      p_date: date,
    }),
    supabase.rpc("get_scoring_rule", {
      p_lesson_type: "cashir_dambeed",
      p_date: date,
    }),
    supabase.rpc("get_scoring_rule", {
      p_lesson_type: "subac",
      p_date: date,
    }),
  ]);

  if (cashirRes.error) throw cashirRes.error;
  if (dambeedRes.error) throw dambeedRes.error;
  if (subacRes.error) throw subacRes.error;

  if (!cashirRes.data || !dambeedRes.data || !subacRes.data) {
    throw new Error("Scoring rules are not configured for this date.");
  }

  return {
    cashir: cashirRes.data,
    cashir_dambeed: dambeedRes.data,
    subac: subacRes.data,
  };
}

export async function saveAttendance(
  date: string,
  entries: AttendanceEntryInput[],
): Promise<Attendance[]> {
  const { data, error } = await supabase.rpc("rpc_save_attendance", {
    p_date: date,
    p_entries: entries.map((entry) => ({
      student_id: entry.student_id,
      status: entry.status,
    })),
  });

  if (error) throw error;
  return data ?? [];
}

export async function saveAssessment(params: {
  studentId: string;
  date: string;
  lessonType: LessonType;
  rawScore?: number | null;
  missedAyahs?: number | null;
  note?: string | null;
}): Promise<Assessment> {
  const { data, error } = await supabase.rpc("rpc_save_assessment", {
    p_student_id: params.studentId,
    p_date: params.date,
    p_lesson_type: params.lessonType,
    p_raw_score: params.rawScore ?? undefined,
    p_missed_ayahs: params.missedAyahs ?? undefined,
    p_note: params.note?.trim() ? params.note.trim() : undefined,
  });

  if (error) throw error;
  return data;
}

export async function recordSubacEntry(params: {
  studentId: string;
  date: string;
  missedAyahs: number;
  note?: string | null;
}): Promise<Assessment> {
  const { data, error } = await supabase.rpc("rpc_record_subac_entry", {
    p_student_id: params.studentId,
    p_date: params.date,
    p_missed_ayahs: params.missedAyahs,
    p_note: params.note?.trim() ? params.note.trim() : undefined,
  });

  if (error) throw error;
  return data;
}

export async function fetchRankings(params: {
  period: "daily" | "weekly" | "monthly";
  anchorDate?: string;
  scope?: "overall" | "level";
  levelId?: string;
}): Promise<RankingRow[]> {
  const { data, error } = await supabase.rpc("rpc_rankings", {
    p_period: params.period,
    p_anchor_date: params.anchorDate,
    p_scope: params.scope ?? "overall",
    p_level_id: params.scope === "level" ? params.levelId : undefined,
  });

  if (error) throw error;
  return data ?? [];
}

export async function fetchStudentProfile(
  studentId: string,
): Promise<StudentProfileData | null> {
  const [studentRes, levelsRes, historyRes, pointsRes, assessmentsRes] =
    await Promise.all([
      supabase.from("students").select("*").eq("id", studentId).maybeSingle(),
      supabase
        .from("levels")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("student_level_history")
        .select("*")
        .eq("student_id", studentId)
        .order("effective_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("v_student_daily_points")
        .select("*")
        .eq("student_id", studentId)
        .order("record_date", { ascending: false })
        .limit(30),
      supabase
        .from("assessments")
        .select("*")
        .eq("student_id", studentId)
        .order("assessment_date", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(15),
    ]);

  if (studentRes.error) throw studentRes.error;
  const student = studentRes.data;
  if (!student) return null;
  if (levelsRes.error) throw levelsRes.error;
  if (historyRes.error) throw historyRes.error;
  if (pointsRes.error) throw pointsRes.error;
  if (assessmentsRes.error) throw assessmentsRes.error;

  const levels = levelsRes.data ?? [];
  const level =
    levels.find((lv) => lv.id === student.current_level_id) ?? null;

  return {
    student,
    level,
    levels,
    levelHistory: historyRes.data ?? [],
    recentPoints: pointsRes.data ?? [],
    recentAssessments: assessmentsRes.data ?? [],
  };
}

export async function promoteStudent(params: {
  studentId: string;
  toLevelId: string;
  note?: string;
}): Promise<StudentLevelHistory> {
  const { data, error } = await supabase.rpc("rpc_promote_student", {
    p_student_id: params.studentId,
    p_to_level_id: params.toLevelId,
    p_note: params.note?.trim() ? params.note.trim() : undefined,
  });

  if (error) throw error;
  return data;
}
