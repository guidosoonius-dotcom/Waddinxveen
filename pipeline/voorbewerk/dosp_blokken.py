# Definitief Ontwerp Stedenbouwkundig Plan Noordkade (november 2026) -> kamers, bouwvolumes, groen, straten en water in RD (dosp.pkl)
# Bron: kaarten op pagina 36 (proefverkaveling, met en zonder uitgeefbaar groen), 48 (bouwvelden en te behouden panden) en 79 (ontsluiting, hieronder overgetrokken).
# dosp2rd.json zet beeldpunten om naar RD. Geijkt op de panden uit de BAG (t36, t48) en op de bouwvelden (t79); de wegen op pagina 79 vallen dan op het NWB.
import os; HIER = os.path.dirname(os.path.abspath(__file__)); os.chdir(os.environ["RUW"])
import json, pickle, collections
import cv2, numpy as np
from PIL import Image
from scipy import ndimage as nd
from shapely import make_valid, affinity
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
T = json.load(open(f'{HIER}/dosp2rd.json')); T36, T48 = np.array(T['t36']), np.array(T['t48'])
KN = ['S zuid', 'M zuid', 'L', 'M noord', 'S noord']
# pagina 119: woningen, parkeerplaatsen, bvo wonen, voorzieningen, hub; pagina 121: oppervlak in m2
PROG = {'S noord': (206, 222, 24625, 1600, 5770, 26167), 'M noord': (502, 541, 59945, 3895, 14060, 73220), 'L': (291, 313, 34705, 2255, 8140, 63411), 'M zuid': (228, 245, 27165, 1765, 6370, 25372), 'S zuid': (316, 340, 37715, 1985, 0, 30170)}
U = 6  # vergroting voor gladde contouren
laad = lambda f: np.asarray(Image.open(f'dosp/{f}').convert('RGB').resize((344 * U, 661 * U), Image.LANCZOS)).astype(int)
A, B = laad('im_36_1.png'), laad('im_36_0.png')
KLEUR = {'gebouw': [(197, 197, 200), (160, 160, 165)], 'groen': [(172, 208, 131)], 'hof': [(178, 234, 77)], 'weg': [(255, 255, 208)], 'water': [(188, 228, 250)], 'wit': [(255, 255, 255)], 'lijn': [(226, 150, 215), (150, 130, 235)]}
N, C = zip(*[(k, c) for k, L in KLEUR.items() for c in L]); D = np.stack([((A - c) ** 2).sum(2) for c in np.array(C)]); klas = np.array([list(KLEUR).index(k) for k in N])[D.argmin(0)]; KL = {k: klas == i for i, k in enumerate(KLEUR)}
rd = lambda p: np.c_[p / U, np.ones(len(p))] @ T36[:2].T
def vormen(m, tol, minopp, glad=1.6):  # masker -> veelhoeken met gaten, in beeldpunten van de vergroting
    m = (cv2.GaussianBlur(m.astype(np.float32), (0, 0), glad) > .5).astype(np.uint8); cs, h = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); uit = []
    for i, c in enumerate(cs):
        if h[0][i][3] >= 0 or cv2.contourArea(c) < minopp: continue
        s = lambda c: cv2.approxPolyDP(c, tol, True)[:, 0].astype(float) + .5; gaten = []; j = h[0][i][2]
        while j >= 0:
            if cv2.contourArea(cs[j]) > minopp / 3 and len(s(cs[j])) > 2: gaten.append(s(cs[j]))
            j = h[0][j][0]
        if len(s(c)) > 2: uit.append(make_valid(Polygon(s(c), gaten)))
    return [q for P in uit for q in getattr(P, 'geoms', [P]) if q.geom_type == 'Polygon' and q.area >= minopp]
naar = lambda P: Polygon(rd(np.array(P.exterior.coords)), [rd(np.array(r.coords)) for r in P.interiors])
m2 = abs(np.linalg.det(T36[:2, :2])) / U ** 2  # vierkante meter per beeldpunt

