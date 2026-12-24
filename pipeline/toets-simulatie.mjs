// node pipeline/toets-simulatie.mjs — vergelijkt de auto-voor-auto simulatie met de rekenformule voor de wachtrij
import fs from 'fs'; import assert from 'assert';
import { Net, wachtrij, vraag, AANNAMES, BRUG_NU } from '../maquette/verkeer.js'; import { Simulatie } from '../maquette/simulatie.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), p = lees('plan.json');
const z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length];
for (const won of process.argv[2] ? [+process.argv[2]] : [0, 1544, 2150]) {
  const net = new Net(lees('wegennet.json')); p.kamers.forEach(k => { k.knoop = net.wijk[k.n]; k.knoopNu = net.knoopBij(...z(k.p), 'Noordkade'); }); const { nieuw: bron, weg } = vraag(p.kamers, won, AANNAMES), minder = net.verdeel(weg, AANNAMES.mijden).brug;
  const s = new Simulatie(net, 1539.4, 819.4); s.zet(BRUG_NU - minder, bron, AANNAMES); const extra = net.verdeel(bron, AANNAMES.mijden).brug - minder, w = wachtrij(BRUG_NU + extra, AANNAMES);
  let door = 0; for (let t = 0; t < 900; t += .25) s.stap(.25); const vrij = [...s.wacht], rij = s.autos.length; s.open(); const max = { n: 0 }; let leeg = 0; const T = AANNAMES.dicht * 60;
  for (let t = 0; t < 2400; t += .25) { s.stap(.25); const n = s.wacht[0] + s.wacht[1]; if (n > max.n) { max.n = n; max.t = t / 60; } if (t > T && !leeg && n <= 3) leeg = (t - T) / 60; }
  console.log(`${won} woningen: ${rij} auto's onderweg, wachtend bij vrije brug ${vrij}, piek ${max.n} op ${max.t.toFixed(1)} min (formule ${w.n.toFixed(0)}), weer vrij ${leeg.toFixed(1)} min na opening (formule ${w.herstel.toFixed(1)}), routes ${s.stroom.length}`);
  assert(vrij[0] + vrij[1] < 12, 'geen rij zonder opening'); assert(Math.abs(max.n - w.n) / w.n < .2, 'piek hoogstens 20% naast de formule'); assert(leeg > 0 && leeg < 2 * w.herstel, 'de rij lost op'); for (const a of s.autos) assert(isFinite(a.x) && isFinite(a.s));
}
// tunnel op de plek van de hefbrug: bij een opening wacht er niemand. Knip: er rijdt niemand doorheen. Tunnel bij de Noordkade: daar rijdt wel iemand door
if (!process.argv[2]) for (const [naam, plek, knip, vrij] of [['tunnel bij de hefbrug', 'geen', false, true], ['knip', 'geen', true, false], ['tunnel Noordkade', 'noordkade', false, false]]) {
  const net = new Net(lees('wegennet.json')); net.oever(plek, knip); net.vrij = vrij; p.kamers.forEach(k => { k.knoop = net.wijk[k.n]; k.knoopNu = net.knoopBij(...z(k.p), 'Noordkade'); });
  const s = new Simulatie(net, 1539.4, 819.4); s.zet(BRUG_NU, vraag(p.kamers, 1544, AANNAMES).nieuw, AANNAMES, vrij ? 0 : AANNAMES.mijden); for (let t = 0; t < 600; t += .25) s.stap(.25); if (vrij) s.open(); let m = 0; const door = new Set(); for (let t = 0; t < 400; t += .25) { s.stap(.25); m = Math.max(m, s.wacht[0] + s.wacht[1]); for (const a of s.autos) { const e = a.r[a.j].k >> 1; if (e === net.knip) door.add('knip'); if (e === net.extra) door.add('nieuw'); } }
  console.log(`${naam}: hoogstens ${m} wachtend, gebruikt: ${[...door].join(' en ')}`); assert(m < 12 && (!vrij || m < 4)); assert.equal(door.has('knip'), !knip); assert.equal(door.has('nieuw'), plek !== 'geen'); }
console.log('ok');
