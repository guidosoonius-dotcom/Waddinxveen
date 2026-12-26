// Bouwen met regels en een budget: het ontwerp per bouwveld, de spelregels uit het plan en de som van grondprijs, bouwkosten en opbrengst.
// Alles hier is rekenwerk zonder beeld, zodat het los te toetsen is (zie pipeline/toets-budget.mjs). Bedragen zijn exclusief btw, prijspeil 2026.
// Dit is NIET de grondexploitatie van de gemeente: die is niet openbaar te vinden. De bronnen met links staan in de plantekst (index.html, #geldbron).

import { TOTAAL_PLAN } from './verkeer.js';

// ---- soorten woningen, steeds in deze volgorde
// deel: verdeling in de proefverkaveling (DOSP p. 119). min: woonbeleid (DOSP p. 10). norm: parkeerplekken per woning (DOSP p. 119; betaalbare koop is 18% klein met norm 1 en 10% groot met norm 1,4)
// bvo: m2 vloer per woning. AANNAME, zo gekozen dat het gemiddelde uitkomt op de 184.160 m2 voor 1.544 woningen in het plan
// extra: hoeveel meer de grond onder een appartement waard is dan bij sociale huur (Nota verevening sociale woningbouw Waddinxveen, 2025)
// verhaal: bijdrage per woning aan voorzieningen buiten de wijk (Nota kostenverhaal Waddinxveen 2025). Sociale huur van de corporatie is vrijgesteld
export const SOORT = [
  { id: 'sociaal', naam: 'Sociale huur', deel: .30, min: .30, norm: .8, bvo: 85, extra: 0, verhaal: 0 },
  { id: 'midden', naam: 'Middenhuur', deel: .12, min: .12, norm: .8, bvo: 95, extra: 13000, verhaal: 1850 },
  { id: 'koop', naam: 'Betaalbare koop', deel: .28, min: .20, norm: (18 * 1 + 10 * 1.4) / 28, bvo: 110, extra: 32000, verhaal: 2300 },
  { id: 'vrij', naam: 'Vrije sector', deel: .30, min: 0, norm: 1.4, bvo: 172, extra: 94000, verhaal: 5130 },
];
export const MIX = SOORT.map(s => s.deel);
export const PROGRAMMA = { mix: MIX, sociaal: [1, 0, 0, 0], midden: [0, 1, 0, 0], koop: [0, 0, 1, 0], vrij: [0, 0, 0, 1] };
const som = L => L.reduce((s, x) => s + x, 0), weeg = (m, f) => m.reduce((s, x, i) => s + x * SOORT[i][f], 0);
export const GROEN = 57962 + 26510; // m2 openbaar groen en binnentuinen in het plan (DOSP p. 122)
export const M2 = weeg(MIX, 'bvo'), NORM = weeg(MIX, 'norm'); // gemiddeld 119,3 m2 en 1,076 plek per woning

// ---- kosten
export const KOST = {
  bouw: 1708,          // € per m2 vloer, appartementen tot 6 lagen (kengetallentabel bouwkosten 2026). In die tabel maakt de hoogte tussen 4 en 10 lagen weinig uit
  bij: .30,            // advies, leges, rente, winst en risico, boven op de bouwkosten. AANNAME, gemeenten rekenen met 25 tot 35%
  // gebiedskosten per woning op oude bedrijventerreinen, prijspeil 2023, bij 62 woningen per hectare (EIB, maart 2026, 26 projecten met Woningbouwimpuls). Hier per m2 plangebied, want extra lagen maken de grond niet duurder
  kopen: 30600, aanleg: 14900, maatregelen: 11200, plannen: 6900, dichtheid: 62 / 10000,
  index: 1.08,         // van 2023 naar 2026. AANNAME, afgeleid uit twee kengetallentabellen
  gebied: 219993,      // m2 plangebied (DOSP p. 122)
  hub: 10000,          // tekort per plek in een hub (rekenvoorbeeld provincie Noord-Holland)
  dek: 17000,          // tekort per plek onder de binnentuin (EIB: 16.000 in het gebouw, prijspeil 2023)
  voorziening: 200,    // grondopbrengst per m2 vloer voor scholen, zorg en werk. AANNAME, elders 115 tot 253
  park: 55,            // € per m2 om een bouwveld als park in te richten (rekenvoorbeeld van het Rijk voor woonrijp maken)
};
// startwaarden van de schuiven; elk schuifje in de maquette verandert deze
export const GELD = {
  prijs: 100,          // koopprijzen, 100 = de prijs waarbij de grondwaarden uit de nota van Waddinxveen kloppen
  bouw: 100,           // bouwkosten
  grond: 100,          // panden kopen en slopen
  sociaal: 20000,      // grondprijs per sociale huurwoning (handreiking van het Rijk: 18.000 tot 26.000, appartementen meestal rond 20.000)
  bijdrage: 10,        // miljoen: 5 van het Rijk (Woningbouwimpuls) en 5 van de gemeente (raad, oktober 2024)
};
// hoe onzeker elke post is, voor de bandbreedte. AANNAME
const BAND = { prijs: .05, bouw: .05, kopen: .3, gebied: .2, plek: 5000 };

