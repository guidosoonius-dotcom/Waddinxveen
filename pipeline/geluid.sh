#!/bin/bash
# RUW=ruw bash pipeline/geluid.sh — maakt maquette/data/geluid.json, na bakken.py en dorp.mjs. Ongeveer 10 minuten op 4 kernen
set -euo pipefail
cd "$(dirname "$0")/.."; export RUW=${RUW:-ruw}
python3 pipeline/geluid.py adressen      # autoritten verdelen over de echte adressen
node pipeline/straten.mjs                # verkeer per straat, nu en vanaf 2030
python3 pipeline/geluid.py rooster       # gebouwen, bodem, wegen en de punten op de gevels
node pipeline/geluid.mjs gevel           # hoeveel elke weg bijdraagt op elke gevel
node pipeline/geluid.mjs tapijt-voor     # en op straat, zonder de wijk
node pipeline/geluid.mjs tapijt-na       # en met de nieuwe blokken
node pipeline/geluidpak.mjs              # inpakken voor de browser
node pipeline/toets-geluid.mjs | tail -1
