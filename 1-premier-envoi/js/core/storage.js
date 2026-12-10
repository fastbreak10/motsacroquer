/**
 * Stockage local, profils isolés, favoris, listes personnalisées, reprise de session
 * et export/import JSON versionné avec validation de schéma (Section 12).
 *
 * - Zéro compte obligatoire, zéro traceur, zéro envoi externe.
 * - Persistance localStorage + miroir asynchrone IndexedDB.
 */

import { APP_CONFIG } from '../config/appConfig.js';

const STORAGE_KEY = 'mots_a_croquer_state_v1';
const IDB_NAME = 'mots_a_croquer_db';
const IDB_STORE = 'state';

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createProfile(name = 'Élève') {
  const cleanName = String(name || 'Élève').trim().slice(0, 32) || 'Élève';
  return {
    id: uid('prof'),
    name: cleanName,
    createdAt: Date.now(),
    totalPoints: 0,
    lastLevelSlug: null,
    selectedPaliersByLevel: {},
    favorites: [], // [wordId]
    customLists: [], // [{ id, name, levelSlug, wordIds: [] }]
    seenTutorials: {}, // { [activityId]: true }
    savedSession: null, // session interrompue à reprendre
    editions: {
      [APP_CONFIG.edition]: {
        levels: {}
      }
    }
  };
}

export function createInitialState() {
  const defaultProfile = createProfile('Élève');
  return {
    app: 'mots-a-croquer',
    schemaVersion: APP_CONFIG.schemaVersion,
    edition: APP_CONFIG.edition,
    activeProfileId: defaultProfile.id,
    profiles: [defaultProfile],
    settings: JSON.parse(JSON.stringify(APP_CONFIG.defaultSettings))
  };
}

function mirrorToIndexedDB(stateObj) {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(stateObj, 'root');
      } catch (_) { /* ignore IDB quota/private mode errors */ }
    };
  } catch (_) {
    // Ignore IDB unavailable
  }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialState();
      saveState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    const validation = validateImportData(parsed);
    if (!validation.valid) {
      const fresh = createInitialState();
      saveState(fresh);
      return fresh;
    }
    // Merge default settings keys in case new settings were added
    parsed.settings = {
      ...JSON.parse(JSON.stringify(APP_CONFIG.defaultSettings)),
      ...(parsed.settings || {}),
      spellingBeeRules: {
        ...APP_CONFIG.defaultSettings.spellingBeeRules,
        ...(parsed.settings?.spellingBeeRules || {})
      }
    };
    if (!parsed.profiles.some((p) => p.id === parsed.activeProfileId)) {
      parsed.activeProfileId = parsed.profiles[0].id;
    }
    return parsed;
  } catch (_) {
    const fresh = createInitialState();
    saveState(fresh);
    return fresh;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {
    // Fallback silent if storage full
  }
  mirrorToIndexedDB(state);
}

export function getActiveProfile(state) {
  return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
}

export function addProfile(state, name) {
  const prof = createProfile(name);
  state.profiles.push(prof);
  state.activeProfileId = prof.id;
  saveState(state);
  return prof;
}

export function switchProfile(state, profileId) {
  if (state.profiles.some((p) => p.id === profileId)) {
    state.activeProfileId = profileId;
    saveState(state);
    return true;
  }
  return false;
}

export function deleteProfile(state, profileId) {
  if (state.profiles.length <= 1) return false;
  state.profiles = state.profiles.filter((p) => p.id !== profileId);
  if (state.activeProfileId === profileId) {
    state.activeProfileId = state.profiles[0].id;
  }
  saveState(state);
  return true;
}

export function getSelectedPaliers(profile, levelSlug) {
  const saved = profile.selectedPaliersByLevel?.[levelSlug];
  if (Array.isArray(saved)) return saved;
  return [1, 2, 3, 4]; // Tous sélectionnés par défaut (Section 4)
}

export function setSelectedPaliers(state, levelSlug, paliers) {
  const prof = getActiveProfile(state);
  if (!prof.selectedPaliersByLevel) prof.selectedPaliersByLevel = {};
  prof.selectedPaliersByLevel[levelSlug] = [...paliers].map(Number).sort((a, b) => a - b);
  saveState(state);
}

export function toggleFavorite(state, wordId) {
  const prof = getActiveProfile(state);
  const idx = prof.favorites.indexOf(wordId);
  let added = false;
  if (idx >= 0) {
    prof.favorites.splice(idx, 1);
  } else {
    prof.favorites.push(wordId);
    added = true;
  }
  saveState(state);
  return added;
}

export function isFavorite(profile, wordId) {
  return Array.isArray(profile?.favorites) && profile.favorites.includes(wordId);
}

