# Historique des versions

## Non publié — écran d'entrée en 3D

### Nouveau
- **Écran d'entrée en 3D** : un bureau d'administrateur la nuit, rendu sous Blender et livré en images WebP embarquées dans le fichier unique (aucune ressource externe). Écran « Commencer » (pseudo, sweat, teint, coiffure, couleur des cheveux), cinématique de 5 s (2,5 s aux visites suivantes) qui zoome dans l'écran pour arriver sur l'accueil, « Passer » toujours visible, parallaxe à la souris, mise en page mobile dédiée. Désactivable avec `#sans-entree`. Le bandeau de l'accueil montre le look choisi et un bouton « Changer d'avatar » rouvre le sélecteur.
- **Avatar hybride** : tête, cheveux et main droite du pack Quaternius « Universal Base Characters » (version gratuite, CC0) posés sur le corps, le sweat et la chaise du dépôt. Dix sweats, cinq teints, sept coiffures (Court, Bouclé, Long, Queue de cheval, Chignon, Carré, Rasé) en cinq couleurs, libellés sans genre.
- **Chat endormi** (pack Quaternius « Animal Pack Vol.2 », CC0) sur le bureau, en sept robes au choix : noir, blanc, roux, gris, tigré, tricolore, siamois.
- **Crédits** : `docs/CREDITS.md` et section « Crédits » du README (packs Quaternius, CC0, ce qui a été modifié).
- Sources de rendu dans `tools/blender/` (scène, avatar, avatar hybride, chat) et script `tools/sync-entry-assets.sh` ; contrat des images dans `docs/ASSETS-ENTREE.md`.

### Modifié
- Poids de la page : environ +1,6 Mo (1 089 Kio de WebP embarqués en base64 plus le code de l'écran) ; le build minifie le JavaScript avec esbuild quand il est installé (`npm install`), ce qui retire environ 0,7 Mo (livrable de 3,7 Mo au lieu de 4,6 Mo) ; le garde-fou du build (2,0 Mo de WebP au plus, aucune ressource externe) est inchangé.
- Le look enregistré (clé `look`) porte désormais aussi `cat` ; un look enregistré sans `cat` reçoit la robe par défaut. Le profil de jeu (`cv`) n'est pas touché.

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
