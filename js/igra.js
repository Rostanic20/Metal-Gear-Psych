'use strict';

/* CONFIG i TUNING (osobni tekstovi i težina) su u js/config.js */

/* =====================================================================
   3) POMOĆNE FUNKCIJE
   ===================================================================== */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
function turnToward(cur, target, maxStep) { return cur + clamp(angDiff(cur, target), -maxStep, maxStep); }
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
}

const FONT_UI = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const FONT_SERIF = 'Georgia, "Times New Roman", serif';
const FONT_MONO = 'ui-monospace, Consolas, "Courier New", monospace';
const font = (size, fam = FONT_UI, weight = '') => `${weight} ${size}px ${fam}`.trim();

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function wrapText(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let w of para.split(' ')) {
      while (ctx.measureText(w).width > maxW && w.length > 1) {
        let n = w.length - 1;
        while (n > 1 && ctx.measureText(w.slice(0, n)).width > maxW) n--;
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, n)); w = w.slice(n);
      }
      const t = line ? line + ' ' + w : w;
      if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}
function spaced(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px'; }
// Najveća veličina fonta (do maxSize) s kojom tekst stane u maxW, uključujući razmak slova
function fitFont(ctx, text, maxW, maxSize, fam, weight = '', spacing = 0) {
  let size = maxSize;
  for (; size > 8; size -= 1) {
    ctx.font = font(size, fam, weight);
    spaced(ctx, 0);
    if (ctx.measureText(text).width + spacing * text.length <= maxW) break;
  }
  ctx.font = font(size, fam, weight);
  spaced(ctx, spacing);
  return size;
}

/* =====================================================================
   4) ZVUK (Web Audio API, sve sintetizirano)
   ===================================================================== */
const Sound = {
  ctx: null, master: null, muted: false, nbuf: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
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
  // Zavijanje: ton se polako digne, zadrži s vibratom pa padne; viši harmonik i malo daha da ne zvuči kao sirena
  howl() {
    if (!this.ctx || this.muted) return;
    // glas "a-uuu": formant klizi s otvorenog na zatvoreni samoglasnik; ton samo lagano pliva, jak pravilni vibrato zvuči kao sirena
    const ctx = this.ctx, t = ctx.currentTime, dur = 1.5, f = rand(470, 540);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.23, t + 0.12);
    g.gain.setValueAtTime(0.23, t + 0.85);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    g.connect(this.master);
    const vowel = ctx.createBiquadFilter(), soft = ctx.createBiquadFilter();
    vowel.type = 'bandpass'; vowel.Q.value = 2.5;
    vowel.frequency.setValueAtTime(1400, t); vowel.frequency.exponentialRampToValueAtTime(700, t + 0.5);
    soft.type = 'lowpass'; soft.frequency.value = 2400;
    vowel.connect(soft); soft.connect(g);
    const voice = [['sawtooth', 0.55, vowel], ['sine', 0.5, g]].map(([type, vol, to]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; og.gain.value = vol;
      o.frequency.setValueAtTime(f * 0.8, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
      o.frequency.linearRampToValueAtTime(f * 1.04, t + 0.85);
      o.frequency.exponentialRampToValueAtTime(f * 0.76, t + dur);
      o.connect(og); og.connect(to);
      return o;
    });
    const lfos = [[0.9, 0.012], [2.7, 0.006]].map(([rate, amt]) => {
      const l = ctx.createOscillator(), d = ctx.createGain();
      l.frequency.value = rate; d.gain.value = f * amt;
      l.connect(d); for (const o of voice) d.connect(o.frequency);
      return l;
    });
    for (const o of [...voice, ...lfos]) { o.start(t); o.stop(t + dur + 0.05); }
    this.noise(0.25, { vol: 0.04, freq: 1200, type: 'bandpass', q: 1 });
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
    }
  },
};

/* =====================================================================
   5) SPREMANJE NAPRETKA (localStorage, uvijek u try/catch)
   ===================================================================== */
const SAVE_KEY = 'mgpsych_v1';
const Save = {
  data: { v: 3, level: 1, caught: 0, deaths: 0, time: 0, muted: false },
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d === 'object') {
          // v1 nije imao laboratorij (Freud 3, čestitka 4), v2 nije imao Štenaru (knjižnica 2 i dalje)
          if (!d.v && d.level >= 3) d.level++;
          if ((d.v || 1) < 3 && d.level >= 2) d.level++;
          Object.assign(this.data, d, { v: 3 });
        }
      }
    } catch (e) { /* privatni način rada ili blokiran storage: igra radi i bez toga */ }
  },
  write() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* ignoriraj */ }
  },
  reset() {
    this.data = { v: 3, level: 1, caught: 0, deaths: 0, time: 0, muted: this.data.muted };
    this.write();
  },
};

/* =====================================================================
   6) ULAZ: tipkovnica + joystick i tipke na dodir
   ===================================================================== */
const Input = {
  keys: new Set(),      // trenutno držane tipke (kretanje)
  pressed: new Set(),   // akcije pritisnute od zadnjeg logičkog koraka
  held: new Set(),      // tipke na dodir koje se trenutno drže (za nabijeni udarac)
  taps: [],             // dodiri/klikovi na canvas u logičkim koordinatama
  stick: { x: 0, y: 0, active: false },
};
const KEYMAP = {
  KeyJ: 'attack', KeyK: 'attack', Space: 'roll', KeyE: 'act', Enter: 'confirm',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
};
const advancePressed = () => ['attack', 'act', 'roll', 'confirm', 'tap'].some(a => Input.pressed.has(a));

window.addEventListener('keydown', e => {
  Sound.init();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { setPaused(!Pause.on); return; }
  Input.keys.add(e.code);
  const a = KEYMAP[e.code];
  if (a) Input.pressed.add(a);
  Input.pressed.add('any');
});
window.addEventListener('keyup', e => Input.keys.delete(e.code));
window.addEventListener('blur', () => setPaused(true));

// --- pauza (P / Esc / tipka gore desno; automatski kad prozor izgubi fokus) ---
const Pause = { on: false };
function setPaused(on) {
  Input.keys.clear(); Input.pressed.clear(); Input.held.clear(); Input.taps.length = 0; resetStick();
  if (on && !isLevel(scene)) on = false;
  if (Pause.on === on) return;
  Pause.on = on;
  if (on) Save.write();
}

function moveVector() {
  const k = Input.keys;
  let x = 0, y = 0;
  if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
  if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
  if (Input.stick.active) { x += Input.stick.x; y += Input.stick.y; }
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  return { x, y, m: Math.min(1, m) };
}

// --- touch ---
const stickZone = document.getElementById('stickZone');
const stickBase = document.getElementById('stickBase');
const stickKnob = document.getElementById('stickKnob');
let stickId = null, stickOX = 0, stickOY = 0;
const STICK_R = 50;

function markTouch() { document.body.classList.add('touch'); }
if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) markTouch();
window.addEventListener('touchstart', markTouch, { passive: true });

function resetStick() {
  stickId = null;
  Input.stick.active = false; Input.stick.x = 0; Input.stick.y = 0;
  stickKnob.style.transform = '';
  stickBase.style.left = ''; stickBase.style.top = '';
}
stickZone.addEventListener('pointerdown', e => {
  e.preventDefault(); Sound.init();
  Input.pressed.add('tap'); Input.pressed.add('any');
  if (stickId !== null) return;
  stickId = e.pointerId;
  try { stickZone.setPointerCapture(e.pointerId); } catch (err) { /* nije kritično */ }
  const r = stickZone.getBoundingClientRect();
  stickOX = e.clientX; stickOY = e.clientY;
  stickBase.style.left = (e.clientX - r.left) + 'px';
  stickBase.style.top = (e.clientY - r.top) + 'px';
  Input.stick.active = true;
});
stickZone.addEventListener('pointermove', e => {
  if (e.pointerId !== stickId) return;
  let dx = e.clientX - stickOX, dy = e.clientY - stickOY;
  const m = Math.hypot(dx, dy);
  if (m > STICK_R) { dx *= STICK_R / m; dy *= STICK_R / m; }
  stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  const nx = dx / STICK_R, ny = dy / STICK_R;
  const nm = Math.hypot(nx, ny);
  if (nm < 0.15) { Input.stick.x = 0; Input.stick.y = 0; } else { Input.stick.x = nx; Input.stick.y = ny; }
});
const stickEnd = e => { if (e.pointerId === stickId) resetStick(); };
stickZone.addEventListener('pointerup', stickEnd);
stickZone.addEventListener('pointercancel', stickEnd);

document.querySelectorAll('.btn').forEach(btn => {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); Sound.init();
    Input.pressed.add(btn.dataset.a); Input.pressed.add('tap'); Input.pressed.add('any');
    Input.held.add(btn.dataset.a);
    btn.classList.add('on');
  });
  const off = () => { btn.classList.remove('on'); Input.held.delete(btn.dataset.a); };
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off);
  btn.addEventListener('pointerleave', off);
});

// iOS Safari dopušta pokretanje zvuka tek na touchend/click, ne na pointerdown
document.addEventListener('touchend', () => Sound.init(), { passive: true });
document.addEventListener('click', () => Sound.init());

// Spriječi zumiranje, scroll i kontekstni izbornik
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());

// --- zvuk on/off ---
const muteBtn = document.getElementById('mute');
function updateMuteBtn() { muteBtn.textContent = Sound.muted ? '🔇' : '🔊'; }
function toggleMute() {
  Sound.init();
  Sound.setMuted(!Sound.muted);
  Save.data.muted = Sound.muted; Save.write();
  updateMuteBtn();
}
muteBtn.addEventListener('pointerdown', e => { e.stopPropagation(); });
muteBtn.addEventListener('click', e => { e.stopPropagation(); toggleMute(); muteBtn.blur(); });
const pauseBtn = document.getElementById('pause');
pauseBtn.addEventListener('pointerdown', e => { e.stopPropagation(); });
pauseBtn.addEventListener('click', e => { e.stopPropagation(); setPaused(!Pause.on); pauseBtn.blur(); });

/* =====================================================================
   7) CANVAS: skaliranje i oštrina na retina ekranima
   ===================================================================== */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// Logički svijet: kraća strana ekrana = 360 jedinica. Sve se crta u tim jedinicama.
const view = { w: 360, h: 640, scale: 1, dpr: 1, safeTop: 0, safeLeft: 0, safeBottomCss: 0 };
const safeProbe = document.getElementById('safeProbe');
function resize() {
  const cssW = window.innerWidth, cssH = window.innerHeight;
  // 2x je dovoljno oštro; 3x utrostručuje posao punjenja piksela na slabijim mobitelima
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.scale = Math.min(cssW, cssH) / 360;
  view.w = cssW / view.scale;
  view.h = cssH / view.scale;
  canvas.width = Math.round(cssW * view.dpr);
  canvas.height = Math.round(cssH * view.dpr);
  const ps = getComputedStyle(safeProbe);
  view.safeTop = (parseFloat(ps.paddingTop) || 0) / view.scale;
  // iPhone položeno: notch s lijeve strane; HUD se pomiče udesno za toliko
  view.safeLeft = (parseFloat(ps.paddingLeft) || 0) / view.scale;
  view.safeBottomCss = parseFloat(ps.paddingBottom) || 0;
}
window.addEventListener('resize', resize);
// Na mobitelu adresna traka i navigacija preglednika pojedu petinu ekrana. Fullscreen smije
// krenuti samo odmah nakon dodira (START), a iPhone Safari ga nema pa se tamo ništa ne mijenja.
function enterFullscreen() {
  const el = document.documentElement;
  if (!isTouch() || document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
window.addEventListener('orientationchange', () => setTimeout(resize, 100));
// safe-area (izrez kamere) preglednik javi tek malo nakon ulaska u fullscreen, pa mjeri ponovno
document.addEventListener('fullscreenchange', () => { resize(); setTimeout(resize, 150); setTimeout(resize, 600); });

canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); Sound.init();
  const r = canvas.getBoundingClientRect();
  Input.taps.push({ x: (e.clientX - r.left) / view.scale, y: (e.clientY - r.top) / view.scale });
  Input.pressed.add('tap'); Input.pressed.add('any');
  // lijevi klik mišem u levelu je napad (držanje = nabijeni udarac); u izborniku, dijalogu i pauzi ostaje klik
  if (e.pointerType === 'mouse' && e.button === 0 && isLevel(scene) && !scene.menu && !Pause.on && !Dialog.cur) {
    Input.pressed.add('attack'); Input.held.add('attack');
  }
});
window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) Input.held.delete('attack'); });

const isPortrait = () => view.h > view.w;
const isTouch = () => document.body.classList.contains('touch');
const touchUI = () => isTouch() && document.body.classList.contains('playing');
// Koliko logičkih jedinica pri dnu ekrana pokrivaju kontrole na dodir (gornji rub tipke KAVA/KUTIJA)
const controlsInset = () => (touchUI() && isPortrait() ? (200 + view.safeBottomCss) / view.scale : 0);
// U landscapeu kontrole su u donjim kutovima: traka bossa ide između njih
// Na mobitelu se svijet (mapa i likovi) uvećava do iste fizičke veličine u svakom položaju:
// položeno u pregledniku visina je samo ~300 css px pa bi bez toga sve bilo sitnije nego uspravno.
// HUD, dijalozi i tipke ostaju u istoj mjeri; u borbi cameraZoom odmiče prema 1x po potrebi.
const WORLD_CSS_PER_UNIT = 1.5;
const worldZoom = () => (isTouch() ? Math.max(1, WORLD_CSS_PER_UNIT / view.scale) : 1);
// Kamera po x (u jedinicama svijeta): položeno su joystick i tipke sa strana, pa se Marin drži u slobodnom
// pojasu između njih, a rub mape smije doći samo do ruba tog pojasa (inače je Marin pod palcem)
function cameraX(fx, mw, Z) {
  const s = controlsSides(), left = s.left / Z, free = (view.w - s.left - s.right) / Z;
  const cx = fx - left - free / 2;
  if (mw == null) return cx;
  return mw <= free ? (mw - free) / 2 - left : clamp(cx, -10 - left, mw - free + 10 - left);
}
// U borbi (b = boss) kamera se odmakne do 1x koliko treba da boss i Marin stanu; promjene su glatke
function cameraZoom(L, p, b, availH) {
  let target = worldZoom();
  if (b) target = clamp(Math.min(view.w / (Math.abs(b.x - p.x) + 120), availH / (Math.abs(b.y - p.y) + 150)), 1, target);
  L.camZ = L.camZ == null ? target : L.camZ + (target - L.camZ) * 0.08;
  return L.camZ;
}
const controlsSides = () => (touchUI() && !isPortrait() ? { left: 150 / view.scale, right: 210 / view.scale } : { left: 0, right: 0 });

/* =====================================================================
   8) ZAJEDNIČKI SUSTAVI: fade, obavijesti, čestice, radio
   ===================================================================== */
const Fade = {
  a: 0, dir: 0, cb: null, speed: 2.5,
  start(cb, speed = 2.5) { this.dir = 1; this.cb = cb; this.speed = speed; },
  update(dt) {
    if (this.dir === 1) {
      this.a += dt * this.speed;
      if (this.a >= 1) { this.a = 1; this.dir = -1; const cb = this.cb; this.cb = null; if (cb) cb(); }
    } else if (this.dir === -1) {
      this.a -= dt * this.speed;
      if (this.a <= 0) { this.a = 0; this.dir = 0; }
    }
  },
  draw(c) { if (this.a > 0) { c.fillStyle = `rgba(0,0,0,${this.a})`; c.fillRect(0, 0, view.w, view.h); } },
};

// savjet iz CONFIG.savjeti pokaže se samo prvi put; zapamćeno u saveu, pa se ne ponavlja nakon smrti
function savjet(key) {
  const seen = Save.data.savjeti || (Save.data.savjeti = {});
  if (seen[key] || !CONFIG.savjeti[key]) return;
  seen[key] = true;
  Save.write();
  Toast.push(CONFIG.savjeti[key], '#bfe9ff', 4);
}
// obavijesti počinju na safeTop + 80, najviše 3 po 26 px: veliki natpisi idu ispod ovoga
const TOASTS_END = 150;
const Toast = {
  list: [],
  push(text, color = '#fff', dur = 2.2) { this.list.push({ text, color, t: 0, dur }); if (this.list.length > 3) this.list.shift(); },
  update(dt) { this.list.forEach(m => (m.t += dt)); this.list = this.list.filter(m => m.t < m.dur); },
  draw(c) {
    // ispod HUD-a borbenih levela (zadnji redak, naziv oružja, je na safeTop + 60)
    let y = view.safeTop + 80;
    c.font = font(12, FONT_UI, '700');
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const m of this.list) {
      const a = Math.min(1, m.t * 6, (m.dur - m.t) * 3);
      c.globalAlpha = a;
      // tekstovi iz CONFIG-a mogu biti dugi: smanji slova dok ne stane u širinu mobitela
      fitFont(c, m.text, view.w - 36, 12, FONT_UI, '700');
      const w = c.measureText(m.text).width + 20;
      c.fillStyle = 'rgba(0,0,0,0.65)'; rrect(c, view.w / 2 - w / 2, y - 11, w, 22, 11); c.fill();
      c.fillStyle = m.color; c.fillText(m.text, view.w / 2, y + 0.5);
      y += 26;
    }
    c.globalAlpha = 1; c.textBaseline = 'alphabetic';
  },
};

class Particles {
  constructor() { this.list = []; }
  add(x, y, vx, vy, life, color, size, drag = 3) { this.list.push({ x, y, vx, vy, life, max: life, color, size, drag }); }
  burst(x, y, n, color, speed, life, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * rand(0.3, 1);
      this.add(x, y, Math.cos(a) * s, Math.sin(a) * s, life * rand(0.6, 1), color, size * rand(0.6, 1.2));
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k;
      p.life -= dt;
    }
    this.list = this.list.filter(p => p.life > 0);
  }
  draw(c) {
    for (const p of this.list) {
      c.globalAlpha = clamp(p.life / p.max, 0, 1);
      c.fillStyle = p.color;
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    c.globalAlpha = 1;
  }
}

// --- Radio pozivi s portretom ---
const shownRadio = new Set();
function radio(kada) {
  CONFIG.radioPozivi.forEach((c, i) => {
    if (c.kada === kada && !shownRadio.has(i)) { shownRadio.add(i); Dialog.queue.push(c); }
  });
}

// Jednostavan portret generiran iz imena (uvijek isti za isto ime)
function drawPortrait(c, x, y, s, name, talking, t, look = {}) {
  const h = hashStr(name), longHair = !!look.dugaKosa;
  const skins = ['#f1c7a5', '#e0ac85', '#c68863', '#9a6541', '#f5d6c0'];
  const hairs = ['#2b1d14', '#5a3a22', '#c9a14a', '#151515', '#a33b2a', '#7d7d7d', '#e2dccf'];
  const shirts = ['#3c6e91', '#8e3b46', '#4b7f52', '#6c4f8f', '#b07a2a'];
  const skin = skins[h % skins.length], hair = look.kosa || hairs[(h >>> 4) % hairs.length], shirt = shirts[(h >>> 8) % shirts.length];
  const style = longHair ? 1 : (h >>> 12) % 4, glasses = !longHair && ((h >>> 15) & 3) === 0;
  c.save();
  rrect(c, x, y, s, s, 4); c.clip();
  c.fillStyle = '#0b1f17'; c.fillRect(x, y, s, s);
  const px = SPR.portraits && SPR.portraits[name.toLowerCase()];
  if (px) {
    const frame = (t % 3.2) < 0.12 ? px.blink : talking && Math.floor(t * 9) % 2 === 0 ? px.talk : px.idle;
    c.imageSmoothingEnabled = false;
    c.drawImage(frame, Math.round(x), Math.round(y), s, s);
    c.fillStyle = 'rgba(40,255,140,0.12)'; c.fillRect(x, y, s, s);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < s; i += 3) c.fillRect(x, y + i, s, 1);
    c.restore();
    return;
  }
  const cx = x + s / 2, cy = y + s * 0.47;
  // kosa iza glave (duga)
  c.fillStyle = hair;
  if (style === 1) { rrect(c, cx - s * 0.27, cy - s * 0.12, s * 0.54, s * 0.5, s * 0.12); c.fill(); }
  // ramena
  c.fillStyle = shirt;
  c.beginPath(); c.ellipse(cx, y + s * 1.02, s * 0.42, s * 0.3, 0, 0, TAU); c.fill();
  // vrat i glava
  c.fillStyle = skin;
  c.fillRect(cx - s * 0.07, cy + s * 0.15, s * 0.14, s * 0.16);
  c.beginPath(); c.ellipse(cx, cy, s * 0.2, s * 0.24, 0, 0, TAU); c.fill();
  // kosa
  c.fillStyle = hair;
  c.beginPath(); c.ellipse(cx, cy - s * 0.12, s * 0.22, s * 0.15, 0, Math.PI, TAU); c.fill();
  if (style === 2) circle(c, cx, cy - s * 0.3, s * 0.09);
  if (style === 3) for (let i = -2; i <= 2; i++) circle(c, cx + i * s * 0.09, cy - s * 0.2, s * 0.07);
  // oči (povremeno trepću)
  const blink = (t % 3.2) < 0.12;
  c.fillStyle = '#1a1a1a';
  if (blink) { c.fillRect(cx - s * 0.11, cy - s * 0.01, s * 0.07, s * 0.015); c.fillRect(cx + s * 0.04, cy - s * 0.01, s * 0.07, s * 0.015); }
  else { c.fillRect(cx - s * 0.1, cy - s * 0.03, s * 0.05, s * 0.05); c.fillRect(cx + s * 0.05, cy - s * 0.03, s * 0.05, s * 0.05); }
  if (glasses) {
    c.strokeStyle = '#222'; c.lineWidth = 1.2;
    c.strokeRect(cx - s * 0.14, cy - s * 0.06, s * 0.11, s * 0.09);
    c.strokeRect(cx + s * 0.03, cy - s * 0.06, s * 0.11, s * 0.09);
  }
  // usta (miču se dok priča)
  c.fillStyle = '#5a2a22';
  if (talking && Math.floor(t * 9) % 2 === 0) { c.beginPath(); c.ellipse(cx, cy + s * 0.12, s * 0.05, s * 0.04, 0, 0, TAU); c.fill(); }
  else c.fillRect(cx - s * 0.05, cy + s * 0.11, s * 0.1, s * 0.015);
  // zeleni monitor + scanlines
  c.fillStyle = 'rgba(40,255,140,0.12)'; c.fillRect(x, y, s, s);
  c.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < s; i += 3) c.fillRect(x, y + i, s, 1);
  c.restore();
  c.strokeStyle = '#3ddc84'; c.lineWidth = 1.5; rrect(c, x, y, s, s, 4); c.stroke();
}

