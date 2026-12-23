/* Commandes de diagnostic en lecture seule, calculées depuis l'état du monde :
   - PowerShell : Get-NetRoute, Get-NetNeighbor, Get-DhcpServerv4ScopeStatistics, Get-DhcpServerInDC, Get-ADDefaultDomainPasswordPolicy, Get-ADForest ; Invoke-GPUpdate (actualise la stratégie d'une machine) ;
   - cmd : netdom query fsmo (libellés relevés sur une capture publiée d'un Windows Server en français). */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, AD = SIM.ad, WIN = SIM.win, E = SIM.emu, W_ = E.win, K = W_.psKit, C = W_.cmds; const lc = s => String(s).toLowerCase();
const wild = (p, v) => new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(v);
const pick = (rows, P, map) => rows.filter(o => Object.keys(map).every(k => P[k] === undefined || K.listOf(P[k]).some(x => wild(x, String(o[map[k]])))));

['get-netroute', 'get-netneighbor', 'get-adforest', 'get-addefaultdomainpasswordpolicy', 'invoke-gpupdate', 'get-dhcpserverindc', 'get-dhcpserverv4scopestatistics'].forEach(K.unlist);   /* ne sont plus « non gérées » */

/* ------------------------------------------------------------------ réseau */
U.av('ps-netroute-metric', 'Get-NetRoute : métriques affichées (256 pour un réseau direct, 0 ou 256 pour la passerelle, 25 pour l’interface) : valeurs usuelles, non relevées sur ces machines.');
K.def('Get-NetRoute', { p: ['destinationprefix', 'nexthop', 'interfacealias', 'interfaceindex', 'addressfamily'], pos: ['destinationprefix'], sw: [] }, (ctx, P) => {
  const d = ctx.d, W = ctx.W, names = W_.ifaceNames(d), l3 = N.l3up(W, d), rows = []; const idx = n => 6 + names.indexOf(n);
  const add = (net, mask, nh, ifn, metric) => { const o = { __t: 'netroute', ifIndex: idx(ifn), DestinationPrefix: net + '/' + U.mask2len(mask), NextHop: nh, RouteMetric: metric, ifMetric: 25, PolicyStore: 'ActiveStore', InterfaceAlias: ifn, InterfaceIndex: idx(ifn), AddressFamily: 'IPv4' }; if (!rows.some(x => x.DestinationPrefix === o.DestinationPrefix && x.NextHop === nh && x.ifIndex === o.ifIndex)) rows.push(o); };
  N.routes(W, d).forEach(r => add(r.net, r.mask, r.nh || '0.0.0.0', r.iface, r.nh ? (((N.effCfg(d, r.iface) || {}).mode === 'dhcp') ? 0 : 256) : 256));
  l3.forEach(x => { add(x.ip, '255.255.255.255', '0.0.0.0', x.name, 256); add(U.bcast(x.ip, x.mask), '255.255.255.255', '0.0.0.0', x.name, 256); add('224.0.0.0', '240.0.0.0', '0.0.0.0', x.name, 256); add('255.255.255.255', '255.255.255.255', '0.0.0.0', x.name, 256); });
  const v6 = lc(P.addressfamily || '') === 'ipv6'; rows.sort((a, b) => U.ip2n(b.DestinationPrefix.split('/')[0]) - U.ip2n(a.DestinationPrefix.split('/')[0]));
  const out = v6 ? [] : pick(rows, P, { destinationprefix: 'DestinationPrefix', nexthop: 'NextHop', interfacealias: 'InterfaceAlias', interfaceindex: 'ifIndex' });
  if (!out.length && P.destinationprefix !== undefined) return { err: K.psError(ctx.name, 'Aucun objet MSFT_NetRoute correspondant n’a été trouvé par la requête CIM.', 'ObjectNotFound: (MSFT_NetRoute:String) [Get-NetRoute], CimJobException', 'CmdletizationQuery_NotFound_DestinationPrefix,Get-NetRoute', ctx.text) };
  return { objs: out, table: ['ifIndex', 'DestinationPrefix', 'NextHop', 'RouteMetric', 'ifMetric', 'PolicyStore'] };
});
K.def('Get-NetNeighbor', { p: ['ipaddress', 'interfacealias', 'interfaceindex', 'state', 'addressfamily', 'linklayeraddress'], pos: ['ipaddress'], sw: [] }, (ctx, P) => {
  const d = ctx.d, names = W_.ifaceNames(d), rows = [];
  N.l3up(ctx.W, d).forEach(l => {
    const add = (ip, mac, st) => rows.push({ __t: 'neigh', ifIndex: 6 + names.indexOf(l.name), IPAddress: ip, LinkLayerAddress: mac, State: st, PolicyStore: 'ActiveStore', InterfaceAlias: l.name });
    Object.keys(d._rt.arp || {}).filter(ip => U.inNet(ip, l.ip, l.mask)).forEach(ip => { const a = d._rt.arp[ip]; add(ip, E.macDash(a.mac).toUpperCase(), ctx.W.clock.elapsed - (a.t || 0) < 45 ? 'Reachable' : 'Stale'); });
    add(U.bcast(l.ip, l.mask), 'FF-FF-FF-FF-FF-FF', 'Permanent'); add('224.0.0.22', '01-00-5E-00-00-16', 'Permanent'); add('224.0.0.251', '01-00-5E-00-00-FB', 'Permanent'); add('255.255.255.255', 'FF-FF-FF-FF-FF-FF', 'Permanent');
  });
  const out = lc(P.addressfamily || '') === 'ipv6' ? [] : pick(rows, P, { ipaddress: 'IPAddress', interfacealias: 'InterfaceAlias', interfaceindex: 'ifIndex', state: 'State', linklayeraddress: 'LinkLayerAddress' });
  return { objs: out.sort((a, b) => U.ip2n(b.IPAddress) - U.ip2n(a.IPAddress)), table: ['ifIndex', 'IPAddress', 'LinkLayerAddress', 'State', 'PolicyStore'] };
});

