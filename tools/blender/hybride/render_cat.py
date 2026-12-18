"""Calques du chat et du bureau (le chat endormi du pack Quaternius, posé par catq.py).

  CATQ_BLEND=<.../Cat.blend> python render_cat.py desk               -> work/desk_new.webp   (bureau ; le chat n'y laisse que son ombre)
  CATQ_BLEND=<.../Cat.blend> python render_cat.py coat tigre         -> work/cat/tigre.png   (le chat seul, fond transparent, une robe)
  CATQ_BLEND=... python render_cat.py all                            -> le bureau puis les sept robes (processus séparés)
`render_hybrid.py post` rogne les sept robes sur une boîte commune et les écrit dans out_v6/av/cat_<robe>.webp.
La scène (pièce, lumières, chat) est reconstruite à chaque appel ; la robe vient de la variable d'environnement CAT_COAT (voir catcoats.py)."""
import sys, os, json, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
BOX = (1600, 560, 1920, 780)                      # zone du chat dans la trame 1920x1080 ; doit rester égale à CAT_ORIGIN de render_hybrid.py
WORK = os.path.join(HERE, 'work')

def main(argv):
    mode = argv[0] if argv else 'all'
    if mode == 'all':
        import catcoats
        env = dict(os.environ)
        subprocess.check_call([sys.executable, __file__, 'desk'], env=dict(env, CAT_SHADOW_ONLY='1'))
        for cid, _, _ in catcoats.COATS: subprocess.check_call([sys.executable, __file__, 'coat', cid], env=dict(env, CAT_SHADOW_ONLY='0'))
        return
    if mode == 'coat': os.environ['CAT_COAT'] = argv[1]
    import bpy
    from PIL import Image
    import render_hybrid as RH
    A = dict(res=1920, samples=int(os.environ.get('CAT_SAMPLES', 160 if mode == 'coat' else 112)), fill=1.0)
    T = RH.Scn(A); S = T.S; sc = T.sc
    T.set_look(dict(RH.AVT.DEFAULT_LOOK)); S.configure('desk', 0)
    os.makedirs(os.path.join(WORK, 'cat'), exist_ok=True)
    if mode == 'desk':        # le bureau (le chat est invisible pour la caméra mais projette son ombre : variable CAT_SHADOW_ONLY=1)
        man = json.load(open(os.path.join(RH.BASE, 'manifest.json')))
        d_ = [l for l in man['layers'] if l['id'] == 'desk'][0]; box = (d_['x'], d_['y'], d_['x'] + d_['w'], d_['y'] + d_['h'])
        S.set_border(box); sc.render.use_crop_to_border = True; sc.render.film_transparent = True
        raw = os.path.join(WORK, 'desk_raw.png'); RH.RV.render_to(sc, raw)
        Image.open(raw).convert('RGBA').save(os.path.join(WORK, 'desk_new.webp'), 'WEBP', quality=80, alpha_quality=90, method=6, exact=False)
    else:                     # le chat seul : tout le reste de la scène en « holdout » (il occulte, mais n'est pas rendu)
        for ob in bpy.data.objects:
            if ob.type in ('MESH', 'CURVE', 'SURFACE', 'META', 'FONT') and not ob.name.startswith('cat_'): ob.is_holdout = True
        S.set_border(BOX); sc.render.use_crop_to_border = True; sc.render.film_transparent = True
        RH.RV.render_to(sc, os.path.join(WORK, 'cat', argv[1] + '.png'))

if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[a.index('--') + 1:] if '--' in a else a)
