// De hefbrug maanden dicht: hekken voor de weg, steigers langs de torens, de val omhoog zodat schepen erdoor kunnen, en een pont voor fietsers.
// Het is een voorbeeld. Hoe het in 2028 tot 2030 echt gaat, is nog niet bekend. Wanneer je dit ziet, bepaalt scenario.js.
// Alles volgt uit de klok: een ronde duurt 100 tellen, met vier overtochten en daarna een schip. Pont en schip varen sneller dan in het echt.
import { modellen } from './deur.js';

export const RONDE = 100, OVER = [[7, 15, 0, 11], [23, 31, 1, 9], [39, 47, 0, 12], [55, 63, 1, 8]]; // per overtocht: vertrek, aankomst, vanaf de kant van het dorp (0) of de polder (1), aantal fietsers
const KADE = [1519.1, 1550.4], LIJN = 772.3, LIG = [1527, 1542.5], DEK = -.42; // de kades en waar de pont langs vaart, waar hij aanlegt, hoe hoog het dek ligt
// de weg naar de pont toe en er weer vandaan, per kant. Uit het dorp langs de kade, uit de polder vanaf het kruispunt bij de brug
const KOMT = [[[[1508.8, 680], [1509.4, 735], [1511.5, 750]], [[1466, 831], [1499, 823], [1508, 814], [1512, 798], [1513.6, 782], [1513.8, 772]]], [[[1604, 805], [1573, 811], [1565, 806], [1560, 797], [1557.6, 789]], [[1578, 858], [1571, 822], [1565, 807], [1560.4, 797], [1558, 789]]]],
  GAAT = [[[[1515.6, 775], [1511.6, 783], [1510, 800], [1505.5, 814], [1497, 820.5], [1466, 828]], [[1514, 773.4], [1510.6, 765], [1507.6, 740], [1507, 680]]], [[[1554.2, 769.6], [1559, 779], [1561.6, 795], [1567, 804.6], [1574, 808], [1604, 802]], [[1554.4, 770], [1559.2, 780], [1562, 796], [1568, 806], [1573.6, 822], [1580.6, 858]]]];

const zacht = (a, b, t) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); }, lang = L => L.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - L[i][0], p[1] - L[i][1]), 0);
// waar de pont ligt op dit moment van de ronde
export const pontplek = t => { let x = LIG[0]; for (const [a, b, kant] of OVER) if (t >= a) x = LIG[kant] + (LIG[1 - kant] - LIG[kant]) * zacht(a, b, t); return x; };
// waar het schip vaart, in meters ten noorden van de pont. null: er is even geen schip. Het komt pas langs als de pont aan de kade ligt
export const schipplek = t => t < 24 ? 123 + 6 * t : t < 36.5 ? null : -99 + 6 * (t - 63);

