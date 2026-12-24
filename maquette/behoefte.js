// Scholen, zorg en groen: wat heeft de wijk nodig en in welk jaar. Alles hier is rekenwerk zonder beeld (toets: pipeline/toets-voorzieningen.mjs). De bronnen met links staan in de plantekst (index.html, #zorgbron).
import { START, EIND } from './planning.js';

export const NORM = {
  inwoners: 2.1,         // per woning. AANNAME, net onder het gemiddelde van Waddinxveen omdat er vooral appartementen komen
  belangstelling: .95,   // deel van de kinderen dat in de wijk naar school gaat (huisvestingsplan onderwijs 2025-2029)
  over: 60,              // zoveel leerlingen passen er nog bij De Kleurrijk, de dichtstbijzijnde school: 304 m2 over in 2036 (huisvestingsplan), ongeveer 5 m2 per leerling
  school: 250,           // leerlingen per school. De eerste twee krijgen samen ruimte voor 500, de derde voor 250 (huisvestingsplan)
  minimum: 145,          // met minder leerlingen mag een school in Waddinxveen op den duur niet blijven bestaan (opheffingsnorm 2023-2028, Staatscourant 2022, 28567)
  huisarts: 2095,        // patiënten per huisarts (normpraktijk van de Nederlandse Zorgautoriteit)
  zonder: 1000,          // inwoners van Waddinxveen die nu al geen huisarts vinden (raadsvergadering april 2025)
  artsen: 3,             // zoveel huisartsen passen er in de 600 m2 uit het plan (Landelijke Huisartsen Vereniging: 190 m2 per huisarts)
  groen: 75,             // m2 openbaar groen per woning: richtgetal, geen wet (Natuur & Milieu, 2024)
};
// leerlingen per 100 woningen in nieuwe Nederlandse buurten, zelf berekend uit de buurtcijfers van het CBS over 2024. Hoe meer appartementen, hoe minder kinderen. De laatste is de rekenregel van de gemeente
export const KIND = { 8: 'Bijna alleen appartementen', 17: 'Vooral appartementen', 30: 'Appartementen en eengezinswoningen door elkaar', 50: 'De rekenregel van de gemeente' };
export const KIND_START = 17;
// prognose van de gemeente voor de Noordkade, leerlingen per jaar (huisvestingsplan onderwijs 2025-2029)
export const PROGNOSE = [[2026, 113], [2028, 277], [2030, 465], [2032, 672], [2034, 708], [2036, 734], [2038, 721], [2040, 685], [2042, 648], [2044, 613]];

// Wat er in de wijk komt. gepland: jaar in het uitvoeringsprogramma (stedenbouwkundig plan pagina 11). Voor het gezondheidscentrum noemt het plan geen jaar.
// veld: het bouwveld waar de maquette het neerzet. Het plan noemt geen plek, wel zones waar een maatschappelijke functie kan komen (pagina 88): de bouwvelden 9, 12, 27, 28, 32 en 33. Welke het worden is een AANNAME, zo gekozen dat de bouw daar op tijd begint
export const PLEK = { s1: { soort: 'school', naam: 'Eerste school', gepland: 2030, veld: 32 }, s2: { soort: 'school', naam: 'Tweede school', gepland: 2030, veld: 33 }, s3: { soort: 'school', naam: 'Derde school', gepland: 2035, veld: 9 }, zorg: { soort: 'zorg', naam: 'Gezondheidscentrum', kort: 'Huisartsen', gepland: null, veld: 12 } };
export const ZONE = [9, 12, 27, 28, 32, 33];
// m2 openbaar groen per deelgebied in het plan (pagina 121). Bij M noord telt de tabel in het plan niet op; 18.746 volgt uit het totaal van het gebied
export const GROEN_DEEL = { 'S noord': 9195, 'M noord': 18746, 'L': 14021, 'M zuid': 5845, 'S zuid': 8698 };

// basisscholen en huisartsen die er nu zijn: [naam, x, y, vanaf, tot]. Adressen van de scholen en huisartsenpraktijken zelf, plekken uit de BAG. Adressen buiten de maquette tellen mee vanaf de rand
export const BESTAAND = {
  school: [['De Kleurrijk', 1220, 1905], ['De Regenboog', 974, 1631], ['Koning Willem-Alexanderschool', 1007, 1609], ['Theo Thijssenschool', 1395, 887], ['Theo Thijssenschool (Kerkstraat)', 383, 1087], ['Bethelschool', 626, 1986], ['Rehobothschool', 208, 480], ['KC de KAS', 82, 32],
    ['Dick Brunaschool', 478, -843], ['Dick Brunaschool', 554, -938], ['CBS TOV', -89, -828], ['Dick Brunaschool en De Gouwe, tijdelijk', 930, 158, 0, 2031], ['De Gouwe', 265, 696, 2031]], // De Gouwe verhuist volgens planning in 2031 naar sportpark De Sniep. Plek afgelezen van de kaart van de gemeente
  zorg: [['huisartsen Kastanjelaan', 695, 439], ['huisartsen Weidezoom', 389, 2064], ['huisartsen Limaweg', 703, 362], ['huisartsen Souburghlaan', 1404, 1083], ['huisartsen Mozartlaan', 611, 1202], ['huisartsen Parklaan', 723, -1002]],
};

export const leerlingen = (won, kind) => won * kind / 100 * NORM.belangstelling;
// eerste moment waarop f de drempel haalt, of null als dat niet gebeurt. f groeit alleen maar
export function wanneer(f, drempel) { if (f(EIND) < drempel - 1e-6) return null; let a = START, b = EIND; if (f(a) >= drempel - 1e-6) return a; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(m) < drempel - 1e-6) a = m; else b = m; } return b; }

// won: functie die per jaar het aantal nieuwe woningen geeft
export function behoefte(won, kind) {
  const lln = t => leerlingen(won(t), kind), arts = t => (NORM.zonder + won(t) * NORM.inwoners) / NORM.huisarts, S = NORM.school;
  return { lln, arts,
    nodig: { s1: wanneer(lln, NORM.over + .5), s2: wanneer(lln, S + .5), s3: wanneer(lln, 2 * S + .5), zorg: wanneer(arts, 1) }, // een eigen huisarts is nodig zodra er één praktijk vol zit
    genoeg: { s1: wanneer(lln, NORM.minimum), s2: wanneer(lln, 2 * NORM.minimum), s3: wanneer(lln, 3 * NORM.minimum) } }; // vanaf hier heeft elke school genoeg leerlingen om te blijven bestaan
}
