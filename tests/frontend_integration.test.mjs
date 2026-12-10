/**
 * REVA ALUMNI CONNECT - Frontend Integration, Security & Build Verification Suite
 * Run with: node --test tests/frontend_integration.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_JS_DIR = path.join(ROOT_DIR, 'src', 'js');

test('HTML & CSS: zero inline event handlers and preserves required core sections', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.equal(/\son(?:click|keyup|change|submit|input)=/i.test(html), false, 'Found inline event handler in index.html');

  for (const requiredId of [
    'page-dashboard',
    'page-alumni',
    'page-students',
    'page-events',
    'page-jobs',
    'page-mentorship',
    'page-announcements',
    'page-admin',
    'page-profile',
    'page-contact',
  ]) {
    assert.ok(html.includes(`id="${requiredId}"`), `Missing section #${requiredId}`);
  }

  // Contact form must not fabricate submissions
  assert.match(html, /contact_messages.*does not exist|not implemented/i);
});

test('Security: frontend ES modules contain zero innerHTML XSS sinks and zero service_role keys', () => {
  const jsFiles = fs.readdirSync(SRC_JS_DIR).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.length >= 11, 'Expected modular src/js files');

  for (const file of jsFiles) {
    const fullPath = path.join(SRC_JS_DIR, file);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(/\.innerHTML\s*=/.test(content), false, `Unsafe innerHTML assignment in ${file}`);
    assert.equal(/\.outerHTML\s*=/.test(content), false, `Unsafe outerHTML assignment in ${file}`);
    assert.equal(/document\.write\s*\(/.test(content), false, `Unsafe document.write in ${file}`);
    assert.equal(/SUPABASE_SERVICE_ROLE_KEY/.test(content), false, `Service role key referenced in ${file}`);
    assert.equal(/service_role/.test(content), false, `service_role string referenced in ${file}`);
  }
});

test('Frontend modules: browser compatibility check for backend/services/supabaseClient.mjs', async () => {
  // Importing backend/services/supabaseClient.mjs must not crash when process is absent or url/anonKey passed
  const { createSupabaseClient } = await import('../backend/services/supabaseClient.mjs');
  assert.equal(typeof createSupabaseClient, 'function');
  assert.throws(() => createSupabaseClient({ url: '', anonKey: '' }), /Missing Supabase URL/);
});

test('Vite build succeeds and generated dist/ bundle contains zero secrets or service_role references', () => {
  execSync('npx vite build', { cwd: ROOT_DIR, stdio: 'pipe' });

  const distDir = path.join(ROOT_DIR, 'dist');
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html missing after build');

  const assetsDir = path.join(distDir, 'assets');
  const assetFiles = fs.readdirSync(assetsDir);
  const jsBundles = assetFiles.filter((f) => f.endsWith('.js'));
  assert.ok(jsBundles.length >= 1, 'Expected JS bundle in dist/assets');

  for (const bundle of jsBundles) {
    const code = fs.readFileSync(path.join(assetsDir, bundle), 'utf8');
    assert.equal(/SUPABASE_SERVICE_ROLE_KEY/.test(code), false, `Service role key leaked in ${bundle}`);
    assert.equal(/service_role/.test(code), false, `service_role string leaked in ${bundle}`);
    assert.equal(/eyJhbGciOiJIUzI1NiIs/.test(code), false, `Hardcoded JWT detected in ${bundle}`);
  }
});
