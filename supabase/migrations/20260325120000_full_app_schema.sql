-- JustCafe — Full app schema for Supabase (Postgres)
-- This migration complements: 20260320120000_orders_analytics.sql
--
-- Goals:
-- - Mirror MongoDB models into Postgres tables
-- - Keep existing public.orders shape used by Realtime + analytics RPC
-- - Add missing tables used by the app (menu, reviews, table sessions/requests, day close, snapshots)
--
-- Notes:
-- - For production auth, prefer Supabase Auth over storing admin password hashes in a table.
-- - RLS is enabled and default policies are conservative. Your Express server can continue to use service_role.
--
-- Safe to run multiple times (uses IF NOT EXISTS where possible).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- Admin helper (Supabase Auth)
-- ---------------------------------------------------------------------------
-- `public.admin_users` acts as an allowlist for staff/admin accounts (one row per auth user).
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  has_auth_user_id boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'admin_users'
      AND column_name = 'auth_user_id'
  ) INTO has_auth_user_id;

  IF has_auth_user_id THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.auth_user_id = auth.uid()
    );
  END IF;

  -- Backwards-compatible fallback: if table doesn't have auth_user_id yet,
  -- do not treat anyone as admin (prevents accidental privilege escalation).
  RETURN false;
END;
$$;

-- ---------------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- MENU ITEMS (Mongo: MenuItem)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  image text,
  category text NOT NULL,
  item_type text NOT NULL DEFAULT 'veg' CHECK (item_type IN ('veg', 'non-veg')),
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS menu_items_category_name_idx ON public.menu_items (category, name);
CREATE INDEX IF NOT EXISTS menu_items_is_available_idx ON public.menu_items (is_available);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_menu_items_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_menu_items_set_updated_at
    BEFORE UPDATE ON public.menu_items
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

-- Public can read menu; writes should be server-side (service_role) or authenticated staff.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'menu_items' AND policyname = 'menu_items_select_public'
  ) THEN
    CREATE POLICY "menu_items_select_public"
      ON public.menu_items
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;

-- Admin-only writes (no server): authenticated staff with admin_users row.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'menu_items' AND policyname = 'menu_items_write_admin'
  ) THEN
    CREATE POLICY "menu_items_write_admin"
      ON public.menu_items
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- ORDERS (extend existing table from 20260320120000_orders_analytics.sql)
-- Mongo: Order (table, items[], total, status, paid, sessionId, customerName, customerPhone)
-- Supabase existing: orders(table_number, items jsonb, total_amount, status, payment_status, created_at)
-- ---------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS session_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_phone text NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_orders_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_orders_set_updated_at
    BEFORE UPDATE ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS orders_session_id_idx ON public.orders (session_id);
CREATE INDEX IF NOT EXISTS orders_status_idx ON public.orders (status);

-- Admin-only order updates (mark served/paid/cancelled etc).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_update_admin'
  ) THEN
    CREATE POLICY "orders_update_admin"
      ON public.orders
      FOR UPDATE
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;


-- ---------------------------------------------------------------------------
-- REVIEWS (Mongo: Review)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_number integer NOT NULL CHECK (table_number > 0 AND table_number < 10000),
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  feedback text NOT NULL DEFAULT '',
  customer_name text NOT NULL DEFAULT '',
  customer_phone text NOT NULL DEFAULT '',
  admin_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reviews_created_at_idx ON public.reviews (created_at DESC);
CREATE INDEX IF NOT EXISTS reviews_table_number_idx ON public.reviews (table_number);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_reviews_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_reviews_set_updated_at
    BEFORE UPDATE ON public.reviews
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Customers can leave reviews; admins can read/update admin_note.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reviews' AND policyname = 'reviews_select_authenticated'
  ) THEN
    CREATE POLICY "reviews_select_authenticated"
      ON public.reviews
      FOR SELECT
      TO authenticated
      USING (public.is_admin());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reviews' AND policyname = 'reviews_insert_public'
  ) THEN
    CREATE POLICY "reviews_insert_public"
      ON public.reviews
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reviews' AND policyname = 'reviews_update_admin'
  ) THEN
    CREATE POLICY "reviews_update_admin"
      ON public.reviews
      FOR UPDATE
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- TABLE SESSIONS (Mongo: TableSession)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.table_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_number integer NOT NULL CHECK (table_number > 0 AND table_number < 10000),
  session_id text NOT NULL UNIQUE,
  pin text NOT NULL CHECK (pin ~ '^[0-9]{4}$'),
  active boolean NOT NULL DEFAULT true,
  started_by_name text NOT NULL DEFAULT '',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS table_sessions_table_active_idx ON public.table_sessions (table_number, active);
CREATE INDEX IF NOT EXISTS table_sessions_expires_at_idx ON public.table_sessions (expires_at);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_table_sessions_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_table_sessions_set_updated_at
    BEFORE UPDATE ON public.table_sessions
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.table_sessions ENABLE ROW LEVEL SECURITY;

-- No public access by default (PIN/session joins should be handled by your server).

