import { listDepartments } from '../../backend/services/adminService.mjs';
import {
  searchAlumni,
  submitAlumniRegistration,
  updateAlumniProfile,
} from '../../backend/services/alumniService.mjs';
import { ALLOWED_VISIBILITY } from '../../backend/validation/validators.mjs';
import { authState, refreshAuthContext } from './auth.js';
import { supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  closeModal,
  el,
  openModal,
  parseSkillsInput,
  renderBanner,
  renderEmpty,
  renderError,
  renderLoading,
  safeExternalUrl,
  showToast,
  statusVariant,
} from './utils.js';

const PAGE_SIZE = 10;
let currentPage = 0;
let departmentsCache = [];

async function ensureDepartments() {
  if (!supabase) return [];
  const { data, error } = await listDepartments(supabase);
  if (!error && Array.isArray(data)) {
    departmentsCache = data;
    const filterSelect = document.getElementById('alumniDeptFilter');
    if (filterSelect) {
      const prev = filterSelect.value;
      clearEl(filterSelect);
      filterSelect.appendChild(el('option', { value: '', text: 'All Departments' }));
      data.forEach((d) => {
        filterSelect.appendChild(
          el('option', { value: d.id, text: `${d.department_code} — ${d.department_name}` }),
        );
      });
      filterSelect.value = prev;
    }
  }
  return departmentsCache;
}

function renderMyAlumniStatus() {
  const banner = document.getElementById('myAlumniStatusBanner');
  clearEl(banner);
  const ap = authState.alumniProfile;
  if (!ap) return;

  const statusText = `Your Alumni Registration (${ap.registration_number}, ${ap.degree}) status: ${ap.verification_status.toUpperCase()}`;
  const detail =
    ap.verification_status === 'rejected' && ap.rejection_reason
      ? ` — Reason: ${ap.rejection_reason}`
      : ap.verification_status === 'pending'
        ? ' — Pending administrator verification before appearing in the verified directory.'
        : ' — Verified alumnus profile active.';

  const type =
    ap.verification_status === 'approved'
      ? 'success'
      : ap.verification_status === 'rejected'
        ? 'error'
        : 'info';
  renderBanner(banner, type, `${statusText}${detail}`);
}

function showAlumniDetailsModal(item) {
  const linkedinHref = safeExternalUrl(item.linkedin_url);
  const portfolioHref = safeExternalUrl(item.portfolio_url);

  const body = el('div', { className: 'detail-list' }, [
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Full Name' }), el('span', { text: item.full_name })]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Department' }),
      el('span', { text: `${item.department_name} (${item.department_code})` }),
    ]),
    el('div', { className: 'detail-row' }, [el('strong', { text: 'Degree' }), el('span', { text: item.degree })]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Graduation Year' }),
      el('span', { text: String(item.graduation_year) }),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Company' }),
      el('span', { text: item.current_company ?? 'Not specified' }),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Job Title' }),
      el('span', { text: item.job_title ?? 'Not specified' }),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Industry' }),
      el('span', { text: item.industry ?? 'Not specified' }),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Location' }),
      el('span', { text: [item.city, item.country].filter(Boolean).join(', ') || 'Not specified' }),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Skills' }),
      el(
        'div',
        { className: 'skills-row' },
        Array.isArray(item.skills) && item.skills.length
          ? item.skills.map((s) => el('span', { className: 'skill-chip', text: s }))
          : [el('span', { text: 'None listed' })],
      ),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Experience' }),
      el('span', { text: item.professional_experience ?? 'Not provided' }),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'LinkedIn' }),
      linkedinHref
        ? el('a', { href: linkedinHref, target: '_blank', rel: 'noopener noreferrer', text: linkedinHref })
        : el('span', { text: 'Not provided' }),
    ]),
    el('div', { className: 'detail-row' }, [
      el('strong', { text: 'Portfolio' }),
      portfolioHref
        ? el('a', { href: portfolioHref, target: '_blank', rel: 'noopener noreferrer', text: portfolioHref })
        : el('span', { text: 'Not provided' }),
    ]),
    el('p', {
      className: 'form-hint',
      text: 'Private contact details (email & phone) are intentionally hidden by database privacy policies.',
    }),
  ]);

  openModal(`Alumni Profile — ${item.full_name}`, body);
}

