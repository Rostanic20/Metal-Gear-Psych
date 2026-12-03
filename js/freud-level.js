'use strict';
const PHASE = {
  1: { name: 'Id', color: '255,59,48', speed: 78, cd: [0.5, 0.9] },
  2: { name: 'Ego', color: '74,163,255', speed: 56, cd: [0.45, 0.85] },
  3: { name: 'Superego', color: '245,197,66', speed: 38, cd: [0.7, 1.1] },
};
const PHASE_BANNER = {
  1: ['FREUD, GOSPODAR NESVJESNOG', `„${CONFIG.imeDjevojke} ostaje na kauču. A ti, pričaj mi o majci...“`],
  2: ['FAZA II · EGO', '„Gdje je bio Id, bit će Ego.“'],
  3: ['FAZA III · SUPEREGO', '„Krivnja nikad ne spava.“'],
};

// Koje napade boss bira u kojoj fazi (težine), ovisno o tome je li igrač dalje od farDist.
// 'block' je stav, ne napad. gapCloser se koristi kad prilaženje traje predugo.
const BOSS_PATTERNS = {
  1: { farDist: 120, far: { dash: 0.7, jabs: 0.3 }, near: { jabs: 0.7, tantrum: 0.3 }, gapCloser: 'dash' },
  2: { farDist: 140, far: { projection: 0.6, sweep: 0.4 }, near: { sweep: 0.3, block: 0.22, jabs: 0.28, projection: 0.2 }, gapCloser: 'projection' },
  3: { farDist: 115, far: { pillars: 0.45, ring: 0.3, slam: 0.25 }, near: { slam: 0.45, ring: 0.27, pillars: 0.28 }, gapCloser: 'pillars' },
};
const FREUD_COMBO = {
  1: { jabs: ['tantrum', 'dash'], tantrum: ['jabs'], dash: ['tantrum'] },
  2: { jabs: ['sweep'], sweep: ['jabs', 'projection'] },
  3: { slam: ['ring', 'pillars'], ring: ['slam'] },
};
function arcAttack({ range, w, r, half, damage, lock, recoverT, onStart }) {
  return {
    range,
    start(L, b, A) {
      A.w = bossWind(w);
      L.addHazard({ shape: 'arc', r, half, warn: A.w, dmg: bossDmg(damage), track: b, lockFrac: lock });
      if (onStart) onStart(L, b); else Sound.play('windup');
    },
    update(L, b, A, dt) {
      if (A.stage === 'wind') { L.trackPlayer(A, lock, dt); if (A.t >= A.w) { A.stage = 'strike'; A.t = 0; Sound.play('swing'); } }
      else if (A.t >= 0.18) L.recover(recoverT);
    },
  };
}
function circleAttack({ range, w, r, damage, recoverT, shake, color, onStart }) {
  return {
    range,
    start(L, b, A) {
      A.w = bossWind(w);
      L.addHazard({ shape: 'circle', r, warn: A.w, dmg: bossDmg(damage), track: b });
      Sound.play('windup');
      if (onStart) onStart(L, b);
    },
    update(L, b, A) {
      if (A.stage === 'wind' && A.t >= A.w) {
        A.stage = 'after'; A.t = 0; L.shake = shake; Sound.play('slam');
        for (let i = 0; i < 28; i++) {
          const a = i / 28 * TAU;
          L.parts.add(b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 20, Math.cos(a) * r * 2.3, Math.sin(a) * r * 2.3, 0.45, color, 4);
        }
      } else if (A.stage === 'after' && A.t >= 0.25) L.recover(recoverT);
    },
  };
}
function jabWindup(L, b, A) {
  A.stage = 'wind'; A.t = 0;
  // izmjereno botom: s 0.45 s igrač s reakcijom ~0.45 s (mobitel) gubi 0/12 puta, s 0.52 s prolazi
  A.w = bossWind(b.phase === 1 ? 0.52 : 0.55);
  L.addHazard({ shape: 'arc', r: 54, half: 0.95, warn: A.w, dmg: bossDmg(12), track: b, lockFrac: 0.55 });
  Sound.play('windup');
}
// range = melee doseg (bez njega napad ide s bilo koje udaljenosti). start postavlja wind-up (A.w)
// i telegrafe, update vodi napad dok ne pozove L.recover(). Novi napad = unos ovdje + težina u BOSS_PATTERNS.
const BOSS_ATTACKS = {
  // Id: dva kratka udarca; razmak od 0.25 s ostavlja vremena da se roll završi prije drugog
  jabs: {
    range: 62,
    start(L, b, A) { A.n = pick(TUNING.freudUdarci); jabWindup(L, b, A); },
    update(L, b, A, dt) {
      if (A.stage === 'wind') { L.trackPlayer(A, 0.55, dt); if (A.t >= A.w) { A.stage = 'strike'; A.t = 0; Sound.play('swing'); } }
      else if (A.stage === 'strike') {
        L.stepBoss(80, dt);
        if (A.t >= 0.12) { A.n--; if (A.n > 0) { A.stage = 'gap'; A.t = 0; } else L.recover(b.phase === 1 ? 0.65 : 0.75); }
      } else if (A.t >= 0.25) jabWindup(L, b, A);
    },
  },
  // Id: juriš u ravnoj crti; šteta je dodir tijela, traka telegrafa je točno te širine
  dash: {
    start(L, b, A) {
      const p = L.player;
      A.w = bossWind(0.55); A.len = clamp(Math.hypot(p.x - b.x, p.y - b.y) + 80, 140, 300);
      L.addHazard({ shape: 'rect', w: 2 * (b.r + p.r * 0.6), len: A.len, warn: A.w, life: 0, track: b, lockFrac: 0.7 });
      Sound.play('windup');
    },
    update(L, b, A, dt) {
      const p = L.player;
      if (A.stage === 'wind') { L.trackPlayer(A, 0.7, dt); if (A.t >= A.w) { A.stage = 'go'; A.t = 0; A.d = 0; Sound.play('dash'); } return; }
      L.stepBoss(540, dt); A.d += 540 * dt;
      if (Math.random() < 60 * dt) L.parts.add(b.x, b.y + 6, rand(-30, 30), rand(-30, 30), 0.4, 'rgba(255,90,70,0.6)', 4);
      if (!A.hit && Math.hypot(p.x - b.x, p.y - b.y) < b.r + p.r * 0.6 && L.hurtPlayer(bossDmg(18), b.x, b.y)) A.hit = true;
      if (A.d >= A.len || Math.hypot(b.x, b.y) > L.R - b.r - 1) L.recover(0.8);
    },
  },
  // Id: bijes u krugu oko sebe
  tantrum: circleAttack({ range: 62, w: 0.6, r: 62, damage: 16, recoverT: 0.85, shake: 6, color: 'rgba(255,80,60,0.8)' }),
  // Ego: širok zamah
  sweep: arcAttack({ range: 76, w: 0.78, r: 74, half: 1.35, damage: 20, lock: 0.55, recoverT: 0.75 }),
  // Ego: kontra nakon blokiranog udarca
  riposte: arcAttack({
    w: 0.3, r: 58, half: 1.1, damage: 18, lock: 0.35, recoverT: 0.6,
    onStart: (L, b) => L.addFloat(b.x, b.y - 30, 'Obrambeni mehanizam!', '#9cd0ff', 10),
  }),
  // Ego: tri projektila u lepezi
  projection: {
    start(L, b, A) {
      A.w = bossWind(0.65);
      for (const k of [-1, 0, 1]) L.addHazard({ shape: 'rect', w: 6, len: 150, angOff: k * 0.3, warn: A.w, life: 0, track: b, lockFrac: 0.75 });
      Sound.play('windup');
    },
    update(L, b, A, dt) {
      if (A.stage === 'wind') {
        L.trackPlayer(A, 0.75, dt);
        if (A.t >= A.w) {
          A.stage = 'after'; A.t = 0; Sound.play('proj');
          for (const k of [-1, 0, 1]) {
            const a = b.face + k * 0.3;
            L.projs.push({ x: b.x + Math.cos(a) * (b.r + 4), y: b.y + Math.sin(a) * (b.r + 4), vx: Math.cos(a) * 175, vy: Math.sin(a) * 175, r: 7, dmg: bossDmg(14), life: 2.6 });
          }
        }
      } else if (A.t >= 0.25) L.recover(0.6);
    },
  },
  // Superego: spor, razoran udarac oko sebe
  slam: circleAttack({ range: 90, w: 1.15, r: 96, damage: 32, recoverT: 1.0, shake: 12, color: 'rgba(245,197,66,0.8)' }),
  // Superego: četiri kruga koji padaju na mjesto gdje igrač stoji
  pillars: {
    start(L, b, A) { A.next = 0; A.n = 0; A.w = 0; },
    update(L, b, A, dt) {
      const p = L.player;
      b.face = turnToward(b.face, Math.atan2(p.y - b.y, p.x - b.x), TUNING.bossOkretanje * dt);
      A.next -= dt;
      if (A.n < 4 && A.next <= 0) {
        A.n++; A.next = 0.45;
        L.addHazard({ shape: 'circle', r: 30, warn: bossWind(0.9), dmg: bossDmg(22), x: p.x, y: p.y, track: null });
        Sound.play('windup');
      }
      if (A.n >= 4 && A.t > 4 * 0.45 + bossWind(0.9)) L.recover(0.5);
    },
  },
  // Superego: prsten koji se širi; preskače se rollom ili kroz procjep
  ring: {
    start(L, b, A) {
      A.w = bossWind(0.85);
      L.addHazard({ shape: 'ring', r0: b.r + 6, speed: 165, rw: 14, gap: rand(0, TAU), gapHalf: 0.42, warn: A.w, life: (L.R * 2) / 165, dmg: bossDmg(22), x: b.x, y: b.y });
      Sound.play('windup');
    },
    update(L, b, A) {
      if (A.stage === 'wind' && A.t >= A.w) { A.stage = 'after'; A.t = 0; Sound.play('ring'); }
      else if (A.stage === 'after' && A.t >= 0.3) L.recover(0.7);
    },
  },
  // Superego ispod 20 % HP-a, jednom: cijela dvorana gori osim jednog svijetlog kruga
  nesvjesno: {
    start(L, b, A) {
      A.w = bossWind(1.9);
      // krug mora biti dostižan hodom (92 px/s) uz reakciju, unutar dvorane i dalje od Freuda
      const p = L.player;
      let safe = { x: p.x * 0.5, y: p.y * 0.5 };
      for (let i = 0; i < 20; i++) {
        const a = rand(0, TAU), d = rand(80, 120), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        if (Math.hypot(x, y) < L.R * 0.8 && Math.hypot(x - b.x, y - b.y) > 80) { safe = { x, y }; break; }
      }
      L.addHazard({ shape: 'nova', r: L.R + 20, sx: safe.x, sy: safe.y, sr: 30, warn: A.w, life: 0.3, dmg: bossDmg(48), x: 0, y: 0, track: null });
      L.slowT = 0.5; L.shake = 10;
      L.banner = { title: 'KOLEKTIVNO NESVJESNO', sub: '„Svi vaši strahovi, odjednom.“', t: 0 };
      Sound.play('phase'); Sound.play('roar');
    },
    update(L, b, A) {
      if (A.stage === 'wind' && A.t >= A.w) { A.stage = 'after'; A.t = 0; L.shake = 18; Sound.play('slam'); }
      else if (A.stage === 'after' && A.t >= 0.4) L.recover(2.2);
    },
  },
  // Superego: kazna za pohlepu (3 udarca zaredom)
  shame: circleAttack({
    w: 0.42, r: 80, damage: 28, recoverT: 0.7, shake: 10, color: 'rgba(245,197,66,0.9)',
    onStart: (L, b) => { b.greedFlag = false; L.addFloat(b.x, b.y - 32, 'SRAM TE BILO!', '#f5c542', 12); },
  }),
};

