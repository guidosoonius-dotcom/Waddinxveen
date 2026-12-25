// node pipeline/toets-presentatie.mjs — klopt de openingsfilm met de gegevens, en beweegt de camera rustig en zonder door de grond te gaan?
import fs from 'fs'; import zlib from 'zlib';
import { GEBOUWEN, gebouwen, kromme, DUUR, JAREN, CAMERA, KIJK, SCENE, AVOND, SCHIP, OPENINGEN, tekst } from '../maquette/film.js';
let fout = 0; const eis = (ok, wat, x = '') => { console.log(ok ? '  ok  ' : '  FOUT', wat, x); if (!ok) fout++; };

console.log('Gebouwen per vijf jaar');
{ // elk gebouw is een los stuk in het 3D-model, met het bouwjaar op de punten
  const v = zlib.gunzipSync(Buffer.from(JSON.parse(fs.readFileSync(new URL('../maquette/data/gebouwen.json', import.meta.url))).gzip, 'base64')); let o = 0;
  const lees = (T, n) => { const b = v.subarray(o, o + n * T.BYTES_PER_ELEMENT); o += b.length; return new T(Uint8Array.from(b).buffer); }, [nv, ni] = lees(Uint32Array, 2); lees(Uint16Array, nv * 3);
  const jaar = lees(Uint8Array, nv); lees(Uint8Array, nv * 3); const D = lees(Uint32Array, ni), stuk = Int32Array.from({ length: nv }, (_, i) => i), top = i => { while (stuk[i] !== i) i = stuk[i] = stuk[stuk[i]]; return i; };
  let c = 0, a = 0; D.forEach((q, i) => { c += (q >>> 1) ^ -(q & 1); if (i % 3) stuk[top(c)] = top(a); else a = c; });
  const J = []; for (let i = 0; i < nv; i++) if (top(i) === i) J.push(jaar[i] + 1800); const tel = j => J.filter(q => q <= j).length, af = GEBOUWEN.slice(0, -1).map((g, i) => tel(1850 + 5 * i) - g);
  eis(af.every(d => d === 0), 'de tabel is gelijk aan het 3D-model', af.filter(Boolean).join()); eis(Math.abs(J.length / GEBOUWEN.at(-1) - 1) < .005, 'samen de gebouwen uit de BAG', `${GEBOUWEN.at(-1)}, in ${J.length} stukken`);
  const helft = (tel(1980) - tel(1955)) / J.length; eis(Math.abs(helft - .5) < .03, 'tussen 1955 en 1980 kwam de helft erbij', `${(helft * 100).toFixed(1)}%`);
  let op = true; for (let j = 1850; j < 2026; j += .5) op &&= gebouwen(j + .5) >= gebouwen(j); eis(op, 'het aantal loopt alleen op');
}

console.log('Vloeiende lijnen');
{
  let r = 1; const toeval = () => (r = r * 16807 % 2147483647) / 2147483647; let mis = 0, raak = 0;
  for (let k = 0; k < 400; k++) { const L = []; let t = 0; for (let i = 0; i < 9; i++) L.push([t += .2 + toeval() * 5, toeval() < .3 && i ? L[i - 1][1] : toeval() * 100, toeval() * 9 - 4]); const f = kromme(L); for (let i = 0; i < 8; i++) { for (let u = 0; u <= 1; u += .05) f(L[i][0] + (L[i + 1][0] - L[i][0]) * u).forEach((y, q) => { const a = L[i][q + 1], b = L[i + 1][q + 1]; if (y < Math.min(a, b) - 1e-9 || y > Math.max(a, b) + 1e-9) mis++; }); if (Math.abs(f(L[i][0])[0] - L[i][1]) > 1e-9) raak++; } }
  eis(!mis, 'schiet nergens door (400 willekeurige lijnen)', mis || ''); eis(!raak, 'gaat door elk punt', raak || '');
}

