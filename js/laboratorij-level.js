'use strict';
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
  '##C..tt........M...tt..C##',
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
// stol i vitrina uz zid iznad crtaju se preko dna zida, a sudar im je kraći za isto toliko
const LAB_WALL_UP = 6;

const LAB_ENEMY = {
  dog: { ai: 'lunge', hp: 26, r: 8, coins: 5, dmg: 12, speed: 74, stagger: true, wake: 150, hitColor: '#c08a52', dieColor: '#dcae78' },
};
const PAVLOV_PHASE = {
  1: { name: 'Uvjetovanje', color: '226,184,74' },
  2: { name: 'Gašenje', color: '92,160,206' },
};
const PAVLOV_COMBO = {
  1: { cane: ['cane', 'lunge'], lunge: ['cane'] },
  2: { cane: ['cane', 'drool'], lunge: ['cane', 'drool'], drool: ['lunge'] },
};
const PAVLOV_PATTERNS = {
  1: { near: { cane: 4, drool: 1, summon: 1 }, far: { lunge: 3, drool: 2, summon: 2 } },
  2: { near: { cane: 4, drool: 2, summon: 1 }, far: { lunge: 3, drool: 3, summon: 1 } },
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

class LabLevel extends BossLevel {
  constructor() {
    buildLabSprites();
    super({
      map: MAP_LAB, roomWalls: LAB_ROOM_WALLS, saveKey: 'lab', dropKey: 'laboratorij', radioKey: 'laboratorij',
      enemyTypes: LAB_ENEMY, enemyChars: { g: 'dog' }, solidChars: 'tkCnM', bossPhases: PAVLOV_PHASE,
      winTitle: 'UGAŠENO', winSub: 'Vrata prema dvorani za ispit su otvorena.',
    });
  }
  floorChar() { return '.'; }
  parseChar(ch, x, y, cx, cy) {
    if (ch === 'P') { this.bossHome = { x: cx, y: cy }; return true; }
    if (ch === 'o') { (this.bowlSpots ||= []).push({ x: cx, y: cy }); return true; }
    // psi koje Pavlov pozove izlaze iz kaveza uz gornji zid
    if (ch === 'k' && y < LAB_ROOM_WALLS[0]) (this.cageSpots ||= []).push({ x: cx, y: cy + T });
    return false;
  }
  resetBoss() {
    this.bowls = this.bowlSpots.map(b => ({ ...b, full: true, refill: 0 }));
    super.resetBoss();
  }
  get arenaBounds() { return LAB_PAVLOV_ROOM; }
  wallProp(x, y) { const ch = this.tile(x, y); return (ch === 't' || ch === 'C') && this.tile(x, y - 1) === '#'; }
  propRect(ch, x, y) {
    if (ch === 'n') return [5, 2, 15, 18];
    return this.wallProp(x, y) ? [0, 0, T, T - LAB_WALL_UP] : null;
  }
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
    Save.data.level = 5; delete Save.data.lab; Save.write();
    Fade.start(() => setScene(freudCard()), 1.2);
  }

  get bossSpec() {
    return {
      hp: TUNING.pavlovHP, home: this.bossHome, radio: 'pavlov', reward: TUNING.novciciPavlov,
      intro: { title: 'I. P. PAVLOV', sub: '„Zvonce zvoni, slina teče.“' },
      phaseTwo: { coins: TUNING.novciciFazaPavlov, banner: { title: 'GAŠENJE', sub: '„Zvonce bez hrane brzo izgubi značenje.“' } },
      turn: TUNING.pavlovOkretanje, pause: TUNING.pavlovPauza, speed: () => 50,
      patterns: PAVLOV_PATTERNS, combo: PAVLOV_COMBO, melee: 'cane', closer: 'lunge',
      rush: { speed: 480, dmg: 16, recover: 0.85 }, recovery: { drool: 0.7, summon: 0.5, other: 0.6 }, groundTargeted: ['drool'],
      dieColors: ['#e2b84a', '#ffffff', '#cfe8f6'],
    };
  }
  afterBossHit(broke) {
    const s = this.boss;
    if (!broke && s.state === 'ring' && s.next) this.begin(s.next);
  }
  // zvonce: u fazi 1 uvijek najavljuje napad, a psi na njega sjednu i sline.
  // U gašenju ponekad zvoni bez napada, a psi reagiraju samo ponekad (spontani oporavak).
  ring(next) {
    const s = this.boss;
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
    const s = this.boss, p = this.player;
    super.openAttack(name, Math.hypot(p.x - s.x, p.y - s.y));
  }
  adjustAttack(name, d) {
    if (name === 'summon' && this.arenaDogs().length >= 2) return d < 75 ? 'cane' : 'lunge';
    return name;
  }
  openAttack(name) {
    if (this.boss.phase === 1) { this.ring(name); return; }
    const r = Math.random();
    if (r < TUNING.gasenjePrazno) this.ring(null);
    else if (r < TUNING.gasenjePrazno + TUNING.gasenjeBezZvonca) this.begin(name);
    else this.ring(name);
  }
  updateBossState(dt, toP) {
    const s = this.boss, S = this.bossSpec;
    if (s.state !== 'ring') return;
    s.face = turnToward(s.face, toP, S.turn * dt);
    if (s.t < TUNING.zvonceNajava) return;
    if (s.next) this.begin(s.next);
    else { s.state = 'idle'; s.t = 0; s.cd = rand(...S.pause); }
  }
  setupAttack(A, H) {
    const s = this.boss, p = this.player;
    if (A.name === 'cane') {
      A.w = bossWind(0.55);
      H({ shape: 'arc', r: 52, half: 1.0, warn: A.w, dmg: bossDmg(18), track: s, lockFrac: 0.6 });
    } else if (A.name === 'lunge') {
      this.rushHazard(A, H);
    } else if (A.name === 'drool') {
      A.w = bossWind(0.9);
      H({ shape: 'circle', r: 28, x: p.x, y: p.y, warn: A.w, dmg: bossDmg(15), life: 0.15, drool: true });
      for (let i = 0; i < 2; i++) {
        const a = rand(0, TAU), rr = rand(36, 60);
        H({ shape: 'circle', r: 28, x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr, warn: A.w, dmg: bossDmg(15), life: 0.15, drool: true });
      }
    } else if (A.name === 'summon') {
      A.w = bossWind(0.7);
    }
  }
  releaseAttack(A) {
    if (A.name === 'summon') this.summonDogs();
    else if (A.name === 'lunge') Sound.play('dash');
    else if (A.name === 'cane') Sound.play('swing');
  }
  summonDogs() {
    const spots = [...this.cageSpots].sort(() => Math.random() - 0.5);
    for (let i = 0; i < 2 && this.arenaDogs().length < 2; i++) this.spawnArenaDog('dog', spots[i].x, spots[i].y, '#c08a52');
    Sound.play('bark');
  }

  drawTile(c, x, y) {
    const ch = this.tile(x, y), px = x * T, py = y * T, L = LAB_SPR.tiles;
    if (ch === '#') {
      const below = this.tile(x, y + 1);
      c.drawImage(below === '#' || below === 'E' ? L.wallTop : L.wallFace, px, py);
      return;
    }
    if (ch === 'E' && !this.bossDead) { c.drawImage(L.door, px, py); return; }
    const up = this.wallProp(x, y) ? LAB_WALL_UP : 0;
    if (ch === 'C' && !up) { c.drawImage(L.cabinet, px, py); return; }
    c.drawImage(ch === 'r' ? L.drain : (x + y) & 1 ? L.floorB : L.floorA, px, py);
    if (ch === 'C') c.drawImage(L.cabinet, px, py - up);
    else if (ch === 't') c.drawImage(L.bench, px, py - up);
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
  drawBoss(c, s) {
    this.drawBossSprite(c, s, LAB_SPR.pavlov[s.phase], s.state === 'ring' ? 'ring' : this.bossFrame(s));
    if (s.state === 'ring') {
      const by = s.y - 52, k = s.t * 6;
      c.strokeStyle = `rgba(255,226,140,${0.8 - (k % 1) * 0.8})`; c.lineWidth = 1.5;
      c.beginPath(); c.arc(s.x, by + 6, 8 + (k % 1) * 14, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      c.drawImage(LAB_SPR.bell[Math.floor(s.t * 10) % 2 ? 'ringL' : 'ringR'], Math.round(s.x - 6), Math.round(by));
    }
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
    const s = this.boss, ph = PAVLOV_PHASE[s.phase];
    drawBossBar(c, 'Ivan Pavlov, Gospodar Zvonca', `Faza ${s.phase} · ${ph.name}`, ph.color, s, [0.5]);
  }
}
