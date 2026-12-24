// node pipeline/toets-voorzieningen.mjs — toetst de planning, de vraag naar scholen, zorg en groen en de loopafstanden, zonder browser
import fs from 'fs'; import zlib from 'zlib'; import assert from 'assert';
import { START, EIND, VOLGORDE, planning, deelOp, stopjaar } from '../maquette/planning.js';
import { NORM, KIND, KIND_START, PROGNOSE, PLEK, ZONE, GROEN_DEEL, BESTAAND, behoefte, leerlingen, wanneer } from '../maquette/behoefte.js';
import { Lopen, vakVan, vanBuiten, binnenRand, METER, N, GB, GH } from '../maquette/lopen.js';
import { vraag, AANNAMES, TOTAAL_PLAN } from '../maquette/verkeer.js'; import { Ontwerp, bereken } from '../maquette/budget.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), P = lees('plan.json'), K = P.kamers, som = L => L.reduce((s, x) => s + x, 0), nl = (v, d = 0) => Number(v).toLocaleString('nl-NL', { maximumFractionDigits: d }), dicht = (a, b, t, wat) => assert(Math.abs(a / b - 1) <= t, `${wat}: ${a} tegenover ${b}`);
const O = new Ontwerp(P), plan = bereken(O), W = plan.kamers.map(k => k.won), won = J => t => som(deelOp(J, t).map((d, i) => d * W[i]));

// 1. planning
for (const e of [2036, 2040, 2045]) { const J = planning(K, e), V = VOLGORDE.map(n => J[K.findIndex(k => k.n === n)]); console.log(`klaar in ${e}:`, VOLGORDE.map((n, i) => `${n} ${V[i].join('-')}`).join(', ')); V.forEach(([a, b], i) => { assert(a >= START && b <= EIND && b > a); if (i) assert.equal(a, V[i - 1][1], 'sluit aan'); }); assert.equal(V.at(-1)[1], e); dicht(won(J)(e), TOTAAL_PLAN, 1e-6, 'alles klaar'); }
const J = planning(K); assert.deepEqual(deelOp(J, START), [0, 0, 0, 0, 0]); assert.deepEqual(deelOp(J, EIND), [1, 1, 1, 1, 1]);
for (const n of [100, 700, 1500]) dicht(som(deelOp(J, stopjaar(J, W, n)).map((d, i) => d * W[i])), n, 1e-6, 'stopt bij het gevraagde aantal'); assert.equal(stopjaar(J, W, 2000), EIND);
// het verkeer rekent met dezelfde planning: per deelgebied een deel, of een aantal woningen in de vaste volgorde
for (const t of [2027, 2030, 2034, 2039, 2045]) { const a = vraag(K, deelOp(J, t), AANNAMES), b = vraag(K, som(deelOp(J, t).map((d, i) => d * K[i].won)), AANNAMES); for (const k of ['nieuw', 'weg', 'blijft']) a[k].forEach((q, i) => assert(Math.abs(q.ritten - b[k][i].ritten) < 1, `${k} in ${t}`)); }

// 2. leerlingen: met de rekenregel van de gemeente kom je op haar eigen piek
{ const D = JSON.parse(fs.readFileSync(new URL('./voorbewerk/nieuwe-buurten.json', import.meta.url))), per = L => som(L.map(b => b[4])) / som(L.map(b => b[2])) * 100, vak = (a, b) => D.nieuw.filter(q => q[3] >= a && q[3] < b); console.log(`\nleerlingen per 100 woningen in ${D.nieuw.length} nieuwe buurten (CBS 2024), naar aandeel appartementen:`, [[0, 10], [10, 30], [30, 50], [50, 70], [70, 85], [85, 101]].map(([a, b]) => `${a}-${Math.min(b, 100)}% ${nl(per(vak(a, b)), 1)} (${vak(a, b).length} buurten)`).join(', '), '| Waddinxveen:', D.waddinxveen.filter(b => ['Triangel', 'Centrum'].includes(b[1])).map(b => `${b[1]} ${nl(per([b]))}`).join(', '));
  for (const [k, a, b] of [[8, 85, 101], [17, 70, 85], [30, 50, 70]]) assert(KIND[k] && Math.abs(per(vak(a, b)) - k) < .6, `${k} kinderen per 100 woningen`); }
console.log('\nleerlingen als alles klaar is:', Object.keys(KIND).map(k => `${k} per 100: ${nl(leerlingen(plan.won, k))}`).join(', '), '| gemeente', Math.max(...PROGNOSE.map(p => p[1]))); dicht(leerlingen(plan.won, 50), 734, .01, 'piek van de gemeente');
const jr = t => t === null ? 'niet nodig' : Math.round(t); for (const e of [2036, 2045]) for (const k of Object.keys(KIND)) { const b = behoefte(won(planning(K, e)), k); console.log(`  klaar ${e}, ${k} kinderen per 100: school ${['s1', 's2', 's3'].map(s => jr(b.nodig[s])).join(' / ')}, genoeg leerlingen ${['s1', 's2', 's3'].map(s => jr(b.genoeg[s])).join(' / ')}, huisarts ${jr(b.nodig.zorg)}, leerlingen ${nl(b.lln(EIND))}, huisartsen ${nl(b.arts(EIND), 1)}`);
  const L = ['s1', 's2', 's3'].map(s => b.nodig[s] ?? 9999); assert(L[0] <= L[1] && L[1] <= L[2]); }
{ const b = behoefte(won(J), KIND_START); assert(b.nodig.s1 > 2030 && b.nodig.s2 === null && b.lln(EIND) < 250, 'met vooral appartementen is één school genoeg'); assert(Math.abs(b.lln(b.nodig.s1) - NORM.over - .5) < .01); dicht(b.arts(b.nodig.zorg), 1, .001, 'huisarts'); assert(b.arts(EIND) < NORM.artsen, 'het gezondheidscentrum uit het plan is groot genoeg'); }
{ const b = behoefte(won(planning(K, 2036)), 50); assert(b.nodig.s1 <= 2030 && b.nodig.s3 && b.nodig.s3 <= 2035, 'met het tempo en de rekenregel van de gemeente zijn haar jaren logisch'); }
assert.equal(wanneer(t => t, 1), START); assert.equal(wanneer(() => 0, 1), null);

