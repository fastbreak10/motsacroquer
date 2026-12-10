/**
 * Clavier complémentaire français pour claviers américains / tablettes (Section 7)
 * Caractères : à â ä æ é è ê ë î ï ô ö œ ù û ü ÿ ç, apostrophe, trait d'union, espace.
 * Insertion exactement au curseur ; le clavier physique reste toujours utilisable.
 */

import { FRENCH_SPECIAL_KEYS, getFrenchCharName } from '../audio/frenchSpelling.js';
import { escapeHtml } from './uiUtils.js';

export function renderFrenchKeyboardMarkup(idPrefix = 'fk') {
  const keysHtml = FRENCH_SPECIAL_KEYS.map((ch) => {
    const label = ch === ' ' ? 'Espace' : ch;
    const aria = `Insérer ${getFrenchCharName(ch)}`;
    const wide = ch === ' ' ? ' fk-key--wide' : '';
    return `<button type="button" class="fk-key${wide}" data-fk-char="${escapeHtml(ch)}" aria-label="${escapeHtml(aria)}" title="${escapeHtml(getFrenchCharName(ch))}">${escapeHtml(label)}</button>`;
  }).join('');

  return `
    <div class="french-keyboard" id="${escapeHtml(idPrefix)}-keyboard" role="group" aria-label="Clavier complémentaire français">
      <div class="french-keyboard-header">
        <span>Clavier français (accents, œ, signes)</span>
        <span style="opacity:0.75;">Insertion au curseur</span>
      </div>
      <div class="french-keyboard-keys">${keysHtml}</div>
    </div>
  `;
}

export function bindFrenchKeyboard(container, inputEl, onInputChange = null) {
  if (!container || !inputEl) return;
  container.querySelectorAll('[data-fk-char]').forEach((btn) => {
    // Prevent button focus from losing caret selection on mouse down
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      if (inputEl.disabled) return;
      const ch = btn.getAttribute('data-fk-char');
      const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
      const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : inputEl.value.length;
      const before = inputEl.value.slice(0, start);
      const after = inputEl.value.slice(end);
      inputEl.value = before + ch + after;
      const newPos = start + ch.length;
      inputEl.focus();
      try {
        inputEl.setSelectionRange(newPos, newPos);
      } catch (_) { /* ignore */ }
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      if (onInputChange) onInputChange(inputEl.value);
    });
  });
}
