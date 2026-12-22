# Rapport de tests

_Généré par `node tests/all.js` — 2026-12-22 21:34 UTC · durée 1546 s_

**Résultat : 152 / 152 réussis.**

Critères : code retour 0, aucune erreur JS de page (`PAGEERR`/`CONSOLE`), aucun `TypeError`/`ReferenceError`/`✗` dans la sortie, motif attendu présent quand défini.

## Moteur

| Test | Résultat | Durée |
|---|---|---|
| `assert-world (identité, adressage, DNS, terminaux)` | OK | 0.5 s |
| `real-commands (commandes réelles : avis « non gérée », chiffrement IOS, switchport, findstr, applets AD)` | OK | 0.7 s |
| `no-crash (aucune commande ne fait planter un terminal : toutes machines, toutes pannes)` | OK | 165.6 s |
| `regress (bugs déjà corrigés)` | OK | 0.9 s |
| `retired (variantes retirées du jeu : jamais tirées, contenu conservé, neutralisation)` | OK | 23.5 s |
| `win-unsupported (D-99 Windows : commandes réelles sûres de leur existence → « non gérée par le simulateur », un contrôle par commande + neutralisation)` | OK | 0.2 s |
| `real-catalog (deuxième passe : liste indépendante de commandes Windows réelles, contre-exemples, applets DHCP / DNS / pare-feu ajoutées)` | OK | 0.6 s |
| `ios-noeffect (D-99/D-111 : avis « sans effet dans le simulateur » quand il est vrai, absent quand il serait faux)` | OK | 0.7 s |
| `ios-parcours (D-66/D-93 : pannes de redondance et OSPF, du ticket à la clôture par les terminaux ; clôture sur ping refusée avec motif ; neutralisation)` | OK | 12.7 s |
| `hsrp (passerelle redondante de Colomiers : élection, préemption, bascule, adresse et MAC virtuelles ; pannes hsrp_* réparées au terminal jusqu’à la clôture, contournements reconnus, mise en place tirée en premier)` | OK | 3.0 s |
| `lx-impact (D-109 : le terminal Linux marque reboot / poweroff / arrêt de service ; needsReboot neutralisé)` | OK | 1.3 s |
| `impact-net (règle par le résultat : stop puis start du même service = 0 ; reboot jamais remboursé ; Linux, cmd, PowerShell, interface)` | OK | 3.2 s |
| `invariants (toutes pannes × variantes : pas d’auto-réparation, un écran affiché ne clôture rien, ticket signé par le bon utilisateur, session fermée sur une panne de connexion)` | OK | 149.3 s |
| `hints-commands (les commandes citées dans les indices et solutions existent dans le simulateur)` | OK | 3.2 s |
| `calendar (dates et heures du jeu : toutes les pannes se comportent pareil à une autre date)` | OK | 156.0 s |
| `events (événements en partie : fréquence, panne ajoutée obligatoire et réparable, QCM du téléphone, échéance du responsable)` | OK | 34.9 s |
| `personas-text (personnalités : le ton change, aucun élément technique du ticket n’est perdu)` | OK | 0.5 s |
| `exams (examens : série fixe de tickets différents par chapitre, suivant / refaire le même, badge à 100 %)` | OK | 104.6 s |
| `dns-cache-ttl (cache DNS client : TTL de l’enregistrement ; dns_cache ne se répare plus tout seul)` | OK | 3.2 s |
| `unproven-timed (panne irréparable retirée de tous les tirages ; pannes proxy revenues en chronométré ; liste vidée → revient)` | OK | 133.3 s |
| `codes-audit (D-106 : registre des codes d’erreur, masquage, audit statique + exécution, neutralisation)` | OK | 0.1 s |
| `build-guard (livrable autonome : toute ressource externe arrête la construction ; neutralisation)` | OK | 1.2 s |
| `faults` | OK | 83.0 s |
| `validate` | OK | 85.7 s |
| `game` | OK | 6.0 s |
| `chantier-12 (deux contrôleurs de domaine : réplication sens par sens, KCC, PDC, mise en place et 6 pannes jouées au terminal avec neutralisations)` | OK | 55.2 s |
| `chantier-13 (chapitre 13 pilote : isolation des tirages d’origine, campagne, quota / redircmp / délégation / PSO, mise en place et 4 pannes jouées au terminal avec neutralisations, runas)` | OK | 50.1 s |
| `chantier-15 (chapitre 15 : isolation, campagne, stratégie d’audit gagnante, taille du journal, transfert d’événements ; mise en place et 9 pannes jouées au terminal avec contournements et neutralisations)` | OK | 9.7 s |
| `campaign (chapitres, périmètre, tirage, examen, déblocage, révision espacée ; campagne jouée en entier)` | OK | 27.1 s |
| `rewards (récompenses de niveau : piste, contrats en XP seulement, outils coupés en évaluation et en examen, second avis, cosmétiques, prestige)` | OK | 2.3 s |
| `report (fiche d’intervention : une fiche bien formée par panne, barème, plancher au seuil, mode guidé)` | OK | 34.5 s |
| `scoring (note /100, seuil 75, étoiles, temps cible par panne, niveaux 1/1/2/3/4 pannes)` | OK | 28.5 s |
| `combo (pannes composées + niveaux Admin 2 / Cyber 3 / Chaos 4)` | OK | 87.5 s |
| `course-links (liens de révision : table statique, hôte fixe)` | OK | 0.1 s |
| `lint-content (complétude, gabarits, couverture)` | OK | 0.1 s |
| `cli-parity (pannes réparables au terminal : net share, SMB, IIS)` | OK | 1.2 s |
| `ps-confirm (invites de confirmation PowerShell : SMB, carte réseau)` | OK | 0.7 s |
| `personas --quick (apprenants simulés : 0 anomalie, déterminisme)` | OK | 351.7 s |
| `progress (niveaux, XP, arbre, série, ticket du jour, objectifs, maîtrise, profils hostiles)` | OK | 1.4 s |
| `boot` | OK | 0.3 s |
| `web` | OK | 0.3 s |
| `ad` | OK | 0.4 s |
| `ssh` | OK | 0.2 s |
| `addressing (plan d’adressage attendu : cohérent avec le monde sain, IP uniques, bails DHCP)` | OK | 0.5 s |

