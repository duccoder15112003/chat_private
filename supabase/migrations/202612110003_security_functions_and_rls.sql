-- SPDX-License-Identifier: MIT
-- Migration 0003: SECURITY DEFINER anti-recursion helpers, RLS policies, and integrity triggers

-- ============================================================================
-- 1. SECURITY DEFINER Anti-Recursion Helpers in private schema
-- ============================================================================

CREATE OR REPLACE FUNCTION private.is_thread_member(p_thread_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.thread_members tm
    WHERE tm.thread_id = p_thread_id
      AND tm.user_id = auth.uid()
      AND tm.left_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION private.is_thread_admin(p_thread_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.thread_members tm
    WHERE tm.thread_id = p_thread_id
      AND tm.user_id = auth.uid()
      AND tm.left_at IS NULL
      AND tm.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_blocked_between(p_user_a uuid, p_user_b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT p_user_a IS NOT NULL
    AND p_user_b IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.blocks b
      WHERE (b.blocker_id = p_user_a AND b.blocked_id = p_user_b)
         OR (b.blocker_id = p_user_b AND b.blocked_id = p_user_a)
    );
$$;

CREATE OR REPLACE FUNCTION private.can_send_to_thread(p_thread_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND private.is_thread_member(p_thread_id)
    AND EXISTS (
      SELECT 1
      FROM public.threads t
      WHERE t.id = p_thread_id
        AND (
          t.type <> 'direct'
          OR NOT EXISTS (
            SELECT 1
            FROM public.thread_members tm_other
            WHERE tm_other.thread_id = t.id
              AND tm_other.user_id <> auth.uid()
              AND private.is_blocked_between(auth.uid(), tm_other.user_id)
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION private.can_view_read_receipt(
  p_thread_id uuid,
  p_target_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND private.is_thread_member(p_thread_id)
    AND EXISTS (
      SELECT 1
      FROM public.thread_members tm_me
      WHERE tm_me.thread_id = p_thread_id
        AND tm_me.user_id = auth.uid()
        AND tm_me.left_at IS NULL
        AND tm_me.request_status = 'accepted'
    )
    AND EXISTS (
      SELECT 1
      FROM public.thread_members tm_target
      WHERE tm_target.thread_id = p_thread_id
        AND tm_target.user_id = p_target_user_id
        AND tm_target.left_at IS NULL
        AND tm_target.request_status = 'accepted'
    )
    AND coalesce(
      (
        SELECT tms.read_receipts_enabled
        FROM public.thread_member_settings tms
        WHERE tms.thread_id = p_thread_id
          AND tms.user_id = auth.uid()
      ),
      true
    )
    AND coalesce(
      (
        SELECT tms.read_receipts_enabled
        FROM public.thread_member_settings tms
        WHERE tms.thread_id = p_thread_id
          AND tms.user_id = p_target_user_id
      ),
      true
    );
$$;

CREATE OR REPLACE FUNCTION private.is_message_accessible(p_message_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.messages m
    LEFT JOIN public.thread_member_settings tms
      ON tms.thread_id = m.thread_id
      AND tms.user_id = auth.uid()
    WHERE m.id = p_message_id
      AND private.is_thread_member(m.thread_id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.hidden_messages hm
        WHERE hm.message_id = m.id
          AND hm.user_id = auth.uid()
      )
      AND m.created_at > coalesce(tms.cleared_at, '-infinity'::timestamptz)
  );
$$;

CREATE OR REPLACE FUNCTION private.is_active_status_visible(p_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    p_target_user_id = auth.uid()
    OR (
      EXISTS (
        SELECT 1
        FROM public.user_preferences up
        WHERE up.user_id = p_target_user_id
          AND up.active_status_enabled = true
      )
      AND NOT private.is_blocked_between(auth.uid(), p_target_user_id)
    )
  );
$$;

CREATE OR REPLACE FUNCTION private.can_signal_user(p_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND p_target_user_id IS NOT NULL
    AND p_target_user_id <> auth.uid()
    AND NOT private.is_blocked_between(auth.uid(), p_target_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.thread_members tm_me
      JOIN public.thread_members tm_target
        ON tm_target.thread_id = tm_me.thread_id
      WHERE tm_me.user_id = auth.uid()
        AND tm_me.left_at IS NULL
        AND tm_target.user_id = p_target_user_id
        AND tm_target.left_at IS NULL
    );
$$;

REVOKE ALL ON FUNCTION private.is_thread_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_thread_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_blocked_between(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_send_to_thread(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_view_read_receipt(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_message_accessible(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_active_status_visible(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_signal_user(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_thread_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_thread_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_blocked_between(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_send_to_thread(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_view_read_receipt(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_message_accessible(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_active_status_visible(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_signal_user(uuid) TO authenticated, service_role;

-- ============================================================================
-- 2. Enable Row Level Security (Default Deny, Zero anon Policies)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.thread_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.thread_member_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.thread_read_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pinned_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hidden_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY profiles_select_authenticated
  ON public.profiles FOR SELECT TO authenticated
  USING (true);

CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- user_activity
CREATE POLICY user_activity_select_visible
  ON public.user_activity FOR SELECT TO authenticated
  USING (private.is_active_status_visible(user_id));

CREATE POLICY user_activity_insert_own
  ON public.user_activity FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY user_activity_update_own
  ON public.user_activity FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- user_preferences
CREATE POLICY user_preferences_select_own
  ON public.user_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY user_preferences_insert_own
  ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY user_preferences_update_own
  ON public.user_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- contacts
CREATE POLICY contacts_select_own
  ON public.contacts FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY contacts_insert_own
  ON public.contacts FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY contacts_delete_own
  ON public.contacts FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- blocks
CREATE POLICY blocks_select_own
  ON public.blocks FOR SELECT TO authenticated
  USING (blocker_id = auth.uid());

CREATE POLICY blocks_insert_own
  ON public.blocks FOR INSERT TO authenticated
  WITH CHECK (blocker_id = auth.uid());

CREATE POLICY blocks_delete_own
  ON public.blocks FOR DELETE TO authenticated
  USING (blocker_id = auth.uid());

-- threads (INSERT via RPC only; UPDATE guarded by enforce_threads_update trigger)
CREATE POLICY threads_select_member
  ON public.threads FOR SELECT TO authenticated
  USING (private.is_thread_member(id));

CREATE POLICY threads_update_member
  ON public.threads FOR UPDATE TO authenticated
  USING (private.can_send_to_thread(id))
  WITH CHECK (private.can_send_to_thread(id));

-- thread_members (UPDATE guarded by enforce_thread_member_update trigger)
CREATE POLICY thread_members_select_member
  ON public.thread_members FOR SELECT TO authenticated
  USING (private.is_thread_member(thread_id));

CREATE POLICY thread_members_insert_group_admin
  ON public.thread_members FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.threads t
      WHERE t.id = thread_id
        AND t.type = 'group'
    )
    AND private.is_thread_admin(thread_id)
    AND NOT private.is_blocked_between(auth.uid(), user_id)
    AND role = 'member'
    AND joined_by_invite = false
    AND left_at IS NULL
    AND request_status = 'accepted'
  );

CREATE POLICY thread_members_update_member
  ON public.thread_members FOR UPDATE TO authenticated
  USING (private.is_thread_member(thread_id))
  WITH CHECK (private.is_thread_member(thread_id));

-- thread_member_settings (strictly private per user)
CREATE POLICY thread_member_settings_select_own
  ON public.thread_member_settings FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND private.is_thread_member(thread_id));

CREATE POLICY thread_member_settings_insert_own
  ON public.thread_member_settings FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND private.is_thread_member(thread_id));

CREATE POLICY thread_member_settings_update_own
  ON public.thread_member_settings FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND private.is_thread_member(thread_id))
  WITH CHECK (user_id = auth.uid() AND private.is_thread_member(thread_id));

CREATE POLICY thread_member_settings_delete_own
  ON public.thread_member_settings FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND private.is_thread_member(thread_id));

-- thread_read_states
CREATE POLICY thread_read_states_select_allowed
  ON public.thread_read_states FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR private.can_view_read_receipt(thread_id, user_id)
  );

CREATE POLICY thread_read_states_insert_own
  ON public.thread_read_states FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND private.is_thread_member(thread_id));

CREATE POLICY thread_read_states_update_own
  ON public.thread_read_states FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND private.is_thread_member(thread_id))
  WITH CHECK (user_id = auth.uid() AND private.is_thread_member(thread_id));

-- messages (NO direct client UPDATE/DELETE policy; unsending runs via unsend_message RPC)
CREATE POLICY messages_select_accessible
  ON public.messages FOR SELECT TO authenticated
  USING (
    private.is_thread_member(thread_id)
    AND NOT EXISTS (
      SELECT 1
      FROM public.hidden_messages hm
      WHERE hm.message_id = messages.id
        AND hm.user_id = auth.uid()
    )
    AND created_at > coalesce(
      (
        SELECT tms.cleared_at
        FROM public.thread_member_settings tms
        WHERE tms.thread_id = messages.thread_id
          AND tms.user_id = auth.uid()
      ),
      '-infinity'::timestamptz
    )
  );

CREATE POLICY messages_insert_sender
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND type <> 'system'
    AND is_unsent = false
    AND private.can_send_to_thread(thread_id)
    AND private.check_rate_limit('send_message', 30, 10)
  );

-- attachments (SELECT only; mutations via supabaseAdmin / unsend_message RPC)
CREATE POLICY attachments_select_accessible
  ON public.attachments FOR SELECT TO authenticated
  USING (private.is_message_accessible(message_id));

-- reactions
CREATE POLICY reactions_select_accessible
  ON public.reactions FOR SELECT TO authenticated
  USING (private.is_message_accessible(message_id));

CREATE POLICY reactions_insert_own
  ON public.reactions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND private.is_message_accessible(message_id)
    AND EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_id
        AND m.is_unsent = false
        AND private.can_send_to_thread(m.thread_id)
    )
  );

CREATE POLICY reactions_update_own
  ON public.reactions FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND private.is_message_accessible(message_id)
    AND EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_id
        AND m.is_unsent = false
        AND private.can_send_to_thread(m.thread_id)
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND private.is_message_accessible(message_id)
    AND EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_id
        AND m.is_unsent = false
        AND private.can_send_to_thread(m.thread_id)
    )
  );

CREATE POLICY reactions_delete_own
  ON public.reactions FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND private.is_message_accessible(message_id)
  );

-- pinned_messages
CREATE POLICY pinned_messages_select_member
  ON public.pinned_messages FOR SELECT TO authenticated
  USING (private.is_thread_member(thread_id));

CREATE POLICY pinned_messages_insert_member
  ON public.pinned_messages FOR INSERT TO authenticated
  WITH CHECK (
    pinned_by = auth.uid()
    AND private.is_thread_member(thread_id)
    AND private.can_send_to_thread(thread_id)
    AND EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_id
        AND m.thread_id = pinned_messages.thread_id
        AND m.is_unsent = false
    )
  );

CREATE POLICY pinned_messages_delete_member
  ON public.pinned_messages FOR DELETE TO authenticated
  USING (
    private.is_thread_member(thread_id)
    AND private.can_send_to_thread(thread_id)
  );

-- hidden_messages
CREATE POLICY hidden_messages_select_own
  ON public.hidden_messages FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY hidden_messages_insert_own
  ON public.hidden_messages FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_id
        AND private.is_thread_member(m.thread_id)
    )
  );

CREATE POLICY hidden_messages_delete_own
  ON public.hidden_messages FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- polls
CREATE POLICY polls_select_accessible
  ON public.polls FOR SELECT TO authenticated
  USING (private.is_message_accessible(message_id));

CREATE POLICY polls_insert_sender
  ON public.polls FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_id
        AND m.sender_id = auth.uid()
        AND m.type = 'poll'
        AND m.is_unsent = false
        AND private.can_send_to_thread(m.thread_id)
    )
  );

