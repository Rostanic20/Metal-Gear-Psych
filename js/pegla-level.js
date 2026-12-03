'use strict';
const PEGLA_PHASE = {
  1: { name: 'Vizita', color: '88,214,141', speed: 74, cd: [0.4, 0.8] },
  2: { name: 'Prati te', color: '255,159,67', speed: 62, cd: [0.4, 0.75] },
  3: { name: 'Noćna smjena', color: '90,160,255', speed: 52, cd: [0.45, 0.9] },
};
const PEGLA_BANNER = {
  1: ['PEGLA, MEDICINSKI BRAT', '„Vrijeme je za vizitu.“'],
  2: ['FAZA II · PRATI TE', '„Hej. Hej! Čekaj me.“'],
  3: ['FAZA III · NOĆNA SMJENA', '„Pegle su zagrijane.“'],
};
const PEGLA_PATTERNS = {
  1: { farDist: 120, far: { stab: 0.55, bigSpit: 0.25, hej: 0.2 }, near: { spit: 0.65, stab: 0.35 }, gapCloser: 'hej' },
  2: { farDist: 140, far: { trail: 0.35, bigSpit: 0.3, pills: 0.15, hej: 0.2 }, near: { spit: 0.4, stab: 0.25, trail: 0.35 }, gapCloser: 'hej' },
  3: { farDist: 130, far: { paddles: 0.35, bigSpit: 0.35, shock: 0.15, hej: 0.15 }, near: { spit: 0.3, paddles: 0.35, shock: 0.35 }, gapCloser: 'hej' },
};
const PEGLA_COMBO = {
  1: { spit: ['stab', 'spit'], stab: ['spit'] },
  2: { spit: ['stab', 'trail'], stab: ['spit'], bigSpit: ['spit'] },
  3: { spit: ['paddles', 'shock'], bigSpit: ['shock'], stab: ['spit'] },
};
const SPIT_COLORS = ['rgba(225,240,250,0.9)', 'rgba(190,225,240,0.85)', 'rgba(255,255,255,0.9)'];
const ZAP_COLORS = ['#bfe6ff', '#ffffff', '#6fc3ff'];

