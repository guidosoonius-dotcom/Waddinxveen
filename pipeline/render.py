"""Hero-beelden van de maquette in Blender (Cycles), uit hetzelfde datapakket als de website.

python3 pipeline/render.py <naam> [breedte hoogte samples]   naam: wijk | hefbrug
Of via de Blender-MCP: run_python met deze code (zet MAQUETTE en ARGS in de omgeving).
"""
import base64, gzip, json, math, os, sys, tempfile
import bpy
import numpy as np
from mathutils import Vector

MAP = os.path.abspath(os.environ.get('MAQUETTE', os.path.join(os.path.dirname(__file__) if '__file__' in globals() else 'pipeline', '..', 'maquette')))
ARG = (os.environ.get('ARGS') or ' '.join(sys.argv[1:])).split() or ['wijk']
naam = ARG[0]; BR, HO, SA = (int(v) for v in (ARG[1:4] if len(ARG) > 3 else (1600, 1100, 64)))
P = json.load(open(f'{MAP}/data/plan.json')); Q, SH = P['q'], P['shift']; S = .01  # 1 Blender-eenheid = 100 m
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene


def pak(f): return gzip.decompress(base64.b64decode(json.load(open(f'{MAP}/data/{f}'))['gzip']))


def bak(f):
    b = pak(f); o = [0]
    def lees(t, n): a = np.frombuffer(b, t, n, o[0]); o[0] += a.nbytes; return a
    return lees


def ondelta(d): d = d.astype(np.int64); return np.cumsum((d >> 1) ^ -(d & 1))


def mat(n, kleur, ruw=.8, metaal=0, attr=None, emissie=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; T = m.node_tree; b = T.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = ruw; b.inputs['Metallic'].default_value = metaal
    c = tuple(pow(int(kleur[i:i + 2], 16) / 255, 2.2) for i in (1, 3, 5)) + (1,); b.inputs['Base Color'].default_value = c
    if attr: a = T.nodes.new('ShaderNodeVertexColor'); a.layer_name = attr; T.links.new(a.outputs[0], b.inputs['Base Color'])
    if emissie: b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = emissie
    return m


def hout(n, kleur, schaal=1):
    m = mat(n, kleur, .55); T = m.node_tree; b = T.nodes['Principled BSDF']; g = T.nodes.new('ShaderNodeTexCoord'); mp = T.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (3 * schaal, 60 * schaal, 8 * schaal); z = T.nodes.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = 2; z.inputs['Detail'].default_value = 6
    r = T.nodes.new('ShaderNodeValToRGB'); c = b.inputs['Base Color'].default_value; r.color_ramp.elements[0].color = (c[0] * .62, c[1] * .55, c[2] * .45, 1); r.color_ramp.elements[1].color = (min(1, c[0] * 1.15), min(1, c[1] * 1.15), min(1, c[2] * 1.15), 1); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72
    T.links.new(g.outputs['Object'], mp.inputs[0]); T.links.new(mp.outputs[0], z.inputs[0]); T.links.new(z.outputs[0], r.inputs[0]); T.links.new(r.outputs[0], b.inputs['Base Color']); return m


def mesh(n, v, f, m, loops=3, kleur=None):
    me = bpy.data.meshes.new(n); v = np.asarray(v, np.float32) * S; f = np.asarray(f, np.int32); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel()); k = len(f) // loops
    me.loops.add(len(f)); me.loops.foreach_set('vertex_index', f); me.polygons.add(k); me.polygons.foreach_set('loop_start', np.arange(0, len(f), loops, dtype=np.int32)); me.update(calc_edges=True)
    if kleur is not None: a = me.color_attributes.new('k', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[kleur, np.ones(len(kleur))].astype(np.float32).ravel())
    me.materials.append(m); me.polygons.foreach_set('use_smooth', np.zeros(k, bool)); me.update(); o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); return o


