"""Twee stukken Waddinxveen op een rooster van 1 meter, voor het geluid langs de Brugweg en langs de Bentwoudlaan -> RUW/scenario/<gebied>/. Daarna: scenario.mjs
RUW=ruw python3 pipeline/scenario.py [brugweg west]    na gemeente.py en straten.mjs. Werkt als geluid.py, maar dan ook buiten de uitsnede"""
import collections, glob, json, math, os, sys
from concurrent.futures import ProcessPoolExecutor
import cv2, numpy as np, shapely
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.strtree import STRtree

HIER = os.path.dirname(os.path.abspath(__file__)); RUW = os.environ.get('RUW', 'ruw'); DATA = f'{HIER}/../maquette/data'; X0, Y0 = 103550, 450050
GEBIED = dict(brugweg=(104500, 450100, 107000, 451900), west=(102200, 449900, 104300, 452300))  # RD: x0, y0, x1, y1
NET = json.load(open(f'{DATA}/wegennet.json')); NAAM = NET['namen']; V0 = len(NET['vakken']); POLDER = V0 + 1  # nummer van de nieuwe weg naar de N207: zie polderweg.mjs. De route langs de A12 ligt buiten dit stuk
# het scherm van 3 meter en het stille asfalt bij 't Suyt (akoestisch onderzoek N207 Zuid, figuur 4.8c)
SCHERM = [(103152, 451142), (103148, 451126), (103142, 451109), (103135, 451093), (103130, 451076), (103123, 451060), (103115, 451043), (103107, 451026), (103099, 451010), (103090, 450993), (103082, 450977), (103072, 450960), (103061, 450943), (103050, 450927)]
STIL = [(102984, 450859), (103164, 451216)]; BENTWOUD = {4668, 4669, 4670}
# snelheden waar je harder of zachter mag dan 50: OpenStreetMap (december 2026) en het inpassingsplan
def snelheid(n, i, x, y):
    if i in BENTWOUD: return 80
    if i == 4671: return 70
    if i == POLDER: return 60
    if n == 'Brugweg': return 50 if x < X0 + 1700 else 35 if x < X0 + 2600 else 60  # 30 km/u: ik reken met 35 (zie ECHT30 in geluidmodel.js)
    if n == 'Henegouwerweg': return 80 if y > 451500 or y < 450500 else 50
    if n in ('Middelburgseweg', 'Zwarteweg', 'Plasweg', 'Onderweg', 'Zesde Tochtweg', 'Piet Stuurmanweg', 'Randenburgseweg'): return 60
    if n == 'Vredenburghlaan': return 80 if x < 103000 else 50
    return 50 if n in ('Kerkweg-Oost', 'Dreef', 'Esdoornlaan', 'Zuidplaslaan', 'Beijerincklaan', 'Chopinlaan', 'Beethovenlaan', 'Willem de Zwijgerlaan', 'Juliana van Stolberglaan', 'Kanaaldijk', 'Kanaalstraat') else 30


def lees_bgt(f):  # wat er nu ligt en in een van de gebieden valt
    L = []; n = os.path.basename(f).rsplit('_', 1)[0]
    for q in json.load(open(f))['features']:
        p = q['properties']
        if p.get('eind_registratie') or p.get('termination_date') or p.get('relatieve_hoogteligging'): continue
        g = shapely.make_valid(shape(q['geometry'])); x, y, u, w = g.bounds
        for k, (a, b, c, d) in GEBIED.items():
            if x < c and u > a and y < d and w > b: L.append((k, q['id'], n, p.get('functie') or '', p.get('fysiek_voorkomen') or p.get('type') or '', shapely.to_wkb(g)))
    return L


