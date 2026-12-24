// RUW=ruw node pipeline/kruispakket.mjs — maakt maquette/data/kruispunten.json: het verkeer op de hele kaart en op elk kruispunt, na straten.mjs. Voor maquette/gemeente.js
//   vak      de wegvakken op de plaat waar in een van de standen verkeer van betekenis rijdt (gemeente.py pak), met hun lijn. F geeft per stand de auto's per dag op die vakken, in tientallen
//   spits    per stand [ochtend, avond] de auto's per uur per beweging, van tak naar tak, in de volgorde van Bochten (kruispunten.js)
//   var      de varianten: het verschil met 'straks'. kies: het verkeer dat over één bepaalde weg rijdt (F en spits), en van waar naar waar het gaat (W, zie straten.mjs)
//   plannen  wat elk bouwplan aan verkeer brengt, op het net van nu (oud) en met de Bentwoudlaan (nieuw)
import fs from 'fs'; import { Worker, isMainThread, parentPort, workerData } from 'worker_threads'; import { Net, AANNAMES } from '../maquette/verkeer.js'; import { Bochten } from '../maquette/kruispunten.js'; import { POLDERWEG } from './polderweg.mjs';
const RUW = process.env.RUW || 'ruw', lees = f => JSON.parse(fs.readFileSync(f)), DATA = new URL('../maquette/data/', import.meta.url), hier = f => new URL(f, import.meta.url), [X0, Y0] = [103550, 450050], m = AANNAMES.mijden, NAAM = Object.fromEntries(lees(hier('kruispunten.json')).map(k => [k.id, k])); // namen komen vers uit kruispunten.json, het rekenwerk uit stromen.json
const S = lees(`${RUW}/gemeente/stromen.json`), { vorm } = lees(`${RUW}/gemeente/adressen.json`), net = new Net(lees(new URL('wegennet.json', DATA))), K = S.K, PER_WONING = 4.9, KERNEN = 4; // autoritten per woning per dag, met bezoek: gemiddeld in Waddinxveen (RVMH 5.0)
const NV = Object.keys(vorm).length, standen = [S.nu, S.straks, S.zonder, ...Object.values(S.straks.var)], wegen = lees(`${RUW}/gemeente/wegen.json`), vak = Object.keys(wegen).map(Number), tien = F => vak.map(i => Math.round(F[i] / 10)), heel = L => L.map(X => X.map(Math.round));
const min = (A, B) => A.map((q, i) => q - B[i]), los = (A, g) => { const R = []; A.forEach((q, i) => { if (Math.abs(q) >= g) R.push(i, Math.round(q)); }); return R; };

// ---- de takken in beeld: vanaf het kruispunt de weg terug, tot 400 meter of het volgende kruispunt. v: de wegvakken onderweg, elk met de afstand waar het begint en de richting waarin het verkeer naar het kruispunt rijdt. Links van die lijn rijdt het verkeer dat eraan komt (op een weg met twee richtingen)
const F = S.straks.F, F0 = S.zonder.F, nr = new Map(vak.map((v, i) => [v, i])), bezet = new Map(K.flatMap((k, j) => k.knopen.map(n => [n, j]))), rond = p => p.map(q => Math.round(q));
function tak(k, j, t) {
  const heen = ([i]) => { const e = net.v[i], in_ = k.knopen.includes(e.b); return e.r === 0 || (in_ ? e.r === 1 : e.r === 2); }, L = k.rand.filter(r => r[1] === t); let [i] = (L.filter(heen).length ? L.filter(heen) : L).sort((a, b) => F[b[0]] + F0[b[0]] - F[a[0]] - F0[a[0]])[0] || [-1]; if (i < 0) return null;
  const enkel = net.v[i].r !== 0; let n = k.knopen.includes(net.v[i].a) ? net.v[i].a : net.v[i].b, P = [], V = [], l = 0; const gezien = new Set();
  while (i >= 0 && l < 400) { gezien.add(i); const e = net.v[i]; let p = vorm[i]; if (nr.has(i)) V.push(nr.get(i), Math.round(l), e.a === n ? 1 : 0); if (e.a !== n) p = Array.from({ length: p.length / 2 }, (_, q) => p.slice(p.length - 2 * q - 2, p.length - 2 * q)).flat(); for (let q = P.length ? 2 : 0; q < p.length; q += 2) { if (P.length) l += Math.hypot(p[q] - P.at(-2), p[q + 1] - P.at(-1)); P.push(p[q], p[q + 1]); } n = e.a === n ? e.b : e.a; if (bezet.has(n) && bezet.get(n) !== j) break;
    let b = -1; net.v.forEach((q, x) => { if (x < NV && !gezien.has(x) && !net.dicht.includes(x) && (q.b === n && q.r !== 2 || q.a === n && q.r !== 1) && (b < 0 || F[x] + F0[x] > F[b] + F0[b])) b = x; }); i = b; if (b >= 0 && F[b] + F0[b] < 200) break; }
  // dunner: punten weg die minder dan een meter van de lijn liggen
  const dun = (a, b) => { let g = 0, w = -1; for (let q = a + 1; q < b; q++) { const [x, y, u, v, r, s] = [P[2 * a], P[2 * a + 1], P[2 * b], P[2 * b + 1], P[2 * q], P[2 * q + 1]], d = Math.abs((u - x) * (s - y) - (v - y) * (r - x)) / (Math.hypot(u - x, v - y) || 1); if (d > g) { g = d; w = q; } } return g > 1 ? [...dun(a, w), ...dun(w, b)] : [a]; }, ix = [...dun(0, P.length / 2 - 1), P.length / 2 - 1];
  return { p: ix.flatMap(q => [Math.round(P[2 * q] * 2) / 2, Math.round(P[2 * q + 1] * 2) / 2]), ...(enkel && { enkel: 1 }), v: V };
}