// 3. plekken en groen
for (const p of Object.values(PLEK)) { const v = O.veld(p.veld); assert(v && !v.hub && ZONE.includes(p.veld)); const [a] = J[v.k]; if (p.gepland) assert(p.gepland >= a, `${p.naam}: de bouw is op tijd begonnen`); }
dicht(som(Object.values(GROEN_DEEL)) + 1457, 57962, .001, 'openbaar groen telt op tot het plan'); console.log('\ngroen per woning:', K.map((k, i) => `${k.n} ${nl(GROEN_DEEL[k.n] / W[i], 1)}`).join(', '), '| richtgetal', NORM.groen);

// 4. lopen. Twintig routes naast het wegenbestand van Nederland (NWB), op plekken waar dat de voetpaden kent
const buf = zlib.gunzipSync(Buffer.from(lees('lopen.json').gzip, 'base64')), L = new Lopen(new Uint8Array(buf).buffer), nu = L.stand([0, 0, 0, 0, 0]), st = L.stand([1, 1, 1, 1, 1]); assert.equal(buf.length, N + 2 * GB * GH);
const PAREN = JSON.parse(fs.readFileSync(new URL('./voorbewerk/looproutes.json', import.meta.url))), Q = PAREN.map(([a, b, c, d, m]) => L.meters(nu, L.veld(nu, [[vakVan(a, b)]]), vakVan(c, d)) / m); console.log(`\n${PAREN.length} looproutes naast het wegenbestand: gemiddeld ${nl(som(Q) / Q.length * 100, 1)}%, van ${nl(Math.min(...Q) * 100)} tot ${nl(Math.max(...Q) * 100)}%`); assert(Math.abs(som(Q) / Q.length - 1) < .03 && Math.min(...Q) > .9 && Math.max(...Q) < 1.1);
dicht(som([...L.g1]), 57962, .03, 'openbaar groen op de kaart naast het plan');
{ const D = L.veld(nu, [[vakVan(1220, 1905)]]), m = L.meters(nu, D, vakVan(1400, 2300)), r = L.meters(nu, L.veld(nu, [[vakVan(1400, 2300)]]), vakVan(1220, 1905)); dicht(m, r, .02, 'heen is even ver als terug'); assert(L.meters(nu, L.veld(nu, [[vakVan(1220, 1905)]], 200), vakVan(1400, 2300)) === Infinity, 'niet verder dan gevraagd'); }
// de nieuwe loopbruggen over de Ringvaart maken de route naar De Kleurrijk korter
const mid = b => [som(b.p.map(q => q[0])) / b.p.length, som(b.p.map(q => q[1])) / b.p.length], bron = (S, k, t) => BESTAAND[k].filter(([, , , a = 0, b = 9999]) => t >= a && t < b).flatMap(([, x, y]) => binnenRand(x, y) ? [[vakVan(x, y)]] : vanBuiten(S, x, y));
const tabel = (S, D) => K.map((_, i) => { const B = P.blokken.filter(b => b.k === i && b.s !== 'hub'), m = B.map(b => L.meters(S, D, vakVan(...mid(b))) / METER); return [som(m.map((x, j) => x * B[j].w)) / som(B.map(b => b.w)), Math.max(...m)]; });
const veldVak = n => { const v = P.velden.find(q => q.n === n), b = P.blokken.filter(q => q.v === n).sort((a, c) => c.a - a.a)[0]; return [vakVan(...mid(b))]; };
const rij = (naam, D) => console.log('  ' + naam.padEnd(42), tabel(st, D).map(([g, m], i) => `${K[i].n} ${nl(g, 1)} (${nl(m)})`).join(', '));
console.log('minuten lopen, gemiddeld (langst), als de hele wijk er staat'); const s0 = L.veld(st, bron(st, 'school', 2045)), s1 = L.veld(st, [...bron(st, 'school', 2045), veldVak(32), veldVak(33)]), s2 = L.veld(st, [...bron(st, 'school', 2045), veldVak(32), veldVak(33), veldVak(9)]); rij('naar een school die er nu al is', s0); rij('met de twee nieuwe scholen in S zuid', s1); rij('met de derde school in M noord', s2);
rij('naar een huisarts die er nu al is', L.veld(st, bron(st, 'zorg', 2045))); rij('met het gezondheidscentrum in M noord', L.veld(st, [...bron(st, 'zorg', 2045), veldVak(12)])); rij('naar een park van een halve hectare', L.veld(st, st.park.map(i => [i])));
for (const [g, m] of tabel(st, s0)) assert(g > 2 && m < 16); tabel(st, s2).forEach(([g], i) => assert(g <= tabel(st, s0)[i][0] + 1e-9, 'een school erbij maakt niemands route langer'));
console.log('ok');
