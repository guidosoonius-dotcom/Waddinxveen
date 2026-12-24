"""NWB-wegvakken -> compacte routeergraaf met bestemmingen. Snelheden zijn geschat uit wegbeheerder en straatnaam (het NWB-bestand hier bevat geen maximumsnelheden)."""
import json
import networkx as nx
import numpy as np
from shapely.geometry import LineString, Point, shape
from shapely.prepared import prep

AUTO = {'RB', 'HR', 'PAR', 'ERF', 'AFR', 'OPR', 'NRB', 'PST', 'DST', 'VBW', 'VBS', 'PKB', 'PC', 'TRB'}
# hoofdwegen: in Waddinxveen de wegen die de gemeente als GOW50 aanmerkt (Omgevingsprogramma Mobiliteit en Verkeer, figuur 10)
STROOM = {'Kerkweg-Oost', 'Noordkade', 'Juliana van Stolberglaan', 'Koningin Wilhelminasingel', 'Koningin Wilhelminaplein', 'Brederolaan', 'Beethovenlaan', 'Willem de Zwijgerlaan', 'Staringlaan', 'Dreef', 'Esdoornlaan', 'Beijerincklaan', 'Kanaalstraat', 'Kanaaldijk', 'Chopinlaan', 'Zuidplaslaan', 'Sniepweg', 'Vredenburghlaan', 'Mauritslaan'}
# gemiddelde snelheid in km/u in en om Waddinxveen: HOOFD op hoofdwegen en ZIJ in zijstraten, plus vier seconden per kruispunt. Een paar straten wijken af. Zo past het model het best bij de tellingen (pipeline/ijken.mjs)
HOOFD, ZIJ = 40, 17; SNEL = {'Oranjelaan': 25, 'Noordkade': 35, 'Noordeinde': 45, 'Dorpstraat': 12, 'Kerkweg-West': 28, 'Brugweg': 35, 'Zuidkade': 30}
# in uitvoering, klaar eind 2029 (N207 Zuid, provincie): (straat, van, naar, lengte in meter). Punten ten opzichte van (X0, Y0), overgenomen van de kaart in het MER.
# De rotonde ligt ten westen van de Beethovenlaan; bij 'gouwebos' sloot de geschrapte tunnel onder het Gouwebos aan.
PUNT = {'rotonde': (-1000, (-381, 1710)), 'gouwebos': (-1001, (-372, 2930))}
GEPLAND = [('Verlengde Bentwoudlaan', ('Vredenburghlaan', -1178, 59), 'rotonde', 1855), ('Verlengde Bentwoudlaan', 'rotonde', 'gouwebos', 1360), ('Verlengde Bentwoudlaan', 'gouwebos', ('Hoogeveenseweg', -644, 4444), 1600), ('Verlengde Beethovenlaan', 'rotonde', ('Beethovenlaan', 319, 1549), 670)]
# waar die wegen precies komen te liggen, in RD: de kaart van de provincie bij het inpassingsplan, en langs 't Suyt figuur 4.8c van het akoestisch onderzoek. Voor het beeld en het geluid; de routes rekenen met de lengte hierboven
LIGGING = [
    [(102387, 450107), (102401, 450198), (102431, 450258), (102518, 450379), (102828, 450700), (102961, 450833), (103005, 450883), (103053, 450949), (103104, 451040), (103128, 451098), (103147, 451181), (103163, 451264), (103169, 451760)],
    [(103169, 451760), (103174, 451859), (103177, 452667), (103178, 452980)],
    [(103178, 452980), (103165, 453288), (103162, 453475), (103147, 453560), (103126, 453661), (103065, 453848), (103039, 453910), (102956, 454034), (102802, 454221), (102760, 454283), (102704, 454345)],
    [(103169, 451760), (103840, 451723), (103869, 451599)]]
# poorten: (naam, uit-knoop, in-knoop, aandeel van de ritten). De aandelen komen uit pipeline/ijken.mjs; de rest van de ritten (35%) blijft in het dorp.
POORT = [('Gouda', 106620, 448900, .14), ('A12 Den Haag / Zoetermeer', (98201, 449587), (98196, 449569), .155), ('A12 Utrecht', (108482, 450676), (109702, 452352), .025), ('A20 Rotterdam', (104475, 446070), (104402, 445941), .11),
         ('Boskoop / Alphen (N207)', 105323, 455216, .10), ('Hazerswoude / Leiden', (100287, 454675), (100287, 454666), .06), ('Reeuwijk / Bodegraven', 106930, 450800, .025), ('Boskoop centrum', 104850, 454275, .035)]
