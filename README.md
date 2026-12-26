# Maquette Waddinxveen

Waddinxveen verandert. Deze digitale maquette laat vooraf zien wat vier plannen doen met het verkeer, het geluid en de
buurt: de nieuwe wijk op de Noordkade, een oplossing voor de drukke Brugweg, de nieuwe Bentwoudlaan en de hefbrug die
maanden dichtgaat voor onderhoud. Alles rust op open data en openbare stukken, zonder oordeel over de plannen.

Op de Noordkade bouw je de wijk uit het stedenbouwkundig plan van december 2026, laat je een schip door de hefbrug en
zie je hoe lang de rij wordt en hoe die door het verkeerslicht op de N207 weer oplost. Je vergelijkt een brug en drie
tunnels op kosten en effect, met en zonder een knip in de weg. De verkeerscijfers staan naast die van Goudappel en de
provincie.

Je kunt elk bouwveld veranderen: hoger, lager, een park, voorzieningen of een andere verdeling van woningen. De
maquette rekent grondprijs, bouwkosten en opbrengst mee en toetst het ontwerp aan de spelregels van het plan. Het geld
is een schatting met openbare kengetallen. Het is niet de grondexploitatie van de gemeente.

Per deelgebied zie je wanneer er scholen, huisartsen en groen moeten zijn. Je versleept de bouwjaren en de jaren waarin
een school opengaat, en ziet hoe ver bewoners moeten lopen.

Een geluidskaart laat per huis zien hoeveel verkeersgeluid erbij komt en wat een knip, een tunnel, 30 km/u of stil
asfalt scheelt. Klik op een huis en je hoort het verschil. Ook de lucht langs de straat rekent mee.

Met **Heel Waddinxveen** zoom je uit naar de hele gemeente. Je ziet per kruispunt of de spits erdoor past, nu en in elk
jaar tot 2045, met zestien bouwplannen die je aan en uit zet. Drie onderwerpen hebben een eigen vraag: een nieuwe weg bij
de Brugweg, de Bentwoudlaan langs de westkant en de hefbrug als die maanden dicht is. Je ziet wie er rijdt, waar het
drukker en rustiger wordt, en hoe het is als je er voor de deur staat. Direct openen kan met `#heel`, `#heel-brugweg`,
`#heel-bentwoudlaan` en `#heel-hefbrug`.

De site opent op het beginscherm van de presentatie. Je kiest een van de vier plannen en loopt langs een vaste route, ook
op een groot scherm. De Noordkade begint met een film van 1850 tot 2045. De cijfers komen uit dezelfde rekenmodellen als de
rest van de maquette. Met Zelf aan de slag ga je naar de maquette. Die open je ook rechtstreeks, met `#maquette`.

Lees [`docs/plan.md`](docs/plan.md) voor de uitkomsten, de aannames, de bronnen en wat nog onzeker is.

