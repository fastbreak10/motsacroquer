/**
 * Aides communes aux 10 activités : en-tête, bandeau audio indisponible,
 * suivi de bilan de session, sauvegarde/reprise et sélection de taille.
 */

import { APP_CONFIG, getActivityConfig, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { saveInterruptedSession, clearInterruptedSession, recordSessionSummary, saveState } from '../core/storage.js';
import { showActivityTutorial } from '../components/tutorialModal.js';
import { escapeHtml } from '../components/uiUtils.js';

export function renderActivityTopbar({ activityId, levelSlug, extraRightHtml = '' }) {
  const act = getActivityConfig(activityId);
  const lvl = getLevelConfig(levelSlug);
  return `
    <div class="activity-topbar">
      <div class="activity-title-group">
        <img src="${act.icon}" alt="" />
        <div>
          <h1 style="margin:0;font-size:var(--text-xl);">${escapeHtml(act.title)}</h1>
          <div style="font-size:var(--text-xs);font-weight:700;opacity:0.8;">Classe de ${escapeHtml(lvl.label)}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        ${extraRightHtml}
        <button type="button" class="btn btn-sm btn-ghost" data-act-help aria-label="Afficher le mode d'emploi">? Aide</button>
        <button type="button" class="btn btn-sm" data-act-back>
          <img class="btn-icon-img" src="${APP_CONFIG.navIcons.retour}" alt="" />
          Niveau
        </button>
      </div>
    </div>
  `;
}

export function bindActivityTopbar(container, { activityId, levelSlug, state, navigate, onBeforeLeave = null }) {
  container.querySelector('[data-act-help]')?.addEventListener('click', () => {
    showActivityTutorial(activityId, state, true);
  });
  container.querySelector('[data-act-back]')?.addEventListener('click', () => {
    speechEngine.stop();
    if (onBeforeLeave) onBeforeLeave();
    navigate(`#/niveau/${levelSlug}`);
  });
}

export function renderAudioStatusNotice() {
  const st = speechEngine.getStatus();
  if (!st.supported) {
    return `
      <div class="alert-box alert-box--warning" role="status">
        <strong>Audio indisponible sur ce navigateur :</strong> la synthèse vocale n’est pas prise en charge ici. Tu peux tout de même utiliser les définitions, la nature des mots et toutes les activités écrites.
      </div>
    `;
  }
  if (!st.hasFrenchVoice) {
    return `
      <div class="alert-box alert-box--info" role="status">
        <strong>Voix française système non détectée :</strong> le navigateur utilisera sa voix par défaut en <code>fr-FR</code>. Sur Chromebook ou Mac, tu peux activer une voix française dans les paramètres système.
      </div>
    `;
  }
  return '';
}

export function renderSessionSizeBar({ availableCount, currentSize, sizes = APP_CONFIG.sessionSizes, label = 'Taille de session' }) {
  const buttons = sizes.map((sz) => {
    const isAll = sz === 'all';
    const text = isAll ? `Tous (${availableCount})` : `${Math.min(sz, availableCount)}`;
    const disabled = !isAll && sz > availableCount && availableCount > 0;
    const active = String(currentSize) === String(sz);
    return `
      <button
        type="button"
        class="btn btn-sm ${active ? 'btn-primary' : ''}"
        data-session-size="${sz}"
        ${disabled ? 'disabled' : ''}
        aria-pressed="${active ? 'true' : 'false'}"
      >${text}</button>
    `;
  }).join('');

  return `
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:var(--space-4);">
      <span style="font-size:var(--text-sm);font-weight:700;">${escapeHtml(label)} :</span>
      ${buttons}
    </div>
  `;
}

/**
 * Crée un tracker de bilan de session standardisé (Section 10).
 */
export function createSessionTracker({ sessionId, activityId, activityTitle, levelSlug, isGrammarOnly = false, isOralMode = false }) {
  const firstOutcomeByWord = new Map(); // wordId -> 'autonomous' | 'aided' | 'error'
  const wordsById = new Map();
  const newlyMasteredMap = new Map();
  const unlockedBadgesMap = new Map();
  let totalPoints = 0;

  return {
    sessionId,
    recordResult(word, { outcome, pointsAwarded = 0, previousStatus, newStatus, newlyUnlockedBadges = [] }) {
      wordsById.set(word.id, word);
      totalPoints += pointsAwarded;

      if (!firstOutcomeByWord.has(word.id)) {
        if (outcome === 'autonomous_success' || outcome === 'oral_success') {
          firstOutcomeByWord.set(word.id, 'autonomous');
        } else if (outcome === 'aided_success') {
          firstOutcomeByWord.set(word.id, 'aided');
        } else if (outcome === 'error' || outcome === 'oral_error') {
          firstOutcomeByWord.set(word.id, 'error');
        }
      }

      if (previousStatus !== 'maitrise' && newStatus === 'maitrise') {
        newlyMasteredMap.set(word.id, word);
      }
      for (const b of newlyUnlockedBadges) {
        unlockedBadgesMap.set(b.id, b);
      }
    },

    buildSummary() {
      let firstAttemptCorrect = 0;
      let autonomousCount = 0;
      let aidedCount = 0;
      const errorWords = [];

      for (const [wid, res] of firstOutcomeByWord.entries()) {
        if (res === 'autonomous') {
          firstAttemptCorrect++;
          autonomousCount++;
        } else if (res === 'aided') {
          firstAttemptCorrect++;
          aidedCount++;
        } else if (res === 'error') {
          const w = wordsById.get(wid);
          if (w) errorWords.push(w);
        }
      }

      return {
        sessionId,
        activityId,
        activityTitle,
        levelSlug,
        distinctWordsCount: firstOutcomeByWord.size,
        firstAttemptCorrect,
        autonomousCount,
        aidedCount,
        errorWords,
        newlyMasteredWords: Array.from(newlyMasteredMap.values()),
        pointsEarned: totalPoints,
        newlyUnlockedBadges: Array.from(unlockedBadgesMap.values()),
        isGrammarOnly,
        isOralMode
      };
    },

    finalize(state) {
      const summary = this.buildSummary();
      clearInterruptedSession(state);
      recordSessionSummary(state, levelSlug, {
        activityId,
        activityTitle,
        distinctWordsCount: summary.distinctWordsCount,
        firstAttemptCorrect: summary.firstAttemptCorrect,
        pointsEarned: summary.pointsEarned
      });
      saveState(state);
      return summary;
    }
  };
}

export function persistSessionProgress(state, { activityId, levelSlug, queue, currentIndex, mode = 'standard', extra = {} }) {
  if (!queue || currentIndex >= queue.length) {
    clearInterruptedSession(state);
    return;
  }
  saveInterruptedSession(state, {
    activityId,
    levelSlug,
    mode,
    currentIndex,
    wordIds: queue.map((item) => item.word.id),
    extra
  });
}
