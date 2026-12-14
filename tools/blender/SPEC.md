# EDIVN Lab, écran d'entrée 3D : contrat entre les trois chantiers

But : un écran d'entrée « bureau de l'administrateur la nuit » en 3D rendue sous Blender (bpy 5.3, Cycles CPU, headless), avec un avatar humanoïde, livré dans le jeu sous forme de calques WebP intégrés en base64 dans UN SEUL fichier HTML hors ligne (CSP : img-src data: blob: uniquement, aucune ressource externe). Parallaxe souris par calques, avatar animé par pièces (respiration, tête, avant-bras), écrans = vrai HTML projeté en perspective (CSS matrix3d) sur les quadrilatères exportés.

Environnement : `. /home/user/blenv/bin/activate` (python 3.13 + bpy + pillow + numpy). 4 cœurs, pas de GPU : Cycles CPU, 64 à 128 échantillons + OpenImageDenoise. Ne jamais lancer plus d'un rendu Cycles à la fois par agent (les 3 agents se partagent 4 cœurs : utilise `scene.cycles.use_auto_tile`, 1920x1080 max, et préfère des rendus d'essai à 960x540 / 48 échantillons).

## Monde (mètres, Z haut, caméra vers +Y) — voir `/home/user/blend/common.py` (source de vérité de la caméra, ne pas la modifier)
- Sol z=0. Mur du fond y=1.45. Mur gauche x=-3.2, mur droit x=3.4, plafond z=2.9 (pièce sombre, tons violet nuit #0c0820 / #161030).
- Bureau le long du mur du fond : plateau z=0.74, x de -1.1 à 2.6, y de 0.55 à 1.35, épaisseur 0.04.
- Écran principal : centre (0.95, 1.0, 1.22), dalle 16:9 de 1.0 m de large, quasi frontal (rotation Z de -6° vers l'avatar). Le plan « dalle » s'appelle `SCREEN_MAIN` (un plan à 4 sommets, matériau sombre légèrement émissif violet). Écran secondaire à droite `SCREEN_SIDE` (centre (2.05, 1.05, 1.12), 0.55 x 0.45 m, légèrement tourné vers le centre), affichera des courbes (dessinées en HTML).
- Alcôve vitrée avec 2 baies serveurs dans le mur du fond à gauche (x de -2.9 à -1.5), LED émissives cyan/violet/ambre, le tout baigné de lumière violette ; derrière l'avatar.
- Switch réseau posé sur le bureau (x≈0.1, y≈0.85), 4 câbles colorés (violet, cyan, rose, ambre) qui montent vers l'alcôve en suivant le mur. Clavier devant l'écran principal, souris, tasse fumante (vapeur gérée en HTML/CSS par le front, pas en 3D), lampe de bureau ambre à droite avec cône de lumière, post-it collés (SANS texte), un petit chat stylisé endormi sur le bureau (volumes simples, oreilles pointues, lueur cyan en liseré), plante ou câbles en avant-plan.
- Avatar (technicien·ne, aucune identité réelle, silhouette neutre) assis·e sur une chaise de bureau, en vue 3/4 arrière-gauche : tourné·e vers l'écran principal (rotation Z de la chaise ≈ +32° autour de +Y), centre d'assise ≈ (-0.55, 0.30, 0). Sweat à capuche (capuche baissée), casque audio, cheveux courts, mains sur le clavier / souris. Style : low-poly lissé « stylisé », volumes simples et propres, PAS de réalisme de peau, pas de visage détaillé (on le voit surtout de dos et de profil perdu). Proportions humaines réalistes (assis·e : yeux ≈ 1.18 m du sol, épaules ≈ 1.05 m). Matériaux mats, liseré lumineux cyan et violet par lumières d'appoint (rim lights), pas par émission.
- Ambiance : très sombre, lumière principale = halo de l'écran (area light violet/bleuté), rim violet derrière-gauche, fill cyan à droite, lampe ambre locale, LED des baies. Contraste fort mais l'avatar et le bureau restent lisibles. Palette : voir `PALETTE` dans common.py.

## Calques (sortie dans `/home/user/blend/out/`, WebP, mêmes coordonnées 1920x1080 que la caméra)
Rendus avec les collections « autres » en `holdout` (View Layer > collection.holdout = True) afin que l'éclairage indirect reste cohérent mais que chaque calque ne contienne que ses objets, avec bon alpha et bonne occlusion. Chaque PNG est rogné à la boîte englobante non transparente, puis converti en WebP (q≈80, alpha q≈90 ; `Image.save(..., 'WEBP', quality=80, method=6)`). Ajouter un léger bruit/dither de 1 niveau avant compression sur les dégradés sombres du fond pour éviter le banding.
| id | fichier | contenu | depth (facteur de parallaxe) |
|---|---|---|---|
| bg | bg.webp | mur, plafond, sol, alcôve + baies + câbles muraux (opaque, plein cadre) | 0.15 |
| desk | desk.webp | bureau, écrans (dalles sombres), switch, clavier, souris, tasse, lampe, post-it, chat | 0.45 |
| avatar_body | avatar_body.webp | chaise + torse + jambes + bras gauche + épaules (SANS tête, SANS avant-bras droit) | 0.55 |
| avatar_head | avatar_head.webp | tête + casque + capuche arrière, avec un bout de cou qui recouvre la jonction | 0.55 |
| avatar_arm | avatar_arm_0.webp … avatar_arm_3.webp | avant-bras + main droits sur le clavier, 4 poses de frappe (écart de quelques px) | 0.55 |
| fg | fg.webp | éléments d'avant-plan flous (câbles, plante) avec alpha, profondeur de champ | 1.1 |
Si l'avatar a besoin d'une pose « tête tournée vers la caméra », la livrer en bonus : `avatar_head_look.webp`.
Trou derrière les pièces mobiles : le calque `avatar_body` doit être rendu avec la tête et l'avant-bras droit absents ET le calque `desk`/`bg` ne doit pas montrer de trou visible quand la tête bouge de ±3° ou l'avant-bras de ±6 px (le corps sous la tête = cou/col de capuche rendu dans body).

## manifest.json (écrit par `render_layers.py`)
```json
{ "frame": {"w":1920,"h":1080},
  "layers": [ {"id":"bg","file":"bg.webp","x":0,"y":0,"w":1920,"h":1080,"depth":0.15}, ... ],
  "avatar": { "head": {"layer":"avatar_head","pivot":[px,py],"rot_deg":3.0,"period_s":7},
              "arm":  {"frames":["avatar_arm_0.webp",...],"x":..,"y":..,"w":..,"h":..,"fps":6},
              "breathe": {"layers":["avatar_body","avatar_head"],"pivot":[px,py],"scale":0.006,"period_s":4.5} },
  "screens": [ {"id":"main","quad":[[x,y],[x,y],[x,y],[x,y]],"aspect":[16,9]}, {"id":"side","quad":[...],"aspect":[4,3]} ],
  "leds": [ {"x":px,"y":py,"color":"#22d3ee","period_s":1.8,"phase":0.3,"r":2.5} ],
  "steam": {"x":px,"y":py},
  "crops": { "mobile": {"x":..,"y":..,"w":..,"h":..}, "banner": {"x":..,"y":..,"w":..,"h":..} } }
```
`crops.mobile` = zone portrait (ratio ≈ 9:16, plutôt 3:4 acceptable) montrant l'écran principal et l'avatar ; `crops.banner` = bandeau large (ratio ≈ 5:1) montrant l'avatar devant l'écran, utilisé comme en-tête de l'accueil du jeu. Les quadrilatères d'écran sont ordonnés HG, HD, BD, BG, en pixels de la trame 1920x1080 (`common.quad_px`).

## Budget de poids
Total des WebP ≤ 1,3 Mo (avant base64). Si dépassé : réduire la résolution des calques lointains (bg en 1600x900 mis à l'échelle côté navigateur) et la qualité, jamais le nombre de calques d'avatar. Tout nom de fichier/texte visible en français sobre ; AUCUN texte dans les rendus 3D (post-it vides, écrans vides).

## Répartition
- Agent « scène » : `room.py` (`build_room(scene)`: murs, bureau, alcôve, baies, switch, câbles, clavier, souris, tasse, lampe, post-it, chat, écrans, avant-plan, éclairage d'ambiance), `render_layers.py` (assemble room + avatar, rend tous les calques, rogne, convertit, écrit manifest.json). Livre aussi `preview_full.png` (rendu complet 1920x1080 de contrôle).
- Agent « avatar » : `avatar.py` exposant `build_avatar(scene)` → dict de collections `{'body':coll,'head':coll,'arm_frames':[coll0..coll3]}` (les 4 poses de l'avant-bras droit sont 4 collections, une seule visible à la fois), plus un script de test `test_avatar.py` qui rend l'avatar seul dans un décor minimal (bureau + clavier + écran gris) à 960x540 pour itérer. Ne touche PAS à `room.py`.
- Agent « front » : travaille UNIQUEMENT dans le dépôt `/home/user/edivn-lab` (branche `refonte-accueil-3d`), avec des calques factices conformes au manifeste tant que les vrais rendus ne sont pas là.
