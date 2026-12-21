"""Illustrations 3D des sites (carte du réseau), des niveaux de difficulté et des coupes du débrief. Modèles originaux, architecture évoquée et non copiée.

  python sites.py [nom ...] [--samples 96]     -> assets/ui/site_<id>.webp, lv_<n>.webp, cup_<rang>.webp, ui_<nom>.webp"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
from math import radians, pi, cos, sin
from PIL import Image
import room, icons
from room import box, cyl, ellipsoid, tube
from common import mat
from render_room import bloom
import dioramas as D
from dioramas import slab, grid, put, building, stage, arc


def ring(c, name, p, r, th, m, n=12, axis='z'):
    f = {'z': lambda t: (r * cos(t), r * sin(t), 0), 'y': lambda t: (r * cos(t), 0, r * sin(t)), 'x': lambda t: (0, r * cos(t), r * sin(t))}[axis]
    tube(c, name, [tuple(a + b for a, b in zip(p, f(i * 2 * pi / n))) for i in range(n)], th, m, cyclic=True)


def tree(c, M, h=0.9, m='leaf'):
    cyl(c, 'tr', (0, 0, h * 0.22), 0.045, h * 0.45, M['wood'])
    for i, (x, y, z, r) in enumerate(((0, 0, .62, .24), (.13, .05, .52, .17), (-.13, -.04, .5, .18), (.02, -.12, .74, .16))): ellipsoid(c, f'tl{i}', (x * h, y * h, z * h + .08), r * h, M[m])


def cypress(c, M, h=1.0): cyl(c, 'tr', (0, 0, .06), .03, .12, M['wood']); ellipsoid(c, 'cy', (0, 0, h * .55), (.12, .12, h * .48), M['leaf'])


def post(c, M): cyl(c, 'p', (0, 0, .3), .018, .6, M['body2']); ellipsoid(c, 'l', (0, 0, .63), .05, M['warm'])


def arch_win(c, M, x, y, z, w=.13, h=.26, on=True, name='a'):
    box(c, name, (x, y, z), (w, .02, h), M['warm' if on else 'face'], bevel=0, smooth=False); cyl(c, name + 't', (x, y, z + h / 2), w / 2, .02, M['warm' if on else 'face'], rot=(radians(90), 0, 0))


def s_toulouse(c, M):
    slab(c, M, 4.6, 3.1, neon='pink'); grid(c, M, 4.6, 3.1)
    P = mat('s_rose', '#d0705f', .6); S = mat('s_pierre', '#ead9d2', .6); T = mat('s_tuile', '#b5532f', .7)
    box(c, 'b', (0, .65, .55), (3.4, .8, 1.1), P, bevel=.02); box(c, 'co', (0, .65, 1.13), (3.5, .9, .08), S, bevel=.015); box(c, 'rf', (0, .65, 1.2), (3.36, .76, .08), T, bevel=.03)
    box(c, 'ct', (0, .6, .62), (.95, .86, 1.24), P, bevel=.02); box(c, 'cc', (0, .6, 1.27), (1.05, .95, .08), S, bevel=.015)
    for i in range(6): box(c, f'pd{i}', (0, .6, 1.34 + i * .045), (.95 - i * .16, .8, .046), S, bevel=0)
    cyl(c, 'ck', (0, .185, 1.42), .075, .02, M['warm'], rot=(radians(90), 0, 0))
    for i in range(11):
        x = -1.5 + i * .3; yy = .235 if abs(x) > .4 else .155
        arch_win(c, M, x, yy, .26, .15, .3, True, f'g{i}'); arch_win(c, M, x, yy, .8, .11, .2, i % 3 != 1, f'e{i}')
        if i < 10: box(c, f'pl{i}', (x + .15, yy + .005, .56), (.035, .03, 1.05), S, bevel=.005)
    for x in (-1.9, 1.95): put(c, tree, (x, -.35, 0), 1.0, 0, M)
    for x in (-1.2, 0, 1.2): put(c, post, (x, -.55, 0), 1, 0, M)
    for a in range(4): box(c, f'cr{a}', (cos(a * pi / 2) * .3, -.95 + sin(a * pi / 2) * .3, .006), (.5 if a % 2 == 0 else .07, .07 if a % 2 == 0 else .36, .008), M['gold'], bevel=0)


def s_bordeaux(c, M):
    slab(c, M, 4.6, 3.1, neon='violet'); S = mat('s_pierre', '#e6d3b8', .6); A = mat('s_ardoise', '#4b5488', .5)
    box(c, 'eau', (0, -.55, .012), (4.5, 1.45, .02), M['water'], bevel=0)
    for k in range(4):
        x = -1.55 + k * 1.02; box(c, f'm{k}', (x, .95, .5), (.94, .6, 1.0), S, bevel=.015); box(c, f'mc{k}', (x, .95, 1.02), (.98, .66, .05), S, bevel=.01); box(c, f'mr{k}', (x, .97, 1.14), (.86, .46, .2), A, bevel=.06)
        for i in range(3): arch_win(c, M, x - .28 + i * .28, .645, .2, .13, .22, (i + k) % 3 != 0, f'w{k}{i}'); box(c, f'v{k}{i}', (x - .28 + i * .28, .645, .68), (.1, .02, .2), M['warm' if (i * k) % 2 == 0 else 'face'], bevel=0, smooth=False)
    # le pont, des arches de brique et de pierre
    B = M['brick2']; box(c, 'tb', (0, -.6, .47), (4.5, .34, .1), S, bevel=.015)
    for k in range(6):
        x = -1.87 + k * .75; box(c, f'pi{k}', (x, -.6, .2), (.13, .36, .42), S, bevel=.02)
        if k < 5: tube(c, f'ar{k}', [(x + .375 + .3 * cos(t), -.77, .1 + .3 * sin(t)) for t in [i * pi / 8 for i in range(9)]], .04, B)
        put(c, post, (x, -.74, .5), .55, 0, M)


def s_ramonville(c, M):
    slab(c, M, 4.6, 3.1, neon='green'); G = mat('s_herbe', '#2c6b5a', .9); box(c, 'g', (0, .0, .008), (4.4, 2.9, .015), G, bevel=.005)
    box(c, 'eau', (0, -.35, .02), (4.55, .8, .02), M['water'], bevel=0); [box(c, f'bq{s}', (0, -.35 + s * .44, .03), (4.5, .08, .06), M['stone'], bevel=.01) for s in (-1, 1)]
    for i in range(5): put(c, tree, (-1.9 + i * .95, .42, 0), 1.25, i * 50, M)
    for i in range(3): put(c, tree, (-1.4 + i * 1.5, -1.15, 0), .85, i * 70, M)
    # la péniche
    H = mat('s_coque', '#8c2f55', .4); box(c, 'pe', (-.3, -.35, .12), (1.9, .46, .2), H, bevel=.07, seg=4); box(c, 'pc', (-.2, -.35, .3), (1.2, .34, .2), M['mug'], bevel=.03)
    for i in range(5): box(c, f'ph{i}', (-.68 + i * .24, -.525, .31), (.12, .012, .08), M['warm'], bevel=0, smooth=False)
    put(c, building, (1.35, 1.05, 0), 1, 0, M, 1.3, .55, .75, 7, 4); put(c, building, (-1.2, 1.1, 0), 1, 0, M, 1.0, .5, .55, 6, 9)


def s_labege(c, M):
    slab(c, M, 4.2, 3.3, neon='cyan'); grid(c, M, 4.2, 3.3)
    put(c, building, (-1.05, .75, 0), 1, 0, M, .9, .7, 1.45, 7, 3); put(c, building, (.1, .95, 0), 1, 0, M, .85, .6, 1.0, 7, 6); put(c, building, (1.25, .65, 0), 1, 0, M, .85, .7, 1.75, 6, 12)
    ring(c, 'an', (0, -.65, .05), .72, .03, M['cyan'], 16); ring(c, 'an2', (0, -.65, .05), .5, .016, M['violet'], 16)
    for i in range(5): a = i * 2 * pi / 5 + .3; cyl(c, f'nd{i}', (.72 * cos(a), -.65 + .72 * sin(a), .09), .12, .14, M['body'], bevel=.03); ellipsoid(c, f'nl{i}', (.72 * cos(a), -.65 + .72 * sin(a), .19), .035, M['green'])
    for x, y in ((-1.7, -.6), (1.75, -.75), (-1.6, -1.2)): put(c, tree, (x, y, 0), .9, 0, M)


def s_colomiers(c, M):
    slab(c, M, 4.4, 3.3, neon='amber'); grid(c, M, 4.4, 3.3); W = mat('s_avion', '#e9e4ff', .25)
    # le hangar
    for k in range(9):
        t = [i * pi / 10 for i in range(11)]; tube(c, f'h{k}', [(-.3 + 1.35 * cos(a), .55 + k * .11, 1.05 * sin(a)) for a in t], .062, M['body' if k % 2 else 'body2'])
    cyl(c, 'hf', (-.3, 1.4, .02), 1.3, .03, M['face'], seg=64, rot=(radians(90), 0, 0), r2=None) if False else None
    for i in range(5): box(c, f'hl{i}', (-.9 + i * .3, 1.42, .5), (.05, .02, .5), M['warm'], bevel=0, smooth=False)
    # un avion de ligne générique
    e = (-.25, -.35, .42)
    ellipsoid(c, 'fu', e, (.2, .98, .2), W, seg=40, rings=24)
    for s in (-1, 1):
        box(c, f'ai{s}', (e[0] + s * .62, e[1] + .1, e[2] - .05), (1.05, .28, .03), W, bevel=.012, rot=(0, radians(-4 * s), radians(-20 * s))); cyl(c, f'mo{s}', (e[0] + s * .5, e[1] - .08, e[2] - .15), .08, .3, M['body'], rot=(radians(90), 0, 0), bevel=.02)
        box(c, f'st{s}', (e[0] + s * .22, e[1] + .82, e[2] + .05), (.4, .15, .02), W, bevel=.008, rot=(0, 0, radians(-22 * s)))
    box(c, 'de', (e[0], e[1] + .85, e[2] + .28), (.025, .26, .42), M['violet'], bevel=.01, rot=(radians(-20), 0, 0))
    for i in range(6): box(c, f'hu{i}', (e[0] - .185, e[1] - .45 + i * .15, e[2] + .06), (.02, .05, .05), M['cyan'], bevel=0, smooth=False)
    for i in range(7): box(c, f'pi{i}', (1.55, -1.3 + i * .4, .006), (.05, .2, .008), M['amber'], bevel=0)
    put(c, building, (1.6, 1.15, 0), 1, 0, M, .45, .45, 1.25, 6, 4); cyl(c, 'tc', (1.6, 1.15, 1.42), .3, .2, M['holo'], r2=.36)


def s_exterieur(c, M):
    slab(c, M, 3.8, 3.0, neon='violet'); G = mat('s_herbe', '#2c6b5a', .9); box(c, 'g', (0, 0, .008), (3.6, 2.8, .015), G, bevel=.005)
    W = mat('s_mur', '#cfc3ee', .6); T = mat('s_tuile', '#8d4a6b', .6)
    box(c, 'ma', (-.2, .35, .45), (1.7, 1.1, .9), W, bevel=.02)
    bm = bmesh.new(); v = [bm.verts.new(p) for p in ((-1.0, -.65, 0), (1.0, -.65, 0), (1.0, .65, 0), (-1.0, .65, 0), (-1.0, 0, .62), (1.0, 0, .62))]
    for f in ((0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)): bm.faces.new([v[i] for i in f])
    room.bm_to_obj(bm, 'toit', c, T, loc=(-.2, .35, .9)); box(c, 'ch', (.35, .55, 1.4), (.18, .18, .4), M['brick2'], bevel=.01)
    for x in (-.75, .35): box(c, f'fe{x}', (x, -.205, .5), (.34, .02, .34), M['warm'], bevel=0, smooth=False); box(c, f'fc{x}', (x, -.215, .5), (.02, .02, .34), W, bevel=0); box(c, f'fd{x}', (x, -.215, .5), (.34, .02, .02), W, bevel=0)
    box(c, 'po', (-.2, -.205, .3), (.26, .03, .58), M['wood'], bevel=.01); box(c, 'al', (-.2, -.8, .014), (.3, 1.1, .015), M['stone'], bevel=0)
    for i, (x, y) in enumerate(((-1.45, -.6), (1.3, .6), (1.45, -.75))): put(c, tree, (x, y, 0), 1.1 - .1 * i, i * 40, M)
    for i, r in enumerate((.16, .28, .4)): tube(c, f'wi{i}', [(.75 + r * cos(t), .35, 1.62 + r * sin(t)) for t in (.8, 1.2, 1.57, 1.95, 2.35)], .02, M['cyan'])
    ellipsoid(c, 'wd', (.75, .35, 1.62), .045, M['cyan'])


# ---- niveaux de difficulté ----
def l_1(c, M):
    cyl(c, 'pot', (0, 0, -.42), .3, .5, M['pot'], r2=.4, bevel=.04); cyl(c, 'te', (0, 0, -.18), .35, .03, M['wood']); tube(c, 'ti', [(0, 0, -.18), (.03, 0, .15), (0, 0, .42)], .035, M['leaf'])
    for s in (-1, 1): ellipsoid(c, f'fe{s}', (s * .27, 0, .45), (.3, .12, .15), M['leaf'], rot=(0, radians(-28 * s), 0))
def l_2(c, M): icons.m_server(c, M, 'cyan')
def l_3(c, M):
    pts = [(0, .72), (.55, .52), (.55, .02), (.36, -.4), (0, -.72), (-.36, -.4), (-.55, .02), (-.55, .52)]
    for n, k, y, d, m in (('a', 1.0, 0, .26, 'gold'), ('b', .8, -.05, .26, 'body')):
        bm = bmesh.new(); vs = [bm.verts.new((x * k, -d / 2, z * k)) for x, z in pts]; f = bm.faces.new(vs); e = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[q for q in e['geom'] if isinstance(q, bmesh.types.BMVert)], vec=(0, d, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=.035, segments=3, affect='EDGES'); room.bm_to_obj(bm, n, c, M[m], loc=(0, y, 0))
    tube(c, 'v1', [(-.2, -.2, 0), (-.06, -.2, -.17)], .055, M['amber']); tube(c, 'v2', [(-.06, -.2, -.17), (.24, -.2, .2)], .055, M['amber'])
def l_4(c, M):
    R = M['redm']; ellipsoid(c, 'co', (0, 0, 0), .46, R, seg=48, rings=28)
    from mathutils import Vector
    g = pi * (3 - 5 ** .5)
    for i in range(18):
        z = 1 - 2 * (i + .5) / 18; r = (1 - z * z) ** .5; d = Vector((r * cos(i * g), r * sin(i * g), z)); tube(c, f's{i}', [tuple(d * .42), tuple(d * .66)], .035, R); ellipsoid(c, f'e{i}', tuple(d * .7), .075, M['red'] if i % 3 == 0 else R)
    for s in (-1, 1): ellipsoid(c, f'oe{s}', (-.21 + s * .15, -.41, .08), .055, M['face'])
def l_5(c, M):
    pts = [(.12, .85), (-.42, -.05), (-.06, -.05), (-.2, -.85), (.42, .16), (.05, .16), (.38, .85)]
    bm = bmesh.new(); vs = [bm.verts.new((x, -.13, z)) for x, z in pts]; f = bm.faces.new(vs); e = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[q for q in e['geom'] if isinstance(q, bmesh.types.BMVert)], vec=(0, .26, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=.03, segments=3, affect='EDGES'); room.bm_to_obj(bm, 'ec', c, mat('l_ec', '#ffc93a', .3, .1, emit=.35, emit_color='#ffae1a'))
    ring(c, 'o', (0, 0, -.1), .72, .022, M['violet'], 12)


# ---- modes de jeu ----
def md_guided(c, M):
    '''bouée : le mode accompagné'''
    ring(c, 'b', (0, 0, 0), .5, .2, M['mug'], 12, 'y')
    for a in range(4):
        t = pi / 4 + a * pi / 2; tube(c, f'b{a}', [(.5 * cos(t + d), 0, .5 * sin(t + d)) for d in (-.24, 0, .24)], .212, M['redm'])
def md_free(c, M):
    '''clé et tournevis croisés'''
    tube(c, 'k1', [(-.5, 0, -.55), (.28, 0, .3)], .09, M['light']); tube(c, 'k2', [(.2, 0, .55), (.24, 0, .3), (.42, 0, .22), (.62, 0, .32)], .1, M['light']); ring(c, 'k3', (-.55, 0, -.6), .12, .055, M['light'], 10, 'y')
    tube(c, 't1', [(.56, -.16, -.6), (.2, -.16, -.2)], .13, M['amber']); tube(c, 't2', [(.2, -.16, -.2), (-.46, -.16, .53)], .045, M['light']); box(c, 't3', (-.5, -.16, .575), (.13, .05, .13), M['light'], bevel=.01, rot=(0, radians(42), 0))
def md_timed(c, M):
    cyl(c, 'c', (0, 0, -.08), .62, .26, M['body'], rot=(radians(90), 0, 0), seg=64, bevel=.05); cyl(c, 'f', (0, -.135, -.08), .5, .02, M['mug'], rot=(radians(90), 0, 0), seg=64)
    cyl(c, 'bt', (0, 0, .64), .09, .2, M['light'], bevel=.02); cyl(c, 'b2', (.46, 0, .47), .06, .16, M['light'], rot=(0, radians(42), 0), bevel=.015)
    for i in range(12): a = i * pi / 6; box(c, f'm{i}', (.41 * sin(a), -.15, -.08 + .41 * cos(a)), (.035, .012, .09), M['face'], bevel=0, rot=(0, a, 0))
    tube(c, 'a1', [(0, -.165, -.08), (.2, -.165, .16)], .03, M['red']); ellipsoid(c, 'a0', (0, -.165, -.08), .055, M['face'])


# ---- coupes du débrief ----
def cup(metal, star=True):
    def f(c, M):
        G = M['gold'] if metal == 'or' else mat('m_' + metal, {'argent': '#d5dcf5', 'bronze': '#d08048'}[metal], .24, .35, emit=.06, emit_color={'argent': '#b9c6ff', 'bronze': '#ff8a3d'}[metal])
        prof = [(.12, -.42), (.09, -.3), (.1, -.2), (.3, -.06), (.44, .2), (.49, .55), (.52, .6), (.46, .6), (.42, .22), (.27, 0), (.02, -.08)]; bm = bmesh.new(); n = 64; rows = []
        for r, z in prof: rows.append([bm.verts.new((r * cos(i * 2 * pi / n), r * sin(i * 2 * pi / n), z)) for i in range(n)])
        for a, b in zip(rows, rows[1:]):
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); room.bm_to_obj(bm, 'cp', c, G)
        for s in (-1, 1): tube(c, f'an{s}', [(s * .45, 0, .46), (s * .72, 0, .42), (s * .66, 0, .12), (s * .36, 0, .02)], .045, G)
        cyl(c, 'p1', (0, 0, -.46), .27, .08, G, bevel=.02); box(c, 'p2', (0, 0, -.63), (.66, .5, .26), M['body2'], bevel=.04, seg=3); box(c, 'pl', (0, -.253, -.63), (.34, .012, .1), G, bevel=.004)
        pts = []
        for i in range(10): r = .2 if i % 2 == 0 else .085; a = pi / 2 + i * pi / 5; pts.append((r * cos(a), r * sin(a)))
        bm = bmesh.new(); vs = [bm.verts.new((x, 0, z)) for x, z in pts]; fa = bm.faces.new(vs); e = bmesh.ops.extrude_face_region(bm, geom=[fa]); bmesh.ops.translate(bm, verts=[q for q in e['geom'] if isinstance(q, bmesh.types.BMVert)], vec=(0, .1, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        room.bm_to_obj(bm, 'et', c, M['amber' if metal == 'or' else 'mug'], loc=(0, -.5, .28), rot=(radians(-10), 0, 0))
    return f
def cup_ko(c, M):
    """Ticket non validé : une clé à outils posée sur un serveur ouvert, à reprendre (pas de symbole d'échec humiliant)."""
    put(c, icons.m_server, (0, .1, -.05), .8, 0, M, 'pink'); ring(c, 'al', (0, .1, -.62), .74, .025, M['red'], 12)
    G = M['light']; tube(c, 'cl', [(.1, -.62, -.45), (.62, -.42, .32)], .055, G); tube(c, 'ct', [(.5, -.42, .5), (.56, -.44, .3), (.74, -.38, .24), (.86, -.36, .4)], .06, G)


SITES = dict(toulouse=(s_toulouse, 5.7), bordeaux=(s_bordeaux, 5.7), ramonville=(s_ramonville, 5.7), labege=(s_labege, 5.6), colomiers=(s_colomiers, 5.7), exterieur=(s_exterieur, 5.0))
SMALL = {'lv_1': l_1, 'lv_2': l_2, 'lv_3': l_3, 'lv_4': l_4, 'lv_5': l_5, 'md_guided': md_guided, 'md_free': md_free, 'md_timed': md_timed, 'cup_or': cup('or'), 'cup_argent': cup('argent'), 'cup_bronze': cup('bronze'), 'cup_ko': cup_ko}


def save(im, name, w, h, q=80):
    p = os.path.join(icons.OUT, name + '.webp'); im.resize((w, h), Image.LANCZOS).save(p, 'WEBP', quality=q, alpha_quality=85, method=6); print(name, os.path.getsize(p), flush=True)


def go(name, samples):
    raw = os.path.join(HERE, 'work', name + '.png')
    if name in SITES:
        fn, sc_ = SITES[name]; w, h = 480, 360; sc, c, M = stage(samples, w * 3 // 2, h * 3 // 2, sc_, target=(0, 0, .45)); out = 'site_' + name
    else:
        fn = SMALL[name]; w = h = 224 if name.startswith('cup') else 144; sc, c, M = stage(samples, w * 2, h * 2, 1.95 if name.startswith('cup') else 2.0, target=(0, 0, -.05 if name.startswith('cup') else 0), az=-24, el=20, k=1.15 if name.startswith('cup') else .95); out = name
    fn(c, M); sc.render.filepath = raw; bpy.ops.render.render(write_still=True); save(bloom(Image.open(raw).convert('RGBA'), strength=.6), out, w, h)


if __name__ == '__main__':
    a = sys.argv[1:]; s = int(a[a.index('--samples') + 1]) if '--samples' in a else 96
    for n in [x for x in a if x in SITES or x in SMALL] or list(SITES) + list(SMALL): go(n, s)
