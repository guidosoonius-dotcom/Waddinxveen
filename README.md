# Maquette Waddinxveen

Een digitale maquette van Waddinxveen op echte open data. Je bouwt de nieuwe wijk op de Noordkade, laat een schip door
de hefbrug en ziet wat dat doet met verkeer en voorzieningen. De wijk volgt het stedenbouwkundig
plan van december 2026. Je vergelijkt ook een brug en drie tunnels op kosten en effect, met en zonder een knip in de
Noordkade. De verkeerscijfers staan naast die van Goudappel en de provincie.

Dit is een werkende eerste versie met een **plan** voor de volgende stappen. Lees
[`docs/plan.md`](docs/plan.md) voor de stappen, de aannames en wat nog onzeker is.

![De Noordkade in hout, de rest van Waddinxveen in karton](maquette/beeld/wijk.jpg)

## Bekijken

```
cd maquette && python3 -m http.server 8000
```

Open <http://localhost:8000>. Er is niets te installeren; three.js komt van een CDN.

## Wat staat waar

| Map | Wat |
|---|---|
| `maquette/index.html` | De maquette (`#maquette`) en het plan (`#plan`) |
| `maquette/verkeer.js` | Routes over het wegennet en de wachtrijformule, met alle aannames bovenaan |
| `maquette/simulatie.js` | Auto's die rijden, remmen en wachten voor de brug |
| `maquette/wereld.js` | De 3D-scène en de drie stijlen: Karton, Avond en Kleur |
| `maquette/app.js` | Bediening, tijdlijn, voorzieningen en zelf bouwen |
| `maquette/data` | Het gebakken datapakket, 3,9 MB |
| `pipeline` | Van open data naar datapakket, plus de Blender-scripts en de toetsen |
| `bpy-mcp` | De Blender-MCP. `.mcp.json` start hem in Claude Code |

## Data opnieuw maken

```
mkdir -p ruw && cp <plan>.pdf ruw/dosp.pdf       # het plan staat niet in deze repo, zie Bronnen
RUW=ruw bash pipeline/ophalen.sh                 # open data ophalen, ongeveer 350 MB
RUW=ruw python3 pipeline/bakken.py               # datapakket maken
node pipeline/dorp.mjs                           # hoe huidig verkeer verschuift bij een knip, brug of tunnel
python3 pipeline/hefbrug.py                      # hefbrug modelleren in Blender
node pipeline/linten.mjs                         # rode linten voor de beelden berekenen
python3 pipeline/render.py wijk                  # beelden renderen (wijk of hefbrug)
python3 pipeline/plantekst.py                    # docs/plan.md maken uit de plantekst in maquette/index.html
```

## Toetsen

```
node pipeline/toets-verkeer.mjs                  # rekenregels, plus vergelijking met Goudappel en de provincie
node pipeline/toets-simulatie.mjs                # rijdende auto's tegen de wachtrijformule
node pipeline/ijken.mjs                          # het verkeer van nu tegen 19 telpunten (pipeline/tellingen.json)
node pipeline/bandbreedte.mjs                    # hoe gevoelig de uitkomst is voor de aannames
```

## Bronnen

Gebouwen: 3D Basisvoorziening © Kadaster (CC BY 4.0, bewerkt). Adressen en bouwjaren: BAG. Water, wegen en groen: BGT.
Wegennet: NWB. Inwoners per buurt: CBS. Alles via [PDOK](https://www.pdok.nl). De Noordkade is overgetrokken van de
proefverkaveling in het Definitief Ontwerp Stedenbouwkundig Plan en Beeldkwaliteitsplan Noordkade (gemeente
Waddinxveen, november 2026, openbaar). De raad stelde het op 9 december 2026 vast. De ritten volgen de prognose van
Goudappel uit de memo aan de raad van 4 december 2026. De drukte per straat komt uit de Gebiedsvisie Sleutelkwartier
Noord. Alle bronnen voor het verkeer staan met links in [`docs/plan.md`](docs/plan.md).
