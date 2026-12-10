import {
  getAuthenticatedUser,
  getUserProfile,
  loginUser,
  logoutUser,
  registerUser,
  resetPassword,
  updatePassword,
  updateUserProfile,
} from '../../backend/services/authService.mjs';
import { getAvatarSignedUrl, uploadAvatar } from '../../backend/services/storageService.mjs';
import { supabase } from './supabaseClient.js';
import { clearEl, renderBanner, showToast } from './utils.js';

export const authState = {
  user: null,
  role: 'student',
  profile: null,
  alumniProfile: null,
  isRecoveryMode: false,
};

let onSessionUpdated = () => {};
let isRegistering = false;

export function setAuthStateListener(callback) {
  onSessionUpdated = callback;
}

export async function refreshAuthContext() {
  if (!supabase) return authState;

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) {
    authState.user = null;
    authState.role = 'student';
    authState.profile = null;
    authState.alumniProfile = null;
    return authState;
  }

  const { data: authData, error: authErr } = await getAuthenticatedUser(supabase);
  if (authErr || !authData) {
    authState.user = null;
    authState.role = 'student';
    authState.profile = null;
    authState.alumniProfile = null;
    return authState;
  }

  authState.user = authData.user;
  authState.role = authData.role;

  const { data: profile } = await getUserProfile(supabase);
  authState.profile = profile ?? null;

  const { data: alumniRow } = await supabase
    .from('alumni_profiles')
    .select('*, departments(department_name, department_code)')
    .eq('user_id', authData.user.id)
    .maybeSingle();
  authState.alumniProfile = alumniRow ?? null;

  return authState;
}

export function isVerifiedAlumniUser() {
  return (
    authState.role === 'admin' ||
    authState.alumniProfile?.verification_status === 'approved'
  );
}

export function initAuthUI() {
  const tabs = document.querySelectorAll('.auth-tab');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const resetForm = document.getElementById('resetForm');
  const recoveryForm = document.getElementById('recoveryPasswordForm');
  const feedbackEl = document.getElementById('authFeedback');

  const switchAuthTab = (tabName) => {
    clearEl(feedbackEl);
    tabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.authTab === tabName));
    loginForm.hidden = tabName !== 'login';
    registerForm.hidden = tabName !== 'register';
    resetForm.hidden = tabName !== 'reset';
    recoveryForm.hidden = tabName !== 'recovery';
  };

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabase) return;
    clearEl(feedbackEl);

    const submitBtn = document.getElementById('loginSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    const { data, error } = await loginUser(supabase, { email, password });
    submitBtn.disabled = false;
    submitBtn.textContent = 'Sign In';

    if (error) {
      renderBanner(feedbackEl, 'error', error.message);
      return;
    }

    if (data?.session) {
      showToast('Signed in successfully.', 'success');
      await refreshAuthContext();
      onSessionUpdated();
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabase) return;
    clearEl(feedbackEl);

    const submitBtn = document.getElementById('registerSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account...';

    const fullName = document.getElementById('registerFullName').value;
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;

    isRegistering = true;
    const { data, error } = await registerUser(supabase, {
      email,
      password,
      fullName,
      emailRedirectTo: window.location.origin,
    });

    if (error) {
      isRegistering = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Account';
      renderBanner(feedbackEl, 'error', error.message);
      return;
    }

    if (data?.session) {
      await logoutUser(supabase);
      authState.user = null;
      authState.role = 'student';
      authState.profile = null;
      authState.alumniProfile = null;
    }

    isRegistering = false;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Create Account';

    registerForm.reset();
    switchAuthTab('login');
    document.getElementById('loginEmail').value = email;
    renderBanner(
      feedbackEl,
      'success',
      'Account created successfully! Please sign in with your new credentials.',
    );
    showToast('Account registered. Please sign in.', 'success');
  });

  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabase) return;
    clearEl(feedbackEl);

    const submitBtn = document.getElementById('resetSubmitBtn');
    submitBtn.disabled = true;

    const email = document.getElementById('resetEmail').value;
    const { error } = await resetPassword(supabase, {
      email,
      redirectTo: window.location.origin,
    });

    submitBtn.disabled = false;
    if (error) {
      renderBanner(feedbackEl, 'error', error.message);
      return;
    }
    renderBanner(feedbackEl, 'success', 'Password reset email sent. Check your inbox.');
  });

  recoveryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabase) return;
    clearEl(feedbackEl);

    const newPassword = document.getElementById('recoveryNewPassword').value;
    const { error } = await updatePassword(supabase, { newPassword });
    if (error) {
      renderBanner(feedbackEl, 'error', error.message);
      return;
    }

    authState.isRecoveryMode = false;
    showToast('Password updated successfully.', 'success');
    await refreshAuthContext();
    onSessionUpdated();
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    if (!supabase) return;
    const { error } = await logoutUser(supabase);
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    authState.user = null;
    authState.profile = null;
    authState.alumniProfile = null;
    authState.role = 'student';
    showToast('Signed out.', 'info');
    onSessionUpdated();
  });

  initProfilePageHandlers();

  if (supabase) {
    supabase.auth.onAuthStateChange(async (event) => {
      if (isRegistering) return;

      if (event === 'PASSWORD_RECOVERY') {
        authState.isRecoveryMode = true;
        switchAuthTab('recovery');
        onSessionUpdated();
      } else if (event === 'SIGNED_OUT') {
        authState.user = null;
        authState.profile = null;
        authState.alumniProfile = null;
        authState.role = 'student';
        onSessionUpdated();
      } else if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        await refreshAuthContext();
        onSessionUpdated();
      }
    });
  }
}