## Sécurité

| Test | Résultat | Durée |
|---|---|---|
| `fuzz-term (entrées hostiles sur 6 terminaux)` | OK | 1.0 s |
| `security-ui (prototype, HTML hostile, import, CSP)` | OK | 1.5 s |
| `profile-corrupt (stockage navigateur corrompu ou hostile)` | OK | 8.9 s |

## Émulateurs

| Test | Résultat | Durée |
|---|---|---|
| `emu-win` | OK | 0.4 s |
| `emu-ps` | OK | 0.3 s |
| `emu-lx` | OK | 0.3 s |
| `emu-ssh` | OK | 0.2 s |
| `emu-ios` | OK | 0.2 s |
| `ios-edge` | OK | 0.2 s |
| `term` | OK | 0.0 s |
| `ios-fixes` | OK | 5.7 s |
| `l2-cli (EtherChannel / Spanning Tree)` | OK | 0.3 s |
| `cmdhelp (aide-mémoire : index issu des registres réels, descriptions complètes, chaque exemple exécuté sans « commande introuvable »)` | OK | 12.2 s |
| `lx-groups (usermod / gpasswd / adduser, masque ACL de setfacl)` | OK | 0.4 s |
| `sql-cli (console MariaDB : comptes, GRANT, réparation de lx_db_access)` | OK | 0.3 s |

## Réparation au terminal

| Test | Résultat | Durée |
|---|---|---|
| `cli-sweep-lx (pannes Linux × variantes réparées avec de vraies commandes : nano, chmod, systemctl, ufw, setfacl, mysql…)` | OK | 15.1 s |
| `cli-sweep-ios (pannes Cisco × variantes réparées en configuration IOS, différence show running-config)` | OK | 30.1 s |
| `sweep-coverage (neutralisation des balayages terminal : couverture retirée, recette cassée → rouge)` | OK | 154.3 s |
| `audit-win-cli (commandes réelles Windows : émulées, signalées ou absentes à tort)` | OK | 0.3 s |

## Interface

