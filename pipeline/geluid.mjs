// RUW=ruw node pipeline/geluid.mjs gevel, en daarna met tapijt-voor en tapijt-na — rekent per rekenpunt uit hoeveel geluid elk wegvak daar brengt -> RUW/geluid/*.bin (daarna: geluidpak.mjs)
// Standaardrekenmethode 2: vanaf elk punt 180 stralen (om de 2 graden) tot 800 meter. Kruist een straal een weg, dan telt dat stukje weg mee met demping door afstand, lucht, bodem en gebouwen,
// en één weerkaatsing tegen een gevel. Vereenvoudigd: vlak terrein, geen helling op de brug, geen windrichting (de meteocorrectie van 2012 is een jaargemiddelde).
import fs from 'fs'; import { Worker, isMainThread, parentPort, workerData } from 'worker_threads'; import { emissie } from '../maquette/geluidmodel.js';
export const HB = .75, STRALEN = 180, VER = 800, LUCHT = [0, 0, .001, .002, .004, .010, .023, .058];
const g0 = (h, R) => R >= 30 * h ? 1 - 30 * h / R : 0;
const GAMMA = [ // bodemdemping bij 125, 250, 500 en 1000 Hz: functie van hoogte en afstand
  (h, R) => 3 * (1 - Math.exp(-.04 * R / 2)) * Math.exp(-.12 * (h - 5) ** 2) + 5.7 * (1 - Math.exp(-2.8e-6 * R * R)) * Math.exp(-.09 * h * h),
  (h, R) => 8.6 * (1 - Math.exp(-.02 * R)) * Math.exp(-.09 * h * h), (h, R) => 14 * (1 - Math.exp(-.02 * R)) * Math.exp(-.46 * h * h), (h, R) => 5 * (1 - Math.exp(-.02 * R)) * Math.exp(-.9 * h * h)];
// schermwerking als functie van het fresnelgetal
export function F(N) {
  if (N <= -.314) return 0; if (N > 16.1845) return 25; if (Math.abs(N) <= .0016) return 5; const L = Math.log10(Math.abs(N));
  return N < 0 ? -3.682 - 9.288 * L - 4.482 * L ** 2 - 1.170 * L ** 3 - .128 * L ** 4 : N <= 1 ? 12.909 + 7.495 * L + 2.612 * L ** 2 + .073 * L ** 3 - .184 * L ** 4 - .032 * L ** 5 : 12.909 + 10 * L;
}
// F als tabel op een logaritmische schaal: scheelt veel rekentijd
const FT = new Float32Array(2 * 1024); for (let i = 0; i < 1024; i++) { const N = 10 ** (-3 + i / 1024 * 4.5); FT[i] = F(N); FT[1024 + i] = F(-N); }
const Fsnel = N => { const a = Math.abs(N); if (a < .001) return 5; const i = Math.min(1023, (Math.log10(a) + 3) / 4.5 * 1024 | 0); return FT[N < 0 ? 1024 + i : i]; };

// tabellen per hoogte van het rekenpunt
const TAB = new Map(); function tabel(hw) { let t = TAB.get(hw); if (!t) { const n = VER + 40; t = { b: GAMMA.map(f => Float32Array.from({ length: n }, (_, R) => f(HB, R))), w: GAMMA.map(f => Float32Array.from({ length: n }, (_, R) => f(hw, R))), n: Float32Array.from({ length: n }, (_, R) => g0(HB + hw, R)) }; TAB.set(hw, t); } return t; }
const T = new Float64Array(8), LN = Math.LN10 / 10;
// demping per octaafband als factor in T: afstand R, zachte bodem bij bron, midden en ontvanger (0 tot 1), en het scherm met de meeste werking (afstand tot het punt en hoogte) of -1
export function demping(R, hw, Bb, Bm, Bw, Rs, zs, nieuw = true) {
  const t = tabel(hw), r = Math.min(VER + 39, Math.round(R)), n = 3 * (1 - Bm) * t.n[r], cm = R > 10 * (HB + hw) ? 3.5 - 35 * (HB + hw) / R : 0; let Sb = 1, Sw = 1, eps = 0, H0 = 0;
  if (Rs > 0) {
    const zl = hw + (HB - hw) * Rs / R, dl = Rs * (R - Rs) / (26 * R), zk = zl + 0, zL = zl + dl, he = zs - zL, zb = nieuw ? HB - (.75 * (HB - zs + .25) <= 0 ? .65 : .75 * (HB - zs + .25) >= .65 ? 0 : .4625 - .75 * (HB - zs)) : HB, zl2 = hw + (zb - hw) * Rs / R, a = Rs, b = R - Rs;
    if (he > 0) { Sw = 1 - b / R * 3 * he / (3 * he + hw + 1); Sb = 1 - a / R * 3 * he / (3 * he + HB + 1); }
    const RT = Math.sqrt(a * a + (zs - hw) ** 2) + Math.sqrt(b * b + (zs - zb) ** 2), RL = Math.sqrt(a * a + (zl2 + dl - hw) ** 2) + Math.sqrt(b * b + (zl2 + dl - zb) ** 2), R0 = Math.sqrt(R * R + (zb - hw) ** 2); eps = zs >= (nieuw ? zl2 : zk) ? RT - RL : 2 * R0 - RT - RL; H0 = .25 * Math.max(.5, zs);
  }
  for (let i = 0; i < 8; i++) {
    let d = i === 0 ? -3 * t.n[r] - 6 : i < 5 ? (Sb * t.b[i - 1][r] + 1) * Bb - n + (Sw * t.w[i - 1][r] + 1) * Bw - 2 : Bb - n + Bw - 2; d += LUCHT[i] * R + cm + 58.6;
    if (Rs > 0) { const s = Math.min(1, H0 * 2 ** i) * Fsnel(.37 * eps * 2 ** i); if (s > 0) d += s; }
    T[i] = Math.exp(-d * LN);
  }
  return T;
}

