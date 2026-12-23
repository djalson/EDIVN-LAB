/* ============================================================================
   Commandes du chapitre 12 (deux contrôleurs de domaine), au-dessus de src/engine/37-ad-repl.js :
   - repadmin : /replsummary, /kcc, /syncall, /options. Les autres commutateurs réels répondent « non géré » (jamais une sortie inventée) :
     /showrepl en particulier, dont la mise en forme française n'a pas été relevée.
   - Install-WindowsFeature AD-Domain-Services, Install-ADDSDomainController (serveur membre → contrôleur supplémentaire).
   - Get-ADReplicationPartnerMetadata, Get-ADReplicationFailure, Remove-ADUser.
   Le tableau de /replsummary et la fin de /syncall en erreur viennent de captures d'un Windows Server 2022 français ; le reste est dans docs/A-VERIFIER.md.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, AD = SIM.ad, WIN = SIM.win, R = SIM.adRepl, E = SIM.emu; const L = E.L, W_ = E.win, C = W_.cmds, K = W_.psKit;
const lc = s => String(s).toLowerCase();
const hasTools = d => !!(d.win && (d.win.ad || d.id === 'PC-ADM'));
const notFound = name => ({ out: [L('\'' + name + '\' n’est pas reconnu en tant que commande interne', 'e'), L('ou externe, un programme exécutable ou un fichier de commandes.', 'e'), L('')], ok: false });

/* ------------------------------------------------------------------ repadmin */
U.av('repadmin-replsummary', 'repadmin /replsummary : en-têtes, colonnes et lignes sans erreur relevés sur un Windows Server 2022 français. Reconstitués d’après la version anglaise : la ligne en échec « 5 /   5  100  (code) texte », les durées de plus d’une heure (« 03h:12m:05s », « 1d.02h:… ») et la note du simulateur quand un contrôleur ne répond pas.');
U.av('repadmin-kcc', 'repadmin /kcc : trois lignes relevées dans un tutoriel français (it-connect.fr), pas sur une capture du projet.');
U.av('repadmin-syncall', 'repadmin /syncall : « Synchronisation totale terminée. » et le bloc « Le serveur suivant n’a pas pu être atteint (topologie incomplète) » viennent d’une capture ; « SyncAll s’est terminé sans erreur. » et la ligne d’erreur « Erreur lors de l’émission de la réplication » sont reconstituées. Les messages de rappel intermédiaires (synchronisation en cours, synchronisation effectuée) ne sont pas affichés.');
U.av('repadmin-options', 'repadmin /options : libellés « Options DSA actuelles » et « Nouvelles options DSA » traduits de l’anglais (Current DSA Options, New DSA Options, Microsoft Learn).');
U.av('repadmin-unsupported', 'Commutateur réel de repadmin non géré par le simulateur : /showrepl, /queue, /showutdvec, /istg, /replicate, /bridgeheads, /showobjmeta et les autres. Le simulateur gère /replsummary, /kcc, /syncall et /options.');
const REAL_SW = /^\/(showrepl|queue|showutdvec|istg|replicate|bridgeheads|showobjmeta|replsingleobj|removelingeringobjects|viewlist|failcache|prp|showbackup|showconn|showattr|showchanges|showctx|showism|showmsg|showncsig|showoutcalls|showproxy|showreps|showsig|showtime|showtrust|showvalue|rodcpwdrepl|regkey|siteoptions|rehost|unhost|removesources|notifyopt|checkprop|dnsparse|dsaguid|add|delete|mod|sync|rebuildgc|\?|help|experthelp|listhelp)(:.*)?$/i;
R.delta = sec => {
  if (sec === null || sec === undefined) return '(unknown)'; sec = Math.floor(sec); const p = U.pad2;
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  if (d > 60) return '>60 days'; if (d) return d + 'd.' + p(h) + 'h:' + p(m) + 'm:' + p(s) + 's'; if (h) return p(h) + 'h:' + p(m) + 'm:' + p(s) + 's'; if (m) return p(m) + 'm:' + p(s) + 's'; return ':' + p(s) + 's';
};
/* contrôleurs que la console peut interroger (RPC) : un contrôleur éteint ou filtré ne répond pas à repadmin */
const reach = (s, dc) => { if (dc === s.d) return R.isUp(dc); const ip = (N.l3(s.W, dc)[0] || {}).ip; const c = ip && N.connect(s.W, s.d.id, ip, 'tcp', 135); return !!c && c.state === 'open' && c.dstDev === dc.id; };
const domOf = s => (s.d.win.ad ? s.d.win.ad.domain : s.d.win.domain);
const pick = (s, name) => { const n = String(name || ''); if (!n || n === '.' || lc(n) === 'localhost') return s.d.win.ad ? s.d : (AD.locateDC(s.W, s.d.id, domOf(s)).dev || null); return U.isIP(n) ? AD.dcs(s.W, domOf(s)).find(d => N.l3(s.W, d).some(i => i.ip === n)) || null : R.byName(s.W, domOf(s), n); };
const noServer = (o, name) => { o.e(U.av('repadmin-noserver', 'Le simulateur ne joint pas ce contrôleur : ' + (name || 'aucun contrôleur localisé') + '. Le vrai message de repadmin dans ce cas n’a pas été relevé.')); o.blank(); return { ok: false }; };
C.repadmin = (s, a, o) => {
  const W = s.W, d = s.d; if (!hasTools(d)) return notFound('repadmin');
  const all = AD.dcs(W, domOf(s)); const single = all.length < 2;
  /* un seul contrôleur : rien à répliquer ; réponse inchangée par rapport aux versions sans chapitre 12 */
  if (single) return { out: [L(U.av('win-unsupported-tool', 'Outil réel non géré par le simulateur : repadmin. Utilise la console graphique correspondante (Utilisateurs et ordinateurs AD, Sites et services AD, Domaines et approbations) ou nltest.'), 'w'), L('')], ok: false };
  const sw = (a.find(x => /^\//.test(x)) || '').toLowerCase(); const pos = a.filter(x => !/^[\/+-]/.test(x)).map(x => x.replace(/^"(.*)"$/, '$1'));
  if (/^\/(replsummary|replsum)(:.*)?$/.test(sw)) return replsummary(s, o, all);
  if (sw === '/kcc') {
    const t = pick(s, pos[0]); if (!t || !reach(s, t)) return noServer(o, pos[0]);
    if (!s.elevated && !d.win.ad) { o.e('Accès refusé.'); return { ok: false }; }
    R.kcc(W, t); o.l('Default-First-Site-Name'); o.l('Actuel : Options de site : (none)'); o.l('La vérification de cohérence de ' + t.name + ' a réussi.'); o.blank(); s.env.advance(2); s.env.touch('kcc'); return { ok: true, mutated: true };
  }
  if (sw === '/syncall') return syncall(s, a, o, all, pos);
  if (sw === '/options') {
    const t = pick(s, pos[0]); if (!t || !reach(s, t)) return noServer(o, pos[0]); const c = R.cfg(t); const FL = { DISABLE_INBOUND_REPL: 'noIn', DISABLE_OUTBOUND_REPL: 'noOut' };
    const show = lab => o.l(lab + ' : IS_GC' + Object.keys(FL).filter(k => c[FL[k]]).map(k => ' ' + k).join(''));
    const ch = a.filter(x => /^[+-]/.test(x)); if (ch.some(x => !FL[x.slice(1).toUpperCase()])) { o.e(U.av('repadmin-options-flag', 'Le simulateur ne gère que les options DISABLE_INBOUND_REPL et DISABLE_OUTBOUND_REPL (précédées de + ou de -).')); return { ok: false }; }
    show('Options DSA actuelles'); if (!ch.length) { o.blank(); return { ok: true }; }
    if (!s.elevated) { o.e('Accès refusé.'); return { ok: false }; }
    ch.forEach(x => { c[FL[x.slice(1).toUpperCase()]] = x[0] === '+'; }); show('Nouvelles options DSA'); o.blank(); s.env.touch('dsaoptions'); return { ok: true, mutated: true };
  }
  o.l(U.av('repadmin-unsupported', 'Commutateur de repadmin non géré par le simulateur' + (sw ? ' : ' + sw : '') + '. Utilise /replsummary (état de chaque sens), /kcc, /syncall ou /options, ou les applets Get-ADReplicationPartnerMetadata et Get-ADReplicationFailure.'), REAL_SW.test(sw) || !sw ? 'w' : 'e'); o.blank(); return { ok: false };
};
function replsummary(s, o, all) {
  const W = s.W; const up = all.filter(x => reach(s, x)), down = all.filter(x => up.indexOf(x) < 0); const links = [];
  if (!up.length) return noServer(o);
  up.forEach(dst => all.forEach(src => { if (src !== dst) { const l = R.link(W, dst, src); if (l) links.push(l); } }));
  o.l('Heure de début du résumé de la réplication : ' + isoTime(W.nowOf(s.d.id))); o.blank();
  o.l('Début de la collecte des données pour le résumé de la réplication ;'); o.l('cette opération peut prendre un certain temps :'); o.l('  .....'); o.blank();
  const row = (dc, ls) => { const ko = ls.filter(l => !l.ok); const n = ls.length * R.PARTITIONS, f = ko.length * R.PARTITIONS; const age = ls.some(l => l.age === null) ? null : Math.max(...ls.map(l => l.age));
    o.l(' ' + E.padR(dc.name, 17) + E.padL(R.delta(age), 15) + E.padL(f, 5) + ' /' + E.padL(n, 4) + E.padL(Math.round(f / n * 100), 5) + (ko.length ? '  (' + ko[0].code + ') ' + R.ERR[ko[0].code] : ''), ko.length ? 'e' : undefined); };
  const sect = (title, key) => { o.l(E.padR(title, 23) + 'différence max    nb échecs %%   erreur'); all.forEach(dc => { const ls = links.filter(l => l[key] === dc); if (ls.length) row(dc, ls); }); o.blank(); };
  sect('DSA source', 'src'); sect('DSA de destination', 'dst'); o.blank();
  if (down.length) { o.l('Note du simulateur : ' + down.map(x => x.name).join(', ') + ' ne répond pas en RPC à cette console, ses liaisons entrantes ne sont donc pas listées.', 'w'); o.blank(); }
  s.env.advance(3); s.env.obs('repadmin:' + s.d.id + ':replsummary', links.length === all.length * (all.length - 1) && links.every(l => l.ok)); return { ok: true };
}
const isoTime = t => { const p = U.pad2; return t.getUTCFullYear() + '-' + p(t.getUTCMonth() + 1) + '-' + p(t.getUTCDate()) + ' ' + p(t.getUTCHours()) + ':' + p(t.getUTCMinutes()) + ':' + p(t.getUTCSeconds()); };
/* sans /P : le contrôleur nommé TIRE les changements de ses partenaires ; avec /P il les POUSSE vers eux */
function syncall(s, a, o, all, pos) {
  const W = s.W; const home = pick(s, pos[0]); if (!home || !reach(s, home)) return noServer(o, pos[0]);
  if (!s.elevated && !s.d.win.ad) { o.e('Accès refusé.'); return { ok: false }; }
  const push = a.some(x => /^\/[A-Za-z]*P[A-Za-z]*$/.test(x) && !/^\/(syncall)$/i.test(x)); const bad = [], miss = []; let n = 0;
  all.filter(x => x !== home).forEach(p => { const dst = push ? p : home, src = push ? home : p;
    if (R.cfg(dst).conns.indexOf(src.name) < 0) { miss.push(p); return; } if (!R.isUp(dst) || !R.isUp(src)) { miss.push(p); return; } const r = R.pull(W, dst, src); if (!r.ok) (r.code === 1722 || r.code === 8524 ? miss : bad).push(r.code === 1722 || r.code === 8524 ? p : { p, r, src, dst }); else n += r.n; });
  o.l('MESSAGE DE RAPPEL : Synchronisation totale terminée.'); const root = 'DC=' + domOf(s).split('.').join(',DC=');
  if (!bad.length && !miss.length) o.l('SyncAll s’est terminé sans erreur.');
  else {
    o.blank(); o.l('SyncAll a signalé les erreurs suivantes :', 'e');
    bad.forEach(b => { o.l('Erreur lors de l’émission de la réplication : ' + b.r.code + ' (0x' + b.r.code.toString(16) + ') :', 'e'); o.l('    ' + R.ERR[b.r.code], 'e'); o.l('    Du : ' + b.src.name + '   Au : ' + b.dst.name, 'e'); });
    if (miss.length) { o.l('Le serveur suivant n’a pas pu être atteint (topologie incomplète) :', 'e'); miss.forEach(p => o.l('    CN=NTDS Settings,CN=' + p.name + ',CN=Servers,CN=Default-First-Site-Name,CN=Sites,CN=Configuration,' + root, 'e')); }
  }
  o.blank(); s.env.advance(2); s.env.touch('syncall'); return { ok: !bad.length && !miss.length, mutated: n > 0 };
}

/* ------------------------------------------------------------------ applets de réplication */
U.av('ps-adreplication', 'Get-ADReplicationPartnerMetadata et Get-ADReplicationFailure : noms des propriétés d’après Microsoft Learn (sous-ensemble), une ligne par partenaire entrant ; valeurs calculées par le simulateur, mise en page non relevée.');
const targets = (ctx, P, A) => { const t = K.listOf(P.target).map(String); const all = AD.dcs(ctx.W, A.domain); if (!t.length || t.some(x => x === '*' || lc(x) === lc(A.domain))) return all; return t.map(x => all.find(d => lc(d.name) === lc(x).split('.')[0])).filter(Boolean); };
const cRepl = fn => (ctx, P) => { const c = K.adCtx(ctx); if (c.err) return c; const ts = targets(ctx, P, c.A); if (!ts.length) return K.adNotFound(ctx, P.target, 'ADDirectoryServer'); const down = ts.filter(t => !reach({ d: ctx.d, W: ctx.W }, t)); if (down.length) return { err: K.adErrServer(ctx) };
  const objs = []; ts.forEach(dst => AD.dcs(ctx.W, c.A.domain).forEach(src => { if (src === dst) return; const l = R.link(ctx.W, dst, src); if (l) { const x = fn(ctx, l, 'CN=NTDS Settings,CN=' + src.name + ',CN=Servers,CN=Default-First-Site-Name,CN=Sites,CN=Configuration,DC=' + c.A.domain.split('.').join(',DC='), c.A); if (x) objs.push(x); } })); return { objs }; };
const at = (ctx, age) => (age === null ? null : new Date(ctx.W.now().getTime() - age * 1000));
K.def('Get-ADReplicationPartnerMetadata', { p: ['target', 'scope', 'partition', 'partnertype', 'server'], pos: ['target'], sw: [] }, cRepl((ctx, l, dn, A) => ({ __t: 'adrepl', LastReplicationResult: l.code, LastReplicationSuccess: at(ctx, l.age), Partition: 'DC=' + A.domain.split('.').join(',DC='), Partner: dn, PartnerType: 'Inbound', Server: R.fqdn(l.dst) })));
K.def('Get-ADReplicationFailure', { p: ['target', 'scope', 'server'], pos: ['target'], sw: [] }, cRepl((ctx, l, dn) => (l.ok ? null : { __t: 'adreplf', FailureType: 'Link', LastError: l.code, Partner: dn, Server: R.fqdn(l.dst) })));
const removeUser = (ctx, P) => {
  /* plusieurs comptes reçus par le tube : tous traités, une erreur n'arrête pas les suivants */
  if (P.identity === undefined && ctx.input.length > 1) {
    const all = ctx.input.map(o => removeUser(Object.assign({}, ctx, { input: [o] }), P));
    return { objs: [], mutated: all.some(r => r.mutated), errLines: [].concat(...all.map(r => r.err || [])) };
  }
  const c = K.adCtx(ctx); if (c.err) return c; const id = String(K.idOf(P.identity !== undefined ? P.identity : ctx.input[0]) || ''); const inp = typeof (P.identity || ctx.input[0]) === 'object' ? (P.identity || ctx.input[0]).SamAccountName : id;
  if (!K.adAdmin(ctx, c.A)) return K.adDenied(ctx, id); const u = AD.userOf(c.A, inp || id); if (!u) return K.adNotFound(ctx, id, 'ADUser');
  if (lc(u.sam) === 'administrateur') return { err: K.psError(ctx.name, 'Accès refusé', 'PermissionDenied: (' + id + ':ADUser) [Remove-ADUser], UnauthorizedAccessException', 'ActiveDirectoryServer:5,Microsoft.ActiveDirectory.Management.Commands.RemoveADUser', ctx.text) };
  SIM.audit.dropUser(c.A, u); K.adAudit(ctx, c.dev, 4726, u.sam); ctx.s.env.touch('aduser'); return { objs: [], mutated: true };
};
K.def('Remove-ADUser', { p: ['identity', 'confirm', 'server'], pos: ['identity'], sw: ['confirm'] }, removeUser);
K.confirm('remove-aduser', { force: false, plan: (ctx, P) => {
  const c = K.adCtx(ctx); if (c.err || !K.adAdmin(ctx, c.A)) return null; const ids = P.identity !== undefined ? [P.identity] : ctx.input;
  const steps = ids.map(v => { const id = String((v && typeof v === 'object' ? v.SamAccountName : v) || ''); const u = AD.userOf(c.A, id); return u ? { target: 'CN=' + u.name + ',' + u.ou, P: { identity: u.sam } } : { target: id, silent: true, P: { identity: id } }; });
  return steps.some(x => !x.silent) ? { steps } : null;
} });

/* ------------------------------------------------------------------ installation du rôle et promotion */
U.av('ps-install-feature', 'Install-WindowsFeature : colonnes Success / Restart Needed / Exit Code / Feature Result d’après la documentation ; noms français des fonctionnalités installées reconstitués.');
const featErr = (ctx, n) => ({ err: K.psError(ctx.name, U.av('ps-install-feature-unknown', 'Le simulateur n’installe que les rôles AD-Domain-Services et WDS (un seul à la fois, avec ses outils). Fonctionnalité demandée : ' + n + '.'), 'InvalidArgument: (' + n + ':Object) [Install-WindowsFeature], Exception', 'NameDoesNotExist,Microsoft.Windows.ServerManager.Commands.AddWindowsFeatureCommand', ctx.text) });
K.def('Install-WindowsFeature', { p: ['name', 'computername'], pos: ['name'], sw: ['includemanagementtools', 'includeallsubfeature', 'restart', 'confirm'] }, (ctx, P) => {
  const d = ctx.d; const names = K.listOf(P.name).map(String); if (!names.length) return K.badArg(ctx, 'le paramètre -Name est obligatoire');
  /* module ServerManager : absent d'un poste client sans les outils d'administration */
  if (!/server/i.test(d.os || '') && d.id !== 'PC-ADM') return { err: K.notRecognized(ctx) };
  if (!/server/i.test(d.os || '')) return { err: K.psError(ctx.name, U.av('ps-install-feature-client', 'Install-WindowsFeature ne s’exécute que sur Windows Server : la cible est un système client.'), 'DeviceError: (localhost:String) [Install-WindowsFeature], Exception', 'WindowsServer_NotSupported_ClientSKU,Microsoft.Windows.ServerManager.Commands.AddWindowsFeatureCommand', ctx.text) };
  if (P.computername && lc(P.computername) !== lc(d.name)) return K.badArg(ctx, 'le simulateur n’installe un rôle que sur la machine de la console (sans -ComputerName)');
  if (!ctx.s.elevated) return { err: K.psError(ctx.name, 'Accès refusé', 'PermissionDenied: (localhost:String) [Install-WindowsFeature], Exception', 'DISMAPI_Error__Failed_To_Enable_Updates', ctx.text) };
  const other = names.length === 1 && W_.features && W_.features[lc(names[0])]; if (other) return other(ctx, P);   /* rôle ajouté par un autre chapitre (src/emu/16-wds-cmd.js) */
  const bad = names.find(n => lc(n) !== 'ad-domain-services'); if (bad) return featErr(ctx, bad);
  const had = !!(d.win.features && d.win.features['AD-Domain-Services']) || !!d.win.ad; const tools = !!P.includemanagementtools;
  if (!had) { d.win.features = Object.assign({}, d.win.features, { 'AD-Domain-Services': true }); ctx.s.env.advance(90); ctx.s.env.touch('feature'); }
  return { objs: [], mutated: !had, raw: ['', 'Success Restart Needed Exit Code      Feature Result', '------- -------------- ---------      --------------', had ? 'True    No             NoChangeNeeded {}' : 'True    No             Success        {Services AD DS' + (tools ? ', Outils d’administration de serveur distant…' : '') + '}', ''] };
});
U.av('ps-addsdc', 'Install-ADDSDomainController : invites SafeModeAdministratorPassword et de confirmation, avertissements et objet de résultat reconstitués ; le vrai assistant affiche plusieurs avertissements (algorithmes compatibles Windows NT 4.0, délégation DNS) que le simulateur résume. Le redémarrage est immédiat dans la simulation.');
const ADDS_P = ['domainname', 'credential', 'safemodeadministratorpassword', 'installdns', 'sitename', 'databasepath', 'logpath', 'sysvolpath', 'replicationsourcedc'];
const isOff = v => v !== undefined && /^(\$?false|0)$/i.test(String(v));
K.def('Install-ADDSDomainController', { p: ADDS_P, sw: ['installdns', 'force', 'norebootoncompletion', 'noglobalcatalog', 'readonlyreplica', 'confirm', 'criticalreplicationonly', 'creatednsdelegation'] }, (ctx, P) => {
  const d = ctx.d, W = ctx.W; const pre = (m, code) => ({ err: K.psError(ctx.name, U.av('ps-addsdc-prereq', m), 'NotSpecified: (:) [Install-ADDSDomainController], TestFailedException', 'Test.VerifyDcPromoCore.DCPromo.General.' + code + ',Microsoft.DirectoryServices.Deployment.PowerShell.Commands.InstallADDSDomainControllerCommand', ctx.text) });
  if (!d.win.ad && !(d.win.features && d.win.features['AD-Domain-Services'])) return { err: K.notRecognized(ctx) };
  if (!ctx.s.elevated) return pre('Cette opération exige une console ouverte en tant qu’administrateur.', 5);
  if (d.win.ad) return pre('Ce serveur est déjà un contrôleur de domaine.', 77);
  if (P.readonlyreplica || P.noglobalcatalog || (P.sitename && lc(P.sitename) !== 'default-first-site-name')) return pre('Le simulateur ne gère que la promotion d’un contrôleur en lecture-écriture, catalogue global, dans le site Default-First-Site-Name.', 1);
  const dom = String(P.domainname || ''); if (!dom) return K.badArg(ctx, 'le paramètre -DomainName est obligatoire');
  const loc = AD.locateDC(W, d.id, dom); if (!loc.ok || !d.win.domain || lc(d.win.domain) !== lc(dom)) return pre('Impossible de contacter un contrôleur de domaine Active Directory pour le domaine « ' + dom + ' ». Vérifiez que le nom DNS du domaine est correct et que ce serveur utilise un serveur DNS du domaine.', 25);
  if (P.replicationsourcedc && !R.byName(W, dom, P.replicationsourcedc)) return pre('Le contrôleur source « ' + P.replicationsourcedc + ' » est introuvable.', 32);
  const src = P.replicationsourcedc ? R.byName(W, dom, P.replicationsourcedc) : loc.dev;
  /* la promotion se fait avec le compte de la session : un administrateur local du serveur n'a aucun droit dans l'annuaire */
  if (d._rt.session && !K.adAdmin(ctx, src.win.ad)) return pre('La session ouverte sur ce serveur n’a pas les droits d’administrateur du domaine. Ouvrez-la avec un compte membre d’Admins du domaine (par exemple ' + src.win.ad.netbios.toUpperCase() + '\\Administrateur).', 5);
  const doit = () => {
    ctx.s.env.advance(240); R.promote(W, d.id, src, { dns: !isOff(P.installdns) });   /* -InstallDns absent : la vraie valeur par défaut est calculée selon l'environnement ; ici la zone est intégrée à l'annuaire, donc oui */
    SIM.steps.reboot(W, { dev: d.id }); ctx.s.env.touch('promote');
    return [L(''), L('Message        : Opération réussie'), L('Context        : DCPromo.General.3'), L('RebootRequired : False'), L('Status         : Success'), L(''), L('Le serveur ' + d.name + ' a redémarré : il est maintenant contrôleur de domaine de ' + dom + '.', 'w'), L('')];
  };
  const act = () => { const lines = doit(); ctx.s.env.act({ kind: 'cmd', dev: ctx.s.devId, text: ctx.text + '   [promotion]', mutates: true, shell: 'ps' }); return lines; };
  const confirm = () => ({ prompt: '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ', echo: true, cb: v => { const a = lc(String(v || '').trim()); if (a === '' || a === 'o' || a === 't') return { out: act(), ok: true }; if (a === 'n' || a === 'u') return { out: [L('')], ok: true }; return { out: [], ok: true, ask: confirm() }; } });
  const last = out => (P.force || P.confirm === false ? { out: out.concat(act()), ok: true } : { out: out.concat([L(''), L('Le serveur cible va être configuré comme contrôleur de domaine et redémarré une fois cette opération terminée.'), L('Voulez-vous continuer cette opération ?')]), ok: true, ask: confirm() });
  /* complexité Windows : trois catégories sur quatre (majuscule, minuscule, chiffre, symbole) */
  const pwOk = p => p.length >= 8 && [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter(re => re.test(p)).length >= 3;
  const ask1 = () => ({ prompt: 'SafeModeAdministratorPassword : ', echo: false, cb: p1 => ({ out: [], ok: true, ask: { prompt: 'Confirmer SafeModeAdministratorPassword : ', echo: false, cb: p2 => { if (p1 !== p2) return { out: [L('Les mots de passe ne correspondent pas. Recommencez.', 'e')], ok: true, ask: ask1() }; if (!pwOk(String(p1))) return { out: [L('Le mot de passe du mode de restauration des services d’annuaire (DSRM) ne répond pas aux exigences de longueur ou de complexité.', 'e')], ok: true, ask: ask1() }; return last([]); } } }) });
  if (P.safemodeadministratorpassword !== undefined || /-SafeModeAdministratorPassword\s+\(/i.test(ctx.text)) {
    const m = ctx.text.match(/-SafeModeAdministratorPassword\s+\(\s*ConvertTo-SecureString\s+(?:-String\s+)?(?:"([^"]*)"|'([^']*)')/i); const p = m ? (m[1] !== undefined ? m[1] : m[2]) : null;
    if (p !== null && !pwOk(p)) return pre('Le mot de passe du mode de restauration des services d’annuaire (DSRM) ne répond pas aux exigences de longueur ou de complexité.', 45);
    return { objs: [], flow: last([]) };
  }
  return { objs: [], flow: { out: [], ok: true, ask: ask1() } };
});
})(typeof globalThis !== 'undefined' ? globalThis : window);
