// node pipeline/toets-simulatie.mjs — vergelijkt de auto-voor-auto simulatie met de rekenformule voor de wachtrij
import fs from 'fs'; import assert from 'assert';
import { Net, wachtrij, AANNAMES, BRUG_NU } from '../maquette/verkeer.js'; import { Simulatie } from '../maquette/simulatie.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), p = lees('plan.json');
const z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length];
for (const won of [0, 2000]) {
  const net = new Net(lees('wegennet.json')); const bron = p.kamers.map(k => ({ knoop: net.knoopBij(...z(k.p), 'Noordkade'), ritten: won * k.won / 1420 * AANNAMES.ritten }));
  const s = new Simulatie(net, 1539.4, 819.4); s.zet(BRUG_NU, bron, AANNAMES); const extra = net.verdeel(bron, AANNAMES.mijden).brug, w = wachtrij(BRUG_NU + extra, AANNAMES);
  let door = 0; for (let t = 0; t < 900; t += .25) s.stap(.25); const vrij = [...s.wacht], rij = s.autos.length; s.open(); const max = { n: 0 }; let leeg = 0; const T = AANNAMES.dicht * 60;
  for (let t = 0; t < 2400; t += .25) { s.stap(.25); const n = s.wacht[0] + s.wacht[1]; if (n > max.n) { max.n = n; max.t = t / 60; } if (t > T && !leeg && n <= 3) leeg = (t - T) / 60; }
  console.log(`${won} woningen: ${rij} auto's onderweg, wachtend bij vrije brug ${vrij}, piek ${max.n} op ${max.t.toFixed(1)} min (formule ${w.n.toFixed(0)}), weer vrij ${leeg.toFixed(1)} min na opening (formule ${w.herstel.toFixed(1)}), routes ${s.stroom.length}`);
  assert(vrij[0] + vrij[1] < 12, 'geen rij zonder opening'); assert(Math.abs(max.n - w.n) / w.n < .35, 'piek in de buurt van de formule'); for (const a of s.autos) assert(isFinite(a.x) && isFinite(a.s));
}
