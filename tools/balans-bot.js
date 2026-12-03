'use strict';
// Mjerni kod koji radi UNUTAR igre (iframe), pa vidi CONFIG, TUNING, klase levela i update().
// Spremanje je isključeno: alat stalno resetira napredak, a localStorage dijeli s pravom igrom.
Save.write = () => {};

const send = m => parent.postMessage(m, '*');
const table = (title, cols, rows, note) => send({ type: 'table', title, cols, rows, note });
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const median = a => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : '-');

// --- borba korak po korak: igra je pauzirana između mjerenja da njezina vlastita petlja ne miješa ---
function step(n = 1) { for (let i = 0; i < n; i++) { update(STEP); Input.pressed.clear(); Input.taps.length = 0; } }
function quiet() { Dialog.cur = null; Dialog.queue.length = 0; Toast.list.length = 0; }
function setBuild(b) {
  Save.reset(); shownRadio.clear();
  const d = Progress.d;
  d.vit = b.vit || 0; d.end = b.end || 0; d.str = b.str || 0;
  d.owned = ['skripta', 'olovka', 'dsm5', 'kutija']; d.weapon = b.weapon || 'skripta'; d.wlvl = { [d.weapon]: b.wlvl || 0 };
}
function enterFight(boss) {
  if (boss === 'freud') {
    Save.data.level = 5; setScene(new FreudLevel()); scene.radioPending = false; quiet();
    scene.player.x = 0; scene.player.y = 175; step(2);
  } else if (boss === 'pegla') {
    Save.data.level = 6; Save.data.peglaUvod = true; setScene(new PeglaLevel(false)); quiet();
    scene.player.x = 0; scene.player.y = 175; step(2);
  } else {
    // borbeni leveli: boss je u gornjoj sobi, ulazi se kroz maglu
    const [level, Cls] = { alfa: [2, StenaraLevel], skinner: [3, LibraryLevel], pavlov: [4, LabLevel] }[boss];
    Save.data.level = level; setScene(new Cls()); scene.radioPending = null; quiet();
    for (const e of scene.enemies) e.dead = true;
    scene.player.x = 260; scene.player.y = 236; step(2);
  }
  quiet();
  return scene;
}

// --- 1) oružja ---
function weaponRows() {
  const fHP = Math.round(TUNING.bossHP), sHP = Math.round(TUNING.skinnerHP);
  const rows = [];
  for (const [k, w] of Object.entries(WEAPON_DEF)) for (const str of [0, 2, 3]) for (const wl of [0, 1]) {
    const dmg = Math.round(w.steta * (1 + TUNING.snagaPoRazini * str) * (1 + TUNING.oruzjePoRazini * wl));
    const cls = TUNING.klaseOruzja[w.klasa];
    const back = Math.round(dmg * cls.sLedja), crit = Math.round(dmg * cls.kriticni);
    const heavy = Math.round(dmg * HEAVY.steta), charged = Math.round(dmg * (HEAVY.steta + CHARGE_BONUS));
    const cycle = w.zamah + w.aktivno + w.oporavak;
    const hWind = w.zamah * HEAVY.zamah + HEAVY.zamahPlus, hCycle = hWind + w.aktivno + w.oporavak * HEAVY.oporavak;
    rows.push([`${w.ime} +${wl}`, str, dmg, back, crit, heavy, charged, r2(w.zamah + w.aktivno), r2(cycle), r1(dmg / cycle), r2(hWind + w.aktivno), r1(heavy / hCycle), w.stamina,
      Math.ceil(sHP / dmg) + ' / ' + Math.ceil(sHP / back), Math.ceil(fHP / dmg) + ' / ' + Math.ceil(fHP / back)]);
  }
  table('Oružja', ['oružje', 'snaga', 'šteta', 's leđa', 'kritično', 'jaki', 'jaki nabijeni', 'do pogotka (s)', 'cijeli udarac (s)', 'šteta/s', 'jaki do pogotka (s)', 'jaki šteta/s', 'stamina',
    `udaraca Skinner (${sHP} HP) sprijeda / s leđa`, `udaraca Freud (${fHP} HP) sprijeda / s leđa`], rows,
  'Šteta/s je bez pauza; "do pogotka" je koliko traje od pritiska do udarca, to mora stati u otvor nakon bossova napada. Roll smije prekinuti oporavak (laka nakon 0.1 s, teška na pola), pa je stvarni ciklus kraći.');
}

