import { supabase } from "@/lib/supabase";
import type {
  InstitutionSettings,
  Level,
  Profile,
  RankingRow,
  Student,
  TeacherBoardRow,
} from "@/types/database.types";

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
  const { data, error } = await supabase.rpc("rpc_teacher_daily_board", {
    p_date: date ?? null,
  });

  if (error) throw error;
  return data ?? [];
}

export async function fetchRankings(params: {
  period: "daily" | "weekly" | "monthly";
  anchorDate?: string;
  scope?: "overall" | "level";
  levelId?: string;
}): Promise<RankingRow[]> {
  const { data, error } = await supabase.rpc("rpc_rankings", {
    p_period: params.period,
    p_anchor_date: params.anchorDate ?? null,
    p_scope: params.scope ?? "overall",
    p_level_id: params.levelId ?? null,
  });

  if (error) throw error;
  return data ?? [];
}