const Dialog = {
  queue: [], cur: null, shown: 0, openT: 0, blipAcc: 0, t: 0,
  get active() { return !!this.cur || this.queue.length > 0; },
  update(dt) {
    if (!this.cur) { this.cur = this.queue.shift(); this.shown = 0; this.openT = 0; Sound.play('radio'); }
    this.openT += dt; this.t += dt;
    if (this.openT < 0.3) return;
    const len = this.cur.tekst.length;
    if (this.shown < len) {
      this.shown = Math.min(len, this.shown + dt * 48);
      this.blipAcc += dt;
      if (this.blipAcc > 0.07) { this.blipAcc = 0; Sound.play('blip'); }
    }
    if (advancePressed()) {
      if (this.shown < len) this.shown = len; else this.cur = null;
    }
  },
  draw(c) {
    const d = this.cur;
    if (!d) return;
    const open = Math.min(1, this.openT / 0.3);
    // ispod reda tipki pauza/zvuk (8 + 38 css px), preko cijele širine
    const W = Math.min(view.w - 16, 560), x = (view.w - W) / 2, y = view.safeTop + 50 / view.scale;
    const pad = 10, ps = 56;
    c.font = font(12.5, FONT_UI, '600');
    const lines = wrapText(c, d.tekst, W - ps - pad * 3);
    const H = Math.max(ps + pad * 2 + 14, 52 + lines.length * 17 + pad);
    c.save();
    c.translate(0, y + H / 2); c.scale(1, open); c.translate(0, -(y + H / 2));
    c.fillStyle = 'rgba(3,16,11,0.94)'; rrect(c, x, y, W, H, 8); c.fill();
    c.strokeStyle = 'rgba(61,220,132,0.8)'; c.lineWidth = 1.5; c.stroke();
    if (open < 1) {
      c.fillStyle = 'rgba(61,220,132,0.4)';
      for (let i = 0; i < 6; i++) c.fillRect(x + 4, y + Math.random() * H, W - 8, 1);
      c.restore(); return;
    }
    const talking = this.shown < d.tekst.length;
    drawPortrait(c, x + pad, y + pad + 14, ps, d.ime, talking, this.t, d);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.font = font(9.5, FONT_MONO, '700');
    c.fillStyle = Math.floor(this.t * 2) % 2 ? '#3ddc84' : '#1f7a4a';
    c.fillText('● RADIO VEZA', x + pad, y + pad + 6);
    c.fillStyle = '#9ff5c6';
    c.font = font(11, FONT_UI, '800');
    c.fillText(d.ime.toUpperCase(), x + pad * 2 + ps, y + pad + 26);
    c.font = font(12.5, FONT_UI, '600');
    c.fillStyle = '#e8fff2';
    let remaining = Math.floor(this.shown);
    lines.forEach((ln, i) => {
      if (remaining <= 0) return;
      c.fillText(ln.slice(0, remaining), x + pad * 2 + ps, y + 52 + i * 17);
      remaining -= ln.length + 1;
    });
    if (!talking && Math.floor(this.t * 3) % 2 === 0) {
      c.textAlign = 'right'; c.font = font(10, FONT_UI, '700'); c.fillStyle = '#3ddc84';
      c.fillText('dalje ▸', x + W - pad, y + H - 6);
    }
    c.restore();
  },
};

/* =====================================================================
   9) LIKOVI: crtanje studenta, asistenata i Freuda (sve kodom)
   ===================================================================== */
function shadow(c, x, y, rx, ry) {
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(x, y + 3, rx, ry, 0, 0, TAU); c.fill();
}

/* --- Pixel-art spriteovi ---
   Svaki lik je tekstualni grid: jedno slovo = jedna uloga boje iz palete, '.' = prozirno.
   Likove (16x24), Freuda, oružja, pločice i rekvizite nacrtao je Fable; podaci su prepisani
   doslovno iz njegovih fajlova. Uloge za likove: I obrub kose, h kosa, H sjena kose, s koža,
   S sjena kože, o obrub kože, e oči, c odjeća, C sjena odjeće, k obrub odjeće, x/X dodatak,
   p/P/q hlače ili noge, b/B obuća, w košulja, y papir, g naočale. Desno je zrcalo lijevog. */
const SPR_W = 16, SPR_H = 24;
/* Likovi, roll i pločice faksa (Fable) su u js/art/likovi.js */

const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// tamniji ton s blagim pomakom prema plavom: sjene u pixel artu nisu samo crnje od boje
function shade(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return [Math.round(r * f * 0.92), Math.round(g * f * 0.97), Math.min(255, Math.round(b * f * 1.05 + 6))];
}
function makePalette(o) {
  const pal = {
    I: shade(o.hair, 0.5), h: o.bald ? hexRgb(o.skin) : hexRgb(o.hair), H: o.bald ? hexRgb(o.hair) : shade(o.hair, 0.78),
    s: hexRgb(o.skin), S: shade(o.skin, 0.84), o: shade(o.skin, 0.45), e: [34, 24, 24],
    c: hexRgb(o.cloth), C: shade(o.cloth, 0.74), k: shade(o.cloth, 0.42),
    x: hexRgb(o.accent), X: shade(o.accent, 0.7),
    p: hexRgb(o.pants), P: shade(o.pants, 0.8), q: shade(o.pants, 0.5),
    b: hexRgb(o.shoes), B: shade(o.shoes, 0.6),
    w: [240, 237, 228], y: [217, 207, 174], g: [26, 26, 30],
  };
  return pal;
}
function gridToCanvas(rows, pal, white, w = SPR_W) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = rows.length;
  const g = cv.getContext('2d'), img = g.createImageData(w, rows.length);
  rows.forEach((row, y) => {
    if (row.length !== w) console.warn(`sprite: red ${y} ima ${row.length} znakova umjesto ${w}: "${row}"`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = white ? [255, 255, 255] : pal[ch];
      if (!col) { console.warn(`sprite: nema boje za "${ch}"`); continue; }
      img.data.set([col[0], col[1], col[2], 255], (y * w + x) * 4);
    }
  });
  g.putImageData(img, 0, 0);
  return cv;
}
const hexPal = p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, hexRgb(v)]));
// Lik sa smjerovima down/up/left i imenovanim sličicama; desno je zrcalo lijevog
function buildDirSet(grid, pal, w) {
  const build = white => {
    const set = {};
    for (const dir of ['down', 'up', 'left']) {
      set[dir] = {};
      for (const [f, rows] of Object.entries(grid[dir])) set[dir][f] = gridToCanvas(rows, pal, white, w);
    }
    set.right = {};
    for (const f of Object.keys(set.left)) set.right[f] = mirrorCanvas(set.left[f]);
    return set;
  };
  return { normal: build(false), flash: build(true) };
}
function mirrorCanvas(src) {
  const cv = document.createElement('canvas');
  cv.width = src.width; cv.height = src.height;
  const g = cv.getContext('2d');
  g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0);
  return cv;
}
/* Freud i oružja (Fable) su u js/art/freud.js */

const SPR = { marin: null, klara: null, prof: [], roll: null, freud: {}, weapons: {} };
function buildSprites() {
  const marinPal = makePalette({ hair: '#3b2618', skin: '#e9c19c', cloth: '#3f8a5c', pants: '#4e6496', shoes: '#5a3e30', accent: '#8a4632' });
  SPR.marin = buildDirSet(MARIN, marinPal, 16);
  SPR.marinAttack = buildDirSet(MARIN_ATTACK, marinPal, 16);
  SPR.klara = buildDirSet(KLARA, makePalette({ hair: '#5e3b22', skin: '#f0c8a8', cloth: '#b04a7a', pants: '#f0c8a8', shoes: '#d9557f', accent: '#ff9fc4' }), 16);
  SPR.prof = GUARD_LOOK.map(l => buildDirSet(ASSISTANT, makePalette({ hair: l.hair, skin: l.skin, cloth: l.color, pants: '#3a3f4a', shoes: '#1f1f24', accent: '#8a2a2a', bald: l.bald }), 16));
  // pločice faksa; vrata su objekt od četiri dijela
  const facPal = hexPal(FAC_PALETTE);
  SPR.fac = {};
  for (const [k, v] of Object.entries(FAC_TILES)) {
    SPR.fac[k] = Array.isArray(v) ? gridToCanvas(v, facPal, false, 20)
      : Object.fromEntries(Object.entries(v).map(([p, rows]) => [p, gridToCanvas(rows, facPal, false, 20)]));
  }
  // Freudova soba: pločice 20x20 i rekviziti (svaki rekvizit ima svoju paletu i imenovane sličice)
  const arenaPal = hexPal(ARENA_PALETTE);
  SPR.arena = Object.fromEntries(Object.entries(ARENA_TILES).map(([k, rows]) => [k, gridToCanvas(rows, arenaPal, false, 20)]));
  // novčić je Fableova ECTS kugla prebojana u zlato
  const COIN = { ...ECTS_ORB, palette: { ...ECTS_ORB.palette, M: '#e6b422', N: '#a8741a', Z: '#fff2a8' } };
  const props = { BOOKCASE, COUCH, ARMCHAIR, LAMP, COFFEE_MACHINE, FOG_GATE, DUMMY, BOX, SCRIPT_PICKUP, CHECKPOINT, COIN, FLOOR_MESSAGE };
  SPR.props = {};
  for (const [name, P] of Object.entries(props)) {
    const pal = hexPal(P.palette);
    SPR.props[name] = {};
    for (const [f, rows] of Object.entries(P)) if (Array.isArray(rows)) SPR.props[name][f] = gridToCanvas(rows, pal, false, P.w);
  }
  // roll: 4 sličice po smjeru, desno = zrcalo lijevog
  SPR.roll = {};
  for (const dir of ['down', 'up', 'left']) SPR.roll[dir] = MARIN_ROLL[dir].map(rows => gridToCanvas(rows, marinPal, false, 16));
  SPR.roll.right = SPR.roll.left.map(mirrorCanvas);
  // Freud: odijelo malo svjetlije nego na Fableovu listu jer je pod arene taman; z = boja faze
  for (const ph of [1, 2, 3]) {
    const pal = hexPal({ ...FREUD_PALETTE, c: '#666b8c', C: '#4a4e6c', z: '#' + PHASE[ph].color.split(',').map(n => (+n).toString(16).padStart(2, '0')).join('') });
    SPR.freud[ph] = buildDirSet(withKneel(FREUD_GRID, FREUD_KNEEL), pal, 32);
  }
  for (const [k, a] of Object.entries(WEAPON_ART)) {
    const pal = hexPal(a.palette);
    SPR.weapons[k] = { icon: gridToCanvas(a.icon, pal, false, 16), held: gridToCanvas(a.held, pal, false, 16) };
  }
  const kutijaPal = hexPal(KUTIJA_ART.palette);
  SPR.weapons.kutija = { icon: gridToCanvas(KUTIJA_ART.icon, kutijaPal, false, 16), held: gridToCanvas(KUTIJA_ART.held, kutijaPal, false, 16) };
  const projPal = hexPal(FREUD_PROJ.palette);
  SPR.freudProj = { a: gridToCanvas(FREUD_PROJ.a, projPal, false, 12), b: gridToCanvas(FREUD_PROJ.b, projPal, false, 12) };
  // radio portreti 28x28 po imenu ("Robert" -> robert); tko nema portret, crta se vektorski
  SPR.portraits = {};
  for (const [k, P] of Object.entries(PORTRAITS)) {
    const pal = hexPal(P.palette);
    SPR.portraits[k] = { idle: gridToCanvas(P.idle, pal, false, 28), talk: gridToCanvas(P.talk, pal, false, 28), blink: gridToCanvas(P.blink, pal, false, 28) };
  }
}
function dirFromAngle(a) {
  const d = ((a % TAU) + TAU) % TAU;
  if (d < Math.PI / 4 || d >= 7 * Math.PI / 4) return 'right';
  if (d < 3 * Math.PI / 4) return 'down';
  if (d < 5 * Math.PI / 4) return 'left';
  return 'up';
}
const WALK_FRAMES = ['stand', 'walkA', 'walkB'];
// Marinova šaka u sličici napada (px od gornjeg lijevog kuta 16x24), očitana iz MARIN_ATTACK; desno = zrcalo lijevog
const MARIN_HAND = {
  down: { windup: [9, 16], strike: [8, 16] },
  up: { windup: [4, 9], strike: [15, 10.5] },
  left: { windup: [5, 13], strike: [3, 13] },
};
const walkFrame = (t, moving) => (moving ? [1, 0, 2, 0][Math.floor(t / 0.12) % 4] : 0);
// (x, y) je središte tijela za koliziju; stopala su 4 px ispod njega.
// o.roll (0..1) crta Marinov roll umjesto hoda
function drawCharacter(c, set, x, y, face, o = {}) {
  shadow(c, x, y + 1, 7, 3);
  const dir = dirFromAngle(face);
  const img = o.roll != null
    ? SPR.roll[dir][Math.min(3, Math.floor(clamp(o.roll, 0, 0.999) * 4))]
    : (o.flash ? set.flash : set.normal)[dir][o.name || WALK_FRAMES[o.frame || 0]];
  c.save();
  c.imageSmoothingEnabled = false;
  if (o.alpha != null) c.globalAlpha = o.alpha;
  c.drawImage(img, Math.round(x - SPR_W / 2), Math.round(y + 4 - SPR_H + 1));
  c.restore();
}

function drawHeart(c, x, y, s, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y + s * 1.2);
  c.bezierCurveTo(x - s * 2, y - s * 0.2, x - s * 1, y - s * 1.6, x, y - s * 0.6);
  c.bezierCurveTo(x + s * 1, y - s * 1.6, x + s * 2, y - s * 0.2, x, y + s * 1.2);
  c.fill();
}

// Rekvizit iz Fableova seta, sidro je dolje u sredini (stopala/podnožje)
function drawProp(c, name, frame, x, y) {
  const img = SPR.props[name][frame];
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height));
  c.restore();
}
// kartonska kutija; dok se miče, izmjenjuju se sličice s očima u prorezu
function drawBox(c, x, y, walkT = 0, moving = false) {
  shadow(c, x, y + 2, 10, 4);
  drawProp(c, 'BOX', moving ? (Math.floor(walkT / 0.15) % 2 ? 'moveB' : 'moveA') : 'still', x, y + 8);
}

/* =====================================================================
   10) SCENE: naslov, međuekrani, završetak
   ===================================================================== */
let scene = null;
// Save.data.level: 1 faks, 2 Štenara, 3 knjižnica, 4 laboratorij, 5 Freud, 6 čestitka
const isLevel = s => s instanceof Level1 || s instanceof CombatLevel || s instanceof FreudLevel;
function setScene(s) {
  scene = s;
  // glazba izbornika; borbe s bossom same pale svoju, ostalo je tišina
  Music.set(s instanceof TitleScene ? 'menu' : null);
  document.body.classList.toggle('playing', isLevel(s));
  document.body.classList.remove('menu');
  document.getElementById('btnAtk').textContent = s instanceof Level1 ? 'KUCNI' : 'NAPAD';
  document.getElementById('btnAct').textContent = s instanceof Level1 ? 'KUTIJA' : 'KAVA';
  Pause.on = false;
  Input.pressed.clear();
  resetStick();
}
const level1Card = resume => new CardScene(Progress.d.ng ? `MISIJA 1 · NG+${Progress.d.ng}` : 'MISIJA 1', 'FAKULTET, 7:50', 'Pronađi 6 izgubljenih skripti prije ispita. Ne daj se uočiti.', () => setScene(new Level1(resume)));
const stenaraCard = () => new CardScene('MISIJA 2', 'ŠTENARA', 'Najbliža kava do knjižnice. Čukovi su već za svojim stolom.', () => setScene(new StenaraLevel()));
const libraryCard = () => new CardScene('MISIJA 3', 'KNJIŽNICA', 'Tišina, molim. Iza polica čeka Skinner sa svojom kutijom.', () => setScene(new LibraryLevel()));
const labCard = () => new CardScene('MISIJA 4', 'LABORATORIJ', 'Negdje iza kaveza zvoni zvonce. Psi već znaju što to znači.', () => setScene(new LabLevel()));
const freudCard = () => new CardScene('MISIJA 5', 'DVORANA ZA ISPIT', 'Usmeni iz psihoanalize. Ispituje: Freud osobno.', () => setScene(new FreudLevel()));

function drawMenuButton(c, b, selected) {
  const accent = b.danger ? '255,90,80' : '61,220,132';
  c.fillStyle = selected ? `rgba(${accent},0.22)` : 'rgba(255,255,255,0.06)';
  rrect(c, b.x, b.y, b.w, b.h, 6); c.fill();
  c.strokeStyle = selected ? `rgb(${accent})` : 'rgba(255,255,255,0.3)'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = selected ? (b.danger ? '#ffd9d6' : '#d9ffe9') : '#cfd6d2';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  fitFont(c, b.label, b.w - 16, 14, FONT_UI, '800', 2);
  c.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1); spaced(c, 0);
  c.textBaseline = 'alphabetic';
}
const hit = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

function hasLevel1Progress() {
  const l1 = Save.data.l1;
  return Save.data.level === 1 && !!l1 && Array.isArray(l1.got) && (l1.got.some(Boolean) || l1.cp >= 0);
}

class TitleScene {
  // Preglednik pušta zvuk tek nakon prvog dodira, pa prvi dodir samo "uključi" igru i glazbu, kao PRESS START.
  // Otključava ga sam dodir, ne uspjeh zvuka, da igra ne zapne u pregledniku bez Web Audija.
  constructor() { this.t = 0; this.sel = 0; this.confirmNew = false; this.started = !!(Sound.ctx && Sound.ctx.state === 'running'); }
  hasProgress() { return Save.data.level >= 2 || hasLevel1Progress(); }
  layout() {
    const bw = Math.min(250, view.w - 60), bh = 42, gap = 12;
    const list = [];
    if (hasLevel1Progress()) list.push({ label: 'NASTAVI: FAKS', act: 'continue1' });
    if (Save.data.level === 2) list.push({ label: 'NASTAVI: ŠTENARA', act: 'continueSten' });
    if (Save.data.level === 3) list.push({ label: 'NASTAVI: KNJIŽNICA', act: 'continueLib' });
    if (Save.data.level === 4) list.push({ label: 'NASTAVI: LABORATORIJ', act: 'continueLab' });
    if (Save.data.level === 5) list.push({ label: 'NASTAVI: ISPIT', act: 'continueFreud' });
    if (Save.data.level >= 6) list.push({ label: 'ČESTITKA', act: 'ending' });
    const label = !this.hasProgress() ? 'START' : this.confirmNew ? 'SIGURNO? BRIŠE NAPREDAK' : 'NOVA IGRA';
    list.push({ label, act: 'new', danger: this.confirmNew });
    // slaže se odozdo prema gore: podnožje, uputa, gumbi
    // iznad trake za geste (Android crta stranicu i ispod nje)
    const footerY = view.h - 16 - view.safeBottomCss / view.scale;
    const hintY = footerY - 22;
    const y0 = hintY - 22 - list.length * (bh + gap) + gap;
    list.forEach((b, i) => { b.x = view.w / 2 - bw / 2; b.y = y0 + i * (bh + gap); b.w = bw; b.h = bh; });
    return { list, footerY, hintY, top: y0 };
  }
  update(dt) {
    this.t += dt;
    if (!this.started) {
      if (Input.taps.length || Input.pressed.size) { this.started = true; Sound.play('select'); }
      return;
    }
    const btns = this.layout().list;
    this.sel = clamp(this.sel, 0, btns.length - 1);
    if (Input.pressed.has('up')) { this.sel = (this.sel + btns.length - 1) % btns.length; this.confirmNew = false; Sound.play('select'); }
    if (Input.pressed.has('down')) { this.sel = (this.sel + 1) % btns.length; this.confirmNew = false; Sound.play('select'); }
    let chosen = null;
    for (const tp of Input.taps) for (const b of btns) if (hit(b, tp)) chosen = b;
    if (!chosen && ['confirm', 'attack', 'roll', 'act'].some(a => Input.pressed.has(a))) chosen = btns[this.sel];
    if (!chosen && Input.taps.length) this.confirmNew = false;
    if (chosen && !Fade.dir) this.choose(chosen.act);
  }
  choose(act) {
    if (act === 'new' && this.hasProgress() && !this.confirmNew) {
      this.confirmNew = true; this.sel = this.layout().list.length - 1;
      Sound.play('select');
      return;
    }
    Sound.play('checkpoint');
    enterFullscreen();
    if (act === 'new') {
      Save.reset();
      shownRadio.clear();
      Fade.start(() => setScene(level1Card(false)));
    } else if (act === 'continue1') {
      Fade.start(() => setScene(level1Card(true)));
    } else if (act === 'continueSten') {
      Fade.start(() => setScene(stenaraCard()));
    } else if (act === 'continueLib') {
      Fade.start(() => setScene(libraryCard()));
    } else if (act === 'continueLab') {
      Fade.start(() => setScene(labCard()));
    } else if (act === 'continueFreud') {
      Fade.start(() => setScene(freudCard()));
    } else {
      Fade.start(() => setScene(new EndingScene()));
    }
  }
  draw(c) {
    const g = c.createRadialGradient(view.w / 2, view.h * 0.35, 10, view.w / 2, view.h * 0.35, Math.max(view.w, view.h) * 0.8);
    g.addColorStop(0, '#0f2a22'); g.addColorStop(1, '#020504');
    c.fillStyle = g; c.fillRect(0, 0, view.w, view.h);
    // radarska mreža
    c.strokeStyle = 'rgba(61,220,132,0.07)'; c.lineWidth = 1;
    for (let x = (this.t * 8) % 24; x < view.w; x += 24) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, view.h); c.stroke(); }
    for (let y = 0; y < view.h; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(view.w, y); c.stroke(); }
    const sy = (this.t * 60) % view.h;
    c.fillStyle = 'rgba(61,220,132,0.06)'; c.fillRect(0, sy, view.w, 30);

    const L = this.layout();
    // naslov: najviše dva retka, smanjuje se dok ne stane
    c.textAlign = 'center';
    let size = Math.min(48, view.w * 0.115, (L.top - view.safeTop) * 0.22);
    c.font = font(size, FONT_UI, '900');
    let lines = wrapText(c, CONFIG.nazivIgre, view.w - 30);
    while (size > 14 && (lines.length > 2 || lines.some(ln => c.measureText(ln).width > view.w - 30))) {
      size -= 2; c.font = font(size, FONT_UI, '900'); lines = wrapText(c, CONFIG.nazivIgre, view.w - 30);
    }
    const ty = view.safeTop + Math.max(size + 14, (L.top - view.safeTop) * 0.24);
    lines.forEach((ln, i) => {
      const y = ty + i * size * 1.05;
      const tg = c.createLinearGradient(0, y - size, 0, y);
      tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.55, '#b9c7c0'); tg.addColorStop(1, '#5f7068');
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(ln, view.w / 2 + 2, y + 3);
      c.fillStyle = tg; c.fillText(ln, view.w / 2, y);
    });
    // podnaslov u crvenom kao kod MGS-a, slogan ispod njega
    const kickY = ty + (lines.length - 1) * size * 1.05 + Math.max(22, size * 0.62);
    fitFont(c, CONFIG.podnaslovIgre, view.w - 30, Math.max(13, size * 0.4), FONT_UI, '900', 4);
    c.fillStyle = '#e8453c';
    c.fillText(CONFIG.podnaslovIgre, view.w / 2, kickY);
    spaced(c, 0);
    const subY = kickY + 22;
    fitFont(c, CONFIG.podnaslov, view.w - 30, 13, FONT_SERIF, 'italic'); spaced(c, 0);
    c.fillStyle = '#9fd8b8';
    c.fillText(CONFIG.podnaslov, view.w / 2, subY);

    // kartonska kutija s uskličnikom, ako ima mjesta između podnaslova i gumba
    const room = L.top - subY;
    if (room > 50) {
      const sc = Math.min(2.2, (room - 20) / 22);
      const bx = view.w / 2, by = subY + room / 2;
      // cijeli broj skale da pikseli ostanu oštri; kad iskoči "!", kutija pogleda kroz prorez
      const s = Math.max(1, Math.floor(sc));
      c.save(); c.translate(Math.round(bx), Math.round(by)); c.scale(s, s);
      drawBox(c, 0, 0, this.t, this.t % 4 > 3);
      c.restore();
      if (this.t % 4 > 3 && room > 90) {
        c.font = font(30, FONT_UI, '900'); c.fillStyle = '#ff3b30';
        c.fillText('!', bx, by - 14 * sc - Math.abs(Math.sin(this.t * 10)) * 4);
      }
    }

    if (this.started) L.list.forEach((b, i) => drawMenuButton(c, b, i === this.sel));
    else {
      const last = L.list[L.list.length - 1], cy = (L.top + last.y + last.h) / 2;
      c.globalAlpha = 0.55 + Math.sin(this.t * 4) * 0.35;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const msg = isTouch() ? 'DODIRNI EKRAN' : 'PRITISNI BILO ŠTO';
      fitFont(c, msg, view.w - 40, 16, FONT_UI, '900', 4);
      c.fillStyle = '#d9ffe9'; c.fillText(msg, view.w / 2, cy);
      spaced(c, 0); c.textBaseline = 'alphabetic'; c.globalAlpha = 1;
    }

    c.textAlign = 'center';
    const hint = isTouch()
      ? 'Joystick lijevo · Napad / Roll / Kutija desno'
      : 'WASD/strelice · J napad · Space roll · E kutija/kava · P pauza · M zvuk';
    fitFont(c, hint, view.w - 20, 11, FONT_UI, '600'); spaced(c, 0);
    c.fillStyle = 'rgba(220,240,230,0.55)';
    c.fillText(hint, view.w / 2, L.hintY);
    c.font = font(12, FONT_SERIF, 'italic'); c.fillStyle = '#e6c768';
    c.fillText(`Sretan ${CONFIG.godine}. rođendan, ${CONFIG.imeVokativ}!`, view.w / 2, L.footerY);
  }
}

