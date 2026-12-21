# Chantiers : construire un service, puis le dépanner (chapitres de sécurisation)

Mécanique commune des chapitres 12 à 17 (plan : « Nouvelles pannes pour la campagne EDIVN-LAB »). **Pilote livré : chapitre 13, le moindre privilège.** Les chapitres suivants réutilisent exactement ce qui est décrit ici ; rien n'est à réécrire dans le moteur pour en ajouter un.

## Principe

Le jeu d'origine dépanne un monde déjà sain. Un chantier ajoute une étape avant : le joueur **construit** le service (mission de mise en place), puis dépanne **ce qu'il vient de construire** (pannes du chapitre).

- La **mission de mise en place** est une mission comme les autres, avec `kind: 'setup'`. Rien n'est cassé : son point de départ est le monde sain plus un petit état initial (`inject`), ses **sondes sont les objectifs du cahier des charges** (tous en échec au départ), sa `fix` est la construction de référence, et sa clôture exige la preuve par un cahier de tests (voir plus bas). Pas de fiche d'intervention, temps cible déclaré (`par`).
- Les **pannes du chapitre** déclarent `base: '<monde>'`. `F.instantiate` fait précéder leur `inject` des étapes du **monde de référence** (`SIM.WORLDS.<monde>.steps`) : elles sont donc injectées dans un monde déjà construit, jamais dans celui du joueur. Le tirage reste reproductible (même graine, même incident).
- Le monde sain n'est **jamais modifié** : le monde de référence est une suite d'étapes appliquée au moment de l'injection. Les 187 pannes d'origine, leurs tests et le bac à sable restent valables tels quels.

## Les trois fichiers d'un chapitre

| Rôle | Fichier (pilote) | Contenu |
|---|---|---|
| Contenu : monde de référence, mise en place, pannes | `src/content/28b-chantier-13.js` | `SIM.WORLDS.ch13` (`START` + `BUILD`), `priv_mise_en_place`, `priv_*` |
| Contenu : le chapitre | `src/content/31b-chapter-13.js` | entrée dans `SIM.CHAPTERS_EXT` + règle de préfixe |
| Moteur : ce que le chapitre ajoute au simulateur | `src/engine/36-ad-priv.js`, `src/emu/14-ad-priv-cmd.js`, cmdlets dans `src/emu/13-powershell.js` | état du monde, sondes, commandes |

L'ordre alphabétique de `build.js` compte : le contenu des pannes (`28…`) se charge avant `31-chapters.js` (qui fige `SIM.BASE_FAULT_IDS`), le chapitre (`31b…`) après lui.

## Ajouter un chapitre de sécurisation (pas à pas)

1. **Monde de référence.** Dans un nouveau fichier `src/content/28x-chantier-NN.js`, écrire `SIM.WORLDS.chNN = { ch: NN, title, steps: START.concat(BUILD) }`.
   - `START` : ce qui existe **avant** la mise en place (comptes, groupes, état hérité). La mise en place l'utilise comme `inject`.
   - `BUILD` : ce que la mise en place doit construire. C'est aussi la `fix` de la mise en place.
   - Les étapes sont celles des pannes (`set`, `push`, `del`, `svc`…, liste : `Object.keys(SIM.steps)`).
