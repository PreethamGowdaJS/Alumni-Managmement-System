# Frontend Team Integration Guide — REVA ALUMNI CONNECT

This document specifies how the frontend team should integrate with the Supabase backend using `@supabase/supabase-js`.

---

## 1. Client Initialization

Use ONLY `SUPABASE_URL` and `SUPABASE_ANON_KEY` in frontend code. **NEVER** import or bundle `SUPABASE_SERVICE_ROLE_KEY`.

```js
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
);
```

> Reusable backend wrapper modules are also provided in `backend/services/` and validation helpers in `backend/validation/validators.mjs`.

---

## 2. Authentication Flow

1. **Sign Up:** `supabase.auth.signUp({ email, password, options: { data: { full_name } } })`
   - Do NOT send a `role` field expecting privilege assignment; new accounts always default to `'student'`.
2. **Sign In:** `supabase.auth.signInWithPassword({ email, password })`
3. **Fetch Authoritative Role:** Query `user_roles` (`select('role').eq('user_id', user.id).single()`).
4. **Password Reset:** `supabase.auth.resetPasswordForEmail(email, { redirectTo })` followed by `supabase.auth.updateUser({ password })`.

---

## 3. Role-to-API Access Matrix for UI Routing

- **All Authenticated Users (`student`, `alumni`, `admin`):**
  - Read/update own `profiles` row (`eq('id', user.id)`).
  - Browse/search verified alumni via `approved_alumni_directory` view or `rpc('search_alumni', ...)`.
  - Browse events via `published_events_summary` view.
  - Register/cancel events via `rpc('register_for_event', { p_event_id })` and `rpc('cancel_event_registration', { p_event_id })`.
  - Browse active jobs via `active_job_listings` view or `rpc('search_jobs', ...)`.
  - Apply to jobs via `rpc('submit_job_application', ...)`.
  - Send/view/cancel mentorship requests via `rpc('create_mentorship_request', ...)`, `mentorship_requests`, and `rpc('respond_to_mentorship_request', ...)`.
  - Read active announcements (`announcements` where `status = 'published'`).
- **Alumni (`alumni`):**
  - Submit `alumni_profiles` registration (starts `pending` until admin approval).
  - Once verified (`verification_status = 'approved'`), submit `job_posts` (starts `pending` until admin approval).
  - Accept/reject/complete incoming `mentorship_requests` via `rpc('respond_to_mentorship_request', ...)`.
- **Administrators (`admin`):**
  - Manage `departments`, `events`, `announcements`.
  - Verify/reject alumni via `rpc('verify_alumni_application', ...)` or Edge Function `alumni-verification`.
  - Moderate jobs via `rpc('moderate_job_post', ...)` or Edge Function `admin-management`.
  - View dashboard stats via `rpc('get_admin_dashboard_stats')`, participants via `rpc('get_event_participants', ...)`, and `audit_logs`.

---

## 4. Storage Uploads (`avatars` & `resumes`)

Both buckets are **private**. Always upload to a path starting with `${user.id}/` and render files using `createSignedUrl(...)`:

```js
// Avatar upload (<user_id>/<timestamp>_avatar.png)
const path = `${user.id}/${Date.now()}_${file.name}`;
await supabase.storage.from('avatars').upload(path, file, { contentType: file.type });
await supabase.from('profiles').update({ avatar_path: path }).eq('id', user.id);

// Signed URL for display
const { data } = await supabase.storage.from('avatars').createSignedUrl(path, 3600);
```

---

## 5. Error Handling Recommendations

- Event registration (`register_for_event`) returns PostgreSQL code `23505` for duplicate registrations and `22023` when capacity is reached or registration deadline has passed.
- RLS violations return code `42501` (`403 Forbidden`).
- Use `mapDatabaseError(err)` in `backend/validation/validators.mjs` for consistent user-facing error messages.