-- poll_options
CREATE POLICY poll_options_select_accessible
  ON public.poll_options FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.polls p
      WHERE p.id = poll_id
        AND private.is_message_accessible(p.message_id)
    )
  );

CREATE POLICY poll_options_insert_sender
  ON public.poll_options FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.polls p
      JOIN public.messages m ON m.id = p.message_id
      WHERE p.id = poll_id
        AND m.sender_id = auth.uid()
        AND m.type = 'poll'
        AND m.is_unsent = false
    )
  );

-- poll_votes
CREATE POLICY poll_votes_select_accessible
  ON public.poll_votes FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.polls p
      WHERE p.id = poll_id
        AND private.is_message_accessible(p.message_id)
    )
  );

CREATE POLICY poll_votes_insert_own
  ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.polls p
      JOIN public.messages m ON m.id = p.message_id
      WHERE p.id = poll_id
        AND m.is_unsent = false
        AND private.is_message_accessible(p.message_id)
        AND private.can_send_to_thread(m.thread_id)
    )
  );

CREATE POLICY poll_votes_delete_own
  ON public.poll_votes FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.polls p
      WHERE p.id = poll_id
        AND private.is_message_accessible(p.message_id)
    )
  );

-- reports
CREATE POLICY reports_select_own
  ON public.reports FOR SELECT TO authenticated
  USING (reporter_id = auth.uid());

