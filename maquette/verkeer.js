// Verkeer: routes over het echte wegennet (NWB) en de wachtrij bij de hefbrug.
// Alles hier is rekenwerk zonder beeld, zodat het los te toetsen is (zie pipeline/toets-verkeer.mjs).

export const BRUG_NU = 15900;          // motorvoertuigen per etmaal zonder de wijk, referentie in het verkeersmodel van de provincie (2026, vermoedelijk voor 2040)
export const AANNAMES = {              // startwaarden; elk schuifje in de maquette verandert deze
  // ritten en functies samen geven precies de prognose van Goudappel (27 oktober 2025, in de raadsmemo van 4 december 2026): 9.500 per etmaal bij 1.500 woningen, 11.900 bij 2.150
  ritten: 3.7,                         // autoritten per woning per etmaal
  functies: 3950,                      // ritten per etmaal van en naar scholen, zorg en werk in de wijk, als die af is
  mijden: 2,                           // minuten die mensen willen omrijden om de brug te mijden
  spits: 8.5,                          // % van het etmaal in het drukste uur
  richting: 55,                        // % in de drukste richting
  afrij: 1450,                         // voertuigen per uur per richting die na opening wegrijden
  dicht: 5,                            // minuten dat de weg dicht is per opening
};

export const BEDRIJF_NU = 2700;        // ritten van en naar het gebied zoals het nu is (Goudappel)
export const TOTAAL_PLAN = 1544;       // woningen in de proefverkaveling van het stedenbouwkundig plan, november 2026

// Verkeersvraag bij een aantal woningen: per kamer de nieuwe ritten en de ritten van bedrijven die vertrekken.
export function vraag(kamers, won, a) {
  let cum = 0; const deel = kamers.map(k => { const f = Math.max(0, Math.min(1, (won - cum) / k.won)); cum += k.won; return f; }), vz = kamers.map((k, i) => k.vz * deel[i]), S = vz.reduce((s, v) => s + v, 0) || 1, B = kamers.reduce((s, k) => s + k.bedrijf, 0), F = a.functies * Math.min(1, won / 1500);
  return { nieuw: kamers.map((k, i) => ({ knoop: k.knoop, ritten: k.won * deel[i] * Math.max(1, won / cum) * a.ritten + F * vz[i] / S })), weg: kamers.map((k, i) => ({ knoop: k.knoopNu, ritten: BEDRIJF_NU * k.bedrijf / B * Math.min(1, deel[i] * 12) })) };
}

// Extra verbinding over de Gouwe. Kosten in miljoenen euro's: [midden, laag, hoog].
export const OEVERS = {
  geen: { naam: 'Geen', prijs: 'zoals nu', plek: 'geen', brug: 0 },
  brug: { naam: 'Brug Noordkade', prijs: '± €40 miljoen', plek: 'noordkade', brug: 0, kosten: [40] },                       // Omroep West (2022): een nieuwe brug bij Boskoop kost al snel circa 40 miljoen
  tunnel: { naam: 'Korte tunnel Noordkade', prijs: '± €70 miljoen', plek: 'noordkade', brug: 0, kosten: [68, 51, 85] },     // aquaduct Gnephoek, Alphen (2026): 63 miljoen plus minstens 5, bandbreedte 25%
  bos: { naam: 'Tunnel Gouwebos', prijs: '€774 miljoen', plek: 'bos', brug: -800, trekt: 7300, kosten: [774, 580, 1083] },  // provincie Zuid-Holland, EB-25014257 (2026), excl. btw: hefbrug van 15.900 naar 15.100, inclusief vrachtverbod en lagere snelheid
  hefbrug: { naam: 'Tunnel bij de hefbrug', prijs: '€70 tot 320 miljoen', plek: 'geen', brug: 0, vrij: true, kosten: [null, 70, 320] },  // GEEN raming: tussen aquaduct Gnephoek (open polder) en de tunnel door Broek in Waterland (door een dorp, quickscan 2026)
};
export const GEEN_RIJ = { uur: 0, per: [], n: 0, herstel: 0, staart: 0, over: () => 0, verlies: 0 };

