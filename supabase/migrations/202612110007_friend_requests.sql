-- SPDX-License-Identifier: MIT
-- Migration 0007: Two-way friend requests, mutual contacts RPCs, block cleanup, and Realtime triggers

-- ============================================================================
-- 1. Extend private.rate_limit_events allowed actions
-- ============================================================================

ALTER TABLE private.rate_limit_events
  DROP CONSTRAINT IF EXISTS rate_limit_events_action_check;

ALTER TABLE private.rate_limit_events
  ADD CONSTRAINT rate_limit_events_action_check CHECK (
    action IN (
      'send_message',
      'search_users',
      'create_group',
      'create_report',
      'login',
      'register',
      'cloudinary_sign',
      'cloudinary_verify',
      'call_token',
      'gif_search',
      'user_email_search',
      'send_friend_request'
    )
  );

-- ============================================================================
-- 2. public.friend_requests table & indexes
-- ============================================================================

CREATE TABLE public.friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'declined', 'canceled')
  ),
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 150),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id <> receiver_id)
);

CREATE UNIQUE INDEX friend_requests_one_pending_pair_uidx
  ON public.friend_requests (
    least(sender_id, receiver_id),
    greatest(sender_id, receiver_id)
  )
  WHERE status = 'pending';

CREATE INDEX friend_requests_receiver_status_idx
  ON public.friend_requests (receiver_id, status, created_at DESC);

CREATE INDEX friend_requests_sender_status_idx
  ON public.friend_requests (sender_id, status, created_at DESC);

ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.friend_requests FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.friend_requests FROM authenticated;

CREATE POLICY friend_requests_select_participant
  ON public.friend_requests FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());

CREATE TRIGGER friend_requests_touch_updated_at
  BEFORE UPDATE ON public.friend_requests
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

-- ============================================================================
-- 3. Helper: accept pending direct thread request when two users become friends
-- ============================================================================