CREATE POLICY reports_insert_own
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND private.check_rate_limit('create_report', 10, 3600)
  );

-- calls & call_participants (SELECT only for active thread members; mutations via server API)
CREATE POLICY calls_select_member
  ON public.calls FOR SELECT TO authenticated
  USING (private.is_thread_member(thread_id));

CREATE POLICY call_participants_select_member
  ON public.call_participants FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.calls c
      WHERE c.id = call_id
        AND private.is_thread_member(c.thread_id)
    )
  );

-- push_subscriptions
CREATE POLICY push_subscriptions_select_own
  ON public.push_subscriptions FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY push_subscriptions_insert_own
  ON public.push_subscriptions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY push_subscriptions_delete_own
  ON public.push_subscriptions FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ============================================================================
-- 3. realtime.messages RLS (Private Broadcast Channels)
-- ============================================================================

-- RLS is already enabled on realtime.messages by Supabase (`supabase_realtime_admin`).
-- supautils allows postgres to manage policies without ALTER TABLE ownership.

DROP POLICY IF EXISTS realtime_messages_select_private ON realtime.messages;
CREATE POLICY realtime_messages_select_private
  ON realtime.messages FOR SELECT TO authenticated
  USING (
    (
      realtime.topic() ~* '^thread:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND private.is_thread_member(split_part(realtime.topic(), ':', 2)::uuid)
    )
    OR (
      realtime.topic() ~* '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND split_part(realtime.topic(), ':', 2)::uuid = auth.uid()
    )
  );