class CardScene {
  constructor(kicker, title, sub, next) { this.kicker = kicker; this.title = title; this.sub = sub; this.next = next; this.t = 0; this.done = false; }
  update(dt) {
    this.t += dt;
    if (!this.done && (this.t > 3.6 || (this.t > 0.7 && Input.pressed.has('any')))) {
      this.done = true; Fade.start(this.next);
    }
  }
  draw(c) {
    c.fillStyle = '#000'; c.fillRect(0, 0, view.w, view.h);
    const cy = view.h * 0.45;
    c.textAlign = 'center';
    c.font = font(11, FONT_MONO, '700'); c.fillStyle = '#3ddc84'; spaced(c, 4);
    c.fillText(this.kicker, view.w / 2, cy - 34);
    fitFont(c, this.title, view.w - 24, Math.min(30, view.w * 0.08), FONT_UI, '900', 2);
    c.fillStyle = '#fff';
    const shown = this.title.slice(0, Math.floor(this.t * 22));
    c.fillText(shown, view.w / 2, cy);
    spaced(c, 0);
    c.font = font(13, FONT_SERIF, 'italic'); c.fillStyle = 'rgba(220,230,225,' + clamp(this.t - 0.8, 0, 1) + ')';
    wrapText(c, this.sub, Math.min(view.w - 40, 420)).forEach((ln, i) => c.fillText(ln, view.w / 2, cy + 30 + i * 18));
  }
}

class EndingScene {
  constructor() {
    this.t = 0; this.conf = [];
    for (let i = 0; i < 120; i++) this.spawn(true);
    Sound.play('fanfare');
  }
  // NEW GAME+ je ispod palca s joystickom: zalutali dodir ne smije preskočiti čestitku prije čitanja
  get buttonsReady() { return this.t > 5; }
  spawn(initial) {
    const cols = ['#ff4d6d', '#ffd23f', '#3ddc84', '#4aa3ff', '#c77dff', '#ff8c42', '#ffffff'];
    this.conf.push({
      x: rand(0, view.w), y: initial ? rand(-view.h, view.h) : rand(-30, -10),
      vx: rand(-20, 20), vy: rand(40, 110), rot: rand(0, TAU), vr: rand(-6, 6),
      w: rand(4, 8), h: rand(6, 12), c: pick(cols), sway: rand(0, TAU),
    });
  }
  // NEW GAME+ zadržava razine, oružja i novčiće; ISPOČETKA briše sve (uz potvrdu)
  buttons() {
    const gap = 10, w = Math.min(190, (view.w - 40 - gap) / 2), y = view.h - 64 - controlsInset();
    const x0 = view.w / 2 - w - gap / 2;
    return [
      { x: x0, y, w, h: 40, label: `NEW GAME+${Progress.d.ng + 1}`, act: 'ng' },
      { x: x0 + w + gap, y, w, h: 40, label: this.confirmReset ? 'SIGURNO? BRIŠE SVE' : 'ISPOČETKA', act: 'reset', danger: this.confirmReset },
    ];
  }
  choose(act) {
    if (act === 'reset' && !this.confirmReset) { this.confirmReset = true; this.sel = 1; Sound.play('select'); return; }
    Sound.play('checkpoint');
    shownRadio.clear();
    if (act === 'ng') {
      const prog = Progress.d;
      prog.ng += 1; prog.drop = null;
      Save.data = { v: 3, level: 1, caught: 0, deaths: 0, time: 0, muted: Save.data.muted, prog, savjeti: Save.data.savjeti };
      Save.write();
      Fade.start(() => setScene(level1Card(false)));
    } else {
      Save.reset();
      Fade.start(() => setScene(new TitleScene()));
    }
  }
  update(dt) {
    this.t += dt;
    while (this.conf.length < 150) this.spawn(false);
    for (const p of this.conf) {
      p.x += (p.vx + Math.sin(this.t * 2 + p.sway) * 25) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    this.conf = this.conf.filter(p => p.y < view.h + 20);
    if (this.buttonsReady && !Fade.dir) {
      const btns = this.buttons();
      if (Input.pressed.has('up') || Input.pressed.has('down')) { this.sel = this.sel ? 0 : 1; this.confirmReset = false; Sound.play('select'); }
      let chosen = null;
      for (const tp of Input.taps) for (const b of btns) if (hit(b, tp)) chosen = b;
      if (!chosen && Input.pressed.has('confirm')) chosen = btns[this.sel || 0];
      if (chosen) this.choose(chosen.act);
    }
  }
  draw(c) {
    const g = c.createLinearGradient(0, 0, 0, view.h);
    g.addColorStop(0, '#1d1036'); g.addColorStop(1, '#07040f');
    c.fillStyle = g; c.fillRect(0, 0, view.w, view.h);
    for (const p of this.conf) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
      c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, Math.abs(Math.cos(p.rot * 1.3)) * p.h + 1);
      c.restore();
    }
    const W = Math.min(view.w - 24, 520), x = (view.w - W) / 2;
    const top = view.safeTop + 30;
    const bottom = this.buttons()[0].y - 14;
    c.fillStyle = 'rgba(10,6,20,0.78)'; rrect(c, x, top, W, bottom - top, 12); c.fill();
    c.strokeStyle = 'rgba(230,199,104,0.6)'; c.lineWidth = 1.5; c.stroke();

    // Sve se mjeri pa se blok centrira; font teksta se smanjuje dok sve ne stane u karticu
    c.textAlign = 'center';
    const cardH = bottom - top, pad = 16;
    const s = Save.data;
    const rank = s.deaths === 0 && s.caught === 0 ? 'RANG: LEGENDARNI KARTON' : s.deaths <= 3 ? 'RANG: IZVRSTAN (5)' : 'RANG: PROLAZ, NAJVAŽNIJE';
    const wide = W > 420;
    const stats = wide
      ? [`PAO SI ROK: ${s.deaths}×  ·  UHVAĆEN: ${s.caught}×  ·  VRIJEME: ${fmtTime(s.time)}`, rank]
      : [`PAO SI ROK: ${s.deaths}×  ·  UHVAĆEN: ${s.caught}×`, `VRIJEME: ${fmtTime(s.time)}`, rank];
    const statLH = 16, statsH = 22 + stats.length * statLH;

    const one = `Sretan ${CONFIG.godine}. rođendan, ${CONFIG.imeVokativ}!`;
    let tSize = Math.min(28, cardH * 0.1);
    c.font = font(tSize, FONT_SERIF, '700');
    const titleLines = c.measureText(one).width <= W - 30 ? [one] : [`Sretan ${CONFIG.godine}. rođendan,`, `${CONFIG.imeVokativ}!`];
    for (const ln of titleLines) tSize = Math.min(tSize, fitFont(c, ln, W - 30, tSize, FONT_SERIF, '700'));
    spaced(c, 0);
    const titleH = titleLines.length * tSize * 1.15;

    const coupleH = 64;
    let bodySize = 13, lines, lh;
    for (; ; bodySize -= 0.5) {
      c.font = font(bodySize, FONT_UI, '500');
      lines = wrapText(c, CONFIG.zavrsnaCestitka, W - 36);
      lh = bodySize * 1.4;
      if (bodySize <= 9 || titleH + coupleH + 12 + lines.length * lh + statsH + pad * 2 <= cardH) break;
    }
    const contentH = titleH + coupleH + 12 + lines.length * lh + statsH;
    const y0 = top + Math.max(pad, (cardH - contentH) / 2);

    c.font = font(tSize, FONT_SERIF, '700');
    c.fillStyle = '#e6c768';
    const pulse = 1 + Math.sin(this.t * 3) * 0.015;
    titleLines.forEach((ln, i) => {
      c.save(); c.translate(view.w / 2, y0 + tSize * (0.85 + i * 1.15)); c.scale(pulse, pulse);
      c.fillText(ln, 0, 0); c.restore();
    });

    // Marin i Klara, jedno do drugoga, srce između
    // sprite seže 19 px iznad i 4 px ispod točke (x, y); cijeli broj skale drži piksele oštrima
    c.save(); c.translate(Math.round(view.w / 2), Math.round(y0 + titleH + 52)); c.scale(2, 2);
    drawCharacter(c, SPR.marin, -9, 0, 0);
    drawCharacter(c, SPR.klara, 9, 0, Math.PI);
    drawHeart(c, 0, -22 - Math.abs(Math.sin(this.t * 3)) * 2, 2.6, '#ff5c8a');
    c.restore();

    let y = y0 + titleH + coupleH + 12 + bodySize;
    c.font = font(bodySize, FONT_UI, '500'); c.fillStyle = '#efe9ff';
    lines.forEach((ln, i) => c.fillText(ln, view.w / 2, y + i * lh));

    y += (lines.length - 1) * lh + 14;
    c.strokeStyle = 'rgba(255,255,255,0.15)'; c.beginPath(); c.moveTo(x + 20, y); c.lineTo(x + W - 20, y); c.stroke();
    stats.forEach((ln, i) => {
      fitFont(c, ln, W - 30, 11, FONT_MONO, '700'); spaced(c, 0);
      c.fillStyle = i === stats.length - 1 ? '#e6c768' : '#9fd8b8';
      c.fillText(ln, view.w / 2, y + 20 + i * statLH);
    });

    if (this.buttonsReady) this.buttons().forEach((b, i) => drawMenuButton(c, b, i === (this.sel || 0)));
  }
}

/* =====================================================================
   11) LEVEL 1: stealth na faksu (top-down, mapa od pločica)
   ===================================================================== */
const T = 20; // veličina pločice
// Legenda: # zid · . pod · d klupa · L ormarić · B polica s knjigama · T laboratorijski stol
//          P početak · s skripta · c checkpoint · X vrata dvorane za ispit · w skriveno oružje (crvena kemijska)
const MAP1 = [
  '######################################################',
  '#s..........#......s......#....XXXX....#.s...........#',
  '#..dd...dd..#.............#............#.LLL.....LLL.#',
  '#..dd...dd..#.ddddd.ddddd.#.LL......LL.#.............#',
  '#...........#.............#............#LLLLLLLLLL...#',
  '#...........#.ddddd.ddddd.#............#..dd..dd..dd.#',
  '#..dd...dd..#.............#.LL......LL.#.............#',
  '#..dd...dd..#.ddddd.ddddd.#............#..dd..dd..dd.#',
  '#...........#.............#..c.........#.............#',
  '#####..########..#####..########..##########..########',
  '#LLL.....LLLL.............LLLL......LLL.LL.........LL#',
  '#....................................................#',
  '#...................c................................#',
  '#.......LLLL.............LLLL.......................c#',
  '#####..###########..##########..######################',
  '#...........#.............#............#............s#',
  '#.LLL...LLL.#.TT.TT.TT.TT.#.BBBB..BBBB.#BBBBB.BBBB.BB#',
  '#...........#.............#............#.............#',
  '#..dd...dd..#.............#.BBBB..BBBB.#BB.BBBBB.BBBB#',
  '#..dd...dd..#.TT.TT.TT.TT.#............#.............#',
  '#...........#.............#.BBBB..BBBB.#BBBB.BBBB.BBB#',
  '#.LLL...LLL.#...........w.#............#.............#',
  '#s..........#.............#..........s.#.............#',
  '#########..############..###..##################..####',
  '#....................................................#',
  '#....................................................#',
  '#.P..................................................#',
  '#....................................................#',
  '######################################################',
];
const SOLID1 = '#dLBT';

// Rute stražara u koordinatama pločica: [x, y, čekanje u s]
// look: smjerovi gledanja dok stoji (radijani); speed: množitelj brzine
const GUARDS1 = [
  { route: [[12, 25, 1.2], [36, 25, 1.2]] },                           // donji hodnik
  { route: [[2, 17], [10, 17], [10, 20], [2, 20]] },                   // kabinet
  { route: [[3, 11, 1.5], [36, 11, 1.5]], speed: 1.15 },               // glavni hodnik
  { route: [[6, 4, Infinity]], look: [Math.PI / 2, 0, -Math.PI / 2, Math.PI] }, // seminar, okreće se
  { route: [[13, 2], [25, 2], [25, 8], [13, 8]] },                     // predavaona
  { route: [[14, 18, 0.8], [24, 18, 0.8]] },                           // laboratorij
  { route: [[27, 17], [38, 17], [38, 21], [27, 21]] },                 // knjižnica
  { route: [[27, 2, 1], [38, 2, 1]] },                                 // ispred dvorane
  { route: [[38, 5, 1], [27, 5, 1]] },
  { route: [[40, 3, 1], [52, 3, 1]] },                                 // studentska služba, iza šaltera
  { route: [[45, 6, Infinity]], look: [0, Math.PI / 2, Math.PI, -Math.PI / 2] },
  { route: [[41, 11, 1], [51, 11, 1]], speed: 1.1 },                   // istočni hodnik
  { route: [[40, 17, 0.6], [52, 17, 0.6]] },                           // arhiv
  { route: [[52, 21, 0.8], [40, 21, 0.8]] },
];
const LABELS1 = [
  [6, 8.6, 'SEMINAR'], [19, 8.6, 'PREDAVAONA 1'], [32.5, 8.6, 'PREDVORJE'],
  [6, 22.6, 'KABINET'], [19, 22.6, 'LABORATORIJ'], [32.5, 15.6, 'KNJIŽNICA'],
  [20, 26.7, 'ULAZ'], [46.5, 8.6, 'STUDENTSKA SLUŽBA'], [46.5, 22.6, 'ARHIV'],
];
const GUARD_LOOK = [
  { color: '#6b4f3a', hair: '#9ca3af', skin: '#e8c4a4', bald: true },
  { color: '#4b5563', hair: '#3a2a1e', skin: '#d9a982', bald: false },
  { color: '#5b3a5e', hair: '#c9a14a', skin: '#f0cfb2', bald: false },
  { color: '#7a6a3a', hair: '#d1d5db', skin: '#e2b896', bald: true },
  { color: '#3a5a6b', hair: '#1f1f1f', skin: '#b98260', bald: false },
  { color: '#6b3a3a', hair: '#8a5a3a', skin: '#efcfb5', bald: false },
];

class Level1 {
  constructor(resume) {
    this.t = 0;
    this.parse();
    this.checkpoint = { x: this.start.x, y: this.start.y };
    this.radioPending = 'start';
    if (resume) this.restoreProgress();
    this.player = { x: this.checkpoint.x, y: this.checkpoint.y, r: 6, face: -Math.PI / 2, boxed: false, moving: false, rollT: 0, rollCd: 0, rollDir: 0, knockCd: 0, anim: 0 };
    this.noises = [];
    this.caughtT = 0; this.respawning = false; this.exiting = false; this.flash = 0; this.saveT = 0;
    this.arrow = null; this.arrowT = 0;
    this.resetGuards();
  }
  // Napredak unutar levela (skripte + checkpoint) preživljava reload stranice
  saveProgress() {
    Save.data.l1 = {
      got: this.scripts.map(s => s.got),
      on: this.cps.map(c => c.on),
      cp: this.cps.findIndex(c => c.x === this.checkpoint.x && c.y === this.checkpoint.y),
    };
    Save.write();
  }
  restoreProgress() {
    const l1 = Save.data.l1;
    if (!l1 || !Array.isArray(l1.got) || l1.got.length !== this.scripts.length) return;
    this.scripts.forEach((s, i) => (s.got = !!l1.got[i]));
    if (Array.isArray(l1.on)) this.cps.forEach((c, i) => (c.on = !!l1.on[i]));
    const cp = this.cps[l1.cp];
    if (cp) this.checkpoint = { x: cp.x, y: cp.y };
    // radio pozivi koji su već odslušani ne ponavljaju se
    this.radioPending = null;
    shownRadio.clear();
    CONFIG.radioPozivi.forEach((c, i) => {
      if (c.kada === 'start' || (/^skripta\d$/.test(c.kada) && +c.kada.slice(7) <= this.gotCount)) shownRadio.add(i);
    });
  }

