-- ============================================================================
-- Migration 012: Privacy-Safe Directory Views & Admin Statistics Functions
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. View: approved_alumni_directory
-- Exposes ONLY non-PII public/directory columns for verified non-private alumni.
-- Private contact details (email, phone_number) and registration_number are omitted.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.approved_alumni_directory AS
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
    ap.profile_visibility,
    ap.verified_at,
    ap.created_at
FROM public.alumni_profiles ap
INNER JOIN public.profiles p ON p.id = ap.user_id
INNER JOIN public.departments d ON d.id = ap.department_id
WHERE ap.verification_status = 'approved'::public.verification_status
  AND ap.profile_visibility <> 'private'::public.profile_visibility
  AND auth.uid() IS NOT NULL;

REVOKE ALL ON public.approved_alumni_directory FROM PUBLIC, anon;
GRANT SELECT ON public.approved_alumni_directory TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. View: published_events_summary
-- Shows published and completed events with real-time seat counts.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.published_events_summary AS
SELECT
    e.id,
    e.title,
    e.description,
    e.event_type,
    e.location,
    e.event_mode,
    e.meeting_url,
    e.start_date,
    e.end_date,
    e.registration_deadline,
    e.capacity,
    e.status,
    e.organizer_id,
    p.full_name AS organizer_name,
    COALESCE(COUNT(er.id) FILTER (WHERE er.registration_status IN ('registered', 'attended')), 0)::INTEGER AS registered_count,
    COALESCE(COUNT(er.id) FILTER (WHERE er.registration_status = 'attended'), 0)::INTEGER AS attended_count,
    CASE
        WHEN e.capacity IS NULL THEN NULL
        ELSE GREATEST(
            e.capacity - COALESCE(COUNT(er.id) FILTER (WHERE er.registration_status IN ('registered', 'attended')), 0)::INTEGER,
            0
        )
    END AS remaining_seats,
    e.created_at,
    e.updated_at
FROM public.events e
INNER JOIN public.profiles p ON p.id = e.organizer_id
LEFT JOIN public.event_registrations er ON er.event_id = e.id
WHERE e.status IN ('published'::public.event_status, 'completed'::public.event_status)
  AND auth.uid() IS NOT NULL
GROUP BY e.id, p.full_name;

REVOKE ALL ON public.published_events_summary FROM PUBLIC, anon;
GRANT SELECT ON public.published_events_summary TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. View: active_job_listings
-- Shows only approved job opportunities whose application deadline has not passed.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.active_job_listings AS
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
    jp.created_at,
    jp.updated_at
FROM public.job_posts jp
INNER JOIN public.profiles p ON p.id = jp.posted_by
WHERE jp.status = 'approved'::public.job_status
  AND jp.application_deadline >= timezone('utc', now())
  AND auth.uid() IS NOT NULL;

