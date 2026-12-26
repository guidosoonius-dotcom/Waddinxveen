// Verkeer: routes over het echte wegennet (NWB) en de wachtrij bij de hefbrug.
// Alles hier is rekenwerk zonder beeld, zodat het los te toetsen is (zie pipeline/toets-verkeer.mjs).
import { VOLGORDE } from './planning.js';

export const BRUG_NU = 10500;          // motorvoertuigen per etmaal over de hefbrug, 2024/2025 (Goudappel, in de Gebiedsvisie Sleutelkwartier Noord). Past bij oudere tellingen: 10.100 in 2003, 11.000 rond 2012
export const GROEI = {                 // al het andere verkeer op de hefbrug in 2040, dus zonder de wijk
  gelijk: { naam: 'Blijft gelijk', brug: BRUG_NU },    // Goudappel komt in 2040 mét de wijk op 12.700. Min de wijk is dat ongeveer het verkeer van nu
  hoog: { naam: 'Groeit hard', brug: 14000 },          // provincie, regionaal verkeersmodel RVMH 5.0, 2040 met hoge groei: 15.900 inclusief nieuwbouw in Waddinxveen, hier min de 1.800 van de wijk
};
export const AANNAMES = {              // startwaarden; elk schuifje in de maquette verandert deze
  // ritten en functies samen geven precies de prognose van Goudappel (27 oktober 2025, in de raadsmemo van 4 december 2026): 9.500 per etmaal bij 1.500 woningen, 11.900 bij 2.150
  ritten: 3.7,                         // autoritten per woning per etmaal
  functies: 3950,                      // ritten per etmaal van en naar scholen, zorg en werk in de wijk, als die af is
  mijden: 3,                           // minuten die mensen willen omrijden om de brug te mijden
  spits: 8.5,                          // % van het etmaal in het drukste uur
  richting: 55,                        // % in de drukste richting, in de avondspits het dorp in
  licht: 1150,                         // auto's per uur van en naar de hefbrug, beide kanten samen, die het verkeerslicht op de N207 aankan (zie LICHT)
  dicht: 5,                            // minuten dat de weg dicht is per opening
  tussen: 60,                          // minuten van opening tot opening: in de avondspits (twee uur) ging de brug in het najaar van 2026 ongeveer twee keer per werkdag open (routly.nl). De provincie rekende in 2022 met vijf keer, het gemiddelde van mei 2019. Dat is om de 24 minuten
};
// Het verkeerslicht op de N207 staat 36 meter van het midden van de brug. Iedereen die over de brug komt of erheen wil, moet erlangs. Hoe het licht staat afgesteld, is niet openbaar te vinden. De 1.150 is dus een AANNAME, van twee kanten benaderd (pipeline/toets-kruispunten.mjs):
// met rondjes van 100 tot 160 seconden, waarvan er 16 tot 32 opgaan aan wisselen en aan overstekende fietsers, kan het licht 950 tot 1.300 auto's aan. En in de Wegenscan van de gemeente zit dit kruispunt in 2021 voor 80 tot 90% vol. Daarbij past 1.050 tot 1.200.
// Bij 13.400 auto's per dag gaat de rij zo de hele spits niet meer weg. Dat zag de provincie ook in haar simulatie van 2022.
export const LICHT = { rondje: 150, rustig: 120, wissel: 5, stroom: 1620, rechts: .215, vlot: 1000 }; // seconden per rondje (na een opening en normaal), seconden verlies per keer wisselen, en auto's per uur per rijstrook als het groen is
// Zonder open brug, met een tunnel bij de hefbrug, komen er rond de 1.400 auto's in het drukste uur: meer dan de 1.150. Een tunnel vraagt dus ook om een ander kruispunt.
// rechts: het deel dat vanaf Boskoop rechtsaf het dorp in gaat. Die auto's krijgen groen samen met twee andere richtingen. Zij zijn dus zo weg, met vlot auto's per uur

export const BEDRIJF_NU = 2700;        // ritten van en naar het gebied zoals het nu is (Goudappel)
export const TOTAAL_PLAN = 1544;       // woningen in de proefverkaveling van het stedenbouwkundig plan, november 2026