const FREUD_SPEC = {
  name: 'Freud, Gospodar Nesvjesnog', phases: PHASE, banners: PHASE_BANNER, patterns: BOSS_PATTERNS, combo: FREUD_COMBO, attacks: BOSS_ATTACKS,
  desperate: 'nesvjesno', radio: 'boss', smoke: true, greed: true, halo: true, emptyChair: false, doorSlot: -1,
  get hp() { return TUNING.bossHP; },
  get phaseCoins() { return TUNING.novciciFazaFreud; },
  get ravnoteza() { return TUNING.freudRavnoteza; },
  get nizovi() { return TUNING.freudNizovi; },
  get povici() { return CONFIG.klaraPovici; },
  get sprites() { return SPR.freud; },
  get winText() { return `Ispit položen. ${CONFIG.imeDjevojke} je slobodna!`; },
};

class FreudLevel {
  constructor() {
    this.R = 200;                                         // polumjer arene
    this.ante = { x0: -44, x1: 44, y0: 170, y1: 440 };   // predvorje
    this.machine = { x: 0, y: 426 };                      // aparat za kavu = checkpoint
    this.spawn = { x: 0, y: 398 };
    this.msgs = CONFIG.porukeNaPodu.map((text, i) => ({ ...this.msgPos(i), text }));
    this.time = 0; this.saveT = 0;
    this.radioPending = true;
    this.lamps = Array.from({ length: 10 }, (_, i) => Math.PI / 2 + 0.45 + i * ((TAU - 0.9) / 9));
    this.reset();
  }
  get spec() { return FREUD_SPEC; }
  msgPos(i) {
    if (i < 5) return { x: i % 2 ? 22 : -22, y: 372 - i * 36 };
    const k = i - 5, side = k % 2 ? 1 : -1, a = Math.PI / 2 + side * (0.55 + 0.35 * Math.floor(k / 2));
    return { x: Math.cos(a) * 150, y: Math.sin(a) * 150 };
  }
  reset() {
    this.player = new Hero(this, this.spawn.x, this.spawn.y);
    this.menu = null;
    Music.set(null);
    this.boss = {
      x: 0, y: -110, r: 19, hp: this.bossMaxHp, maxHp: this.bossMaxHp, trail: this.bossMaxHp, trailDelay: 0,
      phase: 1, face: Math.PI / 2, state: 'dormant', t: 0, cd: 0.6, atk: null, flash: 0,
      greed: [], greedFlag: false, recoverT: 0, want: null, wantRange: 0, last: null, counter: false,
      dmgShown: 0, dmgT: 9, alpha: 1, smokeT: 0, moving: false, walkT: 0,
      ravnoteza: this.spec.ravnoteza, nizovi: this.spec.nizovi,
    };
    this.fight = false; this.state = 'play'; this.deadT = 0; this.respawning = false;
    this.hazards = []; this.projs = []; this.parts = new Particles(); this.floats = [];
    this.shake = 0; this.slowT = 0; this.hitStop = 0; this.banner = null; this.victory = null; this.leaving = false; this.restT = 0;
    // Klara leži zarobljena na Freudovu kauču dok boss ne padne
    this.klara = { x: -11, y: -this.R + 26, face: Math.PI / 2, freed: false, walking: false, t: 0, shoutT: 15, lowHpSaid: false, pending: null };
  }
  klaraSay(key) {
    const v = (this.spec.povici || {})[key];
    const text = Array.isArray(v) ? pick(v) : v;
    if (text) Toast.push(`${CONFIG.imeDjevojke}: ${text}`, '#ffb3d1', 3);
  }
  updateKlara(dt) {
    const k = this.klara, p = this.player;
    if (this.victory) {
      if (!k.freed && this.victory.t > 1.6) {
        k.freed = true; k.y += 16;
        Sound.play('pickup');
        this.parts.burst(k.x, k.y, 30, '#c9a0ff', 160, 0.8, 3);
        this.klaraSay('pobjeda');
      }
      if (k.freed) {
        k.t += dt;
        const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
        k.face = Math.atan2(dy, dx);
        k.walking = d > 20;
        if (k.walking) { const s = Math.min(d - 20, 75 * dt); k.x += dx / d * s; k.y += dy / d * s; }
        else if (Math.random() < 3 * dt) this.addFloat((k.x + p.x) / 2 + rand(-6, 6), (k.y + p.y) / 2 - 12, '♥', '#ff5c8a', 13);
      }
      return;
    }
    if (!this.fight || !this.bossAlive() || this.state !== 'play') return;
    // poruke čekaju da nestane naslov faze, inače se preklapaju
    if (k.pending) { k.pending.t -= dt; if (k.pending.t <= 0) { this.klaraSay(k.pending.key); k.pending = null; k.shoutT = rand(10, 14); } return; }
    if (!k.lowHpSaid && p.hp > 0 && p.hp < p.maxHp * 0.35) { k.lowHpSaid = true; this.klaraSay('niskiHP'); k.shoutT = Math.max(k.shoutT, 6); return; }
    k.shoutT -= dt;
    if (k.shoutT <= 0) { k.shoutT = rand(13, 19); this.klaraSay('ostalo'); }
  }
  get bossMaxHp() { return Math.round(this.spec.hp * ngScale(TUNING.ngBossHP)); }

