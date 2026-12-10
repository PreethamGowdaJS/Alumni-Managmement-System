/**
 * REVA ALUMNI CONNECT - Automated Validation & Backend Integrity Test Suite
 * Run with: node --test backend/tests/validation_and_schema.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ValidationError,
  assertEmail,
  assertPassword,
  assertSafeStoragePath,
  validateAlumniSubmission,
  validateAnnouncementInput,
  validateDepartmentInput,
  validateEventInput,
  validateFileUpload,
  validateJobPostInput,
  validateProfileUpdate,
  mapDatabaseError,
} from '../validation/validators.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');
const FUNCTIONS_DIR = path.join(ROOT_DIR, 'supabase', 'functions');

test('Scope check: Vanilla JS only (zero React/Vue/Svelte frameworks and zero UI inside backend/supabase)', () => {
  const disallowedFrameworkExt = new Set(['.jsx', '.tsx', '.vue', '.svelte']);
  const disallowedBackendExt = new Set(['.html', '.css', '.scss', '.jsx', '.tsx', '.vue', '.svelte']);
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'dist') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        assert.equal(
          disallowedFrameworkExt.has(ext),
          false,
          `Disallowed framework file detected: ${fullPath}`,
        );
        const rel = path.relative(ROOT_DIR, fullPath);
        if (rel.startsWith('backend') || rel.startsWith('supabase')) {
          assert.equal(
            disallowedBackendExt.has(ext),
            false,
            `Disallowed frontend file inside backend/supabase: ${fullPath}`,
          );
        }
      }
    }
  };
  walk(ROOT_DIR);
});

test('Validation: email, password, and profile update guards', () => {
  assert.equal(assertEmail('  Student@REVA.EDU.IN '), 'student@reva.edu.in');
  assert.throws(() => assertEmail('not-an-email'), ValidationError);

  assert.equal(assertPassword('StrongPass#2026'), 'StrongPass#2026');
  assert.throws(() => assertPassword('weak'), ValidationError);
  assert.throws(() => assertPassword('alllowercase123'), ValidationError);

  const profile = validateProfileUpdate({
    full_name: '  Ananya Sharma ',
    phone_number: '+91-9845012345',
    city: 'Bengaluru',
  });
  assert.equal(profile.full_name, 'Ananya Sharma');
  assert.throws(() => validateProfileUpdate({ phone_number: 'abc' }), ValidationError);
  assert.throws(() => assertSafeStoragePath('../etc/passwd'), ValidationError);
  assert.throws(() => assertSafeStoragePath('/abs/path.png'), ValidationError);
});

test('Validation: alumni submission rejects invalid year, registration no, and LinkedIn URL', () => {
  const deptId = '11111111-1111-4111-8111-111111111101';
  const valid = validateAlumniSubmission({
    department_id: deptId,
    registration_number: 'r16cs042',
    degree: 'B.Tech CSE',
    graduation_year: 2020,
    linkedin_url: 'https://www.linkedin.com/in/aarav-nair',
    skills: ['PostgreSQL', 'Supabase'],
  });
  assert.equal(valid.registration_number, 'R16CS042');
  assert.equal(valid.profile_visibility, 'alumni_and_students');

  assert.throws(
    () =>
      validateAlumniSubmission({
        department_id: deptId,
        registration_number: 'R16CS042',
        degree: 'B.Tech',
        graduation_year: 2099,
      }),
    ValidationError,
  );

  assert.throws(
    () =>
      validateAlumniSubmission({
        department_id: deptId,
        registration_number: 'R16CS042',
        degree: 'B.Tech',
        graduation_year: 2020,
        linkedin_url: 'https://evil.example.com/in/fake',
      }),
    ValidationError,
  );
});

test('Validation: event date range, registration deadline, capacity, and jobs deadline', () => {
  const start = new Date(Date.now() + 7 * 86400_000).toISOString();
  const end = new Date(Date.now() + 8 * 86400_000).toISOString();
  const deadline = new Date(Date.now() + 6 * 86400_000).toISOString();

  const ev = validateEventInput({
    title: 'REVA Tech Summit',
    description: 'Annual technical summit for alumni and students.',
    event_type: 'seminar',
    location: 'Auditorium',
    event_mode: 'hybrid',
    start_date: start,
    end_date: end,
    registration_deadline: deadline,
    capacity: 150,
  });
  assert.equal(ev.capacity, 150);

  // end_date <= start_date must fail
  assert.throws(
    () =>
      validateEventInput({
        title: 'Bad Event',
        description: 'Invalid date range test case.',
        location: 'Campus',
        start_date: end,
        end_date: start,
        registration_deadline: deadline,
      }),
    ValidationError,
  );

  // registration_deadline > start_date must fail
  assert.throws(
    () =>
      validateEventInput({
        title: 'Bad Deadline Event',
        description: 'Invalid registration deadline test case.',
        location: 'Campus',
        start_date: start,
        end_date: end,
        registration_deadline: end,
      }),
    ValidationError,
  );

  // Past job application deadline must fail
  assert.throws(
    () =>
      validateJobPostInput({
        company_name: 'CloudScale',
        job_title: 'Backend Engineer',
        job_description: 'Detailed description of backend engineering role.',
        location: 'Bengaluru',
        employment_type: 'full_time',
        application_deadline: new Date(Date.now() - 3600_000).toISOString(),
      }),
    ValidationError,
  );

  // Department & announcement validation
  const dept = validateDepartmentInput({ department_name: 'CSE', department_code: 'cse' });
  assert.equal(dept.department_code, 'CSE');

  assert.throws(
    () =>
      validateAnnouncementInput({
        title: 'Update',
        content: 'Announcement content body for testing.',
        published_at: end,
        expires_at: start,
      }),
    ValidationError,
  );
});

test('Validation: storage file constraints and database error mapping', () => {
  validateFileUpload({ mimeType: 'image/png', sizeBytes: 1024 * 500, fileName: 'avatar.png' }, 'avatar');
  assert.throws(
    () => validateFileUpload({ mimeType: 'image/gif', sizeBytes: 1000, fileName: 'avatar.gif' }, 'avatar'),
    ValidationError,
  );
  assert.throws(
    () => validateFileUpload({ mimeType: 'image/jpeg', sizeBytes: 3 * 1024 * 1024, fileName: 'big.jpg' }, 'avatar'),
    ValidationError,
  );

  validateFileUpload({ mimeType: 'application/pdf', sizeBytes: 1024 * 1024, fileName: 'cv.pdf' }, 'resume');
  assert.throws(
    () => validateFileUpload({ mimeType: 'application/x-msdownload', sizeBytes: 1000, fileName: 'bad.exe' }, 'resume'),
    ValidationError,
  );

  assert.equal(mapDatabaseError({ code: '23505', message: 'duplicate' }).status, 409);
  assert.equal(mapDatabaseError({ code: '42501', message: 'denied' }).status, 403);
  assert.equal(mapDatabaseError({ code: 'P0002', message: 'missing' }).status, 404);
  assert.equal(mapDatabaseError({ code: '22023', message: 'Event capacity reached' }).status, 422);
});

test('SQL Migrations: all 12 numbered migrations exist, enforce RLS, and have safe SECURITY DEFINER', () => {
  const expectedMigrations = [
    '001_initial_schema.sql',
    '002_auth_and_roles.sql',
    '003_alumni_management.sql',
    '004_events.sql',
    '005_jobs.sql',
    '006_mentorship.sql',
    '007_announcements_and_logs.sql',
    '008_rls_policies.sql',
    '009_indexes.sql',
    '010_functions_and_triggers.sql',
    '011_storage_policies.sql',
    '012_views_and_statistics.sql',
  ];

  const actualFiles = fs.readdirSync(MIGRATIONS_DIR).sort();
  assert.deepEqual(actualFiles, expectedMigrations);

  const combinedSql = actualFiles
    .map((f) => fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'))
    .join('\n');

  const requiredTables = [
    'profiles',
    'user_roles',
    'departments',
    'alumni_profiles',
    'events',
    'event_registrations',
    'job_posts',
    'job_applications',
    'mentorship_requests',
    'announcements',
    'audit_logs',
  ];

  for (const tbl of requiredTables) {
    assert.match(combinedSql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`));
    assert.match(
      combinedSql,
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY;`),
      `RLS not enabled on public.${tbl}`,
    );
  }

  // Ensure no unrestricted permissive policies exist
  assert.equal(/\bUSING\s*\(\s*true\s*\)/i.test(combinedSql), false, 'Found unsafe USING (true) policy');
  assert.equal(/\bWITH CHECK\s*\(\s*true\s*\)/i.test(combinedSql), false, 'Found unsafe WITH CHECK (true) policy');

  // Verify every SECURITY DEFINER function (excluding SQL comments) defines SET search_path
  const sqlWithoutComments = combinedSql.replace(/--.*$/gm, '');
  const secDefBlocks = sqlWithoutComments.split(/\bSECURITY\s+DEFINER\b/i).slice(1);
  assert.ok(secDefBlocks.length >= 10, 'Expected SECURITY DEFINER functions');
  for (const block of secDefBlocks) {
    const header = block.slice(0, 120);
    assert.match(header, /SET search_path\s*=/i, `SECURITY DEFINER missing SET search_path near: ${header}`);
  }
});

test('Edge Functions & Config: JWT verification, CORS, and zero hardcoded secrets', () => {
  const configToml = fs.readFileSync(path.join(ROOT_DIR, 'supabase', 'config.toml'), 'utf8');
  assert.match(configToml, /\[functions\.admin-management\]\s+verify_jwt = true/);
  assert.match(configToml, /\[functions\.alumni-verification\]\s+verify_jwt = true/);
  assert.match(configToml, /\[functions\.notification-service\]\s+verify_jwt = true/);

  const fnFiles = [
    path.join(FUNCTIONS_DIR, 'admin-management', 'index.ts'),
    path.join(FUNCTIONS_DIR, 'alumni-verification', 'index.ts'),
    path.join(FUNCTIONS_DIR, 'notification-service', 'index.ts'),
    path.join(FUNCTIONS_DIR, '_shared', 'auth.ts'),
  ];

  for (const file of fnFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/eyJhbGciOiJIUzI1NiIs/.test(content), false, `Potential hardcoded JWT in ${file}`);
    assert.equal(/service_role/i.test(content) && /"eyJ/.test(content), false);
  }
});
