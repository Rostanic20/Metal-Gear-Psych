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
  book: { hp: 18, r: 7, coins: 8, dmg: 10, fly: true, stagger: true },
  shusher: { hp: 40, r: 7, coins: 15, dmg: 6, speed: 42, stagger: true },
  pile: { hp: 70, r: 11, coins: 20, dmg: 22, speed: 24, stagger: false },
};
const SKINNER_PHASE = {
  1: { name: 'Potkrepljenje', color: '224,58,58' },
  2: { name: 'Kazna', color: '155,89,208' },
};

// sličice Knjižnice grade se pri prvom ulasku, igra.js za njih ne mora znati
const LIB_SPR = {};
function buildLibSprites() {
  if (LIB_SPR.tiles) return;
  const libPal = hexPal(LIB_PALETTE);
  LIB_SPR.tiles = Object.fromEntries(Object.entries(LIB_TILES).map(([k, rows]) => [k, gridToCanvas(rows, libPal, false, 20)]));
  const frames = (P, w, white) => {
    const pal = hexPal(P.palette), out = {};
    for (const [f, rows] of Object.entries(P)) if (Array.isArray(rows)) out[f] = gridToCanvas(rows, pal, white, w);
    return out;
  };
  const mirrored = set => Object.fromEntries(Object.entries(set).map(([k, cv]) => [k, mirrorCanvas(cv)]));
  // knjiga gleda lijevo, desno je zrcalo
  const book = frames(BOOK, 16, false), bookW = frames(BOOK, 16, true);
  LIB_SPR.book = { normal: { left: book, right: mirrored(book) }, flash: { left: bookW, right: mirrored(bookW) } };
  LIB_SPR.pile = { normal: frames(PILE, 24, false), flash: frames(PILE, 24, true) };
  LIB_SPR.shusher = buildDirSet(SHUSHER, hexPal(SHUSHER.palette), 16);
  LIB_SPR.skinner = {};
  for (const ph of [1, 2]) {
    const z = '#' + SKINNER_PHASE[ph].color.split(',').map(n => (+n).toString(16).padStart(2, '0')).join('');
    LIB_SPR.skinner[ph] = buildDirSet(SKINNER_GRID, hexPal({ ...SKINNER_PALETTE, z }), 32);
  }
  LIB_SPR.pellet = gridToCanvas(PELLET.grid, hexPal(PELLET.palette), false, 8);
  LIB_SPR.lever = frames(LEVER, 12, false);
}

