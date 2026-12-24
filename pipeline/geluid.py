"""Invoer voor het geluidsmodel, op een rooster van 1 meter -> RUW/geluid/. De volgorde van alle stappen staat in geluid.sh

adressen  verdeelt de autoritten van elke CBS-buurt over de echte adressen (BAG), zodat ook woonstraten verkeer krijgen
rooster   hoogte van gebouwen (3D BAG en het plan), zachte bodem (BGT), wegen met wegdek (NWB, BGT) en de rekenpunten op de gevels"""
import collections, glob, json, math, os, pickle, sys
import cv2, numpy as np, shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

HIER = os.path.dirname(os.path.abspath(__file__)); RUW = os.environ.get('RUW', 'ruw'); DATA = f'{HIER}/../maquette/data'; UIT = f'{RUW}/geluid'; os.makedirs(UIT, exist_ok=True)
X0, Y0 = 103550, 450050; RAND = 300; B, H = 2500 + 2 * RAND, 2600 + 2 * RAND  # 300 meter buiten de uitsnede telt nog mee
STAP = set(sys.argv[1:]) or {'adressen', 'rooster'}
exec(open(f'{HIER}/wegennet.py').read())
NET = json.load(open(f'{DATA}/wegennet.json')); NAAM = NET['namen']


def adressen():
    S = {}
    for f in sorted(glob.glob(f'{RUW}/vbo/*.json')):
        for q in json.load(open(f))['features']: S[q['id']] = q
    return [q for q in S.values() if q['properties']['status'].startswith('Verblijfsobject in gebruik')]


if 'adressen' in STAP:
    RITTEN = 67600  # zie ijken.mjs
    breed = wegennet(f'{RUW}/nwb_all.json', X0, Y0, X0 + 2500, Y0 + 2600, pickle.load(open(f'{RUW}/dosp.pkl', 'rb'))['straten'], f'{RUW}/buurten.json', f'{HIER}/tellingen.json', rand=RAND + 50)
    assert breed['knopen'] == NET['knopen'] and all(a[:5] == b[:5] for a, b in zip(breed['vakken'], NET['vakken'])), 'draai eerst bakken.py net'
    vorm = {i: v[5] for i, v in enumerate(breed['vakken']) if len(v) > 5}
    S = adressen(); xy = np.array([q['geometry']['coordinates'][:2] for q in S]) - [X0, Y0]; XY = np.array(NET['knopen']); goed = set(NET['scc']); P = [q['properties'] for q in S]
    woon = np.array(['woon' in p['gebruiksdoel'] for p in P]); m2 = np.array([0 if w else min(3000, p['oppervlakte'] or 0) * (.05 if p['gebruiksdoel'] == 'overige gebruiksfunctie' else 1) for p, w in zip(P, woon)])
    per = {b[0]: b for b in NET['buurten']}; som = sum(b[1] * 1.15 + b[2] * 1.5 for b in NET['buurten']); w = np.zeros(len(S)); bron = collections.Counter()
    for q in json.load(open(f'{RUW}/buurten.json'))['features']:
        p = q['properties']
        if p['gemeentenaam'] != 'Waddinxveen': continue
        _, inw, banen, K = per[p['buurtnaam']]; G = shape(q['geometry']); shapely.prepare(G); inb = shapely.contains_xy(G, *(xy + [X0, Y0]).T)
        buiten = [(k, g) for k, g in K if not (0 < XY[k][0] < 2500 and 0 < XY[k][1] < 2600)]; weegt = sum(g for _, g in buiten); a, b = inw * 1.15 / som * RITTEN, banen * 1.5 / som * RITTEN
        d = 0 if not (inb & woon).any() else min(1, (inb & woon).sum() / max(1, p['woningvoorraad'])) if buiten else 1; e = 1 - weegt if (inb & (m2 > 0)).any() else 0
        if d: w[inb & woon] += a * d / (inb & woon).sum()
        if e: w[inb] += b * e * m2[inb] / m2[inb].sum()
        for k, g in buiten or K: bron[k] += (a * (1 - d) + b * (1 - e)) * g / (weegt or 1)  # het deel van de buurt dat buiten de uitsnede ligt
    ix = [i for i, v in enumerate(NET['vakken']) if i in vorm and v[0] in goed and v[1] in goed]; L = [LineString(np.array(vorm[i]).reshape(-1, 2)) for i in ix]; boom = STRtree(L); straat = collections.defaultdict(list); eigen = collections.Counter()
    for j, i in enumerate(ix): straat[NAAM[NET['vakken'][i][4]]].append(j)
    for (x, y), r, p in zip(xy, w, P):
        if not r: continue
        q = Point(x, y); d, j = min(((L[j].distance(q), j) for j in straat.get(p['openbare_ruimte'], ())), default=(1e9, -1))
        if d > 90: d, j = min((L[k].distance(q), k) for k in boom.query(q.buffer(200)) if NAAM[NET['vakken'][ix[k]][4]] != 'Henegouwerweg')
        f = L[j].project(q) / max(1, L[j].length); v = NET['vakken'][ix[j]]; eigen[ix[j]] += r; bron[v[0]] += r * (1 - f); bron[v[1]] += r * f
    json.dump(dict(bron=[[int(k), round(r, 2)] for k, r in bron.items() if r > .5], eigen={int(i): round(r, 1) for i, r in eigen.items()}, vorm=vorm), open(f'{UIT}/adressen.json', 'w'))
    print('ritten vanaf adressen', round(w.sum()), 'en vanaf buiten de uitsnede', round(sum(bron.values()) - w.sum()), '|', len(bron), 'knopen')


