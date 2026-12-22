"""Insignes de grade et objets 3D des écrans de carrière, de récompenses et d'astreinte. Modèles originaux.

  python objets.py [nom ...] [--samples 96]     -> assets/ui/rk_<1..11>.webp (grades), ob_<nom>.webp (objets)"""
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
from dioramas import put, stage
from sites import ring, save

FACE = (radians(90), 0, 0)


def plate(c, name, pts, d, m, y=0.0, bevel=.03, seg=3):
    """Plaque découpée dans le plan de face (x, z), épaisseur d, avant tourné vers la caméra."""
    bm = bmesh.new(); vs = [bm.verts.new((x, -d / 2, z)) for x, z in pts]; f = bm.faces.new(vs); e = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[q for q in e['geom'] if isinstance(q, bmesh.types.BMVert)], vec=(0, d, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, affect='EDGES')
    return room.bm_to_obj(bm, name, c, m, loc=(0, y, 0))


def poly(n, r, a0=90, kx=1.0): return [(r * kx * cos(radians(a0 + i * 360 / n)), r * sin(radians(a0 + i * 360 / n))) for i in range(n)]
def star(r, k=.45, z=0.0, n=5): return [((r if i % 2 == 0 else r * k) * cos(pi / 2 + i * pi / n), z + (r if i % 2 == 0 else r * k) * sin(pi / 2 + i * pi / n)) for i in range(2 * n)]


# ---- grades : l'insigne s'enrichit (métal, chevrons, ailes, couronne) ----
METAL = {'acier': ('#8f8bb8', .35, .3, '#6f6aa8', .05), 'bronze': ('#d08048', .24, .35, '#ff8a3d', .06), 'argent': ('#d5dcf5', .24, .35, '#b9c6ff', .06), 'or': ('#ffb52e', .25, .35, '#ff9d1f', .12), 'cristal': ('#8b5cf6', .12, .1, '#a855f7', .5)}
GRADES = {1: ('acier', 0, 0), 2: ('bronze', 1, 0), 3: ('bronze', 2, 0), 4: ('argent', 1, 0), 5: ('argent', 2, 0), 6: ('argent', 3, 0), 7: ('or', 1, 1), 8: ('or', 2, 1), 9: ('or', 3, 1), 10: ('cristal', 0, 1), 11: ('cristal', 0, 2)}


def grade(n):
    metal, chev, wings = GRADES[n]; col = {'acier': 'cyan', 'bronze': 'amber', 'argent': 'cyan', 'or': 'violet', 'cristal': 'pink'}[metal]
    def f(c, M):
        h, ro, me, ec, ei = METAL[metal]; G = mat('g_' + metal, h, ro, me, emit=ei, emit_color=ec); H = M['gold'] if metal == 'cristal' else G
        if wings:
            for s in (-1, 1):
                for i in range(3 + (wings > 1)): plate(c, f'a{s}{i}', [(s * .3, .34 - i * .2), (s * (.98 - i * .13), .6 - i * .24), (s * (.86 - i * .13), .34 - i * .22), (s * .3, .12 - i * .2)], .07, H, y=.1 + i * .015, bevel=.015, seg=2)
        plate(c, 'b', poly(6, .72), .2, G, bevel=.05); plate(c, 'i', poly(6, .58), .1, M['body2'], y=-.09, bevel=.02)
        pts = poly(6, .5); [tube(c, f'n{i}', [(a[0], -.155, a[1]), (b[0], -.155, b[1])], .016, M[col]) for i, (a, b) in enumerate(zip(pts, pts[1:] + pts[:1]))]
        if n == 1: cyl(c, 'o', (0, -.17, 0), .17, .07, G, rot=FACE, bevel=.02, seg=48); cyl(c, 'o2', (0, -.21, 0), .075, .03, M['cyan'], rot=FACE)
        z0 = -.05 - (chev - 1) * .12
        for i in range(chev): z = z0 + i * .23; plate(c, f'c{i}', [(-.32, z - .08), (0, z + .12), (.32, z - .08), (.32, z + .05), (0, z + .25), (-.32, z + .05)], .09, G, y=-.18, bevel=.015, seg=2)
        if metal == 'cristal':
            plate(c, 's', star(.34, .45), .12, M['gold'], y=-.19, bevel=.02, seg=2)
            if n == 11:
                plate(c, 'k', [(-.34, .7), (-.42, 1.02), (-.2, .86), (0, 1.12), (.2, .86), (.42, 1.02), (.34, .7)], .14, M['gold'], bevel=.02, seg=2)
                for x, z, m in ((-.42, 1.04, 'pink'), (0, 1.14, 'cyan'), (.42, 1.04, 'pink')): ellipsoid(c, f'j{x}', (x, 0, z), .055, M[m])
    return f


