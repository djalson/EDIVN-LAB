"""Sweats V5 de l'écran d'entrée EDIVN : 10 couleurs de base (Rouge, Orange, Jaune, Vert, Bleu, Violet, Rose, Noir, Blanc, Gris).

  python render_hoodies_v5.py preview [--looks id/skin/hair,...] [--res 960 --samples 24] [--out work/v5/p]
  python render_hoodies_v5.py layers  [--samples 48] [--only id,...]   (rend body_<id> et arm_<id>_<skin>_<i> des sweats NOUVEAUX ou MODIFIES -> work/v5/raw)
  python render_hoodies_v5.py post                                      (out_v5/ autonome : copie out_v4, rogne avec les MEMES boites, manifeste EN DERNIER)

avatar.py n'est pas modifie : HOODIES est remplace en memoire. Les sweats dont la teinte ne change pas (creme -> Blanc, violet, noir, vert) gardent
leurs calques d'out_v4 (octet pour octet).
"""
import sys, os, json, time, shutil, glob
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
from PIL import Image
import render_variants as RV
import common

W, H = common.W, common.H
WORK = os.path.join(HERE, 'work', 'v5'); RAW = os.path.join(WORK, 'raw')
V3RAW = os.path.join(HERE, 'work', 'v3', 'raw')
V4 = os.path.join(HERE, 'out_v4'); OUT = os.path.join(HERE, 'out_v5'); AV = os.path.join(OUT, 'av')
SKINS = ['s1', 's2', 's3', 's4', 's5']

# id, libelle, pastille (hex affiche), couleur de tissu (materiau), 'new' = a rendre
HOODIES = [
    dict(id='rouge',  label='Rouge',  hex='#d9605a', base='#b03a2e'),
    dict(id='ambre',  label='Orange', hex='#e0883f', base='#c2662a'),
    dict(id='jaune',  label='Jaune',  hex='#e0c24a', base='#c4a63a'),
    dict(id='vert',   label='Vert',   hex='#8fc28f', base='#6a8c52'),
    dict(id='bleu',   label='Bleu',   hex='#4f8bea', base='#2f63b8'),
    dict(id='violet', label='Violet', hex='#a57be0', base='#8a40b8'),
    dict(id='rose',   label='Rose',   hex='#e58ac0', base='#c25a92'),
    dict(id='noir',   label='Noir',   hex='#3d4260', base='#383842'),
    dict(id='creme',  label='Blanc',  hex='#d9d4ee', base='#8c889c'),
    dict(id='gris',   label='Gris',   hex='#8e8c9e', base='#5c5c68'),
]
# sweats dont la teinte (materiau) est identique a out_v4 : leurs calques sont recopies
KEEP = ['creme', 'violet', 'noir', 'vert']      # + 'ambre' si sa base est inchangee (voir OLD_BASE)
OLD_BASE = dict(creme='#8c889c', violet='#6b50a6', noir='#2a2a33', vert='#6a8c52', ambre='#a67c40')   # bases d'out_v4 (turquoise retire)


def patch():
    import avatar as av
    av.HOODIES[:] = [dict(h) for h in HOODIES]
    return av


def changed_ids():
    return [h['id'] for h in HOODIES if OLD_BASE.get(h['id']) != h['base']]


def parse():
    a = sys.argv[1:]
    d = dict(mode=a[0] if a else 'preview', res=960, samples=24, out=os.path.join(WORK, 'p'), looks=None, only=None, crop='av', force=False)
    i = 1
    while i < len(a):
        k = a[i]
        if k in ('--res', '--samples'): d[k[2:]] = int(a[i + 1]); i += 1
        elif k in ('--out', '--crop'): d[k[2:]] = a[i + 1]; i += 1
        elif k == '--looks': d['looks'] = a[i + 1].split(','); i += 1
        elif k == '--only': d['only'] = a[i + 1].split(','); i += 1
        elif k == '--force': d['force'] = True
        i += 1
    return d


def do_preview(A):
    patch()
    looks = A['looks'] or [f'{h["id"]}/s2/court-brun' for h in HOODIES]
    RV.do_preview(dict(mode='preview', res=A['res'], samples=A['samples'], out=A['out'], looks=looks, fill=1.0, crop=A['crop']))


