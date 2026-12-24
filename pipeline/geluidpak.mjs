// RUW=ruw node pipeline/geluidpak.mjs — kiest per punt de wegen die ertoe doen en pakt alles in voor de browser -> maquette/data/geluid.json (na geluid.mjs)
import fs from 'fs'; import { gzipSync } from 'zlib'; import { lees, RUW, DATA, vakken } from './geluid.mjs'; import { varianten } from './geluidvarianten.mjs'; import { emissie, verschil, WEEKDAG, ECHT30 } from '../maquette/geluidmodel.js';
const G = lees(RUW + '/rooster.json'), ST = lees(RUW + '/straten.json'), N = lees(new URL('wegennet.json', DATA)), P = lees(new URL('plan.json', DATA)), D = lees(new URL('dorp.json', DATA)), VK = vakken(G.seg, ST, N), n = N.vakken.length + 3;
const uit = naam => { const b = fs.readFileSync(`${RUW}/uit-${naam}.bin`), stuk = (A, o, m) => new A(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + m * A.BYTES_PER_ELEMENT)), [p, m] = stuk(Uint32Array, 0, 2), c = stuk(Uint16Array, 8, p), beg = new Uint32Array(p + 1); c.forEach((q, i) => beg[i + 1] = beg[i] + q); return { n: p, beg, V: stuk(Uint16Array, 8 + 2 * p, m), A: stuk(Float32Array, 8 + 2 * p + 2 * m, m) }; };
// het verkeer in elke variant (nu, vanaf 2030 en met de wijk erbij). De helling bij de hefbrug volgt de brug
const Q = varianten(N, P, D, ST).map(F => { const q = new Float64Array(n); F.forEach((z, i) => { if (i < n) q[i] = z; }); q[n - 1] = q[N.brug]; return q; });

// ---- wegvakken, met de factoren van een andere snelheid of een stil wegdek
const ids = [...VK.keys()].sort((a, b) => a - b), nr = new Map(ids.map((i, k) => [i, k])), W = ids.map(i => VK.get(i)), som = E => E.reduce((s, e) => s + e, 0), dek = g => g ? 'asfalt' : 'klinkers';
const factor = (q, v2, d2, s2) => { let a = 0, b = 0; for (const [l, v, g] of q.S) { a += l * som(emissie(v2(v), d2(v, dek(g)), s2)); b += l * som(emissie(v, dek(g), q.soort)); } return a / b; }, zelfde = v => v, wd = (v, d) => d;
const vak = { id: ids, nu: W.map(q => q.nu), straks: W.map(q => q.straks), prov: W.map(q => +!!q.prov), v: W.map(q => Math.round(q.v)),
  wijk: W.map(q => factor(q, zelfde, wd, 'straat')),                                           // een auto van een bewoner ten opzichte van het gemiddelde verkeer op die weg
  dertig: W.map(q => q.prov ? 1 : factor(q, v => v === 50 ? ECHT30 : v, wd, q.soort)),            // 30 km/u waar je nu 50 mag, alleen op wegen van de gemeente
  stil: W.map(q => q.prov ? 1 : factor(q, zelfde, (v, d) => v >= 50 && d === 'asfalt' ? 'stil' : d, q.soort)) };
console.log(ids.length, 'wegvakken. 50 naar 30 km/u:', verschil([ECHT30, 'asfalt', 'hoofdweg'], [50, 'asfalt', 'hoofdweg']).toFixed(1), 'dB; stil asfalt bij 50 km/u:', verschil([50, 'stil', 'hoofdweg'], [50, 'asfalt', 'hoofdweg']).toFixed(1), 'dB; klinkers bij 30 km/u:', verschil([30, 'klinkers', 'straat'], [30, 'asfalt', 'straat']).toFixed(1), 'dB');

