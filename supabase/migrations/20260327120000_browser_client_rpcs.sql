-- Browser-only app: guest RPCs + admin policies missing from earlier migrations.

-- ---------------------------------------------------------------------------
-- Admin: delete orders (e.g. replace open bill)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_delete_admin'
  ) THEN
    CREATE POLICY "orders_delete_admin"
      ON public.orders
      FOR DELETE
      TO authenticated
      USING (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- table_sessions: staff manage via Supabase Auth + admin_users
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'table_sessions' AND policyname = 'table_sessions_admin_all'
  ) THEN
    CREATE POLICY "table_sessions_admin_all"
      ON public.table_sessions
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Guest-callable RPCs (SECURITY DEFINER — keep logic server-side)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_start_table_session(
  p_table_number integer,
  p_started_by_name text,
  p_phone text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pin text;
  v_session_id text;
  v_expires timestamptz;
BEGIN
  IF p_table_number < 1 OR p_table_number > 9999 THEN
    RAISE EXCEPTION 'invalid table';
  END IF;
  v_session_id := encode(gen_random_bytes(12), 'hex');
  v_pin := lpad((floor(random() * 10000))::int::text, 4, '0');
  v_expires := now() + interval '8 hours';
  INSERT INTO public.table_sessions (table_number, session_id, pin, active, started_by_name, expires_at)
  VALUES (
    p_table_number,
    v_session_id,
    v_pin,
    true,
    left(coalesce(p_started_by_name, ''), 200),
    v_expires
  );
  RETURN jsonb_build_object('sessionId', v_session_id, 'pin', v_pin);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_join_table_session(
  p_table_number integer,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sid text;
  v_pin text;
BEGIN
  IF p_table_number < 1 OR p_table_number > 9999 THEN
    RAISE EXCEPTION 'invalid table';
  END IF;
  v_pin := regexp_replace(coalesce(p_pin, ''), '\D', '', 'g');
  IF length(v_pin) <> 4 THEN
    RAISE EXCEPTION 'invalid pin';
  END IF;
  SELECT ts.session_id INTO v_sid
  FROM public.table_sessions ts
  WHERE ts.table_number = p_table_number
    AND ts.pin = v_pin
    AND ts.active = true
    AND ts.expires_at > now()
  LIMIT 1;
  IF v_sid IS NULL THEN
    RAISE EXCEPTION 'invalid or expired session';
  END IF;
  RETURN jsonb_build_object('sessionId', v_sid);
END;
$$;

-- Marks non-cancelled, non-served orders for a table as served (guest checkout).
CREATE OR REPLACE FUNCTION public.rpc_checkout_table(p_table_number integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_table_number < 1 OR p_table_number > 9999 THEN
    RAISE EXCEPTION 'invalid table';
  END IF;
  UPDATE public.orders
  SET status = 'served',
      updated_at = now()
  WHERE table_number = p_table_number
    AND status IS DISTINCT FROM 'cancelled'
    AND status IS DISTINCT FROM 'served';
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_start_table_session(integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_start_table_session(integer, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_join_table_session(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_join_table_session(integer, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_checkout_table(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_checkout_table(integer) TO anon, authenticated;
