/**
 * Activité 7 — La brigade des mots (Section 5.7)
 * - Identifier la nature grammaticale selon le référentiel officiel et le niveau
 * - Consignes audio et catégories adaptées (CP–CE1 : Nom / Verbe / Adjectif / Adverbe ou genre détaillé en option ; CE2–4e : Nom masculin / Nom féminin / Verbe / Adjectif / Adverbe)
 * - Résultats grammaticaux strictement séparés de la maîtrise orthographique
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { recordAttempt } from '../core/progression.js';
import { createSessionId, sliceSessionWords } from '../core/sessionManager.js';
import { getActiveProfile, saveState } from '../core/storage.js';
import { renderSessionSummary } from '../components/sessionSummary.js';
import { escapeHtml } from '../components/uiUtils.js';
import {
  renderActivityTopbar,
  bindActivityTopbar,
  renderAudioStatusNotice,
  renderSessionSizeBar,
  createSessionTracker,
  persistSessionProgress
} from './activityHelpers.js';

export function mountBrigadeActivity(container, { levelSlug, poolWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  let sessionSize = levelCfg.defaultSessionSize;
  // En CP–CE1, on simplifie les catégories (Nom / Verbe / Adjectif / Adverbe) par défaut, avec bascule possible vers le genre détaillé
  let detailedGender = levelCfg.ageBand !== 'cycle2';
  let sessionId = createSessionId('brigade');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  let phase = 'play';
  let chosen = null;
  let isRight = false;
  let lastPoints = 0;

  function getCategories() {
    if (detailedGender) {
      return [
        { id: 'nom masculin', label: 'Nom masculin' },
        { id: 'nom féminin', label: 'Nom féminin' },
        { id: 'verbe', label: 'Verbe' },
        { id: 'adjectif', label: 'Adjectif' },
        { id: 'adverbe', label: 'Adverbe' }
      ];
    }
    return [
      { id: 'nom', label: 'Nom (masculin ou féminin)' },
      { id: 'verbe', label: 'Verbe' },
      { id: 'adjectif', label: 'Adjectif' },
      { id: 'adverbe', label: 'Adverbe' }
    ];
  }

  function matchesOfficialNature(categoryId, officialNature) {
    if (detailedGender) return categoryId === officialNature;
    if (categoryId === 'nom') return officialNature === 'nom masculin' || officialNature === 'nom féminin';
    return categoryId === officialNature;
  }

  function initSession(wordsList) {
    sessionId = createSessionId('brigade');
    queue = wordsList.map((w) => ({ word: w }));
    currentIndex = 0;
    phase = 'play';
    chosen = null;
    isRight = false;
    lastPoints = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'brigade',
      activityTitle: 'La brigade des mots',
      levelSlug,
      isGrammarOnly: true
    });
    render();
  }

  function render() {
    if (queue.length === 0) {
      container.innerHTML = `
        <section class="activity-container">
          ${renderActivityTopbar({ activityId: 'brigade', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot sélectionné</h3>
            <p>Sélectionne au moins un palier pour entraîner La brigade des mots.</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'brigade', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'brigade', levelSlug, queue, currentIndex });

    const word = queue[currentIndex].word;
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);
    const categories = getCategories();

    const choicesHtml = categories.map((cat) => {
      let cls = 'choice-btn';
      if (phase === 'feedback') {
        if (matchesOfficialNature(cat.id, word.nature)) cls += ' choice-btn--correct';
        else if (chosen === cat.id) cls += ' choice-btn--wrong';
      }
      return `
        <button type="button" class="${cls}" data-nat-choice="${escapeHtml(cat.id)}" ${phase !== 'play' ? 'disabled' : ''}>
          ${escapeHtml(cat.label)}
        </button>
      `;
    }).join('');

    container.innerHTML = `
      <section class="activity-container" aria-label="La brigade des mots">
        ${renderActivityTopbar({
          activityId: 'brigade',
          levelSlug,
          extraRightHtml: `
            <button type="button" class="btn btn-sm ${detailedGender ? 'btn-mint' : 'btn-lavender'}" id="btn-toggle-gender">
              ${detailedGender ? 'Genre : Masc. / Fém.' : 'Catégories simplifiées'}
            </button>
          `
        })}
        ${renderAudioStatusNotice()}
        ${currentIndex === 0 && phase === 'play' ? renderSessionSizeBar({ availableCount: poolWords.length, currentSize: sessionSize }) : ''}

        <div class="activity-progress-row">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="activity-step-label">Mot ${currentIndex + 1} / ${queue.length}</span>
        </div>

        <div class="exercise-card">
          <p style="text-align:center;font-size:var(--text-sm);font-weight:700;opacity:0.78;margin:0 0 8px;">
            Quelle est la nature grammaticale officielle de ce mot ?
          </p>

          <div style="text-align:center;font-size:var(--text-3xl);font-weight:800;margin:var(--space-3) 0;">
            ${escapeHtml(word.mot)}
          </div>
          <p style="text-align:center;font-size:var(--text-base);margin:0 auto var(--space-4);max-width:600px;">
            ${escapeHtml(word.definition)}
          </p>

          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sm btn-sky" id="btn-brigade-audio">🔊 Écouter le mot et la définition</button>
          </div>

          <div class="choices-grid" role="group" aria-label="Choix de nature grammaticale">
            ${choicesHtml}
          </div>

          ${phase === 'feedback' ? `
            <div class="feedback-panel ${isRight ? 'feedback-panel--correct' : 'feedback-panel--incorrect'}" role="status">
              <p class="feedback-headline">
                ${isRight ? '✓ Exact !' : '✕ Pas tout à fait'}
                ${lastPoints > 0 ? `<span class="status-pill status-pill--maitrise">+${lastPoints} pts</span>` : ''}
              </p>
              <p style="margin:0;">
                Dans le référentiel officiel, <strong>${escapeHtml(word.mot)}</strong> est classé comme <strong>${escapeHtml(word.nature)}</strong>.
              </p>
              <p style="margin:8px 0 0;font-size:var(--text-xs);opacity:0.82;">
                Les résultats de grammaire sont enregistrés séparément de la maîtrise orthographique.
              </p>
            </div>
            <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
              <button type="button" class="btn btn-primary btn-lg" id="btn-brigade-next">
                ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
                <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
              </button>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'brigade', levelSlug, state, navigate });

    container.querySelector('#btn-toggle-gender')?.addEventListener('click', () => {
      detailedGender = !detailedGender;
      render();
    });

    container.querySelectorAll('[data-session-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionSize = btn.getAttribute('data-session-size');
        initSession(sliceSessionWords(poolWords, sessionSize));
      });
    });

    container.querySelector('#btn-brigade-audio')?.addEventListener('click', () => {
      speechEngine.speakInstruction(`${word.mot}. ${word.definition}`);
    });

    if (phase === 'play') {
      container.querySelectorAll('[data-nat-choice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          chosen = btn.getAttribute('data-nat-choice');
          isRight = matchesOfficialNature(chosen, word.nature);
          const outcome = isRight ? 'autonomous_success' : 'error';
          const res = recordAttempt(profile, {
            wordId: word.id,
            levelSlug,
            activity: 'brigade',
            skillType: 'grammar',
            outcome,
            sessionId,
            countsForMastery: false
          });
          saveState(state);
          tracker.recordResult(word, { ...res, outcome });
          lastPoints = res.pointsAwarded;
          if (isRight) soundEffects.playSuccess();
          else soundEffects.playGentleError();
          phase = 'feedback';
          render();
        });
      });
    } else {
      const nextBtn = container.querySelector('#btn-brigade-next');
      nextBtn?.focus();
      nextBtn?.addEventListener('click', () => {
        speechEngine.stop();
        if (currentIndex < queue.length - 1) {
          currentIndex++;
          phase = 'play';
          chosen = null;
          render();
        } else {
          const summary = tracker.finalize(state);
          renderSessionSummary(container, summary, {
            onRestart: () => initSession(sliceSessionWords(poolWords, sessionSize)),
            onReviewErrors: (errs) => initSession(errs),
            onBackLevel: () => navigate(`#/niveau/${levelSlug}`)
          });
        }
      });
    }
  }

  initSession(sliceSessionWords(poolWords, sessionSize));
}
