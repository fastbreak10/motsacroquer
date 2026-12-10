/**
 * Activité 10 — À vos lettres ! (Section 5.10)
 * - Écouter le mot et sélectionner les lettres dans l'ordre
 * - Chaque lettre / accent / signe sélectionné est nommé en français à voix haute
 * - Clavier guidé (adapté CP–CE1) ou clavier complet français (dès CE2), bascule libre
 * - Effacement, validation et correction précise
 * - Le mode guidé compte comme réussite accompagnée ; le clavier complet sans aide compte comme autonome
 * - Ne jamais présenter cette activité comme une mesure automatique de l'épellation orale
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { getFrenchCharInfo } from '../audio/frenchSpelling.js';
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

const FULL_ALPHABET_ROW1 = Array.from('azertyuiop');
const FULL_ALPHABET_ROW2 = Array.from('qsdfghjklm');
const FULL_ALPHABET_ROW3 = Array.from('wxcvbn');
const FULL_SPECIAL_ROW = ['à', 'â', 'ä', 'æ', 'é', 'è', 'ê', 'ë', 'î', 'ï', 'ô', 'ö', 'œ', 'ù', 'û', 'ü', 'ÿ', 'ç', "'", '-', ' '];

function buildGuidedKeys(wordStr) {
  const uniqueWordChars = Array.from(new Set(Array.from(wordStr.normalize('NFC').toLowerCase())));
  const distractorsPool = shuffleArray(['a', 'e', 'i', 'o', 'u', 'é', 'è', 's', 't', 'r', 'l', 'n', 'c', 'p', 'm']);
  const keys = new Set(uniqueWordChars);
  const extraNeeded = Math.min(4, Math.max(2, 10 - keys.size));
  for (const d of distractorsPool) {
    if (keys.size >= uniqueWordChars.length + extraNeeded) break;
    keys.add(d);
  }
  return Array.from(keys).sort((a, b) => a.localeCompare(b, 'fr'));
}

export function mountAVosLettresActivity(container, { levelSlug, poolWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  let sessionSize = levelCfg.defaultSessionSize;
  let guidedKeyboard = levelCfg.guidedDefault; // Guidé en CP–CE1, complet ensuite
  let sessionId = createSessionId('a-vos-lettres');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  let enteredChars = [];
  let lastSpokenLabel = '';
  let showDef = false;
  let phase = 'play';
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;
  let guidedKeySet = [];

  function loadWord() {
    const word = queue[currentIndex]?.word;
    if (!word) return;
    enteredChars = [];
    lastSpokenLabel = '';
    showDef = false;
    phase = 'play';
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;
    guidedKeySet = buildGuidedKeys(word.mot);
  }

  function initSession(wordsList) {
    sessionId = createSessionId('a-vos-lettres');
    queue = wordsList.map((w) => ({ word: w }));
    currentIndex = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'a-vos-lettres',
      activityTitle: 'À vos lettres !',
      levelSlug
    });
    loadWord();
    render();
    if (state.settings.autoReadQuestions && queue[0]) {
      setTimeout(() => speechEngine.speakWord(queue[0].word.mot), 180);
    }
  }

  function pressChar(ch) {
    if (phase !== 'play') return;
    const info = getFrenchCharInfo(ch);
    enteredChars.push(ch);
    lastSpokenLabel = `${info.char === ' ' ? 'Espace' : info.char} → « ${info.displayName} »`;
    speechEngine.speakLetter(ch);
    render();
  }

  function render() {
    if (queue.length === 0) {
      container.innerHTML = `
        <section class="activity-container">
          ${renderActivityTopbar({ activityId: 'a-vos-lettres', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot sélectionné</h3>
            <p>Coche au moins un palier pour jouer à À vos lettres !</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'a-vos-lettres', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'a-vos-lettres', levelSlug, queue, currentIndex });

    const word = queue[currentIndex].word;
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);

    const renderKeyBtn = (ch) => {
      const info = getFrenchCharInfo(ch);
      const label = ch === ' ' ? 'Espace' : ch;
      const wide = ch === ' ' ? ' fk-key--wide' : '';
      return `
        <button
          type="button"
          class="fk-key${wide}"
          data-avl-char="${escapeHtml(ch)}"
          aria-label="${escapeHtml(info.displayName)}"
          title="${escapeHtml(info.displayName)}"
          style="min-width:46px;min-height:46px;font-size:1.15rem;"
        >${escapeHtml(label)}</button>
      `;
    };

    const keyboardHtml = guidedKeyboard
      ? `
        <div class="french-keyboard">
          <div class="french-keyboard-header">
            <span>Clavier guidé (chaque touche prononce son nom en français)</span>
            <span>Réussite accompagnée</span>
          </div>
          <div class="french-keyboard-keys" style="gap:8px;">
            ${guidedKeySet.map(renderKeyBtn).join('')}
          </div>
        </div>
      `
      : `
        <div class="french-keyboard">
          <div class="french-keyboard-header">
            <span>Clavier complet français (chaque touche prononce son nom en français)</span>
            <span>Autonome</span>
          </div>
          <div class="french-keyboard-keys" style="margin-bottom:6px;">${FULL_ALPHABET_ROW1.map(renderKeyBtn).join('')}</div>
          <div class="french-keyboard-keys" style="margin-bottom:6px;">${FULL_ALPHABET_ROW2.map(renderKeyBtn).join('')}</div>
          <div class="french-keyboard-keys" style="margin-bottom:10px;">${FULL_ALPHABET_ROW3.map(renderKeyBtn).join('')}</div>
          <div class="french-keyboard-keys">${FULL_SPECIAL_ROW.map(renderKeyBtn).join('')}</div>
        </div>
      `;

    container.innerHTML = `
      <section class="activity-container" aria-label="À vos lettres !">
        ${renderActivityTopbar({
          activityId: 'a-vos-lettres',
          levelSlug,
          extraRightHtml: `
            <button type="button" class="btn btn-sm ${guidedKeyboard ? 'btn-lavender' : 'btn-mint'}" id="btn-toggle-avl-kbd">
              ${guidedKeyboard ? 'Clavier : Guidé' : 'Clavier : Complet'}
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
          <p style="text-align:center;font-size:var(--text-xs);opacity:0.8;margin:0 0 var(--space-3);">
            Entraînement aux noms français des lettres et signes (ne remplace pas une évaluation orale devant jury).
          </p>

          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky btn-lg" id="btn-avl-audio">🔊 Écouter le mot</button>
            <button type="button" class="btn btn-sm ${showDef ? 'btn-lavender' : ''}" id="btn-avl-def" aria-pressed="${showDef}">
              ${showDef ? 'Masquer définition' : 'Définition'}
            </button>
          </div>

          ${showDef ? `<div class="hint-box"><strong>${escapeHtml(word.nature)}</strong> — ${escapeHtml(word.definition)}</div>` : ''}

          <div class="letter-slots" aria-label="Lettres sélectionnées" style="min-height:64px;">
            ${enteredChars.length > 0
              ? enteredChars.map((ch, i) => `
                  <span class="letter-slot letter-slot--filled" style="cursor:default;" aria-label="Lettre ${i + 1} : ${escapeHtml(getFrenchCharInfo(ch).displayName)}">
                    ${escapeHtml(ch === ' ' ? '␣' : ch)}
                  </span>
                `).join('')
              : `<span style="opacity:0.65;align-self:center;font-weight:700;">Sélectionne les lettres dans l’ordre ci-dessous…</span>`
            }
          </div>

          <div style="text-align:center;min-height:26px;font-weight:700;font-size:var(--text-sm);color:var(--color-sky-dark);margin-bottom:var(--space-2);" aria-live="polite">
            ${lastSpokenLabel ? `🔊 ${escapeHtml(lastSpokenLabel)}` : ''}
          </div>

          ${phase === 'play' ? `
            ${keyboardHtml}
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:var(--space-5);">
              <button type="button" class="btn btn-sm" id="btn-avl-back" ${enteredChars.length === 0 ? 'disabled' : ''}>⌫ Effacer</button>
              <button type="button" class="btn btn-sm" id="btn-avl-clear" ${enteredChars.length === 0 ? 'disabled' : ''}>Tout effacer</button>
              <button type="button" class="btn btn-primary btn-lg" id="btn-avl-validate" ${enteredChars.length === 0 ? 'disabled' : ''}>Valider</button>
            </div>
          ` : `
            ${renderFeedbackMarkup({
              evaluation: lastEvaluation,
              word,
              outcome: lastOutcome,
              ageBand: levelCfg.ageBand,
              pointsAwarded: lastPoints
            })}
            <div style="display:flex;justify-content:center;gap:10px;margin-top:var(--space-5);flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" id="btn-avl-spell">🔤 Écouter l’épellation complète</button>
              <button type="button" class="btn btn-primary btn-lg" id="btn-avl-next">
                ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
                <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
              </button>
            </div>
          `}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'a-vos-lettres', levelSlug, state, navigate });

    container.querySelector('#btn-toggle-avl-kbd')?.addEventListener('click', () => {
      guidedKeyboard = !guidedKeyboard;
      render();
    });

    container.querySelectorAll('[data-session-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionSize = btn.getAttribute('data-session-size');
        initSession(sliceSessionWords(poolWords, sessionSize));
      });
    });

    container.querySelector('#btn-avl-audio')?.addEventListener('click', () => speechEngine.speakWord(word.mot));
    container.querySelector('#btn-avl-def')?.addEventListener('click', () => { showDef = !showDef; render(); });

    if (phase === 'play') {
      container.querySelectorAll('[data-avl-char]').forEach((btn) => {
        btn.addEventListener('click', () => pressChar(btn.getAttribute('data-avl-char')));
      });

      container.querySelector('#btn-avl-back')?.addEventListener('click', () => {
        enteredChars.pop();
        render();
      });

      container.querySelector('#btn-avl-clear')?.addEventListener('click', () => {
        enteredChars = [];
        lastSpokenLabel = '';
        render();
      });

      container.querySelector('#btn-avl-validate')?.addEventListener('click', () => {
        const built = enteredChars.join('');
        const evalRes = evaluateSpelling(built, word.mot);
        lastEvaluation = evalRes;

        if (evalRes.isExact) {
          // Section 5.10 : mode guidé = réussite accompagnée ; clavier complet sans aide = réussite autonome
          const outcome = guidedKeyboard ? 'aided_success' : 'autonomous_success';
          const res = recordAttempt(profile, {
            wordId: word.id,
            levelSlug,
            activity: 'a-vos-lettres',
            skillType: guidedKeyboard ? 'recognition' : 'spelling_autonomous',
            outcome,
            sessionId,
            aided: guidedKeyboard,
            countsForMastery: !guidedKeyboard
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
            activity: 'a-vos-lettres',
            skillType: guidedKeyboard ? 'recognition' : 'spelling_autonomous',
            outcome: 'error',
            sessionId,
            errorTypes: evalRes.errorTypes,
            countsForMastery: !guidedKeyboard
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
    } else {
      container.querySelector('#btn-avl-spell')?.addEventListener('click', () => speechEngine.spellWord(word.mot));
      const nextBtn = container.querySelector('#btn-avl-next');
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
