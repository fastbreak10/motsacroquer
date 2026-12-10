/**
 * Orchestrateur des 10 activités : charge les données du niveau, résout les modes
 * de sélection (paliers, révision du jour, difficiles, favoris, statut, liste perso, reprise)
 * et monte le module d'activité correspondant.
 */

import { getActivityConfig, getLevelConfig } from '../config/appConfig.js';
import { loadLevelWords, filterWordsByPaliers } from '../data/wordRepository.js';
import { getActiveProfile, getSelectedPaliers } from '../core/storage.js';
import { selectWordsForMode } from '../core/sessionManager.js';
import { showActivityTutorial } from '../components/tutorialModal.js';
import { escapeHtml } from '../components/uiUtils.js';

import { mountMenuActivity } from '../activities/menuActivity.js';
import { mountDicteeActivity } from '../activities/dicteeActivity.js';
import { mountSaladeActivity } from '../activities/saladeActivity.js';
import { mountIngredientActivity } from '../activities/ingredientActivity.js';
import { mountMystereActivity } from '../activities/mystereActivity.js';
import { mountPiegesActivity } from '../activities/piegesActivity.js';
import { mountBrigadeActivity } from '../activities/brigadeActivity.js';
import { mountErreursActivity } from '../activities/erreursActivity.js';
import { mountSpellingBeeActivity } from '../activities/spellingBeeActivity.js';
import { mountAVosLettresActivity } from '../activities/aVosLettresActivity.js';

const MOUNT_MAP = {
  menu: mountMenuActivity,
  dictee: mountDicteeActivity,
  salade: mountSaladeActivity,
  ingredient: mountIngredientActivity,
  mystere: mountMystereActivity,
  pieges: mountPiegesActivity,
  brigade: mountBrigadeActivity,
  erreurs: mountErreursActivity,
  'spelling-bee': mountSpellingBeeActivity,
  'a-vos-lettres': mountAVosLettresActivity
};

export async function renderActivityPage(container, { levelSlug, activityId, query, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const actCfg = getActivityConfig(activityId);
  const mountFn = MOUNT_MAP[activityId];

  if (!actCfg || !mountFn) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Activité introuvable</h3>
        <p>Cette activité n’existe pas ou le lien est incomplet.</p>
        <button type="button" class="btn btn-primary" id="btn-go-lvl">Retour au niveau</button>
      </div>
    `;
    container.querySelector('#btn-go-lvl')?.addEventListener('click', () => navigate(`#/niveau/${levelCfg.slug}`));
    return;
  }

  container.innerHTML = `<div class="card"><p style="margin:0;">Préparation de « ${escapeHtml(actCfg.title)} »…</p></div>`;

  let allWords;
  try {
    allWords = await loadLevelWords(levelCfg.slug);
  } catch (err) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Impossible de charger les mots</h3>
        <p>${escapeHtml(err.message)}</p>
        <button type="button" class="btn btn-primary" id="btn-go-home">Retour à l’accueil</button>
      </div>
    `;
    container.querySelector('#btn-go-home')?.addEventListener('click', () => navigate('#/'));
    return;
  }

  const profile = getActiveProfile(state);
  const selectedPaliers = getSelectedPaliers(profile, levelCfg.slug);
  const palierWords = filterWordsByPaliers(allWords, selectedPaliers);

  const mode = query.get('mode') || 'standard';
  const statusFilter = query.get('status') || null;
  const customListId = query.get('list') || null;
  const shouldResume = query.get('resume') === '1';

  const resumeSession =
    shouldResume &&
    profile.savedSession &&
    profile.savedSession.levelSlug === levelCfg.slug &&
    profile.savedSession.activityId === activityId
      ? profile.savedSession
      : null;

  const selection = selectWordsForMode({
    mode,
    poolWords: palierWords,
    allLevelWords: allWords,
    profile,
    levelSlug: levelCfg.slug,
    statusFilter,
    customListId
  });

  mountFn(container, {
    levelSlug: levelCfg.slug,
    allWords,
    selectedPaliers,
    poolWords: resumeSession ? allWords : selection.words,
    fallbackNotice: selection.fallbackNotice,
    mode,
    resumeSession,
    state,
    navigate
  });

  // Tutoriel facultatif à la première utilisation de chaque activité (Section 6)
  if (!resumeSession && !profile.seenTutorials?.[activityId]) {
    showActivityTutorial(activityId, state, false);
  }
}