Klopt het wel? Op de pagina Cijfers en bronnen staan onder `#kritisch` de kritische vragen, en een tabel met de maquette
naast de cijfers van de gemeente, de provincie en Goudappel. Ook waar die niet met elkaar kloppen.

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
| `maquette/index.html` | Het beginscherm, de maquette (`#maquette`) en de pagina Cijfers en bronnen (`#plan`) |
| `maquette/verkeer.js` | Routes over het wegennet en de wachtrijformule, met alle aannames bovenaan |
| `maquette/kruispunten.js` | Hoeveel auto's er in de spits door een rotonde, verkeerslicht of voorrangskruispunt passen, met alle aannames bovenaan |
| `maquette/stromen.js` | Verkeer in elke straat van de gemeente: per jaar, per bouwplan en per keuze |
| `maquette/budget.js` | Het ontwerp per bouwveld, de spelregels en de som van grond, bouw en opbrengst, met alle aannames bovenaan |
| `maquette/planning.js` | In welke jaren elk deelgebied wordt gebouwd |
| `maquette/behoefte.js` | Hoeveel leerlingen en patiënten er komen en wanneer een school of huisarts nodig is, met alle aannames bovenaan |
| `maquette/lopen.js` | De kortste looproute vanaf elke woning |
| `maquette/geluidmodel.js` | Geluid op de gevel volgens de officiële rekenregels, met alle normen en aannames bovenaan |
| `maquette/luchtmodel.js` | Stikstofdioxide en fijnstof langs de straat |
| `maquette/simulatie.js` | Auto's die rijden, remmen en wachten voor de brug en het verkeerslicht |
| `maquette/wereld.js` | De 3D-scène en de drie stijlen: Karton, Avond en Kleur |
| `maquette/bouwen.js` | Bouwvelden kiezen en verslepen, varianten, en de tabbladen Geld en Bouwen |
| `maquette/voorzieningen.js` | Het tabblad Voorzieningen: tijdlijn, looproutes en groen per deelgebied |
| `maquette/geluid.js` | Het tabblad Geluid: kaart, varianten, het verschil per huis en het geluid zelf |
| `maquette/gemeente.js` | Heel Waddinxveen: kruispunten aanklikken, bouwplannen aan en uit, en zelf een plan neerzetten |
| `maquette/gemeentebeeld.js` | De wegen, wachtrijen en rijdende auto's op de kaart van de hele gemeente |
| `maquette/omgeving.js` | Gebouwen, water en groen buiten de kern. Laadt pas als je Heel Waddinxveen opent |
| `maquette/scenario.js` | De vragen over de Brugweg, de Bentwoudlaan en de afgesloten hefbrug: keuzes, wie er rijdt en wat er verandert |
| `maquette/deur.js` | Voor de deur: verkeer dat langskomt, met geluid |
| `maquette/pont.js` | Bij de afgesloten hefbrug: een pont met fietsers en een schip onder de brug |
| `maquette/film.js` | De openingsfilm in getallen: welk jaar, waar de camera kijkt en welke tekst, per seconde |
| `maquette/presentatie.js` | De presentatie: kiezen uit vier plannen, de film, de route over de Noordkade en de bediening |
| `maquette/verhalen.js` | De presentaties over de Brugweg, de Bentwoudlaan en de hefbrug |
| `maquette/muziek.js` | De achtergrondmuziek bij de presentatie: begint na een tik, gaat zachter op de haltes en zwijgt als je het verkeer hoort |
| `maquette/app.js` | Bediening, tijdlijn, verkeer en losse stukken |
| `maquette/sw.js` | Laat de maquette ook zonder internet werken |
| `maquette/lib` | three.js en het lettertype Overpass, met hun licenties |
| `maquette/muziek` | Het muziekstuk Rustig water, gemaakt met Suno |
| `maquette/data` | Het gebakken datapakket, 8,5 MB. Daarvan laadt 3 MB pas bij Heel Waddinxveen |
| `pipeline` | Van open data naar datapakket, plus de Blender-scripts en de toetsen |
| `bpy-mcp` | De Blender-MCP. `.mcp.json` start hem in Claude Code |

## Data opnieuw maken

```
mkdir -p ruw && cp <plan>.pdf ruw/dosp.pdf       # het plan staat niet in deze repo, zie Bronnen
RUW=ruw bash pipeline/ophalen.sh                 # open data ophalen, ongeveer 350 MB
RUW=ruw python3 pipeline/bakken.py               # datapakket maken
RUW=ruw python3 pipeline/lopen.py                # looproutes over straten, paden en bruggen maken
node pipeline/dorp.mjs                           # hoe huidig verkeer verschuift bij een knip, brug of tunnel
RUW=ruw bash pipeline/gemeente.sh                # heel Waddinxveen: nog 1,7 GB open data, verkeer per straat en kruispunt, Brugweg en Bentwoudlaan, ongeveer twintig minuten
RUW=ruw bash pipeline/geluid.sh                  # de geluidskaart rond de Noordkade, ongeveer 5 minuten
python3 pipeline/hefbrug.py                      # hefbrug modelleren in Blender
node pipeline/linten.mjs                         # rode linten voor de beelden berekenen
python3 pipeline/render.py wijk                  # beelden renderen (wijk of hefbrug)
python3 pipeline/muziek.py opname.wav            # van een opname achtergrondmuziek maken die zonder naad rondgaat
python3 pipeline/plantekst.py                    # docs/plan.md maken uit de pagina Cijfers en bronnen in maquette/index.html
```

## Toetsen

```
node pipeline/toets-verkeer.mjs                  # rekenregels, plus vergelijking met Goudappel en de provincie
RUW=ruw node pipeline/toets-kruispunten.mjs      # kruispunten, de wegvragen en de afgesloten hefbrug, plus vergelijking met Goudappel en de provincie
node pipeline/toets-simulatie.mjs                # rijdende auto's en het verkeerslicht tegen de wachtrijformule
node pipeline/toets-budget.mjs                   # geld en spelregels, plus vergelijking met de nota's, het EIB en het raadsvoorstel
node pipeline/toets-voorzieningen.mjs            # scholen, zorg, groen en looproutes, plus vergelijking met de gemeente en het CBS
RUW=ruw node pipeline/toets-geluid.mjs           # geluid en lucht, plus vergelijking met de provincie en het Actieplan geluid (zonder RUW alleen het model)
node pipeline/toets-presentatie.mjs              # de film: aantallen gebouwen per jaar en een rustige camera
node pipeline/toets-pagina.mjs                   # de tabellen op de pagina: staat er wat de maquette uitrekent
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
Het verkeer in de rest van de gemeente volgt de Verkeersvisie van de gemeente en het verkeersonderzoek van de
provincie bij de N207 Zuid. Snelheden: © OpenStreetMap-bijdragers. Alle bronnen staan met links in [`docs/plan.md`](docs/plan.md).
