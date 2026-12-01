'use strict';
/* =====================================================================
   ŠTENARA: kafić odmah nakon faksa, prva borba; čukovi raznih vrsta i Alfa čuko
   ===================================================================== */
// # zid, . pod, B šank, s barska stolica, t stol, f kauč, j jukebox, k zvučnik, N neonski natpis (na zidu),
// S bina, d plesni podij, M aparat za kavu, @ početak, u lutka, p punker, m metalac, g got, c čivava,
// A Alfa čuko (na podiju), D magla prema Alfi, E vrata prema knjižnici
const MAP_STEN = [
  '######################EE##',
  '##k...SSSSSSSSSSSS...k..##',
  '##k...SSSSSSSSSSSS...k..##',
  '##.j....................##',
  '##...dddddddAdddddddd...##',
  '##...dddddddddddddddd...##',
  '##...dddddddddddddddd...##',
  '##...dddddddddddddddd...##',
  '##...dddddddddddddddd...##',
  '##...dddddddddddddddd...##',
  '##.sts..............sts.##',
  '##......................##',
  '############DD############',
  '##BBBBBB.........f..f..f##',
  '##.s.s.s..p.............##',
  '##...........c...sts.sts##',
  '##......................##',
  '##.sts.sts..m.......sts.##',
  '##......................##',
  '##.f............p.....f.##',
  '##..k................k..##',
  '##.........g............##',
  '#####N######..############',
  '##.f.f..............f.f.##',
  '##......................##',
  '##...c..............c...##',
  '##......................##',
  '##.sts.............sts..##',
  '##.......u..............##',
  '##......................##',
  '##..........M@..........##',
  '##########################',
];
// plesni podij ispod Alfe (A se pretvara u pod, pa se zna gdje je podij)
const STEN_DANCE = { x0: 5, x1: 20, y0: 4, y1: 9 };
const STEN_ROOM_WALLS = [12, 22];
const STEN_ALFA_ROOM = { x0: 2 * T, x1: 24 * T, y0: 1 * T, y1: 12 * T };

// prva borba u igri: čukovi su slabiji od neprijatelja u knjižnici
const STEN_ENEMY = {
  punk: { ai: 'lunge', hp: 20, r: 8, coins: 3, dmg: 9, speed: 88, lungeSpeed: 300, stagger: true, wake: 150, hitColor: '#3fd16b', dieColor: '#f05ac8' },
  metal: { ai: 'slam', hp: 50, r: 10, coins: 5, dmg: 16, speed: 30, radius: 46, stagger: false, hitColor: '#c9c9c9', dieColor: '#3a3a3a' },
  goth: { ai: 'silence', hp: 30, r: 8, coins: 4, dmg: 5, speed: 40, silenceText: 'AUUUU!', sound: 'howl', stagger: true, hitColor: '#d0d0e0', dieColor: '#22202a' },
  chihuahua: { ai: 'orbitDive', hp: 10, r: 6, coins: 2, dmg: 6, speed: 110, orbitR: 44, diveSpeed: 300, len: 100, range: 95, stagger: true, wake: 130, hitColor: '#e8c08a', dieColor: '#f0d6a8' },
};
const ALFA_PHASE = {
  1: { name: 'Čopor', color: '230,70,90' },
  2: { name: 'Pogo', color: '80,220,140' },
};
const ALFA_COMBO = {
  1: { bite: ['bite', 'dash'], dash: ['bite'] },
  2: { bite: ['bite', 'pogo'], dash: ['bite', 'pogo'], pogo: ['dash'] },
};

