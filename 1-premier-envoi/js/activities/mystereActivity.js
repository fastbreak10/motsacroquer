/**
 * Activité 5 — Le mot mystère (Section 5.5)
 * - Retrouver le mot à partir de sa définition officielle
 * - Choix guidés pour CP–CE1, récupération libre dès CE2 (bascule possible)
 * - Indices facultatifs : nature, initiale, longueur, dévoiler une lettre
 * - Levée des ambiguïtés avant de noter (affiche la nature d'emblée en cas de définitions proches)
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { evaluateSpelling } from '../core/correction.js';
import { recordAttempt } from '../core/progression.js';
import { createSessionId, shuffleArray, sliceSessionWords } from '../core/sessionManager.js';
import { getActiveProfile, saveState } from '../core/storage.js';
import { renderFrenchKeyboardMarkup, bindFrenchKeyboard } from '../components/frenchKeyboard.js';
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

export function mountMystereActivity(container, { levelSlug, poolWords, allWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  let sessionSize = levelCfg.defaultSessionSize;
  let guidedMode = levelCfg.guidedDefault; // Choix guidés CP–CE1, libre ensuite
  let sessionId = createSessionId('mystere');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  let phase = 'play';
  let choices = [];
  let hintNature = false;
  let hintInitial = false;
  let hintLength = false;
  let revealedLettersCount = 0;
  let usedOrthographicHint = false;
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;

  function loadWord() {
    const word = queue[currentIndex]?.word;
    if (!word) return;
    phase = 'play';
    // Levée d'ambiguïté : si un autre mot du niveau a une définition très courte/proche, on montre la nature d'emblée sans pénalité
    hintNature = word.definition.length < 36;
    hintInitial = false;
    hintLength = false;
    revealedLettersCount = 0;
    usedOrthographicHint = false;
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;

    // 3 autres mots du niveau pour le mode guidé (de préférence même nature)
    const sameNature = allWords.filter((w) => w.id !== word.id && w.nature === word.nature);
    const others = allWords.filter((w) => w.id !== word.id);
    const distractors = shuffleArray(sameNature.length >= 3 ? sameNature : others).slice(0, 3);
    choices = shuffleArray([word, ...distractors]);
  }

  function initSession(wordsList) {
    sessionId = createSessionId('mystere');
    queue = wordsList.map((w) => ({ word: w }));
    currentIndex = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'mystere',
      activityTitle: 'Le mot mystère',
      levelSlug
    });
    loadWord();
    render();
  }

  function submitAnswer(rawInput) {
    const word = queue[currentIndex].word;
    const evalRes = evaluateSpelling(rawInput, word.mot);
    lastEvaluation = evalRes;

    if (evalRes.isExact) {
      const aided = guidedMode || usedOrthographicHint;
      const outcome = aided ? 'aided_success' : 'autonomous_success';
      const res = recordAttempt(profile, {
        wordId: word.id,
        levelSlug,
        activity: 'mystere',
        skillType: aided ? 'comprehension' : 'spelling_autonomous',
        outcome,
        sessionId,
        aided,
        countsForMastery: !aided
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
        activity: 'mystere',
        skillType: guidedMode ? 'comprehension' : 'spelling_autonomous',
        outcome: 'error',
        sessionId,
        errorTypes: evalRes.errorTypes,
        countsForMastery: !guidedMode
      });
      saveState(state);
      tracker.recordResult(word, { ...res, outcome: 'error' });
      lastOutcome = 'error';
      lastPoints = 0;
      soundEffects.playGentleError();
    }
    phase = 'feedback';
    render();
  }

  function render() {
    if (queue.length === 0) {
      container.innerHTML = `
        <section class="activity-container">
          ${renderActivityTopbar({ activityId: 'mystere', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot sélectionné</h3>
            <p>Sélectionne au moins un palier pour jouer au Mot mystère.</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'mystere', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'mystere', levelSlug, queue, currentIndex });

    const word = queue[currentIndex].word;
    const chars = Array.from(word.mot);
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);

    const maskedPattern = chars.map((c, idx) => {
      if (/[-' ]/.test(c)) return c;
      if (idx === 0 && hintInitial) return c;
      if (idx < revealedLettersCount) return c;
      return '_';
    }).join(' ');

    container.innerHTML = `
      <section class="activity-container" aria-label="Le mot mystère">
        ${renderActivityTopbar({
          activityId: 'mystere',
          levelSlug,
          extraRightHtml: `
            <button type="button" class="btn btn-sm ${guidedMode ? 'btn-lavender' : 'btn-mint'}" id="btn-toggle-mystere-mode">
              ${guidedMode ? 'Mode : Choix guidés' : 'Mode : Récupération libre'}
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
          <p style="text-align:center;font-size:var(--text-sm);font-weight:700;opacity:0.75;margin:0 0 8px;">DÉFINITION OFFICIELLE</p>
          <p style="text-align:center;font-size:var(--text-xl);font-weight:700;margin:0 auto var(--space-4);max-width:640px;">
            ${escapeHtml(word.definition)}
          </p>

          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sm btn-sky" id="btn-mystere-read-def">🔊 Écouter la définition</button>
          </div>

          ${phase === 'play' ? `
            <div class="hint-bar">
              <button type="button" class="btn btn-sm ${hintNature ? 'btn-lavender' : ''}" id="btn-m-nature">Nature</button>
              <button type="button" class="btn btn-sm ${hintInitial ? 'btn-lavender' : ''}" id="btn-m-initial">Initiale (aide)</button>
              <button type="button" class="btn btn-sm ${hintLength ? 'btn-lavender' : ''}" id="btn-m-length">Longueur (aide)</button>
              ${!guidedMode ? `<button type="button" class="btn btn-sm" id="btn-m-letter">+1 lettre (aide)</button>` : ''}
            </div>

            ${(hintNature || hintInitial || hintLength || revealedLettersCount > 0) ? `
              <div class="hint-box">
                ${hintNature ? `<div><strong>Nature :</strong> ${escapeHtml(word.nature)}</div>` : ''}
                ${hintLength ? `<div><strong>Longueur :</strong> ${chars.length} caractères</div>` : ''}
                ${(hintInitial || revealedLettersCount > 0) ? `<div style="font-size:var(--text-lg);font-weight:800;letter-spacing:0.15em;margin-top:4px;">${escapeHtml(maskedPattern)}</div>` : ''}
              </div>
            ` : ''}

            ${guidedMode
              ? `
                <div class="choices-grid" role="group" aria-label="Propositions de mots">
                  ${choices.map((c) => `
                    <button type="button" class="choice-btn" data-mystere-choice="${escapeHtml(c.mot)}">${escapeHtml(c.mot)}</button>
                  `).join('')}
                </div>
              `
              : `
                <form id="mystere-form" autocomplete="off">
                  <div class="form-row">
                    <label for="mystere-input" class="form-label" style="text-align:center;">Quel est ce mot ?</label>
                    <input
                      id="mystere-input"
                      class="input-field input-field--spelling"
                      type="text"
                      spellcheck="false"
                      autocorrect="off"
                      autocapitalize="off"
                      placeholder="Tape le mot mystère…"
                      required
                    />
                  </div>
                  ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('mystere') : ''}
                  <div style="display:flex;justify-content:center;margin-top:var(--space-4);">
                    <button type="submit" class="btn btn-primary btn-lg">Valider</button>
                  </div>
                </form>
              `
            }
          ` : `
            ${renderFeedbackMarkup({
              evaluation: lastEvaluation,
              word,
              outcome: lastOutcome,
              ageBand: levelCfg.ageBand,
              pointsAwarded: lastPoints
            })}
            <div style="display:flex;justify-content:center;gap:10px;margin-top:var(--space-5);flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" id="btn-mystere-hear">🔊 Écouter le mot</button>
              <button type="button" class="btn btn-primary btn-lg" id="btn-mystere-next">
                ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
                <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
              </button>
            </div>
          `}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'mystere', levelSlug, state, navigate });

    container.querySelector('#btn-toggle-mystere-mode')?.addEventListener('click', () => {
      guidedMode = !guidedMode;
      render();
    });

    container.querySelectorAll('[data-session-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionSize = btn.getAttribute('data-session-size');
        initSession(sliceSessionWords(poolWords, sessionSize));
      });
    });

    container.querySelector('#btn-mystere-read-def')?.addEventListener('click', () => speechEngine.speakDefinition(word.definition));

    if (phase === 'play') {
      container.querySelector('#btn-m-nature')?.addEventListener('click', () => { hintNature = true; render(); });
      container.querySelector('#btn-m-initial')?.addEventListener('click', () => { hintInitial = true; usedOrthographicHint = true; render(); });
      container.querySelector('#btn-m-length')?.addEventListener('click', () => { hintLength = true; usedOrthographicHint = true; render(); });
      container.querySelector('#btn-m-letter')?.addEventListener('click', () => {
        if (revealedLettersCount < chars.length - 1) {
          revealedLettersCount = Math.max(1, revealedLettersCount + 1);
          usedOrthographicHint = true;
          render();
        }
      });

      if (guidedMode) {
        container.querySelectorAll('[data-mystere-choice]').forEach((btn) => {
          btn.addEventListener('click', () => submitAnswer(btn.getAttribute('data-mystere-choice')));
        });
      } else {
        const inputEl = container.querySelector('#mystere-input');
        if (state.settings.showFrenchKeyboard) bindFrenchKeyboard(container, inputEl);
        inputEl?.focus();
        container.querySelector('#mystere-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          submitAnswer(inputEl.value);
        });
      }
    } else {
      container.querySelector('#btn-mystere-hear')?.addEventListener('click', () => speechEngine.speakWord(word.mot));
      const nextBtn = container.querySelector('#btn-mystere-next');
      nextBtn?.focus();
      nextBtn?.addEventListener('click', () => {
        speechEngine.stop();
        if (currentIndex < queue.length - 1) {
          currentIndex++;
          loadWord();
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
