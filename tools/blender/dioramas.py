"""Maquettes 3D des chapitres de la campagne : un îlot par chapitre, dans l'éclairage de la scène d'entrée. Modèles originaux (aucun logo ni modèle tiers).

  python dioramas.py [id ...] [--size 640] [--samples 96]     -> assets/ui/ch_<id>.webp
Identifiants : ceux de src/content/31-chapters.js et du parcours Sécurisation."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
from math import radians, pi, cos, sin
from mathutils import Vector
from PIL import Image
import room, common, icons
from room import box, cyl, ellipsoid, tube, add_light
from common import mat
from render_room import bloom

OUT = icons.OUT


def mats():
    M = icons.mats()
    # émissions plus basses que celles des icônes : sur de grandes surfaces, la couleur doit rester (au-delà, le rendu vire au blanc)
    for n, col, e in (('cyan', '#12c4e6', 1.7), ('violet', '#9333ff', 2.2), ('pink', '#ff5fd2', 1.6), ('green', '#1fe08a', 1.5), ('amber', '#ff9d1f', 1.9)): M[n] = mat('d_' + n, '#000000', 0.5, emit=e, emit_color=col)
    M['floor'] = mat('d_floor', '#35276b', 0.22, 0.1)
    M['floor2'] = mat('d_floor2', '#3a2f74', 0.3, 0.1)
    M['base'] = mat('d_base', '#120d2a', 0.35, 0.3)
    M['wood'] = mat('d_wood', '#6b4a72', 0.45)
    M['fabric'] = mat('d_fabric', '#4a3fa0', 0.9)
    M['leaf'] = mat('d_leaf', '#2f9e7a', 0.6)
    M['pot'] = mat('d_pot', '#c9bff0', 0.5)
    M['folder'] = mat('d_folder', '#f0a63a', 0.45)
    M['folder2'] = mat('d_folder2', '#ffc76b', 0.45)
    M['gold'] = mat('d_gold', '#ffb52e', 0.25, 0.35, emit=0.12, emit_color='#ff9d1f')
    M['red'] = mat('d_red', '#000000', 0.5, emit=2.2, emit_color='#ff2440')
    M['redm'] = mat('d_redm', '#c4364f', 0.35, 0.2)
    M['holo'] = mat('d_holo', '#22d3ee', 0.2, emit=0.9, emit_color='#22d3ee', alpha=0.22)
    M['holov'] = mat('d_holov', '#a855f7', 0.2, emit=0.9, emit_color='#a855f7', alpha=0.24)
    M['stone'] = mat('d_stone', '#8d83c9', 0.7)
    M['stone2'] = mat('d_stone2', '#6d62ad', 0.7)
    M['water'] = mat('d_water', '#0f4f7a', 0.08, 0.2, emit=0.15, emit_color='#22d3ee')
    M['moon'] = mat('d_moon', '#fff3d6', 0.6, emit=0.9, emit_color='#ffe2a8')
    M['warm'] = mat('d_warm', '#000000', 0.5, emit=1.8, emit_color='#ff9a3d')
    M['mug'] = mat('d_mug', '#f3efff', 0.3)
    return M


def slab(c, M, w, d, cx=0, cy=0, r=0.32, z=0.0, neon='violet', name='sl'):
    """Socle à coins arrondis : dalle sombre, filet lumineux, sol satiné. Le dessus est à la hauteur z."""
    def rr(name, w, d, r, z0, z1, m, bev=0.0):
        bm = bmesh.new(); vs = []
        for (sx, sy, a0) in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)):
            for i in range(9):
                a = a0 + i * pi / 16; vs.append(bm.verts.new((sx * (w / 2 - r) + r * cos(a), sy * (d / 2 - r) + r * sin(a), z0)))
        f = bm.faces.new(vs); e = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, z1 - z0))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return room.bm_to_obj(bm, name, c, m, loc=(cx, cy, 0))
    rr(name + 'b', w - 0.1, d - 0.1, r, z - 0.42, z - 0.13, M['base'])
    rr(name + 'n', w - 0.03, d - 0.03, r, z - 0.13, z - 0.085, M[neon])
    rr(name + 't', w, d, r, z - 0.085, z, M['floor'])


def grid(c, M, w, d, cx=0, cy=0, step=0.5, z=0.0):
    n = int(w / step)
    for i in range(1, n): box(c, f'gx{cx}{i}', (cx - w / 2 + i * step, cy, z + 0.001), (0.012, d - 0.3, 0.003), M['floor2'], bevel=0, smooth=False)
    for i in range(1, int(d / step)): box(c, f'gy{cx}{i}', (cx, cy - d / 2 + i * step, z + 0.001), (w - 0.3, 0.012, 0.003), M['floor2'], bevel=0, smooth=False)


def put(c, fn, loc, s=1.0, rz=0.0, *a, **k):
    """Pose un modèle (icons.py ou ci-dessous) à `loc`, à l'échelle s, tourné de rz degrés."""
    before = set(c.objects); fn(c, *a, **k)
    e = bpy.data.objects.new('e', None); c.objects.link(e)
    for o in set(c.objects) - before - {e}: o.parent = e
    e.location = loc; e.scale = (s, s, s); e.rotation_euler = (0, 0, radians(rz)); return e


# ---- petits éléments ----
def desk(c, M, w=1.5, d=0.75, h=0.62):
    box(c, 'top', (0, 0, h), (w, d, 0.06), M['wood'], bevel=0.02, seg=3)
    for sx in (-1, 1):
        box(c, f'lg{sx}', (sx * (w / 2 - 0.09), 0, h / 2), (0.05, d - 0.12, h), M['body2'], bevel=0.01)
    box(c, 'dr', (w / 2 - 0.3, 0.05, h - 0.2), (0.34, d - 0.2, 0.3), M['body'], bevel=0.02)


