# Historique des versions

## 3.1.0 — décembre 2026

La campagne d'origine ne change pas : mêmes 11 chapitres, mêmes tirages, et une sauvegarde de la version en ligne se recharge telle quelle. Le chapitre 10 gagne quatre pannes HSRP (191 pannes en tout).

### Parcours Sécurisation : six chapitres, 61 missions
Ces chapitres s'ouvrent quand la campagne d'origine est terminée. Chacun commence par une **mise en place** (tu construis le service), puis tire des pannes posées sur ce que tu viens de construire. Une partie des pannes vient d'incidents vécus en TP, les autres sont des classiques. Rien de tout cela n'entre dans les tirages d'origine.

- **Chapitre 12, deux contrôleurs de domaine** (6 pannes) : promotion d'un second contrôleur, réplication sens par sens avec une copie de l'annuaire par contrôleur, `repadmin`, `nltest`, `-Server`.
- **Chapitre 13, le moindre privilège** (4 pannes) : délégation, quota de jonction, comptes d'administration séparés, stratégies de mot de passe affinées. Assistant Délégation de contrôle, onglets avancés et Centre d'administration Active Directory (`dsac`).
- **Chapitre 14, secrets et comptes de service** (13 pannes) : Windows LAPS et l'ancien LAPS, comptes de service gérés (gMSA), tâches planifiées, `robocopy`, comptes et groupes locaux.
- **Chapitre 15, voir et prouver** (9 pannes) : stratégie d'audit calculée (GPO, audit avancé, `auditpol`), taille du journal Sécurité, transfert d'événements vers un collecteur (`wecutil`, `winrm`, `wevtutil`).
- **Chapitre 16, déployer les postes** (11 pannes) : WDS, images, fichier de réponses, pilotes, relais DHCP, et un poste nu qui démarre par le réseau, s'installe et rejoint le domaine. Console WDS et WSIM.
- **Chapitre 17, incidents de sécurité** (12 pannes) : DHCP snooping, inspection ARP, LLMNR, clé SSH changée, rançongiciel, persistance sur un serveur. Point de vue du défenseur : aucune commande d'attaque n'est jouable.
- Le chapitre 13 suit maintenant l'examen du 12. Une partie qui avait déjà réussi la mise en place du 13 le garde ouvert.
- Mécanique commune : `docs/CHANTIERS.md`.

### HSRP au chapitre 10
- Deux routeurs à Colomiers et une passerelle virtuelle : élection, préemption, bascule, versions 1 et 2 calculées par le moteur. `show standby` détaillé ou `brief`, adresse MAC virtuelle visible sur les postes et sur les commutateurs. Une mise en place (`hsrp_setup`) et trois pannes (`hsrp_priority`, `hsrp_preempt`, `hsrp_gateway`).

### Commandes contrôlées contre de vraies machines
- **Une commande qui existe n'est plus traitée de faute de frappe.** Si le simulateur ne la gère pas, il le dit : « commande réelle non gérée par le simulateur ». Cela vaut pour Windows, Debian et Cisco.
- **Debian 13.8** : 856 commandes jouées sur une vraie machine, sorties rejouées par les tests. bash exécute vraiment les scripts (`if`, `for`, `while`, `case`, fonctions, `$(…)`, redirections, `set -e`). `apt` 3, `tar`, `useradd`, `pgrep`, `sha256sum`, `diff` et d'autres. `ll`, `last` et `file` ne répondent plus : une Debian 13 de base ne les a pas.
- **ufw et curl réécrits** d'après les vrais programmes (ufw 0.36.2, curl 8.14.1) : plus de 1 000 commandes ufw rejouées et comparées par les tests. `ufw allow 22` remplace un `deny 22` existant, `limit` laisse passer, `reject` donne une connexion refusée, `insert` refuse une position qui n'existe pas. `sshd` lit aussi `/etc/ssh/sshd_config.d` et garde la première valeur d'une option.
- **Cisco IOS 15** : 3 179 commandes essayées sur 2960, 3560 et 2911, dont 1 044 agissent. `service password-encryption`, `show interfaces switchport`, `show ip interface`, `show cdp`, et la forme `no` de nombreuses commandes.
- **Windows** : `find`, `findstr`, redirections (`>nul`, `2>&1`), `runas` comme vraie ouverture de session, `icacls` et `gpupdate` conformes aux captures, `Get-ChildItem -Recurse` et `-Filter`, `del`, `Remove-Item`, `Copy-Item`, `net user` et `net group` sur un contrôleur.
- **Diagnostic en lecture seule** : `Get-NetRoute`, `Get-NetNeighbor`, `Get-DhcpServerv4ScopeStatistics`, `Get-DhcpServerInDC`, `Get-ADDefaultDomainPasswordPolicy`, `Get-ADForest`, `Invoke-GPUpdate`, `netdom query fsmo`, `show interfaces status err-disabled`. Chaque sortie se calcule depuis l'état du réseau.
- **PowerShell, erreurs corrigées** : un filtre entre accolades était ignoré et renvoyait tous les comptes ; une action après un tube ne traitait que le premier objet ; un « ; » dans `@{…}` coupait la commande ; un tube vide affichait une erreur ; `Get-DhcpServerv4Lease` montrait l'adresse MAC à la place de l'adresse IP.
- **Quatre plantages de terminal** corrigés : `ip route add default via …` sans `dev`, applets Active Directory sans les outils, `Test-Connection` sans cible, `show interfaces description`. Un test vérifie désormais qu'aucune commande ne fait planter un terminal.

