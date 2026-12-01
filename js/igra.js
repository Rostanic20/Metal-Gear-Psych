'use strict';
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