// het terrein: roosters van 1 meter, wegen als lijnstukken
export function terrein(map, stand) {
  const R = JSON.parse(fs.readFileSync(`${map}/rooster.json`)), bin = (n, A = Uint8Array) => { const b = fs.readFileSync(`${map}/${n}.bin`); return new A(b.buffer, b.byteOffset, b.length / A.BYTES_PER_ELEMENT); };
  return { ...R, hoog: bin('hoog-' + stand), muur: bin('muur-' + stand), zacht: bin('zacht-' + stand), wa: bin('weg-a', Int32Array), wb: bin('weg-b', Int32Array), tapijt: bin('tapijt-' + stand) };
}
// emissie per lijnstuk: één voertuig per etmaal. soort: [mix per vak]
export function bronnen(seg, soort, sla = () => false) { const M = new Map(); return seg.map(([, , , , vak, v, glad]) => { if (sla(vak)) return null; const k = [v, glad, soort(vak)].join(); if (!M.has(k)) M.set(k, emissie(v, glad ? 'asfalt' : 'klinkers', soort(vak))); return M.get(k); }); }

export function rekenaar(G, E, nVak, { stralen = STRALEN, ver = VER, kaats = 200, kaatsver = 400 } = {}) {
  const graden = 360 / stralen;
  const { b: B, h: H, rand, wa, wb, seg } = G; if (!G.kaart) { G.kaart = new Uint32Array(B * H); for (let i = 0; i < B * H; i++) G.kaart[i] = G.hoog[i] | G.muur[i] << 8 | G.zacht[i] << 16 | (wa[i] || wb[i] ? 1 << 24 : 0); } // alles in één rooster: scheelt geheugen lezen
  const kaart = G.kaart, luid = E.map(e => e ? e.reduce((a, b) => a + b) * graden * 10 ** (-5.86 + .4) : 0); let drempel = 0; const stempel = new Int32Array(seg.length + 1), som = new Float64Array(nVak), raak = [], cum = new Float32Array(VER + 4), pR = new Float32Array(400), pZ = new Float32Array(400); let straal = 0;
  const S = new Float64Array(seg.length * 5); seg.forEach(([a, b, c, d], i) => S.set([a, b, c - a, d - b, Math.hypot(c - a, d - b)], 5 * i));
  let hw, x0, y0, beste = new Float32Array(3), besteR = new Float32Array(3), besteZ = new Float32Array(3);
  // loopt een straal af vanaf (x,y) in richting (dx,dy), begonnen op afstand d0. Geeft de plek van de eerste hoge muur terug
  const loop = (x, y, dx, dy, d0, max, deel, los = 0) => {
    straal++; let n = 0, inb = 0, z1 = 0, r1 = 0, top = 0, topR = 0, muurR = 0, muurN = 0; if (!d0) { cum[0] = 0; } beste.fill(0);
    const punt = (r, z) => { if (n < 400) { pR[n] = r; pZ[n++] = z; } const m = z > 2.5 ? (z - 2.5) ** 2 / r : 0; for (let k = 0; k < 3; k++) if (m > beste[k]) { for (let j = 2; j > k; j--) { beste[j] = beste[j - 1]; besteR[j] = besteR[j - 1]; besteZ[j] = besteZ[j - 1]; } beste[k] = m; besteR[k] = r; besteZ[k] = z; break; } };
    const kruis = (id, r) => {
      if (stempel[id] === straal) return; stempel[id] = straal; const e = E[id - 1]; if (!e) return; if (luid[id - 1] < drempel * (d0 + r)) return; const o = 5 * (id - 1), ex = S[o + 2], ey = S[o + 3], den = dx * ey - dy * ex, sin = Math.abs(den) / S[o + 4]; if (sin < .004) return;
      const px = S[o] - x, py = S[o + 1] - y, t = (px * ey - py * ex) / den, u = (px * dy - py * dx) / den; if (t < .3 || u < 0 || u > 1) return; const R = d0 + t; if (R >= ver) return;
      const i = Math.min(r, Math.round(R)), a = Math.max(0, i - 70), w = Math.min(70, i), Bb = i ? (cum[i] - cum[a]) / (i - a) : 0, Bw = i ? cum[w] / w : 0, Bm = i > 140 ? (cum[a] - cum[70]) / (a - 70) : 1;
      let bR = -1, bZ = 0, bE = -.85; // het scherm met het grootste omweg-verschil: de beste drie vanaf het punt en de laatste acht voor de weg
      const kies = (q, z) => { if (q < .5 || q > R - .5) return; const zl = hw + (HB - hw) * q / R + q * (R - q) / (26 * R), h = z - zl, eps = Math.sign(h) * h * h / 2 * (1 / q + 1 / (R - q)); if (eps > bE) { bE = eps; bR = q; bZ = z; } };
      for (let k = Math.max(0, n - 8); k < n; k++) kies(pR[k], pZ[k]); for (let k = 0; k < 3; k++) if (beste[k]) kies(besteR[k], besteZ[k]);
      const D = demping(R, hw, Bb, Bm, Bw, bR, bZ); let q = 0; for (let k = 0; k < 8; k++) q += e[k] * D[k]; const vak = seg[id - 1][4]; if (!som[vak]) raak.push(vak); som[vak] += q * deel * graden / (Math.sqrt(R * R + (hw - HB) ** 2) * Math.max(sin, .06));
    };
    let ix = 0; for (let r = 1; r <= max; r += r + d0 > 150 ? 2 : 1) {
      const cx = x + dx * r + rand, cy = y + dy * r + rand; if (cx < 0 || cy < 0 || cx >= B || cy >= H) break; const c = (cy | 0) * B + (cx | 0), R = d0 + r, i = R | 0; if (i >= ver) break;
      const w = kaart[c], z = (w >> 16 & 255) / 100; for (let k = ix ? ix + 1 : d0 | 0; k <= i; k++) cum[k + 1] = cum[k] + z; ix = i;
      const h = r < los ? 0 : (w & 255) / 4;
      if (h > 2) { // in een gebouw: onthoud de eerste rand, de hoogste top en de laatste rand
        if (!inb) { inb = 1; z1 = h; r1 = R; top = h; topR = R; punt(R, h); if (!muurR && h > 3.5) { muurR = r; muurN = w >> 8 & 255; if (!muurN) { const q = ((y + dy * (r + 1) + rand) | 0) * B + ((x + dx * (r + 1) + rand) | 0); muurN = kaart[q] >> 8 & 255; } } } else if (h > top) { top = h; topR = R; } z1 = h; r1 = R;
      } else if (inb) { inb = 0; if (topR > pR[n - 1] + .5) punt(topR, top); if (r1 > topR + .5) punt(r1, z1); }
      if (w >> 24) { if (wa[c]) kruis(wa[c], i); if (wb[c]) kruis(wb[c], i); }
    }
    return muurR ? [muurR, muurN] : null;
  };
  // alle stralen vanaf een punt. n: richting waarin de gevel kijkt in graden, of null voor rondom
  // klein: bijdragen kleiner dan dit deel van het vorige punt (dat vlakbij ligt) slaan we over
  let vorig = 0; return (x, y, h, n = null, weerkaatst = true, klein = 0) => {
    drempel = vorig * klein; for (const v of raak) som[v] = 0; raak.length = 0; hw = h;
    for (let k = 0; k < stralen; k++) {
      const a = (k + .5) * 2 * Math.PI / stralen, dx = Math.cos(a), dy = Math.sin(a), voor = n === null ? 1 : dx * Math.cos(n * Math.PI / 180) + dy * Math.sin(n * Math.PI / 180); if (voor < .02) continue;
      const m = loop(x, y, dx, dy, 0, ver, 1, n === null ? 0 : 1.2 / voor); if (!m || !weerkaatst || !m[1] || m[0] > kaats) continue;
      const w = (m[1] - 1) * 1.5 * Math.PI / 180, nx = Math.cos(w), ny = Math.sin(w), c = dx * nx + dy * ny; if (c >= -.05 || -c * m[0] < 4) continue; // de eigen gevel telt niet mee
      const r = m[0] - 1.2, rx = dx - 2 * c * nx, ry = dy - 2 * c * ny; // de bodem van het eerste stuk staat al in cum
      loop(x + dx * r, y + dy * r, rx, ry, r, kaatsver, .8);
    }
    vorig = 0; for (const v of raak) vorig += som[v]; return raak.map(v => [v, som[v]]).sort((a, b) => b[1] - a[1]);
  };
}

