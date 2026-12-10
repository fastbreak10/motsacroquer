/**
 * Constructeur et mélangeur de sessions (Sections 9 & 10)
 * - Tailles 5/10/20/25/tous plafonnées au nombre disponible
 * - Mélange Fisher-Yates à chaque session (sauf consultation ordonnée)
 * - Sessions intelligentes : révision du jour, mots difficiles, nouveaux mots, menu surprise, favoris/listes
 */

import { getWordRecord, getWordStatus, WORD_STATUS } from './progression.js';
import { isFavorite } from './storage.js';

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createSessionId(activityId) {
  return `sess_${activityId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Sélectionne les mots selon un mode intelligent ou les paliers sélectionnés.
 */
export function selectWordsForMode({
  mode = 'standard',     // 'standard' | 'due' | 'difficult' | 'new' | 'surprise' | 'favorites' | 'status' | 'customList'
  poolWords,             // mots du niveau (déjà filtrés par paliers si mode standard)
  allLevelWords,         // les 100 mots du niveau
  profile,
  levelSlug,
  statusFilter = null,
  customListId = null,
  now = Date.now()
}) {
  const base = poolWords;

  if (mode === 'due') {
    const due = allLevelWords.filter((w) => {
      const rec = getWordRecord(profile, levelSlug, w.id);
      return rec && rec.nextReviewAt && rec.nextReviewAt <= now;
    });
    if (due.length > 0) {
      return { words: shuffleArray(due), fallbackNotice: null };
    }
    // Section 9 : Si aucune échéance, proposer des mots nouveaux ou une révision libre
    const fresh = allLevelWords.filter((w) => getWordStatus(profile, levelSlug, w.id) === WORD_STATUS.A_DECOUVRIR);
    if (fresh.length > 0) {
      return {
        words: shuffleArray(fresh),
        fallbackNotice: 'Aucune révision programmée aujourd’hui : voici des mots nouveaux à découvrir.'
      };
    }
    return {
      words: shuffleArray(base.length ? base : allLevelWords),
      fallbackNotice: 'Aucune révision en attente aujourd’hui : voici une révision libre.'
    };
  }

  if (mode === 'difficult') {
    const difficult = allLevelWords.filter((w) => {
      const rec = getWordRecord(profile, levelSlug, w.id);
      if (!rec) return false;
      const st = getWordStatus(profile, levelSlug, w.id);
      return st === WORD_STATUS.A_RETRAVAILLER || (st !== WORD_STATUS.MAITRISE && (rec.errorCount > 0 || rec.aidedCount > 0));
    });
    if (difficult.length > 0) {
      // Prioriser les mots "à retravailler" en premier
      const rework = shuffleArray(difficult.filter((w) => getWordStatus(profile, levelSlug, w.id) === WORD_STATUS.A_RETRAVAILLER));
      const fragile = shuffleArray(difficult.filter((w) => getWordStatus(profile, levelSlug, w.id) !== WORD_STATUS.A_RETRAVAILLER));
      return { words: [...rework, ...fragile], fallbackNotice: null };
    }
    return {
      words: shuffleArray(base.length ? base : allLevelWords),
      fallbackNotice: 'Aucun mot en erreur ou fragile pour le moment : voici une session de révision normale.'
    };
  }

  if (mode === 'new') {
    const fresh = base.filter((w) => getWordStatus(profile, levelSlug, w.id) === WORD_STATUS.A_DECOUVRIR);
    if (fresh.length > 0) {
      return { words: shuffleArray(fresh), fallbackNotice: null };
    }
    return {
      words: [],
      fallbackNotice: 'Tu as déjà travaillé tous les mots de ta sélection ! Modifie les paliers ou lance une révision.'
    };
  }

  if (mode === 'favorites') {
    const favs = allLevelWords.filter((w) => isFavorite(profile, w.id));
    if (favs.length > 0) {
      return { words: shuffleArray(favs), fallbackNotice: null };
    }
    return {
      words: [],
      fallbackNotice: 'Aucun mot favori dans ce niveau. Ajoute des favoris depuis Le menu des mots.'
    };
  }

  if (mode === 'customList' && customListId) {
    const list = (profile.customLists || []).find((l) => l.id === customListId);
    if (!list || list.wordIds.length === 0) {
      return {
        words: [],
        fallbackNotice: 'Cette liste personnalisée ne contient encore aucun mot.'
      };
    }
    const idSet = new Set(list.wordIds);
    const matched = allLevelWords.filter((w) => idSet.has(w.id));
    return { words: shuffleArray(matched), fallbackNotice: null };
  }

  if (mode === 'status' && statusFilter) {
    const matched = allLevelWords.filter((w) => getWordStatus(profile, levelSlug, w.id) === statusFilter);
    if (matched.length > 0) {
      return { words: shuffleArray(matched), fallbackNotice: null };
    }
    return {
      words: [],
      fallbackNotice: 'Aucun mot ne correspond actuellement à cette catégorie dans ce niveau.'
    };
  }

  if (mode === 'surprise') {
    // Mélange équilibré : mots à retravailler + dus + nouveaux + en cours
    const rework = allLevelWords.filter((w) => getWordStatus(profile, levelSlug, w.id) === WORD_STATUS.A_RETRAVAILLER);
    const inProg = allLevelWords.filter((w) => getWordStatus(profile, levelSlug, w.id) === WORD_STATUS.EN_COURS);
    const fresh = allLevelWords.filter((w) => getWordStatus(profile, levelSlug, w.id) === WORD_STATUS.A_DECOUVRIR);
    const pool = [...shuffleArray(rework).slice(0, 4), ...shuffleArray(inProg).slice(0, 4), ...shuffleArray(fresh).slice(0, 6)];
    const seen = new Set(pool.map((w) => w.id));
    for (const w of shuffleArray(base.length ? base : allLevelWords)) {
      if (!seen.has(w.id)) {
        pool.push(w);
        seen.add(w.id);
      }
    }
    return { words: shuffleArray(pool), fallbackNotice: null };
  }

  // Mode standard : paliers sélectionnés
  return {
    words: shuffleArray(base),
    fallbackNotice: base.length === 0 ? 'Aucun palier n’est sélectionné. Coche au moins un palier pour obtenir des mots.' : null
  };
}

export function sliceSessionWords(words, sizeChoice) {
  if (!Array.isArray(words) || words.length === 0) return [];
  if (sizeChoice === 'all') return [...words];
  const n = Math.max(1, Number(sizeChoice) || 10);
  return words.slice(0, Math.min(n, words.length));
}
