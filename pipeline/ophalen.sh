#!/bin/bash
# Haalt alle open data op en maakt er de bestanden van die bakken.py nodig heeft.
# Gebruik: RUW=ruw bash pipeline/ophalen.sh    (ongeveer 350 MB, blijft buiten git)
# Nodig: curl, pdfimages (poppler), node, en python met numpy scipy shapely pyproj opencv-python-headless pillow
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd); mkdir -p "${RUW:=ruw}"; RUW=$(cd "$RUW" && pwd); export RUW; cd "$RUW"; mkdir -p bgt vbo nwb npm
VAK=103550,450050,106050,452650
haal() { curl -sSfL --retry 3 -m 90 -o "$1" "$2"; }; export -f haal

bgt() { local c=$1 i=0 u="https://api.pdok.nl/kadaster/bgt/ogc/v1/collections/$1/items?bbox=4.6335,52.0338,4.6765,52.0618&crs=http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F28992&f=json&limit=1000"
  while [ -n "$u" ] && [ $i -lt 40 ]; do haal "bgt/${c}_$i.json" "$u"; u=$(python3 -I -c "import json,sys;d=json.load(open(sys.argv[1]));print(next((l['href'] for l in d['links'] if l['rel']=='next'),''))" "bgt/${c}_$i.json"); i=$((i+1)); done; echo "  $c: $i bladen"; }
export -f bgt
echo "kaarten"
printf '%s\n' waterdeel wegdeel begroeidterreindeel onbegroeidterreindeel overbruggingsdeel vegetatieobject_punt spoor | xargs -P 4 -I{} bash -euo pipefail -c 'bgt {}'
seq 0 1000 14000 | xargs -P 4 -I{} bash -c "haal vbo/{}.json 'https://service.pdok.nl/lv/bag/wfs/v2_0?service=WFS&version=2.0.0&request=GetFeature&typeNames=bag:verblijfsobject&outputFormat=application/json&count=1000&startIndex={}&srsName=EPSG:28992&bbox=$VAK,EPSG:28992'"
seq 0 1000 7000 | xargs -P 4 -I{} bash -c "haal nwb/{}.json 'https://service.pdok.nl/rws/nationaal-wegenbestand-wegen/wfs/v1_0?service=WFS&version=2.0.0&request=GetFeature&typeNames=nwbwegen:wegvakken&srsName=EPSG:28992&outputFormat=application/json&count=1000&startIndex={}&bbox=100300,447200,108400,454700,EPSG:28992'"
python3 -I -c "import json,glob; S={q['properties']['wvkId']:q for f in sorted(glob.glob('nwb/*.json')) for q in json.load(open(f))['features']}; json.dump(list(S.values()),open('nwb_all.json','w')); print('  wegvakken',len(S))"
echo "gebouwen"
haal ts.json https://api.pdok.nl/kadaster/3d-basisvoorziening/ogc/v1/collections/gebouwen/3dtiles
python3 "$H/voorbewerk/gebouwen_tegels.py" ${VAK//,/ }
[ -d npm/node_modules/meshoptimizer ] || npm install --prefix npm --silent meshoptimizer
node "$H/voorbewerk/gebouwen_uitpakken.mjs"
echo "plankaart"
haal visie.pdf https://www.waddinxveen.nl/wp-content/uploads/2022/11/noordkade-stedenbouwkundige-visie-november-2021_0.pdf
pdfimages -png -f 59 -l 59 visie.pdf plan && mv plan-000.png plankaart.png
python3 "$H/voorbewerk/bgt_inlezen.py" & python3 "$H/voorbewerk/plankaart_kleuren.py"; python3 "$H/voorbewerk/plankaart_ijken.py"; python3 "$H/voorbewerk/plankaart_blokken.py"; wait
echo "klaar: draai nu RUW=$RUW python3 pipeline/bakken.py"
