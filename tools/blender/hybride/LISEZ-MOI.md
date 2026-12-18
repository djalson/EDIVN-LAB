# Avatar hybride (tête, cheveux, mains du pack Quaternius « Universal Base Characters », CC0)

Le corps, le sweat, la chaise et la pièce restent ceux de `tools/blender/` (procéduraux). Seuls la tête, les cheveux et la main droite viennent du pack
gratuit « Standard » (licence CC0, voir License_Standard.txt du pack). Le pack n'est PAS dans le dépôt : il faut le télécharger (quaternius.itch.io) et
l'extraire dans `/tmp/ubc_x/Universal Base Characters[Standard]/` (chemin codé dans `proto.py`, variable `D`).

- `hybrid.py` : une coiffure à la fois, rendu de contrôle (têtes et mains). Les coiffures Bouclé, Queue de cheval, Carré et Chignon sont des retouches des maillages du pack.
- `render_hybrid.py` : tous les calques (10 sweats, 31 coiffures, 5 teints, 4 positions d'avant-bras = 365 fichiers) ; `render`, puis `post` (écrit `out_v6/`).
- `proto.py` : import, pose assise et casque ; copie de `avatar.py`, `common.py`, `room.py`, `render_layers.py`, `render_variants.py` de `tools/blender/` nécessaire dans le même dossier.
- Puis : `tools/sync-entry-assets.sh <dossier>/out_v6`.
Rendu complet ≈ 10 min (4 cœurs, 48 échantillons).
