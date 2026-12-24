// Bewaart wat je opent, zodat de maquette ook werkt als het internet wegvalt. Met internet haalt hij altijd de nieuwste versie op.
const BAK = 'maquette';
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url), sleutel = u.origin + u.pathname; if (q.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(q).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(BAK).then(b => b.put(sleutel, k)).catch(() => {})); } return r; }, async fout => { const r = await caches.match(sleutel); if (r) return r; throw fout; }));
});
