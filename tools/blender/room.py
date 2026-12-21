"""Pièce de l'écran d'entrée EDIVN : build_room(scene) -> dict d'informations.
Collections créées : ROOM_bg, ROOM_desk, ROOM_fg (géométrie) et ROOM_lights (jamais en holdout).
Unités : mètres, Z vers le haut, caméra vers +Y (voir common.py)."""
import bpy, bmesh, math, random, os
from math import radians, pi, sin, cos
from mathutils import Vector, Matrix, Euler
import common
from common import mat, srgb, PALETTE as P

# --- paramètres de mise en page (positions des objets de bureau) ------------------------------
KB = dict(c=(-0.281, 0.721), rz=radians(-32))      # aligné sur avatar.KEYBOARD_WORLD      # clavier : centre (x,y), rotation Z
MOUSE = dict(c=(-0.031, 0.565))
MUG = dict(c=(0.30, 1.02))
SWITCH = dict(c=(0.10, 1.12))
CAT = dict(c=(2.16, 0.74), rz=radians(-10), scale=0.10)
ALCOVE = dict(x0=-2.50, x1=-1.10, z1=2.45, depth=0.75)
WINDOW = dict(x0=-0.95, x1=0.02, z0=1.06, z1=1.90)   # fenêtre du mur du fond (ville de nuit)

INFO = {}


# ================================================================================ helpers ====
def new_coll(scene, name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name); scene.collection.children.link(c)
    return c


def finish(me, name, coll, material, loc=(0, 0, 0), rot=(0, 0, 0), frame=None, smooth=True, angle=34):
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=radians(angle))
    ob = bpy.data.objects.new(name, me); coll.objects.link(ob)
    if material is not None:
        if isinstance(material, (list, tuple)):
            for m in material: me.materials.append(m)
        else:
            me.materials.append(material)
    M = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    ob.matrix_world = (frame @ M) if frame is not None else M
    return ob


def bm_to_obj(bm, name, coll, material, **kw):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return finish(me, name, coll, material, **kw)


def bm_box(bm, c, s, bevel=0.0, seg=1, rot=None):
    M = Matrix.Translation(c) @ (rot if rot is not None else Matrix.Identity(4)) @ Matrix.Diagonal((s[0], s[1], s[2], 1.0))
    r = bmesh.ops.create_cube(bm, size=1.0, matrix=M)
    if bevel > 0:
        edges = list({e for v in r['verts'] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=min(bevel, min(s) / 2.3), segments=seg, profile=0.5, affect='EDGES')
    return r['verts']


def bm_cyl(bm, c, r, h, seg=24, r2=None, rot=None, bevel=0.0, bseg=2):
    M = Matrix.Translation(c) @ (rot if rot is not None else Matrix.Identity(4))
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=(r if r2 is None else r2), depth=h, matrix=M)
    if bevel > 0:
        edges = list({e for v in res['verts'] for e in v.link_edges if len(e.link_faces) == 2 and
                      e.link_faces[0].normal.dot(e.link_faces[1].normal) < 0.5})
        if edges:
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=bseg, profile=0.5, affect='EDGES')
    return res['verts']


def bm_sphere(bm, c, rad, seg=24, rings=14, rot=None):
    """rad : float ou (rx, ry, rz)."""
    if not isinstance(rad, (tuple, list)): rad = (rad, rad, rad)
    M = Matrix.Translation(c) @ (rot if rot is not None else Matrix.Identity(4)) @ Matrix.Diagonal((rad[0], rad[1], rad[2], 1.0))
    r = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0, matrix=M)
    return r['verts']


def rotz(a): return Matrix.Rotation(a, 4, 'Z')
def rotx(a): return Matrix.Rotation(a, 4, 'X')
def roty(a): return Matrix.Rotation(a, 4, 'Y')


def box(coll, name, c, s, m, bevel=0.004, seg=2, rot=(0, 0, 0), frame=None, smooth=True):
    bm = bmesh.new(); bm_box(bm, (0, 0, 0), s, bevel, seg)
    return bm_to_obj(bm, name, coll, m, loc=c, rot=rot, frame=frame, smooth=smooth)


def cyl(coll, name, c, r, h, m, seg=32, r2=None, rot=(0, 0, 0), frame=None, bevel=0.0):
    bm = bmesh.new(); bm_cyl(bm, (0, 0, 0), r, h, seg, r2, bevel=bevel)
    return bm_to_obj(bm, name, coll, m, loc=c, rot=rot, frame=frame)


def ellipsoid(coll, name, c, rad, m, rot=(0, 0, 0), seg=32, rings=16, frame=None, subsurf=0):
    bm = bmesh.new(); bm_sphere(bm, (0, 0, 0), rad, seg, rings)
    ob = bm_to_obj(bm, name, coll, m, loc=c, rot=rot, frame=frame)
    if subsurf:
        md = ob.modifiers.new('sub', 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf
    return ob


def tube(coll, name, pts, radius, m, cyclic=False, radii=None, res=4, tilt_up=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = res
    cu.use_fill_caps = True; cu.resolution_u = 12
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        bp = sp.bezier_points[i]; bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
        if radii: bp.radius = radii[i]
    sp.use_cyclic_u = cyclic
    ob = bpy.data.objects.new(name, cu); coll.objects.link(ob); cu.materials.append(m); return ob


def plane_quad(coll, name, corners, m):
    bm = bmesh.new(); vs = [bm.verts.new(c) for c in corners]; bm.faces.new(vs)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); coll.objects.link(ob); me.materials.append(m); return ob


def aim(ob, target):
    d = Vector(target) - Vector(ob.location); ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def add_light(coll, name, kind, loc, color, energy, target=None, size=0.3, size_y=None, spot=None, blend=0.5, soft=0.05):
    l = bpy.data.lights.new(name, kind); l.color = srgb(color)[:3]; l.energy = energy
    if kind == 'AREA':
        l.shape = 'RECTANGLE' if size_y else 'SQUARE'; l.size = size
        if size_y: l.size_y = size_y
    else:
        l.shadow_soft_size = soft
    if kind == 'SPOT':
        l.spot_size = radians(spot or 60); l.spot_blend = blend
    ob = bpy.data.objects.new(name, l); coll.objects.link(ob); ob.location = loc; ob.visible_camera = False; ob.visible_glossy = False; ob.visible_transmission = False
    if target is not None: aim(ob, target)
    return ob


# ================================================================================ matériaux ====
def _nodes(m): return m.node_tree.nodes, m.node_tree.links


def mat_wood(name, c_dark, c_light, rough=0.42, scale=(0.5, 22, 22), bump=0.04):
    m = mat(name, c_dark, rough); n, l = _nodes(m); b = n['Principled BSDF']
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale
    wv = n.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Y'
    wv.inputs['Scale'].default_value = 1.2; wv.inputs['Distortion'].default_value = 5.0
    wv.inputs['Detail'].default_value = 3.0; wv.inputs['Detail Scale'].default_value = 1.5
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 6
    mix = n.new('ShaderNodeMath'); mix.operation = 'MULTIPLY_ADD'; mix.inputs[1].default_value = 0.5; mix.inputs[2].default_value = 0.3
    cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = srgb(c_dark); cr.color_ramp.elements[1].color = srgb(c_light)
    cr.color_ramp.elements[0].position = 0.25; cr.color_ramp.elements[1].position = 0.85
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.01
    l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs[0], wv.inputs['Vector']); l.new(mp.outputs[0], nz.inputs['Vector'])
    l.new(wv.outputs['Fac'], mix.inputs[0]); l.new(mix.outputs[0], cr.inputs['Fac'])
    l.new(nz.outputs['Fac'], bp.inputs['Height']); l.new(cr.outputs['Color'], b.inputs['Base Color']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def mat_noise_bump(name, color, rough, scale=60.0, strength=0.15, color2=None, metal=0.0):
    m = mat(name, color, rough, metal); n, l = _nodes(m); b = n['Principled BSDF']
    tc = n.new('ShaderNodeTexCoord'); nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 8
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = 0.004
    l.new(tc.outputs['Object'], nz.inputs['Vector']); l.new(nz.outputs['Fac'], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
    if color2:
        cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = srgb(color); cr.color_ramp.elements[1].color = srgb(color2)
        l.new(nz.outputs['Fac'], cr.inputs['Fac']); l.new(cr.outputs['Color'], b.inputs['Base Color'])
    return m


def mat_floor():
    m = mat('floor_tile', '#15112c', 0.2); n, l = _nodes(m); b = n['Principled BSDF']
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / 0.6, 1 / 0.6, 1)
    br = n.new('ShaderNodeTexBrick'); br.offset = 0.0; br.squash = 1.0
    br.inputs['Color1'].default_value = srgb('#16122e'); br.inputs['Color2'].default_value = srgb('#1c1740'); br.inputs['Mortar'].default_value = srgb('#0a0719')
    br.inputs['Mortar Size'].default_value = 0.014; br.inputs['Mortar Smooth'].default_value = 0.08; br.inputs['Scale'].default_value = 1.0
    br.inputs['Brick Width'].default_value = 1.0; br.inputs['Row Height'].default_value = 1.0; br.inputs['Bias'].default_value = 0.0
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 5.0; nz.inputs['Detail'].default_value = 5
    rr = n.new('ShaderNodeMapRange'); rr.inputs['From Min'].default_value = 0.0; rr.inputs['From Max'].default_value = 1.0
    rr.inputs['To Min'].default_value = 0.14; rr.inputs['To Max'].default_value = 0.4
    mr = n.new('ShaderNodeMath'); mr.operation = 'MAXIMUM'; mr.inputs[1].default_value = 0.0
    mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY_ADD'; mul.inputs[1].default_value = 0.6; mul.inputs[2].default_value = 0.0
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.4; bp.inputs['Distance'].default_value = 0.004
    l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs[0], br.inputs['Vector']); l.new(mp.outputs[0], nz.inputs['Vector'])
    l.new(br.outputs['Color'], b.inputs['Base Color']); l.new(nz.outputs['Fac'], rr.inputs['Value'])
    # joints plus rugueux
    mix = n.new('ShaderNodeMath'); mix.operation = 'ADD'
    l.new(rr.outputs[0], mix.inputs[0]); l.new(br.outputs['Fac'], mix.inputs[1]); mix.inputs[1].default_value = 0.0
    l.new(mix.outputs[0], b.inputs['Roughness'])
    inv = n.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    l.new(br.outputs['Fac'], inv.inputs[1]); l.new(inv.outputs[0], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Metallic'].default_value = 0.0
    return m


def mat_glass(name='glass'):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; n, l = _nodes(m); n.clear()
    out = n.new('ShaderNodeOutputMaterial'); g = n.new('ShaderNodeBsdfGlass'); g.inputs['Roughness'].default_value = 0.02
    g.inputs['Color'].default_value = srgb('#e8f0ff'); g.inputs['IOR'].default_value = 1.45
    tr = n.new('ShaderNodeBsdfTransparent'); lp = n.new('ShaderNodeLightPath'); mx = n.new('ShaderNodeMixShader')
    l.new(lp.outputs['Is Shadow Ray'], mx.inputs['Fac']); l.new(g.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], out.inputs[0])
    return m


