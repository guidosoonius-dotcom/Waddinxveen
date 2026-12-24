// Bediening: slider, tijdlijn, tabs, eigen stukken en de effecten. De scène zit in wereld.js, het rekenwerk in verkeer.js.
import { laad, maakWereld } from './wereld.js';
import { maakBouwen } from './bouwen.js';
import { maakVoorzieningen, VZ } from './voorzieningen.js';
import { maakGeluid, GL } from './geluid.js';
import { maakPresentatie } from './presentatie.js';
import { GELD } from './budget.js';
import { START, EIND, planning } from './planning.js';
import { NORM, KIND_START } from './behoefte.js';
import { Net, wachtrij, vraag, weerstand, AANNAMES, BRUG_NU, GROEI, GETELD, GOUDAPPEL_BRUG, OEVERS, GEEN_RIJ, TOTAAL_PLAN } from './verkeer.js';
import { Simulatie } from './simulatie.js';

const $ = id => document.getElementById(id), nl = (n, d = 0) => Number(n).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }), rond = (n, s) => Math.round(n / s) * s;
const rust = matchMedia('(prefers-reduced-motion: reduce)').matches;
const maak = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) n === 'class' ? e.className = v : n.startsWith('on') ? e.addEventListener(n.slice(2), v) : e.setAttribute(n, v); e.append(...k); return e; };

// ---- per woning. Parkeren: 1.661 plekken bij 1.544 woningen in het stedenbouwkundig plan. Winkelvloer per inwoner is een aanname. De rest staat in behoefte.js. lln verandert mee met het tabblad Voorzieningen
const KEN = { inw: NORM.inwoners, lln: KIND_START / 100 * NORM.belangstelling, super: .25, park: 1661 / TOTAAL_PLAN };
const R = (x, y, b, d, l, s = 0) => ({ p: [[x - b / 2, y - d / 2], [x + b / 2, y - d / 2], [x + b / 2, y + d / 2], [x - b / 2, y + d / 2]], l, s });
const STUK = {
  rij: { naam: 'Rijwoningen', sub: '12 woningen', won: 12, vol: [R(-21, 0, 20, 9.5, 2.7), R(0, 0, 20, 9.5, 2.9), R(21, 0, 20, 9.5, 2.7)] },
  hof: { naam: 'Woonhof', sub: '80 woningen', won: 80, vol: [R(-24, 0, 12, 60, 4), R(24, 0, 12, 60, 4), R(0, 24, 36, 12, 5), R(0, -26, 22, 8, 2)], bomen: [[-6, 4, 2.6], [7, -3, 3], [2, -12, 2.2]] },
  toren: { naam: 'Woontoren', sub: '90 woningen', won: 90, vol: [R(0, 0, 34, 34, 1.4, 1), R(0, 0, 22, 22, 14, 1)] },
  school: { naam: 'Basisschool', sub: '240 leerlingen', lln: 240, bereik: 500, vol: [R(-10, 0, 46, 14, 2, 1), R(20, 12, 14, 30, 2.6, 1)], bomen: [[-20, -16, 2.4], [-6, -18, 2.8], [4, -14, 2.2]] },
  zorg: { naam: 'Gezondheidscentrum', sub: '3 huisartsen', arts: 3, bereik: 500, vol: [R(0, 0, 32, 18, 3, 1), R(0, -14, 14, 10, 1.2, 1)] },
  super: { naam: 'Supermarkt', sub: '1.200 m²', m2: 1200, bereik: 500, vol: [R(0, 0, 46, 30, 1.7, 1)] },
  hub: { naam: 'Parkeerhub', sub: '250 plekken', plek: 250, vol: [R(0, 0, 56, 30, 4, 2)] },
  park: { naam: 'Park', sub: '80 bomen', boom: 80, bereik: 300, vlak: [[-46, -30], [40, -34], [50, 8], [34, 36], [-30, 34], [-52, 10]], bomen: Array.from({ length: 80 }, (_, i) => { const a = i * 2.39996, r = 4 + 3.1 * Math.sqrt(i); return [Math.cos(a) * r * 1.35, Math.sin(a) * r * .95, 1.7 + (i * 7 % 10) / 7]; }) },
};

