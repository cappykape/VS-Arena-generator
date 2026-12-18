/**
 * SoundFX — Web Audio API synthesized fight audio.
 * No external files: every cue is built from oscillators, noise and a
 * dynamics compressor, so nothing breaks offline on Netlify.
 *
 * Cues: shuffleTick, heartbeat, suspenseRiser, matchFound, vsImpact,
 *       victoryFanfare, roundClear, championAnthem
 */
class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._unlocked = false;
    this._noiseBuf = null;

    try {
      this.muted = localStorage.getItem('vsarena.muted') === '1';
    } catch (e) { /* ignore */ }
  }

  unlock() {
    if (!this._unlocked) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;

      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      this._unlocked = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem('vsarena.muted', this.muted ? '1' : '0'); } catch (e) {}
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, t, 0.02);
    }
  }

  toggleMute() {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  /* ---------- low-level synth helpers ---------- */

  _ready() {
    return this.ctx && this.master && !this.muted;
  }

  _ensureNoise() {
    if (!this._noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuf = buf;
    }
    return this._noiseBuf;
  }

  _tone({
    freq = 440, dur = 0.2, type = 'sine', gain = 0.2,
    when = 0, attack = 0.008, slideTo = null, detune = 0
  } = {}) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    }
    if (detune) osc.detune.value = detune;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  _noise({
    dur = 0.3, gain = 0.2, when = 0, filterFreq = 1200,
    filterType = 'lowpass', q = 1
  } = {}) {
    if (!this._ready()) return;

    const buf = this._ensureNoise();
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filt = this.ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(filterFreq, t);
    filt.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  /* ---------- matchmaking draw cues ---------- */

  /**
   * Slot-reel tick. `tension` runs 0 → 1 across the draw:
   *  - low tension: bright, quick card-shuffle tick
   *  - high tension: lower, heavier clunk (reel stopping) + a low thud
   */
  shuffleTick(tension = 0) {
    if (!this._ready()) return;

    const bright = 1 - tension;
    const freq = 520 + bright * 980 + Math.random() * 180;
    const gain = 0.05 + tension * 0.035;
    const dur = 0.035 + tension * 0.025;

    this._tone({
      freq, dur,
      type: tension > 0.6 ? 'triangle' : 'square',
      gain
    });

    if (tension > 0.55) {
      const thudFreq = 70 + (1 - tension) * 50;
      this._tone({
        freq: thudFreq,
        slideTo: thudFreq * 0.55,
        dur: 0.11,
        type: 'sine',
        gain: 0.14
      });
    }
  }

  /** Two low thumps — a heartbeat for the slow-down phase. */
  heartbeat() {
    if (!this._ready()) return;
    this._tone({ freq: 64, slideTo: 38, dur: 0.14, type: 'sine', gain: 0.24 });
    this._tone({ freq: 56, slideTo: 34, dur: 0.2, type: 'sine', gain: 0.17, when: 0.15 });
  }

  /**
   * Long suspense riser for the matchmaking draw.
   * A sawtooth drone climbs in pitch with a vibrato while a band-passed
   * noise sweep brightens toward the end. Returns { stop } so the draw
   * can cancel it if the player skips.
   */
  suspenseRiser(duration = 8.5) {
    if (!this._ready()) return null;

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const end = t + duration;

    // --- Drone ---
    const drone = ctx.createOscillator();
    drone.type = 'sawtooth';
    drone.frequency.setValueAtTime(55, t);
    drone.frequency.exponentialRampToValueAtTime(165, end);

    const trem = ctx.createOscillator();
    trem.frequency.value = 6;
    const tremDepth = ctx.createGain();
    tremDepth.gain.value = 5;
    trem.connect(tremDepth);
    tremDepth.connect(drone.frequency);

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, t);
    droneGain.gain.exponentialRampToValueAtTime(0.085, end - 0.6);
    droneGain.gain.exponentialRampToValueAtTime(0.0001, end + 0.3);

    drone.connect(droneGain);
    droneGain.connect(this.master);

    drone.start(t);
    drone.stop(end + 0.4);
    trem.start(t);
    trem.stop(end + 0.4);

    // --- Noise sweep ---
    const buf = this._ensureNoise();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = 1.6;
    filt.frequency.setValueAtTime(180, t);
    filt.frequency.exponentialRampToValueAtTime(2600, end);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.07, end - 0.5);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, end + 0.2);

    src.connect(filt);
    filt.connect(noiseGain);
    noiseGain.connect(this.master);

    src.start(t);
    src.stop(end + 0.3);

    return {
      stop: () => {
        const now = ctx.currentTime;
        droneGain.gain.cancelScheduledValues(now);
        droneGain.gain.setTargetAtTime(0.0001, now, 0.05);
        noiseGain.gain.cancelScheduledValues(now);
        noiseGain.gain.setTargetAtTime(0.0001, now, 0.05);
      }
    };
  }

  /* ---------- fight cues ---------- */

  matchFound() {
    if (!this._ready()) return;
    for (let i = 0; i < 6; i++) {
      this._tone({ freq: 700 + i * 120, dur: 0.05, type: 'square', gain: 0.06, when: i * 0.055 });
    }
    this._tone({ freq: 1046.5, dur: 0.5, type: 'triangle', gain: 0.16, when: 0.42 });
    this._tone({ freq: 1568, dur: 0.6, type: 'sine', gain: 0.1, when: 0.46 });
  }

  vsImpact() {
    if (!this._ready()) return;
    [98, 147, 196, 294, 392].forEach((f, i) => {
      this._tone({ freq: f, dur: 2.4, type: 'sine', gain: 0.2 / (i + 1), when: 0, attack: 0.004 });
    });
    this._tone({ freq: 110, slideTo: 38, dur: 0.9, type: 'sine', gain: 0.28, when: 0 });
    this._noise({ dur: 0.5, gain: 0.22, when: 0, filterFreq: 3200, filterType: 'highpass', q: 0.7 });
    this._noise({ dur: 0.25, gain: 0.16, when: 0.02, filterFreq: 900, filterType: 'lowpass', q: 0.9 });
  }

  victoryFanfare() {
    if (!this._ready()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._tone({ freq: f, dur: 0.42, type: 'sawtooth', gain: 0.09, when: i * 0.13, attack: 0.02 });
      this._tone({ freq: f / 2, dur: 0.42, type: 'triangle', gain: 0.06, when: i * 0.13, attack: 0.02 });
    });
    [523.25, 659.25, 783.99, 1046.5, 1568].forEach(f => {
      this._tone({ freq: f, dur: 1.8, type: 'sawtooth', gain: 0.05, when: 0.55, attack: 0.05 });
    });
    this._noise({ dur: 0.35, gain: 0.12, when: 0.55, filterFreq: 5000, filterType: 'highpass' });
  }

  roundClear() {
    if (!this._ready()) return;
    this._tone({ freq: 880, dur: 0.28, type: 'triangle', gain: 0.15 });
    this._tone({ freq: 1318.5, dur: 0.55, type: 'triangle', gain: 0.14, when: 0.16 });
  }

  championAnthem() {
    if (!this._ready()) return;
    const melody = [
      [523.25, 0.0], [659.25, 0.18], [783.99, 0.36], [1046.5, 0.54],
      [783.99, 0.86], [1046.5, 1.04], [1318.5, 1.22], [1568, 1.4]
    ];
    melody.forEach(([f, w]) => {
      this._tone({ freq: f, dur: 0.34, type: 'sawtooth', gain: 0.085, when: w, attack: 0.015 });
      this._tone({ freq: f / 2, dur: 0.34, type: 'triangle', gain: 0.05, when: w, attack: 0.015 });
    });
    [130.81, 130.81, 196].forEach((f, i) => {
      this._tone({ freq: f, slideTo: f * 0.5, dur: 0.45, type: 'sine', gain: 0.24, when: i * 0.36 });
    });
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(f => {
      this._tone({ freq: f, dur: 2.4, type: 'sine', gain: 0.045, when: 1.75, attack: 0.12 });
    });
  }
}
