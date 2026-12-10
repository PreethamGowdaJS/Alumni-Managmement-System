import {
  createDepartment,
  deleteDepartment,
  listDepartments,
} from '../../backend/services/adminService.mjs';
import {
  createAnnouncement,
  deleteAnnouncement,
  publishAnnouncement,
} from '../../backend/services/announcementService.mjs';
import {
  createEvent,
  deleteEvent,
  getEventParticipants,
  updateEvent,
} from '../../backend/services/eventService.mjs';
import {
  ALLOWED_ANNOUNCEMENT_TYPES,
  ALLOWED_EVENT_MODES,
  ALLOWED_EVENT_STATUSES,
  ALLOWED_EVENT_TYPES,
  ALLOWED_ROLES,
} from '../../backend/validation/validators.mjs';
import { authState } from './auth.js';
import { invokeEdgeFunction, supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  closeModal,
  el,
  formatDate,
  formatDateTime,
  openModal,
  renderBanner,
  renderEmpty,
  renderError,
  renderLoading,
  showToast,
  statusVariant,
  toDatetimeLocalValue,
} from './utils.js';

let activeAdminTab = 'verifications';

async function renderVerificationsTab(container) {
  renderLoading(container, 'Loading alumni verification queue via Edge Function...');

  const [pendingRes, allRes] = await Promise.all([
    invokeEdgeFunction('alumni-verification', { method: 'GET' }),
    supabase
      .from('alumni_profiles')
      .select(
        'id, user_id, registration_number, degree, graduation_year, current_company, verification_status, verified_at, profiles!alumni_profiles_user_id_fkey(full_name, email), departments(department_code)',
      )
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (pendingRes.error) {
    renderError(container, pendingRes.error);
    return;
  }

  const pending = pendingRes.data ?? [];
  const allAlumni = allRes.data ?? [];

  clearEl(container);
  container.appendChild(el('h2', { text: `Pending Alumni Verifications (${pending.length})` }));

  if (pending.length === 0) {
    const emptyBox = el('div');
    renderEmpty(emptyBox, 'No pending alumni verification requests');
    container.appendChild(emptyBox);
  } else {
    container.appendChild(
      el(
        'div',
        { className: 'item-list' },
        pending.map((item) => {
          const reasonInput = el('input', {
            type: 'text',
            placeholder: 'Rejection reason (required if rejecting, min 5 chars)',
          });

          return el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('div', {}, [
                el('div', {
                  className: 'item-card-title',
                  text: `${item.profiles?.full_name ?? 'Applicant'} (${item.registration_number})`,
                }),
                el('p', {
                  className: 'form-hint',
                  text: `${item.profiles?.email ?? ''} • ${item.departments?.department_code ?? ''} • ${item.degree} (${item.graduation_year})`,
                }),
              ]),
              badge(item.verification_status, statusVariant(item.verification_status)),
            ]),
            el('div', { className: 'item-meta' }, [
              el('span', { text: `Company: ${item.current_company ?? '—'}` }),
              el('span', { text: `Title: ${item.job_title ?? '—'}` }),
              el('span', { text: `Submitted: ${formatDate(item.created_at)}` }),
            ]),
            el('div', { className: 'form-group' }, [reasonInput]),
            el('div', { className: 'actions-cell' }, [
              el('button', {
                type: 'button',
                className: 'btn btn-success btn-sm',
                text: 'Approve Alumni',
                onClick: async () => {
                  const res = await invokeEdgeFunction('alumni-verification', {
                    body: { alumni_profile_id: item.id, decision: 'approved' },
                  });
                  if (res.error) return showToast(res.error.message, 'error');
                  showToast('Alumni approved and role updated!', 'success');
                  await renderVerificationsTab(container);
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Reject',
                onClick: async () => {
                  const res = await invokeEdgeFunction('alumni-verification', {
                    body: {
                      alumni_profile_id: item.id,
                      decision: 'rejected',
                      rejection_reason: reasonInput.value,
                    },
                  });
                  if (res.error) return showToast(res.error.message, 'error');
                  showToast('Alumni application rejected.', 'info');
                  await renderVerificationsTab(container);
                },
              }),
            ]),
          ]);
        }),
      ),
    );
  }

  container.appendChild(el('h2', { text: 'All Alumni Records', style: 'margin-top: 24px;' }));
  if (allAlumni.length === 0) {
    container.appendChild(el('p', { className: 'form-hint', text: 'No alumni submissions found.' }));
    return;
  }

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Name' }),
        el('th', { text: 'Reg No' }),
        el('th', { text: 'Dept / Year' }),
        el('th', { text: 'Company' }),
        el('th', { text: 'Status' }),
      ]),
    ]),
    el(
      'tbody',
      {},
      allAlumni.map((a) =>
        el('tr', {}, [
          el('td', { text: a.profiles?.full_name ?? a.user_id }),
          el('td', { text: a.registration_number }),
          el('td', { text: `${a.departments?.department_code ?? ''} • ${a.graduation_year}` }),
          el('td', { text: a.current_company ?? '—' }),
          el('td', {}, [badge(a.verification_status, statusVariant(a.verification_status))]),
        ]),
      ),
    ),
  ]);
  container.appendChild(el('div', { className: 'table-responsive' }, [table]));
}

