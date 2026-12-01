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
  book: { ai: 'orbitDive', hp: 18, r: 7, coins: 4, dmg: 10, fly: true, stagger: true, hitColor: '#b8362f', dieColor: '#f2e8cc' },
  shusher: { ai: 'silence', hp: 40, r: 7, coins: 7, dmg: 6, speed: 42, stagger: true, hitColor: '#c2c5d0', dieColor: '#efe5c6' },
  pile: { ai: 'slam', hp: 70, r: 11, coins: 10, dmg: 22, speed: 24, stagger: false, hitColor: '#efe5c6', dieColor: '#efe5c6' },
};
const SKINNER_PHASE = {
  1: { name: 'Potkrepljenje', color: '224,58,58' },
  2: { name: 'Kazna', color: '155,89,208' },
};
const SKINNER_COMBO = {
  1: { swipe: ['swipe', 'cards'], dash: ['swipe'] },
  2: { swipe: ['swipe', 'shock'], dash: ['swipe', 'shock'] },
};
const SKINNER_PATTERNS = {
  1: { near: { swipe: 4, cards: 1 }, far: { cards: 3, dash: 2 } },
  2: { near: { swipe: 3, shock: 2 }, far: { cards: 2, dash: 2, shock: 3 } },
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
      enemyTypes: LIB_ENEMY, enemyChars: { b: 'book', h: 'shusher', x: 'pile' }, solidChars: 'SLtpM', bossPhases: SKINNER_PHASE,
      winTitle: 'POTKRIJEPLJENO', winSub: 'Vrata prema laboratoriju su otvorena.',
    });
  }
  floorChar(x, y) { return y < 12 || x === 12 || x === 13 ? ',' : '.'; }
  parseChar(ch, x, y, cx, cy) {
    if (ch === 'K') { this.dsm = { x: cx, y: cy }; return true; }
    if (ch === 'O') { this.bossHome = { x: cx - T / 2, y: cy }; return true; }
    if (ch === 'v') this.leverPos = { x: cx, y: cy };
    return false;
  }
  resetBoss() {
    this.lever = { cd: 0, downT: 0, pulls: 0 };
    this.shrink = 0;
    super.resetBoss();
  }
  get arenaBounds() {
    const A = LIB_SKINNER_ROOM, B = LIB_SKINNER_SHRUNK, k = this.shrink;
    return { x0: lerp(A.x0, B.x0, k), x1: lerp(A.x1, B.x1, k), y0: lerp(A.y0, B.y0, k), y1: lerp(A.y1, B.y1, k) };
  }
  tick(dt) {
    const L = this.lever;
    L.cd = Math.max(0, L.cd - dt); L.downT = Math.max(0, L.downT - dt);
    if (this.boss.phase === 2 && this.fight) this.shrink = Math.min(1, this.shrink + dt / 2.5);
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
    const L = this.lever, lp = this.leverPos, s = this.boss;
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
    Save.data.level = 4; delete Save.data.lib; Save.write();
    Fade.start(() => setScene(labCard()), 1.2);
  }

  get bossSpec() {
    return {
      hp: TUNING.skinnerHP, home: this.bossHome, radio: 'skinner', reward: TUNING.novciciSkinner,
      intro: { title: 'B. F. SKINNER', sub: '„Ponašanje je funkcija posljedica.“' },
      phaseTwo: { coins: TUNING.novciciFazaSkinner, banner: { title: 'KAZNA', sub: '„Struja je pozitivna kazna. Bez peleta, negativna.“' } },
      turn: TUNING.skinnerOkretanje, pause: TUNING.skinnerPauza, speed: s => 52 * s.speedMul,
      patterns: SKINNER_PATTERNS, combo: SKINNER_COMBO, melee: 'swipe', closer: 'dash',
      rush: { speed: 480, dmg: 16, recover: 0.85 }, recovery: { shock: 0.7, other: 0.6 }, groundTargeted: ['shock'],
      dieColors: ['#f08aa8', '#ffffff', '#e03a3a'],
    };
  }
  onBossKilled() {
    Progress.own('kutija');
    Toast.push('Novo oružje: Skinnerova kutija (aparat za kavu)', '#ffd9a0', 4);
  }
  setupAttack(A, H) {
    const s = this.boss, p = this.player;
    if (A.name === 'swipe') {
      A.w = bossWind(0.55);
      H({ shape: 'arc', r: 54, half: 1.05, warn: A.w, dmg: bossDmg(18), track: s, lockFrac: 0.6 });
    } else if (A.name === 'cards') {
      A.w = bossWind(0.6);
    } else if (A.name === 'dash') {
      this.rushHazard(A, H);
    } else if (A.name === 'shock') {
      A.w = bossWind(0.95);
      H({ shape: 'circle', r: 30, x: p.x, y: p.y, warn: A.w, dmg: bossDmg(16), life: 0.15 });
      for (let i = 0; i < 2; i++) {
        const a = rand(0, TAU), rr = rand(36, 60);
        H({ shape: 'circle', r: 30, x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr, warn: A.w, dmg: bossDmg(16), life: 0.15 });
      }
    }
  }
  releaseAttack(A) {
    const s = this.boss;
    if (A.name === 'cards') {
      Sound.play('proj');
      for (let i = -2; i <= 2; i++) {
        const a = s.face + i * 0.22;
        this.projs.push({ x: s.x + Math.cos(a) * 14, y: s.y - 6 + Math.sin(a) * 14, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, r: 4, dmg: bossDmg(9), life: 2.2, ang: a });
      }
    } else if (A.name === 'dash') Sound.play('dash');
    else if (A.name === 'swipe') Sound.play('swing');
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
  drawBoss(c, s) { this.drawBossSprite(c, s, LIB_SPR.skinner[s.phase], this.bossFrame(s)); }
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
    const s = this.boss, ph = SKINNER_PHASE[s.phase];
    drawBossBar(c, 'B. F. Skinner, Gospodar Kutije', `Faza ${s.phase} · ${ph.name}`, ph.color, s, [0.5]);
  }
  fightHint(p) {
    const lp = this.leverPos;
    if (Math.hypot(p.x - lp.x, p.y - lp.y) >= 26) return null;
    return this.lever.cd > 0 ? 'Poluga se puni...' : isTouch() ? 'KAVA: povuci polugu' : 'E: povuci polugu';
  }
}
