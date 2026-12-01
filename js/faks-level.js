'use strict';
/* =====================================================================
   11) LEVEL 1: stealth na faksu (top-down, mapa od pločica)
   ===================================================================== */
const T = 20; // veličina pločice
// Legenda: # zid · . pod · d klupa · L ormarić · B polica s knjigama · T laboratorijski stol
//          P početak · s skripta · c checkpoint · X vrata dvorane za ispit · w skriveno oružje (crvena kemijska)
const MAP1 = [
  '######################################################',
  '#s..........#......s......#....XXXX....#.s...........#',
  '#..dd...dd..#.............#............#.LLL.....LLL.#',
  '#..dd...dd..#.ddddd.ddddd.#.LL......LL.#.............#',
  '#...........#.............#............#LLLLLLLLLL...#',
  '#...........#.ddddd.ddddd.#............#..dd..dd..dd.#',
  '#..dd...dd..#.............#.LL......LL.#.............#',
  '#..dd...dd..#.ddddd.ddddd.#............#..dd..dd..dd.#',
  '#...........#.............#..c.........#.............#',
  '#####..########..#####..########..##########..########',
  '#LLL.....LLLL.............LLLL......LLL.LL.........LL#',
  '#....................................................#',
  '#...................c................................#',
  '#.......LLLL.............LLLL.......................c#',
  '#####..###########..##########..######################',
  '#...........#.............#............#............s#',
  '#.LLL...LLL.#.TT.TT.TT.TT.#.BBBB..BBBB.#BBBBB.BBBB.BB#',
  '#...........#.............#............#.............#',
  '#..dd...dd..#.............#.BBBB..BBBB.#BB.BBBBB.BBBB#',
  '#..dd...dd..#.TT.TT.TT.TT.#............#.............#',
  '#...........#.............#.BBBB..BBBB.#BBBB.BBBB.BBB#',
  '#.LLL...LLL.#...........w.#............#.............#',
  '#s..........#.............#..........s.#.............#',
  '#########..############..###..##################..####',
  '#....................................................#',
  '#....................................................#',
  '#.P..................................................#',
  '#....................................................#',
  '######################################################',
];
const SOLID1 = '#dLBT';

// Rute stražara u koordinatama pločica: [x, y, čekanje u s]
// look: smjerovi gledanja dok stoji (radijani); speed: množitelj brzine
const GUARDS1 = [
  { route: [[12, 25, 1.2], [36, 25, 1.2]] },                           // donji hodnik
  { route: [[2, 17], [10, 17], [10, 20], [2, 20]] },                   // kabinet
  { route: [[3, 11, 1.5], [36, 11, 1.5]], speed: 1.15 },               // glavni hodnik
  { route: [[6, 4, Infinity]], look: [Math.PI / 2, 0, -Math.PI / 2, Math.PI] }, // seminar, okreće se
  { route: [[13, 2], [25, 2], [25, 8], [13, 8]] },                     // predavaona
  { route: [[14, 18, 0.8], [24, 18, 0.8]] },                           // laboratorij
  { route: [[27, 17], [38, 17], [38, 21], [27, 21]] },                 // knjižnica
  { route: [[27, 2, 1], [38, 2, 1]] },                                 // ispred dvorane
  { route: [[38, 5, 1], [27, 5, 1]] },
  { route: [[40, 3, 1], [52, 3, 1]] },                                 // studentska služba, iza šaltera
  { route: [[45, 6, Infinity]], look: [0, Math.PI / 2, Math.PI, -Math.PI / 2] },
  { route: [[41, 11, 1], [51, 11, 1]], speed: 1.1 },                   // istočni hodnik
  { route: [[40, 17, 0.6], [52, 17, 0.6]] },                           // arhiv
  { route: [[52, 21, 0.8], [40, 21, 0.8]] },
];
const LABELS1 = [
  [6, 8.6, 'SEMINAR'], [19, 8.6, 'PREDAVAONA 1'], [32.5, 8.6, 'PREDVORJE'],
  [6, 22.6, 'KABINET'], [19, 22.6, 'LABORATORIJ'], [32.5, 15.6, 'KNJIŽNICA'],
  [20, 26.7, 'ULAZ'], [46.5, 8.6, 'STUDENTSKA SLUŽBA'], [46.5, 22.6, 'ARHIV'],
];
const GUARD_LOOK = [
  { color: '#6b4f3a', hair: '#9ca3af', skin: '#e8c4a4', bald: true },
  { color: '#4b5563', hair: '#3a2a1e', skin: '#d9a982', bald: false },
  { color: '#5b3a5e', hair: '#c9a14a', skin: '#f0cfb2', bald: false },
  { color: '#7a6a3a', hair: '#d1d5db', skin: '#e2b896', bald: true },
  { color: '#3a5a6b', hair: '#1f1f1f', skin: '#b98260', bald: false },
  { color: '#6b3a3a', hair: '#8a5a3a', skin: '#efcfb5', bald: false },
];

