-- ============================================================================
-- Migration 011: Supabase Storage Buckets and Object-Level RLS Policies
-- Project: REVA ALUMNI CONNECT
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Create / Update Dedicated Storage Buckets
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'avatars',
    'avatars',
    false,
    2097152, -- 2 MiB max per avatar image
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
    SET public = EXCLUDED.public,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'resumes',
    'resumes',
    false,
    5242880, -- 5 MiB max per resume document
    ARRAY[
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
)
ON CONFLICT (id) DO UPDATE
    SET public = EXCLUDED.public,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 2. Storage RLS Policies: avatars bucket
-- Naming convention: <user_id>/<filename>.<ext>
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS avatars_select_permitted ON storage.objects;
CREATE POLICY avatars_select_permitted
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'avatars'
        AND (
            (storage.foldername(name))[1] = auth.uid()::text
            OR public.is_admin()
            OR EXISTS (
                SELECT 1
                FROM public.alumni_profiles ap
                WHERE ap.user_id::text = (storage.foldername(name))[1]
                  AND ap.verification_status = 'approved'::public.verification_status
                  AND ap.profile_visibility <> 'private'::public.profile_visibility
            )
        )
    );

DROP POLICY IF EXISTS avatars_insert_own ON storage.objects;
CREATE POLICY avatars_insert_own
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'avatars'
        AND auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND name !~ '\.\.'
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
    );

DROP POLICY IF EXISTS avatars_update_own ON storage.objects;
CREATE POLICY avatars_update_own
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND name !~ '\.\.'
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
    );

DROP POLICY IF EXISTS avatars_delete_own_or_admin ON storage.objects;
CREATE POLICY avatars_delete_own_or_admin
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'avatars'
        AND (
            (storage.foldername(name))[1] = auth.uid()::text
            OR public.is_admin()
        )
    );

-- ----------------------------------------------------------------------------
-- 3. Storage RLS Policies: resumes bucket (Strictly Private)
-- Naming convention: <applicant_user_id>/<job_id>/<filename>.<ext>
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS resumes_select_owner_poster_or_admin ON storage.objects;
CREATE POLICY resumes_select_owner_poster_or_admin
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'resumes'
        AND (
            (storage.foldername(name))[1] = auth.uid()::text
            OR public.is_admin()
            OR EXISTS (
                SELECT 1
                FROM public.job_applications ja
                INNER JOIN public.job_posts jp ON jp.id = ja.job_id
                WHERE ja.resume_path = name
                  AND jp.posted_by = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS resumes_insert_own ON storage.objects;
CREATE POLICY resumes_insert_own
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'resumes'
        AND auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND name !~ '\.\.'
        AND lower(storage.extension(name)) IN ('pdf', 'doc', 'docx')
    );

DROP POLICY IF EXISTS resumes_update_own ON storage.objects;
CREATE POLICY resumes_update_own
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'resumes'
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'resumes'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND name !~ '\.\.'
        AND lower(storage.extension(name)) IN ('pdf', 'doc', 'docx')
    );

DROP POLICY IF EXISTS resumes_delete_own_or_admin ON storage.objects;
CREATE POLICY resumes_delete_own_or_admin
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'resumes'
        AND (
            (storage.foldername(name))[1] = auth.uid()::text
            OR public.is_admin()
        )
    );