const PEGLA_ATTACKS = {
  // glavni napad sprijeda: nagne se i pljune stožac kapljica
  spit: {
    range: 64,
    start(L, b, A) {
      A.w = bossWind(0.5);
      L.addHazard({ shape: 'arc', r: 72, half: 0.7, warn: A.w, dmg: bossDmg(17), track: b, lockFrac: 0.6 });
      Sound.play('snap');
    },
    update(L, b, A, dt) {
      if (A.stage === 'wind') {
        L.trackPlayer(A, 0.6, dt);
        if (A.t >= A.w) { A.stage = 'strike'; A.t = 0; Sound.play('spit'); L.spray(b, 0.7, 72); }
      } else if (A.t >= 0.2) L.recover(0.5);
    },
  },
  // ubod špricom iz zaleta; svaki pogodak puni dozu sedativa
  stab: {
    range: 170,
    start(L, b, A) {
      const p = L.player;
      A.w = bossWind(0.55); A.len = clamp(Math.hypot(p.x - b.x, p.y - b.y) + 40, 90, 200);
      L.addHazard({ shape: 'rect', w: 2 * (STAB_REACH + p.r * 0.6), len: A.len, warn: A.w, life: 0, track: b, lockFrac: 0.7 });
      Sound.play('snap');
    },
    update(L, b, A, dt) {
      const p = L.player;
      if (A.stage === 'wind') { L.trackPlayer(A, 0.7, dt); if (A.t >= A.w) { A.stage = 'go'; A.t = 0; A.d = 0; Sound.play('dash'); } return; }
      L.stepBoss(460, dt); A.d += 460 * dt;
      const dx = p.x - b.x, dy = p.y - b.y, ca = Math.cos(b.face), sa = Math.sin(b.face);
      const ahead = dx * ca + dy * sa, side = Math.abs(dy * ca - dx * sa);
      if (!A.hit && ahead > 0 && ahead < b.r + STAB_REACH + p.r && side < STAB_REACH + p.r * 0.6 && L.hurtPlayer(bossDmg(10), b.x, b.y)) { A.hit = true; L.inject(); }
      if (A.d >= A.len || Math.hypot(b.x, b.y) > L.R - b.r - 1) L.recover(0.8);
    },
  },
  // velika pljuvačka u luku: gdje padne, ostane ljepljiva lokva
  bigSpit: {
    start(L, b, A) {
      const p = L.player;
      A.w = bossWind(0.75); A.tx = p.x; A.ty = p.y;
      L.addHazard({ shape: 'circle', r: 30, warn: A.w, life: 0.12, dmg: bossDmg(16), x: p.x, y: p.y, track: null, glob: { x: b.x, y: b.y - 16 } });
      Sound.play('snap');
    },
    update(L, b, A, dt) {
      if (A.stage === 'wind') {
        b.face = turnToward(b.face, Math.atan2(A.ty - b.y, A.tx - b.x), 6 * dt);
        if (!A.thrown && A.t >= A.w * GLOB_THROW) { A.thrown = true; Sound.play('spit'); }
        if (A.t >= A.w) { A.stage = 'after'; A.t = 0; Sound.play('splat'); L.addPuddle(A.tx, A.ty); }
      } else if (A.t >= 0.3) L.recover(0.65);
    },
  },
  // gazi točno po tvojim otiscima i brži je od tvog hoda: bijegom ga se ne riješiš
  trail: {
    start(L, b, A) { A.w = bossWind(0.6); A.steps = []; A.side = 1; Sound.play('snap'); },
    update(L, b, A, dt) {
      const p = L.player, last = A.steps[A.steps.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= TRAIL_STEP) {
        const a = last ? Math.atan2(p.y - last.y, p.x - last.x) + Math.PI / 2 : 0;
        const lim = L.R - b.r - 1, pd = Math.hypot(p.x, p.y), k = pd > lim ? lim / pd : 1;
        A.side = -A.side;
        A.steps.push({ x: p.x, y: p.y, px: p.x * k, py: p.y * k, fx: p.x + Math.cos(a) * 3 * A.side, fy: p.y + Math.sin(a) * 3 * A.side });
      }
      if (A.stage === 'wind') {
        b.face = turnToward(b.face, Math.atan2(p.y - b.y, p.x - b.x), 4 * dt);
        if (A.t >= A.w) { A.stage = 'go'; A.t = 0; }
        return;
      }
      let move = Math.min(TRAIL_SPEED[0] + TRAIL_SPEED[1] * A.t, TRAIL_SPEED[2]) * dt;
      while (move > 0) {
        const s = A.steps.length > 1 ? A.steps[0] : null, tx = s ? s.px : p.x, ty = s ? s.py : p.y;
        const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
        if (d > 0.5) b.face = Math.atan2(dy, dx);
        if (d > move) { b.x += dx / d * move; b.y += dy / d * move; break; }
        b.x = tx; b.y = ty; move -= d;
        if (!s) break;
        A.steps.shift();
      }
      if (Math.hypot(p.x - b.x, p.y - b.y) < b.r + p.r + 2) {
        if (p.state === 'roll') { L.recover(0.9); return; }
        if (L.hurtPlayer(bossDmg(16), b.x, b.y)) { L.recover(0.7); return; }
      }
      if (A.t >= TRAIL_TIME) L.recover(1.0);
    },
  },
  // prospe tablete po podu i krene ih jesti; svaka ga malo izliječi, osim ako je prije zgaziš
  pills: {
    start(L, b, A) { A.w = bossWind(0.5); A.pause = 0; Sound.play('snap'); },
    update(L, b, A, dt) {
      if (A.stage === 'wind') {
        if (A.t >= A.w) {
          A.stage = 'eat'; A.t = 0; A.pause = 0.5;
          Sound.play('proj');
          for (let i = 0; i < 5; i++) {
            const a = rand(0, TAU), d = rand(60, 150);
            let x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
            const r = Math.hypot(x, y), max = L.R * 0.8;
            if (r > max) { x *= max / r; y *= max / r; }
            L.pills.push({ x, y, fx: b.x, fy: b.y - 14, t: 0 });
          }
        }
        return;
      }
      if (A.pause > 0) { A.pause -= dt; return; }
      const landed = L.pills.filter(q => q.t >= PILL_FLIGHT);
      if (!landed.length || A.t > 8) { L.recover(0.8); return; }
      const q = landed.reduce((m, o) => (Math.hypot(o.x - b.x, o.y - b.y) < Math.hypot(m.x - b.x, m.y - b.y) ? o : m));
      const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy);
      b.face = Math.atan2(dy, dx);
      if (d > 8) { const s = Math.min(d, 85 * dt); b.x += dx / d * s; b.y += dy / d * s; return; }
      q.gone = true; L.pills = L.pills.filter(o => !o.gone);
      L.healBoss(b.maxHp * TUNING.peglaTablete);
      A.pause = 0.55;
    },
  },
  // dvije elektrode na podu, struja između njih okreće se kao kazaljka
  paddles: {
    start(L, b, A) {
      const p = L.player;
      A.w = bossWind(0.85); A.px = b.x; A.py = b.y; A.dur = 2.6;
      A.spin = Math.random() < 0.5 ? 1 : -1;
      A.ang = Math.atan2(p.y - b.y, p.x - b.x) - A.spin * 1.3;
      A.hz = [0, Math.PI].map(off => {
        L.addHazard({ shape: 'rect', w: 10, len: PADDLE_LEN, warn: A.w, life: A.dur, dmg: bossDmg(20), x: A.px, y: A.py, ang: A.ang + off, track: null, custom: true, off });
        return L.hazards[L.hazards.length - 1];
      });
      Sound.play('snap'); Sound.play('hum');
    },
    update(L, b, A, dt) {
      b.x = A.px; b.y = A.py;
      if (A.stage === 'wind') { if (A.t >= A.w) { A.stage = 'go'; A.t = 0; Sound.play('zap'); } return; }
      A.ang += A.spin * 1.25 * dt;
      for (const h of A.hz) h.ang = A.ang + h.off;
      if (Math.random() < 30 * dt) {
        const side = Math.random() < 0.5 ? 0 : Math.PI, d = rand(10, PADDLE_LEN);
        L.parts.add(A.px + Math.cos(A.ang + side) * d, A.py + Math.sin(A.ang + side) * d, rand(-40, 40), rand(-40, 40), 0.25, pick(ZAP_COLORS), 2);
      }
      if (A.t >= A.dur) L.recover(1.0);
    },
  },
  // udari elektrodama o pod: struja ide oko njega i kroz svaku lokvu pljuvačke
  shock: {
    start(L, b, A) {
      A.w = bossWind(0.95);
      L.addHazard({ shape: 'circle', r: 56, warn: A.w, life: 0.15, dmg: bossDmg(22), track: b });
      for (const q of L.puddles) L.addHazard({ shape: 'circle', r: q.r, warn: A.w, life: 0.15, dmg: bossDmg(22), x: q.x, y: q.y, track: null });
      Sound.play('snap'); Sound.play('hum');
    },
    update(L, b, A) {
      if (A.stage === 'wind' && A.t >= A.w) {
        A.stage = 'after'; A.t = 0; L.shake = 10; Sound.play('zap');
        L.zapBurst(b.x, b.y, 56);
        for (const q of L.puddles) L.zapBurst(q.x, q.y, q.r);
        L.puddles = [];
      } else if (A.stage === 'after' && A.t >= 0.3) L.recover(0.8);
    },
  },
  // nestane i stvori se iza tebe, pa odmah pljune
  hej: {
    start(L, b, A) {
      A.w = 0;
      L.parts.burst(b.x, b.y - 12, 18, 'rgba(235,240,245,0.85)', 90, 0.5, 4);
      Sound.play('poof');
      b.alpha = 0;
    },
    update(L, b, A) {
      if (A.t < 0.4) return;
      const p = L.player, a = p.face + Math.PI;
      b.x = p.x + Math.cos(a) * 44; b.y = p.y + Math.sin(a) * 44;
      L.clampPos(b, true);
      b.face = Math.atan2(p.y - b.y, p.x - b.x); b.alpha = 1;
      L.parts.burst(b.x, b.y - 12, 18, 'rgba(235,240,245,0.85)', 90, 0.5, 4);
      Sound.play('poof');
      L.addFloat(b.x, b.y - 42, '!', '#ffffff', 16);
      L.startAttack('spit', true);
    },
  },
  // očajnički napad: mrak, vidi se samo snop njegove lampice; tko mu se došulja iza leđa, sruši ga
  kodPlavi: {
    start(L, b, A) {
      A.w = bossWind(1.2); A.spot = 0; A.cool = 0; A.beep = 0; A.dir = Math.random() < 0.5 ? 1 : -1;
      L.banner = { title: 'KOD PLAVI', sub: '', t: 0 };
      L.dark = { k: 0, on: true, look: b.face };
      L.slowT = 0.4; L.shake = 8;
      Sound.play('phase'); Sound.play('beep');
    },
    update(L, b, A, dt) {
      const p = L.player, D = L.dark;
      if (A.stage === 'wind') { D.look = b.face; if (A.t >= A.w) { A.stage = 'dark'; A.t = 0; } return; }
      A.beep -= dt;
      if (A.beep <= 0) { A.beep = 0.8; Sound.play('beep'); }
      const toP = Math.atan2(p.y - b.y, p.x - b.x);
      const seen = Math.hypot(p.x - b.x, p.y - b.y) < LAMP_LEN && Math.abs(angDiff(D.look, toP)) < LAMP_HALF;
      if (seen) { A.spot += dt; D.look = turnToward(D.look, toP, 2.5 * dt); } else { A.spot = Math.max(0, A.spot - dt); D.look += A.dir * 0.9 * dt; }
      b.face = D.look;
      A.cool -= dt;
      if (A.spot > 0.3 && A.cool <= 0) {
        A.spot = 0; A.cool = 1.2;
        L.addHazard({ shape: 'circle', r: 34, warn: 0.45, life: 0.12, dmg: bossDmg(28), x: p.x, y: p.y, track: null });
        Sound.play('snap');
      }
      if (A.t >= TUNING.peglaMrak) { L.lightsOn(); L.recover(2.0); }
    },
  },
};
const STAB_REACH = 12;
const GLOB_THROW = 0.4;      // dio najave nakon kojeg pljuvačka poleti
const TRAIL_STEP = 12, TRAIL_SPEED = [100, 25, 160], TRAIL_TIME = 5;
const PILL_FLIGHT = 0.45;
const PADDLE_LEN = 175;
const LAMP_LEN = 240, LAMP_HALF = 0.32;
const PUDDLE_LIFE = 14;

