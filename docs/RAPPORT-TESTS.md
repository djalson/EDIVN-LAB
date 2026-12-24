# Rapport de tests

_Généré par `node tests/all.js` — 2026-12-23 22:31 UTC · durée 1753 s_

**Résultat : 175 / 175 réussis.**

Critères : code retour 0, aucune erreur JS de page (`PAGEERR`/`CONSOLE`), aucun `TypeError`/`ReferenceError`/`✗` dans la sortie, motif attendu présent quand défini.

## Moteur

| Test | Résultat | Durée |
|---|---|---|
| `assert-world (identité, adressage, DNS, terminaux)` | OK | 0.6 s |
| `real-commands (commandes réelles : avis « non gérée », chiffrement IOS, switchport, findstr, applets AD)` | OK | 0.7 s |
| `no-crash (aucune commande ne fait planter un terminal : toutes machines, toutes pannes)` | OK | 263.5 s |
| `regress (bugs déjà corrigés)` | OK | 1.0 s |
| `retired (variantes retirées du jeu : jamais tirées, contenu conservé, neutralisation)` | OK | 23.0 s |
| `win-unsupported (D-99 Windows : commandes réelles sûres de leur existence → « non gérée par le simulateur », un contrôle par commande + neutralisation)` | OK | 0.3 s |
| `real-catalog (deuxième passe : liste indépendante de commandes Windows réelles, contre-exemples, applets DHCP / DNS / pare-feu ajoutées)` | OK | 0.7 s |
| `ios-real (3 179 commandes Cisco réelles : exécutées ou « non gérées », jamais refusées ; les fautes de frappe le restent)` | OK | 3.5 s |
| `ios-noeffect (D-99/D-111 : avis « sans effet dans le simulateur » quand il est vrai, absent quand il serait faux)` | OK | 0.8 s |
| `ios-parcours (D-66/D-93 : pannes de redondance et OSPF, du ticket à la clôture par les terminaux ; clôture sur ping refusée avec motif ; neutralisation)` | OK | 11.1 s |
| `hsrp (passerelle redondante de Colomiers : élection, préemption, bascule, adresse et MAC virtuelles ; pannes hsrp_* réparées au terminal jusqu’à la clôture, contournements reconnus, mise en place tirée en premier)` | OK | 2.8 s |
| `lx-impact (D-109 : le terminal Linux marque reboot / poweroff / arrêt de service ; needsReboot neutralisé)` | OK | 1.2 s |
| `impact-net (règle par le résultat : stop puis start du même service = 0 ; reboot jamais remboursé ; Linux, cmd, PowerShell, interface)` | OK | 3.2 s |
| `invariants (toutes pannes × variantes : pas d’auto-réparation, un écran affiché ne clôture rien, ticket signé par le bon utilisateur, session fermée sur une panne de connexion)` | OK | 149.5 s |
| `hints-commands (les commandes citées dans les indices et solutions existent dans le simulateur)` | OK | 4.5 s |
| `calendar (dates et heures du jeu : toutes les pannes se comportent pareil à une autre date)` | OK | 158.0 s |
| `events (événements en partie : fréquence, panne ajoutée obligatoire et réparable, QCM du téléphone, échéance du responsable)` | OK | 30.3 s |
| `personas-text (personnalités : le ton change, aucun élément technique du ticket n’est perdu)` | OK | 0.5 s |
| `exams (examens : série fixe de tickets différents par chapitre, suivant / refaire le même, badge à 100 %)` | OK | 91.7 s |
| `dns-cache-ttl (cache DNS client : TTL de l’enregistrement ; dns_cache ne se répare plus tout seul)` | OK | 3.0 s |
| `unproven-timed (panne irréparable retirée de tous les tirages ; pannes proxy revenues en chronométré ; liste vidée → revient)` | OK | 115.1 s |
| `codes-audit (D-106 : registre des codes d’erreur, masquage, audit statique + exécution, neutralisation)` | OK | 0.2 s |
| `build-guard (livrable autonome : toute ressource externe arrête la construction ; neutralisation)` | OK | 1.6 s |
| `faults` | OK | 87.9 s |
| `validate` | OK | 90.1 s |
| `game` | OK | 5.2 s |
| `chantier-12 (deux contrôleurs de domaine : réplication sens par sens, KCC, PDC, mise en place et 6 pannes jouées au terminal avec neutralisations)` | OK | 52.9 s |
| `chantier-13 (chapitre 13 : isolation des tirages d’origine, campagne, quota / redircmp / délégation / PSO, mise en place et 4 pannes jouées au terminal avec neutralisations, runas)` | OK | 44.2 s |
| `chantier-14 (chapitre 14 : isolation, campagne, moteur LAPS / gMSA / robocopy, mise en place et 13 pannes jouées au terminal, contournements, chemin conseillé sans fausse manipulation)` | OK | 24.9 s |
| `chantier-15 (chapitre 15 : isolation, campagne, stratégie d’audit gagnante, taille du journal, transfert d’événements ; mise en place et 9 pannes jouées au terminal avec contournements et neutralisations)` | OK | 9.9 s |
| `chantier-16 (déploiement WDS : codes PXE, relais, option 60, images, pilotes, jonction, mains libres ; mise en place et 11 pannes jouées au terminal avec neutralisations)` | OK | 53.7 s |
| `chantier-17 (incidents de sécurité : couche 2, interception, LLMNR, chiffrement, persistance ; mise en place et 12 incidents joués au terminal, faux remèdes reconnus)` | OK | 10.4 s |
| `campaign (chapitres, périmètre, tirage, examen, déblocage, révision espacée ; campagne jouée en entier)` | OK | 21.3 s |
| `rewards (récompenses de niveau : piste, contrats en XP seulement, outils coupés en évaluation et en examen, second avis, cosmétiques, prestige)` | OK | 1.6 s |
| `report (fiche d’intervention : une fiche bien formée par panne, barème, plancher au seuil, mode guidé)` | OK | 31.1 s |
| `coherence 1/4 (chaque ticket : machines, adresses, partages et messages cités présents à l’écran ; fausses réponses de la fiche crédibles et jamais défendables)` | OK | 24.2 s |
| `coherence 2/4 (chaque ticket : machines, adresses, partages et messages cités présents à l’écran ; fausses réponses de la fiche crédibles et jamais défendables)` | OK | 25.8 s |
| `coherence 3/4 (chaque ticket : machines, adresses, partages et messages cités présents à l’écran ; fausses réponses de la fiche crédibles et jamais défendables)` | OK | 24.5 s |
| `coherence 4/4 (chaque ticket : machines, adresses, partages et messages cités présents à l’écran ; fausses réponses de la fiche crédibles et jamais défendables)` | OK | 22.7 s |
| `closing 1/4 (fin de chaque situation : refaire l’essai du ticket après correction le clôt, un test sans rapport ne le clôt pas)` | OK | 8.8 s |
| `closing 2/4 (fin de chaque situation : refaire l’essai du ticket après correction le clôt, un test sans rapport ne le clôt pas)` | OK | 9.5 s |
| `closing 3/4 (fin de chaque situation : refaire l’essai du ticket après correction le clôt, un test sans rapport ne le clôt pas)` | OK | 7.7 s |
| `closing 4/4 (fin de chaque situation : refaire l’essai du ticket après correction le clôt, un test sans rapport ne le clôt pas)` | OK | 9.9 s |
| `scoring (note /100, seuil 75, étoiles, temps cible par panne, niveaux 1/1/2/3/4 pannes)` | OK | 27.3 s |
| `combo (pannes composées + niveaux Admin 2 / Cyber 3 / Chaos 4)` | OK | 78.7 s |
| `course-links (liens de révision : table statique, hôte fixe)` | OK | 0.2 s |
| `lint-code (ESLint : variable jamais déclarée, clé en double, code mort dans src/)` | OK | 6.5 s |
| `lint-content (complétude, gabarits, couverture)` | OK | 0.2 s |
| `cli-parity (pannes réparables au terminal : net share, SMB, IIS)` | OK | 1.4 s |
| `ps-confirm (invites de confirmation PowerShell : SMB, carte réseau)` | OK | 0.7 s |
| `personas --quick (apprenants simulés : 0 anomalie, déterminisme)` | OK | 346.0 s |
| `progress (niveaux, XP, arbre, série, ticket du jour, objectifs, maîtrise, profils hostiles)` | OK | 1.3 s |
| `boot` | OK | 0.3 s |
| `web` | OK | 0.2 s |
| `ad` | OK | 0.4 s |
| `ssh` | OK | 0.3 s |
| `addressing (plan d’adressage attendu : cohérent avec le monde sain, IP uniques, bails DHCP)` | OK | 0.5 s |

