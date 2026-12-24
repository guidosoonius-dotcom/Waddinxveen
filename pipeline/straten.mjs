// RUW=ruw node pipeline/straten.mjs — hoeveel verkeer er in elke straat rijdt, nu en vanaf 2030 -> RUW/geluid/straten.json (voor geluid.py en geluid.mjs)
// Alle autoritten vertrekken van echte adressen (geluid.py adressen) en gaan over het net van de maquette. Daarna schaalt een matrixkalibratie de ritten zo dat elk telpunt klopt:
// een rit die langs een telpunt komt krijgt de factor van dat telpunt, en de factoren worden bijgesteld tot het past. Zo klopt ook het verkeer in de straten ertussen.
import fs from 'fs'; import { Worker, isMainThread, parentPort, workerData } from 'worker_threads'; import { Net, AANNAMES, KEUZE, kans } from '../maquette/verkeer.js'; import { TEL } from './ijken.mjs';
const RUW = process.env.RUW || 'ruw', lees = f => JSON.parse(fs.readFileSync(f)), NETDATA = new URL('../maquette/data/wegennet.json', import.meta.url), m = AANNAMES.mijden, KERNEN = 4;
// extra telpunt: [straat, lijn, aantal in 2003], uit de Verkeersvisie 2006 (tabel 3.1). Waar er ook een nieuw cijfer is, scheelt 2003 daar weinig mee (hefbrug 10.100 om 10.500, Juliana van Stolberglaan 10.400 om 10.500)
const EXTRA = { esdoornlaan: ['Esdoornlaan', [440, 960, 640, 960], 11400] };
// vanaf 2030, met de Verlengde Bentwoudlaan: bij de hefbrug en de Noordkade de cijfers van de maquette zelf (Goudappel, zonder de wijk), elders de prognose van de provincie voor 2035 (RVMH 3.1, variant Y met hoge groei)
const LATER = { hefbrug: 10500, oranjelaan: 2500, noordkade_zuid: 2500, stolberglaan: 6600, zwijgerlaan: 2500, noordkade_noord: 4700, noordeinde_noord: 6100, noordeinde_zuid: 8400, wadde: 4100, beethovenlaan: 9400, chopinlaan: 8000, dreef: 8300, beijerincklaan: 14300, n207_noord: 14800, n207_zuid: 18700 };
// doorgaand verkeer, dat niet in de ritten van Waddinxveen zit: [poort, poort, ritten per dag] als beginwaarde (AANNAME); de kalibratie stelt het bij
const DOOR = [[4, 0, 3500], [4, 1, 500], [4, 2, 300], [4, 3, 700], [7, 0, 1200], [7, 1, 1500], [7, 2, 200], [7, 3, 1500], [5, 0, 800], [5, 3, 500]];

const kruist = (p, [a, b, c, d]) => { for (let i = 0; i + 3 < p.length; i += 2) { const [x, y, u, v] = p.slice(i, i + 4), s = (u1, v1, u2, v2, u3, v3) => Math.sign((u2 - u1) * (v3 - v1) - (v2 - v1) * (u3 - u1)); if (s(x, y, u, v, a, b) !== s(x, y, u, v, c, d) && s(a, b, c, d, x, y) !== s(a, b, c, d, u, v)) return true; } return false; };

