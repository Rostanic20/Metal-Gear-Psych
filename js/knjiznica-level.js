'use strict';
/* =====================================================================
   KNJIŽNICA: borbeni level između faksa i Freuda, na kraju mini-boss Skinner
   ===================================================================== */
// # zid, . parket, , tepih, S polica (stupac polica: gornje pločice su vrh, zadnja je dno),
// L polica s naslonjenim ljestvama, t stol, c stolica, p hrpa knjiga, D magla prema Skinneru, E vrata prema Freudu,
// M aparat za kavu, @ početak, b leteća knjiga, h knjižničarka, x hrpa bilješki, K DSM-5,
// v poluga, O Skinner, u lutka za vježbu
const MAP_LIB = [
  '############EE############',
  '##p,,,,,,,,,,,,,,,,,,,,p##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '##,,,,,,,,,,,O,,,,,,,,,,##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '##,,,,,,,,,,,,,,,,,,,,v,##',
  '##,,,,,,,,,,,,,,,,,,,,,,##',
  '############DD############',
  '##..........,,..........##',
  '##.SSSS.....,,.....SSSS.##',
  '##.SSSS..x..,,..x..SSSS.##',
  '##..........,,..........##',
  '##....b.....,,.....b....##',
  '##.SSSS.....,,.....SSSS.##',
  '##.SSSS.....,,..h..SSSS.##',
  '##..........,,..........##',
  '##..p.......,,.......p..##',
  '############,,############',
  '##..........,,..........##',
  '##.tt..tt...,,...tt..tt.##',
  '##.cc..cc...,,...cc..cc.##',
  '##....h.....,,.....b....##',
  '##..b.......,,.......x..##',
  '##.tt..tt...,,...tt..tt.##',
  '##.cc..cc...,,...cc..cc.##',
  '##......h...,,..b.......##',
  '##p.........,,.........p##',
  '############,,############',
  '##..........,,..........##',
  '##SSSS.SSSS.,,.SSSS.SSSS##',
  '##SSSS.SSSS.,,.SSSS.SSSS##',
  '##..x.......,,.......x..##',
  '##.....h....,,....h.....##',
  '##SS.SSSS.S.,,.S.SSSS.SS##',
  '##SS.SSSS.S.,,.S.SSSS.SS##',
  '##..b.......,,.......b..##',
  '##..........,,..........##',
  '############,,############',
  '##..........,,..........##',
  '##SSSSSS....,,....SSSSSS##',
  '##SSSSLS....,,....SSSSSS##',
  '##K....S....,,..h.......##',
  '##.....S....,,.....b....##',
  '##SSS..S....,,.....h....##',
  '##..........,,..........##',
  '##.tt..tt...,,...tt..tt.##',
  '##.cc..cc...,,...cc..cc.##',
  '##....b.....,,.....b....##',
  '############,,############',
  '##...b......,,......b...##',
  '##.tt..tt...,,...tt..tt.##',
  '##.cc..cc...,,...cc..cc.##',
  '##..........,,..........##',
  '##.SSS......,,......SSS.##',
  '##.SSS......,,......SSS.##',
  '##.......u..,,..........##',
  '##..........,,..........##',
  '##..........M@..........##',
  '##########################',
];
// granice prostorija (redak zida ispod svake); neprijatelj se budi samo kad si u njegovoj sobi
const LIB_ROOM_WALLS = [12, 22, 32, 42, 53];
const LIB_SKINNER_ROOM = { x0: 2 * T, x1: 24 * T, y0: 1 * T, y1: 12 * T };
// u fazi kazne zidovi se primiču do ovog pravokutnika; poluga ostaje izvan njega
const LIB_SKINNER_SHRUNK = { x0: 5.5 * T, x1: 20.5 * T, y0: 2.5 * T, y1: 10.5 * T };

// šteta je osnovna vrijednost, skalira se kao bossova (TUNING.bossSteta, New Game+)
const LIB_ENEMY = {
  book: { hp: 18, r: 7, coins: 4, dmg: 10, fly: true, stagger: true, hitColor: '#b8362f', dieColor: '#f2e8cc' },
  shusher: { hp: 40, r: 7, coins: 7, dmg: 6, speed: 42, stagger: true, hitColor: '#c2c5d0', dieColor: '#efe5c6' },
  pile: { hp: 70, r: 11, coins: 10, dmg: 22, speed: 24, stagger: false, hitColor: '#efe5c6', dieColor: '#efe5c6' },
};
const SKINNER_PHASE = {
  1: { name: 'Potkrepljenje', color: '224,58,58' },
  2: { name: 'Kazna', color: '155,89,208' },
};
const SKINNER_COMBO = {
  1: { swipe: ['swipe', 'cards'], dash: ['swipe'] },
  2: { swipe: ['swipe', 'shock'], dash: ['swipe', 'shock'] },
};