// Straten met een cijfer van Goudappel (Gebiedsvisie Sleutelkwartier Noord, p. 49): nu, en in 2040 met de wijk zonder en met knip. De maquette rekent zelf en laat dat ernaast zien.
// randweg: wat de Verlengde Bentwoudlaan vanaf 2030 weghaalt. Zo gekozen dat de maquette met de wijk op de 7.500 van Goudappel uitkomt.
export const GETELD = {
  'Oranjelaan': { id: 'oranjelaan', nu: 2500, goudappel: [5000, 500] },
  'Juliana van Stolberglaan': { id: 'stolberglaan', nu: 10500, randweg: -3900, goudappel: [7500, 11000] },
  'Willem de Zwijgerlaan': { id: 'zwijgerlaan', nu: 2500, goudappel: [3500, 5100] },
};
export const GOUDAPPEL_BRUG = [12700, 12100]; // hefbrug in 2040 met de wijk, zonder en met knip

// hoeveel woningen er staan als een kamer begint, bij bouwen in de vaste volgorde
export const begin = kamers => kamers.map(k => VOLGORDE.slice(0, VOLGORDE.indexOf(k.n)).reduce((s, n) => s + kamers.find(q => q.n === n).won, 0));
// welk deel van elke kamer er dan staat bij een aantal woningen
export const klaar = (kamers, won) => { const b0 = begin(kamers); return kamers.map((k, i) => Math.max(0, Math.min(1, (won - b0[i]) / k.won))); };

// Verkeersvraag: per kamer de nieuwe ritten, de ritten van bedrijven die vertrekken en die van bedrijven die er nog zitten.
// stand: per kamer welk deel er staat (0 tot 1, zie planning.js), of een aantal woningen in de vaste volgorde
// Verandert de gebruiker het ontwerp, dan staat in k.nu het aantal woningen per kamer (gewogen naar parkeernorm: minder parkeerplekken, minder ritten) en in k.vzNu de m2 voorzieningen (zie budget.js)
export function vraag(kamers, stand, a) {
  const cum = kamers.reduce((s, k) => s + k.won, 0), los = Array.isArray(stand), deel = los ? stand : klaar(kamers, stand), won = los ? kamers.reduce((s, k, i) => s + k.won * deel[i], 0) : stand;
  const M = kamers.map(k => k.vzNu ?? k.vz), vz = M.map((m, i) => m * deel[i]), S = vz.reduce((s, v) => s + v, 0) || 1, B = kamers.reduce((s, k) => s + k.bedrijf, 0), F = a.functies * Math.min(1, won / 1500) * M.reduce((s, m) => s + m, 0) / kamers.reduce((s, k) => s + k.vz, 0);
  return { nieuw: kamers.map((k, i) => ({ knoop: k.knoop, ritten: (k.nu ?? k.won * Math.max(1, won / cum)) * deel[i] * a.ritten + F * vz[i] / S })), weg: kamers.map((k, i) => ({ knoop: k.knoopNu, ritten: BEDRIJF_NU * k.bedrijf / B * Math.min(1, deel[i] * 12) })), blijft: kamers.map((k, i) => ({ knoop: k.knoopNu, ritten: BEDRIJF_NU * k.bedrijf / B * Math.max(0, 1 - deel[i] * 12) })) };
}

