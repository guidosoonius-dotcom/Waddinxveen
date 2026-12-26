// Presentatie voor het grote scherm. Op het beginscherm kies je een van vier plannen. De Noordkade begint met een film van Waddinxveen door de jaren, elk plan heeft een vaste route langs een paar haltes.
// Elk cijfer komt bij het openen uit dezelfde rekenmodellen als het paneel. De scène zit in wereld.js, app.js geeft de toestand T en wat hulpjes mee.
import { OEVERS, GETELD, GOUDAPPEL_BRUG, AANNAMES, TOTAAL_PLAN, keer, marge } from './verkeer.js';
import { START, EIND, planning } from './planning.js';
import { DUUR, JAREN, CAMERA, SCENE, AVOND, SCHIP, gebouwen, tekst, tussen, zacht } from './film.js';
import { GELD, VARIANT, Ontwerp, bereken, regels, band } from './budget.js';
import { NORM, PLEK, KIND_START } from './behoefte.js';
import { LOOP, GELUID } from './wereld.js';
import { VZ } from './voorzieningen.js';
import { GL } from './geluid.js';
import { maakMuziek } from './muziek.js';

const $ = id => document.getElementById(id);

// de plannen op het beginscherm: naam, hoever het is, waar het om gaat, en de plek op de kaart. De route van de Noordkade staat hieronder, die van de andere drie in verhalen.js
const PLANNEN = [
  ['noordkade', 'Noordkade', `Bouw vanaf ${START}`, 'Een nieuwe wijk langs de Gouwe. Kan de hefbrug het extra verkeer aan?', 1590, 1950, -.6],
  ['brugweg', 'Brugweg', 'Nog geen besluit', 'Een smalle weg met veel verkeer. Wat helpt: een knip, een nieuwe weg of allebei?', 2300, 826, 1],
  ['bentwoudlaan', 'Bentwoudlaan', 'Open eind 2029', 'Een nieuwe weg langs de westkant. Waar wordt het rustiger, en waar drukker?', -400, 1600, -1],
  ['hefbrug', 'Hefbrug', 'Tussen 2028 en 2030', 'De brug gaat dicht voor onderhoud. Waar rijden 10.500 auto’s dan heen?', 1500, 834, -1],
];

