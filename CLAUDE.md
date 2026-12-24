# EDIVN Lab

Simulateur de pannes d'infrastructure, jeu sérieux pour la formation TSSR. Livrable : **un seul fichier HTML autonome, hors ligne** (`dist/EDIVN-Lab.html`). Aucune dépendance d'exécution.

## Commandes

```
npm run build        # src/ → dist/EDIVN-Lab.html (échoue si une ressource externe s'y glisse ; minifie le JS si `npm install` a installé esbuild)
npm run test:fast    # palier rapide, à lancer après chaque modification
npm run test:quick   # batterie sans le « singe »
npm test             # batterie complète (≈ 1 h ; `node tests/all.js --jobs=2` ≈ 35 min) → docs/RAPPORT-TESTS.md
node tests/<nom>.js              # un test du moteur
node tests/ui/<nom>.js           # un test d'interface (Playwright + Chromium)
```

Les tests d'interface lisent `dist/` : **toujours reconstruire avant**.

## Architecture

- `src/engine` : moteur sans DOM (monde, réseau, pannes, jeu, progression, **campagne**, **fiche**). Testable sous Node.
- `src/content` : le monde, les 191 pannes (des données), les compétences, **les chapitres**.
- `src/emu` : terminaux (cmd, PowerShell, bash, IOS, pfSense).
- `src/ui`, `src/css` : interfaces.
- `assets/entry` + `tools/blender` : écran d'entrée 3D (images rendues sous Blender, embarquées par `build.js` ; scripts de rendu). Présentation seulement : il ne touche ni au moteur, ni aux pannes, ni au barème. Lire `docs/ASSETS-ENTREE.md`.
- Habillage commun : `src/css/43-da.css`, portée `.v3ui` (jamais les interfaces simulées), couleurs du thème uniquement. `assets/ui` : images 3D (carte, sites, chapitres, grades, objets ; scripts dans `tools/blender`, liste dans `docs/ASSETS-ENTREE.md`). Un nouveau chapitre demande son image `ch_<id>.webp`.
- Écran étroit et tactile : `src/ui/05-device.js` pose `html.phone` et `html.touch` ; mise en page dans `src/css/44-phone.css`, saisie tactile des terminaux dans `src/ui/32-softkeys.js`. Un élément dessiné et cliquable passe par `UI.keyable` pour rester atteignable au clavier (`tests/ui/keyboard.js` le vérifie).
- Performance : pas de `backdrop-filter`, pas de flou ni d'ombre animée ; on n'anime que `transform` et `opacity`. Toute nouvelle animation décorative doit s'arrêter avec `html.gfx-light` (`src/ui/86-gfx.js`) et `prefers-reduced-motion`.
- `build.js` concatène tout, dans l'ordre alphabétique de chaque dossier.

Espace de noms unique `SIM`. Ajouter une panne = ajouter une donnée ; elle rejoint son chapitre toute seule (`docs/CAMPAGNE.md`).

## Règles

- Le monde simulé est la vérité : une sortie de commande est calculée depuis l'état, jamais écrite à l'avance.
- Un faux détail réaliste est pire qu'un détail absent : ce qui n'est pas confirmé va dans `docs/A-VERIFIER.md`.
- Rien de ce qui se gagne (XP, arbre) ne change la note d'un ticket.
- La campagne ne modifie jamais le monde : elle filtre la carte et le tirage. Le bac à sable reste le jeu d'origine.
- Les tests antérieurs à la campagne tournent avec `#legacy` dans l'adresse.
- L'écran d'entrée 3D reste hors ligne et sans ressource externe (garde-fou de `build.js`, 2,0 Mo de WebP au plus) ; les modèles 3D libres (Quaternius, CC0) sont cités dans `docs/CREDITS.md` et ne sont pas versionnés. `tests/ui/entry.js` lit `dist/`.

## À lire

`docs/CAMPAGNE.md` (V3), `docs/CHANTIERS.md` (chapitres de sécurisation : mise en place + pannes), `docs/PROGRESSION.md` (XP, arbre), `docs/LIMITES.md`, `docs/FORMAT-SCENARIO.md`, `docs/ASSETS-ENTREE.md` (écran d'entrée), `docs/CREDITS.md`.
