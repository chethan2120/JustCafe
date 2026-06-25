# JustCafe

Full-stack QR-based ordering web application for JustCafe.

## Tech Stack

- **Frontend**: React (Vite), Tailwind CSS
- **Backend**: Node.js, Express.js, Socket.io
- **Database**: MongoDB (Mongoose)

## Project Structure

```
root/
├── index.js          # Main backend entry (Hostinger-compatible)
├── package.json
├── client/           # React frontend (Vite)
│   └── dist/         # Built frontend (after npm run build)
├── config/
├── routes/
├── controllers/
├── models/
├── middleware/
├── utils/
├── demoRoutes.js
└── demoStore.js
```

## Local Development

1. Clone the project.
2. Create `.env` in project root (copy from `.env.example`).
3. Install and run:

```bash
npm install
cd client && npm install && cd ..
npm run build    # Build frontend
npm start        # Run backend (serves frontend from client/dist)
```

4. Open `http://localhost:3000` (or `PORT` from `.env`).

**Important:** The server only serves the **built** site from `client/dist`. If you change files under `client/src`, run **`npm run build`** again and refresh (or restart nothing—new hashed JS is picked up). To work on the UI with hot reload, use Vite in a second terminal:

```bash
npm run dev:client
```

Then open **`http://localhost:5173`** (it proxies `/api` and `/socket.io` to port 3000—keep `npm start` running).

### Demo mode (no database)

If you **don't** set `MONGODB_URI` in `.env`, the app runs in **demo mode** with in-memory data:

- **Customer menu** at `/menu?table=1`
- **Admin login**: `admin@JustCafes.demo` / `demo123` (legacy demo emails still work)

### Admin analytics storage

When you open **Day analytics** in the admin panel, the server **saves** that day’s report automatically:

- **With MongoDB**: collection `analyticsnapshots` (one document per calendar day, updated each time you view that date).
- **Demo mode**: JSON file `data/analyticsSnapshots.json` (gitignored).

Use **Export JSON** in the analytics modal to download the current report. List saved days via `GET /api/admin/analytics/snapshots` (admin auth required).

## Supabase (PostgreSQL) — optional analytics plane

This repo includes a **production-oriented Supabase layer**: Postgres `orders` table, RPC daily analytics, Express routes, and browser Realtime.

- **SQL & setup:** see [`supabase/README.md`](supabase/README.md) and [`supabase/migrations/20260320120000_orders_analytics.sql`](supabase/migrations/20260320120000_orders_analytics.sql).
- **Server env:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (optional `SUPABASE_ORDER_INGEST_SECRET`).
- **Routes:** `POST /api/supabase/orders`, `GET /api/supabase/analytics/day?date=YYYY-MM-DD` (admin JWT).
- **Frontend:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` + `useSupabaseOrderInserts` hook.

Core ordering can remain on MongoDB; use Supabase as a **mirror/reporting** database or migrate fully later.

## Deployment to Hostinger (Node.js Web App)

1. **Upload** your project to Hostinger (or connect GitHub).

2. **Create `.env`** in project root with:
   - `PORT` (Hostinger may auto-set; default 3000)
   - `MONGODB_URI` – MongoDB Atlas connection string
   - `JWT_SECRET` – secure random string
   - `CLIENT_ORIGIN` – your app URL (e.g. `https://yourdomain.com`)
   - `ADMIN_DEFAULT_EMAIL`, `ADMIN_DEFAULT_PASSWORD`

3. **Deploy**:

```bash
npm install
npm run build
npm start
```

4. **Hostinger Node.js** app settings:
   - **Application root**: `/` (project root)
   - **Build command**: `npm run build` (builds frontend to `client/dist`)
   - **Start command**: `npm start` (runs `node index.js`)

## API Endpoints

- `GET /api/menu` – fetch public menu
- `POST /api/order` – create order
- `GET /api/orders` – get orders
- `PUT /api/order/:id` – update status
- `POST /api/order/checkout` – checkout table
- `POST /api/review` – submit review
- `GET /api/admin/*` – admin routes (auth required)

## QR Flow

Generate QR codes pointing to `/menu?table=1`, `/menu?table=2`, etc.
