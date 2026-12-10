import { searchAlumni } from '../../backend/services/alumniService.mjs';
import {
  acceptMentorshipRequest,
  cancelMentorshipRequest,
  completeMentorship,
  createMentorshipRequest,
  getIncomingRequests,
  getOutgoingRequests,
  rejectMentorshipRequest,
} from '../../backend/services/mentorshipService.mjs';
import { authState } from './auth.js';
import { supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  closeModal,
  el,
  formatDate,
  openModal,
  renderBanner,
  renderEmpty,
  renderError,
  renderLoading,
  showToast,
  statusVariant,
} from './utils.js';

let activeMentorshipTab = 'find';

function openRequestMentorshipModal(mentor) {
  const feedbackEl = el('div');
  const subjectInput = el('input', {
    type: 'text',
    id: 'mentorSubject',
    placeholder: 'e.g. Career guidance in Backend Systems',
    required: true,
  });
  const messageInput = el('textarea', {
    id: 'mentorMessage',
    rows: 4,
    placeholder: 'Introduce yourself and share what guidance you are seeking (min 10 chars)...',
    required: true,
  });

  const form = el('form', { className: 'stacked-form', novalidate: true }, [
    feedbackEl,
    el('p', {
      className: 'form-hint',
      text: `Sending private mentorship request to ${mentor.full_name} (${mentor.job_title ?? 'Alumni'} @ ${mentor.current_company ?? 'REVA Network'}).`,
    }),
    el('div', { className: 'form-group' }, [el('label', { for: 'mentorSubject', text: 'Subject *' }), subjectInput]),
    el('div', { className: 'form-group' }, [el('label', { for: 'mentorMessage', text: 'Message *' }), messageInput]),
    el('button', { type: 'submit', className: 'btn btn-primary', text: 'Send Mentorship Request' }),
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEl(feedbackEl);

    const { error } = await createMentorshipRequest(supabase, {
      alumniUserId: mentor.user_id,
      subject: subjectInput.value,
      message: messageInput.value,
    });

    if (error) {
      renderBanner(feedbackEl, 'error', error.message);
      return;
    }

    closeModal();
    showToast('Mentorship request sent!', 'success');
    activeMentorshipTab = 'outgoing';
    document.querySelectorAll('[data-mentorship-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mentorshipTab === 'outgoing');
    });
    await loadMentorshipSection();
  });

  openModal(`Request Mentorship — ${mentor.full_name}`, form);
}

async function resolveDirectoryNames(userIds) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();

  const { data } = await supabase
    .from('approved_alumni_directory')
    .select('user_id, full_name, current_company, job_title')
    .in('user_id', uniqueIds);

  const map = new Map();
  for (const row of data ?? []) {
    map.set(row.user_id, row);
  }
  return map;
}

