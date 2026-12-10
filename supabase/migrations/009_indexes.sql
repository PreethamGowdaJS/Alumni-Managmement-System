-- ============================================================================
-- Migration 009: Performance Indexes, Trigram Search & Full-Text Indexes
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- Profiles indexes
CREATE INDEX IF NOT EXISTS idx_profiles_full_name_trgm
    ON public.profiles USING GIN (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_city_lower
    ON public.profiles (lower(city));
CREATE INDEX IF NOT EXISTS idx_profiles_country_lower
    ON public.profiles (lower(country));

-- User roles indexes
CREATE INDEX IF NOT EXISTS idx_user_roles_role
    ON public.user_roles (role);
CREATE INDEX IF NOT EXISTS idx_user_roles_assigned_by
    ON public.user_roles (assigned_by);

-- Alumni profiles indexes (directory filtering, verification queue, search)
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_user_id
    ON public.alumni_profiles (user_id);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_department_id
    ON public.alumni_profiles (department_id);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_graduation_year
    ON public.alumni_profiles (graduation_year DESC);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_verification_status
    ON public.alumni_profiles (verification_status);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_verified_by
    ON public.alumni_profiles (verified_by);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_approved_directory
    ON public.alumni_profiles (department_id, graduation_year DESC)
    WHERE verification_status = 'approved' AND profile_visibility <> 'private';
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_company_trgm
    ON public.alumni_profiles USING GIN (current_company gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_job_title_trgm
    ON public.alumni_profiles USING GIN (job_title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_alumni_profiles_skills_gin
    ON public.alumni_profiles USING GIN (skills);

-- Events & Registrations indexes
CREATE INDEX IF NOT EXISTS idx_events_status_start_date
    ON public.events (status, start_date);
CREATE INDEX IF NOT EXISTS idx_events_start_date
    ON public.events (start_date);
CREATE INDEX IF NOT EXISTS idx_events_organizer_id
    ON public.events (organizer_id);
CREATE INDEX IF NOT EXISTS idx_events_type_mode
    ON public.events (event_type, event_mode);

CREATE INDEX IF NOT EXISTS idx_event_registrations_event_id
    ON public.event_registrations (event_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_user_id
    ON public.event_registrations (user_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_active
    ON public.event_registrations (event_id)
    WHERE registration_status IN ('registered', 'attended');

-- Job Posts & Applications indexes
CREATE INDEX IF NOT EXISTS idx_job_posts_status_deadline
    ON public.job_posts (status, application_deadline);
CREATE INDEX IF NOT EXISTS idx_job_posts_posted_by
    ON public.job_posts (posted_by);
CREATE INDEX IF NOT EXISTS idx_job_posts_employment_type
    ON public.job_posts (employment_type);
CREATE INDEX IF NOT EXISTS idx_job_posts_company_trgm
    ON public.job_posts USING GIN (company_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_job_posts_title_trgm
    ON public.job_posts USING GIN (job_title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_job_posts_location_trgm
    ON public.job_posts USING GIN (location gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_job_posts_skills_gin
    ON public.job_posts USING GIN (skills_required);
CREATE INDEX IF NOT EXISTS idx_job_posts_fts
    ON public.job_posts USING GIN (
        to_tsvector('english', coalesce(job_title, '') || ' ' || coalesce(company_name, '') || ' ' || coalesce(job_description, ''))
    );

CREATE INDEX IF NOT EXISTS idx_job_applications_job_id
    ON public.job_applications (job_id);
CREATE INDEX IF NOT EXISTS idx_job_applications_applicant_id
    ON public.job_applications (applicant_id);
CREATE INDEX IF NOT EXISTS idx_job_applications_status
    ON public.job_applications (application_status);

-- Mentorship requests indexes
CREATE INDEX IF NOT EXISTS idx_mentorship_student_id
    ON public.mentorship_requests (student_id, request_status);
CREATE INDEX IF NOT EXISTS idx_mentorship_alumni_id
    ON public.mentorship_requests (alumni_id, request_status);
CREATE INDEX IF NOT EXISTS idx_mentorship_status_created
    ON public.mentorship_requests (request_status, created_at DESC);

-- Announcements indexes
CREATE INDEX IF NOT EXISTS idx_announcements_status_published
    ON public.announcements (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_expires_at
    ON public.announcements (expires_at);
CREATE INDEX IF NOT EXISTS idx_announcements_published_by
    ON public.announcements (published_by);

-- Audit logs indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_performed_by
    ON public.audit_logs (performed_by);
CREATE INDEX IF NOT EXISTS idx_audit_logs_table_record
    ON public.audit_logs (table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON public.audit_logs (created_at DESC);
