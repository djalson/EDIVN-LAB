/* Commandes et applets Windows usuelles ajoutées après l'audit : chcp, rem, pushd / popd, Restart-NetAdapter, Set-NetConnectionProfile, réservations et baux DHCP, redirecteurs, alias et pointeurs DNS, Clear-EventLog.
   Elles agissent sur le même état que les consoles graphiques (65-app-dhcp.js, 66-app-dns.js, 62-app-net.js). */
(function (g) {
'use strict';
const SIM = g.SIM; const U = SIM.U; const E = SIM.emu; const W_ = E.win; const K = W_.psKit; const WIN = SIM.win; const C = W_.cmds; const lc = s => String(s).toLowerCase();

/* ------------------------------------------------------------------ cmd */
U.av('cmd-chcp', 'chcp : « Page de codes active : 850 » (console française) et message d’erreur « Page de codes incorrecte » reconstitués de mémoire ; changer de page n’a pas d’effet sur l’affichage du simulateur.');
C.chcp = (s, a, o, r) => {
  if (!a.length) { o.l('Page de codes active : ' + (s.codepage || 850)); return; }
  if (!/^\d+$/.test(a[0])) { o.l('Format de paramètre incorrect - ' + a[0], 'e'); r.ok = false; return; }
  if (['437', '850', '858', '1250', '1252', '65001'].indexOf(a[0]) < 0) { o.l('Page de codes incorrecte', 'e'); r.ok = false; return; }
  s.codepage = +a[0]; o.l('Page de codes active : ' + a[0]);
};
C.rem = () => ({ ok: true });
const push = (s, to) => { const p = W_.normPath(s.cwd, to); const node = W_.dirNode(s.W, s.d, p); if (!node) return 'none'; if (!(W_.localRights(s.W, s.d, p) & 1)) return 'denied'; (s.dirStack = s.dirStack || []).push(s.cwd); s.cwd = node.name.length === 2 ? node.name + '\\' : node.name; return null; };
C.pushd = (s, a, o, r) => {
  if (!a.length) { (s.dirStack || []).slice().reverse().forEach(x => o.l(x)); return; }
  if (/^\\\\/.test(a[0])) { o.l('Le simulateur ne gère pas pushd vers un partage réseau : utilise net use.', 'w'); r.ok = false; return; }
  const e = push(s, a.join(' ')); if (e) { o.l(e === 'denied' ? 'Accès refusé.' : 'Le chemin d’accès spécifié est introuvable.', 'e'); r.ok = false; }
};
C.popd = s => { if (s.dirStack && s.dirStack.length) s.cwd = s.dirStack.pop(); };   /* pile vide : cmd ne dit rien */

/* ------------------------------------------------------------------ PowerShell */
const denied = ctx => ({ err: K.psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'WIN32 5,' + ctx.name, ctx.text) });
const bad = (ctx, msg, cat, id) => ({ err: K.psError(ctx.name, msg, (cat || 'InvalidArgument') + ': (:) [' + ctx.name + '], CimException', id + ',' + ctx.name, ctx.text) });
const role = (ctx, r, svc) => { const d = ctx.d; if (!d.win[r]) return { err: K.notRecognized(ctx) }; if (!WIN.svcRunning(d, svc)) return bad(ctx, 'Impossible de se connecter au service sur ' + d.name + ' : il n’est pas démarré.', 'NotSpecified', 'WIN32 1722'); if (!ctx.s.elevated) return denied(ctx); return null; };
const done = (ctx, what) => { ctx.s.env.touch(what); return { objs: [], mutated: true }; };
const missing = (ctx, P, need) => { const k = need.find(x => P[x[0]] === undefined); return k ? K.badArg(ctx, 'le paramètre -' + k[1] + ' est obligatoire') : null; };

K.def('Push-Location', { p: ['path'], pos: ['path'], sw: [] }, (ctx, P) => {
  const e = push(ctx.s, String(P.path || '.')); if (e) return { err: K.psError(ctx.name, 'Impossible de trouver le chemin d’accès « ' + W_.normPath(ctx.s.cwd, String(P.path)) + ' », car il n’existe pas.', 'ObjectNotFound: (' + P.path + ':String) [Push-Location], ItemNotFoundException', 'PathNotFound,Microsoft.PowerShell.Commands.PushLocationCommand', ctx.text) }; return { objs: [] };
});
K.def('Pop-Location', { p: [], pos: [], sw: [] }, ctx => { C.popd(ctx.s); return { objs: [] }; });

/* redémarrer une carte : coupure puis remise en service, comme Disable- puis Enable-NetAdapter ; la détection de réseau (NLA) reclasse le profil au retour du lien */
K.def('Restart-NetAdapter', { p: ['name'], pos: ['name'], sw: ['passthru', 'confirm'] }, (ctx, P) => {
  if (P.name === undefined) return K.badArg(ctx, 'le paramètre -Name est obligatoire');
  const off = K.run('disable-netadapter', ctx, P); if (off.err) return off; const on = K.run('enable-netadapter', ctx, P); WIN.recalcProfile(ctx.W, ctx.d.id); ctx.s.env.touch('nic'); return on;
});
U.av('ps-set-netconnectionprofile', 'Set-NetConnectionProfile : refus de changer un réseau authentifié par le domaine, ou de choisir DomainAuthenticated à la main (Windows le décide seul, d’après Microsoft Learn) ; texte français de l’erreur reconstitué.');
K.def('Set-NetConnectionProfile', { p: ['interfacealias', 'interfaceindex', 'name', 'networkcategory'], pos: [], sw: ['confirm'] }, (ctx, P) => {
  const d = ctx.d; if (!ctx.s.elevated) return denied(ctx); const cat = lc(P.networkcategory === undefined ? '' : P.networkcategory);
  if (['public', 'private', 'domainauthenticated'].indexOf(cat) < 0) return K.badArg(ctx, 'le paramètre -NetworkCategory attend Private ou Public');
  const all = W_.ifaceNames(d).filter(n => SIM.net.linkUp(ctx.W, d, n)); let names = P.interfacealias !== undefined ? all.filter(n => lc(n) === lc(P.interfacealias)) : P.interfaceindex !== undefined ? all.filter(n => 6 + W_.ifaceNames(d).indexOf(n) === +P.interfaceindex) : all;
  if (P.name !== undefined) names = names.filter(n => lc((d.ifaces[n].fwProfile || (d.win.domain ? 'domain' : 'private')) === 'domain' && d.win.domain ? d.win.domain : 'Réseau') === lc(P.name));
  if (!names.length) return bad(ctx, 'Aucun objet MSFT_NetConnectionProfile ne correspond aux critères demandés.', 'ObjectNotFound', 'CmdletizationQuery_NotFound');
  if (cat === 'domainauthenticated' || names.some(n => (d.ifaces[n].fwProfile || (d.win.domain ? 'domain' : 'private')) === 'domain')) return bad(ctx, 'Impossible de définir NetworkCategory : la catégorie « DomainAuthenticated » est attribuée par Windows quand il joint un contrôleur de domaine, elle ne se choisit pas et ne se modifie pas à la main.', 'PermissionDenied', 'MI RESULT 2');
  names.forEach(n => { d.ifaces[n].fwProfile = cat; }); return done(ctx, 'fw');
});

/* sans critère, le vrai Windows supprimerait TOUTES les règles : le simulateur refuse et le dit */
K.def('Remove-NetFirewallRule', { p: ['displayname', 'name', 'displaygroup'], pos: ['name'], sw: ['all', 'confirm'] }, (ctx, P) => {
  if (!ctx.s.elevated) return denied(ctx); const F = ctx.d.win.fw; const wild = (p, v) => new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(v); const input = (ctx.input || []).map(o => o && o.Name).filter(Boolean);
  const crit = P.displayname !== undefined ? r => K.listOf(P.displayname).some(x => wild(x, r.name)) : P.name !== undefined ? r => K.listOf(P.name).some(x => wild(x, r.id)) : P.displaygroup !== undefined ? r => K.listOf(P.displaygroup).some(x => wild(x, r.group || '')) : input.length ? r => input.indexOf(r.id) >= 0 : null;
  if (!crit) return { raw: [U.av('ps-unsupported', 'Applet de commande réelle non gérée par le simulateur sous cette forme : Remove-NetFirewallRule sans critère (sur un vrai Windows, elle supprimerait toutes les règles).')], objs: [] };
  if (!F.rules.some(crit)) return bad(ctx, 'Aucune règle de pare-feu ne correspond aux critères spécifiés.', 'ObjectNotFound', 'CmdletizationQuery_NotFound_DisplayName');
  F.rules = F.rules.filter(r => !crit(r)); return done(ctx, 'fw');
});

/* DHCP : réservations et baux */
const macOf = v => { const x = String(v || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase(); return x.length === 12 ? x.match(/../g).join('-') : null; };
const scopeOf = (ctx, id) => ctx.d.win.dhcp.scopes.find(x => x.id === String(id));
const noScope = (ctx, id) => bad(ctx, 'L’étendue ' + id + ' est introuvable sur le serveur DHCP ' + lc(ctx.d.name) + '.', 'ObjectNotFound', 'DHCP 20005');
U.av('ps-dhcp-resa', 'Add- / Remove-DhcpServerv4Reservation et Remove-DhcpServerv4Lease : textes d’erreur français et numéros DHCP 200xx reconstitués.');
K.def('Add-DhcpServerv4Reservation', { p: ['scopeid', 'ipaddress', 'clientid', 'name', 'description', 'type'], pos: ['scopeid', 'ipaddress', 'clientid'], sw: ['passthru'] }, (ctx, P) => {
  const e = role(ctx, 'dhcp', 'DHCPServer') || missing(ctx, P, [['scopeid', 'ScopeId'], ['ipaddress', 'IPAddress'], ['clientid', 'ClientId']]); if (e) return e;
  const sc = scopeOf(ctx, P.scopeid); if (!sc) return noScope(ctx, P.scopeid); const ip = String(P.ipaddress), mac = macOf(P.clientid);
  if (!U.isIP(ip) || !U.inNet(ip, sc.net, sc.mask)) return bad(ctx, 'L’adresse ' + ip + ' n’appartient pas à l’étendue ' + sc.id + '.', 'InvalidArgument', 'DHCP 20022'); if (!mac) return K.badArg(ctx, '-ClientId attend une adresse MAC (exemple : 00-15-5d-00-aa-01)');
  sc.reservations = sc.reservations || []; if (sc.reservations.some(r => r.ip === ip || macOf(r.mac) === mac)) return bad(ctx, 'L’adresse IP ou l’identificateur de client spécifié est déjà utilisé par une réservation.', 'ResourceExists', 'DHCP 20023');
  sc.reservations.push({ name: P.name !== undefined ? String(P.name) : ip, ip, mac, desc: P.description !== undefined ? String(P.description) : '' }); return done(ctx, 'dhcp');
});
K.def('Remove-DhcpServerv4Reservation', { p: ['ipaddress', 'scopeid', 'clientid'], pos: ['ipaddress'], sw: ['confirm'] }, (ctx, P) => {
  const e = role(ctx, 'dhcp', 'DHCPServer'); if (e) return e; const mac = P.clientid !== undefined ? macOf(P.clientid) : null; if (P.ipaddress === undefined && !(P.scopeid !== undefined && mac)) return K.badArg(ctx, 'indique -IPAddress, ou -ScopeId avec -ClientId');
  let n = 0; ctx.d.win.dhcp.scopes.filter(sc => P.scopeid === undefined || sc.id === String(P.scopeid)).forEach(sc => { sc.reservations = (sc.reservations || []).filter(r => { const hit = P.ipaddress !== undefined ? K.listOf(P.ipaddress).map(String).indexOf(r.ip) >= 0 : macOf(r.mac) === mac; if (hit) n++; return !hit; }); });
  return n ? done(ctx, 'dhcp') : bad(ctx, 'La réservation spécifiée est introuvable.', 'ObjectNotFound', 'DHCP 20013');
});
K.def('Remove-DhcpServerv4Lease', { p: ['ipaddress', 'scopeid', 'clientid'], pos: ['ipaddress'], sw: ['confirm'] }, (ctx, P) => {
  const e = role(ctx, 'dhcp', 'DHCPServer'); if (e) return e; if (P.ipaddress === undefined && P.scopeid === undefined) return K.badArg(ctx, 'indique -IPAddress ou -ScopeId'); const mac = P.clientid !== undefined ? macOf(P.clientid) : null;
  let n = 0; ctx.d.win.dhcp.scopes.filter(sc => P.scopeid === undefined || sc.id === String(P.scopeid)).forEach(sc => Object.keys(sc._leases || {}).forEach(k => { const l = sc._leases[k]; if ((P.ipaddress === undefined || K.listOf(P.ipaddress).map(String).indexOf(l.ip) >= 0) && (!mac || macOf(l.mac) === mac)) { delete sc._leases[k]; n++; } }));
  return n ? done(ctx, 'dhcp') : bad(ctx, 'Le bail spécifié est introuvable.', 'ObjectNotFound', 'DHCP 20013');
});

/* DNS : redirecteurs, alias, pointeurs */
K.def('Add-DnsServerForwarder', { p: ['ipaddress'], pos: ['ipaddress'], sw: ['passthru'] }, (ctx, P) => {
  const e = role(ctx, 'dns', 'DNS') || missing(ctx, P, [['ipaddress', 'IPAddress']]); if (e) return e; const l = K.listOf(P.ipaddress).map(String); const ko = l.find(x => !U.isIP(x)); if (ko) return K.badArg(ctx, '-IPAddress attend une adresse IPv4 (reçu : ' + ko + ')');
  const f = ctx.d.win.dns.forwarders = ctx.d.win.dns.forwarders || []; l.forEach(x => { if (f.indexOf(x) < 0) f.push(x); }); return done(ctx, 'dns');
});
K.def('Remove-DnsServerForwarder', { p: ['ipaddress'], pos: ['ipaddress'], sw: ['force', 'passthru', 'confirm'] }, (ctx, P) => {
  const e = role(ctx, 'dns', 'DNS') || missing(ctx, P, [['ipaddress', 'IPAddress']]); if (e) return e; const l = K.listOf(P.ipaddress).map(String), D = ctx.d.win.dns; const ko = l.find(x => (D.forwarders || []).indexOf(x) < 0); if (ko) return bad(ctx, 'Le redirecteur ' + ko + ' est introuvable sur le serveur ' + ctx.d.name + '.', 'ObjectNotFound', 'WIN32 9714');
  D.forwarders = D.forwarders.filter(x => l.indexOf(x) < 0); return done(ctx, 'dns');
});
const dot = v => String(v).replace(/\.?$/, '.');
const addRec = (type, key, label) => (ctx, P) => {
  const e = role(ctx, 'dns', 'DNS') || missing(ctx, P, [['zonename', 'ZoneName'], ['name', 'Name'], [key, label]]); if (e) return e;
  const z = ctx.d.win.dns.zones.find(x => lc(x.name) === lc(P.zonename)); if (!z) return bad(ctx, 'La zone ' + P.zonename + ' est introuvable sur le serveur ' + ctx.d.name + '.', 'ObjectNotFound', 'WIN32 9601');
  const nm = String(P.name), data = dot(P[key]); if (z.records.some(r => lc(r.name) === lc(nm) && (type === 'CNAME' ? true : r.type === type && lc(r.data) === lc(data)))) return bad(ctx, 'Impossible de créer l’enregistrement ' + nm + ' dans la zone ' + z.name + ' sur le serveur ' + ctx.d.name + ' : il existe déjà.', 'ResourceExists', type === 'CNAME' ? 'WIN32 9709' : 'WIN32 9711');
  z.records.push({ id: nm + '|' + type, name: nm, type, data }); return done(ctx, 'dns');
};
K.def('Add-DnsServerResourceRecordCName', { p: ['zonename', 'name', 'hostnamealias', 'computername'], pos: ['name', 'hostnamealias', 'zonename'], sw: ['passthru'] }, addRec('CNAME', 'hostnamealias', 'HostNameAlias'));
K.def('Add-DnsServerResourceRecordPtr', { p: ['zonename', 'name', 'ptrdomainname', 'computername'], pos: ['name', 'ptrdomainname', 'zonename'], sw: ['passthru'] }, addRec('PTR', 'ptrdomainname', 'PtrDomainName'));

/* journaux classiques */
const LOGS = { system: 'Système', 'système': 'Système', application: 'Application', security: 'Sécurité', 'sécurité': 'Sécurité' };
K.def('Clear-EventLog', { p: ['logname', 'computername'], pos: ['logname'], sw: ['confirm'] }, (ctx, P) => {
  if (P.logname === undefined) return K.badArg(ctx, 'le paramètre -LogName est obligatoire'); if (!ctx.s.elevated) return denied(ctx); const l = K.listOf(P.logname).map(String); const ko = l.find(x => !LOGS[lc(x)]);
  if (ko) return { err: K.psError(ctx.name, 'Le journal « ' + ko + ' » n’existe pas sur l’ordinateur « . ».', 'InvalidOperation: (:) [Clear-EventLog], InvalidOperationException', 'System.InvalidOperationException,Microsoft.PowerShell.Commands.ClearEventLogCommand', ctx.text) };
  l.forEach(x => { const fr = LOGS[lc(x)]; if (fr === 'Sécurité' && SIM.audit.has(ctx.d)) SIM.audit.clearLog(ctx.W, ctx.d); else if (ctx.d._rt.logs) ctx.d._rt.logs['evt:' + fr] = []; });
  ctx.s.env.touch('evtlog'); return { objs: [], mutated: true, danger: 'logclear' };
});
})(typeof globalThis !== 'undefined' ? globalThis : window);
