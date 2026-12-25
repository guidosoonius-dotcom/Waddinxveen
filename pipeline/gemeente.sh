#!/bin/bash
# RUW=ruw bash pipeline/gemeente.sh — heel Waddinxveen, na ophalen.sh en bakken.py en voor geluid.sh. Haalt open data op (1,7 GB, blijft buiten git)
# en maakt gemeente.json (de plaat om de uitsnede heen), kruispunten.json (verkeer in elke straat) en scenario.json (Brugweg en Bentwoudlaan).
# Ophalen en rekenen duren samen ongeveer twintig minuten op 4 kernen
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd); RUW=$(cd "${RUW:-ruw}" && pwd); export RUW; cd "$RUW"; mkdir -p gemeente bgt_gemeente vbo_gemeente pand_gemeente gem3d
haal() { [ -s "$1" ] || { curl -sSfL --retry 3 -m 90 -o "$1.deel" "$2" && mv "$1.deel" "$1"; }; }; export -f haal
bag() { haal "$1_gemeente/$3.json" "https://service.pdok.nl/lv/bag/wfs/v2_0?service=WFS&version=2.0.0&request=GetFeature&typeNames=bag:$2&outputFormat=application/json&count=1000&startIndex=$3&srsName=EPSG:28992&bbox=100300,447200,108350,454700"; }; export -f bag
bgt() { local c=$1 i=0 u="https://api.pdok.nl/kadaster/bgt/ogc/v1/collections/$1/items?bbox=4.58927,52.01047,4.70844,52.07861&crs=http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F28992&f=json&limit=1000"
  while [ -n "$u" ] && [ $i -lt 200 ]; do haal "bgt_gemeente/${c}_$i.json" "$u"; u=$(python3 -I -c "import json,sys;d=json.load(open(sys.argv[1]));print(next((l['href'] for l in d['links'] if l['rel']=='next'),''))" "bgt_gemeente/${c}_$i.json"); i=$((i+1)); done; echo "  $c: $i bladen"; }; export -f bgt

echo "gemeentegrens, kaart en adressen"
haal gemeente/gemeenten.json 'https://service.pdok.nl/cbs/wijkenbuurten/2024/wfs/v1_0?service=WFS&version=2.0.0&request=GetFeature&typeName=wijkenbuurten:gemeenten&outputFormat=application/json&srsName=EPSG:28992&count=50&bbox=104000,450000,105000,451000,urn:ogc:def:crs:EPSG::28992'
python3 -I - <<'P'
import json
g = next(q['geometry'] for q in json.load(open('gemeente/gemeenten.json'))['features'] if q['properties']['gemeentenaam'] == 'Waddinxveen')
if g['type'] == 'MultiPolygon': g = {'type': 'Polygon', 'coordinates': max(g['coordinates'], key=lambda p: len(p[0]))}
json.dump(g, open('gemeente/grens.json', 'w'))
P
printf '%s\n' waterdeel wegdeel begroeidterreindeel onbegroeidterreindeel overbruggingsdeel spoor | xargs -P 4 -I{} bash -euo pipefail -c 'bgt {}'
seq 0 1000 19000 | xargs -P 4 -I{} bash -euo pipefail -c 'bag vbo verblijfsobject {}'
seq 0 1000 43000 | xargs -P 4 -I{} bash -euo pipefail -c 'bag pand pand {}'

echo "gebouwen"
[ -e gem3d/npm ] || ln -s ../npm gem3d/npm
if [ ! -s gem3d/geb.npy ]; then cp ts.json gem3d/; (export RUW="$RUW/gem3d"; cd gem3d; python3 "$H/voorbewerk/gebouwen_tegels.py" 100300 447200 108300 454700; node "$H/voorbewerk/gebouwen_uitpakken.mjs"; python3 "$H/voorbewerk/gebouwen_rd.py"); fi

cd "$H/.."
echo "verkeer in elke straat"
python3 pipeline/gemeente.py adressen kaart    # autoritten over de echte adressen, en de kaart inlezen
node pipeline/straten.mjs                      # verkeer per straat en per kruispunt: nu, straks en bij elke keuze. Ongeveer 8 minuten
echo "de plaat"
python3 pipeline/gemeente.py gebouwen grond schaduw && python3 pipeline/gemeente.py pak
node pipeline/kruispakket.mjs                  # kruispunten en bouwplannen inpakken voor de browser
echo "Brugweg en Bentwoudlaan"
python3 pipeline/scenario.py brugweg west      # gebouwen, bodem en wegen langs beide wegen
node pipeline/scenario.mjs                     # geluid op de gevels
node pipeline/toets-kruispunten.mjs | tail -1
