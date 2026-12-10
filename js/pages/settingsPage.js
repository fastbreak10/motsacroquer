/**
 * Page Paramètres, Accessibilité, Audio, Confidentialité & Sauvegarde/Transfert JSON (Sections 6, 7, 12)
 */

import { APP_CONFIG } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { soundEffects } from '../audio/soundEffects.js';
import { loadPronunciationAudit } from '../data/wordRepository.js';
import {
  saveState,
  buildExportPayload,
  validateImportData,
  resetAllData
} from '../core/storage.js';
import { escapeHtml, formatShortDate } from '../components/uiUtils.js';

export async function renderSettingsPage(container, { state, applySettings, onStateReplaced, navigate }) {
  const audit = await loadPronunciationAudit();
  let pendingImport = null; // { data, preview }
  let importError = null;
  let importSuccess = null;

  function draw() {
    const s = state.settings;
    const audioStatus = speechEngine.getStatus();

    container.innerHTML = `
      <section class="activity-container" aria-labelledby="settings-heading">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:var(--space-5);">
          <h1 id="settings-heading" style="margin:0;">Paramètres & sauvegarde</h1>
          <button type="button" class="btn btn-sm" id="btn-set-home">
            <img class="btn-icon-img" src="${APP_CONFIG.navIcons.accueil}" alt="" />
            Accueil
          </button>
        </div>

        <!-- Audio -->
        <div class="card" style="margin-bottom:var(--space-5);">
          <h2 style="margin-bottom:var(--space-3);">Audio et voix française</h2>
          <p style="font-size:var(--text-sm);margin-top:0;">
            Statut de la synthèse vocale :
            <strong>${audioStatus.supported ? `Voix détectée : ${escapeHtml(audioStatus.voiceName)}` : 'Non prise en charge sur ce navigateur'}</strong>
          </p>

          <div class="form-row">
            <label for="set-speech-rate" class="form-label">Vitesse de lecture : <span id="rate-val">${Math.round(s.speechRate * 100)} %</span></label>
            <input id="set-speech-rate" type="range" min="0.6" max="1.3" step="0.05" value="${s.speechRate}" />
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:var(--space-4);">
            <button type="button" class="btn btn-sm btn-sky" id="btn-test-voice">🔊 Tester la voix française</button>
            <button type="button" class="btn btn-sm" id="btn-test-spell">🔤 Tester l’épellation (« œuf »)</button>
          </div>

          <label class="switch-row">
            <span><strong>Lecture automatique</strong> du mot au début des questions audio</span>
            <input type="checkbox" id="set-autoread" ${s.autoReadQuestions ? 'checked' : ''} />
          </label>
          <label class="switch-row">
            <span><strong>Sons de feedback courts</strong> (indépendants de la voix, jamais de musique automatique)</span>
            <input type="checkbox" id="set-sfx" ${s.soundEffects ? 'checked' : ''} />
          </label>

          ${audit ? `
            <details style="margin-top:var(--space-3);">
              <summary style="cursor:pointer;font-weight:700;font-size:var(--text-sm);">
                Audit de prononciation (${audit.loanwordsToVerifyAudio.length} emprunts culinaires à vérifier humainement)
              </summary>
              <p style="font-size:var(--text-xs);margin:8px 0;">
                ${escapeHtml(audit.note)}
              </p>
              <div style="max-height:180px;overflow-y:auto;padding:8px;border:1px solid var(--color-mint);border-radius:10px;font-size:var(--text-xs);">
                ${audit.loanwordsToVerifyAudio.map((item) => `
                  <button type="button" class="btn btn-sm btn-ghost" data-audit-speak="${escapeHtml(item.mot)}" style="margin:2px;min-height:30px;padding:2px 8px;">
                    🔊 ${escapeHtml(item.mot)} (${item.niveau})
                  </button>
                `).join('')}
              </div>
            </details>
          ` : ''}
        </div>

        <!-- Accessibilité & Clavier -->
        <div class="card" style="margin-bottom:var(--space-5);">
          <h2 style="margin-bottom:var(--space-3);">Accessibilité et confort</h2>
          <label class="switch-row">
            <span><strong>Clavier complémentaire français</strong> à l’écran (à, é, è, ê, œ, ç, trait d’union…)</span>
            <input type="checkbox" id="set-kbd" ${s.showFrenchKeyboard ? 'checked' : ''} />
          </label>
          <label class="switch-row">
            <span><strong>Texte agrandi</strong> pour un meilleur confort de lecture</span>
            <input type="checkbox" id="set-large" ${s.largeText ? 'checked' : ''} />
          </label>
          <label class="switch-row">
            <span><strong>Contraste renforcé</strong> (contours plus épais)</span>
            <input type="checkbox" id="set-contrast" ${s.highContrast ? 'checked' : ''} />
          </label>
          <label class="switch-row">
            <span><strong>Réduire les animations</strong></span>
            <input type="checkbox" id="set-motion" ${s.reducedMotion ? 'checked' : ''} />
          </label>
        </div>

        <!-- Confidentialité, Sauvegarde & Transfert JSON -->
        <div class="card" style="margin-bottom:var(--space-5);">
          <h2 style="margin-bottom:var(--space-3);">Confidentialité, sauvegarde et transfert</h2>
          <div class="alert-box alert-box--info" style="font-size:var(--text-sm);">
            <strong>Respect de la vie privée :</strong> aucun compte, aucune publicité, aucun traceur ni collecte externe. Toutes tes données (profils, progression, favoris, listes, badges) sont enregistrées <strong>uniquement sur cet appareil</strong>. Elles ne se synchronisent pas automatiquement entre appareils et peuvent être effacées si les données du navigateur sont supprimées : pense à exporter une sauvegarde JSON pour les conserver ou les transférer.
          </div>

          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:var(--space-4);">
            <button type="button" class="btn btn-primary" id="btn-export-json">⬇️ Exporter ma sauvegarde (.json)</button>
            <label class="btn btn-sky" for="input-import-json" style="cursor:pointer;">
              ⬆️ Importer une sauvegarde (.json)
              <input id="input-import-json" type="file" accept="application/json,.json" class="sr-only" />
            </label>
          </div>

          ${importError ? `<div class="alert-box alert-box--error" role="alert"><strong>Import refusé :</strong> ${escapeHtml(importError)}</div>` : ''}
          ${importSuccess ? `<div class="alert-box alert-box--success" role="status">${escapeHtml(importSuccess)}</div>` : ''}

          ${pendingImport ? `
            <div class="card card-gold" style="margin-bottom:var(--space-4);">
              <h3 style="margin-bottom:8px;">Aperçu de la sauvegarde avant remplacement</h3>
              <ul style="margin:0 0 14px;padding-left:20px;font-size:var(--text-sm);">
                <li>Édition : <strong>${escapeHtml(pendingImport.preview.edition)}</strong></li>
                <li>Date d’export : <strong>${pendingImport.preview.exportedAt ? formatShortDate(pendingImport.preview.exportedAt) : 'non précisée'}</strong></li>
                <li>Profils (${pendingImport.preview.profileCount}) : <strong>${escapeHtml(pendingImport.preview.profileNames.join(', '))}</strong></li>
                <li>Mots suivis : <strong>${pendingImport.preview.totalWordsTracked}</strong> (dont <strong>${pendingImport.preview.totalMastered}</strong> maîtrisés)</li>
                <li>Points cumulés : <strong>${pendingImport.preview.totalPoints}</strong> · Favoris : <strong>${pendingImport.preview.totalFavorites}</strong></li>
              </ul>
              <p style="font-size:var(--text-xs);margin:0 0 12px;">Confirmer l’import remplacera les données locales actuelles sur cet appareil.</p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary" id="btn-confirm-import">Confirmer et remplacer</button>
                <button type="button" class="btn" id="btn-cancel-import">Annuler</button>
              </div>
            </div>
          ` : ''}

          <hr style="border:none;border-top:1px solid var(--color-mint);margin:var(--space-5) 0;" />

          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <strong>Réinitialiser l’application</strong>
              <div style="font-size:var(--text-xs);opacity:0.8;">Efface tous les profils, progressions, favoris et réglages sur cet appareil.</div>
            </div>
            <button type="button" class="btn btn-sm btn-danger" id="btn-reset-all">Réinitialiser</button>
          </div>
        </div>
      </section>
    `;

    container.querySelector('#btn-set-home')?.addEventListener('click', () => navigate('#/'));

    const rateInput = container.querySelector('#set-speech-rate');
    rateInput?.addEventListener('input', (e) => {
      state.settings.speechRate = Number(e.target.value);
      speechEngine.setRate(state.settings.speechRate);
      const valEl = container.querySelector('#rate-val');
      if (valEl) valEl.textContent = `${Math.round(state.settings.speechRate * 100)} %`;
      saveState(state);
    });

    container.querySelector('#btn-test-voice')?.addEventListener('click', () => {
      speechEngine.speakInstruction('Bonjour ! Bienvenue dans Mots à croquer, le concours d’épellation de The École.');
    });
    container.querySelector('#btn-test-spell')?.addEventListener('click', () => {
      speechEngine.spellWord('œuf');
    });
    container.querySelectorAll('[data-audit-speak]').forEach((btn) => {
      btn.addEventListener('click', () => speechEngine.speakWord(btn.getAttribute('data-audit-speak')));
    });

    const bindToggle = (id, key, extra) => {
      container.querySelector(id)?.addEventListener('change', (e) => {
        state.settings[key] = e.target.checked;
        saveState(state);
        if (extra) extra(e.target.checked);
        applySettings();
      });
    };

    bindToggle('#set-autoread', 'autoReadQuestions');
    bindToggle('#set-sfx', 'soundEffects', (v) => soundEffects.setEnabled(v));
    bindToggle('#set-kbd', 'showFrenchKeyboard');
    bindToggle('#set-large', 'largeText');
    bindToggle('#set-contrast', 'highContrast');
    bindToggle('#set-motion', 'reducedMotion');

    // Export JSON versionné
    container.querySelector('#btn-export-json')?.addEventListener('click', () => {
      const payload = buildExportPayload(state);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mots-a-croquer-sauvegarde-${APP_CONFIG.edition}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    // Import JSON versionné avec validation & aperçu
    container.querySelector('#input-import-json')?.addEventListener('change', async (e) => {
      importError = null;
      importSuccess = null;
      pendingImport = null;
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const validation = validateImportData(parsed);
        if (!validation.valid) {
          importError = validation.errors.join(' ');
        } else {
          pendingImport = { data: parsed, preview: validation.preview };
        }
      } catch (_) {
        importError = 'Le fichier sélectionné n’est pas un fichier JSON valide.';
      }
      draw();
    });

    container.querySelector('#btn-confirm-import')?.addEventListener('click', () => {
      if (!pendingImport) return;
      const incoming = pendingImport.data;
      const nextState = {
        app: 'mots-a-croquer',
        schemaVersion: APP_CONFIG.schemaVersion,
        edition: APP_CONFIG.edition,
        activeProfileId: incoming.activeProfileId || incoming.profiles[0].id,
        profiles: incoming.profiles,
        settings: {
          ...JSON.parse(JSON.stringify(APP_CONFIG.defaultSettings)),
          ...(incoming.settings || {})
        }
      };
      saveState(nextState);
      pendingImport = null;
      importSuccess = 'Sauvegarde importée avec succès !';
      onStateReplaced(nextState);
    });

    container.querySelector('#btn-cancel-import')?.addEventListener('click', () => {
      pendingImport = null;
      draw();
    });

    container.querySelector('#btn-reset-all')?.addEventListener('click', () => {
      if (confirm('Es-tu sûr(e) de vouloir effacer TOUTES les données locales (profils, progression, favoris, badges) ?')) {
        if (confirm('Dernière confirmation : cette action est irréversible sans sauvegarde JSON. Continuer ?')) {
          const fresh = resetAllData();
          onStateReplaced(fresh);
        }
      }
    });
  }

  draw();
}