// ---- hoofdprogramma: node pipeline/geluid.mjs gevel | tapijt-voor | tapijt-na. Uitkomst: per punt de wegvakken met hun bijdrage per voertuig per etmaal
export const lees = f => JSON.parse(fs.readFileSync(f)), RUW = (process.env.RUW || 'ruw') + '/geluid', DATA = new URL('../maquette/data/', import.meta.url);
// eigenschappen per wegvak: gewogen naar lengte
export function vakken(seg, ST, N) {
  const V = new Map(); for (const [x, y, u, w, i, v, glad, prov] of seg) { const l = Math.hypot(u - x, w - y), q = V.get(i) || { l: 0, S: [], prov: 0, v: 0 }; q.l += l; q.S.push([l, v, glad]); q.prov ||= prov; q.v += l * v; V.set(i, q); }
  for (const [i, q] of V) { const b = i === N.vakken.length + 2 ? N.brug : i; q.bron = b; q.v /= q.l; q.nu = ST.nu[b] || 0; q.straks = ST.straks[b] || 0; q.soort = q.prov ? 'provincie' : q.v >= 45 && Math.max(q.nu, q.straks) >= 2000 || b >= N.vakken.length ? 'hoofdweg' : 'straat'; } return V;
}
const KERNEN = 4, REKEN = { gevel: {}, tapijt: { stralen: 144, kaats: 100, kaatsver: 250 } };
if (!isMainThread && workerData?.stand) { // scenario.mjs gebruikt dit bestand ook, met eigen werkers
  const { map, stand, soort, punten, Q, deel } = workerData, G = terrein(map, stand), n = Q.length, E = bronnen(G.seg, i => soort[i]).map((e, k) => e.map(z => z * Q[G.seg[k][4]])), R = rekenaar(G, E, n, REKEN[deel]);
  const N = new Uint16Array(punten.length), V = [], A = []; punten.forEach(([x, y, h, r], k) => { const c = r == null ? 0 : .1 * Math.cos(r * Math.PI / 180), s = r == null ? 0 : .1 * Math.sin(r * Math.PI / 180), L = R(x + c, y + s, h, r ?? null, true, k % 50 ? 1e-6 : 0); let som = 0; for (const q of L) som += q[1]; let t = 0, m = 0; for (const [v, e] of L) { if (m > 5 && t > .995 * som) break; t += e; m++; V.push(v); A.push(e / Q[v]); } N[k] = m; });
  parentPort.postMessage([N, Uint16Array.from(V), Float32Array.from(A)]);
} else if (process.argv[1]?.endsWith('/geluid.mjs')) {
  const wat = process.argv[2], t0 = Date.now(), G = terrein(RUW, wat.endsWith('na') ? 'na' : 'voor'), N = lees(new URL('wegennet.json', DATA)), ST = lees(RUW + '/straten.json'), VK = vakken(G.seg, ST, N), P = lees(new URL('plan.json', DATA));
  // hoeveel er hooguit rijdt, in alle varianten samen: bepaalt welke wegen er bij een punt toe doen
  const Q = new Float64Array(N.vakken.length + 3), max = (await import('./geluidvarianten.mjs')).varianten(N, P, lees(new URL('dorp.json', DATA)), ST); for (const F of max) F.forEach((q, i) => Q[i] = Math.max(Q[i], q)); for (const i of VK.keys()) Q[i] = Math.max(Q[i], 20); Q[N.vakken.length + 2] = Q[N.brug];
  const soort = Array.from(Q, (_, i) => VK.get(i)?.soort || 'straat');
  const doe = (deel, stand, punten) => Promise.all(Array.from({ length: KERNEN }, (_, k) => new Promise((ok, fout) => { const w = new Worker(new URL(import.meta.url), { workerData: { map: RUW, stand, soort, Q, deel, punten: punten.filter((_, i) => i % KERNEN === k) } }); w.once('message', ok); w.once('error', fout); }))).then(D => { // terug in de oude volgorde
    const o = D.map(() => 0), n = D.map(() => 0), L = punten.map((_, i) => { const k = i % KERNEN, [N, V, A] = D[k], m = N[n[k]++], r = []; for (let j = 0; j < m; j++, o[k]++) r.push(V[o[k]], A[o[k]]); return r; }); return L; });
  const schrijf = (naam, L) => { const n = Uint16Array.from(L, r => r.length / 2), V = [], A = []; for (const r of L) for (let i = 0; i < r.length; i += 2) { V.push(r[i]); A.push(r[i + 1]); } fs.writeFileSync(`${RUW}/uit-${naam}.bin`, Buffer.concat([Uint32Array.of(L.length, V.length), n, Uint16Array.from(V), Float32Array.from(A)].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)))); console.log(naam, L.length, 'punten,', (V.length / L.length).toFixed(1), 'wegen per punt,', ((Date.now() - t0) / 1000).toFixed(0), 's'); };
  const inP = ([x, y], p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; }, tot = ([x, y], p) => inP([x, y], p) ? 0 : Math.min(...p.map((a, i) => { const b = p[(i + 1) % p.length], ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(x - a[0] - t * ux, y - a[1] - t * uy); }));
  const bij = p => Math.min(...P.kamers.map(k => tot(p, k.p)));
  if (wat === 'gevel') {
    schrijf('gevel-voor', await doe('gevel', 'voor', G.gevel.map(([x, y, n]) => [x, y, 4, n])));
    const dicht = G.gevel.map((g, i) => i).filter(i => bij(G.gevel[i]) < 350); fs.writeFileSync(RUW + '/uit-gevel-na.json', JSON.stringify(dicht)); schrijf('gevel-na', await doe('gevel', 'na', dicht.map(i => [G.gevel[i][0], G.gevel[i][1], 4, G.gevel[i][2]])));
    const blok = G.blok.flatMap(([b, [x, y, n]]) => [4, 10, 19, 28].filter(h => h === 4 || h + 1 < P.blokken[b].l * 3.1).map(h => [b, x, y, h, n])); fs.writeFileSync(RUW + '/uit-blok.json', JSON.stringify(blok)); schrijf('blok', await doe('gevel', 'na', blok.map(q => q.slice(1))));
  } else { // elke 5 meter waar iets staat of rijdt, in het open veld om de 10 meter
    const { tapijt: T, b: B, rand: r } = G, vol = new Uint8Array(260000); for (let j = 0; j < 520; j++) for (let i = 0; i < 500; i++) for (let y = 0; y < 5; y++) { const o = (j * 5 + y + r) * B + i * 5 + r; for (let x = 0; x < 5; x++) if (G.hoog[o + x] > 8 || G.wa[o + x]) vol[j * 500 + i] = 1; }
    const nabij = new Uint8Array(260000); for (let j = 0; j < 520; j++) for (let i = 0; i < 500; i++) if (vol[j * 500 + i]) for (let y = Math.max(0, j - 5); y <= Math.min(519, j + 5); y++) nabij.fill(1, y * 500 + Math.max(0, i - 5), y * 500 + Math.min(500, i + 6));
    const cel = []; for (let c = 0; c < 260000; c++) { const i = c % 500, j = c / 500 | 0; if (!T[c] || !(nabij[c] || i % 2 === 0 && j % 2 === 0)) continue; const k = T[c] - 1, p = [i * 5 + k % 5 + .5, j * 5 + (k / 5 | 0) + .5]; if (wat === 'tapijt-na' && bij(p) > 350) continue; cel.push([c, ...p]); }
    const n = +process.argv[4] || 1, d = +process.argv[3] || 0, L = cel.filter((_, i) => Math.floor(i / cel.length * n) === d); fs.writeFileSync(`${RUW}/uit-${wat}-${d}.json`, JSON.stringify(L.map(q => q[0]))); schrijf(`${wat}-${d}`, await doe('tapijt', wat.slice(7), L.map(([, x, y]) => [x, y, 4])));
  }
}
