'use strict';
// Klase kao u Elden Ringu: teža oružja su sporija i troše više stamine, ali udaraju jače i imaju
// "oklop" (udarac ih ne prekida usred zamaha). Vremena u sekundama, domet u px do ruba mete,
// luk = pola širine zamaha u radijanima, korak = pomak naprijed tijekom udarca (px/s).
const WEAPON_DEF = {
  olovka: { ime: 'Crvena kemijska', klasa: 'laka', steta: 9, zamah: 0.06, aktivno: 0.08, oporavak: 0.14, stamina: 10, domet: 24, luk: 1.0, korak: 50, oklop: false, boja: '#d9382f', duljina: 10, debljina: 2 },
  skripta: { ime: 'Smotana skripta', klasa: 'srednja', steta: 13, zamah: 0.1, aktivno: 0.1, oporavak: 0.22, stamina: 16, domet: 28, luk: 1.25, korak: 45, oklop: false, boja: '#f2ecd9', duljina: 13, debljina: 3 },
  dsm5: { ime: 'DSM-5', klasa: 'teška', steta: 24, zamah: 0.34, aktivno: 0.12, oporavak: 0.4, stamina: 30, domet: 32, luk: 1.45, korak: 30, oklop: true, boja: '#6b4a8a', duljina: 15, debljina: 7 },
  kutija: { ime: 'Skinnerova kutija', klasa: 'ogromna', steta: 36, zamah: 0.55, aktivno: 0.14, oporavak: 0.55, stamina: 42, domet: 38, luk: 1.7, korak: 20, oklop: true, boja: '#a77b4f', duljina: 18, debljina: 11 },
};
// Jaki napad (desni klik / K / JAKI): dulji zamah i oporavak, više štete i stamine; držanjem se nabija.
// Zamah je dulji razmjerno oružju, pa jaki napad nije bolji od običnog po šteti u sekundi, nego po jednom pogotku.
const HEAVY = { steta: 1.4, zamah: 1.3, zamahPlus: 0.2, oporavak: 1.25, stamina: 1.5 };
const CHARGE_MAX = 0.7;    // s držanja tipke za puni nabijeni jaki udarac
const CHARGE_BONUS = 0.5;  // puni nabijeni jaki udarac: 1.4 + 0.5 = 1.9x štete

