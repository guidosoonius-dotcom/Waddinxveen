"""Hefbrug Waddinxveen (1936) als Blender-model. Draait in de Blender-MCP (run_python) of los: python3 pipeline/hefbrug.py

Maten: hoogte 45 m, lengte 51 m, rijbaan 9 m, doorvaart 25 m, hefhoogte 12/24/34 m (Wikipedia, rijksmonument 512003);
ligging en omtrek van het dek uit de BGT. Detaillering van het vakwerk is een interpretatie, geen opmeting.
Lokale assen: x langs de weg (west -> oost), y dwars, z omhoog; z=0 is het wegdek, brug dicht.
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

UIT = os.path.abspath(os.path.join(os.environ.get('MAQUETTE', os.path.join(os.path.dirname(__file__) if '__file__' in globals() else 'pipeline', '..', 'maquette')), 'data'))
TOP, HB, TX = 43.2, 5.55, 16.2  # hoogte torens, halve breedte tussen de poten, x van de torens

bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = {}
for n, c, m, r in (('staal', (.33, .40, .39), .55, .42), ('steen', (.72, .55, .27), 0, .85), ('beton', (.62, .61, .58), 0, .8), ('dek', (.16, .16, .17), 0, .9), ('kabel', (.08, .08, .09), .6, .5), ('rood', (.75, .08, .04), 0, .5), ('wit', (.9, .9, .88), 0, .5)):
    k = bpy.data.materials.new(n); k.use_nodes = True; b = k.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r; MAT[n] = k


class Deel:
    def __init__(s, naam): s.naam, s.bm, s.mats = naam, bmesh.new(), []

    def mi(s, m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)

    def blok(s, c, d, m='staal', M=None):
        """balk met midden c en afmetingen d"""
        v = [Vector((c[0] + sx * d[0] / 2, c[1] + sy * d[1] / 2, c[2] + sz * d[2] / 2)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
        if M: v = [M @ q for q in v]
        v = [s.bm.verts.new(q) for q in v]; i = s.mi(m)
        for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)): s.bm.faces.new([v[k] for k in f]).material_index = i

    def staaf(s, a, b, w, h=None, m='staal'):
        """profiel van a naar b met doorsnede w x h"""
        a, b = Vector(a), Vector(b); d = b - a; L = d.length; z = d.normalized(); u = Vector((0, 1, 0)) if abs(z.y) < .9 else Vector((1, 0, 0)); x = u.cross(z).normalized(); y = z.cross(x)
        s.blok((0, 0, 0), (w, h or w, L), m, Matrix.Translation((a + b) / 2) @ Matrix((x, y, z)).transposed().to_4x4())

    def schijf(s, c, r, d, m='staal', n=20):
        i = s.mi(m); R = [[s.bm.verts.new((c[0] + r * math.cos(2 * math.pi * k / n), c[1] + e * d / 2, c[2] + r * math.sin(2 * math.pi * k / n))) for k in range(n)] for e in (-1, 1)]
        s.bm.faces.new(R[0]).material_index = i; s.bm.faces.new(R[1][::-1]).material_index = i
        for k in range(n): s.bm.faces.new((R[0][k], R[1][k], R[1][(k + 1) % n], R[0][(k + 1) % n])).material_index = i

    def klaar(s):
        bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces); me = bpy.data.meshes.new(s.naam); s.bm.to_mesh(me); [me.materials.append(MAT[m]) for m in s.mats]
        o = bpy.data.objects.new(s.naam, me); bpy.context.scene.collection.objects.link(o); return o


# ---- vast: landhoofden, torens, aanbruggen
V = Deel('vast')
for e in (-1, 1):
    V.blok((e * 20.2, 0, -1.75), (13.6, 14.6, 2.5), 'steen'); V.blok((e * 20.2, 0, -.42), (14.0, 15.0, .24), 'beton'); V.blok((e * 20.2, 0, -.16), (14.0, 9.0, .3), 'dek')
    for f in (-1, 1): V.blok((e * 20.2, f * 6.0, -.12), (14.0, 2.9, .36), 'beton')
    V.blok((e * 13.1, 0, -2.2), (.9, 13.4, 2.6), 'beton')
    prof = lambda z: (4.9 - 3.1 * min(1, max(0, z) / TOP)) / 2  # conisch toelopend in de lengterichting
    N = 12; hz = [TOP * (1 - (1 - k / N) ** 1.12) for k in range(N + 1)]
    for f in (-1, 1):
        for g in (-.55, .55):
            y = f * (HB + .1) + g
            for q in (-1, 1): V.staaf((e * TX + q * prof(0), y, -.3), (e * TX + q * prof(TOP), y, TOP), .34, .26)
            for k, (z0, z1) in enumerate(zip(hz, hz[1:])):
                a, b = prof(z0), prof(z1); V.staaf((e * TX - b, y, z1), (e * TX + b, y, z1), .2, .16)
                V.staaf((e * TX - a, y, z0), (e * TX + b, y, z1), .15, .12); V.staaf((e * TX + a, y, z0), (e * TX - b, y, z1), .15, .12)
        for k, z in enumerate(hz):
            for q in (-1, 1): V.staaf((e * TX + q * prof(z), f * (HB + .1) - .55, z), (e * TX + q * prof(z), f * (HB + .1) + .55, z), .16, .16)
    # portaalregels tussen de poten
    for z, h in ((6.6, 1.1), (TOP * .5, .7), (TOP - .5, 1.5)):
        for q in (-1, 1): V.staaf((e * TX + q * (prof(z) - .1), -HB, z), (e * TX + q * (prof(z) - .1), HB, z), .3, h)
    for q in (-1, 1):
        for a, b in (((-HB, 7.2), (0, 10.4)), ((HB, 7.2), (0, 10.4))): V.staaf((e * TX + q * prof(9), a[0], a[1]), (e * TX + q * prof(9), b[0], b[1]), .18, .2)
        for a, b in ((-HB, HB), (HB, -HB)): V.staaf((e * TX + q * prof(38), a, TOP - 9), (e * TX + q * prof(41), b, TOP - 1.4), .16, .16)
    V.blok((e * TX, 0, TOP + .15), (2.6, 2 * HB + 2.4, .3), 'staal')
    for f in (-1, 1):
        V.schijf((e * TX, f * (HB - .7), TOP + 1.25), 1.35, .5, 'staal'); V.schijf((e * TX, f * (HB - .7), TOP + 1.25), .5, .8, 'kabel', 10)
        V.staaf((e * TX - 1.2, f * (HB + .9), TOP + .3), (e * TX + 1.2, f * (HB + .9), TOP + .3), .07, .07); V.blok((e * TX, f * (HB - .7), TOP + .5), (1.6, 1.0, .5), 'staal')
        for x in range(8): V.blok((e * (15 + x * 1.7), f * 7.35, .55), (.07, .07, 1.1), 'staal')
        for z in (.6, 1.08): V.staaf((e * 14.2, f * 7.35, z), (e * 27, f * 7.35, z), .06, .06)
V.klaar()

# ---- val: het beweegbare brugdek (28 m)
D = Deel('val'); L = 13.9
D.blok((0, 0, -.14), (2 * L, 8.9, .26), 'dek'); D.blok((0, 0, -.45), (2 * L, 9.4, .3), 'staal')
for f in (-1, 1):
    D.blok((0, f * 6.1, -.1), (2 * L, 2.5, .2), 'beton'); y = f * 4.72; n = 10
    D.staaf((-L, y, -.75), (L, y, -.75), .34, .42); D.staaf((-L + 2.6, y, 1.75), (L - 2.6, y, 1.75), .34, .3); D.staaf((-L, y, -.6), (-L + 2.6, y, 1.75), .3, .28); D.staaf((L, y, -.6), (L - 2.6, y, 1.75), .3, .28)
    xs = [-L + 2.6 + k * (2 * L - 5.2) / n for k in range(n + 1)]
    for k, x in enumerate(xs):
        D.staaf((x, y, -.7), (x, y, 1.75), .16, .16)
        if k < n: D.staaf((x, y, -.7 if k % 2 else 1.75), (xs[k + 1], y, 1.75 if k % 2 else -.7), .14, .12)
    for k in range(15): D.blok((-L + .5 + k * (2 * L - 1) / 14, f * 7.28, .55), (.06, .06, 1.1), 'staal')
    for z in (.6, 1.08): D.staaf((-L, f * 7.28, z), (L, f * 7.28, z), .06, .06)
for k in range(9): D.staaf((-L + .6 + k * (2 * L - 1.2) / 8, -7.2, -.7), (-L + .6 + k * (2 * L - 1.2) / 8, 7.2, -.7), .22, .4)
for e in (-1, 1): D.staaf((e * (L - .1), -HB - .3, .2), (e * (L - .1), HB + .3, .2), .3, .0001 + .02); [D.blok((e * (L + .35), f * (HB - .7), .1), (1.3, .7, 1.2), 'staal') for f in (-1, 1)]
D.klaar()

# ---- contragewichten (bewegen tegengesteld aan het val), kabels als eenheidskolommen (in de maquette op lengte geschaald)
for n, e in (('contra_west', -1), ('contra_oost', 1)):
    C = Deel(n); C.blok((e * (TX + .95), 0, 0), (1.0, 2 * HB - 2.3, 4.6), 'beton')
    for f in (-1, 1): C.blok((e * (TX + .95), f * (HB - .7), 2.4), (.3, .5, .5), 'staal')
    C.klaar()
for n, x in (('kabel_val', TX - 1.35), ('kabel_contra', TX + 1.05)):
    C = Deel(n)
    for e in (-1, 1):
        for f in (-1, 1):
            for g in (-.14, .14): C.blok((e * x, f * (HB - .7) + g, .5), (.07, .07, 1), 'kabel')
    C.klaar()
S = Deel('slagboom')  # een slagboom, draaipunt in de oorsprong, boom langs +y
for k in range(8): S.blok((0, .55 + k * .62, 0), (.12, .62, .16), 'rood' if k % 2 else 'wit')
S.blok((0, -.35, -.1), (.35, .8, .5), 'staal')
S.klaar()

n = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
import base64, gzip, json, tempfile
GLB = os.path.join(tempfile.mkdtemp(), 'hefbrug.glb')
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', export_yup=False, export_apply=True)
with open(os.path.join(UIT, 'hefbrug.json'), 'w') as f:
    json.dump({'gzip': base64.b64encode(gzip.compress(open(GLB, 'rb').read(), 9, mtime=0)).decode()}, f)
print('hefbrug', n, 'vlakken ->', os.path.getsize(os.path.join(UIT, 'hefbrug.json')), 'bytes')
