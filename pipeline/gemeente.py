"""De hele gemeente, buiten de uitsnede van de maquette. RUW=ruw python3 pipeline/gemeente.py [adressen kaart gebouwen grond schaduw pak]    alle stappen op volgorde: gemeente.sh
adressen  verdeelt de autoritten van elke CBS-buurt over de echte adressen (BAG): ritten van woningen en ritten naar werk en voorzieningen apart, want die rijden in de spits elk een andere kant op  ->  RUW/gemeente/adressen.json
kaart     leest de BGT van de hele gemeente  ->  RUW/gemeente/kaart.pkl
gebouwen, grond, schaduw  maken de plaat om de uitsnede heen, in de vorm van de gemeentegrens. Lichter dan de uitsnede zelf: vormen op 60 cm nauwkeurig, geen schuurtjes  ->  gemeente-schaduw.webp en tussenbestanden
pak       zet alles in één bestand, na straten.mjs  ->  maquette/data/gemeente.json"""
import collections, glob, json, math, os, pickle, sys
import numpy as np, shapely
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.strtree import STRtree

HIER = os.path.dirname(os.path.abspath(__file__)); RUW = os.environ.get('RUW', 'ruw'); DATA = f'{HIER}/../maquette/data'; UIT = f'{RUW}/gemeente'; os.makedirs(UIT, exist_ok=True)
X0, Y0 = 103550, 450050; GRENS = (100300, 447200, 108350, 454700)  # de gemeente met een rand eromheen
STAP = set(sys.argv[1:]) or {'adressen'}
exec(open(f'{HIER}/wegennet.py').read())
NET = json.load(open(f'{DATA}/wegennet.json')); NAAM = NET['namen']

if 'adressen' in STAP:
    RITTEN = 67600  # zie ijken.mjs
    breed = wegennet(f'{RUW}/nwb_all.json', X0, Y0, X0 + 2500, Y0 + 2600, pickle.load(open(f'{RUW}/dosp.pkl', 'rb'))['straten'], f'{RUW}/buurten.json', f'{HIER}/tellingen.json', rand=9000)
    assert breed['knopen'] == NET['knopen'] and all(a[:5] == b[:5] for a, b in zip(breed['vakken'], NET['vakken'])), 'draai eerst bakken.py net'
    vorm = {i: v[5] for i, v in enumerate(breed['vakken']) if len(v) > 5}; S = {}
    for f in sorted(glob.glob(f'{RUW}/vbo_gemeente/*.json')):
        for q in json.load(open(f))['features']: S[q['id']] = q
    S = [q for q in S.values() if q['properties']['status'].startswith('Verblijfsobject in gebruik')]; P = [q['properties'] for q in S]; xy = np.array([q['geometry']['coordinates'][:2] for q in S]); goed = set(NET['scc'])
    woon = np.array(['woon' in p['gebruiksdoel'] for p in P]); m2 = np.array([0 if w else min(3000, p['oppervlakte'] or 0) * (.05 if p['gebruiksdoel'] == 'overige gebruiksfunctie' else 1) for p, w in zip(P, woon)])
    per = {b[0]: b for b in NET['buurten']}; som = sum(b[1] * 1.15 + b[2] * 1.5 for b in NET['buurten']); w = np.zeros((len(S), 2)); bron = collections.defaultdict(lambda: np.zeros(2))
    for q in json.load(open(f'{RUW}/buurten.json'))['features']:
        if q['properties']['gemeentenaam'] != 'Waddinxveen': continue
        naam, inw, banen, K = per[q['properties']['buurtnaam']]; G = shape(q['geometry']); shapely.prepare(G); inb = shapely.contains_xy(G, *xy.T); a, b = inw * 1.15 / som * RITTEN, banen * 1.5 / som * RITTEN
        for j, (r, d) in enumerate([(a, inb & woon), (b, m2 * inb)]):
            if d.sum(): w[:, j] += r * d / d.sum()
            else:
                for k, g in K: bron[k][j] += r * g
        print(f'  {naam:32}{inw:6}{banen:6}{(inb & woon).sum():7} woningen{(m2 * inb).sum():9.0f} m2 werk')
    ix = [i for i, v in enumerate(NET['vakken']) if i in vorm and v[0] in goed and v[1] in goed and i not in NET['dicht']]; L = [LineString(np.array(vorm[i]).reshape(-1, 2) + [X0, Y0]) for i in ix]; boom = STRtree(L); straat = collections.defaultdict(list); eigen = collections.Counter()
    for j, i in enumerate(ix): straat[NAAM[NET['vakken'][i][4]]].append(j)
    for (x, y), r, p in zip(xy, w, P):
        if not r.sum(): continue
        q = Point(x, y); d, j = min(((L[j].distance(q), j) for j in straat.get(p['openbare_ruimte'], ())), default=(1e9, -1))
        if d > 90: d, j = min((L[k].distance(q), k) for k in boom.query(q.buffer(400)) if NAAM[NET['vakken'][ix[k]][4]] != 'Henegouwerweg')
        f = L[j].project(q) / max(1, L[j].length); v = NET['vakken'][ix[j]]; eigen[ix[j]] += r.sum(); bron[v[0]] += r * (1 - f); bron[v[1]] += r * f
    # knopen met minder dan vier ritten per dag gaan samen met een buurknoop
    XY = np.array(NET['knopen']); groot = [k for k, r in bron.items() if r.sum() >= 4]; bak = {k: bron[k].copy() for k in groot}
    for k, r in bron.items():
        if r.sum() < 4: bak[groot[int(((XY[groot] - XY[k]) ** 2).sum(1).argmin())]] += r
    json.dump(dict(bron=[[int(k), round(float(r[0]), 2), round(float(r[1]), 2)] for k, r in sorted(bak.items())], eigen={int(i): round(float(r), 1) for i, r in eigen.items()}, vorm=vorm), open(f'{UIT}/adressen.json', 'w'))
    print('ritten', *np.round(sum(bak.values())), 'van woningen en naar werk |', len(S), 'adressen op', len(bak), 'knopen |', len(vorm), 'wegvakken met vorm')