// ---- spelregels hoogte (DOSP p. 45 en 48)
export const REGEL = { laag: 3, hoog: 5, sprong: 8, toren: 10 };
export const LAAGST = 1, HOOGST = 12; // zo ver kun je zelf gaan
const toeval = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Het ontwerp: per blok het aantal lagen, per bouwveld de functie, voor wie er gebouwd wordt en waar de auto's staan
export class Ontwerp {
  constructor(P) {
    this.P = P; const schaal = TOTAAL_PLAN / som(P.blokken.map(b => b.w)), bvo = P.kamers.map((_, i) => som(P.blokken.filter(b => b.k === i && b.s !== 'hub').map(b => b.a * b.l)));
    // w: woningen, vz: m2 voorzieningen in de plint, naar rato van de vloer in de kamer
    this.B = P.blokken.map((b, i) => ({ i, v: b.v, k: b.k, s: b.s, a: b.a, l0: b.l, l: b.l, w: b.w * schaal, vz: b.s === 'hub' ? 0 : P.kamers[b.k].vz * b.a * b.l / bvo[b.k] }));
    this.V = P.velden.map(v => ({ n: v.n, k: v.k, a: v.a, tuin: v.tuin, hub: !!v.hub, B: this.B.filter(b => b.v === v.n) })); for (const v of this.V) for (const b of v.B) b.V = v; this.velda = som(this.V.map(v => v.hub ? 0 : v.a));
    const r = toeval(11); this.rij = this.B.filter(b => b.s !== 'hub').map(b => [r(), b]).sort((a, b) => a[0] - b[0]).map(q => q[1]); this.terug();
  }
  veld(n) { return this.V.find(v => v.n === n); }
  zoals(v) { v.f = v.hub ? 'hub' : 'wonen'; v.mix = 'mix'; v.m = MIX; v.dek = v.k === 0; for (const b of v.B) b.l = b.l0; } // S zuid heeft in het plan geen hub: daar staan de auto's onder de binnentuinen
  terug(n) { for (const v of n ? [this.veld(n)] : this.V) this.zoals(v); }
  anders(v) { return v.f !== (v.hub ? 'hub' : 'wonen') || v.mix !== 'mix' || v.m !== MIX || v.dek !== (v.k === 0) || v.B.some(b => b.l !== b.l0); }
  get gewijzigd() { return this.V.filter(v => this.anders(v)).length; }
  grens(b) { return b.s === 'accent' ? REGEL.toren : b.l0 > REGEL.hoog ? REGEL.sprong : REGEL.hoog; } // hoe hoog een blok mag zonder nieuwe hoogtesprong
  zetMix(v, id) { v.mix = id; v.m = PROGRAMMA[id]; }
  til(b, d) { b.l = Math.max(LAAGST, Math.min(HOOGST, b.l + d)); }
  // m2 woningen in een blok bij l lagen: de vloer uit het plan plus of min de lagen die jij verandert
  wonen(b, l) { return b.V.f !== 'wonen' ? 0 : b.w * M2 + (l - b.l0) * b.a; }
  // extra lagen tot het gewenste aantal woningen: eerst overal waar het mag één laag erbij, dan nog één, daarna ook daarboven. Het laatste blok krijgt een deel van een laag
  lagen(doel = 0) {
    const L = this.B.map(b => b.l), J = this.rij.filter(b => b.V.f === 'wonen').map(b => [b, b.a / weeg(b.V.m, 'bvo')]); let n = som(this.B.map(b => this.wonen(b, b.l) / weeg(b.V.m, 'bvo')));
    for (let r = 0; doel > n + .5 && J.length && r < 12; r++) for (const [b, d] of J) { if (r < 2 && L[b.i] + 1 > this.grens(b)) continue; if (n + d >= doel) { L[b.i] += (doel - n) / d; return L; } L[b.i]++; n += d; }
    return L;
  }
  bak(doel) { this.lagen(doel).forEach((l, i) => this.B[i].l = Math.round(l)); } // maakt de extra lagen van de schuif onderdeel van het ontwerp
  uit() { return this.V.filter(v => this.anders(v)).map(v => [v.n, v.f, v.mix, v.mix === 'eigen' ? v.m : 0, +v.dek, v.B.map(b => b.l)]); }
  in(L) { this.terug(); for (const [n, f, mix, m, dek, l] of L || []) { const v = this.veld(n); if (!v || v.B.length !== l.length) continue; v.f = f; v.mix = mix; v.m = mix === 'eigen' ? m : PROGRAMMA[mix] || MIX; v.dek = !!dek; v.B.forEach((b, i) => b.l = l[i]); } }
}

