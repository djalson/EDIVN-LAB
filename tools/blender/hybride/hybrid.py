"""Avatar hybride : corps / sweat / chaise de avatar.py (procedural, valide) + tete, cheveux et mains du pack Quaternius (CC0).

  python hybrid.py [--gender Male|Female] [--hair Hair_SimpleParted] [--hcolor brun] [--skin s2] [--hoodie creme] [--frame 0]
                   [--tag t1] [--dx 0 --dy 0 --dz 0 --yaw 0]   (decalages de la tete en metres / degres, pour le reglage)
Sorties : out/h_<tag>_{full,head,hand}.png
"""
import sys, os, math, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
from math import radians, pi
from mathutils import Vector as V, Matrix
import common, room
import avatar as AVT
import proto as PR
from avatar import ROOT


def skinned_part(Q, name, pred, mat):
    """Copie du maillage du corps Quaternius limitee aux faces dont tous les sommets (repos, repere AV) verifient pred ;
    poids de peau recopies, suit l'armature."""
    src = Q['body']
    me = PR.region_faces(src, pred); me.materials.clear(); me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); Q['coll'].objects.link(ob); ob.matrix_world = ROOT
    for vg in src.vertex_groups: ob.vertex_groups.new(name=vg.name)
    srcv = {tuple(round(c, 6) for c in v.co): v.index for v in src.data.vertices}
    for v in me.vertices:
        si = srcv.get(tuple(round(c, 6) for c in v.co))
        if si is None: continue
        for g in src.data.vertices[si].groups: ob.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
    for p in me.polygons: p.use_smooth = True
    m = ob.modifiers.new('arm', 'ARMATURE'); m.object = Q['arm']
    return ob



STYLES = {  # id de coiffure du jeu -> (fichier du pack, transformation)
    'court': ('Hair_SimpleParted', None), 'boucle': ('Hair_SimpleParted', 'curl'), 'long': ('Hair_Long', 'wave'),
    'queue': ('Hair_Long', 'pony'), 'chignon': ('Hair_Buns', 'bun'), 'carre': ('Hair_Long', 'bob'), 'rase': ('Hair_Buzzed', 'buzz'),
}


def _islands(bm):
    seen = set(); out = []
    for v in bm.verts:
        if v.index in seen: continue
        st = [v]; seen.add(v.index); comp = []
        while st:
            x = st.pop(); comp.append(x)
            for e in x.link_edges:
                o = e.other_vert(x)
                if o.index not in seen: seen.add(o.index); st.append(o)
        out.append(comp)
    return out


def hair_bbox(me):
    xs = [v.co for v in me.vertices]
    return V((min(c.x for c in xs), min(c.y for c in xs), min(c.z for c in xs))), V((max(c.x for c in xs), max(c.y for c in xs), max(c.z for c in xs)))


