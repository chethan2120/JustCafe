# Supabase (PostgreSQL) — Orders & analytics

## 1. Create a project

[supabase.com](https://supabase.com) → New project → note **Project URL**, **anon key**, **service_role key**.

## 2. Run the migration

Open **SQL Editor** → paste `migrations/20260320120000_orders_analytics.sql` → Run.

Then enable **Realtime** for `orders`:

- **Dashboard** → **Database** → **Publications** → `supabase_realtime` → add table `orders`,  
  **or** run once (if not already added):

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
```

## 3. Environment variables

**Server** (project root `.env`):

| Variable | Purpose |
|----------|---------|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side API (bypasses RLS) |
| `SUPABASE_ORDER_INGEST_SECRET` | Optional shared secret for `POST /api/supabase/orders` header `X-Order-Ingest-Secret` |

**Browser** (Realtime) — `client/.env.local` or root with Vite prefix:

| Variable | Purpose |
|----------|---------|
| `VITE_SUPABASE_URL` | Same project URL |
| `VITE_SUPABASE_ANON_KEY` | **Anon** key only |

Rebuild the client after changing `VITE_*` vars: `npm run build`.

## 4. Security notes

- **Never** expose `SUPABASE_SERVICE_ROLE_KEY` in the frontend.
- The migration includes `SELECT` for **anon** so **Realtime** works from the browser; for public production apps, switch to **authenticated** staff users or narrow RLS.
- Analytics RPC `get_daily_analytics` is executable only with **service role** (Express uses it).

## 5. API

| Method | Path | Auth |
|--------|------|------|
| `POST` | `/api/supabase/orders` | Admin JWT **or** `X-Order-Ingest-Secret` |
| `GET` | `/api/supabase/analytics/day?date=YYYY-MM-DD` | Admin JWT |

If Supabase env is missing, these routes return **503** with `SUPABASE_NOT_CONFIGURED`.

## 6. Daily analytics JSON shape

Returned by `GET /api/supabase/analytics/day`:

- `date`, `total_orders`, `total_sales`, `total_paid`, `unpaid_sales`, `avg_order_value`, `items_sold`, `tables_served`
- `by_hour`: JSON array of **24** integers (counts), index = hour **0–23** (UTC)

## 7. Realtime (React)

```js
import { useCallback, useState } from "react";
import { useSupabaseOrderInserts } from "./hooks/useSupabaseOrderInserts.js";

function KitchenWatch() {
  const [last, setLast] = useState(null);
  const onInsert = useCallback((row) => setLast(row), []);
  useSupabaseOrderInserts(onInsert);
  return <pre>{last ? JSON.stringify(last, null, 2) : "Listening…"}</pre>;
}
```
