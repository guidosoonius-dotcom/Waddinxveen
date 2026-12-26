// node pipeline/toets-verkeer.mjs — toetst het rekenhart van de maquette zonder browser, en legt de uitkomsten naast Goudappel en de provincie
import fs from 'fs'; import assert from 'assert';
import { Net, wachtrij, marge, vraag, weerstand, AANNAMES, BRUG_NU, BEDRIJF_NU, GROEI, GETELD, GOUDAPPEL_BRUG, OEVERS, GEEN_RIJ, TOTAAL_PLAN } from '../maquette/verkeer.js';
const lees = f => JSON.parse(fs.readFileSync(new URL('../maquette/data/' + f, import.meta.url))), d = lees('wegennet.json'), p = lees('plan.json'), dorp = lees('dorp.json');
const net = new Net(d), m = AANNAMES.mijden, z = q => [q.reduce((s, c) => s + c[0], 0) / q.length, q.reduce((s, c) => s + c[1], 0) / q.length], som = L => L.reduce((s, b) => s + b.ritten, 0), nl = v => Math.round(v).toLocaleString('nl-NL');
assert(net.intern > .2 && net.intern < .5 && Math.abs(net.poorten.reduce((s, q) => s + q[3], net.intern) - 1) < 1e-9, 'aandelen van poorten en dorp tellen op tot 1');
for (const k of p.kamers) { k.knoop = net.wijk[k.n]; k.knoopNu = net.knoopBij(...z(k.p), 'Noordkade'); assert(k.knoop >= 0 && net.scc.has(k.knoop)); }

// het plan: woningen, blokken en hubs
assert(Math.abs(p.kamers.reduce((s, k) => s + k.won, 0) - TOTAAL_PLAN) < 2, 'woningen per kamer tellen op tot het plan');
for (const [i, k] of p.kamers.entries()) { const b = p.blokken.filter(b => b.k === i && b.s !== 'hub').reduce((s, b) => s + b.a * b.l, 0); assert(Math.abs(b / k.bvo - 1) < .02, `${k.n}: vloeroppervlak binnen 2% van het plan`); }
assert.equal(p.kamers.reduce((s, k) => s + k.hub, 0), 1321, 'plekken in de hubs'); assert(p.blokken.every(b => b.l <= (b.s === 'accent' ? 10 : 8)), 'spelregels hoogte');

// aantal ritten: de prognose van Goudappel
for (const [won, prognose] of [[1500, 9500], [2150, 11900]]) { const v = vraag(p.kamers, won, AANNAMES); console.log(won, 'woningen:', nl(som(v.nieuw)), 'ritten per etmaal, Goudappel', nl(prognose), '| nu', nl(som(v.weg))); assert(Math.abs(som(v.nieuw) / prognose - 1) < .005); assert(Math.abs(som(v.weg) - BEDRIJF_NU) < 1); }
for (const won of [0, 206, 520, 1100, 1544]) { const v = vraag(p.kamers, won, AANNAMES); assert(Math.abs(som(v.weg) + som(v.blijft) - 2700) < 1e-6, 'elk bedrijf vertrekt of blijft'); }
assert.equal(som(vraag(p.kamers, 0, AANNAMES).nieuw), 0); assert.equal(som(vraag(p.kamers, 0, AANNAMES).weg), 0);

// de routes zelf: losse routes tellen op tot het totaal per vak, niemand rijdt tegen het verkeer in
const { nieuw, weg } = vraag(p.kamers, TOTAAL_PLAN, AANNAMES), straal = (F, id) => net.meet[id].reduce((s, e) => s + F[e], 0);
for (const [plek, knip] of [['geen', false], ['noordkade', true]]) { net.oever(plek, knip); const F = new Float64Array(net.v.length), b = nieuw[0]; let n = 0;
  net.ritten(b, m, (q, r, s, doel, kant) => { const [L, start] = net.route(b.knoop, r, s, doel, kant); let k = start; for (const e of L) { const v = net.v[e]; assert(!v.uit && (v.a === k ? v.r !== 2 : v.b === k && v.r !== 1), 'rijrichting'); k = v.a === k ? v.b : v.a; F[e] += q; } assert.equal(k, r ? b.knoop : doel.u, 'de route komt aan'); n++; });
  const T = net.verdeel([b], m).F; let scheef = 0; F.forEach((f, i) => scheef = Math.max(scheef, Math.abs(f - T[i]))); console.log(`${plek}${knip ? ' met knip' : ''}: ${nl(n)} routes, grootste verschil met de telling per vak ${scheef.toExponential(1)}`); assert(scheef < 1e-6); if (knip) assert.equal(T[net.knip], 0, 'niemand rijdt door de knip'); }

