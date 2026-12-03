'use strict';
// Zadržani zamah, nizovi udaraca i ravnoteža, zajednički svim bossovima. Boss je objekt s x, y, face,
// state, atk, hp i maxHp; level ima hazards, addFloat, shake, slowT, hitStop i parts.
// bossov grid s dodanom pozom na koljenima (js/art/koljena.js)
const withKneel = (grid, kneel) => Object.fromEntries(['down', 'up', 'left'].map(d => [d, { ...grid[d], kneel: kneel[d] }]));
const HOLDABLE = new Set(['swipe', 'dash', 'cane', 'lunge', 'jabs', 'sweep', 'tantrum', 'slam', 'bite', 'spit', 'stab']);
const GAP_CLOSERS = new Set(['dash', 'lunge', 'stab']);

// Pozvati nakon što napad postavi A.w i svoje opasnosti (from = broj opasnosti prije toga).
// Zadržani zamah: crvena zona pokazuje gdje, a punjenje koje otkriva kad krene tek kad zadrška istekne.
// Napad u nizu dolazi bez zadrške i s kraćom najavom, ali nikad kraćom od ljudske reakcije.
function applyAttackTiming(L, b, A, from, chained) {
  const mine = L.hazards.slice(from);
  if (A.w <= 0) return;
  if (chained) {
    const w = Math.max(TUNING.nizNajavaMin, A.w * TUNING.nizNajava), k = w / A.w;
    A.w = w;
    for (const h of mine) h.warn *= k;
    return;
  }
  if (!HOLDABLE.has(A.name)) return;
  const hold = pick(TUNING.zadrska[b.phase]);
  if (!hold) return;
  A.hold = hold; A.w += hold;
  for (const h of mine) { h.warn += hold; h.hold = hold; }
  savjet('zadrska');
}

// Udarac u bossa dok drži zamah ne donosi besplatne udarce: zamah se odmah pusti.
function punishHold(L, b) {
  const A = b.atk;
  if (!A || !A.hold || A.stage !== 'wind') return;
  const cut = A.w - A.t - TUNING.zadrskaKazna;
  A.hold = 0;
  if (cut <= 0) return;
  A.w -= cut;
  for (const h of L.hazards) if (h.hold) { h.warn -= cut; h.hold = 0; }
  L.addFloat(b.x, b.y - 44, '!', '#ff6a50', 16);
}

// Broj napada koji slijede odmah nakon prvoga; bira se kad boss odluči napasti.
function rollChain(b) { b.chain = +weightedPick((b.nizovi || TUNING.nizovi)[b.phase]); }
// Sljedeći napad u nizu ili null; daleko od igrača bira napad koji zatvara razmak.
function nextInChain(b, table, d, closer) {
  const opts = b.atk && table[b.phase] && table[b.phase][b.atk.name];
  if (!opts || !(b.chain > 0)) { b.chain = 0; return null; }
  b.chain--;
  const name = pick(opts);
  const melee = HOLDABLE.has(name) && !GAP_CLOSERS.has(name);
  return d > 110 && closer && melee ? closer : name;
}

// Ravnoteža: svaki pogodak je puni (s leđa više); kad se napuni, boss padne na koljena
// i prvi sljedeći udarac je kritičan. Prazni se sama ako ga se neko vrijeme ne udara.
const postureMax = b => b.maxHp * (b.ravnoteza || TUNING.ravnoteza);
// klasa oružja koje igrač drži: laka i srednja jače kritično i s leđa, teška i ogromna brže lome ravnotežu
const weaponClass = L => TUNING.klaseOruzja[WEAPON_DEF[L.player.weaponKey].klasa];
function addPosture(L, b, dmg, behind) {
  b.posture = (b.posture || 0) + dmg * weaponClass(L).ravnoteza * (behind ? 1.4 : 1);
  b.postureT = 0;
  if (b.posture < postureMax(b)) return false;
  b.posture = 0; b.state = 'broken'; b.t = 0; b.atk = null; b.chain = 0;
  // opasnosti neprijatelja (psi, knjige) ostaju, bossove nestaju
  L.hazards = L.hazards.filter(h => h.owner && h.owner !== b);
  L.shake = Math.max(L.shake, 8);
  L.parts.burst(b.x, b.y - 10, 24, '#ffe9a8', 160, 0.6, 3);
  L.addFloat(b.x, b.y - 50, 'SLOMLJEN!', '#ffe9a8', 13);
  Sound.play('block'); Sound.play('slam');
  savjet('slom');
  return true;
}
function updatePosture(b, dt) {
  b.postureT = (b.postureT || 0) + dt;
  if (b.postureT > 2.5 && b.posture > 0) b.posture = Math.max(0, b.posture - postureMax(b) * 0.12 * dt);
}
function critDamage(L, b, dmg) {
  L.slowT = Math.max(L.slowT, 0.5); L.shake = 16; L.hitStop = 0.16;
  L.parts.burst(b.x, b.y - 10, 40, '#fff3c0', 240, 0.7, 4);
  L.addFloat(b.x, b.y - 56, 'KRITIČNO!', '#fff3c0', 16);
  Sound.play('slam');
  return Math.round(dmg * weaponClass(L).kriticni);
}
// Izgubljena borba plaća započetu fazu razmjerno šteti, po cijeni srušene faze; srušene su već plaćene.
function payAttempt(L, phases, phaseCoins) {
  const b = L.boss, size = b.maxHp / phases, n = Math.round(phaseCoins * ((b.maxHp - Math.max(0, b.hp)) % size) / size);
  if (n <= 0) return;
  Progress.add(n); L.fightCoins += n;
  Toast.push(`+${novcici(n)} za pokušaj`, COIN_COLOR);
}
// Koliko se kamera nagne od igrača prema bossu: što je boss dalje, to više (do pola puta),
// a dok se boss predstavlja, kamera klizne skoro do njega i glatko se vrati.
function bossCamK(prev, b, p) {
  const want = b.state === 'intro' ? 0.85 : clamp(0.25 + (Math.hypot(b.x - p.x, b.y - p.y) - 120) / 400, 0.25, 0.5);
  return prev == null ? want : lerp(prev, want, 0.08);
}
// traka ravnoteže ispod trake HP-a, raste od sredine kao u Sekiru
function drawPosture(c, b, bx, by, w) {
  const k = b.state === 'broken' ? 1 : clamp((b.posture || 0) / postureMax(b), 0, 1);
  if (k <= 0.01) return;
  const pw = w * 0.5 * k, flash = b.state === 'broken' && Math.floor(b.t * 8) % 2;
  c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(bx + w / 2 - pw / 2 - 1, by + 8, pw + 2, 5);
  c.fillStyle = flash ? '#fff7d6' : k > 0.75 ? '#ff9a3c' : '#e8c35a';
  c.fillRect(bx + w / 2 - pw / 2, by + 9, pw, 3);
}
