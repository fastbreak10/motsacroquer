/**
 * Activité 4 — L'ingrédient manquant (Section 5.4)
 * - Compléter lettres, groupes, syllabes ou accents selon le niveau et la longueur du mot
 * - Choix guidés pour jeunes élèves (CP–CE1), saisie autonome ensuite (bascule possible)
 * - Lacunes variées (doubles consonnes, digrammes, accents, groupes internes)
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

const DIACRITIC_CHAR_RE = /[àâäæéèêëîïôöœùûüÿç]/;

/**
 * Construit une lacune pertinente et variée selon le mot et le niveau.
 */
export function buildGapChallenge(wordStr, ageBand) {
  const chars = Array.from(String(wordStr).normalize('NFC'));
  const len = chars.length;

  // 1. Repérer des motifs riches : doubles consonnes, digrammes, lettres accentuées, ligatures
  const candidates = [];

  for (let i = 0; i < len - 1; i++) {
    const pair = chars[i] + chars[i + 1];
    if (/^(ll|ss|tt|nn|mm|rr|pp|ff|cc|ph|ch|gn|qu|gu|au|ou|oi|ai|ei|an|en|in|on|th|rh)$/.test(pair)) {
      candidates.push({ start: i, end: i + 2, kind: 'group' });
    }
  }
  for (let i = 0; i < len; i++) {
    if (DIACRITIC_CHAR_RE.test(chars[i])) {
      candidates.push({ start: i, end: i + 1, kind: 'accent' });
    }
  }

  let gap;
  if (candidates.length > 0 && Math.random() < 0.75) {
    gap = candidates[Math.floor(Math.random() * candidates.length)];
  } else {
    // Choisir une tranche adaptée à la longueur et l'âge
    const maxSpan = ageBand === 'cycle2' ? 1 : (len >= 9 ? 3 : len >= 6 ? 2 : 1);
    const span = Math.min(maxSpan, Math.max(1, len - 2));
    const start = Math.max(0, Math.min(len - span, Math.floor(Math.random() * (len - span + 1))));
    gap = { start, end: start + span, kind: 'letters' };
  }

  // En cycle 2 sur mots très courts, limiter à 1 lettre si besoin
  if (len <= 3) {
    const idx = Math.min(len - 1, Math.max(0, gap.start));
    gap = { start: idx, end: idx + 1, kind: 'letters' };
  }

  const prefix = chars.slice(0, gap.start).join('');
  const missing = chars.slice(gap.start, gap.end).join('');
  const suffix = chars.slice(gap.end).join('');

  const choices = buildGapChoices(missing);
  return { prefix, missing, suffix, choices };
}