# ---------------------------------------------------------------- de plaat om de uitsnede heen
QG, SX, SY = .125, 3300, 2850  # stapjes van 12,5 cm; verschuiving zodat alles positief is
KL = {'rijbaan lokale weg': 1, 'rijbaan regionale weg': 1, 'rijbaan autosnelweg': 1, 'rijbaan autoweg': 1, 'overweg': 1, 'fietspad': 2, 'voetpad': 3, 'voetgangersgebied': 3, 'inrit': 3, 'voetpad op trap': 3, 'parkeervlak': 3, 'open verharding': 3, 'gesloten verharding': 3, 'half verhard': 3, 'zand': 3,
      'groenvoorziening': 5, 'grasland overig': 5, 'rietland': 5, 'loofbos': 6, 'gemengd bos': 6, 'naaldbos': 6, 'houtwal': 6, 'struiken': 6, 'grasland agrarisch': 7, 'bouwland': 8, 'boomteelt': 9, 'fruitteelt': 9, 'spoorbaan': 10, 'onverhard': 5}
g = json.load(open(f'{RUW}/gemeente/grens.json')) if os.path.exists(f'{RUW}/gemeente/grens.json') else None
PLAAT = shapely.box(X0, Y0, X0 + 2500, Y0 + 2600)
if g: GEM = shape(g); VORM = shapely.make_valid(GEM.simplify(3).union(PLAAT)); VORM = max(VORM.geoms, key=lambda q: q.area) if hasattr(VORM, 'geoms') else VORM; RAND = VORM.difference(PLAAT)  # RAND: alles buiten de uitsnede


def vlakken(g):
    if g.is_empty: return
    if g.geom_type == 'Polygon': yield g
    elif hasattr(g, 'geoms'):
        for h in g.geoms: yield from vlakken(h)


def blad(f):
    """Eén bestand uit de BGT: [soort, hoogteligging, vorm] van alles wat nu bestaat en buiten de uitsnede in de gemeente ligt."""
    L = []; n = os.path.basename(f).rsplit('_', 1)[0]
    for q in json.load(open(f))['features']:
        p = q['properties']
        if p.get('eind_registratie') or p.get('object_eind_tijd'): continue
        k = p.get('functie') or p.get('fysiek_voorkomen') or p.get('type') or p.get('type_overbruggingsdeel') or ''
        if n != 'wegdeel' and p.get('fysiek_voorkomen'): k = p['fysiek_voorkomen']
        g = shapely.make_valid(shape(q['geometry']))
        if RAND.intersects(g): L.append((q['id'], n, k, p.get('relatieve_hoogteligging'), shapely.to_wkb(g)))
    return L