// ---- varianten om mee te beginnen
export const VARIANT = {
  plan: { naam: 'Het plan', uitleg: 'De proefverkaveling uit het stedenbouwkundig plan van december 2026.', maak: O => O.terug() },
  hoger: { naam: 'Eén laag hoger', uitleg: 'Een laag erbij op elk blok waar dat volgens de spelregels mag. Volgens het raadsvoorstel is er binnen de spelregels ruimte voor circa 2.000 woningen. De parkeerhubs groeien mee.', maak: O => { O.terug(); laagErbij(O); hubsMee(O); } },
  groen: { naam: 'Hoger en groener', uitleg: 'Een laag erbij waar het mag. Negen bouwvelden worden park en één krijgt voorzieningen. Zo komen er evenveel woningen en voorzieningen als in het plan.', velden: [14, 17, 19, 20, 22, 31, 36, 38, 40], maak: O => { O.terug(); laagErbij(O); for (const n of VARIANT.groen.velden) O.veld(n).f = 'park'; O.veld(8).f = 'voorziening'; hubsMee(O); } },
  sociaal: { naam: '40% sociale huur', uitleg: 'Vier in plaats van drie op de tien woningen worden sociale huur. De vrije sector wordt kleiner.', maak: O => { O.terug(); for (const v of O.V) if (!v.hub) { v.mix = 'eigen'; v.m = [.4, .12, .28, .2]; } hubsMee(O); } },
};
function laagErbij(O) { for (const b of O.B) if (b.s !== 'hub' && b.l < O.grens(b)) b.l++; }
// zet lagen op de hubs tot iedereen een plek heeft: steeds op de hub in de kamer waar het tekort het grootst is
export function hubsMee(O) { for (let i = 0; i < 40; i++) { const u = bereken(O); if (u.plek - u.plaats < .5) return; const K = O.V.filter(v => v.hub && v.B[0].l < HOOGST).map(v => [u.kamers[v.k].plek - u.kamers[v.k].plaats, v]).sort((a, b) => b[0] - a[0]); if (!K.length) return; K[0][1].B[0].l++; } }