// tanki svijetli obrub oko sličice, da se tamni čukovi vide na tamnom podu kafića
function outlineCanvas(src) {
  const w = src.width + 2, h = src.height + 2, cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), a = src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x - 1, sy = y - 1, solid = (px, py) => px >= 0 && py >= 0 && px < src.width && py < src.height && a[(py * src.width + px) * 4 + 3] > 0;
    if (solid(sx, sy)) continue;
    if (solid(sx - 1, sy) || solid(sx + 1, sy) || solid(sx, sy - 1) || solid(sx, sy + 1)) img.data.set([255, 236, 214, 110], (y * w + x) * 4);
  }
  g.putImageData(img, 0, 0);
  g.drawImage(src, 1, 1);
  return cv;
}
const STEN_SPR = {};
function buildStenSprites() {
  if (STEN_SPR.tiles) return;
  const pal = hexPal(STEN_PALETTE);
  // pod je za četvrtinu svjetliji od Fableove palete, da se likovi odvoje od njega
  const floorPal = Object.fromEntries(Object.entries(pal).map(([k, c]) => [k, c.map(v => Math.min(255, Math.round(v * 1.25)))]));
  STEN_SPR.tiles = Object.fromEntries(Object.entries(STEN_TILES).map(([k, rows]) => [k, gridToCanvas(rows, k.startsWith('floor') ? floorPal : pal, false, 20)]));
  STEN_SPR.sign = gridFrames(STENARA_SIGN, STENARA_SIGN.on[0].length, false);
  // plesni podij je prigušen, inače se crvene zone napada izgube u ružičastim pločicama
  const stagePal = hexPal(STAGE_PALETTE), dancePal = Object.fromEntries(Object.entries(stagePal).map(([k, c]) => [k, c.map(v => Math.round(v * 0.5))]));
  STEN_SPR.stage = Object.fromEntries(Object.entries(STAGE_TILES).map(([k, rows]) => [k, gridToCanvas(rows, k.startsWith('dance') ? dancePal : stagePal, false, 20)]));
  STEN_SPR.props = Object.fromEntries(Object.entries({ drums: DRUM_KIT, mic: MIC_STAND, amp: AMP_STACK }).map(([k, P]) => [k, gridToCanvas(P.img, hexPal(P.palette), false, P.img[0].length)]));
  const art = { punk: PUNK_DOG, metal: METAL_DOG, goth: GOTH_DOG, chihuahua: CHIHUAHUA };
  const outlined = set => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, typeof v.getContext === 'function' ? outlineCanvas(v) : outlined(v)]));
  STEN_SPR.dogs = Object.fromEntries(Object.entries(art).map(([type, P]) => [type, outlined(sideFrames(P, 20))]));
  STEN_SPR.alfa = {};
  for (const ph of [1, 2]) STEN_SPR.alfa[ph] = buildDirSet(ALFA_GRID, hexPal({ ...ALFA_PALETTE, z: phaseHex(ALFA_PHASE[ph].color) }), 32);
}

class StenaraLevel extends CombatLevel {
  constructor() {
    buildStenSprites();
    super({
      map: MAP_STEN, roomWalls: STEN_ROOM_WALLS, saveKey: 'sten', dropKey: 'stenara', radioKey: 'stenara',
      enemyTypes: STEN_ENEMY, enemyChars: { p: 'punk', m: 'metal', g: 'goth', c: 'chihuahua' }, solidChars: 'BstfjkMNS',
      bossPhases: ALFA_PHASE, winTitle: 'ZADNJA RUNDA', winSub: 'Vrata prema knjižnici su otvorena.',
    });
  }
  floorChar(x, y) { const D = STEN_DANCE; return x >= D.x0 && x <= D.x1 && y >= D.y0 && y <= D.y1 ? 'd' : '.'; }
  parseChar(ch, x, y, cx, cy) {
    if (ch === 'A') { this.alfaHome = { x: cx, y: cy }; return true; }
    if (ch === 'N') this.signPos = { x: cx, y: y * T };
    return false;
  }
  resetBoss() {
    const maxHp = Math.round(TUNING.alfaHP * ngScale(TUNING.ngBossHP));
    this.boss = this.alfa = {
      x: this.alfaHome.x, y: this.alfaHome.y, r: 16, hp: maxHp, maxHp, trail: maxHp, trailDelay: 0,
      phase: 1, face: Math.PI / 2, state: this.bossDead ? 'gone' : 'dormant', t: 0, cd: 0.6, atk: null, flash: 0,
      dmgShown: 0, dmgT: 9, alpha: 1, moving: false, walkT: 0, recoverT: 0,
    };
  }
  get arenaBounds() { return STEN_ALFA_ROOM; }
  arenaDogs() { return this.enemies.filter(e => !e.dead && e.room === 0); }
  leave() {
    Save.data.level = 3; delete Save.data.sten; Save.write();
    Fade.start(() => setScene(libraryCard()), 1.2);
  }

