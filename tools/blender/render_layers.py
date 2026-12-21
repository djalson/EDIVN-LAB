"""Rend les calques de l'écran d'entrée EDIVN (pièce + avatar), rogne, convertit en WebP, écrit manifest.json.

  python render_layers.py render  [--res 960] [--samples 32] [--tag draft] [--only bg,desk] [--force] [--outdir DIR]
  python render_layers.py post    [--tag draft] [--outdir DIR]      (recompose, vérifie, manifest : sans rerendre)
  python render_layers.py all     (render puis post)
  Final : python render_layers.py all --res 1920 --samples 112 --tag final --outdir ./out

Principe des calques (ordre de profondeur : bg < desk < body < head < arm < fg) :
 - les calques PLUS LOINTAINS que celui qu'on rend sont en holdout (ils peuvent l'occulter : alpha correct) ;
 - les calques PLUS PROCHES sont invisibles à la caméra mais présents pour la lumière (ombres, rebonds) :
   chaque calque est donc complet derrière les pièces mobiles (pas de trou en parallaxe), et l'éclairage est identique.
"""
import sys, os, json, time, math, shutil
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, numpy as np
from PIL import Image
from mathutils import Vector
import common, room

W, H = common.W, common.H
ORDER = ['bg', 'desk', 'body', 'head', 'arm', 'fg']
DEPTH = dict(bg=0.15, desk=0.45, body=0.55, head=0.55, arm=0.55, fg=1.1)
PAL = common.PALETTE


# ------------------------------------------------------------------ arguments
def parse():
    a = sys.argv[1:]
    if '--' in a: a = a[a.index('--') + 1:]
    d = dict(mode=a[0] if a else 'all', res=960, samples=32, tag='draft', only=None, force=False, outdir=None, avatar=True)
    i = 1
    while i < len(a):
        k = a[i]
        if k == '--res': d['res'] = int(a[i + 1]); i += 1
        elif k == '--samples': d['samples'] = int(a[i + 1]); i += 1
        elif k == '--tag': d['tag'] = a[i + 1]; i += 1
        elif k == '--only': d['only'] = a[i + 1].split(','); i += 1
        elif k == '--force': d['force'] = True
        elif k == '--outdir': d['outdir'] = a[i + 1]; i += 1
        elif k == '--noavatar': d['avatar'] = False
        i += 1
    d['outdir'] = d['outdir'] or os.path.join(HERE, 'work', d['tag'] + '_out')
    d['wdir'] = os.path.join(HERE, 'work', d['tag'])
    os.makedirs(d['outdir'], exist_ok=True); os.makedirs(d['wdir'], exist_ok=True)
    return d


# ------------------------------------------------------------------ scène
def find_lc(lc, coll):
    if lc.collection == coll: return lc
    for c in lc.children:
        r = find_lc(c, coll)
        if r: return r
    return None