// --- 2) napadi bossova, izmjereni pokretanjem u igri ---
function measureAttack(boss, name, phase) {
  setBuild({});
  const L = enterFight(boss), b = L.boss, p = L.player;
  step(200); quiet();
  if (boss === 'freud') { b.phase = phase; b.r = phase === 3 ? 23 : 20; } else { b.phase = phase; if (phase === 2) L.shrink = 1; }
  b.x = 0 + (boss === 'freud' ? 0 : 260); b.y = boss === 'freud' ? 0 : 120; b.face = Math.PI / 2; b.state = 'idle';
  p.x = b.x; p.y = b.y + 40; p.state = 'idle'; p.hp = 9999; p.maxHp = 9999;
  L.hazards = []; L.projs = [];
  const hits = [];
  L.hurtPlayer = dmg => { hits.push(Math.round(dmg)); p.invuln = 0; return true; };
  let warn = null, t = 0, inAttack = 0, recover = 0;
  // osnovna najava, bez nasumične zadrške zamaha, da su brojke iste pri svakom pokretanju
  const hold = TUNING.zadrska;
  TUNING.zadrska = { 1: [0], 2: [0], 3: [0] };
  if (boss === 'freud') L.startAttack(name); else if (boss === 'pavlov') L.pavlovAttack(name); else if (boss === 'alfa') L.alfaAttack(name); else L.skinnerAttack(name);
  TUNING.zadrska = hold;
  for (let i = 0; i < 12 * 120; i++) {
    for (const h of L.hazards) if (h.dmg > 0 || h.shape === 'rect') warn = warn == null ? h.warn : Math.min(warn, h.warn);
    if (b.state === 'attack') inAttack += STEP;
    if (b.state === 'recover') recover += STEP;
    if (b.state === 'idle' && inAttack > 0) break;
    // igrač prati bossa samo dok se napad najavljuje; poslije stoji, inače ga juriš nikad ne stigne
    b.cd = 99;
    if (!b.atk || b.atk.stage === 'wind') { p.x = b.x; p.y = b.y + 40; }
    step(); t += STEP;
  }
  return { warn: warn == null ? '-' : r2(warn), dur: r2(inAttack), recover: r2(recover), hits };
}
function bossAttackRows() {
  const weapons = Object.values(WEAPON_DEF);
  const fits = rec => weapons.map(w => (rec >= w.zamah + w.aktivno ? Math.max(1, Math.floor((rec - w.zamah - w.aktivno) / (w.zamah + w.aktivno + w.oporavak)) + 1) : { v: 0, cls: 'bad' }));
  const rows = [];
  const freud = { 1: ['jabs', 'dash', 'tantrum'], 2: ['jabs', 'sweep', 'projection', 'riposte'], 3: ['slam', 'pillars', 'ring', 'shame'] };
  for (const [ph, names] of Object.entries(freud)) for (const n of names) {
    const m = measureAttack('freud', n, +ph);
    const hitTxt = m.hits.length ? m.hits.join('+') : '0';
    rows.push([`Freud ${PHASE[ph].name}: ${n}`, m.warn, m.dur, hitTxt, m.recover, ...fits(m.recover)]);
  }
  for (const [ph, names] of Object.entries({ 1: ['swipe', 'cards', 'dash'], 2: ['swipe', 'shock'] })) for (const n of names) {
    const m = measureAttack('skinner', n, +ph);
    rows.push([`Skinner ${SKINNER_PHASE[ph].name}: ${n}`, m.warn, m.dur, m.hits.length ? m.hits.join('+') : '0', m.recover, ...fits(m.recover)]);
  }
  for (const [ph, names] of Object.entries({ 1: ['bite', 'dash', 'howl'], 2: ['bite', 'pogo'] })) for (const n of names) {
    const m = measureAttack('alfa', n, +ph);
    rows.push([`Alfa ${ALFA_PHASE[ph].name}: ${n}`, m.warn, m.dur, m.hits.length ? m.hits.join('+') : '0', m.recover, ...fits(m.recover)]);
  }
  for (const [ph, names] of Object.entries({ 1: ['cane', 'lunge', 'drool'], 2: ['cane', 'drool'] })) for (const n of names) {
    const m = measureAttack('pavlov', n, +ph);
    rows.push([`Pavlov ${PAVLOV_PHASE[ph].name}: ${n}`, m.warn, m.dur, m.hits.length ? m.hits.join('+') : '0', m.recover, ...fits(m.recover)]);
  }
  table('Napadi bossova (izmjereno u igri)', ['napad', 'najava (s)', 'trajanje (s)', 'šteta ako stojiš ispred', 'otvoren nakon (s)',
    ...weapons.map(w => `udaraca u otvor: ${w.ime}`)], rows,
  'Najava je vrijeme od crvene zone do udarca (ljudska reakcija ~0.25-0.45 s). "Udaraca u otvor" ne računa hodanje do bossa, a zvjezdice iznad glave pokazuju isti otvor. Napadi s leđa ne trebaju otvor.');
}