  // --- Alfa čuko ---
  startFight() {
    this.fight = true;
    Music.set('boss');
    const s = this.alfa; s.state = 'intro'; s.t = 0;
    this.banner = { title: 'ALFA ČUKO', sub: '„Ovo je naš stol.“', t: 0 };
    Sound.play('gate'); Sound.play('roar'); this.shake = 10;
    radio('alfa');
  }
  damageBoss(dmg) {
    const s = this.alfa, h = this.hitBoss(dmg);
    if (!h) return;
    if (s.hp <= 0) { s.hp = 0; this.killAlfa(); }
    else if (s.phase === 1 && s.hp <= s.maxHp / 2) this.startPogo();
    else if (h.crit) { s.state = 'recover'; s.t = 0; s.recoverT = 0.5; }
    else addPosture(this, s, h.dmg, h.behind);
  }
  startPogo() {
    const s = this.alfa, p = this.player;
    s.state = 'transition'; s.t = 0; s.atk = null;
    Progress.add(TUNING.novciciFazaAlfa);
    Sound.play('coin');
    this.addFloat(p.x, p.y - 30, `+${novcici(TUNING.novciciFazaAlfa)}`, COIN_COLOR, 11);
    this.hazards = [];
    const a = Math.atan2(p.y - s.y, p.x - s.x);
    if (Math.hypot(p.x - s.x, p.y - s.y) < 100) { p.kvx = Math.cos(a) * 300; p.kvy = Math.sin(a) * 300; }
    this.shake = 12;
    this.parts.burst(s.x, s.y, 40, `rgb(${ALFA_PHASE[2].color})`, 260, 0.9, 4);
    Sound.play('phase');
    Music.set('boss2');
    this.banner = { title: 'POGO', sub: '„Svi u krug!“', t: 0 };
  }
  killAlfa() {
    const s = this.alfa;
    s.state = 'dying'; s.t = 0; s.atk = null;
    Music.set(null);
    this.hazards = [];
    for (const e of this.arenaDogs()) { e.dead = true; this.parts.burst(e.x, e.y - 6, 12, e.def.dieColor, 120, 0.5, 3); }
    this.slowT = 1.2; this.shake = 14;
    this.bossDead = true; this.winT = 0;
    Save.data.sten = { ...Save.data.sten, boss: true };
    Progress.add(TUNING.novciciAlfa);
    Toast.push(`+${novcici(TUNING.novciciAlfa)}`, COIN_COLOR, 3);
    Sound.play('bossdie');
  }
  // zavija: oko sebe ušutka, a u čopor dozove dva čuka (najviše dva u areni)
  summonPack() {
    const types = ['punk', 'chihuahua', 'goth', 'metal'];
    for (let i = 0; i < 2 && this.arenaDogs().length < 2; i++) {
      const x = i ? 22 * T : 4 * T, y = 2.5 * T;
      const e = this.makeEnemy(pick(types), x, y);
      // pozvani čukovi ne daju novčiće, inače bi se borba mogla farmati
      e.def = { ...e.def, coins: 0 }; e.room = 0; e.state = 'chase'; e.cd = rand(0.8, 1.4);
      this.enemies.push(e);
      this.parts.burst(e.x, e.y, 10, e.def.hitColor, 90, 0.4, 3);
    }
  }
  alfaAttack(name, chained = false) {
    const s = this.alfa, p = this.player, A = { name, t: 0, stage: 'wind', w: 0, hit: false, d: 0 };
    s.state = 'attack'; s.t = 0; s.atk = A; s.last = name;
    const from = this.hazards.length;
    const H = h => this.hazards.push(Object.assign({ t: 0, life: 0.12, dmg: 0, x: s.x, y: s.y, ang: s.face, owner: s }, h));
    if (name === 'bite') {
      A.w = bossWind(0.55);
      H({ shape: 'arc', r: 50, half: 1.0, warn: A.w, dmg: bossDmg(15), track: s, lockFrac: 0.6 });
    } else if (name === 'dash') {
      A.w = bossWind(0.6); A.len = clamp(Math.hypot(p.x - s.x, p.y - s.y) + 60, 120, 260);
      H({ shape: 'rect', w: 2 * (s.r + 5), len: A.len, warn: A.w, life: 0, track: s, lockFrac: 0.7 });
    } else if (name === 'howl') {
      A.w = bossWind(0.8);
      H({ shape: 'circle', r: 70, warn: A.w, dmg: bossDmg(4), life: 0.15, silence: 2, silenceText: 'AUUUU!', track: s });
    } else if (name === 'pogo') {
      A.w = bossWind(0.8);
      H({ shape: 'ring', r0: s.r + 6, speed: 150, rw: 14, gap: rand(0, TAU), gapHalf: 0.5, warn: A.w, life: 2.2, dmg: bossDmg(16) });
    }
    applyAttackTiming(this, s, A, from, chained);
    Sound.play('windup');
  }
  updateAlfaAttack(dt) {
    const s = this.alfa, p = this.player, A = s.atk;
    A.t += dt;
    const toP = Math.atan2(p.y - s.y, p.x - s.x);
    const done = rec => {
      const next = nextInChain(s, ALFA_COMBO, Math.hypot(p.x - s.x, p.y - s.y), 'dash');
      if (next) { this.alfaAttack(next, true); return; }
      s.state = 'recover'; s.t = 0; s.recoverT = rec; s.atk = null;
    };
    if (A.stage === 'wind') {
      if (A.t < A.w * 0.65) s.face = turnToward(s.face, toP, TUNING.bossNisanjenje * dt);
      if (A.t < A.w) return;
      A.stage = 'go'; A.t = 0;
      if (A.name === 'howl') { Sound.play('howl'); this.summonPack(); }
      else if (A.name === 'pogo') { Sound.play('slam'); this.shake = Math.max(this.shake, 8); }
      else if (A.name === 'dash') Sound.play('dash');
      else Sound.play('swing');
      return;
    }
    if (A.name === 'dash') {
      const st = 460 * dt;
      s.x += Math.cos(s.face) * st; s.y += Math.sin(s.face) * st; A.d += st;
      if (!A.hit && Math.hypot(p.x - s.x, p.y - s.y) < s.r + p.r * 0.6 && this.hurtPlayer(bossDmg(14), s.x, s.y)) A.hit = true;
      const b = this.arenaBounds;
      if (A.d >= A.len || s.x < b.x0 + s.r || s.x > b.x1 - s.r || s.y < b.y0 + s.r || s.y > b.y1 - s.r) done(0.9);
    } else if (A.t >= 0.15) done(A.name === 'howl' ? 0.8 : A.name === 'pogo' ? 0.7 : 0.65);
  }
  decideAlfa(d) {
    const s = this.alfa;
    const near = s.phase === 2 ? { bite: 3, pogo: 2, howl: 1 } : { bite: 4, howl: 1 };
    const far = s.phase === 2 ? { dash: 3, pogo: 2, howl: 1 } : { dash: 3, howl: 2 };
    let name = weightedPick(d < 75 ? near : far);
    if (name === s.last) name = weightedPick(d < 75 ? near : far);
    if (name === 'howl' && this.arenaDogs().length >= 2) name = d < 75 ? 'bite' : 'dash';
    rollChain(s);
    if (name === 'bite' && d > 64) { s.state = 'approach'; s.t = 0; return; }
    this.alfaAttack(name);
  }
  updateBoss(dt) {
    const s = this.alfa, p = this.player;
    this.tickBoss(dt);
    if (!this.fight && s.state !== 'dying') return;
    s.t += dt;
    updatePosture(s, dt);
    const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const spd = (s.phase === 2 ? 62 : 52) * TUNING.bossBrzinaKretanja;
    const step = sp => { s.x += Math.cos(s.face) * sp * dt; s.y += Math.sin(s.face) * sp * dt; };
    const x0 = s.x, y0 = s.y;
    switch (s.state) {
      case 'intro':
        s.face = turnToward(s.face, toP, 3 * dt);
        if (s.t > 1.3) { s.state = 'idle'; s.t = 0; s.cd = 0.5; }
        break;
      case 'idle':
        s.face = turnToward(s.face, toP, TUNING.alfaOkretanje * dt);
        if (d > 70) step(spd * 0.6);
        s.cd -= dt;
        if (s.cd <= 0) this.decideAlfa(d);
        break;
      case 'approach':
        s.face = turnToward(s.face, toP, TUNING.alfaOkretanje * 1.5 * dt);
        step(spd * 1.3);
        if (d <= 60) this.alfaAttack('bite');
        else if (s.t > 1.8) this.alfaAttack('dash');
        break;
      case 'attack':
        this.updateAlfaAttack(dt);
        break;
      case 'recover':
        if (s.t >= s.recoverT) { s.state = 'idle'; s.t = 0; s.cd = rand(...TUNING.alfaPauza); }
        break;
      case 'broken':
        if (s.t >= TUNING.slomTraje) { s.state = 'recover'; s.t = 0; s.recoverT = 0.2; }
        break;
      case 'transition':
        if (s.t >= 0.9) s.phase = 2;
        if (s.t >= 1.6) { s.state = 'idle'; s.t = 0; s.cd = 0.5; }
        break;
      case 'dying':
        this.dyingBoss(dt, ['#f05ac8', '#3fd16b', '#ffffff']);
        break;
    }
    this.settleBoss(x0, y0, dt);
  }

