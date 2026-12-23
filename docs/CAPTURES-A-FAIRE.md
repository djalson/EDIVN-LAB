# Captures à produire (généré par `node tests/gen-captures.js`)

Chaque entrée du registre `A-VERIFIER.md` est un détail reconstitué de mémoire : une capture de référence la confirme ou la corrige. Regroupées par machine pour que la session de capture se fasse en une fois par VM.

**408 entrées** — 90 Debian 13 · 28 Cisco IOS · 38 pfSense · 60 Windows Server · 76 Windows · 25 Windows Client · 14 Observateur d'événements · 77 Autre.

Procédure : capturer → placer le fichier sous `captures/<tag>.png` (ou `.txt` pour une sortie texte) → corriger le code → supprimer l'appel `U.av('<tag>', …)` correspondant → relancer `node build.js` et `node tests/all.js`.

## Debian 13 (SRV-LNX / SRV-WEB) (90)

Debian — shell : copier la sortie texte exacte (terminal ou SSH), pas de capture graphique nécessaire.

| Tag | À confirmer |
|---|---|
| `adpriv-runas` | runas : invite « Entrez le mot de passe de DOMAINE\compte : », message « Tentative de lancement de … en tant qu’utilisateur « … »… », erreur « ERREUR DE RUNAS : impossible d’exécuter - … » suivie de « 1326 : Nom d’utilisateur ou mot de passe incorrect. », titr… |
| `apache-vh-notclosed` | <VirtualHost … (60-linux.js) |
| `audit-auditpol-msg` | auditpol : message de réussite « La commande s’est correctement exécutée. », erreurs 0x00000522 et 0x00000057 et leur texte français reconstitués (l’en-tête et la mise en colonnes de /get viennent d’une capture). |
| `audit-evt-textes` | Événements 4720, 4722, 4725, 4726, 4719, 4731 à 4734, 4754 à 4758 et 1102 : première ligne et rubriques reconstituées sur le modèle des captures 4724, 4727 à 4730. |
| `audit-gui-abonnements` | Observateur d’événements, Abonnements : colonnes, « Propriétés de l’abonnement », « Filtre de requête », « Paramètres d’abonnement avancés » et état d’exécution viennent de captures ; question posée à la première ouverture (configuration du service), messages … |
| `audit-gui-gpo` | Éditeur de GPO, audit : nœuds, colonnes (« Sous-catégorie », « Événements d’audit »), « Réussite, Échec », taille en kilo-octets et « Configurer le Gestionnaire d’abonnements cible » viennent de captures ; valeur affichée d’une sous-catégorie (« Succès et éche… |
| `audit-net-dc` | net user /add et /delete, net localgroup sur un contrôleur de domaine : messages d’erreur 5, 1332, 1377, 1378 et 2224, commentaire du groupe des lecteurs de journaux reconstitués (la ligne « La commande s’est terminée correctement. » vient d’une capture). |
| `audit-subcat-names` | auditpol en français : les catégories Système, Ouverture/Fermeture de session, Accès aux objets, Utilisation de privilège et le début de Suivi détaillé viennent d’une capture (Server 2022 FR) ; les noms de Changement de stratégie, Gestion des comptes, Accès DS… |
| `audit-wecutil` | wecutil : seule la réponse de qc vient d’une capture ; gs et gr affichent les champs documentés par Microsoft (SubscriptionId, ConfigurationMode, RunTimeStatus, LastError, LastHeartbeatTime…) dans une mise en page reconstituée ; messages d’erreur reconstitués. |
| `audit-winrm` | winrm quickconfig : les deux lignes « déjà en cours d’exécution » / « déjà configuré » viennent d’une capture ; le cas du service arrêté est reconstitué. winrm enumerate winrm/config/listener : noms de champs non traduits, donnés de mémoire. |
| `boot-emergency` | You are in emergency mode. After logging in, type "journalctl -xb" to view system logs, "systemctl reboot" to reboot, or "exit" to continue bootup. |
| `cron-insecure` | Message de cron pour un fichier de /etc/cron.d modifiable par le groupe ou les autres : « INSECURE MODE (group/other writable) » — libellé à vérifier sur Debian 13. |
| `cron-nomta` | Ligne syslog de cron quand la tâche produit une sortie et qu’aucun MTA n’est installé : « (CRON) info (No MTA installed, discarding output) » — à vérifier sur Debian 13. |
| `deluser-text` | deluser (Debian 13) : « fatal: The user `x' does not exist. » est relevé ; les lignes « info: Removing … » d’une suppression réussie sont reconstituées sur le même modèle. |
| `df-format` | Sortie de df -h (noms de périphériques /dev/sda1, lignes udev/tmpfs et tailles de tmpfs) : valeurs plausibles d’une VM Debian 13, non issues d’une capture. |
| `dig-format` | Sortie de dig (version de BIND dans l’en-tête, section OPT, taille de message) : approximation ; la section AUTHORITY d’un NXDOMAIN n’affiche pas le SOA (non modélisé). |
| `dmesg-lines` | [    0.000000] Linux version … (20-bash.js) |
| `fsmgmt-sess` | Gestion de l’ordinateur › Sessions et Fichiers ouverts : titres de colonnes et textes à vérifier par capture (durées non affichées). (78-app-servermgr.js) |
| `gmsa-output` | gMSA : Get-KdsRootKey, Get-ADServiceAccount, New-/Install-/Test-ADServiceAccount : présentation relevée sur les captures du TP ; messages d’erreur ANGLAIS de la documentation Microsoft (« Key does not exist », « {Access Denied} », « Test failed for Managed Ser… |
| `gpo-editor` | Éditeur de gestion des stratégies de groupe : seul un sous-ensemble de paramètres est modélisé (longueur minimale du mot de passe, seuil de verrouillage, règle ICMP entrante, statut du compte Administrateur, Windows LAPS, délai de l’écran de veille, papier pei… |
| `gpo-editor-laps` | Éditeur de GPO, dossier Système > LAPS : noms des paramètres relevés dans un tutoriel français et sur les captures du TP LAPS ; options des listes déroulantes et textes « Répertoire de sauvegarde » en partie reconstitués. « Paramètres du mot de passe » : compl… |
| `gpupdate-texts` | gpupdate : ordre des lignes (ordinateur, puis utilisateur) et textes de réussite relevés sur capture ; /target:computer et /target:user n’affichent que la partie demandée. |
| `hsrp-runcfg` | Place des lignes « standby » dans « show running-config » (après l’adresse IP de l’interface) et absence de « standby version 1 » : à comparer à une capture. |
| `hsrp-show-brief` | Mise en page de « show standby brief » (ligne « P indicates configured to preempt. », colonnes Interface / Grp / Pri / P / State / Active / Standby / Virtual IP, mots local et unknown) : reconstituée de mémoire pour IOS 15.x (2911), à comparer à la capture D1. |
| `hsrp-syslog` | Message %HSRP-5-STATECHANGE (« <interface> Grp <n> state <ancien> -> <nouveau> ») : formulation reconstituée de mémoire (niveau 5 : celui des IOS récents d’après le guide Cisco, Packet Tracer affiche le niveau 6) ; les états intermédiaires Init → Listen → Spea… |
| `http-server-banner` | Apache/2.4 (Debian) : numéro de version exact non vérifié (17-curl.js) |
| `ip-format` | Sortie de « ip a » / « ip r » (flags, qdisc, onlink pour la passerelle ifupdown) : approximation d’iproute2 6.x ; l’interface s’appelle eth0 dans ce laboratoire (pas de nom prévisible). |
| `journal-nopermission` | Avertissement de journalctl pour un utilisateur hors des groupes adm / systemd-journal : libellé repris de mémoire. |
| `l2-ec-show` | Mise en page de « show etherchannel summary » (en-tête des drapeaux, colonnes Group / Port-channel / Protocol / Ports, « Number of aggregators ») : reconstituée de mémoire pour IOS 12.2 / 15.0, à comparer à une capture (C2). |
| `l2-ec-syslog` | Messages %EC-5-BUNDLE, %EC-5-UNBUNDLE, %EC-5-CANNOT_BUNDLE2 et « Creating a port-channel interface Port-channel N » : formulation reconstituée de mémoire, à comparer à une capture (C6). |
| `l2-runcfg` | Position et libellé des lignes « channel-group », « spanning-tree portfast / bpduguard / cost / port-priority » dans une interface du running-config, et regroupement « spanning-tree vlan 1,10 priority N » : ordre reconstitué de mémoire (IOS 15.0), à comparer à… |
| `l2-show-po` | « show interfaces port-channel N » : mise en page (« Hardware is EtherChannel », BW = somme des membres agrégés, « Members in this channel: … ») reconstituée de mémoire, à comparer à une capture. |
| `l2-status-suspended` | État « suspended » affiché par « show interfaces status » pour un membre EtherChannel suspendu, et ordre des interfaces Port-channel dans les « show » (placées après les ports physiques) : à vérifier sur capture. |
| `l2-stp-pocost` | Coût STP d’un Port-channel : coût du lien pour 1 membre, 3 pour 2 membres de 1 Gbit/s, 2 au-delà (méthode « short ») — valeurs indicatives, à vérifier sur capture. |
| `l2-stp-portid` | Numéros de ports STP (Prio.Nbr) : Fa0/n = n, Gi0/n après les ports Fast Ethernet, Port-channel N = 64 + N — valeurs indicatives, à vérifier sur capture. |
| `l2-stp-show` | Mise en page de « show spanning-tree » (Root ID / Bridge ID, colonnes Interface / Role / Sts / Cost / Prio.Nbr / Type, durée de vieillissement) : reconstituée de mémoire pour IOS 12.2 / 15.0, à comparer à une capture (C1). |
| `l2-stp-syslog` | Message %SPANTREE-5-ROOTCHANGE (changement de racine) : formulation reconstituée de mémoire, à comparer à une capture. |
| `l2sec-show-dai` | « show ip arp inspection », « … interfaces » et « … statistics » : tableaux de la documentation Cisco 222274 ; largeur des colonnes à comparer à une capture. Tous les compteurs du tableau (DHCP Permits, ACL Permits, Probe Permits…) ne sont pas affichés. |
| `l2sec-show-snoop` | « show ip dhcp snooping » et « … binding » : textes de la documentation Cisco 217055 / 222274 (Catalyst récents) ; ordre des lignes et ligne « circuit-id » sur un 2960 en IOS 15.0 à comparer à une capture. |
| `laps-output` | Module LAPS : colonnes et valeurs de Get-LapsADPassword, Set-LapsADComputerSelfPermission et Set-LapsADReadPasswordPermission relevées sur les captures du TP LAPS ; Find-LapsADExtendedRights, Set-LapsADPasswordExpirationTime et l’erreur « isolated name » vienn… |
| `laps-schema-prompt` | Update-LapsADSchema : question posée pour chaque attribut manquant, relevée sur capture pour les premiers attributs ; ordre des suivants et question d’ajout à la classe « computer » non relevés. |
| `linux-issue` | Bannière de connexion console (/etc/issue) : « Debian GNU/Linux 13 <hôte> tty1 » — libellé reconstitué ; à vérifier sur une installation réelle. |
| `localuser-integres` | Get-LocalUser : descriptions françaises de DefaultAccount et Invité (WDAGUtilityAccount non montré), à vérifier par capture. |
| `lx-networking-unit` | Application de /etc/network/interfaces : « systemctl restart networking » (ifupdown) supposé sur Debian 13 en installation serveur ; à vérifier. |
| `mariadb-denied` | Libellés ERROR 1045 (28000) « Access denied for user … » et ERROR 1130 (HY000) « Host … is not allowed to connect to this MariaDB server » : repris de mémoire, à vérifier (résolution inverse de l’hôte affichée selon skip-name-resolve). |
| `mariadb-nospace` | [ERROR] mariadbd: Disk is full writing './ib_logfile0' (Errcode: 28 "No space left on device") (60-linux.js) |
| `mstsc-ui` | Connexion Bureau à distance : libellés de la boîte de connexion, de l’invite « Sécurité Windows » et messages d’échec (« Le Bureau à distance ne peut pas se connecter à l’ordinateur distant pour l’une des raisons suivantes… », « ne trouve pas l’ordinateur », d… |
| `mysql-banner` | Bannière et numéro de version du client mariadb 11.8 : à vérifier. |
| `mysql-errors` | Libellés ERROR 2002 / 1045 / 1130 du client mariadb : repris de mémoire. |
| `mysql-userops` | Console SQL : RENAME / DROP / CREATE / ALTER USER et GRANT — libellé « ERROR 1396 (HY000): Operation … failed for 'u'@'h' » et sortie « Query OK, 0 rows affected » repris de mémoire ; GRANT à un compte inexistant : comportement exact (création ou ERROR 1133) à… |
| `named-conf-brace` | /etc/bind/named.conf.local: syntax error (60-linux.js) |
| `named-conf-semicolon` | /etc/bind/named.conf.local: missing ';' before '}' (60-linux.js) |
| `named-opt-syntax` | /etc/bind/named.conf.options:1: unexpected end of input (60-linux.js) |
| `named-zone-badip` | dns_rdata_fromtext: … (60-linux.js) |
| `named-zone-nofile` | zone … (60-linux.js) |
| `named-zone-nosoa` | zone … (60-linux.js) |
| `named-zone-notloaded` | (texte composé dans 60-linux.js) |
| `named-zone-notloaded2` | (texte composé dans 60-linux.js) |
| `named-zone-nsnoa` | zone … (60-linux.js) |
| `named-zone-soa` | dns_rdata_fromtext: … (60-linux.js) |
| `named-zone-syntax` | dns_rdata_fromtext: … (60-linux.js) |
| `nano-ui-texts` | Interface nano : version affichée (« GNU nano 8.4 »), libellés du pied de page (^G Aide… ^X Exit) et messages d’état reconstitués de mémoire ; à comparer à la version réellement installée. |
| `nic-description` | Microsoft Hyper-V Network Adapter |
| `notepad-ui` | Bloc-notes : menus, boîte « Ouvrir » simplifiée, message d’échec d’enregistrement dans un dossier protégé reconstitués ; à vérifier par capture. |
| `pannes-proxy` | Pannes du lot proxy : le comportement exact de Squid face à une expression régulière invalide dans la Blacklist (ici : Squid ne démarre pas), face à un cache local jamais enregistré (ne démarre pas), d’un squidGuard sans base chargée (service arrêté, filtrage … |
| `putty-ui` | PuTTY : fenêtre de configuration (catégories, champs Host Name / Port / Connection type), boîte « PuTTY Security Alert », messages « Network error: Connection timed out / refused », « Unable to open connection », invites « login as: » — à vérifier par capture.… |
| `repadmin-kcc` | repadmin /kcc : trois lignes relevées dans un tutoriel français (it-connect.fr), pas sur une capture du projet. |
| `repadmin-syncall` | repadmin /syncall : « Synchronisation totale terminée. » et le bloc « Le serveur suivant n’a pas pu être atteint (topologie incomplète) » viennent d’une capture ; « SyncAll s’est terminé sans erreur. » et la ligne d’erreur « Erreur lors de l’émission de la rép… |
| `rndc-perm` | rndc: neither /etc/bind/rndc.conf nor /etc/bind/rndc.key was found (21-bash-sys.js) |
| `sec-principals-prefix` | Boîte « Sélectionner des utilisateurs… » : saisie d’un principal intégré avec son préfixe (BUILTIN\\…, NT AUTHORITY\\…) acceptée ; comportement exact de la vraie boîte (noms localisés, résolution) à vérifier par capture. |
| `sfc-fr` | sfc /scannow et /verifyonly en français : phrases relevées sur un tutoriel (lecrabeinfo.net) ; retours à la ligne et phrase de fin (« … Les détails sont inclus dans CBS.Log ») à comparer à une capture. Un fichier de System32 remplacé est remis d’origine par /s… |
| `snort-default-passlist` | Snort sous pfSense : contenu exact de la liste de passage « default » et de la valeur « default » de HOME_NET (ici : adresses et sous-réseaux des interfaces, passerelles, serveurs DNS, routes statiques et réseaux VPN) — à vérifier sur capture (écrans Pass List… |
| `snort-rule-syntax` | Snort : liste des options de règle reconnues, messages d’erreur au démarrage (texte propre à ce jeu, pas celui de Snort) et variables $HOME_NET / $EXTERNAL_NET seules prises en charge — à comparer à une capture du journal de démarrage de Snort sous pfSense. |
| `ss-format` | Colonnes de « ss -tulpn » (largeurs, alignement de l’adresse locale, colonne Process) : approximation d’iproute2 6.x. |
| `ssh-client-kex` | Liste KexAlgorithms du client OpenSSH : celle de Debian 13 est reprise comme référence ; à vérifier version par version. |
| `sshd-bad-option` | (texte composé dans 60-linux.js) |
| `sshd-bad-port` | (texte composé dans 60-linux.js) |
| `sshd-terminating` | (texte composé dans 60-linux.js) |
| `systemctl-polkit` | Message « Interactive authentication required. » d’un utilisateur ordinaire sans agent polkit (session SSH) : libellé repris de mémoire. |
| `systemctl-status-format` | Mise en page de « systemctl status » (ligne Loaded / Active / Main PID / CGroup, « Invocation » propre à systemd 257) : reconstituée de mémoire pour Debian 13. |
| `systemctl-symlink` | Created symlink '/etc/systemd/system/multi-user.target.wants/ … (21-bash-sys.js) |
| `systeminfo-format` | Sortie systeminfo : sous-ensemble de champs avec libellés reconstitués, à valider par capture. (10-winshell.js) |
| `sysvol-policies-folders` | Dossiers des GPO dans SYSVOL\<domaine>\Policies : un dossier par GPO nommé par son identifiant {GUID} (valeurs ici dérivées de l’identifiant interne, sauf « Default Domain Policy » = {31B2F340-016D-11D2-945F-00C04FB984F9}) ; casse d’affichage des GUID dans l’E… |
| `uname-string` | Chaîne complète de uname -a pour le noyau 6.12.x de Debian 13 (numéro de build et date) : à vérifier. |
| `vi-ui-texts` | Interface vi (vim-tiny de Debian) : messages « E37 », « E492 », format « "fichier" nL, nB written » exacts d’après la documentation de vim ; absence de numéro de ligne/colonne en barre d’état supposée (ruler désactivé par défaut). |
| `wds-gui-limits` | Console WDS : appareils en attente, multidiffusion, images de capture et de découverte, groupes et filtres de pilotes ne sont pas simulés (entrées grisées ou vues vides). |
| `whoami-groups-format` | Sortie whoami /groups : mise en forme simplifiée (colonnes SID absentes), à valider par capture. (10-winshell.js) |
| `wtask-output` | Module ScheduledTasks : Register-ScheduledTask / Get-ScheduledTask (TaskPath, TaskName, State) et LastRunTime / LastTaskResult relevés sur les captures du TP ; autres propriétés et erreurs reconstituées. State « Ready » affiché en anglais par PowerShell. Seuls… |
| `wtask-results` | Résultat de la dernière exécution d’une tâche (LastTaskResult) : 0 et le code de sortie du script sont certains ; 2147943726 (0x8007052E, nom d’utilisateur ou mot de passe incorrect) quand le serveur ne peut pas récupérer le mot de passe du gMSA, 4294770688 (0… |
| `wtask-robocopy` | robocopy dans la tâche de sauvegarde : codes de retour de la documentation Microsoft (1, 2, 4, 8, 16, cumulables). Le code 16 pour une source, une destination ou un journal inaccessible et pour /B sans les privilèges de sauvegarde, et l’échec 8 quand /MIR veut… |

## Cisco IOS (Packet Tracer / matériel Ramonville) (28)

IOS — copier la sortie console exacte de chaque commande show/debug citée.

| Tag | À confirmer |
|---|---|
| `hsrp-novip` | Groupe sans adresse virtuelle connue (aucun membre n’a « standby N ip ») : le simulateur le laisse en Init ; comportement exact d’IOS à confirmer. |
| `ios-banner` | Texte des messages « % … » non listés dans la documentation d’IOS : repris de mémoire (15.0 / 15.2). |
| `ios-boot-text` | Texte de démarrage affiché après « reload » sur la console : simplifié (le vrai journal de boot d’IOS n’est pas reproduit). (31-ios-cmds.js) |
| `ios-con-ready` | Texte d’attente de la console Cisco : « <hôte> con0 is now available / Press RETURN to get started. » — reconstitué de mémoire. |
| `ios-counters` | Compteurs de « show interfaces » (paquets/octets) : valeurs synthétiques croissantes avec l’uptime, non issues d’un vrai trafic. |
| `ios-help-aaa` | Enable NEW access control commands and functions.(Disables OLD commands.) |
| `ios-mac-static` | Entrées « All … STATIC CPU » de la table MAC : liste de référence d’un 2960, à vérifier. |
| `ios-nat-nopool` | %Pool … (31-ios-cmds.js) |
| `ios-secret-format` | Format des secrets IOS affichés dans running-config (type 5 « $1$xxxx$… ») : valeur dérivée du mot de passe, le sel et la longueur du condensat sont indicatifs. |
| `ios-show-format` | Mise en page exacte de certains « show » (cdp, port-security, dhcp, nat, interfaces) : approximation d’IOS 15.0 (2960) / 15.2 (2911). |
| `ios-ssh-disabled` | %Please create RSA keys to enable SSH (and of at least 768 bits for SSH v2). (32-ios-show.js) |
| `ios-standby-timers` | « show standby » : les délais affichés (prochain hello, expiration du voisin) sont tirés de l’horloge du jeu dans les bornes réelles (hello 3 s, hold 10 s) ; ils ne pilotent pas la bascule, qui est immédiate dans le simulateur. |
| `ios-status-cols` | Alignement exact des colonnes Duplex/Speed de « show interfaces status » pour les débits à 6 caractères (a-1000) : à vérifier. |
| `ios-switchport` | show interfaces switchport : disposition reprise d’une sortie réelle ; les valeurs d’un port inactif ou membre d’un EtherChannel sont à vérifier. (32-ios-show.js) |
| `ios-type7-bad` | Invalid encrypted password: (31-ios-cmds.js) |
| `ios-unsupported` | Commandes IOS réelles non modélisées : le terminal répond « non gérée par le simulateur » au lieu de « Invalid input ». La liste (src/emu/36-ios-real.js) est volontairement limitée aux commandes sûres ; les abréviations acceptées sont approximatives. |
| `ios-user-both` | Please choose one or the other. (31-ios-cmds.js) |
| `ios-version-text` | Texte de « show version » (version d’IOS, dates de compilation, matériel, numéro de série) : valeurs plausibles pour l’image supposée du laboratoire, à vérifier. |
| `l2-ec-modechange` | Ré-saisie de « channel-group N mode … » sur un port déjà membre avec un autre mode (par ex. on → active, desirable → active) : le simulateur remplace le mode sans message ; IOS réel peut exiger de retirer d’abord le port du groupe (« no channel-group ») — comp… |
| `l2-no-po` | « no interface port-channel N » : le simulateur supprime l’interface logique ET la ligne « channel-group » des membres ; le comportement réel d’IOS (membres conservés, interface recréée) n’est pas vérifié. |
| `l2-stp-blocked` | « show spanning-tree blockedports » : mise en page (Name / Blocked Interfaces List, « Number of blocked ports (segments) in the system : N ») reconstituée de mémoire. |
| `ospf-one-process` | Un seul processus OSPF est géré par l’équipement simulé ; la tentative d’en créer un second affiche un message propre au simulateur (pas d’IOS). |
| `ospf-show-format` | Mise en page exacte de « show ip ospf neighbor / interface / show ip protocols » et des routes O / O*E2 : reconstruite de mémoire pour IOS 15.x (2911), à comparer à une capture réelle. |
| `ospf-show-ip-ospf-partial` | « show ip ospf » : seules les lignes dérivables du modèle sont affichées (identifiant, zones, interfaces) ; minuteurs SPF, compteurs et sommes de contrôle LSA, absents, sont à ajouter depuis une capture réelle. |
| `ospf-syslog-text` | Messages %OSPF-5-ADJCHG (formation, perte de voisinage, motifs « Dead timer expired » / « Interface down or detached »), %OSPF-4-DUP_RTRID_NBR et message de changement de router-id : formulations à confirmer sur une capture réelle. |
| `ssh-client-text` | Messages du client OpenSSH (invite de clé d’hôte, « Permission denied », usage) : forme d’OpenSSH 9.x ; la liste exacte des méthodes d’authentification annoncées par IOS (« Permission denied (…) ») est à vérifier. |
| `ssh-ios-closed` | Message du client lorsque l’IOS ferme la connexion à cause d’une access-class (« kex_exchange_identification… ») : forme OpenSSH ≥ 8.7, à vérifier. |
| `ssh-ios-kex` | KexAlgorithms proposés par l’IOS du laboratoire en SSHv2 : valeur indicative (image récente supposée) à vérifier selon la version d’IOS. |

## pfSense (38)

pfSense — captures de l'interface web (Firewall > Rules, NAT, VPN > IPsec, Status) et de /var/log.

| Tag | À confirmer |
|---|---|
| `ipsec-log-authfail` | IKE: réception de AUTHENTICATION_FAILED de … (50-pf.js) |
| `ipsec-log-authfail2` | IKE: la charge utile AUTH reçue de … (50-pf.js) |
| `ipsec-log-ikeok` | IKE_SA … (50-pf.js) |
| `ipsec-log-ikever` | IKE: version IKE incompatible ( … (50-pf.js) |
| `ipsec-log-ikever2` | IKE: version IKE incompatible ( … (50-pf.js) |
| `ipsec-log-noikecfg` | IKE: aucune configuration IKE trouvée pour … (50-pf.js) |
| `ipsec-log-nopropchosen` | IKE: réception de NO_PROPOSAL_CHOSEN de … (50-pf.js) |
| `ipsec-log-nowan` | IKE: pas d’adresse locale disponible sur … (50-pf.js) |
| `ipsec-log-p1-noprop` | IKE: réception de NO_PROPOSAL_CHOSEN de … (50-pf.js) |
| `ipsec-log-p1-noprop2` | IKE: aucune proposition IKE acceptable reçue de … (50-pf.js) |
| `ipsec-log-p2-noprop` | CHILD_SA: réception de NO_PROPOSAL_CHOSEN de … (50-pf.js) |
| `ipsec-log-timeout` | IKE: pas de réponse de … (50-pf.js) |
| `ipsec-log-ts` | CHILD_SA: réception de TS_UNACCEPTABLE de … (50-pf.js) |
| `ipsec-log-ts2` | CHILD_SA: sélecteurs de trafic non acceptables, envoi de TS_UNACCEPTABLE (50-pf.js) |
| `openvpn-gui-ui` | OpenVPN GUI : fenêtre de gestion des connexions (la vraie application vit dans la zone de notification), format des horodatages du journal, texte du fichier .ovpn généré à partir du profil — à vérifier par capture. |
| `pf-console-ifaddr` | Dialogue de l’option 2 « Set interface(s) IP address » (questions, messages de fin) : forme de pfSense 2.7.x reconstituée, à vérifier. |
| `pf-console-menu` | Texte et numérotation du menu de la console pfSense (options 0 à 16, libellés « Enable/Disable Secure Shell (sshd) ») : forme de pfSense 2.7.x, à vérifier selon la version installée. |
| `pf-console-shell` | Invite et commandes du shell (option 8) : invite « [2.7.2-RELEASE][admin@hôte]/root: » ; seul un petit sous-ensemble de commandes FreeBSD est simulé. |
| `pf-default-deny-label` | Default deny rule IPv4 (1000000103) |
| `pf-version` | Version de pfSense affichée (2.7.2-RELEASE) : hypothèse du laboratoire, à aligner sur la VM réelle. |
| `pfsense-gui-apply` | Interface web pfSense : textes des bandeaux « The firewall rule configuration has been changed. The changes must be applied for them to take effect. » (règles, NAT, alias, routes statiques, passerelles, IPsec) et « The changes have been applied successfully. T… |
| `pfsense-gui-cert` | Interface web pfSense, Cert. Manager : l’action « Renew or Reissue » est simplifiée (le certificat redevient valide côté serveur, sans régénération du fichier client) ; les dates de validité ne sont pas modélisées (étiquette Valid / Expired). |
| `pfsense-gui-login` | Interface web pfSense : page de connexion (« Login to pfSense », « Username or Password incorrect ») — à vérifier. |
| `pfsense-gui-look` | Interface web pfSense : habillage (barre sombre, panneaux, boutons) recréé sans logo ni ressource graphique de l’éditeur ; couleurs approximatives. |
| `pfsense-gui-menu` | Interface web pfSense : composition des menus (System, Interfaces, Firewall, Services, VPN, Status, Diagnostics), noms de fichiers des pages (firewall_rules.php, vpn_ipsec.php, status_logs_filter.php…) et libellés des boutons/colonnes reconstitués de mémoire (… |
| `pfsense-gui-nat` | Interface web pfSense, Firewall → NAT : colonnes, intitulés des quatre modes de NAT sortant (Automatic / Hybrid / Manual / Disable), liste « Filter rule association » — à vérifier. |
| `pfsense-gui-pkgmgr` | Interface web pfSense, System > Package Manager : onglets Installed Packages / Available Packages, colonnes, avertissement « Package is configured but not (fully) installed or deprecated » (cité par la fiche de TP), icônes réinstaller/supprimer, journal d’inst… |
| `pfsense-gui-rules` | Interface web pfSense, Firewall → Rules : colonnes (States, Protocol, Source, Port, Destination, Port, Gateway, Queue, Schedule, Description, Actions), libellés « Block private networks and loopback addresses », « Block bogon networks », « Anti-Lockout Rule »,… |
| `pfsense-gui-snort` | Interface web pfSense, paquet Snort : noms de fichiers (snort/snort_interfaces.php, snort_interfaces_edit.php, snort_rules.php, snort_alerts.php, snort_blocked.php, snort_passlist.php…), onglets (Snort Interfaces, Global Settings, Updates, Alerts, Blocked, Pas… |
| `pfsense-gui-snort-modes` | Snort sous pfSense : le moteur de détection du jeu applique les réglages à l’enregistrement et ne simule que le mode Legacy ; la vraie interface demande de redémarrer l’instance après certaines modifications et propose aussi le mode Inline (non simulé). |
| `pfsense-gui-squid` | Interface web pfSense, paquet Squid : onglets (General, Remote Cache, Local Cache, Antivirus, ACLs, Traffic Mgmt, Authentication, Users, Real Time, Status, Sync), noms de fichiers (pkg_edit.php?xml=squid.xml, squid_nac.xml, squid_monitor.php), libellés des cas… |
| `pfsense-gui-squid-errs` | Interface web pfSense, Squid > General : messages d’erreur à l’enregistrement (cache local non enregistré, AC absente pour l’interception SSL) reconstitués ; seule la contrainte est documentée par la fiche de TP. |
| `pfsense-gui-squidguard` | Interface web pfSense, paquet squidGuard : onglets (General settings, Common ACL, Groups ACL, Target categories, Times, Rewrites, Blacklist, Log, XMLRPC Sync), bouton Apply et ligne « SquidGuard service state: STARTED » (cités par la fiche de TP), cadre Target… |
| `pfsense-gui-status` | Interface web pfSense, Status/Diagnostics : disposition du tableau de bord (System Information, Interfaces, Gateways, Services Status), colonnes des journaux (Act, Time, Interface, Rule, Source, Destination, Protocol), format de l’état IPsec (Established / Dis… |
| `pfsense-gui-system` | Interface web pfSense, System/Interfaces/Services : intitulés des pages General Setup, Routing (Gateways, Static Routes), Cert. Manager, User Manager, Interfaces, DNS Resolver, messages de validation (ex. passerelle hors du sous-réseau de l’interface) — à véri… |
| `pfsense-gui-testport` | Interface web pfSense, Diagnostics → Test Port : texte du résultat (« Connection to … succeeded! ») — à vérifier. |
| `pfsense-gui-vpn` | Interface web pfSense, VPN : intitulés des pages IPsec (Tunnels, Phase 1, Phase 2) et OpenVPN (Servers), listes d’algorithmes et de groupes DH, libellés de colonnes — à vérifier. Le tableau des serveurs OpenVPN omet la colonne « Crypto » (le modèle ne porte pa… |
| `snort-block-legacy` | Snort sous pfSense, mode Legacy : toute alerte d’une interface avec « Block Offenders » inscrit l’adresse source (ou destination, ou les deux) dans la table snort2c, sauf adresse de la liste de passage ; libellé du journal de pare-feu pour ce blocage reconstit… |

## Windows Server — consoles graphiques (SRV-DC1 / SRV-FIC) (60)

Console MMC — une capture d'écran par fenêtre/onglet/boîte de dialogue citée (taille normale, thème par défaut).

| Tag | À confirmer |
|---|---|
| `adpriv-runas-prog` | Le simulateur n’ouvre par runas qu’une invite de commandes (cmd) ou une console PowerShell (powershell). (14-ad-priv-cmd.js) |
| `aduc-advanced` | ADUC, Fonctionnalités avancées : l’onglet Sécurité ne montre que les délégations modélisées et l’Éditeur d’attributs du domaine que quelques attributs ; le conteneur System et LostAndFound, visibles sur un vrai domaine, ne sont pas ajoutés à l’arbre. |
| `aduc-delegwiz` | Assistant Délégation de contrôle : enchaînement des pages et libellés (tâches courantes, « Créer une tâche personnalisée à déléguer », type d’objet, autorisations) reconstitués ; seule la création d’objets Ordinateur agit, les autres tâches réelles sont annonc… |
| `aduc-gui` | Utilisateurs et ordinateurs Active Directory : arborescence (Builtin, Computers, Domain Controllers, ForeignSecurityPrincipals, Managed Service Accounts, Users), colonnes Nom/Type/Description, onglets Général/Compte/Membre de, grille des horaires d’accès, boît… |
| `aduc-gui-limits` | ADUC : seuls les onglets Général, Compte et Membre de d’un utilisateur, Général et Membres d’un groupe sont simulés (adresse, profil, téléphones, organisation, appel entrant, etc. absents) ; les horaires d’accès sont exprimés en UTC ; la suppression d’une unit… |
| `aduc-laps` | ADUC, onglet LAPS d’un ordinateur : libellés, format de la date et boutons relevés sur les captures du TP LAPS ; aspect de l’onglet quand le compte n’a pas le droit de lire ou de déchiffrer (champs vides, boutons grisés) reconstitué ; le calendrier de la date … |
| `aduc-msg` | ADUC : textes des messages (compte désactivé/activé, confirmation de suppression, mot de passe réinitialisé, échec de complexité, accès refusé, objet protégé contre la suppression) reconstitués ; à vérifier par capture. |
| `audit-listlog` | Get-WinEvent -ListLog : colonnes LogMode, MaximumSizeInBytes, RecordCount, LogName ; la taille des journaux autres que Security est la valeur par défaut (20 971 520 octets). |
| `audit-wecutil-sid` | wecutil gs : le SID d’un ordinateur ajouté par son nom est calculé par le simulateur ; un fichier XML qui autorise un SID précis n’est pas géré (utiliser DC, DD ou la fenêtre Abonnements). |
| `bare-wdsmgfw` | Gestionnaire de démarrage WDS (« Press ENTER for network boot service », menu des images, « Loading files… ») : disposition reconstituée. |
| `browser-gui` | Navigateur : pages d’erreur (« Impossible d’accéder à ce site », ERR_NAME_NOT_RESOLVED, ERR_CONNECTION_TIMED_OUT, ERR_CONNECTION_REFUSED, ERR_ADDRESS_UNREACHABLE), page « Votre connexion n’est pas privée » (NET::ERR_CERT_*), pages d’erreur IIS et libellés reco… |
| `certlm-gui` | Certificats (ordinateur local) : magasins Personnel et Autorités de certification racines de confiance, colonnes et assistant « Inscription de certificats » (renouvellement avec la même clé auprès de CA-FormaTech) simplifiés et reconstitués de mémoire. |
| `compmgmt-ui` | Gestion de l’ordinateur : arborescence (Outils système, Dossiers partagés, Utilisateurs et groupes locaux, Services et applications) et partages par défaut (C$ « Partage par défaut », ADMIN$ « Administration à distance », IPC$ « IPC distant ») — libellés à vér… |
| `datetime-ui` | Date et heure : fenêtre simplifiée (heure automatique, modification manuelle, synchronisation) ; libellés à vérifier. |
| `dhcp-gui` | Console DHCP : arborescence (Étendue [id] nom, Pool d’adresses, Concessions d’adresses, Réservations, Options d’étendue, Options de serveur), colonnes, menus et boîtes de dialogue reconstitués de mémoire (version française) ; libellé « ** Inactive ** » et text… |
| `dhcp-gui-limits` | Console DHCP : l’assistant « Nouvelle étendue », les stratégies, les filtres, IPv6 et le basculement ne sont pas simulés (entrées grisées). |
| `dhcp-option-label-click` | Console DHCP, options d’étendue : cliquer le libellé d’une option la sélectionne, cocher la case l’active — comportement exact de la vraie console à confirmer par la capture R-71. |
| `dns-gui` | Gestionnaire DNS : arborescence (Zones de recherche directes/inversées, Points d’approbation, Redirecteurs conditionnels), libellés des types d’enregistrement (« Hôte (A) », « Alias (CNAME) », « Pointeur (PTR) »…), colonnes et boîtes de dialogue reconstitués d… |
| `dns-gui-limits` | Gestionnaire DNS : zones secondaires/stub, MX et autres types, délégations (assistant), vieillissement/nettoyage et mises à jour dynamiques (liste grisée, sans effet) ne sont pas simulés. |
| `dns-soa` | Gestionnaire DNS : la ligne « Début d’autorité (SOA) » est synthétisée (numéro de série compté par le simulateur, responsable « hostmaster ») car le modèle ne stocke pas de SOA ; format de la colonne Données à vérifier. |
| `domtrust-gui` | Domaines et approbations Active Directory : onglet Approbations, propriétés d’une approbation (Valider), assistant « Nouvelle approbation » simplifié ; textes de validation et d’échec reconstitués ; à vérifier par capture. |
| `dsac-gui` | Centre d’administration Active Directory : arborescence, formulaire « Créer Paramètres de mot de passe » et fenêtre des paramètres résultants reconstitués ; les autres objets y sont en lecture seule. À vérifier par capture. |
| `evt-gui` | Observateur d’événements : arborescence, colonnes, volet Détail et libellés des actions reconstitués (version française) ; noms des journaux d’applications et de services (DHCP-Server, DNS Server, GroupPolicy) à vérifier par capture. |
| `explorer-drives` | Lecteurs réseau dans l’Explorateur : nom « partage (\\\\serveur) (X:) » et croix rouge quand le serveur ne répond pas, conformes à Windows 10 ; le type « Lecteur réseau déconnecté » et le texte français de la boîte « Restauration des connexions réseau » sont r… |
| `explorer-ui` | Explorateur : libellés des colonnes, de la barre d’outils, des volets de navigation et messages d’erreur d’accès (« n’est pas accessible », 0x80070035, 0x80070043, « Accès au dossier refusé ») reconstitués de mémoire en français ; à vérifier par capture. |
| `filehash` | Get-FileHash : colonnes Algorithm, Hash, Path de la documentation Microsoft ; empreintes simulées (stables et égales pour deux fichiers identiques, mais pas de vraies valeurs). |
| `fsprops-ui` | Propriétés de dossier (Partage / Sécurité / Paramètres de sécurité avancés / Accès effectif) : libellés français, noms des autorisations et textes des boîtes reconstitués de mémoire ; la liste détaillée des autorisations de l’onglet « Accès effectif » est une … |
| `gpmc-after-delete` | GPMC : après la suppression du GPO affiché, la console revient à la liste « Objets de stratégie de groupe » (ou au conteneur parent d’un lien supprimé) ; la sélection et l’arbre exacts de la vraie console après suppression ne sont pas sourcés : à vérifier par … |
| `gpmc-gui` | GPMC : arborescence (Forêt, Domaines, Objets de stratégie de groupe, Filtres WMI, Sites, Modélisation, Résultats), onglets « Objets de stratégie de groupe liés / Héritage / Étendue / Détails / Paramètres / Délégation », colonnes, menus contextuels et libellés … |
| `gpmc-gui-limits` | GPMC : modélisation de stratégie, filtres WMI, GPO Starter, sauvegarde/restauration, rapports HTML, délégation fine (seule la lecture est modélisée) et gestion des sites ne sont pas simulés ; ordre d’un nouveau lien (ajouté en dernier) à vérifier. |
| `gpmc-wellknown-principals` | GPMC, sélecteur d’objets de la délégation / du filtrage de sécurité : « Utilisateurs authentifiés » et « Tout le monde » sont acceptés comme identités spéciales ; libellé exact et comportement de la vraie boîte à confirmer par capture (voir aussi sec-principal… |
| `gpresult-gui` | Résultats de stratégie de groupe (GPMC) : assistant simplifié et libellés des raisons de refus (« Filtrage de sécurité », « Désactivé(e) ») reconstitués ; à vérifier par capture. |
| `iis-400-host` | Nom d’hôte non valide. |
| `iis-401-3` | Vous n’avez pas l’autorisation d’afficher ce répertoire ou cette page avec les informations d’identification que vous avez fournies (accès refusé en raison de listes de contrôle d’accès). |
| `iis-403-14` | Un document par défaut n’est pas configuré pour l’URL demandée et l’exploration de répertoire n’est pas activée sur le serveur. |
| `iis-404-0` | Le répertoire ou le fichier que vous recherchez a été supprimé, a changé de nom ou est temporairement indisponible. |
| `iis-503` | Service indisponible. |
| `iis-gui` | Gestionnaire IIS : arborescence (Pools d’applications, Sites), colonnes, boîte « Liaisons de sites », « Modifier la liaison de site », « Documents par défaut », « Certificats de serveur » reconstitués de mémoire (version française). |
| `iis-gui-limits` | Gestionnaire IIS : seules les fonctionnalités Certificats de serveur, Documents par défaut, Liaisons, Pools d’applications et démarrage/arrêt de site/serveur sont simulées (pas de Module, Authentification, Journalisation, etc.). |
| `iisreset-fr` | iisreset : messages français (« Tentative d’arrêt… », « Arrêt d’Internet services réussi », « Tentative de démarrage… », « Redémarrage d’Internet services réussi ») et options /stop /start /restart /status reconstitués de mémoire. |
| `inetcpl-gui` | Options Internet (inetcpl.cpl) : onglets de la feuille « Propriétés de : Internet », libellés du bouton « Paramètres réseau », de la fenêtre « Paramètres du réseau local (LAN) » (cases « Utiliser un serveur proxy pour votre réseau local », « Ne pas utiliser de… |
| `ls-format` | Mise en forme de ls (colonnes, ls -l, dates « Oct 27 07:12 », total en blocs de 1 Kio) : approximation de coreutils 9.x. |
| `lusrmgr-ui` | Utilisateurs et groupes locaux : colonnes, onglets « Général / Membre de » et message d’indisponibilité sur un contrôleur de domaine reconstitués de mémoire — à vérifier par capture. |
| `mmc-remote` | Connexion à un autre ordinateur depuis une console MMC : texte de la boîte « Sélectionner un ordinateur » et des messages d’échec reconstitués. |
| `ncpa-gui` | Connexions réseau (ncpa.cpl) : barre d’outils, libellés d’état, boîtes « État », « Détails de connexion réseau », « Propriétés de Ethernet » (liste des composants) et « Propriétés de Protocole Internet version 4 (TCP/IPv4) » reconstitués de mémoire (français) … |
| `repadmin-replsummary` | repadmin /replsummary : en-têtes, colonnes et lignes sans erreur relevés sur un Windows Server 2022 français. Reconstitués d’après la version anglaise : la ligne en échec « 5 /   5  100  (code) texte », les durées de plus d’une heure (« 03h:12m:05s », « 1d.02h… |
| `rig-printer-lcd` | Panneau de l’imprimante : arborescence de menus générique (Informations / Réseau / Redémarrer) ; les libellés réels dépendent du constructeur — à vérifier si un modèle précis doit être imité. |
| `servermgr-ui` | Gestionnaire de serveur : arborescence, libellés des tuiles (« Facilité de gestion », « Événements », « Services »), menus Gérer / Outils / Afficher / Aide, volet « Propriétés » du serveur local — reconstitués de mémoire en français ; les lignes Performances e… |
| `smb-sessions` | Get-SmbSession (SessionId, ClientComputerName, ClientUserName, NumOpens) et Get-SmbOpenFile (FileId, SessionId, Path, ShareRelativePath, ClientComputerName, ClientUserName) : colonnes de la documentation Microsoft ; largeur des colonnes et identifiants simulés… |
| `squid-log-cols` | Squid (Services > Squid Proxy Server > Real Time) : colonnes du tableau « Squid - Access Logs » (Date, IP, Status, Address, Destination) et formats TCP_TUNNEL/200, TCP_MISS/200, TCP_DENIED/403 : les statuts viennent de la fiche de TP ; les colonnes et l’ordre … |
| `svc-gui` | Services (services.msc) : libellés des colonnes, du menu contextuel, des boîtes « Propriétés » et « Contrôle de service », message d’erreur « Windows n’a pas pu démarrer le service… » reconstitués ; descriptions des services volontairement absentes (non vérifi… |
| `sysprops-remote` | Propriétés système › onglet « Utilisation à distance » : libellés des options (« Ne pas autoriser… », « Autoriser les connexions à distance à cet ordinateur », authentification au niveau du réseau) reconstitués de mémoire ; l’option NLA n’est pas modélisée (ca… |
| `taskschd-gui` | Planificateur de tâches : colonnes, onglets (Général, Déclencheurs, Actions, Conditions, Paramètres, Historique), « Prêt », « À 22:00 tous les jours » et options de sécurité relevés sur les captures du TP ; phrases de la colonne « Résultat de la dernière exécu… |
| `wds-answer-labels` | Console WDS, onglet Réponse PXE : libellés français des trois choix reconstitués de l’anglais (Do not respond…, Respond only to known…, Respond to all…). |
| `wds-gui` | Console « Services de déploiement Windows » : arborescence (Images d’installation, Images de démarrage, Appareils en attente, Transmissions par multidiffusion, Pilotes), menus, assistants et onglets de propriétés reconstitués de l’anglais (version française ré… |
| `wds-roles-wizard` | Gestionnaire de serveur, « Ajouter des rôles et des fonctionnalités » : assistant réduit au choix du rôle ; seul le rôle WDS y est simulé. Étapes et libellés reconstitués. |
| `wds-sysvol` | Le volume sélectionné est aussi le volume système Windows. Il est recommandé de placer le dossier d’installation à distance sur un autre volume. (69b-wds-console.js) |
| `wf-gui` | Pare-feu Windows Defender avec fonctions avancées de sécurité : arborescence, colonnes (Nom, Groupe, Profil, Activé, Action…), menus, boîte de propriétés (Général / Protocoles et ports / Avancé), assistant « Nouvelle règle » (type Port) et « Propriétés du pare… |
| `wf-gui-limits` | Pare-feu avancé : règles de programme, personnalisées, de sécurité de connexion, analyse, filtrage par profil/groupe et export non simulés ; règles sortantes listées sans création. |
| `winpe-shell` | Console de Windows PE (Maj+F10) : invite X:\Sources>, carte présentée par ipconfig et textes français reconstitués ; seules ipconfig, ping, type, dir, cls, wpeutil et exit y répondent dans le simulateur. |

## Windows — ligne de commande / PowerShell (76)

cmd / PowerShell — copier le texte brut de la sortie (police fixe), sur Windows Server 2022 et Windows 10 en français.

| Tag | À confirmer |
|---|---|
| `adpriv-dsacls-none` | (aucune délégation « créer des objets ordinateur » sur cet objet ; les autres entrées ne sont pas modélisées par le simulateur) (14-ad-priv-cmd.js) |
| `adpriv-dsacls-spec` | Le simulateur ne modélise que la délégation « créer des objets ordinateur » : /G DOMAINE\groupe:CC;computer. (14-ad-priv-cmd.js) |
| `audit-hors-chapitre` | Le simulateur ne modélise « … (15-audit-cmd.js) |
| `audit-wecutil-qc` | Le mode de démarrage du service sera changé en Démarrage automatique (début différé). Voulez-vous continuer (O- oui ou N- non) ? (15-audit-cmd.js) |
| `cmd-chcp` | chcp : « Page de codes active : 850 » (console française) et message d’erreur « Page de codes incorrecte » reconstitués de mémoire ; changer de page n’a pas d’effet sur l’affichage du simulateur. |
| `cmd-unc` | cmd.exe et les chemins réseau : « Le chemin réseau n’a pas été trouvé. », « Le nom de réseau est introuvable. » et le refus de cd (« CMD ne prend pas en charge les chemins UNC comme répertoires en cours. ») reconstitués en français, à valider par capture. |
| `del-s-line` | Fichier supprimé - (16-wds-cmd.js) |
| `gpo-ps` | Get-GPO, New-GPO, New-GPLink, Set-GPLink, Remove-GPLink, Get-GPInheritance, Set-GPRegistryValue, Get-GPRegistryValue, Remove-GPRegistryValue : propriétés affichées reconstituées de la documentation Microsoft. Set-GPRegistryValue ne comprend que les clés de Win… |
| `gpresult-fr` | gpresult /r en français : intitulés de sections (PARAMÈTRES DE L’ORDINATEUR / DE L’UTILISATEUR, Objets de stratégie de groupe appliqués, motifs de filtrage) reconstitués de mémoire. |
| `gpupdate-logoff-notice` | gpupdate : avis de fermeture de session pour les paramètres utilisateur nécessitant une ouverture de session — libellé non vérifié. (12-wincmd-sys.js) |
| `icacls-fr` | icacls : format des ACE ((OI)(CI)(F)…) exact ; « fichier traité : … » et « n fichiers correctement traités ; échec du traitement de 0 fichiers » relevés sur capture (TP1). Messages d’erreur (nom de compte inconnu, paramètre non valide) reconstitués. |
| `ipconfig-adapter-disabled` | ipconfig n’affiche pas les cartes désactivées (état « Désactivé ») : comportement attendu de Windows, à confirmer par capture. |
| `ipconfig-elevation` | ipconfig /release et /renew exigent une élévation sous Windows 10 (message « L’opération demandée nécessite une élévation. ») ; /flushdns autorisé ici sans élévation : à vérifier. |
| `ipconfig-format` | ipconfig / ipconfig /all : libellés français, colonne des deux-points et pointillés reconstitués de mémoire (numéro de colonne, libellés « Type de nœud », « Routage IP activé », IAID/DUID DHCPv6), à valider par capture. |
| `laps-denied` | Module LAPS : texte exact du refus de Update-LapsADSchema sans le groupe Administrateurs du schéma, et des applets Set-LapsAD… sans droit sur l’OU, non relevé : message générique « Accès refusé ». |
| `laps-ev-selfperm` | LAPS received an LDAP_INSUFFICIENT_RIGHTS error trying to update the password using the LAPS password attribute. You should update the permissions on this computer's container using the Set-LapsADComputerSelfPermission cmdlet. |
| `laps-invoke-error` | Invoke-LapsPolicyProcessing et Reset-LapsPassword : silencieux en cas de réussite ; en cas d’échec, texte générique suivi du renvoi vers le journal LAPS/Operational (le vrai texte cite un code d’erreur, non relevé). |
| `net-cmd-fr` | Sorties de net use / view / user / group / share / time / accounts / start / stop en français : libellés et mise en page reconstitués de mémoire. |
| `net-share-write-fr` | net share Nom=chemin /GRANT: /REMARK: /DELETE : messages de succès (« … a été partagé. », « … a été supprimé. ») et erreurs 2118 / 2310 / 3 en français reconstitués de mémoire. |
| `netsh-fr` | netsh interface ip / advfirewall : libellés français reconstitués de mémoire. |
| `netsh-set-interface` | netsh interface set interface name="…" admin=enabled/disabled : exécution silencieuse (pas de message) et mot-clé « admin » en anglais reconstitués de mémoire. |
| `netstat-arp-route-format` | netstat -an, arp -a, route print : en-têtes et libellés français reconstitués de mémoire. |
| `nltest-dsregdns` | nltest /dsregdns : libellé de confirmation non vérifié. (12-wincmd-sys.js) |
| `nltest-fr` | nltest /dsgetdc, /sc_query : libellés français et indicateurs reconstitués de mémoire. |
| `nslookup-format` | nslookup en français : « Serveur : », « Address: », « Nom : », « Réponse ne faisant pas autorité : », « *** x ne parvient pas à trouver y: Non-existent domain », délais « DNS request timed out. / timeout was 2 seconds. » — reconstitués de mémoire. |
| `nslookup-no-dns` | nslookup sans serveur DNS configuré : sortie non vérifiée. (11-wincmd-net.js) |
| `ping-fr-format` | ping en français : « Envoi d’une requête 'Ping' … », « Réponse de … : octets=32 temps<1ms TTL=… », « Statistiques Ping pour … », « Délai d’attente de la demande dépassé. », « Impossible de joindre l’hôte/le réseau de destination. », « Échec de la transmission.… |
| `ping-linux-format` | Sortie d’iputils-ping sur Debian 13 (ligne d’en-tête, temps avec décimales, statistiques) : approximation. |
| `ps-addomain-format` | Get-ADDomain : sous-ensemble des propriétés (ComputersContainer, DistinguishedName, DNSRoot, Name, NetBIOSName, ObjectClass, PDCEmulator, UsersContainer) ; le vrai cmdlet en affiche une trentaine (DomainMode, Forest, RIDMaster, QuotasContainer…). Ordre alphabé… |
| `ps-addsdc` | Install-ADDSDomainController : invites SafeModeAdministratorPassword et de confirmation, avertissements et objet de résultat reconstitués ; le vrai assistant affiche plusieurs avertissements (algorithmes compatibles Windows NT 4.0, délégation DNS) que le simul… |
| `ps-addsdc-prereq` | (texte composé dans 15-ad-repl-cmd.js) |
| `ps-adforest` | Get-ADForest : sous-ensemble des propriétés réelles (ForestMode déduit du niveau fonctionnel du monde simulé). |
| `ps-adpriv-output` | Get-ADObject (racine du domaine, ms-DS-MachineAccountQuota), Get-/New-/Set-ADFineGrainedPasswordPolicy, Add-ADFineGrainedPasswordPolicySubject, Get-ADUserResultantPasswordPolicy et New-ADComputer : propriétés et ordre reconstitués de mémoire (liste alphabétiqu… |
| `ps-adremove-confirm` | Remove-ADComputer, Remove-ADGroupMember et Remove-ADFineGrainedPasswordPolicy demandent confirmation (documentation Microsoft : -Confirm:$false pour l’éviter) ; opération « Set » ou « Remove » et nom distinctif de la cible de mémoire, à comparer avec un Window… |
| `ps-adreplication` | Get-ADReplicationPartnerMetadata et Get-ADReplicationFailure : noms des propriétés d’après Microsoft Learn (sous-ensemble), une ligne par partenaire entrant ; valeurs calculées par le simulateur, mise en page non relevée. |
| `ps-confirm` | Invite de confirmation PowerShell de Remove-SmbShare, Revoke-SmbShareAccess et Disable-NetAdapter : structure « Confirmer / Voulez-vous vraiment effectuer cette action ? / Opération « … » en cours sur la cible « … » » et ligne de choix « [O] Oui  [T] Oui pour … |
| `ps-dhcp-remove-option` | L’option spécifiée est introuvable … (16-wds-cmd.js) |
| `ps-dhcp-resa` | Add- / Remove-DhcpServerv4Reservation et Remove-DhcpServerv4Lease : textes d’erreur français et numéros DHCP 200xx reconstitués. |
| `ps-dhcp-stats` | Get-DhcpServerv4ScopeStatistics : adresses libres = plage moins les exclusions et les adresses en service ; une réservation déjà utilisée est comptée en service, pas en réservée. |
| `ps-divzero` | Division par zéro en PowerShell : message « Tentative de division par zéro. » reconstitué de mémoire (la vraie sortie ajoute les lignes « Au caractère Ligne:1 : … » et CategoryInfo). |
| `ps-errors-fr` | Messages d’erreur PowerShell en français (« n’est pas reconnu en tant que nom d’applet de commande… », « Impossible de trouver un service… », « Ce nom n’existe pas. ») reconstitués de mémoire. |
| `ps-format` | Sortie de ps aux (colonnes, processus noyau et systemd, tailles mémoire) : plausible, non issue d’une capture. |
| `ps-formats` | Mise en forme PowerShell (tables, listes, en-têtes de Get-WinEvent, Get-Service, Get-DhcpServerv4Scope, Get-DnsServerResourceRecord…) : colonnes fidèles aux propriétés réelles, largeurs et libellés d’erreur en français reconstitués de mémoire. |
| `ps-get-command-modules` | Get-Command : colonne Source (module) et Version affichées par le simulateur selon le nom de l’applet de commande (ActiveDirectory 1.0.1.0, DhcpServer / DnsServer / NetSecurity / SmbShare / NetAdapter 2.0.0.0, NetTCPIP / DnsClient 1.0.0.0, WebAdministration 1.… |
| `ps-get-feature` | Get-WindowsFeature : colonnes Display Name, Name et Install State d’après la documentation ; le simulateur n’affiche que les rôles qu’il connaît (la vraie liste en compte plus de deux cents). Noms français des rôles reconstitués. |
| `ps-get-feature-unknown` | Le simulateur ne connaît pas cette fonctionnalité : … (16-wds-cmd.js) |
| `ps-iis` | Get-Website / Start-Website / Stop-Website / Get-WebBinding / Set-WebBinding / Get-IISSite / Start-IISSite / Stop-IISSite : colonnes (Name, ID, State, Physical Path, Bindings ; protocol, bindingInformation, sslFlags), PhysicalPath en %SystemDrive%, libellé « S… |
| `ps-install-feature` | Install-WindowsFeature : colonnes Success / Restart Needed / Exit Code / Feature Result d’après la documentation ; noms français des fonctionnalités installées reconstitués. |
| `ps-install-feature-client` | Install-WindowsFeature ne s’exécute que sur Windows Server : la cible est un système client. (15-ad-repl-cmd.js) |
| `ps-install-feature-unknown` | Le simulateur n’installe que les rôles AD-Domain-Services et WDS (un seul à la fois, avec ses outils). Fonctionnalité demandée : … (15-ad-repl-cmd.js) |
| `ps-invoke-gpupdate` | Invoke-GPUpdate : la vraie applet crée une tâche planifiée sur la machine visée et rend la main sans rien afficher ; ici l’actualisation est faite aussitôt. Texte de l’échec à distance reconstitué. |
| `ps-missing-param` | Paramètre attendu et absent : - … (13-powershell.js) |
| `ps-needarg` | PowerShell demanderait ici, ligne par ligne, la valeur de … (16-wds-cmd.js) |
| `ps-netadapter-admin` | Enable-NetAdapter / Disable-NetAdapter : Enable s’exécute sans invite, Disable demande confirmation sans -Confirm:$false (voir ps-confirm) ; Get-NetAdapter affiche « Disabled » pour une carte désactivée (LinkSpeed 0 bps) — à confirmer par capture. |
| `ps-netconnectionprofile` | Get-NetConnectionProfile : nom du réseau affiché quand le domaine n’est pas détecté (« Réseau ») et valeurs IPv4Connectivity / IPv6Connectivity reconstitués ; à vérifier par capture. |
| `ps-netroute-metric` | Get-NetRoute : métriques affichées (256 pour un réseau direct, 0 ou 256 pour la passerelle, 25 pour l’interface) : valeurs usuelles, non relevées sur ces machines. |
| `ps-newadcomputer-exists` | Le compte spécifié existe déjà (13-powershell.js) |
| `ps-newadcomputer-refus` | New-ADComputer refusé faute de droit et de quota : message, catégorie et identifiant d’erreur reconstitués (code 8557, quota de comptes ordinateur dépassé), à relever sur un domaine réel avec ms-DS-MachineAccountQuota = 0 et un compte sans délégation. |
| `ps-pso-exists` | Un objet portant ce nom existe déjà (13-powershell.js) |
| `ps-set-netconnectionprofile` | Set-NetConnectionProfile : refus de changer un réseau authentifié par le domaine, ou de choisir DomainAuthenticated à la main (Windows le décide seul, d’après Microsoft Learn) ; texte français de l’erreur reconstitué. |
| `ps-smb-write` | New-SmbShare / Remove-SmbShare / Grant-SmbShareAccess / Revoke-SmbShareAccess : paramètres, objets retournés et messages d’erreur reconstitués de mémoire (l’invite de confirmation de Remove-/Revoke- sans -Force est émulée : voir ps-confirm). |
| `ps-wds-output` | Module WDS : noms d’applets et de paramètres d’après Microsoft Learn ; propriétés affichées réduites à celles que le simulateur tient à jour (ImageName, FileName, Architecture, Enabled…), ordre et mise en page non relevés. |
| `ps-wds-overwrite` | Un fichier d’installation sans assistance est déjà associé à cette image. Utilisez -OverwriteUnattend pour le remplacer. (16-wds-cmd.js) |
| `ps-windows-image` | Get-WindowsImage : propriétés ImageIndex, ImageName et ImageDescription exactes (Microsoft Learn) ; ImageSize n’est pas affichée, le simulateur ne connaît pas la taille des images. |
| `ps-winevent-hash` | Impossible de lier le paramètre « FilterHashtable ». Il attend une table entre accolades : @{LogName="Security";Id=4720}. (13-powershell.js) |
| `reg-unsupported` | Commande reg réelle, mais le simulateur ne gère que query, add et delete sur les clés utiles aux tickets (service WdsServer). (16-wds-cmd.js) |
| `repadmin-noserver` | Le simulateur ne joint pas ce contrôleur : … (15-ad-repl-cmd.js) |
| `repadmin-options-flag` | Le simulateur ne gère que les options DISABLE_INBOUND_REPL et DISABLE_OUTBOUND_REPL (précédées de + ou de -). (15-ad-repl-cmd.js) |
| `runas-1331` | 1331 : Cet utilisateur ne peut pas se connecter car ce compte est actuellement désactivé. (14-ad-priv-cmd.js) |
| `sc-fr` | Sorties de sc query / qc / start / stop en français : libellés (NOM_SERVICE, ÉTAT, TYPE_DÉMARRAGE…) reconstitués de mémoire. |
| `tracert-format` | tracert en français : « Détermination de l’itinéraire vers … », « avec un maximum de 30 sauts : », « Itinéraire déterminé. », « signale : » — reconstitués de mémoire. |
| `w32tm-fr` | w32tm /query /status en français : libellés (Indicateur de saut, Strate, ID de référence…) reconstitués de mémoire. |
| `wdsutil-opt60` | Le service DHCP n’est pas installé sur ce serveur : l’option 60 n’a de sens que si DHCP et WDS sont sur la même machine. (16-wds-cmd.js) |
| `wdsutil-output` | wdsutil : bannière, titres de /Get-Server /Show:Config, « La commande s’est terminée correctement. » et messages d’erreur traduits de l’anglais ; /Show:Config réduit aux rubriques que le simulateur calcule. |
| `wdsutil-unsupported` | Option réelle de wdsutil non gérée par le simulateur. Gérées : /Initialize-Server, /Uninitialize-Server, /Get-Server, /Set-Server (/AnswerClients, /UseDhcpPorts, /DhcpOption60, /NewMachineNamingPolicy, /WdsUnattend), /Start-Server, /Stop-Server, /Add-Image, /S… |
| `win-fr-syntax-errors` | Messages d’erreur cmd.exe en français : « n’est pas reconnu en tant que commande interne ou externe, un programme exécutable ou un fichier de commandes. », « Le chemin d’accès spécifié est introuvable. », « Accès refusé. » — reconstitués de mémoire, à valider … |

## Windows Client (PC-01 / PC-02) — ouverture de session et messages système (25)

Poste Windows 10 en français — capture de l'écran de connexion et des boîtes de message (une par cas), texte exact.

| Tag | À confirmer |
|---|---|
| `curl-win-errors` | Messages d’erreur de curl.exe sous Windows (schannel) : formulation exacte non vérifiée pour les erreurs de certificat. |
| `fsmgmt-close` | Voulez-vous vraiment fermer cette session ? (78-app-servermgr.js) |
| `logon-acctexp` | Votre compte a expiré. Contactez votre administrateur système. |
| `logon-badpwd` | Le nom d’utilisateur ou le mot de passe est incorrect. |
| `logon-disabled` | Votre compte a été désactivé. Contactez votre administrateur système. |
| `logon-hours` | Votre compte a des restrictions d’horaire qui vous empêchent de vous connecter pour le moment. Réessayez plus tard. |
| `logon-locked` | Le compte référencé est actuellement verrouillé et ne peut pas être utilisé pour ouvrir une session. |
| `logon-nologon` | Il n’y a actuellement aucun serveur d’ouverture de session disponible pour traiter la demande d’ouverture de session. |
| `logon-pwdexp` | Votre mot de passe a expiré et doit être modifié. |
| `logon-secure` | La relation d’approbation entre cette station de travail et le domaine principal a échoué. |
| `logon-time` | Le décalage horaire entre le client et le serveur est trop important. |
| `logon-workstation` | Votre compte est configuré de façon à vous empêcher d’utiliser cet ordinateur. Essayez un autre ordinateur. |
| `ncpa-ipv4-validation` | Propriétés TCP/IPv4 : Windows peut avertir lorsque la passerelle n’appartient pas au sous-réseau défini ; le simulateur accepte la saisie sans avertissement (texte exact non vérifié). C’est volontairement plus permissif que la réalité. |
| `svc-nlasvc-name` | Connaissance des emplacements réseau |
| `svc-wds-name` | Serveur des services de déploiement Windows |
| `uac-local-admin` | Boîte UAC : le compte administrateur local d’un poste (saisi « nom », « .\\nom » ou « HÔTE\\nom ») est accepté comme à l’ouverture de session ; sur un contrôleur de domaine, l’existence de comptes locaux (le modèle en porte, la vraie machine n’a pas de base lo… |
| `win-cmd-banner` | Bannière cmd.exe : « Microsoft Windows [version 10.0.<build>] » + « (c) Microsoft Corporation. Tous droits réservés. » ; numéro de révision de build non connu (19045.x / 20348.x). |
| `win-cred-dialog` | Entrer les informations d’identification réseau (63-app-explorer.js) |
| `win-find-quotes` | « find » sans guillemets autour du texte (ou appelé depuis PowerShell, qui les retire) : échec certain, mais le libellé français exact « FIND : format de paramètre incorrect » est reconstitué. |
| `win-logon-ui` | Écran de connexion Windows (verrouillage, tuile « Autre utilisateur », libellé « Se connecter à : DOMAINE », message de changement de mot de passe, « Bienvenue ») : libellés reconstitués ; à vérifier par capture. |
| `win-nosignal` | Écran « aucun signal » : le texte exact varie selon le moniteur (marque inconnue) ; le simulateur affiche un message générique en français avec le nom de l’entrée active. |
| `win-start-icon` | Légal : le bouton Démarrer utilise un pictogramme original (grille de points), et non le logo Windows protégé. |
| `win-sysfile-size` | Taille des fichiers cmd.exe, Utilman.exe et sethc.exe de Windows 10 22H2 : valeurs indicatives, à relever sur une vraie machine (dir C:\Windows\System32\utilman.exe). |
| `win-ui-texts` | Libellés de l’interface Windows reproduits de mémoire (boîtes UAC, Exécuter, menu Démarrer, info-bulles réseau) : à vérifier par capture (Windows 10 22H2 / Server 2022 en français). |
| `win-utilman-titre` | Titre exact de l’invite ouverte par le bouton d’ergonomie détourné (C:\\Windows\\system32\\utilman.exe) et ordre de son menu normal : à vérifier par capture. |

## Observateur d'événements (Event ID) (14)

Observateur d'événements — pour chaque ID : journal, source, niveau, texte exact du message en français.

| Tag | À confirmer |
|---|---|
| `audit-evt-forwarding` | Journal Microsoft-Windows-Forwarding/Operational de la source : numéros 100, 102 et 105 et sens documentés par Microsoft (textes anglais) ; traductions françaises reconstituées. |
| `audit-gui-limites` | Abonnements : seul le type « initialisé par l’ordinateur source », le journal Sécurité et la destination Événements transférés sont simulés ; le filtre n’accepte que des ID (listes et plages). |
| `audit-ns-redemarrage` | Droit de SERVICE RÉSEAU reçu par le groupe Lecteurs des journaux d’événements : pris en compte au redémarrage du serveur source (constaté dans le compte rendu du TP et sur Server Fault, question 769282 : redémarrer WinRM ne suffit pas) ; la documentation Micro… |
| `evt-dhcp-1046` | Le service DHCP/BINL de l’ordinateur local, appartenant au domaine d’administration Windows … (30-win.js) |
| `evt-dhcp-pool` | Plus aucune adresse disponible dans l’étendue … (30-win.js) |
| `evt-gp-1058` | Le traitement de la stratégie de groupe a échoué. Windows n’a pas pu accéder au fichier \\ … (35-ad.js) |
| `evt-gp-1129` | Échec du traitement de la stratégie de groupe en raison de l’absence de connectivité réseau vers un contrôleur de domaine. (35-ad.js) |
| `evt-gp-1502` | Le traitement de la stratégie de groupe de l’ordinateur / de l’utilisateur a réussi. (35-ad.js) |
| `evt-mot-cle-audit` | Journal Sécurité : colonne « Mots clés » et valeurs « Succès de l’audit » / « Échec de l’audit » ; le libellé français de l’échec est reconstitué. Dans Événements transférés, la vraie console affiche « Information » en Niveau : le simulateur y montre succès ou… |
| `evt-sec-4724` | 4724 : première phrase relevée sur un Windows Server 2022 français (compte rendu de TP) ; disposition des champs réduite à l’essentiel. |
| `evt-sec-accounts` | Événements 4720 (créé), 4722 (activé), 4725 (désactivé) et 4726 (supprimé) : première phrase reconstituée de mémoire en français. |
| `l2sec-srcbind` | « ip source binding MAC vlan N IP interface X » : syntaxe de la documentation Cisco ; position de la ligne dans le running-config reconstituée. |
| `rig-osd` | Menu OSD de l’écran : libellés génériques (Luminosité, Contraste, Source d’entrée, Langue, Réinitialiser) et noms de sources (DisplayPort, HDMI 1, HDMI 2, VGA) ; les menus réels varient selon le constructeur — à vérifier si un modèle précis doit être imité. |
| `wsim-ui` | Assistant Gestion d’installation (WSIM) : menus et volets reconstitués. Le message « Le fichier image spécifié ne contenait pas de section ressource » vient du compte rendu WDS ; la liste des composants est abrégée et leur édition n’est pas simulée (le fichier… |

## Autre (à ranger) (77)

| Tag | À confirmer |
|---|---|
| `adpriv-dsacls` | dsacls : la sortie réelle liste TOUT le descripteur de sécurité (propriétaire, groupe, entrées héritées). Le simulateur n’affiche que l’en-tête, les droits délégués qu’il modélise (« Créer des objets ordinateur ») et « La commande s’est correctement déroulée »… |
| `adpriv-redircmp` | redircmp : messages « La redirection a réussi. » et « Erreur, impossible de trouver le conteneur … » reconstitués (anglais : « Redirection was successful. ») ; présence de redircmp.exe sur PC-ADM (RSAT) non vérifiée. |
| `audit-debit-journal` | Journal Sécurité : le simulateur suppose qu’un contrôleur audité écrit 40 Mo par heure (20 Mo = 30 min, 128 Mo = 3 h 12, 4 194 240 Ko = 4 jours) ; le débit réel dépend de l’activité et se mesure sur place. |
| `audit-defaut-dc` | Politique d’audit d’un contrôleur sans GPO d’audit : tableau « Windows Default » de Microsoft (Audit Policy Recommendations), complété par « Succès » pour les comptes d’ordinateur, les groupes de sécurité, l’accès DS et la connexion de compte (valeurs usuelles… |
| `audit-regle-winrm` | Gestion à distance de Windows (HTTP-Entrée) |
| `audit-svc-wecsvc` | Collecteur d’événements de Windows |
| `audit-wecsvc-arrete` | Collecteur dont le service Wecsvc est arrêté alors que WinRM répond : le simulateur affiche l’erreur 2150859027 (« URL HTTP demandée non disponible »), documentée par Microsoft pour un Wecsvc qui ne peut pas s’inscrire sur cette URL (KB 4494462) ; code exact d… |
| `audit-wevtutil` | wevtutil gl : noms de champs (name, enabled, type, channelAccess, retention, maxSize…) non traduits et descripteur par défaut du journal Security (S-1-5-32-573 = Lecteurs des journaux d’événements) donnés de mémoire ; textes d’erreur reconstitués. |
| `bare-badxml` | Windows n’a pas pu analyser ou traiter le fichier de réponses sans assistance. Le fichier contient une erreur. (69c-bare.js) |
| `bare-noboot` | Serveur WDS sans image de démarrage : cause documentée par Microsoft, mais le texte exact affiché par le poste n’est pas connu ; le simulateur affiche une phrase générale, signalée comme telle. |
| `bare-noimages` | Liste d’images vide : cause documentée par Microsoft (droits de lecture sur le groupe d’images) ; phrase affichée reconstituée. |
| `bare-oobe` | Premier démarrage après déploiement : écran résumé. Les écrans réels de premier démarrage ne sont pas reproduits un par un. |
| `bare-pxe` | Démarrage réseau UEFI : textes « >>Start PXE over IPv4 », « Station IP address is », « NBP filename is », « NBP file downloaded successfully » et codes PXE-E12, E16, E18 d’après le code public EDK2 ; l’habillage varie selon le constructeur. |
| `bare-w11` | Message du boot.wim de Windows 11 en mode WDS : texte anglais exact (Microsoft Learn, « WDS boot.wim support ») ; sa version française n’est pas connue. |
| `bare-wdsclient` | Client WDS dans Windows PE (paramètres régionaux, connexion, choix de l’image et du disque, étapes de l’installation) : écrans et libellés français reconstitués. Message d’absence d’adresse IP : texte anglais documenté. |
| `browser-gui-proxy` | Navigateur, erreurs liées au proxy : ERR_PROXY_CONNECTION_FAILED, ERR_TUNNEL_CONNECTION_FAILED (titre « Désolé, impossible d’accéder à cette page », cité par la fiche de TP) et ERR_SSL_PROTOCOL_ERROR (titre « La connexion de ce site n’est pas sécurisée », cité… |
| `dsa-multi-names` | Noms multiples trouvés (67-app-aduc.js) |
| `fsmgmt-stop` | Voulez-vous vraiment arrêter le partage de … (78-app-servermgr.js) |
| `fsmgmt-sys` | (texte composé dans 78-app-servermgr.js) |
| `getmac-format` | Sortie getmac : en-têtes « Adresse physique / Nom de transport » et GUID de transport, mise en forme à valider. (10-winshell.js) |
| `gmsa-klist` | klist -li 0x3e7 purge : textes « ID de connexion ciblé », « Suppression de tous les tickets : », « Ticket(s) purgé(s) ! » reconstitués de l’anglais (« Targeted LogonId is 0:0x3e7 », « Deleting all tickets: », « Ticket(s) purged! »). Effet : le serveur redemand… |
| `gpo-editor-ch17` | Éditeur de GPO : « Désactiver la résolution de noms multidiffusion » (Modèles d’administration > Réseau > Client DNS) relevé dans un article français ; « Services système > Spouleur d’impression » d’après le TP HARDEN PingCastle. Seul le Spouleur est proposé, … |
| `gpo-svc-stop` | GPO « Services système » : le type de démarrage est écrit à l’actualisation ; le simulateur arrête aussi tout de suite un service passé à « Désactivé ». Selon les versions, l’arrêt peut n’avoir lieu qu’au redémarrage : à confirmer sur une vraie machine (sc que… |
| `l2-po-create` | Création automatique de l’interface « Port-channel N » par « channel-group » : ligne « Creating a port-channel interface Port-channel N » reprise du cours (Packet Tracer) ; la recopie du mode / VLAN / VLAN autorisés du premier membre vers la nouvelle interface… |
| `l2-root-macro` | « spanning-tree vlan N root primary / secondary » : le simulateur applique la règle publiée (24576 / 28672, ou 4096 de moins que la racine actuelle si sa priorité est inférieure) et affiche la priorité résultante dans le running-config ; les messages exacts en… |
| `l2-stp-none` | Messages « Spanning tree instance(s) for vlan N does not exist. » et « No spanning tree instance exists. » (STP désactivé pour le VLAN) : reconstitués de mémoire. |
| `l2-stp-portfast-warn` | Avertissements affichés par « spanning-tree portfast » en mode interface (« %Warning: portfast should only be enabled on ports connected to a single host… » et « %Portfast has been configured on … ») : texte reconstitué de mémoire. |
| `l2-stp-prio-err` | Message d’erreur de « spanning-tree vlan N priority X » quand X n’est pas un multiple de 4096 (« % Bridge Priority must be in increments of 4096. » et liste des valeurs permises) : reconstitué de mémoire. |
| `l2sec-syslog` | Messages %DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT et %SW_DAI-4-DHCP_SNOOPING_DENY : texte de la documentation Cisco ; suite du message snooping (message type, MAC sa) reconstituée. |
| `laps-events-lang` | Journal Microsoft-Windows-LAPS/Operational : numéros et textes ANGLAIS relevés dans la documentation Microsoft (« Use Windows LAPS event logs », « Windows LAPS troubleshooting guidance »). Le texte français d’un Windows en français reste à relever. Le détail d… |
| `localgroup-errors` | net localgroup /add et /delete : messages « La commande s’est terminée correctement. », erreurs système 1376, 1378, 1377 et 1332 (textes français reconstitués). Seuls les groupes locaux Administrateurs, Opérateurs de sauvegarde, Utilisateurs et Utilisateurs du… |
| `ovpn-log-authfail` | AUTH: Received control message: AUTH_FAILED (50-pf.js) |
| `ovpn-log-badcert` | VERIFY ERROR: depth=0, error=certificate signature failure (50-pf.js) |
| `ovpn-log-caexpired` | VERIFY ERROR: depth=1, error=certificate has expired (50-pf.js) |
| `ovpn-log-expired` | VERIFY ERROR: depth=0, error=certificate has expired (50-pf.js) |
| `ovpn-log-ok` | Initialization Sequence Completed (50-pf.js) |
| `ovpn-log-resolve` | RESOLVE: Cannot resolve host address: … (50-pf.js) |
| `ovpn-log-revoked` | VERIFY ERROR: depth=0, error=certificate revoked (50-pf.js) |
| `ovpn-log-timeout` | TLS Error: TLS key negotiation failed to occur within 60 seconds (check your network connectivity) (50-pf.js) |
| `ovpn-log-tlsauth` | tls-crypt unwrap error: packet authentication failed (50-pf.js) |
| `ovpn-log-verify` | VERIFY ERROR: depth=1, error=unable to get issuer certificate (50-pf.js) |
| `ovpn-srv-auth` | TLS Auth Error: Auth Username/Password verification failed for peer (50-pf.js) |
| `ovpn-srv-ca` | VERIFY ERROR: depth=1, error=unable to get issuer certificate: CN= … (50-pf.js) |
| `ovpn-srv-caexpired` | VERIFY ERROR: depth=1, error=certificate has expired (50-pf.js) |
| `ovpn-srv-cert` | VERIFY ERROR: depth=0, error=certificate signature failure: CN= … (50-pf.js) |
| `ovpn-srv-expired` | VERIFY ERROR: depth=0, error=certificate has expired: CN= … (50-pf.js) |
| `ovpn-srv-ok` | Peer Connection Initiated with [AF_INET] … (50-pf.js) |
| `ovpn-srv-ok2` | MULTI: Learn: … (50-pf.js) |
| `ovpn-srv-revoked` | VERIFY ERROR: depth=0, error=certificate revoked: CN= … (50-pf.js) |
| `ovpn-srv-tlskey` | tls-crypt unwrap error: packet authentication failed (50-pf.js) |
| `ovpn-version-line` | sur Windows (50-pf.js) |
| `pannes-snort` | Pannes du lot Snort : comportement de Snort face à une règle personnelle invalide (ici : l’instance ne démarre pas), à un HOME_NET personnalisé invalide (ne démarre pas), à un blocage sur l’adresse de destination protégée par la liste de passage (aucun blocage… |
| `pxe-nbp-size` | 1154976 (38-wds.js) |
| `reg-exe` | reg query, add et delete : mise en page de reg query et « L’opération a réussi. » conformes à l’usage ; texte français de l’erreur « clé ou valeur introuvable » reconstitué. |
| `repadmin-options` | repadmin /options : libellés « Options DSA actuelles » et « Nouvelles options DSA » traduits de l’anglais (Current DSA Options, New DSA Options, Microsoft Learn). |
| `repadmin-unsupported` | Commutateur réel de repadmin non géré par le simulateur : /showrepl, /queue, /showutdvec, /istg, /replicate, /bridgeheads, /showobjmeta et les autres. Le simulateur gère /replsummary, /kcc, /syncall et /options. |
| `rig-voyants` | Voyants de port : vert fixe = liaison établie, orange = port désactivé / err-disabled, éteint = pas de liaison. Le comportement exact (clignotement d’activité, couleurs de la face avant d’un Catalyst) n’est pas reproduit. |
| `robocopy-grave` | robocopy, erreur grave (code 16) : motif affiché en clair par le simulateur, le vrai texte « ERREUR n (0x…) » n’est pas reproduit. |
| `sched-dhcp-retry` | Intervalle de réessai DHCP du client Windows sans bail : 300 s utilisés dans la simulation ; valeur exacte à vérifier. |
| `sg-block-page` | squidGuard : page de blocage affichée pour un site HTTP refusé (texte reconstitué ; la fiche de TP ne montre que le cas HTTPS, erreur du navigateur). |
| `sg-cats` | squidGuard : liste de catégories (noms blk_blacklists_xxx) reconstituée de mémoire à partir de la liste UT1 (la fiche de TP annonce 69 catégories ; la liste affichée est partielle) ; le contenu des catégories (quels domaines) est fictif et réduit à quelques no… |
| `sg-log-line` | squidGuard (Log > Blocked) : format de ligne « date [pid] Request(règle/catégorie/-) hôte:port ip/- - MÉTHODE REDIRECT » reconstitué ; la fiche de TP donne les éléments (IP, site, default, catégorie, CONNECT REDIRECT) sans la mise en forme exacte. |
| `snort-classtypes` | Snort : libellés et priorités par défaut des classtype (classification.config) — repris de mémoire pour une dizaine de classtype ; une valeur absente de la table est affichée telle quelle. |
| `squid-errpage` | Squid : page d’erreur par défaut en anglais (« ERROR / The requested URL could not be retrieved / Access Denied. / Access control configuration prevents your request from being allowed at this time. / Generated … by <hôte> (squid/6.3) ») et textes ERR_DNS_FAIL… |
| `squid-log-sg-explicit` | Squid, mode explicite : ligne du journal d’accès quand squidGuard refuse un CONNECT — la fiche de TP ne la montre pas (seul le journal « Blocked » de squidGuard est documenté) ; TCP_DENIED/403 est une hypothèse. |
| `squid-trans-blacklist-err` | Squid, mode transparent + Splice All : code d’erreur du navigateur quand un site de la Blacklist de Squid est refusé — la fiche de TP ne le précise que pour squidGuard (ERR_SSL_PROTOCOL_ERROR) ; le même code est repris par hypothèse. |
| `ssh-host-changed` | Bloc « REMOTE HOST IDENTIFICATION HAS CHANGED! » : texte d’OpenSSH relevé dans le compte rendu MITM SSH. Une clé acceptée de force (StrictHostKeyChecking=no) désactive l’authentification par mot de passe : documentation OpenSSH. |
| `ssh-hostkey-fpr` | Empreintes de clé d’hôte : valeurs synthétiques stables par équipement, ce ne sont pas de vraies empreintes. |
| `ssh-keygen-text` | ssh-keygen -R / -F / -l -f : textes d’OpenSSH 9.x ; numéro de ligne du fichier known_hosts simulé. Les autres usages (création de clés) ne sont pas gérés. |
| `wds-errors` | Messages d’erreur du rôle WDS (image, groupe, fichier ou pilote refusé) : causes documentées par Microsoft, textes français reconstitués. |
| `wds-fw-group` | Services de déploiement Windows (38-wds.js) |
| `wds-fw-rpc` | Services de déploiement Windows (RPC-Entrée) (38-wds.js) |
| `wds-fw-udp` | Services de déploiement Windows (UDP-Entrée) (38-wds.js) |
| `wds-join-text` | Codes de jonction 1326 (0x52e), 1355 (0x54b) et 8557 (0x216d) : numéros exacts ; textes français de 1355 et 8557 reconstitués. |
| `wds-netsetup` | C:\Windows\debug\NetSetup.LOG : forme des lignes « NetpDoDomainJoin », « Machine », « Domain », « Account », « status: 0x… » d’après des journaux publiés par Microsoft ; journal réduit aux lignes utiles. |
| `wds-reminst-comment` | Partage des services de déploiement Windows (38-wds.js) |
| `wds-sizes` | Tailles des fichiers .wim et Res.rwm : ordres de grandeur plausibles, pas des relevés. |
