// node pipeline/toets-verkeer.mjs — toetst het rekenhart van de maquette zonder browser
import fs from 'fs'; import assert from 'assert';
import { Net, wachtrij, AANNAMES, BRUG_NU } from '../maquette/verkeer.js';
const d = JSON.parse(fs.readFileSync(new URL('../maquette/data/wegennet.json', import.meta.url))), p = JSON.parse(fs.readFileSync(new URL('../maquette/data/plan.json', import.meta.url)));
const net = new Net(d), z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length];
assert(Math.abs(net.poorten.reduce((s, q) => s + q[3], 0) - 1) < 1e-9, 'aandelen poorten tellen op tot 1');
const bron = p.kamers.map(k => ({ n: k.n, knoop: net.knoopBij(...z(k.p), 'Noordkade'), ritten: k.won * AANNAMES.ritten }));
console.log(bron.map(b => `${b.n}: knoop ${b.knoop} op ${net.k[b.knoop]}`).join('\n'));
for (const r of net.routes(bron[2].knoop)) console.log((r.heen ? 'heen ' : 'terug') + ' ' + r.naam.padEnd(28), r.t0.toFixed(1), r.p0.includes(net.brug) ? 'brug' : '    ', r.p1 ? r.t1.toFixed(1) : 'geen alternatief');
for (const m of [0, 2, 4]) { const u = net.verdeel(bron, m); console.log('mijden', m, 'aandeel brug', (u.brug / u.tot * 100).toFixed(0) + '%'); assert(Math.abs(u.brug - u.F[net.brug]) < 1e-6); }
const u = net.verdeel(bron, 2), S = {}; u.F.forEach((f, i) => { const n = net.v[i].n; S[n] = Math.max(S[n] || 0, f); });
console.log(Object.entries(S).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([n, f]) => `${n} ${Math.round(f)}`).join(' | '));
for (const plek of ['noordkade', 'bos']) { net.oever(plek); const t = net.verdeel(bron, 2); console.log(plek + ':', (t.brug / t.tot * 100).toFixed(0) + '% over de hefbrug,', Math.round(t.F[net.extra]), 'over de nieuwe'); assert(t.brug <= u.brug + 1e-6); } net.oever('geen'); assert(Math.abs(net.verdeel(bron, 2).brug - u.brug) < 1e-6);
const w0 = wachtrij(BRUG_NU, AANNAMES);
for (const e of [BRUG_NU, BRUG_NU + 2000, BRUG_NU + 4000]) { const w = wachtrij(e, AANNAMES); console.log(e, 'wachtend', w.n.toFixed(0), 'herstel', w.herstel.toFixed(1), 'min, staart', w.staart.toFixed(0), 'm, verlies', w.verlies.toFixed(1), 'vtg-uur'); }
assert(Math.abs(w0.over(AANNAMES.dicht) - w0.n) < 1e-9 && w0.over(AANNAMES.dicht + w0.herstel + .01) === 0);
console.log('ok');