# ---- objets ----
def o_key(c, M):
    a = radians(-42); X = lambda u, v: (u * cos(a) - v * sin(a), 0, u * sin(a) + v * cos(a)); G = M['gold']
    ring(c, 'r', X(-.52, 0), .3, .085, G, 16, 'y'); tube(c, 's', [X(-.22, 0), X(.86, 0)], .08, G)
    for i, l in enumerate((.3, .2, .34)): u = .42 + i * .18; box(c, f't{i}', X(u, -l / 2 - .04), (.1, .1, l), G, bevel=.015, rot=(0, -a, 0))
def o_term(c, M):
    box(c, 'e', (0, 0, .08), (1.5, .16, 1.08), M['body'], bevel=.06, seg=4); box(c, 'f', (0, -.085, .06), (1.36, .02, .86), M['face'], bevel=.02); box(c, 'b', (0, -.09, .54), (1.36, .02, .09), M['violet'], bevel=0, smooth=False)
    tube(c, 'p1', [(-.5, -.12, .3), (-.28, -.12, .12)], .04, M['green']); tube(c, 'p2', [(-.28, -.12, .12), (-.5, -.12, -.06)], .04, M['green']); box(c, 'cu', (.02, -.11, -.07), (.34, .02, .07), M['green'], bevel=0)
    box(c, 'pi', (0, .02, -.56), (.2, .1, .24), M['body2'], bevel=.02); box(c, 'so', (0, 0, -.7), (.78, .44, .06), M['body2'], bevel=.02)
def o_note(c, M):
    box(c, 'c', (0, .04, 0), (1.12, .2, 1.42), M['folder'], bevel=.05, seg=4); box(c, 'p', (.04, -.07, 0), (1.0, .06, 1.3), M['mug'], bevel=.015)
    for i in range(5): box(c, f'l{i}', (.1, -.105, .42 - i * .2), (.62 if i % 2 == 0 else .48, .01, .045), M['violet' if i == 0 else 'body2'], bevel=0)
    for i in range(6): tube(c, f's{i}', [(-.5, -.12, .52 - i * .21), (-.62, -.02, .52 - i * .21), (-.5, .1, .52 - i * .21)], .025, M['light'])
def o_star(c, M): plate(c, 's', star(.82, .5, -.05), .3, M['gold'], bevel=.05); plate(c, 's2', star(.4, .5, -.05), .1, M['warm'], y=-.16, bevel=.01, seg=2)
def o_target(c, M):
    for i, (r, m) in enumerate(((.8, 'mug'), (.62, 'redm'), (.42, 'mug'), (.22, 'redm'))): cyl(c, f'c{i}', (0, .06 - i * .045, 0), r, .14, M[m], rot=FACE, seg=64, bevel=.02)
    tube(c, 'fl', [(0, -.14, 0), (.52, -.72, .4)], .03, M['cyan'])
    for a in (0, 90): box(c, f'e{a}', (.5, -.7, .39), (.03, .3, .22), M['pink'], bevel=.005, rot=(radians(-35), radians(a), radians(42)))
def o_shield(c, M):
    pts = [(0, .82), (.6, .6), (.6, .02), (.4, -.45), (0, -.82), (-.4, -.45), (-.6, .02), (-.6, .6)]
    plate(c, 'a', pts, .24, M['light']); plate(c, 'b', [(x * .8, z * .8) for x, z in pts], .1, M['body'], y=-.12, bevel=.02); tube(c, 'v1', [(-.24, -.2, .04), (-.06, -.2, -.16)], .06, M['cyan']); tube(c, 'v2', [(-.06, -.2, -.16), (.27, -.2, .27)], .06, M['cyan'])