// alles bij elkaar, zoals app.js het optelt: ritten van de wijk, min de bedrijven, plus huidig verkeer dat een andere weg kiest
net.oever('geen'); const v = net.verdeel(weg, m), w0 = wachtrij(BRUG_NU, AANNAMES);
const stand = (k, knip = false, g = 1) => { const o = OEVERS[k], [straf, mijden] = weerstand(o, m); net.oever(o.plek, knip, straf); const n = net.verdeel(nieuw, mijden), F = n.F.map((f, i) => f - v.F[i]), S = dorp[(k === 'bos' ? 'geen' : k) + (knip ? '+knip' : '')] || []; for (let i = 0; i < S.length; i += 2) F[S[i]] += S[i + 1] * g; const t = BRUG_NU * g + F[net.brug] + (o.deel || 0) * BRUG_NU * g; return { o, n, F, t, rij: o.vrij ? GEEN_RIJ : wachtrij(t, AANNAMES) }; };
console.log('\nin 2040, de maquette naast Goudappel'.padEnd(43), 'zonder knip'.padStart(16), 'met knip'.padStart(18));
const A = stand('geen'), B = stand('geen', true), regel = (n, a, b, g) => console.log('  ' + n.padEnd(38), `${nl(a)} (${nl(g[0])})`.padStart(17), `${nl(b)} (${nl(g[1])})`.padStart(18));
regel('Hefbrug', A.t, B.t, GOUDAPPEL_BRUG); assert(Math.abs(A.t / GOUDAPPEL_BRUG[0] - 1) < .05 && Math.abs(B.t / GOUDAPPEL_BRUG[1] - 1) < .05, 'hefbrug hoogstens 5% naast Goudappel');
const uit = {}; for (const [n, g] of Object.entries(GETELD)) { const f = q => Math.max(0, g.nu + (g.randweg || 0) + straal(q.F, g.id)); uit[g.id] = [f(A), f(B)]; regel(n, f(A), f(B), g.goudappel); }
assert(Math.abs(uit.oranjelaan[0] / 5000 - 1) < .1 && uit.oranjelaan[1] < 700, 'Oranjelaan'); assert(Math.abs(uit.stolberglaan[0] / 7500 - 1) < .05 && Math.abs(uit.stolberglaan[1] / 11000 - 1) < .15, 'Juliana van Stolberglaan'); assert(uit.zwijgerlaan[1] > uit.zwijgerlaan[0] && uit.zwijgerlaan[0] > 2500, 'Willem de Zwijgerlaan: zelfde richting, maar hier drukker dan bij Goudappel');
const deel = A.n.brug / A.n.tot; console.log(`  van de ritten van de wijk gaat ${(deel * 100).toFixed(0)}% over de hefbrug`); assert(deel > .24 && deel < .33);

// hoge groei: de provincie (RVMH 5.0) komt in 2040 op 15.900, en met de tunnel bij het Gouwebos op 15.100
const gh = GROEI.hoog.brug / BRUG_NU, H = stand('geen', false, gh).t, HB = stand('bos', false, gh).t; console.log(`\nbij hoge groei: hefbrug ${nl(H)} (provincie 15.900), met de tunnel bij het Gouwebos ${nl(HB)} (provincie 15.100)`); assert(Math.abs(H / 15900 - 1) < .02 && Math.abs(HB / 15100 - 1) < .03);

console.log('\n' + 'zonder wijk'.padEnd(24), nl(BRUG_NU), 'per etmaal,', w0.n.toFixed(0), 'wachtend, herstel', w0.herstel.toFixed(1), 'min');
for (const k in OEVERS) for (const knip of [false, true]) { const { o, n, t, rij: w, F } = stand(k, knip); console.log((o.naam + (knip ? ' + knip' : '')).padEnd(30), nl(t).padStart(6), `(${((t / BRUG_NU - 1) * 100).toFixed(0)}%),`, o.vrij ? 'niemand wacht' : `${w.n.toFixed(0)} wachtend, herstel ${w.herstel.toFixed(1)} min, wachttijd ${((w.verlies / w0.verlies - 1) * 100).toFixed(0)}%`, `| ${(n.brug / n.tot * 100).toFixed(0)}% van de wijk over de hefbrug`, net.extra >= 0 ? `, nieuwe verbinding ${nl(F[net.extra] + (o.trekt || 0))}` : ''); assert(o.vrij ? t > A.t : t <= A.t + 1e-6); }

