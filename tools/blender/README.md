# Scène 3D de l'écran d'entrée (Blender)

Les calques de `assets/entry/` sont rendus par ces scripts (Blender 5.3 en module Python `bpy`, Cycles CPU).

```
python -m venv venv && . venv/bin/activate && pip install bpy pillow numpy
python render_layers.py all --res 1920 --samples 96 --tag final --outdir ./out
sh ../sync-entry-assets.sh ./out        # copie dans assets/entry/ puis reconstruit
```

- `common.py` : caméra, palette, projection des points en pixels (source de vérité).
- `room.py` : pièce, bureau, écrans, baies, objets. `avatar.py` : l'avatar, en pièces mobiles.
- `render_layers.py` : rend un calque par groupe d'objets, rogne, convertit en WebP, écrit `manifest.json`.
- `SPEC.md` : contrat entre la scène et l'interface. Un rendu final en 1920×1080 demande environ 20 minutes sur 4 cœurs.
