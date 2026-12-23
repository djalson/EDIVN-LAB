# Historique des versions

## Non publié — chapitre 17, « Incidents de sécurité »

### Nouveau
- **Chapitre 17, « Incidents de sécurité »** (parcours Sécurisation), du côté de la défense : détecter, contenir, corriger, prouver. Une mise en place (LLMNR, Spouleur du contrôleur, DHCP snooping et inspection ARP, mot de passe réversible, SSH par clé) et 12 incidents : `sec_partage_e`, `sec_spouleur`, `sec_dmz_contournee`, `sec_arp` (vécus), `sec_type7`, `sec_ssh_expose`, `sec_snooping_casse`, `sec_dhcp_pirate`, `sec_utilman`, `sec_llmnr`, `sec_rancon`, `sec_web_persistance` (classiques).
- **Couche 2 sur les commutateurs** : `ip dhcp snooping` (ports approuvés, option 82, table des liaisons), `ip arp inspection`, `ip source binding`, compteurs et messages de journal, d'après la documentation Cisco.
- **Intrus sur le réseau** : fausse box DHCP, réponses LLMNR, interception ARP avec clé SSH changée, rançongiciel qui chiffre tant qu'il n'est pas isolé, compte recréé par une tâche planifiée.
- Commandes : `sfc`, `Get-FileHash`, `Get-SmbSession`, `Get-SmbOpenFile`, `Close-SmbSession`, `net session`, `Remove-LocalUser`, `net user /delete`, `passwd`, `userdel`, `deluser`, `dpkg -S`, `ssh-keygen -R`, `-F` et `-l`. PuTTY affiche son alerte de sécurité quand une clé change.
- Le bouton « Options d'ergonomie » de l'écran d'accueil Windows fonctionne.

### Corrigé après avoir joué le chapitre à l'écran (mise en place, 12 incidents, examen)
- **`curl` réécrit** d'après curl 8.14.1 : options courtes groupées, redirections suivies seulement avec `-L`, `-s`, `-v`, `-o`, `-w`, `-m`, messages et codes exacts, sous Linux comme sous Windows.
- **Terminaux** : ce qui est tapé pendant qu'une commande tourne est gardé et rejoué à l'invite suivante, comme sur une vraie machine.
- **nano** : Ctrl + O puis Entrée enregistre même tapé très vite.
- **`sudo`** : l'effet d'une commande qui demande un mot de passe est attribué à cette commande dans le journal des actions, plus à la suivante.
- Journal SSH : processus `sshd-session`, numéros de processus et ports sources variés, empreinte de la clé, comme sur Debian 13. `ifdown` et `ifup` refusent une carte absente de `/etc/network/interfaces`.
- `ufw enable` ne pose sa question qu'à travers SSH, `ufw reset` demande confirmation et cite les six fichiers sauvegardés, comme ufw 0.36.2.
- Une machine se joint elle-même par 127.0.0.1. `sed` comprend `\t`. `Get-ChildItem` accepte le chemin d'un seul fichier.
- **`sshd`** lit `/etc/ssh/sshd_config.d/*.conf`, garde la première valeur d'une option et ignore les blocs `Match`, comme OpenSSH ; `sshd -t` nomme le fichier fautif.
- **Réseau Debian** : au redémarrage du service ou de la machine, une carte « auto » remonte ; une carte retirée du fichier reste éteinte après un redémarrage.
- `del` et `Remove-Item` acceptent un motif (`*.verrouille`), `del /s` les sous-dossiers, et `Get-ChildItem … | Remove-Item` fonctionne. `Remove-LocalUser` ne demande pas de confirmation.
- Cisco : `ip dhcp relay information trusted` et `trust-all`, l'autre façon de faire passer l'option 82.
- Afficher un partage avec `dir` ou `Get-ChildItem` vaut preuve, comme l'ouvrir dans l'Explorateur.
- Navigateur : un site ouvert par son adresse IP après l'alerte de certificat compte comme une preuve. pfSense : les tableaux tiennent dans leur panneau.
- PCEXT a un compte local pour ouvrir une session (dans Identifiants).

### Inchangé
- Le monde d'origine, ses 191 pannes, les 11 chapitres et les tirages : les incidents et leurs intrus n'existent que dans les missions du chapitre 17.

### Tests
- `tests/chantier-17.js`, `tests/ui/chantier-17.js`.

## Non publié — chapitre 15 joué en entier à l'écran

