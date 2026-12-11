-- SPDX-License-Identifier: MIT
-- Migration 0006: Security & integrity repairs (trailing-dot filename guard, message timestamp pinning,
-- poll_votes realtime broadcast, and atomic service_role-only call state RPCs)

-- ============================================================================
-- 1. Harden attachments_file_name_check against trailing dots & whitespace
-- ============================================================================

ALTER TABLE public.attachments
  DROP CONSTRAINT IF EXISTS attachments_file_name_check;

ALTER TABLE public.attachments
  ADD CONSTRAINT attachments_file_name_check CHECK (
    char_length(trim(file_name)) BETWEEN 1 AND 255
    AND trim(trailing '.' FROM lower(trim(file_name))) !~* '\.(exe|bat|cmd|com|msi|scr|ps1|vbs|js|mjs|cjs|html|htm|svg|sh|php|py|rb|jar)$'
    AND trim(file_name) !~* '(^|\.)(exe|bat|cmd|com|msi|scr|ps1|vbs|js|mjs|cjs|html|htm|svg|sh|php|py|rb|jar)\.*$'
  );

-- ============================================================================
-- 2. Pin created_at & updated_at on messages INSERT for non-service_role
-- ============================================================================

CREATE OR REPLACE FUNCTION private.enforce_message_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role' THEN
    NEW.created_at := now();
    NEW.updated_at := now();
  END IF;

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

-- ============================================================================
-- 3. Realtime Broadcast Trigger for poll_votes
-- ============================================================================

CREATE OR REPLACE FUNCTION private.broadcast_poll_vote_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
DECLARE
  v_poll_id uuid := coalesce(NEW.poll_id, OLD.poll_id);
  v_message_id uuid;
  v_thread_id uuid;
BEGIN
  SELECT p.message_id, m.thread_id
  INTO v_message_id, v_thread_id
  FROM public.polls p
  JOIN public.messages m ON m.id = p.message_id
  WHERE p.id = v_poll_id;

  IF v_thread_id IS NOT NULL THEN
    PERFORM realtime.send(
      jsonb_build_object(
        'poll_id', v_poll_id,
        'message_id', v_message_id,
        'thread_id', v_thread_id
      ),
      'poll:voted',
      'thread:' || v_thread_id::text,
      true
    );
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.broadcast_poll_vote_event() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS poll_votes_broadcast_realtime ON public.poll_votes;
CREATE TRIGGER poll_votes_broadcast_realtime
  AFTER INSERT OR DELETE ON public.poll_votes
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_poll_vote_event();

