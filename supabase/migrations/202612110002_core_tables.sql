-- SPDX-License-Identifier: MIT
-- Migration 0002: Core 21 public tables, constraints, indexes, and auth.users onboarding trigger

-- 1. public.profiles (strictly excludes email, password_hash, last_active_at)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL CHECK (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
  avatar_url text CHECK (
    avatar_url IS NULL
    OR (char_length(avatar_url) <= 500 AND avatar_url ~ '^https://')
  ),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX profiles_username_lower_uidx
  ON public.profiles (lower(username));

CREATE INDEX profiles_display_name_trgm_idx
  ON public.profiles USING gin (private.f_unaccent(display_name) extensions.gin_trgm_ops);

CREATE INDEX profiles_username_trgm_idx
  ON public.profiles USING gin (username extensions.gin_trgm_ops);

-- 2. public.user_activity (isolated active-status timestamp)
CREATE TABLE public.user_activity (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. public.user_preferences
CREATE TABLE public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  sound_enabled boolean NOT NULL DEFAULT true,
  browser_notifications boolean NOT NULL DEFAULT false,
  do_not_disturb boolean NOT NULL DEFAULT false,
  dark_mode text NOT NULL DEFAULT 'auto' CHECK (dark_mode IN ('off', 'on', 'auto')),
  active_status_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. public.contacts
CREATE TABLE public.contacts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, contact_user_id),
  CHECK (user_id <> contact_user_id)
);

CREATE INDEX contacts_contact_user_idx
  ON public.contacts (contact_user_id, user_id);

-- 5. public.blocks
CREATE TABLE public.blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX blocks_blocked_blocker_idx
  ON public.blocks (blocked_id, blocker_id);

-- 6. public.threads
CREATE TABLE public.threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('direct', 'group')),
  direct_pair_key text UNIQUE,
  CHECK (
    (type = 'direct' AND direct_pair_key IS NOT NULL)
    OR (type = 'group' AND direct_pair_key IS NULL)
  ),
  title text CHECK (title IS NULL OR char_length(trim(title)) BETWEEN 1 AND 100),
  avatar_url text CHECK (
    avatar_url IS NULL
    OR (char_length(avatar_url) <= 500 AND avatar_url ~ '^https://')
  ),
  theme_id text NOT NULL DEFAULT 'classic' CHECK (
    theme_id IN ('classic', 'ocean', 'emerald', 'sunset', 'violet', 'graphite')
  ),
  custom_emoji text NOT NULL DEFAULT '👍' CHECK (char_length(custom_emoji) BETWEEN 1 AND 16),
  invite_code text UNIQUE CHECK (
    invite_code IS NULL
    OR (type = 'group' AND invite_code ~ '^[A-Za-z0-9_-]{12,64}$')
  ),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX threads_last_message_at_idx
  ON public.threads (last_message_at DESC);

CREATE INDEX threads_title_trgm_idx
  ON public.threads USING gin (private.f_unaccent(coalesce(title, '')) extensions.gin_trgm_ops)
  WHERE type = 'group';

-- 7. public.thread_members
CREATE TABLE public.thread_members (
  thread_id uuid NOT NULL REFERENCES public.threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  nickname text CHECK (nickname IS NULL OR char_length(trim(nickname)) BETWEEN 1 AND 50),
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  added_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  joined_by_invite boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  request_status text NOT NULL DEFAULT 'accepted' CHECK (
    request_status IN ('pending', 'accepted')
  ),
  PRIMARY KEY (thread_id, user_id)
);

CREATE INDEX thread_members_user_active_idx
  ON public.thread_members (user_id, left_at, request_status);

-- 8. public.thread_member_settings (strictly private per user)
CREATE TABLE public.thread_member_settings (
  thread_id uuid NOT NULL REFERENCES public.threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_muted boolean NOT NULL DEFAULT false,
  mute_until timestamptz,
  is_archived boolean NOT NULL DEFAULT false,
  marked_unread boolean NOT NULL DEFAULT false,
  cleared_at timestamptz,
  read_receipts_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (thread_id, user_id)
);

