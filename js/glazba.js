'use strict';
/* =====================================================================
   GLAZBA: petlje sintetizirane u Web Audio (izbornik i borba s bossom)
   Svira kroz Sound.master, pa je utišava ista tipka za zvuk. Prije prvog
   dodira preglednik ne pušta zvuk, pa glazba krene tek tada.
   ===================================================================== */
const midi = m => 440 * Math.pow(2, (m - 69) / 12);

const TRACKS = {
  // A-mol, F, C, G: sporo i tajanstveno, kao kodek u MGS-u
  menu: {
    bpm: 84, vol: 0.9,
    step(M, i, t, s16) {
      const chords = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]];
      const ch = chords[Math.floor(i / 16) % 4], k = i % 16;
      if (k === 0) ch.forEach(n => M.note(midi(n), t, s16 * 16, 'triangle', 0.035));
      // bez činele: u tihoj glazbi njen kratki šum zvuči kao pucketanje dok akord zamire
      if (k % 2 === 0) M.note(midi(ch[[0, 1, 2, 1][(k / 2) % 4]] + 12), t, s16 * 1.6, 'sine', 0.05);
    },
  },
  // D frigijski: bas u osminkama, bubanj, mračna melodija svaka dva takta
  boss: {
    // ispod zvučnih efekata: najava napada mora se čuti preko glazbe
    bpm: 150, vol: 0.35,
    step(M, i, t, s16) {
      const k = i % 16, bar = Math.floor(i / 16) % 4;
      const bass = [38, 38, 50, 38, 39, 39, 51, 39];
      if (k % 2 === 0) M.note(midi(bass[k / 2] + (bar === 3 ? 3 : 0)), t, s16 * 1.7, 'sawtooth', 0.045);
      if (k === 0 || k === 6 || k === 8 || (bar === 3 && k === 14)) M.drum('kick', t, 0.5);
      if (k === 4 || k === 12) M.drum('snare', t, 0.16);
      if (k % 2 === 1) M.drum('hat', t, 0.02);
      const lead = [62, 0, 65, 0, 63, 0, 62, 0, 58, 0, 60, 0, 61, 0, 0, 0, 62, 0, 65, 0, 67, 0, 65, 0, 63, 0, 62, 0, 61, 0, 62, 0];
      const n = lead[i % 32];
      if (n) M.note(midi(n + 12), t, s16 * 1.8, 'square', 0.03);
    },
  },
  // zadnja faza bossa: ista tema, brže, bas u šesnaestinkama i melodija udvostručena oktavu niže
  boss2: {
    bpm: 172, vol: 0.35,
    step(M, i, t, s16) {
      const k = i % 16, bar = Math.floor(i / 16) % 4;
      const bass = [38, 38, 50, 38, 39, 39, 51, 39];
      M.note(midi(bass[Math.floor(k / 2)] + (bar === 3 ? 3 : 0)), t, s16 * 0.9, 'sawtooth', 0.04);
      if (k % 4 === 0 || k === 14) M.drum('kick', t, 0.5);
      if (k === 4 || k === 12 || (bar === 3 && k >= 13)) M.drum('snare', t, 0.16);
      if (k % 2 === 1) M.drum('hat', t, 0.025);
      const lead = [62, 0, 65, 0, 63, 0, 62, 0, 58, 0, 60, 0, 61, 0, 0, 0, 62, 0, 65, 0, 67, 0, 65, 0, 63, 0, 62, 0, 61, 0, 62, 0];
      const n = lead[i % 32];
      if (n) { M.note(midi(n + 12), t, s16 * 1.8, 'square', 0.03); M.note(midi(n), t, s16 * 1.8, 'sawtooth', 0.02); }
    },
  },
};

const Music = {
  want: null, playing: null, gain: null, i: 0, nextT: 0,
  // naziv petlje ili null za tišinu; promjena se utiša pa krene nova
  set(name) { this.want = name; },
  note(freq, t, dur, type, vol) {
    const ctx = Sound.ctx, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.gain);
    osc.start(t); osc.stop(t + dur + 0.05);
  },
  drum(kind, t, vol) {
    const ctx = Sound.ctx;
    if (kind === 'kick') {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.setValueAtTime(150, t); osc.frequency.exponentialRampToValueAtTime(45, t + 0.14);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g); g.connect(this.gain); osc.start(t); osc.stop(t + 0.2);
      return;
    }
    if (!Sound.nbuf) {
      const len = ctx.sampleRate * 2;
      Sound.nbuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = Sound.nbuf.getChannelData(0);
      for (let j = 0; j < len; j++) d[j] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = Sound.nbuf;
    f.type = kind === 'snare' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 'snare' ? 1800 : 7000;
    const dur = kind === 'snare' ? 0.12 : 0.03;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.gain);
    src.start(t, Math.random()); src.stop(t + dur + 0.02);
  },
  switchTrack() {
    const ctx = Sound.ctx;
    if (this.gain) {
      const old = this.gain;
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(() => old.disconnect(), 2500);
    }
    this.gain = null; this.playing = this.want; this.i = 0; this.nextT = ctx.currentTime + 0.1;
    if (!this.playing) return;
    this.gain = ctx.createGain();
    this.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.gain.gain.setTargetAtTime(TRACKS[this.playing].vol, ctx.currentTime, 0.4);
    this.gain.connect(Sound.master);
  },
  // rasporedi note do zadanog trenutka (sekunde konteksta)
  schedule(until) {
    const T = TRACKS[this.playing], s16 = 60 / T.bpm / 4;
    while (this.nextT < until) { T.step(this, this.i, this.nextT, s16); this.i++; this.nextT += s16; }
  },
  tick() {
    const ctx = Sound.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.playing !== this.want) this.switchTrack();
    if (!this.playing) return;
    // nakon pauze ili skrivenog taba ne sustiže propušteno
    if (this.nextT < ctx.currentTime - 0.2) this.nextT = ctx.currentTime + 0.05;
    this.schedule(ctx.currentTime + 0.15);
  },
};
setInterval(() => Music.tick(), 50);