// Extra verbinding over de Gouwe. rem: welk deel van 'mijden' je op die route nog merkt. Een brug gaat ook open (1). In een tunnel wacht je nooit, maar rotondes en 30 km/u blijven (AANNAME: de helft).
// band: laagste en hoogste uitkomst op de hefbrug bij andere aannames over de routekeuze, als deel van de uitkomst hier (pipeline/bandbreedte.mjs).
// Kosten in miljoenen euro's: [midden, laag, hoog]. Hoe het huidige verkeer zich verplaatst, staat in data/dorp.json (pipeline/dorp.mjs), behalve bij het Gouwebos: daar heeft de provincie het berekend.
export const OEVERS = {
  geen: { naam: 'Geen', prijs: 'zoals nu', plek: 'geen' },
  brug: { naam: 'Brug Noordkade', prijs: '± € 40 miljoen', plek: 'noordkade', rem: 1, ruw: true, band: [.95, 1.07], kosten: [40] },             // Omroep West (2022): een nieuwe brug bij Boskoop kost al snel circa 40 miljoen
  tunnel: { naam: 'Korte tunnel Noordkade', prijs: '± € 70 miljoen', plek: 'noordkade', rem: .5, ruw: true, band: [.84, 1.15], kosten: [68, 51, 85] },   // aquaduct Gnephoek, Alphen (2026): 63 miljoen plus minstens 5, bandbreedte 25%
  bos: { naam: 'Tunnel Gouwebos', prijs: '€ 774 miljoen', plek: 'bos', deel: -.05, trekt: 7300, kosten: [774, 580, 1083] },  // provincie Zuid-Holland, EB-25014257 (2026), excl. btw: hefbrug van 15.900 naar 15.100 (5% minder), inclusief vrachtverbod en lagere snelheid
  hefbrug: { naam: 'Tunnel bij de hefbrug', prijs: '€ 70 tot 320 miljoen', plek: 'geen', rem: .5, vrij: true, ruw: true, band: [.92, 1.29], kosten: [null, 70, 320] },  // GEEN raming: tussen aquaduct Gnephoek (open polder) en de tunnel door Broek in Waterland (door een dorp, quickscan 2026)
};
// [minuten op de nieuwe verbinding, minuten op de hefbrug] die mensen willen omrijden om die route te mijden
export const weerstand = (o, mijden) => o.vrij ? [0, mijden * o.rem] : [mijden * (o.rem || 0), mijden];
// hoelang de rij blijft staan, als marge in minuten: 17 wordt [15, 20], 50 wordt [40, 50]. De rijdende auto's (simulatie.js) zijn een lange rij tot een vijfde eerder kwijt dan de formule van wachtrij()
export const marge = m => { const op5 = (x, f) => f(x / 5) * 5; return m < 8 ? [Math.max(1, Math.round(m))] : m < 25 ? [op5(m, Math.floor), op5(m, Math.floor) + 5] : [op5(m * .8, Math.floor), op5(m, Math.round)]; };
// en hoeveel langer in woorden: '15% langer', 'ongeveer twee keer zo lang'. Bij een lange rij de ondergrens, want dan telt elke auto die het licht meer of minder aankan zwaar
export const keer = f => f < 1.35 ? `${Math.round((f - 1) * 20) * 5}% langer` : `${f < 1.75 ? 'ongeveer anderhalf' : f < 2.5 ? 'ongeveer twee' : 'minstens ' + (['twee', 'drie', 'vier', 'vijf'][Math.round(f) - 3] || 'vijf')} keer zo lang`;
export const GEEN_RIJ = { uur: 0, n: 0, herstel: 0, achteraan: 0, rest: 0, over: () => 0, verlies: 0 };

