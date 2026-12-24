// Bewaart wat je opent, zodat de maquette ook werkt als het internet wegvalt of hapert. Met internet haalt hij altijd de nieuwste versie op.
const BAK = 'maquette', GEDULD = 4000; let hapert = 0; // hapert: tot dat moment komt alles uit wat bewaard is, zodat oude en nieuwe bestanden niet door elkaar lopen
const druk = r => r.status === 429 || r.status >= 500 || r.headers.has('x-vercel-mitigated'); // de server houdt ons even tegen
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url), sleutel = u.origin + u.pathname; if (q.method !== 'GET' || u.origin !== location.origin) return; if (q.mode === 'navigate') hapert = 0;
  const haal = opt => fetch(q, opt).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(BAK).then(b => b.put(sleutel, k)).catch(() => {})); } return r; });
  e.respondWith((async () => {
    const oud = await caches.match(sleutel); if (!oud) return haal(); if (Date.now() < hapert) return oud;
    const stop = new AbortController(), r = await Promise.race([haal({ signal: stop.signal }).catch(() => null), new Promise(k => setTimeout(k, GEDULD))]); if (r && !druk(r)) return r;
    stop.abort(); hapert = Date.now() + 30000; return oud;
  })());
});
