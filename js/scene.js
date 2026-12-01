'use strict';
/* =====================================================================
   10) SCENE: naslov, međuekrani, završetak
   ===================================================================== */
let scene = null;
// Save.data.level: 1 faks, 2 Štenara, 3 knjižnica, 4 laboratorij, 5 Freud, 6 čestitka
const isLevel = s => s instanceof Level1 || s instanceof CombatLevel || s instanceof FreudLevel;
function setScene(s) {
  scene = s;
  // glazba izbornika; borbe s bossom same pale svoju, ostalo je tišina
  Music.set(s instanceof TitleScene ? 'menu' : null);
  document.body.classList.toggle('playing', isLevel(s));
  document.body.classList.remove('menu');
  document.getElementById('btnAtk').textContent = s instanceof Level1 ? 'KUCNI' : 'NAPAD';
  document.getElementById('btnAct').textContent = s instanceof Level1 ? 'KUTIJA' : 'KAVA';
  document.getElementById('btnHeavy').style.display = s instanceof Level1 ? 'none' : '';
  Pause.on = false;
  Input.pressed.clear();
  resetStick();
}
const level1Card = resume => new CardScene(Progress.d.ng ? `MISIJA 1 · NG+${Progress.d.ng}` : 'MISIJA 1', 'FAKULTET, 7:50', 'Pronađi 6 izgubljenih skripti prije ispita. Ne daj se uočiti.', () => setScene(new Level1(resume)));
const stenaraCard = () => new CardScene('MISIJA 2', 'ŠTENARA', 'Najbliža kava do knjižnice. Čukovi su već za svojim stolom.', () => setScene(new StenaraLevel()));
const libraryCard = () => new CardScene('MISIJA 3', 'KNJIŽNICA', 'Tišina, molim. Iza polica čeka Skinner sa svojom kutijom.', () => setScene(new LibraryLevel()));
const labCard = () => new CardScene('MISIJA 4', 'LABORATORIJ', 'Negdje iza kaveza zvoni zvonce. Psi već znaju što to znači.', () => setScene(new LabLevel()));
const freudCard = () => new CardScene('MISIJA 5', 'DVORANA ZA ISPIT', 'Usmeni iz psihoanalize. Ispituje: Freud osobno.', () => setScene(new FreudLevel()));

function drawMenuButton(c, b, selected) {
  const accent = b.danger ? '255,90,80' : '61,220,132';
  c.fillStyle = selected ? `rgba(${accent},0.22)` : 'rgba(255,255,255,0.06)';
  rrect(c, b.x, b.y, b.w, b.h, 6); c.fill();
  c.strokeStyle = selected ? `rgb(${accent})` : 'rgba(255,255,255,0.3)'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = selected ? (b.danger ? '#ffd9d6' : '#d9ffe9') : '#cfd6d2';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  fitFont(c, b.label, b.w - 16, 14, FONT_UI, '800', 2);
  c.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1); spaced(c, 0);
  c.textBaseline = 'alphabetic';
}
const hit = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

function hasLevel1Progress() {
  const l1 = Save.data.l1;
  return Save.data.level === 1 && !!l1 && Array.isArray(l1.got) && (l1.got.some(Boolean) || l1.cp >= 0);
}

