-- SPDX-License-Identifier: MIT
-- Migration 0004: Public SECURITY DEFINER RPCs and Realtime private broadcast triggers

-- ============================================================================
-- 1. Public RPCs
-- ============================================================================

-- 1.1 create_direct_thread(p_target_user_id uuid)
CREATE OR REPLACE FUNCTION public.create_direct_thread(p_target_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pair_key text;
  v_thread_id uuid;
  v_recipient_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_target_user_id IS NULL OR p_target_user_id = v_uid THEN
    RAISE EXCEPTION 'Invalid target user';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_target_user_id) THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;

  IF private.is_blocked_between(v_uid, p_target_user_id) THEN
    RAISE EXCEPTION 'Cannot create conversation due to block settings';
  END IF;

  v_pair_key := least(v_uid::text, p_target_user_id::text)
    || ':' || greatest(v_uid::text, p_target_user_id::text);

  INSERT INTO public.threads (type, direct_pair_key, created_by)
  VALUES ('direct', v_pair_key, v_uid)
  ON CONFLICT (direct_pair_key) DO NOTHING;

  SELECT t.id
  INTO v_thread_id
  FROM public.threads t
  WHERE t.direct_pair_key = v_pair_key;

  SELECT CASE
    WHEN EXISTS (
      SELECT 1
      FROM public.contacts c
      WHERE c.user_id = p_target_user_id
        AND c.contact_user_id = v_uid
    ) THEN 'accepted'
    ELSE 'pending'
  END
  INTO v_recipient_status;

  INSERT INTO public.thread_members (thread_id, user_id, role, added_by, request_status)
  VALUES (v_thread_id, v_uid, 'member', v_uid, 'accepted')
  ON CONFLICT (thread_id, user_id) DO UPDATE
    SET left_at = NULL,
        request_status = 'accepted';

  INSERT INTO public.thread_members (thread_id, user_id, role, added_by, request_status)
  VALUES (v_thread_id, p_target_user_id, 'member', v_uid, v_recipient_status)
  ON CONFLICT (thread_id, user_id) DO NOTHING;

  RETURN v_thread_id;
END;
$$;