## Émulateurs

| Test | Résultat | Durée |
|---|---|---|
| `ufw-real (ufw comparé au vrai ufw 0.36.2 : plus de mille commandes, puis ce que chaque règle laisse passer)` | OK | 5.7 s |
| `drives (lecteurs réseau P:, S:, R: dans l’invite de commandes et PowerShell : dir, cd, lecture, écriture avec les droits du serveur, réseau coupé)` | OK | 0.4 s |
| `diag-cmds (commandes de diagnostic en lecture seule : routes, voisins, statistiques DHCP, forêt, rôles FSMO, ports err-disabled)` | OK | 0.4 s |
| `emu-win` | OK | 0.5 s |
| `emu-ps` | OK | 0.4 s |
| `emu-lx` | OK | 0.2 s |
| `emu-ssh` | OK | 0.3 s |
| `emu-ios` | OK | 0.3 s |
| `ios-edge` | OK | 0.3 s |
| `term` | OK | 0.0 s |
| `ios-fixes` | OK | 5.5 s |
| `l2-cli (EtherChannel / Spanning Tree)` | OK | 0.4 s |
| `cmdhelp (aide-mémoire : index issu des registres réels, descriptions complètes, chaque exemple exécuté sans « commande introuvable »)` | OK | 18.0 s |
| `lx-groups (usermod / gpasswd / adduser, masque ACL de setfacl)` | OK | 0.6 s |
| `lx-debian13 (commandes jouées sur un vrai Debian 13.8 : même sortie, mot pour mot)` | OK | 77.0 s |
| `sql-cli (console MariaDB : comptes, GRANT, réparation de lx_db_access)` | OK | 0.3 s |

