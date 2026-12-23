/* Aide-mémoire du chapitre 17 (incidents de sécurité). Même format et même garde-fou que 17-cmdhelp.js : chaque exemple est exécuté par tests/cmdhelp.js. */
(function (g) {
'use strict';
const SIM = g.SIM; const H = SIM.CMDHELP;
const add = (kind, cat, rows) => { if (H.cats[kind].indexOf(cat) < 0) H.cats[kind].push(cat); Object.keys(rows).forEach(n => { H[kind][n] = [cat].concat(rows[n]); }); };
add('cmd', 'Fichiers et shell', { sfc: ['Vérifie les fichiers système de Windows : /scannow répare, /verifyonly regarde seulement', 'sfc /verifyonly'], 'ssh-keygen': ['Client OpenSSH de Windows : oublie l’empreinte d’un serveur (-R), la cherche (-F), affiche celles qui sont enregistrées (-l -f)', 'ssh-keygen -F 10.10.10.30'] });
add('ps', 'Partages et sessions SMB', {
  'Get-SmbSession': ['Sessions ouvertes sur ce serveur de fichiers : poste, compte, nombre de fichiers ouverts', 'Get-SmbSession'],
  'Get-SmbOpenFile': ['Fichiers ouverts à travers les partages, avec le poste et le compte', 'Get-SmbOpenFile'],
  'Close-SmbSession': ['Ferme une session SMB. Le poste peut la rouvrir si son compte marche encore', 'Close-SmbSession']
});
add('ps', 'Fichiers', { 'Get-FileHash': ['Empreinte d’un fichier (SHA256 par défaut) : deux fichiers identiques ont la même', 'Get-FileHash C:\\Windows\\System32\\cmd.exe'] });
add('ps', 'Comptes et groupes locaux', { 'Remove-LocalUser': ['Supprime un compte local', 'Remove-LocalUser'] });
add('bash', 'Utilisateurs et sessions', {
  'ssh-keygen': ['Empreinte d’une clé (-l -f fichier), oubli d’une clé d’hôte (-R hôte), recherche (-F hôte)', 'ssh-keygen -F 10.10.10.30']
});
add('bash', 'Comptes : créer et supprimer', { deluser: ['Supprime un compte, version Debian (--remove-home : avec son dossier personnel)', 'deluser'] });
add('bash', 'Système, disques et journaux', { dpkg: ['Quel paquet a installé ce fichier (-S chemin) ; aucun paquet : le fichier a été posé à la main', 'dpkg -S /etc/crontab'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);