console.log('De film');
{
  const jaar = t => JAREN(t)[0], T = Array.from({ length: DUUR * 20 + 1 }, (_, i) => i / 20); eis(T.every(t => t < 8 || jaar(t + .05) >= jaar(t) - 1e-9), 'na de sprong terug loopt de tijd alleen vooruit');
  eis(Math.round(jaar(27)) === 1936 && jaar(50) === 2026 && jaar(DUUR) === 2045, 'hefbrug in 1936, stilstaan bij nu, eindigen in 2045'); eis([0, 5, 14].every(d => Math.abs(jaar(SCHIP + d) - 2026) < 1e-6), 'het schip komt nu langs'); eis(jaar(AVOND[0]) === 2045 && AVOND[1] < DUUR, 'het wordt pas avond als de wijk klaar is');
  const hoog = T.map(t => { const [, , z, , pol, r] = CAMERA(t); return z + Math.exp(r) * Math.cos(pol); }); eis(Math.min(...hoog) > 90, 'de camera blijft boven de daken', `laagste punt ${Math.min(...hoog).toFixed()} m`);
  let draai = 0, vaart = 0; for (const t of T.slice(0, -1)) { const a = CAMERA(t), b = CAMERA(t + .05); draai = Math.max(draai, Math.abs(b[3] - a[3]) / .05, Math.abs(b[4] - a[4]) / .05); vaart = Math.max(vaart, Math.hypot(b[0] - a[0], b[1] - a[1]) / .05 / Math.exp(a[5]), Math.abs(b[5] - a[5]) / .05); } // vaart: deel van de afstand per seconde
  eis(draai < .09, 'draait rustig', `hoogstens ${(draai * 180 / Math.PI).toFixed(1)} graden per seconde`); eis(vaart < .5, 'vliegt rustig', `hoogstens ${(vaart * 100).toFixed()}% van de afstand per seconde`); eis(KIJK.every((p, i) => !i || p[0] > KIJK[i - 1][0]) && KIJK.at(-1)[0] === DUUR && SCENE.at(-1) === DUUR, 'de tijden lopen op');
  const nl = n => Number(n).toLocaleString('nl-NL', { maximumFractionDigits: 0 }), L = tekst({ nu: 10500, inw: 3250 }, nl); eis(L.every((q, i) => !i || q[0] >= L[i - 1][1]), 'teksten staan nooit door elkaar'); const snel = L.map(q => (q[2].length + (q[3]?.length || 0)) / (q[1] - q[0])); eis(Math.max(...snel) < 14, 'elke tekst is rustig te lezen', `hoogstens ${Math.max(...snel).toFixed(1)} tekens per seconde`);
  eis(L.some(q => q[2].includes(`${nl(OPENINGEN / 365)} keer per dag`)), 'aantal openingen per dag klopt', nl(OPENINGEN / 365));
}
console.log('De opmaak');
{ // een naam die de presentatie gebruikt, mag buiten haar eigen deel van stijl.css niet los worden opgemaakt: dan verandert de presentatie ongemerkt mee
  const lees = f => fs.readFileSync(new URL('../maquette/' + f, import.meta.url), 'utf8'), js = lees('presentatie.js') + lees('verhalen.js'), stijl = lees('stijl.css').replace(/\/\* heel Waddinxveen \*\//, '@@').replace(/\/\*\s*presentatie:[\s\S]*?@@/, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const eigen = new Set([...js.matchAll(/class: ?[^}]*?'([^']*)'/g)].flatMap(m => m[1].split(/\s+/)).filter(k => /^[a-z][\w-]*$/.test(k))), mag = new Set(['kop', 'groot', 'bron']), mis = new Set(); // deze drie krijgen in de presentatie met opzet eigen regels eroverheen
  for (const m of stijl.matchAll(/([^{}]+)\{/g)) for (const q of m[1].split(/,(?![^(]*\))/)) { const deel = q.trim(), namen = [...deel.matchAll(/\.([a-z][\w-]*)/g)].map(x => x[1]); if (namen.length && !/[#@]/.test(deel) && namen.every(k => eigen.has(k)) && !namen.some(k => mag.has(k))) mis.add(deel); }
  eis(eigen.size > 25, 'namen gevonden', eigen.size); eis(!mis.size, 'geen botsende namen in stijl.css', [...mis].join(' | '));
}
console.log(fout ? `${fout} FOUT` : 'ok'); process.exit(fout ? 1 : 0);
