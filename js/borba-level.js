'use strict';
/* =====================================================================
   BORBENI LEVEL: zajednička osnova Knjižnice i Laboratorija.
   Sobe su složene uz središnji prolaz (stupci gateX i gateX+1), ispod svakog zida u roomWalls
   je jedna soba; prolaz u zidu je zaključan dok je u sobi itko živ. Gornja soba je bossova,
   ulazi se kroz maglu (D), a izlaz (E) se otvori kad boss padne.
   Podklasa daje kartu, neprijatelje i bossa (resetBoss, updateBoss, drawBoss, damageBoss...).
   ===================================================================== */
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
class CombatLevel {
  constructor(o) {
    Object.assign(this, { gateX: 12, solidChars: '', dummyPos: null }, o);
    this.fogRow = this.roomWalls[0];
    this.parse();
    this.time = 0; this.saveT = 0;
    this.radioPending = this.radioKey;
    const sv = Save.data[this.saveKey];
    this.bossDead = !!(sv && sv.boss);
    // sobe kojima je izlaz otvoren; ostaju otvorene i nakon smrti i odmora, kao prečaci u soulsu
    this.open = new Set((sv && sv.rooms === this.roomWalls.length && sv.open) || []);
    this.gateHintT = 0;
    this.reset();
  }
  parse() {
    this.grid = this.map.map(r => r.split(''));
    this.h = this.grid.length; this.w = this.grid[0].length;
    this.enemyDefs = [];
    for (let y = 0; y < this.h; y++) {
      if (this.grid[y].length !== this.w) console.warn('karta: red ' + y + ' ima krivu duljinu');
      for (let x = 0; x < this.w; x++) {
        const ch = this.grid[y][x], cx = (x + 0.5) * T, cy = (y + 0.5) * T, floor = this.floorChar(x, y);
        if (ch === '@') { this.spawn = { x: cx, y: cy }; this.grid[y][x] = floor; }
        else if (ch === 'M') this.machine = { x: cx, y: cy + 4 };
        else if (ch === 'u') { this.dummyPos = { x: cx, y: cy }; this.grid[y][x] = floor; }
        else if (this.enemyChars[ch]) { this.enemyDefs.push({ type: this.enemyChars[ch], x: cx, y: cy }); this.grid[y][x] = floor; }
        else if (this.parseChar(ch, x, y, cx, cy)) this.grid[y][x] = floor;
      }
    }
  }
  parseChar() { return false; }
  reset() {
    this.player = new Hero(this, this.spawn.x, this.spawn.y);
    this.menu = null;
    Music.set(null);
    // lutka za vježbu: prima udarce i povremeno "zamahne" bez štete da se uvježba roll
    this.dummy = this.dummyPos ? { ...this.dummyPos, r: 10, flash: 0, cd: 1.5 } : null;
    this.resetEnemies();
    this.fight = false; this.state = 'play'; this.deadT = 0; this.respawning = false;
    this.hazards = []; this.projs = []; this.heals = []; this.parts = new Particles(); this.floats = [];
    this.shake = 0; this.slowT = 0; this.hitStop = 0; this.banner = null; this.leaving = false; this.restT = 0;
    this.winT = null;
    this.resetBoss();
    if (Progress.d.drop && Progress.d.drop.scene === this.dropKey) savjet('smrt');
  }
  resetEnemies() {
    const hpMul = ngScale(TUNING.ngBossHP);
    this.enemies = this.enemyDefs.map((d, i) => Object.assign(this.makeEnemy(d.type, d.x, d.y, hpMul), { idx: i }));
  }
  makeEnemy(type, x, y, hpMul = ngScale(TUNING.ngBossHP)) {
    const def = this.enemyTypes[type];
    return {
      type, def, x, y, home: { x, y }, room: this.roomOf(y),
      r: def.r, hp: Math.round(def.hp * hpMul), maxHp: Math.round(def.hp * hpMul),
      state: 'idle', t: 0, cd: rand(0.5, 1.5), face: Math.PI / 2, flash: 0, kvx: 0, kvy: 0,
      orbit: rand(0, TAU), spin: Math.random() < 0.5 ? -1 : 1, walkT: 0, moving: false, dead: false, hitShown: 0,
    };
  }
  roomOf(y) { const ty = Math.floor(y / T); return this.roomWalls.filter(w => ty > w).length; }
  gateLocked(ty) {
    const i = this.roomWalls.indexOf(ty);
    return i >= 0 && !this.bossDead && !this.open.has(i + 1);
  }
  openGate(room) {
    this.open.add(room);
    Save.data[this.saveKey] = { ...Save.data[this.saveKey], open: [...this.open], rooms: this.roomWalls.length };
    Save.write();
    const gx = (this.gateX + 1) * T, gy = this.roomWalls[room - 1] * T + T / 2;
    this.parts.burst(gx, gy, 20, '#ff8a70', 120, 0.6, 3);
    this.addFloat(gx, gy - 10, 'Prolaz otvoren', '#9dffc8', 11);
    Sound.play('checkpoint');
  }
  gateHint(p) {
    this.gateHintT = Math.max(0, this.gateHintT - STEP);
    const ty = Math.floor((p.y - p.r - 3) / T);
    if (this.gateHintT > 0 || !this.gateLocked(ty) || Math.abs(p.x - (this.gateX + 1) * T) > T * 1.5) return;
    const n = this.roomLeft(this.roomOf(p.y));
    this.addFloat(p.x, p.y - 30, `Zaključano: još ${n} ${n === 1 ? 'neprijatelj' : 'neprijatelja'}`, '#ffb4ae', 10);
    this.gateHintT = 2.5;
  }
  roomLeft(room) { return this.enemies.filter(e => !e.dead && e.room === room).length; }