# aansluiting Moordrecht op de A20, net buiten het opgehaalde gebied: hier kiest het verkeer van en naar Rotterdam tussen de snelweg en de Moordrechtboog. (straat, van, naar, seconden), punten ten opzichte van (X0, Y0)
A20 = {'in': (-1100, (852, -4109)), 'uit': (-1101, (925, -3980))}
AFSLAG = [('Rijksweg', 'in', ('Rijksweg', 1135, -3459), 30), ('Moordrechtboog', 'in', ('Moordrechtboog', 922, -3602), 65), ('Rijksweg', ('Rijksweg', 1159, -3290), 'uit', 30), ('Moordrechtboog', ('Moordrechtboog', 913, -3610), 'uit', 55)]
# fietspaden en paadjes die in het NWB als gewone straat staan: het model stuurde er auto's over. [straat, x, y] ten opzichte van (X0, Y0), nagekeken op de luchtfoto en in de BGT
DICHT = [('Zonnehof', -288.7, -335.7), ('Zonnehof', -287.8, -346.5), ('Moerkapellepad', 267.6, -1541.8), ('Moerkapellepad', 223.1, -1577.2), ('Moerkapellepad', 151.1, -1637.3), ('de Akker', 198.2, -162.3), ('de Akker', 192.4, -167.3), ('Schaepmanhoeve', 185.6, -170.1)]
# arbeidsplaatsen per buurt: AANNAME, opgeteld gelijk aan de 14.509 van het regionale verkeersmodel (RVMH 5.0); de rest is verdeeld naar inwoners
BANEN = {'Coenecoop': 2600, 'West 2': 2200, 'Zuid': 900, 'Centrum': 900, 'Noordkade': 700, "'t Weegje": 600, 'Bedrijventerrein Mercuriusweg': 500, 'West 1': 500}; BANEN_ALLE = 14509


def buurten(pad, XY, scc, straten):
    """CBS-buurten van Waddinxveen: [naam, inwoners, arbeidsplaatsen, [[knoop, gewicht], ...]]. Hooguit acht knopen per buurt, zo ver mogelijk uit elkaar en liefst niet aan een doorgaande weg."""
    F = [q for q in json.load(open(pad))['features'] if q['properties']['gemeentenaam'] == 'Waddinxveen']; R = []
    inw = np.array([max(0, q['properties']['aantalInwoners']) for q in F], float); vast = np.array([BANEN.get(q['properties']['buurtnaam'], 0) for q in F], float); banen = vast + inw / inw.sum() * (BANEN_ALLE - vast.sum()); druk = STROOM | {'Henegouwerweg'}
    for q, i, b in zip(F, inw, banen):
        P = prep(shape(q['geometry'])); ks = [k for k in scc if P.contains(Point(XY[k]))]; ks = np.array([k for k in ks if not straten[k] & druk and not any(n.startswith('Rijksweg') or 'Rykswg' in n for n in straten[k])] or ks); p = XY[ks]
        kies = [int(((p - p.mean(0)) ** 2).sum(1).argmin())]; d = ((p - p[kies[0]]) ** 2).sum(1)
        while len(kies) < min(8, len(ks)): j = int(d.argmax()); kies.append(j); d = np.minimum(d, ((p - p[j]) ** 2).sum(1))
        w = np.bincount(((p[:, None] - p[kies][None]) ** 2).sum(2).argmin(1), minlength=len(kies)) / len(ks); R.append([q['properties']['buurtnaam'], int(i), round(float(b)), [[int(ks[j]), round(float(v), 3)] for j, v in zip(kies, w)]])
    return R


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


