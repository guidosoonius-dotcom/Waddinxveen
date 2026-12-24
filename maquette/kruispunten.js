// Kruispunten in de spits: hoeveel auto's er linksaf, rechtdoor en rechtsaf gaan, hoe vol het kruispunt dan zit en hoe lang je wacht.
// Alles hier is rekenwerk zonder beeld, zodat het los te toetsen is (zie pipeline/toets-kruispunten.mjs).

// Welk deel van de ritten van een etmaal in het drukste uur valt: [ochtend, avond] per soort rit, eerst van huis of werk weg en dan ernaartoe.
// woon: CROW 256, 8% in de ochtend en 9% in de avond. werk (ook winkels en scholen) en door (doorgaand verkeer, beide kanten even druk): AANNAME, een mengsel van werkverkeer (CROW 256) en bezoek.
// Hoeveel er van huis weg gaat (68% in de ochtend, 37% in de avond) ligt tussen CROW 256 voor een woonwijk (89 en 20%) en het MER van de N207 Zuid: daar is de drukste richting op de Beijerincklaan en de N207
// in de spits zo'n 5% van het etmaal (I/C 0,72 en 0,78 bij plaats voor 1.700 auto's per uur), hier 5,5%
const deel = (o, uitO, a, uitA) => [[o * uitO * 2, a * uitA * 2], [o * (1 - uitO) * 2, a * (1 - uitA) * 2]];
export const SPITS = { woon: deel(.08, .68, .09, .37), werk: deel(.06, .28, .095, .65), door: deel(.074, .5, .093, .5) };
export const PAE = 1.08;               // vrachtauto's tellen voor twee: zo'n 5% vrachtverkeer
const FIETS = .9;                      // tak van een rotonde waar fietsers met voorrang oversteken: AANNAME
const UIT = .4;                        // hoeveel je op een rotonde merkt van wie er vlak voor je af gaat: .4 bij zo'n 15 meter tussen afrit en oprit (Bovy)
const VERLIES = 3.5, VOL = .9;         // lichten: seconden die per groene fase verloren gaan, en hoe vol een groene fase mag zitten
// kritisch hiaat en volgtijd in seconden (Highway Capacity Manual 2000): linksaf van de hoofdweg, en vanuit de zijweg rechtsaf, rechtdoor en linksaf
const GAT = { af: [4.1, 2.2], r: [6.2, 3.3], d: [6.5, 4], l: [7.1, 3.5] };

// gemiddelde wachttijd in seconden bij q voertuigen en plaats voor c voertuigen in een druk uur
export const wacht = (q, c) => { const x = q / c; return 3600 / c + 900 * (x - 1 + Math.sqrt((x - 1) ** 2 + 8 * x / c)); };

// Een kruispunt uit data/kruispunten.json heeft takken met de klok mee. Van tak i ga je rechtsaf naar i - 1 en linksaf naar i + 1; rechtdoor is bij vier takken i + 2
const naar = { r: (i, n) => (i + n - 1) % n, l: (i, n) => (i + 1) % n, d: (i, n) => (i + 2) % n };
const som = L => L.reduce((s, x) => s + x, 0);
// Kruisen twee bewegingen elkaar, of komen ze op dezelfde tak uit? Rij rond: per tak eerst wie aankomt, dan wie weggaat
const botst = ([i, j], [k, l]) => { if (i === k) return false; if (j === l) return true; const a = Math.min(2 * i, 2 * j + 1), b = Math.max(2 * i, 2 * j + 1), in_ = p => p > a && p < b; return in_(2 * k) !== in_(2 * l + 1); };

function rotonde(K, Q) { // Bovy: hoe meer er langs je rijdt, hoe minder je erbij kunt. Twee stroken op de rotonde hinderen minder (.7) en twee stroken ernaartoe geven anderhalf keer zoveel plaats (1/.65)
  const n = K.takken.length; return K.takken.map(([, , s], i) => {
    let ring = 0; Q.forEach((R, j) => R.forEach((q, k) => { const tot = (j - k + n) % n || n, hier = (j - i + n) % n; if (hier && hier < tot) ring += q; }));
    const q = som(Q[i]), af = som(Q.map(R => R[i])), twee = s === '2', c = Math.max(90, (1500 - 8 / 9 * ((K.ring === 2 ? .7 : 1) * ring + (K.ring === 2 ? .4 : UIT) * af)) / (twee ? .65 : 1) * (K.fiets === 1 || K.fiets?.includes(i) ? FIETS : 1)); return { q, c, vol: q / c, wacht: wacht(q, c) };
  });
}

