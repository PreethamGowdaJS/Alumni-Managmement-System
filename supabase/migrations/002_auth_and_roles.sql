-- ============================================================================
-- Migration 002: Authentication Profiles, User Roles, and Auth Triggers
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLE 1: profiles
-- Stores basic profile details for every authenticated user.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
    email TEXT NOT NULL UNIQUE CHECK (
        email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    ),
    phone_number TEXT CHECK (
        phone_number IS NULL OR phone_number ~ '^\+?[0-9\s\-()]{7,20}$'
    ),
    avatar_path TEXT CHECK (
        avatar_path IS NULL OR (
            char_length(avatar_path) BETWEEN 3 AND 500
            AND avatar_path NOT LIKE '%..%'
            AND avatar_path !~ '^/'
        )
    ),
    city TEXT CHECK (city IS NULL OR char_length(trim(city)) BETWEEN 1 AND 100),
    country TEXT DEFAULT 'India' CHECK (country IS NULL OR char_length(trim(country)) BETWEEN 2 AND 100),
    bio TEXT CHECK (bio IS NULL OR char_length(bio) <= 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.profiles IS
    'Core user profile linked 1:1 with auth.users. Private contact fields (email, phone_number) are protected by RLS.';

-- ----------------------------------------------------------------------------
-- TABLE 2: user_roles
-- Stores authoritative role assignments. Default role on signup is student.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role public.app_role NOT NULL DEFAULT 'student',
    assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_user_roles_user_id UNIQUE (user_id)
);

COMMENT ON TABLE public.user_roles IS
    'Authoritative role-based access control table. Never populated from client-supplied metadata.';

-- ----------------------------------------------------------------------------
-- Authorization Helper Functions (SECURITY DEFINER to prevent RLS recursion)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT ur.role
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_role(required_role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
          AND ur.role = required_role
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.has_role('admin'::public.app_role);
$$;

REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;

REVOKE ALL ON FUNCTION public.has_role(public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(public.app_role) TO authenticated;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ----------------------------------------------------------------------------
-- Signup Trigger: Automatically create profile and default 'student' role
-- Ignores any role claim in raw_user_meta_data to prevent privilege escalation.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_full_name TEXT;
    v_email TEXT;
BEGIN
    v_email := lower(trim(NEW.email));
    v_full_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');

    IF v_full_name IS NULL OR char_length(v_full_name) < 2 THEN
        v_full_name := split_part(v_email, '@', 1);
    END IF;

    IF char_length(v_full_name) < 2 THEN
        v_full_name := 'REVA User';
    END IF;

    v_full_name := left(v_full_name, 120);

    INSERT INTO public.profiles (id, full_name, email)
    VALUES (NEW.id, v_full_name, v_email)
    ON CONFLICT (id) DO UPDATE
        SET email = EXCLUDED.email,
            updated_at = timezone('utc', now());

    INSERT INTO public.user_roles (user_id, role, assigned_by)
    VALUES (NEW.id, 'student'::public.app_role, NULL)
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

-- Sync auth.users email changes into public.profiles
CREATE OR REPLACE FUNCTION public.handle_auth_user_email_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF NEW.email IS DISTINCT FROM OLD.email THEN
        UPDATE public.profiles
        SET email = lower(trim(NEW.email)),
            updated_at = timezone('utc', now())
        WHERE id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;

-- Prevent direct tampering with profiles.email by non-service/non-admin callers
CREATE OR REPLACE FUNCTION public.protect_profile_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    -- Keep email authoritative from auth.users unless executed by database owner / trigger / admin
    IF NEW.email IS DISTINCT FROM OLD.email THEN
        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            RAISE EXCEPTION 'Email can only be changed through authentication account settings.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Profile ID cannot be modified.'
            USING ERRCODE = '42501';
    END IF;

    NEW.email := lower(trim(NEW.email));
    NEW.full_name := trim(NEW.full_name);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS on_auth_user_email_updated ON auth.users;
CREATE TRIGGER on_auth_user_email_updated
    AFTER UPDATE OF email ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_auth_user_email_update();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_protect_fields ON public.profiles;
CREATE TRIGGER trg_profiles_protect_fields
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_profile_immutable_fields();