// De hele som. doel: aantal woningen op de schuif (meer dan het ontwerp: extra lagen). deel: per kamer welk deel er staat, 1 = af
export function bereken(O, doel = 0, g = GELD, deel) {
  const L = O.lagen(doel), bouw = KOST.bouw * (1 + KOST.bij), gb = KOST.dichtheid * KOST.index * KOST.gebied / O.velda;
  // per soort: opbrengst en bouwkosten per woning. Zonder schuiven is het verschil precies de grondwaarde uit de nota van Waddinxveen
  const S = SOORT.map((s, i) => { const b0 = s.bvo * bouw, b = b0 * g.bouw / 100, vast = i === 0; return { bouw: b, op: vast ? b + g.sociaal : (b0 + GELD.sociaal + s.extra) * (i > 1 ? g.prijs / 100 : 1) }; }); // de corporatie betaalt de bouw zelf en een vaste grondprijs; de huur van middenhuur ligt vast, dus die volgt de koopprijzen niet
  const velden = O.V.map(v => {
    const d = deel ? deel[v.k] : 1, u = { n: v.n, k: v.k, f: v.f, a: v.a, soort: [0, 0, 0, 0], won: 0, vz: 0, bvo: 0, plek: 0, plaats: 0, hubplek: 0, dekplek: 0, park: v.f === 'park' ? v.a * d : 0 };
    const m2 = som(v.B.map(b => O.wonen(b, L[b.i]))) * d, vloer = som(v.B.map(b => b.a * L[b.i])) * d; if (v.f !== 'park') u.bvo = vloer;
    if (v.f === 'wonen') { u.won = m2 / weeg(v.m, 'bvo'); u.soort = v.m.map(x => x * u.won); u.vz = som(v.B.map(b => b.vz)) * d; } else if (v.f === 'voorziening') u.vz = vloer;
    if (v.hub) u.plaats = u.hubplek = O.P.kamers[v.k].hub * L[v.B[0].i] / v.B[0].l0 * d; else u.plek = som(u.soort.map((n, i) => n * SOORT[i].norm)); if (v.dek) u.plaats = u.dekplek = u.plek; // het dek is precies groot genoeg voor het eigen bouwveld
    const n = u.soort, vast = v.hub ? 0 : v.a * d * gb; // gebiedskosten naar oppervlak, ook voor een park: de grond moet toch gekocht en schoongemaakt worden
    u.post = { op: som(n.map((x, i) => x * S[i].op)), bouw: -som(n.map((x, i) => x * S[i].bouw)), voorziening: u.vz * KOST.voorziening, kopen: -vast * KOST.kopen * g.grond / 100, aanleg: -vast * KOST.aanleg - u.park * KOST.park, maatregelen: -vast * KOST.maatregelen, plannen: -vast * KOST.plannen, parkeren: -(v.dek ? u.plek * KOST.dek : v.hub ? 0 : u.plek * KOST.hub), verhaal: -som(n.map((x, i) => x * SOORT[i].verhaal)) };
    return u; });
  const tel = (f, k) => som(velden.map(v => k === undefined || v.k === k ? f(v) : 0)), kamers = O.P.kamers.map((k, i) => ({ won: tel(v => v.won, i), auto: tel(v => v.plek, i) / NORM, vz: tel(v => v.vz, i), plek: tel(v => v.plek, i), plaats: tel(v => v.plaats, i), hub: tel(v => v.hubplek, i) }));
  const u = { L, velden, kamers, won: tel(v => v.won), vz: tel(v => v.vz), bvo: tel(v => v.bvo), plek: tel(v => v.plek), plaats: tel(v => v.plaats), hub: tel(v => v.hubplek), dek: tel(v => v.dekplek), park: tel(v => v.park), soort: SOORT.map((_, i) => tel(v => v.soort[i])) };
  u.post = {}; for (const k in velden[0].post) u.post[k] = tel(v => v.post[k]);
  u.post.parkeren = -(Math.max(u.hub, u.plek - u.dek) * KOST.hub + u.dek * KOST.dek); // voor het hele gebied telt elke plek die er komt, en plekken die nog ontbreken tellen mee voor de prijs van een hub
  u.post.bijdrage = g.bijdrage * 1e6 * Math.min(1, u.won / TOTAAL_PLAN); for (const v of [...velden, u]) { v.grond = v.post.op + v.post.bouw + v.post.voorziening; v.saldo = som(Object.values(v.post)); }
  // wat elke onzekere post kan schelen, voor de bandbreedte
  u.los = { prijs: som([2, 3].map(i => u.soort[i] * S[i].op)) * BAND.prijs, bouw: som([1, 2, 3].map(i => u.soort[i] * S[i].bouw)) * BAND.bouw, kopen: u.post.kopen * BAND.kopen, gebied: (u.post.aanleg + u.post.maatregelen + u.post.plannen) * BAND.gebied, plek: (u.hub + u.dek) * BAND.plek };
  return u;
}
export const band = (u, v) => Math.hypot(...Object.keys(u.los).map(k => u.los[k] - (v ? v.los[k] : 0))); // de helft van de bandbreedte, van het saldo of van het verschil tussen twee ontwerpen

