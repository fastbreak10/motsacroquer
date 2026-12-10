/**
 * Utilitaires DOM, échappement HTML, annonces lecteur d'écran et modales accessibles.
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function announce(message, assertive = false) {
  const el = document.getElementById(assertive ? 'sr-alert' : 'sr-status');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => {
    el.textContent = message;
  }, 30);
}

let activeModalCleanup = null;

export function openModal({ title, bodyHtml, footerHtml = '', onMount = null, onClose = null }) {
  closeModal();
  const root = document.getElementById('modal-root');
  if (!root) return;

  const previouslyFocused = document.activeElement;
  root.setAttribute('aria-hidden', 'false');
  root.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title-heading">
      <div class="modal-header">
        <h2 id="modal-title-heading" style="margin:0;">${escapeHtml(title)}</h2>
        <button type="button" class="btn btn-sm btn-ghost" data-modal-close aria-label="Fermer la fenêtre">✕</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;

  const dialog = root.querySelector('.modal-dialog');
  const closeHandler = () => {
    closeModal();
    if (onClose) onClose();
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
  };

  root.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', closeHandler);
  });

  const onBackdropClick = (e) => {
    if (e.target === root) closeHandler();
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeHandler();
    }
  };

  root.addEventListener('click', onBackdropClick);
  document.addEventListener('keydown', onKeyDown);

  activeModalCleanup = () => {
    root.removeEventListener('click', onBackdropClick);
    document.removeEventListener('keydown', onKeyDown);
  };

  if (onMount) onMount(dialog, closeHandler);
  const firstFocusable = dialog.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
  if (firstFocusable) firstFocusable.focus();
}

export function closeModal() {
  if (activeModalCleanup) {
    activeModalCleanup();
    activeModalCleanup = null;
  }
  const root = document.getElementById('modal-root');
  if (root) {
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
  }
}

export function formatShortDate(ts) {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(ts));
  } catch (_) {
    return new Date(ts).toLocaleDateString();
  }
}

export function isCollegeBand(ageBand) {
  return ageBand === 'college';
}
