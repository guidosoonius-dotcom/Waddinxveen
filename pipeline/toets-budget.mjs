// node pipeline/toets-budget.mjs — toetst het budget en de spelregels van de maquette zonder browser, en legt de uitkomst naast het plan, het EIB en de gemeente
import fs from 'fs'; import assert from 'assert';
import { Ontwerp, bereken, regels, band, hubsMee, SOORT, MIX, M2, NORM, KOST, GELD, VARIANT, REGEL } from '../maquette/budget.js';
const P = JSON.parse(fs.readFileSync(new URL('../maquette/data/plan.json', import.meta.url))), nl = (v, d = 0) => v.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }), mln = v => (v < 0 ? '−' : '') + '€ ' + nl(Math.abs(v) / 1e6, 1) + ' mln', som = L => L.reduce((s, x) => s + x, 0), dicht = (a, b, t, wat) => assert(Math.abs(a / b - 1) <= t, `${wat}: ${a} tegenover ${b}`);
const O = new Ontwerp(P), plan = bereken(O);

// 1. het plan zelf: aantallen uit de proefverkaveling (DOSP pagina 119)
console.log(`het plan: ${nl(plan.won)} woningen, ${nl(plan.won * M2)} m2 wonen, ${nl(plan.vz)} m2 voorzieningen, ${nl(plan.plek)} parkeerplekken`);
dicht(plan.won, 1544, 1e-6, 'woningen'); dicht(plan.won * M2, 184160, .002, 'm2 wonen'); dicht(plan.vz, 11500, .001, 'voorzieningen'); dicht(plan.plek, 1661, .002, 'parkeren'); dicht(plan.plaats, 1661, .002, 'plekken in hubs en onder tuinen'); dicht(plan.hub, 1321, .001, 'plekken in hubs');
[463, 185, 433, 463].forEach((n, i) => dicht(plan.soort[i], n, .01, SOORT[i].naam)); // 30/12/28/30%
 dicht(som(MIX), 1, 1e-9, 'mix'); P.kamers.forEach((k, i) => { dicht(plan.kamers[i].won, k.won, .001, k.n); dicht(plan.kamers[i].plek, k.pp, .01, k.n + ' parkeren'); });
assert.equal(P.velden.length, 40); assert(P.blokken.every(b => P.velden.find(v => v.n === b.v)?.k === b.k), 'elk blok hoort bij een bouwveld in dezelfde kamer');
{ const r = regels(O, plan); console.log('regels:', r.L.map(q => `${q.naam}: ${q.nu} ${q.ok ? 'ok' : q.ok === null ? 'let op' : 'FOUT'}`).join(' | ')); assert(r.L.every(q => q.ok === true) && !r.mis.size, 'het plan voldoet aan alle regels'); }

// 2. grondwaarde: precies de verschillen uit de nota verevening van Waddinxveen, en verkoopprijzen die passen bij de nota kostenverhaal
const w = SOORT.map(s => GELD.sociaal + s.extra), von = SOORT.map((s, i) => (s.bvo * KOST.bouw * (1 + KOST.bij) + w[i]) * 1.21); SOORT.forEach((s, i) => console.log(`  ${s.naam.padEnd(16)} grond € ${nl(w[i])}, prijs incl. btw € ${nl(von[i])}`));
assert.deepEqual(w.map(x => x - w[0]), [0, 13000, 32000, 94000]); dicht(von[1], 285000, .05, 'middenhuur'); dicht(von[2], 355000, .05, 'betaalbare koop'); assert(von[2] < 435000, 'onder de prijsgrens van 2027');
dicht(KOST.bouw * (1 + KOST.bij), 216800 / 104 * KOST.index, .03, 'bouwkosten per m2 naast het EIB');

// 3. het saldo van het plan, zonder bijdragen, naast drie andere bronnen
const zonder = plan.saldo - plan.post.bijdrage, per = zonder / plan.won, b = band(plan); console.log('\nhet plan in geld'); for (const [k, v] of Object.entries(plan.post)) console.log('  ' + k.padEnd(13), mln(v).padStart(14)); console.log(`  saldo ${mln(plan.saldo)}, bandbreedte ${mln(plan.saldo - b)} tot ${mln(plan.saldo + b)}\n  zonder bijdragen ${mln(zonder)} = € ${nl(per)} per woning. EIB voor oude bedrijventerreinen: ongeveer € 14.000 in 2023, nu € ${nl(14000 * KOST.index)}`);
assert(per < -9000 && per > -20000, 'tekort per woning in de orde van het EIB'); dicht(som(Object.values(plan.post)), plan.saldo, 1e-9, 'optelling');
{ const los = som(plan.velden.map(v => v.saldo)) + plan.post.bijdrage; dicht(los, plan.saldo, .002, 'de bouwvelden tellen op tot het geheel'); }

