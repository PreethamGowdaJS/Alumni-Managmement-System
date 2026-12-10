import { initAdminHandlers, loadAdminSection } from './admin.js';
import { initAlumniHandlers, loadAlumniDirectory } from './alumni.js';
import { initAnnouncementsHandlers, loadAnnouncements } from './announcements.js';
import {
  authState,
  initAuthUI,
  refreshAuthContext,
  renderProfilePage,
  setAuthStateListener,
} from './auth.js';
import { initDashboardHandlers, loadDashboard } from './dashboard.js';
import { initEventsHandlers, loadEvents } from './events.js';
import { initJobsHandlers, loadJobsSection } from './jobs.js';
import { initMentorshipHandlers, loadMentorshipSection } from './mentorship.js';
import { initStudentsHandlers, loadStudentsDirectory } from './students.js';
import { getConfigWarning, isSupabaseConfigured } from './supabaseClient.js';
import { closeModal, formatLabel } from './utils.js';

const PAGE_LOADERS = {
  dashboard: loadDashboard,
  alumni: loadAlumniDirectory,
  students: loadStudentsDirectory,
  events: loadEvents,
  jobs: loadJobsSection,
  mentorship: loadMentorshipSection,
  announcements: loadAnnouncements,
  admin: loadAdminSection,
  profile: renderProfilePage,
  contact: async () => {},
};

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  alumni: 'Alumni Directory',
  students: 'Students Directory',
  events: 'Events Management',
  jobs: 'Job Opportunities',
  mentorship: 'Mentorship Program',
  announcements: 'Announcements',
  admin: 'Admin Panel',
  profile: 'My Profile',
  contact: 'Contact Us',
};

let currentPage = 'dashboard';

function toggleMobileSidebar(open) {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  if (!sidebar || !backdrop) return;
  sidebar.classList.toggle('open', open);
  backdrop.hidden = !open;
}

export async function navigateTo(pageName) {
  if (!PAGE_LOADERS[pageName]) pageName = 'dashboard';
  if (pageName === 'admin' && authState.role !== 'admin') {
    pageName = 'dashboard';
  }

  currentPage = pageName;
  toggleMobileSidebar(false);

  document.querySelectorAll('.page').forEach((section) => {
    section.hidden = section.id !== `page-${pageName}`;
  });

  document.querySelectorAll('#sidebarNav .nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.page === pageName);
  });

  document.getElementById('topbarBreadcrumb').textContent = PAGE_TITLES[pageName] ?? 'Dashboard';

  await PAGE_LOADERS[pageName]();
}

function syncShellWithAuthState() {
  const authGate = document.getElementById('authGate');
  const appShell = document.getElementById('appShell');

  if (!isSupabaseConfigured || !authState.user || authState.isRecoveryMode) {
    authGate.hidden = false;
    appShell.hidden = true;
    return;
  }

  authGate.hidden = true;
  appShell.hidden = false;

  document.getElementById('sidebarUserName').textContent =
    authState.profile?.full_name ?? authState.user.email ?? 'Authenticated User';
  const roleBadge = document.getElementById('sidebarUserRole');
  roleBadge.textContent = formatLabel(authState.role);
  roleBadge.className = `badge ${authState.role === 'admin' ? 'badge-success' : 'badge-info'}`;

  document.getElementById('topbarUserEmail').textContent = authState.user.email ?? '';
  document.getElementById('adminNavLink').hidden = authState.role !== 'admin';

  navigateTo(currentPage);
}

async function bootstrapApp() {
  const warning = getConfigWarning();
  const configBanner = document.getElementById('globalConfigBanner');
  if (warning) {
    configBanner.textContent = warning;
    configBanner.hidden = false;
  }

  // Modal & Mobile Navigation listeners
  document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
  document.getElementById('modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  document.getElementById('mobileMenuBtn').addEventListener('click', () => toggleMobileSidebar(true));
  document.getElementById('closeSidebarBtn').addEventListener('click', () => toggleMobileSidebar(false));
  document.getElementById('sidebarBackdrop').addEventListener('click', () => toggleMobileSidebar(false));

  document.querySelectorAll('#sidebarNav .nav-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(link.dataset.page);
    });
  });

  // Prevent fake contact submission if triggered manually
  document.getElementById('contactForm').addEventListener('submit', (e) => {
    e.preventDefault();
  });

  initAuthUI();
  initDashboardHandlers(navigateTo);
  initAlumniHandlers();
  initStudentsHandlers();
  initEventsHandlers();
  initJobsHandlers();
  initMentorshipHandlers();
  initAnnouncementsHandlers();
  initAdminHandlers();

  setAuthStateListener(syncShellWithAuthState);

  if (isSupabaseConfigured) {
    await refreshAuthContext();
  }
  syncShellWithAuthState();
}

document.addEventListener('DOMContentLoaded', bootstrapApp);
