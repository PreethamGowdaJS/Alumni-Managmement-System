import {
  closeJob,
  createJobPosting,
  getUserApplications,
  searchJobs,
  submitJobApplication,
} from '../../backend/services/jobService.mjs';
import { uploadResume } from '../../backend/services/storageService.mjs';
import { ALLOWED_EMPLOYMENT_TYPES } from '../../backend/validation/validators.mjs';
import { authState, isVerifiedAlumniUser } from './auth.js';
import { supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  closeModal,
  el,
  formatDate,
  formatDateTime,
  openModal,
  parseSkillsInput,
  renderBanner,
  renderEmpty,
  renderError,
  renderLoading,
  safeExternalUrl,
  showToast,
  statusVariant,
  toDatetimeLocalValue,
} from './utils.js';

let activeJobsTab = 'listings';

function openJobApplyModal(job) {
  const feedbackEl = el('div');
  const appUrl = safeExternalUrl(job.application_url);

  const resumeInput = el('input', {
    type: 'file',
    id: 'applyResumeFile',
    accept: '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const coverInput = el('textarea', {
    id: 'applyCoverLetter',
    rows: 4,
    maxlength: 4000,
    placeholder: 'Briefly highlight your relevant skills and experience...',
  });

  const form = el('form', { className: 'stacked-form', novalidate: true }, [
    feedbackEl,
    el('div', { className: 'detail-list' }, [
      el('div', { className: 'detail-row' }, [el('strong', { text: 'Company' }), el('span', { text: job.company_name })]),
      el('div', { className: 'detail-row' }, [el('strong', { text: 'Location' }), el('span', { text: job.location })]),
      el('div', { className: 'detail-row' }, [
        el('strong', { text: 'Deadline' }),
        el('span', { text: formatDateTime(job.application_deadline) }),
      ]),
      el('div', { className: 'detail-row' }, [el('strong', { text: 'Description' }), el('p', { text: job.job_description })]),
      appUrl
        ? el('div', { className: 'detail-row' }, [
            el('strong', { text: 'External Link' }),
            el('a', { href: appUrl, target: '_blank', rel: 'noopener noreferrer', text: appUrl }),
          ])
        : null,
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'applyResumeFile', text: 'Resume (Optional — PDF/DOC/DOCX, max 5 MB, private bucket)' }),
      resumeInput,
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'applyCoverLetter', text: 'Cover Letter' }),
      coverInput,
    ]),
    el('button', { type: 'submit', className: 'btn btn-primary', text: 'Submit Application' }),
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEl(feedbackEl);

    let resumePath = null;
    const file = resumeInput.files?.[0];
    if (file) {
      const uploadRes = await uploadResume(supabase, {
        jobId: job.id,
        fileBody: file,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
      if (uploadRes.error) {
        renderBanner(feedbackEl, 'error', uploadRes.error.message);
        return;
      }
      resumePath = uploadRes.data.path;
    }

    const { error } = await submitJobApplication(supabase, {
      jobId: job.id,
      resumePath,
      coverLetter: coverInput.value,
    });

    if (error) {
      renderBanner(feedbackEl, 'error', error.message);
      return;
    }

    closeModal();
    showToast('Application submitted successfully.', 'success');
    if (activeJobsTab === 'applications') {
      await loadJobsSection();
    }
  });

  openModal(`Apply — ${job.job_title}`, form);
}

