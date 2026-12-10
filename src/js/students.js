import { authState } from './auth.js';
import { supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  el,
  formatDate,
  renderBanner,
  renderEmpty,
  renderError,
  renderLoading,
} from './utils.js';

export async function loadStudentsDirectory() {
  if (!supabase || !authState.user) return;

  const noticeEl = document.getElementById('studentsPrivacyNotice');
  const container = document.getElementById('studentsTableContainer');
  renderLoading(container, 'Loading permitted student profiles...');

  if (authState.role === 'admin') {
    renderBanner(
      noticeEl,
      'info',
      'Administrator access: Viewing accounts with the student role from profiles and user_roles.',
    );
  } else {
    renderBanner(
      noticeEl,
      'info',
      'Privacy protection active: PostgreSQL Row Level Security restricts private student records (email/phone) to each account owner and university administrators.',
    );
  }

  const search = document.getElementById('studentSearchInput').value.trim().toLowerCase();

  // Query user_roles joined with profiles via the explicit user_id foreign key
  const { data, error } = await supabase
    .from('user_roles')
    .select('user_id, role, created_at, profiles!user_roles_user_id_fkey(id, full_name, email, city, country, bio, created_at)')
    .eq('role', 'student')
    .order('created_at', { ascending: false });

  if (error) {
    renderError(container, error);
    return;
  }

  const rows = (data ?? [])
    .map((item) => ({
      role: item.role,
      ...(item.profiles ?? {}),
    }))
    .filter((p) => p.id)
    .filter((p) => {
      if (!search) return true;
      return (
        (p.full_name ?? '').toLowerCase().includes(search) ||
        (p.city ?? '').toLowerCase().includes(search) ||
        (p.email ?? '').toLowerCase().includes(search) ||
        (p.bio ?? '').toLowerCase().includes(search)
      );
    });

  if (rows.length === 0) {
    renderEmpty(
      container,
      'No permitted student records available',
      authState.role === 'admin'
        ? 'No student accounts matched your filter.'
        : 'Only your own student profile is accessible under RLS.',
    );
    return;
  }

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Full Name' }),
        el('th', { text: 'Role' }),
        el('th', { text: 'Email' }),
        el('th', { text: 'Location' }),
        el('th', { text: 'Bio' }),
        el('th', { text: 'Joined' }),
      ]),
    ]),
    el(
      'tbody',
      {},
      rows.map((row) =>
        el('tr', {}, [
          el('td', { text: row.full_name }),
          el('td', {}, [badge(row.role, 'info')]),
          el('td', { text: row.email ?? 'Protected' }),
          el('td', { text: [row.city, row.country].filter(Boolean).join(', ') || '—' }),
          el('td', { text: row.bio ?? '—' }),
          el('td', { text: formatDate(row.created_at) }),
        ]),
      ),
    ),
  ]);

  clearEl(container);
  container.appendChild(table);
}

export function initStudentsHandlers() {
  document.getElementById('studentSearchBtn').addEventListener('click', loadStudentsDirectory);
  document.getElementById('studentRefreshBtn').addEventListener('click', loadStudentsDirectory);
}