class Scene:
    def __init__(self, A):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = self.sc = bpy.context.scene
        self.cam = common.setup_camera(sc); common.setup_world(sc); common.setup_cycles(sc, A['samples'])
        r = sc.render; r.resolution_x = A['res']; r.resolution_y = A['res'] * 9 // 16; r.resolution_percentage = 100
        r.film_transparent = True; r.dither_intensity = 1.0
        c = sc.cycles; c.max_bounces = 6; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transmission_bounces = 6; c.transparent_max_bounces = 12
        c.sample_clamp_indirect = 4.0; c.sample_clamp_direct = 0; c.caustics_reflective = False; c.caustics_refractive = False
        c.use_adaptive_sampling = True; c.adaptive_threshold = 0.01; c.denoising_use_gpu = False
        sc.view_layers[0].use_pass_combined = True
        self.scale = W / A['res']
        self.info = room.build_room(sc)
        cols = self.info['colls']
        self.groups = {'bg': [cols['bg']], 'desk': [cols['desk']], 'fg': [cols['fg']]}
        self.arms = []; self.av = None; self.look = None
        if A['avatar']:
            try:
                import avatar
                self.av = avatar.build_avatar(sc)
                self.groups['body'] = [self.av['body']]; self.groups['head'] = [self.av['head']]
                self.arms = list(self.av['arm_frames']); self.look = self.av.get('head_look')
                self.avatar_mod = avatar
            except ImportError:
                self.av = None
        if self.av is None:
            self.make_stub()
        self.groups['arm'] = [self.arms[0]]
        self.vl = sc.view_layers[0]
        self.lcs = {id(c): find_lc(self.vl.layer_collection, c) for g in self.groups.values() for c in g}
        for c in self.arms: self.lcs[id(c)] = find_lc(self.vl.layer_collection, c)

    def make_stub(self):
        """Mannequin minimal si avatar.py est absent (test de chaîne seulement)."""
        sc = self.sc
        def nc(n):
            c = bpy.data.collections.new(n); sc.collection.children.link(c); return c
        body, head = nc('STUB_body'), nc('STUB_head'); arms = [nc(f'STUB_arm{i}') for i in range(4)]
        M = self.info['M']
        room.ellipsoid(body, 'st_torso', (-0.55, 0.3, 0.95), (0.22, 0.14, 0.32), M['felt'])
        room.box(body, 'st_seat', (-0.55, 0.3, 0.45), (0.5, 0.5, 0.06), M['plastic'])
        room.ellipsoid(head, 'st_head', (-0.55, 0.3, 1.3), 0.12, M['felt'])
        for i, c in enumerate(arms): room.box(c, 'st_arm', (-0.28 + 0.003 * i, 0.55, 0.9), (0.06, 0.3, 0.06), M['felt'])
        self.groups['body'] = [body]; self.groups['head'] = [head]; self.arms = arms; self.av = dict(body=body, head=head, arm_frames=arms)

    # -------- états de visibilité
    def objs(self, coll): return list(coll.all_objects)

    def reset(self):
        for g in list(self.groups.values()) + [self.arms]:
            for c in g:
                lc = self.lcs.get(id(c))
                if lc: lc.holdout = False
                c.hide_render = False; c.hide_viewport = False
                for o in self.objs(c): o.visible_camera = not o.get("shadow_only")   # chat du bureau : seulement son ombre (room.py)
        if self.look is not None: self.look.hide_render = True; self.look.hide_viewport = True
        for k, c in enumerate(self.arms): c.hide_render = (k != 0)

    def configure(self, key, arm=0):
        self.reset()
        for k, c in enumerate(self.arms): c.hide_render = (k != arm)
        self.groups['arm'] = [self.arms[arm]]
        mine = ORDER.index(key)
        for g, colls in self.groups.items():
            gi = ORDER.index(g)
            if gi == mine: continue
            for c in colls:
                if gi < mine: self.lcs[id(c)].holdout = True
                else:
                    for o in self.objs(c): o.visible_camera = False
        self.sc.render.use_border = False
        self.cam.data.dof.use_dof = False

    def bbox_px(self, colls, pad=28):
        pts = []
        for c in colls:
            for o in self.objs(c):
                if o.type not in ('MESH', 'CURVE'): continue
                for k in range(8):
                    p = o.matrix_world @ Vector(o.bound_box[k])
                    pts.append(common.px(self.sc, self.cam, p))
        if not pts: return (0, 0, W, H)
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        return (max(0, min(xs) - pad), max(0, min(ys) - pad), min(W, max(xs) + pad), min(H, max(ys) + pad))

    def set_border(self, bb):
        r = self.sc.render; x0, y0, x1, y1 = bb
        r.use_border = True; r.use_crop_to_border = False
        r.border_min_x = x0 / W; r.border_max_x = x1 / W; r.border_min_y = 1 - y1 / H; r.border_max_y = 1 - y0 / H


def render_to(sc, path):
    sc.render.filepath = path
    t = time.time(); bpy.ops.render.render(write_still=True); return time.time() - t


# ------------------------------------------------------------------ rendu
LAYER_JOBS = [('bg', 'bg', 0), ('desk', 'desk', 0), ('body', 'body', 0), ('head', 'head', 0),
              ('arm_0', 'arm', 0), ('arm_1', 'arm', 1), ('arm_2', 'arm', 2), ('arm_3', 'arm', 3), ('fg', 'fg', 0)]


