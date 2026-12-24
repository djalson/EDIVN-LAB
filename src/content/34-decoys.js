/* ============================================================================
   Fausses réponses de la fiche d'intervention (src/engine/84-report.js).
   Une bonne fausse réponse est une cause qu'un technicien aurait pu soupçonner en lisant CE ticket, et que ses relevés ont écartée.
   Un voisin de catalogue pris au hasard se repère au premier coup d'œil : une panne d'écran pour un ticket de réseau.

   D('id1 id2', { when, near, d })
     near : pannes du catalogue qui donnent le même symptôme. « id » : variante choisie d'après les machines du ticket ;
            « id:clé » : variante précise ; « #clé » : autre variante de la panne jouée ; « ! » à la fin : sa cause est fausse ici,
            mais sa correction réparerait aussi la panne jouée, on ne propose donc que la cause.
     d    : [cause, correction] écrites à la main quand le catalogue n'a pas de sosie. null = moitié absente.
     when : 'var.champ=valeur|valeur' limite le bloc à certaines variantes de la panne jouée.
   Gabarits {{x.y}} : ceux de la panne jouée. Tous les blocs qui parlent d'une panne s'additionnent.

   A(…) : bonnes réponses en version courte, en fin de fichier.

   Règles (tests/coherence.js) : au moins trois fausses causes et trois fausses corrections par variante ; un sosie du catalogue
   casse bien ce que le ticket décrit, et sa correction ne répare pas la panne jouée.
   Une correction du type « désactiver le pare-feu » peut faire repartir le service : c'est un contournement, la question le dit.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const L = SIM.DECOYS = [];
L.short = {};
const A = (id, key, cause, fix) => (L.short[id] = L.short[id] || []).push({ key, cause, solution: fix });
const D = (ids, o) => L.push(Object.assign({ ids: ids.split(' ') }, o, { near: o.near ? o.near.split(' ') : [], d: o.d || [] }));

/* ---------------------------------------------------------------- poste, écran, câble */
D('phys_power', { d: [
  ['Le bloc d’alimentation de l’unité centrale est grillé : il reçoit bien le courant, mais n’en fournit plus à la carte mère.', 'Remplacer le bloc d’alimentation de l’unité centrale, puis démarrer le poste.'],
  ['Le cordon d’alimentation est débranché à l’arrière de l’unité centrale : la multiprise est allumée, mais le poste ne reçoit rien.', 'Rebrancher le cordon d’alimentation à l’arrière de l’unité centrale, puis démarrer le poste.'],
  ['Le disjoncteur du bureau a sauté : aucune prise de la pièce n’est alimentée, le poste ne peut pas démarrer.', 'Réarmer le disjoncteur du bureau et chercher l’appareil qui l’a fait sauter.'],
  ['Le poste est en veille prolongée et ne se réveille plus : il faut maintenir le bouton d’alimentation pour le relancer.', 'Forcer l’arrêt par un appui long sur le bouton d’alimentation, puis désactiver la veille prolongée.']] });
D('phys_screen phys_mon phys_source', { near: 'phys_screen phys_mon phys_source', d: [
  ['Le pilote de la carte graphique est corrompu : Windows démarre, mais n’envoie plus d’image à l’écran.', 'Démarrer en mode sans échec et réinstaller le pilote de la carte graphique.'],
  ['Le poste est bloqué avant le démarrage de Windows : il est allumé, mais la carte graphique n’affiche encore rien.', 'Forcer l’arrêt du poste par un appui long, puis lancer la réparation du démarrage.'],
  ['La carte graphique est défaillante : l’unité centrale tourne, mais aucun signal vidéo ne sort de ses prises.', 'Remplacer la carte graphique de l’unité centrale.']] });
D('phys_eth phys_wall nic_disabled', { near: 'phys_eth phys_wall nic_disabled c_shutdown c_portsec' });
D('phys_eth', { d: [['Le port du commutateur qui dessert la prise du poste est en panne matérielle : aucun signal n’arrive jusqu’au bureau.', 'Déplacer le câble de la prise sur un autre port du commutateur et le configurer dans le même VLAN.']] });
D('phys_patch dhcp_svc dhcp_svc_disabled dhcp_unauth dhcp_pool dhcp_scope_off dhcp_relay_missing dhcp_relay_wrong dhcp_conflict c_vlan_port c_vlan_missing c_trunk_allowed', { near: 'dhcp_unauth dhcp_pool dhcp_scope_off dhcp_conflict' });
D('phys_patch dhcp_unauth dhcp_pool dhcp_scope_off dhcp_relay_missing dhcp_relay_wrong dhcp_conflict c_vlan_port c_vlan_missing c_trunk_allowed', { near: 'dhcp_svc' });
D('phys_patch dhcp_svc dhcp_svc_disabled dhcp_unauth dhcp_pool dhcp_scope_off dhcp_conflict c_vlan_port c_vlan_missing c_trunk_allowed', { near: 'dhcp_relay_missing' });
D('phys_patch dhcp_svc dhcp_unauth dhcp_scope_off dhcp_relay_missing dhcp_relay_wrong c_trunk_allowed', { near: 'c_vlan_port c_vlan_missing' });
D('phys_patch c_vlan_port c_vlan_missing', { near: 'phys_patch' });

/* ---------------------------------------------------------------- adresse saisie à la main (PC-ADM) */
D('ipv4_static ipv4_gw ipv4_mask', { near: 'ipv4_static ipv4_gw ipv4_mask', d: [
  ['L’adresse 10.10.30.10 est aussi utilisée par une autre machine du VLAN 30 : Windows a détecté le conflit et a retiré l’adresse de la carte.', 'Donner à PC-ADM une autre adresse libre du VLAN 30 et noter l’adresse dans le plan d’adressage.'],
  ['Le port de SW-T2 où est branché PC-ADM a été placé dans le VLAN 20 : l’adresse du poste ne correspond plus à son réseau.', 'Remettre le port de PC-ADM dans le VLAN 30 sur SW-T2 (switchport access vlan 30).'],
  ['L’interface VLAN 30 de SW-T1 est éteinte : la passerelle du réseau d’administration ne répond plus à personne.', 'Rallumer l’interface VLAN 30 sur SW-T1 (interface vlan 30, puis no shutdown).']] });
D('ipv4_dns', { near: 'ipv4_gw dns_svc fw_53', d: [
  ['Le cache DNS de PC-ADM garde d’anciennes adresses : les noms des serveurs sont traduits vers des adresses qui n’existent plus.', 'Vider le cache DNS de PC-ADM : ipconfig /flushdns.'],
  ['Le suffixe DNS toulouse.local a disparu de PC-ADM : les noms courts comme srv-fic ne sont plus complétés.', 'Remettre toulouse.local comme suffixe DNS dans les paramètres avancés de la carte.']] });

/* ---------------------------------------------------------------- DHCP */
D('dhcp_gw_bad dhcp_gw_empty', { d: [
  ['L’étendue DHCP du VLAN 20 distribue un masque en 255.255.255.0 qui ne contient pas la passerelle : les postes ne peuvent pas la joindre.', 'Recréer l’étendue 10.10.20.0 avec un masque plus large (255.255.0.0), puis renouveler les baux.'],
  ['L’interface VLAN 20 de SW-T1 est éteinte : la passerelle des postes ne répond plus, alors que leur adresse est bonne.', 'Rallumer l’interface VLAN 20 sur SW-T1 (interface vlan 20, puis no shutdown).'],
  ['L’option 006 de l’étendue distribue un serveur DNS qui n’existe pas : les postes ne traduisent plus aucun nom.', 'Remettre 10.10.10.10 dans l’option 006 de l’étendue, puis renouveler le bail des postes.'],
  [null, 'Saisir à la main une adresse, un masque et une passerelle fixes sur chaque poste du VLAN 20.']] });
D('dhcp_dns_opt', { near: 'dns_hosts', d: [
  ['L’option 015 de l’étendue n’annonce plus toulouse.local : le poste ne sait plus compléter les noms des serveurs internes.', 'Remettre toulouse.local dans l’option 015 de l’étendue, puis renouveler le bail.'],
  ['Le service Serveur DNS de SRV-DC1 est arrêté : les noms internes ne sont plus traduits.', 'Démarrer le service Serveur DNS sur SRV-DC1, puis vider le cache DNS du poste.'],
  ['La zone toulouse.local a été supprimée du serveur DNS de SRV-DC1 : Internet se résout encore, plus les noms internes.', 'Recréer la zone toulouse.local sur SRV-DC1 et y faire réinscrire les serveurs.'],
  [null, 'Ajouter les noms des serveurs internes dans le fichier hosts de chaque poste.']] });
D('dhcp_resa', { near: 'lx_db_access:bind lx_svc_stopped:mariadb', d: [
  ['Le compte SQL de l’application RH n’accepte que l’ancien poste : MariaDB refuse la connexion après avoir lu le mot de passe.', 'Recréer le compte SQL de l’application avec un droit de connexion depuis toutes les adresses (« % »).'],
  ['L’étendue du VLAN 20 est épuisée : PC-02 n’obtient plus d’adresse et ne peut joindre aucun serveur.', 'Agrandir la plage de l’étendue 10.10.20.0, puis renouveler le bail de PC-02.'],
  [null, 'Autoriser tout le réseau 10.10.20.0/24 sur le port 3306 dans le pare-feu de SRV-LNX.']] });

/* ---------------------------------------------------------------- DNS */
D('dns_rec_missing dns_rec_wrong dns_hosts', { near: 'dns_rec_missing dns_rec_wrong dns_hosts', d: [
  ['Le cache DNS du poste garde une ancienne réponse pour ce nom : l’enregistrement du serveur est bon, mais le poste ne le redemande pas.', 'Vider le cache DNS du poste : ipconfig /flushdns.'],
  ['Le suffixe DNS a disparu de la carte du poste : le nom court n’est plus complété en toulouse.local.', 'Remettre toulouse.local comme suffixe DNS sur le poste.'],
  ['Le service Serveur DNS de SRV-DC1 est arrêté : plus aucun nom n’est traduit.', 'Démarrer le service Serveur DNS sur SRV-DC1.']] });
D('fw_53 dns_svc', { near: 'fw_53 dns_svc dhcp_dns_opt', d: [
  ['Le redirecteur DNS de SRV-DC1 pointe vers un serveur qui n’existe pas : les demandes qui sortent de l’entreprise restent sans réponse.', 'Remplacer le redirecteur de SRV-DC1 par une adresse qui répond (8.8.8.8).'],
  ['La zone toulouse.local a été supprimée de SRV-DC1 pendant une maintenance : le serveur DNS n’a plus rien à répondre.', 'Recréer la zone toulouse.local sur SRV-DC1 et y faire réinscrire les serveurs.'],
  ['SRV-DC1 est éteint : les postes n’ont plus de serveur DNS, et l’ouverture de session se fait sur les informations gardées en cache.', 'Redémarrer SRV-DC1 et contrôler ses services au démarrage.']] });
D('dns_fwd', { near: 'c_route_default pf_lan_norule pf_nat_outbound', d: [
  ['L’option 006 de l’étendue distribue 8.8.8.8 : les postes interrogent directement un DNS public, que le pare-feu bloque.', 'Remettre 10.10.10.10 dans l’option 006 de l’étendue, puis renouveler le bail des postes.'],
  ['Le service Serveur DNS de SRV-DC1 est arrêté : plus aucun nom n’est traduit.', 'Démarrer le service Serveur DNS sur SRV-DC1.']] });
D('dns_cache', { d: [
  ['L’enregistrement A de srv-fic n’a pas été mis à jour quand le serveur a changé d’adresse : le DNS donne encore l’ancienne à tout le monde.', 'Corriger l’enregistrement A de srv-fic dans la zone toulouse.local.'],
  ['Le poste utilise un serveur DNS qui n’est pas celui de l’entreprise : il ne connaît pas la nouvelle adresse de srv-fic.', 'Remettre 10.10.10.10 comme serveur DNS du poste.'],
  ['Une ancienne ligne du fichier hosts du poste donne toujours l’ancienne adresse de srv-fic.', 'Supprimer la ligne srv-fic du fichier hosts du poste.'],
  [null, 'Ajouter srv-fic avec sa nouvelle adresse dans le fichier hosts du poste.']] });
D('dns_ptr', { d: [
  ['L’enregistrement A de srv-fic a été supprimé de la zone toulouse.local : le DNS ne peut plus relier l’adresse et le nom.', 'Recréer l’enregistrement A srv-fic → 10.10.10.20 dans la zone toulouse.local.'],
  ['La zone inversée 10.10.10.in-addr.arpa n’existe plus sur SRV-DC1 : aucune adresse du réseau des serveurs n’a de nom.', 'Recréer la zone inversée 10.10.10.in-addr.arpa sur SRV-DC1 et y inscrire tous les serveurs.'],
  ['Le port 53 est filtré entre PC-ADM et SRV-DC1 : la question part, la réponse n’arrive jamais.', 'Réactiver la règle DNS entrante (UDP 53) dans le pare-feu de SRV-DC1.'],
  ['PC-ADM interroge un mauvais serveur DNS : ce serveur ne connaît pas les adresses internes.', 'Remettre 10.10.10.10 comme serveur DNS de PC-ADM.']] });
D('dhcp_suffix', { near: '#typo! #vide!', d: [
  ['L’enregistrement « www » a disparu de la zone ramonville.lan : le serveur DNS du labo ne connaît plus ce nom.', 'Recréer l’enregistrement www dans la zone ramonville.lan sur le serveur du labo.'],
  ['Le pool LAN-B distribue un serveur DNS qui n’existe pas : le poste d’accueil ne traduit plus aucun nom.', 'Remettre l’adresse du serveur du labo dans la ligne dns-server du pool LAN-B.'],
  ['L’ACL du réseau B bloque les demandes DNS (udp 53) du poste d’accueil vers le serveur du labo.', 'Ajouter dans l’ACL 101 une ligne qui autorise le DNS (udp 53) vers le serveur du labo.'],
  [null, 'Ajouter « www » avec l’adresse du serveur dans le fichier hosts du poste d’accueil.']] });

/* ---------------------------------------------------------------- pare-feu Windows et IIS (SRV-FIC) */
D('fw_icmp', { d: [
  ['Le réseau de SRV-FIC a été classé en « Public » au démarrage : les règles du profil Domaine ne s’appliquent plus.', 'Redémarrer le service Connaissance des emplacements réseau (NlaSvc) sur SRV-FIC pour retrouver le profil Domaine.'],
  ['La supervision interroge une ancienne adresse de SRV-FIC : l’enregistrement DNS du serveur est faux.', 'Corriger l’enregistrement A de srv-fic, puis vider le cache DNS de la supervision.'],
  ['SW-T1 filtre les pings vers le réseau des serveurs : une liste d’accès y a été posée.', 'Retirer de SW-T1 la liste d’accès qui bloque l’ICMP vers le VLAN 10.'],
  [null, 'Désactiver le pare-feu Windows de SRV-FIC pour le profil Domaine.']] });
D('fw_80 iis_stopped', { near: 'fw_80 iis_stopped', d: [
  ['Le site « Default Web Site » est arrêté dans IIS, alors que le service web tourne.', 'Démarrer le site « Default Web Site » dans le Gestionnaire IIS.'],
  ['La liaison http du site a été déplacée du port 80 au port 8081 : plus rien ne répond sur le port habituel.', 'Remettre la liaison http du site sur le port 80 dans le Gestionnaire IIS.'],
  ['L’enregistrement DNS de srv-fic pointe vers une adresse où aucun serveur web ne répond.', 'Corriger l’enregistrement A de srv-fic (10.10.10.20), puis vider le cache DNS des postes.'],
  ['Le pool d’applications « DefaultAppPool » s’est arrêté après plusieurs erreurs.', 'Démarrer le pool d’applications dans le Gestionnaire IIS.']] });
D('fw_80', { d: [[null, 'Désactiver le pare-feu Windows de SRV-FIC pour le profil Domaine.']] });
D('fw_443', { d: [
  ['Le site n’a plus de liaison https : IIS n’écoute plus sur le port 443 de SRV-FIC.', 'Recréer la liaison https du site sur le port 443 et lui associer le certificat du serveur.'],
  ['Le certificat du site a expiré : le navigateur ne peut plus établir la connexion chiffrée.', 'Renouveler le certificat de SRV-FIC et le réassocier à la liaison https.'],
  ['Le service de publication World Wide Web est arrêté sur SRV-FIC : plus aucun site du serveur ne répond.', 'Démarrer le service W3SVC sur SRV-FIC.'],
  [null, 'Désactiver le pare-feu Windows de SRV-FIC pour le profil Domaine.']] });
D('fw_profile', { near: 'sh_svc', d: [
  ['Les règles « Partage de fichiers et d’imprimantes » (SMB et ping) ont été désactivées une par une dans le pare-feu de SRV-FIC.', 'Réactiver les règles SMB et ICMPv4 entrantes dans le pare-feu de SRV-FIC.'],
  ['SRV-FIC a perdu sa relation d’approbation avec le domaine au redémarrage : il refuse les demandes des utilisateurs.', 'Réparer le canal sécurisé de SRV-FIC avec le domaine (Test-ComputerSecureChannel -Repair).'],
  ['SRV-FIC a redémarré avec une adresse 169.254.x.x : les postes ne trouvent plus le serveur.', 'Remettre l’adresse fixe 10.10.10.20 sur la carte de SRV-FIC.'],
  [null, 'Désactiver le pare-feu Windows de SRV-FIC pour tous les profils.']] });
D('iis_binding web_site_stopped web_hostheader web_default_doc', { near: 'iis_binding web_site_stopped web_hostheader web_default_doc', d: [
  ['Le pool d’applications du site est arrêté : IIS reçoit la demande, mais plus aucun processus ne la traite.', 'Démarrer le pool d’applications du site dans le Gestionnaire IIS.'],
  ['Les droits NTFS du dossier du site ont été retirés à IIS_IUSRS : IIS ne peut plus lire la page d’accueil.', 'Rendre à IIS_IUSRS la lecture sur le dossier du site.']] });
D('web_default_doc', { d: [[null, 'Activer l’exploration de répertoire du site pour que son contenu s’affiche.']] });
D('web_pool', { d: [
  ['Le service de publication World Wide Web (W3SVC) est arrêté sur SRV-FIC : aucun des deux sites ne peut répondre.', 'Démarrer le service W3SVC sur SRV-FIC.'],
  ['Les deux sites sont arrêtés dans IIS depuis la maintenance, alors que le service web tourne.', 'Démarrer les deux sites dans le Gestionnaire IIS (volet Actions, Démarrer).'],
  ['Les règles http entrantes (80 et 8080) ont été désactivées dans le pare-feu de SRV-FIC.', 'Réactiver les règles http entrantes dans le pare-feu de SRV-FIC.'],
  ['Le disque système de SRV-FIC est plein : IIS ne peut plus écrire ses journaux et rejette les demandes.', 'Libérer de la place sur C: en supprimant les anciens journaux IIS.']] });
D('web_ntfs', { d: [
  ['L’authentification anonyme a été désactivée sur le site Portail : IIS exige maintenant un compte pour chaque visiteur.', 'Réactiver l’authentification anonyme du site Portail dans le Gestionnaire IIS.'],
  ['Le document par défaut du portail a disparu : IIS n’a aucune page à afficher à l’ouverture du site.', 'Remettre la page d’accueil du portail dans les documents par défaut du site.'],
  ['Les utilisateurs ne font plus partie du groupe qui donne accès au portail dans l’annuaire.', 'Remettre les utilisateurs dans le groupe d’accès au portail, puis rouvrir leur session.'],
  [null, 'Donner « Contrôle total » à Tout le monde sur C:\\inetpub\\portail.']] });
D('web_cert_expired', { d: [['Le certificat du site ne contient pas le nom srv-fic.toulouse.local.', 'Associer au site un certificat qui contient le nom srv-fic.toulouse.local.']] });
D('web_cert_cn', { d: [['Le certificat du portail a expiré depuis la mise en place du HTTPS.', 'Renouveler le certificat du portail et le réassocier à la liaison https.']] });
D('web_cert_expired web_cert_cn', { d: [
  ['L’autorité de certification interne n’est plus dans les autorités de confiance des postes : tous ses certificats sont refusés.', 'Redistribuer le certificat de l’autorité interne aux postes par GPO (Autorités de certification racines de confiance).'],
  ['L’horloge du poste est fausse : le certificat est valide, mais le navigateur le croit périmé.', 'Resynchroniser l’heure du poste sur le domaine (w32tm /resync).'],
  [null, 'Installer le certificat du site dans les autorités de confiance de chaque poste pour faire taire l’alerte.'],
  [null, 'Retirer la liaison https et ne garder le site qu’en http.']] });

/* ---------------------------------------------------------------- Active Directory */
D('ad_locked ad_disabled ad_pwd_expired ad_acct_expired ad_restrict', { near: 'ad_locked ad_disabled ad_pwd_expired ad_acct_expired ad_restrict' });
D('ad_time ad_secure_channel ad_dc_svc', { near: 'ad_time ad_secure_channel ad_dc_svc', d: [
  ['Le compte de l’utilisateur est verrouillé après plusieurs mots de passe erronés.', 'Déverrouiller l’utilisateur dans l’annuaire (onglet Compte, Débloquer le compte).'],
  ['Les enregistrements SRV du contrôleur ont disparu du DNS : le poste ne trouve plus de contrôleur de domaine.', 'Redémarrer Netlogon sur SRV-DC1 pour réinscrire ses enregistrements dans le DNS.']] });
D('ad_time', { near: 'ad_time_dc', d: [[null, 'Sortir le poste du domaine, puis l’y joindre de nouveau.']] });
D('ad_secure_channel', { near: '#canal #compte' });
D('ad_time_dc', { near: 'ad_dc_svc', d: [
  ['Les postes ne se synchronisent plus sur le domaine : le service de temps Windows est arrêté sur chacun d’eux.', 'Redémarrer le service de temps sur chaque poste, puis lancer w32tm /resync.'],
  ['Le fuseau horaire des postes a changé avec une mise à jour : l’heure affichée est bonne, l’heure UTC est fausse.', 'Remettre le fuseau horaire Paris sur tous les postes, par GPO.'],
  ['Les enregistrements SRV du contrôleur ont disparu du DNS : les postes ne trouvent plus de contrôleur de domaine.', 'Redémarrer le service Netlogon de SRV-DC1 pour réinscrire ses enregistrements SRV.'],
  [null, 'Augmenter par GPO l’écart d’horloge toléré par Kerberos.']] });
