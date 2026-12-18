"""Variantes d'avatar de l'écran d'entrée EDIVN (SPEC_V3.md) : UN chargement de scène (pièce + avatar), une boucle sur les looks.

  python render_variants.py preview --looks creme/s2/court-brun,violet/s1/boucle-noir [--res 960] [--samples 24] [--out work/v3/prev] [--fill 1.0]
  python render_variants.py boxes   [--res 1920 --samples 48]   (rend l'union des variantes pour fixer les boîtes de rognage : écrit work/v3/boxes.json)
  python render_variants.py all     [--res 1920 --samples 48]   (rend tout en PNG dans work/v3/raw, puis rogne, convertit, écrit out_v3/ et le manifeste EN DERNIER)
  python render_variants.py post                                (sans rerendre : depuis work/v3/raw)

Calques (même logique que render_layers.py) : bg et desk sont en holdout, le calque rendu est le seul visible à la caméra ;
les calques plus proches sont invisibles à la caméra mais présents pour la lumière (ombres/rebonds identiques d'une variante à l'autre).
  body_<hoodie>            : 6      (chaise, torse, jambes, bras gauche, col ; sans tête ni avant-bras droit)
  head_<hair>_<skin>       : 11 x 5 (tête, casque, cheveux, capuche arrière)
  arm_<hoodie>_<skin>_<i>  : 6 x 5 x 4 (avant-bras et main droits, 4 poses)
Boîtes de rognage FIXES par type de calque (union de toutes les variantes) -> manifest.av_boxes.
"""
import sys, os, json, time, math, shutil, itertools
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
from PIL import Image
import bpy
import common

W, H = common.W, common.H
WORK = os.path.join(HERE, 'work', 'v3')
RAW = os.path.join(WORK, 'raw')
OUT = os.path.join(HERE, 'out_v3')
AV = os.path.join(OUT, 'av')
V2 = os.path.join(HERE, 'out_v2')


def parse():
    a = sys.argv[1:]
    if '--' in a: a = a[a.index('--') + 1:]
    d = dict(mode=a[0] if a else 'preview', res=960, samples=24, out=os.path.join(WORK, 'prev'), looks=['creme/s2/court-brun'],
             fill=1.0, crop='av', only=None, force=False, q_body=80, q_head=80, q_arm=80)
    i = 1
    while i < len(a):
        k = a[i]
        if k == '--res': d['res'] = int(a[i + 1]); i += 1
        elif k == '--samples': d['samples'] = int(a[i + 1]); i += 1
        elif k == '--out': d['out'] = a[i + 1]; i += 1
        elif k == '--looks': d['looks'] = a[i + 1].split(','); i += 1
        elif k == '--fill': d['fill'] = float(a[i + 1]); i += 1
        elif k == '--crop': d['crop'] = a[i + 1]; i += 1
        elif k == '--only': d['only'] = a[i + 1].split(','); i += 1
        elif k == '--force': d['force'] = True
        i += 1
    return d


def look_of(s):
    h, sk, hair = s.split('/'); return dict(hoodie=h, skin=sk, hair=hair)


class Scn:
    """Scène unique : pièce (room.build_room) + avatar (avatar.build_avatar)."""
    def __init__(self, A):
        import render_layers as RL
        self.RL = RL
        a = dict(res=A['res'], samples=A['samples'], avatar=True)
        import avatar
        self.avatar = avatar
        avatar.FILL_SCALE = A.get('fill', 1.0)
        self.S = RL.Scene(a)
        self.sc = self.S.sc; self.cam = self.S.cam
        self.set_look(avatar.DEFAULT_LOOK)
        bpy.context.view_layer.update()

    def set_look(self, look): self.avatar.set_look(look)

    def configure(self, key, arm=0):
        self.S.configure(key, arm)


def render_to(sc, path):
    sc.render.filepath = path
    t = time.time(); bpy.ops.render.render(write_still=True); return time.time() - t


# ------------------------------------------------------------------ aperçus (composite complet, zone de l'avatar)
AV_REGION = (250, 400, 800, 1080)   # x0,y0,x1,y1 en pixels de la trame 1920x1080


def do_preview(A):
    T = Scn(A); S = T.S; sc = T.sc
    os.makedirs(os.path.dirname(A['out']) or '.', exist_ok=True)
    reg = AV_REGION if A['crop'] == 'av' else tuple(int(v) for v in A['crop'].split(','))
    for n, ls in enumerate(A['looks']):
        T.set_look(look_of(ls))
        S.reset(); sc.render.use_border = False; S.set_border(reg); sc.render.use_crop_to_border = True
        sc.render.film_transparent = False
        for k, c in enumerate(S.arms): c.hide_render = (k != 0)
        t = render_to(sc, f'{A["out"]}_{n}.png'); print(f'preview {ls}: {t:.1f}s', flush=True)


