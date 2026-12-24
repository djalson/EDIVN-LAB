# EDIVN Lab — simulateur de pannes d'infrastructure

[![Jouer en ligne](https://img.shields.io/badge/jouer-en%20ligne-2ea44f)](https://djalson.github.io/EDIVN-LAB/)
[![Tests](https://github.com/djalson/EDIVN-LAB/actions/workflows/tests.yml/badge.svg)](https://github.com/djalson/EDIVN-LAB/actions/workflows/tests.yml)
[![Publication](https://github.com/djalson/EDIVN-LAB/actions/workflows/pages.yml/badge.svg)](https://github.com/djalson/EDIVN-LAB/actions/workflows/pages.yml)
[![Licence : CC BY-NC 4.0](https://img.shields.io/badge/licence-CC%20BY--NC%204.0-lightgrey)](LICENSE)

**Le ticket est flou, la panne est réelle. À toi de la trouver.**

Jeu sérieux pour s'entraîner au dépannage d'infrastructure (formation TSSR) : un utilisateur ouvre un ticket, tu enquêtes depuis de vraies interfaces simulées (Windows, Windows Server, Debian, Cisco IOS, pfSense, baie de brassage) et tu répares la cause, pas le symptôme. Chaque action est tracée ; le débrief compare ton chemin au chemin optimal.

### ▶ [Jouer dans le navigateur](https://djalson.github.io/EDIVN-LAB/) · [Télécharger le jeu (un seul fichier HTML, hors ligne)](https://github.com/djalson/EDIVN-LAB/releases/latest/download/EDIVN-Lab.html)

Aucune installation, aucun compte : la progression est enregistrée dans le navigateur (exportable en JSON). Chrome, Edge ou Firefox.

![Démonstration : un ticket flou, ipconfig en 169.254, service DHCP arrêté sur le contrôleur, redémarré depuis la console Services, fiche d'intervention et note de 100/100](docs/img/demo.gif)

| | |
|---|---|
| ![Accueil : campagne en 11 chapitres, puis six chapitres de sécurisation](docs/img/accueil.jpg) | ![Carte de l'infrastructure du site de Toulouse](docs/img/carte.jpg) |
| ![Poste Windows : invite de commandes calculée depuis l'état du réseau](docs/img/poste.jpg) | ![Baie de brassage : prises murales et commutateurs](docs/img/baie.jpg) |

## En bref
- **191 pannes** (poste, réseau, DHCP, DNS, Active Directory, GPO, partages, web, Linux, Cisco, pare-feu, proxy, VPN, haute disponibilité), réparties en **11 chapitres** de campagne, de l'étage de bureaux à l'infrastructure complète sur 5 sites.
- **Parcours Sécurisation** : six chapitres de plus (12 à 17), soit 61 missions. On construit d'abord le service (deuxième contrôleur de domaine, moindre privilège, LAPS et gMSA, audit et collecte des journaux, déploiement WDS, réponse à incident), puis on dépanne ce qu'on vient de construire.
- **Le monde simulé fait foi** : chaque sortie de commande (`ipconfig`, `nslookup`, `show vlan brief`, `systemctl status`…) est calculée depuis l'état de l'infrastructure, jamais écrite à l'avance.
- **Ce qu'aurait un vrai technicien** : documentation d'exploitation (identifiants, plan d'adressage, tableau de brassage), consoles, accès physique aux postes et à la baie.
- **Notation** sur 100 (validée à 75) : indices, actions dangereuses, clôture trop tôt, contournement pris pour une résolution, temps au-delà de la cible, fiche d'intervention (cause racine + correction durable).
- **Rejouabilité** : examens de chapitre en séries de 5 tickets, astreinte, panne mystère du jour, défis entre stagiaires, événements imprévus pendant un ticket (appel d'un collègue, panne qui s'ajoute, chef pressé).

## À propos
Projet personnel conçu pendant ma formation **TSSR (Technicien Supérieur Systèmes et Réseaux) option cybersécurité**. L'idée : s'entraîner au dépannage comme en entreprise, avec des tickets flous et des pannes qui se cachent, sans avoir besoin d'un lab de VM. Les nouveautés de chaque version sont dans le [CHANGELOG](CHANGELOG.md).

## Écran d'entrée en 3D
À la première visite d'une session, le jeu s'ouvre sur un bureau d'administrateur la nuit : une scène 3D rendue sous Blender, livrée en images WebP embarquées dans le même fichier HTML (aucune ressource externe, hors ligne). On y choisit un pseudo, un sweat, un teint, une coiffure et la robe du chat endormi sur le bureau, puis la caméra zoome dans l'écran, qui devient l'accueil. « Passer » reste visible en permanence ; `#sans-entree` désactive l'écran, `#entree` le force. Le choix est enregistré dans le navigateur et se modifie depuis l'accueil (« Changer d'avatar »). La même ambiance habille ensuite le reste du jeu : accueil, fenêtres, barre de partie, carte du réseau (équipements en 3D), sites et chapitres (maquettes), carrière (insignes de grade, objets) et débrief. Les consoles et les fenêtres simulées ne changent pas. Les images pèsent environ 1,9 Mo ; sources et procédure : `tools/blender/`, contrat : `docs/ASSETS-ENTREE.md`.

**PC modeste.** Rien n'est calculé en 3D pendant le jeu : ce sont des images préparées à l'avance, sans flou en direct. Le réglage « Graphismes » (accueil, « Outils et options ») a trois positions : Auto (défaut), Complets, Légers. En automatique, le jeu passe en graphismes légers sur une très petite machine (2 cœurs ou 2 Go au plus) ou si l'écran d'entrée mesure des images trop lentes : plus aucune animation décorative, scène immobile.

**Téléphone et clavier.** Sous 760 px de large, le jeu passe en une colonne : ticket, liste des équipements, puis chaque console en plein écran, avec une barre de touches (Tab, flèches, Ctrl, `?`) dans les terminaux. Sur ordinateur, la carte, la baie et les fenêtres du jeu se pilotent aussi sans souris.

## Quatre façons de jouer
- **Campagne** (mise en avant) : 11 chapitres. Tu commences avec un étage de bureaux ; chaque examen réussi ajoute des équipements à ton périmètre, jusqu'à l'infrastructure complète (5 sites). Détail : `docs/CAMPAGNE.md`. Il se prolonge par le parcours **Sécurisation**, ouvert après la campagne.
- **Sécurisation** : chaque chapitre commence par une mission de mise en place, puis tire ses pannes sur ce qui vient d'être construit. Détail : `docs/CHANTIERS.md`.

  | Chapitre | Contenu | Pannes |
  |---|---|---|
  | 12. Deux contrôleurs de domaine | promotion, DNS croisés, réplication | 6 |
  | 13. Le moindre privilège | délégation, quota de jonction, PSO | 4 |
  | 14. Secrets et comptes de service | Windows LAPS, gMSA, tâche planifiée | 13 |
  | 15. Voir et prouver | stratégie d'audit, transfert d'événements (WEF) | 9 |
  | 16. Déployer les postes | WDS, démarrage PXE, fichier de réponses | 11 |
  | 17. Incidents de sécurité | constater, contenir, garder les preuves, remettre en service | 12 |

- **Astreinte** : ticket du jour et incidents à plusieurs pannes.
- **Bac à sable** : tout est ouvert, tu choisis niveau, mode et panne (c'est le jeu de la V2, inchangé).

Après chaque ticket résolu, une **fiche d'intervention** demande la cause racine et la correction durable : elle entre dans la note et décide des révisions.

## Jouer (bac à sable)
Au premier lancement, un **tutoriel de prise en main** (≈ 2 min, passable) propose de découvrir le ticket, la carte,
le bureau Windows, les indices et la clôture. Il se relance depuis l'accueil (« Revoir le tutoriel »).
1. Sur l'accueil (le bureau en 3D, le chat en mascotte), choisir le niveau (Junior → Chaos) et le mode (guidé, libre, évaluation chronométrée). La graine est tirée au hasard (le formateur peut la fixer dans « Options formateur ») ; elle est rappelée au débrief avec « Rejouer cet incident ». La mascotte donne un conseil au clic ; 4 chats se cachent dans le décor. Le thème de l'interface se change depuis l'accueil (8 thèmes, et 2 de prestige aux niveaux 30 et 40).
2. « Prendre le ticket » : un utilisateur décrit la panne comme dans la vraie vie (vague, parfois faux). **Admin = 2 pannes dans le même ticket, Cyber = 3, Chaos = 4** (tirées de tous les modules, natures différentes, parfois masquées entre elles).
3. Diagnostiquer et réparer **depuis les vraies interfaces** : bureau Windows (Server 2022 et postes clients : MMC, services, observateur
   d'événements, cmd, PowerShell, connexions réseau, pare-feu), consoles Debian (bash), Cisco IOS, interface web pfSense,
   OpenVPN GUI, PuTTY, Bureau à distance, **dos du poste (câbles, alimentation, écran, baie de brassage, imprimante)**.
4. « Clôturer le ticket » : débrief (note /100, MTTR, chemin suivi vs optimal, impasses, actions dangereuses, compétences, barème).
   **Note sur 100, validée à partir de 75** (sinon « À repasser ») : 1★ de 75 à 84, 2★ de 85 à 94, 3★ de 95 à 99, **100 = Parfait** (animation propre au thème). Départ 100, moins indices (−8 / −15 / −25, gratuits en guidé), actions dangereuses (−15), clôture prématurée (−5), contournement pris pour une résolution (−12) et durée au-delà du temps cible (jusqu'à −25, jamais en dessous de 75 pour une résolution propre). Le **temps cible dépend du niveau de la panne** (niv. 1 : 4–6 min … niv. 4 : 14–18 min, ± 30 s par étape du chemin optimal). Sous 75, abandon ou temps écoulé : le débrief propose les pages de cours correspondantes du site de formation (`docs/LIENS-COURS.md`).

La carte réseau est à onglets par site : **Toulouse (site principal)**, Bordeaux (site distant, DC2), Ramonville (labo Cisco avec matériel physique, voir `docs/LIMITES.md`), Extérieur. Chaque équipement s'ouvre sur son écran ;
les postes et serveurs ont aussi leur vue « poste physique ».

## Progression
Niveaux, XP, arbre de compétences, maîtrise par compétence, succès, série, **ticket du jour**, thèmes à débloquer, coffre-fort d'identifiants et carnet de bord : voir `docs/PROGRESSION.md`. Rien de ce qui se gagne ne change la note.

## Contenu
Les chiffres de cette section concernent la campagne d'origine ; les 61 missions de sécurisation n'entrent dans aucun de ses tirages.

191 pannes de base réparties sur 4 niveaux (29 / 68 / 72 / 22) ; Junior et Confirmé = 1 panne, **Admin = 2 pannes, Cyber = 3, Chaos = 4** assemblées par le moteur (pannes de natures différentes, validées par simulation ; tirées parmi 140 pannes combinables en Admin et 161 en Cyber et Chaos), dont 21 pannes proxy Squid/SquidGuard (`docs/PANNES-PROXY.md`) et des chaînes multi-causes scriptées de niveau 4, rattachées aux 51 compétences de la fiche
v21 (voir `docs/COUVERTURE-UI.md`). Les mêmes graines rejouent les mêmes incidents.

## Pour les formateurs
- **Créer ou modifier un scénario sans coder** : Accueil → « Scénarios formateur » : télécharger un modèle JSON, le modifier, l'importer. Le moteur le valide en le jouant. Format : `docs/FORMAT-SCENARIO.md`.
- **Faire jouer le même incident à tout le groupe** : fixer la graine dans « Options formateur », ou lancer un défi (même code = même incident).
- **Évaluer** : mode évaluation chronométrée, note sur 100 et fiche d'intervention.
- **Relier aux cours** : compétences couvertes (`docs/COUVERTURE-UI.md`), correspondance cours ↔ pannes (`docs/CORRESPONDANCE-COURS.md`), limites du simulateur à connaître (`docs/LIMITES.md`).

Toute la documentation est rangée dans [`docs/README.md`](docs/README.md).

## Développer
```
npm run build ; npm run test:fast     # après chaque modification (quelques minutes)
npm test                              # batterie complète avant de livrer
node build.js                 # assemble src/ → dist/EDIVN-Lab.html et docs/A-VERIFIER.md
node tests/faults.js          # 191 pannes et 61 missions : sain → cassé → réparé → contournement
node tests/validate.js        # validation de scénarios
node tests/game.js; node tests/scoring.js; node tests/course-links.js; node tests/combo.js; node tests/boot.js; node tests/emu-*.js ...
node tests/ui/smoke-all.js    # 26 appareils × 3 pannes, toutes applications (Playwright)
node tests/gen-docs.js        # régénère docs/COUVERTURE-UI.md, PANNES-PROXY.md et LIENS-COURS.md
node tests/personas.js        # série d'essais par « apprenants » simulés → docs/PERSONAS-ESSAIS.md (--quick pour une version courte)
node tests/all.js             # BATTERIE COMPLÈTE (build + moteur + émulateurs + interface + singe) → docs/RAPPORT-TESTS.md
node tests/all.js --quick     # idem sans le test « singe »
node tests/ui/entry.js        # écran d'entrée 3D (Playwright ; lit dist/, donc reconstruire avant)
node tools/vitrine.js         # refait les images de docs/img et le GIF de démonstration depuis dist/ (images, demo ; ffmpeg requis pour le GIF)
```
Identifiants de jeu : `docs/` ne les liste pas ; ils sont dans « **Mots de passe de l'infra** » (accueil, ou bouton Identifiants en jeu ; chaque valeur se copie d'un clic) ; l'adressage attendu de chaque machine et le tableau de brassage (prise murale → port de commutateur, VLAN) sont dans la fiche de l'infra, onglets « **Plan d'adressage** » et « **Brassage** » (accueil, ou bouton Adressage en jeu) (comptes génériques `tssr`, `Administrateur`, `tech`).
Architecture : `src/engine` (moteur sans DOM) · `src/content` (monde + pannes + compétences) · `src/emu` (terminaux)
· `src/ui` + `src/css` (interfaces) · `assets/entry` + `tools/blender` (écran d'entrée 3D : images rendues et scripts de rendu). Ajouter un scénario = ajouter une donnée ; ajouter une console = un fichier `src/ui`.
Lire `docs/PROGRESS.md` (état), `docs/LIMITES.md` (limites), `docs/A-VERIFIER.md` (détails non confirmés), `docs/ASSETS-ENTREE.md` (écran d'entrée), `docs/CREDITS.md` (modèles 3D).

## Crédits
Les modèles 3D de l'écran d'entrée viennent de deux packs de **Quaternius**, indiqués sous licence **CC0** (domaine public) : « Universal Base Characters » (version gratuite « Standard ») pour la tête, la main et les cheveux courts de l'avatar, et « Animal Pack Vol.2 » pour le chat endormi. Ils sont retouchés, rendus sous Blender et ne sont pas redistribués dans le dépôt. Détail, liens et modifications : `docs/CREDITS.md`.

## Licence
[CC BY-NC 4.0](LICENSE) : tu peux utiliser, partager et adapter le jeu (par exemple pour créer tes propres scénarios) en créditant l'auteur, mais pas en faire un usage commercial.

**Formateurs et organismes de formation** : l'utilisation en formation est autorisée et gratuite, y compris dans un organisme de formation, une école ou une entreprise, même si la formation est payante. Ce qui reste interdit : vendre le jeu ou une version modifiée, ou faire payer son accès. Détail dans [LICENSE](LICENSE).