// wachtrij: de provincie simuleerde de ochtendspits bij 13.400 per etmaal, met het verkeerslicht zoals het nu staat (achtergrondrapport verkeer, MER N207 Zuid, kruispunt 13).
// Na de eerste opening staat de Kerkweg-Oost over de volle 400 meter vol, "en blijft gedurende de rest van de spits onveranderd". In de avond kan het licht de rij ook niet wegwerken nadat de opening voorbij is
// De provincie rekende met vijf openingen in de avondspits, dus om de 24 minuten
const vijf = { ...AANNAMES, tussen: 24 }, druk = wachtrij(13400, vijf), file = druk.n * .55 * 7.5; console.log(`\nbij 13.400 per etmaal: ${file.toFixed(0)} m file op de Kerkweg-Oost (provincie: 400 m), en die staat er ${druk.herstel.toFixed(0)} minuten (provincie: de rest van de spits)`); assert(Math.abs(file - 400) < 40 && druk.herstel > 60 && druk.rest > 30);
assert(Math.abs(w0.over(AANNAMES.dicht) - w0.n) < 1e-9 && w0.over(AANNAMES.dicht + w0.herstel + .01) === 0); { let som = 0; for (let t = 0; t < AANNAMES.tussen; t += .005) som += w0.over(t) * .005 / 60; assert(Math.abs(som / w0.verlies - 1) < .005, 'de wachttijd samen is de oppervlakte onder de lijn'); }
// hoe zeker is dat? Het licht is een schatting: 100 auto's per uur meer of minder maakt voor de minuten veel uit, voor de conclusie niet
for (const licht of [1100, 1200, 1300]) { const a = { ...AANNAMES, licht }, [x, y] = [BRUG_NU, A.t].map(e => wachtrij(e, a)), meer = y.verlies / x.verlies - 1; console.log(`  licht ${licht} per uur: rij weg na ${x.herstel.toFixed(0)} minuten, met de wijk ${y.herstel.toFixed(0)}. Bij de volgende opening staan er nog ${x.rest.toFixed(0)} en ${y.rest.toFixed(0)}. Wachttijd +${(meer * 100).toFixed(0)}%`); assert(meer > .5 && y.herstel > 1.7 * x.herstel, 'bij elk licht staat er met de wijk veel langer een rij'); }
// de tabel op de pagina: hoelang de rij blijft staan met andere aannames
{ const html = fs.readFileSync(new URL('../maquette/index.html', import.meta.url), 'utf8'), T = html.slice(html.indexOf('id="gevoelig"')), rijen = [...T.slice(0, T.indexOf('</table>')).matchAll(/<tr><td>(.*?)<\/td><td[^>]*>(.*?)<\/td><td[^>]*>(.*?)<\/td><\/tr>/g)].map(q => q.slice(1));
  const wat = [{}, { licht: 1250 }, { licht: 1050 }, { dicht: 4 }, { dicht: 6 }, { tussen: 24 }, { spits: 8 }, { spits: 9 }, { wijk: 12700 }], zeg = r => r.rest > .5 ? 'Nog niet weg als de brug weer opengaat' : marge(r.herstel).join(' tot ') + ' minuten'; assert.equal(rijen.length, wat.length, 'elke rij van de tabel wordt nagerekend'); console.log('\nhoelang de rij blijft staan, zoals op de pagina');
  wat.forEach(({ wijk = A.t, ...d }, i) => { const a = { ...AANNAMES, ...d }, [x, y] = [BRUG_NU, wijk].map(e => zeg(wachtrij(e, a))); console.log(`  ${rijen[i][0].slice(0, 86).padEnd(88)} ${x} | ${y}`); assert.deepEqual(rijen[i].slice(1), [x, y], rijen[i][0]); }); }
console.log('ok');