async function openAlumniRegistrationModal() {
  const depts = await ensureDepartments();
  const existing = authState.alumniProfile;
  const feedbackEl = el('div');

  const resolvedEmail = authState.profile?.email || authState.user?.email || '';
  const resolvedFullName =
    authState.profile?.full_name ||
    authState.user?.user_metadata?.full_name ||
    (resolvedEmail ? resolvedEmail.split('@')[0] : '');

  const deptSelect = el(
    'select',
    { id: 'regAlumniDept', required: true },
    depts.map((d) =>
      el('option', {
        value: d.id,
        text: `${d.department_code} — ${d.department_name}`,
        selected: existing?.department_id === d.id,
      }),
    ),
  );

  const visibilitySelect = el(
    'select',
    { id: 'regAlumniVisibility' },
    ALLOWED_VISIBILITY.map((v) =>
      el('option', {
        value: v,
        text: v.replace(/_/g, ' '),
        selected: (existing?.profile_visibility ?? 'alumni_and_students') === v,
      }),
    ),
  );

  const form = el('form', { className: 'stacked-form', novalidate: true }, [
    feedbackEl,
    existing
      ? el('div', { className: 'alert alert-info' }, [
          el('span', { text: 'Current Verification Status: ' }),
          badge(existing.verification_status, statusVariant(existing.verification_status)),
          el('span', { text: ' (Only administrators can modify verification status.)' }),
        ])
      : el('div', {
          className: 'alert alert-info',
          text: 'New alumni submissions start as Pending until verified by an administrator.',
        }),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { text: 'Full Name (From Profile)' }),
        el('input', { type: 'text', value: resolvedFullName, disabled: true }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { text: 'Email (From Auth Account)' }),
        el('input', { type: 'email', value: resolvedEmail, disabled: true }),
      ]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [el('label', { for: 'regAlumniDept', text: 'Department *' }), deptSelect]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniRegNo', text: 'University Registration Number *' }),
        el('input', {
          type: 'text',
          id: 'regAlumniRegNo',
          value: existing?.registration_number ?? '',
          placeholder: 'e.g. R16CS042',
          required: true,
        }),
      ]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniDegree', text: 'Degree *' }),
        el('input', {
          type: 'text',
          id: 'regAlumniDegree',
          value: existing?.degree ?? '',
          placeholder: 'B.Tech in Computer Science',
          required: true,
        }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniGradYear', text: 'Graduation Year *' }),
        el('input', {
          type: 'number',
          id: 'regAlumniGradYear',
          value: existing?.graduation_year ?? '',
          min: 1950,
          max: new Date().getUTCFullYear() + 1,
          required: true,
        }),
      ]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniCompany', text: 'Current Company' }),
        el('input', { type: 'text', id: 'regAlumniCompany', value: existing?.current_company ?? '' }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniJobTitle', text: 'Job Title' }),
        el('input', { type: 'text', id: 'regAlumniJobTitle', value: existing?.job_title ?? '' }),
      ]),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniIndustry', text: 'Industry' }),
        el('input', { type: 'text', id: 'regAlumniIndustry', value: existing?.industry ?? '' }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniVisibility', text: 'Directory Visibility' }),
        visibilitySelect,
      ]),
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'regAlumniSkills', text: 'Skills (comma-separated, max 30)' }),
      el('input', {
        type: 'text',
        id: 'regAlumniSkills',
        value: Array.isArray(existing?.skills) ? existing.skills.join(', ') : '',
        placeholder: 'PostgreSQL, JavaScript, Cloud Architecture',
      }),
    ]),
    el('div', { className: 'form-row' }, [
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniLinkedin', text: 'LinkedIn URL (https://linkedin.com/...)' }),
        el('input', { type: 'url', id: 'regAlumniLinkedin', value: existing?.linkedin_url ?? '' }),
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { for: 'regAlumniPortfolio', text: 'Portfolio URL' }),
        el('input', { type: 'url', id: 'regAlumniPortfolio', value: existing?.portfolio_url ?? '' }),
      ]),
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { for: 'regAlumniExp', text: 'Professional Experience' }),
      el('textarea', {
        id: 'regAlumniExp',
        rows: 3,
        text: existing?.professional_experience ?? '',
      }),
    ]),
    el('button', {
      type: 'submit',
      className: 'btn btn-primary',
      text: existing ? 'Update My Alumni Profile' : 'Submit Alumni Verification Request',
    }),
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEl(feedbackEl);

    const payload = {
      department_id: deptSelect.value,
      registration_number: document.getElementById('regAlumniRegNo').value,
      degree: document.getElementById('regAlumniDegree').value,
      graduation_year: Number(document.getElementById('regAlumniGradYear').value),
      current_company: document.getElementById('regAlumniCompany').value,
      job_title: document.getElementById('regAlumniJobTitle').value,
      industry: document.getElementById('regAlumniIndustry').value,
      skills: parseSkillsInput(document.getElementById('regAlumniSkills').value),
      linkedin_url: document.getElementById('regAlumniLinkedin').value,
      portfolio_url: document.getElementById('regAlumniPortfolio').value,
      professional_experience: document.getElementById('regAlumniExp').value,
      profile_visibility: visibilitySelect.value,
    };

    const res = existing
      ? await updateAlumniProfile(supabase, payload)
      : await submitAlumniRegistration(supabase, payload);

    if (res.error) {
      renderBanner(feedbackEl, 'error', res.error.message);
      return;
    }

    await refreshAuthContext();
    renderMyAlumniStatus();
    closeModal();
    showToast(
      existing ? 'Alumni profile updated.' : 'Alumni verification request submitted (status: pending).',
      'success',
    );
    await loadAlumniDirectory();
  });

  openModal(existing ? 'My Alumni Record' : 'Alumni Verification Registration', form);
}