def chair(c, M):
    box(c, 'seat', (0, 0, 0.36), (0.46, 0.44, 0.09), M['fabric'], bevel=0.04, seg=4)
    box(c, 'back', (0, -0.22, 0.68), (0.42, 0.08, 0.5), M['fabric'], bevel=0.04, seg=4, rot=(radians(8), 0, 0))
    cyl(c, 'st', (0, 0, 0.2), 0.03, 0.26, M['body2'])
    for i in range(5):
        a = i * 2 * pi / 5; tube(c, f'ft{i}', [(0, 0, 0.08), (0.24 * cos(a), 0.24 * sin(a), 0.04)], 0.022, M['body2'])


def plant(c, M):
    cyl(c, 'pot', (0, 0, 0.12), 0.13, 0.24, M['pot'], r2=0.16, bevel=0.02)
    for i in range(9):
        a = i * 2.4; r = 0.1 + 0.05 * (i % 3); z = 0.42 + 0.07 * (i % 4)
        ellipsoid(c, f'lf{i}', (r * cos(a), r * sin(a), z), (0.05, 0.1, 0.17), M['leaf'], rot=(radians(28) * sin(a), radians(28) * cos(a), a))


def mug(c, M):
    cyl(c, 'mg', (0, 0, 0.07), 0.055, 0.13, M['mug'], bevel=0.01)
    tube(c, 'mh', [(0.05, 0, 0.1), (0.1, 0, 0.075), (0.05, 0, 0.04)], 0.012, M['mug'])


def lamp(c, M, on='warm'):
    cyl(c, 'lb', (0, 0, 0.02), 0.1, 0.03, M['body2'])
    tube(c, 'la', [(0, 0, 0.03), (-0.06, 0, 0.3), (0.12, 0, 0.5)], 0.014, M['body2'])
    cyl(c, 'lh', (0.17, 0, 0.47), 0.1, 0.12, M['redm'], r2=0.04)
    ellipsoid(c, 'll', (0.17, 0, 0.41), 0.045, M[on])


def rack(c, M, units=6, w=0.95, d=0.85, led='violet'):
    h = units * 0.27 + 0.16
    for sx in (-1, 1):
        for sy in (-1, 1): box(c, f'pl{sx}{sy}', (sx * (w / 2 - 0.03), sy * (d / 2 - 0.03), h / 2), (0.06, 0.06, h), M['body2'], bevel=0.01)
    box(c, 'rt', (0, 0, h), (w, d, 0.06), M['body2'], bevel=0.02); box(c, 'rb', (0, 0, 0.04), (w, d, 0.06), M['body2'], bevel=0.02)
    box(c, 'side', (w / 2 - 0.02, 0, h / 2), (0.02, d - 0.1, h - 0.1), M['face'], bevel=0)
    for k in range(units):
        z = 0.2 + k * 0.27
        box(c, f'u{k}', (0, -0.01, z), (w - 0.14, d - 0.08, 0.22), M['body'], bevel=0.02)
        for i in range(5): box(c, f'uv{k}{i}', (-0.3 + i * 0.09, -d / 2 + 0.025, z), (0.055, 0.02, 0.12), M['face'], bevel=0.004)
        box(c, f'ug{k}', (0.2, -d / 2 + 0.024, z + 0.03), (0.045, 0.02, 0.035), M['green' if k != 2 else 'amber'], bevel=0, smooth=False)
        box(c, f'uc{k}', (0.28, -d / 2 + 0.024, z + 0.03), (0.045, 0.02, 0.035), M['cyan'], bevel=0, smooth=False)
        box(c, f'us{k}', (0.25, -d / 2 + 0.024, z - 0.045), (0.16, 0.02, 0.018), M[led], bevel=0, smooth=False)


def folder(c, M, sheet=True):
    box(c, 'fb', (0, 0.05, 0.36), (0.92, 0.05, 0.66), M['folder'], bevel=0.03, seg=3)
    box(c, 'ft', (-0.27, 0.05, 0.72), (0.36, 0.05, 0.12), M['folder'], bevel=0.03, seg=3)
    if sheet: box(c, 'fs', (0.03, 0.0, 0.42), (0.78, 0.015, 0.62), M['paper'], bevel=0.005)
    box(c, 'ff', (0, -0.08, 0.31), (0.94, 0.05, 0.56), M['folder2'], bevel=0.03, seg=3, rot=(radians(13), 0, 0))


def padlock(c, M, m='gold'):
    box(c, 'pb', (0, 0, 0.34), (0.86, 0.34, 0.68), M[m], bevel=0.1, seg=5)
    tube(c, 'ps', [(-0.26, 0, 0.62), (-0.26, 0, 0.92), (0, 0, 1.16), (0.26, 0, 0.92), (0.26, 0, 0.62)], 0.065, M['light'])
    cyl(c, 'pk', (0, -0.175, 0.4), 0.085, 0.03, M['face'], rot=(radians(90), 0, 0)); box(c, 'pk2', (0, -0.178, 0.27), (0.06, 0.03, 0.2), M['face'], bevel=0.01)


def key(c, M):
    room.tube(c, 'kr', [(0.24 * cos(t), 0, 0.24 * sin(t)) for t in [i * pi / 4 for i in range(8)]], 0.06, M['gold'], cyclic=True)
    cyl(c, 'ks', (0.66, 0, 0), 0.055, 0.84, M['gold'], rot=(0, radians(90), 0))
    for i, l in enumerate((0.2, 0.14, 0.24)): box(c, f'kt{i}', (0.76 + i * 0.13, 0, -l / 2 - 0.03), (0.075, 0.07, l), M['gold'], bevel=0.012)


def person(c, M, m='cyan'):
    cyl(c, 'pb', (0, 0, 0.28), 0.17, 0.5, M['light'], r2=0.1, bevel=0.03); ellipsoid(c, 'ph', (0, 0, 0.7), 0.15, M['light'])
    room.tube(c, 'pr', [(0.27 * cos(t), 0.27 * sin(t), 0.02) for t in [i * pi / 4 for i in range(8)]], 0.022, M[m], cyclic=True)


