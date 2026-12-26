// Geluid van wegverkeer volgens de officiële rekenmethode (Omgevingsregeling bijlage IVe, eerder het Reken- en meetvoorschrift geluid 2012, standaardrekenmethode 2).
// Hier staat wat een voertuig aan geluid maakt en hoe je bijdragen optelt; hoe het geluid zich verspreidt, staat in pipeline/geluid.mjs. Alles is los te toetsen (pipeline/toets-geluid.mjs).

// Emissie per octaafband (63 Hz tot 8 kHz): alfa + beta · lg(v / v0), per voertuigsoort
export const VOERTUIG = {
  licht: { v0: 80, a: [69.8, 80.1, 86.6, 94.5, 103.3, 98.5, 89.5, 77.7], b: [15.2, 27.6, 23.1, 29.1, 40.4, 40.1, 37.0, 34.8] },
  middel: { v0: 70, a: [77.9, 87.1, 94.6, 103.8, 105.3, 99.1, 92.9, 83.9], b: [19.7, 26.6, 32.2, 44.1, 42.9, 35.9, 29.8, 29.3] },
  zwaar: { v0: 70, a: [79.3, 89.1, 96.3, 105.9, 107.6, 100.6, 94.3, 84.6], b: [10.8, 18.1, 24.3, 33.0, 36.1, 28.0, 20.2, 17.8] },
};
// Wegdek ten opzichte van gewoon asfalt: sigma + tau · lg(v / v0). [licht, middel en zwaar]
const NUL = [0, 0, 0, 0, 0, 0, 0, 0], KEPER = [8.3, 8.7, 7.8, 5.0, 3.0, -0.7, 0.8, 1.8];
export const WEGDEK = {
  asfalt: [[NUL, 0], [NUL, 0]],
  klinkers: [[KEPER, 2.5], [KEPER, 2.5]],                                       // elementenverharding in keperverband
  stil: [[[3.6, 0.4, -2.7, -2.0, -5.2, -5.4, -2.7, -2.5], -9.8], [[0.7, -0.1, -0.4, -1.4, -2.7, -2.7, -1.7, -1.9], -8.5]], // dunne geluidreducerende deklaag type B, vanaf 40 km/u: het gemiddelde over de jaren dat het er ligt. De tabel die sinds 1 januari 2024 geldt (Staatscourant 2023, 35239)
  mengsel: [[[-2.0, -2.5, -1.7, -0.6, -3.2, -3.9, -4.5, -4.8], -4], [[-2.7, -2.4, -1.8, -2.0, -3.1, -3.5, -3.1, -4.4], 1.4]], // SMA-NL8 G+, het 'Gelders Mengsel' dat de provincie bij de Bentwoudlaan wil gebruiken, 50 tot 80 km/u (RIVM, wegdekcorrecties van 23 juli 2024, nummer 26)
};
// Hoe het verkeer over de dag is verdeeld en hoeveel vrachtwagens erbij zijn: deel van het etmaal per uur overdag (7-19), 's avonds (19-23) en 's nachts (23-7).
// Uit het verkeersmodel van de provincie (RVMH 3.1, akoestisch onderzoek N207-Zuid 2022): wegvak 73 (straat), 70 (doorgaande weg) en 60 (provinciale weg)
export const VERDELING = {
  straat: { licht: [.06882, .02556, .00684], middel: [.000775, .00032, .000065], zwaar: [.00045, .00019, .000065] },
  hoofdweg: { licht: [.06109, .03515, .009414], middel: [.00226, .000665, .000387], zwaar: [.001245, .000375, .000218] },
  provincie: { licht: [.05896, .03381, .00903], middel: [.00479, .00147, .00079], zwaar: [.001065, .000317, .000184] },
};
const LDEN = ([d, a, n]) => (12 * d + 4 * 10 ** .5 * a + 80 * n) / 24;          // 's avonds telt een auto ruim drie keer, 's nachts tien keer
// geluidsenergie per octaafband van één voertuig per etmaal, meegewogen voor Lden
export function emissie(v, dek = 'asfalt', soort = 'hoofdweg') {
  const E = new Float64Array(8), D = WEGDEK[v < 40 && dek === 'stil' ? 'asfalt' : dek];
  for (const k in VOERTUIG) { const { v0, a, b } = VOERTUIG[k], [s, t] = D[k === 'licht' ? 0 : 1], l = Math.log10(v / v0), w = LDEN(VERDELING[soort][k]); for (let i = 0; i < 8; i++) E[i] += w * 10 ** ((a[i] + (b[i] + t) * l + s[i]) / 10) / v; }
  return E;
}
const som = E => E.reduce((s, e) => s + e, 0);
// Hoe hard één voertuig klinkt terwijl het voorbijrijdt: dB op 1 meter afstand, met een harde bodem en niets ertussen. Volgt uit de emissie: over een hele passage is de energie even groot als die van één auto per uur
export function voorbij(k, v, dek = 'asfalt') { const { v0, a, b } = VOERTUIG[k], [s, t] = WEGDEK[v < 40 && dek === 'stil' ? 'asfalt' : dek][k === 'licht' ? 0 : 1], l = Math.log10(v / v0); let e = 0; for (let i = 0; i < 8; i++) e += 10 ** ((a[i] + (b[i] + t) * l + s[i]) / 10) / v; return 10 * Math.log10(3600 * e * 180 * 10 ** -5.86 * v / 3.6 / Math.PI); }
export const verschil = (a, b) => 10 * Math.log10(som(emissie(...a)) / som(emissie(...b))); // dB tussen twee situaties, vlak bij de weg
export const dB = e => 10 * Math.log10(Math.max(e, 1e-9));

