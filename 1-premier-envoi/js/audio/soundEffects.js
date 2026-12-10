/**
 * Sons de feedback courts et facultatifs (Web Audio API)
 * Indépendants de la synthèse vocale ; aucune musique automatique (Section 7).
 */

class SoundEffects {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  _getCtx() {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, durationMs, startOffset = 0, type = 'sine', gainVal = 0.08) {
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  }

  playSuccess() {
    this._tone(523.25, 110, 0, 'triangle', 0.07);
    this._tone(659.25, 150, 0.09, 'triangle', 0.08);
  }

  playAided() {
    this._tone(493.88, 120, 0, 'sine', 0.06);
    this._tone(587.33, 130, 0.09, 'sine', 0.06);
  }

  playGentleError() {
    this._tone(310, 140, 0, 'sine', 0.06);
    this._tone(265, 170, 0.11, 'sine', 0.06);
  }

  playBadge() {
    this._tone(523.25, 100, 0, 'triangle', 0.07);
    this._tone(659.25, 100, 0.09, 'triangle', 0.07);
    this._tone(783.99, 200, 0.18, 'triangle', 0.08);
  }

  playTap() {
    this._tone(420, 45, 0, 'sine', 0.03);
  }
}

export const soundEffects = new SoundEffects();