  // --- mapa ---
  parse() {
    this.grid = MAP1.map(r => r.split(''));
    this.h = this.grid.length; this.w = this.grid[0].length;
    this.scripts = []; this.cps = []; this.exit = [];
    for (let y = 0; y < this.h; y++) {
      if (this.grid[y].length !== this.w) console.warn('MAP1: red ' + y + ' ima krivu duljinu');
      for (let x = 0; x < this.w; x++) {
        const ch = this.grid[y][x], cx = (x + 0.5) * T, cy = (y + 0.5) * T;
        if (ch === 'P') { this.start = { x: cx, y: cy }; this.grid[y][x] = '.'; }
        else if (ch === 's') { this.scripts.push({ x: cx, y: cy, got: false }); this.grid[y][x] = '.'; }
        else if (ch === 'c') { this.cps.push({ x: cx, y: cy, on: false }); this.grid[y][x] = '.'; }
        else if (ch === 'w') { this.weaponPickup = { x: cx, y: cy, key: 'olovka' }; this.grid[y][x] = '.'; }
        else if (ch === 'X') this.exit.push({ x, y });
      }
    }
    const ex = this.exit;
    this.exitCenter = { x: (ex.reduce((s, e) => s + e.x, 0) / ex.length + 0.5) * T, y: (ex[0].y + 0.5) * T };
  }
  get gotCount() { return this.scripts.filter(s => s.got).length; }
  get allScripts() { return this.gotCount === this.scripts.length; }
  tile(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.grid[y][x]; }
  solidTile(x, y, forPlayer) {
    const c = this.tile(x, y);
    if (SOLID1.includes(c)) return true;
    if (c === 'X') return !(forPlayer && this.allScripts);
    return false;
  }
  solidAt(px, py) { return this.solidTile(Math.floor(px / T), Math.floor(py / T), false); }
  boxHits(x, y, r) {
    const x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T);
    const y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.solidTile(tx, ty, true)) return true;
    return false;
  }
  movePlayer(dx, dy) {
    const p = this.player, r = p.r;
    if (dx) {
      p.x += dx;
      if (this.boxHits(p.x, p.y, r)) p.x = dx > 0 ? Math.floor((p.x + r) / T) * T - r - 0.001 : (Math.floor((p.x - r) / T) + 1) * T + r + 0.001;
    }
    if (dy) {
      p.y += dy;
      if (this.boxHits(p.x, p.y, r)) p.y = dy > 0 ? Math.floor((p.y + r) / T) * T - r - 0.001 : (Math.floor((p.y - r) / T) + 1) * T + r + 0.001;
    }
  }
  los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 5);
    for (let i = 1; i < n; i++) if (this.solidAt(lerp(x0, x1, i / n), lerp(y0, y1, i / n))) return false;
    return true;
  }
  castRay(x, y, a, max) {
    const c = Math.cos(a), s = Math.sin(a);
    for (let d = 0; d < max; d += 3) if (this.solidAt(x + c * d, y + s * d)) return d;
    return max;
  }
  // BFS po pločicama; vraća listu točaka (centri pločica)
  findPath(fx, fy, tx, ty) {
    const W = this.w, H = this.h;
    const sx = Math.floor(fx / T), sy = Math.floor(fy / T), gx = Math.floor(tx / T), gy = Math.floor(ty / T);
    if (this.solidTile(gx, gy, false)) return null;
    const start = sy * W + sx, goal = gy * W + gx;
    if (start === goal) return [];
    const prev = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
    let qh = 0, qt = 0;
    prev[start] = start; q[qt++] = start;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (qh < qt) {
      const cur = q[qh++];
      if (cur === goal) break;
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (prev[ni] !== -1 || this.solidTile(nx, ny, false)) continue;
        prev[ni] = cur; q[qt++] = ni;
      }
    }
    if (prev[goal] === -1) return null;
    const path = [];
    for (let c = goal; c !== start; c = prev[c]) path.push({ x: (c % W + 0.5) * T, y: (((c / W) | 0) + 0.5) * T });
    return path.reverse();
  }

  // --- stražari ---
  resetGuards() {
    const names = CONFIG.imenaStrazara.length ? CONFIG.imenaStrazara : ['Asistent'];
    this.guards = GUARDS1.map((def, i) => {
      const [tx, ty, wait] = def.route[0];
      const next = def.route[1] || def.route[0];
      const lookIdx = i % GUARD_LOOK.length;
      return {
        name: names[i % names.length], lookIdx, moving: false, anim: 0,
        x: (tx + 0.5) * T, y: (ty + 0.5) * T, route: def.route, look: def.look, speedMul: (def.speed || 1) * ngScale(TUNING.ngStraze),
        wi: 0, path: null, waiting: true, waitT: wait != null ? wait : 0.4, lookT: 0,
        face: def.look ? def.look[0] : Math.atan2(next[1] - ty, next[0] - tx) || 0,
        baseFace: 0, state: 'patrol', meter: 0, alertT: 0, lostT: 0, repathT: 0,
        lastSeen: null, target: null, searchT: 0, arrived: false,
      };
    });
    this.guards.forEach(g => (g.baseFace = g.face));
  }
  followPath(g, speed, dt) {
    if (!g.path || !g.path.length) return true;
    const n = g.path[0], dx = n.x - g.x, dy = n.y - g.y, d = Math.hypot(dx, dy), step = speed * dt;
    if (d <= step) { g.x = n.x; g.y = n.y; g.path.shift(); }
    else { g.x += dx / d * step; g.y += dy / d * step; }
    if (d > 0.5) g.face = turnToward(g.face, Math.atan2(dy, dx), 7 * dt);
    this.shoveBox(g);
    return g.path.length === 0;
  }
  // Stražar ne prolazi kroz kutiju nego je gurne s puta (i ne posumnja)
  shoveBox(g) {
    const p = this.player;
    if (!p.boxed || g.state === 'chase') return;
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy), min = 15;
    if (d >= min || d < 0.01) return;
    this.movePlayer(dx / d * (min - d), dy / d * (min - d));
  }
  moveGuardDirect(g, a, dist) {
    const nx = g.x + Math.cos(a) * dist, ny = g.y + Math.sin(a) * dist;
    if (!this.solidAt(nx, g.y)) g.x = nx;
    if (!this.solidAt(g.x, ny)) g.y = ny;
  }
  // Koliko jako stražar vidi igrača (0 = ne vidi)
  sight(g, alerted) {
    const p = this.player, dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
    if (!alerted && p.boxed && !p.moving) return 0;
    const range = TUNING.vidDomet * (alerted ? 1.3 : 1);
    const half = TUNING.vidKut * Math.PI / 180 * (alerted ? 1.4 : 1);
    if (d < 18 && !p.boxed) return 3;
    if (d > range) return 0;
    if (Math.abs(angDiff(g.face, Math.atan2(dy, dx))) > half) return 0;
    if (!this.los(g.x, g.y, p.x, p.y)) return 0;
    let s = 1.6 - d / range;
    if (p.boxed) s *= 0.45;
    return s;
  }
  alertGuard(g) {
    const p = this.player;
    g.state = 'alert'; g.alertT = 0.6; g.meter = 0; g.lostT = 0;
    g.lastSeen = { x: p.x, y: p.y };
    Sound.play('alarm'); this.flash = 0.25;
    // obližnji kolege dolaze provjeriti
    for (const o of this.guards) {
      if (o === g || o.state === 'chase' || o.state === 'alert') continue;
      if (Math.hypot(o.x - g.x, o.y - g.y) < 170) this.sendToSearch(o, p.x, p.y);
    }
  }
  sendToSearch(g, x, y) {
    const path = this.findPath(g.x, g.y, x, y);
    if (!path) return;
    g.state = 'search'; g.target = { x, y }; g.path = path; g.searchT = 0; g.arrived = false; g.waiting = false;
  }
  updateGuard(g, dt) {
    const p = this.player;
    if (g.state === 'alert') {
      g.face = turnToward(g.face, Math.atan2(p.y - g.y, p.x - g.x), 10 * dt);
      g.alertT -= dt;
      if (g.alertT <= 0) { g.state = 'chase'; g.repathT = 0; }
      return;
    }
    if (g.state === 'chase') {
      const sees = this.sight(g, true) > 0;
      if (sees) { g.lastSeen = { x: p.x, y: p.y }; g.lostT = 0; } else g.lostT += dt;
      if (g.lostT > TUNING.odustajanje) {
        this.sendToSearch(g, g.lastSeen.x, g.lastSeen.y);
        if (g.state === 'chase') { g.state = 'patrol'; g.path = null; g.waiting = false; }
        return;
      }
      const spd = TUNING.strazarJurnjava * g.speedMul;
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      if (sees && d < 45) {
        const a = Math.atan2(p.y - g.y, p.x - g.x);
        this.moveGuardDirect(g, a, spd * dt);
        g.face = turnToward(g.face, a, 10 * dt);
      } else {
        g.repathT -= dt;
        if (g.repathT <= 0) {
          g.repathT = 0.3;
          const tgt = sees ? p : g.lastSeen;
          g.path = this.findPath(g.x, g.y, tgt.x, tgt.y) || g.path || [];
        }
        this.followPath(g, spd, dt);
      }
      if (d < p.r + 9) this.caught(g);
      return;
    }
    // patrola ili pretraga: puni se mjerač uočavanja
    const s = this.sight(g, false);
    if (s > 0) { g.meter += s / TUNING.vrijemeUocavanja * ngScale(TUNING.ngStraze) * dt; g.lastSeen = { x: p.x, y: p.y }; }
    else g.meter = Math.max(0, g.meter - dt * 0.5);
    if (g.meter >= 1) { this.alertGuard(g); return; }
    if (g.meter > 0.15) {
      if (s > 0) { g.face = turnToward(g.face, Math.atan2(p.y - g.y, p.x - g.x), 4 * dt); return; }
      if (g.meter > 0.35 && g.state === 'patrol') { this.sendToSearch(g, g.lastSeen.x, g.lastSeen.y); return; }
    }
    if (g.state === 'search') {
      if (!g.arrived) {
        if (this.followPath(g, TUNING.strazarBrzina * 1.2 * g.speedMul, dt)) { g.arrived = true; g.baseFace = g.face; g.searchT = 0; }
      } else {
        g.searchT += dt;
        g.face = turnToward(g.face, g.baseFace + Math.sin(g.searchT * 2.6) * 1.4, 5 * dt);
        if (g.searchT > 2.6) { g.state = 'patrol'; g.path = null; g.waiting = false; }
      }
      return;
    }
    // patrola
    if (g.waiting) {
      g.waitT -= dt; g.lookT += dt;
      if (g.look) g.face = turnToward(g.face, g.look[Math.floor(g.lookT / 2.2) % g.look.length], 3 * dt);
      else g.face = turnToward(g.face, g.baseFace + Math.sin(g.lookT * 2.4) * 0.75, 4 * dt);
      if (g.waitT <= 0) { g.waiting = false; g.wi = (g.wi + 1) % g.route.length; g.path = null; }
      return;
    }
    if (!g.path) {
      const [tx, ty] = g.route[g.wi];
      g.path = this.findPath(g.x, g.y, (tx + 0.5) * T, (ty + 0.5) * T) || [];
    }
    if (this.followPath(g, TUNING.strazarBrzina * g.speedMul, dt)) {
      const wp = g.route[g.wi];
      g.waiting = true; g.waitT = wp[2] != null ? wp[2] : 0.35; g.lookT = 0; g.baseFace = g.face;
    }
  }

  caught(g) {
    if (this.caughtT > 0) return;
    this.caughtT = 1.5; this.caughtBy = g; this.caughtLine = pick(CONFIG.frazeStrazara);
    Save.data.caught++; Save.write();
    Sound.play('caught');
  }
  respawn() {
    const p = this.player;
    p.x = this.checkpoint.x; p.y = this.checkpoint.y; p.boxed = false; p.rollT = 0;
    this.resetGuards(); this.noises = [];
    this.caughtT = 0; this.respawning = false;
    radio('uhvacen');
  }

  update(dt) {
    this.t += dt;
    if (this.radioPending && this.t > 0.6) { radio(this.radioPending); this.radioPending = null; return; }
    if (this.caughtT > 0) {
      this.caughtT -= dt;
      if (this.caughtT < 0.6 && !this.respawning) { this.respawning = true; Fade.start(() => this.respawn()); }
      return;
    }
    if (this.exiting) return;
    Save.data.time += dt;
    this.saveT += dt;
    if (this.saveT > 5) { this.saveT = 0; Save.write(); }
    this.flash = Math.max(0, this.flash - dt);

    // --- igrač ---
    const p = this.player, mv = moveVector();
    p.rollCd -= dt; p.knockCd -= dt;
    if (Input.pressed.has('act') && p.rollT <= 0) {
      p.boxed = !p.boxed; Sound.play('box');
    }
    if (Input.pressed.has('roll') && !p.boxed && p.rollCd <= 0) {
      p.rollT = 0.28; p.rollCd = 0.7; p.rollDir = mv.m > 0.2 ? Math.atan2(mv.y, mv.x) : p.face; Sound.play('roll');
    }
    if (Input.pressed.has('attack') && p.knockCd <= 0) {
      p.knockCd = 1.2; Sound.play('knock');
      this.noises.push({ x: p.x, y: p.y, t: 0 });
      for (const g of this.guards) {
        if (g.state === 'chase' || g.state === 'alert') continue;
        if (Math.hypot(g.x - p.x, g.y - p.y) < TUNING.dometKucanja) this.sendToSearch(g, p.x, p.y);
      }
    }
    let vx, vy;
    if (p.rollT > 0) {
      p.rollT -= dt;
      const sp = TUNING.igracBrzina * 2.3;
      vx = Math.cos(p.rollDir) * sp; vy = Math.sin(p.rollDir) * sp;
      p.face = p.rollDir;
    } else {
      const sp = TUNING.igracBrzina * (p.boxed ? TUNING.kutijaBrzina : 1);
      vx = mv.x * sp; vy = mv.y * sp;
      if (mv.m > 0.1) p.face = Math.atan2(mv.y, mv.x);
    }
    const ox = p.x, oy = p.y;
    this.movePlayer(vx * dt, vy * dt);
    // "kreće se" = stvarno se pomaknuo; guranje kutije u zid ne odaje igrača
    p.moving = Math.hypot(p.x - ox, p.y - oy) > dt * 5;
    if (p.moving) p.anim += dt;

    // skripte
    for (const s of this.scripts) {
      if (!s.got && Math.hypot(s.x - p.x, s.y - p.y) < 13) {
        s.got = true; Sound.play('pickup');
        const n = this.gotCount;
        Toast.push(`Skripta ${n}/${this.scripts.length}`, '#ffe9a8');
        if (this.allScripts) Toast.push('Vrata su otvorena! Put do dvorane vodi kroz knjižnicu.', '#e6c768', 3);
        Progress.add(TUNING.novciciPoSkripti);
        Toast.push(`+${novcici(TUNING.novciciPoSkripti)}`, COIN_COLOR);
        this.saveProgress();
        radio('skripta' + n);
      }
    }
    // skriveno oružje
    const wp = this.weaponPickup;
    if (wp && !Progress.d.owned.includes(wp.key) && Math.hypot(wp.x - p.x, wp.y - p.y) < 13) {
      Progress.own(wp.key);
      Sound.play('pickup');
      Toast.push(`Pronađeno: ${WEAPON_DEF[wp.key].ime} (${WEAPON_DEF[wp.key].klasa})`, '#ffb4ae', 3);
      Toast.push('Opremi je kod aparata za kavu', '#ffd9a0', 3);
    }
    // checkpointi
    for (const cp of this.cps) {
      if (!cp.on && Math.hypot(cp.x - p.x, cp.y - p.y) < 14) {
        cp.on = true; this.checkpoint = { x: cp.x, y: cp.y };
        Sound.play('checkpoint'); Toast.push('Checkpoint', '#9ff5c6'); this.saveProgress();
      }
    }
    // izlaz
    if (this.allScripts && this.tile(Math.floor(p.x / T), Math.floor(p.y / T)) === 'X') {
      this.exiting = true;
      Save.data.level = 2; delete Save.data.l1; Save.write();
      Fade.start(() => setScene(stenaraCard()), 1.5);
      return;
    }

    this.arrowT -= dt;
    if (this.arrowT <= 0) { this.arrowT = 0.4; this.updateArrow(); }
    for (const g of this.guards) {
      const ox = g.x, oy = g.y;
      this.updateGuard(g, dt);
      g.moving = g.x !== ox || g.y !== oy;
      if (g.moving) g.anim += dt;
    }
    for (const n of this.noises) n.t += dt;
    this.noises = this.noises.filter(n => n.t < 0.6);
  }

  // Strelica prema cilju prati stvarni put kroz hodnike, ne ravnu crtu kroz zidove
  updateArrow() {
    const p = this.player;
    let target = null, best = Infinity;
    for (const s of this.scripts) if (!s.got) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < best) { best = d; target = s; } }
    if (!target) target = { x: this.exitCenter.x, y: this.exitCenter.y + T };
    const path = this.findPath(p.x, p.y, target.x, target.y);
    if (!path || Math.hypot(target.x - p.x, target.y - p.y) < 70) { this.arrow = null; return; }
    const n = path[Math.min(3, path.length - 1)];
    this.arrow = Math.atan2(n.y - p.y, n.x - p.x);
  }

  // --- crtanje ---
  // vrsta poda po prostoriji; A/B se izmjenjuju šahovski da se uzorak ne ponavlja
  floorTile(x, y) {
    const ab = (x + y) & 1 ? 'B' : 'A';
    if ((y >= 10 && y <= 13) || y >= 24) return 'corridor' + ab;
    if (x >= 40) return (y <= 8 ? 'lab' : 'parquet') + ab;
    if (y >= 15 && y <= 22 && x >= 27) return 'carpet' + ab;
    if (y >= 15 && y <= 22 && x >= 13 && x <= 25) return 'lab' + ab;
    return 'parquet' + ab;
  }
  drawTile(c, x, y, ch) {
    const px = x * T, py = y * T, tiles = SPR.fac;
    if (ch === '#') {
      const below = this.tile(x, y + 1);
      c.drawImage(below !== '#' && below !== 'X' ? tiles.wallFace : tiles.wallTop, px, py);
      return;
    }
    if (ch === 'X') {
      // vrata dvorane su četiri pločice: lijevo, sredina-lijevo, sredina-desno, desno
      const i = this.exit.findIndex(e => e.x === x && e.y === y);
      const part = ['left', 'midLeft', 'midRight', 'right'][clamp(i, 0, 3)];
      c.drawImage((this.allScripts ? tiles.examDoorOpen : tiles.examDoorClosed)[part], px, py);
      return;
    }
    c.drawImage(tiles[this.floorTile(x, y)], px, py);
    const prop = { d: 'desk', L: 'locker', B: 'shelf', T: 'labTable' }[ch];
    if (prop) c.drawImage(tiles[prop], px, py);
  }
  drawCone(c, g) {
    const alerted = g.state === 'chase' || g.state === 'alert';
    const range = TUNING.vidDomet * (alerted ? 1.3 : 1);
    const half = TUNING.vidKut * Math.PI / 180 * (alerted ? 1.4 : 1);
    const n = 18;
    c.beginPath(); c.moveTo(g.x, g.y);
    for (let i = 0; i <= n; i++) {
      const a = g.face - half + (2 * half * i) / n;
      const len = this.castRay(g.x, g.y, a, range);
      c.lineTo(g.x + Math.cos(a) * len, g.y + Math.sin(a) * len);
    }
    c.closePath();
    c.fillStyle = alerted ? 'rgba(255,60,50,0.22)' : g.meter > 0.05 ? `rgba(255,160,60,${0.16 + g.meter * 0.15})` : 'rgba(255,235,140,0.14)';
    c.fill();
  }
  draw(c) {
    const p = this.player;
    const availH = view.h - controlsInset();
    // kamera radi u jedinicama svijeta: vidljivi dio je ekran podijeljen uvećanjem
    const Z = worldZoom(), vw = view.w / Z, vh = availH / Z;
    const mw = this.w * T, mh = this.h * T;
    let cx = cameraX(p.x, mw, Z), cy = p.y - vh / 2;
    // gornji rub smije sići ispod HUD-a (s oznakom "U KUTIJI"), inače on prekrije Marina u gornjim sobama
    cy = mh <= vh ? (mh - vh) / 2 : clamp(cy, -(view.safeTop + 70) / Z, mh - vh + 10);
    // kamera na cijelim pikselima i bez zaglađivanja, inače pixel art bježi i pojavljuju se šavovi
    cx = Math.round(cx); cy = Math.round(cy);

    c.fillStyle = '#07080c'; c.fillRect(0, 0, view.w, view.h);
    c.save(); c.scale(Z, Z); c.translate(-cx, -cy);
    c.imageSmoothingEnabled = false;

    const x0 = Math.max(0, Math.floor(cx / T)), x1 = Math.min(this.w - 1, Math.floor((cx + vw) / T));
    const y0 = Math.max(0, Math.floor(cy / T)), y1 = Math.min(this.h - 1, Math.floor((cy + view.h / Z) / T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.drawTile(c, x, y, this.grid[y][x]);

    c.font = font(8, FONT_MONO, '700'); c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,0.13)';
    for (const [lx, ly, txt] of LABELS1) c.fillText(txt, lx * T, ly * T);

    // skriveno oružje
    const wp = this.weaponPickup;
    // sjaj ispod predmeta je efekt (ostaje vektorski), sami predmeti su Fableove sličice
    if (wp && !Progress.d.owned.includes(wp.key)) {
      c.fillStyle = `rgba(255,90,80,${0.18 + Math.sin(this.t * 4) * 0.08})`; circle(c, wp.x, wp.y, 10);
      c.drawImage(SPR.weapons[wp.key].icon, Math.round(wp.x - 8), Math.round(wp.y - 8 + Math.sin(this.t * 3) * 1.5));
    }
    // checkpointi
    for (const cp of this.cps) {
      if (cp.on) { c.fillStyle = `rgba(61,220,132,${0.18 + Math.sin(this.t * 3) * 0.06})`; circle(c, cp.x, cp.y, 11); }
      drawProp(c, 'CHECKPOINT', cp.on ? 'on' : 'off', cp.x, cp.y + 7);
    }
    // skripte
    for (const s of this.scripts) {
      if (s.got) continue;
      const bob = Math.round(Math.sin(this.t * 3 + s.x) * 2);
      c.fillStyle = 'rgba(255,233,168,0.18)'; circle(c, s.x, s.y, 11 + Math.sin(this.t * 4) * 1.5);
      drawProp(c, 'SCRIPT_PICKUP', Math.floor(this.t * 2 + s.x) % 2 ? 'b' : 'a', s.x, s.y + 7 + bob);
    }
    // zvuk kucanja
    for (const n of this.noises) {
      c.strokeStyle = `rgba(255,255,255,${0.5 * (1 - n.t / 0.6)})`; c.lineWidth = 1.5;
      c.beginPath(); c.arc(n.x, n.y, (n.t / 0.6) * TUNING.dometKucanja, 0, TAU); c.stroke();
    }
    // vidni konusi
    for (const g of this.guards) {
      if (g.x < cx - 150 || g.x > cx + view.w + 150 || g.y < cy - 150 || g.y > cy + view.h + 150) continue;
      this.drawCone(c, g);
    }
    // likovi po dubini: tko je niže na ekranu, crta se ispred
    const actors = this.guards.map(g => ({ y: g.y, draw: () => drawCharacter(c, SPR.prof[g.lookIdx], g.x, g.y, g.face, { frame: walkFrame(g.anim, g.moving) }) }));
    actors.push({
      y: p.y,
      draw: () => {
        if (p.boxed) drawBox(c, p.x, p.y, p.anim, p.moving);
        else drawCharacter(c, SPR.marin, p.x, p.y, p.face, { frame: walkFrame(p.anim, p.moving), roll: p.rollT > 0 ? 1 - p.rollT / 0.28 : null });
      },
    });
    actors.sort((a, b) => a.y - b.y).forEach(a => a.draw());

    // strelica prema cilju
    if (this.arrow !== null) {
      const a = this.arrow;
      c.save(); c.translate(p.x + Math.cos(a) * 20, p.y + Math.sin(a) * 20); c.rotate(a);
      c.fillStyle = 'rgba(230,199,104,0.75)';
      c.beginPath(); c.moveTo(5, 0); c.lineTo(-3, -4); c.lineTo(-3, 4); c.closePath(); c.fill();
      c.restore();
    }

    // oznake iznad stražara
    for (const g of this.guards) {
      const d = Math.hypot(g.x - p.x, g.y - p.y);
      const alerted = g.state === 'alert' || g.state === 'chase';
      if (d < 120 || alerted) {
        c.font = font(7, FONT_UI, '700'); c.fillStyle = 'rgba(255,255,255,0.7)'; c.textAlign = 'center';
        c.fillText(g.name, g.x, g.y + 18);
      }
      let mark = null, col = '';
      if (alerted) { mark = '!'; col = '#ff3b30'; }
      else if (g.state === 'search' || g.meter > 0.15) { mark = '?'; col = '#ffd23f'; }
      if (mark) {
        const bounce = g.state === 'alert' ? Math.abs(Math.sin(this.t * 18)) * 4 : 0;
        if (!alerted && g.meter > 0.15) {
          // prsten oko upitnika = koliko je blizu uzbune
          c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 3;
          c.beginPath(); c.arc(g.x, g.y - 30, 9, 0, TAU); c.stroke();
          c.strokeStyle = g.meter > 0.66 ? '#ff6b3d' : '#ffd23f'; c.lineWidth = 2;
          c.beginPath(); c.arc(g.x, g.y - 30, 9, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, g.meter)); c.stroke();
        }
        c.font = font(16, FONT_UI, '900'); c.textAlign = 'center';
        c.lineWidth = 3; c.strokeStyle = '#000'; c.strokeText(mark, g.x, g.y - 24 - bounce);
        c.fillStyle = col; c.fillText(mark, g.x, g.y - 24 - bounce);
      }
    }
    c.restore();

    // vinjeta i uzbuna
    const sx = (p.x - cx) * Z, sy = (p.y - cy) * Z;
    const vg = c.createRadialGradient(sx, sy, 60, sx, sy, Math.max(view.w, view.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = vg; c.fillRect(0, 0, view.w, view.h);
    const chasing = this.guards.some(g => g.state === 'chase' || g.state === 'alert');
    if (chasing || this.flash > 0) {
      c.fillStyle = `rgba(255,0,0,${this.flash > 0 ? 0.25 : 0.06 + Math.sin(this.t * 8) * 0.04})`;
      c.fillRect(0, 0, view.w, view.h);
    }
    this.drawHUD(c, chasing);

    if (this.caughtT > 0) {
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, view.h * 0.36, view.w, 80);
      c.textAlign = 'center';
      c.font = font(Math.min(34, view.w * 0.09), FONT_UI, '900'); c.fillStyle = '#ff3b30';
      c.fillText('UHVAĆEN!', view.w / 2, view.h * 0.36 + 38);
      const line = `${this.caughtBy.name}: ${this.caughtLine}`;
      fitFont(c, line, view.w - 20, 12, FONT_UI, '600'); spaced(c, 0);
      c.fillStyle = '#fff';
      c.fillText(line, view.w / 2, view.h * 0.36 + 62);
    }
  }
  drawHUD(c, chasing) {
    const x = 10 + view.safeLeft, y = view.safeTop + 10, p = this.player;
    c.fillStyle = 'rgba(0,0,0,0.55)'; rrect(c, x, y, 150, 42, 6); c.fill();
    for (let i = 0; i < this.scripts.length; i++) {
      const sx = x + 10 + i * 13, got = this.scripts[i].got;
      c.fillStyle = got ? '#f4efe0' : 'rgba(255,255,255,0.12)'; c.fillRect(sx, y + 8, 9, 12);
      if (!got) { c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 1; c.strokeRect(sx + 0.5, y + 8.5, 8, 11); }
    }
    c.textAlign = 'left'; c.font = font(11, FONT_UI, '800'); c.fillStyle = '#ffe9a8';
    c.fillText(`SKRIPTE ${this.gotCount}/${this.scripts.length}`, x + 12 + this.scripts.length * 13, y + 18);
    c.font = font(10, FONT_MONO, '600'); c.fillStyle = 'rgba(255,255,255,0.65)';
    c.fillText(`Uhvaćen: ${Save.data.caught}  ⏱ ${fmtTime(Save.data.time)}`, x + 10, y + 34);
    if (p.boxed) {
      c.fillStyle = 'rgba(167,123,79,0.85)'; rrect(c, x, y + 48, 82, 18, 5); c.fill();
      c.fillStyle = '#fff'; c.font = font(10, FONT_UI, '800'); c.fillText('U KUTIJI', x + 10, y + 61);
    }
    if (chasing) {
      c.textAlign = 'center'; c.font = font(15, FONT_UI, '900');
      c.fillStyle = Math.floor(this.t * 4) % 2 ? '#ff3b30' : '#ffb4ae';
      c.fillText('UZBUNA!', view.w / 2, view.safeTop + 26);
    }
    drawControlsHint(c, CONTROLS_FAKS, this.t);
  }
}

/* =====================================================================
   12) LEVEL 2: Freud, Gospodar Nesvjesnog (soulslike boss)
   ===================================================================== */
/* =====================================================================
   11b) BORBA IGRAČA: oružja, napredak (novčići), junak i izbornik odmora
   ===================================================================== */
