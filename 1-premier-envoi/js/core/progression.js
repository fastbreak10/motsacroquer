/**
 * Moteur de progression, statuts, maîtrise, points et badges (Sections 9 & 10)
 *
 * Règles strictes :
 * - Statuts : a_decouvrir, a_retravailler, en_cours, maitrise
 * - Maîtrise = 3 réussites autonomes en orthographe sur 3 sessions distinctes,
 *   dont au moins 7 jours entre la 1re et la 3e (ou dernière) session.
 * - QCM, manipulation guidée, copie après correction et consultation NE COMPTENT PAS comme maîtrise.
 * - Compétences distinguées : reconnaissance, compréhension, grammaire, orthographe autonome, oral jury.
 * - Points : 10 autonome, 5 aidé, 2 après correction ; jamais retirés ; anti-farming 10 min.
 * - Badges par niveau : 5, 15, 30, 50, 75, 100 mots maîtrisés ; conservés une fois acquis.
 */

import { APP_CONFIG } from '../config/appConfig.js';
import { computeNextReview, DAY_MS } from './spacedRepetition.js';

export const WORD_STATUS = {
  A_DECOUVRIR: 'a_decouvrir',
  A_RETRAVAILLER: 'a_retravailler',
  EN_COURS: 'en_cours',
  MAITRISE: 'maitrise'
};

export const STATUS_LABELS = {
  [WORD_STATUS.A_DECOUVRIR]: { label: 'À découvrir', symbol: '○' },
  [WORD_STATUS.A_RETRAVAILLER]: { label: 'À retravailler', symbol: '!' },
  [WORD_STATUS.EN_COURS]: { label: 'En cours', symbol: '◐' },
  [WORD_STATUS.MAITRISE]: { label: 'Maîtrisé', symbol: '★' }
};

export function createEmptyWordRecord(wordId, levelSlug) {
  return {
    wordId,
    levelSlug,
    status: WORD_STATUS.A_DECOUVRIR,
    stage: 0,
    nextReviewAt: null,
    lastPracticedAt: null,
    lastPointsAt: null,
    consultedCount: 0,
    autonomousSuccessSessions: [], // [{ sessionId, ts }]
    errorCount: 0,
    aidedCount: 0,
    unresolvedError: false,
    skills: {
      recognition: { attempts: 0, correct: 0 },
      comprehension: { attempts: 0, correct: 0 },
      grammar: { attempts: 0, correct: 0 },
      spelling_autonomous: { attempts: 0, correct: 0 },
      oral_jury: { attempts: 0, correct: 0 }
    },
    history: []
  };
}

/**
 * Calcule le statut d'un mot selon les règles validées (Section 9).
 */
export function computeWordStatus(record, config = APP_CONFIG.mastery) {
  if (!record) return WORD_STATUS.A_DECOUVRIR;

  const sessions = Array.isArray(record.autonomousSuccessSessions) ? record.autonomousSuccessSessions : [];
  const hasRealSpellingAttempt =
    (record.skills?.spelling_autonomous?.attempts || 0) > 0 ||
    (record.skills?.oral_jury?.attempts || 0) > 0 ||
    record.errorCount > 0 ||
    record.aidedCount > 0 ||
    (record.skills?.recognition?.attempts || 0) > 0 ||
    (record.skills?.comprehension?.attempts || 0) > 0;

  if (!hasRealSpellingAttempt) {
    return WORD_STATUS.A_DECOUVRIR;
  }

  if (record.unresolvedError) {
    return WORD_STATUS.A_RETRAVAILLER;
  }

  // Vérification maîtrise : 3 sessions distinctes + écart >= 7 jours entre la 1re et la qualifiante
  if (sessions.length >= config.requiredDistinctSessions) {
    const sorted = [...sessions].sort((a, b) => a.ts - b.ts);
    const firstTs = sorted[0].ts;
    const lastTs = sorted[sorted.length - 1].ts;
    const minSpanMs = config.minSpanDaysBetweenFirstAndThird * DAY_MS;
    if (lastTs - firstTs >= minSpanMs) {
      return WORD_STATUS.MAITRISE;
    }
  }

  if (sessions.length >= 1) {
    return WORD_STATUS.EN_COURS;
  }

  // Tentatives guidées/reconnaissance sans erreur autonome non résolue :
  // reste "a_decouvrir" pour l'orthographe autonome si aucune réussite autonome ni erreur ?
  // Ou "en_cours" seulement si réussite autonome (Section 9 : "en cours (au moins une réussite autonome)") !
  return WORD_STATUS.A_DECOUVRIR;
}

/**
 * Enregistre un événement d'apprentissage sur un profil pour l'édition courante.
 * Retourne { pointsAwarded, previousStatus, newStatus, newlyUnlockedBadges, record }.
 */