  // --- prostor ---
  tile(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.grid[y][x]; }
  // fly: leteći neprijatelji prelaze preko namještaja; enemy: neprijatelji iz soba ne ulaze bossu
  solidFor(ch, fly, enemy, ty) {
    if (ch === '#') return true;
    if (this.gateLocked(ty)) return true;
    if (ch === 'E') return !this.bossDead || enemy;
    if (ch === 'D') return this.fight || enemy;
    if (fly) return false;
    return this.solidChars.includes(ch);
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
  clampToArena(e) {
    const b = this.arenaBounds;
    e.x = clamp(e.x, b.x0 + e.r, b.x1 - e.r); e.y = clamp(e.y, b.y0 + e.r, b.y1 - e.r);
  }
  clampPos(e) {
    this.collide(e, false, false);
    if (this.fight) this.clampToArena(e);
  }
  addFloat(x, y, text, color, size = 11) { this.floats.push({ x, y, text, color, size, t: 0 }); }
  bossAlive() { const s = this.boss.state; return s !== 'dying' && s !== 'gone'; }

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
      // iz bossove sobe se ne može izaći bez nove borbe: novčići ostaju ispred magle
      if (this.fight) dropCoins(this.dropKey, (this.gateX + 1) * T, (this.fogRow + 1.75) * T); else dropCoins(this.dropKey, p.x, p.y);
      Music.set(null);
      Sound.play('death');
    }
    return true;
  }
  // cilja onog tko je najbliži (po rubu tijela), a ne uvijek bossa: pozvani psi uz Marina idu prvi
  lockTarget() {
    const p = this.player, s = this.boss;
    let best = null, bd = Infinity;
    if (this.fight && this.bossAlive()) {
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < 200) { bd = d - s.r; best = s; }
    }
    const room = this.roomOf(p.y);
    for (const e of this.enemies) {
      if (e.dead || e.room !== room) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < 110 && d - e.r < bd) { bd = d - e.r; best = e; }
    }
    const dm = this.dummy;
    if (!best && dm && Math.hypot(dm.x - p.x, dm.y - p.y) < 60) return dm;
    return best;
  }
  heroStrike(hero, dmg) {
    let any = false;
    const dm = this.dummy;
    if (dm && hero.inReach(dm.x, dm.y, dm.r)) {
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
    const s = this.boss;
    if (this.fight && this.bossAlive() && hero.inReach(s.x, s.y, s.r)) { this.damageBoss(dmg); any = true; }
    return any;
  }
  interact() {
    const p = this.player, m = this.machine;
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
    return this.fight && this.bossAlive() && this.interactFight(p);
  }
  interactFight() { return false; }

  // --- neprijatelji ---
  damageEnemy(e, dmg, hero) {
    e.hp -= dmg; e.flash = 0.12; e.hitShown = 2;
    this.hitStop = Math.max(this.hitStop, 0.04);
    Sound.play('hit');
    this.parts.burst(e.x, e.y - 6, 7, e.def.hitColor, 110, 0.3, 3);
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
    if (e.room > 0 && !this.open.has(e.room) && !this.roomLeft(e.room)) this.openGate(e.room);
    this.parts.burst(e.x, e.y - 6, 18, e.def.dieColor, 150, 0.6, 3);
    // novčići samo za prvo rušenje: neprijatelji se vraćaju kod aparata i nakon smrti, ali se ne mogu farmati
    const sv = Save.data[this.saveKey] || {}, killed = sv.killed || [];
    if (!e.def.coins || e.idx == null || killed.includes(e.idx)) return;
    Save.data[this.saveKey] = { ...sv, killed: [...killed, e.idx] };
    Save.write();
    Progress.add(e.def.coins);
    Sound.play('coin');
    this.addFloat(e.x, e.y - 42, `+${novcici(e.def.coins)}`, COIN_COLOR, 10);
  }
  updateEnemy(e, dt) {
    const p = this.player, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const here = this.roomOf(p.y) === e.room && this.state === 'play';
    e.t += dt; e.flash = Math.max(0, e.flash - dt); e.hitShown = Math.max(0, e.hitShown - dt);
    e.moving = false;
    // neprijatelji idu ravno prema Marinu; kad zapnu na namještaju, kratko skrenu u stranu i zaobiđu ga
    const x0 = e.x, y0 = e.y;
    let want = 0;
    e.detourT = Math.max(0, (e.detourT || 0) - dt);
    const walk = (ang, sp) => {
      if (e.detourT > 0) ang += e.detourSide * 1.3;
      e.x += Math.cos(ang) * sp * dt; e.y += Math.sin(ang) * sp * dt; e.face = ang; e.moving = true; e.walkT += dt;
      want = sp * dt;
    };
    if (e.state === 'stagger') {
      if (e.t > 0.3) { e.state = 'chase'; e.t = 0; e.cd = Math.max(e.cd, 0.6); }
    } else if (e.state === 'idle') {
      if (here && d < (e.def.wake || 120)) { e.state = 'chase'; e.t = 0; }
      else if (Math.hypot(e.home.x - e.x, e.home.y - e.y) > 4) walk(Math.atan2(e.home.y - e.y, e.home.x - e.x), 40);
    } else if (!here) {
      this.hazards = this.hazards.filter(h => h.owner !== e);
      e.state = 'idle'; e.t = 0;
    } else this.updateEnemyAI(e, dt, d, toP, walk);
    e.x += e.kvx * dt; e.y += e.kvy * dt;
    const k = Math.exp(-9 * dt); e.kvx *= k; e.kvy *= k;
    this.collide(e, !!e.def.fly, true);
    if (e.room === 0 && this.fight) this.clampToArena(e);
    if (want > 0 && Math.hypot(e.x - x0, e.y - y0) < want * 0.3) e.stuckT = (e.stuckT || 0) + dt;
    else e.stuckT = Math.max(0, (e.stuckT || 0) - dt);
    if (e.stuckT > 0.3) { e.stuckT = 0; e.detourT = 0.7; e.detourSide = -(e.detourSide || 1); }
  }
  // --- zajedničko bossovima borbenih levela (boje faza su u this.bossPhases) ---
  // pogodak: kritični, s leđa, kazna za udarac u zadržani zamah i efekti; null dok je boss nedodirljiv
  hitBoss(dmg) {
    const s = this.boss, p = this.player;
    if (s.state === 'intro' || s.state === 'transition') { this.parts.burst(s.x, s.y, 4, '#ffffff', 80, 0.2, 2); return null; }
    const behind = Math.abs(angDiff(s.face, Math.atan2(p.y - s.y, p.x - s.x))) > 1.75, crit = s.state === 'broken';
    if (crit) dmg = critDamage(this, s, dmg);
    else {
      if (behind) { dmg = Math.round(dmg * weaponClass(this).sLedja); this.addFloat(s.x, s.y - 34, 'S LEĐA!', '#ffe9a8', 10); }
      punishHold(this, s);
    }
    s.hp -= dmg; s.flash = 0.12; s.trailDelay = 0.7;
    s.dmgShown = s.dmgT < 1.5 ? s.dmgShown + dmg : dmg; s.dmgT = 0;
    Sound.play('hit');
    this.parts.burst(s.x, s.y - 8, behind ? 14 : 8, `rgb(${this.bossPhases[s.phase].color})`, 140, 0.35, 3);
    this.shake = Math.max(this.shake, behind ? 4 : 2.5);
    this.hitStop = Math.max(this.hitStop, behind ? 0.08 : 0.05);
    return { dmg, behind, crit };
  }
  tickBoss(dt) {
    const s = this.boss;
    s.flash = Math.max(0, s.flash - dt);
    s.dmgT += dt;
    if (s.trailDelay > 0) s.trailDelay -= dt;
    else if (s.trail > s.hp) s.trail = Math.max(s.hp, s.trail - s.maxHp * 0.35 * dt);
  }
  dyingBoss(dt, colors) {
    const s = this.boss;
    s.alpha = Math.max(0, 1 - s.t / 2);
    if (Math.random() < 40 * dt) this.parts.add(s.x + rand(-14, 14), s.y + rand(-24, 6), rand(-20, 20), rand(-60, -20), 1.2, pick(colors), 3, 0.5);
    if (s.t > 2) { s.state = 'gone'; this.fight = false; }
  }
  settleBoss(x0, y0, dt) {
    const s = this.boss;
    if (this.bossAlive()) { this.collide(s, false, false); this.clampToArena(s); }
    s.moving = Math.hypot(s.x - x0, s.y - y0) > 0.01;
    if (s.moving) s.walkT += dt;
  }
  bossFrame(s) {
    if (s.state === 'broken') return 'kneel';
    if (s.state === 'attack' && s.atk) return s.atk.stage === 'wind' ? 'windup' : 'strike';
    if (s.state === 'transition') return 'windup';
    if (s.state === 'dying') return 'strike';
    if (s.moving) return ['walkA', 'stand', 'walkB', 'stand'][Math.floor(s.walkT / 0.14) % 4];
    return 'stand';
  }
  drawBossSprite(c, s, sets, frame) {
    const feetY = s.y + 10, winding = s.state === 'attack' && s.atk && s.atk.stage === 'wind';
    c.save();
    c.globalAlpha = s.alpha;
    if (winding || s.state === 'transition') {
      const col = this.bossPhases[s.phase].color;
      const ag = c.createRadialGradient(s.x, s.y - 8, 6, s.x, s.y - 8, 38);
      ag.addColorStop(0, `rgba(${col},0.5)`); ag.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = ag; c.beginPath(); c.arc(s.x, s.y - 8, 38, 0, TAU); c.fill();
    }
    shadow(c, s.x, feetY - 3, 12, 4);
    const dir = sets[s.flash > 0 ? 'flash' : 'normal'][dirFromAngle(s.face)], img = dir[frame] || dir.windup;
    const jx = winding ? Math.round(rand(-1, 1)) : 0;
    c.drawImage(img, Math.round(s.x - img.width / 2) + jx, Math.round(feetY - img.height));
    c.restore();
    if (s.state === 'recover' || s.state === 'broken') drawDizzyStars(c, s.x, s.y - 44, this.time);
  }

  // Boss: podklasa daje bossSpec (getter, da alat za balans vidi promjene u TUNING-u),
  // setupAttack(A, H) i releaseAttack(A); ostalo je zajedničko.
  resetBoss() {
    const S = this.bossSpec, maxHp = Math.round(S.hp * ngScale(TUNING.ngBossHP));
    this.boss = {
      x: S.home.x, y: S.home.y, r: 16, hp: maxHp, maxHp, trail: maxHp, trailDelay: 0,
      phase: 1, face: Math.PI / 2, state: this.bossDead ? 'gone' : 'dormant', t: 0, cd: 0.6, atk: null, flash: 0,
      dmgShown: 0, dmgT: 9, alpha: 1, moving: false, walkT: 0, recoverT: 0, speedMul: 1, next: null,
    };
  }
  startFight() {
    const S = this.bossSpec, s = this.boss;
    this.fight = true;
    Music.set('boss');
    s.state = 'intro'; s.t = 0;
    this.banner = { ...S.intro, t: 0 };
    Sound.play('gate'); Sound.play('roar'); this.shake = 10;
    radio(S.radio);
  }
  damageBoss(dmg) {
    const s = this.boss, h = this.hitBoss(dmg);
    if (!h) return;
    if (s.hp <= 0) { s.hp = 0; this.killBoss(); }
    else if (s.phase === 1 && s.hp <= s.maxHp / 2) this.startPhaseTwo();
    else if (h.crit) { s.state = 'recover'; s.t = 0; s.recoverT = 0.5; }
    else this.afterBossHit(addPosture(this, s, h.dmg, h.behind));
  }
  afterBossHit() {}
  startPhaseTwo() {
    const s = this.boss, p = this.player, P2 = this.bossSpec.phaseTwo;
    s.state = 'transition'; s.t = 0; s.atk = null;
    Progress.add(P2.coins);
    Sound.play('coin');
    this.addFloat(p.x, p.y - 30, `+${novcici(P2.coins)}`, COIN_COLOR, 11);
    this.hazards = []; this.projs = [];
    const a = Math.atan2(p.y - s.y, p.x - s.x);
    if (Math.hypot(p.x - s.x, p.y - s.y) < 100) { p.kvx = Math.cos(a) * 300; p.kvy = Math.sin(a) * 300; }
    this.shake = 12;
    this.parts.burst(s.x, s.y, 40, `rgb(${this.bossPhases[2].color})`, 260, 0.9, 4);
    Sound.play('phase');
    Music.set('boss2');
    this.banner = { ...P2.banner, t: 0 };
  }
  killBoss() {
    const s = this.boss, reward = this.bossSpec.reward;
    s.state = 'dying'; s.t = 0; s.atk = null;
    Music.set(null);
    this.hazards = []; this.projs = [];
    for (const e of this.arenaDogs()) { e.dead = true; this.parts.burst(e.x, e.y - 6, 12, e.def.dieColor, 120, 0.5, 3); }
    this.slowT = 1.2; this.shake = 14;
    this.bossDead = true; this.winT = 0;
    Save.data[this.saveKey] = { ...Save.data[this.saveKey], boss: true };
    Progress.add(reward);
    Toast.push(`+${novcici(reward)}`, COIN_COLOR, 3);
    this.onBossKilled();
    Sound.play('bossdie');
  }
  onBossKilled() {}
  arenaDogs() { return this.enemies.filter(e => !e.dead && e.room === 0); }
  spawnArenaDog(type, x, y, color) {
    const e = this.makeEnemy(type, x, y);
    // pozvani psi ne daju novčiće, inače bi se borba mogla farmati
    e.def = { ...e.def, coins: 0 }; e.room = 0; e.state = 'chase'; e.cd = rand(0.8, 1.4);
    this.enemies.push(e);
    this.parts.burst(e.x, e.y, 10, color || e.def.hitColor, 90, 0.4, 3);
  }
  decideBoss(d) {
    const s = this.boss, pattern = this.bossSpec.patterns[s.phase], weights = d < 75 ? pattern.near : pattern.far;
    let name = weightedPick(weights);
    if (name === s.last) name = weightedPick(weights);
    name = this.adjustAttack(name, d);
    rollChain(s);
    this.openAttack(name, d);
  }
  adjustAttack(name) { return name; }
  openAttack(name, d) {
    const s = this.boss;
    if (name === this.bossSpec.melee && d > 64) { s.state = 'approach'; s.t = 0; return; }
    this.bossAttack(name);
  }
  bossAttack(name, chained = false) {
    const s = this.boss, A = { name, t: 0, stage: 'wind', w: 0, hit: false, d: 0 };
    s.state = 'attack'; s.t = 0; s.atk = A; s.last = name;
    const from = this.hazards.length;
    this.setupAttack(A, h => this.hazards.push(Object.assign({ t: 0, life: 0.12, dmg: 0, x: s.x, y: s.y, ang: s.face, owner: s }, h)));
    applyAttackTiming(this, s, A, from, chained);
    Sound.play(this.bossSpec.windSound?.[name] || 'windup');
  }
  rushHazard(A, H) {
    const s = this.boss, p = this.player;
    A.w = bossWind(0.6); A.len = clamp(Math.hypot(p.x - s.x, p.y - s.y) + 60, 120, 260);
    H({ shape: 'rect', w: 2 * (s.r + 5), len: A.len, warn: A.w, life: 0, track: s, lockFrac: 0.7 });
  }
  updateBossAttack(dt) {
    const s = this.boss, p = this.player, A = s.atk, S = this.bossSpec;
    A.t += dt;
    const done = recover => {
      const next = nextInChain(s, S.combo, Math.hypot(p.x - s.x, p.y - s.y), S.closer);
      if (next) { this.bossAttack(next, true); return; }
      s.state = 'recover'; s.t = 0; s.recoverT = recover; s.atk = null;
    };
    if (A.stage === 'wind') {
      const aims = !S.groundTargeted || !S.groundTargeted.includes(A.name);
      if (A.t < A.w * 0.65 && aims) s.face = turnToward(s.face, Math.atan2(p.y - s.y, p.x - s.x), TUNING.bossNisanjenje * dt);
      if (A.t < A.w) return;
      A.stage = 'go'; A.t = 0;
      this.releaseAttack(A);
      return;
    }
    if (A.name === S.closer) {
      const st = S.rush.speed * dt, b = this.arenaBounds;
      s.x += Math.cos(s.face) * st; s.y += Math.sin(s.face) * st; A.d += st;
      if (!A.hit && Math.hypot(p.x - s.x, p.y - s.y) < s.r + p.r * 0.6 && this.hurtPlayer(bossDmg(S.rush.dmg), s.x, s.y)) A.hit = true;
      if (A.d >= A.len || s.x < b.x0 + s.r || s.x > b.x1 - s.r || s.y < b.y0 + s.r || s.y > b.y1 - s.r) done(S.rush.recover);
    } else if (A.t >= 0.15) done(S.recovery[A.name] ?? S.recovery.other);
  }
  updateBoss(dt) {
    const s = this.boss, p = this.player, S = this.bossSpec;
    this.tickBoss(dt);
    if (!this.fight && s.state !== 'dying') return;
    s.t += dt;
    updatePosture(s, dt);
    const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const spd = S.speed(s) * TUNING.bossBrzinaKretanja;
    const step = sp => { s.x += Math.cos(s.face) * sp * dt; s.y += Math.sin(s.face) * sp * dt; };
    const x0 = s.x, y0 = s.y;
    switch (s.state) {
      case 'intro':
        s.face = turnToward(s.face, toP, 3 * dt);
        if (s.t > 1.3) { s.state = 'idle'; s.t = 0; s.cd = 0.5; }
        break;
      case 'idle':
        s.face = turnToward(s.face, toP, S.turn * dt);
        if (d > 70) step(spd * 0.6);
        s.cd -= dt * s.speedMul;
        if (s.cd <= 0) this.decideBoss(d);
        break;
      case 'approach':
        s.face = turnToward(s.face, toP, S.turn * 1.5 * dt);
        step(spd * 1.3);
        if (d <= 60) this.bossAttack(S.melee);
        else if (s.t > 1.8) this.bossAttack(S.closer);
        break;
      case 'attack':
        this.updateBossAttack(dt);
        break;
      case 'recover':
        if (s.t >= s.recoverT) { s.state = 'idle'; s.t = 0; s.cd = rand(...S.pause); }
        break;
      case 'broken':
        if (s.t >= TUNING.slomTraje) { s.state = 'recover'; s.t = 0; s.recoverT = 0.2; }
        break;
      case 'transition':
        if (s.t >= 0.9) s.phase = 2;
        if (s.t >= 1.6) { s.state = 'idle'; s.t = 0; s.cd = 0.5; }
        break;
      case 'dying':
        this.dyingBoss(dt, S.dieColors);
        break;
      default:
        this.updateBossState(dt, toP);
    }
    this.settleBoss(x0, y0, dt);
  }
  updateBossState() {}

  // Ponašanja neprijatelja; neprijatelj bira jedno s def.ai, a brojke u def-u mijenjaju zadane vrijednosti.
  updateEnemyAI(e, dt, d, toP, walk) {
    ({ orbitDive: this.aiOrbitDive, silence: this.aiSilence, slam: this.aiSlam, lunge: this.aiLunge })[e.def.ai].call(this, e, dt, d, toP, walk);
  }
  // kruži oko Marina, pa se nacilja (crvena traka) i zaleti ravno (leteća knjiga, čivava)
  aiOrbitDive(e, dt, d, toP) {
    const p = this.player, D = e.def, warn = D.warn || 0.5, dive = D.diveSpeed || 280;
    if (e.state === 'chase') {
      e.orbit += 1.5 * e.spin * dt;
      const R = D.orbitR || 58, tx = p.x + Math.cos(e.orbit) * R, ty = p.y + Math.sin(e.orbit) * R;
      const td = Math.hypot(tx - e.x, ty - e.y);
      if (td > 2) { const s = Math.min(td, (D.speed || 95) * dt); e.x += (tx - e.x) / td * s; e.y += (ty - e.y) / td * s; e.moving = true; e.walkT += dt; }
      e.face = toP;
      e.cd -= dt;
      if (e.cd <= 0 && d < (D.range || 110)) {
        e.state = 'aim'; e.t = 0; e.face = toP;
        this.hazards.push({ shape: 'rect', x: e.x, y: e.y, ang: toP, len: D.len || 120, w: 14, warn, life: 0, dmg: 0, t: 0, owner: e });
        Sound.play('windup');
      }
    } else if (e.state === 'aim') {
      if (e.t >= warn) { e.state = 'dive'; e.t = 0; e.hit = false; Sound.play('dash'); }
    } else if (e.state === 'dive') {
      const x0 = e.x, y0 = e.y;
      e.x += Math.cos(e.face) * dive * dt; e.y += Math.sin(e.face) * dive * dt;
      if (!e.hit && Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r * 0.7 && this.hurtPlayer(bossDmg(D.dmg), e.x, e.y)) e.hit = true;
      this.collide(e, !!D.fly, true);
      const blocked = Math.hypot(e.x - x0, e.y - y0) < dive * dt * 0.5;
      if (e.t >= 0.42 || blocked) { e.state = 'tired'; e.t = 0; }
    } else if (e.state === 'tired') {
      if (e.t >= 0.9) { e.state = 'chase'; e.t = 0; e.cd = rand(1.6, 2.6); e.orbit = Math.atan2(e.y - p.y, e.x - p.x); }
    }
  }
  // prilazi i ušutka: krug oko sebe, pogodak = par sekundi bez napada (knjižničarka, got)
  aiSilence(e, dt, d, toP, walk) {
    const D = e.def;
    e.cd -= dt;
    if (e.state === 'chase') {
      if (d > 30) walk(toP, D.speed); else e.face = toP;
      if (d < 62 && e.cd <= 0) {
        e.state = 'shush'; e.t = 0;
        this.hazards.push({ shape: 'circle', x: e.x, y: e.y, r: D.radius || 56, warn: 0.8, life: 0.15, dmg: bossDmg(D.dmg), silence: 2.5, silenceText: D.silenceText, t: 0, owner: e, track: e });
        Sound.play(D.sound || 'shush');
      }
    } else if (e.state === 'shush') {
      if (e.t >= 1.1) { e.state = 'recover'; e.t = 0; }
    } else if (e.state === 'recover') {
      if (e.t >= 0.7) { e.state = 'chase'; e.t = 0; e.cd = 2.2; }
    }
  }
  // spor, ne posrće; udarac po podu s dugom najavom (hrpa bilješki, metalac)
  aiSlam(e, dt, d, toP, walk) {
    const D = e.def, warn = D.warn || 0.95;
    e.cd -= dt;
    if (e.state === 'chase') {
      if (d > 26) walk(toP, D.speed); else e.face = toP;
      if (d < 48 && e.cd <= 0) {
        e.state = 'windup'; e.t = 0;
        this.hazards.push({ shape: 'circle', x: e.x, y: e.y, r: D.radius || 44, warn, life: 0.15, dmg: bossDmg(D.dmg), t: 0, owner: e });
        Sound.play('windup');
      }
    } else if (e.state === 'windup') {
      if (e.t >= warn) { e.state = 'slam'; e.t = 0; this.shake = Math.max(this.shake, 5); Sound.play('slam'); this.parts.burst(e.x, e.y, 14, D.hitColor, 140, 0.5, 3); }
    } else if (e.state === 'slam') {
      if (e.t >= 0.25) { e.state = 'recover'; e.t = 0; }
    } else if (e.state === 'recover') {
      if (e.t >= 1.0) { e.state = 'chase'; e.t = 0; e.cd = 1.4; }
    }
  }
  // prilazi ukoso, pritaji se (crvena traka) pa skoči ravno (psi)
  aiLunge(e, dt, d, toP, walk) {
    const p = this.player, D = e.def, warn = D.warn || 0.5, jump = D.lungeSpeed || 270;
    e.cd -= dt;
    if (e.state === 'chase') {
      if (d > 46) walk(toP + e.spin * 0.45, D.speed);
      else walk(toP + e.spin * Math.PI / 2, D.speed * 0.6);
      e.face = toP;
      if (d < 82 && e.cd <= 0) {
        e.state = 'crouch'; e.t = 0;
        this.hazards.push({ shape: 'rect', x: e.x, y: e.y, ang: toP, len: jump * 0.34, w: 14, warn, life: 0, dmg: 0, t: 0, owner: e });
        Sound.play('bark');
        savjet('pas');
      }
    } else if (e.state === 'crouch') {
      if (e.t >= warn) { e.state = 'lunge'; e.t = 0; e.hit = false; Sound.play('dash'); }
    } else if (e.state === 'lunge') {
      const x0 = e.x, y0 = e.y;
      e.x += Math.cos(e.face) * jump * dt; e.y += Math.sin(e.face) * jump * dt;
      if (!e.hit && Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r * 0.7 && this.hurtPlayer(bossDmg(D.dmg), e.x, e.y)) e.hit = true;
      this.collide(e, false, true);
      if (e.t >= 0.34 || Math.hypot(e.x - x0, e.y - y0) < jump * dt * 0.5) { e.state = 'recover'; e.t = 0; }
    } else if (e.state === 'recover') {
      if (e.t >= 0.7) { e.state = 'chase'; e.t = 0; e.cd = rand(1.2, 2.0); }
    } else if (e.state === 'drool') {
      if (e.t >= TUNING.psiSline) { e.state = 'chase'; e.t = 0; e.cd = rand(0.4, 0.9); }
    }
  }
  drawEnemyHp(c, e, y) {
    if (e.hitShown <= 0 || e.hp >= e.maxHp) return;
    const w = 18;
    c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(e.x - w / 2 - 1, y - 1, w + 2, 4);
    c.fillStyle = '#c0392b'; c.fillRect(e.x - w / 2, y, w * e.hp / e.maxHp, 2);
  }

  // --- opasnosti, projektili, hrana koja liječi ---
  updateHazards(dt) {
    const p = this.player;
    for (const h of this.hazards) {
      h.t += dt;
      if (h.track && h.t < h.warn * (h.lockFrac || 1)) { h.x = h.track.x; h.y = h.track.y; if (h.track === this.boss) h.ang = h.track.face; }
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
          if (h.silence && p.state !== 'dead') { p.silenceT = h.silence; this.addFloat(p.x, p.y - 30, h.silenceText || 'PSSST!', '#c9b8ff', 12); savjet('pssst'); }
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
    for (const he of this.heals) {
      he.t += dt;
      if (Math.hypot(he.x - p.x, he.y - p.y) < 14 && p.state !== 'dead') {
        he.got = true;
        p.hp = Math.min(p.maxHp, p.hp + he.amount);
        this.addFloat(p.x, p.y - 24, '+' + he.amount, '#9ff5c6');
        this.parts.burst(he.x, he.y, 10, he.color, 70, 0.5, 3);
        Sound.play('drink');
      }
    }
    this.heals = this.heals.filter(he => !he.got);
  }
  updateDummy(dt) {
    const dm = this.dummy, p = this.player;
    if (!dm) return;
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
      c.fillText(isTouch() ? 'NAPAD · JAKI (drži) · ROLL kroz zamah' : 'Klik napad · desni klik jaki · Space roll', dm.x, dm.y + 24);
    }
  }
  separate(o) {
    const p = this.player;
    const d = Math.hypot(p.x - o.x, p.y - o.y), m = p.r + o.r;
    if (d < m && d > 0.01) { p.x = o.x + (p.x - o.x) / d * m; p.y = o.y + (p.y - o.y) / d * m; this.clampPos(p); }
  }

  tick() {}
  updatePickups() {}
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
    this.tick(dt);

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
    if (p.hp < p.maxHp * 0.45 && p.flasks > 0) savjet('kava');
    if (Progress.d.coins >= TUNING.razinaCijena[0]) savjet('novcici');
    const dm = this.dummy;
    if (this.time > 8 || (dm && Math.hypot(dm.x - p.x, dm.y - p.y) < 90)) savjet(isTouch() ? 'jakiDodir' : 'jaki');
    tryPickupDrop(this.dropKey, p);
    this.updatePickups(p);
    if (!this.fight && !this.bossDead && p.y < this.fogRow * T - 2) this.startFight();
    for (const e of this.enemies) if (!e.dead) this.updateEnemy(e, dt);
    this.updateDummy(dt);
    this.updateBoss(dt);
    this.updateHazards(dt);
    // tijela se ne preklapaju, osim kroz roll s i-frameovima
    if (!p.isIframe()) {
      for (const e of this.enemies) if (!e.dead && !e.def.fly) this.separate(e);
      if (this.dummy) this.separate(this.dummy);
      if (this.bossAlive() && this.fight) this.separate(this.boss);
    }
    if (this.bossDead && !this.leaving && this.tile(Math.floor(p.x / T), Math.floor(p.y / T)) === 'E') {
      this.leaving = true;
      this.leave();
    }
  }

  // --- crtanje ---
  drawFog(c) {
    const fx = this.gateX * T, fy = this.fogRow * T + 14;
    for (const w of this.roomWalls) {
      if (!this.gateLocked(w)) continue;
      const gy = w * T, pulse = 0.75 + Math.sin(this.time * 8) * 0.2;
      c.fillStyle = `rgba(255,60,40,${0.16 * pulse})`; c.fillRect(fx, gy, 40, T);
      for (const ly of [4, 10, 16]) {
        c.fillStyle = `rgba(255,70,50,${0.45 * pulse})`; c.fillRect(fx, gy + ly - 1, 40, 3);
        c.fillStyle = `rgba(255,225,215,${pulse})`; c.fillRect(fx, gy + ly, 40, 1);
      }
      c.fillStyle = '#3a1512'; c.fillRect(fx - 2, gy + 2, 3, T - 4); c.fillRect(fx + 39, gy + 2, 3, T - 4);
    }
    if (this.gateLocked(this.fogRow)) return;
    if (!this.fight && !this.bossDead) {
      c.save(); c.globalAlpha = 0.85;
      // magla je 88 px, prolaz 40 px: crta se srednji dio
      c.drawImage(SPR.props.FOG_GATE[Math.floor(this.time * 4) % 2 ? 'b' : 'a'], 24, 0, 40, 12, fx, fy - 12, 40, 12);
      c.restore();
    } else if (this.fight && this.bossAlive()) {
      c.fillStyle = `rgba(255,80,60,${0.3 + Math.sin(this.time * 6) * 0.08})`;
      c.fillRect(fx, fy - 8, 40, 5);
    }
  }
  drawArenaFx() {}
  drawPickups() {}
  drawProj() {}
  draw(c) {
    const p = this.player, s = this.boss;
    const availH = view.h - controlsInset();
    let fx = p.x, fy = p.y;
    if (this.fight && this.bossAlive()) {
      this.camK = bossCamK(this.camK, s, p);
      fx += (s.x - p.x) * this.camK; fy += (s.y - p.y) * this.camK;
    }
    const Z = cameraZoom(this, p, this.fight && this.bossAlive() ? s : null, availH);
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
    this.drawArenaFx(c);
    for (const h of this.hazards) drawHazard(c, h);
    for (const he of this.heals) {
      c.fillStyle = `rgba(${he.glow},${0.25 + Math.sin(he.t * 5) * 0.1})`; circle(c, he.x, he.y, 9);
      c.drawImage(he.img, Math.round(he.x - he.img.width / 2), Math.round(he.y - he.img.height / 2 - 2 + Math.sin(he.t * 4) * 1.5));
    }
    this.drawPickups(c);
    drawDrop(c, this.dropKey, this.time);
    // likovi po dubini
    const actors = this.enemies.filter(e => !e.dead).map(e => ({ y: e.y, draw: () => this.drawEnemy(c, e) }));
    if (this.dummy) actors.push({ y: this.dummy.y, draw: () => this.drawDummy(c) });
    if (s.state !== 'gone' && (this.fight || s.state === 'dormant')) actors.push({ y: s.y, draw: () => this.drawBoss(c, s) });
    if (p.state !== 'dead' || this.deadT < 0.4) actors.push({ y: p.y, draw: () => p.draw(c) });
    actors.sort((a, b) => a.y - b.y).forEach(a => a.draw());
    for (const pr of this.projs) this.drawProj(c, pr);
    this.parts.draw(c);
    drawFloats(c, this.floats);
    c.restore();

    const vg = c.createRadialGradient(view.w / 2, availH / 2, 80, view.w / 2, availH / 2, Math.max(view.w, view.h) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = vg; c.fillRect(0, 0, view.w, view.h);
    this.drawHUD(c);
    if (this.menu) this.menu.draw(c);
  }
  fightHint() { return null; }
  drawHUD(c) {
    const p = this.player, m = this.machine;
    drawHeroHUD(c, p);
    if (this.fight && this.bossAlive()) this.drawBossBar(c);
    const by = combatUiBottom() - (this.fight ? 52 : 20);
    let hint = null;
    if (this.state === 'play' && !this.fight && Math.hypot(p.x - m.x, p.y - m.y) < 30) hint = isTouch() ? 'KAVA: odmor i nadogradnja' : 'E: odmor i nadogradnja (checkpoint)';
    else if (this.state === 'play' && this.fight && this.bossAlive()) hint = this.fightHint(p);
    if (hint) {
      c.textAlign = 'center'; c.font = font(12, FONT_UI, '700'); c.fillStyle = '#ffd9a0';
      c.fillText(hint, view.w / 2, by);
    }
    drawControlsHint(c, CONTROLS_BORBA, this.time);
    if (this.banner && this.state === 'play') drawBanner(c, this.banner);
    if (this.state === 'dead') drawDeathOverlay(c, this.deadT);
    // pobjeda nad bossom: kratki natpis, vrata dalje se otvaraju
    if (this.winT != null && this.winT > 0.8 && this.winT < 6) {
      const t = this.winT - 0.8;
      drawWinBand(c, this.winTitle, this.winSub, clamp(Math.min(t / 0.6, (5.2 - t) / 0.8), 0, 1), 30, 5);
    }
  }
}