export async function loadMentorshipSection() {
  if (!supabase || !authState.user) return;

  const container = document.getElementById('mentorshipContentContainer');
  renderLoading(container, 'Loading mentorship records...');

  if (activeMentorshipTab === 'find') {
    const { data, error } = await searchAlumni(supabase, { limit: 30, offset: 0 });
    if (error) {
      renderError(container, error);
      return;
    }

    const mentors = (data ?? []).filter((a) => a.user_id !== authState.user.id);
    if (mentors.length === 0) {
      renderEmpty(
        container,
        'No eligible alumni mentors available right now',
        'Verified non-private alumni appear here.',
      );
      return;
    }

    clearEl(container);
    container.appendChild(
      el(
        'div',
        { className: 'item-list' },
        mentors.map((mentor) =>
          el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('div', {}, [
                el('div', { className: 'item-card-title', text: mentor.full_name }),
                el('p', {
                  className: 'form-hint',
                  text: `${mentor.job_title ?? 'Alumnus'} @ ${mentor.current_company ?? 'Industry'} (${mentor.department_code} ${mentor.graduation_year})`,
                }),
              ]),
              el('button', {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                text: 'Request Mentorship',
                onClick: () => openRequestMentorshipModal(mentor),
              }),
            ]),
            Array.isArray(mentor.skills) && mentor.skills.length
              ? el(
                  'div',
                  { className: 'skills-row' },
                  mentor.skills.map((s) => el('span', { className: 'skill-chip', text: s })),
                )
              : null,
          ]),
        ),
      ),
    );
    return;
  }

  if (activeMentorshipTab === 'outgoing') {
    const { data, error } = await getOutgoingRequests(supabase);
    if (error) {
      renderError(container, error);
      return;
    }
    if (!data || data.length === 0) {
      renderEmpty(container, 'No outgoing mentorship requests', 'Find an alumnus mentor to start a conversation.');
      return;
    }

    const mentorMap = await resolveDirectoryNames(data.map((r) => r.alumni_id));

    clearEl(container);
    container.appendChild(
      el(
        'div',
        { className: 'item-list' },
        data.map((req) => {
          const mentor = mentorMap.get(req.alumni_id);
          const mentorName = mentor
            ? `${mentor.full_name} (${mentor.current_company ?? 'Alumni'})`
            : `Mentor (${req.alumni_id.slice(0, 8)}...)`;

          const actions = [];
          if (req.request_status === 'pending' || req.request_status === 'accepted') {
            actions.push(
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Cancel Request',
                onClick: async () => {
                  const res = await cancelMentorshipRequest(supabase, req.id);
                  if (res.error) return showToast(res.error.message, 'error');
                  showToast('Mentorship request cancelled.', 'info');
                  await loadMentorshipSection();
                },
              }),
            );
          }
          if (req.request_status === 'accepted') {
            actions.push(
              el('button', {
                type: 'button',
                className: 'btn btn-success btn-sm',
                text: 'Mark Completed',
                onClick: async () => {
                  const res = await completeMentorship(supabase, req.id);
                  if (res.error) return showToast(res.error.message, 'error');
                  showToast('Mentorship marked completed!', 'success');
                  await loadMentorshipSection();
                },
              }),
            );
          }

          return el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('div', {}, [
                el('div', { className: 'item-card-title', text: req.subject }),
                el('p', { className: 'form-hint', text: `To: ${mentorName} • ${formatDate(req.created_at)}` }),
              ]),
              badge(req.request_status, statusVariant(req.request_status)),
            ]),
            el('p', { text: req.message }),
            req.response_note
              ? el('p', { className: 'alert alert-info', text: `Mentor Note: ${req.response_note}` })
              : null,
            actions.length ? el('div', { className: 'actions-cell' }, actions) : null,
          ]);
        }),
      ),
    );
    return;
  }

  if (activeMentorshipTab === 'incoming') {
    const { data, error } = await getIncomingRequests(supabase);
    if (error) {
      renderError(container, error);
      return;
    }
    if (!data || data.length === 0) {
      renderEmpty(
        container,
        'No incoming mentorship requests',
        'Verified alumni receive private mentorship requests from students here.',
      );
      return;
    }

    clearEl(container);
    container.appendChild(
      el(
        'div',
        { className: 'item-list' },
        data.map((req) => {
          const noteInput = el('input', {
            type: 'text',
            placeholder: 'Optional response note...',
            value: req.response_note ?? '',
          });

          const actions = [];
          if (req.request_status === 'pending') {
            actions.push(
              el('button', {
                type: 'button',
                className: 'btn btn-success btn-sm',
                text: 'Accept',
                onClick: async () => {
                  const res = await acceptMentorshipRequest(supabase, req.id, noteInput.value);
                  if (res.error) return showToast(res.error.message, 'error');
                  showToast('Mentorship request accepted!', 'success');
                  await loadMentorshipSection();
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Reject',
                onClick: async () => {
                  const res = await rejectMentorshipRequest(supabase, req.id, noteInput.value);
                  if (res.error) return showToast(res.error.message, 'error');
                  showToast('Mentorship request rejected.', 'info');
                  await loadMentorshipSection();
                },
              }),
            );
          } else if (req.request_status === 'accepted') {
            actions.push(
              el('button', {
                type: 'button',
                className: 'btn btn-success btn-sm',
                text: 'Mark Completed',
                onClick: async () => {
                  const res = await completeMentorship(supabase, req.id, noteInput.value);
                  if (res.error) return showToast(res.error.message, 'error');
                  showToast('Mentorship marked completed.', 'success');
                  await loadMentorshipSection();
                },
              }),
            );
          }

          return el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('div', {}, [
                el('div', { className: 'item-card-title', text: req.subject }),
                el('p', {
                  className: 'form-hint',
                  text: `From Student ID: ${req.student_id.slice(0, 8)}... • ${formatDate(req.created_at)}`,
                }),
              ]),
              badge(req.request_status, statusVariant(req.request_status)),
            ]),
            el('p', { text: req.message }),
            actions.length ? el('div', { className: 'form-group' }, [noteInput]) : null,
            actions.length ? el('div', { className: 'actions-cell' }, actions) : null,
          ]);
        }),
      ),
    );
  }
}

export function initMentorshipHandlers() {
  document.querySelectorAll('[data-mentorship-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMentorshipTab = btn.dataset.mentorshipTab;
      document.querySelectorAll('[data-mentorship-tab]').forEach((b) => {
        b.classList.toggle('active', b.dataset.mentorshipTab === activeMentorshipTab);
      });
      loadMentorshipSection();
    });
  });
}