hx = lambda s: [pow(int(s[i:i + 2], 16) / 255, 2.2) for i in (1, 3, 5)]
PAL = np.array([hx(c) for c in ['#f3f3f0', '#c4c4c0', '#d8d1c9', '#e6e6e2', '#d6d6d2', '#dbe2d2', '#c9d5be', '#e6eadf', '#e8e6db', '#dbe2d1', '#b5b2aa', '#0e4f51', '#dcdbd6', '#c8a877']])
g = bak('grond.json'); nv, ni = g(np.uint32, 2); x, y, z, k = g(np.uint16, nv), g(np.uint16, nv), g(np.int16, nv), g(np.uint8, nv); ix = ondelta(g(np.uint32, ni))
v = np.c_[(x.astype(float) - SH) * Q, (y.astype(float) - SH) * Q, z * Q]; w = (k[ix].reshape(-1, 3) == 11).all(1); t = ix.reshape(-1, 3)
mesh('grond', v, t[~w].ravel(), mat('karton', '#ffffff', .9, attr='k'), kleur=PAL[k]); mesh('water', v, t[w].ravel(), mat('acryl', '#0e4f51', .06))
b = bak('gebouwen.json'); nv, ni = b(np.uint32, 2); x, y, z = (b(np.uint16, nv) for _ in range(3)); jr, lot = b(np.uint8, nv), b(np.uint8, nv); b(np.uint8, 2 * nv); ix = ondelta(b(np.uint32, ni)).reshape(-1, 3)
v = np.c_[(x.astype(float) - SH) * Q, (y.astype(float) - SH) * Q, z * Q]; L = lot[ix[:, 0]]; mesh('stad', v, ix[(L == 0)].ravel(), mat('wit', '#fbfbf9', .75)); mesh('behouden', v, ix[L == 7].ravel(), mat('behouden', '#cdb48c', .7))
# nieuwe wijk
def prisma(n, lijst, m):
    V, F = [], []
    from mathutils.geometry import tessellate_polygon
    for p, h in lijst:
        o = len(V); q = len(p); V += [(a, b, .3) for a, b in p] + [(a, b, h) for a, b in p]; F += [i for tr in tessellate_polygon([[Vector((a, b, 0)) for a, b in p]]) for i in (o + q + tr[0], o + q + tr[1], o + q + tr[2])]
        for i in range(q): j = (i + 1) % q; F += [o + i, o + j, o + q + j, o + i, o + q + j, o + q + i]
    ob = mesh(n, V, F, m); ob.data.validate(); mod = ob.modifiers.new('b', 'BEVEL'); mod.width = .0045; mod.segments = 1; mod.limit_method = 'ANGLE'; return ob
for s, n, c in (('blok', 'wijk', '#edc68e'), ('accent', 'accenten', '#d1995a'), ('hub', 'hubs', '#8d9b99')): prisma(n, [(b['p'], b['l'] * 3.1) for b in P['blokken'] if b['s'] == s], hout(n, c) if s != 'hub' else mat(n, c, .5))
def vlak(n, lijst, z, m):  # platte veelhoeken met gaten
    from mathutils.geometry import tessellate_polygon
    V, F = [], []
    for ringen in lijst:
        R = [[Vector((a, b, 0)) for a, b in r] for r in ringen]; o = len(V); V += [(v.x, v.y, z) for r in R for v in r]
        for a, b, c in tessellate_polygon(R): u, v, w = (np.array(V[o + i][:2]) for i in (a, b, c)); F += [o + a, o + b, o + c] if np.cross([*(v - u), 0], [*(w - u), 0])[2] > 0 else [o + a, o + c, o + b]
    mesh(n, V, F, m)
