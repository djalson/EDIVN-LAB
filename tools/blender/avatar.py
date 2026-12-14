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

def make_materials():
    M = {}
    M['hoodie'] = _cloth('av_hoodie', '#8c889c', 0.95, 0.35, '#b9a6ff')
    M['hoodie_d'] = _cloth('av_hoodie_d', '#625f78', 0.95, 0.5, '#b6a5ff')
    M['pants'] = _cloth('av_pants', '#2c3552', 0.9, 0.3, '#8da2ff')
    M['skin'] = _mat('av_skin', '#cf9577', rough=0.55)
    M['skin_d'] = _mat('av_skin_d', '#a9765c', rough=0.6)
    M['shoe'] = _mat('av_shoe', '#d3d5e6', rough=0.6)
    M['sole'] = _mat('av_sole', '#2a2a38', rough=0.7)
    M['hair'] = _cloth('av_hair', '#3a2a25', 0.8, 0.25, '#b9a6ff')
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
    if pre is not None: verts = [pre @ v for v in verts]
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
    add_obj('AV_hood_collar', loop(cen, outs, sides, A, B, n=12, pw=2.2), M['hoodie'], coll, sub=(1, 2), cloth=0.012)
    # tas de capuche qui retombe sur le haut du dos
    pile = ellipsoid((0, -0.135, 0.985), (0.118, 0.056, 0.062), rot=Matrix.Rotation(radians(-10), 3, 'X'), seg=18, rings=10)
    add_obj('AV_hood_pile', pile, M['hoodie'], coll, sub=(1, 2), cloth=0.020)
    pile2 = ellipsoid((0.0, -0.140, 0.935), (0.095, 0.050, 0.055), seg=14, rings=8)
    add_obj('AV_hood_pile2', pile2, M['hoodie_d'], coll, sub=(1, 2), cloth=0.016)
    # cordons
    for sx in (-1, 1):
        add_obj(f'AV_cord{sx}', tube([V((sx * 0.040, 0.085, 1.075)), V((sx * 0.046, 0.108, 0.98)), V((sx * 0.050, 0.108, 0.86)), V((sx * 0.052, 0.104, 0.80))],
                                     [0.0055] * 4, n=8), M['phone_pad'], coll, sub=(1, 1))
        add_obj(f'AV_aglet{sx}', rounded_cyl((sx * 0.052, 0.104, 0.815), (sx * 0.053, 0.103, 0.775), 0.0075, n=8), M['metal'], coll, sub=(1, 1))
    # moignon de cou (sous le col) : la tête peut bouger sans trou
    add_obj('AV_neck_stub', tube([V((0, -0.01, 1.00)), V((0, 0.0, 1.07)), V((0, 0.012, 1.12))], [0.060, 0.056, 0.052], n=14), M['skin_d'], coll, sub=(1, 2))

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

def build_head(coll, M, yaw_deg=-18.0, pitch_deg=2.0, face=False, tag='H', roll_deg=0.0, lift=0.0):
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
    # cheveux courts : coque sur la tête, ligne d'implantation variable
    hv = []; hf = []
    seg, rings = 40, 24
    fnH = lambda u: u
    full_v, full_f = uvsphere(lambda u: u, seg, rings)  # directions unitaires
    def zcut(uy):
        if uy <= -0.30: return -0.40
        if uy >= 0.55: return 0.50
        t = (uy + 0.30) / 0.85
        return -0.40 + t * (0.50 + 0.40)
    keep = []
    for f in full_f:
        cx = sum(full_v[i].x for i in f) / len(f); cy = sum(full_v[i].y for i in f) / len(f); cz = sum(full_v[i].z for i in f) / len(f)
        cut = zcut(cy) - 0.0 * abs(cx)
        if cz > cut: keep.append(f)
    used = sorted({i for f in keep for i in f}); remap = {o: n for n, o in enumerate(used)}
    random.seed(7)
    for i in used:
        u = full_v[i]
        p = head_shape(u); n = (p - V((0, 0.030, 1.180)))
        n = V((n.x / 0.082 ** 2, n.y / 0.103 ** 2, n.z / 0.121 ** 2)).normalized()
        thick = 0.011 + 0.006 * max(0.0, u.z) + 0.004 * max(0.0, -u.y)
        hv.append(p + n * thick)
    hf = [tuple(remap[i] for i in f) for f in keep]
    add_obj(f'AV_{tag}_hair', (hv, hf), M['hair'], coll, sub=(2, 2), solid=0.006, cloth=0.0045, noise=0.028, **kw)
    # mèche/pointe sur le sommet pour casser la silhouette
    add_obj(f'AV_{tag}_hairtop', ellipsoid((0, 0.020, 1.288), (0.062, 0.070, 0.022), seg=14, rings=8), M['hair'], coll, sub=(1, 2), **kw)
    # casque : arceau
    path = []
    for deg in range(-72, 73, 12):
        t = radians(deg)
        path.append(V((0.0 + 0.093 * sin(t), 0.015 - 0.012 * (1 - cos(t)), 1.180 + 0.152 * cos(t))))
    # raccord vers les coques
    left = [V((-0.111, 0.018, 1.205)), V((-0.121, 0.020, 1.185))]
    right = [V((0.111, 0.018, 1.205)), V((0.121, 0.020, 1.185))]
    path = left[::-1] + path + right if False else [left[1], left[0]] + path + [right[0], right[1]]
    rad = [(0.012, 0.007)] * 2 + [(0.012 + 0.006 * cos(radians(d)) ** 2, 0.0065 + 0.003 * cos(radians(d)) ** 2) for d in range(-72, 73, 12)] + [(0.012, 0.007)] * 2
    add_obj(f'AV_{tag}_band', tube(path, rad, hint=(0, 1, 0), n=10, pw=3.0), M['phone'], coll, sub=(1, 2), **kw)
    # coussin de l'arceau (sous le sommet)
    pad = [V((0.062 * sin(radians(d)) * 1.2, 0.015, 1.180 + 0.134 * cos(radians(d)))) for d in range(-40, 41, 10)]
    add_obj(f'AV_{tag}_bandpad', tube(pad, [(0.020, 0.0045)] * len(pad), hint=(0, 1, 0), n=10, pw=3.0), M['phone_pad'], coll, sub=(1, 1), **kw)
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
    add_obj(f'AV_{tag}_hood_back', hood, M['hoodie'], coll, sub=(1, 2), cloth=0.012, **kw)
    if face:
        build_face(coll, M, HM, tag)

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

def build_avatar(scene, head_yaw=-18.0):
    """Construit l'avatar ; retourne {'body','head','head_look','arm_frames'} (collections liées à scene.collection)."""
    M = make_materials()
    body = _coll(scene, 'AV_body'); head = _coll(scene, 'AV_head'); look = _coll(scene, 'AV_head_look')
    frames = [_coll(scene, f'AV_arm_{i}') for i in range(4)]
    build_body(body, M)
    build_head(head, M, yaw_deg=head_yaw, pitch_deg=2.0, face=False, tag='H')
    build_head(look, M, yaw_deg=LOOK_YAW, pitch_deg=3.0, roll_deg=-4.0, face=True, tag='L', lift=0.026)
    for i, c in enumerate(frames): build_forearm(c, M, side=1, frame=i)
    _ARM[:] = frames
    look.hide_render = True; look.hide_viewport = True
    show_arm_frame(scene, 0)
    return {'body': body, 'head': head, 'head_look': look, 'arm_frames': frames}
