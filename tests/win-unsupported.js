/* D-99 / D-111, côté Windows : une commande RÉELLE dont l'existence sur Windows Server 2019 et Windows 10 ne fait pas de doute, et que le simulateur n'émule pas, répond
   « non gérée par le simulateur » (couche jeu), jamais « n'est pas reconnu » (qui affirmerait qu'elle n'existe pas). Un contrôle par commande, sur un serveur ET sur un poste, en cmd ET en PowerShell.
   La liste ci-dessous est volontairement INDÉPENDANTE de la table du simulateur : retirer une commande de la table fait virer le contrôle correspondant au rouge (neutralisation, D-70).
   Contre-exemples : « telnet » (fonctionnalité optionnelle, absente par défaut) et une commande inventée gardent « n'est pas reconnu ». */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM);
const W = SIM.buildHealthyWorld({ seed: 1 }); const env = T.mk(W);
const fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('✗ ' + m); } else console.log('✓ ' + m); };
const text = r => (r.out || []).map(x => x.t).join('\n');
const CMD = ['nbtstat -n', 'schtasks /query', 'taskkill /im notepad.exe', 'query user', 'driverquery', 'certutil -?', 'ftp', 'diskpart', 'fsutil fsinfo drives', 'cipher /?', 'wmic os get caption', 'sfc /?', 'chkdsk',
  'winver', 'where ping', 'tree C:\\', 'attrib C:\\x.txt', 'reg query HKLM\\SOFTWARE', 'quser', 'takeown /f x', 'cacls x', 'secedit /analyze', 'openfiles', 'assoc', 'ftype', 'fc a.txt b.txt', 'comp a b', 'xcopy a b', 'subst', 'label', 'vol', 'path', 'mode', 'msg * bonjour', 'msconfig', 'dxdiag', 'powercfg /a', 'bcdedit', 'ren a b', 'rename a b', 'move a b', 'rd x', 'rmdir x', 'sort a.txt', 'clip', 'choice', 'forfiles', 'start .'];
const PS = ['Stop-ScheduledTask x', 'Export-ScheduledTask x', 'New-LocalGroup x', 'Remove-LocalGroup x', 'Set-LocalUser x', 'Remove-LocalUser x', 'Rename-LocalUser x', 'Get-HotFix', 'Get-ComputerInfo', 'Get-NetRoute', 'Get-Acl C:\\', 'Get-Volume', 'Get-Disk', 'Invoke-Command -ComputerName SRV-FIC -ScriptBlock { hostname }', 'Enter-PSSession -ComputerName SRV-FIC', 'Get-Item C:\\', 'Get-ItemProperty HKLM:\\SOFTWARE', 'Get-NetAdapterBinding', 'Get-NetTCPConnection', 'Get-Printer', 'Get-Module -ListAvailable',
  'Get-Alias', 'Get-Member', 'Set-ExecutionPolicy RemoteSigned', 'Get-ExecutionPolicy', 'Export-Csv C:\\a.csv', 'Import-Csv C:\\a.csv', 'Set-Content C:\\a x', 'Add-Content C:\\a x', 'Copy-Item a b', 'Move-Item a b', 'Rename-Item a b', 'Remove-Item a', 'Start-Process notepad', 'Stop-Computer', 'Get-CimInstance Win32_OperatingSystem', 'Get-WmiObject Win32_BIOS', 'Get-NetUDPEndpoint', 'Get-Counter', 'Get-NetNeighbor', 'Get-SmbSession', 'Get-SmbOpenFile', 'Get-NetAdapterStatistics', 'New-LocalUser x', 'Get-LocalGroup', 'Get-TimeZone', 'Set-TimeZone x', 'Get-Credential', 'Get-Partition', 'Get-PhysicalDisk', 'Get-PnpDevice', 'Get-Variable', 'Read-Host', 'Start-Sleep 1', 'Compare-Object a b', 'ConvertTo-Json', 'ConvertTo-Html', 'Get-FileHash a', 'Get-PSDrive', 'Get-PSSession', 'New-PSSession SRV-FIC', 'Rename-Computer x', 'Add-Computer x', 'Get-Random', 'Out-GridView', 'New-PSDrive x', 'Out-File -FilePath C:\\x.txt'];
