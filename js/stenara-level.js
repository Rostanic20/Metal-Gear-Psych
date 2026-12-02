'use strict';
// # zid, . pod, B šank, s barska stolica, t stol, f kauč, j jukebox, k zvučnik, N neonski natpis (na zidu),
// S bina, d plesni podij, M aparat za kavu, @ početak, u lutka, p punker, m metalac, g got, c čivava,
// A Alfa čuko (na podiju), D magla prema Alfi, E vrata prema knjižnici, U ulazna vrata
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
  '##......................##',
  '##......................##',
  '############DD############',
  '##BBBBBB.......M.f..f..f##',
  '##.s.s.s..p.............##',
  '##...........c..sts.sts.##',
  '##......................##',
  '##.sts.sts..m...sts.sts.##',
  '##......................##',
  '##.f............p.....f.##',
  '##..k................k..##',
  '##.........g............##',
  '#####N######..############',
  '##.f.f..............f.f.##',
  '##......................##',
  '##...c..............c...##',
  '##......................##',
  '##.sts..............sts.##',
  '##.......u..............##',
  '##......................##',
  '##..........M@..........##',
  '#############UU###########',
];
// plesni podij ispod Alfe (A se pretvara u pod, pa se zna gdje je podij)
const STEN_DANCE = { x0: 5, x1: 20, y0: 4, y1: 9 };
const STEN_ROOM_WALLS = [12, 22];
const STEN_ALFA_ROOM = { x0: 2 * T, x1: 24 * T, y0: 1 * T, y1: 12 * T };
// barska stolica je primaknuta šanku: sjedalo do nogara, a ne cijelu pločicu ispod njega
const BAR_STOOL_UP = 8;
const STOOL_TO_TABLE = 4;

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
const ALFA_PATTERNS = {
  1: { near: { bite: 4, howl: 1 }, far: { dash: 3, howl: 2 } },
  2: { near: { bite: 3, pogo: 2, howl: 1 }, far: { dash: 3, pogo: 2, howl: 1 } },
};

const STEN_SPR = {};
function buildStenSprites() {
  if (STEN_SPR.tiles) return;
  const pal = hexPal(STEN_PALETTE);
  // pod je za četvrtinu svjetliji od palete, da se likovi odvoje od njega
  const floorPal = Object.fromEntries(Object.entries(pal).map(([k, c]) => [k, c.map(v => Math.min(255, Math.round(v * 1.25)))]));
  STEN_SPR.tiles = Object.fromEntries(Object.entries(STEN_TILES).map(([k, rows]) => [k, gridToCanvas(rows, k.startsWith('floor') ? floorPal : pal, false, 20)]));
  STEN_SPR.sign = gridFrames(STENARA_SIGN, STENARA_SIGN.on[0].length, false);
  // plesni podij je prigušen, inače se crvene zone napada izgube u ružičastim pločicama
  const stagePal = hexPal(STAGE_PALETTE), dancePal = Object.fromEntries(Object.entries(stagePal).map(([k, c]) => [k, c.map(v => Math.round(v * 0.5))]));
  STEN_SPR.stage = Object.fromEntries(Object.entries(STAGE_TILES).map(([k, rows]) => [k, gridToCanvas(rows, k.startsWith('dance') ? dancePal : stagePal, false, 20)]));
  STEN_SPR.props = Object.fromEntries(Object.entries({ drums: DRUM_KIT, mic: MIC_STAND, amp: AMP_STACK }).map(([k, P]) => [k, gridToCanvas(P.img, hexPal(P.palette), false, P.img[0].length)]));
  const art = { punk: PUNK_DOG, metal: METAL_DOG, goth: GOTH_DOG, chihuahua: CHIHUAHUA };
  STEN_SPR.dogs = Object.fromEntries(Object.entries(art).map(([type, P]) => [type, sideFrames(P, 20)]));
  STEN_SPR.people = Object.fromEntries(Object.entries({ leo: LEO, bartender: GOTH_BARTENDER }).map(([k, P]) => [k, gridFrames({ palette: P.palette, ...P.frames }, P.w, false)]));
  STEN_SPR.alfa = {};
  for (const ph of [1, 2]) STEN_SPR.alfa[ph] = buildDirSet(ALFA_GRID, hexPal({ ...ALFA_PALETTE, z: phaseHex(ALFA_PHASE[ph].color) }), 32);
}