# ---- hoe hard je mag rijden: OpenStreetMap (december 2026). Ventwegen langs een 50-weg herken je aan het weinige verkeer
V50 = {'Kerkweg-Oost', 'Juliana van Stolberglaan', 'Willem de Zwijgerlaan', 'Koningin Wilhelminasingel', 'Staringlaan', 'Dreef', 'Esdoornlaan', 'Kanaalstraat', 'Kanaaldijk', 'Chopinlaan', 'Beethovenlaan', 'Beijerincklaan', 'Zuidplaslaan', 'Verlengde Beethovenlaan', 'Nieuwe verbinding'}
PROVINCIE = {'Henegouwerweg', 'Verlengde Bentwoudlaan', 'Randenburgseweg'}  # en het Noordeinde buiten de bebouwde kom
def snelheid(n, x, y, q):
    if n in V50: return 50 if q >= 650 else 30
    if n == 'Henegouwerweg': return (50 if y < 1000 else 80) if q >= 650 else 30
    if n == 'Noordkade': return 30 if y < 1120 else 50 if y < 2153 else 60
    if n == 'Noordeinde': return 30 if y < 1540 or q < 650 else 50 if y < 2238 else 60
    if n == 'Kerkweg-West': return 50 if 560 < x < 730 else 30
    if n == 'Brugweg': return 50 if x < 1700 else 30 if x < 2600 else 60
    if n == 'Oude Dreef': return 50 if x < 680 and y < 253 else 30
    if n == 'Sniepweg': return 50 if 380 < x < 412 and 748 < y < 782 else 30
    return 80 if n == 'Verlengde Bentwoudlaan' else 60 if n == 'Randenburgseweg' else 30