def o_badge(c, M):
    tube(c, 'l1', [(-.4, 0, .95), (-.12, -.05, .56)], .045, M['violet']); tube(c, 'l2', [(.4, 0, .95), (.12, -.05, .56)], .045, M['violet']); box(c, 'k', (0, -.05, .52), (.3, .08, .12), M['light'], bevel=.02)
    box(c, 'c', (0, -.02, -.12), (1.06, .1, 1.2), M['mug'], bevel=.07, seg=4); box(c, 't', (0, -.075, .3), (1.0, .012, .2), M['body'], bevel=0)
    ellipsoid(c, 'h', (0, -.09, .02), (.15, .05, .16), M['body']); ellipsoid(c, 'b', (0, -.085, -.28), (.27, .05, .17), M['body']); box(c, 'n', (0, -.08, -.54), (.62, .015, .07), M['violet'], bevel=0)
def o_palette(c, M):
    pts = [(.8 * cos(a) * (1 + .06 * cos(2 * a)), .62 * sin(a) - (.16 if -.9 < a - 5.3 < .5 else 0) * .6) for a in [i * 2 * pi / 40 for i in range(40)]]; plate(c, 'p', pts, .13, M['pot'], bevel=.03)
    cyl(c, 'tr', (.34, -.07, -.27), .13, .02, M['face'], rot=FACE)
    for x, z, m in ((-.5, .02, 'cyan'), (-.3, .34, 'green'), (.06, .42, 'amber'), (.44, .26, 'pink'), (-.3, -.28, 'violet')): ellipsoid(c, 'g' + m, (x, -.09, z), (.13, .06, .13), M[m])
    tube(c, 'm', [(.1, -.3, -.1), (.78, -.42, .78)], .04, M['wood']); tube(c, 'po', [(.1, -.3, -.1), (-.06, -.28, -.3)], .075, M['cyan'])
def o_contract(c, M):
    box(c, 'p', (0, 0, 0), (1.1, .05, 1.3), M['mug'], bevel=.015)
    for z in (.66, -.66): cyl(c, f'r{z}', (0, -.03, z), .1, 1.24, M['pot'], rot=(0, radians(90), 0), bevel=.02)
    box(c, 't', (0, -.03, .38), (.6, .012, .09), M['violet'], bevel=0)
    for i in range(4): box(c, f'l{i}', (-.06 * (i % 2), -.03, .18 - i * .15), (.78 - .12 * (i % 2), .012, .035), M['body2'], bevel=0)
    cyl(c, 's', (.32, -.08, -.42), .2, .09, M['redm'], rot=FACE, seg=20, bevel=.02); plate(c, 'se', [(x + .32, z) for x, z in star(.11, .45, -.42)], .03, M['gold'], y=-.13, bevel=0)
def o_link(c, M):
    P = [(-.62, -.42), (.62, -.42), (0, .56)]
    for i, (a, b) in enumerate(((0, 1), (1, 2), (2, 0))): tube(c, f't{i}', [(P[a][0], 0, P[a][1]), (P[b][0], 0, P[b][1])], .045, M['green' if i else 'red'])
    for i, (x, z) in enumerate(P): box(c, f'b{i}', (x, 0, z), (.46, .4, .4), M['body'], bevel=.07, seg=4); box(c, f'e{i}', (x, -.205, z), (.28, .01, .06), M['cyan'], bevel=0); 
def o_lock(c, M): put(c, D.padlock, (0, 0, -.62), 1.12, 0, M, 'pot')
def o_flame(c, M):
    def fl(name, k, y, m):
        pts = [(0, .9), (.2, .52), (.44, .2), (.54, -.18), (.42, -.55), (0, -.76), (-.42, -.55), (-.54, -.18), (-.4, .16), (-.24, .02), (-.16, .42)]
        plate(c, name, [(x * k, (z + .76) * k - .76) for x, z in pts], .3 * k, m, y=y, bevel=.07 * k, seg=4)
    fl('a', 1, 0, mat('o_f1', '#ff6a2b', .35, emit=.7, emit_color='#ff4a12')); fl('b', .66, -.12, mat('o_f2', '#ffb12e', .35, emit=.9, emit_color='#ff9d1f')); fl('c', .36, -.22, M['moon'])
