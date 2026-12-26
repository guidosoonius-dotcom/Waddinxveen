// Tabblad Geluid: welke huizen meer of minder verkeersgeluid krijgen, wat een knip, een tunnel of een lagere snelheid scheelt, en wat het voor de lucht betekent.
// Het rekenwerk zit in geluidmodel.js en luchtmodel.js, de gegevens in data/geluid.json (gemaakt met pipeline/geluid.py, geluid.mjs en geluidpak.mjs). app.js geeft het verkeer per variant.
import { pak, GELUID } from './wereld.js';
import { Geluid, KLASSEN, klasse, MERKBAAR, NORM, PLANDREMPEL, TELT, dB, VERDELING } from './geluidmodel.js';
import { bijdrage, no2, NIBM } from './luchtmodel.js';
import { OEVERS } from './verkeer.js';
import { START } from './planning.js';

const $ = id => document.getElementById(id), SB = 500, SH = 520, STIP = 5, STIL = 58; // kaart van vakken van 5 meter. STIL: boven dit niveau wil de gemeente een stille kant aan de woning (Actieplan geluid 2024-2029)
export const GL = () => ({ kaart: 'verschil', maat: 'geen' });
const RIJEN = [['geen', false, 'geen', 'Alleen de wijk'], ['geen', true, 'geen', 'Met een knip'], ['brug', false, 'geen', 'Met een extra brug'], ['tunnel', false, 'geen', 'Met een tunnel ernaast'], ['hefbrug', false, 'geen', 'Tunnel bij de hefbrug'], ['geen', false, 'dertig', 'Wijk en 30 km/u'], ['geen', false, 'stil', 'Wijk en stil asfalt']];
const MAATTEKST = {
  geen: 'Twee keer zoveel auto’s is maar 3 dB meer. Langzamer rijden of stil asfalt helpt daarom vaak meer dan minder auto’s.',
  dertig: '30 km/u op alle straten van de gemeente waar je nu 50 mag. Gerekend is met 35 km/u, omdat niet iedereen zich eraan houdt. Dat doet het verkeersmodel van de provincie ook. In de praktijk kan het minder schelen: in Amsterdam werd het in het eerste jaar gemiddeld maar 1,5 dB stiller. Auto’s die een andere weg kiezen, tellen niet mee.',
  stil: 'Stil asfalt op alle straten van de gemeente waar je 50 mag. Dat scheelt ongeveer 2 dB, gemiddeld over de jaren dat het er ligt. Nieuw scheelt het meer. Het slijt sneller dan gewoon asfalt en doet minder voor vrachtwagens.',
};

