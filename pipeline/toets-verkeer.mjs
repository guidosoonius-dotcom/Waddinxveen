// node pipeline/toets-verkeer.mjs — toetst het rekenhart van de maquette zonder browser
import fs from 'fs'; import assert from 'assert';
import { Net, wachtrij, vraag, AANNAMES, BRUG_NU, BEDRIJF_NU, OEVERS, TOTAAL_PLAN } from '../maquette/verkeer.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), d = lees('wegennet.json'), p = lees('plan.json');
const net = new Net(d), z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length], som = L => L.reduce((s, b) => s + b.ritten, 0);
assert(Math.abs(net.poorten.reduce((s, q) => s + q[3], 0) - 1) < 1e-9, 'aandelen poorten tellen op tot 1');
for (const k of p.kamers) { k.knoop = d.wijk[k.n]; k.knoopNu = net.knoopBij(...z(k.p), 'Noordkade'); assert(k.knoop >= 0 && net.scc.has(k.knoop)); }
// het plan: woningen, blokken en hubs
assert(Math.abs(p.kamers.reduce((s, k) => s + k.won, 0) - TOTAAL_PLAN) < 2, 'woningen per kamer tellen op tot het plan');
for (const [i, k] of p.kamers.entries()) { const b = p.blokken.filter(b => b.k === i && b.s !== 'hub').reduce((s, b) => s + b.a * b.l, 0); assert(Math.abs(b / k.bvo - 1) < .02, `${k.n}: vloeroppervlak binnen 2% van het plan`); }
assert.equal(p.kamers.reduce((s, k) => s + k.hub, 0), 1321, 'plekken in de hubs'); assert(p.blokken.every(b => b.l <= (b.s === 'accent' ? 10 : 8)), 'spelregels hoogte');
// de prognose van Goudappel
for (const [won, prognose] of [[1500, 9500], [2150, 11900]]) { const v = vraag(p.kamers, won, AANNAMES); console.log(won, 'woningen:', Math.round(som(v.nieuw)), 'ritten per etmaal, Goudappel', prognose, '| nu', Math.round(som(v.weg))); assert(Math.abs(som(v.nieuw) / prognose - 1) < .005); assert(Math.abs(som(v.weg) - BEDRIJF_NU) < 1); }
assert.equal(som(vraag(p.kamers, 0, AANNAMES).nieuw), 0); assert.equal(som(vraag(p.kamers, 0, AANNAMES).weg), 0);
// varianten
const { nieuw, weg } = vraag(p.kamers, 1500, AANNAMES), w0 = wachtrij(BRUG_NU, AANNAMES); let geen;
for (const m of [0, 2, 4]) { const u = net.verdeel(nieuw, m); console.log('mijden', m, 'aandeel hefbrug', (u.brug / u.tot * 100).toFixed(0) + '%'); assert(Math.abs(u.brug - u.F[net.brug]) < 1e-6); }
console.log('zonder wijk'.padEnd(24), BRUG_NU, 'per etmaal,', w0.n.toFixed(0), 'wachtend, herstel', w0.herstel.toFixed(1), 'min');
for (const [k, o] of Object.entries(OEVERS)) { net.oever('geen'); const v = net.verdeel(weg, AANNAMES.mijden); net.oever(o.plek); const u = net.verdeel(nieuw, o.vrij ? 0 : AANNAMES.mijden), t = BRUG_NU + u.brug - v.brug + o.brug, w = wachtrij(t, AANNAMES); geen ??= t;
  console.log(o.naam.padEnd(24), Math.round(t), `(${((t / BRUG_NU - 1) * 100).toFixed(0)}%),`, o.vrij ? 'niemand wacht' : `${w.n.toFixed(0)} wachtend, herstel ${w.herstel.toFixed(1)} min, wachttijd ${((w.verlies / w0.verlies - 1) * 100).toFixed(0)}%`, `| ${(u.brug / u.tot * 100).toFixed(0)}% over de hefbrug`, net.extra >= 0 ? `, ${Math.round(u.F[net.extra])} over de nieuwe` : ''); assert(o.vrij || t <= geen + 1e-6); }
net.oever('geen'); const u = net.verdeel(nieuw, 2), v = net.verdeel(weg, 2), S = {}; u.F.forEach((f, i) => { const n = net.v[i].n; S[n] = Math.max(S[n] || 0, f - v.F[i]); });
console.log(Object.entries(S).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([n, f]) => `${n} ${Math.round(f)}`).join(' | '));
assert(Math.abs(w0.over(AANNAMES.dicht) - w0.n) < 1e-9 && w0.over(AANNAMES.dicht + w0.herstel + .01) === 0);
console.log('ok');