# ------------------------------------------------------------------ jobs
def hoodie_ids(av): return [h['id'] for h in av.HOODIES]
def skin_ids(av): return [k['id'] for k in av.SKINS]


def make_jobs(av, only=None):
    """(nom, look, clé de calque, pose de bras). Ordre : on regroupe par look pour ne changer de matériaux que rarement."""
    D = av.DEFAULT_LOOK; jobs = []
    for h in hoodie_ids(av):
        jobs.append((f'body_{h}', dict(D, hoodie=h), 'body', 0))
    for sk in skin_ids(av):
        for hair in av.all_hair_ids():
            jobs.append((f'head_{hair}_{sk}', dict(D, skin=sk, hair=hair), 'head', 0))
    for h in hoodie_ids(av):
        for sk in skin_ids(av):
            for i in range(4):
                jobs.append((f'arm_{h}_{sk}_{i}', dict(D, hoodie=h, skin=sk), 'arm', i))
    if only:
        jobs = [j for j in jobs if any(j[0].startswith(o) for o in only)]
    return jobs


def layer_region(T, key, pad=24):
    S = T.S
    if key == 'arm': colls = list(S.arms)
    else: colls = S.groups[key]
    return S.bbox_px(colls, pad=pad)


def do_render(A):
    T = Scn(A); S = T.S; sc = T.sc; av = T.avatar
    os.makedirs(RAW, exist_ok=True)
    jobs = make_jobs(av, A['only'])
    if A['looks'] != ['creme/s2/court-brun'] and A['mode'] == 'layers':
        pass
    regions = {k: layer_region(T, k) for k in ('body', 'head', 'arm')}
    print('regions', regions, flush=True)
    json.dump(regions, open(os.path.join(WORK, 'regions.json'), 'w'))
    t0 = time.time(); n_done = 0; times = []
    for name, look, key, arm in jobs:
        path = os.path.join(RAW, name + '.png')
        if os.path.exists(path) and not A['force']: continue
        T.set_look(look)
        S.configure(key, arm); sc.render.film_transparent = True
        S.set_border(regions[key])
        dt = render_to(sc, path); n_done += 1; times.append(dt)
        print(f'[{n_done}/{len(jobs)}] {name}: {dt:.1f}s (t={time.time() - t0:.0f}s)', flush=True)
    json.dump(dict(total_s=time.time() - t0, n=n_done, mean_s=float(np.mean(times)) if times else 0), open(os.path.join(WORK, 'render_times.json'), 'w'))
    return T


def alpha_bbox(a, thr=2):
    m = a > thr
    if not m.any(): return None
    ys = np.where(m.any(1))[0]; xs = np.where(m.any(0))[0]
    return int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1


def kind_of(name): return name.split('_')[0]


def compute_boxes(names, pad=1):
    """Boîte fixe par type de calque = union des boîtes alpha (>2) de toutes les variantes."""
    boxes = {}
    for n in names:
        im = Image.open(os.path.join(RAW, n + '.png')).convert('RGBA'); a = np.asarray(im)[..., 3]
        bb = alpha_bbox(a)
        if bb is None: continue
        k = kind_of(n)
        if k not in boxes: boxes[k] = list(bb)
        else:
            b = boxes[k]; boxes[k] = [min(b[0], bb[0]), min(b[1], bb[1]), max(b[2], bb[2]), max(b[3], bb[3])]
    return {k: [max(0, b[0] - pad), max(0, b[1] - pad), min(W, b[2] + pad), min(H, b[3] + pad)] for k, b in boxes.items()}


def to_webp(im, path, quality=80, aq=90):
    im.save(path, 'WEBP', quality=quality, alpha_quality=aq, method=6, exact=False)
    return os.path.getsize(path)


