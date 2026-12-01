'use strict';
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
  // lijevi klik mišem u levelu je napad, desni jaki napad (držanje = nabijeni); u izborniku, dijalogu i pauzi ostaje klik
  const mouseAct = e.pointerType === 'mouse' && { 0: 'attack', 2: 'heavy' }[e.button];
  if (mouseAct && isLevel(scene) && !scene.menu && !Pause.on && !Dialog.cur) {
    Input.pressed.add(mouseAct); Input.held.add(mouseAct);
  }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('pointerup', e => {
  const mouseAct = e.pointerType === 'mouse' && { 0: 'attack', 2: 'heavy' }[e.button];
  if (mouseAct) Input.held.delete(mouseAct);
});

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