D('ad_srv_missing', { near: 'ad_dc_svc', d: [
  ['L’enregistrement A de srv-dc1 a été supprimé du DNS : le nom du contrôleur n’est plus traduit en adresse.', 'Recréer l’enregistrement A srv-dc1 → 10.10.10.10 dans la zone toulouse.local.'],
  ['Le poste a perdu sa relation d’approbation avec le domaine : il ne peut plus parler au contrôleur.', 'Réparer le canal sécurisé du poste (Test-ComputerSecureChannel -Repair).'],
  ['Le partage SYSVOL n’est plus publié par SRV-DC1 : le poste trouve le contrôleur, mais pas les stratégies.', 'Republier SYSVOL et NETLOGON sur SRV-DC1, puis relancer gpupdate /force.']] });
D('ad_trust ad_trust_dir', { near: 'ad_trust', d: [
  ['Le redirecteur conditionnel vers toulouse.local a disparu du DNS de Bordeaux : les deux domaines ne se trouvent plus.', 'Recréer sur SRV-DC2 le redirecteur conditionnel toulouse.local → 10.10.10.10.'],
  ['Les utilisateurs de Bordeaux ont été retirés des autorisations du dossier Commun sur SRV-FIC.', 'Rendre l’accès au dossier Commun aux utilisateurs de Bordeaux, dans les autorisations du partage et NTFS.'],
  ['Le compte de l’utilisateur est verrouillé dans bordeaux.local : Toulouse refuse donc ses identifiants.', 'Déverrouiller le compte de l’utilisateur sur SRV-DC2.'],
  [null, 'Créer dans toulouse.local un second compte pour chaque utilisateur de Bordeaux.']] });
D('ad_trust_dir', { near: '#inverse! #toulouse! #bordeaux!' });
D('ad_locked_bdx', { d: [
  ['Le compte e.garcia a été désactivé dans bordeaux.local pendant ses congés.', 'Réactiver le compte e.garcia dans « Utilisateurs et ordinateurs Active Directory » sur SRV-DC2.'],
  ['Le mot de passe de e.garcia a expiré pendant ses congés : il faut le changer avant d’ouvrir une session.', 'Réinitialiser le mot de passe de e.garcia et lui demander d’en choisir un nouveau à la connexion.'],
  ['PC-B1 a perdu sa relation d’approbation avec bordeaux.local pendant les congés.', 'Réparer le canal sécurisé de PC-B1 (Test-ComputerSecureChannel -Repair).'],
  ['Le compte e.garcia est arrivé à sa date d’expiration, fixée pour la durée du contrat.', 'Repousser la date d’expiration du compte e.garcia sur SRV-DC2.']] });

/* ---------------------------------------------------------------- partages et droits */
D('ad_agdlp_member ad_agdlp_dl sh_missing sh_perm_share', { near: 'ad_agdlp_member ad_agdlp_dl sh_ntfs_deny', d: [
  ['L’héritage a été coupé sur le dossier du service : le groupe n’y a plus aucune entrée NTFS.', 'Réactiver l’héritage des autorisations NTFS sur le dossier du service.'],
  [null, 'Donner « Contrôle total » à Tout le monde sur le partage et sur le dossier.']] });
D('ad_agdlp_member ad_agdlp_dl sh_missing', { near: 'sh_perm_share' });
D('sh_svc fw_smb', { near: 'sh_svc fw_smb', d: [
  ['L’enregistrement DNS de srv-fic pointe vers une ancienne adresse : les postes cherchent les partages au mauvais endroit.', 'Corriger l’enregistrement A de srv-fic (10.10.10.20), puis vider le cache DNS des postes.'],
  ['Les partages de SRV-FIC ont été supprimés pendant une maintenance : les dossiers sont là, mais ne sont plus publiés.', 'Recréer les partages de SRV-FIC avec leurs autorisations d’origine.'],
  ['Le réseau de SRV-FIC a été classé en « Public » au démarrage : le pare-feu n’applique plus les règles du profil Domaine.', 'Redémarrer le service Connaissance des emplacements réseau (NlaSvc) sur SRV-FIC.']] });
D('fw_smb', { d: [[null, 'Désactiver le pare-feu Windows de SRV-FIC pour le profil Domaine.']] });
D('sh_ntfs_deny', { near: 'sh_perm_share:lecture', d: [
  ['Le groupe GG_Compta a été retiré de DL_Compta_RW : l’équipe n’a plus que la lecture par un autre groupe.', 'Remettre GG_Compta dans DL_Compta_RW, puis rouvrir les sessions de l’équipe.'],
  ['L’héritage a été coupé sur D:\\Partages\\Compta et l’entrée de DL_Compta_RW n’a pas été recopiée.', 'Réactiver l’héritage des autorisations NTFS sur D:\\Partages\\Compta.'],
  [null, 'Ajouter une autorisation « Contrôle total » pour GG_Compta sur le dossier.']] });
D('sh_ntfs_inherit', { d: [
  ['Une entrée de refus a été ajoutée pour GG_Compta sur le dossier Factures : elle l’emporte sur toutes les autorisations.', 'Supprimer l’entrée de refus de GG_Compta sur le dossier Factures.'],
  ['Le groupe GG_Compta a été retiré de DL_Compta_RW : les comptables n’ont plus les droits sur les fichiers du service.', 'Remettre GG_Compta dans DL_Compta_RW, puis rouvrir les sessions.'],
  ['Les autorisations du partage \\\\SRV-FIC\\Compta ont été réduites : elles ne laissent plus ouvrir les sous-dossiers.', 'Rétablir « Modifier » pour les Utilisateurs authentifiés sur le partage Compta.'],
  [null, 'Donner « Contrôle total » à Tout le monde sur le dossier Factures.']] });

/* ---------------------------------------------------------------- stratégies de groupe */
D('gpo_link', { near: '#lien #config #delie', d: [
  ['Le partage visé par les lecteurs réseau a été supprimé sur SRV-FIC : la GPO s’applique, mais elle ne trouve plus rien à connecter.', 'Recréer le partage supprimé sur SRV-FIC avec ses autorisations d’origine.'],
  ['L’utilisateur a été retiré du groupe de son service : le ciblage des lecteurs réseau ne le reconnaît plus.', 'Remettre l’utilisateur dans le groupe de son service, puis rouvrir sa session.'],
  [null, 'Créer un script d’ouverture de session qui connecte les lecteurs avec net use.']] });
D('gpo_secfilter', { near: 'gpo_ms16072 gpo_block', d: [
  ['Le fichier image de la charte n’est plus lisible par les utilisateurs : la GPO s’applique, mais Windows ne trouve pas l’image.', 'Rendre la lecture du fichier image aux Utilisateurs authentifiés.'],
  ['Le lien de « GPO_Fond_Ecran » sur l’OU Utilisateurs a été désactivé pendant la mise à jour.', 'Réactiver le lien de « GPO_Fond_Ecran » sur l’OU Utilisateurs, puis gpupdate /force.'],
  [null, 'Donner le mode « Appliqué » au lien de « GPO_Fond_Ecran ».']] });
D('gpo_ms16072 gpo_block', { near: 'gpo_ms16072 gpo_block gpo_link gpo_secfilter', d: [
  ['Le partage SYSVOL n’est plus publié par SRV-DC1 : les postes ne peuvent plus lire le contenu des GPO.', 'Republier SYSVOL sur SRV-DC1, puis relancer gpupdate /force sur les postes.'],
  ['Les comptes du service ont été déplacés hors de l’OU Utilisateurs : les GPO liées à cette OU ne les concernent plus.', 'Remettre les comptes du service dans leur OU, sous l’OU Utilisateurs.']] });
D('gpo_order', { near: 'gpo_secfilter gpo_block', d: [
  ['Le chemin de l’image a été modifié dans « GPO_Fond_Ecran » elle-même : elle pointe maintenant vers l’image de test.', 'Remettre le chemin de l’image de la charte dans « GPO_Fond_Ecran ».'],
  ['Le fichier de la charte a été remplacé par l’image de test sur le serveur, sous le même nom.', 'Remettre le bon fichier image à l’emplacement lu par « GPO_Fond_Ecran ».'],
  [null, 'Bloquer l’héritage sur l’OU Utilisateurs pour écarter la GPO de test.']] });
D('gpo_enforced', { near: 'ad_ou_move', d: [
  ['Le lien de « GPO_Postes_Securite » sur l’OU Postes a été désactivé : plus aucun poste ne reçoit le verrouillage à 15 minutes.', 'Réactiver le lien de « GPO_Postes_Securite » sur l’OU Postes, puis gpupdate /force.'],
  ['Le filtrage de sécurité de « GPO_Postes_Securite » ne contient plus les ordinateurs du domaine.', 'Remettre « Ordinateurs du domaine » dans le filtrage de sécurité de « GPO_Postes_Securite ».'],
  ['Une autre GPO liée à l’OU Postes, avec l’ordre 1, fixe un délai plus long pour le même paramètre.', 'Descendre dans l’ordre de liaison la GPO concurrente liée à l’OU Postes.'],
  [null, 'Bloquer l’héritage sur l’OU Postes pour écarter les GPO du domaine.']] });
D('ad_ou_move', { near: 'gpo_enforced', d: [
  ['Le filtrage de sécurité de « GPO_Postes_Securite » exclut ce poste : la stratégie lui est refusée.', 'Remettre « Ordinateurs du domaine » dans le filtrage de sécurité de « GPO_Postes_Securite ».'],
  ['Le poste réinstallé n’a pas été rejoint au domaine : il ne reçoit donc aucune stratégie.', 'Joindre le poste au domaine toulouse.local, puis le redémarrer.'],
  ['Le lien de « GPO_Postes_Securite » sur l’OU Postes a été désactivé la semaine dernière.', 'Réactiver le lien de « GPO_Postes_Securite » sur l’OU Postes.'],
  [null, 'Régler l’écran de veille à la main sur ce poste avec gpedit.msc.']] });
D('gpo_sysvol', { near: '#partage #serveur', d: [
  ['Les enregistrements SRV du contrôleur ont disparu du DNS : le poste ne trouve plus de contrôleur de domaine.', 'Redémarrer le service Netlogon de SRV-DC1 pour réinscrire ses enregistrements SRV.'],
  ['Le poste a perdu sa relation d’approbation avec le domaine : le contrôleur refuse de lui donner les stratégies.', 'Réparer le canal sécurisé du poste (Test-ComputerSecureChannel -Repair).'],
  ['Le compte ordinateur n’a plus le droit de lecture sur les GPO depuis un changement de délégation.', 'Rendre la lecture aux « Ordinateurs du domaine » dans la délégation de chaque GPO.'],
  [null, 'Supprimer le cache local des stratégies du poste, puis le redémarrer.']] });
D('gpo_compte', { d: [
  ['Un poste garde un ancien mot de passe enregistré et l’essaie en boucle : il verrouille les comptes à lui seul.', 'Effacer les mots de passe enregistrés dans le Gestionnaire d’identification du poste fautif.'],
  ['Une GPO liée à l’OU Utilisateurs fixe un seuil de verrouillage à 1 : elle remplace celui du domaine.', 'Supprimer le lien de cette GPO sur l’OU Utilisateurs, puis gpupdate /force sur les postes.'],
  ['La durée de verrouillage a été portée à 0 : les comptes restent bloqués jusqu’à l’intervention d’un administrateur.', 'Ramener la durée de verrouillage des comptes à 30 minutes dans la Default Domain Policy.'],
  [null, 'Mettre le seuil de verrouillage à 0 pour que les comptes ne se bloquent plus jamais.']] });

/* ---------------------------------------------------------------- Cisco : commutateurs et routeurs */
D('c_shutdown', { near: 'phys_eth phys_wall nic_disabled' });
D('c_portsec', { near: 'phys_eth phys_wall c_shutdown', d: [
  ['La nouvelle carte réseau n’est pas compatible avec le débit imposé sur le port de SW-T2 : la liaison ne s’établit pas.', 'Remettre le débit et le duplex du port Fa0/2 de SW-T2 en automatique.'],
  ['La nouvelle carte réseau est désactivée dans Windows : le port du commutateur ne voit personne en face.', 'Activer la nouvelle carte dans « Connexions réseau » (ncpa.cpl).'],
  [null, 'Retirer la sécurité de port de l’interface Fa0/2 (no switchport port-security).']] });
D('c_portsec_imp', { d: [
  ['Le port Fa0/5 de SW-T3 a été éteint à la main (shutdown) pendant le remplacement de l’imprimante.', 'Rallumer le port Fa0/5 de SW-T3 avec no shutdown.'],
  ['La nouvelle imprimante a gardé son adresse d’usine : elle n’est pas dans le réseau des postes.', 'Saisir l’adresse de l’ancienne imprimante sur l’écran de la nouvelle.'],
  ['Le câble de l’imprimante est mal enfoncé dans la prise murale depuis le remplacement.', 'Rebrancher le câble de l’imprimante sur la prise du couloir.'],
  ['Le port Fa0/5 de SW-T3 a été placé dans un autre VLAN : l’imprimante n’est plus dans le réseau des postes.', 'Remettre le port Fa0/5 de SW-T3 dans le VLAN 20.'],
  [null, 'Retirer la sécurité de port de l’interface Fa0/5 (no switchport port-security).']] });
D('c_trunk_native', { near: 'c_trunk_allowed', d: [
  ['Le VLAN 20 a été retiré de la liste des VLAN autorisés sur le trunk entre SW-T2 et SW-T3.', 'Remettre le VLAN 20 dans la liste du trunk : switchport trunk allowed vlan add 20.'],
  ['Le port Gi0/2 de SW-T2 est repassé en mode accès : la liaison ne transporte plus qu’un seul VLAN.', 'Remettre Gi0/2 de SW-T2 en trunk (switchport mode trunk).'],
  ['Le VLAN 20 n’existe plus dans la base de VLAN de SW-T3 : le commutateur jette ses trames.', 'Recréer le VLAN 20 sur SW-T3 (vlan 20).'],
  [null, 'Déplacer les postes de SW-T3 dans le VLAN 1 pour qu’ils retrouvent le réseau.']] });
D('c_svi', { near: '#shut #ip phys_patch dhcp_gw_empty', d: [
  ['La route vers le réseau des postes a disparu de pfSense : leurs réponses ne trouvent plus le chemin du retour.', 'Recréer sur pfSense la route statique 10.10.20.0/24 via 10.10.0.2.']] });
D('c_roas', { near: '#encap #parent #trunk dhcp_unauth_bdx dhcp_svc_bdx' });
D('c_route_default pf_lan_norule pf_nat_outbound pf_gateway pf_static_route', { near: 'pf_lan_norule pf_gateway', d: [
  ['Le redirecteur DNS du site ne répond plus : les noms des sites Internet ne sont plus traduits en adresses.', 'Remplacer le redirecteur DNS par une adresse qui répond (8.8.8.8).'],
  ['La liaison de l’opérateur est coupée : le pare-feu n’a plus d’accès à Internet.', 'Signaler la coupure à l’opérateur et attendre le rétablissement de la ligne.']] });
D('pf_lan_norule pf_gateway pf_static_route', { near: 'c_route_default pf_nat_outbound' });
D('c_route_default pf_lan_norule pf_gateway', { near: 'pf_static_route' });
D('c_route_default', { near: 'pf_nat_outbound' });
D('pf_nat_outbound', { near: 'c_route_default' });
D('c_nat_side c_nat_acl', { near: 'c_nat_side c_nat_acl', d: [
  ['La route par défaut de R-RV1 vers l’opérateur a été supprimée : les paquets destinés à Internet sont jetés par le routeur.', 'Recréer la route par défaut de R-RV1 vers l’opérateur (ip route 0.0.0.0 0.0.0.0 …).'],
  ['L’ACL 100, posée sur le réseau des bureaux, bloque maintenant les sites web avant la ligne qui les autorise.', 'Remettre les lignes de l’ACL 100 dans le bon ordre : les autorisations avant le refus général.'],
  ['La ligne « ip nat inside source list 1 … overload » a été effacée de R-RV1 : le routeur ne traduit plus rien.', 'Remettre « ip nat inside source list 1 interface GigabitEthernet0/0 overload » sur R-RV1.'],
  ['Les postes des bureaux ont reçu une mauvaise passerelle : leurs paquets n’arrivent plus jusqu’à R-RV1.', 'Corriger la passerelle des postes des bureaux (172.16.1.1).']] });
D('c_nat_side', { near: '#lana #wan' });
D('c_nat_static', { d: [
  ['L’ACL posée sur l’interface WAN de R-RV1 n’autorise plus le port 80 : les visiteurs sont bloqués avant la traduction.', 'Ajouter dans l’ACL de l’interface WAN une ligne qui autorise tcp 80 vers 192.0.2.2.'],
  ['La traduction vise le bon serveur, mais le port 8080 au lieu du port 80 : le serveur refuse la connexion.', 'Corriger le port de la traduction statique : 80 vers 80.'],
  ['La ligne « ip nat outside » manque sur l’interface WAN de R-RV1 : le routeur ne traduit plus rien.', 'Remettre ip nat outside sur Gi0/0 de R-RV1.'],
  ['Le service web du serveur est arrêté : il ne répond plus à personne.', 'Redémarrer le service web du serveur, puis tester depuis l’extérieur.']] });
D('c_acl', { when: 'm.key=deny-avant|retour', d: [
  ['Le service web du serveur est arrêté : la machine répond au ping, mais plus rien n’écoute sur le port 80.', 'Redémarrer le service web du serveur, puis recharger la page.'],
  ['Le serveur DNS du labo ne répond plus : les postes ne traduisent plus les noms des sites.', 'Redémarrer le service DNS du serveur du labo.'],
  ['La traduction d’adresses de R-RV1 ne couvre plus ce réseau : ses paquets sortent avec une adresse privée.', 'Corriger l’ACL 1 utilisée par le NAT pour qu’elle désigne à nouveau ce réseau.'],
  [null, 'Retirer les ACL des interfaces de R-RV1 (no ip access-group).']] });
D('c_acl', { when: 'm.key=dns', d: [
  ['Le service DNS du serveur du labo est arrêté : plus aucun nom n’est traduit, pour aucun poste.', 'Redémarrer le service DNS du serveur du labo.'],
  ['L’enregistrement www a été supprimé de la zone ramonville.lan.', 'Recréer l’enregistrement www dans la zone ramonville.lan.'],
  ['Le pool DHCP LAN-B distribue l’adresse d’un serveur DNS qui n’existe pas.', 'Corriger la ligne dns-server du pool LAN-B, puis renouveler le bail du poste.'],
  [null, 'Retirer l’ACL 101 de l’interface du réseau B (no ip access-group 101 in).']] });
D('c_ssh', { near: '#rsa #transport #domain', d: [
  ['Le compte d’administration a été supprimé de la base locale de SW-T2 : plus personne ne peut s’y connecter.', 'Recréer le compte d’administration sur SW-T2 (username … privilege 15 secret …).'],
  ['La passerelle par défaut de SW-T2 a disparu : il ne sait plus répondre à PC-ADM.', 'Remettre ip default-gateway 10.10.30.1 sur SW-T2.'],
  [null, 'Autoriser telnet sur les lignes vty pour garder un accès à distance.']] });
D('c_ssh_auth', { near: '#acl #user c_ssh:rsa c_ssh:transport', d: [
  ['Le mot de passe du mode privilégié a été changé : SW-T2 rejette l’administrateur juste après la connexion.', 'Remettre le mot de passe attendu avec enable secret, depuis la console.'],
  [null, 'Autoriser telnet sur les lignes vty pour garder un accès à distance.']] });
D('c_sw_gw', { d: [
  ['Les lignes vty de SW-T2 sont limitées par une access-class qui n’autorise que le VLAN 30.', 'Ajouter le réseau 10.10.20.0/24 dans l’ACL de l’access-class de SW-T2.'],
  ['L’interface VLAN 30 de SW-T2 porte une adresse d’un autre réseau : les paquets n’arrivent plus jusqu’à elle.', 'Remettre l’adresse 10.10.30.2/24 sur l’interface VLAN 30 de SW-T2.'],
  ['Le VLAN 30 a été retiré du trunk entre SW-T1 et SW-T2 : l’administration de SW-T2 est isolée.', 'Remettre le VLAN 30 dans la liste du trunk : switchport trunk allowed vlan add 30.'],
  ['Le routage entre les VLAN a été désactivé sur SW-T1 (no ip routing).', 'Réactiver le routage sur SW-T1 avec ip routing.']] });
D('c_dhcp_router', { when: 'm.key=exclu|service', near: '#exclu #service', d: [
  ['Le pool LAN-B a été supprimé de R-RV1 : le routeur n’a plus d’adresses à donner pour ce réseau.', 'Recréer le pool LAN-B sur R-RV1 (network, default-router, dns-server).'],
  ['L’interface du réseau B est éteinte sur R-RV1 : les demandes du poste n’arrivent plus au routeur.', 'Rallumer l’interface du réseau B sur R-RV1 avec no shutdown.'],
  ['Une box personnelle répond aux demandes DHCP du réseau B avant le routeur.', 'Trouver et débrancher la box qui répond sur le réseau B.'],
  [null, 'Saisir une adresse fixe sur le poste d’accueil.']] });
D('c_dhcp_router', { when: 'm.key=gw', d: [
  ['Le masque distribué par le pool LAN-B est faux : le poste croit que le routeur est dans un autre réseau.', 'Corriger la ligne network du pool LAN-B (172.16.2.0 255.255.255.0).'],
  ['Le serveur DNS distribué par le pool LAN-B n’existe pas : aucun nom n’est traduit.', 'Corriger la ligne dns-server du pool LAN-B, puis renouveler le bail.'],
  ['L’ACL 101, posée sur le réseau B, bloque maintenant tout le trafic du poste.', 'Remettre les autorisations manquantes dans l’ACL 101 de R-RV1.'],
  [null, 'Saisir une adresse et une passerelle fixes sur le poste d’accueil.']] });