// ---- de fietsers. Per persoon een rij momenten: [tijd, x, y, z, hoe]. hoe: 0 fietst, 1 loopt of staat ernaast, 2 staat op de pont (x en y gemeten vanaf het midden van de pont)
export function fietsers() {
  let zaad = 11; const kans = () => (zaad = zaad * 16807 % 2147483647) / 2147483647, een = L => L[kans() < .5 ? 0 : 1], uit = [];
  for (const [weg, aan, kant, n] of OVER) { const komst = Array.from({ length: n }, kans).sort((a, b) => a - b), r = kant ? -1 : 1, ramp = (k, u, i) => [KADE[k] + (k ? -u : u), LIJN + (i % 3 - 1) * .7]; // u: hoe ver over de loopplank
    for (let i = 0; i < n; i++) { const V = 5.6 + kans() * .9, zij = kans() * 1.2 - .6, over = 1 - kant, wacht = kant ? [1551.9 + 1.25 * (i % 3), 775 + 1.9 * Math.floor(i / 3)] : [1517.8 - 1.25 * (i % 3), 769.3 - 1.9 * Math.floor(i / 3)], dek = [r * (3.1 - 2.05 * Math.floor(i / 3)), [-2.35, -1.1, .15][i % 3]], K = [];
      const rijdt = (P, t0, t1) => { const L = P.map((_, j) => lang(P.slice(0, j + 1))); P.forEach((p, j) => K.push([t0 ?? t1 - (L.at(-1) - L[j]) / V, ...p, 0, 0])); if (t0 !== null) P.forEach((_, j) => K[K.length - P.length + j][0] = t0 + L[j] / V); }, schuin = L => L.map(([x, y]) => [x + zij, y]);
      const plek = k => [LIG[k] + dek[0], LIJN + dek[1]], op = [ramp(kant, -.8, i), ramp(kant, 2.6, i), plek(kant)], af = [plek(over), ramp(over, 2.6, i), ramp(over, -.8, i)], loop = (P, t, v) => P.map((p, j) => j ? t += lang([P[j - 1], p]) / v : t); // te voet aan boord en weer van boord
      rijdt([...schuin(een(KOMT[kant])), wacht], null, weg - 17 + 11 * komst[i]); K.at(-1)[4] = 1; loop([wacht, ...op], weg - 5.6 + i * .11, 4.6).forEach((t, j) => K.push([t, ...(j ? op[j - 1] : wacht), j > 1 ? DEK : 0, 1]));
      K.push([weg, ...dek, DEK, 2], [aan, ...dek, DEK, 2]); const t = loop(af, aan + .3 + i * .13, 4.6); [0, 1].forEach(j => K.push([t[j], ...af[j], DEK, 1])); rijdt([af[2], ...schuin(een(GAAT[over]))], t[2]); uit.push({ K, r, nr: uit.length }); } }
  return uit;
}
// waar iemand is op tijd t: [x, y, z, richting, hoe (0 fietst, 1 staat of loopt), grootte], of null als die er niet is
export function waarIs({ K, r }, t) {
  const a = K[0][0], b = K.at(-1)[0], u = a + (((t - a) % RONDE) + RONDE) % RONDE; if (u >= b) return null; let j = 1; while (K[j][0] <= u) j++; const p = K[j - 1], q = K[j], f = (u - p[0]) / (q[0] - p[0]), op = p[4] === 2 && q[4] === 2, na = K.slice(j).find(k => Math.hypot(k[1] - p[1], k[2] - p[2]) > .05) ?? q; // wie stilstaat, kijkt naar waar het straks heen gaat
  if (op) return [pontplek((u % RONDE + RONDE) % RONDE) + p[1], LIJN + p[2], p[3], r > 0 ? 0 : Math.PI, 1, 1];
  const v = p[4] === 2 ? [LIG[r > 0 ? 1 : 0] + p[1], LIJN + p[2]] : p.slice(1, 3), w = q[4] === 2 ? v : q.slice(1, 3); // net van boord of net aan boord
  return [v[0] + (w[0] - v[0]) * f, v[1] + (w[1] - v[1]) * f, p[3] + (q[3] - p[3]) * f, q[4] === 2 || p[4] === 2 ? r > 0 ? 0 : Math.PI : Math.atan2(na[2] - p[2], na[1] - p[1]), p[4] ? 1 : 0, Math.min(1, (u - a) * 1.5, (b - u) * 1.5)];
}

