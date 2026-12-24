/* Commandes de diagnostic en lecture seule : chaque sortie suit l'état du monde (src/emu/17c-diag.js, show interfaces status err-disabled). */
const S = require('./load')(); const T = require('./term')(S);
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('ÉCHEC ' + m); } };
const run = (e, d, c, mode) => S.emu.openWinShell(e, d, { mode: mode || 'ps', elevated: true, user: 'Administrateur' }).exec(c).out.map(x => x.t).join('\n');
const fresh = () => { const W = S.buildHealthyWorld({ seed: 7 }); return { W, e: T.mk(W) }; };

{ const { W, e } = fresh(); const PC = W.d('PC-01');
  const gw = () => run(e, 'PC-01', '(Get-NetRoute -DestinationPrefix 0.0.0.0/0).NextHop').trim(); ok(gw() === '10.10.20.1', 'Get-NetRoute : passerelle du poste (' + gw() + ')');
  ok(/10\.10\.20\.0\/24\s+0\.0\.0\.0/.test(run(e, 'PC-01', 'Get-NetRoute')), 'Get-NetRoute : réseau direct');
  ok(!/10\.10\.20\.1 /.test(run(e, 'PC-01', 'Get-NetNeighbor -State Reachable')), 'Get-NetNeighbor : rien de résolu avant le premier échange');
  run(e, 'PC-01', 'ping 10.10.20.1', 'cmd'); ok(/10\.10\.20\.1\s+([0-9A-F]{2}-){5}[0-9A-F]{2}\s+Reachable/.test(run(e, 'PC-01', 'Get-NetNeighbor')), 'Get-NetNeighbor : passerelle apprise après un ping');
  run(e, 'PC-01', 'ipconfig /release', 'cmd'); const r = run(e, 'PC-01', 'Get-NetRoute -DestinationPrefix 0.0.0.0/0'); ok(/MSFT_NetRoute/.test(r), 'Get-NetRoute : plus de passerelle après une libération du bail');
  ok(/n’est pas reconnu/.test(run(e, 'PC-01', 'Get-ADForest')) && /n’est pas reconnu/.test(run(e, 'PC-01', 'netdom query fsmo', 'cmd')) && /n’est pas reconnu/.test(run(e, 'PC-01', 'Get-DhcpServerv4ScopeStatistics')), 'outils de rôle absents d’un poste');
}
{ const { W, e } = fresh(); const dc = W.d('SRV-DC1'), sc = dc.win.dhcp.scopes[0]; const stat = p => run(e, 'SRV-DC1', '(Get-DhcpServerv4ScopeStatistics -ScopeId ' + sc.id + ').' + p).trim();
  const free = +stat('Free'), used = +stat('InUse'); ok(used === Object.keys(sc._leases || {}).length, 'statistiques DHCP : adresses en service'); ok(free > 0, 'statistiques DHCP : adresses libres');
  const last = S.U.ip2n(sc.end); sc.end = S.U.n2ip(last - 20); ok(+stat('Free') === free - 10, 'statistiques DHCP : plage raccourcie de 20 adresses, dont 10 déjà exclues (' + stat('Free') + ' / ' + free + ')');
  ok(/10\.10\.10\.10\s+srv-dc1\.toulouse\.local/.test(run(e, 'SRV-DC1', 'Get-DhcpServerInDC')), 'Get-DhcpServerInDC : serveur autorisé'); dc.win.dhcp.authorized = false; ok(!/srv-dc1/.test(run(e, 'SRV-DC1', 'Get-DhcpServerInDC')), 'Get-DhcpServerInDC : autorisation retirée');
  ok(/LockoutThreshold\s+: 5/.test(run(e, 'SRV-DC1', 'Get-ADDefaultDomainPasswordPolicy')) && /MaxPasswordAge\s+: 90\.00:00:00/.test(run(e, 'SRV-DC1', 'Get-ADDefaultDomainPasswordPolicy')), 'stratégie de mot de passe du domaine');
  ok(/SchemaMaster\s+: SRV-DC1\.toulouse\.local/.test(run(e, 'SRV-DC1', 'Get-ADForest')), 'Get-ADForest'); const f = run(e, 'SRV-DC1', 'netdom query fsmo', 'cmd'); ok((f.match(/SRV-DC1\.toulouse\.local/g) || []).length === 5 && /bien déroulée/.test(f), 'netdom query fsmo : cinq rôles');
  ok(/non gérée/.test(run(e, 'SRV-DC1', 'netdom join x', 'cmd')), 'netdom join : annoncé non géré');
  ok(run(e, 'SRV-DC1', 'Invoke-GPUpdate -Force').trim() === '', 'Invoke-GPUpdate : muet quand il réussit'); ok(/ne répond pas/.test(run(e, 'SRV-DC1', 'Invoke-GPUpdate -Computer PC-99')), 'Invoke-GPUpdate : machine inconnue');
}
{ const { W, e } = fresh(); const sw = W.d('SW-T2'); const ios = c => { const sh = S.emu.openIos(e, 'SW-T2', { via: 'console' }); sh.exec('enable'); return sh.exec(c).out.map(x => x.t).join('\n'); };
  ok(ios('show interfaces status err-disabled').trim() === '', 'show interfaces status err-disabled : muet sur un commutateur sain'); sw.ports['FastEthernet0/2'].errdisabled = true; const t = ios('show interfaces status err-disabled');
  ok(/^Port +Name +Status +Reason +Err-disabled Vlans$/m.test(t) && /^Fa0\/2 .*err-disabled psecure-violation$/m.test(t), 'show interfaces status err-disabled : port coupé et sa cause\n' + t); ok(/All possible debugging has been turned off/.test(ios('undebug all')) && /All possible debugging/.test(ios('u all')), 'undebug all et son abréviation');
}
console.log(n + ' contrôles, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