/* ---------------------------------------------------------------- pfSense, IPsec, VPN */
D('pf_static_route', { near: 'pf_nat_outbound:src' });
D('pf_dmz_rule', { d: [
  ['La passerelle par défaut de SRV-WEB est fausse : le serveur ne sait plus sortir de la DMZ.', 'Remettre la passerelle 10.10.50.1 dans /etc/network/interfaces, puis relancer le réseau.'],
  ['SRV-WEB n’a plus de serveur DNS valable : il ne traduit plus le nom des dépôts.', 'Remettre une adresse de serveur DNS qui répond dans /etc/resolv.conf.'],
  ['Les adresses des dépôts sont fausses dans /etc/apt/sources.list depuis la dernière mise à jour.', 'Corriger /etc/apt/sources.list, puis relancer apt update.'],
  [null, 'Ajouter en tête des règles DMZ une règle qui autorise tout vers n’importe où.']] });
D('pf_dmz_alias', { d: [
  ['La règle qui bloque la DMZ vers le LAN a été désactivée : tout le trafic de la DMZ passe.', 'Réactiver la règle de blocage DMZ vers LAN dans pfSense.'],
  ['La règle web sortant de la DMZ est passée au-dessus de la règle qui bloque le LAN : elle est lue la première.', 'Redescendre la règle web sortant sous la règle de blocage du LAN.'],
  ['Le pare-feu Windows de SRV-FIC accepte le port 443 depuis n’importe quel réseau.', 'Limiter la règle HTTPS de SRV-FIC au réseau 10.10.20.0/24.'],
  ['Une redirection de port du WAN vers SRV-FIC a été ajoutée pour un test et jamais retirée.', 'Supprimer la redirection de port vers SRV-FIC (Firewall, NAT, Port Forward).']] });
D('pf_portfwd', { near: 'lx_svc_stopped:nginx lx_nginx:cert-chemin lx_nginx_perm:port', d: [
  ['La règle DMZ « web sortant » est désactivée : le serveur ne peut plus répondre aux visiteurs.', 'Réactiver la règle DMZ « web sortant » dans pfSense.'],
  ['Le nom vitrine.formatech.fr pointe vers une ancienne adresse publique chez le registraire.', 'Corriger l’enregistrement A de vitrine.formatech.fr (198.51.100.2).']] });
D('pf_ipsec_p1', { near: '#psk #encr #dh #ike #gw pf_ipsec_p2' });
D('pf_ipsec_p2', { near: '#ts #pfs #dis pf_ipsec_p1:psk pf_ipsec_p1:encr' });
D('pf_ipsec_rules', { near: 'c_route_default', d: [
  ['Le groupe PFS de la phase 2 n’est pas le même des deux côtés : le trafic chiffré est rejeté.', 'Mettre le même groupe PFS (14) dans la phase 2 des deux pare-feu.'],
  ['La phase 2 annonce un réseau trop petit côté Bordeaux : le poste n’est pas compris dans le tunnel.', 'Remettre 10.20.0.0/16 comme réseau local de la phase 2 à Bordeaux.'],
  ['La clé partagée de la phase 1 a été changée d’un seul côté.', 'Saisir la même clé partagée dans la phase 1 des deux pare-feu, puis relancer le tunnel.'],
  [null, 'Ajouter sur le WAN une règle qui autorise tout le trafic venant de l’adresse publique de Bordeaux.']] });
D('vpn_connect', { near: '#expire #user #tls #port #proto', d: [
  ['La règle WAN qui laisse passer OpenVPN (UDP 1194) a été supprimée de pfSense.', 'Recréer la règle WAN : Pass, UDP, port 1194, vers l’adresse WAN.']] });
D('vpn_wanrule', { near: 'snort_blocked_stale vpn_connect:port vpn_connect:proto', d: [
  ['Le serveur OpenVPN de pfSense est arrêté : plus rien n’écoute sur le port 1194.', 'Démarrer le service OpenVPN dans Status, Services.'],
  ['La clé TLS du profil client ne correspond plus à celle du serveur : ses paquets sont jetés.', 'Exporter un nouveau profil client et le remettre à l’utilisateur.']] });
D('vpn_access', { d: [
  ['Le serveur OpenVPN ne pousse plus aucune route : le poste ne sait pas que les serveurs passent par le tunnel.', 'Remettre 10.10.0.0/16 dans les réseaux locaux du serveur OpenVPN (Local Network(s)).'],
  ['SW-T1 n’a pas de route vers 10.99.0.0/24 : les réponses des serveurs ne reviennent pas.', 'Ajouter sur SW-T1 une route vers 10.99.0.0/24 par le pare-feu.'],
  ['Le pare-feu Windows de SRV-FIC refuse les adresses qui viennent du VPN.', 'Autoriser 10.99.0.0/24 dans le pare-feu Windows de SRV-FIC.'],
  ['La règle WAN d’OpenVPN limite la connexion à l’ouverture du tunnel, sans laisser passer les données.', 'Élargir la règle WAN d’OpenVPN à tous les ports et à tous les protocoles.']] });
D('vpn_routes', { d: [
  ['La règle de l’onglet OpenVPN n’autorise plus que le réseau des serveurs (10.10.10.0/24) comme destination.', 'Remettre tous les réseaux internes comme destination de la règle de l’onglet OpenVPN.'],
  ['La route vers les VLAN 20 et 30 a disparu de pfSense : il ne sait plus joindre ces réseaux.', 'Recréer sur pfSense les routes statiques 10.10.20.0/24 et 10.10.30.0/24 via 10.10.0.2.'],
  ['Le pare-feu de PC-ADM refuse les connexions qui viennent de 10.99.0.0/24.', 'Autoriser 10.99.0.0/24 dans le pare-feu Windows de PC-ADM.'],
  [null, 'Ajouter les routes à la main sur le poste du télétravailleur (route add) à chaque connexion.']] });

/* ---------------------------------------------------------------- Linux : SSH */
D('lx_svc_stopped', { when: 'm.key=ssh', near: 'lx_ssh_conf lx_ufw:ssh', d: [
  ['Le service SSH a été déplacé sur le port 2222 : il tourne, mais plus rien n’écoute sur le port 22.', 'Remettre « Port 22 » dans /etc/ssh/sshd_config, puis recharger le service.'],
  ['Le compte de l’administrateur n’est plus dans la directive AllowUsers de sshd_config.', 'Ajouter le compte à AllowUsers dans /etc/ssh/sshd_config, puis recharger le service.'],
  ['Le serveur est tombé en mode d’urgence au dernier redémarrage : aucun service réseau n’est lancé.', 'Corriger /etc/fstab depuis la console, puis redémarrer le serveur.']] });
D('lx_svc_stopped', { when: 'm.key=apache2', near: 'lx_apache_conf lx_web_vhost:listen lx_ufw:web', d: [
  ['Le site intranet a été désactivé (a2dissite) : Apache tourne, mais ne sait plus quel site servir.', 'Réactiver le site avec a2ensite intranet, puis recharger Apache.']] });
D('lx_svc_stopped', { when: 'm.key=nginx', near: 'lx_nginx:cert-chemin! lx_nginx:pointvirgule! lx_nginx_perm:port pf_portfwd:cible', d: [
  [null, 'Rouvrir le port 443 dans UFW sur SRV-WEB (ufw allow 443/tcp).'],
  [null, 'Corriger le nom vitrine.formatech.fr chez le registraire (198.51.100.2).']] });
D('lx_svc_stopped', { when: 'm.key=bind9', near: 'lx_bind_conf lx_bind_zone:soa lx_bind_access:ufw', d: [
  ['La délégation de labo.toulouse.local a été supprimée sur SRV-DC1 : le serveur Linux n’est plus interrogé.', 'Recréer sur SRV-DC1 la délégation labo.toulouse.local vers SRV-LNX.']] });
D('lx_svc_stopped', { when: 'm.key=mariadb|mariadb-dis', near: 'lx_db_access:bind lx_db_access:ufw lx_disk_full!', d: [
  ['Le compte SQL de l’application a changé de mot de passe : la base répond, mais refuse l’application.', 'Remettre dans la configuration de l’application le mot de passe actuel du compte SQL.']] });
D('lx_ssh_conf', { near: '#directive #port lx_svc_stopped:ssh lx_ufw:ssh', d: [
  ['Les clés d’hôte de /etc/ssh ont été effacées : le service SSH ne peut plus présenter son identité.', 'Recréer les clés d’hôte avec ssh-keygen -A, puis redémarrer le service.'],
  [null, 'Réinstaller le paquet openssh-server en gardant le fichier de configuration actuel.']] });
D('lx_ssh_allowusers', { near: '#tech! #faute! lx_ssh_keyperm:ak lx_ssh_keyperm:home', d: [
  ['La clé publique du compte tssr a été effacée de son fichier authorized_keys pendant le durcissement.', 'Remettre la clé publique de tssr dans ~/.ssh/authorized_keys.'],
  ['Le compte tssr a été verrouillé sur le serveur (passwd -l) pendant le durcissement.', 'Déverrouiller le compte avec passwd -u tssr.'],
  [null, 'Réactiver l’authentification par mot de passe pour tous les comptes.']] });
D('lx_ssh_auth_pw', { d: [
  ['Le mot de passe du compte tech a expiré pendant la nuit : le serveur le refuse.', 'Donner un nouveau mot de passe au compte avec passwd tech.'],
  ['Le compte tech a été verrouillé (passwd -l) pendant le durcissement.', 'Déverrouiller le compte avec passwd -u tech.'],
  ['Le compte tech a été retiré de la directive AllowUsers de sshd_config.', 'Ajouter tech à AllowUsers dans /etc/ssh/sshd_config, puis recharger le service.'],
  ['Le fichier authorized_keys de tech a de mauvais droits : SSH ignore sa clé.', 'Remettre les droits 600 sur ~tech/.ssh/authorized_keys.']] });
D('lx_ssh_keyperm', { near: '#home #ssh #ak #owner lx_ssh_allowusers', d: [
  ['Le compte tssr a été retiré de la directive AllowUsers de sshd_config.', 'Ajouter tssr à AllowUsers dans /etc/ssh/sshd_config, puis recharger le service.'],
  ['La clé publique de tssr a été effacée de authorized_keys : le serveur ne la reconnaît plus.', 'Remettre la clé publique de tssr dans ~/.ssh/authorized_keys.'],
  ['L’authentification par clé a été coupée dans sshd_config (PubkeyAuthentication no).', 'Remettre PubkeyAuthentication yes dans /etc/ssh/sshd_config, puis recharger le service.'],
  [null, 'Mettre StrictModes à no dans /etc/ssh/sshd_config.']] });

/* ---------------------------------------------------------------- Linux : pare-feu, base, sauvegarde, droits */
D('lx_ufw', { when: 'm.key=web|sous-reseau|ordre', near: 'lx_apache_conf lx_web_vhost:listen lx_svc_stopped:apache2', d: [
  ['Le bloc Directory du site intranet n’autorise plus que le réseau d’administration (Require ip 10.10.30.0/24).', 'Remettre « Require all granted » dans le bloc Directory du site, puis recharger Apache.'],
  ['Une règle de pfSense bloque le port 80 entre le réseau des postes et celui des serveurs.', 'Corriger la règle LAN de pfSense qui bloque le port 80 vers les serveurs.'],
  [null, 'Désactiver UFW sur SRV-LNX (ufw disable).']] });
D('lx_ufw', { when: 'm.key=ssh', near: 'lx_svc_stopped:ssh lx_ssh_conf:port', d: [
  ['La configuration de sshd n’accepte plus que l’adresse 127.0.0.1 (ListenAddress) : le service n’écoute plus le réseau.', 'Retirer la ligne ListenAddress 127.0.0.1 de sshd_config, puis recharger le service.'],
  ['Le port de SSH a été changé dans sshd_config : le service tourne, mais plus sur le port 22.', 'Remettre « Port 22 » dans /etc/ssh/sshd_config, puis recharger le service.'],
  [null, 'Désactiver UFW sur SRV-LNX (ufw disable).']] });
D('lx_db_access', { near: '#bind #ufw #grant lx_svc_stopped:mariadb lx_disk_full', d: [
  [null, 'Donner au compte de l’application tous les droits depuis n’importe quelle adresse (GRANT ALL … « % »).']] });
D('lx_disk_full', { near: '#log #dump lx_svc_stopped:mariadb', d: [
  ['Une ligne de la configuration de MariaDB est fausse depuis la dernière mise à jour : le service refuse de démarrer.', 'Corriger la ligne fautive de 50-server.cnf, puis redémarrer MariaDB.'],
  ['Le dossier /var/lib/mysql a changé de propriétaire : MariaDB ne peut plus lire ses propres fichiers.', 'Rendre /var/lib/mysql au compte mysql (chown -R mysql:mysql), puis redémarrer le service.'],
  ['La mémoire du serveur est saturée : le système arrête MariaDB à chaque démarrage.', 'Ajouter de la mémoire à SRV-LNX, puis redémarrer MariaDB.']] });
D('lx_cron lx_script_syntax', { near: '#chmod #shebang #crlf #chemin #nom #perm #cron #espaces #guillemet #fi #faute', d: [
  ['La partition /var est pleine : le script se lance, mais ne peut plus écrire son fichier.', 'Libérer de la place dans /var, puis relancer le script à la main.'],
  ['Le service MariaDB est arrêté la nuit : le script n’a rien à sauvegarder.', 'Redémarrer MariaDB et l’activer au démarrage du serveur.']] });
D('lx_script_syntax', { near: 'lx_cron:chmod lx_cron:crlf' });
D('lx_perm', { near: '#mode #groupe #membre lx_acl_user', d: [
  ['La partition qui porte /srv est montée en lecture seule depuis le dernier redémarrage.', 'Remonter la partition en écriture (mount -o remount,rw /srv).'],
  [null, 'Passer le dossier /srv/echanges en 777.']] });
D('lx_acl', { near: '#masque! #absente! #faute!', d: [
  ['Le compte tech a été retiré du groupe techs : il ne passe plus par les droits du groupe.', 'Remettre tech dans le groupe techs (usermod -aG techs tech), puis rouvrir sa session.'],
  ['Le dossier rapports appartient maintenant à root en 700 : plus personne ne peut y écrire.', 'Rendre le dossier rapports au groupe techs et le passer en 770.'],
  ['La partition qui porte /srv est montée en lecture seule depuis le dernier redémarrage.', 'Remonter la partition en écriture (mount -o remount,rw /srv).'],
  [null, 'Passer le dossier rapports en 777.']] });
D('lx_acl_user', { near: 'lx_perm:mode', d: [
  ['Le masque de l’ACL limite tous les droits du groupe à la lecture : l’entrée du groupe n’est plus effective.', 'Remettre le masque de l’ACL à rwx (setfacl -m m::rwx /srv/echanges).'],
  ['La session de tech est plus ancienne que son ajout au groupe : le système ne voit pas encore le groupe techs.', 'Fermer et rouvrir la session de tech pour qu’elle prenne le groupe techs.'],
  ['Le bit « sticky » posé sur le dossier interdit à tech d’y créer des fichiers.', 'Retirer le bit sticky du dossier (chmod -t /srv/echanges).'],
  [null, 'Passer le dossier /srv/echanges en 777.']] });
D('lx_fstab', { near: '#uuid #type #mp', d: [
  ['Le disque de données du serveur est en panne : sa partition n’est plus détectée au démarrage.', 'Remplacer le disque et restaurer la dernière sauvegarde de /var.'],
  ['Le système de fichiers de /var a des erreurs depuis un arrêt brutal : il attend une réparation.', 'Réparer la partition avec fsck depuis la console, puis redémarrer.'],
  ['Le noyau installé pendant la maintenance ne démarre pas sur cette machine.', 'Choisir l’ancien noyau dans le menu GRUB, puis retirer le nouveau.']] });

/* ---------------------------------------------------------------- Linux : DNS (Bind9) */
D('lx_bind_conf lx_bind_zone', { near: '#pv #accolade #fichier #point #ip #soa lx_bind_access:ufw', d: [
  ['La délégation de labo.toulouse.local a été supprimée sur SRV-DC1 : le serveur Linux n’est plus interrogé.', 'Recréer sur SRV-DC1 la délégation labo.toulouse.local vers SRV-LNX.']] });
D('lx_bind_conf', { near: 'lx_bind_zone:soa' });
D('lx_bind_zone', { near: 'lx_bind_conf:fichier' });
D('lx_bind_ptr', { near: '#relatif! #point! #absent', d: [
  ['La zone inverse n’est plus déclarée dans named.conf.local : Bind ne répond plus pour ces adresses.', 'Remettre la déclaration de la zone 10.10.10.in-addr.arpa dans named.conf.local, puis recharger.'],
  ['L’enregistrement A de www a disparu de la zone labo : l’adresse n’a donc plus de nom à donner.', 'Recréer l’enregistrement A de www dans la zone labo.toulouse.local.'],
  ['Le numéro de série de la zone inverse n’a pas été augmenté : Bind sert encore l’ancienne version.', 'Augmenter le numéro de série de la zone inverse, puis la recharger.']] });
D('lx_bind_access', { near: '#allow-query #listen-on #ufw', d: [
  ['La délégation de labo.toulouse.local a été supprimée sur SRV-DC1 : le serveur Linux n’est plus interrogé.', 'Recréer sur SRV-DC1 la délégation labo.toulouse.local vers SRV-LNX.'],
  ['Le serveur DNS de l’entreprise garde en cache les échecs de la veille pour la zone labo.', 'Vider le cache du service Serveur DNS sur SRV-DC1.'],
  ['Bind9 a gardé en mémoire une ancienne zone vide : le fichier est bon, mais n’a pas été relu.', 'Recharger la zone avec rndc reload labo.toulouse.local.']] });
D('lx_net_dns', { near: '#nameserver #search #hosts', d: [
  ['L’enregistrement A de srv-fic a été supprimé de la zone toulouse.local.', 'Recréer l’enregistrement A srv-fic → 10.10.10.20 sur SRV-DC1.'],
  ['UFW bloque les demandes DNS sortantes de SRV-LNX vers SRV-DC1.', 'Autoriser le port 53 en sortie dans UFW sur SRV-LNX.']] });

/* ---------------------------------------------------------------- Linux : sites web */
D('lx_apache_conf', { near: '#directive #ssl #ferme lx_svc_stopped:apache2 lx_web_vhost:listen', d: [
  ['Un autre service occupe déjà le port 80 de SRV-LNX : Apache ne peut plus l’ouvrir au démarrage.', 'Arrêter le service qui occupe le port 80, puis redémarrer Apache.'],
  [null, 'Réinstaller le paquet apache2 en gardant la configuration actuelle du site.']] });
D('lx_web_vhost', { when: 'm.key=docroot|disabled', near: '#docroot #disabled', d: [
  ['Le dossier /var/www/intranet a été vidé pendant la nuit : Apache n’a plus rien à servir.', 'Restaurer le contenu de /var/www/intranet depuis la dernière sauvegarde.'],
  ['Le nom intranet.toulouse.local pointe vers un autre serveur web, qui ne connaît pas cette page.', 'Corriger l’enregistrement DNS de intranet.toulouse.local (10.10.10.30).'],
  ['Le ServerName du site contient une faute : Apache répond avec un autre site que l’intranet.', 'Corriger la ligne ServerName du site intranet, puis recharger Apache.']] });
D('lx_web_vhost', { when: 'm.key=listen', near: 'lx_apache_conf lx_svc_stopped:apache2 lx_ufw:web', d: [
  ['Le nom intranet.toulouse.local pointe vers un serveur où aucun service web n’est installé.', 'Corriger l’enregistrement DNS de intranet.toulouse.local (10.10.10.30).']] });
D('lx_web_vhost lx_web_perm', { when: 'm.key=require|dir|fichier|index', near: 'lx_web_perm:dir lx_web_perm:fichier lx_web_perm:index', d: [
  ['Le module d’authentification d’Apache exige maintenant un compte pour ouvrir l’intranet.', 'Désactiver le module d’authentification (a2dismod), puis recharger Apache.'],
  ['Le site n’accepte plus que le réseau d’administration (Require ip 10.10.30.0/24) : les autres postes sont refusés.', 'Retirer la ligne Require ip du bloc Directory, puis recharger Apache.'],
  [null, 'Passer /var/www/intranet et tout son contenu en 777.']] });
D('lx_web_perm', { near: 'lx_web_vhost:require' });
D('lx_nginx', { when: 'm.key=cert-chemin|pointvirgule', near: '#cert-chemin #pointvirgule lx_svc_stopped:nginx lx_nginx_perm:port', d: [
  ['La redirection de port de pfSense vise une adresse de la DMZ qui n’existe pas.', 'Corriger la redirection du port 443 vers 10.10.50.10 dans pfSense.']] });
D('lx_nginx', { when: 'm.key=expire', d: [
  ['Le certificat installé est celui d’un autre nom : il ne couvre pas vitrine.formatech.fr.', 'Demander un certificat au nom de vitrine.formatech.fr et l’installer sur SRV-WEB.'],
  ['Le certificat est auto-signé depuis la réinstallation : aucun navigateur ne reconnaît son émetteur.', 'Remplacer le certificat auto-signé par celui d’une autorité publique.'],
  ['L’horloge de SRV-WEB a pris du retard : le serveur présente un certificat qui paraît périmé.', 'Resynchroniser l’heure de SRV-WEB, puis recharger nginx.'],
  [null, 'Retirer le bloc HTTPS et ne garder le site qu’en http.']] });
D('lx_nginx', { when: 'm.key=boucle', d: [
  ['pfSense redirige à la fois les ports 80 et 443 vers le port 80 du serveur : la page tourne en rond.', 'Corriger la redirection du port 443 vers 10.10.50.10:443 dans pfSense.'],
  ['La page d’accueil du site contient une redirection vers elle-même depuis la dernière mise en ligne.', 'Restaurer la page d’accueil précédente dans /var/www/vitrine.'],
  ['Le navigateur des visiteurs garde un ancien cookie : le site les renvoie sans fin à l’accueil.', 'Demander aux visiteurs de vider les cookies du site.']] });
D('lx_nginx', { when: 'm.key=root', d: [
  ['Le dossier /var/www/vitrine a été vidé pendant la mise à jour : nginx n’a plus de page à servir.', 'Restaurer le contenu de /var/www/vitrine depuis la dernière sauvegarde.'],
  ['Le server_name du site est faux : nginx répond avec un autre site que la vitrine.', 'Corriger la ligne server_name du site, vérifier avec nginx -t, puis recharger.'],
  ['La directive index ne contient pas index.html : nginx ne sait pas quelle page ouvrir.', 'Ajouter index.html à la directive index, puis recharger nginx.']] });
