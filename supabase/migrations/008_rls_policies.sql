-- ============================================================================
-- Migration 008: Row Level Security (RLS) Policies & Least-Privilege Grants
-- Project: REVA ALUMNI CONNECT
-- Security Model: Default-Deny, No RLS Recursion, No Unauthenticated Leaks
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Enable Row Level Security on ALL public tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentorship_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 2. Baseline Least-Privilege Grants (Revoke anon access; explicit grants)
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
REVOKE ALL ON TABLE public.user_roles FROM anon, authenticated;
REVOKE ALL ON TABLE public.departments FROM anon, authenticated;
REVOKE ALL ON TABLE public.alumni_profiles FROM anon, authenticated;
REVOKE ALL ON TABLE public.events FROM anon, authenticated;
REVOKE ALL ON TABLE public.event_registrations FROM anon, authenticated;
REVOKE ALL ON TABLE public.job_posts FROM anon, authenticated;
REVOKE ALL ON TABLE public.job_applications FROM anon, authenticated;
REVOKE ALL ON TABLE public.mentorship_requests FROM anon, authenticated;
REVOKE ALL ON TABLE public.announcements FROM anon, authenticated;
REVOKE ALL ON TABLE public.audit_logs FROM anon, authenticated;

GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.departments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.alumni_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_registrations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_posts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_applications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mentorship_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.announcements TO authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. RLS Policies: profiles
-- Users can read and update only their own profile; admins can manage all.
-- Private fields (email, phone_number) are never exposed to other users.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (id = auth.uid() OR public.is_admin())
    WITH CHECK (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_delete_admin_only ON public.profiles;
CREATE POLICY profiles_delete_admin_only
    ON public.profiles
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. RLS Policies: user_roles
-- Users can view only their own role; only admins can assign/modify roles.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS user_roles_select_own_or_admin ON public.user_roles;
CREATE POLICY user_roles_select_own_or_admin
    ON public.user_roles
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS user_roles_insert_admin_only ON public.user_roles;
CREATE POLICY user_roles_insert_admin_only
    ON public.user_roles
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS user_roles_update_admin_only ON public.user_roles;
CREATE POLICY user_roles_update_admin_only
    ON public.user_roles
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS user_roles_delete_admin_only ON public.user_roles;
CREATE POLICY user_roles_delete_admin_only
    ON public.user_roles
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. RLS Policies: departments
-- All authenticated users can read departments; only admins can manage them.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS departments_select_authenticated ON public.departments;
CREATE POLICY departments_select_authenticated
    ON public.departments
    FOR SELECT
    TO authenticated
    USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS departments_insert_admin_only ON public.departments;
CREATE POLICY departments_insert_admin_only
    ON public.departments
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS departments_update_admin_only ON public.departments;
CREATE POLICY departments_update_admin_only
    ON public.departments
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS departments_delete_admin_only ON public.departments;
CREATE POLICY departments_delete_admin_only
    ON public.departments
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. RLS Policies: alumni_profiles
-- Approved non-private alumni visible to authenticated users.
-- Owners can submit (pending) and edit own profile (except verification fields).
-- Only admins can verify, reject, or delete alumni profiles.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS alumni_profiles_select_policy ON public.alumni_profiles;
CREATE POLICY alumni_profiles_select_policy
    ON public.alumni_profiles
    FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR public.is_admin()
        OR (
            verification_status = 'approved'::public.verification_status
            AND profile_visibility <> 'private'::public.profile_visibility
        )
    );

DROP POLICY IF EXISTS alumni_profiles_insert_own_or_admin ON public.alumni_profiles;
CREATE POLICY alumni_profiles_insert_own_or_admin
    ON public.alumni_profiles
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            user_id = auth.uid()
            AND verification_status = 'pending'::public.verification_status
            AND verified_by IS NULL
            AND verified_at IS NULL
        )
    );

DROP POLICY IF EXISTS alumni_profiles_update_own_or_admin ON public.alumni_profiles;
CREATE POLICY alumni_profiles_update_own_or_admin
    ON public.alumni_profiles
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin())
    WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS alumni_profiles_delete_admin_only ON public.alumni_profiles;
CREATE POLICY alumni_profiles_delete_admin_only
    ON public.alumni_profiles
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 7. RLS Policies: events
-- Authenticated users see published/completed events (or events they registered for).
-- Only admins can create, update, or delete events.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS events_select_policy ON public.events;
CREATE POLICY events_select_policy
    ON public.events
    FOR SELECT
    TO authenticated
    USING (
        public.is_admin()
        OR status IN ('published'::public.event_status, 'completed'::public.event_status)
        OR EXISTS (
            SELECT 1
            FROM public.event_registrations er
            WHERE er.event_id = events.id
              AND er.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS events_insert_admin_only ON public.events;
CREATE POLICY events_insert_admin_only
    ON public.events
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS events_update_admin_only ON public.events;
CREATE POLICY events_update_admin_only
    ON public.events
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS events_delete_admin_only ON public.events;
CREATE POLICY events_delete_admin_only
    ON public.events
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. RLS Policies: event_registrations
-- Users can see and manage their own registrations; admins can manage all.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS event_registrations_select_own_or_admin ON public.event_registrations;
CREATE POLICY event_registrations_select_own_or_admin
    ON public.event_registrations
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS event_registrations_insert_own_or_admin ON public.event_registrations;
CREATE POLICY event_registrations_insert_own_or_admin
    ON public.event_registrations
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            user_id = auth.uid()
            AND registration_status = 'registered'::public.registration_status
        )
    );

DROP POLICY IF EXISTS event_registrations_update_own_or_admin ON public.event_registrations;
CREATE POLICY event_registrations_update_own_or_admin
    ON public.event_registrations
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin())
    WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS event_registrations_delete_admin_only ON public.event_registrations;