def building(c, M, w, d, h, lit=7, seed=1):
    import random; R = random.Random(seed)
    box(c, 'bd', (0, 0, h / 2), (w, d, h), M['body'], bevel=0.03, seg=2); box(c, 'br', (0, 0, h + 0.03), (w * 0.86, d * 0.86, 0.06), M['body2'], bevel=0.01)
    nx, nz = max(2, int(w / 0.17)), max(2, int(h / 0.2))
    for i in range(nx):
        for k in range(nz):
            on = R.random() < lit / 10; m = M[R.choice(['warm', 'warm', 'cyan'])] if on else M['face']
            box(c, f'w{i}{k}', (-w / 2 + (i + 0.5) * w / nx, -d / 2 - 0.004, 0.13 + k * (h - 0.12) / nz), (0.07, 0.012, 0.09), m, bevel=0, smooth=False)
    for j in range(max(2, int(d / 0.17))):
        for k in range(nz):
            on = R.random() < lit / 10; m = M['violet'] if on and R.random() < .3 else M['warm'] if on else M['face']
            box(c, f'x{j}{k}', (-w / 2 - 0.004, -d / 2 + (j + 0.5) * d / max(2, int(d / 0.17)), 0.13 + k * (h - 0.12) / nz), (0.012, 0.07, 0.09), m, bevel=0, smooth=False)


def arc(p, q, up=0.8, n=5):
    p, q = Vector(p), Vector(q); return [tuple(p.lerp(q, t) + Vector((0, 0, up * 4 * t * (1 - t)))) for t in [i / (n - 1) for i in range(n)]]


# ---- chapitres ----
def d_bureau(c, M):
    slab(c, M, 4.4, 3.3); grid(c, M, 4.4, 3.3)
    put(c, desk, (-1.0, 0.55, 0), 1.0, 0, M); put(c, icons.m_pc, (-1.0, 0.62, 0.93), 0.72, 0, M); put(c, chair, (-1.05, -0.28, 0), 1.0, 175, M); put(c, mug, (-0.42, 0.38, 0.65), 1.1, 0, M)
    put(c, desk, (1.05, 0.55, 0), 1.0, 0, M); put(c, icons.m_pc, (0.95, 0.62, 0.93), 0.72, 0, M); put(c, chair, (0.85, -0.3, 0), 1.0, 195, M)
    put(c, icons.m_printer, (1.55, -0.95, 0.27), 0.62, -14, M); put(c, plant, (-1.85, -0.9, 0), 1.25, 0, M); put(c, plant, (0.02, 1.25, 0), 1.1, 40, M)
    put(c, icons.m_patch, (-0.55, -1.1, 0.38), 0.62, 0, M)


def d_serveur(c, M):
    slab(c, M, 3.7, 3.1, neon='cyan'); grid(c, M, 3.7, 3.1)
    put(c, rack, (-0.85, 0.5, 0), 1.0, 0, M, 7); put(c, rack, (0.25, 0.5, 0), 1.0, 0, M, 7, led='cyan')
    put(c, icons.m_switch, (1.3, -0.7, 0.16), 0.62, 0, M)
    put(c, key, (-0.75, -0.95, 0.42), 0.72, 6, M)
    for i, m in enumerate(('cyan', 'violet', 'pink')): tube(c, f'cb{i}', [(1.0 + i * 0.16, -0.98, 0.14), (0.7 + i * .1, -1.2, 0.04), (0.45, -0.6 + i * 0.1, 0.03), (0.3 + i * 0.1, 0.05, 0.05), (0.3 + i * 0.1, 0.03, 0.4)], 0.028, M[m])


def d_fichiers(c, M):
    slab(c, M, 4.1, 3.1, neon='amber'); grid(c, M, 4.1, 3.1)
    put(c, rack, (-1.15, 0.45, 0), 1.05, 0, M, 6)
    put(c, folder, (0.25, 0.55, 0.0), 1.15, 0, M); put(c, folder, (1.25, 0.1, 0.0), 0.95, -8, M); put(c, folder, (0.35, -0.75, 0.0), 0.8, 6, M)
    # l'intranet : un globe filaire
    for i in range(4):
        t0 = i * pi / 4; room.tube(c, f'gm{i}', [(1.25 + 0.36 * cos(t) * cos(t0), 0.35 + 0.36 * cos(t) * sin(t0), 1.45 + 0.36 * sin(t)) for t in [k * pi / 6 for k in range(12)]], 0.014, M['cyan'], cyclic=True)
    for z in (-0.18, 0, 0.18):
        r = (0.36 ** 2 - z * z) ** 0.5; room.tube(c, f'gz{z}', [(1.25 + r * cos(t), 0.35 + r * sin(t), 1.45 + z) for t in [k * pi / 4 for k in range(8)]], 0.014, M['cyan'], cyclic=True)
    put(c, padlock, (-0.75, -1.0, 0), 0.5, 10, M)


def d_commute(c, M):
    slab(c, M, 4.1, 3.1, neon='cyan'); grid(c, M, 4.1, 3.1)
    P = [(-1.1, 0.55, 0.62), (0.95, 0.75, 1.05), (0.75, -0.75, 0.3)]
    for i, p in enumerate(P):
        put(c, icons.m_switch, p, 0.95, 0, M); box(c, f'ped{i}', (p[0], p[1], (p[2] - 0.17) / 2), (1.0, 0.55, p[2] - 0.17), M['body2'], bevel=0.04)
    for k, (a, b) in enumerate(((0, 1), (0, 2), (1, 2))):
        for i, m in enumerate(('cyan', 'violet', 'pink')):
            A, B = Vector(P[a]), Vector(P[b]); o = Vector((0.1 * i - 0.1, -0.44, -0.04))
            tube(c, f't{k}{i}', arc(A + o + Vector((0.35, 0, 0)), B + o - Vector((0.35 if k != 2 else -0.3, 0, 0)), -0.22 + 0.04 * i), 0.024, M[m])
    tube(c, 'con', [(-1.45, 0.1, 0.55), (-1.6, -0.4, 0.1), (-1.2, -0.9, 0.04), (-0.75, -1.05, 0.05)], 0.03, M['holo'])
    box(c, 'lap', (-0.75, -1.02, 0.03), (0.62, 0.42, 0.04), M['body'], bevel=0.015); box(c, 'lps', (-0.75, -0.8, 0.24), (0.62, 0.03, 0.4), M['body'], bevel=0.015, rot=(radians(-12), 0, 0)); box(c, 'lpd', (-0.75, -0.822, 0.24), (0.55, 0.01, 0.33), M['screen'], bevel=0, rot=(radians(-12), 0, 0))