def do_render(A):
    S = Scene(A); sc = S.sc; times = {}
    jobs = [j for j in LAYER_JOBS if (not A['only'] or j[0] in A['only'] or (j[0].startswith('arm') and 'arm' in A['only']))]
    for name, key, arm in jobs:
        path = os.path.join(A['wdir'], f'L_{name}.png')
        if os.path.exists(path) and not A['force']:
            print('skip', name); continue
        S.configure(key, arm)
        if key == 'fg':
            d = S.cam.data.dof; d.use_dof = True; d.focus_distance = 4.2; d.aperture_fstop = 0.45
        elif key in ('head', 'arm', 'body', 'desk'):
            S.set_border(S.bbox_px(S.groups[key] if key != 'arm' else [S.arms[arm]]))
        times[name] = render_to(sc, path); print(f'{name}: {times[name]:.1f}s', flush=True)
    if not A['only'] or 'preview' in A['only']:
        path = os.path.join(A['wdir'], 'preview_full.png')
        if not os.path.exists(path) or A['force']:
            S.reset(); sc.render.use_border = False; S.cam.data.dof.use_dof = False
            sc.render.film_transparent = False
            for c in S.arms: c.hide_render = (c is not S.arms[0])
            times['preview'] = render_to(sc, path); print(f'preview: {times["preview"]:.1f}s', flush=True)
            sc.render.film_transparent = True
    # état complet pour le manifest (projection LED, etc.)
    S.reset()
    json.dump(times, open(os.path.join(A['wdir'], 'times.json'), 'w'))
    return S


# ------------------------------------------------------------------ post-traitement
def alpha_bbox(a, thr=2):
    m = a > thr
    if not m.any(): return None
    ys = np.where(m.any(1))[0]; xs = np.where(m.any(0))[0]
    return int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1


def to_webp(im, path, quality=80, aq=90):
    im.save(path, 'WEBP', quality=quality, alpha_quality=aq, method=6, exact=False)
    return os.path.getsize(path)


