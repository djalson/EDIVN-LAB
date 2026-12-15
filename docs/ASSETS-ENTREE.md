# Assets de l'écran d'entrée 3D

Les calques de l'écran d'entrée (et le recadrage du bandeau d'accueil) viennent de `assets/entry/` : `manifest.json` + des `*.webp` (contrat : `bg`, `desk`, `fg`, et pour l'avatar soit les calques d'origine `avatar_body`, `avatar_head`, `avatar_arm_0..3`, soit les variantes du dossier `av/`).

## Variantes d'avatar (identité)

Quand le manifeste porte `looks` (sweat, teint, cheveux, look par défaut) et `av_boxes` (boîtes de rognage `body`, `head`, `arm`, communes à toutes les variantes), `assets/entry/av/` contient :
`body_<sweat>.webp`, `head_<cheveux>_<teint>.webp`, `arm_<sweat>_<teint>_<i>.webp` (i = 0..3). Les calques d'avatar de base ne sont alors pas copiés ni embarqués : le look par défaut est la variante correspondante (aucun doublon).
Le build échoue explicitement si un fichier annoncé par `looks` manque, ou si le total des WebP dépasse 2,0 Mo (1,6 Mo sans variantes). Les variantes sont embarquées en data: URI dans `UI.ENTRY.av` et décodées à la demande (`Image.decode()`) quand l'utilisateur les choisit ; seul le look affiché est décodé au démarrage.
Remplacer les assets : `sh tools/sync-entry-assets.sh /chemin/vers/out_v3` (copie `manifest.json`, `bg/desk/fg` et `av/`, compare les calques de base au look par défaut, reconstruit, affiche le poids). Variantes factices pour développer : `/home/user/blend/make_placeholder_v3.py` → `out_v3_placeholder/`.

## Parcours (src/ui/87-entry.js)

- Première visite (aucune clé `look`) : écran « Commencer » (pseudo, « Jouer », « Personnaliser », « Passer »), puis cinématique complète (~5 s).
- Visites suivantes : cinématique raccourcie (~2,5 s) avec le look et le pseudo enregistrés. Une seule fois par session de navigation (`sessionStorage`). Mouvement réduit : première visite = « Commencer » puis fondu direct vers l'accueil ; visiteur connu = accueil direct.
- « Passer » (bouton toujours visible, aussi Échap, ou clic pendant la cinématique) : accueil sans cinématique ; à la première visite, le look par défaut et le pseudo sont mémorisés.
- Le pseudo est écrit dans le profil du jeu (`Game.profile().name`), le look dans le stockage du jeu (clé `look` : `{hoodie, skin, hair}`, identifiants inconnus ramenés au défaut). « Changer d'avatar » (accueil) rouvre le sélecteur (`UI.entry.show(app, {edit:true})`).
- Cinématique : le conteneur de trame est translaté et mis à l'échelle pour que le quadrilatère de l'écran principal couvre la fenêtre ; chaque calque reçoit en plus Z^(k-1), avec k tiré de sa profondeur (les proches grandissent plus vite). La page de l'écran (« Session de <pseudo> », barre de progression) grossit avec lui ; l'accueil, construit dessous, apparaît en fondu à la fin. Chronologie dans `TL_FULL` / `TL_SHORT`.
- Ignoré avec `#legacy`, `#sans-entree` et par un navigateur piloté (`navigator.webdriver`, donc les tests) ; `#entree` le force.

## Divers

Champs optionnels du manifeste lus par le front : `leds[].layer` (`bg` ou `desk`, sinon déduit de la boîte du bureau), `cats.c1` / `cats.c2` (`{x,y}` en pixels de la trame : zones des deux chats cachés du bandeau).
La page de l'écran principal est dessinée dans un repère virtuel de 640x360, plaquée par matrix3d. Mobile portrait : recadrage calculé dans `87-entry.js` (constantes `MOB_W`, `MOB_X`), carte en bas sur un voile, cadrage serré sur l'avatar pendant la personnalisation ; paysage bas : avatar à gauche, carte à droite. Les `crops.mobile` et `crops.banner` du manifeste ne sont pas utilisés : le recadrage du bandeau d'accueil est calculé d'après l'écran principal (`E.bannerCrop`) et montre le look choisi.