class LibraryLevel {
  constructor() {
    buildLibSprites();
    this.parse();
    this.time = 0; this.saveT = 0;
    this.radioPending = 'knjiznica';
    this.skinnerDead = !!(Save.data.lib && Save.data.lib.skinner);
    // sobe kojima je izlaz otvoren; ostaju otvorene i nakon smrti i odmora, kao prečaci u soulsu
    const lib = Save.data.lib;
    this.open = new Set((lib && lib.rooms === LIB_ROOM_WALLS.length && lib.open) || []);
    this.gateHintT = 0;
    this.reset();
  }
  parse() {
    this.grid = MAP_LIB.map(r => r.split(''));
    this.h = this.grid.length; this.w = this.grid[0].length;
    this.enemyDefs = [];
    for (let y = 0; y < this.h; y++) {
      if (this.grid[y].length !== this.w) console.warn('MAP_LIB: red ' + y + ' ima krivu duljinu');
      for (let x = 0; x < this.w; x++) {
        const ch = this.grid[y][x], cx = (x + 0.5) * T, cy = (y + 0.5) * T;
        const floor = y < 12 || x === 12 || x === 13 ? ',' : '.';
        if (ch === '@') { this.spawn = { x: cx, y: cy }; this.grid[y][x] = floor; }
        else if (ch === 'M') this.machine = { x: cx, y: cy + 4 };
        else if (ch === 'K') { this.dsm = { x: cx, y: cy }; this.grid[y][x] = floor; }
        else if (ch === 'v') this.leverPos = { x: cx, y: cy };
        else if (ch === 'u') { this.dummyPos = { x: cx, y: cy }; this.grid[y][x] = floor; }
        else if (ch === 'O') { this.skinnerHome = { x: cx - T / 2, y: cy }; this.grid[y][x] = floor; }
        else if (ch === 'b' || ch === 'h' || ch === 'x') {
          this.enemyDefs.push({ type: { b: 'book', h: 'shusher', x: 'pile' }[ch], x: cx, y: cy });
          this.grid[y][x] = floor;
        }
      }
    }
  }
  reset() {
    this.player = new Hero(this, this.spawn.x, this.spawn.y);
    this.menu = null;
    Music.set(null);
    // lutka za vježbu kraj ulaza: prima udarce i povremeno "zamahne" bez štete da se uvježba roll
    this.dummy = { ...this.dummyPos, r: 10, flash: 0, cd: 1.5 };
    this.resetEnemies();
    this.lever = { cd: 0, downT: 0, pulls: 0 };
    this.fight = false; this.shrink = 0; this.state = 'play'; this.deadT = 0; this.respawning = false;
    this.hazards = []; this.projs = []; this.pellets = []; this.parts = new Particles(); this.floats = [];
    this.shake = 0; this.slowT = 0; this.hitStop = 0; this.banner = null; this.leaving = false; this.restT = 0;
    this.winT = null;
    const maxHp = Math.round(TUNING.skinnerHP * ngScale(TUNING.ngBossHP));
    this.skinner = {
      x: this.skinnerHome.x, y: this.skinnerHome.y, r: 16, hp: maxHp, maxHp, trail: maxHp, trailDelay: 0,
      phase: 1, face: Math.PI / 2, state: this.skinnerDead ? 'gone' : 'dormant', t: 0, cd: 0.6, atk: null, flash: 0,
      dmgShown: 0, dmgT: 9, alpha: 1, moving: false, walkT: 0, speedMul: 1, recoverT: 0,
    };
  }
  resetEnemies() {
    const hpMul = ngScale(TUNING.ngBossHP);
    this.enemies = this.enemyDefs.map(d => {
      const def = LIB_ENEMY[d.type];
      return {
        type: d.type, def, x: d.x, y: d.y, home: { x: d.x, y: d.y }, room: this.roomOf(d.y),
        r: def.r, hp: Math.round(def.hp * hpMul), maxHp: Math.round(def.hp * hpMul),
        state: 'idle', t: 0, cd: rand(0.5, 1.5), face: Math.PI / 2, flash: 0, kvx: 0, kvy: 0,
        orbit: rand(0, TAU), spin: Math.random() < 0.5 ? -1 : 1, walkT: 0, moving: false, dead: false, hitShown: 0,
      };
    });
  }
  roomOf(y) { const ty = Math.floor(y / T); return LIB_ROOM_WALLS.filter(w => ty > w).length; }
  // izlaz iz sobe je prolaz u zidu iznad nje; zaključan dok je u sobi itko živ
  gateLocked(ty) {
    const i = LIB_ROOM_WALLS.indexOf(ty);
    return i >= 0 && !this.skinnerDead && !this.open.has(i + 1);
  }
  openGate(room) {
    this.open.add(room);
    Save.data.lib = { ...Save.data.lib, open: [...this.open], rooms: LIB_ROOM_WALLS.length };
    Save.write();
    const gx = 13 * T, gy = LIB_ROOM_WALLS[room - 1] * T + T / 2;
    this.parts.burst(gx, gy, 20, '#ff8a70', 120, 0.6, 3);
    this.addFloat(gx, gy - 10, 'Prolaz otvoren', '#9dffc8', 11);
    Sound.play('checkpoint');
  }
  gateHint(p) {
    this.gateHintT = Math.max(0, this.gateHintT - STEP);
    const ty = Math.floor((p.y - p.r - 3) / T);
    if (this.gateHintT > 0 || !this.gateLocked(ty) || Math.abs(p.x - 13 * T) > T * 1.5) return;
    const n = this.roomLeft(this.roomOf(p.y));
    this.addFloat(p.x, p.y - 30, `Zaključano: još ${n} ${n === 1 ? 'neprijatelj' : 'neprijatelja'}`, '#ffb4ae', 10);
    this.gateHintT = 2.5;
  }
  roomLeft(room) { return this.enemies.filter(e => !e.dead && e.room === room).length; }