// sličice Knjižnice grade se pri prvom ulasku, igra.js za njih ne mora znati
const LIB_SPR = {};
function buildLibSprites() {
  if (LIB_SPR.tiles) return;
  const libPal = hexPal(LIB_PALETTE);
  LIB_SPR.tiles = Object.fromEntries(Object.entries(LIB_TILES).map(([k, rows]) => [k, gridToCanvas(rows, libPal, false, 20)]));
  LIB_SPR.book = sideFrames(BOOK, 16);
  LIB_SPR.pile = { normal: gridFrames(PILE, 24, false), flash: gridFrames(PILE, 24, true) };
  LIB_SPR.shusher = buildDirSet(SHUSHER, hexPal(SHUSHER.palette), 16);
  LIB_SPR.skinner = {};
  for (const ph of [1, 2]) LIB_SPR.skinner[ph] = buildDirSet(withKneel(SKINNER_GRID, SKINNER_KNEEL),hexPal({ ...SKINNER_PALETTE, z: phaseHex(SKINNER_PHASE[ph].color) }), 32);
  LIB_SPR.pellet = gridToCanvas(PELLET.grid, hexPal(PELLET.palette), false, 8);
  LIB_SPR.lever = gridFrames(LEVER, 12, false);
}

class LibraryLevel extends CombatLevel {
  constructor() {
    buildLibSprites();
    super({
      map: MAP_LIB, roomWalls: LIB_ROOM_WALLS, saveKey: 'lib', dropKey: 'knjiznica', radioKey: 'knjiznica',
      enemyTypes: LIB_ENEMY, enemyChars: { b: 'book', h: 'shusher', x: 'pile' }, solidChars: 'SLtpM',
      winTitle: 'POTKRIJEPLJENO', winSub: 'Vrata prema laboratoriju su otvorena.',
    });
  }
  floorChar(x, y) { return y < 12 || x === 12 || x === 13 ? ',' : '.'; }
  parseChar(ch, x, y, cx, cy) {
    if (ch === 'K') { this.dsm = { x: cx, y: cy }; return true; }
    if (ch === 'O') { this.skinnerHome = { x: cx - T / 2, y: cy }; return true; }
    if (ch === 'v') this.leverPos = { x: cx, y: cy };
    return false;
  }
  resetBoss() {
    this.lever = { cd: 0, downT: 0, pulls: 0 };
    this.shrink = 0;
    const maxHp = Math.round(TUNING.skinnerHP * ngScale(TUNING.ngBossHP));
    this.boss = this.skinner = {
      x: this.skinnerHome.x, y: this.skinnerHome.y, r: 16, hp: maxHp, maxHp, trail: maxHp, trailDelay: 0,
      phase: 1, face: Math.PI / 2, state: this.bossDead ? 'gone' : 'dormant', t: 0, cd: 0.6, atk: null, flash: 0,
      dmgShown: 0, dmgT: 9, alpha: 1, moving: false, walkT: 0, speedMul: 1, recoverT: 0,
    };
  }
  get arenaBounds() {
    const A = LIB_SKINNER_ROOM, B = LIB_SKINNER_SHRUNK, k = this.shrink;
    return { x0: lerp(A.x0, B.x0, k), x1: lerp(A.x1, B.x1, k), y0: lerp(A.y0, B.y0, k), y1: lerp(A.y1, B.y1, k) };
  }
  tick(dt) {
    const L = this.lever;
    L.cd = Math.max(0, L.cd - dt); L.downT = Math.max(0, L.downT - dt);
    if (this.skinner.phase === 2 && this.fight) this.shrink = Math.min(1, this.shrink + dt / 2.5);
  }
  interactFight(p) {
    const L = this.lever, lp = this.leverPos;
    if (Math.hypot(p.x - lp.x, p.y - lp.y) >= 26) return false;
    if (L.cd > 0) { this.addFloat(lp.x, lp.y - 16, 'Još ne...', '#c9b8ff', 9); Sound.play('empty'); return true; }
    this.pullLever();
    return true;
  }
  // poluga daje pelet koji liječi, ali Skinnera svaki put ubrza
  pullLever() {
    const L = this.lever, lp = this.leverPos, s = this.skinner;
    L.cd = 6; L.downT = 0.6; L.pulls++;
    s.speedMul += TUNING.skinnerUbrzanje;
    // ispada prema sredini sobe, dovoljno daleko da se ne pokupi samim stajanjem kod poluge
    this.heals.push({ x: lp.x - 70, y: lp.y - 40, t: 0, amount: TUNING.peletLijeci, color: '#f08aa8', glow: '240,138,168', img: LIB_SPR.pellet });
    Sound.play('knock');
    this.addFloat(s.x, s.y - 40, `Potkrepljenje! Skinner +${Math.round(TUNING.skinnerUbrzanje * 100)} % brži`, '#ff9a8a', 10);
  }
  updatePickups(p) {
    if (this.dsm && !Progress.d.owned.includes('dsm5') && Math.hypot(p.x - this.dsm.x, p.y - this.dsm.y) < 14) {
      Progress.own('dsm5');
      Sound.play('pickup');
      Toast.push('Pronađeno: DSM-5 (teška)', '#ffb4ae', 3);
      Toast.push('Opremi ga kod aparata za kavu', '#ffd9a0', 3);
    }
  }
  leave() {
    Save.data.level = 3; delete Save.data.lib; Save.write();
    Fade.start(() => setScene(labCard()), 1.2);
  }