D('lx_nginx_perm', { when: 'm.key=port', near: 'lx_svc_stopped:nginx lx_nginx:cert-chemin pf_portfwd:port', d: [
  ['UFW n’autorise plus le port 443 sur SRV-WEB depuis la maintenance.', 'Autoriser le port 443 dans UFW sur SRV-WEB (ufw allow 443/tcp).']] });
D('lx_nginx_perm', { when: 'm.key=droits', d: [
  ['La page index.html a disparu pendant la maintenance : nginx refuse d’afficher la liste des fichiers.', 'Remettre index.html dans /var/www/vitrine depuis la dernière sauvegarde.'],
  ['Une règle « deny all » a été ajoutée dans la configuration du site pendant la maintenance.', 'Retirer la ligne deny all du site, vérifier avec nginx -t, puis recharger.'],
  ['Le site n’accepte plus que les adresses internes : les visiteurs d’Internet sont refusés.', 'Retirer la limitation aux adresses internes de la configuration nginx.'],
  [null, 'Passer /var/www/vitrine et tout son contenu en 777.']] });
D('lx_net', { when: 'm.key=gw|masque', near: '#gw #masque', d: [
  ['La règle DMZ « web sortant » de pfSense a été désactivée : le serveur n’a plus le droit de sortir.', 'Réactiver la règle DMZ « web sortant » dans pfSense.'],
  ['L’adresse de SRV-WEB est aussi utilisée par une autre machine de la DMZ : ses paquets se perdent.', 'Donner une autre adresse à la machine en double dans la DMZ.'],
  ['La carte réseau de SRV-WEB ne démarre plus automatiquement : la ligne « auto » manque.', 'Remettre la ligne auto de l’interface dans /etc/network/interfaces, puis redémarrer le réseau.']] });
D('lx_net', { when: 'm.key=dns|hosts', near: '#dns #hosts', d: [
  ['La règle DMZ « web sortant » de pfSense a été désactivée : le serveur n’a plus le droit de sortir.', 'Réactiver la règle DMZ « web sortant » dans pfSense.'],
  ['La passerelle par défaut de SRV-WEB est fausse : aucun paquet ne sort de la DMZ.', 'Remettre la passerelle 10.10.50.1 dans /etc/network/interfaces, puis relancer le réseau.'],
  ['UFW bloque les connexions sortantes de SRV-WEB depuis la modification.', 'Autoriser le trafic sortant dans UFW (ufw default allow outgoing).']] });

/* ---------------------------------------------------------------- proxy (Squid, squidGuard) */
D('px_down px_cache_unsaved px_iface px_client_port px_subnet_denied px_blacklist_regex px_sg_default_deny px_dns_upstream', { near: 'px_cache_unsaved px_pkg_broken:squid px_blacklist_regex' });
D('px_pkg_broken', { when: 'm.key=squid', near: 'px_down px_cache_unsaved px_blacklist_regex px_client_port' });
D('px_pkg_broken', { when: 'm.key=guard', near: 'px_sg_off px_sg_nolist', d: [
  ['La catégorie des réseaux sociaux est passée en « allow » dans Common ACL au redémarrage.', 'Remettre la catégorie en deny dans squidGuard, Common ACL, puis Apply.'],
  ['Le poste RH ne passe plus par le proxy : son réglage a été perdu avec la coupure.', 'Remettre l’adresse du proxy (10.10.0.1, port 3128) dans les Options Internet du poste.']] });
D('px_down px_iface px_client_port px_subnet_denied px_sg_default_deny px_dns_upstream', { near: 'px_client_port px_sg_default_deny' });
D('px_iface px_client_port px_subnet_denied px_dns_upstream px_blacklist_regex', { near: 'px_down' });
D('px_cache_unsaved px_blacklist_regex', { d: [
  ['Le disque de pfSense est plein : Squid ne peut plus ouvrir ses journaux et s’arrête au démarrage.', 'Libérer de la place sur le disque de pfSense, puis redémarrer Squid.'],
  ['Un autre service de pfSense occupe déjà le port 3128 : Squid ne peut pas l’ouvrir.', 'Libérer le port 3128 sur pfSense, puis redémarrer Squid.']] });
D('px_cascade', { d: [
  ['Trois causes cumulées : le paquet Squid est mal installé, le port du proxy a changé sur les postes, et la liste de catégories est vide.', 'Réinstaller le paquet Squid, corriger le port sur les postes et télécharger la liste de catégories.'],
  ['Trois causes cumulées : Squid écoute sur le WAN, l’adresse du poste est dans les « Banned Hosts », et squidGuard est arrêté.', 'Remettre Squid sur le LAN, vider les Banned Hosts et redémarrer squidGuard.'],
  ['Trois causes cumulées : le cache local n’a jamais été créé, le DNS du proxy est faux, et une règle LAN bloque le port 3128.', 'Créer le cache local, corriger le DNS du proxy et retirer la règle LAN qui bloque le port 3128.']] });
D('px_client_bypass', { d: [
  ['Le filtre squidGuard de pfSense est arrêté : plus aucune catégorie n’est refusée.', 'Redémarrer squidGuard depuis Status, Services, et vérifier son état.'],
  ['Facebook et YouTube ont été retirés de la Blacklist de Squid pendant une mise à jour.', 'Remettre facebook.com et youtube.com dans la Blacklist de Squid, puis enregistrer.'],
  ['L’adresse de PC-02 a été ajoutée aux « Unrestricted IPs » de Squid : le proxy ne le filtre plus.', 'Retirer l’adresse de PC-02 de la liste Unrestricted IPs de Squid.'],
  ['Le proxy a été décoché dans les Options Internet du poste : le navigateur sort en direct.', 'Recocher le serveur proxy (10.10.0.1, port 3128) dans les Options Internet du poste.']] });
D('px_blacklist_overblock', { d: [
  ['squidGuard classe ce site dans une catégorie interdite par Common ACL.', 'Passer en « allow » la catégorie de ce site dans Common ACL, puis Apply.'],
  ['Le site refuse les visiteurs qui passent par un proxy : c’est lui qui renvoie la page d’erreur.', 'Ajouter ce site aux exceptions du proxy dans les Options Internet des postes.'],
  ['Le DNS du pare-feu traduit ce nom vers l’adresse de la page de blocage.', 'Supprimer la surcharge d’hôte de ce site dans Services, DNS Resolver.'],
  [null, 'Vider toute la Blacklist de Squid.']] });
D('px_whitelist', { d: [
  ['YouTube a été retiré de la Blacklist de Squid pendant la dernière modification.', 'Remettre youtube.com dans la Blacklist de Squid, puis enregistrer.'],
  ['Une exception « *.youtube.com » dans les Options Internet du poste fait passer ce site à côté du proxy.', 'Retirer l’exception youtube.com des paramètres avancés du proxy, sur le poste.'],
  ['La catégorie qui contient YouTube est passée en « allow » dans Common ACL.', 'Remettre cette catégorie en deny dans squidGuard, Common ACL, puis Apply.'],
  ['YouTube répond en QUIC (UDP 443), que le proxy ne voit pas passer.', 'Ajouter en haut des règles LAN un rejet du port UDP 443.']] });
D('px_sg_off px_sg_nolist', { near: 'px_sg_nolist px_sg_off', d: [
  ['La catégorie des réseaux sociaux et celle des sites pour adultes sont passées en « allow » dans Common ACL.', 'Remettre les deux catégories en deny dans squidGuard, Common ACL, puis Apply.'],
  ['L’adresse de PC-02 est dans les « Unrestricted IPs » de Squid : aucun filtre ne s’applique à ce poste.', 'Retirer l’adresse de PC-02 de la liste Unrestricted IPs de Squid.'],
  ['Les réglages de squidGuard ont été enregistrés, mais le bouton Apply n’a jamais été cliqué.', 'Cliquer sur Apply dans squidGuard, General settings, sans rien changer d’autre.'],
  ['Le poste ne passe plus par le proxy : une exception « * » a été ajoutée dans les Options Internet.', 'Retirer l’exception « * » des paramètres du proxy sur le poste.']] });
D('px_sg_category', { d: [
  ['Le service squidGuard est arrêté : plus aucune catégorie n’est filtrée.', 'Redémarrer squidGuard depuis Status, Services, et vérifier son état.'],
  ['La liste de catégories est ancienne : ce site n’y figure pas encore.', 'Télécharger la dernière liste dans squidGuard, Blacklist, puis Apply.'],
  ['Ce site a été ajouté à la Whitelist de Squid, qui l’emporte sur tous les filtres.', 'Retirer ce site de la Whitelist de Squid, puis enregistrer.'],
  ['Une exception du navigateur fait passer ce site à côté du proxy.', 'Retirer l’exception de ce site des paramètres du proxy, sur le poste.']] });
D('px_safesearch', { near: '#absente #ip #alias #resolveur', d: [
  ['Le poste utilise un DNS public au lieu du DNS de l’entreprise : il reçoit la vraie adresse de Google.', 'Remettre 10.10.10.10 comme serveur DNS du poste.'],
  ['www.google.com a été ajouté aux exceptions du proxy sur le poste : ses pages ne passent plus par le filtre.', 'Retirer www.google.com des exceptions du proxy, sur le poste.'],
  ['Le réglage SafeSearch du navigateur a été effacé en même temps que ses cookies.', 'Réactiver SafeSearch dans les préférences du navigateur, sur chaque poste.'],
  [null, 'Bloquer www.google.com dans la Blacklist de Squid.']] });
D('px_log_off', { d: [
  ['Le disque de pfSense est plein : Squid ne peut plus écrire dans ses journaux.', 'Libérer de la place sur le disque de pfSense, puis redémarrer Squid.'],
  ['Le poste ne passe plus par le proxy : une exception « * » a été ajoutée dans les Options Internet.', 'Retirer l’exception « * » des paramètres du proxy sur le poste.'],
  ['La durée de conservation des journaux a été réduite à un jour : les anciennes lignes sont effacées.', 'Augmenter la durée de conservation des journaux dans Squid General (Rotate Logs).'],
  ['L’écran des journaux filtre sur une adresse qui n’est pas celle du poste surveillé.', 'Vider le champ de filtre de l’écran Real Time, puis recharger la page.']] });
D('px_trans_off', { near: '#off #sans_if! #wan!', d: [
  ['L’interception HTTPS n’est pas activée : Squid ne voit pas passer les connexions chiffrées.', 'Activer HTTPS/SSL Interception en mode Splice All dans Squid General.'],
  ['L’adresse du poste RH est dans les « Unrestricted IPs » de Squid : aucun filtre ne s’applique à lui.', 'Retirer l’adresse du poste RH de la liste Unrestricted IPs de Squid.'],
  ['Les navigateurs passent par QUIC (UDP 443), que Squid n’intercepte pas.', 'Ajouter en haut des règles LAN un rejet du port UDP 443.']] });
D('px_trans_multi', { d: [
  ['Deux causes : la Blacklist de Squid est vide, et squidGuard est arrêté.', 'Remplir de nouveau la Blacklist de Squid et redémarrer squidGuard.'],
  ['Deux causes : le mode transparent est décoché, et le poste RH est dans les « Unrestricted IPs ».', 'Cocher le mode transparent sur LAN et retirer le poste RH des Unrestricted IPs.'],
  ['Deux causes : le certificat du proxy manque sur les postes, et une exception « * » les fait sortir en direct.', 'Installer le certificat du proxy par GPO et retirer l’exception « * » des postes.']] });
D('px_quic', { near: 'px_client_bypass', d: [
  ['Facebook et YouTube sont dans la Whitelist de Squid, qui l’emporte sur la Blacklist.', 'Vider la Whitelist de Squid pour que la Blacklist s’applique de nouveau.'],
  ['Le certificat de l’autorité du proxy n’est pas installé sur les postes : les navigateurs contournent le proxy.', 'Installer le certificat de l’autorité du proxy sur tous les postes, par GPO.'],
  ['La case « Transparent HTTP Proxy » est décochée : plus rien n’est redirigé vers Squid.', 'Cocher Transparent HTTP Proxy sur l’interface LAN, puis enregistrer.'],
  ['Le filtre squidGuard est arrêté : les catégories interdites ne sont plus appliquées.', 'Redémarrer squidGuard depuis Status, Services.']] });

/* ---------------------------------------------------------------- OSPF (Labège) */
D('ospf_lan_network', { d: [
  ['Le réseau 10.30.255.0/24 des interfaces Loopback n’est plus annoncé : les routeurs ne se reconnaissent plus.', 'Annoncer à nouveau les interfaces Loopback dans OSPF sur chaque routeur.'],
  ['L’interface du réseau local est éteinte sur le routeur du bâtiment coupé : ses postes n’ont plus de passerelle.', 'Rallumer l’interface du réseau local avec no shutdown.'],
  ['Deux routeurs de l’anneau ont le même router-id : leurs annonces s’annulent.', 'Donner à chaque routeur son propre router-id, puis clear ip ospf process.'],
  ['Les minuteurs OSPF sont différents sur le lien vers ce bâtiment : le voisinage ne se forme plus.', 'Remettre les minuteurs hello et dead par défaut aux deux extrémités du lien.'],
  [null, 'Ajouter une route statique vers le bâtiment coupé sur chacun des autres routeurs.']] });
D('ospf_default_route', { near: '#originate #static! #nexthop #passive', d: [
  ['La liaison de l’opérateur est coupée : l’interface de R-LB1 vers Internet ne répond plus.', 'Signaler la coupure à l’opérateur et attendre le rétablissement de la ligne.']] });
D('ospf_timers', { d: [['Les deux routeurs portent le même router-id : ils refusent de devenir voisins.', 'Donner à chaque routeur son propre router-id, puis clear ip ospf process.']] });
D('ospf_routerid_dup', { d: [['Les minuteurs hello et dead sont différents aux deux extrémités du lien.', 'Remettre les minuteurs hello et dead par défaut des deux côtés du lien.']] });
D('ospf_timers ospf_routerid_dup', { d: [
  ['Le lien entre les deux routeurs est déclaré dans deux zones OSPF différentes selon le côté.', 'Remettre le lien dans la même zone sur les deux routeurs (network … area 0).'],
  ['L’interface du lien est passive sur l’un des deux routeurs : il n’envoie plus de messages Hello.', 'Remettre no passive-interface sur l’interface du lien.'],
  ['Les deux extrémités du lien n’ont pas le même masque : les routeurs ne se croient pas voisins.', 'Remettre le même masque (/30) aux deux extrémités du lien.'],
  ['Le câble entre les deux routeurs est débranché : l’interface est tombée.', 'Rebrancher le câble entre les deux routeurs.']] });
D('ospf_area_mismatch', { near: 'ospf_lan_network:lb6-absent!', d: [
  ['Les minuteurs hello et dead sont différents sur le lien entre R-LB3 et R-LB6.', 'Remettre les minuteurs par défaut aux deux extrémités du lien R-LB3 – R-LB6.'],
  ['R-LB6 porte le même router-id que R-LB3 : les deux routeurs refusent de devenir voisins.', 'Donner à R-LB6 son propre router-id, puis clear ip ospf process.'],
  ['L’interface de R-LB6 vers R-LB3 est passive : le routeur n’envoie plus de messages Hello.', 'Remettre no passive-interface sur l’interface de R-LB6 vers R-LB3.'],
  [null, 'Ajouter des routes statiques vers l’annexe sur tous les routeurs.']] });

/* ---------------------------------------------------------------- EtherChannel, Spanning Tree, HSRP (Colomiers) */
D('ec_negotiation ec_group_missing', { near: 'ec_group_missing', d: [
  ['L’un des deux câbles entre SW-CA et SW-CB est débranché : le lien ne tient plus que sur l’autre.', 'Rebrancher le second câble entre SW-CA et SW-CB.'],
  ['Les VLAN autorisés ne sont pas les mêmes sur les deux ports du groupe : l’un des deux est suspendu.', 'Remettre la même liste de VLAN autorisés sur les deux ports membres.'],
  ['L’un des deux ports est réglé à 10 Mb/s : il ne peut pas rejoindre le groupe.', 'Remettre le débit et le duplex du port en automatique.'],
  ['L’interface Port-channel1 est éteinte : les deux ports travaillent chacun de leur côté.', 'Rallumer l’interface Port-channel1 avec no shutdown.'],
  [null, 'Désactiver le Spanning Tree sur les deux commutateurs pour que les deux câbles servent.']] });
D('ec_group_missing', { near: 'ec_negotiation' });
D('ec_member_mismatch', { d: [
  ['Un côté est en mode « on », l’autre négocie en LACP : les deux commutateurs ne se comprennent pas.', 'Mettre les ports des deux côtés en mode active.'],
  ['L’un des deux câbles entre SW-CA et SW-CB est débranché.', 'Rebrancher le câble entre SW-CA et SW-CB.'],
  ['L’un des deux ports est réglé à un débit plus faible que l’autre.', 'Remettre le débit et le duplex des deux ports en automatique.'],
  ['L’interface Port-channel1 est éteinte sur l’un des deux commutateurs.', 'Rallumer l’interface Port-channel1 avec no shutdown.']] });
D('ec_allowed_vlan', { near: '#ca-po #cb-po #ca-cc', d: [
  ['Le VLAN 20 a été supprimé de la base de VLAN de l’un des commutateurs : il jette toutes ses trames.', 'Recréer le VLAN 20 sur le commutateur concerné (vlan 20).'],
  ['Le port de PC-C3 a été placé dans le VLAN 10 : le poste n’est plus dans le réseau de l’atelier.', 'Remettre le port de PC-C3 dans le VLAN 20 (switchport access vlan 20).'],
  ['Le Spanning Tree bloque le VLAN 20 sur la liaison entre les commutateurs depuis un changement de racine.', 'Remettre SW-CA comme racine du VLAN 20.']] });
D('ec_po_shutdown', { near: '#ca #cb', d: [
  ['Les ports de SW-CA et de SW-CB n’utilisent pas le même protocole d’agrégation : le groupe ne monte plus.', 'Mettre les ports des deux côtés en mode active.'],
  ['Les deux ports de la liaison sont en err-disabled après des erreurs répétées.', 'Réinitialiser les deux ports (shutdown, puis no shutdown).'],
  ['SW-CB est éteint depuis une coupure de courant dans le bâtiment B.', 'Rétablir l’alimentation de SW-CB.'],
  ['Les deux câbles entre les armoires ont été débranchés pendant une intervention.', 'Rebrancher les deux câbles entre SW-CA et SW-CB.']] });
D('stp_root_moved', { near: '#cc-0! #cb-0 #cc-v10!', d: [
  ['SW-CA a redémarré et a repris la priorité par défaut : la plus petite adresse MAC a gagné l’élection.', 'Remettre la priorité 4096 sur SW-CA pour les VLAN 10 et 20.'],
  ['Un commutateur personnel a été branché sur une prise du bâtiment C : il a pris le rôle de racine.', 'Débrancher le commutateur ajouté et activer BPDU guard sur les ports des postes.'],
  ['La liaison entre SW-CA et SW-CC est coupée : le réseau a recalculé son arbre.', 'Rebrancher la liaison entre SW-CA et SW-CC.']] });
D('stp_loop_cable', { d: [
  ['Un poste infecté du VLAN 10 envoie des paquets sans arrêt et sature le réseau des bureaux.', 'Isoler le poste qui émet trop, puis l’analyser avec un antivirus.'],
  ['SW-CC a pris le rôle de racine du Spanning Tree : tout le trafic des bureaux passe par lui.', 'Remettre SW-CA comme racine des VLAN 10 et 20.'],
  ['L’agrégation entre SW-CA et SW-CB est défaite : les deux câbles forment une boucle.', 'Remettre les deux ports dans le Port-channel 1.'],
  ['Un des ports du trunk de SW-CC est défaillant : il renvoie les trames qu’il reçoit.', 'Déplacer le trunk de SW-CC sur un autre port.'],
  [null, 'Redémarrer tous les commutateurs du bâtiment C.']] });
D('hsrp_setup', { d: [
  ['Les postes utilisent l’adresse réelle de R-CA1 comme passerelle : ils ne peuvent pas basculer sur R-CA2.', 'Mettre l’adresse de R-CA2 comme seconde passerelle sur chaque poste.'],
  ['Le trunk entre SW-CA et R-CA2 est coupé : le second routeur ne voit aucun des deux VLAN.', 'Rebrancher le trunk de R-CA2 et autoriser les VLAN 10 et 20.'],
  ['R-CA2 utilise un autre numéro de groupe HSRP que R-CA1 : chacun se croit seul.', 'Remettre le même numéro de groupe HSRP sur les deux routeurs.'],
  [null, 'Rebrancher R-CA2 à la main à la place de R-CA1 quand celui-ci tombe.']] });
D('hsrp_priority', { near: '#inverse! #test-120!', d: [
  ['R-CA1 n’a plus la ligne « preempt » : revenu après une panne, il laisse la main à R-CA2.', 'Remettre standby 10 preempt et standby 20 preempt sur R-CA1.'],
  ['Les deux routeurs ne sont plus dans le même groupe HSRP : chacun se croit seul.', 'Remettre le même numéro de groupe HSRP sur les deux routeurs.'],
  ['Le trunk entre SW-CA et R-CA1 est coupé : R-CA2 ne reçoit plus les messages de R-CA1.', 'Rebrancher le trunk entre SW-CA et R-CA1.']] });
D('hsrp_preempt', { d: [
  ['La priorité de R-CA1 est revenue à 100 avec la restauration : il est à égalité avec R-CA2.', 'Remettre standby 10 priority 110 et standby 20 priority 110 sur R-CA1.'],
  ['R-CA2 a une priorité plus forte que R-CA1 : il garde le rôle Active tant qu’il fonctionne.', 'Ramener la priorité de R-CA2 à 100.'],
  ['Les deux routeurs ne sont plus dans le même groupe HSRP depuis la restauration.', 'Remettre le même numéro de groupe HSRP sur les deux routeurs.'],
  [null, 'Redémarrer R-CA2 pour que R-CA1 reprenne la main.']] });
D('hsrp_gateway', { d: [
  ['La bascule HSRP n’a pas eu lieu : R-CA2 est resté en Standby alors que R-CA1 est en panne.', 'Remettre le même groupe HSRP sur les deux routeurs, puis provoquer une bascule.'],
  ['Le cache ARP du poste garde l’adresse MAC de R-CA1 pour la passerelle virtuelle.', 'Vider le cache ARP du poste (arp -d *).'],
  ['Le port du poste a été placé dans un autre VLAN : il ne voit plus la passerelle.', 'Remettre le port du poste dans son VLAN d’origine.'],
  ['R-CA2 n’a pas d’interface dans le VLAN de destination : il ne sait pas y router.', 'Configurer sur R-CA2 la sous-interface du VLAN de destination.']] });

