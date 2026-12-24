# Maquette Waddinxveen

Een digitale maquette van Waddinxveen op echte open data. Je bouwt de nieuwe wijk op de Noordkade, laat een schip door
de hefbrug en ziet wat dat doet met verkeer en voorzieningen. Je vergelijkt ook een brug en twee tunnels op kosten en
effect.

Dit is een werkende **mockup** met een **plan**. De volledige maquette moet nog gebouwd worden. Lees
[`docs/plan.md`](docs/plan.md) voor de stappen, de aannames en de open vragen.

![De Noordkade in hout, de rest van Waddinxveen in karton](maquette/beeld/wijk.jpg)

## Bekijken

```
cd maquette && python3 -m http.server 8000
```

Open <http://localhost:8000>. Er is niets te installeren; three.js komt van een CDN.

## Wat staat waar

| Map | Wat |
|---|---|
| `maquette/index.html` | De mockup (`#maquette`) en het plan (`#plan`) |
| `maquette/verkeer.js` | Routes over het wegennet en de wachtrijformule, met alle aannames bovenaan |
| `maquette/simulatie.js` | Auto's die rijden, remmen en wachten voor de brug |
| `maquette/wereld.js` | De 3D-scène en de drie stijlen: Karton, Avond en Kleur |
| `maquette/app.js` | Bediening, tijdlijn, voorzieningen en zelf bouwen |
| `maquette/data` | Het gebakken datapakket, 3,3 MB |
| `pipeline` | Van open data naar datapakket, plus de Blender-scripts en de toetsen |
| `bpy-mcp` | De Blender-MCP. `.mcp.json` start hem in Claude Code |

## Data opnieuw maken

```
RUW=ruw bash pipeline/ophalen.sh                 # open data ophalen, ongeveer 350 MB
RUW=ruw python3 pipeline/bakken.py               # datapakket maken
python3 pipeline/hefbrug.py                      # hefbrug modelleren in Blender
python3 pipeline/render.py wijk                  # beelden renderen (wijk of hefbrug)
```

## Toetsen

```
node pipeline/toets-verkeer.mjs
node pipeline/toets-simulatie.mjs
```

## Bronnen

Gebouwen: 3D Basisvoorziening © Kadaster (CC BY 4.0, bewerkt). Adressen en bouwjaren: BAG. Water, wegen en groen: BGT.
Wegennet: NWB. Alles via [PDOK](https://www.pdok.nl). De Noordkade is overgenomen van de plankaart in de
[stedenbouwkundige visie van november 2021](https://www.waddinxveen.nl/wp-content/uploads/2022/11/noordkade-stedenbouwkundige-visie-november-2021_0.pdf).
De nieuwere kaart van december 2026 zit er nog niet in.
