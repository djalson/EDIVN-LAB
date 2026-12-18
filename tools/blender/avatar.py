"""Avatar EDIVN : technicien·ne assis·e sur une chaise de bureau, vue 3/4 arrière-gauche.

Tout est procédural (lofts le long de chemins, sphères déformées, boîtes à arêtes adoucies) : aucun asset externe.

Repère local de l'avatar (AV) : origine = centre d'assise au sol, +Y = direction du regard / du buste,
+X = côté droit de l'avatar, +Z = haut.  `ROOT` place ce repère dans le monde (centre d'assise
(-0.55, 0.30, 0), pivotée de FACE_DEG vers +X, soit « vers l'écran »). Les objets reçoivent `matrix_world = ROOT`
et leurs sommets sont en coordonnées AV : pas de parent, pas d'empty.

API :
    build_avatar(scene)  -> {'body', 'head', 'head_look', 'arm_frames': [c0..c3]}
    show_arm_frame(scene, i)       # une seule collection d'avant-bras visible
    PIVOTS (coordonnées monde, tuples) : neck, waist
    KEYBOARD_WORLD / MOUSE_WORLD : où poser clavier et souris pour que les mains y reposent
"""
import bpy, bmesh, math, random
from math import radians, sin, cos, pi, atan2, sqrt, exp
from mathutils import Vector as V, Matrix
import common
from common import mat as _mat, srgb

SEAT_WORLD = (-0.55, 0.30, 0.0)
FACE_DEG = 32.0
ROOT = Matrix.Translation(SEAT_WORLD) @ Matrix.Rotation(-radians(FACE_DEG), 4, 'Z')

def to_world(p):
    return ROOT @ V(p)

NECK_AV = V((0.0, 0.0, 1.07))      # pivot de rotation de la tête (repère AV)
WAIST_AV = V((0.0, -0.07, 0.62))   # pivot de respiration
PIVOTS = dict(neck=tuple(to_world(NECK_AV)), waist=tuple(to_world(WAIST_AV)),
              head_center=tuple(to_world((0, 0.03, 1.18))))
KEYBOARD_AV = V((0.005, 0.50, 0.7525))  # centre du clavier dans le repère AV (dessus ≈ 0.775)
KEYBOARD_WORLD = tuple(to_world(KEYBOARD_AV))
MOUSE_WORLD = tuple(to_world((0.30, 0.50, 0.7525)))
FACE_ROT_Z_DEG = -FACE_DEG         # rotation Z à donner au clavier pour qu'il soit perpendiculaire au regard

# ------------------------------------------------------------------ matériaux
def _cloth(name, color, rough=0.92, sheen=0.5, sheen_tint=None):
    m = _mat(name, color, rough=rough)
    b = m.node_tree.nodes['Principled BSDF'] if 'Principled BSDF' in m.node_tree.nodes else m.node_tree.nodes[1]
    try:
        b.inputs['Sheen Weight'].default_value = sheen
        b.inputs['Sheen Roughness'].default_value = 0.35
        if sheen_tint: b.inputs['Sheen Tint'].default_value = srgb(sheen_tint)
    except Exception:
        pass
    return m

def _strand_mat(name, rough=0.62):
    """Matériau des mèches longues : la couleur du cheveu (noeud RGB 'HAIRBASE') est modulée par un ton aléatoire PAR OBJET
    (chaque mèche a sa nuance : lecture des volumes, aucune texture) et par un dégradé en hauteur (la base des mèches, posée sur la
    capuche, est plus sombre : ombrage de contact). Le teinte moyenne reste celle de la pastille."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; nt = m.node_tree; n = nt.nodes; L = nt.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled')
    rgb = n.new('ShaderNodeRGB'); rgb.name = 'HAIRBASE'; rgb.outputs[0].default_value = srgb('#3a2a25')
    oi = n.new('ShaderNodeObjectInfo'); tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ')
    ma = n.new('ShaderNodeMapRange'); ma.inputs['From Min'].default_value = 0.88; ma.inputs['From Max'].default_value = 1.20
    ma.inputs['To Min'].default_value = 0.80; ma.inputs['To Max'].default_value = 1.0; ma.clamp = True
    rr = n.new('ShaderNodeMath'); rr.operation = 'MULTIPLY_ADD'; rr.inputs[1].default_value = 0.20; rr.inputs[2].default_value = 0.86
    mm = n.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'
    sc = n.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'
    L.new(tc.outputs['Object'], sep.inputs[0]); L.new(sep.outputs['Z'], ma.inputs['Value'])
    L.new(oi.outputs['Random'], rr.inputs[0]); L.new(rr.outputs[0], mm.inputs[0]); L.new(ma.outputs[0], mm.inputs[1])
    L.new(rgb.outputs[0], sc.inputs[0]); L.new(mm.outputs[0], sc.inputs['Scale'])
    L.new(sc.outputs['Vector'], b.inputs['Base Color']); L.new(b.outputs[0], out.inputs[0])
    b.inputs['Roughness'].default_value = rough
    try:
        b.inputs['Sheen Weight'].default_value = 0.25; b.inputs['Sheen Roughness'].default_value = 0.35
        b.inputs['Sheen Tint'].default_value = srgb('#b9a6ff')
    except Exception:
        pass
    return m

# ------------------------------------------------------------------ looks (sweat, teint, cheveux)
def _hx(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def _tohex(c):
    return '#%02x%02x%02x' % tuple(max(0, min(255, int(round(v)))) for v in c)

def _scale(h, k):
    return _tohex([a * b for a, b in zip(_hx(h), k)])

# sweat : id, libellé, pastille (hex affiché dans l'interface), couleur de tissu (matériau)
HOODIES = [
    dict(id='creme', label='Crème', hex='#d9d4ee', base='#8c889c'),
    dict(id='violet', label='Violet', hex='#a08ae3', base='#6b50a6'),
    dict(id='turquoise', label='Turquoise', hex='#6ccbd8', base='#3f8f98'),
    dict(id='noir', label='Noir', hex='#3d4260', base='#2a2a33'),
    dict(id='vert', label='Vert', hex='#8fc28f', base='#6a8c52'),
    dict(id='ambre', label='Ambre', hex='#d9a05a', base='#a67c40'),
]
# teint : sous-teinte chaude, même sous la lumière violette ; skin_d = ombres (oreilles, cou)
SKINS = [
    dict(id='s1', label='Clair', hex='#f0cdb7', base='#e6b9a0'),
    dict(id='s2', label='Hâlé', hex='#cf9577', base='#cf9577'),
    dict(id='s3', label='Mat', hex='#b27c5a', base='#b8825f'),
    dict(id='s4', label='Brun', hex='#8a5a40', base='#a06848'),
    dict(id='s5', label='Foncé', hex='#5e3b2b', base='#8a5640'),
]
HAIR_COLORS = [
    dict(id='noir', label='noir', hex='#2a2430', base='#262130'),
    dict(id='brun', label='brun', hex='#4a3730', base='#3a2a25'),
    dict(id='blond', label='blond', hex='#c4a56c', base='#7d6636'),
    dict(id='roux', label='roux', hex='#a8512f', base='#6c3319'),
    dict(id='gris', label='gris', hex='#a3a1b2', base='#5c5964'),
]
HAIR_STYLES = [dict(id='court', label='Court'), dict(id='boucle', label='Bouclé')]
# coiffures supplémentaires (étape V4) : longueur et forme seulement, aucune connotation ; la couleur reste un matériau
HAIR_STYLES_V4 = [dict(id='long', label='Long'), dict(id='queue', label='Queue de cheval'),
                  dict(id='chignon', label='Chignon'), dict(id='carre', label='Carré')]
DEFAULT_LOOK = dict(hoodie='creme', skin='s2', hair='court-brun')
HOODIE_D_K = (0.70, 0.70, 0.77)
SKIN_D_K = (0.816, 0.79, 0.773)

def all_hair_ids(v4=False):
    """v4=False : les 11 coiffures d'origine (ordre inchangé) ; v4=True : seulement les coiffures ajoutées en V4."""
    if v4: return [f'{s["id"]}-{c["id"]}' for s in HAIR_STYLES_V4 for c in HAIR_COLORS]
    return [f'{s["id"]}-{c["id"]}' for s in HAIR_STYLES for c in HAIR_COLORS] + ['rase']

def hair_parts(hair_id):
    if hair_id == 'rase': return 'rase', None
    st, col = hair_id.split('-'); return st, col

def _by_id(lst, i):
    for d in lst:
        if d['id'] == i: return d
    raise KeyError(i)