-- 1.2 create_group_thread(p_title text, p_member_ids uuid[], p_avatar_url text DEFAULT NULL)
CREATE OR REPLACE FUNCTION public.create_group_thread(
  p_title text,
  p_member_ids uuid[],
  p_avatar_url text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_title text;
  v_avatar_url text;
  v_valid_members uuid[];
  v_thread_id uuid;
  v_creator_name text;
  v_member_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT private.check_rate_limit('create_group', 10, 3600) THEN
    RAISE EXCEPTION 'Rate limit exceeded for create_group';
  END IF;

  v_title := nullif(trim(coalesce(p_title, '')), '');
  IF v_title IS NOT NULL AND char_length(v_title) > 100 THEN
    RAISE EXCEPTION 'Group title must be 100 characters or fewer';
  END IF;

  v_avatar_url := nullif(trim(coalesce(p_avatar_url, '')), '');
  IF v_avatar_url IS NOT NULL AND (char_length(v_avatar_url) > 500 OR v_avatar_url !~ '^https://') THEN
    RAISE EXCEPTION 'Invalid group avatar URL';
  END IF;

  SELECT coalesce(array_agg(DISTINCT p.id), ARRAY[]::uuid[])
  INTO v_valid_members
  FROM unnest(coalesce(p_member_ids, ARRAY[]::uuid[])) AS raw_id
  JOIN public.profiles p ON p.id = raw_id
  WHERE p.id <> v_uid
    AND NOT private.is_blocked_between(v_uid, p.id);

  IF coalesce(array_length(v_valid_members, 1), 0) < 2 THEN
    RAISE EXCEPTION 'A group chat requires at least 2 other valid non-blocked members';
  END IF;

  INSERT INTO public.threads (type, direct_pair_key, title, avatar_url, created_by)
  VALUES ('group', NULL, v_title, v_avatar_url, v_uid)
  RETURNING id INTO v_thread_id;

  INSERT INTO public.thread_members (thread_id, user_id, role, added_by, request_status)
  VALUES (v_thread_id, v_uid, 'admin', v_uid, 'accepted');

  FOREACH v_member_id IN ARRAY v_valid_members LOOP
    INSERT INTO public.thread_members (thread_id, user_id, role, added_by, request_status)
    VALUES (v_thread_id, v_member_id, 'member', v_uid, 'accepted');
  END LOOP;

  SELECT p.display_name
  INTO v_creator_name
  FROM public.profiles p
  WHERE p.id = v_uid;

  INSERT INTO public.messages (client_message_id, thread_id, sender_id, type, content, metadata)
  VALUES (
    gen_random_uuid(),
    v_thread_id,
    v_uid,
    'system',
    coalesce(v_creator_name, 'Nguoi dung') || ' đã tạo nhóm.',
    jsonb_build_object('action', 'group_created')
  );

  RETURN v_thread_id;
END;
$$;

-- 1.3 add_group_member(p_thread_id uuid, p_user_id uuid)
CREATE OR REPLACE FUNCTION public.add_group_member(
  p_thread_id uuid,
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_actor_name text;
  v_target_name text;
  v_already_active boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_user_id IS NULL OR p_user_id = v_uid THEN
    RAISE EXCEPTION 'Invalid target user';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.threads t
    WHERE t.id = p_thread_id
      AND t.type = 'group'
  ) THEN
    RAISE EXCEPTION 'Group thread not found';
  END IF;

  IF NOT private.is_thread_admin(p_thread_id) THEN
    RAISE EXCEPTION 'Only group admins may add members';
  END IF;

  SELECT p.display_name
  INTO v_target_name
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF v_target_name IS NULL THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;

  IF private.is_blocked_between(v_uid, p_user_id) THEN
    RAISE EXCEPTION 'Cannot add blocked user to group';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.thread_members tm
    WHERE tm.thread_id = p_thread_id
      AND tm.user_id = p_user_id
      AND tm.left_at IS NULL
  )
  INTO v_already_active;

  IF v_already_active THEN
    RETURN;
  END IF;

  INSERT INTO public.thread_members (
    thread_id,
    user_id,
    role,
    added_by,
    joined_by_invite,
    joined_at,
    left_at,
    request_status
  )
  VALUES (
    p_thread_id,
    p_user_id,
    'member',
    v_uid,
    false,
    now(),
    NULL,
    'accepted'
  )
  ON CONFLICT (thread_id, user_id) DO UPDATE
    SET left_at = NULL,
        role = 'member',
        joined_by_invite = false,
        added_by = v_uid,
        joined_at = now(),
        request_status = 'accepted';

  SELECT p.display_name
  INTO v_actor_name
  FROM public.profiles p
  WHERE p.id = v_uid;

  INSERT INTO public.messages (client_message_id, thread_id, sender_id, type, content, metadata)
  VALUES (
    gen_random_uuid(),
    p_thread_id,
    v_uid,
    'system',
    coalesce(v_actor_name, 'Quản trị viên') || ' đã thêm ' || v_target_name || ' vào nhóm.',
    jsonb_build_object('action', 'member_added', 'target_user_id', p_user_id)
  );
END;
$$;

-- 1.4 join_thread_by_invite(p_invite_code text)
CREATE OR REPLACE FUNCTION public.join_thread_by_invite(p_invite_code text)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := trim(coalesce(p_invite_code, ''));
  v_thread_id uuid;
  v_user_name text;
  v_already_active boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_code = '' THEN
    RAISE EXCEPTION 'Invalid invite code';
  END IF;

  SELECT t.id
  INTO v_thread_id
  FROM public.threads t
  WHERE t.type = 'group'
    AND t.invite_code = v_code;

  IF v_thread_id IS NULL THEN
    RAISE EXCEPTION 'Invite code is invalid or has been revoked';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.thread_members tm
    WHERE tm.thread_id = v_thread_id
      AND tm.left_at IS NULL
      AND tm.role = 'admin'
      AND private.is_blocked_between(v_uid, tm.user_id)
  ) THEN
    RAISE EXCEPTION 'Cannot join this group due to block settings';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.thread_members tm
    WHERE tm.thread_id = v_thread_id
      AND tm.user_id = v_uid
      AND tm.left_at IS NULL
  )
  INTO v_already_active;

  IF v_already_active THEN
    RETURN v_thread_id;
  END IF;

  INSERT INTO public.thread_members (
    thread_id,
    user_id,
    role,
    added_by,
    joined_by_invite,
    joined_at,
    left_at,
    request_status
  )
  VALUES (
    v_thread_id,
    v_uid,
    'member',
    NULL,
    true,
    now(),
    NULL,
    'accepted'
  )
  ON CONFLICT (thread_id, user_id) DO UPDATE
    SET left_at = NULL,
        role = 'member',
        joined_by_invite = true,
        added_by = NULL,
        joined_at = now(),
        request_status = 'accepted';

  SELECT p.display_name
  INTO v_user_name
  FROM public.profiles p
  WHERE p.id = v_uid;

  INSERT INTO public.messages (client_message_id, thread_id, sender_id, type, content, metadata)
  VALUES (
    gen_random_uuid(),
    v_thread_id,
    v_uid,
    'system',
    coalesce(v_user_name, 'Thành viên') || ' đã tham gia nhóm qua liên kết mời.',
    jsonb_build_object('action', 'member_joined_invite', 'user_id', v_uid)
  );

  RETURN v_thread_id;