// ---- toets aan de spelregels. ok: true, false of null (let op). streven: geen harde regel, telt niet mee
export function regels(O, u) {
  const p = u.soort.map(n => u.won ? n / u.won : 0), pc = x => `${(Math.round(x * 1000) / 10).toLocaleString('nl-NL')}%`, B = O.B.filter(b => !b.V.hub && b.V.f !== 'park'), hoog = b => Math.ceil(u.L[b.i] - 1e-6), mis = new Set(), laag = [], sprong = [];
  for (const v of O.V) { if (v.hub || v.f === 'park') continue; const S = v.B.filter(b => b.s !== 'accent' && hoog(b) > REGEL.hoog), oud = S.filter(b => b.l0 > REGEL.hoog), aantal = S.length - oud.length + (oud.length ? 1 : 0); // een sprong uit het plan die in twee delen getekend is, telt als één
    const teLaag = v.B.filter(b => hoog(b) < REGEL.laag); if (teLaag.length) { laag.push(v.n); mis.add(v.n); } if (aantal > 1 || S.some(b => hoog(b) > REGEL.sprong)) { sprong.push(v.n); mis.add(v.n); } }
  const toren = B.find(b => b.s === 'accent'), th = toren ? hoog(toren) : 0, kort = u.plek - u.plaats, vz = u.bvo ? u.vz / u.bvo : 0, velden = n => `${n} bouwveld${n === 1 ? '' : 'en'}`; if (th > REGEL.toren) mis.add(toren.v);
  return { mis, L: [
    ...[0, 1, 2].map(i => ({ id: SOORT[i].id, naam: `Minstens ${SOORT[i].min * 100}% ${SOORT[i].naam.toLowerCase()}`, nu: pc(p[i]), ok: !u.won || p[i] >= SOORT[i].min - .0005, bron: 'woonbeleid, plan pagina 10' })),
    { id: 'betaalbaar', naam: 'Minstens twee derde betaalbaar', nu: pc(p[0] + p[1] + p[2]), ok: !u.won || p[0] + p[1] + p[2] >= 2 / 3 - .0005, bron: 'voorwaarde bij de bijdrage van het Rijk voor de eerste fase' },
    { id: 'laag', naam: 'Blokken minstens 3 lagen hoog', nu: laag.length ? `${velden(laag.length)} lager` : 'klopt', ok: !laag.length, V: laag, bron: 'spelregel 7a: basishoogte 4 lagen, één meer of minder' },
    { id: 'sprong', naam: 'Eén blok per bouwveld hoger dan 5 lagen, tot 8', nu: sprong.length ? `${velden(sprong.length)} te hoog` : 'klopt', ok: !sprong.length, V: sprong, bron: 'spelregel 7a: hoogstens één hoogtesprong van 4 lagen' },
    { id: 'toren', naam: 'Parktoren hoogstens 10 lagen', nu: toren ? `${th} lagen` : 'geen toren', ok: th <= REGEL.toren, V: toren ? [toren.v] : [], bron: 'spelregel 8' },
    { id: 'plek', naam: 'Genoeg parkeerplekken', nu: kort > 1 ? `${Math.round(kort).toLocaleString('nl-NL')} te weinig` : 'klopt', ok: kort <= 1, tekort: Math.max(0, kort), bron: 'parkeernormen, plan pagina 119' },
    { id: 'vz', naam: 'Ruimte voor voorzieningen en werk', streven: true, nu: pc(vz), ok: vz >= .0475 ? true : null, bron: 'streven 10%, in de proefverkaveling 5%' },
  ] };
}
