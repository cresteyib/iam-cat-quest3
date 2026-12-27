/**
 * Synthétiseur Web Audio procédural complet (zéro fichier externe).
 * Inclut : DOOOONGGG de casserole, claque de jambon, outils garage, cuisine, TV, NPCs.
 */
export class CatAudio {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.lastTimes = new Map();
    this.tvGain = null;
    this.tvOsc = null;
    this.tvNoise = null;
    this.tvNoiseFilter = null;
    this.tvNoiseGain = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._createNoiseBuffer();
      this._initTvAudio();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 1.2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _initTvAudio() {
    if (!this.ctx || !this.noiseBuffer) return;
    this.tvGain = this.ctx.createGain();
    this.tvGain.gain.value = 0;
    this.tvGain.connect(this.ctx.destination);

    this.tvOsc = this.ctx.createOscillator();
    this.tvOsc.type = 'triangle';
    this.tvOsc.frequency.value = 260;
    const oscG = this.ctx.createGain();
    oscG.gain.value = 0.28;
    this.tvOsc.connect(oscG);
    oscG.connect(this.tvGain);
    this.tvOsc.start();

    this.tvNoise = this.ctx.createBufferSource();
    this.tvNoise.buffer = this.noiseBuffer;
    this.tvNoise.loop = true;
    this.tvNoiseFilter = this.ctx.createBiquadFilter();
    this.tvNoiseFilter.type = 'bandpass';
    this.tvNoiseFilter.frequency.value = 1800;
    this.tvNoiseFilter.Q.value = 1.2;
    this.tvNoiseGain = this.ctx.createGain();
    this.tvNoiseGain.gain.value = 0;
    this.tvNoise.connect(this.tvNoiseFilter);
    this.tvNoiseFilter.connect(this.tvNoiseGain);
    this.tvNoiseGain.connect(this.tvGain);
    this.tvNoise.start();
  }

  _ready() {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  _throttle(key, minMs) {
    const now = performance.now();
    const prev = this.lastTimes.get(key) || 0;
    if (now - prev < minMs) return false;
    this.lastTimes.set(key, now);
    return true;
  }

  setTvAudio(active, channel, volume, distanceFactor) {
    if (!this._ready() || !this.tvGain) return;
    const target = active ? Math.max(0, Math.min(1, volume)) * Math.max(0, Math.min(1, distanceFactor)) * 0.08 : 0;
    const t = this.ctx.currentTime;
    this.tvGain.gain.setTargetAtTime(target, t, 0.08);
    if (!active || target <= 0.001) return;

    // 0 = Infos, 1 = Chats, 2 = Cuisine, 3 = Neige statique
    if (channel === 3) {
      this.tvOsc.frequency.setTargetAtTime(60, t, 0.05);
      this.tvNoiseFilter.frequency.setTargetAtTime(2400, t, 0.05);
      this.tvNoiseGain.gain.setTargetAtTime(0.85, t, 0.05);
    } else if (channel === 0) {
      const m = 210 + Math.sin(t * 7.5) * 35 + Math.cos(t * 13) * 18;
      this.tvOsc.frequency.setTargetAtTime(m, t, 0.04);
      this.tvNoiseGain.gain.setTargetAtTime(0.06, t, 0.05);
    } else if (channel === 1) {
      const notes = [330, 392, 494, 440, 392, 523];
      const idx = Math.floor(t * 3.0) % notes.length;
      this.tvOsc.frequency.setTargetAtTime(notes[idx], t, 0.04);
      this.tvNoiseGain.gain.setTargetAtTime(0.02, t, 0.05);
    } else {
      const notes = [262, 294, 330, 392];
      const idx = Math.floor(t * 2.1) % notes.length;
      this.tvOsc.frequency.setTargetAtTime(notes[idx], t, 0.05);
      this.tvNoiseGain.gain.setTargetAtTime(0.12, t, 0.05);
      this.tvNoiseFilter.frequency.setTargetAtTime(3200, t, 0.05);
    }
  }

  playMeow() {
    if (!this._ready() || !this._throttle('meow', 250)) return;
    const t = this.ctx.currentTime;
    const p = 0.92 + Math.random() * 0.16;
    const dur = 0.42;

    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(460 * p, t);
    o1.frequency.exponentialRampToValueAtTime(790 * p, t + 0.14);
    o1.frequency.exponentialRampToValueAtTime(510 * p, t + dur);
    o2.frequency.setValueAtTime(465 * p, t);
    o2.frequency.exponentialRampToValueAtTime(798 * p, t + 0.14);
    o2.frequency.exponentialRampToValueAtTime(515 * p, t + dur);

    const mix = this.ctx.createGain();
    mix.gain.value = 0.34;
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(780 * p, t);
    f1.frequency.linearRampToValueAtTime(980 * p, t + 0.16);
    f1.frequency.linearRampToValueAtTime(680 * p, t + dur);
    f1.Q.value = 3.2;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.32, t + 0.06);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);