// ---- de presentatie
export function maakPresentatie({ W, T, sim, bouw, voorz, geluid, maak, nl, rond, erbij, KEN, app }) {
  const NASTAAN = 9, rust = matchMedia('(prefers-reduced-motion: reduce)').matches, P = W.P, huis = $('presentatie'), kolom = $('pr-kolom'), plint = $('pr-plint'), balk = $('pr-balk'), lijf = document.body;
  let aan = false, zelf = false, plek = null, film = null, C = null, tellen = null, oud = null, hoger = false, licht = 0, lichtDoel = 0, zweef = null, tellers = [], vorig = null, wekker = null, beurt = 0, verhaal = 'noordkade', wegen = null, onderweg = false; // plek: 'start', 'film' of het nummer van een stap. verhaal: welk plan
  const V = {}, gezien = new Set();
  const maat = { u: 10, links: 0, onder: 0, breed: true, smal: false }, e = maak, mln = v => `€ ${nl(Math.round(Math.abs(v) / 1e6))} miljoen`, zo = n => n < 20 ? nl(n) : nl(rond(n, 10)), klein = v => v <= 500 ? 'minder dan 500' : nl(rond(v, 50)), min = m => `${marge(m).join(' tot ')} min`, lengte = m => marge(m).reduce((s, q) => s + q, 0) / marge(m).length, opsom = L => L.length > 1 ? `${L.slice(0, -1).join(', ')} en ${L.at(-1)}` : L.join('');

  const spits = (g, A) => { const L = g.S.kruispunten(A, 1).map((r, i) => r && { klasse: r.klasse, naam: g.P.K[i].kort }).filter(Boolean).sort((a, b) => b.klasse - a.klasse); return { L, n: L.length, druk: L.filter(r => r.klasse === 1).length, vol: L.filter(r => r.klasse === 2) }; }, bijDe = L => opsom(L.map(r => 'de ' + (r.naam === 'Hefbrug' ? 'hefbrug' : r.naam))); // de avondspits op alle kruispunten

  // ---- alle cijfers, met het plan zoals het er ligt: de hele wijk in 2045, geen extra verbinding, geen knip
  const wacht = ms => new Promise(k => setTimeout(k, ms));
  async function telAlles() {
    const heel = app.laadGemeente(), c = {}, s = app.stand(), u = s.uitk, ids = Object.values(GETELD).map(g => g.id), straten = () => Object.fromEntries(Object.entries(GETELD).map(([n, g]) => [g.id, app.straat(n)]));
    c.won = bouw.N; c.inw = rond(u.w * KEN.inw, 50); c.nu = rond(s.basis, 50); c.bij = rond(s.extra, 50); c.straks = rond(s.basis + s.extra, 50); c.pct = s.extra / s.basis * 100; c.aandeel = u.brug / u.tot * 100;
    c.wachtNu = u.nu.n; c.wacht = u.straks.n; c.herstelNu = u.nu.herstel; c.herstel = u.straks.herstel;
    const open = straten(); while (!Object.keys(OEVERS).every(k => app.VAR()[k]?.stand === app.stand().stand)) await wacht(15); // de andere varianten komen er een voor een bij
    c.over = Object.fromEntries(Object.entries(app.VAR()).filter(([k]) => OEVERS[k]).map(([k, q]) => [k, { dag: rond(s.basis + q.extra, q.o.ruw ? 500 : 50), n: q.rij.n, scheelt: q.extra - s.extra }]));
    T.over = 'tunnel'; app.reken(true); c.tunnel = rond(app.stand().uitk.nieuw, 500); T.over = 'geen'; T.knip = true; app.reken(true); const dicht = straten(); T.knip = false; app.reken(true); c.knip = ids.map(id => [id, open[id], dicht[id]]);
    c.school = Math.round(voorz.B.nodig.s1); c.zorg = Math.round(voorz.B.nodig.zorg); c.lln = voorz.B.lln(EIND);
    const o = new Ontwerp(P); VARIANT.hoger.maak(o); const v = bereken(o, 0, T.geld), p = bouw.af; c.saldo = p.saldo; c.marge = band(p); c.hoger = { won: rond(v.won, 1), bij: rond(bouw.brug(v), 50), saldo: v.saldo }; const telR = (ont, som) => { const L = regels(ont, som).L.filter(r => !r.streven); return [L.filter(r => r.ok).length, L.length]; }; c.regels = telR(bouw.O, p); c.hoger.regels = telR(o, v);
    try { await Promise.race([geluid.laad(), wacht(12000).then(() => { throw new Error('geluid laadt te traag, de route slaat het over'); })]); const wijk = geluid.tel('geen', false, 'geen'); c.geluid = { alles: wijk.n, wijk, knip: geluid.tel('geen', true, 'geen'), hefbrug: geluid.tel('hefbrug', false, 'geen'), dertig: geluid.tel('geen', false, 'dertig') }; } catch (f) { console.error(f); }
    try { const g = await Promise.race([heel, wacht(12000)]); if (!g) throw new Error('heel Waddinxveen laadt te traag, de route slaat het over'); const stand = o => spits(g, o.nu ? g.stand(o) : g.stand({ jaar: EIND, weg: true, uit: [], eigen: [], wijk: true, ...o })); c.heel = { nu: stand({ nu: true }), zonder: stand({ wijk: false }), met: stand({}) }; } catch (f) { console.error(f); }
    return C = c;
  }

  // ---- beelden voor in de kolom
  const getal = (b, onder, van) => e('div', { class: 'getal' }, ...(van === undefined ? [] : [e('em', {}, nl(van)), e('i', { 'aria-label': 'wordt' }, '→')]), e('b', {}, b), e('span', {}, onder));
  const staaf = (naam, deel, waarde, k = '') => { const i = e('i', { class: k }); i.style.setProperty('--b', deel * 100 + '%'); return e('div', { class: 'staaf' }, e('span', {}, naam), e('div', {}, i, e('b', {}, waarde))); };
  const sleutel = (naam, ...L) => [...(naam ? [e('b', {}, naam)] : []), ...L.map(([k, t, soort = '']) => { const s = e('span', { class: soort }, t); s.style.setProperty('--k', k); return s; })];
  const spitsen = L => e('div', { class: 'spitsen' }, ...L.map(([t, q]) => e('div', {}, e('span', {}, t), e('b', {}, `${q.vol.length} overvol, ${q.druk} druk`), e('p', {}, ...q.L.map(r => e('i', { class: 'k' + r.klasse }))))));
  const DRUKTE = () => sleutel('Auto’s per dag', ['#ff5a2a', 'drukker', 'lijn'], ['#19b3b0', 'rustiger', 'lijn']), HARD = () => sleutel('Verkeersgeluid', [GELUID.licht.meer[1], 'luider'], [GELUID.licht.minder[1], 'stiller']);
  const telOp = (el, van, tot, f = nl, na = .5, duur = 1.1) => { if (rust) { el.textContent = f(tot); return; } el.textContent = f(van); tellers.push({ el, van, tot, f, t: -na, duur }); };

  // vergelijking van de verbindingen over de Gouwe: hetzelfde beeld blijft staan, alleen de gekozen rij licht op
  const KORT = { geen: 'Geen', brug: 'Brug Noordkade', tunnel: 'Tunnel Noordkade', bos: 'Tunnel Gouwebos', hefbrug: 'Tunnel hefbrug' };
  const OVER = { id: 'over', maak: () => { const top = Math.max(...Object.values(C.over).map(q => q.dag)); return e('div', { class: 'over' }, e('div', { class: 'kop' }, e('span', {}, ''), e('span', {}, 'Auto’s per dag'), e('span', {}, 'Wachtend')), ...Object.entries(OEVERS).map(([k, o]) => { const q = C.over[k], i = e('i'); i.style.setProperty('--b', q.dag / top * 100 + '%'); return e('div', { class: 'rij2', 'data-k': k }, e('span', {}, KORT[k], e('small', {}, o.prijs)), e('div', {}, i, e('b', {}, `${o.ruw ? '± ' : ''}${nl(q.dag)}`)), e('b', {}, nl(q.n))); })); }, zet: (el, k) => { for (const r of el.querySelectorAll('[data-k]')) r.classList.toggle('aan', r.dataset.k === k); el.classList.toggle('kiest', !!k); } };
  const LAGEN = { id: 'lagen', maak: () => e('dl', { class: 'vier' }, ...[['won', 'woningen'], ['bij', 'auto’s per dag erbij op de hefbrug'], ['geld', 'saldo in deze schatting'], ['regels', 'spelregels gehaald']].map(([k, t]) => e('div', {}, e('dt', {}, t), e('dd', { 'data-k': k })))), zet: (el, h) => { const van = h ? C : C.hoger, naar = h ? C.hoger : C, D = k => el.querySelector(`[data-k=${k}]`), eerst = !el.dataset.stond; el.dataset.stond = 1; telOp(D('won'), eerst ? naar.won : van.won, naar.won, nl, .3, 1.8); telOp(D('bij'), eerst ? naar.bij : van.bij, naar.bij, v => `+${nl(rond(v, 50))}`, .3, 1.8); telOp(D('geld'), eerst ? naar.saldo : van.saldo, naar.saldo, v => `${v < 0 ? '−' : '+'}€ ${nl(Math.abs(v) / 1e6)} mln`, .3, 1.8); D('regels').textContent = `${naar.regels[0]} van ${naar.regels[1]}`; } };

  // ---- de route. stel: hoe de maquette erbij staat. kijk: camera [[x, y, z], richting, hoek, afstand]. borden: welke naambordjes je ziet
  const NAMEN = /^(Noordkade|Gouwe|N207|Station|Gouweplein|Hefbrug)$/, HALTES = ['De nieuwe wijk', 'Drukte op de hefbrug', 'Een brugopening', 'Een knip', 'Brug of tunnel', 'Heel Waddinxveen', 'School en huisarts', 'Geluid', 'Geld', 'Zelf bouwen', 'Slot'];
  const STAPPEN = [
    { id: 'wijk', h: 0, kijk: [[1560, 1730, 0], -1.0, 1.1, 1500], borden: NAMEN, kaart: () => ({
      kop: 'Langs de Gouwe komt een nieuwe wijk: de Noordkade', beeld: () => getal(nl(C.won), 'woningen'),
      tekst: [`Daar komen ongeveer ${nl(C.inw)} mensen te wonen. De bouw begint in ${START} en kan tot ${EIND} duren.`],
      bron: `Bron: stedenbouwkundig plan en raadsvoorstel, december 2026. Het aantal inwoners is een aanname: ${nl(NORM.inwoners, 1)} per woning.` }) },
    { id: 'verkeer', h: 1, stel: { lint: true }, kijk: [[1480, 1230, 0], -.5, .84, 2900], borden: /./, kaart: () => ({
      kop: `De hefbrug krijgt er ${nl(C.bij)} auto’s per dag bij`, beeld: () => { const d = e('div', { class: 'groei' }, e('b', {}, `+${nl(C.pct)}%`), e('div', {}, e('i', {}, e('span', {}, `Nu ${nl(C.nu)}`)), e('i', { class: 'rood' })), e('p', {}, e('span', {}, `Straks ${nl(C.straks)}`))); d.style.setProperty('--b', C.nu / C.straks * 100 + '%'); return d; },
      tekst: [`${nl(C.aandeel)}% van de autoritten van en naar de wijk gaat over de hefbrug. De rest rijdt door de straten ten westen van de Gouwe.`], sleutel: DRUKTE,
      bron: `De ${nl(C.nu)} van nu komt van Goudappel, de groei is berekend in de maquette. Met andere aannames wordt het 11.800 tot 12.900 per dag. Goudappel verwacht in 2040 ${nl(GOUDAPPEL_BRUG[0])}, de provincie bij hoge groei 15.900.` }) },
    { id: 'brug', h: 2, stel: { doe: () => sim.open() }, kijk: [[1532, 812, 6], -.66, 1.13, 500], borden: /^Verkeerslicht$/, extra: ['Nog een schip', () => sim.open()], teken: 'M4 15h15l-3 4H7zM10 15V4l6 8h-6', kaart: () => ({
      kop: `Na een brugopening staat er straks ${keer(C.herstel / C.herstelNu)} een rij`, beeld: () => e('div', { class: 'staven' }, staaf('Nu is de rij weg na', lengte(C.herstelNu) / lengte(C.herstel), min(C.herstelNu), 'wit'), staaf('Met de nieuwe wijk', 1, min(C.herstel), 'rood')),
      tekst: [`Bij een open brug wachten er ${nl(C.wacht)} auto’s, in plaats van ${nl(C.wachtNu)}. Daarna moeten ze door het verkeerslicht op de N207, en dat heeft weinig ruimte over.`], sleutel: () => sleutel('Auto’s', ['#ffc21f', 'van of naar de nieuwe wijk'], ['#3f5559', 'ander verkeer']),
      bron: `Berekend voor één opening van ${nl(AANNAMES.dicht)} minuten in het drukste uur. Aanname: het licht laat ${nl(AANNAMES.licht)} auto’s per uur door. Hoe het echt staat afgesteld, is niet openbaar te vinden. Met andere aannames is het nu 10 tot 30 minuten, en straks 25 minuten of de hele spits.` }) },
    { id: 'knip', h: 3, stel: { knip: true, lint: true }, kijk: [[1330, 1230, 0], -.5, .8, 2300], kaal: true, borden: /^(Oranjelaan|W\. de Zwijgerlaan|J\. van Stolberglaan|Knip|Noordkade)/, kaart: () => ({
      kop: 'Een knip maakt de Oranjelaan rustig en andere straten drukker', beeld: () => { const top = Math.max(...C.knip.flatMap(q => q.slice(1))); return e('div', { class: 'paren' }, ...C.knip.map(([id, a, b]) => e('div', {}, e('h3', {}, Object.keys(GETELD).find(n => GETELD[n].id === id)), staaf('zonder', a / top, klein(a), 'wit'), staaf('met knip', b / top, klein(b), b < a ? 'turq' : 'rood')))); },
      tekst: ['Auto’s kunnen dan niet meer van de Noordkade naar de Oranjelaan. Fietsers en hulpdiensten wel.'], sleutel: DRUKTE,
      bron: `Auto’s per dag, berekend in de maquette. Goudappel verwacht met een knip ${nl(GETELD['Juliana van Stolberglaan'].goudappel[1])} op de Juliana van Stolberglaan en ${nl(GETELD['Willem de Zwijgerlaan'].goudappel[1])} op de Willem de Zwijgerlaan.` }) },
    ...[
      ['over', null, [[1560, 1330, 0], -.55, .82, 2700], () => 'Helpt een extra brug of een tunnel?', () => ['Vier manieren om over of onder de Gouwe door te komen, met de hele wijk erbij.']],
      ['over-brug', 'brug', [[1690, 1690, 0], -.75, 1.02, 900], () => 'Een brug bij de Noordkade vangt het extra verkeer op', () => [`Op de hefbrug wordt het dan ongeveer zo druk als nu. Ook de nieuwe brug gaat open voor schepen.`]],
      ['over-tunnel', 'tunnel', [[1690, 1690, 0], -.75, 1.02, 900], () => 'Een korte tunnel haalt meer verkeer weg bij de hefbrug', () => [`Door de tunnel rijden zo’n ${nl(C.tunnel)} auto’s per dag. Op de Willem de Zwijgerlaan wordt het drukker.`]],
      ['over-hefbrug', 'hefbrug', [[1540, 835, 0], -.55, 1.0, 760], () => 'Met een tunnel bij de hefbrug wacht er niemand meer op een schip', () => [`Wel komen er zo’n ${nl(rond(C.over.hefbrug.dag - C.over.geen.dag, 500))} auto’s per dag bij. Dat kan het verkeerslicht op de N207 niet aan.`]],
      ['over-bos', 'bos', [[1450, 1500, 0], -.55, .86, 3300], () => `De tunnel bij het Gouwebos scheelt hier ${nl(rond(-C.over.bos.scheelt, 50))} auto’s per dag`, () => ['De tunnel helpt vooral Boskoop: daar scheelt het ruim een kwart van het verkeer. De provincie schrapte dit plan in 2026.']],
    ].map(([id, k, kijk, kop, tekst]) => ({ id, h: 4, stel: { over: k || 'geen', lint: true }, kijk, borden: /./, kaart: () => ({ kop: kop(), beeld: OVER, zet: k, tekst: tekst(), sleutel: DRUKTE, bron: 'Berekend: auto’s op de hefbrug, en wie er wacht bij een open brug. ± is een grove schatting. Kosten: provincie (Gouwebos) en projecten elders.' + (k === 'hefbrug' ? ' Of de hellingen passen, is niet bekend.' : '') }) })),
    { id: 'heel', h: 5, nodig: 'heel', stel: { tab: 'gemeente' }, kijk: [[800, 60, 0], -.3, .62, 12600], borden: /^$/, kaart: () => ({
      kop: `In ${EIND} zijn ${nl(C.heel.met.vol.length)} van de ${nl(C.heel.met.n)} kruispunten overvol in de avondspits`, beeld: () => spitsen([['Nu', C.heel.nu], [`${EIND} zonder de Noordkade`, C.heel.zonder], [`${EIND} met de Noordkade`, C.heel.met]]),
      tekst: [(({ met: { vol: M }, zonder: { vol: Z, L } }) => { const N = M.filter(r => !Z.some(z => z.naam === r.naam)), al = N.length && N.every(r => L.find(z => z.naam === r.naam)?.klasse === 1); return `${N.length ? `Door de wijk raakt het ook overvol bij ${bijDe(N)}.${al ? ' Daar is het anders al druk.' : ''} ` : ''}Bij de hefbrug wacht je ${N.length ? '' : 'door de wijk '}langer.`; })(C.heel)], sleutel: () => sleutel('Avondspits', ['#0b7a7a', 'vlot'], ['#f0a400', 'druk'], ['#d92d1a', 'overvol']),
      bron: 'Berekend met de maatstaf van de provincie, met alle bouwplannen en de Bentwoudlaan. Met andere aannames zijn er 3 tot 8 overvol, en zonder de Noordkade 2 tot 7.' }) },
    { id: 'school', h: 6, stel: { tab: 'voorzieningen', loop: 'school' }, kijk: [[1430, 1720, 0], -.8, .9, 2000], borden: /./, kaart: () => ({
      kop: `Basisschool nodig rond ${C.school}, huisarts rond ${C.zorg}`, beeld: () => { const S = Object.values(PLEK).filter(p => p.soort === 'school').map(p => p.gepland), punt = (j, t, k) => { const q = e('i', { class: k }, e('span', {}, e('b', {}, String(j)), t)); q.style.left = `${(j - START) / (EIND - START) * 100}%`; return q; };
        return e('div', { class: 'tijd' }, e('p', {}, 'Basisschool'), e('div', {}, ...[...new Set(S)].map(j => punt(j, ['', 'één', 'twee', 'drie'][S.filter(q => q === j).length], 'hol')), punt(C.school, '', 'onder')), e('p', {}, 'Huisarts'), e('div', { class: 'laag' }, punt(C.zorg, '', 'onder')), e('p', { class: 'uitleg' }, e('span', { class: 'hol' }, 'planning van de gemeente'), e('span', {}, 'nodig volgens de maquette'))); },
      tekst: [`De maquette gaat uit van vooral appartementen, met ${KIND_START} kinderen per 100 woningen. De gemeente rekent met 50.`], sleutel: () => sleutel('Lopen naar een basisschool', ...LOOP.licht.map((k, i) => [k, ['tot 5 minuten', '10', '15', 'verder'][i]])),
      bron: 'Met andere aannames is de school nodig tussen 2029 en 2037, en de huisarts tussen 2031 en 2039. Bron: CBS, over 263 nieuwe buurten.' }) },
    { id: 'geluid', h: 7, nodig: 'geluid', stel: { tab: 'geluid' }, kijk: [[1380, 1420, 0], -.6, .8, 2300], borden: /./, kaart: () => ({
      kop: 'Op een paar plekken wordt het merkbaar luider door het verkeer', beeld: () => getal(`± ${zo(C.geluid.wijk.meer)}`, `van de ${nl(C.geluid.alles)} doorgerekende woningen`),
      tekst: ['Merkbaar is 1,5 decibel of meer. Vanaf die grens moet een gemeente kijken of er iets aan te doen is.'], sleutel: HARD,
      bron: 'Berekend met de officiële rekenregels en vergeleken met hetzelfde jaar zonder de wijk. Met het verkeerscijfer van Goudappel voor de Willem de Zwijgerlaan zijn het er ongeveer 30.' }) },
    { id: 'geluid-30', h: 7, nodig: 'geluid', stel: { tab: 'geluid', maat: 'dertig' }, kijk: [[1300, 1350, 0], -.5, .72, 2900], borden: /./, kaart: () => ({
      kop: `Als auto’s echt langzamer rijden, wordt het bij ${zo(C.geluid.dertig.minder)} woningen stiller`, beeld: () => { const L = [['Alleen de wijk', C.geluid.wijk], ['Met een knip', C.geluid.knip], ['Tunnel bij de hefbrug', C.geluid.hefbrug], ['30 km per uur', C.geluid.dertig]], top = Math.max(...L.flatMap(q => [q[1].meer, q[1].minder])); return e('div', { class: 'twee' }, e('div', { class: 'kop' }, e('span', {}, 'Woningen'), e('span', {}, 'stiller'), e('span', {}, 'luider')), ...L.map(([n, t], i) => { const a = e('i', { class: 'turq' }), b = e('i', { class: 'rood' }); a.style.setProperty('--b', t.minder / top); b.style.setProperty('--b', t.meer / top); return e('div', { class: i === 3 ? 'aan' : '' }, e('span', {}, n), e('div', {}, e('b', {}, zo(t.minder)), a), e('div', {}, b, e('b', {}, zo(t.meer)))); })); },
      tekst: ['Dit is met 30 kilometer per uur op alle straten waar je nu 50 mag.'], sleutel: HARD,
      bron: 'Berekend met de officiële rekenregels, met 35 in plaats van 50 kilometer per uur. In Amsterdam scheelde het in het eerste jaar maar 1,5 decibel (NOS).' }) },
    { id: 'geld', h: 8, stel: { tab: 'geld' }, kijk: [[1570, 1750, 0], -.9, .86, 1500], borden: /^$/, kaart: () => ({
      kop: `In deze schatting ${C.saldo < 0 ? 'kost het plan meer dan het oplevert' : 'levert het plan meer op dan het kost'}`, beeld: () => { const a = C.saldo - C.marge, b = C.saldo + C.marge, lo = Math.min(0, a), hi = Math.max(0, b), x = v => `${(v - lo) / (hi - lo) * 100}%`, tek = v => `${v < 0 ? '−' : '+'}${mln(v)}`, d = e('div', { class: 'marge' }, e('i', { class: 'baan' }), e('i', { class: 'nul' }, e('span', {}, 'quitte')), e('i', { class: 'punt' }), e('span', { class: 'min' }, tek(a)), e('span', { class: 'plus' }, tek(b))); for (const [k, v] of [['a', a], ['b', b], ['m', C.saldo], ['n', 0]]) d.style.setProperty('--' + k, x(v));
        return e('div', {}, e('div', { class: 'getal half' }, e('b', {}, mln(C.saldo)), e('span', {}, C.saldo < 0 ? 'tekort' : 'over')), d); },
      tekst: ['De marge is groot, want bouwkosten en huizenprijzen schommelen. Het verschil tussen twee ontwerpen is veel zekerder.'], sleutel: () => sleutel('Per bouwveld', ['#c65f3c', 'kost geld'], ['#5aa9cf', 'levert geld op']),
      bron: 'Schatting met openbare kengetallen, zonder btw. De grondexploitatie van de gemeente is niet openbaar te vinden.' }) },
    { id: 'bouwen', h: 9, stel: { tab: 'bouwen' }, kijk: [[1575, 1760, 0], -1.02, 1.06, 1250], borden: /^$/, kaart: () => ({
      kop: 'Wat als elk blok een laag hoger wordt?', beeld: LAGEN, zet: false, tekst: ['Je kunt elk blok optillen en elk bouwveld veranderen in een park of een school. De maquette rekent alles meteen mee.'], bron: 'Dit is het plan van december 2026.' }) },
    { id: 'bouwen-hoger', h: 9, stel: { tab: 'bouwen', hoger: true }, kijk: [[1575, 1760, 0], -.86, 1.06, 1250], borden: /^$/, kaart: () => ({
      kop: `Een laag hoger geeft ${nl(C.hoger.won - C.won)} woningen erbij, binnen de spelregels`, beeld: LAGEN, zet: true, tekst: [`Er komt een laag bij op elk blok waar dat volgens het plan mag. Dat scheelt ongeveer ${mln(C.hoger.saldo - C.saldo)}, maar het wordt ook drukker op de hefbrug.`], bron: 'Berekend in de maquette. Volgens het raadsvoorstel is er binnen de spelregels ruimte voor ongeveer 2.000 woningen.' }) },
    { id: 'slot', h: 10, stel: { avond: 1 }, kijk: [[1300, 1100, 0], -.72, 1.02, 3300], borden: /^$/, ...slot(['Verander een bouwveld, laat een schip door de brug of verplaats een school. Je ziet meteen wat dat betekent.']) },
  ];
  // elk verhaal eindigt hetzelfde: zelf iets proberen, of een ander plan bekijken
  function cijfers() { location.hash = '#plan'; } function slot(wat) { return { extra: ['Cijfers en bronnen', cijfers], kort: 'Cijfers', kaart: () => ({ kop: 'Wat wil je uitproberen?', knop: () => [e('button', { type: 'button', class: 'groot', onclick: zelfKijken }, 'Zelf aan de slag'), e('button', { type: 'button', class: 'dun', onclick: () => start() }, 'Een ander plan bekijken')], tekst: wat, bron: 'Gemaakt met AI en openbare gegevens. De bronnen en aannames zijn na te lezen.' }) }; }
  V.noordkade = { haltes: HALTES, stappen: STAPPEN };
  const route = () => (V[verhaal]?.stappen || []).filter(s => !s.nodig || C?.[s.nodig]);
  // de andere plannen hebben de hele gemeente nodig. Lukt het laden niet, dan mag het later nog een keer
  const laadWegen = () => wegen ??= (async () => { await tellen; const gem = await app.laadGemeente(); if (!gem) throw new Error('heel Waddinxveen kon niet laden'); const { maakVerhalen } = await import('./verhalen.js'); Object.assign(V, maakVerhalen({ e, nl, rond, getal, sleutel, spitsen, spits, slot, gem })); return true; })().catch(f => { console.error(f); wegen = null; return false; });

  // ---- de maquette klaarzetten
  const schemer = u => { W.U.uLamp.value = u; if (u > 0 && u < 1) W.mengStijl('karton', 'avond', u); else app.zetStijl(u ? 'avond' : 'karton'); }; // van dag naar avond, met straatlantaarns
  const planStand = () => ({ won: TOTAAL_PLAN, jaar: EIND, tab: 'verkeer', stijl: 'karton', over: 'geen', knip: false, groei: 'gelijk', snel: 10, jaren: planning(P.kamers), a: { ...AANNAMES }, geld: { ...GELD }, vz: VZ(), gl: GL(), ontwerp: { o: [], k: null }, st: [] });
  function stel({ tab = 'verkeer', over = 'geen', knip = false, jaar = EIND, lint = false, avond = 0, hoger: h = false, loop = 'school', maat: m = 'geen', gm } = {}) {
    if (h !== hoger) { hoger = h; bouw.verander(o => h ? VARIANT.hoger.maak(o) : o.terug(), true); } T.kies = null; T.vz.loop = loop; T.vz.gebied = null; T.gl.maat = m; T.gl.kaart = 'verschil'; T.snel = 10; const g = app.gem(), was = T.gm.deel; if (tab === 'gemeente') Object.assign(T.gm, { deel: 'kruispunten', spits: 1, kaart: 'druk', weg: true, wijk: true, uit: [], eigen: [], b: 'straks', r: '', w: 'met', h: 'open', dicht: false, kijk: 'wat' }, gm); if (tab === 'gemeente' && g?.aan && was !== T.gm.deel) g.zetDeel(T.gm.deel);
    app.zetAlles({ tab, over, knip, jaar }); W.toonLinten(lint); lichtDoel = avond;
  }
  const staand = () => { const v = innerWidth / innerHeight; return v >= 1.3 ? 1 : Math.min(1.9, (1.3 / v) ** .55); }; // op een staand scherm gaat de camera van de film verder weg, anders valt de helft buiten beeld
  const filmt = t => { const [x, y, z, az, pol, r] = CAMERA(t), s = staand(); return [[x - (s - 1) * 150 * Math.max(0, 1 - t / 8), y, z], az, pol, Math.exp(r) * s]; };
  const vrijeMaat = () => { const w = innerWidth - maat.links, h = innerHeight; return maat.breed ? Math.max(1, 1.12 / (w / h)) : 1; }; // op een smaller scherm gaat de camera wat verder weg
  function kijkNaar(s, duur) { const ver = ([p, az, pol, r]) => [p, az, pol, s.deur ? r : r * vrijeMaat() * (!maat.breed && r > 5000 ? 1.75 : 1)], v = ver(s.deur ? app.gem().scen.plek() : s.reis ? s.reis(s.reis.duur) : s.kijk); // heel Waddinxveen past op een telefoon alleen van verder weg
    W.vlieg(s.reis && !rust ? ver(s.reis(0)) : v, rust ? 0 : duur); W.schaduw(3); zweef = rust ? null : { v, t: 0, A: s.deur ? .03 : .09, reis: s.reis && (t => ver(s.reis(t))), duur: s.reis?.duur || 0 }; }

  // ---- scherm: kolom, plint en balk
  const meet = () => { const w = innerWidth, h = innerHeight, was = maat.breed + maat.smal * 2; maat.breed = w > 860; maat.smal = w < 600; if (was !== maat.breed + maat.smal * 2 && aan && !zelf) toonBalk(); maat.u = maat.breed ? Math.max(9, Math.min(w / 100, h / 56.25)) : tussen(9, w / 39, 13); lijf.style.setProperty('--u', maat.u + 'px'); lijf.style.setProperty('--m', maat.u / 11); const k = !zelf && plek !== 'film' && plek !== null, p = !zelf && !k; maat.links = k && maat.breed ? kolom.offsetWidth : 0; maat.onder = k && !maat.breed ? kolom.offsetHeight : p ? plint.offsetHeight : 0; lijf.style.setProperty('--onder', maat.onder + 'px'); app.gemeten(); };
  const knop = (t, f, k = '') => e('button', { type: 'button', class: k, onclick: q => { const b = q.currentTarget; f(); if (!b.matches(':focus-visible')) b.blur(); } }, t);
  const tekenknop = (naam, pad, f, aan) => { const b = knop('', f, 'teken'); b.innerHTML = `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${pad}"/></svg>`; b.title = naam; b.setAttribute('aria-label', naam); if (aan !== undefined) b.setAttribute('aria-pressed', aan); return b; }, VOL = ['M3 8V3h5M14 3h5v5M19 14v5h-5M8 19H3v-5', 'M8 3v5H3M19 8h-5V3M14 19v-5h5M3 14h5v5'], NOOT = ['M8 17V6l10-2v11M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0', 'M8 10v7M8 6l10-2v9M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M3 3l16 16'];
  const stap = (naam, f) => maat.breed ? knop(naam, f) : tekenknop(naam, naam === 'Vorige' ? 'M14 4l-7 7 7 7' : 'M8 4l7 7-7 7', f); // op een telefoon past de balk zo op een regel
  // muziek: in de film wat harder dan op de haltes. Stil als het scherm zwart is of als je bij iemand voor de deur het verkeer hoort, en weg zodra je zelf rondkijkt
  const muziek = maakMuziek(() => { if (aan) toonBalk(); }), sfeer = () => muziek.zet(!aan || zelf ? null : !$('pr-zwart').hidden || route()[plek]?.deur && app.gem()?.scen.deur.klinkt ? 'stil' : film && !film.pauze ? 'film' : 'route');
  function toonBalk() {
    const k = typeof plek === 'number', s = k ? route()[plek] : null, hoor = s?.deur && app.gem()?.scen.deur, klank = () => { hoor.geluid(!hoor.klinkt); toonBalk(); }, extra = hoor ? (naam => maat.breed ? knop(naam, klank) : tekenknop(naam, 'M4 8.5v5h3.2L12 18V4L7.2 8.5zM' + (hoor.klinkt ? '15.5 8a4.6 4.6 0 0 1 0 6M18 5.5a8 8 0 0 1 0 11' : '15.5 8.5l5 5M20.5 8.5l-5 5'), klank))(hoor.klinkt ? 'Geluid uit' : 'Geluid aan') : s?.extra && (maat.smal && s.teken ? tekenknop(s.extra[0], s.teken, s.extra[1]) : knop(maat.smal && s.kort || s.extra[0], s.extra[1])), vol = document.fullscreenEnabled && maat.breed ? [tekenknop(document.fullscreenElement ? 'Klein scherm' : 'Volledig scherm', VOL[+!!document.fullscreenElement], volledig)] : [], noot = muziek.kan && !(maat.smal && hoor) ? [tekenknop(muziek.aan ? 'Muziek uit' : 'Muziek aan', NOOT[+!muziek.aan], muziek.wissel)] : [];
    balk.replaceChildren(plek === 'start' ? knop(maat.smal ? 'Cijfers' : 'Cijfers en bronnen', cijfers) : knop(maat.breed ? 'Andere plannen' : 'Plannen', () => start()), ...(plek === 'film' ? [knop(film?.pauze ? 'Verder' : 'Pauze', pauze), knop('Film overslaan', () => naar(0))] : k ? [...(extra ? [extra] : []), stap('Vorige', vorige), stap('Volgende', volgende), ...(plek === laatste() ? [] : [knop('Zelf kijken', zelfKijken)])] : []), ...noot, ...vol, plek === 'start' ? knop('Zelf aan de slag', stop) : maat.smal ? tekenknop('Stoppen', 'M5 5l12 12M17 5L5 17', stop) : knop('Stoppen', stop)); sfeer();
  }
  function toonKaart(s) {
    const K = s.kaart(), B = K.beeld, vast = !!B?.maak, zelfde = vast && vorig?.id === B.id, el = zelfde ? vorig.el : vast ? B.maak() : B?.(); if (vast) B.zet(el, K.zet); vorig = vast ? { id: B.id, el } : null;
    const L = route(), deel = V[verhaal].haltes.map((naam, h) => { const S = L.filter(q => q.h === h), i = S.indexOf(s); return e('button', { type: 'button', title: naam, 'aria-label': `Naar ${naam}`, class: h < s.h ? 'af' : h === s.h ? 'nu' : '', style: `--d:${h < s.h ? 1 : h > s.h ? 0 : (i + 1) / S.length}`, onclick: q => { q.currentTarget.blur(); naar(L.findIndex(q => q.h === h)); } }, e('i')); });
    const kaart = e('div', { class: 'kaart' }, e('h2', {}, K.kop), ...(el ? [e('div', { class: zelfde ? 'beeld blijft' : 'beeld' }, el)] : []), e('div', { class: 'tekst' }, ...K.tekst.map(t => e('p', {}, t)), ...(K.knop ? K.knop() : [])), e('p', { class: 'bron' }, K.bron)); kolom.replaceChildren(kaart, e('div', { id: 'pr-gang', role: 'group', 'aria-label': 'Haltes' }, ...deel)); kolom.scrollTop = 0; $('pr-sleutel').hidden = !K.sleutel; if (K.sleutel) $('pr-sleutel').replaceChildren(...K.sleutel());
  }
  function kleed() { // wat er in beeld staat, hangt af van waar je bent
    const k = typeof plek === 'number'; lijf.classList.toggle('pres', aan); lijf.classList.toggle('zelf', aan && zelf); huis.hidden = !aan || zelf; huis.dataset.waar = k ? 'route' : plek || ''; plekken.hidden = plek !== 'start' || !V.brugweg; for (const b of plekken.children) b.b = b.h = 0; $('nav-presentatie').replaceChildren(...(zelf ? ['Verder', e('span', { class: 'lang' }, ' met de presentatie')] : ['Presentatie'])); W.oc.enabled = plek !== 'film' || zelf; app.lettermaat(); meet(); if (aan) toonBalk(); else sfeer(); if (!aan || zelf) app.kader();
  }
  const hash = h => { try { history.replaceState(null, '', '#presentatie' + (h ? '-' + h : '')); } catch { /* in een ingesloten venster mag dit soms niet */ } };

  // ---- start, film en route
  function begin() { aan = true; zelf = false; plek = 'start'; oud = JSON.parse(JSON.stringify(app.toestand())); hoger = false; licht = lichtDoel = 0; app.herstel(planStand()); W.toonLinten(false); C = null; tellen = telAlles(); laadWegen().then(ok => { if (ok && aan && plek === 'start' && !onderweg) start(); }); }
  // het beginscherm: links de vier plannen, op de kaart waar ze liggen. De rest van de gemeente komt erbij zodra die geladen is
  const plekken = e('div', { id: 'pr-plekken', hidden: '' }, ...PLANNEN.map(([id, naam]) => e('button', { type: 'button', tabindex: -1, 'data-k': id, onclick: () => kies(id) }, naam))); huis.prepend(plekken);
  const wijst = (id, aan) => { for (const b of huis.querySelectorAll('[data-k]')) b.classList.toggle('wijst', aan && b.dataset.k === id); }; for (const b of plekken.children) wijzer(b); function wijzer(b) { b.onpointerenter = b.onfocus = () => wijst(b.dataset.k, true); b.onpointerleave = b.onblur = () => wijst(b.dataset.k, false); return b; }
  function start(mis) {
    const klaar = !!V.brugweg, eerst = plek === 'start' && !film; film = null; beurt++; plek = 'start'; vorig = null; tellers = []; stel(klaar ? { tab: 'gemeente', gm: { kaart: 'plannen' } } : {}); $('pr-sleutel').hidden = true; W.schip.visible = false;
    kolom.replaceChildren(e('div', { class: 'kaart keuze' }, e('h2', {}, 'Waddinxveen verandert. Wat merk je daarvan?'), e('p', { class: 'inleiding' }, 'Kies een plan. Je ziet vooraf wat het doet met het verkeer, het geluid en de buurt.'), e('div', { class: 'plannen', role: 'group', 'aria-label': 'Kies een plan' }, ...PLANNEN.map(([id, naam, hoever, vraag]) => wijzer(e('button', { type: 'button', 'data-k': id, onclick: () => kies(id) }, e('b', {}, naam), e('em', {}, gezien.has(id) ? 'Bekeken' : hoever), e('span', {}, vraag))))), e('p', { class: 'bron', role: 'status' }, mis || 'Gemaakt met AI en openbare gegevens. De bronnen en aannames zijn na te lezen.')));
    kleed(); hash(''); if (eerst && !klaar) W.vlieg([[1250, 1250, 0], -.95, .8, 5600 * vrijeMaat()], 0); kijkNaar(klaar ? { kijk: [[600, 1060, 0], -.42, .74, 9700] } : { kijk: [[1250, 1150, 0], -.6, .82, 4700] }, 3);
  }
  function kies(id) { verhaal = id; groot(); waker(true); id === 'noordkade' ? startFilm() : naar(0); }
  async function startFilm() {
    const b = ++beurt, vanaf = plek; verhaal = 'noordkade'; if (!await gereed() || b !== beurt || !aan) return; gezien.add(verhaal); zelf = false; stel(); T.jaar = 2026; app.reken(true); film = { t: 0, pauze: false, k: 0, komt: vanaf === 'start' && !rust }; plek = 'film'; vorig = null; zweef = null; lichtDoel = 0; hash('film'); sim.fase = null; W.zetHef(0, 0, false); W.schip.visible = false;
    plint.replaceChildren(e('p', { class: 'bijschrift', 'aria-live': 'polite' }), film.teller = e('div', { class: 'jaar' }, e('b', {}, ''), e('span', {}, ''))); kleed(); if (film.komt) W.vlieg(filmt(0), 2.4); filmstap(0);
  }
  function filmstap(dt) {
    const f = film; if (f.komt &&= W.vliegt) return; if (!f.pauze) f.t = Math.min(DUUR, f.t + dt); const t = f.t, i = SCENE.findIndex(s => s > t), tc = rust ? i < 0 ? DUUR : (SCENE[i - 1] + SCENE[i]) / 2 : t, j = JAREN(tc)[0], J = Math.round(j);
    if (j !== f.j) { f.j = j; app.zetJaar(j); W.schaduw(1); const n = j <= START ? 0 : Math.ceil((j - START) / 3); if (n !== f.n && f.n !== undefined && t > 60) app.reken(true); f.n = n; }
    if (t >= SCHIP && !f.schip) { f.schip = true; T.snel = 16; sim.open(); } if (t > 69 && T.snel !== 10) T.snel = 10;
    const u = rust ? +(tc > 92) : zacht(...AVOND, t); if (u !== licht) { licht = lichtDoel = u; schemer(u); }
    const v = filmt(tc); if (t >= DUUR) { f.na = (f.na || 0) + (f.pauze ? 0 : dt); if (!rust) v[1] += .16 * Math.sin(f.na / 14); if (!f.door) { f.door = knop('Bekijk de gevolgen', () => naar(0), 'groot door'); f.teller.replaceWith(f.door); } f.door.style.setProperty('--p', Math.min(100, f.na / NASTAAN * 100) + '%'); if (f.na >= NASTAAN) return void naar(0); } else if (f.door) { f.door.replaceWith(f.teller); f.door = null; } W.vlieg(v, 0); // na de laatste vraag gaat de film vanzelf door naar de route, tenzij je op pauze drukt
    const [b, teller] = f.teller.children, n = bouw.woningen(j), telt = j < 2026 ? `${nl(rond(gebouwen(j), j > 1900 ? 10 : 1))} gebouwen` : n >= 1 ? `${nl(n >= C.won - 1 ? C.won : rond(n, 10))} woningen` : sim.fase ? `${nl(sim.wacht[0] + sim.wacht[1])} auto’s wachten` : `${nl(11604)} gebouwen`; if (b.textContent !== String(J)) b.textContent = J; if (teller.textContent !== telt) teller.textContent = telt;
    const q = tekst(C, nl).find(([a, z]) => t >= a && t < z), p = plint.firstChild, s = q ? q[2] : ''; if (p.dataset.t !== s) { p.dataset.t = s; if (s) p.replaceChildren(e('span', {}, s, ...(q[3] ? [e('small', {}, q[3])] : []))); p.classList.toggle('weg', !s); }
  }
  // de cijfers en, voor alles behalve de Noordkade, de rest van de gemeente. Zolang dat nog laadt, staat dat op het beginscherm
  async function gereed() { onderweg = true; try { return await haal(); } finally { onderweg = false; } }
  async function haal() { const id = verhaal, wacht = () => { if (plek === 'start') { const b = kolom.querySelector(`[data-k=${id}]`); b?.classList.add('bezig'); const q = b?.querySelector('em'); if (q) q.textContent = 'Wordt geladen'; } }; if (!C) wacht(); await tellen; if (V[id]) return true; wacht(); if (await laadWegen()) return true; if (aan && verhaal === id) start('Dit plan kon niet laden. Controleer de internetverbinding en probeer het nog een keer.'); return false; }
  async function naar(i) {
    const b = ++beurt; if (!await gereed() || b !== beurt || !aan) return; gezien.add(verhaal); const L = route(), s = L[tussen(0, i, L.length - 1)], eerst = typeof plek !== 'number'; film = null; plek = L.indexOf(s); tellers = []; if (eerst) { sim.fase = null; W.zetHef(0, 0, false); W.schip.visible = false; }
    const oudDeur = app.gem()?.scen.voordeur; stel(s.stel); toonKaart(s); kleed(); kijkNaar(s, s.deur || oudDeur ? 3.2 : eerst ? 3 : 2.6); hash(s.id); if (s.stel?.doe) s.stel.doe();
  }
  const laatste = () => route().length - 1, eersteNieuwe = () => (PLANNEN.find(q => !gezien.has(q[0])) || PLANNEN[0])[0], begint = () => plek !== 'start' && (verhaal === 'noordkade' ? startFilm() : naar(0));
  const volgende = () => plek === 'start' ? kies(eersteNieuwe()) : plek === 'film' ? naar(0) : plek < laatste() ? naar(plek + 1) : start(), vorige = () => plek === 'film' || plek === 0 && verhaal !== 'noordkade' ? start() : plek === 0 ? startFilm() : typeof plek === 'number' && naar(plek - 1); // met alleen een klikker loop je zo langs alle plannen
  const pauze = () => { if (!film) return; film.pauze = !film.pauze; toonBalk(); };
  function zelfKijken() { if (typeof plek !== 'number') return; zelf = true; licht = lichtDoel; schemer(licht); app.zetTab(T.tab); zweef = null; $('pr-zwart').hidden = true; kleed(); }
  function verder() { if (!zelf) return; zelf = false; app.herstel(planStand()); hoger = false; vorig = null; naar(plek); }
  function stop() {
    if (!aan) return; const h = /^(#presentatie.*)?$/.test(location.hash) ? '#maquette' : location.hash; aan = zelf = false; film = null; beurt++; zweef = null; tellers = []; W.U.uLamp.value = 0; $('pr-zwart').hidden = true; const o = oud, cam = o.cam, { x, y } = W.kader; oud = null; app.herstel(o); if (cam) W.vlieg({ p: new W.THREE.Vector3(...cam[0]), t: new W.THREE.Vector3(...cam[1]) }, h === '#maquette' && !rust ? 2 : 0); if (W.vliegt) Object.assign(W.kader, { x, y }); plek = null; kleed(); wekker?.release?.().catch(() => {}); wekker = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (h !== location.hash) { try { history.replaceState(null, '', h); } catch { /* zie hash */ } } app.weergave(h);
  }
  function open(h) { if (aan && zelf) { zelf = false; app.herstel(planStand()); hoger = false; vorig = null; } const nieuw = !aan; if (nieuw) begin(); verhaal = PLANNEN.find(([k]) => h.startsWith(k))?.[0] || 'noordkade'; if (!h || nieuw) start(); waker(!!h); if (h === 'film' || h === 'noordkade') startFilm(); else if (h) { const b = beurt; gereed().then(ok => { if (ok && aan && b === beurt) naar(Math.max(0, route().findIndex(s => s.id === h))); }); } }

  // ---- volledig scherm, wakker blijven en de muis verbergen
  const groot = () => { if (document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); }, volledig = () => document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : groot();
  const wakker = () => !!wekker && !wekker.released, waker = async kiest => { if (wakker() || !kiest && plek === 'start' && !maat.breed) return; try { const w = await navigator.wakeLock?.request('screen'); if (aan && !wakker()) wekker = w; else w?.release(); } catch { /* geen toestemming of niet mogelijk */ } }; document.addEventListener('visibilitychange', () => { if (aan && !document.hidden) waker(); }); // op een telefoon mag het scherm op het beginscherm gewoon uitgaan
  const tablet = navigator.maxTouchPoints > 1 && /iPad|Macintosh/.test(navigator.userAgent), kruis = () => lijf.classList.toggle('kruis', tablet && !!document.fullscreenElement); // op een iPad zet Safari in volledig scherm een kruisje linksboven in beeld
  document.addEventListener('fullscreenchange', () => { kruis(); if (aan && !zelf) toonBalk(); });
  let stil = 0; const beweegt = () => { lijf.classList.remove('stil'); clearTimeout(stil); if (aan && !zelf) stil = setTimeout(() => { if (aan && !zelf && !balk.matches(':hover') && plek !== 'start') lijf.classList.add('stil'); }, 2600); }; addEventListener('pointermove', beweegt); addEventListener('pointerdown', beweegt);
  $('doek').addEventListener('pointerdown', () => { zweef = null; }); addEventListener('resize', () => { if (aan) meet(); }); { const r = new ResizeObserver(() => { if (aan && !zelf) meet(); }); r.observe(kolom); r.observe(plint); } // ook als het lettertype later binnenkomt

  // ---- toetsen: ook een klikker (PageDown, PageUp, F5, punt) werkt
  const TOETS = { ArrowRight: volgende, ArrowDown: volgende, PageDown: volgende, Enter: volgende, ' ': () => film ? pauze() : volgende(), ArrowLeft: vorige, ArrowUp: vorige, PageUp: vorige, Home: () => plek !== 'start' && naar(0), End: () => plek !== 'start' && naar(laatste()), Escape: stop, F5: () => plek === 'start' ? volgende() : begint(), ...Object.fromEntries(PLANNEN.map(([id], i) => [i + 1, () => plek === 'start' && kies(id)])), b: () => zwart(), '.': () => zwart(), f: volledig }, zwart = () => { $('pr-zwart').hidden = !$('pr-zwart').hidden; sfeer(); };
  addEventListener('keydown', q => {
    if (!aan || q.ctrlKey || q.metaKey || q.altKey) return; const op = document.activeElement?.closest?.('#presentatie button')?.matches(':focus-visible'); if (zelf) { if (q.key === 'PageDown' || q.key === 'PageUp') { q.preventDefault(); q.stopImmediatePropagation(); verder(); } return; } if (op && (q.key === 'Enter' || q.key === ' ')) return;
    const f = TOETS[q.key.length === 1 ? q.key.toLowerCase() : q.key]; if (!f) return; q.preventDefault(); q.stopImmediatePropagation(); if (!$('pr-zwart').hidden && f !== zwart && f !== stop && !/^[b.]$/i.test(q.key)) return zwart(); f();
  }, true);

  // ---- elk beeld
  W.lus.push(dt => {
    if (!aan) return;
    if (film) filmstap(dt); else if (!zelf) {
      if (licht !== lichtDoel) { licht = rust ? lichtDoel : lichtDoel > licht ? Math.min(lichtDoel, licht + dt / 1.6) : Math.max(lichtDoel, licht - dt / 1.6); schemer(zacht(0, 1, licht)); }
      if (zweef && !W.vliegt) { zweef.t += dt; if (zweef.t < zweef.duur) W.vlieg(zweef.reis(zweef.t), 0); else { const [p, az, pol, r] = zweef.v; W.vlieg([p, az + zweef.A * Math.sin((zweef.t - zweef.duur) / 9), pol, r], 0); } }
    }
    if (plek === 'start' && !zelf && !plekken.hidden) PLANNEN.forEach(([, , , , x, y, kant], i) => { const b = plekken.children[i], p = W.scherm(x, y, 0), w = b.b ||= b.offsetWidth, h = b.h ||= b.offsetHeight, l = Math.max(maat.links + 8, Math.min(innerWidth - w - 8, p.x - w * (.5 - .36 * kant))); b.style.transform = `translate(${l.toFixed(1)}px,${(p.y - h - 1.6 * maat.u).toFixed(1)}px)`; b.style.setProperty('--s', (p.x - l).toFixed(1) + 'px'); });
    for (const q of tellers) { q.t += dt; const u = tussen(0, q.t / q.duur, 1), s = q.f(q.van + (q.tot - q.van) * (1 - (1 - u) ** 3)); if (q.el.textContent !== s) q.el.textContent = s; } tellers = tellers.filter(q => q.t < q.duur);
    if (!zelf) { const x = -maat.links / 2, y = maat.onder / 2, k = W.kader, s = rust ? 1 : Math.min(1, dt * 3.2); k.x = Math.abs(x - k.x) < .5 ? x : k.x + (x - k.x) * s; k.y = Math.abs(y - k.y) < .5 ? y : k.y + (y - k.y) * s; }
  });
  $('nav-presentatie').addEventListener('click', q => { if (zelf) { q.preventDefault(); verder(); } else if (!aan && location.hash === '#presentatie') app.weergave(); }); // staat dat er al, dan merkt de browser de klik anders niet

  return { open, stop, maat, naar, startFilm, kies, start, get verhaal() { return verhaal; }, get wegen() { return laadWegen(); }, zelfKijken, verder, get aan() { return aan; }, get toont() { return aan && !zelf; }, get zelf() { return zelf; }, get plek() { return plek; }, get oud() { return oud; }, get film() { return film; }, get C() { return C; }, get kaal() { return aan && !zelf && typeof plek === 'number' && !!route()[plek].kaal; }, get route() { return route(); }, klaar: () => tellen, muziek, filmNaar: t => { film.komt = false; film.t = t; filmstap(0); }, bord: L => { if (typeof plek !== 'number') return false; const s = route()[plek]; return !!s.borden?.test(L.e.textContent); } };
}