export function recordAttempt(profile, payload, now = Date.now()) {
  const {
    wordId,
    levelSlug,
    activity,
    skillType,          // 'recognition' | 'comprehension' | 'grammar' | 'spelling_autonomous' | 'oral_jury' | 'consultation'
    outcome,            // 'autonomous_success' | 'aided_success' | 'copy_after_error' | 'error' | 'oral_success' | 'oral_error' | 'consulted'
    sessionId,
    aided = false,
    errorTypes = [],
    countsForMastery = false
  } = payload;

  const edition = APP_CONFIG.edition;
  if (!profile.editions[edition]) {
    profile.editions[edition] = { levels: {} };
  }
  if (!profile.editions[edition].levels[levelSlug]) {
    profile.editions[edition].levels[levelSlug] = {
      words: {},
      points: 0,
      badgesUnlocked: [],
      grammarStats: { attempts: 0, correct: 0 },
      recentSessions: []
    };
  }

  const levelData = profile.editions[edition].levels[levelSlug];
  if (!levelData.words[wordId]) {
    levelData.words[wordId] = createEmptyWordRecord(wordId, levelSlug);
  }
  const rec = levelData.words[wordId];
  const previousStatus = rec.status;

  // Consultation simple : jamais comptée comme maîtrise ni comme point
  if (outcome === 'consulted') {
    rec.consultedCount = (rec.consultedCount || 0) + 1;
    return {
      pointsAwarded: 0,
      previousStatus,
      newStatus: rec.status,
      newlyUnlockedBadges: [],
      record: rec
    };
  }

  // Mise à jour des statistiques grammaticales séparément (Section 5.7 & Section 9)
  if (skillType === 'grammar') {
    rec.skills.grammar.attempts++;
    levelData.grammarStats.attempts++;
    if (outcome === 'autonomous_success' || outcome === 'aided_success') {
      rec.skills.grammar.correct++;
      levelData.grammarStats.correct++;
    }
    rec.history.push({ ts: now, sessionId, activity, skillType, outcome, aided, errorTypes });
    if (rec.history.length > 40) rec.history = rec.history.slice(-40);
    // Points possibles pour la grammaire (sans affecter la maîtrise orthographique !)
    const pts = computePointsAward(rec, outcome, now);
    if (pts > 0) {
      levelData.points += pts;
      profile.totalPoints = (profile.totalPoints || 0) + pts;
      rec.lastPointsAt = now;
    }
    return {
      pointsAwarded: pts,
      previousStatus,
      newStatus: rec.status,
      newlyUnlockedBadges: [],
      record: rec
    };
  }

  // Enregistrement de la compétence ciblée
  if (rec.skills[skillType]) {
    rec.skills[skillType].attempts++;
    if (outcome === 'autonomous_success' || outcome === 'aided_success' || outcome === 'oral_success') {
      rec.skills[skillType].correct++;
    }
  }

  // Règles d'évolution orthographique
  if (outcome === 'error' || outcome === 'oral_error') {
    rec.errorCount++;
    // Une erreur en activité autonome ou orale marque le mot "à retravailler"
    if (countsForMastery || skillType === 'spelling_autonomous' || skillType === 'oral_jury' || skillType === 'recognition' || skillType === 'comprehension') {
      rec.unresolvedError = true;
    }
    const sr = computeNextReview(rec.stage, 'error', now);
    rec.stage = sr.stage;
    rec.nextReviewAt = sr.nextReviewAt;
  } else if (outcome === 'copy_after_error') {
    // Copie après correction ≠ maîtrise, ne résout pas la maîtrise
    // Mais rapporte 2 points (anti-farming appliqué)
  } else if (outcome === 'aided_success') {
    rec.aidedCount++;
    const sr = computeNextReview(rec.stage, 'aided_success', now);
    rec.stage = sr.stage;
    rec.nextReviewAt = sr.nextReviewAt;
  } else if (outcome === 'autonomous_success') {
    if (countsForMastery && !aided) {
      rec.unresolvedError = false;
      const alreadyInSession = rec.autonomousSuccessSessions.some((s) => s.sessionId === sessionId);
      if (!alreadyInSession) {
        rec.autonomousSuccessSessions.push({ sessionId, ts: now });
      }
      const sr = computeNextReview(rec.stage, 'autonomous_success', now);
      rec.stage = sr.stage;
      rec.nextReviewAt = sr.nextReviewAt;
    } else {
      // Reconnaissance / QCM / manipulation guidée : pas de crédit de maîtrise
      const sr = computeNextReview(rec.stage, 'aided_success', now);
      rec.nextReviewAt = rec.nextReviewAt || sr.nextReviewAt;
    }
  } else if (outcome === 'oral_success') {
    // Oral validé par jury humain : résout une erreur orale et planifie la révision,
    // distinct de l'orthographe écrite autonome (Section 9)
    rec.unresolvedError = false;
    const sr = computeNextReview(rec.stage, 'oral_success', now);
    rec.stage = sr.stage;
    rec.nextReviewAt = sr.nextReviewAt;
  }

  rec.lastPracticedAt = now;
  rec.status = computeWordStatus(rec);

  // Historique horodaté (limité aux 40 dernières entrées par mot)
  rec.history.push({ ts: now, sessionId, activity, skillType, outcome, aided, errorTypes });
  if (rec.history.length > 40) rec.history = rec.history.slice(-40);

  // Points (jamais négatifs, anti-farming par répétition immédiate)
  const pointsAwarded = computePointsAward(rec, outcome, now);
  if (pointsAwarded > 0) {
    levelData.points += pointsAwarded;
    profile.totalPoints = (profile.totalPoints || 0) + pointsAwarded;
    rec.lastPointsAt = now;
  }

  // Vérification des badges du niveau (conservés à vie une fois acquis)
  const newlyUnlockedBadges = checkAndUnlockBadges(levelData);

  return {
    pointsAwarded,
    previousStatus,
    newStatus: rec.status,
    newlyUnlockedBadges,
    record: rec
  };
}