def mat_led(name, color, strength):
    return mat(name, '#000000', 0.5, emit=strength, emit_color=color)


def mat_fake_beam(name, color, strength):
    """Cône de lumière : émission douce, transparent au bord (dégradé le long de l'axe Z local + fresnel inversé)."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; n, l = _nodes(m); n.clear()
    out = n.new('ShaderNodeOutputMaterial'); em = n.new('ShaderNodeEmission'); tr = n.new('ShaderNodeBsdfTransparent'); mx = n.new('ShaderNodeMixShader')
    em.inputs['Color'].default_value = srgb(color); em.inputs['Strength'].default_value = strength
    lf = n.new('ShaderNodeLayerWeight'); lf.inputs['Blend'].default_value = 0.35
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); ramp = n.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1); ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; pw = n.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 1.5
    inv = n.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    mp = n.new('ShaderNodeMapRange')
    l.new(tc.outputs['Object'], sep.inputs[0]); l.new(sep.outputs['Z'], mp.inputs['Value'])
    mp.inputs['From Min'].default_value = -0.2; mp.inputs['From Max'].default_value = 0.2; mp.inputs['To Min'].default_value = 1.0; mp.inputs['To Max'].default_value = 0.0
    l.new(mp.outputs[0], ramp.inputs['Fac'])
    l.new(lf.outputs['Facing'], inv.inputs[1]); l.new(inv.outputs[0], pw.inputs[0])
    l.new(pw.outputs[0], mul.inputs[0]); l.new(ramp.outputs['Color'], mul.inputs[1])
    gain = n.new('ShaderNodeMath'); gain.operation = 'MULTIPLY'; gain.inputs[1].default_value = 0.05; l.new(mul.outputs[0], gain.inputs[0])
    l.new(gain.outputs[0], mx.inputs['Fac']); l.new(tr.outputs[0], mx.inputs[1]); l.new(em.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], out.inputs[0])
    m.use_backface_culling = False
    return m


def build_materials():
    M = {}
    M['wall'] = mat_noise_bump('wall', '#171131', 0.88, 90, 0.05)
    M['wall2'] = mat_noise_bump('wall2', '#120d2a', 0.9, 90, 0.05)
    M['ceil'] = mat('ceil', '#0f0a24', 0.95)
    M['floor'] = mat_floor()
    M['wood'] = mat_wood('desk_wood', '#2b1a22', '#4a2f33', 0.38)
    M['wood_edge'] = mat('wood_edge', '#2a1a21', 0.5)
    M['slat'] = mat_wood('slat_wood', '#3a2326', '#5a3a37', 0.55, scale=(0.5, 30, 30), bump=0.02)
    M['felt'] = mat_noise_bump('felt', '#1b1536', 0.97, 220, 0.4)
    M['metal_dark'] = mat('metal_dark', '#19152e', 0.35, 0.7)
    M['metal2'] = mat('metal2', '#241d44', 0.4, 0.6)
    M['metal3'] = mat('metal3', '#14102a', 0.45, 0.6)
    M['alu'] = mat('alu', '#6b6a85', 0.3, 0.9)
    M['plastic'] = mat('plastic', '#17132b', 0.42)
    M['plastic2'] = mat('plastic2', '#221b3f', 0.38)
    M['vent'] = mat('vent', '#05030f', 0.6)
    M['black'] = mat('blk', '#06040f', 0.5)
    M['key'] = mat('key', '#1c1736', 0.42)
    M['keybase'] = mat('keybase', '#0d0a1f', 0.5)
    M['keyglow'] = mat('keyglow', '#000000', 0.6, emit=3.5, emit_color='#a855f7')
    M['screen_main'] = mat('screen_main', '#0a0818', 0.18, emit=0.42, emit_color='#7c3aed')
    M['screen_side'] = mat('screen_side', '#08101c', 0.18, emit=0.16, emit_color='#1fb7d4')
    M['deskmat'] = mat_noise_bump('deskmat', '#1a1438', 0.85, 300, 0.25)
    M['deskmat_edge'] = mat('deskmat_edge', '#7c3aed', 0.5)
    M['mug'] = mat('mug', '#e9e1f2', 0.2)
    M['mug_in'] = mat('mug_in', '#2a160e', 0.12)
    M['lamp'] = mat('lamp', '#241d3a', 0.35, 0.6)
    M['lamp_shade'] = mat('lamp_shade', '#8c4a14', 0.38, 0.4)
    M['bulb'] = mat('bulb', '#000000', 0.5, emit=40, emit_color='#ffcf80')
    M['beam'] = mat_fake_beam('beam', '#f0a63a', 1.6)
    M['fur'] = mat_noise_bump('fur', '#352e4c', 0.9, 160, 0.5, color2='#4d4568')
    M['fur_light'] = mat_noise_bump('fur_light', '#4a4260', 0.9, 160, 0.5)
    M['nose'] = mat('nose', '#c97ab0', 0.4)
    M['glass'] = mat_glass()
    M['frame_alu'] = mat('frame_alu', '#2b2750', 0.3, 0.9)
    M['postit_y'] = mat('postit_y', '#f2c767', 0.8); M['postit_p'] = mat('postit_p', '#f0abfc', 0.8); M['postit_c'] = mat('postit_c', '#6fdcee', 0.8)
    M['cable_violet'] = mat('cable_violet', P['violet'], 0.4); M['cable_cyan'] = mat('cable_cyan', P['cyan'], 0.4)
    M['cable_pink'] = mat('cable_pink', P['pink'], 0.4); M['cable_amber'] = mat('cable_amber', P['amber'], 0.4)
    M['cable_black'] = mat('cable_black', '#0b0818', 0.5)
    M['led_cyan'] = mat_led('led_cyan', P['cyan'], 14); M['led_violet'] = mat_led('led_violet', P['violet'], 14)
    M['led_amber'] = mat_led('led_amber', P['amber'], 12); M['led_green'] = mat_led('led_green', P['green'], 10); M['led_red'] = mat_led('led_red', P['red'], 10)
    M['led_pink'] = mat_led('led_pink', P['pink'], 10)
    M['strip_violet'] = mat('strip_violet', '#000000', 0.5, emit=3.2, emit_color='#9b4cf0')
    M['strip_cyan'] = mat('strip_cyan', '#000000', 0.5, emit=3.2, emit_color='#1ec5e6')
    M['neon'] = mat('neon', '#000000', 0.5, emit=5, emit_color='#e879f9')
    M['panel_light'] = mat('panel_light', '#000000', 0.5, emit=2.5, emit_color='#8b5cf6')
    M['pot'] = mat('pot', '#2a2250', 0.5)
    M['soil'] = mat('soil', '#0d0814', 0.9)
    M['leaf'] = mat_noise_bump('leaf', '#134a3c', 0.45, 40, 0.1, color2='#22785a')
    M['leaf2'] = mat_noise_bump('leaf2', '#173d57', 0.5, 40, 0.1, color2='#206a88')
    M['rug'] = mat_noise_bump('rug', '#1d1744', 0.95, 400, 0.5)
    M['rug2'] = mat_noise_bump('rug2', '#2c2160', 0.95, 400, 0.5)
    M['book1'] = mat('book1', '#5b2a86', 0.6); M['book2'] = mat('book2', '#1e6b86', 0.6); M['book3'] = mat('book3', '#8a3a5c', 0.6); M['book4'] = mat('book4', '#c88a2a', 0.6)
    M['paper'] = mat('paper', '#d8d0ea', 0.8)
    M['chrome'] = mat('chrome', '#9a98b8', 0.18, 1.0)
    return M


# ================================================================================ pièce ====
def build_shell(coll, M):
    X0, X1, Y0, Y1, Z1 = -3.2, 3.4, -3.8, 1.45, 2.9
    a = ALCOVE
    # sol
    bm = bmesh.new(); bm_box(bm, ((X0 + X1) / 2, (Y0 + 2.2) / 2, -0.05), (X1 - X0, 2.2 - Y0, 0.1)); bm_to_obj(bm, 'floor', coll, M['floor'], smooth=False)
    # plafond
    box(coll, 'ceiling', ((X0 + X1) / 2, (Y0 + Y1) / 2, Z1 + 0.05), (X1 - X0, Y1 - Y0, 0.1), M['ceil'], bevel=0, smooth=False)
    # murs latéral gauche / droit
    box(coll, 'wall_left', (X0 - 0.05, (Y0 + Y1) / 2, Z1 / 2), (0.1, Y1 - Y0, Z1), M['wall2'], bevel=0, smooth=False)
    box(coll, 'wall_right', (X1 + 0.05, (Y0 + Y1) / 2, Z1 / 2), (0.1, Y1 - Y0, Z1), M['wall2'], bevel=0, smooth=False)
    box(coll, 'wall_front', ((X0 + X1) / 2, Y0 - 0.05, Z1 / 2), (X1 - X0, 0.1, Z1), M['wall2'], bevel=0, smooth=False)
    # mur du fond : 3 morceaux autour de l'alcôve
    T = 0.16
    xs0, xs1 = a['x0'], a['x1']
    box(coll, 'wall_back_L', ((X0 + xs0) / 2, Y1 + T / 2, Z1 / 2), (xs0 - X0, T, Z1), M['wall'], bevel=0, smooth=False)
    box(coll, 'wall_back_R', ((xs1 + X1) / 2, Y1 + T / 2, Z1 / 2), (X1 - xs1, T, Z1), M['wall'], bevel=0, smooth=False)
    box(coll, 'wall_back_T', ((xs0 + xs1) / 2, Y1 + T / 2, (a['z1'] + Z1) / 2), (xs1 - xs0, T, Z1 - a['z1']), M['wall'], bevel=0, smooth=False)
    # plinthe
    box(coll, 'baseboard_R', ((xs1 + X1) / 2, Y1 - 0.01, 0.045), (X1 - xs1, 0.02, 0.09), M['metal3'], bevel=0.003)
    box(coll, 'baseboard_L', ((X0 + xs0) / 2, Y1 - 0.01, 0.045), (xs0 - X0, 0.02, 0.09), M['metal3'], bevel=0.003)
    # liseré lumineux au plafond (rase le mur du fond) + bandeau derrière les écrans
    box(coll, 'cove_strip', ((xs1 + X1) / 2, Y1 - 0.02, Z1 - 0.06), (X1 - xs1, 0.025, 0.02), M['strip_violet'], bevel=0, smooth=False)
    # panneau acoustique à lattes derrière les écrans
    bm = bmesh.new(); xa, xb = 0.38, 2.9
    n = int((xb - xa) / 0.075)
    for i in range(n):
        bm_box(bm, (xa + 0.0375 + i * 0.075, Y1 - 0.045, 1.55), (0.052, 0.05, 1.32), 0.004, 1)
    bm_to_obj(bm, 'slats', coll, M['slat'], smooth=True)
    box(coll, 'slat_felt', ((xa + xb) / 2, Y1 - 0.012, 1.55), (xb - xa, 0.024, 1.36), M['felt'], bevel=0.002)
    box(coll, 'slat_frame_t', ((xa + xb) / 2, Y1 - 0.03, 2.235), (xb - xa + 0.04, 0.06, 0.03), M['metal3'], bevel=0.003)
    box(coll, 'slat_frame_b', ((xa + xb) / 2, Y1 - 0.03, 0.865), (xb - xa + 0.04, 0.06, 0.03), M['metal3'], bevel=0.003)
    box(coll, 'slat_led_t', ((xa + xb) / 2, Y1 - 0.045, 2.19), (xb - xa - 0.02, 0.012, 0.012), M['strip_violet'], bevel=0, smooth=False)
    # étagère à droite en hauteur
    box(coll, 'shelf', (2.35, Y1 - 0.11, 2.02), (0.9, 0.2, 0.03), M['wood_edge'], bevel=0.004)
    box(coll, 'shelf_led', (2.35, Y1 - 0.07, 2.0), (0.86, 0.012, 0.01), M['strip_cyan'], bevel=0, smooth=False)
    bm = bmesh.new(); x = 1.98
    for i, (w, h, mm) in enumerate([(0.035, 0.22, 'book1'), (0.03, 0.2, 'book2'), (0.045, 0.24, 'book3'), (0.03, 0.19, 'book4')]):
        pass
    # livres (matériaux distincts => objets distincts)
    xcur = 1.98
    for i, (w, h, mm) in enumerate([(0.035, 0.22, 'book1'), (0.03, 0.2, 'book2'), (0.045, 0.24, 'book3'), (0.03, 0.19, 'book4'), (0.04, 0.21, 'book2')]):
        box(coll, f'book{i}', (xcur + w / 2, Y1 - 0.12, 2.035 + h / 2), (w, 0.15, h), M[mm], bevel=0.002, rot=(0, 0, radians(random.Random(i).uniform(-2, 2))))
        xcur += w + 0.004
    # petite plante sur l'étagère
    cyl(coll, 'shelf_pot', (2.62, Y1 - 0.12, 2.065), 0.04, 0.07, M['pot'], r2=0.032, bevel=0.003)
    for i in range(6):
        a_ = i * pi / 3
        ellipsoid(coll, f'shelf_leaf{i}', (2.62 + 0.04 * cos(a_), Y1 - 0.12 + 0.04 * sin(a_), 2.16), (0.015, 0.045, 0.09 * 0.6), M['leaf'],
                  rot=(0.5 * sin(a_), -0.5 * cos(a_), a_), seg=12, rings=8)
    # anneau néon décoratif (aucun texte)
    cu = tube(coll, 'neon_ring', [(0.0 + 0.2 * cos(t), Y1 - 0.03, 2.3 + 0.2 * sin(t)) for t in [i * pi / 4 for i in range(8)]], 0.007, M['neon'], cyclic=True)
    for i in (0, 4):
        pass
    build_window(coll, M)
    # tapis rond sous la chaise (sol) : anneaux concentriques
    for k, (r, hh, mm) in enumerate([(1.15, 0.012, 'rug'), (0.92, 0.014, 'rug2'), (0.70, 0.016, 'rug')]):
        cyl(coll, f'rug{k}', (-0.55, 0.30, hh / 2), r, hh, M[mm], seg=96, bevel=0.003)


def build_window(coll, M):
    """Fenêtre sur la ville de nuit (image originale de city.py), entre l'alcôve et la montée des câbles."""
    import os, tempfile, city
    Y1 = 1.45; w = WINDOW; x0, x1, z0, z1 = w['x0'], w['x1'], w['z0'], w['z1']; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; ww, hh = x1 - x0, z1 - z0
    png = os.path.join(tempfile.gettempdir(), 'edivn_city.png'); city.make(png, 1024, int(1024 * hh / ww))
    m = bpy.data.materials.new('city'); m.use_nodes = True; n, l = _nodes(m); n.clear()
    out = n.new('ShaderNodeOutputMaterial'); em = n.new('ShaderNodeEmission'); tx = n.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(png); tx.extension = 'EXTEND'
    em.inputs['Strength'].default_value = 1.15; l.new(tx.outputs['Color'], em.inputs['Color']); l.new(em.outputs[0], out.inputs[0])
    pane = plane_quad(coll, 'WINDOW', [(x0, Y1 - 0.004, z1), (x1, Y1 - 0.004, z1), (x1, Y1 - 0.004, z0), (x0, Y1 - 0.004, z0)], m)
    uv = pane.data.uv_layers.new(name='UVMap')
    for i, c in enumerate([(0, 1), (1, 1), (1, 0), (0, 0)]): uv.data[i].uv = c
    f = 0.035; d = 0.07; yc = Y1 - d / 2
    for nm, c, sz in [('win_l', (x0 - f / 2, yc, cz), (f, d, hh + 2 * f)), ('win_r', (x1 + f / 2, yc, cz), (f, d, hh + 2 * f)),
                      ('win_t', (cx, yc, z1 + f / 2), (ww, d, f)), ('win_b', (cx, yc, z0 - f / 2), (ww, d, f)),
                      ('win_mv', (cx + ww * 0.13, Y1 - 0.016, cz), (0.016, 0.024, hh)), ('win_mh', (cx, Y1 - 0.016, z0 + hh * 0.64), (ww, 0.024, 0.014))]:
        box(coll, nm, c, sz, M['frame_alu'], bevel=0.004)
    box(coll, 'win_sill', (cx, Y1 - 0.06, z0 - f - 0.012), (ww + 0.14, 0.12, 0.022), M['wood_edge'], bevel=0.005)
    # store à lamelles remonté en haut
    bm = bmesh.new()
    for i in range(5):
        bm_box(bm, (cx, Y1 - 0.045, z1 - 0.012 - i * 0.026), (ww - 0.01, 0.028, 0.012), 0.002, 1, rot=rotx(radians(28)))
    bm_to_obj(bm, 'blind', coll, M['metal2'])
    # petite plante sur l'appui
    px_ = x0 + 0.11; zs = z0 - f
    cyl(coll, 'sill_pot', (px_, Y1 - 0.07, zs + 0.028), 0.032, 0.056, M['pot'], r2=0.026, bevel=0.003)
    for i in range(7):
        a_ = i * 2 * pi / 7
        ellipsoid(coll, f'sill_leaf{i}', (px_ + 0.024 * cos(a_), Y1 - 0.07 + 0.02 * sin(a_), zs + 0.1), (0.009, 0.024, 0.06), M['leaf'],
                  rot=(0.55 * sin(a_), -0.55 * cos(a_), a_), seg=12, rings=8)


