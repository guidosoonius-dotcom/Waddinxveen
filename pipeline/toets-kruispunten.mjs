// node pipeline/toets-kruispunten.mjs — klopt het rekenwerk van de kruispunten, de twee wegvragen en de dichte hefbrug, en past het bij wat Goudappel en de provincie vonden?
import fs from 'fs'; import assert from 'assert'; import { Net, wachtrij, AANNAMES, BRUG_NU, LICHT } from '../maquette/verkeer.js'; import { beoordeel, wacht, SPITS } from '../maquette/kruispunten.js'; import { Stromen } from '../maquette/stromen.js'; import { verdeel, aandelen, ingehaald, GROEP, HEF, RIJ } from '../maquette/scenario.js'; import { fietsers, waarIs, pontplek, schipplek, RONDE, OVER } from '../maquette/pont.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), P = lees('kruispunten.json'), X = lees('scenario.json'), net = new Net(lees('wegennet.json')), S = new Stromen(P, net), nr = id => { const i = P.K.findIndex(k => k.id === id); assert(i >= 0, id); return i; }, k2 = v => v.toFixed(2).replace('.', ','), nl = v => Math.round(v).toLocaleString('nl-NL'), som = L => L.reduce((a, b) => a + b, 0);

console.log('Rekenregels'); {
  for (const n of ['woon', 'werk', 'door']) for (const t of [0, 1]) { const d = (SPITS[n][0][t] + SPITS[n][1][t]) / 2; assert(d > .05 && d < .11, `${n}: ${d}`); }
  for (let q = 100; q < 1500; q += 100) assert(wacht(q + 100, 1000) > wacht(q, 1000), 'meer auto’s, langer wachten'); assert(wacht(1, 1000) < 5);
  const vier = v => [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => i === j ? 0 : v)), R = { soort: 'rotonde', takken: [['a', 0, '1'], ['b', 90, '1'], ['c', 180, '1'], ['d', 270, '1']] }, L = [50, 100, 150, 200].map(v => beoordeel(R, vier(v), false));
  L.forEach((r, i) => { assert(Math.abs(r.q - 12 * [50, 100, 150, 200][i]) < 1e-6, 'elke auto telt een keer mee'); assert(Math.max(...r.takken.map(t => t.vol)) - Math.min(...r.takken.map(t => t.vol)) < 1e-9, 'gelijke takken, gelijke drukte'); if (i) assert(r.vol > L[i - 1].vol); });
  // Bovy, met de hand: 450 per tak, waarvan er op de ring 450 langsrijden en 450 vlak ervoor afgaan. Plaats 1500 - 8/9 x (450 + .4 x 450) = 940
  const hand = 450 * 1.08 / (1500 - 8 / 9 * (450 * 1.08 * 1.4)); assert(Math.abs(L[2].vol - hand) < .002, `${L[2].vol} ${hand}`); console.log(`  ok   rotonde met 450 auto’s per uur per tak: ${k2(L[2].vol)} vol, met de hand ${k2(hand)}`);
}

console.log('\nElk kruispunt'); { // wat erin komt gaat er ook uit, en de spits past bij het etmaal
  const D = {}; for (const basis of ['nu', 'straks']) { const A = S.van(basis); P.K.forEach((k, j) => { if (k.straks && !k.straks.soort && basis === 'nu') return; for (const t of [0, 1]) { const T = S.bocht.tabel(A.S[t], j), r = beoordeel(k, T, basis === 'straks'); assert(T.flat().every(q => q >= 0) && r.takken.every(q => q.c > 0 && q.wacht >= 0 || !q.q), k.id); assert(Math.abs(som(T.flat()) - r.q) < 1, k.id); (D[k.id] ??= []).push(som(T.flat())); } }); }
  const F = S.van('straks').F, L = P.K.map(k => { const dag = som(k.rand.map(([v]) => F[S.ix.get(v)] ?? NaN)) / 2, spits = D[k.id].at(-1); return dag > 3000 ? [k.id, spits / dag] : null; }).filter(q => q && isFinite(q[1])); if (L.length) { const a = L.map(q => q[1]).sort((x, y) => x - y); console.log(`  avondspits is ${k2(a[0] * 100)} tot ${k2(a.at(-1) * 100)}% van het etmaal, midden ${k2(a[a.length >> 1] * 100)}% (${a.length} kruispunten)`); assert(a[a.length >> 1] > .07 && a[a.length >> 1] < .11); }
  console.log(`  ok   ${P.K.length} kruispunten, ${P.vak.length} wegvakken`);
}