# kamers: gekleurd gebied, gesplitst langs de sloten tussen M noord / L / M zuid
vol = nd.binary_fill_holes(nd.binary_opening(~KL['wit'], iterations=5)); yy, xx = np.mgrid[:vol.shape[0], :vol.shape[1]] / U; grens = {'M noord': 233 + (xx - 130) * 4.5 / 142, 'L': 390.8 + (xx - 157) * 2.5 / 95}
lab, n = nd.label(vol); kamer = np.full(vol.shape, -1)
for i in range(1, n + 1):
    q = lab == i; cy, cx = nd.center_of_mass(q); cy /= U; cx /= U
    if q.sum() * m2 < 3000: continue
    if cy < 90 and cx < 190: kamer[q] = 4
    elif cy > 465: kamer[q] = 0
    else: kamer[q & (yy < grens['M noord'])] = 3; kamer[q & (yy >= grens['M noord']) & (yy < grens['L'])] = 2; kamer[q & (yy >= grens['L'])] = 1
kam = {}
for i, k in enumerate(KN): kam[k] = naar(max(vormen(kamer == i, 4, 500), key=lambda P: P.area)); print(f'{k}: {kam[k].area:.0f} m2, plan {PROG[k][5]} ({(kam[k].area / PROG[k][5] - 1) * 100:+.1f}%)')
balkon = [naar(P) for P in vormen(vol & (kamer < 0) & (xx > 280), 4, 400)]

# te behouden panden (grijs op pagina 48), naar de 36-uitsnede gebracht
K = np.asarray(Image.open('dosp/im_48_0.png').convert('RGB')).astype(int); grijs = K.max(2) - K.min(2) < 8; V3 = np.ones((3, 3), bool)
weg48 = nd.binary_opening(nd.binary_closing(grijs & (K.min(2) > 160) & (K.max(2) < 190), structure=V3), structure=V3, iterations=2); oud48 = (grijs & (K.min(2) > 194) & (K.max(2) < 223) & ~nd.binary_dilation(weg48, iterations=2)).astype(np.float32)
M = np.diag([U, U, 1.]) @ np.linalg.inv(T36) @ T48; oud = (cv2.warpAffine(oud48, M[:2], vol.shape[::-1], flags=cv2.INTER_LINEAR) > .5) & nd.binary_dilation(kamer >= 0, iterations=3)
oud = nd.binary_opening(nd.binary_closing(oud, structure=V3, iterations=9), structure=V3, iterations=7); behoud = oud & (kamer >= 0); lo, no = nd.label(behoud); vast = KL['gebouw'] & (nd.uniform_filter(KL['gebouw'].astype(np.float32), 15) > .55)
for i in range(1, no + 1):
    if vast[lo == i].mean() < .6: behoud[lo == i] = False  # stukjes van de nieuwe weg
