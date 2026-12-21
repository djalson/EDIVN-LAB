"""Ville de nuit vue par la fenêtre de la scène d'entrée : image originale dessinée avec Pillow (aucune photo, aucun asset tiers).
make(path, w, h) écrit un PNG ; room.build_window le plaque sur un plan émissif."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def make(path, w=1024, h=920, seed=29):
    rng = random.Random(seed)
    # ciel : indigo en haut, violet puis rose à l'horizon
    stops = [(0.0, (9, 8, 40)), (0.45, (32, 20, 92)), (0.68, (86, 40, 132)), (0.80, (160, 72, 150)), (1.0, (60, 30, 90))]
    t = np.linspace(0, 1, h); xs = [s[0] for s in stops]
    sky = np.stack([np.interp(t, xs, [s[1][c] for s in stops]) for c in range(3)], 1)
    im = Image.fromarray(np.repeat(sky[:, None, :], w, 1).astype(np.uint8), 'RGB')
    d = ImageDraw.Draw(im)
    for _ in range(230):
        x, y = rng.random() * w, rng.random() ** 1.6 * h * 0.55; v = rng.randint(120, 255); r = rng.choice([0.8, 0.8, 1.2, 1.8])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(v, v, 255))
    # lune et son halo
    mx, my, mr = w * 0.74, h * 0.2, w * 0.055
    halo = Image.new('L', (w, h), 0); ImageDraw.Draw(halo).ellipse([mx - mr * 2.2, my - mr * 2.2, mx + mr * 2.2, my + mr * 2.2], fill=120)
    im = Image.composite(Image.new('RGB', (w, h), (150, 140, 255)), im, halo.filter(ImageFilter.GaussianBlur(mr)))
    d = ImageDraw.Draw(im); d.ellipse([mx - mr, my - mr, mx + mr, my + mr], fill=(232, 228, 255))
    for cx, cy, cr in [(-0.3, -0.2, 0.22), (0.25, 0.3, 0.16), (0.1, -0.45, 0.1)]:
        d.ellipse([mx + (cx - cr) * mr, my + (cy - cr) * mr, mx + (cx + cr) * mr, my + (cy + cr) * mr], fill=(196, 190, 240))
    # trois plans d'immeubles, du plus lointain (clair) au plus proche (sombre)
    lit = [(34, 211, 238), (240, 171, 252), (240, 166, 58), (150, 130, 255), (255, 214, 140)]
    for layer, (base, color, hmin, hmax, wmin, wmax, p) in enumerate([
            (0.90, (58, 34, 108), 0.16, 0.36, 40, 90, 0.16), (0.96, (33, 20, 72), 0.18, 0.46, 60, 130, 0.20), (1.02, (13, 9, 34), 0.10, 0.30, 90, 180, 0.16)]):
        x = -rng.randint(0, 40)
        while x < w:
            bw = rng.randint(wmin, wmax); bh = rng.uniform(hmin, hmax) * h; top = base * h - bh
            d.rectangle([x, top, x + bw, h], fill=color)
            if rng.random() < 0.35:
                ax = x + bw * rng.uniform(0.3, 0.7); d.line([ax, top, ax, top - bh * 0.18], fill=color, width=4)
                d.ellipse([ax - 4, top - bh * 0.18 - 4, ax + 4, top - bh * 0.18 + 4], fill=(255, 80, 90))
            step = 16 if layer == 0 else 22; sw, sh = (5, 8) if layer == 0 else (8, 12)
            col = rng.choice(lit)
            for yy in range(int(top) + 12, h - 8, step):
                for xx in range(int(x) + 9, int(x + bw) - 9, step):
                    if rng.random() < p:
                        c = col if rng.random() < 0.7 else rng.choice(lit); k = rng.uniform(0.55, 1.0) * (0.75 if layer == 0 else 1.0)
                        d.rectangle([xx, yy, xx + sw, yy + sh], fill=tuple(int(v * k) for v in c))
            if rng.random() < 0.18:
                c = rng.choice(lit[:2]); d.rectangle([x + 6, top + 6, x + bw - 6, top + 11], fill=c)
            x += bw + rng.randint(2, 14)
    # halo des fenêtres
    a = np.asarray(im).astype(np.float32); bright = np.clip((a.max(2) - 120) / 135, 0, 1)[..., None] * a
    glow = np.asarray(Image.fromarray(bright.astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))).astype(np.float32)
    out = 255 - (255 - a) * (255 - glow * 0.8) / 255
    Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(path)
