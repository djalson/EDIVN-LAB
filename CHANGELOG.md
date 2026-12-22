# Historique des versions

## Non publié — chapitre 16, déployer les postes (WDS)

### Nouveau
- **Chapitre 16, « Déployer les postes »** (parcours Sécurisation) : une mise en place (rôle Services de déploiement Windows sur SRV-WDS, images, fichier de réponses, relais, puis PC-NEUF installé par le réseau et joint au domaine) et 11 pannes : `wds_catalogue`, `wds_unattend_lisible` (vécues), `wds_relais`, `wds_relais_remplace`, `wds_repond`, `wds_option60`, `wds_win11`, `wds_pilote`, `wds_droits`, `wds_jonction`, `wds_mains_libres` (classiques).
- **Un poste nu, PC-NEUF** : démarrage PXE en UEFI (codes PXE-E12, E16 et E18 calculés depuis l'état du réseau), Windows PE, connexion, choix de l'image, installation, jonction, invite Maj+F10 (`ipconfig`, `type C:\Windows\debug\NetSetup.LOG`…).
- **Console WDS** (configuration, images de démarrage et d'installation, groupes, pilotes, propriétés du serveur, export) et **Assistant Gestion d'installation** (WSIM, catalogue seulement). Le Gestionnaire de serveur sait ajouter le rôle.
- Commandes émulées : `wdsutil`, une vingtaine d'applets WDS, `Get-WindowsImage`, `Get-WindowsFeature`, `Copy-Item`, `Remove-DhcpServerv4OptionValue`, `reg query/add/delete`. `dir`, `type` et `cd` acceptent un chemin réseau, avec les droits de partage et NTFS de la session ouverte.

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

### Inchangé
- Le monde d'origine, ses 191 pannes, les 11 chapitres et les tirages : SRV-DC3 n'existe que dans les missions du chapitre 12.

### Tests
- `tests/chantier-12.js`, `tests/ui/chantier-12.js`. `tests/hints-commands.js` essaie les commandes citées par un chapitre dans le monde de ce chapitre.

## Non publié — HSRP au chapitre 10 et parcours Sécurisation (chapitre 13 pilote)

### Nouveau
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

### Modifié
- Les postes de Colomiers ont maintenant une passerelle (.254) : les VLAN 10 et 20 se joignent par le routage HSRP (`tests/assert-world.js` mis à jour en conséquence).

### Inchangé
- Les pannes d’origine, les 11 chapitres et tous les tirages d'origine (`SIM.mainDraw` écarte les missions de sécurisation du bac à sable, de l'astreinte, des missions composées et des événements).

### Tests
- `tests/hsrp.js` : moteur, console, postes, chaque panne réparée au terminal jusqu'à la clôture, contournements reconnus, ordre de la campagne.

## Non publié — écran d'entrée en 3D

### Nouveau
- **Écran d'entrée en 3D** : un bureau d'administrateur la nuit, rendu sous Blender et livré en images WebP embarquées dans le fichier unique (aucune ressource externe). Écran « Commencer » (pseudo, sweat, teint, coiffure, couleur des cheveux), cinématique de 5 s (2,5 s aux visites suivantes) qui zoome dans l'écran pour arriver sur l'accueil, « Passer » toujours visible, parallaxe à la souris, mise en page mobile dédiée. Désactivable avec `#sans-entree`. Le bandeau de l'accueil montre le look choisi et un bouton « Changer d'avatar » rouvre le sélecteur.
- **Avatar hybride** : tête, cheveux et main droite du pack Quaternius « Universal Base Characters » (version gratuite, CC0) posés sur le corps, le sweat et la chaise du dépôt. Dix sweats, cinq teints, sept coiffures (Court, Bouclé, Long, Queue, Chignon, Carré, Rasé) en cinq couleurs, libellés sans genre.
- **Chat endormi** (pack Quaternius « Animal Pack Vol.2 », CC0) sur le bureau, en sept robes au choix : noir, blanc, roux, gris, tigré, tricolore, siamois.
- **Crédits** : `docs/CREDITS.md` et section « Crédits » du README (packs Quaternius, CC0, ce qui a été modifié).
- Sources de rendu dans `tools/blender/` (scène, avatar, avatar hybride, chat) et script `tools/sync-entry-assets.sh` ; contrat des images dans `docs/ASSETS-ENTREE.md`.

### Modifié
- Poids de la page : environ +1,6 Mo (1 089 Kio de WebP embarqués en base64 plus le code de l'écran) ; le build minifie le JavaScript avec esbuild quand il est installé (`npm install`), ce qui retire environ 0,7 Mo (livrable de 3,7 Mo au lieu de 4,6 Mo) ; le garde-fou du build (2,0 Mo de WebP au plus, aucune ressource externe) est inchangé.
- Le look enregistré (clé `look`) porte désormais aussi `cat` ; un look enregistré sans `cat` reçoit la robe par défaut. Le profil de jeu (`cv`) n'est pas touché.
- Fluidité de l'écran d'entrée : l'accueil est construit avant le départ du zoom (plus de saccade au début de la cinématique), les calques en mouvement (décor, avatar, respiration, rotation de la tête, vignette, barre de chargement) sont promus en couches GPU et la carte n'utilise plus de flou d'arrière-plan. Le suivi de la souris (parallaxe) est inchangé.
- Pendant le zoom dans l'écran, les lignes de balayage du moniteur s'estompent : elles faisaient scintiller (moiré) les lettres « Session de … » et « Connexion en cours ».
- Le sweat par défaut s'appelle « Lavande » (il paraissait lavande, pas blanc). Le calque de coiffure arrière (`hairback`), jamais produit, est retiré du build, du front et du manifeste.

### Tests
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