  clampPos(e, arenaOnly) {
    const R = this.R - e.r, a = this.ante;
    const d = Math.hypot(e.x, e.y) || 1;
    if (arenaOnly || this.fight) { if (d > R) { e.x *= R / d; e.y *= R / d; } return; }
    const inRect = e.x >= a.x0 + e.r && e.x <= a.x1 - e.r && e.y >= a.y0 && e.y <= a.y1 - e.r;
    if (d <= R || inRect) return;
    const cx = e.x * R / d, cy = e.y * R / d;
    const rx = clamp(e.x, a.x0 + e.r, a.x1 - e.r), ry = clamp(e.y, a.y0, a.y1 - e.r);
    if (Math.hypot(e.x - cx, e.y - cy) < Math.hypot(e.x - rx, e.y - ry)) { e.x = cx; e.y = cy; } else { e.x = rx; e.y = ry; }
  }
  bossAlive() { const s = this.boss.state; return s !== 'dying' && s !== 'gone'; }
  addFloat(x, y, text, color, size = 11) { this.floats.push({ x, y, text, color, size, t: 0 }); }

  hurtPlayer(dmg, sx, sy) {
    const p = this.player;
    if (this.victory || !p.hurt(dmg, sx, sy)) return false;
    this.shake = Math.max(this.shake, 7);
    this.parts.burst(p.x, p.y, 10, '#ff4d4d', 120, 0.4, 3);
    Sound.play('hurt');
    if (p.state === 'dead') {
      this.state = 'dead'; this.deadT = 0;
      Save.data.deaths++;
      if (this.fight) payAttempt(this, 3, this.spec.phaseCoins);
      // iz arene se ne može izaći bez nove borbe: novčići ostaju u predvorju, kraj aparata za kavu
      if (this.fight) dropCoins('freud', 0, 215, this.fightCoins); else dropCoins('freud', p.x, p.y);
      if (this.fight && this.fightCoins > 0) savjet('faza');
      Sound.play('death');
      Music.set(null);
    }
    return true;
  }
  lockTarget() {
    const p = this.player, b = this.boss;
    if (this.fight && this.bossAlive() && Math.hypot(b.x - p.x, b.y - p.y) < 170) return b;
    return null;
  }
  heroStrike(hero, dmg) {
    const b = this.boss;
    if (!this.fight || !this.bossAlive() || !hero.inReach(b.x, b.y, b.r)) return false;
    this.damageBoss(dmg);
    return true;
  }
  // E kod aparata: odmor (puni HP, kavu) i izbornik nadogradnje
  interact() {
    const p = this.player, m = this.machine;
    if (this.fight || Math.hypot(p.x - m.x, p.y - m.y) >= 40) return false;
    p.restore();
    this.restT = 1.2;
    Sound.play('rest');
    this.parts.burst(m.x, m.y - 10, 16, '#ffd9a0', 50, 0.8, 3);
    this.menu = new RestMenu(p);
    return true;
  }
  // Kut igrača u odnosu na smjer u kojem boss gleda (0 = ispred, PI = točno iza)
  angleFromBossFront() {
    const b = this.boss, p = this.player;
    return Math.abs(angDiff(b.face, Math.atan2(p.y - b.y, p.x - b.x)));
  }
  damageBoss(dmg) {
    const b = this.boss, p = this.player;
    if (b.state === 'transition' || b.state === 'intro' || b.state === 'dormant') {
      this.parts.burst(b.x, b.y, 4, '#ffffff', 80, 0.2, 2); return;
    }
    const behind = this.angleFromBossFront() > 1.75, crit = b.state === 'broken';
    if (b.state === 'block' && !behind) {
      Sound.play('block'); this.addFloat(b.x, b.y - 26, 'BLOK', '#9cd0ff');
      p.st = Math.max(0, p.st - 12);
      const a = Math.atan2(p.y - b.y, p.x - b.x); p.kvx = Math.cos(a) * 150; p.kvy = Math.sin(a) * 150;
      b.counter = true;
      this.parts.burst((p.x + b.x) / 2, (p.y + b.y) / 2, 8, '#bfe3ff', 120, 0.25, 2);
      return;
    }
    if (crit) dmg = critDamage(this, b, dmg);
    else {
      if (behind) { dmg = Math.round(dmg * weaponClass(this).sLedja); this.addFloat(b.x, b.y - 30, 'S LEĐA!', '#ffe9a8', 10); }
      punishHold(this, b);
    }
    b.hp -= dmg; b.flash = 0.12; b.trailDelay = 0.7;
    b.dmgShown = b.dmgT < 1.5 ? b.dmgShown + dmg : dmg; b.dmgT = 0;
    Sound.play('hit');
    this.parts.burst(b.x, b.y, behind ? 14 : 8, `rgb(${this.spec.phases[b.phase].color})`, 140, 0.35, 3);
    this.shake = Math.max(this.shake, behind ? 4 : 2.5);
    this.hitStop = Math.max(this.hitStop, behind ? 0.08 : 0.05);
    if (b.phase === 3 && this.spec.greed) {
      b.greed.push(this.time); b.greed = b.greed.filter(t => t > this.time - 1.8);
      if (b.greed.length >= 3) { b.greedFlag = true; b.greed = []; }
    }
    if (b.hp <= 0) { b.hp = 0; this.killBoss(); }
    else if (b.phase === 1 && b.hp <= b.maxHp * 2 / 3) this.startTransition(2);
    else if (b.phase === 2 && b.hp <= b.maxHp / 3) this.startTransition(3);
    else if (b.phase === 3 && !b.desperate && b.hp <= b.maxHp * 0.2) { b.desperate = true; b.chain = 0; this.startAttack(this.spec.desperate); }
    else if (crit) this.recover(0.5);
    else addPosture(this, b, dmg, behind);
  }