const oordeel = (basis, id) => { const A = S.van(basis), j = nr(id); return [0, 1].map(t => beoordeel(P.K[j], S.bocht.tabel(A.S[t], j), basis === 'straks')); };
console.log('\nVolheid in ochtend en avond in 2035 met de Bentwoudlaan, naast het verkeersrapport bij het MER van de N207 Zuid (hoge groei)');
for (const [id, o, a] of [['stuurmanweg', .46, .52], ['randweg', .48, .72], ['noordeinde', .31, .5]]) { const r = oordeel('straks', id).map(q => q.vol); console.log(`  ${id.padEnd(16)} ${k2(r[0])} ${k2(r[1])}   MER ${k2(o)} ${k2(a)}`); assert(Math.abs(r[0] - o) < .17 && Math.abs(r[1] - a) < .1, id); }
for (const [id, s] of [['hoogeveenseweg', 10], ['zijde', 20]]) { const r = oordeel('straks', id).map(q => q.wacht); console.log(`  ${id.padEnd(16)} ${r.map(q => Math.round(q) + ' s').join(' ')}   MER: minder dan ${s} seconden`); assert(Math.max(...r) < s); }

console.log('\nOverbelast in 2035 volgens Goudappel (verkeersberekeningen N207 Zuid, 2019), met en zonder de Bentwoudlaan dezelfde kruispunten');
for (const [id, naam] of [['hefbrug', 'lichten bij de hefbrug'], ['moordrechtboog', 'lichten Moordrechtboog bij de A12'], ['vredenburghlaan', 'lichten Vredenburghlaan'], ['goudsepoort', 'rotonde ten oosten van de Coenecoopbrug']]) { const [z, m] = ['zonder', 'straks'].map(b => Math.max(...oordeel(b, id).map(q => q.vol))); console.log(`  ${naam.padEnd(42)} zonder ${k2(z)}, met ${k2(m)}`); assert(m > .8, `${id} is ook hier (bijna) vol`); assert(Math.abs(m - z) < .1, 'de weg maakt hier weinig uit'); }
const vast = P.K.filter((k, j) => !k.niet && oordeel('straks', k.id).some(r => r.klasse === 2)).map(k => k.id); console.log('  hier vast:', vast.join(', '), '(de Sterrenlaan staat niet in de lijst van Goudappel, dus dat is onzeker)'); assert(vast.includes('hefbrug') && vast.includes('moordrechtboog') && vast.length <= 4);

console.log('\nNu, naast de Wegenscan van de gemeente (2021): bij deze kruispunten is een weg voor 80 tot 90% vol'); {
  const ids = ['hefbrug', 'dreef_kanaaldijk', 'coenecoop', 'moordrechtboog', 'n452', 'kanaalstraat', 'vredenburghlaan', 'wilhelminasingel'], v = ids.map(id => Math.max(...oordeel('nu', id).map(q => q.vol))); ids.forEach((id, i) => console.log(`  ${id.padEnd(18)} ${k2(v[i])}`));
  assert(v.filter(q => q > .55).length >= 6, 'de meeste zijn hier ook druk'); console.log(`  ${v.filter(q => q > .55).length} van de ${ids.length} zitten hier boven 0,55. Te rustig in de maquette: ${ids.filter((_, i) => v[i] <= .6).join(' en ')}`);
}

console.log('\nHoeveel auto’s van en naar de hefbrug het verkeerslicht aankan'); { // al het brugverkeer groeit gelijk op tot het rondje vol is. Eén keer per rondje: linksaf en rechtdoor vanaf Gouda of andersom, dan het dorp uit, dan de Brugweg
  const j = nr('hefbrug'), kan = (Q, C) => { let lo = .2, hi = 4; const vol = f => { const q = Q.map((R, i) => R.map((v, k) => v * (i === 3 || k === 3 ? f : 1) * 1.08)); return Math.max(q[2][3] / 1700 + q[0][2] / 1900, (q[2][0] + q[2][1]) / 1750 + q[0][1] / 1700) + (q[3][0] + q[3][1] + q[3][2]) / 1750 + Math.max(6 / C, (q[1][0] + q[1][2] + q[1][3]) / 1750); }; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (vol(m) < 1 - 4 * LICHT.wissel / C) lo = m; else hi = m; } return lo * (som(Q[3]) + som(Q.map(r => r[3]))); };
  for (const [naam, o] of [['nu', { nu: true }], ['2035', { jaar: 2035 }]]) { const Q = S.bocht.tabel(S.stand(o).S[1], j), L = [90, 120, 150].map(C => kan(Q, C)); console.log(`  ${naam.padEnd(5)} avondspits, rondje van 90, 120 en 150 seconden: ${L.map(nl).join(', ')} per uur (aanname ${nl(AANNAMES.licht)})`); assert(L[0] < L[1] && L[1] < L[2] && Math.abs(L[naam === 'nu' ? 1 : 2] - AANNAMES.licht) < 100); }
}

