/* Aide-mémoire du chapitre 14 (LAPS, gMSA, tâches planifiées). Même format et même garde-fou que 17-cmdhelp.js :
   chaque exemple est exécuté par tests/cmdhelp.js, d'où des exemples de lecture dès que c'est possible. */
(function (g) {
'use strict';
const SIM = g.SIM; const H = SIM.CMDHELP;
const add = (kind, cat, rows) => { if (H.cats[kind].indexOf(cat) < 0) H.cats[kind].push(cat); Object.keys(rows).forEach(n => { H[kind][n] = [cat].concat(rows[n]); }); };
const LAPSKEY = 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS', PC = 'OU=Postes,DC=toulouse,DC=local';

add('cmd', 'Fichiers et shell', { robocopy: ['Copie des dossiers entiers (/MIR : miroir, supprime aussi à la destination ; /B : mode sauvegarde ; /LOG: journal). Code de retour de 0 à 7 : réussite, 8 et plus : échec', 'robocopy D:\\Partages C:\\Temp\\copie /E /L'] });
add('ps', 'Windows LAPS', {
  'Update-LapsADSchema': ['Ajoute au schéma Active Directory les attributs de Windows LAPS (une fois par forêt, avec un compte du groupe Administrateurs du schéma)', 'Update-LapsADSchema -Confirm:$false'],
  'Set-LapsADComputerSelfPermission': ['Autorise les ordinateurs d’une OU à écrire leur propre mot de passe', 'Set-LapsADComputerSelfPermission -Identity "' + PC + '"'],
  'Set-LapsADReadPasswordPermission': ['Donne à un groupe le droit de lire les mots de passe d’une OU', 'Set-LapsADReadPasswordPermission -Identity "' + PC + '" -AllowedPrincipals "TOULOUSE\\Admins du domaine"'],
  'Set-LapsADResetPasswordPermission': ['Donne à un groupe le droit de forcer le changement des mots de passe d’une OU', 'Set-LapsADResetPasswordPermission -Identity "' + PC + '" -AllowedPrincipals "TOULOUSE\\Admins du domaine"'],
  'Find-LapsADExtendedRights': ['Liste les comptes qui peuvent lire les mots de passe d’une OU', 'Find-LapsADExtendedRights -Identity "' + PC + '"'],
  'Get-LapsADPassword': ['Lit le mot de passe LAPS d’un ordinateur (-AsPlainText : en clair)', 'Get-LapsADPassword -Identity PC-01 -AsPlainText'],
  'Set-LapsADPasswordExpirationTime': ['Fait expirer le mot de passe : il sera changé au prochain traitement du poste', 'Set-LapsADPasswordExpirationTime -Identity PC-01'],
  'Invoke-LapsPolicyProcessing': ['Sur le poste : traite tout de suite la stratégie LAPS', 'Invoke-LapsPolicyProcessing'],
  'Reset-LapsPassword': ['Sur le poste : change immédiatement le mot de passe géré', 'Reset-LapsPassword']
});
add('ps', 'Comptes de service gérés (gMSA)', {
  'Get-KdsRootKey': ['Affiche les clés racines KDS et leur date d’effet', 'Get-KdsRootKey'],
  'Add-KdsRootKey': ['Crée la clé racine KDS, nécessaire au premier gMSA. Elle n’est utilisable que 10 heures après sa date d’effet', 'Add-KdsRootKey -EffectiveImmediately'],
  'New-ADServiceAccount': ['Crée un gMSA ; -PrincipalsAllowedToRetrieveManagedPassword désigne les serveurs qui peuvent l’utiliser', 'New-ADServiceAccount -Name gMSA-TEST -DNSHostName gmsa-test.toulouse.local -PrincipalsAllowedToRetrieveManagedPassword "Ordinateurs du domaine"'],
  'Get-ADServiceAccount': ['Affiche un compte de service géré', 'Get-ADServiceAccount -Filter *'],
  'Set-ADServiceAccount': ['Modifie un gMSA, par exemple les serveurs autorisés', 'Set-ADServiceAccount'],
  'Remove-ADServiceAccount': ['Supprime un compte de service géré', 'Remove-ADServiceAccount'],
  'Test-ADServiceAccount': ['Sur le serveur : vérifie qu’il peut récupérer le mot de passe du gMSA (True ou False)', 'Test-ADServiceAccount -Identity gMSA-BACKUP'],
  'Install-ADServiceAccount': ['Sur le serveur : installe un compte de service géré', 'Install-ADServiceAccount'],
  'Uninstall-ADServiceAccount': ['Sur le serveur : désinstalle un compte de service géré', 'Uninstall-ADServiceAccount']
});
add('ps', 'Tâches planifiées', {
  'Get-ScheduledTask': ['Liste les tâches planifiées et leur état', 'Get-ScheduledTask'],
  'Get-ScheduledTaskInfo': ['Dernière exécution, dernier résultat (0 : réussite) et prochaine exécution d’une tâche', 'Get-ScheduledTaskInfo'],
  'New-ScheduledTaskAction': ['Prépare l’action d’une tâche : programme et arguments', 'New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-File C:\\Scripts\\backup.ps1"'],
  'New-ScheduledTaskTrigger': ['Prépare le déclencheur d’une tâche (-Daily -At 22:00)', 'New-ScheduledTaskTrigger -Daily -At 22:00'],
  'New-ScheduledTaskPrincipal': ['Prépare le compte d’exécution. Pour un gMSA : -LogonType Password, sans mot de passe à saisir', 'New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount'],
  'New-ScheduledTaskSettingsSet': ['Prépare les options d’une tâche', 'New-ScheduledTaskSettingsSet'],
  'Register-ScheduledTask': ['Crée la tâche à partir de l’action, du déclencheur et du compte préparés', 'Register-ScheduledTask'],
  'Set-ScheduledTask': ['Modifie une tâche existante', 'Set-ScheduledTask'],
  'Start-ScheduledTask': ['Lance une tâche tout de suite', 'Start-ScheduledTask'],
  'Enable-ScheduledTask': ['Active une tâche', 'Enable-ScheduledTask'], 'Disable-ScheduledTask': ['Désactive une tâche', 'Disable-ScheduledTask'],
  'Unregister-ScheduledTask': ['Supprime une tâche', 'Unregister-ScheduledTask']
});
add('ps', 'Comptes et groupes locaux', {
  'Get-LocalUser': ['Comptes locaux du poste ou du serveur, et leur état', 'Get-LocalUser'], 'Enable-LocalUser': ['Active un compte local', 'Enable-LocalUser'], 'Disable-LocalUser': ['Désactive un compte local', 'Disable-LocalUser'],
  'Get-LocalGroupMember': ['Membres d’un groupe local', 'Get-LocalGroupMember -Group Administrateurs'], 'Add-LocalGroupMember': ['Ajoute un membre à un groupe local', 'Add-LocalGroupMember'], 'Remove-LocalGroupMember': ['Retire un membre d’un groupe local', 'Remove-LocalGroupMember']
});
add('ps', 'Stratégies de groupe', {
  'Get-GPO': ['Affiche une GPO (-Name) ou toutes (-All)', 'Get-GPO -All'],
  'New-GPO': ['Crée un objet de stratégie de groupe vide', 'New-GPO -Name GPO_Essai'], 'New-GPLink': ['Lie une GPO à une OU ou au domaine', 'New-GPLink -Name GPO_Essai -Target "' + PC + '"'],
  'Set-GPLink': ['Active, désactive ou impose un lien (-LinkEnabled Yes | No, -Enforced Yes | No)', 'Set-GPLink -Name GPO_Essai -Target "' + PC + '" -LinkEnabled No'], 'Remove-GPLink': ['Supprime un lien, pas la GPO', 'Remove-GPLink -Name GPO_Essai -Target "' + PC + '"'],
  'Get-GPInheritance': ['GPO liées à une OU, GPO héritées et blocage de l’héritage', 'Get-GPInheritance -Target "' + PC + '"'],
  'Set-GPRegistryValue': ['Écrit dans une GPO une valeur de Registre (ici : clés de Windows LAPS et de l’ancien LAPS)', 'Set-GPRegistryValue -Name GPO_Essai -Key "' + LAPSKEY + '" -ValueName PasswordLength -Type DWord -Value 16'],
  'Get-GPRegistryValue': ['Lit les valeurs de Registre définies par une GPO', 'Get-GPRegistryValue -Name GPO_Essai -Key "' + LAPSKEY + '"'], 'Remove-GPRegistryValue': ['Retire d’une GPO une valeur de Registre', 'Remove-GPRegistryValue -Name GPO_Essai -Key "' + LAPSKEY + '" -ValueName PasswordLength']
});
add('ps', 'Fichiers', { 'New-Item': ['Crée un dossier (-ItemType Directory)', 'New-Item -ItemType Directory -Path C:\\Temp\\essai'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);