export function createCustomList(state, name, levelSlug, wordIds = []) {
  const prof = getActiveProfile(state);
  const cleanName = String(name || '').trim().slice(0, 48);
  if (!cleanName) return null;
  const list = {
    id: uid('list'),
    name: cleanName,
    levelSlug,
    wordIds: Array.from(new Set(wordIds)),
    createdAt: Date.now()
  };
  prof.customLists.push(list);
  saveState(state);
  return list;
}

export function toggleWordInCustomList(state, listId, wordId) {
  const prof = getActiveProfile(state);
  const list = prof.customLists.find((l) => l.id === listId);
  if (!list) return false;
  const idx = list.wordIds.indexOf(wordId);
  if (idx >= 0) {
    list.wordIds.splice(idx, 1);
  } else {
    list.wordIds.push(wordId);
  }
  saveState(state);
  return idx < 0;
}

export function deleteCustomList(state, listId) {
  const prof = getActiveProfile(state);
  prof.customLists = prof.customLists.filter((l) => l.id !== listId);
  saveState(state);
}

export function saveInterruptedSession(state, sessionSnapshot) {
  const prof = getActiveProfile(state);
  prof.savedSession = sessionSnapshot ? { ...sessionSnapshot, savedAt: Date.now() } : null;
  saveState(state);
}

export function clearInterruptedSession(state) {
  saveInterruptedSession(state, null);
}

export function recordSessionSummary(state, levelSlug, summary) {
  const prof = getActiveProfile(state);
  const ed = APP_CONFIG.edition;
  if (!prof.editions[ed]) prof.editions[ed] = { levels: {} };
  if (!prof.editions[ed].levels[levelSlug]) {
    prof.editions[ed].levels[levelSlug] = {
      words: {},
      points: 0,
      badgesUnlocked: [],
      grammarStats: { attempts: 0, correct: 0 },
      recentSessions: []
    };
  }
  const list = prof.editions[ed].levels[levelSlug].recentSessions;
  list.unshift({ ...summary, completedAt: Date.now() });
  if (list.length > 25) list.length = 25;
  saveState(state);
}

/**
 * Exporte toutes les données en JSON versionné (sans jamais rien exécuter).
 */
export function buildExportPayload(state) {
  return {
    app: 'mots-a-croquer',
    schemaVersion: APP_CONFIG.schemaVersion,
    edition: APP_CONFIG.edition,
    exportedAt: new Date().toISOString(),
    activeProfileId: state.activeProfileId,
    profiles: state.profiles,
    settings: state.settings
  };
}

/**
 * Valide rigoureusement un objet JSON importé et génère un aperçu avant confirmation (Section 12).
 */
export function validateImportData(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Le fichier ne contient pas un objet JSON valide.'] };
  }
  if (data.app !== 'mots-a-croquer') {
    errors.push('Identifiant d’application invalide (attendu : "mots-a-croquer").');
  }
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion < 1 || data.schemaVersion > APP_CONFIG.schemaVersion) {
    errors.push(`Version de schéma non prise en charge (${data.schemaVersion}).`);
  }
  if (!Array.isArray(data.profiles) || data.profiles.length === 0) {
    errors.push('Aucun profil trouvé dans le fichier.');
  } else {
    for (const p of data.profiles) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || typeof p.name !== 'string') {
        errors.push('Un profil a un format invalide (id ou nom manquant).');
        break;
      }
      if (!p.editions || typeof p.editions !== 'object') {
        errors.push(`Le profil « ${p.name} » ne contient pas de données d’édition valides.`);
        break;
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Construire l'aperçu humain avant remplacement
  let totalWordsTracked = 0;
  let totalMastered = 0;
  let totalPoints = 0;
  let totalFavorites = 0;
  const profileNames = [];

  for (const p of data.profiles) {
    profileNames.push(p.name);
    totalPoints += Number(p.totalPoints) || 0;
    totalFavorites += Array.isArray(p.favorites) ? p.favorites.length : 0;
    const ed = p.editions?.[data.edition || APP_CONFIG.edition] || Object.values(p.editions || {})[0];
    if (ed && ed.levels) {
      for (const lvl of Object.values(ed.levels)) {
        const words = Object.values(lvl.words || {});
        totalWordsTracked += words.length;
        totalMastered += words.filter((w) => w.status === 'maitrise').length;
      }
    }
  }

  return {
    valid: true,
    errors: [],
    preview: {
      edition: data.edition || 'inconnue',
      exportedAt: data.exportedAt || null,
      profileCount: data.profiles.length,
      profileNames,
      totalWordsTracked,
      totalMastered,
      totalPoints,
      totalFavorites
    }
  };
}

export function resetAllData() {
  const fresh = createInitialState();
  saveState(fresh);
  return fresh;
}
