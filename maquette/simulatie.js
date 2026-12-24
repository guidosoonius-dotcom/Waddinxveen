// Verkeerssimulatie rond de hefbrug: auto's volgen echte routes over het NWB-net en elkaar (IDM-volgmodel).
// Zichtbare auto's: het huidige brugverkeer in de spits (wit/grijs) en alles van en naar de Noordkade en eigen stukken (rood).
import { AANNAMES } from './verkeer.js';

const V0 = 12.5, A = 2.2, B = 2.2, GAP = 2.2, LEN = 5.3;

export class Simulatie {
  constructor(net, brugX, brugY) {
    this.net = net; this.autos = []; this.t = 0; this.rij = new Map(); this.n = 0; this.fase = null; this.wacht = [0, 0]; this.door = [0, 0]; this.a = { ...AANNAMES };
    this.geo = new Map(); this.bx = brugX; this.by = brugY; this.maakBrugroutes();
  }
  // geometrie van een vak in rijrichting: punten, lengtes, stopstreep
  vak(e, om) {
    const k = e * 2 + (om ? 1 : 0); let g = this.geo.get(k); if (g) return g; const p = this.net.v[e].p; if (!p) return null;
    const P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i], p[i + 1]]); if (om) P.reverse(); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    g = { k, P, L, len: L.at(-1), stop: null, richting: 0, rij: [] };
    if (e === this.net.brug) { let m = 1e9, s = 0; for (let q = 0; q <= g.len; q += .5) { const [x, y] = this.punt(g, q, 0), d = Math.hypot(x - this.bx, y - this.by); if (d < m) { m = d; s = q; } } g.stop = Math.max(1, s - 33); g.midden = s; g.richting = g.P.at(-1)[0] > g.P[0][0] ? 1 : 2; }
    this.geo.set(k, g); return g;
  }
  punt(g, s, opzij = 1.75) { const { P, L } = g; let i = 1; while (i < L.length - 1 && L[i] < s) i++; const u = (s - L[i - 1]) / (L[i] - L[i - 1] || 1), dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.hypot(dx, dy) || 1; return [P[i - 1][0] + dx * u + dy / l * opzij, P[i - 1][1] + dy * u - dx / l * opzij, Math.atan2(dy, dx)]; }
  // knopenpad -> reeks gerichte vakken die binnen de maquette liggen (langste aaneengesloten stuk rond de brug of vanaf de bron)
  route(vakken, start) {
    let k = start; const R = []; for (const e of vakken) { const v = this.net.v[e], om = v.a !== k; k = om ? v.a : v.b; const g = this.vak(e, om); if (g) R.push(g); else if (R.length) { if (R.some(q => q.stop !== null) || R.length > 4) break; R.length = 0; } } return R;
  }
  // huidig verkeer over de brug. De oostkant volgt de herkomst die de provincie met TomTom mat: N207 noord 35%, N207 zuid 45%, Brugweg 10%. De westkant is een schatting
  maakBrugroutes() {
    const n = this.net, W = [['Centrum', 1170, 850, .30], ['Juliana', 1130, 1450, .16], ['Kerkweg', 250, 1050, .20], ['Zuidkade', 1440, 60, .16], ['Noordkade', 1690, 2280, .18]], O = [['noord', 1773, 5166, .39], ['zuid', 3070, -1150, .5], ['Brugweg', 3380, 750, .11]], br = n.v[n.brug], w0 = br.a, o0 = br.b;
    const RW = n.boom(w0, n.in), VW = n.boom(w0, n.uit), RO = n.boom(o0, n.in), VO = n.boom(o0, n.uit); this.brugroutes = [];
    for (const [a, x, y, p] of W) for (const [b, u, v, q] of O) { const i = n.knoopBij(x, y), j = n.knoopBij(u, v);
      const heen = this.route([...n.pad(RW, i), n.brug, ...n.pad(VO, j).reverse()], i), terug = this.route([...n.pad(RO, j), n.brug, ...n.pad(VW, i).reverse()], j);
      if (heen.some(g => g.stop !== null)) this.brugroutes.push({ r: heen, w: p * q / 2, d: 0 }); if (terug.some(g => g.stop !== null)) this.brugroutes.push({ r: terug, w: p * q / 2, d: 1 }); }
  }
  // Een steekproef van de zichtbare routes vanaf één bron: per richting apart voor ritten met en zonder de hefbrug, zodat de drukte op de brug precies klopt. deel is het aandeel in de ritten van die bron
  steekproef(knoop, mijden, N = 24) {
    const n = this.net, sleutel = `sim${knoop}|${mijden}`; if (n.cache.has(sleutel)) return n.cache.get(sleutel);
    const G = [[], [], [], []], Q = [0, 0, 0, 0], M = new Map(); n.ritten({ knoop, ritten: 1 }, mijden, (q, r, z, d, kant) => { const g = r * 2 + (kant >= 0); G[g].push([q, r, z, d, kant]); Q[g] += q; });
    G.forEach((L, g) => { const stap = Q[g] / N; let som = 0, t = stap / 2; if (stap) for (const [q, r, z, d, kant] of L) { som += q; while (som > t) { t += stap; const R = this.route(...n.route(knoop, r, z, d, kant)); if (!R.length) continue; const s = r + ':' + R.map(v => v.k).join(); if (!M.has(s)) M.set(s, { r: R, terug: r, deel: 0 }); M.get(s).deel += stap; } } });
    const uit = [...M.values()]; n.cache.set(sleutel, uit); return uit;
  }
  // vraag instellen: huidig brugverkeer per etmaal + bronnen (Noordkade, eigen stukken)
  zet(brugNu, bronnen, a, mijden = a.mijden) {
    this.a = a; const S = a.spits / 100, d = [a.richting / 50, 2 - a.richting / 50]; this.stroom = this.brugroutes.map(q => ({ r: q.r, q: brugNu * S * q.w * d[q.d] / 3600, nk: false }));
    for (const { knoop, ritten } of bronnen) if (ritten) for (const q of this.steekproef(knoop, mijden)) this.stroom.push({ r: q.r, q: ritten * q.deel * S * d[q.terug] / 3600, nk: true });
    for (const s of this.stroom) s.k = Math.random();
    this.groep = [0, 1, 2].map(i => { const L = this.stroom.filter(s => (s.r.find(g => g.stop !== null)?.richting || 0) === i); return { L, q: L.reduce((t, s) => t + s.q, 0), k: this.groep?.[i].k || 0, bij: this.groep?.[i].bij || 1 }; });
  }
  open() { if (!this.fase) this.fase = { t: 0, duur: this.a.dicht * 60, top: 0 }; }
  stap(dt) {
    this.t += dt; const f = this.fase; let rood = false; if (f) { f.t += dt; rood = f.t < f.duur; const op = 22, h = 46, neer = f.duur - 16 - h; f.boom = Math.min(1, Math.max(0, (f.t - 6) / 9)) * (1 - Math.min(1, Math.max(0, (f.t - f.duur + 10) / 9))); const e = q => q * q * (3 - 2 * q); f.hef = 24 * e(Math.min(1, Math.max(0, (f.t - op) / h))) * (1 - e(Math.min(1, Math.max(0, (f.t - neer) / h)))); if (f.t > f.duur + 1500) this.fase = null; }
    this.rood = rood;
    // per richting over de brug komt er regelmatig een auto bij, met wat toeval: zo telt elke opening ongeveer evenveel wachtenden
    for (const o of this.groep || []) { o.k += o.q * dt; for (const s of o.L) s.k += s.q * dt; if (o.k < o.bij || this.autos.length > 1300) continue; const s = o.L.reduce((a, b) => b.k > a.k ? b : a), g = s.r[0], l = g.rij.at(-1); if (l && l.s <= LEN + 4) { s.k -= .5; continue; }
      const a = { r: s.r, j: 0, s: 0, v: V0 * .8, i: this.n++, nk: s.nk, x: 0, y: 0, z: 0, h: 0 }; g.rij.push(a); this.autos.push(a); s.k--; o.k -= o.bij; o.bij = .5 + Math.random(); }
    const wacht = [0, 0]; let weg = 0; const T = this.volgtijd ?? Math.max(.5, 3600 / this.a.afrij - 1.0); // volgtijd zo gekozen dat de rij met `afrij` voertuigen per uur wegrijdt (zie pipeline/toets-simulatie.mjs)
    for (const a of this.autos) {
      const g = a.r[a.j], ix = g.rij.indexOf(a); let gap = 1e4, vl = V0;
      if (ix > 0) { const l = g.rij[ix - 1]; gap = l.s - a.s - LEN; vl = l.v; }
      else { let d = g.len - a.s; for (let j = a.j + 1; j < a.r.length && d < 90; j++) { const l = a.r[j].rij.at(-1); if (l && l !== a) { gap = d + l.s - LEN; vl = l.v; break; } d += a.r[j].len; } }
      for (let j = a.j, d = -a.s; j < a.r.length && d < 90; d += a.r[j].len, j++) { const q = a.r[j]; if (q.stop === null || this.net.vrij) continue; const ds = d + q.stop; if (ds > -.5 && ds < 90) { if (rood && ds < gap) { gap = Math.max(.1, ds + GAP - .4); vl = 0; } } }
      const ss = GAP + Math.max(0, a.v * T + a.v * (a.v - vl) / (2 * Math.sqrt(A * B))); a.acc = Math.max(-7, A * (1 - (a.v / V0) ** 4 - (ss / Math.max(gap, .1)) ** 2));
    }
    for (const a of this.autos) {
      a.v = Math.max(0, a.v + a.acc * dt); let s1 = a.s + a.v * dt, g = a.r[a.j]; if (g.stop !== null && a.s <= g.stop && s1 > g.stop) this.door[g.richting - 1]++;
      a.s = s1; while (a.s > g.len) { g.rij.splice(g.rij.indexOf(a), 1); a.s -= g.len; if (++a.j >= a.r.length) { a.weg = true; weg++; break; } g = a.r[a.j]; let k = g.rij.length; while (k > 0 && g.rij[k - 1].s < a.s) k--; g.rij.splice(k, 0, a); }
      if (a.weg) continue; if (a.v < 1.6) { for (let j = a.j; j < a.r.length; j++) if (a.r[j].stop !== null) { if (j > a.j || a.s <= a.r[j].stop + 1) wacht[a.r[j].richting - 1]++; break; } }
      const p = this.punt(g, a.s); a.x = p[0]; a.y = p[1]; a.h = p[2]; a.onder = g.k >> 1 === this.net.onder && (!this.net.vrij || Math.abs(a.s - g.midden) < 62); a.z = g.stop !== null && Math.abs(a.s - g.midden) < 27 ? .8 : .35;
    }
    if (weg) this.autos = this.autos.filter(a => !a.weg); this.wacht = wacht;
  }
}