/* applets liées à un rôle ou à RSAT : « non gérée » là où la machine les aurait, « n'est pas reconnu » ailleurs */
const ROLE = { 'SRV-DC1': ['Remove-GPO', 'Rename-GPO', 'Copy-GPO', 'Backup-GPO', 'Restore-GPO', 'Import-GPO', 'Get-GPPermission', 'Get-GPResultantSetOfPolicy', 'Test-KdsRootKey', 'Get-KdsConfiguration', 'Set-KdsConfiguration', 'Add-ADComputerServiceAccount', 'Get-ADComputerServiceAccount', 'Remove-ADComputerServiceAccount', 'Reset-ADServiceAccountPassword', 'Get-LapsDiagnostics', 'Get-LapsAADPassword', 'Set-LapsADAuditing', 'Get-ADForest', 'Remove-ADGroup', 'Set-ADGroup', 'Remove-ADOrganizationalUnit', 'Set-ADComputer', 'Get-ADDefaultDomainPasswordPolicy', 'Test-ADServiceAccount', 'Get-GPOReport', 'Get-GPInheritance', 'Invoke-GPUpdate', 'Get-WindowsFeature', 'Uninstall-WindowsFeature', 'Get-DnsServer', 'Get-DnsServerDiagnostics', 'Get-DhcpServerInDC', 'Get-DhcpServerv4ScopeStatistics', 'Get-DhcpServerv4Statistics',
  'Get-ADReplicationConnection', 'Set-ADReplicationConnection', 'Get-ADReplicationSite', 'New-ADReplicationSite', 'Set-ADReplicationSite', 'Remove-ADReplicationSite', 'Get-ADReplicationSiteLink', 'New-ADReplicationSiteLink', 'Set-ADReplicationSiteLink', 'Get-ADReplicationSubnet', 'New-ADReplicationSubnet',
  'Get-ADReplicationUpToDatenessVectorTable', 'Get-ADReplicationQueueOperation', 'Get-ADReplicationAttributeMetadata', 'Sync-ADObject', 'Move-ADDirectoryServer', 'Move-ADDirectoryServerOperationMasterRole', 'Get-ADOptionalFeature', 'Enable-ADOptionalFeature', 'Restore-ADObject', 'Get-ADTrust', 'Get-ADRootDSE',
  'New-ADObject', 'Remove-ADObject', 'Rename-ADObject', 'Set-ADAccountControl', 'Set-ADForest', 'Set-ADDefaultDomainPasswordPolicy', 'Set-ADOrganizationalUnit', 'Get-ADAccountAuthorizationGroup', 'Add-ADPrincipalGroupMembership', 'Remove-ADPrincipalGroupMembership',
  'Get-ADServiceAccount', 'New-ADServiceAccount', 'Set-ADServiceAccount', 'Remove-ADServiceAccount', 'Install-ADServiceAccount', 'Uninstall-ADServiceAccount',
  'Install-ADDSForest', 'Install-ADDSDomain', 'Uninstall-ADDSDomainController', 'Add-ADDSReadOnlyDomainControllerAccount', 'Test-ADDSDomainControllerInstallation', 'Test-ADDSDomainControllerUninstallation', 'Test-ADDSDomainInstallation', 'Test-ADDSForestInstallation', 'Add-WindowsFeature', 'Remove-WindowsFeature',
  'Test-DnsServer', 'Get-DnsServerSetting', 'Get-DnsServerStatistics', 'Get-DnsServerCache', 'Sync-DnsServerZone', 'Restore-DnsServerPrimaryZone', 'Get-DhcpServerv4Failover', 'Add-DhcpServerv4Failover', 'Backup-DhcpServer', 'Restore-DhcpServer', 'Export-DhcpServer', 'Import-DhcpServer'] };