// ---- toestand
const T = { won: TOTAAL_PLAN, jaar: 2045, tab: 'verkeer', stijl: matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light' || document.documentElement.dataset.theme === 'dark' ? 'avond' : 'karton', a: { ...AANNAMES }, geld: { ...GELD }, kies: null, stukken: [], over: 'geen', knip: false, groei: 'gelijk', snel: 10, jaren: null, vz: VZ(), gl: GL() }; // jaren: per deelgebied [begin bouw, klaar]
let W, D, bouw, voorz, geluid, pres = null, net, sim, hand = null, hoek = 0, live = [], begonnen = false, extraBrug = 0, basis = BRUG_NU;
const naarJaar = v => v <= 640 ? 1850 + Math.pow(v / 640, .8) * 176 : 2026 + (v - 640) / 360 * (EIND - 2026), vanJaar = j => j <= 2026 ? Math.pow((j - 1850) / 176, 1.25) * 640 : 640 + (j - 2026) / (EIND - 2026) * 360;
const deelNu = () => bouw.deel(T.jaar), opKaart = () => voorz.beeld(deelNu()), wonNu = () => bouw.woningen(T.jaar); // hoe ver elk deelgebied is, en hoeveel woningen dat zijn

// ---- rekenen
const midden = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
function bronnen(deel) { const { nieuw: L, weg, blijft } = vraag(W.P.kamers, deel, T.a); for (const s of T.stukken) if (STUK[s.t].won) L.push({ knoop: s.knoop, ritten: STUK[s.t].won * T.a.ritten }); return { L, weg, blijft }; }
let uitk = null, VAR = {}, later = 0, HEF = null, stand = null; const wegAf = new Map(); // wegAf: ritten over de hefbrug die verdwijnen als alle bedrijven weg zijn, per waarde van mijden
// huidig verkeer dat bij een knip of een nieuwe verbinding een andere weg kiest: [[vak, ritten per dag], ...] uit data/dorp.json
const verplaatst = (k, knip) => { const L = D.dorp[(k === 'bos' ? 'geen' : k) + (knip ? '+knip' : '')] || [], R = []; for (let i = 0; i < L.length; i += 2) R.push([L[i], L[i + 1]]); return R; };
// één variant. v: de ritten van bedrijven die vertrekken, v.nog: die van bedrijven die er nog zitten. Zij kiezen bij een knip of nieuwe verbinding ook een andere weg. Al het andere verkeer groeit even hard als dat op de hefbrug
function variant(k, L, v, knip = T.knip) {
  const o = OEVERS[k], g = basis / BRUG_NU, [straf, mijden] = weerstand(o, T.a.mijden); net.oever(o.plek, knip, straf);
  const n = net.verdeel(L, mijden), S = verplaatst(k, knip); if (v.nog.tot > 1 && (knip || o.plek === 'noordkade' || o.vrij)) net.verdeel(v.blijft, mijden).F.forEach((f, i) => { const d = f - v.nog.F[i]; if (Math.abs(d) > 1) S.push([i, d / g]); });
  const dorp = g * (S.reduce((s, q) => s + (q[0] === net.brug ? q[1] : 0), 0) + (o.deel || 0) * BRUG_NU), extra = n.brug - v.brug + dorp; return { o, n, S, g, mijden, dorp, extra, stand, knip, rij: o.vrij ? GEEN_RIJ : wachtrij(basis + extra, T.a) };
}
// het verkeer in een andere variant bij dezelfde wijk, voor het tabblad Geluid. Daarna staat het net weer zoals het was
function stroom(k, knip) { let q = VAR[k]; if (q?.stand !== stand || q.knip !== knip) { q = variant(k, stand.L, stand.v, knip); const o = OEVERS[T.over]; net.oever(o.plek, T.knip, weerstand(o, T.a.mijden)[0]); } return { nieuw: q.n.F, weg: stand.v.F, S: q.S, g: q.g }; }
const straal = (F, id) => net.meet[id].reduce((s, e) => s + F[e], 0);
// eerst de gekozen variant, zodat schuiven vloeiend blijft. De andere varianten volgen daarna één voor één
function reken(vlug) {
  const vroeg = T.won; bouw.som(); if (T.won !== vroeg) zetSchuif(); const { L, weg, blijft } = bronnen(deelNu()); basis = BRUG_NU + (GROEI[T.groei].brug - BRUG_NU) * Math.max(0, Math.min(1, (T.jaar - 2025) / 15)); net.oever('geen'); const v = Object.assign(net.verdeel(weg, T.a.mijden), { blijft, nog: net.verdeel(blijft, T.a.mijden) }); if (!wegAf.has(T.a.mijden)) wegAf.set(T.a.mijden, net.verdeel(vraag(W.P.kamers, TOTAAL_PLAN, T.a).weg, T.a.mijden).brug); stand = { L, v }; const per = q => { const F = q.n.F.map((f, i) => f - v.F[i]); for (const [i, d] of q.S) F[i] += d * q.g; return F; };
  if (T.knip) { const q = variant(T.over, L, v, false), F = per(q); VAR.open = { extra: q.extra, F: Object.fromEntries(Object.values(GETELD).map(g => [g.id, straal(F, g.id)])) }; }
  if (T.over === 'hefbrug') VAR.geen = variant('geen', L, v); const q = VAR[T.over] = variant(T.over, L, v), { o, n, rij } = q, F = per(q), rest = Object.keys(OEVERS).filter(k => k !== T.over); extraBrug = q.extra; HEF = { basis, extra: q.extra, dorp: q.dorp, weg: wegAf.get(T.a.mijden), delen: W.P.kamers.map(k => net.aandeel(k.knoop, q.mijden)) }; const p0 = bouw.brugPlan(); if (Math.abs(q.extra - p0) < 25) q.extra = extraBrug = HEF.extra = p0; // kleiner dan de afronding op 50 is geen verschil met het plan
  net.vrij = !!o.vrij; net.onder = T.over === 'tunnel' ? net.extra : o.vrij ? net.brug : -1; const eigen = T.stukken.reduce((s, q) => s + (STUK[q.t].won || 0), 0);
  uitk = { w: wonNu(), eigen, tot: n.tot, weg: v.tot, brug: n.brug, F, L, g: q.g, dorp: q.dorp, nu: wachtrij(basis, T.a), straks: rij, nieuw: o.trekt ? n.F[net.extra] + o.trekt : net.extra >= 0 ? F[net.extra] : 0 };
  if (sim.stand !== net.stand) { sim.stand = net.stand; sim.maakBrugroutes(); } sim.zet(basis - v.brug + q.dorp, L.filter(b => b.ritten > 1), T.a, q.mijden); W.zetLinten(F, net.v, net.brug, net.onder); toon();
  const verder = () => { const k = rest.shift(); if (!k) return; VAR[k] = variant(k, L, v); net.oever(o.plek, T.knip, weerstand(o, T.a.mijden)[0]); tabel(); later = setTimeout(verder, 20); }; clearTimeout(later); later = setTimeout(verder, vlug ? 160 : 20);
}
const tabel = () => { for (const b of $('over').children) { const q = VAR[b.dataset.k]; if (!q) continue; b.children[2].textContent = (q.o.ruw ? '± ' : '') + nl(rond(basis + q.extra, q.o.ruw ? 500 : 50)); b.children[3].textContent = nl(q.rij.n); } };
// straten en kruispunten waarvan het raadsvoorstel van december 2026 zegt dat ze nader onderzoek vragen
const STRATEN = ['Staringlaan', 'Willem de Zwijgerlaan', 'Koningin Wilhelminasingel', 'Juliana van Stolberglaan', 'Oranjelaan', 'Henegouwerweg', 'Brugweg', 'Wadde'];
const klein = v => v <= 500 ? 'minder dan 500' : nl(rond(v, 50));
const min = m => !isFinite(m) ? 'niet meer binnen de spits' : `${nl(m, m < 10 ? 1 : 0)} min`, erbij = (d, s = 50) => `${d < 0 ? '−' : '+'}${nl(rond(Math.abs(d), s))}`;
const OVERTEKST = {
  geen: () => 'Zoals nu. De provincie schrapte in 2026 de tunnel bij het Gouwebos. Kies een variant om het verschil te zien.',
  brug: q => `Prijs naar een schatting voor een nieuwe brug bij Boskoop. Zo’n ${nl(rond(-q.dorp, 500))} auto’s per dag die nu over de hefbrug rijden, stappen over. Meer worden het er niet, want ook deze brug gaat open voor schepen.`,
  tunnel: q => `Prijs naar het aquaduct dat Alphen in 2026 raamde (50 tot 85 miljoen). Zo’n ${nl(rond(-q.dorp, 500))} auto’s per dag stappen over van de hefbrug. Er komt ook verkeer bij dat nu andere wegen neemt, en dat rijdt over de Willem de Zwijgerlaan. De hellingen vragen veel ruimte.`,
  hefbrug: q => `Hiervoor bestaat geen raming. De bandbreedte loopt van een aquaduct in open polder (Gnephoek, 70 miljoen) tot een tunnel door een dorp (Broek in Waterland, 318 miljoen). De hefbrug is een rijksmonument en blijft staan. Zonder wachttijd kiezen zo’n ${nl(rond(q.dorp, 500))} auto’s per dag extra deze route. De hellingen moeten passen in de Kerkweg-Oost en onder de N207 door.`,
  bos: () => 'Raming van de provincie: 580 tot 1.083 miljoen. Samen met een vrachtverbod gaat er 5% van deze hefbrug af (in 2040 van 15.900 naar 15.100 per dag) en ruim een kwart van die in Boskoop.',
};
const zetOverKnop = k => { for (const b of $('over').children) b.setAttribute('aria-pressed', b.dataset.k === k); };
const toonOver = () => { W.brug2.visible = T.over === 'brug'; W.tunnel.visible = T.over === 'tunnel'; W.tunnelHef.visible = T.over === 'hefbrug'; W.paaltjes.visible = T.knip; };
function zetOver(k, vlieg) { T.over = k; toonOver(); reken(); W.schaduw(3); if (vlieg && k !== 'geen') W.vlieg(k === 'bos' ? 'overzicht' : k === 'hefbrug' ? 'hefbrug' : 'noordkade', rust ? 0 : 1.6); bewaar(); }
function zetVariant(k, knip) { T.knip = knip; zetOver(k); }
// een paar keuzes tegelijk, en dan één keer rekenen. De wijk groeit of krimpt vloeiend mee
function zetAlles(q) { stopFilm(); Object.assign(T, q); toonOver(); toonTab(T.tab); zetJaar(T.jaar, 'glijd'); reken(); W.schaduw(3); }
function zetKnip(aan, vlieg) { T.knip = aan; toonOver(); reken(); W.schaduw(3); if (vlieg && aan) W.vlieg('knip', rust ? 0 : 1.6); bewaar(); }
// alleen in de situatie die Goudappel doorrekende: 2040, rond 1.500 woningen, geen extra verbinding en geen eigen stukken
const alsGoudappel = () => T.over === 'geen' && T.groei === 'gelijk' && T.jaar >= 2040 && Math.abs(uitk.w - 1500) < 60 && !T.stukken.length && !bouw.O.gewijzigd;
const straat = n => { const g = GETELD[n]; return (g.nu + (T.jaar >= 2030 ? g.randweg || 0 : 0)) * uitk.g + straal(uitk.F, g.id); }; // auto's per dag in deze straat, met jouw keuzes
function straten() {
  const u = uitk, naast = alsGoudappel(), L = STRATEN.map(n => { const g = GETELD[n]; let d = 0; if (g) d = straal(u.F, g.id); else u.F.forEach((f, i) => { if (net.v[i].n === n && Math.abs(f) > Math.abs(d)) d = f; }); return { n, g, d }; }).sort((a, b) => !!b.g - !!a.g || Math.abs(b.d) - Math.abs(a.d));
  $('straten').replaceChildren(...L.map(({ n, g, d }) => maak('div', {}, maak('dt', {}, n === 'Wadde' ? 'De Wadde' : n), maak('dd', {}, g ? `${nl(g.nu)} → ${klein(straat(n))}` : Math.abs(d) < 25 ? 'vrijwel gelijk' : erbij(d), ...(g && naast ? [maak('small', {}, `Goudappel: ${klein(g.goudappel[+T.knip])}`)] : [])))));
}
function toon() {
  const u = uitk, B = u.straks, N = u.nu, tot = basis + extraBrug, ov = OEVERS[T.over], S = ov.ruw ? 500 : 50, om = ov.ruw ? 'zo’n ' : '', stil = Math.abs(extraBrug) < Math.max(60, S / 2); $('wonuit').textContent = nl(T.won); if (T.jaar >= EIND) $('jaaruitleg').textContent = nl(T.won) + ' woningen';
  $('wonnu').textContent = T.jaar >= EIND ? `Goed voor ongeveer ${nl(rond(u.w * KEN.inw, 50))} inwoners.` : u.w < 1 ? film ? `De bouw begint in ${START}.` : `In ${Math.round(T.jaar)} staat er nog niets. Schuif de tijdlijn naar 2045.` : `In ${Math.round(T.jaar)} staan er ${nl(rond(u.w, 10))}. Het bouwtempo is een aanname, je past het aan bij Voorzieningen.`;
  const vrij = ov.vrij, kop = vrij ? `Door de tunnel rijden zo’n ${nl(rond(tot, 500))} auto’s per dag, zonder wachtrij` : stil ? u.w < 1 && T.over === 'geen' ? 'Zo druk is de hefbrug zonder de wijk' : 'De hefbrug blijft ongeveer even druk' : extraBrug < 0 ? `De hefbrug raakt ${om}${nl(rond(-extraBrug, S))} auto’s per dag kwijt` : `De hefbrug krijgt er ${om}${nl(rond(extraBrug, S))} auto’s per dag bij`; $('v-kop').textContent = kop;
  const sch = Math.max(20000, tot * 1.3), bb = $('brugbalk'), min60 = extraBrug < 0 && !stil; if (!bb.firstChild) bb.append(maak('div'), maak('div'), maak('div')); bb.firstChild.style.width = Math.min(basis, tot) / sch * 100 + '%'; bb.children[1].style.width = Math.max(0, extraBrug) / sch * 100 + '%'; bb.firstChild.textContent = min60 ? `Straks ${nl(rond(tot, S))}` : 'Zonder de wijk ' + nl(rond(basis, 50)); bb.lastChild.textContent = min60 ? `eerst ${nl(rond(basis, 50))}` : erbij(extraBrug, S); bb.lastChild.className = min60 ? 'min' : ''; bb.lastChild.hidden = stil;
  $('bruguit').textContent = ov.band ? `Een grove schatting: tussen ${nl(rond(tot * ov.band[0], 500))} en ${nl(rond(tot * ov.band[1], 500))} per dag.` : min60 ? '' : `Samen ${nl(rond(tot, S))} per dag.` + (alsGoudappel() ? ` Goudappel verwacht er in 2040 ${nl(GOUDAPPEL_BRUG[+T.knip])}.` : T.groei !== 'hoog' || T.knip ? '' : T.over === 'geen' ? ' De provincie rekent voor 2040 met 15.900, bij hoge groei en met alle nieuwbouw in Waddinxveen.' : T.over === 'bos' ? ' De provincie komt met deze tunnel op 15.100.' : ''); pGroei(T.groei); pKnip(T.knip ? 'knip' : 'open');
  $('knip-uit').textContent = T.knip ? (() => { const f = Object.fromEntries(Object.values(GETELD).map(g => [g.id, straal(u.F, g.id) - VAR.open.F[g.id]])), b = extraBrug - VAR.open.extra, ok = GETELD.Oranjelaan.nu + VAR.open.F.oranjelaan, meer = [['de Juliana van Stolberglaan', f.stolberglaan], ['de Willem de Zwijgerlaan', f.zwijgerlaan]].filter(q => q[1] > 50).map(([n, v]) => `${n} (${erbij(v, 100)})`).join(' en '); return `Op de Oranjelaan rijden dan ${klein(ok + f.oranjelaan)} auto’s per dag, in plaats van ${klein(ok)}.${meer ? ` De rest kiest vooral ${meer}.` : ''} ${b < -50 ? `Op de hefbrug scheelt het ${nl(rond(-b, 100))}.` : b > 50 ? `Op de hefbrug komen er ${nl(rond(b, 100))} bij.` : 'Op de hefbrug merk je er weinig van.'}`; })() : 'Met een knip kunnen auto’s niet meer van de Noordkade naar de Oranjelaan. Fietsers en hulpdiensten wel. De knip staat in het ontwerp voor Sleutelkwartier Noord. Goudappel noemt het de meest effectieve maatregel voor de Oranjelaan.';
  const pct = extraBrug / basis * 100, rijen = [['Autoritten van en naar de wijk', nl(rond(u.tot, 50)) + ' per dag'], [vrij ? 'Daarvan door de tunnel' : 'Daarvan over de hefbrug', u.tot ? Math.round(u.brug / u.tot * 100) + '%' : '–'], ['Bedrijfsverkeer dat verdwijnt', (u.weg > 25 ? '−' : '') + nl(rond(u.weg, 50)) + ' per dag'], ...(Math.abs(u.dorp) > 60 ? [['Huidig verkeer dat anders gaat rijden', erbij(u.dorp, S) + ' per dag']] : []), [vrij ? 'Drukte in de tunnel' : 'Drukte op de hefbrug', nl(rond(tot, S)) + (Math.abs(pct) > .5 ? ` (${pct > 0 ? '+' : '−'}${nl(Math.abs(pct))}%)` : '') + ' per dag']]; if (net.extra >= 0) rijen.push([T.over === 'brug' ? 'Over de nieuwe brug' : 'Door de tunnel', nl(rond(u.nieuw, S)) + ' per dag']);
  $('v-cijfers').replaceChildren(...rijen.map(([a, b]) => maak('div', {}, maak('dt', {}, a), maak('dd', {}, b))));
  $('v-rij').textContent = vrij ? `Bij een brugopening wacht er niemand: de auto’s rijden onder het schip door. Zonder tunnel stonden er met de wijk ${nl(VAR.geen.rij.n)} auto’s te wachten.` : stil || min60 ? `Bij een opening van ${nl(T.a.dicht)} minuten in de spits staan er zo’n ${nl(B.n)} auto’s te wachten${min60 ? `, eerst ${nl(N.n)}` : ''}. Daarna duurt het ${min(B.herstel)} voor de rij weg is.` : `Er staan ${nl(B.n)} auto’s te wachten in plaats van ${nl(N.n)}. Na het zakken duurt het ${min(B.herstel)} voor de rij weg is, zonder de wijk ${min(N.herstel)}. ${isFinite(B.verlies) ? `Alle wachttijd samen groeit met ${nl((B.verlies / N.verlies - 1) * 100)}%, terwijl het verkeer ${nl(pct)}% toeneemt.` : 'De brug kan het verkeer in de drukste richting niet meer verwerken.'}`;
  zetOverKnop(T.over); $('over-uit').textContent = OVERTEKST[T.over](VAR[T.over]); tabel();
  straten(); grafiek(); voorz.toon(); geluid.toon(); lijst(); labels(); bouw.toon();
}
function grafiek() {
  const s = $('rijgrafiek'), w = s.clientWidth || 340, h = 172, l = 4, r = 8, o = 24, b = 22, u = uitk; if (!u) return; const nu = extraBrug < -60 ? u.straks : u.nu; const tm = Math.min(30, Math.max(14, T.a.dicht + Math.min(24, isFinite(u.straks.herstel) ? u.straks.herstel : 24) + 1.5)), nm = Math.max(u.straks.n, u.nu.n) * 1.12, X = t => l + t / tm * (w - l - r), Y = n => h - b - n / nm * (h - b - o);
  const pad = q => Array.from({ length: 91 }, (_, i) => { const t = i / 90 * tm; return `${X(t).toFixed(1)},${Y(q.over(t)).toFixed(1)}`; }), a = pad(nu), c = pad(u.straks), extra = extraBrug > 60, lv = live.filter(([t]) => t <= tm);
  s.setAttribute('viewBox', `0 0 ${w} ${h}`); const stap = tm > 20 ? 10 : 5, tk = []; for (let t = stap; t <= tm - 1; t += stap) tk.push(`<text x="${X(t)}" y="${h - 4}" text-anchor="middle">${t} min</text>`);
  s.innerHTML = `<rect x="${X(0)}" y="${o - 6}" width="${X(T.a.dicht) - X(0)}" height="${h - b - o + 6}" fill="var(--vlak)"/><text x="${X(0) + 6}" y="${o - 11}">brug open: ${nl(T.a.dicht)} min</text>${extra ? `<polygon points="${X(0)},${Y(0)} ${c.join(' ')} ${X(tm)},${Y(0)}" fill="var(--rood)" opacity=".22"/><polyline points="${c.join(' ')}" fill="none" stroke="var(--rood)" stroke-width="3"/>` : ''}<polyline points="${a.join(' ')}" fill="none" stroke="var(--ink)" stroke-width="3"/><line x1="${l}" x2="${w - r}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--zacht)"/>${tk.join('')}
    <text x="${X(T.a.dicht) + 8}" y="${Y(Math.max(u.straks.n, u.nu.n)) + 1}" style="fill:var(${extra ? '--roodt' : '--ink'})">${nl(extra ? u.straks.n : nu.n)} wachtend${extra ? ' met nieuwbouw' : ''}</text>${extra ? `<text x="${X(T.a.dicht * .5)}" y="${Y(u.nu.over(T.a.dicht * .5)) + 32}" style="fill:var(--ink)">zonder</text>` : ''}
    ${lv.length > 1 ? `<polyline points="${lv.map(([t, n]) => X(t).toFixed(1) + ',' + Y(Math.min(n, nm)).toFixed(1)).join(' ')}" fill="none" stroke="var(--hout)" stroke-width="3" stroke-dasharray="2 4" stroke-linecap="round"/><circle cx="${X(lv.at(-1)[0])}" cy="${Y(Math.min(lv.at(-1)[1], nm))}" r="6" fill="var(--hout)" stroke="var(--vel)" stroke-width="2"/>` : ''}`;
}

// ---- eigen stukken
const iso = def => { const c = .5, P = (x, y, z) => [(x - y) * .866, (x + y) * c - z * 3.1], F = []; const v = [...(def.vlak ? [{ p: def.vlak, l: 0, s: 9 }] : []), ...(def.vol || [])].sort((a, b) => midden(b.p)[1] - midden(b.p)[0] - midden(a.p)[1] + midden(a.p)[0]);
  const kl = { 0: ['#d9a866', '#b98548', '#c99656'], 1: ['#c0803e', '#94602b', '#a86e34'], 2: ['#8b9a98', '#66726f', '#788683'], 9: ['#9db67d'] }, pts = q => q.map(a => a.map(n => n.toFixed(1)).join()).join(' ');
  for (const { p, l, s } of v) { const q = p.map(([x, y]) => [x, -y]); if (l) for (const [i, j, k] of [[0, 1, 1], [1, 2, 2]]) F.push([[P(...q[i], 0), P(...q[j], 0), P(...q[j], l), P(...q[i], l)], kl[s][k]]); F.push([q.map(a => P(...a, l)), kl[s][0]]); }
  const bm = (def.bomen || []).filter((_, i) => def.bomen.length < 9 || i % 5 === 0).map(([x, y, r]) => { const [a, b] = P(x, -y, .9); return `<circle cx="${a}" cy="${b}" r="${r * 1.2}" fill="#6f8f58"/>`; }).join(''), A = F.flatMap(f => f[0]), x0 = Math.min(...A.map(a => a[0])), x1 = Math.max(...A.map(a => a[0])), y0 = Math.min(...A.map(a => a[1])), y1 = Math.max(...A.map(a => a[1]));
  return `<svg viewBox="${x0 - 3} ${y0 - 4} ${x1 - x0 + 6} ${y1 - y0 + 7}" aria-hidden="true">${F.map(([q, k]) => `<polygon points="${pts(q)}" fill="${k}"/>`).join('')}${bm}</svg>`; };
function neem(t) { hand = hand === t ? null : t; W.geest.clear(); W.geest.visible = false; if (hand) { W.geest.add(W.stukMesh(STUK[hand], 0, 0, hoek, true)); meld(`${STUK[hand].naam}: klik op de maquette om neer te zetten.`, 4000); } else if (hand === null) W.bereik.visible = false; for (const b of $('doos').children) b.setAttribute('aria-pressed', b.dataset.t === hand); $('doek').style.cursor = hand ? 'crosshair' : ''; }
let teller = 0;
function plaats(t, x, y, h, stil) { const s = { id: ++teller, t, x: Math.round(x), y: Math.round(y), h, knoop: net.knoopBij(x, y) }; s.o = W.stukMesh(STUK[t], x, y, h, false); W.stukken.add(s.o); T.stukken.push(s); W.schaduw(4); if (stil) return s; reken(); const d = STUK[t];
  if (d.won) { const r = net.verdeel([{ knoop: s.knoop, ritten: d.won * T.a.ritten }], VAR[T.over].mijden); meld(`${d.naam} op deze plek: ${nl(rond(r.tot, 5))} autoritten per dag, waarvan ${nl(r.brug / r.tot * 100)}% over de hefbrug.`); } else if (d.bereik) meld(`${d.naam}: ${nl(inBereik(x, y, d.bereik))} bestaande woningen liggen binnen ${d.bereik} meter.`); else meld(`${d.naam} staat er.`); bewaar(); return s; }
const inBereik = (x, y, r) => { let n = 0; for (let i = 0; i < D.wx.length; i++) if ((D.wx[i] - x) ** 2 + (D.wy[i] - y) ** 2 < r * r) n++; return n; };
function haalWeg(id) { const i = T.stukken.findIndex(s => s.id === id); if (i < 0) return; const [s] = T.stukken.splice(i, 1); W.stukken.remove(s.o); W.schaduw(4); W.bereik.visible = false; reken(); bewaar(); }
function lijst() { $('lijst').replaceChildren(...T.stukken.slice().reverse().map(s => { const d = STUK[s.t]; return maak('li', {}, maak('b', {}, d.naam), maak('span', {}, d.won ? `${d.sub}, ${nl(rond(d.won * T.a.ritten, 5))} ritten per dag` : `${d.sub}${d.bereik ? `, ${nl(s.n ??= inBereik(s.x, s.y, d.bereik))} bestaande woningen binnen ${d.bereik} m` : ''}`), maak('button', { type: 'button', 'aria-label': `${d.naam} weghalen`, onclick: () => haalWeg(s.id) }, 'Weg')); })); $('terug').disabled = $('leeg').disabled = !T.stukken.length; }

// ---- meldingen, labels, tabs
let mt; const meld = (t, ms = 6500) => { $('melding').textContent = t; $('melding').hidden = false; clearTimeout(mt); mt = setTimeout(() => $('melding').hidden = true, ms); };
const LAB = []; const label = (t, x, y, z, k = '', van = 0) => { const e = maak('span', k ? { class: k } : {}, t); $('labels').append(e); const L = { e, x, y, z, van, rang: k === 'route' ? -1 : k ? 1 : van ? 0 : 2 }; LAB.push(L); LAB.sort((a, b) => a.rang - b.rang); return L; };
const lb = {}; function labels() { // het grootste getal per straat, op de plek waar het rijdt
  const zet = (k, kort, naam, tekst) => { let m = 0, p = null; uitk.F.forEach((f, i) => { const e = net.v[i]; if (e.n === naam && e.p && Math.abs(f) > Math.abs(m)) { const h = (e.p.length >> 2) * 2, x = e.p[h], y = e.p[h + 1]; if (x > 60 && y > 60 && x < 2440 && y < 2540) { m = f; p = [x, y]; } } }); const L = lb[k] ??= label('', 0, 0, 6, 'extra'); L.aan = Math.abs(m) > 90; if (p) { [L.x, L.y] = p; L.e.textContent = tekst ? tekst() : pres?.kaal ? kort : `${kort} ${erbij(m)}`; L.e.className = m < 0 ? 'extra min' : 'extra'; } L.b = 0; };
  zet('ok', 'Oranjelaan', 'Oranjelaan'); zet('wz', 'W. de Zwijgerlaan', 'Willem de Zwijgerlaan'); zet('js', 'J. van Stolberglaan', 'Juliana van Stolberglaan'); zet('kw', 'Kanaalstraat', 'Kanaalstraat'); zet('n2', 'N207', 'Henegouwerweg'); zet('b2', '', 'Nieuwe verbinding', () => `${T.over === 'tunnel' ? 'Tunnel' : 'Nieuwe brug'}: ± ${nl(rond(uitk.nieuw, 500))} per dag`); (lb.bos ??= label('Tunnel Gouwebos: 300 m verderop', 1400, 2570, 10, 'extra')).aan = T.over === 'bos'; (lb.knip ??= label('Knip', 1528, 1190, 18, 'zwart')).aan = T.knip; hefLabel.e.textContent = T.jaar < 2026 || T.tab === 'voorzieningen' || T.tab === 'geluid' ? 'Hefbrug' : `${T.over === 'hefbrug' ? 'Tunnel' : 'Hefbrug'}: ${OEVERS[T.over].ruw ? '± ' : ''}${nl(rond(basis + extraBrug, OEVERS[T.over].ruw ? 500 : 50))} per dag`; hefLabel.b = 0; }
let hefLabel, vrijOnder = 90;
// in de presentatie zijn de bordjes groter en kiest elke halte welke er staan. De maten horen bij die in stijl.css
const maatVan = e => e.getBoundingClientRect(); // de echte maat op het scherm, ook als het paneel vergroot is (presentatie, zelf kijken)
function plaatsLabels() { const w = $('toneel').clientWidth, h = $('toneel').clientHeight, pr = pres?.toont ? pres.maat : null, op = pr ? pr.u * 4.3 : 48, ruim = pr ? pr.u * 3.1 : 30, rand = pr ? pr.links : 0, bodem = pr ? pr.onder + pr.u * 3.4 : vrijOnder, stil = !LINT.includes(T.tab), lg = $(pr ? 'pr-sleutel' : { geld: 'legenda-geld', voorzieningen: 'legenda-loop', geluid: 'legenda-geluid' }[T.tab] || 'legenda'), lr = maatVan(lg), tr = maatVan($('toneel')), vol = lr.width ? [0, lr.height - 28].map(d => [lr.left - tr.left + lr.width / 2, lr.top - tr.top + d, lr.width]) : [], pan = !pr && innerWidth > 860 ? maatVan($('paneel')).width + 14 : 0; for (const L of LAB) {
    const p = W.scherm(L.x, L.y, L.z), b = L.b ||= (L.e.style.display = '', L.e.offsetWidth), y = p.y - op, mag = L.aan !== false && (!pr || pres.bord(L)) && !(stil && L.e.className.startsWith('extra')) && !L.of?.ok && T.jaar >= L.van && !$('jaargroot').offsetParent && p.voor && y > 4 && y < h - bodem;
    // een bordje staat midden op zijn paaltje. In de presentatie mag het ook naar rechts of links, zodat het geen ander bordje of paaltje afdekt
    const midden = s => p.x + s * Math.max(0, b / 2 - op * .32), past = s => { const m = midden(s), x = m - b / 2; return x > rand + 4 && x + b < w - pan - 4 && !vol.some(q => Math.abs(q[0] - m) < (q[2] + b) / 2 + 4 && Math.abs(q[1] - y) < ruim || pr && (Math.abs(q[3] - m) < b / 2 + 5 && y > q[1] - 2 && y < q[1] + op - 2 || Math.abs(q[0] - p.x) < q[2] / 2 + 5 && q[1] > y - 2 && q[1] < y + op - 2)); };
    const s = mag ? (pr ? [L.s ?? L.kant ?? 0, L.kant ?? 0, 0, 1, -1] : [0]).find(past) : undefined; L.ok = s !== undefined; L.e.style.display = L.ok ? '' : 'none';
    L.s = s; if (L.ok) { const m = midden(s), paal = `${(50 - 100 * (m - p.x) / b).toFixed(1)}%`; vol.push([m, y, b, p.x]); if (L.paal !== paal) L.e.style.setProperty('--paal', L.paal = paal); L.e.style.transform = `translate(${(m - b / 2).toFixed(1)}px,${y.toFixed(1)}px)`; }
  } }
const TABS = ['verkeer', 'voorzieningen', 'geluid', 'geld', 'bouwen'], LINT = ['verkeer', 'bouwen'], /* tabs waar de linten met extra verkeer te zien zijn */ kiesTab = t => { zetTab(t); if (t === 'geld' || t === 'bouwen') { stopFilm(); bouw.dichtbij(); } if (t === 'geluid') { stopFilm(); if (T.jaar < 2026) { zetJaar(EIND); reken(); } geluid.dichtbij(); } };
function toonTab(t) { T.tab = t; for (const k of TABS) { $('p-' + k).hidden = k !== t; $('tab-' + k).setAttribute('aria-selected', k === t); } if (W) { doelF = t === 'voorzieningen' ? 1 : 0; W.toonLinten(LINT.includes(t)); $('legenda').hidden = !LINT.includes(t); $('legenda-geld').hidden = t !== 'geld'; $('legenda-loop').hidden = true; if (t !== 'bouwen' && hand) neem(hand); } }
function zetTab(t) { toonTab(t); if (W && t === 'verkeer') grafiek(); if (W && uitk) { labels(); voorz.toon(); geluid.toon(); bouw.toon(); } bewaar(); }
let doelF = 0, pGroei = () => {}, pKnip = () => {};
const knoppen = (id, L, zet) => { const e = $(id); e.replaceChildren(...L.map(([k, n]) => maak('button', { type: 'button', 'data-k': k, onclick: () => zet(k) }, n))); return k => { for (const b of e.children) b.setAttribute('aria-pressed', b.dataset.k === String(k)); }; };
const vulspoor = e => e.style.setProperty('--p', (e.value - e.min) / (e.max - e.min) * 100 + '%');

// ---- tijd
const ICO = { speel: '<svg width="18" height="18" viewBox="0 0 18 18"><path d="M4 2l12 7-12 7z" fill="currentColor"/></svg>', stop: '<svg width="18" height="18" viewBox="0 0 18 18"><path d="M3 2h4v14H3zM11 2h4v14h-4z" fill="currentColor"/></svg>' };
let film = null; function zetJaar(j, van) { T.jaar = j; const w = wonNu(); W.zetJaar(Math.min(j, 2028)); if (van !== 'glijd') W.zetDeel(opKaart()); $('jaarnu').textContent = Math.round(j); $('jaaruitleg').textContent = j < 2026.5 ? 'echte bouwjaren' : w < 1 ? 'vooruitblik' : `${nl(j >= EIND ? w : rond(w, 10))} woningen`; if (van !== 'balk') $('jaar').value = vanJaar(j); vulspoor($('jaar')); }
// de schuif past zich aan je ontwerp aan. Na elke ingreep staat hij op het nieuwe aantal, met de tijdlijn op het eind
const zetSchuif = () => { const e = $('won'), m = Math.max(2150, Math.ceil(Math.max(bouw.N, T.won) / 50) * 50); e.max = m; e.value = T.won; vulspoor(e); $('maatplan').style.left = TOTAAL_PLAN / m * 100 + '%'; $('maatmax').textContent = nl(m); }, opnieuw = won => { stopFilm(); T.won = won; zetSchuif(); if (T.jaar < EIND) zetJaar(EIND); reken(true); bewaar(); };
function speelFilm(van, tot, sec, klaar) { film = { t: 0, van: vanJaar(van), tot: vanJaar(tot), sec, klaar }; $('speel').innerHTML = ICO.stop; $('speel').setAttribute('aria-label', 'Pauzeer'); }
function stopFilm(af) { if (!film) return; const k = film.klaar; film = null; $('speel').innerHTML = ICO.speel; $('speel').setAttribute('aria-label', 'Speel de groei van Waddinxveen af'); $('jaargroot').hidden = true; W.schaduw(3); reken(); if (af || k) k?.(); }

// ---- bewaren bij verversen van de pagina
const bewaar = () => window.claude?.hot?.snapshot?.(toestand); const toestand = () => pres?.oud || ({ won: T.won, jaar: T.jaar, tab: T.tab, stijl: T.stijl, a: T.a, over: T.over, knip: T.knip, groei: T.groei, snel: T.snel, geld: T.geld, jaren: T.jaren, vz: T.vz, gl: T.gl, ontwerp: bouw?.uit(), st: T.stukken.map(({ t, x, y, h }) => [t, x, y, h]), cam: W && [W.cam.position.toArray(), W.oc.target.toArray()], gezien: begonnen });

// een hele toestand terugzetten zonder de pagina te verversen, voor en na de presentatie
let vulSch = () => {}, pSnel = () => {}, zetStijl = () => {};
function herstel(o) {
  stopFilm(); if (hand) neem(hand); while (T.stukken.length) W.stukken.remove(T.stukken.pop().o); W.bereik.visible = false;
  for (const k of ['won', 'jaar', 'stijl', 'over', 'knip', 'groei', 'snel', 'jaren']) T[k] = o[k]; Object.assign(T.vz, o.vz); Object.assign(T.gl, o.gl); Object.assign(T.a, o.a); Object.assign(T.geld, o.geld); T.kies = null; bouw.terug(o.ontwerp); for (const [t, x, y, h] of o.st) plaats(t, x, y, h, true);
  vulSch(); bouw.vulSch(); pSnel(T.snel); zetStijl(T.stijl); zetAlles({ tab: o.tab }); zetSchuif(); bewaar();
}
const lettermaat = () => { for (const L of LAB) L.b = L.hoog = 0; }, zetKader = () => { if (!W || pres?.toont) return; const breed = innerWidth > 860; W.kader.x = breed ? Math.round((maatVan($('paneel')).width + 14) / 2) : 0; W.kader.y = breed ? 34 : 20; vrijOnder = maatVan($('onder')).height + 46; if (uitk) grafiek(); };

async function begin(oud) {
  if (oud && typeof oud === 'object') { for (const k of ['won', 'jaar', 'tab', 'stijl', 'over', 'knip', 'groei', 'snel', 'jaren']) if (oud[k] != null) T[k] = oud[k]; Object.assign(T.vz, oud.vz); Object.assign(T.gl, oud.gl); Object.assign(T.a, oud.a); Object.assign(T.geld, oud.geld); }
  weergave(); D = await laad('data/', (f, b) => { $('laadbalk').style.width = f * 100 + '%'; $('laadbytes').textContent = `${nl(b / 1e6, 1)} van 4,0 MB`; });
  $('laadtekst').textContent = 'De maquette wordt opgebouwd'; await new Promise(r => setTimeout(r, 30));
  { const v = D.woningen, n = new Uint32Array(v, 0, 1)[0], x = new Uint16Array(v, 4, n), y = new Uint16Array(v, 4 + 2 * n, n), q = D.plan.q, s = D.plan.shift; D.wx = Float32Array.from(x, a => (a - s) * q); D.wy = Float32Array.from(y, a => (a - s) * q); }
  W = await maakWereld($('doek'), D); net = new Net(D.wegennet); W.P.kamers.forEach(k => { k.knoop = net.wijk[k.n]; k.knoopNu = net.knoopBij(...midden(k.p), 'Noordkade'); }); sim = new Simulatie(net, W.HB.x, W.HB.y);
  bouw = maakBouwen({ W, T, KEN, maak, nl, rond, erbij, knoppen, vulspoor, meld, opnieuw, zetTab, bewaar, hef: () => HEF, bezet: () => !!hand || pres?.toont }); T.jaren ??= planning(W.P.kamers); bouw.in(oud?.ontwerp); bouw.som();
  voorz = maakVoorzieningen({ W, T, D, KEN, STUK, bouw, maak, nl, rond, knoppen, bewaar, reken, meld, label, jaar: j => { stopFilm(); zetJaar(j); W.schaduw(2); reken(true); bewaar(); }, neem: t => { zetTab('bouwen'); $('los').open = true; neem(t); $('los').scrollIntoView({ block: 'start' }); } });
  geluid = maakGeluid({ W, T, D, net, bouw, maak, nl, rond, knoppen, bewaar, stroom, zetVariant, label, uitk: () => uitk });
  { // brug en tunnel bij de Noordkade: zelfde plek, tussen de Noordkade en de N207
    const [a, b, c, d] = net.v[net.extras.noordkade].p, L = Math.hypot(c - a, d - b), M = (k, r = .6) => new W.THREE.MeshStandardMaterial({ color: k, roughness: r }), wit = M('#f4f2ec'), rood = M('#e63a0e', .5), zwart = M('#0d1a1b', .9);
    const blok = (g, x, y, z, l, w, h, k) => { const o = new W.THREE.Mesh(new W.THREE.BoxGeometry(l, w, h), k); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const g = W.brug2; blok(g, 0, 0, -.35, L, 11, .8, wit); for (const s of [-1, 1]) { blok(g, 0, s * 5.6, .7, L, .4, 1.3, rood); for (const q of [-1, 1]) blok(g, q * L * .22, s * 6.2, 7, 1.6, 1.6, 18, rood); } for (const q of [-1, 1]) blok(g, q * L * .22, 0, 15.4, 1.4, 12.6, 1.4, rood); g.position.set((a + c) / 2, (b + d) / 2, .5); g.rotation.z = Math.atan2(d - b, c - a);
    // tunnel: aan elke kant een helling van 110 m met keerwanden en een tunnelmond; de rijbaan wordt donkerder naar beneden
    for (const [doel, x, y, u, w, H] of [[W.tunnel, a, b, 1583, 1712, 110], [W.tunnel, c, d, 1816, 1652, 110], [W.tunnelHef, 1477.6, 833.5, 1385.7, 862.2, 94], [W.tunnelHef, 1590, 813.7, 1701, 818.2, 104]]) { const t = new W.THREE.Group(), B = 11; t.position.set(x, y, 0); t.rotation.z = Math.atan2(w - y, u - x); doel.add(t);
      const p = new W.THREE.PlaneGeometry(H, B, 12, 1), k = [], v = new W.THREE.Color(); for (let i = 0; i < p.attributes.position.count; i++) { const f = p.attributes.position.getX(i) / H + .5; v.set('#0d1a1b').lerp(new W.THREE.Color('#aeb2ae'), Math.min(1, f * 1.15)); k.push(v.r, v.g, v.b); } p.setAttribute('color', new W.THREE.Float32BufferAttribute(k, 3)); const o = new W.THREE.Mesh(p, new W.THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); o.position.set(H / 2, 0, .75); o.receiveShadow = true; t.add(o);
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) blok(t, H * (i + .5) / 6, s * (B / 2 + .5), (3.4 - i * .5) / 2, H / 6, 1, 3.4 - i * .5, wit); blok(t, -3, 0, 3.4, 8, B + 3, 6.8, wit); blok(t, 1.1, 0, 2.6, .5, B - 1, 4.4, zwart); blok(t, -3, 0, 7.1, 8.6, B + 3.6, .7, rood); } }

  { // knip: rood-witte paaltjes met twee plantenbakken, dwars over de Noordkade net ten noorden van de Souburghlaan
    const [a, b, c, d] = [...net.k[net.v[net.knip].a], ...net.k[net.v[net.knip].b]], g = W.paaltjes, M = k => new W.THREE.MeshStandardMaterial({ color: k, roughness: .6 }), zet = (geo, k, x, y, z) => { const o = new W.THREE.Mesh(geo, k); o.position.set(x, y, z); o.castShadow = true; g.add(o); }, wit = M('#f4f2ec'), rood = M('#e63a0e'), hout = M('#8a6a44'), groen = M('#5d8d45');
    for (let i = -2; i <= 2; i++) for (let j = 0; j < 4; j++) zet(new W.THREE.CylinderGeometry(1.25, 1.25, 2.6, 16).rotateX(Math.PI / 2), j % 2 ? wit : rood, 0, i * 4.4, 1.5 + j * 2.6); for (const s of [-1, 1]) { zet(new W.THREE.BoxGeometry(7, 7, 3.4), hout, 0, s * 15.5, 1.9); zet(new W.THREE.SphereGeometry(4.2, 14, 10), groen, 0, s * 15.5, 6); }
    g.position.set((a + c) / 2, (b + d) / 2, .4); g.rotation.z = Math.atan2(d - b, c - a); }

  // bediening
  const pStijl = knoppen('stijlen', [['karton', 'Karton'], ['avond', 'Avond'], ['kleur', 'Kleur']], k => zetStijl(k)); zetStijl = k => { T.stijl = k; W.zetStijl(k); pStijl(k); if (uitk && T.tab === 'geluid') geluid.toon(); bewaar(); };
  knoppen('standen', [['overzicht', 'Overzicht'], ['noordkade', 'Noordkade'], ['hefbrug', 'Hefbrug'], ['centrum', 'Centrum']], k => { stopFilm(); W.vlieg(k, rust ? 0 : 1.8); });
  pSnel = knoppen('snelheid', [[1, '1×'], [10, '10×'], [30, '30×']], k => { T.snel = k; pSnel(k); bewaar(); }); pSnel(T.snel); $('snelheid').querySelectorAll('button').forEach(b => b.setAttribute('aria-label', b.textContent.replace('×', ' keer echte snelheid')));
  for (const k of TABS) $('tab-' + k).onclick = () => kiesTab(k); for (const k of ['verkeer', 'geld', 'bouwen']) $('k-' + k).parentElement.onclick = () => kiesTab(k);
  $('tabs').onkeydown = e => { const i = TABS.indexOf(T.tab), n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? TABS.length - 1 : 0; if (n) { zetTab(TABS[(i + n) % TABS.length]); $('tab-' + T.tab).focus(); } };
  zetSchuif(); $('won').oninput = e => { stopFilm(); const v = +e.target.value; T.won = [bouw.N, TOTAAL_PLAN].find(n => Math.abs(v - n) < 13) ?? rond(v, 10); vulspoor(e.target); if (T.jaar < EIND) zetJaar(EIND); reken(true); bewaar(); };
  $('jaar').oninput = e => { stopFilm(); zetJaar(naarJaar(+e.target.value), 'balk'); W.schaduw(2); reken(true); bewaar(); };
  $('speel').innerHTML = ICO.speel; $('speel').onclick = () => { if (film) return stopFilm(); T.jaar = 1850; W.vlieg('overzicht', 2); speelFilm(1850, EIND, 13); };
  $('schip').onclick = () => { stopFilm(); if (sim.fase) return; W.vlieg('hefbrug', rust ? 0 : 2.4); live = []; sim.open(); $('schip').disabled = true; if (T.snel === 1) { T.snel = 10; pSnel(10); } };
  $('over').replaceChildren(...Object.entries(OEVERS).map(([k, o]) => maak('button', { type: 'button', 'data-k': k, onclick: () => zetOver(k, true) }, maak('b', {}, o.naam), maak('i', {}, o.prijs), maak('span'), maak('span'))));
  pKnip = knoppen('knip', [['open', 'Open voor auto’s'], ['knip', 'Knip']], k => zetKnip(k === 'knip', true)); pGroei = knoppen('groei', Object.entries(GROEI).map(([k, g]) => [k, g.naam]), k => { T.groei = k; reken(); bewaar(); });
  const SCH = [['ritten', 'Autoritten per woning per dag', 2.5, 7, .1, v => nl(v, 1)], ['mijden', 'Omrijden om de brug te mijden', 0, 8, .5, v => nl(v, 1) + ' min'], ['functies', 'Ritten naar scholen, zorg en werk per dag', 0, 6000, 50, v => nl(v)], ['dicht', 'De weg is dicht per opening', 3, 12, .5, v => nl(v, 1) + ' min'], ['spits', 'Drukste uur, deel van de dag', 6, 11, .5, v => nl(v, 1) + '%'], ['afrij', 'Auto’s die per uur wegrijden na opening', 1000, 1900, 50, v => nl(v)]];
  vulSch = () => $('schuiven').replaceChildren(...SCH.map(([k, n, a, b, s, f]) => { const u = maak('b', {}, f(T.a[k])), i = maak('input', { type: 'range', id: 'a-' + k, min: a, max: b, step: s, value: T.a[k] }); i.oninput = () => { T.a[k] = +i.value; u.textContent = f(T.a[k]); vulspoor(i); reken(true); bewaar(); }; vulspoor(i); return maak('label', { for: 'a-' + k }, n, u, i); })); vulSch(); $('herstel').onclick = () => { Object.assign(T.a, AANNAMES); vulSch(); reken(); bewaar(); };
  for (const [t, d] of Object.entries(STUK)) { const b = maak('button', { type: 'button', 'data-t': t, 'aria-pressed': false, onclick: () => neem(t) }); b.innerHTML = iso(d); b.append(maak('b', {}, d.naam), maak('span', {}, d.sub)); $('doos').append(b); }
  const draai = () => { hoek += Math.PI / 12; if (hand) { W.geest.clear(); W.geest.add(W.stukMesh(STUK[hand], 0, 0, hoek, true)); } }; $('draai').onclick = draai; $('terug').onclick = () => T.stukken.length && haalWeg(T.stukken.at(-1).id); $('leeg').onclick = () => { while (T.stukken.length) W.stukken.remove(T.stukken.pop().o); W.bereik.visible = false; W.schaduw(4); reken(); bewaar(); };
  addEventListener('keydown', e => { if (e.target.matches?.('input')) return; if (e.key === 'r' || e.key === 'R') draai(); if (e.key === 'Escape' && hand) neem(hand); });
  const doek = $('doek'); let neer = null; doek.addEventListener('pointerdown', e => { neer = e.button ? null : [e.clientX, e.clientY]; if (film) stopFilm(); $('jaargroot').hidden = true; }); const wijs = e => { if (!hand) return null; const p = W.prik(e.clientX, e.clientY); W.geest.visible = !!p; if (p) { W.geest.position.set(p.x, p.y, 0); const b = STUK[hand].bereik; W.bereik.visible = !!b; if (b) { W.bereik.position.set(p.x, p.y, 2); W.bereik.scale.setScalar(b); } } return p; };
  doek.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') wijs(e); }); doek.addEventListener('pointerup', e => { if (!neer || pres?.toont || Math.hypot(e.clientX - neer[0], e.clientY - neer[1]) > 7) return; if (!hand) return T.tab === 'voorzieningen' ? voorz.klik(e) : T.tab === 'geluid' ? geluid.klik(e) : bouw.klik(e); const p = wijs(e); if (p && hand) { plaats(hand, p.x, p.y, hoek); if (e.pointerType === 'touch') neem(hand); } });
  // toetsenbord: pijlen schuiven, plus en min zoomen
  doek.addEventListener('keydown', e => { const d = W.cam.position.distanceTo(W.oc.target) * .06, k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key]; if (k) { const az = W.oc.getAzimuthalAngle(), v = new W.THREE.Vector3(k[0] * Math.cos(az) - k[1] * Math.sin(az), k[0] * Math.sin(az) + k[1] * Math.cos(az), 0); W.oc.target.add(v); W.cam.position.add(v); e.preventDefault(); } else if (e.key === '+' || e.key === '=' || e.key === '-') W.cam.position.lerp(W.oc.target, e.key === '-' ? -.12 : .12); else if (e.key === 'Enter' && hand) { plaats(hand, W.oc.target.x, W.oc.target.y, hoek); } });

  hefLabel = label('Hefbrug', W.HB.x, W.HB.y, 48, '', 1936); hefLabel.kant = 1; /* aan de polderkant, dan blijft het dorp vrij */ label('Noordkade', 1560, 1790, 34); label('Station', 880, 905, 22); label('Gouweplein', 983, 581, 26); label('Gouwe', 1465, 160, 6); { const L = label('N207', 1690, 1480, 8); setTimeout(() => L.of = lb.n2); }
  for (const [t, x, y, h] of oud?.st || []) if (STUK[t]) plaats(t, x, y, h, true);
  zetStijl(T.stijl); zetTab(T.tab); zetJaar(2045); T.groei = GROEI[T.groei] ? T.groei : 'gelijk'; T.knip = !!T.knip; W.paaltjes.visible = T.knip; zetOver(OEVERS[T.over] ? T.over : 'geen'); for (let i = 0; i < 900; i++) sim.stap(.25); // vier minuten vooraf, zodat er meteen verkeer rijdt
  new ResizeObserver(zetKader).observe($('toneel')); zetKader();
  pres = maakPresentatie({ W, T, sim, bouw, voorz, geluid, maak, nl, rond, erbij, KEN, app: { reken, zetAlles, zetJaar, zetTab, zetStijl, herstel, toestand, straat, lettermaat, kader: zetKader, weergave, VAR: () => VAR, stand: () => ({ uitk, basis, extra: extraBrug, stand }) } });

  let gf = 0, tick = 1; W.lus.push(dt => {
    if (film) { film.t += dt / film.sec; const u = Math.min(1, film.t), v = film.van + (film.tot - film.van) * u, j = naarJaar(v); zetJaar(j); W.schaduw(1); if (j < START + .5 ? !film.nul : tick - (film.r || 0) > .3) { film.nul = film.r = tick || 1; reken(true); } $('jaargroot').hidden = false; $('jaargroot').textContent = Math.round(j); if (u >= 1) stopFilm(true); }
    const f = W.U.uFunctie; f.value += (doelF - f.value) * Math.min(1, dt * 5); const doel = opKaart(), er = W.deel; if (!film && doel.some((x, i) => Math.abs(x - er[i]) > 1e-4)) { W.zetDeel(doel.map((x, i) => { const n = er[i] + (x - er[i]) * Math.min(1, dt * 7); return Math.abs(n - x) < .003 ? x : n; })); W.schaduw(2); }
    const st = dt * T.snel, n = Math.ceil(st / .25); for (let i = 0; i < n; i++) sim.stap(st / n); W.zetAutos(T.jaar > 2005 && T.tab !== 'voorzieningen' ? sim.autos : []); /* bij Voorzieningen gaat het om lopen */ const q = sim.fase; tick += dt;
    if (q) { W.zetHef(q.hef, q.boom, sim.rood); if (q.hef > .02 && q.hef < 23.98) W.schaduw(1); const s = (q.t - q.duur * .5) * 2.4, G = W.P.gouwe; const i0 = G.findIndex(p => p[1] > W.HB.y), pos = G[i0][1] + s; const j = G.findIndex(p => p[1] > pos); W.schip.visible = j > 1 && pos > 60; if (W.schip.visible) { const a = G[j - 1], b = G[j], u = (pos - a[1]) / (b[1] - a[1]), c = G[Math.min(G.length - 1, j + 2)], e = G[Math.max(0, j - 3)]; W.schip.position.set(a[0] + (b[0] - a[0]) * u, pos, -1.1); W.schip.rotation.z = Math.atan2(c[1] - e[1], c[0] - e[0]); }
      if (q.t / 60 < 31 && (!live.length || q.t / 60 - live.at(-1)[0] > .15)) { live.push([q.t / 60, sim.wacht[0] + sim.wacht[1]]); if (T.tab === 'verkeer' && tick - gf > .12) { gf = tick; grafiek(); } }
      const w = sim.wacht[0] + sim.wacht[1]; $('v-live').textContent = sim.rood ? `${nl(w)} auto’s wachten` : q.t < q.duur + 900 && w > 3 ? `Rij lost op: nog ${nl(w)}` : 'De rij is weg'; const kan = !sim.rood && w <= 3; if (kan || q.t > q.duur + 1200) { sim.fase = null; W.zetHef(0, 0, false); W.schip.visible = false; } $('schip').disabled = !!sim.fase; $('schip').textContent = sim.rood ? 'Er vaart een schip door' : sim.fase ? 'De rij lost op' : 'Laat nog een schip door'; }
    plaatsLabels(); bouw.plaats(!!film); if (tick - (W.laatst || 0) > 2) { W.laatst = tick; bewaar(); } });
  $('laden').hidden = true; W.start(); begonnen = true; try { sessionStorage.removeItem('opnieuw'); } catch { /* geen opslag */ } window.mq = { W, T, bouw, voorz, geluid, pres, sim, net, uitk: () => uitk, zetJaar, stopFilm, plaats, zetTab, zetStijl };
  const plek = /^#presentatie-?(.*)/.exec(location.hash); if (plek) { if (oud?.cam) { W.cam.position.fromArray(oud.cam[0]); W.oc.target.fromArray(oud.cam[1]); } else W.vlieg('overzicht', 0); weergave(); } else if (oud?.cam) { W.cam.position.fromArray(oud.cam[0]); W.oc.target.fromArray(oud.cam[1]); W.schaduw(3); } else if (rust) { W.vlieg('overzicht', 0); W.schaduw(3); } else { zetJaar(1850); W.vlieg('overzicht', 11); speelFilm(1850, EIND, 10.5, () => { W.zetDeel(opKaart()); W.schaduw(4); }); }
  setTimeout(() => bewaarVoorStraks().catch(() => {}), 3000);
}