/* ------------------------------------------------------------------ DHCP */
const dhcp = ctx => { const d = ctx.d; if (!d.win.dhcp) return { err: K.notRecognized(ctx) }; if (!WIN.svcRunning(d, 'DHCPServer')) return { err: K.psError(ctx.name, 'Impossible de se connecter au serveur DHCP sur le port RPC (le service DHCP Server n’est pas démarré).', 'NotSpecified: (:) [' + ctx.name + '], CimException', 'WIN32 1722,' + ctx.name, ctx.text) }; return null; };
U.av('ps-dhcp-stats', 'Get-DhcpServerv4ScopeStatistics : adresses libres = plage moins les exclusions et les adresses en service ; une réservation déjà utilisée est comptée en service, pas en réservée.');
K.def('Get-DhcpServerv4ScopeStatistics', { p: ['scopeid', 'computername'], pos: ['scopeid'], sw: [] }, (ctx, P) => {
  const e = dhcp(ctx); if (e) return e; const sc = ctx.d.win.dhcp.scopes.filter(x => P.scopeid === undefined || K.listOf(P.scopeid).map(String).indexOf(x.id) >= 0);
  if (!sc.length && P.scopeid !== undefined) return { err: K.psError(ctx.name, 'L’étendue ' + P.scopeid + ' est introuvable sur le serveur DHCP ' + lc(ctx.d.name) + '.', 'ObjectNotFound: (' + P.scopeid + ':root/Microsoft/...ScopeStatistics) [' + ctx.name + '], CimException', 'DHCP 20005,' + ctx.name, ctx.text) };
  return { objs: sc.map(s => {
    const s0 = U.ip2n(s.start), s1 = U.ip2n(s.end), inPool = ip => { const n = U.ip2n(ip); return n >= s0 && n <= s1 && !(s.exclusions || []).some(x => U.ipInRange(ip, x.start, x.end)); };
    let size = 0; for (let n = s0; n <= s1; n++) if (!(s.exclusions || []).some(x => n >= U.ip2n(x.start) && n <= U.ip2n(x.end))) size++;
    const used = new Set(Object.keys(s._leases || {}).map(k => s._leases[k].ip)), resa = (s.reservations || []).map(r => r.ip).filter(ip => !used.has(ip));
    const inUse = used.size, free = Math.max(0, size - [...used].filter(inPool).length - resa.filter(inPool).length), tot = inUse + free + resa.length;
    return { __t: 'dhcpstat', ScopeId: s.id, Free: free, InUse: inUse, PercentageInUse: tot ? +(100 * inUse / tot).toFixed(6) : 0, Reserved: resa.length, Pending: 0, SuperscopeName: '' };
  }), table: ['ScopeId', 'Free', 'InUse', 'PercentageInUse', 'Reserved', 'Pending', 'SuperscopeName'], fmt: { PercentageInUse: v => String(v).replace('.', ',') } };
});
K.def('Get-DhcpServerInDC', { p: [], pos: [], sw: [] }, ctx => {
  const e = K.adCtx(ctx); if (e.err) return e;
  return { objs: Object.keys(ctx.W.dev).map(k => ctx.W.dev[k]).filter(d => d.win && d.win.dhcp && d.win.dhcp.authorized && lc(d.win.domain || '') === lc(e.A.domain)).map(d => ({ __t: 'dhcpdc', IPAddress: (N.l3(ctx.W, d)[0] || {}).ip || '', DnsName: lc(d.name) + '.' + e.A.domain })), table: ['IPAddress', 'DnsName'] };
});

