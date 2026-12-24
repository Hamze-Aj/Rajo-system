// Typed Supabase database definitions matching supabase/migrations/20261224000001..05.
// Regenerate with `supabase gen types typescript --local > src/types/database.types.ts`
// whenever migrations change in a Docker-enabled environment.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole = "admin" | "teacher";
export type StudentStatus = "active" | "inactive" | "graduated" | "suspended";
export type AttendanceStatus = "present" | "absent";
export type LessonType = "cashir" | "cashir_dambeed" | "subac";
export type RequirementMode =
  | "daily"
  | "weekdays"
  | "weekly_target"
  | "not_required";
export type PromotionStatus = "pending" | "approved" | "rejected";
export type LessonState =
  | "attendance_pending"
  | "absent"
  | "not_required"
  | "not_done"
  | "completed";
export type PerformanceBand = "strong" | "weak" | "neutral";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: AppRole;
          is_active: boolean;
          phone: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: AppRole;
          is_active?: boolean;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: AppRole;
          is_active?: boolean;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      levels: {
        Row: {
          id: string;
          name: string;
          sort_order: number;
          min_chapters: number;
          max_chapters: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          sort_order: number;
          min_chapters: number;
          max_chapters: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          sort_order?: number;
          min_chapters?: number;
          max_chapters?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      institution_settings: {
        Row: {
          id: number;
          timezone: string;
          week_start_day: number;
          teaching_days: number[];
          attendance_present_points: number;
          attendance_absent_points: number;
          teacher_edit_window_days: number;
          ranking_tie_method: "dense_rank" | "rank";
          absent_in_rankings: boolean;
          retention_months: number | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: number;
          timezone?: string;
          week_start_day?: number;
          teaching_days?: number[];
          attendance_present_points?: number;
          attendance_absent_points?: number;
          teacher_edit_window_days?: number;
          ranking_tie_method?: "dense_rank" | "rank";
          absent_in_rankings?: boolean;
          retention_months?: number | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: number;
          timezone?: string;
          week_start_day?: number;
          teaching_days?: number[];
          attendance_present_points?: number;
          attendance_absent_points?: number;
          teacher_edit_window_days?: number;
          ranking_tie_method?: "dense_rank" | "rank";
          absent_in_rankings?: boolean;
          retention_months?: number | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      students: {
        Row: {
          id: string;
          student_code: string;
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
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_code?: string;
          full_name: string;
          date_of_birth?: string | null;
          age_at_enrollment?: number | null;
          guardian_name: string;
          guardian_phone: string;
          enrollment_date?: string;
          current_level_id: string;
          chapters_completed?: number;
          previous_progress_note?: string | null;
          status?: StudentStatus;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_code?: string;
          full_name?: string;
          date_of_birth?: string | null;
          age_at_enrollment?: number | null;
          guardian_name?: string;
          guardian_phone?: string;
          enrollment_date?: string;
          current_level_id?: string;
          chapters_completed?: number;
          previous_progress_note?: string | null;
          status?: StudentStatus;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "students_current_level_id_fkey";
            columns: ["current_level_id"];
            isOneToOne: false;
            referencedRelation: "levels";
            referencedColumns: ["id"];
          },
        ];
      };
      student_level_history: {
        Row: {
          id: string;
          student_id: string;
          from_level_id: string | null;
          to_level_id: string;
          effective_date: string;
          status: PromotionStatus;
          requested_by: string | null;
          approved_by: string | null;
          approved_at: string | null;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          from_level_id?: string | null;
          to_level_id: string;
          effective_date?: string;
          status?: PromotionStatus;
          requested_by?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          from_level_id?: string | null;
          to_level_id?: string;
          effective_date?: string;
          status?: PromotionStatus;
          requested_by?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      scoring_rules: {
        Row: {
          id: string;
          version: number;
          lesson_type: LessonType;
          min_score: number;
          max_score: number | null;
          subac_starting_score: number | null;
          subac_deduction_per_ayah: number | null;
          subac_floor: number | null;
          strong_threshold: number | null;
          effective_from: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          version: number;
          lesson_type: LessonType;
          min_score?: number;
          max_score?: number | null;
          subac_starting_score?: number | null;
          subac_deduction_per_ayah?: number | null;
          subac_floor?: number | null;
          strong_threshold?: number | null;
          effective_from: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          version?: number;
          lesson_type?: LessonType;
          min_score?: number;
          max_score?: number | null;
          subac_starting_score?: number | null;
          subac_deduction_per_ayah?: number | null;
          subac_floor?: number | null;
          strong_threshold?: number | null;
          effective_from?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      lesson_requirements: {
        Row: {
          id: string;
          lesson_type: LessonType;
          level_id: string | null;
          mode: RequirementMode;
          weekdays: number[] | null;
          weekly_target: number | null;
          effective_from: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          lesson_type: LessonType;
          level_id?: string | null;
          mode: RequirementMode;
          weekdays?: number[] | null;
          weekly_target?: number | null;
          effective_from: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          lesson_type?: LessonType;
          level_id?: string | null;
          mode?: RequirementMode;
          weekdays?: number[] | null;
          weekly_target?: number | null;
          effective_from?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      attendance: {
        Row: {
          id: string;
          student_id: string;
          attendance_date: string;
          status: AttendanceStatus;
          points: number;
          level_at_time: string;
          recorded_by: string;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          attendance_date: string;
          status: AttendanceStatus;
          points?: number;
          level_at_time?: string;
          recorded_by?: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          attendance_date?: string;
          status?: AttendanceStatus;
          points?: number;
          level_at_time?: string;
          recorded_by?: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      assessments: {
        Row: {
          id: string;
          student_id: string;
          assessment_date: string;
          lesson_type: LessonType;
          level_at_time: string;
          raw_score: number | null;
          missed_ayahs: number | null;
          deduction: number | null;
          final_score: number;
          max_score_at_time: number | null;
          strong_threshold_at_time: number | null;
          is_required_at_time: boolean;
          scoring_rule_version: number;
          note: string | null;
          recorded_by: string;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          assessment_date: string;
          lesson_type: LessonType;
          level_at_time?: string;
          raw_score?: number | null;
          missed_ayahs?: number | null;
          deduction?: number | null;
          final_score?: number;
          max_score_at_time?: number | null;
          strong_threshold_at_time?: number | null;
          is_required_at_time?: boolean;
          scoring_rule_version?: number;
          note?: string | null;
          recorded_by?: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          assessment_date?: string;
          lesson_type?: LessonType;
          level_at_time?: string;
          raw_score?: number | null;
          missed_ayahs?: number | null;
          deduction?: number | null;
          final_score?: number;
          max_score_at_time?: number | null;
          strong_threshold_at_time?: number | null;
          is_required_at_time?: boolean;
          scoring_rule_version?: number;
          note?: string | null;
          recorded_by?: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subac_entries: {
        Row: {
          id: string;
          assessment_id: string;
          missed_ayahs: number;
          note: string | null;
          recorded_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          assessment_id: string;
          missed_ayahs: number;
          note?: string | null;
          recorded_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          assessment_id?: string;
          missed_ayahs?: number;
          note?: string | null;
          recorded_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: number;
          actor_id: string | null;
          action: string;
          table_name: string;
          record_id: string | null;
          old_data: Json | null;
          new_data: Json | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      v_student_daily_points: {
        Row: {
          student_id: string;
          record_date: string;
          level_at_time: string;
          attendance_status: AttendanceStatus;
          attendance_points: number;
          cashir_points: number;
          cashir_dambeed_points: number;
          subac_points: number;
          total_points: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      institution_today: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      rpc_save_attendance: {
        Args: { p_date: string; p_entries: Json };
        Returns: Database["public"]["Tables"]["attendance"]["Row"][];
      };
      rpc_save_assessment: {
        Args: {
          p_student_id: string;
          p_date: string;
          p_lesson_type: LessonType;
          p_raw_score?: number | null;
          p_missed_ayahs?: number | null;
          p_note?: string | null;
        };
        Returns: Database["public"]["Tables"]["assessments"]["Row"];
      };
      rpc_record_subac_entry: {
        Args: {
          p_student_id: string;
          p_date: string;
          p_missed_ayahs: number;
          p_note?: string | null;
        };
        Returns: Database["public"]["Tables"]["assessments"]["Row"];
      };
      rpc_promote_student: {
        Args: {
          p_student_id: string;
          p_to_level_id: string;
          p_effective_date?: string | null;
          p_note?: string | null;
        };
        Returns: Database["public"]["Tables"]["student_level_history"]["Row"];
      };
      rpc_admin_correct_attendance: {
        Args: {
          p_student_id: string;
          p_date: string;
          p_new_status: AttendanceStatus;
          p_delete_assessments?: boolean;
        };
        Returns: Database["public"]["Tables"]["attendance"]["Row"];
      };
      rpc_admin_delete_student: {
        Args: { p_student_id: string; p_confirm_student_code: string };
        Returns: boolean;
      };
      rpc_admin_update_profile_role: {
        Args: { p_profile_id: string; p_role: AppRole; p_is_active: boolean };
        Returns: Database["public"]["Tables"]["profiles"]["Row"];
      };
      rpc_student_lesson_states: {
        Args: { p_date?: string | null };
        Returns: {
          student_id: string;
          student_code: string;
          full_name: string;
          level_id: string;
          level_name: string;
          lesson_type: LessonType;
          attendance_status: AttendanceStatus | null;
          is_required: boolean;
          lesson_state: LessonState;
          performance: PerformanceBand | null;
          final_score: number | null;
          max_score: number | null;
          missed_ayahs: number | null;
          deduction: number | null;
        }[];
      };
      rpc_teacher_daily_board: {
        Args: { p_date?: string | null };
        Returns: {
          student_id: string;
          student_code: string;
          full_name: string;
          level_id: string;
          level_name: string;
          level_sort_order: number;
          attendance_status: AttendanceStatus | null;
          attendance_points: number;
          completed_count: number;
          required_count: number;
          missing_required_count: number;
          daily_points: number;
          lessons: Json;
        }[];
      };
      rpc_rankings: {
        Args: {
          p_period: "daily" | "weekly" | "monthly";
          p_anchor_date?: string | null;
          p_scope?: "overall" | "level";
          p_level_id?: string | null;
        };
        Returns: {
          rank_position: number;
          student_id: string;
          student_code: string;
          full_name: string;
          level_id: string;
          level_name: string;
          days_present: number;
          attendance_points: number;
          cashir_points: number;
          cashir_dambeed_points: number;
          subac_points: number;
          total_points: number;
          period_start: string;
          period_end: string;
        }[];
      };
      rpc_lesson_completion: {
        Args: {
          p_from: string;
          p_to: string;
          p_group_by?: "lesson" | "level" | "date";
        };
        Returns: {
          group_key: string;
          lesson_type: LessonType;
          required_count: number;
          completed_count: number;
          missing_count: number;
          completion_pct: number | null;
        }[];
      };
      rpc_teacher_activity_week: {
        Args: { p_anchor_date?: string | null };
        Returns: {
          activity_date: string;
          day_name: string;
          present_students: number;
          absent_students: number;
          present_students_assessed: number;
          cashir_required: number;
          cashir_completed: number;
          cashir_pct: number | null;
          cashir_dambeed_required: number;
          cashir_dambeed_completed: number;
          cashir_dambeed_pct: number | null;
          subac_required: number;
          subac_completed: number;
          subac_pct: number | null;
          missing_required_assessments: number;
          last_entry_at: string | null;
        }[];
      };
      rpc_admin_overview: {
        Args: { p_date?: string | null };
        Returns: Json;
      };
    };
    Enums: {
      app_role: AppRole;
      student_status: StudentStatus;
      attendance_status: AttendanceStatus;
      lesson_type: LessonType;
      requirement_mode: RequirementMode;
      promotion_status: PromotionStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Level = Database["public"]["Tables"]["levels"]["Row"];
export type Student = Database["public"]["Tables"]["students"]["Row"];
export type Attendance = Database["public"]["Tables"]["attendance"]["Row"];
export type Assessment = Database["public"]["Tables"]["assessments"]["Row"];
export type SubacEntry = Database["public"]["Tables"]["subac_entries"]["Row"];
export type ScoringRule = Database["public"]["Tables"]["scoring_rules"]["Row"];
export type LessonRequirement =
  Database["public"]["Tables"]["lesson_requirements"]["Row"];
export type InstitutionSettings =
  Database["public"]["Tables"]["institution_settings"]["Row"];
export type StudentLevelHistory =
  Database["public"]["Tables"]["student_level_history"]["Row"];
export type AuditLog = Database["public"]["Tables"]["audit_log"]["Row"];
export type TeacherBoardRow =
  Database["public"]["Functions"]["rpc_teacher_daily_board"]["Returns"][number];
export type RankingRow =
  Database["public"]["Functions"]["rpc_rankings"]["Returns"][number];
export type LessonCompletionRow =
  Database["public"]["Functions"]["rpc_lesson_completion"]["Returns"][number];
export type TeacherActivityRow =
  Database["public"]["Functions"]["rpc_teacher_activity_week"]["Returns"][number];
