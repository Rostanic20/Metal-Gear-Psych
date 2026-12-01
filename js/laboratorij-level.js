'use strict';
/* =====================================================================
   LABORATORIJ: borbeni level između Knjižnice i Freuda, mini-boss Pavlov
   ===================================================================== */
// # zid, . pod, r odvod, t stol s epruvetama, k kavez, C vitrina, n metronom, M aparat za kavu, @ početak,
// g pas, o zdjela s hranom (liječi u borbi), P Pavlov, D magla prema Pavlovu, E vrata prema Freudu
const MAP_LAB = [
  '############EE############',
  '##kkk..t........n..t.kkk##',
  '##......................##',
  '##.o....................##',
  '##..........P...........##',
  '##......................##',
  '##.....r..........r.....##',
  '##......................##',
  '##......................##',
  '##...................o..##',
  '##......................##',
  '##......................##',
  '############DD############',
  '##C..tt............tt..C##',
  '##......g........g......##',
  '##.tt..tt.......tt..tt..##',
  '##..........g...........##',
  '##...k..............k...##',
  '##....g............g....##',
  '##.tt..tt.......tt..tt..##',
  '##.....r..........r.....##',
  '##......................##',
  '############..############',
  '##C.....n........n.....C##',
  '##......................##',
  '##..kk..g........g..kk..##',
  '##......................##',
  '##.tt..tt.......tt..tt..##',
  '##.......g......g.......##',
  '##......................##',
  '##..kk..............kk..##',
  '##.....r..........r.....##',
  '############..############',
  '##C..tt............tt..C##',
  '##......................##',
  '##.....g..........g.....##',
  '##......................##',
  '##.tt.n..............tt.##',
  '##......................##',
  '##..........M@..........##',
  '##########################',
];
const LAB_ROOM_WALLS = [12, 22, 32];
const LAB_PAVLOV_ROOM = { x0: 2 * T, x1: 24 * T, y0: 1 * T, y1: 12 * T };

const LAB_ENEMY = {
  dog: { hp: 26, r: 8, coins: 5, dmg: 12, speed: 74, stagger: true, wake: 150, hitColor: '#c08a52', dieColor: '#dcae78' },
};
const PAVLOV_PHASE = {
  1: { name: 'Uvjetovanje', color: '226,184,74' },
  2: { name: 'Gašenje', color: '92,160,206' },
};
const PAVLOV_COMBO = {
  1: { cane: ['cane', 'lunge'], lunge: ['cane'] },
  2: { cane: ['cane', 'drool'], lunge: ['cane', 'drool'], drool: ['lunge'] },
};

const LAB_SPR = {};
function buildLabSprites() {
  if (LAB_SPR.tiles) return;
  const pal = hexPal(LAB_PALETTE);
  LAB_SPR.tiles = Object.fromEntries(Object.entries(LAB_TILES).map(([k, rows]) => [k, gridToCanvas(rows, pal, false, 20)]));
  LAB_SPR.dog = sideFrames(DOG, 20);
  LAB_SPR.pavlov = {};
  for (const ph of [1, 2]) LAB_SPR.pavlov[ph] = buildDirSet(withKneel(PAVLOV_GRID, PAVLOV_KNEEL),hexPal({ ...PAVLOV_PALETTE, z: phaseHex(PAVLOV_PHASE[ph].color) }), 32);
  LAB_SPR.bell = gridFrames(BELL, 12, false);
  LAB_SPR.bowl = gridFrames(BOWL, 12, false);
  LAB_SPR.drool = gridToCanvas(DROOL.grid, hexPal(DROOL.palette), false, 8);
  LAB_SPR.metronome = gridFrames(METRONOME, 10, false);
}

