"""Prototype comparatif : corps Quaternius « Universal Base Characters » (CC0) a la place de l'avatar procedural.

  python proto.py <rendu> [--gender m|f] [--hair Hair_SimpleParted] [--hcolor brun] [--res 960] [--samples 32]
                  [--region x0,y0,x1,y1 --zoom 2.5] [--out out/xxx.png] [--ver N]
Tout est dans le repere AV de avatar.py (origine = centre d'assise au sol, +Y = regard, +X = droite) ; ROOT le place dans le monde.
"""
import sys, os, math, time, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
from math import radians, sin, cos, pi
from mathutils import Vector as V, Matrix, Quaternion
import common, room
import avatar as AVT
from avatar import ROOT, srgb

D = os.environ.get('UBC_DIR', '')   # dossier du pack « Universal Base Characters [Standard] » (Quaternius, CC0), non versionné : voir LISEZ-MOI.md
if not os.path.isdir(D):
    raise SystemExit("proto.py : définir UBC_DIR vers le dossier « Universal Base Characters[Standard] » du pack Quaternius (voir tools/blender/hybride/LISEZ-MOI.md).")
if not D.endswith('/'): D += '/'
BODY = D + "Base Characters/Godot - UE/Superhero_%s_FullBody.gltf"
HAIRD = D + "Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/"
TEX = D + "Base Characters/Textures/"
HAIRTEX = D + "Hairstyles/Textures/"

HAIR_COL = dict(noir='#4b4458', brun='#7d5d4e', blond='#d9bd84', roux='#c4663a', gris='#bcb9cc')
SKIN_COL = dict(s1='#efcfb0', s2='#d6a27c', s3='#b0805a', s4='#8a5c40', s5='#6a4632')

# parametres d'aspect (iteres)
P = dict(
    scale=0.87,          # echelle globale (le Superhero fait 1,82 m)
    shoulder_k=0.70,     # amincissement lateral du torse (os de colonne, direction X)
    chest_depth_k=0.88,  # profondeur du torse
    lean=11.0,           # inclinaison du buste vers le clavier (degres, cumulee sur 3 os)
    hood_puff=0.042, smooth=8, hem=0.70, ring_rx=0.075, ring_ry=0.07, arm_puff=0.016, leg_puff=0.014,
    hip=(0.0, -0.045, 0.600), head_k=1.08, ring_dz=-0.03,
)


