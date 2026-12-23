# Rapport de tests

_Généré par `node tests/all.js` — 2026-12-22 21:35 UTC · durée 1283 s_

**Résultat : 150 / 151 réussis, 1 en échec.**

Critères : code retour 0, aucune erreur JS de page (`PAGEERR`/`CONSOLE`), aucun `TypeError`/`ReferenceError`/`✗` dans la sortie, motif attendu présent quand défini.

## Moteur

| Test | Résultat | Durée |
|---|---|---|
| `assert-world (identité, adressage, DNS, terminaux)` | OK | 0.8 s |
| `real-commands (commandes réelles : avis « non gérée », chiffrement IOS, switchport, findstr, applets AD)` | OK | 1.1 s |
| `no-crash (aucune commande ne fait planter un terminal : toutes machines, toutes pannes)` | OK | 203.7 s |
| `regress (bugs déjà corrigés)` | OK | 1.5 s |
| `retired (variantes retirées du jeu : jamais tirées, contenu conservé, neutralisation)` | OK | 31.5 s |
| `win-unsupported (D-99 Windows : commandes réelles sûres de leur existence → « non gérée par le simulateur », un contrôle par commande + neutralisation)` | OK | 0.4 s |
| `real-catalog (deuxième passe : liste indépendante de commandes Windows réelles, contre-exemples, applets DHCP / DNS / pare-feu ajoutées)` | OK | 0.8 s |
| `ios-noeffect (D-99/D-111 : avis « sans effet dans le simulateur » quand il est vrai, absent quand il serait faux)` | OK | 1.0 s |
| `ios-parcours (D-66/D-93 : pannes de redondance et OSPF, du ticket à la clôture par les terminaux ; clôture sur ping refusée avec motif ; neutralisation)` | OK | 16.3 s |
| `hsrp (passerelle redondante de Colomiers : élection, préemption, bascule, adresse et MAC virtuelles ; pannes hsrp_* réparées au terminal jusqu’à la clôture, contournements reconnus, mise en place tirée en premier)` | OK | 4.2 s |
| `lx-impact (D-109 : le terminal Linux marque reboot / poweroff / arrêt de service ; needsReboot neutralisé)` | OK | 1.7 s |
| `impact-net (règle par le résultat : stop puis start du même service = 0 ; reboot jamais remboursé ; Linux, cmd, PowerShell, interface)` | OK | 4.0 s |
| `invariants (toutes pannes × variantes : pas d’auto-réparation, un écran affiché ne clôture rien, ticket signé par le bon utilisateur, session fermée sur une panne de connexion)` | OK | 184.8 s |
| `hints-commands (les commandes citées dans les indices et solutions existent dans le simulateur)` | **ÉCHEC** — code retour 1 ; marqueur d’erreur : ✗ 225 commandes Windows citées dans les indices et solutions, 3 non reconnue(s) par le simulateur ; sortie attendue absente : /^OK/m | 3.5 s |
| `calendar (dates et heures du jeu : toutes les pannes se comportent pareil à une autre date)` | OK | 199.6 s |
| `events (événements en partie : fréquence, panne ajoutée obligatoire et réparable, QCM du téléphone, échéance du responsable)` | OK | 42.1 s |
| `personas-text (personnalités : le ton change, aucun élément technique du ticket n’est perdu)` | OK | 0.6 s |
| `exams (examens : série fixe de tickets différents par chapitre, suivant / refaire le même, badge à 100 %)` | OK | 129.5 s |
| `dns-cache-ttl (cache DNS client : TTL de l’enregistrement ; dns_cache ne se répare plus tout seul)` | OK | 4.1 s |
| `unproven-timed (panne irréparable retirée de tous les tirages ; pannes proxy revenues en chronométré ; liste vidée → revient)` | OK | 166.9 s |
| `codes-audit (D-106 : registre des codes d’erreur, masquage, audit statique + exécution, neutralisation)` | OK | 0.2 s |
| `build-guard (livrable autonome : toute ressource externe arrête la construction ; neutralisation)` | OK | 1.6 s |
| `faults` | OK | 105.4 s |
| `validate` | OK | 108.0 s |
| `game` | OK | 8.1 s |
| `chantier-12 (deux contrôleurs de domaine : réplication sens par sens, KCC, PDC, mise en place et 6 pannes jouées au terminal avec neutralisations)` | OK | 74.5 s |
| `chantier-13 (chapitre 13 pilote : isolation des tirages d’origine, campagne, quota / redircmp / délégation / PSO, mise en place et 4 pannes jouées au terminal avec neutralisations, runas)` | OK | 58.6 s |
| `chantier-15 (chapitre 15 : isolation, campagne, stratégie d’audit gagnante, taille du journal, transfert d’événements ; mise en place et 9 pannes jouées au terminal avec contournements et neutralisations)` | OK | 9.9 s |
| `campaign (chapitres, périmètre, tirage, examen, déblocage, révision espacée ; campagne jouée en entier)` | OK | 29.9 s |
| `rewards (récompenses de niveau : piste, contrats en XP seulement, outils coupés en évaluation et en examen, second avis, cosmétiques, prestige)` | OK | 2.3 s |
| `report (fiche d’intervention : une fiche bien formée par panne, barème, plancher au seuil, mode guidé)` | OK | 40.1 s |
| `scoring (note /100, seuil 75, étoiles, temps cible par panne, niveaux 1/1/2/3/4 pannes)` | OK | 34.6 s |
| `combo (pannes composées + niveaux Admin 2 / Cyber 3 / Chaos 4)` | OK | 105.2 s |
| `course-links (liens de révision : table statique, hôte fixe)` | OK | 0.1 s |
| `lint-content (complétude, gabarits, couverture)` | OK | 0.1 s |
| `cli-parity (pannes réparables au terminal : net share, SMB, IIS)` | OK | 1.7 s |
| `ps-confirm (invites de confirmation PowerShell : SMB, carte réseau)` | OK | 0.7 s |
| `personas --quick (apprenants simulés : 0 anomalie, déterminisme)` | OK | 402.4 s |
| `progress (niveaux, XP, arbre, série, ticket du jour, objectifs, maîtrise, profils hostiles)` | OK | 1.7 s |
| `boot` | OK | 0.3 s |
| `web` | OK | 0.4 s |
| `ad` | OK | 0.6 s |
| `ssh` | OK | 0.3 s |
| `addressing (plan d’adressage attendu : cohérent avec le monde sain, IP uniques, bails DHCP)` | OK | 0.6 s |