async function renderJobModerationTab(container) {
  renderLoading(container, 'Loading job postings for moderation...');

  const { data, error } = await supabase
    .from('job_posts')
    .select('*, profiles!job_posts_posted_by_fkey(full_name, email)')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    renderError(container, error);
    return;
  }

  clearEl(container);
  container.appendChild(
    el('div', { className: 'section-head' }, [
      el('h2', { text: `Job Moderation (${data?.length ?? 0})` }),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        text: 'Close Expired Approved Jobs',
        onClick: async () => {
          const res = await invokeEdgeFunction('admin-management', {
            body: { action: 'close_expired_jobs' },
          });
          if (res.error) return showToast(res.error.message, 'error');
          showToast(`Closed ${res.data?.closed_count ?? 0} expired job(s).`, 'info');
          await renderJobModerationTab(container);
        },
      }),
    ]),
  );

  if (!data || data.length === 0) {
    const box = el('div');
    renderEmpty(box, 'No job postings submitted yet');
    container.appendChild(box);
    return;
  }

  container.appendChild(
    el(
      'div',
      { className: 'item-list' },
      data.map((job) => {
        const reasonInput = el('input', {
          type: 'text',
          placeholder: 'Rejection reason (required if rejecting, min 5 chars)',
        });

        return el('div', { className: 'item-card' }, [
          el('div', { className: 'item-card-head' }, [
            el('div', {}, [
              el('div', { className: 'item-card-title', text: `${job.job_title} — ${job.company_name}` }),
              el('p', {
                className: 'form-hint',
                text: `Posted by ${job.profiles?.full_name ?? job.posted_by} • Deadline: ${formatDate(job.application_deadline)}`,
              }),
            ]),
            badge(job.status, statusVariant(job.status)),
          ]),
          el('p', { text: job.job_description }),
          job.status === 'pending' ? el('div', { className: 'form-group' }, [reasonInput]) : null,
          el('div', { className: 'actions-cell' }, [
            job.status !== 'approved'
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-success btn-sm',
                  text: 'Approve',
                  onClick: async () => {
                    const res = await invokeEdgeFunction('admin-management', {
                      body: { action: 'moderate_job', job_id: job.id, decision: 'approved' },
                    });
                    if (res.error) return showToast(res.error.message, 'error');
                    showToast('Job approved.', 'success');
                    await renderJobModerationTab(container);
                  },
                })
              : null,
            job.status === 'pending'
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-danger btn-sm',
                  text: 'Reject',
                  onClick: async () => {
                    const res = await invokeEdgeFunction('admin-management', {
                      body: {
                        action: 'moderate_job',
                        job_id: job.id,
                        decision: 'rejected',
                        rejection_reason: reasonInput.value,
                      },
                    });
                    if (res.error) return showToast(res.error.message, 'error');
                    showToast('Job rejected.', 'info');
                    await renderJobModerationTab(container);
                  },
                })
              : null,
            job.status === 'approved'
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-secondary btn-sm',
                  text: 'Close',
                  onClick: async () => {
                    const res = await invokeEdgeFunction('admin-management', {
                      body: { action: 'moderate_job', job_id: job.id, decision: 'closed' },
                    });
                    if (res.error) return showToast(res.error.message, 'error');
                    showToast('Job closed.', 'info');
                    await renderJobModerationTab(container);
                  },
                })
              : null,
          ]),
        ]);
      }),
    ),
  );
}

