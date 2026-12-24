"""Looprooster van 2,5 bij 2,5 meter voor de loopafstanden in de maquette -> maquette/data/lopen.json
Een byte per vak, rij voor rij vanaf linksonder. Daarna twee kaarten met vakken van 10 meter: hoeveel m2 openbaar groen er nu ligt, en straks in de Noordkade.
Gebruik: RUW=ruw python3 pipeline/lopen.py    (na ophalen.sh en bakken.py)
Lopen kan over stoepen, paden, straten, pleinen en bruggen uit de BGT. Zodra er in een deelgebied van de Noordkade woningen staan, tellen daar de straten, het groen en de nieuwe bruggen uit het stedenbouwkundig plan."""
import base64, gzip, json, os, pickle
import cv2, numpy as np
from scipy import ndimage as nd

HIER = os.path.dirname(os.path.abspath(__file__)); RUW = os.environ.get('RUW', 'ruw'); DATA = f'{HIER}/../maquette/data'
X0, Y0 = 103550, 450050; F = 2; B, H, C = 2500 * F, 2600 * F, 5  # tekenen op een halve meter, vakken van 2,5 meter
P = json.load(open(f'{DATA}/plan.json')); BGT = pickle.load(open(f'{RUW}/bgt.pkl', 'rb')); T79 = np.array(json.load(open(f'{HIER}/voorbewerk/dosp2rd.json'))['t79'])

# ---- tekenen, daarna naar vakken
def vlak(m, ringen, v=1): cv2.fillPoly(m, [np.round((np.asarray(r)[:, :2] * F - .5) * 16).astype(np.int32) for r in ringen], int(v), cv2.LINE_8, 4)
def lijn(m, p, breed, v=1): cv2.polylines(m, [np.round((np.asarray(p, float) * F - .5) * 16).astype(np.int32)], False, int(v), breed * F, cv2.LINE_8, 4)
def bgt(laag, ok):
    m = np.zeros((H, B), np.uint8)
    for soort, hoogte, g in BGT[laag]:
        if ok(soort, hoogte):
            for q in getattr(g, 'geoms', [g]):
                if q.geom_type == 'Polygon': vlak(m, [np.array(r.coords)[:, :2] - [X0, Y0] for r in (q.exterior, *q.interiors)])
    return m > 0
deel = lambda m: m.reshape(H // C, C, B // C, C).mean((1, 3))  # welk deel van elk vak

rond = lambda d: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (d, d))
breder = lambda m, r: cv2.dilate(m.astype(np.uint8), rond(2 * r * F + 1)) > 0  # r meter naar alle kanten
GROOT = {'rijbaan regionale weg', 'rijbaan autosnelweg', 'rijbaan autoweg'}
pad = bgt('wegdeel', lambda s, h: s not in GROOT and s != 'spoorbaan') | bgt('overbruggingsdeel', lambda s, h: s == 'dek') | bgt('onbegroeidterreindeel', lambda s, h: s in ('open verharding', 'gesloten verharding', 'half verhard'))
groot = bgt('wegdeel', lambda s, h: s in GROOT); pad |= groot & breder(breder(groot, 1) & bgt('wegdeel', lambda s, h: s == 'rijbaan lokale weg'), 24)  # een provinciale weg steek je alleen over bij een kruispunt
water = bgt('waterdeel', lambda s, h: True) & ~pad
kamer = np.zeros((H, B), np.uint8)
for i, k in enumerate(P['kamers']): vlak(kamer, [k['p']], i + 1)

# ---- straks, in de deelgebieden: straten, groen en binnentuinen uit het plan. Blokken en water blijven dicht
straks = np.zeros((H, B), np.uint8); nat = np.zeros((H, B), np.uint8)
for g in P['grond']: vlak(nat if g['s'] == 'water' else straks, g['p'])
for b in P['blokken']: vlak(straks, [b['p']], 0)
nat &= straks == 0
# lijnen uit het plan, in beeldpunten van de kaart op pagina 82 (dubbele grootte, net als W79 in voorbewerk/dosp_blokken.py): (deelgebied, punten)
naar = lambda x, y: ((x - 1206) / 558 * 918, (y - 152) / 1078 * 1764)  # beeldpunt van de hele pagina op 110 dpi -> kaart
S_ZUID, M_ZUID, L, M_NOORD, S_NOORD = 1, 2, 3, 4, 5
BRUG = [(M_NOORD, [(1332, 411), (1392, 404)], 'voetgangersbrug'), (L, [(1385, 553), (1466, 555)], 'fiets- en voetgangersbrug'), (M_ZUID, [(1434, 820), (1494, 824)], 'voetgangersbrug'), (S_ZUID, [(1462, 1095), (1522, 1098)], 'voetgangersbrug'), (M_NOORD, [(1436, 470), (1454, 450)], 'voetgangersbrug'), (M_NOORD, [(1640, 350), (1668, 350)], 'voetgangersbrug')]
WEG = [(S_NOORD, [(1302, 172), (1515, 172), (1517, 268)]), (S_NOORD, [(1388, 172), (1388, 292)]), (M_NOORD, [(1517, 266), (1517, 310), (1524, 328), (1524, 408)]), (M_NOORD, [(1524, 408), (1664, 410)]), (M_NOORD, [(1524, 408), (1511, 450), (1511, 545)]), (L, [(1511, 540), (1518, 555), (1546, 558), (1552, 580), (1545, 640), (1546, 680), (1533, 692)]), (L, [(1533, 692), (1662, 685)]),
       (L, [(1533, 692), (1524, 702), (1524, 765), (1535, 775), (1568, 775), (1576, 785), (1576, 800)]), (M_ZUID, [(1576, 795), (1576, 855), (1566, 865), (1546, 868), (1539, 878), (1539, 938)]), (S_ZUID, [(1579, 934), (1578, 1000), (1562, 1016), (1560, 1085), (1570, 1100), (1642, 1101)]), (M_ZUID, [(1490, 822), (1645, 830)]), (S_ZUID, [(1516, 1097), (1562, 1100)]), (S_ZUID, [(1590, 1100), (1604, 1150), (1604, 1188), (1645, 1188)]), (L, [(1463, 555), (1520, 555)])]
