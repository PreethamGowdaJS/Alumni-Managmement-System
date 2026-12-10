-- ============================================================================
-- Migration 003: Departments and Alumni Profiles Management
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLE 3: departments
-- University academic departments (CSE, ISE, ECE, EEE, MECH, etc.).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_name TEXT NOT NULL UNIQUE CHECK (char_length(trim(department_name)) BETWEEN 2 AND 120),
    department_code TEXT NOT NULL UNIQUE CHECK (department_code ~ '^[A-Z0-9_-]{2,15}$'),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.departments IS
    'University academic departments managed by administrators.';

-- Normalize department_code to uppercase before insert/update
CREATE OR REPLACE FUNCTION public.normalize_department_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.department_name := trim(NEW.department_name);
    NEW.department_code := upper(trim(NEW.department_code));
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_departments_normalize ON public.departments;
CREATE TRIGGER trg_departments_normalize
    BEFORE INSERT OR UPDATE ON public.departments
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_department_fields();

-- ----------------------------------------------------------------------------
-- TABLE 4: alumni_profiles
-- Academic and professional alumni records requiring admin verification.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alumni_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
    registration_number TEXT NOT NULL UNIQUE CHECK (registration_number ~ '^[A-Za-z0-9/-]{4,30}$'),
    degree TEXT NOT NULL CHECK (char_length(trim(degree)) BETWEEN 2 AND 80),
    graduation_year SMALLINT NOT NULL CHECK (graduation_year BETWEEN 1950 AND 2100),
    current_company TEXT CHECK (current_company IS NULL OR char_length(trim(current_company)) BETWEEN 1 AND 120),
    job_title TEXT CHECK (job_title IS NULL OR char_length(trim(job_title)) BETWEEN 1 AND 120),
    industry TEXT CHECK (industry IS NULL OR char_length(trim(industry)) BETWEEN 1 AND 100),
    skills TEXT[] NOT NULL DEFAULT '{}'::TEXT[] CHECK (cardinality(skills) <= 30),
    linkedin_url TEXT CHECK (
        linkedin_url IS NULL OR linkedin_url ~* '^https://([a-z0-9-]+\.)*linkedin\.com/.*$'
    ),
    portfolio_url TEXT CHECK (
        portfolio_url IS NULL OR portfolio_url ~* '^https?://[^\s/$.?#].[^\s]*$'
    ),
    professional_experience TEXT CHECK (
        professional_experience IS NULL OR char_length(professional_experience) <= 4000
    ),
    profile_visibility public.profile_visibility NOT NULL DEFAULT 'alumni_and_students',
    verification_status public.verification_status NOT NULL DEFAULT 'pending',
    rejection_reason TEXT CHECK (rejection_reason IS NULL OR char_length(rejection_reason) <= 500),
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.alumni_profiles IS
    'Alumni academic and career profiles. Verification status can only be mutated by admins.';

-- Helper: Check if the current authenticated user is a verified alumnus
CREATE OR REPLACE FUNCTION public.is_verified_alumni()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.alumni_profiles ap
        WHERE ap.user_id = auth.uid()
          AND ap.verification_status = 'approved'::public.verification_status
    );
$$;

REVOKE ALL ON FUNCTION public.is_verified_alumni() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_verified_alumni() TO authenticated;

-- Validate and protect alumni_profiles fields on INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.validate_alumni_profile_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_max_year SMALLINT := (EXTRACT(YEAR FROM timezone('utc', now()))::SMALLINT + 1);
BEGIN
    IF NEW.graduation_year > v_max_year THEN
        RAISE EXCEPTION 'Graduation year (%) cannot exceed %.', NEW.graduation_year, v_max_year
            USING ERRCODE = '22023';
    END IF;

    NEW.registration_number := upper(trim(NEW.registration_number));
    NEW.degree := trim(NEW.degree);

    IF TG_OP = 'INSERT' THEN
        -- Non-admins cannot submit pre-approved alumni profiles
        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            NEW.verification_status := 'pending'::public.verification_status;
            NEW.verified_by := NULL;
            NEW.verified_at := NULL;
            NEW.rejection_reason := NULL;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
            RAISE EXCEPTION 'Alumni profile ownership cannot be transferred.'
                USING ERRCODE = '42501';
        END IF;

        -- Prevent non-admin users from altering verification fields
        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
               OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
               OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
               OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
                RAISE EXCEPTION 'Only administrators may modify alumni verification status.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_alumni_profiles_updated_at ON public.alumni_profiles;
CREATE TRIGGER trg_alumni_profiles_updated_at
    BEFORE UPDATE ON public.alumni_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_alumni_profiles_validate ON public.alumni_profiles;
CREATE TRIGGER trg_alumni_profiles_validate
    BEFORE INSERT OR UPDATE ON public.alumni_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_alumni_profile_write();