### Tutoriel
- Fenêtre agrandie, centrée et illustrée ; elle affiche elle-même l'écran dont elle parle, sur ordinateur et sur téléphone.
- Le ticket parle de dossiers partagés : ils sont maintenant visibles dans « Ce PC », avec une croix rouge tant que le réseau est coupé. Une fois le câble rebranché, le jeu dit quel geste prouve la réparation.
- À la fin, retour à l'accueil avec les trois modes présentés (Campagne, Astreinte, Bac à sable), un bouton pour chacun.

### Tickets, fiche et clôture
- **Chaque ticket relu** : 78 réécrits. Une machine, une adresse, un partage ou un message cité existe à l'écran, et la panne s'y voit comme la personne la décrit.
- **Questionnaire** : les fausses réponses sont écrites pour chaque panne. Elles collent au symptôme, et l'enquête permet de les écarter. La bonne réponse ne se repère plus à sa longueur.
- **Clôture** : refaire l'essai du ticket suffit à le clore, et un test sans rapport ne suffit plus. Un ping ne prouve plus un accès SSH ni une GPO. Pour Snort, rejouer l'attaque de contrôle compte enfin comme preuve ; pour les droits et les sauvegardes Linux, c'est le fichier enregistré.
- La ligne « Pour clôturer » dit quoi refaire, et depuis quelle machine.
- **Fin d'un ticket** en astreinte ou en bac à sable : « Ticket suivant » quand il est réussi, « Rejouer cet incident » sinon.

