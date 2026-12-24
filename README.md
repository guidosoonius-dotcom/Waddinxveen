# Maquette Waddinxveen

Een digitale maquette van Waddinxveen op echte open data. Je bouwt de nieuwe wijk op de Noordkade, laat een schip door
de hefbrug en ziet wat dat doet met verkeer en voorzieningen. De wijk volgt het stedenbouwkundig
plan van december 2026. Je vergelijkt ook een brug en drie tunnels op kosten en effect, met en zonder een knip in de
Noordkade. De verkeerscijfers staan naast die van Goudappel en de provincie.

Je kunt elk bouwveld veranderen: hoger, lager, een park, voorzieningen of een andere verdeling van woningen. De
maquette rekent grondprijs, bouwkosten en opbrengst mee en toetst het ontwerp aan de spelregels van het plan. Het geld
is een schatting met openbare kengetallen. Het is niet de grondexploitatie van de gemeente.

Per deelgebied zie je wanneer er scholen, huisartsen en groen moeten zijn. Je versleept de bouwjaren en de jaren waarin
een school opengaat, en ziet hoe ver bewoners moeten lopen.

Een geluidskaart laat per huis zien hoeveel verkeersgeluid erbij komt en wat een knip, een tunnel, 30 km/u of stil
asfalt scheelt. Klik op een huis en je hoort het verschil. Ook de lucht langs de straat rekent mee.

Voor een groot scherm is er een presentatie: een film van 1850 tot 2045 en een route langs tien haltes. De cijfers komen
uit dezelfde rekenmodellen als de rest van de maquette. Je opent hem met `#presentatie`.

Dit is een werkende eerste versie met een **plan** voor de volgende stappen. Lees
[`docs/plan.md`](docs/plan.md) voor de stappen, de aannames en wat nog onzeker is.

![De Noordkade in hout, de rest van Waddinxveen in karton](maquette/beeld/wijk.jpg)

## Bekijken

```
cd maquette && python3 -m http.server 8000
```

Open <http://localhost:8000>. Er is niets te installeren: three.js en het lettertype staan in `maquette/lib`.

Na één keer openen werkt de maquette ook zonder internet. `maquette/sw.js` bewaart dan alles in de browser. Met internet
krijg je altijd de nieuwste versie.

Vercel zet de map `maquette` bij elke push online. `maquette/vercel.json` houdt de pagina buiten zoekmachines.

## Wat staat waar

| Map | Wat |
|---|---|
| `maquette/index.html` | De maquette (`#maquette`) en het plan (`#plan`) |
| `maquette/verkeer.js` | Routes over het wegennet en de wachtrijformule, met alle aannames bovenaan |
| `maquette/budget.js` | Het ontwerp per bouwveld, de spelregels en de som van grond, bouw en opbrengst, met alle aannames bovenaan |
| `maquette/planning.js` | In welke jaren elk deelgebied wordt gebouwd |
| `maquette/behoefte.js` | Hoeveel leerlingen en patiënten er komen en wanneer een school of huisarts nodig is, met alle aannames bovenaan |
| `maquette/lopen.js` | De kortste looproute vanaf elke woning |
| `maquette/geluidmodel.js` | Geluid op de gevel volgens de officiële rekenregels, met alle normen en aannames bovenaan |
| `maquette/luchtmodel.js` | Stikstofdioxide en fijnstof langs de straat |
| `maquette/simulatie.js` | Auto's die rijden, remmen en wachten voor de brug |
| `maquette/wereld.js` | De 3D-scène en de drie stijlen: Karton, Avond en Kleur |
| `maquette/bouwen.js` | Bouwvelden kiezen en verslepen, varianten, en de tabbladen Geld en Bouwen |
| `maquette/voorzieningen.js` | Het tabblad Voorzieningen: tijdlijn, looproutes en groen per deelgebied |
| `maquette/geluid.js` | Het tabblad Geluid: kaart, varianten, het verschil per huis en het geluid zelf |
| `maquette/film.js` | De openingsfilm in getallen: welk jaar, waar de camera kijkt en welke tekst, per seconde |
| `maquette/presentatie.js` | De presentatie: film afspelen, de route langs tien haltes en de bediening |
| `maquette/app.js` | Bediening, tijdlijn, verkeer en losse stukken |
| `maquette/sw.js` | Laat de maquette ook zonder internet werken |
| `maquette/lib` | three.js en het lettertype Overpass, met hun licenties |
| `maquette/data` | Het gebakken datapakket, 5,5 MB |
| `pipeline` | Van open data naar datapakket, plus de Blender-scripts en de toetsen |
| `bpy-mcp` | De Blender-MCP. `.mcp.json` start hem in Claude Code |