// Klase kao u Elden Ringu: teža oružja su sporija i troše više stamine, ali udaraju jače i imaju
// "oklop" (udarac ih ne prekida usred zamaha). Vremena u sekundama, domet u px do ruba mete,
// luk = pola širine zamaha u radijanima, korak = pomak naprijed tijekom udarca (px/s).
const WEAPON_DEF = {
  olovka: { ime: 'Crvena kemijska', klasa: 'laka', steta: 9, zamah: 0.06, aktivno: 0.08, oporavak: 0.14, stamina: 10, domet: 24, luk: 1.0, korak: 50, oklop: false, boja: '#d9382f', duljina: 10, debljina: 2 },
  skripta: { ime: 'Smotana skripta', klasa: 'srednja', steta: 13, zamah: 0.1, aktivno: 0.1, oporavak: 0.22, stamina: 16, domet: 28, luk: 1.25, korak: 45, oklop: false, boja: '#f2ecd9', duljina: 13, debljina: 3 },
  dsm5: { ime: 'DSM-5', klasa: 'teška', steta: 24, zamah: 0.34, aktivno: 0.12, oporavak: 0.4, stamina: 30, domet: 32, luk: 1.45, korak: 30, oklop: true, boja: '#6b4a8a', duljina: 15, debljina: 7 },
  kutija: { ime: 'Skinnerova kutija', klasa: 'ogromna', steta: 36, zamah: 0.55, aktivno: 0.14, oporavak: 0.55, stamina: 42, domet: 38, luk: 1.7, korak: 20, oklop: true, boja: '#a77b4f', duljina: 18, debljina: 11 },
};
// Nabija se samo oružje čiji zamah traje bar CHARGE_START: kod kraćeg zamaha običan dodir
// (100-200 ms na mobitelu) ne bi se razlikovao od držanja pa bi udarci kasnili
const CHARGE_START = 0.25;
const CHARGE_MAX = 0.7;    // s držanja tipke NAPAD za puni nabijeni udarac
const CHARGE_BONUS = 0.8;  // puni nabijeni udarac radi +80 % štete