function openEventEditorModal(existing, onSaved) {
  const feedbackEl = el('div');
  const nowPlus5 = new Date(Date.now() + 5 * 86400_000).toISOString();
  const nowPlus6 = new Date(Date.now() + 6 * 86400_000).toISOString();
  const nowPlus4 = new Date(Date.now() + 4 * 86400_000).toISOString();

  const typeSelect = el(
    'select',
    { id: 'evType' },
    ALLOWED_EVENT_TYPES.map((t) => el('option', { value: t, text: t, selected: existing?.event_type === t })),
  );
  const modeSelect = el(
    'select',
    { id: 'evMode' },
    ALLOWED_EVENT_MODES.map((m) => el('option', { value: m, text: m, selected: existing?.event_mode === m })),
  );
  const statusSelect = el(
    'select',
    { id: 'evStatus' },
    ALLOWED_EVENT_STATUSES.map((s) =>
      el('option', { value: s, text: s, selected: (existing?.status ?? 'published') === s }),
    ),
  );

  const form = el('form', { className: 'stacked-form', novalidate: true }, [
    feedbackEl,
    el('div', { className: 'form-group' }, [
      el('label', { for: 'evTitle', text: 'Title *' }),
      el('input', { type: 'text', id: 'evTitle', value: existing?.title ?? '', required: true }),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [el('label', { for: 'evType', text: 'Event Type' }), typeSelect]),
      el('div', { className: 'form-group' }, [el('label', { for: 'evMode', text: 'Mode' }), modeSelect]),
      el('div', { className: 'form-group' }, [el('label', { for: 'evStatus', text: 'Status' }), statusSelect]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'evLocation', text: 'Location / Venue *' }),
        el('input', { type: 'text', id: 'evLocation', value: existing?.location ?? '', required: true }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'evCapacity', text: 'Capacity (blank = unlimited)' }),
        el('input', { type: 'number', id: 'evCapacity', min: 1, value: existing?.capacity ?? '' }),
      ]),
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'evMeetUrl', text: 'Meeting URL (Optional)' }),
      el('input', { type: 'url', id: 'evMeetUrl', value: existing?.meeting_url ?? '' }),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'evStart', text: 'Start Date & Time *' }),
        el('input', {
          type: 'datetime-local',
          id: 'evStart',
          value: toDatetimeLocalValue(existing?.start_date ?? nowPlus5),
          required: true,
        }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'evEnd', text: 'End Date & Time *' }),
        el('input', {
          type: 'datetime-local',
          id: 'evEnd',
          value: toDatetimeLocalValue(existing?.end_date ?? nowPlus6),
          required: true,
        }),
      ]),
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'evDeadline', text: 'Registration Deadline *' }),
      el('input', {
        type: 'datetime-local',
        id: 'evDeadline',
        value: toDatetimeLocalValue(existing?.registration_deadline ?? nowPlus4),
        required: true,
      }),
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'evDesc', text: 'Description * (min 10 chars)' }),
      el('textarea', { id: 'evDesc', rows: 3, text: existing?.description ?? '', required: true }),
    ]),
    el('button', { type: 'submit', className: 'btn btn-primary', text: existing ? 'Save Event' : 'Create Event' }),
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEl(feedbackEl);

    const capVal = document.getElementById('evCapacity').value;
    const payload = {
      title: document.getElementById('evTitle').value,
      description: document.getElementById('evDesc').value,
      event_type: typeSelect.value,
      location: document.getElementById('evLocation').value,
      event_mode: modeSelect.value,
      meeting_url: document.getElementById('evMeetUrl').value,
      start_date: new Date(document.getElementById('evStart').value).toISOString(),
      end_date: new Date(document.getElementById('evEnd').value).toISOString(),
      registration_deadline: new Date(document.getElementById('evDeadline').value).toISOString(),
      capacity: capVal ? Number(capVal) : null,
      status: statusSelect.value,
    };

    const res = existing
      ? await updateEvent(supabase, existing.id, payload)
      : await createEvent(supabase, payload);

    if (res.error) {
      renderBanner(feedbackEl, 'error', res.error.message);
      return;
    }

    closeModal();
    showToast(existing ? 'Event updated.' : 'Event created.', 'success');
    onSaved();
  });

  openModal(existing ? `Edit Event — ${existing.title}` : 'Create Official Event', form);
}