/* ---------------------------------------------------------------- Snort */
D('snort_service', { near: '#stop! #off! snort_rule_syntax snort_homenet:lan snort_wrong_iface', d: [
  ['Les règles ICMP et SSH ont été désactivées dans la liste des règles du WAN.', 'Réactiver les règles SID 1000001 et 1000002 dans WAN Rules, puis redémarrer l’instance.']] });
D('snort_rule_syntax', { near: 'snort_service snort_homenet:invalid', d: [
  ['Deux règles portent le même SID : Snort refuse de charger le fichier.', 'Donner un SID différent à la nouvelle règle, puis redémarrer l’instance.'],
  ['Le disque de pfSense est plein : Snort ne peut pas ouvrir son journal et s’arrête.', 'Libérer de la place sur le disque de pfSense, puis redémarrer Snort.'],
  [null, 'Supprimer toutes les règles personnelles et ne garder que les règles du fournisseur.']] });
D('snort_cascade', { d: [
  ['Trois causes cumulées : l’instance est sur l’interface DMZ, la règle ICMP a une faute de syntaxe, et l’attaquant est dans la liste de passage.', 'Remettre l’instance sur le WAN, corriger la règle ICMP et choisir la liste de passage « default ».'],
  ['Trois causes cumulées : le paquet Snort a été désinstallé, ses règles ont été perdues, et le disque de pfSense est plein.', 'Réinstaller le paquet Snort, recréer ses règles et libérer de la place sur pfSense.'],
  ['Trois causes cumulées : les règles sont désactivées, EXTERNAL_NET est limité au LAN, et les blocages sont effacés chaque minute.', 'Réactiver les règles, remettre EXTERNAL_NET sur default et allonger la durée de blocage.']] });
D('snort_homenet', { near: 'snort_wrong_iface', d: [
  ['Les règles ICMP et SSH ont été désactivées pendant l’harmonisation.', 'Réactiver les règles SID 1000001 et 1000002 dans WAN Rules, puis redémarrer l’instance.'],
  ['Une règle personnelle contient une faute de syntaxe : Snort ne charge plus le fichier de règles.', 'Corriger la règle fautive dans custom.rules, puis redémarrer l’instance.'],
  ['L’adresse du poste de test a été ajoutée à une liste de suppression : ses alertes sont masquées.', 'Retirer l’adresse du poste de test de la liste de suppression.'],
  ['La variable EXTERNAL_NET ne contient plus que le réseau du LAN : aucun attaquant extérieur n’y correspond.', 'Remettre « External Net » sur default dans WAN Settings, puis redémarrer l’instance.']] });
D('snort_wrong_iface', { near: 'snort_service snort_rule_syntax snort_homenet:lan', d: [
  ['Les règles SID 1000001 et 1000002 n’ont pas été reprises pendant la migration.', 'Remettre les deux règles dans custom.rules, puis redémarrer l’instance.']] });
D('snort_no_block', { near: '#ids #passlist #dst', d: [
  ['La table des hôtes bloqués est vidée automatiquement toutes les minutes.', 'Augmenter la durée de blocage dans Global Settings (Remove Blocked Hosts Interval).'],
  ['Une règle WAN autorise l’adresse du poste de test avant la lecture de la table de Snort.', 'Supprimer la règle WAN qui autorise l’adresse du poste de test.']] });
D('snort_blocked_legit', { near: 'pf_static_route', d: [
  ['Le proxy a refusé le Telnet et a ajouté l’adresse du poste à ses « Banned Hosts ».', 'Retirer l’adresse de PC-02 de la liste Banned Hosts de Squid.'],
  ['Le logiciel suivi dans l’aide en ligne a changé la passerelle du poste.', 'Repasser la carte du poste en adressage automatique, puis renouveler le bail.'],
  ['Le pare-feu Windows du poste bloque les connexions sortantes depuis l’essai de Telnet.', 'Remettre les règles par défaut du pare-feu Windows sur le poste.'],
  [null, 'Arrêter l’instance Snort du LAN.']] });
D('snort_blocked_stale', { near: 'vpn_wanrule vpn_connect:tls vpn_connect:port' , d: [
  [null, 'Arrêter l’instance Snort du WAN pendant les heures de télétravail.'],
  [null, 'Ajouter en tête des règles WAN une règle qui autorise tout depuis 198.18.0.10.']] });

/* ---------------------------------------------------------------- Bordeaux et Ramonville */
D('phys_eth_bdx nic_disabled_bdx', { near: 'phys_eth_bdx nic_disabled_bdx', d: [
  ['Le port de SW-B1 où est branché le poste a été éteint (shutdown).', 'Rallumer le port du poste sur SW-B1 avec no shutdown.'],
  ['Le port de SW-B1 est en err-disabled : la sécurité de port a détecté une autre adresse MAC.', 'Effacer l’adresse MAC mémorisée sur le port, puis faire shutdown et no shutdown.'],
  ['SW-B1 est éteint depuis une coupure de courant : plus aucun poste n’a de liaison.', 'Rétablir l’alimentation de SW-B1.']] });
D('dhcp_svc_bdx dhcp_unauth_bdx', { near: 'dhcp_svc_bdx dhcp_unauth_bdx c_roas', d: [
  ['L’étendue DHCP de Bordeaux est désactivée depuis l’intervention sur le serveur.', 'Activer l’étendue de Bordeaux dans la console DHCP de SRV-DC2.'],
  ['L’étendue de Bordeaux est épuisée : le serveur n’a plus d’adresse à distribuer.', 'Agrandir la plage de l’étendue de Bordeaux, puis renouveler le bail du poste.'],
  [null, 'Saisir une adresse fixe sur le poste de Bordeaux.']] });
D('dns_svc_bdx', { d: [
  ['La règle DNS entrante (UDP 53) a été désactivée dans le pare-feu de SRV-DC2.', 'Réactiver la règle DNS entrante dans le pare-feu de SRV-DC2.'],
  ['L’étendue DHCP de Bordeaux distribue l’adresse d’un serveur DNS qui n’existe pas.', 'Corriger l’option 006 de l’étendue de Bordeaux, puis renouveler le bail du poste.'],
  ['Le redirecteur DNS de SRV-DC2 pointe vers un serveur qui ne répond pas.', 'Remplacer le redirecteur de SRV-DC2 par une adresse qui répond (8.8.8.8).'],
  [null, 'Mettre 8.8.8.8 comme serveur DNS sur le poste de Bordeaux.']] });
D('phys_eth_rv', { d: [
  ['La carte réseau de PC-RV1 a été désactivée dans « Connexions réseau ».', 'Réactiver la carte de PC-RV1 dans ncpa.cpl.'],
  ['Le port de SW-RVA où est branché PC-RV1 a été éteint pendant la maquette.', 'Rallumer le port de PC-RV1 sur SW-RVA avec no shutdown.'],
  ['Le câble de PC-RV1 a été rebranché sur un port d’une autre maquette.', 'Remettre le câble de PC-RV1 sur son port d’origine de SW-RVA.'],
  ['PC-RV1 a gardé l’adresse fixe utilisée pendant la maquette.', 'Repasser la carte de PC-RV1 sur son adresse d’origine.']] });
D('ipv4_gw_rv', { d: [
  ['Le masque saisi sur PC-RV1 est faux : le poste croit que tous les réseaux du labo sont locaux.', 'Corriger le masque de PC-RV1 (255.255.255.0).'],
  ['Le serveur DNS saisi sur PC-RV1 n’existe pas : aucun nom n’est traduit.', 'Corriger le serveur DNS de PC-RV1 (172.16.3.10).'],
  ['L’ACL 100 de R-RV1 bloque maintenant tout le trafic du réseau A.', 'Remettre les autorisations manquantes dans l’ACL 100 de R-RV1.'],
  ['R-RV1 n’a plus de route vers le réseau du serveur.', 'Rallumer l’interface du réseau du serveur sur R-RV1.']] });
D('ipv4_dns_rv', { d: [
  ['L’enregistrement www a été supprimé de la zone ramonville.lan.', 'Recréer l’enregistrement www dans la zone ramonville.lan.'],
  ['L’ACL 100 de R-RV1 bloque les demandes DNS du réseau A.', 'Ajouter dans l’ACL 100 une ligne qui autorise le DNS vers 172.16.3.10.'],
  ['Une ancienne ligne du fichier hosts de PC-RV1 donne une mauvaise adresse pour www.ramonville.lan.', 'Supprimer la ligne www.ramonville.lan du fichier hosts de PC-RV1.'],
  ['Le service DNS de SRV-RV est arrêté.', 'Redémarrer le service DNS de SRV-RV.']] });

/* ---------------------------------------------------------------- tickets à plusieurs causes
   La fiche demande la cause ; une fausse réponse cumule aussi plusieurs causes, sinon la bonne se repère à sa forme. */
D('multi_share', { d: [
  ['Deux causes cumulées : le service Serveur de SRV-FIC est arrêté, et la règle SMB du pare-feu est désactivée.', 'Redémarrer le service Serveur et réactiver la règle SMB du pare-feu de SRV-FIC.'],
  ['Deux causes cumulées : l’héritage NTFS est coupé sur le dossier, et une entrée de refus vise le groupe du service.', 'Réactiver l’héritage NTFS du dossier et supprimer l’entrée de refus.'],
  ['Deux causes cumulées : le compte de l’utilisateur a expiré, et le partage a changé de nom.', 'Repousser l’expiration du compte et rendre au partage son ancien nom.']] });
D('multi_site_bdx', { d: [
  ['Deux causes cumulées : la clé partagée de la phase 1 est différente des deux côtés, et la route par défaut de R-B1 est absente.', 'Saisir la même clé partagée sur les deux pare-feu et recréer la route par défaut de R-B1.'],
  ['Deux causes cumulées : le groupe PFS de la phase 2 est différent des deux côtés, et le pare-feu Windows de SRV-FIC refuse Bordeaux.', 'Aligner le groupe PFS des deux pare-feu et autoriser Bordeaux dans le pare-feu de SRV-FIC.'],
  ['Deux causes cumulées : l’adresse de la passerelle distante est fausse en phase 1, et la zone toulouse.local n’est plus transmise au DNS de Bordeaux.', 'Corriger la passerelle distante en phase 1 et recréer le redirecteur DNS vers Toulouse.']] });
D('multi_vitrine', { d: [
  ['Trois causes cumulées : nginx est arrêté, la règle DMZ « web sortant » est désactivée, et la passerelle de SRV-WEB est fausse.', 'Redémarrer nginx, réactiver la règle DMZ et remettre la passerelle 10.10.50.1 sur SRV-WEB.'],
  ['Trois causes cumulées : la redirection vise le port 80 au lieu du port 443, le certificat porte un autre nom, et le dossier du site n’est plus lisible par nginx.', 'Corriger le port de la redirection, installer le bon certificat et rendre le dossier lisible par www-data.'],
  ['Trois causes cumulées : le nom public pointe vers une ancienne adresse, nginx écoute sur le port 4443, et la page d’accueil a été supprimée.', 'Corriger le nom public, remettre nginx sur le port 443 et restaurer la page d’accueil.']] });
D('multi_postes_rh', { d: [
  ['Deux causes cumulées : le service Serveur DNS de SRV-DC1 est arrêté, et le poste a perdu sa relation d’approbation avec le domaine.', 'Redémarrer le service Serveur DNS et réparer le canal sécurisé du poste.'],
  ['Deux causes cumulées : l’option 003 de l’étendue distribue une mauvaise passerelle, et l’enregistrement de srv-fic a été supprimé du DNS.', 'Corriger l’option 003 de l’étendue et recréer l’enregistrement A de srv-fic.'],
  ['Deux causes cumulées : le service Netlogon de SRV-DC1 est arrêté, et l’horloge du poste a pris du retard.', 'Redémarrer Netlogon sur SRV-DC1 et resynchroniser l’heure du poste.']] });
D('multi_intranet', { d: [
  ['Deux causes cumulées : le service Apache a été désactivé au démarrage, et le nom intranet.toulouse.local pointe vers une ancienne adresse.', 'Activer Apache au démarrage et corriger l’enregistrement DNS de l’intranet.'],
  ['Deux causes cumulées : le site intranet n’est plus activé, et ses fichiers ne sont plus lisibles par www-data.', 'Réactiver le site avec a2ensite et rendre ses fichiers lisibles par www-data.'],
  ['Deux causes cumulées : la partition /var est pleine, et Apache écoute sur le port 8080.', 'Libérer de la place dans /var et remettre Apache sur le port 80.']] });

/* ---------------------------------------------------------------- chapitre 12 : deux contrôleurs de domaine */
D('dc_journal', { near: '#maint #stage #presta', d: [
  ['L’audit de la gestion des comptes est désactivé sur SRV-DC1 : la réinitialisation n’y a laissé aucune trace.', 'Réactiver l’audit de la gestion des comptes sur SRV-DC1 (auditpol), puis refaire l’essai.'],
  ['Le journal Sécurité de SRV-DC1 a été effacé après la réinitialisation, pour masquer son auteur.', 'Chercher l’événement 1102 sur SRV-DC1 et restaurer la dernière copie du journal.']] });
D('dc_option006', { d: [
  ['SRV-DC3 n’est pas catalogue global : il ne peut pas ouvrir de session quand SRV-DC1 est arrêté.', 'Cocher « Catalogue global » dans les paramètres NTDS de SRV-DC3.'],
  ['SRV-DC3 n’a pas inscrit ses enregistrements SRV dans le DNS : les postes ne savent pas qu’il existe.', 'Redémarrer le service Netlogon de SRV-DC3 pour inscrire ses enregistrements SRV.'],
  ['Le rôle d’émulateur PDC est resté sur SRV-DC1 : sans lui, aucune session ne peut s’ouvrir.', 'Transférer le rôle d’émulateur PDC sur SRV-DC3.'],
  ['Les postes gardent en mémoire le nom de SRV-DC1 et n’essaient jamais un autre contrôleur.', 'Vider le cache DNS des postes et redémarrer leur service Netlogon.']] });
D('dc_parefeu', { d: [['PC-01 a ouvert la session avec les identifiants gardés en cache, sans interroger de contrôleur.', 'Interdire par GPO la conservation des identifiants en cache sur les postes.']] });
D('dc_sens_unique', { d: [['Le mot de passe du nouveau compte ne respecte pas la stratégie du domaine : SRV-DC1 le refuse.', 'Choisir pour ce compte un mot de passe plus long et plus complexe.']] });
D('dc_parefeu dc_sens_unique', { near: 'dc_parefeu dc_sens_unique', d: [
  ['L’horloge de SRV-DC3 a trop d’écart avec celle de SRV-DC1 : la réplication est refusée.', 'Resynchroniser l’heure de SRV-DC3 sur SRV-DC1 (w32tm /resync).'],
  ['Le lien de réplication entre les deux contrôleurs ne passe qu’une fois par jour : il suffit d’attendre.', 'Réduire l’intervalle de réplication du lien de sites à 15 minutes.'],
  [null, 'Refaire la modification à la main sur chacun des deux contrôleurs.']] });
D('dc_dns_public', { near: 'dc_heure', d: [
  ['Une règle de pare-feu de SRV-DC1 bloque la réplication : SRV-DC3 ne reçoit plus les changements.', 'Réactiver la règle « Services de domaine Active Directory » dans le pare-feu de SRV-DC1.'],
  ['PC-02 garde l’ancien mot de passe dans ses identifiants en cache.', 'Effacer les identifiants enregistrés sur PC-02, puis rouvrir la session.'],
  ['La réplication entrante a été désactivée sur SRV-DC3 pendant une maintenance.', 'Retirer l’option DISABLE_INBOUND_REPL de SRV-DC3 avec repadmin /options.'],
  [null, 'Réinitialiser le mot de passe une seconde fois, directement sur SRV-DC3.']] });
D('dc_heure', { near: 'dc_dns_public', d: [
  ['Le service de temps de PC-02 est arrêté : l’horloge du poste a pris de l’écart.', 'Redémarrer le service de temps de PC-02, puis lancer w32tm /resync.'],
  ['PC-02 a perdu sa relation d’approbation avec le domaine.', 'Réparer le canal sécurisé de PC-02 (Test-ComputerSecureChannel -Repair).'],
  ['L’émulateur PDC, SRV-DC1, se synchronise sur une source de temps fausse : tout le domaine est décalé.', 'Corriger la source de temps de SRV-DC1 (w32tm /config /manualpeerlist:…).'],
  [null, 'Augmenter par GPO l’écart d’horloge toléré par Kerberos.']] });

/* ---------------------------------------------------------------- chapitre 13 : moindre privilège */
D('priv_join_n2', { d: [
  ['Le technicien a déjà joint dix postes : il a atteint son quota personnel de comptes ordinateur.', 'Supprimer les anciens comptes ordinateur créés par ce technicien.'],
  ['Le technicien a été retiré de GG_IT_Support_2 pendant la reprise de la délégation.', 'Remettre le technicien dans GG_IT_Support_2, puis rouvrir sa session.'],
  ['Une entrée de refus empêche GG_IT_Support_2 de créer des objets dans PROVISIONNING.', 'Supprimer l’entrée de refus posée sur l’OU PROVISIONNING.'],
  [null, 'Remettre ms-DS-MachineAccountQuota à 10 sur le domaine.']] });
D('priv_quota_n1', { d: [
  ['Le groupe du support 1 a reçu le droit de créer des ordinateurs sur l’OU PROVISIONNING.', 'Retirer au support 1 la délégation posée sur l’OU PROVISIONNING.'],
  ['Sarah Roux a été ajoutée par erreur au groupe GG_IT_Support_2.', 'Retirer Sarah Roux de GG_IT_Support_2, puis fermer sa session.'],
  ['Sarah Roux est membre des Opérateurs de compte, qui peuvent créer des ordinateurs partout.', 'Retirer Sarah Roux du groupe Opérateurs de compte.'],
  [null, 'Supprimer le compte PC-TEST-N1 et rappeler la règle au support 1.']] });
D('priv_pso_dl', { d: [
  ['La précédence de PSO-Admins est plus grande que celle d’une autre PSO : c’est l’autre qui s’applique.', 'Donner à PSO-Admins la plus petite précédence du domaine.'],
  ['adm-tssr a été retiré de GG_IT_Admin pendant la réorganisation : la PSO ne le concerne plus.', 'Remettre adm-tssr dans GG_IT_Admin, puis contrôler la PSO appliquée.'],
  ['La longueur minimale de PSO-Admins a été ramenée à 8 caractères pendant la réorganisation.', 'Remettre la longueur minimale de PSO-Admins à sa valeur d’origine.'],
  [null, 'Porter la longueur minimale de la Default Domain Policy au niveau de la PSO des admins.']] });
D('priv_pso_prec', { d: [
  ['PSO-Services n’est plus rattachée à aucun groupe : le compte retombe sur la stratégie du domaine.', 'Rattacher PSO-Services au groupe des comptes de service.'],
  ['L’âge maximal de PSO-Services a été ramené à 90 jours avec celui des administrateurs.', 'Remettre l’âge maximal d’origine dans PSO-Services.'],
  ['Une PSO appliquée directement au compte svc-sauvegarde l’emporte sur celles de ses groupes.', 'Retirer la PSO posée directement sur le compte svc-sauvegarde.'],
  [null, 'Cocher « Le mot de passe n’expire jamais » sur le compte svc-sauvegarde.']] });

/* ---------------------------------------------------------------- chapitre 14 : LAPS et gMSA */
D('laps_admin_desactive', { d: [
  ['Le mot de passe a changé sur le poste, mais l’annuaire garde l’ancien : la sauvegarde a échoué.', 'Forcer une nouvelle rotation avec Reset-LapsPassword sur chaque poste.'],
  ['LAPS gère un autre compte local que « Administrateur » : le mot de passe lu n’est pas le sien.', 'Vider le nom du compte géré dans GPO_LAPS pour revenir au compte Administrateur intégré.'],
  ['Le compte Administrateur local est verrouillé après plusieurs essais.', 'Attendre la fin du verrouillage, puis relever le seuil de verrouillage local.'],
  ['Une GPO interdit au compte Administrateur l’ouverture de session locale.', 'Retirer Administrateur de « Interdire l’ouverture d’une session locale ».']] });
D('laps_sauvegarde laps_droit_ecriture laps_nom_isole', { near: 'laps_sauvegarde laps_nom_isole', d: [
  ['Le lien de GPO_LAPS sur l’OU des postes a été désactivé : plus aucun réglage n’est reçu.', 'Réactiver le lien de GPO_LAPS sur l’OU des postes, puis gpupdate /force.'],
  ['Les attributs ms-LAPS manquent dans le schéma : les postes n’ont nulle part où écrire.', 'Étendre le schéma avec Update-LapsADSchema, puis relancer gpupdate /force.'],
  ['Le niveau fonctionnel du domaine est trop bas : le mot de passe ne peut pas être chiffré.', 'Relever le niveau fonctionnel du domaine à Windows Server 2016.']] });
D('laps_sauvegarde laps_nom_isole', { near: 'laps_droit_ecriture' });
D('laps_dechiffreur laps_ancien laps_schema', { near: 'laps_dechiffreur laps_ancien laps_schema' });
D('laps_dechiffreur', { d: [
  ['Le groupe GG_LAPS_Lecteurs n’a pas le droit de lecture sur l’OU Postes : l’attribut lui est caché.', 'Donner la lecture à GG_LAPS_Lecteurs avec Set-LapsADReadPasswordPermission.'],
  ['La session du technicien est plus ancienne que son ajout à GG_LAPS_Lecteurs.', 'Fermer et rouvrir la session du technicien.'],
  ['Le nom du groupe est écrit sans domaine dans GPO_LAPS : le poste le rejette.', 'Écrire TOULOUSE\\GG_LAPS_Lecteurs dans GPO_LAPS, puis gpupdate /force.'],
  [null, 'Désactiver le chiffrement des mots de passe dans GPO_LAPS.']] });
