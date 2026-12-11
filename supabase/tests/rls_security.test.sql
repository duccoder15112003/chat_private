-- SPDX-License-Identifier: MIT
-- pgTAP Security & RLS Verification Suite for Chat Private

BEGIN;

SET search_path = public, extensions, pg_temp;

SELECT plan(49);

-- ============================================================================
-- 1. Schema & Privacy Column Checks
-- ============================================================================

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name IN ('email', 'password_hash', 'last_active_at')
  ),
  'public.profiles exposes no email, password_hash, or last_active_at columns'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.messages', 'SELECT'),
  'anon role has no SELECT privilege check bypass on public.messages'
);

-- ============================================================================
-- Setup 4 test users via auth.users (triggers handle_new_user)
-- ============================================================================

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alice@example.test', 'hash', now(), '{"provider":"email"}', '{"username":"alice_test","display_name":"Alice Nguyen"}', now(), now()),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bob@example.test', 'hash', now(), '{"provider":"email"}', '{"username":"bob_test","display_name":"Bob Tran"}', now(), now()),
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'charlie@example.test', 'hash', now(), '{"provider":"email"}', '{"username":"charlie_test","display_name":"Charlie Le"}', now(), now()),
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'eve@example.test', 'hash', now(), '{"provider":"email"}', '{"username":"eve_outsider","display_name":"Eve Outsider"}', now(), now());

SELECT ok(
  (SELECT count(*) FROM public.profiles WHERE id IN (
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
    '44444444-4444-4444-8444-444444444444'
  )) = 4,
  'handle_new_user trigger created profiles for all 4 test users'
);

