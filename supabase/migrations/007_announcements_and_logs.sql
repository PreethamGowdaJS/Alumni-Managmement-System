-- ============================================================================
-- Migration 007: Announcements and Immutable Audit Logs
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLE 10: announcements
-- Official university communications published by administrators.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 180),
    content TEXT NOT NULL CHECK (char_length(trim(content)) >= 10 AND char_length(content) <= 10000),
    announcement_type public.announcement_type NOT NULL DEFAULT 'general',
    published_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    published_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    status public.announcement_status NOT NULL DEFAULT 'draft',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_announcements_expiry CHECK (
        expires_at IS NULL OR published_at IS NULL OR expires_at > published_at
    )
);

COMMENT ON TABLE public.announcements IS
    'University announcements authored and published exclusively by administrators.';

DROP TRIGGER IF EXISTS trg_announcements_updated_at ON public.announcements;
CREATE TRIGGER trg_announcements_updated_at
    BEFORE UPDATE ON public.announcements
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.sync_announcement_publish_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.title := trim(NEW.title);
    IF NEW.status = 'published'::public.announcement_status AND NEW.published_at IS NULL THEN
        NEW.published_at := timezone('utc', now());
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_announcements_publish_ts ON public.announcements;
CREATE TRIGGER trg_announcements_publish_ts
    BEFORE INSERT OR UPDATE ON public.announcements
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_announcement_publish_timestamp();

-- ----------------------------------------------------------------------------
-- TABLE 11: audit_logs
-- Append-only administrative & security audit trail.
-- Never stores passwords, tokens, or sensitive auth credentials.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL CHECK (char_length(trim(action)) BETWEEN 2 AND 100),
    table_name TEXT NOT NULL CHECK (char_length(trim(table_name)) BETWEEN 2 AND 100),
    record_id UUID,
    old_data JSONB,
    new_data JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.audit_logs IS
    'Immutable audit trail for privileged actions (alumni verification, job moderation, role changes).';

-- Prevent any UPDATE or DELETE on audit_logs (append-only invariant)
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Audit logs are immutable and cannot be updated or deleted.'
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON public.audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_audit_log_mutation();