    o1.connect(mix);
    o2.connect(mix);
    mix.connect(f1);
    f1.connect(env);
    env.connect(this.ctx.destination);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.02);
    o2.stop(t + dur + 0.02);
  }

  playSaucepanDong() {
    if (!this._ready() || !this._throttle('dong', 220)) return;
    const t = this.ctx.currentTime;
    // 5 harmoniques métalliques inharmoniques + longue résonance "DOOOONGGG !"
    const partials = [
      { f: 210, amp: 0.42, decay: 2.3 },
      { f: 485, amp: 0.28, decay: 1.9 },
      { f: 760, amp: 0.22, decay: 1.45 },
      { f: 1180, amp: 0.16, decay: 1.05 },
      { f: 1690, amp: 0.11, decay: 0.7 },
    ];
    for (const part of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(part.f * 1.03, t);
      osc.frequency.exponentialRampToValueAtTime(part.f, t + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(part.amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + part.decay);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + part.decay + 0.05);
    }

    // Impact métallique initial
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600;
      bp.Q.value = 1.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.38, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.ctx.destination);
      src.start(t, 0, 0.09);
    }
  }

  playHamSlap(speed = 1.0) {
    if (!this._ready() || !this._throttle('slap', 120)) return;
    const t = this.ctx.currentTime;
    const scale = Math.min(1.5, Math.max(0.45, speed * 0.45));

    // Gros "PAF !" charnu
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165 + scale * 40, t);
    thump.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.44 * Math.min(1, scale), t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    thump.connect(tg);
    tg.connect(this.ctx.destination);
    thump.start(t);
    thump.stop(t + 0.17);

    // Claque sèche bandpass
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, t);
      bp.frequency.exponentialRampToValueAtTime(720, t + 0.09);
      bp.Q.value = 1.25;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.55 * Math.min(1, scale), t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(t, 0.1, 0.12);
    }
  }

  playNpcCry(isGranny = true) {
    if (!this._ready() || !this._throttle(isGranny ? 'cry-g' : 'cry-b', 450)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isGranny ? 'sawtooth' : 'square';
    if (isGranny) {
      osc.frequency.setValueAtTime(540, t);
      osc.frequency.exponentialRampToValueAtTime(860, t + 0.1);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.36);
    } else {
      osc.frequency.setValueAtTime(175, t);
      osc.frequency.exponentialRampToValueAtTime(125, t + 0.18);
      osc.frequency.exponentialRampToValueAtTime(88, t + 0.34);
    }
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isGranny ? 1900 : 750;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(isGranny ? 0.16 : 0.18, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  playScratch() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('scratch', 150)) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.05;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200 + i * 320, s);
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.06);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.ctx.destination);
      src.start(s, Math.random() * 0.4, 0.07);
    }
  }

  playPawStep(isHardSurface = true) {
    if (!this._ready() || !this._throttle('pawstep', 110)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = isHardSurface ? 160 : 125;
    osc.frequency.setValueAtTime(base + Math.random() * 25, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.035, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(t, Math.random() * 0.4, 0.045);
    }
  }

  playGlassBreak() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('glass', 90)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.3, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.ctx.destination);
    src.start(t, 0, 0.24);

    [1520, 2140, 2760, 3480, 4280, 5050].forEach((f, i) => {
      const s = t + i * 0.02 + Math.random() * 0.025;
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (0.9 + Math.random() * 0.2), s);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, s + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.1, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.12);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(s);
      osc.stop(s + 0.13);
    });
  }

  playMetalClank(intensity = 0.6) {
    if (!this._ready() || !this._throttle('clank', 75)) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.24, Math.max(0.04, intensity * 0.14));
    [620, 1290, 1980].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * (0.94 + Math.random() * 0.12), t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24 - i * 0.05);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playThud(intensity = 0.5) {
    if (!this._ready() || !this._throttle('thud', 65)) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.26, Math.max(0.04, intensity * 0.13));
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 + Math.random() * 40, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  playJump() {
    if (!this._ready() || !this._throttle('jump', 100)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(430, t + 0.12);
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
    bp.frequency.exponentialRampToValueAtTime(1250, t + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, 0.2, 0.13);
  }

  playButtonClick() {
    if (!this._ready() || !this._throttle('btn', 60)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.04);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playSizzle() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('sizzle', 160)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, Math.random() * 0.4, 0.18);
  }

  playFireCrackle() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('fire', 220)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, Math.random() * 0.5, 0.2);
  }

  playWaterTick() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('water', 140)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1750 + Math.random() * 400;
    bp.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, Math.random() * 0.5, 0.15);
  }

  playToiletFlush() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('flush', 1000)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(1450, t + 0.5);
    lp.frequency.exponentialRampToValueAtTime(260, t + 1.15);
    lp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, 0, 1.2);
  }

  playToastPop() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(1240, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  playDrill() {
    if (!this._ready() || !this._throttle('drill', 75)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.linearRampToValueAtTime(210, t + 0.06);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 780;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  playAirBlast() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('air', 85)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2600;
    hp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, Math.random() * 0.4, 0.12);
  }

  playGrinder() {
    if (!this._ready() || !this._throttle('grinder', 90)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 115 + Math.random() * 12;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  playGrinderSpark() {
    if (!this._ready() || !this.noiseBuffer || !this._throttle('spark', 70)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.ctx.destination);
    src.start(t, Math.random() * 0.5, 0.09);
  }

  playAlarm() {
    if (!this._ready() || !this._throttle('alarm', 350)) return;
    const t = this.ctx.currentTime;
    [0, 0.12].forEach((off) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 1120;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.09);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t + off);
      osc.stop(t + off + 0.1);
    });
  }

  playKeyBeep() {
    if (!this._ready() || !this._throttle('key', 60)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 520 + Math.random() * 440;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playScaleDing() {
    if (!this._ready() || !this._throttle('scale', 650)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 1480;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.58);
  }

  playMissionComplete() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const s = t + i * 0.08;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.15, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(s);
      osc.stop(s + 0.26);
    });
  }

  playAllComplete() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 659.25, 1046.5, 1318.5].forEach((freq, i) => {
      const s = t + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.17, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.36);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(s);
      osc.stop(s + 0.38);
    });
  }
}
