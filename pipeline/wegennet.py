"""NWB-wegvakken -> compacte routeergraaf. Snelheden zijn geschat uit wegbeheerder en straatnaam (het NWB-bestand hier bevat geen maximumsnelheden)."""
import json
import networkx as nx
import numpy as np
from shapely.geometry import LineString, Point

AUTO = {'RB', 'HR', 'PAR', 'ERF', 'AFR', 'OPR', 'NRB', 'PST', 'DST', 'VBW', 'VBS', 'PKB', 'PC', 'TRB'}
STROOM = {'Kerkweg-Oost', 'Kerkweg-West', 'Brugweg', 'Noordkade', 'Zuidkade', 'Oranjelaan', 'Juliana van Stolberglaan', 'Beethovenlaan', 'Willem de Zwijgerlaan', 'Staringlaan', 'Dreef', 'Beijerincklaan', 'Kanaaldijk', 'Chopinlaan', 'Sniepweg', 'Vredenburghlaan', 'Mauritslaan'}
# poorten: (naam, uit-knoop, in-knoop, aandeel van de ritten). Aandelen zijn AANNAMES tot het verkeersmodel van de gemeente beschikbaar is.
POORT = [('Gouda', 106620, 448900, .17), ('A12 Den Haag / Zoetermeer', (98201, 449587), (98196, 449569), .15), ('A12 Utrecht', (108482, 450676), (109702, 452352), .09), ('A20 Rotterdam', (104709, 446760), (104685, 446591), .12),
         ('Boskoop / Alphen', 105323, 455216, .12), ('Hazerswoude / Leiden', (100287, 454675), (100287, 454666), .05), ('Moordrecht', (104463, 446440), (104472, 446448), .02), ('Reeuwijk / Bodegraven', 106930, 450800, .03),
         ('Centrum Waddinxveen', 104720, 450900, .12), ('Vredenburgh en Coenecoop', 104850, 449250, .13)]


def buurtweg(E, straten):
    """Voegt de nieuwe buurtweg toe: knipt de bestaande straat waar hij aansluit. Geeft de knoop per kamer."""
    nieuw = {}; teller = [-1]
    def knoop(): teller[0] -= 1; return teller[0]
    def haak(naam, p):
        i = min((i for i, e in enumerate(E) if e[4] == naam), key=lambda i: LineString(E[i][5]).distance(Point(p))); u, v, t, r, n, a = E[i]; L = LineString(a); d = L.project(Point(p)); q = np.array(L.interpolate(d).coords[0])
        if min(d, L.length - d) < 6: return u if d < 6 else v, a[0] if d < 6 else a[-1]
        s = np.array([L.project(Point(c)) for c in a]); k = knoop(); f = d / L.length; E[i] = [u, k, t * f, r, n, np.vstack([a[s < d], q])]; E.append([k, v, t * (1 - f), r, n, np.vstack([q, a[s >= d]])]); return k, q
    for a, p, b in straten:
        p = np.array(p); eind = []
        for naam, j in ((a, 0), (b, -1)):
            if any(e[4] == naam for e in E): k, p[j] = haak(naam, p[j])
            else: k = nieuw.setdefault(naam, None) or knoop(); nieuw[naam] = k
            eind.append(k)
        ln = float(np.hypot(*np.diff(p, axis=0).T).sum()); E.append([*eind, ln / ((15 if (a, b) == ('M noord', 'L') else 24) / 3.6) + 4, 0, 'Buurtontsluiting', p])  # tussen M noord en L is de auto te gast
    return nieuw


def wegennet(pad, X0, Y0, X1, Y1, straten=()):
    d = json.load(open(pad)); f = d['features'] if isinstance(d, dict) else d; E = []; gezien = set()
    for q in f:
        p = q['properties']
        if p['bstCode'] not in AUTO or p['wvkId'] in gezien: continue
        gezien.add(p['wvkId']); g = q['geometry']; L = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
        a = np.concatenate([np.array(l)[:, :2] for l in L]); w, b, n = p['wegbehsrt'], p['bstCode'], p['sttNaam']; ln = float(np.hypot(*np.diff(a, axis=0).T).sum())
        v = 100 if w == 'R' and b == 'HR' else 60 if b in ('AFR', 'OPR') else 68 if w == 'P' else 40 if n in STROOM else 24
        if b in ('ERF', 'PAR'): v = 16
        E.append([int(p['jteIdBeg']), int(p['jteIdEnd']), ln / (v / 3.6) + 4, {'B': 0, 'H': 1, 'T': 2}[p['rijrichtng']], n, a])
    wijk = buurtweg(E, straten)
    G = nx.DiGraph()
    for u, v, t, r, *_ in E:
        if r != 2: G.add_edge(u, v)
        if r != 1: G.add_edge(v, u)
    hoofd = max(nx.weakly_connected_components(G), key=len); E = [e for e in E if e[0] in hoofd]
    pos = {}
    for u, v, *_, a in E: pos[u] = a[0]; pos[v] = a[-1]
    ids = {k: i for i, k in enumerate(pos)}; XY = np.array(list(pos.values())); sleutel = list(pos)
    uit = {k for k in G if G.out_degree(k)}; into = {k for k in G if G.in_degree(k)}; scc = max(nx.strongly_connected_components(G), key=len)
    def bij(x, y, ok): m = np.hypot(XY[:, 0] - x, XY[:, 1] - y); m[[k not in ok for k in sleutel]] = 1e9; return int(m.argmin())
    P = []
    for n, a, b, w in POORT:
        if isinstance(a, tuple): u, i = bij(*a, into), bij(*b, uit)
        else: u = i = bij(a, b, scc)
        P.append([n, u, i, w])
    namen = sorted({e[4] for e in E}); nix = {n: i for i, n in enumerate(namen)}; R = []
    for u, v, t, r, n, a in E:
        s = np.array(LineString(a).simplify(.4).coords); binnen = (s[:, 0].max() > X0 - 30) and (s[:, 0].min() < X1 + 30) and (s[:, 1].max() > Y0 - 30) and (s[:, 1].min() < Y1 + 30)
        R.append([ids[u], ids[v], round(t, 1), r, nix[n]] + ([[round(float(c), 1) for c in (s - [X0, Y0]).ravel()]] if binnen else []))
    brug = [i for i, e in enumerate(E) if e[4] == 'Kerkweg-Oost' and e[5][:, 0].max() > 105100]
    assert len(brug) == 1, brug
    return dict(knopen=[[round(float(x - X0), 1), round(float(y - Y0), 1)] for x, y in XY], vakken=R, namen=namen, poorten=P, brug=brug[0], wijk={k: ids[v] for k, v in wijk.items()}, scc=[i for i, k in enumerate(sleutel) if k in scc])