END;
$$;

-- 1.5 generate_or_revoke_invite_code(p_thread_id uuid, p_action text)
CREATE OR REPLACE FUNCTION public.generate_or_revoke_invite_code(
  p_thread_id uuid,
  p_action text
)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.threads t
    WHERE t.id = p_thread_id
      AND t.type = 'group'
  ) THEN
    RAISE EXCEPTION 'Group thread not found';
  END IF;

  IF NOT private.is_thread_admin(p_thread_id) THEN
    RAISE EXCEPTION 'Only group admins may manage invite codes';
  END IF;

  IF p_action = 'revoke' THEN
    UPDATE public.threads
    SET invite_code = NULL,
        updated_at = now()
    WHERE id = p_thread_id;

    RETURN NULL;
  ELSIF p_action = 'generate' THEN
    v_code := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');

    UPDATE public.threads
    SET invite_code = v_code,
        updated_at = now()
    WHERE id = p_thread_id;

    RETURN v_code;
  ELSE
    RAISE EXCEPTION 'Invalid action: must be generate or revoke';
  END IF;
END;
$$;

-- 1.6 unsend_message(p_message_id uuid)
CREATE OR REPLACE FUNCTION public.unsend_message(p_message_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_msg record;
  v_attachments jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT m.id, m.thread_id, m.sender_id, m.is_unsent
  INTO v_msg
  FROM public.messages m
  WHERE m.id = p_message_id
  FOR UPDATE;

  IF v_msg.id IS NULL OR v_msg.sender_id <> v_uid THEN
    RAISE EXCEPTION 'Message not found or forbidden';
  END IF;

  IF v_msg.is_unsent THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'cloudinary_public_id', a.cloudinary_public_id,
        'resource_type', a.resource_type,
        'delivery_type', a.delivery_type
      )
    ),
    '[]'::jsonb
  )
  INTO v_attachments
  FROM public.attachments a
  WHERE a.message_id = p_message_id;

  DELETE FROM public.attachments
  WHERE message_id = p_message_id;

  DELETE FROM public.pinned_messages
  WHERE message_id = p_message_id;

  UPDATE public.messages
  SET is_unsent = true,
      content = NULL,
      metadata = '{}'::jsonb,
      updated_at = now()
  WHERE id = p_message_id;

  RETURN v_attachments;
END;
$$;

