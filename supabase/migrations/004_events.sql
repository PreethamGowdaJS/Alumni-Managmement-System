-- ============================================================================
-- Migration 004: University Events and Event Registrations
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLE 5: events
-- Official university & alumni events managed by administrators.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 150),
    description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10 AND char_length(description) <= 5000),
    event_type public.event_type NOT NULL DEFAULT 'other',
    location TEXT NOT NULL CHECK (char_length(trim(location)) BETWEEN 2 AND 255),
    event_mode public.event_mode NOT NULL DEFAULT 'offline',
    meeting_url TEXT CHECK (
        meeting_url IS NULL OR meeting_url ~* '^https?://[^\s/$.?#].[^\s]*$'
    ),
    start_date TIMESTAMPTZ NOT NULL,
    end_date TIMESTAMPTZ NOT NULL,
    registration_deadline TIMESTAMPTZ NOT NULL,
    capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
    organizer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    status public.event_status NOT NULL DEFAULT 'draft',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_events_date_range CHECK (end_date > start_date),
    CONSTRAINT chk_events_reg_deadline CHECK (registration_deadline <= start_date)
);

COMMENT ON TABLE public.events IS
    'Alumni and student events created and moderated by administrators.';

-- ----------------------------------------------------------------------------
-- TABLE 6: event_registrations
-- Tracks registrations, cancellations, and attendance for events.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.event_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    registration_status public.registration_status NOT NULL DEFAULT 'registered',
    registered_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_event_registrations_event_user UNIQUE (event_id, user_id)
);

COMMENT ON TABLE public.event_registrations IS
    'Event participation records with duplicate prevention and concurrency-safe registration validation.';

-- Updated_at triggers
DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
    BEFORE UPDATE ON public.events
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_event_registrations_updated_at ON public.event_registrations;
CREATE TRIGGER trg_event_registrations_updated_at
    BEFORE UPDATE ON public.event_registrations
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- Validate direct inserts/updates into event_registrations (defense-in-depth alongside RPC)
CREATE OR REPLACE FUNCTION public.validate_event_registration_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_event public.events%ROWTYPE;
    v_active_count INTEGER;
BEGIN
    SELECT * INTO v_event
    FROM public.events
    WHERE id = NEW.event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Event not found.' USING ERRCODE = '23503';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF v_event.status <> 'published'::public.event_status THEN
            RAISE EXCEPTION 'Registrations are only allowed for published events (current status: %).', v_event.status
                USING ERRCODE = '22023';
        END IF;

        IF timezone('utc', now()) > v_event.registration_deadline THEN
            RAISE EXCEPTION 'Registration deadline has passed for this event.'
                USING ERRCODE = '22023';
        END IF;

        IF timezone('utc', now()) >= v_event.end_date THEN
            RAISE EXCEPTION 'Event has already ended.'
                USING ERRCODE = '22023';
        END IF;

        -- Prevent non-admin from inserting someone else or marking self as attended
        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            IF NEW.user_id <> auth.uid() THEN
                RAISE EXCEPTION 'Cannot register on behalf of another user.'
                    USING ERRCODE = '42501';
            END IF;
            NEW.registration_status := 'registered'::public.registration_status;
        END IF;

        IF NEW.registration_status IN ('registered', 'attended') AND v_event.capacity IS NOT NULL THEN
            SELECT COUNT(*)::INTEGER INTO v_active_count
            FROM public.event_registrations er
            WHERE er.event_id = NEW.event_id
              AND er.registration_status IN ('registered', 'attended');

            IF v_active_count >= v_event.capacity THEN
                RAISE EXCEPTION 'Event has reached maximum capacity (%).', v_event.capacity
                    USING ERRCODE = '22023';
            END IF;
        END IF;

    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
            RAISE EXCEPTION 'Event registration ownership cannot be transferred.'
                USING ERRCODE = '42501';
        END IF;

        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            -- Non-admins can only cancel or re-register their own registration
            IF NEW.registration_status NOT IN ('cancelled', 'registered') THEN
                RAISE EXCEPTION 'Only administrators can set attendance status (%).', NEW.registration_status
                    USING ERRCODE = '42501';
            END IF;

            IF OLD.registration_status = 'attended' AND NEW.registration_status <> 'attended' THEN
                RAISE EXCEPTION 'Attended registrations cannot be modified by participants.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Re-activating a cancelled registration must still obey status, deadline, and capacity
        IF OLD.registration_status = 'cancelled' AND NEW.registration_status IN ('registered', 'attended') THEN
            IF v_event.status <> 'published'::public.event_status THEN
                RAISE EXCEPTION 'Cannot re-register for an unpublished or cancelled event.'
                    USING ERRCODE = '22023';
            END IF;

            IF timezone('utc', now()) > v_event.registration_deadline THEN
                RAISE EXCEPTION 'Registration deadline has passed for this event.'
                    USING ERRCODE = '22023';
            END IF;

            IF v_event.capacity IS NOT NULL THEN
                SELECT COUNT(*)::INTEGER INTO v_active_count
                FROM public.event_registrations er
                WHERE er.event_id = NEW.event_id
                  AND er.id <> NEW.id
                  AND er.registration_status IN ('registered', 'attended');

                IF v_active_count >= v_event.capacity THEN
                    RAISE EXCEPTION 'Event has reached maximum capacity (%).', v_event.capacity
                        USING ERRCODE = '22023';
                END IF;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_event_registrations_validate ON public.event_registrations;
CREATE TRIGGER trg_event_registrations_validate
    BEFORE INSERT OR UPDATE ON public.event_registrations
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_event_registration_write();
