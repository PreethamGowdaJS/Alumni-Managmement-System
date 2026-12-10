# REVA ALUMNI CONNECT — Backend Architecture

**REVA ALUMNI CONNECT** is a centralized, production-minded **Supabase + PostgreSQL** backend for managing university alumni records, event registrations, career opportunities, student-alumni mentorship, official announcements, and administrative governance.

> **Scope:** Strictly backend-only (PostgreSQL schema, RLS, Auth triggers, RPC functions, Storage policies, Edge Functions, reusable Supabase service modules, validation, documentation, and test suites). No frontend UI or Express server duplication is included.

---

## Core Technology Stack

1. **Supabase PostgreSQL 15+** — Normalized relational database with strict `CHECK`, `UNIQUE`, and foreign-key constraints.
2. **Supabase Auth** — Email/password authentication, email verification, password reset/recovery, JWT session management, and automatic `profiles` + `student` role provisioning.
3. **Supabase Row Level Security (RLS)** — Default-deny database-level access control on all 11 tables and 2 storage buckets.
4. **PostgreSQL Functions & Triggers** — Transactional RPCs (`verify_alumni_application`, `register_for_event`, `moderate_job_post`, `assign_user_role`, etc.) and automatic audit/validation triggers.
5. **Supabase Edge Functions (Deno)** — Server-side privileged orchestration (`admin-management`, `alumni-verification`, `notification-service`).
6. **Supabase Storage** — Private `avatars` (2 MiB, JPEG/PNG/WebP) and `resumes` (5 MiB, PDF/DOC/DOCX) buckets with owner-scoped RLS.
7. **Supabase REST & RPC APIs** — Native PostgREST endpoints accessed via `@supabase/supabase-js` or HTTP REST.

---

## Repository Structure

```text
.
├── .env.example
├── .gitignore
├── BACKEND_README.md
├── DATABASE_SCHEMA.md
├── API_DOCUMENTATION.md
├── SECURITY_DOCUMENTATION.md
├── SETUP_GUIDE.md
├── TEST_REPORT.md
├── supabase/
│   ├── config.toml
│   ├── seed.sql
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_auth_and_roles.sql
│   │   ├── 003_alumni_management.sql
│   │   ├── 004_events.sql
│   │   ├── 005_jobs.sql
│   │   ├── 006_mentorship.sql
│   │   ├── 007_announcements_and_logs.sql
│   │   ├── 008_rls_policies.sql
│   │   ├── 009_indexes.sql
│   │   ├── 010_functions_and_triggers.sql
│   │   ├── 011_storage_policies.sql
│   │   └── 012_views_and_statistics.sql
│   └── functions/
│       ├── deno.json
│       ├── _shared/
│       │   ├── auth.ts
│       │   ├── cors.ts
│       │   └── response.ts
│       ├── admin-management/index.ts
│       ├── alumni-verification/index.ts
│       └── notification-service/index.ts
└── backend/
    ├── package.json
    ├── services/
    │   ├── index.mjs
    │   ├── supabaseClient.mjs
    │   ├── authService.mjs
    │   ├── alumniService.mjs
    │   ├── eventService.mjs
    │   ├── jobService.mjs
    │   ├── mentorshipService.mjs
    │   ├── announcementService.mjs
    │   ├── adminService.mjs
    │   └── storageService.mjs
    ├── validation/
    │   └── validators.mjs
    ├── documentation/
    │   └── FRONTEND_INTEGRATION_GUIDE.md
    └── tests/
        ├── sql_tests.sql
        ├── validation_and_schema.test.mjs
        └── supabase_integration.test.mjs
```

---

## Documentation Index

- **Database Schema & Relationships:** [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- **API & RPC Reference:** [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
- **Security & RLS Model:** [SECURITY_DOCUMENTATION.md](./SECURITY_DOCUMENTATION.md)
- **Setup & Deployment Guide:** [SETUP_GUIDE.md](./SETUP_GUIDE.md)
- **Frontend Integration Contract:** [FRONTEND_INTEGRATION_GUIDE.md](./backend/documentation/FRONTEND_INTEGRATION_GUIDE.md)
- **Test Execution Report:** [TEST_REPORT.md](./TEST_REPORT.md)
