/* Deuxième passe sur les commandes Windows réelles (après l'audit) :
   1. une liste INDÉPENDANTE du catalogue du simulateur : aucune de ces commandes, qui existent sur le vrai système, ne doit répondre « n'est pas reconnu » ;
   2. contre-exemples : ce qui n'existe pas (ou pas sur cette machine) garde « n'est pas reconnu » ;
   3. les commandes que src/emu/17-win-extra.js émule agissent vraiment, avec les mêmes refus que les consoles graphiques. */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('✗ ' + m); } else console.log('✓ ' + m); };
const text = r => (r.out || []).map(x => x.t).join('\n'); const NR = /n’est pas reconnu|n'est pas reconnu/, NOTE = /non géré/;
const words = s => s.trim().split(/\s+/);
const fresh = () => { const W = SIM.buildHealthyWorld({ seed: 1 }); return { W, env: T.mk(W) }; };
const open = (env, dev, mode, opt) => SIM.emu.openWinShell(env, dev, Object.assign({ mode, elevated: true, user: 'Administrateur' }, opt || {}));

/* ---------------------------------------------------------------- 1. existence */
const CMD = words('bcdboot bitsadmin call certreq cmdkey convert cscript defrag dism doskey endlocal expand for goto if mklink mountvol msiexec odbcconf perfmon pnputil print qwinsta reagentc regsvr32 relog replace resmon rundll32 setlocal setx shift tar tracerpt typeperf tzutil verify vssadmin waitfor wscript wusa ssh-keygen');
const PS = words(`Set-Alias Set-Variable Remove-Variable New-Object Add-Type Measure-Command Start-Job Get-Job Receive-Job Stop-Process New-Service Set-ItemProperty New-ItemProperty Remove-ItemProperty Join-Path Split-Path Resolve-Path Set-Acl
  ConvertFrom-Json ConvertFrom-Csv Export-Clixml Write-Warning Write-Verbose Invoke-RestMethod Invoke-Expression New-CimSession Exit-PSSession Enable-PSRemoting Test-WSMan Reset-ComputerMachinePassword Remove-Computer Checkpoint-Computer
  Start-Transcript Unblock-File Compress-Archive Expand-Archive Register-ScheduledTask Start-ScheduledTask New-ScheduledTaskAction Get-NetIPInterface Rename-NetAdapter Set-NetAdapter Get-NetFirewallPortFilter Get-DnsClient Set-SmbShare New-SmbMapping
  Remove-LocalUser Remove-LocalGroupMember Format-Volume New-Partition Get-WindowsOptionalFeature Get-MpComputerStatus Set-MpPreference Start-MpScan Add-Printer Get-PrintJob Install-Module Find-Module New-SelfSignedCertificate Get-AppLockerPolicy`);
const DC = words(`Remove-GPO Backup-GPO Restore-GPO Get-GPRegistryValue Set-GPRegistryValue Get-GPPermission Add-DnsServerPrimaryZone Remove-DnsServerZone Set-DnsServerScavenging Get-DnsServerRootHint Get-WindowsFeature`);
{
  const { env } = fresh();
  ['SRV-DC1', 'PC-01'].forEach(dev => {
    CMD.forEach(c => { const o = text(open(env, dev, 'cmd').exec(c)); ok(!NR.test(o), dev + ' cmd : « ' + c + ' » existe'); });
    PS.forEach(c => { const o = text(open(env, dev, 'ps').exec(c)); ok(!NR.test(o), dev + ' PowerShell : « ' + c + ' » existe'); });
  });
  DC.forEach(c => { ok(!NR.test(text(open(env, 'SRV-DC1', 'ps').exec(c))), 'SRV-DC1 : « ' + c + ' » existe'); ok(NR.test(text(open(env, 'PC-01', 'ps').exec(c))), 'PC-01 (sans le rôle) : « ' + c + ' » n’est pas reconnu'); });
  ['Get-BitLockerVolume'].forEach(c => { ok(NOTE.test(text(open(env, 'PC-01', 'ps').exec(c))), 'poste : « ' + c + ' » non gérée'); ok(NR.test(text(open(env, 'SRV-DC1', 'ps').exec(c))), 'serveur sans la fonctionnalité BitLocker : « ' + c + ' » n’est pas reconnu'); });
  /* ---------------------------------------------------------------- 2. contre-exemples */
  ['telnet', 'tftp', 'dcpromoo', 'vssadmim', 'zzz'].forEach(c => ok(NR.test(text(open(env, 'PC-01', 'cmd').exec(c))), 'cmd : « ' + c + ' » n’est pas reconnu'));
  ['Get-Transcript', 'Get-Error', 'Start-Jobb', 'Get-DhcpLease', 'Restart-NetworkAdapter'].forEach(c => ok(NR.test(text(open(env, 'PC-01', 'ps').exec(c))), 'PowerShell 5.1 : « ' + c + ' » n’est pas reconnu'));
  /* catalogue : pas de doublon, rien d'émulé dedans */
  const K = SIM.emu.REAL_CATALOG, all = K.ps.concat(K.psClient, ...Object.values(K.role)).map(x => x.toLowerCase()), em = new Set(SIM.emu.win.psCmdlets.map(x => x.toLowerCase()));
  ok(new Set(K.ps.map(x => x.toLowerCase())).size === K.ps.length, 'catalogue PowerShell sans doublon'); ok(!all.some(x => em.has(x)), 'aucune applet émulée ne reste dans le catalogue'); ok(!K.cmd.some(x => SIM.emu.win.cmds[x]), 'aucune commande émulée ne reste dans le catalogue');
}

