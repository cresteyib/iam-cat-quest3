/**
 * Synthétiseur audio procédural via la Web Audio API (zéro fichier externe).
 */
export class CatAudio {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.lastThudTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  _ready() {
    if (!this.ctx || this.ctx.state !== 'running') return false;
    return true;
  }

  playMeow() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const pitchScale = 0.92 + Math.random() * 0.16;
    const dur = 0.42;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    // Contour mélodique de miaulement (~460 Hz -> ~780 Hz -> ~510 Hz)
    osc1.frequency.setValueAtTime(460 * pitchScale, t);
    osc1.frequency.exponentialRampToValueAtTime(780 * pitchScale, t + 0.14);
    osc1.frequency.exponentialRampToValueAtTime(640 * pitchScale, t + 0.28);
    osc1.frequency.exponentialRampToValueAtTime(510 * pitchScale, t + dur);

    osc2.frequency.setValueAtTime(460 * pitchScale * 1.01, t);
    osc2.frequency.exponentialRampToValueAtTime(780 * pitchScale * 1.01, t + 0.14);
    osc2.frequency.exponentialRampToValueAtTime(640 * pitchScale * 1.01, t + 0.28);
    osc2.frequency.exponentialRampToValueAtTime(510 * pitchScale * 1.01, t + dur);

    const oscMix = this.ctx.createGain();
    oscMix.gain.value = 0.35;

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(750 * pitchScale, t);
    f1.frequency.linearRampToValueAtTime(980 * pitchScale, t + 0.16);
    f1.frequency.linearRampToValueAtTime(680 * pitchScale, t + dur);
    f1.Q.value = 3.2;

    const f2 = this.ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1650 * pitchScale, t);
    f2.frequency.linearRampToValueAtTime(1950 * pitchScale, t + 0.15);
    f2.frequency.linearRampToValueAtTime(1400 * pitchScale, t + dur);
    f2.Q.value = 4.0;

    const f1Gain = this.ctx.createGain();
    f1Gain.gain.value = 0.85;
    const f2Gain = this.ctx.createGain();
    f2Gain.gain.value = 0.45;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.32, t + 0.06);
    env.gain.setValueAtTime(0.28, t + 0.22);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc1.connect(oscMix);
    osc2.connect(oscMix);
    oscMix.connect(f1);
    oscMix.connect(f2);
    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    env.connect(this.ctx.destination);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
  }

  playScratch() {
    if (!this._ready() || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    // 3 rafales de griffures sur le tissu
    for (let i = 0; i < 3; i++) {
      const start = t + i * 0.055;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200 + i * 320, start);
      filter.frequency.exponentialRampToValueAtTime(1600, start + 0.06);
      filter.Q.value = 2.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.26, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.065);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(start, Math.random() * 0.5, 0.08);
    }

    // Petit sourd de tissu
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(140, t);
    thump.frequency.exponentialRampToValueAtTime(65, t + 0.11);
    thumpGain.gain.setValueAtTime(0.18, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    thump.connect(thumpGain);
    thumpGain.connect(this.ctx.destination);
    thump.start(t);
    thump.stop(t + 0.13);
  }

  playGlassBreak() {
    if (!this._ready() || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    // Éclat initial (bruit filtré passe-haut)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, t);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.ctx.destination);
    src.start(t, 0, 0.24);

    // 7 petits éclats cristallins
    const freqs = [1520, 2140, 2760, 3380, 4120, 4680, 5200];
    for (let i = 0; i < freqs.length; i++) {
      const start = t + i * 0.022 + Math.random() * 0.035;
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      const f = freqs[i] * (0.9 + Math.random() * 0.2);
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, start + 0.11);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.12);

      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    }
  }

  playThud(intensity = 0.5) {
    if (!this._ready()) return;
    const now = performance.now();
    if (now - this.lastThudTime < 60) return;
    this.lastThudTime = now;

    const vol = Math.min(0.28, Math.max(0.04, intensity * 0.14));
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const baseFreq = 110 + Math.random() * 45;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  playJump() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.12);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  playGrab() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  playThrow() {
    if (!this._ready() || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, t);
    bp.frequency.exponentialRampToValueAtTime(1200, t + 0.11);
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, 0.2, 0.13);
  }

  playButtonPress() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    [520, 780].forEach((freq, idx) => {
      const start = t + idx * 0.07;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.06);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.07);
    });
  }

  playMissionComplete() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const start = t + i * 0.085;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  playAllMissionsComplete() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const times = [0, 0.1, 0.2, 0.3, 0.42];
    notes.forEach((freq, i) => {
      const start = t + times[i];
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.18, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }
}
