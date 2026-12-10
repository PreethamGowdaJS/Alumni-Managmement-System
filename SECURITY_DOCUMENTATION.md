# Security Documentation — REVA ALUMNI CONNECT

## 1. Security Architecture Principles

- **Default-Deny Permissions:** Every `public` table has `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`. Baseline `anon` privileges are revoked; only explicitly authorized `authenticated` operations are permitted.
- **Zero Trust in Client Input:** Role claims in signup metadata (`raw_user_meta_data.role`) and client-supplied `user_id` fields are ignored or overridden by `auth.uid()` and database triggers.
- **No RLS Recursion:** Role helper functions (`get_my_role()`, `has_role()`, `is_admin()`, `is_verified_alumni()`) are `SECURITY DEFINER` with `SET search_path = public`, reading `user_roles` / `alumni_profiles` directly without re-triggering RLS policies.
- **Database-Enforced Invariants:** Validation triggers and `CHECK`/`UNIQUE` constraints act as the final enforcement layer behind frontend/service validation.

---

## 2. Role-Based Access Control (RBAC) Matrix

| Resource / Action | `anon` | `student` | `alumni` (Verified) | `admin` |
| :--- | :---: | :---: | :---: | :---: |
| `profiles` (own row) | ✗ | Read / Update | Read / Update | Read / Update / Delete |
| `profiles` (other users) | ✗ | ✗ | ✗ | Read / Update / Delete |
| `user_roles` (own) | ✗ | Read | Read | Read / Assign / Update |
| `departments` | ✗ | Read | Read | Read / Create / Update / Delete |
| `alumni_profiles` (own) | ✗ | Create (pending) / Read / Update | Read / Update | Full CRUD + Verify / Reject |
| `approved_alumni_directory` | ✗ | Read | Read | Read |
| `events` (published) | ✗ | Read | Read | Full CRUD (incl. draft/cancelled) |
| `event_registrations` | ✗ | Own Read / Register / Cancel | Own Read / Register / Cancel | Full Read + Attendance |
| `job_posts` (create) | ✗ | ✗ | Create (`pending` only) | Create / Moderate / Delete |
| `active_job_listings` | ✗ | Read | Read | Read |
| `job_applications` | ✗ | Create / Read Own / Withdraw | Create / Read Own / Posted Jobs | Full Read / Manage |
| `mentorship_requests` | ✗ | Create / Read Own / Cancel | Read Own / Accept / Reject / Complete | Full Read / Moderate |
| `announcements` | ✗ | Read Published Active | Read Published Active | Full CRUD |
| `audit_logs` | ✗ | ✗ | ✗ | Read Only (Append-only) |

---

## 3. Anti-Escalation & Privacy Protections

1. **Signup Role Spoofing Prevention (`002_auth_and_roles.sql`):**
   - `handle_new_user()` always inserts `'student'` into `public.user_roles` regardless of `raw_user_meta_data`.
2. **Self-Promotion Prevention (`008_rls_policies.sql`, `010_functions_and_triggers.sql`):**
   - Only `public.is_admin()` may `INSERT`/`UPDATE`/`DELETE` `public.user_roles`.
   - `assign_user_role()` prevents demoting the last remaining `admin`.
3. **Alumni Self-Approval Prevention (`003_alumni_management.sql`):**
   - `validate_alumni_profile_write()` forces `verification_status = 'pending'` on insert and raises `42501` if a non-admin attempts to alter `verification_status`, `verified_by`, `verified_at`, or `rejection_reason`.
4. **PII Protection (`008_rls_policies.sql`, `012_views_and_statistics.sql`):**
   - `profiles` RLS restricts reading `email` and `phone_number` strictly to the owner (`id = auth.uid()`) or an `admin`.
   - `approved_alumni_directory` and `search_alumni()` expose only public directory attributes (`full_name`, `city`, `country`, `bio`, `department`, `company`, `skills`, `linkedin_url`, `portfolio_url`).
5. **Audit Log Immutability (`007_announcements_and_logs.sql`, `010_functions_and_triggers.sql`):**
   - `trg_audit_logs_immutable` rejects every `UPDATE` and `DELETE` on `audit_logs`.
   - `write_audit_log()` strips sensitive keys (`password`, `encrypted_password`, `token`, `access_token`, `refresh_token`, `secret`).
6. **Storage Security (`011_storage_policies.sql`):**
   - Both `avatars` and `resumes` are private (`public = false`), enforce size/MIME limits, block `..` path traversal, and scope writes to `(storage.foldername(name))[1] = auth.uid()::text`.
7. **Secrets Management:**
   - `SUPABASE_SERVICE_ROLE_KEY` is strictly confined to server-side Edge Functions and admin integration test setup; never included in client code or committed to Git.