/* ---------------------------------------------------------------- 3. comportement */
{ /* cmd */
  const { env } = fresh(); const s = open(env, 'PC-01', 'cmd'); const at = s.cwd;
  ok(/850$/.test(text(s.exec('chcp'))), 'chcp : 850 par défaut'); s.exec('chcp 65001'); ok(/65001$/.test(text(s.exec('chcp'))), 'chcp 65001 retenu'); ok(/incorrecte/.test(text(s.exec('chcp 12'))), 'chcp 12 refusé');
  ok(text(s.exec('rem ceci est un commentaire')) === '', 'rem n’affiche rien'); s.exec('pushd C:\\Windows'); ok(s.cwd === 'C:\\Windows', 'pushd change de dossier'); s.exec('popd'); ok(s.cwd === at, 'popd revient'); ok(text(s.exec('popd')) === '' && s.cwd === at, 'popd pile vide : rien');
  ok(/introuvable/.test(text(s.exec('pushd C:\\Nexistepas'))) && s.cwd === at, 'pushd vers un dossier absent'); ok(NOTE.test(text(s.exec('gpresult /h c:\\r.html'))), 'gpresult /h : dit qu’il n’écrit pas de fichier');
}
{ /* réseau */
  const { W, env } = fresh(); const s = open(env, 'PC-01', 'ps'); const d = W.d('PC-01'), n = Object.keys(d.ifaces)[0];
  s.exec('Push-Location C:\\Windows'); ok(s.cwd === 'C:\\Windows', 'Push-Location'); s.exec('Pop-Location'); ok(s.cwd !== 'C:\\Windows', 'Pop-Location');
  ok(/Zzz/.test(text(s.exec('Restart-NetAdapter -Name Zzz'))) , 'Restart-NetAdapter : carte inconnue refusée'); const r = s.exec('Restart-NetAdapter -Name "' + n + '"'); ok(r.mutated && d.ifaces[n].up !== false, 'Restart-NetAdapter : la carte est de nouveau active (' + n + ')');
  ok(/DomainAuthenticated/.test(text(s.exec('Set-NetConnectionProfile -InterfaceAlias "' + n + '" -NetworkCategory Public'))), 'profil : réseau de domaine non modifiable'); d.ifaces[n].fwProfile = 'public';
  s.exec('Set-NetConnectionProfile -InterfaceAlias "' + n + '" -NetworkCategory Private'); ok(d.ifaces[n].fwProfile === 'private' && /Private/.test(text(s.exec('Get-NetConnectionProfile'))), 'profil : Public → Private'); ok(/DomainAuthenticated/.test(text(s.exec('Set-NetConnectionProfile -NetworkCategory DomainAuthenticated'))) && d.ifaces[n].fwProfile === 'private', 'profil : DomainAuthenticated ne se choisit pas');
  const low = open(env, 'PC-01', 'ps', { elevated: false, user: 'tssr' }); ok(/Accès refusé/.test(text(low.exec('Set-NetConnectionProfile -NetworkCategory Private'))), 'profil : refus sans élévation');
  s.exec('New-NetFirewallRule -DisplayName "Essai A" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow'); const nb = d.win.fw.rules.length; s.exec('Remove-NetFirewallRule -DisplayName "Essai A"'); ok(d.win.fw.rules.length === nb - 1 && !d.win.fw.rules.some(x => x.name === 'Essai A'), 'Remove-NetFirewallRule retire la règle, elle seule');
  ok(NOTE.test(text(s.exec('Remove-NetFirewallRule'))) && d.win.fw.rules.length === nb - 1, 'Remove-NetFirewallRule sans critère : ne supprime rien'); ok(/Aucune règle/.test(text(s.exec('Remove-NetFirewallRule -DisplayName "Essai A"'))), 'Remove-NetFirewallRule : règle absente');
}
{ /* DHCP */
  const { W, env } = fresh(); const srv = W.byId ? null : null; const id = Object.keys(W.dev || W.devices || {}).concat(['SRV-DC1', 'SRV-DHCP']).find(x => { try { const q = W.d(x); return q && q.win && q.win.dhcp && q.win.dhcp.scopes.length; } catch (e) { return false; } });
  const d = W.d(id), sc = d.win.dhcp.scopes[0], s = open(env, id, 'ps'); const base = sc.net.split('.').slice(0, 3).join('.');
  sc._leases = { 'AA-BB-CC-DD-EE-01': { ip: base + '.121', name: 'pc-essai', mac: 'AA-BB-CC-DD-EE-01', expires: 3600, type: 'DHCP' } };
  let o = text(s.exec('Get-DhcpServerv4Lease -ScopeId ' + sc.id)); ok(o.indexOf(base + '.121') >= 0 && /pc-essai/.test(o) && /aa-bb-cc-dd-ee-01/.test(o), 'baux : adresse IP, MAC et nom à leur place');
  const n0 = (sc.reservations || []).length; s.exec('Add-DhcpServerv4Reservation -ScopeId ' + sc.id + ' -IPAddress ' + base + '.121 -ClientId aabbccddee01 -Name essai'); ok(sc.reservations.length === n0 + 1 && sc.reservations[n0].mac === 'AA-BB-CC-DD-EE-01', 'réservation ajoutée, MAC normalisée');
  ok(/ActiveReservation/.test(text(s.exec('Get-DhcpServerv4Lease -ScopeId ' + sc.id + ' | Format-List'))), 'bail réservé : ActiveReservation');
  ok(/déjà utilisé/.test(text(s.exec('Add-DhcpServerv4Reservation -ScopeId ' + sc.id + ' -IPAddress ' + base + '.121 -ClientId aabbccddee02'))), 'réservation en double refusée'); ok(/n’appartient pas/.test(text(s.exec('Add-DhcpServerv4Reservation -ScopeId ' + sc.id + ' -IPAddress 172.31.0.9 -ClientId aabbccddee03'))), 'réservation hors étendue refusée');
  ok(/introuvable/.test(text(s.exec('Add-DhcpServerv4Reservation -ScopeId 9.9.9.0 -IPAddress 9.9.9.9 -ClientId aabbccddee03'))), 'étendue inconnue refusée'); ok(sc.reservations.length === n0 + 1, 'aucun refus n’a écrit de réservation');
  s.exec('Remove-DhcpServerv4Reservation -IPAddress ' + base + '.121'); ok(sc.reservations.length === n0, 'réservation supprimée'); s.exec('Remove-DhcpServerv4Lease -IPAddress ' + base + '.121'); ok(!Object.keys(sc._leases).length, 'bail supprimé');
}
{ /* DNS */
  const { W, env } = fresh(); const d = W.d('SRV-DC1'), D = d.win.dns, s = open(env, 'SRV-DC1', 'ps'), f0 = (D.forwarders || []).slice();
  s.exec('Add-DnsServerForwarder -IPAddress 9.9.9.9'); ok(D.forwarders.length === f0.length + 1, 'redirecteur ajouté'); s.exec('Remove-DnsServerForwarder -IPAddress 9.9.9.9 -Force'); ok(D.forwarders.join() === f0.join(), 'redirecteur retiré'); ok(/introuvable/.test(text(s.exec('Remove-DnsServerForwarder -IPAddress 9.9.9.9 -Force'))), 'redirecteur absent');
  const z = D.zones.find(x => x.name === 'toulouse.local'), rz = D.zones.find(x => /in-addr/.test(x.name)); s.exec('Add-DnsServerResourceRecordCName -ZoneName toulouse.local -Name aide -HostNameAlias srv-fic.toulouse.local'); ok(z.records.some(r => r.name === 'aide' && r.type === 'CNAME' && r.data === 'srv-fic.toulouse.local.'), 'alias créé avec le point final');
  ok(/10\.10\.10\.20/.test(text(open(env, 'PC-01', 'cmd').exec('nslookup aide.toulouse.local'))), 'l’alias se résout depuis un poste'); ok(/existe déjà/.test(text(s.exec('Add-DnsServerResourceRecordCName -ZoneName toulouse.local -Name aide -HostNameAlias srv-web.toulouse.local'))), 'alias en double refusé'); ok(/introuvable/.test(text(s.exec('Add-DnsServerResourceRecordCName -ZoneName zz.local -Name a -HostNameAlias b.zz.local'))), 'zone inconnue');
  s.exec('Add-DnsServerResourceRecordPtr -ZoneName ' + rz.name + ' -Name 199 -PtrDomainName essai.toulouse.local'); ok(rz.records.some(r => r.name === '199' && r.type === 'PTR' && r.id === '199|PTR'), 'pointeur créé');
  ok(/Accès refusé/.test(text(open(env, 'SRV-DC1', 'ps', { elevated: false }).exec('Add-DnsServerForwarder -IPAddress 1.1.1.1'))), 'DNS : refus sans élévation');
}
{ /* journaux */
  const { W, env } = fresh(); const s = open(env, 'SRV-DC1', 'ps'); ok(/n’existe pas/.test(text(s.exec('Clear-EventLog -LogName Zzz'))), 'Clear-EventLog : journal inconnu'); const r = s.exec('Clear-EventLog -LogName System'); ok(r.danger === 'logclear', 'Clear-EventLog compte comme un effacement de preuves au barème'); void W;
}
console.log('\nreal-catalog : ' + fails + ' échec(s)'); process.exit(fails ? 1 : 0);