// ---- bouwplannen, verdeeld over de kernen
const L = lees(hier('plannen.json')); if (!isMainThread) {
  const bocht = new Bochten(net, K); parentPort.postMessage(L.map(({ plek: [x, y], straat, won, werk = 0, ...q }, i) => { if (i % KERNEN !== workerData) return null;
    const knoop = net.knoopBij(x - X0, y - Y0, straat), eff = {}; for (const [k, straks] of [['oud', false], ['nieuw', true]]) { net.straks = straks; net.oever('geen'); const woon = won * PER_WONING, R = net.verdeel([{ knoop, ritten: woon + werk }], m); eff[k] = [los(vak.map(i => R.F[i]), 8), ...bocht.tel([{ knoop, woon, werk }], m).map(X => los(X, .7))]; }
    return { ...q, won, ...(werk && { werk }), x: Math.round(x - X0), y: Math.round(y - Y0), knoop, ...eff }; }));
} else {
  const uit = { K: K.map((k, j) => ({ ...k, ...Object.fromEntries(['naam', 'kort', 'niet', 'grof'].filter(q => NAAM[k.id][q]).map(q => [q, NAAM[k.id][q]])), takken: k.takken.map((t, i) => [NAAM[k.id].takken[i][0], ...t.slice(1)]), armen: k.takken.map((_, t) => tak(k, j, t)) })), vak, lijn: vak.map(i => wegen[i].map(p => p.map(q => Math.round(q * 2) / 2))), polder: POLDERWEG.lijn, F: Object.fromEntries(['nu', 'straks', 'zonder'].map(k => [k, tien(S[k].F)])), spits: Object.fromEntries(['nu', 'straks', 'zonder'].map(k => [k, heel(S[k].spits)])), var: {}, kies: {}, plannen: [] };
  for (const [k, v] of Object.entries(S.straks.var)) if (k !== 'geen') uit.var[k] = { F: min(tien(v.F), uit.F.straks), spits: heel(v.spits).map((X, t) => min(X, uit.spits.straks[t])), ...(v.weg && { weg: v.weg }), ...(v.oever && { oever: v.oever }) };
  for (const s of ['nu', 'straks', 'zonder']) for (const [id, q] of Object.entries(S[s].kies)) (uit.kies[id] ??= {})[s] = { F: tien(q.F), W: q.W, spits: heel(q.spits) };
  const D = await Promise.all(Array.from({ length: KERNEN }, (_, k) => new Promise((ok, fout) => { const w = new Worker(new URL(import.meta.url), { workerData: k }); w.once('message', ok); w.once('error', fout); }))); uit.plannen = L.map((_, i) => D[i % KERNEN][i]); uit.perWoning = PER_WONING;
  const s = JSON.stringify(uit); fs.writeFileSync(new URL('kruispunten.json', DATA), s); console.log('kruispunten.json', (s.length / 1e3).toFixed(0), 'kB |', K.length, 'kruispunten,', vak.length, 'vakken |', Object.entries(uit).map(([k, v]) => k + ' ' + (JSON.stringify(v).length / 1e3).toFixed(0)).join(', '));
}