def post(A, S=None):
    wd, od, sc_ = A['wdir'], A['outdir'], W / A['res']
    own = S is not None
    if S is None:
        S = Scene(A)
    sc, cam = S.sc, S.cam
    S.reset(); sc.render.use_border = False
    sizes = {}; layers = []; rng = np.random.default_rng(5)
    imgs = {}
    for name, _, _ in LAYER_JOBS + [('fg', 'fg', 0)]:
        pass
    arm_names = [f'arm_{i}' for i in range(4)]
    # ---- chargement
    raw = {}
    for name, _, _ in LAYER_JOBS:
        p = os.path.join(wd, f'L_{name}.png')
        if os.path.exists(p): raw[name] = Image.open(p).convert('RGBA')
    res = raw['bg'].size
    # ---- bg : opaque + dither 1 niveau
    arr = np.asarray(raw['bg']).astype(np.int16)
    arr[..., 3] = 255
    noise = rng.integers(-1, 2, size=arr.shape[:2])[..., None]
    arr[..., :3] = np.clip(arr[..., :3] + noise, 0, 255)
    raw['bg'] = Image.fromarray(arr.astype(np.uint8), 'RGBA')
    # ---- bbox des calques ; avant-bras : boîte commune
    bbs = {}
    for n, im in raw.items():
        if n == 'bg': bbs[n] = (0, 0, res[0], res[1]); continue
        bbs[n] = alpha_bbox(np.asarray(im)[..., 3])
    arms_present = [n for n in arm_names if n in raw]
    if arms_present:
        bbs_arm = [bbs[n] for n in arms_present if bbs[n]]
        u = (min(b[0] for b in bbs_arm), min(b[1] for b in bbs_arm), max(b[2] for b in bbs_arm), max(b[3] for b in bbs_arm))
        for n in arms_present: bbs[n] = u
    # ---- écriture WebP
    for n, im in raw.items():
        bb = bbs[n]
        if bb is None: continue
        crop = im.crop(bb)
        if n == 'bg': crop = crop.convert('RGB')
        fn = f'{n.replace("arm_", "avatar_arm_")}.webp' if n.startswith('arm_') else {'body': 'avatar_body.webp', 'head': 'avatar_head.webp'}.get(n, f'{n}.webp')
        sizes[fn] = to_webp(crop, os.path.join(od, fn), 78 if n == 'bg' else 80, 90)
        raw[n] = (im, bb, fn)
    total = sum(sizes.values())
    # ---- preview
    prev = os.path.join(wd, 'preview_full.png')
    if os.path.exists(prev):
        shutil.copy(prev, os.path.join(od, 'preview_full.png'))
    # ---- recomposition + contrôles (depuis les WebP relus)
    def load_layer(n):
        im, bb, fn = raw[n]; w = Image.open(os.path.join(od, fn)).convert('RGBA')
        full = Image.new('RGBA', res, (0, 0, 0, 0)); full.paste(w, (bb[0], bb[1])); return full, bb
    def composite(order, shift=None):
        shift = shift or {}
        base = Image.new('RGBA', res, (0, 0, 0, 255))
        for n in order:
            if n not in raw: continue
            full, bb = load_layer(n)
            if n in shift:
                dx, dy = shift[n]; f2 = Image.new('RGBA', res, (0, 0, 0, 0)); f2.paste(full, (dx, dy)); full = f2
            base = Image.alpha_composite(base, full)
        return base
    report = {}
    order = ['bg', 'desk', 'body', 'head', 'arm_0', 'fg']
    comp = composite(order); comp.convert('RGB').save(os.path.join(wd, 'composite.png'))
    if os.path.exists(prev):
        pv = np.asarray(Image.open(prev).convert('RGB')).astype(np.int16)
        cv = np.asarray(comp.convert('RGB')).astype(np.int16)
        # fg est flou avec profondeur de champ : le rendu complet n'a pas de DOF, on compare sans fg pour le diagnostic
        comp_nofg = np.asarray(composite(order[:-1]).convert('RGB')).astype(np.int16)
        d = np.abs(pv - comp_nofg).max(2)
        # on ignore la zone du fg (alpha fg > 0) car il n'est pas dans le rendu complet « sans DOF » identique
        fgA = np.asarray(load_layer('fg')[0])[..., 3] > 0 if 'fg' in raw else np.zeros(d.shape, bool)
        dm = np.where(fgA, 0, d)
        report['diff_mean'] = float(dm.mean()); report['diff_p999'] = float(np.percentile(dm, 99.9)); report['diff_gt40_px'] = int((dm > 40).sum())
        Image.fromarray(np.clip(dm * 4, 0, 255).astype(np.uint8)).save(os.path.join(wd, 'diff.png'))
        # halos : pixels de bord des calques d'avatar nettement plus clairs que le rendu complet
        edge = np.zeros(d.shape, bool)
        for n in ('body', 'head', 'arm_0', 'desk'):
            if n in raw:
                a = np.asarray(load_layer(n)[0])[..., 3]
                semi = (a > 8) & (a < 247)
                edge |= semi
        lum_c = comp_nofg.mean(2); lum_p = pv.mean(2)
        halo = edge & ((lum_c - lum_p) > 25)
        report['halo_px'] = int(halo.sum()); report['edge_px'] = int(edge.sum())
    # ---- tests de décalage : tête 3 px, avant-bras 6 px
    holes = {}
    def alpha_of(n): return np.asarray(load_layer(n)[0])[..., 3].astype(np.float32) / 255
    if 'head' in raw and 'body' in raw:
        ha = alpha_of('head'); ba = alpha_of('body'); da = alpha_of('desk')
        under = np.maximum(ba, da)
        worst = 0; worst_all = 0
        yy = np.where((ha > 0.5).any(1))[0]; jonc = np.zeros(ha.shape, bool); jonc[yy[0] + int((yy[-1] - yy[0]) * 0.62): yy[-1] + 1, :] = True
        s3 = max(1, round(3 * res[0] / W)); s2 = max(1, round(2 * res[0] / W))
        for dx, dy in [(s3, 0), (-s3, 0), (0, s3), (0, -s3), (s2, s2), (-s2, -s2), (-s2, s2), (s2, -s2)]:
            sh = np.roll(np.roll(ha, dy, 0), dx, 1)
            uncovered = (ha > 0.9) & (sh < 0.5)        # pixels que la tête quitte
            bad = uncovered & (ba < 0.9) & jonc         # dans la zone de jonction cou/capuche (tiers bas), non recouverts par le corps
            worst = max(worst, int(bad.sum())); worst_all = max(worst_all, int((uncovered & (ba < 0.9)).sum()))
        holes['head_3px_worst_hole_px'] = worst; holes['head_3px_uncovered_incl_outline_px'] = worst_all
        # rotation ±3° autour du pivot : on approxime par 3 px de translation (hauteur de tête ~ 150 px)
    if arms_present and 'body' in raw:
        aa = alpha_of('arm_0'); ba = alpha_of('body'); da = alpha_of('desk')
        worst = 0
        s6 = max(1, round(6 * res[0] / W))
        for dx, dy in [(s6, 0), (-s6, 0), (0, s6), (0, -s6)]:
            sh = np.roll(np.roll(aa, dy, 0), dx, 1)
            uncovered = (aa > 0.9) & (sh < 0.5)
            bad = uncovered & (ba < 0.9) & (da < 0.9)
            worst = max(worst, int(bad.sum()))
        holes['arm_6px_worst_hole_px'] = worst
    report['holes'] = holes
    # compositions décalées (images de contrôle)
    sh = composite(order, shift={'head': (max(1, round(3 * res[0] / W)), 0), 'arm_0': (max(1, round(6 * res[0] / W)), 0)}); sh.convert('RGB').save(os.path.join(wd, 'composite_shifted.png'))
    # ---- manifest
    man = build_manifest(S, A, raw, bbs, res, sizes)
    json.dump(man, open(os.path.join(od, 'manifest.json'), 'w'), indent=1)
    report['bytes'] = sizes; report['total_bytes'] = total
    json.dump(report, open(os.path.join(wd, 'report.json'), 'w'), indent=1)
    print(json.dumps(report, indent=1))
    print('TOTAL', round(total / 1e6, 3), 'Mo')