2. **Mission de mise en place** : `add({ id: 'xxx_mise_en_place', kind: 'setup', track: 'securisation', par: <secondes>, … })`.
   - `inject: START` ; `fix: BUILD` ; `probes` : un objectif par ligne du cahier des charges, avec `label` (affiché au débrief). Un objectif = une sonde qui échoue au départ et passe à la fin.
   - `roots` : ce qui distingue une vraie construction d'un raccourci (ex. délégation réelle plutôt que quota relevé).
   - `verify: [...]` + `verifyAll: true` : **toutes** les observations sont exigées (cahier de tests). Sans `verifyAll`, une seule suffit (comportement d'origine).
   - `verifyText` : décrit le cahier de tests **sans donner les commandes de construction**.
   - `checks: [...]` : commandes affichées au débrief (« Pour vérifier toi-même »).
3. **Pannes du chapitre** : `add({ id: 'xxx_…', base: 'chNN', track: 'securisation', … })`, format de scénario habituel (`docs/FORMAT-SCENARIO.md`). Le ticket est écrit comme un utilisateur, pas comme un technicien. Marquer l'origine dans le commit ou `docs/` (vécue dans un compte rendu, ou classique).
   - Minimum **4 pannes** par chapitre : la fiche d'intervention tire ses fausses réponses parmi les autres pannes du même `track` (mise en place exclue), il en faut 3 de plus que la panne jouée.
   - Une panne qui a un contournement courant le déclare (`workarounds`) : il doit donner le statut `workaround`, jamais `resolved`.
4. **Le chapitre** : `SIM.CHAPTERS_EXT.push({ n: NN, id, title, kicker, story, learn, devices, sites, world: 'chNN', setup: '<id mise en place>', need: <pannes à valider>, examParts: 1 })` et `SIM.CHAPTER_RULES.prefix['xxx_'] = NN` (rattachement par préfixe : les pannes touchent des machines déjà connues et ne doivent pas tomber dans les chapitres 1 à 11).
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
| `checks: [...]` | mise en place | commandes de vérification montrées au débrief |

`SIM.mainDraw(d)` (`!d.track`) est le filtre unique des tirages d'origine : `Game.pick`, `Game.levelPar`, `F.bundleCandidates` (missions composées, niveaux Admin / Cyber / Chaos), compétence imposée, événements, accueil. Une panne d'un parcours à part reste servie quand on la demande par son identifiant (« Panne précise », formateur) et par son chapitre.

## Campagne

- `SIM.CHAPTERS_EXT` est lu par `C.ext()`, `C.chapter(n)`, `C.isExt(n)` (`src/engine/83-campaign.js`). `C.last()` reste 11 : la campagne d'origine, ses examens et son badge final ne changent pas.
- Un chapitre de sécurisation s'ouvre quand l'examen du chapitre 11 est réussi **et** que les chapitres de sécurisation précédents sont validés (`C.extUnlocked`). Aucun chapitre de sécurisation ne déverrouille quoi que ce soit d'autre.
- `C.next(profil, n, graine)` renvoie **la mise en place tant qu'elle n'est pas validée** (note ≥ 75), puis les pannes. L'examen exige la mise en place validée **et** `need` pannes validées. La mise en place n'entre ni dans `C.pool` ni dans la série d'examen ni dans la révision espacée.
- Interface : un second parcours « Sécurisation » sous le parcours d'origine (`src/ui/95-campaign.js`), pastille « Mise en place à faire / faite », bouton « Mise en place », débrief avec les objectifs atteints ou non et les commandes de vérification (`UC.debriefSetup`).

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
8. Enregistrer les deux tests dans `tests/all.js` (et leur motif dans le palier rapide). Ne pas compter les missions des autres chapitres : filtrer par `track`, par préfixe ou par `data-ch`.

## Règles à garder

- **Une sortie de commande est calculée depuis l'état**, jamais écrite à l'avance. Tout libellé reconstitué de mémoire passe par `U.av(...)` et finit dans `docs/A-VERIFIER.md` : le chapitre 13 y ajoute `adpriv-*`, `ps-adpriv-output`, `ps-newadcomputer-refus`, `ps-adremove-noconfirm`. Les captures des comptes rendus de TP de l’auteur (ADSI Edit, PSO, runas) servent de références avant de passer un code en « vérifié ».
- Ce qui n'est pas modélisé le dit : `dsacls` n'accepte que `CC;computer`, `runas` n'ouvre que cmd et PowerShell, `Remove-AD*` s'exécute sans invite de confirmation.
- La mise en place ne se note pas comme un dépannage : pas de fiche, temps cible déclaré, le débrief liste les objectifs.
- Un chapitre de sécurisation ne touche jamais aux chapitres 1 à 11. Si un changement de moteur est nécessaire (ex. la PSO résultante dans l'ouverture de session), ses valeurs par défaut doivent donner exactement l'ancien comportement : `tests/chantier-13.js` (section A) vérifie que le monde sain ne porte aucun champ nouveau.

## Limites connues du pilote

- Chapitre 13 : quatre pannes, pas les huit du plan (`priv_join_n2`, `priv_quota_n1`, `priv_pso_dl`, `priv_pso_prec`). Restent à écrire : « La PSO ne marche pas » (comportement normal, panne piège), admin T1 refusé sur son serveur (G-S-T1-Operators), poste absent du groupe `_APPLY` de la GPO HardenAD.
- `New-ADComputer` est l'unique moyen de « joindre » un poste : la jonction réelle (`Add-Computer`, assistant graphique) n'est pas émulée.
- Les captures réelles manquent encore pour : sortie de `dsacls`, message exact de refus de quota (`8557`), `runas` (invite et titre), PSO dans le Centre d'administration AD.
- `C.extUnlocked` suppose que les chapitres de sécurisation s'enchaînent par numéro.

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
