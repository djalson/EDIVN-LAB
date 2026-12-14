# Assets de l'écran d'entrée 3D

Les calques de l'écran d'entrée (et le recadrage du bandeau d'accueil) viennent de `assets/entry/` : `manifest.json` + des `*.webp` (contrat : `bg`, `desk`, `avatar_body`, `avatar_head`, `avatar_arm_0..3`, `fg`, option `avatar_head_look`).
Le build (`build.js`) les lit, vérifie que le dossier est complet (échec explicite sinon) et que les WebP pèsent au plus 1,6 Mo, puis les embarque en `data:` URI dans un module généré `SIM.ui.ENTRY` (rien n'est écrit dans `src/`). Dossier absent : l'entrée est simplement désactivée.
Remplacer les calques : `tools/sync-entry-assets.sh /chemin/vers/out` (copie `manifest.json` + `*.webp`, reconstruit, affiche le poids), puis `npm run build` et `node tests/ui/entry.js`.
Champs optionnels du manifeste lus par le front : `leds[].layer` (`bg` ou `desk`, sinon déduit de la boîte du bureau), `cats.c1` / `cats.c2` (`{x,y}` en pixels de la trame : zones des deux chats cachés du bandeau).
Écran d'entrée : affiché une fois par session de navigation ; ignoré avec `#legacy`, `#sans-entree` et par un navigateur piloté (`navigator.webdriver`, donc les tests) ; `#entree` le force.
Le texte projeté sur l'écran 3D n'est gardé que si son plus petit corps reste ≥ 11 px à l'écran ; sinon une carte plate prend le relais (mobile portrait : recadrage `crops.mobile` + carte).
