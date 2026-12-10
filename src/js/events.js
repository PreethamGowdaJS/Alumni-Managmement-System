import {
  cancelEventRegistration,
  getPublishedEvents,
  registerForEvent,
} from '../../backend/services/eventService.mjs';
import { authState } from './auth.js';
import { supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  el,
  formatDateTime,
  openModal,
  renderEmpty,
  renderError,
  renderLoading,
  safeExternalUrl,
  showToast,
  statusVariant,
} from './utils.js';

function showEventDetailModal(ev, userRegStatus) {
  const meetHref = safeExternalUrl(ev.meeting_url);
  const seatsText =
    ev.capacity === null || ev.capacity === undefined
      ? 'Unlimited'
      : `${ev.remaining_seats ?? ev.capacity} / ${ev.capacity} available`;

  const body = el('div', { className: 'detail-list' }, [
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Title' }), el('span', { text: ev.title })]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Type & Mode' }), el('span', { text: `${ev.event_type} (${ev.event_mode})` })]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Status' }), badge(ev.status, statusVariant(ev.status))]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Location' }), el('span', { text: ev.location })]),
    meetHref
      ? el('div', { className: 'detail-row' }, [
          el('strong', { text: 'Meeting Link' }),
          el('a', { href: meetHref, target: '_blank', rel: 'noopener noreferrer', text: meetHref }),
        ])
      : null,
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Starts' }), el('span', { text: formatDateTime(ev.start_date) })]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Ends' }), el('span', { text: formatDateTime(ev.end_date) })]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Reg. Deadline' }),
      el('span', { text: formatDateTime(ev.registration_deadline) }),
    ]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Capacity' }), el('span', { text: seatsText })]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Organizer' }), el('span', { text: ev.organizer_name ?? 'REVA University' })]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Your Registration' }),
      userRegStatus ? badge(userRegStatus, statusVariant(userRegStatus)) : el('span', { text: 'Not registered' }),
    ]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Description' }), el('p', { text: ev.description })]),
  ]);

  openModal('Event Details', body);
}

export async function loadEvents() {
  if (!supabase || !authState.user) return;

  const container = document.getElementById('eventsListContainer');
  renderLoading(container, 'Loading university events...');

  const upcomingOnly = document.getElementById('eventsUpcomingOnly').checked;
  const search = document.getElementById('eventsSearchInput').value.trim().toLowerCase();
  const modeFilter = document.getElementById('eventsModeFilter').value;

  const [eventsRes, regsRes] = await Promise.all([
    getPublishedEvents(supabase, { upcomingOnly, limit: 50, offset: 0 }),
    supabase
      .from('event_registrations')
      .select('event_id, registration_status')
      .eq('user_id', authState.user.id),
  ]);

  if (eventsRes.error) {
    renderError(container, eventsRes.error);
    return;
  }

  const regMap = new Map();
  for (const r of regsRes.data ?? []) {
    regMap.set(r.event_id, r.registration_status);
  }

  const items = (eventsRes.data?.items ?? []).filter((ev) => {
    if (modeFilter && ev.event_mode !== modeFilter) return false;
    if (!search) return true;
    return (
      (ev.title ?? '').toLowerCase().includes(search) ||
      (ev.location ?? '').toLowerCase().includes(search) ||
      (ev.event_type ?? '').toLowerCase().includes(search) ||
      (ev.description ?? '').toLowerCase().includes(search)
    );
  });

  if (items.length === 0) {
    renderEmpty(container, 'No events found', 'No published events match your current filters.');
    return;
  }

  const listEl = el(
    'div',
    { className: 'item-list' },
    items.map((ev) => {
      const regStatus = regMap.get(ev.id) ?? null;
      const isRegistered = regStatus === 'registered';
      const isAttended = regStatus === 'attended';
      const deadlinePassed = new Date(ev.registration_deadline) < new Date();
      const isFull = ev.capacity !== null && (ev.remaining_seats ?? 0) <= 0;
      const canRegister = ev.status === 'published' && !deadlinePassed && !isFull && !isRegistered && !isAttended;

      const seatLabel =
        ev.capacity === null || ev.capacity === undefined
          ? `${ev.registered_count ?? 0} registered (Open capacity)`
          : `${ev.remaining_seats ?? 0} of ${ev.capacity} seats left`;

      const actionButtons = [
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          text: 'Details',
          onClick: () => showEventDetailModal(ev, regStatus),
        }),
      ];

      if (isRegistered) {
        actionButtons.push(
          el('button', {
            type: 'button',
            className: 'btn btn-danger btn-sm',
            text: 'Cancel Registration',
            onClick: async (e) => {
              e.currentTarget.disabled = true;
              const { error } = await cancelEventRegistration(supabase, ev.id);
              if (error) {
                showToast(error.message, 'error');
                e.currentTarget.disabled = false;
                return;
              }
              showToast('Event registration cancelled.', 'info');
              await loadEvents();
            },
          }),
        );
      } else if (!isAttended) {
        actionButtons.push(
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: deadlinePassed ? 'Deadline Passed' : isFull ? 'Event Full' : 'Register',
            disabled: !canRegister,
            onClick: async (e) => {
              e.currentTarget.disabled = true;
              const { error } = await registerForEvent(supabase, ev.id);
              if (error) {
                showToast(error.message, 'error');
                e.currentTarget.disabled = false;
                return;
              }
              showToast('Registered for event!', 'success');
              await loadEvents();
            },
          }),
        );
      }

      return el('div', { className: 'item-card' }, [
        el('div', { className: 'item-card-head' }, [
          el('div', {}, [
            el('div', { className: 'item-card-title', text: ev.title }),
            el('p', { className: 'form-hint', text: ev.description }),
          ]),
          el('div', { className: 'actions-cell' }, [
            badge(ev.event_mode, 'info'),
            badge(ev.status, statusVariant(ev.status)),
            regStatus ? badge(regStatus, statusVariant(regStatus)) : null,
          ]),
        ]),
        el('div', { className: 'item-meta' }, [
          el('span', { text: `📅 ${formatDateTime(ev.start_date)}` }),
          el('span', { text: `⏳ Deadline: ${formatDateTime(ev.registration_deadline)}` }),
          el('span', { text: `📍 ${ev.location}` }),
          el('span', { text: `👥 ${seatLabel}` }),
        ]),
        el('div', { className: 'actions-cell' }, actionButtons),
      ]);
    }),
  );

  clearEl(container);
  container.appendChild(listEl);
}

export function initEventsHandlers() {
  document.getElementById('eventsRefreshBtn').addEventListener('click', loadEvents);
  document.getElementById('eventsUpcomingOnly').addEventListener('change', loadEvents);
  document.getElementById('eventsModeFilter').addEventListener('change', loadEvents);
  document.getElementById('eventsSearchInput').addEventListener('input', loadEvents);
}