def d_linux(c, M):
    slab(c, M, 3.9, 3.1, neon='green'); grid(c, M, 3.9, 3.1)
    put(c, icons.m_linux, (-1.05, 0.4, 0.78), 1.28, 0, M)
    # grand terminal incliné
    box(c, 'tb', (0.75, 0.55, 0.95), (1.9, 0.08, 1.3), M['body'], bevel=0.05, seg=4); box(c, 'ts', (0.75, 0.505, 0.9), (1.76, 0.01, 1.1), M['face'], bevel=0)
    for i, m in enumerate(('pink', 'amber', 'green')): ellipsoid(c, f'td{i}', (-0.06 + i * 0.12, 0.5, 1.51), 0.032, M[m])
    for i, (x, w, m) in enumerate(((0.0, 0.9, 'green'), (0.0, 1.25, 'light'), (0.0, 0.6, 'light'), (0.0, 1.05, 'cyan'))): box(c, f'tl{i}', (x + w / 2, 0.497, 1.27 - i * 0.17), (w, 0.01, 0.045), M[m], bevel=0, smooth=False)
    tube(c, 'p1', [(0.02, 0.49, 0.62), (0.13, 0.49, 0.55), (0.02, 0.49, 0.48)], 0.02, M['green']); box(c, 'p2', (0.28, 0.49, 0.48), (0.16, 0.01, 0.035), M['green'], bevel=0, smooth=False)
    box(c, 'tf', (0.75, 0.55, 0.15), (0.2, 0.2, 0.3), M['body2'], bevel=0.02); box(c, 'tf2', (0.75, 0.5, 0.025), (0.9, 0.5, 0.05), M['body2'], bevel=0.02)
    box(c, 'kb', (0.55, -0.65, 0.06), (1.3, 0.46, 0.08), M['body'], bevel=0.03, seg=3)
    for r in range(3):
        for k in range(9): box(c, f'k{r}{k}', (0.02 + k * 0.133, -0.52 - r * 0.13, 0.115), (0.105, 0.1, 0.04), M['green' if (r, k) == (1, 4) else 'body2'], bevel=0.012)
    put(c, mug, (1.5, -0.65, 0), 1.6, 0, M)


def wall(c, M, x0, x1, y, h=5, name='w'):
    import random; R = random.Random(3)
    for r in range(h):
        x = x0 + (0.0 if r % 2 else -0.17); k = 0
        while x < x1 - 0.02:
            a, b = max(x, x0), min(x + 0.34, x1)
            if b - a > 0.05: box(c, f'{name}{r}{k}', ((a + b) / 2, y, 0.1 + r * 0.19), (b - a - 0.018, 0.3, 0.172), M['brick' if R.random() < .5 else 'brick2'], bevel=0.02, seg=2)
            x += 0.34; k += 1
    for i in range(int((x1 - x0) / 0.34 + 0.5)):
        if i % 2 == 0: box(c, f'{name}c{i}', (x0 + 0.17 + i * 0.34, y, 0.1 + h * 0.19 + 0.02), (0.3, 0.3, 0.2), M['brick'], bevel=0.02)


def d_perimetre(c, M):
    slab(c, M, 4.4, 3.3, neon='pink'); grid(c, M, 4.4, 3.3)
    wall(c, M, -2.0, -0.42, 0.1); wall(c, M, 0.42, 2.0, 0.1, name='v')
    for sx in (-1, 1): box(c, f'tw{sx}', (sx * 0.5, 0.1, 0.72), (0.34, 0.44, 1.44), M['body'], bevel=0.04, seg=3); box(c, f'tl{sx}', (sx * 0.5, -0.13, 1.1), (0.06, 0.02, 0.44), M['pink'], bevel=0, smooth=False)
    box(c, 'lin', (0, 0.1, 1.38), (1.3, 0.4, 0.16), M['body2'], bevel=0.03)
    for i in range(5): box(c, f'gt{i}', (-0.24 + i * 0.12, 0.1, 0.62), (0.022, 0.022, 1.2), M['cyan'], bevel=0, smooth=False)
    put(c, icons.m_cloud, (-0.95, 1.0, 1.5), 0.85, 0, M); put(c, icons.m_linux, (1.35, -0.85, 0.42), 0.66, 0, M); put(c, icons.m_switch, (0.4, -1.0, 0.13), 0.55, 0, M)
    tube(c, 'vpn', [(-1.7, -1.1, 0.3), (-1.0, -0.8, 0.28), (-0.3, -0.5, 0.3), (0, 0.1, 0.36), (0.1, 0.9, 0.5)], 0.11, M['holov']); tube(c, 'vpnc', [(-1.7, -1.1, 0.3), (-1.0, -0.8, 0.28), (-0.3, -0.5, 0.3), (0, 0.1, 0.36), (0.1, 0.9, 0.5)], 0.025, M['cyan'])