const PEGLA_SPEC = {
  name: 'Pegla, medicinski brat', phases: PEGLA_PHASE, banners: PEGLA_BANNER, patterns: PEGLA_PATTERNS, combo: PEGLA_COMBO, attacks: PEGLA_ATTACKS,
  desperate: 'kodPlavi', radio: null, smoke: false, greed: false, halo: false, emptyChair: true, doorSlot: 15,
  get hp() { return TUNING.peglaHP; },
  get phaseCoins() { return TUNING.novciciFazaPegla; },
  get ravnoteza() { return TUNING.peglaRavnoteza; },
  get nizovi() { return TUNING.peglaNizovi; },
  get povici() { return CONFIG.klaraPoviciPegla; },
  get sprites() { return SPR.pegla; },
  get winText() { return `Smjena gotova. ${CONFIG.imeDjevojke} je slobodna!`; },
};

// Ista dvorana kao kod Freuda. Prvi ulazak (intro) je scena: vrata se otvore, Pegla izađe i progovori.
class PeglaLevel extends FreudLevel {
  constructor(intro) {
    super();
    this.radioPending = false;
    if (intro || !Save.data.peglaUvod) this.startCutscene();
  }
  get spec() { return PEGLA_SPEC; }
  get doorAngle() { return this.spec.doorSlot / 24 * TAU; }
  reset() {
    super.reset();
    const b = this.boss, a = this.doorAngle;
    b.x = Math.cos(a) * (this.R - 40); b.y = Math.sin(a) * (this.R - 40); b.face = a + Math.PI;
    this.puddles = []; this.pills = [];
    this.dose = 0; this.doseT = 0; this.dark = null; this.cut = null;
  }