class TitleScene {
  // Preglednik pušta zvuk tek nakon prvog dodira, pa prvi dodir samo "uključi" igru i glazbu, kao PRESS START.
  // Otključava ga sam dodir, ne uspjeh zvuka, da igra ne zapne u pregledniku bez Web Audija.
  constructor() { this.t = 0; this.sel = 0; this.confirmNew = false; this.started = !!(Sound.ctx && Sound.ctx.state === 'running'); }
  hasProgress() { return Save.data.level >= 2 || hasLevel1Progress(); }
  layout() {
    const bw = Math.min(250, view.w - 60), bh = 42, gap = 12;
    const list = [];
    if (hasLevel1Progress()) list.push({ label: 'NASTAVI: FAKS', act: 'continue1' });
    if (Save.data.level === 2) list.push({ label: 'NASTAVI: ŠTENARA', act: 'continueSten' });
    if (Save.data.level === 3) list.push({ label: 'NASTAVI: KNJIŽNICA', act: 'continueLib' });
    if (Save.data.level === 4) list.push({ label: 'NASTAVI: LABORATORIJ', act: 'continueLab' });
    if (Save.data.level === 5) list.push({ label: 'NASTAVI: ISPIT', act: 'continueFreud' });
    if (Save.data.level >= 6) list.push({ label: 'ČESTITKA', act: 'ending' });
    const label = !this.hasProgress() ? 'START' : this.confirmNew ? 'SIGURNO? BRIŠE NAPREDAK' : 'NOVA IGRA';
    list.push({ label, act: 'new', danger: this.confirmNew });
    // slaže se odozdo prema gore: podnožje, uputa, gumbi
    // iznad trake za geste (Android crta stranicu i ispod nje)
    const footerY = view.h - 16 - view.safeBottomCss / view.scale;
    const hintY = footerY - 22;
    const y0 = hintY - 22 - list.length * (bh + gap) + gap;
    list.forEach((b, i) => { b.x = view.w / 2 - bw / 2; b.y = y0 + i * (bh + gap); b.w = bw; b.h = bh; });
    return { list, footerY, hintY, top: y0 };
  }
  update(dt) {
    this.t += dt;
    if (!this.started) {
      if (Input.taps.length || Input.pressed.size) { this.started = true; Sound.play('select'); }
      return;
    }
    const btns = this.layout().list;
    this.sel = clamp(this.sel, 0, btns.length - 1);
    if (Input.pressed.has('up')) { this.sel = (this.sel + btns.length - 1) % btns.length; this.confirmNew = false; Sound.play('select'); }
    if (Input.pressed.has('down')) { this.sel = (this.sel + 1) % btns.length; this.confirmNew = false; Sound.play('select'); }
    let chosen = null;
    for (const tp of Input.taps) for (const b of btns) if (hit(b, tp)) chosen = b;
    if (!chosen && ['confirm', 'attack', 'roll', 'act'].some(a => Input.pressed.has(a))) chosen = btns[this.sel];
    if (!chosen && Input.taps.length) this.confirmNew = false;
    if (chosen && !Fade.dir) this.choose(chosen.act);
  }
  choose(act) {
    if (act === 'new' && this.hasProgress() && !this.confirmNew) {
      this.confirmNew = true; this.sel = this.layout().list.length - 1;
      Sound.play('select');
      return;
    }
    Sound.play('checkpoint');
    enterFullscreen();
    if (act === 'new') {
      Save.reset();
      shownRadio.clear();
      Fade.start(() => setScene(level1Card(false)));
    } else if (act === 'continue1') {
      Fade.start(() => setScene(level1Card(true)));
    } else if (act === 'continueSten') {
      Fade.start(() => setScene(stenaraCard()));
    } else if (act === 'continueLib') {
      Fade.start(() => setScene(libraryCard()));
    } else if (act === 'continueLab') {
      Fade.start(() => setScene(labCard()));
    } else if (act === 'continueFreud') {
      Fade.start(() => setScene(freudCard()));
    } else {
      Fade.start(() => setScene(new EndingScene()));
    }
  }
  draw(c) {
    const g = c.createRadialGradient(view.w / 2, view.h * 0.35, 10, view.w / 2, view.h * 0.35, Math.max(view.w, view.h) * 0.8);
    g.addColorStop(0, '#0f2a22'); g.addColorStop(1, '#020504');
    c.fillStyle = g; c.fillRect(0, 0, view.w, view.h);
    // radarska mreža
    c.strokeStyle = 'rgba(61,220,132,0.07)'; c.lineWidth = 1;
    for (let x = (this.t * 8) % 24; x < view.w; x += 24) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, view.h); c.stroke(); }
    for (let y = 0; y < view.h; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(view.w, y); c.stroke(); }
    const sy = (this.t * 60) % view.h;
    c.fillStyle = 'rgba(61,220,132,0.06)'; c.fillRect(0, sy, view.w, 30);

    const L = this.layout();
    // naslov: najviše dva retka, smanjuje se dok ne stane
    c.textAlign = 'center';
    let size = Math.min(48, view.w * 0.115, (L.top - view.safeTop) * 0.22);
    c.font = font(size, FONT_UI, '900');
    let lines = wrapText(c, CONFIG.nazivIgre, view.w - 30);
    while (size > 14 && (lines.length > 2 || lines.some(ln => c.measureText(ln).width > view.w - 30))) {
      size -= 2; c.font = font(size, FONT_UI, '900'); lines = wrapText(c, CONFIG.nazivIgre, view.w - 30);
    }
    const ty = view.safeTop + Math.max(size + 14, (L.top - view.safeTop) * 0.24);
    lines.forEach((ln, i) => {
      const y = ty + i * size * 1.05;
      const tg = c.createLinearGradient(0, y - size, 0, y);
      tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.55, '#b9c7c0'); tg.addColorStop(1, '#5f7068');
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(ln, view.w / 2 + 2, y + 3);
      c.fillStyle = tg; c.fillText(ln, view.w / 2, y);
    });
    // podnaslov u crvenom kao kod MGS-a, slogan ispod njega
    const kickY = ty + (lines.length - 1) * size * 1.05 + Math.max(22, size * 0.62);
    fitFont(c, CONFIG.podnaslovIgre, view.w - 30, Math.max(13, size * 0.4), FONT_UI, '900', 4);
    c.fillStyle = '#e8453c';
    c.fillText(CONFIG.podnaslovIgre, view.w / 2, kickY);
    spaced(c, 0);
    const subY = kickY + 22;
    fitFont(c, CONFIG.podnaslov, view.w - 30, 13, FONT_SERIF, 'italic'); spaced(c, 0);
    c.fillStyle = '#9fd8b8';
    c.fillText(CONFIG.podnaslov, view.w / 2, subY);

    // kartonska kutija s uskličnikom, ako ima mjesta između podnaslova i gumba
    const room = L.top - subY;
    if (room > 50) {
      const sc = Math.min(2.2, (room - 20) / 22);
      const bx = view.w / 2, by = subY + room / 2;
      // cijeli broj skale da pikseli ostanu oštri; kad iskoči "!", kutija pogleda kroz prorez
      const s = Math.max(1, Math.floor(sc));
      c.save(); c.translate(Math.round(bx), Math.round(by)); c.scale(s, s);
      drawBox(c, 0, 0, this.t, this.t % 4 > 3);
      c.restore();
      if (this.t % 4 > 3 && room > 90) {
        c.font = font(30, FONT_UI, '900'); c.fillStyle = '#ff3b30';
        c.fillText('!', bx, by - 14 * sc - Math.abs(Math.sin(this.t * 10)) * 4);
      }
    }

    if (this.started) L.list.forEach((b, i) => drawMenuButton(c, b, i === this.sel));
    else {
      const last = L.list[L.list.length - 1], cy = (L.top + last.y + last.h) / 2;
      c.globalAlpha = 0.55 + Math.sin(this.t * 4) * 0.35;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const msg = isTouch() ? 'DODIRNI EKRAN' : 'PRITISNI BILO ŠTO';
      fitFont(c, msg, view.w - 40, 16, FONT_UI, '900', 4);
      c.fillStyle = '#d9ffe9'; c.fillText(msg, view.w / 2, cy);
      spaced(c, 0); c.textBaseline = 'alphabetic'; c.globalAlpha = 1;
    }

    c.textAlign = 'center';
    const hint = isTouch()
      ? 'Joystick lijevo · Napad / Roll / Kutija desno'
      : 'WASD/strelice · J napad · Space roll · E kutija/kava · P pauza · M zvuk';
    fitFont(c, hint, view.w - 20, 11, FONT_UI, '600'); spaced(c, 0);
    c.fillStyle = 'rgba(220,240,230,0.55)';
    c.fillText(hint, view.w / 2, L.hintY);
    c.font = font(12, FONT_SERIF, 'italic'); c.fillStyle = '#e6c768';
    c.fillText(`Sretan ${CONFIG.godine}. rođendan, ${CONFIG.imeVokativ}!`, view.w / 2, L.footerY);
  }
}

