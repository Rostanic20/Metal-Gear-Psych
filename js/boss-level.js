'use strict';
// Podklasa daje bossSpec (getter, da alat za balans vidi promjene u TUNING-u), bossPhases (boje faza),
// setupAttack(A, H) i releaseAttack(A); ostalo je zajedničko.
class BossLevel extends CombatLevel {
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
    this.fight = true; this.fightCoins = 0;
    // ulazak u maglu je checkpoint: poraz vraća pred maglu, bez ponovnog prolaska kroz sobe
    this.setRest(this.nearestMachine({ x: (this.gateX + 1) * T, y: (this.fogRow + 1) * T }));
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
    Progress.add(P2.coins); this.fightCoins += P2.coins;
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
}