def do_layers(A):
    av = patch()
    ids = A['only'] or changed_ids()
    print('a rendre', ids, flush=True)
    T = RV.Scn(dict(res=A['res'] if A['res'] != 960 else 1920, samples=A['samples'], fill=1.0)); S = T.S; sc = T.sc
    os.makedirs(RAW, exist_ok=True)
    regions = json.load(open(os.path.join(HERE, 'work', 'v3', 'regions.json')))   # memes regions de rendu que V3 (rognage fait en post)
    D = av.DEFAULT_LOOK
    jobs = []
    for h in ids:
        jobs.append((f'body_{h}', dict(D, hoodie=h), 'body', 0))
        for sk in SKINS:
            for i in range(4): jobs.append((f'arm_{h}_{sk}_{i}', dict(D, hoodie=h, skin=sk), 'arm', i))
    t0 = time.time(); n = 0
    for name, look, key, arm in jobs:
        path = os.path.join(RAW, name + '.png')
        if os.path.exists(path) and not A['force']: continue
        T.set_look(look); S.configure(key, arm); sc.render.film_transparent = True; S.set_border(regions[key])
        dt = RV.render_to(sc, path); n += 1
        print(f'[{n}/{len(jobs)}] {name}: {dt:.1f}s (t={time.time() - t0:.0f}s)', flush=True)


def do_post(A):
    import avatar as av
    patch()
    # 1. out_v4 -> out_v5 (autonome), manifeste ecrit en dernier ; les calques des sweats retires (turquoise) ne sont pas recopies
    gone = {'turquoise'}
    ids = [h['id'] for h in HOODIES]; ren = changed_ids()
    for root, dirs, files in os.walk(V4):
        rel = os.path.relpath(root, V4); dst = os.path.join(OUT, rel) if rel != '.' else OUT
        os.makedirs(dst, exist_ok=True)
        for f in files:
            if f == 'manifest.json': continue
            stem = f[:-5] if f.endswith('.webp') else f
            if any(f == f'body_{g}.webp' or f.startswith(f'arm_{g}_') for g in gone): continue
            if any(f == f'body_{g}.webp' or f.startswith(f'arm_{g}_') for g in ren): continue
            shutil.copyfile(os.path.join(root, f), os.path.join(dst, f))
    man = json.load(open(os.path.join(V4, 'manifest.json'))); B = man['av_boxes']
    # 2. calques rendus : memes boites que out_v4 ; corps = meme remplissage sous la tete qu'en V3 (union des 55 anciennes tetes)
    hu = np.zeros((H, W), np.float32)
    for sk in SKINS:
        for hid in av.all_hair_ids():
            hu = np.maximum(hu, np.asarray(Image.open(os.path.join(V3RAW, f'head_{hid}_{sk}.png')).convert('RGBA'))[..., 3].astype(np.float32) / 255)
    for h in ren:
        for name in [f'body_{h}'] + [f'arm_{h}_{sk}_{i}' for sk in SKINS for i in range(4)]:
            k = name.split('_')[0]; b = B[k]
            arr = np.asarray(Image.open(os.path.join(RAW, name + '.png')).convert('RGBA'))
            if k == 'body': arr = RV.fill_under_head(arr, hu)
            im = Image.fromarray(arr, 'RGBA').crop((b['x'], b['y'], b['x'] + b['w'], b['y'] + b['h']))
            RV.to_webp(im, os.path.join(AV, name + '.webp'), 80, 90)
    # 3. avatar_* de base = look par defaut (creme) : inchange
    # 4. manifeste
    man['looks']['hoodie'] = [dict(id=h['id'], label=h['label'], hex=h['hex']) for h in HOODIES]
    allw = glob.glob(OUT + '/**/*.webp', recursive=True)
    miss = [f'av/body_{i}.webp' for i in ids if not os.path.exists(os.path.join(AV, f'body_{i}.webp'))]
    miss += [f'av/arm_{i}_{sk}_{k}.webp' for i in ids for sk in SKINS for k in range(4) if not os.path.exists(os.path.join(AV, f'arm_{i}_{sk}_{k}.webp'))]
    print('manquants', miss)
    if miss: return
    tot = sum(os.path.getsize(f) for f in allw)
    print('TOTAL', tot, 'octets', len(allw), 'fichiers')
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    A = parse()
    {'preview': do_preview, 'layers': do_layers, 'post': do_post}[A['mode']](A)