class CardScene {
  constructor(kicker, title, sub, next) { this.kicker = kicker; this.title = title; this.sub = sub; this.next = next; this.t = 0; this.done = false; }
  update(dt) {
    this.t += dt;
    if (!this.done && (this.t > 3.6 || (this.t > 0.7 && Input.pressed.has('any')))) {
      this.done = true; Fade.start(this.next);
    }
  }
  draw(c) {
    c.fillStyle = '#000'; c.fillRect(0, 0, view.w, view.h);
    const cy = view.h * 0.45;
    c.textAlign = 'center';
    c.font = font(11, FONT_MONO, '700'); c.fillStyle = '#3ddc84'; spaced(c, 4);
    c.fillText(this.kicker, view.w / 2, cy - 34);
    fitFont(c, this.title, view.w - 24, Math.min(30, view.w * 0.08), FONT_UI, '900', 2);
    c.fillStyle = '#fff';
    const shown = this.title.slice(0, Math.floor(this.t * 22));
    c.fillText(shown, view.w / 2, cy);
    spaced(c, 0);
    c.font = font(13, FONT_SERIF, 'italic'); c.fillStyle = 'rgba(220,230,225,' + clamp(this.t - 0.8, 0, 1) + ')';
    wrapText(c, this.sub, Math.min(view.w - 40, 420)).forEach((ln, i) => c.fillText(ln, view.w / 2, cy + 30 + i * 18));
  }
}

