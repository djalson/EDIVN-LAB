"""Re-rend les calques de la pièce `bg` et `desk` (par exemple après un changement de décor) : python render_bgdesk.py [bg|desk|all]
Écrit work/bg_new.webp (opaque, dither d'un niveau, qualité 78 comme render_layers.post) et work/desk_new.webp (le chat ne projette que son ombre) ;
`render_hybrid.py post` les prend à la place des fichiers de la base. Les câbles posés sur le bureau (queue vers le switch, près de la tasse) sont dans la
collection `desk` (voir room.build_cables_wall) : ils bougent avec la tasse et le switch. Variables : UBC_DIR, CATQ_BLEND (voir LISEZ-MOI.md), EDIVN_ENTRY_BASE, SAMPLES."""
import sys, json, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
os.environ.setdefault('CAT_SHADOW_ONLY', '1')
import numpy as np
import render_hybrid as RH, bpy
from PIL import Image
what = sys.argv[1] if len(sys.argv) > 1 else 'all'
BASE = os.environ.get('EDIVN_ENTRY_BASE', os.path.join(HERE, '..', '..', '..', 'assets', 'entry'))
man = json.load(open(os.path.join(BASE, 'manifest.json')))
d_ = [l for l in man['layers'] if l['id'] == 'desk'][0]; box = (d_['x'], d_['y'], d_['x'] + d_['w'], d_['y'] + d_['h'])
W_ = os.path.join(HERE, 'work'); os.makedirs(W_, exist_ok=True)
A = dict(res=1920, samples=int(os.environ.get('SAMPLES', 128)), fill=1.0)
T = RH.Scn(A); S = T.S; sc = T.sc
T.set_look(dict(RH.AVT.DEFAULT_LOOK))
if what in ('bg', 'all'):
    S.configure('bg', 0); sc.render.use_border = False; sc.render.film_transparent = True
    RH.RV.render_to(sc, os.path.join(W_, 'bg_raw.png'))
    arr = np.asarray(Image.open(os.path.join(W_, 'bg_raw.png')).convert('RGBA')).astype(np.int16); arr[..., 3] = 255
    rng = np.random.default_rng(5); noise = rng.integers(-1, 2, size=arr.shape[:2])[..., None]
    arr[..., :3] = np.clip(arr[..., :3] + noise, 0, 255)
    Image.fromarray(arr.astype(np.uint8), 'RGBA').convert('RGB').save(os.path.join(W_, 'bg_new.webp'), 'WEBP', quality=78, alpha_quality=90, method=6, exact=False)
    print('bg', os.path.getsize(os.path.join(W_, 'bg_new.webp')))
if what in ('desk', 'all'):
    S.configure('desk', 0); S.set_border(box); sc.render.use_crop_to_border = True; sc.render.film_transparent = True
    RH.RV.render_to(sc, os.path.join(W_, 'desk_raw.png'))
    Image.open(os.path.join(W_, 'desk_raw.png')).convert('RGBA').save(os.path.join(W_, 'desk_new.webp'), 'WEBP', quality=80, alpha_quality=90, method=6, exact=False)
    print('desk', os.path.getsize(os.path.join(W_, 'desk_new.webp')))
