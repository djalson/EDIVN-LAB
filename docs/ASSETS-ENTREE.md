# Assets de l'écran d'entrée 3D

Les calques de l'écran d'entrée (et le recadrage du bandeau d'accueil) viennent de `assets/entry/` : `manifest.json` + des `*.webp` (contrat : `bg`, `desk`, `fg`, et pour l'avatar soit les calques d'origine `avatar_body`, `avatar_head`, `avatar_arm_0..3`, soit les variantes du dossier `av/`). Crédits des modèles 3D : `docs/CREDITS.md`.

## Variantes d'avatar et robe du chat (identité)

L'avatar est **hybride** : le corps, le sweat, la chaise et la pièce sont ceux de `tools/blender/` (procéduraux) ; la tête, les cheveux et la main droite viennent du pack gratuit « Universal Base Characters [Standard] » de Quaternius (CC0, voir `docs/CREDITS.md`). Le chat endormi vient du pack « Animal Pack Vol.2 » du même auteur (CC0).

Quand le manifeste porte `looks` (sweat, teint, cheveux, robe du chat, look par défaut) et `av_boxes` (boîtes de rognage `body`, `head`, `arm`, `cat`, communes à toutes les variantes), `assets/entry/av/` contient 372 fichiers :

| fichiers | nombre | contenu |
|---|---|---|
| `body_<sweat>.webp` | 10 | corps, sweat, chaise (avec la capuche du dos) |
| `head_<cheveux>_<teint>.webp` | 155 | tête, cheveux, casque ; 31 coiffures-couleurs × 5 teints |
| `arm_<sweat>_<teint>_<i>.webp` | 200 | avant-bras et main droits, 4 poses de frappe (i = 0..3) |
| `cat_<robe>.webp` | 7 | le chat endormi sur le bureau, une image par robe |

Dix sweats, dans l'ordre du sélecteur : `rouge` Rouge, `ambre` Orange, `jaune` Jaune, `vert` Vert, `bleu` Bleu, `violet` Violet, `rose` Rose, `noir` Noir, `creme` Lavande (défaut ; le sweat clair rendu sous la lumière violette de la scène paraît lavande, d'où le libellé), `gris` Gris ; l'ancien `turquoise` est retiré (un look enregistré qui le porte retombe sur le défaut). Le sélecteur les range en deux rangées de cinq. Les calques d'avatar de base ne sont alors pas copiés ni embarqués : le look par défaut est la variante correspondante (aucun doublon).

Coiffures : 7 styles (`court`, `boucle`, `long`, `queue`, `chignon`, `carre`, `rase`), 31 entrées dans `looks.hair` (5 couleurs par style, `rase` sans couleur) ; `looks.hair_styles` [{id,label}] donne l'ordre et les libellés du sélecteur, `looks.hair_colors` [{id,label,hex}] les couleurs (le front retombe sur les identifiants `style-couleur` s'ils manquent). Libellés neutres, sans mention de genre (le test d'interface le vérifie). Court, Bouclé et Rasé partent de coiffures courtes du pack ; Long (mèches ondulées), Queue de cheval (queue haute, nuque dégagée), Carré (court, arrondi sur la nuque) et Chignon sont des retouches des maillages du pack faites dans `tools/blender/hybride/hybrid.py`.

Robe du chat : `looks.cat` [{id,label,hex}] (sept robes : `noir`, `blanc`, `roux`, `gris` (défaut), `tigre`, `calico` « Tricolore », `siamois`), `looks.default.cat`, `av_files.cat`. La robe est facultative dans le look enregistré : un look sans `cat` (stocké avant cette fonction) reçoit la robe par défaut. Le calque du chat est posé dans le groupe du bureau (même parallaxe que lui) ; son ombre portée sur le bureau est cuite dans `desk.webp`.

Boîtes (trame 1920x1080, lues dans le manifeste, jamais en dur dans le code) : `av_boxes.body` = {289, 547, 475, 533}, `av_boxes.head` = {434, 422, 179, 146} (pivot de rotation `avatar.head.pivot` = [505.6, 580]), `av_boxes.arm` = {648, 682, 78, 74}, `av_boxes.cat` = {1728, 560, 155, 151}. La boîte de la tête est celle de l'image décodée (le test d'interface compare les deux).

Pas d'ombre portée de la coiffure sur la capuche : l'avatar hybride n'en a pas besoin, le manifeste ne porte plus `av_hairback` et ni le build ni le front ne gèrent de calque `hairback_*` (le test d'interface vérifie qu'il n'y en a aucun).

Le build échoue explicitement si un fichier annoncé par `looks` manque, ou si le total des WebP dépasse 2,0 Mo (1,6 Mo sans variantes). État actuel : 1 162 Kio de WebP (3 calques communs environ 200 Kio, 372 variantes encodées en qualité 72, sans différence visible par rapport à la qualité 80 : écart moyen 1/255 sur une capture 1920×1080), soit environ 1,5 Mo une fois embarqués en base64. La qualité se règle par la variable `AV_Q` de `render_hybrid.py post`. Les variantes sont embarquées en data: URI dans `UI.ENTRY.av` et décodées à la demande (`Image.decode()`) quand l'utilisateur les choisit ; seuls le look affiché et le chat sont décodés au démarrage (10 images : 3 calques communs, corps, tête, 4 avant-bras, chat).
Remplacer les assets : `sh tools/sync-entry-assets.sh /chemin/vers/out_v6` (copie `manifest.json`, `bg/desk/fg` et `av/`, compare les calques de base au look par défaut, reconstruit, affiche le poids). La production des images est décrite dans `tools/blender/README.md` et `tools/blender/hybride/LISEZ-MOI.md`.