## Sécurité

| Test | Résultat | Durée |
|---|---|---|
| `fuzz-term (entrées hostiles sur 6 terminaux)` | OK | 1.5 s |
| `security-ui (prototype, HTML hostile, import, CSP)` | OK | 1.6 s |
| `profile-corrupt (stockage navigateur corrompu ou hostile)` | OK | 9.3 s |

## Émulateurs

| Test | Résultat | Durée |
|---|---|---|
| `emu-win` | OK | 0.5 s |
| `emu-ps` | OK | 0.4 s |
| `emu-lx` | OK | 0.3 s |
| `emu-ssh` | OK | 0.3 s |
| `emu-ios` | OK | 0.3 s |
| `ios-edge` | OK | 0.3 s |
| `term` | OK | 0.0 s |
| `ios-fixes` | OK | 7.5 s |
| `l2-cli (EtherChannel / Spanning Tree)` | OK | 0.5 s |
| `cmdhelp (aide-mémoire : index issu des registres réels, descriptions complètes, chaque exemple exécuté sans « commande introuvable »)` | OK | 13.0 s |
| `lx-groups (usermod / gpasswd / adduser, masque ACL de setfacl)` | OK | 0.5 s |
| `sql-cli (console MariaDB : comptes, GRANT, réparation de lx_db_access)` | OK | 0.3 s |

## Réparation au terminal

| Test | Résultat | Durée |
|---|---|---|
| `cli-sweep-lx (pannes Linux × variantes réparées avec de vraies commandes : nano, chmod, systemctl, ufw, setfacl, mysql…)` | OK | 19.0 s |
| `cli-sweep-ios (pannes Cisco × variantes réparées en configuration IOS, différence show running-config)` | OK | 34.7 s |
| `sweep-coverage (neutralisation des balayages terminal : couverture retirée, recette cassée → rouge)` | OK | 180.0 s |
| `audit-win-cli (commandes réelles Windows : émulées, signalées ou absentes à tort)` | OK | 0.3 s |

## Interface

