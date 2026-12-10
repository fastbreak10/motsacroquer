/**
 * Espace parent / accompagnateur (Section 11)
 * - Accessible directement depuis l'accueil et la navigation
 * - Choisir le profil élève, le niveau, les paliers et le nombre de mots
 * - Affiche au parent le mot, sa définition officielle, sa nature et son épellation exacte lettre par lettre
 * - Masquage facile pour que l'enfant ne voie pas la réponse
 * - Boutons Correct / Incorrect / Suivant (validation humaine, pas de micro obligatoire)
 * - Bilan final et intégration directe des erreurs et résultats au profil choisi
 */

import { APP_CONFIG } from '../config/appConfig.js';
import { loadLevelWords, filterWordsByPaliers } from '../data/wordRepository.js';
import { decomposeWordForSpelling } from '../audio/frenchSpelling.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { recordAttempt } from '../core/progression.js';
import { createSessionId, shuffleArray, sliceSessionWords } from '../core/sessionManager.js';
import { saveState } from '../core/storage.js';
import { createSessionTracker } from '../activities/activityHelpers.js';
import { renderSessionSummary } from '../components/sessionSummary.js';
import { escapeHtml } from '../components/uiUtils.js';

export function renderParentPage(container, { state, navigate }) {
  let targetProfileId = state.activeProfileId;
  let selectedLevel = state.profiles.find((p) => p.id === targetProfileId)?.lastLevelSlug || 'cp';
  let selectedPaliers = [1, 2, 3, 4];
  let countChoice = 10;

  let stage = 'setup'; // 'setup' | 'session'
  let sessionId = createSessionId('parent');
  let queue = [];
  let currentIndex = 0;
  let tracker = null;
  let maskAnswer = false;
  let currentVerdict = null;

  async function startParentSession() {
    const words = await loadLevelWords(selectedLevel);
    const filtered = filterWordsByPaliers(words, selectedPaliers);
    if (filtered.length === 0) return;

    sessionId = createSessionId('parent');
    queue = sliceSessionWords(shuffleArray(filtered), countChoice);
    currentIndex = 0;
    maskAnswer = false;
    currentVerdict = null;
    tracker = createSessionTracker({
      sessionId,
      activityId: 'parent-oral',
      activityTitle: `Espace parent — Interrogation orale (${selectedLevel.toUpperCase()})`,
      levelSlug: selectedLevel,
      isOralMode: true
    });
    stage = 'session';
    render();
  }

  function render() {
    const targetProfile = state.profiles.find((p) => p.id === targetProfileId) || state.profiles[0];

    if (stage === 'setup') {
      const profileOptions = state.profiles
        .map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === targetProfile.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`)
        .join('');

      const levelOptions = APP_CONFIG.levels
        .map((l) => `<option value="${l.slug}" ${l.slug === selectedLevel ? 'selected' : ''}>${l.label}</option>`)
        .join('');

      const palierChecks = APP_CONFIG.paliers.map((p) => {
        const checked = selectedPaliers.includes(p.id);
        return `
          <button type="button" class="btn btn-sm ${checked ? 'btn-mint' : ''}" data-p-palier="${p.id}" aria-pressed="${checked}">
            ${checked ? '✓ ' : ''}${p.label} (${p.range})
          </button>
        `;
      }).join('');

      const sizeBtns = APP_CONFIG.sessionSizes.map((sz) => {
        const active = String(countChoice) === String(sz);
        return `<button type="button" class="btn btn-sm ${active ? 'btn-primary' : ''}" data-p-size="${sz}">${sz === 'all' ? 'Tous' : sz}</button>`;
      }).join('');

      container.innerHTML = `
        <section class="activity-container" aria-labelledby="parent-heading">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:var(--space-5);">
            <h1 id="parent-heading" style="margin:0;">Espace parent — Interrogation orale</h1>
            <button type="button" class="btn btn-sm" id="btn-parent-home">
              <img class="btn-icon-img" src="${APP_CONFIG.navIcons.accueil}" alt="" />
              Accueil
            </button>
          </div>

          <div class="card">
            <p style="margin-top:0;">
              Fais réviser ton enfant à l’oral comme au vrai concours : le mot, sa nature, sa définition officielle et son épellation exacte lettre par lettre s’affichent pour toi uniquement. Les résultats s’intègrent directement au profil choisi, sans micro obligatoire.
            </p>

            <div class="form-row">
              <label for="parent-profile" class="form-label">Profil élève concerné</label>
              <select id="parent-profile" class="select-field">${profileOptions}</select>
            </div>

            <div class="form-row">
              <label for="parent-level" class="form-label">Classe</label>
              <select id="parent-level" class="select-field">${levelOptions}</select>
            </div>

            <div class="form-row">
              <span class="form-label">Paliers à interroger</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">${palierChecks}</div>
            </div>

            <div class="form-row">
              <span class="form-label">Nombre de mots</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">${sizeBtns}</div>
            </div>

            ${selectedPaliers.length === 0 ? `
              <div class="alert-box alert-box--warning">Sélectionne au moins un palier pour démarrer.</div>
            ` : ''}

            <div style="display:flex;justify-content:center;margin-top:var(--space-5);">
              <button type="button" class="btn btn-primary btn-lg" id="btn-parent-start" ${selectedPaliers.length === 0 ? 'disabled' : ''}>
                Démarrer l’interrogation orale
              </button>
            </div>
          </div>
        </section>
      `;

      container.querySelector('#btn-parent-home')?.addEventListener('click', () => navigate('#/'));
      container.querySelector('#parent-profile')?.addEventListener('change', (e) => { targetProfileId = e.target.value; });
      container.querySelector('#parent-level')?.addEventListener('change', (e) => { selectedLevel = e.target.value; });

      container.querySelectorAll('[data-p-palier]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.getAttribute('data-p-palier'));
          selectedPaliers = selectedPaliers.includes(id)
            ? selectedPaliers.filter((x) => x !== id)
            : [...selectedPaliers, id].sort();
          render();
        });
      });

      container.querySelectorAll('[data-p-size]').forEach((btn) => {
        btn.addEventListener('click', () => {
          countChoice = btn.getAttribute('data-p-size');
          render();
        });
      });

      container.querySelector('#btn-parent-start')?.addEventListener('click', () => startParentSession());
      return;
    }

    // SESSION ORALE PARENT
    const word = queue[currentIndex];
    const pct = Math.round(((currentIndex + (currentVerdict ? 1 : 0)) / queue.length) * 100);
    const spellingParts = decomposeWordForSpelling(word.mot);

    container.innerHTML = `
      <section class="activity-container" aria-label="Session orale parent">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:var(--space-4);">
          <div>
            <h1 style="margin:0;font-size:var(--text-xl);">Interrogation orale — ${escapeHtml(targetProfile.name)} (${escapeHtml(selectedLevel.toUpperCase())})</h1>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm ${maskAnswer ? 'btn-gold' : ''}" id="btn-parent-mask">
              ${maskAnswer ? '👁️ Afficher au parent' : '🙈 Masquer l’écran'}
            </button>
            <button type="button" class="btn btn-sm" id="btn-parent-quit">Quitter</button>
          </div>
        </div>

        <div class="activity-progress-row">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="activity-step-label">Mot ${currentIndex + 1} / ${queue.length}</span>
        </div>

        <div class="jury-secret-panel">
          ${maskAnswer ? `
            <div style="padding:var(--space-8) 0;">
              <p style="font-size:var(--text-xl);font-weight:800;margin-bottom:var(--space-4);">Écran masqué pour l’enfant</p>
              <button type="button" class="btn btn-primary" id="btn-parent-unmask">Afficher le mot au parent</button>
            </div>
          ` : `
            <div style="background:var(--color-white);border:2px solid var(--color-ink);border-radius:var(--radius-md);padding:var(--space-5);margin-bottom:var(--space-5);">
              <div style="font-size:var(--text-xs);font-weight:700;opacity:0.75;">
                N° ${word.numero} · Palier ${word.palier} · ${escapeHtml(word.nature)}
              </div>
              <div style="font-size:var(--text-3xl);font-weight:800;margin:8px 0;">${escapeHtml(word.mot)}</div>
              <p style="margin:0 0 var(--space-4);font-size:var(--text-base);">${escapeHtml(word.definition)}</p>

              <div style="font-size:var(--text-xs);font-weight:700;text-transform:uppercase;opacity:0.75;">Épellation officielle :</div>
              <div class="jury-spelling-strip">
                ${spellingParts.map((p) => `
                  <span class="jury-letter-chip">
                    ${escapeHtml(p.char === ' ' ? '␣' : p.char)}
                    <small>${escapeHtml(p.displayName)}</small>
                  </span>
                `).join('')}
              </div>

              <div class="audio-controls-bar" style="margin-bottom:0;">
                <button type="button" class="btn btn-sm btn-sky" id="btn-parent-speak">🔊 Faire prononcer le mot</button>
                <button type="button" class="btn btn-sm" id="btn-parent-spell">🔤 Épeler en audio</button>
              </div>
            </div>
          `}

          ${!currentVerdict ? `
            <div style="display:flex;justify-content:center;gap:var(--space-4);flex-wrap:wrap;">
              <button type="button" class="btn btn-mint btn-lg" id="btn-parent-ok">✓ Correct</button>
              <button type="button" class="btn btn-danger btn-lg" id="btn-parent-ko">✕ Incorrect</button>
            </div>
          ` : `
            <div class="alert-box ${currentVerdict === 'oral_success' ? 'alert-box--success' : 'alert-box--error'}">
              <strong>${currentVerdict === 'oral_success' ? '✓ Réussite orale enregistrée.' : '✕ Erreur ajoutée aux mots à retravailler du profil.'}</strong>
            </div>
            <button type="button" class="btn btn-primary btn-lg" id="btn-parent-next">
              ${currentIndex < queue.length - 1 ? 'Mot suivant' : 'Voir le bilan'}
              <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
            </button>
          `}
        </div>
      </section>
    `;

    container.querySelector('#btn-parent-quit')?.addEventListener('click', () => {
      speechEngine.stop();
      stage = 'setup';
      render();
    });
    container.querySelector('#btn-parent-mask')?.addEventListener('click', () => { maskAnswer = !maskAnswer; render(); });
    container.querySelector('#btn-parent-unmask')?.addEventListener('click', () => { maskAnswer = false; render(); });
    container.querySelector('#btn-parent-speak')?.addEventListener('click', () => speechEngine.speakWord(word.mot));
    container.querySelector('#btn-parent-spell')?.addEventListener('click', () => speechEngine.spellWord(word.mot));

    const recordVerdict = (outcome) => {
      const res = recordAttempt(targetProfile, {
        wordId: word.id,
        levelSlug: selectedLevel,
        activity: 'parent-oral',
        skillType: 'oral_jury',
        outcome,
        sessionId,
        countsForMastery: false
      });
      saveState(state);
      tracker.recordResult(word, { ...res, outcome });
      currentVerdict = outcome;
      if (outcome === 'oral_success') soundEffects.playSuccess();
      else soundEffects.playGentleError();
      render();
    };

    container.querySelector('#btn-parent-ok')?.addEventListener('click', () => recordVerdict('oral_success'));
    container.querySelector('#btn-parent-ko')?.addEventListener('click', () => recordVerdict('oral_error'));
    container.querySelector('#btn-parent-next')?.addEventListener('click', () => {
      speechEngine.stop();
      if (currentIndex < queue.length - 1) {
        currentIndex++;
        currentVerdict = null;
        render();
      } else {
        const summary = tracker.finalize(state);
        renderSessionSummary(container, summary, {
          onRestart: () => { stage = 'setup'; render(); },
          onReviewErrors: (errs) => {
            queue = errs;
            currentIndex = 0;
            currentVerdict = null;
            tracker = createSessionTracker({
              sessionId: createSessionId('parent_retry'),
              activityId: 'parent-oral',
              activityTitle: `Reprise erreurs — Espace parent (${selectedLevel.toUpperCase()})`,
              levelSlug: selectedLevel,
              isOralMode: true
            });
            render();
          },
          onBackLevel: () => navigate(`#/niveau/${selectedLevel}`)
        });
      }
    });
  }

  render();
}
