# Historique des versions

## En cours (branche feat/chapitre-moindre-privilege)

### Nouveau
- **Chapitre 11 « Le moindre privilège »** (l'Astreinte devient le chapitre 12) : comptes adm- séparés, délégation de contrôle sur les OU, quota de jonction, conteneur des nouveaux ordinateurs (redircmp), stratégies de mot de passe affinées (PSO), AdminSDHolder. Tiré des incidents du TP « Sécurisation AD ».
- **5 pannes** : `adp_join_provisioning` (jonction refusée au N2, 2 variantes), `adp_quota_n1` (quota rouvert), `adp_pso_admin` (PSO des admins inopérante, 3 variantes : groupe de domaine local, lien direct, précédence), `adp_adminsdholder` (ancien admin, délégation sans effet), `adp_deleg_user` (délégation donnée à un technicien parti).
- **Mise en place** : premier ticket du chapitre 11, une « panne à l'envers » (le domaine est remis dans sa configuration d'origine, le joueur pose les droits) avec 6 objectifs cochés en direct. Toujours accompagnée, sans fiche, hors tickets validés.
- **Clôture « Rien à corriger »** (campagne, hors examen) et premier ticket explicatif `adp_pso_normal` : une PSO ne force pas le changement d'un mot de passe existant. Conclure « rien à corriger » sur une vraie panne coûte une clôture à tort.
- Commandes : `runas` (console sous l'identité d'un compte adm-), `dsacls`, `redircmp`, `Get-ADDomain`, `Get-ADObject` (quota), `Set-ADDomain`, `New-ADComputer`, `Get/Set-ADFineGrainedPasswordPolicy`, `Add/Remove-ADFineGrainedPasswordPolicySubject`, `Get-ADUserResultantPasswordPolicy`. `Set-ADAccountPassword`, `Unlock-ADAccount` et `Add-ADGroupMember` respectent les délégations.
- Comptes au coffre-fort (chapitre 11) : adm-s.haddad (support N1), adm-n.petit (support N2), adm-tssr.

### Tests
- `tests/adpriv.js` : chaque panne réparée au clavier, contournements reconnus, « Rien à corriger », mise en place ; `tests/ui/privilege.js` : chapitre 11, bouton, runas, objectifs cochés.
- Profils : les examens et chapitres vus de l'ancien chapitre 11 (Astreinte) passent au 12.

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