### Corrigé
- **Note plus juste** : créer puis supprimer le compte de test demandé par un ticket ne coûte plus rien, les étapes intermédiaires d'une GPO ne comptent plus comme de fausses manipulations. La règle « ajout à un groupe à privilèges », qui ne se déclenchait jamais, fonctionne.
- **Clôture refusée** : le message nomme la demande arrivée en cours de route quand c'est elle qui reste ouverte. Le ticket du filtre trop étroit demande exactement ce que sa clôture exige.
- **`runas` est une vraie ouverture de session** : événements 4624 et 4625, compteur de verrouillage, codes d'erreur.
- **Filtre d'abonnement** : les plages d'ID (`EventID >= 4727 and EventID <= 4730`) sont comprises ; les autres filtres XPath sont annoncés comme non gérés au lieu d'être ignorés.
- **Sélecteur d'objets** : le début du nom suffit, sans accent ; si plusieurs objets correspondent, la liste est proposée.
- **Journal Sécurité** : colonne « Mots clés », vraie catégorie de la tâche, `LevelDisplayName` « Information » ; un événement transféré garde le nom de son journal d'origine.
- `gpresult /r` met la GPO qui l'emporte en tête ; `whoami /groups` ne liste plus le compte lui-même ; `Test-NetConnection` affiche le ping ; `Get-ADUser` connaît `BadLogonCount`.
- **Clavier** : il revient à la fenêtre parente quand une boîte se ferme, et au terminal quand on revient sur l'onglet d'une machine.
- Fenêtres : colonnes et arbres assez larges (GPMC, Observateur d'événements, Services, abonnements), dossiers de l'éditeur de GPO parcourus sans erreur, fiche de fin sans débordement.

### Tests
- `tests/chantier-15.js` (note, plages d'ID, sorties), `tests/ui/chantier-15.js` (clavier, champ grisé, sélecteur), `tests/events.js` (message de clôture).

## Non publié — Active Directory à la souris, chapitre 13 joué à l'écran

### Nouveau
- **Assistant Délégation de contrôle** (clic droit sur une OU, un conteneur ou le domaine), **Nouveau > Ordinateur**, **Affichage > Fonctionnalités avancées** avec les onglets Sécurité et Éditeur d'attributs (quota `ms-DS-MachineAccountQuota`).
- **Centre d'administration Active Directory** (`dsac`, menu Outils) : créer, modifier et supprimer une stratégie de mot de passe affinée, afficher la stratégie résultante d'un compte.
- Consoles : les boutons Précédent et Suivant reviennent vraiment aux dossiers visités.

### Modifié
- Boîtes de dialogue Windows : le premier champ est actif à l'ouverture, Entrée valide, Échap annule.
- Les outils ouverts depuis le Gestionnaire de serveur ne redemandent plus l'élévation.
- Chapitre 13 : les mots de passe des deux techniciens sont dans Identifiants, plus dans le ticket ; indices et solutions citent aussi les fenêtres.
- Plus de guillemet français seul en début ou en fin de ligne, dans tout le jeu ; dans les tickets, pas de deux-points seul non plus.

### Tests
- `tests/ui/ad-windows.js` : le chapitre 13 et ses quatre pannes, à la souris.

## Non publié — chapitre 14 joué en entier à l'écran

### Corrigé
- **Mise en place du chapitre 14** : construire dans l'ordre ne compte plus de fausses manipulations. Une clôture refusée cite les tests qui manquent encore.
- **Terminaux Windows** : le texte se sélectionne à la souris et `Ctrl + C` le copie (le mot de passe LAPS se recopie sans le retaper).
- **Boîtes de dialogue au clavier** : premier champ prêt à la saisie, `Entrée` valide, `Échap` annule. Le contrôle de compte d'utilisateur nomme ses champs et affiche le domaine. Le menu Démarrer cherche dès la première frappe.
- **Éditeur de stratégie de groupe** : options grisées tant que le paramètre n'est pas défini, état « Désactivé » annoncé comme non géré quand il l'est, commande « Renommer », date de modification réelle, arbres plus larges.
- **Active Directory** : `Remove-ADGroupMember`, `Remove-ADComputer` et `Remove-ADFineGrainedPasswordPolicy` demandent confirmation. L'onglet « Membres » donne le chemin complet du dossier.
- **Journal LAPS et mots de passe** : dates cohérentes avec le ticket, plus de succès affiché quand le schéma n'a jamais été étendu, événement 10066 à la place d'un numéro masqué.
- Dates des fichiers et dossiers fixes, `net user Administrateur`, invite de `runas`, soulignement des erreurs PowerShell, colonne « Résultat » du Planificateur visible.

### Tests
- `tests/chantier-14.js` (212 contrôles) et `tests/ui/chantier-14.js` : un contrôle par défaut trouvé, quand il s'y prête.

## Non publié — commandes Cisco contrôlées une par une

### Modifié
- **3 179 commandes d'IOS 15 essayées sur un 2960, un 3560 et un 2911** : 1 044 agissent, les autres répondent « non gérée par le simulateur ». Plus aucune n'est traitée de faute de frappe. Une vraie erreur de saisie, ou une commande absente de la plateforme, reste refusée.
- **Modes non modélisés** (`router rip`, `spanning-tree mst configuration`, `class-map`…) : les lignes tapées ensuite ne sont plus déclarées invalides, la réponse nomme le mode et `exit` en sort.
- Listes de contrôle d'accès : protocoles et options réels (`ospf`, `gre`, `esp`, `syn`, `fragments`, `eq 80 443`…) annoncés comme non gérés.

### Nouveau
- `show ip interface` sans argument, `show cdp`, `no ip domain lookup` (sans tiret), `network A.B.C.D /24` dans un pool DHCP, `no ip address A.B.C.D masque`. Sur un 3560, `ip address` sur un port de commutation cite les liaisons L2.

### Tests
- `tests/ios-real.js` et sa liste (`tests/data/ios15-commands.json`).

## Non publié — terminal Linux recalé sur un vrai Debian 13.8

### Nouveau
- **L'interpréteur bash exécute vraiment les scripts** : `if`, `for`, `while`, `case`, fonctions, `$(…)`, `$((…))`, redirections, `here-document`, tubes, `set -e` / `-u` / `-x` / `pipefail`. `./script.sh`, `bash script.sh`, `sh -c` et `source` suivent leurs règles propres (sous-shell, dash). Non gérés, et dits comme tels : tableaux, `select`, `trap`, coprocessus.
- **Commandes ajoutées** : `tar`, `useradd`, `userdel`, `groupadd`, `groupdel`, `pgrep`, `pkill`, `pidof`, `timeout`, `nohup`, `nice`, `md5sum`, `sha256sum`, `base64`, `mktemp`, `seq`, `expr`, `paste`, `nl`, `rev`, `cmp`, `pushd` / `popd`, `umask`, `declare`, `apt-cache policy`…
- `sudo` et `su` tiennent compte du PATH : un compte ordinaire ne trouve pas les commandes de `/usr/sbin`, comme sur une vraie machine.

### Modifié
- **Messages relevés sur une vraie machine** : 856 commandes ont été jouées sur un Debian 13.8 ; les sorties identiques sont rejouées par `tests/lx-debian13.js`. Le reste dépend de la machine ou répond « non gérée ».
- **apt 3** : présentation, messages et codes de retour relevés, y compris quand le DNS ou le serveur ne répond pas. Un paquet qui existe mais que le simulateur ne connaît pas n'est plus dit introuvable.
- `ll`, `last` et `file` ne répondent plus : ils ne sont pas dans une Debian 13 de base.

### Tests
- `tests/lx-debian13.js` et ses relevés (`tests/data/debian13.json`).

## Non publié — chapitre 16, déployer les postes (WDS)

### Nouveau
- **Chapitre 16, « Déployer les postes »** (parcours Sécurisation) : une mise en place (rôle Services de déploiement Windows sur SRV-WDS, images, fichier de réponses, relais, puis PC-NEUF installé par le réseau et joint au domaine) et 11 pannes : `wds_catalogue`, `wds_unattend_lisible` (vécues), `wds_relais`, `wds_relais_remplace`, `wds_repond`, `wds_option60`, `wds_win11`, `wds_pilote`, `wds_droits`, `wds_jonction`, `wds_mains_libres` (classiques).
- **Un poste nu, PC-NEUF** : démarrage PXE en UEFI (codes PXE-E12, E16 et E18 calculés depuis l'état du réseau), Windows PE, connexion, choix de l'image, installation, jonction, invite Maj+F10 (`ipconfig`, `type C:\Windows\debug\NetSetup.LOG`…).
- **Console WDS** (configuration, images de démarrage et d'installation, groupes, pilotes, propriétés du serveur, export) et **Assistant Gestion d'installation** (WSIM, catalogue seulement). Le Gestionnaire de serveur sait ajouter le rôle.
- Commandes émulées : `wdsutil`, une vingtaine d'applets WDS, `Get-WindowsImage`, `Get-WindowsFeature`, `Copy-Item`, `Remove-DhcpServerv4OptionValue`, `reg query/add/delete`. `dir`, `type` et `cd` acceptent un chemin réseau, avec les droits de partage et NTFS de la session ouverte.

- `Remove-Item` et `del` suppriment vraiment un fichier (dossier, joker : annoncés non gérés) ; l'Explorateur aussi. `Get-ChildItem` accepte `-Recurse`, `-Filter`, `-Include`, `-File`, `-Directory` et un joker.
- Le mot de passe du technicien `dep-mercier` est dans Identifiants, et le coffre-fort remplit l'écran de connexion de Windows PE.

### Corrigé après avoir joué le chapitre à l'écran (mise en place, 11 pannes, examen)
- PC-NEUF : tout l'assistant se suit au clavier (F12, Entrée, Tab) ; `cd` puis `type NetSetup.LOG` marche ; une commande réelle est annoncée non gérée au lieu d'être inconnue.
- Explorateur et Bloc-notes : un fichier s'ouvre par un chemin réseau, son enregistrement vérifie les droits, le texte s'ouvre en haut.
- Plan d'adressage : pendant la mise en place, il montre l'état de départ et ne donne plus la réponse (second relais).
- Console WDS : « Sécurité… » ouvre le bon onglet, le sélecteur de fichier montre les tailles et entre dans le dossier sélectionné, l'arbre n'est plus coupé.
- Fichiers d'image : tailles crédibles (`Res.rwm` pèse plusieurs Go, le `.wim` d'un groupe quelques Ko), ce qui rend la panne `wds_catalogue` lisible ; dates cohérentes avec les tickets.
- Utilisateurs et ordinateurs AD : Entrée lance la recherche, clic droit sur un résultat.
- Carte : la maquette 3D ne chevauche plus la zone « Atelier ».

### Modifié
- `icacls` affiche les droits hérités de toute la chaîne de dossiers parents.
- `dism` et `bcdedit`, commandes réelles, répondent « non gérée par le simulateur » au lieu de « n'est pas reconnu ».
- `tests/hints-commands.js` et `tests/cmdhelp.js` essaient aussi les commandes sur le serveur propre à un chapitre.

### Inchangé
- Le monde d'origine, ses 191 pannes, les 11 chapitres et les tirages : SRV-WDS et PC-NEUF n'existent que dans les missions du chapitre 16.

### Tests
- `tests/chantier-16.js`, `tests/ui/chantier-16.js`.

## Non publié — chapitre 12, deux contrôleurs de domaine

### Nouveau
- **Chapitre 12, « Deux contrôleurs de domaine »** (parcours Sécurisation) : une mise en place (promouvoir SRV-DC3, croiser les DNS, réplication dans les deux sens, option DHCP 006, test croisé) et 6 pannes : `dc_journal` (vécue), `dc_option006`, `dc_parefeu`, `dc_sens_unique`, `dc_dns_public`, `dc_heure` (classiques).
- **Réplication Active Directory** : chaque contrôleur a sa copie de l'annuaire et de ses zones DNS ; les changements passent sens par sens, attribut par attribut, après une quinzaine de secondes. KCC, codes 1396, 1398, 1722, 8456, 8457 et 8524 calculés depuis l'état du monde. Les journaux d'événements ne se répliquent pas.
- Commandes émulées : `repadmin` (`/replsummary`, `/kcc`, `/syncall`, `/options`), `Install-WindowsFeature` (AD-Domain-Services), `Install-ADDSDomainController`, `Get-ADReplicationPartnerMetadata`, `Get-ADReplicationFailure`, `Remove-ADUser`, `Get-ADDomainController -Filter *`, `nltest /dclist` à plusieurs contrôleurs. Le paramètre `-Server` des applets AD choisit vraiment le contrôleur interrogé.
- Audit de la gestion des comptes : événements 4720, 4722, 4724, 4725 et 4726, écrits sur le contrôleur qui a traité la demande.

### Modifié
- **Le chapitre 13 s'ouvre maintenant après l'examen du chapitre 12** (il suivait la campagne d'origine).
- `w32tm /stripchart` vers un contrôleur de domaine mesure l'écart au lieu d'échouer.
- PowerShell : un « ; » dans `@{…}`, `(…)` ou entre apostrophes ne coupe plus la commande.
- `ipconfig /all` indique si NetBIOS sur TCP/IP est désactivé ; un hôte Windows peut utiliser 127.0.0.1 comme serveur DNS.

### Corrigé après une partie complète jouée à l'écran (mise en place, six pannes, examen)
- **`dc_dns_public` était injouable à l'écran** : un contrôleur de domaine cherchait son domaine par le DNS pour ouvrir une session sur lui-même. Il s'authentifie maintenant sur sa propre base (vaut aussi pour `dns_svc`, `ad_srv_missing` et `multi_postes_rh`). Le nouveau mot de passe à tester est écrit dans le ticket.
- **Terminaux** : les lignes d'erreur et d'avertissement avaient perdu leur mise en forme (couleur, colonnes) dans tous les terminaux. Les erreurs de PowerShell sont en rouge ; celles d'un programme externe (`repadmin`, `ping`) gardent la couleur du texte.
- Clôture refusée d'une mise en place : la fenêtre liste les objectifs qui restent, ou rappelle la vérification demandée. Un test croisé déjà fait reste valable quand un autre objectif est terminé après lui.
- « cette nuit », « hier soir », « ce matin » dans un ticket correspondent aux heures des journaux, quelle que soit l'heure de la mission.
- Accueil, campagne terminée : la suite (chapitre de sécurisation ouvert) est annoncée et proposée ; le bilan d'un examen annonce le chapitre qu'il ouvre.
- Menu Démarrer : Échap le ferme, la recherche accepte les noms de programme (`cmd`, `eventvwr.msc`, `dsa.msc`…), Entrée ouvre le premier résultat, l'icône de l'utilisateur propose Verrouiller et Se déconnecter.
- Console DHCP : fenêtre « Options d'étendue » élargie, un double-clic ouvre l'option choisie. `Get-DhcpServerv4OptionValue` : type `String` pour l'option 015.
- Revenir sur l'onglet d'une machine retrouve la position de défilement de ses consoles.
- Gestionnaire de serveur : « Ajouter des rôles et des fonctionnalités » renvoie vers PowerShell au lieu d'affirmer que les rôles sont installés.

### Inchangé
- Le monde d'origine, ses 191 pannes, les 11 chapitres et les tirages : SRV-DC3 n'existe que dans les missions du chapitre 12.

### Tests
- `tests/chantier-12.js`, `tests/ui/chantier-12.js`. `tests/hints-commands.js` essaie les commandes citées par un chapitre dans le monde de ce chapitre.

## Non publié — chapitre 15, « Voir et prouver » (audit et centralisation des journaux)

### Corrigé (PowerShell, tous les chapitres)
- Un tube vide (« Get-ADUser -Filter … | Disable-ADAccount » sans résultat) affichait une erreur : il ne fait plus rien, comme sur une vraie machine. `Remove-ADUser` ne traitait que le premier compte reçu.
- `"a","b"` est lu comme une liste. `Select-Object` sur un seul objet s'affiche en tableau (quatre propriétés au plus). Un tableau ne garde que la première ligne d'un message, sauf avec `-Wrap`.
- Les paramètres réels de `Set-ADUser`, `New-ADUser` et `Get-ADUser` que le simulateur ne gère pas (`-Description`, `-Manager`…) sont annoncés comme tels, au lieu d'être dits introuvables.

### Nouveau
- **Chapitre 15 du parcours Sécurisation** : une mise en place (audit avancé par GPO, option de priorité, taille du journal Sécurité, collecteur WEF, GPO des sources, droit de lecture de SERVICE RÉSEAU, abonnement) puis 9 pannes de niveau 1 à 4 : `audit_journal_ecrase`, `audit_sans_verrouillage`, `audit_wef_injoignable` (3 causes), `audit_filtre_etroit`, `audit_wef_muet`, `audit_wef_source`, `audit_gpo_ecrasee`, `audit_avance_ignore`, `audit_effacement`. Chaque mission dit son origine (`origin` : vécue, constat, classique).
- **La stratégie d'audit est calculée** : GPO par ordre de priorité, audit avancé contre ancienne stratégie, option « Audit : force… », `auditpol` jusqu'à la prochaine actualisation. Le contrôleur n'écrit que ce que cette stratégie demande (4720 à 4758, 4740, 4625, 4719, 1102), et ne garde que ce que la taille du journal permet.
- **Transfert d'événements (WEF)** : contact périodique du collecteur, 100 / 102 / 105 sur la source, latence, filtre, ordinateurs autorisés, événements en attente envoyés au retour du contact.
- Commandes : `auditpol`, `wevtutil`, `wecutil`, `winrm`, `Remove-ADUser` ; `net user`, `net localgroup`, `net group` et `net accounts` agissent sur l'annuaire quand on est sur un contrôleur. Fenêtres : audit et Journal des événements dans l'éditeur de GPO, propriétés du journal Sécurité, nœud Abonnements, journal Événements transférés.

### Corrigé au passage
- `Get-WinEvent -FilterHashtable @{LogName='…';Id=…}` : le point-virgule entre accolades coupait la commande en deux.
- `gpresult` sur un serveur sans session ouverte provoquait une erreur interne.
- Le jeton d'un contrôleur de domaine contient « Contrôleurs de domaine », plus « Ordinateurs du domaine ».
- Supprimer un objet d'annuaire créé pendant la mission (compte de test) ne compte plus comme une action dangereuse.
- Une adresse très longue dans un ticket ne déborde plus de sa carte.
- `net accounts /lockoutthreshold:…` était ignoré en silence : l'option est annoncée « non gérée ». `Get-WinEvent -FilterHashtable` accepte les clés en minuscules et annonce celles qu'il ne gère pas. Ajouts : `Get-WinEvent -ListLog`, `Set-ADUser -Enabled`, `Set-NetFirewallRule -Enabled`.


## 3.1.0 — décembre 2026

### Corrections
- Quatre plantages de terminaux : `ip route add default via …` sans « dev » sur Debian, applets Active Directory sur une machine sans les outils, `Test-Connection` sans cible, `show interfaces description` sur les commutateurs.
- **Commandes réelles refusées** : un terminal ne répond plus « Invalid input », « n'est pas reconnu » ou « command not found » à une commande qui existe sur le matériel. Il dit « commande réelle non gérée par le simulateur » (IOS : `src/emu/36-ios-real.js` ; Windows : tables `REAL_CMD_UNSUPPORTED`, `REAL_PS_UNSUPPORTED`, `REAL_PS_ROLE` ; Debian : paquets installés d'office).
- **Cisco** : `service password-encryption` (type 7), `show interfaces [<if>] switchport`, `no switchport mode`, `no switchport access vlan`, `no name`, `no network` / `no lease` / `no domain-name` (DHCP), `no exec-timeout`, `no logging synchronous`, `no ip nat pool`. « switchport mode access » saisi sur le VLAN 1 apparaît dans la configuration.
- **Windows** : `findstr`, `find`, `more` sur des fichiers ; `Search-ADAccount`, `Get-ADPrincipalGroupMembership`, `Import-Module`, `Select-String`, `Out-File`, `(commande).Propriété` ; redirections `>nul`, `2>nul`, `2>&1`, `>$null`, et `>` / `>>` en PowerShell.
- **PowerShell, pièges corrigés** : un filtre entre accolades (`-Filter {Enabled -eq $false}`) était ignoré et renvoyait tous les comptes ; une action sur un tube (`… | Disable-ADAccount`) ne traitait que le premier objet ; `Select-Object -ExpandProperty` numérotait les valeurs.
- **Commandes Windows réelles, deuxième passe** : plus de 500 commandes et applets qui existent sur Windows répondent « non gérée par le simulateur » au lieu de « n’est pas reconnu ». Dix-sept de plus agissent vraiment : `chcp`, `rem`, `pushd`, `popd`, `Push-Location`, `Pop-Location`, `Restart-NetAdapter`, `Set-NetConnectionProfile`, `Remove-NetFirewallRule`, `Add-DhcpServerv4Reservation`, `Remove-DhcpServerv4Reservation`, `Remove-DhcpServerv4Lease`, `Add-DnsServerForwarder`, `Remove-DnsServerForwarder`, `Add-DnsServerResourceRecordCName`, `Add-DnsServerResourceRecordPtr`, `Clear-EventLog`.
- **`Get-DhcpServerv4Lease`** : la colonne IPAddress affichait l’adresse MAC ; adresse, nom, état (`ActiveReservation`) et expiration sont maintenant à leur place. `gpresult /h` dit qu’il n’écrit pas de rapport au lieu d’afficher celui de `/r`.
- **`find` et `findstr`** : `find` réclame ses guillemets comme sous Windows (et `'"texte"'` depuis PowerShell) ; dans `findstr a b`, le second mot est un fichier.
- **bash** : une boucle, une condition ou une commande interne (`read`, `test`, `alias`…) non modélisée est annoncée comme telle, plus comme « command not found » ; `type` et `which` distinguent commandes internes et programmes.
- **Debian** : `diff`. **MariaDB** : `use base`, `status`, `help`, `\c` sans point-virgule ; les requêtes réelles non modélisées ne passent plus pour des erreurs de syntaxe.
- **Éditeurs** : un clic dans nano ou vi rendait le clavier au terminal caché derrière l'éditeur ; la frappe reste maintenant dans le fichier ouvert.
- **Onglets** : quand beaucoup d'équipements sont ouverts, la rangée défile au lieu de sortir de l'écran.
- **Registre « à vérifier »** : 76 détails écrits dans des fonctions n'y figuraient pas ; le build lit maintenant les sources (282 entrées).
- **Dépôt** : le jeu n'est publié en ligne que si les tests de main réussissent ; les tests vérifient que `dist/` correspond aux sources ; versions d'esbuild et de Playwright figées (`package-lock.json`).

### Chapitre 14 : secrets et comptes de service
- **Une mise en place et treize pannes** (parcours Sécurisation) : Windows LAPS, compte de service géré (gMSA), sauvegarde planifiée. Quatre pannes viennent d'incidents écrits dans des comptes rendus de TP, neuf sont des classiques. Le chapitre s'ouvre après l'examen du chapitre 13 et n'entre dans aucun tirage du jeu d'origine.
- **Commandes nouvelles** : module LAPS, gMSA et clé KDS, tâches planifiées, comptes et groupes locaux, `Get-GPO`, `New-GPO`, liens et valeurs de Registre d'une GPO, `Get-GPInheritance`, `robocopy`, exécution d'un script `.ps1`.
- **Console « Utilisateurs et groupes locaux »** : les groupes montrent leurs vrais membres et se modifient (Ajouter, Supprimer), avec la même liste que `net localgroup` et `Get-LocalGroupMember`. Les fenêtres d'autorisations acceptent un compte de service géré ou un ordinateur.
- **Fenêtres nouvelles** : Planificateur de tâches, onglet LAPS d'un ordinateur, réglages LAPS et « statut du compte Administrateur » dans l'éditeur de stratégie, journal LAPS, connexion locale avec `.\Administrateur`.
- **Corrigé pour tout le jeu** : `icacls` (plusieurs entrées, héritage `(I)`, noms français, SID, erreur de nom, bilan conforme à la capture) ; `gpupdate` (ordre des lignes, `/target:`) ; dates des dossiers ; `Get-ADComputer … | Move-ADObject` ; applets Active Directory sur une machine sans les outils. Fermer sa session ne compte plus comme une fausse manipulation.

### Téléphone et clavier
- **Téléphone** : une seule colonne. Le ticket, la carte et chaque équipement occupent tour à tour tout l'écran ; la carte devient une liste par zone (avec les liaisons), le schéma reste à un appui. Les fenêtres Windows s'ouvrent en plein écran.
- **Terminaux tactiles** : barre de touches (Tab, flèches, Ctrl, Échap, `?`, `|`…) et saisie adaptée aux claviers virtuels. Dans nano, les raccourcis du bas de l'écran se touchent.
- **Gestes** : deux appuis valent un double-clic, un appui long vaut un clic droit. Les consoles d'administration se lisent debout : l'arbre au-dessus, le contenu dessous.
- **Clavier seul** : carte, onglets, câblage, menus et fenêtres du jeu se pilotent sans souris, avec un repère visible. `Maj + Tab` sort d'un terminal, `Échap` ferme une fenêtre.
- Tests : `tests/ui/phone.js` et `tests/ui/keyboard.js`.

### Fluidité et coiffures (retours d'essai)
- **Entrée affichée par la carte graphique** (WebGL 2, une seule surface) : le texte de l'écran reste net à toutes les tailles et pendant le zoom. Sans carte graphique, les calques HTML d'avant prennent le relais.
- **Les mains tapent vraiment** : mouvement continu, un appui par lettre, et la note s'écrit sur l'écran au même rythme.
- **« Jouer » répond tout de suite** : l'accueil est préparé d'avance, l'arrivée passe de 5 à 3,4 secondes (1,9 aux visites suivantes) et l'accueil est déjà en place quand l'entrée s'efface.
- **Queue, Carré, Long et Chignon refaits** en vraies mèches. Une seule pose d'avant-bras au lieu de quatre : 142 images d'avatar au lieu de 372.
- Animations d'apparition des écrans raccourcies de moitié. La question « Ticket interrompu » ne s'affiche plus par-dessus l'écran d'entrée.
- **Cahier des charges** des mises en place présenté point par point dans le ticket ; la fiche de chantier tient en entier sur un écran de 768 pixels de haut.
- **Relevé d'images par seconde** dans « Outils et options » (ou `#fps`), avec un bouton pour le copier. Les thèmes se choisissent sur une vignette du jeu.

### Direction artistique 3D sur tout le jeu

#### Nouveau
- **Entrée** : fenêtre sur la ville de nuit, ventilateurs et câbles sous le bureau, halos, pluie et poussières ; sur grand écran, la carte se pose sous l'écran principal.
- **Accueil** : le bureau 3D sert de bandeau (titre sur l'écran, chat choisi en mascotte, chats cachés), le décor pixel-art disparaît.
- **Reste du jeu** : mêmes panneaux, boutons et titres sur les fenêtres, la barre de partie, la colonne du ticket, les onglets et le débrief ; équipements de la carte en 3D.
- **Écran de jeu** : barre du haut sur une ligne, « Clôturer le ticket » ramené à la taille des autres boutons et placé en dernier ; la carte occupe toute la place disponible, sans barre de défilement.
- **Maquettes 3D** des sites, des chapitres, des niveaux et des modes de jeu.
- **Carrière** : onze insignes de grade, échelle des grades, objets 3D pour l'arbre de compétences, les récompenses et les succès.
- **Avatar** : le panneau se range à droite, l'avatar reste visible pendant les essais. **Débrief** : décor pleine largeur et maquette du chapitre.
- **Téléphone** : décor en tête d'accueil, onglets sur une ligne, boutons pleine largeur.
- Tests : `tests/ui/ecrans.js`.
- **Réglage « Graphismes »** (Auto, Complets, Légers) pour les PC modestes, avec bascule automatique.

#### Corrigé
- Le mot « null » ne s'affiche plus sous le Bac à sable.
- Thème clair : quadrillage de la carte, bandeau d'accueil et niveau de carrière lisibles.

#### Inchangé
- Le simulateur : moteur, pannes, barème, consoles et fenêtres simulées.

### HSRP au chapitre 10 et parcours Sécurisation (chapitre 13 pilote)

#### Nouveau
- **Passerelle redondante HSRP à Colomiers** : deux routeurs, R-CA1 (principal, priorité 110, preempt) et R-CA2 (secours), adresse virtuelle .254 pour les VLAN 10 et 20. Élection, préemption, bascule, adresse et MAC virtuelles sont calculées par le moteur ; `standby …` et `show standby brief` dans la console IOS.
- **Mise en place avant les pannes** : `hsrp_setup` (niveau 2, 2 variantes : rien de configuré, ou configuration commencée sur R-CA1 seulement) est la première panne HSRP proposée par la campagne. Elle se valide par une **sonde de bascule** (« si R-CA1 tombait, les postes joindraient-ils encore l'autre VLAN ? »).
- 3 pannes associées (niveau 3) : `hsrp_priority` (le secours est devenu actif), `hsrp_preempt` (R-CA1 réparé ne reprend pas la main), `hsrp_gateway` (un poste sur l'adresse réelle d'un routeur en panne). Total : 191 pannes, compétence `hsrp`, chapitre 10 à 16 pannes.
- **Parcours de sécurisation** (`SIM.CHAPTERS_EXT`) : des chapitres numérotés à partir de 12, ouverts quand la campagne d'origine est terminée, qui commencent par une **mission de mise en place** (le joueur construit le service) puis tirent des pannes posées sur le **monde de référence** que la mise en place construit. Mécanique commune : `docs/CHANTIERS.md`.
- **Chapitre 13, « Le moindre privilège »** : mise en place (OU, groupes, compte d'administration séparé, quota de jonction à 0, redircmp, délégation, PSO) et 4 pannes : `priv_join_n2`, `priv_quota_n1`, `priv_pso_dl`, `priv_pso_prec`.
- Commandes émulées : `runas`, `redircmp`, `dsacls` (délégation « créer des ordinateurs » seulement), `New-ADComputer`, `New-ADOrganizationalUnit`, `New-ADGroup`, `New-ADUser`, `Set-ADDomain` / `Set-ADObject` (quota), `Get-ADObject`, `Get/New/Set-ADFineGrainedPasswordPolicy`, `Add/Remove-ADFineGrainedPasswordPolicySubject`, `Get-ADUserResultantPasswordPolicy`, `Remove-ADComputer`, `Remove-ADGroupMember`, `Remove-ADFineGrainedPasswordPolicy`.
- Le monde simulé applique la PSO résultante d'un compte (ouverture de session, expiration, verrouillage, complexité à la réinitialisation).
- **Commandes HSRP réelles non modélisées** (`standby version`, `timers`, `track`, `authentication`, `name`, `mac-address`, `use-bia`, `preempt delay`…) : le terminal répond « commande réelle non gérée par le simulateur », sans effet sur la configuration, au lieu d'« Invalid input ». `show standby <interface> brief`, `show standby all brief` et `show standby <interface> <groupe> brief` sont gérés.
- **HSRP version 2** (`standby version 2`, groupes 0-4095, MAC virtuelle 0000.0c9f.fXXX, ligne `standby version 2` dans le running-config) et journal état par état (Init → Listen → Speak → Standby → Active, Active → Speak → Standby) ; référence : l'IOS réel. Deux routeurs de versions différentes ne forment pas un groupe (chacun reste Active de son côté).
- **`Get-ADDomain`** (sous-ensemble : `ComputersContainer`, `DistinguishedName`, `DNSRoot`, `Name`, `NetBIOSName`, `ObjectClass`, `PDCEmulator`, `UsersContainer`) : permet de contrôler `redircmp`.

#### Modifié
- Les postes de Colomiers ont maintenant une passerelle (.254) : les VLAN 10 et 20 se joignent par le routage HSRP (`tests/assert-world.js` mis à jour en conséquence).

#### Inchangé
- Les pannes d’origine, les 11 chapitres et tous les tirages d'origine (`SIM.mainDraw` écarte les missions de sécurisation du bac à sable, de l'astreinte, des missions composées et des événements).

#### Tests
- `tests/hsrp.js` : moteur, console, postes, chaque panne réparée au terminal jusqu'à la clôture, contournements reconnus, ordre de la campagne.

### Écran d'entrée en 3D

#### Nouveau
- **Écran d'entrée en 3D** : un bureau d'administrateur la nuit, rendu sous Blender et livré en images WebP embarquées dans le fichier unique (aucune ressource externe). Écran « Commencer » (pseudo, sweat, teint, coiffure, couleur des cheveux), cinématique de 5 s (2,5 s aux visites suivantes) qui zoome dans l'écran pour arriver sur l'accueil, « Passer » toujours visible, parallaxe à la souris, mise en page mobile dédiée. Désactivable avec `#sans-entree`. Le bandeau de l'accueil montre le look choisi et un bouton « Changer d'avatar » rouvre le sélecteur.
- **Avatar hybride** : tête, cheveux et main droite du pack Quaternius « Universal Base Characters » (version gratuite, CC0) posés sur le corps, le sweat et la chaise du dépôt. Dix sweats, cinq teints, sept coiffures (Court, Bouclé, Long, Queue, Chignon, Carré, Rasé) en cinq couleurs, libellés sans genre.
- **Chat endormi** (pack Quaternius « Animal Pack Vol.2 », CC0) sur le bureau, en sept robes au choix : noir, blanc, roux, gris, tigré, tricolore, siamois.
- **Crédits** : `docs/CREDITS.md` et section « Crédits » du README (packs Quaternius, CC0, ce qui a été modifié).
- Sources de rendu dans `tools/blender/` (scène, avatar, avatar hybride, chat) et script `tools/sync-entry-assets.sh` ; contrat des images dans `docs/ASSETS-ENTREE.md`.

#### Modifié
- Poids de la page : environ +1,6 Mo (1 089 Kio de WebP embarqués en base64 plus le code de l'écran) ; le build minifie le JavaScript avec esbuild quand il est installé (`npm install`), ce qui retire environ 0,7 Mo (livrable de 3,7 Mo au lieu de 4,6 Mo) ; le garde-fou du build (2,0 Mo de WebP au plus, aucune ressource externe) est inchangé.
- Le look enregistré (clé `look`) porte désormais aussi `cat` ; un look enregistré sans `cat` reçoit la robe par défaut. Le profil de jeu (`cv`) n'est pas touché.
- Fluidité de l'écran d'entrée : l'accueil est construit avant le départ du zoom (plus de saccade au début de la cinématique), les calques en mouvement (décor, avatar, respiration, rotation de la tête, vignette, barre de chargement) sont promus en couches GPU et la carte n'utilise plus de flou d'arrière-plan. Le suivi de la souris (parallaxe) est inchangé.
- Pendant le zoom dans l'écran, les lignes de balayage du moniteur s'estompent : elles faisaient scintiller (moiré) les lettres « Session de … » et « Connexion en cours ».
- Le sweat par défaut s'appelle « Lavande » (il paraissait lavande, pas blanc). Le calque de coiffure arrière (`hairback`), jamais produit, est retiré du build, du front et du manifeste.

#### Tests
- `tests/ui/entry.js` (nouveau, ajouté à `tests/all.js`) : parcours « Commencer », « Passer », Échap, cinématique, mouvement réduit, images en échec, dix tailles d'écran (carte entière dans la fenêtre, tête non couverte), sélecteur (sweats, coiffures, couleurs, robes du chat), clavier, enregistrement du look, bandeau d'accueil, chargement à la demande (dix images au démarrage sur 372 variantes).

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
