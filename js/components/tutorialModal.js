/**
 * Tutoriel facultatif à la première utilisation de chaque activité, toujours rejouable (Section 6).
 */

import { getActivityConfig } from '../config/appConfig.js';
import { getActiveProfile, saveState } from '../core/storage.js';
import { speechEngine } from '../audio/speechEngine.js';
import { escapeHtml, openModal } from './uiUtils.js';

export function showActivityTutorial(activityId, state, force = false) {
  const act = getActivityConfig(activityId);
  if (!act) return;
  const profile = getActiveProfile(state);
  if (!force && profile.seenTutorials?.[activityId]) return;

  const stepsHtml = act.tutorialSteps
    .map((step) => `<li style="margin-bottom:8px;">${escapeHtml(step)}</li>`)
    .join('');

  openModal({
    title: `Mode d’emploi — ${act.title}`,
    bodyHtml: `
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;">
        <img src="${act.icon}" alt="" style="width:68px;height:68px;object-fit:contain;flex-shrink:0;" />
        <p style="margin:0;">${escapeHtml(act.shortDesc)}</p>
      </div>
      <ol style="padding-left:20px;margin:0 0 16px;">${stepsHtml}</ol>
      <button type="button" class="btn btn-sm btn-sky" id="btn-listen-tutorial">🔊 Écouter les consignes</button>
    `,
    footerHtml: `
      <button type="button" class="btn btn-primary" data-modal-close>C’est parti !</button>
    `,
    onMount: (dialog) => {
      dialog.querySelector('#btn-listen-tutorial')?.addEventListener('click', () => {
        speechEngine.speakInstruction(`${act.title}. ${act.tutorialSteps.join(' ')}`);
      });
    },
    onClose: () => {
      speechEngine.stop();
      if (!profile.seenTutorials) profile.seenTutorials = {};
      profile.seenTutorials[activityId] = true;
      saveState(state);
    }
  });
}
