/* ============================================================================
   Commandes du chapitre 17 (incidents de sécurité), côté défenseur : constater, contenir, réparer.
   Windows : sfc, net session, Get-SmbSession, Get-SmbOpenFile, Close-SmbSession, Get-FileHash, Remove-LocalUser.
   (Linux : 25-incidents-lx.js ; ssh-keygen : 40-ssh.js ; DHCP snooping et DAI : 37-ios-l2sec.js.)
   État et règles : src/engine/79c-incidents.js.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, X = SIM.sec, E = SIM.emu;
const L = E.L, W_ = E.win, C = W_.cmds, K = W_.psKit;
const { psError, badArg, listOf } = K;
const lc = s => String(s == null ? '' : s).toLowerCase();
const def = (name, spec, fn) => { K.unlist(lc(name)); K.def(name, spec, fn); };
const denied = ctx => ({ err: psError(ctx.name, 'Accès refusé.', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'Windows System Error 5,' + ctx.name, ctx.text) });
const elev = ctx => (ctx.s.elevated ? null : denied(ctx));

/* ------------------------------------------------------------------ sfc */
U.av('sfc-fr', 'sfc /scannow et /verifyonly en français : phrases relevées sur un tutoriel (lecrabeinfo.net) ; retours à la ligne et phrase de fin (« … Les détails sont inclus dans CBS.Log ») à comparer à une capture. Un fichier de System32 remplacé est remis d’origine par /scannow.');
delete E.REAL_CMD_UNSUPPORTED.sfc;
C.sfc = (s, a, o, r) => {
  const f = lc(a[0]); if (!s.elevated) { o.blank(); o.l('Vous devez être administrateur et exécuter une session de console pour pouvoir utiliser l’utilitaire sfc.', 'e'); r.ok = false; return; }
  if (f !== '/scannow' && f !== '/verifyonly') { o.l(U.av('sfc-limits', 'Usage de sfc non géré par le simulateur. Usages gérés : sfc /scannow (vérifier et réparer), sfc /verifyonly (vérifier seulement).'), 'w'); r.ok = false; return; }
  o.blank(); o.l('Début de l’analyse du système. Cette opération peut nécessiter un certain temps.'); o.blank(); o.l('Démarrage de la phase de vérification de l’analyse du système.', 'o', 900); o.l('La vérification est à 100% terminée.', 'o', 900); o.blank(); s.env.advance(240);
  const sf = s.d.sysfiles || {}; const bad = Object.keys(sf).filter(k => sf[k] && sf[k] !== k && !/\.bak$/.test(k));
  if (!bad.length) o.l('Le programme de protection des ressources Windows n’a trouvé aucune violation d’intégrité.');
  else if (f === '/verifyonly') { o.l('La protection des ressources Windows a trouvé des violations d’intégrité.'); o.l('Les détails sont inclus dans CBS.Log %windir%\\Logs\\CBS\\CBS.log.'); r.ok = false; }
  else { bad.forEach(k => { sf[k] = k; }); s.env.touch('sfc'); r.mutated = true; o.l('La protection des ressources Windows a trouvé des fichiers endommagés et a pu les réparer.'); o.l('Les détails sont inclus dans CBS.Log %windir%\\Logs\\CBS\\CBS.log.'); }
  s.env.obs('sfc:' + s.devId, !bad.length || f === '/scannow');
};