  // --- crtanje ---
  drawTile(c, x, y) {
    const ch = this.tile(x, y), px = x * T, py = y * T, L = STEN_SPR.tiles;
    if (ch === '#' || ch === 'N') {
      const below = this.tile(x, y + 1);
      c.drawImage(below === '#' || below === 'E' || below === 'N' ? L.wallTop : L.wallFace, px, py);
      return;
    }
    if (ch === 'E' && !this.bossDead) { c.drawImage(L.door, px, py); return; }
    if (ch === 'B' || ch === 'j') { c.drawImage(ch === 'B' ? L.bar : L.jukebox, px, py); return; }
    const G = STEN_SPR.stage;
    if (ch === 'S') { c.drawImage(this.tile(x, y + 1) === 'S' ? G.stageBack : G.stageFront, px, py); return; }
    if (ch === 'd') {
      // podij trepće, a dok traje borba brže, kao na koncertu
      const blink = Math.floor(this.time * (this.fight ? 4 : 1.5)) % 2, odd = (x + y) & 1;
      c.drawImage(odd ? (blink ? G.danceB2 : G.danceB) : (blink ? G.danceA2 : G.danceA), px, py);
      return;
    }
    c.drawImage((x + y) & 1 ? L.floorB : L.floorA, px, py);
    const prop = { s: 'stool', t: 'table', f: 'sofa', k: 'speaker' }[ch];
    if (prop) c.drawImage(L[prop], px, py);
  }
  drawPickups(c) {
    // oprema na bini: stopala na prednjem rubu bine (red 3 je prvi red ispred nje)
    const P = STEN_SPR.props, feet = 3 * T - 6;
    // bubnjevi stoje malo dublje na bini, iza reda svjetala
    for (const [img, x, up] of [[P.amp, 6.7 * T, 0], [P.amp, 17.3 * T, 0], [P.drums, 12.5 * T, 4], [P.mic, 10.3 * T, 0], [P.mic, 14.7 * T, 0]]) {
      c.drawImage(img, Math.round(x - img.width / 2), Math.round(feet - up - img.height));
    }
    if (!this.signPos) return;
    const img = STEN_SPR.sign[Math.sin(this.time * 9) > -0.85 ? 'on' : 'off'];
    c.drawImage(img, Math.round(this.signPos.x - img.width / 2), Math.round(this.signPos.y + T / 2 - img.height / 2));
  }
  drawEnemy(c, e) {
    const flash = e.flash > 0 ? 'flash' : 'normal', side = Math.cos(e.face) > 0 ? 'right' : 'left';
    const wind = { crouch: 1, aim: 1, windup: 1 }[e.state], strike = { lunge: 1, dive: 1, slam: 1, shush: 1 }[e.state];
    const frame = wind ? 'windup' : strike ? 'attack' : e.moving ? (Math.floor(e.walkT / 0.1) % 2 ? 'runA' : 'runB') : 'stand';
    shadow(c, e.x, e.y + 3, e.type === 'chihuahua' ? 5 : 8, 3);
    const jx = wind && e.t > 0.25 ? Math.round(rand(-1, 1)) : 0;
    c.drawImage(STEN_SPR.dogs[e.type][flash][side][frame], Math.round(e.x - 11) + jx, Math.round(e.y + 5 - 16));
    this.drawEnemyHp(c, e, e.y - 18);
  }
  drawBoss(c, s) {
    const howling = s.state === 'attack' && s.atk && s.atk.name === 'howl';
    this.drawBossSprite(c, s, STEN_SPR.alfa[s.phase], howling ? 'howl' : this.bossFrame(s));
  }
  drawBossBar(c) {
    const s = this.alfa, ph = ALFA_PHASE[s.phase];
    drawBossBar(c, 'Alfa čuko, Vođa Čopora', `Faza ${s.phase} · ${ph.name}`, ph.color, s, [0.5]);
  }
}
