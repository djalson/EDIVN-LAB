"""Variantes d'avatar HYBRIDE (tete, cheveux et mains Quaternius CC0 sur le corps et le sweat de avatar.py).

  python render_hybrid.py preview --looks creme/s2/court-brun,... [--res 1920 --samples 48 --out out/hv]   (aperçus rapides, zone avatar)
  python render_hybrid.py render  [--res 1920 --samples 48] [--only body_,head_court,arm_creme_s2]       (calques bruts -> work/v6/raw, reprise possible)
  python render_hybrid.py post                                                                          (rogne, WebP, manifeste -> out_v6/)
  python render_hybrid.py boxes                                                                         (rend les unions de tete pour fixer les boites)
Meme logique de calques que render_variants.py (V3) : bg/desk en holdout, calques plus proches invisibles a la camera mais presents pour la lumiere.
"""
import sys, os, json, time, math, shutil
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.append(os.path.join(HERE, '..'))   # avatar.py, common.py, room.py, render_layers.py de tools/blender
import numpy as np
from PIL import Image
import bpy
from mathutils import Vector as V, Matrix
import common
import avatar as AVT
import proto as PR
import hybrid as HY
import render_variants as RV
from avatar import ROOT

import render_hoodies_v5 as H5
AVT.HOODIES[:] = [dict(h) for h in H5.HOODIES]   # les 10 sweats de base (V5)

W, H = common.W, common.H
WORK = os.path.join(HERE, 'work', 'v6'); RAW = os.path.join(WORK, 'raw')
OUT = os.path.join(HERE, 'out_v6'); AVO = os.path.join(OUT, 'av')
BASE = os.environ.get('EDIVN_ENTRY_BASE', os.path.join(HERE, '..', '..', '..', 'assets', 'entry'))
CAT_ORIGIN = (1600, 560)           # coin de la zone rendue par catlayer.py (trame 1920x1080)
import catcoats as _cc
CAT_COATS = _cc.COATS; CAT_DEFAULT = _cc.DEFAULT      # bg, desk, fg et manifeste de la piece (inchanges)
RV.WORK, RV.RAW, RV.OUT, RV.AV = WORK, RAW, OUT, AVO

STYLES = ['court', 'boucle', 'long', 'queue', 'chignon', 'carre', 'rase']
GENDER = dict(court='Male', boucle='Male', rase='Male', long='Female', queue='Female', chignon='Female', carre='Female')
HAIR_COLORS = [c['id'] for c in AVT.HAIR_COLORS]
HOODIES = [h['id'] for h in AVT.HOODIES]
SKINS = [k['id'] for k in AVT.SKINS]
OFF = (0.0, 0.0, -0.055)

G = dict(hair={}, head={}, hands=[], skin_mats=[], hair_mats={}, rim=[])   # registres remplis par graft()


def hair_ids():
    out = []
    for st in STYLES:
        if st == 'rase': out.append('rase')
        else: out += [f'{st}-{c}' for c in HAIR_COLORS]
    return out


def static_copy(ob, name, colls):
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    new = bpy.data.objects.new(name, me)
    for c in colls: c.objects.link(new)
    return new


def mfix_for(Q, off=OFF):
    pb = Q['arm'].pose.bones
    d = V(AVT.NECK_AV) - pb['neck_01'].head.copy() + V(off)
    return Matrix.Translation(d)


