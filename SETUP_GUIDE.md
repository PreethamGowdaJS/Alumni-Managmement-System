# Setup & Deployment Guide — REVA ALUMNI CONNECT

This guide covers setting up **REVA ALUMNI CONNECT** locally using the Supabase CLI or deploying directly to a hosted Supabase project.

---

## 1. Prerequisites

- **Git** (installed)
- **Node.js >= 20** (verified: `v24.18.0`)
- **Supabase CLI** (`npm install -g supabase` or Scoop/Homebrew) + **Docker Desktop** (for local Supabase stack)
- Optional: **PostgreSQL `psql` client** for running `backend/tests/sql_tests.sql` directly

---

## 2. Environment Variables (`.env`)

Copy `.env.example` to `.env` and populate values from your **Supabase Dashboard -> Project Settings**:

| Variable | Where to Obtain | Exposure |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Project Settings -> API -> Project URL | Public / Client & Backend |
| `SUPABASE_ANON_KEY` | Project Settings -> API -> `anon` `public` key | Public / Client & Backend |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings -> API -> `service_role` secret | **Server-side / Edge Functions ONLY** |
| `DATABASE_URL` | Project Settings -> Database -> Connection string (URI) | **Server-side / Migrations / SQL Tests ONLY** |
| `SUPABASE_PROJECT_REF` | Project Settings -> General -> Reference ID | CLI deployment |
| `SITE_URL` | Your frontend origin (e.g. `http://localhost:3000`) | Auth redirect config |
| `RESEND_API_KEY` | Optional: Resend API key for email notifications | Edge Function secret |
| `NOTIFICATION_WEBHOOK_URL` | Optional: Webhook URL for notification events | Edge Function secret |
| `NOTIFICATION_FROM_EMAIL` | Optional: Sender email address | Edge Function secret |

---

## 3. Option A — Local Development Setup (Supabase CLI)

```bash
# 1. Start local Supabase containers (Postgres, Auth, Storage, Studio, Edge Runtime)
supabase start

# 2. Apply all 12 SQL migrations + supabase/seed.sql cleanly
supabase db reset

# 3. Inspect generated local URLs & keys
supabase status

# 4. Serve Edge Functions locally
supabase functions serve --env-file .env
```

---

## 4. Option B — Hosted Supabase Project Deployment

```bash
# 1. Authenticate and link to your hosted Supabase project
supabase login
supabase link --project-ref <SUPABASE_PROJECT_REF>

# 2. Push all 12 SQL migrations in order (001 through 012)
supabase db push

# 3. Optional: Load fictional seed data (dev/staging only)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql

# 4. Configure Edge Function secrets
supabase secrets set RESEND_API_KEY=your_key NOTIFICATION_FROM_EMAIL=noreply@alumni.reva.edu.in

# 5. Deploy Edge Functions
supabase functions deploy admin-management
supabase functions deploy alumni-verification
supabase functions deploy notification-service
```

### Manual SQL Execution Order (If Not Using Supabase CLI)
Execute these files in exact order in **Supabase Dashboard -> SQL Editor**:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_auth_and_roles.sql`
3. `supabase/migrations/003_alumni_management.sql`
4. `supabase/migrations/004_events.sql`
5. `supabase/migrations/005_jobs.sql`
6. `supabase/migrations/006_mentorship.sql`
7. `supabase/migrations/007_announcements_and_logs.sql`
8. `supabase/migrations/008_rls_policies.sql`
9. `supabase/migrations/009_indexes.sql`
10. `supabase/migrations/010_functions_and_triggers.sql`
11. `supabase/migrations/011_storage_policies.sql`
12. `supabase/migrations/012_views_and_statistics.sql`
13. *(Optional dev data)* `supabase/seed.sql`

---

## 5. Bootstrapping Your First Production Admin

1. Register an account via Supabase Auth (`signUp`) or create a user in **Dashboard -> Authentication -> Users**.
2. Promote that user to `admin` once via the SQL Editor (running as `postgres`):
```sql
UPDATE public.user_roles
SET role = 'admin', assigned_by = user_id
WHERE user_id = '<YOUR-ADMIN-USER-UUID>';
```
3. All subsequent admin role assignments should be performed via `assign_user_role(...)` or the `admin-management` Edge Function.

---

## 6. Installing Backend Service Dependencies & Running Tests

```bash
cd backend
npm install
npm run test:unit
```

To run database & live integration tests against a migrated Supabase instance:
```bash
# 1. PostgreSQL + RLS transaction test suite (rolls back cleanly)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/tests/sql_tests.sql

# 2. Live Supabase end-to-end integration test suite
node --test backend/tests/supabase_integration.test.mjs
```
