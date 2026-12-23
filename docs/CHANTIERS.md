# Chantiers : construire un service, puis le dépanner (chapitres de sécurisation)

Mécanique commune des chapitres 12 à 17 (plan : « Nouvelles pannes pour la campagne EDIVN-LAB »). **Écrits : chapitre 12 (deux contrôleurs de domaine), chapitre 13 (le moindre privilège), chapitre 14 (secrets et comptes de service), chapitre 15 (voir et prouver), chapitre 16 (déployer les postes, WDS) et chapitre 17 (incidents de sécurité).** Un chapitre de plus réutiliserait ce qui est décrit ici.

## Principe

Le jeu d'origine dépanne un monde déjà sain. Un chantier ajoute une étape avant : le joueur **construit** le service (mission de mise en place), puis dépanne **ce qu'il vient de construire** (pannes du chapitre).

- La **mission de mise en place** est une mission comme les autres, avec `kind: 'setup'`. Rien n'est cassé : son point de départ est le monde sain plus un petit état initial (`inject`), ses **sondes sont les objectifs du cahier des charges** (tous en échec au départ), sa `fix` est la construction de référence, et sa clôture exige la preuve par un cahier de tests (voir plus bas). Pas de fiche d'intervention, temps cible déclaré (`par`).
- Les **pannes du chapitre** déclarent `base: '<monde>'`. `F.instantiate` fait précéder leur `inject` des étapes du **monde de référence** (`SIM.WORLDS.<monde>.steps`) : elles sont donc injectées dans un monde déjà construit, jamais dans celui du joueur. Le tirage reste reproductible (même graine, même incident).
- Le monde sain n'est **jamais modifié** : le monde de référence est une suite d'étapes appliquée au moment de l'injection. Les 191 pannes d'origine, leurs tests et le bac à sable restent valables tels quels.

## Les trois fichiers d'un chapitre

| Rôle | Fichier (chapitre 13) | Contenu |
|---|---|---|
| Contenu : monde de référence, mise en place, pannes | `src/content/28b-chantier-13.js` | `SIM.WORLDS.ch13` (`START` + `BUILD`), `priv_mise_en_place`, `priv_*` |
| Contenu : le chapitre | `src/content/31b-chapter-13.js` | entrée dans `SIM.CHAPTERS_EXT` + règle de préfixe |
| Moteur : ce que le chapitre ajoute au simulateur | `src/engine/36-ad-priv.js`, `src/emu/14-ad-priv-cmd.js`, cmdlets dans `src/emu/13-powershell.js` | état du monde, sondes, commandes |

Chapitre 12 : `src/content/28a-chantier-12.js`, `src/content/31a-chapter-12.js`, `src/engine/37-ad-repl.js` (réplication), `src/emu/15-ad-repl-cmd.js` (repadmin, promotion, applets de réplication).