async function openParticipantsModal(ev) {
  const wrapper = el('div');
  renderLoading(wrapper, 'Loading participants...');
  openModal(`Participants — ${ev.title}`, wrapper);

  const { data, error } = await getEventParticipants(supabase, ev.id);
  if (error) {
    renderError(wrapper, error);
    return;
  }

  if (!data || data.length === 0) {
    renderEmpty(wrapper, 'No participants registered for this event yet');
    return;
  }

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Participant' }),
        el('th', { text: 'Email' }),
        el('th', { text: 'Status' }),
        el('th', { text: 'Attendance' }),
      ]),
    ]),
    el(
      'tbody',
      {},
      data.map((p) =>
        el('tr', {}, [
          el('td', { text: p.full_name }),
          el('td', { text: p.email }),
          el('td', {}, [badge(p.registration_status, statusVariant(p.registration_status))]),
          el('td', { className: 'actions-cell' }, [
            p.registration_status !== 'cancelled'
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-success btn-sm',
                  text: 'Attended',
                  onClick: async () => {
                    const res = await invokeEdgeFunction('admin-management', {
                      body: {
                        action: 'record_attendance',
                        event_id: ev.id,
                        user_id: p.user_id,
                        attendance_status: 'attended',
                      },
                    });
                    if (res.error) return showToast(res.error.message, 'error');
                    showToast('Marked attended.', 'success');
                    openParticipantsModal(ev);
                  },
                })
              : null,
            p.registration_status !== 'cancelled'
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-secondary btn-sm',
                  text: 'No Show',
                  onClick: async () => {
                    const res = await invokeEdgeFunction('admin-management', {
                      body: {
                        action: 'record_attendance',
                        event_id: ev.id,
                        user_id: p.user_id,
                        attendance_status: 'no_show',
                      },
                    });
                    if (res.error) return showToast(res.error.message, 'error');
                    showToast('Marked no-show.', 'info');
                    openParticipantsModal(ev);
                  },
                })
              : null,
          ]),
        ]),
      ),
    ),
  ]);

  clearEl(wrapper);
  wrapper.appendChild(el('div', { className: 'table-responsive' }, [table]));
}

async function renderEventsAdminTab(container) {
  renderLoading(container, 'Loading all events...');

  const { data, error } = await supabase
    .from('events')
    .select('*')
    .order('start_date', { ascending: false });

  if (error) {
    renderError(container, error);
    return;
  }

  clearEl(container);
  container.appendChild(
    el('div', { className: 'section-head' }, [
      el('h2', { text: `Manage Events (${data?.length ?? 0})` }),
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: '+ Create Event',
        onClick: () => openEventEditorModal(null, () => renderEventsAdminTab(container)),
      }),
    ]),
  );

  if (!data || data.length === 0) {
    const box = el('div');
    renderEmpty(box, 'No events created yet');
    container.appendChild(box);
    return;
  }

  container.appendChild(
    el(
      'div',
      { className: 'item-list' },
      data.map((ev) =>
        el('div', { className: 'item-card' }, [
          el('div', { className: 'item-card-head' }, [
            el('div', {}, [
              el('div', { className: 'item-card-title', text: ev.title }),
              el('p', {
                className: 'form-hint',
                text: `${formatDateTime(ev.start_date)} • ${ev.location} (${ev.event_mode})`,
              }),
            ]),
            badge(ev.status, statusVariant(ev.status)),
          ]),
          el('div', { className: 'actions-cell' }, [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              text: 'Edit',
              onClick: () => openEventEditorModal(ev, () => renderEventsAdminTab(container)),
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              text: 'Participants & Attendance',
              onClick: () => openParticipantsModal(ev),
            }),
            ev.status !== 'cancelled'
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-danger btn-sm',
                  text: 'Cancel Event',
                  onClick: async () => {
                    const res = await updateEvent(supabase, ev.id, {
                      ...ev,
                      status: 'cancelled',
                    });
                    if (res.error) return showToast(res.error.message, 'error');
                    showToast('Event cancelled.', 'info');
                    await renderEventsAdminTab(container);
                  },
                })
              : null,
            el('button', {
              type: 'button',
              className: 'btn btn-danger btn-sm',
              text: 'Delete',
              onClick: async () => {
                const res = await deleteEvent(supabase, ev.id);
                if (res.error) return showToast(res.error.message, 'error');
                showToast('Event deleted.', 'info');
                await renderEventsAdminTab(container);
              },
            }),
          ]),
        ]),
      ),
    ),
  );
}