# ---------------------------------------------------------------- scene
def make_scene(res, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    cam = common.setup_camera(sc); common.setup_world(sc); common.setup_cycles(sc, samples)
    r = sc.render; r.resolution_x = res; r.resolution_y = res * 9 // 16; r.resolution_percentage = 100
    r.film_transparent = False; r.dither_intensity = 1.0
    c = sc.cycles; c.max_bounces = 6; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transmission_bounces = 6; c.transparent_max_bounces = 12
    c.sample_clamp_indirect = 4.0; c.sample_clamp_direct = 0; c.caustics_reflective = False; c.caustics_refractive = False
    c.use_adaptive_sampling = True; c.adaptive_threshold = 0.01; c.denoising_use_gpu = False
    sc.view_layers[0].use_pass_combined = True
    info = room.build_room(sc)
    return sc, cam, info


def set_border(sc, bb):
    x0, y0, x1, y1 = bb; r = sc.render
    r.use_border = True; r.use_crop_to_border = False
    r.border_min_x = x0 / common.W; r.border_max_x = x1 / common.W
    r.border_min_y = 1 - y1 / common.H; r.border_max_y = 1 - y0 / common.H


# ---------------------------------------------------------------- materiaux
def load_img(path):
    return bpy.data.images.load(path, check_existing=True)


def skin_mat(gender, skin):
    m = bpy.data.materials.new('Q_skin'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); L = nt.links
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled')
    t = n.new('ShaderNodeTexImage')
    t.image = load_img(TEX + ('T_Superhero_Male_Ligh.png' if gender == 'Male' else 'T_Superhero_Female_Light_BaseColor.png'))
    t.image.colorspace_settings.name = 'sRGB'
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
    tint = n.new('ShaderNodeRGB'); tint.name = 'SKINTINT'
    # la texture est un orange moyen (~ #d9a37f) : on la normalise puis on teinte pour le teint voulu
    tint.outputs[0].default_value = srgb(SKIN_COL[skin])
    norm = n.new('ShaderNodeVectorMath'); norm.operation = 'MULTIPLY'; norm.inputs[1].default_value = (1.35, 1.0, 0.8)
    L.new(t.outputs['Color'], mix.inputs['A']); L.new(tint.outputs[0], mix.inputs['B'])
    # melange : 55 % de la texture (details d'ombrage cuits : visage, mains), 45 % de teinte plate
    mix2 = n.new('ShaderNodeMix'); mix2.data_type = 'RGBA'; mix2.inputs['Factor'].default_value = 0.88
    L.new(mix.outputs['Result'], mix2.inputs['A']); L.new(tint.outputs[0], mix2.inputs['B'])
    L.new(mix2.outputs['Result'], b.inputs['Base Color']); L.new(b.outputs[0], out.inputs[0])
    b.inputs['Roughness'].default_value = 0.52
    for k, v in (('Subsurface Weight', 0.0), ('Subsurface Radius', (0.9, 0.35, 0.2)), ('Subsurface Scale', 0.02)):
        try: b.inputs[k].default_value = v
        except Exception: pass
    return m


def eye_mat():
    m = bpy.data.materials.new('Q_eyes'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); L = nt.links
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled'); t = n.new('ShaderNodeTexImage')
    t.image = load_img(D + 'Base Characters/Godot - UE/T_Eye_Brown.png')
    L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(b.outputs[0], out.inputs[0]); b.inputs['Roughness'].default_value = 0.25
    return m


def hair_mat(name, tex, color):
    """Texture de meches (gris-blanc) multipliee par la teinte : la couleur est un seul noeud RGB 'HAIRTINT'."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); L = nt.links
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled'); t = n.new('ShaderNodeTexImage')
    t.image = load_img(HAIRTEX + tex)
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
    tint = n.new('ShaderNodeRGB'); tint.name = 'HAIRTINT'; tint.outputs[0].default_value = srgb(color)
    gain = n.new('ShaderNodeMath'); gain.operation = 'MULTIPLY'
    L.new(t.outputs['Color'], mix.inputs['A']); L.new(tint.outputs[0], mix.inputs['B'])
    L.new(mix.outputs['Result'], b.inputs['Base Color']); L.new(b.outputs[0], out.inputs[0])
    b.inputs['Roughness'].default_value = 0.62
    try: b.inputs['Sheen Weight'].default_value = 0.25; b.inputs['Sheen Tint'].default_value = srgb('#b9a6ff')
    except Exception: pass
    return m


# ---------------------------------------------------------------- helpers de pose (espace armature == AV)
def upd(): bpy.context.view_layer.update()


def pose_translate(pb, d):
    pb.matrix = Matrix.Translation(d) @ pb.matrix; upd()


def pose_rotate(pb, axis, deg, pivot=None):
    """Rotation de l'os autour de `pivot` (par defaut sa tete), axe en espace armature."""
    h = V(pivot) if pivot is not None else pb.head.copy()
    R = Matrix.Rotation(radians(deg), 4, V(axis).normalized())
    T = Matrix.Translation(h)
    pb.matrix = T @ R @ T.inverted() @ pb.matrix; upd()


def aim(pb, child, target):
    """Oriente `pb` de facon que le vecteur tete(pb)->tete(child) pointe vers `target`."""
    h = pb.head.copy(); cur = (child.head - h).normalized(); want = (V(target) - h).normalized()
    q = cur.rotation_difference(want)
    T = Matrix.Translation(h)
    pb.matrix = T @ q.to_matrix().to_4x4() @ T.inverted() @ pb.matrix; upd()


def twist(pb, child, deg):
    axis = (child.head - pb.head).normalized()
    pose_rotate(pb, axis, deg)


def two_bone(root_pb, mid_pb, end_pb, target, pole, l1=None, l2=None):
    """IK analytique : place la tete de `end_pb` en `target`, le genou/coude vers `pole`."""
    R = root_pb.head.copy()
    l1 = l1 or (mid_pb.head - R).length; l2 = l2 or (end_pb.head - mid_pb.head).length
    T = V(target); d = T - R; Dl = d.length; d.normalize()
    Dl = min(Dl, (l1 + l2) * 0.999)
    a = (l1 * l1 - l2 * l2 + Dl * Dl) / (2 * Dl); h = math.sqrt(max(l1 * l1 - a * a, 1e-9))
    pv = V(pole) - d * V(pole).dot(d); pv.normalize()
    K = R + d * a + pv * h
    aim(root_pb, mid_pb, K)
    aim(mid_pb, end_pb, R + d * Dl)


# ---------------------------------------------------------------- import
def import_gltf(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def kill(o):
    bpy.data.objects.remove(o, do_unlink=True)


def build_q(sc, gender='Male', hair='Hair_SimpleParted', hcolor='brun', skin='s2', hoodie='creme', P=P, brow=True, headphones=True):
    s = P['scale'] * (P.get('fem_k', 1.07) if gender == 'Female' else 1.0)
    coll = bpy.data.collections.new('Q'); sc.collection.children.link(coll)
    new = [o for o in import_gltf(BODY % gender)]
    for o in list(new):
        if o.type == 'MESH' and o.name.startswith('Icosphere'): new.remove(o); kill(o)
    arm = [o for o in new if o.type == 'ARMATURE'][0]
    meshes = [o for o in new if o.type == 'MESH']
    body = [o for o in meshes if o.name.startswith('SuperHero') or o.name.startswith('Superhero')][0]
    eyes = [o for o in meshes if o.name.startswith('Eyes')][0]; brows = [o for o in meshes if o.name.startswith('Eyebrows')][0]
    # -- hair
    hnew = import_gltf(HAIRD + hair + '.gltf')
    harm = [o for o in hnew if o.type == 'ARMATURE'][0]
    hmesh = [o for o in hnew if o.type == 'MESH'][0]
    for o in list(hnew):
        if o.type == 'MESH' and o.name.startswith('Icosphere'): hnew.remove(o); kill(o)
    for m in hmesh.modifiers:
        if m.type == 'ARMATURE': m.object = arm
    hmesh.parent = arm
    kill(harm)
    allm = [body, eyes, brows, hmesh]
    for o in allm:
        for c in list(o.users_collection): c.objects.unlink(o)
        coll.objects.link(o)
    for c in list(arm.users_collection): c.objects.unlink(arm)
    coll.objects.link(arm)
    # -- materiaux
    sk = skin_mat(gender, skin); body.data.materials.clear(); body.data.materials.append(sk)
    eyes.data.materials.clear(); eyes.data.materials.append(eye_mat())
    hm = hair_mat('Q_hair', 'T_Hair_1_BaseColor.png' if hair in ('Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Beard') else 'T_Hair_2_BaseColor.png', HAIR_COL[hcolor])
    hmesh.data.materials.clear(); hmesh.data.materials.append(hm)
    bm_ = hair_mat('Q_brow', 'T_Hair_1_BaseColor.png', HAIR_COL[hcolor]); brows.data.materials.clear(); brows.data.materials.append(bm_)
    for o in allm:
        for p in o.data.polygons: p.use_smooth = True
    # -- echelle / orientation : on applique, de sorte que coordonnees de donnees == repere AV
    arm.parent = None
    for o in allm: o.parent = None
    for o in [arm] + allm:
        o.location = (0, 0, 0); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, pi); o.scale = (s, s, s)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [arm] + allm: o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [arm] + allm: o.matrix_world = ROOT
    upd()
    return dict(coll=coll, arm=arm, body=body, eyes=eyes, brows=brows, hair=hmesh, mats=dict(skin=sk, hair=hm, brow=bm_), gender=gender, s=s)


# ---------------------------------------------------------------- pose assise
def set_pose(Q, P=P, frame=0, hands=True):
    arm = Q['arm']; pb = arm.pose.bones; s = Q['s']
    for b in pb: b.rotation_mode = 'QUATERNION'; b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0); b.scale = (1, 1, 1)
    upd()
    X = V((1, 0, 0)); Y = V((0, 1, 0)); Z = V((0, 0, 1))
    fem = Q['gender'] == 'Female'
    # amincissement : echelle des os de colonne dans la direction laterale, enfants sans heritage d'echelle
    for n in ('clavicle_l', 'clavicle_r', 'neck_01', 'Head', 'spine_01', 'spine_02', 'spine_03', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'):
        pb[n].bone.inherit_scale = 'NONE'
    sk = P['shoulder_k'] * (1.04 if fem else 1.0)
    def scale_perp(name, kx, kd=None):
        """echelle des axes locaux PERPENDICULAIRES a l'os : kx pour l'axe le plus lateral, kd (defaut kx) pour l'autre."""
        b = pb[name]; m3 = b.bone.matrix_local.to_3x3(); sc3 = [1.0, 1.0, 1.0]
        ylocal = 1
        for i in (0, 2):
            ax = m3.col[i]
            sc3[i] = kx if abs(ax.x) >= abs(ax.y) and abs(ax.x) >= abs(ax.z) else (kd if kd is not None else kx)
        b.scale = tuple(sc3)
    def scale_spine(name, kw, kd):
        b = pb[name]; m3 = b.bone.matrix_local.to_3x3(); sc3 = [1.0, 1.0, 1.0]
        for i in range(3):
            ax = m3.col[i]
            if abs(ax.x) > 0.7: sc3[i] = kw
            elif abs(ax.y) > 0.7: sc3[i] = kd
        b.scale = tuple(sc3)
    for n, kk in (('spine_01', P.get('waist_k', 1.16)), ('spine_02', 1.0), ('spine_03', 1.0)): scale_spine(n, sk * kk, P['chest_depth_k'])
    if P.get('head_k', 1.0) != 1.0: pb['Head'].scale = (P['head_k'],) * 3
    ka = P.get('arm_k', 0.74)
    for suf in ('l', 'r'):
        scale_perp('upperarm_' + suf, ka); scale_perp('lowerarm_' + suf, P.get('fore_k', 0.85))
        scale_perp('thigh_' + suf, P.get('thigh_k', 0.88)); scale_perp('calf_' + suf, P.get('calf_k', 0.9))
    upd()
    # bassin : place sur l'assise
    hip = V(P['hip']); cur = pb['pelvis'].head.copy()
    pose_translate(pb['pelvis'], hip - cur)
    # buste incline vers l'avant (axe X : positif = le haut part vers +Y)
    for n in ('spine_01', 'spine_02', 'spine_03'):
        pose_rotate(pb[n], X, -P['lean'] / 3.0)
    # cou et tete : tourne vers l'ecran (yaw negatif = vers la droite de l'avatar), regard legerement vers le bas
    pose_rotate(pb['neck_01'], Z, -8.0)
    pose_rotate(pb['neck_01'], X, -3.0)
    pose_rotate(pb['Head'], Z, -14.0)
    pose_rotate(pb['Head'], X, +(P['lean'] * 0.55))   # redresse la tete (le buste est penche)
    pose_rotate(pb['Head'], X, -2.0)
    # jambes : cuisses vers le genou, tibias vers le pied pose au sol
    for sx, suf in ((-1, 'l'), (1, 'r')):
        # AV : le cote 'l' est a x<0
        th, ca, ft, ba = pb['thigh_' + suf], pb['calf_' + suf], pb['foot_' + suf], pb['ball_' + suf]
        hipw = th.head.copy()
        ankle = V((hipw.x * 1.02, 0.46, 0.085 * s + 0.012))
        two_bone(th, ca, ft, ankle, pole=V((0.12 * sx, 1.0, 0.45)))
        # pied a plat : la pointe du pied vers l'avant
        aim(ft, ba, ft.head + V((0.0, 0.125, -0.045)))
        aim(ba, pb['ball_leaf_' + suf], ba.head + V((0.0, 0.07, 0.0)))
    # bras : IK vers les poignets sur le clavier, coude vers l'exterieur et le bas
    FP = AVT.FRAME_PARAM[frame]
    for sx, suf in ((1, 'r'), (-1, 'l')):
        ua, la, hd = pb['upperarm_' + suf], pb['lowerarm_' + suf], pb['hand_' + suf]
        # cote AV +X = 'l' ou 'r' ? le gltf est de face (-Y) ; apres rotation Z 180, 'l' est a x<0 (verifie par head.x)
        side = 1 if ua.head.x > 0 else -1
        wx = 0.125 * side
        dz = FP['dz'] if side > 0 else 0.0
        dy = FP['dy'] if side > 0 else 0.0
        wrist = V((wx, 0.335 + dy * 0.5, 0.826 + dz))
        two_bone(ua, la, hd, wrist, pole=V((1.0 * side, -0.35, -0.55)))
        # pronation : paume vers le bas (repartie entre avant-bras et main)
        n_rest = V((0, 0, -1))
        nl = hd.bone.matrix_local.to_3x3().inverted() @ n_rest      # normale de la paume dans le repere local de l'os (repos)
        # le repos a ete transforme (rot 180) : on lit la normale dans l'etat de repos reel du donnees
        nl = (hd.bone.matrix_local.to_3x3().inverted() @ V((0, 0, -1)))
        now = (hd.matrix.to_3x3() @ nl).normalized()
        axis = (hd.head - la.head).normalized()
        a = now - axis * now.dot(axis); b_ = V((0, 0, -1)) - axis * V((0, 0, -1)).dot(axis)
        ang = math.degrees(a.angle(b_)) if a.length > 1e-4 and b_.length > 1e-4 else 0.0
        sgn = 1 if axis.dot(a.cross(b_)) > 0 else -1
        phi = sgn * ang
        twist(la, hd, phi * 0.35)
        twist(hd, [c for c in hd.children if c.name.startswith('middle_01')][0], phi * 0.65)
        # main : suit l'avant-bras, legerement cassee vers le bas
        mid = [c for c in hd.children if c.name.startswith('middle_01')][0]
        aim(hd, mid, hd.head + (V((0.02 * -side, 1.0, -0.05))).normalized() * 0.2)
        if hands:
            for fn, curl in (('index', (-10, -22, -20)), ('middle', (-12, -26, -20)), ('ring', (-14, -28, -22)), ('pinky', (-16, -30, -24))):
                press = FP['press']
                extra = 0
                if press is not None and ['index', 'middle', 'ring', 'pinky'][min(press, 3)] == fn: extra = -9
                chain = [pb[f'{fn}_0{k}_{suf}'] for k in (1, 2, 3)]
                for bone, c in zip(chain, curl):
                    # axe lateral de la main (X AV) ; negatif = bout des doigts vers le bas
                    pose_rotate(bone, X, c + extra * (0.6 if bone is chain[0] else 1.0))
            th1, th2, th3 = [pb[f'thumb_0{k}_{suf}'] for k in (1, 2, 3)]
            pose_rotate(th1, Z, 14 * -side); pose_rotate(th1, X, -10)
            pose_rotate(th2, X, -14); pose_rotate(th3, X, -10)
    upd()


# ---------------------------------------------------------------- habits
def region_faces(obj, pred):
    """Copie du maillage ne gardant que les faces dont TOUS les sommets (repos, repere AV) verifient pred(co)."""
    me = obj.data.copy(); bm = bmesh.new(); bm.from_mesh(me)
    for f in list(bm.faces):
        if not all(pred(v.co) for v in f.verts): bm.faces.remove(f)
    for v in list(bm.verts):
        if not v.link_faces: bm.verts.remove(v)
    bm.to_mesh(me); bm.free()
    return me


def cloth_obj(Q, name, pred, mat, puff, puff_vg=None, sub=2, thick=0.010, noise=0.006, noise_scale=0.075, mats=None, smooth=0, smooth_vg=None):
    src = Q['body']
    me = region_faces(src, pred); me.materials.clear(); me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); Q['coll'].objects.link(ob)
    ob.matrix_world = ROOT
    # groupes de sommets (poids de peau) recopies par indices : on les rebatit par proximite exacte (memes coordonnees)
    for vg in src.vertex_groups: ob.vertex_groups.new(name=vg.name)
    # on recopie les poids en passant par un mapping de coordonnees
    srcv = {tuple(round(c, 6) for c in v.co): v.index for v in src.data.vertices}
    for v in me.vertices:
        si = srcv.get(tuple(round(c, 6) for c in v.co))
        if si is None: continue
        for g in src.data.vertices[si].groups:
            ob.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
    for p in me.polygons: p.use_smooth = True
    m = ob.modifiers.new('arm', 'ARMATURE'); m.object = Q['arm']
    # poids de gonflement : vertex group 'puff' (valeur par sommet donnee par puff_vg(co))
    vsw = ob.vertex_groups.new(name='smoothw')
    for v in me.vertices: vsw.add([v.index], max(0.0, min(1.0, smooth_vg(v.co) if smooth_vg else 1.0)), 'REPLACE')
    vg = ob.vertex_groups.new(name='puff')
    for v in me.vertices: vg.add([v.index], max(0.0, min(1.0, puff_vg(v.co) if puff_vg else 1.0)), 'REPLACE')
    if smooth:
        sm_ = ob.modifiers.new('smooth', 'SMOOTH'); sm_.factor = 0.8; sm_.iterations = int(smooth); sm_.vertex_group = 'smoothw'
    d = ob.modifiers.new('inflate', 'DISPLACE'); d.direction = 'NORMAL'; d.strength = puff; d.mid_level = 0.0; d.vertex_group = 'puff'
    s1 = ob.modifiers.new('sub', 'SUBSURF'); s1.levels = 1; s1.render_levels = sub
    if noise:
        t = bpy.data.textures.new(name + '_n', 'CLOUDS'); t.noise_scale = noise_scale; t.noise_depth = 2
        d2 = ob.modifiers.new('folds', 'DISPLACE'); d2.texture = t; d2.strength = noise; d2.mid_level = 0.5; d2.texture_coords = 'LOCAL'; d2.direction = 'NORMAL'
    so = ob.modifiers.new('solid', 'SOLIDIFY'); so.thickness = thick; so.offset = 1.0
    return ob