  // --- neprijatelji ---
  updateEnemyAI(e, dt, d, toP, walk) {
    if (e.type === 'book') this.updateBook(e, dt, d, toP);
    else if (e.type === 'shusher') this.updateShusher(e, dt, d, toP, walk);
    else this.updatePile(e, dt, d, toP, walk);
  }
  // kruži oko Marina, pa se nacilja (crvena traka) i zaleti ravno
  updateBook(e, dt, d, toP) {
    const p = this.player;
    if (e.state === 'chase') {
      e.orbit += 1.5 * e.spin * dt;
      const tx = p.x + Math.cos(e.orbit) * 58, ty = p.y + Math.sin(e.orbit) * 58;
      const td = Math.hypot(tx - e.x, ty - e.y);
      if (td > 2) { const s = Math.min(td, 95 * dt); e.x += (tx - e.x) / td * s; e.y += (ty - e.y) / td * s; }
      e.face = toP;
      e.cd -= dt;
      if (e.cd <= 0 && d < 110) {
        e.state = 'aim'; e.t = 0; e.face = toP;
        this.hazards.push({ shape: 'rect', x: e.x, y: e.y, ang: toP, len: 120, w: 14, warn: 0.5, life: 0, dmg: 0, t: 0, owner: e });
        Sound.play('windup');
      }
    } else if (e.state === 'aim') {
      if (e.t >= 0.5) { e.state = 'dive'; e.t = 0; e.hit = false; Sound.play('dash'); }
    } else if (e.state === 'dive') {
      const x0 = e.x, y0 = e.y;
      e.x += Math.cos(e.face) * 280 * dt; e.y += Math.sin(e.face) * 280 * dt;
      if (!e.hit && Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r * 0.7 && this.hurtPlayer(bossDmg(e.def.dmg), e.x, e.y)) e.hit = true;
      this.collide(e, true, true);
      const blocked = Math.hypot(e.x - x0, e.y - y0) < 280 * dt * 0.5;
      if (e.t >= 0.42 || blocked) { e.state = 'tired'; e.t = 0; }
    } else if (e.state === 'tired') {
      if (e.t >= 0.9) { e.state = 'chase'; e.t = 0; e.cd = rand(1.6, 2.6); e.orbit = Math.atan2(e.y - p.y, e.x - p.x); }
    }
  }
  // prilazi i ušutka: krug oko nje, pogodak = par sekundi bez napada
  updateShusher(e, dt, d, toP, walk) {
    e.cd -= dt;
    if (e.state === 'chase') {
      if (d > 30) walk(toP, e.def.speed); else e.face = toP;
      if (d < 62 && e.cd <= 0) {
        e.state = 'shush'; e.t = 0;
        this.hazards.push({ shape: 'circle', x: e.x, y: e.y, r: 56, warn: 0.8, life: 0.15, dmg: bossDmg(e.def.dmg), silence: 2.5, t: 0, owner: e, track: e });
        Sound.play('shush');
      }
    } else if (e.state === 'shush') {
      if (e.t >= 1.1) { e.state = 'recover'; e.t = 0; }
    } else if (e.state === 'recover') {
      if (e.t >= 0.7) { e.state = 'chase'; e.t = 0; e.cd = 2.2; }
    }
  }
  // spora, ne posrće; udarac po podu s dugom najavom
  updatePile(e, dt, d, toP, walk) {
    e.cd -= dt;
    if (e.state === 'chase') {
      if (d > 26) walk(toP, e.def.speed); else e.face = toP;
      if (d < 48 && e.cd <= 0) {
        e.state = 'windup'; e.t = 0;
        this.hazards.push({ shape: 'circle', x: e.x, y: e.y, r: 44, warn: 0.95, life: 0.15, dmg: bossDmg(e.def.dmg), t: 0, owner: e });
        Sound.play('windup');
      }
    } else if (e.state === 'windup') {
      if (e.t >= 0.95) { e.state = 'slam'; e.t = 0; this.shake = Math.max(this.shake, 5); Sound.play('slam'); this.parts.burst(e.x, e.y, 14, '#efe5c6', 140, 0.5, 3); }
    } else if (e.state === 'slam') {
      if (e.t >= 0.25) { e.state = 'recover'; e.t = 0; }
    } else if (e.state === 'recover') {
      if (e.t >= 1.0) { e.state = 'chase'; e.t = 0; e.cd = 1.4; }
    }
  }