## Data opnieuw maken

```
mkdir -p ruw && cp <plan>.pdf ruw/dosp.pdf       # het plan staat niet in deze repo, zie Bronnen
RUW=ruw bash pipeline/ophalen.sh                 # open data ophalen, ongeveer 350 MB
RUW=ruw python3 pipeline/bakken.py               # datapakket maken
RUW=ruw python3 pipeline/lopen.py                # looproutes over straten, paden en bruggen maken
node pipeline/dorp.mjs                           # hoe huidig verkeer verschuift bij een knip, brug of tunnel
RUW=ruw bash pipeline/geluid.sh                  # geluid: verkeer per straat, gebouwen en dan de geluidskaart, ongeveer 10 minuten
python3 pipeline/hefbrug.py                      # hefbrug modelleren in Blender
node pipeline/linten.mjs                         # rode linten voor de beelden berekenen
python3 pipeline/render.py wijk                  # beelden renderen (wijk of hefbrug)
python3 pipeline/plantekst.py                    # docs/plan.md maken uit de plantekst in maquette/index.html
```

## Toetsen

```
node pipeline/toets-verkeer.mjs                  # rekenregels, plus vergelijking met Goudappel en de provincie
node pipeline/toets-simulatie.mjs                # rijdende auto's tegen de wachtrijformule
node pipeline/toets-budget.mjs                   # geld en spelregels, plus vergelijking met de nota's, het EIB en het raadsvoorstel
node pipeline/toets-voorzieningen.mjs            # scholen, zorg, groen en looproutes, plus vergelijking met de gemeente en het CBS
RUW=ruw node pipeline/toets-geluid.mjs           # geluid en lucht, plus vergelijking met de provincie en het Actieplan geluid (zonder RUW alleen het model)
node pipeline/toets-presentatie.mjs              # de film: aantallen gebouwen per jaar en een rustige camera
node pipeline/ijken.mjs                          # het verkeer van nu tegen 19 telpunten (pipeline/tellingen.json)
node pipeline/bandbreedte.mjs                    # hoe gevoelig de uitkomst is voor de aannames
```

## Bronnen

Gebouwen: 3D Basisvoorziening © Kadaster (CC BY 4.0, bewerkt). Adressen en bouwjaren: BAG. Water, wegen en groen: BGT.
Wegennet: NWB. Inwoners per buurt: CBS. Alles via [PDOK](https://www.pdok.nl). De Noordkade is overgetrokken van de
proefverkaveling in het Definitief Ontwerp Stedenbouwkundig Plan en Beeldkwaliteitsplan Noordkade (gemeente
Waddinxveen, november 2026, openbaar). De raad stelde het op 9 december 2026 vast. De ritten volgen de prognose van
Goudappel uit de memo aan de raad van 4 december 2026. De drukte per straat komt uit de Gebiedsvisie Sleutelkwartier
Noord. Het aantal kinderen per woning is berekend uit de buurtcijfers van het CBS over 2024. De planning
van de scholen komt uit het stedenbouwkundig plan en het Integraal Huisvestingsplan Onderwijs van de gemeente. Geluid is
berekend met de Omgevingsregeling (bijlage IVe) en vergeleken met het Actieplan geluid 2024-2029 van de gemeente.
Snelheden: © OpenStreetMap-bijdragers. Alle bronnen staan met links in [`docs/plan.md`](docs/plan.md).