  startCutscene() {
    const p = this.player, b = this.boss, a = this.doorAngle;
    p.x = 0; p.y = 40; p.face = -Math.PI / 2;
    b.x = Math.cos(a) * (this.R + 14); b.y = Math.sin(a) * (this.R + 14); b.face = a + Math.PI; b.alpha = 0;
    this.cut = { t: 0, creak: false, said: false };
  }
  updateCutscene(dt) {
    const C = this.cut, b = this.boss, a = this.doorAngle;
    C.t += dt; this.time += dt;
    this.parts.update(dt);
    if (!C.creak && C.t > 0.8) { C.creak = true; Sound.play('door'); }
    b.moving = false;
    if (C.t > 1.4) {
      b.alpha = Math.min(1, (C.t - 1.4) * 3);
      const tx = Math.cos(a) * (this.R - 40), ty = Math.sin(a) * (this.R - 40), dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
      if (d > 1) { const s = Math.min(d, 45 * dt); b.x += dx / d * s; b.y += dy / d * s; b.moving = true; b.walkT += dt; }
      else b.face = turnToward(b.face, Math.atan2(this.player.y - b.y, this.player.x - b.x), 3 * dt);
    }
    if (!C.said && C.t > 3.2) {
      C.said = true;
      const s = Save.data.freudTime || 0, time = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      Dialog.queue.push(...CONFIG.peglaUvod.map(d => ({ ...d, tekst: d.tekst.replace('{vrijeme}', time) })));
      return;
    }
    if (C.said) {
      this.cut = null;
      Save.data.peglaUvod = true; Save.write();
      this.startFight();
    }
  }
  cameraFocus() {
    if (!this.cut) return super.cameraFocus();
    const p = this.player, b = this.boss;
    return { fx: (p.x + b.x) / 2, fy: (p.y + b.y) / 2, other: b };
  }

