// Tabbladen Bouwen en Geld: een bouwveld kiezen, blokken optillen, varianten vergelijken, de spelregels en de som.
// Het rekenwerk zit in budget.js, de scène in wereld.js. app.js geeft de toestand T en wat hulpjes mee.
import { Ontwerp, bereken, regels, band, hubsMee, SOORT, KOST, GELD, GROEN, NORM, VARIANT, LAAGST, HOOGST } from './budget.js';
import { TOTAAL_PLAN, OEVERS, wachtrij } from './verkeer.js';
import { EIND, VOLGORDE, deelOp, stopjaar } from './planning.js';

const $ = id => document.getElementById(id), tel = (L, f = x => x) => L.reduce((s, x) => s + f(x), 0), tussen = (a, x, b) => Math.max(a, Math.min(b, x));
// kleuren op de maquette. Voor wie: vast per soort, zoals in het paneel. Geld: van tekort via neutraal naar overschot
const SOORTKLEUR = { sociaal: '#2a6fc4', midden: '#b85a94', koop: '#2f8f5b', vrij: '#5c3a20' }, KLEUR = { ...SOORTKLEUR, voorziening: '#fff1d2', min: '#c65f3c', nul: '#ece4d4', plus: '#2f7fa8', hub: '#8b9a98' };