// "1 novčić, 2 novčića, 5 novčića, 21 novčić"
const novcici = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'novčić' : 'novčića'}`;
const COIN_COLOR = '#ffd76a';

// novčići, razine, oružja i krug New Game+; sprema se u Save.data.prog, "Nova igra" sve briše
const Progress = {
  // provjerava se svaki put kad se objekt promijeni (učitavanje, nova igra), inače samo vraća
  get d() {
    if (!Save.data.prog || Save.data.prog !== this.okRef) { Save.data.prog = sanitizeProg(Save.data.prog); this.okRef = Save.data.prog; }
    return Save.data.prog;
  },
  levels() { const d = this.d; return d.vit + d.end + d.str; },
  levelCost() { return TUNING.razinaCijena[0] + TUNING.razinaCijena[1] * this.levels(); },
  weaponLevel(k = this.d.weapon) { return this.d.wlvl[k] || 0; },
  weaponCost(k = this.d.weapon) { const c = TUNING.oruzjeCijena[this.weaponLevel(k)]; return c == null ? null : c; },
  maxHp() { return TUNING.igracHP + TUNING.hpPoRazini * this.d.vit; },
  maxSt() { return TUNING.igracStamina + TUNING.staminaPoRazini * this.d.end; },
  damage(k) { return WEAPON_DEF[k].steta * (1 + TUNING.snagaPoRazini * this.d.str) * (1 + TUNING.oruzjePoRazini * this.weaponLevel(k)); },
  add(n) { this.d.coins += n; Save.write(); },
  spend(n) { if (this.d.coins < n) return false; this.d.coins -= n; Save.write(); return true; },
  own(k) { if (!this.d.owned.includes(k)) { this.d.owned.push(k); Save.write(); } },
};

// Spremljeni napredak može biti star ili pokvaren (ručno diran localStorage): sve što ne valja
// vraća se na početnu vrijednost umjesto da sruši izbornik
function sanitizeProg(p) {
  const d = p && typeof p === 'object' ? p : {};
  const num = v => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const owned = Array.isArray(d.owned) ? d.owned.filter(k => WEAPON_DEF[k]) : [];
  if (!owned.includes('skripta')) owned.unshift('skripta');
  const wlvl = {};
  if (d.wlvl && typeof d.wlvl === 'object') for (const k of owned) wlvl[k] = Math.min(TUNING.oruzjeCijena.length, num(d.wlvl[k]));
  // stari save je valutu zvao "ects"
  const dr = d.drop, drCoins = dr && typeof dr === 'object' ? num(dr.coins ?? dr.ects) : 0;
  const drop = drCoins > 0 && Number.isFinite(dr.x) && Number.isFinite(dr.y) ? { scene: String(dr.scene), x: dr.x, y: dr.y, coins: drCoins } : null;
  return {
    coins: num(d.coins ?? d.ects), vit: num(d.vit), end: num(d.end), str: num(d.str), ng: num(d.ng),
    weapon: owned.includes(d.weapon) ? d.weapon : 'skripta', owned, wlvl, drop,
  };
}
// New Game+ množitelj: 1 u prvom prolazu, 1 + x u NG+1, 1 + 2x u NG+2 ...
const ngScale = per => 1 + per * Progress.d.ng;

// Smrt ostavlja novčiće na mjestu pogibije; tko pogine opet prije nego ih pokupi, gubi ih zauvijek
function dropCoins(sceneKey, x, y) {
  const d = Progress.d;
  d.drop = d.coins > 0 ? { scene: sceneKey, x, y, coins: d.coins } : null;
  d.coins = 0;
  Save.write();
}
function tryPickupDrop(sceneKey, hero) {
  const dr = Progress.d.drop;
  if (!dr || dr.scene !== sceneKey || Math.hypot(dr.x - hero.x, dr.y - hero.y) > 16) return false;
  Progress.d.drop = null;
  Progress.add(dr.coins);
  Toast.push(`Vraćeno: ${novcici(dr.coins)}`, COIN_COLOR);
  Sound.play('pickup');
  return true;
}
function drawDrop(c, sceneKey, time) {
  const dr = Progress.d.drop;
  if (!dr || dr.scene !== sceneKey) return;
  const pulse = 0.4 + Math.sin(time * 4) * 0.2;
  const g = c.createRadialGradient(dr.x, dr.y, 0, dr.x, dr.y, 14);
  g.addColorStop(0, `rgba(255,215,106,${pulse})`); g.addColorStop(1, 'rgba(255,215,106,0)');
  c.fillStyle = g; c.beginPath(); c.arc(dr.x, dr.y, 14, 0, TAU); c.fill();
  drawProp(c, 'COIN', Math.floor(time * 3) % 2 ? 'b' : 'a', dr.x, dr.y + 5);
  c.font = font(7, FONT_MONO, '700'); c.textAlign = 'center'; c.fillStyle = '#fff2c4';
  c.fillText(novcici(dr.coins), dr.x, dr.y - 12);
}

// Igračev lik u borbenim levelima. Scena mu daje: clampPos(e), lockTarget(), heroStrike(hero, dmg),
// interact() (true ako je scena obradila E, npr. aparat), parts i addFloat za efekte.
class Hero {
  constructor(scene, x, y) {
    this.scene = scene; this.x = x; this.y = y; this.r = 8; this.face = -Math.PI / 2;
    this.kvx = 0; this.kvy = 0; this.stDelay = 0; this.state = 'idle'; this.t = 0; this.invuln = 0;
    this.atkDir = 0; this.atkHit = false; this.phase = null; this.charge = 0; this.rollDir = 0; this.armorT = 0;
    this.buffer = null; this.bufferT = 0; this.healed = false; this.walking = false; this.walkT = 0;
    this.silenceT = 0;   // knjižničarka te ušutkala: dok traje, nema napada
    this.restore();
  }
  get weaponKey() { return WEAPON_DEF[Progress.d.weapon] ? Progress.d.weapon : 'skripta'; }
  get weapon() { return WEAPON_DEF[this.weaponKey]; }
  restore() {
    this.maxHp = Progress.maxHp(); this.maxSt = Progress.maxSt();
    this.hp = this.maxHp; this.st = this.maxSt; this.flasks = TUNING.kavaPunjenja;
  }
  isIframe() { return this.state === 'roll' && this.t > TUNING.rollIframe[0] && this.t < TUNING.rollIframe[1]; }
  hasArmor() { return this.state === 'attack' && this.weapon.oklop && this.phase !== 'recover'; }
  // vraća true ako je udarac sjeo; scena radi zvuk i efekte
  hurt(dmg, sx, sy) {
    if (this.state === 'dead' || this.invuln > 0 || this.isIframe()) return false;
    this.hp -= Math.round(dmg); this.invuln = 0.6;
    if (this.hp <= 0) { this.hp = 0; this.state = 'dead'; this.t = 0; return true; }
    if (this.hasArmor()) { this.armorT = 0.15; return true; }
    const a = Math.atan2(this.y - sy, this.x - sx);
    this.kvx = Math.cos(a) * 230; this.kvy = Math.sin(a) * 230;
    this.state = 'hurt'; this.t = 0; this.phase = null;
    return true;
  }
  attackHeld() { return Input.keys.has('KeyJ') || Input.keys.has('KeyK') || Input.held.has('attack'); }
  lockAngle() { const tg = this.scene.lockTarget(); return tg ? Math.atan2(tg.y - this.y, tg.x - this.x) : this.face; }
  inReach(tx, ty, tr) {
    const w = this.weapon, d = Math.hypot(tx - this.x, ty - this.y), a = Math.atan2(ty - this.y, tx - this.x);
    return d - tr < w.domet && Math.abs(angDiff(this.atkDir, a)) < w.luk;
  }
  strikeDamage() { return Math.round(Progress.damage(this.weaponKey) * (1 + CHARGE_BONUS * Math.min(1, this.charge / CHARGE_MAX))); }
  update(dt) {
    const S = this.scene, mv = moveVector();
    if (Input.pressed.has('attack')) { this.buffer = 'attack'; this.bufferT = 0.3; }
    else if (Input.pressed.has('roll')) { this.buffer = 'roll'; this.bufferT = 0.3; }
    else if (Input.pressed.has('act')) { this.buffer = 'act'; this.bufferT = 0.2; }
    // roll pritisnut za vrijeme udarca ili primanja udarca čeka da se smije izvesti, inače bi se izgubio
    const rollWaits = this.buffer === 'roll' && (this.state === 'attack' || this.state === 'hurt');
    if (!rollWaits) { this.bufferT -= dt; if (this.bufferT <= 0) this.buffer = null; }
    this.invuln = Math.max(0, this.invuln - dt);
    this.armorT = Math.max(0, this.armorT - dt);
    this.silenceT = Math.max(0, this.silenceT - dt);
    this.t += dt;
    this.walking = false;
    if (this.state === 'idle' || this.state === 'drink') {
      if (this.stDelay > 0) this.stDelay -= dt;
      else this.st = Math.min(this.maxSt, this.st + TUNING.staminaRegen * dt * (this.state === 'drink' ? 0.5 : 1));
    }
    switch (this.state) {
      case 'idle': this.updateIdle(dt, mv); break;
      case 'attack': this.updateAttack(dt, mv); break;
      case 'roll': {
        const v = TUNING.rollBrzina, sp = this.t < 0.3 ? v : v * Math.max(0, 1 - (this.t - 0.3) / 0.12);
        this.x += Math.cos(this.rollDir) * sp * dt; this.y += Math.sin(this.rollDir) * sp * dt;
        if (Math.random() < 30 * dt) S.parts.add(this.x, this.y + 4, rand(-20, 20), rand(-20, 0), 0.4, 'rgba(180,170,160,0.6)', 3);
        if (this.t >= 0.42) { this.state = 'idle'; this.t = 0; }
        break;
      }
      case 'drink':
        this.x += mv.x * 28 * dt; this.y += mv.y * 28 * dt;
        if (this.t >= 0.55 && !this.healed) {
          this.healed = true; this.hp = Math.min(this.maxHp, this.hp + TUNING.kavaLijeci);
          S.parts.burst(this.x, this.y, 14, '#ffd9a0', 60, 0.6, 3);
          S.addFloat(this.x, this.y - 22, '+' + TUNING.kavaLijeci, '#9ff5c6');
        }
        if (this.t >= 1.0) { this.state = 'idle'; this.t = 0; }
        break;
      case 'hurt':
        if (this.t >= 0.32) { this.state = 'idle'; this.t = 0; }
        break;
    }
    this.x += this.kvx * dt; this.y += this.kvy * dt;
    const k = Math.exp(-9 * dt); this.kvx *= k; this.kvy *= k;
    S.clampPos(this);
  }
  updateIdle(dt, mv) {
    const w = this.weapon;
    if (this.buffer === 'attack' && this.silenceT > 0) {
      this.buffer = null;
      this.scene.addFloat(this.x, this.y - 24, 'Pssst!', '#c9b8ff', 10);
      Sound.play('empty');
    }
    if (this.buffer === 'attack' && this.st > 0) {
      this.buffer = null; this.state = 'attack'; this.phase = 'windup'; this.t = 0; this.atkHit = false; this.charge = 0;
      this.st = Math.max(0, this.st - w.stamina); this.stDelay = 0.6;
      this.atkDir = this.lockAngle(); this.face = this.atkDir;
      if (w.oklop) Sound.play('windup');
      return;
    }
    if (this.buffer === 'roll' && this.st > 0) { this.startRoll(mv); return; }
    if (this.buffer === 'act') {
      this.buffer = null;
      if (this.scene.interact()) return;
      if (this.flasks > 0) { this.flasks--; this.state = 'drink'; this.t = 0; this.healed = false; Sound.play('drink'); return; }
      Sound.play('empty'); this.scene.addFloat(this.x, this.y - 22, 'Nema kave!', '#ffb4ae', 10);
    }
    const sp = TUNING.igracBrzinaBorba;
    this.x += mv.x * sp * dt; this.y += mv.y * sp * dt;
    if (mv.m > 0.1) { this.face = Math.atan2(mv.y, mv.x); this.walking = true; this.walkT += dt; }
  }
  startRoll(mv) {
    this.buffer = null; this.state = 'roll'; this.t = 0; this.phase = null;
    this.st = Math.max(0, this.st - TUNING.rollStamina); this.stDelay = 0.6;
    const tg = this.scene.lockTarget();
    this.rollDir = mv.m > 0.2 ? Math.atan2(mv.y, mv.x) : tg ? Math.atan2(this.y - tg.y, this.x - tg.x) : this.face + Math.PI;
    this.face = this.rollDir;
    Sound.play('roll');
  }
  // zamah -> (nabijanje dok se drži NAPAD) -> udarac -> oporavak
  updateAttack(dt, mv) {
    const w = this.weapon;
    // roll smije prekinuti oporavak: lako i srednje oružje skoro odmah, teško tek na pola (ostaje rizičnije)
    if (this.phase === 'recover' && this.buffer === 'roll' && this.st > 0 && this.t >= (w.oklop ? w.oporavak * 0.5 : 0.1)) {
      this.startRoll(mv);
      return;
    }
    if (this.phase === 'windup' || this.phase === 'active') {
      this.x += Math.cos(this.atkDir) * w.korak * dt; this.y += Math.sin(this.atkDir) * w.korak * dt;
    }
    if (this.phase === 'windup') {
      if (this.t >= w.zamah) {
        if (w.zamah >= CHARGE_START && this.attackHeld() && this.st > 0) { this.phase = 'charge'; this.t = 0; Sound.play('charge'); }
        else this.release();
      }
    } else if (this.phase === 'charge') {
      this.charge = this.t;
      // iskre se skupljaju prema Marinu dok nabija
      if (Math.random() < 40 * dt) {
        const a = rand(0, TAU), r = 30;
        this.scene.parts.add(this.x + Math.cos(a) * r, this.y - 8 + Math.sin(a) * r, -Math.cos(a) * 80, -Math.sin(a) * 80, 0.3, '#ffb347', 2);
      }
      if (this.t >= CHARGE_MAX) Sound.play('chargeFull');
      if (!this.attackHeld() || this.t >= CHARGE_MAX) this.release();
    } else if (this.phase === 'active') {
      if (!this.atkHit && this.scene.heroStrike(this, this.strikeDamage())) {
        this.atkHit = true;
        if (this.chargedF >= 0.4) this.chargedImpact();
      }
      if (this.t >= w.aktivno) { this.phase = 'recover'; this.t = 0; }
    } else if (this.t >= w.oporavak) {
      this.state = 'idle'; this.t = 0; this.phase = null;
    }
  }
  // pogodak nabijenim udarcem mora se jasno razlikovati od običnog
  chargedImpact() {
    const L = this.scene, f = this.chargedF, x = this.x + Math.cos(this.atkDir) * this.weapon.domet, y = this.y - 6 + Math.sin(this.atkDir) * this.weapon.domet;
    L.shake = Math.max(L.shake, 6 + f * 6);
    L.hitStop = Math.max(L.hitStop, 0.08 + f * 0.07);
    L.parts.burst(x, y, 16 + Math.round(f * 14), '#ffb347', 180, 0.5, 3);
    L.addFloat(x, y - 34, 'NABIJENO!', '#ffb347', 12);
  }
  release() {
    const w = this.weapon;
    this.chargedF = Math.min(1, this.charge / CHARGE_MAX);
    if (this.charge > 0.05) { this.st = Math.max(0, this.st - w.stamina * 0.5); this.stDelay = 0.6; }
    this.atkDir = this.lockAngle(); this.face = this.atkDir;
    this.phase = 'active'; this.t = 0;
    Sound.play(this.charge > 0.3 || w.oklop ? 'slam' : 'swing');
  }
  // kut oružja u odnosu na smjer napada; udarac završava dijagonalno naprijed, uz ispruženu ruku
  weaponAngle() {
    const w = this.weapon;
    if (this.phase === 'windup') return -1.3 * Math.min(1, this.t / Math.max(w.zamah, 0.01));
    if (this.phase === 'charge') return -1.5 + Math.sin(this.t * 40) * 0.05;
    if (this.phase === 'active') return lerp(-1.3, 0.9, Math.min(1, this.t / w.aktivno));
    return 0.9;
  }
  draw(c) {
    const w = this.weapon;
    const blink = this.invuln > 0 && this.state !== 'hurt' && Math.floor(this.invuln * 20) % 2 === 0;
    // poza napada: zamah dok se zamahuje ili nabija, udarac kroz udarac i cijeli oporavak (oružje je još u ruci)
    const pose = this.state !== 'attack' ? null : this.phase === 'windup' || this.phase === 'charge' ? 'windup' : 'strike';
    drawCharacter(c, pose ? SPR.marinAttack : SPR.marin, this.x, this.y, this.face, {
      frame: walkFrame(this.walkT, this.walking), roll: this.state === 'roll' ? this.t / 0.42 : null, name: pose,
      flash: (this.state === 'hurt' && this.t < 0.1) || this.armorT > 0, alpha: blink ? 0.4 : 1,
    });
    if (this.state === 'attack' && this.phase === 'charge') {
      // sjaj raste, a prsten se steže prema Marinu kako se nabija; pun = bijel
      const f = Math.min(1, this.charge / CHARGE_MAX);
      const g = c.createRadialGradient(this.x, this.y - 8, 2, this.x, this.y - 8, 14 + f * 16);
      g.addColorStop(0, `rgba(255,190,90,${0.25 + f * 0.4})`); g.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = g; c.beginPath(); c.arc(this.x, this.y - 8, 14 + f * 16, 0, TAU); c.fill();
      c.strokeStyle = f >= 1 ? '#ffffff' : `rgba(255,${Math.round(210 - f * 130)},70,${0.6 + f * 0.4})`;
      c.lineWidth = 2 + f * 3;
      c.beginPath(); c.arc(this.x, this.y - 8, 24 - f * 12, 0, TAU); c.stroke();
    }
    if (this.state === 'attack') {
      // drška kreće iz Marinove šake u trenutnoj pozi; okrenut ulijevo zamah je zrcalo desnog
      const dir = dirFromAngle(this.face);
      const a = this.atkDir + (dir === 'left' ? -1 : 1) * this.weaponAngle();
      const hand = dir === 'right' ? [16 - MARIN_HAND.left[pose][0], MARIN_HAND.left[pose][1]] : MARIN_HAND[dir][pose];
      const hx = Math.round(this.x - SPR_W / 2) + hand[0], hy = Math.round(this.y + 5 - SPR_H) + hand[1];
      c.save(); c.translate(hx, hy); c.rotate(a);
      const art = SPR.weapons[this.weaponKey];
      if (art) {
        c.imageSmoothingEnabled = false;
        c.drawImage(art.held, 0, -art.held.height / 2);
      } else {
        c.fillStyle = w.boja; c.fillRect(0, -w.debljina / 2, w.duljina, w.debljina);
        c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1; c.strokeRect(0, -w.debljina / 2, w.duljina, w.debljina);
      }
      c.restore();
      if (this.phase === 'active') {
        c.strokeStyle = `rgba(255,255,255,${0.8 - Math.min(1, this.t / w.aktivno) * 0.6})`; c.lineWidth = w.oklop ? 5 : 3;
        c.beginPath(); c.arc(this.x, this.y, w.domet, this.atkDir - w.luk * 0.9, this.atkDir + w.luk * 0.9); c.stroke();
      }
    }
    if (this.state === 'drink') {
      c.fillStyle = '#f4efe0'; c.fillRect(this.x + 3, this.y - 10, 5, 6);
      c.fillStyle = '#6b3e1f'; c.fillRect(this.x + 3, this.y - 10, 5, 2);
    }
    if (this.silenceT > 0) {
      c.font = font(7, FONT_UI, '900'); c.textAlign = 'center';
      c.fillStyle = `rgba(201,184,255,${0.6 + Math.sin(this.silenceT * 10) * 0.3})`;
      c.fillText('ššš', this.x, this.y - 26);
    }
  }
}

// Izbornik kod aparata za kavu: razine (HP, stamina, snaga), izbor i nadogradnja oružja.
class RestMenu {
  constructor(hero) { this.hero = hero; this.sel = 0; this.t = 0; this.closed = false; this.layoutRows = []; }
  rows() {
    const d = Progress.d, wk = this.hero.weaponKey, w = WEAPON_DEF[wk], wl = Progress.weaponLevel(wk), lc = Progress.levelCost();
    const wc = Progress.weaponCost(wk);
    return [
      { key: 'vit', label: `Kondicija  ${d.vit}`, info: `HP ${Progress.maxHp()}`, cost: lc },
      { key: 'end', label: `Izdržljivost  ${d.end}`, info: `stamina ${Progress.maxSt()}`, cost: lc },
      { key: 'str', label: `Snaga  ${d.str}`, info: `šteta +${Math.round(d.str * TUNING.snagaPoRazini * 100)} %`, cost: lc },
      { key: 'weapon', label: `${w.ime} +${wl}`, info: d.owned.length > 1 ? `${w.klasa} · promijeni` : w.klasa },
      { key: 'wup', label: wc == null ? 'Oružje je na maksimumu' : `Nadogradi na +${wl + 1}`, info: '', cost: wc },
      { key: 'close', label: 'Nastavi', info: '' },
    ];
  }
  act(row) {
    const d = Progress.d, h = this.hero;
    if (row.key === 'close') { this.closed = true; Sound.play('select'); return; }
    if (row.key === 'weapon') {
      if (d.owned.length < 2) return;
      d.weapon = d.owned[(d.owned.indexOf(h.weaponKey) + 1) % d.owned.length];
      Save.write(); Sound.play('select');
      return;
    }
    if (row.cost == null || !Progress.spend(row.cost)) { Sound.play('empty'); return; }
    if (row.key === 'wup') d.wlvl[h.weaponKey] = Progress.weaponLevel(h.weaponKey) + 1;
    else d[row.key]++;
    Save.write();
    h.restore();
    Sound.play('checkpoint');
  }
  update(dt) {
    this.t += dt;
    const rows = this.rows();
    if (Input.pressed.has('up')) { this.sel = (this.sel + rows.length - 1) % rows.length; Sound.play('select'); }
    if (Input.pressed.has('down')) { this.sel = (this.sel + 1) % rows.length; Sound.play('select'); }
    if (Input.pressed.has('roll')) { this.closed = true; return; }
    for (const tp of Input.taps) {
      const i = this.layoutRows.findIndex(r => hit(r, tp));
      if (i >= 0) { this.sel = i; this.act(rows[i]); return; }
    }
    if (this.t > 0.2 && ['confirm', 'attack', 'act'].some(a => Input.pressed.has(a))) this.act(rows[this.sel]);
  }
  draw(c) {
    const rows = this.rows(), availH = view.h - controlsInset();
    const W = Math.min(view.w - 24, 380), rh = 34, H = 70 + rows.length * (rh + 6);
    const x = (view.w - W) / 2, y = Math.max(view.safeTop + 50 / view.scale, (availH - H) / 2);
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, 0, view.w, view.h);
    c.fillStyle = 'rgba(18,12,8,0.95)'; rrect(c, x, y, W, H, 10); c.fill();
    c.strokeStyle = 'rgba(255,200,120,0.6)'; c.lineWidth = 1.5; c.stroke();
    c.textAlign = 'center'; c.font = font(15, FONT_SERIF, '700'); c.fillStyle = '#ffd9a0';
    c.fillText('Aparat za kavu', view.w / 2, y + 24);
    c.font = font(12, FONT_MONO, '700'); c.fillStyle = '#9ff5c6';
    c.fillStyle = COIN_COLOR;
    c.fillText(`Novčići: ${Progress.d.coins}`, view.w / 2, y + 44);
    this.layoutRows = [];
    rows.forEach((r, i) => {
      const ry = y + 58 + i * (rh + 6), rx = x + 10, rw = W - 20;
      this.layoutRows.push({ x: rx, y: ry, w: rw, h: rh });
      const afford = r.cost == null || Progress.d.coins >= r.cost;
      const sel = i === this.sel;
      c.fillStyle = sel ? 'rgba(255,200,120,0.18)' : 'rgba(255,255,255,0.05)'; rrect(c, rx, ry, rw, rh, 6); c.fill();
      if (sel) { c.strokeStyle = '#ffd9a0'; c.lineWidth = 1; c.stroke(); }
      let tx = rx + 10;
      const icon = r.key === 'weapon' && SPR.weapons[this.hero.weaponKey];
      if (icon) {
        // cijeli broj skale: ikona 16 px ide 2x, kutija od 20 px ostaje 1x
        const s = Math.max(1, Math.floor(32 / icon.icon.width)), iw = icon.icon.width * s, ih = icon.icon.height * s;
        c.imageSmoothingEnabled = false;
        c.drawImage(icon.icon, rx + 8 + (32 - iw) / 2, ry + 1 + (32 - ih) / 2, iw, ih);
        tx = rx + 46;
      }
      c.textAlign = 'left'; c.font = font(12.5, FONT_UI, '700');
      c.fillStyle = afford || r.key === 'wup' && r.cost == null ? '#f3e6d0' : 'rgba(243,230,208,0.4)';
      c.fillText(r.label, tx, ry + 15);
      c.font = font(10, FONT_UI, '600'); c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fillText(r.info, tx, ry + 28);
      if (r.cost != null) {
        c.textAlign = 'right'; c.font = font(11, FONT_MONO, '700');
        c.fillStyle = afford ? COIN_COLOR : '#ff8a80';
        c.fillText(novcici(r.cost), rx + rw - 10, ry + 21);
      }
    });
  }
}

const PHASE = {
  1: { name: 'Id', color: '255,59,48', speed: 78, cd: [0.5, 0.9] },
  2: { name: 'Ego', color: '74,163,255', speed: 56, cd: [0.45, 0.85] },
  3: { name: 'Superego', color: '245,197,66', speed: 38, cd: [0.7, 1.1] },
};
const PHASE_BANNER = {
  1: ['FREUD, GOSPODAR NESVJESNOG', `„${CONFIG.imeDjevojke} ostaje na kauču. A ti, pričaj mi o majci...“`],
  2: ['FAZA II · EGO', '„Gdje je bio Id, bit će Ego.“'],
  3: ['FAZA III · SUPEREGO', '„Krivnja nikad ne spava.“'],
};

// Koje napade boss bira u kojoj fazi (težine), ovisno o tome je li igrač dalje od farDist.
// 'block' je stav, ne napad. gapCloser se koristi kad prilaženje traje predugo.
const BOSS_PATTERNS = {
  1: { farDist: 120, far: { dash: 0.7, jabs: 0.3 }, near: { jabs: 0.7, tantrum: 0.3 }, gapCloser: 'dash' },
  2: { farDist: 140, far: { projection: 0.6, sweep: 0.4 }, near: { sweep: 0.3, block: 0.22, jabs: 0.28, projection: 0.2 }, gapCloser: 'projection' },
  3: { farDist: 115, far: { pillars: 0.45, ring: 0.3, slam: 0.25 }, near: { slam: 0.45, ring: 0.27, pillars: 0.28 }, gapCloser: 'pillars' },
};
const FREUD_COMBO = {
  1: { jabs: ['tantrum', 'dash'], tantrum: ['jabs'], dash: ['tantrum'] },
  2: { jabs: ['sweep'], sweep: ['jabs', 'projection'] },
  3: { slam: ['ring', 'pillars'], ring: ['slam'] },
};
function weightedPick(weights) {
  const entries = Object.entries(weights);
  let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of entries) if ((r -= w) <= 0) return k;
  return entries[0][0];
}

// Napadi bossa. range = melee doseg (bez njega napad ide s bilo koje udaljenosti).
// start postavlja wind-up (A.w) i telegrafe, update vodi napad dok ne pozove L.recover().
// Novi napad = jedan unos ovdje + težina u BOSS_PATTERNS.
const bossWind = s => s / TUNING.bossBrzinaNapada;
const bossDmg = x => x * TUNING.bossSteta * ngScale(TUNING.ngBossSteta);
function arcAttack({ range, w, r, half, damage, lock, recoverT, onStart }) {
  return {
    range,
    start(L, b, A) {
      A.w = bossWind(w);
      L.addHazard({ shape: 'arc', r, half, warn: A.w, dmg: bossDmg(damage), track: b, lockFrac: lock });
      if (onStart) onStart(L, b); else Sound.play('windup');
    },
    update(L, b, A, dt) {
      if (A.stage === 'wind') { L.trackPlayer(A, lock, dt); if (A.t >= A.w) { A.stage = 'strike'; A.t = 0; Sound.play('swing'); } }
      else if (A.t >= 0.18) L.recover(recoverT);
    },
  };
}
function circleAttack({ range, w, r, damage, recoverT, shake, color, onStart }) {
  return {
    range,
    start(L, b, A) {
      A.w = bossWind(w);
      L.addHazard({ shape: 'circle', r, warn: A.w, dmg: bossDmg(damage), track: b });
      Sound.play('windup');
      if (onStart) onStart(L, b);
    },
    update(L, b, A) {
      if (A.stage === 'wind' && A.t >= A.w) {
        A.stage = 'after'; A.t = 0; L.shake = shake; Sound.play('slam');
        for (let i = 0; i < 28; i++) {
          const a = i / 28 * TAU;
          L.parts.add(b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 20, Math.cos(a) * r * 2.3, Math.sin(a) * r * 2.3, 0.45, color, 4);
        }
      } else if (A.stage === 'after' && A.t >= 0.25) L.recover(recoverT);
    },
  };
}
function jabWindup(L, b, A) {
  A.stage = 'wind'; A.t = 0;
  // izmjereno botom: s 0.45 s igrač s reakcijom ~0.45 s (mobitel) gubi 0/12 puta, s 0.52 s prolazi
  A.w = bossWind(b.phase === 1 ? 0.52 : 0.55);
  L.addHazard({ shape: 'arc', r: 54, half: 0.95, warn: A.w, dmg: bossDmg(12), track: b, lockFrac: 0.55 });
  Sound.play('windup');
}
const BOSS_ATTACKS = {
  // Id: dva kratka udarca; razmak od 0.25 s ostavlja vremena da se roll završi prije drugog
  jabs: {
    range: 62,
    start(L, b, A) { A.n = pick(TUNING.freudUdarci); jabWindup(L, b, A); },
    update(L, b, A, dt) {
      if (A.stage === 'wind') { L.trackPlayer(A, 0.55, dt); if (A.t >= A.w) { A.stage = 'strike'; A.t = 0; Sound.play('swing'); } }
      else if (A.stage === 'strike') {
        L.stepBoss(80, dt);
        if (A.t >= 0.12) { A.n--; if (A.n > 0) { A.stage = 'gap'; A.t = 0; } else L.recover(b.phase === 1 ? 0.65 : 0.75); }
      } else if (A.t >= 0.25) jabWindup(L, b, A);
    },
  },
  // Id: juriš u ravnoj crti; šteta je dodir tijela, traka telegrafa je točno te širine
  dash: {
    start(L, b, A) {
      const p = L.player;
      A.w = bossWind(0.55); A.len = clamp(Math.hypot(p.x - b.x, p.y - b.y) + 80, 140, 300);
      L.addHazard({ shape: 'rect', w: 2 * (b.r + p.r * 0.6), len: A.len, warn: A.w, life: 0, track: b, lockFrac: 0.7 });
      Sound.play('windup');
    },
    update(L, b, A, dt) {
      const p = L.player;
      if (A.stage === 'wind') { L.trackPlayer(A, 0.7, dt); if (A.t >= A.w) { A.stage = 'go'; A.t = 0; A.d = 0; Sound.play('dash'); } return; }
      L.stepBoss(540, dt); A.d += 540 * dt;
      if (Math.random() < 60 * dt) L.parts.add(b.x, b.y + 6, rand(-30, 30), rand(-30, 30), 0.4, 'rgba(255,90,70,0.6)', 4);
      if (!A.hit && Math.hypot(p.x - b.x, p.y - b.y) < b.r + p.r * 0.6 && L.hurtPlayer(bossDmg(18), b.x, b.y)) A.hit = true;
      if (A.d >= A.len || Math.hypot(b.x, b.y) > L.R - b.r - 1) L.recover(0.8);
    },
  },
  // Id: bijes u krugu oko sebe
  tantrum: circleAttack({ range: 62, w: 0.6, r: 62, damage: 16, recoverT: 0.85, shake: 6, color: 'rgba(255,80,60,0.8)' }),
  // Ego: širok zamah
  sweep: arcAttack({ range: 76, w: 0.78, r: 74, half: 1.35, damage: 20, lock: 0.55, recoverT: 0.75 }),
  // Ego: kontra nakon blokiranog udarca
  riposte: arcAttack({
    w: 0.3, r: 58, half: 1.1, damage: 18, lock: 0.35, recoverT: 0.6,
    onStart: (L, b) => L.addFloat(b.x, b.y - 30, 'Obrambeni mehanizam!', '#9cd0ff', 10),
  }),
  // Ego: tri projektila u lepezi
  projection: {
    start(L, b, A) {
      A.w = bossWind(0.65);
      for (const k of [-1, 0, 1]) L.addHazard({ shape: 'rect', w: 6, len: 150, angOff: k * 0.3, warn: A.w, life: 0, track: b, lockFrac: 0.75 });
      Sound.play('windup');
    },
    update(L, b, A, dt) {
      if (A.stage === 'wind') {
        L.trackPlayer(A, 0.75, dt);
        if (A.t >= A.w) {
          A.stage = 'after'; A.t = 0; Sound.play('proj');
          for (const k of [-1, 0, 1]) {
            const a = b.face + k * 0.3;
            L.projs.push({ x: b.x + Math.cos(a) * (b.r + 4), y: b.y + Math.sin(a) * (b.r + 4), vx: Math.cos(a) * 175, vy: Math.sin(a) * 175, r: 7, dmg: bossDmg(14), life: 2.6 });
          }
        }
      } else if (A.t >= 0.25) L.recover(0.6);
    },
  },
  // Superego: spor, razoran udarac oko sebe
  slam: circleAttack({ range: 90, w: 1.15, r: 96, damage: 32, recoverT: 1.0, shake: 12, color: 'rgba(245,197,66,0.8)' }),
  // Superego: četiri kruga koji padaju na mjesto gdje igrač stoji
  pillars: {
    start(L, b, A) { A.next = 0; A.n = 0; A.w = 0; },
    update(L, b, A, dt) {
      const p = L.player;
      b.face = turnToward(b.face, Math.atan2(p.y - b.y, p.x - b.x), TUNING.bossOkretanje * dt);
      A.next -= dt;
      if (A.n < 4 && A.next <= 0) {
        A.n++; A.next = 0.45;
        L.addHazard({ shape: 'circle', r: 30, warn: bossWind(0.9), dmg: bossDmg(22), x: p.x, y: p.y, track: null });
        Sound.play('windup');
      }
      if (A.n >= 4 && A.t > 4 * 0.45 + bossWind(0.9)) L.recover(0.5);
    },
  },
  // Superego: prsten koji se širi; preskače se rollom ili kroz procjep
  ring: {
    start(L, b, A) {
      A.w = bossWind(0.85);
      L.addHazard({ shape: 'ring', r0: b.r + 6, speed: 165, rw: 14, gap: rand(0, TAU), gapHalf: 0.42, warn: A.w, life: (L.R * 2) / 165, dmg: bossDmg(22), x: b.x, y: b.y });
      Sound.play('windup');
    },
    update(L, b, A) {
      if (A.stage === 'wind' && A.t >= A.w) { A.stage = 'after'; A.t = 0; Sound.play('ring'); }
      else if (A.stage === 'after' && A.t >= 0.3) L.recover(0.7);
    },
  },
  // Superego ispod 20 % HP-a, jednom: cijela dvorana gori osim jednog svijetlog kruga
  nesvjesno: {
    start(L, b, A) {
      A.w = bossWind(1.9);
      // krug mora biti dostižan hodom (92 px/s) uz reakciju, unutar dvorane i dalje od Freuda
      const p = L.player;
      let safe = { x: p.x * 0.5, y: p.y * 0.5 };
      for (let i = 0; i < 20; i++) {
        const a = rand(0, TAU), d = rand(80, 120), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        if (Math.hypot(x, y) < L.R * 0.8 && Math.hypot(x - b.x, y - b.y) > 80) { safe = { x, y }; break; }
      }
      L.addHazard({ shape: 'nova', r: L.R + 20, sx: safe.x, sy: safe.y, sr: 30, warn: A.w, life: 0.3, dmg: bossDmg(48), x: 0, y: 0, track: null });
      L.slowT = 0.5; L.shake = 10;
      L.banner = { title: 'KOLEKTIVNO NESVJESNO', sub: '„Svi vaši strahovi, odjednom.“', t: 0 };
      Sound.play('phase'); Sound.play('roar');
    },
    update(L, b, A) {
      if (A.stage === 'wind' && A.t >= A.w) { A.stage = 'after'; A.t = 0; L.shake = 18; Sound.play('slam'); }
      else if (A.stage === 'after' && A.t >= 0.4) L.recover(2.2);
    },
  },
  // Superego: kazna za pohlepu (3 udarca zaredom)
  shame: circleAttack({
    w: 0.42, r: 80, damage: 28, recoverT: 0.7, shake: 10, color: 'rgba(245,197,66,0.9)',
    onStart: (L, b) => { b.greedFlag = false; L.addFloat(b.x, b.y - 32, 'SRAM TE BILO!', '#f5c542', 12); },
  }),
};

/* --- zajedničko za borbene levele (Freud, Knjižnica) --- */
// Opasnost (telegrafirani napad): circle | arc | rect | ring; šteta kreće kad istekne warn
function hazardHits(h, p) {
  const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy), pr = p.r * 0.6;
  switch (h.shape) {
    case 'circle': return d < h.r + pr;
    case 'nova': return Math.hypot(p.x - h.sx, p.y - h.sy) > h.sr - pr;
    case 'arc': return d < h.r + pr && (d < 14 || Math.abs(angDiff(h.ang, Math.atan2(dy, dx))) < h.half + 0.1);
    case 'rect': {
      const ca = Math.cos(h.ang), sa = Math.sin(h.ang), along = dx * ca + dy * sa, across = -dx * sa + dy * ca;
      return along > -pr && along < h.len + pr && Math.abs(across) < h.w / 2 + pr;
    }
    case 'ring': {
      const rad = h.r0 + (h.t - h.warn) * h.speed;
      if (Math.abs(d - rad) > h.rw / 2 + pr) return false;
      return Math.abs(angDiff(h.gap, Math.atan2(dy, dx))) > h.gapHalf;
    }
  }
  return false;
}
function drawHazard(c, h) {
  // dok boss drži zamah, zona se vidi, ali se ne puni: punjenje otkriva kad udara
  const hold = h.hold || 0, warn = h.t < h.warn, prog = clamp((h.t - hold) / (h.warn - hold), 0, 1);
  const activeA = warn ? 0 : 1 - (h.t - h.warn) / Math.max(h.life, 0.01);
  c.save();
  if (h.shape === 'circle' || h.shape === 'arc') {
    const path = r => {
      c.beginPath();
      if (h.shape === 'circle') c.arc(h.x, h.y, r, 0, TAU);
      else { c.moveTo(h.x, h.y); c.arc(h.x, h.y, r, h.ang - h.half, h.ang + h.half); c.closePath(); }
    };
    if (warn) {
      path(h.r); c.fillStyle = 'rgba(255,60,40,0.10)'; c.fill();
      c.strokeStyle = 'rgba(255,80,60,0.75)'; c.lineWidth = 1.5; c.stroke();
      path(h.r * prog); c.fillStyle = 'rgba(255,90,50,0.25)'; c.fill();
    } else {
      path(h.r); c.fillStyle = `rgba(255,210,140,${0.6 * activeA})`; c.fill();
    }
  } else if (h.shape === 'rect') {
    c.translate(h.x, h.y); c.rotate(h.ang);
    if (warn) {
      c.fillStyle = 'rgba(255,60,40,0.08)'; c.fillRect(0, -h.w / 2, h.len, h.w);
      c.fillStyle = 'rgba(255,90,50,0.2)'; c.fillRect(0, -h.w / 2, h.len * prog, h.w);
      c.setLineDash([5, 4]); c.strokeStyle = 'rgba(255,80,60,0.7)'; c.lineWidth = 1; c.strokeRect(0, -h.w / 2, h.len, h.w);
    } else {
      c.fillStyle = `rgba(255,210,140,${0.5 * activeA})`; c.fillRect(0, -h.w / 2, h.len, h.w);
    }
  } else if (h.shape === 'nova') {
    c.beginPath(); c.arc(h.x, h.y, h.r, 0, TAU); c.arc(h.sx, h.sy, h.sr, 0, TAU, true);
    c.fillStyle = warn ? `rgba(255,50,30,${0.12 + prog * 0.3})` : `rgba(255,220,160,${0.7 * activeA})`;
    c.fill();
    if (warn) {
      c.lineWidth = 3; c.strokeStyle = `rgba(140,255,180,${0.6 + Math.sin(h.t * 14) * 0.3})`;
      c.beginPath(); c.arc(h.sx, h.sy, h.sr, 0, TAU); c.stroke();
      c.beginPath(); c.arc(h.sx, h.sy, h.sr * (1 - prog), 0, TAU); c.stroke();
    }
  } else if (h.shape === 'ring') {
    if (warn) {
      c.lineWidth = 3; c.strokeStyle = `rgba(245,197,66,${0.4 + prog * 0.5})`;
      c.beginPath(); c.arc(h.x, h.y, h.r0, 0, TAU); c.stroke();
      c.setLineDash([6, 6]); c.lineWidth = 2; c.strokeStyle = 'rgba(255,80,60,0.5)';
      c.beginPath(); c.arc(h.x, h.y, 120, h.gap + h.gapHalf, h.gap - h.gapHalf + TAU); c.stroke();
      c.setLineDash([]); c.lineWidth = 5; c.strokeStyle = 'rgba(120,255,170,0.7)';
      c.beginPath(); c.arc(h.x, h.y, 120, h.gap - h.gapHalf, h.gap + h.gapHalf); c.stroke();
    } else {
      const rad = h.r0 + (h.t - h.warn) * h.speed;
      c.lineWidth = h.rw; c.strokeStyle = 'rgba(255,200,90,0.85)';
      c.beginPath(); c.arc(h.x, h.y, rad, h.gap + h.gapHalf, h.gap - h.gapHalf + TAU); c.stroke();
      c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.8)'; c.stroke();
    }
  }
  c.restore();
}
const combatUiBottom = () => view.h - controlsInset() - (isTouch() ? 8 : 20);
// HP, stamina, kava, novčići i oružje u gornjem lijevom kutu
function drawHeroHUD(c, p) {
  const x = 12 + view.safeLeft, y = view.safeTop + 12;
  // HP i stamina rastu s razinama (kao u soulslikeu), ali ne ulaze pod tipke pauze i zvuka
  const barMax = view.w - x - 100 / view.scale;
  const hpW = Math.min(barMax, 140 * p.maxHp / 100);
  c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x - 1, y - 1, hpW + 2, 9);
  c.fillStyle = '#b3261e'; c.fillRect(x, y, hpW * p.hp / p.maxHp, 7);
  const stW = Math.min(barMax, 120 * p.maxSt / 100);
  c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x - 1, y + 11, stW + 2, 7);
  c.fillStyle = p.st < TUNING.rollStamina ? '#2a6a34' : '#3fa34d'; c.fillRect(x, y + 12, stW * Math.max(0, p.st) / p.maxSt, 5);
  for (let i = 0; i < TUNING.kavaPunjenja; i++) {
    const fx = x + i * 14, fy = y + 24, full = i < p.flasks;
    c.fillStyle = full ? '#f4efe0' : 'rgba(255,255,255,0.15)'; c.fillRect(fx, fy, 8, 10);
    c.fillStyle = full ? '#6b3e1f' : 'rgba(0,0,0,0)'; c.fillRect(fx, fy, 8, 3);
    c.strokeStyle = full ? '#f4efe0' : 'rgba(255,255,255,0.15)'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(fx + 9, fy + 5, 2.4, -Math.PI / 2, Math.PI / 2); c.stroke();
  }
  c.textAlign = 'left'; c.font = font(10, FONT_MONO, '700'); c.fillStyle = COIN_COLOR;
  c.fillText(novcici(Progress.d.coins), x + TUNING.kavaPunjenja * 14 + 6, y + 33);
  c.font = font(9, FONT_UI, '700'); c.fillStyle = 'rgba(255,233,168,0.8)';
  c.fillText(`${p.weapon.ime} +${Progress.weaponLevel(p.weaponKey)}`, x, y + 48);
}
// soulslike traka bossa pri dnu; b treba hp, maxHp, trail, dmgShown, dmgT
function drawBossBar(c, name, phaseName, rgb, b, thirds) {
  const sides = controlsSides();
  const room = view.w - sides.left - sides.right;
  const w = Math.min(room * 0.92, view.w * 0.84, 520), bx = sides.left + (room - w) / 2, by = combatUiBottom() - 14;
  const right = (b.dmgT < 1.5 ? String(b.dmgShown) + '   ' : '') + phaseName;
  c.font = font(10, FONT_SERIF, 'italic');
  const rightW = c.measureText(right).width;
  c.textAlign = 'left'; fitFont(c, name, w - rightW - 12, 13, FONT_SERIF); spaced(c, 0);
  c.fillStyle = '#e8e0d0';
  c.fillText(name, bx, by - 6);
  c.textAlign = 'right'; c.font = font(10, FONT_SERIF, 'italic'); c.fillStyle = `rgb(${rgb})`;
  c.fillText(right, bx + w, by - 6);
  c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(bx - 1, by - 1, w + 2, 8);
  c.fillStyle = '#c9a227'; c.fillRect(bx, by, w * b.trail / b.maxHp, 6);
  c.fillStyle = '#8f1418'; c.fillRect(bx, by, w * b.hp / b.maxHp, 6);
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(bx, by, w * b.hp / b.maxHp, 2);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  for (const f of thirds) c.fillRect(bx + w * f, by, 1, 6);
  drawPosture(c, b, bx, by, w);
}
function drawDeathOverlay(c, t) {
  const a = clamp((t - 0.4) / 1.0, 0, 1);
  c.fillStyle = `rgba(0,0,0,${0.65 * a})`; c.fillRect(0, 0, view.w, view.h);
  const cy = (view.h - controlsInset()) * 0.45;
  c.fillStyle = `rgba(0,0,0,${0.6 * a})`; c.fillRect(0, cy - 48, view.w, 76);
  c.save(); c.translate(view.w / 2 + 2, cy); const sc = 1 + Math.min(t, 6) * 0.015; c.scale(sc, sc);
  c.textAlign = 'center';
  const size = fitFont(c, CONFIG.tekstSmrti, (view.w - 24) / 1.1, Math.min(52, view.w * 0.12), FONT_SERIF, '', 4);
  c.fillStyle = `rgba(165,22,22,${a})`; c.fillText(CONFIG.tekstSmrti, 0, size * 0.35);
  spaced(c, 0); c.restore();
  if (t > 2.2) {
    c.textAlign = 'center'; c.font = font(11, FONT_UI, '600');
    c.fillStyle = `rgba(255,255,255,${0.5 + Math.sin(t * 4) * 0.25})`;
    c.fillText('Pritisni bilo što za novi pokušaj', view.w / 2, cy + 50);
  }
}
function drawFloats(c, floats) {
  for (const f of floats) {
    c.globalAlpha = clamp(1.1 - f.t, 0, 1);
    c.font = font(f.size, FONT_UI, '900'); c.textAlign = 'center';
    c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.8)'; c.strokeText(f.text, f.x, f.y - f.t * 22);
    c.fillStyle = f.color; c.fillText(f.text, f.x, f.y - f.t * 22);
    c.globalAlpha = 1;
  }
}
// naslov faze bossa, traje 3.2 s
// Natpis pobjede: tamna traka ispod obavijesti, naslov i podnaslov okomito centrirani u njoj.
// Canvas dodaje razmak slova i iza zadnjeg slova, pa se naslov pomiče za pola razmaka udesno.
function drawWinBand(c, title, sub, a, maxSize, spacing, scale = 1, glow = false) {
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const size = fitFont(c, title, (view.w - 24) / scale, Math.min(maxSize, view.h * 0.1), FONT_SERIF, '', spacing);
  const top = view.safeTop + TOASTS_END, titleY = top + 12 + size * 0.55, subY = titleY + size * 0.55 + 12;
  c.fillStyle = `rgba(0,0,0,${0.55 * a})`; c.fillRect(0, top, view.w, subY + 14 - top);
  c.save(); c.translate(view.w / 2 + spacing / 2, titleY); c.scale(scale, scale);
  if (glow) { c.shadowColor = 'rgba(245,197,66,0.8)'; c.shadowBlur = 18; }
  c.fillStyle = `rgba(245,214,120,${a})`; c.fillText(title, 0, 0);
  c.restore(); spaced(c, 0);
  fitFont(c, sub, view.w - 24, 13, FONT_SERIF, 'italic');
  c.fillStyle = `rgba(230,220,200,${a})`; c.fillText(sub, view.w / 2, subY);
  c.textBaseline = 'alphabetic';
}
function drawBanner(c, banner) {
  const t = banner.t, a = Math.min(1, t * 2, (3.2 - t) * 2);
  c.globalAlpha = clamp(a, 0, 1);
  c.textAlign = 'center';
  fitFont(c, banner.title, view.w - 24, 22, FONT_SERIF, '', 3);
  c.fillStyle = '#efe6d2';
  c.fillText(banner.title, view.w / 2 + 1.5, view.h * 0.24);
  fitFont(c, banner.sub, view.w - 24, 12, FONT_SERIF, 'italic'); spaced(c, 0);
  c.fillStyle = '#c9b89a';
  c.fillText(banner.sub, view.w / 2, view.h * 0.24 + 22);
  c.globalAlpha = 1;
}
// otvoren za udarac: zvjezdice oko glave dok se boss oporavlja od napada
function drawDizzyStars(c, x, y, time) {
  c.fillStyle = '#ffe9a8';
  for (let i = 0; i < 3; i++) {
    const a = time * 5 + i * TAU / 3;
    const sx = x + Math.cos(a) * 13, sy = y + Math.sin(a) * 4;
    c.beginPath();
    for (let k = 0; k < 8; k++) { const rr = k % 2 ? 2 : 5, ka = k * Math.PI / 4; c.lineTo(sx + Math.cos(ka) * rr, sy + Math.sin(ka) * rr); }
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 1; c.stroke();
  }
}
// Kontrole na računalu: redak pri dnu na početku levela i popis na ekranu pauze
const CONTROLS_FAKS = [['WASD', 'kretanje'], ['E', 'kutija'], ['Klik / J', 'kucni'], ['Space', 'roll'], ['P', 'pauza'], ['M', 'zvuk']];
const CONTROLS_BORBA = [['WASD', 'kretanje'], ['Klik / J', 'napad · teško oružje: drži za jači udarac'], ['Space', 'roll'], ['E', 'kava'], ['P', 'pauza'], ['M', 'zvuk']];
const CONTROLS_HINT_TIME = 20;
// tipka kao na tipkovnici; x je lijevi rub, y sredina; vraća širinu
function drawKeycap(c, x, y, label, a) {
  c.font = font(10, FONT_UI, '800');
  const w = Math.max(20, c.measureText(label).width + 12), h = 18;
  c.fillStyle = `rgba(12,14,20,${0.9 * a})`; rrect(c, x, y - h / 2 + 2, w, h, 4); c.fill();
  c.fillStyle = `rgba(52,58,72,${a})`; rrect(c, x, y - h / 2, w, h - 2, 4); c.fill();
  c.strokeStyle = `rgba(255,255,255,${0.35 * a})`; c.lineWidth = 1; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = `rgba(255,255,255,${a})`;
  c.fillText(label, x + w / 2, y);
  c.textBaseline = 'alphabetic';
  return w;
}
const keycapWidth = (c, label) => { c.font = font(10, FONT_UI, '800'); return Math.max(20, c.measureText(label).width + 12); };
function drawControlsRow(c, items, y, a) {
  const gap = 16, inner = 6;
  c.font = font(10, FONT_UI, '600');
  const parts = items.map(([k, l]) => { const kw = keycapWidth(c, k); c.font = font(10, FONT_UI, '600'); return { k, l, kw, lw: c.measureText(l).width }; });
  const total = parts.reduce((s, p) => s + p.kw + inner + p.lw, 0) + gap * (parts.length - 1);
  const sc = Math.min(1, (view.w - 16) / total);
  c.save(); c.translate(view.w / 2, y); c.scale(sc, sc);
  let x = -total / 2;
  for (const p of parts) {
    x += drawKeycap(c, x, 0, p.k, a) + inner;
    c.font = font(10, FONT_UI, '600'); c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillStyle = `rgba(255,255,255,${0.75 * a})`; c.fillText(p.l, x, 0);
    x += p.lw + gap;
  }
  c.textBaseline = 'alphabetic';
  c.restore();
}
// pri dnu ekrana prvih CONTROLS_HINT_TIME sekundi levela, pa nestane (puni popis je na pauzi)
function drawControlsHint(c, items, t) {
  if (isTouch() || t > CONTROLS_HINT_TIME + 1.5) return;
  drawControlsRow(c, items, view.h - 14, clamp((CONTROLS_HINT_TIME + 1.5 - t) / 1.5, 0, 1));
}

class FreudLevel {
  constructor() {
    this.R = 200;                                         // polumjer arene
    this.ante = { x0: -44, x1: 44, y0: 170, y1: 440 };   // predvorje
    this.machine = { x: 0, y: 426 };                      // aparat za kavu = checkpoint
    this.spawn = { x: 0, y: 398 };
    this.msgs = CONFIG.porukeNaPodu.map((text, i) => ({ ...this.msgPos(i), text }));
    this.time = 0; this.saveT = 0;
    this.radioPending = true;
    this.lamps = Array.from({ length: 10 }, (_, i) => Math.PI / 2 + 0.45 + i * ((TAU - 0.9) / 9));
    this.reset();
  }
  msgPos(i) {
    if (i < 5) return { x: i % 2 ? 22 : -22, y: 372 - i * 36 };
    const k = i - 5, side = k % 2 ? 1 : -1, a = Math.PI / 2 + side * (0.55 + 0.35 * Math.floor(k / 2));
    return { x: Math.cos(a) * 150, y: Math.sin(a) * 150 };
  }
  reset() {
    this.player = new Hero(this, this.spawn.x, this.spawn.y);
    this.menu = null;
    Music.set(null);
    this.boss = {
      x: 0, y: -110, r: 19, hp: this.bossMaxHp, maxHp: this.bossMaxHp, trail: this.bossMaxHp, trailDelay: 0,
      phase: 1, face: Math.PI / 2, state: 'dormant', t: 0, cd: 0.6, atk: null, flash: 0,
      greed: [], greedFlag: false, recoverT: 0, want: null, wantRange: 0, last: null, counter: false,
      dmgShown: 0, dmgT: 9, alpha: 1, smokeT: 0, moving: false, walkT: 0,
      ravnoteza: TUNING.freudRavnoteza, nizovi: TUNING.freudNizovi,
    };
    this.fight = false; this.state = 'play'; this.deadT = 0; this.respawning = false;
    this.hazards = []; this.projs = []; this.parts = new Particles(); this.floats = [];
    this.shake = 0; this.slowT = 0; this.hitStop = 0; this.banner = null; this.victory = null; this.leaving = false; this.restT = 0;
    // Klara sjedi zarobljena na Freudovu kauču dok boss ne padne
    this.klara = { x: -8, y: -this.R + 24, face: Math.PI / 2, freed: false, walking: false, t: 0, shoutT: 15, lowHpSaid: false, pending: null };
  }
  klaraSay(key) {
    const v = (CONFIG.klaraPovici || {})[key];
    const text = Array.isArray(v) ? pick(v) : v;
    if (text) Toast.push(`${CONFIG.imeDjevojke}: ${text}`, '#ffb3d1', 3);
  }
  updateKlara(dt) {
    const k = this.klara, p = this.player;
    if (this.victory) {
      if (!k.freed && this.victory.t > 1.6) {
        k.freed = true;
        Sound.play('pickup');
        this.parts.burst(k.x, k.y, 30, '#c9a0ff', 160, 0.8, 3);
        this.klaraSay('pobjeda');
      }
      if (k.freed) {
        k.t += dt;
        const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
        k.face = Math.atan2(dy, dx);
        k.walking = d > 20;
        if (k.walking) { const s = Math.min(d - 20, 75 * dt); k.x += dx / d * s; k.y += dy / d * s; }
        else if (Math.random() < 3 * dt) this.addFloat((k.x + p.x) / 2 + rand(-6, 6), (k.y + p.y) / 2 - 12, '♥', '#ff5c8a', 13);
      }
      return;
    }
    if (!this.fight || !this.bossAlive() || this.state !== 'play') return;
    // poruke čekaju da nestane naslov faze, inače se preklapaju
    if (k.pending) { k.pending.t -= dt; if (k.pending.t <= 0) { this.klaraSay(k.pending.key); k.pending = null; k.shoutT = rand(10, 14); } return; }
    if (!k.lowHpSaid && p.hp > 0 && p.hp < p.maxHp * 0.35) { k.lowHpSaid = true; this.klaraSay('niskiHP'); k.shoutT = Math.max(k.shoutT, 6); return; }
    k.shoutT -= dt;
    if (k.shoutT <= 0) { k.shoutT = rand(13, 19); this.klaraSay('ostalo'); }
  }
  get bossMaxHp() { return Math.round(TUNING.bossHP * ngScale(TUNING.ngBossHP)); }

  // --- prostor ---
  clampPos(e, arenaOnly) {
    const R = this.R - e.r, a = this.ante;
    const d = Math.hypot(e.x, e.y) || 1;
    if (arenaOnly || this.fight) { if (d > R) { e.x *= R / d; e.y *= R / d; } return; }
    const inRect = e.x >= a.x0 + e.r && e.x <= a.x1 - e.r && e.y >= a.y0 && e.y <= a.y1 - e.r;
    if (d <= R || inRect) return;
    const cx = e.x * R / d, cy = e.y * R / d;
    const rx = clamp(e.x, a.x0 + e.r, a.x1 - e.r), ry = clamp(e.y, a.y0, a.y1 - e.r);
    if (Math.hypot(e.x - cx, e.y - cy) < Math.hypot(e.x - rx, e.y - ry)) { e.x = cx; e.y = cy; } else { e.x = rx; e.y = ry; }
  }
  bossAlive() { const s = this.boss.state; return s !== 'dying' && s !== 'gone'; }
  addFloat(x, y, text, color, size = 11) { this.floats.push({ x, y, text, color, size, t: 0 }); }

  // --- veza s junakom (Hero) ---
  hurtPlayer(dmg, sx, sy) {
    const p = this.player;
    if (this.victory || !p.hurt(dmg, sx, sy)) return false;
    this.shake = Math.max(this.shake, 7);
    this.parts.burst(p.x, p.y, 10, '#ff4d4d', 120, 0.4, 3);
    Sound.play('hurt');
    if (p.state === 'dead') {
      this.state = 'dead'; this.deadT = 0;
      Save.data.deaths++;
      // iz arene se ne može izaći bez nove borbe: novčići ostaju u predvorju, kraj aparata za kavu
      if (this.fight) dropCoins('freud', 0, 215); else dropCoins('freud', p.x, p.y);
      Sound.play('death');
      Music.set(null);
    }
    return true;
  }
  lockTarget() {
    const p = this.player, b = this.boss;
    if (this.fight && this.bossAlive() && Math.hypot(b.x - p.x, b.y - p.y) < 170) return b;
    return null;
  }
  heroStrike(hero, dmg) {
    const b = this.boss;
    if (!this.fight || !this.bossAlive() || !hero.inReach(b.x, b.y, b.r)) return false;
    this.damageBoss(dmg);
    return true;
  }
  // E kod aparata: odmor (puni HP, kavu) i izbornik nadogradnje
  interact() {
    const p = this.player, m = this.machine;
    if (this.fight || Math.hypot(p.x - m.x, p.y - m.y) >= 40) return false;
    p.restore();
    this.restT = 1.2;
    Sound.play('rest');
    this.parts.burst(m.x, m.y - 10, 16, '#ffd9a0', 50, 0.8, 3);
    this.menu = new RestMenu(p);
    return true;
  }
  // Kut igrača u odnosu na smjer u kojem boss gleda (0 = ispred, PI = točno iza)
  angleFromBossFront() {
    const b = this.boss, p = this.player;
    return Math.abs(angDiff(b.face, Math.atan2(p.y - b.y, p.x - b.x)));
  }
  damageBoss(dmg) {
    const b = this.boss, p = this.player;
    if (b.state === 'transition' || b.state === 'intro' || b.state === 'dormant') {
      this.parts.burst(b.x, b.y, 4, '#ffffff', 80, 0.2, 2); return;
    }
    const behind = this.angleFromBossFront() > 1.75, crit = b.state === 'broken';
    if (b.state === 'block' && !behind) {
      Sound.play('block'); this.addFloat(b.x, b.y - 26, 'BLOK', '#9cd0ff');
      p.st = Math.max(0, p.st - 12);
      const a = Math.atan2(p.y - b.y, p.x - b.x); p.kvx = Math.cos(a) * 150; p.kvy = Math.sin(a) * 150;
      b.counter = true;
      this.parts.burst((p.x + b.x) / 2, (p.y + b.y) / 2, 8, '#bfe3ff', 120, 0.25, 2);
      return;
    }
    if (crit) dmg = critDamage(this, b, dmg);
    else {
      if (behind) { dmg = Math.round(dmg * weaponClass(this).sLedja); this.addFloat(b.x, b.y - 30, 'S LEĐA!', '#ffe9a8', 10); }
      punishHold(this, b);
    }
    b.hp -= dmg; b.flash = 0.12; b.trailDelay = 0.7;
    b.dmgShown = b.dmgT < 1.5 ? b.dmgShown + dmg : dmg; b.dmgT = 0;
    Sound.play('hit');
    this.parts.burst(b.x, b.y, behind ? 14 : 8, `rgb(${PHASE[b.phase].color})`, 140, 0.35, 3);
    this.shake = Math.max(this.shake, behind ? 4 : 2.5);
    this.hitStop = Math.max(this.hitStop, behind ? 0.08 : 0.05);
    if (b.phase === 3) {
      b.greed.push(this.time); b.greed = b.greed.filter(t => t > this.time - 1.8);
      if (b.greed.length >= 3) { b.greedFlag = true; b.greed = []; }
    }
    if (b.hp <= 0) { b.hp = 0; this.killBoss(); }
    else if (b.phase === 1 && b.hp <= b.maxHp * 2 / 3) this.startTransition(2);
    else if (b.phase === 2 && b.hp <= b.maxHp / 3) this.startTransition(3);
    else if (b.phase === 3 && !b.desperate && b.hp <= b.maxHp * 0.2) { b.desperate = true; b.chain = 0; this.startAttack('nesvjesno'); }
    else if (crit) this.recover(0.5);
    else addPosture(this, b, dmg, behind);
  }

  // --- boss ---
  startFight() {
    this.fight = true;
    Music.set('boss');
    const b = this.boss; b.state = 'intro'; b.t = 0;
    this.banner = { title: PHASE_BANNER[1][0], sub: PHASE_BANNER[1][1], t: 0 };
    this.klara.pending = { key: 'start', t: 3.4 };
    Sound.play('gate'); Sound.play('roar'); this.shake = 10;
  }
  startTransition(next) {
    const b = this.boss, p = this.player;
    b.state = 'transition'; b.t = 0; b.nextPhase = next; b.atk = null; b.greedFlag = false; b.greed = [];
    Progress.add(TUNING.novciciFazaFreud);
    Sound.play('coin');
    this.addFloat(p.x, p.y - 30, `+${novcici(TUNING.novciciFazaFreud)}`, COIN_COLOR, 11);
    this.hazards = []; this.projs = [];
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < 130) { const a = Math.atan2(p.y - b.y, p.x - b.x); p.kvx = Math.cos(a) * 320; p.kvy = Math.sin(a) * 320; }
    this.shake = 12;
    this.parts.burst(b.x, b.y, 40, `rgb(${PHASE[next].color})`, 260, 0.9, 4);
    Sound.play('phase');
    this.banner = { title: PHASE_BANNER[next][0], sub: PHASE_BANNER[next][1], t: 0 };
    this.klara.pending = { key: 'faza' + next, t: 3.4 };
    if (next === 3) Music.set('boss2');
  }
  killBoss() {
    const b = this.boss;
    b.state = 'dying'; b.t = 0; b.atk = null;
    Music.set(null);
    this.hazards = []; this.projs = [];
    this.slowT = 1.4; this.shake = 14;
    this.victory = { t: 0, played: false };
    Save.data.level = 6;
    Progress.add(TUNING.novciciFreud);
    Toast.push(`+${novcici(TUNING.novciciFreud)}`, COIN_COLOR, 3);
    Sound.play('bossdie');
  }
  recover(t) {
    const b = this.boss, p = this.player;
    const next = nextInChain(b, FREUD_COMBO, Math.hypot(p.x - b.x, p.y - b.y), BOSS_PATTERNS[b.phase].gapCloser);
    if (next) { this.startAttack(next, true); return; }
    b.state = 'recover'; b.t = 0; b.recoverT = t; b.atk = null;
  }
  addHazard(h) {
    this.hazards.push(Object.assign({ t: 0, life: 0.12, dmg: 0, hit: false, lockFrac: 1, ang: this.boss.face, x: this.boss.x, y: this.boss.y }, h));
  }
  decide(d) {
    const b = this.boss, pat = BOSS_PATTERNS[b.phase];
    const pool = d > pat.farDist ? pat.far : pat.near;
    let name = weightedPick(pool);
    if (name === b.last) name = weightedPick(pool);
    rollChain(b);
    if (name === 'block') {
      b.state = 'block'; b.t = 0; b.counter = false; b.last = 'block';
      this.addFloat(b.x, b.y - 28, 'OBRANA', '#9cd0ff');
      return;
    }
    const range = BOSS_ATTACKS[name].range;
    if (range && d > range) { b.state = 'approach'; b.t = 0; b.want = name; b.wantRange = range; return; }
    this.startAttack(name);
  }
  startAttack(name, chained = false) {
    const b = this.boss, from = this.hazards.length;
    b.state = 'attack'; b.t = 0; b.last = name;
    b.atk = { name, t: 0, stage: 'wind', n: 0, hit: false, w: 0 };
    BOSS_ATTACKS[name].start(this, b, b.atk);
    applyAttackTiming(this, b, b.atk, from, chained);
  }
  runAttack(dt) {
    const b = this.boss, A = b.atk;
    A.t += dt;
    BOSS_ATTACKS[A.name].update(this, b, A, dt);
  }
  // Boss prati igrača tijekom prvog dijela wind-upa, zatim se smjer zaključa
  trackPlayer(A, frac, dt) {
    const b = this.boss, p = this.player;
    if (A.t < A.w * frac) b.face = turnToward(b.face, Math.atan2(p.y - b.y, p.x - b.x), TUNING.bossNisanjenje * dt);
  }
  stepBoss(speed, dt) { const b = this.boss; b.x += Math.cos(b.face) * speed * dt; b.y += Math.sin(b.face) * speed * dt; }
  updateBoss(dt) {
    const b = this.boss, p = this.player;
    b.flash = Math.max(0, b.flash - dt);
    b.dmgT += dt;
    if (b.trailDelay > 0) b.trailDelay -= dt;
    else if (b.trail > b.hp) b.trail = Math.max(b.hp, b.trail - b.maxHp * 0.35 * dt);
    b.smokeT -= dt;
    if (b.smokeT <= 0 && this.bossAlive()) {
      b.smokeT = 0.18;
      const side = Math.cos(b.face) >= 0 ? 1 : -1, back = dirFromAngle(b.face) === 'up';
      const tx = b.x + (back ? 0 : 7 * side), ty = b.y - (back ? 26 : 18);
      this.parts.add(tx, ty, rand(-8, 8), rand(-25, -12), 1.2, 'rgba(200,200,210,0.35)', 3, 0.5);
    }
    if (!this.fight) return;
    b.t += dt;
    updatePosture(b, dt);
    const ph = PHASE[b.phase];
    const spd = ph.speed * TUNING.bossBrzinaKretanja;
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const step = s => { b.x += Math.cos(b.face) * s * dt; b.y += Math.sin(b.face) * s * dt; };
    switch (b.state) {
      case 'intro':
        b.face = turnToward(b.face, toP, 3 * dt);
        if (b.t > 1.3) { b.state = 'idle'; b.t = 0; b.cd = 0.4; }
        break;
      case 'idle':
        b.face = turnToward(b.face, toP, TUNING.bossOkretanje * dt);
        if (b.phase === 3 && b.greedFlag) { this.startAttack('shame'); break; }
        b.cd -= dt;
        if (d > 70) step(spd * 0.5);
        if (b.cd <= 0) this.decide(d);
        break;
      case 'approach':
        b.face = turnToward(b.face, toP, TUNING.bossOkretanje * 1.5 * dt);
        if (b.phase === 3 && b.greedFlag) { this.startAttack('shame'); break; }
        step(spd);
        if (d <= b.wantRange) this.startAttack(b.want);
        else if (b.t > 2.0) this.startAttack(BOSS_PATTERNS[b.phase].gapCloser);
        break;
      case 'attack':
        this.runAttack(dt);
        break;
      case 'recover':
        if (b.phase === 3 && b.greedFlag) { this.startAttack('shame'); break; }
        if (b.t >= b.recoverT) { b.state = 'idle'; b.t = 0; b.cd = rand(ph.cd[0], ph.cd[1]); }
        break;
      case 'block':
        b.face = turnToward(b.face, toP, TUNING.bossOkretanjeBlok * dt);
        if (b.counter) { b.counter = false; this.startAttack('riposte'); }
        else if (b.t > 1.5) this.recover(0.25);
        break;
      case 'broken':
        if (b.t >= TUNING.slomTraje) { b.chain = 0; this.recover(0.2); }
        break;
      case 'transition':
        if (b.t >= 0.9 && b.phase !== b.nextPhase) { b.phase = b.nextPhase; b.r = b.phase === 3 ? 23 : 20; }
        if (b.t >= 1.8) { b.state = 'idle'; b.t = 0; b.cd = 0.5; }
        break;
      case 'dying':
        b.alpha = Math.max(0, 1 - b.t / 2);
        if (Math.random() < 42 * dt) this.parts.add(b.x + rand(-15, 15), b.y + rand(-15, 15), rand(-20, 20), rand(-60, -20), 1.2, pick(['#f5c542', '#ffffff', '#2a2230']), 3, 0.5);
        if (b.t > 2) b.state = 'gone';
        break;
    }
    if (this.bossAlive()) this.clampPos(b, true);
  }
  updateHazards(dt) {
    for (const h of this.hazards) {
      h.t += dt;
      if (h.track && h.t < h.warn * h.lockFrac) { h.x = h.track.x; h.y = h.track.y; h.ang = h.track.face + (h.angOff || 0); }
      if (h.t >= h.warn && h.dmg > 0 && !h.hit && hazardHits(h, this.player)) {
        // roll kroz udarac ga potroši: i-frameovi koji isteknu dok bljesak još traje ne smiju dati štetu
        if (this.player.isIframe() || this.hurtPlayer(h.dmg, h.x, h.y)) h.hit = true;
      }
    }
    this.hazards = this.hazards.filter(h => h.t <= h.warn + h.life);
    for (const pr of this.projs) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      if (Math.hypot(pr.x - this.player.x, pr.y - this.player.y) < pr.r + this.player.r * 0.7 && this.hurtPlayer(pr.dmg, pr.x, pr.y)) pr.life = 0;
      if (Math.hypot(pr.x, pr.y) > this.R + 10) pr.life = 0;
    }
    this.projs = this.projs.filter(pr => pr.life > 0);
  }

  separate(o) {
    const p = this.player;
    const d = Math.hypot(p.x - o.x, p.y - o.y), m = p.r + o.r;
    if (d < m && d > 0.01) { p.x = o.x + (p.x - o.x) / d * m; p.y = o.y + (p.y - o.y) / d * m; this.clampPos(p); }
  }
  update(dtRaw) {
    this.time += dtRaw;
    if (this.radioPending && this.time > 0.6) { this.radioPending = false; radio('boss'); return; }
    // izbornik kod aparata zaustavlja svijet dok je otvoren (i skriva kontrole na dodir)
    document.body.classList.toggle('menu', !!this.menu);
    if (this.menu) { this.menu.update(dtRaw); if (this.menu.closed) this.menu = null; return; }
    let dt = dtRaw;
    if (this.slowT > 0) { this.slowT -= dtRaw; dt *= 0.35; }
    // hit-stop: svijet na trenutak stane kad udarac sjedne (ulaz se i dalje bufferira)
    if (this.hitStop > 0) { this.hitStop -= dtRaw; dt = 0; }
    if (this.state === 'play' && !this.victory) {
      Save.data.time += dtRaw;
      this.saveT += dtRaw;
      if (this.saveT > 5) { this.saveT = 0; Save.write(); }
    }
    this.parts.update(dt);
    this.floats.forEach(f => (f.t += dtRaw)); this.floats = this.floats.filter(f => f.t < 1.1);
    if (this.banner) { this.banner.t += dtRaw; if (this.banner.t > 3.2) this.banner = null; }
    this.shake = Math.max(0, this.shake - dtRaw * 30);
    this.restT = Math.max(0, this.restT - dtRaw);

    if (this.state === 'dead') {
      this.deadT += dtRaw;
      this.updateHazards(dt);
      if (!this.respawning && ((this.deadT > 2.2 && Input.pressed.has('any')) || this.deadT > 7)) {
        this.respawning = true;
        Fade.start(() => this.reset(), 2);
      }
      return;
    }
    this.player.update(dt);
    tryPickupDrop('freud', this.player);
    if (!this.fight && !this.victory && this.player.y < 182) this.startFight();
    const bx0 = this.boss.x, by0 = this.boss.y;
    this.updateBoss(dt);
    this.boss.moving = Math.hypot(this.boss.x - bx0, this.boss.y - by0) > 0.01;
    if (this.boss.moving) this.boss.walkT += dt;
    this.updateHazards(dt);
    // tijela se ne preklapaju, osim dok roll ima i-frameove: tako se prolazi bossu iza leđa
    const p = this.player, b = this.boss;
    if (!p.isIframe()) {
      if (this.bossAlive()) this.separate(b);
    }
    if (this.victory) this.victory.t += dtRaw;
    this.updateKlara(dtRaw);
    if (this.victory) {
      if (!this.victory.played && this.victory.t > 1.3) { this.victory.played = true; Sound.play('victory'); }
      // dovoljno dugo da Klara dotrči do Marina prije čestitke
      if (!this.leaving && (this.victory.t > 8 || (this.victory.t > 4.5 && Input.pressed.has('any')))) {
        this.leaving = true;
        Fade.start(() => setScene(new EndingScene()), 1.2);
      }
    }
  }

  // --- crtanje ---
  draw(c) {
    const p = this.player, b = this.boss;
    const availH = view.h - controlsInset();
    let fx = p.x, fy = p.y;
    if (this.fight && this.bossAlive()) {
      this.camK = bossCamK(this.camK, b, p);
      fx += (b.x - p.x) * this.camK; fy += (b.y - p.y) * this.camK;
    } else if (this.klara.freed) {
      fx = (p.x + this.klara.x) / 2; fy = (p.y + this.klara.y) / 2;
    }
    const Z = cameraZoom(this, p, this.fight && this.bossAlive() ? b : null, availH);
    const cx = Math.round(cameraX(fx, null, Z) + rand(-1, 1) * this.shake), cy = Math.round(fy - availH / Z / 2 + rand(-1, 1) * this.shake);

    c.fillStyle = '#050407'; c.fillRect(0, 0, view.w, view.h);
    c.save(); c.scale(Z, Z); c.translate(-cx, -cy);
    c.imageSmoothingEnabled = false;
    this.drawArena(c);
    for (const h of this.hazards) drawHazard(c, h);
    for (const pr of this.projs) {
      c.fillStyle = 'rgba(74,163,255,0.25)'; circle(c, pr.x, pr.y, pr.r + 4);
      c.drawImage(SPR.freudProj[Math.floor(this.time * 8) % 2 ? 'b' : 'a'], Math.round(pr.x - 6), Math.round(pr.y - 6));
    }
    drawDrop(c, 'freud', this.time);
    const k = this.klara;
    if (k.freed) drawCharacter(c, SPR.klara, k.x, k.y, k.face, { frame: walkFrame(k.t, k.walking) });
    // Freud i Marin po dubini, kao likovi u Levelu 1
    const bossBehind = b.y <= p.y;
    if (b.state !== 'gone' && bossBehind) this.drawBoss(c, b);
    if (p.state !== 'dead' || this.deadT < 0.4) p.draw(c);
    if (b.state !== 'gone' && !bossBehind) this.drawBoss(c, b);
    this.parts.draw(c);
    drawFloats(c, this.floats);
    c.restore();

    const vg = c.createRadialGradient(view.w / 2, availH / 2, 80, view.w / 2, availH / 2, Math.max(view.w, view.h) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = vg; c.fillRect(0, 0, view.w, view.h);

    this.drawHUD(c);
    this.drawOverlays(c);
    if (this.menu) this.menu.draw(c);
  }
  drawArena(c) {
    const R = this.R, a = this.ante, gapA = Math.asin(44 / R), A = SPR.arena;
    // pločica 20x20; rub tepiha se okreće samo za 90° pa pikseli ostaju oštri
    const tile = (img, x, y, quarter = 0) => {
      if (!quarter) { c.drawImage(img, x, y); return; }
      c.save(); c.translate(x + 10, y + 10); c.rotate(quarter * Math.PI / 2); c.drawImage(img, -10, -10); c.restore();
    };
    const ab = (x, y) => ((x + y) / 20) & 1;
    // police s knjigama iza ruba arene, uspravne (3/4 pogled, ništa se ne rotira)
    for (let i = 0; i < 24; i++) {
      const ang = i / 24 * TAU;
      if (Math.abs(angDiff(ang, Math.PI / 2)) < 0.45) continue;
      drawProp(c, 'BOOKCASE', 'img', Math.cos(ang) * (R + 22), Math.sin(ang) * (R + 22) + 14);
    }
    // predvorje: kameni pod i zidovi (crta se prije arene da pod arene prekrije spoj)
    c.save(); c.beginPath(); c.rect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0); c.clip();
    for (let y = 160; y < a.y1; y += 20) for (let x = -60; x < 60; x += 20) tile(ab(x, y) ? A.stoneB : A.stoneA, x, y);
    c.restore();
    for (let y = 180; y <= a.y1; y += 20) { tile(A.wallTop, a.x0 - 20, y); tile(A.wallTop, a.x1, y); }
    for (let x = a.x0; x < a.x1; x += 20) tile(A.wallTop, x, a.y1);
    // pod arene i pravokutni tepih u sredini okrugle sobe
    c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip();
    for (let y = -R; y < R; y += 20) for (let x = -R; x < R; x += 20) tile(ab(x, y) ? A.floorB : A.floorA, x, y);
    const rx0 = -120, rx1 = 120, ry0 = -100, ry1 = 100;
    for (let y = ry0; y < ry1; y += 20) for (let x = rx0; x < rx1; x += 20) {
      if (y === ry0) tile(A.rugEdge, x, y, 0);
      else if (y === ry1 - 20) tile(A.rugEdge, x, y, 2);
      else if (x === rx0) tile(A.rugEdge, x, y, 3);
      else if (x === rx1 - 20) tile(A.rugEdge, x, y, 1);
      else tile(ab(x, y) ? A.rugB : A.rugA, x, y);
    }
    // sanjivi ljubičasti rub "nesvjesnog"
    const eg = c.createRadialGradient(0, 0, R * 0.6, 0, 0, R);
    eg.addColorStop(0, 'rgba(40,18,60,0)'); eg.addColorStop(1, 'rgba(40,18,60,0.5)');
    c.fillStyle = eg; c.fillRect(-R, -R, R * 2, R * 2);
    c.restore();
    // Freudov kauč na kojem sjedi Klara
    drawProp(c, 'COUCH', 'img', 0, -R + 40);
    // Klara zarobljena u mjehuru nesvjesnog dok se ne pobijedi boss
    const k = this.klara;
    if (!k.freed) {
      drawCharacter(c, SPR.klara, k.x, k.y, Math.PI / 2);
      // mjehur je centriran na tijelo, ne na stopala
      const pulse = 1 + Math.sin(this.time * 2.5) * 0.04, by = k.y - 7;
      const bg = c.createRadialGradient(k.x, by, 4, k.x, by, 22 * pulse);
      bg.addColorStop(0, 'rgba(170,120,255,0.05)'); bg.addColorStop(0.8, 'rgba(170,120,255,0.22)'); bg.addColorStop(1, 'rgba(210,180,255,0.55)');
      c.fillStyle = bg; c.beginPath(); c.arc(k.x, by, 22 * pulse, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(220,200,255,0.5)'; c.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const a = this.time * 1.4 + i * TAU / 3;
        c.beginPath(); c.arc(k.x, by, 16 * pulse, a, a + 1.1); c.stroke();
      }
      c.font = font(8, FONT_UI, '800'); c.textAlign = 'center'; c.fillStyle = 'rgba(255,179,209,0.9)';
      c.fillText(CONFIG.imeDjevojke.toUpperCase(), k.x, by - 25);
    }
    // fotelja (Freud sjedi prije borbe)
    if (this.boss.state === 'dormant') drawProp(c, 'ARMCHAIR', 'img', 0, -102);
    // rub arene s otvorom prema predvorju
    c.strokeStyle = '#2a2234'; c.lineWidth = 6;
    c.beginPath(); c.arc(0, 0, R, Math.PI / 2 + gapA, Math.PI / 2 - gapA + TAU); c.stroke();
    // lampe uz rub; sjaj oko sjenila je efekt i ostaje vektorski
    for (const ang of this.lamps) {
      const lx = Math.round(Math.cos(ang) * (R - 16)), ly = Math.round(Math.sin(ang) * (R - 16));
      drawProp(c, 'LAMP', 'img', lx, ly + 14);
      const fl = 0.75 + Math.sin(this.time * 9 + ang * 7) * 0.1 + Math.random() * 0.08;
      const lg = c.createRadialGradient(lx, ly - 11, 1, lx, ly - 11, 40);
      lg.addColorStop(0, `rgba(255,190,110,${0.32 * fl})`); lg.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = lg; c.beginPath(); c.arc(lx, ly - 11, 40, 0, TAU); c.fill();
    }
    // aparat za kavu uz donji zid predvorja
    const m = this.machine;
    if (this.restT > 0) { c.fillStyle = `rgba(255,200,120,${this.restT * 0.3})`; circle(c, m.x, m.y - 6, 40); }
    drawProp(c, 'COFFEE_MACHINE', 'img', m.x, a.y1);
    // poruke na podu
    for (const msg of this.msgs) {
      const pulse = 0.35 + Math.sin(this.time * 3 + msg.x) * 0.15;
      const g = c.createRadialGradient(msg.x, msg.y, 0, msg.x, msg.y, 11);
      g.addColorStop(0, `rgba(255,170,80,${pulse})`); g.addColorStop(1, 'rgba(255,170,80,0)');
      c.fillStyle = g; c.beginPath(); c.arc(msg.x, msg.y, 11, 0, TAU); c.fill();
      drawProp(c, 'FLOOR_MESSAGE', Math.floor(this.time * 2 + msg.x) % 2 ? 'b' : 'a', msg.x, msg.y + 4);
    }
    // magla na ulazu u arenu
    const gy = Math.round(Math.sqrt(R * R - 44 * 44) - 4);
    if (!this.fight) {
      c.save(); c.globalAlpha = 0.85;
      drawProp(c, 'FOG_GATE', Math.floor(this.time * 4) % 2 ? 'b' : 'a', 0, gy + 6);
      c.restore();
    } else if (this.bossAlive()) {
      c.fillStyle = `rgba(255,80,60,${0.25 + Math.sin(this.time * 6) * 0.08})`;
      c.fillRect(-44, gy - 2, 88, 5);
    }
  }
  // sličica iz Fableova seta prema stanju: zamah je telegraf, udarac je trenutak štete
  bossFrame(b) {
    const A = b.atk;
    if (b.state === 'broken') return 'kneel';
    if (b.state === 'attack' && A) return A.name === 'pillars' || A.stage === 'wind' ? 'windup' : 'strike';
    if (b.state === 'block' || b.state === 'transition') return 'windup';
    if (b.state === 'dying') return 'strike';
    if (b.moving) return ['walkA', 'stand', 'walkB', 'stand'][Math.floor(b.walkT / 0.14) % 4];
    return 'stand';
  }
  drawBoss(c, b) {
    const col = PHASE[b.phase].color;
    const winding = b.state === 'attack' && b.atk && b.atk.stage === 'wind';
    const recovering = b.state === 'recover';
    const jx = winding ? Math.round(rand(-1, 1)) : 0;
    // stopala su 10 px ispod središta kolizije, glava oko 22 px iznad
    const feetY = b.y + 10, headY = b.y - 22, bodyY = b.y - 8;
    c.save();
    c.globalAlpha = b.alpha;
    // aura (efekt, ostaje vektorski)
    const auraA = b.state === 'dormant' ? 0.15 : winding ? 0.55 + Math.sin(this.time * 30) * 0.15 : 0.3;
    const auraCol = recovering ? '170,170,180' : col;
    const ag = c.createRadialGradient(b.x, bodyY, b.r * 0.5, b.x, bodyY, b.r * 2.3);
    ag.addColorStop(0, `rgba(${auraCol},${auraA})`); ag.addColorStop(1, `rgba(${auraCol},0)`);
    c.fillStyle = ag; c.beginPath(); c.arc(b.x, bodyY, b.r * 2.3, 0, TAU); c.fill();
    shadow(c, b.x, feetY - 3, 13, 4);
    const img = (b.flash > 0 ? SPR.freud[b.phase].flash : SPR.freud[b.phase].normal)[dirFromAngle(b.face)][this.bossFrame(b)];
    c.imageSmoothingEnabled = false;
    c.drawImage(img, Math.round(b.x - img.width / 2) + jx, Math.round(feetY - img.height));
    if (b.phase === 3) { c.strokeStyle = `rgba(245,197,66,${0.6 + Math.sin(this.time * 4) * 0.2})`; c.lineWidth = 2; c.beginPath(); c.ellipse(b.x, headY - 14, 10, 3, 0, 0, TAU); c.stroke(); }
    if (b.state === 'block') {
      c.strokeStyle = 'rgba(156,208,255,0.9)'; c.lineWidth = 4;
      c.beginPath(); c.arc(b.x, bodyY, b.r + 7, b.face - 1.2, b.face + 1.2); c.stroke();
    }
    c.restore();
    if (recovering || b.state === 'broken') drawDizzyStars(c, b.x, headY - 12, this.time);
  }
  drawHUD(c) {
    const p = this.player, b = this.boss;
    drawHeroHUD(c, p);
    if (this.fight && b.state !== 'gone' && b.state !== 'dying') {
      drawBossBar(c, 'Freud, Gospodar Nesvjesnog', `Faza ${b.phase} · ${PHASE[b.phase].name}`, PHASE[b.phase].color, b, [1 / 3, 2 / 3]);
    }
    // poruka na podu / interakcija
    const near = this.msgs.find(m => Math.hypot(m.x - p.x, m.y - p.y) < 14);
    const atMachine = !this.fight && Math.hypot(p.x - this.machine.x, p.y - this.machine.y) < 40;
    const by2 = combatUiBottom() - (this.fight ? 52 : 20);
    if (near && this.state === 'play') {
      const W = Math.min(view.w - 30, 420);
      c.font = font(13, FONT_SERIF, 'italic');
      const lines = wrapText(c, near.text, W - 20);
      const H = 30 + lines.length * 17, top = by2 + 4 - H;
      c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(view.w / 2 - W / 2, top, W, H);
      c.strokeStyle = 'rgba(255,190,110,0.35)'; c.lineWidth = 1; c.strokeRect(view.w / 2 - W / 2 + 0.5, top + 0.5, W - 1, H - 1);
      c.textAlign = 'center'; c.font = font(9, FONT_SERIF); c.fillStyle = 'rgba(255,220,170,0.7)';
      c.fillText('PORUKA NA PODU', view.w / 2, top + 14);
      c.font = font(13, FONT_SERIF, 'italic'); c.fillStyle = '#f3e6d0';
      lines.forEach((ln, i) => c.fillText(ln, view.w / 2, top + 32 + i * 17));
    } else if (atMachine && this.state === 'play') {
      c.textAlign = 'center'; c.font = font(12, FONT_UI, '700'); c.fillStyle = '#ffd9a0';
      c.fillText(isTouch() ? 'KAVA: odmor i nadogradnja' : 'E: odmor i nadogradnja (checkpoint)', view.w / 2, by2);
    }
    drawControlsHint(c, CONTROLS_BORBA, this.time);
  }
  drawOverlays(c) {
    // naslovi faza
    if (this.banner && this.state === 'play' && !this.victory) drawBanner(c, this.banner);
    // smrt
    if (this.state === 'dead') drawDeathOverlay(c, this.deadT);
    // pobjeda
    if (this.victory && this.victory.t > 1.0) {
      const t = this.victory.t - 1.0;
      drawWinBand(c, 'VICTORY', `Ispit položen. ${CONFIG.imeDjevojke} je slobodna!`, clamp(t / 0.8, 0, 1), Math.min(50, view.w * 0.12), 6, 1 + Math.min(t, 6) * 0.012, true);
    }
  }
}

/* =====================================================================
   13) GLAVNA PETLJA: fiksni logički korak (120 Hz), crtanje svaki frame
   ===================================================================== */
// 120 Hz umjesto 60: na 90/120/144 Hz ekranima kretanje je ravnomjernije, a logika je jeftina
const STEP = 1 / 120;
const MAX_STEPS = 24;
let acc = 0, last = 0;

function update(dt) {
  if (Pause.on) {
    if (['confirm', 'tap', 'act', 'attack'].some(a => Input.pressed.has(a))) setPaused(false);
    return;
  }
  Fade.update(dt);
  if (Fade.dir === 1) return;
  // obavijesti čekaju dok je radio otvoren, inače bi istekle ispod njega
  if (Dialog.active) { Dialog.update(dt); return; }
  Toast.update(dt);
  scene.update(dt);
}
function drawPause(c) {
  c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(0, 0, view.w, view.h);
  // na računalu ispod naslova ide popis kontrola: tipke desno poravnate, opis lijevo od sredine
  const items = isTouch() ? [] : scene instanceof Level1 ? CONTROLS_FAKS : CONTROLS_BORBA, rowH = 26;
  const block = 64 + items.length * rowH;
  const cy = items.length ? Math.max(view.safeTop + 50, (view.h - block) / 2 + 24) : (view.h - controlsInset()) * 0.42;
  c.textAlign = 'center';
  fitFont(c, 'PAUZA', view.w - 40, 34, FONT_UI, '900', 6);
  c.fillStyle = '#fff'; c.fillText('PAUZA', view.w / 2 + 3, cy);
  spaced(c, 0);
  c.font = font(12, FONT_UI, '600'); c.fillStyle = 'rgba(255,255,255,0.7)';
  c.fillText(isTouch() ? 'Tapni za nastavak' : 'Enter, klik ili P za nastavak', view.w / 2, cy + 30);
  items.forEach(([k, l], i) => {
    const y = cy + 64 + i * rowH, kw = keycapWidth(c, k);
    drawKeycap(c, view.w / 2 - 8 - kw, y, k, 1);
    c.font = font(12, FONT_UI, '600'); c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillText(l, view.w / 2 + 8, y);
    c.textBaseline = 'alphabetic';
  });
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = view.dpr * view.scale;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  scene.draw(ctx);
  if (!Dialog.cur) Toast.draw(ctx);
  Dialog.draw(ctx);
  Fade.draw(ctx);
  if (Pause.on) drawPause(ctx);
}
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < MAX_STEPS) {
    update(STEP);
    acc -= STEP; steps++;
    Input.pressed.clear(); Input.taps.length = 0;   // akcije se troše tek kad ih logika obradi
  }
  if (steps === MAX_STEPS) acc = 0;
  render();
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  // zvuk i glazba ne sviraju dok je igra u pozadini (zaključan mobitel, druga aplikacija)
  if (!document.hidden) { last = performance.now(); acc = 0; if (Sound.ctx) Sound.ctx.resume().catch(() => {}); }
  else { Save.write(); setPaused(true); if (Sound.ctx) Sound.ctx.suspend().catch(() => {}); }
});

function boot() {
  Save.load();
  Sound.muted = !!Save.data.muted;
  updateMuteBtn();
  resize();
  buildSprites();
  setScene(new TitleScene());
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
}
// tek kad se učitaju sve skripte, i leveli iz zasebnih fajlova
window.addEventListener('DOMContentLoaded', boot);
// service worker omogućuje instalaciju na početni zaslon i igranje bez interneta
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
