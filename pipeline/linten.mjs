// node pipeline/linten.mjs: extra verkeer per straat als het plan af is, voor de rode linten in render.py
import fs from 'fs'; import { Net, vraag, AANNAMES, TOTAAL_PLAN } from '../maquette/verkeer.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), net = new Net(lees('wegennet.json')), K = lees('plan.json').kamers, z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length];
for (const k of K) { k.knoop = net.wijk[k.n]; k.knoopNu = net.knoopBij(...z(k.p), 'Noordkade'); }
const { nieuw, weg } = vraag(K, TOTAAL_PLAN, AANNAMES), u = net.verdeel(nieuw, AANNAMES.mijden), v = net.verdeel(weg, AANNAMES.mijden), L = [];
u.F.forEach((g, i) => { const q = net.v[i].p, f = g - v.F[i], r = []; if (!q || f < 40) return; for (let j = 0; j < q.length; j += 2) if (q[j] > 0 && q[j + 1] > 0 && q[j] < 2500 && q[j + 1] < 2600) r.push(q[j], q[j + 1]); if (r.length > 3) L.push([+(1.6 + Math.sqrt(f) * .3).toFixed(1), r]); });
fs.writeFileSync(new URL('linten.json', import.meta.url), JSON.stringify(L)); console.log(L.length, 'linten');