/* une applet qu'un chapitre se met à émuler sort seule de la liste */
const emulated = new Set(SIM.emu.win.psCmdlets); ROLE['SRV-DC1'] = ROLE['SRV-DC1'].filter(c => !emulated.has(c.toLowerCase()));
const NOT_RECOGNIZED = /n’est pas reconnu|n'est pas reconnu/;
for (const dev of ['SRV-DC1', 'PC-ADM']) {
  const sh = () => SIM.emu.openWinShell(env, dev, { elevated: true, user: 'Administrateur' });
  CMD.forEach(c => { const o = text(sh().exec(c)); ok(/non gérée par le simulateur/.test(o) && !NOT_RECOGNIZED.test(o), dev + ' cmd : « ' + c + ' » → non gérée par le simulateur (' + o.split('\n')[0].slice(0, 70) + ')'); });
  PS.forEach(c => { const o = text(sh().exec('powershell').push.exec(c)); ok(/non gérée par le simulateur/.test(o) && !NOT_RECOGNIZED.test(o), dev + ' PowerShell : « ' + c.slice(0, 40) + ' » → non gérée par le simulateur'); });
  /* contre-exemples : on ne remplace PAS tout « introuvable » */
  let o = text(sh().exec('telnet')); ok(NOT_RECOGNIZED.test(o) && !/non gérée/.test(o), dev + ' : « telnet » (absent par défaut) garde « n’est pas reconnu »');
  o = text(sh().exec('zzcommande')); ok(NOT_RECOGNIZED.test(o) && !/non gérée/.test(o), dev + ' : une commande inventée garde « n’est pas reconnu »');
  o = text(sh().exec('powershell').push.exec('Get-ZzInventee')); ok(NOT_RECOGNIZED.test(o) && !/non gérée/.test(o), dev + ' : une applet inventée garde « n’est pas reconnue »');
}
ROLE['SRV-DC1'].forEach(c => {
  const on = d => text(SIM.emu.openWinShell(env, d, { elevated: true, user: 'Administrateur' }).exec('powershell').push.exec(c));
  const dc = on('SRV-DC1'); ok(/non gérée par le simulateur/.test(dc) && !NOT_RECOGNIZED.test(dc), 'SRV-DC1 (rôle présent) : « ' + c + ' » → non gérée');
  const pc = on('PC-01'); ok(NOT_RECOGNIZED.test(pc) && !/non gérée/.test(pc), 'PC-01 (sans le rôle ni RSAT) : « ' + c + ' » → n’est pas reconnu');
  const piped = text(SIM.emu.openWinShell(env, 'SRV-DC1', { elevated: true, user: 'Administrateur' }).exec('powershell').push.exec('Get-Service | ' + c)); ok(/non gérée par le simulateur/.test(piped), 'SRV-DC1 après un tube : « ' + c + ' » → non gérée');
});
const rolet = Object.keys(SIM.emu.REAL_PS_ROLE || {}); ok(rolet.length === ROLE['SRV-DC1'].length && ROLE['SRV-DC1'].every(c => rolet.indexOf(c.toLowerCase()) >= 0), 'la table par rôle et la liste testée sont identiques (' + rolet.length + ' applets)');
/* la table du simulateur ne contient rien que ce test ne contrôle pas (pas de commande ajoutée sans test) */
const tested = new Set(CMD.map(c => c.split(/\s+/)[0].toLowerCase())); const tablec = Object.keys(SIM.emu.REAL_CMD_UNSUPPORTED || {});
ok(tablec.length === tested.size && tablec.every(c => tested.has(c)), 'la table cmd du simulateur et la liste testée sont identiques (' + tablec.length + ' commandes)');
const testedP = new Set(PS.map(c => c.split(/\s+/)[0].toLowerCase())); const tablep = Object.keys(SIM.emu.REAL_PS_UNSUPPORTED || {});
ok(tablep.length === testedP.size && tablep.every(c => testedP.has(c)), 'la table PowerShell du simulateur et la liste testée sont identiques (' + tablep.length + ' applets)');
console.log(fails.length ? fails.length + ' échec(s)' : '0 échec'); process.exit(fails.length ? 1 : 0);