function computePointsAward(rec, outcome, now) {
  // Pas de farming par répétition immédiate (sauf copie après correction juste après une erreur)
  if (outcome !== 'copy_after_error' && rec.lastPointsAt && now - rec.lastPointsAt < APP_CONFIG.points.antiFarmingCooldownMs) {
    return 0;
  }
  if (outcome === 'autonomous_success' || outcome === 'oral_success') return APP_CONFIG.points.autonomous;
  if (outcome === 'aided_success') return APP_CONFIG.points.aided;
  if (outcome === 'copy_after_error') return APP_CONFIG.points.afterCorrection;
  return 0;
}

export function checkAndUnlockBadges(levelData) {
  const masteredCount = Object.values(levelData.words || {}).filter((w) => w.status === WORD_STATUS.MAITRISE).length;
  const unlocked = new Set(levelData.badgesUnlocked || []);
  const newly = [];

  for (const badge of APP_CONFIG.badges) {
    if (masteredCount >= badge.threshold && !unlocked.has(badge.id)) {
      unlocked.add(badge.id);
      newly.push(badge);
    }
  }
  levelData.badgesUnlocked = Array.from(unlocked);
  return newly;
}

export function getLevelStats(profile, levelSlug, words, now = Date.now()) {
  const editionData = profile?.editions?.[APP_CONFIG.edition];
  const levelData = editionData?.levels?.[levelSlug] || {
    words: {},
    points: 0,
    badgesUnlocked: [],
    grammarStats: { attempts: 0, correct: 0 },
    recentSessions: []
  };

  const counts = {
    [WORD_STATUS.A_DECOUVRIR]: 0,
    [WORD_STATUS.A_RETRAVAILLER]: 0,
    [WORD_STATUS.EN_COURS]: 0,
    [WORD_STATUS.MAITRISE]: 0
  };
  const byPalier = {
    1: { total: 0, mastered: 0, inProgress: 0, rework: 0 },
    2: { total: 0, mastered: 0, inProgress: 0, rework: 0 },
    3: { total: 0, mastered: 0, inProgress: 0, rework: 0 },
    4: { total: 0, mastered: 0, inProgress: 0, rework: 0 }
  };

  let dueCount = 0;
  let difficultCount = 0;

  for (const w of words) {
    const rec = levelData.words[w.id];
    const status = rec ? computeWordStatus(rec) : WORD_STATUS.A_DECOUVRIR;
    counts[status]++;
    byPalier[w.palier].total++;
    if (status === WORD_STATUS.MAITRISE) byPalier[w.palier].mastered++;
    if (status === WORD_STATUS.EN_COURS) byPalier[w.palier].inProgress++;
    if (status === WORD_STATUS.A_RETRAVAILLER) byPalier[w.palier].rework++;

    if (rec && rec.nextReviewAt && rec.nextReviewAt <= now) {
      dueCount++;
    }
    if (rec && (status === WORD_STATUS.A_RETRAVAILLER || rec.errorCount > 0 || rec.aidedCount > 0)) {
      if (status !== WORD_STATUS.MAITRISE) difficultCount++;
    }
  }

  const nextBadge = APP_CONFIG.badges.find((b) => !(levelData.badgesUnlocked || []).includes(b.id)) || null;

  return {
    counts,
    byPalier,
    dueCount,
    difficultCount,
    points: levelData.points || 0,
    badgesUnlocked: levelData.badgesUnlocked || [],
    nextBadge,
    grammarStats: levelData.grammarStats || { attempts: 0, correct: 0 },
    recentSessions: levelData.recentSessions || []
  };
}

export function getWordRecord(profile, levelSlug, wordId) {
  return profile?.editions?.[APP_CONFIG.edition]?.levels?.[levelSlug]?.words?.[wordId] || null;
}

export function getWordStatus(profile, levelSlug, wordId) {
  const rec = getWordRecord(profile, levelSlug, wordId);
  return rec ? computeWordStatus(rec) : WORD_STATUS.A_DECOUVRIR;
}
