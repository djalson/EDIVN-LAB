# Crédits

## Modèles 3D de l'écran d'entrée

L'écran d'entrée (bureau d'administrateur la nuit, avatar, chat endormi) est rendu sous Blender puis livré en images WebP embarquées dans le fichier HTML. Deux packs de modèles de **Quaternius** y sont utilisés. Ils sont indiqués sous licence **CC0 1.0 Universal** (domaine public) : aucune attribution n'est exigée, elle est donnée ici par courtoisie et pour la traçabilité.

| Élément | Pack | Auteur | Licence | Source |
|---|---|---|---|---|
| Tête, main droite et cheveux courts (Court, Bouclé, Rasé) de l'avatar | « Universal Base Characters » (version gratuite « Standard ») | Quaternius | CC0 1.0 | https://quaternius.com/packs/universalbasecharacters.html |
| Chat endormi | « Animal Pack Vol.2 » (modèle `Cat`) | Quaternius | CC0 1.0 | https://opengameart.org/content/animated-animales-low-poly |

Ce qui a été modifié :

- **Avatar** : seuls la tête, des cheveux courts (`Hair_SimpleParted`, `Hair_Buzzed`) et la main droite du pack sont utilisés ; le corps du pack n'est pas rendu. Le corps, le sweat, la chaise et le casque sont modélisés dans ce dépôt. La coiffure Bouclé est une retouche des maillages du pack ; Long, Queue de cheval, Carré et Chignon sont modélisées dans ce dépôt (`tools/blender/hybride/meches.py`) ; les couleurs de cheveux et de peau sont des matériaux de ce dépôt.
- **Chat** : le maillage et l'armature du pack, posés en boule (échine enroulée, queue ramenée, tête rabattue), avec des oreilles agrandies, des moustaches et des paupières closes ajoutées, et sept robes procédurales (noir, blanc, roux, gris, tigré, tricolore, siamois) écrites dans ce dépôt.
- Les packs eux-mêmes ne sont **pas** redistribués dans ce dépôt (voir `tools/blender/hybride/LISEZ-MOI.md` pour les télécharger). Seules les images rendues (`assets/entry/`) en sont dérivées.

Vérification de la licence : pour « Universal Base Characters » (version Standard), la page officielle de Quaternius indique CC0. Pour « Animal Pack Vol.2 », la mention CC0 vient de la fiche OpenGameArt de l'auteur (page ci-dessus) et du catalogue de ses packs ; elle n'a pas pu être relue sur le fichier téléchargé. Avant toute redistribution du pack lui-même, relire la licence incluse dans son archive.

Le pack « Universal Base Characters » existe aussi en version payante (« Source ») : elle n'est pas utilisée.

Auteur des packs : Quaternius, https://quaternius.com (soutien : https://www.patreon.com/quaternius).

## Outils

- Rendu : Blender (moteur Cycles) piloté en Python (`bpy`), GPL.
- Encodage des images : WebP (Pillow).
- Les scripts de rendu sont dans `tools/blender/` (`README.md`).

## Reste du jeu

Le jeu lui-même (moteur, contenu, interface, décor pixel-art de secours de l'accueil) est écrit pour ce projet, sous la licence du dépôt (`LICENSE`).
