# Assets de l'écran d'entrée 3D

Les calques de l'écran d'entrée (et le recadrage du bandeau d'accueil) viennent de `assets/entry/` : `manifest.json` + des `*.webp` (contrat : `bg`, `desk`, `fg`, et pour l'avatar soit les calques d'origine `avatar_body`, `avatar_head`, `avatar_arm_0..3`, soit les variantes du dossier `av/`).

## Variantes d'avatar (identité)

Quand le manifeste porte `looks` (sweat, teint, cheveux, look par défaut) et `av_boxes` (boîtes de rognage `body`, `head`, `arm`, communes à toutes les variantes), `assets/entry/av/` contient :
`body_<sweat>.webp`, `head_<cheveux>_<teint>.webp`, `arm_<sweat>_<teint>_<i>.webp` (i = 0..3). Dix sweats (V5), dans l'ordre du sélecteur : `rouge` Rouge, `ambre` Orange, `jaune` Jaune, `vert` Vert, `bleu` Bleu, `violet` Violet, `rose` Rose, `noir` Noir, `creme` Blanc (défaut), `gris` Gris ; l'ancien `turquoise` est retiré (un look enregistré qui le porte retombe sur le défaut). Le sélecteur les range en deux rangées de cinq. Les calques d'avatar de base ne sont alors pas copiés ni embarqués : le look par défaut est la variante correspondante (aucun doublon).
Coiffures (v4) : 7 styles (`court`, `boucle`, `long`, `queue`, `chignon`, `carre`, `rase`), 31 entrées dans `looks.hair` (5 couleurs par style, `rase` sans couleur) ; `looks.hair_styles` [{id,label}] donne l'ordre et les libellés du sélecteur, `looks.hair_colors` [{id,label,hex}] les couleurs (le front retombe sur les identifiants `style-couleur` s'ils manquent). Libellés neutres, sans mention de genre (le test d'interface le vérifie).
Boîtes (trame 1920x1080) : `av_boxes.head` = {x:360, y:387, w:231, h:320} (pivot de rotation `avatar.head.pivot` = [505.6, 580], inchangé), `av_boxes.hairback` = {x:366, y:538, w:189, h:240}.
Ombre portée de la coiffure sur la capuche : `av_hairback` {long, queue, carre → `av/hairback_<style>.webp`}, seulement pour les styles qui en ont une. Le build l'embarque sous le nom `hairback_<style>` (284 variantes au total : 6 corps + 120 avant-bras + 155 têtes + 3 ombres). Dans la scène, le calque est placé entre le corps et la tête, dans le groupe de respiration du corps (il suit la respiration, jamais la rotation de la tête) ; le bandeau d'accueil le dessine dans le même ordre. Il n'est décodé qu'avec le look qui l'utilise.
Le build échoue explicitement si un fichier annoncé par `looks` ou `av_hairback` manque, ou si le total des WebP dépasse 2,0 Mo (1,6 Mo sans variantes ; v4 : ≈ 1,07 Mo). Les variantes sont embarquées en data: URI dans `UI.ENTRY.av` et décodées à la demande (`Image.decode()`) quand l'utilisateur les choisit ; seul le look affiché est décodé au démarrage.
Remplacer les assets : `sh tools/sync-entry-assets.sh /chemin/vers/out_v4` (copie `manifest.json`, `bg/desk/fg` et `av/`, compare les calques de base au look par défaut, reconstruit, affiche le poids). Variantes factices pour développer : `/home/user/blend/make_placeholder_v3.py` → `out_v3_placeholder/`.

## Sélecteur « Cheveux » (src/ui/87-entry.js, src/css/34-entry.css)

Deux groupes radio : la coiffure (vignettes avec pictogramme SVG tracé dans `HAIR_ICON`, une forme par style) et la couleur (désactivée pour « Rasé »). Les flèches du clavier parcourent les coiffures ; les libellés sont aussi en `aria-label` et en infobulle. Pour tenir sans défilement : une seule rangée de 7 vignettes sur la carte large (bureau), grille de 4 colonnes en portrait (mobile), vignettes sans libellé visible en paysage bas (la carte doit rester au-dessus de la tête de l'avatar). `E.decodedCount()` expose le nombre de calques décodés (test du chargement à la demande).

## Parcours (src/ui/87-entry.js)

- Première visite (aucune clé `look`) : écran « Commencer » (pseudo, « Jouer », « Personnaliser », « Passer »), puis cinématique complète (~5 s).
- Visites suivantes : cinématique raccourcie (~2,5 s) avec le look et le pseudo enregistrés. Une seule fois par session de navigation (`sessionStorage`). Mouvement réduit : première visite = « Commencer » puis fondu direct vers l'accueil ; visiteur connu = accueil direct.
- « Passer » (bouton toujours visible, aussi Échap, ou clic pendant la cinématique) : accueil sans cinématique ; à la première visite, le look par défaut et le pseudo sont mémorisés.
- Le pseudo est écrit dans le profil du jeu (`Game.profile().name`), le look dans le stockage du jeu (clé `look` : `{hoodie, skin, hair}`, identifiants inconnus ramenés au défaut). « Changer d'avatar » (accueil) rouvre le sélecteur (`UI.entry.show(app, {edit:true})`).
- Cinématique : le conteneur de trame est translaté et mis à l'échelle pour que le quadrilatère de l'écran principal couvre la fenêtre ; chaque calque reçoit en plus Z^(k-1), avec k tiré de sa profondeur (les proches grandissent plus vite). La page de l'écran (« Session de <pseudo> », barre de progression) grossit avec lui ; l'accueil, construit dessous, apparaît en fondu à la fin. Chronologie dans `TL_FULL` / `TL_SHORT`.
- Ignoré avec `#legacy`, `#sans-entree` et par un navigateur piloté (`navigator.webdriver`, donc les tests) ; `#entree` le force.

## Divers

Champs optionnels du manifeste lus par le front : `leds[].layer` (`bg` ou `desk`, sinon déduit de la boîte du bureau), `cats.c1` / `cats.c2` (`{x,y}` en pixels de la trame : zones des deux chats cachés du bandeau).
La page de l'écran principal est dessinée dans un repère virtuel de 640x360, plaquée par matrix3d. Mobile portrait (cadrage serré : haut de la tête = `av_boxes.head.y`, repli sur la boîte v4 si le manifeste n'en a pas) : recadrage calculé dans `87-entry.js` (constantes `MOB_W`, `MOB_X`), carte en bas sur un voile, cadrage serré sur l'avatar pendant la personnalisation ; paysage bas : avatar à gauche, carte à droite. Les `crops.mobile` et `crops.banner` du manifeste ne sont pas utilisés : le recadrage du bandeau d'accueil est calculé d'après l'écran principal (`E.bannerCrop`) et montre le look choisi.
