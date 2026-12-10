/**
 * Affichage bienveillant et précis de la correction orthographique (Section 8)
 * - Montre réponse de l'élève, graphie officielle, différences réelles mises en évidence
 * - N'invente jamais d'explication
 * - Adapte le ton (collégiens non infantilisés)
 * - Distingue première tentative, réussite aidée, copie après correction et réussite autonome
 */

import { escapeHtml } from './uiUtils.js';

export function renderFeedbackMarkup({
  evaluation,
  word,
  outcome, // 'autonomous_success' | 'aided_success' | 'copy_after_error' | 'error'
  ageBand = 'cycle3',
  pointsAwarded = 0,
  extraMessage = ''
}) {
  const isCollege = ageBand === 'college';

  if (outcome === 'autonomous_success') {
    const title = isCollege ? 'Orthographe exacte' : 'Bravo, c’est exact !';
    return `
      <div class="feedback-panel feedback-panel--correct" role="status">
        <p class="feedback-headline">✓ ${title} ${pointsAwarded > 0 ? `<span class="status-pill status-pill--maitrise">+${pointsAwarded} pts (autonome)</span>` : ''}</p>
        <p style="margin:0;"><strong>${escapeHtml(word.mot)}</strong> (${escapeHtml(word.nature)}) — ${escapeHtml(word.definition)}</p>
        ${extraMessage ? `<p style="margin:8px 0 0;font-size:var(--text-sm);">${escapeHtml(extraMessage)}</p>` : ''}
      </div>
    `;
  }

  if (outcome === 'aided_success') {
    const title = isCollege ? 'Réponse correcte (avec aide)' : 'Bien joué ! (réussite accompagnée)';
    return `
      <div class="feedback-panel feedback-panel--aided" role="status">
        <p class="feedback-headline">◐ ${title} ${pointsAwarded > 0 ? `<span class="status-pill status-pill--en_cours">+${pointsAwarded} pts</span>` : ''}</p>
        <p style="margin:0;"><strong>${escapeHtml(word.mot)}</strong> (${escapeHtml(word.nature)}) — ${escapeHtml(word.definition)}</p>
        <p style="margin:8px 0 0;font-size:var(--text-sm);">Cette réussite accompagnée t’entraîne bien ; pour la maîtrise officielle, il faudra l’écrire sans aide.</p>
      </div>
    `;
  }

  if (outcome === 'copy_after_error') {
    const title = isCollege ? 'Copie validée' : 'Bien recopié !';
    return `
      <div class="feedback-panel feedback-panel--aided" role="status">
        <p class="feedback-headline">✓ ${title} ${pointsAwarded > 0 ? `<span class="status-pill status-pill--en_cours">+${pointsAwarded} pts</span>` : ''}</p>
        <p style="margin:0;"><strong>${escapeHtml(word.mot)}</strong> est enregistré pour revenir plus tard dans la session afin de vérifier ta mémorisation.</p>
      </div>
    `;
  }

  // Cas erreur : comparer la réponse et la graphie officielle avec différences réelles
  const inputHighlight = (evaluation?.ops || []).map((op) => {
    if (op.type === 'ok') return `<span class="diff-char-ok">${escapeHtml(op.input)}</span>`;
    if (op.type === 'missing') return `<span class="diff-char-err" title="Lettre manquante">_</span>`;
    return `<span class="diff-char-err">${escapeHtml(op.input)}</span>`;
  }).join('');

  const targetHighlight = (evaluation?.ops || []).map((op) => {
    if (op.type === 'ok') return `<span class="diff-char-ok">${escapeHtml(op.target)}</span>`;
    if (op.type === 'extra') return '';
    return `<span class="diff-char-err">${escapeHtml(op.target)}</span>`;
  }).join('');

  const tagsHtml = (evaluation?.errorLabels || []).map(
    (lbl) => `<span class="diff-tag">${escapeHtml(lbl)}</span>`
  ).join('');

  const headline = isCollege
    ? 'Écart orthographique détecté'
    : 'Presque ! Observons bien la graphie officielle';

  return `
    <div class="feedback-panel feedback-panel--incorrect" role="alert">
      <p class="feedback-headline">✕ ${headline}</p>
      <div class="diff-comparison">
        <div class="diff-box">
          <div class="diff-box-label">Ta réponse</div>
          <div class="diff-word">${inputHighlight || '<em style="opacity:0.6;">(vide)</em>'}</div>
        </div>
        <div class="diff-box">
          <div class="diff-box-label">Graphie officielle</div>
          <div class="diff-word">${targetHighlight || escapeHtml(word.mot)}</div>
        </div>
      </div>
      ${tagsHtml ? `<div class="diff-tags" aria-label="Différences observées">${tagsHtml}</div>` : ''}
      <p style="margin:12px 0 0;font-size:var(--text-sm);"><strong>${escapeHtml(word.mot)}</strong> (${escapeHtml(word.nature)}) — ${escapeHtml(word.definition)}</p>
      ${extraMessage ? `<p style="margin:8px 0 0;font-size:var(--text-sm);">${escapeHtml(extraMessage)}</p>` : ''}
    </div>
  `;
}