console.log('\nBouwplannen en oeververbindingen'); {
  const tel = o => [0, 1].map(t => S.tel(S.kruispunten(S.stand(o), t))), alles = { jaar: 2045, brug: 12300 }; const A = tel(alles), B = tel({ ...alles, weg: false }), C = tel({ ...alles, uit: new Set(P.plannen.map(p => p.id)) });
  console.log(`  2045, avond: vlot, druk en vast ${A[1].join(', ')} | zonder de Bentwoudlaan ${B[1].join(', ')} | zonder de ${P.plannen.length} andere bouwplannen ${C[1].join(', ')}`); assert(B[1][0] < A[1][0] - 3 && C[1][0] >= A[1][0], 'zonder de weg lopen er meer kruispunten vol, zonder bouwplannen minder');
  for (const p of P.plannen) { const r = [...p.nieuw[0]].filter((_, i) => i % 2); assert(r.some(q => q > 0), p.id); assert(p.van < p.tot, p.id); }
}

console.log('\nBrugweg en Bentwoudlaan'); {
  for (const [n, id] of [['brugweg', 'brugweg'], ['west', 'bentwoudlaan']]) for (const s of ['nu', 'straks', 'zonder']) { const k = P.kies[id][s]; if (!k || !som(k.W.flat())) continue; const a = aandelen(k.W, n); assert(Math.abs(som(a) - 1) < 1e-9 && a.every(q => q >= 0) && a.length === GROEP[n].length); assert.equal(som(verdeel(a, 20)), 20); }
  assert.deepEqual(verdeel([.5, .3, .2], 10), [5, 3, 2]); assert(ingehaald(150, 40) > ingehaald(150, 32) && ingehaald(0, 40) === 0);
  const weg = n => X.brugweg.wegen.find(w => w[0] === n)?.slice(1) ?? assert.fail(n), i = Object.fromEntries(X.brugweg.standen.map((s, i) => [s, i])), b = weg('Brugweg'), bl = weg('Bloemendaalseweg'), nw = weg('Nieuwe weg'), mb = weg('Middelburgseweg'), ruim = X.brugweg.ruim;
  console.log(`  Brugweg ${b.map(nl).join(' | ')}`); console.log(`  Bloemendaalseweg ${bl.map(nl).join(' | ')}`); console.log(`  nieuwe weg ${nw.map(nl).join(' | ')}`); console.log(`  Middelburgseweg ${mb.map(nl).join(' | ')}`); console.log(`  ${X.brugweg.standen.join(' | ')} | ruimte zonder knip ${JSON.stringify(ruim)}`);
  for (const k of ['weg', 'weg2']) assert(ruim[k][0] < b[i[k]] && b[i[k]] < ruim[k][1] && ruim[k][1] < b[i.straks], 'de weg alleen helpt, en de uitkomst ligt binnen de ruimte: ' + k); assert(b[i.weg] < b[i.weg2], 'de route naar de N207 helpt zonder knip meer dan die langs de A12');
  assert(b[i.knip] / b[i.straks] < .5 && b[i.knip] / b[i.straks] > .1 && b[i.knip] === b[i.wegknip] && b[i.knip] === b[i.weg2knip], 'met een knip gaat er 50 tot 90% af'); assert(bl[i.knip] > bl[i.straks] + 1000 && bl[i.wegknip] < bl[i.straks] + 200 && bl[i.weg2knip] < bl[i.straks] + 200, 'de nieuwe weg houdt de Bloemendaalseweg rustig');
  assert(mb[i.wegknip] > mb[i.straks] + 1500 && mb[i.weg2knip] < mb[i.straks] + 50, 'alleen de route naar de N207 gaat over de Middelburgseweg');
  // de provincie rekende in 2020 de route langs de A12 met een knip door (maatregel W24, RVMH 3.2, 2030 Hoog): 1.200 auto's op de nieuwe weg en 500 door Reeuwijk-Dorp, op de Brugweg de helft van zo'n 800 over
  assert(Math.abs(b[i.weg2knip] - 400) < 150 && Math.abs(nw[i.weg2knip] / 1700 - 1) < .25, 'past bij de berekening van de provincie');
  assert(Math.abs(b[i.nu] / 2100 - 1) < .05, 'nu ruim 2.000 per dag');
  const H = X.west.huizen.filter(h => h[2]), j = Object.fromEntries(X.west.standen.map((s, i) => [s, i + 3])), top = s => Math.max(...H.map(h => h[j[s]])); console.log(`  't Suyt, hoogste gevel: nu ${k2(top('nu'))} dB, met de weg ${k2(top('met'))}, zonder scherm en stil asfalt ${k2(top('kaal'))}`);
  // het akoestisch onderzoek (2022) komt aan de rand van 't Suyt op 48,2 dB na de aftrek van 2 dB, dus 50,2 zonder die aftrek. Zonder maatregelen 54,4 en 56,4
  assert(Math.abs(top('met') - 50.2) < 2 && Math.abs(top('kaal') - 56.4) < 2, 'past bij het geluidsonderzoek van de provincie');
}