DROP POLICY IF EXISTS realtime_messages_insert_private ON realtime.messages;
CREATE POLICY realtime_messages_insert_private
  ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK (
    (
      realtime.topic() ~* '^thread:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND private.is_thread_member(split_part(realtime.topic(), ':', 2)::uuid)
    )
    OR (
      realtime.topic() ~* '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND private.can_signal_user(split_part(realtime.topic(), ':', 2)::uuid)
    )
  );

-- ============================================================================
-- 4. Integrity & Column-Lock Triggers
-- ============================================================================

CREATE OR REPLACE FUNCTION private.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_touch_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

CREATE TRIGGER user_activity_touch_updated_at
  BEFORE UPDATE ON public.user_activity
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

CREATE TRIGGER user_preferences_touch_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

CREATE TRIGGER thread_member_settings_touch_updated_at
  BEFORE UPDATE ON public.thread_member_settings
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

CREATE TRIGGER thread_read_states_touch_updated_at
  BEFORE UPDATE ON public.thread_read_states
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

CREATE TRIGGER messages_touch_updated_at
  BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

-- threads column-lock & admin check (SECURITY INVOKER so current_user distinguishes client vs SECURITY DEFINER RPC)
CREATE OR REPLACE FUNCTION private.enforce_threads_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, private, pg_temp
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.direct_pair_key IS DISTINCT FROM OLD.direct_pair_key
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.last_message_at IS DISTINCT FROM OLD.last_message_at THEN
    RAISE EXCEPTION 'Immutable thread column cannot be modified by client';
  END IF;

  IF NEW.title IS DISTINCT FROM OLD.title
     OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
     OR NEW.invite_code IS DISTINCT FROM OLD.invite_code THEN
    IF OLD.type <> 'group' OR NOT private.is_thread_admin(OLD.id) THEN
      RAISE EXCEPTION 'Only group admins may update title, avatar_url, or invite_code';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER threads_enforce_update
  BEFORE UPDATE ON public.threads
  FOR EACH ROW EXECUTE FUNCTION private.enforce_threads_update();