def build_alcove(coll, M, info):
    a = ALCOVE; x0, x1, z1, dep = a['x0'], a['x1'], a['z1'], a['depth']
    Y1 = 1.45; yb = Y1 + 0.16 + dep
    cx = (x0 + x1) / 2; w = x1 - x0
    # coque intérieure
    box(coll, 'alc_back', (cx, yb + 0.05, z1 / 2), (w + 0.2, 0.1, z1 + 0.1), M['wall2'], bevel=0, smooth=False)
    box(coll, 'alc_floor', (cx, (Y1 + yb) / 2, 0.0), (w + 0.2, yb - Y1, 0.02), M['metal3'], bevel=0, smooth=False)
    box(coll, 'alc_ceil', (cx, (Y1 + yb) / 2, z1 + 0.03), (w + 0.2, yb - Y1, 0.06), M['ceil'], bevel=0, smooth=False)
    box(coll, 'alc_sideL', (x0 - 0.05, (Y1 + yb) / 2, z1 / 2), (0.1, yb - Y1, z1), M['wall2'], bevel=0, smooth=False)
    box(coll, 'alc_sideR', (x1 + 0.05, (Y1 + yb) / 2, z1 / 2), (0.1, yb - Y1, z1), M['wall2'], bevel=0, smooth=False)
    box(coll, 'alc_strip_L', (x0 + 0.04, Y1 + 0.2, 1.2), (0.012, 0.012, 2.1), M['strip_cyan'], bevel=0, smooth=False)
    box(coll, 'alc_strip_R', (x1 - 0.04, Y1 + 0.2, 1.2), (0.012, 0.012, 2.1), M['strip_violet'], bevel=0, smooth=False)
    # panneau lumineux violet au plafond de l'alcôve
    box(coll, 'alc_panel', (cx, (Y1 + yb) / 2 + 0.05, z1 - 0.004), (w - 0.2, 0.45, 0.01), M['panel_light'], bevel=0, smooth=False)
    # goulotte / chemin de câbles au plafond
    box(coll, 'alc_tray', (cx, yb - 0.2, z1 - 0.15), (w - 0.1, 0.28, 0.025), M['metal2'], bevel=0.003)
    # vitre + cadre alu
    gy = Y1 + 0.02
    box(coll, 'glass', (cx, gy, z1 / 2), (w - 0.02, 0.012, z1 - 0.02), M['glass'], bevel=0, smooth=False)
    fb = 0.045
    for nm, c, s in [('fr_L', (x0 + fb / 2, gy, z1 / 2), (fb, 0.05, z1)), ('fr_R', (x1 - fb / 2, gy, z1 / 2), (fb, 0.05, z1)),
                     ('fr_T', (cx, gy, z1 - fb / 2), (w, 0.05, fb)), ('fr_B', (cx, gy, 0.03), (w, 0.05, 0.06)),
                     ('fr_M', (cx, gy, z1 / 2), (0.03, 0.05, z1)), ('fr_H', (cx, gy, 1.78), (w, 0.04, 0.03))]:
        box(coll, nm, c, s, M['frame_alu'], bevel=0.004)
    # baies serveurs
    rng = random.Random(7)
    leds = []
    for ri, rcx in enumerate([x0 + 0.38 + 0.0, x1 - 0.38]):
        rack(coll, M, rcx, 1.62 + 0.18, rng, leds)
    info['leds_all'] = leds
    # lumières intérieures (traversent la vitre : rayons d'ombre transparents)
    return