-- Create a group thread (Alice = admin; Bob & Charlie = members) and a direct thread (Alice <-> Bob)
SELECT set_config('role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

SELECT set_config(
  'test.group_id',
  public.create_group_thread(
    'Nhom Thu Nghiem',
    ARRAY[
      '22222222-2222-4222-8222-222222222222'::uuid,
      '33333333-3333-4333-8333-333333333333'::uuid
    ]
  )::text,
  true
);

SELECT set_config(
  'test.direct_id',
  public.create_direct_thread('22222222-2222-4222-8222-222222222222'::uuid)::text,
  true
);

-- Alice sends a message in the group thread
INSERT INTO public.messages (id, client_message_id, thread_id, sender_id, type, content)
VALUES (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
  current_setting('test.group_id')::uuid,
  '11111111-1111-4111-8111-111111111111',
  'text',
  'Tin nhan bi mat trong nhom'
);

-- Insert attachment & call as service/postgres (server-side path)
RESET role;
SELECT set_config('request.jwt.claims', '', true);

INSERT INTO public.attachments (id, message_id, cloudinary_public_id, resource_type, delivery_type, format, file_name, mime_type, size_bytes)
VALUES (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'chat_private/11111111-1111-4111-8111-111111111111/photo_1',
  'image',
  'authenticated',
  'webp',
  'photo.webp',
  'image/webp',
  2048
);

INSERT INTO public.calls (id, thread_id, initiator_id, call_type, room_name, status)
VALUES (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  current_setting('test.group_id')::uuid,
  '11111111-1111-4111-8111-111111111111',
  'audio',
  'call_test_room_1',
  'ringing'
);

-- ============================================================================
-- 2. Private Schema Isolation
-- ============================================================================

SELECT set_config('role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);

SELECT throws_ok(
  'SELECT count(*) FROM private.rate_limit_events',
  '42501',
  NULL,
  'authenticated user cannot SELECT from private.rate_limit_events'
);

SELECT throws_ok(
  $$SELECT private.check_server_rate_limit('x', 'login', 5, 60)$$,
  '42501',
  NULL,
  'authenticated user cannot execute private.check_server_rate_limit'
);

-- ============================================================================
-- 3. Outsider (Eve) Isolation Across Tables & Realtime
-- ============================================================================

SELECT is(
  (SELECT count(*)::int FROM public.threads WHERE id = current_setting('test.group_id')::uuid),
  0,
  'Outsider Eve cannot SELECT group thread'
);

SELECT is(
  (SELECT count(*)::int FROM public.messages WHERE thread_id = current_setting('test.group_id')::uuid),
  0,
  'Outsider Eve cannot SELECT messages in group thread'
);

SELECT is(
  (SELECT count(*)::int FROM public.attachments WHERE message_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'Outsider Eve cannot SELECT attachments in group thread'
);

SELECT is(
  (SELECT count(*)::int FROM public.thread_members WHERE thread_id = current_setting('test.group_id')::uuid),
  0,
  'Outsider Eve cannot SELECT thread_members in group thread'
);

SELECT is(
  (SELECT count(*)::int FROM public.calls WHERE thread_id = current_setting('test.group_id')::uuid),
  0,
  'Outsider Eve cannot SELECT calls in group thread'
);

SELECT is(
  private.is_thread_member(current_setting('test.group_id')::uuid),
  false,
  'Outsider Eve fails realtime thread topic membership check'
);

SELECT is(
  private.can_signal_user('11111111-1111-4111-8111-111111111111'::uuid),
  false,
  'Outsider Eve cannot signal Alice over user topic'
);

SELECT throws_ok(
  format(
    $$INSERT INTO realtime.messages (topic, extension, payload, private)
      VALUES (%L, 'broadcast', '{"type":"typing"}'::jsonb, true)$$,
    'thread:' || current_setting('test.group_id')
  ),
  '42501',
  NULL,
  'Outsider Eve cannot INSERT broadcast into realtime.messages for group thread'
);

-- ============================================================================
-- 4. Group Member vs Admin Privileges & Last-Admin Protection
-- ============================================================================

SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

SELECT throws_ok(
  format(
    $$UPDATE public.threads SET title = 'Hacked Title' WHERE id = %L$$,
    current_setting('test.group_id')
  ),
  NULL,
  'Only group admins may update title, avatar_url, or invite_code',
  'Regular member Bob cannot update group title'
);

SELECT throws_ok(
  format(
    $$UPDATE public.threads SET invite_code = 'custom_code_12345' WHERE id = %L$$,
    current_setting('test.group_id')
  ),
  NULL,
  'Only group admins may update title, avatar_url, or invite_code',
  'Regular member Bob cannot set invite_code'
);

SELECT throws_ok(
  format(
    $$UPDATE public.thread_members SET role = 'admin' WHERE thread_id = %L AND user_id = '22222222-2222-4222-8222-222222222222'$$,
    current_setting('test.group_id')
  ),
  NULL,
  'Only group admins may change member roles',
  'Regular member Bob cannot promote himself to admin'
);

SELECT throws_ok(
  format(
    $$UPDATE public.thread_members SET left_at = now() WHERE thread_id = %L AND user_id = '33333333-3333-4333-8333-333333333333'$$,
    current_setting('test.group_id')
  ),
  NULL,
  'Only the member or a group admin may remove a member',
  'Regular member Bob cannot kick Charlie'
);

-- Bob leaves the group and tries to re-clear left_at directly (0 rows affected by RLS)
UPDATE public.thread_members
SET left_at = now()
WHERE thread_id = current_setting('test.group_id')::uuid
  AND user_id = '22222222-2222-4222-8222-222222222222';

UPDATE public.thread_members
SET left_at = NULL
WHERE thread_id = current_setting('test.group_id')::uuid
  AND user_id = '22222222-2222-4222-8222-222222222222';

RESET role;
SELECT set_config('request.jwt.claims', '', true);

SELECT ok(
  (SELECT left_at IS NOT NULL FROM public.thread_members
   WHERE thread_id = current_setting('test.group_id')::uuid
     AND user_id = '22222222-2222-4222-8222-222222222222'),
  'Departed member Bob cannot clear left_at directly'
);

SELECT set_config('role', 'authenticated', true);

-- Alice (only admin) leaves group -> Charlie (oldest remaining member) auto-promoted to admin!
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

UPDATE public.thread_members
SET left_at = now()
WHERE thread_id = current_setting('test.group_id')::uuid
  AND user_id = '11111111-1111-4111-8111-111111111111';

RESET role;
SELECT set_config('request.jwt.claims', '', true);

SELECT is(
  (SELECT role FROM public.thread_members
   WHERE thread_id = current_setting('test.group_id')::uuid
     AND user_id = '33333333-3333-4333-8333-333333333333'),
  'admin',
  'Last-admin protection auto-promotes oldest active member Charlie when Alice leaves'
);

-- ============================================================================
-- 5. Direct Client INSERT on attachments & UPDATE on messages Denied; Unsend RPC
-- ============================================================================

SELECT set_config('role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

SELECT throws_ok(
  $$INSERT INTO public.attachments (message_id, cloudinary_public_id, resource_type, delivery_type, file_name, mime_type, size_bytes)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'chat_private/fake', 'image', 'authenticated', 'x.png', 'image/png', 100)$$,
  '42501',
  NULL,
  'Client cannot directly INSERT into public.attachments'
);

SELECT throws_ok(
  $$UPDATE public.messages SET content = 'Tampered' WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '42501',
  NULL,
  'Client cannot directly UPDATE public.messages'
);

-- Bob cannot unsend Alice's message
SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

SELECT throws_ok(
  $$SELECT public.unsend_message('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid)$$,
  NULL,
  'Message not found or forbidden',
  'Non-sender Bob cannot unsend Alice message'
);

-- Alice CAN unsend her own message and receives attachment metadata
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

SELECT is(
  (public.unsend_message('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid)->0->>'cloudinary_public_id'),
  'chat_private/11111111-1111-4111-8111-111111111111/photo_1',
  'Sender Alice unsend_message returns attachment descriptor for ref-counted Cloudinary cleanup'
);

-- ============================================================================
-- 6. Privacy Isolation: thread_member_settings, read_receipts, active_status
-- ============================================================================

-- Alice sets private thread_member_settings and disables read receipts in direct thread
INSERT INTO public.thread_member_settings (thread_id, user_id, is_muted, read_receipts_enabled)
VALUES (
  current_setting('test.direct_id')::uuid,
  '11111111-1111-4111-8111-111111111111',
  true,
  false
);

INSERT INTO public.thread_read_states (thread_id, user_id, last_read_at)
VALUES (
  current_setting('test.direct_id')::uuid,
  '11111111-1111-4111-8111-111111111111',
  now()
);

-- Alice disables active_status_enabled
UPDATE public.user_preferences
SET active_status_enabled = false
WHERE user_id = '11111111-1111-4111-8111-111111111111';

-- Check as Bob
SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

SELECT is(
  (SELECT count(*)::int FROM public.thread_member_settings
   WHERE thread_id = current_setting('test.direct_id')::uuid
     AND user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Bob cannot SELECT Alice private thread_member_settings'
);

SELECT is(
  (SELECT count(*)::int FROM public.thread_read_states
   WHERE thread_id = current_setting('test.direct_id')::uuid
     AND user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Bob cannot SELECT Alice thread_read_states when read_receipts_enabled = false or request pending'
);

SELECT is(
  (SELECT count(*)::int FROM public.user_activity
   WHERE user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Bob cannot SELECT Alice user_activity when active_status_enabled = false'
);

-- ============================================================================
-- 7. Block Enforcement in Direct Thread
-- ============================================================================

INSERT INTO public.blocks (blocker_id, blocked_id)
VALUES ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111');

SELECT throws_ok(
  format(
    $$INSERT INTO public.messages (client_message_id, thread_id, sender_id, type, content)
      VALUES (gen_random_uuid(), %L, '22222222-2222-4222-8222-222222222222', 'text', 'Blocker trying to send')$$,
    current_setting('test.direct_id')
  ),
  '42501',
  NULL,
  'Blocker Bob cannot INSERT message into blocked direct thread'
);

SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

SELECT throws_ok(
  format(
    $$INSERT INTO public.messages (client_message_id, thread_id, sender_id, type, content)
      VALUES (gen_random_uuid(), %L, '11111111-1111-4111-8111-111111111111', 'text', 'Blocked user trying to send')$$,
    current_setting('test.direct_id')
  ),
  '42501',
  NULL,
  'Blocked user Alice cannot INSERT message into blocked direct thread'
);

-- ============================================================================
-- 8. Rate Limit Enforcement (create_report: max 10 / 3600s)
-- ============================================================================

SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

INSERT INTO public.reports (reporter_id, target_type, target_id, reason)
SELECT
  '33333333-3333-4333-8333-333333333333',
  'user',
  '44444444-4444-4444-8444-444444444444',
  'Spam report #' || gs::text
FROM generate_series(1, 10) AS gs;

SELECT throws_ok(
  $$INSERT INTO public.reports (reporter_id, target_type, target_id, reason)
    VALUES ('33333333-3333-4333-8333-333333333333', 'user', '44444444-4444-4444-8444-444444444444', 'Spam report #11')$$,
  '42501',
  NULL,
  'Rate limit blocks 11th report within window'
);

-- ============================================================================
-- 9. Invite Code, Search RPCs, and Single-Choice Poll Trigger
-- ============================================================================

-- Charlie (auto-promoted admin) generates invite code, Bob (departed) re-joins via invite
SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

SELECT set_config(
  'test.invite_code',
  public.generate_or_revoke_invite_code(current_setting('test.group_id')::uuid, 'generate'),
  true
);

SELECT ok(
  char_length(current_setting('test.invite_code')) >= 22,
  'Group admin Charlie generates URL-safe invite code >= 22 chars'
);

SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

SELECT is(
  public.join_thread_by_invite(current_setting('test.invite_code')),
  current_setting('test.group_id')::uuid,
  'Departed member Bob can re-join group via valid invite code'
);

-- Search profiles excludes blocked users (Bob blocked Alice) and masks last_active_at (for Charlie)
SELECT is(
  (SELECT count(*)::int FROM public.search_profiles_public('Alice', 10)),
  0,
  'search_profiles_public excludes blocked user Alice from Bob search'
);

SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

SELECT is(
  (SELECT count(*)::int FROM public.search_profiles_public('Alice', 10) WHERE last_active_at IS NULL),
  1,
  'search_profiles_public masks last_active_at when active_status_enabled = false'
);

-- Single-choice poll trigger removes previous vote when switching option
SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

INSERT INTO public.messages (id, client_message_id, thread_id, sender_id, type, content)
VALUES (
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
  current_setting('test.group_id')::uuid,
  '33333333-3333-4333-8333-333333333333',
  'poll',
  'An trua gi?'
);

INSERT INTO public.polls (id, message_id, question, allows_multiple)
VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'An trua gi?', false);

INSERT INTO public.poll_options (id, poll_id, text, position)
VALUES
  ('f1111111-1111-4111-8111-111111111111', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Pho', 0),
  ('f2222222-2222-4222-8222-222222222222', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Com tam', 1);

INSERT INTO public.poll_votes (poll_id, option_id, user_id)
VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'f1111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333');

INSERT INTO public.poll_votes (poll_id, option_id, user_id)
VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'f2222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333');

SELECT is(
  (SELECT count(*)::int FROM public.poll_votes
   WHERE poll_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
     AND user_id = '33333333-3333-4333-8333-333333333333'),
  1,
  'Single-choice poll trigger retains only 1 vote per user when allows_multiple = false'
);

-- Accent-insensitive message search & hidden_messages respect
INSERT INTO public.messages (id, client_message_id, thread_id, sender_id, type, content)
VALUES (
  'abababab-abab-4aba-8aba-abababababab',
  'abababab-abab-4aba-8aba-ababababab01',
  current_setting('test.group_id')::uuid,
  '33333333-3333-4333-8333-333333333333',
  'text',
  'Hôm nay đi uống cà phê nhé'
);

INSERT INTO public.hidden_messages (message_id, user_id)
VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '33333333-3333-4333-8333-333333333333');

SELECT is(
  (SELECT count(*)::int FROM public.search_messages_in_thread(current_setting('test.group_id')::uuid, 'ca phe', 10)),
  1,
  'search_messages_in_thread finds Vietnamese accented content via unaccent query'
);

-- ============================================================================
-- 10. Server-Only RPCs (check_server_rate_limit & find_user_id_by_exact_email)
-- ============================================================================

-- authenticated cannot call either server-only RPC
SELECT set_config('role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);

SELECT throws_ok(
  $$SELECT public.check_server_rate_limit('ip:1', 'login', 5, 60)$$,
  '42501',
  NULL,
  'authenticated user cannot execute public.check_server_rate_limit'
);

SELECT throws_ok(
  $$SELECT public.find_user_id_by_exact_email('alice@example.test')$$,
  '42501',
  NULL,
  'authenticated user cannot execute public.find_user_id_by_exact_email'
);

-- anon cannot call either server-only RPC
RESET role;
SELECT set_config('request.jwt.claims', '', true);
SELECT set_config('role', 'anon', true);

SELECT throws_ok(
  $$SELECT public.check_server_rate_limit('ip:1', 'login', 5, 60)$$,
  '42501',
  NULL,
  'anon role cannot execute public.check_server_rate_limit'
);

SELECT throws_ok(
  $$SELECT public.find_user_id_by_exact_email('alice@example.test')$$,
  '42501',
  NULL,
  'anon role cannot execute public.find_user_id_by_exact_email'
);

-- service_role CAN call both server-only RPCs
RESET role;
SELECT set_config('role', 'service_role', true);

SELECT is(
  public.find_user_id_by_exact_email('  ALICE@example.test '),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'service_role can resolve user id by exact case-insensitive email'
);

SELECT is(
  public.check_server_rate_limit('ip:srv_test', 'login', 1, 60)
    AND NOT public.check_server_rate_limit('ip:srv_test', 'login', 1, 60),
  true,
  'service_role can enforce rate limit via public.check_server_rate_limit'
);

-- ============================================================================
-- 11. Gate 2 Security Repairs: Trailing-dot Filename, Timestamp Pinning, Atomic Call RPCs
-- ============================================================================

-- Trailing-dot dangerous filename rejected by attachments_file_name_check (23514)
SELECT throws_ok(
  $$INSERT INTO public.attachments (message_id, cloudinary_public_id, resource_type, delivery_type, file_name, mime_type, size_bytes)
    VALUES ('abababab-abab-4aba-8aba-abababababab', 'chat_private/test/payload', 'raw', 'authenticated', 'payload.exe.', 'application/octet-stream', 128)$$,
  '23514',
  NULL,
  'Trailing-dot dangerous filename payload.exe. is rejected by attachments_file_name_check'
);

-- Authenticated client cannot spoof future created_at on messages INSERT
SELECT set_config('role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

INSERT INTO public.messages (id, client_message_id, thread_id, sender_id, type, content, created_at)
VALUES (
  'f3333333-3333-4333-8333-333333333333',
  'f3333333-3333-4333-8333-333333333301',
  current_setting('test.group_id')::uuid,
  '33333333-3333-4333-8333-333333333333',
  'text',
  'Kiem tra timestamp',
  now() + interval '30 days'
);

SELECT ok(
  (SELECT m.created_at <= now() + interval '5 seconds'
   FROM public.messages m
   WHERE m.id = 'f3333333-3333-4333-8333-333333333333'),
  'messages INSERT pins created_at to now() for authenticated clients'
);

-- authenticated & anon cannot execute join_call_atomic or decline_call_atomic
SELECT throws_ok(
  $$SELECT * FROM public.join_call_atomic('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, '33333333-3333-4333-8333-333333333333'::uuid)$$,
  '42501',
  NULL,
  'authenticated user cannot execute public.join_call_atomic'
);

SELECT throws_ok(
  $$SELECT * FROM public.decline_call_atomic('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, '33333333-3333-4333-8333-333333333333'::uuid)$$,
  '42501',
  NULL,
  'authenticated user cannot execute public.decline_call_atomic'
);

RESET role;
SELECT set_config('request.jwt.claims', '', true);
SELECT set_config('role', 'anon', true);

SELECT throws_ok(
  $$SELECT * FROM public.join_call_atomic('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, '33333333-3333-4333-8333-333333333333'::uuid)$$,
  '42501',
  NULL,
  'anon role cannot execute public.join_call_atomic'
);

SELECT throws_ok(
  $$SELECT * FROM public.decline_call_atomic('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, '33333333-3333-4333-8333-333333333333'::uuid)$$,
  '42501',
  NULL,
  'anon role cannot execute public.decline_call_atomic'
);

-- service_role CAN execute join_call_atomic and decline_call_atomic
RESET role;
SELECT set_config('role', 'service_role', true);

SELECT is(
  (SELECT j.status FROM public.join_call_atomic('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, '33333333-3333-4333-8333-333333333333'::uuid) AS j),
  'joined',
  'service_role can atomically join an active/ringing call via public.join_call_atomic'
);

SELECT is(
  (SELECT d.outcome FROM public.decline_call_atomic('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, '22222222-2222-4222-8222-222222222222'::uuid) AS d),
  'participant_declined',
  'service_role can atomically decline a call participant via public.decline_call_atomic'
);

RESET role;

SELECT * FROM finish();

ROLLBACK;