-- thread_members column-lock, admin check & sole-member demotion guard (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION private.enforce_thread_member_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_thread_type text;
  v_uid uuid := auth.uid();
  v_has_other_active boolean;
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF NEW.thread_id IS DISTINCT FROM OLD.thread_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.added_by IS DISTINCT FROM OLD.added_by
     OR NEW.joined_by_invite IS DISTINCT FROM OLD.joined_by_invite
     OR NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
    RAISE EXCEPTION 'Immutable thread_members column cannot be modified';
  END IF;

  IF OLD.left_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot modify departed thread member directly';
  END IF;

  SELECT t.type
  INTO v_thread_type
  FROM public.threads t
  WHERE t.id = OLD.thread_id;

  IF NEW.nickname IS DISTINCT FROM OLD.nickname THEN
    IF NOT private.is_thread_member(OLD.thread_id) THEN
      RAISE EXCEPTION 'Only active thread members may update nicknames';
    END IF;
  END IF;

  IF NEW.request_status IS DISTINCT FROM OLD.request_status THEN
    IF OLD.user_id <> v_uid
       OR OLD.request_status <> 'pending'
       OR NEW.request_status <> 'accepted' THEN
      RAISE EXCEPTION 'Invalid request_status transition';
    END IF;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF v_thread_type <> 'group' OR NOT private.is_thread_admin(OLD.thread_id) THEN
      RAISE EXCEPTION 'Only group admins may change member roles';
    END IF;
  END IF;

  IF NEW.left_at IS DISTINCT FROM OLD.left_at THEN
    IF NEW.left_at IS NULL THEN
      RAISE EXCEPTION 'Cannot clear left_at directly';
    END IF;
    IF OLD.user_id <> v_uid
       AND NOT (v_thread_type = 'group' AND private.is_thread_admin(OLD.thread_id)) THEN
      RAISE EXCEPTION 'Only the member or a group admin may remove a member';
    END IF;
  END IF;

  -- Last-admin demotion guard when staying active
  IF v_thread_type = 'group'
     AND OLD.role = 'admin'
     AND NEW.role = 'member'
     AND NEW.left_at IS NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.thread_members tm
      WHERE tm.thread_id = OLD.thread_id
        AND tm.user_id <> OLD.user_id
        AND tm.left_at IS NULL
    )
    INTO v_has_other_active;

    IF NOT v_has_other_active THEN
      RAISE EXCEPTION 'Cannot demote the sole active member of a group';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER thread_members_enforce_update
  BEFORE UPDATE ON public.thread_members
  FOR EACH ROW EXECUTE FUNCTION private.enforce_thread_member_update();