CREATE POLICY event_registrations_delete_admin_only
    ON public.event_registrations
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 9. RLS Policies: job_posts
-- Approved non-expired jobs visible to authenticated users.
-- Posters see their own submissions; only verified alumni or admins can create.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS job_posts_select_policy ON public.job_posts;
CREATE POLICY job_posts_select_policy
    ON public.job_posts
    FOR SELECT
    TO authenticated
    USING (
        public.is_admin()
        OR posted_by = auth.uid()
        OR (
            status = 'approved'::public.job_status
            AND application_deadline >= timezone('utc', now())
        )
    );

DROP POLICY IF EXISTS job_posts_insert_verified_alumni_or_admin ON public.job_posts;
CREATE POLICY job_posts_insert_verified_alumni_or_admin
    ON public.job_posts
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            public.is_verified_alumni()
            AND posted_by = auth.uid()
            AND status = 'pending'::public.job_status
            AND reviewed_by IS NULL
            AND reviewed_at IS NULL
        )
    );

DROP POLICY IF EXISTS job_posts_update_poster_or_admin ON public.job_posts;
CREATE POLICY job_posts_update_poster_or_admin
    ON public.job_posts
    FOR UPDATE
    TO authenticated
    USING (posted_by = auth.uid() OR public.is_admin())
    WITH CHECK (posted_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS job_posts_delete_admin_only ON public.job_posts;
CREATE POLICY job_posts_delete_admin_only
    ON public.job_posts
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 10. RLS Policies: job_applications
-- Applicants view/manage own applications; job posters & admins can review.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS job_applications_select_policy ON public.job_applications;
CREATE POLICY job_applications_select_policy
    ON public.job_applications
    FOR SELECT
    TO authenticated
    USING (
        applicant_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.job_posts jp
            WHERE jp.id = job_applications.job_id
              AND jp.posted_by = auth.uid()
        )
    );

DROP POLICY IF EXISTS job_applications_insert_own_or_admin ON public.job_applications;
CREATE POLICY job_applications_insert_own_or_admin
    ON public.job_applications
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            applicant_id = auth.uid()
            AND application_status = 'submitted'::public.application_status
        )
    );

DROP POLICY IF EXISTS job_applications_update_policy ON public.job_applications;
CREATE POLICY job_applications_update_policy
    ON public.job_applications
    FOR UPDATE
    TO authenticated
    USING (
        applicant_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.job_posts jp
            WHERE jp.id = job_applications.job_id
              AND jp.posted_by = auth.uid()
        )
    )
    WITH CHECK (
        applicant_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.job_posts jp
            WHERE jp.id = job_applications.job_id
              AND jp.posted_by = auth.uid()
        )
    );

DROP POLICY IF EXISTS job_applications_delete_admin_only ON public.job_applications;
CREATE POLICY job_applications_delete_admin_only
    ON public.job_applications
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 11. RLS Policies: mentorship_requests
-- Visible and modifiable strictly by participants (student/alumni) and admins.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS mentorship_requests_select_participants_or_admin ON public.mentorship_requests;
CREATE POLICY mentorship_requests_select_participants_or_admin
    ON public.mentorship_requests
    FOR SELECT
    TO authenticated
    USING (
        student_id = auth.uid()
        OR alumni_id = auth.uid()
        OR public.is_admin()
    );

DROP POLICY IF EXISTS mentorship_requests_insert_student ON public.mentorship_requests;
CREATE POLICY mentorship_requests_insert_student
    ON public.mentorship_requests
    FOR INSERT
    TO authenticated
    WITH CHECK (
        student_id = auth.uid()
        AND student_id <> alumni_id
        AND request_status = 'pending'::public.mentorship_status
    );

DROP POLICY IF EXISTS mentorship_requests_update_participants_or_admin ON public.mentorship_requests;
CREATE POLICY mentorship_requests_update_participants_or_admin
    ON public.mentorship_requests
    FOR UPDATE
    TO authenticated
    USING (
        student_id = auth.uid()
        OR alumni_id = auth.uid()
        OR public.is_admin()
    )
    WITH CHECK (
        student_id = auth.uid()
        OR alumni_id = auth.uid()
        OR public.is_admin()
    );

DROP POLICY IF EXISTS mentorship_requests_delete_admin_only ON public.mentorship_requests;
CREATE POLICY mentorship_requests_delete_admin_only
    ON public.mentorship_requests
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 12. RLS Policies: announcements
-- Normal users see only active published announcements; only admins manage.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS announcements_select_policy ON public.announcements;
CREATE POLICY announcements_select_policy
    ON public.announcements
    FOR SELECT
    TO authenticated
    USING (
        public.is_admin()
        OR (
            status = 'published'::public.announcement_status
            AND (published_at IS NULL OR published_at <= timezone('utc', now()))
            AND (expires_at IS NULL OR expires_at > timezone('utc', now()))
        )
    );

DROP POLICY IF EXISTS announcements_insert_admin_only ON public.announcements;
CREATE POLICY announcements_insert_admin_only
    ON public.announcements
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS announcements_update_admin_only ON public.announcements;
CREATE POLICY announcements_update_admin_only
    ON public.announcements
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS announcements_delete_admin_only ON public.announcements;
CREATE POLICY announcements_delete_admin_only
    ON public.announcements
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 13. RLS Policies: audit_logs
-- Read-only for admins. No direct INSERT/UPDATE/DELETE policies for any client.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_select_admin_only ON public.audit_logs;
CREATE POLICY audit_logs_select_admin_only
    ON public.audit_logs
    FOR SELECT
    TO authenticated
    USING (public.is_admin());
