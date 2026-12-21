"""Re-rend la pièce (calques `bg` et `desk`), applique un halo autour des sources lumineuses et met à jour assets/entry/.
N'exige que le module bpy (avec pillow et numpy) et, pour l'ombre du chat, CATQ_BLEND (voir hybride/LISEZ-MOI.md) ; aucun modèle de personnage.

  CATQ_BLEND=.../Cat.blend python render_room.py [--res 1920] [--samples 128] [--out DIR] [--only bg|desk]     (DIR : essai, sans toucher à assets/entry)
`bg.webp`, `desk.webp` et le manifeste (boîte du bureau, fenêtre) sont réécrits ; les calques de l'avatar, du chat et l'avant-plan sont conservés."""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
os.environ.setdefault('CAT_SHADOW_ONLY', '1')
import numpy as np
from PIL import Image, ImageFilter
import render_layers as RL, room, common

W, H = common.W, common.H
ENTRY = os.path.join(HERE, '..', '..', 'assets', 'entry')


def arg(name, default):
    a = sys.argv
    return a[a.index(name) + 1] if name in a else default


def bloom(rgba, thr=0.56, strength=0.85):
    """Halo doux des sources lumineuses : passe-haut sur la luminance, flou à quart de taille (deux rayons), fusion « écran ».
    Sur un calque transparent, le halo déborde aussi de la silhouette (alpha = intensité du halo)."""
    a = np.asarray(rgba).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:4]
    peak = rgb.max(2, keepdims=True)
    lum = (rgb * [0.3, 0.5, 0.2]).sum(2, keepdims=True) * 0.45 + peak * 0.55        # les néons violets et cyan comptent autant que les blancs
    bright = rgb * al * np.clip((lum - thr) / (1 - thr), 0, 1)
    src = Image.fromarray((bright * 255).astype(np.uint8), 'RGB')
    small = src.resize((src.width // 4, src.height // 4), Image.BILINEAR)
    k = src.width / W
    glow = sum(np.asarray(small.filter(ImageFilter.GaussianBlur(r * k)).resize(src.size, Image.BILINEAR)).astype(np.float32) / 255 * w
               for r, w in ((2.2, 1.0), (9.0, 0.9)))
    glow = np.clip(glow * strength, 0, 1)
    ga = np.clip(glow.max(2, keepdims=True), 0, 1)
    out_a = al + (1 - al) * ga
    inside = 1 - (1 - rgb) * (1 - glow)                                            # sur les pixels opaques : fusion « écran »
    halo = glow / np.maximum(ga, 1e-4)                                             # hors silhouette : la couleur du halo, portée par l'alpha
    out = (inside * al + halo * (1 - al) * ga) / np.maximum(out_a, 1e-4)
    return Image.fromarray((np.concatenate([out, out_a], 2).clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def main():
    res, samples = int(arg('--res', W)), int(arg('--samples', 128))
    out = arg('--out', None); od = out or ENTRY; os.makedirs(od, exist_ok=True)
    wd = os.path.join(HERE, 'work', 'room'); os.makedirs(wd, exist_ok=True)
    man = json.load(open(os.path.join(ENTRY, 'manifest.json')))
    S = RL.Scene(dict(res=res, samples=samples, tag='room', only=None, force=True, outdir=od, wdir=wd, avatar=True)); sc = S.sc
    raw = {}; only = arg('--only', None)
    for key in ('bg', 'desk'):
        S.configure(key, 0); sc.render.use_border = False; sc.render.film_transparent = True
        p = os.path.join(wd, f'L_{key}.png')
        if not only or key == only or not os.path.exists(p): print(key, round(RL.render_to(sc, p), 1), 's', flush=True)   # --only bg|desk : l'autre calque est repris du dernier rendu
        raw[key] = Image.open(p).convert('RGBA')
        if raw[key].width != W: raw[key] = raw[key].resize((W, H), Image.LANCZOS)
    # fond : opaque, halo, puis un niveau de bruit contre les bandes dans les dégradés sombres
    bg = np.asarray(raw['bg']).copy(); bg[..., 3] = 255
    arr = np.asarray(bloom(Image.fromarray(bg, 'RGBA'))).astype(np.int16)[..., :3]
    noise = np.random.default_rng(5).integers(-1, 2, size=arr.shape[:2])[..., None]
    Image.fromarray(np.clip(arr + noise, 0, 255).astype(np.uint8), 'RGB').save(os.path.join(od, 'bg.webp'), 'WEBP', quality=80, method=6)
    desk = bloom(raw['desk'], strength=0.7)
    bb = RL.alpha_bbox(np.asarray(desk)[..., 3])
    desk.crop(bb).save(os.path.join(od, 'desk.webp'), 'WEBP', quality=82, alpha_quality=90, method=6, exact=False)
    for l in man['layers']:
        if l['id'] == 'desk': l.update(x=bb[0], y=bb[1], w=bb[2] - bb[0], h=bb[3] - bb[1])
    S.reset()
    w = room.WINDOW
    man['window'] = [common.px(sc, S.cam, p) for p in ((w['x0'], 1.446, w['z1']), (w['x1'], 1.446, w['z1']), (w['x1'], 1.446, w['z0']), (w['x0'], 1.446, w['z0']))]
    rng = np.random.default_rng(11)
    man['leds'] = [l for l in man.get('leds', []) if not l.get('room')] + [
        dict(x=common.px(sc, S.cam, p)[0], y=common.px(sc, S.cam, p)[1], color=c, period_s=round(float(rng.uniform(1.2, 2.8)), 2), phase=round(float(rng.random()), 2), r=2.5, layer='desk', room=1)
        for p, c in S.info['desk_leds']]
    json.dump(man, open(os.path.join(od, 'manifest.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    for f in ('bg.webp', 'desk.webp'): print(f, os.path.getsize(os.path.join(od, f)))


if __name__ == '__main__':
    main()