CREATE OR REPLACE FUNCTION private.promote_direct_thread_on_friendship(
  p_user_a uuid,
  p_user_b uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_pair_key text;
BEGIN
  v_pair_key := least(p_user_a::text, p_user_b::text)
    || ':' || greatest(p_user_a::text, p_user_b::text);

  UPDATE public.thread_members tm
  SET request_status = 'accepted'
  FROM public.threads t
  WHERE t.id = tm.thread_id
    AND t.type = 'direct'
    AND t.direct_pair_key = v_pair_key
    AND tm.user_id IN (p_user_a, p_user_b)
    AND tm.left_at IS NULL
    AND tm.request_status = 'pending';
END;
$$;

REVOKE ALL ON FUNCTION private.promote_direct_thread_on_friendship(uuid, uuid)
  FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 4. Public SECURITY DEFINER RPCs for Friend Requests & Unfriend
-- ============================================================================

CREATE OR REPLACE FUNCTION public.send_friend_request(
  p_target_user_id uuid,
  p_message text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_note text := trim(coalesce(p_message, ''));
  v_existing record;
  v_request_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_target_user_id IS NULL OR p_target_user_id = v_uid THEN
    RAISE EXCEPTION 'Invalid target user';
  END IF;

  IF char_length(v_note) > 150 THEN
    RAISE EXCEPTION 'Friend request message must be 150 characters or fewer';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_target_user_id) THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;

  IF private.is_blocked_between(v_uid, p_target_user_id) THEN
    RAISE EXCEPTION 'Cannot send friend request due to block settings';
  END IF;

  IF NOT private.check_rate_limit('send_friend_request', 20, 3600) THEN
    RAISE EXCEPTION 'Rate limit exceeded for send_friend_request';
  END IF;

  -- Check if already mutual friends
  IF EXISTS (
    SELECT 1 FROM public.contacts c
    WHERE c.user_id = v_uid AND c.contact_user_id = p_target_user_id
  ) AND EXISTS (
    SELECT 1 FROM public.contacts c
    WHERE c.user_id = p_target_user_id AND c.contact_user_id = v_uid
  ) THEN
    RETURN jsonb_build_object('status', 'already_friends');
  END IF;

  -- Check if a pending request already exists in either direction
  SELECT fr.id, fr.sender_id, fr.receiver_id
  INTO v_existing
  FROM public.friend_requests fr
  WHERE fr.status = 'pending'
    AND (
      (fr.sender_id = v_uid AND fr.receiver_id = p_target_user_id)
      OR (fr.sender_id = p_target_user_id AND fr.receiver_id = v_uid)
    )
  FOR UPDATE;

  IF v_existing.id IS NOT NULL THEN
    IF v_existing.sender_id = v_uid THEN
      RETURN jsonb_build_object(
        'status', 'already_pending',
        'request_id', v_existing.id
      );
    END IF;

    -- Target already sent a pending request to caller -> auto-accept!
    UPDATE public.friend_requests
    SET status = 'accepted',
        responded_at = now()
    WHERE id = v_existing.id;

    INSERT INTO public.contacts (user_id, contact_user_id)
    VALUES
      (v_uid, p_target_user_id),
      (p_target_user_id, v_uid)
    ON CONFLICT (user_id, contact_user_id) DO NOTHING;

    PERFORM private.promote_direct_thread_on_friendship(v_uid, p_target_user_id);

    RETURN jsonb_build_object(
      'status', 'accepted',
      'request_id', v_existing.id
    );
  END IF;

  INSERT INTO public.friend_requests (sender_id, receiver_id, status, message)
  VALUES (v_uid, p_target_user_id, 'pending', v_note)
  RETURNING id INTO v_request_id;

  RETURN jsonb_build_object(
    'status', 'pending',
    'request_id', v_request_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_friend_request(
  p_request_id uuid,
  p_action text
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_action NOT IN ('accept', 'decline') THEN
    RAISE EXCEPTION 'Invalid action: must be accept or decline';
  END IF;

  SELECT fr.id, fr.sender_id, fr.receiver_id, fr.status
  INTO v_req
  FROM public.friend_requests fr
  WHERE fr.id = p_request_id
  FOR UPDATE;

  IF v_req.id IS NULL OR v_req.receiver_id <> v_uid THEN
    RAISE EXCEPTION 'Friend request not found or forbidden';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Friend request is no longer pending';
  END IF;

  IF p_action = 'accept' THEN
    IF private.is_blocked_between(v_req.sender_id, v_req.receiver_id) THEN
      RAISE EXCEPTION 'Cannot accept friend request due to block settings';
    END IF;

    UPDATE public.friend_requests
    SET status = 'accepted',
        responded_at = now()
    WHERE id = v_req.id;

    INSERT INTO public.contacts (user_id, contact_user_id)
    VALUES
      (v_req.sender_id, v_req.receiver_id),
      (v_req.receiver_id, v_req.sender_id)
    ON CONFLICT (user_id, contact_user_id) DO NOTHING;

    PERFORM private.promote_direct_thread_on_friendship(v_req.sender_id, v_req.receiver_id);

    RETURN jsonb_build_object(
      'status', 'accepted',
      'request_id', v_req.id,
      'sender_id', v_req.sender_id,
      'receiver_id', v_req.receiver_id
    );
  END IF;

  UPDATE public.friend_requests
  SET status = 'declined',
      responded_at = now()
  WHERE id = v_req.id;

  RETURN jsonb_build_object(
    'status', 'declined',
    'request_id', v_req.id,
    'sender_id', v_req.sender_id,
    'receiver_id', v_req.receiver_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_friend_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT fr.id, fr.sender_id, fr.status
  INTO v_req
  FROM public.friend_requests fr
  WHERE fr.id = p_request_id
  FOR UPDATE;

  IF v_req.id IS NULL OR v_req.sender_id <> v_uid THEN
    RAISE EXCEPTION 'Friend request not found or forbidden';
  END IF;

  IF v_req.status <> 'pending' THEN
    RETURN;
  END IF;

  UPDATE public.friend_requests
  SET status = 'canceled',
      responded_at = now()
  WHERE id = v_req.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.unfriend_user(p_target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, private, realtime, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_target_user_id IS NULL OR p_target_user_id = v_uid THEN
    RAISE EXCEPTION 'Invalid target user';
  END IF;

  DELETE FROM public.contacts
  WHERE (user_id = v_uid AND contact_user_id = p_target_user_id)
     OR (user_id = p_target_user_id AND contact_user_id = v_uid);

  UPDATE public.friend_requests
  SET status = 'canceled',
      responded_at = now()
  WHERE status = 'pending'
    AND (
      (sender_id = v_uid AND receiver_id = p_target_user_id)
      OR (sender_id = p_target_user_id AND receiver_id = v_uid)
    );

  PERFORM realtime.send(
    jsonb_build_object('action', 'unfriended'),
    'friend:changed',
    'user:' || v_uid::text,
    true
  );

  PERFORM realtime.send(
    jsonb_build_object('action', 'unfriended'),
    'friend:changed',
    'user:' || p_target_user_id::text,
    true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.send_friend_request(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_friend_request(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_friend_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unfriend_user(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.send_friend_request(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_friend_request(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_friend_request(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unfriend_user(uuid) TO authenticated, service_role;

-- ============================================================================
-- 5. Block Cleanup Trigger & Realtime Broadcast Trigger
-- ============================================================================

CREATE OR REPLACE FUNCTION private.cleanup_friendship_on_block()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
BEGIN
  DELETE FROM public.contacts
  WHERE (user_id = NEW.blocker_id AND contact_user_id = NEW.blocked_id)
     OR (user_id = NEW.blocked_id AND contact_user_id = NEW.blocker_id);

  UPDATE public.friend_requests
  SET status = 'canceled',
      responded_at = now()
  WHERE status = 'pending'
    AND (
      (sender_id = NEW.blocker_id AND receiver_id = NEW.blocked_id)
      OR (sender_id = NEW.blocked_id AND receiver_id = NEW.blocker_id)
    );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.cleanup_friendship_on_block() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS blocks_cleanup_friendship ON public.blocks;
CREATE TRIGGER blocks_cleanup_friendship
  AFTER INSERT ON public.blocks
  FOR EACH ROW EXECUTE FUNCTION private.cleanup_friendship_on_block();

CREATE OR REPLACE FUNCTION private.broadcast_friend_request_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, realtime, pg_temp
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('id', NEW.id, 'status', NEW.status),
    'friend:changed',
    'user:' || NEW.receiver_id::text,
    true
  );

  PERFORM realtime.send(
    jsonb_build_object('id', NEW.id, 'status', NEW.status),
    'friend:changed',
    'user:' || NEW.sender_id::text,
    true
  );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.broadcast_friend_request_event() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS friend_requests_broadcast_realtime ON public.friend_requests;
CREATE TRIGGER friend_requests_broadcast_realtime
  AFTER INSERT OR UPDATE ON public.friend_requests
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_friend_request_event();