D('laps_schema', { d: [
  ['Le script a été lancé dans une console sans élévation : la mise à jour du schéma a été refusée.', 'Relancer le script dans une console ouverte en administrateur.'],
  ['Le maître de schéma n’est pas joignable : Update-LapsADSchema ne trouve pas à qui parler.', 'Remettre en service le contrôleur qui porte le rôle de maître de schéma.'],
  ['Le schéma a bien été étendu, mais les postes n’ont pas reçu GPO_LAPS.', 'Lier GPO_LAPS à l’OU Postes, puis gpupdate /force sur chaque poste.'],
  [null, 'Laisser le compte du script en permanence dans Administrateurs du schéma.']] });
D('laps_ancien', { d: [
  ['Le chiffrement des mots de passe est désactivé dans GPO_LAPS : Windows LAPS écrit en clair.', 'Activer le chiffrement des mots de passe dans GPO_LAPS, puis gpupdate /force.'],
  ['Le niveau fonctionnel du domaine est trop bas pour le chiffrement : LAPS enregistre en clair.', 'Relever le niveau fonctionnel du domaine à Windows Server 2016.'],
  ['Les postes réinstallés ne sont pas à jour : leur Windows ne contient pas encore Windows LAPS.', 'Installer les mises à jour cumulatives sur PC-01 et PC-02.'],
  [null, 'Vider l’attribut ms-Mcs-AdmPwd des deux postes dans l’annuaire.']] });
D('gmsa_cle_kds', { d: [
  ['Le niveau fonctionnel du domaine est trop bas pour les comptes de service gérés de groupe.', 'Relever le niveau fonctionnel du domaine à Windows Server 2012 ou plus.'],
  ['Le service de distribution de clés Microsoft (KdsSvc) est arrêté sur SRV-DC1.', 'Démarrer le service KdsSvc sur SRV-DC1, puis relancer New-ADServiceAccount.'],
  ['Le groupe GG_Serveurs_Sauvegarde est vide : aucun serveur ne peut demander la clé.', 'Ajouter SRV-FIC à GG_Serveurs_Sauvegarde, puis relancer la commande.'],
  ['La clé racine a été créée sur un autre contrôleur et n’est pas encore répliquée.', 'Lancer repadmin /syncall sur SRV-DC1, puis relancer la commande.']] });
D('gmsa_principal gmsa_jeton', { near: 'gmsa_principal gmsa_jeton', d: [
  ['Le compte gMSA-BACKUP$ a été désactivé dans l’annuaire.', 'Réactiver le compte avec Enable-ADAccount, puis relancer la tâche.'],
  ['Le gMSA n’a pas été installé sur SRV-FIC : Install-ADServiceAccount n’a jamais été lancé.', 'Lancer Install-ADServiceAccount gMSA-BACKUP sur SRV-FIC.'],
  ['Le mot de passe du gMSA a expiré : il faut le renouveler à la main.', 'Réinitialiser le mot de passe du gMSA avec Reset-ADServiceAccountPassword.'],
  ['L’horloge de SRV-FIC a trop d’écart avec le contrôleur : Kerberos refuse sa demande.', 'Resynchroniser l’heure de SRV-FIC (w32tm /resync).']] });
D('gmsa_journal_mir', { d: [
  ['Le gMSA n’a pas le droit d’écrire dans le dossier de sauvegarde : une partie des fichiers est refusée.', 'Donner « Modification » au gMSA sur le dossier de sauvegarde.'],
  ['Des fichiers sont ouverts par les utilisateurs pendant la nuit : robocopy ne peut pas les copier.', 'Fermer les fichiers ouverts sur SRV-FIC avant l’heure de la sauvegarde.'],
  ['Le disque de sauvegarde est plein : la fin de la copie échoue chaque nuit.', 'Supprimer les plus anciennes sauvegardes de E: pour libérer de la place.'],
  [null, 'Terminer le script par exit 0 pour que la tâche soit toujours en succès.']] });
D('gmsa_script_ouvert', { d: [
  ['Les utilisateurs du domaine sont membres du groupe Administrateurs local de SRV-FIC.', 'Retirer les Utilisateurs du domaine des Administrateurs locaux de SRV-FIC.'],
  ['Le dossier C:\\Scripts est partagé sur le réseau avec un contrôle total pour Tout le monde.', 'Supprimer le partage du dossier C:\\Scripts.'],
  ['Le fichier backup.ps1 appartient à un utilisateur ordinaire, qui peut en changer les droits.', 'Rendre la propriété de backup.ps1 au groupe Administrateurs.'],
  [null, 'Masquer le dossier C:\\Scripts et passer backup.ps1 en lecture seule.']] });
D('gmsa_admin_domaine', { d: [
  ['Le gMSA a été ajouté aux Admins du domaine parce qu’il doit lire son mot de passe dans l’annuaire.', 'Garder le gMSA dans les Admins du domaine, mais lui interdire l’ouverture de session interactive.'],
  ['Le gMSA a hérité de ces droits par le groupe GG_Serveurs_Sauvegarde, membre des Admins du domaine.', 'Retirer GG_Serveurs_Sauvegarde des Admins du domaine.'],
  ['Le script copie vers un partage administratif (E$) : il lui faut un compte administrateur.', 'Remplacer le partage administratif par un partage normal réservé au gMSA.'],
  [null, 'Remplacer le gMSA par un compte de service classique, avec un mot de passe long.']] });

/* ---------------------------------------------------------------- chapitre 15 : audit et journaux */
D('audit_journal_ecrase', { d: [
  ['Le journal Sécurité a été effacé il y a une demi-heure par un administrateur.', 'Chercher l’événement 1102 et retirer à ce compte le droit de gérer le journal.'],
  ['L’audit des comptes n’est actif que depuis une demi-heure sur SRV-DC1.', 'Lancer gpupdate /force sur SRV-DC1, puis contrôler avec auditpol.'],
  ['L’affichage du journal est limité par un filtre sur la dernière heure.', 'Effacer le filtre du journal Sécurité dans l’Observateur d’événements.'],
  [null, 'Réduire l’audit aux seuls échecs pour écrire moins d’événements.']] });
D('audit_sans_verrouillage', { d: [
  ['Le compte svc-backup est membre des Admins du domaine : ces comptes ne se verrouillent jamais.', 'Retirer svc-backup des Admins du domaine.'],
  ['L’audit du verrouillage des comptes est désactivé : l’événement 4740 a lieu, mais n’est pas écrit.', 'Activer l’audit « Gestion des comptes d’utilisateur » en Succès sur SRV-DC1.'],
  ['Les essais ont été répartis sur les deux contrôleurs, qui comptent chacun de leur côté.', 'Forcer la réplication des échecs entre les contrôleurs avec repadmin /syncall.'],
  [null, 'Changer le mot de passe de svc-backup et désactiver le compte la nuit.']] });
D('audit_wef_injoignable', { near: '#adresse #service #pare-feu audit_wef_muet audit_wef_source' });
D('audit_filtre_etroit audit_wef_muet audit_wef_source', { near: 'audit_filtre_etroit audit_wef_muet audit_wef_source', d: [
  ['L’abonnement est désactivé sur SRV-FIC depuis la dernière modification.', 'Réactiver l’abonnement WEF-DC-Securite dans l’Observateur d’événements de SRV-FIC.'],
  ['Le journal Événements transférés est plein : le collecteur refuse les nouveaux événements.', 'Augmenter la taille du journal Événements transférés sur SRV-FIC.'],
  ['Le service WinRM de SRV-DC1 est arrêté : le contrôleur n’envoie plus rien.', 'Démarrer le service WinRM sur SRV-DC1 et le passer en automatique.']] });
D('audit_gpo_ecrasee audit_avance_ignore', { near: 'audit_gpo_ecrasee audit_avance_ignore', d: [
  ['Le lien de la Default Domain Controllers Policy est désactivé : ses réglages d’audit ne sont plus appliqués.', 'Réactiver le lien de la Default Domain Controllers Policy, puis gpupdate /force.'],
  ['Les réglages d’audit ont été effacés à la main sur SRV-DC1 avec auditpol /clear.', 'Relancer gpupdate /force sur SRV-DC1 pour réappliquer l’audit de la GPO.'],
  ['SRV-DC1 a été déplacé hors de l’OU Domain Controllers : la GPO ne le concerne plus.', 'Remettre SRV-DC1 dans l’OU Domain Controllers.'],
  [null, 'Régler l’audit à la main sur SRV-DC1 avec auditpol /set.']] });
D('audit_effacement', { d: [
  ['Le journal a été vidé automatiquement : sa taille maximale était atteinte et Windows l’a archivé puis remis à zéro.', 'Augmenter la taille maximale du journal Sécurité dans la Default Domain Controllers Policy.'],
  ['Un compte de service compromis, svc-backup, a servi à vider le journal après avoir copié la base de l’annuaire.', 'Changer le mot de passe de svc-backup, puis réinitialiser deux fois celui de krbtgt.'],
  ['Un administrateur a nettoyé le journal depuis sa session, sans savoir que la règle l’interdit.', 'Retirer aux administrateurs le droit de gérer le journal d’audit et de sécurité.'],
  [null, 'Restaurer SRV-DC1 depuis la sauvegarde de la veille pour retrouver le journal.']] });

/* ---------------------------------------------------------------- chapitre 16 : déployer les postes (WDS) */
D('wds_relais_remplace', { d: [
  ['L’étendue du VLAN 20 est épuisée depuis l’arrivée des postes neufs : PC-01 n’obtient plus d’adresse.', 'Agrandir la plage de l’étendue 10.10.20.0, puis renouveler le bail de PC-01.'],
  ['SRV-WDS distribue maintenant ses propres adresses et répond avant SRV-DC1.', 'Désactiver le service DHCP sur SRV-WDS.'],
  ['Le port de PC-01 a été passé dans le VLAN des postes neufs hier soir.', 'Remettre le port de PC-01 dans le VLAN 20.'],
  ['Le service Serveur DHCP de SRV-DC1 est arrêté depuis hier soir.', 'Démarrer le service Serveur DHCP sur SRV-DC1, puis renouveler le bail.'],
  [null, 'Saisir une adresse fixe sur PC-01.']] });
/* un déploiement échoue à une étape précise : le sosie doit casser la même étape, pas seulement « le poste n'est pas installé » */
D('wds_relais wds_repond wds_option60', { near: 'wds_relais wds_repond wds_option60 #aucun #service #connus', d: [
  ['Le port de PC-NEUF n’est pas dans le VLAN 20 : sa demande de démarrage part dans un autre réseau.', 'Remettre le port de PC-NEUF dans le VLAN 20 sur le commutateur.'],
  ['L’étendue DHCP du VLAN 20 est épuisée : les postes neufs n’ont plus d’adresse pour démarrer.', 'Agrandir la plage de l’étendue 10.10.20.0 sur SRV-DC1.'],
  ['Le pare-feu de SRV-WDS bloque les ports du démarrage réseau (UDP 67, 69 et 4011).', 'Réactiver les règles « Services de déploiement Windows » dans le pare-feu de SRV-WDS.']] });
D('wds_win11', { d: [
  ['Le poste n’a pas les composants exigés par Windows 11 (TPM 2.0, Secure Boot) : l’installation s’arrête.', 'Activer TPM et Secure Boot dans les réglages UEFI de PC-NEUF.'],
  ['L’image d’installation est abîmée depuis sa mise à jour : WDS ne peut plus l’envoyer aux postes.', 'Importer de nouveau l’image d’installation à partir de l’ISO.'],
  ['Le compte du technicien n’a pas le droit de lire l’image de démarrage.', 'Donner la lecture à GG_Deploiement sur le dossier des images de démarrage.'],
  [null, 'Installer les postes un par un avec une clé USB.']] });
D('wds_pilote', { d: [
  ['L’étendue DHCP du VLAN 20 est épuisée : le poste neuf n’obtient plus d’adresse.', 'Agrandir la plage de l’étendue 10.10.20.0 sur SRV-DC1.'],
  ['La prise du nouveau lot est dans un autre VLAN : les demandes DHCP n’arrivent pas à SRV-DC1.', 'Remettre la prise de PC-NEUF dans le VLAN 20 sur le commutateur.'],
  ['Le port de SW-T2 ne sait pas négocier 2,5 Gbit/s avec la nouvelle carte.', 'Forcer le port du commutateur à 1 Gbit/s et en duplex intégral.'],
  [null, 'Réinstaller le pilote dans l’image d’installation, sans toucher à l’image de démarrage.']] });
D('wds_droits', { d: [
  ['L’image Windows 10 a été désactivée dans la console WDS la semaine dernière.', 'Réactiver l’image dans la console WDS (clic droit, Activer).'],
  ['Le compte dep-mercier a été retiré du groupe GG_Deploiement.', 'Remettre dep-mercier dans GG_Deploiement, puis relancer le déploiement.'],
  ['Un filtre par matériel a été posé sur l’image : elle n’est proposée qu’à certains modèles de poste.', 'Retirer le filtre posé sur l’image dans la console WDS.'],
  [null, 'Ajouter GG_Deploiement au groupe Administrateurs de SRV-WDS.']] });
D('wds_jonction', { near: '#credentials! #joindomain!', d: [
  ['Le compte du technicien n’a pas le droit de joindre des postes au domaine.', 'Déléguer à GG_Deploiement la création d’ordinateurs dans l’OU des postes.'],
  ['PC-NEUF n’a pas de serveur DNS au moment de la jonction : il ne trouve pas le contrôleur.', 'Corriger l’option 006 de l’étendue DHCP du VLAN 20.'],
  ['Le nom PC-NEUF existe déjà dans l’annuaire et bloque la jonction.', 'Supprimer l’ancien compte ordinateur PC-NEUF, puis relancer le déploiement.'],
  [null, 'Joindre chaque poste au domaine à la main après l’installation.']] });
D('wds_catalogue', { d: [
  ['Le fichier .wim a été abîmé pendant la copie : sa taille ne correspond plus à celle de l’original.', 'Recopier le fichier .wim avec robocopy, puis comparer les deux tailles.'],
  ['L’image est une version 32 bits : cette version de WSIM ne sait ouvrir que les images 64 bits.', 'Installer la version 32 bits de WSIM sur le poste de préparation.'],
  ['Le fichier est encore ouvert par le service WDS : WSIM ne peut pas le lire.', 'Arrêter le service WDS pendant l’ouverture de l’image dans WSIM.'],
  ['Le compte utilisé n’a pas le droit de lire le dossier D:\\WSIM.', 'Donner « Modification » au compte sur le dossier D:\\WSIM.']] });
D('wds_unattend_lisible', { near: 'wds_mains_libres', d: [
  ['Le partage REMINST autorise les Utilisateurs authentifiés : c’est ce droit de lecture qui crée la fuite.', 'Retirer les Utilisateurs authentifiés des autorisations du partage REMINST.'],
  ['Les droits NTFS du dossier de l’image ont été ouverts à Tout le monde pendant un dépannage.', 'Remettre les droits NTFS d’origine sur le dossier de l’image.'],
  ['Le mot de passe est chiffré, mais avec la clé publique de Windows : il se déchiffre sans effort.', 'Chiffrer à nouveau le mot de passe avec l’Assistant Gestion d’installation.'],
  [null, 'Remplacer adm-deploy par un autre compte administrateur dans le même fichier.']] });
D('wds_mains_libres', { near: 'wds_unattend_lisible', d: [
  ['Les mises à jour d’avril ne sont pas installées sur SRV-WDS : la faille est toujours ouverte.', 'Installer les mises à jour cumulatives d’avril 2026 sur SRV-WDS.'],
  ['WDS répond à tous les postes, connus ou non : un inconnu peut lancer une installation.', 'Régler WDS pour ne répondre qu’aux postes connus.'],
  ['Le partage REMINST est lisible par les utilisateurs du domaine.', 'Retirer les Utilisateurs authentifiés des autorisations du partage REMINST.'],
  [null, 'Signaler un faux positif au responsable du scanner : le serveur est à jour.']] });

/* ---------------------------------------------------------------- chapitre 17 : incidents de sécurité */
D('sec_partage_e', { d: [
  ['Le partage administratif E$ a été ouvert aux utilisateurs du domaine.', 'Désactiver les partages administratifs de SRV-FIC (AutoShareServer à 0).'],
  ['Le dossier Sauvegardes a été déplacé dans le partage Commun, que tout le monde peut lire.', 'Remettre le dossier Sauvegardes à la racine du disque E:.'],
  ['L’utilisateur a été ajouté par erreur au groupe Opérateurs de sauvegarde de SRV-FIC.', 'Retirer l’utilisateur du groupe Opérateurs de sauvegarde.'],
  [null, 'Renommer le partage en « E$ » pour qu’il ne s’affiche plus dans l’explorateur.']] });
D('sec_spouleur', { d: [
  ['Le Spouleur a été redémarré à la main par un technicien pour installer une imprimante.', 'Arrêter le service avec net stop spooler sur SRV-DC1.'],
  ['La GPO qui coupe le Spouleur est écrasée par la Default Domain Controllers Policy.', 'Passer le lien de la GPO en mode « Appliqué » sur l’OU Serveurs.'],
  ['PingCastle affiche un ancien rapport : le service est déjà arrêté.', 'Relancer l’analyse PingCastle et supprimer l’ancien rapport.'],
  ['Le filtrage de sécurité de la GPO exclut les contrôleurs de domaine.', 'Ajouter « Contrôleurs de domaine » au filtrage de sécurité, sans changer le lien.']] });
D('sec_type7', { d: [
  ['Le mot de passe du compte support est trop court : le chiffrement de type 7 se casse par essais successifs.', 'Choisir un mot de passe de 20 caractères avec la même commande username … password.'],
  ['La commande service password-encryption manque sur SW-T3 : les mots de passe sont mal protégés.', 'Ajouter service password-encryption dans la configuration de SW-T3.'],
  ['Le compte support a le privilège 15 : c’est ce niveau qui rend son mot de passe lisible.', 'Ramener le compte support au privilège 1.'],
  [null, 'Demander au forum de supprimer le message et garder la configuration actuelle.']] });
D('sec_ssh_expose', { d: [
  ['La règle Snort qui bloque les essais SSH est désactivée : les attaquants ne sont plus arrêtés.', 'Réactiver la règle SSH de Snort sur le WAN.'],
  ['Le compte root est autorisé en SSH sur SRV-WEB : c’est lui que visent les attaquants.', 'Mettre PermitRootLogin à no dans sshd_config, puis recharger le service.'],
  ['SRV-WEB est déjà compromis : les essais partent d’un programme installé sur le serveur.', 'Réinstaller SRV-WEB à partir de la dernière sauvegarde saine.'],
  [null, 'Changer le port de SSH pour le 2222 sur SRV-WEB et dans la redirection de pfSense.'],
  [null, 'Bloquer une par une dans pfSense les adresses vues dans le journal.']] });
D('sec_snooping_casse', { near: '#option82 #approuvé', d: [
  ['Le port de PC-01 est passé en err-disabled : il a envoyé trop de demandes DHCP.', 'Réinitialiser le port de PC-01 (shutdown, puis no shutdown).'],
  ['Le relais DHCP a été retiré de l’interface VLAN 20 de SW-T1.', 'Remettre ip helper-address 10.10.10.10 sur l’interface VLAN 20 de SW-T1.'],
  [null, 'Désactiver DHCP snooping sur SW-T2 (no ip dhcp snooping).']] });
D('sec_dhcp_pirate', { d: [
  ['L’étendue DHCP de SRV-DC1 a été modifiée : elle distribue maintenant des adresses en 192.168.1.x.', 'Remettre l’étendue 10.10.20.0 sur SRV-DC1, puis renouveler les baux.'],
  ['PC-01 et PC-02 ont reçu une adresse fixe en 192.168.1.x pendant un dépannage.', 'Repasser les deux postes en adressage automatique.'],
  ['Le VLAN 20 a été relié par erreur au réseau de l’opérateur : les postes parlent à la box d’accès.', 'Séparer le VLAN 20 du réseau de l’opérateur sur SW-T1.'],
  [null, 'Saisir une adresse fixe en 10.10.20.x sur chaque poste du VLAN 20.']] });
D('sec_dmz_contournee', { d: [
  ['La redirection de port de pfSense vise une ancienne adresse de SRV-WEB.', 'Corriger la redirection du port 443 vers la nouvelle adresse de SRV-WEB.'],
  ['Snort a bloqué l’adresse publique du site après l’intervention du prestataire.', 'Vider la table des hôtes bloqués de Snort sur le WAN.'],
  ['Le nom vitrine.formatech.fr pointe toujours vers l’ancienne adresse publique.', 'Changer l’enregistrement DNS public pour 198.51.100.130.'],
  [null, 'Garder les deux cartes et ajouter une seconde passerelle par défaut sur SRV-WEB.']] });
D('sec_utilman', { d: [
  ['Quelqu’un connaissait le mot de passe Administrateur local du poste et s’en est servi pour créer le compte.', 'Changer le mot de passe Administrateur local de PC-02.'],
  ['Un logiciel malveillant lancé depuis la clé USB dans la session d’un employé a créé le compte.', 'Lancer une analyse antivirus complète de PC-02 et désactiver l’exécution automatique des clés.'],
  ['Le compte a été créé à distance, avec un compte de support du domaine.', 'Changer le mot de passe des comptes de support et fermer l’accès à distance de PC-02.'],
  [null, 'Supprimer le compte Admin et remettre le poste en service.']] });
D('sec_llmnr', { d: [
  ['Une fausse ligne « srv-fich » a été ajoutée dans le DNS du domaine et pointe vers un inconnu.', 'Supprimer l’enregistrement srv-fich de la zone toulouse.local.'],
  ['SRV-FIC a été renommé et demande un nouveau mot de passe à chaque utilisateur.', 'Rendre à SRV-FIC son ancien nom, puis redémarrer le serveur.'],
  ['Le fichier hosts de PC-01 contient une ligne srv-fich ajoutée par un programme.', 'Supprimer la ligne srv-fich du fichier hosts de PC-01.'],
  [null, 'Créer dans le DNS un enregistrement srv-fich vers SRV-FIC et prévenir l’utilisateur.']] });
D('sec_arp', { d: [
  ['Les clés SSH de SRV-LNX ont été recréées pendant une mise à jour : l’empreinte a donc changé.', 'Effacer l’ancienne empreinte de PC-ADM (ssh-keygen -R) et accepter la nouvelle.'],
  ['Une autre machine utilise l’adresse 10.10.10.30 : PC-ADM s’est connecté à elle.', 'Changer l’adresse de la machine en double, puis vider le cache ARP de SW-T1.'],
  ['La zone toulouse.local a été modifiée : le nom srv-lnx mène à une autre machine.', 'Corriger l’enregistrement A de srv-lnx (10.10.10.30).'],
  [null, 'Ajouter une entrée ARP fixe pour la passerelle sur PC-ADM.']] });