-- ============================================================================
-- 4. Atomic Call Join & Decline RPCs (service_role ONLY)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.join_call_atomic(
  p_call_id uuid,
  p_user_id uuid
)
RETURNS TABLE (
  status text,
  call_status text,
  room_name text,
  max_participants smallint,
  active_count int
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_call record;
  v_other_joined_count int := 0;
  v_is_member boolean := false;
  v_is_blocked boolean := false;
BEGIN
  SELECT c.id, c.thread_id, c.initiator_id, c.call_type, c.room_name, c.status, c.max_participants, c.started_at
  INTO v_call
  FROM public.calls c
  WHERE c.id = p_call_id
  FOR UPDATE;

  IF v_call.id IS NULL THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::smallint, 0;
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.thread_members tm
    WHERE tm.thread_id = v_call.thread_id
      AND tm.user_id = p_user_id
      AND tm.left_at IS NULL
  )
  INTO v_is_member;

  IF NOT v_is_member THEN
    RETURN QUERY SELECT 'forbidden'::text, v_call.status, v_call.room_name, v_call.max_participants, 0;
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.call_participants cp
    WHERE cp.call_id = p_call_id
      AND cp.user_id <> p_user_id
      AND private.is_blocked_between(p_user_id, cp.user_id)
  ) OR private.is_blocked_between(p_user_id, v_call.initiator_id)
  INTO v_is_blocked;

  IF v_is_blocked THEN
    RETURN QUERY SELECT 'forbidden'::text, v_call.status, v_call.room_name, v_call.max_participants, 0;
    RETURN;
  END IF;

  IF v_call.status NOT IN ('ringing', 'active') THEN
    SELECT count(*)::int
    INTO v_other_joined_count
    FROM public.call_participants cp
    WHERE cp.call_id = p_call_id
      AND cp.status = 'joined';

    RETURN QUERY SELECT 'ended'::text, v_call.status, v_call.room_name, v_call.max_participants, v_other_joined_count;
    RETURN;
  END IF;

  IF v_call.status = 'ringing' AND now() - v_call.started_at > interval '35 seconds' THEN
    UPDATE public.calls c
    SET status = 'missed',
        ended_at = now()
    WHERE c.id = p_call_id;

    UPDATE public.call_participants cp
    SET status = 'missed'
    WHERE cp.call_id = p_call_id
      AND cp.status = 'invited';

    INSERT INTO public.messages (client_message_id, thread_id, sender_id, type, content, metadata)
    VALUES (
      gen_random_uuid(),
      v_call.thread_id,
      v_call.initiator_id,
      'system',
      CASE WHEN v_call.call_type = 'video' THEN 'Cuộc gọi video nhỡ' ELSE 'Cuộc gọi thoại nhỡ' END,
      jsonb_build_object('action', 'call_missed', 'call_id', p_call_id, 'call_type', v_call.call_type)
    );

    RETURN QUERY SELECT 'expired'::text, 'missed'::text, v_call.room_name, v_call.max_participants, 0;
    RETURN;
  END IF;

  SELECT count(*)::int
  INTO v_other_joined_count
  FROM public.call_participants cp
  WHERE cp.call_id = p_call_id
    AND cp.status = 'joined'
    AND cp.user_id <> p_user_id;

  IF v_other_joined_count >= v_call.max_participants THEN
    RETURN QUERY SELECT 'full'::text, v_call.status, v_call.room_name, v_call.max_participants, v_other_joined_count;
    RETURN;
  END IF;

  INSERT INTO public.call_participants (call_id, user_id, status, joined_at, left_at)
  VALUES (p_call_id, p_user_id, 'joined', now(), NULL)
  ON CONFLICT (call_id, user_id) DO UPDATE
    SET status = 'joined',
        joined_at = coalesce(public.call_participants.joined_at, now()),
        left_at = NULL;

  IF v_call.status = 'ringing' THEN
    UPDATE public.calls c
    SET status = 'active'
    WHERE c.id = p_call_id;
  END IF;

  RETURN QUERY SELECT 'joined'::text, 'active'::text, v_call.room_name, v_call.max_participants, v_other_joined_count + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.join_call_atomic(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_call_atomic(uuid, uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.decline_call_atomic(
  p_call_id uuid,
  p_user_id uuid
)
RETURNS TABLE (
  outcome text,
  thread_id uuid,
  call_type text,
  initiator_id uuid
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_call record;
  v_thread_type text;
  v_remaining_callees int := 0;
BEGIN
  SELECT c.id, c.thread_id, c.call_type, c.initiator_id, c.status
  INTO v_call
  FROM public.calls c
  WHERE c.id = p_call_id
  FOR UPDATE;

  IF v_call.id IS NULL THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::text, NULL::uuid;
    RETURN;
  END IF;

  IF v_call.status NOT IN ('ringing', 'active') THEN
    RETURN QUERY SELECT 'already_ended'::text, v_call.thread_id, v_call.call_type, v_call.initiator_id;
    RETURN;
  END IF;

  INSERT INTO public.call_participants (call_id, user_id, status, left_at)
  VALUES (p_call_id, p_user_id, 'declined', now())
  ON CONFLICT (call_id, user_id) DO UPDATE
    SET status = 'declined',
        left_at = now();

  SELECT t.type
  INTO v_thread_type
  FROM public.threads t
  WHERE t.id = v_call.thread_id;

  SELECT count(*)::int
  INTO v_remaining_callees
  FROM public.call_participants cp
  WHERE cp.call_id = p_call_id
    AND cp.user_id <> v_call.initiator_id
    AND cp.status IN ('invited', 'joined');

  IF v_call.status = 'ringing' AND (v_thread_type = 'direct' OR v_remaining_callees = 0) THEN
    UPDATE public.calls c
    SET status = 'declined',
        ended_at = now()
    WHERE c.id = p_call_id;

    INSERT INTO public.messages (client_message_id, thread_id, sender_id, type, content, metadata)
    VALUES (
      gen_random_uuid(),
      v_call.thread_id,
      p_user_id,
      'system',
      CASE WHEN v_call.call_type = 'video' THEN 'Cuộc gọi video bị từ chối' ELSE 'Cuộc gọi thoại bị từ chối' END,
      jsonb_build_object('action', 'call_declined', 'call_id', p_call_id, 'call_type', v_call.call_type)
    );

    RETURN QUERY SELECT 'call_declined'::text, v_call.thread_id, v_call.call_type, v_call.initiator_id;
    RETURN;
  END IF;

  RETURN QUERY SELECT 'participant_declined'::text, v_call.thread_id, v_call.call_type, v_call.initiator_id;
END;
$$;

REVOKE ALL ON FUNCTION public.decline_call_atomic(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decline_call_atomic(uuid, uuid)
  TO service_role;
