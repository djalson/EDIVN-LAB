"""Chat endormi : le chat du pack Quaternius « Animal Pack Vol.2 » (CC0, https://opengameart.org/content/animated-animales-low-poly),
mis en boule en posant son armature (échine enroulée sur le plan, queue qui fait le tour par l'extérieur, tête rabattue).
Sortie : sommets (repère chat : x vers l'avant au repos, z vers le haut, plan z=0 = dessous du corps), faces, indice de matériau (0 gris, 1 blanc, 2 rose)."""
import bpy, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion

import os
BLEND = os.environ.get('CATQ_BLEND', '')   # Cat.blend du pack « Animal Pack Vol.2 » (Quaternius, CC0), non versionné
if not os.path.isfile(BLEND):
    raise SystemExit("catq.py : définir CATQ_BLEND vers le fichier Cat.blend du pack Quaternius « Animal Pack Vol.2 » (voir LISEZ-MOI.md).")
SPINE = ['Bone', 'Bone.001', 'Bone.002', 'Bone.003']
TAIL = ['Bone.004', 'Bone.005', 'Bone.006', 'Bone.007']
EAR_K = 2.0
PARAMS = dict(Rc=1.15, sweep=1.0, z0=0.80, head_pitch=14, head_yaw=-18, tail_r=0.10, tail_z=0.35, tail_k=1.3)

def load():
    with bpy.data.libraries.load(BLEND, link=False) as (src, dst):
        dst.objects = ['Cat', 'CatArmature']
    objs = {o.name: o for o in dst.objects}
    cat, arm = objs['Cat'], objs['CatArmature']
    sc = bpy.context.scene
    for o in (cat, arm): sc.collection.objects.link(o)
    arm.animation_data_clear() if arm.animation_data else None
    # oreilles : triangles plus hauts et un peu écartés (au repos : |y| > 0.2, z > 3.1, x < 2.6)
    for v in cat.data.vertices:
        c = v.co
        if abs(c.y) > 0.2 and c.z > 3.05 and c.x < 2.6:
            c.z = 3.05 + (c.z - 3.05) * EAR_K
            c.y = c.y * 1.08
            c.x = c.x - (c.z - 3.05) * 0.10        # légère inclinaison vers l'avant : l'oreille pointe
    return cat, arm

def set_chain(arm, names, head0, headings, zs, extra=None):
    """Place les os d'une chaîne : head0 = tête du 1er os ; headings[i] = angle (plan xy) de l'os i ; zs[i] = pente (dz/longueur)."""
    pos = Vector(head0); res = []
    for i, n in enumerate(names):
        b = arm.data.bones[n]; pb = arm.pose.bones[n]
        L = (b.tail_local - b.head_local).length
        d = Vector((math.cos(headings[i]) * math.sqrt(max(1 - zs[i] ** 2, 0)), math.sin(headings[i]) * math.sqrt(max(1 - zs[i] ** 2, 0)), zs[i])).normalized()
        rest_d = (b.tail_local - b.head_local).normalized()
        q = rest_d.rotation_difference(d)
        M = Matrix.Translation(pos) @ q.to_matrix().to_4x4() @ b.matrix_local.to_3x3().to_4x4()
        M.translation = pos
        pb.matrix = M
        bpy.context.view_layer.update()
        pos = pos + d * L
    return pos

def pose(arm, P):
    Rc = P['Rc']; ang = lambda s: s / Rc
    Ls = [(arm.data.bones[n].tail_local - arm.data.bones[n].head_local).length for n in SPINE]
    # --- échine : arc de cercle de rayon Rc (sens trigonométrique), départ au bassin
    h0 = arm.data.bones['Bone'].head_local
    start = Vector((0, 0, P['z0']))
    s = 0.0; heads = []; zs = []
    zt = [0.02, 0.00, -0.10, -0.20]      # pente de chaque os (la tête descend vers les pattes)
    for L, z in zip(Ls, zt):
        heads.append(ang(s + L / 2) * P['sweep']); zs.append(z); s += L
    # position le long d'un cercle : le plan de départ est tangent à +x en s=0
    # (on intègre os par os : set_chain avance de L dans la direction de l'os, ce qui reste sur l'arc à mi-cap)
    end = set_chain(arm, SPINE, start, heads, zs)
    # --- tête : rabattue vers l'intérieur
    # (rotation supplémentaire sur le dernier os)
    return end