  // --- prostor ---
  tile(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.grid[y][x]; }
  // fly: leteće knjige prelaze preko namještaja; enemy: neprijatelji ne ulaze u Skinnerovu sobu
  solidFor(ch, fly, enemy, ty) {
    if (ch === '#') return true;
    if (this.gateLocked(ty)) return true;
    if (ch === 'E') return !this.skinnerDead || enemy;
    if (ch === 'D') return this.fight || enemy;
    if (fly) return false;
    return 'SLtpM'.includes(ch);
  }
  collide(e, fly, enemy) {
    for (let pass = 0; pass < 2; pass++) {
      const x0 = Math.floor((e.x - e.r) / T), x1 = Math.floor((e.x + e.r) / T);
      const y0 = Math.floor((e.y - e.r) / T), y1 = Math.floor((e.y + e.r) / T);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (!this.solidFor(this.tile(tx, ty), fly, enemy, ty)) continue;
        const cx = clamp(e.x, tx * T, tx * T + T), cy = clamp(e.y, ty * T, ty * T + T);
        const dx = e.x - cx, dy = e.y - cy, d = Math.hypot(dx, dy);
        if (d >= e.r) continue;
        if (d > 0.0001) { e.x = cx + dx / d * e.r; e.y = cy + dy / d * e.r; continue; }
        // središte je ušlo u pločicu: van najkraćim putem
        const l = e.x - tx * T, rr = tx * T + T - e.x, u = e.y - ty * T, dn = ty * T + T - e.y, m = Math.min(l, rr, u, dn);
        if (m === l) e.x = tx * T - e.r; else if (m === rr) e.x = tx * T + T + e.r;
        else if (m === u) e.y = ty * T - e.r; else e.y = ty * T + T + e.r;
      }
    }
  }
  get arenaBounds() {
    const A = LIB_SKINNER_ROOM, B = LIB_SKINNER_SHRUNK, k = this.shrink;
    return { x0: lerp(A.x0, B.x0, k), x1: lerp(A.x1, B.x1, k), y0: lerp(A.y0, B.y0, k), y1: lerp(A.y1, B.y1, k) };
  }
  clampPos(e) {
    this.collide(e, false, false);
    if (this.fight) {
      const b = this.arenaBounds;
      e.x = clamp(e.x, b.x0 + e.r, b.x1 - e.r); e.y = clamp(e.y, b.y0 + e.r, b.y1 - e.r);
    }
  }
  addFloat(x, y, text, color, size = 11) { this.floats.push({ x, y, text, color, size, t: 0 }); }
  skinnerAlive() { const s = this.skinner.state; return s !== 'dying' && s !== 'gone'; }

  // --- veza s junakom ---
  hurtPlayer(dmg, sx, sy) {
    const p = this.player;
    if (this.state !== 'play' || !p.hurt(dmg, sx, sy)) return false;
    this.shake = Math.max(this.shake, 6);
    this.parts.burst(p.x, p.y, 10, '#ff4d4d', 120, 0.4, 3);
    Sound.play('hurt');
    if (p.state === 'dead') {
      this.state = 'dead'; this.deadT = 0;
      Save.data.deaths++;
      // iz Skinnerove sobe se ne može izaći bez nove borbe: novčići ostaju ispred magle
      if (this.fight) dropCoins('knjiznica', 13 * T, 13.75 * T); else dropCoins('knjiznica', p.x, p.y);
      Music.set(null);
      Sound.play('death');
    }
    return true;
  }
  lockTarget() {
    const p = this.player, s = this.skinner;
    if (this.fight && this.skinnerAlive() && Math.hypot(s.x - p.x, s.y - p.y) < 200) return s;
    let best = null, bd = 110;
    const room = this.roomOf(p.y);
    for (const e of this.enemies) {
      if (e.dead || e.room !== room) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    const dm = this.dummy;
    if (!best && Math.hypot(dm.x - p.x, dm.y - p.y) < 60) return dm;
    return best;
  }
  heroStrike(hero, dmg) {
    let any = false;
    const dm = this.dummy;
    if (hero.inReach(dm.x, dm.y, dm.r)) {
      dm.flash = 0.12; this.hitStop = Math.max(this.hitStop, 0.05);
      Sound.play('hit');
      this.parts.burst(dm.x, dm.y, 6, '#d9c49a', 110, 0.3, 3);
      this.addFloat(dm.x, dm.y - 18, String(dmg), '#ffe9a8');
      any = true;
    }
    for (const e of this.enemies) {
      if (e.dead || !hero.inReach(e.x, e.y, e.r)) continue;
      this.damageEnemy(e, dmg, hero);
      any = true;
    }
    const s = this.skinner;
    if (this.fight && this.skinnerAlive() && hero.inReach(s.x, s.y, s.r)) { this.damageSkinner(dmg); any = true; }
    return any;
  }
  interact() {
    const p = this.player, m = this.machine, L = this.lever, lp = this.leverPos;
    if (!this.fight && Math.hypot(p.x - m.x, p.y - m.y) < 30) {
      // kao lomača u soulsu: nema odmora dok te netko u sobi napada
      const room = this.roomOf(p.y);
      if (this.enemies.some(e => !e.dead && e.room === room && e.state !== 'idle')) {
        this.addFloat(p.x, p.y - 26, 'Ne sad, napadaju te!', '#ffb4ae', 10);
        Sound.play('empty');
        return true;
      }
      p.restore();
      this.resetEnemies();
      this.hazards = []; this.projs = [];
      this.restT = 1.2;
      Sound.play('rest');
      this.parts.burst(m.x, m.y - 14, 16, '#ffd9a0', 50, 0.8, 3);
      this.menu = new RestMenu(p);
      return true;
    }
    if (this.fight && this.skinnerAlive() && Math.hypot(p.x - lp.x, p.y - lp.y) < 26) {
      if (L.cd > 0) { this.addFloat(lp.x, lp.y - 16, 'Još ne...', '#c9b8ff', 9); Sound.play('empty'); return true; }
      this.pullLever();
      return true;
    }
    return false;
  }
  // poluga daje pelet koji liječi, ali Skinnera svaki put ubrza
  pullLever() {
    const L = this.lever, lp = this.leverPos, s = this.skinner;
    L.cd = 6; L.downT = 0.6; L.pulls++;
    s.speedMul += TUNING.skinnerUbrzanje;
    // ispada prema sredini sobe, dovoljno daleko da se ne pokupi samim stajanjem kod poluge
    this.pellets.push({ x: lp.x - 70, y: lp.y - 40, t: 0 });
    Sound.play('knock');
    this.addFloat(s.x, s.y - 40, `Potkrepljenje! Skinner +${Math.round(TUNING.skinnerUbrzanje * 100)} % brži`, '#ff9a8a', 10);
  }

  // --- neprijatelji ---
  damageEnemy(e, dmg, hero) {
    e.hp -= dmg; e.flash = 0.12; e.hitShown = 2;
    this.hitStop = Math.max(this.hitStop, 0.04);
    Sound.play('hit');
    this.parts.burst(e.x, e.y - 6, 7, e.type === 'pile' ? '#efe5c6' : e.type === 'book' ? '#b8362f' : '#c2c5d0', 110, 0.3, 3);
    this.addFloat(e.x, e.y - 22, String(dmg), '#ffe9a8');
    if (e.hp <= 0) { this.killEnemy(e); return; }
    if (e.def.stagger) {
      const a = Math.atan2(e.y - hero.y, e.x - hero.x);
      e.kvx = Math.cos(a) * 150; e.kvy = Math.sin(a) * 150;
      this.hazards = this.hazards.filter(h => h.owner !== e);
      e.state = 'stagger'; e.t = 0;
    }
  }
  killEnemy(e) {
    e.dead = true;
    this.hazards = this.hazards.filter(h => h.owner !== e);
    if (!this.open.has(e.room) && !this.roomLeft(e.room)) this.openGate(e.room);
    this.parts.burst(e.x, e.y - 6, 18, e.type === 'book' ? '#f2e8cc' : '#efe5c6', 150, 0.6, 3);
    Progress.add(e.def.coins);
    Sound.play('coin');
    this.addFloat(e.x, e.y - 42, `+${novcici(e.def.coins)}`, COIN_COLOR, 10);
  }
  updateEnemy(e, dt) {
    const p = this.player, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const here = this.roomOf(p.y) === e.room && this.state === 'play';
    e.t += dt; e.flash = Math.max(0, e.flash - dt); e.hitShown = Math.max(0, e.hitShown - dt);
    e.moving = false;
    const walk = (ang, sp) => { e.x += Math.cos(ang) * sp * dt; e.y += Math.sin(ang) * sp * dt; e.face = ang; e.moving = true; e.walkT += dt; };
    if (e.state === 'stagger') {
      if (e.t > 0.3) { e.state = 'chase'; e.t = 0; e.cd = Math.max(e.cd, 0.6); }
    } else if (e.state === 'idle') {
      if (here && d < 120) { e.state = 'chase'; e.t = 0; }
      else if (Math.hypot(e.home.x - e.x, e.home.y - e.y) > 4) walk(Math.atan2(e.home.y - e.y, e.home.x - e.x), 40);
    } else if (!here) {
      this.hazards = this.hazards.filter(h => h.owner !== e);
      e.state = 'idle'; e.t = 0;
    } else if (e.type === 'book') this.updateBook(e, dt, d, toP);
    else if (e.type === 'shusher') this.updateShusher(e, dt, d, toP, walk);
    else this.updatePile(e, dt, d, toP, walk);
    e.x += e.kvx * dt; e.y += e.kvy * dt;
    const k = Math.exp(-9 * dt); e.kvx *= k; e.kvy *= k;
    this.collide(e, !!e.def.fly, true);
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
    Sound.play('gate'); Sound.play('phase');
    radio('skinner');
  }
  damageSkinner(dmg) {
    const s = this.skinner, p = this.player;
    if (s.state === 'intro' || s.state === 'transition') { this.parts.burst(s.x, s.y, 4, '#ffffff', 80, 0.2, 2); return; }
    const behind = Math.abs(angDiff(s.face, Math.atan2(p.y - s.y, p.x - s.x))) > 1.75;
    if (behind) { dmg = Math.round(dmg * TUNING.udaracSLedja); this.addFloat(s.x, s.y - 34, 'S LEĐA!', '#ffe9a8', 10); }
    s.hp -= dmg; s.flash = 0.12; s.trailDelay = 0.7;
    s.dmgShown = s.dmgT < 1.5 ? s.dmgShown + dmg : dmg; s.dmgT = 0;
    Sound.play('hit');
    this.parts.burst(s.x, s.y - 8, behind ? 14 : 8, `rgb(${SKINNER_PHASE[s.phase].color})`, 140, 0.35, 3);
    this.shake = Math.max(this.shake, behind ? 4 : 2.5);
    this.hitStop = behind ? 0.08 : 0.05;
    if (s.hp <= 0) { s.hp = 0; this.killSkinner(); }
    else if (s.phase === 1 && s.hp <= s.maxHp / 2) this.startPunishment();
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
    this.banner = { title: 'KAZNA', sub: '„Struja je pozitivna kazna. Bez peleta, negativna.“', t: 0 };
  }
  killSkinner() {
    const s = this.skinner;
    s.state = 'dying'; s.t = 0; s.atk = null;
    Music.set(null);
    this.hazards = []; this.projs = [];
    this.slowT = 1.2; this.shake = 14;
    this.skinnerDead = true; this.winT = 0;
    Save.data.lib = { ...Save.data.lib, skinner: true };
    Progress.own('kutija');
    Progress.add(TUNING.novciciSkinner);
    Toast.push(`+${novcici(TUNING.novciciSkinner)}`, COIN_COLOR, 3);
    Toast.push('Novo oružje: Skinnerova kutija (aparat za kavu)', '#ffd9a0', 4);
    Sound.play('bossdie');
  }
  skinnerAttack(name) {
    const s = this.skinner, p = this.player, A = { name, t: 0, stage: 'wind', w: 0, hit: false, d: 0 };
    s.state = 'attack'; s.t = 0; s.atk = A; s.last = name;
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
    Sound.play('windup');
  }
  updateSkinnerAttack(dt) {
    const s = this.skinner, p = this.player, A = s.atk;
    A.t += dt;
    const toP = Math.atan2(p.y - s.y, p.x - s.x);
    const done = rec => { s.state = 'recover'; s.t = 0; s.recoverT = rec; s.atk = null; };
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
    if (name === 'swipe' && d > 64) { s.state = 'approach'; s.t = 0; return; }
    this.skinnerAttack(name);
  }
  updateSkinner(dt) {
    const s = this.skinner, p = this.player;
    s.flash = Math.max(0, s.flash - dt);
    s.dmgT += dt;
    if (s.trailDelay > 0) s.trailDelay -= dt;
    else if (s.trail > s.hp) s.trail = Math.max(s.hp, s.trail - s.maxHp * 0.35 * dt);
    if (!this.fight && s.state !== 'dying') return;
    s.t += dt;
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
    if (this.skinnerAlive()) {
      this.collide(s, false, false);
      const b = this.arenaBounds;
      s.x = clamp(s.x, b.x0 + s.r, b.x1 - s.r); s.y = clamp(s.y, b.y0 + s.r, b.y1 - s.r);
    }
    s.moving = Math.hypot(s.x - x0, s.y - y0) > 0.01;
    if (s.moving) s.walkT += dt;
  }

  // --- opasnosti, projektili, peleti ---
  updateHazards(dt) {
    const p = this.player;
    for (const h of this.hazards) {
      h.t += dt;
      if (h.track && h.t < h.warn * (h.lockFrac || 1)) { h.x = h.track.x; h.y = h.track.y; if (h.track === this.skinner) h.ang = h.track.face; }
      if (h.training && h.t >= h.warn && !h.hit) {
        // vježbovni zamah lutke: samo javlja bi li pogodio
        h.hit = true;
        if (hazardHits(h, p)) {
          if (p.isIframe()) { this.addFloat(p.x, p.y - 18, 'Savršen roll!', '#9ff5c6', 10); Sound.play('checkpoint'); }
          else { this.addFloat(p.x, p.y - 18, 'Pogodio bi te!', '#ffb4ae', 10); Sound.play('block'); }
        }
      }
      if (h.t >= h.warn && h.dmg > 0 && !h.hit && hazardHits(h, p)) {
        // roll kroz udarac ga potroši: i-frameovi koji isteknu dok bljesak još traje ne smiju dati štetu
        if (p.isIframe()) h.hit = true;
        else if (this.hurtPlayer(h.dmg, h.x, h.y)) {
          h.hit = true;
          if (h.silence && p.state !== 'dead') { p.silenceT = h.silence; this.addFloat(p.x, p.y - 30, 'PSSST!', '#c9b8ff', 12); }
        }
      }
    }
    this.hazards = this.hazards.filter(h => h.t <= h.warn + h.life);
    for (const pr of this.projs) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      if (Math.hypot(pr.x - p.x, pr.y - p.y) < pr.r + p.r * 0.7 && this.hurtPlayer(pr.dmg, pr.x, pr.y)) pr.life = 0;
      const pty = Math.floor(pr.y / T);
      if (this.solidFor(this.tile(Math.floor(pr.x / T), pty), false, false, pty)) pr.life = 0;
    }
    this.projs = this.projs.filter(pr => pr.life > 0);
    for (const pe of this.pellets) {
      pe.t += dt;
      if (Math.hypot(pe.x - p.x, pe.y - p.y) < 14 && p.state !== 'dead') {
        pe.got = true;
        p.hp = Math.min(p.maxHp, p.hp + TUNING.peletLijeci);
        this.addFloat(p.x, p.y - 24, '+' + TUNING.peletLijeci, '#9ff5c6');
        this.parts.burst(pe.x, pe.y, 10, '#f08aa8', 70, 0.5, 3);
        Sound.play('drink');
      }
    }
    this.pellets = this.pellets.filter(pe => !pe.got);
  }
  updateDummy(dt) {
    const dm = this.dummy, p = this.player;
    dm.flash = Math.max(0, dm.flash - dt);
    dm.cd -= dt;
    if (dm.cd <= 0 && Math.hypot(p.x - dm.x, p.y - dm.y) < 70) {
      dm.cd = 3.2;
      this.hazards.push({ shape: 'circle', r: 38, warn: 0.9, life: 0.12, dmg: 0, x: dm.x, y: dm.y, t: 0, training: true });
      Sound.play('windup');
    }
  }
  drawDummy(c) {
    const dm = this.dummy, p = this.player;
    shadow(c, dm.x, dm.y + 5, 8, 3);
    drawProp(c, 'DUMMY', dm.flash > 0 ? 'hit' : 'idle', dm.x, dm.y + 8);
    if (Math.hypot(p.x - dm.x, p.y - dm.y) < 90) {
      c.font = font(8, FONT_UI, '800'); c.textAlign = 'center'; c.fillStyle = 'rgba(255,233,168,0.85)';
      c.fillText('LUTKA ZA VJEŽBU', dm.x, dm.y - 20);
      c.font = font(7.5, FONT_UI, '700'); c.fillStyle = 'rgba(255,255,255,0.75)';
      c.fillText(isTouch() ? 'NAPAD udara · ROLL kroz zamah' : 'J udara · Space roll kroz zamah', dm.x, dm.y + 24);
    }
  }
  separate(o) {
    const p = this.player;
    const d = Math.hypot(p.x - o.x, p.y - o.y), m = p.r + o.r;
    if (d < m && d > 0.01) { p.x = o.x + (p.x - o.x) / d * m; p.y = o.y + (p.y - o.y) / d * m; this.clampPos(p); }
  }

  update(dtRaw) {
    this.time += dtRaw;
    if (this.radioPending && this.time > 0.6) { radio(this.radioPending); this.radioPending = null; return; }
    document.body.classList.toggle('menu', !!this.menu);
    if (this.menu) { this.menu.update(dtRaw); if (this.menu.closed) this.menu = null; return; }
    let dt = dtRaw;
    if (this.slowT > 0) { this.slowT -= dtRaw; dt *= 0.35; }
    if (this.hitStop > 0) { this.hitStop -= dtRaw; dt = 0; }
    if (this.state === 'play') {
      Save.data.time += dtRaw;
      this.saveT += dtRaw;
      if (this.saveT > 5) { this.saveT = 0; Save.write(); }
    }
    this.parts.update(dt);
    this.floats.forEach(f => (f.t += dtRaw)); this.floats = this.floats.filter(f => f.t < 1.1);
    if (this.banner) { this.banner.t += dtRaw; if (this.banner.t > 3.2) this.banner = null; }
    this.shake = Math.max(0, this.shake - dtRaw * 30);
    this.restT = Math.max(0, this.restT - dtRaw);
    if (this.winT != null) this.winT += dtRaw;
    const L = this.lever;
    L.cd = Math.max(0, L.cd - dt); L.downT = Math.max(0, L.downT - dt);
    if (this.skinner.phase === 2 && this.fight) this.shrink = Math.min(1, this.shrink + dt / 2.5);

    if (this.state === 'dead') {
      this.deadT += dtRaw;
      this.updateHazards(dt);
      if (!this.respawning && ((this.deadT > 2.2 && Input.pressed.has('any')) || this.deadT > 7)) {
        this.respawning = true;
        Fade.start(() => this.reset(), 2);
      }
      return;
    }
    const p = this.player;
    p.update(dt);
    this.gateHint(p);
    tryPickupDrop('knjiznica', p);
    if (this.dsm && !Progress.d.owned.includes('dsm5') && Math.hypot(p.x - this.dsm.x, p.y - this.dsm.y) < 14) {
      Progress.own('dsm5');
      Sound.play('pickup');
      Toast.push('Pronađeno: DSM-5 (teška)', '#ffb4ae', 3);
      Toast.push('Opremi ga kod aparata za kavu', '#ffd9a0', 3);
    }
    if (!this.fight && !this.skinnerDead && p.y < 12 * T - 2) this.startFight();
    for (const e of this.enemies) if (!e.dead) this.updateEnemy(e, dt);
    this.updateDummy(dt);
    this.updateSkinner(dt);
    this.updateHazards(dt);
    // tijela se ne preklapaju, osim kroz roll s i-frameovima
    if (!p.isIframe()) {
      for (const e of this.enemies) if (!e.dead && !e.def.fly) this.separate(e);
      this.separate(this.dummy);
      if (this.skinnerAlive() && this.fight) this.separate(this.skinner);
    }
    if (this.skinnerDead && !this.leaving && this.tile(Math.floor(p.x / T), Math.floor(p.y / T)) === 'E') {
      this.leaving = true;
      Save.data.level = 3; delete Save.data.lib; Save.write();
      Fade.start(() => setScene(freudCard()), 1.2);
    }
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
    if (ch === 'E' && !this.skinnerDead) { c.drawImage(L.door, px, py); return; }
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
    if (e.hitShown > 0 && e.hp < e.maxHp) {
      const w = 18, y = e.y - (e.type === 'book' ? 32 : 30);
      c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(e.x - w / 2 - 1, y - 1, w + 2, 4);
      c.fillStyle = '#c0392b'; c.fillRect(e.x - w / 2, y, w * e.hp / e.maxHp, 2);
    }
  }
  skinnerFrame(s) {
    if (s.state === 'attack' && s.atk) return s.atk.stage === 'wind' ? 'windup' : 'strike';
    if (s.state === 'transition') return 'windup';
    if (s.state === 'dying') return 'strike';
    if (s.moving) return ['walkA', 'stand', 'walkB', 'stand'][Math.floor(s.walkT / 0.14) % 4];
    return 'stand';
  }
  drawSkinner(c, s) {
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
    const img = set[dirFromAngle(s.face)][this.skinnerFrame(s)];
    const jx = winding ? Math.round(rand(-1, 1)) : 0;
    c.drawImage(img, Math.round(s.x - img.width / 2) + jx, Math.round(feetY - img.height));
    c.restore();
    if (s.state === 'recover') drawDizzyStars(c, s.x, s.y - 44, this.time);
  }
  drawFog(c) {
    const fx = 12 * T, fy = 12 * T + 14;
    const lockA = `rgba(255,80,60,${0.3 + Math.sin(this.time * 6) * 0.08})`;
    for (const w of LIB_ROOM_WALLS) {
      if (!this.gateLocked(w)) continue;
      const gy = w * T, pulse = 0.75 + Math.sin(this.time * 8) * 0.2;
      c.fillStyle = `rgba(255,60,40,${0.16 * pulse})`; c.fillRect(fx, gy, 40, T);
      for (const ly of [4, 10, 16]) {
        c.fillStyle = `rgba(255,70,50,${0.45 * pulse})`; c.fillRect(fx, gy + ly - 1, 40, 3);
        c.fillStyle = `rgba(255,225,215,${pulse})`; c.fillRect(fx, gy + ly, 40, 1);
      }
      c.fillStyle = '#3a1512'; c.fillRect(fx - 2, gy + 2, 3, T - 4); c.fillRect(fx + 39, gy + 2, 3, T - 4);
    }
    if (this.gateLocked(12)) return;
    if (!this.fight && !this.skinnerDead) {
      c.save(); c.globalAlpha = 0.85;
      // magla je 88 px, prolaz 40 px: crta se srednji dio
      c.drawImage(SPR.props.FOG_GATE[Math.floor(this.time * 4) % 2 ? 'b' : 'a'], 24, 0, 40, 12, fx, fy - 12, 40, 12);
      c.restore();
    } else if (this.fight && this.skinnerAlive()) {
      c.fillStyle = lockA;
      c.fillRect(fx, fy - 8, 40, 5);
    }
  }
  // izvan granica u fazi kazne: električni pod
  drawPunishment(c) {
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
  draw(c) {
    const p = this.player, s = this.skinner;
    const availH = view.h - controlsInset();
    let fx = p.x, fy = p.y;
    if (this.fight && this.skinnerAlive()) {
      const k = clamp(0.25 + (Math.hypot(s.x - p.x, s.y - p.y) - 120) / 400, 0.25, 0.5);
      fx += (s.x - p.x) * k; fy += (s.y - p.y) * k;
    }
    const Z = cameraZoom(this, p, this.fight && this.skinnerAlive() ? s : null, availH);
    const vw = view.w / Z, vh = availH / Z;
    const mw = this.w * T, mh = this.h * T;
    let cx = cameraX(fx, mw, Z), cy = fy - vh / 2;
    // dno smije otići iznad uputa pri dnu ekrana, inače natpis aparata stoji preko Marina
    cy = mh <= vh ? (mh - vh) / 2 : clamp(cy, -(view.safeTop + 70) / Z, mh - vh + 50 / Z);
    cx = Math.round(cx + rand(-1, 1) * this.shake); cy = Math.round(cy + rand(-1, 1) * this.shake);

    c.fillStyle = '#07060a'; c.fillRect(0, 0, view.w, view.h);
    c.save(); c.scale(Z, Z); c.translate(-cx, -cy);
    c.imageSmoothingEnabled = false;
    const x0 = Math.max(0, Math.floor(cx / T)), x1 = Math.min(this.w - 1, Math.floor((cx + vw) / T));
    const y0 = Math.max(0, Math.floor(cy / T)), y1 = Math.min(this.h - 1, Math.floor((cy + view.h / Z) / T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.drawTile(c, x, y);
    const m = this.machine;
    if (this.restT > 0) { c.fillStyle = `rgba(255,200,120,${this.restT * 0.3})`; circle(c, m.x, m.y - 10, 40); }
    drawProp(c, 'COFFEE_MACHINE', 'img', m.x, m.y + 6);
    this.drawFog(c);
    this.drawPunishment(c);
    for (const h of this.hazards) drawHazard(c, h);
    for (const pe of this.pellets) {
      c.fillStyle = `rgba(240,138,168,${0.25 + Math.sin(pe.t * 5) * 0.1})`; circle(c, pe.x, pe.y, 9);
      c.drawImage(LIB_SPR.pellet, Math.round(pe.x - 4), Math.round(pe.y - 6 + Math.sin(pe.t * 4) * 1.5));
    }
    if (this.dsm && !Progress.d.owned.includes('dsm5')) {
      c.fillStyle = `rgba(155,89,208,${0.25 + Math.sin(this.time * 4) * 0.1})`; circle(c, this.dsm.x, this.dsm.y, 11);
      c.drawImage(SPR.weapons.dsm5.icon, Math.round(this.dsm.x - 8), Math.round(this.dsm.y - 10 + Math.sin(this.time * 3) * 1.5));
    }
    drawDrop(c, 'knjiznica', this.time);
    // likovi po dubini
    const actors = this.enemies.filter(e => !e.dead).map(e => ({ y: e.y, draw: () => this.drawEnemy(c, e) }));
    actors.push({ y: this.dummy.y, draw: () => this.drawDummy(c) });
    if (s.state !== 'gone' && (this.fight || s.state === 'dormant')) actors.push({ y: s.y, draw: () => this.drawSkinner(c, s) });
    if (p.state !== 'dead' || this.deadT < 0.4) actors.push({ y: p.y, draw: () => p.draw(c) });
    actors.sort((a, b) => a.y - b.y).forEach(a => a.draw());
    for (const pr of this.projs) {
      c.save(); c.translate(pr.x, pr.y); c.rotate(pr.ang + this.time * 12);
      c.fillStyle = '#f2e8cc'; c.fillRect(-4, -3, 8, 6);
      c.fillStyle = '#b8362f'; c.fillRect(-3, -1, 6, 1);
      c.restore();
    }
    this.parts.draw(c);
    drawFloats(c, this.floats);
    c.restore();

    const vg = c.createRadialGradient(view.w / 2, availH / 2, 80, view.w / 2, availH / 2, Math.max(view.w, view.h) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = vg; c.fillRect(0, 0, view.w, view.h);
    this.drawHUD(c);
    if (this.menu) this.menu.draw(c);
  }
  drawHUD(c) {
    const p = this.player, s = this.skinner;
    drawHeroHUD(c, p);
    if (this.fight && this.skinnerAlive()) {
      const ph = SKINNER_PHASE[s.phase];
      drawBossBar(c, 'B. F. Skinner, Gospodar Kutije', `Faza ${s.phase} · ${ph.name}`, ph.color, s, [0.5]);
    }
    const lp = this.leverPos, m = this.machine;
    const by = combatUiBottom() - (this.fight ? 52 : 20);
    let hint = null;
    if (this.state === 'play' && !this.fight && Math.hypot(p.x - m.x, p.y - m.y) < 30) hint = isTouch() ? 'KAVA: odmor i nadogradnja' : 'E: odmor i nadogradnja (checkpoint)';
    else if (this.state === 'play' && this.fight && this.skinnerAlive() && Math.hypot(p.x - lp.x, p.y - lp.y) < 26) hint = this.lever.cd > 0 ? 'Poluga se puni...' : isTouch() ? 'KAVA: povuci polugu' : 'E: povuci polugu';
    if (hint) {
      c.textAlign = 'center'; c.font = font(12, FONT_UI, '700'); c.fillStyle = '#ffd9a0';
      c.fillText(hint, view.w / 2, by);
    }
    if (!isTouch()) {
      c.textAlign = 'center'; c.font = font(10, FONT_UI, '600'); c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillText(COMBAT_HINT, view.w / 2, view.h - 6);
    }
    if (this.banner && this.state === 'play') drawBanner(c, this.banner);
    if (this.state === 'dead') drawDeathOverlay(c, this.deadT);
    // pobjeda nad Skinnerom: kratki natpis, vrata prema Freudu se otvaraju
    if (this.winT != null && this.winT > 0.8 && this.winT < 6) {
      const t = this.winT - 0.8, a = clamp(Math.min(t / 0.6, (5.2 - t) / 0.8), 0, 1);
      const cy = view.safeTop + Math.max(110, availHalf());
      c.fillStyle = `rgba(0,0,0,${0.5 * a})`; c.fillRect(0, cy - 34, view.w, 56);
      c.textAlign = 'center';
      fitFont(c, 'POTKRIJEPLJENO', view.w - 30, 30, FONT_SERIF, '', 5);
      c.fillStyle = `rgba(245,214,120,${a})`; c.fillText('POTKRIJEPLJENO', view.w / 2, cy);
      spaced(c, 0);
      c.font = font(11, FONT_SERIF, 'italic'); c.fillStyle = `rgba(230,220,200,${a})`;
      c.fillText('Vrata prema dvorani za ispit su otvorena.', view.w / 2, cy + 18);
    }
  }
}
const availHalf = () => (view.h - controlsInset()) * 0.28;