function openCreateJobModal() {
  const feedbackEl = el('div');
  const defaultDeadline = toDatetimeLocalValue(new Date(Date.now() + 30 * 86400_000).toISOString());

  const typeSelect = el(
    'select',
    { id: 'jobCreateType', required: true },
    ALLOWED_EMPLOYMENT_TYPES.map((t) => el('option', { value: t, text: t.replace(/_/g, ' ') })),
  );

  const form = el('form', { className: 'stacked-form', novalidate: true }, [
    feedbackEl,
    el('div', {
      className: 'alert alert-info',
      text:
        authState.role === 'admin'
          ? 'Job postings submitted by non-admins start as Pending; admins can approve them in the Admin Console.'
          : 'Your job posting will be queued as Pending for administrator review before becoming visible.',
    }),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'jobCreateCompany', text: 'Company Name *' }),
        el('input', { type: 'text', id: 'jobCreateCompany', required: true }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'jobCreateTitle', text: 'Job Title *' }),
        el('input', { type: 'text', id: 'jobCreateTitle', required: true }),
      ]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'jobCreateLocation', text: 'Location *' }),
        el('input', { type: 'text', id: 'jobCreateLocation', required: true }),
      ]),
      el('div', { className: 'form-group' }, [el('label', { for: 'jobCreateType', text: 'Employment Type *' }), typeSelect]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'jobCreateExp', text: 'Experience Required' }),
        el('input', { type: 'text', id: 'jobCreateExp', placeholder: 'e.g. 0-2 years' }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'jobCreateSalary', text: 'Salary Range' }),
        el('input', { type: 'text', id: 'jobCreateSalary', placeholder: 'e.g. INR 8 - 12 LPA' }),
      ]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'jobCreateDeadline', text: 'Application Deadline *' }),
        el('input', { type: 'datetime-local', id: 'jobCreateDeadline', value: defaultDeadline, required: true }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'jobCreateUrl', text: 'External Application URL' }),
        el('input', { type: 'url', id: 'jobCreateUrl', placeholder: 'https://company.com/careers/123' }),
      ]),
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'jobCreateSkills', text: 'Required Skills (comma-separated)' }),
      el('input', { type: 'text', id: 'jobCreateSkills', placeholder: 'PostgreSQL, JavaScript, Docker' }),
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'jobCreateDesc', text: 'Job Description * (min 20 chars)' }),
      el('textarea', { id: 'jobCreateDesc', rows: 4, required: true }),
    ]),
    el('button', { type: 'submit', className: 'btn btn-primary', text: 'Submit Job Posting' }),
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEl(feedbackEl);

    const deadlineInput = document.getElementById('jobCreateDeadline').value;
    const payload = {
      company_name: document.getElementById('jobCreateCompany').value,
      job_title: document.getElementById('jobCreateTitle').value,
      location: document.getElementById('jobCreateLocation').value,
      employment_type: typeSelect.value,
      experience_required: document.getElementById('jobCreateExp').value,
      salary_range: document.getElementById('jobCreateSalary').value,
      application_deadline: deadlineInput ? new Date(deadlineInput).toISOString() : '',
      application_url: document.getElementById('jobCreateUrl').value,
      skills_required: parseSkillsInput(document.getElementById('jobCreateSkills').value),
      job_description: document.getElementById('jobCreateDesc').value,
    };

    const { error } = await createJobPosting(supabase, payload);
    if (error) {
      renderBanner(feedbackEl, 'error', error.message);
      return;
    }

    closeModal();
    showToast('Job posting submitted for moderation.', 'success');
    await loadJobsSection();
  });

  openModal('Post Job Opportunity', form);
}