function voorrang(K, Q) { // wie van opzij komt, wacht op een gat in de stroom
  const n = K.takken.length, [A, B] = K.hoofd, hoofd = i => i === A || i === B, M = []; Q.forEach((R, i) => R.forEach((q, j) => { if (i !== j) M.push({ i, j, q }); }));
  const vlot = M.filter(m => hoofd(m.i) && hoofd(m.j)); for (const m of M) m.rang = hoofd(m.i) ? hoofd(m.j) || !vlot.some(v => botst([m.i, m.j], [v.i, v.j])) ? 1 : 2 : 3;
  const past = (stroom, [tc, tf]) => stroom < 1 ? 3600 / tf : stroom * Math.exp(-stroom * tc / 3600) / (1 - Math.exp(-stroom * tf / 3600));
  for (const m of M) if (m.rang === 2) { m.c = past(som(vlot.filter(v => botst([m.i, m.j], [v.i, v.j])).map(v => v.q)), GAT.af); m.vrij = Math.max(.05, 1 - m.q / m.c); }
  for (const m of M) if (m.rang === 3) { const over = M.filter(v => v.rang < 3 && botst([m.i, m.j], [v.i, v.j])), in_ = M.filter(v => v.rang < 3 && v.j === m.i), kant = m.j === naar.r(m.i, n) ? 'r' : m.j === naar.l(m.i, n) ? 'l' : 'd', tegen = M.filter(v => v.rang === 3 && v.i !== m.i && kant === 'l' && botst([m.i, m.j], [v.i, v.j]));
    m.c = past(som(over.map(v => v.q)) + .5 * som(in_.map(v => v.q)) + .5 * som(tegen.map(v => v.q)), n === 3 && kant === 'l' ? [6.4, 3.5] : GAT[kant]) * over.filter(v => v.rang === 2).reduce((s, v) => s * v.vrij, 1); m.c = Math.max(20, m.c); }
  return K.takken.map((_, i) => { const L = M.filter(m => m.i === i), q = som(L.map(m => m.q)); if (hoofd(i)) { const af = L.filter(m => m.rang === 2 && m.q), t = som(af.map(m => m.q * wacht(m.q, m.c))); return { q, c: 1800, vol: Math.max(q / 1800, ...af.map(m => m.q / m.c)), wacht: q ? t / q : 0, links: af.length ? Math.max(...af.map(m => wacht(m.q, m.c))) : 0 }; }
    const c = q ? q / som(L.map(m => m.q / m.c)) : 1800; return { q, c, vol: q / c, wacht: q ? wacht(q, c) : 0, zij: true }; });
}