def graft(S):
    """Remplace la tete et les mains procedurales par celles du pack ; construit tous les objets des 7 coiffures."""
    sc = S.sc; AV = S.av; M = AVT._MATS
    head = AV['head']; body = AV['body']
    recv = bpy.data.collections.get('AV_receivers')
    AVT._HAIR_OBJS.clear()
    for o in list(head.objects): bpy.data.objects.remove(o, do_unlink=True)
    for o in list(body.objects):
        if o.name.startswith('AV_H_hood_back'): bpy.data.objects.remove(o, do_unlink=True)
    for o in body.objects:
        if o.name.startswith('AV_chair_arm_pad'): o.visible_shadow = False   # l'ombre colorée du coussin dessinait une traînée rose sur le sweat
    for c in AV['arm_frames']:
        for o in list(c.objects):
            if o.name.startswith(('AV_wrist', 'AV_palm', 'AV_finger', 'AV_thumb')): bpy.data.objects.remove(o, do_unlink=True)
    rim = bpy.data.collections.new('AV_rimrecv')
    P = PR.P
    done_gender = set()
    for st in STYLES:
        g = GENDER[st]; hair_file, mode = HY.STYLES[st]
        Q = PR.build_q(sc, g, hair_file, 'brun', 's2', 'creme', P)
        s = Q['s']; rb = Q['arm'].data.bones
        kz = rb['neck_01'].head_local.z / (1.52 * s); kx = abs(rb['hand_l'].head_local.x) / (0.706 * s)
        zh = lambda z: z * s * kz
        Q['hcolor'] = 'brun'
        HY.restyle(Q, mode, zh)
        if mode == 'buzz': HY.buzz_material(Q['mats']['hair'], HY.hair_bbox(Q['hair'].data)[0].z, PR.SKIN_COL['s2'])
        if mode == 'curl':
            for m in Q['hair'].modifiers:
                if m.type == 'SUBSURF': m.levels = m.render_levels
        PR.set_pose(Q, P, 0)
        PR.upd()
        Mf = mfix_for(Q); MW = ROOT @ Mf
        cl = [head, recv, rim]
        # cheveux (copie statique de la pose)
        hr = static_copy(Q['hair'], f'H_hair_{st}', cl); hr.matrix_world = MW
        G['hair'][st] = hr
        hm = Q['mats']['hair']; G['hair_mats'][st] = hm
        if g not in done_gender:
            done_gender.add(g)
            sk = HY.skinned_part(Q, 'Q_headskin', lambda c: c.z > zh(1.50) and abs(c.x) < 0.115 * s * kx, Q['mats']['skin'])
            PR.upd()
            hs = static_copy(sk, f'H_head_{g}', cl); hs.matrix_world = MW
            G['skin_mats'].append(Q['mats']['skin'])
            hp_objs = []
            before = set(Q['coll'].objects)
            PR.headphones(Q, M, P)
            for o in set(Q['coll'].objects) - before:
                for c in list(o.users_collection): c.objects.unlink(o)
                for c in cl: c.objects.link(o)
                o.matrix_world = MW; hp_objs.append(o)
            G['head'][g] = [hs] + hp_objs
            if g == 'Male':
                hands = HY.skinned_part(Q, 'Q_handR', lambda c: c.x > 0.688 * s * kx, Q['mats']['skin'])
                for i in range(4):
                    PR.set_pose(Q, P, i); PR.upd()
                    hh = static_copy(hands, f'H_hand_{i}', [AV['arm_frames'][i], recv, rim])
                    fp = AVT.FRAME_PARAM[i]
                    w = V((0.118, 0.318, 0.812 + fp['dz']))
                    hd = Q['arm'].pose.bones['hand_r'].head.copy()
                    hh.matrix_world = ROOT @ Matrix.Translation(w - hd + V((0.0, -0.004, 0.0)))
                    G['hands'].append(hh)
        # nettoyage de l'instance Quaternius (on garde seulement les copies statiques et les accessoires deplaces)
        for o in list(Q['coll'].objects): bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.collections.remove(Q['coll'])
    # lumiere de contour (depuis l'ecran), liee a la tete et aux mains seulement
    d = bpy.data.lights.new('AV_rim', 'AREA'); d.shape = 'RECTANGLE'; d.size = 0.9; d.size_y = 0.6; d.energy = 40.0; d.color = (0.55, 0.62, 1.0)
    o = bpy.data.objects.new('AV_rim', d); sc.collection.objects.link(o)
    o.location = ROOT @ V((0.45, 0.95, 1.75))
    o.rotation_euler = (ROOT @ V((0.0, 0.0, 1.2)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    o.light_linking.receiver_collection = rim
    G['rim'] = o
    for s_ in STYLES: G['hair'][s_].hide_render = True
    PR.upd()


def set_look_h(look):
    look = dict(AVT.DEFAULT_LOOK, **(look or {}))
    AVT.set_look(dict(look, hair='court-brun'))      # sweat (matériaux de avatar.py)
    style, col = AVT.hair_parts(look['hair'])
    col = col or 'brun'
    g = GENDER[style]
    for st, o in G['hair'].items():
        vis = (st == style); o.hide_render = not vis; o.hide_viewport = not vis
    for gg, objs in G['head'].items():
        for o in objs: o.hide_render = (gg != g); o.hide_viewport = (gg != g)
    # peau (tete et mains : memes materiaux 'SKINTINT')
    for m in G['skin_mats']:
        m.node_tree.nodes['SKINTINT'].outputs[0].default_value = PR.srgb(PR.SKIN_COL[look['skin']])
    hm = G['hair_mats'][style]
    hm.node_tree.nodes['HAIRTINT'].outputs[0].default_value = PR.srgb(PR.HAIR_COL[col])
    return look


class Scn(RV.Scn):
    def __init__(self, A):
        RV.Scn.__init__(self, A)
        graft(self.S)
        set_look_h(dict(AVT.DEFAULT_LOOK))
        bpy.context.view_layer.update()

    def set_look(self, look):
        if G['hair']: set_look_h(look)
        else: AVT.set_look(look)


def look_of(s):
    h, sk, hair = s.split('/'); return dict(hoodie=h, skin=sk, hair=hair)


def make_jobs(only=None):
    D = dict(AVT.DEFAULT_LOOK); jobs = []
    for h in HOODIES: jobs.append((f'body_{h}', dict(D, hoodie=h), 'body', 0))
    for sk in SKINS:
        for hair in hair_ids(): jobs.append((f'head_{hair}_{sk}', dict(D, skin=sk, hair=hair), 'head', 0))
    for h in HOODIES:
        for sk in SKINS:
            for i in range(4): jobs.append((f'arm_{h}_{sk}_{i}', dict(D, hoodie=h, skin=sk), 'arm', i))
    if only: jobs = [j for j in jobs if any(j[0].startswith(o) for o in only)]
    return jobs


def parse():
    a = sys.argv[1:]
    if '--' in a: a = a[a.index('--') + 1:]
    d = dict(mode=a[0] if a else 'preview', res=1920, samples=48, out=os.path.join(HERE, 'out', 'hv'), looks=['creme/s2/court-brun'], fill=1.0, only=None, force=False, crop='av')
    i = 1
    while i < len(a):
        k = a[i]
        if k in ('--res', '--samples'): d[k[2:]] = int(a[i + 1]); i += 1
        elif k == '--out': d['out'] = a[i + 1]; i += 1
        elif k == '--looks': d['looks'] = a[i + 1].split(','); i += 1
        elif k == '--only': d['only'] = a[i + 1].split(','); i += 1
        elif k == '--crop': d['crop'] = a[i + 1]; i += 1
        elif k == '--force': d['force'] = True
        i += 1
    return d


def do_render(A):
    T = Scn(A); S = T.S; sc = T.sc
    os.makedirs(RAW, exist_ok=True)
    jobs = make_jobs(A['only'])
    regions = {k: RV.layer_region(T, k) for k in ('body', 'head', 'arm')}
    print('regions', regions, flush=True)
    t0 = time.time(); n = 0
    for name, look, key, arm in jobs:
        path = os.path.join(RAW, name + '.png')
        if os.path.exists(path) and not A['force']: continue
        T.set_look(look); S.configure(key, arm); sc.render.film_transparent = True
        S.set_border(regions[key])
        dt = RV.render_to(sc, path); n += 1
        print(f'[{n}/{len(jobs)}] {name}: {dt:.1f}s (t={time.time() - t0:.0f}s)', flush=True)


def do_preview(A):
    T = Scn(A); S = T.S; sc = T.sc
    os.makedirs(os.path.dirname(A['out']) or '.', exist_ok=True)
    reg = RV.AV_REGION if A['crop'] == 'av' else tuple(int(v) for v in A['crop'].split(','))
    for n, ls in enumerate(A['looks']):
        T.set_look(look_of(ls)); S.reset(); sc.render.use_border = False; S.set_border(reg); sc.render.use_crop_to_border = True
        sc.render.film_transparent = False
        for k, c in enumerate(S.arms): c.hide_render = (k != 0)
        t = RV.render_to(sc, f'{A["out"]}_{n}.png'); print(f'preview {ls}: {t:.1f}s', flush=True)


def post(A):
    jobs = make_jobs(); names = [j[0] for j in jobs]
    miss = [n for n in names if not os.path.exists(os.path.join(RAW, n + '.png'))]
    if miss: print('MANQUANTS', len(miss), miss[:5]); return
    os.makedirs(AVO, exist_ok=True)
    boxes = RV.compute_boxes(names); print('boxes', boxes)
    hu = np.zeros((H, W), np.float32)
    for n in names:
        if n.startswith('head_'):
            hu = np.maximum(hu, np.asarray(Image.open(os.path.join(RAW, n + '.png')).convert('RGBA'))[..., 3].astype(np.float32) / 255)
    sizes = {}
    for n in names:
        k = RV.kind_of(n); b = boxes[k]
        arr = np.asarray(Image.open(os.path.join(RAW, n + '.png')).convert('RGBA'))
        if k == 'body': arr = RV.fill_under_head(arr, hu)
        im = Image.fromarray(arr, 'RGBA').crop(tuple(b))
        sizes['av/' + n + '.webp'] = RV.to_webp(im, os.path.join(AVO, n + '.webp'), int(os.environ.get('AV_Q', 72)), 90)
    # robe du chat : une image par robe (work/cat/<robe>.png, produites par catlayer.py), rognées sur une boite commune
    catdir = os.path.join(HERE, 'work', 'cat'); coats = [c for c in CAT_COATS if os.path.exists(os.path.join(catdir, c[0] + '.png'))]
    cat_box = None
    if coats:
        bb_ = None
        for cid, _, _ in coats:
            a_ = Image.open(os.path.join(catdir, cid + '.png')).convert('RGBA').split()[3].point(lambda v: 255 if v > 6 else 0).getbbox()
            bb_ = a_ if bb_ is None else (min(bb_[0], a_[0]), min(bb_[1], a_[1]), max(bb_[2], a_[2]), max(bb_[3], a_[3]))
        pad = 2; bb_ = (max(0, bb_[0] - pad), max(0, bb_[1] - pad), bb_[2] + pad, bb_[3] + pad)
        cat_box = dict(x=CAT_ORIGIN[0] + bb_[0], y=CAT_ORIGIN[1] + bb_[1], w=bb_[2] - bb_[0], h=bb_[3] - bb_[1])
        for cid, _, _ in coats:
            im = Image.open(os.path.join(catdir, cid + '.png')).convert('RGBA').crop(bb_)
            sizes['av/cat_' + cid + '.webp'] = RV.to_webp(im, os.path.join(AVO, 'cat_' + cid + '.webp'), 82, 90)
    D = AVT.DEFAULT_LOOK
    base = {'avatar_body.webp': f'body_{D["hoodie"]}.webp', 'avatar_head.webp': f'head_{D["hair"]}_{D["skin"]}.webp'}
    for i in range(4): base[f'avatar_arm_{i}.webp'] = f'arm_{D["hoodie"]}_{D["skin"]}_{i}.webp'
    for dst, src in base.items():
        shutil.copyfile(os.path.join(AVO, src), os.path.join(OUT, dst)); sizes[dst] = os.path.getsize(os.path.join(OUT, dst))
    for f in ('bg.webp', 'desk.webp', 'fg.webp'):
        nw = os.path.join(HERE, 'work', f.replace('.webp', '_new.webp'))
        src_ = nw if f in ('bg.webp', 'desk.webp') and os.path.exists(nw) else os.path.join(BASE, f)
        shutil.copyfile(src_, os.path.join(OUT, f)); sizes[f] = os.path.getsize(os.path.join(OUT, f))
    man = json.load(open(os.path.join(BASE, 'manifest.json')))
    bb = {k: RV.box_dict(boxes[k]) for k in ('body', 'head', 'arm')}
    for l in man['layers']:
        if l['id'] == 'avatar_body': l.update(bb['body'])
        elif l['id'] == 'avatar_head': l.update(bb['head'])
        elif l['id'].startswith('avatar_arm_'): l.update(bb['arm'])
    man['avatar']['arm'].update(bb['arm'])
    man['av_boxes'] = bb
    if cat_box:
        man['looks']['cat'] = [dict(id=c, label=l, hex=x) for c, l, x in coats]; man['looks']['default']['cat'] = CAT_DEFAULT
        man['av_boxes']['cat'] = cat_box
    man['av_hairback'] = {}
    man['av_files'] = dict(body='av/body_{hoodie}.webp', head='av/head_{hair}_{skin}.webp', arm='av/arm_{hoodie}_{skin}_{i}.webp')
    if cat_box: man['av_files']['cat'] = 'av/cat_{cat}.webp'
    for h in man['looks']['hair']:
        if h.get('color') in PR.HAIR_COL: h['hex'] = PR.HAIR_COL[h['color']]
    for sk in man['looks']['skin']:
        if sk['id'] in PR.SKIN_COL: sk['hex'] = PR.SKIN_COL[sk['id']]
    total = sum(sizes.values())
    print('TOTAL', round(total / 1e6, 3), 'Mo', json.dumps(bb))
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    A = parse()
    if A['mode'] == 'preview': do_preview(A)
    elif A['mode'] == 'render': do_render(A)
    elif A['mode'] == 'post': post(A)