def ray_visible(S, p, skip=('glass',)):
    """Le point p est-il visible depuis la caméra (la vitre est ignorée) ?"""
    dg = bpy.context.evaluated_depsgraph_get(); o = Vector(S.cam.location); tgt = Vector(p); d = (tgt - o); L = d.length; d.normalize()
    cur = o
    for _ in range(8):
        ok, loc, nrm, idx, ob, mw = S.sc.ray_cast(dg, cur, d, distance=L - (cur - o).length)
        if not ok: return True
        if (loc - o).length >= L - 0.03: return True
        if ob.name.startswith(skip) or ob.name.startswith('lamp_beam'): cur = loc + d * 0.002; continue
        return False
    return False


def build_manifest(S, A, raw, bbs, res, sizes):
    sc, cam = S.sc, S.cam; k = W / res[0]
    S.reset()
    bpy.context.view_layer.update()
    layers = []
    def entry(id_, fn, bb, depth):
        return dict(id=id_, file=fn, x=round(bb[0] * k), y=round(bb[1] * k), w=round((bb[2] - bb[0]) * k), h=round((bb[3] - bb[1]) * k), depth=depth)
    for n, key in [('bg', 'bg'), ('desk', 'desk'), ('body', 'avatar_body'), ('head', 'avatar_head'), ('fg', 'fg')]:
        if n in raw: layers.append(entry(key, raw[n][2], bbs[n], DEPTH[n]))
    if 'arm_0' in raw:
        for i in range(4): layers.append(entry(f'avatar_arm_{i}', raw[f'arm_{i}'][2], bbs[f'arm_{i}'], 0.55))
    if S.look is not None and 'head_look' in raw:
        layers.append(entry('avatar_head_look', raw['head_look'][2], bbs['head_look'], 0.55))
    # pivots avatar
    try:
        piv = S.avatar_mod.PIVOTS; neck = common.px(sc, cam, piv['neck']); waist = common.px(sc, cam, piv['waist'])
    except Exception:
        b = bbs['head']; neck = [(b[0] + b[2]) / 2 * k, b[3] * k]; bb = bbs['body']; waist = [(bb[0] + bb[2]) / 2 * k, (bb[1] + bb[3]) / 2 * k]
    arm = None
    if 'arm_0' in raw:
        b = bbs['arm_0']
        arm = dict(frames=[raw[f'arm_{i}'][2] for i in range(4)], x=round(b[0] * k), y=round(b[1] * k), w=round((b[2] - b[0]) * k), h=round((b[3] - b[1]) * k), fps=6)
    avatar = dict(head=dict(layer='avatar_head', pivot=[round(v, 1) for v in neck], rot_deg=3.0, period_s=7),
                  arm=arm, breathe=dict(layers=['avatar_body', 'avatar_head'], pivot=[round(v, 1) for v in waist], scale=0.006, period_s=4.5))
    if 'head_look' in raw: avatar['head_look'] = dict(layer='avatar_head_look', pivot=[round(v, 1) for v in neck])
    # écrans
    screens = []
    for nm, id_, asp in [('SCREEN_MAIN', 'main', [16, 9]), ('SCREEN_SIDE', 'side', [4, 3])]:
        q = common.quad_px(sc, cam, bpy.data.objects[nm]); screens.append(dict(id=id_, quad=q, aspect=asp))
    # LED
    leds = []; rng = np.random.default_rng(9)
    cand = list(S.info.get('leds_all', [])) + list(S.info.get('switch_leds', []))
    hexc = dict(cyan=PAL['cyan'], violet=PAL['violet'], amber=PAL['amber'], green=PAL['green'], red=PAL['red'], pink=PAL['pink'])
    for L in cand:
        if not L.get('blink', True): continue
        p = L['p']; x, y = common.px(sc, cam, p)
        if not (4 < x < W - 4 and 4 < y < H - 4): continue
        if not ray_visible(S, p): continue
        leds.append(dict(x=x, y=y, color=hexc[L['c']], period_s=round(float(rng.uniform(1.2, 3.2)), 2), phase=round(float(rng.random()), 2), r=2.5))
    leds = sorted(leds, key=lambda e: (e['y'], e['x']))
    if len(leds) > 36:
        idx = np.linspace(0, len(leds) - 1, 36).astype(int); leds = [leds[i] for i in idx]
    steam = dict(zip(('x', 'y'), common.px(sc, cam, S.info['steam'])))
    # crops
    bb = [bbs[n] for n in ('body', 'head') if n in bbs and bbs[n]]
    ax0 = min(b[0] for b in bb) * k; ax1 = max(b[2] for b in bb) * k; ay0 = min(b[1] for b in bb) * k
    q = screens[0]['quad']; sx0 = min(p[0] for p in q); sx1 = max(p[0] for p in q); sy0 = min(p[1] for p in q); sy1 = max(p[1] for p in q)
    mh = H; mw = round(mh * 3 / 4)
    mx = max(0, min(W - mw, round((ax0 + sx1) / 2 - mw * 0.52)))
    my = 0
    bw = W; bh = round(bw / 5)
    cy = (min(ay0, sy0) + max(sy1, ay0 + 360)) / 2
    by = max(0, min(H - bh, round(cy - bh / 2)))
    crops = dict(mobile=dict(x=mx, y=my, w=mw, h=mh), banner=dict(x=0, y=by, w=bw, h=bh))
    return dict(frame=dict(w=W, h=H), layers=layers, avatar=avatar, screens=screens, leds=leds,
                steam=dict(x=round(steam['x'], 1), y=round(steam['y'], 1)), crops=crops)


if __name__ == '__main__':
    A = parse()
    if A['mode'] in ('render', 'all'):
        S = do_render(A)
        if A['mode'] == 'all': post(A, S)
    elif A['mode'] == 'post':
        post(A)