## Sélecteur d'apparence (src/ui/87-entry.js, src/css/34-entry.css)

- **Cheveux** : deux groupes radio, la coiffure (vignettes avec pictogramme SVG tracé dans `HAIR_ICON`, une forme par style) et la couleur (désactivée pour « Rasé »). Les flèches du clavier parcourent les coiffures ; les libellés sont aussi en `aria-label` et en infobulle. Une seule rangée de 7 vignettes sur la carte (grille à 7 colonnes), grille de 4 colonnes en portrait (mobile), vignettes sans libellé visible en paysage bas (la carte doit rester au-dessus de la tête de l'avatar).
- **Chat** : une pastille par robe (`title` et `aria-label` = nom de la robe), dernière ligne du panneau, sous « Couleur » ; le nom de la robe choisie est affiché à droite des pastilles. En paysage bas (`.en-short`), les pastilles du panneau sont un peu plus petites pour que la carte ne couvre pas la tête. L'accroche de la carte est masquée quand le panneau est ouvert sur un écran peu haut (≤ 820 px), pour que la carte reste au-dessus de la tête.
- `E.decodedCount()` expose le nombre de calques décodés (test du chargement à la demande).

## Parcours (src/ui/87-entry.js)

- Première visite (aucune clé `look`) : écran « Commencer » (pseudo, « Jouer », « Personnaliser », « Passer »), puis cinématique complète (~5 s).
- Visites suivantes : cinématique raccourcie (~2,5 s) avec le look et le pseudo enregistrés. Une seule fois par session de navigation (`sessionStorage`). Mouvement réduit : première visite = « Commencer » puis fondu direct vers l'accueil ; visiteur connu = accueil direct.
- « Passer » (bouton toujours visible, aussi Échap, ou clic pendant la cinématique) : accueil sans cinématique ; à la première visite, le look par défaut et le pseudo sont mémorisés.
- Le pseudo est écrit dans le profil du jeu (`Game.profile().name`), le look dans le stockage du jeu (clé `look` : `{hoodie, skin, hair, cat}`, identifiants inconnus ramenés au défaut, `cat` absent = robe par défaut). « Changer d'avatar » (accueil) rouvre le sélecteur (`UI.entry.show(app, {edit:true})`).
- Cinématique : le conteneur de trame est translaté et mis à l'échelle pour que le quadrilatère de l'écran principal couvre la fenêtre ; chaque calque reçoit en plus Z^(k-1), avec k tiré de sa profondeur (les proches grandissent plus vite). La page de l'écran (« Session de <pseudo> », barre de progression) grossit avec lui ; l'accueil, construit dessous, apparaît en fondu à la fin. Chronologie dans `TL_FULL` / `TL_SHORT`.
- Ignoré avec `#legacy`, `#sans-entree` et par un navigateur piloté (`navigator.webdriver`, donc les tests) ; `#entree` le force.

## Décor enrichi, accueil et icônes

- `window` (manifeste) : les quatre coins de la fenêtre en pixels de la trame ; la pluie de l'entrée s'y découpe. `leds[]` avec `room:1` : voyants ajoutés par `render_room.py`.
- Bandeau d'accueil : le titre est posé sur l'écran `main`, le chat mascotte sur le haut de l'écran `side`.
- Carte d'entrée : sur grand écran (au moins 1000×640, hors personnalisation), elle se pose sous l'écran principal (`.en-dock`), sinon elle reste à sa place d'origine.
- `assets/ui/*.webp` : images 3D du reste du jeu, embarquées dans `UI.ART` par `build.js` (900 Kio au plus en tout, sinon la construction échoue). Préfixes :
  - `node_<type>` : équipements de la carte (`icons.py`) ;
  - `site_<id>`, `lv_<n>`, `md_<mode>`, `cup_<rang>` : maquettes des sites, niveaux, modes de jeu et coupes (`sites.py`) ;
  - `ch_<id>` : maquette de chaque chapitre, même identifiant que dans `src/content/31-chapters.js` (`dioramas.py`) ; `tests/ui/ecrans.js` échoue s'il en manque une ;
  - `rk_1` à `rk_11` : insignes de grade ; `ob_<objet>` : objets des récompenses, des succès et de l'arbre de compétences (`objets.py`).
- Panneau de l'avatar : à droite de la scène sur grand écran, pour laisser l'avatar visible pendant les essais.
- Graphismes légers (`html.gfx-light`) : scène immobile, ni pluie ni poussières, pas de cinématique.

## Divers

Champs optionnels du manifeste lus par le front : `leds[].layer` (`bg` ou `desk`, sinon déduit de la boîte du bureau), `cats.c1` / `cats.c2` (`{x,y}` en pixels de la trame : zones des deux chats cachés du bandeau d'accueil, sans rapport avec le chat endormi de l'entrée).
La page de l'écran principal est dessinée dans un repère virtuel de 640x360, plaquée par matrix3d. Mobile portrait (cadrage serré : haut de la tête = `av_boxes.head.y`) : recadrage calculé dans `87-entry.js` (constantes `MOB_W`, `MOB_X`), carte en bas sur un voile, cadrage serré sur l'avatar pendant la personnalisation ; paysage bas : avatar à gauche, carte à droite. Les `crops.mobile` et `crops.banner` du manifeste ne sont pas utilisés : le recadrage du bandeau d'accueil est calculé d'après l'écran principal (`E.bannerCrop`) et montre le look choisi.