def make_materials(look=None):
    M = {}
    M['hoodie'] = _cloth('av_hoodie', '#8c889c', 0.95, 0.35, '#b9a6ff')
    M['hoodie_d'] = _cloth('av_hoodie_d', '#625f78', 0.95, 0.5, '#b6a5ff')
    M['cord'] = _cloth('av_cord', '#8c889c', 0.9, 0.3, '#b9a6ff')
    M['pants'] = _cloth('av_pants', '#2c3552', 0.9, 0.3, '#8da2ff')
    M['skin'] = _mat('av_skin', '#cf9577', rough=0.55)
    M['skin_d'] = _mat('av_skin_d', '#a9765c', rough=0.6)
    M['shoe'] = _mat('av_shoe', '#d3d5e6', rough=0.6)
    M['sole'] = _mat('av_sole', '#2a2a38', rough=0.7)
    M['hair'] = _cloth('av_hair', '#3a2a25', 0.8, 0.25, '#b9a6ff')
    M['hair_l'] = _strand_mat('av_hair_strands')
    M['tie'] = _mat('av_hairtie', '#5a3fb0', rough=0.5)
    M['fabric'] = _cloth('av_chair_fabric', '#34344a', 0.9, 0.45, '#9d8cff')
    M['plastic'] = _mat('av_chair_plastic', '#2a2a3a', rough=0.24)
    M['metal'] = _mat('av_chair_metal', '#9096aa', rough=0.28, metal=0.9)
    M['phone'] = _mat('av_phone', '#1c1c27', rough=0.42)
    M['phone_pad'] = _cloth('av_phone_pad', '#262633', 0.85, 0.3)
    M['trim_v'] = _mat('av_trim_violet', '#b06cff', rough=0.4)
    M['trim_c'] = _mat('av_trim_cyan', '#35d9f2', rough=0.4)
    M['eye'] = _mat('av_eye', '#120c1c', rough=0.2)
    M['brow'] = _mat('av_brow', '#2a1b18', rough=0.6)
    M['mouth'] = _mat('av_mouth', '#8d4a4d', rough=0.5)
    M['eyehl'] = _mat('av_eyehl', '#f4f1ff', rough=0.3)
    M['cheek'] = _mat('av_cheek', '#c47a78', rough=0.6)
    return M

_MATS = {}

def _set_color(m, hexs):
    nd = m.node_tree.nodes
    if 'HAIRBASE' in nd:            # matériau de mèches (V4) : la couleur passe par un noeud RGB, modulé ensuite
        nd['HAIRBASE'].outputs[0].default_value = srgb(hexs); return
    b = nd['Principled BSDF'] if 'Principled BSDF' in nd else nd[1]
    b.inputs['Base Color'].default_value = srgb(hexs)

def set_look(look=None):
    """Applique un look {'hoodie','skin','hair'} : change des couleurs de matériaux et la visibilité de la coiffure.
    Instantané (aucune géométrie reconstruite) ; à appeler entre deux rendus."""
    look = dict(DEFAULT_LOOK, **(look or {}))
    M = _MATS
    h = _by_id(HOODIES, look['hoodie']); sk = _by_id(SKINS, look['skin'])
    _set_color(M['hoodie'], h['base']); _set_color(M['hoodie_d'], _scale(h['base'], HOODIE_D_K))
    _set_color(M['cord'], _scale(h['base'], (1.05, 1.05, 1.05)))
    _set_color(M['skin'], sk['base']); _set_color(M['skin_d'], _scale(sk['base'], SKIN_D_K))
    style, col = hair_parts(look['hair'])
    if style == 'rase':
        # quasi rasé : ombre de repousse = teint assombri et légèrement désaturé
        sb = _hx(sk['base']); dk = _hx('#1c1620')
        hc = _tohex([a * 0.50 + b * 0.50 for a, b in zip(sb, dk)])
        bc = _tohex([a * 0.35 + b * 0.65 for a, b in zip(sb, dk)])
    else:
        hc = _by_id(HAIR_COLORS, col)['base']; bc = _scale(hc, (0.72, 0.72, 0.72))
    _set_color(M['hair'], hc); _set_color(M['brow'], bc)
    if 'hair_l' in M: _set_color(M['hair_l'], hc)
    for o in _HAIR_OBJS:
        vis = (style in o['styles'])
        o['obj'].hide_render = not vis; o['obj'].hide_viewport = not vis
    return look

_HAIR_OBJS = []

# ------------------------------------------------------------------ géométrie de base
def _sgn(x): return 1.0 if x >= 0 else -1.0

def _frame(T, hint):
    T = V(T).normalized()
    u = V(hint) - T * V(hint).dot(T)
    if u.length < 1e-4:
        u = V((0, 1, 0)) - T * T.y
        if u.length < 1e-4: u = V((1, 0, 0)) - T * T.x
    u.normalize()
    return u, T.cross(u)

