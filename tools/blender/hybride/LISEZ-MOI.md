# Avatar hybride et chat (packs Quaternius, CC0)

Le corps, le sweat, la chaise et la pièce restent ceux de `tools/blender/` (procéduraux). Viennent de packs gratuits sous licence CC0 :

- la tête, les cheveux et la main droite : « Universal Base Characters [Standard] » (https://quaternius.itch.io/universal-base-characters) ;
- le chat : « Animal Pack Vol. 2 » (https://opengameart.org/content/animated-animales-low-poly), fichier `Blends/Cat.blend`.

Aucun des deux packs n'est dans le dépôt (voir `docs/CREDITS.md`). Il faut les télécharger et les extraire, puis donner leur emplacement par deux variables d'environnement :

```
export UBC_DIR="/chemin/Universal Base Characters[Standard]"
export CATQ_BLEND="/chemin/Animal Pack Vol.2 by @Quaternius/Blends/Cat.blend"
export EDIVN_ENTRY_BASE=/chemin/sortie        # facultatif, défaut : assets/entry du dépôt
```

Blender : module `bpy` (5.3) dans un venv avec pillow et numpy ; Cycles CPU, pas de GPU. Lancer les scripts depuis ce dossier.

## Scripts

- `hybrid.py` : une coiffure à la fois, rendu de contrôle (têtes et mains). Les coiffures Bouclé, Queue haute, Carré court, Chignon et Longue ondulée sont des retouches des maillages du pack.
- `meches.py` : les coiffures Long, Queue, Chignon et Carré, faites de mèches, en calque séparé (`meches.py`, puis `meches.py post` : écrit `av/cheveux_*.webp` et complète le manifeste). Elles remplacent celles de `hybrid.py`.
- `render_hybrid.py` : tous les calques de l'avatar (10 sweats, 7 coiffures × 5 teints, 4 positions d'avant-bras ; `render`, puis `post`) et rendu d'essai (`preview`). Sortie dans `out_v6/` (ou `EDIVN_ENTRY_BASE`).
- `proto.py` : import, pose assise et casque (exige `UBC_DIR`).
- `catq.py` : le chat du pack, posé par l'armature (colonne en arc, queue, pattes repliées, oreilles agrandies, yeux fermés, moustaches) ; exige `CATQ_BLEND`.
- `catcoats.py` : les sept robes procédurales (noir, blanc, roux, gris, tigré, tricolore, siamois).
- `render_bgdesk.py` : re-rend les calques `bg` et `desk` de la pièce (le câble de la tasse est dans `desk` : voir `room.build_cables_wall`).
- `render_cat.py` : rendu du chat. `desk` (calque du bureau, chat invisible à la caméra mais son ombre gardée) ou `coat <id>` ou `all` (sept robes).
- `render_variants.py`, `render_hoodies_v5.py` : variantes de sweat et de teint.

Les scripts de `tools/blender/` (`avatar.py`, `common.py`, `room.py`, `render_layers.py`) sont trouvés automatiquement.

## Résultat

142 fichiers gardés dans `assets/entry/av/` : 10 corps, 55 têtes, 20 calques de cheveux, 50 avant-bras (la pose 0 seulement), 7 chats. `render_hybrid.py` en produit davantage : lancer `meches.py post`, puis retirer les têtes des quatre coiffures à mèches et les poses 1 à 3. Puis `tools/sync-entry-assets.sh <dossier>` et `npm run build`. Rendu complet ≈ 10 min (4 cœurs).