def build_clothes(Q, M, P=P):
    s = Q['s']
    sm = lambda a, b, x: max(0.0, min(1.0, (x - a) / (b - a)))
    # coordonnees de repos (AV) : z (hauteur), |x|, y.  Le torse debout : pelvis z = 0.949 s, cou z = 1.52 s
    rb = Q['arm'].data.bones
    kz = rb['neck_01'].head_local.z / (1.52 * s)           # le squelette feminin est plus petit : on remet les seuils a l'echelle
    kx = abs(rb['hand_l'].head_local.x) / (0.706 * s)
    zh = lambda z: z * s * kz
    # --- sweat : torse + manches (jusqu'au poignet), sans cou ni mains
    def hood_pred(c):
        ax = abs(c.x)
        if ax > 0.688 * s * kx: return False                  # mains
        if c.z > zh(1.43) and c.x * c.x + (c.y - 0.010 * s) ** 2 < (0.085 * s * kx) ** 2: return False
        if c.z > zh(1.56) and ax < 0.12 * s * kx: return False   # tete
        if ax < 0.30 * s * kx: return c.z > zh(P.get('hem', 0.80))
        return c.z > zh(1.20) and c.z < zh(1.60)           # bras (T-pose a z ~ 1.456)
    def hood_puff(c):
        ax = abs(c.x)
        base = 0.85 + 0.15 * sm(zh(0.87), zh(1.10), c.z)
        return (base + 0.15 * (1 - sm(zh(0.80), zh(1.0), c.z))) * (1.0 - 0.25 * sm(0.20 * s, 0.45 * s, ax))
    hood = cloth_obj(Q, 'Q_hoodie', hood_pred, M['hoodie'], puff=P['hood_puff'], puff_vg=hood_puff, thick=0.009, noise=0.006, smooth=P.get('smooth', 0), smooth_vg=lambda c: sm(zh(0.90), zh(1.15), c.z))
    # --- epaules : petits volumes de tissu qui recouvrent la jonction manche / torse
    pbn = Q['arm'].pose.bones
    for suf in ('l', 'r'):
        h = pbn['upperarm_' + suf].head.copy()
        dsx = 1 if h.x > 0 else -1
        A_ = AVT
        A_.add_obj('Q_deltoid_' + suf, A_.ellipsoid(h + V((dsx * 0.012, -0.004, 0.012)), (P.get('delt_r', 0.082),) * 3, seg=16, rings=10), M['hoodie'], Q['coll'], sub=(1, 2), cloth=0.007)
    # --- poignets cotes
    for suf in ('l', 'r'):
        hd = pbn['hand_' + suf]; la = pbn['lowerarm_' + suf]
        dirv = (hd.head - la.head).normalized(); sd = 1 if hd.head.x > 0 else -1
        A_ = AVT
        A_.add_obj('Q_cuff_' + suf, A_.tube([hd.head - dirv * 0.040, hd.head + dirv * 0.004], [(0.043, 0.040), (0.040, 0.038)], hint=(0, 0, 1), n=14, cap0=False, cap1=False), M['hoodie_d'], Q['coll'], sub=(1, 2))
    # --- pantalon : bassin et jambes, sans les pieds
    def pant_pred(c): return zh(0.095) < c.z < zh(1.12) and abs(c.x) < 0.40 * s * kx
    def pant_puff(c): return 0.75 + 0.25 * sm(zh(0.2), zh(0.55), c.z)
    pants = cloth_obj(Q, 'Q_pants', pant_pred, M['pants'], puff=P['leg_puff'], puff_vg=pant_puff, thick=0.008, noise=0.0035)
    # --- chaussures
    def shoe_pred(c): return c.z < zh(0.112) and abs(c.x) < 0.40 * s * kx
    shoes = cloth_obj(Q, 'Q_shoes', shoe_pred, M['shoe'], puff=0.010, thick=0.008, noise=0.0)
    return hood, pants, shoes