export const WEEKDAG = .93;             // een gemiddelde dag van de week ten opzichte van een werkdag (RVMH 5.0, 2025). De wet rekent met de gemiddelde dag
export const MERKBAAR = 1.5;            // dB: vanaf dit verschil telt een toename mee volgens het Besluit kwaliteit leefomgeving (artikel 3.28)
export const NORM = { gemeente: [53, 70], provincie: [50, 60] }; // standaardwaarde en grenswaarde voor nieuwe woningen, Lden op de gevel (Bkl)
export const PLANDREMPEL = 60;          // Actieplan geluid Waddinxveen 2024-2029
// Kwaliteit van de leefomgeving bij wegverkeer (Actieplan geluid Waddinxveen 2024-2029): bovengrens in dB en naam
export const KLASSEN = [[50, 'goed'], [55, 'redelijk'], [60, 'matig'], [65, 'tamelijk slecht'], [70, 'slecht'], [Infinity, 'zeer slecht']], klasse = l => KLASSEN.findIndex(([g]) => l < g);
export const TELT = 50;                // onder 50 dB is het geluid volgens het Actieplan goed: daar tellen we geen toename of afname
export const MAAT = { geen: 'Geen', dertig: '30 km/u', stil: 'Stil asfalt' };
export const ECHT30 = 35;              // km/u waarmee ik een doorgaande weg reken waar je 30 mag (AANNAME: niet iedereen houdt zich eraan). Het verkeersmodel van de provincie neemt voor Waddinxveen ook 35 (RVMH 5.0, onderzoek van 1 juli 2026, noot 4)

