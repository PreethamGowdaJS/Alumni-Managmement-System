-- ============================================================================
-- Migration 005: Job Postings and Job Applications
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLE 7: job_posts
-- Career opportunities submitted by verified alumni or administrators.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name TEXT NOT NULL CHECK (char_length(trim(company_name)) BETWEEN 2 AND 120),
    job_title TEXT NOT NULL CHECK (char_length(trim(job_title)) BETWEEN 2 AND 150),
    job_description TEXT NOT NULL CHECK (char_length(trim(job_description)) >= 20 AND char_length(job_description) <= 8000),
    location TEXT NOT NULL CHECK (char_length(trim(location)) BETWEEN 2 AND 120),
    employment_type public.employment_type NOT NULL,
    experience_required TEXT CHECK (experience_required IS NULL OR char_length(experience_required) <= 100),
    salary_range TEXT CHECK (salary_range IS NULL OR char_length(salary_range) <= 100),
    skills_required TEXT[] NOT NULL DEFAULT '{}'::TEXT[] CHECK (cardinality(skills_required) <= 30),
    application_url TEXT CHECK (
        application_url IS NULL OR application_url ~* '^https?://[^\s/$.?#].[^\s]*$'
    ),
    application_deadline TIMESTAMPTZ NOT NULL,
    posted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT CHECK (rejection_reason IS NULL OR char_length(rejection_reason) <= 500),
    status public.job_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.job_posts IS
    'Career opportunities submitted by verified alumni (pending moderation) or admins.';

-- ----------------------------------------------------------------------------
-- TABLE 8: job_applications
-- Applications submitted by authenticated students and alumni.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES public.job_posts(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    application_status public.application_status NOT NULL DEFAULT 'submitted',
    resume_path TEXT CHECK (
        resume_path IS NULL OR (
            char_length(resume_path) BETWEEN 3 AND 500
            AND resume_path NOT LIKE '%..%'
            AND resume_path !~ '^/'
        )
    ),
    cover_letter TEXT CHECK (cover_letter IS NULL OR char_length(cover_letter) <= 4000),
    applied_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_job_applications_job_applicant UNIQUE (job_id, applicant_id)
);

COMMENT ON TABLE public.job_applications IS
    'Tracks student/alumni applications to approved active job postings.';

-- Updated_at triggers
DROP TRIGGER IF EXISTS trg_job_posts_updated_at ON public.job_posts;
CREATE TRIGGER trg_job_posts_updated_at
    BEFORE UPDATE ON public.job_posts
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_job_applications_updated_at ON public.job_applications;
CREATE TRIGGER trg_job_applications_updated_at
    BEFORE UPDATE ON public.job_applications
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- Validate job_posts creation & moderation security
CREATE OR REPLACE FUNCTION public.validate_job_post_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.company_name := trim(NEW.company_name);
    NEW.job_title := trim(NEW.job_title);
    NEW.location := trim(NEW.location);

    IF TG_OP = 'INSERT' THEN
        IF NEW.application_deadline <= timezone('utc', now()) THEN
            RAISE EXCEPTION 'Application deadline must be in the future.'
                USING ERRCODE = '22023';
        END IF;

        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            IF NOT public.is_verified_alumni() THEN
                RAISE EXCEPTION 'Only verified alumni or administrators can submit job postings.'
                    USING ERRCODE = '42501';
            END IF;
            NEW.posted_by := auth.uid();
            NEW.status := 'pending'::public.job_status;
            NEW.reviewed_by := NULL;
            NEW.reviewed_at := NULL;
            NEW.rejection_reason := NULL;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.posted_by IS DISTINCT FROM OLD.posted_by THEN
            RAISE EXCEPTION 'Job poster cannot be changed.'
                USING ERRCODE = '42501';
        END IF;

        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            -- Posters can close their own approved/pending post, or edit non-moderation fields while pending
            IF NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
               OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
               OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
                RAISE EXCEPTION 'Only administrators can set moderation metadata.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.status IS DISTINCT FROM OLD.status THEN
                IF NOT (OLD.posted_by = auth.uid() AND NEW.status = 'closed'::public.job_status) THEN
                    RAISE EXCEPTION 'Only administrators can approve or reject job postings.'
                        USING ERRCODE = '42501';
                END IF;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_job_posts_validate ON public.job_posts;
CREATE TRIGGER trg_job_posts_validate
    BEFORE INSERT OR UPDATE ON public.job_posts
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_job_post_write();

-- Validate job application submission
CREATE OR REPLACE FUNCTION public.validate_job_application_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_job public.job_posts%ROWTYPE;
BEGIN
    SELECT * INTO v_job
    FROM public.job_posts
    WHERE id = NEW.job_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Job posting not found.' USING ERRCODE = '23503';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF v_job.status <> 'approved'::public.job_status THEN
            RAISE EXCEPTION 'Applications are only accepted for approved job postings.'
                USING ERRCODE = '22023';
        END IF;

        IF v_job.application_deadline < timezone('utc', now()) THEN
            RAISE EXCEPTION 'The application deadline for this job posting has expired.'
                USING ERRCODE = '22023';
        END IF;

        IF NEW.applicant_id = v_job.posted_by THEN
            RAISE EXCEPTION 'You cannot apply to your own job posting.'
                USING ERRCODE = '22023';
        END IF;

        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            IF NEW.applicant_id <> auth.uid() THEN
                RAISE EXCEPTION 'Cannot submit application on behalf of another user.'
                    USING ERRCODE = '42501';
            END IF;
            NEW.application_status := 'submitted'::public.application_status;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.job_id IS DISTINCT FROM OLD.job_id OR NEW.applicant_id IS DISTINCT FROM OLD.applicant_id THEN
            RAISE EXCEPTION 'Application job or applicant cannot be changed.'
                USING ERRCODE = '42501';
        END IF;

        IF auth.uid() IS NOT NULL AND NOT public.is_admin() AND v_job.posted_by <> auth.uid() THEN
            -- Applicant can only withdraw their own application
            IF NEW.application_status IS DISTINCT FROM OLD.application_status
               AND NEW.application_status <> 'withdrawn'::public.application_status THEN
                RAISE EXCEPTION 'Only administrators or the job poster can update application review status.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_job_applications_validate ON public.job_applications;
CREATE TRIGGER trg_job_applications_validate
    BEFORE INSERT OR UPDATE ON public.job_applications
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_job_application_write();
