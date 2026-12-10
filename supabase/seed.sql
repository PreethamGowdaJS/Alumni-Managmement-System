-- ============================================================================
-- Seed Data for REVA ALUMNI CONNECT (Fictional Personas Only)
-- Executed on `supabase db reset` or via SQL Editor after all migrations.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. University Departments
-- ----------------------------------------------------------------------------
INSERT INTO public.departments (id, department_name, department_code, description)
VALUES
    ('11111111-1111-4111-8111-111111111101', 'Computer Science and Engineering', 'CSE', 'School of Computing and Information Technology - CSE'),
    ('11111111-1111-4111-8111-111111111102', 'Information Science and Engineering', 'ISE', 'Department of Information Science and Engineering'),
    ('11111111-1111-4111-8111-111111111103', 'Electronics and Communication Engineering', 'ECE', 'School of Electronics and Communication Engineering'),
    ('11111111-1111-4111-8111-111111111104', 'Electrical and Electronics Engineering', 'EEE', 'School of Electrical and Electronics Engineering'),
    ('11111111-1111-4111-8111-111111111105', 'Mechanical Engineering', 'MECH', 'School of Mechanical Engineering'),
    ('11111111-1111-4111-8111-111111111106', 'Civil Engineering', 'CIVIL', 'School of Civil Engineering')
ON CONFLICT (department_code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Fictional Auth Users (Local Dev / Test Seeding)
-- Note: Password for all fictional local seed accounts is 'RevaSeedPass#2026'.
-- Never reuse these credentials in production.
-- ----------------------------------------------------------------------------
INSERT INTO auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
)
VALUES
    -- Admin User
    (
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        '00000000-0000-0000-0000-000000000000',
        'authenticated',
        'authenticated',
        'admin.office@alumni.reva.example.edu',
        extensions.crypt('RevaSeedPass#2026', extensions.gen_salt('bf')),
        timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Dr. Kavitha Deshmukh"}'::jsonb,
        timezone('utc', now()),
        timezone('utc', now())
    ),
    -- Approved Alumni 1 (CSE)
    (
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        '00000000-0000-0000-0000-000000000000',
        'authenticated',
        'authenticated',
        'aarav.nair@alumni.reva.example.edu',
        extensions.crypt('RevaSeedPass#2026', extensions.gen_salt('bf')),
        timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Aarav Nair"}'::jsonb,
        timezone('utc', now()),
        timezone('utc', now())
    ),
    -- Approved Alumni 2 (ECE)
    (
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
        '00000000-0000-0000-0000-000000000000',
        'authenticated',
        'authenticated',
        'meera.iyer@alumni.reva.example.edu',
        extensions.crypt('RevaSeedPass#2026', extensions.gen_salt('bf')),
        timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Meera Iyer"}'::jsonb,
        timezone('utc', now()),
        timezone('utc', now())
    ),
    -- Pending Alumni Applicant (ISE)
    (
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
        '00000000-0000-0000-0000-000000000000',
        'authenticated',
        'authenticated',
        'rohan.kulkarni@alumni.reva.example.edu',
        extensions.crypt('RevaSeedPass#2026', extensions.gen_salt('bf')),
        timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Rohan Kulkarni"}'::jsonb,
        timezone('utc', now()),
        timezone('utc', now())
    ),
    -- Student 1
    (
        'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
        '00000000-0000-0000-0000-000000000000',
        'authenticated',
        'authenticated',
        'ananya.sharma@student.reva.example.edu',
        extensions.crypt('RevaSeedPass#2026', extensions.gen_salt('bf')),
        timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Ananya Sharma"}'::jsonb,
        timezone('utc', now()),
        timezone('utc', now())
    ),
    -- Student 2
    (
        'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
        '00000000-0000-0000-0000-000000000000',
        'authenticated',
        'authenticated',
        'vikram.reddy@student.reva.example.edu',
        extensions.crypt('RevaSeedPass#2026', extensions.gen_salt('bf')),
        timezone('utc', now()),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{"full_name":"Vikram Reddy"}'::jsonb,
        timezone('utc', now()),
        timezone('utc', now())
    )
ON CONFLICT (id) DO NOTHING;