def rack(coll, M, cx, yf, rng, leds):
    """Baie serveur : cx = centre x, yf = plan de la face avant."""
    W, D, zb, zt = 0.56, 0.5, 0.06, 2.08
    # montants + plinthe + toit
    bmf = bmesh.new()
    for sx in (-1, 1):
        for sy in (0, 1):
            bm_box(bmf, (cx + sx * (W / 2 - 0.015), yf + 0.02 + sy * (D - 0.04), (zb + zt) / 2), (0.03, 0.03, zt - zb), 0.003, 1)
    bm_box(bmf, (cx, yf + D / 2, zt), (W, D, 0.03), 0.004, 1)
    bm_box(bmf, (cx, yf + D / 2, zb + 0.02), (W, D, 0.04), 0.004, 1)
    for sx in (-1, 1):
        bm_cyl(bmf, (cx + sx * (W / 2 - 0.04), yf + 0.06, 0.03), 0.018, 0.06, 14)
        bm_cyl(bmf, (cx + sx * (W / 2 - 0.04), yf + D - 0.06, 0.03), 0.018, 0.06, 14)
    bm_to_obj(bmf, 'rack_frame', coll, M['metal_dark'])
    # panneaux latéraux sombres + fond
    bm = bmesh.new()
    for sx in (-1, 1): bm_box(bm, (cx + sx * (W / 2 - 0.004), yf + D / 2, (zb + zt) / 2), (0.008, D, zt - zb), 0, 1)
    bm_box(bm, (cx, yf + D - 0.004, (zb + zt) / 2), (W, 0.008, zt - zb), 0, 1)
    bm_to_obj(bm, 'rack_sides', coll, M['metal3'], smooth=False)
    UH = 0.0445
    z = zb + 0.07
    plan = [('ups', 3), ('blank', 1), ('server', 2), ('server', 1), ('switch', 1), ('patch', 1), ('blank', 1), ('server', 2), ('drive', 2), ('server', 1),
            ('switch', 1), ('patch', 1), ('server', 1), ('blank', 1), ('server', 2), ('drive', 2), ('switch', 1), ('server', 1), ('blank', 1), ('server', 2),
            ('patch', 1), ('switch', 1), ('server', 1), ('blank', 1), ('server', 1), ('drive', 2), ('switch', 1)]
    rng.shuffle(plan)
    plan = [('ups', 3)] + [p for p in plan if p[0] != 'ups']
    mats = ['metal_dark', 'metal2', 'metal3']
    face = {k: bmesh.new() for k in mats}
    dark = bmesh.new(); glow = {k: bmesh.new() for k in ('cyan', 'violet', 'amber', 'green', 'red', 'pink')}; ports = bmesh.new()
    cables = []
    fy = yf + 0.012
    colors = ['cyan', 'violet', 'amber', 'green', 'cyan', 'violet', 'cyan', 'pink']
    for kind, u in plan:
        h = u * UH - 0.003
        if z + h > zt - 0.06: break
        zc = z + h / 2
        mk = rng.choice(mats)
        bm_box(face[mk], (cx, fy, zc), (W - 0.1, 0.024, h), 0.0015, 1)
        # oreilles de baie
        for sx in (-1, 1): bm_box(dark, (cx + sx * (W / 2 - 0.045), fy - 0.013, zc), (0.012, 0.004, h * 0.6), 0, 1)
        fx0 = cx - (W - 0.1) / 2 + 0.02; fx1 = cx + (W - 0.1) / 2 - 0.02; fyy = fy - 0.0125
        if kind == 'server':
            nsl = max(3, int(h / 0.0065)); vx1 = cx + 0.02
            for i in range(nsl):
                bm_box(dark, ((fx0 + vx1) / 2, fyy, z + 0.006 + i * (h - 0.012) / max(nsl - 1, 1)), (vx1 - fx0, 0.003, 0.0025), 0, 1)
            for j in range(2 if u == 1 else 3):
                c = rng.choice(['cyan', 'green', 'green', 'amber', 'violet'])
                zz = zc + (0.0 if u == 1 else (j - 1) * 0.022)
                lx = cx + 0.13
                bm_box(glow[c], (lx + j * 0.0 + (0 if u > 1 else j * 0.014), fyy - 0.002, zz), (0.006, 0.003, 0.004), 0, 1)
                leds.append(dict(p=(lx + (0 if u > 1 else j * 0.014), fyy - 0.004, zz), c=c, blink=rng.random() < 0.7))
            bm_cyl(dark, (cx + 0.2, fyy - 0.0, zc), 0.007, 0.004, 12, rot=rotx(pi / 2))
        elif kind == 'switch':
            nports = 16
            for i in range(nports):
                px_ = fx0 + 0.02 + i * ((fx1 - fx0 - 0.1) / (nports - 1))
                bm_box(ports, (px_, fyy, zc - 0.004), (0.0105, 0.004, 0.0085), 0, 1)
                if rng.random() < 0.55:
                    c = rng.choice(['green', 'green', 'amber', 'cyan'])
                    bm_box(glow[c], (px_, fyy - 0.0025, zc + 0.0085), (0.0035, 0.002, 0.0025), 0, 1)
                    if rng.random() < 0.35: leds.append(dict(p=(px_, fyy - 0.004, zc + 0.0085), c=c, blink=True))
            bm_box(glow[rng.choice(['violet', 'cyan'])], (fx1 - 0.015, fyy - 0.002, zc + 0.008), (0.012, 0.003, 0.004), 0, 1)
        elif kind == 'patch':
            for i in range(24):
                px_ = fx0 + 0.015 + i * ((fx1 - fx0 - 0.05) / 23)
                bm_cyl(ports, (px_, fyy, zc), 0.0058, 0.005, 10, rot=rotx(pi / 2))
                if rng.random() < 0.5:
                    cables.append((px_, fyy - 0.003, zc, rng.choice(['violet', 'cyan', 'pink', 'amber'])))
        elif kind == 'drive':
            nb = 6
            for i in range(nb):
                px_ = fx0 + 0.02 + i * ((fx1 - fx0 - 0.04) / nb)
                bm_box(dark, (px_ + 0.03, fyy, zc), (0.05, 0.004, h * 0.62), 0, 1)
                c = rng.choice(['green', 'green', 'cyan', 'amber'])
                bm_box(glow[c], (px_ + 0.03, fyy - 0.003, zc - h * 0.26), (0.006, 0.002, 0.0025), 0, 1)
                if rng.random() < 0.4: leds.append(dict(p=(px_ + 0.03, fyy - 0.005, zc - h * 0.26), c=c, blink=True))
        elif kind == 'ups':
            for i in range(9):
                bm_box(dark, (cx - 0.12, fyy, z + 0.02 + i * 0.0125), (0.2, 0.003, 0.004), 0, 1)
            bm_box(dark, (cx + 0.15, fyy, zc), (0.1, 0.004, 0.05), 0, 1)
            for i in range(5):
                bm_box(glow['green'], (cx + 0.12 + i * 0.015, fyy - 0.003, zc), (0.01, 0.002, 0.012), 0, 1)
        elif kind == 'blank':
            bm_box(dark, (cx, fyy, zc), (W - 0.2, 0.002, 0.003), 0, 1)
        z += u * UH
    for k, b in face.items(): bm_to_obj(b, f'rack_face_{k}', coll, M[k])
    bm_to_obj(dark, 'rack_dark', coll, M['vent'], smooth=False)
    bm_to_obj(ports, 'rack_ports', coll, M['vent'], smooth=False)
    for k, b in glow.items(): bm_to_obj(b, f'rack_led_{k}', coll, M['led_' + k], smooth=False)
    cm = {'violet': M['cable_violet'], 'cyan': M['cable_cyan'], 'pink': M['cable_pink'], 'amber': M['cable_amber']}
    for i, (x, y, zc, c) in enumerate(cables[:14]):
        dz = -0.12 - 0.05 * (i % 3); dx = (0.02 if i % 2 else -0.02)
        tube(coll, f'rack_cable{i}', [(x, y, zc), (x, y - 0.03, zc - 0.01), (x + dx, y - 0.04, zc + dz * 0.5), (x + dx * 1.5, y - 0.02, zc + dz)], 0.0032, cm[c], res=2)


