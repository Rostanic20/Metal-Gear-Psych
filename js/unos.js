'use strict';
const Input = {
  keys: new Set(),
  pressed: new Set(),   // akcije od zadnjeg logičkog koraka, ne od zadnjeg framea
  held: new Set(),
  taps: [],             // u logičkim koordinatama
  stick: { x: 0, y: 0, active: false },
};
const KEYMAP = {
  KeyJ: 'attack', KeyK: 'heavy', Space: 'roll', KeyE: 'act', Enter: 'confirm',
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

const Pause = { on: false, sel: 0 };
function setPaused(on) {
  Input.keys.clear(); Input.pressed.clear(); Input.held.clear(); Input.taps.length = 0; resetStick();
  if (on && !isLevel(scene)) on = false;
  if (Pause.on === on) return;
  Pause.on = on; Pause.sel = 0;
  // kontrole na dodir bi inače prekrile gumbe pauze i pojele dodire
  document.body.classList.toggle('paused', on);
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
  try { stickZone.setPointerCapture(e.pointerId); } catch (err) {}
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

document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());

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

const MOUSE_ACTIONS = { 0: 'attack', 2: 'heavy' };
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); Sound.init();
  const r = canvas.getBoundingClientRect();
  Input.taps.push({ x: (e.clientX - r.left) / view.scale, y: (e.clientY - r.top) / view.scale });
  Input.pressed.add('tap'); Input.pressed.add('any');
  // u izborniku, dijalogu i pauzi klik ostaje klik
  const act = e.pointerType === 'mouse' && MOUSE_ACTIONS[e.button];
  if (act && isLevel(scene) && !scene.menu && !Pause.on && !Dialog.cur) { Input.pressed.add(act); Input.held.add(act); }
});
window.addEventListener('pointerup', e => {
  const act = e.pointerType === 'mouse' && MOUSE_ACTIONS[e.button];
  if (act) Input.held.delete(act);
});