def d_filtrage(c, M):
    slab(c, M, 4.1, 3.1, neon='violet'); grid(c, M, 4.1, 3.1)
    # écran radar de la sonde
    cyl(c, 'rb', (1.0, 0.55, 0.95), 0.78, 0.1, M['body'], rot=(radians(90), 0, 0), seg=64, bevel=0.03); cyl(c, 'rf', (1.0, 0.49, 0.95), 0.68, 0.02, M['face'], rot=(radians(90), 0, 0), seg=64)
    for r in (0.2, 0.42, 0.64): room.tube(c, f'rr{r}', [(1.0 + r * cos(t), 0.475, 0.95 + r * sin(t)) for t in [k * pi / 6 for k in range(12)]], 0.01, M['cyan'], cyclic=True)
    tube(c, 'rs', [(1.0, 0.47, 0.95), (1.0 + 0.62 * cos(0.9), 0.47, 0.95 + 0.62 * sin(0.9))], 0.018, M['green']); ellipsoid(c, 'rd', (0.72, 0.46, 1.2), 0.05, M['red']); ellipsoid(c, 'rd2', (1.3, 0.46, 0.75), 0.035, M['green'])
    box(c, 'rft', (1.0, 0.55, 0.09), (0.5, 0.4, 0.18), M['body2'], bevel=0.03)
    # le filtre : une grille lumineuse, des paquets qui passent, d'autres retenus
    for sx in (-1, 1): box(c, f'fp{sx}', (-0.75, 0.2 + sx * 0.85, 0.62), (0.16, 0.12, 1.24), M['body'], bevel=0.03)
    box(c, 'fh', (-0.75, 0.2, 1.24), (0.18, 1.85, 0.12), M['body'], bevel=0.03); box(c, 'fg', (-0.75, 0.2, 0.62), (0.03, 1.58, 1.1), M['holov'], bevel=0)
    for i in range(6): box(c, f'fb{i}', (-0.75, -0.45 + i * 0.26, 0.62), (0.03, 0.016, 1.1), M['violet'], bevel=0, smooth=False)
    for i, (x, y, z, m) in enumerate(((-1.75, 0.0, 0.3, 'cyan'), (-1.5, 0.55, 0.55, 'red'), (-1.2, -0.25, 0.8, 'red'), (-1.35, 0.25, 0.22, 'green'), (-0.35, 0.1, 0.35, 'green'), (0.0, 0.0, 0.3, 'cyan'), (-0.1, -0.6, 0.25, 'green'), (0.5, -0.75, 0.2, 'cyan'))): box(c, f'pk{i}', (x, y, z), (0.19, 0.19, 0.19), M[m], bevel=0.035, seg=3)
    # la loupe
    room.tube(c, 'lo', [(0.75 + 0.34 * cos(t), -0.95 + 0.34 * sin(t), 0.12) for t in [k * pi / 4 for k in range(8)]], 0.05, M['light'], cyclic=True); cyl(c, 'lg', (0.75, -0.95, 0.12), 0.32, 0.02, M['holo'], seg=48); tube(c, 'lh', [(1.02, -1.18, 0.12), (1.42, -1.42, 0.12)], 0.06, M['redm'])


def d_bordeaux(c, M):
    slab(c, M, 1.95, 2.7, cx=-1.45, neon='violet', name='sa'); slab(c, M, 1.95, 2.7, cx=1.45, neon='cyan', name='sb')
    put(c, building, (-1.75, 0.45, 0), 1, 0, M, 0.75, 0.7, 1.55, 7, 2); put(c, building, (-0.98, 0.7, 0), 1, 0, M, 0.55, 0.6, 1.0, 6, 5); put(c, icons.m_firewall, (-1.0, -0.65, 0.38), 0.6, 0, M)
    put(c, building, (1.25, 0.55, 0), 1, 0, M, 0.6, 0.6, 1.1, 7, 8); put(c, building, (1.95, 0.5, 0), 1, 0, M, 0.5, 0.6, 0.75, 6, 11); put(c, icons.m_firewall, (1.15, -0.65, 0.38), 0.6, 0, M)
    # le pont et le tunnel entre les deux villes
    for i in range(4): room.tube(c, f'ar{i}', [(-0.66 + i * 0.44 + 0.2 * cos(t), -0.15, -0.32 + 0.26 * sin(t)) for t in [k * pi / 6 for k in range(7)]], 0.045, M['stone'])
    box(c, 'br', (0, -0.15, -0.03), (1.95, 0.4, 0.08), M['stone2'], bevel=0.02)
    pts = arc((-1.0, -0.65, 0.75), (1.15, -0.65, 0.75), 0.75); tube(c, 'tu', pts, 0.12, M['holo']); tube(c, 'tuc', pts, 0.028, M['pink'])


def d_ramonville(c, M):
    slab(c, M, 4.1, 3.1, neon='green'); grid(c, M, 4.1, 3.1)
    put(c, desk, (0, 0.4, 0), 1.0, 0, M, 3.1, 1.1, 0.62)
    put(c, icons.m_router, (-0.95, 0.4, 0.83), 0.68, 0, M); put(c, icons.m_switch, (0.2, 0.62, 0.77), 0.62, 0, M); put(c, icons.m_switch, (0.2, 0.62, 1.0), 0.62, 0, M); put(c, lamp, (1.25, 0.6, 0.65), 1.25, 180, M)
    box(c, 'lap', (0.98, 0.12, 0.67), (0.6, 0.4, 0.035), M['body'], bevel=0.012); box(c, 'lps', (0.98, 0.33, 0.87), (0.6, 0.03, 0.38), M['body'], bevel=0.012, rot=(radians(-12), 0, 0)); box(c, 'lpd', (0.98, 0.31, 0.87), (0.53, 0.01, 0.31), M['screen'], bevel=0, rot=(radians(-12), 0, 0))
    for i, m in enumerate(('cyan', 'pink', 'amber')): tube(c, f'cb{i}', [(-0.2 + i * 0.12, 0.35, 0.76), (-0.3 + i * 0.1, -0.05, 0.68), (-0.5 + i * 0.06, -0.22, 0.4), (-0.4 + i * 0.12, -0.5, 0.04), (0.2 + i * 0.2, -0.95, 0.04)], 0.026, M[m])
    put(c, chair, (-0.9, -0.62, 0), 1.0, 170, M); put(c, plant, (1.65, -0.85, 0), 1.2, 0, M); put(c, icons.m_patch, (0.62, -1.0, 0.36), 0.55, 0, M)