export function maakPont(W) {
  const { THREE, HB } = W, { stapel, blok, buis, wiel, MODEL, staat, vlek, verf: maakVerf } = modellen(THREE), g = new THREE.Group(), verf = maakVerf(); g.visible = false; W.S.add(g);
  const HOUT = '#b98c56', STAAL = '#8d9797', WIT = '#f7f6f2', ROOD = '#e23a14', GEEL = '#f2a51c', DONKER = '#26373b', brug = ([geo, k]) => [geo.rotateZ(HB.hoek).translate(HB.x, HB.y, 0), k];
  // hekken over de hele breedte van de weg, met een rond bord: hier mag niemand in
  const hek = s => [-6.2, -3.1, 0, 3.1, 6.2].flatMap(y => [[blok(.12, 2.9, .34, 0, y, 1.15), WIT], ...[-1.1, -.35, .4, 1.15].map(d => [blok(.16, .36, .36, 0, y + d, 1.15), ROOD]), [blok(.12, 2.9, .2, 0, y, .62), WIT], ...[-1.25, 1.25].map(d => [blok(.5, .12, 1.3, 0, y + d, .65), STAAL])]).map(([q, k]) => [q.translate(s * 29.2, 0, .55), k]);
  const bord = (s, y) => [[buis([0, 0, 0], [0, 0, 3.4], .07), STAAL], [new THREE.CylinderGeometry(.95, .95, .1, 28).rotateZ(Math.PI / 2).translate(0, 0, 3.9), ROOD], [new THREE.CylinderGeometry(.66, .66, .16, 28).rotateZ(Math.PI / 2).translate(0, 0, 3.9), WIT]].map(([q, k]) => [q.translate(s * 30.4, y, .2), k]);
  // steiger langs een toren: staanders, vloeren van planken en leuningen
  const steiger = (x0, x1, y, h) => { const L = [], n = Math.round((x1 - x0) / 2.8); for (let i = 0; i <= n; i++) for (const d of [0, -1.5]) L.push([buis([x0 + (x1 - x0) * i / n, y + d, .4], [x0 + (x1 - x0) * i / n, y + d, h + 1.2], .09), STAAL]); for (let z = 2.8; z <= h; z += 2.7) { L.push([blok(x1 - x0, 1.5, .16, (x0 + x1) / 2, y - .75, z), HOUT]); for (const d of [.55, 1.1]) L.push([buis([x0, y - 1.5, z + d], [x1, y - 1.5, z + d], .06), GEEL]); } return L; };
  // aanlegsteiger met een loopplank en leuningen
  const aanleg = k => { const s = k ? -1 : 1, x = KADE[k]; return [[blok(3, 8, .9, x + s * 1.6, LIJN, -1.1), DONKER], [blok(3, 8, .12, x + s * 1.6, LIJN, -.62), HOUT], [blok(2.4, 3.2, .12, x + s * .3, LIJN, -.22).applyMatrix4(new THREE.Matrix4().makeTranslation(x + s * .3, 0, -.22).multiply(new THREE.Matrix4().makeRotationY(s * .2)).multiply(new THREE.Matrix4().makeTranslation(-x - s * .3, 0, .22))), STAAL], ...[-4, 4].flatMap(d => [[buis([x + s * .1, LIJN + d, .55], [x + s * 3, LIJN + d, .45], .06), WIT], ...[.1, 3].map(u => [buis([x + s * u, LIJN + d, -.7], [x + s * u, LIJN + d, .55], .06), WIT])]), ...[-3.4, 3.4].map(d => [buis([x + s * 2.7, LIJN + d, -3], [x + s * 2.7, LIJN + d, 1.6], .2), DONKER])]; };
  // een werkvlot met een kraan, en twee keten op de kade
  const vlot = [[blok(6, 15, 1.5, 0, 0, -1), DONKER], [blok(5.6, 14.6, .15, 0, 0, -.2), STAAL], [blok(3, 3.4, 1.9, 0, -3.6, 1), GEEL], [blok(1.5, 1.5, 1.5, .6, -1.4, 1.5), DONKER], [buis([0, -2.6, 1.6], [1.4, 6.4, 19], .28), GEEL], [buis([0, -4.8, 1.6], [0, -5.2, 6.4], .14), GEEL], [buis([0, -5.2, 6.4], [1.4, 6.4, 19], .05), DONKER], [buis([1.4, 6.4, 19], [1.4, 6.4, 7], .05), DONKER], [blok(1.8, 1.2, 1, 1.4, 6.4, 6.5), HOUT], [blok(2, 3, .8, .8, 5, .2), HOUT]].map(([q, k]) => [q.translate(1525.6, 797.5, 0), k]);
  const keet = [[blok(2.5, 6, 2.5, 0, 0, 1.25), WIT], [blok(2.5, 6, 2.4, 0, 0, 3.75), WIT], [blok(2.54, 6.04, .3, 0, 0, 2.5), '#2f6f9c'], ...[-1.6, 1.4].flatMap(y => [1.5, 4].map(z => [blok(.1, 1.3, .8, 1.25, y, z), DONKER]))].map(([q, k]) => [q.rotateZ(-.1).translate(1516, 799, 0), k]);
  const vast = new THREE.Mesh(stapel([...[...hek(-1), ...hek(1), ...bord(-1, -7.8), ...bord(-1, 7.8), ...bord(1, -7.4), ...bord(1, 7.4), ...steiger(-20, -11.6, -12.6, 21), ...steiger(12.4, 20.6, -12.6, 13)].map(brug), ...aanleg(0), ...aanleg(1), ...vlot, ...keet]), verf); vast.castShadow = vast.receiveShadow = true; g.add(vast);
  // de pont: een plat dek met een klep aan beide kanten en een stuurhut opzij
  const pont = new THREE.Mesh(stapel([[blok(9, 6.4, 1.3, 0, .3, -1.25), DONKER], [blok(9.2, 6.6, .16, 0, .3, -.5), '#c9cfcd'], [blok(9.24, 6.64, .22, 0, .3, -.78), GEEL], ...[-1, 1].map(s => [blok(.9, 3.9, .14, s * 4.9, -1.1, -.5), STAAL]), ...[-3.1, 3.7].flatMap(y => [[buis([-4.4, y, .55], [4.4, y, .55], .07), WIT], ...[-4.4, -2.2, 0, 2.2, 4.4].map(x => [buis([x, y, -.45], [x, y, .55], .06), WIT])]), [blok(2.6, 1.7, 1.1, 0, 2.5, .1), WIT], [blok(2.5, 1.6, .95, 0, 2.5, 1.1), DONKER], [blok(3, 2.1, .16, 0, 2.5, 1.66), GEEL], [buis([0, 2.5, 1.7], [0, 2.5, 3.4], .05), DONKER]]), verf); pont.position.y = LIJN; g.add(pont);

  const F = fietsers(), rijtje = (geo, mat) => { const o = new THREE.InstancedMesh(geo, mat, F.length); o.count = 0; o.frustumCulled = false; g.add(o); return o; }, soort = [rijtje(MODEL.fiets, verf), rijtje(staat, verf)], plekje = rijtje(...vlek()), KLEUR = ['#d9482b', '#2f6f9c', '#e0a526', '#3f7f5a', '#7a4f86', '#33474c', '#c3cbce'], kl = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), m = new THREE.Vector3(), GROOT = 1.15;
  let t = 0; const G = W.P.gouwe, langsGouwe = y => { const i = Math.max(1, Math.min(G.length - 1, G.findIndex(p => p[1] > y))), a = G[i - 1], b = G[i]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); };
  function teken() {
    pont.position.x = pontplek(t); const n = [0, 0]; let nv = 0; for (const f of F) { const w = waarIs(f, t); if (!w || w[5] <= .02) continue; const [x, y, z, h, hoe, s] = w, i = n[hoe]++, o = soort[hoe], z0 = z || (x < KADE[0] || x > KADE[1] ? .02 : DEK); M.compose(v.set(x, y, z0), Q.setFromAxisAngle(Z, h), m.setScalar(s * GROOT)); o.setMatrixAt(i, M); o.setColorAt(i, kl.set(KLEUR[f.nr % KLEUR.length])); M.compose(v.set(x, y, z0 + .03), Q, m.set(2.6 * s, 1.5 * s, 1)); plekje.setMatrixAt(nv++, M); }
    soort.forEach((o, i) => { o.count = n[i]; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }); plekje.count = nv; plekje.instanceMatrix.needsUpdate = true;
    const s = schipplek(t); W.schip.visible = s !== null; if (s !== null) { const y = LIJN + s, x = langsGouwe(y); W.schip.position.set(x + 3.6, y, -1.1); W.schip.rotation.z = Math.atan2(24, langsGouwe(y + 12) - langsGouwe(y - 12)); }
    verf.emissiveIntensity = W.stijl === 'avond' ? .02 : .06;
  }
  return {
    g, get aan() { return g.visible; }, get tijd() { return t; },
    // aan: hekken, steigers en pont staan er, de brug is omhoog. Weg: de brug ligt er weer zoals altijd
    toon(aan) { if (aan) W.zetHef(24, 1, true); if (aan === g.visible) return; g.visible = aan; if (!aan) W.zetHef(0, 0, false); W.schip.visible = false; for (const o of W.schip.children) o.castShadow = !aan; /* anders blijft de schaduw van het schip op het water staan */ if (aan) { t = 0; teken(); } W.schaduw(3); },
    zetTijd(s) { t = s % RONDE; teken(); }, stap(dt) { if (!g.visible) return; t = (t + dt) % RONDE; teken(); },
  };
}