  update(dtRaw) {
    if (this.cut) { this.updateCutscene(dtRaw); return; }
    super.update(dtRaw);
    if (this.victory && !this.victory.said && this.victory.t > 1.2) { this.victory.said = true; Dialog.queue.push(...CONFIG.peglaZadnjeRijeci); }
    this.updateDark(dtRaw);
    if (this.fight && this.bossAlive() && this.state === 'play' && !this.menu) this.updateWard(dtRaw);
  }
  updateWard(dt) {
    const p = this.player;
    for (const q of this.puddles) q.t += dt;
    this.puddles = this.puddles.filter(q => q.t < PUDDLE_LIFE);
    for (const q of this.pills) {
      q.t += dt;
      if (q.t >= PILL_FLIGHT && Math.hypot(p.x - q.x, p.y - q.y) < 11) {
        q.gone = true;
        Sound.play('crunch');
        this.parts.burst(q.x, q.y, 8, '#f5f0e6', 60, 0.3, 2);
      }
    }
    this.pills = this.pills.filter(q => !q.gone && q.t < 10);
    if (this.dose > 0 && (this.doseT += dt) > 9) this.dose = 0;
  }
  updateDark(dt) {
    const D = this.dark;
    if (!D) return;
    const A = this.boss.atk;
    if (!A || A.name !== 'kodPlavi') D.on = false;
    D.k = D.on ? Math.min(1, D.k + dt / 0.8) : D.k - dt / 0.6;
    if (D.k <= 0) this.dark = null;
  }
  lightsOn() { if (this.dark) this.dark.on = false; }
  inject() {
    const p = this.player;
    this.dose++; this.doseT = 0;
    if (p.state === 'dead' || this.dose < TUNING.peglaDoza) return;
    this.dose = 0;
    p.sleepT = TUNING.peglaSan; p.state = 'idle'; p.t = 0; p.phase = null;
    Sound.play('gulp');
  }
  addPuddle(x, y) {
    this.puddles.push({ x, y, r: 26, t: 0 });
    if (this.puddles.length > 4) this.puddles.shift();
    for (let i = 0; i < 12; i++) this.parts.add(x, y, rand(-70, 70), rand(-70, 30), 0.3, pick(SPIT_COLORS), 3);
  }
  healBoss(n) {
    const b = this.boss, cap = b.maxHp * (4 - b.phase) / 3;
    const add = Math.round(Math.min(n, cap - 1 - b.hp));
    Sound.play('gulp');
    if (add <= 0) return;
    b.hp += add; b.trail = Math.max(b.trail, b.hp);
    this.addFloat(b.x, b.y - 40, `+${add}`, '#7dffb0', 11);
  }
  spray(b, half, r) {
    for (let i = 0; i < 18; i++) {
      const a = b.face + rand(-half, half), v = rand(r * 2.2, r * 3.6);
      this.parts.add(b.x + Math.cos(a) * 10, b.y - 14 + Math.sin(a) * 10, Math.cos(a) * v, Math.sin(a) * v, rand(0.2, 0.35), pick(SPIT_COLORS), rand(2, 3));
    }
  }
  zapBurst(x, y, r) {
    for (let i = 0; i < 16; i++) {
      const a = rand(0, TAU), d = rand(0, r);
      this.parts.add(x + Math.cos(a) * d, y + Math.sin(a) * d, rand(-60, 60), rand(-90, -20), 0.35, pick(ZAP_COLORS), 3);
    }
  }
  moveMul(p) { return this.puddles.some(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r) ? TUNING.peglaLokva : 1; }