| Test | Résultat | Durée |
|---|---|---|
| `smoke-all` | OK | 123.8 s |
| `regress-ui (modale au-dessus du bureau)` | OK | 3.8 s |
| `hosts-edit (fichier hosts depuis une session standard : notepad <chemin> en console admin, explorateur, Exécuter en tant qu’administrateur)` | OK | 6.5 s |
| `mmc-nav (double-clic sur un dossier du volet central d’une console MMC ; pool DHCP et propriétés de l’étendue)` | OK | 5.8 s |
| `verify-strict (clôture prouvée par le test qui échouait : écran affiché ≠ preuve ; favoris Intranet / Google du navigateur)` | OK | 3.3 s |
| `resume (ticket interrompu par un rechargement : reprise proposée, chronomètre conservé)` | OK | 4.2 s |
| `events-ui (panneau Messages, téléphone et QCM, deuxième ticket, collègue, responsable)` | OK | 10.5 s |
| `challenge (défi entre élèves : même code = même incident ; panne mystère : un essai par jour)` | OK | 10.7 s |
| `desk-clicks (icônes du bureau cliquables, menus contextuels sous le pointeur, Ouvrir avec → Bloc-notes, redémarrage sans roue figée)` | OK | 9.8 s |
| `infra-patch (fiche de l’infra : onglet Brassage, prises et ports attendus)` | OK | 2.0 s |
| `rig-labels (baie : pas d’étiquette sur les ports de commutateur, port débrassé affiché libre)` | OK | 2.6 s |
| `perfect-preview (aperçu de l’animation du 100 au-dessus de la fenêtre de choix du thème)` | OK | 2.1 s |
| `exams-ui (fenêtre d’examen : pastilles, Commencer, Refaire le même, Ticket suivant)` | OK | 3.1 s |
| `ui-audit (audit graphique : éléments recouverts, menus du clic droit, fenêtres, écrans bloqués, débordements, sur tous les écrans et toutes les applications)` | OK | 169.4 s |
| `bugreport (bouton « Bug ? » : rapport copiable, cause non affichée, données décodables)` | OK | 2.1 s |
| `sweep (toutes les pannes × 2 graines, 3 modes)` | OK | 183.1 s |
| `home-tour` | OK | 13.6 s |
| `ecrans (barre et carte de 1024 à 1920, menu d’équipement, illustrations, grades, panneau d’avatar, aspect d’origine)` | OK | 21.4 s |
| `phone (390×844, 844×390, 320×640, tactile : rien hors de l’écran, liste des équipements, clavier virtuel et barre de touches, nano et vi, double appui, appui long, rotation)` | OK | 32.5 s |
| `keyboard (sans souris : fenêtres, onglets, carte, menus, câblage, sortie d’un terminal)` | OK | 6.9 s |
| `entry (écran d’entrée 3D : absent en navigateur piloté / #legacy, calques, écrans matrix3d, carte plate, clavier, reduced-motion, coût de la boucle, bandeau d’accueil et chats cachés)` | OK | 53.8 s |
| `rewards-ui (piste, apparence, contrats, voyants de liaison, ping rapide, historique, second avis, paliers d’astreinte, prestige, #legacy)` | OK | 19.4 s |
| `chantier-12-ui (chapitre 12 : SRV-DC3 sur la carte de ses missions et nulle part ailleurs, promotion et journaux à l’écran, clôture)` | OK | 32.6 s |
| `chantier-13-ui (chapitre 13 : parcours de sécurisation à part, mise en place, console runas depuis PC-ADM, clôture par le cahier de tests)` | OK | 9.9 s |
| `chantier-15-ui (chapitre 15 : la mise en place entière à la souris, éditeur de GPO, abonnements, journal Événements transférés, clôture)` | OK | 32.8 s |
| `campaign-ui (accueil à trois entrées, chantier, carte du périmètre, fiche d’intervention, examen, déblocage, #legacy)` | OK | 50.3 s |
| `themes-debrief (accueil, 8 thèmes, animations du 100, débrief, liens de cours)` | OK | 24.6 s |
| `scenario-import` | OK | 5.9 s |
| `dhcp-auth` | OK | 4.8 s |
| `progress-ui (carrière, arbre, coffre-fort, carnet, débrief XP, ticket du jour, sauvegarde)` | OK | 23.2 s |
| `infra (identifiants copiables, plan d’adressage, copie presse-papiers, mode évaluation)` | OK | 5.1 s |
| `cmdhelp-ui (bouton Aide-mémoire : cmd, PowerShell, Linux, IOS ; recherche ; insertion sans exécution)` | OK | 8.0 s |
| `home-tour 1280×720` | OK | 13.4 s |
| `themes-debrief 1280×720` | OK | 24.7 s |
| `home-tour 1024×768` | OK | 13.9 s |
| `themes-debrief 1024×768` | OK | 24.7 s |

## Réparation graphique

