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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      archive_items: {
        Row: {
          amount_cents: number | null
          archive_visible: boolean
          created_at: string
          device_id: string
          doc_type: string
          expires_at: string | null
          id: string
          linked_reminder_id: string | null
          mime: string
          purchase_date: string | null
          storage_path: string
          summary: string | null
          title: string
          updated_at: string
          vendor: string | null
        }
        Insert: {
          amount_cents?: number | null
          archive_visible?: boolean
          created_at?: string
          device_id: string
          doc_type?: string
          expires_at?: string | null
          id?: string
          linked_reminder_id?: string | null
          mime: string
          purchase_date?: string | null
          storage_path: string
          summary?: string | null
          title: string
          updated_at?: string
          vendor?: string | null
        }
        Update: {
          amount_cents?: number | null
          archive_visible?: boolean
          created_at?: string
          device_id?: string
          doc_type?: string
          expires_at?: string | null
          id?: string
          linked_reminder_id?: string | null
          mime?: string
          purchase_date?: string | null
          storage_path?: string
          summary?: string | null
          title?: string
          updated_at?: string
          vendor?: string | null
        }
        Relationships: []
      }
      engagement_log: {
        Row: {
          device_id: string
          id: string
          nudge_id: string
          sent_at: string
          status: string
        }
        Insert: {
          device_id: string
          id?: string
          nudge_id: string
          sent_at?: string
          status: string
        }
        Update: {
          device_id?: string
          id?: string
          nudge_id?: string
          sent_at?: string
          status?: string
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          created_at: string
          endpoint: string | null
          error: string | null
          id: string
          reminder_id: string | null
          status: string
        }
        Insert: {
          created_at?: string
          endpoint?: string | null
          error?: string | null
          id?: string
          reminder_id?: string | null
          status: string
        }
        Update: {
          created_at?: string
          endpoint?: string | null
          error?: string | null
          id?: string
          reminder_id?: string | null
          status?: string
        }
        Relationships: []
      }
      onboarding_push_log: {
        Row: {
          device_id: string
          sent_at: string
          step: number
        }
        Insert: {
          device_id: string
          sent_at?: string
          step: number
        }
        Update: {
          device_id?: string
          sent_at?: string
          step?: number
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          device_id: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          auth: string
          created_at?: string
          device_id: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          device_id?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      reminders_cloud: {
        Row: {
          category: string | null
          created_at: string
          date: string | null
          device_id: string
          id: string
          intent: string | null
          next_fire_at: string | null
          note: string | null
          notify_offset_min: number
          repeat: string
          repeat_days: number[] | null
          time: string | null
          title: string
          tz: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          date?: string | null
          device_id: string
          id: string
          intent?: string | null
          next_fire_at?: string | null
          note?: string | null
          notify_offset_min?: number
          repeat?: string
          repeat_days?: number[] | null
          time?: string | null
          title: string
          tz?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          date?: string | null
          device_id?: string
          id?: string
          intent?: string | null
          next_fire_at?: string | null
          note?: string | null
          notify_offset_min?: number
          repeat?: string
          repeat_days?: number[] | null
          time?: string | null
          title?: string
          tz?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          comune: string | null
          created_at: string
          device_id: string
          display_name: string | null
          email: string | null
          updated_at: string
        }
        Insert: {
          comune?: string | null
          created_at?: string
          device_id: string
          display_name?: string | null
          email?: string | null
          updated_at?: string
        }
        Update: {
          comune?: string | null
          created_at?: string
          device_id?: string
          display_name?: string | null
          email?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