class LabLevel extends CombatLevel {
  constructor() {
    buildLabSprites();
    super({
      map: MAP_LAB, roomWalls: LAB_ROOM_WALLS, saveKey: 'lab', dropKey: 'laboratorij', radioKey: 'laboratorij',
      enemyTypes: LAB_ENEMY, enemyChars: { g: 'dog' }, solidChars: 'tkCnM',
      winTitle: 'UGAŠENO', winSub: 'Vrata prema dvorani za ispit su otvorena.',
    });
  }
  floorChar() { return '.'; }
  parseChar(ch, x, y, cx, cy) {
    if (ch === 'P') { this.pavlovHome = { x: cx, y: cy }; return true; }
    if (ch === 'o') { (this.bowlSpots ||= []).push({ x: cx, y: cy }); return true; }
    // psi koje Pavlov pozove izlaze iz kaveza uz gornji zid
    if (ch === 'k' && y < LAB_ROOM_WALLS[0]) (this.cageSpots ||= []).push({ x: cx, y: cy + T });
    return false;
  }
  resetBoss() {
    this.bowls = this.bowlSpots.map(b => ({ ...b, full: true, refill: 0 }));
    const maxHp = Math.round(TUNING.pavlovHP * ngScale(TUNING.ngBossHP));
    this.boss = this.pavlov = {
      x: this.pavlovHome.x, y: this.pavlovHome.y, r: 16, hp: maxHp, maxHp, trail: maxHp, trailDelay: 0,
      phase: 1, face: Math.PI / 2, state: this.bossDead ? 'gone' : 'dormant', t: 0, cd: 0.6, atk: null, flash: 0,
      dmgShown: 0, dmgT: 9, alpha: 1, moving: false, walkT: 0, recoverT: 0, next: null,
    };
  }
  get arenaBounds() { return LAB_PAVLOV_ROOM; }
  arenaDogs() { return this.enemies.filter(e => !e.dead && e.room === 0); }
  tick(dt) {
    for (const b of this.bowls) if (!b.full && (b.refill -= dt) <= 0) b.full = true;
  }
  updatePickups(p) {
    if (!this.fight) return;
    for (const b of this.bowls) {
      if (!b.full || p.hp >= p.maxHp || Math.hypot(p.x - b.x, p.y - b.y) > 14) continue;
      b.full = false; b.refill = TUNING.zdjelaPunjenje;
      p.hp = Math.min(p.maxHp, p.hp + TUNING.zdjelaLijeci);
      this.addFloat(p.x, p.y - 24, '+' + TUNING.zdjelaLijeci, '#9ff5c6');
      this.parts.burst(b.x, b.y, 10, '#c8453a', 70, 0.5, 3);
      Sound.play('drink');
    }
  }
  leave() {
    Save.data.level = 4; delete Save.data.lab; Save.write();
    Fade.start(() => setScene(freudCard()), 1.2);
  }

  // --- psi: prilaze ukoso, pritaje se (crvena traka) pa skoče ravno ---
  updateEnemyAI(e, dt, d, toP, walk) {
    const p = this.player;
    e.cd -= dt;
    if (e.state === 'chase') {
      if (d > 46) walk(toP + e.spin * 0.45, e.def.speed);
      else walk(toP + e.spin * Math.PI / 2, e.def.speed * 0.6);
      e.face = toP;
      if (d < 82 && e.cd <= 0) {
        e.state = 'crouch'; e.t = 0;
        this.hazards.push({ shape: 'rect', x: e.x, y: e.y, ang: toP, len: 92, w: 14, warn: 0.5, life: 0, dmg: 0, t: 0, owner: e });
        Sound.play('bark');
        savjet('pas');
      }
    } else if (e.state === 'crouch') {
      if (e.t >= 0.5) { e.state = 'lunge'; e.t = 0; e.hit = false; Sound.play('dash'); }
    } else if (e.state === 'lunge') {
      const x0 = e.x, y0 = e.y;
      e.x += Math.cos(e.face) * 270 * dt; e.y += Math.sin(e.face) * 270 * dt;
      if (!e.hit && Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r * 0.7 && this.hurtPlayer(bossDmg(e.def.dmg), e.x, e.y)) e.hit = true;
      this.collide(e, false, true);
      if (e.t >= 0.34 || Math.hypot(e.x - x0, e.y - y0) < 270 * dt * 0.5) { e.state = 'recover'; e.t = 0; }
    } else if (e.state === 'recover') {
      if (e.t >= 0.7) { e.state = 'chase'; e.t = 0; e.cd = rand(1.2, 2.0); }
    } else if (e.state === 'drool') {
      if (e.t >= TUNING.psiSline) { e.state = 'chase'; e.t = 0; e.cd = rand(0.4, 0.9); }
    }
  }

