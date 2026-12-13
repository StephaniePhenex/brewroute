export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      cafes: {
        Row: {
          address: string;
          created_at: string;
          deleted_at: string | null;
          id: string;
          latitude: number;
          longitude: number;
          name: string;
          season_id: string;
          sort_order: number;
          tags: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          latitude: number;
          longitude: number;
          name: string;
          season_id: string;
          sort_order: number;
          tags: string[];
          updated_at?: string;
        };
        Update: {
          address?: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          latitude?: number;
          longitude?: number;
          name?: string;
          season_id?: string;
          sort_order?: number;
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cafes_season_id_fkey";
            columns: ["season_id"];
            isOneToOne: false;
            referencedRelation: "seasons";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          ambiance: number;
          cafe_id: string;
          coffee_quality: number;
          created_at: string;
          id: string;
          note: string;
          season_id: string;
          user_id: string;
          workspace_friendliness: number;
        };
        ComputedFields: never;
        Insert: {
          ambiance: number;
          cafe_id: string;
          coffee_quality: number;
          created_at?: string;
          id?: string;
          note: string;
          season_id: string;
          user_id?: string;
          workspace_friendliness: number;
        };
        Update: {
          ambiance?: number;
          cafe_id?: string;
          coffee_quality?: number;
          created_at?: string;
          id?: string;
          note?: string;
          season_id?: string;
          user_id?: string;
          workspace_friendliness?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_cafe_season_fkey";
            columns: ["cafe_id", "season_id"];
            isOneToOne: false;
            referencedRelation: "active_cafes";
            referencedColumns: ["id", "season_id"];
          },
          {
            foreignKeyName: "reviews_cafe_season_fkey";
            columns: ["cafe_id", "season_id"];
            isOneToOne: false;
            referencedRelation: "cafes";
            referencedColumns: ["id", "season_id"];
          },
          {
            foreignKeyName: "reviews_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      seasons: {
        Row: {
          created_at: string;
          id: string;
          min_checkins: number;
          name: string;
          pool_snapshot: Json | null;
          public_seed: string;
          raffle_drawn_at: string | null;
          status: Database["public"]["Enums"]["season_status"];
          theme: string;
          updated_at: string;
          winner_count: number;
          winners: Json | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          min_checkins: number;
          name: string;
          pool_snapshot?: Json | null;
          public_seed: string;
          raffle_drawn_at?: string | null;
          status?: Database["public"]["Enums"]["season_status"];
          theme?: string;
          updated_at?: string;
          winner_count: number;
          winners?: Json | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          min_checkins?: number;
          name?: string;
          pool_snapshot?: Json | null;
          public_seed?: string;
          raffle_drawn_at?: string | null;
          status?: Database["public"]["Enums"]["season_status"];
          theme?: string;
          updated_at?: string;
          winner_count?: number;
          winners?: Json | null;
        };
        Relationships: [];
      };
      users: {
        Row: {
          auth_subject: string;
          created_at: string;
          display_name: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        ComputedFields: never;
        Insert: {
          auth_subject: string;
          created_at?: string;
          display_name: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
        };
        Update: {
          auth_subject?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
        };
        Relationships: [];
      };
    };
    Views: {
      active_cafes: {
        Row: {
          address: string;
          created_at: string;
          deleted_at: string | null;
          id: string;
          latitude: number;
          longitude: number;
          name: string;
          season_id: string;
          sort_order: number;
          tags: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "cafes_season_id_fkey";
            columns: ["season_id"];
            isOneToOne: false;
            referencedRelation: "seasons";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      activate_season: { Args: { p_season_id: string }; Returns: undefined };
      consume_rate_limit: {
        Args: { p_bucket: string };
        Returns: {
          allowed: boolean;
          remaining: number;
          retry_after_seconds: number;
        }[];
      };
      ensure_current_user: {
        Args: { p_display_name?: string };
        Returns: {
          display_name: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
        }[];
      };
    };
    Enums: {
      app_role: "USER" | "ADMIN";
      season_status: "DRAFT" | "ACTIVE" | "ARCHIVED";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["USER", "ADMIN"],
      season_status: ["DRAFT", "ACTIVE", "ARCHIVED"],
    },
  },
} as const;
