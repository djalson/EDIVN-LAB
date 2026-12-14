"""Contrat commun scène EDIVN : unités en mètres, Z vers le haut, la caméra regarde vers +Y.
Source de vérité de la caméra, de la palette et des noms de collections. NE PAS modifier la caméra sans prévenir."""
import bpy, math
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

W, H = 1920, 1080
CAM_LOC = (-0.25, -3.1, 1.38)
CAM_TARGET = (0.35, 1.0, 1.08)
CAM_LENS = 36.0   # mm, capteur 36 mm de large

PALETTE = dict(bg='#0c0820', panel='#161030', panel2='#201848', line='#3d3174', text='#efeaff',
               violet='#a855f7', violet_d='#7c3aed', cyan='#22d3ee', pink='#f0abfc', amber='#f0a63a', red='#e5534b', green='#2fbf71')

def srgb(hexstr, a=1.0):
    h = hexstr.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    lin = [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c]
    return (*lin, a)

def mat(name, color, rough=0.6, metal=0.0, emit=0.0, emit_color=None, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; n = m.node_tree.nodes; n.clear()
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = srgb(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit > 0:
        b.inputs['Emission Color'].default_value = srgb(emit_color or color); b.inputs['Emission Strength'].default_value = emit
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    m.node_tree.links.new(b.outputs[0], out.inputs[0]); return m

def setup_camera(scene):
    cam_data = bpy.data.cameras.new('Cam'); cam_data.lens = CAM_LENS; cam_data.sensor_width = 36
    cam = bpy.data.objects.new('Cam', cam_data); scene.collection.objects.link(cam); cam.location = CAM_LOC
    d = Vector(CAM_TARGET) - Vector(CAM_LOC); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = W, H; scene.render.resolution_percentage = 100
    return cam

def setup_world(scene, color='#07051a', strength=0.15):
    w = bpy.data.worlds.new('W'); w.use_nodes = True; bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = srgb(color); bg.inputs['Strength'].default_value = strength; scene.world = w

def setup_cycles(scene, samples=96):
    scene.render.engine = 'CYCLES'; c = scene.cycles; c.device = 'CPU'; c.samples = samples; c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'; scene.render.film_transparent = False
    scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'

def px(scene, cam, p):
    """Projette un point monde (x,y,z) en pixels image (origine en haut à gauche, comme le navigateur)."""
    co = world_to_camera_view(scene, cam, Vector(p)); return [round(co.x * W, 1), round((1 - co.y) * H, 1)]

def quad_px(scene, cam, obj):
    """Quadrilatère d'un plan (écran) en pixels, ordre HG, HD, BD, BG : on trie les 4 sommets monde projetés."""
    pts = [px(scene, cam, obj.matrix_world @ v.co) for v in obj.data.vertices]
    pts.sort(key=lambda p: p[1]); top = sorted(pts[:2]); bot = sorted(pts[2:])
    return [top[0], top[1], bot[1], bot[0]]