def N_world(Q):
    pb = Q['arm'].pose.bones
    return pb


def build_hood_parts(Q, M, P=P):
    """Capuche baissee : bourrelet de col autour de la base du cou, tas de tissu dans le dos, cordons, col interieur."""
    pb = Q['arm'].pose.bones; A = AVT; coll = Q['coll']
    neck = pb['neck_01'].head.copy(); sp3 = pb['spine_03'].head.copy()
    up = (neck - sp3).normalized(); fwd = V((0, up.z, -up.y)).normalized() if False else V((0, 1, 0))
    lean = math.atan2(up.y, up.z)
    Rx = Matrix.Rotation(-lean, 4, 'X')
    base = Matrix.Translation(neck + V((0, P.get('ring_dy', 0.0), P.get('ring_dz', -0.02)))) @ Rx
    # bourrelet : tore a section variable, plus gros dans le dos (la capuche retombe)
    cen = []; outs = []; sides = []; Aa = []; B = []; nseg = 24
    rx0, ry0 = P.get('ring_rx', 0.092), P.get('ring_ry', 0.082)
    for i in range(nseg):
        ph = 2 * pi * i / nseg; sx_, cy = sin(ph), cos(ph); back = max(0.0, -cy)
        rx = rx0 + 0.020 * back; ry = ry0 + 0.030 * back
        c = V((sx_ * rx, cy * ry - 0.010 * back, -0.030 * back * back))
        cen.append(c); outs.append(V((sx_ * rx, cy * ry, 0)).normalized()); sides.append(V((0, 0, 1)))
        Aa.append(0.026 + 0.030 * back + 0.006 * abs(sx_)); B.append(0.030 + 0.024 * back)
    if P.get('ring', 0.0): A.add_obj('Q_hood_collar', A.loop(cen, outs, sides, Aa, B, n=12, pw=2.2), M['hoodie'], coll, sub=(1, 2), cloth=0.010, pre=base)
    # tas de tissu : deux ellipsoides superposes sur le haut du dos, sous le col
    pile = A.ellipsoid((0, -0.135, -0.030), (0.092, 0.040, 0.040), rot=Matrix.Rotation(radians(-10), 3, 'X'), seg=18, rings=10)
    A.add_obj('Q_hood_pile', pile, M['hoodie'], coll, sub=(1, 2), cloth=0.018, pre=base)
    for sx in (-1, 1):
        A.add_obj(f'Q_cord{sx}', A.tube([V((sx * 0.050, 0.075, -0.01)), V((sx * 0.058, 0.115, -0.11)), V((sx * 0.062, 0.125, -0.26)), V((sx * 0.064, 0.120, -0.34))],
                                        [0.0055] * 4, n=8), M['cord'], coll, sub=(1, 1), pre=base)
        A.add_obj(f'Q_aglet{sx}', A.rounded_cyl((sx * 0.064, 0.120, -0.325), (sx * 0.065, 0.119, -0.365), 0.0075, n=8), M['metal'], coll, sub=(1, 1), pre=base)
    return base