// Routekeuze. Niet iedereen neemt dezelfde weg: er zijn twaalf soorten automobilisten, elk met een eigen voorkeur per straat. Per soort is er een snelste route met en een zonder de hefbrug,
// en daartussen verdeelt het verkeer zich naar reistijd plus 'mijden'. De waarden passen bij de tellingen en bij wat Goudappel voor de knip berekende (pipeline/ijken.mjs en toets-verkeer.mjs).
export const KEUZE = { soorten: 12, voorkeur: .2, spreiding: 2 }; // voorkeur: spreiding in de reistijd per straat (.2 is zo'n 20%); spreiding: minuten
// deel dat over de hefbrug gaat, bij t0 minuten zonder en t1 minuten met de brug. Een route die veel langer is dan de andere telt niet mee.
export const kans = (t0, t1, mijden) => !(t1 <= 1.4 * t0 + 3) ? 0 : !(t0 <= 1.4 * t1 + 3) ? 1 : 1 / (1 + Math.exp((t1 + mijden - t0) / KEUZE.spreiding));
const toeval = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export class Net {
  constructor(d) {
    this.k = d.knopen; this.poorten = d.poorten; this.namen = d.namen; this.brug = d.brug; this.wijk = d.wijk; this.meet = d.meet; this.knip = d.knip; this.buurten = d.buurten; this.gepland = d.gepland; this.dicht = d.dicht; this.straks = true; // straks: met de wegen die er in 2030 liggen
    this.trek = d.buurten.flatMap(([, inw, banen, K]) => K.map(([k, w]) => [k, (inw * .6 + banen * 2) * w])); this.intern = 1 - d.poorten.reduce((s, p) => s + p[3], 0); // ritten die in het dorp blijven, naar inwoners en werk
    this.scc = new Set(d.scc);
    this.v = d.vakken.map(([a, b, t, r, n, p]) => ({ a, b, t: t / 60, r, s: n, n: d.namen[n], p })); for (const i of this.dicht) this.v[i].uit = true; this.soorten(); // dicht: fietspaden die in het NWB als straat staan
    this.oever('geen');
  }
  soorten() {                          // per soort een factor per straat, in paren die elkaar opheffen
    const r = toeval(27); this.smaak = []; for (let i = 0; i < KEUZE.soorten; i += 2) { const z = this.namen.map(() => KEUZE.voorkeur * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())); this.smaak.push(z.map(Math.exp), z.map(q => Math.exp(-q))); }
  }
  bouw() {                             // uit[k] = [knoop, vak], in[k] = omgekeerd; T = minuten per vak voor elke soort automobilist
    const N = this.k.length; this.uit = Array.from({ length: N }, () => []); this.in = Array.from({ length: N }, () => []);
    this.v.forEach((e, i) => {
      if (e.uit) return;
      if (e.r !== 2) { this.uit[e.a].push([e.b, i]); this.in[e.b].push([e.a, i]); }
      if (e.r !== 1) { this.uit[e.b].push([e.a, i]); this.in[e.a].push([e.b, i]); }
    });
    this.T0 = Float64Array.from(this.v, e => e.t); this.T = this.smaak.map(z => Float64Array.from(this.v, e => e.t * (z[e.s] ?? 1)));
  }
  knoopBij(x, y, naam) {
    let m = 1e18, b = -1; const ok = naam && new Set(this.v.flatMap(e => e.n === naam ? [e.a, e.b] : []));
    this.k.forEach(([u, w], i) => { if (!this.scc.has(i) || (ok && !ok.has(i))) return; const q = (u - x) ** 2 + (w - y) ** 2; if (q < m) { m = q; b = i; } });
    return b;
  }
  vakErbij([x, y, m], [u, w, n], km, naam, zichtbaar) {
    const a = this.knoopBij(x, y, m), b = this.knoopBij(u, w, n), [p, q] = [this.k[a], this.k[b]];
    return this.v.push({ a, b, t: Math.hypot(p[0] - q[0], p[1] - q[1]) / 1000 / km * 60 + .25, r: 0, n: naam, p: zichtbaar && [...p, ...q], uit: true }) - 1;
  }
  // stand van het net: extra verbinding over de Gouwe ('geen', 'noordkade' of 'bos'), wel of geen knip, en minuten wachttijd op die verbinding
  oever(plek, knip = false, straf = 0) {
    this.extras ??= {
      noordkade: this.vakErbij([1640, 1640, 'Noordkade'], [1700, 1660, 'Henegouwerweg'], 40, 'Nieuwe verbinding', true),
      bos: this.vakErbij([-349, 2930, 'Verlengde Bentwoudlaan'], [1660, 2890, 'Gouwedreef'], 60, 'Tunnel Gouwebos', false),
    };
    for (const k in this.extras) { const e = this.v[this.extras[k]]; e.t0 ??= e.t; e.t = e.t0 + straf; e.uit = k !== plek; } this.v[this.knip].uit = knip; for (const i of this.gepland) this.v[i].uit = !this.straks;
    const s = [plek, knip, straf, this.straks].join(), K = this.caches ??= new Map(); this.extra = this.extras[plek] ?? -1;
    if (!K.has(s)) { this.bouw(); if (K.size > 9) K.delete(K.keys().next().value); K.set(s, { uit: this.uit, in: this.in, T0: this.T0, T: this.T, cache: new Map() }); } Object.assign(this, K.get(s)); this.stand = s;
  }
  // kortste paden vanaf s zonder de hefbrug: D minuten, V vorige knoop, W vak ernaartoe, O de volgorde waarin de knopen zijn bereikt
  boom(s, buren, T = this.T0) {
    const N = this.k.length, D = new Float32Array(N).fill(Infinity), V = new Int16Array(N).fill(-1), W = new Int16Array(N).fill(-1), O = new Int16Array(N), H = [[0, s]], klaar = new Uint8Array(N); let n = 0; D[s] = 0;
    const op = x => { let i = H.push(x) - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= x[0]) break; H[i] = H[p]; i = p; } H[i] = x; };
    const af = () => { const t = H[0], x = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= x[0]) break; H[i] = H[c]; i = c; } H[i] = x; } return t; };
    while (H.length) { const [d, u] = af(); if (klaar[u]) continue; klaar[u] = 1; O[n++] = u; for (const [v, e] of buren[u]) { if (e === this.brug) continue; const q = d + T[e]; if (q < D[v]) { D[v] = q; V[v] = u; W[v] = e; op([q, v]); } } }
    return { D, V, W, O, n };
  }
  pad(B, t) { const L = []; let g = 0; while (B.V[t] >= 0 && g++ < 5000) { L.push(B.W[t]); t = B.V[t]; } return L; }
  // bomen vanaf beide kanten van de hefbrug, per richting (0 heen, 1 terug) en soort
  brugbomen() { const e = this.v[this.brug]; if (!this.cache.has('brug')) this.cache.set('brug', [this.uit, this.in].map(b => this.T.map(T => [this.boom(e.a, b, T), this.boom(e.b, b, T)]))); return this.cache.get('brug'); }
  // kortste tijd mét de hefbrug: [minuten, aan welke kant je de brug op gaat (0 west, 1 oost)], gezien vanaf de bron
  over(B, r, z, t) { const e = this.v[this.brug], G = this.brugbomen()[r][z], w = B.D[e.a] + G[1].D[t], o = B.D[e.b] + G[0].D[t], b = this.T[z][this.brug]; return w <= o ? [w + b, 0] : [o + b, 1]; }
  // alles wat bij één bron hoort: bomen per richting en soort, en de bestemmingen met hun aandeel
  bron(s) {
    if (this.cache.has(s)) return this.cache.get(s); const R = [this.uit, this.in].map(b => this.T.map(T => this.boom(s, b, T)));
    const dorp = this.trek.map(([k, a]) => { let t = 0; R[0].forEach((B, z) => t += Math.min(B.D[k], this.over(B, 0, z, k)[0]) / this.T.length); return { u: k, i: k, g: -1, w: k === s || !isFinite(t) ? 0 : a * Math.exp(-.15 * t) * (1 - Math.exp(-((t / 2.5) ** 2))) }; }), som = dorp.reduce((t, q) => t + q.w, 0); // dichterbij telt zwaarder, maar heel korte ritten gaan lopend of met de fiets
    for (const q of dorp) q.w *= this.intern / som; const B = { R, doel: [...this.poorten.map(([, u, i, w], g) => ({ u, i, g, w })), ...dorp.filter(q => q.w)] }; this.cache.set(s, B); return B;
  }
  // loopt alle ritten langs: per(ritten, richting, soort, bestemming, kant), met kant -1 zonder de hefbrug, 0 als je hem vanaf het westen op gaat en 1 vanaf het oosten (gezien vanaf de bron)
  ritten({ knoop, ritten }, mijden, per) {
    const { R, doel } = this.bron(knoop); R.forEach((S, r) => S.forEach((B, z) => { for (const d of doel) { const t = r ? d.i : d.u, [t1, kant] = this.over(B, r, z, t), t0 = B.D[t]; if (t0 === Infinity && t1 === Infinity) continue; const q = ritten * d.w / 2 / R[0].length, p = kans(t0, t1, mijden); if (p < 1) per(q * (1 - p), r, z, d, -1, B); if (p > 0) per(q * p, r, z, d, kant, B); } }));
  }
  // verdeelt ritten vanaf bronnen [{knoop, ritten}] over het net -> ritten per vak, en het deel over de hefbrug
  verdeel(bronnen, mijden, mee) {
    const F = new Float64Array(this.v.length), N = this.k.length, e = this.v[this.brug], G = this.brugbomen(), na = new Map(), A = new Float64Array(N); let tot = 0;
    const duw = (A, B) => { for (let i = B.n - 1; i > 0; i--) { const k = B.O[i], q = A[k]; if (q) { F[B.W[k]] += q; A[B.V[k]] += q; } } A.fill(0); };
    for (const b of bronnen) if (b.ritten) { tot += b.ritten; let vorig = null; this.ritten(b, mijden, (q, r, z, d, kant, B) => { if (mee && !(q *= mee(d))) return; if (vorig !== B) { if (vorig) duw(A, vorig); vorig = B; } const t = r ? d.i : d.u; if (kant < 0) { A[t] += q; return; }
      F[this.brug] += q; A[kant ? e.b : e.a] += q; const boom = G[r][z][1 - kant]; if (!na.has(boom)) na.set(boom, new Float64Array(N)); na.get(boom)[t] += q; }); if (vorig) duw(A, vorig); }
    for (const [B, A] of na) duw(A, B); return { F, brug: F[this.brug], tot };
  }
  // welk deel van de ritten van één bron over de hefbrug gaat. Het verkeer verdeelt zich naar rato, dus hiermee is het effect van elk ontwerp direct uit te rekenen
  aandeel(knoop, mijden) { let b = 0; this.ritten({ knoop, ritten: 1 }, mijden, (q, r, z, d, kant) => { if (kant >= 0) b += q; }); return b; }
  // de route van één rit, als vakken in rijrichting en de knoop waar hij begint
  route(knoop, r, z, d, kant) {
    const { R } = this.bron(knoop), e = this.v[this.brug], t = r ? d.i : d.u, B = R[r][z], P = kant < 0 ? this.pad(B, t) : [...this.pad(this.brugbomen()[r][z][1 - kant], t), this.brug, ...this.pad(B, kant ? e.b : e.a)]; return r ? [P, d.i] : [P.reverse(), knoop];
  }
}