-- 9. public.messages
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_message_id uuid NOT NULL,
  thread_id uuid NOT NULL REFERENCES public.threads(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  type text NOT NULL CHECK (
    type IN (
      'text',
      'image',
      'video',
      'file',
      'audio',
      'sticker',
      'gif',
      'emoji',
      'poll',
      'system'
    )
  ),
  content text CHECK (content IS NULL OR char_length(content) <= 10000),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  reply_to_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  is_unsent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sender_id, client_message_id)
);

CREATE INDEX messages_thread_created_idx
  ON public.messages (thread_id, created_at DESC, id DESC);

CREATE INDEX messages_search_trgm_idx
  ON public.messages USING gin (private.f_unaccent(coalesce(content, '')) extensions.gin_trgm_ops)
  WHERE is_unsent = false;

-- 10. public.thread_read_states
CREATE TABLE public.thread_read_states (
  thread_id uuid NOT NULL REFERENCES public.threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_delivered_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  last_delivered_at timestamptz,
  last_read_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  last_read_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (thread_id, user_id)
);

-- 11. public.attachments
CREATE TABLE public.attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  cloudinary_public_id text NOT NULL CHECK (
    char_length(cloudinary_public_id) BETWEEN 1 AND 300
  ),
  resource_type text NOT NULL CHECK (resource_type IN ('image', 'video', 'raw')),
  delivery_type text NOT NULL DEFAULT 'authenticated' CHECK (
    delivery_type IN ('authenticated', 'upload')
  ),
  format text CHECK (format IS NULL OR char_length(format) <= 30),
  file_name text NOT NULL CHECK (
    char_length(file_name) BETWEEN 1 AND 255
    AND file_name !~* '\.(exe|bat|cmd|com|msi|scr|ps1|vbs|js|mjs|cjs|html|htm|svg|sh|php|py|rb|jar)$'
  ),
  mime_type text NOT NULL CHECK (
    split_part(lower(mime_type), ';', 1) NOT IN (
      'text/html',
      'application/javascript',
      'text/javascript',
      'image/svg+xml',
      'application/x-msdownload',
      'application/x-sh',
      'application/x-bat'
    )
    AND (
      resource_type <> 'video'
      OR split_part(lower(mime_type), ';', 1) IN (
        'video/mp4',
        'video/webm',
        'video/quicktime',
        'audio/webm',
        'audio/ogg',
        'audio/mp4',
        'audio/mpeg',
        'audio/wav'
      )
    )
  ),
  size_bytes bigint NOT NULL CHECK (
    size_bytes > 0
    AND (
      (resource_type = 'video' AND size_bytes <= 26214400)
      OR (resource_type IN ('image', 'raw') AND size_bytes <= 10485760)
    )
  ),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX attachments_message_id_idx
  ON public.attachments (message_id);

CREATE INDEX attachments_cloudinary_public_id_idx
  ON public.attachments (cloudinary_public_id);

