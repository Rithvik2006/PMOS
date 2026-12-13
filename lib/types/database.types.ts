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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          actor_role: Database["public"]["Enums"]["user_role"] | null
          actor_user_id: string | null
          created_at: string
          department_id: string | null
          id: string
          module: string
          new_value: Json | null
          previous_value: Json | null
          reason: string | null
          record_id: string | null
          team_leader_id: string | null
        }
        Insert: {
          action: string
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          actor_user_id?: string | null
          created_at?: string
          department_id?: string | null
          id?: string
          module: string
          new_value?: Json | null
          previous_value?: Json | null
          reason?: string | null
          record_id?: string | null
          team_leader_id?: string | null
        }
        Update: {
          action?: string
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          actor_user_id?: string | null
          created_at?: string
          department_id?: string | null
          id?: string
          module?: string
          new_value?: Json | null
          previous_value?: Json | null
          reason?: string | null
          record_id?: string | null
          team_leader_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_logs_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_logs_team_leader_id_fkey"
            columns: ["team_leader_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      deep_cuts_plays: {
        Row: {
          created_at: string
          finished_at: string | null
          picks: string[]
          puzzle_date: string
          rev: number
          rounds: Json | null
          score: number
          user_id: string
        }
        Insert: {
          created_at?: string
          finished_at?: string | null
          picks?: string[]
          puzzle_date: string
          rev?: number
          rounds?: Json | null
          score?: number
          user_id: string
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          picks?: string[]
          puzzle_date?: string
          rev?: number
          rounds?: Json | null
          score?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deep_cuts_plays_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "game_players"
            referencedColumns: ["id"]
          },
        ]
      }
      deep_cuts_puzzles: {
        Row: {
          prompt_ids: string[]
          puzzle_date: string
        }
        Insert: {
          prompt_ids: string[]
          puzzle_date: string
        }
        Update: {
          prompt_ids?: string[]
          puzzle_date?: string
        }
        Relationships: []
      }
      aiesecdle_plays: {
        Row: {
          created_at: string
          finished_at: string | null
          guesses: string[]
          puzzle_date: string
          solved: boolean
          user_id: string
        }
        Insert: {
          created_at?: string
          finished_at?: string | null
          guesses?: string[]
          puzzle_date: string
          solved?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          guesses?: string[]
          puzzle_date?: string
          solved?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aiesecdle_plays_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "game_players"
            referencedColumns: ["id"]
          },
        ]
      }
      aiesecdle_puzzles: {
        Row: {
          puzzle_date: string
          word: string
        }
        Insert: {
          puzzle_date: string
          word: string
        }
        Update: {
          puzzle_date?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "aiesecdle_puzzles_word_fkey"
            columns: ["word"]
            isOneToOne: false
            referencedRelation: "aiesecdle_words"
            referencedColumns: ["word"]
          },
        ]
      }
      aiesecdle_words: {
        Row: {
          last_used_on: string | null
          word: string
        }
        Insert: {
          last_used_on?: string | null
          word: string
        }
        Update: {
          last_used_on?: string | null
          word?: string
        }
        Relationships: []
      }
      application_audience_members: {
        Row: {
          application_id: string
          created_at: string
          id: string
          team_member_id: string | null
          user_id: string | null
        }
        Insert: {
          application_id: string
          created_at?: string
          id?: string
          team_member_id?: string | null
          user_id?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string
          id?: string
          team_member_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_audience_members_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_audience_members_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_audience_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      application_questions: {
        Row: {
          application_id: string
          branching: Json | null
          created_at: string
          help_text: string | null
          id: string
          is_required: boolean
          options: Json | null
          question_order: number
          question_text: string
          question_type: Database["public"]["Enums"]["application_question_type_enum"]
          section_id: string
          updated_at: string
        }
        Insert: {
          application_id: string
          branching?: Json | null
          created_at?: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          options?: Json | null
          question_order?: number
          question_text: string
          question_type: Database["public"]["Enums"]["application_question_type_enum"]
          section_id: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          branching?: Json | null
          created_at?: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          options?: Json | null
          question_order?: number
          question_text?: string
          question_type?: Database["public"]["Enums"]["application_question_type_enum"]
          section_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_questions_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_questions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "application_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      application_resources: {
        Row: {
          application_id: string
          created_at: string
          created_by: string | null
          description: string | null
          file_path: string | null
          id: string
          title: string
          url: string | null
        }
        Insert: {
          application_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_path?: string | null
          id?: string
          title: string
          url?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_path?: string | null
          id?: string
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_resources_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      application_response_viewers: {
        Row: {
          application_id: string
          created_at: string
          created_by: string | null
          user_id: string
        }
        Insert: {
          application_id: string
          created_at?: string
          created_by?: string | null
          user_id: string
        }
        Update: {
          application_id?: string
          created_at?: string
          created_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_response_viewers_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_response_viewers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_response_viewers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      application_sections: {
        Row: {
          application_id: string
          created_at: string
          default_next: string | null
          description: string | null
          id: string
          section_order: number
          title: string
        }
        Insert: {
          application_id: string
          created_at?: string
          default_next?: string | null
          description?: string | null
          id?: string
          section_order?: number
          title: string
        }
        Update: {
          application_id?: string
          created_at?: string
          default_next?: string | null
          description?: string | null
          id?: string
          section_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_sections_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      application_submission_outcomes: {
        Row: {
          application_id: string
          decided_at: string
          decided_by: string | null
          note: string | null
          outcome: string
          submission_id: string
        }
        Insert: {
          application_id: string
          decided_at?: string
          decided_by?: string | null
          note?: string | null
          outcome: string
          submission_id: string
        }
        Update: {
          application_id?: string
          decided_at?: string
          decided_by?: string | null
          note?: string | null
          outcome?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_submission_outcomes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_submission_outcomes_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_submission_outcomes_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "application_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      application_submissions: {
        Row: {
          answers: Json
          application_id: string
          attempt_number: number
          id: string
          submitted_at: string
          respondent_email: string | null
          respondent_name: string | null
          team_member_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          answers?: Json
          application_id: string
          attempt_number?: number
          id?: string
          submitted_at?: string
          respondent_email?: string | null
          respondent_name?: string | null
          team_member_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          answers?: Json
          application_id?: string
          attempt_number?: number
          id?: string
          submitted_at?: string
          respondent_email?: string | null
          respondent_name?: string | null
          team_member_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_submissions_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_submissions_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          allow_edit_after_submit: boolean
          allow_multiple_submissions: boolean
          audience_department_id: string | null
          audience_type: Database["public"]["Enums"]["application_audience_type_enum"]
          created_at: string
          created_by: string | null
          description: string | null
          end_at: string
          header_image_url: string | null
          id: string
          is_published: boolean
          max_submissions_per_person: number | null
          public_link_enabled: boolean
          public_token: string | null
          start_at: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allow_edit_after_submit?: boolean
          allow_multiple_submissions?: boolean
          audience_department_id?: string | null
          audience_type?: Database["public"]["Enums"]["application_audience_type_enum"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_at: string
          header_image_url?: string | null
          id?: string
          is_published?: boolean
          max_submissions_per_person?: number | null
          public_link_enabled?: boolean
          public_token?: string | null
          start_at: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allow_edit_after_submit?: boolean
          allow_multiple_submissions?: boolean
          audience_department_id?: string | null
          audience_type?: Database["public"]["Enums"]["application_audience_type_enum"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_at?: string
          header_image_url?: string | null
          id?: string
          is_published?: boolean
          max_submissions_per_person?: number | null
          public_link_enabled?: boolean
          public_token?: string | null
          start_at?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "applications_audience_department_id_fkey"
            columns: ["audience_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      archived_pages: {
        Row: {
          archived_at: string
          archived_by: string | null
          href: string
        }
        Insert: {
          archived_at?: string
          archived_by?: string | null
          href: string
        }
        Update: {
          archived_at?: string
          archived_by?: string | null
          href?: string
        }
        Relationships: [
          {
            foreignKeyName: "archived_pages_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          agenda_image_url: string | null
          created_at: string
          created_by: string | null
          event_date: string
          event_name: string
          id: string
          mom_url: string | null
          remarks: string | null
          screenshot_urls: string[] | null
          status: Database["public"]["Enums"]["meeting_attendance_status_enum"]
          team_member_id: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        Insert: {
          agenda_image_url?: string | null
          created_at?: string
          created_by?: string | null
          event_date: string
          event_name: string
          id?: string
          mom_url?: string | null
          remarks?: string | null
          screenshot_urls?: string[] | null
          status: Database["public"]["Enums"]["meeting_attendance_status_enum"]
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          agenda_image_url?: string | null
          created_at?: string
          created_by?: string | null
          event_date?: string
          event_name?: string
          id?: string
          mom_url?: string | null
          remarks?: string | null
          screenshot_urls?: string[] | null
          status?: Database["public"]["Enums"]["meeting_attendance_status_enum"]
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_cycle_resources: {
        Row: {
          audit_cycle_id: string
          created_at: string
          created_by: string | null
          description: string | null
          file_path: string | null
          id: string
          title: string
          updated_at: string
          updated_by: string | null
          url: string | null
        }
        Insert: {
          audit_cycle_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_path?: string | null
          id?: string
          title: string
          updated_at?: string
          updated_by?: string | null
          url?: string | null
        }
        Update: {
          audit_cycle_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_path?: string | null
          id?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_cycle_resources_audit_cycle_id_fkey"
            columns: ["audit_cycle_id"]
            isOneToOne: false
            referencedRelation: "audit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_cycle_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_cycle_resources_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_cycles: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          period: string
          start_date: string
          status: Database["public"]["Enums"]["audit_cycle_status_enum"]
          submission_deadline: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          period: string
          start_date: string
          status?: Database["public"]["Enums"]["audit_cycle_status_enum"]
          submission_deadline: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          period?: string
          start_date?: string
          status?: Database["public"]["Enums"]["audit_cycle_status_enum"]
          submission_deadline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_cycles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_cycles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_deadline_extensions: {
        Row: {
          audit_cycle_id: string
          created_at: string
          created_by: string | null
          extended_deadline: string
          id: string
          reason: string | null
          team_leader_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audit_cycle_id: string
          created_at?: string
          created_by?: string | null
          extended_deadline: string
          id?: string
          reason?: string | null
          team_leader_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audit_cycle_id?: string
          created_at?: string
          created_by?: string | null
          extended_deadline?: string
          id?: string
          reason?: string | null
          team_leader_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_deadline_extensions_audit_cycle_id_fkey"
            columns: ["audit_cycle_id"]
            isOneToOne: false
            referencedRelation: "audit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_deadline_extensions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_deadline_extensions_team_leader_id_fkey"
            columns: ["team_leader_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_deadline_extensions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_exemptions: {
        Row: {
          audit_cycle_id: string
          created_at: string
          created_by: string | null
          engagement_type: string | null
          id: string
          module_key: string | null
          question_id: string | null
          reason: string | null
          team_leader_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audit_cycle_id: string
          created_at?: string
          created_by?: string | null
          engagement_type?: string | null
          id?: string
          module_key?: string | null
          question_id?: string | null
          reason?: string | null
          team_leader_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audit_cycle_id?: string
          created_at?: string
          created_by?: string | null
          engagement_type?: string | null
          id?: string
          module_key?: string | null
          question_id?: string | null
          reason?: string | null
          team_leader_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_exemptions_audit_cycle_id_fkey"
            columns: ["audit_cycle_id"]
            isOneToOne: false
            referencedRelation: "audit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_exemptions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_exemptions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "audit_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_exemptions_team_leader_id_fkey"
            columns: ["team_leader_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_exemptions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_questions: {
        Row: {
          audit_cycle_id: string
          created_at: string
          created_by: string | null
          id: string
          is_required: boolean
          options: Json | null
          question_order: number
          question_text: string
          question_type: Database["public"]["Enums"]["audit_question_type_enum"]
          section_title: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audit_cycle_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_required?: boolean
          options?: Json | null
          question_order?: number
          question_text: string
          question_type: Database["public"]["Enums"]["audit_question_type_enum"]
          section_title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audit_cycle_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_required?: boolean
          options?: Json | null
          question_order?: number
          question_text?: string
          question_type?: Database["public"]["Enums"]["audit_question_type_enum"]
          section_title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_questions_audit_cycle_id_fkey"
            columns: ["audit_cycle_id"]
            isOneToOne: false
            referencedRelation: "audit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_questions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_requirements: {
        Row: {
          audit_cycle_id: string
          created_at: string
          created_by: string | null
          id: string
          instructions: string | null
          module_key: string
          required_engagement_types: string[]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audit_cycle_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string | null
          module_key: string
          required_engagement_types?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audit_cycle_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string | null
          module_key?: string
          required_engagement_types?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_requirements_audit_cycle_id_fkey"
            columns: ["audit_cycle_id"]
            isOneToOne: false
            referencedRelation: "audit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_requirements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_requirements_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_results: {
        Row: {
          audit_submission_id: string
          correction_window_end: string | null
          correction_window_start: string | null
          corrections_submitted: boolean
          created_at: string
          created_by: string | null
          final_remarks: string | null
          final_result: Database["public"]["Enums"]["audit_result_enum"] | null
          finalized_at: string | null
          finalized_by: string | null
          id: string
          initial_released_at: string | null
          initial_released_by: string | null
          initial_remarks: string | null
          initial_result:
            | Database["public"]["Enums"]["audit_result_enum"]
            | null
          initial_reviewed_at: string | null
          initial_reviewed_by: string | null
          is_released: boolean
          released_at: string | null
          released_by: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audit_submission_id: string
          correction_window_end?: string | null
          correction_window_start?: string | null
          corrections_submitted?: boolean
          created_at?: string
          created_by?: string | null
          final_remarks?: string | null
          final_result?: Database["public"]["Enums"]["audit_result_enum"] | null
          finalized_at?: string | null
          finalized_by?: string | null
          id?: string
          initial_released_at?: string | null
          initial_released_by?: string | null
          initial_remarks?: string | null
          initial_result?:
            | Database["public"]["Enums"]["audit_result_enum"]
            | null
          initial_reviewed_at?: string | null
          initial_reviewed_by?: string | null
          is_released?: boolean
          released_at?: string | null
          released_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audit_submission_id?: string
          correction_window_end?: string | null
          correction_window_start?: string | null
          corrections_submitted?: boolean
          created_at?: string
          created_by?: string | null
          final_remarks?: string | null
          final_result?: Database["public"]["Enums"]["audit_result_enum"] | null
          finalized_at?: string | null
          finalized_by?: string | null
          id?: string
          initial_released_at?: string | null
          initial_released_by?: string | null
          initial_remarks?: string | null
          initial_result?:
            | Database["public"]["Enums"]["audit_result_enum"]
            | null
          initial_reviewed_at?: string | null
          initial_reviewed_by?: string | null
          is_released?: boolean
          released_at?: string | null
          released_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_results_audit_submission_id_fkey"
            columns: ["audit_submission_id"]
            isOneToOne: true
            referencedRelation: "audit_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_results_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_results_finalized_by_fkey"
            columns: ["finalized_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_results_initial_released_by_fkey"
            columns: ["initial_released_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_results_initial_reviewed_by_fkey"
            columns: ["initial_reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_results_released_by_fkey"
            columns: ["released_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_results_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_submission_versions: {
        Row: {
          answers: Json
          audit_submission_id: string
          id: string
          submitted_at: string
          submitted_by: string | null
          version_number: number
        }
        Insert: {
          answers?: Json
          audit_submission_id: string
          id?: string
          submitted_at?: string
          submitted_by?: string | null
          version_number: number
        }
        Update: {
          answers?: Json
          audit_submission_id?: string
          id?: string
          submitted_at?: string
          submitted_by?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "audit_submission_versions_audit_submission_id_fkey"
            columns: ["audit_submission_id"]
            isOneToOne: false
            referencedRelation: "audit_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_submission_versions_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_submissions: {
        Row: {
          audit_cycle_id: string
          created_at: string
          created_by: string | null
          current_version_id: string | null
          department_id: string
          id: string
          status: Database["public"]["Enums"]["audit_submission_status_enum"]
          team_leader_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          audit_cycle_id: string
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          department_id: string
          id?: string
          status?: Database["public"]["Enums"]["audit_submission_status_enum"]
          team_leader_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audit_cycle_id?: string
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          department_id?: string
          id?: string
          status?: Database["public"]["Enums"]["audit_submission_status_enum"]
          team_leader_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_submissions_audit_cycle_id_fkey"
            columns: ["audit_cycle_id"]
            isOneToOne: false
            referencedRelation: "audit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_submissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_submissions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_submissions_team_leader_id_fkey"
            columns: ["team_leader_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_submissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_audit_submissions_current_version"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "audit_submission_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          event_date: string
          event_time: string | null
          form_link: string | null
          id: string
          location_detail: string | null
          mode: string
          pdp_category_id: string | null
          pdp_subcategory_id: string | null
          remind_before_minutes: number | null
          title: string
          updated_at: string
          updated_by: string | null
          visibility: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_date: string
          event_time?: string | null
          form_link?: string | null
          id?: string
          location_detail?: string | null
          mode: string
          pdp_category_id?: string | null
          pdp_subcategory_id?: string | null
          remind_before_minutes?: number | null
          title: string
          updated_at?: string
          updated_by?: string | null
          visibility: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_date?: string
          event_time?: string | null
          form_link?: string | null
          id?: string
          location_detail?: string | null
          mode?: string
          pdp_category_id?: string | null
          pdp_subcategory_id?: string | null
          remind_before_minutes?: number | null
          title?: string
          updated_at?: string
          updated_by?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          created_by: string | null
          department_type: Database["public"]["Enums"]["department_category"]
          id: string
          is_active: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_type?: Database["public"]["Enums"]["department_category"]
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_type?: Database["public"]["Enums"]["department_category"]
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_departments_created_by"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_departments_updated_by"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      engagement_attendance: {
        Row: {
          created_at: string
          created_by: string | null
          engagement_meeting_id: string
          id: string
          status: Database["public"]["Enums"]["meeting_attendance_status_enum"]
          team_member_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          engagement_meeting_id: string
          id?: string
          status?: Database["public"]["Enums"]["meeting_attendance_status_enum"]
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          engagement_meeting_id?: string
          id?: string
          status?: Database["public"]["Enums"]["meeting_attendance_status_enum"]
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "engagement_attendance_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_attendance_engagement_meeting_id_fkey"
            columns: ["engagement_meeting_id"]
            isOneToOne: false
            referencedRelation: "engagement_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_attendance_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_attendance_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      engagement_meeting_screenshots: {
        Row: {
          created_at: string
          created_by: string | null
          engagement_meeting_id: string
          file_order: number
          file_url: string
          id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          engagement_meeting_id: string
          file_order?: number
          file_url: string
          id?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          engagement_meeting_id?: string
          file_order?: number
          file_url?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "engagement_meeting_screenshots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_meeting_screenshots_engagement_meeting_id_fkey"
            columns: ["engagement_meeting_id"]
            isOneToOne: false
            referencedRelation: "engagement_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      engagement_meetings: {
        Row: {
          agenda: string | null
          agenda_image_url: string | null
          created_at: string
          created_by: string | null
          engagement_type: string | null
          id: string
          meeting_date: string
          meeting_time: string | null
          mom_url: string | null
          presentation_url: string | null
          qualitative_feedback: string | null
          synergy_team_id: string | null
          synergy_user_id: string | null
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          agenda?: string | null
          agenda_image_url?: string | null
          created_at?: string
          created_by?: string | null
          engagement_type?: string | null
          id?: string
          meeting_date: string
          meeting_time?: string | null
          mom_url?: string | null
          presentation_url?: string | null
          qualitative_feedback?: string | null
          synergy_team_id?: string | null
          synergy_user_id?: string | null
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agenda?: string | null
          agenda_image_url?: string | null
          created_at?: string
          created_by?: string | null
          engagement_type?: string | null
          id?: string
          meeting_date?: string
          meeting_time?: string | null
          mom_url?: string | null
          presentation_url?: string | null
          qualitative_feedback?: string | null
          synergy_team_id?: string | null
          synergy_user_id?: string | null
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "engagement_meetings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_meetings_synergy_user_id_fkey"
            columns: ["synergy_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_meetings_synergy_team_id_fkey"
            columns: ["synergy_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_meetings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engagement_meetings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendance: {
        Row: {
          answers: Json
          calendar_event_id: string
          created_at: string
          id: string
          is_attending: boolean
          marked_by: string
          reason: string | null
          team_member_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          answers?: Json
          calendar_event_id: string
          created_at?: string
          id?: string
          is_attending: boolean
          marked_by: string
          reason?: string | null
          team_member_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          answers?: Json
          calendar_event_id?: string
          created_at?: string
          id?: string
          is_attending?: boolean
          marked_by?: string
          reason?: string | null
          team_member_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_attendance_calendar_event_id_fkey"
            columns: ["calendar_event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendance_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendance_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendance_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      event_questions: {
        Row: {
          calendar_event_id: string
          created_at: string
          id: string
          question_order: number
          question_text: string
        }
        Insert: {
          calendar_event_id: string
          created_at?: string
          id?: string
          question_order?: number
          question_text: string
        }
        Update: {
          calendar_event_id?: string
          created_at?: string
          id?: string
          question_order?: number
          question_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_questions_calendar_event_id_fkey"
            columns: ["calendar_event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      file_uploads: {
        Row: {
          bucket: string
          created_at: string
          id: string
          is_active: boolean
          mime_type: string | null
          module: string | null
          original_filename: string
          record_id: string | null
          size_bytes: number | null
          storage_path: string
          updated_at: string
          updated_by: string | null
          uploaded_by: string | null
        }
        Insert: {
          bucket: string
          created_at?: string
          id?: string
          is_active?: boolean
          mime_type?: string | null
          module?: string | null
          original_filename: string
          record_id?: string | null
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
          updated_by?: string | null
          uploaded_by?: string | null
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: string
          is_active?: boolean
          mime_type?: string | null
          module?: string | null
          original_filename?: string
          record_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
          updated_by?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "file_uploads_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "file_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      game_players: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          member_id: string | null
          session_hash: string | null
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          member_id?: string | null
          session_hash?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          member_id?: string | null
          session_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "game_players_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      game_settings: {
        Row: {
          hide_from_leaderboards: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          hide_from_leaderboards?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          hide_from_leaderboards?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "game_players"
            referencedColumns: ["id"]
          },
        ]
      }
      game_plays: {
        Row: {
          completed_at: string | null
          created_at: string
          game: string
          id: string
          play_date: string
          seconds: number | null
          started_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          game: string
          id?: string
          play_date: string
          seconds?: number | null
          started_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          game?: string
          id?: string
          play_date?: string
          seconds?: number | null
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_plays_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gbm_attendees: {
        Row: {
          absence_reason: string | null
          id: string
          is_present: boolean
          meeting_id: string
          team_id: string | null
          team_member_id: string
        }
        Insert: {
          absence_reason?: string | null
          id?: string
          is_present?: boolean
          meeting_id: string
          team_id?: string | null
          team_member_id: string
        }
        Update: {
          absence_reason?: string | null
          id?: string
          is_present?: boolean
          meeting_id?: string
          team_id?: string | null
          team_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gbm_attendees_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "gbm_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gbm_attendees_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gbm_attendees_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      gbm_meeting_questions: {
        Row: {
          answer_type: Database["public"]["Enums"]["gbm_answer_type"]
          flag_no: boolean
          id: string
          meeting_id: string
          question_order: number
          question_text: string
          section: string
          source_question_id: string | null
        }
        Insert: {
          answer_type: Database["public"]["Enums"]["gbm_answer_type"]
          flag_no?: boolean
          id?: string
          meeting_id: string
          question_order: number
          question_text: string
          section: string
          source_question_id?: string | null
        }
        Update: {
          answer_type?: Database["public"]["Enums"]["gbm_answer_type"]
          flag_no?: boolean
          id?: string
          meeting_id?: string
          question_order?: number
          question_text?: string
          section?: string
          source_question_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gbm_meeting_questions_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "gbm_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gbm_meeting_questions_source_question_id_fkey"
            columns: ["source_question_id"]
            isOneToOne: false
            referencedRelation: "gbm_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      gbm_meetings: {
        Row: {
          ai_summary: Json | null
          ai_summary_generated_at: string | null
          ai_summary_model: string | null
          created_at: string
          created_by: string | null
          department_id: string
          finalized_at: string | null
          held_on: string
          id: string
          notes: string | null
          status: string
          title: string | null
          updated_at: string
        }
        Insert: {
          ai_summary?: Json | null
          ai_summary_generated_at?: string | null
          ai_summary_model?: string | null
          created_at?: string
          created_by?: string | null
          department_id: string
          finalized_at?: string | null
          held_on: string
          id?: string
          notes?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          ai_summary?: Json | null
          ai_summary_generated_at?: string | null
          ai_summary_model?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string
          finalized_at?: string | null
          held_on?: string
          id?: string
          notes?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gbm_meetings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gbm_meetings_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      gbm_settings: {
        Row: {
          ai_summary_enabled: boolean
          id: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ai_summary_enabled?: boolean
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_summary_enabled?: boolean
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gbm_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gbm_questions: {
        Row: {
          answer_type: Database["public"]["Enums"]["gbm_answer_type"]
          created_at: string
          created_by: string | null
          flag_no: boolean
          id: string
          is_active: boolean
          question_order: number
          question_text: string
          section: string
          updated_at: string
        }
        Insert: {
          answer_type: Database["public"]["Enums"]["gbm_answer_type"]
          created_at?: string
          created_by?: string | null
          flag_no?: boolean
          id?: string
          is_active?: boolean
          question_order: number
          question_text: string
          section: string
          updated_at?: string
        }
        Update: {
          answer_type?: Database["public"]["Enums"]["gbm_answer_type"]
          created_at?: string
          created_by?: string | null
          flag_no?: boolean
          id?: string
          is_active?: boolean
          question_order?: number
          question_text?: string
          section?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gbm_questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gbm_responses: {
        Row: {
          attendee_id: string
          id: string
          meeting_id: string
          meeting_question_id: string
          rating: number | null
          remarks: string | null
          text_answer: string | null
          updated_at: string
          updated_by: string | null
          yes_no: boolean | null
        }
        Insert: {
          attendee_id: string
          id?: string
          meeting_id: string
          meeting_question_id: string
          rating?: number | null
          remarks?: string | null
          text_answer?: string | null
          updated_at?: string
          updated_by?: string | null
          yes_no?: boolean | null
        }
        Update: {
          attendee_id?: string
          id?: string
          meeting_id?: string
          meeting_question_id?: string
          rating?: number | null
          remarks?: string | null
          text_answer?: string | null
          updated_at?: string
          updated_by?: string | null
          yes_no?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "gbm_responses_attendee_id_fkey"
            columns: ["attendee_id"]
            isOneToOne: false
            referencedRelation: "gbm_attendees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gbm_responses_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "gbm_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gbm_responses_meeting_question_id_fkey"
            columns: ["meeting_question_id"]
            isOneToOne: false
            referencedRelation: "gbm_meeting_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gbm_responses_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gcp_entries: {
        Row: {
          about: string | null
          additional_info: string | null
          created_at: string
          created_by: string | null
          department_id: string
          drive_link: string | null
          explanation: string | null
          gcp_date: string
          gcp_name: string
          id: string
          is_active: boolean
          problem: string | null
          submitted_by: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          about?: string | null
          additional_info?: string | null
          created_at?: string
          created_by?: string | null
          department_id: string
          drive_link?: string | null
          explanation?: string | null
          gcp_date?: string
          gcp_name: string
          id?: string
          is_active?: boolean
          problem?: string | null
          submitted_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          about?: string | null
          additional_info?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string
          drive_link?: string | null
          explanation?: string | null
          gcp_date?: string
          gcp_name?: string
          id?: string
          is_active?: boolean
          problem?: string | null
          submitted_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gcp_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gcp_entries_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gcp_entries_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gcp_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hierarchy: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string
          effective_from: string
          effective_to: string | null
          id: string
          reports_to_id: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id: string
          effective_from?: string
          effective_to?: string | null
          id?: string
          reports_to_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string
          effective_from?: string
          effective_to?: string | null
          id?: string
          reports_to_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hierarchy_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hierarchy_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hierarchy_reports_to_id_fkey"
            columns: ["reports_to_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hierarchy_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hierarchy_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ixp_tracking: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          interest: Database["public"]["Enums"]["ixp_interest_enum"]
          program_type: Database["public"]["Enums"]["ixp_program_enum"] | null
          team_member_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          interest?: Database["public"]["Enums"]["ixp_interest_enum"]
          program_type?: Database["public"]["Enums"]["ixp_program_enum"] | null
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          interest?: Database["public"]["Enums"]["ixp_interest_enum"]
          program_type?: Database["public"]["Enums"]["ixp_program_enum"] | null
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ixp_tracking_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ixp_tracking_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: true
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ixp_tracking_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      leadership_tracking: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          period: string
          remarks: string
          stage: number
          team_member_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          period: string
          remarks: string
          stage: number
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          period?: string
          remarks?: string
          stage?: number
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leadership_tracking_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leadership_tracking_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leadership_tracking_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      lec_implementation: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          is_completed: boolean
          lec_phase_id: string
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          lec_phase_id: string
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          lec_phase_id?: string
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lec_implementation_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lec_implementation_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lec_implementation_lec_phase_id_fkey"
            columns: ["lec_phase_id"]
            isOneToOne: false
            referencedRelation: "lec_phases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lec_implementation_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lec_implementation_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      lec_phases: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string
          id: string
          instructions: string | null
          is_active: boolean
          phase_name: string
          phase_order: number
          resources: string | null
          tl_gb_instructions: string | null
          updated_at: string
          updated_by: string | null
          vp_mb_instructions: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          phase_name: string
          phase_order?: number
          resources?: string | null
          tl_gb_instructions?: string | null
          updated_at?: string
          updated_by?: string | null
          vp_mb_instructions?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          phase_name?: string
          phase_order?: number
          resources?: string | null
          tl_gb_instructions?: string | null
          updated_at?: string
          updated_by?: string | null
          vp_mb_instructions?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lec_phases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lec_phases_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lec_phases_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      mafia_games: {
        Row: {
          code: string
          created_at: string
          host_id: string
          rev: number
          state: Json
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          host_id: string
          rev?: number
          state: Json
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          host_id?: string
          rev?: number
          state?: Json
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mafia_games_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "game_players"
            referencedColumns: ["id"]
          },
        ]
      }
      mafia_signals: {
        Row: {
          code: string
          created_at: string
          from_id: string
          id: number
          payload: Json
          to_id: string
        }
        Insert: {
          code: string
          created_at?: string
          from_id: string
          id?: never
          payload: Json
          to_id: string
        }
        Update: {
          code?: string
          created_at?: string
          from_id?: string
          id?: never
          payload?: Json
          to_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mafia_signals_code_fkey"
            columns: ["code"]
            isOneToOne: false
            referencedRelation: "mafia_games"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "mafia_signals_from_id_fkey"
            columns: ["from_id"]
            isOneToOne: false
            referencedRelation: "game_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mafia_signals_to_id_fkey"
            columns: ["to_id"]
            isOneToOne: false
            referencedRelation: "game_players"
            referencedColumns: ["id"]
          },
        ]
      }
      term_reset_events: {
        Row: {
          actor_id: string
          actor_name: string | null
          created_at: string
          details: Json
          id: string
          kind: "data_export" | "files_export" | "reset"
        }
        Insert: {
          actor_id: string
          actor_name?: string | null
          created_at?: string
          details?: Json
          id?: string
          kind: "data_export" | "files_export" | "reset"
        }
        Update: {
          actor_id?: string
          actor_name?: string | null
          created_at?: string
          details?: Json
          id?: string
          kind?: "data_export" | "files_export" | "reset"
        }
        Relationships: []
      }
      mb_identity: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          mb_goals: string | null
          mb_name: string | null
          mb_picture_url: string | null
          mb_song: string | null
          mb_values: string | null
          mission: string | null
          updated_at: string
          updated_by: string | null
          vision: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          mb_goals?: string | null
          mb_name?: string | null
          mb_picture_url?: string | null
          mb_song?: string | null
          mb_values?: string | null
          mission?: string | null
          updated_at?: string
          updated_by?: string | null
          vision?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          mb_goals?: string | null
          mb_name?: string | null
          mb_picture_url?: string | null
          mb_song?: string | null
          mb_values?: string | null
          mission?: string | null
          updated_at?: string
          updated_by?: string | null
          vision?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mb_identity_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mb_identity_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_status: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          period: string
          remarks: string
          status: Database["public"]["Enums"]["membership_status_matrix_enum"]
          team_member_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          period: string
          remarks: string
          status?: Database["public"]["Enums"]["membership_status_matrix_enum"]
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          period?: string
          remarks?: string
          status?: Database["public"]["Enums"]["membership_status_matrix_enum"]
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "membership_status_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_status_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_status_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_submissions: {
        Row: {
          biggest_wins: string | null
          body: string | null
          category: string | null
          created_at: string
          created_by: string | null
          cta: string | null
          department_id: string | null
          highlights: string | null
          id: string
          issue_month: string | null
          one_word: string | null
          photo_paths: string[]
          submission_type: string
          tagline: string | null
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          biggest_wins?: string | null
          body?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          department_id?: string | null
          highlights?: string | null
          id?: string
          issue_month?: string | null
          one_word?: string | null
          photo_paths?: string[]
          submission_type: string
          tagline?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          biggest_wins?: string | null
          body?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          department_id?: string | null
          highlights?: string | null
          id?: string
          issue_month?: string | null
          one_word?: string | null
          photo_paths?: string[]
          submission_type?: string
          tagline?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_submissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_submissions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_submissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletters: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string
          id: string
          issue_month: string
          pdf_url: string
          thumbnail_url: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id: string
          id?: string
          issue_month: string
          pdf_url: string
          thumbnail_url: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string
          id?: string
          issue_month?: string
          pdf_url?: string
          thumbnail_url?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "newsletters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletters_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletters_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          created_by: string | null
          id: string
          is_read: boolean
          link_url: string | null
          read_at: string | null
          recipient_user_id: string
          title: string
        }
        Insert: {
          body?: string | null
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          created_by?: string | null
          id?: string
          is_read?: boolean
          link_url?: string | null
          read_at?: string | null
          recipient_user_id: string
          title: string
        }
        Update: {
          body?: string | null
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          created_by?: string | null
          id?: string
          is_read?: boolean
          link_url?: string | null
          read_at?: string | null
          recipient_user_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_categories: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_published: boolean
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_published?: boolean
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_published?: boolean
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdp_categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_categories_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_category_tribe_leaders: {
        Row: {
          category_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          category_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_category_tribe_leaders_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "pdp_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_category_tribe_leaders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_certificate_templates: {
        Row: {
          background_image_url: string
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          name_bold: boolean
          name_color: string
          name_font_family: string
          name_font_size: number
          name_italic: boolean
          name_x: number
          name_y: number
          page_height: number
          page_width: number
          pdp_title_bold: boolean
          pdp_title_color: string
          pdp_title_font_family: string
          pdp_title_font_size: number
          pdp_title_italic: boolean
          pdp_title_x: number
          pdp_title_y: number
          title: string
        }
        Insert: {
          background_image_url: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          name_bold?: boolean
          name_color?: string
          name_font_family?: string
          name_font_size?: number
          name_italic?: boolean
          name_x?: number
          name_y?: number
          page_height?: number
          page_width?: number
          pdp_title_bold?: boolean
          pdp_title_color?: string
          pdp_title_font_family?: string
          pdp_title_font_size?: number
          pdp_title_italic?: boolean
          pdp_title_x?: number
          pdp_title_y?: number
          title: string
        }
        Update: {
          background_image_url?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          name_bold?: boolean
          name_color?: string
          name_font_family?: string
          name_font_size?: number
          name_italic?: boolean
          name_x?: number
          name_y?: number
          page_height?: number
          page_width?: number
          pdp_title_bold?: boolean
          pdp_title_color?: string
          pdp_title_font_family?: string
          pdp_title_font_size?: number
          pdp_title_italic?: boolean
          pdp_title_x?: number
          pdp_title_y?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_certificate_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_checkin_question_assignments: {
        Row: {
          question_id: string
          team_member_id: string
        }
        Insert: {
          question_id: string
          team_member_id: string
        }
        Update: {
          question_id?: string
          team_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_checkin_question_assignments_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "pdp_checkin_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_checkin_question_assignments_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_checkin_questions: {
        Row: {
          created_at: string
          help_text: string | null
          id: string
          is_published: boolean
          question_order: number
          question_text: string
          subcategory_id: string
        }
        Insert: {
          created_at?: string
          help_text?: string | null
          id?: string
          is_published?: boolean
          question_order?: number
          question_text: string
          subcategory_id: string
        }
        Update: {
          created_at?: string
          help_text?: string | null
          id?: string
          is_published?: boolean
          question_order?: number
          question_text?: string
          subcategory_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_checkin_questions_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "pdp_subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_checkin_submissions: {
        Row: {
          answers: Json
          enrollment_id: string
          id: string
          submitted_at: string
        }
        Insert: {
          answers?: Json
          enrollment_id: string
          id?: string
          submitted_at?: string
        }
        Update: {
          answers?: Json
          enrollment_id?: string
          id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_checkin_submissions_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "pdp_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_enrollments: {
        Row: {
          certificate_issued_at: string | null
          certificate_url: string | null
          claimed_at: string
          id: string
          quiz_max_score: number | null
          quiz_passed_at: string | null
          quiz_score: number | null
          status: string
          subcategory_id: string
          team_member_id: string
          whatsapp_group_joined: boolean
          withdrawn_at: string | null
        }
        Insert: {
          certificate_issued_at?: string | null
          certificate_url?: string | null
          claimed_at?: string
          id?: string
          quiz_max_score?: number | null
          quiz_passed_at?: string | null
          quiz_score?: number | null
          status?: string
          subcategory_id: string
          team_member_id: string
          whatsapp_group_joined?: boolean
          withdrawn_at?: string | null
        }
        Update: {
          certificate_issued_at?: string | null
          certificate_url?: string | null
          claimed_at?: string
          id?: string
          quiz_max_score?: number | null
          quiz_passed_at?: string | null
          quiz_score?: number | null
          status?: string
          subcategory_id?: string
          team_member_id?: string
          whatsapp_group_joined?: boolean
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdp_enrollments_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "pdp_subcategories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_enrollments_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_quiz_attempts: {
        Row: {
          answers: Json
          attempt_number: number
          enrollment_id: string
          id: string
          max_score: number
          passed: boolean
          quiz_id: string
          score: number
          submitted_at: string
        }
        Insert: {
          answers?: Json
          attempt_number: number
          enrollment_id: string
          id?: string
          max_score: number
          passed: boolean
          quiz_id: string
          score: number
          submitted_at?: string
        }
        Update: {
          answers?: Json
          attempt_number?: number
          enrollment_id?: string
          id?: string
          max_score?: number
          passed?: boolean
          quiz_id?: string
          score?: number
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_quiz_attempts_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "pdp_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "pdp_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_quiz_question_assignments: {
        Row: {
          question_id: string
          team_member_id: string
        }
        Insert: {
          question_id: string
          team_member_id: string
        }
        Update: {
          question_id?: string
          team_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_quiz_question_assignments_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "pdp_quiz_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_quiz_question_assignments_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_quiz_questions: {
        Row: {
          created_at: string
          id: string
          is_published: boolean
          options: Json
          points: number
          question_order: number
          question_text: string
          question_type: string
          quiz_id: string
          subcategory_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_published?: boolean
          options?: Json
          points?: number
          question_order?: number
          question_text: string
          question_type: string
          quiz_id: string
          subcategory_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_published?: boolean
          options?: Json
          points?: number
          question_order?: number
          question_text?: string
          question_type?: string
          quiz_id?: string
          subcategory_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "pdp_quizzes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_quiz_questions_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "pdp_subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_quizzes: {
        Row: {
          allow_retakes: boolean
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          id: string
          is_timed: boolean
          quiz_order: number
          starts_at: string | null
          subcategory_id: string
          title: string
          updated_at: string
        }
        Insert: {
          allow_retakes?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          is_timed?: boolean
          quiz_order?: number
          starts_at?: string | null
          subcategory_id: string
          title: string
          updated_at?: string
        }
        Update: {
          allow_retakes?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          is_timed?: boolean
          quiz_order?: number
          starts_at?: string | null
          subcategory_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_quizzes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_quizzes_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "pdp_subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_resources: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          file_key: string | null
          id: string
          resource_type: string
          subcategory_id: string
          title: string
          url: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          file_key?: string | null
          id?: string
          resource_type?: string
          subcategory_id: string
          title: string
          url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          file_key?: string | null
          id?: string
          resource_type?: string
          subcategory_id?: string
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdp_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_resources_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "pdp_subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_session_attendance: {
        Row: {
          calendar_event_id: string
          marked_by: string | null
          remarks: string | null
          status: string
          team_member_id: string
          updated_at: string
        }
        Insert: {
          calendar_event_id: string
          marked_by?: string | null
          remarks?: string | null
          status: string
          team_member_id: string
          updated_at?: string
        }
        Update: {
          calendar_event_id?: string
          marked_by?: string | null
          remarks?: string | null
          status?: string
          team_member_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_session_attendance_calendar_event_id_fkey"
            columns: ["calendar_event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_session_attendance_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_settings: {
        Row: {
          id: number
          slot_claiming_enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: number
          slot_claiming_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: number
          slot_claiming_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdp_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_subcategories: {
        Row: {
          category_id: string
          certificate_template_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_published: boolean
          pass_threshold_pct: number
          slots: number
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category_id: string
          certificate_template_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_published?: boolean
          pass_threshold_pct?: number
          slots: number
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_id?: string
          certificate_template_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_published?: boolean
          pass_threshold_pct?: number
          slots?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdp_subcategories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "pdp_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_subcategories_certificate_template_id_fkey"
            columns: ["certificate_template_id"]
            isOneToOne: false
            referencedRelation: "pdp_certificate_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_subcategories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_subcategories_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_subcategory_tribe_leaders: {
        Row: {
          created_at: string
          subcategory_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          subcategory_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          subcategory_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_subcategory_tribe_leaders_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "pdp_subcategories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_subcategory_tribe_leaders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_task_assignments: {
        Row: {
          task_id: string
          team_member_id: string
        }
        Insert: {
          task_id: string
          team_member_id: string
        }
        Update: {
          task_id?: string
          team_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_task_assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "pdp_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_task_assignments_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_task_submissions: {
        Row: {
          enrollment_id: string
          id: string
          note: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
          task_id: string
        }
        Insert: {
          enrollment_id: string
          id?: string
          note?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status: string
          submitted_at?: string
          task_id: string
        }
        Update: {
          enrollment_id?: string
          id?: string
          note?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_task_submissions_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "pdp_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_task_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_task_submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "pdp_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      pdp_tasks: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_published: boolean
          subcategory_id: string
          task_order: number
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_published?: boolean
          subcategory_id: string
          task_order?: number
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_published?: boolean
          subcategory_id?: string
          task_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdp_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdp_tasks_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "pdp_subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      peer_questions: {
        Row: {
          choices: Json | null
          created_at: string
          created_by: string | null
          helper_text: string | null
          id: string
          is_active: boolean
          is_required: boolean
          question_order: number
          question_text: string
          question_type: Database["public"]["Enums"]["peer_question_type_enum"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          choices?: Json | null
          created_at?: string
          created_by?: string | null
          helper_text?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          question_order?: number
          question_text: string
          question_type?: Database["public"]["Enums"]["peer_question_type_enum"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          choices?: Json | null
          created_at?: string
          created_by?: string | null
          helper_text?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          question_order?: number
          question_text?: string
          question_type?: Database["public"]["Enums"]["peer_question_type_enum"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "peer_questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peer_questions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      peer_responses: {
        Row: {
          answers: Json
          created_at: string
          id: string
          is_anonymous: boolean
          is_public: boolean
          nominator_email: string | null
          nominator_name: string
          team_member_id: string | null
          user_id: string | null
        }
        Insert: {
          answers?: Json
          created_at?: string
          id?: string
          is_anonymous?: boolean
          is_public?: boolean
          nominator_email?: string | null
          nominator_name: string
          team_member_id?: string | null
          user_id?: string | null
        }
        Update: {
          answers?: Json
          created_at?: string
          id?: string
          is_anonymous?: boolean
          is_public?: boolean
          nominator_email?: string | null
          nominator_name?: string
          team_member_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "peer_responses_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peer_responses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_parameters: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string
          id: string
          is_active: boolean
          parameter_name: string
          team_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id: string
          id?: string
          is_active?: boolean
          parameter_name: string
          team_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string
          id?: string
          is_active?: boolean
          parameter_name?: string
          team_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_parameters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_parameters_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_parameters_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_parameters_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_records: {
        Row: {
          achieved: number | null
          created_at: string
          created_by: string | null
          id: string
          parameter_id: string
          target: number | null
          team_member_id: string
          updated_at: string
          updated_by: string | null
          week_start_date: string
        }
        Insert: {
          achieved?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          parameter_id: string
          target?: number | null
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
          week_start_date: string
        }
        Update: {
          achieved?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          parameter_id?: string
          target?: number | null
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_records_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_records_parameter_id_fkey"
            columns: ["parameter_id"]
            isOneToOne: false
            referencedRelation: "performance_parameters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_records_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_records_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_week_comments: {
        Row: {
          comment: string
          created_at: string
          created_by: string | null
          id: string
          team_member_id: string
          updated_at: string
          updated_by: string | null
          visible_to_member: boolean
          week_start_date: string
        }
        Insert: {
          comment: string
          created_at?: string
          created_by?: string | null
          id?: string
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
          visible_to_member?: boolean
          week_start_date: string
        }
        Update: {
          comment?: string
          created_at?: string
          created_by?: string | null
          id?: string
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
          visible_to_member?: boolean
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_week_comments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_week_comments_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_week_comments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_details: {
        Row: {
          alternate_email: string | null
          area_of_study: string | null
          birth_date: string | null
          college: string | null
          conferences_attended: string | null
          countries_visited: string | null
          created_at: string
          created_by: string | null
          exchange: string | null
          extra: Json
          id: string
          instagram: string | null
          nickname: string | null
          previous_department: string | null
          previous_role: string | null
          recruitment_cycle: string | null
          team_member_id: string | null
          tshirt_size: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
          year_of_studies: string | null
        }
        Insert: {
          alternate_email?: string | null
          area_of_study?: string | null
          birth_date?: string | null
          college?: string | null
          conferences_attended?: string | null
          countries_visited?: string | null
          created_at?: string
          created_by?: string | null
          exchange?: string | null
          extra?: Json
          id?: string
          instagram?: string | null
          nickname?: string | null
          previous_department?: string | null
          previous_role?: string | null
          recruitment_cycle?: string | null
          team_member_id?: string | null
          tshirt_size?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          year_of_studies?: string | null
        }
        Update: {
          alternate_email?: string | null
          area_of_study?: string | null
          birth_date?: string | null
          college?: string | null
          conferences_attended?: string | null
          countries_visited?: string | null
          created_at?: string
          created_by?: string | null
          exchange?: string | null
          extra?: Json
          id?: string
          instagram?: string | null
          nickname?: string | null
          previous_department?: string | null
          previous_role?: string | null
          recruitment_cycle?: string | null
          team_member_id?: string | null
          tshirt_size?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          year_of_studies?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "personal_details_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_details_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_details_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_pdps: {
        Row: {
          action_steps: string | null
          completion_percentage: number
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          is_custom: boolean
          pdp_name: string
          status: Database["public"]["Enums"]["pdp_status_enum"]
          target_date: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          action_steps?: string | null
          completion_percentage?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_custom?: boolean
          pdp_name: string
          status?: Database["public"]["Enums"]["pdp_status_enum"]
          target_date?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          action_steps?: string | null
          completion_percentage?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_custom?: boolean
          pdp_name?: string
          status?: Database["public"]["Enums"]["pdp_status_enum"]
          target_date?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_pdps_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_pdps_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_pdps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      runner_runs: {
        Row: {
          finished_at: string | null
          id: string
          score: number | null
          started_at: string
          user_id: string
        }
        Insert: {
          finished_at?: string | null
          id?: string
          score?: number | null
          started_at?: string
          user_id: string
        }
        Update: {
          finished_at?: string | null
          id?: string
          score?: number | null
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "runner_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "game_players"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_entries: {
        Row: {
          awarded_by: string
          batch_id: string
          created_at: string
          created_by: string | null
          id: string
          metric_parameter_id: string | null
          multiplier: number
          note: string | null
          period: string
          photo_url: string | null
          points: number
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["reward_entry_status_enum"]
          task_id: string | null
          task_label: string | null
          team_member_id: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        Insert: {
          awarded_by: string
          batch_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          metric_parameter_id?: string | null
          multiplier?: number
          note?: string | null
          period: string
          photo_url?: string | null
          points: number
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["reward_entry_status_enum"]
          task_id?: string | null
          task_label?: string | null
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          awarded_by?: string
          batch_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          metric_parameter_id?: string | null
          multiplier?: number
          note?: string | null
          period?: string
          photo_url?: string | null
          points?: number
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["reward_entry_status_enum"]
          task_id?: string | null
          task_label?: string | null
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reward_entries_awarded_by_fkey"
            columns: ["awarded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_entries_category_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "reward_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_entries_metric_parameter_id_fkey"
            columns: ["metric_parameter_id"]
            isOneToOne: false
            referencedRelation: "rnr_metric_parameters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_entries_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_entries_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_task_categories: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reward_task_categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_task_categories_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_tasks: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          points_value: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          points_value: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          points_value?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reward_categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_categories_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_tasks_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "reward_task_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      report_settings: {
        Row: {
          id: number
          sm_team_report_enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: number
          sm_team_report_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: number
          sm_team_report_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards_settings: {
        Row: {
          id: boolean
          standings_public: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: boolean
          standings_public?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          standings_public?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rewards_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_extra_details: {
        Row: {
          details: Json
          id: string
          imported_at: string
          imported_by: string | null
          source: string | null
          team_member_id: string | null
          user_id: string | null
        }
        Insert: {
          details?: Json
          id?: string
          imported_at?: string
          imported_by?: string | null
          source?: string | null
          team_member_id?: string | null
          user_id?: string | null
        }
        Update: {
          details?: Json
          id?: string
          imported_at?: string
          imported_by?: string | null
          source?: string | null
          team_member_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_extra_details_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_extra_details_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: true
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_extra_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_sensitive_details: {
        Row: {
          details: Json
          id: string
          imported_at: string
          imported_by: string | null
          source: string | null
          team_member_id: string | null
          user_id: string | null
        }
        Insert: {
          details?: Json
          id?: string
          imported_at?: string
          imported_by?: string | null
          source?: string | null
          team_member_id?: string | null
          user_id?: string | null
        }
        Update: {
          details?: Json
          id?: string
          imported_at?: string
          imported_by?: string | null
          source?: string | null
          team_member_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_sensitive_details_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_sensitive_details_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: true
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_sensitive_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      rnr_metric_parameters: {
        Row: {
          bands: Json
          created_at: string
          created_by: string | null
          id: string
          max_points: number
          name: string
          parameter_order: number
          source_note: string | null
          tab_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          bands?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          max_points: number
          name: string
          parameter_order?: number
          source_note?: string | null
          tab_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bands?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          max_points?: number
          name?: string
          parameter_order?: number
          source_note?: string | null
          tab_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rnr_metric_parameters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rnr_metric_parameters_tab_id_fkey"
            columns: ["tab_id"]
            isOneToOne: false
            referencedRelation: "rnr_metric_tabs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rnr_metric_parameters_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      rnr_metric_tabs: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          label: string
          tab_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          tab_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          tab_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rnr_metric_tabs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rnr_metric_tabs_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_point_entries: {
        Row: {
          awarded_on: string
          created_at: string
          created_by: string | null
          id: string
          label: string
          note: string | null
          points: number
          rule_id: string | null
          team_id: string
          team_member_id: string
        }
        Insert: {
          awarded_on?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          note?: string | null
          points: number
          rule_id?: string | null
          team_id: string
          team_member_id: string
        }
        Update: {
          awarded_on?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          note?: string | null
          points?: number
          rule_id?: string | null
          team_id?: string
          team_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_point_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_point_entries_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "sm_point_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_point_entries_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_point_entries_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_point_rules: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          points: number
          team_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          points: number
          team_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          points?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_point_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_point_rules_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_tasks: {
        Row: {
          assigned_by: string | null
          created_at: string
          created_by: string | null
          id: string
          is_completed: boolean
          period_date: string
          period_type: string
          senior_manager_id: string
          task_text: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          period_date?: string
          period_type?: string
          senior_manager_id: string
          task_text: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          period_date?: string
          period_type?: string
          senior_manager_id?: string
          task_text?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sm_tasks_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_tasks_senior_manager_id_fkey"
            columns: ["senior_manager_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_tasks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_tva_records: {
        Row: {
          achieved: number | null
          assigned_by: string | null
          created_at: string
          created_by: string | null
          id: string
          parameter_name: string
          period_date: string
          period_type: string
          senior_manager_id: string
          target: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          achieved?: number | null
          assigned_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          parameter_name: string
          period_date: string
          period_type?: string
          senior_manager_id: string
          target?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          achieved?: number | null
          assigned_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          parameter_name?: string
          period_date?: string
          period_type?: string
          senior_manager_id?: string
          target?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sm_tva_records_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_tva_records_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_tva_records_senior_manager_id_fkey"
            columns: ["senior_manager_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_tva_records_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      strikes: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          issued_by: string | null
          reason: string
          team_member_id: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          issued_by?: string | null
          reason: string
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          issued_by?: string | null
          reason?: string
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "strikes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strikes_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strikes_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strikes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strikes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_building: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          mission: string | null
          team_goals: string | null
          team_id: string
          team_name: string | null
          team_picture_url: string | null
          team_song: string | null
          team_values: string | null
          updated_at: string
          updated_by: string | null
          vision: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          mission?: string | null
          team_goals?: string | null
          team_id: string
          team_name?: string | null
          team_picture_url?: string | null
          team_song?: string | null
          team_values?: string | null
          updated_at?: string
          updated_by?: string | null
          vision?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          mission?: string | null
          team_goals?: string | null
          team_id?: string
          team_name?: string | null
          team_picture_url?: string | null
          team_song?: string | null
          team_values?: string | null
          updated_at?: string
          updated_by?: string | null
          vision?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_building_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_building_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_building_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          exclude_from_growth: boolean
          full_name: string
          id: string
          is_active: boolean
          joined_at: string
          left_at: string | null
          membership_status: Database["public"]["Enums"]["membership_status_enum"]
          phone: string | null
          separation_type:
            | Database["public"]["Enums"]["separation_type_enum"]
            | null
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          exclude_from_growth?: boolean
          full_name: string
          id?: string
          is_active?: boolean
          joined_at?: string
          left_at?: string | null
          membership_status?: Database["public"]["Enums"]["membership_status_enum"]
          phone?: string | null
          separation_type?:
            | Database["public"]["Enums"]["separation_type_enum"]
            | null
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          exclude_from_growth?: boolean
          full_name?: string
          id?: string
          is_active?: boolean
          joined_at?: string
          left_at?: string | null
          membership_status?: Database["public"]["Enums"]["membership_status_enum"]
          phone?: string | null
          separation_type?:
            | Database["public"]["Enums"]["separation_type_enum"]
            | null
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_members_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_pdp_action_steps: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_completed: boolean
          kpi: string | null
          measure_of_success: string | null
          step_order: number
          step_text: string
          team_pdp_quarter_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          kpi?: string | null
          measure_of_success?: string | null
          step_order?: number
          step_text: string
          team_pdp_quarter_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          kpi?: string | null
          measure_of_success?: string | null
          step_order?: number
          step_text?: string
          team_pdp_quarter_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_pdp_action_steps_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pdp_action_steps_team_pdp_quarter_id_fkey"
            columns: ["team_pdp_quarter_id"]
            isOneToOne: false
            referencedRelation: "team_pdp_quarters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pdp_action_steps_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_pdp_quarters: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          progress_notes: string | null
          quarter: number
          team_pdp_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          progress_notes?: string | null
          quarter: number
          team_pdp_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          progress_notes?: string | null
          quarter?: number
          team_pdp_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_pdp_quarters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pdp_quarters_team_pdp_id_fkey"
            columns: ["team_pdp_id"]
            isOneToOne: false
            referencedRelation: "team_pdps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pdp_quarters_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      team_pdps: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_custom: boolean
          pdp_name: string
          team_member_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_custom?: boolean
          pdp_name: string
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_custom?: boolean
          pdp_name?: string
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_pdps_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pdps_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pdps_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string
          id: string
          is_active: boolean
          name: string | null
          team_leader_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id: string
          id?: string
          is_active?: boolean
          name?: string | null
          team_leader_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string
          id?: string
          is_active?: boolean
          name?: string | null
          team_leader_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_team_leader_id_fkey"
            columns: ["team_leader_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_departments: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_departments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_departments_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_departments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string | null
          department_id: string | null
          email: string
          exclude_from_growth: boolean
          full_name: string
          id: string
          is_active: boolean
          left_at: string | null
          must_change_password: boolean
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          separation_type:
            | Database["public"]["Enums"]["separation_type_enum"]
            | null
          team_member_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          email: string
          exclude_from_growth?: boolean
          full_name: string
          id: string
          is_active?: boolean
          left_at?: string | null
          must_change_password?: boolean
          phone?: string | null
          role: Database["public"]["Enums"]["user_role"]
          separation_type?:
            | Database["public"]["Enums"]["separation_type_enum"]
            | null
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          email?: string
          exclude_from_growth?: boolean
          full_name?: string
          id?: string
          is_active?: boolean
          left_at?: string | null
          must_change_password?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          separation_type?:
            | Database["public"]["Enums"]["separation_type_enum"]
            | null
          team_member_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "users_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: true
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_tasks: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_completed: boolean
          task_order: number
          task_text: string
          team_member_id: string
          updated_at: string
          updated_by: string | null
          week_start_date: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          task_order?: number
          task_text: string
          team_member_id: string
          updated_at?: string
          updated_by?: string | null
          week_start_date: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_completed?: boolean
          task_order?: number
          task_text?: string
          team_member_id?: string
          updated_at?: string
          updated_by?: string | null
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_tasks_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_tasks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      export_cascade_related: {
        Args: { p_id: string; p_table: string }
        Returns: Json
      }
      aiesecdle_word_for: { Args: { p_date: string }; Returns: string }
      my_application_audience_ids: { Args: never; Returns: string[] }
      my_application_outcomes: {
        Args: never
        Returns: {
          application_id: string
          decided_at: string
          outcome: string
          submission_id: string
        }[]
      }
      runner_bests: {
        Args: { p_guest?: boolean; p_since: string | null }
        Returns: { achieved_at: string; best: number; user_id: string }[]
      }
      tea_export_tables: { Args: never; Returns: { table_name: string; row_count: number }[] }
      tea_export_table: { Args: { p_table: string }; Returns: Json }
      tea_storage_objects: { Args: never; Returns: { bucket_id: string; name: string; size: number }[] }
      tea_kept_text: { Args: never; Returns: string }
      tea_new_term_reset: { Args: { p_actor: string; p_keep_templates: boolean }; Returns: Json }
    }
    Enums: {
      application_audience_type_enum:
        | "everyone"
        | "specific_people"
        | "department"
        | "department_senior_managers"
        | "department_junior_managers"
        | "all_senior_managers"
        | "all_junior_managers"
      application_question_type_enum:
        | "short_answer"
        | "long_answer"
        | "single_choice"
        | "multiple_select"
        | "dropdown"
        | "rating"
        | "date"
        | "file_upload"
      attendance_status_enum: "present" | "absent" | "excused"
      audit_cycle_status_enum: "draft" | "active" | "closed"
      audit_question_type_enum:
        | "short_answer"
        | "long_answer"
        | "number"
        | "dropdown"
        | "multiple_choice"
        | "checkbox"
        | "file_upload"
      audit_result_enum: "pass" | "fail"
      audit_submission_status_enum:
        | "not_submitted"
        | "submitted"
        | "correction_required"
        | "resubmitted"
      department_category: "front_office" | "back_office" | "people_management"
      gbm_answer_type: "rating_1_10" | "rating_0_10" | "yes_no" | "text"
      ixp_interest_enum: "yes" | "maybe" | "no"
      ixp_program_enum: "ogv" | "ogt"
      meeting_attendance_status_enum:
        | "present"
        | "late"
        | "excused_absence"
        | "unexcused_absence"
      membership_status_enum: "active" | "inactive" | "alumni" | "on_leave"
      membership_status_matrix_enum: "hehp" | "help" | "lehp" | "lelp" | "na"
      notification_channel: "in_app" | "email"
      pdp_status_enum: "not_started" | "ongoing" | "completed" | "on_hold"
      peer_question_type_enum: "short_text" | "textarea" | "choice"
      reward_entry_status_enum: "pending" | "approved" | "rejected"
      separation_type_enum: "resigned" | "terminated"
      user_role:
        | "administrator"
        | "lcp"
        | "vice_president"
        | "pm_manager"
        | "senior_manager"
        | "junior_manager"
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
      application_audience_type_enum: [
        "everyone",
        "specific_people",
        "department",
        "department_senior_managers",
        "department_junior_managers",
        "all_senior_managers",
        "all_junior_managers",
      ],
      application_question_type_enum: [
        "short_answer",
        "long_answer",
        "single_choice",
        "multiple_select",
        "dropdown",
        "rating",
        "date",
        "file_upload",
      ],
      attendance_status_enum: ["present", "absent", "excused"],
      audit_cycle_status_enum: ["draft", "active", "closed"],
      audit_question_type_enum: [
        "short_answer",
        "long_answer",
        "number",
        "dropdown",
        "multiple_choice",
        "checkbox",
        "file_upload",
      ],
      audit_result_enum: ["pass", "fail"],
      audit_submission_status_enum: [
        "not_submitted",
        "submitted",
        "correction_required",
        "resubmitted",
      ],
      department_category: ["front_office", "back_office", "people_management"],
      gbm_answer_type: ["rating_1_10", "rating_0_10", "yes_no", "text"],
      ixp_interest_enum: ["yes", "maybe", "no"],
      ixp_program_enum: ["ogv", "ogt"],
      meeting_attendance_status_enum: [
        "present",
        "late",
        "excused_absence",
        "unexcused_absence",
      ],
      membership_status_enum: ["active", "inactive", "alumni", "on_leave"],
      membership_status_matrix_enum: ["hehp", "help", "lehp", "lelp", "na"],
      notification_channel: ["in_app", "email"],
      pdp_status_enum: ["not_started", "ongoing", "completed", "on_hold"],
      peer_question_type_enum: ["short_text", "textarea", "choice"],
      reward_entry_status_enum: ["pending", "approved", "rejected"],
      separation_type_enum: ["resigned", "terminated"],
      user_role: [
        "administrator",
        "lcp",
        "vice_president",
        "pm_manager",
        "senior_manager",
        "junior_manager",
      ],
    },
  },
} as const