def fill_under_head(body, head_union_a, ring=7):
    """Dans le calque corps, les pixels CACHES par la tete (ombre portee de la tete, interieur du col) sont remplaces, sur
    `ring` px de profondeur, par la couleur des pixels voisins visibles : quand la tete tourne de +-3 deg, la bande decouverte a
    la couleur du col (jamais un filet sombre). L'alpha du corps n'est pas modifie ; les pixels visibles ne changent pas."""
    a = body[..., 3]
    hidden = head_union_a > 0.02
    K = (~hidden) & (a > 128)
    col = body[..., :3].astype(np.float32).copy()
    for _ in range(ring):
        sC = np.zeros_like(col); sN = np.zeros(a.shape, np.float32)
        Kf = K.astype(np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0: continue
                sC += np.roll(np.roll(col * Kf[..., None], dy, 0), dx, 1); sN += np.roll(np.roll(Kf, dy, 0), dx, 1)
        new = hidden & (~K) & (sN > 0) & (a > 128)
        if not new.any(): break
        col[new] = sC[new] / sN[new][:, None]
        K = K | new
    res = body.copy(); res[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
    return res


HOODIE_HEX = {}   # remplissable : pastilles mesurees (voir mesure_pastilles)


def box_dict(b): return dict(x=int(b[0]), y=int(b[1]), w=int(b[2] - b[0]), h=int(b[3] - b[1]))


def post(A):
    import avatar as av
    jobs = make_jobs(av)
    names = [j[0] for j in jobs]
    miss = [n for n in names if not os.path.exists(os.path.join(RAW, n + '.png'))]
    if miss: print('MANQUANTS', len(miss), miss[:5]); return
    os.makedirs(AV, exist_ok=True)
    boxes = compute_boxes(names); print('boxes', boxes)
    hu = np.zeros((H, W), np.float32)
    for n in names:
        if n.startswith('head_'):
            hu = np.maximum(hu, np.asarray(Image.open(os.path.join(RAW, n + '.png')).convert('RGBA'))[..., 3].astype(np.float32) / 255)
    sizes = {}
    for n in names:
        k = kind_of(n); b = boxes[k]
        arr = np.asarray(Image.open(os.path.join(RAW, n + '.png')).convert('RGBA'))
        if k == 'body': arr = fill_under_head(arr, hu)
        im = Image.fromarray(arr, 'RGBA').crop(tuple(b))
        q = {'body': A['q_body'], 'head': A['q_head'], 'arm': A['q_arm']}[k]
        sizes['av/' + n + '.webp'] = to_webp(im, os.path.join(AV, n + '.webp'), q, 90)
    # calques de base (look par defaut) : copies octet pour octet des variantes
    D = av.DEFAULT_LOOK
    base = {'avatar_body.webp': f'body_{D["hoodie"]}.webp', 'avatar_head.webp': f'head_{D["hair"]}_{D["skin"]}.webp'}
    for i in range(4): base[f'avatar_arm_{i}.webp'] = f'arm_{D["hoodie"]}_{D["skin"]}_{i}.webp'
    for dst, src in base.items():
        shutil.copyfile(os.path.join(AV, src), os.path.join(OUT, dst)); sizes[dst] = os.path.getsize(os.path.join(OUT, dst))
    # calques inchanges de la piece
    for f in ('bg.webp', 'desk.webp', 'fg.webp'):
        shutil.copyfile(os.path.join(V2, f), os.path.join(OUT, f)); sizes[f] = os.path.getsize(os.path.join(OUT, f))
    # manifeste = out_v2 mis a jour + looks + av_boxes, ECRIT EN DERNIER
    man = json.load(open(os.path.join(V2, 'manifest.json')))
    bb = {k: box_dict(boxes[k]) for k in ('body', 'head', 'arm')}
    for l in man['layers']:
        if l['id'] == 'avatar_body': l.update(bb['body'])
        elif l['id'] == 'avatar_head': l.update(bb['head'])
        elif l['id'].startswith('avatar_arm_'): l.update(bb['arm'])
    man['avatar']['arm'].update(bb['arm'])
    hoodies = [dict(id=h['id'], label=h['label'], hex=HOODIE_HEX.get(h['id'], h['hex'])) for h in av.HOODIES]
    skins = [dict(id=k['id'], label=k['label'], hex=k['hex']) for k in av.SKINS]
    hair = []
    for st in av.HAIR_STYLES:
        for c in av.HAIR_COLORS:
            hair.append(dict(id=f'{st["id"]}-{c["id"]}', label=f'{st["label"]}, {c["label"]}', style=st['id'], color=c['id'], hex=c['hex']))
    hair.append(dict(id='rase', label='Rasé', style='rase', color=None, hex=None))
    man['looks'] = dict(hoodie=hoodies, skin=skins, hair=hair, default=dict(av.DEFAULT_LOOK))
    man['av_boxes'] = bb
    man['av_files'] = dict(body='av/body_{hoodie}.webp', head='av/head_{hair}_{skin}.webp', arm='av/arm_{hoodie}_{skin}_{i}.webp')
    total = sum(sizes.values())
    rep = dict(boxes=bb, total_bytes=total, n_files=len(sizes), by_kind={k: sum(v for n, v in sizes.items() if n.startswith('av/' + k)) for k in ('body', 'head', 'arm')})
    json.dump(rep, open(os.path.join(WORK, 'post_report.json'), 'w'), indent=1)
    print(json.dumps(rep, indent=1)); print('TOTAL', round(total / 1e6, 3), 'Mo')
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    return rep


if __name__ == '__main__':
    A = parse()
    if A['mode'] == 'preview': do_preview(A)
    elif A['mode'] in ('render', 'layers'): do_render(A)
    elif A['mode'] == 'post': post(A)
    elif A['mode'] == 'all': do_render(A); post(A)