/* ------------------------------------------------------------------ empreinte d'un fichier */
U.av('filehash', 'Get-FileHash : colonnes Algorithm, Hash, Path de la documentation Microsoft ; empreintes simulées (stables et égales pour deux fichiers identiques, mais pas de vraies valeurs).');
K.TABLES.fhash = ['Algorithm', 'Hash', 'Path'];
const hash = (seed, n) => { let h = ''; for (let i = 0; h.length < n; i++) h += U.hash8(seed + '|' + i); return h.slice(0, n).toUpperCase(); };
def('Get-FileHash', { p: ['path', 'literalpath', 'algorithm'], pos: ['path'], sw: [] }, (ctx, P) => {
  const al = String(P.algorithm || 'SHA256').toUpperCase(); const n = { SHA1: 40, SHA256: 64, SHA384: 96, SHA512: 128, MD5: 32 }[al]; if (!n) return badArg(ctx, 'algorithme « ' + P.algorithm + ' » inconnu (SHA1, SHA256, SHA384, SHA512, MD5)');
  const src = P.path || P.literalpath || ctx.input.map(x => x && (x.FullName || x.Name || x)); const ps = listOf(src); if (!ps.length) return badArg(ctx, 'le paramètre -Path est obligatoire'); const out = [];
  for (const q of ps) { const p = W_.normPath(ctx.s.cwd, String(q)); const x = ctx.s.readFile(p); if (x.err) return { err: psError(ctx.name, 'Impossible de trouver le chemin d’accès « ' + p + ' », car il n’existe pas.', 'ObjectNotFound: (' + p + ':String) [Get-FileHash], ItemNotFoundException', 'FileNotFound,Get-FileHash', ctx.text) }; const sf = ctx.d.sysfiles || {}; const m = /^c:\\windows\\system32\\([^\\]+)$/i.exec(p); const k = m && lc(m[1]); out.push({ __t: 'fhash', Algorithm: al, Hash: hash(k && sf[k] !== undefined ? 'bin:' + (sf[k] || k) + al : x.text + al, n), Path: p }); }
  if (out.length) ctx.s.env.obs('filehash:' + ctx.d.id, true); return { objs: out };
});

/* ------------------------------------------------------------------ sessions et fichiers ouverts sur un serveur de fichiers */
U.av('smb-sessions', 'Get-SmbSession (SessionId, ClientComputerName, ClientUserName, NumOpens) et Get-SmbOpenFile (FileId, SessionId, Path, ShareRelativePath, ClientComputerName, ClientUserName) : colonnes de la documentation Microsoft ; largeur des colonnes et identifiants simulés. « net session » en français : mise en page reconstituée. Seule la première session d’un poste est montrée.');
K.TABLES.smbses = ['SessionId', 'ClientComputerName', 'ClientUserName', 'NumOpens']; K.TABLES.smbopen = ['FileId', 'SessionId', 'Path', 'ShareRelativePath', 'ClientComputerName', 'ClientUserName'];
const ses = ctx => X.smbSessions(ctx.W, ctx.d); const pick = (l, P) => l.filter(x => (P.sessionid === undefined || String(x.id) === String(P.sessionid)) && (P.clientcomputername === undefined || lc(x.ip) === lc(P.clientcomputername)) && (P.clientusername === undefined || U.globToRe(lc(P.clientusername)).test(lc(x.user))));
const SP = { p: ['sessionid', 'clientcomputername', 'clientusername'], pos: ['sessionid'], sw: ['force', 'confirm'] };
def('Get-SmbSession', SP, (ctx, P) => elev(ctx) || { objs: pick(ses(ctx), P).map(x => ({ __t: 'smbses', SessionId: x.id, ClientComputerName: x.ip, ClientUserName: x.user, NumOpens: x.files.length })) });
const rel = (d, p) => { const s = (d.win.shares || []).filter(q => lc(p).indexOf(lc(q.path).replace(/\\$/, '')) === 0).sort((x, y) => y.path.length - x.path.length)[0]; return s ? p.slice(s.path.length).replace(/^\\/, '') : p; };
def('Get-SmbOpenFile', SP, (ctx, P) => elev(ctx) || { objs: [].concat(...pick(ses(ctx), P).map(x => x.files.map((f, i) => ({ __t: 'smbopen', FileId: x.id + 21 + i, SessionId: x.id, Path: f, ShareRelativePath: rel(ctx.d, f), ClientComputerName: x.ip, ClientUserName: x.user })))) });
const closeSes = (s, l) => { l.forEach(x => { const m = s.W.dev[x.host].malware; if (m) { m.session = false; m.busy = []; } }); s.env.touch('smb'); };
W_.closeSmb = closeSes;
def('Close-SmbSession', SP, (ctx, P) => {
  const e = elev(ctx); if (e) return e; const fromPipe = ctx.input.filter(x => x && x.SessionId).map(x => String(x.SessionId)); const l = fromPipe.length ? ses(ctx).filter(x => fromPipe.indexOf(String(x.id)) >= 0) : pick(ses(ctx), P);
  if (!l.length) return { err: psError(ctx.name, 'Aucun objet MSFT_SmbSession correspondant n’a été trouvé.', 'ObjectNotFound: (:) [Close-SmbSession], CimJobException', 'CmdletizationQuery_NotFound,Close-SmbSession', ctx.text) };
  const run = () => { closeSes(ctx.s, l); return { objs: [], mutated: true }; }; return P.force || P.confirm === false ? run() : { objs: [], confirm: { text: ctx.text, steps: l.map((x, i) => ({ op: 'Close-Session', target: String(x.id), run: i === l.length - 1 ? run : () => ({ objs: [] }) })) } };
});
K.enlist(['close-smbopenfile', 'block-smbshareaccess', 'unblock-smbshareaccess', 'get-smbconnection']);
const net0 = C.net;
C.net = (s, a, o, r) => {
  if (!/^sess(ion)?$/i.test(a[0] || '')) return net0(s, a, o, r); const rest = a.slice(1);
  if (!s.elevated) { o.l('L’erreur système 5 s’est produite.', 'e'); o.blank(); o.l('Accès refusé.', 'e'); r.ok = false; return; } const l = X.smbSessions(s.W, s.d); const who = (rest.find(x => /^\\\\/.test(x)) || '').replace(/^\\\\/, '');
  if (rest.some(x => /^\/d(elete)?$/i.test(x))) { const q = l.filter(x => !who || lc(x.ip) === lc(who)); if (who && !q.length) { o.l('Aucune session n’existe avec ce nom d’ordinateur.', 'e'); r.ok = false; return; } closeSes(s, q); r.mutated = true; o.l('La commande s’est terminée correctement.'); return; }
  if (!l.length) { o.l('Aucune entrée dans la liste.'); return; } o.blank(); o.l('Ordinateur             Utilisateur          Type de client     Ouvert Inactif'); o.blank(); o.l('-------------------------------------------------------------------------------');
  l.forEach(x => o.l(E.padR('\\\\' + x.ip, 23) + E.padR(x.user.replace(/^.*\\/, ''), 40) + E.padL(String(x.files.length), 6) + ' 00:00:' + (x.files.length ? '00' : '41'))); o.l('La commande s’est terminée correctement.');
};