| Test | Résultat | Durée |
|---|---|---|
| `smoke-all` | OK | 128.9 s |
| `regress-ui (modale au-dessus du bureau)` | OK | 4.5 s |
| `hosts-edit (fichier hosts depuis une session standard : notepad <chemin> en console admin, explorateur, Exécuter en tant qu’administrateur)` | OK | 7.3 s |
| `mmc-nav (double-clic sur un dossier du volet central d’une console MMC ; pool DHCP et propriétés de l’étendue)` | OK | 6.2 s |
| `verify-strict (clôture prouvée par le test qui échouait : écran affiché ≠ preuve ; favoris Intranet / Google du navigateur)` | OK | 3.8 s |
| `resume (ticket interrompu par un rechargement : reprise proposée, chronomètre conservé)` | OK | 5.0 s |
| `events-ui (panneau Messages, téléphone et QCM, deuxième ticket, collègue, responsable)` | OK | 11.3 s |
| `challenge (défi entre élèves : même code = même incident ; panne mystère : un essai par jour)` | OK | 11.9 s |
| `desk-clicks (icônes du bureau cliquables, menus contextuels sous le pointeur, Ouvrir avec → Bloc-notes, redémarrage sans roue figée)` | OK | 10.4 s |
| `infra-patch (fiche de l’infra : onglet Brassage, prises et ports attendus)` | OK | 2.6 s |
| `rig-labels (baie : pas d’étiquette sur les ports de commutateur, port débrassé affiché libre)` | OK | 3.0 s |
| `perfect-preview (aperçu de l’animation du 100 au-dessus de la fenêtre de choix du thème)` | OK | 2.7 s |
| `exams-ui (fenêtre d’examen : pastilles, Commencer, Refaire le même, Ticket suivant)` | OK | 4.2 s |
| `ui-audit (audit graphique : éléments recouverts, menus du clic droit, fenêtres, écrans bloqués, débordements, sur tous les écrans et toutes les applications)` | OK | 170.5 s |
| `bugreport (bouton « Bug ? » : rapport copiable, cause non affichée, données décodables)` | OK | 2.1 s |
| `sweep (toutes les pannes × 2 graines, 3 modes)` | OK | 201.3 s |
| `home-tour` | OK | 14.8 s |
| `phone (390×844, 844×390, 320×640, tactile : rien hors de l’écran, liste des équipements, clavier virtuel et barre de touches, nano et vi, double appui, appui long, rotation)` | OK | 34.0 s |
| `keyboard (sans souris : fenêtres, onglets, carte, menus, câblage, sortie d’un terminal)` | OK | 7.9 s |
| `entry (écran d’entrée 3D : absent en navigateur piloté / #legacy, calques, écrans matrix3d, carte plate, clavier, reduced-motion, coût de la boucle, bandeau d’accueil et chats cachés)` | OK | 57.1 s |
| `rewards-ui (piste, apparence, contrats, voyants de liaison, ping rapide, historique, second avis, paliers d’astreinte, prestige, #legacy)` | OK | 20.7 s |
| `chantier-12-ui (chapitre 12 : SRV-DC3 sur la carte de ses missions et nulle part ailleurs, promotion et journaux à l’écran, clôture)` | OK | 45.0 s |
| `chantier-13-ui (chapitre 13 : parcours de sécurisation à part, mise en place, console runas depuis PC-ADM, clôture par le cahier de tests)` | OK | 10.9 s |
| `chantier-15-ui (chapitre 15 : la mise en place entière à la souris, éditeur de GPO, abonnements, journal Événements transférés, clôture)` | OK | 34.2 s |
| `campaign-ui (accueil à trois entrées, chantier, carte du périmètre, fiche d’intervention, examen, déblocage, #legacy)` | OK | 52.4 s |
| `themes-debrief (accueil, 8 thèmes, animations du 100, débrief, liens de cours)` | OK | 24.9 s |
| `scenario-import` | OK | 6.2 s |
| `dhcp-auth` | OK | 5.0 s |
| `progress-ui (carrière, arbre, coffre-fort, carnet, débrief XP, ticket du jour, sauvegarde)` | OK | 24.0 s |
| `infra (identifiants copiables, plan d’adressage, copie presse-papiers, mode évaluation)` | OK | 5.4 s |
| `cmdhelp-ui (bouton Aide-mémoire : cmd, PowerShell, Linux, IOS ; recherche ; insertion sans exécution)` | OK | 8.2 s |
| `home-tour 1280×720` | OK | 13.9 s |
| `themes-debrief 1280×720` | OK | 25.1 s |
| `home-tour 1024×768` | OK | 13.9 s |
| `themes-debrief 1024×768` | OK | 24.9 s |

## Réparation graphique