console.log('\nDe hefbrug maanden dicht'); {
  const A = Object.fromEntries(Object.entries(HEF).map(([k, o]) => [k, S.stand({ brug: BRUG_NU, ...o })])), F = (k, v) => S.F(A[k], v), COEN = 1105, vol = k => S.tel(S.kruispunten(A[k], 1)), j = nr('hefbrug'), PAAR = [['open', 'voor', 'nu'], ['openna', 'na', 'straks']];
  for (const [o, d, s] of PAAR) { const D = P.dicht[s], w = Object.values(D.waar), K = P.kies.hefbrug[s];
    assert(F(d, net.brug) === 0 && Math.abs(F(o, net.brug) - BRUG_NU) < 1, 'geen auto over de brug'); assert([A[d].F, ...A[d].S].every(X => X.every(q => q >= 0)), 'nergens minder dan niets'); assert(Math.abs(som(w) - BRUG_NU) < 5, 'elke auto vindt een andere weg');
    assert(K.F.every((q, i) => q + D.F[i] >= -25), 'wie omrijdt, haalt nergens meer verkeer weg dan er reed'); const T = [0, 1].map(t => S.bocht.tabel(A[d].S[t], j)); assert(T.every(t => som(t[3]) + som(t.map(r => r[3])) < 15), 'bij de brug slaat niemand meer af');
    assert(D.min > 2 && D.min < 4 && Math.abs(som(D.lang) - BRUG_NU) < 5); const a = aandelen(K.W, 'hefbrug'); assert(Math.abs(som(a) - 1) < 1e-9 && a.length === GROEP.hefbrug.length && a.at(-1) < .15, 'vooral verkeer van of naar Waddinxveen, zoals de provincie zag (EB-25014257)');
    const [x, y] = [o, d].map(k => wachtrij(F(k, COEN), { ...AANNAMES, dicht: RIJ })); assert(y.n > x.n); const [ra, rb] = [o, d].map(k => S.kruispunten(A[k], 1)[nr('kouwehoek')].takken[1].vol); assert(rb > ra + .1 && rb < 1, 'de rotonde aan de dorpskant van die brug raakt voller'); console.log(`  ${HEF[d].jaar}: Coenecoopbrug ${nl(F(o, COEN))} → ${nl(F(d, COEN))}, rij als die opengaat ${nl(x.n)} → ${nl(y.n)} auto’s, rotonde ernaast ${nl(ra * 100)} → ${nl(rb * 100)}% vol | druk of vast in de avond ${vol(o)[1] + vol(o)[2]} → ${vol(d)[1] + vol(d)[2]} | gemiddeld ${k2(D.min)} minuten langer, ${k2(som(D.lang.slice(5)) / som(D.lang) * 100)}% minstens vijf`); }
  const druk = k => vol(k)[1] + vol(k)[2]; assert(druk('voor') >= druk('open') + 3 && druk('na') <= druk('openna') + 1 && druk('na') < druk('open'), 'vóór de Bentwoudlaan komen er drukke kruispunten bij, erna niet');
  assert.equal(Math.round((P.proef.hefbrug / BRUG_NU - 1) * 100), 39, 'zo staat het in scenario.js'); console.log(`  de zomer van 2025, met de Coenecoopbrug dicht: hefbrug ${nl(BRUG_NU)} → ${nl(P.proef.hefbrug)}, N207 ten zuiden ervan ${nl(P.proef.n207_zuid)}`); assert(P.fiets > 5500 && P.fiets < 7000); console.log(`  met de fiets ${nl(P.fiets)} meter om`);
  // de pont: niemand staat op het water, niemand springt, en de pont en het schip zitten elkaar niet in de weg
  const L = fietsers(); assert.equal(L.length, som(OVER.map(o => o[3]))); let snel = 0; for (const f of L) { assert(f.K.every((k, i) => !i || k[0] >= f.K[i - 1][0] - 1e-9), 'de tijd loopt vooruit'); let v = null; for (let t = 0; t <= RONDE; t += .1) { const w = waarIs(f, t); if (w && v) snel = Math.max(snel, Math.hypot(w[0] - v[0], w[1] - v[1]) / .1); v = w; } }
  for (let t = 0; t < RONDE; t += .1) { const s = schipplek(t); if (s !== null && Math.abs(s) < 30) assert.equal(pontplek(t), pontplek(t + .1), 'de pont ligt stil als er een schip langskomt'); } assert(snel < 8, `${snel}`); console.log(`  pont: ${L.length} fietsers per ronde, hooguit ${k2(snel)} meter per tel`);
}
console.log('ok');
