// node pipeline/ijken.mjs — zoekt de aandelen per richting (POORT in wegennet.py) waarmee het model het best bij de tellingen past.
// Al het autoverkeer van en naar Waddinxveen gaat over het net van nu: per CBS-buurt ritten naar inwoners en werk, naar bestemmingen in het dorp en naar de poorten.
// Doorgaand verkeer zit er niet in: volgens de provincie heeft vrijwel al het verkeer op de hefbrug een begin of eind in Waddinxveen.
import fs from 'fs'; import { Net, AANNAMES } from '../maquette/verkeer.js';
const lees = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
export const TEL = lees('tellingen.json');
export const RITTEN = 67600; // autoritten per dag van en naar Waddinxveen: 141.000 verplaatsingen, 64,7% met de auto (RVMH 5.0) en 1,35 mensen per auto (AANNAME)
export function dorpsritten(net) { const p = net.buurten.map(([, inw, banen]) => inw * 1.15 + banen * 1.5), s = p.reduce((a, b) => a + b, 0); return net.buurten.flatMap(([, , , K], i) => K.map(([knoop, w]) => ({ knoop, ritten: RITTEN * p[i] / s * w }))); }
// Waar gaat het verkeer heen? Uit het verkeersmodel van de gemeente (Omgevingsprogramma Mobiliteit en Verkeer, figuur 15 en 16, 2021): auto's en vrachtwagens per dag tussen Waddinxveen en elke andere gemeente, heen en terug opgeteld.
// De kaart geeft klassen: ik neem het midden, en 4.250 per richting waar '4.000 of meer' staat. Daarna welk deel via welke poort (volgorde als in wegennet.py): AANNAME naar ligging en inwoners per kern.
const GEMEENTEN = [ // [naam, ritten, [Gouda, A12 west, A12 oost, A20, N207 noord, Hazerswoude, Reeuwijk, Boskoop]]
  ['Gouda', 8500, [1]], ['Alphen aan den Rijn, met Boskoop en Hazerswoude', 8500, [0, 0, 0, 0, .45, .2, 0, .35]], ['Zuidplas', 8500, [0, .45, 0, .55]], ['Rotterdam', 5000, [0, 0, 0, 1]], ['Bodegraven-Reeuwijk', 4000, [0, 0, .25, 0, 0, 0, .75]],
  ['Den Haag', 3000, [0, 1]], ['Zoetermeer', 3000, [0, 1]], ['Krimpenerwaard', 3000, [1]], ['Lansingerland', 2250, [0, 1]], ['Utrecht', 1500, [0, 0, 1]], ['overige gemeenten', 5000, [0, .25, .25, .25, .15, .1]],
];
export const BINNEN = .35; // deel van de ritten dat in het dorp blijft (AANNAME, past bij 67.600 ritten en zo'n 48.000 van en naar andere gemeenten, inclusief vrachtverkeer)
export const RICHTING = (() => { const p = Array(8).fill(0); let t = 0; for (const [, n, D] of GEMEENTEN) D.forEach((d, i) => { p[i] += n * d; t += n * d; }); return p.map(q => q / t * (1 - BINNEN)); })();
export const op = (net, F, id) => net.meet[id].reduce((s, e) => s + F[e], 0);

// kleinste kwadraten met alleen positieve aandelen: tellingen, herkomst van het brugverkeer (TomTom, provincie EB-25014257) en zachte voorkennis
export function pas(net, mijden, tom = 6, vast = 12) {
  const P = net.poorten, bron = dorpsritten(net), X = [-1, ...P.keys()].map(g => { const { F } = net.verdeel(bron, mijden, d => d.g === g ? 1 / (g < 0 ? net.intern : P[g][3]) : 0); return TEL.map(t => op(net, F, t.id)); }); // ritten op elk telpunt als álle ritten die kant op gingen
  const R = [], rij = (f, doel, g) => R.push([X.map((x, k) => f(x, k) * g), doel * g]), hef = TEL.findIndex(t => t.id === 'hefbrug'), brug = TEL[hef].aantal;
  TEL.forEach((t, i) => rij(x => x[i], t.aantal, t.gewicht / Math.max(1500, t.aantal)));
  for (const [L, a] of [[['Boskoop / Alphen'], .35], [['Reeuwijk'], .10], [['Gouda'], .20], [['A12', 'A20'], .25]]) rij((x, k) => k && L.some(s => P[k - 1][0].startsWith(s)) ? x[hef] : 0, a * brug, tom / brug);
  rij(() => 1, 1, 6); rij((x, k) => k ? 0 : 1, BINNEN, vast); P.forEach((_, g) => rij((x, k) => k === g + 1 ? 1 : 0, RICHTING[g], vast));
  const H = X.map((_, i) => X.map((_, j) => R.reduce((s, [r]) => s + r[i] * r[j], 0))), c = X.map((_, i) => R.reduce((s, [r, d]) => s + r[i] * d, 0)), x = X.map(() => .05);
  for (let t = 0; t < 2e5; t++) x.forEach((_, i) => { let g = -c[i]; for (let j = 0; j < x.length; j++) g += H[i][j] * x[j]; x[i] = Math.max(0, x[i] - g / H[i][i]); });
  const som = x.reduce((a, b) => a + b, 0), model = w => TEL.map((_, i) => X.reduce((s, q, k) => s + q[i] * w[k], 0)), fout = m => { const L = TEL.map((t, i) => t.gewicht && ((m[i] - t.aantal) / t.aantal) ** 2).filter((_, i) => TEL[i].gewicht); return Math.sqrt(L.reduce((a, b) => a + b, 0) / L.length); };
  return { x: x.map(q => q / som), som, model, fout };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const net = new Net(lees('../maquette/data/wegennet.json')), P = net.poorten; net.straks = false; net.oever('geen'); const { x, som, model, fout } = pas(net, AANNAMES.mijden), nu = [net.intern, ...P.map(p => p[3])], a = model(x.map(q => q * som)), b = model(nu.map(q => q * som));
  console.log('aandelen'.padEnd(30), 'gevonden  wegennet.py'); ['in het dorp', ...P.map(p => p[0])].forEach((s, k) => console.log(' ', s.padEnd(28), (x[k] * 100).toFixed(1).padStart(7) + '%', (nu[k] * 100).toFixed(1).padStart(11) + '%')); console.log('som voor normering', som.toFixed(3));
  console.log('\ntelpunt'.padEnd(43), 'telling  gevonden  wegennet.py'); TEL.forEach((t, i) => console.log(' ', t.naam.padEnd(40), String(t.aantal).padStart(7), String(Math.round(a[i])).padStart(9), String(Math.round(b[i])).padStart(12), ((b[i] / t.aantal - 1) * 100).toFixed(0).padStart(5) + '%  ' + t.bron)); console.log('gemiddelde afwijking', (fout(a) * 100).toFixed(0) + '%', (fout(b) * 100).toFixed(0) + '%');
}
