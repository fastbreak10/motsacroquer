/**
 * Page d'accueil (Section 4)
 * - Logo officiel sur blanc
 * - « Dans quelle classe es-tu ? »
 * - Grille 4 × 2 des 8 niveaux (accès direct sans compte ni tutoriel obligatoire)
 * - Reprise de session interrompue si existante
 * - Liens discrets : Ma progression, Espace parent, Paramètres
 */

import { APP_CONFIG, getActivityConfig, getLevelConfig } from '../config/appConfig.js';
import { getActiveProfile, clearInterruptedSession } from '../core/storage.js';
import { WORD_STATUS, computeWordStatus } from '../core/progression.js';
import { escapeHtml } from '../components/uiUtils.js';

export function renderHomePage(container, { state, navigate }) {
  const profile = getActiveProfile(state);
  const editionData = profile.editions?.[APP_CONFIG.edition]?.levels || {};

  let resumeHtml = '';
  if (profile.savedSession && profile.savedSession.levelSlug && profile.savedSession.activityId) {
    const lvl = getLevelConfig(profile.savedSession.levelSlug);
    const act = getActivityConfig(profile.savedSession.activityId);
    if (lvl && act) {
      resumeHtml = `
        <div class="resume-banner" role="region" aria-label="Reprendre la session interrompue">
          <div>
            <strong>Session en cours :</strong> ${escapeHtml(act.title)} (${escapeHtml(lvl.label)}) — mot ${(profile.savedSession.currentIndex || 0) + 1} / ${(profile.savedSession.wordIds || []).length}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-primary" id="btn-resume-session">Reprendre</button>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-discard-session">Effacer</button>
          </div>
        </div>
      `;
    }
  }

  const levelsHtml = APP_CONFIG.levels.map((lvl) => {
    const lvlData = editionData[lvl.slug];
    const mastered = lvlData
      ? Object.values(lvlData.words || {}).filter((w) => computeWordStatus(w) === WORD_STATUS.MAITRISE).length
      : 0;
    const worked = lvlData ? Object.keys(lvlData.words || {}).length : 0;

    return `
      <button type="button" class="level-card" data-level-slug="${lvl.slug}" aria-label="Classe ${lvl.label}, ${mastered} mots maîtrisés sur 100">
        <img class="level-card-icon" src="${lvl.icon}" alt="" />
        <h2 class="level-card-title">${lvl.label}</h2>
        <span class="level-card-meta">${mastered > 0 ? `★ ${mastered} / 100 maîtrisé${mastered > 1 ? 's' : ''}` : worked > 0 ? `${worked} mot${worked > 1 ? 's' : ''} exploré${worked > 1 ? 's' : ''}` : '100 mots · 4 paliers'}</span>
        <div class="level-card-progress" aria-hidden="true">
          <div class="level-card-progress-bar" style="width:${mastered}%"></div>
        </div>
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <section class="home-hero" aria-labelledby="home-question-heading">
      <img
        class="home-logo"
        src="${APP_CONFIG.navIcons.logo}"
        alt="Mots à croquer — Épellation — The École 2026"
      />
      <h1 id="home-question-heading" class="home-question">Dans quelle classe es-tu ?</h1>
      <p class="home-subtitle">
        Choisis ta classe pour t’entraîner sur les mots officiels de la cuisine et de l’alimentation (édition ${APP_CONFIG.edition}).
      </p>
    </section>

    ${resumeHtml}

    <section aria-label="Choix de la classe">
      <div class="levels-grid">
        ${levelsHtml}
      </div>
    </section>

    <div class="home-utility-bar" aria-label="Accès rapides">
      <button type="button" class="btn btn-sm" data-home-link="progress">
        <img class="btn-icon-img" src="${APP_CONFIG.navIcons.progression}" alt="" />
        Ma progression
      </button>
      <button type="button" class="btn btn-sm" data-home-link="parent">
        <img class="btn-icon-img" src="${APP_CONFIG.navIcons.objectifs}" alt="" />
        Espace parent
      </button>
      <button type="button" class="btn btn-sm" data-home-link="settings">
        <img class="btn-icon-img" src="${APP_CONFIG.navIcons.parametres}" alt="" />
        Paramètres
      </button>
    </div>
  `;

  container.querySelectorAll('[data-level-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.getAttribute('data-level-slug');
      profile.lastLevelSlug = slug;
      navigate(`#/niveau/${slug}`);
    });
  });

  container.querySelector('#btn-resume-session')?.addEventListener('click', () => {
    const saved = profile.savedSession;
    if (saved) {
      navigate(`#/activite/${saved.levelSlug}/${saved.activityId}?resume=1`);
    }
  });

  container.querySelector('#btn-discard-session')?.addEventListener('click', () => {
    clearInterruptedSession(state);
    renderHomePage(container, { state, navigate });
  });

  container.querySelectorAll('[data-home-link]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-home-link');
      if (target === 'progress') navigate('#/progression');
      if (target === 'parent') navigate('#/parent');
      if (target === 'settings') navigate('#/parametres');
    });
  });
}