| Test | Résultat | Durée |
|---|---|---|
| `gui-sweep-neutral (neutralisation : recette non jouée → le balayage graphique vire au rouge)` | OK | 10.9 s |
| `gestion-app (D-103 : application de gestion de SRV-FIC, un parcours par cause + neutralisation)` | OK | 100.1 s |
| `gui-sweep-win (pannes Windows / AD / GPO / DHCP / DNS / IIS / partages × variantes réparées par clics dans les vraies consoles)` | OK | 525.1 s |

## Consoles Windows

| Test | Résultat | Durée |
|---|---|---|
| `win1` | OK | 1.6 s |
| `win2` | OK | 2.1 s |
| `win3` | OK | 4.0 s |
| `win4` | OK | 2.5 s |
| `win5` | OK | 4.9 s |
| `win6` | OK | 7.4 s |
| `win7` | OK | 5.9 s |
| `win8` | OK | 6.3 s |
| `win9` | OK | 6.6 s |
| `win10` | OK | 3.5 s |
| `win11` | OK | 7.6 s |

## Réseau

| Test | Résultat | Durée |
|---|---|---|
| `net1` | OK | 46.3 s |
| `net2` | OK | 7.1 s |
| `colomiers-map (carte du site, panne EtherChannel)` | OK | 1.8 s |

## Baie / physique

| Test | Résultat | Durée |
|---|---|---|
| `rig1` | OK | 2.1 s |
| `rig3` | OK | 5.3 s |
| `rig4` | OK | 2.7 s |
| `rig-sites (câble débranché à Bordeaux et à Ramonville : réparé par la vue physique)` | OK | 4.6 s |
| `rig2:phys_eth` | OK | 11.9 s |
| `rig2:phys_power` | OK | 11.8 s |
| `rig2:phys_screen` | OK | 11.9 s |
| `rig2:phys_mon` | OK | 12.0 s |
| `rig2:phys_source` | OK | 12.2 s |
| `rig2:phys_wall` | OK | 12.7 s |
| `rig2:phys_patch` | OK | 16.2 s |

## pfSense

| Test | Résultat | Durée |
|---|---|---|
| `pfw1` | OK | 6.7 s |
| `pfw3` | OK | 9.3 s |
| `proxy (pages Squid / squidGuard / Options Internet)` | OK | 18.3 s |
| `proxy-sweep (17 pannes proxy × variantes réparées par clics dans l’interface pfSense et les Options Internet)` | OK | 264.3 s |
| `proxy-faults (réparations par l’interface)` | OK | 31.7 s |
| `snort-faults (réparations par l’interface Snort)` | OK | 139.7 s |
| `pfw2:pf_lan_norule` | OK | 7.8 s |
| `pfw2:pf_dmz_rule` | OK | 7.0 s |
| `pfw2:pf_dmz_alias` | OK | 7.2 s |
| `pfw2:pf_nat_outbound` | OK | 8.5 s |
| `pfw2:pf_portfwd` | OK | 7.2 s |
| `pfw2:pf_gateway` | OK | 7.1 s |
| `pfw2:pf_static_route` | OK | 7.9 s |
| `pfw2:pf_ipsec_p1` | OK | 7.1 s |
| `pfw2:pf_ipsec_p2` | OK | 7.2 s |
| `pfw2:pf_ipsec_rules` | OK | 7.8 s |
| `pfw2:vpn_wanrule` | OK | 7.8 s |
| `pfw2:vpn_access` | OK | 7.9 s |
| `pfw2:vpn_routes` | OK | 6.5 s |
| `pfw2:vpn_connect` | OK | 6.5 s |

## Singe (aléatoire)

| Test | Résultat | Durée |
|---|---|---|
| `monkey graine 1 1440×900` | OK | 58.5 s |
| `monkey graine 2 1280×720` | OK | 57.4 s |
| `monkey graine 3 1920×1080` | OK | 109.5 s |
| `monkey graine 4 1024×768` | OK | 73.3 s |
| `monkey graine 5 1440×900` | OK | 74.6 s |

## Ce que la batterie ne couvre pas

- Le test « singe » est aléatoire (graines fixes, donc rejouable) : il détecte les erreurs JS, pas les incohérences de contenu.
- Les sorties de commandes et Event ID marqués « à vérifier » (`docs/A-VERIFIER.md`) ne peuvent pas être validés automatiquement : ils attendent des captures de référence.
- Aucun test de rendu pixel : la fidélité visuelle se juge à l’œil face aux captures.