def tube(path, radii, hint=(1, 0, 0), n=14, pw=2.0, cap0=True, cap1=True):
    """Loft : anneaux superelliptiques le long de `path` ; radii = [(ru, rv)] ou [r]."""
    path = [V(p) for p in path]; m = len(path)
    verts = []
    for i, p in enumerate(path):
        T = path[min(i + 1, m - 1)] - path[max(i - 1, 0)]
        u, v = _frame(T, hint)
        r = radii[i]; ru, rv = (r, r) if not isinstance(r, (tuple, list)) else r
        for k in range(n):
            t = 2 * pi * k / n; c, s = cos(t), sin(t)
            x = _sgn(c) * abs(c) ** (2 / pw); y = _sgn(s) * abs(s) ** (2 / pw)
            verts.append(p + u * (ru * x) + v * (rv * y))
    faces = []
    for i in range(m - 1):
        for k in range(n):
            a = i * n + k; b = i * n + (k + 1) % n
            faces.append((a, b, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    if cap0:
        c0 = len(verts); verts.append(path[0])
        for k in range(n): faces.append((c0, (k + 1) % n, k))
    if cap1:
        c1 = len(verts); verts.append(path[-1]); base = (m - 1) * n
        for k in range(n): faces.append((c1, base + k, base + (k + 1) % n))
    return verts, faces

def loop(centers, outs, sides, A, B, n=10, pw=2.0):
    """Tore à section variable : à chaque centre, ellipse (A le long de `out`, B le long de `side`)."""
    m = len(centers); verts = []
    for i in range(m):
        c = V(centers[i]); u = V(outs[i]); w = V(sides[i])
        for k in range(n):
            t = 2 * pi * k / n; cc, s = cos(t), sin(t)
            x = _sgn(cc) * abs(cc) ** (2 / pw); y = _sgn(s) * abs(s) ** (2 / pw)
            verts.append(c + u * (A[i] * x) + w * (B[i] * y))
    faces = []
    for i in range(m):
        j = (i + 1) % m
        for k in range(n):
            faces.append((i * n + k, i * n + (k + 1) % n, j * n + (k + 1) % n, j * n + k))
    return verts, faces

def uvsphere(fn, seg=24, rings=14):
    """Sphère UV (pôles sur ±Z, azimut 0 vers +Y) dont chaque sommet unitaire passe par fn(Vector)->Vector."""
    verts = []; faces = []
    verts.append(fn(V((0, 0, 1))))
    for j in range(1, rings):
        th = pi * j / rings
        for i in range(seg):
            ph = 2 * pi * i / seg
            verts.append(fn(V((sin(th) * sin(ph), sin(th) * cos(ph), cos(th)))))
    verts.append(fn(V((0, 0, -1))))
    for i in range(seg): faces.append((0, 1 + (i + 1) % seg, 1 + i))
    for j in range(rings - 2):
        for i in range(seg):
            a = 1 + j * seg + i; b = 1 + j * seg + (i + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    last = len(verts) - 1; base = 1 + (rings - 2) * seg
    for i in range(seg): faces.append((last, base + i, base + (i + 1) % seg))
    return verts, faces

def ellipsoid(c, r, rot=None, seg=16, rings=10):
    c = V(c); rot = rot or Matrix.Identity(3)
    return uvsphere(lambda u: c + rot @ V((u.x * r[0], u.y * r[1], u.z * r[2])), seg, rings)

def box(c, size, rot=None):
    """Boîte (sommets) ; à adoucir ensuite par crease + subsurf."""
    c = V(c); rot = rot or Matrix.Identity(3)
    sx, sy, sz = [s / 2 for s in size]
    pts = [V((x * sx, y * sy, z * sz)) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
    verts = [c + rot @ p for p in pts]
    faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return verts, faces

def rot_to(axis_from, axis_to):
    return V(axis_from).rotation_difference(V(axis_to)).to_matrix()

_tex = {}
def _cloth_tex(scale=0.11):
    if scale not in _tex:
        t = bpy.data.textures.new(f'av_noise_{scale}', 'CLOUDS'); t.noise_scale = scale; t.noise_depth = 1
        _tex[scale] = t
    return _tex[scale]

def add_obj(name, vf, mat, coll, sub=None, crease=None, cloth=0.0, pre=None, solid=None, rim=False, noise=0.11):
    """vf = (verts, faces) en repère AV. sub = (viewport, render). crease : adoucissement des arêtes.
    cloth = amplitude du plissé (modificateur Displace sur bruit). pre = matrice appliquée aux sommets."""
    verts, faces = vf
    if pre is not None: verts = [(pre(v) if callable(pre) else pre @ v) for v in verts]
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if crease is not None:
        at = me.attributes.new('crease_edge', 'FLOAT', 'EDGE')
        at.data.foreach_set('value', [crease] * len(me.edges))
    ob = bpy.data.objects.new(name, me); ob.data.materials.append(mat)
    coll.objects.link(ob); ob.matrix_world = ROOT
    if solid:
        s = ob.modifiers.new('solid', 'SOLIDIFY'); s.thickness = solid; s.offset = 0.0
    if sub:
        s = ob.modifiers.new('sub', 'SUBSURF'); s.levels = sub[0]; s.render_levels = sub[1]
    if cloth > 0:
        d = ob.modifiers.new('cloth', 'DISPLACE'); d.texture = _cloth_tex(noise); d.strength = cloth
        d.mid_level = 0.5; d.texture_coords = 'LOCAL'
    return ob

def rbox(name, c, size, mat, coll, rot=None, crease=0.85, sub=(1, 2)):
    return add_obj(name, box(c, size, rot), mat, coll, sub=sub, crease=crease)

def rounded_cyl(p0, p1, r, hint=(1, 0, 0), n=14):
    p0 = V(p0); p1 = V(p1)
    fr = [0, 0.03, 0.5, 0.97, 1.0]; rf = [0.55, 1.0, 1.0, 1.0, 0.55]
    return tube([p0.lerp(p1, f) for f in fr], [r * k if not isinstance(r, tuple) else (r[0] * k, r[1] * k) for k in rf],
                hint=hint, n=n, pw=2.0)

# ------------------------------------------------------------------ collections
def _coll(scene, name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in scene.collection.children: scene.collection.children.link(c)
    return c

# ------------------------------------------------------------------ chaise
def build_chair(coll, M):
    # pied étoile à 5 branches + roulettes
    for k in range(5):
        a = radians(90 + 72 * k + 36)
        d = V((cos(a), sin(a), 0))
        pts = [V((0, 0, 0.115)) + d * 0.0, V((0, 0, 0.115)) + d * 0.10 + V((0, 0, -0.004)),
               V((0, 0, 0.1)) + d * 0.22 + V((0, 0, -0.022)), V((0, 0, 0.1)) + d * 0.31 + V((0, 0, -0.045))]
        rad = [(0.030, 0.020), (0.026, 0.017), (0.021, 0.014), (0.018, 0.013)]
        add_obj(f'AV_chair_leg{k}', tube(pts, rad, hint=(0, 0, 1), n=10, pw=2.5), M['plastic'], coll, sub=(1, 2))
        foot = V((0, 0, 0)) + d * 0.31
        # fourche + roulette
        add_obj(f'AV_chair_fork{k}', rounded_cyl(foot + V((0, 0, 0.085)), foot + V((0, 0, 0.055)), 0.010), M['metal'], coll, sub=(1, 1))
        wheel_axis = V((-d.y, d.x, 0))
        add_obj(f'AV_chair_wheel{k}', rounded_cyl(foot + V((0, 0, 0.03)) - wheel_axis * 0.013, foot + V((0, 0, 0.03)) + wheel_axis * 0.013, 0.030, hint=(0, 0, 1), n=12),
                M['plastic'], coll, sub=(1, 2))
    # vérin
    add_obj('AV_chair_cyl_low', rounded_cyl((0, 0, 0.11), (0, 0, 0.30), 0.036, n=14), M['plastic'], coll, sub=(1, 2))
    add_obj('AV_chair_cyl_up', rounded_cyl((0, 0, 0.28), (0, 0, 0.44), 0.024, n=14), M['metal'], coll, sub=(1, 2))
    # mécanisme sous l'assise
    rbox('AV_chair_mech', (0, 0.0, 0.435), (0.25, 0.30, 0.045), M['plastic'], coll, crease=0.8)
    # assise
    rbox('AV_chair_seat', (0, 0.0, 0.480), (0.50, 0.50, 0.075), M['fabric'], coll, crease=0.78, sub=(1, 3))
    # dossier : coque plastique + coussin cintré
    def bend(vf, k, y0):
        v, f = vf
        return ([V((p.x, y0 + p.y - k * p.x * p.x, p.z)) for p in v], f)
    back = box((0, 0, 0.745), (0.44, 0.032, 0.40))
    # subdivision grossière préalable : on construit via tube pour avoir de la courbure
    path = [V((0, -0.255 - 0.012 * ((z - 0.72) / 0.2) ** 2, z)) for z in (0.54, 0.63, 0.72, 0.81, 0.90)]
    shell = tube(path, [(0.195, 0.020), (0.202, 0.022), (0.205, 0.024), (0.202, 0.022), (0.188, 0.019)], hint=(1, 0, 0), n=16, pw=5)
    shell = bend(shell, 1.2, 0)
    add_obj('AV_chair_back_shell', shell, M['plastic'], coll, sub=(1, 2))
    path2 = [V((0, -0.226 - 0.01 * ((z - 0.72) / 0.2) ** 2, z)) for z in (0.555, 0.64, 0.72, 0.80, 0.885)]
    pad = tube(path2, [(0.172, 0.022), (0.182, 0.026), (0.186, 0.028), (0.182, 0.026), (0.168, 0.021)], hint=(1, 0, 0), n=16, pw=4)
    pad = bend(pad, 1.1, 0)
    add_obj('AV_chair_back_pad', pad, M['fabric'], coll, sub=(1, 2), cloth=0.004)
    # montants du dossier
    add_obj('AV_chair_back_post', tube([V((0, -0.12, 0.46)), V((0, -0.19, 0.50)), V((0, -0.255, 0.60)), V((0, -0.268, 0.68))],
                                        [(0.04, 0.012), (0.035, 0.013), (0.03, 0.013), (0.03, 0.013)], hint=(1, 0, 0), n=10, pw=3),
            M['plastic'], coll, sub=(1, 2))
    # accoudoirs
    for sx in (-1, 1):
        add_obj(f'AV_chair_arm_post{"L" if sx < 0 else "R"}',
                tube([V((sx * 0.215, -0.02, 0.47)), V((sx * 0.262, -0.02, 0.56)), V((sx * 0.272, -0.02, 0.665))],
                     [(0.026, 0.012), (0.020, 0.011), (0.020, 0.011)], hint=(0, 1, 0), n=10, pw=3), M['plastic'], coll, sub=(1, 2))
        rbox(f'AV_chair_arm_pad{"L" if sx < 0 else "R"}', (sx * 0.274, 0.02, 0.688), (0.072, 0.30, 0.036), M['phone_pad'], coll, crease=0.85, sub=(1, 3))

# ------------------------------------------------------------------ corps
SH = 0.200   # demi-largeur d'épaule (centre du deltoïde)
ELBOW = V((0.250, 0.065, 0.762))
WRIST = V((0.118, 0.318, 0.812))

def torso_vf():
    rings = [  # z, y, rx, ry, pw
        (0.455, -0.075, 0.190, 0.140, 2.5), (0.500, -0.075, 0.203, 0.148, 2.5), (0.58, -0.075, 0.200, 0.145, 2.4),
        (0.68, -0.072, 0.188, 0.134, 2.3), (0.79, -0.068, 0.194, 0.132, 2.3), (0.90, -0.060, 0.200, 0.128, 2.3),
        (0.985, -0.050, 0.198, 0.116, 2.3), (1.035, -0.040, 0.168, 0.102, 2.2), (1.075, -0.022, 0.120, 0.082, 2.1),
        (1.095, -0.008, 0.082, 0.066, 2.0)]
    path = [V((0, y, z)) for z, y, rx, ry, pw in rings]
    rad = [(rx, ry) for z, y, rx, ry, pw in rings]
    return tube(path, rad, hint=(1, 0, 0), n=22, pw=2.3)

def sleeve_path(side, wrist=None, sh_y=-0.035):
    sx = side
    e = V((sx * ELBOW.x, ELBOW.y, ELBOW.z))
    return [V((sx * 0.196, sh_y, 0.985)), V((sx * 0.222, 0.0, 0.905)), V((sx * 0.240, 0.03, 0.835)), e]

def build_body(coll, M):
    build_chair(coll, M)
    # bassin / haut des jambes (pantalon) sous le sweat
    add_obj('AV_pelvis', ellipsoid((0, -0.045, 0.545), (0.190, 0.170, 0.095), seg=18, rings=10), M['pants'], coll, sub=(1, 2))
    for sx in (-1, 1):
        s = 'L' if sx < 0 else 'R'
        hip = V((sx * 0.100, -0.04, 0.570)); knee = V((sx * 0.112, 0.40, 0.585)); ank = V((sx * 0.118, 0.455, 0.105))
        add_obj(f'AV_thigh{s}', tube([hip, hip.lerp(knee, 0.4) + V((0, 0, 0.003)), hip.lerp(knee, 0.8), knee],
                                    [(0.092, 0.082), (0.088, 0.078), (0.074, 0.068), (0.064, 0.062)], hint=(0, 0, 1), n=14), M['pants'], coll, sub=(1, 2), cloth=0.006)
        knee2 = V((sx * 0.112, 0.405, 0.585))
        add_obj(f'AV_shin{s}', tube([knee2, knee2.lerp(ank, 0.5) + V((0, 0.012, 0)), ank], [0.064, 0.052, 0.040], hint=(1, 0, 0), n=14), M['pants'], coll, sub=(1, 2), cloth=0.004)
        # chaussure
        fp = [V((sx * 0.118, y, z)) for y, z in ((0.365, 0.048), (0.42, 0.052), (0.50, 0.045), (0.585, 0.034), (0.635, 0.026))]
        add_obj(f'AV_shoe{s}', tube(fp, [(0.040, 0.040), (0.046, 0.046), (0.049, 0.040), (0.043, 0.030), (0.030, 0.022)], hint=(1, 0, 0), n=12, pw=2.2), M['shoe'], coll, sub=(1, 2))
        add_obj(f'AV_sole{s}', tube([V((sx * 0.118, y, 0.014)) for y in (0.35, 0.50, 0.64)], [(0.044, 0.016), (0.052, 0.016), (0.034, 0.013)], hint=(1, 0, 0), n=12, pw=3), M['sole'], coll, sub=(1, 2))
    # torse en sweat
    add_obj('AV_torso', torso_vf(), M['hoodie'], coll, sub=(1, 2), cloth=0.016)
    # bas du sweat (bord côtelé, légèrement plus sombre)
    add_obj('AV_hem', tube([V((0, -0.075, 0.455)), V((0, -0.075, 0.505))], [(0.194, 0.143), (0.207, 0.151)], hint=(1, 0, 0), n=22, pw=2.5, cap0=False, cap1=False), M['hoodie_d'], coll, sub=(1, 2))
    # poche kangourou (devant) et plis de dos
    add_obj('AV_pocket', box((0, 0.064, 0.585), (0.30, 0.030, 0.115)), M['hoodie_d'], coll, sub=(1, 2), crease=0.55)
    # épaules (deltoïdes) + manches (haut du bras droit inclus), avant-bras gauche
    for sx in (-1, 1):
        s = 'L' if sx < 0 else 'R'
        add_obj(f'AV_deltoid{s}', ellipsoid((sx * 0.188, -0.030, 0.972), (0.054, 0.060, 0.062), seg=14, rings=9), M['hoodie'], coll, sub=(1, 2), cloth=0.006)
        path = sleeve_path(sx)
        rad = [(0.054, 0.052), (0.051, 0.050), (0.048, 0.047), (0.046, 0.046)]
        add_obj(f'AV_upperarm{s}', tube(path, rad, hint=(0, 1, 0), n=14), M['hoodie'], coll, sub=(1, 2), cloth=0.012)
        # coude arrondi (recouvrement avec l'avant-bras)
        e = path[-1]
        add_obj(f'AV_elbow{s}', ellipsoid(e + V((0, 0.0, 0)), (0.049, 0.050, 0.049), seg=12, rings=8), M['hoodie'], coll, sub=(1, 2))
    # avant-bras gauche (statique) + main gauche
    build_forearm(coll, M, side=-1, frame=None)
    # col / capuche baissée
    N = V((0, -0.005, 1.085))
    cen = []; outs = []; sides = []; A = []; B = []
    nseg = 20
    for i in range(nseg):
        ph = 2 * pi * i / nseg                   # 0 = devant
        sx, cy = sin(ph), cos(ph)
        back = max(0.0, -cy)                     # 1 à l'arrière
        Rx = 0.100 + 0.030 * back; Ry = 0.092 + 0.036 * back
        c = N + V((sx * Rx, cy * Ry - 0.012 * back, -0.012 - 0.040 * back * back))
        o = V((sx * Rx, cy * Ry, 0)).normalized()
        cen.append(c); outs.append(o); sides.append(V((0, 0, 1)))
        A.append(0.030 + 0.040 * back + 0.008 * abs(sx)); B.append(0.034 + 0.028 * back)
    add_obj('AV_hood_collar', loop(cen, outs, sides, A, B, n=12, pw=2.2), M['hoodie'], coll, sub=(1, 2), cloth=0.004)
    # tas de capuche qui retombe sur le haut du dos
    pile = ellipsoid((0, -0.135, 0.985), (0.118, 0.056, 0.062), rot=Matrix.Rotation(radians(-10), 3, 'X'), seg=18, rings=10)
    add_obj('AV_hood_pile', pile, M['hoodie'], coll, sub=(1, 2), cloth=0.009)
    pile2 = ellipsoid((0.0, -0.140, 0.935), (0.095, 0.050, 0.055), seg=14, rings=8)
    add_obj('AV_hood_pile2', pile2, M['hoodie_d'], coll, sub=(1, 2), cloth=0.008)
    # cordons
    for sx in (-1, 1):
        add_obj(f'AV_cord{sx}', tube([V((sx * 0.040, 0.085, 1.075)), V((sx * 0.046, 0.108, 0.98)), V((sx * 0.050, 0.108, 0.86)), V((sx * 0.052, 0.104, 0.80))],
                                     [0.0055] * 4, n=8), M['cord'], coll, sub=(1, 1))
        add_obj(f'AV_aglet{sx}', rounded_cyl((sx * 0.052, 0.104, 0.815), (sx * 0.053, 0.103, 0.775), 0.0075, n=8), M['metal'], coll, sub=(1, 1))
    # intérieur du col (sous la tête) : calotte de tissu, JAMAIS de peau ni de noir, pour que la tête puisse tourner de +-3 deg sans filet sombre
    add_obj('AV_neck_stub', tube([V((0, -0.01, 1.00)), V((0, 0.0, 1.060)), V((0, 0.008, 1.092))], [0.074, 0.070, 0.064], n=18), M['hoodie_d'], coll, sub=(1, 2), cloth=0.006)
    # second col intérieur, plus large : recouvrement entre capuche de la tête et capuche du corps
    cen2 = []; outs2 = []; sides2 = []; A2 = []; B2 = []
    for i in range(nseg):
        ph = 2 * pi * i / nseg; sx_, cy_ = sin(ph), cos(ph); back = max(0.0, -cy_)
        Rx = 0.082 + 0.026 * back; Ry = 0.076 + 0.030 * back
        cen2.append(N + V((sx_ * Rx, cy_ * Ry - 0.012 * back, -0.004 - 0.026 * back * back)))
        outs2.append(V((sx_ * Rx, cy_ * Ry, 0)).normalized()); sides2.append(V((0, 0, 1)))
        A2.append(0.034 + 0.030 * back); B2.append(0.038 + 0.026 * back)
    add_obj('AV_hood_collar_in', loop(cen2, outs2, sides2, A2, B2, n=12, pw=2.2), M['hoodie'], coll, sub=(1, 2), cloth=0.004)

# ------------------------------------------------------------------ avant-bras + main
FRAME_PARAM = [  # (dz poignet, dy doigts, doigt enfoncé, rot main)
    dict(dz=0.000, dy=0.000, press=None, roll=0.0),
    dict(dz=0.006, dy=0.004, press=1, roll=2.0),
    dict(dz=-0.002, dy=-0.003, press=3, roll=-1.5),
    dict(dz=0.008, dy=0.006, press=0, roll=3.0),
]

def build_forearm(coll, M, side=1, frame=None):
    """Avant-bras (manche + poignet) et main, côté droit (side=+1) animé par `frame`, côté gauche (-1) statique."""
    p = FRAME_PARAM[frame if frame is not None else 0]
    if side < 0: p = dict(dz=0.0, dy=0.0, press=None, roll=0.0)
    s = 'R' if side > 0 else 'L'
    e = V((side * ELBOW.x, ELBOW.y, ELBOW.z))
    wx = 0.118 if side > 0 else -0.125
    w = V((wx, 0.318, 0.812 + p['dz']))
    # manche : part DANS le haut du bras (recouvrement), finit en poignet côtelé
    mid = e.lerp(w, 0.5) + V((0, 0, -0.004))
    path = [e + V((0, -0.012, 0.0)), e.lerp(w, 0.25), mid, e.lerp(w, 0.78), w - (w - e).normalized() * 0.012]
    rad = [(0.046, 0.046), (0.045, 0.043), (0.042, 0.040), (0.039, 0.037), (0.037, 0.035)]
    ob = add_obj(f'AV_forearm{s}', tube(path, rad, hint=(0, 0, 1), n=14), M['hoodie'], coll, sub=(1, 2), cloth=0.008)
    d = (w - e).normalized()
    cuff_end = w - d * 0.0
    add_obj(f'AV_cuff{s}', tube([w - d * 0.032, cuff_end + d * 0.006], [(0.040, 0.038), (0.039, 0.037)], hint=(0, 0, 1), n=14, cap0=False, cap1=True), M['hoodie_d'], coll, sub=(1, 2))
    # poignet + paume
    hd = V((d.x * 0.5, 1.0, -0.06)).normalized()
    hu = V((0, 0, 1))
    pc = w + hd * 0.050 + V((0, 0, -0.004))
    R3 = Matrix.Rotation(atan2(-(hd.x), hd.y), 3, 'Z')
    add_obj(f'AV_wrist{s}', tube([w - d * 0.01, w + hd * 0.045], [(0.028, 0.022), (0.034, 0.020)], hint=(0, 0, 1), n=12, pw=2.2), M['skin'], coll, sub=(1, 2))
    add_obj(f'AV_palm{s}', ellipsoid(pc + hd * 0.020, (0.044, 0.056, 0.0185), rot=R3, seg=14, rings=9), M['skin'], coll, sub=(1, 2))
    # doigts : 4 tubes à 3 phalanges, effleurant le clavier (z ≈ 0.78)
    fx = [-0.0295, -0.0105, 0.0085, 0.0270]
    flen = [0.060, 0.070, 0.068, 0.058]
    y0 = pc.y + 0.060 + p['dy'] * 0.5
    for i, off in enumerate(fx):
        pressed = (p['press'] == i)
        x = pc.x + off * (1 if True else 1)
        z0 = pc.z + 0.004
        ztip = 0.777 if pressed else 0.784
        L = flen[i]
        pts = [V((x, y0 - 0.012, z0)), V((x - off * 0.12, y0 + L * 0.40, z0 - 0.004 - (0.002 if pressed else 0))), V((x - off * 0.22, y0 + L * 0.76, (z0 + ztip) / 2 - 0.003)),
               V((x - off * 0.26, y0 + L * 1.0, ztip))]
        rf = [0.0090, 0.0085, 0.0078, 0.0070]
        add_obj(f'AV_finger{s}{i}', tube(pts, rf, hint=(1, 0, 0), n=8), M['skin'], coll, sub=(1, 2))
    # pouce
    tx = pc.x - side * 0.036
    thumb = [V((tx + side * 0.010, pc.y + 0.000, pc.z - 0.004)), V((tx - side * 0.004, pc.y + 0.030, pc.z - 0.014)), V((tx - side * 0.008, pc.y + 0.062, 0.786))]
    add_obj(f'AV_thumb{s}', tube(thumb, [0.0125, 0.0105, 0.0090], hint=(1, 0, 0), n=8), M['skin'], coll, sub=(1, 2))

def frame_phase(f): return 0 if f is None else f

# ------------------------------------------------------------------ tête
def head_shape(u, C=V((0.0, 0.030, 1.180))):
    """Point sur la tête pour une direction unitaire u (x droite, y devant, z haut)."""
    x, y, z = u.x, u.y, u.z
    rx, ry, rz = 0.082, 0.103, 0.121
    wf = 1.0; df = 1.0
    if z < 0:
        k = -z
        wf = 1 - 0.24 * k ** 1.3
        df = 1 - 0.20 * k ** 1.5
    px = rx * x * wf; py = ry * y * df; pz = rz * z
    # menton, nez, arcades, joues, nuque
    if y > 0.2:
        f = (y - 0.2) / 0.8
        # menton
        py += 0.016 * exp(-((x / 0.38) ** 2 + ((z + 0.80) / 0.24) ** 2)) * f
        # nez
        py += 0.030 * exp(-((x / 0.11) ** 2 + ((z + 0.12) / 0.24) ** 2)) * f + 0.012 * exp(-((x / 0.20) ** 2 + ((z + 0.28) / 0.12) ** 2)) * f
        # arcades légères et front
        py += 0.004 * exp(-((z - 0.22) / 0.14) ** 2) * f
        # méplat du visage
        py -= 0.004 * exp(-((x / 0.7) ** 2)) * (z < -0.2) * f
    if y < -0.3 and z < -0.2:
        pz += 0.006 * (-y - 0.3)  # nuque qui remonte
    return C + V((px, py, pz))

def head_matrix(yaw_deg, pitch_deg=0.0, roll_deg=0.0, lift=0.0):
    R = (Matrix.Rotation(radians(yaw_deg), 4, 'Z') @ Matrix.Rotation(radians(pitch_deg), 4, 'X') @ Matrix.Rotation(radians(roll_deg), 4, 'Y'))
    return Matrix.Translation((0, 0, lift)) @ Matrix.Translation(NECK_AV) @ R @ Matrix.Translation(-NECK_AV)

def build_head(coll, M, yaw_deg=-18.0, pitch_deg=2.0, face=False, tag='H', roll_deg=0.0, lift=0.0, hood_coll=None):
    HM = head_matrix(yaw_deg, pitch_deg, roll_deg, lift)
    kw = dict(pre=HM)
    # crâne + visage
    sk = uvsphere(head_shape, seg=40, rings=24)
    add_obj(f'AV_{tag}_skull', sk, M['skin'], coll, sub=(1, 1), **kw)
    # cou (recouvre la jonction avec le col)
    add_obj(f'AV_{tag}_neck', tube([V((0, -0.005, 1.00)), V((0, 0.004, 1.07)), V((0, 0.020, 1.135))], [0.058, 0.052, 0.050], n=14), M['skin'], coll, sub=(1, 2), **kw)
    # oreilles
    for sx in (-1, 1):
        add_obj(f'AV_{tag}_ear{sx}', ellipsoid((sx * 0.077, 0.018, 1.175), (0.011, 0.022, 0.030), seg=10, rings=7), M['skin_d'], coll, sub=(1, 1), **kw)
    # cheveux : coque sur la tête, ligne d'implantation variable ; trois coiffures modélisées (court, bouclé, rasé),
    # une seule visible selon le look (set_look). La tête « regard caméra » ('L') n'a que la coupe courte.
    seg, rings = 40, 24
    full_v, full_f = uvsphere(lambda u: u, seg, rings)  # directions unitaires
    def zcut(uy):
        if uy <= -0.30: return -0.40
        if uy >= 0.55: return 0.50
        t = (uy + 0.30) / 0.85
        return -0.40 + t * (0.50 + 0.40)
    keep = []
    for f in full_f:
        cx = sum(full_v[i].x for i in f) / len(f); cy = sum(full_v[i].y for i in f) / len(f); cz = sum(full_v[i].z for i in f) / len(f)
        if cz > zcut(cy): keep.append(f)
    used = sorted({i for f in keep for i in f}); remap = {o: n for n, o in enumerate(used)}
    hf = [tuple(remap[i] for i in f) for f in keep]
    def shell(thick):
        hv = []
        for i in used:
            u = full_v[i]
            pp = head_shape(u); n = (pp - V((0, 0.030, 1.180)))
            n = V((n.x / 0.082 ** 2, n.y / 0.103 ** 2, n.z / 0.121 ** 2)).normalized()
            hv.append(pp + n * thick(u))
        return hv, hf
    def reg(ob, style):
        if tag == 'H': _HAIR_OBJS.append(dict(obj=ob, styles=style if isinstance(style, (tuple, list)) else (style,)))
        return ob
    # -- court (look d'origine, géométrie inchangée)
    court = shell(lambda u: 0.011 + 0.006 * max(0.0, u.z) + 0.004 * max(0.0, -u.y))
    reg(add_obj(f'AV_{tag}_hair', court, M['hair'], coll, sub=(2, 2), solid=0.006, cloth=0.0045, noise=0.028, **kw), 'court')
    # mèche/pointe sur le sommet pour casser la silhouette
    reg(add_obj(f'AV_{tag}_hairtop', ellipsoid((0, 0.020, 1.288), (0.062, 0.070, 0.022), seg=14, rings=8), M['hair'], coll, sub=(1, 2), **kw), 'court')
    if tag == 'H':
        # -- rasé : pelure très fine (repousse), pas de volume
        rase = shell(lambda u: 0.0035 + 0.0015 * max(0.0, u.z))
        reg(add_obj(f'AV_{tag}_hair_rase', rase, M['hair'], coll, sub=(2, 2), solid=0.002, cloth=0.0012, noise=0.02, **kw), 'rase')
        # -- bouclé : coque épaisse + nuée de petites boucles (ellipsoïdes allongés, orientés au hasard) : volume net, texture fine
        thick_b = lambda u: 0.022 + 0.014 * max(0.0, u.z) + 0.010 * max(0.0, -u.y)
        base = shell(thick_b)
        reg(add_obj(f'AV_{tag}_hair_boucle_base', base, M['hair'], coll, sub=(2, 2), solid=0.006, cloth=0.004, noise=0.03, **kw), 'boucle')
        rnd = random.Random(11); cv = []; cf = []
        Nn = 760; ga = pi * (3 - sqrt(5))
        for k in range(Nn):
            z = 1 - 2 * (k + 0.5) / Nn; rr = sqrt(max(0.0, 1 - z * z)); ph = k * ga
            u = V((rr * sin(ph), rr * cos(ph), z))
            if u.z < zcut(u.y) + 0.10: continue
            if u.y > 0.35 and u.z < 0.62: continue           # front dégagé
            pp = head_shape(u); nn = V((pp.x - 0, (pp.y - 0.030), (pp.z - 1.180)))
            nn = V((nn.x / 0.082 ** 2, nn.y / 0.103 ** 2, nn.z / 0.121 ** 2)).normalized()
            off = thick_b(u) + 0.004 + rnd.uniform(-0.005, 0.008)
            rad = 0.0225 + rnd.uniform(-0.004, 0.005)
            c = pp + nn * off
            R = rot_to((0, 0, 1), nn) @ Matrix.Rotation(rnd.uniform(0, 2 * pi), 3, 'Z')
            v, f = ellipsoid(c, (rad * 1.1, rad, rad * 0.92), rot=R, seg=10, rings=7)
            base_i = len(cv); cv += v; cf += [tuple(i + base_i for i in ff) for ff in f]
        reg(add_obj(f'AV_{tag}_hair_boucle_curls', (cv, cf), M['hair'], coll, sub=(1, 1), cloth=0.006, noise=0.025, **kw), 'boucle')
    if tag == 'H': build_hair_v4(coll, M, HM, reg, tag)
    # casque : arceau (le bouclé a plus de volume : arceau agrandi, posé PAR-DESSUS les cheveux, une seule version visible)
    def band(kx, kz, name, styles):
        path = []
        for deg in range(-72, 73, 12):
            t = radians(deg)
            path.append(V((0.0 + 0.093 * kx * sin(t), 0.015 - 0.012 * (1 - cos(t)), 1.180 + 0.152 * kz * cos(t))))
        # raccord vers les coques
        left = [V((-0.111, 0.018, 1.205)), V((-0.121, 0.020, 1.185))]
        right = [V((0.111, 0.018, 1.205)), V((0.121, 0.020, 1.185))]
        path = [left[1], left[0]] + path + [right[0], right[1]]
        rad = [(0.012, 0.007)] * 2 + [(0.012 + 0.006 * cos(radians(d)) ** 2, 0.0065 + 0.003 * cos(radians(d)) ** 2) for d in range(-72, 73, 12)] + [(0.012, 0.007)] * 2
        reg(add_obj(f'AV_{tag}_{name}', tube(path, rad, hint=(0, 1, 0), n=10, pw=3.0), M['phone'], coll, sub=(1, 2), **kw), styles)
        # coussin de l'arceau (sous le sommet)
        pad = [V((0.062 * kx * sin(radians(d)) * 1.2, 0.015, 1.180 + 0.134 * kz * cos(radians(d)))) for d in range(-40, 41, 10)]
        reg(add_obj(f'AV_{tag}_{name}pad', tube(pad, [(0.020, 0.0045)] * len(pad), hint=(0, 1, 0), n=10, pw=3.0), M['phone_pad'], coll, sub=(1, 1), **kw), styles)
    band(1.0, 1.0, 'band', ('court', 'rase', 'long', 'queue', 'chignon', 'carre'))
    if tag == 'H': band(1.22, 1.40, 'band_boucle', ('boucle',))
    # coques + liseré
    for sx in (-1, 1):
        xs = [0.078, 0.086, 0.124, 0.136, 0.141]
        rr = [(0.040, 0.048), (0.050, 0.059), (0.054, 0.063), (0.049, 0.058), (0.033, 0.041)]
        path = [V((sx * x, 0.020, 1.180)) for x in xs]
        add_obj(f'AV_{tag}_cup{sx}', tube(path, rr, hint=(0, 1, 0), n=20, pw=2.4), M['phone'], coll, sub=(1, 2), **kw)
        # coussin
        add_obj(f'AV_{tag}_cush{sx}', tube([V((sx * 0.074, 0.020, 1.180)), V((sx * 0.084, 0.020, 1.180))], [(0.043, 0.052), (0.047, 0.056)], hint=(0, 1, 0), n=18, pw=2.4), M['phone_pad'], coll, sub=(1, 1), **kw)
        # liseré coloré autour de la coque (visible de dos / de côté)
        n = 24; cen = []; outs = []; side = []; A = []; B = []
        for i in range(n):
            a = 2 * pi * i / n
            ry, rz = 0.0545, 0.0635
            cen.append(V((sx * 0.1305, 0.020 + ry * cos(a), 1.180 + rz * sin(a))))
            outs.append(V((0, ry * cos(a) / ry ** 2, rz * sin(a) / rz ** 2)).normalized()); side.append(V((1, 0, 0)))
            A.append(0.0042); B.append(0.0048)
        add_obj(f'AV_{tag}_trim{sx}', loop(cen, outs, side, A, B, n=8), M['trim_v'] if sx > 0 else M['trim_c'], coll, sub=(1, 1), **kw)
        # petit logo / plaque extérieure
        add_obj(f'AV_{tag}_plate{sx}', tube([V((sx * 0.139, 0.020, 1.180)), V((sx * 0.1425, 0.020, 1.180))], [(0.024, 0.029), (0.022, 0.027)], hint=(0, 1, 0), n=18, pw=2.2), M['plastic'], coll, sub=(1, 1), **kw)
    # capuche arrière qui monte vers la nuque (suit la tête)
    hood = ellipsoid((0, -0.095, 1.088), (0.100, 0.052, 0.062), rot=Matrix.Rotation(radians(-8), 3, 'X'), seg=16, rings=10)
    # (hood_coll : la capuche arrière est un morceau de TISSU, donc du calque corps (couleur du sweat) ; même géométrie qu'avant)
    add_obj(f'AV_{tag}_hood_back', hood, M['hoodie'], hood_coll or coll, sub=(1, 2), cloth=0.012, **kw)
    if face:
        build_face(coll, M, HM, tag)

# ------------------------------------------------------------------ coiffures V4 : long, queue de cheval, chignon, carré
# Toutes en repère AV, tête non tournée, puis passées à `pre` : HM (suit la tête) pour les calottes, le chignon, l'élastique ;
# `_drape` (suit la tête en haut, reste posé sur le dos en bas) pour les mèches qui retombent sur la capuche et les épaules.
HEAD_C = V((0.0, 0.030, 1.180))
HEAD_R = (0.082, 0.103, 0.121)

def _sstep(t):
    t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)

def _drape(HM, z_hi, z_lo):
    def f(v):
        w = _sstep((z_hi - v.z) / (z_hi - z_lo))
        return (HM @ v) * (1 - w) + v * w
    return f

def _hnormal(p):
    d = p - HEAD_C
    return V((d.x / HEAD_R[0] ** 2, d.y / HEAD_R[1] ** 2, d.z / HEAD_R[2] ** 2)).normalized()

def _dome(theta_fn, thick_fn, seg=56, rings=30):
    """Calotte sur la tête : direction (azimut phi depuis +Y, angle polaire theta depuis +Z), theta de 0 à theta_fn(phi) (bord lisse, pas
    de crénelage de maillage) ; épaisseur thick_fn(theta, phi) le long de la normale du crâne."""
    verts = []; faces = []
    def pt(th, ph):
        u = V((sin(th) * sin(ph), sin(th) * cos(ph), cos(th)))
        p = head_shape(u); return p + _hnormal(p) * thick_fn(th, ph)
    verts.append(pt(0.0, 0.0))
    for j in range(1, rings + 1):
        for i in range(seg):
            ph = 2 * pi * i / seg
            verts.append(pt(theta_fn(ph) * j / rings, ph))
    for i in range(seg): faces.append((0, 1 + (i + 1) % seg, 1 + i))
    for j in range(rings - 1):
        for i in range(seg):
            a = 1 + j * seg + i; b = 1 + j * seg + (i + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    return verts, faces

def _poly(path, key, default):
    """Interpolation linéaire d'une table [(clé, valeur)] triée par clé croissante."""
    if key <= path[0][0]: return path[0][1]
    for (k0, v0), (k1, v1) in zip(path, path[1:]):
        if key <= k1:
            t = (key - k0) / (k1 - k0); return v0 + (v1 - v0) * t
    return path[-1][1]

def _lock(coll, name, pts, ru, rv, mat, pre, reg, style, n=10, pw=2.4, cloth=0.0035, taper=0.30, tip=0.35):
    """Mèche : loft aplati (largeur ru, épaisseur rv) le long de pts, effilé sur la dernière fraction `taper`."""
    m = len(pts); rad = []
    for i in range(m):
        t = i / (m - 1); k = 1.0 if t < 1 - taper else (1 - (1 - tip) * _sstep((t - (1 - taper)) / taper))
        k2 = 1.0 if t < 1 - taper else (1 - 0.75 * _sstep((t - (1 - taper)) / taper))
        r_u = ru[i] if isinstance(ru, (list, tuple)) else ru; r_v = rv[i] if isinstance(rv, (list, tuple)) else rv
        rad.append((r_u * k, r_v * k2))
    return reg(add_obj(name, tube(pts, rad, hint=(1, 0, 0), n=n, pw=pw), mat, coll, sub=(1, 2), cloth=cloth, noise=0.03, pre=pre), style)

def build_hair_v4(coll, M, HM, reg, tag='H'):
    D = pi / 180.0
    Ml = M['hair_l']; Mh = Ml     # calottes et mèches : même matériau (même teinte de base)
    # profil du dos (repère AV, avant rotation) : y de la surface capuche/dos en fonction de z, demi-largeur de la nappe
    YB = [(0.86, -0.246), (0.92, -0.246), (0.99, -0.242), (1.03, -0.234), (1.07, -0.214), (1.10, -0.186), (1.13, -0.146), (1.17, -0.108), (1.22, -0.086), (1.27, -0.058), (1.32, -0.03)]
    def yb(z): return _poly(YB, z, 0)

    # ============================== LONG ==============================
    cap_th = lambda th, ph: 0.015 + 0.007 * max(0.0, cos(th)) + 0.010 * _sstep((th - 1.2) / 0.9) * (0.5 - 0.5 * cos(ph))
    def th_long(ph):
        back = 0.5 - 0.5 * cos(ph)                     # 0 devant, 1 derrière
        side = sin(ph) ** 2
        return (64 + 78 * back ** 0.9 + 6 * side) * D
    reg(add_obj(f'AV_{tag}_hair_long_cap', _dome(th_long, cap_th), Mh, coll, sub=(2, 2), solid=0.006, cloth=0.0045, noise=0.028, pre=HM), 'long')
    dr = _drape(HM, 1.17, 0.99)
    # nappe dans le dos : deux rangées de mèches larges qui se recouvrent (rangée arrière plus longue), bouts irréguliers et légèrement ondulés
    rows = [dict(n=7, ru=0.034, rv=0.019, dy=0.0, zend=0.858, var=0.030, ph=0.0), dict(n=6, ru=0.030, rv=0.017, dy=-0.012, zend=0.930, var=0.040, ph=1.3)]
    for ri, R in enumerate(rows):
        for k in range(R['n']):
            s = -1 + 2 * k / (R['n'] - 1)
            zend = R['zend'] + R['var'] * (0.5 + 0.5 * sin(1.9 * k + 2.7 * ri)) + 0.030 * abs(s) ** 1.5
            zs = [1.265, 1.225, 1.185, 1.145, 1.105, 1.065, 1.025, 0.985, 0.945, 0.905, 0.865]
            zs = [z for z in zs if z > zend + 0.02] + [zend]
            pts = []; ru = []; rv = []
            for z in zs:
                hw = _poly([(0.86, 0.100), (0.95, 0.108), (1.03, 0.114), (1.10, 0.100), (1.16, 0.084), (1.23, 0.060)], z, 0)
                wav = 0.0065 * sin(9.0 * (1.05 - z) + 1.7 * k + 2.0 * ri) * _sstep((1.07 - z) / 0.12)
                x = s * hw + wav
                y = yb(z) + 3.2 * x * x + 0.004 * abs(s) + R['dy'] * _sstep((1.17 - z) / 0.1)
                pts.append(V((x, y, z)))
                kk = 0.45 + 0.55 * _sstep((1.27 - z) / 0.07)       # naissance dans la calotte : la mèche grossit en sortant
                ru.append(R['ru'] * kk); rv.append(R['rv'] * kk)
            _lock(coll, f'AV_{tag}_hair_long_lock{ri}{k}', pts, ru, rv, Ml, dr, reg, 'long', taper=0.26, tip=0.45)
    # mèches latérales : derrière le casque, retombant sur le trapèze (courtes et larges, elles couvrent le col)
    for sx in (-1, 1):
        pts = [V((sx * 0.090, -0.050, 1.215)), V((sx * 0.106, -0.066, 1.160)), V((sx * 0.124, -0.086, 1.110)), V((sx * 0.146, -0.088, 1.070)),
               V((sx * 0.160, -0.078, 1.036))]
        _lock(coll, f'AV_{tag}_hair_long_side{sx}', pts, [0.020, 0.026, 0.030, 0.031, 0.028], [0.012, 0.015, 0.017, 0.017, 0.015], Ml, _drape(HM, 1.12, 1.00), reg, 'long', taper=0.3, tip=0.5)

    # ============================== QUEUE DE CHEVAL ==============================
    def th_queue(ph):
        back = 0.5 - 0.5 * cos(ph); side = sin(ph) ** 2
        return (60 + 66 * back ** 0.9 + 18 * side) * D
    q_th = lambda th, ph: 0.011 + 0.005 * max(0.0, cos(th)) + 0.004 * max(0.0, -cos(ph))
    reg(add_obj(f'AV_{tag}_hair_queue_cap', _dome(th_queue, q_th), Mh, coll, sub=(2, 2), solid=0.006, cloth=0.0035, noise=0.028, pre=HM), 'queue')
    TAIL = [(0.0, V((0, -0.048, 1.270))), (0.10, V((0, -0.092, 1.268))), (0.22, V((0, -0.136, 1.244))), (0.36, V((0, -0.172, 1.196))),
            (0.52, V((0, -0.200, 1.133))), (0.68, V((0, -0.224, 1.066))), (0.84, V((0, -0.238, 1.000))), (1.0, V((0, -0.246, 0.945)))]
    def tailpt(t, s, spread):
        for (t0, p0), (t1, p1) in zip(TAIL, TAIL[1:]):
            if t <= t1:
                u = (t - t0) / (t1 - t0); p = p0.lerp(p1, u); break
        else: p = TAIL[-1][1]
        sp = spread * _sstep(t * 1.15)
        return V((p.x + s * sp * (1.0 + 0.5 * t), p.y + 0.010 * s * s * t, p.z - 0.012 * abs(s) * t))
    dq = _drape(HM, 1.20, 1.04)
    NQ = 7
    for k in range(NQ):
        s = -1 + 2 * k / (NQ - 1)
        tmax = 1.0 - 0.07 * abs(s) ** 1.4 - 0.03 * ((k * 5) % 3)
        ts = [t * tmax for t in (0.0, 0.1, 0.22, 0.36, 0.52, 0.68, 0.84, 1.0)]
        pts = [tailpt(t, s, 0.036) for t in ts]
        ru = [0.019, 0.021, 0.0225, 0.023, 0.0235, 0.0235, 0.023, 0.022]; rv = 0.0175
        _lock(coll, f'AV_{tag}_hair_queue_lock{k}', pts, ru, rv, Ml, dq, reg, 'queue', taper=0.34)
    # élastique : anneau serré autour de la naissance de la queue
    ring = tube([V((0, -0.066, 1.272)), V((0, -0.080, 1.271))], [(0.0345, 0.0245), (0.0345, 0.0245)], hint=(1, 0, 0), n=18, pw=2.2)
    ring_rot = Matrix.Rotation(radians(-8), 3, 'X')
    reg(add_obj(f'AV_{tag}_hair_queue_tie', ring, M['tie'], coll, sub=(1, 2), pre=HM), 'queue')
    reg(add_obj(f'AV_{tag}_hair_queue_root', ellipsoid((0, -0.086, 1.266), (0.036, 0.030, 0.030), seg=16, rings=10), Mh, coll, sub=(1, 2), cloth=0.004, noise=0.03, pre=HM), 'queue')

    # ============================== CHIGNON ==============================
    def th_ch(ph):
        back = 0.5 - 0.5 * cos(ph); side = sin(ph) ** 2
        return (58 + 54 * back ** 0.9 + 16 * side) * D
    c_th = lambda th, ph: 0.010 + 0.004 * max(0.0, cos(th))
    reg(add_obj(f'AV_{tag}_hair_chignon_cap', _dome(th_ch, c_th), Mh, coll, sub=(2, 2), solid=0.006, cloth=0.0035, noise=0.028, pre=HM), 'chignon')
    BC = V((0, -0.066, 1.318))
    bun = ellipsoid(BC, (0.050, 0.047, 0.042), seg=22, rings=14)
    reg(add_obj(f'AV_{tag}_hair_chignon_bun', bun, Mh, coll, sub=(2, 2), cloth=0.007, noise=0.03, pre=HM), 'chignon')
    # mèches enroulées autour du chignon (anneaux inclinés) + racine
    for i, (tilt, off) in enumerate(((20, 0.0), (-26, 0.012), (60, -0.010))):
        R = Matrix.Rotation(radians(tilt), 3, 'Y') @ Matrix.Rotation(radians(-12 + 6 * i), 3, 'X')
        path = []; rad = []
        for a in range(0, 361, 20):
            t = radians(a)
            path.append(BC + R @ V((0.046 * cos(t), 0.043 * sin(t), off)))
            rad.append((0.0125, 0.0105))
        reg(add_obj(f'AV_{tag}_hair_chignon_wrap{i}', tube(path[:-1] + [path[0], path[1]], rad[:-1] + [rad[0], rad[1]], hint=(0, 0, 1), n=8, pw=2.2, cap0=True, cap1=True),
                    Ml, coll, sub=(1, 2), cloth=0.003, noise=0.03, pre=HM), 'chignon')
    reg(add_obj(f'AV_{tag}_hair_chignon_root', tube([V((0, -0.030, 1.268)), V((0, -0.052, 1.300))], [(0.034, 0.030), (0.030, 0.026)], hint=(1, 0, 0), n=14), Mh, coll, sub=(1, 2), pre=HM), 'chignon')

    # ============================== CARRÉ ==============================
    def th_ca(ph):
        back = 0.5 - 0.5 * cos(ph); side = sin(ph) ** 2
        return (64 + 56 * back ** 0.8 + 16 * side) * D
    ca_th = lambda th, ph: 0.019 + 0.006 * max(0.0, cos(th)) + 0.018 * _sstep((th - 1.4) / 0.7) * (0.4 + 0.6 * (0.5 - 0.5 * cos(ph)))
    reg(add_obj(f'AV_{tag}_hair_carre_cap', _dome(th_ca, ca_th, seg=64, rings=34), Mh, coll, sub=(2, 2), solid=0.006, cloth=0.004, noise=0.03, pre=HM), 'carre')
    # pointes : couronne de mèches qui prolongent la calotte vers le bas en s'évasant (coupe droite, légèrement plus longue derrière)
    NC = 15
    rnd = random.Random(7)
    for k in range(NC):
        dl = (-1 + 2 * k / (NC - 1)) * 86 * D                 # écart à l'axe du dos
        ph = pi + dl
        back = cos(dl) ** 1.4
        L = 0.040 + 0.066 * back + rnd.uniform(-0.010, 0.010)
        p90 = V((HEAD_R[0] * sin(ph), HEAD_C.y + HEAD_R[1] * cos(ph), 1.215))
        nh = V((sin(ph) / HEAD_R[0] ** 2, cos(ph) / HEAD_R[1] ** 2, 0)).normalized()
        tg = V((cos(ph), -sin(ph), 0)).normalized()
        pts = []; ru = []; rv = []
        for t in (0.0, 0.25, 0.5, 0.75, 1.0):
            off = 0.020 + 0.010 * t + 0.044 * t * t * (0.35 + 0.65 * back) + 0.004
            pts.append(p90 + nh * off - V((0, 0, L * t)))
            ru.append((0.031 + 0.003 * t) * (1 - 0.30 * _sstep((t - 0.75) / 0.25))); rv.append(0.017 - 0.003 * t)
        reg(add_obj(f'AV_{tag}_hair_carre_lock{k}', tube(pts, list(zip(ru, rv)), hint=tg, n=10, pw=2.6), Ml, coll, sub=(1, 2), cloth=0.003, noise=0.03, pre=HM), 'carre')

def surf(ux, uz, out=0.0):
    """Point sur la peau du visage en coordonnées (ux, uz) de la sphère, y déduit."""
    uy = sqrt(max(0.0, 1 - ux * ux - uz * uz))
    u = V((ux, uy, uz))
    p = head_shape(u); n = V(((p.x) / 0.082 ** 2, (p.y - 0.030) / 0.103 ** 2, (p.z - 1.18) / 0.121 ** 2)).normalized()
    return p + n * out

def build_face(coll, M, HM, tag):
    kw = dict(pre=HM)
    for sx in (-1, 1):
        c = surf(sx * 0.37, 0.02, 0.0)
        add_obj(f'AV_{tag}_eye{sx}', ellipsoid(c, (0.0092, 0.0050, 0.0120), seg=12, rings=8), M['eye'], coll, sub=(1, 1), **kw)
        # petite lueur dans l'œil (sans émission : sphère claire minuscule)
        hl = surf(sx * 0.36 + 0.02, 0.06, 0.0025)
        # sourcils : arc légèrement incliné vers l'extérieur
        pts = [surf(sx * 0.17, 0.215, 0.002), surf(sx * 0.36, 0.250, 0.003), surf(sx * 0.56, 0.205, 0.001)]
        add_obj(f'AV_{tag}_brow{sx}', tube(pts, [0.0042, 0.0050, 0.0036], hint=(0, 0, 1), n=8, pw=2.0), M['brow'], coll, sub=(1, 1), **kw)
        hl = surf(sx * 0.37 + 0.035, 0.075, 0.0036)
        add_obj(f'AV_{tag}_eyehl{sx}', ellipsoid(hl, (0.0026, 0.0018, 0.0030), seg=8, rings=6), M['eyehl'], coll, sub=(1, 1), **kw)
    # sourire
    pts = [surf(-0.30, -0.53, 0.001), surf(-0.15, -0.585, 0.002), surf(0.0, -0.60, 0.002), surf(0.15, -0.585, 0.002), surf(0.30, -0.53, 0.001)]
    add_obj(f'AV_{tag}_mouth', tube(pts, [0.0030, 0.0038, 0.0042, 0.0038, 0.0030], hint=(0, 0, 1), n=8), M['mouth'], coll, sub=(1, 1), **kw)

# ------------------------------------------------------------------ assemblage
def show_arm_frame(scene, i):
    for k, c in enumerate(scene.get('av_arm_colls_list', [])):
        pass
    for k, c in enumerate(_ARM):
        c.hide_render = (k != i); c.hide_viewport = (k != i)

_ARM = []

LOOK_YAW = -98.0

# lumières d'appoint RÉSERVÉES À L'AVATAR (light linking de Cycles : receiver_collection) : la pièce (bg, desk, fg)
# ne reçoit rien de plus, donc les calques de la pièce restent ceux de out_v2. Réglages : (nom, position, cible, taille, taille_y, W, couleur)
FILL_LIGHTS = [
    ('AV_fill_cool', (-2.1, -2.3, 2.2), (-0.55, 0.20, 1.05), 1.8, 1.3, 68.0, '#a99cff'),
    ('AV_fill_top', (-0.9, -0.4, 2.6), (-0.55, 0.25, 0.95), 1.2, 1.2, 20.0, '#9fb4ff'),
    ('AV_fill_warm', (1.0, -2.0, 1.5), (-0.5, 0.30, 1.05), 1.2, 1.0, 14.0, '#ffc7a6'),
]
FILL_SCALE = 1.0

def add_fill_lights(scene, receivers, scale=None):
    """Crée les lumières d'appoint (dans la collection maîtresse, jamais en holdout) liées à `receivers`."""
    scale = FILL_SCALE if scale is None else scale
    out = []
    for name, loc, tgt, sx, sy, w, col in FILL_LIGHTS:
        d = bpy.data.lights.new(name, 'AREA'); d.shape = 'RECTANGLE'; d.size = sx; d.size_y = sy
        d.energy = w * scale; d.color = srgb(col)[:3]
        o = bpy.data.objects.new(name, d); scene.collection.objects.link(o); o.location = loc
        o.rotation_euler = (V(tgt) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
        o.light_linking.receiver_collection = receivers
        out.append(o)
    return out

def build_avatar(scene, look=None, head_yaw=-18.0, fill=True):
    """Construit l'avatar ; retourne {'body','head','head_look','arm_frames','lights','receivers'} (collections liées à scene.collection).
    look = {'hoodie','skin','hair'} (voir HOODIES, SKINS, all_hair_ids) ; défaut = DEFAULT_LOOK (crème, s2, court-brun).
    set_look(look) change de look sans reconstruire. fill=False : sans lumières d'appoint."""
    M = make_materials(); _MATS.clear(); _MATS.update(M); _HAIR_OBJS.clear()
    body = _coll(scene, 'AV_body'); head = _coll(scene, 'AV_head'); lk = _coll(scene, 'AV_head_look')
    frames = [_coll(scene, f'AV_arm_{i}') for i in range(4)]
    build_body(body, M)
    build_head(head, M, yaw_deg=head_yaw, pitch_deg=2.0, face=False, tag='H', hood_coll=body)
    build_head(lk, M, yaw_deg=LOOK_YAW, pitch_deg=3.0, roll_deg=-4.0, face=True, tag='L', lift=0.026)
    for i, c in enumerate(frames): build_forearm(c, M, side=1, frame=i)
    _ARM[:] = frames
    lk.hide_render = True; lk.hide_viewport = True
    show_arm_frame(scene, 0)
    set_look(look)
    recv = bpy.data.collections.get('AV_receivers') or bpy.data.collections.new('AV_receivers')
    for c in [body, head, lk] + frames:
        for o in c.all_objects:
            if o.name not in recv.objects: recv.objects.link(o)
    lights = add_fill_lights(scene, recv) if fill else []
    return {'body': body, 'head': head, 'head_look': lk, 'arm_frames': frames, 'lights': lights, 'receivers': recv}