/* ------------------------------------------------------------------ Active Directory */
const ts = min => { min = +min || 0; const d = Math.floor(min / 1440); return (d ? d + '.' : '') + U.pad2(Math.floor(min % 1440 / 60)) + ':' + U.pad2(min % 60) + ':00'; };
const root = A => 'DC=' + A.domain.split('.').join(',DC=');
K.def('Get-ADDefaultDomainPasswordPolicy', { p: ['identity', 'server', 'current'], pos: ['identity'], sw: [] }, ctx => {
  const c = K.adCtx(ctx); if (c.err) return c; const p = AD.passwordPolicy(ctx.W, c.A);
  return { objs: [{ __t: 'pwdpol', ComplexityEnabled: !!p.complexity, DistinguishedName: root(c.A), LockoutDuration: ts(p.lockoutDurationMin), LockoutObservationWindow: ts(p.lockoutWindowMin === undefined ? p.lockoutDurationMin : p.lockoutWindowMin), LockoutThreshold: +p.lockoutThreshold || 0, MaxPasswordAge: ts((+p.maxPwdAgeDays || 0) * 1440), MinPasswordAge: ts((+p.minPwdAgeDays || 0) * 1440), MinPasswordLength: +p.minPwdLen || 0, objectClass: ['domainDNS'], PasswordHistoryCount: +p.history || 0, ReversibleEncryptionEnabled: !!p.reversible }] };
});
K.LISTS.add('pwdpol'); K.LISTS.add('adforest');
const owner = (W, A) => { const d = AD.dcs(W, A.domain).find(AD.isPdc) || AD.dcs(W, A.domain)[0]; return d.name + '.' + A.domain; };
U.av('ps-adforest', 'Get-ADForest : sous-ensemble des propriétés réelles (ForestMode déduit du niveau fonctionnel du monde simulé).');
K.def('Get-ADForest', { p: ['identity', 'server', 'current'], pos: ['identity'], sw: [] }, ctx => {
  const c = K.adCtx(ctx); if (c.err) return c; const A = c.A, dcs = AD.dcs(ctx.W, A.domain).map(d => d.name + '.' + A.domain);
  return { objs: [{ __t: 'adforest', DomainNamingMaster: owner(ctx.W, A), Domains: [A.domain], ForestMode: String(A.forestLevel || '').replace(/ /g, '').replace(/^WindowsServer/, 'Windows') + 'Forest', GlobalCatalogs: dcs, Name: A.domain, PartitionsContainer: 'CN=Partitions,CN=Configuration,' + root(A), RootDomain: A.domain, SchemaMaster: owner(ctx.W, A), Sites: ['Default-First-Site-Name'] }] };
});
U.av('ps-invoke-gpupdate', 'Invoke-GPUpdate : la vraie applet crée une tâche planifiée sur la machine visée et rend la main sans rien afficher ; ici l’actualisation est faite aussitôt. Texte de l’échec à distance reconstitué.');
K.def('Invoke-GPUpdate', { p: ['computer', 'target', 'randomdelayinminutes'], pos: ['computer'], sw: ['force', 'boot', 'logoff', 'asjob'] }, (ctx, P) => {
  const W = ctx.W, me = ctx.d, dom = me.win.domain; if (!me.win.ad && me.id !== 'PC-ADM') return { err: K.notRecognized(ctx) }; const name = String(P.computer === undefined ? me.name : P.computer).split('.')[0];
  const d = Object.keys(W.dev).map(k => W.dev[k]).find(x => x.kind === 'win' && lc(x.name) === lc(name) && lc(x.win.domain || '') === lc(dom || '')); let ok = !!d;
  if (d && d.id !== me.id) { const r = N.resolve(W, me.id, d.name + '.' + dom, { noCache: true }); ok = r.ok && N.connect(W, me.id, r.ip, 'tcp', 135).state === 'open'; }
  if (!ok) return { err: K.psError(ctx.name, 'L’ordinateur « ' + name + ' » ne répond pas. L’ordinateur cible est éteint, ou les règles de pare-feu « Gestion à distance des tâches planifiées » sont désactivées.', 'OperationTimeout: (:) [Invoke-GPUpdate], ArgumentException', 'COMException,Microsoft.GroupPolicy.Commands.InvokeGPUpdateCommand', ctx.text) };
  const tg = lc(P.target || ''); AD.applyGP(W, d.id, W_.sessionUser(d), { logon: false, computer: tg !== 'user', user: tg !== 'computer' }); ctx.s.env.advance(3); ctx.s.env.touch('gpupdate'); return { objs: [], mutated: true };
});