export async function loadAlumniDirectory() {
  if (!supabase || !authState.user) return;

  await ensureDepartments();
  renderMyAlumniStatus();

  const container = document.getElementById('alumniTableContainer');
  renderLoading(container, 'Searching approved alumni directory...');

  const search = document.getElementById('alumniSearchInput').value.trim() || null;
  const departmentId = document.getElementById('alumniDeptFilter').value || null;
  const yearVal = document.getElementById('alumniYearFilter').value;
  const graduationYear = yearVal ? Number(yearVal) : null;
  const company = document.getElementById('alumniCompanyFilter').value.trim() || null;
  const city = document.getElementById('alumniCityFilter').value.trim() || null;

  const { data, error } = await searchAlumni(supabase, {
    search,
    departmentId,
    graduationYear,
    company,
    city,
    limit: PAGE_SIZE,
    offset: currentPage * PAGE_SIZE,
  });

  if (error) {
    renderError(container, error);
    return;
  }

  document.getElementById('alumniPageInfo').textContent = `Page ${currentPage + 1}`;
  document.getElementById('alumniPrevBtn').disabled = currentPage === 0;
  document.getElementById('alumniNextBtn').disabled = !data || data.length < PAGE_SIZE;

  if (!data || data.length === 0) {
    renderEmpty(
      container,
      'No verified alumni match your filters',
      'Try clearing filters or check back after pending alumni verifications are approved.',
    );
    return;
  }

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Name' }),
        el('th', { text: 'Department' }),
        el('th', { text: 'Batch' }),
        el('th', { text: 'Company & Role' }),
        el('th', { text: 'City' }),
        el('th', { text: 'Actions' }),
      ]),
    ]),
    el(
      'tbody',
      {},
      data.map((row) =>
        el('tr', {}, [
          el('td', { text: row.full_name }),
          el('td', { text: `${row.department_code}` }),
          el('td', { text: String(row.graduation_year) }),
          el('td', { text: [row.job_title, row.current_company].filter(Boolean).join(' @ ') || '—' }),
          el('td', { text: row.city ?? '—' }),
          el('td', { className: 'actions-cell' }, [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              text: 'View Profile',
              onClick: () => showAlumniDetailsModal(row),
            }),
          ]),
        ]),
      ),
    ),
  ]);

  clearEl(container);
  container.appendChild(table);
}

export function initAlumniHandlers() {
  document.getElementById('openAlumniFormBtn').addEventListener('click', openAlumniRegistrationModal);
  document.getElementById('alumniFilterBtn').addEventListener('click', () => {
    currentPage = 0;
    loadAlumniDirectory();
  });
  document.getElementById('alumniResetFilterBtn').addEventListener('click', () => {
    document.getElementById('alumniSearchInput').value = '';
    document.getElementById('alumniDeptFilter').value = '';
    document.getElementById('alumniYearFilter').value = '';
    document.getElementById('alumniCompanyFilter').value = '';
    document.getElementById('alumniCityFilter').value = '';
    currentPage = 0;
    loadAlumniDirectory();
  });
  document.getElementById('alumniPrevBtn').addEventListener('click', () => {
    if (currentPage > 0) {
      currentPage -= 1;
      loadAlumniDirectory();
    }
  });
  document.getElementById('alumniNextBtn').addEventListener('click', () => {
    currentPage += 1;
    loadAlumniDirectory();
  });
}