-- Last-admin auto-promotion AFTER UPDATE (SECURITY DEFINER so promotion bypasses caller admin check)
CREATE OR REPLACE FUNCTION private.ensure_group_has_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_thread_type text;
  v_has_admin boolean;
  v_next_admin_id uuid;
BEGIN
  IF OLD.left_at IS NULL
     AND (
       NEW.left_at IS NOT NULL
       OR (OLD.role = 'admin' AND NEW.role = 'member')
     ) THEN
    SELECT t.type
    INTO v_thread_type
    FROM public.threads t
    WHERE t.id = NEW.thread_id;

    IF v_thread_type = 'group' THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.thread_members tm
        WHERE tm.thread_id = NEW.thread_id
          AND tm.left_at IS NULL
          AND tm.role = 'admin'
      )
      INTO v_has_admin;

      IF NOT v_has_admin THEN
        SELECT tm.user_id
        INTO v_next_admin_id
        FROM public.thread_members tm
        WHERE tm.thread_id = NEW.thread_id
          AND tm.left_at IS NULL
        ORDER BY tm.joined_at ASC, tm.user_id ASC
        LIMIT 1;

        IF v_next_admin_id IS NOT NULL THEN
          UPDATE public.thread_members
          SET role = 'admin'
          WHERE thread_id = NEW.thread_id
            AND user_id = v_next_admin_id;
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER thread_members_ensure_group_admin
  AFTER UPDATE ON public.thread_members
  FOR EACH ROW EXECUTE FUNCTION private.ensure_group_has_admin();

-- messages BEFORE INSERT: verify reply_to_message_id belongs to same thread
CREATE OR REPLACE FUNCTION private.enforce_message_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  IF NEW.reply_to_message_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.messages rm
      WHERE rm.id = NEW.reply_to_message_id
        AND rm.thread_id = NEW.thread_id
    ) THEN
      RAISE EXCEPTION 'Reply target message must belong to the same thread';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER messages_enforce_insert
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION private.enforce_message_insert();

-- messages AFTER INSERT: sync threads.last_message_at & auto-accept sender's pending request
CREATE OR REPLACE FUNCTION private.sync_thread_last_message_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  UPDATE public.threads
  SET last_message_at = GREATEST(last_message_at, NEW.created_at),
      updated_at = now()
  WHERE id = NEW.thread_id;

  IF NEW.type <> 'system' THEN
    UPDATE public.thread_members
    SET request_status = 'accepted'
    WHERE thread_id = NEW.thread_id
      AND user_id = NEW.sender_id
      AND left_at IS NULL
      AND request_status = 'pending';
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER messages_sync_thread_last_message_at
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION private.sync_thread_last_message_at();

-- poll_votes BEFORE INSERT: enforce single choice when allows_multiple = false
CREATE OR REPLACE FUNCTION private.enforce_poll_vote_single_choice()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_allows_multiple boolean;
BEGIN
  SELECT p.allows_multiple
  INTO v_allows_multiple
  FROM public.polls p
  WHERE p.id = NEW.poll_id;

  IF v_allows_multiple = false THEN
    DELETE FROM public.poll_votes
    WHERE poll_id = NEW.poll_id
      AND user_id = NEW.user_id
      AND option_id <> NEW.option_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER poll_votes_enforce_single_choice
  BEFORE INSERT ON public.poll_votes
  FOR EACH ROW EXECUTE FUNCTION private.enforce_poll_vote_single_choice();

REVOKE ALL ON FUNCTION private.touch_updated_at() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.enforce_threads_update() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.enforce_thread_member_update() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.ensure_group_has_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.enforce_message_insert() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.sync_thread_last_message_at() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.enforce_poll_vote_single_choice() FROM PUBLIC, anon;

-- Defense-in-depth SQL privilege hardening: zero anon access & lock server-only mutations
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE INSERT, DELETE ON public.threads FROM authenticated;
REVOKE UPDATE, DELETE ON public.messages FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.attachments FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.calls FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.call_participants FROM authenticated;
