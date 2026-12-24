// node pipeline/dorp.mjs — hoe het verkeer dat er nu al is zich verplaatst bij een knip of een extra verbinding over de Gouwe -> maquette/data/dorp.json
// Per combinatie een lijst [vak, verschil in ritten per dag, ...]. Rekent met de wegen van 2030 (Verlengde Bentwoudlaan) en zonder de bedrijven op de Noordkade. De maquette telt dit op bij het verkeer van de wijk.
import fs from 'fs'; import { Net, AANNAMES, OEVERS, weerstand } from '../maquette/verkeer.js'; import { dorpsritten } from './ijken.mjs';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), net = new Net(lees('wegennet.json')), m = AANNAMES.mijden;
const kade = new Set(net.buurten.find(b => b[0] === 'Noordkade')[3].map(q => q[0])), bron = dorpsritten(net).filter(b => !kade.has(b.knoop)), F = (plek, knip, straf, mijden) => { net.oever(plek, knip, straf); return net.verdeel(bron, mijden).F; };
const nul = F('geen', false, 0, m), uit = {};
for (const [k, o] of Object.entries(OEVERS)) if (k !== 'bos') for (const knip of [false, true]) { // het Gouwebos: vast percentage van de provincie
  if (k === 'geen' && !knip) continue; const f = F(o.plek, knip, ...weerstand(o, m)), L = []; f.forEach((q, i) => { const d = Math.round((q - nul[i]) / 10) * 10; if ((net.v[i].p || i === net.extra) && Math.abs(d) >= 40) L.push(i, d); }); uit[k + (knip ? '+knip' : '')] = L;
}
fs.writeFileSync(new URL('../maquette/data/dorp.json', import.meta.url), JSON.stringify(uit));
const ids = ['hefbrug', 'oranjelaan', 'stolberglaan', 'zwijgerlaan', 'noordkade_noord']; console.log('per dag erbij of eraf'.padEnd(18), ids.join(' '), 'nieuwe verbinding');
for (const [k, L] of Object.entries(uit)) { const M = new Map(); for (let i = 0; i < L.length; i += 2) M.set(L[i], L[i + 1]); console.log(k.padEnd(18), ids.map(i => String(net.meet[i].reduce((s, e) => s + (M.get(e) || 0), 0)).padStart(i.length)).join(' '), M.get(net.extras.noordkade) || 0, `| ${L.length / 2} vakken`); }
