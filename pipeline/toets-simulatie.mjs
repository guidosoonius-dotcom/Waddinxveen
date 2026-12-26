// node pipeline/toets-simulatie.mjs — vergelijkt de auto-voor-auto simulatie met de rekenformule voor de wachtrij, en kijkt het verkeerslicht op de N207 na
// met een aantal woningen erachter toetst hij alleen dat, met 'rest' alles behalve de brugopeningen. Zo kunnen ze naast elkaar lopen
import fs from 'fs'; import assert from 'assert';
import { Net, wachtrij, vraag, AANNAMES as STANDAARD, BRUG_NU, LICHT } from '../maquette/verkeer.js'; import { Simulatie } from '../maquette/simulatie.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), p = lees('plan.json'), wat = process.argv[2], dt = .25, AANNAMES = { ...STANDAARD, tussen: 24 }; // om de 24 minuten open, zoals in het onderzoek van de provincie: dan is ook te zien of de rij die blijft staan klopt
const z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length], schoon = () => { const net = new Net(lees('wegennet.json')); p.kamers.forEach(k => { k.knoop = net.wijk[k.n]; k.knoopNu = net.knoopBij(...z(k.p), 'Noordkade'); }); return net; }, stand = s => s.wacht[0] + s.wacht[1];
let zaad = 5; Math.random = () => { zaad = zaad + 0x6D2B79F5 | 0; let t = Math.imul(zaad ^ zaad >>> 15, 1 | zaad); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // steeds hetzelfde toeval, zodat de uitkomst bij elke keer draaien gelijk is

// een brugopening, een paar keer met ander toeval: hoeveel er wachten, wanneer de rij weg is en wat er nog staat als de brug weer opengaat
for (const won of wat === 'rest' ? [] : wat ? [+wat] : [0, 1544, 2150]) {
  const N = 12, U = []; let w; for (let q = 0; q < N; q++) {
    const net = schoon(), { nieuw: bron, weg } = vraag(p.kamers, won, AANNAMES), minder = net.verdeel(weg, AANNAMES.mijden).brug, extra = net.verdeel(bron, AANNAMES.mijden).brug - minder; w = wachtrij(BRUG_NU + extra, AANNAMES);
    const s = new Simulatie(net, 1539.4, 819.4); s.zet(BRUG_NU - minder, bron, AANNAMES); for (let t = 0; t < 900; t += dt) s.stap(dt); const u = { vrij: s.normaal, top: 0, leeg: 0, rest: 0 }, T = AANNAMES.dicht * 60, V = AANNAMES.tussen * 60; s.open();
    for (let t = 0; t < T + 3000 && !(u.leeg && t > V + 60); t += dt) { s.stap(dt); if (t < T + 60) u.top = Math.max(u.top, stand(s)); if (Math.abs(t - V) < 60) u.rest += stand(s) * dt / 120; if (t > T && !u.leeg && s.opgelost) u.leeg = (t - T) / 60; }
    for (const a of s.autos) assert(isFinite(a.x) && isFinite(a.s)); U.push(u); }
  const m = k => U.reduce((a, u) => a + u[k], 0) / N; console.log(`${won} woningen: zonder opening staan er ${m('vrij').toFixed(1)} voor rood, na een opening ${m('top').toFixed(0)} (formule ${w.n.toFixed(0)}), rij weg na ${U.map(u => u.leeg || 50).sort((a, b) => a - b).filter((_, i) => i === 1 || i === N >> 1 || i === N - 2).map(q => q >= 50 ? '50+' : q.toFixed(0)).join(', ')} minuten (vroeg, midden en laat, formule ${w.herstel.toFixed(0)}), bij de volgende opening nog ${m('rest').toFixed(0)} (formule ${w.rest.toFixed(0)})`);
  assert(m('vrij') < 14, 'geen lange rij zonder opening'); assert(m('top') / w.n > .9 && m('top') / w.n < 1.25, 'piek hoogstens een kwart boven de formule: wie al voor rood stond, telt mee'); assert(Math.abs(m('rest') - w.rest) < 14, 'ongeveer evenveel bij de volgende opening');
  if (w.herstel < 45) assert(U.filter(u => u.leeg).length > N - 2 && Math.abs(U.reduce((a, u) => a + (u.leeg || 50), 0) / N / w.herstel - 1) < .3, 'de rij is ongeveer weg als de formule zegt'); else assert(U.every(u => !u.leeg || u.leeg > 28), 'de rij staat er lang'); }

if (!wat || wat === 'rest') {
  { // het licht zelf: nooit groen voor twee kanten die elkaar raken, rood zolang de brug open is, en bij een lange rij precies zoveel auto's per uur als de aanname
    const net = schoon(), a = { ...AANNAMES, dicht: 12, spits: 10 }, s = new Simulatie(net, 1539.4, 819.4); s.zet(BRUG_NU, [], a); const G = () => ['dorp', 'zuid', 'noord', 'oost'].filter(k => s.mag(k)), botst = [['dorp', 'zuid'], ['dorp', 'oost'], ['zuid', 'noord'], ['zuid', 'oost'], ['noord', 'oost']], tijd = { dorp: 0, zuid: 0, noord: 0, oost: 0 };
    const kijk = () => { const g = G(); for (const [x, y] of botst) assert(!(g.includes(x) && g.includes(y)), `${x} en ${y} tegelijk groen`); return g; }; for (let t = 0; t < 600; t += dt) { s.stap(dt); for (const k of kijk()) tijd[k] += dt; } assert(Object.values(tijd).every(t => t > 20), 'iedereen komt aan de beurt');
    assert.equal(s.lampen.length, 4, 'vier lichten: het dorp uit, vanaf Gouda, vanaf Boskoop en vanaf de Brugweg'); s.open(); while (s.fase.t < 700) { s.stap(dt); const g = kijk(); if (s.fase.t > 20) assert.equal(g.length, 0, 'brug open, alles rood'); } while (s.rood) s.stap(dt);
    for (let t = 0; t < 240; t += dt) s.stap(dt); let n = 0; const lijn = q => { for (let j = q.j; j < q.r.length; j++) for (const [h, kant] of q.r[j].halt) if (kant !== 'brug' && (j > q.j || q.s <= h)) return `${j} ${h}`; return ''; }, T = 10 * LICHT.rondje; for (let t = 0; t < T; t += dt) { const voor = new Map(s.autos.map(q => [q.i, lijn(q)])); s.stap(dt); for (const q of s.autos) { const v = voor.get(q.i); if (v && v !== lijn(q)) n++; } }
    const uur = n / T * 3600; console.log(`verkeerslicht bij een lange rij: ${uur.toFixed(0)} auto's per uur van en naar de brug (aanname ${AANNAMES.licht})`); assert(Math.abs(uur / AANNAMES.licht - 1) < .07); }
  // tunnel op de plek van de hefbrug: bij een opening wacht er niemand. Knip: er rijdt niemand doorheen. Tunnel bij de Noordkade: daar rijdt wel iemand door
  for (const [naam, plek, knip, vrij] of [['tunnel bij de hefbrug', 'geen', false, true], ['knip', 'geen', true, false], ['tunnel Noordkade', 'noordkade', false, false]]) {
    const net = schoon(); net.oever(plek, knip); net.vrij = vrij;
    const s = new Simulatie(net, 1539.4, 819.4); s.zet(BRUG_NU, vraag(p.kamers, 1544, AANNAMES).nieuw, AANNAMES, vrij ? 0 : AANNAMES.mijden); for (let t = 0; t < 600; t += .25) s.stap(.25); if (vrij) s.open(); let m = 0, som = 0; const door = new Set(); for (let t = 0; t < 400; t += .25) { s.stap(.25); m = Math.max(m, stand(s)); som += stand(s) / 1600; for (const a of s.autos) { const e = a.r[a.j].k >> 1; if (e === net.knip) door.add('knip'); if (e === net.extra) door.add('nieuw'); } }
    console.log(`${naam}: gemiddeld ${som.toFixed(1)} en hoogstens ${m} wachtend, gebruikt: ${[...door].join(' en ')}`); assert(som < 25 && (!vrij || m < 4)); assert.equal(door.has('knip'), !knip); assert.equal(door.has('nieuw'), plek !== 'geen'); }
}
console.log('ok');
