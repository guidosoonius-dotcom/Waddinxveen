// node pipeline/bandbreedte.mjs [nummer] — hoeveel verandert de drukte op de hefbrug als mensen hun route anders kiezen dan de maquette aanneemt? Met de hele wijk, zonder knip, in auto's per dag
// Hieruit komen de grenzen 'band' in OEVERS. Elke regel rekent al het verkeer opnieuw door; met een nummer (0 tot en met 7) alleen die regel.
import fs from 'fs'; import { Net, KEUZE, OEVERS, vraag, AANNAMES, TOTAAL_PLAN, BRUG_NU } from '../maquette/verkeer.js'; import { dorpsritten } from './ijken.mjs';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), p = lees('plan.json'), z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length];
// [minuten omrijden om de brug te mijden, spreiding in minuten, verschil in smaak per straat, deel van het mijden dat in een tunnel overblijft]
const G = [[3.5, 2, .2, .5], [2, 2, .2, .5], [5, 2, .2, .5], [3.5, 1.5, .2, .5], [3.5, 3, .2, .5], [3.5, 2, .3, .5], [3.5, 2, .2, 0], [3.5, 2, .2, 1]];
for (const [m, spreiding, voorkeur, rem] of process.argv[2] ? [G[process.argv[2]]] : G) {
  Object.assign(KEUZE, { spreiding, voorkeur }); const net = new Net(lees('wegennet.json')); p.kamers.forEach(k => { k.knoop = net.wijk[k.n]; k.knoopNu = net.knoopBij(...z(k.p), 'Noordkade'); });
  const { nieuw, weg } = vraag(p.kamers, TOTAAL_PLAN, AANNAMES), kade = new Set(net.buurten.find(b => b[0] === 'Noordkade')[3].map(q => q[0])), bron = dorpsritten(net).filter(b => !kade.has(b.knoop)); net.oever('geen');
  const nul = net.verdeel(bron, m).brug, v = net.verdeel(weg, m).brug, uit = ['geen', 'brug', 'tunnel', 'hefbrug'].map(k => { const o = OEVERS[k], r = k === 'brug' ? 1 : rem, [straf, mij] = o.vrij ? [0, m * r] : [k === 'geen' ? 0 : m * r, m]; net.oever(o.plek, false, straf); return `${o.naam} ${Math.round(BRUG_NU + net.verdeel(bron, mij).brug - nul + net.verdeel(nieuw, mij).brug - v)}`; });
  console.log(`mijden ${m}, spreiding ${spreiding}, smaak ${voorkeur}, rest in tunnel ${rem}: ${uit.join(' | ')}`);
}
