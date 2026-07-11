import type { Json } from './supabase-json';

// Temporary hand-written database contract for the Supabase repository.
// Replace with generated types after running:
// supabase gen types typescript --local > src/types/supabase.ts
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          user_id: string;
          display_name: string;
          display_name_normalized: string | null;
          display_name_locked: boolean;
          account_deleted_at: string | null;
          account_deleted_by: string | null;
          account_deletion_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          display_name: string;
          display_name_normalized?: string | null;
          display_name_locked?: boolean;
          account_deleted_at?: string | null;
          account_deleted_by?: string | null;
          account_deletion_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string;
          display_name_normalized?: string | null;
          display_name_locked?: boolean;
          account_deleted_at?: string | null;
          account_deleted_by?: string | null;
          account_deletion_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      shop_items: {
        Row: {
          id: string;
          name: string;
          category: string;
          rarity: string;
          price: number;
          available: boolean;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name: string;
          category: string;
          rarity: string;
          price?: number;
          available?: boolean;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          category?: string;
          rarity?: string;
          price?: number;
          available?: boolean;
          description?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      shop_wallets: {
        Row: {
          user_id: string;
          coin_balance: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          coin_balance?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          coin_balance?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      shop_owned_items: {
        Row: {
          user_id: string;
          item_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          item_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      shop_selections: {
        Row: {
          user_id: string;
          selected_avatar_id: string | null;
          selected_frame_id: string | null;
          selected_table_design_id: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          selected_avatar_id?: string | null;
          selected_frame_id?: string | null;
          selected_table_design_id?: string | null;
          updated_at?: string;
        };
        Update: {
          selected_avatar_id?: string | null;
          selected_frame_id?: string | null;
          selected_table_design_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      shop_purchase_transactions: {
        Row: {
          id: string;
          user_id: string;
          item_id: string;
          request_id: string;
          price_paid: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          item_id: string;
          request_id: string;
          price_paid: number;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      shop_coin_rewards: {
        Row: {
          id: string;
          user_id: string;
          source_type: string;
          source_id: string;
          amount: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          source_type: string;
          source_id: string;
          amount: number;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      admin_coin_adjustments: {
        Row: {
          id: string;
          admin_user_id: string;
          target_user_id: string;
          amount_delta: number;
          balance_before: number;
          balance_after: number;
          reason: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_user_id: string;
          target_user_id: string;
          amount_delta: number;
          balance_before: number;
          balance_after: number;
          reason: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      admin_user_bans: {
        Row: {
          id: string;
          target_user_id: string;
          admin_user_id: string;
          reason: string;
          banned_until: string | null;
          is_permanent: boolean;
          revoked_at: string | null;
          revoked_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          target_user_id: string;
          admin_user_id: string;
          reason: string;
          banned_until?: string | null;
          is_permanent?: boolean;
          revoked_at?: string | null;
          revoked_by?: string | null;
          created_at?: string;
        };
        Update: {
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Relationships: [];
      };
      admin_user_ban_audit: {
        Row: {
          id: string;
          admin_user_id: string;
          target_user_id: string;
          action: string;
          banned_until: string | null;
          reason: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_user_id: string;
          target_user_id: string;
          action: string;
          banned_until?: string | null;
          reason: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      account_deletion_audit: {
        Row: {
          id: string;
          admin_user_id: string | null;
          target_user_id: string;
          action: string;
          reason: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_user_id?: string | null;
          target_user_id: string;
          action: string;
          reason: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      online_rooms: {
        Row: {
          room_id: string;
          room_code: string;
          status: string;
          host_member_id: string | null;
          default_bot_difficulty: string | null;
          current_game_id: string | null;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          room_id: string;
          room_code: string;
          status: string;
          host_member_id?: string | null;
          default_bot_difficulty?: string | null;
          current_game_id?: string | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: string;
          host_member_id?: string | null;
          default_bot_difficulty?: string | null;
          current_game_id?: string | null;
          expires_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      online_room_members: {
        Row: {
          room_id: string;
          member_id: string;
          user_id: string | null;
          bot_key: string | null;
          seat_index: number | null;
          member_type: string;
          display_name: string;
          connected: boolean;
          bot_difficulty: string | null;
          joined_at: string;
          last_seen_at: string;
        };
        Insert: {
          room_id: string;
          member_id: string;
          user_id?: string | null;
          bot_key?: string | null;
          seat_index?: number | null;
          member_type: string;
          display_name: string;
          connected?: boolean;
          bot_difficulty?: string | null;
          joined_at?: string;
          last_seen_at?: string;
        };
        Update: {
          seat_index?: number | null;
          display_name?: string;
          connected?: boolean;
          bot_difficulty?: string | null;
          last_seen_at?: string;
        };
        Relationships: [];
      };
      online_games: {
        Row: {
          game_id: string;
          room_id: string;
          status: string;
          version: number;
          active_player_id: string | null;
          public_metadata: Json;
          started_at: string;
          ended_at: string | null;
          finish_reason: string | null;
          winner_id: string | null;
          updated_at: string;
        };
        Insert: {
          game_id: string;
          room_id: string;
          status: string;
          version: number;
          active_player_id?: string | null;
          public_metadata?: Json;
          started_at?: string;
          ended_at?: string | null;
          finish_reason?: string | null;
          winner_id?: string | null;
          updated_at?: string;
        };
        Update: {
          status?: string;
          version?: number;
          active_player_id?: string | null;
          public_metadata?: Json;
          ended_at?: string | null;
          finish_reason?: string | null;
          winner_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      online_game_private_states: {
        Row: {
          game_id: string;
          schema_version: number;
          state: Json;
          version: number;
          updated_at: string;
        };
        Insert: {
          game_id: string;
          schema_version: number;
          state: Json;
          version: number;
          updated_at?: string;
        };
        Update: {
          schema_version?: number;
          state?: Json;
          version?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      online_game_commands: {
        Row: {
          game_id: string;
          command_id: string;
          actor_user_id: string;
          command_type: string;
          expected_version: number;
          resulting_version: number | null;
          status: string;
          sanitized_result: Json | null;
          error_code: string | null;
          created_at: string;
        };
        Insert: {
          game_id: string;
          command_id: string;
          actor_user_id: string;
          command_type: string;
          expected_version: number;
          resulting_version?: number | null;
          status: string;
          sanitized_result?: Json | null;
          error_code?: string | null;
          created_at?: string;
        };
        Update: {
          resulting_version?: number | null;
          status?: string;
          sanitized_result?: Json | null;
          error_code?: string | null;
        };
        Relationships: [];
      };
      online_game_events: {
        Row: {
          event_id: string;
          room_id: string;
          game_id: string | null;
          version: number;
          event_type: string;
          payload: Json;
          created_at: string;
        };
        Insert: {
          event_id: string;
          room_id: string;
          game_id?: string | null;
          version: number;
          event_type: string;
          payload?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      online_prepared_bot_turns: {
        Row: {
          game_id: string;
          expected_version: number;
          turn_key: string;
          active_player_id: string;
          schema_version: number;
          prepared_state: Json;
          created_at: string;
        };
        Insert: {
          game_id: string;
          expected_version: number;
          turn_key: string;
          active_player_id: string;
          schema_version: number;
          prepared_state: Json;
          created_at?: string;
        };
        Update: {
          schema_version?: number;
          prepared_state?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_room_public_shop_selections: {
        Args: { p_room_id: string };
        Returns: Array<{
          user_id: string;
          active_avatar: string;
          active_frame: string;
          active_table: string;
        }>;
      };
      get_game_public_shop_selections: {
        Args: { p_game_id: string };
        Returns: Array<{
          user_id: string;
          active_avatar: string;
          active_frame: string;
          active_table: string;
        }>;
      };
      purchase_shop_item: {
        Args: {
          p_user_id: string;
          p_item_id: string;
          p_request_id: string;
        };
        Returns: Json;
      };
      select_shop_item: {
        Args: {
          p_user_id: string;
          p_item_id: string;
        };
        Returns: Json;
      };
      admin_adjust_shop_coins: {
        Args: {
          p_admin_user_id: string;
          p_target_user_id: string;
          p_amount_delta: number;
          p_reason: string;
        };
        Returns: Json;
      };
      admin_ban_user: {
        Args: {
          p_admin_user_id: string;
          p_target_user_id: string;
          p_banned_until: string | null;
          p_is_permanent: boolean;
          p_reason: string;
        };
        Returns: Json;
      };
      admin_unban_user: {
        Args: {
          p_admin_user_id: string;
          p_target_user_id: string;
          p_reason: string;
        };
        Returns: Json;
      };
      persist_online_game_command: {
        Args: {
          p_game_id: string;
          p_command_id: string;
          p_actor_user_id: string;
          p_command_type: string;
          p_expected_version: number;
          p_resulting_version: number;
          p_private_state: Json;
          p_private_schema_version: number;
          p_room_patch: Json;
          p_game_patch: Json;
          p_sanitized_result: Json;
          p_events: Json;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
