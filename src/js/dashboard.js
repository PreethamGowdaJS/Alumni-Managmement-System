import { getActiveAnnouncements } from '../../backend/services/announcementService.mjs';
import { getApprovedAlumniDirectory } from '../../backend/services/alumniService.mjs';
import { getPublishedEvents } from '../../backend/services/eventService.mjs';
import { getApprovedJobListings } from '../../backend/services/jobService.mjs';
import { authState } from './auth.js';
import { invokeEdgeFunction, supabase } from './supabaseClient.js';
import {
  badge,
  clearEl,
  el,
  formatDate,
  formatLabel,
  renderEmpty,
  renderError,
  renderLoading,
} from './utils.js';

function createStatCard(title, value, subtitle) {
  return el('div', { className: 'card' }, [
    el('h3', { text: title }),
    el('h1', { text: String(value) }),
    el('p', { text: subtitle }),
  ]);
}

export async function loadDashboard() {
  if (!supabase || !authState.user) return;

  const statsContainer = document.getElementById('dashboardStatsContainer');
  const recentAlumniEl = document.getElementById('dashboardRecentAlumni');
  const upcomingEventsEl = document.getElementById('dashboardUpcomingEvents');
  const recentJobsEl = document.getElementById('dashboardRecentJobs');
  const announcementsEl = document.getElementById('dashboardAnnouncements');

  document.getElementById('dashboardSubtitle').textContent =
    `Welcome back, ${authState.profile?.full_name ?? authState.user.email} (${formatLabel(authState.role)}).`;

  renderLoading(statsContainer, 'Loading dashboard metrics...');
  renderLoading(recentAlumniEl, 'Loading recent alumni...');
  renderLoading(upcomingEventsEl, 'Loading upcoming events...');
  renderLoading(recentJobsEl, 'Loading recent jobs...');
  renderLoading(announcementsEl, 'Loading announcements...');

  const [alumniRes, eventsRes, jobsRes, announcementsRes] = await Promise.all([
    getApprovedAlumniDirectory(supabase, { limit: 5, offset: 0 }),
    getPublishedEvents(supabase, { upcomingOnly: true, limit: 5, offset: 0 }),
    getApprovedJobListings(supabase, { limit: 5, offset: 0 }),
    getActiveAnnouncements(supabase, { limit: 4, offset: 0 }),
  ]);

  // Statistics cards — admin uses protected Edge Function; others only see authorized counts
  clearEl(statsContainer);
  if (authState.role === 'admin') {
    const { data: adminStats, error: statsErr } = await invokeEdgeFunction('admin-management', {
      body: { action: 'dashboard_stats' },
    });
    if (statsErr) {
      renderError(statsContainer, statsErr);
    } else {
      statsContainer.append(
        createStatCard('Total Registered Users', adminStats.users.total, 'All authenticated accounts'),
        createStatCard('Approved Alumni', adminStats.alumni_verifications.approved, 'Verified directory profiles'),
        createStatCard('Total Students', adminStats.users.students, 'Accounts with student role'),
        createStatCard('Published Events', adminStats.events.published, 'Active published events'),
        createStatCard('Active Jobs', adminStats.jobs.active_approved, 'Approved non-expired openings'),
        createStatCard(
          'Pending Verifications',
          adminStats.alumni_verifications.pending,
          'Awaiting admin review',
        ),
      );
    }
  } else {
    const [alumniCountRes, eventsCountRes, jobsCountRes] = await Promise.all([
      supabase.from('approved_alumni_directory').select('alumni_id', { count: 'exact', head: true }),
      supabase.from('published_events_summary').select('id', { count: 'exact', head: true }).eq('status', 'published'),
      supabase.from('active_job_listings').select('id', { count: 'exact', head: true }),
    ]);

    statsContainer.append(
      createStatCard('Approved Alumni', alumniCountRes.count ?? 0, 'Verified graduates in directory'),
      createStatCard('Published Events', eventsCountRes.count ?? 0, 'University & alumni events'),
      createStatCard('Active Job Openings', jobsCountRes.count ?? 0, 'Approved career opportunities'),
    );
  }

  // Recent Alumni
  if (alumniRes.error) {
    renderError(recentAlumniEl, alumniRes.error);
  } else if (!alumniRes.data || alumniRes.data.length === 0) {
    renderEmpty(recentAlumniEl, 'No approved alumni yet', 'Verified alumni will appear here.');
  } else {
    clearEl(recentAlumniEl);
    recentAlumniEl.appendChild(
      el(
        'div',
        { className: 'item-list' },
        alumniRes.data.map((item) =>
          el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('strong', { text: item.full_name }),
              badge(item.department_code, 'info'),
            ]),
            el('div', { className: 'item-meta' }, [
              el('span', { text: `${item.job_title ?? 'Alumni'} @ ${item.current_company ?? 'REVA Network'}` }),
              el('span', { text: `Batch ${item.graduation_year}` }),
            ]),
          ]),
        ),
      ),
    );
  }

  // Upcoming Events
  if (eventsRes.error) {
    renderError(upcomingEventsEl, eventsRes.error);
  } else if (!eventsRes.data?.items || eventsRes.data.items.length === 0) {
    renderEmpty(upcomingEventsEl, 'No upcoming events', 'Check back for newly published university events.');
  } else {
    clearEl(upcomingEventsEl);
    upcomingEventsEl.appendChild(
      el(
        'div',
        { className: 'item-list' },
        eventsRes.data.items.map((ev) =>
          el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('strong', { text: ev.title }),
              badge(ev.event_mode, 'info'),
            ]),
            el('div', { className: 'item-meta' }, [
              el('span', { text: `📅 ${formatDate(ev.start_date)}` }),
              el('span', { text: `📍 ${ev.location}` }),
            ]),
          ]),
        ),
      ),
    );
  }

  // Recent Jobs
  if (jobsRes.error) {
    renderError(recentJobsEl, jobsRes.error);
  } else if (!jobsRes.data || jobsRes.data.length === 0) {
    renderEmpty(recentJobsEl, 'No active job opportunities', 'Approved alumni job openings will appear here.');
  } else {
    clearEl(recentJobsEl);
    recentJobsEl.appendChild(
      el(
        'div',
        { className: 'item-list' },
        jobsRes.data.map((job) =>
          el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('strong', { text: job.job_title }),
              badge(job.employment_type, 'info'),
            ]),
            el('div', { className: 'item-meta' }, [
              el('span', { text: job.company_name }),
              el('span', { text: job.location }),
              el('span', { text: `Deadline: ${formatDate(job.application_deadline)}` }),
            ]),
          ]),
        ),
      ),
    );
  }

  // Announcements
  if (announcementsRes.error) {
    renderError(announcementsEl, announcementsRes.error);
  } else if (!announcementsRes.data?.items || announcementsRes.data.items.length === 0) {
    renderEmpty(announcementsEl, 'No active announcements');
  } else {
    clearEl(announcementsEl);
    announcementsEl.appendChild(
      el(
        'div',
        { className: 'item-list' },
        announcementsRes.data.items.map((ann) =>
          el('div', { className: 'item-card' }, [
            el('div', { className: 'item-card-head' }, [
              el('strong', { text: ann.title }),
              badge(ann.announcement_type, 'info'),
            ]),
            el('p', { className: 'form-hint', text: ann.content }),
          ]),
        ),
      ),
    );
  }
}

export function initDashboardHandlers(navigateTo) {
  document.getElementById('refreshDashboardBtn').addEventListener('click', loadDashboard);
  document.querySelectorAll('[data-nav-target]').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.navTarget));
  });
}