// ---- inpakken: per punt de wegen die samen (bijna) al het geluid brengen, in stappen van een kwart dB. Dat moet in elke variant kloppen, ook als een drukke weg dichtgaat
const QM = Q.map(q => q.map((z, i) => VK.has(i) ? Math.max(z, 1) : z)), wegen = (U, j) => { const L = []; for (let k = U.beg[j]; k < U.beg[j + 1]; k++) L.push([U.V[k], U.A[k]]); return L; };
const kies = (L, deel, max) => {
  const T = QM.map(q => { let t = 0; for (const [v, a] of L) t += a * q[v]; return t; }), S = T.map(() => 0), over = new Set(L), uit = [];
  while (uit.length < max && over.size) { let w = -1, m = deel; T.forEach((t, i) => { if (t && S[i] / t < m) { m = S[i] / t; w = i; } }); if (w < 0) break; let b, e = -1; for (const z of over) { const x = z[1] * QM[w][z[0]]; if (x > e) { e = x; b = z; } } over.delete(b); uit.push(b); QM.forEach((q, i) => S[i] += b[1] * q[b[0]]); } // telkens de sterkste weg erbij in de variant waar nog het meeste mist
  return uit.map(([v, a]) => [v, a * T[1] / S[1]]); };
const pak = LL => { const c = Uint8Array.from(LL, L => L.length), V = Uint16Array.from(LL.flatMap(L => L.map(q => nr.get(q[0])))), A = Uint8Array.from(LL.flatMap(L => L.map(q => Math.max(1, Math.min(255, Math.round((10 * Math.log10(q[1]) + 32) * 4)))))); return [c, V, A]; };
const lev = (U, j, q) => { let e = 0; for (let k = U.beg[j]; k < U.beg[j + 1]; k++) e += U.A[k] * q[U.V[k]]; return 10 * Math.log10(e * WEEKDAG + 1e-9); };

// woningen, scholen en zorg: de gevelpunten die in een van de varianten het hardst zijn
const gv = uit('gevel-voor'), gn = uit('gevel-na'), dicht = new Map(lees(RUW + '/uit-gevel-na.json').map((j, k) => [j, k])), punt = new Map(), huis = [];
for (const [x, y, s, J, sloop] of G.huis) { if (!J.length) continue; const K = new Set(); for (const q of Q) { K.add(J.reduce((a, b) => lev(gv, a, q) >= lev(gv, b, q) ? a : b)); if (dicht.has(J[0])) K.add(J.filter(j => dicht.has(j)).reduce((a, b) => lev(gn, dicht.get(a), q) >= lev(gn, dicht.get(b), q) ? a : b)); } huis.push([x, y, s, sloop, [...K].map(j => { if (!punt.has(j)) punt.set(j, punt.size); return punt.get(j); })]); }
const J = [...punt.keys()], [hc, hv, ha] = pak(J.map(j => kies(wegen(gv, j), .985, 14))), na = J.map((j, k) => dicht.has(j) ? k : -1).filter(k => k >= 0), [nc, nv, nA] = pak(na.map(k => kies(wegen(gn, dicht.get(J[k])), .985, 14)));
console.log(huis.length, 'adressen,', J.length, 'gevelpunten,', (hv.length / J.length).toFixed(1), 'wegen per punt;', na.length, 'punten bij het plan');

// voor de lucht: hoe ver de huizen van de wegas staan. Per wegvak de dichtste gevels waar die weg het hardst klinkt
const ver = new Map(), naarAs = ([x, y], i) => Math.min(...G.seg.filter(s => s[4] === i).map(([a, b, c, d]) => { const u = c - a, w = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * w) / (u * u + w * w || 1))); return Math.hypot(x - a - t * u, y - b - t * w); }));
for (const [, , s, J, sloop] of G.huis) { if (s !== 1 || sloop || !J.length) continue; const j = J.reduce((a, b) => lev(gv, a, Q[1]) >= lev(gv, b, Q[1]) ? a : b); let v = -1, m = 0; for (let k = gv.beg[j]; k < gv.beg[j + 1]; k++) { const e = gv.A[k] * Q[1][gv.V[k]]; if (e > m) { m = e; v = gv.V[k]; } } if (!ver.has(v)) ver.set(v, new Map()); ver.get(v).set(j, 0); }
vak.d = ids.map(i => { const L = [...ver.get(i)?.keys() || []].map(j => naarAs(G.gevel[j], i)).sort((a, b) => a - b); return L.length ? Math.max(1, Math.min(255, Math.round(L[Math.floor(L.length / 10)] * 4))) : 0; }); // kwart meters, 0: geen huizen