  // --- Pavlov ---
  startFight() {
    this.fight = true;
    Music.set('boss');
    const s = this.pavlov; s.state = 'intro'; s.t = 0;
    this.banner = { title: 'I. P. PAVLOV', sub: '„Zvonce zvoni, slina teče.“', t: 0 };
    Sound.play('gate'); Sound.play('roar'); this.shake = 10;
    radio('pavlov');
  }
  damageBoss(dmg) {
    const s = this.pavlov, p = this.player;
    if (s.state === 'intro' || s.state === 'transition') { this.parts.burst(s.x, s.y, 4, '#ffffff', 80, 0.2, 2); return; }
    const behind = Math.abs(angDiff(s.face, Math.atan2(p.y - s.y, p.x - s.x))) > 1.75;
    const crit = s.state === 'broken';
    if (crit) dmg = critDamage(this, s, dmg);
    else {
      if (behind) { dmg = Math.round(dmg * weaponClass(this).sLedja); this.addFloat(s.x, s.y - 34, 'S LEĐA!', '#ffe9a8', 10); }
      punishHold(this, s);
    }
    s.hp -= dmg; s.flash = 0.12; s.trailDelay = 0.7;
    s.dmgShown = s.dmgT < 1.5 ? s.dmgShown + dmg : dmg; s.dmgT = 0;
    Sound.play('hit');
    this.parts.burst(s.x, s.y - 8, behind ? 14 : 8, `rgb(${PAVLOV_PHASE[s.phase].color})`, 140, 0.35, 3);
    this.shake = Math.max(this.shake, behind ? 4 : 2.5);
    this.hitStop = Math.max(this.hitStop, behind ? 0.08 : 0.05);
    if (s.hp <= 0) { s.hp = 0; this.killPavlov(); }
    else if (s.phase === 1 && s.hp <= s.maxHp / 2) this.startExtinction();
    else if (crit) { s.state = 'recover'; s.t = 0; s.recoverT = 0.5; }
    else if (!addPosture(this, s, dmg, behind) && s.state === 'ring' && s.next) this.begin(s.next);
  }
  startExtinction() {
    const s = this.pavlov, p = this.player;
    s.state = 'transition'; s.t = 0; s.atk = null;
    Progress.add(TUNING.novciciFazaPavlov);
    Sound.play('coin');
    this.addFloat(p.x, p.y - 30, `+${novcici(TUNING.novciciFazaPavlov)}`, COIN_COLOR, 11);
    this.hazards = [];
    const a = Math.atan2(p.y - s.y, p.x - s.x);
    if (Math.hypot(p.x - s.x, p.y - s.y) < 100) { p.kvx = Math.cos(a) * 300; p.kvy = Math.sin(a) * 300; }
    this.shake = 12;
    this.parts.burst(s.x, s.y, 40, `rgb(${PAVLOV_PHASE[2].color})`, 260, 0.9, 4);
    Sound.play('phase');
    Music.set('boss2');
    this.banner = { title: 'GAŠENJE', sub: '„Zvonce bez hrane brzo izgubi značenje.“', t: 0 };
  }
  killPavlov() {
    const s = this.pavlov;
    s.state = 'dying'; s.t = 0; s.atk = null;
    Music.set(null);
    this.hazards = [];
    for (const e of this.arenaDogs()) { e.dead = true; this.parts.burst(e.x, e.y - 6, 12, e.def.dieColor, 120, 0.5, 3); }
    this.slowT = 1.2; this.shake = 14;
    this.bossDead = true; this.winT = 0;
    Save.data.lab = { ...Save.data.lab, boss: true };
    Progress.add(TUNING.novciciPavlov);
    Toast.push(`+${novcici(TUNING.novciciPavlov)}`, COIN_COLOR, 3);
    Sound.play('bossdie');
  }
  // zvonce: u fazi 1 uvijek najavljuje napad, a psi na njega sjednu i sline.
  // U gašenju ponekad zvoni bez napada, a psi reagiraju samo ponekad (spontani oporavak).
  ring(next) {
    const s = this.pavlov;
    s.state = 'ring'; s.t = 0; s.next = next;
    Sound.play('bell');
    if (s.phase === 2 && Math.random() >= 0.25) return;
    const dogs = this.arenaDogs().filter(e => e.state !== 'lunge');
    for (const e of dogs) {
      e.state = 'drool'; e.t = 0;
      this.hazards = this.hazards.filter(h => h.owner !== e);
    }
    if (s.phase === 2 && dogs.length) this.addFloat(s.x, s.y - 52, 'Spontani oporavak!', '#ffe9a8', 10);
    if (dogs.length) savjet('sline');
  }
  begin(name) {
    const s = this.pavlov, p = this.player;
    if (name === 'cane' && Math.hypot(p.x - s.x, p.y - s.y) > 64) { s.state = 'approach'; s.t = 0; return; }
    this.pavlovAttack(name);
  }
  decidePavlov(d) {
    const s = this.pavlov;
    const near = s.phase === 2 ? { cane: 4, drool: 2, summon: 1 } : { cane: 4, drool: 1, summon: 1 };
    const far = s.phase === 2 ? { lunge: 3, drool: 3, summon: 1 } : { lunge: 3, drool: 2, summon: 2 };
    let name = weightedPick(d < 75 ? near : far);
    if (name === s.last) name = weightedPick(d < 75 ? near : far);
    if (name === 'summon' && this.arenaDogs().length >= 2) name = d < 75 ? 'cane' : 'lunge';
    rollChain(s);
    if (s.phase === 1) { this.ring(name); return; }
    const r = Math.random();
    if (r < TUNING.gasenjePrazno) this.ring(null);
    else if (r < TUNING.gasenjePrazno + TUNING.gasenjeBezZvonca) this.begin(name);
    else this.ring(name);
  }
  pavlovAttack(name, chained = false) {
    const s = this.pavlov, p = this.player, A = { name, t: 0, stage: 'wind', w: 0, hit: false, d: 0 };
    s.state = 'attack'; s.t = 0; s.atk = A; s.last = name;
    const from = this.hazards.length;
    const H = h => this.hazards.push(Object.assign({ t: 0, life: 0.12, dmg: 0, x: s.x, y: s.y, ang: s.face, owner: s }, h));
    if (name === 'cane') {
      A.w = bossWind(0.55);
      H({ shape: 'arc', r: 52, half: 1.0, warn: A.w, dmg: bossDmg(18), track: s, lockFrac: 0.6 });
    } else if (name === 'lunge') {
      A.w = bossWind(0.6); A.len = clamp(Math.hypot(p.x - s.x, p.y - s.y) + 60, 120, 260);
      H({ shape: 'rect', w: 2 * (s.r + 5), len: A.len, warn: A.w, life: 0, track: s, lockFrac: 0.7 });
    } else if (name === 'drool') {
      A.w = bossWind(0.9);
      H({ shape: 'circle', r: 28, x: p.x, y: p.y, warn: A.w, dmg: bossDmg(15), life: 0.15, drool: true });
      for (let i = 0; i < 2; i++) {
        const a = rand(0, TAU), rr = rand(36, 60);
        H({ shape: 'circle', r: 28, x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr, warn: A.w, dmg: bossDmg(15), life: 0.15, drool: true });
      }
    } else if (name === 'summon') {
      A.w = bossWind(0.7);
    }
    applyAttackTiming(this, s, A, from, chained);
    Sound.play('windup');
  }
  summonDogs() {
    const spots = [...this.cageSpots].sort(() => Math.random() - 0.5);
    for (let i = 0; i < 2 && this.arenaDogs().length < 2; i++) {
      const e = this.makeEnemy('dog', spots[i].x, spots[i].y);
      // pozvani psi ne daju novčiće, inače bi se borba mogla farmati
      e.def = { ...e.def, coins: 0 }; e.room = 0; e.state = 'chase'; e.cd = rand(0.8, 1.4);
      this.enemies.push(e);
      this.parts.burst(e.x, e.y, 10, '#c08a52', 90, 0.4, 3);
    }
    Sound.play('bark');
  }
  updatePavlovAttack(dt) {
    const s = this.pavlov, p = this.player, A = s.atk;
    A.t += dt;
    const toP = Math.atan2(p.y - s.y, p.x - s.x);
    const done = rec => {
      const next = nextInChain(s, PAVLOV_COMBO, Math.hypot(p.x - s.x, p.y - s.y), 'lunge');
      if (next) { this.pavlovAttack(next, true); return; }
      s.state = 'recover'; s.t = 0; s.recoverT = rec; s.atk = null;
    };
    if (A.stage === 'wind') {
      if (A.t < A.w * 0.65 && A.name !== 'drool') s.face = turnToward(s.face, toP, TUNING.bossNisanjenje * dt);
      if (A.t < A.w) return;
      A.stage = 'go'; A.t = 0;
      if (A.name === 'summon') this.summonDogs();
      else if (A.name === 'lunge') Sound.play('dash');
      else if (A.name === 'cane') Sound.play('swing');
      return;
    }
    if (A.name === 'lunge') {
      const st = 480 * dt;
      s.x += Math.cos(s.face) * st; s.y += Math.sin(s.face) * st; A.d += st;
      if (!A.hit && Math.hypot(p.x - s.x, p.y - s.y) < s.r + p.r * 0.6 && this.hurtPlayer(bossDmg(16), s.x, s.y)) A.hit = true;
      const b = this.arenaBounds;
      if (A.d >= A.len || s.x < b.x0 + s.r || s.x > b.x1 - s.r || s.y < b.y0 + s.r || s.y > b.y1 - s.r) done(0.85);
    } else if (A.t >= 0.15) done(A.name === 'drool' ? 0.7 : A.name === 'summon' ? 0.5 : 0.6);
  }
  updateBoss(dt) {
    const s = this.pavlov, p = this.player;
    s.flash = Math.max(0, s.flash - dt);
    s.dmgT += dt;
    if (s.trailDelay > 0) s.trailDelay -= dt;
    else if (s.trail > s.hp) s.trail = Math.max(s.hp, s.trail - s.maxHp * 0.35 * dt);
    if (!this.fight && s.state !== 'dying') return;
    s.t += dt;
    updatePosture(s, dt);
    const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const spd = 50 * TUNING.bossBrzinaKretanja;
    const step = sp => { s.x += Math.cos(s.face) * sp * dt; s.y += Math.sin(s.face) * sp * dt; };
    const x0 = s.x, y0 = s.y;
    switch (s.state) {
      case 'intro':
        s.face = turnToward(s.face, toP, 3 * dt);
        if (s.t > 1.3) { s.state = 'idle'; s.t = 0; s.cd = 0.5; }
        break;
      case 'idle':
        s.face = turnToward(s.face, toP, TUNING.pavlovOkretanje * dt);
        if (d > 70) step(spd * 0.6);
        s.cd -= dt;
        if (s.cd <= 0) this.decidePavlov(d);
        break;
      case 'ring':
        s.face = turnToward(s.face, toP, TUNING.pavlovOkretanje * dt);
        if (s.t >= TUNING.zvonceNajava) {
          if (s.next) this.begin(s.next);
          else { s.state = 'idle'; s.t = 0; s.cd = rand(...TUNING.pavlovPauza); }
        }
        break;
      case 'approach':
        s.face = turnToward(s.face, toP, TUNING.pavlovOkretanje * 1.5 * dt);
        step(spd * 1.3);
        if (d <= 60) this.pavlovAttack('cane');
        else if (s.t > 1.8) this.pavlovAttack('lunge');
        break;
      case 'attack':
        this.updatePavlovAttack(dt);
        break;
      case 'recover':
        if (s.t >= s.recoverT) { s.state = 'idle'; s.t = 0; s.cd = rand(...TUNING.pavlovPauza); }
        break;
      case 'broken':
        if (s.t >= TUNING.slomTraje) { s.state = 'recover'; s.t = 0; s.recoverT = 0.2; }
        break;
      case 'transition':
        if (s.t >= 0.9) s.phase = 2;
        if (s.t >= 1.6) { s.state = 'idle'; s.t = 0; s.cd = 0.5; }
        break;
      case 'dying':
        s.alpha = Math.max(0, 1 - s.t / 2);
        if (Math.random() < 40 * dt) this.parts.add(s.x + rand(-14, 14), s.y + rand(-24, 6), rand(-20, 20), rand(-60, -20), 1.2, pick(['#e2b84a', '#ffffff', '#cfe8f6']), 3, 0.5);
        if (s.t > 2) { s.state = 'gone'; this.fight = false; }
        break;
    }
    if (this.bossAlive()) {
      this.collide(s, false, false);
      this.clampToArena(s);
    }
    s.moving = Math.hypot(s.x - x0, s.y - y0) > 0.01;
    if (s.moving) s.walkT += dt;
  }