class Level1 {
  constructor(resume) {
    this.t = 0;
    this.parse();
    this.checkpoint = { x: this.start.x, y: this.start.y };
    this.radioPending = 'start';
    if (resume) this.restoreProgress();
    this.player = { x: this.checkpoint.x, y: this.checkpoint.y, r: 6, face: -Math.PI / 2, boxed: false, moving: false, rollT: 0, rollCd: 0, rollDir: 0, knockCd: 0, anim: 0 };
    this.noises = [];
    this.caughtT = 0; this.respawning = false; this.exiting = false; this.flash = 0; this.saveT = 0;
    this.arrow = null; this.arrowT = 0;
    this.resetGuards();
  }
  // Napredak unutar levela (skripte + checkpoint) preživljava reload stranice
  saveProgress() {
    Save.data.l1 = {
      got: this.scripts.map(s => s.got),
      on: this.cps.map(c => c.on),
      cp: this.cps.findIndex(c => c.x === this.checkpoint.x && c.y === this.checkpoint.y),
    };
    Save.write();
  }
  restoreProgress() {
    const l1 = Save.data.l1;
    if (!l1 || !Array.isArray(l1.got) || l1.got.length !== this.scripts.length) return;
    this.scripts.forEach((s, i) => (s.got = !!l1.got[i]));
    if (Array.isArray(l1.on)) this.cps.forEach((c, i) => (c.on = !!l1.on[i]));
    const cp = this.cps[l1.cp];
    if (cp) this.checkpoint = { x: cp.x, y: cp.y };
    // radio pozivi koji su već odslušani ne ponavljaju se
    this.radioPending = null;
    shownRadio.clear();
    CONFIG.radioPozivi.forEach((c, i) => {
      if (c.kada === 'start' || (/^skripta\d$/.test(c.kada) && +c.kada.slice(7) <= this.gotCount)) shownRadio.add(i);
    });
  }

