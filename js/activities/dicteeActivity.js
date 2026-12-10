/**
 * Activité 2 — La dictée du chef (Section 5.2)
 * - Écouter, saisir, valider, comparer à la graphie officielle
 * - Réécoute libre ; définition, nature et nombre de lettres facultatifs
 * - Correction précise, réécriture obligatoire puis réintroduction différée dans la session
 * - Copie après correction ≠ maîtrise
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { evaluateSpelling } from '../core/correction.js';
import { recordAttempt } from '../core/progression.js';
import { scheduleDeferredReintroduction } from '../core/spacedRepetition.js';
import { createSessionId, sliceSessionWords } from '../core/sessionManager.js';
import { getActiveProfile, saveState } from '../core/storage.js';
import { renderFrenchKeyboardMarkup, bindFrenchKeyboard } from '../components/frenchKeyboard.js';
import { renderFeedbackMarkup } from '../components/wordFeedback.js';
import { renderSessionSummary } from '../components/sessionSummary.js';
import { escapeHtml, announce } from '../components/uiUtils.js';
import {
  renderActivityTopbar,
  bindActivityTopbar,
  renderAudioStatusNotice,
  renderSessionSizeBar,
  createSessionTracker,
  persistSessionProgress
} from './activityHelpers.js';

export function mountDicteeActivity(container, { levelSlug, poolWords, fallbackNotice = null, mode = 'standard', resumeSession = null, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  let sessionSize = levelCfg.defaultSessionSize;
  let sessionId = createSessionId('dictee');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  // État de la question courante
  let phase = 'answer'; // 'answer' | 'rewrite' | 'feedback'
  let showDef = false;
  let showNature = false;
  let showLength = false;
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;
  let usedHint = false;

  function initSession(wordsList, startIdx = 0) {
    sessionId = createSessionId('dictee');
    queue = wordsList.map((w) => ({ word: w, isReintroduction: false }));
    currentIndex = Math.min(startIdx, Math.max(0, queue.length - 1));
    tracker = createSessionTracker({
      sessionId,
      activityId: 'dictee',
      activityTitle: 'La dictée du chef',
      levelSlug
    });
    resetQuestionState();
    render();
    autoSpeakCurrent();
  }

  function resetQuestionState() {
    phase = 'answer';
    showDef = false;
    showNature = false;
    showLength = false;
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;
    usedHint = false;
  }

  function autoSpeakCurrent() {
    if (!state.settings.autoReadQuestions) return;
    const item = queue[currentIndex];
    if (item) {
      setTimeout(() => speechEngine.speakWord(item.word.mot), 180);
    }
  }

  function finishSession() {
    speechEngine.stop();
    const summary = tracker.finalize(state);
    renderSessionSummary(container, summary, {
      onRestart: () => initSession(sliceSessionWords(poolWords, sessionSize)),
      onReviewErrors: (errs) => initSession(errs),
      onBackLevel: () => navigate(`#/niveau/${levelSlug}`)
    });
  }

  function render() {
    if (queue.length === 0) {
      container.innerHTML = `
        <section class="activity-container">
          ${renderActivityTopbar({ activityId: 'dictee', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot disponible pour cette dictée</h3>
            <p>${escapeHtml(fallbackNotice || 'Sélectionne au moins un palier pour commencer la dictée.')}</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'dictee', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'dictee', levelSlug, queue, currentIndex, mode });

    const item = queue[currentIndex];
    const word = item.word;
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);

    const hintsHtml = (showDef || showNature || showLength)
      ? `
        <div class="hint-box">
          ${showNature ? `<div><strong>Nature :</strong> ${escapeHtml(word.nature)}</div>` : ''}
          ${showLength ? `<div><strong>Nombre de caractères :</strong> ${Array.from(word.mot).length}</div>` : ''}
          ${showDef ? `<div><strong>Définition :</strong> ${escapeHtml(word.definition)}</div>` : ''}
        </div>
      `
      : '';

    let stageHtml = '';

    if (phase === 'answer') {
      stageHtml = `
        <div class="audio-controls-bar">
          <button type="button" class="btn btn-sky btn-lg" id="btn-play-word">🔊 Écouter le mot</button>
          <button type="button" class="btn btn-sm" id="btn-play-slow">🐢 Écouter lentement</button>
        </div>

        <div class="hint-bar">
          <button type="button" class="btn btn-sm ${showDef ? 'btn-lavender' : ''}" id="btn-hint-def" aria-pressed="${showDef}">Définition</button>
          <button type="button" class="btn btn-sm ${showNature ? 'btn-lavender' : ''}" id="btn-hint-nature" aria-pressed="${showNature}">Nature</button>
          <button type="button" class="btn btn-sm ${showLength ? 'btn-lavender' : ''}" id="btn-hint-length" aria-pressed="${showLength}">Nombre de lettres (aide)</button>
        </div>

        ${hintsHtml}

        <form id="dictee-form" autocomplete="off">
          <div class="form-row">
            <label for="dictee-input" class="form-label" style="text-align:center;">Écris le mot entendu :</label>
            <input
              id="dictee-input"
              class="input-field input-field--spelling"
              type="text"
              spellcheck="false"
              autocorrect="off"
              autocapitalize="off"
              autocomplete="off"
              placeholder="Tape ta réponse ici…"
              required
            />
          </div>
          ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('dictee') : ''}
          <div style="display:flex;justify-content:center;gap:12px;margin-top:var(--space-5);flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary btn-lg">Valider</button>
          </div>
        </form>
      `;
    } else if (phase === 'rewrite') {
      stageHtml = `
        ${renderFeedbackMarkup({
          evaluation: lastEvaluation,
          word,
          outcome: 'error',
          ageBand: levelCfg.ageBand,
          extraMessage: 'Recopie maintenant le mot exactement comme la graphie officielle : il reviendra plus tard dans la session.'
        })}
        <form id="rewrite-form" autocomplete="off" style="margin-top:var(--space-5);">
          <div class="form-row">
            <label for="rewrite-input" class="form-label" style="text-align:center;">
              Recopie le mot : <strong>${escapeHtml(word.mot)}</strong>
            </label>
            <input
              id="rewrite-input"
              class="input-field input-field--spelling"
              type="text"
              spellcheck="false"
              autocorrect="off"
              autocapitalize="off"
              autocomplete="off"
              placeholder="${escapeHtml(word.mot)}"
              required
            />
          </div>
          <div id="rewrite-err-msg" role="alert" style="color:var(--color-red-dark);font-weight:700;text-align:center;min-height:22px;"></div>
          ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('rewrite') : ''}
          <div style="display:flex;justify-content:center;gap:12px;margin-top:var(--space-4);flex-wrap:wrap;">
            <button type="submit" class="btn btn-gold btn-lg">Valider la réécriture</button>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-skip-rewrite">Passer au mot suivant</button>
          </div>
        </form>
      `;
    } else {
      stageHtml = `
        ${renderFeedbackMarkup({
          evaluation: lastEvaluation,
          word,
          outcome: lastOutcome,
          ageBand: levelCfg.ageBand,
          pointsAwarded: lastPoints
        })}
        <div style="display:flex;justify-content:center;gap:12px;margin-top:var(--space-5);flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="btn-spell-feedback">🔤 Écouter l’épellation</button>
          <button type="button" class="btn btn-primary btn-lg" id="btn-next-word">
            ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
            <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
          </button>
        </div>
      `;
    }

    container.innerHTML = `
      <section class="activity-container" aria-label="La dictée du chef">
        ${renderActivityTopbar({ activityId: 'dictee', levelSlug })}
        ${renderAudioStatusNotice()}
        ${fallbackNotice ? `<div class="alert-box alert-box--info">${escapeHtml(fallbackNotice)}</div>` : ''}
        ${currentIndex === 0 && phase === 'answer' ? renderSessionSizeBar({ availableCount: poolWords.length, currentSize: sessionSize }) : ''}

        <div class="activity-progress-row">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="activity-step-label">
            Mot ${currentIndex + 1} / ${queue.length}${item.isReintroduction ? ' (reprise)' : ''}
          </span>
        </div>

        <div class="exercise-card">
          ${stageHtml}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'dictee', levelSlug, state, navigate });

    // Taille de session
    container.querySelectorAll('[data-session-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionSize = btn.getAttribute('data-session-size');
        initSession(sliceSessionWords(poolWords, sessionSize));
      });
    });

    if (phase === 'answer') {
      const inputEl = container.querySelector('#dictee-input');
      if (state.settings.showFrenchKeyboard) {
        bindFrenchKeyboard(container, inputEl);
      }
      inputEl?.focus();

      container.querySelector('#btn-play-word')?.addEventListener('click', () => speechEngine.speakWord(word.mot));
      container.querySelector('#btn-play-slow')?.addEventListener('click', () => speechEngine.speakWord(word.mot, { rate: 0.72 }));

      // Définition & nature lèvent les homophones sans pénaliser ; le nombre de lettres est une aide orthographique
      container.querySelector('#btn-hint-def')?.addEventListener('click', () => {
        showDef = !showDef;
        if (showDef) speechEngine.speakDefinition(word.definition);
        render();
      });
      container.querySelector('#btn-hint-nature')?.addEventListener('click', () => {
        showNature = !showNature;
        render();
      });
      container.querySelector('#btn-hint-length')?.addEventListener('click', () => {
        showLength = true;
        usedHint = true;
        render();
      });

      container.querySelector('#dictee-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = inputEl.value;
        const evalRes = evaluateSpelling(raw, word.mot);
        lastEvaluation = evalRes;

        if (evalRes.isExact) {
          const outcome = usedHint ? 'aided_success' : 'autonomous_success';
          const res = recordAttempt(profile, {
            wordId: word.id,
            levelSlug,
            activity: 'dictee',
            skillType: 'spelling_autonomous',
            outcome,
            sessionId,
            aided: usedHint,
            countsForMastery: !usedHint
          });
          saveState(state);
          tracker.recordResult(word, { ...res, outcome });
          lastOutcome = outcome;
          lastPoints = res.pointsAwarded;
          if (outcome === 'autonomous_success') soundEffects.playSuccess();
          else soundEffects.playAided();
          if (res.newlyUnlockedBadges.length) soundEffects.playBadge();
          announce('Bonne réponse !');
          phase = 'feedback';
          render();
        } else {
          const res = recordAttempt(profile, {
            wordId: word.id,
            levelSlug,
            activity: 'dictee',
            skillType: 'spelling_autonomous',
            outcome: 'error',
            sessionId,
            errorTypes: evalRes.errorTypes,
            countsForMastery: true
          });
          saveState(state);
          tracker.recordResult(word, { ...res, outcome: 'error' });
          // Réintroduction différée dans la session (après 3 autres mots)
          queue = scheduleDeferredReintroduction(queue, currentIndex, item, 3);
          soundEffects.playGentleError();
          announce(`Écart détecté. La graphie officielle est ${word.mot}.`, true);
          phase = 'rewrite';
          render();
        }
      });
    } else if (phase === 'rewrite') {
      const rwInput = container.querySelector('#rewrite-input');
      if (state.settings.showFrenchKeyboard) {
        bindFrenchKeyboard(container, rwInput);
      }
      rwInput?.focus();

      container.querySelector('#rewrite-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const check = evaluateSpelling(rwInput.value, word.mot);
        if (!check.isExact) {
          const errEl = container.querySelector('#rewrite-err-msg');
          if (errEl) errEl.textContent = `Vérifie bien chaque lettre et accent : ${word.mot}`;
          soundEffects.playGentleError();
          return;
        }
        const res = recordAttempt(profile, {
          wordId: word.id,
          levelSlug,
          activity: 'dictee',
          skillType: 'spelling_autonomous',
          outcome: 'copy_after_error',
          sessionId,
          countsForMastery: false
        });
        saveState(state);
        tracker.recordResult(word, { ...res, outcome: 'copy_after_error' });
        lastOutcome = 'copy_after_error';
        lastPoints = res.pointsAwarded;
        soundEffects.playAided();
        phase = 'feedback';
        render();
      });

      container.querySelector('#btn-skip-rewrite')?.addEventListener('click', () => {
        if (currentIndex < queue.length - 1) {
          currentIndex++;
          resetQuestionState();
          render();
          autoSpeakCurrent();
        } else {
          finishSession();
        }
      });
    } else {
      container.querySelector('#btn-spell-feedback')?.addEventListener('click', () => speechEngine.spellWord(word.mot));
      const nextBtn = container.querySelector('#btn-next-word');
      nextBtn?.focus();
      nextBtn?.addEventListener('click', () => {
        speechEngine.stop();
        if (currentIndex < queue.length - 1) {
          currentIndex++;
          resetQuestionState();
          render();
          autoSpeakCurrent();
        } else {
          finishSession();
        }
      });
    }
  }

  // Initialisation (ou reprise)
  if (resumeSession && Array.isArray(resumeSession.wordIds) && resumeSession.wordIds.length > 0) {
    const byId = new Map(poolWords.map((w) => [w.id, w]));
    const resumedWords = resumeSession.wordIds.map((id) => byId.get(id)).filter(Boolean);
    if (resumedWords.length > 0) {
      initSession(resumedWords, resumeSession.currentIndex || 0);
      return;
    }
  }
  initSession(sliceSessionWords(poolWords, sessionSize));
}