def d_ha(c, M):
    slab(c, M, 4.1, 3.1, neon='cyan'); grid(c, M, 4.1, 3.1)
    for sx, m in ((-1, 'cyan'), (1, 'violet')):
        cyl(c, f'pd{sx}', (sx * 1.1, 0.2, 0.2), 0.72, 0.4, M['body2'], seg=64, bevel=0.03); put(c, icons.m_router, (sx * 1.1, 0.2, 0.58), 0.92, 0, M)
    # routeur virtuel au-dessus des deux vrais
    for r, m in ((0.52, 'pink'), (0.66, 'violet')): room.tube(c, f'vr{r}', [(r * cos(t), 0.2 + r * sin(t), 1.62) for t in [k * pi / 6 for k in range(12)]], 0.02, M[m], cyclic=True)
    cyl(c, 'vc', (0, 0.2, 1.62), 0.46, 0.2, M['holo'], seg=48, bevel=0.03)
    for sx in (-1, 1): tube(c, f'vl{sx}', arc((sx * 1.1, 0.2, 0.8), (sx * 0.5, 0.2, 1.6), 0.12), 0.024, M['cyan' if sx < 0 else 'violet'])
    for i in range(2): tube(c, f'ln{i}', [(-0.42, 0.0 + i * 0.14, 0.5), (0, -0.05 + i * 0.14, 0.42), (0.42, 0.0 + i * 0.14, 0.5)], 0.028, M['green'])
    for x in (-1.15, 0, 1.15): put(c, icons.m_pc, (x, -1.0, 0.24), 0.5, 0, M)


def d_astreinte(c, M):
    slab(c, M, 4.0, 3.1, neon='red'); grid(c, M, 4.0, 3.1)
    put(c, desk, (0, 0.35, 0), 1.0, 0, M, 2.7, 1.05, 0.62); put(c, icons.m_pc, (-0.55, 0.45, 0.97), 0.8, 0, M); put(c, lamp, (1.1, 0.55, 0.65), 1.2, 180, M); put(c, mug, (0.22, 0.05, 0.65), 1.3, 0, M)
    # téléphone d'astreinte qui sonne
    box(c, 'ph', (0.72, 0.1, 0.69), (0.3, 0.5, 0.05), M['face'], bevel=0.03, seg=3, rot=(0, 0, radians(-14))); box(c, 'pd', (0.72, 0.1, 0.718), (0.25, 0.42, 0.008), M['red'], bevel=0, rot=(0, 0, radians(-14)))
    for i, r in enumerate((0.34, 0.48)): room.tube(c, f'wv{i}', [(0.72 + r * cos(t), 0.1, 0.78 + r * sin(t)) for t in (0.9, 1.25, 1.57, 1.9, 2.25)], 0.018, M['red'])
    # gyrophare
    cyl(c, 'gb', (-1.45, -0.75, 0.1), 0.26, 0.2, M['body2'], bevel=0.03); ellipsoid(c, 'gd', (-1.45, -0.75, 0.28), (0.2, 0.2, 0.25), M['red'])
    ellipsoid(c, 'mo', (1.35, 1.0, 1.75), 0.3, M['moon']); put(c, chair, (-0.35, -0.55, 0), 1.0, 185, M); put(c, rack, (1.45, -0.75, 0), 0.62, 0, M, 4, led='pink')


def d_privilege(c, M):
    slab(c, M, 4.0, 3.1, neon='amber'); grid(c, M, 4.0, 3.1)
    for i, (x, h, m) in enumerate(((-1.35, 0.28, 'cyan'), (-0.45, 0.62, 'violet'), (0.45, 1.0, 'amber'))):
        cyl(c, f'pd{i}', (x, 0.5, h / 2), 0.4, h, M['body2'], seg=48, bevel=0.03); put(c, person, (x, 0.5, h), 0.95, 0, M, m)
    put(c, padlock, (1.35, 0.0, 0), 1.0, -6, M); put(c, key, (-0.85, -0.95, 0.3), 1.0, 8, M)


def sheet_card(c, M, m='violet'):
    """Fiche d'annuaire : une silhouette, trois lignes."""
    box(c, 'fc', (0, 0, 0), (0.92, 0.05, 0.62), M['mug'], bevel=0.04, seg=3); box(c, 'fh', (0, -0.03, 0.24), (0.88, 0.012, 0.1), M[m], bevel=0)
    ellipsoid(c, 'f1', (-0.27, -0.035, 0.07), (0.085, 0.03, 0.09), M['body']); ellipsoid(c, 'f2', (-0.27, -0.03, -0.13), (0.15, 0.03, 0.1), M['body'])
    for i in range(3): box(c, f'fl{i}', (0.16, -0.03, 0.09 - i * 0.13), (0.42 - i * 0.07, 0.012, 0.04), M['body2'], bevel=0)


def d_deuxdc(c, M):
    """Deux contrôleurs de domaine jumeaux qui se répliquent dans les deux sens, chacun avec sa copie de l'annuaire."""
    slab(c, M, 4.2, 3.1, neon='green'); grid(c, M, 4.2, 3.1)
    for s, m in ((-1, 'cyan'), (1, 'violet')):
        cyl(c, f'pd{s}', (s * 1.25, 0.15, 0.09), 0.72, 0.18, M['body2'], seg=64, bevel=0.03); put(c, rack, (s * 1.25, 0.15, 0.18), 0.92, 0, M, 4, led=m); put(c, sheet_card, (s * 1.25, 0.05, 1.92), 0.95, 0, M, m)
    for y, z, d, m in ((-0.32, 0.98, 1, 'green'), (-0.32, 0.6, -1, 'amber')):
        tube(c, f'ar{d}', [(-0.6 * d, y, z), (0, y - 0.1, z), (0.42 * d, y, z)], 0.045, M[m]); cyl(c, f'at{d}', (0.54 * d, y, z), 0.13, 0.26, M[m], r2=0.0, rot=(0, radians(90 * d), 0))
    for x in (-1.25, 0, 1.25): put(c, icons.m_pc, (x, -1.08, 0.26), 0.48, 0, M)
    for x in (-1.25, 1.25): tube(c, f'cb{x}', [(x, -0.42, 0.03), (x * 0.9, -0.62, 0.03), (x, -0.86, 0.03)], 0.02, M['cyan'])