### Fenêtres Windows
- **Lecteurs réseau** : P:, S: et R: apparaissent dans « Ce PC » et dans l'arborescence de tous les postes du domaine, avec leur vrai état. Ils répondent aussi dans l'invite de commandes et dans PowerShell (`dir S:`, `cd /d S:\`, `echo … > S:\note.txt`), avec les droits de partage et NTFS du serveur.
- Boîtes de dialogue au clavier : premier champ prêt, `Entrée` valide, `Échap` annule, et le clavier revient à la fenêtre d'où tu viens.
- Nouvelles fenêtres : Planificateur de tâches, onglet LAPS, abonnements et Événements transférés, audit dans l'éditeur de GPO. Les groupes locaux se modifient.
- Observateur d'événements : colonne « Mots clés » et vraie catégorie pour le journal Sécurité.
- Terminaux : ce qui est tapé pendant qu'une commande tourne est gardé et rejoué à l'invite suivante ; le texte se sélectionne et se copie, les erreurs PowerShell sont en rouge.
- Menu Démarrer : la recherche accepte les noms de programme (`cmd`, `eventvwr.msc`, `dsa.msc`).

### Écran d'entrée et visuel en 3D
- **Écran d'entrée** : un bureau d'administrateur la nuit, un avatar à composer (sweat, teint, coiffure) et un chat endormi. Images rendues sous Blender et embarquées dans le fichier : rien n'est téléchargé. Désactivable avec `#sans-entree`. Modèles de Quaternius (CC0), voir `docs/CREDITS.md`.
- **Tout le jeu suit la même direction** : accueil, maquettes des sites et des chapitres, équipements de la carte, carrière, débrief.
- **Écran de jeu** : barre du haut sur une ligne, bouton « Clôturer le ticket » plus discret, carte sans barre de défilement.
- La fiche d'intervention laisse voir le résultat de la dernière commande avant de s'ouvrir.

### Un PC modeste suffit
- Réglage **Graphismes** (Auto, Complets, Légers) avec bascule automatique. L'entrée est affichée par la carte graphique, avec un repli sans elle.
- « Jouer » répond tout de suite, l'accueil classe les pannes en moins de 30 ms, les animations sont plus courtes.
- Relevé d'images par seconde dans « Outils et options » (ou `#fps`).

### Téléphone et clavier
- **Téléphone** : une colonne, ticket, carte et équipements en plein écran tour à tour, barre de touches pour les terminaux, deux appuis pour un double-clic, un appui long pour un clic droit.
- **Clavier seul** : carte, onglets, câblage, menus et fenêtres se pilotent sans souris.

### Tickets, indices et notes
- Tous les indices te tutoient, comme le reste du jeu.
- Une clôture refusée dit ce qui manque encore.
- Construire dans l'ordre, fermer une session ou supprimer son compte de test ne compte plus comme une fausse manipulation.
- « Cette nuit » ou « hier soir » dans un ticket correspondent aux heures des journaux.

### Dépôt
- Le jeu n'est publié en ligne que si les tests de `main` réussissent. Les tests vérifient que `dist/` correspond aux sources. Versions d'esbuild et de Playwright figées.
- `tests/lint-code.js` (ESLint) relit tout `src/` en quelques secondes : une variable jamais déclarée est trouvée avant qu'une commande ne plante.
- Relevés réels : `tests/lx-debian13.js`, `tests/ufw-real.js`, `tests/ios-real.js`. Un test par chapitre, au terminal et à la souris.
- `docs/A-VERIFIER.md` liste tous les détails non confirmés sur une vraie machine.
- `tools/vitrine.js` refait les images et la démonstration de `docs/img`.

## 3.0.1 — décembre 2026

### Corrigé
- **Comptes d'un poste partagé** (`ad_disabled`, `ad_locked`, `ad_pwd_expired`, `ad_acct_expired`) : quand le ticket venait de Jano Ribeiro, Jenny Lambert ou Liam Fontaine (PC-01), ou de Louison Berger ou Mathis Caron (PC-02), le poste s'ouvrait sur la session déjà active du titulaire (a.martin, b.durand) et le message d'erreur n'apparaissait jamais. Le poste démarre maintenant sur l'écran de connexion, avec le compte de l'auteur du ticket proposé (20 variantes concernées).
- `lx_ufw`, variante SSH : le ticket « SSH ne répond plus » était signé par Alice Martin (comptabilité) alors que la connexion testée part du poste d'administration ; il est désormais signé par l'informatique.
- `pf_static_route` : le ticket disait que « la direction » avait encore Internet, alors que les postes de la direction sont sur le même réseau que la comptabilité ; c'est le poste d'administration de l'informatique qui fonctionne encore.

### Tests
- `invariants` : la vérification « écran de connexion » tire plusieurs variantes et couvre les comptes des postes partagés ; la vérification « auteur du ticket » couvre PC-ADM et les comptes partagés.

## 3.0.0 — novembre 2026

### Nouveau
- **Campagne en 11 chapitres** : l'infrastructure s'agrandit à chaque examen réussi, de l'étage de bureaux aux 5 sites.
- **Accueil à trois entrées** : Campagne, Astreinte, Bac à sable (le jeu de la V2, inchangé).
- **Fiche d'intervention** après chaque ticket (cause racine + correction durable), prise en compte dans la note.
- **Examens de chapitre** : série fixe de tickets différents, « Refaire le même » / « Ticket suivant », badge à 100 %.
- **Récompenses de niveau** : contrats, outils de diagnostic, second avis, paliers d'astreinte, cosmétiques, insignes, prestige (sans effet sur la note).
- **Événements en cours de partie** : rappel d'un utilisateur, deuxième ticket, collègue, panne au téléphone, échéance du responsable.
- **Défi entre stagiaires** (code partagé = même incident) et **panne mystère du jour**.
- **Personnalités des utilisateurs** : le ton du ticket change, son contenu technique reste le même.
- **Fiche de l'infra** : onglets Plan d'adressage et Brassage (prise murale → port de commutateur, VLAN).
- 8 pannes simples à Bordeaux et Ramonville (179 → 187 pannes) ; 17 pannes proxy (Squid / SquidGuard) prouvées réparables.
- Bouton **« Bug ? »** : rapport copiable pour signaler un problème.
- **Publication sur GitHub Pages** : le jeu se lance directement dans le navigateur.

### Amélioré
- Barème : temps cible selon le niveau de la panne ; clôture validée seulement par le test qui échouait.
- Consoles MMC, Bloc-notes (`notepad <chemin>`, fichier hosts), menus contextuels, redémarrage, baie de brassage.
- Interface allégée : action principale bien visible, détails repliés.
- Reprise d'un ticket interrompu, calendrier du jeu (dates et heures crédibles).
- Relecture des 187 pannes : libellés, indices et contournements corrigés.

### Retiré
- Variante `multi_vitrine`, irréparable par l'interface, retirée de tous les tirages.

## 2.0.0 — octobre 2026

Bac à sable : niveaux Junior → Chaos, modes guidé / libre / évaluation chronométrée, 179 pannes, interfaces Windows, Windows Server, Debian, Cisco IOS, pfSense et baie de brassage, progression et thèmes. Sources importées dans ce dépôt le 10/11/2026.