def o_medal(c, M):
    for s in (-1, 1): plate(c, f'r{s}', [(s * .08, .2), (s * .46, .95), (s * .1, .95), (s * -.2, .3)], .06, M['violet' if s < 0 else 'body'], y=.04 * s, bevel=.01, seg=2)
    cyl(c, 'm', (0, -.05, -.22), .54, .16, M['gold'], rot=FACE, seg=64, bevel=.04); cyl(c, 'm2', (0, -.14, -.22), .42, .03, M['warm'], rot=FACE, seg=64); plate(c, 's', star(.3, .48, -.22), .08, M['gold'], y=-.18, bevel=.015, seg=2)
def o_gem(c, M):
    G = mat('o_gem', '#4ee7ff', .06, .1, emit=.35, emit_color='#22d3ee'); bm = bmesh.new(); n = 8
    rows = [[bm.verts.new((r * cos((i + o) * 2 * pi / n), r * sin((i + o) * 2 * pi / n), z)) for i in range(n)] for r, z, o in ((.42, .5, 0), (.78, .2, .5))]; top = bm.faces.new(rows[0]); bas = bm.verts.new((0, 0, -.78))
    for i in range(n): a, b = rows; bm.faces.new((a[i], a[(i + 1) % n], b[i])); bm.faces.new((a[(i + 1) % n], b[(i + 1) % n], b[i])); bm.faces.new((b[i], b[(i + 1) % n], bas))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); room.bm_to_obj(bm, 'g', c, G, smooth=False); ring(c, 'o', (0, 0, -.1), .88, .022, M['violet'], 16)
def o_keycap(c, M):
    box(c, 'b', (0, 0, -.3), (1.36, 1.2, .26), M['body2'], bevel=.08, seg=4); box(c, 'k', (0, 0, .04), (1.12, .96, .5), M['pot'], bevel=.14, seg=5); box(c, 'l', (0, 0, -.16), (1.3, 1.14, .03), M['cyan'], bevel=0)
    tube(c, 'f1', [(.26, .2, .31), (.26, -.08, .31)], .05, M['body2']); tube(c, 'f2', [(.26, -.08, .31), (-.24, -.08, .31)], .05, M['body2']); tube(c, 'f3', [(-.1, .06, .31), (-.27, -.08, .31), (-.1, -.22, .31)], .05, M['body2'])
def o_flag(c, M):
    for i in range(3): box(c, f'm{i}', (-.46 + i * .42, 0, -.62 + i * .13), (.42, .56, .26 + i * .26), M['body' if i != 1 else 'body2'], bevel=.035); box(c, f'n{i}', (-.46 + i * .42, -.285, -.5 + i * .26), (.36, .01, .02), M['cyan'], bevel=0)
    tube(c, 'h', [(.38, 0, 0), (.38, 0, .95)], .03, M['light']); plate(c, 'f', [(.36, .92), (-.3, .74), (.36, .48)], .05, M['redm'], bevel=.01, seg=2)
def o_mystere(c, M):
    box(c, 'b', (0, 0, -.12), (1.12, 1.12, 1.02), M['body'], bevel=.06, seg=4); box(c, 't', (0, 0, .43), (1.22, 1.22, .18), M['body2'], bevel=.05, seg=3); box(c, 'l', (0, 0, .33), (1.17, 1.17, .025), M['amber'], bevel=0)
    tube(c, 'q', [(-.19, -.6, .1), (-.12, -.6, .24), (.06, -.6, .26), (.18, -.6, .13), (.08, -.6, -.02), (0, -.6, -.1), (0, -.6, -.2)], .05, M['amber']); ellipsoid(c, 'p', (0, -.6, -.37), .062, M['amber'])