  heroStrike(hero, dmg) { return this.boss.alpha >= 0.5 && super.heroStrike(hero, dmg); }
  separate(o) { if (o.alpha >= 0.5) super.separate(o); }
  damageBoss(dmg) {
    const b = this.boss, A = b.atk;
    const sneak = A && A.name === 'kodPlavi' && A.stage === 'dark' && this.angleFromBossFront() > 1.75;
    super.damageBoss(dmg);
    if (!sneak || b.state !== 'attack' || !this.bossAlive()) return;
    this.lightsOn();
    b.posture = postureMax(b);
    addPosture(this, b, 0, true);
  }
  onBossKilled() {
    this.victory = { t: 0, played: false };
    this.lightsOn(); this.puddles = []; this.pills = [];
    Save.data.level = 7;
    Progress.add(TUNING.novciciPegla);
    Toast.push(`+${novcici(TUNING.novciciPegla)}`, COIN_COLOR, 3);
    Save.write();
  }
  bossFrame(b) {
    const A = b.atk;
    if (b.state === 'attack' && A) {
      const walk = b.moving ? ['walkA', 'stand', 'walkB', 'stand'][Math.floor(b.walkT / 0.14) % 4] : 'stand';
      if (A.name === 'bigSpit') return A.t < A.w * GLOB_THROW && A.stage === 'wind' ? 'windup' : 'strike';
      if (A.name === 'trail' || A.name === 'pills') return A.stage === 'wind' ? 'windup' : walk;
      if (A.name === 'hej') return 'stand';
      if (A.name === 'paddles' || A.name === 'shock') return A.stage === 'wind' ? 'windup' : 'strike';
      if (A.name === 'kodPlavi') return 'strike';
    }
    return super.bossFrame(b);
  }

