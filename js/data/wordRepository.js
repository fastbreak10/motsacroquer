/**
 * Chargement et mise en cache du référentiel officiel (8 JSON vérifiés, édition 2026-2027)
 * Aucune modification des mots, accents, natures ou définitions.
 */

import { APP_CONFIG } from '../config/appConfig.js';

const DATA_BASE_URL = new URL(`../../data/${APP_CONFIG.edition}/`, import.meta.url);
const levelCache = new Map();
let editionMetaCache = null;
let pronunciationAuditCache = null;

export async function loadEditionMeta() {
  if (editionMetaCache) return editionMetaCache;
  const res = await fetch(new URL('edition.json', DATA_BASE_URL));
  if (!res.ok) throw new Error('Impossible de charger les métadonnées de l’édition.');
  editionMetaCache = await res.json();
  return editionMetaCache;
}

export async function loadPronunciationAudit() {
  if (pronunciationAuditCache) return pronunciationAuditCache;
  const res = await fetch(new URL('pronunciation-audit.json', DATA_BASE_URL));
  if (!res.ok) return null;
  pronunciationAuditCache = await res.json();
  return pronunciationAuditCache;
}

export async function loadLevelWords(levelSlug) {
  if (levelCache.has(levelSlug)) {
    return levelCache.get(levelSlug);
  }
  const res = await fetch(new URL(`${levelSlug}.json`, DATA_BASE_URL));
  if (!res.ok) {
    throw new Error(`Impossible de charger les mots du niveau ${levelSlug}.`);
  }
  const json = await res.json();
  const words = Object.freeze(json.mots.map((m) => Object.freeze({ ...m, levelSlug })));
  levelCache.set(levelSlug, words);
  return words;
}

export async function loadAllWords() {
  const all = await Promise.all(APP_CONFIG.levels.map((l) => loadLevelWords(l.slug)));
  return all.flat();
}

export function filterWordsByPaliers(words, selectedPaliers) {
  const set = new Set(selectedPaliers.map(Number));
  return words.filter((w) => set.has(w.palier));
}

export function getWordsByIds(words, ids) {
  const idSet = new Set(ids);
  return words.filter((w) => idSet.has(w.id));
}