// Lichten: rijstroken die elkaar kruisen krijgen om de beurt groen. De zwaarste combinatie bepaalt hoe lang een rondje duurt (Webster; CROW-handboek verkeerslichtenregelingen)
function stroken(K) { // per rijstrook de tak en waar je heen mag, en alle groepen van rijstroken die elkaar allemaal in de weg zitten
  if (K.stroken) return K.stroken; const n = K.takken.length, L = K.takken.flatMap(([, , s], i) => s.split(' ').filter(Boolean).map(w => ({ i, w, naar: [...w].map(c => naar[c](i, n)) })));
  const deelt = (a, b) => K.deel && a.w.includes('l') && b.i === naar.d(a.i, n), fout = (a, b) => a.naar.some((j, x) => b.naar.some((l, y) => botst([a.i, j], [b.i, l]) && !(a.w[x] === 'l' && deelt(a, b)) && !(b.w[y] === 'l' && deelt(b, a)))); // deel: linksaf wacht op een gat in het tegemoetkomende verkeer
  const G = []; for (let m = 1; m < 1 << L.length; m++) { const S = L.filter((_, i) => m >> i & 1); if (S.every((a, x) => S.every((b, y) => x === y || fout(a, b)))) G.push(m); }
  return K.stroken = { L, G: G.filter(m => !G.some(g => g !== m && (g & m) === m)) };
}
function lichten(K, Q) {
  const { L, G } = stroken(K), n = K.takken.length, q = L.map(() => 0), y = i => q[i] / (L[i].w.length > 1 ? L[i].w.includes('l') && K.deel ? 1500 : 1750 : L[i].w === 'd' ? 1900 : 1700);
  K.takken.forEach((_, i) => { const mijn = L.map((s, k) => s.i === i ? k : -1).filter(k => k >= 0); if (!mijn.length) return; const eis = Q[i].map((v, j) => ({ v, k: mijn.filter(k => L[k].naar.includes(j)) })).filter(e => e.v > 0).map(e => ({ ...e, k: e.k.length ? e.k : mijn })).sort((a, b) => a.k.length - b.k.length);
    for (let t = 0; t < 20; t++) for (const e of eis) { const s = e.v / 20; let b = e.k[0]; for (const k of e.k) if (y(k) < y(b)) b = k; q[b] += s; } }); // wie kan kiezen, neemt de rustigste strook
  let ronde = 0, Y = 0, verlies = VERLIES * 2, belast = 0; for (const m of G) { let s = 0, f = 0; L.forEach((_, i) => { if (m >> i & 1) { s += y(i); f++; } }); const t = f * VERLIES, r = s >= VOL * .995 ? 999 : t / (1 - s / VOL); if (r > ronde) { ronde = r; Y = s; verlies = t; } belast = Math.max(belast, s / (VOL * (1 - t / 120))); }
  const C = Math.min(120, Math.max(40, ronde)), x = Math.max(.35, Y / (1 - verlies / C)); // elke strook krijgt zoveel groen dat ze allemaal even vol zitten
  const S = L.map((s, i) => { const u = Math.min(.9, Math.max(6 / C, y(i) / x)), c = u * q[i] / Math.max(1e-6, y(i)) || 300, v = q[i] / c; return { i: s.i, q: q[i], c, vol: v, wacht: C * (1 - u) ** 2 / 2 / (1 - Math.min(v, 1) * u) + 900 * (v - 1 + Math.sqrt((v - 1) ** 2 + 4 * v / c)) }; });
  const uit = K.takken.map((_, i) => { const m = S.filter(s => s.i === i), t = som(m.map(s => s.q)); return { q: t, c: som(m.map(s => s.c)), vol: Math.max(0, ...m.map(s => s.vol)), wacht: t ? som(m.map(s => s.q * s.wacht)) / t : 0 }; }); uit.ronde = ronde; uit.belast = belast; uit.n = n; return uit;
}

export const SOORT = { rotonde, voorrang, lichten };
export const KLASSEN = [['vlot', 'Goed doorrijden'], ['druk', 'Druk'], ['vast', 'Loopt vast']];
// Vast: er komen meer auto's dan erdoor passen (bij lichten: ook niet met rondjes van twee minuten). De rij groeit dan de hele spits door.
// Druk: je wacht lang, vanaf niveau D van de Highway Capacity Manual. Met lichten telt het gemiddelde van iedereen (35 seconden), anders de tak waar je het langst wacht (25 seconden)
const GRENS = { lichten: 35, anders: 25 }, trap = (w, v, g) => v >= 1 ? 2 : w >= g ? 1 : 0;
// K: het kruispunt, Q: auto's per uur van tak i naar tak j. Geeft per tak de drukte en de wachttijd, en een oordeel over het geheel
export function beoordeel(K, Q, straks = false) {
  if (straks && K.straks) K = K.later ??= { ...K, ...K.straks }; const soort = K.soort, T = SOORT[soort](soort === 'rotonde' && K.takken.some(t => t[2].length > 1) ? { ...K, takken: K.takken.map(t => [t[0], t[1], '1']) } : K, Q.map(R => R.map(q => q * PAE))), q = som(T.map(t => t.q));
  const gem = q ? som(T.map(t => t.q * t.wacht)) / q : 0, kl = soort === 'lichten' ? T.map(() => trap(gem, T.belast, GRENS.lichten)) : T.map(t => t.q < 15 ? 0 : trap(t.links ?? t.wacht, t.vol, GRENS.anders));
  T.forEach((t, i) => { t.q /= PAE; t.c /= PAE; t.klasse = kl[i]; }); const druk = T.reduce((m, t, i) => t.q >= 15 && (t.wacht > (T[m]?.wacht ?? -1) || m < 0) ? i : m, -1); // druk: de tak waar je het langst wacht
  return { soort, takken: T, q: q / PAE, wacht: gem, langst: druk < 0 ? 0 : T[druk].wacht, druk, klasse: Math.max(...kl), vol: soort === 'lichten' ? T.belast : Math.max(...T.map(t => t.vol)), ronde: T.ronde };
}