def pocket(Q, M, P=P):
    pb = Q['arm'].pose.bones
    A = AVT
    # poche kangourou : devant du bas du torse, calee sur la position reelle de spine_01
    c = pb['spine_01'].head.copy()
    return A.add_obj('Q_pocket', A.box((0, c.y + 0.115, c.z - 0.02), (0.27, 0.028, 0.10)), M['hoodie_d'], Q['coll'], sub=(1, 2), crease=0.55)


def headphones(Q, M, P=P):
    """Casque de avatar.py (arceau, coques, coussins, liseres) reutilise : positionne sur la tete posee (os Head)."""
    pb = Q['arm'].pose.bones; A = AVT; coll = Q['coll']
    hd = pb['Head']
    # centre de crane de reference (avatar.py) : HEAD_C=(0,0.03,1.18), hauteur 0.242.  Quaternius : tete de 0.23*s environ
    # os Head : tete a z=1.60 s (base du crane) ; centre du crane ~ 0.115 s au-dessus, un peu en arriere de la tete de l'os (y).
    k = Q['s'] * 1.0 * P.get('hp_k', 1.03)
    rest = Q['arm'].data.bones['Head']
    hc_rest = rest.head_local + V((0, 0.0 if Q['gender'] == 'Male' else 0.0, 0.108 * Q['s'])) + V((0, P.get('hp_dy', 0.0), 0))
    Mp = hd.matrix @ rest.matrix_local.inverted()     # deplacement rigide de la tete par la pose
    pre = Mp @ Matrix.Translation(hc_rest) @ Matrix.Scale(k, 4) @ Matrix.Translation(-AVT.HEAD_C)
    mats = M
    big = P.get('hp_big', 1.0)
    def band(kx, kz, name):
        path = []
        for deg in range(-72, 73, 12):
            t = radians(deg)
            path.append(V((0.0 + 0.093 * kx * sin(t), 0.015 - 0.012 * (1 - cos(t)), 1.180 + 0.152 * kz * cos(t))))
        left = [V((-0.111, 0.018, 1.205)), V((-0.121, 0.020, 1.185))]; right = [V((0.111, 0.018, 1.205)), V((0.121, 0.020, 1.185))]
        path = [left[1], left[0]] + path + [right[0], right[1]]
        rad = [(0.012, 0.007)] * 2 + [(0.012 + 0.006 * cos(radians(d)) ** 2, 0.0065 + 0.003 * cos(radians(d)) ** 2) for d in range(-72, 73, 12)] + [(0.012, 0.007)] * 2
        A.add_obj(f'Q_{name}', A.tube(path, rad, hint=(0, 1, 0), n=10, pw=3.0), M['phone'], coll, sub=(1, 2), pre=pre)
        pad = [V((0.062 * kx * sin(radians(d)) * 1.2, 0.015, 1.180 + 0.134 * kz * cos(radians(d)))) for d in range(-40, 41, 10)]
        A.add_obj(f'Q_{name}pad', A.tube(pad, [(0.020, 0.0045)] * len(pad), hint=(0, 1, 0), n=10, pw=3.0), M['phone_pad'], coll, sub=(1, 1), pre=pre)
    band(1.0 * big, 1.0 * P.get('hp_kz', 1.0), 'band')
    for sx in (-1, 1):
        xs = [0.078, 0.086, 0.124, 0.136, 0.141]
        rr = [(0.040, 0.048), (0.050, 0.059), (0.054, 0.063), (0.049, 0.058), (0.033, 0.041)]
        path = [V((sx * x, 0.020, 1.180)) for x in xs]
        A.add_obj(f'Q_cup{sx}', A.tube(path, rr, hint=(0, 1, 0), n=20, pw=2.4), M['phone'], coll, sub=(1, 2), pre=pre)
        A.add_obj(f'Q_cush{sx}', A.tube([V((sx * 0.074, 0.020, 1.180)), V((sx * 0.084, 0.020, 1.180))], [(0.043, 0.052), (0.047, 0.056)], hint=(0, 1, 0), n=18, pw=2.4), M['phone_pad'], coll, sub=(1, 1), pre=pre)
        n = 24; cen = []; outs = []; side = []; Aa = []; B = []
        for i in range(n):
            a = 2 * pi * i / n; ry, rz = 0.0545, 0.0635
            cen.append(V((sx * 0.1305, 0.020 + ry * cos(a), 1.180 + rz * sin(a))))
            outs.append(V((0, ry * cos(a) / ry ** 2, rz * sin(a) / rz ** 2)).normalized()); side.append(V((1, 0, 0)))
            Aa.append(0.0042); B.append(0.0048)
        A.add_obj(f'Q_trim{sx}', A.loop(cen, outs, side, Aa, B, n=8), M['trim_v'] if sx > 0 else M['trim_c'], coll, sub=(1, 1), pre=pre)
        A.add_obj(f'Q_plate{sx}', A.tube([V((sx * 0.139, 0.020, 1.180)), V((sx * 0.1425, 0.020, 1.180))], [(0.024, 0.029), (0.022, 0.027)], hint=(0, 1, 0), n=18, pw=2.2), M['plastic'], coll, sub=(1, 1), pre=pre)