if __name__ == '__main__':
    wat = sys.argv[1:] or list(GEBIED); BGT = collections.defaultdict(dict)
    with ProcessPoolExecutor(4) as ex:
        for L in ex.map(lees_bgt, [f for n in ('wegdeel', 'begroeidterreindeel', 'onbegroeidterreindeel', 'waterdeel') for f in sorted(glob.glob(f'{RUW}/bgt_gemeente/{n}_*.json'))], chunksize=4):
            for k, i, *r in L: BGT[k][i] = r
    vorm = {int(i): np.array(p).reshape(-1, 2) + [X0, Y0] for i, p in json.load(open(f'{RUW}/gemeente/adressen.json'))['vorm'].items()}
    vorm[POLDER] = np.array(json.load(open(f'{DATA}/kruispunten.json'))['polder']['n207']['weg'], float).reshape(-1, 2) + [X0, Y0]
    pand = {}; adres = collections.defaultdict(list)
    for f in sorted(glob.glob(f'{RUW}/pand_gemeente/*.json')):
        for q in json.load(open(f))['features']: pand['NL.IMBAG.Pand.' + q['properties']['identificatie']] = q
    for f in sorted(glob.glob(f'{RUW}/vbo_gemeente/*.json')):
        for q in json.load(open(f))['features']: adres['NL.IMBAG.Pand.' + q['properties']['pandidentificatie']].append(q)
    P3 = np.load(f'{RUW}/gem3d/geb.npy', mmap_mode='r'); M = json.load(open(f'{RUW}/gem3d/geb.json')); c3 = np.array(P3[np.array([m[2] for m in M]), :2]); heeft = {m[0] for m in M}
    for naam in wat:
        gx, gy, gu, gw = GEBIED[naam]; B, H = gu - gx, gw - gy; UIT = f'{RUW}/scenario/{naam}'; os.makedirs(UIT, exist_ok=True); leg = lambda t=np.uint8: np.zeros((H, B), t)
        px = lambda p: np.round((np.asarray(p, float)[:, :2] - [gx + .5, gy + .5]) * 16).astype(np.int32); vlak = lambda m, R, v: cv2.fillPoly(m, [px(r) for r in R], int(v), cv2.LINE_8, 4)
        delen = lambda g: [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon']; ringen = lambda q: [np.array(r.coords) for r in (q.exterior, *q.interiors)]; bewaar = lambda n, m: m.tofile(f'{UIT}/{n}.bin')
        # gebouwen in kwart meters: 3D BAG, en van de allernieuwste de plattegrond met een geschatte hoogte (zie gemeente.py)
        T = []; hoog = leg()
        for m, ok in zip(M, (c3[:, 0] > gx - 60) & (c3[:, 0] < gu + 60) & (c3[:, 1] > gy - 60) & (c3[:, 1] < gw + 60)):
            if ok: p = np.array(P3[m[2]:m[2] + m[3]]); np.ptp(p[:, 2]) >= 1.5 and T.extend(zip(p[:, 2].reshape(-1, 3).mean(1) - p[:, 2].min(), p[:, :2].reshape(-1, 3, 2)))
        for z, d in sorted(T, key=lambda q: q[0]): cv2.fillConvexPoly(hoog, px(d), min(255, round(float(z) * 4)), shift=4)
        muur = leg(); F = {}
        for i, q in pand.items():
            g = shape(q['geometry']); x, y, u, w = g.bounds
            if u < gx or x > gu or w < gy or y > gw: continue
            F[i] = g
            if i not in heeft and i in adres: [vlak(hoog, ringen(s), 32) for s in delen(g)]
            for s in delen(g):
                r = np.array(shapely.geometry.polygon.orient(s.simplify(.3)).exterior.coords)
                for a, b in zip(r, r[1:]):
                    if np.hypot(*(b - a)) >= 1.5: cv2.polylines(muur, [px([a, b])], False, 1 + int(round(math.degrees(math.atan2(-(b - a)[0], (b - a)[1])) % 360 / 1.5)) % 240, 3, cv2.LINE_8, 4)
        zacht = np.full((H, B), 50, np.uint8)
        for laag, w in (('begroeidterreindeel', lambda f, v: 100), ('onbegroeidterreindeel', lambda f, v: {'erf': 50, 'zand': 100, 'onverhard': 100, 'half verhard': 50}.get(v, 0)), ('wegdeel', lambda f, v: 100 if f == 'spoorbaan' else 0), ('waterdeel', lambda f, v: 0)):
            for n, f, v, g in BGT[naam].values():
                if n == laag: [vlak(zacht, ringen(s), w(f, v)) for s in delen(shapely.from_wkb(g))]
        # wegen in stukken van hooguit 40 meter. glad: 0 klinkers, 1 asfalt, 2 stil asfalt als de maatregelen er zijn
        W = [(shapely.from_wkb(g), 'gesloten' in v) for n, f, v, g in BGT[naam].values() if n == 'wegdeel' and f.startswith(('rijbaan', 'overweg'))]; boom = STRtree([w[0] for w in W]); seg = []; lagen = [leg(np.int32) for _ in 'ab']; ligt = {i for i in vorm if i >= 4668 and i < V0 - 4 or i == POLDER}
        def glad(i, x, y):
            if i in ligt: return 1
            d, j = min(((W[j][0].distance(Point(x, y)), j) for j in boom.query(Point(x, y).buffer(4))), default=(9, -1)); return int(W[j][1]) if j >= 0 else 1
        stuk = LineString(vorm[4668]); s0, s1 = sorted(stuk.project(Point(p)) for p in STIL)
        for i, p in sorted(vorm.items()):
            if i in NET['dicht']: continue
            n = NAAM[NET['vakken'][i][4]] if i < V0 else 'Nieuwe weg'
            for a, b in zip(p, p[1:]):
                m = max(1, math.ceil(np.hypot(*(b - a)) / 40))
                for k in range(m):
                    u, w = a + (b - a) * k / m, a + (b - a) * (k + 1) / m; c = (u + w) / 2
                    if np.hypot(*(w - u)) < .05 or not (gx < c[0] < gu and gy < c[1] < gw): continue
                    q = glad(i, *c); q = 2 if i == 4668 and s0 <= stuk.project(Point(c)) <= s1 else q; seg.append([*[round(float(z), 2) for z in (*(u - [gx, gy]), *(w - [gx, gy]))], i, snelheid(n, i, *c), q, 0]); cv2.polylines(lagen[len(seg) % 2], [px([u, w])], False, len(seg), 3, cv2.LINE_8, 4)
                    if i in ligt: cv2.polylines(zacht, [px([u, w])], False, 0, 8, cv2.LINE_8, 4)
        zacht[hoog > 0] = 0; met = hoog.copy(); naam == 'west' and cv2.polylines(met, [px(SCHERM)], False, 12, 3, cv2.LINE_8, 4)
        for n, m in (('hoog-kaal', hoog), ('hoog-scherm', met), ('muur', np.where(hoog > 0, muur, 0).astype(np.uint8)), ('zacht', zacht), ('weg-a', lagen[0]), ('weg-b', lagen[1])): bewaar(n, m)
        # rekenpunten: gevels van woningen, om de 5 meter, een meter voor de muur
        as_ = LineString(np.concatenate([vorm[4668], vorm[4669]])) if naam == 'west' else None; gevel, huis = [], []; dicht = hoog > 8
        for i, g in F.items():
            L = [q for q in adres.get(i, ()) if 'woon' in q['properties']['gebruiksdoel']]
            if not L or not ((as_.distance(g) < 520) if naam == 'west' else any(q['properties']['openbare_ruimte'] in ('Brugweg', 'Zwarteweg', 'Middelburgseweg', 'Reewal') for q in L)): continue
            o = len(gevel)
            for s in delen(g):
                r = np.array(shapely.geometry.polygon.orient(s.simplify(.3)).exterior.coords)
                for a, b in zip(r, r[1:]):
                    l = np.hypot(*(b - a))
                    if l < 2: continue
                    n = np.array([(b - a)[1], -(b - a)[0]]) / l; m = max(1, round(l / 5))
                    for k in range(m):
                        c = a + (b - a) * (k + .5) / m + n * 1.2 - [gx, gy]; x, y = int(c[0]), int(c[1])
                        if 0 <= x < B and 0 <= y < H and not dicht[y, x]: gevel.append([round(float(c[0]), 2), round(float(c[1]), 2), round(math.degrees(math.atan2(n[1], n[0])) % 360, 1)])
            if len(gevel) == o: continue
            for q in L:
                x, y = q['geometry']['coordinates'][:2]; d = np.hypot(*(np.array(gevel[o:])[:, :2] - [x - gx, y - gy]).T); k = np.nonzero(d <= 9)[0]; k = k if len(k) else d.argsort()[:4]; p = q['properties']
                huis.append([round(x - X0, 1), round(y - Y0, 1), p['openbare_ruimte'], p['huisnummer'], [int(o + j) for j in k], p['bouwjaar']])
        json.dump(dict(rand=0, b=B, h=H, x0=gx, y0=gy, seg=seg, gevel=gevel, huis=huis), open(f'{UIT}/rooster.json', 'w'))
        print(naam, B, 'x', H, '| gebouwen', (hoog > 10).sum(), 'm2 | wegen', len(seg), 'stukken | gevelpunten', len(gevel), 'bij', len(huis), 'woningen |', collections.Counter(h[2] for h in huis).most_common(8))
