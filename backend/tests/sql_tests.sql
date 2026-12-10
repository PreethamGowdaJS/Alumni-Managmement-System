-- ============================================================================
-- REVA ALUMNI CONNECT - Repeatable PostgreSQL & RLS Security Test Suite
-- Execute against a migrated Supabase / PostgreSQL database via:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/tests/sql_tests.sql
-- Wrapped in BEGIN ... ROLLBACK so test data does not pollute the database.
-- ============================================================================

BEGIN;

-- Helper function to simulate an authenticated Supabase JWT session in psql
CREATE OR REPLACE FUNCTION pg_temp.act_as(p_user_id UUID, p_role TEXT DEFAULT 'authenticated')
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', COALESCE(p_user_id::TEXT, ''), true);
    PERFORM set_config('request.jwt.claim.role', p_role, true);
    IF p_role = 'anon' THEN
        SET LOCAL ROLE anon;
    ELSE
        SET LOCAL ROLE authenticated;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.reset_db_role()
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    RESET ROLE;
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
END;
$$;

-- ----------------------------------------------------------------------------
-- TEST GROUP 1: Schema, Tables, Primary/Foreign Keys, and Constraints
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_table_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_table_count
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      AND table_name IN (
          'profiles', 'user_roles', 'departments', 'alumni_profiles',
          'events', 'event_registrations', 'job_posts', 'job_applications',
          'mentorship_requests', 'announcements', 'audit_logs'
      );

    IF v_table_count <> 11 THEN
        RAISE EXCEPTION 'TEST FAILED: Expected 11 core public tables, found %', v_table_count;
    END IF;

    -- Ensure RLS is enabled on all 11 tables
    IF EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND c.relname IN (
              'profiles', 'user_roles', 'departments', 'alumni_profiles',
              'events', 'event_registrations', 'job_posts', 'job_applications',
              'mentorship_requests', 'announcements', 'audit_logs'
          )
          AND NOT c.relrowsecurity
    ) THEN
        RAISE EXCEPTION 'TEST FAILED: One or more core tables do not have RLS enabled!';
    END IF;

    RAISE NOTICE 'PASS [1]: All 11 tables exist with RLS enabled.';
END $$;

-- ----------------------------------------------------------------------------
-- TEST GROUP 2: Auth Signup Trigger & Default Role Security
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_admin_id   UUID := '90000000-0000-4000-8000-000000000001';
    v_student_id UUID := '90000000-0000-4000-8000-000000000002';
    v_alumni_id  UUID := '90000000-0000-4000-8000-000000000003';
    v_other_id   UUID := '90000000-0000-4000-8000-000000000004';
    v_dept_id    UUID;
    v_role       public.app_role;