function initProfilePageHandlers() {
  const profileForm = document.getElementById('profileUpdateForm');
  const passwordForm = document.getElementById('changePasswordForm');
  const avatarInput = document.getElementById('avatarUploadInput');
  const profileFeedback = document.getElementById('profileFeedback');
  const passwordFeedback = document.getElementById('passwordFeedback');

  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEl(profileFeedback);

    const payload = {
      full_name: document.getElementById('profileFullName').value,
      phone_number: document.getElementById('profilePhone').value,
      city: document.getElementById('profileCity').value,
      country: document.getElementById('profileCountry').value,
      bio: document.getElementById('profileBio').value,
    };

    const { data, error } = await updateUserProfile(supabase, payload);
    if (error) {
      renderBanner(profileFeedback, 'error', error.message);
      return;
    }
    authState.profile = { ...authState.profile, ...data };
    document.getElementById('sidebarUserName').textContent = data.full_name;
    renderBanner(profileFeedback, 'success', 'Profile updated successfully.');
    showToast('Profile saved.', 'success');
  });

  passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEl(passwordFeedback);
    const newPassword = document.getElementById('newAccountPassword').value;
    const { error } = await updatePassword(supabase, { newPassword });
    if (error) {
      renderBanner(passwordFeedback, 'error', error.message);
      return;
    }
    passwordForm.reset();
    renderBanner(passwordFeedback, 'success', 'Password updated successfully.');
  });

  avatarInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearEl(profileFeedback);

    const { data, error } = await uploadAvatar(supabase, {
      fileBody: file,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });
    if (error) {
      renderBanner(profileFeedback, 'error', error.message);
      return;
    }

    authState.profile = { ...authState.profile, avatar_path: data.path };
    await renderProfilePage();
    showToast('Avatar uploaded successfully.', 'success');
  });
}

export async function renderProfilePage() {
  const p = authState.profile;
  if (!p) return;

  document.getElementById('profileEmail').value = p.email ?? '';
  document.getElementById('profileFullName').value = p.full_name ?? '';
  document.getElementById('profilePhone').value = p.phone_number ?? '';
  document.getElementById('profileCity').value = p.city ?? '';
  document.getElementById('profileCountry').value = p.country ?? 'India';
  document.getElementById('profileBio').value = p.bio ?? '';

  const imgEl = document.getElementById('profileAvatarPreview');
  const fallbackEl = document.getElementById('profileAvatarFallback');
  const pathLabel = document.getElementById('avatarPathLabel');

  if (p.avatar_path) {
    pathLabel.textContent = p.avatar_path;
    const { data } = await getAvatarSignedUrl(supabase, p.avatar_path, 3600);
    if (data?.signedUrl) {
      imgEl.src = data.signedUrl;
      imgEl.hidden = false;
      fallbackEl.hidden = true;
      return;
    }
  } else {
    pathLabel.textContent = 'No avatar uploaded';
  }
  imgEl.hidden = true;
  fallbackEl.hidden = false;
}