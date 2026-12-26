// Het verkeer in heel Waddinxveen bij jouw keuzes: auto's per dag op elke weg, en in de spits per kruispunt. Alleen rekenwerk, los te toetsen met pipeline/toets-kruispunten.mjs.
// De gegevens komen uit data/kruispunten.json (pipeline/kruispakket.mjs): het verkeer nu en vanaf 2030, met en zonder de Bentwoudlaan, en wat elk bouwplan en elke variant daaraan verandert.
import { Bochten, beoordeel } from './kruispunten.js';
import { AANNAMES, BRUG_NU } from './verkeer.js';

export const OPEN = 2030; // eind 2029 moeten de Bentwoudlaan en de Verlengde Beethovenlaan klaar zijn
// Kruispunten vlak naast een brug die opengaat: welke tak over de brug gaat. Is die brug een deel van het uur open, dan moet hetzelfde verkeer in de rest van dat uur over het kruispunt.
// De Coenecoopbrug: 12 keer per dag open, gemiddeld 5,7 minuten (brugopeningen in 2026). In de spits rekent de maquette ook daar met één keer per uur
const BRUGTAK = { hefbrug: 3, kouwehoek: 1, goudsepoort: 1 }, COENECOOP = 5.7 / 60;
export const deelKlaar = (p, jaar) => Math.max(0, Math.min(1, (jaar - p.van) / (p.tot - p.van)));

export class Stromen {
  constructor(P, net) {
    this.P = P; this.K = P.K; this.net = net; this.bocht = new Bochten(net, P.K); this.n = P.vak.length; this.m = this.bocht.n; this.ix = new Map(P.vak.map((v, i) => [v, i])); this.brug = this.ix.get(net.brug); this.memo = new Map();
  }
  van(k) { return { F: Float32Array.from(this.P.F[k], q => q * 10), S: this.P.spits[k].map(X => Float32Array.from(X)) }; }
  // telt een verschil op, keer f. d: { F, S } in volle reeksen
  op(A, d, f = 1, maal = 1) { d.F.forEach((q, i) => A.F[i] += q * f * maal); A.S.forEach((X, t) => d.S[t].forEach((q, i) => X[i] += q * f)); }
  // wat een bouwplan of een groep adressen aan verkeer brengt. L: [{ knoop, woon, werk }]. Het net moet al in de goede stand staan
  bron(L, mijden) { const F = this.net.verdeel(L.map(q => ({ knoop: q.knoop, ritten: q.woon + q.werk })), mijden).F; return { F: Float32Array.from(this.P.vak, v => F[v]), S: this.bocht.tel(L, mijden) }; }
  plan(p, weg) { const k = p.id + weg; if (!this.memo.has(k)) { const [F, ...S] = p[weg ? 'nieuw' : 'oud'], vol = (L, n) => { const A = new Float32Array(n); for (let i = 0; i < L.length; i += 2) A[L[i]] = L[i + 1]; return A; }; this.memo.set(k, { F: vol(F, this.n), S: S.map(X => vol(X, this.m)) }); } return this.memo.get(k); }
  // jaar; weg: ligt de Bentwoudlaan er; uit: bouwplannen die niet doorgaan; variant: sleutels uit P.var (een brug, tunnel of knip, of iets op de Brugweg)
  // wijk: wat de Noordkade brengt, als { F, S }. eigen: eigen plannen, [{ F, S }]. brug: hoeveel auto's per dag er over de hefbrug rijden als alle plannen doorgaan en de Bentwoudlaan er ligt (dat rekent het tabblad Verkeer uit)
  // dicht: de hefbrug is maanden dicht. Wie eroverheen zou rijden, neemt dan de snelste weg zonder die brug (P.dicht, uit straten.mjs). open: welk deel van de spits de hefbrug openstaat voor schepen
  stand({ jaar, weg = true, uit = new Set(), variant = [], wijk = null, eigen = [], brug = null, dicht = false, open = AANNAMES.dicht / AANNAMES.tussen }) {
    const later = jaar >= OPEN, straks = later && weg, basis = !later ? 'nu' : weg ? 'straks' : 'zonder', A = this.van(basis), L = this.P.plannen.map(p => [this.plan(p, straks), deelKlaar(p, jaar), uit.has(p.id)]);
    for (const [p, d] of L) { const f = later ? d - 1 : d; if (f) this.op(A, p, f); } // de prognose voor later bevat al woningbouw: wat er dan nog niet staat, gaat eraf
    let oever = 0, polder = 0; for (const k of variant) { const v = this.P.var[k]; if (!v) continue; this.op(A, { F: v.F, S: v.spits }, 1, 10); oever ||= v.oever || 0; polder ||= v.weg || 0; } if (wijk) this.op(A, wijk);
    if (brug !== null) { const k = this.P.kies.hefbrug[basis], f = (brug + (basis === 'zonder' ? this.P.F.zonder[this.brug] * 10 - BRUG_NU : 0) - A.F[this.brug]) / (k.F[this.brug] * 10); this.op(A, { F: k.F, S: k.spits }, f, 10); } // al het verkeer dat over de brug gaat groeit of krimpt mee, op de hele route
    for (const [p, d, niet] of L) if (niet && d) this.op(A, p, -d); for (const p of eigen) this.op(A, p);
    if (dicht) { const d = this.P.dicht[basis]; this.op(A, { F: d.F, S: d.spits }, A.F[this.brug] / (this.P.F[basis][this.brug] * 10), 10); A.F[this.brug] = 0; }
    for (const X of [A.F, ...A.S]) for (let i = 0; i < X.length; i++) if (X[i] < 0) X[i] = 0; return { ...A, straks, later, basis, oever, polder, dicht, open };
  }
  // het oordeel over elk kruispunt in de ochtend (0) of avond (1). null: dat kruispunt ligt er dan nog niet, of (niet) het ligt buiten de kaart en dient alleen om te ijken
  kruispunten(A, t) { return this.K.map((k, j) => k.niet || k.straks && !k.straks.soort && !A.straks ? null : this.kruispunt(A, t, j)); }
  kruispunt(A, t, j) {
    const k = this.K[j], Q = this.bocht.tabel(A.S[t], j), b = BRUGTAK[k.id]; if (b === undefined) return beoordeel(k, Q, A.straks);
    const f = 1 / (1 - (k.id === 'hefbrug' ? A.open ?? 0 : COENECOOP)), r = beoordeel(k, Q.map((R, i) => R.map((q, m) => i === b || m === b ? q * f : q)), A.straks), som = L => L.reduce((a, q) => a + q, 0);
    r.takken.forEach((T, i) => T.q = som(Q[i])); r.q = som(Q.flat()); return r;
  }
  tel(L) { const n = [0, 0, 0]; for (const r of L) if (r) n[r.klasse]++; return n; }
  F(A, vak) { const i = this.ix.get(vak); return i === undefined ? 0 : A.F[i]; }
}
// hoe lang de rij is op een tak: wie wacht er gemiddeld, zeven meter per auto, verdeeld over de rijstroken. In de maquette hooguit 400 meter
export const rij = (tak, stroken) => Math.min(400, tak.q * Math.min(tak.wacht, 600) / 3600 * 7 / Math.max(1, stroken));
