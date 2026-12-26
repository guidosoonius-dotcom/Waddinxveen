// Drie verhalen voor de presentatie: een extra weg voor de Brugweg, de Bentwoudlaan, en de hefbrug die maanden dichtgaat. Per verhaal de haltes, met beeld, tekst en bron. De twee wegen voor 2035, de hefbrug voor 2029 en 2030, alles zonder de Noordkade.
// De cijfers komen uit scenario.js, dezelfde als in het paneel. Het afspelen zit in presentatie.js.
import { kromme } from './film.js';
import { AUTO, VRW, icoon, verdeel, GROEP, FIETS, RIJ } from './scenario.js';

// ---- een vlucht langs de weg: [seconde, waar de camera naar kijkt (x, y, z), richting, hoek, afstand]
const baan = L => { const f = kromme(L.map(p => [...p.slice(0, 6), Math.log(p[6])])); return Object.assign(t => { const [x, y, z, az, pol, r] = f(t); return [[x, y, z], az, pol, Math.exp(r)]; }, { duur: L.at(-1)[0] }); };
export const VLUCHT = {
  brugweg: baan([[0, 1540, 832, 0, -1.0, 1.02, 980], [5, 1850, 824, 0, -1.3, 1.2, 430], [13, 2430, 830, 0, -1.36, 1.24, 330], [18, 2640, 830, 0, -1.2, 1.1, 640], [25, 2330, 800, 0, -.62, .92, 1650]]),
  hefbrug: baan([[0, 1560, 420, 0, -.12, 1.02, 1500], [7, 1545, 770, 0, -.3, 1.2, 420], [14, 1540, 815, 6, -.95, 1.25, 215], [21, 1540, 819, 6, -2.0, 1.2, 260], [29, 1540, 830, 0, -.8, 1.0, 780]]),
  bentwoudlaan: baan([[0, -1050, 260, 0, -.62, 1.0, 1500], [6, -760, 910, 0, -.5, 1.18, 700], [12, -400, 1680, 0, -.3, 1.18, 660], [18, -372, 2700, 0, 0, 1.16, 760], [23, -620, 3650, 0, .1, 1.05, 1300], [31, -250, 1750, 0, -.35, .76, 6300]]),
};