  // --- mapa ---
  parse() {
    this.grid = MAP1.map(r => r.split(''));
    this.h = this.grid.length; this.w = this.grid[0].length;
    this.scripts = []; this.cps = []; this.exit = [];
    for (let y = 0; y < this.h; y++) {
      if (this.grid[y].length !== this.w) console.warn('MAP1: red ' + y + ' ima krivu duljinu');
      for (let x = 0; x < this.w; x++) {
        const ch = this.grid[y][x], cx = (x + 0.5) * T, cy = (y + 0.5) * T;
        if (ch === 'P') { this.start = { x: cx, y: cy }; this.grid[y][x] = '.'; }
        else if (ch === 's') { this.scripts.push({ x: cx, y: cy, got: false }); this.grid[y][x] = '.'; }
        else if (ch === 'c') { this.cps.push({ x: cx, y: cy, on: false }); this.grid[y][x] = '.'; }
        else if (ch === 'w') { this.weaponPickup = { x: cx, y: cy, key: 'olovka' }; this.grid[y][x] = '.'; }
        else if (ch === 'X') this.exit.push({ x, y });
      }
    }
    const ex = this.exit;
    this.exitCenter = { x: (ex.reduce((s, e) => s + e.x, 0) / ex.length + 0.5) * T, y: (ex[0].y + 0.5) * T };
  }
  get gotCount() { return this.scripts.filter(s => s.got).length; }
  get allScripts() { return this.gotCount === this.scripts.length; }
  tile(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.grid[y][x]; }
  solidTile(x, y, forPlayer) {
    const c = this.tile(x, y);
    if (SOLID1.includes(c)) return true;
    if (c === 'X') return !(forPlayer && this.allScripts);
    return false;
  }
  solidAt(px, py) { return this.solidTile(Math.floor(px / T), Math.floor(py / T), false); }
  boxHits(x, y, r) {
    const x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T);
    const y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.solidTile(tx, ty, true)) return true;
    return false;
  }
  movePlayer(dx, dy) {
    const p = this.player, r = p.r;
    if (dx) {
      p.x += dx;
      if (this.boxHits(p.x, p.y, r)) p.x = dx > 0 ? Math.floor((p.x + r) / T) * T - r - 0.001 : (Math.floor((p.x - r) / T) + 1) * T + r + 0.001;
    }
    if (dy) {
      p.y += dy;
      if (this.boxHits(p.x, p.y, r)) p.y = dy > 0 ? Math.floor((p.y + r) / T) * T - r - 0.001 : (Math.floor((p.y - r) / T) + 1) * T + r + 0.001;
    }
  }
  los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 5);
    for (let i = 1; i < n; i++) if (this.solidAt(lerp(x0, x1, i / n), lerp(y0, y1, i / n))) return false;
    return true;
  }
  castRay(x, y, a, max) {
    const c = Math.cos(a), s = Math.sin(a);
    for (let d = 0; d < max; d += 3) if (this.solidAt(x + c * d, y + s * d)) return d;
    return max;
  }
  // BFS po pločicama; vraća listu točaka (centri pločica)
  findPath(fx, fy, tx, ty) {
    const W = this.w, H = this.h;
    const sx = Math.floor(fx / T), sy = Math.floor(fy / T), gx = Math.floor(tx / T), gy = Math.floor(ty / T);
    if (this.solidTile(gx, gy, false)) return null;
    const start = sy * W + sx, goal = gy * W + gx;
    if (start === goal) return [];
    const prev = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
    let qh = 0, qt = 0;
    prev[start] = start; q[qt++] = start;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (qh < qt) {
      const cur = q[qh++];
      if (cur === goal) break;
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (prev[ni] !== -1 || this.solidTile(nx, ny, false)) continue;
        prev[ni] = cur; q[qt++] = ni;
      }
    }
    if (prev[goal] === -1) return null;
    const path = [];
    for (let c = goal; c !== start; c = prev[c]) path.push({ x: (c % W + 0.5) * T, y: (((c / W) | 0) + 0.5) * T });
    return path.reverse();
  }

  // --- stražari ---
  resetGuards() {
    const names = CONFIG.imenaStrazara.length ? CONFIG.imenaStrazara : ['Asistent'];
    this.guards = GUARDS1.map((def, i) => {
      const [tx, ty, wait] = def.route[0];
      const next = def.route[1] || def.route[0];
      const lookIdx = i % GUARD_LOOK.length;
      return {
        name: names[i % names.length], lookIdx, moving: false, anim: 0,
        x: (tx + 0.5) * T, y: (ty + 0.5) * T, route: def.route, look: def.look, speedMul: (def.speed || 1) * ngScale(TUNING.ngStraze),
        wi: 0, path: null, waiting: true, waitT: wait != null ? wait : 0.4, lookT: 0,
        face: def.look ? def.look[0] : Math.atan2(next[1] - ty, next[0] - tx) || 0,
        baseFace: 0, state: 'patrol', meter: 0, alertT: 0, lostT: 0, repathT: 0,
        lastSeen: null, target: null, searchT: 0, arrived: false,
      };
    });
    this.guards.forEach(g => (g.baseFace = g.face));
  }
  followPath(g, speed, dt) {
    if (!g.path || !g.path.length) return true;
    const n = g.path[0], dx = n.x - g.x, dy = n.y - g.y, d = Math.hypot(dx, dy), step = speed * dt;
    if (d <= step) { g.x = n.x; g.y = n.y; g.path.shift(); }
    else { g.x += dx / d * step; g.y += dy / d * step; }
    if (d > 0.5) g.face = turnToward(g.face, Math.atan2(dy, dx), 7 * dt);
    this.shoveBox(g);
    return g.path.length === 0;
  }
  // Stražar ne prolazi kroz kutiju nego je gurne s puta (i ne posumnja)
  shoveBox(g) {
    const p = this.player;
    if (!p.boxed || g.state === 'chase') return;
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy), min = 15;
    if (d >= min || d < 0.01) return;
    this.movePlayer(dx / d * (min - d), dy / d * (min - d));
  }
  moveGuardDirect(g, a, dist) {
    const nx = g.x + Math.cos(a) * dist, ny = g.y + Math.sin(a) * dist;
    if (!this.solidAt(nx, g.y)) g.x = nx;
    if (!this.solidAt(g.x, ny)) g.y = ny;
  }
  // Koliko jako stražar vidi igrača (0 = ne vidi)
  sight(g, alerted) {
    const p = this.player, dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
    if (!alerted && p.boxed && !p.moving) return 0;
    const range = TUNING.vidDomet * (alerted ? 1.3 : 1);
    const half = TUNING.vidKut * Math.PI / 180 * (alerted ? 1.4 : 1);
    if (d < 18 && !p.boxed) return 3;
    if (d > range) return 0;
    if (Math.abs(angDiff(g.face, Math.atan2(dy, dx))) > half) return 0;
    if (!this.los(g.x, g.y, p.x, p.y)) return 0;
    let s = 1.6 - d / range;
    if (p.boxed) s *= 0.45;
    return s;
  }
  alertGuard(g) {
    const p = this.player;
    g.state = 'alert'; g.alertT = 0.6; g.meter = 0; g.lostT = 0;
    g.lastSeen = { x: p.x, y: p.y };
    Sound.play('alarm'); this.flash = 0.25;
    // obližnji kolege dolaze provjeriti
    for (const o of this.guards) {
      if (o === g || o.state === 'chase' || o.state === 'alert') continue;
      if (Math.hypot(o.x - g.x, o.y - g.y) < 170) this.sendToSearch(o, p.x, p.y);
    }
  }
  sendToSearch(g, x, y) {
    const path = this.findPath(g.x, g.y, x, y);
    if (!path) return;
    g.state = 'search'; g.target = { x, y }; g.path = path; g.searchT = 0; g.arrived = false; g.waiting = false;
  }
  updateGuard(g, dt) {
    const p = this.player;
    if (g.state === 'alert') {
      g.face = turnToward(g.face, Math.atan2(p.y - g.y, p.x - g.x), 10 * dt);
      g.alertT -= dt;
      if (g.alertT <= 0) { g.state = 'chase'; g.repathT = 0; }
      return;
    }
    if (g.state === 'chase') {
      const sees = this.sight(g, true) > 0;
      if (sees) { g.lastSeen = { x: p.x, y: p.y }; g.lostT = 0; } else g.lostT += dt;
      if (g.lostT > TUNING.odustajanje) {
        this.sendToSearch(g, g.lastSeen.x, g.lastSeen.y);
        if (g.state === 'chase') { g.state = 'patrol'; g.path = null; g.waiting = false; }
        return;
      }
      const spd = TUNING.strazarJurnjava * g.speedMul;
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      if (sees && d < 45) {
        const a = Math.atan2(p.y - g.y, p.x - g.x);
        this.moveGuardDirect(g, a, spd * dt);
        g.face = turnToward(g.face, a, 10 * dt);
      } else {
        g.repathT -= dt;
        if (g.repathT <= 0) {
          g.repathT = 0.3;
          const tgt = sees ? p : g.lastSeen;
          g.path = this.findPath(g.x, g.y, tgt.x, tgt.y) || g.path || [];
        }
        this.followPath(g, spd, dt);
      }
      if (d < p.r + 9) this.caught(g);
      return;
    }
    // patrola ili pretraga: puni se mjerač uočavanja
    const s = this.sight(g, false);
    if (s > 0) { g.meter += s / TUNING.vrijemeUocavanja * ngScale(TUNING.ngStraze) * dt; g.lastSeen = { x: p.x, y: p.y }; }
    else g.meter = Math.max(0, g.meter - dt * 0.5);
    if (g.meter >= 1) { this.alertGuard(g); return; }
    if (g.meter > 0.15) {
      if (s > 0) { g.face = turnToward(g.face, Math.atan2(p.y - g.y, p.x - g.x), 4 * dt); return; }
      if (g.meter > 0.35 && g.state === 'patrol') { this.sendToSearch(g, g.lastSeen.x, g.lastSeen.y); return; }
    }
    if (g.state === 'search') {
      if (!g.arrived) {
        if (this.followPath(g, TUNING.strazarBrzina * 1.2 * g.speedMul, dt)) { g.arrived = true; g.baseFace = g.face; g.searchT = 0; }
      } else {
        g.searchT += dt;
        g.face = turnToward(g.face, g.baseFace + Math.sin(g.searchT * 2.6) * 1.4, 5 * dt);
        if (g.searchT > 2.6) { g.state = 'patrol'; g.path = null; g.waiting = false; }
      }
      return;
    }
    // patrola
    if (g.waiting) {
      g.waitT -= dt; g.lookT += dt;
      if (g.look) g.face = turnToward(g.face, g.look[Math.floor(g.lookT / 2.2) % g.look.length], 3 * dt);
      else g.face = turnToward(g.face, g.baseFace + Math.sin(g.lookT * 2.4) * 0.75, 4 * dt);
      if (g.waitT <= 0) { g.waiting = false; g.wi = (g.wi + 1) % g.route.length; g.path = null; }
      return;
    }
    if (!g.path) {
      const [tx, ty] = g.route[g.wi];
      g.path = this.findPath(g.x, g.y, (tx + 0.5) * T, (ty + 0.5) * T) || [];
    }
    if (this.followPath(g, TUNING.strazarBrzina * g.speedMul, dt)) {
      const wp = g.route[g.wi];
      g.waiting = true; g.waitT = wp[2] != null ? wp[2] : 0.35; g.lookT = 0; g.baseFace = g.face;
    }
  }

  caught(g) {
    if (this.caughtT > 0) return;
    this.caughtT = 1.5; this.caughtBy = g; this.caughtLine = pick(CONFIG.frazeStrazara);
    Save.data.caught++; Save.write();
    Sound.play('caught');
  }
  respawn() {
    const p = this.player;
    p.x = this.checkpoint.x; p.y = this.checkpoint.y; p.boxed = false; p.rollT = 0;
    this.resetGuards(); this.noises = [];
    this.caughtT = 0; this.respawning = false;
    radio('uhvacen');
  }

  update(dt) {
    this.t += dt;
    if (this.radioPending && this.t > 0.6) { radio(this.radioPending); this.radioPending = null; return; }
    if (this.caughtT > 0) {
      this.caughtT -= dt;
      if (this.caughtT < 0.6 && !this.respawning) { this.respawning = true; Fade.start(() => this.respawn()); }
      return;
    }
    if (this.exiting) return;
    Save.data.time += dt;
    this.saveT += dt;
    if (this.saveT > 5) { this.saveT = 0; Save.write(); }
    this.flash = Math.max(0, this.flash - dt);

    // --- igrač ---
    const p = this.player, mv = moveVector();
    p.rollCd -= dt; p.knockCd -= dt;
    if (Input.pressed.has('act') && p.rollT <= 0) {
      p.boxed = !p.boxed; Sound.play('box');
    }
    if (Input.pressed.has('roll') && !p.boxed && p.rollCd <= 0) {
      p.rollT = 0.28; p.rollCd = 0.7; p.rollDir = mv.m > 0.2 ? Math.atan2(mv.y, mv.x) : p.face; Sound.play('roll');
    }
    if (Input.pressed.has('attack') && p.knockCd <= 0) {
      p.knockCd = 1.2; Sound.play('knock');
      this.noises.push({ x: p.x, y: p.y, t: 0 });
      for (const g of this.guards) {
        if (g.state === 'chase' || g.state === 'alert') continue;
        if (Math.hypot(g.x - p.x, g.y - p.y) < TUNING.dometKucanja) this.sendToSearch(g, p.x, p.y);
      }
    }
    let vx, vy;
    if (p.rollT > 0) {
      p.rollT -= dt;
      const sp = TUNING.igracBrzina * 2.3;
      vx = Math.cos(p.rollDir) * sp; vy = Math.sin(p.rollDir) * sp;
      p.face = p.rollDir;
    } else {
      const sp = TUNING.igracBrzina * (p.boxed ? TUNING.kutijaBrzina : 1);
      vx = mv.x * sp; vy = mv.y * sp;
      if (mv.m > 0.1) p.face = Math.atan2(mv.y, mv.x);
    }
    const ox = p.x, oy = p.y;
    this.movePlayer(vx * dt, vy * dt);
    // "kreće se" = stvarno se pomaknuo; guranje kutije u zid ne odaje igrača
    p.moving = Math.hypot(p.x - ox, p.y - oy) > dt * 5;
    if (p.moving) p.anim += dt;

    // skripte
    for (const s of this.scripts) {
      if (!s.got && Math.hypot(s.x - p.x, s.y - p.y) < 13) {
        s.got = true; Sound.play('pickup');
        const n = this.gotCount;
        Toast.push(`Skripta ${n}/${this.scripts.length}`, '#ffe9a8');
        if (this.allScripts) Toast.push('Vrata su otvorena! Put do dvorane vodi kroz knjižnicu.', '#e6c768', 3);
        Progress.add(TUNING.novciciPoSkripti);
        Toast.push(`+${novcici(TUNING.novciciPoSkripti)}`, COIN_COLOR);
        this.saveProgress();
        radio('skripta' + n);
      }
    }
    // skriveno oružje
    const wp = this.weaponPickup;
    if (wp && !Progress.d.owned.includes(wp.key) && Math.hypot(wp.x - p.x, wp.y - p.y) < 13) {
      Progress.own(wp.key);
      Sound.play('pickup');
      Toast.push(`Pronađeno: ${WEAPON_DEF[wp.key].ime} (${WEAPON_DEF[wp.key].klasa})`, '#ffb4ae', 3);
      Toast.push('Opremi je kod aparata za kavu', '#ffd9a0', 3);
    }
    // checkpointi
    for (const cp of this.cps) {
      if (!cp.on && Math.hypot(cp.x - p.x, cp.y - p.y) < 14) {
        cp.on = true; this.checkpoint = { x: cp.x, y: cp.y };
        Sound.play('checkpoint'); Toast.push('Checkpoint', '#9ff5c6'); this.saveProgress();
      }
    }
    // izlaz
    if (this.allScripts && this.tile(Math.floor(p.x / T), Math.floor(p.y / T)) === 'X') {
      this.exiting = true;
      Save.data.level = 2; delete Save.data.l1; Save.write();
      Fade.start(() => setScene(stenaraCard()), 1.5);
      return;
    }

    this.arrowT -= dt;
    if (this.arrowT <= 0) { this.arrowT = 0.4; this.updateArrow(); }
    for (const g of this.guards) {
      const ox = g.x, oy = g.y;
      this.updateGuard(g, dt);
      g.moving = g.x !== ox || g.y !== oy;
      if (g.moving) g.anim += dt;
    }
    for (const n of this.noises) n.t += dt;
    this.noises = this.noises.filter(n => n.t < 0.6);
  }

  // Strelica prema cilju prati stvarni put kroz hodnike, ne ravnu crtu kroz zidove
  updateArrow() {
    const p = this.player;
    let target = null, best = Infinity;
    for (const s of this.scripts) if (!s.got) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < best) { best = d; target = s; } }
    if (!target) target = { x: this.exitCenter.x, y: this.exitCenter.y + T };
    const path = this.findPath(p.x, p.y, target.x, target.y);
    if (!path || Math.hypot(target.x - p.x, target.y - p.y) < 70) { this.arrow = null; return; }
    const n = path[Math.min(3, path.length - 1)];
    this.arrow = Math.atan2(n.y - p.y, n.x - p.x);
  }

  // --- crtanje ---
  // vrsta poda po prostoriji; A/B se izmjenjuju šahovski da se uzorak ne ponavlja
  floorTile(x, y) {
    const ab = (x + y) & 1 ? 'B' : 'A';
    if ((y >= 10 && y <= 13) || y >= 24) return 'corridor' + ab;
    if (x >= 40) return (y <= 8 ? 'lab' : 'parquet') + ab;
    if (y >= 15 && y <= 22 && x >= 27) return 'carpet' + ab;
    if (y >= 15 && y <= 22 && x >= 13 && x <= 25) return 'lab' + ab;
    return 'parquet' + ab;
  }
  drawTile(c, x, y, ch) {
    const px = x * T, py = y * T, tiles = SPR.fac;
    if (ch === '#') {
      const below = this.tile(x, y + 1);
      c.drawImage(below !== '#' && below !== 'X' ? tiles.wallFace : tiles.wallTop, px, py);
      return;
    }
    if (ch === 'X') {
      // vrata dvorane su četiri pločice: lijevo, sredina-lijevo, sredina-desno, desno
      const i = this.exit.findIndex(e => e.x === x && e.y === y);
      const part = ['left', 'midLeft', 'midRight', 'right'][clamp(i, 0, 3)];
      c.drawImage((this.allScripts ? tiles.examDoorOpen : tiles.examDoorClosed)[part], px, py);
      return;
    }
    c.drawImage(tiles[this.floorTile(x, y)], px, py);
    const prop = { d: 'desk', L: 'locker', B: 'shelf', T: 'labTable' }[ch];
    if (prop) c.drawImage(tiles[prop], px, py);
  }
  drawCone(c, g) {
    const alerted = g.state === 'chase' || g.state === 'alert';
    const range = TUNING.vidDomet * (alerted ? 1.3 : 1);
    const half = TUNING.vidKut * Math.PI / 180 * (alerted ? 1.4 : 1);
    const n = 18;
    c.beginPath(); c.moveTo(g.x, g.y);
    for (let i = 0; i <= n; i++) {
      const a = g.face - half + (2 * half * i) / n;
      const len = this.castRay(g.x, g.y, a, range);
      c.lineTo(g.x + Math.cos(a) * len, g.y + Math.sin(a) * len);
    }
    c.closePath();
    c.fillStyle = alerted ? 'rgba(255,60,50,0.22)' : g.meter > 0.05 ? `rgba(255,160,60,${0.16 + g.meter * 0.15})` : 'rgba(255,235,140,0.14)';
    c.fill();
  }
  draw(c) {
    const p = this.player;
    const availH = view.h - controlsInset();
    // kamera radi u jedinicama svijeta: vidljivi dio je ekran podijeljen uvećanjem
    const Z = worldZoom(), vw = view.w / Z, vh = availH / Z;
    const mw = this.w * T, mh = this.h * T;
    let cx = cameraX(p.x, mw, Z), cy = p.y - vh / 2;
    // gornji rub smije sići ispod HUD-a (s oznakom "U KUTIJI"), inače on prekrije Marina u gornjim sobama
    cy = mh <= vh ? (mh - vh) / 2 : clamp(cy, -(view.safeTop + 70) / Z, mh - vh + 10);
    // kamera na cijelim pikselima i bez zaglađivanja, inače pixel art bježi i pojavljuju se šavovi
    cx = Math.round(cx); cy = Math.round(cy);

    c.fillStyle = '#07080c'; c.fillRect(0, 0, view.w, view.h);
    c.save(); c.scale(Z, Z); c.translate(-cx, -cy);
    c.imageSmoothingEnabled = false;

    const x0 = Math.max(0, Math.floor(cx / T)), x1 = Math.min(this.w - 1, Math.floor((cx + vw) / T));
    const y0 = Math.max(0, Math.floor(cy / T)), y1 = Math.min(this.h - 1, Math.floor((cy + view.h / Z) / T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.drawTile(c, x, y, this.grid[y][x]);

    c.font = font(8, FONT_MONO, '700'); c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,0.13)';
    for (const [lx, ly, txt] of LABELS1) c.fillText(txt, lx * T, ly * T);

    // skriveno oružje
    const wp = this.weaponPickup;
    // sjaj ispod predmeta je efekt (ostaje vektorski), sami predmeti su Fableove sličice
    if (wp && !Progress.d.owned.includes(wp.key)) {
      c.fillStyle = `rgba(255,90,80,${0.18 + Math.sin(this.t * 4) * 0.08})`; circle(c, wp.x, wp.y, 10);
      c.drawImage(SPR.weapons[wp.key].icon, Math.round(wp.x - 8), Math.round(wp.y - 8 + Math.sin(this.t * 3) * 1.5));
    }
    // checkpointi
    for (const cp of this.cps) {
      if (cp.on) { c.fillStyle = `rgba(61,220,132,${0.18 + Math.sin(this.t * 3) * 0.06})`; circle(c, cp.x, cp.y, 11); }
      drawProp(c, 'CHECKPOINT', cp.on ? 'on' : 'off', cp.x, cp.y + 7);
    }
    // skripte
    for (const s of this.scripts) {
      if (s.got) continue;
      const bob = Math.round(Math.sin(this.t * 3 + s.x) * 2);
      c.fillStyle = 'rgba(255,233,168,0.18)'; circle(c, s.x, s.y, 11 + Math.sin(this.t * 4) * 1.5);
      drawProp(c, 'SCRIPT_PICKUP', Math.floor(this.t * 2 + s.x) % 2 ? 'b' : 'a', s.x, s.y + 7 + bob);
    }
    // zvuk kucanja
    for (const n of this.noises) {
      c.strokeStyle = `rgba(255,255,255,${0.5 * (1 - n.t / 0.6)})`; c.lineWidth = 1.5;
      c.beginPath(); c.arc(n.x, n.y, (n.t / 0.6) * TUNING.dometKucanja, 0, TAU); c.stroke();
    }
    // vidni konusi
    for (const g of this.guards) {
      if (g.x < cx - 150 || g.x > cx + view.w + 150 || g.y < cy - 150 || g.y > cy + view.h + 150) continue;
      this.drawCone(c, g);
    }
    // likovi po dubini: tko je niže na ekranu, crta se ispred
    const actors = this.guards.map(g => ({ y: g.y, draw: () => drawCharacter(c, SPR.prof[g.lookIdx], g.x, g.y, g.face, { frame: walkFrame(g.anim, g.moving) }) }));
    actors.push({
      y: p.y,
      draw: () => {
        if (p.boxed) drawBox(c, p.x, p.y, p.anim, p.moving);
        else drawCharacter(c, SPR.marin, p.x, p.y, p.face, { frame: walkFrame(p.anim, p.moving), roll: p.rollT > 0 ? 1 - p.rollT / 0.28 : null });
      },
    });
    actors.sort((a, b) => a.y - b.y).forEach(a => a.draw());

    // strelica prema cilju
    if (this.arrow !== null) {
      const a = this.arrow;
      c.save(); c.translate(p.x + Math.cos(a) * 20, p.y + Math.sin(a) * 20); c.rotate(a);
      c.fillStyle = 'rgba(230,199,104,0.75)';
      c.beginPath(); c.moveTo(5, 0); c.lineTo(-3, -4); c.lineTo(-3, 4); c.closePath(); c.fill();
      c.restore();
    }

    // oznake iznad stražara
    for (const g of this.guards) {
      const d = Math.hypot(g.x - p.x, g.y - p.y);
      const alerted = g.state === 'alert' || g.state === 'chase';
      if (d < 120 || alerted) {
        c.font = font(7, FONT_UI, '700'); c.fillStyle = 'rgba(255,255,255,0.7)'; c.textAlign = 'center';
        c.fillText(g.name, g.x, g.y + 18);
      }
      let mark = null, col = '';
      if (alerted) { mark = '!'; col = '#ff3b30'; }
      else if (g.state === 'search' || g.meter > 0.15) { mark = '?'; col = '#ffd23f'; }
      if (mark) {
        const bounce = g.state === 'alert' ? Math.abs(Math.sin(this.t * 18)) * 4 : 0;
        if (!alerted && g.meter > 0.15) {
          // prsten oko upitnika = koliko je blizu uzbune
          c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 3;
          c.beginPath(); c.arc(g.x, g.y - 30, 9, 0, TAU); c.stroke();
          c.strokeStyle = g.meter > 0.66 ? '#ff6b3d' : '#ffd23f'; c.lineWidth = 2;
          c.beginPath(); c.arc(g.x, g.y - 30, 9, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, g.meter)); c.stroke();
        }
        c.font = font(16, FONT_UI, '900'); c.textAlign = 'center';
        c.lineWidth = 3; c.strokeStyle = '#000'; c.strokeText(mark, g.x, g.y - 24 - bounce);
        c.fillStyle = col; c.fillText(mark, g.x, g.y - 24 - bounce);
      }
    }
    c.restore();

    // vinjeta i uzbuna
    const sx = (p.x - cx) * Z, sy = (p.y - cy) * Z;
    const vg = c.createRadialGradient(sx, sy, 60, sx, sy, Math.max(view.w, view.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = vg; c.fillRect(0, 0, view.w, view.h);
    const chasing = this.guards.some(g => g.state === 'chase' || g.state === 'alert');
    if (chasing || this.flash > 0) {
      c.fillStyle = `rgba(255,0,0,${this.flash > 0 ? 0.25 : 0.06 + Math.sin(this.t * 8) * 0.04})`;
      c.fillRect(0, 0, view.w, view.h);
    }
    this.drawHUD(c, chasing);

    if (this.caughtT > 0) {
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, view.h * 0.36, view.w, 80);
      c.textAlign = 'center';
      c.font = font(Math.min(34, view.w * 0.09), FONT_UI, '900'); c.fillStyle = '#ff3b30';
      c.fillText('UHVAĆEN!', view.w / 2, view.h * 0.36 + 38);
      const line = `${this.caughtBy.name}: ${this.caughtLine}`;
      fitFont(c, line, view.w - 20, 12, FONT_UI, '600'); spaced(c, 0);
      c.fillStyle = '#fff';
      c.fillText(line, view.w / 2, view.h * 0.36 + 62);
    }
  }
  drawHUD(c, chasing) {
    const x = 10 + view.safeLeft, y = view.safeTop + 10, p = this.player;
    c.fillStyle = 'rgba(0,0,0,0.55)'; rrect(c, x, y, 150, 42, 6); c.fill();
    for (let i = 0; i < this.scripts.length; i++) {
      const sx = x + 10 + i * 13, got = this.scripts[i].got;
      c.fillStyle = got ? '#f4efe0' : 'rgba(255,255,255,0.12)'; c.fillRect(sx, y + 8, 9, 12);
      if (!got) { c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 1; c.strokeRect(sx + 0.5, y + 8.5, 8, 11); }
    }
    c.textAlign = 'left'; c.font = font(11, FONT_UI, '800'); c.fillStyle = '#ffe9a8';
    c.fillText(`SKRIPTE ${this.gotCount}/${this.scripts.length}`, x + 12 + this.scripts.length * 13, y + 18);
    c.font = font(10, FONT_MONO, '600'); c.fillStyle = 'rgba(255,255,255,0.65)';
    c.fillText(`Uhvaćen: ${Save.data.caught}  ⏱ ${fmtTime(Save.data.time)}`, x + 10, y + 34);
    if (p.boxed) {
      c.fillStyle = 'rgba(167,123,79,0.85)'; rrect(c, x, y + 48, 82, 18, 5); c.fill();
      c.fillStyle = '#fff'; c.font = font(10, FONT_UI, '800'); c.fillText('U KUTIJI', x + 10, y + 61);
    }
    if (chasing) {
      c.textAlign = 'center'; c.font = font(15, FONT_UI, '900');
      c.fillStyle = Math.floor(this.t * 4) % 2 ? '#ff3b30' : '#ffb4ae';
      c.fillText('UZBUNA!', view.w / 2, view.safeTop + 26);
    }
    drawControlsHint(c, CONTROLS_FAKS, this.t);
  }
}