// 4. varianten
console.log('\nvarianten'); const uit = {}; for (const [k, v] of Object.entries(VARIANT)) { v.maak(O); const u = uit[k] = bereken(O), r = regels(O, u), d = u.saldo - plan.saldo; console.log(`  ${v.naam.padEnd(18)} ${nl(u.won).padStart(6)} woningen, saldo ${mln(u.saldo).padStart(13)}, verschil ${mln(d).padStart(12)} (± ${mln(band(u, plan))}), parkeren ${nl(u.plek)}/${nl(u.plaats)}, hubs ${O.V.filter(q => q.hub).map(q => q.B[0].l).join(',')}, fout: ${r.L.filter(q => q.ok !== true).map(q => q.naam + ' ' + q.nu).join('; ') || 'niets'}`); }
dicht(uit.hoger.won, 2000, .06, 'met één laag erbij waar het mag: circa 2.000 woningen volgens het raadsvoorstel'); assert(uit.hoger.saldo > uit.plan.saldo && uit.sociaal.saldo < uit.plan.saldo); assert(Math.abs(uit.groen.won - uit.plan.won) < 1 && Math.abs(uit.groen.vz - uit.plan.vz) < 300, 'hoger en groener: evenveel woningen en voorzieningen als het plan'); assert(uit.groen.park > 15000 && Math.abs(uit.groen.saldo - uit.plan.saldo) < 3e6, 'park in plaats van gebouw kost weinig zolang er evenveel woningen komen');

// 5. de schuif: extra lagen komen precies op het gevraagde aantal uit
O.terug(); for (const doel of [1544, 1600, 1700, 1964, 2150, 2600]) { const u = bereken(O, doel), r = regels(O, u); assert(Math.abs(u.won - Math.max(doel, plan.won)) < 1, `schuif ${doel}: ${u.won}`); if (doel <= 2150) assert(!r.mis.size, 'tot 2.150 past het binnen de hoogteregels'); console.log(`  schuif ${doel}: ${nl(som(u.L.map((l, i) => l > P.blokken[i].l ? 1 : 0)))} blokken hoger, saldo ${mln(u.saldo)}, fout: ${r.L.filter(q => q.ok !== true).map(q => q.id).join(', ') || 'niets'}`); }

// 6. losse ingrepen
const doe = (f, wat) => { O.terug(); f(); const u = bereken(O), r = regels(O, u); console.log(`  ${wat}: ${nl(u.won - plan.won, 1)} woningen, ${mln(u.saldo - plan.saldo)}, fout: ${r.L.filter(q => q.ok !== true).map(q => q.id).join(', ') || 'niets'}`); return [u, r]; }; const v = O.veld(17); console.log();
{ const [u, r] = doe(() => v.B.forEach(b => O.til(b, 1)), 'bouwveld 17 één laag hoger'); assert(u.won > plan.won && !r.mis.size && !r.L.find(q => q.id === 'plek').ok, 'dan zijn er parkeerplekken te weinig'); hubsMee(O); assert(regels(O, bereken(O)).L.find(q => q.id === 'plek').ok, 'een hogere hub lost dat op'); }
{ const [, r] = doe(() => { v.B[0].l = 8; }, 'één blok naar 8 lagen'); assert(!r.mis.size); } { const [, r] = doe(() => { v.B[0].l = 8; v.B[1].l = 6; }, 'twee blokken hoger dan 5'); assert(r.mis.has(17)); } { const [, r] = doe(() => { v.B[0].l = 9; }, 'één blok naar 9 lagen'); assert(r.mis.has(17)); } { const [, r] = doe(() => { v.B[0].l = 2; }, 'één blok van 2 lagen'); assert(r.mis.has(17)); }
{ const [, r] = doe(() => O.V.forEach(q => { if (!q.hub) O.zetMix(q, 'vrij'); }), 'alles vrije sector'); assert(!r.L[0].ok && !r.L[1].ok && !r.L[2].ok && !r.L[3].ok); } { const [u] = doe(() => { v.f = 'park'; }, 'bouwveld 17 wordt park'); assert(u.won < plan.won && u.park === v.a); } { const [u] = doe(() => { v.f = 'voorziening'; }, 'bouwveld 17 wordt voorziening'); assert(u.vz > plan.vz + 3000); }
doe(() => { v.dek = true; }, 'bouwveld 17 parkeert onder de binnentuin'); { O.terug(); v.B[0].l = 7; O.zetMix(O.veld(9), 'sociaal'); O.veld(20).f = 'park'; const s = JSON.parse(JSON.stringify(O.uit())), a = bereken(O).saldo; O.terug(); O.in(s); assert.equal(bereken(O).saldo, a, 'bewaren en terughalen'); O.terug(); assert.equal(O.gewijzigd, 0); }

// 7. schuiven: elke post beweegt de goede kant op
for (const [k, x, teken] of [['prijs', 105, 1], ['bouw', 105, -1], ['grond', 130, -1], ['sociaal', 24000, 1], ['bijdrage', 15, 1]]) { const u = bereken(O, 0, { ...GELD, [k]: x }); console.log(`  ${k} naar ${x}: ${mln(u.saldo - plan.saldo)}`); assert(Math.sign(u.saldo - plan.saldo) === teken); }
{ const t = performance.now(); for (let i = 0; i < 50; i++) bereken(O, 1900); console.log(`\nrekentijd ${((performance.now() - t) / 50).toFixed(2)} ms`); }
console.log('ok');