def d_secrets(c, M):
    """Coffre des mots de passe locaux (LAPS) et comptes de service gérés (gMSA) : chaque poste a sa clé, le coffre les renouvelle."""
    slab(c, M, 4.2, 3.1, neon='amber'); grid(c, M, 4.2, 3.1)
    box(c, 'v', (0, 0.45, 0.78), (1.5, 1.1, 1.36), M['body'], bevel=0.09, seg=5); box(c, 'vs', (0, 0.45, 0.06), (1.62, 1.22, 0.12), M['body2'], bevel=0.03)
    box(c, 'vd', (0, -0.13, 0.78), (1.22, 0.08, 1.1), M['body2'], bevel=0.05, seg=4); box(c, 'vl', (0, -0.176, 0.78), (1.06, 0.012, 0.94), M['violet'], bevel=0); box(c, 'vf', (0, -0.185, 0.78), (1.02, 0.012, 0.9), M['body'], bevel=0.01)
    cyl(c, 'w', (0, -0.24, 0.84), 0.25, 0.09, M['gold'], rot=(radians(90), 0, 0), seg=48, bevel=0.02)
    for i in range(3): a = i * 2 * pi / 3 + 0.5; tube(c, f'wh{i}', [(0, -0.3, 0.84), (0.4 * cos(a), -0.3, 0.84 + 0.4 * sin(a))], 0.032, M['light']); ellipsoid(c, f'wk{i}', (0.4 * cos(a), -0.3, 0.84 + 0.4 * sin(a)), 0.06, M['light'])
    for i in range(4): ellipsoid(c, f'pt{i}', (-0.33 + i * 0.22, -0.2, 0.43), 0.045, M['green'])
    # renouvellement : anneau et deux pointes au-dessus du coffre
    for k in (0, 1):
        ts = [k * pi + 0.25 + i * 0.4 for i in range(7)]; tube(c, f'r{k}', [(0.5 * cos(t), 0.45 + 0.34 * sin(t), 1.72) for t in ts], 0.035, M['cyan'])
        t = ts[-1] + 0.14; cyl(c, f'rp{k}', (0.5 * cos(t), 0.45 + 0.34 * sin(t), 1.72), 0.15, 0.3, M['cyan'], r2=0.0, rot=(radians(-90), 0, t))
    for i, (x, m) in enumerate(((-1.45, 'cyan'), (0, 'pink'), (1.45, 'green'))):
        put(c, icons.m_pc, (x, -0.95 if x else -1.12, 0.28), 0.52, 0, M)
        if x: put(c, key, (x - 0.24, 0.3, 1.0), 0.62, -20 * (1 if x > 0 else -1), M); tube(c, f'k{i}', [(x * 0.62, 0.1, 0.03), (x, -0.1, 0.03), (x, -0.62, 0.03)], 0.02, M[m])


def d_audit(c, M):
    """Voir et prouver : un journal qui se remplit, une loupe sur la ligne qui compte, un collecteur à côté."""
    slab(c, M, 4.2, 3.1, neon='cyan'); grid(c, M, 4.2, 3.1)
    box(c, 'e', (-0.35, 0.55, 1.08), (2.3, 0.12, 1.62), M['body'], bevel=0.06, seg=4); box(c, 'f', (-0.35, 0.485, 1.08), (2.16, 0.012, 1.48), M['face'], bevel=0.01); box(c, 'b', (-0.35, 0.475, 1.74), (2.16, 0.012, 0.13), M['violet'], bevel=0)
    for x in (-1.1, 0.4): box(c, f'p{x}', (x, 0.6, 0.14), (0.12, 0.34, 0.28), M['body2'], bevel=0.02)
    for i in range(7):
        z = 1.52 - i * 0.17; hot = i == 3; ellipsoid(c, f'd{i}', (-1.28, 0.47, z), 0.035, M['red' if hot else 'green' if i % 3 else 'cyan'])
        box(c, f'l{i}', (-0.62 + (0.12 if i % 2 else 0), 0.475, z), (1.0 + (0.24 if i % 2 else 0), 0.012, 0.045), M['amber' if hot else 'body2'], bevel=0); box(c, f'm{i}', (0.42, 0.475, z), (0.3, 0.012, 0.045), M['amber' if hot else 'body2'], bevel=0)
    # loupe
    p = (0.1, -0.05, 1.0); room.tube(c, 'lo', [(p[0] + 0.42 * cos(t), p[1], p[2] + 0.42 * sin(t)) for t in [i * pi / 8 for i in range(16)]], 0.06, M['gold'], cyclic=True)
    cyl(c, 'lv', p, 0.4, 0.02, M['holo'], rot=(radians(90), 0, 0), seg=64); tube(c, 'lm', [(p[0] + 0.32, p[1], p[2] - 0.32), (p[0] + 0.82, p[1] - 0.05, p[2] - 0.84)], 0.08, M['body2'])
    put(c, rack, (1.5, 0.35, 0), 0.82, 0, M, 5, led='cyan')
    for i in range(3): box(c, f'cl{i}', (-1.35, -0.75, 0.06 + i * 0.11), (0.82 - i * 0.04, 0.6, 0.09), M[('folder', 'pot', 'folder2')[i]], bevel=0.02, rot=(0, 0, radians(6 - i * 7)))
    for i, x in enumerate((-0.35, 0.55)): put(c, icons.m_pc, (x, -1.05, 0.26), 0.48, 0, M); tube(c, f't{i}', [(x + 0.3, -0.95, 0.03), (1.0 + i * 0.2, -0.8, 0.03), (1.4 + i * 0.12, -0.05, 0.03)], 0.02, M['green'])