for q in P['kamers']: prisma('plaat', [(q['p'], .55)], hout('inleg', '#ecd3a6', .5))
for s, z, m in (('groen', .6, mat('gras', '#b4c79b', .9)), ('weg', .64, mat('straat', '#ece2cf', .8)), ('water', .68, mat('sloot', '#0e4f51', .06)), ('hof', .72, mat('tuin', '#c9d19f', .9))): vlak(s, [g['p'] for g in P['grond'] if g['s'] == s], z, m)
# bomen: vier maten bolletjes op de punten van een puntenwolk
g = bak('bomen.json'); n, = g(np.uint32, 1); x, y, r = g(np.uint16, n), g(np.uint16, n), g(np.uint8, n) / 40; xy = np.c_[(x.astype(float) - SH) * Q, (y.astype(float) - SH) * Q]; gm = mat('mos', '#aebd97', .95); rn = np.random.default_rng(1); 
def erin(p, xy): a = np.array(p); b = np.roll(a, 1, 0); X, Y = xy[:, :1], xy[:, 1:]; return (((a[:, 1] > Y) != (b[:, 1] > Y)) & (X < (b[:, 0] - a[:, 0]) * (Y - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]) + a[:, 0])).sum(1) % 2 == 1
in_vlak = lambda p, xy: erin(p[0], xy) & ~np.any([erin(q, xy) for q in p[1:]] or [np.zeros(len(xy), bool)], 0)
nx, nr = [], []  # voor elk huishouden een nieuwe boom; bestaande bomen op de plek van een blok, straat of sloot gaan weg
for ki, q in enumerate(P['kamers']):
    G = [g['p'] for g in P['grond'] if g['k'] == ki and g['s'] in ('groen', 'hof')]; B = [b['p'] for b in P['blokken'] if b['k'] == ki]; a = np.array(q['p']); groen = lambda xy: np.any([in_vlak(p, xy) for p in G], 0); binnen = erin(q['p'], xy); houd = ~binnen; houd[binnen] = groen(xy[binnen]); xy, r = xy[houd], r[houd]
    c = rn.uniform(a.min(0), a.max(0), (q['won'] * 40, 2)); c = c[groen(c)]; c = c[~np.any([erin(p, c + d) for p in B for d in ((0, 0), (2.4, 0), (-2.4, 0), (0, 2.4), (0, -2.4))], 0)]; L = np.empty((0, 2))
    for p in c:
        if len(L) < q['won'] and (not len(L) or ((L - p) ** 2).sum(1).min() > 12): L = np.vstack([L, p])
    nx.append(L); nr.append(rn.uniform(1.2, 2.5, len(L)))
xy = np.vstack([xy, *nx]); r = np.concatenate([r, *nr]); klas = np.digitize(r, [1.4, 2.4, 3.2])
for c in range(4):
    p = xy[klas == c]; me = bpy.data.meshes.new('pt'); me.from_pydata([(a * S, b * S, 0) for a, b in p], [], []); o = bpy.data.objects.new('bomen', me); sc.collection.objects.link(o); o.instance_type = 'VERTS'; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=(0, 0, 0)); q = bpy.context.object; d = [.95, 1.9, 2.8, 3.8][c] * S; q.scale = (d, d, d * 1.25); q.location = (0, 0, d * 1.35); bpy.ops.object.transform_apply(location=True, scale=True); q.data.materials.append(gm); q.parent = o
# linten extra verkeer (door de website berekend en hier alleen getekend)
if os.path.exists(f'{MAP}/../pipeline/linten.json'):
    V, F = [], []
    for w, p in json.load(open(f'{MAP}/../pipeline/linten.json')):
        pts = [np.array(p[i:i + 2]) for i in range(0, len(p), 2)]; w = w * .42
        stukken = list(zip(pts, pts[1:]))
        if naam == 'hefbrug':  # brug open: geen lint over het gat
            m = np.array([1539.4, 819.4]); los = []
            for a, b in stukken:
                d = b - a; A, B, C = d @ d, 2 * d @ (a - m), (a - m) @ (a - m) - 15.5 ** 2; D = B * B - 4 * A * C
                if D <= 0: los.append((a, b)); continue
                t0, t1 = (-B - D ** .5) / 2 / A, (-B + D ** .5) / 2 / A
                if t1 <= 0 or t0 >= 1: los.append((a, b)); continue
                if t0 > 0: los.append((a, a + d * t0))
                if t1 < 1: los.append((a + d * t1, b))
            stukken = los
        for a, b in stukken:
            d = b - a; l = np.hypot(*d); e = d / (l or 1); nn = np.array([-e[1], e[0]]) * w / 2; a2, b2 = a - e * w * .3, b + e * w * .3; o = len(V)
            for h in (.3, 1.7): V += [(*(a2 + nn), h), (*(b2 + nn), h), (*(b2 - nn), h), (*(a2 - nn), h)]
            for q in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): F += [o + i for i in q]
    mesh('linten', V, F, mat('lint', '#f03c0c', .45, emissie=.25), 4)
