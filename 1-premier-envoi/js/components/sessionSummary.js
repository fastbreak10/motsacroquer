/**
 * Bilan de fin de session complet (Section 10)
 * - Mots distincts travaillés, premières réponses correctes, réussites aidées/autonomes
 * - Pourcentage avec dénominateur explicite
 * - Liste des erreurs, nouveaux mots maîtrisés, points, badges débloqués
 * - Actions : recommencer, retravailler mes erreurs, autre activité, retour niveau
 */

import { APP_CONFIG } from '../config/appConfig.js';
import { escapeHtml } from './uiUtils.js';

export function renderSessionSummary(container, summary, callbacks) {
  const {
    activityTitle,
    distinctWordsCount,
    firstAttemptCorrect,
    autonomousCount,
    aidedCount,
    errorWords = [],
    newlyMasteredWords = [],
    pointsEarned = 0,
    newlyUnlockedBadges = [],
    isGrammarOnly = false,
    isOralMode = false
  } = summary;

  const denom = Math.max(0, distinctWordsCount);
  const pct = denom > 0 ? Math.round((firstAttemptCorrect / denom) * 100) : 0;

  const badgesHtml = newlyUnlockedBadges.length > 0
    ? `
      <div class="card card-gold" style="margin-bottom:var(--space-5);">
        <h3 style="margin-bottom:var(--space-3);">Nouveau(x) badge(s) débloqué(s) !</h3>
        <div class="badges-grid">
          ${newlyUnlockedBadges.map((b) => `
            <div class="badge-card">
              <img src="${b.icon}" alt="${escapeHtml(b.label)}" />
              <strong>${escapeHtml(b.label)}</strong>
              <span style="font-size:var(--text-xs);">${b.threshold} mots maîtrisés</span>
            </div>
          `).join('')}
        </div>
      </div>
    `
    : '';

  const masteredHtml = newlyMasteredWords.length > 0
    ? `
      <div class="alert-box alert-box--success">
        <strong>★ Nouveaux mots maîtrisés (${newlyMasteredWords.length}) :</strong>
        ${newlyMasteredWords.map((w) => escapeHtml(w.mot)).join(', ')}
      </div>
    `
    : '';

  const errorsHtml = errorWords.length > 0
    ? `
      <div class="card" style="margin-bottom:var(--space-5);">
        <h3 style="margin-bottom:var(--space-3);">Mots à retravailler (${errorWords.length})</h3>
        <ul style="margin:0;padding-left:20px;display:grid;gap:6px;">
          ${errorWords.map((w) => `<li><strong>${escapeHtml(w.mot)}</strong> (${escapeHtml(w.nature)}) — ${escapeHtml(w.definition)}</li>`).join('')}
        </ul>
      </div>
    `
    : `
      <div class="alert-box alert-box--success">
        <strong>Aucune erreur sur cette série !</strong>
      </div>
    `;

  container.innerHTML = `
    <section class="activity-container" aria-labelledby="summary-heading">
      <div class="card" style="margin-bottom:var(--space-5);">
        <h1 id="summary-heading" style="margin-bottom:var(--space-2);">Bilan — ${escapeHtml(activityTitle)}</h1>
        <p style="margin:0;opacity:0.85;">
          ${isGrammarOnly ? 'Résultats grammaticaux enregistrés séparément de la maîtrise orthographique.' : ''}
          ${isOralMode ? 'Résultats de la session orale validée par le jury enregistrés dans le profil.' : ''}
        </p>

        <div class="summary-stats-grid">
          <div class="stat-tile">
            <div class="stat-tile-value">${distinctWordsCount}</div>
            <div class="stat-tile-label">Mots distincts travaillés</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${firstAttemptCorrect} / ${denom}</div>
            <div class="stat-tile-label">1res réponses exactes (${pct} %)</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${autonomousCount}</div>
            <div class="stat-tile-label">Réussites autonomes</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${aidedCount}</div>
            <div class="stat-tile-label">Réussites accompagnées</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">+${pointsEarned}</div>
            <div class="stat-tile-label">Points gagnés</div>
          </div>
        </div>
      </div>

      ${badgesHtml}
      ${masteredHtml}
      ${errorsHtml}

      <div style="display:flex;flex-wrap:wrap;gap:var(--space-3);justify-content:center;">
        <button type="button" class="btn btn-primary" data-summary-action="restart">
          <img class="btn-icon-img" src="${APP_CONFIG.navIcons.recommencer}" alt="" />
          Recommencer
        </button>
        ${errorWords.length > 0 ? `
          <button type="button" class="btn btn-gold" data-summary-action="review-errors">
            <img class="btn-icon-img" src="./assets/activites/erreurs.png" alt="" />
            Retravailler ces erreurs (${errorWords.length})
          </button>
        ` : ''}
        <button type="button" class="btn btn-mint" data-summary-action="other-activity">
          <img class="btn-icon-img" src="${APP_CONFIG.navIcons.retour}" alt="" />
          Autre activité
        </button>
        <button type="button" class="btn" data-summary-action="back-level">
          <img class="btn-icon-img" src="${APP_CONFIG.navIcons.accueil}" alt="" />
          Retour niveau
        </button>
      </div>
    </section>
  `;

  container.querySelector('[data-summary-action="restart"]')?.addEventListener('click', () => callbacks.onRestart?.());
  container.querySelector('[data-summary-action="review-errors"]')?.addEventListener('click', () => callbacks.onReviewErrors?.(errorWords));
  container.querySelector('[data-summary-action="other-activity"]')?.addEventListener('click', () => callbacks.onBackLevel?.());
  container.querySelector('[data-summary-action="back-level"]')?.addEventListener('click', () => callbacks.onBackLevel?.());
}