if 'kaart' in STAP:
    from concurrent.futures import ProcessPoolExecutor
    shapely.prepare(RAND); F = sorted(glob.glob(f'{RUW}/bgt_gemeente/*.json')); R = collections.defaultdict(list); gezien = set(); c = collections.Counter()
    with ProcessPoolExecutor(4) as ex:
        for L in ex.map(blad, F, chunksize=4):
            for i, n, k, h, w in L:
                if i in gezien: continue
                gezien.add(i); R[n].append((k, h, w)); c[(n, k, h)] += 1
    pickle.dump(dict(R), open(f'{UIT}/kaart.pkl', 'wb')); print('kaart', {n: len(L) for n, L in R.items()}); print('  zonder klasse:', [(k, v) for k, v in c.most_common() if k[1] not in KL and k[0] not in ('waterdeel', 'overbruggingsdeel')][:12])


def pas(p): return np.round((np.asarray(p, float) - [X0, Y0]) / QG).astype(np.int64)  # RD -> stapjes


if 'grond' in STAP:
    # zoals in bakken.py, maar zonder kades en met grovere vormen. Klassen die later komen liggen boven: ze worden in deze volgorde getekend
    import mapbox_earcut as earcut
    R = pickle.load(open(f'{UIT}/kaart.pkl', 'rb')); per = collections.defaultdict(list); op = []; W = []
    for n in ('wegdeel', 'begroeidterreindeel', 'onbegroeidterreindeel'):
        for k, h, w in R[n]:
            if k in KL and h == 0: per[KL[k]].append(shapely.from_wkb(w))
            elif k in KL and h and h > 0 and KL[k] in (1, 2): op.append((KL[k], shapely.from_wkb(w)))
    W = shapely.unary_union([shapely.from_wkb(w) for k, h, w in R['waterdeel']]).buffer(.4).intersection(RAND); dek = shapely.unary_union([shapely.from_wkb(w) for k, h, w in R['overbruggingsdeel'] if k in ('dek', 'landhoofd', 'sloof')]).intersection(RAND)
    V, KK, I, Z, nv = [], [], [], [], 0; telling = collections.Counter()
    def laag(g, k, z, tol, klein, gat=6):
        global nv
        for P in vlakken(shapely.make_valid(g.simplify(tol))):
            if P.area < klein: continue
            P = shapely.geometry.polygon.orient(Polygon(P.exterior, [r for r in P.interiors if Polygon(r).area > gat])); rn = [np.array(r.coords)[:-1] for r in (P.exterior, *P.interiors)]; v = np.concatenate(rn); ix = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rn]).astype(np.uint32)).astype(np.int64)
            if not len(ix): continue
            t = v[ix].reshape(-1, 3, 2); a, b = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; om = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < 0; ix = ix.reshape(-1, 3); ix[om] = ix[om][:, ::-1]
            V.append(pas(v)); KK.append(np.full(len(v), k)); Z.append(np.full(len(v), z)); I.append(ix.reshape(-1) + nv); nv += len(v); telling[k] += len(ix)
    laag(RAND, 0, 0, .1, 1)  # erf: de bodem van alles
    for k, tol, klein, dicht in ((7, .5, 40, .5), (8, .5, 40, .5), (9, .5, 40, .5), (5, .35, 20, .3), (6, .4, 20, .4), (3, .25, 10, .2), (2, .25, 8, .2), (1, .25, 10, .2), (10, .3, 15, .2)):
        g = shapely.unary_union([q.buffer(dicht, join_style=2) for q in per[k]]).buffer(-dicht, join_style=2).intersection(RAND); laag(g, k, 0, tol, klein)
    laag(W, 11, 0, .35, 12); laag(dek, 12, 1, .3, 10)
    for k in (2, 1): laag(shapely.unary_union([g for q, g in op if q == k]).intersection(RAND), k, 2, .3, 10)
    V, KK, Z, I = np.concatenate(V), np.concatenate(KK), np.concatenate(Z), np.concatenate(I); print('grond', len(V), 'punten', len(I) // 3, 'driehoeken', dict(telling))
    np.savez_compressed(f'{UIT}/grond.npz', V=V, K=KK, Z=Z, I=I)


if 'gebouwen' in STAP:
    P3 = np.load(f'{RUW}/gem3d/geb.npy', mmap_mode='r'); M = json.load(open(f'{RUW}/gem3d/geb.json')); G = {}; rnd = np.random.default_rng(627); SOORT = {}
    for f in sorted(glob.glob(f'{RUW}/vbo_gemeente/*.json')):
        for q in json.load(open(f))['features']:
            p = q['properties']; d = p['gebruiksdoel']; s = 1 if 'onderwijs' in d else 2 if 'gezondheid' in d else 3 if 'winkel' in d else 4 if 'sport' in d else 5 if 'industrie' in d or 'kantoor' in d else 0; pid = 'NL.IMBAG.Pand.' + p['pandidentificatie']
            if s and (pid not in SOORT or s < SOORT[pid]): SOORT[pid] = s
    begin = np.array([m[2] for m in M]); c = np.array(P3[begin, :2]); shapely.prepare(RAND)
    for m, ja in zip(M, shapely.contains_xy(RAND, *c.T)):
        if ja: G.setdefault(m[0], [m[1], []])[1].append(np.array(P3[m[2]:m[2] + m[3]]))
    # huizen die zo nieuw zijn dat ze nog niet in het 3D-bestand staan: hun plattegrond uit de BAG, recht omhoog. De hoogte is een AANNAME: huizen 8 meter, flats naar het aantal woningen, bedrijven 9 meter
    import mapbox_earcut as earcut
    heeft = {m[0] for m in M}; W = collections.Counter('NL.IMBAG.Pand.' + q['properties']['pandidentificatie'] for f in sorted(glob.glob(f'{RUW}/vbo_gemeente/*.json')) for q in json.load(open(f))['features']); bij = 0
    for f in sorted(glob.glob(f'{RUW}/pand_gemeente/*.json')):
        for q in json.load(open(f))['features']:
            p = q['properties']; i = 'NL.IMBAG.Pand.' + p['identificatie']; g = shapely.make_valid(shape(q['geometry']).simplify(.15))
            if i in heeft or i in G or i not in W or g.geom_type != 'Polygon' or not RAND.contains(g.centroid): continue
            h = 9 if SOORT.get(i) == 5 or 'woon' not in (p['gebruiksdoel'] or 'woon') else 8 if W[i] < 3 or g.area / W[i] > 45 else min(24, 3.1 * math.ceil(W[i] * 95 / g.area) + .6); g = shapely.geometry.polygon.orient(g); rn = [np.array(r.coords)[:-1] for r in (g.exterior, *g.interiors)]; v = np.concatenate(rn)
            ix = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rn]).astype(np.uint32)).astype(np.int64); t = [np.c_[v[ix], np.full(len(ix), h)]]
            for r in rn:
                b = np.roll(r, -1, 0); o, z = np.zeros(len(r)), np.full(len(r), h); t.append(np.stack([np.c_[r, o], np.c_[b, o], np.c_[b, z], np.c_[r, o], np.c_[b, z], np.c_[r, z]], 1).reshape(-1, 3))
            G[i] = [2027 if p['status'] == 'Bouwvergunning verleend' else p['bouwjaar'], [np.concatenate(t)]]; bij += 1
    print('  nieuwe panden met geschatte hoogte:', bij)
    V, I, A, nv, weg, tris = [], [], [], 0, 0, []
    for i, (jr, L) in G.items():
        p = np.concatenate(L); b = np.ptp(p, 0)
        if b[2] < 2 or b[0] * b[1] < 18: weg += 1; continue  # schuurtjes
        q = np.c_[pas(p[:, :2]), np.round((p[:, 2] - p[:, 2].min()) / QG).astype(np.int64)]; t = q.reshape(-1, 3, 3); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); t = t[(np.linalg.norm(n, axis=1) > 0) & ~(t[:, :, 2].max(1) <= 2)]
        if not len(t): continue
        u, ix = np.unique(t.reshape(-1, 3), axis=0, return_inverse=True); V.append(u); I.append(ix.reshape(-1) + nv); nv += len(u); A.append(np.tile([max(0, min(255, (jr if 1200 < jr < 2030 else 1950) - 1800)), 0, SOORT.get(i, 0), rnd.integers(0, 256)], (len(u), 1))); tris.append(t.astype(np.float32) * QG)
    V, I, A = np.concatenate(V), np.concatenate(I), np.concatenate(A).astype(np.uint8); print('gebouwen', len(G) - weg, 'en', weg, 'schuurtjes weg |', nv, 'punten', len(I) // 3, 'driehoeken')
    np.savez_compressed(f'{UIT}/gebouwen.npz', V=V, I=I, A=A); np.save(f'{UIT}/tris.npy', np.concatenate(tris))


if 'schaduw' in STAP:
    # omgevingsschaduw van de gebouwen op de grond, zoals in bakken.py, maar per 2,5 meter
    import cv2
    x0, y0, x1, y1 = VORM.bounds; x0, y0 = math.floor(x0 - X0), math.floor(y0 - Y0); B, H = math.ceil((x1 - X0 - x0) / 2.5), math.ceil((y1 - Y0 - y0) / 2.5); h = np.zeros((H, B), np.float32); T = np.load(f'{UIT}/tris.npy')
    for d in T[np.argsort(T[:, :, 2].mean(1))]: cv2.fillConvexPoly(h, np.round(np.c_[(d[:, 0] - x0) / 2.5, H - (d[:, 1] - y0) / 2.5] * 16).astype(np.int32), float(d[:, 2].mean()), shift=4)
    s = np.zeros_like(h); hp = np.pad(h, 20)
    for a in np.linspace(0, 2 * math.pi, 16, endpoint=False):
        m = np.zeros_like(h)
        for r in (1, 2, 3, 4.5, 7, 10, 14): dx, dy = round(math.cos(a) * r), round(math.sin(a) * r); m = np.maximum(m, hp[20 + dy:20 + dy + H, 20 + dx:20 + dx + B] / (math.hypot(dx, dy) * 2.5))
        s += 1 / (1 + m * m)
    a = cv2.GaussianBlur(np.clip(s / 16, 0, 1), (0, 0), .7); cv2.imwrite(f'{DATA}/gemeente-schaduw.webp', (a * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 62]); json.dump([x0, y0, x0 + B * 2.5, y0 + H * 2.5], open(f'{UIT}/schaduw.json', 'w')); print('schaduw', B, 'x', H, round(os.path.getsize(f'{DATA}/gemeente-schaduw.webp') / 1e3), 'kB')


if 'pak' in STAP:
    # alles in één bestand: een kop in JSON en daarachter de reeksen, met gzip in base64 zoals de andere bestanden
    import base64, gzip
    gr, ge = np.load(f'{UIT}/grond.npz'), np.load(f'{UIT}/gebouwen.npz'); R = pickle.load(open(f'{UIT}/kaart.pkl', 'rb')); rnd = np.random.default_rng(39); bm = []
    # bomen: los gestrooid in het echte groen, in het bos groter en verder uit elkaar
    dicht = shapely.unary_union([shapely.from_wkb(w).buffer(1.5) for k, h, w in R['wegdeel'] if h == 0 and KL.get(k) in (1, 2)]); shapely.prepare(dicht); raak = cv = None
    voet = STRtree([shapely.box(*np.r_[t[:, :2].min(0), t[:, :2].max(0)]) for t in np.load(f'{UIT}/tris.npy')])
    for kl, per, r0, r1, tussen in (('groenvoorziening', 210, 1.9, 3.6, 7), ('loofbos', 235, 4.2, 6.6, 11), ('gemengd bos', 235, 4.2, 6.6, 11), ('houtwal', 90, 2.4, 4, 6), ('struiken', 260, 1.4, 2.4, 6), ('boomteelt', 130, 1.1, 1.6, 6)):
        for k, h, w in R['begroeidterreindeel']:
            if k != kl or h != 0: continue
            for P in vlakken(shapely.from_wkb(w).intersection(RAND)):
                if P.area < per * .4: continue
                x0, y0, x1, y1 = P.bounds; n = rnd.poisson(P.area / per); m = min(20000, int(n * 3 * (x1 - x0) * (y1 - y0) / P.area) + 8); q = rnd.uniform([x0, y0], [x1, y1], (m, 2)); q = q[shapely.contains_xy(P, *q.T)]; q = q[~shapely.contains_xy(dicht, *q.T)]; goed = []
                for c in q:
                    if len(goed) >= n: break
                    if all((c[0] - a) ** 2 + (c[1] - b) ** 2 > tussen ** 2 for a, b in goed[-80:]): goed.append(c)
                bm += [(x, y, rnd.uniform(r0, r1)) for x, y in goed if not len(voet.query(Point(x - X0, y - Y0).buffer(1.6)))]
    bm = np.array(bm); print('bomen', len(bm))
    # wegen: de vorm op de plaat van elk vak waar in een van de standen verkeer van betekenis rijdt, voor kruispakket.mjs
    S = json.load(open(f'{UIT}/stromen.json')); vorm = json.load(open(f'{UIT}/adressen.json'))['vorm']; top = np.max([S[k]['F'] for k in ('nu', 'straks', 'zonder')] + [v['F'] for v in S['straks']['var'].values()], 0); wegen = {}
    for i, v in vorm.items():
        if top[int(i)] < 300: continue
        L = LineString(np.array(v).reshape(-1, 2) + [X0, Y0]).intersection(VORM).simplify(.8); L = [l for l in getattr(L, 'geoms', [L]) if l.geom_type == 'LineString' and l.length > 2]
        if L: wegen[int(i)] = [[round(float(c), 1) for p in l.coords for c in (p[0] - X0, p[1] - Y0)] for l in L]
    json.dump(wegen, open(f'{UIT}/wegen.json', 'w'))
    rand = [[round(x - X0, 1), round(y - Y0, 1)] for x, y in shapely.geometry.polygon.orient(VORM).exterior.coords[:-1]]; print('wegen', len(wegen), 'vakken | rand', len(rand), 'punten')
    V, U = gr['V'], ge['V']; xy = np.r_[V[:, 0], U[:, 0]].min(), np.r_[V[:, 1], U[:, 1]].min(); assert min(xy[0] * QG + SX, xy[1] * QG + SY) >= 0 and max(V[:, 0].max() * QG + SX, V[:, 1].max() * QG + SY) < 65535 * QG
    kort = lambda a, s: (a + round(s / QG)).astype(np.uint16); d = lambda i: (lambda z: ((z << 1) ^ (z >> 63)).astype(np.uint32))(np.diff(i.astype(np.int64), prepend=0))
    kop = dict(q=QG, schuif=[SX, SY], schaduw=json.load(open(f'{UIT}/schaduw.json')), rand=rand, n=dict(grond=[len(V), len(gr['I'])], huis=[len(U), len(ge['I'])], boom=len(bm))); kop = json.dumps(kop, separators=(',', ':')).encode(); kop += b' ' * (-len(kop) % 4)
    B = np.round((bm[:, :2] - [X0, Y0]) / QG).astype(np.int64); delen = [d(gr['I']), d(ge['I']), kort(V[:, 0], SX), kort(V[:, 1], SY), kort(U[:, 0], SX), kort(U[:, 1], SY), U[:, 2].astype(np.uint16), kort(B[:, 0], SX), kort(B[:, 1], SY), gr['K'].astype(np.uint8), gr['Z'].astype(np.uint8), *(ge['A'][:, j] for j in (0, 2, 3)), np.round(bm[:, 2] * 30).astype(np.uint8)]
    ruw = np.uint32(len(kop)).tobytes() + kop + b''.join(np.ascontiguousarray(a).tobytes() for a in delen)
    json.dump({'gzip': base64.b64encode(gzip.compress(ruw, 9, mtime=0)).decode()}, open(f'{DATA}/gemeente.json', 'w')); print('gemeente.json', round(len(ruw) / 1e6, 2), 'MB ->', round(os.path.getsize(f'{DATA}/gemeente.json') / 1e6, 2), 'MB')
