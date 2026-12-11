// SPDX-License-Identifier: MIT
export type Json =
  string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      attachments: {
        Row: {
          cloudinary_public_id: string;
          created_at: string;
          delivery_type: string;
          duration_ms: number | null;
          file_name: string;
          format: string | null;
          height: number | null;
          id: string;
          message_id: string;
          mime_type: string;
          resource_type: string;
          size_bytes: number;
          width: number | null;
        };
        ComputedFields: never;
        Insert: {
          cloudinary_public_id: string;
          created_at?: string;
          delivery_type?: string;
          duration_ms?: number | null;
          file_name: string;
          format?: string | null;
          height?: number | null;
          id?: string;
          message_id: string;
          mime_type: string;
          resource_type: string;
          size_bytes: number;
          width?: number | null;
        };
        Update: {
          cloudinary_public_id?: string;
          created_at?: string;
          delivery_type?: string;
          duration_ms?: number | null;
          file_name?: string;
          format?: string | null;
          height?: number | null;
          id?: string;
          message_id?: string;
          mime_type?: string;
          resource_type?: string;
          size_bytes?: number;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      call_participants: {
        Row: {
          call_id: string;
          joined_at: string | null;
          left_at: string | null;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          joined_at?: string | null;
          left_at?: string | null;
          status?: string;
          user_id: string;
        };
        Update: {
          call_id?: string;
          joined_at?: string | null;
          left_at?: string | null;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "call_participants_call_id_fkey";
            columns: ["call_id"];
            isOneToOne: false;
            referencedRelation: "calls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "call_participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      calls: {
        Row: {
          call_type: string;
          ended_at: string | null;
          id: string;
          initiator_id: string;
          max_participants: number;
          room_name: string;
          started_at: string;
          status: string;
          thread_id: string;
        };
        ComputedFields: never;
        Insert: {
          call_type: string;
          ended_at?: string | null;
          id?: string;
          initiator_id: string;
          max_participants?: number;
          room_name: string;
          started_at?: string;
          status?: string;
          thread_id: string;
        };
        Update: {
          call_type?: string;
          ended_at?: string | null;
          id?: string;
          initiator_id?: string;
          max_participants?: number;
          room_name?: string;
          started_at?: string;
          status?: string;
          thread_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "calls_initiator_id_fkey";
            columns: ["initiator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "calls_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
        ];
      };
      contacts: {
        Row: {
          contact_user_id: string;
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          contact_user_id: string;
          created_at?: string;
          user_id: string;
        };
        Update: {
          contact_user_id?: string;
          created_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_contact_user_id_fkey";
            columns: ["contact_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contacts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      friend_requests: {
        Row: {
          created_at: string;
          id: string;
          message: string;
          receiver_id: string;
          responded_at: string | null;
          sender_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          message?: string;
          receiver_id: string;
          responded_at?: string | null;
          sender_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          message?: string;
          receiver_id?: string;
          responded_at?: string | null;
          sender_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "friend_requests_receiver_id_fkey";
            columns: ["receiver_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friend_requests_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      hidden_messages: {
        Row: {
          created_at: string;
          message_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          message_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          message_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hidden_messages_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "hidden_messages_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          client_message_id: string;
          content: string | null;
          created_at: string;
          id: string;
          is_unsent: boolean;
          metadata: NonNullable<Json>;
          reply_to_message_id: string | null;
          sender_id: string;
          thread_id: string;
          type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          client_message_id: string;
          content?: string | null;
          created_at?: string;
          id?: string;
          is_unsent?: boolean;
          metadata?: NonNullable<Json>;
          reply_to_message_id?: string | null;
          sender_id: string;
          thread_id: string;
          type: string;
          updated_at?: string;
        };
        Update: {
          client_message_id?: string;
          content?: string | null;
          created_at?: string;
          id?: string;
          is_unsent?: boolean;
          metadata?: NonNullable<Json>;
          reply_to_message_id?: string | null;
          sender_id?: string;
          thread_id?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_reply_to_message_id_fkey";
            columns: ["reply_to_message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
        ];
      };
      pinned_messages: {
        Row: {
          message_id: string;
          pinned_at: string;
          pinned_by: string;
          thread_id: string;
        };
        ComputedFields: never;
        Insert: {
          message_id: string;
          pinned_at?: string;
          pinned_by: string;
          thread_id: string;
        };
        Update: {
          message_id?: string;
          pinned_at?: string;
          pinned_by?: string;
          thread_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pinned_messages_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pinned_messages_pinned_by_fkey";
            columns: ["pinned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pinned_messages_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_options: {
        Row: {
          id: string;
          poll_id: string;
          position: number;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          poll_id: string;
          position?: number;
          text: string;
        };
        Update: {
          id?: string;
          poll_id?: string;
          position?: number;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_votes: {
        Row: {
          created_at: string;
          option_id: string;
          poll_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          option_id: string;
          poll_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          option_id?: string;
          poll_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_votes_poll_id_option_id_fkey";
            columns: ["poll_id", "option_id"];
            isOneToOne: false;
            referencedRelation: "poll_options";
            referencedColumns: ["poll_id", "id"];
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      polls: {
        Row: {
          allows_multiple: boolean;
          created_at: string;
          id: string;
          message_id: string;
          question: string;
        };
        ComputedFields: never;
        Insert: {
          allows_multiple?: boolean;
          created_at?: string;
          id?: string;
          message_id: string;
          question: string;
        };
        Update: {
          allows_multiple?: boolean;
          created_at?: string;
          id?: string;
          message_id?: string;
          question?: string;
        };
        Relationships: [
          {
            foreignKeyName: "polls_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          bio: string;
          created_at: string;
          display_name: string;
          id: string;
          updated_at: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string;
          created_at?: string;
          display_name: string;
          id: string;
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          updated_at?: string;
          username?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reactions: {
        Row: {
          created_at: string;
          emoji: string;
          message_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          emoji: string;
          message_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          emoji?: string;
          message_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reactions_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reactions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          id: string;
          reason: string;
          reporter_id: string;
          target_id: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          reason: string;
          reporter_id: string;
          target_id: string;
          target_type: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          reason?: string;
          reporter_id?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      thread_member_settings: {
        Row: {
          cleared_at: string | null;
          is_archived: boolean;
          is_muted: boolean;
          marked_unread: boolean;
          mute_until: string | null;
          read_receipts_enabled: boolean;
          thread_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cleared_at?: string | null;
          is_archived?: boolean;
          is_muted?: boolean;
          marked_unread?: boolean;
          mute_until?: string | null;
          read_receipts_enabled?: boolean;
          thread_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cleared_at?: string | null;
          is_archived?: boolean;
          is_muted?: boolean;
          marked_unread?: boolean;
          mute_until?: string | null;
          read_receipts_enabled?: boolean;
          thread_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thread_member_settings_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thread_member_settings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      thread_members: {
        Row: {
          added_by: string | null;
          joined_at: string;
          joined_by_invite: boolean;
          left_at: string | null;
          nickname: string | null;
          request_status: string;
          role: string;
          thread_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          joined_at?: string;
          joined_by_invite?: boolean;
          left_at?: string | null;
          nickname?: string | null;
          request_status?: string;
          role?: string;
          thread_id: string;
          user_id: string;
        };
        Update: {
          added_by?: string | null;
          joined_at?: string;
          joined_by_invite?: boolean;
          left_at?: string | null;
          nickname?: string | null;
          request_status?: string;
          role?: string;
          thread_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thread_members_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thread_members_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thread_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      thread_read_states: {
        Row: {
          last_delivered_at: string | null;
          last_delivered_message_id: string | null;
          last_read_at: string | null;
          last_read_message_id: string | null;
          thread_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          last_delivered_at?: string | null;
          last_delivered_message_id?: string | null;
          last_read_at?: string | null;
          last_read_message_id?: string | null;
          thread_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          last_delivered_at?: string | null;
          last_delivered_message_id?: string | null;
          last_read_at?: string | null;
          last_read_message_id?: string | null;
          thread_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thread_read_states_last_delivered_message_id_fkey";
            columns: ["last_delivered_message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thread_read_states_last_read_message_id_fkey";
            columns: ["last_read_message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thread_read_states_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "thread_read_states_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      threads: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          created_by: string;
          custom_emoji: string;
          direct_pair_key: string | null;
          id: string;
          invite_code: string | null;
          last_message_at: string;
          theme_id: string;
          title: string | null;
          type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          created_by: string;
          custom_emoji?: string;
          direct_pair_key?: string | null;
          id?: string;
          invite_code?: string | null;
          last_message_at?: string;
          theme_id?: string;
          title?: string | null;
          type: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          created_by?: string;
          custom_emoji?: string;
          direct_pair_key?: string | null;
          id?: string;
          invite_code?: string | null;
          last_message_at?: string;
          theme_id?: string;
          title?: string | null;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "threads_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_activity: {
        Row: {
          last_active_at: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          last_active_at?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          last_active_at?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_activity_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_preferences: {
        Row: {
          active_status_enabled: boolean;
          browser_notifications: boolean;
          dark_mode: string;
          do_not_disturb: boolean;
          sound_enabled: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          active_status_enabled?: boolean;
          browser_notifications?: boolean;
          dark_mode?: string;
          do_not_disturb?: boolean;
          sound_enabled?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          active_status_enabled?: boolean;
          browser_notifications?: boolean;
          dark_mode?: string;
          do_not_disturb?: boolean;
          sound_enabled?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_message_request: {
        Args: { p_thread_id: string };
        Returns: undefined;
      };
      add_group_member: {
        Args: { p_thread_id: string; p_user_id: string };
        Returns: undefined;
      };
      cancel_friend_request: {
        Args: { p_request_id: string };
        Returns: undefined;
      };
      check_server_rate_limit: {
        Args: {
          p_action: string;
          p_max_count: number;
          p_rate_key: string;
          p_window_seconds: number;
        };
        Returns: boolean;
      };
      create_direct_thread: {
        Args: { p_target_user_id: string };
        Returns: string;
      };
      create_group_thread: {
        Args: { p_avatar_url?: string; p_member_ids: string[]; p_title: string };
        Returns: string;
      };
      decline_call_atomic: {
        Args: { p_call_id: string; p_user_id: string };
        Returns: {
          call_type: string;
          initiator_id: string;
          outcome: string;
          thread_id: string;
        }[];
      };
      decline_message_request: {
        Args: { p_thread_id: string };
        Returns: undefined;
      };
      find_user_id_by_exact_email: {
        Args: { p_email: string };
        Returns: string;
      };
      generate_or_revoke_invite_code: {
        Args: { p_action: string; p_thread_id: string };
        Returns: string;
      };
      join_call_atomic: {
        Args: { p_call_id: string; p_user_id: string };
        Returns: {
          active_count: number;
          call_status: string;
          max_participants: number;
          room_name: string;
          status: string;
        }[];
      };
      join_thread_by_invite: {
        Args: { p_invite_code: string };
        Returns: string;
      };
      respond_friend_request: {
        Args: { p_action: string; p_request_id: string };
        Returns: Json;
      };
      search_messages_in_thread: {
        Args: { p_limit?: number; p_query: string; p_thread_id: string };
        Returns: {
          client_message_id: string;
          content: string | null;
          created_at: string;
          id: string;
          is_unsent: boolean;
          metadata: NonNullable<Json>;
          reply_to_message_id: string | null;
          sender_id: string;
          thread_id: string;
          type: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "messages";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      search_profiles_public: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          avatar_url: string;
          display_name: string;
          id: string;
          last_active_at: string;
          username: string;
        }[];
      };
      send_friend_request: {
        Args: { p_message?: string; p_target_user_id: string };
        Returns: Json;
      };
      unfriend_user: { Args: { p_target_user_id: string }; Returns: undefined };
      unsend_message: { Args: { p_message_id: string }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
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
    Enums: {},
  },
} as const;
