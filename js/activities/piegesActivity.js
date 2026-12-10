/**
 * Activité 6 — Gare aux pièges ! (Section 5.6)
 * - Sélectionner l'unique graphie exacte parmi des distracteurs orthographiques plausibles
 * - Jamais de variante acceptable comme erreur (filtré dans distractors.js)
 * - Réponses mélangées, révélation rapide de la bonne graphie
 * - Reconnaissance ≠ maîtrise
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { generatePlausibleDistractors } from '../data/distractors.js';
import { evaluateSpelling } from '../core/correction.js';
import { recordAttempt } from '../core/progression.js';
import { createSessionId, shuffleArray, sliceSessionWords } from '../core/sessionManager.js';
import { getActiveProfile, saveState } from '../core/storage.js';
import { renderFeedbackMarkup } from '../components/wordFeedback.js';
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

export function mountPiegesActivity(container, { levelSlug, poolWords, allWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  let sessionSize = levelCfg.defaultSessionSize;
  let sessionId = createSessionId('pieges');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  let options = [];
  let selectedChoice = null;
  let phase = 'play';
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;

  function loadWord() {
    const word = queue[currentIndex]?.word;
    if (!word) return;
    const count = levelCfg.ageBand === 'cycle2' ? 2 : 3; // 3 choix en CP–CE1, 4 choix ensuite
    const distractors = generatePlausibleDistractors(word.mot, allWords, count);
    options = shuffleArray([word.mot, ...distractors]);
    selectedChoice = null;
    phase = 'play';
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;
  }

  function initSession(wordsList) {
    sessionId = createSessionId('pieges');
    queue = wordsList.map((w) => ({ word: w }));
    currentIndex = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'pieges',
      activityTitle: 'Gare aux pièges !',
      levelSlug
    });
    loadWord();
    render();
    if (state.settings.autoReadQuestions && queue[0]) {
      setTimeout(() => speechEngine.speakWord(queue[0].word.mot), 180);
    }
  }

  function render() {
    if (queue.length === 0) {
      container.innerHTML = `
        <section class="activity-container">
          ${renderActivityTopbar({ activityId: 'pieges', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot sélectionné</h3>
            <p>Coche au moins un palier pour repérer les pièges orthographiques.</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'pieges', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'pieges', levelSlug, queue, currentIndex });

    const word = queue[currentIndex].word;
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);

    const choicesHtml = options.map((opt) => {
      let cls = 'choice-btn';
      if (phase === 'feedback') {
        if (opt === word.mot) cls += ' choice-btn--correct';
        else if (opt === selectedChoice) cls += ' choice-btn--wrong';
      }
      return `
        <button
          type="button"
          class="${cls}"
          data-piege-choice="${escapeHtml(opt)}"
          ${phase !== 'play' ? 'disabled' : ''}
        >${escapeHtml(opt)}</button>
      `;
    }).join('');

    container.innerHTML = `
      <section class="activity-container" aria-label="Gare aux pièges !">
        ${renderActivityTopbar({ activityId: 'pieges', levelSlug })}
        ${renderAudioStatusNotice()}
        ${currentIndex === 0 && phase === 'play' ? renderSessionSizeBar({ availableCount: poolWords.length, currentSize: sessionSize }) : ''}

        <div class="activity-progress-row">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="activity-step-label">Mot ${currentIndex + 1} / ${queue.length}</span>
        </div>

        <div class="exercise-card">
          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky" id="btn-piege-audio">🔊 Écouter le mot</button>
          </div>

          <p style="text-align:center;font-size:var(--text-base);margin:0 0 var(--space-4);">
            <strong>${escapeHtml(word.nature)}</strong> — ${escapeHtml(word.definition)}
          </p>

          <p style="text-align:center;font-weight:700;margin:0 0 var(--space-3);">
            Quelle est la seule orthographe exacte ?
          </p>

          <div class="choices-grid" role="group" aria-label="Propositions orthographiques">
            ${choicesHtml}
          </div>

          ${phase === 'feedback' ? `
            ${renderFeedbackMarkup({
              evaluation: lastEvaluation,
              word,
              outcome: lastOutcome,
              ageBand: levelCfg.ageBand,
              pointsAwarded: lastPoints
            })}
            <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
              <button type="button" class="btn btn-primary btn-lg" id="btn-piege-next">
                ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
                <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
              </button>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'pieges', levelSlug, state, navigate });

    container.querySelectorAll('[data-session-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionSize = btn.getAttribute('data-session-size');
        initSession(sliceSessionWords(poolWords, sessionSize));
      });
    });

    container.querySelector('#btn-piege-audio')?.addEventListener('click', () => speechEngine.speakWord(word.mot));

    if (phase === 'play') {
      container.querySelectorAll('[data-piege-choice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedChoice = btn.getAttribute('data-piege-choice');
          const evalRes = evaluateSpelling(selectedChoice, word.mot);
          lastEvaluation = evalRes;

          if (evalRes.isExact) {
            // QCM / Reconnaissance ≠ maîtrise (Section 5.6 & Section 9)
            const outcome = 'aided_success';
            const res = recordAttempt(profile, {
              wordId: word.id,
              levelSlug,
              activity: 'pieges',
              skillType: 'recognition',
              outcome,
              sessionId,
              aided: true,
              countsForMastery: false
            });
            saveState(state);
            tracker.recordResult(word, { ...res, outcome });
            lastOutcome = outcome;
            lastPoints = res.pointsAwarded;
            soundEffects.playSuccess();
          } else {
            const res = recordAttempt(profile, {
              wordId: word.id,
              levelSlug,
              activity: 'pieges',
              skillType: 'recognition',
              outcome: 'error',
              sessionId,
              errorTypes: evalRes.errorTypes,
              countsForMastery: false
            });
            saveState(state);
            tracker.recordResult(word, { ...res, outcome: 'error' });
            lastOutcome = 'error';
            lastPoints = 0;
            soundEffects.playGentleError();
          }
          phase = 'feedback';
          render();
        });
      });
    } else {
      const nextBtn = container.querySelector('#btn-piege-next');
      nextBtn?.focus();
      nextBtn?.addEventListener('click', () => {
        speechEngine.stop();
        if (currentIndex < queue.length - 1) {
          currentIndex++;
          loadWord();
          render();
          if (state.settings.autoReadQuestions && queue[currentIndex]) {
            setTimeout(() => speechEngine.speakWord(queue[currentIndex].word.mot), 160);
          }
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
