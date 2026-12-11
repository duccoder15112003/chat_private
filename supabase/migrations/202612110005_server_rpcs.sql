-- SPDX-License-Identifier: MIT
-- Migration 0005: Service-role-only server RPCs exposed via PostgREST public schema

CREATE OR REPLACE FUNCTION public.check_server_rate_limit(
  p_rate_key text,
  p_action text,
  p_max_count int,
  p_window_seconds int
)
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = private, pg_temp
AS $$
  SELECT private.check_server_rate_limit(
    p_rate_key,
    p_action,
    p_max_count,
    p_window_seconds
  );
$$;

REVOKE ALL ON FUNCTION public.check_server_rate_limit(text, text, int, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_server_rate_limit(text, text, int, int)
  TO service_role;

CREATE OR REPLACE FUNCTION public.find_user_id_by_exact_email(p_email text)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = auth, pg_temp
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user_id uuid;
BEGIN
  IF v_email = '' THEN
    RETURN NULL;
  END IF;

  SELECT u.id
  INTO v_user_id
  FROM auth.users u
  WHERE lower(u.email) = v_email
    AND u.deleted_at IS NULL
  LIMIT 1;

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.find_user_id_by_exact_email(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_user_id_by_exact_email(text)
  TO service_role;
