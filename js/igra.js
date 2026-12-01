'use strict';
// fiksni logički korak od 120 Hz umjesto 60: na 90/120/144 Hz ekranima kretanje je ravnomjernije, a logika je jeftina
const STEP = 1 / 120;
const MAX_STEPS = 24;
let acc = 0, last = 0;

function update(dt) {
  if (Pause.on) { updatePause(); return; }
  Fade.update(dt);
  if (Fade.dir === 1) return;
  // obavijesti čekaju dok je radio otvoren, inače bi istekle ispod njega
  if (Dialog.active) { Dialog.update(dt); return; }
  Toast.update(dt);
  scene.update(dt);
}
// na računalu ispod gumba ide popis kontrola; visina ekrana je uvijek 360 jedinica, pa sve mora stati u to
function pauseLayout() {
  const items = isTouch() ? [] : scene instanceof Level1 ? CONTROLS_FAKS : CONTROLS_BORBA, rowH = 22, bh = 34, gap = 8;
  const height = 40 + 2 * bh + gap + (items.length ? 30 + (items.length - 1) * rowH : 0);
  const cy = items.length ? Math.max(view.safeTop + 44, (view.h - height) / 2 + 10) : (view.h - controlsInset()) * 0.4;
  const w = Math.min(220, view.w - 60), x = (view.w - w) / 2, by = cy + 40;
  return {
    items, rowH, cy, listY: by + 2 * bh + gap + 30,
    buttons: [{ x, y: by, w, h: bh, label: 'NASTAVI', act: 'resume' }, { x, y: by + bh + gap, w, h: bh, label: 'GLAVNI IZBORNIK', act: 'title' }],
  };
}
// klik ili dodir izvan gumba nastavlja igru, kao prije
function updatePause() {
  const { buttons } = pauseLayout();
  if (Input.pressed.has('up') || Input.pressed.has('down')) { Pause.sel = 1 - Pause.sel; Sound.play('select'); }
  const tap = Input.taps[0];
  if (tap) { const b = buttons.find(b => hit(b, tap)); choosePause(b ? b.act : 'resume'); return; }
  if (['confirm', 'act', 'attack'].some(a => Input.pressed.has(a))) choosePause(buttons[Pause.sel].act);
}
function choosePause(act) {
  Sound.play('select');
  if (act !== 'title') { setPaused(false); return; }
  if (scene.saveProgress) scene.saveProgress();
  setPaused(false);
  Music.set(null);
  Fade.start(() => setScene(new TitleScene()));
}
function drawPause(c) {
  c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(0, 0, view.w, view.h);
  const { items, rowH, cy, listY, buttons } = pauseLayout();
  c.textAlign = 'center';
  fitFont(c, 'PAUZA', view.w - 40, 34, FONT_UI, '900', 6);
  c.fillStyle = '#fff'; c.fillText('PAUZA', view.w / 2 + 3, cy);
  spaced(c, 0);
  if (!isTouch()) {
    c.font = font(11, FONT_UI, '600'); c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fillText('P ili Esc za nastavak', view.w / 2, cy + 22);
  }
  buttons.forEach((b, i) => drawMenuButton(c, b, i === Pause.sel));
  items.forEach(([k, l], i) => {
    const y = listY + i * rowH, kw = keycapWidth(c, k);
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
  if (!Dialog.cur && !Pause.on) Toast.draw(ctx);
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
// tek kad se učitaju sve skripte
window.addEventListener('DOMContentLoaded', boot);
// service worker omogućuje instalaciju na početni zaslon i igranje bez interneta
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
