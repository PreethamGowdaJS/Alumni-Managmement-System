import { getActiveAnnouncements } from '../../backend/services/announcementService.mjs';
import { authState } from './auth.js';
import { supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  el,
  formatDate,
  formatDateTime,
  renderEmpty,
  renderError,
  renderLoading,
} from './utils.js';

export async function loadAnnouncements() {
  if (!supabase || !authState.user) return;

  const container = document.getElementById('announcementsContainer');
  renderLoading(container, 'Loading university announcements...');

  const { data, error } = await getActiveAnnouncements(supabase, { limit: 30, offset: 0 });
  if (error) {
    renderError(container, error);
    return;
  }

  const items = data?.items ?? [];
  if (items.length === 0) {
    renderEmpty(container, 'No active announcements', 'Published university announcements appear here.');
    return;
  }

  clearEl(container);
  container.appendChild(
    el(
      'div',
      { className: 'item-list' },
      items.map((ann) =>
        el('div', { className: 'item-card' }, [
          el('div', { className: 'item-card-head' }, [
            el('div', { className: 'item-card-title', text: ann.title }),
            badge(ann.announcement_type, ann.announcement_type === 'urgent' ? 'danger' : 'info'),
          ]),
          el('p', { text: ann.content }),
          el('div', { className: 'item-meta' }, [
            el('span', { text: `Published: ${formatDateTime(ann.published_at ?? ann.created_at)}` }),
            ann.expires_at ? el('span', { text: `Expires: ${formatDate(ann.expires_at)}` }) : null,
          ]),
        ]),
      ),
    ),
  );
}

export function initAnnouncementsHandlers() {
  document.getElementById('announcementsRefreshBtn').addEventListener('click', loadAnnouncements);
}
