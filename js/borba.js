'use strict';
function weightedPick(weights) {
  const entries = Object.entries(weights);
  let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of entries) if ((r -= w) <= 0) return k;
  return entries[0][0];
}

const bossWind = s => s / TUNING.bossBrzinaNapada;
const bossDmg = x => x * TUNING.bossSteta * ngScale(TUNING.ngBossSteta);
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
const FOG_SHADES = ['#6e72a4', '#9aa0cc', '#c9cdee', '#e9ecff'];
function drawFogWall(c, x, y, w, h, t) {
  const cols = w / 2, rows = h / 2;
  c.save();
  c.globalAlpha = 0.2; c.fillStyle = FOG_SHADES[2]; c.fillRect(x + 4, y + h * 0.3, w - 8, h * 0.6);
  for (let i = 0; i < cols; i++) {
    const side = Math.min(1, Math.min(i + 1, cols - i) / 4);
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1), body = Math.min(1, v * 2.2) * Math.min(1, (1 - v) * 4 + 0.15);
      const n = 0.72 + 0.25 * Math.sin(i * 0.55 + t * 1.1 + Math.sin(j * 0.35 + t * 0.7) * 2)
        + 0.2 * Math.sin(j * 0.9 + t * 2.4 - i * 0.3);
      const a = n * side * body;
      if (a < 0.12) continue;
      c.globalAlpha = Math.min(0.9, a);
      c.fillStyle = FOG_SHADES[Math.min(3, Math.floor(a * 4))];
      c.fillRect(x + i * 2, y + j * 2, 2, 2);
    }
  }
  c.restore();
}
// Kontrole na računalu: redak pri dnu na početku levela i popis na ekranu pauze
const CONTROLS_FAKS = [['WASD', 'kretanje'], ['E', 'kutija'], ['Klik / J', 'kucni'], ['Space', 'roll'], ['P', 'pauza'], ['M', 'zvuk']];
const CONTROLS_BORBA = [['WASD', 'kretanje'], ['Klik / J', 'napad'], ['Desni klik / K', 'jaki napad · drži za nabijeni'], ['Space', 'roll'], ['E', 'kava'], ['P', 'pauza'], ['M', 'zvuk']];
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