Chapitre 16 : `src/content/28e-chantier-16.js`, `src/content/31e-chapter-16.js`, `src/engine/38-wds.js` (démarrage réseau, images, déploiement, jonction), `src/emu/16-wds-cmd.js` (wdsutil, applets WDS, Windows PE), `src/ui/69b-wds-console.js` (console WDS, WSIM), `src/ui/69c-bare.js` (écran d'un poste sans système).

L'ordre alphabétique de `build.js` compte : le contenu des pannes (`28…`) se charge avant `31-chapters.js` (qui fige `SIM.BASE_FAULT_IDS`), le chapitre (`31b…`) après lui.

## Ajouter un chapitre de sécurisation (pas à pas)

1. **Monde de référence.** Dans un nouveau fichier `src/content/28x-chantier-NN.js`, écrire `SIM.WORLDS.chNN = { ch: NN, title, steps: START.concat(BUILD) }`. Ajouter `start: START` si le plan d’adressage du monde fini donnerait la solution de la mise en place : pendant cette mission, la fiche de l’infra montre alors l’état de départ.
   - `START` : ce qui existe **avant** la mise en place (comptes, groupes, état hérité). La mise en place l'utilise comme `inject`.
   - `BUILD` : ce que la mise en place doit construire. C'est aussi la `fix` de la mise en place.
   - Les étapes sont celles des pannes (`set`, `push`, `del`, `svc`…, liste : `Object.keys(SIM.steps)`).
2. **Mission de mise en place** : `add({ id: 'xxx_mise_en_place', kind: 'setup', track: 'securisation', par: <secondes>, … })`.
   - `inject: START` ; `fix: BUILD` ; `probes` : un objectif par ligne du cahier des charges, avec `label` (affiché au débrief). Un objectif = une sonde qui échoue au départ et passe à la fin. Exception : `keep: true` marque une condition vraie au départ et exigée à la fin (chapitre 14 : le groupe Administrateurs du schéma, vide avant et après).
   - `roots` : ce qui distingue une vraie construction d'un raccourci (ex. délégation réelle plutôt que quota relevé).
   - `verify: [...]` + `verifyAll: true` : **toutes** les observations sont exigées (cahier de tests). Sans `verifyAll`, une seule suffit (comportement d'origine).
   - `verifyText` : décrit le cahier de tests **sans donner les commandes de construction**.
   - `checks: [...]` : commandes affichées au débrief (« Pour vérifier toi-même »).
3. **Pannes du chapitre** : `add({ id: 'xxx_…', base: 'chNN', track: 'securisation', … })`, format de scénario habituel (`docs/FORMAT-SCENARIO.md`). Le ticket est écrit comme un utilisateur, pas comme un technicien. Marquer l'origine avec `origin` : `'vécue'` (incident écrit dans un compte rendu de TP) ou `'classique'` (panne courante du sujet, non vécue).
   - Minimum **4 pannes** par chapitre : la fiche d'intervention tire ses fausses réponses parmi les autres pannes du même `track` (mise en place exclue), il en faut 3 de plus que la panne jouée.
   - Une panne qui a un contournement courant le déclare (`workarounds`) : il doit donner le statut `workaround`, jamais `resolved`.
4. **Le chapitre** : `SIM.CHAPTERS_EXT.push({ n: NN, id, title, kicker, story, learn, devices, sites, world: 'chNN', setup: '<id mise en place>', need: <pannes à valider>, examParts: 1 })` (`extraDevices: ['SRV-DC3']` si le chapitre ajoute une machine qui n'existe que dans son monde : voir plus bas) et `SIM.CHAPTER_RULES.prefix['xxx_'] = NN` (rattachement par préfixe : les pannes touchent des machines déjà connues et ne doivent pas tomber dans les chapitres 1 à 11).
5. **Moteur** : seulement ce que les nouvelles commandes ou les nouveaux états exigent (état dans `win.ad` ou l'appareil concerné, sondes dans `SIM.probes`, commandes émulées). Un état nouveau n'existe **que** dans le monde de référence : le monde sain ne le porte pas, et ses valeurs par défaut doivent reproduire l'ancien comportement.
6. **Tests** (voir ci-dessous), puis `npm run build` et la batterie.

## Les champs ajoutés au format de scénario

| Champ | Où | Rôle |
|---|---|---|
| `track: 'securisation'` | panne | écarte la panne de **tous** les tirages d'origine (`SIM.mainDraw`) |
| `base: 'chNN'` | panne | monde de référence à construire avant l'injection |
| `kind: 'setup'` | panne | mission de mise en place : objectifs au départ tous en échec, pas de fiche, hors tirage et examens du chapitre |
| `par: <s>` | panne | temps cible déclaré (sinon calculé d'après le niveau et le chemin optimal) |
| `verifyAll: true` | panne | toutes les observations de `verify` sont exigées |
| `verifyAnyTime: true` | panne | une observation reste valable même si un autre objectif est terminé après elle (sinon elle doit suivre la dernière réparation) |
| `label` d'une sonde | mise en place | affiché au débrief, et dans la fenêtre d'une clôture refusée (« Il reste à obtenir : … ») |
| `at: [jour, 'HH:MM']` | étapes `ad.audit`, `ad.lastok` | moment raconté par le ticket (`[0, '02:47']` = cette nuit, `[-1, '18:12']` = hier soir), calculé par `W.ageAt` ; `ageSec` / `ago` sert de repli si ce moment n'est pas encore passé |
| `steps: ['motif', …]` | panne, mise en place | actions préparatoires du bon chemin qui n'ont pas d'effet visible toutes seules (ex. entrer dans Administrateurs du schéma avant d'étendre le schéma) : elles ne comptent pas comme une fausse manipulation. `{ re: 'motif', when: sonde }` : seulement une fois la sonde satisfaite (ex. restaurer, mais après avoir isolé). Expressions régulières comparées au texte de l'action, à garder étroites |
| `checks: [...]` | mise en place | commandes de vérification montrées au débrief |
| `origin: 'vécue'` ou `'classique'` | panne | d'où vient la panne ; documentaire, non affiché au joueur |

`SIM.mainDraw(d)` (`!d.track`) est le filtre unique des tirages d'origine : `Game.pick`, `Game.levelPar`, `F.bundleCandidates` (missions composées, niveaux Admin / Cyber / Chaos), compétence imposée, événements, accueil. Une panne d'un parcours à part reste servie quand on la demande par son identifiant (« Panne précise », formateur) et par son chapitre.

## Campagne

- `SIM.CHAPTERS_EXT` est lu par `C.ext()`, `C.chapter(n)`, `C.isExt(n)` (`src/engine/83-campaign.js`). `C.last()` reste 11 : la campagne d'origine, ses examens et son badge final ne changent pas.
- Un chapitre de sécurisation s'ouvre quand l'examen du chapitre 11 est réussi **et** que les chapitres de sécurisation précédents sont validés (`C.extUnlocked`). Aucun chapitre de sécurisation ne déverrouille quoi que ce soit d'autre.
- `C.next(profil, n, graine)` renvoie **la mise en place tant qu'elle n'est pas validée** (note ≥ 75), puis les pannes. L'examen exige la mise en place validée **et** `need` pannes validées. La mise en place n'entre ni dans `C.pool` ni dans la série d'examen ni dans la révision espacée.
- Interface : un second parcours « Sécurisation » sous le parcours d'origine (`src/ui/95-campaign.js`), pastille « Mise en place à faire / faite », bouton « Mise en place », débrief avec les objectifs atteints ou non et les commandes de vérification (`UC.debriefSetup`).

### Une machine qui n'existe que dans un chapitre

`devices` d'un chapitre agrandit le périmètre pour toujours et suppose que la machine existe dans l'infrastructure d'origine. Une machine **propre au monde du chapitre** se déclare dans `extraDevices` :

- le monde (`START`) la crée, la câble et l'inscrit dans l'annuaire et le DNS (modèle : étape `ch12.serveur`) ;
- `src/ui/20-map.js` : une ligne dans `nodes` et `links`, et son nom dans `OPTIONAL` (dessinée seulement si le monde de la mission la contient) ;
- `C.missionScope` l'ajoute au périmètre des missions du chapitre, `C.worldOf(mission)` donne à la fiche de l'infra (adressage, brassage) le monde de référence du chapitre au lieu du monde d'origine.

## La preuve : le cahier de tests

Un droit délégué se prouve **avec le compte du technicien, depuis un poste d'administration**, jamais sur le contrôleur avec son propre compte (règle issue du TP1 de HARDEN).

- `runas /user:DOMAINE\compte powershell` (PC-ADM) ouvre une console au nom du compte (`session.runas`, titre « … exécuté en tant que DOMAINE\compte »). Les cmdlets d'annuaire y utilisent le jeton de ce compte (`adAdmin`, `idTok` dans `13-powershell.js`).
- La commande de test écrit une **observation** (`ctx.s.env.obs('joinright:<poste>:<compte>', true)`) **après** la mutation de l'état : une observation antérieure à l'état « réparé » ne prouve rien (`W.observedOk(motif, okVer)`).
- Un test fait depuis le contrôleur (`joinright:SRV-DC1:…`) ne correspond à aucun motif de `verify` : il ne clôt rien.

## Tests à écrire pour un nouveau chapitre

Modèle : `tests/chantier-13.js` (moteur et terminal) et `tests/ui/chantier-13.js` (interface). Tout est rejoué avec de **vraies commandes**.

1. **Isolation** : aucune panne du chapitre dans `Game.pick`, `F.bundleCandidates`, niveaux Admin / Cyber / Chaos, compétence imposée ; effectifs des chapitres 1 à 11 inchangés ; les pannes d'origine ne portent aucun des champs ajoutés.
2. **Campagne** : verrouillé, ouvert après la campagne, mise en place d'abord, examen fermé jusqu'à `need` pannes + mise en place, examen sans la mise en place.
3. **Moteur** : chaque règle nouvelle, avec ses cas limites (héritage, égalités, comptes inconnus, valeurs hors bornes).
4. **Mise en place** : objectifs tous en échec au départ ; la construction complète, commande par commande, fait monter les objectifs sans régression ; « réparée » mais pas close avant le cahier de tests ; un seul test sur deux ne suffit pas ; **neutralisations** (un raccourci, un mauvais conteneur, un test depuis le contrôleur ne valident rien).
5. **Chaque panne** : symptôme lu au terminal, indices utiles, correction au terminal, clôture par la preuve, **chaque contournement déclaré donne `workaround`**, retester sans corriger ne résout rien.
6. **Terminaux** : droits de la console runas, messages d'erreur, aide-mémoire (`src/content/17-cmdhelp.js` : chaque exemple est exécuté par `tests/cmdhelp.js`).
7. **Tests génériques** : `tests/faults.js` et `src/engine/76-validate.js` savent déjà jouer `base`, `kind: 'setup'` et `verifyAll` ; `tests/report.js` attend « pas de fiche » pour une mise en place ; `tests/scoring.js` met les missions `setup` à part.
8. **Le chemin conseillé** ne doit produire ni recul ni détour (`counters.regress` et `counters.detour` à 0) : sinon le bonus « Aucune fausse manip » est impossible à obtenir en travaillant bien.
9. Enregistrer les deux tests dans `tests/all.js` (et le motif `chantier-NN` dans le palier rapide). Un test propre à un chapitre ne compte jamais le total des missions de sécurisation : un autre chapitre peut s'ajouter. Filtrer par `track`, par préfixe ou par `data-ch`.

## Règles à garder

- **Une sortie de commande est calculée depuis l'état**, jamais écrite à l'avance. Tout libellé reconstitué de mémoire passe par `U.av(...)` et finit dans `docs/A-VERIFIER.md` : le chapitre 13 y ajoute `adpriv-*`, `ps-adpriv-output`, `ps-newadcomputer-refus`, `ps-adremove-confirm`. Les captures des comptes rendus de TP de l’auteur (ADSI Edit, PSO, runas) servent de références avant de passer un code en « vérifié ».
- Ce qui n'est pas modélisé le dit : `dsacls` n'accepte que `CC;computer`, `runas` n'ouvre que cmd et PowerShell, `Remove-AD*` s'exécute sans invite de confirmation.
- La mise en place ne se note pas comme un dépannage : pas de fiche, temps cible déclaré, le débrief liste les objectifs.
- Un chapitre de sécurisation ne touche jamais aux chapitres 1 à 11. Si un changement de moteur est nécessaire (ex. la PSO résultante dans l'ouverture de session), ses valeurs par défaut doivent donner exactement l'ancien comportement : `tests/chantier-13.js` (section A) vérifie que le monde sain ne porte aucun champ nouveau.

## Chapitre 12 : deux contrôleurs de domaine

Mise en place (`dc_mise_en_place`) : promouvoir SRV-DC3, croiser les DNS, obtenir la réplication dans les deux sens, annoncer les deux DNS par DHCP, prouver par un test croisé dans les deux sens. Le nom SRV-DC2 est déjà celui du contrôleur de bordeaux.local.

| Panne | Niveau | Origine | Ce qu'elle apprend |
|---|---|---|---|
| `dc_journal` | 2 | **vécue** (TP1 de durcissement) | le journal Sécurité n'est pas répliqué : chercher l'événement 4724 sur le contrôleur qui a traité la demande |
| `dc_option006` | 2 | classique | un second contrôleur ne sert à rien si les postes ne connaissent qu'un DNS |
| `dc_parefeu` | 2 | classique | 1722 : RPC filtré ; un compte désactivé d'un côté reste actif de l'autre |
| `dc_sens_unique` | 3 | classique (symptôme vécu : un seul sens réplique) | 8457 : `DISABLE_INBOUND_REPL` oublié |
| `dc_dns_public` | 3 | classique | 8524 : DNS public sur la carte d'un contrôleur |
| `dc_heure` | 3 | classique | 1398 : horloge décalée, W32Time désactivé |

Le sens manquant juste après la promotion, réglé par `repadmin /kcc`, est lui aussi vécu : il fait partie de la mise en place.

**Pannes du plan écartées**, et pourquoi :
- sous-réseau non déclaré dans Sites et services : un seul site modélisé, aucune conséquence visible à montrer ;
- contrôleur promu sans SYSVOL : demande DFSR, non modélisé ; l'inventer aurait produit de fausses sorties ;
- poste mal nommé à la jonction : la jonction réelle n'est pas émulée (déjà dit pour le chapitre 13) ;
- « îlot DNS » (contrôleur qui ne pointe que vers lui-même) : dans le simulateur comme dans un Windows récent, un seul domaine déjà répliqué continue de fonctionner ; la panne ne se verrait pas.
## Chapitre 14 : secrets et comptes de service

Deux chantiers dans une mission : supprimer le mot de passe Administrateur partagé (Windows LAPS), puis faire tourner une sauvegarde sans mot de passe à gérer (gMSA et tâche planifiée).

| Rôle | Fichier |
|---|---|
| Monde de référence, mise en place, 13 pannes | `src/content/28c-chantier-14.js` |
| Chapitre | `src/content/31c-chapter-14.js` |
| Aide-mémoire des commandes | `src/content/17b-cmdhelp-ch14.js` |
| Moteur : LAPS, gMSA, robocopy, tâches | `src/engine/37-laps-gmsa.js`, sondes `src/engine/79b-fault-laps.js` |
| Commandes | `src/emu/15-laps-gmsa.js` |
| Fenêtre | `src/ui/60b-app-taches.js` (Planificateur de tâches) ; onglet LAPS dans `67-app-aduc.js`, réglages LAPS et statut du compte Administrateur dans `68-app-gpmc.js`, journal LAPS dans `60-app-svc-evt.js` |

**Deux LAPS à ne pas confondre.** Windows LAPS est intégré à Windows (mises à jour d'avril 2023) : attributs `ms-LAPS-*`, clé `Policies\LAPS`, module `LAPS`, mot de passe chiffré possible. L'ancien « Microsoft LAPS » s'installe à part : attributs `ms-Mcs-AdmPwd*`, clé `AdmPwd`, mot de passe toujours en clair dans l'annuaire. Quand aucune stratégie Windows LAPS n'est reçue, Windows LAPS applique celle de l'ancien : c'est la panne `laps_ancien`.

| Panne | Niveau | Origine | Cause |
|---|---|---|---|
| `laps_admin_desactive` | 1 | classique | la GPO désactive le compte Administrateur local |
| `laps_sauvegarde` | 2 | classique | répertoire de sauvegarde non configuré |
| `laps_droit_ecriture` | 2 | classique | nouvelle OU sans droit SELF |
| `laps_schema` | 2 | vécue | schéma non étendu, groupe Administrateurs du schéma vide |
| `laps_dechiffreur` | 3 | vécue | mots de passe chiffrés pour l'ancien groupe (`Unauthorized`) |
| `laps_nom_isole` | 3 | classique | déchiffreur écrit sans le domaine |
| `laps_ancien` | 3 | classique | l'ancien LAPS reprend la main, mots de passe en clair |
| `gmsa_cle_kds` | 2 | classique | clé KDS pas encore utilisable (10 heures) |
| `gmsa_script_ouvert` | 2 | classique | script modifiable par tous |
| `gmsa_principal` | 3 | classique | serveur retiré des comptes autorisés |
| `gmsa_jeton` | 3 | classique | ticket du serveur antérieur à son groupe |
| `gmsa_journal_mir` | 3 | vécue | journal de robocopy dans le dossier en miroir |
| `gmsa_admin_domaine` | 3 | vécue | gMSA membre des Admins du domaine |

**Ce qui prouve la réparation.** Le mot de passe se lit avec le compte du technicien (`runas` depuis PC-ADM), puis s'utilise sur le poste (`.\Administrateur`, écran de connexion, élévation ou `runas`). La tâche se prouve par son **dernier résultat à 0**, lu après une exécution postérieure à la correction : l'empreinte de l'état (`TK.sig`) rend caduque une exécution faite avant. Lancer le script à la main ne prouve rien, ce n'est pas le bon compte.

## Chapitre 16 : déployer les postes (WDS)

Mise en place (`wds_mise_en_place`) : installer le rôle sur SRV-WDS, le configurer avec RemoteInstall sur D:, importer l'image de démarrage et l'image d'installation, rattacher un fichier de réponses sans mot de passe, amener la demande des postes jusqu'au serveur (second relais), puis installer PC-NEUF par le réseau jusqu'au domaine.

**Écart voulu avec le compte rendu de TP** : le TP met DHCP et WDS sur la même machine et pose l'option 60. Dans l'infrastructure du jeu ils sont séparés, donc pas d'option 60 et deux `ip helper-address` ; poser l'option 60 est devenu une panne.

| Panne | Niveau | Origine | Ce qu'elle apprend |
|---|---|---|---|
| `wds_relais` | 1 | classique | PXE-E16 : le poste a une adresse mais pas d'offre de démarrage ; il faut un relais vers WDS |
| `wds_repond` | 1 | classique | service arrêté et désactivé, serveur réglé sur « ne pas répondre » ou « clients connus » (3 variantes) |
| `wds_relais_remplace` | 2 | classique | une interface porte plusieurs relais : en remplacer un coupe le DHCP des postes |
| `wds_win11` | 2 | classique | le `boot.wim` de Windows 11 refuse d'être client WDS |
| `wds_droits` | 2 | classique (documentée par Microsoft) | WDS ne montre que les images que le compte saisi peut lire |
| `wds_catalogue` | 2 | **vécue** (compte rendu WDS) | le `.wim` rangé dans RemoteInstall est incomplet : l'exporter avant WSIM |
| `wds_option60` | 3 | classique | l'option 60 ne se pose que si DHCP et WDS partagent la machine |
| `wds_pilote` | 3 | classique | le micrologiciel a son pilote, Windows PE a besoin du sien (`.inf`, bonne architecture) |
| `wds_jonction` | 3 | classique | `NetSetup.LOG` : 0x52e (mauvais domaine du compte), 0x54b (domaine introuvable) |
| `wds_unattend_lisible` | 3 | **vécue** (compte rendu WDS) | un mot de passe dans un fichier de réponses est publié par REMINST ; le retirer ne suffit pas, il faut le changer |
| `wds_mains_libres` | 4 | classique | CVE-2026-0386 : l'installation « mains libres » sert des identifiants sans authentification |

**Pannes écartées**, et pourquoi :
- 0xc0000001 et réglages TFTP (taille de bloc, fenêtre) : dépendent du micrologiciel et de l'hyperviseur, aucune cause unique à prouver ;
- démarrage PXE d'une machine virtuelle Hyper-V de génération 1 : le poste du chapitre est en UEFI ;
- mot de passe laissé dans `C:\Windows\Panther` : le compte rendu et la documentation de Microsoft ne disent pas la même chose (Microsoft indique que les données sensibles y sont effacées). À trancher par une capture avant d'en faire une panne.

## Limites connues du chapitre 13

- Chapitre 13 : quatre pannes, pas les huit du plan (`priv_join_n2`, `priv_quota_n1`, `priv_pso_dl`, `priv_pso_prec`). Restent à écrire : « La PSO ne marche pas » (comportement normal, panne piège), admin T1 refusé sur son serveur (G-S-T1-Operators), poste absent du groupe `_APPLY` de la GPO HardenAD.
- `New-ADComputer` est l'unique moyen de « joindre » un poste : la jonction réelle (`Add-Computer`, assistant graphique) n'est pas émulée.
- Les captures réelles manquent encore pour : sortie de `dsacls`, message exact de refus de quota (`8557`), `runas` (invite et titre), PSO dans le Centre d'administration AD.
- `C.extUnlocked` suppose que les chapitres de sécurisation s'enchaînent par numéro : **depuis l'arrivée du chapitre 12, le chapitre 13 ne s'ouvre qu'après l'examen du 12** (ordre des chapitres conservé à la demande du projet).

## Chapitre 15 : voir et prouver (audit, journaux, WEF)

| Rôle | Fichier |
|---|---|
| Monde de référence, mise en place, 9 pannes | `src/content/28d-chantier-15.js` |
| Chapitre | `src/content/31d-chapter-15.js` |
| Moteur : stratégie d'audit, journal, transfert | `src/engine/74-audit-wef.js` (`SIM.audit`) |
| Commandes | `src/emu/15-audit-cmd.js` |
| Fenêtres | `src/ui/69b-audit-ui.js` (`UI.audit`), appelé par `60-app-svc-evt.js`, `67-app-aduc.js`, `68-app-gpmc.js` |
| Tests | `tests/chantier-15.js`, `tests/ui/chantier-15.js` |

Source SRV-DC1, collecteur SRV-FIC. Rien n'est modélisé tant que `dev.win.audit` n'existe pas : les chapitres 1 à 11 gardent leur comportement.

| Mission | Niv. | Origine | Ce qu'on apprend |
|---|---|---|---|
| `audit_mise_en_place` | 3 | vécue | construire la chaîne complète |
| `audit_journal_ecrase` | 1 | classique | taille du journal = durée des preuves |
| `audit_sans_verrouillage` | 2 | constat | des 4625 sans 4740 : seuil de verrouillage à 0 |
| `audit_wef_injoignable` | 2 | classique | 105 : adresse, service ou pare-feu |
| `audit_filtre_etroit` | 2 | classique | ce que l'abonnement ne demande pas n'arrive pas |
| `audit_wef_muet` | 3 | vécue | 102 / 5004 : droit de lecture, et redémarrage |
| `audit_wef_source` | 3 | classique | un contrôleur n'est pas un « ordinateur du domaine » |
| `audit_gpo_ecrasee` | 3 | classique | deux GPO d'audit ne s'additionnent pas |
| `audit_avance_ignore` | 3 | classique | l'ancienne stratégie écrase l'avancée si l'option est désactivée |
| `audit_effacement` | 4 | classique | reconstituer un incident depuis le collecteur |

`origin` : `vécue` = incident écrit dans un compte rendu de TP ; `constat` = relevé dans un rapport d'audit, sans incident ; `classique` = piège documenté par Microsoft ou courant en production.

Étapes ajoutées : `audit.gpo`, `audit.ev` (événement passé ; `live` = partira au prochain contact), `audit.member.del`, `audit.sub`, `audit.local`, `audit.age`. Sondes : `audit.pol`, `audit.gpcover`, `audit.gpval`, `audit.gpkeep`, `audit.keep`, `audit.reader`, `audit.collector`, `audit.contact`, `audit.sub`, `audit.flow`, `audit.acct`. Preuves : `fwd:<collecteur>:<id>` (événement réellement arrivé par le transfert et affiché), `auditpol:<machine>`, `evtlog:<machine>:Security`, `netacc:*`.

## Chapitre 17 : incidents de sécurité

Le joueur est **du côté de la défense** : détecter, contenir, corriger, prouver. Aucune commande d'attaque n'est jouable, et l'équipement de l'intrus n'est pas dessiné sur la carte : on le trouve par ses traces (table ARP, table MAC, baux, journaux).

| Rôle | Fichier |
|---|---|
| Monde de référence, mise en place, 12 incidents | `src/content/28f-chantier-17.js` |
| Chapitre, aide-mémoire | `src/content/31f-chapter-17.js`, `src/content/17d-cmdhelp-ch17.js` |
| Moteur : DHCP snooping, inspection ARP | `src/engine/44-l2sec.js` |
| Moteur : intrus, LLMNR, services par GPO, chiffrement, persistance (étapes et sondes `sec.*`) | `src/engine/79c-incidents.js` |
| Commandes | `src/emu/37-ios-l2sec.js`, `src/emu/16-incidents-cmd.js`, `src/emu/25-incidents-lx.js`, `src/emu/17-curl.js`, `src/emu/40-ssh.js` (clé d'hôte changée, `ssh-keygen`) |
| Tests | `tests/chantier-17.js`, `tests/ui/chantier-17.js` |

Mise en place (`sec_mise_en_place`, niveau 3) : couper LLMNR sur les postes, désactiver le Spouleur du contrôleur de domaine, DHCP snooping et inspection ARP sur SW-T2, mot de passe réversible remplacé par « secret », SSH par clé sur SRV-WEB. Chaque incident part ensuite de ce monde protégé, sur lequel **une** protection manque ou a été défaite.

| Incident | Niv. | Origine | Ce qu'il apprend |
|---|---|---|---|
| `sec_partage_e` | 1 | **vécue** | un partage posé « pour dépanner » publie tout le disque ; `net share` montre le dossier publié |
| `sec_spouleur` | 2 | **vécue** | une bonne GPO liée à la mauvaise OU ne protège rien ; Spouleur et contrôleur de domaine |
| `sec_type7` | 2 | classique | `password 7` se déchiffre, `secret` non ; un mot de passe publié se change |
| `sec_ssh_expose` | 2 | classique | trois portes à refermer (redirection, UFW, mot de passe) et lire qui est vraiment entré |
| `sec_snooping_casse` | 3 | classique | la protection mal réglée coupe le service : option 82 ou port non approuvé (2 variantes) |
| `sec_dhcp_pirate` | 3 | classique | du bail au port du commutateur : `ipconfig /all`, `arp -a`, `show mac address-table` |
| `sec_dmz_contournee` | 3 | **vécue** | une seconde carte évite le pare-feu ; suivre le chemin du retour |
| `sec_utilman` | 3 | classique | un fichier système remplacé depuis une clé USB : empreinte, `sfc`, compte à supprimer |
| `sec_llmnr` | 3 | classique | un nom mal tapé demandé aux voisins : isoler, corriger la GPO, changer le mot de passe |
| `sec_arp` | 4 | **vécue** | interception : deux IP, une MAC ; une empreinte SSH ne s'accepte pas sans la lire |
| `sec_rancon` | 4 | classique | trouver le poste et le compte, contenir **avant** de restaurer, ne pas éteindre |
| `sec_web_persistance` | 4 | classique | ce qui revient a une cause : traiter la tâche planifiée avant le compte et la clé |

Examen ouvert à 7 incidents validés sur 12.

**L'ordre compte** : restaurer avant d'avoir isolé, ou changer un mot de passe pendant l'écoute, ne clôt pas le ticket (`sec.pwdsafe`, `sec.contained`). Les remèdes incomplets (supprimer seulement le compte, restaurer trop tôt, isoler sans changer le mot de passe) sont testés.

Preuves : `snoopbind:<commutateur>`, `svc:<machine>:Spooler`, `ssh:<client>:<ip>`, `sfc:<poste>`, `filehash:<poste>`, `utilman:<poste>`, `noname:<poste>:<nom>` (le nom n'est plus trouvé), `connect:<poste>:<ip>:<port>` (page affichée après une alerte de certificat acceptée).

**Écartés**, et pourquoi :
- effacement du journal (1102) : déjà au chapitre 15 (`audit_effacement`) ;
- pulvérisation de mots de passe : ses traces recouvrent celles du chapitre 15 ;
- FTP en clair : aucun serveur FTP dans l'infrastructure du jeu.