def o_defi(c, M):
    for s, m in ((-1, 'cyan'), (1, 'pink')):
        box(c, f'e{s}', (s * .47, 0, .18), (.8, .12, .62), M['body'], bevel=.05, seg=3, rot=(0, 0, radians(s * -16))); box(c, f'f{s}', (s * .47 - s * .018, -.067, .18), (.68, .012, .5), M[m], bevel=0, rot=(0, 0, radians(s * -16))); box(c, f'p{s}', (s * .47, .03, -.22), (.12, .08, .22), M['body2'], bevel=.01); box(c, f's{s}', (s * .47, 0, -.34), (.46, .3, .05), M['body2'], bevel=.015)
    pts = [(.05, .62), (-.2, .02), (-.03, .02), (-.1, -.5), (.2, .12), (.03, .12), (.16, .62)]; plate(c, 'ec', pts, .12, mat('o_ec', '#ffc93a', .3, .1, emit=.5, emit_color='#ffae1a'), y=-.3, bevel=.015, seg=2)
def o_jour(c, M):
    box(c, 'c', (0, 0, -.06), (1.26, .24, 1.2), M['mug'], bevel=.07, seg=4); box(c, 't', (0, -.01, .42), (1.28, .26, .3), M['redm'], bevel=.06, seg=4)
    for s in (-1, 1): tube(c, f'a{s}', [(s * .34, -.16, .44), (s * .34, -.1, .72), (s * .34, .1, .72)], .045, M['light'])
    for i in range(12):
        x, z = -.42 + (i % 4) * .28, .1 - (i // 4) * .25; box(c, f'd{i}', (x, -.125, z), (.17, .015, .15), M['amber' if i == 6 else 'pot'], bevel=0)
def o_couronne(c, M):
    n = 5; bm = bmesh.new(); k = n * 8; rows = [[bm.verts.new((r * cos(i * 2 * pi / k), r * .8 * sin(i * 2 * pi / k), z + (.36 * abs(((i / 8) % 1) * 2 - 1) if top else 0))) for i in range(k)] for r, z, top in ((.6, -.45, 0), (.74, .12, 1), (.68, .12, 1), (.54, -.45, 0))]
    for a, b in zip(rows, rows[1:] + rows[:1]):
        for i in range(k): bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); room.bm_to_obj(bm, 'k', c, M['gold']); 
    for i in range(n): a = i * 2 * pi / n; ellipsoid(c, f'p{i}', (.71 * cos(a), .57 * sin(a), .53), .07, M['pink']); a += pi / 5; ellipsoid(c, f'j{i}', (.63 * cos(a), .51 * sin(a), -.24), .075, M['cyan'])


OBJ = dict(key=o_key, terminal=o_term, note=o_note, spark=o_star, target=o_target, shield=o_shield, badge=o_badge, palette=o_palette, contract=o_contract, link=o_link, lock=o_lock, flame=o_flame, medal=o_medal, gem=o_gem, keycap=o_keycap, flag=o_flag, mystere=o_mystere, defi=o_defi, jour=o_jour, prestige=o_couronne)
ALL = {**{f'rk_{n}': grade(n) for n in GRADES}, **{'ob_' + k: v for k, v in OBJ.items()}}


def go(name, samples):
    rk = name.startswith('rk_'); w = 176 if rk else 128; sc, c, M = stage(samples, w * 2, w * 2, (2.3 if name == 'rk_11' else 2.1 if GRADES[int(name[3:])][2] else 1.72) if rk else 2.05, target=(0, 0, .14 if name == 'rk_11' else .05 if rk else 0), az=-20 if rk else -24, el=12 if rk else 20, k=1.05)
    raw = os.path.join(HERE, 'work', name + '.png'); ALL[name](c, M); sc.render.filepath = raw; bpy.ops.render.render(write_still=True); save(bloom(Image.open(raw).convert('RGBA'), strength=.5), name, w, w, 78)


if __name__ == '__main__':
    a = sys.argv[1:]; s = int(a[a.index('--samples') + 1]) if '--samples' in a else 96
    for n in [x for x in a if x in ALL] or list(ALL): go(n, s)
