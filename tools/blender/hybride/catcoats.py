"""Robes du chat : sept matériaux procéduraux pour le chat du pack Quaternius posé par catq.py.
Les motifs lisent les attributs de sommet écrits par room.build_cat_q : `rest` (position au repos, vecteur), `sp` (abscisse le long de l'échine puis de la queue),
`pts` (0..1 : museau, oreilles, bout de la queue). Une robe = (matériau du corps, matériau clair, matériau nez/oreilles)."""
import bpy
from math import radians
from mathutils import Color

COATS = [  # id, libellé, pastille (couleur dominante, pour le sélecteur)
    ('noir', 'Noir', '#26222e'), ('blanc', 'Blanc', '#e6e2f2'), ('roux', 'Roux', '#cf7a35'), ('gris', 'Gris', '#4c515d'),
    ('tigre', 'Tigré', '#7d6d5f'), ('calico', 'Tricolore', '#d8a070'), ('siamois', 'Siamois', '#e8dcc6')]
DEFAULT = 'gris'
EMIT = 0.85
DIFF = 0.45

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    col = Color(c); col.s = col.s  # no-op : conversion sRGB -> linéaire ci-dessous
    lin = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (lin(c[0]), lin(c[1]), lin(c[2]), 1.0)

def _base(name, rough=0.92):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links
    b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    try: b.inputs['Sheen Weight'].default_value = 0.4; b.inputs['Sheen Roughness'].default_value = 0.4
    except Exception: pass
    return m, n, l, b

def _fur_bump(n, l, b, scale, strength=0.10):
    tc = n.new('ShaderNodeTexCoord'); nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 8
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = 0.04
    l.new(tc.outputs['Object'], nz.inputs['Vector']); l.new(nz.outputs['Fac'], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])

def _attr(n, name, vec=False):
    a = n.new('ShaderNodeAttribute'); a.attribute_type = 'GEOMETRY'; a.attribute_name = name; return a

def _ramp(n, l, fac, lo, hi, c0, c1):
    """couleur c0 -> c1 selon fac, marche douce entre lo et hi"""
    mr = n.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = lo; mr.inputs['From Max'].default_value = hi; mr.clamp = True
    l.new(fac, mr.inputs['Value'])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = c0; mx.inputs[7].default_value = c1
    l.new(mr.outputs[0], mx.inputs[0]); return mx.outputs[2], mr.outputs[0]

def _stripes(n, l, period, warp, dens):
    """bandes perpendiculaires à l'échine, déformées par du bruit : valeur 0..1"""
    sp = _attr(n, 'sp'); rest = _attr(n, 'rest')
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.3; nz.inputs['Detail'].default_value = 3
    l.new(rest.outputs['Vector'], nz.inputs['Vector'])
    mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY_ADD'; mul.inputs[1].default_value = warp; mul.inputs[2].default_value = 0.0
    l.new(nz.outputs['Fac'], mul.inputs[0])
    add = n.new('ShaderNodeMath'); add.operation = 'ADD'; l.new(sp.outputs['Fac'], add.inputs[0]); l.new(mul.outputs[0], add.inputs[1])
    dv = n.new('ShaderNodeMath'); dv.operation = 'MULTIPLY'; dv.inputs[1].default_value = 6.2832 / period; l.new(add.outputs[0], dv.inputs[0])
    sn = n.new('ShaderNodeMath'); sn.operation = 'SINE'; l.new(dv.outputs[0], sn.inputs[0])
    mr = n.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = dens - 0.12; mr.inputs['From Max'].default_value = dens + 0.12; mr.clamp = True
    l.new(sn.outputs[0], mr.inputs['Value']); return mr.outputs[0]

