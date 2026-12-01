'use strict';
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

