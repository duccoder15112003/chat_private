-- SPDX-License-Identifier: MIT
-- Migration 0001: Extensions, isolated private schema, immutable unaccent, and Postgres rate limiter

CREATE SCHEMA IF NOT EXISTS extensions;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
REVOKE CREATE ON SCHEMA private FROM authenticated;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA private REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA private REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.f_unaccent(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$
  SELECT extensions.unaccent('extensions.unaccent', input);
$$;

REVOKE ALL ON FUNCTION private.f_unaccent(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.f_unaccent(text) TO authenticated, service_role;

CREATE TABLE private.rate_limit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rate_key text NOT NULL,
  action text NOT NULL CHECK (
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
      'user_email_search'
    )
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX rate_limit_events_key_action_created_idx
  ON private.rate_limit_events (rate_key, action, created_at DESC);

REVOKE ALL ON TABLE private.rate_limit_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE private.rate_limit_events TO service_role;

CREATE OR REPLACE FUNCTION private.check_server_rate_limit(
  p_rate_key text,
  p_action text,
  p_max_count int,
  p_window_seconds int
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = private, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_cutoff timestamptz;
  v_current_count int;
BEGIN
  IF p_rate_key IS NULL OR char_length(trim(p_rate_key)) = 0 THEN
    RAISE EXCEPTION 'Rate limit key must not be empty';
  END IF;

  IF p_max_count <= 0 OR p_window_seconds <= 0 THEN
    RAISE EXCEPTION 'Invalid rate limit window or threshold';
  END IF;

  v_cutoff := v_now - make_interval(secs => p_window_seconds);

  PERFORM pg_advisory_xact_lock(hashtext(p_rate_key || ':' || p_action));

  DELETE FROM private.rate_limit_events
  WHERE rate_key = p_rate_key
    AND action = p_action
    AND created_at < v_cutoff;

  SELECT count(*)::int
  INTO v_current_count
  FROM private.rate_limit_events
  WHERE rate_key = p_rate_key
    AND action = p_action
    AND created_at >= v_cutoff;

  IF v_current_count >= p_max_count THEN
    RETURN false;
  END IF;

  INSERT INTO private.rate_limit_events (rate_key, action, created_at)
  VALUES (p_rate_key, p_action, v_now);

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION private.check_server_rate_limit(text, text, int, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.check_server_rate_limit(text, text, int, int)
  TO service_role;

CREATE OR REPLACE FUNCTION private.check_rate_limit(
  p_action text,
  p_max_count int,
  p_window_seconds int
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = private, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required for rate limit check';
  END IF;

  RETURN private.check_server_rate_limit(
    v_uid::text,
    p_action,
    p_max_count,
    p_window_seconds
  );
END;
$$;

REVOKE ALL ON FUNCTION private.check_rate_limit(text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.check_rate_limit(text, int, int)
  TO authenticated, service_role;