class EndingScene {
  constructor() {
    this.t = 0; this.conf = [];
    for (let i = 0; i < 120; i++) this.spawn(true);
    Sound.play('fanfare');
  }
  // NEW GAME+ je ispod palca s joystickom: zalutali dodir ne smije preskočiti čestitku prije čitanja
  get buttonsReady() { return this.t > 5; }
  spawn(initial) {
    const cols = ['#ff4d6d', '#ffd23f', '#3ddc84', '#4aa3ff', '#c77dff', '#ff8c42', '#ffffff'];
    this.conf.push({
      x: rand(0, view.w), y: initial ? rand(-view.h, view.h) : rand(-30, -10),
      vx: rand(-20, 20), vy: rand(40, 110), rot: rand(0, TAU), vr: rand(-6, 6),
      w: rand(4, 8), h: rand(6, 12), c: pick(cols), sway: rand(0, TAU),
    });
  }
  // NEW GAME+ zadržava razine, oružja i novčiće; ISPOČETKA briše sve (uz potvrdu)
  buttons() {
    const gap = 10, w = Math.min(190, (view.w - 40 - gap) / 2), y = view.h - 64 - controlsInset();
    const x0 = view.w / 2 - w - gap / 2;
    return [
      { x: x0, y, w, h: 40, label: `NEW GAME+${Progress.d.ng + 1}`, act: 'ng' },
      { x: x0 + w + gap, y, w, h: 40, label: this.confirmReset ? 'SIGURNO? BRIŠE SVE' : 'ISPOČETKA', act: 'reset', danger: this.confirmReset },
    ];
  }
  choose(act) {
    if (act === 'reset' && !this.confirmReset) { this.confirmReset = true; this.sel = 1; Sound.play('select'); return; }
    Sound.play('checkpoint');
    shownRadio.clear();
    if (act === 'ng') {
      const prog = Progress.d;
      prog.ng += 1; prog.drop = null;
      Save.data = { v: 3, level: 1, caught: 0, deaths: 0, time: 0, muted: Save.data.muted, prog, savjeti: Save.data.savjeti };
      Save.write();
      Fade.start(() => setScene(level1Card(false)));
    } else {
      Save.reset();
      Fade.start(() => setScene(new TitleScene()));
    }
  }
  update(dt) {
    this.t += dt;
    while (this.conf.length < 150) this.spawn(false);
    for (const p of this.conf) {
      p.x += (p.vx + Math.sin(this.t * 2 + p.sway) * 25) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    this.conf = this.conf.filter(p => p.y < view.h + 20);
    if (this.buttonsReady && !Fade.dir) {
      const btns = this.buttons();
      if (Input.pressed.has('up') || Input.pressed.has('down')) { this.sel = this.sel ? 0 : 1; this.confirmReset = false; Sound.play('select'); }
      let chosen = null;
      for (const tp of Input.taps) for (const b of btns) if (hit(b, tp)) chosen = b;
      if (!chosen && Input.pressed.has('confirm')) chosen = btns[this.sel || 0];
      if (chosen) this.choose(chosen.act);
    }
  }
  draw(c) {
    const g = c.createLinearGradient(0, 0, 0, view.h);
    g.addColorStop(0, '#1d1036'); g.addColorStop(1, '#07040f');
    c.fillStyle = g; c.fillRect(0, 0, view.w, view.h);
    for (const p of this.conf) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
      c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, Math.abs(Math.cos(p.rot * 1.3)) * p.h + 1);
      c.restore();
    }
    const W = Math.min(view.w - 24, 520), x = (view.w - W) / 2;
    const top = view.safeTop + 30;
    const bottom = this.buttons()[0].y - 14;
    c.fillStyle = 'rgba(10,6,20,0.78)'; rrect(c, x, top, W, bottom - top, 12); c.fill();
    c.strokeStyle = 'rgba(230,199,104,0.6)'; c.lineWidth = 1.5; c.stroke();

