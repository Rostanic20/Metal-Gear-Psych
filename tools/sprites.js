'use strict';
const frame = document.getElementById('game'), out = document.getElementById('out'), status = document.getElementById('status');
const SCALE = 4, GAP = 10, LABEL_W = 170, MAX_W = 1500, BG = '#1b1d24';

frame.addEventListener('load', () => {
  const s = frame.contentDocument.createElement('script');
  s.textContent = `buildSprites(); buildLibSprites(); buildLabSprites(); buildStenSprites();
    window.__sheets = { SPR, LIB_SPR, LAB_SPR, STEN_SPR };`;
  frame.contentDocument.body.appendChild(s);
  const { SPR, LIB_SPR, LAB_SPR, STEN_SPR } = frame.contentWindow.__sheets;
  const sheets = [
    ['likovi', 'Likovi', { marin: SPR.marin, marinNapad: SPR.marinAttack, roll: SPR.roll, klara: SPR.klara, asistenti: SPR.prof }],
    ['faks', 'Faks', SPR.fac],
    ['knjiznica', 'Knjižnica i Skinner', LIB_SPR],
    ['freud', 'Freud', { freud: SPR.freud, projektil: SPR.freudProj }],
    ['pegla', 'Pegla', { pegla: SPR.pegla }],
    ['arena', 'Freudova dvorana i rekviziti', { pod: SPR.arena, rekviziti: SPR.props }],
    ['oruzja', 'Oružja', SPR.weapons],
    ['portreti', 'Radio portreti', SPR.portraits],
  ];
  sheets.splice(2, 0, ['stenara', 'Štenara i Alfa ćuko', STEN_SPR]);
  sheets.splice(4, 0, ['laboratorij', 'Laboratorij i Pavlov', LAB_SPR]);
  for (const [file, title, root] of sheets) drawSheet(file, title, root);
  status.textContent = 'gotovo';
});

function collect(node, path, rows) {
  if (!node) return;
  if (typeof node.getContext === 'function') {
    const dirSet = ['down', 'up', 'left'].includes(path[path.length - 2]);
    const key = path.slice(0, dirSet ? -2 : -1).join(' / ');
    let row = rows.find(r => r.key === key);
    if (!row) rows.push(row = { key, frames: [] });
    row.frames.push({ name: path.slice(dirSet ? -2 : -1).join(' '), cv: node });
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === 'flash' || (k === 'right' && typeof v.getContext !== 'function')) continue;
    collect(v, k === 'normal' ? path : [...path, k], rows);
  }
}

function layout(rows) {
  const lines = [];
  for (const row of rows) {
    let line = { label: row.key, items: [], h: 0 }, x = LABEL_W;
    lines.push(line);
    for (const f of row.frames) {
      const w = f.cv.width * SCALE, h = f.cv.height * SCALE;
      if (x + w > MAX_W && line.items.length) { line = { label: '', items: [], h: 0 }; lines.push(line); x = LABEL_W; }
      line.items.push({ ...f, x, w, h });
      line.h = Math.max(line.h, h);
      x += w + GAP;
    }
  }
  return lines;
}

function drawSheet(file, title, root) {
  const rows = [];
  collect(root, [], rows);
  const lines = layout(rows);
  const width = Math.max(...lines.map(l => l.items.reduce((m, it) => Math.max(m, it.x + it.w), 0))) + GAP;
  const height = lines.reduce((s, l) => s + l.h + 18 + GAP, GAP);
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  cv.style.width = width + 'px'; cv.style.height = height + 'px';
  cv.id = 'sheet-' + file;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.fillStyle = BG; c.fillRect(0, 0, width, height);
  let y = GAP;
  for (const l of lines) {
    c.fillStyle = '#ffd76a'; c.font = '600 13px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillText(l.label, GAP, y + 4);
    for (const it of l.items) {
      c.drawImage(it.cv, it.x, y + l.h - it.h, it.w, it.h);
      c.fillStyle = '#8a90a0'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(it.name, it.x + it.w / 2, y + l.h + 3, it.w + GAP);
    }
    y += l.h + 18 + GAP;
  }
  out.insertAdjacentHTML('beforeend', `<h2>${title}</h2>`);
  out.appendChild(cv);
  const a = document.createElement('a');
  a.textContent = `preuzmi ${file}.png`; a.download = `${file}.png`; a.href = cv.toDataURL('image/png');
  out.appendChild(a);
}