-- Update optional profile metadata
UPDATE public.profiles
SET city = 'Bengaluru', country = 'India', phone_number = '+91-8046960001',
    bio = 'Director of Alumni Relations at REVA University.'
WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

UPDATE public.profiles
SET city = 'Bengaluru', country = 'India', phone_number = '+91-9845000101',
    bio = 'Staff Backend Engineer specializing in distributed PostgreSQL systems.'
WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

UPDATE public.profiles
SET city = 'Hyderabad', country = 'India', phone_number = '+91-9845000102',
    bio = 'Senior Silicon Verification Engineer and STEM mentor.'
WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';

UPDATE public.profiles
SET city = 'Pune', country = 'India', phone_number = '+91-9845000103',
    bio = 'Cloud Security Engineer passionate about DevSecOps.'
WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3';

UPDATE public.profiles
SET city = 'Bengaluru', country = 'India', phone_number = '+91-9845000201',
    bio = 'Final-year B.Tech CSE student interested in cloud backend systems.'
WHERE id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

UPDATE public.profiles
SET city = 'Mysuru', country = 'India', phone_number = '+91-9845000202',
    bio = 'Third-year ECE student exploring VLSI and embedded systems.'
WHERE id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';

-- ----------------------------------------------------------------------------
-- 3. Authoritative Role Assignments (Admin + Verified Alumni; Students stay default)
-- ----------------------------------------------------------------------------
INSERT INTO public.user_roles (user_id, role, assigned_by)
VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'admin', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'alumni', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'alumni', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')
ON CONFLICT (user_id) DO UPDATE
    SET role = EXCLUDED.role,
        assigned_by = EXCLUDED.assigned_by;

-- ----------------------------------------------------------------------------
-- 4. Alumni Profiles (2 Approved, 1 Pending Verification)
-- ----------------------------------------------------------------------------
INSERT INTO public.alumni_profiles (
    id, user_id, department_id, registration_number, degree, graduation_year,
    current_company, job_title, industry, skills, linkedin_url, portfolio_url,
    professional_experience, profile_visibility, verification_status, verified_by, verified_at
)
VALUES
    (
        'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        '11111111-1111-4111-8111-111111111101',
        'R16CS042',
        'B.Tech in Computer Science & Engineering',
        2020,
        'CloudScale Systems',
        'Senior Backend Architect',
        'Cloud Computing',
        ARRAY['PostgreSQL', 'Supabase', 'TypeScript', 'Go', 'Distributed Systems'],
        'https://www.linkedin.com/in/aarav-nair-reva-example',
        'https://aaravnair.example.dev',
        '6 years building multi-tenant SaaS databases and high-throughput APIs.',
        'alumni_and_students',
        'approved',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        timezone('utc', now())
    ),
    (
        'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
        '11111111-1111-4111-8111-111111111103',
        'R15EC019',
        'B.Tech in Electronics & Communication',
        2019,
        'Deccan Silicon Labs',
        'Lead SoC Verification Engineer',
        'Semiconductors',
        ARRAY['SystemVerilog', 'UVM', 'Python', 'RISC-V', 'VLSI'],
        'https://www.linkedin.com/in/meera-iyer-reva-example',
        'https://meeraiyer.example.dev',
        '7 years in ASIC verification and mentoring undergraduate ECE cohorts.',
        'public',
        'approved',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        timezone('utc', now())
    ),
    (
        'dddddddd-dddd-4ddd-8ddd-ddddddddddd3',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
        '11111111-1111-4111-8111-111111111102',
        'R18IS077',
        'B.Tech in Information Science & Engineering',
        2022,
        'ShieldGrid Security',
        'Cloud Security Engineer',
        'Cybersecurity',
        ARRAY['Kubernetes', 'AWS', 'IAM', 'Terraform'],
        'https://www.linkedin.com/in/rohan-kulkarni-reva-example',
        NULL,
        '4 years securing cloud-native enterprise workloads.',
        'alumni_and_students',
        'pending',
        NULL,
        NULL
    )