## Sécurité

| Test | Résultat | Durée |
|---|---|---|
| `fuzz-term (entrées hostiles sur 6 terminaux)` | OK | 1.1 s |
| `security-ui (prototype, HTML hostile, import, CSP)` | OK | 1.9 s |
| `profile-corrupt (stockage navigateur corrompu ou hostile)` | OK | 9.2 s |

## Réparation au terminal

| Test | Résultat | Durée |
|---|---|---|
| `cli-sweep-lx (pannes Linux × variantes réparées avec de vraies commandes : nano, chmod, systemctl, ufw, setfacl, mysql…)` | OK | 13.9 s |
| `cli-sweep-ios (pannes Cisco × variantes réparées en configuration IOS, différence show running-config)` | OK | 32.1 s |
| `sweep-coverage (neutralisation des balayages terminal : couverture retirée, recette cassée → rouge)` | OK | 87.3 s |
| `audit-win-cli (commandes réelles Windows : émulées, signalées ou absentes à tort)` | OK | 0.7 s |

## Interface

| Test | Résultat | Durée |
|---|---|---|
| `smoke-all` | OK | 133.2 s |
| `regress-ui (modale au-dessus du bureau)` | OK | 4.3 s |
| `hosts-edit (fichier hosts depuis une session standard : notepad <chemin> en console admin, explorateur, Exécuter en tant qu’administrateur)` | OK | 6.6 s |
| `mmc-nav (double-clic sur un dossier du volet central d’une console MMC ; pool DHCP et propriétés de l’étendue)` | OK | 5.7 s |
| `verify-strict (clôture prouvée par le test qui échouait : écran affiché ≠ preuve ; favoris du navigateur)` | OK | 3.5 s |
| `resume (ticket interrompu par un rechargement : reprise proposée, chronomètre conservé)` | OK | 4.3 s |
| `events-ui (panneau Messages, téléphone et QCM, deuxième ticket, collègue, responsable)` | OK | 10.6 s |
| `challenge (défi entre élèves : même code = même incident ; panne mystère : un essai par jour)` | OK | 9.2 s |
| `desk-clicks (icônes du bureau cliquables, menus contextuels sous le pointeur, Ouvrir avec → Bloc-notes, redémarrage sans roue figée)` | OK | 10.0 s |
| `infra-patch (fiche de l’infra : onglet Brassage, prises et ports attendus)` | OK | 1.9 s |
| `rig-labels (baie : pas d’étiquette sur les ports de commutateur, port débrassé affiché libre)` | OK | 2.9 s |
| `perfect-preview (aperçu de l’animation du 100 au-dessus de la fenêtre de choix du thème)` | OK | 2.2 s |
| `exams-ui (fenêtre d’examen : pastilles, Commencer, Refaire le même, Ticket suivant)` | OK | 3.2 s |
| `ui-audit (audit graphique : éléments recouverts, menus du clic droit, fenêtres, écrans bloqués, débordements, sur tous les écrans et toutes les applications)` | OK | 178.0 s |
| `bugreport (bouton « Bug ? » : rapport copiable, cause non affichée, données décodables)` | OK | 2.0 s |
| `sweep (toutes les pannes × 2 graines, 3 modes)` | OK | 102.1 s |
| `home-tour` | OK | 13.3 s |
| `ecrans (barre et carte de 1024 à 1920, menu d’équipement, illustrations, grades, panneau d’avatar, aspect d’origine)` | OK | 21.1 s |
| `next-ticket (fin d’un ticket hors campagne : ticket suivant, rejouer, retour à l’accueil)` | OK | 10.3 s |
| `tour-end (tutoriel joué à la souris, ordinateur et téléphone : étapes lisibles, lecteurs réseau, preuve, retour à l’accueil avec les modes)` | OK | 31.1 s |
| `phone (390×844, 844×390, 320×640, tactile : rien hors de l’écran, liste des équipements, clavier virtuel et barre de touches, nano et vi, double appui, appui long, rotation)` | OK | 32.1 s |
| `keyboard (sans souris : fenêtres, onglets, carte, menus, câblage, sortie d’un terminal)` | OK | 6.8 s |
| `entry (écran d’entrée 3D : absent en navigateur piloté / #legacy, calques, écrans matrix3d, carte plate, clavier, reduced-motion, coût de la boucle, bandeau d’accueil et chats cachés)` | OK | 67.2 s |
| `rewards-ui (piste, apparence, contrats, voyants de liaison, ping rapide, historique, second avis, paliers d’astreinte, prestige, #legacy)` | OK | 19.1 s |
| `chantier-12-ui (chapitre 12 : SRV-DC3 sur la carte de ses missions et nulle part ailleurs, promotion et journaux à l’écran, clôture)` | OK | 43.4 s |
| `chantier-13-ui (chapitre 13 : parcours de sécurisation à part, mise en place, console runas depuis PC-ADM, clôture par le cahier de tests)` | OK | 9.7 s |
| `ad-windows (Active Directory à la souris : délégation de contrôle, Éditeur d’attributs, Centre d’administration AD ; chapitre 13 entier et ses 4 pannes)` | OK | 74.1 s |
| `chantier-14-ui (chapitre 14 : éditeur de stratégie, connexion « .\Administrateur », Planificateur de tâches, Bloc-notes, onglet LAPS)` | OK | 66.6 s |
| `chantier-15-ui (chapitre 15 : la mise en place entière à la souris, éditeur de GPO, abonnements, journal Événements transférés, clôture)` | OK | 35.1 s |
| `chantier-16-ui (chapitre 16 : console WDS, WSIM et PC-NEUF, mise en place à la souris jusqu’au poste dans le domaine, pannes à l’écran)` | OK | 140.9 s |
| `chantier-17-ui (chapitre 17 : éditeur de GPO, pfSense, PuTTY et sa clé changée, journal de PC-02, clôture à la souris)` | OK | 78.6 s |
| `campaign-ui (accueil à trois entrées, chantier, carte du périmètre, fiche d’intervention, examen, déblocage, #legacy)` | OK | 49.6 s |
| `themes-debrief (accueil, 8 thèmes, animations du 100, débrief, liens de cours)` | OK | 24.7 s |
| `scenario-import` | OK | 5.8 s |
| `dhcp-auth` | OK | 4.8 s |
| `progress-ui (carrière, arbre, coffre-fort, carnet, débrief XP, ticket du jour, sauvegarde)` | OK | 23.2 s |
| `infra (identifiants copiables, plan d’adressage, copie presse-papiers, mode évaluation)` | OK | 4.9 s |
| `cmdhelp-ui (bouton Aide-mémoire : cmd, PowerShell, Linux, IOS ; recherche ; insertion sans exécution)` | OK | 7.7 s |
| `home-tour 1280×720` | OK | 12.9 s |
| `themes-debrief 1280×720` | OK | 24.4 s |
| `home-tour 1024×768` | OK | 13.1 s |
| `themes-debrief 1024×768` | OK | 24.2 s |