// Wachtrij bij één opening in de spits. Als de brug weer dicht is, moet iedereen door het verkeerslicht op de N207. Dat verdeelt het groen over beide kanten van de brug, en intussen sluiten er achteraan nieuwe auto's aan.
// n: wachtend als de brug zakt, herstel: minuten tot de rij weg is, achteraan: minuten tot de laatste van die wachtenden door het licht is, rest: wat er nog staat als de brug weer opengaat
// verlies: uren wachten van iedereen samen, tot de rij weg is of tot de brug weer opengaat
export function wachtrij(etmaal, a) {
  const uur = etmaal * a.spits / 100, n = uur * a.dicht / 60, R = LICHT.rechts, kort = n * R / (LICHT.vlot - uur * R) * 60; // kort: minuten tot iedereen die rechtsaf gaat weg is
  const lang = t => (1 - R) * Math.max(0, n - (a.licht - uur) * (t - a.dicht) / 60), over = t => t <= a.dicht ? uur * t / 60 : lang(t) + R * n * Math.max(0, 1 - (t - a.dicht) / kort), herstel = uur < a.licht ? n / (a.licht - uur) * 60 : Infinity, rest = over(a.tussen);
  return { uur, n, herstel, achteraan: n / a.licht * 60, rest, over, verlies: (n * a.dicht + (lang(a.dicht) + lang(a.tussen)) * Math.min(herstel, a.tussen - a.dicht) + R * n * kort) / 120 };
}