# ---------------------------------------------------------------- assemblage complet
def build_all(sc, gender='Male', hair='Hair_SimpleParted', hcolor='brun', skin='s2', hoodie='creme', frame=0, Pp=None, tag=''):
    Pp = Pp or P
    M = AVT.make_materials(); AVT._MATS.clear(); AVT._MATS.update(M)
    AVT.set_look(dict(hoodie=hoodie, skin=skin, hair='court-brun')) if False else None
    h = AVT._by_id(AVT.HOODIES, hoodie)
    AVT._set_color(M['hoodie'], h['base']); AVT._set_color(M['hoodie_d'], AVT._scale(h['base'], AVT.HOODIE_D_K)); AVT._set_color(M['cord'], AVT._scale(h['base'], (1.05, 1.05, 1.05)))
    Q = build_q(sc, gender, hair, hcolor, skin, hoodie, Pp)
    A_coll = Q['coll']
    AVT.build_chair(A_coll, M)
    set_pose(Q, Pp, frame)
    build_clothes(Q, M, Pp); build_hood_parts(Q, M, Pp); pocket(Q, M, Pp)
    if Pp.get('headphones', True): headphones(Q, M, Pp)
    # eclairage d'appoint de l'avatar (identique a l'avatar actuel), lie a la collection
    AVT.add_fill_lights(sc, A_coll)
    upd()
    return Q