## Réparation graphique

| Test | Résultat | Durée |
|---|---|---|
| `gui-sweep-neutral (neutralisation : recette non jouée → le balayage graphique vire au rouge)` | OK | 12.3 s |
| `gestion-app (D-103 : application de gestion de SRV-FIC, un parcours par cause + neutralisation)` | OK | 99.5 s |
| `gui-sweep-win (pannes Windows / AD / GPO / DHCP / DNS / IIS / partages × variantes réparées par clics dans les vraies consoles)` | OK | 517.4 s |

## Consoles Windows

| Test | Résultat | Durée |
|---|---|---|
| `win1` | OK | 1.6 s |
| `win2` | OK | 2.0 s |
| `win3` | OK | 3.9 s |
| `win4` | OK | 2.4 s |
| `win5` | OK | 4.8 s |
| `win6` | OK | 7.2 s |
| `win7` | OK | 5.8 s |
| `win8` | OK | 6.2 s |
| `win9` | OK | 6.5 s |
| `win10` | OK | 3.6 s |
| `win11` | OK | 7.6 s |

## Réseau

| Test | Résultat | Durée |
|---|---|---|
| `net1` | OK | 24.2 s |
| `net2` | OK | 7.0 s |
| `colomiers-map (carte du site, panne EtherChannel)` | OK | 1.8 s |