-- ---------------------------------------------------------------------------
-- TABLE REQUESTS (Mongo: TableRequest)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.table_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_number integer NOT NULL CHECK (table_number > 0 AND table_number < 10000),
  request_type text NOT NULL CHECK (request_type IN ('waiter', 'bill')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS table_requests_status_created_at_idx ON public.table_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS table_requests_table_number_idx ON public.table_requests (table_number);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_table_requests_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_table_requests_set_updated_at
    BEFORE UPDATE ON public.table_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.table_requests ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'table_requests' AND policyname = 'table_requests_insert_public'
  ) THEN
    CREATE POLICY "table_requests_insert_public"
      ON public.table_requests
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'table_requests' AND policyname = 'table_requests_admin_all'
  ) THEN
    CREATE POLICY "table_requests_admin_all"
      ON public.table_requests
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- TABLE CLEANING STATUS (Mongo: TableCleaningStatus)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.table_cleaning_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_number integer NOT NULL UNIQUE CHECK (table_number > 0 AND table_number < 10000),
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('active', 'needs_cleaning', 'ready')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS table_cleaning_status_status_idx ON public.table_cleaning_status (status);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_table_cleaning_status_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_table_cleaning_status_set_updated_at
    BEFORE UPDATE ON public.table_cleaning_status
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.table_cleaning_status ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'table_cleaning_status' AND policyname = 'table_cleaning_admin_all'
  ) THEN
    CREATE POLICY "table_cleaning_admin_all"
      ON public.table_cleaning_status
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- DAY CLOSE REPORTS (Mongo: DayCloseReport)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.day_close_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date_key date NOT NULL UNIQUE,
  total_sales numeric(12, 2) NOT NULL CHECK (total_sales >= 0),
  total_orders bigint NOT NULL CHECK (total_orders >= 0),
  items_sold bigint NOT NULL CHECK (items_sold >= 0),
  closed_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS day_close_reports_date_key_idx ON public.day_close_reports (date_key DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_day_close_reports_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_day_close_reports_set_updated_at
    BEFORE UPDATE ON public.day_close_reports
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.day_close_reports ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'day_close_reports' AND policyname = 'day_close_admin_all'
  ) THEN
    CREATE POLICY "day_close_admin_all"
      ON public.day_close_reports
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- ANALYTICS SNAPSHOTS (Mongo: AnalyticsSnapshot)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.analytics_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date_key date NOT NULL UNIQUE,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT analytics_snapshots_data_is_object CHECK (jsonb_typeof(data) = 'object')
);

CREATE INDEX IF NOT EXISTS analytics_snapshots_date_key_idx ON public.analytics_snapshots (date_key DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_analytics_snapshots_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_analytics_snapshots_set_updated_at
    BEFORE UPDATE ON public.analytics_snapshots
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.analytics_snapshots ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'analytics_snapshots' AND policyname = 'analytics_snapshots_admin_all'
  ) THEN
    CREATE POLICY "analytics_snapshots_admin_all"
      ON public.analytics_snapshots
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- DAILY ANALYTICS REPORTS (Mongo: DailyAnalyticsReport)
-- Durable copy of the analytics response payload
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_analytics_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date_key date NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_analytics_reports_payload_is_object CHECK (jsonb_typeof(payload) = 'object')
);

CREATE INDEX IF NOT EXISTS daily_analytics_reports_date_key_idx ON public.daily_analytics_reports (date_key DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_daily_analytics_reports_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_daily_analytics_reports_set_updated_at
    BEFORE UPDATE ON public.daily_analytics_reports
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.daily_analytics_reports ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'daily_analytics_reports' AND policyname = 'daily_analytics_reports_admin_all'
  ) THEN
    CREATE POLICY "daily_analytics_reports_admin_all"
      ON public.daily_analytics_reports
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- ADMINS (Mongo: Admin)
-- Recommended: replace with Supabase Auth. This is a minimal mirror for migration purposes.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL UNIQUE,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- If the table already existed from an earlier run (without auth_user_id), upgrade it.
ALTER TABLE public.admin_users
  ADD COLUMN IF NOT EXISTS auth_user_id uuid;

-- Legacy compatibility: older versions stored password_hash in this table.
-- Supabase-only mode uses Supabase Auth, so password_hash must not block inserts.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'admin_users'
      AND column_name = 'password_hash'
  ) THEN
    BEGIN
      EXECUTE 'ALTER TABLE public.admin_users ALTER COLUMN password_hash DROP NOT NULL';
    EXCEPTION WHEN undefined_column THEN
      NULL;
    END;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS admin_users_email_idx ON public.admin_users (email);

DO $$
BEGIN
  -- Create auth_user_id index only after the column exists.
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'admin_users'
      AND column_name = 'auth_user_id'
  ) THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS admin_users_auth_user_id_idx ON public.admin_users (auth_user_id)';
  END IF;
END $$;

DO $$
BEGIN
  -- If column exists but is NULL (legacy rows), leave as-is; you will need to set it manually
  -- by inserting a new row with auth_user_id = auth.uid() for your admin account.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'admin_users_auth_user_id_unique'
  ) THEN
    BEGIN
      ALTER TABLE public.admin_users
        ADD CONSTRAINT admin_users_auth_user_id_unique UNIQUE (auth_user_id);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_admin_users_set_updated_at'
  ) THEN
    CREATE TRIGGER trg_admin_users_set_updated_at
    BEFORE UPDATE ON public.admin_users
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Only admins can read/write the admin allowlist.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'admin_users' AND policyname = 'admin_users_admin_all'
  ) THEN
    CREATE POLICY "admin_users_admin_all"
      ON public.admin_users
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