def wegennet(pad, X0, Y0, X1, Y1, straten=(), cbs=None, tellingen=None, rand=30):  # rand: tot hoever buiten de uitsnede een weg zijn vorm houdt
    d = json.load(open(pad)); f = d['features'] if isinstance(d, dict) else d; E = []; gezien = set()
    for q in f:
        p = q['properties']
        if p['bstCode'] not in AUTO or p['wvkId'] in gezien: continue
        gezien.add(p['wvkId']); g = q['geometry']; L = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
        a = np.concatenate([np.array(l)[:, :2] for l in L]); w, b, n = p['wegbehsrt'], p['bstCode'], p['sttNaam']; ln = float(np.hypot(*np.diff(a, axis=0).T).sum())
        v = 100 if w == 'R' and b == 'HR' else 60 if b in ('AFR', 'OPR') else 68 if w == 'P' else HOOFD if n in STROOM else 24
        if 102900 < a[0][0] < 106500 and 447500 < a[0][1] < 454600: v = SNEL.get(n, ZIJ if v == 24 else v)
        if b in ('ERF', 'PAR'): v = 16
        E.append([int(p['jteIdBeg']), int(p['jteIdEnd']), ln / (v / 3.6) + 4, {'B': 0, 'H': 1, 'T': 2}[p['rijrichtng']], n, a])
    wijk = buurtweg(E, straten)
    def einde(naam, x, y): return min(((k, p) for e in E if e[4] == naam for k, p in ((e[0], e[5][0]), (e[1], e[5][-1]))), key=lambda q: np.hypot(q[1][0] - X0 - x, q[1][1] - Y0 - y))
    for n, a, b, ln in GEPLAND: a, b = [(PUNT[q][0], np.array(PUNT[q][1], float) + [X0, Y0]) if q in PUNT else einde(*q) for q in (a, b)]; E.append([a[0], b[0], ln / (60 / 3.6) + 15, 0, n, np.array([a[1], b[1]])])
    plan = {id(e): np.array(v, float) for e, v in zip(E[-len(GEPLAND):], LIGGING)}
    for n, a, b, t in AFSLAG: a, b = [(A20[q][0], np.array(A20[q][1], float) + [X0, Y0]) if q in A20 else einde(*q) for q in (a, b)]; E.append([a[0], b[0], t, 1, n, np.array([a[1], b[1]])])
    dicht = {id(min((e for e in E if e[4] == n), key=lambda e: LineString(e[5]).distance(Point(X0 + x, Y0 + y)))) for n, x, y in DICHT}; G = nx.DiGraph()
    for u, v, t, r, *_ in E:
        if r != 2: G.add_edge(u, v)
        if r != 1: G.add_edge(v, u)
    hoofd = max(nx.weakly_connected_components(G), key=len); E = [e for e in E if e[0] in hoofd]
    for u, v in [e[:2] for e in E if id(e) in dicht]: G.remove_edges_from([q for q in ((u, v), (v, u)) if G.has_edge(*q)])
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
    for e in E:
        u, v, t, r, n, a = e; s = np.array(LineString(plan.get(id(e), a)).simplify(.4).coords); binnen = (s[:, 0].max() > X0 - rand) and (s[:, 0].min() < X1 + rand) and (s[:, 1].max() > Y0 - rand) and (s[:, 1].min() < Y1 + rand)
        R.append([ids[u], ids[v], round(t, 1), r, nix[n]] + ([[round(float(c), 1) for c in (s - [X0, Y0]).ravel()]] if binnen else []))
    def bij_vak(naam, x, y): return min((i for i, e in enumerate(E) if e[4] == naam), key=lambda i: LineString(E[i][5]).distance(Point(X0 + x, Y0 + y)))
    brug = [i for i, e in enumerate(E) if e[4] == 'Kerkweg-Oost' and e[5][:, 0].max() > 105100]
    assert len(brug) == 1, brug
    goed = [i for i, k in enumerate(sleutel) if k in scc]; langs = [set() for _ in ids]
    for u, v, t, r, n, a in E: langs[ids[u]].add(n); langs[ids[v]].add(n)
    # knip: 'ten noorden van de kruising Noordkade-Souburghlaan' (Gebiedsvisie Sleutelkwartier Noord). meet: de vakken bij elk telpunt
    dwars = lambda l: LineString(np.array(l, float) + [X0, Y0])
    meet = {q['id']: [i for i, e in enumerate(E) if e[4] in q['straten'] and LineString(e[5]).crosses(dwars(q['lijn']))] for q in json.load(open(tellingen))}; assert all(meet.values()) and meet['hefbrug'] == brug, meet
    return dict(knopen=[[round(float(x - X0), 1), round(float(y - Y0), 1)] for x, y in XY], vakken=R, namen=namen, poorten=P, brug=brug[0], knip=bij_vak('Noordkade', 1528, 1190), meet=meet, gepland=[i for i, e in enumerate(E) if e[4].startswith('Verlengde Be')], dicht=[i for i, e in enumerate(E) if id(e) in dicht],
                buurten=buurten(cbs, XY, goed, langs), wijk={k: ids[v] for k, v in wijk.items()}, scc=goed)