export function maakVerhalen({ e, nl, rond, getal, sleutel, spitsen, spits, slot, gem }) {
  const S = gem.scen, Q = S.cijfers(), B = Q.brugweg, W = Q.west, J = Math.round, af = q => nl(rond(q, q < 500 ? 10 : 50)), stel = gm => ({ tab: 'gemeente', jaar: 2026, gm }), brug = (b, kijk = 'wat', r = '') => stel({ deel: 'brugweg', b, r, kijk }), west = (w, kijk = 'wat') => stel({ deel: 'bentwoudlaan', w, kijk }), hef = (h, kijk = 'wat') => stel({ deel: 'hefbrug', h, kijk });
  const tijd = s => s < 90 ? `${J(s)} seconden` : `${J(s / 60)} minuten`, VERKEER = () => sleutel('Auto’s per dag', ['#ff4a1c', 'drukker', 'lijn'], ['#0fa3a3', 'rustiger', 'lijn']), AVOND = () => sleutel('Avondspits', ['#0b7a7a', 'vlot'], ['#f0a400', 'druk'], ['#d92d1a', 'overvol']), HERKOMST = t => () => sleutel('', ['#7a3fa0', t, 'lijn']);

  // ---- beelden
  // twintig auto's of vrachtwagens, per kleur waar ze vandaan komen of heen gaan
  const twintig = (delen, teken = AUTO) => e('p', { class: 'wagens', 'aria-hidden': 'true' }, ...verdeel(delen, 20).flatMap((n, i) => Array.from({ length: n }, () => icoon(teken, i))));
  const soort = (i, n, t) => e('li', { style: `--k:var(--g${i})` }, e('b', {}, n), t), wie = n => () => { const d = Q[n].delen, k = verdeel(d, 20); return e('div', {}, twintig(d), e('ul', { class: 'soorten' }, ...GROEP[n].map(([t], i) => k[i] ? soort(i, nl(k[i]), t) : ''))); };
  // per weg hoeveel er eerst rijdt en daarna: het deel dat verdwijnt is open, het deel dat erbij komt is rood. Tenzij je iets anders vraagt: zonder en met de Bentwoudlaan
  const vanaar = (D, onder, klein, groot) => { const top = Math.max(...D.flatMap(q => [q.a, q.b])); return e('div', { class: 'vanaar' }, ...D.map(({ t, a, b }) => { const i = e('i', { class: b > a ? 'erbij' : 'eraf' }); i.style.setProperty('--a', Math.min(a, b) / top); i.style.setProperty('--b', Math.abs(b - a) / top); return e('div', {}, e('span', {}, t), e('small', {}, klein(a, b)), e('b', {}, groot(a, b)), i); }), e('p', {}, onder)); };
  const wegen = (L, va = W.zonder, na = W.met, onder = 'Auto’s per dag in 2035, zonder en met de nieuwe weg') => () => vanaar(L.map(([t, naam = t]) => ({ t: naam, a: va.weg[t], b: na.weg[t] })), onder, (a, b) => `${af(a)} → ${af(b)}`, (a, b) => { const v = J((b / a - 1) * 100); return `${v > 0 ? '+' : '−'}${Math.abs(v)}%`; });
  // hoe vol een paar kruispunten in de avondspits zitten, met de hefbrug open en dicht
  const KRUIS = [['dreef_zuidplas', 'Dreef en Zuidplaslaan'], ['kouwehoek', 'Zuidelijke Rondweg'], ['beijerinck_dreef', 'Dreef en Beijerincklaan'], ['sterrenlaan', 'Sterrenlaan']], volte = (va, na, onder) => () => { const [A, B] = [va, na].map(k => gem.S.kruispunten(S.stand(k, 'hefbrug'), 1)); return vanaar(KRUIS.map(([id, t]) => { const j = gem.P.K.findIndex(k => k.id === id); return { t, a: J(A[j].vol * 100), b: J(B[j].vol * 100) }; }), onder, a => `was ${a}%`, (a, b) => `${b}%`); };
  // de keuzes voor de Brugweg onder elkaar. Het beeld blijft staan, de gekozen rij licht op. a12: de cijfers van de route langs de A12
  const KEUS = [['straks', 'Zoals het nu is'], ['dertig', 'Veiliger inrichten'], ['knip', 'Alleen een knip'], ['weg', 'Alleen een nieuwe weg'], ['wegknip', 'Nieuwe weg en knip']], TABEL = { id: 'keus', maak: () => e('div', { class: 'over keuzes' }, e('div', { class: 'kop' }, e('span', {}, 'Auto’s per dag in 2035'), e('span', {}, 'Brugweg'), e('span', {}, 'Bloemen\u00addaalseweg')), ...KEUS.map(([k, t]) => e('div', { class: 'rij2', 'data-k': k }, e('span', {}, t), e('div', {}, e('i'), e('b')), e('b')))),
    zet: (el, z) => { const a12 = z.endsWith('2'), k = z.replace('2', ''); for (const r of el.querySelectorAll('[data-k]')) { const q = B[a12 ? r.dataset.k.replace('weg', 'weg2') : r.dataset.k] ?? B[r.dataset.k], i = r.querySelector('i'); r.classList.toggle('aan', r.dataset.k === k); i.style.setProperty('--b', q.dag / B.straks.dag * 100 + '%'); i.nextSibling.textContent = af(q.dag); r.lastChild.textContent = af(q.weg.Bloemendaalseweg); } el.classList.toggle('kiest', !!k); } };
  const lijstjes = (voor, tegen, k1 = 'Voor', k2 = 'Tegen') => () => e('div', { class: 'voortegen' }, ...[[k1, voor], [k2, tegen]].map(([k, L]) => e('div', {}, e('h3', {}, k), e('ul', {}, ...L.map(t => e('li', {}, t))))));
  const mijlpalen = L => () => e('ol', { class: 'mijlpalen' }, ...L.map(([j, t, open]) => e('li', { class: open ? 'open' : '' }, e('b', {}, j), e('span', {}, t))));

  // welke weg twintig auto's van de hefbrug nemen als die dicht is
  const heen = L => () => e('ul', { class: 'heen' }, ...L.map(({ n, t }) => e('li', {}, e('b', {}, nl(n)), e('span', {}, t), e('p', { 'aria-hidden': 'true' }, ...Array.from({ length: n }, () => icoon(AUTO, 'p'))))));

  // ---- 1. de Brugweg
  const s = B.straks, wk = B.wegknip, scheelt = J((1 - wk.dag / s.dag) * 100), door = 20 - J(B.knip.dag / s.dag * 20), [mh, ma, mb] = Q.luider, meer = (k, w) => af(B[k].weg[w] - s.weg[w]), dag35 = 'Berekend in de maquette, met alle bouwplannen behalve de Noordkade.';
  const brugweg = { haltes: ['De Brugweg nu', 'Wie er rijdt', 'Aan de deur', 'De keuzes', 'Het verschil', 'Waar het drukker wordt', 'Voor en tegen', 'Wat er is besloten', 'Slot'], stappen: [
    { id: 'brugweg-nu', h: 0, stel: brug('straks'), reis: VLUCHT.brugweg, kaart: () => ({
      kop: 'Op de smalle Brugweg rijdt alles door elkaar', beeld: () => e('div', { class: 'tallen' }, getal(af(B.nu.dag), 'auto’s per dag'), getal(af(B.nu.vracht), 'daarvan zijn vrachtwagens en tractors'), getal(nl(FIETS.dag), 'fietsers, onder wie veel scholieren')),
      tekst: [`De Brugweg loopt van Waddinxveen naar Reeuwijk-Dorp. Als er niets verandert, rijden er in 2035 zo’n ${af(s.dag)} auto’s per dag.`],
      bron: 'Bron: onderzoek voor de gemeente, 2022 en 2023. Andere tellingen komen hoger uit: de gemeente noemt in 2026 2.500 auto’s, bewoners 4.000.' }) },
    { id: 'brugweg-wie', h: 1, stel: brug('straks', 'wie'), kijk: [[900, 300, 0], -.3, .66, 10400], kaart: () => ({
      kop: `${door} van de 20 auto’s rijden er alleen doorheen`, beeld: wie('brugweg'), sleutel: HERKOMST('waar de auto’s vandaan komen of heen gaan'),
      tekst: ['Ze hoeven niet op de Brugweg zelf te zijn. De meeste rijden tussen Reeuwijk en Waddinxveen.'], bron: 'Berekend met het verkeersmodel van de maquette. Dat is afgestemd op 30 telpunten.' }) },
    { id: 'brugweg-deur', h: 2, stel: brug('straks', 'deur'), deur: true, kaart: () => ({
      kop: `In het drukste uur komt er elke ${tijd(s.sec)} een auto langs`, beeld: () => getal(nl(s.huis.boven), `van de ${nl(s.huis.n)} huizen krijgen meer dan 53 decibel`),
      tekst: ['Boven die grens is de kans op gezondheidsklachten groter, zegt de Wereldgezondheidsorganisatie.', 'Wat je hier ziet, gaat even snel als in het echt.'], bron: 'Berekend voor 2035, met de officiële rekenregels voor geluid. Trillingen zijn niet berekend. Hoe prettig mensen er wonen, is niet gemeten.' }) },
    ...[
      ['brugweg-keuzes', 'straks', '', '', 'Wat helpt: veiliger inrichten, een knip of een nieuwe weg?', ['De gemeente en omwonenden praten al jaren over deze keuzes. Hier staan ze naast elkaar.']],
      ['brugweg-dertig', 'dertig', '', 'dertig', 'Veiliger inrichten haalt geen auto’s weg', ['Er komen plateaus om de 100 meter. Auto’s rijden dan minder hard, maar er blijven er evenveel rijden.']],
      ['brugweg-knip', 'knip', '', 'knip', 'Met alleen een knip kiest het verkeer een andere polderweg', [`Doorgaand verkeer kan er dan niet langs. Op de Bloemendaalseweg komen er ${meer('knip', 'Bloemendaalseweg')} auto’s per dag bij, en vrachtwagens hebben geen andere route.`]],
      ['brugweg-weg', 'weg', '', 'weg', `Met alleen een nieuwe weg blijft ongeveer de helft rijden`, [`Automobilisten mogen dan kiezen. Hoeveel er op de Brugweg blijven, is daarom onzeker: tussen ${af(Q.ruim.weg[0])} en ${af(Q.ruim.weg[1])} per dag.`]],
      ['brugweg-samen', 'wegknip', '', 'wegknip', `Een nieuwe weg met een knip haalt ${scheelt}% van de auto’s weg`, ['Doorgaand verkeer rijdt dan over de nieuwe weg naar de N207. Alleen wie aan de Brugweg moet zijn, rijdt er nog.']],
      ['brugweg-a12', 'wegknip', '2', 'wegknip2', 'Een weg langs de A12 geeft op de Brugweg hetzelfde resultaat', ['Dit is de tweede route die de gemeente onderzoekt. Zonder knip helpt die minder, want voor Waddinxveen is het een omweg.']],
    ].map(([id, b, r, zet, kop, tekst]) => ({ id, h: 3, stel: brug(b, 'wat', r), kijk: r ? [[2750, 420, 0], -.35, .78, 5200] : [[2350, 620, 0], -.35, .78, 4300], kaart: () => ({ kop, beeld: TABEL, zet, tekst, sleutel: zet ? VERKEER : null, bron: dag35 + (b === 'dertig' ? ' Het voorlopig ontwerp is van juli 2026.' : r ? ' De provincie rekende in 2020 met minder auto’s en hield er ongeveer 400 per dag over.' : '') }) })),
    { id: 'brugweg-straks', h: 4, stel: brug('wegknip', 'deur'), deur: true, kaart: () => ({
      kop: `Met de weg en een knip komt er elke ${tijd(wk.sec)} een auto langs`, beeld: () => getal(nl(wk.huis.mid), 'decibel bij een doorsnee huis', s.huis.mid),
      tekst: [`Voor de meeste mensen klinkt dat ongeveer half zo hard. Er rijden dan nog zo’n ${af(wk.vracht)} vrachtwagens en tractors per dag, in plaats van ${af(s.vracht)}.`], bron: 'Berekend voor 2035, met de officiële rekenregels voor geluid. Aanname: doorgaand vrachtverkeer mag dan niet meer over de Brugweg.' }) },
    { id: 'brugweg-ander', h: 5, stel: brug('wegknip'), kijk: [[2790, 1010, 0], -.75, .98, 1500], kaart: () => ({
      kop: 'Aan de Middelburgseweg wordt het dan drukker en luider', beeld: () => getal(nl(mb), `decibel bij een doorsnee huis, voor ${nl(mh)} huizen`, ma), sleutel: VERKEER,
      tekst: [`Bij de route naar de N207 rijden daar ${meer('wegknip', 'Middelburgseweg')} auto’s per dag meer. De route langs de A12 mijdt deze weg, maar loopt door weidevogelgebied.`], bron: 'Berekend voor 2035, met de officiële rekenregels voor geluid. Weidevogelgebied: provincie Zuid-Holland, 2020.' }) },
    { id: 'brugweg-voor', h: 6, stel: brug('wegknip'), kijk: [[2350, 900, 0], -.6, .9, 3200], kaart: () => ({ sleutel: VERKEER,
      kop: 'Waarom de een voor een nieuwe weg is en de ander tegen', beeld: lijstjes(['Auto’s, tractors en scholieren op één smalle weg is gevaarlijk.', 'Vrachtverkeer kan alleen weg als er een andere route is.', 'Ondernemers in de omgeving zijn grotendeels positief, met voorwaarden.'], ['De weg brengt verkeer en geluid in de open polder.', 'Bodegraven-Reeuwijk vreest dat een nieuwe weg extra verkeer aantrekt.', `Met ruim 2.000 auto’s per dag is de Brugweg geen drukke weg.`]),
      tekst: [], bron: 'Bronnen: gemeente Waddinxveen, provincie Zuid-Holland (2020), Hart van Waddinxveen en AD (2021 tot 2026).' }) },
    { id: 'brugweg-besluit', h: 7, stel: brug('straks'), kijk: [[2250, 700, 0], -.5, .84, 3600], kaart: () => ({
      kop: 'Over een nieuwe weg is nog niets besloten', beeld: mijlpalen([['2022', 'De Brugweg wordt 30 kilometer per uur.'], ['Eind 2025', 'Er blijven twee routes voor een nieuwe weg over.'], ['Juli 2026', 'Voorlopig ontwerp voor een veiliger Brugweg.'], ['Najaar 2027', 'Dan kan dat werk op zijn vroegst beginnen.'], ['Nog open', 'Of de nieuwe weg er komt, waar precies en wie hem betaalt.', 1]]),
      tekst: [], bron: 'Bron: gemeente Waddinxveen en het coalitieakkoord van juni 2026.' }) },
    { id: 'brugweg-slot', h: 8, stel: { ...brug('wegknip'), avond: 1 }, kijk: [[1900, 900, 0], -.7, 1.0, 3000], ...slot(['Kies zelf een maatregel en kijk op de kaart of aan de deur wat er verandert.']) },
  ] };

  // ---- 2. de Bentwoudlaan
  const kr = w => spits(gem, S.stand(w, 'west')), K = { nu: spits(gem, gem.stand({ nu: true })), zonder: kr('zonder'), met: kr('met') }, zwaar = q => q.druk + q.vol.length, d20 = verdeel(W.delen, 20), prog = 'Prognose voor 2035 uit het milieurapport van de N207 Zuid, met hoge groei en zonder de Noordkade.', noord = J((1 - W.met.weg.Noordeinde / W.zonder.weg.Noordeinde) * 100);
  const bentwoudlaan = { haltes: ['De nieuwe weg', 'Wie er rijdt', 'Vrachtwagens', 'Waar het rustiger wordt', 'De hefbruggen', 'Waar het drukker wordt', 'De avondspits', 'Geluid', 'Voor en tegen', 'Wat er is besloten', 'Slot'], stappen: [
    { id: 'bentwoudlaan-weg', h: 0, stel: west('met'), reis: VLUCHT.bentwoudlaan, kaart: () => ({
      kop: 'Langs de westkant komt een nieuwe weg: de Bentwoudlaan', beeld: () => getal(nl(W.met.dag), 'auto’s per dag in 2035'), sleutel: VERKEER,
      tekst: ['De weg loopt achter ’t Suyt langs naar de Hoogeveenseweg. Verkeer naar het noorden en westen hoeft dan niet meer door het dorp.'], bron: prog + ' Is die wijk klaar, dan komen er volgens de maquette ongeveer 1.600 auto’s per dag bij.' }) },
    { id: 'bentwoudlaan-wie', h: 1, stel: west('met', 'wie'), kijk: [[500, 900, 0], -.3, .62, 12800], kaart: () => ({
      kop: 'De helft van de auto’s komt uit Waddinxveen of gaat erheen', beeld: wie('west'), sleutel: HERKOMST('waar de auto’s vandaan komen of heen gaan'),
      tekst: [`${d20[1]} van de 20 auto’s rijden door, van of naar Hazerswoude, de N11 en de A4. Zij hoeven niet in Waddinxveen te zijn.`], bron: 'Berekend met het verkeersmodel van de maquette. Dat is afgestemd op de cijfers van de provincie.' }) },
    { id: 'bentwoudlaan-vracht', h: 2, stel: { ...west('kaal', 'deur'), doe: () => S.deur.vrachtwagen() }, deur: true, kaart: () => ({
      kop: `1 op de ${J(W.met.dag / W.met.vracht)} voertuigen is een vrachtwagen`, beeld: () => e('div', {}, twintig([0, 15.5, 4.5, 0], VRW), e('ul', { class: 'soorten' }, soort(1, '14 tot 17', 'van of naar Hazerswoude, de N11 en de A4'), soort(2, '3 tot 6', 'van of naar Boskoop en het bedrijvenpark daar'))),
      tekst: [`Dat zijn ongeveer ${af(W.met.vracht)} vrachtwagens per dag. Een nieuwer onderzoek komt op bijna 1.400: 1 op de 9. Je staat hier aan de rand van ’t Suyt, op 114 meter van de weg.`], bron: 'Aantal: akoestisch onderzoek voor de N207 Zuid, 2022, en Goudappel, 2025 (voor 2040). De herkomst is niet openbaar te vinden, en is afgeleid uit de aantallen per weg.' }) },
    { id: 'bentwoudlaan-rustiger', h: 3, stel: west('met'), kijk: [[250, 1500, 0], -.35, .74, 6400], kaart: () => ({
      kop: `Op het Noordeinde rijdt ${noord}% minder verkeer`, beeld: wegen([['Noordeinde'], ['Chopinlaan'], ['Kerkweg-West'], ['Dreef']]), sleutel: VERKEER,
      tekst: ['Ook vrachtwagens verdwijnen daar: van ongeveer 850 nu naar 350 per dag.'], bron: prog + ' Kerkweg-West is een eigen berekening. Vrachtwagens: geluidsonderzoek, 2022.' }) },
    { id: 'bentwoudlaan-hefbrug', h: 4, stel: west('met'), kijk: [[1500, 850, 0], -.62, 1.06, 900], kaart: () => ({
      kop: 'Bij de hefbruggen helpt de weg weinig', beeld: wegen([['Hefbrug Waddinxveen'], ['Hefbrug Boskoop']]), sleutel: VERKEER,
      tekst: ['De Bentwoudlaan gaat niet over de Gouwe. Wie naar de overkant moet, blijft de brug nodig hebben. Ook de provincie noemt het effect beperkt.'], bron: prog + ' De hefbrug in Waddinxveen is een eigen berekening. Goudappel kwam in 2019 op 6% minder. Oordeel van de provincie: nota van beantwoording, 2023.' }) },
    { id: 'bentwoudlaan-drukker', h: 5, stel: west('met'), kijk: [[-250, 600, 0], -.3, .72, 8600], kaart: () => ({
      kop: 'Aan beide uiteinden van de weg wordt het drukker', beeld: wegen([['Vredenburghlaan'], ['Hoogeveenseweg, naar Hazerswoude', 'Hoogeveenseweg'], ['Moordrechtboog']]), sleutel: VERKEER,
      tekst: ['De weg trekt ook doorgaand verkeer aan, dat nu vooral over de N209 en de N207 rijdt. En er kan een sluiproute ontstaan vanaf de A12, over de Piet Stuurmanweg.'], bron: prog + ' Hoogeveenseweg: het deel naar Hazerswoude. Doorgaand verkeer: Goudappel, 2019. Sluiproute: Goudappel, 2025.' }) },
    { id: 'bentwoudlaan-spits', h: 6, stel: { tab: 'gemeente', jaar: 2035, gm: { deel: 'kruispunten', wijk: false } }, kijk: [[800, 60, 0], -.3, .62, 12600], kaart: () => ({
      kop: `In de avondspits zijn er ${nl(zwaar(K.met))} kruispunten druk of overvol, in plaats van ${nl(zwaar(K.zonder))}`, beeld: () => spitsen([['Nu', K.nu], ['2035 zonder de weg', K.zonder], ['2035 met de weg', K.met]]), sleutel: AVOND,
      tekst: ['Dat scheelt vooral in het dorp. De drukste kruispunten blijven ook met de weg overvol, zoals bij de hefbrug.'], bron: 'Berekend zonder de Noordkade. Met andere aannames is het 4 tot 8 in plaats van 6 tot 12. Goudappel zag in 2019 geen verbetering bij de overvolle kruispunten.' }) },
    { id: 'bentwoudlaan-dorp', h: 7, stel: west('met'), kijk: [[300, 1500, 0], -.6, .86, 4200], kaart: () => ({
      kop: `Bij ongeveer ${nl(rond(Q.dorp.minder, 10))} huizen wordt het merkbaar stiller`, beeld: () => getal(nl(rond(Q.dorp.meer, 10)), `huizen krijgen juist merkbaar meer geluid, van de ${nl(Q.dorp.huizen)} in de berekening`), sleutel: VERKEER,
      tekst: ['Stiller wordt het langs straten waar minder verkeer rijdt, zoals het Noordeinde. Merkbaar is 1,5 decibel of meer.'], bron: 'Berekend met de officiële rekenregels voor geluid, voor 2035 met en zonder de weg.' }) },
    { id: 'bentwoudlaan-suyt', h: 7, stel: west('met', 'deur'), deur: true, kaart: () => ({
      kop: 'In ’t Suyt hoor je de weg wel, ook achter een scherm', beeld: () => getal(nl(W.met.huis.mid), 'decibel bij een doorsnee huis', W.zonder.huis.mid),
      tekst: [`Er komen een groen scherm van 3 meter hoog en stil asfalt. Zonder die maatregelen zou het ${nl(W.kaal.huis.mid)} decibel zijn.`], bron: 'Berekend voor 2035, met de officiële rekenregels. De A12, treinen en vliegtuigen tellen niet mee. Nieuwe huizen langs zo’n weg mogen tot 50 decibel gewoon worden gebouwd.' }) },
    { id: 'bentwoudlaan-voor', h: 8, stel: west('met'), kijk: [[-150, 1300, 0], -.35, .72, 7600], kaart: () => ({
      kop: 'Waarom de een voor de weg is en de ander tegen', beeld: lijstjes(['Er rijdt minder verkeer door het dorp, en minder kruispunten zijn druk.', 'Van de A12 en de A20 naar Boskoop of Hazerswoude ben je flink sneller.', 'Vrachtverkeer uit Boskoop komt zonder dorpskern bij de A12.'], ['Bij de hefbruggen en de drukste kruispunten lost de weg weinig op.', 'In de streek wordt meer gereden, en gaat in de avondspits 8% meer tijd verloren.', 'Er komt geluid bij aan de rand van het dorp, en een weg door open landschap.']), sleutel: VERKEER,
      tekst: [], bron: 'Bronnen: milieurapport van de provincie (2022), zienswijzen (2023) en de maquette. Per kilometer is het tijdverlies 6 tot 7% kleiner.' }) },
    { id: 'bentwoudlaan-besluit', h: 9, stel: west('met'), kijk: [[-500, 1500, 0], -.5, .9, 4200], kaart: () => ({
      kop: 'De weg is vastgesteld en moet eind 2029 open zijn', beeld: mijlpalen([['Januari 2026', 'Provinciale Staten stellen het plan vast. Een deel van de Staten wilde het uitstellen.'], ['Juli 2026', 'Het eerste besluit over onteigening van grond.'], ['Tot 2029', 'De aanleg.'], ['Eind 2029', 'De weg moet open zijn.', 1]]),
      tekst: [], bron: 'Bron: provincie Zuid-Holland.' }) },
    { id: 'bentwoudlaan-slot', h: 10, stel: { ...west('met'), avond: 1 }, kijk: [[-200, 1700, 0], -.5, .98, 3800], ...slot(['Kijk zelf wie eroverheen rijdt, waar het rustiger wordt en wat je hoort in ’t Suyt.']) },
  ] };

  // ---- 3. de hefbrug maanden dicht. In 2029 ligt de Bentwoudlaan er nog niet, in 2030 wel
  const H = Q.hefbrug, h20 = verdeel(H.delen, 20), naar = (k, ...L) => H[k].heen.filter(q => L.includes(q.naam)).reduce((a, q) => a + q.n, 0), WEGEN = ['Coenecoopbrug', 'Beijerincklaan'];
  const drukst = [[800, 60, 0], -.3, .62, 12600], plannen29 = 'Berekend in de maquette, met de bouwplannen die in 2029 klaar zijn, zonder de Noordkade.', kr29 = (jaar, dicht) => ({ tab: 'gemeente', jaar, gm: { deel: 'kruispunten', wijk: false, dicht } });
  const hefbrug = { haltes: ['De brug gaat dicht', 'Eerdere keren', 'Wie er rijdt', 'De omweg', 'Waar het drukker wordt', 'De avondspits', 'Met de Bentwoudlaan', 'Fietsers', 'In dezelfde jaren', 'Wat nog open is', 'Slot'], stappen: [
    { id: 'hefbrug-dicht', h: 0, stel: hef('open', 'deur'), reis: VLUCHT.hefbrug, kaart: () => ({
      kop: 'Tussen 2028 en 2030 gaat de hefbrug dicht voor onderhoud', beeld: () => getal(af(H.dag), 'auto’s per dag moeten dan een andere weg zoeken'),
      tekst: ['Hoelang de brug dichtgaat, is nog niet bekend. Het vorige grote onderhoud, in 2012, duurde vijf maanden.'], bron: 'Bronnen: Omroep West, 2012 en 2026. Aantal auto’s: Goudappel, 2024/2025.' }) },
    { id: 'hefbrug-eerder', h: 1, stel: hef('open', 'deur'), kijk: [[1540, 812, 8], .62, 1.24, 270], kaart: () => ({
      kop: 'Er ging al vaker een brug lang dicht', beeld: mijlpalen([['1964', 'Drie maanden dicht. Er vaart een boot.'], ['2012', 'Vijf maanden dicht. Er vaart een pont.'], ['2015', 'Zeven maanden dicht, na een aanvaring.'], ['2018', 'Ruim twee weken dicht voor auto’s.'], ['2021', 'Een maand dicht, met een drijvende brug.'], ['2025', 'De Coenecoopbrug is tien weken dicht. In de spits staan er files op de N207.']]),
      tekst: [], bron: 'Bronnen: Infrasite, Omroep West, Wikipedia, provincie Zuid-Holland en Gouwe IJssel Nieuws.' }) },
    { id: 'hefbrug-wie', h: 2, stel: hef('open', 'wie'), kijk: [[900, 700, 0], -.3, .64, 10600], kaart: () => ({
      kop: `${20 - h20[3]} van de 20 auto’s op de brug rijden van of naar Waddinxveen`, beeld: wie('hefbrug'), sleutel: HERKOMST('waar de auto’s vandaan komen of heen gaan'),
      tekst: ['Het dorp ligt vooral ten westen van de Gouwe, de N207 loopt aan de oostkant. De brug verbindt die twee.'], bron: 'Berekend met het verkeersmodel van de maquette. Dat is afgestemd op 30 telpunten. De provincie zag in 2026 hetzelfde in gegevens van navigatie.' }) },
    { id: 'hefbrug-omweg', h: 3, stel: hef('voor', 'wie'), kijk: [[900, 700, 0], -.3, .64, 10600], kaart: () => ({
      kop: `${naar('voor', ...WEGEN)} van de 20 auto’s rijden dan over de Coenecoopbrug of de Beijerincklaan`, beeld: heen(H.voor.heen), sleutel: HERKOMST('waar de auto’s van de hefbrug dan rijden'),
      tekst: [`Zonder file zijn ze gemiddeld ${J(H.voor.min)} minuten langer onderweg. Voor 1 op de ${J(1 / H.voor.veel)} is het minstens 5 minuten. In de spits komt daar wachttijd bij.`], bron: 'Berekend voor 2029, zonder de Bentwoudlaan. Aanname: iedereen rijdt om. In het echt pakt een deel de fiets.' }) },
    { id: 'hefbrug-drukker', h: 4, stel: hef('voor'), kijk: [[850, 250, 0], -.32, .7, 8200], kaart: () => ({
      kop: `De Coenecoopbrug krijgt er ${af(H.voor.weg.Coenecoopbrug - H.open.weg.Coenecoopbrug)} auto’s per dag bij`, beeld: wegen([['Coenecoopbrug'], ['Kanaaldijk'], ['Beijerincklaan'], ['Henegouwerweg (N207)', 'Henegouwerweg']], H.open, H.voor, 'Auto’s per dag in 2029, met de hefbrug open en dicht'), sleutel: VERKEER,
      tekst: [`Gaat die brug open, dan wachten daar in de spits ${nl(H.voor.rij.n)} auto’s, in plaats van ${nl(H.open.rij.n)}.`], bron: `${plannen29} De Coenecoopbrug is gemiddeld ${String(RIJ).replace('.', ',')} minuten open (brugopeningen in 2026).` }) },
    { id: 'hefbrug-spits', h: 5, stel: kr29(2029, true), kijk: drukst, kaart: () => ({
      kop: `Op ${nl(H.voor.langer)} kruispunten wacht je dan langer in de avondspits`, beeld: volte('open', 'voor', 'Hoe vol het kruispunt zit in 2029, met de hefbrug dicht'), sleutel: AVOND,
      tekst: ['Bij de Dreef en de Zuidplaslaan is ook een nieuwe brandweerkazerne gepland.'], bron: 'Berekend zonder de Noordkade. Met andere aannames zijn het 3 tot 7 kruispunten. De percentages zijn grof: 30 punten lager of 50 hoger kan ook. Kazerne: Gouwe IJssel Nieuws.' }) },
    { id: 'hefbrug-na', h: 6, stel: kr29(2030, true), kijk: drukst, kaart: () => ({
      kop: 'Ligt de Bentwoudlaan er al, dan blijft de Dreef rustig', beeld: volte('openna', 'na', 'Hoe vol het kruispunt zit in 2030, met de hefbrug dicht'), sleutel: AVOND,
      tekst: [`${naar('na', 'Bentwoudlaan')} van de 20 auto’s nemen dan de nieuwe weg. Op ${nl(H.na.langer)} kruispunten wacht je wel langer, zoals bij de Sterrenlaan.`], bron: 'Berekend zonder de Noordkade, met het verkeer van 2035. Met andere aannames zijn het 3 tot 6 kruispunten.' }) },
    { id: 'hefbrug-fiets', h: 7, stel: hef('voor', 'deur'), kijk: [[1540, 795, 14], -.42, 1.26, 162], kaart: () => ({
      kop: `Voor fietsers is het zonder pont ${J(H.fiets / 1000)} kilometer om`, beeld: () => getal(`${J(H.fiets / 1000)} km`, 'naar de overkant, in plaats van 200 meter'),
      tekst: ['In 2012 voer er een pont voor 35 fietsers tegelijk, en in 2021 lag er een drijvende brug. Wat er nu komt, is nog niet bekend.'], bron: 'Omweg over de Coenecoopbrug, gemeten op de kaart. Eerdere keren: Omroep West, 2012, en Gouwe IJssel Nieuws, 2021. De pont en het schip zijn een voorbeeld en varen hier sneller dan in het echt.' }) },
    { id: 'hefbrug-jaren', h: 8, stel: hef('voor'), kijk: [[950, 1500, 0], -.3, .66, 9800], kaart: () => ({ sleutel: VERKEER,
      kop: 'In dezelfde jaren gebeurt er meer', beeld: mijlpalen([['Vanaf 2027', 'De bouw van de Noordkade begint, op de plek van een oude fabriek.'], ['Najaar 2027', 'Het werk aan de Brugweg kan op zijn vroegst beginnen.'], ['2028 tot 2030', 'Ook de hefbruggen in Boskoop en Alphen gaan dicht voor onderhoud.'], ['Eind 2029', 'De Bentwoudlaan moet open zijn.', 1]]),
      tekst: ['Gaat de brug in Boskoop tegelijk dicht, dan wordt het drukker dan hier is berekend.'], bron: 'Bronnen: gemeente Waddinxveen, provincie Zuid-Holland en Omroep West, 2026.' }) },
    { id: 'hefbrug-vragen', h: 9, stel: hef('voor', 'deur'), kijk: [[1540, 812, 8], -1.05, 1.14, 400], kaart: () => ({
      kop: 'Wat bekend is, en wat nog niet', beeld: lijstjes(['De hefbrug gaat tussen 2028 en 2030 dicht voor onderhoud.', 'Groot onderhoud is eens in de vijftien jaar nodig.', 'De Bentwoudlaan moet eind 2029 open zijn.'], ['Wanneer de brug precies dichtgaat, en hoelang.', 'Of er een pont of een drijvende brug komt voor fietsers.', 'Hoe brandweer en ambulance aan de overkant komen.', 'Of de brug in Boskoop tegelijk dichtgaat.'], 'Bekend', 'Nog niet bekend'),
      tekst: [], bron: 'Bronnen: Omroep West en provincie Zuid-Holland, 2026.' }) },
    { id: 'hefbrug-slot', h: 10, stel: { ...hef('voor', 'deur'), avond: 1 }, kijk: [[1540, 805, 6], -.55, 1.16, 330], ...slot(['Kies zelf wanneer de brug dichtgaat, en kijk op de kaart of bij de brug wat er verandert.']) },
  ] };
  return { brugweg, bentwoudlaan, hefbrug };
}