function buildGapChoices(missing) {
  const pool = new Set([missing]);
  const swaps = {
    é: ['è', 'e', 'ê'],
    è: ['é', 'e', 'ê'],
    ê: ['é', 'è', 'e'],
    à: ['a', 'â'],
    â: ['a', 'à'],
    î: ['i', 'ï'],
    ï: ['i', 'î'],
    ô: ['o', 'au'],
    û: ['u', 'ù'],
    œ: ['e', 'o', 'eu'],
    ç: ['c', 's', 'ss'],
    ll: ['l', 'il', 'tl'],
    ss: ['s', 'c', 'sc'],
    tt: ['t', 'd', 'th'],
    nn: ['n', 'm', 'gn'],
    mm: ['m', 'n', 'nm'],
    rr: ['r', 'rh', 'tr'],
    pp: ['p', 'b', 'ph'],
    ff: ['f', 'ph', 'v'],
    cc: ['c', 'q', 'sc'],
    ph: ['f', 'ff', 'p'],
    ch: ['sh', 'sc', 'c'],
    gn: ['ni', 'nn', 'ng'],
    qu: ['c', 'k', 'cu'],
    au: ['o', 'eau', 'ou'],
    ou: ['o', 'u', 'au'],
    oi: ['oa', 'ou', 'ai'],
    ai: ['è', 'ei', 'é'],
    ei: ['ai', 'é', 'è'],
    an: ['en', 'am', 'on'],
    en: ['an', 'em', 'in'],
    in: ['ain', 'en', 'un'],
    on: ['an', 'om', 'ou'],
    th: ['t', 'tt', 'd'],
    rh: ['r', 'rr', 'h']
  };

  if (swaps[missing]) {
    for (const alt of swaps[missing]) {
      if (pool.size < 4) pool.add(alt);
    }
  }

  const generic = missing.length === 1
    ? ['e', 'a', 'i', 'o', 'u', 'é', 'è', 's', 't', 'r', 'l', 'n', 'c']
    : ['er', 'en', 'an', 'ou', 'au', 'el', 'is', 'on', 'ss', 'll', 'ch'];

  for (const g of shuffleArray(generic)) {
    if (pool.size >= 4) break;
    if (g.length === missing.length || missing.length <= 2) {
      pool.add(g);
    }
  }

  // Fallback pour segments de 3 lettres
  if (pool.size < 4 && missing.length >= 2) {
    const chars = Array.from(missing);
    const alts = [
      chars.slice().reverse().join(''),
      chars[0] + 'e' + chars.slice(2).join(''),
      chars[0] + 'a' + chars.slice(2).join(''),
      chars[0] + 'i' + chars.slice(2).join('')
    ];
    for (const a of alts) {
      if (pool.size < 4 && a !== missing) pool.add(a);
    }
  }

  return shuffleArray(Array.from(pool).slice(0, 4));
}