// ---- rekenen met data/geluid.json. Daar staat per gevelpunt, per vak van 10 meter en per nieuw blok hoeveel geluid één voertuig op elk wegvak er brengt. Hier komt het verkeer erbij
const TYPE = { Uint8: Uint8Array, Uint16: Uint16Array, Float32: Float32Array }, BREED = 500, HOOG = 520, CB = 250, CH = 260;
export class Geluid {
  // helling: het nummer van de westelijke helling als er een tunnel bij de hefbrug ligt (zie geluid.py). Daar rijdt hetzelfde verkeer als over de brug
  constructor(inhoud, buf, brug, helling) {
    const D = this.D = Object.fromEntries(Object.entries(inhoud).map(([k, [t, o, n]]) => [k, new TYPE[t](buf, o, n)])), macht = Float32Array.from({ length: 256 }, (_, b) => 10 ** ((b / 4 - 32) / 10) * WEEKDAG);
    const groep = n => { const N = D[n + '.n'], beg = new Uint32Array(N.length + 1); N.forEach((q, i) => beg[i + 1] = beg[i] + q); return { n: N.length, beg, v: D[n + '.v'], a: Float32Array.from(D[n + '.a'], b => macht[b]) }; }, op = L => { let s = 0; return Int32Array.from(L, (d, i) => s = i ? s + d : d); };
    this.id = D['vak.id']; this.n = this.id.length; this.net = Int32Array.from(this.id, i => i === helling ? brug : i); this.prov = D['vak.prov']; for (const g of ['voor', 'na', 'blok', 'tap', 'tapna']) this[g] = groep(g);
    this.naVan = new Int32Array(this.voor.n).fill(-1); op(D['na.i']).forEach((p, k) => this.naVan[p] = k);        // gevelpunt -> plek in 'na', de situatie met de nieuwe blokken
    const H = D['huis.n'], hb = this.hb = new Uint32Array(H.length + 1); H.forEach((q, i) => hb[i + 1] = hb[i] + q); this.huizen = H.length; this.x = Float32Array.from(D['huis.x'], q => q / 10); this.y = Float32Array.from(D['huis.y'], q => q / 10); this.soort = D['huis.s'].map(q => q & 3); this.sloop = D['huis.s'].map(q => q >> 2);
    this.taVan = new Int32Array(CB * CH).fill(-1); op(D['tapna.i']).forEach((c, k) => this.taVan[c] = k);
    // het fijne tapijt: niveau bij het verkeer vanaf 2030, zonder en met de nieuwe blokken
    let v = 0; this.fijn = Float32Array.from(D['kaart.db'], d => 20 + (v = v + d & 255) / 4); this.fijnNa = Float32Array.from(D['kaart.na'], (d, i) => this.fijn[i] + (d - 128) / 4); this.anders = Uint8Array.from(D['kaart.na'], d => d === 128 ? 0 : 1);
    // vakken zonder eigen uitkomst (midden in een gebouw) lezen van hun dichtste buur
    const bij = this.bij = new Int32Array(CB * CH).fill(-1); let r = []; for (let c = 0; c < bij.length; c++) if (this.tap.beg[c + 1] > this.tap.beg[c]) { bij[c] = c; r.push(c); } while (r.length) { const w = []; for (const c of r) for (const [d, ok] of [[1, c % CB < CB - 1], [-1, c % CB > 0], [CB, true], [-CB, true]]) { const q = c + d; if (ok && q >= 0 && q < bij.length && bij[q] < 0) { bij[q] = bij[c]; w.push(q); } } r = w; }
    this.ref = this.energie(this.tap, D['vak.ref']); this.refNa = this.energie(this.tapna, D['vak.refna']);
  }
  energie({ n, beg, v, a }, Q, ok) { const E = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = beg[i]; k < beg[i + 1]; k++) if (!ok || ok[v[k]]) s += a[k] * Q[v[k]]; E[i] = s; } return E; }
  // verkeer per wegvak, zonder en met het plan. straks: het net vanaf 2030; g: groei van het overige verkeer; nieuw en weg: ritten van de wijk en van bedrijven die vertrekken; S: huidig verkeer dat anders rijdt, [[vak, ritten], ...]
  // stil: wegvakken die in een tunnel liggen; maat: 'geen', 'dertig' (30 km/u) of 'stil' (stil asfalt). ritten: het echte aantal, zonder en met tellen het geluid mee (een auto van een bewoner is stiller dan het gemiddelde verkeer, waar ook vrachtwagens bij zitten)
  verkeer({ straks, g = 1, nieuw, weg, S = [], stil = [], maat = 'geen' }) {
    const b = this.D[straks ? 'vak.straks' : 'vak.nu'], zonder = Float32Array.from(b, q => q * g), met = zonder.slice(), ritten = zonder.slice(), wijk = this.D['vak.wijk'], M = this.D['vak.' + maat], V = new Map(S);
    for (let j = 0; j < this.n; j++) { const i = this.net[j], n = nieuw?.[i] || 0, d = (V.get(i) || 0) * g - (weg?.[i] || 0); if (stil.includes(this.id[j])) { met[j] = ritten[j] = 0; continue; } ritten[j] = Math.max(0, zonder[j] + n + d); met[j] = Math.max(0, zonder[j] + n * wijk[j] + d) * (M ? M[j] : 1); } return { zonder, met, ritten };
  }
  // geluid op de drukste gevel van elke woning, in dB. deel: hoe ver elk deelgebied af is (0 tot 1), voor de nieuwe blokken die geluid tegenhouden of oude hallen die dat niet meer doen
  gevels(Q, deel) {
    const E = this.energie(this.voor, Q), N = deel && this.energie(this.na, Q), P = this.D['huis.p'], K = this.D['huis.k'], L = new Float32Array(this.huizen), G = this.top = new Int32Array(this.huizen);
    for (let h = 0; h < this.huizen; h++) { const b = deel ? deel[K[h]] : 0; let m = 0; for (let k = this.hb[h]; k < this.hb[h + 1]; k++) { const p = P[k], n = b && this.naVan[p] >= 0 ? E[p] * (1 - b) + N[this.naVan[p]] * b : E[p]; if (n > m) { m = n; G[h] = p; } } L[h] = dB(m); } return L;
  }
  // welke wegen het geluid op een gevelpunt brengen: [[vak in het net, deel], ...]
  herkomst(p, Q) { const { beg, v, a } = this.voor, L = []; let s = 0; for (let k = beg[p]; k < beg[p + 1]; k++) { const e = a[k] * Q[v[k]]; s += e; L.push([this.net[v[k]], e]); } return L.map(([i, e]) => [i, e / s]).sort((a, b) => b[1] - a[1]); }
  // hoeveel woningen er merkbaar meer of minder geluid krijgen
  tel(L0, L1) { const R = { meer: 0, minder: 0, norm: [0, 0], drempel: [0, 0], klas: [KLASSEN.map(() => 0), KLASSEN.map(() => 0)], n: 0 }; for (let h = 0; h < this.huizen; h++) { if (this.soort[h] !== 1 || this.sloop[h]) continue; const a = L0[h], b = L1[h], d = b - a; R.n++; if (d >= MERKBAAR && b >= TELT) R.meer++; if (d <= -MERKBAAR && a >= TELT) R.minder++; [a, b].forEach((l, i) => { if (l > NORM.gemeente[0]) R.norm[i]++; if (l > PLANDREMPEL) R.drempel[i]++; R.klas[i][klasse(l)]++; }); } return R; }
  // het tapijt van 5 bij 5 meter: per vak het niveau met het plan en het verschil met zonder. uit: Float32Array van 2 x 260.000
  tapijt(Q0, Q1, deel, uit) {
    const A = this.energie(this.tap, Q0), B = this.energie(this.tap, Q1), C = this.energie(this.tapna, Q1), K = this.D['tap.k'], N = CB * CH, a = new Float32Array(N), b = new Float32Array(N), c = new Float32Array(N), w = new Float32Array(N), l = q => 4.342945 * Math.log(q); // 10 lg
    for (let i = 0; i < N; i++) { const q = this.bij[i], e = this.ref[q] + 1e-9, t = this.taVan[q]; a[i] = l((A[q] + 1e-9) / e); b[i] = l((B[q] + 1e-9) / e); c[i] = t >= 0 ? l((C[t] + 1e-9) / (this.refNa[t] + 1e-9)) : b[i]; w[i] = deel[K[i]]; }
    for (let y = 0, i = 0; y < HOOG; y++) { const v = Math.max(0, Math.min(CH - 1.001, y / 2 - .25)), j = v | 0, fy = v - j; for (let x = 0; x < BREED; x++, i++) { const u = Math.max(0, Math.min(CB - 1.001, x / 2 - .25)), k = j * CB + (u | 0), fx = u - (u | 0), p = (1 - fx) * (1 - fy), q = fx * (1 - fy), r = (1 - fx) * fy, s = fx * fy, z = F => F[k] * p + F[k + 1] * q + F[k + CB] * r + F[k + CB + 1] * s, g = z(w), f = this.fijn[i], met = f + z(b), m = g > .001 ? met * (1 - g) + (this.fijnNa[i] + z(c)) * g : met; uit[2 * i] = m; uit[2 * i + 1] = m - f - z(a); } }
    return uit;
  }
  // gevels van de nieuwe blokken: per punt en hoogte het geluid van wegen van de gemeente en van de provincie, in dB
  blokken(Q) { const g = this.prov.map(q => 1 - q); return { gemeente: this.energie(this.blok, Q, g).map(dB), provincie: this.energie(this.blok, Q, this.prov).map(dB) }; }
}