-- 1.7 accept_message_request(p_thread_id uuid)
CREATE OR REPLACE FUNCTION public.accept_message_request(p_thread_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.thread_members
  SET request_status = 'accepted'
  WHERE thread_id = p_thread_id
    AND user_id = v_uid
    AND left_at IS NULL
    AND request_status = 'pending';
END;
$$;

-- 1.8 decline_message_request(p_thread_id uuid)
CREATE OR REPLACE FUNCTION public.decline_message_request(p_thread_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT private.is_thread_member(p_thread_id) THEN
    RAISE EXCEPTION 'Not a member of this thread';
  END IF;

  INSERT INTO public.thread_member_settings (
    thread_id,
    user_id,
    cleared_at,
    is_archived,
    updated_at
  )
  VALUES (p_thread_id, v_uid, now(), true, now())
  ON CONFLICT (thread_id, user_id) DO UPDATE
    SET cleared_at = now(),
        is_archived = true,
        updated_at = now();

  UPDATE public.thread_members
  SET left_at = now()
  WHERE thread_id = p_thread_id
    AND user_id = v_uid
    AND request_status = 'pending'
    AND left_at IS NULL;
END;
$$;

-- 1.9 search_profiles_public(p_query text, p_limit int DEFAULT 20)
CREATE OR REPLACE FUNCTION public.search_profiles_public(
  p_query text,
  p_limit int DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  last_active_at timestamptz
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_query text := trim(coalesce(p_query, ''));
  v_escaped text;
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT private.check_rate_limit('search_users', 30, 60) THEN
    RAISE EXCEPTION 'Rate limit exceeded for search_users';
  END IF;

  IF char_length(v_query) < 1 THEN
    RETURN;
  END IF;

  v_escaped := regexp_replace(v_query, '([\\_%])', '\\\1', 'g');

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    CASE
      WHEN coalesce(up.active_status_enabled, true) THEN ua.last_active_at
      ELSE NULL
    END AS last_active_at
  FROM public.profiles p
  LEFT JOIN public.user_preferences up ON up.user_id = p.id
  LEFT JOIN public.user_activity ua ON ua.user_id = p.id
  WHERE p.id <> v_uid
    AND NOT private.is_blocked_between(v_uid, p.id)
    AND (
      private.f_unaccent(p.display_name) ILIKE ('%' || private.f_unaccent(v_escaped) || '%') ESCAPE '\'
      OR p.username ILIKE ('%' || lower(v_escaped) || '%') ESCAPE '\'
    )
  ORDER BY
    CASE WHEN lower(p.username) = lower(v_query) THEN 0 ELSE 1 END,
    similarity(private.f_unaccent(p.display_name), private.f_unaccent(v_query)) DESC,
    p.display_name ASC
  LIMIT v_limit;
END;
$$;

-- 1.10 search_messages_in_thread(p_thread_id uuid, p_query text, p_limit int DEFAULT 30)
CREATE OR REPLACE FUNCTION public.search_messages_in_thread(
  p_thread_id uuid,
  p_query text,
  p_limit int DEFAULT 30
)
RETURNS SETOF public.messages
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_query text := trim(coalesce(p_query, ''));
  v_escaped text;
  v_limit int := least(greatest(coalesce(p_limit, 30), 1), 50);
  v_cleared_at timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT private.is_thread_member(p_thread_id) THEN
    RAISE EXCEPTION 'Not a member of this thread';
  END IF;

  IF char_length(v_query) < 1 THEN
    RETURN;
  END IF;

  SELECT coalesce(tms.cleared_at, '-infinity'::timestamptz)
  INTO v_cleared_at
  FROM public.thread_member_settings tms
  WHERE tms.thread_id = p_thread_id
    AND tms.user_id = v_uid;

  v_cleared_at := coalesce(v_cleared_at, '-infinity'::timestamptz);
  v_escaped := regexp_replace(v_query, '([\\_%])', '\\\1', 'g');

  RETURN QUERY
  SELECT m.*
  FROM public.messages m
  WHERE m.thread_id = p_thread_id
    AND m.is_unsent = false
    AND m.content IS NOT NULL
    AND m.created_at > v_cleared_at
    AND NOT EXISTS (
      SELECT 1
      FROM public.hidden_messages hm
      WHERE hm.message_id = m.id
        AND hm.user_id = v_uid
    )
    AND private.f_unaccent(m.content) ILIKE ('%' || private.f_unaccent(v_escaped) || '%') ESCAPE '\'
  ORDER BY m.created_at DESC, m.id DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.create_direct_thread(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_group_thread(text, uuid[], text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_group_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_thread_by_invite(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.generate_or_revoke_invite_code(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unsend_message(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_message_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_message_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.search_profiles_public(text, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.search_messages_in_thread(uuid, text, int) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_direct_thread(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_group_thread(text, uuid[], text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_group_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_thread_by_invite(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_or_revoke_invite_code(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unsend_message(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.accept_message_request(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decline_message_request(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.search_profiles_public(text, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.search_messages_in_thread(uuid, text, int) TO authenticated, service_role;

-- ============================================================================
-- 2. Realtime Private Broadcast Triggers (ID-Only Payloads via realtime.send)
-- ============================================================================

CREATE OR REPLACE FUNCTION private.broadcast_message_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
DECLARE
  v_event text;
  v_member record;
BEGIN
  v_event := CASE WHEN TG_OP = 'INSERT' THEN 'message:created' ELSE 'message:updated' END;

  PERFORM realtime.send(
    jsonb_build_object('id', NEW.id, 'thread_id', NEW.thread_id),
    v_event,
    'thread:' || NEW.thread_id::text,
    true
  );

  IF TG_OP = 'INSERT' THEN
    FOR v_member IN
      SELECT tm.user_id
      FROM public.thread_members tm
      WHERE tm.thread_id = NEW.thread_id
        AND tm.left_at IS NULL
        AND tm.user_id <> NEW.sender_id
    LOOP
      PERFORM realtime.send(
        jsonb_build_object('id', NEW.id, 'thread_id', NEW.thread_id),
        'thread:ping',
        'user:' || v_member.user_id::text,
        true
      );
    END LOOP;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER messages_broadcast_realtime
  AFTER INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_message_event();

CREATE OR REPLACE FUNCTION private.broadcast_reaction_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
DECLARE
  v_message_id uuid := coalesce(NEW.message_id, OLD.message_id);
  v_thread_id uuid;
BEGIN
  SELECT m.thread_id INTO v_thread_id FROM public.messages m WHERE m.id = v_message_id;
  IF v_thread_id IS NOT NULL THEN
    PERFORM realtime.send(
      jsonb_build_object('message_id', v_message_id, 'thread_id', v_thread_id),
      'reaction:changed',
      'thread:' || v_thread_id::text,
      true
    );
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER reactions_broadcast_realtime
  AFTER INSERT OR UPDATE OR DELETE ON public.reactions
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_reaction_event();

CREATE OR REPLACE FUNCTION private.broadcast_pinned_message_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
DECLARE
  v_thread_id uuid := coalesce(NEW.thread_id, OLD.thread_id);
  v_message_id uuid := coalesce(NEW.message_id, OLD.message_id);
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('message_id', v_message_id, 'thread_id', v_thread_id),
    'pin:changed',
    'thread:' || v_thread_id::text,
    true
  );
  RETURN NULL;
END;
$$;

CREATE TRIGGER pinned_messages_broadcast_realtime
  AFTER INSERT OR DELETE ON public.pinned_messages
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_pinned_message_event();

CREATE OR REPLACE FUNCTION private.broadcast_read_state_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
DECLARE
  v_receipts_enabled boolean;
BEGIN
  SELECT coalesce(tms.read_receipts_enabled, true)
  INTO v_receipts_enabled
  FROM public.thread_member_settings tms
  WHERE tms.thread_id = NEW.thread_id
    AND tms.user_id = NEW.user_id;

  IF coalesce(v_receipts_enabled, true) THEN
    PERFORM realtime.send(
      jsonb_build_object('thread_id', NEW.thread_id, 'user_id', NEW.user_id),
      'read_state:changed',
      'thread:' || NEW.thread_id::text,
      true
    );
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER thread_read_states_broadcast_realtime
  AFTER INSERT OR UPDATE ON public.thread_read_states
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_read_state_event();

CREATE OR REPLACE FUNCTION private.broadcast_thread_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('thread_id', NEW.id),
    'thread:updated',
    'thread:' || NEW.id::text,
    true
  );
  RETURN NULL;
END;
$$;

CREATE TRIGGER threads_broadcast_realtime
  AFTER UPDATE ON public.threads
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_thread_event();

CREATE OR REPLACE FUNCTION private.broadcast_thread_member_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('thread_id', NEW.thread_id, 'user_id', NEW.user_id),
    'member:changed',
    'thread:' || NEW.thread_id::text,
    true
  );

  PERFORM realtime.send(
    jsonb_build_object('thread_id', NEW.thread_id),
    'thread:ping',
    'user:' || NEW.user_id::text,
    true
  );

  RETURN NULL;
END;
$$;

CREATE TRIGGER thread_members_broadcast_realtime
  AFTER INSERT OR UPDATE ON public.thread_members
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_thread_member_event();

CREATE OR REPLACE FUNCTION private.broadcast_call_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
DECLARE
  v_member record;
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('id', NEW.id, 'thread_id', NEW.thread_id, 'status', NEW.status),
    'call:changed',
    'thread:' || NEW.thread_id::text,
    true
  );

  FOR v_member IN
    SELECT tm.user_id
    FROM public.thread_members tm
    WHERE tm.thread_id = NEW.thread_id
      AND tm.left_at IS NULL
  LOOP
    PERFORM realtime.send(
      jsonb_build_object('id', NEW.id, 'thread_id', NEW.thread_id, 'status', NEW.status),
      'call:changed',
      'user:' || v_member.user_id::text,
      true
    );
  END LOOP;

  RETURN NULL;
END;
$$;

CREATE TRIGGER calls_broadcast_realtime
  AFTER INSERT OR UPDATE ON public.calls
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_call_event();

CREATE OR REPLACE FUNCTION private.broadcast_call_participant_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
DECLARE
  v_thread_id uuid;
BEGIN
  SELECT c.thread_id INTO v_thread_id FROM public.calls c WHERE c.id = NEW.call_id;
  IF v_thread_id IS NOT NULL THEN
    PERFORM realtime.send(
      jsonb_build_object('call_id', NEW.call_id, 'thread_id', v_thread_id, 'user_id', NEW.user_id),
      'call_participant:changed',
      'thread:' || v_thread_id::text,
      true
    );
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER call_participants_broadcast_realtime
  AFTER INSERT OR UPDATE ON public.call_participants
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_call_participant_event();

REVOKE ALL ON FUNCTION private.broadcast_message_event() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.broadcast_reaction_event() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.broadcast_pinned_message_event() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.broadcast_read_state_event() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.broadcast_thread_event() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.broadcast_thread_member_event() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.broadcast_call_event() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.broadcast_call_participant_event() FROM PUBLIC, anon;
