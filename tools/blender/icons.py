"""Icônes 3D des équipements de la carte réseau, dans l'éclairage de la scène d'entrée (violet, cyan, nuit).
Modèles originaux, construits ici à partir de boîtes, cylindres et sphères (aucun logo ni modèle tiers).

  python icons.py [nom ...] [--size 200] [--samples 64]     -> assets/ui/node_<type>.webp
Types : ceux de src/ui/20-map.js (cloud, firewall, switch, router, server, linux, pc, printer, patch)."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
from math import radians, pi, cos, sin
from mathutils import Vector
from PIL import Image
import room, common
from room import box, cyl, ellipsoid, tube, add_light
from common import mat
from render_room import bloom

OUT = os.path.join(HERE, '..', '..', 'assets', 'ui')


def mats():
    M = {}
    M['body'] = mat('i_body', '#5b4f9e', 0.32, 0.35)
    M['body2'] = mat('i_body2', '#3a3170', 0.34, 0.45)
    M['face'] = mat('i_face', '#17112f', 0.28, 0.3)
    M['light'] = mat('i_light', '#d9d3f5', 0.35)
    M['cyan'] = mat('i_cyan', '#000000', 0.5, emit=4.5, emit_color='#22d3ee')
    M['violet'] = mat('i_violet', '#000000', 0.5, emit=4.5, emit_color='#a855f7')
    M['pink'] = mat('i_pink', '#000000', 0.5, emit=4, emit_color='#f0abfc')
    M['green'] = mat('i_green', '#000000', 0.5, emit=5, emit_color='#34e39a')
    M['amber'] = mat('i_amber', '#000000', 0.5, emit=5, emit_color='#ffb648')
    M['screen'] = mat('i_screen', '#0c1030', 0.15, emit=1.5, emit_color='#5b47e0')
    M['brick'] = mat('i_brick', '#c4466a', 0.45, 0.1)
    M['brick2'] = mat('i_brick2', '#a93a66', 0.45, 0.1)
    M['paper'] = mat('i_paper', '#efeaff', 0.7)
    M['cloud'] = mat('i_cloud', '#b9c7ff', 0.55, emit=0.12, emit_color='#8fa8ff')
    return M


def ports(c, M, n, x0, x1, y, z, w=0.07, leds=True, name='p'):
    step = (x1 - x0) / n
    for i in range(n):
        x = x0 + step * (i + 0.5)
        box(c, f'{name}{i}', (x, y, z), (min(w, step * 0.72), 0.02, 0.09), M['face'], bevel=0.006)
        if leds: box(c, f'{name}l{i}', (x, y - 0.004, z + 0.075), (0.028, 0.014, 0.022), M['green' if i % 3 != 2 else 'amber'], bevel=0, smooth=False)


def m_switch(c, M):
    box(c, 'b', (0, 0, 0), (1.5, 0.8, 0.34), M['body'], bevel=0.06, seg=4)
    box(c, 'f', (0, -0.402, -0.005), (1.38, 0.02, 0.25), M['body2'], bevel=0.01)
    ports(c, M, 8, -0.66, 0.66, -0.416, -0.04)
    box(c, 'top', (0, 0, 0.176), (1.1, 0.03, 0.012), M['cyan'], bevel=0, smooth=False)


def m_router(c, M):
    cyl(c, 'b', (0, 0, 0), 0.68, 0.34, M['body'], seg=64, bevel=0.07)
    cyl(c, 't', (0, 0, 0.18), 0.5, 0.03, M['body2'], seg=64, bevel=0.01)
    for i, a in enumerate((0, pi / 2, pi, 3 * pi / 2)):
        inward = i % 2
        tip, tail = (0.14, 0.42) if inward else (0.44, 0.14)
        d = Vector((cos(a), sin(a), 0)); n = Vector((-sin(a), cos(a), 0)); z = Vector((0, 0, 0.215))
        tube(c, f'a{i}', [tuple(d * tail + z), tuple(d * (tip * 0.8 + tail * 0.2) + z)], 0.028, M['cyan'])
        for s in (-1, 1):
            back = d * (tip + (0.12 if inward else -0.12)) + n * (0.1 * s)
            tube(c, f'h{i}{s}', [tuple(back + z), tuple(d * tip + z)], 0.028, M['cyan'])
    for i in range(5): box(c, f'l{i}', (-0.2 + i * 0.1, -0.672, -0.02), (0.045, 0.02, 0.028), M['green' if i < 4 else 'amber'], bevel=0, smooth=False)


def m_server(c, M, led='violet'):
    for k in range(3):
        z = -0.4 + k * 0.4
        box(c, f'u{k}', (0, 0, z), (1.0, 0.82, 0.35), M['body'], bevel=0.045, seg=3)
        box(c, f'f{k}', (-0.14, -0.416, z), (0.56, 0.016, 0.2), M['face'], bevel=0.008)
        for i in range(4): box(c, f'v{k}{i}', (-0.34 + i * 0.13, -0.428, z), (0.08, 0.008, 0.13), M['body2'], bevel=0.006)
        box(c, f'g{k}', (0.3, -0.42, z + 0.05), (0.07, 0.014, 0.04), M['green'], bevel=0, smooth=False)
        box(c, f'a{k}', (0.4, -0.42, z + 0.05), (0.04, 0.014, 0.04), M['cyan' if k else 'amber'], bevel=0, smooth=False)
        box(c, f's{k}', (0.34, -0.42, z - 0.06), (0.18, 0.014, 0.022), M[led], bevel=0, smooth=False)


def m_linux(c, M):
    box(c, 'b', (0, 0, 0), (0.72, 0.86, 1.22), M['body'], bevel=0.08, seg=4)
    box(c, 'f', (0, -0.438, 0.02), (0.58, 0.016, 0.98), M['face'], bevel=0.02)
    # invite de terminal « >_ » en façade
    tube(c, 'gt', [(-0.19, -0.452, 0.34), (-0.05, -0.452, 0.24)], 0.026, M['green'])
    tube(c, 'gt2', [(-0.05, -0.452, 0.24), (-0.19, -0.452, 0.14)], 0.026, M['green'])
    box(c, 'us', (0.08, -0.452, 0.14), (0.17, 0.02, 0.04), M['green'], bevel=0, smooth=False)
    for i in range(5): box(c, f'v{i}', (0, -0.452, -0.1 - i * 0.07), (0.4, 0.012, 0.024), M['body2'], bevel=0.003)
    box(c, 'pw', (0.2, -0.452, -0.44), (0.06, 0.016, 0.06), M['violet'], bevel=0.01)


def m_pc(c, M):
    box(c, 'mon', (-0.16, 0.05, 0.2), (1.06, 0.07, 0.68), M['body'], bevel=0.035, seg=3)
    box(c, 'scr', (-0.16, 0.012, 0.21), (0.95, 0.008, 0.56), M['screen'], bevel=0.004)
    for i, (w, z, mm) in enumerate([(0.42, 0.37, 'cyan'), (0.6, 0.27, 'violet'), (0.34, 0.17, 'pink')]):
        box(c, f'ln{i}', (-0.55 + w / 2, 0.006, z), (w, 0.004, 0.032), M[mm], bevel=0, smooth=False)
    box(c, 'neck', (-0.16, 0.09, -0.24), (0.1, 0.05, 0.26), M['body2'], bevel=0.012)
    box(c, 'foot', (-0.16, 0.03, -0.375), (0.44, 0.3, 0.035), M['body2'], bevel=0.012)
    box(c, 'tw', (0.62, 0.05, 0.02), (0.26, 0.56, 0.82), M['body'], bevel=0.04, seg=3)
    box(c, 'tws', (0.58, -0.235, 0.02), (0.022, 0.008, 0.6), M['cyan'], bevel=0, smooth=False)
    box(c, 'twb', (0.68, -0.235, 0.33), (0.045, 0.01, 0.045), M['green'], bevel=0, smooth=False)
    box(c, 'kb', (-0.2, -0.42, -0.375), (0.74, 0.24, 0.035), M['body2'], bevel=0.012)
    box(c, 'kbl', (-0.2, -0.42, -0.354), (0.64, 0.15, 0.008), M['face'], bevel=0.003)


def m_firewall(c, M):
    box(c, 'base', (0, 0, -0.56), (1.38, 0.5, 0.1), M['body2'], bevel=0.03)
    h, w = 0.21, 0.42
    for r in range(4):
        z = -0.39 + r * (h + 0.028); off = 0.0 if r % 2 == 0 else w / 2
        x = -0.65 + off
        if off: box(c, f'h{r}', (-0.65 + (off - 0.02) / 2, 0, z), (off - 0.02, 0.36, h), M['brick2'], bevel=0.025, seg=2)
        k = 0
        while x < 0.64:
            ww = min(w, 0.65 - x) - 0.02
            box(c, f'b{r}{k}', (x + ww / 2, 0, z), (ww, 0.36, h), M['brick' if (r + k) % 2 else 'brick2'], bevel=0.025, seg=2); x += w; k += 1
    box(c, 'bar', (0, -0.02, 0.56), (1.3, 0.05, 0.035), M['pink'], bevel=0, smooth=False)


def m_cloud(c, M):
    for i, (p, r) in enumerate([((-0.45, 0, -0.08), 0.34), ((0.0, 0.02, 0.12), 0.48), ((0.46, 0, -0.06), 0.36), ((0.14, -0.08, -0.17), 0.3), ((-0.2, -0.06, -0.19), 0.28)]):
        ellipsoid(c, f's{i}', p, r, M['cloud'], seg=48, rings=28)
    tube(c, 'ring', [(0.86 * cos(t), 0.55 * sin(t), -0.28 + 0.1 * sin(t)) for t in [i * pi / 6 for i in range(12)]], 0.018, M['cyan'], cyclic=True)
    for i, t in enumerate((0.4, 2.7, 4.6)):
        ellipsoid(c, f'd{i}', (0.86 * cos(t), 0.55 * sin(t), -0.28 + 0.1 * sin(t)), 0.055, M['violet'], seg=20, rings=12)


def m_printer(c, M):
    box(c, 'b', (0, 0, -0.14), (1.24, 0.82, 0.56), M['body'], bevel=0.08, seg=4)
    box(c, 't', (0, 0.06, 0.19), (0.98, 0.6, 0.12), M['body2'], bevel=0.035, seg=3)
    box(c, 'pin', (0, 0.3, 0.46), (0.64, 0.05, 0.5), M['paper'], bevel=0.004, rot=(radians(-14), 0, 0))
    box(c, 'slot', (0, -0.42, -0.2), (0.82, 0.02, 0.1), M['face'], bevel=0.01)
    box(c, 'pout', (0, -0.52, -0.25), (0.66, 0.26, 0.015), M['paper'], bevel=0.002, rot=(radians(10), 0, 0))
    box(c, 'lcd', (0.38, -0.414, 0.02), (0.28, 0.012, 0.11), M['cyan'], bevel=0.008)
    for i in range(3): box(c, f'bt{i}', (-0.48 + i * 0.09, -0.414, 0.02), (0.045, 0.014, 0.045), M['green' if i == 0 else 'face'], bevel=0.008)


def m_patch(c, M):
    box(c, 'p', (0, 0, 0.14), (1.6, 0.2, 0.4), M['body'], bevel=0.04, seg=3)
    ports(c, M, 8, -0.74, 0.74, -0.104, 0.11, leds=False)
    for i, mm in enumerate(['cyan', 'violet', 'pink', 'amber']):
        x = -0.64 + i * 0.37
        tube(c, f'c{i}', [(x, -0.11, 0.11), (x + 0.03, -0.36, 0.02), (x + 0.12, -0.36, -0.34), (x + 0.17, -0.16, -0.5)], 0.032, M[mm])
    box(c, 'e1', (-0.83, 0, 0.14), (0.07, 0.24, 0.46), M['body2'], bevel=0.015)
    box(c, 'e2', (0.83, 0, 0.14), (0.07, 0.24, 0.46), M['body2'], bevel=0.015)


MODELS = dict(switch=m_switch, router=m_router, server=m_server, linux=m_linux, pc=m_pc, firewall=m_firewall, cloud=m_cloud, printer=m_printer, patch=m_patch)


def render(name, size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    common.setup_cycles(sc, samples); common.setup_world(sc, '#2a2460', 0.9)
    sc.render.resolution_x, sc.render.resolution_y = size * 2, size * 2; sc.render.film_transparent = True
    coll = room.new_coll(sc, 'icon'); M = mats(); MODELS[name](coll, M)
    cam_d = bpy.data.cameras.new('c'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = 2.05
    cam = bpy.data.objects.new('c', cam_d); sc.collection.objects.link(cam); sc.camera = cam
    az, el = radians(-28), radians(27 if name != 'router' else 38)
    cam.location = Vector((sin(az) * cos(el), -cos(az) * cos(el), sin(el))) * 6
    cam.rotation_euler = (-cam.location).to_track_quat('-Z', 'Y').to_euler()
    add_light(coll, 'key', 'AREA', (-2.0, -2.4, 2.6), '#cfc6ff', 130, target=(0, 0, 0), size=2.0)
    add_light(coll, 'rimv', 'AREA', (-2.2, 1.8, 1.0), '#a855f7', 120, target=(0, 0, 0), size=1.2)
    add_light(coll, 'rimc', 'AREA', (2.6, 0.2, 0.4), '#22d3ee', 90, target=(0, 0, 0), size=1.2)
    raw = os.path.join(HERE, 'work', f'icon_{name}.png'); os.makedirs(os.path.dirname(raw), exist_ok=True)
    sc.render.filepath = raw; bpy.ops.render.render(write_still=True)
    im = bloom(Image.open(raw).convert('RGBA'), strength=0.6).resize((size, size), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True); p = os.path.join(OUT, f'node_{name}.webp')
    im.save(p, 'WEBP', quality=86, alpha_quality=92, method=6); print(name, os.path.getsize(p))


if __name__ == '__main__':
    a = sys.argv[1:]
    opt = lambda n, d: int(a[a.index(n) + 1]) if n in a else d
    names = [x for x in a if x in MODELS] or list(MODELS)
    for n in names: render(n, opt('--size', 176), opt('--samples', 64))