def render(sc, path, res=960, samples=32, region=None, zoom=1.0):
    r = sc.render; sc.cycles.samples = samples
    r.resolution_x = int(res * zoom); r.resolution_y = int(res * zoom * 9 // 16)
    if region: set_border(sc, region)
    else: r.use_border = False
    sc.render.filepath = path
    t = time.time(); bpy.ops.render.render(write_still=True); dt = time.time() - t
    if region:
        from PIL import Image
        sfac = r.resolution_x / common.W
        im = Image.open(path).convert('RGB').crop(tuple(int(v * sfac) for v in region)); im.save(path)
    return dt


HEAD = (360, 395, 610, 640); HAND = (500, 590, 730, 840)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    opt = dict(gender='Male', hair='Hair_SimpleParted', hcolor='brun', res=960, samples=32, out='out/test.png', region=None, zoom=1.0, skin='s2', hoodie='creme', frame=0, set='', cam='main', tag='')
    i = 0
    while i < len(a):
        k = a[i].lstrip('-')
        if k in ('gender', 'hair', 'hcolor', 'out', 'skin', 'hoodie', 'set', 'cam', 'tag'): opt[k] = a[i + 1]; i += 1
        elif k in ('res', 'samples', 'frame'): opt[k] = int(a[i + 1]); i += 1
        elif k == 'zoom': opt[k] = float(a[i + 1]); i += 1
        elif k == 'region': opt[k] = tuple(int(v) for v in a[i + 1].split(',')); i += 1
        i += 1
    for kv in [x for x in opt['set'].split(',') if x]:
        kk, vv = kv.split('='); P[kk] = float(vv)
    sc, cam, info = make_scene(opt['res'], opt['samples'])
    Q = build_all(sc, opt['gender'], opt['hair'], opt['hcolor'], opt['skin'], opt['hoodie'], opt['frame'])
    os.makedirs(os.path.dirname(opt['out']) or '.', exist_ok=True)
    if opt['cam'] != 'main':
        pos, tgt, lens = {'back': ((0.0, -1.5, 1.7), (0, 0.0, 1.05), 50), 'side': ((1.8, 0.2, 1.2), (0, 0.15, 0.95), 50), 'top': ((0.0, -0.6, 2.4), (0, 0.1, 1.0), 50),
                          'front': ((0.3, 1.8, 1.4), (0, 0.1, 1.0), 50), 'head': ((-0.5, -0.9, 1.5), (0, 0.0, 1.2), 85), 'sideh': ((0.9, -0.5, 1.45), (0, 0.0, 1.2), 85)}[opt['cam']]
        cam.data.lens = lens; cam.location = ROOT @ V(pos); cam.rotation_euler = (ROOT @ V(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        opt['region'] = None
    if opt['tag']:
        T = {}
        T['full'] = render(sc, f"out/q_{opt['tag']}_full.png", 960, 32)
        T['head'] = render(sc, f"out/q_{opt['tag']}_head.png", 1920, 64, HEAD, 2.5)
        T['hand'] = render(sc, f"out/q_{opt['tag']}_hand.png", 1920, 64, HAND, 2.5)
        print('TIMES', opt['tag'], {k: round(v, 1) for k, v in T.items()}, flush=True)
    else:
        dt = render(sc, opt['out'], opt['res'], opt['samples'], opt['region'], opt['zoom'])
        print('RENDER_TIME', round(dt, 1), opt['out'])