export class Net {
  constructor(d) {
    this.k = d.knopen; this.poorten = d.poorten; this.namen = d.namen; this.brug = d.brug; this.wijk = d.wijk;
    this.scc = new Set(d.scc);
    this.v = d.vakken.map(([a, b, t, r, n, p]) => ({ a, b, t: t / 60, r, n: d.namen[n], p }));
    this.extra = -1; this.bouw(); this.oever('geen');
  }
  bouw() {                             // uit[k] = [knoop, vak, minuten], in[k] = omgekeerd
    const N = this.k.length; this.uit = Array.from({ length: N }, () => []); this.in = Array.from({ length: N }, () => []);
    this.v.forEach((e, i) => {
      if (e.uit) return;
      if (e.r !== 2) { this.uit[e.a].push([e.b, i, e.t]); this.in[e.b].push([e.a, i, e.t]); }
      if (e.r !== 1) { this.uit[e.b].push([e.a, i, e.t]); this.in[e.a].push([e.b, i, e.t]); }
    });
  }
  knoopBij(x, y, naam) {
    let m = 1e18, b = -1; const ok = naam && new Set(this.v.flatMap(e => e.n === naam ? [e.a, e.b] : []));
    this.k.forEach(([u, w], i) => { if (!this.scc.has(i) || (ok && !ok.has(i))) return; const q = (u - x) ** 2 + (w - y) ** 2; if (q < m) { m = q; b = i; } });
    return b;
  }
  vakErbij([x, y, m], [u, w, n], km, naam, zichtbaar) {
    const a = this.knoopBij(x, y, m), b = this.knoopBij(u, w, n), [p, q] = [this.k[a], this.k[b]];
    return this.v.push({ a, b, t: Math.hypot(p[0] - q[0], p[1] - q[1]) / 1000 / km * 60 + .25, r: 0, n: naam, p: zichtbaar && [...p, ...q], uit: true }) - 1;
  }
  oever(plek) {                        // extra verbinding over de Gouwe: 'geen', 'noordkade' of 'bos'
    this.extras ??= {
      noordkade: this.vakErbij([1640, 1640, 'Noordkade'], [1700, 1660, 'Henegouwerweg'], 40, 'Nieuwe verbinding', true),
      bos: this.vakErbij([127, 2964, 'Noordeinde'], [1660, 2890, 'Gouwedreef'], 60, 'Tunnel Gouwebos', false),  // westkant geschat: de Verlengde Bentwoudlaan staat nog niet in het NWB
    };
    for (const k in this.extras) this.v[this.extras[k]].uit = k !== plek;
    this.extra = this.extras[plek] ?? -1; this.bouw(); this.caches ??= {}; this.cache = this.caches[plek] ??= new Map();
  }
  // kortste paden vanaf s; zonder = vakken die dicht zijn
  dijkstra(s, buren, zonder) {
    const N = this.k.length, D = new Float64Array(N).fill(Infinity), V = new Int32Array(N).fill(-1), W = new Int32Array(N).fill(-1), H = [[0, s]]; D[s] = 0;
    const op = x => { let i = H.push(x) - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= x[0]) break; H[i] = H[p]; i = p; } H[i] = x; };
    const af = () => { const t = H[0], x = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= x[0]) break; H[i] = H[c]; i = c; } H[i] = x; } return t; };
    while (H.length) { const [d, u] = af(); if (d > D[u]) continue; for (const [v, e, t] of buren[u]) { if (zonder.has(e)) continue; const n = d + t; if (n < D[v]) { D[v] = n; V[v] = u; W[v] = e; op([n, v]); } } }
    return { D, V, W };
  }
  pad(R, t) { const L = []; let g = 0; while (R.V[t] >= 0 && g++ < 5000) { L.push(R.W[t]); t = R.V[t]; } return L; }
  // alle routes vanaf een plek naar de poorten, met en zonder hefbrug
  routes(s) {
    if (this.cache.has(s)) return this.cache.get(s);
    const B = new Set([this.brug]), leeg = new Set(), u0 = this.dijkstra(s, this.uit, leeg), u1 = this.dijkstra(s, this.uit, B), i0 = this.dijkstra(s, this.in, leeg), i1 = this.dijkstra(s, this.in, B);
    const L = []; this.poorten.forEach(([naam, uit, inn, w], g) => { for (const [A, C, t] of [[u0, u1, uit], [i0, i1, inn]]) L.push({ g, naam, w: w / 2, heen: A === u0, t0: A.D[t], t1: C.D[t], p0: this.pad(A, t), p1: isFinite(C.D[t]) ? this.pad(C, t) : null }); });
    this.cache.set(s, L); return L;
  }
  // verdeelt ritten vanaf bronnen [{knoop, ritten}] over het net -> ritten per vak, en het deel over de hefbrug
  verdeel(bronnen, mijden) {
    const F = new Float64Array(this.v.length); let brug = 0, tot = 0;
    for (const { knoop, ritten } of bronnen) {
      if (!ritten) continue; tot += ritten;
      for (const r of this.routes(knoop)) {
        if (!isFinite(r.t0)) continue; const over = r.p0.includes(this.brug), q = ritten * r.w;
        // keuze tussen route met en zonder brug: logit op reistijd plus het 'mijden'-gewicht
        const p = !over ? 0 : r.p1 ? 1 / (1 + Math.exp((r.t0 + mijden - r.t1) / 1.2)) : 1;
        if (over) { for (const e of r.p0) F[e] += q * p; brug += q * p; if (p < 1) for (const e of r.p1) F[e] += q * (1 - p); }
        else for (const e of r.p0) F[e] += q;
      }
    }
    return { F, brug, tot };
  }
}

// Wachtrij bij één opening in de spits (deterministische wachtrij, per richting)
export function wachtrij(etmaal, a) {
  const uur = etmaal * a.spits / 100, r = [uur * a.richting / 100, uur * (1 - a.richting / 100)];
  const per = r.map(q => { const vast = q >= a.afrij * .985, leeg = vast ? Infinity : q * a.dicht / (a.afrij - q); return { q, n: q * a.dicht / 60, leeg, staart: vast ? Infinity : q * (a.dicht + leeg) / 60 * 7.5 }; });
  const over = t => per.reduce((s, p) => s + (t <= a.dicht ? p.q * t / 60 : Math.max(0, p.n - (a.afrij - p.q) * (t - a.dicht) / 60)), 0);
  return { uur, per, n: per[0].n + per[1].n, herstel: Math.max(per[0].leeg, per[1].leeg), staart: Math.max(per[0].staart, per[1].staart), over,
    verlies: per.reduce((s, p) => s + (isFinite(p.leeg) ? p.n * (a.dicht + p.leeg) / 2 / 60 : NaN), 0) };
}