def build_cables_wall(coll, M, info, coll_desk=None):
    """4 câbles colorés : du switch, le long du mur, vers l'alcôve.
    La queue posée sur le bureau (ports du switch, passage près de la tasse) est rendue avec le calque `desk` (coll_desk), pour bouger avec la tasse et le switch ;
    elle passe derrière le bord arrière du plateau, qui cache la jonction. La montée le long du mur reste dans le calque `bg`."""
    sx, sy = SWITCH['c']; Y = 1.45
    cols = ['cable_violet', 'cable_cyan', 'cable_pink', 'cable_amber']
    a = ALCOVE
    for i, cn in enumerate(cols):
        xv = sx + 0.17 + 0.022 * i                    # montée verticale (entre le switch et le panneau de lattes)
        zh = 2.00 + 0.024 * i                          # palier horizontal : le plus à droite monte le plus haut
        px_ = sx + 0.06 + 0.026 * i                    # ports en face avant du switch
        tail = [(px_, sy - 0.10, 0.775), (px_, sy - 0.15, 0.775), (px_ + 0.10, sy - 0.16, 0.76), (xv + 0.06, sy + 0.05, 0.765),
                (xv + 0.02, 1.31, 0.762), (xv, 1.355, 0.748), (xv, 1.375, 0.66)]          # franchit le bord arrière du plateau (Y1 = 1.35) et disparaît derrière lui
        riser = [(xv, 1.40, 0.62), (xv, Y - 0.05, 0.775),
               (xv, Y - 0.018, 0.9), (xv, Y - 0.018, 1.4), (xv, Y - 0.018, zh - 0.14), (xv - 0.05, Y - 0.018, zh - 0.02), (xv - 0.2, Y - 0.018, zh),
               (xv - 0.7, Y - 0.018, zh + 0.0), (a['x1'] + 0.25, Y - 0.018, zh), (a['x1'] + 0.07, Y - 0.018, zh)]
        rest = []
        pts = riser + rest
        if coll_desk is not None: tube(coll_desk, f'desk_cable{i}', tail, 0.0075, M[cn], res=3)
        else: pts = tail + pts
        tube(coll, f'wall_cable{i}', pts, 0.0075, M[cn], res=3)
    # entrée de câble dans le mur près du cadre
    box(coll, 'cable_gland', (a['x1'] + 0.045, Y - 0.02, 2.06), (0.07, 0.03, 0.14), M['metal3'], bevel=0.004)
    # clips de fixation
    bm = bmesh.new()
    for xc in (sx + 0.28, sx + 0.23):
        pass
    for zz in (1.0, 1.5):
        bm_box(bm, (sx + 0.17 + 0.033, Y - 0.014, zz), (0.1, 0.02, 0.014), 0.003, 1)
    for xx in (0.0, -0.3, -0.6, -0.9):
        bm_box(bm, (xx, Y - 0.014, 2.0 + 0.045), (0.014, 0.02, 0.12), 0.003, 1)
    bm_to_obj(bm, 'cable_clips', coll, M['metal3'])


def build_pc_tower(coll, M):
    cx, cy = 0.55, 1.0
    bm = bmesh.new(); bm_box(bm, (0, 0, 0), (0.22, 0.45, 0.48), 0.012, 3)
    bm_to_obj(bm, 'tower', coll, M['plastic'], loc=(cx, cy, 0.24), rot=(0, 0, radians(-8)))
    # liseré lumineux avant
    fr = Matrix.Translation((cx, cy, 0.24)) @ rotz(radians(-8))
    box(coll, 'tower_strip', (-0.06, -0.226, 0.0), (0.012, 0.004, 0.40), M['strip_cyan'], bevel=0, smooth=False, frame=fr)
    box(coll, 'tower_vent', (0.04, -0.226, 0.0), (0.09, 0.004, 0.36), M['vent'], bevel=0.002, frame=fr)
    # trois ventilateurs lumineux en façade
    for k, mm in enumerate(['strip_cyan', 'strip_violet', 'neon']):
        zc = 0.13 - k * 0.13
        tube(coll, f'tower_fan{k}', [tuple(fr @ Vector((0.035 + 0.048 * cos(t), -0.232, zc + 0.048 * sin(t)))) for t in [i * pi / 4 for i in range(8)]], 0.0055, M[mm], cyclic=True)
        cyl(coll, f'tower_hub{k}', (0.035, -0.229, zc), 0.014, 0.006, M['metal2'], seg=16, rot=(radians(90), 0, 0), frame=fr)


def build_under_desk(coll, M, z, X0, X1, Y1):
    """Sous le plateau : ruban lumineux, goulotte, multiprise, faisceau de câbles."""
    box(coll, 'under_led', ((X0 + X1) / 2 - 0.25, Y1 - 0.035, z - 0.05), (X1 - X0 - 0.75, 0.014, 0.012), M['strip_violet'], bevel=0, smooth=False)
    box(coll, 'under_tray', (0.9, Y1 - 0.16, z - 0.16), (1.1, 0.14, 0.02), M['metal2'], bevel=0.004)
    box(coll, 'power_strip', (1.15, 1.05, 0.03), (0.46, 0.075, 0.042), M['plastic2'], bevel=0.008)
    for i in range(5):
        box(coll, f'plug{i}', (0.97 + i * 0.085, 1.05, 0.056), (0.045, 0.045, 0.012), M['black'], bevel=0.003)
    box(coll, 'power_led', (1.37, 1.01, 0.05), (0.018, 0.004, 0.01), M['led_red'], bevel=0, smooth=False)
    for i, (cn, dx) in enumerate([('cable_black', 0.0), ('cable_violet', 0.035), ('cable_cyan', 0.07), ('cable_black', 0.105)]):
        xa = 0.98 + dx
        tube(coll, f'drop{i}', [(xa, Y1 - 0.1, z - 0.05), (xa + 0.02, Y1 - 0.18, z - 0.19), (xa + 0.04, 1.12, 0.34), (xa - 0.12 + dx, 1.02, 0.09), (0.99 + i * 0.085, 1.05, 0.07)], 0.0055, M[cn], res=2)


def build_desk_extras(coll, M, z):
    """Objets d'administrateur à droite du moniteur : boîtier de stockage et téléphone IP."""
    fr = Matrix.Translation((1.66, 1.14, z)) @ rotz(radians(-14))
    box(coll, 'nas', (0, 0, 0.085), (0.19, 0.17, 0.17), M['metal_dark'], bevel=0.012, seg=3, frame=fr)
    for i in range(4):
        x = -0.062 + i * 0.041
        box(coll, f'nas_bay{i}', (x, -0.086, 0.082), (0.033, 0.006, 0.12), M['metal2'], bevel=0.003, frame=fr)
        box(coll, f'nas_led{i}', (x, -0.0905, 0.03), (0.012, 0.003, 0.006), M['led_green' if i < 3 else 'led_amber'], bevel=0, smooth=False, frame=fr)
    box(coll, 'nas_line', (0, -0.087, 0.155), (0.15, 0.003, 0.005), M['strip_cyan'], bevel=0, smooth=False, frame=fr)
    fr = Matrix.Translation((1.45, 0.77, z)) @ rotz(radians(16))
    box(coll, 'phone', (0, 0, 0.022), (0.17, 0.15, 0.036), M['plastic2'], bevel=0.012, seg=3, frame=fr, rot=(radians(9), 0, 0))
    box(coll, 'phone_scr', (0.03, 0.035, 0.047), (0.08, 0.05, 0.004), mat('phone_lcd', '#0b2030', 0.2, emit=1.6, emit_color='#35c9e8'), bevel=0.001, frame=fr, rot=(radians(9), 0, 0))
    box(coll, 'handset', (-0.058, 0, 0.055), (0.04, 0.165, 0.028), M['plastic'], bevel=0.012, seg=3, frame=fr, rot=(radians(9), 0, 0))
    for r_ in range(3):
        for c_ in range(3):
            box(coll, f'pkey{r_}{c_}', (0.008 + c_ * 0.022, -0.05 + r_ * 0.02, 0.043), (0.016, 0.012, 0.006), M['key'], bevel=0.001, frame=fr, rot=(radians(9), 0, 0))
    tube(coll, 'phone_cord', [tuple(fr @ Vector(p)) for p in [(-0.07, -0.085, 0.04), (-0.12, -0.09, 0.008), (-0.13, -0.02, 0.008), (-0.1, 0.07, 0.008), (-0.06, 0.08, 0.02)]], 0.0035, M['cable_black'], res=2)