class StenaraLevel extends BossLevel {
  constructor() {
    buildStenSprites();
    super({
      map: MAP_STEN, roomWalls: STEN_ROOM_WALLS, saveKey: 'sten', dropKey: 'stenara', radioKey: 'stenara',
      enemyTypes: STEN_ENEMY, enemyChars: { p: 'punk', m: 'metal', g: 'goth', c: 'chihuahua' }, solidChars: 'BstfjkMNS',
      bossPhases: ALFA_PHASE, winTitle: 'ZADNJA RUNDA', winSub: 'Vrata prema knjižnici su otvorena.',
    });
    const talk = CONFIG.sankStenare;
    this.patrons = [
      new BarPatron(STEN_SPR.people.bartender, GOTH_BARTENDER.counterRow, 3.5 * T, 13 * T, [['wash1', 1.0], ['wash2', 0.7], ['wash3', 0.6], ['wash4', 0.6], ['wash3', 0.6], ['wash4', 0.6], ['wash2', 0.5]], talk.sankerica),
      new BarPatron(STEN_SPR.people.leo, LEO.seatRow, 5.5 * T, 14 * T - BAR_STOOL_UP + 6, [['sit', 4.5], ['sipA', 0.45], ['sipB', 1.8], ['sipA', 0.45]], talk.leo, 30),
    ];
  }
  tick(dt) {
    tickPatrons(this.patrons, this.player, dt);
  }
  drawOverActors(c) { for (const g of this.patrons) g.drawSay(c); }
  floorChar(x, y) { const D = STEN_DANCE; return x >= D.x0 && x <= D.x1 && y >= D.y0 && y <= D.y1 ? 'd' : '.'; }
  parseChar(ch, x, y, cx, cy) {
    if (ch === 'A') { this.bossHome = { x: cx, y: cy }; return true; }
    if (ch === 'N') this.signPos = { x: cx, y: y * T };
    return false;
  }
  get arenaBounds() { return STEN_ALFA_ROOM; }
  barStool(x, y) { return this.tile(x, y) === 's' && this.tile(x, y - 1) === 'B'; }
  stoolShift(x, y) { return this.tile(x + 1, y) === 't' ? STOOL_TO_TABLE : this.tile(x - 1, y) === 't' ? -STOOL_TO_TABLE : 0; }
  propRect(ch, x, y) {
    if (ch !== 's') return null;
    if (this.barStool(x, y)) return [4, 0, 16, 19 - BAR_STOOL_UP];
    const dx = this.stoolShift(x, y);
    return [4 + dx, 4, 16 + dx, 19];
  }
  leave() {
    Save.data.level = 3; delete Save.data.sten; Save.write();
    Fade.start(() => setScene(libraryCard()), 1.2);
  }

