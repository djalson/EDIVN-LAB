#!/usr/bin/env node
/* ============================================================================
   Batterie de tests complète — une seule commande :
     node tests/all.js            construit, puis lance tout (≈ 10–15 min)
     node tests/all.js --quick    sans le test « singe » ni les graines multiples
     node tests/all.js --only=pfw  ne lance que les tests dont le nom contient « pfw »
   Un test réussit si : code retour 0, aucun marqueur d'erreur dans sa sortie
   (PAGEERR, TypeError, ReferenceError, SyntaxError, « ✗ », « ERREUR ») et, quand
   il est défini, le motif attendu `expect` apparaît dans la sortie.
   Rapport écrit dans docs/RAPPORT-TESTS.md. Code retour ≠ 0 si au moins un échec.
   ============================================================================ */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const QUICK = process.argv.includes('--quick');
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
/* --fast : palier rapide (quelques minutes) à lancer après chaque modification ; la batterie complète reste la référence avant livraison. */
const FAST = process.argv.includes('--fast');
const FASTSET = /^(lint-code|drives |tour-end |next-ticket |ufw-real|no-crash|ecrans |phone |keyboard |real-commands|real-catalog|assert-world|invariants|hints-commands|calendar|resume|events|events-ui|challenge|personas-text|desk-clicks|exams-ui|perfect-preview|rig-labels|infra-patch|dns-cache-ttl|hosts-edit|mmc-nav|verify-strict|bugreport|regress |game$|progress |campaign|chantier-1[2-9]|report |coherence |closing |rewards|lint-content|course-links|codes-audit|addressing|boot$|web$|ad$|ssh$|emu-|term$|ios-edge$|regress-ui|home-tour$|win1$|pfw1$|rig1$|infra )/;

const BAD = /PAGEERR|TypeError|ReferenceError|SyntaxError|✗|ERREUR|Cannot read prop|is not a function|is not defined/;
const T = [];
/* t(groupe, nom, [args], options) — options : expect (RegExp), allowBad (RegExp d'exceptions), timeout (s) */
const t = (group, name, args, o) => T.push(Object.assign({ group, name, args, timeout: 240 }, o || {}));