hoofdweg = nd.binary_closing(cv2.warpAffine(weg48.astype(np.float32), M[:2], vol.shape[::-1], flags=cv2.INTER_LINEAR) > .5, iterations=6) & (kamer >= 0)
# bouwvelden (grijs op de kaart zonder binnentuinen), min hof, straat en behouden panden
velden = (B.max(2) - B.min(2) < 24) & (B.min(2) > 150) & (B.max(2) < 225) & (kamer >= 0); velden = nd.binary_opening(nd.binary_closing(velden, structure=V3, iterations=4), structure=V3, iterations=13)
hof = nd.binary_opening(nd.binary_closing(KL['hof'], structure=V3, iterations=5), structure=V3, iterations=6); HUB = [(124, 32), (172, 134), (228, 309), (248, 428)]
nieuw = velden & ~nd.binary_dilation(behoud, iterations=9) & ~hof; veldn = nd.binary_opening(velden & ~nd.binary_dilation(behoud, iterations=9), structure=V3, iterations=12); bouw = nieuw
# ieder bouwveld: ring rond het hof, langs de hofranden in stukken geknipt
blok_lab, nb = nd.label(veldn); stukken = []; bvn = 0; velden = []
for i in range(1, nb + 1):
    q = blok_lab == i
    if q.sum() * m2 < 250: continue
    ys, xs = np.nonzero(q); k = KN[np.bincount(kamer[q][kamer[q] >= 0]).argmax()]; c = (xs.mean() / U, ys.mean() / U); ishub = any(q[int(y * U), int(x * U)] for x, y in HUB)
    veld = unary_union([P.buffer(0) for P in vormen(q, 7, 300, 3)]); ring = unary_union([P.buffer(0) for P in vormen(q & ~hof, 7, 200, 3)]); bvn += 1; velden.append((k, bvn, naar(max(getattr(veld, 'geoms', [veld]), key=lambda z: z.area)), float((q & hof).sum() * m2), bool(ishub)))
    if ishub: stukken.append(['hub', k, bvn, veld]); continue
    x0, y0, x1, y1 = veld.bounds; H = [P for P in vormen(q & hof, 5, 300)]
    if H: hx0, hy0, hx1, hy1 = unary_union(H).bounds; ysn = sorted({y0, max(y0, hy0) if hy0 - y0 > 20 else y0, min(y1, hy1) if y1 - hy1 > 20 else y1, y1})
    else: ysn = [y0, y1]
    for a, b in zip(ysn, ysn[1:]):
        for P in getattr(d := ring.intersection(box(x0 - 1, a, x1 + 1, b)), 'geoms', [d]):
            if P.geom_type != 'Polygon' or P.area * m2 < 60: continue
            u0, v0, u1, v1 = P.bounds; lang = max(u1 - u0, v1 - v0) * m2 ** .5; m = max(1, round(lang / 27))
            for j in range(m):
                S = P.intersection(box(u0 + (u1 - u0) * j / m, v0, u0 + (u1 - u0) * (j + 1) / m, v1) if u1 - u0 > v1 - v0 else box(u0, v0 + (v1 - v0) * j / m, u1, v0 + (v1 - v0) * (j + 1) / m)); S = max(getattr(S, 'geoms', [S]), key=lambda z: z.area)
                if S.area * m2 > 45: stukken.append(['blok', k, bvn, S])
# Parktoren: hoek van het blok in het Noordkadepark, voetafdruk hooguit 800 m2 (spelregel 8)
tor = box(151 * U, 191 * U, 165.5 * U, 204 * U); st2 = []; tb = next(b for s, k, b, P in stukken if k == 'M noord' and P.intersects(tor) and s == 'blok')
for s, k, b, P in stukken:
    if b == tb: P = P.difference(tor.buffer(.5)); P = max(getattr(P, 'geoms', [P]), key=lambda z: z.area)
    if P.area * m2 > 40: st2.append([s, k, b, P])
stukken = st2 + [['accent', 'M noord', tb, tor]]

# lagen volgens de spelregels: basis 4 met hooguit 1 verschil, per blok een sprong van maximaal 4 in het midden, Parktoren 10
rnd = np.random.default_rng(2026); uit = []; rand = unary_union([kam[k] for k in KN]).buffer(2).buffer(-2)
for k in KN:
    L = [[s, b, naar(P)] for s, kk, b, P in stukken if kk == k]; w, pp, bw, bv, bh, _ = PROG[k]; doel = bw + bv
    if True:
        blk = [q for q in L if q[0] == 'blok']; acc = [q for q in L if q[0] == 'accent']; doel -= sum(10 * q[2].area for q in acc)
        basis = np.array([4. + rnd.choice([-1, 0, 0, 1]) for _ in blk]); per = collections.defaultdict(list)
        for i, q in enumerate(blk): per[q[1]].append(i)
        midden = lambda P: rand.exterior.distance(P.centroid) > 24 if rand.geom_type == 'Polygon' else min(kam[k].exterior.distance(P.centroid), 99) > 20
        spr = [max([i for i in I if midden(blk[i][2]) and blk[i][2].area > 120] or [None], key=lambda i: -1 if i is None else blk[i][2].area * rnd.uniform(.7, 1.3)) for b, I in per.items() if not any(a[1] == b for a in acc)]; spr = [i for i in spr if i is not None]
        opp = np.array([q[2].area for q in blk]); lg = basis.copy(); ruimte = max(0, doel - 3.15 * opp.sum()) * .7; top = {}
        for i in rnd.permutation(spr):  # hoogtesprongen zolang er vloeroppervlak over is
            h = int(rnd.choice([6, 7, 7, 8])); x = (h - 3.5) * opp[i]
            if x < ruimte: top[i] = h; lg[i] = h; ruimte -= x
        for _ in range(3000):  # dan de basis zo dicht mogelijk bij het vloeroppervlak uit het plan: 3 tot 5 lagen
            r = doel - (lg * opp).sum(); i = rnd.integers(len(blk))
            if abs(r) < opp.min() * .6: break
            if i in top: continue
            if r > 0 and lg[i] < 5 and opp[i] < 1.9 * r: lg[i] += 1
            elif r < 0 and lg[i] > 3 and opp[i] < -1.9 * r: lg[i] -= 1
        for (s, b, P), l in zip(blk, lg): uit.append((s, k, b, P, int(l)))
        for s, b, P in acc: uit.append((s, k, b, P, 10))
        for s, b, P in L:
            if s == 'hub': uit.append((s, k, b, P, max(3, round(bh / P.area))))
        t = sum(l * P.area for s, kk, b, P, l in uit if kk == k and s != 'hub'); print(f'{k}: {len(L)} volumes in {len(per)} blokken, voet {opp.sum():.0f} m2, bvo {t:.0f} van {bw + bv} ({t / (bw + bv) * 100:.0f}%), hoogste {int(lg.max())}, sprongen {sum(lg > 5)}, hub', [(round(P.area), l) for s, kk, b, P, l in uit if kk == k and s == 'hub'], 'plan', bh)
