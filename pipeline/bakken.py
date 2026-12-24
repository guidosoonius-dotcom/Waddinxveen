"""Bakt de ruwe open data (BAG/BGT/NWB/3D-gebouwen + het stedenbouwkundig plan Noordkade) tot het datapakket van de maquette.

Gebruik: RUW=<map met ruwe data> python3 pipeline/bakken.py [basis] && parallel: ... bakken.py grond | bomen | schaduw | net
(zonder argument: alles na elkaar)
Alles in RD (EPSG:28992) ten opzichte van (X0,Y0), gekwantiseerd op 5 cm, plat op z=0.
"""
import base64, collections, gzip, json, glob, math, os, pickle, sys
import cv2
import mapbox_earcut as earcut
import numpy as np
import shapely
from shapely import make_valid, set_precision
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

RUW = os.environ.get('RUW', 'ruw')
UIT = os.environ.get('UIT') or os.path.join(os.path.dirname(__file__), '..', 'maquette', 'data')
X0, Y0, X1, Y1 = 103550, 450050, 106050, 452650
Q = .05
SHIFT = 1000  # zodat ook uitstekende randen positief blijven
rnd = np.random.default_rng(2741)
STAP = set(sys.argv[1:]) or {'basis', 'grond', 'bomen', 'schaduw', 'net'}
TUSSEN = f'{RUW}/tussen.pkl'
K = box(X0, Y0, X1, Y1)
KN = ['S zuid', 'M zuid', 'L', 'M noord', 'S noord']  # van zuid naar noord; in welke volgorde ze gebouwd worden, staat in maquette/verkeer.js


def schrijf(naam, *delen):
    ruw = b''.join(np.ascontiguousarray(d).tobytes() for d in delen)
    with open(f'{UIT}/{naam}', 'w') as f:  # gzip in base64 in JSON: zo komt het bestand ook bij bezoekers van een openbare claude.ai-link aan
        json.dump({'gzip': base64.b64encode(gzip.compress(ruw, 9, mtime=0)).decode()}, f)
    print(f'  {naam}: {len(ruw)/1e6:.2f} MB -> {os.path.getsize(f"{UIT}/{naam}")/1e6:.2f} MB')


def delta(i):
    """Indices als zigzag-delta: comprimeert veel beter."""
    d = np.diff(i.astype(np.int64), prepend=0)
    return ((d << 1) ^ (d >> 63)).astype(np.uint32)


def vlakken(g):
    if g.is_empty: return
    if g.geom_type == 'Polygon': yield g
    elif hasattr(g, 'geoms'):
        for h in g.geoms: yield from vlakken(h)


KL = {'rijbaan lokale weg': 1, 'rijbaan regionale weg': 1, 'overweg': 1, 'fietspad': 2, 'voetpad': 3, 'voetgangersgebied': 3, 'inrit': 3, 'voetpad op trap': 3, 'parkeervlak': 4,
      'groenvoorziening': 5, 'grasland overig': 5, 'rietland': 5, 'loofbos': 6, 'houtwal': 6, 'struiken': 6, 'grasland agrarisch': 7, 'bouwland': 8, 'boomteelt': 9, 'spoorbaan': 10,
      'open verharding': 3, 'gesloten verharding': 3, 'half verhard': 3, 'zand': 3, 'onverhard': 5}

