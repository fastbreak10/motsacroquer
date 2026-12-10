/**
 * Activité 8 — Réviser mes erreurs (Section 5.8)
 * - Sélectionne les erreurs passées, réussites aidées et mots fragiles
 * - Varie automatiquement les exercices dans la même session (Dictée, Ingrédient manquant, Mot mystère, Gare aux pièges)
 * - Réintroduction différée après plusieurs autres mots en cas de nouvelle erreur
 * - Si aucune erreur en attente : propose clairement une révision normale
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { evaluateSpelling } from '../core/correction.js';
import { generatePlausibleDistractors } from '../data/distractors.js';
import { buildGapChallenge } from './ingredientActivity.js';
import { recordAttempt } from '../core/progression.js';
import { scheduleDeferredReintroduction } from '../core/spacedRepetition.js';
import { createSessionId, selectWordsForMode, shuffleArray, sliceSessionWords } from '../core/sessionManager.js';
import { getActiveProfile, saveState } from '../core/storage.js';
import { renderFrenchKeyboardMarkup, bindFrenchKeyboard } from '../components/frenchKeyboard.js';
import { renderFeedbackMarkup } from '../components/wordFeedback.js';
import { renderSessionSummary } from '../components/sessionSummary.js';
import { escapeHtml } from '../components/uiUtils.js';
import {
  renderActivityTopbar,
  bindActivityTopbar,
  renderAudioStatusNotice,
  createSessionTracker,
  persistSessionProgress
} from './activityHelpers.js';

const VARIED_MODES = ['dictee', 'ingredient', 'mystere', 'pieges'];

export function mountErreursActivity(container, { levelSlug, poolWords, allWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  const selection = selectWordsForMode({
    mode: 'difficult',
    poolWords,
    allLevelWords: allWords,
    profile,
    levelSlug
  });

  const hasDifficultWords = !selection.fallbackNotice;
  let sessionId = createSessionId('erreurs');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  let phase = 'intro_if_empty'; // 'intro_if_empty' | 'play' | 'feedback'
  let currentTask = null;
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;

  function assignTask(item, idx) {
    const mode = VARIED_MODES[idx % VARIED_MODES.length];
    const word = item.word;
    if (mode === 'ingredient') {
      return { mode, challenge: buildGapChallenge(word.mot, levelCfg.ageBand) };
    }
    if (mode === 'pieges') {
      const distractors = generatePlausibleDistractors(word.mot, allWords, levelCfg.ageBand === 'cycle2' ? 2 : 3);
      return { mode, options: shuffleArray([word.mot, ...distractors]) };
    }
    return { mode };
  }

  function startWithWords(wordsList) {
    sessionId = createSessionId('erreurs');
    const chosen = sliceSessionWords(wordsList, Math.min(10, wordsList.length));
    queue = chosen.map((w, i) => ({ word: w, taskSeed: i, isReintroduction: false }));
    currentIndex = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'erreurs',
      activityTitle: 'Réviser mes erreurs',
      levelSlug
    });
    phase = 'play';
    loadCurrent();
    render();
  }

  function loadCurrent() {
    const item = queue[currentIndex];
    if (!item) return;
    currentTask = assignTask(item, item.taskSeed + (item.isReintroduction ? 1 : 0));
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;
    if (state.settings.autoReadQuestions && (currentTask.mode === 'dictee' || currentTask.mode === 'ingredient' || currentTask.mode === 'pieges')) {
      setTimeout(() => speechEngine.speakWord(item.word.mot), 180);
    }
  }

  function handleAnswer(rawText, isAutonomousMode) {
    const item = queue[currentIndex];
    const word = item.word;
    const evalRes = evaluateSpelling(rawText, word.mot);
    lastEvaluation = evalRes;

    if (evalRes.isExact) {
      const outcome = isAutonomousMode ? 'autonomous_success' : 'aided_success';
      const res = recordAttempt(profile, {
        wordId: word.id,
        levelSlug,
        activity: 'erreurs',
        skillType: isAutonomousMode ? 'spelling_autonomous' : 'recognition',
        outcome,
        sessionId,
        aided: !isAutonomousMode,
        countsForMastery: isAutonomousMode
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
        activity: 'erreurs',
        skillType: isAutonomousMode ? 'spelling_autonomous' : 'recognition',
        outcome: 'error',
        sessionId,
        errorTypes: evalRes.errorTypes,
        countsForMastery: isAutonomousMode
      });
      saveState(state);
      tracker.recordResult(word, { ...res, outcome: 'error' });
      queue = scheduleDeferredReintroduction(queue, currentIndex, item, 3);
      lastOutcome = 'error';
      lastPoints = 0;
      soundEffects.playGentleError();
    }
    phase = 'feedback';
    render();
  }

  function render() {
    if (phase === 'intro_if_empty') {
      container.innerHTML = `
        <section class="activity-container" aria-label="Réviser mes erreurs">
          ${renderActivityTopbar({ activityId: 'erreurs', levelSlug })}
          <div class="empty-state">
            <h3>Aucune erreur en attente dans ce niveau !</h3>
            <p>Tu n’as actuellement aucun mot en erreur ni mot fragile à retravailler. Souhaites-tu lancer une session de révision normale variée ?</p>
            <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary" id="btn-start-normal-review">Lancer une révision normale</button>
              <button type="button" class="btn" id="btn-back-level-empty">Retour au niveau</button>
            </div>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'erreurs', levelSlug, state, navigate });
      container.querySelector('#btn-start-normal-review')?.addEventListener('click', () => {
        startWithWords(selection.words.length ? selection.words : allWords);
      });
      container.querySelector('#btn-back-level-empty')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'erreurs', levelSlug, queue, currentIndex, mode: 'difficult' });

    const item = queue[currentIndex];
    const word = item.word;
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);
    const modeLabelMap = {
      dictee: 'Épreuve : Dictée',
      ingredient: 'Épreuve : Ingrédient manquant',
      mystere: 'Épreuve : Mot mystère',
      pieges: 'Épreuve : Gare aux pièges'
    };

    let exerciseHtml = '';
    if (phase === 'play') {
      if (currentTask.mode === 'dictee') {
        exerciseHtml = `
          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky btn-lg" id="btn-err-speak">🔊 Écouter le mot</button>
          </div>
          <p style="text-align:center;font-size:var(--text-sm);opacity:0.85;"><strong>${escapeHtml(word.nature)}</strong> — ${escapeHtml(word.definition)}</p>
          <form id="err-text-form" autocomplete="off">
            <label for="err-input" class="form-label" style="display:block;text-align:center;margin-bottom:8px;">Écris le mot en autonomie :</label>
            <input id="err-input" class="input-field input-field--spelling" type="text" spellcheck="false" autocorrect="off" autocapitalize="off" required />
            ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('err') : ''}
            <div style="display:flex;justify-content:center;margin-top:var(--space-4);">
              <button type="submit" class="btn btn-primary btn-lg">Valider</button>
            </div>
          </form>
        `;
      } else if (currentTask.mode === 'ingredient') {
        const ch = currentTask.challenge;
        const blanks = Array.from(ch.missing).map(() => '_').join(' ');
        exerciseHtml = `
          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky" id="btn-err-speak">🔊 Écouter le mot</button>
          </div>
          <p style="text-align:center;font-size:var(--text-sm);opacity:0.85;">${escapeHtml(word.definition)}</p>
          <div style="text-align:center;font-size:var(--text-2xl);font-weight:800;margin:var(--space-4) 0;">
            ${escapeHtml(ch.prefix)}<span style="padding:2px 10px;border:2px dashed var(--color-sky-dark);border-radius:8px;margin:0 3px;">${escapeHtml(blanks)}</span>${escapeHtml(ch.suffix)}
          </div>
          <form id="err-gap-form" autocomplete="off">
            <label for="err-input" class="form-label" style="display:block;text-align:center;margin-bottom:8px;">Complète l’élément manquant :</label>
            <input id="err-input" class="input-field input-field--spelling" type="text" spellcheck="false" autocorrect="off" autocapitalize="off" required />
            ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('err') : ''}
            <div style="display:flex;justify-content:center;margin-top:var(--space-4);">
              <button type="submit" class="btn btn-primary btn-lg">Valider</button>
            </div>
          </form>
        `;
      } else if (currentTask.mode === 'mystere') {
        exerciseHtml = `
          <p style="text-align:center;font-size:var(--text-lg);font-weight:700;margin:0 0 var(--space-3);">${escapeHtml(word.definition)}</p>
          <p style="text-align:center;font-size:var(--text-sm);margin:0 0 var(--space-4);">Nature : <strong>${escapeHtml(word.nature)}</strong></p>
          <form id="err-text-form" autocomplete="off">
            <label for="err-input" class="form-label" style="display:block;text-align:center;margin-bottom:8px;">Retrouve et écris ce mot :</label>
            <input id="err-input" class="input-field input-field--spelling" type="text" spellcheck="false" autocorrect="off" autocapitalize="off" required />
            ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('err') : ''}
            <div style="display:flex;justify-content:center;margin-top:var(--space-4);">
              <button type="submit" class="btn btn-primary btn-lg">Valider</button>
            </div>
          </form>
        `;
      } else {
        exerciseHtml = `
          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky" id="btn-err-speak">🔊 Écouter le mot</button>
          </div>
          <p style="text-align:center;font-size:var(--text-sm);margin:0 0 var(--space-3);">${escapeHtml(word.definition)}</p>
          <div class="choices-grid">
            ${currentTask.options.map((opt) => `<button type="button" class="choice-btn" data-err-choice="${escapeHtml(opt)}">${escapeHtml(opt)}</button>`).join('')}
          </div>
        `;
      }
    } else {
      exerciseHtml = `
        ${renderFeedbackMarkup({
          evaluation: lastEvaluation,
          word,
          outcome: lastOutcome,
          ageBand: levelCfg.ageBand,
          pointsAwarded: lastPoints,
          extraMessage: lastOutcome === 'error' ? 'Ce mot sera réintroduit plus tard dans la session.' : ''
        })}
        <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
          <button type="button" class="btn btn-primary btn-lg" id="btn-err-next">
            ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
            <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
          </button>
        </div>
      `;
    }

    container.innerHTML = `
      <section class="activity-container" aria-label="Réviser mes erreurs">
        ${renderActivityTopbar({ activityId: 'erreurs', levelSlug })}
        ${renderAudioStatusNotice()}

        <div class="activity-progress-row">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="activity-step-label">
            Mot ${currentIndex + 1} / ${queue.length}${item.isReintroduction ? ' (reprise)' : ''}
          </span>
        </div>

        <div class="exercise-card">
          <div style="text-align:center;margin-bottom:var(--space-3);">
            <span class="activity-card-tag">${modeLabelMap[currentTask.mode]}</span>
          </div>
          ${exerciseHtml}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'erreurs', levelSlug, state, navigate });
    container.querySelector('#btn-err-speak')?.addEventListener('click', () => speechEngine.speakWord(word.mot));

    if (phase === 'play') {
      const inputEl = container.querySelector('#err-input');
      if (inputEl && state.settings.showFrenchKeyboard) bindFrenchKeyboard(container, inputEl);
      inputEl?.focus();

      container.querySelector('#err-text-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        handleAnswer(inputEl.value, true);
      });

      container.querySelector('#err-gap-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const ch = currentTask.challenge;
        handleAnswer(`${ch.prefix}${inputEl.value}${ch.suffix}`, true);
      });

      container.querySelectorAll('[data-err-choice]').forEach((btn) => {
        btn.addEventListener('click', () => handleAnswer(btn.getAttribute('data-err-choice'), false));
      });
    } else {
      const nextBtn = container.querySelector('#btn-err-next');
      nextBtn?.focus();
      nextBtn?.addEventListener('click', () => {
        speechEngine.stop();
        if (currentIndex < queue.length - 1) {
          currentIndex++;
          phase = 'play';
          loadCurrent();
          render();
        } else {
          const summary = tracker.finalize(state);
          renderSessionSummary(container, summary, {
            onRestart: () => startWithWords(selection.words.length ? selection.words : allWords),
            onReviewErrors: (errs) => startWithWords(errs),
            onBackLevel: () => navigate(`#/niveau/${levelSlug}`)
          });
        }
      });
    }
  }

  if (hasDifficultWords) {
    startWithWords(selection.words);
  } else {
    render();
  }
}