// --- 3) koliko udaraca izdržiš ---
function survivalRows() {
  const atks = [['Freud jabs (2 udarca)', 24], ['Freud dash', 18], ['Freud sweep', 20], ['Freud slam', 32], ['Freud ring/pillars', 22], ['Skinner swipe', 18]];
  const rows = [0, 1, 2, 3].map(v => {
    const hp = TUNING.igracHP + TUNING.hpPoRazini * v, withCoffee = hp + TUNING.kavaPunjenja * TUNING.kavaLijeci;
    return [`kondicija ${v}`, hp, withCoffee, ...atks.map(([, d]) => Math.ceil(hp / (d * TUNING.bossSteta)) + ' / ' + Math.ceil(withCoffee / (d * TUNING.bossSteta)))];
  });
  table('Koliko pogodaka izdržiš', ['razina', 'HP', 'HP + 3 kave', ...atks.map(a => a[0] + ' (bez / s kavom)')], rows);
}

// --- 4) ekonomija ---
function economyRows() {
  setBuild({});
  const coinsOf = L => L.enemyDefs.reduce((s, d) => s + L.enemyTypes[d.type].coins, 0);
  Save.data.level = 1; const scripts = new Level1(false).scripts.length;
  Save.data.level = 2; const stenCoins = coinsOf(new StenaraLevel());
  Save.data.level = 3; const libCoins = coinsOf(new LibraryLevel());
  Save.data.level = 4; const labCoins = coinsOf(new LabLevel());
  const faks = scripts * TUNING.novciciPoSkripti;
  const beforeAlfa = faks + stenCoins;
  const beforeSkinner = beforeAlfa + TUNING.novciciFazaAlfa + TUNING.novciciAlfa + libCoins;
  const beforePavlov = beforeSkinner + TUNING.novciciFazaSkinner + TUNING.novciciSkinner + labCoins;
  const beforeFreud = beforePavlov + TUNING.novciciFazaPavlov + TUNING.novciciPavlov;
  const levelCost = n => { let c = 0; for (let i = 0; i < n; i++) c += TUNING.razinaCijena[0] + TUNING.razinaCijena[1] * i; return c; };
  const enough = c => {
    const lv = [1, 2, 3, 4, 5, 6, 7, 8].filter(n => levelCost(n) <= c).length;
    const withWeapon = [0, 1, 2, 3, 4, 5, 6].filter(n => levelCost(n) + TUNING.oruzjeCijena[0] <= c).length - 1;
    return `${lv} razina` + (withWeapon >= 0 ? `, ili oružje +1 i ${withWeapon} razina` : '');
  };
  table('Novčići (bez farmanja)', ['trenutak', 'novčića ukupno', 'dovoljno za'], [
    ['nakon faksa', faks, enough(faks)],
    ['prije Alfa ćuka (sve srušeno)', beforeAlfa, enough(beforeAlfa)],
    ['prije Skinnera (sve srušeno)', beforeSkinner, enough(beforeSkinner)],
    ['prije Pavlova (sve srušeno)', beforePavlov, enough(beforePavlov)],
    ['prije Freuda', beforeFreud, enough(beforeFreud)],
  ], `Razine koštaju ${TUNING.razinaCijena[0]}, +${TUNING.razinaCijena[1]} svaka iduća (ukupno 1: ${levelCost(1)}, 2: ${levelCost(2)}, 3: ${levelCost(3)}, 4: ${levelCost(4)}). Neprijatelji se vraćaju nakon odmora i smrti i plaćaju svaki put (svi zajedno: Štenara ${stenCoins}, knjižnica ${libCoins}, laboratorij ${labCoins}); izgubljena borba s bossom plaća i započetu fazu.`);
}