    // Sve se mjeri pa se blok centrira; font teksta se smanjuje dok sve ne stane u karticu
    c.textAlign = 'center';
    const cardH = bottom - top, pad = 16;
    const s = Save.data;
    const rank = s.deaths === 0 && s.caught === 0 ? 'RANG: LEGENDARNI KARTON' : s.deaths <= 3 ? 'RANG: IZVRSTAN (5)' : 'RANG: PROLAZ, NAJVAŽNIJE';
    const wide = W > 420;
    const stats = wide
      ? [`PAO SI ROK: ${s.deaths}×  ·  UHVAĆEN: ${s.caught}×  ·  VRIJEME: ${fmtTime(s.time)}`, rank]
      : [`PAO SI ROK: ${s.deaths}×  ·  UHVAĆEN: ${s.caught}×`, `VRIJEME: ${fmtTime(s.time)}`, rank];
    const statLH = 16, statsH = 22 + stats.length * statLH;

    const one = `Sretan ${CONFIG.godine}. rođendan, ${CONFIG.imeVokativ}!`;
    let tSize = Math.min(28, cardH * 0.1);
    c.font = font(tSize, FONT_SERIF, '700');
    const titleLines = c.measureText(one).width <= W - 30 ? [one] : [`Sretan ${CONFIG.godine}. rođendan,`, `${CONFIG.imeVokativ}!`];
    for (const ln of titleLines) tSize = Math.min(tSize, fitFont(c, ln, W - 30, tSize, FONT_SERIF, '700'));
    spaced(c, 0);
    const titleH = titleLines.length * tSize * 1.15;

    const coupleH = 64;
    let bodySize = 13, lines, lh;
    for (; ; bodySize -= 0.5) {
      c.font = font(bodySize, FONT_UI, '500');
      lines = wrapText(c, CONFIG.zavrsnaCestitka, W - 36);
      lh = bodySize * 1.4;
      if (bodySize <= 9 || titleH + coupleH + 12 + lines.length * lh + statsH + pad * 2 <= cardH) break;
    }
    const contentH = titleH + coupleH + 12 + lines.length * lh + statsH;
    const y0 = top + Math.max(pad, (cardH - contentH) / 2);

    c.font = font(tSize, FONT_SERIF, '700');
    c.fillStyle = '#e6c768';
    const pulse = 1 + Math.sin(this.t * 3) * 0.015;
    titleLines.forEach((ln, i) => {
      c.save(); c.translate(view.w / 2, y0 + tSize * (0.85 + i * 1.15)); c.scale(pulse, pulse);
      c.fillText(ln, 0, 0); c.restore();
    });

    // Marin i Klara, jedno do drugoga, srce između
    // sprite seže 19 px iznad i 4 px ispod točke (x, y); cijeli broj skale drži piksele oštrima
    c.save(); c.translate(Math.round(view.w / 2), Math.round(y0 + titleH + 52)); c.scale(2, 2);
    drawCharacter(c, SPR.marin, -9, 0, 0);
    drawCharacter(c, SPR.klara, 9, 0, Math.PI);
    drawHeart(c, 0, -22 - Math.abs(Math.sin(this.t * 3)) * 2, 2.6, '#ff5c8a');
    c.restore();

    let y = y0 + titleH + coupleH + 12 + bodySize;
    c.font = font(bodySize, FONT_UI, '500'); c.fillStyle = '#efe9ff';
    lines.forEach((ln, i) => c.fillText(ln, view.w / 2, y + i * lh));

    y += (lines.length - 1) * lh + 14;
    c.strokeStyle = 'rgba(255,255,255,0.15)'; c.beginPath(); c.moveTo(x + 20, y); c.lineTo(x + W - 20, y); c.stroke();
    stats.forEach((ln, i) => {
      fitFont(c, ln, W - 30, 11, FONT_MONO, '700'); spaced(c, 0);
      c.fillStyle = i === stats.length - 1 ? '#e6c768' : '#9fd8b8';
      c.fillText(ln, view.w / 2, y + 20 + i * statLH);
    });

    if (this.buttonsReady) this.buttons().forEach((b, i) => drawMenuButton(c, b, i === (this.sel || 0)));
  }
}