  // --- Skinner ---
  startFight() {
    this.fight = true;
    Music.set('boss');
    const s = this.skinner; s.state = 'intro'; s.t = 0;
    this.banner = { title: 'B. F. SKINNER', sub: '„Ponašanje je funkcija posljedica.“', t: 0 };
    Sound.play('gate'); Sound.play('roar'); this.shake = 10;
    radio('skinner');
  }
  damageBoss(dmg) {
    const s = this.skinner, p = this.player;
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
    this.parts.burst(s.x, s.y - 8, behind ? 14 : 8, `rgb(${SKINNER_PHASE[s.phase].color})`, 140, 0.35, 3);
    this.shake = Math.max(this.shake, behind ? 4 : 2.5);
    this.hitStop = Math.max(this.hitStop, behind ? 0.08 : 0.05);
    if (s.hp <= 0) { s.hp = 0; this.killSkinner(); }
    else if (s.phase === 1 && s.hp <= s.maxHp / 2) this.startPunishment();
    else if (crit) { s.state = 'recover'; s.t = 0; s.recoverT = 0.5; }
    else addPosture(this, s, dmg, behind);
  }
  startPunishment() {
    const s = this.skinner, p = this.player;
    s.state = 'transition'; s.t = 0; s.atk = null;
    Progress.add(TUNING.novciciFazaSkinner);
    Sound.play('coin');
    this.addFloat(p.x, p.y - 30, `+${novcici(TUNING.novciciFazaSkinner)}`, COIN_COLOR, 11);
    this.hazards = []; this.projs = [];
    const a = Math.atan2(p.y - s.y, p.x - s.x);
    if (Math.hypot(p.x - s.x, p.y - s.y) < 100) { p.kvx = Math.cos(a) * 300; p.kvy = Math.sin(a) * 300; }
    this.shake = 12;
    this.parts.burst(s.x, s.y, 40, `rgb(${SKINNER_PHASE[2].color})`, 260, 0.9, 4);
    Sound.play('phase');
    Music.set('boss2');
    this.banner = { title: 'KAZNA', sub: '„Struja je pozitivna kazna. Bez peleta, negativna.“', t: 0 };
  }
  killSkinner() {
    const s = this.skinner;
    s.state = 'dying'; s.t = 0; s.atk = null;
    Music.set(null);
    this.hazards = []; this.projs = [];
    this.slowT = 1.2; this.shake = 14;
    this.bossDead = true; this.winT = 0;
    Save.data.lib = { ...Save.data.lib, boss: true };
    Progress.own('kutija');
    Progress.add(TUNING.novciciSkinner);
    Toast.push(`+${novcici(TUNING.novciciSkinner)}`, COIN_COLOR, 3);
    Toast.push('Novo oružje: Skinnerova kutija (aparat za kavu)', '#ffd9a0', 4);
    Sound.play('bossdie');
  }
  skinnerAttack(name, chained = false) {
    const s = this.skinner, p = this.player, A = { name, t: 0, stage: 'wind', w: 0, hit: false, d: 0 };
    s.state = 'attack'; s.t = 0; s.atk = A; s.last = name;
    const from = this.hazards.length;
    const H = h => this.hazards.push(Object.assign({ t: 0, life: 0.12, dmg: 0, x: s.x, y: s.y, ang: s.face, owner: s }, h));
    if (name === 'swipe') {
      A.w = bossWind(0.55);
      H({ shape: 'arc', r: 54, half: 1.05, warn: A.w, dmg: bossDmg(18), track: s, lockFrac: 0.6 });
    } else if (name === 'cards') {
      A.w = bossWind(0.6);
    } else if (name === 'dash') {
      A.w = bossWind(0.6); A.len = clamp(Math.hypot(p.x - s.x, p.y - s.y) + 60, 120, 260);
      H({ shape: 'rect', w: 2 * (s.r + 5), len: A.len, warn: A.w, life: 0, track: s, lockFrac: 0.7 });
    } else if (name === 'shock') {
      A.w = bossWind(0.95);
      H({ shape: 'circle', r: 30, x: p.x, y: p.y, warn: A.w, dmg: bossDmg(16), life: 0.15 });
      for (let i = 0; i < 2; i++) {
        const a = rand(0, TAU), rr = rand(36, 60);
        H({ shape: 'circle', r: 30, x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr, warn: A.w, dmg: bossDmg(16), life: 0.15 });
      }
    }
    applyAttackTiming(this, s, A, from, chained);
    Sound.play('windup');
  }
  updateSkinnerAttack(dt) {
    const s = this.skinner, p = this.player, A = s.atk;
    A.t += dt;
    const toP = Math.atan2(p.y - s.y, p.x - s.x);
    const done = rec => {
      const next = nextInChain(s, SKINNER_COMBO, Math.hypot(p.x - s.x, p.y - s.y), 'dash');
      if (next) { this.skinnerAttack(next, true); return; }
      s.state = 'recover'; s.t = 0; s.recoverT = rec; s.atk = null;
    };
    if (A.stage === 'wind') {
      if (A.t < A.w * 0.65 && A.name !== 'shock') s.face = turnToward(s.face, toP, TUNING.bossNisanjenje * dt);
      if (A.t < A.w) return;
      A.stage = 'go'; A.t = 0;
      if (A.name === 'cards') {
        Sound.play('proj');
        for (let i = -2; i <= 2; i++) {
          const a = s.face + i * 0.22;
          this.projs.push({ x: s.x + Math.cos(a) * 14, y: s.y - 6 + Math.sin(a) * 14, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, r: 4, dmg: bossDmg(9), life: 2.2, ang: a });
        }
      } else if (A.name === 'dash') Sound.play('dash');
      else if (A.name === 'swipe') Sound.play('swing');
      return;
    }
    if (A.name === 'dash') {
      const st = 480 * dt;
      s.x += Math.cos(s.face) * st; s.y += Math.sin(s.face) * st; A.d += st;
      if (!A.hit && Math.hypot(p.x - s.x, p.y - s.y) < s.r + p.r * 0.6 && this.hurtPlayer(bossDmg(16), s.x, s.y)) A.hit = true;
      const b = this.arenaBounds;
      if (A.d >= A.len || s.x < b.x0 + s.r || s.x > b.x1 - s.r || s.y < b.y0 + s.r || s.y > b.y1 - s.r) done(0.85);
    } else if (A.t >= 0.15) done(A.name === 'shock' ? 0.7 : 0.6);
  }
  decideSkinner(d) {
    const s = this.skinner;
    const near = s.phase === 2 ? { swipe: 3, shock: 2 } : { swipe: 4, cards: 1 };
    const far = s.phase === 2 ? { cards: 2, dash: 2, shock: 3 } : { cards: 3, dash: 2 };
    let name = weightedPick(d < 75 ? near : far);
    if (name === s.last) name = weightedPick(d < 75 ? near : far);
    rollChain(s);
    if (name === 'swipe' && d > 64) { s.state = 'approach'; s.t = 0; return; }
    this.skinnerAttack(name);
  }
  updateBoss(dt) {
    const s = this.skinner, p = this.player;
    s.flash = Math.max(0, s.flash - dt);
    s.dmgT += dt;
    if (s.trailDelay > 0) s.trailDelay -= dt;
    else if (s.trail > s.hp) s.trail = Math.max(s.hp, s.trail - s.maxHp * 0.35 * dt);
    if (!this.fight && s.state !== 'dying') return;
    s.t += dt;
    updatePosture(s, dt);
    const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const spd = 52 * s.speedMul * TUNING.bossBrzinaKretanja;
    const step = sp => { s.x += Math.cos(s.face) * sp * dt; s.y += Math.sin(s.face) * sp * dt; };
    const x0 = s.x, y0 = s.y;
    switch (s.state) {
      case 'intro':
        s.face = turnToward(s.face, toP, 3 * dt);
        if (s.t > 1.3) { s.state = 'idle'; s.t = 0; s.cd = 0.5; }
        break;
      case 'idle':
        s.face = turnToward(s.face, toP, TUNING.skinnerOkretanje * dt);
        if (d > 70) step(spd * 0.6);
        s.cd -= dt * s.speedMul;
        if (s.cd <= 0) this.decideSkinner(d);
        break;
      case 'approach':
        s.face = turnToward(s.face, toP, TUNING.skinnerOkretanje * 1.5 * dt);
        step(spd * 1.3);
        if (d <= 60) this.skinnerAttack('swipe');
        else if (s.t > 1.8) this.skinnerAttack('dash');
        break;
      case 'attack':
        this.updateSkinnerAttack(dt);
        break;
      case 'recover':
        if (s.t >= s.recoverT) { s.state = 'idle'; s.t = 0; s.cd = rand(...TUNING.skinnerPauza); }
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
        if (Math.random() < 40 * dt) this.parts.add(s.x + rand(-14, 14), s.y + rand(-24, 6), rand(-20, 20), rand(-60, -20), 1.2, pick(['#f08aa8', '#ffffff', '#e03a3a']), 3, 0.5);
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
  floorImg(x, y, ch) {
    const L = LIB_SPR.tiles, ab = (x + y) & 1 ? 'B' : 'A';
    const carpet = ch === ',' || ch === 'D' || ch === 'E' || ch === 'v' || (ch === 'M' && (x === 12 || x === 13));
    return L[(carpet ? 'carpet' : 'floor') + ab];
  }
  drawTile(c, x, y) {
    const ch = this.tile(x, y), px = x * T, py = y * T, L = LIB_SPR.tiles;
    if (ch === '#') {
      const below = this.tile(x, y + 1);
      c.drawImage(below === '#' || below === 'E' ? L.wallTop : L.wallFace, px, py);
      return;
    }
    if (ch === 'E' && !this.bossDead) { c.drawImage(L.door, px, py); return; }
    c.drawImage(this.floorImg(x, y, ch), px, py);
    if (ch === 'S' || ch === 'L') {
      c.drawImage('SL'.includes(this.tile(x, y + 1)) ? L.shelfTop : L.shelfBottom, px, py);
      if (ch === 'L') c.drawImage(L.ladder, px, py);
    }
    else if (ch === 't') c.drawImage(L.table, px, py);
    else if (ch === 'c') c.drawImage(L.chair, px, py);
    else if (ch === 'p') c.drawImage(L.bookPile, px, py);
    else if (ch === 'v') {
      const img = LIB_SPR.lever[this.lever.downT > 0 ? 'down' : 'up'];
      c.drawImage(img, px + 4, py + 6);
    }
  }
  drawEnemy(c, e) {
    const flash = e.flash > 0 ? 'flash' : 'normal';
    if (e.type === 'book') {
      const hover = e.state === 'dive' ? 6 : 12 + Math.sin(this.time * 6 + e.home.x) * 2;
      shadow(c, e.x, e.y + 2, 6, 2.5);
      const frame = e.state === 'dive' || e.state === 'aim' ? 'dive' : Math.floor(this.time * 8 + e.home.y) % 2 ? 'fly2' : 'fly1';
      const side = Math.cos(e.face) > 0 ? 'right' : 'left';
      const jx = e.state === 'aim' ? Math.round(rand(-1, 1)) : 0;
      c.drawImage(LIB_SPR.book[flash][side][frame], Math.round(e.x - 8) + jx, Math.round(e.y - 8 - hover));
    } else if (e.type === 'shusher') {
      const name = e.state === 'shush' ? 'shush' : null;
      drawCharacter(c, LIB_SPR.shusher, e.x, e.y, e.face, { frame: walkFrame(e.walkT, e.moving), name, flash: e.flash > 0 });
      if (e.state === 'shush' && e.t < 0.8) {
        c.font = font(8, FONT_UI, '900'); c.textAlign = 'center'; c.fillStyle = '#c9b8ff';
        c.fillText('Pssst...', e.x, e.y - 26);
      }
    } else {
      shadow(c, e.x, e.y + 4, 11, 4);
      const frame = e.state === 'windup' ? 'windup' : e.state === 'slam' || (e.state === 'recover' && e.t < 0.3) ? 'slam' : Math.floor(this.time * 2.5 + e.home.x) % 2 ? 'idle2' : 'idle1';
      const jx = e.state === 'windup' && e.t > 0.5 ? Math.round(rand(-1, 1)) : 0;
      c.drawImage(LIB_SPR.pile[flash][frame], Math.round(e.x - 12) + jx, Math.round(e.y + 6 - 24));
    }
    this.drawEnemyHp(c, e, e.y - (e.type === 'book' ? 32 : 30));
  }
  skinnerFrame(s) {
    if (s.state === 'broken') return 'kneel';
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
      const col = SKINNER_PHASE[s.phase].color;
      const ag = c.createRadialGradient(s.x, s.y - 8, 6, s.x, s.y - 8, 38);
      ag.addColorStop(0, `rgba(${col},0.5)`); ag.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = ag; c.beginPath(); c.arc(s.x, s.y - 8, 38, 0, TAU); c.fill();
    }
    shadow(c, s.x, feetY - 3, 12, 4);
    const set = LIB_SPR.skinner[s.phase][s.flash > 0 ? 'flash' : 'normal'];
    const dir = set[dirFromAngle(s.face)], img = dir[this.skinnerFrame(s)] || dir.windup;
    const jx = winding ? Math.round(rand(-1, 1)) : 0;
    c.drawImage(img, Math.round(s.x - img.width / 2) + jx, Math.round(feetY - img.height));
    c.restore();
    if (s.state === 'recover' || s.state === 'broken') drawDizzyStars(c, s.x, s.y - 44, this.time);
  }
  // izvan granica u fazi kazne: električni pod
  drawArenaFx(c) {
    if (!this.fight || this.shrink <= 0) return;
    const A = LIB_SKINNER_ROOM, b = this.arenaBounds, a = 0.25 + Math.sin(this.time * 12) * 0.06;
    c.fillStyle = `rgba(155,89,208,${a})`;
    c.fillRect(A.x0, A.y0, A.x1 - A.x0, b.y0 - A.y0);
    c.fillRect(A.x0, b.y1, A.x1 - A.x0, A.y1 - b.y1);
    c.fillRect(A.x0, b.y0, b.x0 - A.x0, b.y1 - b.y0);
    c.fillRect(b.x1, b.y0, A.x1 - b.x1, b.y1 - b.y0);
    c.strokeStyle = `rgba(230,200,255,${0.6 + Math.random() * 0.3})`; c.lineWidth = 2;
    c.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  }
  drawPickups(c) {
    if (!this.dsm || Progress.d.owned.includes('dsm5')) return;
    c.fillStyle = `rgba(155,89,208,${0.25 + Math.sin(this.time * 4) * 0.1})`; circle(c, this.dsm.x, this.dsm.y, 11);
    c.drawImage(SPR.weapons.dsm5.icon, Math.round(this.dsm.x - 8), Math.round(this.dsm.y - 10 + Math.sin(this.time * 3) * 1.5));
  }
  drawProj(c, pr) {
    c.save(); c.translate(pr.x, pr.y); c.rotate(pr.ang + this.time * 12);
    c.fillStyle = '#f2e8cc'; c.fillRect(-4, -3, 8, 6);
    c.fillStyle = '#b8362f'; c.fillRect(-3, -1, 6, 1);
    c.restore();
  }
  drawBossBar(c) {
    const s = this.skinner, ph = SKINNER_PHASE[s.phase];
    drawBossBar(c, 'B. F. Skinner, Gospodar Kutije', `Faza ${s.phase} · ${ph.name}`, ph.color, s, [0.5]);
  }
  fightHint(p) {
    const lp = this.leverPos;
    if (Math.hypot(p.x - lp.x, p.y - lp.y) >= 26) return null;
    return this.lever.cd > 0 ? 'Poluga se puni...' : isTouch() ? 'KAVA: povuci polugu' : 'E: povuci polugu';
  }
}
