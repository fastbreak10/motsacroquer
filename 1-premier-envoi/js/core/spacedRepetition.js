/**
 * Algorithme de répétition espacée (Section 9)
 * - Intervalles après réussite : J+1, J+3, J+7, J+14, J+30
 * - En cas d'erreur : retour à intervalle court (J+1) + réintroduction différée dans la session
 */

import { APP_CONFIG } from '../config/appConfig.js';

export const DAY_MS = 24 * 60 * 60 * 1000;

export function computeNextReview(currentStage, outcome, now = Date.now(), intervals = APP_CONFIG.spacedRepetitionDays) {
  const safeStage = Number.isInteger(currentStage) ? Math.max(0, currentStage) : 0;

  if (outcome === 'autonomous_success' || outcome === 'oral_success') {
    const nextStage = Math.min(intervals.length - 1, safeStage + 1);
    const days = intervals[Math.min(safeStage, intervals.length - 1)];
    return {
      stage: nextStage,
      nextReviewAt: now + days * DAY_MS,
      intervalDays: days
    };
  }

  if (outcome === 'aided_success') {
    // Réussite aidée : intervalle court J+1 sans faire grimper le palier de mémorisation
    const days = intervals[0];
    return {
      stage: Math.max(0, safeStage),
      nextReviewAt: now + days * DAY_MS,
      intervalDays: days
    };
  }

  // Erreur : retour au stade 0 et échéance courte J+1
  const days = intervals[0];
  return {
    stage: 0,
    nextReviewAt: now + days * DAY_MS,
    intervalDays: days
  };
}

export function isDueForReview(wordRecord, now = Date.now()) {
  if (!wordRecord || !wordRecord.nextReviewAt) return false;
  return wordRecord.nextReviewAt <= now;
}

/**
 * Réintroduit un mot raté dans la file de session après plusieurs autres mots
 * (évite les répétitions immédiates artificielles, Section 9).
 */
export function scheduleDeferredReintroduction(queue, currentIndex, wordItem, minGap = 3) {
  const remaining = queue.length - 1 - currentIndex;
  const copy = [...queue];
  // Éviter d'empiler le même mot plusieurs fois dans la file restante
  const alreadyQueued = copy.slice(currentIndex + 1).some((item) => item.word.id === wordItem.word.id && item.isReintroduction);
  if (alreadyQueued) return copy;

  const reintroItem = {
    ...wordItem,
    isReintroduction: true
  };

  if (remaining <= 0) {
    // S'il s'agissait du dernier mot, on le replace en fin de file
    copy.push(reintroItem);
    return copy;
  }

  const offset = Math.min(remaining, Math.max(2, minGap));
  const insertPos = Math.min(copy.length, currentIndex + 1 + offset);
  copy.splice(insertPos, 0, reintroItem);
  return copy;
}
