'use strict';
function shadow(c, x, y, rx, ry) {
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(x, y + 3, rx, ry, 0, 0, TAU); c.fill();
}

// Sličice su tekstualne mreže u js/art/: jedno slovo = jedna uloga boje iz palete, '.' = prozirno.
// Uloge za likove: I obrub kose, h kosa, H sjena kose, s koža, S sjena kože, o obrub kože, e oči,
// c odjeća, C sjena odjeće, k obrub odjeće, x/X dodatak, p/P/q hlače ili noge, b/B obuća, w košulja,
// y papir, g naočale. Desno je zrcalo lijevog.
const SPR_W = 16, SPR_H = 24;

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
function gridFrames(P, w, white) {
  const pal = hexPal(P.palette), out = {};
  for (const [f, rows] of Object.entries(P)) if (Array.isArray(rows)) out[f] = gridToCanvas(rows, pal, white, w);
  return out;
}
// sličice koje gledaju lijevo; desno je zrcalo
function sideFrames(P, w) {
  const mirrored = set => Object.fromEntries(Object.entries(set).map(([k, cv]) => [k, mirrorCanvas(cv)]));
  const normal = gridFrames(P, w, false), flash = gridFrames(P, w, true);
  return { normal: { left: normal, right: mirrored(normal) }, flash: { left: flash, right: mirrored(flash) } };
}
const phaseHex = rgb => '#' + rgb.split(',').map(n => (+n).toString(16).padStart(2, '0')).join('');

const SPR = { marin: null, klara: null, prof: [], roll: null, freud: {}, pegla: {}, weapons: {} };
function buildSprites() {
  const marinPal = makePalette({ hair: '#3b2618', skin: '#e9c19c', cloth: '#3f8a5c', pants: '#4e6496', shoes: '#5a3e30', accent: '#8a4632' });
  SPR.marin = buildDirSet(MARIN, marinPal, 16);
  SPR.marinAttack = buildDirSet(MARIN_ATTACK, marinPal, 16);
  SPR.klara = buildDirSet(KLARA, makePalette({ hair: '#5e3b22', skin: '#f0c8a8', cloth: '#b04a7a', pants: '#f0c8a8', shoes: '#d9557f', accent: '#ff9fc4' }), 16);
  SPR.prof = GUARD_LOOK.map(l => buildDirSet(ASSISTANT, makePalette({ hair: l.hair, skin: l.skin, cloth: l.color, pants: '#3a3f4a', shoes: '#1f1f24', accent: '#8a2a2a', bald: l.bald }), 16));
  // vrata su objekt od četiri dijela, ostale pločice su mreže
  const facPal = hexPal(FAC_PALETTE);
  SPR.fac = {};
  for (const [k, v] of Object.entries(FAC_TILES)) {
    SPR.fac[k] = Array.isArray(v) ? gridToCanvas(v, facPal, false, 20)
      : Object.fromEntries(Object.entries(v).map(([p, rows]) => [p, gridToCanvas(rows, facPal, false, 20)]));
  }
  const arenaPal = hexPal(ARENA_PALETTE);
  SPR.arena = Object.fromEntries(Object.entries(ARENA_TILES).map(([k, rows]) => [k, gridToCanvas(rows, arenaPal, false, 20)]));
  // novčić je ECTS kugla prebojana u zlato
  const COIN = { ...ECTS_ORB, palette: { ...ECTS_ORB.palette, M: '#e6b422', N: '#a8741a', Z: '#fff2a8' } };
  const props = { BOOKCASE, COUCH, ARMCHAIR, LAMP, COFFEE_MACHINE, FOG_GATE, DUMMY, BOX, SCRIPT_PICKUP, CHECKPOINT, COIN, FLOOR_MESSAGE, PILL, PADDLE, SPIT_PUDDLE, ARENA_DOOR };
  SPR.props = {};
  for (const [name, P] of Object.entries(props)) {
    const pal = hexPal(P.palette);
    SPR.props[name] = {};
    for (const [f, rows] of Object.entries(P)) if (Array.isArray(rows)) SPR.props[name][f] = gridToCanvas(rows, pal, false, P.w);
  }
  SPR.roll = {};
  for (const dir of ['down', 'up', 'left']) SPR.roll[dir] = MARIN_ROLL[dir].map(rows => gridToCanvas(rows, marinPal, false, 16));
  SPR.roll.right = SPR.roll.left.map(mirrorCanvas);
  // odijelo je svjetlije od palete jer je pod arene taman; z = boja faze
  for (const ph of [1, 2, 3]) {
    const pal = hexPal({ ...FREUD_PALETTE, c: '#666b8c', C: '#4a4e6c', z: phaseHex(PHASE[ph].color) });
    SPR.freud[ph] = buildDirSet(withKneel(FREUD_GRID, FREUD_KNEEL), pal, 32);
    SPR.pegla[ph] = buildDirSet(withKneel(PEGLA_GRID, PEGLA_KNEEL), hexPal({ ...PEGLA_PALETTE, z: phaseHex(PEGLA_PHASE[ph].color) }), 32);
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
  for (const [k, P] of Object.entries({ ...PORTRAITS, pegla: PEGLA_PORTRAIT, freud: FREUD_PORTRAIT })) {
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
// šaka u sličici napada (px od gornjeg lijevog kuta 16x24), očitana iz MARIN_ATTACK; desno = zrcalo lijevog
const MARIN_HAND = {
  down: { windup: [9, 16], strike: [8, 16] },
  up: { windup: [4, 9], strike: [15, 10.5] },
  left: { windup: [5, 13], strike: [3, 13] },
};
const walkFrame = (t, moving) => (moving ? [1, 0, 2, 0][Math.floor(t / 0.12) % 4] : 0);
// (x, y) je središte tijela za koliziju; stopala su 4 px ispod njega.
// o.roll (0..1) crta roll umjesto hoda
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

// sidro rekvizita je dolje u sredini (stopala, podnožje)
function drawProp(c, name, frame, x, y) {
  const img = SPR.props[name][frame];
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height));
  c.restore();
}
function drawBox(c, x, y, walkT = 0, moving = false) {
  shadow(c, x, y + 2, 10, 4);
  drawProp(c, 'BOX', moving ? (Math.floor(walkT / 0.15) % 2 ? 'moveB' : 'moveA') : 'still', x, y + 8);
}