def build_desk(coll, M, info, scene):
    z = 0.74; X0, X1, Y0, Y1 = -1.1, 2.6, 0.55, 1.35
    # plateau
    box(coll, 'desktop', ((X0 + X1) / 2, (Y0 + Y1) / 2, z - 0.02), (X1 - X0, Y1 - Y0, 0.04), M['wood'], bevel=0.008, seg=3)
    # pied gauche (panneau) + caisson à droite + traverse
    box(coll, 'desk_leg_L', (X0 + 0.04, (Y0 + Y1) / 2 + 0.02, (z - 0.04) / 2), (0.04, 0.72, z - 0.04), M['metal_dark'], bevel=0.004)
    box(coll, 'desk_cab', (X1 - 0.30, (Y0 + Y1) / 2 + 0.03, (z - 0.04) / 2), (0.52, 0.70, z - 0.04), M['plastic2'], bevel=0.006)
    for k in range(3):
        zc = 0.12 + k * 0.2
        box(coll, f'drawer{k}', (X1 - 0.30, Y0 + 0.036, zc + 0.08), (0.48, 0.012, 0.17), M['metal2'], bevel=0.004)
        box(coll, f'handle{k}', (X1 - 0.30, Y0 + 0.018, zc + 0.15), (0.2, 0.014, 0.012), M['chrome'], bevel=0.004)
    box(coll, 'desk_rail', ((X0 + X1) / 2 - 0.2, Y1 - 0.08, z - 0.12), (X1 - X0 - 0.7, 0.03, 0.12), M['metal3'], bevel=0.003)
    # prise multiprise sous le bord arrière + câble
    # tapis de bureau
    kx, ky = KB['c']
    box(coll, 'deskmat', (-0.17, 0.68, z + 0.0015), (0.80, 0.42, 0.003), M['deskmat'], bevel=0.0012, rot=(0, 0, KB['rz']))
    build_pc_tower(coll, M)
    build_under_desk(coll, M, z, X0, X1, Y1)
    build_desk_extras(coll, M, z)
    # ---------------- écran principal ----------------
    fr = Matrix.Translation((1.0, 1.0, 1.397)) @ rotz(radians(-6)) @ Matrix.Scale(1.3, 4); wdt = 1.0; hgt = wdt * 9 / 16
    box(coll, 'main_body', (0, 0.0155, 0), (wdt + 0.026, 0.031, hgt + 0.03), M['plastic'], bevel=0.005, seg=2, frame=fr)
    box(coll, 'main_chin', (0, 0.0155, -hgt / 2 - 0.012), (0.1, 0.0305, 0.012), M['metal2'], bevel=0.003, frame=fr)
    box(coll, 'main_rear', (0, 0.058, 0.03), (0.54, 0.05, hgt * 0.62), M['plastic2'], bevel=0.012, seg=3, frame=fr)
    box(coll, 'main_neck', (0, 0.085, -0.22), (0.07, 0.03, 0.34), M['metal_dark'], bevel=0.006, frame=fr)
    box(coll, 'main_base', (0, -0.02, -0.5), (0.34, 0.2, 0.014), M['metal_dark'], bevel=0.005, rot=(0, 0, 0), frame=fr)
    cs = [(-wdt / 2, -0.0008, hgt / 2), (wdt / 2, -0.0008, hgt / 2), (wdt / 2, -0.0008, -hgt / 2), (-wdt / 2, -0.0008, -hgt / 2)]
    corners = [tuple(fr @ Vector(c)) for c in cs]
    sm = plane_quad(coll, 'SCREEN_MAIN', corners, M['screen_main'])
    # voyant de veille
    box(coll, 'main_led', (0.42, -0.0, -hgt / 2 - 0.0115), (0.006, 0.003, 0.003), M['led_cyan'], bevel=0, smooth=False, frame=fr)
    info['main_frame'] = fr
    # ---------------- écran secondaire ----------------
    fr2 = Matrix.Translation((2.05, 1.05, 1.12)) @ rotz(radians(-20)); w2, h2 = 0.55, 0.45
    box(coll, 'side_body', (0, 0.013, 0), (w2 + 0.022, 0.026, h2 + 0.024), M['plastic'], bevel=0.005, frame=fr2)
    box(coll, 'side_rear', (0, 0.045, 0.02), (0.3, 0.04, h2 * 0.55), M['plastic2'], bevel=0.01, seg=3, frame=fr2)
    box(coll, 'side_neck', (0, 0.07, -0.19), (0.05, 0.025, 0.28), M['metal_dark'], bevel=0.005, frame=fr2)
    box(coll, 'side_base', (0, -0.01, -0.378), (0.26, 0.17, 0.013), M['metal_dark'], bevel=0.005, frame=fr2)
    cs = [(-w2 / 2, -0.0008, h2 / 2), (w2 / 2, -0.0008, h2 / 2), (w2 / 2, -0.0008, -h2 / 2), (-w2 / 2, -0.0008, -h2 / 2)]
    plane_quad(coll, 'SCREEN_SIDE', [tuple(fr2 @ Vector(c)) for c in cs], M['screen_side'])
    info['side_frame'] = fr2
    # ---------------- clavier ----------------
    kfr = Matrix.Translation((KB['c'][0], KB['c'][1], z + 0.003)) @ rotz(KB['rz'])
    kw, kd = 0.43, 0.135
    bm = bmesh.new(); bm_box(bm, (0, 0, 0.012), (kw, kd, 0.024), 0.005, 2)
    bm_to_obj(bm, 'kb_body', coll, M['keybase'], frame=kfr)
    bm = bmesh.new(); bm_box(bm, (0, 0, 0.0245), (kw - 0.012, kd - 0.012, 0.002), 0, 1); bm_to_obj(bm, 'kb_glow', coll, M['keyglow'], frame=kfr, smooth=False)
    bm = bmesh.new(); rows = [15, 14, 14, 13, 12]; pitch = (kw - 0.02) / 15
    for r, nk in enumerate(rows):
        y = kd / 2 - 0.017 - r * 0.0235
        n_ = nk if r < 4 else 6
        for k in range(nk):
            x = -kw / 2 + 0.014 + (k + 0.5) * pitch * (15 / nk)
            if r == 4:
                if k in (0, 1, 2): x = -kw / 2 + 0.03 + k * 0.03
                elif k == 3: x = 0.0
                else: x = kw / 2 - 0.1 + (k - 4) * 0.026
                w_ = 0.026 if k != 3 else 0.17
                if k == 3: pass
            else:
                w_ = pitch * (15 / nk) - 0.0035
            bm_box(bm, (x, y, 0.0285), (w_, 0.0195, 0.0075), 0.0013, 1)
    bm_to_obj(bm, 'kb_keys', coll, M['key'], frame=kfr)
    # ---------------- souris ----------------
    mfr = Matrix.Translation((MOUSE['c'][0], MOUSE['c'][1], z + 0.003)) @ rotz(KB['rz'])
    ellipsoid(coll, 'mouse', (0, 0, 0.004), (0.03, 0.05, 0.022), M['plastic2'], frame=mfr, seg=28, rings=14)
    # coupe la moitié basse (le dessous disparaît dans le tapis)
    box(coll, 'mouse_wheel', (0, 0.012, 0.0255), (0.006, 0.016, 0.004), M['strip_violet'], bevel=0.0015, frame=mfr)
    tube(coll, 'mouse_cable', [(MOUSE['c'][0], MOUSE['c'][1] + 0.05, z + 0.006), (MOUSE['c'][0] - 0.03, MOUSE['c'][1] + 0.12, z + 0.006), (MOUSE['c'][0] - 0.1, MOUSE['c'][1] + 0.24, z + 0.006), (MOUSE['c'][0] - 0.12, MOUSE['c'][1] + 0.4, z + 0.006)], 0.0022, M['cable_black'], res=2)
    # ---------------- switch ----------------
    sx, sy = SWITCH['c']; sfr = Matrix.Translation((sx, sy, z + 0.025)) @ rotz(radians(-4))
    box(coll, 'switch_body', (0, 0, 0), (0.34, 0.2, 0.045), M['metal_dark'], bevel=0.004, frame=sfr)
    box(coll, 'switch_top', (0, 0.0, 0.0235), (0.33, 0.19, 0.003), M['metal2'], bevel=0.0015, frame=sfr)
    bm = bmesh.new(); bmled = {k: bmesh.new() for k in ('green', 'cyan', 'amber')}
    rng = random.Random(3)
    for i in range(8):
        x = -0.15 + i * 0.026
        bm_box(bm, (x, -0.1, -0.002), (0.0145, 0.006, 0.0115), 0, 1)
        c = rng.choice(['green', 'green', 'cyan', 'amber', 'green'])
        bm_box(bmled[c], (x, -0.1, 0.0125), (0.005, 0.004, 0.003), 0, 1)
        INFO.setdefault('switch_leds', []).append(dict(p=tuple(sfr @ Vector((x, -0.103, 0.0125))), c=c))
    bm_to_obj(bm, 'switch_ports', coll, M['vent'], frame=sfr, smooth=False)
    for k, b in bmled.items(): bm_to_obj(b, f'switch_led_{k}', coll, M['led_' + k], frame=sfr, smooth=False)
    bm = bmesh.new()
    for i in range(7): bm_box(bm, (0.14 - 0.0 + 0.0, -0.1, 0.0), (0.0, 0.0, 0.0), 0, 1) if False else None
    bm.free()
    for i in range(4):  # 4 petits repères colorés sur le côté du switch (câbles branchés à l'avant)
        pass
    # ---------------- tasse ----------------
    mx, my = MUG['c']
    mugb = bmesh.new(); bm_cyl(mugb, (0, 0, 0.045), 0.04, 0.09, 40, bevel=0.002)
    # cavité : on retire le disque supérieur
    bmesh.ops.delete(mugb, geom=[f for f in mugb.faces if f.normal.z > 0.9], context='FACES_ONLY')
    inner = bmesh.ops.extrude_face_region(mugb, geom=list(mugb.edges)) if False else None
    mugb.free()
    # tasse en deux solides : coque extérieure + intérieur (vide simulé par un disque de café sous le bord)
    bm = bmesh.new(); bm_cyl(bm, (0, 0, 0.045), 0.04, 0.09, 40)
    # extrusion du rebord vers l'intérieur
    top = [f for f in bm.faces if f.normal.z > 0.9][0]
    r1 = bmesh.ops.inset_region(bm, faces=[top], thickness=0.004, depth=0.0)
    r2 = bmesh.ops.extrude_face_region(bm, geom=[top]); vv = [v for v in r2['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, -0.082), verts=vv)
    bm_to_obj(bm, 'mug', coll, M['mug'], loc=(mx, my, z), rot=(0, 0, 0))
    cyl(coll, 'mug_coffee', (mx, my, z + 0.076), 0.0355, 0.003, M['mug_in'], seg=32)
    tube(coll, 'mug_handle', [(mx + 0.036, my, z + 0.07), (mx + 0.062, my, z + 0.065), (mx + 0.065, my, z + 0.04), (mx + 0.04, my, z + 0.022)], 0.0055, M['mug'], res=4)
    info['steam'] = (mx, my, z + 0.1)
    # ---------------- lampe ambre ----------------
    lx, ly = 2.52, 0.93
    cyl(coll, 'lamp_base', (lx, ly, z + 0.008), 0.075, 0.016, M['lamp'], seg=40, bevel=0.004)
    cyl(coll, 'lamp_post', (lx, ly, z + 0.17), 0.007, 0.34, M['lamp'], seg=14)
    ang = radians(-18)
    # bras articulé
    j1 = (lx, ly, z + 0.30); j2 = (lx - 0.10, ly - 0.03, z + 0.46)
    d = Vector(j2) - Vector(j1)
    arm = cyl(coll, 'lamp_arm', tuple((Vector(j1) + Vector(j2)) / 2), 0.006, d.length, M['lamp'], seg=12)
    arm.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    ellipsoid(coll, 'lamp_j1', j1, 0.012, M['lamp'], seg=14, rings=8); ellipsoid(coll, 'lamp_j2', j2, 0.012, M['lamp'], seg=14, rings=8)
    # abat-jour : cône qui regarde vers le bas / gauche
    hc = (lx - 0.17, ly - 0.05, z + 0.46)
    shade = bmesh.new(); bm_cyl(shade, (0, 0, 0), 0.085, 0.12, 40, r2=0.03)
    bmesh.ops.delete(shade, geom=[f for f in shade.faces if abs(f.normal.z) > 0.9], context='FACES_ONLY')
    bmesh.ops.solidify(shade, geom=list(shade.faces), thickness=0.003)
    shade_obj = bm_to_obj(shade, 'lamp_shade', coll, M['lamp_shade'], loc=hc, rot=(0, radians(-35) * -1, 0))
    shade_obj.rotation_euler = (radians(18), radians(-148 + 180 - 0), 0)  # axe Z local -> direction visée
    d_dir = Vector((-0.30, -0.18, -0.94)).normalized()
    shade_obj.rotation_euler = d_dir.to_track_quat('-Z', 'Y').to_euler()
    bulb_c = Vector(hc) + d_dir * 0.035
    ellipsoid(coll, 'lamp_bulb', tuple(bulb_c), 0.022, M['bulb'], seg=16, rings=10)
    info['lamp_head'] = tuple(hc); info['lamp_dir'] = tuple(d_dir)
    # cône de lumière visible (faux volume)
    cone_len = 0.40
    ccen = Vector(hc) + d_dir * (cone_len / 2 + 0.06)
    cb = bmesh.new(); bm_cyl(cb, (0, 0, 0), 0.085, cone_len, 36, r2=0.2); 
    bmesh.ops.delete(cb, geom=[f for f in cb.faces if abs(f.normal.z) > 0.9], context='FACES_ONLY')
    cone = bm_to_obj(cb, 'lamp_beam', coll, M['beam'], loc=tuple(ccen), smooth=False)
    cone.rotation_euler = d_dir.to_track_quat('-Z', 'Y').to_euler()
    cone.visible_shadow = False
    # fix orientation: narrow end near the lamp (cyl radius1 at -Z end... ) -> base radius1 (bottom, -Z local) is 0.075 ; la direction -Z locale = d_dir => bas = loin de la lampe
    # on inverse r1/r2 en retournant le cône
    cone.rotation_euler = (-d_dir).to_track_quat('-Z', 'Y').to_euler()
    info['lamp_light'] = tuple(Vector(hc) + d_dir * 0.05)
    # ---------------- post-it (sans texte) ----------------
    fr = info['main_frame']
    for nm, loc, rot, m_, sz in [('pn1', (-0.54, -0.0016, 0.215), radians(9), 'postit_y', 0.07), ('pn2', (-0.535, -0.0016, 0.135), radians(-6), 'postit_p', 0.065),
                                 ('pn3', (-0.30, -0.0016, hgt / 2 + 0.017), radians(3), 'postit_c', 0.06)]:
        postit(coll, M, nm, fr, loc, rot, m_, sz)
    # ---------------- chat endormi ----------------
    build_cat(coll, M, info, z)
    # câble d'alimentation sortant du moniteur vers le mur
    tube(coll, 'main_power', [tuple(info['main_frame'] @ Vector((0.0, 0.1, -0.5))), (0.95, 1.2, 0.76), (0.9, 1.3, 0.76), (0.88, 1.42, 0.8)], 0.004, M['cable_black'], res=2)
    # ordinateur : petit routeur / hub USB sur le bureau côté gauche (volume lisible)
    box(coll, 'hub', (-0.55, 1.2, z + 0.015), (0.12, 0.07, 0.03), M['metal2'], bevel=0.004, rot=(0, 0, radians(8)))
    box(coll, 'hub_led', (-0.55 + 0.04, 1.2 - 0.036, z + 0.02), (0.008, 0.002, 0.004), M['led_green'], bevel=0, smooth=False, rot=(0, 0, radians(8)))
    # carnet fermé + stylo, côté gauche du bureau
    box(coll, 'notebook', (-0.85, 0.98, z + 0.012), (0.2, 0.14, 0.024), M['book1'], bevel=0.004, rot=(0, 0, radians(-12)))
    box(coll, 'notebook_pg', (-0.85, 0.98, z + 0.012), (0.19, 0.13, 0.02), M['paper'], bevel=0.0005, rot=(0, 0, radians(-12)))
    cyl(coll, 'pen', (-0.62, 0.80, z + 0.005), 0.004, 0.14, M['metal2'], seg=10, rot=(0, radians(90), radians(20)))


def postit(coll, M, name, frame, loc, rot, mname, sz):
    bm = bmesh.new()
    # petite courbure : quad à 6 sommets en bandes
    n = 6; vs = []
    for i in range(n + 1):
        t = i / n; y = -0.0 - 0.003 * t * t  # le bas se décolle un peu
        vs.append((bm.verts.new((-sz / 2, y, sz / 2 - t * sz)), bm.verts.new((sz / 2, y, sz / 2 - t * sz))))
    for i in range(n): bm.faces.new((vs[i][0], vs[i][1], vs[i + 1][1], vs[i + 1][0]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.0006)
    bm_to_obj(bm, name, coll, M[mname], loc=loc, rot=(0, rot, 0), frame=frame)


def build_cat(coll, M, info, z):
    import os
    if os.environ.get('CAT_OLD') != '1': return build_cat_q(coll, M, info, z)
    return build_cat_old(coll, M, info, z)


def build_cat_old(coll, M, info, z):
    cx, cy = CAT['c']; fr = Matrix.Translation((cx, cy, z)) @ rotz(CAT['rz'])
    E = lambda n, c, r, m, **k: ellipsoid(coll, n, c, r, m, frame=fr, **k)
    # corps : miche allongée, epaule, hanche et patte arriere
    E('cat_body', (0, 0, 0.060), (0.150, 0.098, 0.064), M['fur'], seg=40, rings=22)
    E('cat_shoulder', (0.050, 0.0, 0.070), (0.090, 0.088, 0.060), M['fur'], seg=32, rings=18)
    E('cat_haunch', (-0.075, -0.050, 0.052), (0.088, 0.068, 0.054), M['fur'], seg=32, rings=18)
    E('cat_hindfoot', (-0.020, -0.088, 0.016), (0.046, 0.021, 0.016), M['fur_light'], seg=16, rings=10)
    # tete posee sur les pattes : crane, joues, museau, menton, nez
    E('cat_head', (0.135, 0.015, 0.050), (0.060, 0.056, 0.048), M['fur'], rot=(0, 0, radians(-8)), seg=36, rings=20)
    for s_ in (-1, 1):
        E(f'cat_cheek{s_}', (0.150, 0.015 + s_ * 0.042, 0.040), (0.036, 0.026, 0.028), M['fur'], seg=20, rings=12)
    E('cat_muzzle', (0.190, 0.015, 0.040), (0.029, 0.027, 0.020), M['fur_light'], seg=20, rings=12)
    E('cat_chin', (0.200, 0.015, 0.027), (0.021, 0.020, 0.012), M['fur_light'], seg=14, rings=8)
    E('cat_nose', (0.217, 0.015, 0.046), (0.007, 0.009, 0.0055), M['nose'], seg=12, rings=8)
    # oreilles : cone aplati, ouvert vers l'exterieur, avec l'interieur rose
    for s_ in (-1, 1):
        bm = bmesh.new(); bm_cyl(bm, (0, 0, 0), 0.028, 0.066, 4, r2=0.003)
        bm_to_obj(bm, f'cat_ear{s_}', coll, M['fur'], loc=(0.100, 0.015 + s_ * 0.042, 0.088), rot=(s_ * radians(-16), radians(-12), radians(45)), frame=fr)
        bm = bmesh.new(); bm_cyl(bm, (0, 0, 0), 0.018, 0.052, 4, r2=0.002)
        bm_to_obj(bm, f'cat_ear_in{s_}', coll, M['nose'], loc=(0.106, 0.015 + s_ * 0.0415, 0.088), rot=(s_ * radians(-16), radians(-12), radians(45)), frame=fr)
    # pattes avant repliees sous le menton
    E('cat_paw_a', (0.172, -0.038, 0.013), (0.040, 0.017, 0.015), M['fur_light'], seg=16, rings=10)
    E('cat_paw_b', (0.172, 0.068, 0.013), (0.040, 0.017, 0.015), M['fur_light'], seg=16, rings=10)
    # yeux clos : arcs en U
    for s_ in (-1, 1):
        yc = 0.015 + s_ * 0.027
        pts_ = [(0.173 + 0.0 * k, yc + (k - 2) * 0.0065, 0.0585 - 0.0035 * (1 - abs(k - 2) / 2.0)) for k in range(5)]
        pts_ = [(0.178, yc + (k - 2) * 0.0065, 0.0555 + 0.0028 * abs(k - 2) ** 1.4 / 1.4) for k in range(5)]
        tube(coll, f'cat_eye{s_}', [tuple(fr @ Vector(p)) for p in pts_], 0.0022, M['black'], res=3)
    # queue : arc lisse qui entoure le corps, pointe plus claire
    pts = [(-0.14, 0.01, 0.032), (-0.185, 0.05, 0.026), (-0.18, 0.105, 0.022), (-0.12, 0.138, 0.022), (-0.03, 0.142, 0.022), (0.06, 0.13, 0.022), (0.13, 0.108, 0.022)]
    tube(coll, 'cat_tail', [tuple(fr @ Vector(p)) for p in pts], 0.026, M['fur'], radii=[0.95, 1.0, 0.98, 0.92, 0.86, 0.78, 0.66], res=8)
    E('cat_tailtip', (0.135, 0.105, 0.022), (0.020, 0.017, 0.017), M['fur_light'], seg=14, rings=8)
    info['cat_frame'] = fr


def build_cat_q(coll, M, info, z):
    """Chat endormi du pack Quaternius (CC0), posé en boule : voir tools/blender/hybride/catq.py ; robe : variable d'environnement CAT_COAT (voir catcoats.py)"""
    import sys, numpy as np
    sys.path.insert(0, os.environ.get('CATQ_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hybride')))
    import catq, catcoats
    P = catq.PARAMS
    V, F, Mi, X = catq.make()
    V = V - np.array([0.0, P['Rc'], 0.0])            # origine = centre de l'anneau
    k = float(os.environ.get('CAT_K', CAT.get('scale', 0.10)))
    cx, cy = CAT['c']; fr = Matrix.Translation((cx, cy, z + float(os.environ.get('CAT_DZ', CAT.get('dz', -0.022))))) @ rotz(radians(float(os.environ['CAT_RZ'])) if 'CAT_RZ' in os.environ else CAT['rz']) @ Matrix.Scale(k, 4)
    cid = os.environ.get('CAT_COAT', catcoats.DEFAULT)
    me = bpy.data.meshes.new('cat_q'); me.from_pydata([tuple(v) for v in V], [], F); me.update()
    for m_ in catcoats.coat(cid, k): me.materials.append(m_)
    for p, mi in zip(me.polygons, Mi): p.material_index = mi; p.use_smooth = True
    A = me.attributes
    r_ = A.new('rest', 'FLOAT_VECTOR', 'POINT'); r_.data.foreach_set('vector', X['rest'].ravel().tolist())
    s_ = A.new('sp', 'FLOAT', 'POINT'); s_.data.foreach_set('value', X['sp'].tolist())
    p_ = A.new('pts', 'FLOAT', 'POINT'); p_.data.foreach_set('value', X['pts'].tolist())
    me.set_sharp_from_angle(angle=radians(55))
    ob = bpy.data.objects.new('cat_q', me); coll.objects.link(ob); ob.matrix_world = fr
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    wm = catcoats.whisker_material(cid); em = bpy.data.materials.new('cat_eye'); em.use_nodes = True
    em.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.01, 0.008, 0.012, 1); 
    objs = [ob]
    off = np.array([0.0, P['Rc'], 0.0])
    for kind, mt, rad in (('whisker', wm, 0.009), ('eye', em, 0.026)):
        for i, pts in enumerate(X['curves'][kind]):
            q = [tuple(fr @ Vector(tuple(np.array(p) - off))) for p in pts]
            objs.append(tube(coll, f'cat_{kind}{i}', q, rad * k, mt, radii=[1.0, 0.8, 0.6, 0.35][:len(q)] if kind == 'whisker' else None, res=4))
    if os.environ.get('CAT_SHADOW_ONLY') == '1':          # calque du bureau : le chat ne projette que son ombre (il est rendu à part, une image par robe)
        for o_ in objs: o_.visible_camera = False; o_['shadow_only'] = 1
    info['cat_frame'] = fr; info['cat_objs'] = objs


# ================================================================================ avant-plan ====
def build_fg(coll, M):
    # plante en pot, très près de la caméra (sera floue) : coin bas droit
    cx, cy = 0.80, -1.45
    cyl(coll, 'fg_pot', (cx, cy, 0.14), 0.15, 0.28, M['pot'], r2=0.11, seg=40, bevel=0.01)
    rng = random.Random(21)
    leaves = [(-12, 38, 0.0), (40, 45, 35), (80, 25, 60), (150, 40, 20), (200, 42, 55), (260, 35, 10), (310, 30, 40), (350, 48, 22)]
    for i, (az, tilt, spin) in enumerate(leaves):
        a = radians(az); L = rng.uniform(0.55, 0.78)
        bm = bmesh.new(); bm_sphere(bm, (0, 0, 0), (0.12, 0.014, L / 2), 24, 14)
        ob = bm_to_obj(bm, f'fg_leaf{i}', coll, M['leaf' if i % 3 else 'leaf2'], loc=(cx + 0.03 * cos(a), cy + 0.03 * sin(a), 0.3))
        ob.rotation_euler = (radians(tilt) * 1.0, 0, a + pi / 2)
        # on place la base de la feuille sur le pot : translation le long de l'axe de la feuille
        d = Matrix.Rotation(a + pi / 2, 3, 'Z') @ Matrix.Rotation(radians(tilt), 3, 'X') @ Vector((0, 0, L / 2))
        ob.location = (cx + 0.03 * cos(a) + d.x, cy + 0.03 * sin(a) + d.y, 0.28 + d.z)
        tube(coll, f'fg_stem{i}', [(cx + 0.03 * cos(a), cy + 0.03 * sin(a), 0.27), tuple(Vector(ob.location) - Vector(d))], 0.004, M['leaf'], res=2)


# ================================================================================ éclairage ====
def build_lights(scene, M, info):
    lc = new_coll(scene, 'ROOM_lights')
    fr = info['main_frame']; sp = fr @ Vector((0, -0.05, 0))
    # halo de l'écran principal (lumière principale)
    t = Vector((-0.1, 0.25, 1.1))
    a = add_light(lc, 'L_screen', 'AREA', tuple(sp), '#8b78ff', 180, target=t, size=1.0, size_y=0.56)
    a.data.spread = radians(160)
    # écran secondaire : halo cyan froid
    sp2 = info['side_frame'] @ Vector((0, -0.05, 0))
    add_light(lc, 'L_side', 'AREA', tuple(sp2), '#38d2f0', 14, target=(1.2, 0.3, 1.0), size=0.55, size_y=0.45).data.spread = radians(150)
    # rim violet derrière à gauche
    add_light(lc, 'L_rim_violet', 'SPOT', (-1.9, 1.15, 2.1), '#a855f7', 1500, target=(-0.6, 0.3, 1.15), spot=75, blend=0.7, soft=0.25)
    # fill cyan à droite (sans trop éclairer la scène)
    add_light(lc, 'L_fill_cyan', 'AREA', (3.0, -0.9, 1.7), '#22d3ee', 160, target=(-0.2, 0.4, 1.0), size=1.4, size_y=1.0)
    # remplissage faible froid venant de la caméra (lisibilité du dos)
    add_light(lc, 'L_front_fill', 'AREA', (-2.3, -2.6, 2.0), '#7a74e8', 100, target=(-0.4, 0.3, 1.0), size=2.0, size_y=1.5)
    # lampe ambre
    add_light(lc, 'L_lamp', 'SPOT', info['lamp_light'], '#f0a63a', 260, target=(info['lamp_light'][0] - 0.17, info['lamp_light'][1] - 0.1, 0.74), spot=70, blend=0.5, soft=0.03)
    # lueur cyan rasante pour le chat (liseré)
    add_light(lc, 'L_cat_rim', 'SPOT', (2.35, 1.2, 1.0), '#22d3ee', 5, target=(2.16, 0.74, 0.8), spot=40, blend=0.8, soft=0.05)
    # alcôve : violet + cyan, passent à travers la vitre
    a = ALCOVE; cx = (a['x0'] + a['x1']) / 2
    add_light(lc, 'L_alc_violet', 'POINT', (cx, 1.7, a['z1'] - 0.2), '#9b5cf6', 160, soft=0.3)
    add_light(lc, 'L_alc_front_v', 'AREA', (cx - 0.1, 1.54, a['z1'] - 0.12), '#a06bff', 220, target=(cx, 1.9, 1.2), size=1.0, size_y=0.08)
    add_light(lc, 'L_alc_front_c', 'AREA', (cx + 0.1, 1.54, 0.16), '#22d3ee', 70, target=(cx, 1.9, 1.0), size=1.0, size_y=0.08)
    add_light(lc, 'L_alc_cyan', 'POINT', (cx, 1.75, 0.35), '#22d3ee', 40, soft=0.2)
    add_light(lc, 'L_bar', 'AREA', (-0.8, 1.35, 1.5), '#a855f7', 40, target=(-0.6, 0.5, 1.5), size=0.06, size_y=0.9)
    # bandeau violet de la dalle de lattes
    add_light(lc, 'L_slat', 'AREA', (1.6, 1.3, 2.18), '#a855f7', 18, target=(1.6, 1.0, 1.0), size=2.3, size_y=0.05)
    # liseré de l'anneau néon
    add_light(lc, 'L_neon', 'POINT', (0.0, 1.3, 2.3), '#f0abfc', 6, soft=0.2)
    # tour PC : lueur cyan basse
    add_light(lc, 'L_tower', 'POINT', (0.45, 0.7, 0.3), '#22d3ee', 8, soft=0.1)
    # nappe violette du ruban sous le plateau : détache le dessous du bureau du noir
    add_light(lc, 'L_under', 'AREA', (0.55, 1.27, 0.68), '#8b3cf6', 45, target=(0.55, 1.38, 0.0), size=2.6, size_y=0.05)
    add_light(lc, 'L_under_floor', 'AREA', (1.0, 1.05, 0.66), '#6d4cf0', 16, target=(1.0, 0.9, 0.0), size=1.6, size_y=0.3)
    # clair de ville par la fenêtre
    wx = (WINDOW['x0'] + WINDOW['x1']) / 2
    add_light(lc, 'L_window', 'AREA', (wx, 1.36, 1.5), '#7d6bff', 16, target=(wx, 0.2, 1.1), size=0.9, size_y=0.8)
    return lc


# ================================================================================ API ====
def build_room(scene):
    INFO.clear()
    random.seed(11)
    M = build_materials()
    c_bg = new_coll(scene, 'ROOM_bg'); c_desk = new_coll(scene, 'ROOM_desk'); c_fg = new_coll(scene, 'ROOM_fg')
    info = INFO; info['M'] = M
    build_shell(c_bg, M)
    build_alcove(c_bg, M, info)
    build_cables_wall(c_bg, M, info, c_desk)
    build_desk(c_desk, M, info, scene)
    build_fg(c_fg, M)
    build_lights(scene, M, info)
    info['colls'] = {'bg': c_bg, 'desk': c_desk, 'fg': c_fg}
    # voyants des objets du bureau, que le front fait clignoter (coordonnées monde, couleur)
    nas = Matrix.Translation((1.66, 1.14, 0.74)) @ rotz(radians(-14))
    info['desk_leds'] = [(tuple(nas @ Vector((-0.062 + i * 0.041, -0.094, 0.03))), P['green'] if i < 3 else P['amber']) for i in range(4)] + [((1.37, 1.0, 0.05), P['red'])]
    return info