// Haalt uit de routes van een Net (verkeer.js) hoeveel verkeer er van elke tak naar elke andere tak gaat.
// K: uit data/kruispunten.json, met per kruispunt de knopen van het net die erbij horen en de wegvakken waar je erop en eraf rijdt: rand [[vak, tak], ...]
export class Bochten {
  constructor(net, K) {
    this.net = net; this.K = K; this.bij = new Int16Array(net.k.length).fill(-1); this.begin = []; this.n = 0; this.rand = []; this.tak = new Map();
    K.forEach((q, j) => { this.begin.push(this.n); this.n += q.takken.length ** 2; for (const k of q.knopen) this.bij[k] = j; });
    K.forEach((q, j) => { for (const [vak, tak] of q.rand) { const e = net.v[vak]; for (const [u, w] of [[e.a, e.b], [e.b, e.a]]) if (this.bij[u] === j && this.bij[w] !== j) { this.rand.push([u, w, vak, j, tak]); this.tak.set(vak * net.k.length + u, tak); } } });
  }
  // op welke tak je binnenkwam als je in knoop k van kruispunt j bent, langs boom B. -1: hier begon de rit
  vandaan(B, k, j, brug) { for (let g = 0; g < 60; g++) { const p = B.V[k]; if (p < 0) return brug ? this.tak.get(this.net.brug * this.net.k.length + k) ?? -1 : -1; if (this.bij[p] !== j) return this.tak.get(B.W[k] * this.net.k.length + k) ?? -1; k = p; } return -1; }
  // loopt een boom langs met in A de opgetelde stroom per knoop: per(plek, stroom). r = 1: het verkeer rijdt de andere kant op, naar de wortel toe. op: wat er aan elke kant de hefbrug op gaat
  boom(A, B, r, brug, op, per) {
    const uit = (j, van, tak, q) => { if (van >= 0 && van !== tak && q) { const n = this.K[j].takken.length; per(this.begin[j] + (r ? tak * n + van : van * n + tak), q); } };
    for (const [u, w, vak, j, tak] of this.rand) if (B.V[w] === u && B.W[w] === vak && A[w]) uit(j, this.vandaan(B, u, j, brug), tak, A[w]);
    if (op) { const e = this.net.v[this.net.brug]; [e.a, e.b].forEach((k, kant) => { const j = this.bij[k]; if (op[kant] && j >= 0) uit(j, this.vandaan(B, k, j, false), this.tak.get(this.net.brug * this.net.k.length + k) ?? -1, op[kant]); }); }
  }
  // bronnen: [{knoop, woon, werk}] in ritten per etmaal -> auto's per uur in de ochtend- en avondspits, per beweging. mee(bestemming): welk deel meetelt
  tel(bronnen, mijden) {
    const net = this.net, N = net.k.length, G = net.brugbomen(), na = new Map(), A = new Float64Array(N), uit = [new Float64Array(this.n), new Float64Array(this.n)];
    const duw = (A, B) => { for (let i = B.n - 1; i > 0; i--) { const k = B.O[i], q = A[k]; if (q) A[B.V[k]] += q; } };
    for (const b of bronnen) { const tot = b.woon + b.werk; if (!(tot > 0)) continue; const f = [0, 1].map(r => [0, 1].map(s => (b.woon * SPITS.woon[r][s] + b.werk * SPITS.werk[r][s]) / tot)); let nu = null, rr = 0, op = [0, 0];
      const klaar = () => { op.forEach((q, kant) => { const e = net.v[net.brug]; A[kant ? e.b : e.a] += q; }); duw(A, nu); this.boom(A, nu, rr, false, op, (p, q) => { uit[0][p] += q * f[rr][0]; uit[1][p] += q * f[rr][1]; }); A.fill(0); op = [0, 0]; };
      net.ritten({ knoop: b.knoop, ritten: tot }, mijden, (q, r, z, d, kant, B) => { if (nu !== B) { if (nu) klaar(); nu = B; rr = r; } const t = r ? d.i : d.u; if (kant < 0) { A[t] += q; return; } op[kant] += q; const T = G[r][z][1 - kant]; let X = na.get(T); if (!X) na.set(T, X = [r, new Float64Array(N), new Float64Array(N)]); X[1][t] += q * f[r][0]; X[2][t] += q * f[r][1]; }); if (nu) klaar(); }
    for (const [T, [r, ...X]] of na) X.forEach((A, s) => { duw(A, T); this.boom(A, T, r, true, null, (p, q) => { uit[s][p] += q; }); }); return uit;
  }
  // de stromen van kruispunt j als tabel: van tak i naar tak k
  tabel(F, j) { const n = this.K[j].takken.length, b = this.begin[j]; return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, k) => Math.max(0, F[b + i * n + k]))); }
}