// ---- ook te gebruiken als het internet wegvalt: sw.js bewaart wat je opent. De eerste keer slaan we alles op wat al geladen is. In een ingesloten venster kan dit niet
async function bewaarVoorStraks() {
  if (self !== top || !isSecureContext || !navigator.serviceWorker) return; const eerst = !navigator.serviceWorker.controller; await navigator.serviceWorker.register('sw.js'); if (!eerst) return;
  const hier = new URL('.', location.href).href, L = new Set([hier, ...['data/geluid.json'].map(f => hier + f), ...performance.getEntriesByType('resource').map(r => r.name.split(/[?#]/)[0]), ...[...document.images].map(i => i.src)].filter(u => u.startsWith(hier))), bak = await caches.open('maquette');
  for (const u of L) { const nieuw = !performance.getEntriesByName(u).length, r = await fetch(u, { cache: 'force-cache' }).catch(() => null); if (r?.ok) await bak.put(u, r).catch(() => {}); if (nieuw) await new Promise(k => setTimeout(k, 700)); } // wat de browser al heeft, halen we niet nog eens op. De rest rustig, een voor een
}

// ---- maquette of plan
function weergave() {
  const plek = /^#presentatie-?(.*)/.exec(location.hash), doel = plek ? $('maquette') : document.getElementById(location.hash.slice(1) || 'maquette'), p = !!doel?.closest('#plan'); if (!plek) pres?.stop(); if (p && $('plan').hidden) { $('plan').hidden = false; doel.scrollIntoView(); } $('plan').hidden = !p; $('maquette').style.display = p ? 'none' : '';
  $('nav-plan').toggleAttribute('aria-current', p); $('nav-maquette').toggleAttribute('aria-current', !p && !pres?.aan); $('nav-presentatie').toggleAttribute('aria-current', !!pres?.aan); W?.zetActief(!p); if (plek && begonnen) pres.open(plek[1]);
}
addEventListener('hashchange', weergave); weergave();
const fout = e => { console.error(e); if (!/WebGL|context/i.test(e.message) && window.opnieuw?.()) return; $('laadtekst').textContent = 'De maquette kon niet laden'; $('laadbytes').textContent = /WebGL|context/i.test(e.message) ? 'Deze browser geeft geen 3D-beeld (WebGL). Het plan is wel te lezen via de knop rechtsboven.' : 'Ververs de pagina om het opnieuw te proberen. (' + e.message + ')'; };
const h = window.claude?.hot; h?.ready ? h.ready(d => begin(d).catch(fout)) : begin(h?.data).catch(fout);
