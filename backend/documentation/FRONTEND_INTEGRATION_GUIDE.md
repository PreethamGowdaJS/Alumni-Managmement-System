# Frontend Integration Guide — REVA ALUMNI CONNECT

This document describes the completed **HTML5 + CSS3 + Vanilla JavaScript (ES Modules) + Vite** frontend integration with the Supabase PostgreSQL backend (`backend/services/*.mjs`, `supabase/migrations/`, and `supabase/functions/`).

---

## 1. Environment Configuration (`.env.local`)

Copy `.env.example` to `.env.local` for local frontend development:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-or-anon-key
```

> **Security:** Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are exposed to the browser (`src/js/supabaseClient.js`). `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` are NEVER referenced or bundled in frontend code.

---

## 2. Frontend Module Architecture (`src/js/` & `src/css/`)

- `index.html` — Single-page Vanilla HTML5 application shell (`authGate` + `appShell` + `modalBackdrop` + `toastContainer`). Zero inline event handlers.
- `style.css` -> imports `src/css/styles.css` — Responsive university navy/white/light-blue theme with mobile drawer navigation.
- `script.js` -> imports `src/js/app.js` — Application router and initialization.
- `src/js/supabaseClient.js` — Wraps `backend/services/supabaseClient.mjs` (`persistSession: true`, `autoRefreshToken: true`) and provides `invokeEdgeFunction()`.
- `src/js/utils.js` — Safe DOM builder (`el`, `clearEl`, `textContent` only; zero `innerHTML`), modals, toasts, loading/empty/error states, and URL sanitization (`safeExternalUrl`).
- `src/js/auth.js` — Integrates `backend/services/authService.mjs` and `storageService.mjs` (`signUp`, `signInWithPassword`, `signOut`, `resetPasswordForEmail`, `updateUser`, `onAuthStateChange`, `uploadAvatar`, `getAvatarSignedUrl`).
- `src/js/dashboard.js` — Role-scoped live metrics (`admin-management` Edge Function for admins; authorized view counts & recent lists for students/alumni).
- `src/js/alumni.js` — Integrates `alumniService.mjs` and `adminService.mjs` (`search_alumni`, `approved_alumni_directory`, `departments`, `submitAlumniRegistration`, `updateAlumniProfile`).
- `src/js/students.js` — Queries `user_roles` (`role = 'student'`) joined with `profiles!user_roles_user_id_fkey` while enforcing RLS privacy.
- `src/js/events.js` — Integrates `eventService.mjs` (`published_events_summary`, `register_for_event`, `cancel_event_registration`).
- `src/js/jobs.js` — Integrates `jobService.mjs` and `storageService.mjs` (`search_jobs`, `createJobPosting`, `closeJob`, `submitJobApplication`, `getUserApplications`, private `resumes` bucket uploads).
- `src/js/mentorship.js` — Integrates `mentorshipService.mjs` and `alumniService.mjs` (mentor discovery, `create_mentorship_request`, `respond_to_mentorship_request`).
- `src/js/announcements.js` — Integrates `announcementService.mjs` (`announcements` where `status = 'published'`).
- `src/js/admin.js` — Admin console invoking protected Edge Functions (`alumni-verification`, `admin-management`) and RLS-protected services (`departments`, `events`, `announcements`).

---

## 3. Contact Section Status

The backend schema (`001`–`012`) and Edge Functions do not include a `contact_messages` table or persistence endpoint. Accordingly, the Contact page displays REVA Alumni Relations contact channels and explicitly disables form submission with a clear notice rather than simulating fake submissions.

---

## 4. Running Locally

```bash
npm install
npm run dev      # Starts Vite dev server (http://localhost:5173)
npm run build    # Produces verified dist/ production bundle
npm test         # Runs backend validation/schema + frontend security/build tests
```