def restyle(Q, mode, zh):
    """Transformations a la main des maillages de cheveux du pack (coordonnees de repos, repere AV : +Y devant)."""
    hm = Q['hair']; me = hm.data; s = Q['s']; lo, hi = hair_bbox(me); ctr = (lo + hi) / 2
    if mode == 'bob':      # carre : la coiffure longue coupee a hauteur de menton, pointes arrondies vers l'exterieur, qui reposent sur le col
        bm = bmesh.new(); bm.from_mesh(me)
        rng = hi.z - lo.z; cut = lo.z + rng * 0.42
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(v.co.z > cut for v in f.verts)], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        for v in bm.verts:
            w = max(0.0, min(1.0, (cut + 0.075 * rng - v.co.z) / (0.075 * rng)))   # 0 -> 1 sur les derniers 7,5 % de hauteur
            w = w * w * (3 - 2 * w)
            dx, dy = v.co.x - ctr.x, v.co.y - ctr.y; r = math.hypot(dx, dy) or 1.0
            v.co.x += dx / r * 0.020 * s * w; v.co.y += dy / r * 0.020 * s * w; v.co.z += 0.006 * s * w
        bm.to_mesh(me); bm.free()
    elif mode == 'pony':   # queue de cheval haute : les meches du bas (sous l'oreille) sont rassemblees et remontees au sommet de l'arriere du crane ; la nuque reste degagee
        rng = hi.z - lo.z; cut = lo.z + rng * 0.50; span = 0.20 * rng
        ytar = lo.y - 0.028 * s; lift = 0.30 * rng
        for v in me.vertices:
            w = max(0.0, min(1.0, (cut - v.co.z) / span)); w = w * w * (3 - 2 * w)
            if w <= 0: continue
            f = max(0.0, min(1.0, (v.co.z - lo.z) / (cut - lo.z)))
            v.co.x *= (1 - 0.72 * w) * (0.55 + 0.45 * f)       # la queue s'affine vers les pointes
            v.co.y += (ytar - v.co.y) * 0.70 * w
            v.co.z = v.co.z + lift * w - (cut - v.co.z) * 0.55 * w     # la queue part du haut de l'arriere du crane et descend plus bas que les epaules
    elif mode == 'bun':    # chignon : on garde un seul des deux chignons, ramene au centre du dos de la tete
        bm = bmesh.new(); bm.from_mesh(me)
        kill = []; move = []
        for comp in _islands(bm):
            xs = [v.co.x for v in comp]; ys = [v.co.y for v in comp]
            if min(abs(x) for x in xs) > 0.045 * s and sum(ys) / len(ys) < ctr.y - 0.03 * s:
                cx = sum(xs) / len(xs)
                if cx < 0: kill += comp
                else: move.append((comp, cx))
        for comp, cx in move:
            for v in comp: v.co.x -= cx; v.co.z += 0.012 * s
        bmesh.ops.delete(bm, geom=kill, context='VERTS')
        bm.to_mesh(me); bm.free()
    elif mode == 'curl':   # boucle : volume + bruit fin, adouci par la subdivision
        for v in me.vertices: v.co = ctr + (v.co - ctr) * 1.12
        sub = hm.modifiers.new('curl_sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 2
        t = bpy.data.textures.new('curl_n', 'CLOUDS'); t.noise_scale = 0.028; t.noise_depth = 1
        d = hm.modifiers.new('curl', 'DISPLACE'); d.texture = t; d.strength = 0.020; d.mid_level = 0.5; d.texture_coords = 'LOCAL'; d.direction = 'NORMAL'
    elif mode == 'wave':   # long : meches ondulees (se distingue du carre et de la queue)
        rng = hi.z - lo.z
        for v in me.vertices:
            u = max(0.0, (lo.z + 0.55 * rng - v.co.z) / (0.55 * rng))
            v.co.x += math.sin(v.co.z / (0.07 * s) + v.co.y * 9.0) * 0.010 * s * u
            v.co.y += 0.012 * s * u * u
    elif mode == 'buzz':
        pass
    me.update()


def buzz_material(m, lo_z, skin_hex):
    """Cheveux ras : grain fin (bosses + variation de teinte) et teinte qui se rapproche de la peau vers la nuque et les tempes."""
    nt = m.node_tree; n = nt.nodes; L = nt.links
    b = [x for x in n if x.type == 'BSDF_PRINCIPLED'][0]
    mixn = [x for x in n if x.type == 'MIX'][0]
    noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 260; noise.inputs['Detail'].default_value = 4
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 1.6; bump.inputs['Distance'].default_value = 0.004
    L.new(noise.outputs['Fac'], bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.95
    try: b.inputs['Sheen Weight'].default_value = 0.0
    except Exception: pass
    # variation de teinte (grain)
    grain = n.new('ShaderNodeMix'); grain.data_type = 'RGBA'; grain.blend_type = 'MULTIPLY'
    cr = n.new('ShaderNodeMapRange'); cr.inputs['From Min'].default_value = 0.35; cr.inputs['From Max'].default_value = 0.75; cr.inputs['To Min'].default_value = 0.78; cr.inputs['To Max'].default_value = 1.18
    L.new(noise.outputs['Fac'], cr.inputs['Value'])
    g3 = n.new('ShaderNodeCombineColor'); L.new(cr.outputs['Result'], g3.inputs[0]); L.new(cr.outputs['Result'], g3.inputs[1]); L.new(cr.outputs['Result'], g3.inputs[2])
    grain.inputs['Factor'].default_value = 1.0
    neutral = n.new('ShaderNodeMix'); neutral.data_type = 'RGBA'; neutral.blend_type = 'MULTIPLY'; neutral.inputs['Factor'].default_value = 1.0
    nc = n.new('ShaderNodeRGB'); nc.outputs[0].default_value = (0.55, 0.92, 1.0, 1.0)   # retire le rouge sous les lumieres violettes
    L.new(mixn.outputs['Result'], neutral.inputs['A']); L.new(nc.outputs[0], neutral.inputs['B'])
    L.new(neutral.outputs['Result'], grain.inputs['A']); L.new(g3.outputs[0], grain.inputs['B'])
    # fondu vers la peau : en bas (nuque, tempes)
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs[0])
    mr = n.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = lo_z; mr.inputs['From Max'].default_value = lo_z + 0.050; mr.inputs['To Min'].default_value = 0.30; mr.inputs['To Max'].default_value = 0.0
    L.new(sep.outputs['Z'], mr.inputs['Value'])
    sk = n.new('ShaderNodeRGB'); sk.outputs[0].default_value = PR.srgb(skin_hex)
    fade = n.new('ShaderNodeMix'); fade.data_type = 'RGBA'; fade.blend_type = 'MIX'
    L.new(mr.outputs['Result'], fade.inputs['Factor']); L.new(grain.outputs['Result'], fade.inputs['A']); L.new(sk.outputs[0], fade.inputs['B'])
    L.new(fade.outputs['Result'], b.inputs['Base Color'])


def pony_tail(Q, M, P, off_pose):
    """Queue de cheval : tube conique attache en haut de la nuque, suit la tete."""
    s = Q['s']; lo, hi = hair_bbox(Q['hair'].data); ctr = (lo + hi) / 2
    yb = lo.y; zc = ctr.z + 0.012 * s
    path = [V((0, yb + 0.022 * s, zc + 0.025 * s)), V((0, yb - 0.004 * s, zc + 0.005 * s)), V((0, yb - 0.016 * s, zc - 0.050 * s)), V((0, yb - 0.018 * s, zc - 0.115 * s)), V((0, yb - 0.012 * s, zc - 0.175 * s))]
    rad = [(0.024 * s, 0.028 * s), (0.028 * s, 0.032 * s), (0.027 * s, 0.030 * s), (0.021 * s, 0.023 * s), (0.008 * s, 0.009 * s)]
    hx = PR.HAIR_COL[Q['hcolor']]
    mat = bpy.data.materials.new('pony'); mat.use_nodes = True; pb_ = mat.node_tree.nodes['Principled BSDF']
    c = PR.srgb(hx); pb_.inputs['Base Color'].default_value = (c[0] * 0.68, c[1] * 0.68, c[2] * 0.68, 1); pb_.inputs['Roughness'].default_value = 0.6
    A = AVT
    ob = A.add_obj('Q_headpony', A.tube(path, rad, hint=(1, 0, 0), n=14, pw=2.0), mat, Q['coll'], sub=(1, 2), cloth=0.004, pre=off_pose)
    # elastique
    A.add_obj('Q_headtie', A.tube([path[0] + V((0, -0.006 * s, 0.0)), path[0] + V((0, -0.022 * s, -0.006 * s))], [(0.037 * s, 0.040 * s), (0.037 * s, 0.040 * s)], hint=(1, 0, 0), n=14, cap0=True, cap1=True), Q['elastic'], Q['coll'], sub=(1, 1), pre=off_pose)
    return ob


def build_hybrid(sc, gender='Male', style='court', hcolor='brun', skin='s2', hoodie='creme', frame=0, off=(0, 0, 0), yaw=0.0, P=None, rim=40.0):
    hair, mode = STYLES[style]
    P = P or PR.P
    M = AVT.make_materials(); AVT._MATS.clear(); AVT._MATS.update(M)
    h = AVT._by_id(AVT.HOODIES, hoodie)
    AVT._set_color(M['hoodie'], h['base']); AVT._set_color(M['hoodie_d'], AVT._scale(h['base'], AVT.HOODIE_D_K)); AVT._set_color(M['cord'], AVT._scale(h['base'], (1.05, 1.05, 1.05)))
    body = AVT._coll(sc, 'AV_body'); AVT.build_body(body, M)
    arm_c = AVT._coll(sc, 'AV_arm_0'); AVT.build_forearm(arm_c, M, side=1, frame=frame)
    # Quaternius : on pose le squelette complet (pour que tete et mains suivent), puis on ne garde que tete et mains
    Q = PR.build_q(sc, gender, hair, hcolor, skin, hoodie, P)
    Q['hcolor'] = hcolor
    s = Q['s']; rb = Q['arm'].data.bones
    kz = rb['neck_01'].head_local.z / (1.52 * s); kx = abs(rb['hand_l'].head_local.x) / (0.706 * s)
    zh = lambda z: z * s * kz
    restyle(Q, mode, zh)
    if mode == 'buzz': buzz_material(Q['mats']['hair'], hair_bbox(Q['hair'].data)[0].z, PR.SKIN_COL[skin])
    PR.set_pose(Q, P, frame)
    em = bpy.data.materials.new('elastic'); em.use_nodes = True; em.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.05, 0.09, 1); Q['elastic'] = em
    head = skinned_part(Q, 'Q_head', lambda c: c.z > zh(1.50) and abs(c.x) < 0.115 * s * kx, Q['mats']['skin'])
    hands = skinned_part(Q, 'Q_hands', lambda c: abs(c.x) > 0.688 * s * kx, Q['mats']['skin'])
    # le corps Quaternius, lui, n'est pas rendu
    Q['body'].hide_render = True; Q['body'].hide_viewport = True
    PR.headphones(Q, M, P)
    # recalage de la tete sur le col de notre sweat : le cou Quaternius pose -> NECK_AV
    pb = Q['arm'].pose.bones
    neck = pb['neck_01'].head.copy()
    d = V(AVT.NECK_AV) - neck + V(off)
    Rz = Matrix.Rotation(radians(yaw), 4, 'Z')
    Tn = Matrix.Translation(V(AVT.NECK_AV)); Mfix = Tn @ Rz @ Tn.inverted() @ Matrix.Translation(d)
    for o in Q['coll'].objects:
        if o.name.startswith(('Q_head', 'Q_band', 'Q_cup', 'Q_cush', 'Q_trim', 'Q_plate')) or o is Q['hair'] or o is Q['eyes'] or o is Q['brows']:
            o.matrix_world = ROOT @ Mfix
    # mains : decalage = ecart entre le poignet Quaternius et le poignet de notre manche (a affiner)
    for o in (hands,): o.matrix_world = ROOT
    AVT.add_fill_lights(sc, Q['coll'])
    if rim:   # lumiere de contour : vient de l'ecran, derriere la tete vue de la camera, liee a la tete et aux mains seulement
        d = bpy.data.lights.new('AV_rim', 'AREA'); d.shape = 'RECTANGLE'; d.size = 0.9; d.size_y = 0.6; d.energy = rim; d.color = (0.55, 0.62, 1.0)
        o = bpy.data.objects.new('AV_rim', d); sc.collection.objects.link(o)
        o.location = ROOT @ V((0.45, 0.95, 1.75))
        o.rotation_euler = (ROOT @ V((0.0, 0.0, 1.2)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        o.light_linking.receiver_collection = Q['coll']
    PR.upd()
    return Q


if __name__ == '__main__':
    a = sys.argv[1:]
    opt = dict(gender='auto', style='court', hcolor='brun', skin='s2', hoodie='creme', frame=0, tag='t', dx=0.0, dy=0.0, dz=-0.055, yaw=0.0, rim=40.0, what='head,hand,full', res=1920, samples=64)
    i = 0
    while i < len(a):
        k = a[i].lstrip('-')
        if k in ('gender', 'style', 'hcolor', 'skin', 'hoodie', 'tag', 'what'): opt[k] = a[i + 1]
        elif k in ('frame', 'res', 'samples'): opt[k] = int(a[i + 1])
        else: opt[k] = float(a[i + 1])
        i += 2
    sc, cam, info = PR.make_scene(opt['res'], opt['samples'])
    if opt['gender'] == 'auto': opt['gender'] = 'Male' if opt['style'] in ('court', 'rase', 'boucle') else 'Female'
    Q = build_hybrid(sc, opt['gender'], opt['style'], opt['hcolor'], opt['skin'], opt['hoodie'], opt['frame'], (opt['dx'], opt['dy'], opt['dz']), opt['yaw'], rim=opt['rim'])
    os.makedirs('out', exist_ok=True)
    T = {}
    if 'full' in opt['what']: T['full'] = PR.render(sc, f"out/h_{opt['tag']}_full.png", 1920, opt['samples'])
    if 'head' in opt['what']: T['head'] = PR.render(sc, f"out/h_{opt['tag']}_head.png", 1920, opt['samples'], PR.HEAD, 2.5)
    if 'hand' in opt['what']: T['hand'] = PR.render(sc, f"out/h_{opt['tag']}_hand.png", 1920, opt['samples'], PR.HAND, 2.5)
    print('TIMES', opt['tag'], {k: round(v, 1) for k, v in T.items()}, flush=True)