ON CONFLICT (user_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. Official University Events & Sample Registrations
-- ----------------------------------------------------------------------------
INSERT INTO public.events (
    id, title, description, event_type, location, event_mode, meeting_url,
    start_date, end_date, registration_deadline, capacity, organizer_id, status
)
VALUES
    (
        'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
        'REVA Annual Alumni Homecoming 2027',
        'Flagship campus reunion connecting REVA graduates across batches with keynote panels and department networking.',
        'reunion',
        'Kuvempu Auditorium, REVA University, Bengaluru',
        'hybrid',
        'https://meet.reva.example.edu/homecoming-2027',
        timezone('utc', now()) + INTERVAL '30 days',
        timezone('utc', now()) + INTERVAL '30 days 6 hours',
        timezone('utc', now()) + INTERVAL '25 days',
        250,
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        'published'
    ),
    (
        'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
        'PostgreSQL & Supabase Production Architecture Workshop',
        'Hands-on technical session led by REVA CSE alumni covering Row Level Security, indexing, and Edge Functions.',
        'workshop',
        'Online Webinar',
        'online',
        'https://meet.reva.example.edu/pg-rls-workshop',
        timezone('utc', now()) + INTERVAL '14 days',
        timezone('utc', now()) + INTERVAL '14 days 3 hours',
        timezone('utc', now()) + INTERVAL '12 days',
        100,
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        'published'
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_registrations (event_id, user_id, registration_status)
VALUES
    ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'registered'),
    ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'registered'),
    ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'registered')
ON CONFLICT (event_id, user_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. Job Opportunities & Sample Applications
-- ----------------------------------------------------------------------------
INSERT INTO public.job_posts (
    id, company_name, job_title, job_description, location, employment_type,
    experience_required, salary_range, skills_required, application_url,
    application_deadline, posted_by, reviewed_by, reviewed_at, status
)
VALUES
    (
        'ffffffff-ffff-4fff-8fff-fffffffffff1',
        'CloudScale Systems',
        'Backend Engineering Intern (PostgreSQL / TypeScript)',
        'Join our core platform team to build resilient REST APIs, database migrations, and automated security checks.',
        'Bengaluru (Hybrid)',
        'internship',
        '0-1 years (Final year students welcome)',
        'INR 35,000 - 45,000 / month',
        ARRAY['PostgreSQL', 'SQL', 'TypeScript', 'Git'],
        'https://careers.cloudscale.example.com/jobs/backend-intern',
        timezone('utc', now()) + INTERVAL '45 days',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        timezone('utc', now()),
        'approved'
    ),
    (
        'ffffffff-ffff-4fff-8fff-fffffffffff2',
        'Deccan Silicon Labs',
        'Graduate RTL & Verification Engineer',
        'Work on next-generation RISC-V subsystems using SystemVerilog and UVM verification methodologies.',
        'Hyderabad',
        'full_time',
        '0-2 years',
        'INR 10 - 14 LPA',
        ARRAY['SystemVerilog', 'UVM', 'Digital Logic', 'Python'],
        'https://careers.deccansilicon.example.com/grad-verif',
        timezone('utc', now()) + INTERVAL '60 days',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
        NULL,
        NULL,
        'pending'
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.job_applications (job_id, applicant_id, application_status, cover_letter)
VALUES
    (
        'ffffffff-ffff-4fff-8fff-fffffffffff1',
        'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
        'submitted',
        'Final-year REVA CSE student with strong PostgreSQL schema design and Supabase RLS experience.'
    )
ON CONFLICT (job_id, applicant_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. Mentorship Request Sample
-- ----------------------------------------------------------------------------
INSERT INTO public.mentorship_requests (student_id, alumni_id, subject, message, request_status)
VALUES
    (
        'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        'Guidance on Backend Architecture & PostgreSQL Career Path',
        'Hello Aarav, I am a final-year CSE student at REVA looking for guidance on preparing for backend engineering roles.',
        'pending'
    )
ON CONFLICT DO NOTHING;

-- ----------------------------------------------------------------------------
-- 8. Published University Announcement
-- ----------------------------------------------------------------------------
INSERT INTO public.announcements (
    id, title, content, announcement_type, published_by, published_at, expires_at, status
)
VALUES
    (
        '99999999-9999-4999-8999-999999999901',
        'Welcome to REVA Alumni Connect Portal',
        'The official REVA Alumni Connect backend platform is live. Verified alumni can now mentor students and post career opportunities.',
        'university_update',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        timezone('utc', now()),
        timezone('utc', now()) + INTERVAL '180 days',
        'published'
    )
ON CONFLICT (id) DO NOTHING;