if (!isMainThread) { // één kern: een deel van de bronnen
  const net = new Net(lees(NETDATA)), e = net.v[net.brug], N = net.k.length, Z = KEUZE.soorten, { deel, bron, bit } = workerData, mijn = bron.filter((_, i) => i % KERNEN === deel), door = deel === 0 ? DOOR.flatMap(([a, b, n]) => [[a, b, n / 2], [b, a, n / 2]]) : [];
  const sleutel = d => d.g >= 0 ? -1 - d.g : d.u; let maat = null; const M = new Int32Array(N); // maat: per bron, richting en bestemming de verhouding tussen de gekalibreerde en de eerste ritten
  const langs = (B, uit) => { uit[B.O[0]] = 0; for (let i = 1; i < B.n; i++) { const k = B.O[i]; uit[k] = uit[B.V[k]] | bit[B.W[k]]; } return uit; }; // per knoop: langs welke telpunten je er komt, als bits
  // loopt alle ritten langs. per(ritten, telpunten, bestemming, boom, brugboom of null, kant, nummer) wordt voor elke route aangeroepen; na(nummer van de bron) na elke bron
  const loop = (per, klaar, vergeet) => {
    const G = net.brugbomen(), mG = new Map(G.flat(2).map(B => [B, langs(B, new Int32Array(N))]));
    const boom = (B, r, z, doel, ritten, V) => { langs(B, M); doel.forEach((d, j) => { const t = r ? d.i : d.u, [t1, kant] = net.over(B, r, z, t), t0 = B.D[t]; if (t0 === Infinity && t1 === Infinity) return; const q = ritten * d.w / Z * (V?.get(sleutel(d)) ?? 1), p = kans(t0, t1, m), T = G[r][z][1 - kant];
      if (p < 1) per(q * (1 - p), M[t], t, B, null, 0, j); if (p > 0) per(q * p, M[kant ? e.b : e.a] | bit[net.brug] | mG.get(T)[t], t, B, T, kant ? e.b : e.a, j); }); };
    let nr = 0; const deur = (bomen, r, doel, ritten) => { const V = maat?.[nr]; bomen.forEach((B, z) => { boom(B, r, z, doel, ritten, V); klaar?.(B); }); klaar?.(null, nr, doel); nr++; };
    for (const [k, ritten] of mijn) { const { R, doel } = net.bron(k); R.forEach((S, r) => deur(S, r, doel, ritten / 2)); if (vergeet) net.cache.delete(k); }
    for (const [a, b, n] of door) deur(net.T.map(T => net.boom(net.poorten[a][2], net.uit, T)), 0, [{ u: net.poorten[b][1], w: 1 }], n);
  };
  const taak = {
    net: straks => { net.straks = straks; net.oever('geen'); },
    groepen: () => { const S = new Map(); loop((q, b) => S.set(b, (S.get(b) || 0) + q)); return [...S]; }, // ritten per combinatie van telpunten
    verdeel: factor => { const F = new Float64Array(net.v.length), A = new Float64Array(N), na = new Map(), f = new Map(factor), nieuw = []; let s = [], s0 = [];
      const duw = (A, B) => { for (let i = B.n - 1; i > 0; i--) { const k = B.O[i], q = A[k]; if (q) { F[B.W[k]] += q; A[B.V[k]] += q; } } A.fill(0); };
      loop((q, b, t, B, T, ga, j) => { const w = q * f.get(b); s[j] = (s[j] || 0) + w; s0[j] = (s0[j] || 0) + q; if (!T) { A[t] += w; return; } F[net.brug] += w; A[ga] += w; if (!na.has(T)) na.set(T, new Float64Array(N)); na.get(T)[t] += w; },
        (B, nr, doel) => { if (B) duw(A, B); else { nieuw[nr] = new Map(doel.map((d, j) => [sleutel(d), (maat?.[nr].get(sleutel(d)) ?? 1) * (s0[j] ? s[j] / s0[j] : 1)])); s = []; s0 = []; } }, true);
      for (const [B, A] of na) duw(A, B); maat = nieuw; return F; },
  };
  parentPort.on('message', ([wat, x]) => parentPort.postMessage(taak[wat](x)));
} else if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { bron, vorm } = lees(`${RUW}/geluid/adressen.json`), net = new Net(lees(NETDATA)), meet = { ...net.meet };
  for (const [id, [straat, lijn]] of Object.entries(EXTRA)) { meet[id] = Object.keys(vorm).map(Number).filter(i => net.v[i].n === straat && kruist(vorm[i], lijn)); if (!meet[id].length) throw Error('geen vak bij ' + id); }
  const nu = Object.fromEntries([...TEL.filter(t => t.id !== 'coenecoopbrug').map(t => [t.id, t.aantal]), ...Object.entries(EXTRA).map(([id, q]) => [id, q[2]])]), ids = Object.keys(nu), bit = new Int32Array(net.v.length); ids.forEach((id, i) => meet[id].forEach(v => bit[v] |= 1 << i));
  const W = Array.from({ length: KERNEN }, (_, deel) => new Worker(new URL(import.meta.url), { workerData: { deel, bron, bit } })), op = (F, id) => meet[id].reduce((s, i) => s + F[i], 0);
  const vraag = (...b) => Promise.all(W.map(w => new Promise((ok, fout) => { w.removeAllListeners(); w.once('message', ok); w.once('error', fout); w.postMessage(b); })));
  const kalibreer = async (kop, straks, doel) => {
    await vraag('net', straks); const S = new Map(); for (const L of await vraag('groepen')) for (const [b, q] of L) S.set(b, (S.get(b) || 0) + q);
    const G = [...S], f = ids.map(() => 1), maal = b => { let p = 1; for (let i = 0; i < ids.length; i++) if (b >> i & 1) p *= f[i]; return p; }, tel = i => G.reduce((s, [b, q]) => s + (b >> i & 1 ? q * maal(b) : 0), 0), eerst = ids.map((_, i) => tel(i));
    for (let t = 0; t < 400; t++) ids.forEach((id, i) => { if (doel[id]) f[i] = Math.min(12, Math.max(.2, f[i] * doel[id] / tel(i))); }); // om de beurt bijstellen tot alles past
    const F = (await vraag('verdeel', G.map(([b]) => [b, maal(b)]))).reduce((s, F) => { F.forEach((q, i) => s[i] += q); return s; }, new Float64Array(net.v.length));
    console.log('\n' + kop.padEnd(20), '  doel   eerst    past  factor', G.length, 'groepen'); ids.forEach((id, i) => console.log(' ', id.padEnd(18), String(doel[id] ?? '').padStart(6), String(Math.round(eerst[i])).padStart(7), String(Math.round(op(F, id))).padStart(7), f[i].toFixed(2).padStart(7))); return F;
  };
  const A = await kalibreer('nu', false, nu), B = await kalibreer('vanaf 2030', true, LATER);
  fs.writeFileSync(`${RUW}/geluid/straten.json`, JSON.stringify({ nu: [...A].map(Math.round), straks: [...B].map(Math.round), vorm })); W.forEach(w => w.terminate());
}
