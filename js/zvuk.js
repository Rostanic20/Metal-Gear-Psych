'use strict';
const Sound = {
  ctx: null, master: null, muted: false, nbuf: null, howlBuf: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
      this.loadHowl();
      // iOS otključava zvuk tek kad se nešto zaista pusti unutar korisničke geste
      const silent = this.ctx.createBufferSource();
      silent.buffer = this.ctx.createBuffer(1, 1, 22050);
      silent.connect(this.ctx.destination);
      silent.start(0);
    } catch (e) { this.ctx = null; }
  },
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.8;
  },
  tone(freq, dur, o = {}) {
    if (!this.ctx || this.muted) return;
    const { type = 'square', vol = 0.2, slide = 0, delay = 0 } = o;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  },
  noise(dur, o = {}) {
    if (!this.ctx || this.muted) return;
    const { vol = 0.3, freq = 1000, q = 1, type = 'lowpass', delay = 0, sweep = 0 } = o;
    const t = this.ctx.currentTime + delay;
    if (!this.nbuf) {
      const len = this.ctx.sampleRate * 2;
      this.nbuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.nbuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource(); src.buffer = this.nbuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  },
  // snimka vuka (National Park Service, javno vlasništvo) zdrobljena na 8.8 kHz / 5 bita
  loadHowl() {
    fetch('zvuk/zavijanje.wav')
      .then(r => r.arrayBuffer())
      // oblik s povratnim funkcijama: stariji Safari (webkitAudioContext) ne vraća Promise
      .then(ab => new Promise((ok, fail) => this.ctx.decodeAudioData(ab, ok, fail)))
      .then(b => { this.howlBuf = b; })
      .catch(() => {});
  },
  howl() {
    if (!this.ctx || this.muted || !this.howlBuf) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = this.howlBuf;
    src.playbackRate.value = rand(0.92, 1.08);
    g.gain.value = 0.22;
    src.connect(g); g.connect(this.master);
    src.start();
  },
  play(n) {
    if (!this.ctx || this.muted) return;
    switch (n) {
      case 'alarm': this.tone(880, 0.1, { vol: 0.14 }); this.tone(1318, 0.3, { vol: 0.14, delay: 0.1 }); break;
      case 'caught': this.tone(392, 0.15, { type: 'sawtooth', vol: 0.14 }); this.tone(262, 0.45, { type: 'sawtooth', vol: 0.14, delay: 0.15, slide: -120 }); break;
      case 'pickup': this.tone(660, 0.08, { type: 'triangle', vol: 0.25 }); this.tone(990, 0.18, { type: 'triangle', vol: 0.25, delay: 0.08 }); break;
      case 'checkpoint': this.tone(523, 0.1, { type: 'triangle', vol: 0.2 }); this.tone(784, 0.22, { type: 'triangle', vol: 0.2, delay: 0.1 }); break;
      case 'radio': this.noise(0.18, { vol: 0.12, freq: 3000, type: 'bandpass', q: 0.7 }); this.tone(1200, 0.05, { vol: 0.07, delay: 0.18 }); this.tone(1600, 0.07, { vol: 0.07, delay: 0.25 }); break;
      case 'blip': this.tone(1400 + Math.random() * 200, 0.025, { vol: 0.03 }); break;
      case 'box': this.noise(0.15, { vol: 0.25, freq: 500 }); break;
      // zvučnik mobitela slabo pušta ispod ~400 Hz: kucanje i udarci o pod imaju i srednje frekvencije
      case 'knock': for (const d of [0, 0.15]) { this.noise(0.07, { vol: 0.6, freq: 900, type: 'bandpass', q: 1.5, delay: d }); this.tone(240, 0.05, { vol: 0.06, delay: d }); } break;
      case 'roll': this.noise(0.22, { vol: 0.26, freq: 900, type: 'bandpass', q: 1.2, sweep: -500 }); break;
      case 'swing': this.noise(0.12, { vol: 0.22, freq: 2200, type: 'bandpass', q: 1.5, sweep: -1200 }); break;
      case 'hit': this.noise(0.1, { vol: 0.35, freq: 1600, type: 'bandpass', q: 0.8 }); this.tone(160, 0.1, { vol: 0.1, slide: -60 }); break;
      case 'block': this.tone(900, 0.06, { vol: 0.12 }); this.tone(1350, 0.09, { vol: 0.1, delay: 0.04 }); break;
      case 'hurt': this.tone(180, 0.22, { type: 'sawtooth', vol: 0.18, slide: -90 }); this.noise(0.12, { vol: 0.25, freq: 800 }); break;
      case 'windup': this.tone(200, 0.18, { type: 'triangle', vol: 0.08, slide: 180 }); break;
      case 'dash': this.noise(0.3, { vol: 0.3, freq: 600, sweep: 900, type: 'bandpass' }); break;
      case 'slam': this.noise(0.55, { vol: 0.45, freq: 480 }); this.tone(70, 0.5, { type: 'sine', vol: 0.35, slide: -35 }); break;
      case 'ring': this.tone(440, 0.6, { type: 'sine', vol: 0.12, slide: -300 }); break;
      case 'proj': this.tone(700, 0.15, { type: 'sine', vol: 0.1, slide: 300 }); break;
      case 'drink': [300, 380, 480].forEach((f, i) => this.tone(f, 0.1, { type: 'sine', vol: 0.15, delay: i * 0.1 })); break;
      case 'rest': [392, 494, 587].forEach((f, i) => this.tone(f, 0.7, { type: 'triangle', vol: 0.1, delay: i * 0.06 })); break;
      case 'empty': this.tone(220, 0.1, { vol: 0.08 }); break;
      case 'phase': this.tone(110, 1.2, { type: 'sawtooth', vol: 0.15, slide: -50 }); this.noise(0.8, { vol: 0.25, freq: 200 }); break;
      case 'gate': this.noise(0.6, { vol: 0.2, freq: 400, sweep: -300 }); break;
      case 'roar': this.tone(90, 1.1, { type: 'sawtooth', vol: 0.18, slide: -40 }); this.tone(134, 0.9, { type: 'sawtooth', vol: 0.1, slide: -60 }); this.noise(1.0, { vol: 0.3, freq: 300, sweep: -200 }); break;
      case 'bell': for (const d of [0, 0.17, 0.34]) { this.tone(1320, 0.5, { type: 'sine', vol: 0.16, delay: d }); this.tone(3170, 0.25, { type: 'sine', vol: 0.05, delay: d }); } break;
      case 'bark': this.noise(0.09, { vol: 0.35, freq: 700, type: 'bandpass', q: 2 }); this.tone(330, 0.09, { type: 'sawtooth', vol: 0.06, slide: -120 }); break;
      case 'howl': this.howl(); break;
      case 'death': this.tone(98, 1.8, { type: 'sawtooth', vol: 0.12, slide: -40 }); this.tone(147, 1.8, { type: 'sawtooth', vol: 0.08, slide: -60 }); break;
      case 'bossdie': this.noise(1.5, { vol: 0.35, freq: 480, sweep: -300 }); this.tone(80, 1.5, { type: 'sine', vol: 0.3, slide: -40 }); break;
      case 'victory': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.6, { type: 'triangle', vol: 0.18, delay: i * 0.12 })); break;
      case 'fanfare': [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, { vol: 0.07, delay: i * 0.13 })); break;
      case 'select': this.tone(660, 0.05, { vol: 0.08 }); break;
      case 'charge': this.tone(220, 0.7, { type: 'sawtooth', vol: 0.07, slide: 500 }); break;
      case 'chargeFull': this.tone(1200, 0.12, { type: 'triangle', vol: 0.15 }); break;
      case 'coin': this.tone(1318, 0.06, { type: 'triangle', vol: 0.16 }); this.tone(1976, 0.14, { type: 'triangle', vol: 0.16, delay: 0.06 }); break;
      case 'shush': this.noise(0.75, { vol: 0.22, freq: 5000, type: 'highpass', q: 0.7 }); break;
      case 'snap': this.noise(0.035, { vol: 0.5, freq: 3200, type: 'bandpass', q: 3 }); this.noise(0.05, { vol: 0.3, freq: 1800, type: 'bandpass', q: 4, delay: 0.03 }); break;
      case 'spit': this.noise(0.16, { vol: 0.32, freq: 2600, type: 'bandpass', q: 2.5, sweep: -1400 }); this.tone(520, 0.06, { type: 'sine', vol: 0.08, slide: 400, delay: 0.02 }); break;
      case 'splat': this.noise(0.2, { vol: 0.3, freq: 900, type: 'bandpass', q: 1.2, sweep: -500 }); break;
      case 'poof': this.noise(0.3, { vol: 0.25, freq: 1400, type: 'bandpass', q: 0.8, sweep: 1600 }); this.tone(880, 0.12, { type: 'triangle', vol: 0.08, slide: 600 }); break;
      case 'zap': this.tone(120, 0.45, { type: 'sawtooth', vol: 0.16, slide: 60 }); this.tone(181, 0.45, { type: 'sawtooth', vol: 0.1, slide: -40 }); this.noise(0.4, { vol: 0.3, freq: 2400, type: 'bandpass', q: 0.6 }); break;
      case 'hum': this.tone(100, 0.9, { type: 'sawtooth', vol: 0.06 }); this.tone(150, 0.9, { type: 'square', vol: 0.03 }); break;
      case 'beep': this.tone(1000, 0.09, { type: 'sine', vol: 0.14 }); break;
      case 'door': this.tone(140, 0.7, { type: 'sawtooth', vol: 0.05, slide: 90 }); this.tone(210, 0.5, { type: 'triangle', vol: 0.05, slide: -60, delay: 0.25 }); this.noise(0.4, { vol: 0.12, freq: 500, delay: 0.5 }); break;
      case 'crunch': this.noise(0.08, { vol: 0.35, freq: 2000, type: 'bandpass', q: 1.5 }); this.noise(0.06, { vol: 0.25, freq: 1200, type: 'bandpass', q: 1.5, delay: 0.05 }); break;
      case 'gulp': this.tone(240, 0.12, { type: 'sine', vol: 0.2, slide: -120 }); this.tone(200, 0.1, { type: 'sine', vol: 0.15, slide: -80, delay: 0.14 }); break;
    }
  },
};