// nieuwe blokken: alleen met het plan
const bl = uit('blok'), BL = lees(RUW + '/uit-blok.json'), [bc, bv, ba] = pak(BL.map((_, j) => kies(wegen(bl, j), .985, 14)));

// dichtstbijzijnde deelgebied, voor het mengen van de situatie voor en na de bouw
const tot = (x, y, p) => { let r = false, m = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[j], [c, d] = p[i], ux = c - a, uy = d - b, t = Math.max(0, Math.min(1, ((x - a) * ux + (y - b) * uy) / (ux * ux + uy * uy || 1))); m = Math.min(m, Math.hypot(x - a - t * ux, y - b - t * uy)); if ((d > y) !== (b > y) && x < (a - c) * (y - d) / (b - d) + c) r = !r; } return r ? 0 : m; };
const kamer = (x, y) => { let m = 1e9, k = 0; P.kamers.forEach((q, i) => { const d = tot(x, y, q.p); if (d < m) { m = d; k = i; } }); return k; };

// tapijt: het niveau per 5 meter bij het verkeer vanaf 2030, en per 10 meter welke wegen het geluid brengen. Vakken zonder uitkomst (in gebouwen, open veld) krijgen de waarde van hun buren
const delen = w => { const L = []; for (let d = 0; fs.existsSync(`${RUW}/uit-${w}-${d}.json`); d++) L.push([lees(`${RUW}/uit-${w}-${d}.json`), uit(`${w}-${d}`)]); return L; };
const ref = Q[1].slice(); for (const i of VK.keys()) ref[i] = Math.max(ref[i], N.namen[N.vakken[i]?.[4]] === 'Buurtontsluiting' ? 1 : 5); const refNa = ref.map((q, i) => N.namen[N.vakken[i]?.[4]] === 'Buurtontsluiting' ? Math.max(50, Q[2][i]) : q);
function tapijt(L, q) {
  const M = new Float32Array(260000).fill(NaN), C = Array.from({ length: 65000 }, () => null); for (const [cel, U] of L) cel.forEach((c, j) => { M[c] = lev(U, j, q); const k = (c / 1000 | 0) * 250 + (c % 500 >> 1), S = C[k] ||= { n: 0, m: new Map() }; S.n++; for (let i = U.beg[j]; i < U.beg[j + 1]; i++) S.m.set(U.V[i], (S.m.get(U.V[i]) || 0) + U.A[i]); }); return { M, C };
}
const vul = (M, b, h, ok = Number.isFinite) => { for (let t = 0; t < 60; t++) { const nieuw = []; for (let c = 0; c < b * h; c++) if (!ok(M[c])) { let s = 0, m = 0; const x = c % b, y = c / b | 0; for (const [dx, dy, g] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, .7], [-1, 1, .7], [1, -1, .7], [-1, -1, .7]]) { const u = x + dx, w = y + dy; if (u < 0 || w < 0 || u >= b || w >= h) continue; const v = M[w * b + u]; if (ok(v)) { s += v * g; m += g; } } if (m) nieuw.push(c, s / m); } if (!nieuw.length) break; for (let i = 0; i < nieuw.length; i += 2) M[nieuw[i]] = nieuw[i + 1]; } return M; };
const tv = tapijt(delen('tapijt-voor'), ref), tn = tapijt(delen('tapijt-na'), refNa), basisNa = new Float32Array(260000).fill(NaN); vul(tv.M, 500, 520);
for (let c = 0; c < 260000; c++) if (Number.isFinite(tn.M[c])) basisNa[c] = tn.M[c]; vul(basisNa, 500, 520);
const buiten = (x, y) => Math.min(...P.kamers.map(k => tot(x, y, k.p))) > 344; for (let c = 0; c < 260000; c++) if (buiten(c % 500 * 5 + 2.5, (c / 500 | 0) * 5 + 2.5)) basisNa[c] = tv.M[c]; // verder dan 350 meter van de wijk verandert er aan de gebouwen niets (geluid.mjs)
const dB2 = M => { const U = new Uint8Array(260000); let v = 0; M.forEach((q, i) => { const z = Math.max(0, Math.min(255, Math.round((q - 20) * 4))); U[i] = z - v & 255; v = z; }); return U; }, verschilNa = Float32Array.from(basisNa, (q, i) => q - tv.M[i]), V2 = Uint8Array.from(verschilNa, q => Math.max(0, Math.min(255, Math.round(q * 4) + 128))); // eerst: verschil met de linkerbuur, dat pakt beter in
const kiesC = S => S ? kies([...S.m].map(([v, a]) => [v, a / S.n]), .96, 8) : [];
const [tc, tV, tA] = pak(tv.C.map(kiesC)), iN = tn.C.map((s, k) => s ? k : -1).filter(k => k >= 0), [uc, uv, ua] = pak(iN.map(k => kiesC(tn.C[k])));
console.log('tapijt', tV.length, 'bijdragen,', (tV.length / tv.C.filter(Boolean).length).toFixed(1), 'per vak van 10 m; met plan', uv.length);

