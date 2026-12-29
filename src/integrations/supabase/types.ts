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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_access_code: {
        Row: {
          code: string
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: boolean
          updated_at?: string
        }
        Update: {
          code?: string
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      admin_code_attempts: {
        Row: {
          created_at: string
          id: string
          ip: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip?: string
        }
        Update: {
          created_at?: string
          id?: string
          ip?: string
        }
        Relationships: []
      }
      admin_groups: {
        Row: {
          code: string | null
          code_changed_at: string | null
          created_at: string
          desk_email: string
          events_email: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          code_changed_at?: string | null
          created_at?: string
          desk_email: string
          events_email?: string | null
          id?: string
          name: string
        }
        Update: {
          code?: string | null
          code_changed_at?: string | null
          created_at?: string
          desk_email?: string
          events_email?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          events_email: string | null
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          events_email?: string | null
          id?: boolean
          updated_at?: string
        }
        Update: {
          events_email?: string | null
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      billing_codes: {
        Row: {
          active: boolean
          client_id: string
          code: string
          created_at: string
          description: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          code: string
          created_at?: string
          description?: string | null
          id?: string
        }
        Update: {
          active?: boolean
          client_id?: string
          code?: string
          created_at?: string
          description?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_codes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_logins: {
        Row: {
          client_id: string
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_logins_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_shop_codes: {
        Row: {
          client_id: string
          code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          code: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_shop_codes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          billing_address: string | null
          confirmation_email: string | null
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          fedex_account: string | null
          group_id: string
          id: string
          logo_url: string | null
          name: string
          notes: string | null
          updated_at: string
          ups_account: string | null
        }
        ComputedFields: never
        Insert: {
          billing_address?: string | null
          confirmation_email?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          fedex_account?: string | null
          group_id?: string
          id?: string
          logo_url?: string | null
          name: string
          notes?: string | null
          updated_at?: string
          ups_account?: string | null
        }
        Update: {
          billing_address?: string | null
          confirmation_email?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          fedex_account?: string | null
          group_id?: string
          id?: string
          logo_url?: string | null
          name?: string
          notes?: string | null
          updated_at?: string
          ups_account?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "admin_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      event_documents: {
        Row: {
          created_at: string
          event_id: string
          file_path: string
          id: string
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          file_path: string
          id?: string
          kind?: string
          name: string
        }
        Update: {
          created_at?: string
          event_id?: string
          file_path?: string
          id?: string
          kind?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_documents_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_import_stage: {
        Row: {
          date_label: string | null
          end_date: string | null
          name: string
          source_sheet: string
          start_date: string | null
        }
        ComputedFields: never
        Insert: {
          date_label?: string | null
          end_date?: string | null
          name: string
          source_sheet: string
          start_date?: string | null
        }
        Update: {
          date_label?: string | null
          end_date?: string | null
          name?: string
          source_sheet?: string
          start_date?: string | null
        }
        Relationships: []
      }
      event_invoices: {
        Row: {
          created_at: string
          event_id: string
          file_path: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          file_path: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          event_id?: string
          file_path?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_invoices_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_items: {
        Row: {
          event_id: string
          item_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          item_id: string
        }
        Update: {
          event_id?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          archived: boolean
          booth: string | null
          city: string | null
          client_id: string
          created_at: string
          date_label: string | null
          delivery_date: string | null
          end_date: string | null
          id: string
          instructions: string | null
          name: string
          shipping_address: string | null
          shipping_deadline: string | null
          start_date: string | null
          venue: string | null
          warehouse_delivery_date: string | null
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          booth?: string | null
          city?: string | null
          client_id: string
          created_at?: string
          date_label?: string | null
          delivery_date?: string | null
          end_date?: string | null
          id?: string
          instructions?: string | null
          name: string
          shipping_address?: string | null
          shipping_deadline?: string | null
          start_date?: string | null
          venue?: string | null
          warehouse_delivery_date?: string | null
        }
        Update: {
          archived?: boolean
          booth?: string | null
          city?: string | null
          client_id?: string
          created_at?: string
          date_label?: string | null
          delivery_date?: string | null
          end_date?: string | null
          id?: string
          instructions?: string | null
          name?: string
          shipping_address?: string | null
          shipping_deadline?: string | null
          start_date?: string | null
          venue?: string | null
          warehouse_delivery_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_internal_notes: {
        Row: {
          item_id: string
          notes: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          notes?: string
        }
        Update: {
          item_id?: string
          notes?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_internal_notes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          active: boolean
          category: string
          client_id: string
          created_at: string
          description: string | null
          id: string
          image_path: string | null
          image_url: string | null
          name: string
          quantity: number
          sort_order: number
          subcategory: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          client_id: string
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          image_url?: string | null
          name: string
          quantity?: number
          sort_order?: number
          subcategory?: string | null
        }
        Update: {
          active?: boolean
          category?: string
          client_id?: string
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          image_url?: string | null
          name?: string
          quantity?: number
          sort_order?: number
          subcategory?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      order_ai_summaries: {
        Row: {
          created_at: string
          error: string | null
          order_id: string
          source_hash: string
          status: string
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          order_id: string
          source_hash: string
          status?: string
          summary?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          order_id?: string
          source_hash?: string
          status?: string
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_ai_summaries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          category: string | null
          id: string
          item_id: string | null
          item_name: string
          order_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          id?: string
          item_id?: string | null
          item_name: string
          order_id: string
          quantity: number
        }
        Update: {
          category?: string | null
          id?: string
          item_id?: string | null
          item_name?: string
          order_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          billing_code: string | null
          client_id: string
          created_at: string
          edit_revision: number
          event_id: string
          id: string
          notes: string | null
          order_number: number
          payment_card_label: string | null
          shipping_account: string
          shipping_carrier: string
          status: Database["public"]["Enums"]["order_status"]
          submitted_by: string | null
          submitted_by_email: string | null
          team_member_email: string | null
          team_member_id: string | null
          team_member_name: string
          tracking_number: string | null
        }
        ComputedFields: never
        Insert: {
          billing_code?: string | null
          client_id: string
          created_at?: string
          edit_revision?: number
          event_id: string
          id?: string
          notes?: string | null
          order_number?: never
          payment_card_label?: string | null
          shipping_account: string
          shipping_carrier: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_by?: string | null
          submitted_by_email?: string | null
          team_member_email?: string | null
          team_member_id?: string | null
          team_member_name: string
          tracking_number?: string | null
        }
        Update: {
          billing_code?: string | null
          client_id?: string
          created_at?: string
          edit_revision?: number
          event_id?: string
          id?: string
          notes?: string | null
          order_number?: never
          payment_card_label?: string | null
          shipping_account?: string
          shipping_carrier?: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_by?: string | null
          submitted_by_email?: string | null
          team_member_email?: string | null
          team_member_id?: string | null
          team_member_name?: string
          tracking_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_cards: {
        Row: {
          brand: string | null
          cardholder_name: string | null
          client_id: string
          created_at: string
          exp_month: number | null
          exp_year: number | null
          id: string
          last4: string
          nickname: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          cardholder_name?: string | null
          client_id: string
          created_at?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          last4: string
          nickname: string
        }
        Update: {
          brand?: string | null
          cardholder_name?: string | null
          client_id?: string
          created_at?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          last4?: string
          nickname?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_cards_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_carts: {
        Row: {
          client_id: string
          event_id: string | null
          items: NonNullable<Json>
          team_member_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          event_id?: string | null
          items?: NonNullable<Json>
          team_member_id: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          event_id?: string | null
          items?: NonNullable<Json>
          team_member_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_carts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_carts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_carts_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: true
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_invites: {
        Row: {
          created_at: string
          email: string
          group_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          group_id?: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          group_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "admin_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          active: boolean
          client_id: string
          created_at: string
          credit_card_last4: string | null
          email: string | null
          id: string
          name: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          created_at?: string
          credit_card_last4?: string | null
          email?: string | null
          id?: string
          name: string
          title?: string | null
        }
        Update: {
          active?: boolean
          client_id?: string
          created_at?: string
          credit_card_last4?: string | null
          email?: string | null
          id?: string
          name?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          group_id: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "admin_groups"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_client_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      admin_edit_order: {
        Args: {
          p_details: Json
          p_lines: Json
          p_order_id: string
          p_revision: number
        }
        Returns: undefined
      }
      admin_place_order: {
        Args: {
          p_billing_code_id: string
          p_event_id: string
          p_items: Json
          p_notes: string
          p_shipping_carrier: string
          p_team_member_id: string
        }
        Returns: string
      }
      create_order_checked: {
        Args: {
          p_billing_code_id: string
          p_event_id: string
          p_items: Json
          p_notes: string
          p_shipping_carrier: string
          p_submitted_by: string
          p_submitted_by_email: string
          p_team_member_id: string
        }
        Returns: string
      }
      current_admin_group: { Args: Record<PropertyKey, never>; Returns: string }
      current_client_id: { Args: Record<PropertyKey, never>; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_access: { Args: Record<PropertyKey, never>; Returns: Json }
      place_order: {
        Args: {
          p_billing_code_id: string
          p_event_id: string
          p_items: Json
          p_notes: string
          p_shipping_carrier: string
          p_team_member_id: string
        }
        Returns: string
      }
      set_admin_code: { Args: { p_code: string }; Returns: string }
      shop_catalog: { Args: { p_client_id: string }; Returns: Json }
      shop_clients: { Args: Record<PropertyKey, never>; Returns: Json }
      shop_event: { Args: { p_event_id: string }; Returns: Json }
      shop_place_order: {
        Args: {
          p_billing_code_id: string
          p_event_id: string
          p_items: Json
          p_notes: string
          p_shipping_carrier: string
          p_team_member_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin"
      order_status:
        | "submitted"
        | "processing"
        | "shipped"
        | "delivered"
        | "cancelled"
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
      app_role: ["admin"],
      order_status: [
        "submitted",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
      ],
    },
  },
} as const
