/**
 * Activité 3 — La salade de lettres (Section 5.3)
 * - Mélanger les lettres (permutation garantie différente du mot si possible)
 * - Reconstruire par clic OU glisser-déposer (alternative clic toujours présente pour WCAG 2.2 AA)
 * - Lettres identiques interchangeables, accents/signes conservés
 * - Audio et définition facultatifs
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { evaluateSpelling } from '../core/correction.js';
import { recordAttempt } from '../core/progression.js';
import { createSessionId, shuffleArray, sliceSessionWords } from '../core/sessionManager.js';
import { getActiveProfile, saveState } from '../core/storage.js';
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

export function scrambleWordChars(word) {
  const chars = Array.from(String(word).normalize('NFC'));
  const distinct = new Set(chars);
  if (distinct.size <= 1) {
    return chars.map((char, idx) => ({ id: `t_${idx}`, char }));
  }
  let shuffled = chars;
  for (let tries = 0; tries < 15; tries++) {
    shuffled = shuffleArray(chars);
    if (shuffled.join('') !== chars.join('')) break;
  }
  if (shuffled.join('') === chars.join('')) {
    // Rotation garantie différente
    shuffled = [...chars.slice(1), chars[0]];
  }
  return shuffled.map((char, idx) => ({ id: `t_${idx}`, char }));
}

export function mountSaladeActivity(container, { levelSlug, poolWords, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  let sessionSize = levelCfg.defaultSessionSize;
  let sessionId = createSessionId('salade');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;

  let tiles = [];      // [{ id, char }]
  let placed = [];     // [tileId, ...]
  let showDef = false;
  let phase = 'play';  // 'play' | 'feedback'
  let lastEvaluation = null;
  let lastOutcome = null;
  let lastPoints = 0;

  function loadWord() {
    const item = queue[currentIndex];
    if (!item) return;
    tiles = scrambleWordChars(item.word.mot);
    placed = [];
    showDef = false;
    phase = 'play';
    lastEvaluation = null;
    lastOutcome = null;
    lastPoints = 0;
  }

  function initSession(wordsList) {
    sessionId = createSessionId('salade');
    queue = wordsList.map((w) => ({ word: w }));
    currentIndex = 0;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'salade',
      activityTitle: 'La salade de lettres',
      levelSlug
    });
    loadWord();
    render();
  }

  function render() {
    if (queue.length === 0) {
      container.innerHTML = `
        <section class="activity-container">
          ${renderActivityTopbar({ activityId: 'salade', levelSlug })}
          <div class="empty-state">
            <h3>Aucun mot sélectionné</h3>
            <p>Coche au moins un palier pour préparer ta salade de lettres.</p>
            <button type="button" class="btn btn-primary" id="btn-empty-back">Retour au niveau</button>
          </div>
        </section>
      `;
      bindActivityTopbar(container, { activityId: 'salade', levelSlug, state, navigate });
      container.querySelector('#btn-empty-back')?.addEventListener('click', () => navigate(`#/niveau/${levelSlug}`));
      return;
    }

    persistSessionProgress(state, { activityId: 'salade', levelSlug, queue, currentIndex });

    const word = queue[currentIndex].word;
    const totalChars = Array.from(word.mot).length;
    const tileMap = new Map(tiles.map((t) => [t.id, t]));
    const placedSet = new Set(placed);
    const pct = Math.round(((currentIndex + (phase === 'feedback' ? 1 : 0)) / queue.length) * 100);

    const slotsHtml = Array.from({ length: totalChars }).map((_, idx) => {
      const tid = placed[idx];
      const tile = tid ? tileMap.get(tid) : null;
      return `
        <button
          type="button"
          class="letter-slot ${tile ? 'letter-slot--filled' : ''}"
          data-slot-idx="${idx}"
          ${!tile || phase !== 'play' ? 'disabled' : ''}
          aria-label="${tile ? `Retirer la lettre ${tile.char} en position ${idx + 1}` : `Case vide ${idx + 1}`}"
        >${tile ? escapeHtml(tile.char === ' ' ? '␣' : tile.char) : ''}</button>
      `;
    }).join('');

    const tilesHtml = tiles.map((t) => {
      const used = placedSet.has(t.id);
      return `
        <button
          type="button"
          class="letter-tile"
          draggable="${!used && phase === 'play'}"
          data-tile-id="${t.id}"
          ${used || phase !== 'play' ? 'disabled' : ''}
          aria-label="Ajouter la lettre ${escapeHtml(t.char === ' ' ? 'espace' : t.char)}"
        >${escapeHtml(t.char === ' ' ? '␣' : t.char)}</button>
      `;
    }).join('');

    container.innerHTML = `
      <section class="activity-container" aria-label="La salade de lettres">
        ${renderActivityTopbar({ activityId: 'salade', levelSlug })}
        ${renderAudioStatusNotice()}
        ${currentIndex === 0 && phase === 'play' ? renderSessionSizeBar({ availableCount: poolWords.length, currentSize: sessionSize }) : ''}

        <div class="activity-progress-row">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="activity-step-label">Mot ${currentIndex + 1} / ${queue.length}</span>
        </div>

        <div class="exercise-card">
          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky" id="btn-salade-audio">🔊 Écouter le mot</button>
            <button type="button" class="btn btn-sm ${showDef ? 'btn-lavender' : ''}" id="btn-salade-def" aria-pressed="${showDef}">
              ${showDef ? 'Masquer la définition' : 'Voir la définition'}
            </button>
          </div>

          ${showDef ? `<div class="hint-box"><strong>${escapeHtml(word.nature)}</strong> — ${escapeHtml(word.definition)}</div>` : ''}

          <p style="text-align:center;font-weight:700;margin:0;">
            Reconstruis le mot en cliquant sur les lettres (ou en les glissant) :
          </p>

          <div class="letter-slots" id="salade-dropzone" role="group" aria-label="Emplacements du mot">
            ${slotsHtml}
          </div>

          <div class="letter-tiles" role="group" aria-label="Lettres mélangées">
            ${tilesHtml}
          </div>

          ${phase === 'play' ? `
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:var(--space-4);">
              <button type="button" class="btn btn-sm" id="btn-salade-backspace" ${placed.length === 0 ? 'disabled' : ''}>⌫ Effacer</button>
              <button type="button" class="btn btn-sm" id="btn-salade-clear" ${placed.length === 0 ? 'disabled' : ''}>Tout remettre</button>
              <button type="button" class="btn btn-primary" id="btn-salade-validate" ${placed.length < totalChars ? 'disabled' : ''}>Valider</button>
            </div>
          ` : `
            ${renderFeedbackMarkup({
              evaluation: lastEvaluation,
              word,
              outcome: lastOutcome,
              ageBand: levelCfg.ageBand,
              pointsAwarded: lastPoints
            })}
            <div style="display:flex;justify-content:center;gap:10px;margin-top:var(--space-5);">
              <button type="button" class="btn btn-primary btn-lg" id="btn-salade-next">
                ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
                <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
              </button>
            </div>
          `}
        </div>
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'salade', levelSlug, state, navigate });

    container.querySelectorAll('[data-session-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionSize = btn.getAttribute('data-session-size');
        initSession(sliceSessionWords(poolWords, sessionSize));
      });
    });

    container.querySelector('#btn-salade-audio')?.addEventListener('click', () => speechEngine.speakWord(word.mot));
    container.querySelector('#btn-salade-def')?.addEventListener('click', () => {
      showDef = !showDef;
      render();
    });

    if (phase === 'play') {
      // Clic sur une tuile -> ajouter
      container.querySelectorAll('[data-tile-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-tile-id');
          if (!placed.includes(id)) {
            placed.push(id);
            soundEffects.playTap();
            render();
          }
        });
        // Glisser-déposer facultatif
        btn.addEventListener('dragstart', (e) => {
          e.dataTransfer?.setData('text/plain', btn.getAttribute('data-tile-id'));
          btn.classList.add('letter-tile--dragging');
        });
        btn.addEventListener('dragend', () => btn.classList.remove('letter-tile--dragging'));
      });

      const dropzone = container.querySelector('#salade-dropzone');
      dropzone?.addEventListener('dragover', (e) => e.preventDefault());
      dropzone?.addEventListener('drop', (e) => {
        e.preventDefault();
        const id = e.dataTransfer?.getData('text/plain');
        if (id && tileMap.has(id) && !placed.includes(id)) {
          placed.push(id);
          soundEffects.playTap();
          render();
        }
      });

      // Clic sur un emplacement rempli -> retirer
      container.querySelectorAll('[data-slot-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-slot-idx'));
          if (idx >= 0 && idx < placed.length) {
            placed.splice(idx, 1);
            render();
          }
        });
      });

      container.querySelector('#btn-salade-backspace')?.addEventListener('click', () => {
        placed.pop();
        render();
      });
      container.querySelector('#btn-salade-clear')?.addEventListener('click', () => {
        placed = [];
        render();
      });

      container.querySelector('#btn-salade-validate')?.addEventListener('click', () => {
        // Les lettres identiques sont naturellement interchangeables car on compare la chaîne finale !
        const built = placed.map((id) => tileMap.get(id)?.char || '').join('');
        const evalRes = evaluateSpelling(built, word.mot);
        lastEvaluation = evalRes;

        if (evalRes.isExact) {
          // Manipulation de lettres fournies = réussite accompagnée (ne compte pas comme maîtrise autonome)
          const outcome = 'aided_success';
          const res = recordAttempt(profile, {
            wordId: word.id,
            levelSlug,
            activity: 'salade',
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
          announce('Bravo, mot reconstitué !');
        } else {
          const res = recordAttempt(profile, {
            wordId: word.id,
            levelSlug,
            activity: 'salade',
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
          announce(`La graphie officielle est ${word.mot}.`, true);
        }
        phase = 'feedback';
        render();
      });
    } else {
      const nextBtn = container.querySelector('#btn-salade-next');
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
