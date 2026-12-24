// Planning van de Noordkade: in welke jaren de maquette elk deelgebied bouwt. Rekenwerk zonder beeld.
export const START = 2027, EIND = 2045; // de eerste bouw start in 2027 en daarna duurt het 15 tot 20 jaar (raadsvoorstel december 2026)

// S noord begint in 2028 (gemeentepagina Noordkade, december 2026) en aan S zuid wordt ook al gewerkt (raadsvoorstel december 2026). De volgorde daarna en alle eindjaren zijn een AANNAME, met ongeveer evenveel woningen per jaar
export const VOLGORDE = ['S noord', 'S zuid', 'M noord', 'L', 'M zuid'];
const JAREN = { 'S noord': [2028, 2030], 'S zuid': [2030, 2034], 'M noord': [2034, 2039], 'L': [2039, 2042], 'M zuid': [2042, 2045] };

// dezelfde volgorde, sneller of langzamer. S noord staat al vast. Geeft per deelgebied [begin bouw, klaar], in de volgorde van kamers
export const planning = (kamers, eind = EIND) => kamers.map(k => { const [a, b] = JAREN[k.n], f = j => j <= 2030 ? j : 2030 + Math.round((j - 2030) * (eind - 2030) / (EIND - 2030)); return [f(a), f(b)]; });
// welk deel van elk deelgebied er in jaar t staat
export const deelOp = (jaren, t) => jaren.map(([a, b]) => Math.max(0, Math.min(1, (t - a) / (b - a))));
// het jaar waarin het gevraagde aantal woningen er staat. won: woningen per deelgebied als alles af is
export function stopjaar(jaren, won, doel) { const n = t => deelOp(jaren, t).reduce((s, d, i) => s + d * won[i], 0); if (n(EIND) <= doel) return EIND; let a = START, b = EIND; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (n(m) < doel) a = m; else b = m; } return b; }