rd = lambda p: (np.c_[np.array([naar(*q) for q in p]), np.ones(len(p))] @ T79.T)[:, :2] - [X0, Y0]
bruggen = np.zeros((H, B), np.uint8)
for i, p, *_ in BRUG + WEG: lijn(bruggen, rd(p), 5, i)
bij = np.zeros((H, B), np.uint8); bij[(straks > 0) & (nat == 0)] = 1
# een vak hoort bij het deelgebied waarin het ligt, en bruggen en straten daarbuiten bij het deelgebied dat ze ontsluiten
hoort = np.where(kamer > 0, kamer, bruggen)

# ---- vakken: nu en straks (0 land, 1 water, 2 lopen), het deelgebied, en of er een park naast ligt
nu = np.where(deel(pad) >= .2, 2, np.where(deel(water) > .3, 1, 0))
later = np.where((deel(bij * (kamer > 0)) >= .3) | (deel(bruggen > 0) >= .3), 2, np.where(deel(nat > 0) > .3, 1, 0))
buiten = deel(kamer > 0) < .5; later = np.where(buiten & (later != 2), nu, np.maximum(later, np.where(buiten & (nu == 2), 2, 0)))
gebied = np.array([(hoort == i).reshape(H // C, C, B // C, C).sum((1, 3)) for i in range(6)])[1:]; gebied = np.where(gebied.max(0) > 0, gebied.argmax(0) + 1, 0)

# ---- groen: plekken van minstens een halve hectare (WHO: 0,5 tot 1 hectare binnen 300 meter). Stroken smaller dan 28 meter tellen niet mee, zoals bermen langs het spoor
def parken(m):
    k = cv2.morphologyEx(cv2.morphologyEx(m[::F, ::F].astype(np.uint8), cv2.MORPH_CLOSE, rond(9)), cv2.MORPH_OPEN, rond(28))  # op 1 meter
    n, lab, maat, mid = cv2.connectedComponentsWithStats(k); goed = [i for i in range(1, n) if maat[i, 4] >= 5000]
    for i in goed: print(f'  park van {maat[i, 4]} m2 bij', *np.round(mid[i]).astype(int))
    return np.kron(np.isin(lab, goed), np.ones((F, F), bool))
rand = lambda m: deel(breder(m, 8)) >= .3  # tot 8 meter ernaast
if __name__ == '__main__':
    print('groen nu'); groen = parken(bgt('begroeidterreindeel', lambda s, h: s in ('groenvoorziening', 'loofbos', 'struiken')) & (kamer == 0))
    print('groen straks'); gras = np.zeros((H, B), np.uint8)
    for g in P['grond']:
        if g['s'] == 'groen': vlak(gras, g['p'])
    gras = parken((gras > 0) & (nat == 0))
    # al het openbaar groen: plekken van minstens 200 m2 (Rijk, Groen in en om de stad 2.0) en minstens 5 meter breed
    def veelgroen(m): k = cv2.morphologyEx(m[::F, ::F].astype(np.uint8), cv2.MORPH_OPEN, rond(5)); n, lab, maat, _ = cv2.connectedComponentsWithStats(k); k = np.isin(lab, [i for i in range(1, n) if maat[i, 4] >= 200]); return np.round(k.reshape(260, 10, 250, 10).mean((1, 3)) * 100).astype(np.uint8)
    g0 = veelgroen(bgt('begroeidterreindeel', lambda s, h: s in ('groenvoorziening', 'loofbos', 'struiken'))); alles = np.zeros((H, B), np.uint8)
    for g in P['grond']:
        if g['s'] == 'groen': vlak(alles, g['p'])
    g1 = veelgroen((alles > 0) & (nat == 0)); print('openbaar groen, hectare: nu', g0.sum() / 1e4, 'straks in de Noordkade', g1.sum() / 1e4)
    park = np.where(rand(groen) & (nu == 2), 1, np.where(rand(gras) & (later == 2) & ~buiten, 2, 0))
    uit = (nu + 3 * later + 9 * gebied + 54 * park).astype(np.uint8); print('vakken om te lopen: nu', (nu == 2).sum(), 'straks', (later == 2).sum(), 'bij een park', (park == 1).sum(), (park == 2).sum())
    z = gzip.compress(uit.tobytes() + g0.tobytes() + g1.tobytes(), 9, mtime=0); open(f'{DATA}/lopen.json', 'w').write(json.dumps({'gzip': base64.b64encode(z).decode()})); print('lopen.json', os.path.getsize(f'{DATA}/lopen.json') // 1024, 'kB')
