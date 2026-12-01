'use strict';
// Prvo mreža, pa spremljena kopija: nova verzija stiže čim ima interneta, a bez njega igra i dalje radi
const CACHE = 'mgpsych';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // no-cache: uvijek provjeri server, inače bi index.html i skripte iz HTTP cachea mogli biti različitih verzija.
  // Novi Request jer se navigacijski zahtjev ne smije kopirati s opcijama.
  e.respondWith(
    fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })),
  );
});