// "1 novčić, 2 novčića, 5 novčića, 21 novčić"
const novcici = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'novčić' : 'novčića'}`;
const COIN_COLOR = '#ffd76a';

// novčići, razine, oružja i krug New Game+; sprema se u Save.data.prog, "Nova igra" sve briše
const Progress = {
  // provjerava se svaki put kad se objekt promijeni (učitavanje, nova igra), inače samo vraća
  get d() {
    if (!Save.data.prog || Save.data.prog !== this.okRef) { Save.data.prog = sanitizeProg(Save.data.prog); this.okRef = Save.data.prog; }
    return Save.data.prog;
  },
  levels() { const d = this.d; return d.vit + d.end + d.str; },
  levelCost() { return TUNING.razinaCijena[0] + TUNING.razinaCijena[1] * this.levels(); },
  weaponLevel(k = this.d.weapon) { return this.d.wlvl[k] || 0; },
  weaponCost(k = this.d.weapon) { const c = TUNING.oruzjeCijena[this.weaponLevel(k)]; return c == null ? null : c; },
  maxHp() { return TUNING.igracHP + TUNING.hpPoRazini * this.d.vit; },
  maxSt() { return TUNING.igracStamina + TUNING.staminaPoRazini * this.d.end; },
  damage(k) { return WEAPON_DEF[k].steta * (1 + TUNING.snagaPoRazini * this.d.str) * (1 + TUNING.oruzjePoRazini * this.weaponLevel(k)); },
  add(n) { this.d.coins += n; Save.write(); },
  spend(n) { if (this.d.coins < n) return false; this.d.coins -= n; Save.write(); return true; },
  own(k) { if (!this.d.owned.includes(k)) { this.d.owned.push(k); Save.write(); } },
};

// Spremljeni napredak može biti star ili pokvaren (ručno diran localStorage): sve što ne valja
// vraća se na početnu vrijednost umjesto da sruši izbornik
function sanitizeProg(p) {
  const d = p && typeof p === 'object' ? p : {};
  const num = v => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const owned = Array.isArray(d.owned) ? d.owned.filter(k => WEAPON_DEF[k]) : [];
  if (!owned.includes('skripta')) owned.unshift('skripta');
  const wlvl = {};
  if (d.wlvl && typeof d.wlvl === 'object') for (const k of owned) wlvl[k] = Math.min(TUNING.oruzjeCijena.length, num(d.wlvl[k]));
  // stari save je valutu zvao "ects"
  const dr = d.drop, drCoins = dr && typeof dr === 'object' ? num(dr.coins ?? dr.ects) : 0;
  const drop = drCoins > 0 && Number.isFinite(dr.x) && Number.isFinite(dr.y) ? { scene: String(dr.scene), x: dr.x, y: dr.y, coins: drCoins } : null;
  return {
    coins: num(d.coins ?? d.ects), vit: num(d.vit), end: num(d.end), str: num(d.str), ng: num(d.ng),
    weapon: owned.includes(d.weapon) ? d.weapon : 'skripta', owned, wlvl, drop,
  };
}
// New Game+ množitelj: 1 u prvom prolazu, 1 + x u NG+1, 1 + 2x u NG+2 ...
const ngScale = per => 1 + per * Progress.d.ng;

// Smrt ostavlja novčiće na mjestu pogibije. Nepokupljena stara hrpa pridruži se novoj, pa se ništa ne gubi trajno.
// keep: novčići zarađeni u ovom pokušaju borbe s bossom ostaju igraču.
function dropCoins(sceneKey, x, y, keep = 0) {
  const d = Progress.d, kept = Math.min(keep, d.coins), coins = d.coins - kept + (d.drop ? d.drop.coins : 0);
  d.drop = coins > 0 ? { scene: sceneKey, x, y, coins } : null;
  d.coins = kept;
  Save.write();
}
function tryPickupDrop(sceneKey, hero) {
  const dr = Progress.d.drop;
  if (!dr || dr.scene !== sceneKey || Math.hypot(dr.x - hero.x, dr.y - hero.y) > 16) return false;
  Progress.d.drop = null;
  Progress.add(dr.coins);
  Toast.push(`Vraćeno: ${novcici(dr.coins)}`, COIN_COLOR);
  Sound.play('pickup');
  return true;
}
function drawDrop(c, sceneKey, time) {
  const dr = Progress.d.drop;
  if (!dr || dr.scene !== sceneKey) return;
  const pulse = 0.4 + Math.sin(time * 4) * 0.2;
  const g = c.createRadialGradient(dr.x, dr.y, 0, dr.x, dr.y, 14);
  g.addColorStop(0, `rgba(255,215,106,${pulse})`); g.addColorStop(1, 'rgba(255,215,106,0)');
  c.fillStyle = g; c.beginPath(); c.arc(dr.x, dr.y, 14, 0, TAU); c.fill();
  drawProp(c, 'COIN', Math.floor(time * 3) % 2 ? 'b' : 'a', dr.x, dr.y + 5);
  c.font = font(7, FONT_MONO, '700'); c.textAlign = 'center'; c.fillStyle = '#fff2c4';
  c.fillText(novcici(dr.coins), dr.x, dr.y - 12);
}

// Igračev lik u borbenim levelima. Scena mu daje: clampPos(e), lockTarget(), heroStrike(hero, dmg),
// interact() (true ako je scena obradila E, npr. aparat), parts i addFloat za efekte.
class Hero {
  constructor(scene, x, y) {
    this.scene = scene; this.x = x; this.y = y; this.r = 8; this.face = -Math.PI / 2;
    this.kvx = 0; this.kvy = 0; this.stDelay = 0; this.state = 'idle'; this.t = 0; this.invuln = 0;
    this.atkDir = 0; this.atkHit = false; this.phase = null; this.charge = 0; this.heavy = false; this.rollDir = 0; this.armorT = 0;
    this.buffer = null; this.bufferT = 0; this.healed = false; this.walking = false; this.walkT = 0;
    this.silenceT = 0;   // knjižničarka te ušutkala: dok traje, nema napada
    this.sleepT = 0;     // Peglin sedativ: dok traje, ne miče se ništa osim udarca koji ga probudi
    this.restore();
  }
  get weaponKey() { return WEAPON_DEF[Progress.d.weapon] ? Progress.d.weapon : 'skripta'; }
  get weapon() { return WEAPON_DEF[this.weaponKey]; }
  restore() {
    this.maxHp = Progress.maxHp(); this.maxSt = Progress.maxSt();
    this.hp = this.maxHp; this.st = this.maxSt; this.flasks = TUNING.kavaPunjenja;
  }
  isIframe() { return this.state === 'roll' && this.t > TUNING.rollIframe[0] && this.t < TUNING.rollIframe[1]; }
  hasArmor() { return this.state === 'attack' && this.weapon.oklop && this.phase !== 'recover'; }
  // vraća true ako je udarac sjeo; scena radi zvuk i efekte
  hurt(dmg, sx, sy) {
    if (this.state === 'dead' || this.invuln > 0 || this.isIframe()) return false;
    this.hp -= Math.round(dmg); this.invuln = 0.6; this.sleepT = 0;
    if (this.hp <= 0) { this.hp = 0; this.state = 'dead'; this.t = 0; return true; }
    if (this.hasArmor()) { this.armorT = 0.15; return true; }
    const a = Math.atan2(this.y - sy, this.x - sx);
    this.kvx = Math.cos(a) * 230; this.kvy = Math.sin(a) * 230;
    this.state = 'hurt'; this.t = 0; this.phase = null;
    return true;
  }
  heavyHeld() { return Input.keys.has('KeyK') || Input.held.has('heavy'); }
  get windupTime() { const w = this.weapon; return this.heavy ? w.zamah * HEAVY.zamah + HEAVY.zamahPlus : w.zamah; }
  get recoverTime() { return this.weapon.oporavak * (this.heavy ? HEAVY.oporavak : 1); }
  lockAngle() { const tg = this.scene.lockTarget(); return tg ? Math.atan2(tg.y - this.y, tg.x - this.x) : this.face; }
  inReach(tx, ty, tr) {
    const w = this.weapon, d = Math.hypot(tx - this.x, ty - this.y), a = Math.atan2(ty - this.y, tx - this.x);
    return d - tr < w.domet && Math.abs(angDiff(this.atkDir, a)) < w.luk;
  }
  strikeDamage() {
    const mul = this.heavy ? HEAVY.steta + CHARGE_BONUS * Math.min(1, this.charge / CHARGE_MAX) : 1;
    return Math.round(Progress.damage(this.weaponKey) * mul);
  }
  update(dt) {
    const S = this.scene, mv = moveVector();
    if (Input.pressed.has('attack')) { this.buffer = 'attack'; this.bufferT = 0.3; }
    else if (Input.pressed.has('heavy')) { this.buffer = 'heavy'; this.bufferT = 0.3; }
    else if (Input.pressed.has('roll')) { this.buffer = 'roll'; this.bufferT = 0.3; }
    else if (Input.pressed.has('act')) { this.buffer = 'act'; this.bufferT = 0.2; }
    // roll pritisnut za vrijeme udarca ili primanja udarca čeka da se smije izvesti, inače bi se izgubio
    const rollWaits = this.buffer === 'roll' && (this.state === 'attack' || this.state === 'hurt');
    if (!rollWaits) { this.bufferT -= dt; if (this.bufferT <= 0) this.buffer = null; }
    this.invuln = Math.max(0, this.invuln - dt);
    this.armorT = Math.max(0, this.armorT - dt);
    this.silenceT = Math.max(0, this.silenceT - dt);
    this.t += dt;
    this.walking = false;
    if (this.sleepT > 0) {
      this.sleepT = Math.max(0, this.sleepT - dt);
      this.buffer = null;
      this.x += this.kvx * dt; this.y += this.kvy * dt;
      const k = Math.exp(-9 * dt); this.kvx *= k; this.kvy *= k;
      S.clampPos(this);
      return;
    }
    if (this.state === 'idle' || this.state === 'drink') {
      if (this.stDelay > 0) this.stDelay -= dt;
      else this.st = Math.min(this.maxSt, this.st + TUNING.staminaRegen * dt * (this.state === 'drink' ? 0.5 : 1));
    }
    switch (this.state) {
      case 'idle': this.updateIdle(dt, mv); break;
      case 'attack': this.updateAttack(dt, mv); break;
      case 'roll': {
        const v = TUNING.rollBrzina, sp = this.t < 0.3 ? v : v * Math.max(0, 1 - (this.t - 0.3) / 0.12);
        this.x += Math.cos(this.rollDir) * sp * dt; this.y += Math.sin(this.rollDir) * sp * dt;
        if (Math.random() < 30 * dt) S.parts.add(this.x, this.y + 4, rand(-20, 20), rand(-20, 0), 0.4, 'rgba(180,170,160,0.6)', 3);
        if (this.t >= 0.42) { this.state = 'idle'; this.t = 0; }
        break;
      }
      case 'drink':
        this.x += mv.x * 28 * dt; this.y += mv.y * 28 * dt;
        if (this.t >= 0.55 && !this.healed) {
          this.healed = true; this.hp = Math.min(this.maxHp, this.hp + TUNING.kavaLijeci);
          S.parts.burst(this.x, this.y, 14, '#ffd9a0', 60, 0.6, 3);
          S.addFloat(this.x, this.y - 22, '+' + TUNING.kavaLijeci, '#9ff5c6');
        }
        if (this.t >= 1.0) { this.state = 'idle'; this.t = 0; }
        break;
      case 'hurt':
        if (this.t >= 0.32) { this.state = 'idle'; this.t = 0; }
        break;
    }
    this.x += this.kvx * dt; this.y += this.kvy * dt;
    const k = Math.exp(-9 * dt); this.kvx *= k; this.kvy *= k;
    S.clampPos(this);
  }
  updateIdle(dt, mv) {
    const w = this.weapon;
    const swing = this.buffer === 'attack' || this.buffer === 'heavy';
    if (swing && this.silenceT > 0) {
      this.buffer = null;
      this.scene.addFloat(this.x, this.y - 24, 'Pssst!', '#c9b8ff', 10);
      Sound.play('empty');
    }
    if (swing && this.buffer && this.st > 0) {
      this.heavy = this.buffer === 'heavy';
      this.buffer = null; this.state = 'attack'; this.phase = 'windup'; this.t = 0; this.atkHit = false; this.charge = 0;
      this.st = Math.max(0, this.st - w.stamina * (this.heavy ? HEAVY.stamina : 1)); this.stDelay = 0.6;
      this.atkDir = this.lockAngle(); this.face = this.atkDir;
      if (w.oklop || this.heavy) Sound.play('windup');
      return;
    }
    if (this.buffer === 'roll' && this.st > 0) { this.startRoll(mv); return; }
    if (this.buffer === 'act') {
      this.buffer = null;
      if (this.scene.interact()) return;
      if (this.flasks > 0) { this.flasks--; this.state = 'drink'; this.t = 0; this.healed = false; Sound.play('drink'); return; }
      Sound.play('empty'); this.scene.addFloat(this.x, this.y - 22, 'Nema kave!', '#ffb4ae', 10);
    }
    const sp = TUNING.igracBrzinaBorba * (this.scene.moveMul ? this.scene.moveMul(this) : 1);
    this.x += mv.x * sp * dt; this.y += mv.y * sp * dt;
    if (mv.m > 0.1) { this.face = Math.atan2(mv.y, mv.x); this.walking = true; this.walkT += dt; }
  }
  startRoll(mv) {
    this.buffer = null; this.state = 'roll'; this.t = 0; this.phase = null;
    this.st = Math.max(0, this.st - TUNING.rollStamina); this.stDelay = 0.6;
    const tg = this.scene.lockTarget();
    this.rollDir = mv.m > 0.2 ? Math.atan2(mv.y, mv.x) : tg ? Math.atan2(this.y - tg.y, this.x - tg.x) : this.face + Math.PI;
    this.face = this.rollDir;
    Sound.play('roll');
  }
  // zamah -> (nabijanje dok se drži JAKI) -> udarac -> oporavak
  updateAttack(dt, mv) {
    const w = this.weapon;
    // roll smije prekinuti oporavak: lako i srednje oružje skoro odmah, teško i jaki napad tek na pola (ostaje rizičnije)
    if (this.phase === 'recover' && this.buffer === 'roll' && this.st > 0 && this.t >= (w.oklop || this.heavy ? this.recoverTime * 0.5 : 0.1)) {
      this.startRoll(mv);
      return;
    }
    if (this.phase === 'windup' || this.phase === 'active') {
      this.x += Math.cos(this.atkDir) * w.korak * dt; this.y += Math.sin(this.atkDir) * w.korak * dt;
    }
    if (this.phase === 'windup') {
      if (this.t >= this.windupTime) {
        if (this.heavy && this.heavyHeld() && this.st > 0) { this.phase = 'charge'; this.t = 0; Sound.play('charge'); }
        else this.release();
      }
    } else if (this.phase === 'charge') {
      this.charge = this.t;
      // iskre se skupljaju prema igraču dok nabija
      if (Math.random() < 40 * dt) {
        const a = rand(0, TAU), r = 30;
        this.scene.parts.add(this.x + Math.cos(a) * r, this.y - 8 + Math.sin(a) * r, -Math.cos(a) * 80, -Math.sin(a) * 80, 0.3, '#ffb347', 2);
      }
      if (this.t >= CHARGE_MAX) Sound.play('chargeFull');
      if (!this.heavyHeld() || this.t >= CHARGE_MAX) this.release();
    } else if (this.phase === 'active') {
      if (!this.atkHit && this.scene.heroStrike(this, this.strikeDamage())) {
        this.atkHit = true;
        if (this.chargedF >= 0.4) this.chargedImpact();
      }
      if (this.t >= w.aktivno) { this.phase = 'recover'; this.t = 0; }
    } else if (this.t >= this.recoverTime) {
      this.state = 'idle'; this.t = 0; this.phase = null;
    }
  }
  // pogodak nabijenim udarcem mora se jasno razlikovati od običnog
  chargedImpact() {
    const L = this.scene, f = this.chargedF, x = this.x + Math.cos(this.atkDir) * this.weapon.domet, y = this.y - 6 + Math.sin(this.atkDir) * this.weapon.domet;
    L.shake = Math.max(L.shake, 6 + f * 6);
    L.hitStop = Math.max(L.hitStop, 0.08 + f * 0.07);
    L.parts.burst(x, y, 16 + Math.round(f * 14), '#ffb347', 180, 0.5, 3);
    L.addFloat(x, y - 34, 'NABIJENO!', '#ffb347', 12);
  }
  release() {
    const w = this.weapon;
    this.chargedF = Math.min(1, this.charge / CHARGE_MAX);
    if (this.charge > 0.05) { this.st = Math.max(0, this.st - w.stamina * 0.5); this.stDelay = 0.6; }
    this.atkDir = this.lockAngle(); this.face = this.atkDir;
    this.phase = 'active'; this.t = 0;
    Sound.play(this.heavy || w.oklop ? 'slam' : 'swing');
  }
  // kut oružja u odnosu na smjer napada; udarac završava dijagonalno naprijed, uz ispruženu ruku
  // jaki napad zamahuje dalje iza leđa, da se vidi razlika i prije udarca
  weaponAngle() {
    const w = this.weapon, back = this.heavy ? 1.7 : 1.3;
    if (this.phase === 'windup') return -back * Math.min(1, this.t / Math.max(this.windupTime, 0.01));
    if (this.phase === 'charge') return -1.7 + Math.sin(this.t * 40) * 0.05;
    if (this.phase === 'active') return lerp(-back, 0.9, Math.min(1, this.t / w.aktivno));
    return 0.9;
  }
  draw(c) {
    const w = this.weapon;
    const blink = this.invuln > 0 && this.state !== 'hurt' && Math.floor(this.invuln * 20) % 2 === 0;
    // poza napada: zamah dok se zamahuje ili nabija, udarac kroz udarac i cijeli oporavak (oružje je još u ruci)
    const pose = this.state !== 'attack' ? null : this.phase === 'windup' || this.phase === 'charge' ? 'windup' : 'strike';
    drawCharacter(c, pose ? SPR.marinAttack : SPR.marin, this.x, this.y, this.face, {
      frame: walkFrame(this.walkT, this.walking), roll: this.state === 'roll' ? this.t / 0.42 : null, name: pose,
      flash: (this.state === 'hurt' && this.t < 0.1) || this.armorT > 0, alpha: blink ? 0.4 : 1,
    });
    if (this.state === 'attack' && this.phase === 'charge') {
      // sjaj raste, a prsten se steže kako se nabija; pun = bijel
      const f = Math.min(1, this.charge / CHARGE_MAX);
      const g = c.createRadialGradient(this.x, this.y - 8, 2, this.x, this.y - 8, 14 + f * 16);
      g.addColorStop(0, `rgba(255,190,90,${0.25 + f * 0.4})`); g.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = g; c.beginPath(); c.arc(this.x, this.y - 8, 14 + f * 16, 0, TAU); c.fill();
      c.strokeStyle = f >= 1 ? '#ffffff' : `rgba(255,${Math.round(210 - f * 130)},70,${0.6 + f * 0.4})`;
      c.lineWidth = 2 + f * 3;
      c.beginPath(); c.arc(this.x, this.y - 8, 24 - f * 12, 0, TAU); c.stroke();
    }
    if (this.state === 'attack') {
      // drška kreće iz šake u trenutnoj pozi; okrenut ulijevo zamah je zrcalo desnog
      const dir = dirFromAngle(this.face);
      const a = this.atkDir + (dir === 'left' ? -1 : 1) * this.weaponAngle();
      const hand = dir === 'right' ? [16 - MARIN_HAND.left[pose][0], MARIN_HAND.left[pose][1]] : MARIN_HAND[dir][pose];
      const hx = Math.round(this.x - SPR_W / 2) + hand[0], hy = Math.round(this.y + 5 - SPR_H) + hand[1];
      c.save(); c.translate(hx, hy); c.rotate(a);
      const art = SPR.weapons[this.weaponKey];
      if (art) {
        c.imageSmoothingEnabled = false;
        c.drawImage(art.held, 0, -art.held.height / 2);
      } else {
        c.fillStyle = w.boja; c.fillRect(0, -w.debljina / 2, w.duljina, w.debljina);
        c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1; c.strokeRect(0, -w.debljina / 2, w.duljina, w.debljina);
      }
      c.restore();
      if (this.phase === 'active') {
        c.strokeStyle = `rgba(255,255,255,${0.8 - Math.min(1, this.t / w.aktivno) * 0.6})`; c.lineWidth = w.oklop || this.heavy ? 5 : 3;
        c.beginPath(); c.arc(this.x, this.y, w.domet, this.atkDir - w.luk * 0.9, this.atkDir + w.luk * 0.9); c.stroke();
      }
    }
    if (this.state === 'drink') {
      c.fillStyle = '#f4efe0'; c.fillRect(this.x + 3, this.y - 10, 5, 6);
      c.fillStyle = '#6b3e1f'; c.fillRect(this.x + 3, this.y - 10, 5, 2);
    }
    if (this.silenceT > 0) {
      c.font = font(7, FONT_UI, '900'); c.textAlign = 'center';
      c.fillStyle = `rgba(201,184,255,${0.6 + Math.sin(this.silenceT * 10) * 0.3})`;
      c.fillText('ššš', this.x, this.y - 26);
    }
    if (this.sleepT > 0) {
      c.font = font(8, FONT_UI, '900'); c.textAlign = 'center';
      const k = (this.sleepT * 1.5) % 1;
      c.fillStyle = `rgba(190,230,255,${0.9 - k * 0.6})`;
      c.fillText('z', this.x + 6 + k * 6, this.y - 24 - k * 10);
      c.fillText('Z', this.x + 2 + k * 4, this.y - 30 - k * 8);
    }
  }
}

// Izbornik kod aparata za kavu: razine (HP, stamina, snaga), izbor i nadogradnja oružja.
class RestMenu {
  constructor(hero) { this.hero = hero; this.sel = 0; this.t = 0; this.closed = false; this.layoutRows = []; }
  rows() {
    const d = Progress.d, wk = this.hero.weaponKey, w = WEAPON_DEF[wk], wl = Progress.weaponLevel(wk), lc = Progress.levelCost();
    const wc = Progress.weaponCost(wk);
    return [
      { key: 'vit', label: `Kondicija  ${d.vit}`, info: `HP ${Progress.maxHp()}`, cost: lc },
      { key: 'end', label: `Izdržljivost  ${d.end}`, info: `stamina ${Progress.maxSt()}`, cost: lc },
      { key: 'str', label: `Snaga  ${d.str}`, info: `šteta +${Math.round(d.str * TUNING.snagaPoRazini * 100)} %`, cost: lc },
      { key: 'weapon', label: `${w.ime} +${wl}`, info: d.owned.length > 1 ? `${w.klasa} · promijeni` : w.klasa },
      { key: 'wup', label: wc == null ? 'Oružje je na maksimumu' : `Nadogradi na +${wl + 1}`, info: '', cost: wc },
      { key: 'close', label: 'Nastavi', info: '' },
    ];
  }
  act(row) {
    const d = Progress.d, h = this.hero;
    if (row.key === 'close') { this.closed = true; Sound.play('select'); return; }
    if (row.key === 'weapon') {
      if (d.owned.length < 2) return;
      d.weapon = d.owned[(d.owned.indexOf(h.weaponKey) + 1) % d.owned.length];
      Save.write(); Sound.play('select');
      return;
    }
    if (row.cost == null || !Progress.spend(row.cost)) { Sound.play('empty'); return; }
    if (row.key === 'wup') d.wlvl[h.weaponKey] = Progress.weaponLevel(h.weaponKey) + 1;
    else d[row.key]++;
    Save.write();
    h.restore();
    Sound.play('checkpoint');
  }
  update(dt) {
    this.t += dt;
    const rows = this.rows();
    if (Input.pressed.has('up')) { this.sel = (this.sel + rows.length - 1) % rows.length; Sound.play('select'); }
    if (Input.pressed.has('down')) { this.sel = (this.sel + 1) % rows.length; Sound.play('select'); }
    if (Input.pressed.has('roll')) { this.closed = true; return; }
    for (const tp of Input.taps) {
      const i = this.layoutRows.findIndex(r => hit(r, tp));
      if (i >= 0) { this.sel = i; this.act(rows[i]); return; }
    }
    if (this.t > 0.2 && ['confirm', 'attack', 'act'].some(a => Input.pressed.has(a))) this.act(rows[this.sel]);
  }
  draw(c) {
    const rows = this.rows(), availH = view.h - controlsInset();
    const W = Math.min(view.w - 24, 380), rh = 34, H = 70 + rows.length * (rh + 6);
    const x = (view.w - W) / 2, y = Math.max(view.safeTop + 50 / view.scale, (availH - H) / 2);
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, 0, view.w, view.h);
    c.fillStyle = 'rgba(18,12,8,0.95)'; rrect(c, x, y, W, H, 10); c.fill();
    c.strokeStyle = 'rgba(255,200,120,0.6)'; c.lineWidth = 1.5; c.stroke();
    c.textAlign = 'center'; c.font = font(15, FONT_SERIF, '700'); c.fillStyle = '#ffd9a0';
    c.fillText('Aparat za kavu', view.w / 2, y + 24);
    c.font = font(12, FONT_MONO, '700'); c.fillStyle = '#9ff5c6';
    c.fillStyle = COIN_COLOR;
    c.fillText(`Novčići: ${Progress.d.coins}`, view.w / 2, y + 44);
    this.layoutRows = [];
    rows.forEach((r, i) => {
      const ry = y + 58 + i * (rh + 6), rx = x + 10, rw = W - 20;
      this.layoutRows.push({ x: rx, y: ry, w: rw, h: rh });
      const afford = r.cost == null || Progress.d.coins >= r.cost;
      const sel = i === this.sel;
      c.fillStyle = sel ? 'rgba(255,200,120,0.18)' : 'rgba(255,255,255,0.05)'; rrect(c, rx, ry, rw, rh, 6); c.fill();
      if (sel) { c.strokeStyle = '#ffd9a0'; c.lineWidth = 1; c.stroke(); }
      let tx = rx + 10;
      const icon = r.key === 'weapon' && SPR.weapons[this.hero.weaponKey];
      if (icon) {
        // cijeli broj skale: ikona 16 px ide 2x, kutija od 20 px ostaje 1x
        const s = Math.max(1, Math.floor(32 / icon.icon.width)), iw = icon.icon.width * s, ih = icon.icon.height * s;
        c.imageSmoothingEnabled = false;
        c.drawImage(icon.icon, rx + 8 + (32 - iw) / 2, ry + 1 + (32 - ih) / 2, iw, ih);
        tx = rx + 46;
      }
      c.textAlign = 'left'; c.font = font(12.5, FONT_UI, '700');
      c.fillStyle = afford || r.key === 'wup' && r.cost == null ? '#f3e6d0' : 'rgba(243,230,208,0.4)';
      c.fillText(r.label, tx, ry + 15);
      c.font = font(10, FONT_UI, '600'); c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fillText(r.info, tx, ry + 28);
      if (r.cost != null) {
        c.textAlign = 'right'; c.font = font(11, FONT_MONO, '700');
        c.fillStyle = afford ? COIN_COLOR : '#ff8a80';
        c.fillText(novcici(r.cost), rx + rw - 10, ry + 21);
      }
    });
  }
}
