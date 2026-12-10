-- ============================================================================
-- Migration 006: Mentorship Requests and Workflow Validation
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLE 9: mentorship_requests
-- Connects students (and mentees) with approved alumni mentors.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mentorship_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    alumni_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    subject TEXT NOT NULL CHECK (char_length(trim(subject)) BETWEEN 3 AND 150),
    message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 10 AND 2000),
    request_status public.mentorship_status NOT NULL DEFAULT 'pending',
    response_note TEXT CHECK (response_note IS NULL OR char_length(response_note) <= 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_mentorship_not_self CHECK (student_id <> alumni_id)
);

COMMENT ON TABLE public.mentorship_requests IS
    'Private mentorship requests between students and approved alumni mentors.';

-- Prevent duplicate active mentorship requests between the same pair
CREATE UNIQUE INDEX IF NOT EXISTS uq_mentorship_active_pair
    ON public.mentorship_requests (student_id, alumni_id)
    WHERE request_status IN ('pending', 'accepted');

DROP TRIGGER IF EXISTS trg_mentorship_requests_updated_at ON public.mentorship_requests;
CREATE TRIGGER trg_mentorship_requests_updated_at
    BEFORE UPDATE ON public.mentorship_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- Validate mentorship request eligibility and state transitions
CREATE OR REPLACE FUNCTION public.validate_mentorship_request_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_alumni_approved BOOLEAN;
    v_alumni_visible BOOLEAN;
    v_caller UUID := auth.uid();
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Only approved (and non-private) alumni can receive mentorship requests
        SELECT EXISTS (
            SELECT 1
            FROM public.alumni_profiles ap
            WHERE ap.user_id = NEW.alumni_id
              AND ap.verification_status = 'approved'::public.verification_status
              AND ap.profile_visibility <> 'private'::public.profile_visibility
        ) INTO v_alumni_approved;

        IF NOT v_alumni_approved THEN
            -- Distinguish private vs unapproved cleanly without leaking internal data
            SELECT EXISTS (
                SELECT 1
                FROM public.alumni_profiles ap
                WHERE ap.user_id = NEW.alumni_id
                  AND ap.verification_status = 'approved'::public.verification_status
            ) INTO v_alumni_visible;

            IF v_alumni_visible THEN
                RAISE EXCEPTION 'This alumnus has set their profile to private and is not accepting mentorship requests.'
                    USING ERRCODE = '22023';
            ELSE
                RAISE EXCEPTION 'Mentorship requests can only be sent to verified alumni.'
                    USING ERRCODE = '22023';
            END IF;
        END IF;

        IF v_caller IS NOT NULL AND NOT public.is_admin() THEN
            IF NEW.student_id <> v_caller THEN
                RAISE EXCEPTION 'Cannot create mentorship request on behalf of another student.'
                    USING ERRCODE = '42501';
            END IF;
            NEW.request_status := 'pending'::public.mentorship_status;
            NEW.response_note := NULL;
        END IF;

        NEW.subject := trim(NEW.subject);
        NEW.message := trim(NEW.message);

    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.student_id IS DISTINCT FROM OLD.student_id
           OR NEW.alumni_id IS DISTINCT FROM OLD.alumni_id THEN
            RAISE EXCEPTION 'Mentorship participants cannot be changed.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.request_status IS DISTINCT FROM OLD.request_status THEN
            -- Enforce valid state machine transitions
            IF OLD.request_status IN ('rejected', 'completed', 'cancelled') THEN
                IF v_caller IS NULL OR NOT public.is_admin() THEN
                    RAISE EXCEPTION 'Cannot transition a mentorship request out of terminal state (%).', OLD.request_status
                        USING ERRCODE = '22023';
                END IF;
            ELSIF OLD.request_status = 'pending'
                  AND NEW.request_status NOT IN ('accepted', 'rejected', 'cancelled') THEN
                RAISE EXCEPTION 'Pending mentorship requests can only move to accepted, rejected, or cancelled.'
                    USING ERRCODE = '22023';
            ELSIF OLD.request_status = 'accepted'
                  AND NEW.request_status NOT IN ('completed', 'cancelled') THEN
                RAISE EXCEPTION 'Accepted mentorship requests can only move to completed or cancelled.'
                    USING ERRCODE = '22023';
            END IF;

            -- Enforce participant role permissions for status transitions
            IF v_caller IS NOT NULL AND NOT public.is_admin() THEN
                IF NEW.request_status IN ('accepted', 'rejected') AND v_caller <> OLD.alumni_id THEN
                    RAISE EXCEPTION 'Only the target alumnus can accept or reject a mentorship request.'
                        USING ERRCODE = '42501';
                END IF;

                IF NEW.request_status = 'cancelled' AND v_caller <> OLD.student_id AND v_caller <> OLD.alumni_id THEN
                    RAISE EXCEPTION 'Only mentorship participants can cancel this request.'
                        USING ERRCODE = '42501';
                END IF;

                IF NEW.request_status = 'completed' AND v_caller <> OLD.student_id AND v_caller <> OLD.alumni_id THEN
                    RAISE EXCEPTION 'Only mentorship participants can complete this mentorship.'
                        USING ERRCODE = '42501';
                END IF;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mentorship_requests_validate ON public.mentorship_requests;
CREATE TRIGGER trg_mentorship_requests_validate
    BEFORE INSERT OR UPDATE ON public.mentorship_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_mentorship_request_write();
