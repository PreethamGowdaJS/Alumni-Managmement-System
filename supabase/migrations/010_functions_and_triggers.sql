-- ============================================================================
-- Migration 010: Business Logic RPC Functions & Audit Logging Triggers
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Centralized Audit Log Writer & Triggers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.write_audit_log(
    p_action TEXT,
    p_table_name TEXT,
    p_record_id UUID,
    p_old_data JSONB DEFAULT NULL,
    p_new_data JSONB DEFAULT NULL,
    p_performed_by UUID DEFAULT auth.uid()
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sanitized_old JSONB;
    v_sanitized_new JSONB;
BEGIN
    -- Strip any potentially sensitive credential keys defensively
    v_sanitized_old := CASE WHEN p_old_data IS NOT NULL
        THEN p_old_data - ARRAY['password', 'encrypted_password', 'token', 'access_token', 'refresh_token', 'secret']
        ELSE NULL END;
    v_sanitized_new := CASE WHEN p_new_data IS NOT NULL
        THEN p_new_data - ARRAY['password', 'encrypted_password', 'token', 'access_token', 'refresh_token', 'secret']
        ELSE NULL END;

    INSERT INTO public.audit_logs (
        performed_by,
        action,
        table_name,
        record_id,
        old_data,
        new_data
    ) VALUES (
        p_performed_by,
        p_action,
        p_table_name,
        p_record_id,
        v_sanitized_old,
        v_sanitized_new
    );
END;
$$;

REVOKE ALL ON FUNCTION public.write_audit_log(TEXT, TEXT, UUID, JSONB, JSONB, UUID) FROM PUBLIC;

-- Audit Trigger: Role Assignments
CREATE OR REPLACE FUNCTION public.audit_user_roles_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM public.write_audit_log(
            'ROLE_ASSIGNED',
            'user_roles',
            NEW.id,
            NULL,
            jsonb_build_object('user_id', NEW.user_id, 'role', NEW.role, 'assigned_by', NEW.assigned_by),
            COALESCE(auth.uid(), NEW.assigned_by)
        );
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
        PERFORM public.write_audit_log(
            'ROLE_UPDATED',
            'user_roles',
            NEW.id,
            jsonb_build_object('user_id', OLD.user_id, 'role', OLD.role),
            jsonb_build_object('user_id', NEW.user_id, 'role', NEW.role, 'assigned_by', NEW.assigned_by),
            COALESCE(auth.uid(), NEW.assigned_by)
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM public.write_audit_log(
            'ROLE_REMOVED',
            'user_roles',
            OLD.id,
            jsonb_build_object('user_id', OLD.user_id, 'role', OLD.role),
            NULL,
            auth.uid()
        );
        RETURN OLD;
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_user_roles ON public.user_roles;
CREATE TRIGGER trg_audit_user_roles
    AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
    FOR EACH ROW
    EXECUTE FUNCTION public.audit_user_roles_changes();

-- Audit Trigger: Alumni Verification Changes
CREATE OR REPLACE FUNCTION public.audit_alumni_verification_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
        PERFORM public.write_audit_log(
            CASE NEW.verification_status
                WHEN 'approved' THEN 'ALUMNI_APPROVED'
                WHEN 'rejected' THEN 'ALUMNI_REJECTED'
                ELSE 'ALUMNI_VERIFICATION_UPDATED'
            END,
            'alumni_profiles',
            NEW.id,
            jsonb_build_object(
                'user_id', OLD.user_id,
                'verification_status', OLD.verification_status,
                'verified_by', OLD.verified_by
            ),
            jsonb_build_object(
                'user_id', NEW.user_id,
                'verification_status', NEW.verification_status,
                'verified_by', NEW.verified_by,
                'verified_at', NEW.verified_at,
                'rejection_reason', NEW.rejection_reason
            ),
            COALESCE(auth.uid(), NEW.verified_by)
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_alumni_verification ON public.alumni_profiles;
CREATE TRIGGER trg_audit_alumni_verification
    AFTER UPDATE ON public.alumni_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.audit_alumni_verification_changes();

-- Audit Trigger: Job Moderation Changes
CREATE OR REPLACE FUNCTION public.audit_job_moderation_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        PERFORM public.write_audit_log(
            'JOB_STATUS_' || upper(NEW.status::TEXT),
            'job_posts',
            NEW.id,
            jsonb_build_object('status', OLD.status, 'company_name', OLD.company_name, 'job_title', OLD.job_title),
            jsonb_build_object(
                'status', NEW.status,
                'reviewed_by', NEW.reviewed_by,
                'reviewed_at', NEW.reviewed_at,
                'rejection_reason', NEW.rejection_reason
            ),
            COALESCE(auth.uid(), NEW.reviewed_by)
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_job_moderation ON public.job_posts;
CREATE TRIGGER trg_audit_job_moderation
    AFTER UPDATE ON public.job_posts
    FOR EACH ROW
    EXECUTE FUNCTION public.audit_job_moderation_changes();

-- Audit Trigger: Administrative Events, Departments, Announcements
CREATE OR REPLACE FUNCTION public.audit_admin_entity_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_record_id UUID;
BEGIN
    v_record_id := COALESCE(NEW.id, OLD.id);
    PERFORM public.write_audit_log(
        upper(TG_TABLE_NAME) || '_' || TG_OP,
        TG_TABLE_NAME,
        v_record_id,
        CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
        CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END,
        auth.uid()
    );
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_departments ON public.departments;
CREATE TRIGGER trg_audit_departments
    AFTER INSERT OR UPDATE OR DELETE ON public.departments
    FOR EACH ROW
    EXECUTE FUNCTION public.audit_admin_entity_changes();

DROP TRIGGER IF EXISTS trg_audit_events ON public.events;
CREATE TRIGGER trg_audit_events
    AFTER INSERT OR UPDATE OR DELETE ON public.events
    FOR EACH ROW
    EXECUTE FUNCTION public.audit_admin_entity_changes();

DROP TRIGGER IF EXISTS trg_audit_announcements ON public.announcements;
CREATE TRIGGER trg_audit_announcements
    AFTER INSERT OR UPDATE OR DELETE ON public.announcements
    FOR EACH ROW
    EXECUTE FUNCTION public.audit_admin_entity_changes();

-- ----------------------------------------------------------------------------
-- 2. Admin Transactional Functions (Verification, Role Mgmt, Job Moderation)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_alumni_application(
    p_alumni_profile_id UUID,
    p_decision public.verification_status,
    p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.alumni_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_profile public.alumni_profiles%ROWTYPE;
    v_current_role public.app_role;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: only administrators can verify alumni applications.'
            USING ERRCODE = '42501';
    END IF;

    IF p_decision NOT IN ('approved'::public.verification_status, 'rejected'::public.verification_status) THEN
        RAISE EXCEPTION 'Decision must be approved or rejected.'
            USING ERRCODE = '22023';
    END IF;

    IF p_decision = 'rejected'::public.verification_status
       AND (p_rejection_reason IS NULL OR char_length(trim(p_rejection_reason)) < 5) THEN
        RAISE EXCEPTION 'A rejection reason (at least 5 characters) is required when rejecting an alumni application.'
            USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_profile
    FROM public.alumni_profiles
    WHERE id = p_alumni_profile_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Alumni profile not found.' USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.alumni_profiles
    SET verification_status = p_decision,
        verified_by = v_admin_id,
        verified_at = timezone('utc', now()),
        rejection_reason = CASE
            WHEN p_decision = 'rejected' THEN trim(p_rejection_reason)
            ELSE NULL
        END
    WHERE id = p_alumni_profile_id
    RETURNING * INTO v_profile;

    -- Promote student to alumni upon approval (preserve admin role if already admin)
    IF p_decision = 'approved'::public.verification_status THEN
        SELECT role INTO v_current_role
        FROM public.user_roles
        WHERE user_id = v_profile.user_id;

        IF v_current_role IS DISTINCT FROM 'admin'::public.app_role THEN
            INSERT INTO public.user_roles (user_id, role, assigned_by)
            VALUES (v_profile.user_id, 'alumni'::public.app_role, v_admin_id)
            ON CONFLICT (user_id) DO UPDATE
                SET role = 'alumni'::public.app_role,
                    assigned_by = v_admin_id;
        END IF;
    END IF;

    RETURN v_profile;
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_user_role(
    p_target_user_id UUID,
    p_new_role public.app_role
)
RETURNS public.user_roles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_existing_role public.app_role;
    v_admin_count INTEGER;
    v_result public.user_roles%ROWTYPE;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: only administrators can assign user roles.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_user_id) THEN
        RAISE EXCEPTION 'Target user profile does not exist.' USING ERRCODE = '23503';
    END IF;

    SELECT role INTO v_existing_role
    FROM public.user_roles
    WHERE user_id = p_target_user_id
    FOR UPDATE;

    -- Safety guard: prevent demoting the last remaining administrator
    IF v_existing_role = 'admin'::public.app_role AND p_new_role <> 'admin'::public.app_role THEN
        SELECT COUNT(*)::INTEGER INTO v_admin_count
        FROM public.user_roles
        WHERE role = 'admin'::public.app_role;

        IF v_admin_count <= 1 THEN
            RAISE EXCEPTION 'Cannot demote the last remaining administrator.'
                USING ERRCODE = '22023';
        END IF;
    END IF;

    INSERT INTO public.user_roles (user_id, role, assigned_by)
    VALUES (p_target_user_id, p_new_role, v_admin_id)
    ON CONFLICT (user_id) DO UPDATE
        SET role = EXCLUDED.role,
            assigned_by = v_admin_id
    RETURNING * INTO v_result;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.moderate_job_post(
    p_job_id UUID,
    p_decision public.job_status,
    p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.job_posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin_id UUID := auth.uid();
    v_job public.job_posts%ROWTYPE;
BEGIN
    IF v_admin_id IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: only administrators can moderate job postings.'
            USING ERRCODE = '42501';
    END IF;

    IF p_decision NOT IN ('approved'::public.job_status, 'rejected'::public.job_status, 'closed'::public.job_status) THEN
        RAISE EXCEPTION 'Moderation decision must be approved, rejected, or closed.'
            USING ERRCODE = '22023';
    END IF;

    IF p_decision = 'rejected'::public.job_status
       AND (p_rejection_reason IS NULL OR char_length(trim(p_rejection_reason)) < 5) THEN
        RAISE EXCEPTION 'A rejection reason (at least 5 characters) is required when rejecting a job posting.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.job_posts
    SET status = p_decision,
        reviewed_by = v_admin_id,
        reviewed_at = timezone('utc', now()),
        rejection_reason = CASE
            WHEN p_decision = 'rejected' THEN trim(p_rejection_reason)
            ELSE NULL
        END
    WHERE id = p_job_id
    RETURNING * INTO v_job;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Job posting not found.' USING ERRCODE = 'P0002';
    END IF;

    RETURN v_job;
END;
$$;

CREATE OR REPLACE FUNCTION public.close_expired_jobs()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_closed_count INTEGER;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: only administrators or scheduled workers can close expired jobs.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.job_posts
    SET status = 'closed'::public.job_status
    WHERE status = 'approved'::public.job_status
      AND application_deadline < timezone('utc', now());

    GET DIAGNOSTICS v_closed_count = ROW_COUNT;
    RETURN v_closed_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Event Registration & Attendance Functions (Concurrency-Safe)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_for_event(p_event_id UUID)
RETURNS public.event_registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_event public.events%ROWTYPE;
    v_existing public.event_registrations%ROWTYPE;
    v_active_count INTEGER;
    v_result public.event_registrations%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to register for events.'
            USING ERRCODE = '42501';
    END IF;

    -- Lock the event row to serialize concurrent registrations cleanly
    SELECT * INTO v_event
    FROM public.events
    WHERE id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Event not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_event.status <> 'published'::public.event_status THEN
        RAISE EXCEPTION 'Cannot register for an event with status "%".', v_event.status
            USING ERRCODE = '22023';
    END IF;

    IF timezone('utc', now()) > v_event.registration_deadline THEN
        RAISE EXCEPTION 'Registration deadline has passed for this event.'
            USING ERRCODE = '22023';
    END IF;

    IF timezone('utc', now()) >= v_event.end_date THEN
        RAISE EXCEPTION 'This event has already ended.'
            USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_existing
    FROM public.event_registrations
    WHERE event_id = p_event_id
      AND user_id = v_user_id
    FOR UPDATE;

    IF FOUND AND v_existing.registration_status IN ('registered', 'attended') THEN
        RAISE EXCEPTION 'You are already registered for this event.'
            USING ERRCODE = '23505';
    END IF;

    IF v_event.capacity IS NOT NULL THEN
        SELECT COUNT(*)::INTEGER INTO v_active_count
        FROM public.event_registrations
        WHERE event_id = p_event_id
          AND registration_status IN ('registered', 'attended');

        IF v_active_count >= v_event.capacity THEN
            RAISE EXCEPTION 'Event capacity (%) has been reached.', v_event.capacity
                USING ERRCODE = '22023';
        END IF;
    END IF;

    IF FOUND THEN
        UPDATE public.event_registrations
        SET registration_status = 'registered'::public.registration_status,
            registered_at = timezone('utc', now())
        WHERE id = v_existing.id
        RETURNING * INTO v_result;
    ELSE
        INSERT INTO public.event_registrations (event_id, user_id, registration_status)
        VALUES (p_event_id, v_user_id, 'registered'::public.registration_status)
        RETURNING * INTO v_result;
    END IF;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_event_registration(p_event_id UUID)
RETURNS public.event_registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_reg public.event_registrations%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_reg
    FROM public.event_registrations
    WHERE event_id = p_event_id
      AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Event registration not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_reg.registration_status = 'attended'::public.registration_status THEN
        RAISE EXCEPTION 'Cannot cancel a registration already marked as attended.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.event_registrations
    SET registration_status = 'cancelled'::public.registration_status
    WHERE id = v_reg.id
    RETURNING * INTO v_reg;

    RETURN v_reg;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_event_attendance(
    p_event_id UUID,
    p_user_id UUID,
    p_status public.registration_status
)
RETURNS public.event_registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reg public.event_registrations%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: only administrators can record event attendance.'
            USING ERRCODE = '42501';
    END IF;

    IF p_status NOT IN ('attended'::public.registration_status, 'no_show'::public.registration_status) THEN
        RAISE EXCEPTION 'Attendance status must be attended or no_show.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.event_registrations
    SET registration_status = p_status
    WHERE event_id = p_event_id
      AND user_id = p_user_id
      AND registration_status <> 'cancelled'::public.registration_status
    RETURNING * INTO v_reg;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active event registration not found for this user.' USING ERRCODE = 'P0002';
    END IF;

    RETURN v_reg;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Job Application & Mentorship Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_job_application(
    p_job_id UUID,
    p_resume_path TEXT DEFAULT NULL,
    p_cover_letter TEXT DEFAULT NULL
)
RETURNS public.job_applications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_result public.job_applications%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to apply for jobs.' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.job_applications (
        job_id,
        applicant_id,
        application_status,
        resume_path,
        cover_letter
    ) VALUES (
        p_job_id,
        v_user_id,
        'submitted'::public.application_status,
        p_resume_path,
        p_cover_letter
    )
    RETURNING * INTO v_result;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_mentorship_request(
    p_alumni_user_id UUID,
    p_subject TEXT,
    p_message TEXT
)
RETURNS public.mentorship_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_result public.mentorship_requests%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to request mentorship.' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.mentorship_requests (
        student_id,
        alumni_id,
        subject,
        message,
        request_status
    ) VALUES (
        v_user_id,
        p_alumni_user_id,
        p_subject,
        p_message,
        'pending'::public.mentorship_status
    )
    RETURNING * INTO v_result;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_to_mentorship_request(
    p_request_id UUID,
    p_decision public.mentorship_status,
    p_response_note TEXT DEFAULT NULL
)
RETURNS public.mentorship_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_req public.mentorship_requests%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_req
    FROM public.mentorship_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Mentorship request not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_caller <> v_req.student_id AND v_caller <> v_req.alumni_id AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: you are not a participant in this mentorship request.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.mentorship_requests
    SET request_status = p_decision,
        response_note = COALESCE(NULLIF(trim(p_response_note), ''), response_note)
    WHERE id = p_request_id
    RETURNING * INTO v_req;

    RETURN v_req;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Search & Directory RPC Functions (Privacy-Safe, Indexed, Paginated)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_alumni(
    p_search TEXT DEFAULT NULL,
    p_department_id UUID DEFAULT NULL,
    p_graduation_year SMALLINT DEFAULT NULL,
    p_company TEXT DEFAULT NULL,
    p_city TEXT DEFAULT NULL,
    p_limit INTEGER DEFAULT 20,
    p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
    alumni_id UUID,
    user_id UUID,
    full_name TEXT,
    avatar_path TEXT,
    city TEXT,
    country TEXT,
    bio TEXT,
    department_id UUID,
    department_name TEXT,
    department_code TEXT,
    degree TEXT,
    graduation_year SMALLINT,
    current_company TEXT,
    job_title TEXT,
    industry TEXT,
    skills TEXT[],
    linkedin_url TEXT,
    portfolio_url TEXT,
    professional_experience TEXT,
    profile_visibility public.profile_visibility
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
    v_offset INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
    v_search TEXT := NULLIF(trim(COALESCE(p_search, '')), '');
    v_company TEXT := NULLIF(trim(COALESCE(p_company, '')), '');
    v_city TEXT := NULLIF(trim(COALESCE(p_city, '')), '');
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required to search the alumni directory.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        ap.id AS alumni_id,
        ap.user_id,
        p.full_name,
        p.avatar_path,
        p.city,
        p.country,
        p.bio,
        d.id AS department_id,
        d.department_name,
        d.department_code,
        ap.degree,
        ap.graduation_year,
        ap.current_company,
        ap.job_title,
        ap.industry,
        ap.skills,
        ap.linkedin_url,
        ap.portfolio_url,
        ap.professional_experience,
        ap.profile_visibility
    FROM public.alumni_profiles ap
    INNER JOIN public.profiles p ON p.id = ap.user_id
    INNER JOIN public.departments d ON d.id = ap.department_id
    WHERE ap.verification_status = 'approved'::public.verification_status
      AND ap.profile_visibility <> 'private'::public.profile_visibility
      AND (p_department_id IS NULL OR ap.department_id = p_department_id)
      AND (p_graduation_year IS NULL OR ap.graduation_year = p_graduation_year)
      AND (v_company IS NULL OR ap.current_company ILIKE '%' || v_company || '%')
      AND (v_city IS NULL OR p.city ILIKE '%' || v_city || '%')
      AND (
          v_search IS NULL
          OR p.full_name ILIKE '%' || v_search || '%'
          OR COALESCE(ap.current_company, '') ILIKE '%' || v_search || '%'
          OR COALESCE(ap.job_title, '') ILIKE '%' || v_search || '%'
          OR d.department_name ILIKE '%' || v_search || '%'
          OR d.department_code ILIKE '%' || v_search || '%'
          OR array_to_string(ap.skills, ' ') ILIKE '%' || v_search || '%'
      )
    ORDER BY ap.graduation_year DESC, p.full_name ASC
    LIMIT v_limit
    OFFSET v_offset;
END;
$$;

CREATE OR REPLACE FUNCTION public.search_jobs(
    p_search TEXT DEFAULT NULL,
    p_company TEXT DEFAULT NULL,
    p_location TEXT DEFAULT NULL,
    p_employment_type public.employment_type DEFAULT NULL,
    p_limit INTEGER DEFAULT 20,
    p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
    id UUID,
    company_name TEXT,
    job_title TEXT,
    job_description TEXT,
    location TEXT,
    employment_type public.employment_type,
    experience_required TEXT,
    salary_range TEXT,
    skills_required TEXT[],
    application_url TEXT,
    application_deadline TIMESTAMPTZ,
    posted_by UUID,
    poster_name TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
    v_offset INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
    v_search TEXT := NULLIF(trim(COALESCE(p_search, '')), '');
    v_company TEXT := NULLIF(trim(COALESCE(p_company, '')), '');
    v_location TEXT := NULLIF(trim(COALESCE(p_location, '')), '');
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required to browse job listings.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        jp.id,
        jp.company_name,
        jp.job_title,
        jp.job_description,
        jp.location,
        jp.employment_type,
        jp.experience_required,
        jp.salary_range,
        jp.skills_required,
        jp.application_url,
        jp.application_deadline,
        jp.posted_by,
        p.full_name AS poster_name,
        jp.created_at
    FROM public.job_posts jp
    INNER JOIN public.profiles p ON p.id = jp.posted_by
    WHERE jp.status = 'approved'::public.job_status
      AND jp.application_deadline >= timezone('utc', now())
      AND (p_employment_type IS NULL OR jp.employment_type = p_employment_type)
      AND (v_company IS NULL OR jp.company_name ILIKE '%' || v_company || '%')
      AND (v_location IS NULL OR jp.location ILIKE '%' || v_location || '%')
      AND (
          v_search IS NULL
          OR jp.job_title ILIKE '%' || v_search || '%'
          OR jp.company_name ILIKE '%' || v_search || '%'
          OR jp.job_description ILIKE '%' || v_search || '%'
          OR array_to_string(jp.skills_required, ' ') ILIKE '%' || v_search || '%'
      )
    ORDER BY jp.created_at DESC
    LIMIT v_limit
    OFFSET v_offset;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Function Permissions
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.verify_alumni_application(UUID, public.verification_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_alumni_application(UUID, public.verification_status, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.assign_user_role(UUID, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_user_role(UUID, public.app_role) TO authenticated;

REVOKE ALL ON FUNCTION public.moderate_job_post(UUID, public.job_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.moderate_job_post(UUID, public.job_status, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.close_expired_jobs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.close_expired_jobs() TO authenticated;

REVOKE ALL ON FUNCTION public.register_for_event(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_for_event(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_event_registration(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_event_registration(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.record_event_attendance(UUID, UUID, public.registration_status) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_event_attendance(UUID, UUID, public.registration_status) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_job_application(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_job_application(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.create_mentorship_request(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_mentorship_request(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.respond_to_mentorship_request(UUID, public.mentorship_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_mentorship_request(UUID, public.mentorship_status, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.search_alumni(TEXT, UUID, SMALLINT, TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_alumni(TEXT, UUID, SMALLINT, TEXT, TEXT, INTEGER, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.search_jobs(TEXT, TEXT, TEXT, public.employment_type, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_jobs(TEXT, TEXT, TEXT, public.employment_type, INTEGER, INTEGER) TO authenticated;
