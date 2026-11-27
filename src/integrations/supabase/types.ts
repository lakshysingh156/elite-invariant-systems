export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      api_versions: {
        Row: {
          api_id: string;
          breaking_count: number;
          change_count: number;
          created_at: string;
          endpoint_count: number;
          id: string;
          is_current: boolean;
          source: string;
          spec: Json;
          spec_fingerprint: string | null;
          version: string;
        };
        Insert: {
          api_id: string;
          breaking_count?: number;
          change_count?: number;
          created_at?: string;
          endpoint_count?: number;
          id?: string;
          is_current?: boolean;
          source?: string;
          spec: Json;
          spec_fingerprint?: string | null;
          version: string;
        };
        Update: {
          api_id?: string;
          breaking_count?: number;
          change_count?: number;
          created_at?: string;
          endpoint_count?: number;
          id?: string;
          is_current?: boolean;
          source?: string;
          spec?: Json;
          spec_fingerprint?: string | null;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "api_versions_api_id_fkey";
            columns: ["api_id"];
            isOneToOne: false;
            referencedRelation: "apis";
            referencedColumns: ["id"];
          },
        ];
      };
      apis: {
        Row: {
          base_url: string;
          created_at: string;
          current_version_id: string | null;
          genome: number;
          github_repo: string | null;
          id: string;
          is_processing: boolean;
          kind: Database["public"]["Enums"]["api_kind"];
          last_check_error: string | null;
          last_checked: string | null;
          monitor_interval: string;
          name: string;
          next_check_at: string | null;
          org_id: string;
          owning_team: string | null;
          processing_started_at: string | null;
          processing_token: string | null;
          runtime_ingest_enabled: boolean;
          runtime_token_created_at: string | null;
          runtime_token_hash: string | null;
          runtime_token_last4: string | null;
          spec_url: string | null;
          status: Database["public"]["Enums"]["api_status"];
          tags: string[];
          updated_at: string;
        };
        Insert: {
          base_url: string;
          created_at?: string;
          current_version_id?: string | null;
          genome?: number;
          github_repo?: string | null;
          id?: string;
          is_processing?: boolean;
          kind?: Database["public"]["Enums"]["api_kind"];
          last_check_error?: string | null;
          last_checked?: string | null;
          monitor_interval?: string;
          name: string;
          next_check_at?: string | null;
          org_id: string;
          owning_team?: string | null;
          processing_started_at?: string | null;
          processing_token?: string | null;
          runtime_ingest_enabled?: boolean;
          runtime_token_created_at?: string | null;
          runtime_token_hash?: string | null;
          runtime_token_last4?: string | null;
          spec_url?: string | null;
          status?: Database["public"]["Enums"]["api_status"];
          tags?: string[];
          updated_at?: string;
        };
        Update: {
          base_url?: string;
          created_at?: string;
          current_version_id?: string | null;
          genome?: number;
          github_repo?: string | null;
          id?: string;
          is_processing?: boolean;
          kind?: Database["public"]["Enums"]["api_kind"];
          last_check_error?: string | null;
          last_checked?: string | null;
          monitor_interval?: string;
          name?: string;
          next_check_at?: string | null;
          org_id?: string;
          owning_team?: string | null;
          processing_started_at?: string | null;
          processing_token?: string | null;
          runtime_ingest_enabled?: boolean;
          runtime_token_created_at?: string | null;
          runtime_token_hash?: string | null;
          runtime_token_last4?: string | null;
          spec_url?: string | null;
          status?: Database["public"]["Enums"]["api_status"];
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "apis_current_version_fk";
            columns: ["current_version_id"];
            isOneToOne: false;
            referencedRelation: "api_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apis_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_changes: {
        Row: {
          after_snippet: string | null;
          api_id: string;
          before_snippet: string | null;
          created_at: string;
          endpoint_path: string | null;
          from_version_id: string | null;
          id: string;
          kind: Database["public"]["Enums"]["change_kind"];
          method: string | null;
          severity: Database["public"]["Enums"]["change_severity"];
          summary: string;
          target: string;
          to_version_id: string;
        };
        Insert: {
          after_snippet?: string | null;
          api_id: string;
          before_snippet?: string | null;
          created_at?: string;
          endpoint_path?: string | null;
          from_version_id?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["change_kind"];
          method?: string | null;
          severity: Database["public"]["Enums"]["change_severity"];
          summary: string;
          target: string;
          to_version_id: string;
        };
        Update: {
          after_snippet?: string | null;
          api_id?: string;
          before_snippet?: string | null;
          created_at?: string;
          endpoint_path?: string | null;
          from_version_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["change_kind"];
          method?: string | null;
          severity?: Database["public"]["Enums"]["change_severity"];
          summary?: string;
          target?: string;
          to_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_changes_api_id_fkey";
            columns: ["api_id"];
            isOneToOne: false;
            referencedRelation: "apis";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_changes_from_version_id_fkey";
            columns: ["from_version_id"];
            isOneToOne: false;
            referencedRelation: "api_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_changes_to_version_id_fkey";
            columns: ["to_version_id"];
            isOneToOne: false;
            referencedRelation: "api_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      copilot_messages: {
        Row: {
          citations: Json | null;
          content: string;
          created_at: string;
          id: string;
          org_id: string;
          role: string;
          thread_id: string;
          user_id: string;
        };
        Insert: {
          citations?: Json | null;
          content: string;
          created_at?: string;
          id?: string;
          org_id: string;
          role: string;
          thread_id: string;
          user_id: string;
        };
        Update: {
          citations?: Json | null;
          content?: string;
          created_at?: string;
          id?: string;
          org_id?: string;
          role?: string;
          thread_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "copilot_messages_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      dependencies: {
        Row: {
          created_at: string;
          endpoint_path: string | null;
          id: string;
          method: string | null;
          notes: string | null;
          org_id: string;
          repository: string | null;
          source_service: string;
          target_api_id: string;
          weight: number;
        };
        Insert: {
          created_at?: string;
          endpoint_path?: string | null;
          id?: string;
          method?: string | null;
          notes?: string | null;
          org_id: string;
          repository?: string | null;
          source_service: string;
          target_api_id: string;
          weight?: number;
        };
        Update: {
          created_at?: string;
          endpoint_path?: string | null;
          id?: string;
          method?: string | null;
          notes?: string | null;
          org_id?: string;
          repository?: string | null;
          source_service?: string;
          target_api_id?: string;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "dependencies_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dependencies_target_api_id_fkey";
            columns: ["target_api_id"];
            isOneToOne: false;
            referencedRelation: "apis";
            referencedColumns: ["id"];
          },
        ];
      };
      runtime_ingest_events: {
        Row: {
          api_id: string;
          event_id: string;
          received_at: string;
        };
        Insert: {
          api_id: string;
          event_id: string;
          received_at?: string;
        };
        Update: {
          api_id?: string;
          event_id?: string;
          received_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "runtime_ingest_events_api_id_fkey";
            columns: ["api_id"];
            isOneToOne: false;
            referencedRelation: "apis";
            referencedColumns: ["id"];
          },
        ];
      };
      runtime_metrics: {
        Row: {
          api_id: string;
          bucket_start: string;
          client_error_count: number;
          endpoint_path: string;
          error_count: number;
          latency_le_100: number;
          latency_le_1000: number;
          latency_le_10000: number;
          latency_le_250: number;
          latency_le_2500: number;
          latency_le_30000: number;
          latency_le_300000: number;
          latency_le_50: number;
          latency_le_500: number;
          latency_le_5000: number;
          latency_le_60000: number;
          max_latency_ms: number;
          method: string;
          request_count: number;
          total_latency_ms: number;
        };
        Insert: {
          api_id: string;
          bucket_start: string;
          client_error_count?: number;
          endpoint_path: string;
          error_count?: number;
          latency_le_100?: number;
          latency_le_1000?: number;
          latency_le_10000?: number;
          latency_le_250?: number;
          latency_le_2500?: number;
          latency_le_30000?: number;
          latency_le_300000?: number;
          latency_le_50?: number;
          latency_le_500?: number;
          latency_le_5000?: number;
          latency_le_60000?: number;
          max_latency_ms?: number;
          method: string;
          request_count?: number;
          total_latency_ms?: number;
        };
        Update: {
          api_id?: string;
          bucket_start?: string;
          client_error_count?: number;
          endpoint_path?: string;
          error_count?: number;
          latency_le_100?: number;
          latency_le_1000?: number;
          latency_le_10000?: number;
          latency_le_250?: number;
          latency_le_2500?: number;
          latency_le_30000?: number;
          latency_le_300000?: number;
          latency_le_50?: number;
          latency_le_500?: number;
          latency_le_5000?: number;
          latency_le_60000?: number;
          max_latency_ms?: number;
          method?: string;
          request_count?: number;
          total_latency_ms?: number;
        };
        Relationships: [
          {
            foreignKeyName: "runtime_metrics_api_id_fkey";
            columns: ["api_id"];
            isOneToOne: false;
            referencedRelation: "apis";
            referencedColumns: ["id"];
          },
        ];
      };
      endpoints: {
        Row: {
          api_id: string;
          created_at: string;
          id: string;
          method: string;
          operation_id: string | null;
          path: string;
          spec: Json;
          version_id: string;
        };
        Insert: {
          api_id: string;
          created_at?: string;
          id?: string;
          method: string;
          operation_id?: string | null;
          path: string;
          spec: Json;
          version_id: string;
        };
        Update: {
          api_id?: string;
          created_at?: string;
          id?: string;
          method?: string;
          operation_id?: string | null;
          path?: string;
          spec?: Json;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "endpoints_api_id_fkey";
            columns: ["api_id"];
            isOneToOne: false;
            referencedRelation: "apis";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "endpoints_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "api_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      incident_events: {
        Row: {
          at: string;
          detail: string | null;
          id: string;
          incident_id: string;
          kind: string;
          label: string;
        };
        Insert: {
          at?: string;
          detail?: string | null;
          id?: string;
          incident_id: string;
          kind: string;
          label: string;
        };
        Update: {
          at?: string;
          detail?: string | null;
          id?: string;
          incident_id?: string;
          kind?: string;
          label?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incident_events_incident_id_fkey";
            columns: ["incident_id"];
            isOneToOne: false;
            referencedRelation: "incidents";
            referencedColumns: ["id"];
          },
        ];
      };
      incidents: {
        Row: {
          affected_endpoints: number;
          affected_services: number;
          api_id: string | null;
          assignee: string | null;
          code: string;
          github_pr_number: number | null;
          github_pr_url: string | null;
          id: string;
          last_version_id: string | null;
          opened_at: string;
          org_id: string;
          root_cause: string | null;
          severity: Database["public"]["Enums"]["incident_severity"];
          status: Database["public"]["Enums"]["incident_status"];
          summary: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          affected_endpoints?: number;
          affected_services?: number;
          api_id?: string | null;
          assignee?: string | null;
          code: string;
          github_pr_number?: number | null;
          github_pr_url?: string | null;
          id?: string;
          last_version_id?: string | null;
          opened_at?: string;
          org_id: string;
          root_cause?: string | null;
          severity?: Database["public"]["Enums"]["incident_severity"];
          status?: Database["public"]["Enums"]["incident_status"];
          summary?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          affected_endpoints?: number;
          affected_services?: number;
          api_id?: string | null;
          assignee?: string | null;
          code?: string;
          github_pr_number?: number | null;
          github_pr_url?: string | null;
          id?: string;
          last_version_id?: string | null;
          opened_at?: string;
          org_id?: string;
          root_cause?: string | null;
          severity?: Database["public"]["Enums"]["incident_severity"];
          status?: Database["public"]["Enums"]["incident_status"];
          summary?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incidents_api_id_fkey";
            columns: ["api_id"];
            isOneToOne: false;
            referencedRelation: "apis";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incidents_last_version_id_fkey";
            columns: ["last_version_id"];
            isOneToOne: false;
            referencedRelation: "api_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incidents_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          id: string;
          org_id: string;
          role: Database["public"]["Enums"]["org_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          org_id: string;
          role?: Database["public"]["Enums"]["org_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          org_id?: string;
          role?: Database["public"]["Enums"]["org_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          owner_id: string;
          slug: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          owner_id: string;
          slug: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          owner_id?: string;
          slug?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_spec_snapshot: {
        Args: {
          _api_id: string;
          _spec: Json;
          _fingerprint: string;
          _version: string;
          _source: string;
          _endpoints: Json;
          _changes: Json;
        };
        Returns: {
          version_id: string;
          version_label: string;
          endpoint_count: number;
          summary: Json;
          status: Database["public"]["Enums"]["api_status"];
          genome: number;
          incident_id: string | null;
          unchanged: boolean;
        }[];
      };
      claim_api_processing: {
        Args: { _api_id: string; _token: string };
        Returns: boolean;
      };
      ingest_runtime_metrics: {
        Args: { _token_hash: string; _samples: Json };
        Returns: {
          api_id: string;
          buckets_written: number;
          samples_written: number;
        }[];
      };
      release_api_processing: {
        Args: { _api_id: string; _token: string };
        Returns: undefined;
      };
    };
    Enums: {
      api_kind: "internal" | "third-party";
      api_status: "stable" | "drifting" | "breaking" | "analyzing";
      change_kind: "added" | "removed" | "modified";
      change_severity: "breaking" | "risky" | "safe";
      incident_severity: "critical" | "high" | "medium" | "low";
      incident_status: "detected" | "analyzing" | "identified" | "mitigating" | "resolved";
      org_role: "owner" | "admin" | "member";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
      api_kind: ["internal", "third-party"],
      api_status: ["stable", "drifting", "breaking", "analyzing"],
      change_kind: ["added", "removed", "modified"],
      change_severity: ["breaking", "risky", "safe"],
      incident_severity: ["critical", "high", "medium", "low"],
      incident_status: ["detected", "analyzing", "identified", "mitigating", "resolved"],
      org_role: ["owner", "admin", "member"],
    },
  },
} as const;
