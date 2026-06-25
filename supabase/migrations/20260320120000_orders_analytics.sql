-- JustCafe — Supabase orders + daily analytics RPC
-- Run in Supabase SQL Editor or: supabase db push

-- Extensions (UUID)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_number integer NOT NULL CHECK (table_number > 0 AND table_number < 10000),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'pending',
  payment_status text NOT NULL DEFAULT 'unpaid',
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT orders_items_is_array CHECK (jsonb_typeof(items) = 'array'),
  CONSTRAINT orders_status_known CHECK (status IN ('pending', 'preparing', 'ready', 'served', 'cancelled')),
  CONSTRAINT orders_payment_known CHECK (payment_status IN ('unpaid', 'paid', 'refunded', 'void'))
);

COMMENT ON TABLE public.orders IS 'QR cafe orders; items: [{ name, quantity, price, ... }]';

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON public.orders (created_at);
CREATE INDEX IF NOT EXISTS orders_table_number_idx ON public.orders (table_number);
CREATE INDEX IF NOT EXISTS orders_payment_status_idx ON public.orders (payment_status);
-- Expression index on IST calendar date (avoid ::date parsing issues in some runners)
CREATE INDEX IF NOT EXISTS orders_created_at_date_idx ON public.orders ((DATE(created_at AT TIME ZONE 'Asia/Kolkata')));

-- ---------------------------------------------------------------------------
-- Daily analytics (single RPC — efficient, consistent snapshot)
-- p_day: calendar date in Asia/Kolkata (IST)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_daily_analytics(p_day date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH day_orders AS (
    SELECT *
    FROM public.orders o
    WHERE DATE(o.created_at AT TIME ZONE 'Asia/Kolkata') = p_day
  ),
  item_sold AS (
    SELECT COALESCE(
      (
        SELECT SUM(GREATEST(0, (elem->>'quantity')::numeric))
        FROM day_orders d
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE(d.items, '[]'::jsonb)) AS elem
        WHERE jsonb_typeof(COALESCE(d.items, '[]'::jsonb)) = 'array'
      ),
      0
    )::numeric AS n
  ),
  agg AS (
    SELECT
      COUNT(*)::bigint AS total_orders,
      COALESCE(SUM(total_amount), 0)::numeric AS total_sales,
      COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid'), 0)::numeric AS total_paid,
      COUNT(DISTINCT table_number)::bigint AS tables_served
    FROM day_orders
  ),
  hourly AS (
    SELECT h.hr::int AS hr, COALESCE(c.cnt, 0)::bigint AS cnt
    FROM generate_series(0, 23) AS h(hr)
    LEFT JOIN (
      SELECT EXTRACT(HOUR FROM (d.created_at AT TIME ZONE 'Asia/Kolkata'))::int AS hr,
             COUNT(*)::bigint AS cnt
      FROM day_orders d
      GROUP BY 1
    ) c ON c.hr = h.hr
  )
  SELECT jsonb_build_object(
    'date', p_day::text,
    'total_orders', a.total_orders,
    'total_sales', ROUND(a.total_sales, 2),
    'total_paid', ROUND(a.total_paid, 2),
    'unpaid_sales', ROUND(a.total_sales - a.total_paid, 2),
    'avg_order_value', ROUND(
      CASE WHEN a.total_orders > 0 THEN a.total_sales / a.total_orders ELSE 0 END,
      2
    ),
    'items_sold', ROUND(i.n, 2),
    'tables_served', a.tables_served,
    'by_hour', (SELECT jsonb_agg(cnt ORDER BY hr) FROM hourly)
  )
  FROM agg a, item_sold i;
$$;

REVOKE ALL ON FUNCTION public.get_daily_analytics(date) FROM PUBLIC;
-- Only callable with service_role / dashboard owner (server-side Express uses service key).
GRANT EXECUTE ON FUNCTION public.get_daily_analytics(date) TO service_role;
-- Supabase-only frontend: allow logged-in staff to call the RPC too.
GRANT EXECUTE ON FUNCTION public.get_daily_analytics(date) TO authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Inserts/updates: application server uses service_role (bypasses RLS).
-- SELECT for browser Realtime: tighten in production (e.g. only authenticated staff).

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_select_for_realtime'
  ) THEN
    CREATE POLICY "orders_select_for_realtime"
      ON public.orders
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;

-- Supabase-only frontend: allow customers (anon) to place orders directly.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_insert_for_customers'
  ) THEN
    CREATE POLICY "orders_insert_for_customers"
      ON public.orders
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (true);
  END IF;
END $$;

-- Optional: lock down anon later — use Supabase Auth for kitchen/admin and replace with:
-- USING (auth.role() = 'authenticated')

COMMENT ON POLICY "orders_select_for_realtime" ON public.orders IS
  'Allows anon SELECT so @supabase/supabase-js Realtime works from the browser. Replace with tenant/staff checks for production.';

-- ---------------------------------------------------------------------------
-- Realtime (Supabase Dashboard → Database → Publications, or run once:)
-- ---------------------------------------------------------------------------
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