export function maakGeluid({ W, T, D, net, bouw, maak, nl, rond, knoppen, bewaar, stroom, zetVariant, label, uitk }) {
  const P = W.P, V = T.gl, BRUG2 = net.extras.noordkade, rust = matchMedia('(prefers-reduced-motion: reduce)').matches; let G = null, laadt = null, hangt = false, nu = null, wacht = 0, kies = null; const blokken = new Map(); // per nieuw blok dat er staat: de hardste en de stilste gevel
  const zo = n => n < 20 ? nl(n) : nl(rond(n, 10)), Zo = n => n < 1 ? 'Geen' : n < 20 ? nl(n) : `Zo’n ${nl(rond(n, 10))}`, won = n => n === 1 ? 'woning' : 'woningen', db = d => `${d < 0 ? '−' : '+'}${nl(Math.abs(d), 1)} dB`, en = L => L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} en ${L.at(-1)}`;
  const straat = i => i === BRUG2 ? 'Nieuwe brug' : net.v[i]?.n || 'andere straten', metDe = n => n === 'Nieuwe brug' ? 'de nieuwe brug' : n === 'Buurtontsluiting' ? 'de straten in de nieuwe wijk' : /(laan|weg|straat|kade|dijk|singel|dreef|gracht|brug|baan|ring|wadde)(-oost|-west| [an]\d+)?$/i.test(n) ? `de ${n}` : /(plein|pad|park|einde|plantsoen)$/i.test(n) ? `het ${n}` : n, kort = n => n.replace('Willem de', 'W. de').replace('Juliana van', 'J. van').replace('Koningin', 'Kon.');

  // ---- gegevens laden zodra het tabblad opengaat
  const naast = new Int32Array(SB * SH).fill(-1), kaart = new Uint8Array(SB * SH * 2), huis = new Uint8Array(SB * SH * 2), veld = new Float32Array(SB * SH * 2);
  async function laad() {
    const r = await fetch('data/geluid.json'); if (!r.ok) throw new Error('geluid.json: ' + r.status); const d = await r.json(); G = new Geluid(d.inhoud, await pak(d), net.brug, BRUG2 + 2);
    let q = []; for (let i = 0; i < G.huizen; i++) { if (G.sloop[i]) continue; const c = Math.floor(G.y[i] / STIP) * SB + Math.floor(G.x[i] / STIP); if (naast[c] < 0) { naast[c] = i; q.push(c); } } // per vak van 5 meter het dichtste huis (of school of zorggebouw), tot 30 meter
    for (let k = 0; k < 6; k++) { const v = []; for (const c of q) for (const o of [1, -1, SB, -SB]) { const e = c + o; if (e < 0 || e >= naast.length || naast[e] >= 0) continue; naast[e] = naast[c]; v.push(e); } q = v; }
  }
  const haal = () => laadt ??= laad().catch(e => { laadt = null; throw e; }); // mislukt het, dan mag het later nog eens

  // ---- rekenen: het verkeer zonder en met de keuzes, en dan het geluid op elke gevel. Zonder: hetzelfde jaar, zonder wijk en met de straten zoals ze zijn
  const straks = () => T.jaar >= 2030, stilVak = k => k === 'tunnel' ? [BRUG2] : OEVERS[k].vrij ? [net.brug] : [];
  function som(k, knip, maat) {
    const s = stroom(k, knip), F = G.verkeer({ straks: straks(), g: s.g, nieuw: s.nieuw, weg: s.weg, S: s.S, stil: stilVak(k), maat }), deel = bouw.deel(T.jaar), L0 = G.gevels(F.zonder, null), t0 = G.top, L1 = G.gevels(F.met, deel); return { F, L0, t0, L1, t1: G.top, deel, tel: G.tel(L0, L1) };
  }
  // de woningen met een merkbaar verschil, per straat waar het geluid vandaan komt
  function perStraat({ F, L0, t0, L1, t1 }) {
    const S = { meer: new Map(), minder: new Map() }; for (let h = 0; h < G.huizen; h++) { if (G.soort[h] !== 1 || G.sloop[h]) continue; const d = L1[h] - L0[h], w = d >= MERKBAAR && L1[h] >= TELT ? 'meer' : d <= -MERKBAAR && L0[h] >= TELT ? 'minder' : null; if (!w) continue; const n = straat((w === 'meer' ? G.herkomst(t1[h], F.met) : G.herkomst(t0[h], F.zonder))[0][0]), q = S[w].get(n) || { n, L: [], d: 0 }; q.L.push(h); q.d += d; S[w].set(n, q); }
    for (const w in S) S[w] = [...S[w].values()].sort((a, b) => b.L.length - a.L.length); return S;
  }

  // ---- kaart
  function zetKaart() {
    W.toonNiveau(V.kaart === 'niveau'); if (T.tab !== 'geluid' || !nu || T.jaar < 2026) return W.zetGeluid(null);
    G.tapijt(nu.F.zonder, nu.F.met, nu.deel, veld); const b = (l, d, K, j) => { K[j] = Math.max(1, Math.min(255, Math.round((l - 20) * 4))); K[j + 1] = Math.max(0, Math.min(255, Math.round(d * 8 + 128))); };
    for (let c = 0, j = 0; c < naast.length; c++, j += 2) { b(veld[j], veld[j + 1], kaart, j); const h = naast[c]; if (h < 0) huis[j] = huis[j + 1] = 0; else b(nu.L1[h], nu.L1[h] - nu.L0[h], huis, j); } W.zetGeluid(kaart, huis);
  }
  const chip = (k, t) => { const e = maak('span', {}, t); e.style.setProperty('--k', k); return e; };
  function legenda() {
    const K = GELUID[T.stijl === 'avond' ? 'donker' : 'licht']; $('h-schaal').replaceChildren(...(V.kaart === 'niveau' ? K.niveau.map((k, i) => chip(k, ['50 tot 55 dB', '55 tot 60', '60 tot 65', '65 tot 70', 'meer'][i])) : [['Stiller:', K.minder], ['Harder:', K.meer]].map(([t, L]) => maak('em', {}, maak('b', {}, t), ...L.map((k, i) => chip(k, ['1,5 tot 3 dB', '3 tot 5', 'meer'][i]))))));
  }

  // ---- bordjes bij de straten met het grootste verschil, en bij het huis dat je aanklikt
  const borden = Array.from({ length: 6 }, () => { const q = label('', 0, 0, 14, 'db'); q.aan = false; return q; }), huisbord = label('', 0, 0, 14, 'route'); huisbord.aan = false;
  function zetBorden(S) {
    const aan = T.tab === 'geluid' && nu && T.jaar >= 2026 && V.kaart === 'verschil', L = aan ? [...S.meer.slice(0, 4), ...S.minder.slice(0, 3)].filter(q => q.L.length >= 5).sort((a, b) => b.L.length - a.L.length) : [];
    borden.forEach((q, i) => { const s = L[i]; q.aan = !!s; if (!s) return; const x = s.L.map(h => G.x[h]).sort((a, b) => a - b)[s.L.length >> 1], y = s.L.map(h => G.y[h]).sort((a, b) => a - b)[s.L.length >> 1], h = s.L.reduce((a, b) => Math.hypot(G.x[a] - x, G.y[a] - y) < Math.hypot(G.x[b] - x, G.y[b] - y) ? a : b); [q.x, q.y] = [G.x[h], G.y[h]]; q.e.textContent = `${kort(s.n)} ${db(s.d / s.L.length)}`; q.e.className = s.d < 0 ? 'db min' : 'db'; q.b = 0; });
  }

  // ---- wat je aanklikt: een huis (of school of zorggebouw) of een nieuw blok
  const vindHuis = e => { const g = W.prik(e.clientX, e.clientY); return g && G ? naast[Math.floor(g.y / STIP) * SB + Math.floor(g.x / STIP)] ?? -1 : -1; };
  const kaartrij = (t, l) => maak('div', {}, maak('dt', {}, t), maak('dd', {}, `${nl(l)} dB`, maak('small', {}, KLASSEN[klasse(l)][1])));
  function toonKeuze() {
    const aan = !!nu && !!kies && (kies.huis >= 0 || blokken.has(kies.blok)); $('h-huis').hidden = !aan; huisbord.aan = aan && T.tab === 'geluid'; $('h-luister').hidden = !(kies?.huis >= 0); if (!aan) return hoor(null); const j = Math.round(T.jaar), bord = (x, y, t) => { [huisbord.x, huisbord.y] = [x, y]; if (huisbord.e.textContent !== t) { huisbord.e.textContent = t; huisbord.b = 0; } };
    if (kies.blok >= 0) { const { hard, zacht, prov, v } = blokken.get(kies.blok), q = W.wijk[kies.blok], stil = zacht <= NORM.gemeente[0]; hoor(null); $('h-huiskop').textContent = `Nieuw blok op bouwveld ${v}`; $('h-huisdl').replaceChildren(kaartrij('Hardste gevel', hard), kaartrij('Stilste gevel', zacht)); bord(q.x, q.y, `${nl(hard)} dB`);
      $('h-huisnoot').textContent = `${prov > NORM.provincie[1] ? `De N207 geeft hier ${nl(prov)} dB. Dat is meer dan de grens van ${NORM.provincie[1]} dB. ` : ''}${hard > STIL ? `Bij meer dan ${STIL} dB wil de gemeente een stille kant aan de woning. ${stil ? 'Die kan hier.' : 'Die is er bij dit blok niet.'}` : hard > NORM.gemeente[0] ? `Dat is meer dan de norm van ${NORM.gemeente[0]} dB, maar minder dan de ${STIL} dB waarbij de gemeente een stille kant wil.` : 'Alle gevels blijven onder de norm voor straten van de gemeente.'} Zo is het in ${j}, met jouw keuzes.`; return; }
    const h = kies.huis, a = nu.L0[h], b = nu.L1[h], d = b - a, H = G.herkomst(nu.t1[h], nu.F.met), S = new Map(); for (const [i, q] of H) S.set(straat(i), (S.get(straat(i)) || 0) + q); const [n, q] = [...S].sort((x, y) => y[1] - x[1])[0], vroeg = G.gevels(G.D['vak.nu'], null)[h];
    $('h-huiskop').textContent = `${['', 'Huis', 'School', 'Zorggebouw'][G.soort[h]]}${n === 'andere straten' ? '' : ` bij ${metDe(n)}`}`; $('h-huisdl').replaceChildren(kaartrij('Nu', vroeg), kaartrij(`In ${j}, zonder de wijk`, a), kaartrij(`In ${j}, met jouw keuzes`, b));
    const e = Math.abs(d); $('h-huisnoot').textContent = `${e < .15 ? 'Jouw keuzes maken hier geen verschil.' : `Door jouw keuzes ${nl(e, 1)} dB ${d > 0 ? 'meer' : 'minder'}. ${e < MERKBAAR ? 'Dat hoor je niet.' : e < 3 ? 'Dat hoor je net.' : e < 6 ? 'Dat is duidelijk te horen.' : 'Dat is een groot verschil.'}`} ${Math.round(q * 100)}% van het geluid komt van ${metDe(n)}. Berekend op de drukste gevel, gemiddeld over dag, avond en nacht.`;
    bord(G.x[h], G.y[h], `${nl(b)} dB${e < .15 ? '' : ` (${db(d)})`}`); hoor(hoort);
  }
  function klik(e) { const q = W.kiesBlok(e.clientX, e.clientY), h = q?.b >= 0 ? -1 : vindHuis(e); kies = q?.b >= 0 ? { blok: q.b } : h >= 0 ? { huis: h } : null; toonKeuze(); if (kies) $('paneel').scrollTo?.({ top: 0, behavior: rust ? 'auto' : 'smooth' }); }
  $('h-huisdicht').onclick = () => { kies = null; toonKeuze(); };
  // wijs een huis aan: het niveau staat bij de muis. Bij een nieuw blok doet het bordje van bouwen.js dat
  bouw.bordje('geluid', v => { const L = v.B.map(b => blokken.get(b.i)?.hard).filter(l => l); return v.hub ? null : L.length ? `Bouwveld ${v.n}: hardste gevel ${nl(Math.max(...L))} dB` : `Bouwveld ${v.n}`; });
  const tip = maak('div', { id: 'h-tip', hidden: true }); $('toneel').append(tip); let wijzer = null;
  $('doek').addEventListener('pointermove', e => { wijzer = T.tab === 'geluid' && nu && e.pointerType !== 'touch' && !e.buttons ? [e.clientX, e.clientY] : null; if (!wijzer) tip.hidden = true; }); $('doek').addEventListener('pointerleave', () => { wijzer = null; tip.hidden = true; });
  W.lus.push(() => { if (!wijzer) return; const [x, y] = wijzer, h = nu && T.tab === 'geluid' && T.jaar >= 2026 && !bouw.wijst ? vindHuis({ clientX: x, clientY: y }) : -1; tip.hidden = h < 0; if (h < 0) return; const d = nu.L1[h] - nu.L0[h], t = `${nl(nu.L1[h])} dB${Math.abs(d) < .15 ? '' : `, ${db(d)}`}`, r = $('toneel').getBoundingClientRect(); if (tip.textContent !== t) tip.textContent = t; tip.style.transform = `translate(${x - r.left + 14}px,${y - r.top - 34}px)`; });

  // ---- luisteren: ruis met auto's die langskomen. Hoe vaak ze komen volgt uit het verkeer, hoe hard het is uit het geluidsniveau. Zo klopt het verschil tussen zonder en met de wijk
  let AC = null, hoort = null, auto = 0, meester, ruis, klank = null; const bezig = new Set(); const pHoor = knoppen('h-hoor', [['uit', 'Uit'], ['zonder', 'Zonder de wijk'], ['met', 'Met jouw keuzes']], k => { hoor(k === 'uit' ? null : k); });
  const auto1 = (L, p, F, R) => { let q = 0; for (const [i, d] of G.herkomst(p, F)) if (d > .08) q += d * R[G.net.indexOf(i)]; return { L, om: 3600 / Math.max(20, q * VERDELING.straat.licht[0]) }; }; // om de hoeveel seconden er overdag een auto langskomt
  function hoor(k) {
    const h = kies?.huis; if (!(h >= 0) || !nu) k = null; const start = k !== hoort; hoort = k; pHoor(k || 'uit');
    if (!k) { clearTimeout(auto); if (AC && start) { meester.gain.setTargetAtTime(0, AC.currentTime, .08); setTimeout(() => hoort || AC.suspend(), 500); } return; }
    if (!AC) { AC = new AudioContext(); meester = new GainNode(AC, { gain: 0 }); meester.connect(AC.destination); const n = AC.sampleRate * 4, b = AC.createBuffer(1, n, AC.sampleRate), x = b.getChannelData(0); let l = 0, m = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l += (w - l) * .03; m += (w - m) * .25; x[i] = l * 2.2 + m * .5; } ruis = b; const s = new AudioBufferSourceNode(AC, { buffer: b, loop: true }), f = new BiquadFilterNode(AC, { type: 'lowpass', frequency: 420 }), g = new GainNode(AC, { gain: .16 }); s.connect(f).connect(g).connect(meester); s.start(); } // het gebrom in de verte
    // rijden er minder auto's, dan klinkt elke auto harder om op hetzelfde niveau uit te komen. De bovengrens geldt voor zonder en met samen
    const z = auto1(nu.L0[h], nu.t0[h], nu.F.zonder, nu.F.zonder), m = auto1(nu.L1[h], nu.t1[h], nu.F.met, nu.F.ritten), q = k === 'met' ? m : z, luid = o => Math.sqrt(o.om / 6); klank = { om: q.om, luid: luid(q) * Math.min(1, 1.6 / Math.max(luid(z), luid(m))) };
    AC.resume(); meester.gain.setTargetAtTime(Math.min(1.4, 10 ** ((q.L - 70) / 20)), AC.currentTime, .06); if (start) { clearTimeout(auto); for (const s of bezig) s.stop(); bezig.clear(); rijd(); }
  }
  function rijd() {
    const t = AC.currentTime + .02, d = 3.2 + Math.random() * 1.6, r = Math.random() < .5 ? .8 : -.8, s = new AudioBufferSourceNode(AC, { buffer: ruis }), f = new BiquadFilterNode(AC, { type: 'bandpass', Q: .45, frequency: 950 }), g = new GainNode(AC, { gain: 0 }), pan = new StereoPannerNode(AC, { pan: -r });
    f.frequency.setValueAtTime(950, t); f.frequency.linearRampToValueAtTime(760, t + d); pan.pan.setValueAtTime(-r, t); pan.pan.linearRampToValueAtTime(r, t + d); g.gain.setValueCurveAtTime(Float32Array.from({ length: 40 }, (_, i) => i && i < 39 ? klank.luid * 1.5 / (1 + ((i / 39 - .5) * 7) ** 2) : 0), t, d);
    s.connect(f).connect(g).connect(pan).connect(meester); s.start(t, Math.random() * 2, d + .1); bezig.add(s); s.onended = () => bezig.delete(s); auto = setTimeout(rijd, (.7 + Math.random() * .6) * klank.om * 1000); // redelijk regelmatig, zodat je het verschil snel hoort
  }

  // ---- paneel
  const pKaart = knoppen('h-kaart', [['verschil', 'Verschil'], ['niveau', 'Hoeveel geluid']], k => { V.kaart = k; toon(); bewaar(); }), pMaat = knoppen('h-maat', [['geen', 'Geen'], ['dertig', '30 km/u'], ['stil', 'Stil asfalt']], k => { V.maat = k; toon(); bewaar(); });
  const rijen = [...RIJEN, [null, false, '', 'Jouw keuze']].map(([k, knip, maat, naam]) => { const L = maak('span', { class: 'n l' }), R = maak('span', { class: 'n r' }), a = maak('i', { class: 'min' }), b = maak('i', { class: 'meer' }), e = maak('button', { type: 'button', onclick: () => { if (k) { V.maat = maat; zetVariant(k, knip); } } }, maak('b', {}, naam), maak('span', { class: 'as' }, maak('span', {}, L, a), maak('span', {}, b, R))); e.hidden = !k; $('h-var').append(e); return { k, knip, maat, naam, e, L, R, a, b, tel: null }; });
  function balken() { const zelf = r => r.k === T.over && r.knip === T.knip && r.maat === V.maat, eigen = rijen.at(-1); eigen.e.hidden = rijen.some(zelf); eigen.tel = eigen.e.hidden ? null : nu.tel; for (const r of rijen) r.e.setAttribute('aria-pressed', zelf(r) || r === eigen); const m = Math.max(60, ...rijen.map(r => r.tel ? Math.max(r.tel.meer, r.tel.minder) : 0)); for (const r of rijen) { if (!r.tel) continue; r.a.style.width = r.tel.minder / m * 50 + '%'; r.b.style.width = r.tel.meer / m * 50 + '%'; r.L.textContent = zo(r.tel.minder); r.R.textContent = zo(r.tel.meer); r.e.setAttribute('aria-label', `${r.naam}: ${zo(r.tel.minder)} woningen merkbaar minder geluid, ${zo(r.tel.meer)} merkbaar meer`); } }
  // scholen en zorggebouwen die merkbaar meer geluid krijgen. Adressen vlak bij elkaar tellen als één gebouw
  function gebouwen() {
    const n = [0, 0, 0, 0], L = []; for (let h = 0; h < G.huizen; h++) if (G.soort[h] > 1 && !G.sloop[h] && nu.L1[h] - nu.L0[h] >= MERKBAAR && nu.L1[h] >= TELT && !L.some(q => G.soort[q] === G.soort[h] && Math.hypot(G.x[q] - G.x[h], G.y[q] - G.y[h]) < 70)) { L.push(h); n[G.soort[h]]++; }
    const t = [n[2] && `${n[2] < 2 ? 'één school' : `${nl(n[2])} scholen`}`, n[3] && `${n[3] < 2 ? 'één zorggebouw' : `${nl(n[3])} zorggebouwen`}`].filter(q => q); return t.length ? `Ook bij ${t.join(' en ')} wordt het merkbaar harder. ` : '';
  }
  function tekst(S) {
    const { meer, minder, norm, drempel } = nu.tel, leeg = nu.niets, j = Math.round(T.jaar), sub = L => en(L.slice(0, 3).filter((q, i) => !i || q.L.length > 4).map(q => `${metDe(q.n)} (${zo(q.L.length)})`));
    $('h-kop').textContent = leeg ? `Zoveel geluid maakt het verkeer in ${j}` : meer && minder ? `${Zo(meer)} ${won(meer)} ${meer === 1 ? 'krijgt' : 'krijgen'} merkbaar meer geluid, ${minder < 20 ? nl(minder) : `zo’n ${zo(minder)}`} merkbaar minder` : minder ? `${Zo(minder)} ${won(minder)} ${minder === 1 ? 'krijgt' : 'krijgen'} merkbaar minder verkeersgeluid` : `${Zo(meer)} ${won(meer)} ${meer < 2 ? 'krijgt' : 'krijgen'} merkbaar meer verkeersgeluid`;
    $('h-tekst').textContent = leeg ? `${T.jaar < START ? 'De wijk staat er nog niet.' : 'Er is geen verschil met de situatie zonder wijk.'} Klik op een huis om te zien hoeveel geluid er op de gevel komt en van welke straat.` : `${meer ? `Harder wordt het vooral bij ${sub(S.meer)}. ` : ''}${minder ? `Stiller wordt het vooral bij ${sub(S.minder)}. ` : ''}${gebouwen()}Merkbaar is 1,5 dB of meer: zoveel scheelt het als er ruim 40% meer auto’s rijden. Vanaf die grens moet een gemeente volgens de wet kijken of er iets aan te doen is.`;
    const rij = (t, a, s) => maak('div', {}, maak('dt', {}, t, maak('small', {}, s)), maak('dd', {}, leeg ? zo(a[0]) : `${zo(a[0])} → ${zo(a[1])}`)); $('h-cijfers').replaceChildren(rij(`Boven ${NORM.gemeente[0]} dB`, norm, 'de norm voor nieuwe woningen langs straten van de gemeente'), rij(`Boven ${PLANDREMPEL} dB`, drempel, 'hier vraagt het Actieplan geluid van de gemeente extra aandacht voor'));
    // de gevels van de nieuwe blokken die er al staan, zonder de parkeerhubs
    const Q = G.blokken(nu.F.met), B = G.D['blok.b'], X = G.D['blok.x'], Y = G.D['blok.y'], n = [0, 0, 0, 0]; let top = 0; blokken.clear();
    for (let i = 0; i < B.length; i++) {
      const v = P.blokken[B[i]], b = W.wijk[B[i]], veld = bouw.O.veld(v.v); if (veld.hub || bouw.isPark(veld) || nu.deel[v.k] * (P.kamers[v.k].won + 8) < b.cum + b.w) continue; const g = Q.gemeente[i], p = Q.provincie[i], t = dB(10 ** (g / 10) + 10 ** (p / 10));
      n[0]++; if (g > NORM.gemeente[0] || p > NORM.provincie[0]) n[1]++; if (t > STIL) n[2]++; if (g > NORM.gemeente[1] || p > NORM.provincie[1]) n[3]++; top = Math.max(top, t); const q = blokken.get(B[i]) || { v: v.v, hard: 0, prov: 0, plek: new Map() }, k = X[i] * 65536 + Y[i]; q.hard = Math.max(q.hard, t); q.prov = Math.max(q.prov, p); q.plek.set(k, Math.max(t, q.plek.get(k) || 0)); blokken.set(B[i], q);
    }
    for (const q of blokken.values()) q.zacht = Math.min(...q.plek.values());
    const pc = v => { const q = v / n[0] * 100; return v && q < 1 ? 'minder dan 1%' : `${nl(q)}%`; }, r2 = (t, v, s) => maak('div', {}, maak('dt', {}, t, maak('small', {}, s)), maak('dd', {}, pc(v))); $('h-nieuw').textContent = n[0] ? `De hardste gevel in de nieuwe wijk krijgt ${nl(top)} dB.` : `In ${j} staan er nog geen nieuwe blokken.`;
    $('h-nieuwdl').replaceChildren(...(n[0] ? [r2('Gevels boven de norm', n[1], `${NORM.gemeente[0]} dB van straten van de gemeente of ${NORM.provincie[0]} dB van de N207. Bouwen mag dan alleen als het niet stiller kan en het binnen stil genoeg is`), r2(`Gevels boven ${STIL} dB`, n[2], 'hier wil de gemeente ook een stille kant aan de woning'), r2('Gevels boven de grens', n[3], `${NORM.gemeente[1]} dB van de gemeente of ${NORM.provincie[1]} dB van de N207. Hier is een scherm, een dichte gevel of een andere functie nodig`)] : []));
    lucht();
  }
  // ---- lucht: wat het verkeer in de straat zelf bijdraagt aan stikstofdioxide bij de dichtste huizen
  function lucht() {
    const d = G.D['vak.d'], S = new Map(), jaar = Math.max(2025, Math.min(2030, T.jaar)), f = (q, i) => no2(bijdrage({ ritten: q * .93, vracht: G.prov[i] ? [.055, .013] : [.011, .0065], jaar, afstand: d[i] / 4 }).nox); G.id.forEach((v, i) => { if (!d[i]) return; const a = f(nu.F.zonder[i], i), b = f(nu.F.ritten[i], i), n = straat(G.net[i]), q = S.get(n); if (n && (!q || Math.abs(b - a) > Math.abs(q[1]))) S.set(n, [b, b - a]); });
    const L = [...S].filter(q => Math.abs(q[1][1]) >= .05).sort((a, b) => Math.abs(b[1][1]) - Math.abs(a[1][1])).slice(0, 4), m = L.length ? Math.max(...L.map(q => q[1][1])) : 0;
    $('h-lucht').replaceChildren(...L.map(([n, [, v]]) => { const i = maak('i', { class: v < 0 ? 'min' : 'meer' }); i.style.width = Math.min(1, Math.abs(v) / NIBM) * 100 + '%'; return maak('div', {}, maak('span', {}, n), maak('span', { class: 'baan' }, i), maak('b', {}, `${v < 0 ? '−' : '+'}${nl(Math.abs(v), 1)}`)); })); $('h-lucht').hidden = !L.length;
    $('h-luchtkop').textContent = nu.niets || !L.length ? 'De lucht: geen verschil' : m < NIBM ? 'De lucht: weinig verschil' : 'De lucht: merkbaar verschil';
    $('h-luchtuit').textContent = `${L.length ? 'Extra stikstofdioxide bij de dichtste huizen, in microgram per kubieke meter. ' : ''}In 2030 is het bij de meeste huizen in Waddinxveen 10 tot 15, voor het grootste deel van verder weg. De Europese grens is dan 20, de Wereldgezondheidsorganisatie adviseert 10.${L.length ? ` ${m <= NIBM ? `De balk is vol bij 1,2. Tot daar noemt de wet de bijdrage van een plan klein.` : 'Boven 1,2 noemt de wet de bijdrage van een plan niet meer klein.'}` : ''}`;
  }

  function toon() {
    const aan = T.tab === 'geluid'; $('legenda-geluid').hidden = !aan; clearTimeout(wacht); if (!aan) { W.zetGeluid(null); for (const q of [...borden, huisbord]) q.aan = false; if (hoort) hoor(null); tip.hidden = true; return; }
    pKaart(V.kaart); pMaat(V.maat); legenda(); $('h-maatuit').textContent = MAATTEKST[V.maat];
    if (!G) { $('p-geluid').classList.add('laadt'); $('h-kop').textContent = 'Het geluid wordt uitgepakt'; if (!hangt) { hangt = true; haal().then(() => { hangt = false; $('p-geluid').classList.remove('laadt'); toon(); }, e => { console.error(e); hangt = false; $('h-kop').textContent = 'De geluidskaart kon niet laden'; $('h-tekst').textContent = 'Open het tabblad opnieuw om het nog eens te proberen.'; }); } return; }
    if (!uitk()) return; const vroeg = T.jaar < 2026; $('p-geluid').classList.toggle('leeg', vroeg); if (vroeg) { nu = null; $('h-kop').textContent = 'Het geluid is berekend vanaf 2026'; $('h-tekst').textContent = 'Schuif de tijdlijn naar 2026 of later.'; zetKaart(); zetBorden({}); toonKeuze(); return; }
    nu = som(T.over, T.knip, V.maat); nu.niets = nu.F.met.every((q, i) => Math.abs(q - nu.F.zonder[i]) < 1); const S = perStraat(nu); zetKaart(); tekst(S); zetBorden(S); toonKeuze(); balken();
    const rest = rijen.slice(0, -1), verder = () => { const r = rest.shift(); if (!r) return; r.tel = som(r.k, r.knip, r.maat).tel; balken(); wacht = setTimeout(verder, 15); }; wacht = setTimeout(verder, 140);
  }
  // vanaf ver weg is er weinig te zien: dan vliegt de camera naar de straten rond de Noordkade
  const dichtbij = () => { if (W.cam.position.distanceTo(W.oc.target) > 3300) W.vlieg([[1330, 1300, 0], -.62, .84, 2300], rust ? 0 : 1.8); };
  return { toon, klik, dichtbij, tel: (k, knip, maat) => som(k, knip, maat).tel, get G() { return G; }, get nu() { return nu; }, get rijen() { return rijen; }, laad: haal };
}