  startFight() {
    this.fight = true; this.fightCoins = 0; this.fightTime = 0;
    Music.set('boss');
    const b = this.boss; b.state = 'intro'; b.t = 0;
    this.banner = { title: this.spec.banners[1][0], sub: this.spec.banners[1][1], t: 0 };
    this.klara.pending = { key: 'start', t: 3.4 };
    Sound.play('gate'); Sound.play('roar'); this.shake = 10;
  }
  startTransition(next) {
    const b = this.boss, p = this.player;
    b.state = 'transition'; b.t = 0; b.nextPhase = next; b.atk = null; b.greedFlag = false; b.greed = [];
    const coins = this.spec.phaseCoins;
    Progress.add(coins); this.fightCoins += coins;
    Sound.play('coin');
    this.addFloat(p.x, p.y - 30, `+${novcici(coins)}`, COIN_COLOR, 11);
    this.hazards = []; this.projs = [];
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < 130) { const a = Math.atan2(p.y - b.y, p.x - b.x); p.kvx = Math.cos(a) * 320; p.kvy = Math.sin(a) * 320; }
    this.shake = 12;
    this.parts.burst(b.x, b.y, 40, `rgb(${this.spec.phases[next].color})`, 260, 0.9, 4);
    Sound.play('phase');
    this.banner = { title: this.spec.banners[next][0], sub: this.spec.banners[next][1], t: 0 };
    this.klara.pending = { key: 'faza' + next, t: 3.4 };
    if (next === 3) Music.set('boss2');
  }
  killBoss() {
    const b = this.boss;
    b.state = 'dying'; b.t = 0; b.atk = null;
    Music.set(null);
    this.hazards = []; this.projs = [];
    this.slowT = 1.4; this.shake = 14;
    Sound.play('bossdie');
    this.onBossKilled();
  }
  // Freud nije kraj: nakon njegovih zadnjih riječi iz vrata izlazi Pegla
  onBossKilled() {
    this.twist = { t: 0, said: false };
    Save.data.level = 6; Save.data.freudTime = Math.round(this.fightTime);
    Progress.add(TUNING.novciciFreud);
    Toast.push(`+${novcici(TUNING.novciciFreud)}`, COIN_COLOR, 3);
    Save.write();
  }
  updateTwist(dt) {
    const tw = this.twist;
    tw.t += dt;
    if (!tw.said && tw.t > 2.4) { tw.said = true; Dialog.queue.push(...CONFIG.freudZadnjeRijeci); return; }
    if (tw.said && !this.leaving && tw.t > 2.7) { this.leaving = true; Fade.start(() => setScene(new PeglaLevel(true)), 1.4); }
  }
  recover(t) {
    const b = this.boss, p = this.player, S = this.spec;
    const next = nextInChain(b, S.combo, Math.hypot(p.x - b.x, p.y - b.y), S.patterns[b.phase].gapCloser);
    if (next) { this.startAttack(next, true); return; }
    b.state = 'recover'; b.t = 0; b.recoverT = t; b.atk = null;
  }
  addHazard(h) {
    this.hazards.push(Object.assign({ t: 0, life: 0.12, dmg: 0, hit: false, lockFrac: 1, ang: this.boss.face, x: this.boss.x, y: this.boss.y }, h));
  }
  decide(d) {
    const b = this.boss, pat = this.spec.patterns[b.phase];
    const pool = d > pat.farDist ? pat.far : pat.near;
    let name = weightedPick(pool);
    if (name === b.last) name = weightedPick(pool);
    rollChain(b);
    if (name === 'block') {
      b.state = 'block'; b.t = 0; b.counter = false; b.last = 'block';
      this.addFloat(b.x, b.y - 28, 'OBRANA', '#9cd0ff');
      return;
    }
    const range = this.spec.attacks[name].range;
    if (range && d > range) { b.state = 'approach'; b.t = 0; b.want = name; b.wantRange = range; return; }
    this.startAttack(name);
  }
  startAttack(name, chained = false) {
    const b = this.boss, from = this.hazards.length;
    b.state = 'attack'; b.t = 0; b.last = name;
    b.atk = { name, t: 0, stage: 'wind', n: 0, hit: false, w: 0 };
    this.spec.attacks[name].start(this, b, b.atk);
    applyAttackTiming(this, b, b.atk, from, chained);
  }
  runAttack(dt) {
    const b = this.boss, A = b.atk;
    A.t += dt;
    this.spec.attacks[A.name].update(this, b, A, dt);
  }
  // Boss prati igrača tijekom prvog dijela wind-upa, zatim se smjer zaključa
  trackPlayer(A, frac, dt) {
    const b = this.boss, p = this.player;
    if (A.t < A.w * frac) b.face = turnToward(b.face, Math.atan2(p.y - b.y, p.x - b.x), TUNING.bossNisanjenje * dt);
  }
  stepBoss(speed, dt) { const b = this.boss; b.x += Math.cos(b.face) * speed * dt; b.y += Math.sin(b.face) * speed * dt; }
  updateBoss(dt) {
    const b = this.boss, p = this.player;
    b.flash = Math.max(0, b.flash - dt);
    b.dmgT += dt;
    if (b.trailDelay > 0) b.trailDelay -= dt;
    else if (b.trail > b.hp) b.trail = Math.max(b.hp, b.trail - b.maxHp * 0.35 * dt);
    b.smokeT -= dt;
    if (b.smokeT <= 0 && this.bossAlive() && this.spec.smoke) {
      b.smokeT = 0.18;
      const side = Math.cos(b.face) >= 0 ? 1 : -1, back = dirFromAngle(b.face) === 'up';
      const tx = b.x + (back ? 0 : 7 * side), ty = b.y - (back ? 26 : 18);
      this.parts.add(tx, ty, rand(-8, 8), rand(-25, -12), 1.2, 'rgba(200,200,210,0.35)', 3, 0.5);
    }
    if (!this.fight) return;
    b.t += dt;
    updatePosture(b, dt);
    const ph = this.spec.phases[b.phase];
    const spd = ph.speed * TUNING.bossBrzinaKretanja;
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy), toP = Math.atan2(dy, dx);
    const step = s => { b.x += Math.cos(b.face) * s * dt; b.y += Math.sin(b.face) * s * dt; };
    switch (b.state) {
      case 'intro':
        b.face = turnToward(b.face, toP, 3 * dt);
        if (b.t > 1.3) { b.state = 'idle'; b.t = 0; b.cd = 0.4; }
        break;
      case 'idle':
        b.face = turnToward(b.face, toP, TUNING.bossOkretanje * dt);
        if (b.phase === 3 && b.greedFlag) { this.startAttack('shame'); break; }
        b.cd -= dt;
        if (d > 70) step(spd * 0.5);
        if (b.cd <= 0) this.decide(d);
        break;
      case 'approach':
        b.face = turnToward(b.face, toP, TUNING.bossOkretanje * 1.5 * dt);
        if (b.phase === 3 && b.greedFlag) { this.startAttack('shame'); break; }
        step(spd);
        if (d <= b.wantRange) this.startAttack(b.want);
        else if (b.t > 2.0) this.startAttack(this.spec.patterns[b.phase].gapCloser);
        break;
      case 'attack':
        this.runAttack(dt);
        break;
      case 'recover':
        if (b.phase === 3 && b.greedFlag) { this.startAttack('shame'); break; }
        if (b.t >= b.recoverT) { b.state = 'idle'; b.t = 0; b.cd = rand(ph.cd[0], ph.cd[1]); }
        break;
      case 'block':
        b.face = turnToward(b.face, toP, TUNING.bossOkretanjeBlok * dt);
        if (b.counter) { b.counter = false; this.startAttack('riposte'); }
        else if (b.t > 1.5) this.recover(0.25);
        break;
      case 'broken':
        if (b.t >= TUNING.slomTraje) { b.chain = 0; this.recover(0.2); }
        break;
      case 'transition':
        if (b.t >= 0.9 && b.phase !== b.nextPhase) { b.phase = b.nextPhase; b.r = b.phase === 3 ? 23 : 20; }
        if (b.t >= 1.8) { b.state = 'idle'; b.t = 0; b.cd = 0.5; }
        break;
      case 'dying':
        b.alpha = Math.max(0, 1 - b.t / 2);
        if (Math.random() < 42 * dt) this.parts.add(b.x + rand(-15, 15), b.y + rand(-15, 15), rand(-20, 20), rand(-60, -20), 1.2, pick(['#f5c542', '#ffffff', '#2a2230']), 3, 0.5);
        if (b.t > 2) b.state = 'gone';
        break;
    }
    if (this.bossAlive()) this.clampPos(b, true);
  }
  updateHazards(dt) {
    for (const h of this.hazards) {
      h.t += dt;
      if (h.track && h.t < h.warn * h.lockFrac) { h.x = h.track.x; h.y = h.track.y; h.ang = h.track.face + (h.angOff || 0); }
      if (h.t >= h.warn && h.dmg > 0 && !h.hit && hazardHits(h, this.player)) {
        // roll kroz udarac ga potroši: i-frameovi koji isteknu dok bljesak još traje ne smiju dati štetu
        if (this.player.isIframe() || this.hurtPlayer(h.dmg, h.x, h.y)) h.hit = true;
      }
    }
    this.hazards = this.hazards.filter(h => h.t <= h.warn + h.life);
    for (const pr of this.projs) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      if (Math.hypot(pr.x - this.player.x, pr.y - this.player.y) < pr.r + this.player.r * 0.7 && this.hurtPlayer(pr.dmg, pr.x, pr.y)) pr.life = 0;
      if (Math.hypot(pr.x, pr.y) > this.R + 10) pr.life = 0;
    }
    this.projs = this.projs.filter(pr => pr.life > 0);
  }

  separate(o) {
    const p = this.player;
    const d = Math.hypot(p.x - o.x, p.y - o.y), m = p.r + o.r;
    if (d < m && d > 0.01) { p.x = o.x + (p.x - o.x) / d * m; p.y = o.y + (p.y - o.y) / d * m; this.clampPos(p); }
  }
  update(dtRaw) {
    this.time += dtRaw;
    if (this.radioPending && this.time > 0.6) { this.radioPending = false; radio(this.spec.radio); return; }
    // izbornik kod aparata zaustavlja svijet dok je otvoren (i skriva kontrole na dodir)
    document.body.classList.toggle('menu', !!this.menu);
    if (this.menu) { this.menu.update(dtRaw); if (this.menu.closed) this.menu = null; return; }
    let dt = dtRaw;
    if (this.slowT > 0) { this.slowT -= dtRaw; dt *= 0.35; }
    // hit-stop: svijet na trenutak stane kad udarac sjedne (ulaz se i dalje bufferira)
    if (this.hitStop > 0) { this.hitStop -= dtRaw; dt = 0; }
    if (this.state === 'play' && !this.victory) {
      if (this.fight && this.bossAlive()) this.fightTime += dtRaw;
      Save.data.time += dtRaw;
      this.saveT += dtRaw;
      if (this.saveT > 5) { this.saveT = 0; Save.write(); }
    }
    this.parts.update(dt);
    this.floats.forEach(f => (f.t += dtRaw)); this.floats = this.floats.filter(f => f.t < 1.1);
    if (this.banner) { this.banner.t += dtRaw; if (this.banner.t > 3.2) this.banner = null; }
    this.shake = Math.max(0, this.shake - dtRaw * 30);
    this.restT = Math.max(0, this.restT - dtRaw);

    if (this.state === 'dead') {
      this.deadT += dtRaw;
      this.updateHazards(dt);
      if (!this.respawning && ((this.deadT > 2.2 && Input.pressed.has('any')) || this.deadT > 7)) {
        this.respawning = true;
        Fade.start(() => this.reset(), 2);
      }
      return;
    }
    this.player.update(dt);
    tryPickupDrop('freud', this.player);
    if (!this.fight && !this.victory && this.player.y < 182) this.startFight();
    const bx0 = this.boss.x, by0 = this.boss.y;
    this.updateBoss(dt);
    this.boss.moving = Math.hypot(this.boss.x - bx0, this.boss.y - by0) > 0.01;
    if (this.boss.moving) this.boss.walkT += dt;
    this.updateHazards(dt);
    // tijela se ne preklapaju, osim dok roll ima i-frameove: tako se prolazi bossu iza leđa
    const p = this.player, b = this.boss;
    if (!p.isIframe()) {
      if (this.bossAlive()) this.separate(b);
    }
    if (this.victory) this.victory.t += dtRaw;
    if (this.twist) this.updateTwist(dtRaw);
    this.updateKlara(dtRaw);
    if (this.victory) {
      if (!this.victory.played && this.victory.t > 1.3) { this.victory.played = true; Sound.play('victory'); }
      // dovoljno dugo da Klara dotrči do igrača prije čestitke
      if (!this.leaving && (this.victory.t > 8 || (this.victory.t > 4.5 && Input.pressed.has('any')))) {
        this.leaving = true;
        Fade.start(() => setScene(new EndingScene()), 1.2);
      }
    }
  }

  draw(c) {
    const p = this.player, b = this.boss;
    const availH = view.h - controlsInset();
    const { fx, fy, other } = this.cameraFocus();
    const Z = cameraZoom(this, p, other, availH);
    const cx = Math.round(cameraX(fx, null, Z) + rand(-1, 1) * this.shake), cy = Math.round(fy - availH / Z / 2 + rand(-1, 1) * this.shake);

    c.fillStyle = '#050407'; c.fillRect(0, 0, view.w, view.h);
    c.save(); c.scale(Z, Z); c.translate(-cx, -cy);
    c.imageSmoothingEnabled = false;
    this.drawArena(c);
    this.drawFloorEffects(c);
    for (const h of this.hazards) if (!h.custom) drawHazard(c, h);
    for (const pr of this.projs) {
      c.fillStyle = 'rgba(74,163,255,0.25)'; circle(c, pr.x, pr.y, pr.r + 4);
      c.drawImage(SPR.freudProj[Math.floor(this.time * 8) % 2 ? 'b' : 'a'], Math.round(pr.x - 6), Math.round(pr.y - 6));
    }
    drawDrop(c, 'freud', this.time);
    const k = this.klara;
    if (k.freed) drawCharacter(c, SPR.klara, k.x, k.y, k.face, { frame: walkFrame(k.t, k.walking) });
    const bossBehind = b.y <= p.y;
    if (b.state !== 'gone' && bossBehind) this.drawBoss(c, b);
    if (p.state !== 'dead' || this.deadT < 0.4) p.draw(c);
    if (b.state !== 'gone' && !bossBehind) this.drawBoss(c, b);
    this.parts.draw(c);
    this.drawTopEffects(c);
    drawFloats(c, this.floats);
    c.restore();

    const vg = c.createRadialGradient(view.w / 2, availH / 2, 80, view.w / 2, availH / 2, Math.max(view.w, view.h) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = vg; c.fillRect(0, 0, view.w, view.h);

    this.drawHUD(c);
    this.drawOverlays(c);
    if (this.menu) this.menu.draw(c);
  }
  cameraFocus() {
    const p = this.player, b = this.boss;
    if (this.fight && this.bossAlive()) {
      this.camK = bossCamK(this.camK, b, p);
      return { fx: p.x + (b.x - p.x) * this.camK, fy: p.y + (b.y - p.y) * this.camK, other: b };
    }
    if (this.klara.freed) return { fx: (p.x + this.klara.x) / 2, fy: (p.y + this.klara.y) / 2, other: null };
    return { fx: p.x, fy: p.y, other: null };
  }
  drawFloorEffects() {}
  drawTopEffects() {}
  drawArena(c) {
    const R = this.R, a = this.ante, gapA = Math.asin(44 / R), A = SPR.arena;
    // pločica 20x20; rub tepiha se okreće samo za 90° pa pikseli ostaju oštri
    const tile = (img, x, y, quarter = 0) => {
      if (!quarter) { c.drawImage(img, x, y); return; }
      c.save(); c.translate(x + 10, y + 10); c.rotate(quarter * Math.PI / 2); c.drawImage(img, -10, -10); c.restore();
    };
    const ab = (x, y) => ((x + y) / 20) & 1;
    // police s knjigama iza ruba arene, uspravne (3/4 pogled, ništa se ne rotira)
    for (let i = 0; i < 24; i++) {
      const ang = i / 24 * TAU;
      if (Math.abs(angDiff(ang, Math.PI / 2)) < 0.45 || i === this.spec.doorSlot) continue;
      drawProp(c, 'BOOKCASE', 'img', Math.cos(ang) * (R + 22), Math.sin(ang) * (R + 22) + 14);
    }
    // predvorje: kameni pod i zidovi (crta se prije arene da pod arene prekrije spoj)
    c.save(); c.beginPath(); c.rect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0); c.clip();
    for (let y = 160; y < a.y1; y += 20) for (let x = -60; x < 60; x += 20) tile(ab(x, y) ? A.stoneB : A.stoneA, x, y);
    c.restore();
    for (let y = 180; y <= a.y1; y += 20) { tile(A.wallTop, a.x0 - 20, y); tile(A.wallTop, a.x1, y); }
    for (let x = a.x0; x < a.x1; x += 20) tile(A.wallTop, x, a.y1);
    c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip();
    for (let y = -R; y < R; y += 20) for (let x = -R; x < R; x += 20) tile(ab(x, y) ? A.floorB : A.floorA, x, y);
    const rx0 = -120, rx1 = 120, ry0 = -100, ry1 = 100;
    for (let y = ry0; y < ry1; y += 20) for (let x = rx0; x < rx1; x += 20) {
      if (y === ry0) tile(A.rugEdge, x, y, 0);
      else if (y === ry1 - 20) tile(A.rugEdge, x, y, 2);
      else if (x === rx0) tile(A.rugEdge, x, y, 3);
      else if (x === rx1 - 20) tile(A.rugEdge, x, y, 1);
      else tile(ab(x, y) ? A.rugB : A.rugA, x, y);
    }
    const eg = c.createRadialGradient(0, 0, R * 0.6, 0, 0, R);
    eg.addColorStop(0, 'rgba(40,18,60,0)'); eg.addColorStop(1, 'rgba(40,18,60,0.5)');
    c.fillStyle = eg; c.fillRect(-R, -R, R * 2, R * 2);
    c.restore();
    drawProp(c, 'COUCH', 'img', 0, -R + 40);
    const k = this.klara;
    if (!k.freed) {
      // leži na kauču kao pacijent: stojeća sličica okrenuta za 90°, glava na jastuku
      c.save(); c.imageSmoothingEnabled = false;
      c.translate(Math.round(k.x), Math.round(k.y)); c.rotate(-Math.PI / 2);
      c.drawImage(SPR.klara.normal.down.stand, -SPR_W / 2, -SPR_H / 2);
      c.restore();
      const pulse = 1 + Math.sin(this.time * 2.5) * 0.04, by = k.y;
      const bg = c.createRadialGradient(k.x, by, 4, k.x, by, 22 * pulse);
      bg.addColorStop(0, 'rgba(170,120,255,0.05)'); bg.addColorStop(0.8, 'rgba(170,120,255,0.22)'); bg.addColorStop(1, 'rgba(210,180,255,0.55)');
      c.fillStyle = bg; c.beginPath(); c.arc(k.x, by, 22 * pulse, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(220,200,255,0.5)'; c.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const a = this.time * 1.4 + i * TAU / 3;
        c.beginPath(); c.arc(k.x, by, 16 * pulse, a, a + 1.1); c.stroke();
      }
      c.font = font(8, FONT_UI, '800'); c.textAlign = 'center'; c.fillStyle = 'rgba(255,179,209,0.9)';
      c.fillText(CONFIG.imeDjevojke.toUpperCase(), k.x, by - 25);
    }
    if (this.boss.state === 'dormant' || this.spec.emptyChair) drawProp(c, 'ARMCHAIR', 'img', 0, -102);
    c.strokeStyle = '#2a2234'; c.lineWidth = 6;
    c.beginPath(); c.arc(0, 0, R, Math.PI / 2 + gapA, Math.PI / 2 - gapA + TAU); c.stroke();
    // lampe uz rub; sjaj oko sjenila je efekt i ostaje vektorski
    for (const ang of this.lamps) {
      const lx = Math.round(Math.cos(ang) * (R - 16)), ly = Math.round(Math.sin(ang) * (R - 16));
      drawProp(c, 'LAMP', 'img', lx, ly + 14);
      const fl = 0.75 + Math.sin(this.time * 9 + ang * 7) * 0.1 + Math.random() * 0.08;
      const lg = c.createRadialGradient(lx, ly - 11, 1, lx, ly - 11, 40);
      lg.addColorStop(0, `rgba(255,190,110,${0.32 * fl})`); lg.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = lg; c.beginPath(); c.arc(lx, ly - 11, 40, 0, TAU); c.fill();
    }
    const m = this.machine;
    if (this.restT > 0) { c.fillStyle = `rgba(255,200,120,${this.restT * 0.3})`; circle(c, m.x, m.y - 6, 40); }
    drawProp(c, 'COFFEE_MACHINE', 'img', m.x, a.y1);
    for (const msg of this.msgs) {
      const pulse = 0.35 + Math.sin(this.time * 3 + msg.x) * 0.15;
      const g = c.createRadialGradient(msg.x, msg.y, 0, msg.x, msg.y, 11);
      g.addColorStop(0, `rgba(255,170,80,${pulse})`); g.addColorStop(1, 'rgba(255,170,80,0)');
      c.fillStyle = g; c.beginPath(); c.arc(msg.x, msg.y, 11, 0, TAU); c.fill();
      drawProp(c, 'FLOOR_MESSAGE', Math.floor(this.time * 2 + msg.x) % 2 ? 'b' : 'a', msg.x, msg.y + 4);
    }
    const gy = Math.round(Math.sqrt(R * R - 44 * 44) - 4);
    if (!this.fight) drawFogWall(c, -48, gy - 14, 96, 24, this.time);
    else if (this.bossAlive()) {
      c.fillStyle = `rgba(255,80,60,${0.25 + Math.sin(this.time * 6) * 0.08})`;
      c.fillRect(-44, gy - 2, 88, 5);
    }
  }
  // zamah je telegraf, udarac je trenutak štete
  bossFrame(b) {
    const A = b.atk;
    if (b.state === 'broken') return 'kneel';
    if (b.state === 'attack' && A) return A.name === 'pillars' || A.stage === 'wind' ? 'windup' : 'strike';
    if (b.state === 'block' || b.state === 'transition') return 'windup';
    if (b.state === 'dying') return 'strike';
    if (b.moving) return ['walkA', 'stand', 'walkB', 'stand'][Math.floor(b.walkT / 0.14) % 4];
    return 'stand';
  }
  drawBoss(c, b) {
    const col = this.spec.phases[b.phase].color;
    const winding = b.state === 'attack' && b.atk && b.atk.stage === 'wind';
    const recovering = b.state === 'recover';
    const jx = winding ? Math.round(rand(-1, 1)) : 0;
    // stopala su 10 px ispod središta kolizije, glava oko 22 px iznad
    const feetY = b.y + 10, headY = b.y - 22, bodyY = b.y - 8;
    c.save();
    c.globalAlpha = b.alpha;
    const auraA = b.state === 'dormant' ? 0.15 : winding ? 0.55 + Math.sin(this.time * 30) * 0.15 : 0.3;
    const auraCol = recovering ? '170,170,180' : col;
    const ag = c.createRadialGradient(b.x, bodyY, b.r * 0.5, b.x, bodyY, b.r * 2.3);
    ag.addColorStop(0, `rgba(${auraCol},${auraA})`); ag.addColorStop(1, `rgba(${auraCol},0)`);
    c.fillStyle = ag; c.beginPath(); c.arc(b.x, bodyY, b.r * 2.3, 0, TAU); c.fill();
    shadow(c, b.x, feetY - 3, 13, 4);
    const set = this.spec.sprites[b.phase];
    const img = (b.flash > 0 ? set.flash : set.normal)[dirFromAngle(b.face)][this.bossFrame(b)];
    c.imageSmoothingEnabled = false;
    c.drawImage(img, Math.round(b.x - img.width / 2) + jx, Math.round(feetY - img.height));
    if (b.phase === 3 && this.spec.halo) { c.strokeStyle = `rgba(245,197,66,${0.6 + Math.sin(this.time * 4) * 0.2})`; c.lineWidth = 2; c.beginPath(); c.ellipse(b.x, headY - 14, 10, 3, 0, 0, TAU); c.stroke(); }
    if (b.state === 'block') {
      c.strokeStyle = 'rgba(156,208,255,0.9)'; c.lineWidth = 4;
      c.beginPath(); c.arc(b.x, bodyY, b.r + 7, b.face - 1.2, b.face + 1.2); c.stroke();
    }
    c.restore();
    if (recovering || b.state === 'broken') drawDizzyStars(c, b.x, headY - 12, this.time);
  }
  drawHUD(c) {
    const p = this.player, b = this.boss;
    drawHeroHUD(c, p);
    if (this.fight && b.state !== 'gone' && b.state !== 'dying') {
      const ph = this.spec.phases[b.phase];
      drawBossBar(c, this.spec.name, `Faza ${b.phase} · ${ph.name}`, ph.color, b, [1 / 3, 2 / 3]);
    }
    const near = this.msgs.find(m => Math.hypot(m.x - p.x, m.y - p.y) < 14);
    const atMachine = !this.fight && Math.hypot(p.x - this.machine.x, p.y - this.machine.y) < 40;
    const by2 = combatUiBottom() - (this.fight ? 52 : 20);
    if (near && this.state === 'play') {
      const W = Math.min(view.w - 30, 420);
      c.font = font(13, FONT_SERIF, 'italic');
      const lines = wrapText(c, near.text, W - 20);
      const H = 30 + lines.length * 17, top = by2 + 4 - H;
      c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(view.w / 2 - W / 2, top, W, H);
      c.strokeStyle = 'rgba(255,190,110,0.35)'; c.lineWidth = 1; c.strokeRect(view.w / 2 - W / 2 + 0.5, top + 0.5, W - 1, H - 1);
      c.textAlign = 'center'; c.font = font(9, FONT_SERIF); c.fillStyle = 'rgba(255,220,170,0.7)';
      c.fillText('PORUKA NA PODU', view.w / 2, top + 14);
      c.font = font(13, FONT_SERIF, 'italic'); c.fillStyle = '#f3e6d0';
      lines.forEach((ln, i) => c.fillText(ln, view.w / 2, top + 32 + i * 17));
    } else if (atMachine && this.state === 'play') {
      c.textAlign = 'center'; c.font = font(12, FONT_UI, '700'); c.fillStyle = '#ffd9a0';
      c.fillText(isTouch() ? 'KAVA: odmor i nadogradnja' : 'E: odmor i nadogradnja (checkpoint)', view.w / 2, by2);
    }
    drawControlsHint(c, CONTROLS_BORBA, this.time);
  }
  drawOverlays(c) {
    if (this.banner && this.state === 'play' && !this.victory) drawBanner(c, this.banner);
    if (this.state === 'dead') drawDeathOverlay(c, this.deadT);
    if (this.victory && this.victory.t > 1.0) {
      const t = this.victory.t - 1.0;
      drawWinBand(c, 'VICTORY', this.spec.winText, clamp(t / 0.8, 0, 1), Math.min(50, view.w * 0.12), 6, 1 + Math.min(t, 6) * 0.012, true);
    }
  }
}