  drawArena(c) {
    super.drawArena(c);
    const a = this.doorAngle, open = !this.cut || this.cut.t > 1.0;
    drawProp(c, 'ARENA_DOOR', open ? 'open' : 'closed', Math.cos(a) * (this.R + 22), Math.sin(a) * (this.R + 22) + 14);
  }
  drawFloorEffects(c) {
    const b = this.boss, A = b.atk;
    for (const q of this.puddles) {
      c.globalAlpha = clamp((PUDDLE_LIFE - q.t) / 2, 0, 1);
      drawProp(c, 'SPIT_PUDDLE', 'still', q.x, q.y + 6);
    }
    c.globalAlpha = 1;
    if (A && A.name === 'shock' && A.stage === 'wind' && Math.floor(this.time * 16) % 2) {
      c.strokeStyle = 'rgba(140,210,255,0.9)'; c.lineWidth = 2;
      for (const q of this.puddles) { c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.stroke(); }
    }
    if (A && A.name === 'trail') {
      c.fillStyle = `rgba(${this.spec.phases[b.phase].color},0.6)`;
      for (const q of A.steps) { c.beginPath(); c.ellipse(q.fx, q.fy + 4, 3, 2, 0, 0, TAU); c.fill(); }
    }
    for (const q of this.pills) {
      const k = clamp(q.t / PILL_FLIGHT, 0, 1);
      const x = lerp(q.fx, q.x, k), y = lerp(q.fy, q.y, k) - Math.sin(k * Math.PI) * 30;
      if (k >= 1) {
        const g = c.createRadialGradient(x, y, 0, x, y, 10);
        g.addColorStop(0, `rgba(255,240,200,${0.35 + Math.sin(this.time * 6 + q.x) * 0.15})`); g.addColorStop(1, 'rgba(255,240,200,0)');
        c.fillStyle = g; circle(c, x, y, 10);
      }
      drawProp(c, 'PILL', Math.floor(this.time * 6 + q.x) % 2 ? 'b' : 'a', x, y + 3);
    }
    for (const h of this.hazards) if (h.glob) {
      const k = clamp((h.t / h.warn - GLOB_THROW) / (1 - GLOB_THROW), 0, 1);
      if (k <= 0 || h.t >= h.warn) continue;
      const x = lerp(h.glob.x, h.x, k), y = lerp(h.glob.y, h.y, k) - Math.sin(k * Math.PI) * 50;
      c.fillStyle = 'rgba(215,235,245,0.95)'; circle(c, x, y, 5);
      c.fillStyle = '#ffffff'; circle(c, x - 1.5, y - 1.5, 1.5);
    }
    if (A && A.name === 'paddles' && A.hz) this.drawPaddles(c, A);
  }
  drawPaddles(c, A) {
    const live = A.stage !== 'wind';
    c.save(); c.beginPath(); c.arc(0, 0, this.R, 0, TAU); c.clip();
    for (const h of A.hz) {
      const ex = A.px + Math.cos(h.ang) * PADDLE_LEN, ey = A.py + Math.sin(h.ang) * PADDLE_LEN;
      if (live) {
        c.strokeStyle = 'rgba(110,190,255,0.35)'; c.lineWidth = 10;
        c.beginPath(); c.moveTo(A.px, A.py); c.lineTo(ex, ey); c.stroke();
        c.strokeStyle = 'rgba(200,235,255,0.95)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(A.px, A.py);
        for (let s = 1; s <= 10; s++) {
          const k = s / 10, j = s < 10 ? rand(-4, 4) : 0;
          c.lineTo(lerp(A.px, ex, k) - Math.sin(h.ang) * j, lerp(A.py, ey, k) + Math.cos(h.ang) * j);
        }
        c.stroke();
      } else {
        c.setLineDash([5, 5]); c.strokeStyle = `rgba(150,210,255,${0.4 + (A.t / A.w) * 0.5})`; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(A.px, A.py); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
      }
      const d = Math.min(PADDLE_LEN, this.R - 12 - Math.hypot(A.px, A.py));
      drawProp(c, 'PADDLE', live && Math.floor(this.time * 12) % 2 ? 'spark' : 'idle', A.px + Math.cos(h.ang) * d, A.py + Math.sin(h.ang) * d + 6);
    }
    c.restore();
  }
  drawTopEffects(c) {
    const p = this.player;
    if (this.dose > 0 && this.fight && p.state !== 'dead') {
      for (let i = 0; i < TUNING.peglaDoza; i++) {
        const x = p.x - 7 + i * 6, y = p.y - 36;
        c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 1, y - 1, 5, 5);
        c.fillStyle = i < this.dose ? '#7dffb0' : 'rgba(255,255,255,0.2)'; c.fillRect(x, y, 3, 3);
      }
    }
    if (this.dark) this.drawDark(c);
  }
  // mrak se crta na zaseban platno pa se iz njega izreže krug oko Marina i snop lampice
  drawDark(c) {
    const D = this.dark, b = this.boss, p = this.player;
    const cv = this.darkCv || (this.darkCv = document.createElement('canvas'));
    if (cv.width !== c.canvas.width || cv.height !== c.canvas.height) { cv.width = c.canvas.width; cv.height = c.canvas.height; }
    const d = cv.getContext('2d'), m = c.getTransform();
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, cv.width, cv.height);
    d.fillStyle = `rgba(2,4,14,${0.93 * D.k})`;
    d.fillRect(0, 0, cv.width, cv.height);
    d.setTransform(m);
    d.globalCompositeOperation = 'destination-out';
    const g = d.createRadialGradient(p.x, p.y - 6, 10, p.x, p.y - 6, 48);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g; d.beginPath(); d.arc(p.x, p.y - 6, 48, 0, TAU); d.fill();
    const lx = b.x, ly = b.y - 14, lg = d.createRadialGradient(lx, ly, 10, lx, ly, LAMP_LEN);
    lg.addColorStop(0, 'rgba(0,0,0,1)'); lg.addColorStop(1, 'rgba(0,0,0,0.3)');
    d.fillStyle = lg;
    d.beginPath(); d.moveTo(lx, ly); d.arc(lx, ly, LAMP_LEN, D.look - LAMP_HALF, D.look + LAMP_HALF); d.closePath(); d.fill();
    d.fillStyle = 'rgba(0,0,0,0.6)'; d.beginPath(); d.arc(b.x, b.y - 8, 22, 0, TAU); d.fill();
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(cv, 0, 0);
    c.restore();
    c.save();
    c.globalAlpha = 0.14 * D.k; c.fillStyle = '#fff3c4';
    c.beginPath(); c.moveTo(lx, ly); c.arc(lx, ly, LAMP_LEN, D.look - LAMP_HALF, D.look + LAMP_HALF); c.closePath(); c.fill();
    c.restore();
  }
}