export async function loadJobsSection() {
  if (!supabase || !authState.user) return;

  const canPost = isVerifiedAlumniUser();
  document.getElementById('openPostJobBtn').hidden = !canPost;
  document.getElementById('myPostedJobsTab').hidden = !canPost;
  document.getElementById('jobsFilterBar').hidden = activeJobsTab !== 'listings';

  const container = document.getElementById('jobsContentContainer');
  renderLoading(container, 'Loading career opportunities...');

  if (activeJobsTab === 'listings') {
    const search = document.getElementById('jobsSearchInput').value.trim() || null;
    const company = document.getElementById('jobsCompanyFilter').value.trim() || null;
    const location = document.getElementById('jobsLocationFilter').value.trim() || null;
    const employmentType = document.getElementById('jobsTypeFilter').value || null;

    const { data, error } = await searchJobs(supabase, {
      search,
      company,
      location,
      employmentType,
      limit: 30,
      offset: 0,
    });

    if (error) {
      renderError(container, error);
      return;
    }

    if (!data || data.length === 0) {
      renderEmpty(container, 'No active job postings found', 'Try adjusting filters or check back soon.');
      return;
    }

    clearEl(container);
    container.appendChild(
      el(
        'div',
        { className: 'item-list' },
        data.map((job) => {
          const externalHref = safeExternalUrl(job.application_url);
          const isOwnPost = job.posted_by === authState.user.id;

          return el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('div', {}, [
                el('div', { className: 'item-card-title', text: `${job.job_title} — ${job.company_name}` }),
                el('p', { className: 'form-hint', text: job.job_description }),
              ]),
              badge(job.employment_type, 'info'),
            ]),
            el('div', { className: 'item-meta' }, [
              el('span', { text: `📍 ${job.location}` }),
              job.experience_required ? el('span', { text: `💼 ${job.experience_required}` }) : null,
              job.salary_range ? el('span', { text: `💰 ${job.salary_range}` }) : null,
              el('span', { text: `⏳ Deadline: ${formatDate(job.application_deadline)}` }),
              el('span', { text: `Posted by: ${job.poster_name ?? 'Verified Alumni'}` }),
            ]),
            Array.isArray(job.skills_required) && job.skills_required.length
              ? el(
                  'div',
                  { className: 'skills-row' },
                  job.skills_required.map((s) => el('span', { className: 'skill-chip', text: s })),
                )
              : null,
            el('div', { className: 'actions-cell' }, [
              isOwnPost
                ? el('span', { className: 'form-hint', text: 'Your job posting' })
                : el('button', {
                    type: 'button',
                    className: 'btn btn-primary btn-sm',
                    text: 'Apply Now',
                    onClick: () => openJobApplyModal(job),
                  }),
              externalHref
                ? el('a', {
                    href: externalHref,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    className: 'btn btn-secondary btn-sm',
                    text: 'External Portal ↗',
                  })
                : null,
            ]),
          ]);
        }),
      ),
    );
    return;
  }

  if (activeJobsTab === 'applications') {
    const { data, error } = await getUserApplications(supabase);
    if (error) {
      renderError(container, error);
      return;
    }
    if (!data || data.length === 0) {
      renderEmpty(container, 'No job applications submitted yet');
      return;
    }

    const table = el('table', {}, [
      el('thead', {}, [
        el('tr', {}, [
          el('th', { text: 'Role & Company' }),
          el('th', { text: 'Location' }),
          el('th', { text: 'Application Status' }),
          el('th', { text: 'Applied On' }),
        ]),
      ]),
      el(
        'tbody',
        {},
        data.map((app) =>
          el('tr', {}, [
            el('td', {
              text: `${app.job_posts?.job_title ?? 'Role'} — ${app.job_posts?.company_name ?? 'Company'}`,
            }),
            el('td', { text: app.job_posts?.location ?? '—' }),
            el('td', {}, [badge(app.application_status, statusVariant(app.application_status))]),
            el('td', { text: formatDate(app.applied_at) }),
          ]),
        ),
      ),
    ]);

    clearEl(container);
    container.appendChild(el('div', { className: 'table-responsive' }, [table]));
    return;
  }

  if (activeJobsTab === 'my-posts') {
    const { data, error } = await supabase
      .from('job_posts')
      .select('*')
      .eq('posted_by', authState.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      renderError(container, error);
      return;
    }
    if (!data || data.length === 0) {
      renderEmpty(container, 'You have not posted any job opportunities yet');
      return;
    }

    clearEl(container);
    container.appendChild(
      el(
        'div',
        { className: 'item-list' },
        data.map((job) =>
          el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('strong', { text: `${job.job_title} — ${job.company_name}` }),
              badge(job.status, statusVariant(job.status)),
            ]),
            job.rejection_reason
              ? el('p', { className: 'alert alert-error', text: `Rejection reason: ${job.rejection_reason}` })
              : null,
            el('div', { className: 'item-meta' }, [
              el('span', { text: `Deadline: ${formatDate(job.application_deadline)}` }),
              el('span', { text: `Location: ${job.location}` }),
            ]),
            job.status !== 'closed' && job.status !== 'rejected'
              ? el('div', { className: 'actions-cell' }, [
                  el('button', {
                    type: 'button',
                    className: 'btn btn-secondary btn-sm',
                    text: 'Close Posting',
                    onClick: async () => {
                      const res = await closeJob(supabase, job.id);
                      if (res.error) {
                        showToast(res.error.message, 'error');
                        return;
                      }
                      showToast('Job posting closed.', 'info');
                      await loadJobsSection();
                    },
                  }),
                ])
              : null,
          ]),
        ),
      ),
    );
  }
}

export function initJobsHandlers() {
  document.getElementById('openPostJobBtn').addEventListener('click', openCreateJobModal);
  document.getElementById('jobsSearchBtn').addEventListener('click', loadJobsSection);
  document.getElementById('jobsResetBtn').addEventListener('click', () => {
    document.getElementById('jobsSearchInput').value = '';
    document.getElementById('jobsCompanyFilter').value = '';
    document.getElementById('jobsLocationFilter').value = '';
    document.getElementById('jobsTypeFilter').value = '';
    loadJobsSection();
  });

  document.querySelectorAll('[data-jobs-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeJobsTab = btn.dataset.jobsTab;
      document.querySelectorAll('[data-jobs-tab]').forEach((b) => {
        b.classList.toggle('active', b.dataset.jobsTab === activeJobsTab);
      });
      loadJobsSection();
    });
  });
}
