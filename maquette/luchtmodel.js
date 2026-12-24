// Luchtkwaliteit langs de straat, als jaargemiddelde. Standaardrekenmethode 1 voor wegen in de bebouwde kom (Regeling beoordeling luchtkwaliteit 2007, bijlage 1; hetzelfde model als CAR).
// Alleen wat het verkeer in de straat zelf bijdraagt. De rest van de stikstofdioxide en het fijnstof komt van verder weg: snelwegen, industrie, landbouw, het buitenland.
export const GRENS = { no2: 20, pm25: 10 }, ADVIES = { no2: 10, pm25: 5 }; // µg/m³: Europese grens vanaf 2030, en het advies van de Wereldgezondheidsorganisatie (2021)
export const NIBM = 1.2;                                                  // µg/m³: tot deze toename draagt een plan volgens de wet 'niet in betekenende mate' bij (Bkl, artikel 5.53)
export const ACHTERGROND = { no2: [10, 15], pm25: [6, 8] };                // µg/m³ in 2030 bij de meeste huizen in en om Waddinxveen (luchtonderzoek N207-Zuid, 2022)

// uitstoot in gram per kilometer bij gewoon stadsverkeer (TNO 2023 R10480; fijnstof met slijtage van banden, remmen en weg: TNO 2021)
export const UITSTOOT = { nox: { 2025: { licht: .235, middel: 2.418, zwaar: 4.322 }, 2030: { licht: .147, middel: 2.386, zwaar: 4.322 } }, pm10: { licht: .031, middel: .157, zwaar: .157 } };
// hoe goed een straat de lucht verdunt, met S de afstand tot de wegas (3,5 tot 30 meter): a·S² + b·S + c
export const STRAAT = { open: [3.1e-4, -1.82e-2, .33], bebouwd: [3.25e-4, -2.05e-2, .39], smal: [4.88e-4, -3.08e-2, .59] };
const WIND = 4.5, OZON = 45, DIRECT = .25; // gemiddelde wind (m/s) en ozon (µg/m³) in deze streek, en het deel van de uitstoot dat meteen NO2 is: AANNAMES

// vracht: [deel middelzwaar, deel zwaar]. Uitkomst: bijdrage in µg/m³ NOx (als NO2) en fijnstof
export function bijdrage({ ritten, vracht = [.02, .01], jaar = 2030, afstand = 10, straat = 'bebouwd', bomen = 1 }) {
  const S = Math.max(3.5, Math.min(30, afstand)), [a, b, c] = STRAAT[straat], theta = a * S * S + b * S + c, [m, z] = vracht, t = Math.max(0, Math.min(1, (jaar - 2025) / 5)), N = UITSTOOT.nox, f = k => N[2025][k] * (1 - t) + N[2030][k] * t;
  const maal = u => ritten / 86.4 * ((1 - m - z) * u('licht') + m * u('middel') + z * u('zwaar')) * .62 * theta * bomen * 5 / WIND; // ritten per dag · g/km / 86,4 = µg per meter per seconde
  return { nox: maal(f), pm10: maal(k => UITSTOOT.pm10[k]) };
}
// een deel van de NOx is meteen NO2, een deel wordt dat door ozon
export const no2 = nox => DIRECT * nox + .6 * OZON * nox * (1 - DIRECT) / (nox * (1 - DIRECT) + 100);