if 'rooster' in STAP:
    P = json.load(open(f'{DATA}/plan.json')); S = json.load(open(f'{UIT}/straten.json')); _, _, _, voet, tris = pickle.load(open(f'{RUW}/tussen.pkl', 'rb')); BGT = pickle.load(open(f'{RUW}/bgt.pkl', 'rb'))
    leg = lambda *vorm: np.zeros(vorm or (H, B), np.uint8); px = lambda p: np.round((np.asarray(p, float)[:, :2] + RAND - .5) * 16).astype(np.int32)  # rij 0 is de zuidrand
    vlak = lambda m, ringen, v: cv2.fillPoly(m, [px(r) for r in ringen], int(v), cv2.LINE_8, 4)
    delen = lambda g: [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon']; ringen = lambda q: [np.array(r.coords)[:, :2] for r in (q.exterior, *q.interiors)]
    def bewaar(naam, m): m.tofile(f'{UIT}/{naam}.bin')

    # ---- gebouwen, in kwart meters. De uitsnede komt uit tussen.pkl; daarbuiten rechtstreeks uit de 3D-gebouwen
    hoog = leg(); D = [(z, d) for z, d, lot in tris if not 1 <= lot <= 5]; sloop = [(z, d) for z, d, lot in tris if 1 <= lot <= 5]; G3 = np.load(f'{RUW}/geb.npy'); buiten = []
    for i, _, o, n in json.load(open(f'{RUW}/geb.json')):
        p = G3[o:o + n] - [X0, Y0, 0]; c = (p[:, :2].min(0) + p[:, :2].max(0)) / 2
        if (0 < c[0] < 2500 and 0 < c[1] < 2600) or not (-RAND - 20 < c[0] < 2500 + RAND + 20 and -RAND - 20 < c[1] < 2600 + RAND + 20) or np.ptp(p[:, 2]) < 1.5: continue
        t = p.reshape(-1, 3, 3); z = t[:, :, 2].mean(1) - p[:, 2].min(); buiten += [(a, b[:, :2]) for a, b in zip(z, t)]
    def dak(m, L):
        for z, d in sorted(L, key=lambda q: q[0]): cv2.fillConvexPoly(m, px(d), min(255, round(float(z) * 4)), shift=4)
        return m
    na = dak(leg(), D + buiten); voor = dak(leg(), D + buiten + sloop); blijft = na.copy()
    for b in P['blokken']: vlak(na, [b['p']], round(b['l'] * 3.1 * 4))
    bewaar('hoog-voor', voor); bewaar('hoog-na', na); print('gebouwen', (voor > 10).sum(), 'm2 nu,', (na > 10).sum(), 'met plan')

    # ---- richting waarin een muur kijkt, voor de weerkaatsing: 1 + hoek/1,5 graad, in de rand van het gebouw
    def muren(m, ring):
        r = np.asarray(ring, float); s = 1 if ((r[:-1, 0] * r[1:, 1] - r[1:, 0] * r[:-1, 1]).sum()) > 0 else -1
        for a, b in zip(r, r[1:]):
            if np.hypot(*(b - a)) >= 1.5: cv2.polylines(m, [px([a, b])], False, 1 + int(round(math.degrees(math.atan2(-(b - a)[0] * s, (b - a)[1] * s)) % 360 / 1.5)) % 240, 3, cv2.LINE_8, 4)
    basis, plan = leg(), leg(); ring0 = lambda q: np.array(q.simplify(.3).exterior.coords)
    kamer = [Polygon(k['p']) for k in P['kamers']]; mid = lambda F: F.representative_point()
    weg_ = {i for i, F in voet.items() if not F.is_empty and any(k.contains(mid(F)) for k in kamer) and blijft[int(mid(F).y + RAND), int(mid(F).x + RAND)] <= 10}  # wat voor de nieuwe wijk verdwijnt
    for i, F in voet.items():
        for q in delen(F): muren(basis, ring0(q)); i in weg_ or muren(plan, ring0(q))
    for b in P['blokken']: muren(plan, b['p'] + b['p'][:1])
    bewaar('muur-voor', np.where(voor > 0, basis, 0).astype(np.uint8)); bewaar('muur-na', np.where(na > 0, plan, 0).astype(np.uint8))

    # ---- bodem: hoeveel procent zacht. Asfalt, bestrating en water zijn hard (0), gras en akkers zacht (100), erven half
    zacht = np.full((H, B), 50, np.uint8); tel = lambda laag, w: [vlak(zacht, [r - [X0, Y0] for r in ringen(q)], w(s)) for s, h, g in BGT[laag] if h == 0 for q in delen(g)]
    tel('begroeidterreindeel', lambda s: 100); tel('onbegroeidterreindeel', lambda s: {'erf': 50, 'zand': 100, 'onverhard': 100, 'half verhard': 50}.get(s, 0)); tel('wegdeel', lambda s: 100 if s == 'spoorbaan' else 0); tel('waterdeel', lambda s: 0)
    zacht[voor > 0] = 0; bewaar('zacht-voor', zacht); later = zacht.copy()
    for k in P['kamers']: vlak(later, [k['p']], 30)
    for g in P['grond']: vlak(later, g['p'], {'groen': 100, 'hof': 60}.get(g['s'], 0))
    later[na > 0] = 0; bewaar('zacht-na', later); print('zachte bodem', round(zacht.mean()), '% nu,', round(later.mean()), '% met plan')

    # ---- wegen: stukken van hooguit 40 meter met snelheid en wegdek. Twee lagen, zodat buurstukken elkaar niet afdekken
    W = {}
    for f in sorted(glob.glob(f'{RUW}/bgt/wegdeel_*.json')):
        for q in json.load(open(f))['features']:
            p = q['properties']
            if not p.get('eind_registratie') and not p.get('termination_date') and p['functie'].startswith(('rijbaan', 'overweg')): W[p['lokaal_id']] = (affinity.translate(shape(q['geometry']), -X0, -Y0), 'gesloten' in p['fysiek_voorkomen'])
    W = list(W.values()); boom = STRtree([w[0] for w in W]); seg = []; lagen = [np.zeros((H, B), np.int32) for _ in 'ab']; lengte = collections.Counter()
    def wegdek(n, x, y): d, j = min(((W[j][0].distance(Point(x, y)), j) for j in boom.query(Point(x, y).buffer(4))), default=(9, -1)); return W[j][1] if j >= 0 else n in V50 or n in PROVINCIE or n == 'Noordkade'
    # nummers na de vakken van het net: 4672 is de extra brug bij de Noordkade (zie Net.vakErbij in verkeer.js), 4674 de westelijke helling als er een tunnel bij de hefbrug ligt
    lijnen = {int(i): v for i, v in S['vorm'].items()}; V = len(NET['vakken']); lijnen[V] = [1646.9, 1703.3, 1709.4, 1631]
    for i, p in sorted(lijnen.items()):
        n = NAAM[NET['vakken'][i][4]] if i < V else 'Nieuwe verbinding'; p = np.array(p).reshape(-1, 2)
        for a, b in zip(p, p[1:]):
            m = max(1, math.ceil(np.hypot(*(b - a)) / 40))
            for k in range(m):
                u, w = a + (b - a) * k / m, a + (b - a) * (k + 1) / m; c = (u + w) / 2; q = max(S['nu'][i], S['straks'][i]) if i < V else 5000
                if np.hypot(*(w - u)) < .05: continue
                v = snelheid(n, *c, q); glad = True if n.startswith('Verlengde') else False if n == 'Buurtontsluiting' else wegdek(n, *c); prov = n in PROVINCIE or (n == 'Noordeinde' and c[1] > 2238)
                lengte[(v, 'asfalt' if glad else 'klinkers')] += np.hypot(*(w - u)); seg.append([*[round(float(z), 2) for z in (*u, *w)], V + 2 if i == NET['brug'] and c[0] < 1477.6 else i, v, int(glad), int(prov)])
                cv2.polylines(lagen[len(seg) % 2], [px([u, w])], False, len(seg), 3, cv2.LINE_8, 4)
    for s, m in zip('ab', lagen): bewaar('weg-' + s, m)
    print('wegen', len(seg), 'stukken;', ', '.join(f'{v} km/u {d}: {l/1000:.1f} km' for (v, d), l in sorted(lengte.items())))

    # ---- rekenpunten op de gevels van woningen, scholen en zorg: om de 5 meter, een meter voor de muur, niet waar een buurhuis tegenaan staat
    A = adressen(); dicht = cv2.dilate((voor > 8).astype(np.uint8), np.ones((1, 1), np.uint8)); per = collections.defaultdict(list); gevel = []; huis = []
    for q in A:
        d = q['properties']['gebruiksdoel']; s = 1 if 'woon' in d else 2 if 'onderwijs' in d else 3 if 'gezondheid' in d else 0
        if s: per['NL.IMBAG.Pand.' + q['properties']['pandidentificatie']].append((*(np.array(q['geometry']['coordinates'][:2]) - [X0, Y0]), s))
    def punten(ring, bezet, stap=5, uit=1.2):
        r = np.asarray(ring, float); s = 1 if ((r[:-1, 0] * r[1:, 1] - r[1:, 0] * r[:-1, 1]).sum()) > 0 else -1; R = []
        for a, b in zip(r, r[1:]):
            l = np.hypot(*(b - a))
            if l < 2: continue
            n = np.array([(b - a)[1], -(b - a)[0]]) / l * s; m = max(1, round(l / stap))
            for k in range(m):
                c = a + (b - a) * (k + .5) / m + n * uit; x, y = int(c[0] + RAND), int(c[1] + RAND)
                if 0 <= x < B and 0 <= y < H and not bezet[y, x]: R.append([round(float(c[0]), 2), round(float(c[1]), 2), round(math.degrees(math.atan2(n[1], n[0])) % 360, 1)])
        return R
    for i, L in per.items():
        F = voet.get(i)
        if F is None or F.is_empty: continue
        R = [p for q in delen(F) for p in punten(ring0(q), dicht)]
        if not R: continue
        o = len(gevel); gevel += R; xy = np.array(R)[:, :2]
        for x, y, s in L:
            if not (0 <= x <= 2500 and 0 <= y <= 2600): continue
            d = np.hypot(*(xy - [x, y]).T); k = np.nonzero(d <= 9)[0]; k = k if len(k) else d.argsort()[:4]; huis.append([round(float(x), 1), round(float(y), 1), s, [int(o + j) for j in k], int(i in weg_)])
    print('gevelpunten', len(gevel), 'bij', sum(h[2] == 1 for h in huis), 'woningen,', sum(h[2] == 2 for h in huis), 'scholen en', sum(h[2] == 3 for h in huis), 'zorgadressen')
    vol = (na > 8).astype(np.uint8); blok = [[j, r] for j, b in enumerate(P['blokken']) if b['s'] != 'hub' for r in punten(b['p'] + b['p'][:1], vol, 6)]
    print('gevelpunten nieuwe blokken', len(blok))

    # ---- rooster van 5 meter voor het tapijt: in elk vak het punt dat het verst van een muur ligt
    def tapijt(m):
        d = cv2.distanceTransform((m[RAND:RAND + 2600, RAND:RAND + 2500] <= 8).astype(np.uint8), cv2.DIST_L2, 3); v = d.reshape(520, 5, 500, 5).transpose(0, 2, 1, 3).reshape(520, 500, 25); k = np.minimum(v, 2.5) - np.hypot(*(np.mgrid[:5, :5] - 2)).ravel() * .05; j = k.argmax(2); ok = np.take_along_axis(v, j[..., None], 2)[..., 0] >= .9
        return np.where(ok, j + 1, 0).astype(np.uint8)  # 0: binnen een gebouw, anders het nummer van de meter in het vak
    a, b = tapijt(voor), tapijt(na); bewaar('tapijt-voor', a); bewaar('tapijt-na', b)
    json.dump(dict(rand=RAND, b=B, h=H, seg=seg, gevel=gevel, huis=huis, blok=blok), open(f'{UIT}/rooster.json', 'w')); print('tapijt', (a > 0).sum(), 'vakken nu', (b > 0).sum(), 'met plan')