async function renderDepartmentsTab(container) {
  renderLoading(container, 'Loading departments...');
  const { data, error } = await listDepartments(supabase);
  if (error) {
    renderError(container, error);
    return;
  }

  const nameInput = el('input', { type: 'text', placeholder: 'Department Name (e.g. Artificial Intelligence)' });
  const codeInput = el('input', { type: 'text', placeholder: 'Code (e.g. AIML)' });
  const descInput = el('input', { type: 'text', placeholder: 'Description (optional)' });

  const form = el(
    'form',
    {
      className: 'filter-bar',
      style: 'margin-bottom: 18px;',
      onSubmit: async (e) => {
        e.preventDefault();
        const res = await createDepartment(supabase, {
          department_name: nameInput.value,
          department_code: codeInput.value,
          description: descInput.value,
        });
        if (res.error) return showToast(res.error.message, 'error');
        showToast('Department created.', 'success');
        await renderDepartmentsTab(container);
      },
    },
    [
      nameInput,
      codeInput,
      descInput,
      el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: '+ Add Department' }),
    ],
  );

  clearEl(container);
  container.appendChild(el('h2', { text: 'Manage Departments' }));
  container.appendChild(form);

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Code' }),
        el('th', { text: 'Department Name' }),
        el('th', { text: 'Description' }),
        el('th', { text: 'Action' }),
      ]),
    ]),
    el(
      'tbody',
      {},
      (data ?? []).map((d) =>
        el('tr', {}, [
          el('td', {}, [badge(d.department_code, 'info')]),
          el('td', { text: d.department_name }),
          el('td', { text: d.description ?? '—' }),
          el('td', {}, [
            el('button', {
              type: 'button',
              className: 'btn btn-danger btn-sm',
              text: 'Delete',
              onClick: async () => {
                const res = await deleteDepartment(supabase, d.id);
                if (res.error) return showToast(res.error.message, 'error');
                showToast('Department deleted.', 'info');
                await renderDepartmentsTab(container);
              },
            }),
          ]),
        ]),
      ),
    ),
  ]);

  container.appendChild(el('div', { className: 'table-responsive' }, [table]));
}

async function renderAnnouncementsAdminTab(container) {
  renderLoading(container, 'Loading announcements...');
  const { data, error } = await supabase
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    renderError(container, error);
    return;
  }

  const titleInput = el('input', { type: 'text', placeholder: 'Announcement Title *', required: true });
  const typeSelect = el(
    'select',
    {},
    ALLOWED_ANNOUNCEMENT_TYPES.map((t) => el('option', { value: t, text: t })),
  );
  const contentInput = el('textarea', { rows: 3, placeholder: 'Announcement content (min 10 chars)...', required: true });

  const form = el(
    'form',
    {
      className: 'stacked-form',
      style: 'margin-bottom: 20px;',
      onSubmit: async (e) => {
        e.preventDefault();
        const res = await createAnnouncement(supabase, {
          title: titleInput.value,
          content: contentInput.value,
          announcement_type: typeSelect.value,
          status: 'published',
          published_at: new Date().toISOString(),
        });
        if (res.error) return showToast(res.error.message, 'error');
        showToast('Announcement published!', 'success');
        await renderAnnouncementsAdminTab(container);
      },
    },
    [
      el('div', { className: 'form-row' }, [titleInput, typeSelect]),
      contentInput,
      el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Publish Announcement' }),
    ],
  );

  clearEl(container);
  container.appendChild(el('h2', { text: 'Manage Announcements' }));
  container.appendChild(form);

  if (!data || data.length === 0) {
    const box = el('div');
    renderEmpty(box, 'No announcements yet');
    container.appendChild(box);
    return;
  }

  container.appendChild(
    el(
      'div',
      { className: 'item-list' },
      data.map((ann) =>
        el('div', { className: 'item-card' }, [
          el('div', { className: 'item-card-head' }, [
            el('div', { className: 'item-card-title', text: ann.title }),
            el('div', { className: 'actions-cell' }, [
              badge(ann.announcement_type, 'info'),
              badge(ann.status, statusVariant(ann.status)),
            ]),
          ]),
          el('p', { text: ann.content }),
          el('div', { className: 'actions-cell' }, [
            ann.status !== 'published'
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-success btn-sm',
                  text: 'Publish',
                  onClick: async () => {
                    const res = await publishAnnouncement(supabase, ann.id);
                    if (res.error) return showToast(res.error.message, 'error');
                    showToast('Announcement published.', 'success');
                    await renderAnnouncementsAdminTab(container);
                  },
                })
              : null,
            el('button', {
              type: 'button',
              className: 'btn btn-danger btn-sm',
              text: 'Delete',
              onClick: async () => {
                const res = await deleteAnnouncement(supabase, ann.id);
                if (res.error) return showToast(res.error.message, 'error');
                showToast('Announcement deleted.', 'info');
                await renderAnnouncementsAdminTab(container);
              },
            }),
          ]),
        ]),
      ),
    ),
  );
}