-- 12. public.reactions
CREATE TABLE public.reactions (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

-- 13. public.pinned_messages
CREATE TABLE public.pinned_messages (
  thread_id uuid NOT NULL REFERENCES public.threads(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  pinned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pinned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (thread_id, message_id)
);

-- 14. public.hidden_messages
CREATE TABLE public.hidden_messages (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

-- 15. public.polls
CREATE TABLE public.polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL UNIQUE REFERENCES public.messages(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (char_length(trim(question)) BETWEEN 1 AND 300),
  allows_multiple boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 16. public.poll_options
CREATE TABLE public.poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (char_length(trim(text)) BETWEEN 1 AND 120),
  position smallint NOT NULL DEFAULT 0,
  UNIQUE (poll_id, id)
);

-- 17. public.poll_votes
CREATE TABLE public.poll_votes (
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (option_id, user_id),
  FOREIGN KEY (poll_id, option_id) REFERENCES public.poll_options(poll_id, id) ON DELETE CASCADE
);

CREATE INDEX poll_votes_poll_user_idx
  ON public.poll_votes (poll_id, user_id);

-- 18. public.reports
CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('message', 'thread', 'user')),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 19. public.calls
CREATE TABLE public.calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.threads(id) ON DELETE CASCADE,
  initiator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  call_type text NOT NULL CHECK (call_type IN ('audio', 'video')),
  room_name text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'ringing' CHECK (
    status IN ('ringing', 'active', 'ended', 'missed', 'declined')
  ),
  max_participants smallint NOT NULL DEFAULT 8 CHECK (max_participants BETWEEN 2 AND 8),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE UNIQUE INDEX calls_one_active_per_thread_uidx
  ON public.calls (thread_id)
  WHERE status IN ('ringing', 'active');

CREATE INDEX calls_thread_started_idx
  ON public.calls (thread_id, started_at DESC);

-- 20. public.call_participants
CREATE TABLE public.call_participants (
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'invited' CHECK (
    status IN ('invited', 'joined', 'declined', 'left', 'missed')
  ),
  joined_at timestamptz,
  left_at timestamptz,
  PRIMARY KEY (call_id, user_id)
);

-- 21. public.push_subscriptions
CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint ~ '^https://'),
  p256dh text NOT NULL CHECK (char_length(p256dh) BETWEEN 10 AND 512),
  auth text NOT NULL CHECK (char_length(auth) BETWEEN 10 AND 256),
  user_agent text CHECK (user_agent IS NULL OR char_length(user_agent) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX push_subscriptions_user_id_idx
  ON public.push_subscriptions (user_id);

-- Onboarding trigger on auth.users
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $$
DECLARE
  v_raw_username text;
  v_base_username text;
  v_candidate text;
  v_display_name text;
  v_avatar_url text;
  v_attempt int := 0;
BEGIN
  v_raw_username := lower(trim(coalesce(NEW.raw_user_meta_data->>'username', '')));

  v_display_name := left(
    coalesce(
      nullif(trim(NEW.raw_user_meta_data->>'display_name'), ''),
      nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(NEW.raw_user_meta_data->>'name'), ''),
      nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
      'Nguoi dung'
    ),
    80
  );

  v_avatar_url := nullif(trim(coalesce(NEW.raw_user_meta_data->>'avatar_url', '')), '');
  IF v_avatar_url IS NOT NULL AND (char_length(v_avatar_url) > 500 OR v_avatar_url !~ '^https://') THEN
    v_avatar_url := NULL;
  END IF;

  IF v_raw_username ~ '^[a-z0-9_]{3,30}$'
     AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = v_raw_username) THEN
    v_candidate := v_raw_username;
  ELSE
    v_base_username := regexp_replace(
      lower(
        coalesce(
          nullif(v_raw_username, ''),
          nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
          'user'
        )
      ),
      '[^a-z0-9_]+',
      '_',
      'g'
    );
    v_base_username := trim(both '_' FROM regexp_replace(v_base_username, '_+', '_', 'g'));
    IF char_length(v_base_username) < 3 THEN
      v_base_username := 'user_' || coalesce(nullif(v_base_username, ''), 'chat');
    END IF;
    v_base_username := left(v_base_username, 22);

    IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = v_base_username)
       AND v_base_username ~ '^[a-z0-9_]{3,30}$' THEN
      v_candidate := v_base_username;
    ELSE
      LOOP
        v_attempt := v_attempt + 1;
        v_candidate := v_base_username || '_' || substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 6);
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = v_candidate);
        IF v_attempt > 20 THEN
          v_candidate := 'u_' || replace(NEW.id::text, '-', '');
          v_candidate := left(v_candidate, 30);
          EXIT;
        END IF;
      END LOOP;
    END IF;
  END IF;

  INSERT INTO public.profiles (id, username, display_name, avatar_url)
  VALUES (NEW.id, v_candidate, v_display_name, v_avatar_url);

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id);

  INSERT INTO public.user_activity (user_id)
  VALUES (NEW.id);

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();