def build(P=None):
    P = dict(PARAMS, **(P or {}))
    cat, arm = load()
    bpy.context.view_layer.update()
    R = np.array([tuple(v.co) for v in cat.data.vertices])
    REST = R.copy()
    tl = (R[:, 0] < -2.05) & (R[:, 2] > 2.50)
    SP = np.where(tl, -2.30 - np.clip(R[:, 2] - 2.50, 0, None), R[:, 0])
    tip = np.clip((R[:, 2] - 3.2) / 0.9, 0, 1) * tl                       # pointe de la queue
    face = np.clip((R[:, 0] - 2.55) / 0.5, 0, 1)                          # museau
    ears = ((np.abs(R[:, 1]) > 0.2) & (R[:, 2] > 3.05) & (R[:, 0] < 2.6)).astype(float)
    gn = {g.index: g.name for g in cat.vertex_groups}; tw = {'Bone.004': 0.55, 'Bone.005': 0.7, 'Bone.006': 0.85, 'Bone.007': 1.0}
    tailall = np.zeros(len(R))
    for v in cat.data.vertices:                                                      # toute la queue, d'après l'os dominant
        gs = sorted(((g.weight, gn[g.group]) for g in v.groups), reverse=True)
        if gs and gs[0][1] in tw: tailall[v.index] = tw[gs[0][1]]
    paws = np.clip((0.95 - R[:, 2]) / 0.35, 0, 1)                                  # bas des pattes
    PTS = np.clip(np.maximum.reduce([tip, face, ears, tailall, paws]), 0, 1)
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    pose(arm, P)
    # --- queue : part de la croupe, fait le tour par l'extérieur (sens horaire)
    bt = arm.data.bones['Bone.004']
    pel = arm.pose.bones['Bone'].matrix
    h0 = pel @ (arm.data.bones['Bone'].matrix_local.inverted() @ bt.head_local)
    Rc = P['Rc']
    Lt = [(arm.data.bones[n].tail_local - arm.data.bones[n].head_local).length for n in TAIL]
    hd = []; zz = []; s = 0.0
    h_start = math.atan2(-0.0, -1.0)  # vers l'arrière
    for L in Lt:
        hd.append(math.pi - (s + L / 2) / (Rc * 1.0) * P['tail_k']); zz.append(0.0); s += L
    set_chain(arm, TAIL, h0 + Vector((0, 0, -0.55)), hd, zz)
    bpy.context.view_layer.update()
    # pattes basses : repliées dans le corps (un point par patte, à mi-chemin entre la hanche et l'échine) ; on garde la cuisse qui fait la hanche
    root = {'Bone.009': 'Bone.008', 'Bone.010': 'Bone.008', 'Bone.012': 'Bone.011', 'Bone.013': 'Bone.011',
            'Bone.015': 'Bone.014', 'Bone.016': 'Bone.014', 'Bone.018': 'Bone.017', 'Bone.019': 'Bone.017'}
    gname = {g.index: g.name for g in cat.vertex_groups}
    dom = []
    for v in cat.data.vertices:
        gs = sorted(((g.weight, gname[g.group]) for g in v.groups), reverse=True)
        dom.append(gs[0][1] if gs else '')
    drop_v = np.array([d in root for d in dom])
    tgt = {}
    for lowb, rb in root.items():
        pb = arm.pose.bones[rb]; par = pb.parent
        tgt[lowb] = (np.array(pb.head) * 0.5 + np.array(par.head) * 0.5) if par else np.array(pb.head)
    ev = cat.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh()
    V = np.array([tuple(cat.matrix_world @ v.co) for v in me.vertices], np.float64)
    # repère de la tête au repos -> posé : moustaches et paupières closes
    hb = arm.data.bones['Bone.003']; hp = arm.pose.bones['Bone.003']
    T = hp.matrix @ hb.matrix_local.inverted()
    place = lambda p: tuple(T @ Vector(p))
    curves = {'whisker': [], 'eye': []}
    for sy in (-1, 1):
        for da in (-0.30, 0.0, 0.30):
            pts = []
            for u in (0.0, 0.33, 0.66, 1.0):
                L = 0.40 * u
                pts.append(place((3.08 + 0.10 * u, sy * (0.13 + L * 0.55), 2.58 + da * L * 0.6 - 0.10 * u * u)))
            curves['whisker'].append(pts)
        pts = []
        for u in (-1, -0.5, 0, 0.5, 1):
            pts.append(place((2.98 - 0.02 * u * u, sy * (0.27 + 0.085 * u), 2.80 - 0.04 + 0.03 * u * u)))
        curves['eye'].append(pts)
    for i in np.nonzero(drop_v)[0]:
        c = tgt[dom[i]]; V[i] = c + (V[i] - c) * 0.08
    F = [tuple(p.vertices) for p in me.polygons]; M = [(0 if any(drop_v[i] for i in p.vertices) else p.material_index) for p in me.polygons]
    ev.to_mesh_clear(); bpy.data.objects.remove(cat); bpy.data.objects.remove(arm)
    return V, F, M, dict(curves=curves, rest=REST, sp=SP, pts=PTS)

def make(P=None):
    return build(P)   # (sommets, faces, matériaux, extras : courbes, position au repos, abscisse, points)
