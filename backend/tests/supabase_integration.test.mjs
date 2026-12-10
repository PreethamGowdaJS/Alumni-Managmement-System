/**
 * REVA ALUMNI CONNECT - Live Supabase Integration & Security Test Suite
 *
 * Prerequisites:
 *   1. Supabase local (`supabase start`) or hosted project with all 12 migrations applied.
 *   2. Environment variables set: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
 *   3. `@supabase/supabase-js` installed in `backend/node_modules`.
 *
 * Run with:
 *   node --test backend/tests/supabase_integration.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasLiveConfig = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY);

test(
  'Live Supabase E2E Security & Workflow Suite',
  { skip: !hasLiveConfig && 'Skipped: SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY are not set.' },
  async (t) => {
    const { createClient } = await import('@supabase/supabase-js');
    const adminService = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const suffix = Date.now();
    const studentEmail = `student.${suffix}@reva.example.edu`;
    const alumniEmail = `alumni.${suffix}@reva.example.edu`;
    const adminEmail = `admin.${suffix}@reva.example.edu`;
    const password = 'TestUser#2026';

    const createdUserIds = [];
    let deptId;
    let alumniProfileId;
    let eventId;
    let jobId;
    let mentorshipId;

    const createAuthedClient = async (email) => {
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      assert.ifError(error);
      return { client, user: data.user, session: data.session };
    };

    try {
      await t.test('Auth signup defaults to student and ignores spoofed role metadata', async () => {
        const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { persistSession: false },
        });

        for (const [email, name] of [
          [studentEmail, 'Test Student'],
          [alumniEmail, 'Test Alumni'],
          [adminEmail, 'Test Admin'],
        ]) {
          const { data, error } = await adminService.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { full_name: name, role: 'admin' },
          });
          assert.ifError(error);
          createdUserIds.push(data.user.id);
        }

        const studentCtx = await createAuthedClient(studentEmail);
        const { data: roleRow } = await studentCtx.client
          .from('user_roles')
          .select('role')
          .eq('user_id', studentCtx.user.id)
          .single();
        assert.equal(roleRow.role, 'student');

        // Promote test admin using service_role for test orchestration
        const adminId = createdUserIds[2];
        await adminService.from('user_roles').update({ role: 'admin', assigned_by: adminId }).eq('user_id', adminId);

        // Unauthenticated anon client cannot read profiles
        const { data: anonProfiles } = await anonClient.from('profiles').select('*');
        assert.equal(anonProfiles?.length ?? 0, 0);
      });

      await t.test('Alumni registration, self-approval block, and admin approval', async () => {
        const adminCtx = await createAuthedClient(adminEmail);
        const alumniCtx = await createAuthedClient(alumniEmail);
        const studentCtx = await createAuthedClient(studentEmail);

        const { data: dept, error: deptErr } = await adminCtx.client
          .from('departments')
          .insert({ department_name: `Integration Dept ${suffix}`, department_code: `IT${String(suffix).slice(-4)}` })
          .select()
          .single();
        assert.ifError(deptErr);
        deptId = dept.id;

        const { data: ap, error: apErr } = await alumniCtx.client
          .from('alumni_profiles')
          .insert({
            user_id: alumniCtx.user.id,
            department_id: deptId,
            registration_number: `R${String(suffix).slice(-6)}`,
            degree: 'B.Tech CSE',
            graduation_year: 2021,
            current_company: 'TestCorp',
          })
          .select()
          .single();
        assert.ifError(apErr);
        alumniProfileId = ap.id;
        assert.equal(ap.verification_status, 'pending');

        // Self-approval fails
        const { error: selfApproveErr } = await alumniCtx.client
          .from('alumni_profiles')
          .update({ verification_status: 'approved' })
          .eq('id', alumniProfileId);
        assert.ok(selfApproveErr, 'Alumni self-approval must fail');

        // Student cannot see pending alumni in directory
        const { data: preDir } = await studentCtx.client
          .from('approved_alumni_directory')
          .select('*')
          .eq('user_id', alumniCtx.user.id);
        assert.equal(preDir.length, 0);

        // Admin approves alumni
        const { error: verifyErr } = await adminCtx.client.rpc('verify_alumni_application', {
          p_alumni_profile_id: alumniProfileId,
          p_decision: 'approved',
          p_rejection_reason: null,
        });
        assert.ifError(verifyErr);

        const { data: postDir } = await studentCtx.client
          .from('approved_alumni_directory')
          .select('*')
          .eq('user_id', alumniCtx.user.id);
        assert.equal(postDir.length, 1);
      });

      await t.test('Events capacity, Jobs moderation, Mentorship isolation, and Audit logs', async () => {
        const adminCtx = await createAuthedClient(adminEmail);
        const alumniCtx = await createAuthedClient(alumniEmail);
        const studentCtx = await createAuthedClient(studentEmail);

        const start = new Date(Date.now() + 5 * 86400_000).toISOString();
        const end = new Date(Date.now() + 6 * 86400_000).toISOString();
        const deadline = new Date(Date.now() + 4 * 86400_000).toISOString();

        const { data: ev, error: evErr } = await adminCtx.client
          .from('events')
          .insert({
            title: `Live Event ${suffix}`,
            description: 'Live integration test event.',
            event_type: 'workshop',
            location: 'Bengaluru',
            event_mode: 'offline',
            start_date: start,
            end_date: end,
            registration_deadline: deadline,
            capacity: 1,
            organizer_id: adminCtx.user.id,
            status: 'published',
          })
          .select()
          .single();
        assert.ifError(evErr);
        eventId = ev.id;

        const { error: reg1Err } = await studentCtx.client.rpc('register_for_event', { p_event_id: eventId });
        assert.ifError(reg1Err);

        const { error: regCapErr } = await alumniCtx.client.rpc('register_for_event', { p_event_id: eventId });
        assert.ok(regCapErr, 'Capacity limit must reject second registration');

        // Job workflow
        const { data: job, error: jobErr } = await alumniCtx.client
          .from('job_posts')
          .insert({
            company_name: 'TestCorp',
            job_title: 'Integration Intern',
            job_description: 'Testing job moderation and application flow.',
            location: 'Bengaluru',
            employment_type: 'internship',
            application_deadline: end,
            posted_by: alumniCtx.user.id,
          })
          .select()
          .single();
        assert.ifError(jobErr);
        jobId = job.id;

        await adminCtx.client.rpc('moderate_job_post', {
          p_job_id: jobId,
          p_decision: 'approved',
          p_rejection_reason: null,
        });

        const { error: applyErr } = await studentCtx.client.rpc('submit_job_application', {
          p_job_id: jobId,
          p_resume_path: null,
          p_cover_letter: 'Test cover letter',
        });
        assert.ifError(applyErr);

        // Mentorship
        const { data: mReq, error: mErr } = await studentCtx.client.rpc('create_mentorship_request', {
          p_alumni_user_id: alumniCtx.user.id,
          p_subject: 'Test Mentorship',
          p_message: 'Requesting integration test mentorship session.',
        });
        assert.ifError(mErr);
        mentorshipId = mReq.id;

        const { error: acceptErr } = await alumniCtx.client.rpc('respond_to_mentorship_request', {
          p_request_id: mentorshipId,
          p_decision: 'accepted',
          p_response_note: 'Accepted in integration test',
        });
        assert.ifError(acceptErr);

        // Audit log protection
        const { data: studentLogs } = await studentCtx.client.from('audit_logs').select('*');
        assert.equal(studentLogs.length, 0);

        const { data: adminStats, error: statsErr } = await adminCtx.client.rpc('get_admin_dashboard_stats');
        assert.ifError(statsErr);
        assert.ok(adminStats.users.total >= 3);
      });
    } finally {
      // Cleanup test records in reverse dependency order
      if (mentorshipId) await adminService.from('mentorship_requests').delete().eq('id', mentorshipId);
      if (jobId) await adminService.from('job_posts').delete().eq('id', jobId);
      if (eventId) await adminService.from('events').delete().eq('id', eventId);
      if (alumniProfileId) await adminService.from('alumni_profiles').delete().eq('id', alumniProfileId);
      if (deptId) await adminService.from('departments').delete().eq('id', deptId);
      for (const uid of createdUserIds) {
        await adminService.auth.admin.deleteUser(uid);
      }
    }
  },
);
