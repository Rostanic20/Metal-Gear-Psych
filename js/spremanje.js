'use strict';
const SAVE_KEY = 'mgpsych_v1';
const Save = {
  data: { v: 4, level: 1, caught: 0, deaths: 0, time: 0, muted: false },
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d === 'object') {
          // v1 nije imao laboratorij (Freud 3, čestitka 4), v2 nije imao Štenaru (knjižnica 2 i dalje),
          // v3 nije imao Peglu (čestitka 6)
          if (!d.v && d.level >= 3) d.level++;
          if ((d.v || 1) < 3 && d.level >= 2) d.level++;
          if ((d.v || 1) < 4 && d.level >= 6) d.level++;
          Object.assign(this.data, d, { v: 4 });
        }
      }
    } catch (e) { /* privatni način rada ili blokiran storage: igra radi i bez toga */ }
  },
  write() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {}
  },
  reset() {
    this.data = { v: 4, level: 1, caught: 0, deaths: 0, time: 0, muted: this.data.muted };
    this.write();
  },
};
