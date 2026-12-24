// Loopafstanden over een rooster van 2,5 bij 2,5 meter (data/lopen.json, uit pipeline/lopen.py). Rekenwerk zonder beeld.
// Elk vak is één byte: nu + 3 × straks + 9 × deelgebied + 54 × park. Nu en straks: 0 land, 1 water, 2 hier kun je lopen. 'Straks' geldt zodra er in dat deelgebied (1 tot 5) gebouwd is. Park: 1 je staat naast een park, 2 pas als het deelgebied er is. Daarna twee kaarten met vakken van 10 meter: m2 openbaar groen nu, en straks in de Noordkade.
export const VAK = 2.5, BREED = 1000, HOOG = 1040, N = BREED * HOOG;
export const GB = 250, GH = 260;       // de kaarten van 10 meter
export const METER = 80;               // meter lopen per minuut (4,8 km per uur)
const RECHT = 5, SCHUIN = 7, VER = 65535, MAAT = VAK / RECHT; // meter per stap. Schuin is 7 stappen, bijna de echte 7,07

export const vakVan = (x, y) => Math.max(0, Math.min(HOOG - 1, Math.floor(y / VAK))) * BREED + Math.max(0, Math.min(BREED - 1, Math.floor(x / VAK)));
const BUREN = [1, -1, BREED, -BREED, BREED + 1, BREED - 1, 1 - BREED, -BREED - 1];

export class Lopen {
  constructor(buf) { this.v = new Uint8Array(buf, 0, N); this.g0 = new Uint8Array(buf, N, GB * GH); this.g1 = new Uint8Array(buf, N + GB * GH, GB * GH); this.standen = new Map(); }
  // hoe het terrein erbij ligt als in deze deelgebieden gebouwd is (klaar: per deelgebied waar of niet waar)
  // dicht: per vak het dichtstbijzijnde vak waar je kunt lopen, ver: hoeveel stappen dat is
  stand(klaar) {
    const s = klaar.reduce((t, k, i) => t | (k ? 1 << i : 0), 0); if (this.standen.has(s)) return this.standen.get(s);
    const soort = new Uint8Array(N), dicht = new Int32Array(N).fill(-1), ver = new Uint8Array(N), park = []; let rij = [];
    for (let i = 0; i < N; i++) { const v = this.v[i] % 54, g = Math.floor(v / 9), k = g && s >> g - 1 & 1 ? Math.floor(v % 9 / 3) : v % 3, x = i % BREED; soort[i] = !x || x === BREED - 1 || i < BREED || i >= N - BREED ? Math.min(k, 1) : k; } // de rand is dicht, dan loopt niemand van de maquette af
    const gezien = new Uint8Array(N); for (let i = 0; i < N; i++) if (soort[i] === 2 && !gezien[i]) { const r = [i]; gezien[i] = 1; for (let k = 0; k < r.length; k++) for (const o of BUREN) { const q = r[k] + o; if (soort[q] === 2 && !gezien[q]) { gezien[q] = 1; r.push(q); } } if (r.length > rij.length) rij = r; }
    for (let i = 0; i < N; i++) if (soort[i] === 2) soort[i] = 0; // stukken die nergens op aansluiten tellen niet mee, zoals een dichte binnentuin
    for (const i of rij) { soort[i] = 2; dicht[i] = i; const b = this.v[i]; if (b >= 108 ? s >> Math.floor(b % 54 / 9) - 1 & 1 : b >= 54) park.push(i); }
    for (let d = 1; d < 25 && rij.length; d++) { const n = []; for (const i of rij) for (let j = 0; j < 4; j++) { const q = i + BUREN[j]; if (q < 0 || q >= N || dicht[q] >= 0 || soort[q] === 1) continue; dicht[q] = dicht[i]; ver[q] = d; n.push(q); } rij = n; }
    const uit = { soort, dicht, ver, park, s }; this.standen.set(s, uit); return uit;
  }
  // stappen vanaf alle bronnen samen. bronnen: [[vak, meters vooraf], ...]. tot: niet verder dan zoveel meter
  veld(st, bronnen, tot = Infinity) {
    const eind = tot / MAAT;
    const D = new Uint16Array(N).fill(VER), { soort } = st, E = Array.from({ length: 8 }, () => []), laat = bronnen.map(([i, d = 0]) => [st.dicht[i], Math.round(d / MAAT) + (st.ver[i] || 0) * RECHT]).filter(q => q[0] >= 0).sort((a, b) => a[1] - b[1]); let nog = 0, j = 0;
    for (let d = 0; (nog || j < laat.length) && d <= eind; d++) { if (!nog && laat[j][1] > d) d = laat[j][1]; const e = E[d & 7]; while (j < laat.length && laat[j][1] <= d) { const i = laat[j++][0]; if (D[i] > d) { D[i] = d; e.push(i); nog++; } }
      for (let k = 0; k < e.length; k++) { const i = e[k]; nog--; if (D[i] !== d) continue;
        for (let b = 0; b < 4; b++) { const q = i + BUREN[b]; if (soort[q] === 2 && d + RECHT < D[q]) { D[q] = d + RECHT; E[d + RECHT & 7].push(q); nog++; } }
        for (let b = 4; b < 8; b++) { const q = i + BUREN[b]; if (soort[q] !== 2 || d + SCHUIN >= D[q]) continue; const op = b < 6 ? BREED : -BREED, op2 = q - i - op; if (soort[i + op] === 1 && soort[i + op2] === 1) continue; D[q] = d + SCHUIN; E[d + SCHUIN & 7].push(q); nog++; } }
      e.length = 0; }
    return D;
  }
  // m2 openbaar groen dat je vanaf een vak lopend haalt binnen zoveel meter
  groen(st, vak, tot) {
    const D = this.veld(st, [[vak]], tot), x0 = vak % BREED >> 2, y0 = Math.floor(vak / BREED) >> 2, r = Math.ceil(tot / 10); let som = 0;
    for (let y = Math.max(0, y0 - r); y < Math.min(GH, y0 + r + 1); y++) for (let x = Math.max(0, x0 - r); x < Math.min(GB, x0 + r + 1); x++) { const i = (y * 4 + 2) * BREED + x * 4 + 2, k = Math.floor(this.v[i] % 54 / 9), g = (k && st.s >> k - 1 & 1 ? this.g1 : this.g0)[y * GB + x]; if (g && this.meters(st, D, i) <= tot) som += g; }
    return som;
  }
  // meters lopen van een vak naar de dichtstbijzijnde bron
  meters(st, D, i) { const k = st.dicht[i]; return k < 0 || D[k] === VER ? Infinity : (D[k] + st.ver[i] * RECHT) * MAAT; }
}
// bestemmingen buiten de maquette: je komt binnen langs de rand, na een kwart meer dan de rechte lijn
export function vanBuiten(st, x, y) { const L = [], zie = i => { if (st.soort[i] === 2) L.push([i, Math.hypot(i % BREED * VAK - x, Math.floor(i / BREED) * VAK - y) * 1.25]); }; for (let a = 1; a < BREED - 1; a++) { zie(BREED + a); zie(N - 2 * BREED + a); } for (let b = 2; b < HOOG - 2; b++) { zie(b * BREED + 1); zie(b * BREED + BREED - 2); } return L; }
export const binnenRand = (x, y) => x > 0 && y > 0 && x < BREED * VAK && y < HOOG * VAK;