/* ------------------------------------------------------------------ netdom query fsmo */
const isTool = d => d.win.ad || (d.win.features && d.win.features['AD-Domain-Services']) || d.id === 'PC-ADM';
C.netdom = (s, a, o, r) => {
  const w = a.filter(x => x[0] !== '/').map(lc); if (!isTool(s.d)) { o.e('\'netdom\' n’est pas reconnu en tant que commande interne'); o.e('ou externe, un programme exécutable ou un fichier de commandes.'); r.ok = false; return; }
  if (w[0] !== 'query' || w[1] !== 'fsmo') { o.w(U.av('netdom-unsupported', 'Commande réelle non gérée par le simulateur sous cette forme. Gérée ici : netdom query fsmo.')); r.ok = false; return; }
  const c = K.adCtx({ s, d: s.d, W: s.W, name: 'netdom', text: 'netdom' }); if (c.err) { o.e('Le domaine spécifié n’existe pas ou n’a pas pu être contacté.'); o.blank(); o.e('La commande ne s’est pas terminée correctement.'); r.ok = false; return; }
  const who = owner(s.W, c.A); ['Contrôleur de schéma', 'Maître des noms de domaine', 'Contrôleur domaine princip.', 'Gestionnaire du pool RID', 'Maître d’infrastructure'].forEach(x => o.l(E.padR(x, 28) + who)); o.l('L’opération s’est bien déroulée.'); o.blank();
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
