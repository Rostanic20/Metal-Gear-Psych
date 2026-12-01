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

