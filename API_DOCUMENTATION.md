# API Documentation — REVA ALUMNI CONNECT

All APIs run natively on **Supabase Auth**, **Supabase PostgREST**, **PostgreSQL RPCs**, **Supabase Storage**, and **Supabase Edge Functions**. Every database and RPC call requires an authenticated JWT (`Authorization: Bearer <access_token>`) and `apikey: <SUPABASE_ANON_KEY>`.

Standard service-layer wrapper return format (`backend/services/*.mjs`):
```json
{
  "data": { ... },
  "error": null
}
```
Error format:
```json
{
  "data": null,
  "error": {
    "code": "FORBIDDEN | VALIDATION_ERROR | CONFLICT | NOT_FOUND | BUSINESS_RULE_VIOLATION",
    "message": "Human-readable safe error message",
    "status": 403
  }
}
```

---

## 1. Authentication & Profile Operations

| Operation | Allowed Roles | Supabase Native Mechanism / Service Method | Notes |
| :--- | :--- | :--- | :--- |
| Register user | Public | `supabase.auth.signUp()` / `registerUser()` | Auto-creates `profiles` + `student` role in `user_roles` |
| Login user | Public | `supabase.auth.signInWithPassword()` / `loginUser()` | Returns JWT `access_token` & `refresh_token` |
| Logout user | Authenticated | `supabase.auth.signOut()` / `logoutUser()` | Revokes session |
| Reset password | Public | `supabase.auth.resetPasswordForEmail()` / `resetPassword()` | Sends recovery email |
| Update password | Authenticated | `supabase.auth.updateUser({ password })` / `updatePassword()` | Requires valid recovery or active session |
| Get authenticated user | Authenticated | `supabase.auth.getUser()` + `user_roles` / `getAuthenticatedUser()` | Returns user + authoritative role |
| Get user profile | Authenticated | `GET /rest/v1/profiles?id=eq.<uid>` / `getUserProfile()` | RLS restricts to owner or `admin` |
| Update own profile | Authenticated | `PATCH /rest/v1/profiles?id=eq.<uid>` / `updateUserProfile()` | `email` and `id` are protected |

---

## 2. Alumni Management Operations

| Operation | Allowed Roles | Mechanism / RPC / Endpoint | Validation & Rules |
| :--- | :--- | :--- | :--- |
| Submit alumni registration | `student` | `POST /rest/v1/alumni_profiles` / `submitAlumniRegistration()` | Forces `verification_status = 'pending'` |
| Get alumni profile | Owner / `admin` / Auth | `GET /rest/v1/alumni_profiles` (own) or `approved_alumni_directory` (others) | Private PII hidden for others |
| Update alumni profile | Owner (`alumni`/`student`) | `PATCH /rest/v1/alumni_profiles?user_id=eq.<uid>` / `updateAlumniProfile()` | Cannot mutate `verification_status` |
| Get approved alumni directory | `student`, `alumni`, `admin` | `GET /rest/v1/approved_alumni_directory` / `getApprovedAlumniDirectory()` | Excludes pending/rejected/private |
| Search & filter alumni | `student`, `alumni`, `admin` | `POST /rest/v1/rpc/search_alumni` / `searchAlumni()` | Filters: `p_search`, `p_department_id`, `p_graduation_year`, `p_company`, `p_city`, `p_limit`, `p_offset` |
| Verify alumni | `admin` | `POST /rest/v1/rpc/verify_alumni_application` / `verifyAlumni()` | Sets `approved`, upgrades role to `alumni`, writes `audit_logs` |
| Reject alumni application | `admin` | `POST /rest/v1/rpc/verify_alumni_application` / `rejectAlumniApplication()` | Requires `p_rejection_reason` (min 5 chars) |

---

## 3. Events & Registrations Operations

| Operation | Allowed Roles | Mechanism / RPC / Endpoint | Validation & Rules |
| :--- | :--- | :--- | :--- |
| Create event | `admin` | `POST /rest/v1/events` / `createEvent()` | `end_date > start_date`, `registration_deadline <= start_date` |
| Get all published events | `student`, `alumni`, `admin` | `GET /rest/v1/published_events_summary` / `getPublishedEvents()` | Includes `registered_count`, `remaining_seats` |
| Get event by ID | `student`, `alumni`, `admin` | `GET /rest/v1/published_events_summary?id=eq.<id>` / `getEventById()` | Drafts hidden from non-admins |
| Update event | `admin` | `PATCH /rest/v1/events?id=eq.<id>` / `updateEvent()` | Admin-only RLS + audit log |
| Delete event | `admin` | `DELETE /rest/v1/events?id=eq.<id>` / `deleteEvent()` | Admin-only RLS + audit log |
| Register for event | `student`, `alumni`, `admin` | `POST /rest/v1/rpc/register_for_event` / `registerForEvent()` | Row-lock `FOR UPDATE`, enforces capacity, deadline, published status, no duplicates |
| Cancel event registration | Owner | `POST /rest/v1/rpc/cancel_event_registration` / `cancelEventRegistration()` | Blocked if already marked `attended` |
| Get event participants | `admin` | `POST /rest/v1/rpc/get_event_participants` / `getEventParticipants()` | Returns contact info only to admins |
| Track attendance | `admin` | `POST /rest/v1/rpc/record_event_attendance` / `trackAttendance()` | Sets `attended` or `no_show` |