  get bossSpec() {
    return {
      hp: TUNING.alfaHP, home: this.bossHome, radio: 'alfa', reward: TUNING.novciciAlfa,
      intro: { title: 'ALFA ČUKO', sub: '„Ovo je naš stol.“' },
      phaseTwo: { coins: TUNING.novciciFazaAlfa, banner: { title: 'POGO', sub: '„Svi u krug!“' } },
      turn: TUNING.alfaOkretanje, pause: TUNING.alfaPauza, speed: s => (s.phase === 2 ? 62 : 52),
      patterns: ALFA_PATTERNS, combo: ALFA_COMBO, melee: 'bite', closer: 'dash',
      rush: { speed: 460, dmg: 14, recover: 0.9 }, recovery: { howl: 0.8, pogo: 0.7, other: 0.65 },
      // poza zavijanja traje cijeli zamah, pa i zvuk kreće s njom
      windSound: { howl: 'howl' },
      dieColors: ['#f05ac8', '#3fd16b', '#ffffff'],
    };
  }
  adjustAttack(name, d) {
    if (name === 'howl' && this.arenaDogs().length >= 2) return d < 75 ? 'bite' : 'dash';
    return name;
  }
  setupAttack(A, H) {
    const s = this.boss;
    if (A.name === 'bite') {
      A.w = bossWind(0.55);
      H({ shape: 'arc', r: 50, half: 1.0, warn: A.w, dmg: bossDmg(15), track: s, lockFrac: 0.6 });
    } else if (A.name === 'dash') {
      this.rushHazard(A, H);
    } else if (A.name === 'howl') {
      A.w = bossWind(0.8);
      H({ shape: 'circle', r: 70, warn: A.w, dmg: bossDmg(4), life: 0.15, silence: 2, silenceText: 'AUUUU!', track: s });
    } else if (A.name === 'pogo') {
      A.w = bossWind(0.8);
      H({ shape: 'ring', r0: s.r + 6, speed: 150, rw: 14, gap: rand(0, TAU), gapHalf: 0.5, warn: A.w, life: 2.2, dmg: bossDmg(16) });
    }
  }
  releaseAttack(A) {
    if (A.name === 'howl') this.summonPack();
    else if (A.name === 'pogo') { Sound.play('slam'); this.shake = Math.max(this.shake, 8); }
    else if (A.name === 'dash') Sound.play('dash');
    else Sound.play('swing');
  }
  summonPack() {
    const types = ['punk', 'chihuahua', 'goth', 'metal'];
    // uz rub bine, ne uz zvučnike u kutovima: tamo su zapinjali
    for (let i = 0; i < 2 && this.arenaDogs().length < 2; i++) this.spawnArenaDog(pick(types), (i ? 19.5 : 5.5) * T, 3.5 * T);
  }

  drawTile(c, x, y) {
    const ch = this.tile(x, y), px = x * T, py = y * T, L = STEN_SPR.tiles;
    if (ch === '#' || ch === 'N') {
      const below = this.tile(x, y + 1);
      c.drawImage(below === '#' || below === 'E' || below === 'N' ? L.wallTop : L.wallFace, px, py);
      return;
    }
    if (ch === 'E' && !this.bossDead || ch === 'U') { c.drawImage(L.door, px, py); return; }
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
    if (prop === 'stool' && this.barStool(x, y)) c.drawImage(L.stool, px, py - BAR_STOOL_UP);
    else if (prop === 'stool') c.drawImage(L.stool, px + this.stoolShift(x, y), py);
    else if (prop) c.drawImage(L[prop], px, py);
  }
  drawPickups(c) {
    // oprema na bini: stopala na prednjem rubu bine (red 3 je prvi red ispred nje)
    const P = STEN_SPR.props, feet = 3 * T - 6;
    // bubnjevi stoje malo dublje na bini, iza reda svjetala
    for (const [img, x, up] of [[P.amp, 6.7 * T, 0], [P.amp, 17.3 * T, 0], [P.drums, 12.5 * T, 4], [P.mic, 10.3 * T, 0], [P.mic, 14.7 * T, 0]]) {
      c.drawImage(img, Math.round(x - img.width / 2), Math.round(feet - up - img.height));
    }
    for (const g of this.patrons) g.draw(c, this.time);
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
    c.drawImage(STEN_SPR.dogs[e.type][flash][side][frame], Math.round(e.x - 10) + jx, Math.round(e.y + 6 - 16));
    this.drawEnemyHp(c, e, e.y - 18);
  }
  drawBoss(c, s) {
    const howling = s.state === 'attack' && s.atk && s.atk.name === 'howl';
    this.drawBossSprite(c, s, STEN_SPR.alfa[s.phase], howling ? 'howl' : this.bossFrame(s));
  }
  drawBossBar(c) {
    const s = this.boss, ph = ALFA_PHASE[s.phase];
    drawBossBar(c, 'Alfa čuko, Vođa Čopora', `Faza ${s.phase} · ${ph.name}`, ph.color, s, [0.5]);
  }
}