// --- 5) bot ---
// readHold: koliko često igrač prepozna zadržani zamah i čeka punjenje zone umjesto da rolla na slijepo
const PROF = {
  dobar: { react: 0.22, miss: 0.05, greed: 2, aggr: 0.1, healAt: 0.45, readHold: 0.7 },
  'prosječan': { react: 0.35, miss: 0.15, greed: 3, aggr: 0.3, healAt: 0.35, readHold: 0.4 },
  slab: { react: 0.45, miss: 0.3, greed: 3, aggr: 0.5, healAt: 0.3, readHold: 0.15 },
};
function runFight(boss, build, o) {
  setBuild(build);
  const L = enterFight(boss), p = L.player, S = Input.stick;
  const dmgLog = {}, seen = new Map();
  let traded = 0, total = 0;
  const hurt0 = L.hurtPlayer.bind(L);
  L.hurtPlayer = (dmg, sx, sy) => {
    const B = L.boss, attacking = p.state === 'attack', ok = hurt0(dmg, sx, sy);
    if (ok) { const k = B.atk ? B.atk.name : 'projektil'; dmgLog[k] = (dmgLog[k] || 0) + Math.round(dmg); total += dmg; if (attacking) traded += dmg; }
    return ok;
  };
  let t = 0, window0 = null, swings = 0, landed = 0;
  const flasks0 = p.flasks, hp0 = p.maxHp;
  const press = (a, vx, vy) => { S.active = true; S.x = vx; S.y = vy; Input.pressed.add(a); };
  while (t < 240) {
    quiet();
    const B = L.boss;
    if (B.state === 'dying' || B.state === 'gone' || L.state === 'dead') break;
    const dx = B.x - p.x, dy = B.y - p.y, dist = Math.hypot(dx, dy);
    let threat = null;
    const consider = (key, timeLeft, dir) => {
      if (!seen.has(key)) seen.set(key, { ignore: Math.random() < o.miss, t0: t, reads: Math.random() < o.readHold });
      const info = seen.get(key);
      if (info.ignore || t - info.t0 < o.react) return;
      if (!threat || timeLeft < threat.timeLeft) threat = { timeLeft, dir };
    };
    for (const h of L.hazards) {
      if (h.training) continue;
      // tko ne prepozna zadržani zamah, misli da udarac stiže kao da zadrške nema
      let left = h.warn - h.t;
      if (h.hold && h.t < h.hold) {
        if (!seen.has(h)) seen.set(h, { ignore: Math.random() < o.miss, t0: t, reads: Math.random() < o.readHold });
        if (!seen.get(h).reads) left = h.warn - h.hold - h.t;
      }
      if (h.shape === 'nova') {
        if (Math.hypot(p.x - h.sx, p.y - h.sy) > h.sr * 0.6) consider(h, left, Math.atan2(h.sy - p.y, h.sx - p.x));
        continue;
      }
      if (h.shape === 'ring') {
        const dd = Math.hypot(p.x - h.x, p.y - h.y), inGap = Math.abs(angDiff(h.gap, Math.atan2(p.y - h.y, p.x - h.x))) < h.gapHalf * 0.8;
        const tHit = h.warn + (dd - h.r0) / h.speed - h.t;
        if (!inGap && tHit > -0.05) consider(h, tHit, Math.atan2(h.y - p.y, h.x - p.x));
        continue;
      }
      if (left < -0.02 && h.dmg > 0) continue;
      if (!hazardHits(h, { x: p.x, y: p.y, r: p.r * 1.8 })) continue;
      if (h.shape === 'rect') {
        const side = Math.sign(Math.cos(h.ang) * (p.y - h.y) - Math.sin(h.ang) * (p.x - h.x)) || 1;
        consider(h, Math.max(left, 0.01), h.ang + side * Math.PI / 2);
      } else {
        let dir = Math.atan2(p.y - h.y, p.x - h.x);
        if (h.shape === 'arc' && Math.hypot(p.x - h.x, p.y - h.y) >= 20) dir = h.ang + Math.PI;
        consider(h, left, dir);
      }
    }
    for (const pr of L.projs) {
      const rx = p.x - pr.x, ry = p.y - pr.y, v2 = pr.vx * pr.vx + pr.vy * pr.vy, tc = (rx * pr.vx + ry * pr.vy) / v2;
      if (tc < 0 || tc > 0.8 || Math.hypot(pr.x + pr.vx * tc - p.x, pr.y + pr.vy * tc - p.y) > pr.r + p.r + 6) continue;
      const va = Math.atan2(pr.vy, pr.vx), side = Math.sign(Math.cos(va) * ry - Math.sin(va) * rx) || 1;
      consider(pr, tc, va + side * Math.PI / 2);
    }
    if (B.atk && B.atk.stage === 'go' && ['dash', 'lunge', 'stab', 'trail'].includes(B.atk.name)) {
      const side = Math.sign(Math.cos(B.face) * (p.y - B.y) - Math.sin(B.face) * (p.x - B.x)) || 1;
      const ahead = Math.cos(B.face) * (p.x - B.x) + Math.sin(B.face) * (p.y - B.y), across = Math.abs(-Math.sin(B.face) * (p.x - B.x) + Math.cos(B.face) * (p.y - B.y));
      if (ahead > 0 && across < B.r + 12) consider(B.atk, ahead / 500, B.face + side * Math.PI / 2);
    }
    S.active = false; S.x = 0; S.y = 0;
    const behind = Math.abs(angDiff(B.face, Math.atan2(p.y - B.y, p.x - B.x))) > 1.75;
    if (B.state !== 'recover') window0 = null;
    if (p.state === 'idle') {
      if (threat && threat.timeLeft < 0.3 && p.st >= 8) press('roll', Math.cos(threat.dir), Math.sin(threat.dir));
      else if (threat) { S.active = true; S.x = Math.cos(threat.dir); S.y = Math.sin(threat.dir); }
      else if (p.hp < p.maxHp * o.healAt && p.flasks > 0 && (dist > 85 || B.state === 'recover')) press('act', 0, 0);
      else {
        const reach = p.weapon.domet + B.r - 3;
        if (B.state === 'recover' && window0 == null) { window0 = B; swings = 0; }
        const opening = B.state === 'broken' || (B.state === 'recover' && swings < o.greed) || (behind && B.state !== 'attack' && B.state !== 'transition' && B.state !== 'intro') || (B.state === 'idle' && Math.random() < o.aggr * STEP);
        const blocked = B.state === 'block' && !behind;
        if (opening && !blocked && dist <= reach && p.st > 4) { press('attack', dx / dist, dy / dist); if (B.state === 'recover') swings++; }
        else if (opening && !blocked) { S.active = true; S.x = dx / dist; S.y = dy / dist; }
        else {
          const back = B.face + Math.PI, tx = B.x + Math.cos(back) * 48, ty = B.y + Math.sin(back) * 48;
          let vx = tx - p.x, vy = ty - p.y;
          if (dist < 40) { vx = -dx; vy = -dy; }
          const m = Math.hypot(vx, vy);
          if (m > 4) { S.active = true; S.x = vx / m; S.y = vy / m; }
        }
      }
    }
    const hp = L.boss.hp;
    step(); t += STEP;
    if (L.boss.hp < hp) landed++;
  }
  S.active = false; S.x = 0; S.y = 0;
  const B = L.boss;
  return { win: B.state === 'dying' || B.state === 'gone', t, hpLost: total, traded, flasks: flasks0 - p.flasks, hits: landed, dmgLog, hp0 };
}
const BUILDS_SKINNER = [
  ['skripta, ništa', { weapon: 'skripta' }],
  ['skripta, snaga 2', { weapon: 'skripta', str: 2 }],
  ['DSM-5, ništa', { weapon: 'dsm5' }],
  ['DSM-5, snaga 2', { weapon: 'dsm5', str: 2 }],
];
const BUILDS_ALFA = [
  ['skripta, ništa', { weapon: 'skripta' }],
  ['skripta, snaga 1', { weapon: 'skripta', str: 1 }],
  ['kemijska, ništa', { weapon: 'olovka' }],
];
const BUILDS_PAVLOV = [
  ['skripta, ništa', { weapon: 'skripta' }],
  ['skripta, snaga 2', { weapon: 'skripta', str: 2 }],
  ['DSM-5, snaga 2', { weapon: 'dsm5', str: 2 }],
  ['kutija, snaga 2', { weapon: 'kutija', str: 2 }],
];
const BUILDS_FREUD = [
  ['skripta, ništa', { weapon: 'skripta' }],
  ['DSM-5, ništa', { weapon: 'dsm5' }],
  ['DSM-5, snaga 2', { weapon: 'dsm5', str: 2 }],
  ['DSM-5, snaga 3', { weapon: 'dsm5', str: 3 }],
  ['DSM-5+1, snaga 3, kondicija 1', { weapon: 'dsm5', wlvl: 1, str: 3, vit: 1 }],
  ['DSM-5+1, snaga 2, kondicija 1', { weapon: 'dsm5', wlvl: 1, str: 2, vit: 1 }],
  ['kutija, snaga 2', { weapon: 'kutija', str: 2 }],
];
function botRows(boss, builds, n) {
  const rows = [];
  for (const [bn, b] of builds) for (const [pn, prof] of Object.entries(PROF)) {
    const rs = []; for (let i = 0; i < n; i++) rs.push(runFight(boss, b, prof));
    const wins = rs.filter(r => r.win), dmg = {};
    for (const r of rs) for (const [k, v] of Object.entries(r.dmgLog)) dmg[k] = (dmg[k] || 0) + v / n;
    const top = Object.entries(dmg).sort((a, c) => c[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ');
    const lost = rs.reduce((s, r) => s + r.hpLost, 0), traded = rs.reduce((s, r) => s + r.traded, 0);
    rows.push([bn, pn, { v: `${wins.length}/${n}`, cls: wins.length === n ? 'good' : wins.length < n / 2 ? 'bad' : '' },
      Math.round(median(rs.map(r => r.t))), Math.round(median(rs.map(r => r.hpLost))), median(rs.map(r => r.flasks)),
      median(rs.map(r => r.hits)), lost ? Math.round(traded / lost * 100) + ' %' : '-', top]);
  }
  return rows;
}

window.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'run') return;
  const jobs = [
    ['oružja', weaponRows],
    ['napadi bossova', bossAttackRows],
    ['izdržljivost', survivalRows],
    ['novčići', economyRows],
    ['bot: Alfa ćuko', () => table('Bot protiv Alfa ćuka', ['build', 'igrač', 'pobjeda', 'trajanje (s)', 'HP izgubljen', 'kave', 'pogodaka', 'šteta dok udaraš', 'najviše štete od'], botRows('alfa', BUILDS_ALFA, 8))],
    ['bot: Skinner', () => table('Bot protiv Skinnera', ['build', 'igrač', 'pobjeda', 'trajanje (s)', 'HP izgubljen', 'kave', 'pogodaka', 'šteta dok udaraš', 'najviše štete od'], botRows('skinner', BUILDS_SKINNER, 8))],
    ['bot: Pavlov', () => table('Bot protiv Pavlova', ['build', 'igrač', 'pobjeda', 'trajanje (s)', 'HP izgubljen', 'kave', 'pogodaka', 'šteta dok udaraš', 'najviše štete od'], botRows('pavlov', BUILDS_PAVLOV, 8))],
    ['bot: Freud', () => table('Bot protiv Freuda', ['build', 'igrač', 'pobjeda', 'trajanje (s)', 'HP izgubljen', 'kave', 'pogodaka', 'šteta dok udaraš', 'najviše štete od'], botRows('freud', BUILDS_FREUD, 8),
      '"Šteta dok udaraš" je dio primljene štete koji te pogodio usred vlastitog udarca: kod sporih oružja to je cijena teškog zamaha.')],
  ];
  // svaki posao u svom koraku petlje, da stranica javlja napredak; igra je pauzirana između
  const next = () => {
    const job = jobs.shift();
    if (!job) { quiet(); setScene(new TitleScene()); Pause.on = false; send({ type: 'done' }); return; }
    send({ type: 'status', text: 'mjerim: ' + job[0] + '...' });
    setTimeout(() => { Pause.on = false; job[1](); Pause.on = true; next(); }, 30);
  };
  Pause.on = true;
  next();
});