---

## 4. Jobs & Applications Operations

| Operation | Allowed Roles | Mechanism / RPC / Endpoint | Validation & Rules |
| :--- | :--- | :--- | :--- |
| Create job posting | Verified `alumni`, `admin` | `POST /rest/v1/job_posts` / `createJobPosting()` | Non-admins forced to `status = 'pending'`; deadline must be future |
| Get approved job listings | `student`, `alumni`, `admin` | `GET /rest/v1/active_job_listings` / `getApprovedJobListings()` | Automatically excludes expired deadlines |
| Search & filter jobs | `student`, `alumni`, `admin` | `POST /rest/v1/rpc/search_jobs` / `searchJobs()` | Filters: `p_search`, `p_company`, `p_location`, `p_employment_type`, `p_limit`, `p_offset` |
| Approve / Reject / Close job | `admin` (or poster for `close`) | `POST /rest/v1/rpc/moderate_job_post` / `approveJob()`, `rejectJob()`, `closeJob()` | Audits status transitions |
| Close expired jobs | `admin` | `POST /rest/v1/rpc/close_expired_jobs` | Transitions expired `approved` jobs to `closed` |
| Submit job application | `student`, `alumni`, `admin` | `POST /rest/v1/rpc/submit_job_application` / `submitJobApplication()` | Prevents duplicate applications, expired jobs, and self-apply |
| Get user applications | Owner | `GET /rest/v1/job_applications?applicant_id=eq.<uid>` / `getUserApplications()` | RLS restricts to applicant, job poster, or admin |

---

## 5. Mentorship Operations

| Operation | Allowed Roles | Mechanism / RPC / Endpoint |
| :--- | :--- | :--- |
| Create mentorship request | `student`, `alumni`, `admin` | `POST /rest/v1/rpc/create_mentorship_request` (`p_alumni_user_id`, `p_subject`, `p_message`) |
| Get incoming requests | `alumni` | `GET /rest/v1/mentorship_requests?alumni_id=eq.<uid>` / `getIncomingRequests()` |
| Get outgoing requests | `student` | `GET /rest/v1/mentorship_requests?student_id=eq.<uid>` / `getOutgoingRequests()` |
| Accept / Reject request | Target `alumni` (or `admin`) | `POST /rest/v1/rpc/respond_to_mentorship_request` (`p_decision`: `'accepted' \| 'rejected'`) |
| Cancel / Complete mentorship | Participant (or `admin`) | `POST /rest/v1/rpc/respond_to_mentorship_request` (`p_decision`: `'cancelled' \| 'completed'`) |

---

## 6. Announcements & Admin Operations

| Operation | Allowed Roles | Mechanism / RPC / Endpoint |
| :--- | :--- | :--- |
| Get active announcements | `student`, `alumni`, `admin` | `GET /rest/v1/announcements?status=eq.published` / `getActiveAnnouncements()` |
| Create / Publish / Update / Delete announcement | `admin` | `POST/PATCH/DELETE /rest/v1/announcements` |
| Manage departments | `admin` (read: all auth) | `GET/POST/PATCH/DELETE /rest/v1/departments` |
| Get dashboard statistics | `admin` | `POST /rest/v1/rpc/get_admin_dashboard_stats` |
| Get event statistics | `admin` | `POST /rest/v1/rpc/get_event_statistics` |
| Manage user roles | `admin` | `POST /rest/v1/rpc/assign_user_role` |
| View audit logs | `admin` | `GET /rest/v1/audit_logs` |

---

## 7. Edge Functions (`/functions/v1/...`)

All Edge Functions enforce `verify_jwt = true` in `supabase/config.toml` and verify JWT + role via `_shared/auth.ts`:

1. **`POST /functions/v1/admin-management`** (`admin` only)
   - `action`: `'dashboard_stats' | 'assign_role' | 'moderate_job' | 'close_expired_jobs' | 'list_audit_logs' | 'record_attendance'`
2. **`GET | POST /functions/v1/alumni-verification`** (`admin` only)
   - `GET`: lists pending alumni applications with department & profile context.
   - `POST`: `{ action: 'list_pending' }` or `{ alumni_profile_id, decision: 'approved' | 'rejected', rejection_reason? }`
3. **`POST /functions/v1/notification-service`** (Authenticated; role-checked per `event_type`)
   - Dispatches notifications via `RESEND_API_KEY` or `NOTIFICATION_WEBHOOK_URL` if configured, and records delivery metadata in `audit_logs`.

---

## 8. Storage Operations

- **Avatars Bucket (`avatars`):** Path `<user_id>/<timestamp>_<filename>` (max 2 MiB; `image/jpeg`, `image/png`, `image/webp`).
- **Resumes Bucket (`resumes`):** Path `<user_id>/<job_id>/<timestamp>_<filename>` (max 5 MiB; `pdf`, `doc`, `docx`).
- Use `supabase.storage.from(bucket).createSignedUrl(path, expiresIn)` because both buckets are private (`public = false`).
