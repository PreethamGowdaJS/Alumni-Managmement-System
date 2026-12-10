/**
 * REVA ALUMNI CONNECT - Safe DOM Helpers, UI States & Formatting Utilities
 * Security rule: NEVER pass untrusted strings to innerHTML. Always use textContent.
 */

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'className') {
      node.className = String(value);
    } else if (key === 'text') {
      node.textContent = String(value);
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dKey, dVal] of Object.entries(value)) {
        if (dVal !== undefined && dVal !== null) node.dataset[dKey] = String(dVal);
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }

  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === undefined || child === null || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else if (child instanceof Node) {
      node.appendChild(child);
    }
  }
  return node;
}

export function clearEl(node) {
  if (!node) return;
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function renderLoading(container, message = 'Loading data...') {
  clearEl(container);
  container.appendChild(
    el('div', { className: 'state-box state-loading', role: 'status' }, [
      el('span', { className: 'spinner', 'aria-hidden': 'true' }),
      el('p', { text: message }),
    ]),
  );
}

export function renderEmpty(container, title = 'No records found', subtitle = '') {
  clearEl(container);
  container.appendChild(
    el('div', { className: 'state-box state-empty' }, [
      el('strong', { text: title }),
      subtitle ? el('p', { text: subtitle }) : null,
    ]),
  );
}

export function renderError(container, errorOrMsg) {
  clearEl(container);
  const message =
    typeof errorOrMsg === 'string'
      ? errorOrMsg
      : errorOrMsg?.message || 'An unexpected error occurred.';
  container.appendChild(
    el('div', { className: 'state-box state-error', role: 'alert' }, [
      el('strong', { text: 'Unable to load data' }),
      el('p', { text: message }),
    ]),
  );
}

export function renderBanner(container, type, message) {
  clearEl(container);
  if (!message) return;
  container.appendChild(
    el('div', { className: `alert alert-${type}`, role: type === 'error' ? 'alert' : 'status' }, [
      el('span', { text: message }),
    ]),
  );
}

export function showToast(message, type = 'info') {
  const root = document.getElementById('toastContainer');
  if (!root) return;

  const toast = el('div', { className: `toast toast-${type}`, role: 'status' }, [
    el('span', { text: message }),
    el('button', {
      type: 'button',
      className: 'toast-close',
      'aria-label': 'Dismiss notification',
      text: '×',
      onClick: () => toast.remove(),
    }),
  ]);

  root.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) toast.remove();
  }, 5000);
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toDatetimeLocalValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatLabel(value) {
  if (!value) return '—';
  return String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function badge(text, variant = 'neutral') {
  return el('span', { className: `badge badge-${variant}`, text: formatLabel(text) });
}

export function statusVariant(status) {
  switch (status) {
    case 'approved':
    case 'published':
    case 'accepted':
    case 'attended':
    case 'completed':
      return 'success';
    case 'pending':
    case 'submitted':
    case 'under_review':
    case 'shortlisted':
    case 'registered':
      return 'info';
    case 'draft':
    case 'archived':
    case 'closed':
    case 'withdrawn':
      return 'neutral';
    case 'rejected':
    case 'cancelled':
    case 'no_show':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function parseSkillsInput(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);
}

export function safeExternalUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function openModal(title, bodyNode) {
  const backdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  if (!backdrop || !modalTitle || !modalBody) return;

  modalTitle.textContent = title;
  clearEl(modalBody);
  modalBody.appendChild(bodyNode);
  backdrop.hidden = false;
}

export function closeModal() {
  const backdrop = document.getElementById('modalBackdrop');
  const modalBody = document.getElementById('modalBody');
  if (backdrop) backdrop.hidden = true;
  if (modalBody) clearEl(modalBody);
}