def coat(cid, k):
    """k : échelle de l'objet (le bruit de bosse est défini dans le repère de l'objet)"""
    sc = 160 * k
    if cid in ('noir', 'blanc', 'gris', 'roux'):
        cols = dict(noir=('#1c1926', '#2c2838'), blanc=('#d6d2e6', '#ebe9f6'), gris=('#4c515d', '#6a6f7d'), roux=('#d4661f', '#f0b078'))[cid]
        m, n, l, b = _base('cat_' + cid); b.inputs['Base Color'].default_value = srgb(cols[0]); _fur_bump(n, l, b, sc)
        if cid in ('roux', 'gris'):                                  # tabby discret : le roux et le gris portent de faibles rayures
            st = _stripes(n, l, 0.55, 0.30, 0.55)
            col, _ = _ramp(n, l, st, 0.0, 1.0, srgb(cols[0]), srgb({'roux': '#b24a14', 'gris': '#444955'}[cid]))
            l.new(col, b.inputs['Base Color'])
        ml, nl, ll, bl = _base('cat_' + cid + '_l'); bl.inputs['Base Color'].default_value = srgb(cols[1]); _fur_bump(nl, ll, bl, sc)
    elif cid == 'tigre':
        m, n, l, b = _base('cat_tigre'); _fur_bump(n, l, b, sc)
        st = _stripes(n, l, 0.46, 0.34, 0.20)
        col, _ = _ramp(n, l, st, 0.0, 1.0, srgb('#7d6d5f'), srgb('#241d1a')); l.new(col, b.inputs['Base Color'])
        ml, nl, ll, bl = _base('cat_tigre_l'); bl.inputs['Base Color'].default_value = srgb('#bfb09c'); _fur_bump(nl, ll, bl, sc)
    elif cid == 'calico':
        m, n, l, b = _base('cat_calico'); _fur_bump(n, l, b, sc)
        rest = _attr(n, 'rest')
        a1 = n.new('ShaderNodeTexNoise'); a1.inputs['Scale'].default_value = 0.75; a1.inputs['Detail'].default_value = 2
        a2 = n.new('ShaderNodeTexNoise'); a2.inputs['Scale'].default_value = 0.8; a2.inputs['Detail'].default_value = 2
        off = n.new('ShaderNodeVectorMath'); off.operation = 'ADD'; off.inputs[1].default_value = (7.3, 2.1, 4.4)
        l.new(rest.outputs['Vector'], a1.inputs['Vector']); l.new(rest.outputs['Vector'], off.inputs[0]); l.new(off.outputs[0], a2.inputs['Vector'])
        white = srgb('#e2deee')
        c1, _ = _ramp(n, l, a1.outputs['Fac'], 0.50, 0.54, white, srgb('#c36a2d'))
        mx2 = n.new('ShaderNodeMapRange'); mx2.inputs['From Min'].default_value = 0.56; mx2.inputs['From Max'].default_value = 0.60; mx2.clamp = True
        l.new(a2.outputs['Fac'], mx2.inputs['Value'])
        hz = n.new('ShaderNodeSeparateXYZ'); l.new(rest.outputs['Vector'], hz.inputs[0])
        hm = n.new('ShaderNodeMapRange'); hm.inputs['From Min'].default_value = 1.5; hm.inputs['From Max'].default_value = 2.1; hm.clamp = True; l.new(hz.outputs['Z'], hm.inputs['Value'])
        mk = n.new('ShaderNodeMath'); mk.operation = 'MULTIPLY'; l.new(mx2.outputs[0], mk.inputs[0]); l.new(hm.outputs[0], mk.inputs[1])
        mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[7].default_value = srgb('#1f1b29'); l.new(c1, mix.inputs[6]); l.new(mk.outputs[0], mix.inputs[0])
        l.new(mix.outputs[2], b.inputs['Base Color'])
        ml, nl, ll, bl = _base('cat_calico_l'); bl.inputs['Base Color'].default_value = white; _fur_bump(nl, ll, bl, sc)
    elif cid == 'siamois':
        m, n, l, b = _base('cat_siamois'); _fur_bump(n, l, b, sc)
        pts = _attr(n, 'pts')
        col, _ = _ramp(n, l, pts.outputs['Fac'], 0.30, 0.55, srgb('#ebdfc9'), srgb('#3d2a20')); l.new(col, b.inputs['Base Color'])
        ml, nl, ll, bl = _base('cat_siamois_l'); _fur_bump(nl, ll, bl, sc)
        pl = _attr(nl, 'pts'); coll, _ = _ramp(nl, ll, pl.outputs['Fac'], 0.30, 0.55, srgb('#f1e8d6'), srgb('#583c2e')); ll.new(coll, bl.inputs['Base Color'])
    else:
        raise ValueError(cid)
    for mm in (m, ml):                                    # la couleur de la robe passe surtout par l'émission : la lumière cyan et ambre ne la verdit plus
        nt = mm.node_tree; bb = nt.nodes['Principled BSDF']; bc = bb.inputs['Base Color']
        src = bc.links[0].from_socket if bc.links else None
        if src is None: bb.inputs['Emission Color'].default_value = bc.default_value
        else: nt.links.new(src, bb.inputs['Emission Color'])
        bb.inputs['Emission Strength'].default_value = EMIT
        mu = nt.nodes.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1.0; mu.inputs[7].default_value = (DIFF, DIFF, DIFF, 1)
        if src is None: mu.inputs[6].default_value = bc.default_value
        else: nt.links.new(src, mu.inputs[6])
        nt.links.new(mu.outputs[2], bc)
    mn = bpy.data.materials.new('cat_nose_' + cid); mn.use_nodes = True
    mn.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = srgb('#d9a09c' if cid != 'noir' else '#5e4048'); mn.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
    be = mn.node_tree.nodes['Principled BSDF']; be.inputs['Emission Color'].default_value = be.inputs['Base Color'].default_value; be.inputs['Emission Strength'].default_value = 0.7
    return m, ml, mn

def whisker_material(cid):
    m = bpy.data.materials.new('cat_whisker'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb('#8c8a99' if cid != 'noir' else '#4a4756'); b.inputs['Roughness'].default_value = 0.7
    return m
