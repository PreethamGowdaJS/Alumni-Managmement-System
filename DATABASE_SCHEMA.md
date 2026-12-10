# Database Schema & Relationship Documentation

**Project:** REVA ALUMNI CONNECT  
**Database Engine:** PostgreSQL 15+ (Supabase)

---

## Entity-Relationship Overview

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 signup trigger"
    PROFILES ||--|| USER_ROLES : "1:1 role assignment"
    PROFILES ||--o| ALUMNI_PROFILES : "0..1 alumni record"
    DEPARTMENTS ||--o{ ALUMNI_PROFILES : "categorizes"
    PROFILES ||--o{ EVENTS : "organizes"
    EVENTS ||--o{ EVENT_REGISTRATIONS : "has registrations"
    PROFILES ||--o{ EVENT_REGISTRATIONS : "registers"
    PROFILES ||--o{ JOB_POSTS : "posts"
    JOB_POSTS ||--o{ JOB_APPLICATIONS : "receives"
    PROFILES ||--o{ JOB_APPLICATIONS : "applies"
    PROFILES ||--o{ MENTORSHIP_REQUESTS : "student requests"
    PROFILES ||--o{ MENTORSHIP_REQUESTS : "alumni mentors"
    PROFILES ||--o{ ANNOUNCEMENTS : "publishes"
    PROFILES ||--o{ AUDIT_LOGS : "performs"
```

---

## Custom Enum Types (`001_initial_schema.sql`)

| Enum Type | Allowed Values |
| :--- | :--- |
| `public.app_role` | `student`, `alumni`, `admin` |
| `public.verification_status` | `pending`, `approved`, `rejected` |
| `public.profile_visibility` | `public`, `alumni_and_students`, `private` |
| `public.event_type` | `reunion`, `workshop`, `webinar`, `networking`, `seminar`, `other` |
| `public.event_mode` | `online`, `offline`, `hybrid` |
| `public.event_status` | `draft`, `published`, `cancelled`, `completed` |
| `public.registration_status` | `registered`, `cancelled`, `attended`, `no_show` |
| `public.employment_type` | `internship`, `full_time`, `part_time`, `remote`, `contract` |
| `public.job_status` | `pending`, `approved`, `rejected`, `closed` |
| `public.application_status` | `submitted`, `under_review`, `shortlisted`, `rejected`, `accepted`, `withdrawn` |
| `public.mentorship_status` | `pending`, `accepted`, `rejected`, `completed`, `cancelled` |
| `public.announcement_type` | `general`, `event`, `career`, `university_update`, `urgent` |
| `public.announcement_status` | `draft`, `published`, `archived` |

---

## Tables Reference

### 1. `public.profiles` (`002_auth_and_roles.sql`)
- **Primary Key:** `id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
- **Columns:** `id`, `full_name` (2–120 chars), `email` (unique, regex-validated), `phone_number` (regex-validated), `avatar_path` (safe relative path), `city`, `country` (default `'India'`), `bio` (max 1000 chars), `created_at`, `updated_at`.
- **Triggers:** Auto-created on `auth.users` insert via `handle_new_user()`; email synced on `auth.users` update; immutable `id`/`email` protection for non-admins.

### 2. `public.user_roles` (`002_auth_and_roles.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `user_id` (`UNIQUE`, references `profiles.id`), `assigned_by` (references `profiles.id`).
- **Columns:** `id`, `user_id`, `role` (`app_role`, default `'student'`), `assigned_by`, `created_at`.

### 3. `public.departments` (`003_alumni_management.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Columns:** `id`, `department_name` (`UNIQUE`), `department_code` (`UNIQUE`, `^[A-Z0-9_-]{2,15}$`), `description`, `created_at`.
- **Trigger:** `normalize_department_fields()` uppercases `department_code` and trims `department_name`.

### 4. `public.alumni_profiles` (`003_alumni_management.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `user_id` (`UNIQUE`, references `profiles.id`), `department_id` (references `departments.id` `ON DELETE RESTRICT`), `verified_by` (references `profiles.id`).
- **Columns:** `id`, `user_id`, `department_id`, `registration_number` (`UNIQUE`), `degree`, `graduation_year` (1950 to `current_year + 1`), `current_company`, `job_title`, `industry`, `skills` (`TEXT[]`, max 30), `linkedin_url`, `portfolio_url`, `professional_experience`, `profile_visibility`, `verification_status` (default `'pending'`), `rejection_reason`, `verified_by`, `verified_at`, `created_at`, `updated_at`.

### 5. `public.events` (`004_events.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `organizer_id` (references `profiles.id` `ON DELETE RESTRICT`).
- **Constraints:** `end_date > start_date`, `registration_deadline <= start_date`, `capacity IS NULL OR capacity > 0`.

### 6. `public.event_registrations` (`004_events.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `event_id` (references `events.id`), `user_id` (references `profiles.id`).
- **Constraints:** `UNIQUE (event_id, user_id)`.
- **Trigger:** `validate_event_registration_write()` locks parent `events` row (`FOR UPDATE`) and checks published status, deadline, and capacity.

### 7. `public.job_posts` (`005_jobs.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `posted_by` (references `profiles.id`), `reviewed_by` (references `profiles.id`).
- **Columns:** `id`, `company_name`, `job_title`, `job_description`, `location`, `employment_type`, `experience_required`, `salary_range`, `skills_required`, `application_url`, `application_deadline`, `posted_by`, `reviewed_by`, `reviewed_at`, `rejection_reason`, `status` (default `'pending'`), `created_at`, `updated_at`.

### 8. `public.job_applications` (`005_jobs.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `job_id` (references `job_posts.id`), `applicant_id` (references `profiles.id`).
- **Constraints:** `UNIQUE (job_id, applicant_id)`.

### 9. `public.mentorship_requests` (`006_mentorship.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `student_id` (references `profiles.id`), `alumni_id` (references `profiles.id`).
- **Constraints:** `student_id <> alumni_id`; partial unique index `uq_mentorship_active_pair` on `(student_id, alumni_id) WHERE request_status IN ('pending', 'accepted')`.

### 10. `public.announcements` (`007_announcements_and_logs.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `published_by` (references `profiles.id`).
- **Constraints:** `expires_at IS NULL OR published_at IS NULL OR expires_at > published_at`.

### 11. `public.audit_logs` (`007_announcements_and_logs.sql`)
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Foreign Keys:** `performed_by` (references `profiles.id` `ON DELETE SET NULL`).
- **Immutability:** Trigger `trg_audit_logs_immutable` blocks all `UPDATE` and `DELETE` operations.

---

## Privacy-Safe Views (`012_views_and_statistics.sql`)

| View Name | Purpose | Security |
| :--- | :--- | :--- |
| `public.approved_alumni_directory` | Verified, non-private alumni directory | Excludes `email`, `phone_number`, `registration_number`; `authenticated` only |
| `public.published_events_summary` | Published/completed events with seat counts | `authenticated` only |
| `public.active_job_listings` | Approved jobs where `application_deadline >= now()` | `authenticated` only |

---

## Performance Indexes (`009_indexes.sql`)

- **Trigram GIN Indexes (`pg_trgm`):** `profiles.full_name`, `alumni_profiles.current_company`, `alumni_profiles.job_title`, `job_posts.company_name`, `job_posts.job_title`, `job_posts.location`.
- **Full-Text Search GIN Index:** `job_posts` (`job_title`, `company_name`, `job_description`).
- **Array GIN Indexes:** `alumni_profiles.skills`, `job_posts.skills_required`.
- **Partial & Composite Indexes:** Approved alumni directory `(department_id, graduation_year DESC)`, active event registrations, `(status, application_deadline)` on `job_posts`, `(student_id, request_status)` and `(alumni_id, request_status)` on `mentorship_requests`, `(table_name, record_id)` and `created_at DESC` on `audit_logs`.