export function maakBouwen({ W, T, KEN, maak, nl, rond, erbij, knoppen, vulspoor, meld, opnieuw, zetTab, bewaar, hef, bezet }) {
  const P = W.P, O = new Ontwerp(P), O0 = new Ontwerp(P), rust = matchMedia('(prefers-reduced-motion: reduce)').matches, C = Object.fromEntries(Object.entries(KLEUR).map(([k, h]) => [k, new W.THREE.Color(h).toArray()]));
  const lijst = Object.entries(VARIANT).map(([id, v]) => { const o = new Ontwerp(P); v.maak(o); return { id, naam: v.naam, uitleg: v.uitleg, o }; }); // de vaste varianten, daarna wat je zelf bewaart
  const volg = VOLGORDE.map(n => P.kamers.findIndex(k => k.n === n)); // volgorde van bouwen in het begin
  let N = TOTAAL_PLAN, stop = EIND, af, nu, plan0, plan, toets, wijst = 0, vorige = [], trek = null, heel = true, golf = false;

  // ---- de som. N: woningen in het ontwerp. af: als alles er staat. nu: tot het aantal op de schuif. plan: het plan van december tot hetzelfde punt
  function som() {
    N = Math.round(bereken(O).won); af = bereken(O, T.won > N ? T.won : 0, T.geld); plan0 = bereken(O0, 0, T.geld); toets = regels(O, af); if (af.won < T.won - 1 && T.won > N) T.won = Math.round(af.won); // geen bouwveld meer over om op te bouwen
    stop = T.won < N ? stopjaar(T.jaren, af.kamers.map(k => k.won), T.won) : EIND; if (T.won < N) { const d = deel(EIND); nu = bereken(O, 0, T.geld, d); plan = bereken(O0, 0, T.geld, d); } else { nu = af; plan = plan0; }
    P.kamers.forEach((k, i) => { k.nu = af.kamers[i].auto; k.vzNu = af.kamers[i].vz; }); // zo rekent verkeer.js met jouw ontwerp
  }
  // welk deel van elk deelgebied er in een jaar staat. Vraagt de schuif minder woningen dan het ontwerp heeft, dan stopt de bouw zodra dat aantal er is
  const deel = t => deelOp(T.jaren, Math.min(t, stop)), woningen = t => tel(deel(t).map((d, i) => d * af.kamers[i].won));
  // auto's erbij op de hefbrug als een ontwerp helemaal af is, met de keuzes die nu in het tabblad Verkeer staan
  const bij = (x, p, s = 1) => nl(rond(Math.abs(x - p) < s / 2 ? p : x, s)); // een verschil met het plan dat kleiner is dan de afronding, telt niet als verschil
  const brug = u => { const h = hef(), vz = tel(u.kamers, k => k.vz), F = T.a.functies * vz / tel(P.kamers, k => k.vz); return tel(u.kamers.map((k, i) => (k.auto * T.a.ritten + (vz ? F * k.vz / vz : 0)) * h.delen[i])) - h.weg + h.dorp; };
  const ritten = u => u.plek / NORM * T.a.ritten + u.vz * T.a.functies / tel(P.kamers, k => k.vz);

  // ---- bedragen als tekst
  const mln = (v, d = 1) => { const a = rond(Math.abs(v) / 1e6, d ? .1 : 1); return `${v < 0 && a > .01 ? '−' : ''}€ ${nl(a, d)} mln`; }, scheel = (v, d = 1) => { const a = rond(Math.abs(v) / 1e6, d ? .1 : 1); return a > .01 ? `${v < 0 ? '−' : '+'}€ ${nl(a, d)} mln` : 'gelijk'; };
  const getal = v => { const a = rond(Math.abs(v) / 1e6, .1); return `${v < 0 && a > .01 ? '−' : ''}${nl(a, 1)}`; }; // miljoenen zonder eenheid, voor in een kolom
  const miljoen = v => { const a = Math.abs(v) / 1e6; return `€ ${nl(a, a < 9.95 ? 1 : 0)} miljoen`; };

  // ---- ingrepen. Extra lagen van de schuif worden eerst onderdeel van het ontwerp
  const onthoud = () => { vorige.push(JSON.stringify([O.uit(), T.won])); if (vorige.length > 80) vorige.shift(); }, vast = () => { if (T.won > N) O.bak(T.won); }, verder = () => { N = Math.round(bereken(O).won); opnieuw(N); };
  const verander = (f, inGolf) => { f(O); golf = !!inGolf && !rust; verder(); }, doe = (f, inGolf) => { onthoud(); vast(); verander(f, inGolf); }; // verander: zonder dat je het ongedaan kunt maken, voor de presentatie
  const ongedaan = () => { if (!vorige.length) return; const [L, won] = JSON.parse(vorige.pop()); O.in(L); golf = !rust; opnieuw(won); };
  const hoog = b => Math.ceil(af.L[b.i] - 1e-6), isPark = v => v.f === 'park';
  function til(L, d) { const v = L[0].V; if (isPark(v) || !L.some(b => tussen(LAAGST, b.l + d, HOOGST) !== b.l)) return; doe(() => { for (const b of L) O.til(b, d); }); }
  function kies(n, b = -1) {
    const v = n && O.veld(n); if (v && (b < 0 || O.B[b].v !== n)) b = v.B.reduce((m, q) => af.L[q.i] > af.L[m.i] ? q : m).i; T.kies = v ? [v.n, b] : null;
    if (v && !W.staat(b)) opnieuw(Math.max(N, T.won)); else toon(); bewaar();
  }

  // ---- de maquette: hoogte, kleur en omlijning
  const LEEG = new Set(); let perM2 = new Map();
  let kleurVan = null; // tabblad Voorzieningen kleurt de blokken zelf, zie voorzieningen.js
  function beeld() {
    const geld = T.tab === 'geld', bouw = T.tab === 'bouwen', loop = T.tab === 'voorzieningen' && kleurVan; if (geld) perM2 = new Map(af.velden.map(v => [v.n, v.saldo / v.a]));
    const warm = v => { const t = tussen(-1, (perM2.get(v.n) || 0) / 600, 1), k = t < 0 ? C.min : C.plus; return [...C.nul.map((q, i) => q + (k[i] - q) * Math.abs(t)), .96]; };
    const kleur = O.B.map(({ V, i }) => loop ? loop(i, V) : V.hub ? null : geld ? warm(V) : V.f === 'voorziening' ? [...C.voorziening, .9] : SOORTKLEUR[V.mix] ? [...C[V.mix], .86] : null);
    W.zetWijk(O.B.map(b => isPark(b.V) ? 0 : af.L[b.i]), kleur, O.B.map(b => bouw && T.kies?.[1] === b.i ? 1 : 0), O.V.filter(isPark).map(v => v.n), golf); golf = false; lijnen();
  }
  const lijnen = () => W.lijnen(T.tab === 'bouwen' || T.tab === 'geld' && !heel ? T.kies?.[0] : 0, wijst, T.tab === 'bouwen' ? toets.mis : LEEG);

  // ---- drie cijfers die altijd in beeld staan
  function kpi() {
    const h = hef(), S = OEVERS[T.over].ruw ? 500 : 50, d = nu.saldo - plan.saldo, hard = toets.L.filter(q => !q.streven), goed = hard.filter(q => q.ok).length, mis = goed < hard.length;
    $('k-verkeer').textContent = Math.abs(h.extra) < S / 2 ? 'gelijk' : erbij(h.extra, S); $('k-geld').textContent = Math.abs(d) < 5e4 ? 'gelijk' : scheel(d); $('k-bouwen').textContent = `${goed} van ${hard.length}`; $('k-bouwen').parentElement.className = mis ? 'mis' : '';
  }

  // ---- het gekozen bouwveld
  const FUNCTIE = [['wonen', 'Woningen'], ['voorziening', 'Voorzieningen'], ['park', 'Park']], VOORWIE = [['mix', 'Mix van het plan'], ...SOORT.map(s => [s.id, s.naam])];
  const nuVeld = () => T.kies && O.veld(T.kies[0]), pFunctie = knoppen('b-functie', FUNCTIE, f => { const v = nuVeld(); if (v.f !== f) doe(() => { v.f = f; }); }), pWie = knoppen('b-wie', VOORWIE, m => { const v = nuVeld(); if (v.mix !== m) doe(() => O.zetMix(v, m)); }), pAuto = knoppen('b-auto', [['hub', 'In de parkeerhub'], ['dek', 'Onder de tuin']], k => { const v = nuVeld(); if (v.dek !== (k === 'dek')) doe(() => { v.dek = k === 'dek'; }); });
  for (const b of $('b-wie').children) { const i = maak('i'); i.style.background = SOORTKLEUR[b.dataset.k] || 'var(--hout)'; b.prepend(i); }
  $('veldkeus').append(maak('option', { value: '' }, 'Kies een bouwveld'), ...volg.map(k => maak('optgroup', { label: P.kamers[k].n }, ...O.V.filter(v => v.k === k).map(v => maak('option', { value: v.n }, v.hub ? `${v.n}, parkeerhub` : `Bouwveld ${v.n}`))))); $('veldkeus').onchange = e => { const n = +e.target.value; kies(n); naarVeld(true); };
  $('b-dicht').onclick = () => { kies(0); $('veldkeus').focus(); }; $('b-hoger').onclick = () => til(nuVeld().B, 1); $('b-lager').onclick = () => til(nuVeld().B, -1); $('b-blokhoger').onclick = $('g-hoger').onclick = () => til([O.B[T.kies[1]]], 1); $('b-bloklager').onclick = $('g-lager').onclick = () => til([O.B[T.kies[1]]], -1); $('b-terug').onclick = () => { const n = T.kies[0]; doe(() => O.terug(n)); };
  const lagen = (a, b = a) => a === b ? `${a} ${a === 1 ? 'laag' : 'lagen'}` : `${a} tot ${b} lagen`, rij = (naam, nuT, planT) => maak('div', {}, maak('dt', {}, naam), maak('dd', {}, nuT, ...(planT !== undefined && planT !== nuT ? [maak('small', {}, `plan: ${planT}`)] : [])));
  const REDEN = { laag: 'Een blok moet minstens 3 lagen hoog zijn.', sprong: 'In elk bouwveld mag één blok hoger zijn dan 5 lagen, tot 8.', toren: 'De Parktoren mag hoogstens 10 lagen hoog zijn.' };
  function toonVeld() {
    const v = nuVeld(); $('b-veld').hidden = !v; $('b-start').hidden = !!v; $('veldkeus').value = v ? v.n : ''; if (!v) return; const u = af.velden.find(q => q.n === v.n), p = plan0.velden.find(q => q.n === v.n), H = v.B.map(hoog), park = isPark(v), b = O.B[T.kies[1]];
    $('b-kop').textContent = v.hub ? `Parkeerhub op bouwveld ${v.n}` : `Bouwveld ${v.n}`; $('b-waar').textContent = `Deelgebied ${P.kamers[v.k].n}, ${nl(rond(v.a, 10))} m². ${v.hub ? 'Hier staan de auto’s van de bewoners.' : 'Sleep het rode blok op de maquette omhoog of omlaag.'}`; if (park) $('b-waar').textContent = `Deelgebied ${P.kamers[v.k].n}, ${nl(rond(v.a, 10))} m².`;
    for (const id of ['b-functie', 'b-vwie', 'b-vauto']) $(id).hidden = v.hub || id !== 'b-functie' && v.f !== 'wonen'; $('b-vhoog').hidden = park; $('b-vblok').hidden = v.hub || v.B.length < 2; $('b-laagveld').textContent = lagen(Math.min(...H), Math.max(...H)); $('b-laagblok').textContent = lagen(hoog(b)); pFunctie(v.f); pWie(v.mix); pAuto(v.dek ? 'dek' : 'hub');
    const eigen = v.mix === 'eigen'; $('b-mix').hidden = !eigen; if (eigen) $('b-mix').textContent = `Nu: ${v.m.map((x, i) => `${nl(x * 100)}% ${SOORT[i].naam.toLowerCase()}`).join(', ')}.`;
    const R = v.hub ? [rij('Parkeerplekken', nl(rond(u.hubplek, 1)), nl(rond(p.hubplek, 1))), rij('Nodig in de hele wijk', nl(rond(af.plek, 1)), nl(rond(plan0.plek, 1))), rij('Plekken in de hele wijk', nl(rond(af.plaats, 1)), nl(rond(plan0.plaats, 1)))]
      : [rij('Woningen', nl(u.won), nl(p.won)), ...(v.f === 'voorziening' ? [rij('Voorzieningen', `${nl(rond(u.vz, 10))} m²`, `${nl(rond(p.vz, 10))} m²`)] : []), rij('Geld', mln(u.saldo), mln(p.saldo)), rij('Autoritten per dag', bij(ritten(u), ritten(p), 5), nl(rond(ritten(p), 5))), rij('Daarvan over de hefbrug', bij(ritten(u) * hef().delen[v.k], ritten(p) * hef().delen[v.k], 5), nl(rond(ritten(p) * hef().delen[v.k], 5))), rij('Parkeerplekken nodig', nl(u.plek), nl(p.plek))]; $('b-effect').replaceChildren(...R);
    const fout = toets.L.filter(q => q.ok === false && q.V?.includes(v.n)).map(q => REDEN[q.id]).join(' '), kort = Math.round(toets.L.find(q => q.id === 'plek').tekort), [f1, f2, f3] = $('b-fout').children; $('b-fout').hidden = !fout && !kort; f1.hidden = !fout; f1.textContent = fout; f2.hidden = f3.hidden = !kort; f2.textContent = `De wijk komt ${nl(kort)} parkeerplek${kort === 1 ? '' : 'ken'} tekort.`; $('b-terug').disabled = !O.anders(v);
  }

  // ---- varianten naast elkaar
  const regelV = new Map(); $('ongedaan').onclick = ongedaan;
  const zelfde = (o, tekst) => T.won <= N && JSON.stringify(o.uit()) === tekst;
  function toonVarianten() {
    const tekst = JSON.stringify(O.uit()), S = OEVERS[T.over].ruw ? 500 : 50, vul = (e, naam, u) => { [naam, nl(rond(u.won, 1)), erbij(Math.abs(brug(u) - brug(plan0)) < S / 2 ? brug(plan0) : brug(u), S), (d => Math.abs(d) < 5e4 ? '0' : `${d < 0 ? '−' : '+'}${nl(Math.abs(d) / 1e6, 1)}`)(u.saldo - plan0.saldo)].forEach((t, i) => { e.children[i].textContent = t; }); };
    let welke = null; for (const v of lijst) { let e = regelV.get(v.id); if (!e) { e = maak('button', { type: 'button', onclick: () => { if (zelfde(v.o, JSON.stringify(O.uit()))) return; doe(() => O.in(JSON.parse(JSON.stringify(v.o.uit()))), true); dichtbij(); } }, maak('b'), maak('span'), maak('span'), maak('span')); regelV.set(v.id, e); $('varianten').insertBefore(e, $('v-eigen')); } vul(e, v.naam, bereken(v.o, 0, T.geld)); const z = zelfde(v.o, tekst); if (z) welke = v; e.setAttribute('aria-pressed', z); }
    $('v-eigen').hidden = !!welke; if (!welke) vul($('v-eigen'), 'Jouw ontwerp', af); $('v-uitleg').textContent = welke ? welke.uitleg : `${O.gewijzigd ? `Je hebt ${O.gewijzigd} bouwveld${O.gewijzigd === 1 ? '' : 'en'} veranderd.` : ''}${T.won > N ? ' De schuif legt extra lagen op de blokken: eerst overal waar het mag, daarna ook daarboven.' : ''}`.trim(); $('bewaar').disabled = !!welke; $('ongedaan').disabled = !vorige.length;
    const g = u => (GROEN + tel(u.velden, q => q.f === 'park' ? q.a - O.veld(q.n).tuin : 0)) / Math.max(1, u.won), h = hef(), w = u => wachtrij(h.basis + brug(u), T.a).n;
    $('b-cijfers').replaceChildren(rij('Sociale huurwoningen', nl(af.soort[0]), nl(plan0.soort[0])), ...(OEVERS[T.over].vrij ? [] : [rij('Auto’s wachtend bij een brugopening', nl(w(af)), nl(w(plan0)))]), rij('Parkeerplekken nodig', bij(af.plek, plan0.plek, 10), nl(rond(plan0.plek, 10))), rij('Leerlingen op de basisschool', bij(af.won * KEN.lln, plan0.won * KEN.lln, 1), nl(Math.round(plan0.won * KEN.lln))), rij('Groen per woning', af.won < 1 ? '–' : `${nl(g(af))} m²`, `${nl(g(plan0))} m²`));
  }
  $('bewaar').onclick = () => { vast(); const n = lijst.filter(v => v.eigen).length; if (n > 3) { const i = lijst.findIndex(v => v.eigen), [weg] = lijst.splice(i, 1); regelV.get(weg.id).remove(); regelV.delete(weg.id); } bewaarOntwerp(O.uit(), `Ontwerp ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[(teller = teller % 26 + 1) - 1]}`); verder(); };
  let teller = 0; const bewaarOntwerp = (uit, naam) => { const o = new Ontwerp(P); o.in(JSON.parse(JSON.stringify(uit))); lijst.push({ id: naam, naam, uitleg: 'Door jou bewaard om te vergelijken.', o, eigen: true }); };
  // vlieg naar het gekozen bouwveld als je er te ver vandaan bent om een blok goed vast te pakken
  const naarVeld = altijd => { const v = nuVeld(); if (!v) return; const q = W.velden.get(v.n), t = W.oc.target, c = W.cam.position, r = c.distanceTo(t); if (altijd ? r < 900 && Math.hypot(t.x - q.x, t.y - q.y) < 260 : r < 1050) return; W.vlieg([[q.x, q.y, 6], Math.atan2(c.x - t.x, t.y - c.y), 1.02, 640], rust ? 0 : 1.3); W.schaduw(2); };
  const dichtbij = () => { const c = W.oc.target, [a, b, d, e] = P.planvak; if (W.cam.position.distanceTo(c) > 2300 || c.x < a - 150 || c.x > d + 150 || c.y < b - 100 || c.y > e + 100) W.vlieg('noordkade', rust ? 0 : 1.6); };

  // ---- spelregels
  const regelR = new Map(), hubsOp = () => doe(() => hubsMee(O), true), DOE = { plek: ['Maak de hubs hoger', hubsOp] }; $('b-hubs').onclick = hubsOp; for (const id of ['laag', 'sprong', 'toren']) DOE[id] = ['Toon', () => { const [n] = toets.L.find(q => q.id === id).V; if (n) { kies(n); naarVeld(true); $('paneel').scrollTo({ top: 0, behavior: rust ? 'auto' : 'smooth' }); } }];
  function toonRegels() {
    const n = toets.L.filter(q => q.ok === false).length; $('r-kop').textContent = n ? `Spelregels uit het plan: ${n} niet gehaald` : 'Spelregels uit het plan: allemaal gehaald';
    for (const q of toets.L) { let e = regelR.get(q.id); if (!e) { const [t, f] = DOE[q.id] || []; e = maak('li', {}, maak('i', { 'aria-hidden': true }), maak('span', { class: 'naam' }), maak('b'), maak('small'), ...(f ? [maak('button', { type: 'button', class: 'stil', onclick: f }, t)] : [])); regelR.set(q.id, e); $('regels').append(e); }
      const goed = q.ok === true; e.className = goed ? 'goed' : q.ok === null ? 'let' : 'mis'; e.children[0].textContent = goed ? '✓' : q.ok === null ? '!' : '✗'; e.children[1].textContent = q.naam; e.children[2].textContent = q.nu; e.children[3].textContent = q.streven ? `Geen harde regel. ${q.bron[0].toUpperCase() + q.bron.slice(1)}` : q.bron[0].toUpperCase() + q.bron.slice(1); if (e.children[4]) e.children[4].hidden = q.ok !== false; }
  }

  // ---- geld: van de waarde van de grond via alle kosten naar het saldo
  const E = v => `€ ${nl(v)}`, POST = [
    ['grond', 'Grond onder woningen', u => u.post.op + u.post.bouw, u => `Dit blijft er voor de grond over: verkoop en verhuur (${mln(u.post.op, 0)}) min bouwen (${mln(-u.post.bouw, 0)}). Een sociale huurwoning levert ${E(T.geld.sociaal)} op. Middenhuur is ${E(SOORT[1].extra)} meer waard, betaalbare koop ${E(SOORT[2].extra)} en vrije sector ${E(SOORT[3].extra)}. Die verschillen komen uit de nota over sociale woningbouw van Waddinxveen.`],
    ['voorziening', 'Grond voorzieningen', u => u.post.voorziening, () => `${E(KOST.voorziening)} per m² vloer voor scholen, zorg en werk. Dat is een aanname: andere gemeenten rekenen ${E(115)} tot ${E(253)}.`],
    ['bijdrage', 'Rijk en gemeente', u => u.post.bijdrage, () => `Het Rijk geeft € 5 miljoen via de Woningbouwimpuls. De gemeenteraad legde daar in oktober 2024 hetzelfde bedrag naast.`],
    ['kopen', 'Kopen en slopen', u => u.post.kopen, () => `Gemiddeld ${E(KOST.kopen)} per woning bij 26 oude bedrijventerreinen (EIB, maart 2026). Hier omgerekend naar de oppervlakte van het gebied en naar prijzen van 2026. Extra lagen maken de grond niet duurder.`],
    ['maatregelen', 'Bedrijven en bodem', u => u.post.maatregelen, () => `${E(KOST.maatregelen)} per woning om bedrijven te verplaatsen, de bodem schoon te maken en het gebied aan te sluiten op de weg (EIB).`],
    ['aanleg', 'Straten en groen', u => u.post.aanleg, () => `${E(KOST.aanleg)} per woning om de grond bouwklaar te maken en straten, leidingen en groen aan te leggen (EIB). Een park kost ${E(KOST.park)} per m² extra.`],
    ['plannen', 'Plankosten', u => u.post.plannen, () => `${E(KOST.plannen)} per woning voor ontwerp, onderzoek en begeleiding (EIB).`],
    ['parkeren', 'Parkeren', u => u.post.parkeren, u => `Een plek kost meer dan hij opbrengt: ${E(KOST.hub)} tekort in een hub (rekenvoorbeeld van de provincie Noord-Holland) en ${E(KOST.dek)} onder een binnentuin (EIB).`],
    ['verhaal', 'Kostenverhaal', u => u.post.verhaal, () => `${E(SOORT[1].verhaal)} tot ${E(SOORT[3].verhaal)} per woning, voor wegen, groen en scholen buiten de wijk (nota kostenverhaal van Waddinxveen). Sociale huur van de corporatie is vrijgesteld.`],
    ['saldo', 'Saldo', u => u.saldo, () => 'Alles bij elkaar. Onder nul komt er geld tekort, boven nul blijft er geld over.'],
  ], regelG = POST.map(([id, naam, , uitleg]) => { const p = maak('p', { class: 'klein', hidden: '' }), b = maak('button', { type: 'button', class: id === 'saldo' ? 'w saldo' : 'w', 'aria-expanded': false, onclick: () => { p.hidden = !p.hidden; b.setAttribute('aria-expanded', !p.hidden); } }, maak('span', { class: 'naam' }, naam), maak('span', { class: 't' }, maak('i')), maak('b')); $('waterval').append(b, p); return { b, p, i: b.children[1].firstChild }; });
  const pWaar = knoppen('g-waar', [['heel', 'Heel Noordkade'], ['veld', 'Bouwveld']], k => { heel = k === 'heel'; toon(); });
  function toonGeld() {
    const v = nuVeld(), los = !heel && v && !v.hub, u = los ? af.velden.find(q => q.n === v.n) : nu, p = los ? plan0.velden.find(q => q.n === v.n) : plan, d = u.saldo - p.saldo, zelf = Math.abs(d) >= 5e4; $('g-waar').hidden = !v || v.hub; if (v) $('g-waar').children[1].textContent = `Bouwveld ${v.n}`; pWaar(los ? 'veld' : 'heel');
    const tekort = s => s < 0 ? `komt in deze schatting ${miljoen(s)} tekort` : `houdt in deze schatting ${miljoen(s)} over`, m = los ? 0 : band(nu, plan), B = los ? 0 : band(nu), M = x => `${x < 0 ? '−' : ''}${miljoen(x)}`;
    $('g-kop').textContent = los ? `Bouwveld ${v.n} ${tekort(u.saldo)}` : zelf ? `Jouw ontwerp ${d > 0 ? 'levert' : 'kost'} ${miljoen(d)} meer ${d > 0 ? 'op ' : ''}dan het plan` : `Het plan ${tekort(u.saldo)}`;
    $('g-marge').textContent = los ? (zelf ? `In het plan was dat ${mln(p.saldo)}. ` : '') + 'De bijdrage van Rijk en gemeente telt hier niet mee.' : `${zelf ? `Met de onzekerheid erbij ligt het verschil tussen ${M(d - m)} en ${M(d + m)}. Het hele gebied ${u.saldo < 0 ? `komt dan ${miljoen(u.saldo)} tekort` : `houdt dan ${miljoen(u.saldo)} over`}.` : `De onzekerheid is groot: het kan ook ${M(u.saldo - B)} zijn, of ${M(u.saldo + B)}. Het verschil tussen twee ontwerpen is veel zekerder.`}${T.won < N ? ` Dit gaat over de eerste ${nl(T.won)} woningen.` : ''}`;
    const W0 = POST.map(q => q[2](u) || 0); let c = 0; const R = W0.map((x, i) => i === W0.length - 1 ? [0, x] : [c, c += x]), lo = Math.min(0, ...R.flat()), hi = Math.max(0, ...R.flat()), X = x => (x - lo) / (hi - lo || 1) * 100; $('waterval').style.setProperty('--nul', X(0) + '%');
    regelG.forEach(({ b, p: uit, i }, n) => { const [a, e] = R[n], x = W0[n], y = POST[n][2](p) || 0, k = POST[n][0]; b.hidden = Math.abs(x) < 5e3 && Math.abs(y) < 5e3; if (b.hidden) uit.hidden = true; i.style.left = X(Math.min(a, e)) + '%'; i.style.width = Math.max(.6, X(Math.max(a, e)) - X(Math.min(a, e))) + '%'; i.className = x < 0 ? 'min' : 'plus'; b.lastChild.replaceChildren(getal(x), ...(Math.abs(x - y) >= 5e4 ? [maak('small', {}, `plan: ${getal(y)}`)] : [])); b.setAttribute('aria-label', `${POST[n][1]}: ${mln(x)}`); uit.textContent = POST[n][3](u); });
    const o = OEVERS[T.over]; $('g-over').hidden = T.over === 'geen' || los; $('g-over').textContent = `De extra verbinding over de Gouwe (${o.naam[0].toLowerCase() + o.naam.slice(1)}, ${o.prijs}) zit hier niet in.`;
  }
  const SCH = [['prijs', 'Koopprijzen', 85, 120, 1, v => `${nl(v)}%`], ['bouw', 'Bouwkosten', 85, 120, 1, v => `${nl(v)}%`], ['grond', 'Panden kopen en slopen', 50, 200, 5, v => `${nl(v)}%`], ['sociaal', 'Grondprijs sociale huur, per woning', 10000, 30000, 1000, v => E(v)], ['bijdrage', 'Bijdrage Rijk en gemeente samen', 0, 40, 1, v => `€ ${nl(v)} mln`]];
  const vulSch = () => $('g-schuiven').replaceChildren(...SCH.map(([k, n, a, b, s, f]) => { const u = maak('b', {}, f(T.geld[k])), i = maak('input', { type: 'range', id: 'm-' + k, min: a, max: b, step: s, value: T.geld[k] }); i.oninput = () => { T.geld[k] = +i.value; u.textContent = f(T.geld[k]); vulspoor(i); som(); toon(); bewaar(); }; vulspoor(i); return maak('label', { for: 'm-' + k }, n, u, i); })); vulSch(); $('g-herstel').onclick = () => { Object.assign(T.geld, GELD); vulSch(); som(); toon(); bewaar(); };

  // ---- aanwijzen, klikken en slepen op de maquette
  const doek = $('doek'), kanSlepen = q => q && T.tab === 'bouwen' && T.kies?.[1] === q.b && !isPark(O.veld(q.v));
  const pak = (e, el) => { const b = O.B[T.kies[1]], q = W.wijk[b.i], h = W.hoogte(b.i); trek = { id: e.pointerId, y: e.clientY, px: Math.max(9, Math.abs(W.scherm(q.x, q.y, h).y - W.scherm(q.x, q.y, h + W.HV).y)), b, l: hoog(b), eerst: true }; W.oc.enabled = false; el.setPointerCapture(e.pointerId); };
  const sleep = e => { if (!trek || e.pointerId !== trek.id) return; const l = tussen(LAAGST, trek.l + Math.round((trek.y - e.clientY) / trek.px), HOOGST); if (l === (trek.eerst ? trek.l : trek.b.l)) return; if (trek.eerst) { onthoud(); vast(); trek.eerst = false; } trek.b.l = l; verder(); }, los = e => { if (trek && e.pointerId === trek.id) { trek = null; W.oc.enabled = true; } };
  $('toneel').addEventListener('pointerdown', e => { if (e.target === doek && !e.button && e.isPrimary && !bezet() && kanSlepen(W.kiesBlok(e.clientX, e.clientY))) pak(e, doek); }, true); $('g-trek').addEventListener('pointerdown', e => { if (!e.button) pak(e, $('g-trek')); });
  $('g-trek').addEventListener('keydown', e => { const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (d) { til([O.B[T.kies[1]]], d); e.preventDefault(); } });
  $('toneel').addEventListener('pointermove', sleep); $('toneel').addEventListener('pointerup', los); $('toneel').addEventListener('pointercancel', los);
  const wijs = e => { const q = e && !bezet() ? W.kiesBlok(e.clientX, e.clientY) : null; if (!bezet()) doek.style.cursor = trek || kanSlepen(q) ? 'ns-resize' : q ? 'pointer' : ''; if ((q?.v || 0) !== wijst) { wijst = q?.v || 0; lijnen(); } };
  doek.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && !e.buttons) wijs(e); }); doek.addEventListener('pointerleave', () => wijs(null));
  const klik = e => { const q = W.kiesBlok(e.clientX, e.clientY); if (!q) { if (T.kies) kies(0); return; } if (T.tab === 'geld') heel = !!O.veld(q.v).hub; else if (T.tab !== 'bouwen') zetTab('bouwen'); if (T.kies?.[1] !== q.b || q.b < 0) kies(q.v, q.b); if (T.tab === 'bouwen') naarVeld(); };
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !e.target.matches?.('input')) { e.preventDefault(); ongedaan(); } if (e.key === 'Escape' && T.kies && !bezet()) kies(0); });

  // ---- de knop boven het gekozen blok en het bordje bij wat je aanwijst
  const bordjes = {}, tekst = v => { const eigen = bordjes[T.tab]?.(v); if (eigen) return eigen; // een tabblad kan er zijn eigen tekst op zetten
    const u = af.velden.find(q => q.n === v.n); return v.hub ? `Parkeerhub: ${nl(u.hubplek)} plekken` : T.tab === 'geld' ? `Bouwveld ${v.n}: ${mln(u.saldo)}` : isPark(v) ? `Bouwveld ${v.n}: park` : v.f === 'voorziening' ? `Bouwveld ${v.n}: ${nl(rond(u.vz, 10))} m² voorzieningen` : `Bouwveld ${v.n}: ${nl(u.won)} woningen`; };
  const zet = (e, x, y, z, op) => { const p = W.scherm(x, y, z), w = $('toneel').clientWidth - (innerWidth > 860 ? $('paneel').getBoundingClientRect().width + 14 : 0), ok = p.voor && p.x > 0 && p.x < w && p.y > 40 && p.y < $('toneel').clientHeight; e.style.visibility = ok ? '' : 'hidden'; if (ok) e.style.transform = `translate(${tussen(6, p.x - e.offsetWidth / 2, w - e.offsetWidth - 6).toFixed(1)}px,${Math.max(6, p.y - e.offsetHeight - op).toFixed(1)}px)`; };
  const plaats = film => {
    const v = nuVeld(), g = $('greep'), aan = !film && v && !isPark(v) && T.tab === 'bouwen' && !bezet(); g.hidden = !aan; if (aan) { const i = T.kies[1], q = W.wijk[i], t = lagen(hoog(O.B[i])); if ($('g-trek').textContent !== t) $('g-trek').textContent = t; zet(g, q.x, q.y, W.hoogte(i), 12); }
    const t = $('tip'), w = !film && !trek && (wijst && !(aan && wijst === v.n) ? O.veld(wijst) : T.tab === 'geld' && !heel ? v : null); t.hidden = !w; if (w) { const q = W.velden.get(w.n), s = tekst(w); if (t.textContent !== s) t.textContent = s; zet(t, q.x, q.y, Math.max(...w.B.map(b => W.hoogte(b.i))), 10); }
  };

  function toon() { beeld(); kpi(); if (T.tab === 'bouwen') { toonVeld(); toonVarianten(); toonRegels(); } else if (T.tab === 'geld') toonGeld(); }
  return { O, som, toon, deel, woningen, isPark, set kleur(f) { kleurVan = f; }, bordje: (tab, f) => bordjes[tab] = f, get wijst() { return wijst; }, brugPlan: () => brug(plan0), brug, verander, vulSch, kies, klik, plaats, doe, til, ongedaan, dichtbij, get N() { return N; }, get af() { return af; }, get nu() { return nu; }, get toets() { return toets; }, stand: d => bereken(O, T.won > N ? T.won : 0, T.geld, d),
    terug: d => { O.in(d?.o); if (d?.k && O.veld(d.k[0])) T.kies = d.k; som(); }, // het ontwerp van daarvoor terugzetten. De bewaarde varianten blijven staan
    uit: () => ({ o: O.uit(), k: T.kies, e: lijst.filter(v => v.eigen).map(v => [v.naam, v.o.uit()]) }), in: d => { if (!d) return; O.in(d.o); for (const [n, u] of d.e || []) { bewaarOntwerp(u, n); teller = Math.max(teller, n.charCodeAt(8) - 64); } if (d.k && O.veld(d.k[0])) T.kies = d.k; } };
}