D('sec_rancon', { d: [
  ['SRV-FIC est infecté : le rançongiciel tourne sur le serveur et chiffre ses propres disques.', 'Éteindre SRV-FIC, le réinstaller, puis restaurer tous les dossiers.'],
  ['Le compte Administrateur du domaine a été volé : l’attaquant chiffre les dossiers depuis Internet.', 'Changer le mot de passe Administrateur du domaine et couper l’accès VPN.'],
  ['Un script de compression lancé par erreur a renommé tous les fichiers du dossier Compta.', 'Renommer les fichiers en retirant l’extension .verrouille.'],
  [null, 'Restaurer tout de suite les dossiers depuis la sauvegarde, avant de chercher la source.']] });
D('sec_web_persistance', { d: [
  ['La faille du site n’est pas vraiment corrigée : l’intrus revient par le même chemin et recrée le compte.', 'Couper le site, puis demander au développeur une nouvelle correction.'],
  ['Le mot de passe de root est connu de l’intrus, qui se reconnecte en SSH à chaque fois.', 'Changer le mot de passe de root et interdire sa connexion en SSH.'],
  ['Le compte websync est recréé par la synchronisation avec l’annuaire de l’entreprise.', 'Exclure websync de la synchronisation des comptes.'],
  [null, 'Verrouiller le compte websync au lieu de le supprimer, pour qu’il ne soit pas recréé.']] });

/* ---------------------------------------------------------------- bonnes réponses en version courte
   A(panne, clé de variante ou '', cause, correction) : sans entrée, la fiche prend les premières phrases du catalogue.
   Utile quand elles sont bien plus longues que les fausses réponses (la bonne se repère à sa taille), ou quand le catalogue décrit
   toutes les variantes à la fois (« corriger la ligne fautive ») au lieu de celle qui a été jouée. */