| Test | Résultat | Durée |
|---|---|---|
| `gui-sweep-neutral (neutralisation : recette non jouée → le balayage graphique vire au rouge)` | OK | 11.6 s |
| `gestion-app (D-103 : application de gestion de SRV-FIC, un parcours par cause + neutralisation)` | OK | 103.5 s |
| `gui-sweep-win (pannes Windows / AD / GPO / DHCP / DNS / IIS / partages × variantes réparées par clics dans les vraies consoles)` | OK | 527.2 s |

## Consoles Windows

| Test | Résultat | Durée |
|---|---|---|
| `win1` | OK | 1.7 s |
| `win2` | OK | 2.1 s |
| `win3` | OK | 4.2 s |
| `win4` | OK | 2.6 s |
| `win5` | OK | 4.9 s |
| `win6` | OK | 7.5 s |
| `win7` | OK | 6.1 s |
| `win8` | OK | 6.7 s |
| `win9` | OK | 7.0 s |
| `win10` | OK | 3.8 s |
| `win11` | OK | 7.9 s |

## Réseau

| Test | Résultat | Durée |
|---|---|---|
| `net1` | OK | 47.5 s |
| `net2` | OK | 7.2 s |
| `colomiers-map (carte du site, panne EtherChannel)` | OK | 1.8 s |

## Baie / physique

| Test | Résultat | Durée |
|---|---|---|
| `rig1` | OK | 2.2 s |
| `rig3` | OK | 5.3 s |
| `rig4` | OK | 2.8 s |
| `rig-sites (câble débranché à Bordeaux et à Ramonville : réparé par la vue physique)` | OK | 5.0 s |
| `rig2:phys_eth` | OK | 12.1 s |
| `rig2:phys_power` | OK | 12.0 s |
| `rig2:phys_screen` | OK | 12.1 s |
| `rig2:phys_mon` | OK | 12.1 s |
| `rig2:phys_source` | OK | 12.2 s |
| `rig2:phys_wall` | OK | 13.0 s |
| `rig2:phys_patch` | OK | 16.4 s |

## pfSense

| Test | Résultat | Durée |
|---|---|---|
| `pfw1` | OK | 7.0 s |
| `pfw3` | OK | 9.7 s |
| `proxy (pages Squid / squidGuard / Options Internet)` | OK | 18.7 s |
| `proxy-sweep (17 pannes proxy × variantes réparées par clics dans l’interface pfSense et les Options Internet)` | OK | 268.1 s |
| `proxy-faults (réparations par l’interface)` | OK | 32.4 s |
| `snort-faults (réparations par l’interface Snort)` | OK | 141.5 s |
| `pfw2:pf_lan_norule` | OK | 7.8 s |
| `pfw2:pf_dmz_rule` | OK | 7.2 s |
| `pfw2:pf_dmz_alias` | OK | 7.3 s |
| `pfw2:pf_nat_outbound` | OK | 8.6 s |
| `pfw2:pf_portfwd` | OK | 7.2 s |
| `pfw2:pf_gateway` | OK | 7.2 s |
| `pfw2:pf_static_route` | OK | 8.0 s |
| `pfw2:pf_ipsec_p1` | OK | 7.2 s |
| `pfw2:pf_ipsec_p2` | OK | 7.3 s |
| `pfw2:pf_ipsec_rules` | OK | 8.2 s |
| `pfw2:vpn_wanrule` | OK | 8.0 s |
| `pfw2:vpn_access` | OK | 8.0 s |
| `pfw2:vpn_routes` | OK | 6.5 s |
| `pfw2:vpn_connect` | OK | 6.5 s |

## Singe (aléatoire)

| Test | Résultat | Durée |
|---|---|---|
| `monkey graine 1 1440×900` | OK | 60.0 s |
| `monkey graine 2 1280×720` | OK | 58.2 s |
| `monkey graine 3 1920×1080` | OK | 112.8 s |
| `monkey graine 4 1024×768` | OK | 74.7 s |
| `monkey graine 5 1440×900` | OK | 76.8 s |

## Ce que la batterie ne couvre pas

- Le test « singe » est aléatoire (graines fixes, donc rejouable) : il détecte les erreurs JS, pas les incohérences de contenu.
- Les sorties de commandes et Event ID marqués « à vérifier » (`docs/A-VERIFIER.md`) ne peuvent pas être validés automatiquement : ils attendent des captures de référence.
- Aucun test de rendu pixel : la fidélité visuelle se juge à l’œil face aux captures.