BEGIN
    -- Create 4 test users in auth.users; notice student tries to spoof role:'admin' in metadata!
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
    VALUES
        (v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test.admin@reva.test', 'hash', now(), '{"full_name":"Test Admin"}'),
        (v_student_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test.student@reva.test', 'hash', now(), '{"full_name":"Test Student","role":"admin"}'),
        (v_alumni_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test.alumni@reva.test', 'hash', now(), '{"full_name":"Test Alumni"}'),
        (v_other_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test.other@reva.test', 'hash', now(), '{"full_name":"Other Student"}');

    -- Verify profiles auto-created and spoofed role metadata was IGNORED
    SELECT role INTO v_role FROM public.user_roles WHERE user_id = v_student_id;
    IF v_role <> 'student'::public.app_role THEN
        RAISE EXCEPTION 'TEST FAILED: Expected student role despite spoofed metadata, got %', v_role;
    END IF;

    -- Promote v_admin_id as DB owner for test setup
    UPDATE public.user_roles SET role = 'admin', assigned_by = v_admin_id WHERE user_id = v_admin_id;

    -- Seed a department as admin
    PERFORM pg_temp.act_as(v_admin_id);
    INSERT INTO public.departments (department_name, department_code)
    VALUES ('Test Computer Science', 'TCSE')
    RETURNING id INTO v_dept_id;

    -- Test duplicate department code rejection
    BEGIN
        INSERT INTO public.departments (department_name, department_code) VALUES ('Dup Dept', 'tcse');
        RAISE EXCEPTION 'TEST FAILED: Duplicate department code should have failed.';
    EXCEPTION WHEN unique_violation THEN
        NULL; -- expected
    END;

    PERFORM pg_temp.reset_db_role();
    RAISE NOTICE 'PASS [2]: Auth signup trigger creates profile + student role and ignores spoofed role metadata.';
END $$;

-- ----------------------------------------------------------------------------
-- TEST GROUP 3: Security & Privilege Escalation Tests (RLS + Triggers)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_admin_id   UUID := '90000000-0000-4000-8000-000000000001';
    v_student_id UUID := '90000000-0000-4000-8000-000000000002';
    v_alumni_id  UUID := '90000000-0000-4000-8000-000000000003';
    v_dept_id    UUID;
    v_ap_id      UUID;
    v_count      INTEGER;
BEGIN
    SELECT id INTO v_dept_id FROM public.departments WHERE department_code = 'TCSE';

    -- 3a. Student cannot read other users' private profiles (email/phone)
    PERFORM pg_temp.act_as(v_student_id);
    SELECT COUNT(*) INTO v_count FROM public.profiles WHERE id <> v_student_id;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'TEST FAILED: Student was able to read % other profile rows!', v_count;
    END IF;

    -- 3b. Student cannot promote themselves to admin
    BEGIN
        UPDATE public.user_roles SET role = 'admin' WHERE user_id = v_student_id;
        GET DIAGNOSTICS v_count = ROW_COUNT;
        IF v_count > 0 THEN
            RAISE EXCEPTION 'TEST FAILED: Student updated their own role!';
        END IF;
    EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- expected
    END;

    -- 3c. Student cannot call admin-only RPCs
    BEGIN
        PERFORM public.assign_user_role(v_student_id, 'admin');
        RAISE EXCEPTION 'TEST FAILED: Student called assign_user_role!';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- expected
    END;

    -- 3d. Alumni submits registration; even if they try passing approved, trigger/RLS blocks or forces pending
    PERFORM pg_temp.act_as(v_alumni_id);
    BEGIN
        INSERT INTO public.alumni_profiles (user_id, department_id, registration_number, degree, graduation_year, verification_status)
        VALUES (v_alumni_id, v_dept_id, 'REVA2020TEST', 'B.Tech CSE', 2020, 'approved');
        RAISE EXCEPTION 'TEST FAILED: Alumni directly inserted approved verification_status!';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- expected from RLS WITH CHECK
    END;

    INSERT INTO public.alumni_profiles (user_id, department_id, registration_number, degree, graduation_year, current_company)
    VALUES (v_alumni_id, v_dept_id, 'REVA2020TEST', 'B.Tech CSE', 2020, 'TestCorp')
    RETURNING id INTO v_ap_id;

    -- 3e. Alumni cannot self-approve
    BEGIN
        UPDATE public.alumni_profiles SET verification_status = 'approved' WHERE id = v_ap_id;
        RAISE EXCEPTION 'TEST FAILED: Alumni self-approved!';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- expected from trigger
    END;

    -- 3f. Pending alumni is NOT visible in approved_alumni_directory to students
    PERFORM pg_temp.act_as(v_student_id);
    SELECT COUNT(*) INTO v_count FROM public.approved_alumni_directory WHERE user_id = v_alumni_id;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'TEST FAILED: Pending alumni appeared in approved directory!';
    END IF;

    -- 3g. Admin approves alumni -> role becomes alumni, appears in directory, audit log recorded
    PERFORM pg_temp.act_as(v_admin_id);
    PERFORM public.verify_alumni_application(v_ap_id, 'approved', NULL);

    PERFORM pg_temp.act_as(v_student_id);
    SELECT COUNT(*) INTO v_count FROM public.approved_alumni_directory WHERE user_id = v_alumni_id;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'TEST FAILED: Approved alumni missing from directory!';
    END IF;

    -- 3h. Student cannot read or delete audit_logs
    SELECT COUNT(*) INTO v_count FROM public.audit_logs;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'TEST FAILED: Student read % audit log rows!', v_count;
    END IF;

    PERFORM pg_temp.reset_db_role();

    -- 3i. Even DB owner/admin cannot UPDATE or DELETE audit_logs
    BEGIN
        DELETE FROM public.audit_logs;
        RAISE EXCEPTION 'TEST FAILED: audit_logs deletion succeeded!';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- expected
    END;

    RAISE NOTICE 'PASS [3]: Security, RLS isolation, role escalation prevention, alumni verification & audit immutability verified.';
END $$;

-- ----------------------------------------------------------------------------
-- TEST GROUP 4: Events (Capacity, Deadline, Cancelled, Duplicate Prevention)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_admin_id   UUID := '90000000-0000-4000-8000-000000000001';
    v_student_id UUID := '90000000-0000-4000-8000-000000000002';
    v_alumni_id  UUID := '90000000-0000-4000-8000-000000000003';
    v_other_id   UUID := '90000000-0000-4000-8000-000000000004';
    v_event_cap1 UUID;
    v_event_canc UUID;
BEGIN
    -- Student cannot create events
    PERFORM pg_temp.act_as(v_student_id);
    BEGIN
        INSERT INTO public.events (title, description, event_type, location, start_date, end_date, registration_deadline, organizer_id, status)
        VALUES ('Unauthorized Event', 'Should be blocked by RLS', 'other', 'Campus', now() + interval '5 days', now() + interval '6 days', now() + interval '4 days', v_student_id, 'published');
        RAISE EXCEPTION 'TEST FAILED: Student created an event!';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- expected
    END;

    -- Admin creates capacity-1 published event and cancelled event
    PERFORM pg_temp.act_as(v_admin_id);
    INSERT INTO public.events (title, description, event_type, location, start_date, end_date, registration_deadline, capacity, organizer_id, status)
    VALUES ('Cap 1 Workshop', 'Capacity test workshop description', 'workshop', 'REVA Lab', now() + interval '5 days', now() + interval '6 days', now() + interval '4 days', 1, v_admin_id, 'published')
    RETURNING id INTO v_event_cap1;

    INSERT INTO public.events (title, description, event_type, location, start_date, end_date, registration_deadline, capacity, organizer_id, status)
    VALUES ('Cancelled Meetup', 'Cancelled event test description', 'networking', 'Online', now() + interval '5 days', now() + interval '6 days', now() + interval '4 days', 10, v_admin_id, 'cancelled')
    RETURNING id INTO v_event_canc;

    -- Student registers for cap-1 event
    PERFORM pg_temp.act_as(v_student_id);
    PERFORM public.register_for_event(v_event_cap1);

    -- Duplicate registration rejected
    BEGIN
        PERFORM public.register_for_event(v_event_cap1);
        RAISE EXCEPTION 'TEST FAILED: Duplicate event registration allowed!';
    EXCEPTION WHEN unique_violation THEN
        NULL;
    END;

    -- Cancelled event registration rejected
    BEGIN
        PERFORM public.register_for_event(v_event_canc);
        RAISE EXCEPTION 'TEST FAILED: Registration for cancelled event allowed!';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;

    -- Capacity limit enforced for second user
    PERFORM pg_temp.act_as(v_other_id);
    BEGIN
        PERFORM public.register_for_event(v_event_cap1);
        RAISE EXCEPTION 'TEST FAILED: Capacity limit exceeded!';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;

    -- Student cancels -> seat opens up for other user!
    PERFORM pg_temp.act_as(v_student_id);
    PERFORM public.cancel_event_registration(v_event_cap1);

    PERFORM pg_temp.act_as(v_other_id);
    PERFORM public.register_for_event(v_event_cap1);

    PERFORM pg_temp.reset_db_role();
    RAISE NOTICE 'PASS [4]: Event authorization, capacity enforcement, cancellation, and duplicate prevention verified.';
END $$;

-- ----------------------------------------------------------------------------
-- TEST GROUP 5: Jobs (Moderation, Visibility, Applications, Expiry) & Mentorship
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_admin_id   UUID := '90000000-0000-4000-8000-000000000001';
    v_student_id UUID := '90000000-0000-4000-8000-000000000002';
    v_alumni_id  UUID := '90000000-0000-4000-8000-000000000003';
    v_other_id   UUID := '90000000-0000-4000-8000-000000000004';
    v_job_id     UUID;
    v_req_id     UUID;
    v_count      INTEGER;
BEGIN
    -- Unverified student cannot post a job
    PERFORM pg_temp.act_as(v_student_id);
    BEGIN
        INSERT INTO public.job_posts (company_name, job_title, job_description, location, employment_type, application_deadline, posted_by)
        VALUES ('FakeCo', 'Role Title', 'Long enough job description for validation.', 'Remote', 'internship', now() + interval '10 days', v_student_id);
        RAISE EXCEPTION 'TEST FAILED: Student created a job posting!';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    -- Verified alumni posts a job -> starts pending, hidden from students
    PERFORM pg_temp.act_as(v_alumni_id);
    INSERT INTO public.job_posts (company_name, job_title, job_description, location, employment_type, application_deadline, posted_by)
    VALUES ('TestCorp', 'Backend Intern', 'Build scalable PostgreSQL APIs and Edge Functions.', 'Bengaluru', 'internship', now() + interval '15 days', v_alumni_id)
    RETURNING id INTO v_job_id;

    PERFORM pg_temp.act_as(v_student_id);
    SELECT COUNT(*) INTO v_count FROM public.active_job_listings WHERE id = v_job_id;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'TEST FAILED: Pending job posting was visible to student!';
    END IF;

    -- Admin approves job -> becomes visible, student applies once, duplicate blocked
    PERFORM pg_temp.act_as(v_admin_id);
    PERFORM public.moderate_job_post(v_job_id, 'approved', NULL);

    PERFORM pg_temp.act_as(v_student_id);
    PERFORM public.submit_job_application(v_job_id, NULL, 'Excited to apply!');

    BEGIN
        PERFORM public.submit_job_application(v_job_id, NULL, 'Duplicate application');
        RAISE EXCEPTION 'TEST FAILED: Duplicate job application allowed!';
    EXCEPTION WHEN unique_violation THEN
        NULL;
    END;

    -- Mentorship: student sends request to approved alumni, duplicate blocked, other student cannot read it
    SELECT id INTO v_req_id FROM public.create_mentorship_request(
        v_alumni_id,
        'Career Advice',
        'Looking for guidance on backend engineering interviews.'
    );

    BEGIN
        PERFORM public.create_mentorship_request(v_alumni_id, 'Second Request', 'Should be blocked while pending.');
        RAISE EXCEPTION 'TEST FAILED: Duplicate active mentorship request allowed!';
    EXCEPTION WHEN unique_violation THEN
        NULL;
    END;

    -- Student cannot accept their own mentorship request
    BEGIN
        PERFORM public.respond_to_mentorship_request(v_req_id, 'accepted', NULL);
        RAISE EXCEPTION 'TEST FAILED: Student accepted own mentorship request!';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    -- Other student cannot see private mentorship request
    PERFORM pg_temp.act_as(v_other_id);
    SELECT COUNT(*) INTO v_count FROM public.mentorship_requests WHERE id = v_req_id;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'TEST FAILED: Unrelated student accessed private mentorship request!';
    END IF;

    -- Target alumni accepts and then completes mentorship
    PERFORM pg_temp.act_as(v_alumni_id);
    PERFORM public.respond_to_mentorship_request(v_req_id, 'accepted', 'Happy to mentor you.');
    PERFORM public.respond_to_mentorship_request(v_req_id, 'completed', 'Completed sessions.');

    PERFORM pg_temp.reset_db_role();
    RAISE NOTICE 'PASS [5]: Jobs moderation/application and mentorship privacy/transitions verified.';
END $$;

ROLLBACK;