if 'basis' in STAP:
    # ---------------------------------------------------------------- plan Noordkade
    print('plan'); DOSP = pickle.load(open(f'{RUW}/dosp.pkl', 'rb')); kam, PROG = DOSP['kam'], DOSP['prog']
    # overlap tussen volumes weghalen (hub > accent > blok)
    rang = {'hub': 0, 'accent': 1, 'blok': 2}; bezet = Polygon(); B2 = []
    for s, k, v, P, l in sorted(DOSP['blokken'], key=lambda t: rang[t[0]]):
        P = max(vlakken(P.difference(bezet.buffer(.05))), key=lambda z: z.area, default=None)
        if P is None or P.area < 40: continue
        bezet = bezet.union(P); D = [P]
        while any(q.interiors for q in D):  # een blok met een binnenplaats: doormidden langs die binnenplaats
            q = next(q for q in D if q.interiors); D.remove(q); x = Polygon(q.interiors[0]).centroid.x; D += [h for z in (box(X0, Y0, x, Y1), box(x, Y0, X1, Y1)) for h in vlakken(q.intersection(z)) if h.area > 20]
        B2 += [[s, k, q, l, v] for q in D]
    ring = lambda r, d=2: [[round(x - X0, d), round(y - Y0, d)] for x, y in r.coords[:-1]]
    plan, kamers, grond = [], [], []
    for ki, k in enumerate(KN):
        won, pp, bwon, bvz, bhub, opp = PROG[k]; vol = sorted([b for b in B2 if b[1] == k], key=lambda b: b[2].centroid.y); t = sum(l * P.area for s, _, P, l, v in vol if s != 'hub')
        for s, _, P, l, v in vol: plan.append(dict(s=s, k=ki, v=v, l=l, w=0 if s == 'hub' else round(won * l * P.area / t, 2), a=round(P.area), p=ring(shapely.geometry.polygon.orient(P).exterior)))
        kamers.append(dict(n=k, won=won, bvo=bwon + bvz, vz=bvz, pp=pp, hub=round(bhub / 26), ha=round(opp / 1e4, 1), p=ring(kam[k].simplify(.8).exterior, 1)))
        for s in ('groen', 'weg', 'water', 'hof'):
            for P in DOSP['grond'][s]:
                for q in vlakken(make_valid(P.simplify(.5)).intersection(kam[k])):
                    if q.area > 25: grond.append(dict(s=s, k=ki, p=[ring(r, 1) for r in (q.exterior, *q.interiors)]))
        print(f'  {k}: {len(vol)} volumes, bvo {t:.0f} (plan {bwon + bvz}), woningen {won}, hub {round(bhub / 26)} plekken')

    # bouwvelden: omtrek (met de blokken erin), oppervlak en binnentuin. De nummers zijn van deze maquette, het plan nummert ze niet
    velden = []
    for k, v, P, hof, hub in DOSP['velden']:
        G = unary_union([P] + [b[2] for b in B2 if b[4] == v]).buffer(3, join_style=2).buffer(-1.5, join_style=2).simplify(.6); G = max(vlakken(G), key=lambda z: z.area)
        velden.append(dict(n=v, k=KN.index(k), hub=int(hub), a=round(P.area), tuin=round(hof), p=ring(shapely.geometry.polygon.orient(Polygon(G.exterior)).exterior, 1)))
    print('  bouwvelden:', len(velden), '| zonder hubs samen', sum(v['a'] for v in velden if not v['hub']), 'm2')

    # ---------------------------------------------------------------- adressen (BAG)
    print('adressen'); S = {}
    for f in glob.glob(f'{RUW}/vbo/*.json'):
        for q in json.load(open(f))['features']: S[q['id']] = q
    S = [q for q in S.values() if q['properties']['status'].startswith('Verblijfsobject in gebruik')]
    SOORT = {}; bedrijf = collections.Counter(); woon = []
    for q in S:
        p = q['properties']; d = p['gebruiksdoel']; x, y = q['geometry']['coordinates'][:2]; P = Point(x, y)
        if 'woonfunctie' in d: woon.append((x, y))
        s = 1 if 'onderwijs' in d else 2 if 'gezondheid' in d else 3 if 'winkel' in d else 4 if 'sport' in d else 5 if 'industrie' in d or 'kantoor' in d else 0
        pid = 'NL.IMBAG.Pand.' + p['pandidentificatie']
        if s and (pid not in SOORT or s < SOORT[pid]): SOORT[pid] = s
        for ki, k in enumerate(KN):
            if kam[k].contains(P) and s in (3, 4, 5): bedrijf[ki] += p['oppervlakte']
    print('  woningen in de uitsnede', len(woon), '| bedrijfsoppervlak plangebied', dict(bedrijf), sum(bedrijf.values()))
    for ki in range(5): kamers[ki]['bedrijf'] = int(bedrijf[ki])

    # ---------------------------------------------------------------- gebouwen
    print('gebouwen'); P3 = np.load(f'{RUW}/geb.npy'); M = json.load(open(f'{RUW}/geb.json')); G = {}
    for i, jr, o, n in M:
        p = P3[o:o + n]
        if np.ptp(p[:, 2]) < 1.5: continue
        c = (p[:, :2].min(0) + p[:, :2].max(0)) / 2
        if X0 < c[0] < X1 and Y0 < c[1] < Y1: G.setdefault(i, [jr, []])[1].append(p)
    blijft = unary_union(DOSP['behoud'])
    LOS = {'NL.IMBAG.Pand.0627100000004390', 'NL.IMBAG.Pand.0627100000017581'}  # schoorsteen en watertoren: te klein voor de kaart, blijven staan
    is_oud = lambda P: not P.is_empty and P.intersection(blijft).area / P.area > (.25 if P.area < 1500 else .4)
    def knip(t, R):
        """Splitst de driehoeken van een pand in het deel binnen R (blijft, met nieuwe gevels langs de snede) en de rest."""
        t = t * Q; e, f = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; opp = (e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) / 2; dak = opp > .02; D = [Polygon(d[:, :2]) for d in t[dak]]; bi, bu = [], [d for d in t[~dak]]
        def vlak(d): n = np.cross(d[1] - d[0], d[2] - d[0]); return lambda xy: d[0, 2] - ((xy - d[0, :2]) @ n[:2]) / n[2]
        Z = [vlak(d) for d in t[dak]]; boom = STRtree(D)
        for d, z in zip(D, Z):
            for g, L in ((d.intersection(R), bi), (d.difference(R), bu)):
                for P in vlakken(g):
                    if P.area < .05: continue
                    P = shapely.geometry.polygon.orient(P); ring = [np.array(r.coords)[:-1] for r in (P.exterior, *P.interiors)]; v = np.concatenate(ring); ix = earcut.triangulate_float64(v, np.cumsum([len(r) for r in ring]).astype(np.uint32)).reshape(-1, 3); w = np.c_[v, z(v)]
                    for q in ix:
                        q = w[q]; k = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[1, 1] - q[0, 1]) * (q[2, 0] - q[0, 0]); L.append(q if k > 0 else q[::-1])
        for d in t[~dak]:  # hoogteverschillen binnen het deel dat blijft
            if all(R.contains(Point(p[:2])) and R.exterior.distance(Point(p[:2])) > .3 for p in d): bi.append(d)
        for a, b in zip(np.array(R.exterior.coords)[:-1], np.array(R.exterior.coords)[1:]):
            n = max(1, int(np.hypot(*(b - a)) / 2.5)); u = (b - a) / max(1e-6, np.hypot(*(b - a))); inn = np.array([-u[1], u[0]]) * .4
            for i in range(n):
                p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n; m = (p + q) / 2 + inn; h = max([float(Z[j](m)) for j in boom.query(Point(m)) if D[j].contains(Point(m))], default=0)
                if h > 1: p0, q0, p1, q1 = [np.array([*c, z]) for z in (0, h) for c in (p, q)]; bi += [np.array([p0, q0, q1]), np.array([p0, q1, p1])]
        r = lambda L: np.round(np.array(L) / Q).astype(np.int64).reshape(-1, 3, 3)
        return r(bi), r(bu)
    V, I, A, nv = [], [], [], 0; H = np.zeros(((Y1 - Y0), (X1 - X0)), np.float32); H2 = H.copy(); telling = collections.Counter(); voet = {}; tris = []
    for i, (jr, L) in G.items():
        p = np.concatenate(L); z0 = p[:, 2].min(); q = np.round((p - [X0, Y0, z0]) / Q).astype(np.int64)
        t = q.reshape(-1, 3, 3); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); keep = (np.linalg.norm(n, axis=1) > 0) & ~(t[:, :, 2].max(1) <= 4); t = t[keep]; n = n[keep]
        if not len(t): continue
        dak = t[n[:, 2] > 0][:, :, :2] * Q
        F = unary_union([Polygon(d).buffer(.02) for d in dak]) if len(dak) else box(0, 0, 0, 0)
        kamer = next((ki for ki, k in enumerate(KN) if kam[k].contains(Point(F.centroid.x + X0, F.centroid.y + Y0))), -1) if not F.is_empty else -1
        lot = 0
        if kamer >= 0: lot = 7 if i in LOS or is_oud(shapely.affinity.translate(F, X0, Y0)) else kamer + 1
        telling['behouden' if lot == 7 else 'sloop' if lot else 'bestaand'] += 1
        delen = [(t, lot)]; F1 = shapely.affinity.translate(F, X0, Y0)
        if 0 < lot < 7 and F.area > 2000 and F1.intersection(blijft).area > 1000:
            R = [shapely.geometry.polygon.orient(shapely.affinity.translate(g.simplify(1), -X0, -Y0)) for g in vlakken(F1.intersection(blijft.buffer(1.2, join_style=2))) if g.area > 60]; delen = []; rest = t; print('   geknipt: pand van', round(F.area), 'm2, blijft', [round(r.area) for r in R])
            for r in R: b, rest = knip(rest, r); delen.append((b, 7))
            delen.append((rest, lot))
        jr = jr if 1200 < jr < 2030 else 1950; zaad = rnd.integers(0, 256)
        for t, lot in delen:
            u, ix = np.unique(t.reshape(-1, 3), axis=0, return_inverse=True); ix = ix.reshape(-1); V.append(u); I.append(ix + nv); nv += len(u); A.append(np.tile([max(0, min(255, jr - 1800)), lot, SOORT.get(i, 0), zaad], (len(u), 1)))
            zt = t[:, :, 2].mean(1) * Q
            for d, z in zip(t[:, :, :2] * Q, zt): tris.append((z, d, lot))
        voet[i] = F
    V = np.concatenate(V); I = np.concatenate(I); A = np.concatenate(A).astype(np.uint8); print('  ', nv, 'punten', len(I) // 3, 'driehoeken', dict(telling))
    xy = (V[:, :2] + SHIFT).astype(np.uint16)
    schrijf('gebouwen.json', np.array([nv, len(I)], np.uint32), xy[:, 0], xy[:, 1], V[:, 2].astype(np.uint16), A[:, 0], A[:, 1], A[:, 2], A[:, 3], delta(I))

    bx = [round(min(p[0] for k in kamers for p in k['p'])) - 50, round(min(p[1] for k in kamers for p in k['p'])) - 50, round(max(p[0] for k in kamers for p in k['p'])) + 50, round(max(p[1] for k in kamers for p in k['p'])) + 50]
    woon = np.array(woon) - [X0, Y0]; ok = ((woon >= 0) & (woon <= [X1 - X0, Y1 - Y0])).all(1); woon = woon[ok]
    schrijf('woningen.json', np.array([len(woon)], np.uint32), np.round(woon[:, 0] / Q + SHIFT).astype(np.uint16), np.round(woon[:, 1] / Q + SHIFT).astype(np.uint16))
    R = pickle.load(open(f'{RUW}/bgt.pkl', 'rb'))
    # hartlijn van de Gouwe (vaarroute van het schip): midden van het water per 20 m, vanaf de hefbrug naar beide kanten
    W = unary_union([g for k, h, g in R['waterdeel']]).intersection(K); gouwe = {}
    for d in (1, -1):
        x = 105093.
        for y in np.arange(450870, Y1 - 1 if d > 0 else Y0 + 1, 20 * d):
            L = [l for l in getattr(W.intersection(LineString([(X0, y), (X1, y)])), 'geoms', [W.intersection(LineString([(X0, y), (X1, y)]))]) if l.length > 14]
            l = min(L, key=lambda l: abs((l.bounds[0] + l.bounds[2]) / 2 - x)); b = l.bounds; x = .5 * x + .5 * (b[0] + b[2]) / 2 if b[2] - b[0] < 70 else x; gouwe[y] = x
    gouwe = [[round(gouwe[y] - X0, 1), round(float(y) - Y0, 1)] for y in sorted(gouwe)]; print('  gouwe', gouwe[0], gouwe[len(gouwe) // 2], gouwe[-1])
    spoor = [[[round(x - X0, 1), round(y - Y0, 1)] for x, y, *_ in l.coords] for k, h, g in R['spoor'] for l in (g.intersection(K).geoms if hasattr(g.intersection(K), 'geoms') else [g.intersection(K)]) if l.length > 5]
    vz = [[s, round(F.centroid.x, 1), round(F.centroid.y, 1)] for i, s in SOORT.items() if s in (1, 2, 4) and i in voet for F in [voet[i]] if not F.is_empty]
    json.dump(dict(oorsprong=[X0, Y0], maat=[X1 - X0, Y1 - Y0], q=Q, shift=SHIFT, planvak=bx, gouwe=gouwe, kamers=kamers, velden=velden, blokken=plan, grond=grond, spoor=spoor, voorzieningen=vz), open(f'{UIT}/plan.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print('klaar; totaal', round(sum(os.path.getsize(f'{UIT}/{f}') for f in os.listdir(UIT)) / 1e6, 2), 'MB')
    pickle.dump((plan, kamers, bx, voet, tris), open(TUSSEN, 'wb'))
else:
    plan, kamers, bx, voet, tris = pickle.load(open(TUSSEN, 'rb'))

if 'grond' in STAP:
    # ---------------------------------------------------------------- ondergrond (BGT)
    print('ondergrond'); R = pickle.load(open(f'{RUW}/bgt.pkl', 'rb'))
    lagen = collections.defaultdict(list); op1 = collections.defaultdict(list); water = []
    for laag in ('wegdeel', 'begroeidterreindeel', 'onbegroeidterreindeel'):
        for k, h, g in R[laag]:
            if k in KL and h in (0, 1): (lagen if h == 0 else op1)[KL[k]].append(g)
    for k, h, g in R['waterdeel']: water.append(g)
    W = set_precision(unary_union(water).intersection(K), .01); dek = unary_union([g for k, h, g in R['overbruggingsdeel'] if k in ('dek', 'landhoofd', 'sloof')]).intersection(K)
    gv, gk, gi, gn = [], [], [], 0
    def tri(P, z, k):
        global gn
        P = shapely.geometry.polygon.orient(P); ringen = [np.array(P.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in P.interiors]; ringen = [r for r in ringen if len(r) >= 3]
        v = np.concatenate(ringen); e = np.cumsum([len(r) for r in ringen]).astype(np.uint32); ix = earcut.triangulate_float64(v, e).astype(np.int64)
        if not len(ix): return
        t = v[ix].reshape(-1, 3, 2); a, b = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; cw = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < 0; ix = ix.reshape(-1, 3); ix[cw] = ix[cw][:, ::-1]
        gv.append(np.c_[v - [X0, Y0], np.full(len(v), z)]); gk.append(np.full(len(v), k)); gi.append(ix.reshape(-1) + gn); gn += len(v)
    def laag(g, z, k, tol=.12, minopp=1.):
        n = 0
        for P in vlakken(make_valid(g.simplify(tol))):
            if P.area >= minopp: tri(P, z, k); n += 1
        return n
    bodem = K.difference(W); laag(bodem, -.06, 0)
    for k, L in lagen.items(): print('  klasse', k, laag(unary_union(L).intersection(K), 0, k))
    laag(W, -1.4, 11, .15)
    laag(dek, .12, 12)
    for k, L in op1.items(): laag(unary_union(L).intersection(K), .2, k)
    # kades: wand van maaiveld naar water
    kv = []
    for P in vlakken(W.simplify(.15)):
        for r in [P.exterior, *P.interiors]:
            c = np.array(r.coords) - [X0, Y0]
            for a, b in zip(c, c[1:]):
                if min(a[0], b[0]) < .01 or min(a[1], b[1]) < .01 or max(a[0], b[0]) > X1 - X0 - .01 or max(a[1], b[1]) > Y1 - Y0 - .01: continue
                kv.append((a, b))
    for a, b in kv:
        gv.append(np.array([[*a, -.06], [*b, -.06], [*b, -1.4], [*a, -1.4]])); gk.append(np.full(4, 13)); gi.append(np.array([0, 1, 2, 0, 2, 3]) + gn); gn += 4
    gv = np.concatenate(gv); gk = np.concatenate(gk).astype(np.uint8); gi = np.concatenate(gi); print('  ', len(gv), 'punten', len(gi) // 3, 'driehoeken')
    g = np.round(gv / Q).astype(np.int64)
    schrijf('grond.json', np.array([len(gv), len(gi)], np.uint32), (g[:, 0] + SHIFT).astype(np.uint16), (g[:, 1] + SHIFT).astype(np.uint16), g[:, 2].astype(np.int16), gk, delta(gi))


if 'bomen' in STAP:
    # ---------------------------------------------------------------- bomen: 207 echte punten + deterministisch gestrooid in echt groen
    print('bomen'); R = pickle.load(open(f'{RUW}/bgt.pkl', 'rb')); gebouwd = STRtree(list(voet.values())); vl = list(voet.values()); bm = []
    weg = unary_union([shapely.affinity.translate(g, -X0, -Y0) for k, h, g in R['wegdeel'] if h == 0 and KL.get(k) in (1, 2, 10)]).buffer(1.2); shapely.prepare(weg)
    def vrij(x, y, r=2.2):
        p = Point(x, y); return not any(vl[j].distance(p) < r for j in gebouwd.query(p.buffer(r))) and not weg.contains(p)
    def strooi(P, dichtheid, r0, r1, soort, tussen):
        P = shapely.affinity.translate(P, -X0, -Y0); x0, y0, x1, y1 = P.bounds; n = rnd.poisson(P.area * dichtheid); shapely.prepare(P)
        for _ in range(n):
            for _ in range(6):
                x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
                if P.contains(Point(x, y)) and vrij(x, y) and all((x - a) ** 2 + (y - b) ** 2 > tussen ** 2 for a, b, *_ in bm[-60:]): bm.append((x, y, rnd.uniform(r0, r1), soort)); break
    for k, h, g in R['vegetatieobject_punt']: bm.append((g.x - X0, g.y - Y0, rnd.uniform(2.2, 3.4), 0))
    echt = len(bm)
    for k, h, g in R['begroeidterreindeel']:
        if h != 0: continue
        for P in vlakken(g.intersection(K)):
            if k == 'groenvoorziening' and P.area > 25: strooi(P, 1 / 120, 1.6, 3.6, 0, 5)
            elif k in ('loofbos', 'houtwal'): strooi(P, 1 / 48, 2.4, 4.4, 0, 4.5)
            elif k == 'boomteelt':
                r = np.array(P.minimum_rotated_rectangle.exterior.coords); e = max(r[1] - r[0], r[2] - r[1], key=lambda v: np.hypot(*v)); e = e / np.hypot(*e); f = np.array([-e[1], e[0]]); c = np.array(P.centroid.coords[0]); B = P.buffer(-1.5); shapely.prepare(B)
                for u in np.arange(-260, 260, 4.6):
                    for w in np.arange(-260, 260, 5.4):
                        q = c + e * u + f * w
                        if B.contains(Point(q)): bm.append((q[0] - X0, q[1] - Y0, .95, 1))
    bm = np.array(bm); print('  ', echt, 'echte bomen,', len(bm) - echt, 'gestrooid')
    schrijf('bomen.json', np.array([len(bm)], np.uint32), np.round(bm[:, 0] / Q + SHIFT).astype(np.uint16), np.round(bm[:, 1] / Q + SHIFT).astype(np.uint16), np.round(bm[:, 2] * 40).astype(np.uint8), bm[:, 3].astype(np.uint8))


if 'schaduw' in STAP:
    # ---------------------------------------------------------------- omgevingsschaduw op de ondergrond (nu en met plan)
    print('schaduw')
    def raster(met_plan):
        h = np.zeros((Y1 - Y0, X1 - X0), np.float32); hh = h.shape[0]
        for z, d, lot in sorted(tris, key=lambda t: t[0]):
            if met_plan and 1 <= lot <= 5: continue
            cv2.fillConvexPoly(h, np.round(np.c_[d[:, 0], hh - d[:, 1]] * 16).astype(np.int32), float(z), shift=4)
        if met_plan:
            for b in plan: cv2.fillPoly(h, [np.round(np.c_[np.array(b['p'])[:, 0], hh - np.array(b['p'])[:, 1]]).astype(np.int32)], b['l'] * 3.1)
        return h
    def ao(h):
        s = np.zeros_like(h); n = 0; hh, ww = h.shape; pad = 48; hp = np.pad(h, pad)
        for a in np.linspace(0, 2 * math.pi, 20, endpoint=False):
            m = np.zeros_like(h)
            for r in (1, 2, 3.5, 5.5, 8, 12, 17, 24, 34, 46):
                dx, dy = round(math.cos(a) * r), round(math.sin(a) * r); m = np.maximum(m, (hp[pad + dy:pad + dy + hh, pad + dx:pad + dx + ww] - np.minimum(h, 0)) / math.hypot(dx, dy))
            s += 1 / (1 + m * m); n += 1
        return cv2.GaussianBlur(np.clip(s / n, 0, 1), (0, 0), .8)
    h0 = raster(False); a0 = ao(h0); h1 = raster(True); a1 = ao(h1)
    cv2.imwrite(f'{UIT}/schaduw.webp', (a0 * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 72])
    hh = Y1 - Y0; cv2.imwrite(f'{UIT}/schaduw-plan.webp', (a1[hh - bx[3]:hh - bx[1], bx[0]:bx[2]] * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
    np.save(f'{RUW}/hoogte.npy', h0)


if 'net' in STAP:
    # ---------------------------------------------------------------- wegennet (NWB, hele gemeente en omgeving)
    print('wegennet'); exec(open(os.path.join(os.path.dirname(__file__), 'wegennet.py')).read())
    NET = wegennet(f'{RUW}/nwb_all.json', X0, Y0, X1, Y1, pickle.load(open(f'{RUW}/dosp.pkl', 'rb'))['straten'], f'{RUW}/buurten.json', os.path.join(os.path.dirname(__file__), 'tellingen.json'))
    json.dump(NET, open(f'{UIT}/wegennet.json', 'w'), separators=(',', ':'), ensure_ascii=False); print('  wegennet.json', os.path.getsize(f'{UIT}/wegennet.json') / 1e6, 'MB')