## Baie / physique

| Test | Résultat | Durée |
|---|---|---|
| `rig1` | OK | 2.0 s |
| `rig3` | OK | 5.3 s |
| `rig4` | OK | 2.7 s |
| `rig-sites (câble débranché à Bordeaux et à Ramonville : réparé par la vue physique)` | OK | 4.7 s |
| `rig2:phys_eth` | OK | 11.9 s |
| `rig2:phys_power` | OK | 11.8 s |
| `rig2:phys_screen` | OK | 11.8 s |
| `rig2:phys_mon` | OK | 11.9 s |
| `rig2:phys_source` | OK | 12.0 s |
| `rig2:phys_wall` | OK | 12.7 s |
| `rig2:phys_patch` | OK | 16.1 s |

## pfSense

| Test | Résultat | Durée |
|---|---|---|
| `pfw1` | OK | 6.6 s |
| `pfw3` | OK | 9.3 s |
| `proxy (pages Squid / squidGuard / Options Internet)` | OK | 18.0 s |
| `proxy-sweep (17 pannes proxy × variantes réparées par clics dans l’interface pfSense et les Options Internet)` | OK | 260.9 s |
| `proxy-faults (réparations par l’interface)` | OK | 31.4 s |
| `snort-faults (réparations par l’interface Snort)` | OK | 137.8 s |
| `pfw2:pf_lan_norule` | OK | 7.6 s |
| `pfw2:pf_dmz_rule` | OK | 6.9 s |
| `pfw2:pf_dmz_alias` | OK | 7.2 s |
| `pfw2:pf_nat_outbound` | OK | 8.5 s |
| `pfw2:pf_portfwd` | OK | 6.9 s |
| `pfw2:pf_gateway` | OK | 7.0 s |
| `pfw2:pf_static_route` | OK | 7.6 s |
| `pfw2:pf_ipsec_p1` | OK | 7.0 s |
| `pfw2:pf_ipsec_p2` | OK | 7.0 s |
| `pfw2:pf_ipsec_rules` | OK | 7.6 s |
| `pfw2:vpn_wanrule` | OK | 7.6 s |
| `pfw2:vpn_access` | OK | 7.7 s |
| `pfw2:vpn_routes` | OK | 6.4 s |
| `pfw2:vpn_connect` | OK | 6.3 s |

## Singe (aléatoire)

| Test | Résultat | Durée |
|---|---|---|
| `monkey graine 1 1440×900` | OK | 58.0 s |
| `monkey graine 2 1280×720` | OK | 56.3 s |
| `monkey graine 3 1920×1080` | OK | 107.5 s |
| `monkey graine 4 1024×768` | OK | 69.5 s |
| `monkey graine 5 1440×900` | OK | 72.5 s |

## Ce que la batterie ne couvre pas

- Le test « singe » est aléatoire (graines fixes, donc rejouable) : il détecte les erreurs JS, pas les incohérences de contenu.
- Les sorties de commandes et Event ID marqués « à vérifier » (`docs/A-VERIFIER.md`) ne peuvent pas être validés automatiquement : ils attendent des captures de référence.
- Aucun test de rendu pixel : la fidélité visuelle se juge à l’œil face aux captures.
