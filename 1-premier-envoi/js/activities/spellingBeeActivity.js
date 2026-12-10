/**
 * Activité 9 — Le Grand Spelling Bee (Section 5.9 & Décision A3 validée)
 * - Mode écrit autonome : 10 / 20 / 25 / tous les mots, aléatoire sans doublon.
 *   Règlement concours strict par défaut : répétition du mot, définition officielle et nature
 *   uniquement ; aucune aide orthographique ni reprise ; accents/ligatures/traits d'union stricts.
 * - Mode oral avec jury humain : mot caché à l'élève, révélation côté jury, définition,
 *   épellation française complète lettre par lettre, validation manuelle Correct/Incorrect, Suivant.
 * - Aucune reconnaissance vocale imposée ; règles configurables.
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { decomposeWordForSpelling } from '../audio/frenchSpelling.js';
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
  createSessionTracker
} from './activityHelpers.js';

export function mountSpellingBeeActivity(container, { levelSlug, poolWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  // Configuration initiale
  let contestMode = 'written'; // 'written' | 'oral'
  let sessionSize = Math.min(10, poolWords.length) || 10;
  let rules = { ...state.settings.spellingBeeRules };

  let stage = 'setup'; // 'setup' | 'running' | 'summary'
  let sessionId = createSessionId('spelling-bee');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  // État écrit
  let showDef = false;
  let showNature = false;
  let writtenPhase = 'answer'; // 'answer' | 'feedback'
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;

  // État oral (jury humain)
  let juryRevealed = false;
  let oralValidated = null; // null | 'oral_success' | 'oral_error'

  function startContest() {
    sessionId = createSessionId(`bee_${contestMode}`);
    const uniqueShuffled = shuffleArray(poolWords);
    const chosen = sliceSessionWords(uniqueShuffled, sessionSize);
    queue = chosen.map((w) => ({ word: w }));
    currentIndex = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'spelling-bee',
      activityTitle: contestMode === 'written' ? 'Le Grand Spelling Bee (Écrit)' : 'Le Grand Spelling Bee (Oral — Jury)',
      levelSlug,
      isOralMode: contestMode === 'oral'
    });
    stage = 'running';
    resetQuestion();
    render();
    if (contestMode === 'written' && state.settings.autoReadQuestions && queue[0]) {
      setTimeout(() => speechEngine.speakWord(queue[0].word.mot), 200);
    }
  }

  function resetQuestion() {
    showDef = false;
    showNature = false;
    writtenPhase = 'answer';
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;
    juryRevealed = false;
    oralValidated = null;
  }

  function render() {
    if (poolWords.length === 0) {
      container.innerHTML = `
        <section class="activity-container">
          ${renderActivityTopbar({ activityId: 'spelling-bee', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot sélectionné</h3>
            <p>Sélectionne au moins un palier pour lancer Le Grand Spelling Bee.</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'spelling-bee', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    if (stage === 'setup') {
      container.innerHTML = `
        <section class="activity-container" aria-label="Préparation du Grand Spelling Bee">
          ${renderActivityTopbar({ activityId: 'spelling-bee', levelSlug })}
          ${renderAudioStatusNotice()}

          <div class="card">
            <h2 style="margin-bottom:var(--space-2);">Choisis ton format de concours</h2>
            <p style="margin-top:0;font-size:var(--text-sm);opacity:0.85;">
              Règlement par défaut : <strong>mode concours strict</strong> (répétition, définition officielle et nature grammaticale uniquement, aucune aide orthographique ni reprise, sans chronomètre obligatoire).
            </p>

            <div class="choices-grid" style="margin:var(--space-4) 0;">
              <button type="button" class="choice-btn ${contestMode === 'written' ? 'choice-btn--correct' : ''}" data-bee-mode="written" aria-pressed="${contestMode === 'written'}">
                ✍️ Mode écrit autonome
                <div style="font-size:var(--text-xs);font-weight:600;margin-top:4px;">Tu écoutes et écris seul(e) chaque mot.</div>
              </button>
              <button type="button" class="choice-btn ${contestMode === 'oral' ? 'choice-btn--correct' : ''}" data-bee-mode="oral" aria-pressed="${contestMode === 'oral'}">
                🎤 Mode oral avec jury humain
                <div style="font-size:var(--text-xs);font-weight:600;margin-top:4px;">Un enseignant, parent ou camarade lit et valide l’épellation.</div>
              </button>
            </div>

            ${renderSessionSizeBar({
              availableCount: poolWords.length,
              currentSize: sessionSize,
              sizes: APP_CONFIG.spellingBeeSizes,
              label: 'Nombre de mots (sans doublon)'
            })}

            <details style="margin:var(--space-4) 0;">
              <summary style="cursor:pointer;font-weight:700;font-size:var(--text-sm);">Règles du concours configurables</summary>
              <div style="padding-top:12px;">
                <label class="switch-row">
                  <span>Autoriser la répétition audio du mot</span>
                  <input type="checkbox" id="rule-repeat" ${rules.allowRepeat ? 'checked' : ''} />
                </label>
                <label class="switch-row">
                  <span>Autoriser la demande de définition officielle</span>
                  <input type="checkbox" id="rule-def" ${rules.allowDefinition ? 'checked' : ''} />
                </label>
                <label class="switch-row">
                  <span>Autoriser la demande de nature grammaticale</span>
                  <input type="checkbox" id="rule-nature" ${rules.allowNature ? 'checked' : ''} />
                </label>
              </div>
            </details>

            <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
              <button type="button" class="btn btn-gold btn-lg" id="btn-start-bee">
                Lancer Le Grand Spelling Bee
              </button>
            </div>
          </div>
        </section>
      `;

      bindActivityTopbar(container, { activityId: 'spelling-bee', levelSlug, state, navigate });

      container.querySelectorAll('[data-bee-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          contestMode = btn.getAttribute('data-bee-mode');
          render();
        });
      });

      container.querySelectorAll('[data-session-size]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sessionSize = btn.getAttribute('data-session-size');
          render();
        });
      });

      container.querySelector('#rule-repeat')?.addEventListener('change', (e) => { rules.allowRepeat = e.target.checked; });
      container.querySelector('#rule-def')?.addEventListener('change', (e) => { rules.allowDefinition = e.target.checked; });
      container.querySelector('#rule-nature')?.addEventListener('change', (e) => { rules.allowNature = e.target.checked; });

      container.querySelector('#btn-start-bee')?.addEventListener('click', () => startContest());
      return;
    }

    const word = queue[currentIndex].word;
    const pct = Math.round(((currentIndex + ((contestMode === 'written' && writtenPhase === 'feedback') || oralValidated ? 1 : 0)) / queue.length) * 100);

    if (contestMode === 'written') {
      container.innerHTML = `
        <section class="activity-container" aria-label="Le Grand Spelling Bee — Mode écrit">
          ${renderActivityTopbar({ activityId: 'spelling-bee', levelSlug })}
          ${renderAudioStatusNotice()}

          <div class="activity-progress-row">
            <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
            <span class="activity-step-label">Mot ${currentIndex + 1} / ${queue.length} · Concours strict</span>
          </div>

          <div class="exercise-card">
            ${writtenPhase === 'answer' ? `
              <div class="audio-controls-bar">
                <button type="button" class="btn btn-sky btn-lg" id="btn-bee-play" ${!rules.allowRepeat ? 'disabled' : ''}>🔊 Écouter le mot</button>
              </div>

              <div class="hint-bar">
                ${rules.allowDefinition ? `<button type="button" class="btn btn-sm ${showDef ? 'btn-lavender' : ''}" id="btn-bee-def">Définition officielle</button>` : ''}
                ${rules.allowNature ? `<button type="button" class="btn btn-sm ${showNature ? 'btn-lavender' : ''}" id="btn-bee-nature">Nature grammaticale</button>` : ''}
              </div>

              ${(showDef || showNature) ? `
                <div class="hint-box">
                  ${showNature ? `<div><strong>Nature :</strong> ${escapeHtml(word.nature)}</div>` : ''}
                  ${showDef ? `<div><strong>Définition :</strong> ${escapeHtml(word.definition)}</div>` : ''}
                </div>
              ` : ''}

              <form id="bee-written-form" autocomplete="off">
                <div class="form-row">
                  <label for="bee-input" class="form-label" style="text-align:center;">Écris le mot officiel sans aucune aide orthographique :</label>
                  <input id="bee-input" class="input-field input-field--spelling" type="text" spellcheck="false" autocorrect="off" autocapitalize="off" required />
                </div>
                ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('bee') : ''}
                <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
                  <button type="submit" class="btn btn-primary btn-lg">Valider définitivement</button>
                </div>
              </form>
            ` : `
              ${renderFeedbackMarkup({
                evaluation: lastEvaluation,
                word,
                outcome: lastOutcome,
                ageBand: levelCfg.ageBand,
                pointsAwarded: lastPoints
              })}
              <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
                <button type="button" class="btn btn-primary btn-lg" id="btn-bee-next">
                  ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan du concours'}
                  <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
                </button>
              </div>
            `}
          </div>
        </section>
      `;

      bindActivityTopbar(container, { activityId: 'spelling-bee', levelSlug, state, navigate });

      if (writtenPhase === 'answer') {
        const inputEl = container.querySelector('#bee-input');
        if (state.settings.showFrenchKeyboard) bindFrenchKeyboard(container, inputEl);
        inputEl?.focus();

        container.querySelector('#btn-bee-play')?.addEventListener('click', () => speechEngine.speakWord(word.mot));
        container.querySelector('#btn-bee-def')?.addEventListener('click', () => {
          showDef = true;
          speechEngine.speakDefinition(word.definition);
          render();
        });
        container.querySelector('#btn-bee-nature')?.addEventListener('click', () => {
          showNature = true;
          render();
        });

        container.querySelector('#bee-written-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const evalRes = evaluateSpelling(inputEl.value, word.mot);
          lastEvaluation = evalRes;
          const outcome = evalRes.isExact ? 'autonomous_success' : 'error';
          const res = recordAttempt(profile, {
            wordId: word.id,
            levelSlug,
            activity: 'spelling-bee',
            skillType: 'spelling_autonomous',
            outcome,
            sessionId,
            aided: false,
            errorTypes: evalRes.errorTypes,
            countsForMastery: true
          });
          saveState(state);
          tracker.recordResult(word, { ...res, outcome });
          lastOutcome = outcome;
          lastPoints = res.pointsAwarded;
          if (evalRes.isExact) soundEffects.playSuccess();
          else soundEffects.playGentleError();
          writtenPhase = 'feedback';
          render();
        });
      } else {
        const nextBtn = container.querySelector('#btn-bee-next');
        nextBtn?.focus();
        nextBtn?.addEventListener('click', () => {
          speechEngine.stop();
          if (currentIndex < queue.length - 1) {
            currentIndex++;
            resetQuestion();
            render();
            if (state.settings.autoReadQuestions) {
              setTimeout(() => speechEngine.speakWord(queue[currentIndex].word.mot), 180);
            }
          } else {
            const summary = tracker.finalize(state);
            renderSessionSummary(container, summary, {
              onRestart: () => { stage = 'setup'; render(); },
              onReviewErrors: (errs) => {
                queue = errs.map((w) => ({ word: w }));
                currentIndex = 0;
                tracker = createSessionTracker({ sessionId: createSessionId('bee_retry'), activityId: 'spelling-bee', activityTitle: 'Reprise erreurs — Spelling Bee', levelSlug });
                resetQuestion();
                render();
              },
              onBackLevel: () => navigate(`#/niveau/${levelSlug}`)
            });
          }
        });
      }
      return;
    }

    // MODE ORAL AVEC JURY HUMAIN
    const spellingParts = decomposeWordForSpelling(word.mot);
    container.innerHTML = `
      <section class="activity-container" aria-label="Le Grand Spelling Bee — Mode oral avec jury">
        ${renderActivityTopbar({ activityId: 'spelling-bee', levelSlug })}

        <div class="activity-progress-row">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="activity-step-label">Mot ${currentIndex + 1} / ${queue.length} · Jury humain</span>
        </div>

        <div class="jury-secret-panel">
          <p style="margin:0 0 var(--space-3);font-size:var(--text-sm);font-weight:700;">
            Mode Jury — Tourne l’écran vers le jury pour que l’élève ne voie pas le mot.
          </p>

          ${!juryRevealed ? `
            <div style="padding:var(--space-6) 0;">
              <p style="font-size:var(--text-xl);font-weight:800;margin-bottom:var(--space-4);">Mot n° ${currentIndex + 1} prêt (masqué à l’élève)</p>
              <button type="button" class="btn btn-primary btn-lg" id="btn-jury-reveal">👁️ Révéler côté jury</button>
            </div>
          ` : `
            <div style="background:var(--color-white);border:2px solid var(--color-ink);border-radius:var(--radius-md);padding:var(--space-5);margin-bottom:var(--space-4);">
              <div style="font-size:var(--text-xs);font-weight:700;opacity:0.75;">N° ${word.numero} · Palier ${word.palier} · ${escapeHtml(word.nature)}</div>
              <div style="font-size:var(--text-3xl);font-weight:800;margin:6px 0;">${escapeHtml(word.mot)}</div>
              <p style="margin:0 0 var(--space-4);">${escapeHtml(word.definition)}</p>

              <div style="font-size:var(--text-xs);font-weight:700;text-transform:uppercase;opacity:0.75;">Épellation exacte attendue :</div>
              <div class="jury-spelling-strip">
                ${spellingParts.map((p) => `
                  <span class="jury-letter-chip">
                    ${escapeHtml(p.char === ' ' ? '␣' : p.char)}
                    <small>${escapeHtml(p.displayName)}</small>
                  </span>
                `).join('')}
              </div>

              <div class="audio-controls-bar" style="margin-bottom:0;">
                <button type="button" class="btn btn-sm btn-sky" id="btn-jury-speak">🔊 Prononcer le mot</button>
                <button type="button" class="btn btn-sm" id="btn-jury-hide">Masquer</button>
              </div>
            </div>

            ${!oralValidated ? `
              <div style="display:flex;justify-content:center;gap:var(--space-4);flex-wrap:wrap;">
                <button type="button" class="btn btn-mint btn-lg" id="btn-oral-ok">✓ Épellation correcte</button>
                <button type="button" class="btn btn-danger btn-lg" id="btn-oral-ko">✕ Erreur d’épellation</button>
              </div>
            ` : `
              <div class="alert-box ${oralValidated === 'oral_success' ? 'alert-box--success' : 'alert-box--error'}">
                <strong>${oralValidated === 'oral_success' ? '✓ Validé par le jury (réussite orale enregistrée).' : '✕ Erreur enregistrée dans le profil pour révision.'}</strong>
              </div>
              <button type="button" class="btn btn-primary btn-lg" id="btn-oral-next">
                ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Terminer et voir le bilan'}
                <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
              </button>
            `}
          `}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'spelling-bee', levelSlug, state, navigate });

    container.querySelector('#btn-jury-reveal')?.addEventListener('click', () => { juryRevealed = true; render(); });
    container.querySelector('#btn-jury-hide')?.addEventListener('click', () => { juryRevealed = false; render(); });
    container.querySelector('#btn-jury-speak')?.addEventListener('click', () => speechEngine.speakWord(word.mot));

    const recordOral = (outcome) => {
      const res = recordAttempt(profile, {
        wordId: word.id,
        levelSlug,
        activity: 'spelling-bee',
        skillType: 'oral_jury',
        outcome,
        sessionId,
        countsForMastery: false
      });
      saveState(state);
      tracker.recordResult(word, { ...res, outcome });
      oralValidated = outcome;
      if (outcome === 'oral_success') soundEffects.playSuccess();
      else soundEffects.playGentleError();
      render();
    };

    container.querySelector('#btn-oral-ok')?.addEventListener('click', () => recordOral('oral_success'));
    container.querySelector('#btn-oral-ko')?.addEventListener('click', () => recordOral('oral_error'));
    container.querySelector('#btn-oral-next')?.addEventListener('click', () => {
      speechEngine.stop();
      if (currentIndex < queue.length - 1) {
        currentIndex++;
        resetQuestion();
        render();
      } else {
        const summary = tracker.finalize(state);
        renderSessionSummary(container, summary, {
          onRestart: () => { stage = 'setup'; render(); },
          onReviewErrors: (errs) => {
            queue = errs.map((w) => ({ word: w }));
            currentIndex = 0;
            tracker = createSessionTracker({ sessionId: createSessionId('bee_oral_retry'), activityId: 'spelling-bee', activityTitle: 'Reprise orale — Spelling Bee', levelSlug, isOralMode: true });
            resetQuestion();
            render();
          },
          onBackLevel: () => navigate(`#/niveau/${levelSlug}`)
        });
      }
    });
  }

  render();
}
