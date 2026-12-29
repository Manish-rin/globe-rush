// Lightweight procedural Web Audio synthesizer for instant-load juicy SFX.
// Zero audio files required! Fully supports instant pause/mute for GameMonetize SDK_GAME_PAUSE.

class SoundSynth {
  constructor() {
    this.ctx = null;
    this.userMuted = false;
    this.sdkMuted = false;
    this.master = null;
  }

  ensureContext() {
    if (this.userMuted || this.sdkMuted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  setUserMuted(muted) {
    this.userMuted = !!muted;
    this._syncGain();
  }

  setSdkMuted(muted) {
    this.sdkMuted = !!muted;
    this._syncGain();
    if (this.ctx) {
      if (this.sdkMuted && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!this.sdkMuted && !this.userMuted && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  _syncGain() {
    if (!this.master || !this.ctx) return;
    const on = !this.userMuted && !this.sdkMuted;
    this.master.gain.setTargetAtTime(on ? 0.28 : 0.0, this.ctx.currentTime, 0.015);
  }

  _tone({ freq = 440, endFreq = null, dur = 0.14, type = 'triangle', vol = 0.5, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  tap() {
    this._tone({ freq: 520, endFreq: 680, dur: 0.065, type: 'sine', vol: 0.25 });
  }

  hover() {
    this._tone({ freq: 340, endFreq: 390, dur: 0.035, type: 'sine', vol: 0.06 });
  }

  correct(streak = 1) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];
    const base = scale[Math.min(streak - 1, scale.length - 1)] || 523.25;
    this._tone({ freq: base, dur: 0.14, type: 'triangle', vol: 0.45 });
    this._tone({ freq: base * 1.25, dur: 0.18, type: 'sine', vol: 0.35, delay: 0.065 });
  }

  snap(streak = 1) {
    const boost = Math.min(streak, 8) * 38;
    this._tone({ freq: 260 + boost, endFreq: 520 + boost, dur: 0.09, type: 'triangle', vol: 0.42 });
    this._tone({ freq: 660 + boost, dur: 0.14, type: 'sine', vol: 0.3, delay: 0.045 });
  }

  wrong() {
    this._tone({ freq: 210, endFreq: 135, dur: 0.22, type: 'sawtooth', vol: 0.22 });
    this._tone({ freq: 165, endFreq: 110, dur: 0.24, type: 'triangle', vol: 0.25, delay: 0.06 });
  }

  radar() {
    this._tone({ freq: 620, endFreq: 980, dur: 0.18, type: 'sine', vol: 0.28 });
    this._tone({ freq: 980, endFreq: 620, dur: 0.18, type: 'sine', vol: 0.18, delay: 0.16 });
  }

  coin() {
    this._tone({ freq: 988, dur: 0.08, type: 'sine', vol: 0.28 });
    this._tone({ freq: 1319, dur: 0.2, type: 'sine', vol: 0.32, delay: 0.06 });
  }

  tick(urgent = false) {
    this._tone({ freq: urgent ? 880 : 600, dur: 0.04, type: 'square', vol: urgent ? 0.16 : 0.08 });
  }

  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._tone({ freq: f, dur: i === notes.length - 1 ? 0.45 : 0.16, type: 'triangle', vol: 0.42, delay: i * 0.085 });
    });
  }
}

export const sound = new SoundSynth();