REVOKE ALL ON public.active_job_listings FROM PUBLIC, anon;
GRANT SELECT ON public.active_job_listings TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Admin Dashboard Statistics & Event Reporting RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result JSONB;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: administrator privileges required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT jsonb_build_object(
        'generated_at', timezone('utc', now()),
        'users', jsonb_build_object(
            'total', (SELECT COUNT(*) FROM public.profiles),
            'students', (SELECT COUNT(*) FROM public.user_roles WHERE role = 'student'),
            'alumni_role', (SELECT COUNT(*) FROM public.user_roles WHERE role = 'alumni'),
            'admins', (SELECT COUNT(*) FROM public.user_roles WHERE role = 'admin')
        ),
        'alumni_verifications', jsonb_build_object(
            'total_submissions', (SELECT COUNT(*) FROM public.alumni_profiles),
            'pending', (SELECT COUNT(*) FROM public.alumni_profiles WHERE verification_status = 'pending'),
            'approved', (SELECT COUNT(*) FROM public.alumni_profiles WHERE verification_status = 'approved'),
            'rejected', (SELECT COUNT(*) FROM public.alumni_profiles WHERE verification_status = 'rejected')
        ),
        'departments_total', (SELECT COUNT(*) FROM public.departments),
        'events', jsonb_build_object(
            'total', (SELECT COUNT(*) FROM public.events),
            'published', (SELECT COUNT(*) FROM public.events WHERE status = 'published'),
            'draft', (SELECT COUNT(*) FROM public.events WHERE status = 'draft'),
            'cancelled', (SELECT COUNT(*) FROM public.events WHERE status = 'cancelled'),
            'completed', (SELECT COUNT(*) FROM public.events WHERE status = 'completed'),
            'total_active_registrations', (
                SELECT COUNT(*) FROM public.event_registrations
                WHERE registration_status IN ('registered', 'attended')
            ),
            'total_attended', (
                SELECT COUNT(*) FROM public.event_registrations
                WHERE registration_status = 'attended'
            )
        ),
        'jobs', jsonb_build_object(
            'total', (SELECT COUNT(*) FROM public.job_posts),
            'pending', (SELECT COUNT(*) FROM public.job_posts WHERE status = 'pending'),
            'approved_total', (SELECT COUNT(*) FROM public.job_posts WHERE status = 'approved'),
            'active_approved', (
                SELECT COUNT(*) FROM public.job_posts
                WHERE status = 'approved' AND application_deadline >= timezone('utc', now())
            ),
            'rejected', (SELECT COUNT(*) FROM public.job_posts WHERE status = 'rejected'),
            'closed', (SELECT COUNT(*) FROM public.job_posts WHERE status = 'closed'),
            'total_applications', (SELECT COUNT(*) FROM public.job_applications)
        ),
        'mentorship', jsonb_build_object(
            'total', (SELECT COUNT(*) FROM public.mentorship_requests),
            'pending', (SELECT COUNT(*) FROM public.mentorship_requests WHERE request_status = 'pending'),
            'accepted', (SELECT COUNT(*) FROM public.mentorship_requests WHERE request_status = 'accepted'),
            'rejected', (SELECT COUNT(*) FROM public.mentorship_requests WHERE request_status = 'rejected'),
            'completed', (SELECT COUNT(*) FROM public.mentorship_requests WHERE request_status = 'completed'),
            'cancelled', (SELECT COUNT(*) FROM public.mentorship_requests WHERE request_status = 'cancelled')
        ),
        'announcements', jsonb_build_object(
            'total', (SELECT COUNT(*) FROM public.announcements),
            'published', (SELECT COUNT(*) FROM public.announcements WHERE status = 'published'),
            'active', (
                SELECT COUNT(*) FROM public.announcements
                WHERE status = 'published'
                  AND (published_at IS NULL OR published_at <= timezone('utc', now()))
                  AND (expires_at IS NULL OR expires_at > timezone('utc', now()))
            )
        )
    ) INTO v_result;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_event_participants(p_event_id UUID)
RETURNS TABLE (
    registration_id UUID,
    user_id UUID,
    full_name TEXT,
    email TEXT,
    phone_number TEXT,
    role public.app_role,
    registration_status public.registration_status,
    registered_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: only administrators can view full participant lists.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        er.id AS registration_id,
        p.id AS user_id,
        p.full_name,
        p.email,
        p.phone_number,
        ur.role,
        er.registration_status,
        er.registered_at,
        er.updated_at
    FROM public.event_registrations er
    INNER JOIN public.profiles p ON p.id = er.user_id
    LEFT JOIN public.user_roles ur ON ur.user_id = p.id
    WHERE er.event_id = p_event_id
    ORDER BY er.registered_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_event_statistics(p_event_id UUID DEFAULT NULL)
RETURNS TABLE (
    event_id UUID,
    title TEXT,
    status public.event_status,
    capacity INTEGER,
    registered_count INTEGER,
    attended_count INTEGER,
    cancelled_count INTEGER,
    no_show_count INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: only administrators can view event statistics.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        e.id AS event_id,
        e.title,
        e.status,
        e.capacity,
        COUNT(er.id) FILTER (WHERE er.registration_status = 'registered')::INTEGER AS registered_count,
        COUNT(er.id) FILTER (WHERE er.registration_status = 'attended')::INTEGER AS attended_count,
        COUNT(er.id) FILTER (WHERE er.registration_status = 'cancelled')::INTEGER AS cancelled_count,
        COUNT(er.id) FILTER (WHERE er.registration_status = 'no_show')::INTEGER AS no_show_count
    FROM public.events e
    LEFT JOIN public.event_registrations er ON er.event_id = e.id
    WHERE p_event_id IS NULL OR e.id = p_event_id
    GROUP BY e.id
    ORDER BY e.start_date DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats() TO authenticated;

REVOKE ALL ON FUNCTION public.get_event_participants(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_event_participants(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_event_statistics(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_event_statistics(UUID) TO authenticated;
