export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      assessments: {
        Row: {
          assessment_date: string
          created_at: string
          deduction: number | null
          final_score: number
          id: string
          is_required_at_time: boolean
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_at_time: string
          max_score_at_time: number | null
          missed_ayahs: number | null
          note: string | null
          raw_score: number | null
          recorded_by: string
          scoring_rule_version: number
          strong_threshold_at_time: number | null
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_date: string
          created_at?: string
          deduction?: number | null
          final_score: number
          id?: string
          is_required_at_time?: boolean
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_at_time: string
          max_score_at_time?: number | null
          missed_ayahs?: number | null
          note?: string | null
          raw_score?: number | null
          recorded_by: string
          scoring_rule_version: number
          strong_threshold_at_time?: number | null
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assessment_date?: string
          created_at?: string
          deduction?: number | null
          final_score?: number
          id?: string
          is_required_at_time?: boolean
          lesson_type?: Database["public"]["Enums"]["lesson_type"]
          level_at_time?: string
          max_score_at_time?: number | null
          missed_ayahs?: number | null
          note?: string | null
          raw_score?: number | null
          recorded_by?: string
          scoring_rule_version?: number
          strong_threshold_at_time?: number | null
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assessments_level_at_time_fkey"
            columns: ["level_at_time"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          attendance_date: string
          created_at: string
          id: string
          level_at_time: string
          points: number
          recorded_by: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          attendance_date: string
          created_at?: string
          id?: string
          level_at_time: string
          points?: number
          recorded_by: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          attendance_date?: string
          created_at?: string
          id?: string
          level_at_time?: string
          points?: number
          recorded_by?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_level_at_time_fkey"
            columns: ["level_at_time"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      institution_settings: {
        Row: {
          absent_in_rankings: boolean
          attendance_absent_points: number
          attendance_late_deduction: number
          attendance_present_points: number
          auto_delete_enabled: boolean
          id: number
          ranking_tie_method: string
          retention_months: number | null
          teacher_edit_window_days: number
          teaching_days: number[]
          timezone: string
          updated_at: string
          updated_by: string | null
          week_start_day: number
        }
        ComputedFields: never
        Insert: {
          absent_in_rankings?: boolean
          attendance_absent_points?: number
          attendance_late_deduction?: number
          attendance_present_points?: number
          auto_delete_enabled?: boolean
          id?: number
          ranking_tie_method?: string
          retention_months?: number | null
          teacher_edit_window_days?: number
          teaching_days?: number[]
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          week_start_day?: number
        }
        Update: {
          absent_in_rankings?: boolean
          attendance_absent_points?: number
          attendance_late_deduction?: number
          attendance_present_points?: number
          auto_delete_enabled?: boolean
          id?: number
          ranking_tie_method?: string
          retention_months?: number | null
          teacher_edit_window_days?: number
          teaching_days?: number[]
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          week_start_day?: number
        }
        Relationships: [
          {
            foreignKeyName: "institution_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_requirements: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_id: string | null
          mode: Database["public"]["Enums"]["requirement_mode"]
          weekdays: number[] | null
          weekly_target: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_id?: string | null
          mode: Database["public"]["Enums"]["requirement_mode"]
          weekdays?: number[] | null
          weekly_target?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          lesson_type?: Database["public"]["Enums"]["lesson_type"]
          level_id?: string | null
          mode?: Database["public"]["Enums"]["requirement_mode"]
          weekdays?: number[] | null
          weekly_target?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_requirements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_requirements_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
      levels: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          max_chapters: number
          min_chapters: number
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_chapters: number
          min_chapters: number
          name: string
          sort_order: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_chapters?: number
          min_chapters?: number
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      scoring_rules: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          max_score: number | null
          min_score: number
          strong_threshold: number | null
          subac_deduction_per_ayah: number | null
          subac_floor: number | null
          subac_starting_score: number | null
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          max_score?: number | null
          min_score?: number
          strong_threshold?: number | null
          subac_deduction_per_ayah?: number | null
          subac_floor?: number | null
          subac_starting_score?: number | null
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          lesson_type?: Database["public"]["Enums"]["lesson_type"]
          max_score?: number | null
          min_score?: number
          strong_threshold?: number | null
          subac_deduction_per_ayah?: number | null
          subac_floor?: number | null
          subac_starting_score?: number | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "scoring_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_level_history: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          effective_date: string
          from_level_id: string | null
          id: string
          note: string | null
          requested_by: string | null
          status: Database["public"]["Enums"]["promotion_status"]
          student_id: string
          to_level_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          effective_date?: string
          from_level_id?: string | null
          id?: string
          note?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["promotion_status"]
          student_id: string
          to_level_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          effective_date?: string
          from_level_id?: string | null
          id?: string
          note?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["promotion_status"]
          student_id?: string
          to_level_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_level_history_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_level_history_from_level_id_fkey"
            columns: ["from_level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_level_history_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_level_history_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_level_history_to_level_id_fkey"
            columns: ["to_level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          age_at_enrollment: number | null
          chapters_completed: number
          created_at: string
          created_by: string | null
          current_level_id: string
          date_of_birth: string | null
          enrollment_date: string
          full_name: string
          guardian_name: string
          guardian_phone: string
          id: string
          previous_progress_note: string | null
          status: Database["public"]["Enums"]["student_status"]
          student_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_at_enrollment?: number | null
          chapters_completed?: number
          created_at?: string
          created_by?: string | null
          current_level_id: string
          date_of_birth?: string | null
          enrollment_date?: string
          full_name: string
          guardian_name: string
          guardian_phone: string
          id?: string
          previous_progress_note?: string | null
          status?: Database["public"]["Enums"]["student_status"]
          student_code: string
          updated_at?: string
        }
        Update: {
          age_at_enrollment?: number | null
          chapters_completed?: number
          created_at?: string
          created_by?: string | null
          current_level_id?: string
          date_of_birth?: string | null
          enrollment_date?: string
          full_name?: string
          guardian_name?: string
          guardian_phone?: string
          id?: string
          previous_progress_note?: string | null
          status?: Database["public"]["Enums"]["student_status"]
          student_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_current_level_id_fkey"
            columns: ["current_level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
      subac_entries: {
        Row: {
          assessment_id: string
          created_at: string
          id: string
          missed_ayahs: number
          note: string | null
          recorded_by: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          created_at?: string
          id?: string
          missed_ayahs: number
          note?: string | null
          recorded_by: string
        }
        Update: {
          assessment_id?: string
          created_at?: string
          id?: string
          missed_ayahs?: number
          note?: string | null
          recorded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "subac_entries_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subac_entries_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_student_daily_points: {
        Row: {
          attendance_points: number | null
          attendance_status:
            | Database["public"]["Enums"]["attendance_status"]
            | null
          cashir_dambeed_points: number | null
          cashir_points: number | null
          level_at_time: string | null
          record_date: string | null
          student_id: string | null
          subac_points: number | null
          total_points: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "attendance_level_at_time_fkey"
            columns: ["level_at_time"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      get_lesson_requirement: {
        Args: {
          p_date: string
          p_lesson_type: Database["public"]["Enums"]["lesson_type"]
          p_level_id: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_id: string | null
          mode: Database["public"]["Enums"]["requirement_mode"]
          weekdays: number[] | null
          weekly_target: number | null
        }
        SetofOptions: {
          from: "*"
          to: "lesson_requirements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_scoring_rule: {
        Args: {
          p_date: string
          p_lesson_type: Database["public"]["Enums"]["lesson_type"]
        }
        Returns: {
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          max_score: number | null
          min_score: number
          strong_threshold: number | null
          subac_deduction_per_ayah: number | null
          subac_floor: number | null
          subac_starting_score: number | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "scoring_rules"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      institution_today: { Args: Record<PropertyKey, never>; Returns: string }
      is_lesson_required_on: {
        Args: {
          p_date: string
          p_lesson_type: Database["public"]["Enums"]["lesson_type"]
          p_level_id: string
        }
        Returns: boolean
      }
      month_bounds: {
        Args: { p_date: string }
        Returns: {
          month_end: string
          month_start: string
        }[]
      }
      rpc_admin_attendance_trend: {
        Args: { p_anchor_date?: string; p_days?: number }
        Returns: {
          absent_count: number
          late_count: number
          attendance_date: string
          is_teaching_day: boolean
          present_count: number
          rate_pct: number | null
          total_recorded: number
        }[]
      }
      rpc_admin_correct_attendance: {
        Args: {
          p_date: string
          p_delete_assessments?: boolean
          p_new_status: Database["public"]["Enums"]["attendance_status"]
          p_student_id: string
        }
        Returns: {
          attendance_date: string
          created_at: string
          id: string
          level_at_time: string
          points: number
          recorded_by: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rpc_admin_daily_report: {
        Args: {
          p_from: string
          p_level_id?: string
          p_limit?: number
          p_offset?: number
          p_student_id?: string
          p_to: string
        }
        Returns: {
          attendance_points: number
          attendance_status: Database["public"]["Enums"]["attendance_status"]
          cashir_dambeed_points: number
          cashir_points: number
          full_name: string
          level_id: string
          level_name: string
          record_date: string
          student_code: string
          student_id: string
          subac_points: number
          total_count: number
          total_points: number
        }[]
      }
      rpc_admin_delete_student: {
        Args: { p_confirm_student_code: string; p_student_id: string }
        Returns: boolean
      }
      rpc_admin_level_performance: {
        Args: { p_from: string; p_to: string }
        Returns: {
          absent_count: number
          late_count: number
          active_students: number
          attendance_rate_pct: number
          avg_daily_points: number
          cashir_completed: number
          cashir_dambeed_completed: number
          cashir_dambeed_pct: number
          cashir_dambeed_required: number
          cashir_pct: number
          cashir_required: number
          level_id: string
          level_name: string
          present_count: number
          sort_order: number
          subac_completed: number
          subac_pct: number
          subac_required: number
          total_points: number
        }[]
      }
      rpc_admin_most_improved: {
        Args: { p_anchor_date?: string; p_limit?: number }
        Returns: {
          current_avg: number
          current_days: number
          delta_points: number
          full_name: string
          level_name: string
          previous_avg: number
          previous_days: number
          student_code: string
          student_id: string
        }[]
      }
      rpc_admin_overview: { Args: { p_date?: string }; Returns: Json }
      rpc_admin_student_summary: {
        Args: {
          p_from: string
          p_level_id?: string
          p_limit?: number
          p_offset?: number
          p_to: string
        }
        Returns: {
          absent_days: number
          late_days: number
          attendance_rate_pct: number
          avg_daily_points: number
          full_name: string
          level_name: string
          present_days: number
          status: Database["public"]["Enums"]["student_status"]
          student_code: string
          student_id: string
          total_count: number
          total_points: number
        }[]
      }
      rpc_admin_update_profile_role: {
        Args: {
          p_is_active: boolean
          p_profile_id: string
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rpc_lesson_completion: {
        Args: { p_from: string; p_group_by?: string; p_to: string }
        Returns: {
          completed_count: number
          completion_pct: number
          group_key: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          missing_count: number
          required_count: number
        }[]
      }
      rpc_promote_student: {
        Args: {
          p_effective_date?: string
          p_note?: string
          p_student_id: string
          p_to_level_id: string
        }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          effective_date: string
          from_level_id: string | null
          id: string
          note: string | null
          requested_by: string | null
          status: Database["public"]["Enums"]["promotion_status"]
          student_id: string
          to_level_id: string
        }
        SetofOptions: {
          from: "*"
          to: "student_level_history"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rpc_rankings: {
        Args: {
          p_anchor_date?: string
          p_level_id?: string
          p_period: string
          p_scope?: string
        }
        Returns: {
          attendance_points: number
          cashir_dambeed_points: number
          cashir_points: number
          days_present: number
          full_name: string
          level_id: string
          level_name: string
          period_end: string
          period_start: string
          rank_position: number
          student_code: string
          student_id: string
          subac_points: number
          total_points: number
          subac_required: boolean
          subac_assessed: boolean
          days_late: number
        }[]
      }
      rpc_record_subac_entry: {
        Args: {
          p_date: string
          p_missed_ayahs: number
          p_note?: string
          p_student_id: string
        }
        Returns: {
          assessment_date: string
          created_at: string
          deduction: number | null
          final_score: number
          id: string
          is_required_at_time: boolean
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_at_time: string
          max_score_at_time: number | null
          missed_ayahs: number | null
          note: string | null
          raw_score: number | null
          recorded_by: string
          scoring_rule_version: number
          strong_threshold_at_time: number | null
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "assessments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rpc_save_assessment: {
        Args: {
          p_date: string
          p_lesson_type: Database["public"]["Enums"]["lesson_type"]
          p_missed_ayahs?: number
          p_note?: string
          p_raw_score?: number
          p_student_id: string
        }
        Returns: {
          assessment_date: string
          created_at: string
          deduction: number | null
          final_score: number
          id: string
          is_required_at_time: boolean
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_at_time: string
          max_score_at_time: number | null
          missed_ayahs: number | null
          note: string | null
          raw_score: number | null
          recorded_by: string
          scoring_rule_version: number
          strong_threshold_at_time: number | null
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "assessments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rpc_save_attendance: {
        Args: { p_date: string; p_entries: Json }
        Returns: {
          attendance_date: string
          created_at: string
          id: string
          level_at_time: string
          points: number
          recorded_by: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          updated_at: string
          updated_by: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      rpc_student_lesson_states: {
        Args: { p_date?: string }
        Returns: {
          attendance_status: Database["public"]["Enums"]["attendance_status"]
          deduction: number
          final_score: number
          full_name: string
          is_required: boolean
          lesson_state: string
          lesson_type: Database["public"]["Enums"]["lesson_type"]
          level_id: string
          level_name: string
          max_score: number
          missed_ayahs: number
          performance: string
          student_code: string
          student_id: string
        }[]
      }
      rpc_teacher_activity_by_staff: {
        Args: { p_anchor_date?: string }
        Returns: {
          attendance_days_recorded: number
          attendance_records_count: number
          cashir_count: number
          cashir_dambeed_count: number
          full_name: string
          is_active: boolean
          last_activity_at: string
          profile_id: string
          role: Database["public"]["Enums"]["app_role"]
          subac_count: number
          total_assessments: number
        }[]
      }
      rpc_teacher_activity_week: {
        Args: { p_anchor_date?: string }
        Returns: {
          absent_students: number
          late_students: number
          activity_date: string
          cashir_completed: number
          cashir_dambeed_completed: number
          cashir_dambeed_pct: number
          cashir_dambeed_required: number
          cashir_pct: number
          cashir_required: number
          day_name: string
          last_entry_at: string
          missing_required_assessments: number
          present_students: number
          present_students_assessed: number
          subac_completed: number
          subac_pct: number
          subac_required: number
        }[]
      }
      rpc_teacher_daily_board: {
        Args: { p_date?: string }
        Returns: {
          attendance_points: number
          attendance_status: Database["public"]["Enums"]["attendance_status"]
          completed_count: number
          daily_points: number
          full_name: string
          lessons: Json
          level_id: string
          level_name: string
          level_sort_order: number
          missing_required_count: number
          required_count: number
          student_code: string
          student_id: string
        }[]
      }
      student_level_on: {
        Args: { p_date: string; p_student_id: string }
        Returns: string
      }
      week_bounds: {
        Args: { p_date: string }
        Returns: {
          week_end: string
          week_start: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "teacher"
      attendance_status: "present" | "late" | "absent"
      lesson_type: "cashir" | "cashir_dambeed" | "subac"
      promotion_status: "pending" | "approved" | "rejected"
      requirement_mode: "daily" | "weekdays" | "weekly_target" | "not_required"
      student_status: "active" | "inactive" | "graduated" | "suspended"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "teacher"],
      attendance_status: ["present", "late", "absent"],
      lesson_type: ["cashir", "cashir_dambeed", "subac"],
      promotion_status: ["pending", "approved", "rejected"],
      requirement_mode: ["daily", "weekdays", "weekly_target", "not_required"],
      student_status: ["active", "inactive", "graduated", "suspended"],
    },
  },
} as const


// Convenience type aliases reconciled with generated Supabase types
export type AppRole = Database["public"]["Enums"]["app_role"];
export type StudentStatus = Database["public"]["Enums"]["student_status"];
export type AttendanceStatus = Database["public"]["Enums"]["attendance_status"];
export type LessonType = Database["public"]["Enums"]["lesson_type"];
export type RequirementMode = Database["public"]["Enums"]["requirement_mode"];
export type PromotionStatus = Database["public"]["Enums"]["promotion_status"];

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
export type AttendanceTrendRow =
  Database["public"]["Functions"]["rpc_admin_attendance_trend"]["Returns"][number];
export type LevelPerformanceRow =
  Database["public"]["Functions"]["rpc_admin_level_performance"]["Returns"][number];
export type MostImprovedRow =
  Database["public"]["Functions"]["rpc_admin_most_improved"]["Returns"][number];
export type DailyReportRow =
  Database["public"]["Functions"]["rpc_admin_daily_report"]["Returns"][number];
export type StudentSummaryRow =
  Database["public"]["Functions"]["rpc_admin_student_summary"]["Returns"][number];
export type StaffActivityRow =
  Database["public"]["Functions"]["rpc_teacher_activity_by_staff"]["Returns"][number];