/* ------------------------------------------------------------------ comptes locaux */
W_.localUserDel = (s, u) => { const w = s.d.win; w.localUsers = (w.localUsers || []).filter(x => x !== u); const G = w.localGroups || {}; const me = [lc(u.name), lc(s.d.name + '\\' + u.name)]; Object.keys(G).forEach(k => { G[k] = G[k].filter(m => me.indexOf(lc(m)) < 0); }); s.env.touch('localuser'); };
def('Remove-LocalUser', { p: ['name'], pos: ['name'], sw: ['confirm'] }, (ctx, P) => {
  const e = elev(ctx); if (e) return e; if (ctx.d.win.ad) return { err: [L(U.av('ch17-limits', 'Non géré par le simulateur : ') + 'un contrôleur de domaine n’a pas de comptes locaux.', 'w'), L('')] };
  const n = P.name && typeof P.name === 'object' ? P.name.Name : P.name || (ctx.input[0] && (ctx.input[0].Name || ctx.input[0])); const u = (ctx.d.win.localUsers || []).find(x => lc(x.name) === lc(n));
  if (!u) return { err: psError(ctx.name, 'L’utilisateur ' + (n || '') + ' est introuvable.', 'ObjectNotFound: (' + (n || '') + ':String) [Remove-LocalUser], UserNotFoundException', 'UserNotFound,Microsoft.PowerShell.Commands.RemoveLocalUserCommand', ctx.text) };
  if (lc(u.name) === 'administrateur') return { err: psError(ctx.name, 'Impossible de supprimer le compte ' + u.name + '.', 'PermissionDenied: (' + u.name + ':LocalUser) [Remove-LocalUser], InvalidOperationException', 'InvalidOperation,Microsoft.PowerShell.Commands.RemoveLocalUserCommand', ctx.text) };
  const run = () => { W_.localUserDel(ctx.s, u); return { objs: [], mutated: true }; }; return P.confirm === false ? run() : { objs: [], confirm: { text: ctx.text, steps: [{ op: 'Supprimer l’utilisateur local', target: u.name, run }] } };
});
K.CMD_MODULE.unshift([/^(get|close)-smb(session|openfile)$/, 'SmbShare', '2.0.0.0'], [/^get-filehash$/, 'Microsoft.PowerShell.Utility', '3.1.0.0'], [/^remove-localuser$/, 'Microsoft.PowerShell.LocalAccounts', '1.0.0.0']);
W_.psCmdlets = Object.keys(K.CMD);

})(typeof globalThis !== 'undefined' ? globalThis : window);
