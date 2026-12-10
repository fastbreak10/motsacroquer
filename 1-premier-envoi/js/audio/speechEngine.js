/**
 * Moteur audio français — Web Speech API (Section 7)
 * - Sélection prioritaire d'une voix française féminine naturelle (Google français, Audrey, Aurélie, Denise, Amélie…)
 * - Libellé unifié « Camille (FR) » dans l'interface
 * - Overrides phonétiques séparés du référentiel officiel (ex. kig-ha-farz → « kique a farz »)
 * - Annulation systématique de la lecture précédente avant toute nouvelle lecture
 * - Vitesse réglable, répétition, épellation lettre par lettre
 */

import { decomposeWordForSpelling, getFrenchCharSpokenName } from './frenchSpelling.js';

// Overrides phonétiques strictement réservés à la lecture orale (jamais à l'affichage, à la correction ni à l'épellation)
export const PRONUNCIATION_OVERRIDES = {
  'kig-ha-farz': 'kique a farz'
};

export function applyPronunciationOverrides(text) {
  let out = String(text || '');
  for (const [term, phonetic] of Object.entries(PRONUNCIATION_OVERRIDES)) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![\\p{L}\\p{N}_-])${escaped}(?![\\p{L}\\p{N}_-])`, 'giu');
    out = out.replace(re, phonetic);
  }
  return out;
}

const MALE_OR_ROBOTIC_RE = /\b(thomas|jacques|nicolas|henri|paul|daniel|alain|remy|rémy|claude|antoine|jean|pierre|martin|mathieu|lucas|guillaume|eddy|reed|rocko|grandpa|grandma|sandy|shelley|flo|albert|fred|ralph|junior)\b/i;
const TOP_FEMALE_FR_RE = /\b(google français|google francais|denise|eloise|éloïse|vivienne|brigitte|celeste|céleste|coralie|josephine|joséphine|audrey|aurélie|aurelie|camille|amélie|amelie|marie|virginie|julie|céline|celine|léa|lea|hortense|chantal|sylvie|charline|ariane|samantha)\b/i;

/**
 * Sélectionne la meilleure voix française féminine naturelle disponible.
 * Exportée pour les tests unitaires.
 */
export function selectBestFrenchFemaleVoice(voices) {
  const list = Array.isArray(voices) ? voices : [];
  const french = list.filter((v) => /^fr\b/i.test(v.lang || ''));
  if (french.length === 0) return null;

  const isFrFR = (v) => /^fr[-_]FR$/i.test(v.lang || '');
  const isNaturalQuality = (v) => /natural|neural|online|premium|enhanced|google|wavenet/i.test(v.name || '');
  const isNotMaleOrRobotic = (v) => !MALE_OR_ROBOTIC_RE.test(v.name || '');
  const isTopFemale = (v) => TOP_FEMALE_FR_RE.test(v.name || '') && !/samantha/i.test(v.name || '');

  const preferredOrder = [
    // 1. Voix féminine neurale / naturelle en fr-FR (ex. Google français, Denise Natural, Audrey Enhanced)
    (v) => isFrFR(v) && isTopFemale(v) && isNaturalQuality(v),
    // 2. Voix féminine reconnue en fr-FR (ex. Audrey, Aurélie, Marie, Virginie, Hortense, Camille)
    (v) => isFrFR(v) && isTopFemale(v),
    // 3. Voix féminine neurale / naturelle dans une autre variante francophone (ex. Amélie Enhanced, Sylvie Natural)
    (v) => isTopFemale(v) && isNaturalQuality(v),
    // 4. Voix féminine naturelle francophone (ex. Amélie fr-CA sur macOS quand Audrey n'est pas installée)
    (v) => isTopFemale(v),
    // 5. Autre voix fr-FR naturelle non masculine et non robotique
    (v) => isFrFR(v) && isNotMaleOrRobotic(v) && isNaturalQuality(v),
    // 6. Autre voix fr-FR non masculine et non robotique
    (v) => isFrFR(v) && isNotMaleOrRobotic(v),
    // 7. Autre voix francophone non masculine et non robotique
    (v) => isNotMaleOrRobotic(v),
    // 8. Repli fr-FR puis francophone quelconque
    (v) => isFrFR(v),
    () => true
  ];

  for (const matcher of preferredOrder) {
    const found = french.find(matcher);
    if (found) return found;
  }
  return french[0];
}

class SpeechEngine {
  constructor() {
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    this.voices = [];
    this.selectedVoice = null;
    this.displayVoiceLabel = 'Camille (FR)';
    this.rate = 0.95;
    this.pitch = 1.02; // Légèrement chaleureux et naturel pour une voix féminine
    this.speakingSequenceId = 0;
    this.fallbackAudioBaseUrl = null; // Prévu pour fichiers audio de secours ultérieurs
    this.listeners = new Set();

    if (this.supported) {
      this._loadVoices();
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', () => this._loadVoices());
      } else {
        window.speechSynthesis.onvoiceschanged = () => this._loadVoices();
      }
    }
  }

  _loadVoices() {
    if (!this.supported) return;
    const all = window.speechSynthesis.getVoices() || [];
    this.voices = all;
    this.selectedVoice = selectBestFrenchFemaleVoice(all);
    this._notify();
  }

  onStatusChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  _notify() {
    const status = this.getStatus();
    this.listeners.forEach((cb) => {
      try { cb(status); } catch (_) { /* ignore */ }
    });
  }

  getStatus() {
    return {
      supported: this.supported,
      hasFrenchVoice: Boolean(this.selectedVoice) || this.supported,
      voiceName: this.supported ? this.displayVoiceLabel : null,
      systemVoiceName: this.selectedVoice ? `${this.selectedVoice.name} (${this.selectedVoice.lang})` : null,
      fallbackAudioAvailable: Boolean(this.fallbackAudioBaseUrl),
      rate: this.rate
    };
  }

  setRate(rate) {
    const clamped = Math.max(0.6, Math.min(1.3, Number(rate) || 0.95));
    this.rate = clamped;
    this._notify();
  }

  stop() {
    this.speakingSequenceId++;
    if (this.supported) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        // Ignore browser cancel errors
      }
    }
  }

  _createUtterance(text, rateOverride = null) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.selectedVoice ? this.selectedVoice.lang : 'fr-FR';
    if (this.selectedVoice) {
      utterance.voice = this.selectedVoice;
    }
    utterance.rate = rateOverride !== null ? rateOverride : this.rate;
    utterance.pitch = this.pitch;
    return utterance;
  }

  /**
   * Parle un texte en français en annulant toute lecture en cours.
   * Applique automatiquement les corrections phonétiques de lecture (ex. kig-ha-farz).
   */
  speak(text, { rate = null, onEnd = null, onError = null, skipOverrides = false } = {}) {
    this.stop();
    const raw = String(text || '').trim();
    if (!raw) {
      if (onEnd) onEnd();
      return false;
    }

    if (!this.supported) {
      if (onError) onError('Synthèse vocale indisponible sur ce navigateur.');
      return false;
    }

    if (!this.selectedVoice) {
      this._loadVoices();
    }

    const spokenText = skipOverrides ? raw : applyPronunciationOverrides(raw);
    const seqId = this.speakingSequenceId;
    const utterance = this._createUtterance(spokenText, rate);

    utterance.onend = () => {
      if (seqId === this.speakingSequenceId && onEnd) onEnd();
    };
    utterance.onerror = (ev) => {
      if (seqId === this.speakingSequenceId && onError) onError(ev?.error || 'audio_error');
    };

    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch (err) {
      if (onError) onError(err.message);
      return false;
    }
  }

  speakWord(word, opts = {}) {
    return this.speak(word, opts);
  }

  speakDefinition(definition, opts = {}) {
    return this.speak(definition, opts);
  }

  speakInstruction(text, opts = {}) {
    return this.speak(text, opts);
  }

  speakLetter(char, opts = {}) {
    const spoken = getFrenchCharSpokenName(char);
    return this.speak(spoken, { ...opts, skipOverrides: true, rate: Math.min(1.05, Math.max(0.8, this.rate)) });
  }

  /**
   * Épelle un mot lettre par lettre avec noms français complets et pause régulière.
   * Utilise toujours l'orthographe officielle exacte (jamais l'override phonétique).
   */
  spellWord(word, { onLetter = null, onDone = null } = {}) {
    this.stop();
    if (!this.supported) {
      if (onDone) onDone();
      return false;
    }

    if (!this.selectedVoice) {
      this._loadVoices();
    }

    const seqId = this.speakingSequenceId;
    const parts = decomposeWordForSpelling(word);
    if (parts.length === 0) {
      if (onDone) onDone();
      return false;
    }

    const step = (idx) => {
      if (seqId !== this.speakingSequenceId) return;
      if (idx >= parts.length) {
        if (onLetter) onLetter(-1);
        if (onDone) onDone();
        return;
      }
      const item = parts[idx];
      if (onLetter) onLetter(idx, item);

      const u = this._createUtterance(item.spokenName, Math.max(0.75, Math.min(1.05, this.rate)));

      const next = () => {
        if (seqId !== this.speakingSequenceId) return;
        setTimeout(() => step(idx + 1), 160);
      };
      u.onend = next;
      u.onerror = next;

      try {
        window.speechSynthesis.speak(u);
      } catch (_) {
        next();
      }
    };

    step(0);
    return true;
  }
}

export const speechEngine = new SpeechEngine();
