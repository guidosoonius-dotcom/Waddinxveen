// De openingsfilm: welk jaar het is, waar de camera kijkt en welke tekst er staat, per seconde. Alleen getallen, het afspelen zit in presentatie.js (toets: pipeline/toets-presentatie.mjs)
import { START } from './planning.js';

export const tussen = (a, x, b) => Math.max(a, Math.min(b, x)), zacht = (a, b, t) => { const u = tussen(0, (t - a) / (b - a), 1); return u * u * (3 - 2 * u); };

// zoveel van de gebouwen op de maquette stonden er al, om de vijf jaar vanaf 1850. Geteld in data/gebouwen.json (toets: pipeline/toets-presentatie.mjs)
export const GEBOUWEN = [10, 10, 12, 12, 17, 20, 22, 22, 22, 25, 59, 84, 140, 208, 286, 351, 551, 603, 743, 755, 1042, 1572, 2618, 4365, 5700, 6487, 7548, 8989, 9559, 9718, 9940, 10046, 10141, 10467, 10784, 11604];
export const gebouwen = j => { const x = tussen(0, (j - 1850) / 5, GEBOUWEN.length - 1), i = Math.min(GEBOUWEN.length - 2, Math.floor(x)); return GEBOUWEN[i] + (GEBOUWEN[i + 1] - GEBOUWEN[i]) * (x - i); };

// vloeiende lijn door punten [t, a, b, ...] die nergens doorschiet: tussen twee punten blijft elke waarde tussen die twee
export function kromme(L) {
  const n = L.length, D = L.map((p, i) => p.slice(1).map((_, k) => { if (!i || i === n - 1) return 0; const a = L[i - 1], c = L[i + 1], h = p[0] - a[0], g = c[0] - p[0], u = (p[k + 1] - a[k + 1]) / h, v = (c[k + 1] - p[k + 1]) / g; return u * v <= 0 ? 0 : 3 * (h + g) / ((2 * g + h) / u + (g + 2 * h) / v); }));
  return t => { let i = 0; while (i < n - 2 && t > L[i + 1][0]) i++; const a = L[i], b = L[i + 1], h = b[0] - a[0], s = tussen(0, (t - a[0]) / h, 1), s2 = s * s, s3 = s2 * s; return a.slice(1).map((y, k) => (2 * s3 - 3 * s2 + 1) * y + (s3 - 2 * s2 + s) * h * D[i][k] + (3 * s2 - 2 * s3) * b[k + 1] + (s3 - s2) * h * D[i + 1][k]); };
}

// ---- het verloop. Tijden in seconden
export const DUUR = 108;
export const JAREN = kromme([[0, 2026], [1.2, 2026], [6, 1850], [8, 1850], [15, 1898], [22, 1926], [27, 1936.2], [31, 1938.5], [35, 1955], [42, 1981], [49, 2026], [66, 2026], [69, 2027], [87, 2045], [DUUR, 2045]]);
export const KIJK = [ // seconde, waar de camera naar kijkt (x, y, z), richting, hoek, afstand
  [0, 330, 0, 60, -.08, 1.41, 600], [5, 420, 0, 52, -.10, 1.39, 640], [13, 1480, 330, 0, -.34, 1.14, 1250], [21, 1580, 520, 0, -.66, 1.14, 900], [27, 1535, 825, 14, -.80, 1.25, 440], [30, 1538, 825, 16, -.66, 1.26, 420],
  [36.5, 1080, 1020, 0, -.44, .92, 2500], [42, 960, 1060, 0, -.50, .88, 2950], [47, 1200, 960, 0, -.62, .96, 2200], [53, 1536, 828, 12, -.80, 1.24, 430], [61, 1530, 812, 6, -.70, 1.15, 470], [66, 1505, 850, 0, -.56, 1.0, 900], [73, 1560, 1520, 0, -.98, 1.16, 1150], [82, 1590, 1900, 0, -1.22, 1.14, 1050], [90, 1590, 1800, 0, -.98, 1.02, 1500], [99, 1380, 1320, 0, -.80, 1.02, 2350], [DUUR, 1280, 1160, 0, -.70, .97, 3100],
].map(p => [...p.slice(0, 6), Math.log(p[6])]);
export const CAMERA = kromme(KIJK), SCENE = [0, 7, 23, 33, 48, 67, 92, DUUR]; // SCENE: bij verminderde beweging springt het beeld per scène
export const AVOND = [90, 101], SCHIP = 51.5; // het wordt avond, en wanneer het schip komt

// ---- teksten: van, tot, tekst en een kleine toelichting
export const OPENINGEN = 6844; // zo vaak ging de hefbrug het afgelopen jaar open (RTV Midden-Holland)
export const tekst = (C, nl) => [[1.5, 6.5, 'Terug naar 1850'], [8.5, 18, 'Elk gebouw verschijnt in het jaar dat het gebouwd is', 'Alleen wat er nu nog staat. Water en straten zijn die van nu.'], [25, 32, 'In 1936 komt de hefbrug'], [35, 44, 'Tussen 1955 en 1980 komt de helft van alle gebouwen erbij'], [49, 56.5, `Nu rijden er ${nl(C.nu)} auto’s per dag over de hefbrug`], [57, 66, `Zo’n ${nl(OPENINGEN / 365)} keer per dag gaat de brug open voor een schip`], [69, 78.5, `Vanaf ${START} komt er een nieuwe wijk bij: de Noordkade`], [79, 90, `Daar komen ongeveer ${nl(C.inw)} mensen te wonen`], [99, DUUR + 1, 'Wat doet dat met het verkeer, de scholen, het geluid en het geld?']];
