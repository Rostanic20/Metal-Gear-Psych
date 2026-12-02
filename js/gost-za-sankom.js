'use strict';
const PATRON_TALK_DIST = 46;
const PATRON_SAY_TIME = 3.4;
const PATRON_QUIET_TIME = 6;

// (x, y) je točka u svijetu na koju sjeda red sprite-a anchorRow: sjedalo stolice ili rub šanka
class BarPatron {
  constructor(frames, anchorRow, x, y, timeline, talk, sayDx = 0) {
    this.frames = frames; this.anchorRow = anchorRow; this.x = x; this.y = y; this.sayDx = sayDx;
    this.timeline = timeline; this.loop = timeline.reduce((s, [, d]) => s + d, 0);
    this.name = talk.ime; this.lines = talk.recenice; this.next = 0;
    this.say = null; this.quietT = 0;
  }
  tick(dt) {
    if (!this.say) { this.quietT -= dt; return; }
    this.say.t += dt;
    if (this.say.t > PATRON_SAY_TIME) { this.say = null; this.quietT = PATRON_QUIET_TIME; }
  }
  reach(p) {
    const d = Math.hypot(p.x - this.x, p.y - this.y);
    return this.say || this.quietT > 0 || d > PATRON_TALK_DIST ? Infinity : d;
  }
  talk() {
    this.say = { text: this.lines[this.next], t: 0 };
    this.next = (this.next + 1) % this.lines.length;
  }
  frame(time) {
    let t = time % this.loop;
    for (const [name, d] of this.timeline) { if (t < d) return this.frames[name]; t -= d; }
    return this.frames[this.timeline[0][0]];
  }
  draw(c, time) {
    const img = this.frame(time);
    c.drawImage(img, Math.round(this.x - img.width / 2), Math.round(this.y - this.anchorRow));
  }
  drawSay(c) {
    if (!this.say) return;
    const a = clamp(Math.min(this.say.t / 0.15, (PATRON_SAY_TIME - this.say.t) / 0.3), 0, 1);
    c.font = font(7, FONT_UI, '700');
    const lines = wrapText(c, this.say.text, 92);
    const w = Math.max(...lines.map(l => c.measureText(l).width), c.measureText(this.name).width) + 10;
    const cx = this.x + this.sayDx, h = 14 + lines.length * 8.5, x = Math.round(cx - w / 2), y = Math.round(this.y - this.anchorRow - h - 4);
    c.globalAlpha = a;
    c.fillStyle = 'rgba(12,8,14,0.88)'; rrect(c, x, y, w, h, 4); c.fill();
    c.strokeStyle = 'rgba(255,79,163,0.7)'; c.lineWidth = 1; c.stroke();
    c.textAlign = 'center';
    c.font = font(6, FONT_UI, '900'); c.fillStyle = '#ff8cc6';
    c.fillText(this.name.toUpperCase(), cx, y + 8);
    c.font = font(7, FONT_UI, '700'); c.fillStyle = '#f3e6d0';
    lines.forEach((l, i) => c.fillText(l, cx, y + 16.5 + i * 8.5));
    c.globalAlpha = 1;
  }
}

// govori samo najbliži, inače se oblačići susjeda na šanku preklapaju
function tickPatrons(patrons, p, dt) {
  for (const g of patrons) g.tick(dt);
  if (patrons.some(g => g.say)) return;
  const best = patrons.reduce((a, g) => (g.reach(p) < (a ? a.reach(p) : Infinity) ? g : a), null);
  if (best) best.talk();
}