// ---- alles achter elkaar, met een inhoudsopgave
const F = f => Float32Array.from(f), delta = L => Uint16Array.from(L, (v, i) => i ? v - L[i - 1] : v), DEEL = {
  'vak.id': Uint16Array.from(vak.id), 'vak.nu': Uint16Array.from(vak.nu), 'vak.straks': Uint16Array.from(vak.straks), 'vak.prov': Uint8Array.from(vak.prov), 'vak.v': Uint8Array.from(vak.v), 'vak.d': Uint8Array.from(vak.d), 'vak.wijk': F(vak.wijk), 'vak.dertig': F(vak.dertig), 'vak.stil': F(vak.stil), 'vak.ref': Uint16Array.from(ids, i => ref[i]), 'vak.refna': Uint16Array.from(ids, i => refNa[i]),
  'huis.x': Uint16Array.from(huis, h => Math.round(h[0] * 10)), 'huis.y': Uint16Array.from(huis, h => Math.round(h[1] * 10)), 'huis.s': Uint8Array.from(huis, h => h[2] + 4 * h[3]), 'huis.k': Uint8Array.from(huis, h => kamer(h[0], h[1])), 'huis.n': Uint8Array.from(huis, h => h[4].length), 'huis.p': Uint16Array.from(huis.flatMap(h => h[4])),
  'voor.n': hc, 'voor.v': hv, 'voor.a': ha, 'na.i': delta(na), 'na.n': nc, 'na.v': nv, 'na.a': nA,
  'blok.b': Uint8Array.from(BL, q => q[0]), 'blok.h': Uint8Array.from(BL, q => q[3]), 'blok.x': Uint16Array.from(BL, q => Math.round(q[1] * 10)), 'blok.y': Uint16Array.from(BL, q => Math.round(q[2] * 10)), 'blok.r': Uint8Array.from(BL, q => Math.round(q[4] / 2)), 'blok.n': bc, 'blok.v': bv, 'blok.a': ba,
  'kaart.db': dB2(tv.M), 'kaart.na': V2, 'tap.n': tc, 'tap.v': tV, 'tap.a': tA, 'tapna.i': delta(iN), 'tapna.n': uc, 'tapna.v': uv, 'tapna.a': ua, 'tap.k': Uint8Array.from({ length: 65000 }, (_, k) => kamer(k % 250 * 10 + 5, (k / 250 | 0) * 10 + 5)) };
const inhoud = {}, bytes = []; let o = 0; for (const [k, a] of Object.entries(DEEL)) { while (o % 4) { bytes.push(Buffer.alloc(1)); o++; } const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); inhoud[k] = [a.constructor.name.replace('Array', ''), o, a.length]; bytes.push(b); o += b.length; }
const gz = gzipSync(Buffer.concat(bytes), { level: 9 }).toString('base64'); fs.writeFileSync(new URL('geluid.json', DATA), JSON.stringify({ inhoud, gzip: gz })); console.log('geluid.json', (gz.length / 1e6).toFixed(2), 'MB van', (o / 1e6).toFixed(2), 'MB');
for (const [k, a] of Object.entries(DEEL)) { const z = gzipSync(Buffer.from(a.buffer, a.byteOffset, a.byteLength), { level: 9 }).length; if (z > 15000) console.log('  ', k.padEnd(10), (a.byteLength / 1e3).toFixed(0).padStart(6), 'kB ->', (z / 1e3).toFixed(0), 'kB'); }