A('fw_profile', '', null, 'Redémarrer le service NlaSvc, ou désactiver puis réactiver la carte, pour retrouver le profil Domaine.');
A('ad_dc_svc', '', null, 'Démarrer le service {{s.name}} sur SRV-DC1 et contrôler son démarrage automatique.');
A('ad_trust', '', 'L’approbation entre bordeaux.local et toulouse.local n’est plus valide d’un côté : Toulouse refuse les comptes de Bordeaux.', 'Valider ou recréer l’approbation des deux côtés, avec un administrateur de chaque domaine.');
A('ad_restrict', 'hours', 'Les horaires d’accès du compte ne couvrent plus les heures de travail de l’utilisateur.', 'Autoriser de nouveau ses heures de travail (onglet Compte, Horaires d’accès).');
A('ad_restrict', 'ws', 'Le compte n’est autorisé à ouvrir une session que sur d’autres postes que le sien.', 'Rétablir « Tous les ordinateurs » ou ajouter son poste (onglet Compte, Se connecter à…).');
A('sh_ntfs_deny', '', null, 'Supprimer l’entrée de refus dans la sécurité NTFS du dossier, sans ajouter d’autre autorisation.');
A('gpo_link', 'lien', null, 'Réactiver le lien de la GPO sur l’OU Utilisateurs dans la GPMC, puis rouvrir la session.');
A('gpo_link', 'config', null, 'Réactiver la configuration utilisateur de la GPO dans la GPMC, puis rouvrir la session.');
A('gpo_link', 'delie', null, 'Lier de nouveau la GPO à l’OU Utilisateurs dans la GPMC, puis rouvrir la session.');
A('gpo_ms16072', '', '« Utilisateurs authentifiés » a été retiré de la délégation des GPO : le compte de l’ordinateur ne peut plus les lire, alors que Windows l’exige depuis MS16-072.', null);
A('gpo_sysvol', 'partage', 'Le partage SYSVOL a été supprimé sur le contrôleur : les postes le trouvent, mais n’y lisent plus les stratégies.', 'Rétablir le partage SYSVOL sur le contrôleur, puis relancer gpupdate /force.');
A('gpo_sysvol', 'serveur', 'Le service Serveur est arrêté sur le contrôleur : les postes ne peuvent plus y lire SYSVOL.', 'Démarrer le service Serveur sur le contrôleur, puis relancer gpupdate /force.');
A('gpo_compte', '', 'Le seuil de verrouillage des comptes a été fixé à 1 dans la Default Domain Policy, liée à la racine du domaine.', 'Remettre le seuil à 5 dans la Default Domain Policy, puis déverrouiller les comptes touchés.');
A('web_pool', '', null, 'Démarrer le pool d’applications dans le Gestionnaire IIS, puis chercher pourquoi il s’est arrêté.');
A('web_ntfs', '', null, 'Rendre la lecture à IIS_IUSRS sur le dossier du portail, ou y réactiver l’héritage.');
A('web_cert_cn', '', 'La liaison https du site Portail utilise le certificat de srv-fic : il ne contient pas le nom portail.toulouse.local.', null);
A('c_portsec', '', 'La sécurité de port de Fa0/2 garde l’adresse MAC de l’ancienne carte : la nouvelle provoque une violation et le port se ferme.', 'Effacer l’ancienne adresse MAC mémorisée, puis réinitialiser le port (shutdown, no shutdown).');
A('c_portsec_imp', '', 'La sécurité de port de Fa0/5 garde l’adresse MAC de l’ancienne imprimante : la nouvelle carte provoque une violation et le port se ferme.', 'Effacer l’ancienne adresse MAC mémorisée, puis réinitialiser le port (shutdown, no shutdown).');
A('c_svi', 'shut', null, 'Rallumer l’interface Vlan20 de SW-T1 avec no shutdown.');
A('c_svi', 'ip', null, 'Remettre l’adresse 10.10.20.1/24 sur l’interface Vlan20 de SW-T1.');
A('c_roas', 'encap', 'La sous-interface Gi0/1.20 de R-B1 encapsule en dot1Q 21 au lieu de 20 : la passerelle des postes ne répond plus.', 'Remettre encapsulation dot1Q 20 sur la sous-interface Gi0/1.20 de R-B1.');
A('c_roas', 'parent', 'L’interface physique Gi0/1 de R-B1 est éteinte : toutes ses sous-interfaces tombent avec elle.', 'Rallumer l’interface physique Gi0/1 de R-B1 avec no shutdown.');
A('c_roas', 'trunk', 'Le trunk de SW-B1 vers le routeur n’autorise plus le VLAN 20 : les postes ne joignent plus leur passerelle.', 'Remettre le VLAN 20 dans les VLAN autorisés du trunk de SW-B1 (Fa0/1).');
A('c_nat_side', 'lana', null, 'Remettre ip nat inside sur l’interface Gi0/1 de R-RV1.');
A('c_nat_side', 'wan', null, 'Remettre ip nat outside sur l’interface Gi0/0 de R-RV1.');
A('c_nat_static', '', 'La traduction statique vise 172.16.3.11, alors que le serveur web est en 172.16.3.10.', null);
A('c_acl', 'deny-avant', 'Une ligne « deny tcp … eq 80 » a été placée en tête de l’ACL 100, avant la ligne qui autorise le web.', 'Retirer de l’ACL 100 la ligne deny placée en tête, sans toucher aux autres.');
A('c_acl', 'dns', 'La ligne qui autorise le DNS (udp 53) vers le serveur a disparu de l’ACL 101.', 'Remettre dans l’ACL 101 la ligne qui autorise udp 53 vers le serveur.');
A('c_acl', 'retour', 'La ligne « permit tcp … established » a disparu de l’ACL 102 : les réponses du serveur web sont bloquées.', 'Remettre dans l’ACL 102 la ligne permit tcp … established.');
A('c_ssh', 'rsa', null, 'Depuis la console, recréer les clés avec crypto key generate rsa.');
A('c_ssh', 'transport', null, 'Depuis la console, remettre transport input ssh sur les lignes vty.');
A('c_ssh', 'domain', null, 'Depuis la console, remettre ip domain-name toulouse.local et contrôler les clés RSA.');
A('c_ssh_auth', 'acl', null, 'Depuis la console, corriger l’ACL 10 pour qu’elle autorise PC-ADM (10.10.30.10).');
A('c_ssh_auth', 'user', null, 'Depuis la console, recréer le compte local admin avec username … secret.');
A('c_sw_gw', '', 'SW-T2 n’a plus de passerelle par défaut : il ne sait pas répondre à une machine d’un autre réseau.', null);
A('c_dhcp_router', 'gw', null, 'Corriger la ligne default-router du pool LAN-B (172.16.2.1), puis renouveler le bail.');
A('c_dhcp_router', 'exclu', null, 'Réduire la plage exclue aux adresses réservées, puis renouveler le bail.');
A('c_dhcp_router', 'service', null, 'Réactiver le service DHCP de R-RV1 (service dhcp), puis renouveler le bail.');
A('pf_dmz_alias', '', 'L’alias RFC1918 ne contient plus 10.0.0.0/8 : la règle web sortant de la DMZ ne sait plus exclure le LAN.', 'Remettre 10.0.0.0/8 dans l’alias RFC1918, puis vérifier que la DMZ ne joint plus le LAN.');
A('pf_ipsec_p1', 'psk', null, 'Saisir la même clé partagée dans la phase 1 des deux pare-feu.');
A('pf_ipsec_p1', 'encr', null, 'Remettre le même chiffrement (AES 256) dans la phase 1 des deux pare-feu.');
A('pf_ipsec_p1', 'dh', null, 'Remettre le même groupe Diffie-Hellman (14) dans la phase 1 des deux pare-feu.');
A('pf_ipsec_p1', 'ike', null, 'Remettre la même version d’IKE (v2) dans la phase 1 des deux pare-feu.');
A('pf_ipsec_p1', 'gw', null, 'Corriger l’adresse de la passerelle distante dans la phase 1 (198.51.100.2).');
A('pf_ipsec_p2', 'ts', null, 'Remettre 10.20.0.0/16 comme réseau local de la phase 2 à Bordeaux.');
A('pf_ipsec_p2', 'pfs', null, 'Remettre le même groupe PFS (14) dans la phase 2 des deux pare-feu.');
A('pf_ipsec_p2', 'dis', null, 'Réactiver la phase 2 du tunnel sur le pare-feu de Bordeaux.');
A('vpn_access', 'absente', 'L’onglet OpenVPN de pfSense n’a plus de règle de passage : le trafic des clients VPN est bloqué.', null);
A('vpn_access', 'src', 'La règle de l’onglet OpenVPN n’autorise pas le réseau des clients VPN : leur trafic est bloqué.', null);
A('vpn_routes', '', 'Le serveur OpenVPN ne pousse plus que 10.10.10.0/24 : le poste ne reçoit pas de route vers les VLAN 20 et 30.', null);
A('lx_svc_stopped', '', null, 'Démarrer le service, lire son journal pour savoir pourquoi il était arrêté, et l’activer au démarrage.');
A('lx_ssh_auth_pw', '', 'Le durcissement n’accepte plus que les clés SSH, et le compte tech n’en a déposé aucune sur le serveur.', 'Déployer la clé publique de tech dans son fichier authorized_keys, ou réactiver PasswordAuthentication.');
['home', 'home-g'].forEach(k => A('lx_ssh_keyperm', k, 'Le dossier personnel /home/tssr est ouvert en écriture à d’autres comptes : SSH ignore alors la clé.', 'Remettre les droits 750 sur le dossier personnel /home/tssr.'));
A('lx_ssh_keyperm', 'ssh', 'Le dossier ~/.ssh est ouvert en écriture au groupe : SSH ignore alors la clé.', 'Remettre les droits 700 sur le dossier ~/.ssh.');
A('lx_ssh_keyperm', 'ak', 'Le fichier authorized_keys est ouvert en écriture à tous : SSH ignore alors la clé.', 'Remettre les droits 600 sur le fichier authorized_keys.');
A('lx_ssh_keyperm', 'owner', 'Le fichier authorized_keys appartient au compte tech au lieu de tssr : SSH ignore alors la clé.', 'Rendre le fichier authorized_keys au compte tssr avec chown.');
A('lx_ssh_conf', 'directive', 'Une directive de sshd_config est mal orthographiée (PermitRootLogn) : sshd refuse de démarrer.', 'Corriger la directive PermitRootLogin, tester avec sshd -t, puis redémarrer le service.');
A('lx_ssh_conf', 'port', 'Le numéro de port écrit dans sshd_config est impossible (220000) : sshd refuse de démarrer.', 'Corriger le numéro de port, tester avec sshd -t, puis redémarrer le service.');
A('lx_db_access', 'bind', 'MariaDB n’écoute plus que sur 127.0.0.1 : l’application, installée sur un autre serveur, est refusée.', 'Remettre l’adresse d’écoute de MariaDB (bind-address), puis redémarrer le service.');
A('lx_db_access', 'ufw', 'La règle UFW qui autorise le port 3306 depuis 10.10.10.0/24 a disparu.', 'Recréer la règle UFW : port 3306 depuis 10.10.10.0/24 seulement.');
A('lx_db_access', 'grant', 'Le compte SQL de l’application n’est plus autorisé que depuis 10.10.20.%, alors qu’elle est en 10.10.10.20.', 'Autoriser de nouveau le compte SQL depuis 10.10.10.%, et rien de plus.');
A('lx_cron', 'chmod', 'Le script backup.sh a perdu son bit exécutable : cron ne peut plus le lancer.', 'Rendre le script exécutable (chmod +x), puis le lancer une fois à la main.');
A('lx_cron', 'shebang', 'La première ligne du script désigne un interpréteur qui n’existe pas (#!/bin/bsh).', 'Corriger la première ligne du script (#!/bin/bash), puis le lancer à la main.');
A('lx_cron', 'crlf', 'Le script a des fins de ligne Windows (CRLF) : Linux cherche un interpréteur nommé « bash^M ».', 'Convertir le script en fins de ligne Unix (dos2unix ou sed), puis le lancer à la main.');
A('lx_cron', 'chemin', 'La tâche cron appelle /opt/script/backup.sh, un dossier qui n’existe pas.', 'Corriger le chemin du script dans la tâche cron (/opt/scripts/backup.sh).');
A('lx_cron', 'nom', 'Le fichier de /etc/cron.d a été renommé avec un point : cron ignore ces noms.', 'Rendre au fichier de /etc/cron.d un nom sans point (backup-intranet).');
A('lx_cron', 'perm', 'Le fichier /etc/cron.d/backup-intranet est modifiable par le groupe : cron refuse de le lire.', 'Remettre les droits 644 sur le fichier de /etc/cron.d.');
A('lx_cron', 'cron', 'Le service cron est arrêté : aucune tâche planifiée ne se lance.', 'Démarrer le service cron et l’activer au démarrage du serveur.');
A('lx_script_syntax', 'espaces', null, 'Retirer les espaces autour du signe égal de DEST, puis contrôler avec bash -n.');
A('lx_script_syntax', 'guillemet', null, 'Fermer le guillemet de la ligne gzip, puis contrôler avec bash -n.');
A('lx_script_syntax', 'fi', null, 'Ajouter le « fi » qui ferme le bloc if, puis contrôler avec bash -n.');
A('lx_script_syntax', 'faute', null, 'Corriger l’orthographe de mysqldump, puis lancer le script à la main.');
A('lx_perm', 'mode', 'Le dossier /srv/echanges est passé en 750 : le groupe peut encore lire, mais plus écrire.', 'Remettre le dossier en 770 (chmod 770 /srv/echanges).');
A('lx_perm', 'groupe', 'Le dossier /srv/echanges appartient au groupe root au lieu du groupe techs.', 'Rendre le dossier au groupe techs (chgrp techs /srv/echanges).');
A('lx_perm', 'membre', 'Le compte tech a été retiré du groupe techs, qui a le droit d’écrire dans le dossier.', 'Remettre tech dans le groupe techs, puis rouvrir sa session.');
A('lx_acl', '', null, 'Rendre à tech son entrée ACL en écriture avec setfacl, puis lire le masque avec getfacl.');
A('lx_acl_user', '', null, 'Supprimer l’entrée nommée de tech avec setfacl -x, puis retester l’écriture.');
A('lx_bind_conf', 'pv', null, 'Remettre le point-virgule de named.conf.local, vérifier avec named-checkconf, puis redémarrer.');
A('lx_bind_conf', 'accolade', null, 'Refermer le bloc options, vérifier avec named-checkconf, puis redémarrer.');
A('lx_bind_conf', 'fichier', null, 'Corriger le chemin du fichier de zone dans named.conf.local, puis redémarrer.');
A('lx_bind_zone', 'point', null, 'Ajouter le point final de l’enregistrement NS, vérifier avec named-checkzone, puis recharger.');
A('lx_bind_zone', 'ip', null, 'Corriger l’adresse impossible de www, vérifier avec named-checkzone, puis recharger.');
A('lx_bind_zone', 'soa', null, 'Compléter l’enregistrement SOA, vérifier avec named-checkzone, puis recharger.');
A('lx_bind_zone', 'cname', null, 'Ajouter le point final à la cible du CNAME intra, puis recharger la zone.');
A('lx_bind_zone', 'www', null, 'Corriger l’adresse de www (10.10.10.30), puis recharger la zone.');
A('lx_bind_access', 'allow-query', null, 'Élargir allow-query dans named.conf.options, puis recharger Bind9.');
A('lx_bind_access', 'listen-on', null, 'Retirer listen-on { 127.0.0.1; } de named.conf.options, puis redémarrer Bind9.');
A('lx_bind_access', 'ufw', null, 'Rouvrir le port 53 dans UFW pour 10.10.0.0/16.');
A('lx_apache_conf', 'directive', null, 'Corriger l’orthographe de DocumentRoot, tester avec apachectl configtest, puis redémarrer.');
A('lx_apache_conf', 'ssl', null, 'Retirer la ligne SSLEngine on, tester avec apachectl configtest, puis redémarrer.');
A('lx_apache_conf', 'ferme', null, 'Remettre la balise </VirtualHost>, tester avec apachectl configtest, puis redémarrer.');
A('lx_web_vhost', 'docroot', null, 'Corriger DocumentRoot (/var/www/intranet), puis recharger Apache.');
A('lx_web_vhost', 'listen', null, 'Remettre Listen 80 dans ports.conf, puis redémarrer Apache.');
A('lx_web_vhost', 'require', null, 'Remettre Require all granted dans le bloc Directory, puis recharger Apache.');
A('lx_web_perm', 'dir', null, 'Remettre les droits 755 sur le dossier /var/www/intranet.');
A('lx_web_perm', 'fichier', null, 'Remettre les droits 644 sur la page index.html.');
A('lx_web_perm', 'index', null, 'Rendre son nom à la page d’accueil (index.html).');
A('lx_nginx_perm', 'droits', null, 'Rendre /var/www/vitrine au compte www-data avec les droits 755.');
A('lx_nginx_perm', 'port', null, 'Remettre listen 443 ssl dans le bloc HTTPS, vérifier avec nginx -t, puis recharger.');
A('lx_disk_full', 'log', null, 'Vider le journal d’Apache qui remplit /var (truncate), puis redémarrer MariaDB.');
A('lx_disk_full', 'dump', null, 'Supprimer l’ancien dump qui remplit /var, puis redémarrer MariaDB.');
A('lx_fstab', 'uuid', null, 'Depuis la console, corriger l’UUID de /var (blkid), tester avec mount -a, puis redémarrer.');
A('lx_fstab', 'type', null, 'Depuis la console, remettre ext4 pour /var, tester avec mount -a, puis redémarrer.');
A('lx_fstab', 'mp', null, 'Depuis la console, corriger le point de montage, tester avec mount -a, puis redémarrer.');
A('px_client_bypass', 'com', 'L’exception « *.com » a été ajoutée aux exceptions du proxy sur PC-02 : ces sites ne passent plus par le proxy.', null);
A('px_client_bypass', 'star', 'L’exception « * » a été ajoutée aux exceptions du proxy sur PC-02 : plus aucun site ne passe par le proxy.', null);
A('px_blacklist_overblock', '', 'Une entrée trop large de la Blacklist de Squid correspond aussi au nom de ce site.', 'Remplacer l’entrée trop large de la Blacklist par les noms précis des sites à bloquer.');
A('px_whitelist', '', 'La Whitelist de Squid contient {{m.label}} : elle l’emporte sur la Blacklist.', null);
A('px_sg_category', '', 'La catégorie {{m.label}} est passée en « allow » dans squidGuard, Common ACL.', null);
A('px_sg_nolist', '', 'squidGuard n’a aucune liste de catégories sur le disque : les règles « deny » n’ont rien à comparer.', 'Télécharger la liste de catégories dans squidGuard, Blacklist, puis Apply.');
A('px_safesearch', 'absente', null, 'Recréer la surcharge d’hôte www.google.com dans Services, DNS Resolver.');
A('px_safesearch', 'ip', null, 'Corriger l’adresse de la surcharge www.google.com (216.239.38.120).');
A('px_safesearch', 'alias', 'L’alias www.google.fr a été retiré de la surcharge d’hôte : ce nom mène de nouveau au vrai moteur.', 'Remettre l’alias www.google.fr dans la surcharge d’hôte de www.google.com.');
A('px_safesearch', 'resolveur', 'Le résolveur DNS de pfSense est désactivé : la surcharge qui force SafeSearch n’est plus lue.', 'Réactiver le résolveur DNS de pfSense (Services, DNS Resolver).');
A('px_log_off', 'squid', 'La case « Enable Access Logging » de Squid est décochée : les accès ne sont plus écrits.', 'Recocher Enable Access Logging dans Squid General, enregistrer, puis relire le journal.');
A('px_log_off', 'guard', 'La case « Enable log » de squidGuard est décochée : les refus ne sont plus écrits.', 'Recocher Enable log dans squidGuard, General settings, puis Apply.');
A('px_trans_off', 'off', null, 'Cocher Transparent HTTP Proxy dans Squid General, sur l’interface LAN.');
A('px_trans_off', 'sans_if', null, 'Choisir LAN dans Transparent Proxy Interface(s), puis enregistrer.');
A('px_trans_off', 'wan', null, 'Remplacer WAN par LAN dans Transparent Proxy Interface(s), puis enregistrer.');
A('px_quic', '', 'Chrome passe d’abord par QUIC (UDP 443) : la règle LAN le laisse sortir et Squid ne le voit pas.', 'Ajouter en haut des règles LAN un rejet du port UDP 443, puis retester.');
A('px_trans_multi', '', 'Deux causes : l’interception HTTPS n’est pas activée, et rien ne rejette QUIC (UDP 443).', 'Activer l’interception HTTPS (Splice All) sur LAN et rejeter UDP 443 en haut des règles LAN.');
A('multi_share', '', null, 'Remettre GG_Compta dans DL_Compta_RW et rétablir les autorisations du partage.');
A('multi_site_bdx', '', null, 'Remettre 10.20.0.0/16 dans la phase 2 de Bordeaux et recréer la règle de l’onglet IPsec.');
A('multi_vitrine', '', 'Trois causes cumulées : la redirection de port vise une mauvaise adresse, le certificat a expiré, et le dossier racine du site est faux dans nginx.', 'Corriger l’adresse de la redirection, renouveler le certificat et corriger root dans le site nginx.');
A('multi_postes_rh', '', 'Deux causes cumulées : l’option 006 de l’étendue distribue 8.8.8.8, et les enregistrements SRV du contrôleur ont été supprimés du DNS.', 'Remettre 10.10.10.10 dans l’option 006 et faire réinscrire le contrôleur (nltest /dsregdns).');
A('multi_intranet', '', null, 'Corriger la ligne fautive d’Apache, le redémarrer, puis rétablir la règle UFW du port 80.');
A('ospf_lan_network', '', 'Sur {{m.dev}}, l’instruction « network » du réseau local est absente ou fausse : ce réseau n’est plus annoncé aux autres routeurs.', 'Rétablir sur {{m.dev}} l’instruction network du réseau local, avec le bon masque et la bonne zone.');
A('ospf_default_route', 'originate', 'La commande « default-information originate » a disparu de R-LB1 : il n’annonce plus la route par défaut.', 'Remettre default-information originate dans router ospf 1, sur R-LB1.');
A('ospf_default_route', 'static', 'La route statique par défaut de R-LB1 a disparu : sans elle, OSPF n’a rien à annoncer.', 'Recréer la route par défaut de R-LB1 vers l’opérateur (192.0.2.5).');
A('ospf_default_route', 'nexthop', 'La route par défaut de R-LB1 vise 192.0.2.9, hors du lien opérateur : elle n’est ni installée, ni annoncée.', 'Corriger la route par défaut de R-LB1 : son prochain saut doit être 192.0.2.5.');
A('ospf_default_route', 'passive', 'Toutes les interfaces de R-LB1 sont passées en « passive » : il n’a plus aucun voisin OSPF.', 'Remettre no passive-interface sur les deux liens de R-LB1 vers l’anneau.');
A('ospf_routerid_dup', '', '{{m.dev}} a reçu le router-id de {{m.other}} avec sa configuration : deux voisins ne peuvent pas avoir le même.', null);
A('ospf_area_mismatch', '', null, 'Remettre le lien R-LB3 – R-LB6 en zone 1 des deux côtés, puis vérifier le voisinage.');
A('dc_option006', '', null, 'Annoncer les deux serveurs DNS dans l’option 006, puis renouveler le bail des postes.');
A('priv_join_n2', '', 'La délégation de GG_IT_Support_2 a été posée sur l’OU Postes, alors que les postes joints arrivent dans PROVISIONNING.', 'Déléguer à GG_IT_Support_2 la création d’ordinateurs sur l’OU PROVISIONNING.');
A('priv_quota_n1', '', 'Le quota ms-DS-MachineAccountQuota est revenu à 10 : tout utilisateur peut créer des comptes ordinateur.', 'Remettre le quota ms-DS-MachineAccountQuota à 0 avec Set-ADDomain.');
A('priv_pso_dl', '', null, 'Rattacher la PSO au groupe global GG_IT_Admin, puis contrôler la PSO appliquée.');
A('priv_pso_prec', '', null, 'Donner à PSO-Services une précédence plus petite que celle de PSO-Admins.');
A('laps_admin_desactive', '', null, 'Repasser « Comptes : statut du compte Administrateur » sur Activé dans GPO_LAPS.');
A('gmsa_cle_kds', '', 'La clé racine KDS vient d’être créée : malgré -EffectiveImmediately, elle ne sert qu’après 10 heures.', 'Attendre 10 heures, ou antidater la clé puisqu’il n’y a qu’un contrôleur.');
A('gmsa_principal', '', 'Le groupe GG_Serveurs_Sauvegarde n’est plus autorisé à récupérer le mot de passe du gMSA.', 'Remettre GG_Serveurs_Sauvegarde dans les comptes autorisés à lire le mot de passe du gMSA.');
A('gmsa_journal_mir', '', null, 'Écrire le journal du script hors du dossier de destination.');
A('gmsa_script_ouvert', '', null, 'Retirer les Utilisateurs authentifiés de C:\\Scripts et ne laisser que la lecture au gMSA.');
A('gmsa_admin_domaine', '', null, 'Retirer le gMSA des Admins du domaine et l’ajouter aux Opérateurs de sauvegarde de SRV-FIC.');
A('audit_journal_ecrase', '', null, 'Remettre la taille du journal Sécurité à 4 194 240 Ko dans la Default Domain Controllers Policy.');
A('audit_sans_verrouillage', '', null, 'Remettre le seuil de verrouillage à 5 dans la Default Domain Policy.');
A('audit_effacement', '', 'Un intrus a trouvé le mot de passe Administrateur, créé un compte administrateur, svc-maj, puis effacé le journal pour cacher ses traces.', 'Retirer svc-maj des Admins du domaine et du groupe Administrateurs, puis désactiver le compte.');
A('wds_relais_remplace', '', 'Sur SW-T1, l’adresse de relais vers SRV-DC1 a été remplacée par celle de SRV-WDS, qui ne distribue pas d’adresses.', 'Remettre sur le VLAN 20 de SW-T1 le relais 10.10.10.10, en plus de celui de SRV-WDS.');
A('wds_catalogue', '', 'Dans le magasin de WDS, le .wim ne contient que la description : les données sont dans un second fichier, Res.rwm.', 'Exporter l’image complète depuis WDS (Export-WdsInstallImage), puis l’ouvrir dans WSIM.');
A('wds_mains_libres', '', 'Le mode « mains libres » a été rétabli : WDS envoie ses identifiants à un poste qui n’a rien prouvé.', 'Couper le mode mains libres, supprimer le fichier de réponses et changer le mot de passe exposé.');
A('sec_spouleur', '', null, 'Lier la GPO à l’OU Domain Controllers, puis gpupdate /force sur SRV-DC1.');
A('sec_ssh_expose', '', 'Le port 22 de SRV-WEB a été ouvert à Internet (redirection et règle UFW), avec connexion par mot de passe.', 'Supprimer la redirection, refermer le port 22 dans UFW et n’accepter que les clés.');
A('sec_dhcp_pirate', '', 'Une box personnelle branchée sur une prise du VLAN 20 répond aux demandes DHCP avant le vrai serveur.', 'Fermer le port de la box sur SW-T2, puis remettre la protection DHCP snooping.');
A('sec_dmz_contournee', '', 'SRV-WEB a une seconde carte reliée à l’opérateur, avec la passerelle par défaut : les réponses ne repassent plus par pfSense.', 'Retirer la carte eth1 de SRV-WEB et remettre la passerelle 10.10.50.1 sur la première.');
A('sec_utilman', '', 'Quelqu’un a remplacé utilman.exe par cmd.exe depuis une clé USB, puis créé le compte depuis l’écran d’accueil.', 'Remettre le fichier d’origine avec sfc /scannow, puis supprimer le compte Admin.');
A('sec_llmnr', '', 'Le nom SRV-FICH n’existe pas : PC-01 l’a demandé à ses voisins (LLMNR) et un équipement inconnu a répondu à sa place.', 'Fermer le port de l’équipement, bloquer LLMNR par la GPO et changer le mot de passe saisi.');
A('sec_arp', '', 'Un équipement inconnu du VLAN 30 se fait passer pour la passerelle auprès de PC-ADM : tout le trafic passe par lui.', 'Fermer le port de l’équipement sur SW-T2 et changer les mots de passe tapés depuis ce matin.');
A('sec_web_persistance', '', 'Une tâche cron cachée par l’intrus recrée toutes les cinq minutes le compte et sa clé SSH.', 'Supprimer d’abord la tâche cron et son programme, puis le compte et la clé.');
A('snort_no_block', 'ids', 'Le blocage n’est pas activé (Block Offenders décoché) : Snort alerte, mais ne bloque personne.', 'Cocher Block Offenders dans WAN Settings, puis redémarrer l’instance.');
A('snort_no_block', 'passlist', 'La liste de passage choisie contient le réseau de l’attaquant de test : Snort ne le bloque jamais.', 'Remettre la liste de passage « default » sur le WAN, puis redémarrer l’instance.');
A('snort_no_block', 'dst', 'Snort bloque l’adresse de destination au lieu de la source : l’attaquant n’est jamais inscrit.', 'Remettre « Which IP to Block » sur SRC, puis redémarrer l’instance.');
A('snort_blocked_legit', '', 'Le Telnet du poste a levé une alerte Snort sur le LAN, qui n’a pas de liste de passage : son adresse est bloquée.', 'Débloquer l’adresse de PC-02 et remettre la liste de passage « default » sur le LAN.');
A('snort_blocked_stale', '', 'Le ping de test a levé une alerte Snort : l’adresse du télétravailleur est restée dans les hôtes bloqués.', 'Retirer l’adresse du télétravailleur de la liste Blocked de Snort.');
A('ec_allowed_vlan', 'ca-po', 'Le VLAN 20 a été retiré du Port-channel1 de SW-CA : « add » manquait dans la commande.', 'Remettre le VLAN 20 sur le Port-channel1 de SW-CA (allowed vlan add 20).');
A('ec_allowed_vlan', 'cb-po', 'Le VLAN 20 a été retiré du Port-channel1 de SW-CB : « add » manquait dans la commande.', 'Remettre le VLAN 20 sur le Port-channel1 de SW-CB (allowed vlan add 20).');
A('ec_allowed_vlan', 'ca-cc', 'Le VLAN 20 a été retiré du trunk de SW-CA vers SW-CC : « add » manquait dans la commande.', 'Remettre le VLAN 20 sur le trunk Fa0/23 de SW-CA (allowed vlan add 20).');
A('ec_po_shutdown', '', null, 'Rallumer l’interface Port-channel1 de {{m.sw}} avec no shutdown.');
A('stp_root_moved', '', null, 'Retirer la priorité imposée sur {{m.sw}}, puis vérifier que SW-CA est racine.');
A('stp_loop_cable', '', 'Un câble relie deux ports de SW-CC, et le Spanning Tree a été désactivé sur le VLAN 10 : la boucle n’est plus bloquée.', 'Réactiver le Spanning Tree du VLAN 10 sur SW-CC, puis retirer le câble en trop.');
A('dns_svc_bdx', '', 'Le service Serveur DNS est arrêté sur SRV-DC2, seul serveur DNS des postes de Bordeaux.', null);
A('phys_eth_rv', '', 'Le câble réseau de PC-RV1 est débranché à l’arrière du poste.', null);
A('ipv4_gw_rv', '', 'La passerelle saisie sur PC-RV1 (172.16.1.254) n’existe pas : le routeur est en 172.16.1.1.', null);
A('hsrp_priority', '', null, 'Rendre à R-CA1 la priorité la plus forte et ramener R-CA2 à la priorité par défaut.');
A('hsrp_preempt', 'deux', 'La configuration restaurée sur R-CA1 n’a plus les lignes « standby … preempt » : il ne reprend pas le rôle Active.', 'Remettre standby 10 preempt et standby 20 preempt sur R-CA1.');
A('hsrp_preempt', 'vlan10', 'La configuration restaurée sur R-CA1 n’a plus la ligne « standby 10 preempt » : il ne reprend pas le VLAN 10.', 'Remettre standby 10 preempt sur la sous-interface Gi0/0.10 de R-CA1.');
A('ad_secure_channel', 'canal', null, 'Sortir le poste du domaine, puis l’y joindre de nouveau avec un compte autorisé.');
A('ad_secure_channel', 'compte', null, 'Réactiver le compte ordinateur du poste dans l’annuaire, puis redémarrer le poste.');
A('ad_srv_missing', '', null, 'Redémarrer Netlogon sur SRV-DC1 (ou nltest /dsregdns), puis contrôler la zone _msdcs.');
A('audit_wef_injoignable', 'adresse', null, 'Remettre SRV-FIC comme collecteur dans GPO-WEF-Sources, puis gpupdate /force sur SRV-DC1.');
A('dhcp_resa', '', 'La réservation de PC-02 garde l’adresse MAC de l’ancien poste : il reçoit une autre adresse, que le pare-feu de SRV-LNX refuse.', null);
A('dhcp_unauth_bdx', '', null, 'Autoriser SRV-DC2 dans la console DHCP, puis renouveler le bail du poste.');
A('gmsa_jeton', '', null, 'Redémarrer SRV-FIC, ou purger ses tickets avec klist, puis relancer la tâche.');
A('lx_nginx', 'boucle', null, 'Retirer la redirection vers http:// du bloc HTTPS, puis recharger nginx.');
A('lx_nginx_perm', 'droits', 'Le dossier /var/www/vitrine appartient à root et est fermé aux autres comptes : nginx ne peut plus le lire.', null);
A('lx_ssh_allowusers', '', null, 'Remettre tssr dans la directive AllowUsers, puis recharger le service.');
A('ospf_area_mismatch', '', 'Le lien R-LB3 – R-LB6 n’est pas déclaré dans la même zone des deux côtés : les routeurs ne deviennent pas voisins.', null);
A('px_safesearch', 'ip', 'La surcharge d’hôte www.google.com vise la vraie adresse de Google au lieu de celle qui force SafeSearch.', null);
A('sec_snooping_casse', 'approuvé', 'Le port Gi0/1 de SW-T2, qui mène au serveur DHCP, n’est plus approuvé : ses réponses sont jetées.', null);
A('sh_missing', '', null, 'Recréer le partage sur SRV-FIC avec ses autorisations d’origine.');
A('vpn_wanrule', 'absente', 'La règle WAN qui laisse passer OpenVPN (UDP 1194) a disparu de pfSense.', null);
A('wds_unattend_lisible', '', null, 'Remplacer les identifiants par les variables de WDS et changer le mot de passe exposé.');
A('vpn_wanrule', 'port', 'La règle WAN d’OpenVPN autorise le port 1195, alors que le serveur écoute sur le port 1194.', null);
A('vpn_wanrule', 'proto', 'La règle WAN d’OpenVPN autorise TCP, alors que le serveur écoute en UDP.', null);
A('snort_cascade', '', null, 'Démarrer l’instance, remettre Home Net sur default et « Which IP to Block » sur SRC.');
A('hsrp_setup', '', 'La redondance de passerelle n’est pas terminée : si R-CA1 tombe, aucun routeur ne reprend son adresse.', 'Configurer l’adresse virtuelle .254 sur les deux routeurs, avec priorité et preempt sur R-CA1.');
A('ec_member_mismatch', 'cb-gi2-access', 'Un port membre de SW-CB est passé en mode accès alors que le Port-channel est en trunk : il est suspendu.', null);
A('ec_member_mismatch', 'cb-both-native', 'Le VLAN natif des ports membres de SW-CB n’est plus celui du Port-channel : les ports sont suspendus.', null);
A('px_cascade', '', 'Trois causes cumulées : une entrée invalide dans la Blacklist, le réseau des postes absent des « Allowed subnets », et l’accès par défaut du filtre à « deny ».', 'Corriger la Blacklist, ajouter 10.10.0.0/16 aux Allowed subnets et remettre l’accès par défaut sur allow.');
A('snort_cascade', '', 'Trois causes cumulées : l’instance WAN est arrêtée, HOME_NET a une mauvaise adresse, et Snort bloque la destination au lieu de la source.', null);
A('ad_disabled', '', 'Le compte a été désactivé dans Active Directory.', null);
A('ad_acct_expired', '', 'La date d’expiration du compte est dépassée.', 'Modifier « Le compte expire » : choisir une nouvelle date ou « Jamais ».');
A('dc_journal', 'maint', 'La réinitialisation a été traitée par SRV-DC3 : l’événement 4724 n’existe que dans son journal, au nom de adm-maint.', 'Lire l’événement 4724 sur SRV-DC3, puis désactiver adm-maint.');
A('dc_journal', 'stage', 'La réinitialisation a été traitée par SRV-DC3 : l’événement 4724 n’existe que dans son journal, au nom de adm-stage.', 'Lire l’événement 4724 sur SRV-DC3, puis désactiver adm-stage.');
A('dc_journal', 'presta', 'La réinitialisation a été traitée par SRV-DC3 : l’événement 4724 n’existe que dans son journal, au nom de adm-presta.', 'Lire l’événement 4724 sur SRV-DC3, puis désactiver adm-presta.');
A('dc_parefeu', '', 'SRV-DC1 ne reçoit plus les changements de SRV-DC3, dont le pare-feu bloque la réplication : le compte y est encore actif.', 'Réactiver sur SRV-DC3 la règle entrante « Services de domaine Active Directory », puis répliquer.');
A('dc_sens_unique', '', 'La réplication entrante de SRV-DC1 a été coupée pendant la maintenance, et jamais rétablie.', 'Retirer l’option DISABLE_INBOUND_REPL de SRV-DC1 avec repadmin /options, puis répliquer.');
A('dc_dns_public', '', null, 'Remettre 10.10.10.10 comme serveur DNS de SRV-DC3, puis forcer la réplication.');
A('dc_heure', '', null, 'Remettre le service de temps de SRV-DC3 en automatique, le démarrer, puis w32tm /resync.');
A('priv_pso_dl', '', 'La PSO est rattachée à un groupe de domaine local : elle ne s’applique qu’aux utilisateurs et aux groupes globaux.', null);
A('priv_pso_prec', '', 'Le compte reçoit deux PSO : celle des administrateurs a la plus petite précédence, donc c’est elle qui s’applique.', null);
A('laps_dechiffreur', '', 'Les mots de passe actuels ont été chiffrés avant la correction de la GPO : seuls les Admins du domaine peuvent les lire.', 'Forcer une rotation du mot de passe sur PC-01 et PC-02 (Reset-LapsPassword).');
A('laps_schema', '', null, 'Ajouter son compte à Administrateurs du schéma le temps de lancer Update-LapsADSchema, puis l’en retirer.');
A('laps_ancien', '', 'Le lien de GPO_LAPS est désactivé : il ne reste que la GPO de l’ancien LAPS, qui enregistre en clair.', 'Réactiver le lien de GPO_LAPS sur l’OU Postes, puis gpupdate /force sur les deux postes.');
A('gmsa_jeton', '', 'SRV-FIC utilise un ticket Kerberos obtenu avant son retour dans le groupe : le contrôleur ne voit pas encore ce groupe.', null);
A('gmsa_journal_mir', '', 'Le journal de robocopy est écrit dans le dossier de destination : /MIR essaie de le supprimer et échoue.', null);
A('audit_wef_muet', '', 'Le compte SERVICE RÉSEAU a été retiré des Lecteurs des journaux d’événements : il ne peut plus lire le journal Sécurité.', 'Remettre SERVICE RÉSEAU dans les Lecteurs des journaux d’événements, puis redémarrer SRV-DC1.');
A('audit_wef_source', '', 'Un contrôleur de domaine n’est pas membre de « Ordinateurs du domaine » : l’abonnement n’autorise plus SRV-DC1.', null);
A('audit_gpo_ecrasee', '', null, 'Repasser les deux sous-catégories sur Succès et Échec dans GPO_Audit_Echecs, ou retirer cette GPO.');
A('audit_avance_ignore', '', null, 'Réactiver « Audit : force les paramètres de sous-catégorie » et remettre l’ancien audit sur Non défini.');
A('wds_relais', '', 'SW-T1 ne relaie plus les demandes de démarrage vers SRV-WDS : seul le relais vers le serveur DHCP est resté.', 'Ajouter sur le VLAN 20 de SW-T1 le relais 10.10.10.40, en gardant 10.10.10.10.');
A('wds_repond', 'aucun', null, 'Remettre la réponse aux postes clients (wdsutil /Set-Server /AnswerClients:All).');
A('wds_repond', 'service', null, 'Remettre le service WDSServer en démarrage automatique et le démarrer.');
A('wds_repond', 'connus', null, 'Autoriser aussi les ordinateurs inconnus (wdsutil /Set-Server /AnswerClients:All).');
A('wds_option60', '', 'L’option DHCP 060 a été ajoutée à l’étendue : le poste prend SRV-DC1 pour le serveur de démarrage.', 'Supprimer l’option 060 de l’étendue sur SRV-DC1.');
A('wds_win11', '', 'L’image de démarrage vient de Windows 11 : son programme d’installation ne fonctionne plus avec WDS.', 'Remplacer l’image de démarrage par le boot.wim de Windows 10.');
A('wds_pilote', '', 'L’image de démarrage ne contient pas le pilote de la nouvelle carte : Windows PE n’a donc pas de réseau.', 'Ajouter le pilote de la carte à l’image de démarrage de SRV-WDS.');
A('wds_droits', '', 'L’héritage a été coupé sur le dossier des images : GG_Deploiement n’a plus la lecture, et WDS cache ce qu’il ne peut pas lire.', 'Rendre la lecture à GG_Deploiement sur le dossier du groupe d’images.');
A('wds_jonction', 'credentials', 'Le fichier de réponses donne SRV-WDS comme domaine du compte de jonction : ce compte n’existe pas (erreur 1326).', 'Remettre les variables de WDS dans le fichier de réponses, puis le rattacher à l’image.');
A('wds_jonction', 'joindomain', 'Le fichier de réponses demande de joindre toulouse.lan au lieu de toulouse.local (erreur 1355).', 'Remettre les variables de WDS dans le fichier de réponses, puis le rattacher à l’image.');
A('sec_rancon', '', null, 'Couper le port de PC-01 et le compte a.martin, puis restaurer les dossiers.');
A('sec_partage_e', '', null, 'Supprimer le partage E sur SRV-FIC (net share E /delete), puis relire la liste des partages.');
A('sec_type7', '', null, 'Recréer le compte support avec « secret » au lieu de « password », et un nouveau mot de passe.');

L.byId = {}; L.forEach(b => b.ids.forEach(id => { (L.byId[id] = L.byId[id] || []).push(b); }));
})(typeof globalThis !== 'undefined' ? globalThis : window);