# ondergrond
gr = {}; rest = kamer >= 0
for naam, m in (('groen', rest & ~hoofdweg & ~KL['weg'] & ~KL['water'] & ~hof & ~veldn & ~behoud), ('hof', hof), ('weg', KL['weg'] | hoofdweg), ('water', KL['water'] & ~hoofdweg), ('hoofdweg', hoofdweg)):
    gr[naam] = [naar(P) for P in vormen(nd.binary_opening(m & rest, iterations=2), 3, 160)]; print(naam, len(gr[naam]), f'{sum(P.area for P in gr[naam]):.0f} m2')
gr['groen'] += balkon; bh = [naar(P) for P in vormen(behoud, 5, 200, 3)]; print('behouden', len(bh), f'{sum(P.area for P in bh):.0f} m2')
# buurtontsluiting (pagina 79, beeldpunten op dubbele grootte): eindpunten zijn een bestaande straat of een knoop per kamer
W79 = [('Staringlaan', [(300, 196), (300, 33)], 'S noord'), ('S noord', [(300, 33), (342, 31), (498, 31), (507, 42), (507, 188)], 'Staringlaan'),
       ('Staringlaan', [(507, 190), (507, 262), (519, 290), (519, 420)], 'M noord'), ('M noord', [(519, 420), (735, 420)], 'Noordkade'),
       ('M noord', [(519, 420), (519, 445), (500, 490), (500, 645), (515, 660), (555, 662), (570, 690), (572, 745), (557, 780), (557, 868), (537, 885)], 'L'), ('L', [(537, 885), (640, 878), (742, 872)], 'Noordkade'),
       ('L', [(537, 885), (523, 897), (523, 1000), (540, 1018), (595, 1018), (608, 1035), (608, 1100)], 'M zuid'), ('M zuid', [(608, 1100), (608, 1150), (595, 1165), (560, 1170), (548, 1185), (548, 1280)], 'Willem de Zwijgerlaan'),
       ('Willem de Zwijgerlaan', [(614, 1281), (612, 1385), (600, 1407), (585, 1415), (583, 1470)], 'S zuid'), ('S zuid', [(583, 1470), (583, 1530), (598, 1550), (707, 1552)], 'Noordkade')]
straten = [(a, (np.c_[np.array(q, float), np.ones(len(q))] @ np.array(T['t79'])[:2].T).tolist(), b) for a, q, b in W79]
pickle.dump(dict(kam=kam, blokken=uit, velden=velden, grond=gr, behoud=bh, prog=PROG, straten=straten), open('dosp.pkl', 'wb'))  # velden: (kamer, nummer, omtrek, m2 binnentuin, is een hub)
