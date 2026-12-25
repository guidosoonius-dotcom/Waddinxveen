// De nieuwe weg uit de vraag over de Brugweg. De gemeente onderzoekt er twee (inloopavond van 18 december 2025, waddsup.waddinxveen.nl). De lijnen zijn overgenomen van haar twee schetsen:
// die hebben een luchtfoto als ondergrond, en die is op de luchtfoto van PDOK gepast. Ze kloppen daardoor op ongeveer een meter.
//   n207     van een turborotonde op de Henegouwerweg (N207), 600 meter ten noorden van de Brugweg, door de polder naar de Middelburgseweg. Vandaar over de Middelburgseweg en de Zwarteweg: die worden 7 meter breed (nu 3,5 en 4,8)
//   randweg  van de Bloemendaalseweg langs de Omloopwetering en de A12 naar de Nieuwdorperweg, vlak bij de Reeuwijkse Randweg en de A12
export const LIJN = {
  n207: [1688.4, 1408.4, 1717.9, 1395.8, 1774.5, 1375.3, 1795.3, 1362.3, 1808.5, 1353.1, 1826.8, 1337.2, 1863, 1294.5, 1884.1, 1276.5, 1910.5, 1258.5, 1936.5, 1247.6, 1956, 1241, 1980.3, 1237, 2004.2, 1234.9, 2550.6, 1207.2, 2797.5, 1158.8, 2817.5, 1155],
  randweg: [3441.5, 688, 3456.1, 688, 3487.3, 680.5, 4234.3, 471.6, 4288, 455.4, 4413.6, 414.7, 4444.9, 407.6, 4481.1, 404.6, 4509.2, 408.4, 4536.6, 414.6, 4566.4, 425.5, 4595.9, 445.5, 4656.9, 497.4, 4689.4, 527.2, 4751.9, 589.4, 4790, 630.9, 4831.7, 679.4, 4861.9, 717, 4928.8, 807.8, 4947.1, 840.7, 4969.6, 913.4, 4985, 934.6, 5001.9, 951.9, 5013, 963] };
export const ROTONDE = [1666, 1416, 21.5]; // midden en straal van de turborotonde, tot het hart van de rijbaan
export const BRUGWEG = [2874, 2865, 2879, 2919], EINDE = 2919; // de Brugweg, en het laatste stuk vlak voor de Middelburgseweg. Daar zit de knip
// AANNAMES: de gemeente noemt geen snelheid. SNEL: gemiddelde snelheid in km/u op de nieuwe weg (60 toegestaan). BREED: op de Middelburgseweg en de Zwarteweg als die 7 meter breed zijn; dat is wat de hoofdwegen in de maquette ook halen. HOEK: seconden die een kruispunt of rotonde kost.
// TRAAG: hoeveel langer je over de Brugweg doet als hij opnieuw is ingericht, met om de 100 meter een plateau (voorlopig ontwerp, juli 2026): gemiddeld 25 km/u in plaats van 32. De gemeente wil in het najaar van 2027 beginnen, dus dit zit in elke keuze.
// RUIM: dezelfde weg als je op de Brugweg nog net zo doorrijdt als nu, en als het er heel langzaam gaat (22 km/u). Zonder knip hangt de uitkomst daar sterk van af
export const SNEL = 52, BREED = 40, HOEK = 7, TRAAG = 1.25, RUIM = [1, 1.45];
export const MIDDELBURG = [4352, 4279, 4300, 4340, 4289, 4349, 4294, 4339, 4327], ZWARTE = [4190, 4152, 4220, 4195]; // de stukken Middelburgseweg en Zwarteweg die bij de route naar de N207 breder worden, in de richting van Reeuwijk
const N207 = { vak: 1888, deel: .298 }, NAAR = 3770, BREDER = [...MIDDELBURG, ...ZWARTE]; // waar de rotonde op de N207 ligt, en de knoop op de Middelburgseweg
const BLOEM = 1247, NIEUWDORP = 3064, A12 = { uit: 2646, in: 2649, poort: 2 }; // knopen van het net
const lang = p => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };

// Zet alles in het net, dicht (met nummers na de bestaande vakken). Geeft de nummers terug:
//   weg      de twee nieuwe wegen
//   buiten   de Reeuwijkse Randweg en de aansluiting Reeuwijk van de A12. Die liggen buiten de maquette, maar zonder die wegen is de route langs de A12 niet te beoordelen. Lengtes uit het NWB, met 55 km/u op de randweg en 95 op de A12 (AANNAME)
//            Ze krijgen geen eigen straatnaam: elke naam erbij verschuift de loting van de voorkeuren per straat (Net.soorten in verkeer.js), en dan verandert het verkeer in heel Waddinxveen een beetje mee
//   breder   [vak, seconden] van de stukken die breder worden
export function polderweg(d, { snel = SNEL, breed = BREED, hoek = HOEK } = {}) {
  const dicht = [], knoop = (x, y) => d.knopen.push([x, y]) - 1, leg = (a, b, t, r, naam, open) => { const i = d.vakken.push([a, b, t, r, d.namen.includes(naam) ? d.namen.indexOf(naam) : d.namen.push(naam) - 1, 0]) - 1; if (!open) dicht.push(i); return i; };
  const [a, b, t, r, n] = d.vakken[N207.vak], p = i => d.knopen[i], x = knoop(...[0, 1].map(i => p(a)[i] + (p(b)[i] - p(a)[i]) * N207.deel)); d.vakken[N207.vak] = [a, x, t * N207.deel, r, n, 0]; leg(x, b, t * (1 - N207.deel), r, d.namen[n], true);
  const weg = { n207: leg(x, NAAR, (lang(LIJN.n207) + 45) / snel * 3.6 + 2 * hoek, 0, 'Nieuwe weg'), randweg: leg(BLOEM, NIEUWDORP, (lang(LIJN.randweg) + 65) / snel * 3.6 + 2 * hoek, 0, 'Nieuwe weg') };
  // de A12 loopt nu tot voorbij Reeuwijk door: eerst de bestaande poort (open), dan de aansluiting en de randweg (dicht)
  const [ver, van, af] = [knoop(6550, 2700), knoop(6560, 2690), knoop(6250, 2310)]; leg(A12.uit, ver, 90, 1, 'Rijksweg A12', true); leg(van, A12.in, 15, 1, 'Rijksweg A12', true); const P = d.poorten[A12.poort]; P[1] = ver; P[2] = van;
  const buiten = [leg(NIEUWDORP, af, 1910 / 55 * 3.6 + 2 * hoek, 0, 'Nieuwe weg'), leg(A12.uit, af, 100, 1, 'Rijksweg A12'), leg(van, af, 30, 1, 'Rijksweg A12'), leg(af, A12.in, 30, 1, 'Rijksweg A12'), leg(af, ver, 30, 1, 'Rijksweg A12')];
  d.dicht = [...d.dicht, ...dicht]; return { weg, buiten, breder: BREDER.map(i => [i, Math.hypot(p(d.vakken[i][0])[0] - p(d.vakken[i][1])[0], p(d.vakken[i][0])[1] - p(d.vakken[i][1])[1]) / breed * 3.6]) };
}
