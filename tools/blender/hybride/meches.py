"""Coiffures en vraies mèches (Queue, Carré, Long, Chignon) : modèle original, sans pack extérieur.

  python meches.py [queue carre long chignon] [--colors brun,noir] [--samples 64] [--raw dossier]   puis   python meches.py post [--raw dossier]

Chaque mèche est une courbe 3D (Cycles) posée sur un crâne calé sur l'image « rasé » du dossier assets/entry/av : même caméra, mêmes lumières.
`post` compose : tête rasée du teint voulu, cheveux, puis casque par-dessus (coque droite et arceau repris de l'image d'origine).
"""
import sys, os, math, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..'))
import numpy as np
AVD = os.path.join(HERE, '..', '..', '..', 'assets', 'entry', 'av')
MAN = os.path.join(HERE, '..', '..', '..', 'assets', 'entry', 'manifest.json')
COL = dict(noir='#2b2433', brun='#6d4b3a', blond='#d9ad80', roux='#b04f26', gris='#b3afc6')
BOX = dict(x=404, y=422, w=209, h=236)          # boîte de la tête, agrandie vers le bas et la gauche : cheveux longs et queue tombent sur la capuche
OLD = dict(x=434, y=422, w=179, h=146)          # boîte des images d'origine
FIT = (-21.5065, -0.6245, 1.136, 0.0328, -0.0041, 0.0009, 0.9449)   # lacet, tangage, roulis, décalage, échelle : crâne calé sur le casque de l'image
SK = np.array([0.080, 0.097, 0.101])            # demi-axes du crâne (x droite, y devant, z haut)
RNG = np.random.default_rng(7)
sm = lambda t: (lambda x: x * x * (3 - 2 * x))(np.clip(t, 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def scalp_dirs(n):
    """Directions régulières (spirale de Fibonacci) sur le cuir chevelu : dessus et arrière du crâne, sans le visage."""
    i = np.arange(n * 3) + 0.5; z = 1 - 2 * i / (n * 3); a = math.pi * (1 + 5 ** .5) * i
    d = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
    low = np.where(d[:, 1] < 0, -0.60, -0.60 + 1.15 * sm((d[:, 1] + 0.05) / 0.75))       # ligne de naissance : nuque basse, front haut
    return d[d[:, 2] > low]


def clump(P, key, amount):
    """Rapproche les pointes d'une même mèche de leur centre : la chevelure se lit en mèches, pas en brouillard."""
    T = np.linspace(0, 1, P.shape[1])[None, :, None]
    for k in np.unique(key):
        s = key == k; c = P[s].mean(0, keepdims=True); P[s] = P[s] + (c - P[s]) * (amount * T ** 1.3)
    return P


def fall(d, length, flare, tuck, N=26, vol=0.012, wave=0.0, back=0.0, jag=0.05, round_=0.0):
    """Cheveux lâchés depuis la raie : la mèche suit le crâne, puis tombe. Profil : rayon selon la hauteur."""
    n = len(d); az = np.arctan2(d[:, 1], d[:, 0]); lay = RNG.random(n)
    # la raie : les racines partent du sommet, chaque mèche descend dans son azimut
    el0 = np.arcsin(np.clip(d[:, 2], -1, 1)); T = np.linspace(0, 1, N); out = np.zeros((n, N, 3))
    zend = length * (1 + jag * (RNG.random(n) - .5)) + round_ * (1 - np.clip(-np.sin(az), 0, 1)) + abs(length) * 0.10 * RNG.random(n) ** 6 * (jag > .06)     # pointes inégales, arrondi vers les côtés
    s0 = np.sin(el0) * SK[2]
    for j, t in enumerate(T):
        z = s0 + (zend - s0) * t ** 0.92
        zz = np.clip(z / SK[2], -1, 1); r = np.where(z > 0, np.sqrt(np.maximum(0, 1 - zz * zz)), 1.0)        # sous l'équateur : tombé droit
        below = sm(-z / 0.06)
        v = vol * (0.45 + 0.9 * lay) * (0.55 + 0.45 * sm(t * 4)) + flare * sm(-z / 0.10) - tuck * sm((z - zend - 0.030) / -0.030)
        x = (SK[0] * r + v) * np.cos(az); y = (SK[1] * r + v) * np.sin(az)
        z2 = z + (vol * (0.45 + 0.9 * lay)) * np.sqrt(np.maximum(0, 1 - r * r))
        y = y - back * sm(-(z + 0.05) / 0.16) * (np.sin(az) < 0.35)
        if wave: ph = az * 3.0; x = x + wave * below * np.sin(z / 0.021 + ph); y = y + wave * .7 * below * np.cos(z / 0.024 + ph)
        out[:, j] = np.stack([x, y, z2], 1)
    return out, az


def gather(d, G, N=20, vol=0.0065):
    """Cheveux tirés : du cuir chevelu au point d'attache G (direction), en glissant sur le crâne."""
    G = unit(np.array(G, float)); T = np.linspace(0, 1, N); n = len(d); lay = RNG.random(n); out = np.zeros((n, N, 3))
    ang = np.arccos(np.clip(d @ G, -1, 1))
    for j, t in enumerate(T):
        s = np.sin(ang)[:, None] + 1e-6; p = (np.sin((1 - t) * ang)[:, None] * d + np.sin(t * ang)[:, None] * G) / s; p = unit(p)
        out[:, j] = p * SK + p * (vol * (0.35 + lay * 0.75) * (0.4 + 0.6 * sm(t * 3)))[:, None]
    return out, np.arctan2(*(d - (d @ G)[:, None] * G)[:, [0, 2]].T)


def spline(K, N):
    K = np.array(K, float); t = np.linspace(0, len(K) - 1, N); out = []
    for u in t:
        i = min(int(u), len(K) - 2); f = u - i; p0 = K[max(i - 1, 0)]; p1 = K[i]; p2 = K[i + 1]; p3 = K[min(i + 2, len(K) - 1)]
        out.append(.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f ** 3))
    return np.array(out)


def rope(K, R, n, N=34, locks=9, twist=0.35, frizz=0.0):
    """Faisceau de mèches autour d'un axe K, d'épaisseur R(t) : la queue."""
    C = spline(K, N); T = np.linspace(0, 1, N); tg = unit(np.gradient(C, axis=0)); X = np.array([1.0, 0, 0])
    A = unit(X - (tg @ X)[:, None] * tg); B = np.cross(tg, A); a = RNG.random(n) * 2 * math.pi; rr = np.sqrt(RNG.random(n)); end = 1 - 0.16 * RNG.random(n) ** 2
    out = np.zeros((n, N, 3)); lk = (a / (2 * math.pi) * locks).astype(int)
    for j in range(N):
        tt = T[j] * end; f = tt * (N - 1); i = np.minimum(f.astype(int), N - 2); w = (f - i)[:, None]
        c = C[i] * (1 - w) + C[i + 1] * w; Aj = A[i]; Bj = B[i]; r = np.interp(tt, np.linspace(0, 1, len(R)), R) * rr; an = a + twist * tt * 2 * math.pi
        out[:, j] = c + Aj * (r * np.cos(an))[:, None] + Bj * (r * np.sin(an) * 0.86)[:, None]
    return out, lk


def bun(center, axis, n, R=0.034, r=0.0165, N=44):
    """Chignon : une torsade enroulée sur elle-même (anneau épais, mèches en spirale), pointes rentrées."""
    ax = unit(np.array(axis, float)); X = unit(np.cross(ax, [1.0, 0.2, 0.1])); Y = np.cross(ax, X); out = np.zeros((n, N, 3)); a0 = RNG.random(n) * 2 * math.pi; b0 = RNG.random(n) * 2 * math.pi; q = 0.80 + 0.20 * RNG.random(n)
    for j, t in enumerate(np.linspace(0, 1, N)):
        a = a0 + t * 2.6; b = b0 + t * 5.2; rad = R * 0.62 + r * q * np.cos(b); h = r * 1.35 * q * np.sin(b)
        out[:, j] = np.array(center) + X * (rad * np.cos(a))[:, None] + Y * (rad * np.sin(a))[:, None] + ax * (h + 0.012)[:, None]
    return out, (b0 / (2 * math.pi) * 7).astype(int)


def build(style):
    """-> liste de (points [n, N, 3], rayon en m), élastique éventuel"""
    d = scalp_dirs(5200); J = lambda P, e: P + RNG.normal(0, e, (len(P), 1, 3))
    if style == 'carre':
        P, az = fall(d, -0.094, 0.009, 0.022, vol=0.013, wave=0.0012, round_=-0.007); key = (az * 9 + RNG.normal(0, .35, len(az))).astype(int); P = clump(P, key, 0.14); return [(J(P, .0009), .00095)], None
    if style == 'long':
        P, az = fall(d, -0.218, 0.014, 0.010, N=34, vol=0.014, wave=0.0050, back=0.062, jag=0.16, round_=0.030); keep = ~((np.sin(az) > 0.30)); q, a2 = fall(d[~keep], -0.10, 0.008, 0.012, vol=0.012)
        ak = az[keep]; P = clump(P[keep], (ak * 7 + RNG.normal(0, .40, len(ak))).astype(int), 0.24); return [(J(P, .0011), .00095), (J(q, .0008), .00095)], None
    G = (0, -0.80, 0.62) if style == 'queue' else (0, -0.72, 0.80)
    P, az = gather(d, G); P = clump(P, (az * 8).astype(int), 0.25); g = unit(np.array(G)); tie = g * SK + g * 0.007; L = [(J(P, .0004), .0010)]
    if style == 'queue':
        K = [tie - g * .010, tie + np.array([0, -.022, .010]), tie + np.array([0, -.052, -.008]), tie + np.array([.004, -.070, -.060]), tie + np.array([.006, -.072, -.125]), tie + np.array([.004, -.060, -.185]), tie + np.array([0, -.046, -.225])]
        Q, lk = rope(K, [.012, .0175, .030, .037, .035, .027, .009], 3000); L.append((clump(Q, lk, 0.24), .00105)); return L, (tie + np.array([0, -.009, .004]), unit(np.array([0, -.022, .012])), .0150)
    B, lk = bun(tie + g * .006, g, 3000, R=0.043, r=0.0205); L.append((clump(B, lk, 0.22), .0010)); return L, None


# ---------------------------------------------------------------- Blender
def scene(samples):
    global bpy, V, Matrix
    import bpy; from mathutils import Vector as V, Matrix
    import common, room, avatar as A
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    common.setup_camera(sc); common.setup_world(sc); common.setup_cycles(sc, samples); room.build_room(sc)
    r = sc.render; r.resolution_x = 3840; r.resolution_y = 2160; r.resolution_percentage = 100; r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
    c = sc.cycles; c.max_bounces = 6; c.sample_clamp_indirect = 4.0; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.015
    for o in sc.objects:
        if o.type == 'MESH': o.visible_camera = False                    # la pièce éclaire et se reflète, elle n'est pas vue
    y, p, q, tx, ty, tz, k = FIT; rad = math.radians
    M = A.ROOT @ Matrix.Translation(A.HEAD_C + V((tx, ty, tz))) @ Matrix.Rotation(rad(y), 4, 'Z') @ Matrix.Rotation(rad(p), 4, 'X') @ Matrix.Rotation(rad(q), 4, 'Y') @ Matrix.Scale(k, 4)
    coll = bpy.data.collections.new('MECHES'); sc.collection.children.link(coll)
    A.add_fill_lights(sc, coll)
    d = bpy.data.lights.new('AV_rim', 'AREA'); d.shape = 'RECTANGLE'; d.size = 0.9; d.size_y = 0.6; d.energy = 46.0; d.color = (0.55, 0.62, 1.0); o = bpy.data.objects.new('AV_rim', d); sc.collection.objects.link(o)
    o.location = A.ROOT @ V((0.45, 0.95, 1.75)); o.rotation_euler = (A.ROOT @ V((0.0, 0.0, 1.2)) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.light_linking.receiver_collection = coll
    # caches : le crâne, le cou et la coque gauche découpent les mèches qui passent derrière
    hold = bpy.data.materials.new('cache'); hold.use_nodes = True
    def solid(vf, name):
        me = bpy.data.meshes.new(name); me.from_pydata([M @ V(v) for v in vf[0]], [], vf[1]); ob = bpy.data.objects.new(name, me); me.materials.append(hold); sc.collection.objects.link(ob); ob.is_holdout = True; return ob
    solid(A.ellipsoid(V((0, 0, 0)), tuple(SK * 0.985), seg=40, rings=26), 'crane')
    solid(A.tube([V((0, -.012, -.05)), V((0, -.020, -.15))], [(.046, .050), (.050, .056)], n=20), 'cou')
    solid(A.tube([V((-x, -.010, 0)) for x in (.078, .086, .124, .136)], [(.040, .048), (.050, .059), (.056, .066), (.052, .062)], hint=(0, 1, 0), n=28, pw=2.4), 'coque')
    return sc, M, coll, common


def material(color, common):
    m = bpy.data.materials.new('meche'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; L = nt.links; b = n['Principled BSDF']
    c = common.srgb(COL[color]); hi = n.new('ShaderNodeHairInfo'); mr = n.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.62; mr.inputs['To Max'].default_value = 1.22; L.new(hi.outputs['Random'], mr.inputs['Value'])
    tr = n.new('ShaderNodeMapRange'); tr.inputs['To Min'].default_value = 0.62; tr.inputs['To Max'].default_value = 1.12; L.new(hi.outputs['Intercept'], tr.inputs['Value'])      # racines plus sombres que les pointes
    mu = n.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L.new(mr.outputs['Result'], mu.inputs[0]); L.new(tr.outputs['Result'], mu.inputs[1])
    vm = n.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; vm.inputs[0].default_value = c[:3]; L.new(mu.outputs[0], vm.inputs['Scale']); L.new(vm.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.46; b.inputs['Specular IOR Level'].default_value = 0.35; return m


def strands(sc, M, coll, P, rad, mat):
    n, N = P.shape[:2]; hc = bpy.data.hair_curves.new('m'); hc.add_curves([N] * n); R4 = np.array(M); W = P.reshape(-1, 3) @ R4[:3, :3].T + R4[:3, 3]
    hc.position_data.foreach_set('vector', W.astype(np.float32).ravel()); t = np.tile(np.linspace(0, 1, N), n); rr = rad * np.repeat(0.75 + 0.5 * RNG.random(n), N) * np.where(t > .8, 1 - .75 * (t - .8) / .2, 1)
    at = hc.attributes.get('radius') or hc.attributes.new('radius', 'FLOAT', 'POINT'); at.data.foreach_set('value', rr.astype(np.float32)); hc.materials.append(mat); o = bpy.data.objects.new('m', hc); coll.objects.link(o); return o


def render(styles, colors, samples, raw):
    sc, M, coll, common = scene(samples); import avatar as A; os.makedirs(raw, exist_ok=True); r = sc.render; W, H = 1920, 1080
    r.use_border = True; r.use_crop_to_border = True; r.border_min_x = BOX['x'] / W; r.border_max_x = (BOX['x'] + BOX['w']) / W; r.border_min_y = 1 - (BOX['y'] + BOX['h']) / H; r.border_max_y = 1 - BOX['y'] / H
    for st in styles:
        global RNG; RNG = np.random.default_rng(7); L, tie = build(st)
        for c in colors:
            RNG = np.random.default_rng(11); mat = material(c, common); obs = [strands(sc, M, coll, P, rd, mat) for P, rd in L]
            if tie:
                ce, ax, rt = tie; tm = common.mat('elastique', '#1fc3df', 0.45); vf = A.tube([V(ce - ax * .0045), V(ce + ax * .0045)], [(rt, rt)] * 2, n=20); me = bpy.data.meshes.new('e'); me.from_pydata([M @ V(v) for v in vf[0]], [], vf[1]); me.materials.append(tm); eo = bpy.data.objects.new('e', me); coll.objects.link(eo); obs.append(eo); [setattr(f, 'use_smooth', True) for f in me.polygons]
            r.filepath = os.path.join(raw, f'{st}-{c}.png'); bpy.ops.render.render(write_still=True); print('rendu', st, c, flush=True)
            for o in obs: bpy.data.objects.remove(o, do_unlink=True)


# ---------------------------------------------------------------- composition
def headset_mask():
    """Coque droite et arceau (à redessiner par-dessus les cheveux), tracés sur l'image « rasé », en pixels ×5 de l'ancienne boîte."""
    from PIL import Image, ImageDraw, ImageFilter
    im = Image.new('L', (OLD['w'] * 5, OLD['h'] * 5), 0); d = ImageDraw.Draw(im)
    d.polygon([(290, 300), (330, 215), (300, 140), (400, 20), (520, 10), (620, 90), (640, 330), (545, 345), (540, 195), (480, 190), (400, 205), (340, 235)], fill=255)
    d.ellipse((505, 303, 797, 683), fill=255); d.ellipse((466, 322, 740, 660), fill=255); return im.filter(ImageFilter.GaussianBlur(2)).resize((OLD['w'], OLD['h']), Image.LANCZOS)


def layer(hair_png):
    """Calque à poser sur la tête rasée : ombre sur la capuche, cheveux, puis arceau et coque droite du casque."""
    from PIL import Image, ImageChops, ImageFilter
    o = (OLD['x'] - BOX['x'], OLD['y'] - BOX['y']); src = Image.open(os.path.join(AVD, 'head_rase_s2.webp')).convert('RGBA'); out = Image.new('RGBA', (BOX['w'], BOX['h']))
    hair = Image.open(hair_png).convert('RGBA').resize(out.size, Image.LANCZOS); y0 = 134
    sh = np.asarray(ImageChops.offset(hair.split()[3], 4, 3).filter(ImageFilter.GaussianBlur(5))).astype(float); sh[:y0] = 0; sh[y0:y0 + 12] *= np.linspace(0, 1, 12)[:, None]; sh[:, :4] = 0; sh[-40:] *= np.linspace(1, 0, 40)[:, None]   # sous le cou seulement
    dark = Image.new('RGBA', out.size, (22, 14, 58, 0)); dark.putalpha(Image.fromarray((sh * 0.42).astype('uint8'))); out.alpha_composite(dark); out.alpha_composite(hair)
    top = src.copy(); top.putalpha(ImageChops.multiply(src.split()[3], headset_mask())); out.alpha_composite(top, o); return out


def soften(im, k=.62, r=2.2):
    """Grain des mèches adouci (l'avatar est lisse) : chaque point est rapproché de la moyenne de ses voisins, sans déborder du contour ni toucher à la transparence."""
    import numpy as np
    from PIL import Image, ImageFilter
    a = np.asarray(im.convert('RGBA')).astype('f4') / 255; al = a[..., 3:]; blur = lambda x: np.asarray(Image.fromarray((x * 255).round().astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype('f4') / 255
    b = blur(np.clip(a[..., :3] * al, 0, 1)) / np.maximum(blur(al[..., 0])[..., None], .02)
    lum = lambda x: x @ np.array([.3, .59, .11], 'f4'); d = (lum(a[..., :3]) - lum(b))[..., None]
    # seuls les creux sombres entre les mèches s'effacent presque ; les reflets clairs restent davantage
    w = np.where(d < 0, k, k * .55); a[..., :3] = a[..., :3] * (1 - w) + b * w
    return Image.fromarray((np.clip(a, 0, 1) * 255).round().astype('u1'))


def compose(hair_png, skin):
    """Aperçu : tête rasée du teint voulu + calque de cheveux."""
    from PIL import Image
    base = Image.new('RGBA', (BOX['w'], BOX['h'])); base.paste(Image.open(os.path.join(AVD, f'head_rase_{skin}.webp')).convert('RGBA'), (OLD['x'] - BOX['x'], OLD['y'] - BOX['y'])); base.alpha_composite(soften(layer(hair_png))); return base


def post(styles, raw):
    """assets/entry/av/cheveux_<coiffure>-<couleur>.webp + manifeste (boîte et liste des coiffures en calque séparé)."""
    tot = 0
    for st in styles:
        for c in COL:
            p = os.path.join(AVD, f'cheveux_{st}-{c}.webp'); soften(layer(os.path.join(raw, f'{st}-{c}.png'))).save(p, 'WEBP', quality=80, alpha_quality=90, method=6); tot += os.path.getsize(p)
    m = json.load(open(MAN, encoding='utf-8')); m['av_boxes']['cheveux'] = BOX; m['av_files']['cheveux'] = 'av/cheveux_{hair}.webp'; m['looks']['hair_layer'] = styles
    json.dump(m, open(MAN, 'w', encoding='utf-8'), indent=1, ensure_ascii=False); print('cheveux :', len(styles) * len(COL), 'fichiers,', tot // 1024, 'Kio')


if __name__ == '__main__':
    a = sys.argv[1:]; opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    raw = opt('--raw', os.path.join(HERE, 'work', 'meches')); st = [x for x in a if x in ('queue', 'carre', 'long', 'chignon')] or ['queue', 'carre', 'long', 'chignon']
    render(st, opt('--colors', ','.join(COL)).split(','), int(opt('--samples', '64')), raw) if 'post' not in a else post(st, raw)