/* --- 1. Construction et moteur (Node, sans navigateur) --- */
t('Moteur', 'assert-world (identité, adressage, DNS, terminaux)', ['tests/assert-world.js'], { expect: /0 échec/ });
t('Moteur', 'real-commands (commandes réelles : avis « non gérée », chiffrement IOS, switchport, findstr, applets AD)', ['tests/real-commands.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'no-crash (aucune commande ne fait planter un terminal : toutes machines, toutes pannes)', ['tests/no-crash.js'], { timeout: 900, expect: /0 plantage/ });
t('Moteur', 'regress (bugs déjà corrigés)', ['tests/regress.js'], { expect: /0 échec/ });
t('Moteur', 'retired (variantes retirées du jeu : jamais tirées, contenu conservé, neutralisation)', ['tests/retired.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'win-unsupported (D-99 Windows : commandes réelles sûres de leur existence → « non gérée par le simulateur », un contrôle par commande + neutralisation)', ['tests/win-unsupported.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'real-catalog (deuxième passe : liste indépendante de commandes Windows réelles, contre-exemples, applets DHCP / DNS / pare-feu ajoutées)', ['tests/real-catalog.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'ios-real (3 179 commandes Cisco réelles : exécutées ou « non gérées », jamais refusées ; les fautes de frappe le restent)', ['tests/ios-real.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'ios-noeffect (D-99/D-111 : avis « sans effet dans le simulateur » quand il est vrai, absent quand il serait faux)', ['tests/ios-noeffect.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'ios-parcours (D-66/D-93 : pannes de redondance et OSPF, du ticket à la clôture par les terminaux ; clôture sur ping refusée avec motif ; neutralisation)', ['tests/ios-parcours.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'hsrp (passerelle redondante de Colomiers : élection, préemption, bascule, adresse et MAC virtuelles ; pannes hsrp_* réparées au terminal jusqu’à la clôture, contournements reconnus, mise en place tirée en premier)', ['tests/hsrp.js'], { expect: / 0 échec/ });
t('Émulateurs', 'ufw-real (ufw comparé au vrai ufw 0.36.2 : plus de mille commandes, puis ce que chaque règle laisse passer)', ['tests/ufw-real.js'], { expect: / 0 échec/ });
t('Émulateurs', 'drives (lecteurs réseau P:, S:, R: dans l’invite de commandes et PowerShell : dir, cd, lecture, écriture avec les droits du serveur, réseau coupé)', ['tests/drives.js'], { expect: / 0 échec/ });
t('Émulateurs', 'diag-cmds (commandes de diagnostic en lecture seule : routes, voisins, statistiques DHCP, forêt, rôles FSMO, ports err-disabled)', ['tests/diag-cmds.js'], { expect: / 0 échec/ });
t('Moteur', 'lx-impact (D-109 : le terminal Linux marque reboot / poweroff / arrêt de service ; needsReboot neutralisé)', ['tests/lx-impact.js'], { expect: /^OK/m });
t('Moteur', 'impact-net (règle par le résultat : stop puis start du même service = 0 ; reboot jamais remboursé ; Linux, cmd, PowerShell, interface)', ['tests/impact-net.js'], { expect: /^OK/m });
t('Moteur', 'invariants (toutes pannes × variantes : pas d’auto-réparation, un écran affiché ne clôture rien, ticket signé par le bon utilisateur, session fermée sur une panne de connexion)', ['tests/invariants.js'], { timeout: 900, expect: /^OK/m });
t('Moteur', 'hints-commands (les commandes citées dans les indices et solutions existent dans le simulateur)', ['tests/hints-commands.js'], { expect: /^OK/m });
t('Moteur', 'calendar (dates et heures du jeu : toutes les pannes se comportent pareil à une autre date)', ['tests/calendar.js'], { timeout: 900, expect: /^OK/m });
t('Moteur', 'events (événements en partie : fréquence, panne ajoutée obligatoire et réparable, QCM du téléphone, échéance du responsable)', ['tests/events.js'], { timeout: 900, expect: /^OK/m });
t('Moteur', 'personas-text (personnalités : le ton change, aucun élément technique du ticket n’est perdu)', ['tests/personas-text.js'], { expect: /^OK/m });
t('Moteur', 'exams (examens : série fixe de tickets différents par chapitre, suivant / refaire le même, badge à 100 %)', ['tests/exams.js'], { timeout: 600, expect: /^OK/m });
t('Moteur', 'dns-cache-ttl (cache DNS client : TTL de l’enregistrement ; dns_cache ne se répare plus tout seul)', ['tests/dns-cache-ttl.js'], { expect: /^OK/m });
t('Moteur', 'unproven-timed (panne irréparable retirée de tous les tirages ; pannes proxy revenues en chronométré ; liste vidée → revient)', ['tests/unproven-timed.js'], { expect: /^OK/m });
t('Moteur', 'codes-audit (D-106 : registre des codes d’erreur, masquage, audit statique + exécution, neutralisation)', ['tests/codes-audit.js'], { expect: /^OK/m });
t('Moteur', 'build-guard (livrable autonome : toute ressource externe arrête la construction ; neutralisation)', ['tests/build-guard.js'], { timeout: 300, expect: /0 échec/ });
t('Moteur', 'faults', ['tests/faults.js'], { timeout: 900, expect: /(\d+)\/\1 pannes valides, 0 erreur/ });
t('Moteur', 'validate', ['tests/validate.js'], { timeout: 900, expect: /double import refusé/ });
t('Moteur', 'game', ['tests/game.js'], { expect: /OK/ });
t('Moteur', 'chantier-12 (deux contrôleurs de domaine : réplication sens par sens, KCC, PDC, mise en place et 6 pannes jouées au terminal avec neutralisations)', ['tests/chantier-12.js'], { timeout: 300, expect: /, 0 échec/ });
t('Moteur', 'chantier-13 (chapitre 13 : isolation des tirages d’origine, campagne, quota / redircmp / délégation / PSO, mise en place et 4 pannes jouées au terminal avec neutralisations, runas)', ['tests/chantier-13.js'], { timeout: 300, expect: /, 0 échec/ });
t('Moteur', 'chantier-14 (chapitre 14 : isolation, campagne, moteur LAPS / gMSA / robocopy, mise en place et 13 pannes jouées au terminal, contournements, chemin conseillé sans fausse manipulation)', ['tests/chantier-14.js'], { timeout: 180, expect: /✓ \d+\/\d+ contrôles du chapitre 14/ });
t('Moteur', 'chantier-15 (chapitre 15 : isolation, campagne, stratégie d’audit gagnante, taille du journal, transfert d’événements ; mise en place et 9 pannes jouées au terminal avec contournements et neutralisations)', ['tests/chantier-15.js'], { timeout: 300, expect: /, 0 échec/ });
t('Moteur', 'chantier-16 (déploiement WDS : codes PXE, relais, option 60, images, pilotes, jonction, mains libres ; mise en place et 11 pannes jouées au terminal avec neutralisations)', ['tests/chantier-16.js'], { timeout: 600, expect: /, 0 échec/ });
t('Moteur', 'chantier-17 (incidents de sécurité : couche 2, interception, LLMNR, chiffrement, persistance ; mise en place et 12 incidents joués au terminal, faux remèdes reconnus)', ['tests/chantier-17.js'], { timeout: 300, expect: /, 0 échec/ });
t('Moteur', 'campaign (chapitres, périmètre, tirage, examen, déblocage, révision espacée ; campagne jouée en entier)', ['tests/campaign.js'], { timeout: 600, expect: /, 0 échec/ });
t('Moteur', 'rewards (récompenses de niveau : piste, contrats en XP seulement, outils coupés en évaluation et en examen, second avis, cosmétiques, prestige)', ['tests/rewards.js'], { timeout: 120, expect: /, 0 échec/ });
t('Moteur', 'report (fiche d’intervention : une fiche bien formée par panne, barème, plancher au seuil, mode guidé)', ['tests/report.js'], { timeout: 600, expect: /, 0 échec/ });
[0, 1, 2, 3].forEach(k => t('Moteur', 'coherence ' + (k + 1) + '/4 (chaque ticket : machines, adresses, partages et messages cités présents à l’écran ; fausses réponses de la fiche crédibles et jamais défendables)', ['tests/coherence.js', '--part=' + k + '/4'], { timeout: 600, expect: /, 0 échec/ }));
[0, 1, 2, 3].forEach(k => t('Moteur', 'closing ' + (k + 1) + '/4 (fin de chaque situation : refaire l’essai du ticket après correction le clôt, un test sans rapport ne le clôt pas)', ['tests/closing.js', '--part=' + k + '/4'], { timeout: 600, expect: /, 0 échec/ }));
t('Moteur', 'scoring (note /100, seuil 75, étoiles, temps cible par panne, niveaux 1/1/2/3/4 pannes)', ['tests/scoring.js'], { timeout: 600, expect: /^OK$/m });
t('Moteur', 'combo (pannes composées + niveaux Admin 2 / Cyber 3 / Chaos 4)', ['tests/combo.js', '16'], { timeout: 900, expect: /0 échec/ });
t('Moteur', 'course-links (liens de révision : table statique, hôte fixe)', ['tests/course-links.js'], { expect: /^OK$/m });
t('Moteur', 'lint-code (ESLint : variable jamais déclarée, clé en double, code mort dans src/)', ['tests/lint-code.js'], { expect: /0 défaut relevé/ });
t('Moteur', 'lint-content (complétude, gabarits, couverture)', ['tests/lint-content.js'], { expect: /aucune anomalie bloquante/ });
t('Sécurité', 'fuzz-term (entrées hostiles sur 6 terminaux)', ['tests/fuzz-term.js'], { expect: /0 exception/, timeout: 400 });
t('Sécurité', 'security-ui (prototype, HTML hostile, import, CSP)', ['tests/ui/security.js']);
t('Sécurité', 'profile-corrupt (stockage navigateur corrompu ou hostile)', ['tests/ui/profile-corrupt.js'], { expect: /8 profils et listes/ });
t('Moteur', 'cli-parity (pannes réparables au terminal : net share, SMB, IIS)', ['tests/cli-parity.js'], { expect: /0 échec/ });
t('Moteur', 'ps-confirm (invites de confirmation PowerShell : SMB, carte réseau)', ['tests/ps-confirm.js'], { expect: /, 0 ko/ });
t('Moteur', 'personas --quick (apprenants simulés : 0 anomalie, déterminisme)', ['tests/personas.js', '--quick', '--out', require('os').tmpdir() + '/personas-quick.md'], { timeout: 600, expect: /0 anomalie/ });
t('Moteur', 'progress (niveaux, XP, arbre, série, ticket du jour, objectifs, maîtrise, profils hostiles)', ['tests/progress.js'], { expect: /0 échec/ });
t('Moteur', 'boot', ['tests/boot.js']);
t('Moteur', 'web', ['tests/web.js']);
t('Moteur', 'ad', ['tests/ad.js']);
t('Moteur', 'ssh', ['tests/ssh.js']);
/* --- 2. Émulateurs de terminal --- */
['emu-win', 'emu-ps', 'emu-lx', 'emu-ssh', 'emu-ios', 'ios-edge', 'term'].forEach(n => t('Émulateurs', n, ['tests/' + n + '.js']));
t('Émulateurs', 'ios-fixes', ['tests/ios-fixes.js'], { expect: /Tout OK/ });
t('Émulateurs', 'l2-cli (EtherChannel / Spanning Tree)', ['tests/l2-cli.js'], { expect: /0 échec/ });
t('Moteur', 'addressing (plan d’adressage attendu : cohérent avec le monde sain, IP uniques, bails DHCP)', ['tests/addressing.js'], { expect: /0 échec/ });
t('Réparation au terminal', 'cli-sweep-lx (pannes Linux × variantes réparées avec de vraies commandes : nano, chmod, systemctl, ufw, setfacl, mysql…)', ['tests/cli-sweep-lx.js'], { expect: /0 échec/, timeout: 900 });
t('Réparation au terminal', 'cli-sweep-ios (pannes Cisco × variantes réparées en configuration IOS, différence show running-config)', ['tests/cli-sweep-ios.js'], { expect: /0 échec/, timeout: 900 });
t('Réparation au terminal', 'sweep-coverage (neutralisation des balayages terminal : couverture retirée, recette cassée → rouge)', ['tests/sweep-coverage.js'], { timeout: 900, expect: /0 échec/ });
t('Réparation au terminal', 'audit-win-cli (commandes réelles Windows : émulées, signalées ou absentes à tort)', ['tests/audit-win-cli.js'], { expect: /0 absentes/ });
t('Émulateurs', 'cmdhelp (aide-mémoire : index issu des registres réels, descriptions complètes, chaque exemple exécuté sans « commande introuvable »)', ['tests/cmdhelp.js'], { expect: /0 échec/ });
t('Émulateurs', 'lx-groups (usermod / gpasswd / adduser, masque ACL de setfacl)', ['tests/lx-groups.js'], { expect: /0 échec/ });
t('Émulateurs', 'lx-debian13 (commandes jouées sur un vrai Debian 13.8 : même sortie, mot pour mot)', ['tests/lx-debian13.js'], { timeout: 400, expect: /, 0 échec/ });
t('Émulateurs', 'sql-cli (console MariaDB : comptes, GRANT, réparation de lx_db_access)', ['tests/sql-cli.js'], { expect: /0 échec/ });

/* --- 3. Interface (Chromium / Playwright) --- */
t('Interface', 'smoke-all', ['tests/ui/smoke-all.js'], { timeout: 600 });
t('Interface', 'regress-ui (modale au-dessus du bureau)', ['tests/ui/regress.js']);
t('Interface', 'hosts-edit (fichier hosts depuis une session standard : notepad <chemin> en console admin, explorateur, Exécuter en tant qu’administrateur)', ['tests/ui/hosts-edit.js'], { expect: /tout passe/ });
t('Interface', 'mmc-nav (double-clic sur un dossier du volet central d’une console MMC ; pool DHCP et propriétés de l’étendue)', ['tests/ui/mmc-nav.js'], { expect: /tout passe/ });
t('Interface', 'verify-strict (clôture prouvée par le test qui échouait : écran affiché ≠ preuve ; favoris du navigateur)', ['tests/ui/verify-strict.js'], { expect: /tout passe/ });
t('Interface', 'resume (ticket interrompu par un rechargement : reprise proposée, chronomètre conservé)', ['tests/ui/resume.js'], { expect: /tout passe/ });
t('Interface', 'events-ui (panneau Messages, téléphone et QCM, deuxième ticket, collègue, responsable)', ['tests/ui/events.js'], { expect: /tout passe/ });
t('Interface', 'challenge (défi entre élèves : même code = même incident ; panne mystère : un essai par jour)', ['tests/ui/challenge.js'], { expect: /tout passe/ });
t('Interface', 'desk-clicks (icônes du bureau cliquables, menus contextuels sous le pointeur, Ouvrir avec → Bloc-notes, redémarrage sans roue figée)', ['tests/ui/desk-clicks.js'], { expect: /tout passe/ });
t('Interface', 'infra-patch (fiche de l’infra : onglet Brassage, prises et ports attendus)', ['tests/ui/infra-patch.js'], { expect: /tout passe/ });
t('Interface', 'rig-labels (baie : pas d’étiquette sur les ports de commutateur, port débrassé affiché libre)', ['tests/ui/rig-labels.js'], { expect: /tout passe/ });
t('Interface', 'perfect-preview (aperçu de l’animation du 100 au-dessus de la fenêtre de choix du thème)', ['tests/ui/perfect-preview.js'], { expect: /tout passe/ });
t('Interface', 'exams-ui (fenêtre d’examen : pastilles, Commencer, Refaire le même, Ticket suivant)', ['tests/ui/exams-ui.js'], { expect: /tout passe/ });
t('Interface', 'ui-audit (audit graphique : éléments recouverts, menus du clic droit, fenêtres, écrans bloqués, débordements, sur tous les écrans et toutes les applications)', ['tests/ui/ui-audit.js'], { timeout: 900, expect: /tout passe/ });
t('Interface', 'bugreport (bouton « Bug ? » : rapport copiable, cause non affichée, données décodables)', ['tests/ui/bugreport.js'], { expect: /tout passe/ });
t('Interface', 'sweep (toutes les pannes × 2 graines, 3 modes)', ['tests/ui/sweep.js'], { timeout: 1200, expect: /pannes × 2 graines/ });
t('Réparation graphique', 'gui-sweep-neutral (neutralisation : recette non jouée → le balayage graphique vire au rouge)', ['tests/ui/gui-sweep-neutral.js'], { timeout: 600, expect: /0 échec/ });
t('Réparation graphique', 'gestion-app (D-103 : application de gestion de SRV-FIC, un parcours par cause + neutralisation)', ['tests/ui/gestion-app.js'], { timeout: 900, expect: /0 échec/ });
t('Réparation graphique', 'gui-sweep-win (pannes Windows / AD / GPO / DHCP / DNS / IIS / partages × variantes réparées par clics dans les vraies consoles)', ['tests/ui/gui-sweep-win.js'], { timeout: 2400, expect: /, 0 à reprendre,/ });
t('Interface', 'home-tour', ['tests/ui/home-tour.js']);
t('Interface', 'ecrans (barre et carte de 1024 à 1920, menu d’équipement, illustrations, grades, panneau d’avatar, aspect d’origine)', ['tests/ui/ecrans.js'], { timeout: 300, expect: /^OK$/m });
t('Interface', 'next-ticket (fin d’un ticket hors campagne : ticket suivant, rejouer, retour à l’accueil)', ['tests/ui/next-ticket.js'], { expect: /tout passe/ });
t('Interface', 'tour-end (tutoriel joué à la souris, ordinateur et téléphone : étapes lisibles, lecteurs réseau, preuve, retour à l’accueil avec les modes)', ['tests/ui/tour-end.js'], { timeout: 300, expect: /^OK$/m });
t('Interface', 'phone (390×844, 844×390, 320×640, tactile : rien hors de l’écran, liste des équipements, clavier virtuel et barre de touches, nano et vi, double appui, appui long, rotation)', ['tests/ui/phone.js'], { timeout: 300, expect: /^OK$/m });
t('Interface', 'keyboard (sans souris : fenêtres, onglets, carte, menus, câblage, sortie d’un terminal)', ['tests/ui/keyboard.js'], { timeout: 300, expect: /^OK$/m });
t('Interface', 'entry (écran d’entrée 3D : absent en navigateur piloté / #legacy, calques, écrans matrix3d, carte plate, clavier, reduced-motion, coût de la boucle, bandeau d’accueil et chats cachés)', ['tests/ui/entry.js'], { timeout: 300, expect: /^OK$/m });
t('Interface', 'rewards-ui (piste, apparence, contrats, voyants de liaison, ping rapide, historique, second avis, paliers d’astreinte, prestige, #legacy)', ['tests/ui/rewards.js'], { timeout: 300, expect: /^OK récompenses$/m });
t('Interface', 'chantier-12-ui (chapitre 12 : SRV-DC3 sur la carte de ses missions et nulle part ailleurs, promotion et journaux à l’écran, clôture)', ['tests/ui/chantier-12.js'], { timeout: 300, expect: /^OK chapitre 12/m });
t('Interface', 'chantier-13-ui (chapitre 13 : parcours de sécurisation à part, mise en place, console runas depuis PC-ADM, clôture par le cahier de tests)', ['tests/ui/chantier-13.js'], { timeout: 300, expect: /^OK chapitre 13/m });
t('Interface', 'ad-windows (Active Directory à la souris : délégation de contrôle, Éditeur d’attributs, Centre d’administration AD ; chapitre 13 entier et ses 4 pannes)', ['tests/ui/ad-windows.js'], { timeout: 300, expect: /^OK ad-windows$/m });
t('Interface', 'chantier-14-ui (chapitre 14 : éditeur de stratégie, connexion « .\\Administrateur », Planificateur de tâches, Bloc-notes, onglet LAPS)', ['tests/ui/chantier-14.js'], { timeout: 300, expect: /^OK chapitre 14/m });
t('Interface', 'chantier-15-ui (chapitre 15 : la mise en place entière à la souris, éditeur de GPO, abonnements, journal Événements transférés, clôture)', ['tests/ui/chantier-15.js'], { timeout: 300, expect: /^OK chapitre 15/m });
t('Interface', 'chantier-16-ui (chapitre 16 : console WDS, WSIM et PC-NEUF, mise en place à la souris jusqu’au poste dans le domaine, pannes à l’écran)', ['tests/ui/chantier-16.js'], { timeout: 400, expect: /OK chapitre 16/ });
t('Interface', 'chantier-17-ui (chapitre 17 : éditeur de GPO, pfSense, PuTTY et sa clé changée, journal de PC-02, clôture à la souris)', ['tests/ui/chantier-17.js'], { timeout: 300, expect: /^OK chapitre 17/m });
t('Interface', 'campaign-ui (accueil à trois entrées, chantier, carte du périmètre, fiche d’intervention, examen, déblocage, #legacy)', ['tests/ui/campaign.js'], { timeout: 300, expect: /^OK campagne$/m });
t('Interface', 'themes-debrief (accueil, 8 thèmes, animations du 100, débrief, liens de cours)', ['tests/ui/themes-debrief.js'], { timeout: 300, expect: /^OK$/m });
t('Interface', 'scenario-import', ['tests/ui/scenario-import.js']);
t('Interface', 'dhcp-auth', ['tests/ui/dhcp-auth.js']);
for (let i = 1; i <= 11; i++) t('Consoles Windows', 'win' + i, ['tests/ui/win' + i + '.js']);
t('Réseau', 'net1', ['tests/ui/net1.js'], { allowBad: /CONSOLE/, timeout: 600 });   // net1 journalise des erreurs OpenVPN simulées
t('Réseau', 'net2', ['tests/ui/net2.js']);
[1, 3, 4].forEach(i => t('Baie / physique', 'rig' + i, ['tests/ui/rig' + i + '.js']));
t('Baie / physique', 'rig-sites (câble débranché à Bordeaux et à Ramonville : réparé par la vue physique)', ['tests/ui/rig-sites.js'], { expect: /^OK rig-sites$/m });
['phys_eth', 'phys_power', 'phys_screen', 'phys_mon', 'phys_source', 'phys_wall', 'phys_patch']
  .forEach(f => t('Baie / physique', 'rig2:' + f, ['tests/ui/rig2.js', f], { expect: /après ping: \["resolved"\]|après geste: \["(fixed|resolved)"\]/ }));
t('pfSense', 'pfw1', ['tests/ui/pfw1.js']);
t('pfSense', 'pfw3', ['tests/ui/pfw3.js']);
t('pfSense', 'proxy (pages Squid / squidGuard / Options Internet)', ['tests/ui/proxy.js']);
t('pfSense', 'proxy-sweep (17 pannes proxy × variantes réparées par clics dans l’interface pfSense et les Options Internet)', ['tests/ui/proxy-sweep.js'], { timeout: 900, expect: /, 0 à reprendre$/m });
t('pfSense', 'proxy-faults (réparations par l’interface)', ['tests/ui/proxy-faults.js']);
t('pfSense', 'snort-faults (réparations par l’interface Snort)', ['tests/ui/snort-faults.js']);
t('Réseau', 'colomiers-map (carte du site, panne EtherChannel)', ['tests/ui/colomiers-map.js']);
t('Interface', 'progress-ui (carrière, arbre, coffre-fort, carnet, débrief XP, ticket du jour, sauvegarde)', ['tests/ui/progress.js'], { timeout: 300 });
t('Interface', 'infra (identifiants copiables, plan d’adressage, copie presse-papiers, mode évaluation)', ['tests/ui/infra.js'], { timeout: 180 });
t('Interface', 'cmdhelp-ui (bouton Aide-mémoire : cmd, PowerShell, Linux, IOS ; recherche ; insertion sans exécution)', ['tests/ui/cmdhelp.js'], { timeout: 180 });
['pf_lan_norule', 'pf_dmz_rule', 'pf_dmz_alias', 'pf_nat_outbound', 'pf_portfwd', 'pf_gateway', 'pf_static_route',
  'pf_ipsec_p1', 'pf_ipsec_p2', 'pf_ipsec_rules', 'vpn_wanrule', 'vpn_access', 'vpn_routes', 'vpn_connect']
  .forEach(f => t('pfSense', 'pfw2:' + f, ['tests/ui/pfw2.js', f], { expect: /statut final \[ '(fixed|resolved)' \]|non couverte/ }));
if (!QUICK) {
  [['1', '6', '80', '1440', '900'], ['2', '6', '80', '1280', '720'], ['3', '8', '120', '1920', '1080'], ['4', '6', '100', '1024', '768'], ['5', '10', '60', '1440', '900']]
    .forEach(a => t('Singe (aléatoire)', 'monkey graine ' + a[0] + ' ' + a[3] + '×' + a[4], ['tests/ui/monkey.js'].concat(a), { timeout: 900 }));
  [['1280', '720'], ['1024', '768']].forEach(a => { t('Interface', 'home-tour ' + a.join('×'), ['tests/ui/home-tour.js'].concat(a)); t('Interface', 'themes-debrief ' + a.join('×'), ['tests/ui/themes-debrief.js'].concat(a), { timeout: 300, expect: /^OK$/m }); });
}

/* --- exécution --- */
const sel = T.filter(x => (!ONLY || (x.group + ' ' + x.name).toLowerCase().includes(ONLY.toLowerCase())) && (!FAST || FASTSET.test(x.name)));
console.log('Construction…');
const b = spawnSync('node', ['build.js'], { cwd: ROOT, encoding: 'utf8' });
if (b.status !== 0) { console.error(b.stdout + b.stderr); process.exit(2); }
console.log((b.stdout || '').trim().split('\n').pop());
const res = []; const t0 = Date.now();
/* --jobs=N : N tests à la fois (défaut 1). Un test qui échoue pendant un passage en parallèle est rejoué seul à la fin :
   la charge de la machine ne doit pas faire échouer un test d'interface sensible au temps. */
const JOBS = Math.max(1, +((process.argv.find(a => a.startsWith('--jobs=')) || '').slice(7)) || 1);
const judge = (x, r, out, sec) => {
  const why = [];
  if (r.timedOut) why.push('délai dépassé (' + x.timeout + ' s)');
  else if (r.status !== 0) why.push('code retour ' + r.status);
  const lines = out.split('\n').filter(l => BAD.test(l) || (!x.allowBad && /^CONSOLE /.test(l)));
  const real = lines.filter(l => !(x.allowBad && x.allowBad.test(l)));
  if (real.length) why.push('marqueur d’erreur : ' + real[0].trim().slice(0, 140));
  if (x.expect && !x.expect.test(out)) why.push('sortie attendue absente : ' + x.expect);
  return { x, ok: why.length === 0, why, sec, out };
};
const runOne = (x, slow) => new Promise(resolve => {
  const s0 = Date.now(); let out = ''; let timedOut = false; const c = require('child_process').spawn('node', x.args, { cwd: ROOT });
  const to = setTimeout(() => { timedOut = true; c.kill('SIGKILL'); }, x.timeout * 1000 * (slow ? 2 : 1));
  c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
  c.on('close', code => { clearTimeout(to); resolve(judge(x, { status: code, timedOut }, out, ((Date.now() - s0) / 1000).toFixed(1))); });
});
const report = (r, i, note) => { console.log(((i + 1) + '/' + sel.length).padStart(7) + '  ' + (r.ok ? 'OK  ' : 'ÉCHEC') + '  ' + r.x.group + ' · ' + r.x.name + '  (' + r.sec + ' s)' + (note || '') + (r.ok ? '' : '\n         → ' + r.why.join(' ; '))); };
(async () => {
  const slots = new Array(sel.length); let next = 0, done = 0;
  const worker = async () => { while (next < sel.length) { const i = next++; const r = await runOne(sel[i], JOBS > 1); slots[i] = r; done++; if (r.ok || JOBS === 1) report(r, i); else console.log(((i + 1) + '/' + sel.length).padStart(7) + '  à rejouer seul  ' + r.x.group + ' · ' + r.x.name); } };
  await Promise.all(Array.from({ length: JOBS }, worker));
  if (JOBS > 1) for (let i = 0; i < slots.length; i++) if (!slots[i].ok) { slots[i] = await runOne(sel[i], false); report(slots[i], i, '  [rejoué seul]'); }
  slots.forEach(r => { res.push(r); if (!r.ok) fs.writeFileSync(path.join(ROOT, 'tests', '.echec-' + r.x.name.replace(/[^a-z0-9]+/gi, '_') + '.log'), r.out); });

/* --- rapport --- */
const nOK = res.filter(r => r.ok).length, nKO = res.length - nOK, dur = ((Date.now() - t0) / 1000).toFixed(0);
const groups = {}; res.forEach(r => { (groups[r.x.group] = groups[r.x.group] || []).push(r); });
let md = '# Rapport de tests\n\n_Généré par `node tests/all.js' + (QUICK ? ' --quick' : '') + (ONLY ? ' --only=' + ONLY : '') + '` — ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC · durée ' + dur + ' s_\n\n';
md += '**Résultat : ' + nOK + ' / ' + res.length + ' réussis' + (nKO ? ', ' + nKO + ' en échec' : '') + '.**\n\n';
md += 'Critères : code retour 0, aucune erreur JS de page (`PAGEERR`/`CONSOLE`), aucun `TypeError`/`ReferenceError`/`✗` dans la sortie, motif attendu présent quand défini.\n';
Object.keys(groups).forEach(g => {
  md += '\n## ' + g + '\n\n| Test | Résultat | Durée |\n|---|---|---|\n';
  groups[g].forEach(r => { md += '| `' + r.x.name + '` | ' + (r.ok ? 'OK' : '**ÉCHEC** — ' + r.why.join(' ; ').replace(/\|/g, '/')) + ' | ' + r.sec + ' s |\n'; });
});
md += '\n## Ce que la batterie ne couvre pas\n\n- Le test « singe » est aléatoire (graines fixes, donc rejouable) : il détecte les erreurs JS, pas les incohérences de contenu.\n- Les sorties de commandes et Event ID marqués « à vérifier » (`docs/A-VERIFIER.md`) ne peuvent pas être validés automatiquement : ils attendent des captures de référence.\n- Aucun test de rendu pixel : la fidélité visuelle se juge à l’œil face aux captures.\n';
if (!FAST && !ONLY) fs.writeFileSync(path.join(ROOT, 'docs', 'RAPPORT-TESTS.md'), md);   /* un passage partiel n'écrase pas le rapport de référence */
console.log('\n' + nOK + '/' + res.length + ' OK' + (nKO ? ' — ' + nKO + ' ÉCHEC(S)' : '') + ' en ' + dur + ' s' + (FAST || ONLY ? '' : ' → docs/RAPPORT-TESTS.md'));
process.exit(nKO ? 1 : 0);
})();