# berkenplaat en tafel
BW, BH = P['maat']; bpy.ops.mesh.primitive_cube_add(size=1); q = bpy.context.object; q.scale = (BW * S, BH * S, .78); q.location = (BW * S / 2, BH * S / 2, -.41); q.data.materials.append(hout('berken', '#dfb981', .2))
bpy.ops.mesh.primitive_plane_add(size=300, location=(12, 12, -1.6)); bpy.context.object.data.materials.append(mat('tafel', '#12494b', .55))
# hefbrug uit het eigen model
GLB = os.path.join(tempfile.mkdtemp(), 'hefbrug.glb'); open(GLB, 'wb').write(pak('hefbrug.json')); bpy.ops.import_scene.gltf(filepath=GLB); D = {o.name: o for o in bpy.data.objects if o.name in ('vast', 'val', 'contra_west', 'contra_oost', 'kabel_val', 'kabel_contra', 'slagboom')}
h = 24 if naam == 'hefbrug' else 0; e = bpy.data.objects.new('hefbrug', None); sc.collection.objects.link(e); e.location = (15.394, 8.194, .0062); e.rotation_euler = (0, 0, -.148); e.scale = (S,) * 3
for n, o in D.items():
    o.parent = e; o.rotation_mode = 'XYZ'; o.rotation_euler = (-math.pi / 2, 0, 0)  # het glb is z-omhoog geschreven, de importer gaat uit van y-omhoog
    o.location = (0, 0, {'val': h, 'contra_west': 38 - h, 'contra_oost': 38 - h, 'kabel_val': h, 'kabel_contra': 40.4 - h}.get(n, 0))
D['kabel_val'].scale = (1, 43.4 - h, 1); D['kabel_contra'].scale = (1, 3 + h, 1); D['slagboom'].hide_render = True
# licht
w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .74, .78, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42; sc.world = w
def lamp(soort, loc, doel, kracht, maat, kl): l = bpy.data.lights.new('l', soort); l.energy = kracht; l.color = kl; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector(doel) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); (setattr(l, 'angle', maat) if soort == 'SUN' else setattr(l, 'size', maat))
lamp('SUN', (-9, -5, 7.5), (12, 12, 0), 3.3, .03, (1, .9, .76)); lamp('AREA', (34, 30, 22), (14, 14, 0), 700, 14, (.8, .92, 1))
STAND = {'wijk': ((18.9, 12.6, 2.9), (15.0, 17.7, 0), 32), 'hefbrug': ((16.85, 6.75, .92), (15.36, 8.62, .1), 40)}[naam]
c = bpy.data.cameras.new('c'); c.lens = STAND[2]; o = bpy.data.objects.new('c', c); o.location = STAND[0]; o.rotation_euler = (Vector(STAND[1]) - o.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); sc.camera = o; c.clip_start = .01
c.dof.use_dof = True; c.dof.focus_distance = (Vector((15.6, 16.5, 0) if naam == 'wijk' else (15.39, 8.19, .2)) - o.location).length; c.dof.aperture_fstop = 1.6 if naam == 'wijk' else 1.8
sc.render.engine = 'CYCLES'; sc.cycles.samples = SA; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.device = 'CPU'; sc.cycles.adaptive_threshold = .03; sc.render.resolution_x, sc.render.resolution_y = BR, HO; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = -.12
sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88; sc.render.filepath = f'{MAP}/beeld/{naam}.jpg'; bpy.ops.render.render(write_still=True); print('klaar', naam)