def d_deploiement(c, M):
    """Déployer les postes : le serveur envoie la même image à une rangée de postes, dont un encore nu."""
    slab(c, M, 4.2, 3.1, neon='violet'); grid(c, M, 4.2, 3.1)
    put(c, rack, (-1.35, 0.6, 0), 1.0, 0, M, 5, led='pink')
    # l'image système : un disque lumineux dans un boîtier
    box(c, 'im', (0.35, 0.75, 1.25), (0.86, 0.1, 0.86), M['mug'], bevel=0.06, seg=4); cyl(c, 'dk', (0.35, 0.685, 1.25), 0.34, 0.03, M['violet'], rot=(radians(90), 0, 0), seg=64); cyl(c, 'dk2', (0.35, 0.665, 1.25), 0.11, 0.03, M['mug'], rot=(radians(90), 0, 0), seg=48); cyl(c, 'dk3', (0.35, 0.648, 1.25), 0.045, 0.02, M['face'], rot=(radians(90), 0, 0))
    tube(c, 'tx', arc((-0.85, 0.5, 1.3), (-0.12, 0.7, 1.3), 0.16), 0.035, M['cyan'])
    for i, (x, m) in enumerate(((-0.55, 'green'), (0.45, 'green'), (1.45, 'amber'))):
        tube(c, f'dl{i}', arc((0.35, 0.62, 0.8), (x, -0.42, 0.72), 0.05), 0.024, M[m]); put(c, icons.m_pc, (x, -0.75, 0.33), 0.62, 0, M)
        box(c, f'bg{i}', (x, -1.28, 0.05), (0.62, 0.12, 0.05), M['face'], bevel=0.01); w = (0.58, 0.4, 0.14)[i]; box(c, f'bp{i}', (x - 0.29 + w / 2, -1.28, 0.08), (w, 0.09, 0.02), M[m], bevel=0)
    for i in range(2): box(c, f'ca{i}', (1.55 - i * 0.12, 0.75, 0.24 + i * 0.44), (0.72 - i * 0.12, 0.6 - i * 0.1, 0.44), M['folder'], bevel=0.02); box(c, f'cb{i}', (1.55 - i * 0.12, 0.75, 0.465 + i * 0.44), (0.12, 0.61 - i * 0.1, 0.012), M['mug'], bevel=0)


def d_incidents(c, M):
    """Incident de sécurité : un poste compromis isolé derrière une barrière, le reste du réseau protégé."""
    slab(c, M, 4.2, 3.1, neon='red'); grid(c, M, 4.2, 3.1)
    put(c, icons.m_pc, (-1.2, -0.1, 0.46), 0.9, 0, M); box(c, 'al', (-1.42, -0.33, 0.72), (0.56, 0.02, 0.32), M['red'], bevel=0, smooth=False)
    room.tube(c, 'iso', [(-1.2 + 0.85 * cos(t), -0.15 + 0.85 * sin(t), 0.04) for t in [i * pi / 6 for i in range(12)]], 0.035, M['red'], cyclic=True)
    put(c, wall, (0.02, 0.1, 0), 1.0, 90, M, -1.1, 1.1, 0, 4)
    put(c, rack, (1.25, 0.6, 0), 0.9, 0, M, 4, led='cyan'); put(c, icons.m_pc, (1.2, -0.85, 0.3), 0.58, 0, M)
    pts = [(0, .5), (.36, .36), (.36, 0), (.24, -.28), (0, -.5), (-.24, -.28), (-.36, 0), (-.36, .36)]
    bm = bmesh.new(); vs = [bm.verts.new((x, -.06, z)) for x, z in pts]; f = bm.faces.new(vs); e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[q for q in e['geom'] if isinstance(q, bmesh.types.BMVert)], vec=(0, .12, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); room.bm_to_obj(bm, 'sh', c, M['cyan'], loc=(1.25, 0.1, 1.85))
    for i, a in enumerate((0.4, 1.5, 2.6)): tube(c, f'pi{i}', [(-1.2 + 0.2 * cos(a), -0.1, 1.05 + 0.2 * sin(a)), (-1.2 + 0.42 * cos(a), -0.1, 1.05 + 0.42 * sin(a))], 0.03, M['red'])


ALL = dict(bureau=d_bureau, serveur=d_serveur, fichiers=d_fichiers, commute=d_commute, linux=d_linux, perimetre=d_perimetre, filtrage=d_filtrage, bordeaux=d_bordeaux, ramonville=d_ramonville, ha=d_ha, astreinte=d_astreinte, privilege=d_privilege, deuxdc=d_deuxdc, secrets=d_secrets, audit=d_audit, deploiement=d_deploiement, incidents=d_incidents)


def stage(samples, w, h, scale, target=(0, 0, 0.42), az=-30, el=27, k=1.0):
    """Scène vide éclairée comme l'entrée (clé froide, contre-jours violet et cyan), caméra orthographique, fond transparent."""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    common.setup_cycles(sc, samples); common.setup_world(sc, '#2a2460', 0.7)
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.film_transparent = True
    coll = room.new_coll(sc, 'dio'); M = mats()
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = scale
    cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    a, e = radians(az), radians(el); t = Vector(target); cam.location = t + Vector((sin(a) * cos(e), -cos(a) * cos(e), sin(e))) * 14
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    add_light(coll, 'key', 'AREA', (-3.6, -4.6, 5.4), '#d6ceff', 620 * k, target=(0, 0, 0.3), size=3.0)
    add_light(coll, 'rimv', 'AREA', (-4.2, 3.4, 2.4), '#a855f7', 520 * k, target=(0, 0, 0.4), size=2.2)
    add_light(coll, 'rimc', 'AREA', (4.8, 0.6, 1.8), '#22d3ee', 380 * k, target=(0, 0, 0.4), size=2.2)
    return sc, coll, M


def render(name, size, samples):
    w, h = size, round(size * 0.75); sc, coll, M = stage(samples, round(w * 1.5), round(h * 1.5), 5.7, target=(0, 0, 0.6))
    ALL[name](coll, M)
    raw = os.path.join(HERE, 'work', f'ch_{name}.png'); os.makedirs(os.path.dirname(raw), exist_ok=True)
    sc.render.filepath = raw; bpy.ops.render.render(write_still=True)
    im = bloom(Image.open(raw).convert('RGBA'), strength=0.6).resize((w, h), Image.LANCZOS)
    p = os.path.join(OUT, f'ch_{name}.webp'); im.save(p, 'WEBP', quality=80, alpha_quality=85, method=6); print(name, os.path.getsize(p), flush=True)


if __name__ == '__main__':
    a = sys.argv[1:]
    opt = lambda n, d: int(a[a.index(n) + 1]) if n in a else d
    for n in [x for x in a if x in ALL] or list(ALL): render(n, opt('--size', 640), opt('--samples', 96))