export function mountIngredientActivity(container, { levelSlug, poolWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  let sessionSize = levelCfg.defaultSessionSize;
  let guidedMode = levelCfg.guidedDefault; // Choix guidés en CP–CE1, saisie autonome dès CE2
  let sessionId = createSessionId('ingredient');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  let challenge = null;
  let phase = 'play';
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;

  function loadWord() {
    const item = queue[currentIndex];
    if (!item) return;
    challenge = buildGapChallenge(item.word.mot, levelCfg.ageBand);
    phase = 'play';
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;
  }

  function initSession(wordsList) {
    sessionId = createSessionId('ingredient');
    queue = wordsList.map((w) => ({ word: w }));
    currentIndex = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'ingredient',
      activityTitle: 'L’ingrédient manquant',
      levelSlug
    });
    loadWord();
    render();
    if (state.settings.autoReadQuestions && queue[0]) {
      setTimeout(() => speechEngine.speakWord(queue[0].word.mot), 180);
    }
  }

  function submitAnswer(segmentValue) {
    const word = queue[currentIndex].word;
    const rebuilt = `${challenge.prefix}${segmentValue}${challenge.suffix}`;
    const evalRes = evaluateSpelling(rebuilt, word.mot);
    lastEvaluation = evalRes;

    if (evalRes.isExact) {
      // Choix guidé = réussite accompagnée ; saisie autonome = réussite autonome
      const outcome = guidedMode ? 'aided_success' : 'autonomous_success';
      const res = recordAttempt(profile, {
        wordId: word.id,
        levelSlug,
        activity: 'ingredient',
        skillType: guidedMode ? 'recognition' : 'spelling_autonomous',
        outcome,
        sessionId,
        aided: guidedMode,
        countsForMastery: !guidedMode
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
        activity: 'ingredient',
        skillType: guidedMode ? 'recognition' : 'spelling_autonomous',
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
          ${renderActivityTopbar({ activityId: 'ingredient', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot sélectionné</h3>
            <p>Sélectionne au moins un palier pour jouer à L’ingrédient manquant.</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'ingredient', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'ingredient', levelSlug, queue, currentIndex });

    const word = queue[currentIndex].word;
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);
    const blankDisplay = Array.from(challenge.missing).map(() => '_').join(' ');

    container.innerHTML = `
      <section class="activity-container" aria-label="L'ingrédient manquant">
        ${renderActivityTopbar({
          activityId: 'ingredient',
          levelSlug,
          extraRightHtml: `
            <button type="button" class="btn btn-sm ${guidedMode ? 'btn-lavender' : 'btn-mint'}" id="btn-toggle-gap-mode">
              ${guidedMode ? 'Mode : Choix guidés' : 'Mode : Saisie autonome'}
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
          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky" id="btn-gap-audio">🔊 Écouter le mot</button>
          </div>

          <p style="text-align:center;font-size:var(--text-sm);opacity:0.85;margin:0 0 var(--space-3);">
            <strong>${escapeHtml(word.nature)}</strong> — ${escapeHtml(word.definition)}
          </p>

          <div style="text-align:center;font-size:var(--text-3xl);font-weight:800;letter-spacing:0.06em;margin:var(--space-5) 0;">
            <span>${escapeHtml(challenge.prefix)}</span><span style="display:inline-block;padding:2px 12px;margin:0 3px;border-radius:10px;background:var(--surface-sky-soft);border:2px dashed var(--color-sky-dark);color:var(--color-sky-dark);">${escapeHtml(blankDisplay)}</span><span>${escapeHtml(challenge.suffix)}</span>
          </div>

          ${phase === 'play' ? (
            guidedMode
              ? `
                <div class="choices-grid" role="group" aria-label="Choix pour compléter le mot">
                  ${challenge.choices.map((ch) => `
                    <button type="button" class="choice-btn" data-gap-choice="${escapeHtml(ch)}">${escapeHtml(ch)}</button>
                  `).join('')}
                </div>
              `
              : `
                <form id="gap-form" autocomplete="off">
                  <div class="form-row">
                    <label for="gap-input" class="form-label" style="text-align:center;">
                      Complète les ${Array.from(challenge.missing).length} caractère(s) manquant(s) :
                    </label>
                    <input
                      id="gap-input"
                      class="input-field input-field--spelling"
                      type="text"
                      maxlength="${Math.max(6, challenge.missing.length + 3)}"
                      spellcheck="false"
                      autocorrect="off"
                      autocapitalize="off"
                      placeholder="Tape l’élément manquant…"
                      required
                    />
                  </div>
                  ${state.settings.showFrenchKeyboard ? renderFrenchKeyboardMarkup('gap') : ''}
                  <div style="display:flex;justify-content:center;margin-top:var(--space-4);">
                    <button type="submit" class="btn btn-primary btn-lg">Valider</button>
                  </div>
                </form>
              `
          ) : `
            ${renderFeedbackMarkup({
              evaluation: lastEvaluation,
              word,
              outcome: lastOutcome,
              ageBand: levelCfg.ageBand,
              pointsAwarded: lastPoints
            })}
            <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
              <button type="button" class="btn btn-primary btn-lg" id="btn-gap-next">
                ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
                <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
              </button>
            </div>
          `}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'ingredient', levelSlug, state, navigate });

    container.querySelector('#btn-toggle-gap-mode')?.addEventListener('click', () => {
      guidedMode = !guidedMode;
      render();
    });

    container.querySelectorAll('[data-session-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionSize = btn.getAttribute('data-session-size');
        initSession(sliceSessionWords(poolWords, sessionSize));
      });
    });

    container.querySelector('#btn-gap-audio')?.addEventListener('click', () => speechEngine.speakWord(word.mot));

    if (phase === 'play') {
      if (guidedMode) {
        container.querySelectorAll('[data-gap-choice]').forEach((btn) => {
          btn.addEventListener('click', () => submitAnswer(btn.getAttribute('data-gap-choice')));
        });
      } else {
        const inputEl = container.querySelector('#gap-input');
        if (state.settings.showFrenchKeyboard) bindFrenchKeyboard(container, inputEl);
        inputEl?.focus();
        container.querySelector('#gap-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          submitAnswer(inputEl.value);
        });
      }
    } else {
      const nextBtn = container.querySelector('#btn-gap-next');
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