  // --- crtanje ---
  drawTile(c, x, y) {
    const ch = this.tile(x, y), px = x * T, py = y * T, L = LAB_SPR.tiles;
    if (ch === '#') {
      const below = this.tile(x, y + 1);
      c.drawImage(below === '#' || below === 'E' ? L.wallTop : L.wallFace, px, py);
      return;
    }
    if (ch === 'E' && !this.bossDead) { c.drawImage(L.door, px, py); return; }
    if (ch === 'C') { c.drawImage(L.cabinet, px, py); return; }
    c.drawImage(ch === 'r' ? L.drain : (x + y) & 1 ? L.floorB : L.floorA, px, py);
    if (ch === 't') c.drawImage(L.bench, px, py);
    else if (ch === 'k') c.drawImage(L.cage, px, py);
    else if (ch === 'n') c.drawImage(LAB_SPR.metronome[['left', 'mid', 'right', 'mid'][Math.floor(this.time * 3 + x) % 4]], px + 5, py + 2);
  }
  drawEnemy(c, e) {
    const flash = e.flash > 0 ? 'flash' : 'normal', side = Math.cos(e.face) > 0 ? 'right' : 'left';
    const frame = e.state === 'crouch' ? 'crouch' : e.state === 'lunge' ? 'lunge' : e.state === 'drool' ? 'drool'
      : e.moving ? (Math.floor(e.walkT / 0.1) % 2 ? 'runA' : 'runB') : 'stand';
    shadow(c, e.x, e.y + 3, 8, 3);
    const jx = e.state === 'crouch' && e.t > 0.25 ? Math.round(rand(-1, 1)) : 0;
    c.drawImage(LAB_SPR.dog[flash][side][frame], Math.round(e.x - 10) + jx, Math.round(e.y + 6 - 16));
    this.drawEnemyHp(c, e, e.y - 18);
  }
  pavlovFrame(s) {
    if (s.state === 'broken') return 'kneel';
    if (s.state === 'ring') return 'ring';
    if (s.state === 'attack' && s.atk) return s.atk.stage === 'wind' ? 'windup' : 'strike';
    if (s.state === 'transition') return 'windup';
    if (s.state === 'dying') return 'strike';
    if (s.moving) return ['walkA', 'stand', 'walkB', 'stand'][Math.floor(s.walkT / 0.14) % 4];
    return 'stand';
  }
  drawBoss(c, s) {
    const feetY = s.y + 10, winding = s.state === 'attack' && s.atk && s.atk.stage === 'wind';
    c.save();
    c.globalAlpha = s.alpha;
    if (winding || s.state === 'transition') {
      const col = PAVLOV_PHASE[s.phase].color;
      const ag = c.createRadialGradient(s.x, s.y - 8, 6, s.x, s.y - 8, 38);
      ag.addColorStop(0, `rgba(${col},0.5)`); ag.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = ag; c.beginPath(); c.arc(s.x, s.y - 8, 38, 0, TAU); c.fill();
    }
    shadow(c, s.x, feetY - 3, 12, 4);
    const set = LAB_SPR.pavlov[s.phase][s.flash > 0 ? 'flash' : 'normal'];
    const dir = set[dirFromAngle(s.face)], img = dir[this.pavlovFrame(s)] || dir.windup;
    const jx = winding ? Math.round(rand(-1, 1)) : 0;
    c.drawImage(img, Math.round(s.x - img.width / 2) + jx, Math.round(feetY - img.height));
    c.restore();
    if (s.state === 'ring') {
      const by = s.y - 52, k = s.t * 6;
      c.strokeStyle = `rgba(255,226,140,${0.8 - (k % 1) * 0.8})`; c.lineWidth = 1.5;
      c.beginPath(); c.arc(s.x, by + 6, 8 + (k % 1) * 14, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      c.drawImage(LAB_SPR.bell[Math.floor(s.t * 10) % 2 ? 'ringL' : 'ringR'], Math.round(s.x - 6), Math.round(by));
    }
    if (s.state === 'recover' || s.state === 'broken') drawDizzyStars(c, s.x, s.y - 44, this.time);
  }
  // slina pada s visine na mjesto udarca
  drawArenaFx(c) {
    for (const h of this.hazards) {
      if (!h.drool || h.t >= h.warn) continue;
      c.drawImage(LAB_SPR.drool, Math.round(h.x - 4), Math.round(h.y - 4 - (1 - h.t / h.warn) * 70));
    }
  }
  drawPickups(c) {
    for (const b of this.bowls) {
      if (b.full && this.fight) { c.fillStyle = `rgba(200,69,58,${0.2 + Math.sin(this.time * 4) * 0.08})`; circle(c, b.x, b.y, 10); }
      c.drawImage(LAB_SPR.bowl[b.full ? 'full' : 'empty'], Math.round(b.x - 6), Math.round(b.y - 4));
    }
  }
  drawBossBar(c) {
    const s = this.pavlov, ph = PAVLOV_PHASE[s.phase];
    drawBossBar(c, 'Ivan Pavlov, Gospodar Zvonca', `Faza ${s.phase} · ${ph.name}`, ph.color, s, [0.5]);
  }
}