async function renderUsersRolesTab(container) {
  renderLoading(container, 'Loading user accounts and roles...');
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, created_at, user_roles!user_roles_user_id_fkey(role)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    renderError(container, error);
    return;
  }

  clearEl(container);
  container.appendChild(el('h2', { text: 'Users & Role Management' }));

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Name' }),
        el('th', { text: 'Email' }),
        el('th', { text: 'Current Role' }),
        el('th', { text: 'Assign Role (Edge Function)' }),
      ]),
    ]),
    el(
      'tbody',
      {},
      (data ?? []).map((u) => {
        const currentRole = Array.isArray(u.user_roles)
          ? u.user_roles[0]?.role ?? 'student'
          : u.user_roles?.role ?? 'student';

        const roleSelect = el(
          'select',
          {},
          ALLOWED_ROLES.map((r) => el('option', { value: r, text: r, selected: currentRole === r })),
        );

        return el('tr', {}, [
          el('td', { text: u.full_name }),
          el('td', { text: u.email }),
          el('td', {}, [badge(currentRole, statusVariant(currentRole === 'admin' ? 'approved' : 'pending'))]),
          el('td', { className: 'actions-cell' }, [
            roleSelect,
            el('button', {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              text: 'Save Role',
              onClick: async () => {
                const res = await invokeEdgeFunction('admin-management', {
                  body: {
                    action: 'assign_role',
                    target_user_id: u.id,
                    new_role: roleSelect.value,
                  },
                });
                if (res.error) return showToast(res.error.message, 'error');
                showToast(`Updated ${u.full_name} role to ${roleSelect.value}.`, 'success');
                await renderUsersRolesTab(container);
              },
            }),
          ]),
        ]);
      }),
    ),
  ]);

  container.appendChild(el('div', { className: 'table-responsive' }, [table]));
}

async function renderAuditLogsTab(container) {
  renderLoading(container, 'Loading immutable audit logs via Edge Function...');

  const { data, error } = await invokeEdgeFunction('admin-management', {
    body: { action: 'list_audit_logs', limit: 50, offset: 0 },
  });

  if (error) {
    renderError(container, error);
    return;
  }

  clearEl(container);
  container.appendChild(el('h2', { text: `Audit Trail (${data?.length ?? 0} recent entries)` }));

  if (!data || data.length === 0) {
    const box = el('div');
    renderEmpty(box, 'No audit log entries recorded yet');
    container.appendChild(box);
    return;
  }

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Timestamp' }),
        el('th', { text: 'Action' }),
        el('th', { text: 'Table' }),
        el('th', { text: 'Record ID' }),
        el('th', { text: 'Performed By' }),
      ]),
    ]),
    el(
      'tbody',
      {},
      data.map((log) =>
        el('tr', {}, [
          el('td', { text: formatDateTime(log.created_at) }),
          el('td', {}, [badge(log.action, 'info')]),
          el('td', { text: log.table_name }),
          el('td', { text: log.record_id ? `${log.record_id.slice(0, 8)}...` : '—' }),
          el('td', { text: log.performed_by ? `${log.performed_by.slice(0, 8)}...` : 'System' }),
        ]),
      ),
    ),
  ]);

  container.appendChild(el('div', { className: 'table-responsive' }, [table]));
}

export async function loadAdminSection() {
  if (!supabase || !authState.user) return;

  const container = document.getElementById('adminTabContainer');
  if (authState.role !== 'admin') {
    renderError(container, 'Administrator authorization required. Server RLS and Edge Functions block non-admin access.');
    return;
  }

  switch (activeAdminTab) {
    case 'verifications':
      await renderVerificationsTab(container);
      break;
    case 'jobs':
      await renderJobModerationTab(container);
      break;
    case 'events':
      await renderEventsAdminTab(container);
      break;
    case 'departments':
      await renderDepartmentsTab(container);
      break;
    case 'announcements':
      await renderAnnouncementsAdminTab(container);
      break;
    case 'users':
      await renderUsersRolesTab(container);
      break;
    case 'audit':
      await renderAuditLogsTab(container);
      break;
    default:
      await renderVerificationsTab(container);
  }
}

export function initAdminHandlers() {
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAdminTab = btn.dataset.adminTab;
      document.querySelectorAll('[data-admin-tab]').forEach((b) => {
        b.classList.toggle('active', b.dataset.adminTab === activeAdminTab);
      });
      loadAdminSection();
    });
  });
}
