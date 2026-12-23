/* ============================================================================
   Commandes du chapitre 16 (déploiement de postes), au-dessus de src/engine/38-wds.js :
   - wdsutil : /Initialize-Server, /Uninitialize-Server, /Get-Server, /Set-Server, /Start-Server, /Stop-Server, /Add-Image, /Set-Image ; le reste répond « non géré » ;
   - module WDS (Import-, Get-, Set-, Export-, Remove-, Enable-, Disable-Wds…) ; Install-WindowsFeature WDS, Get-WindowsFeature ;
   - reg.exe (clés du chapitre), copy et Copy-Item (vraies copies), del et Remove-Item (fichiers), Remove-DhcpServerv4OptionValue ;
   - console de Windows PE (Maj+F10) sur un poste nu : ipconfig, ping, type, wpeutil reboot.
   Noms de paramètres : Microsoft Learn. Libellés français des sorties : reconstitués (docs/A-VERIFIER.md, clés wdsutil-*, ps-wds*, winpe-*).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, AD = SIM.ad, WIN = SIM.win, WD = SIM.wds, E = SIM.emu; const L = E.L, W_ = E.win, C = W_.cmds, K = W_.psKit;
const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase();
const isServer = d => /server/i.test(d.os || '');

/* ------------------------------------------------------------------ textes d'erreur communs (console, wdsutil, PowerShell) */
U.av('wds-sizes', 'Tailles des fichiers .wim et Res.rwm : ordres de grandeur plausibles, pas des relevés.');
U.av('wds-errors', 'Messages d’erreur du rôle WDS (image, groupe, fichier ou pilote refusé) : causes documentées par Microsoft, textes français reconstitués.');
const MSG = {
  norole: () => 'Le rôle Services de déploiement Windows n’est pas installé sur ce serveur.', noinit: () => 'Le serveur des services de déploiement Windows n’est pas configuré.', already: () => 'Le serveur des services de déploiement Windows est déjà configuré.',
  badpath: () => 'Le chemin d’accès spécifié n’est pas valide.', novolume: r => 'Le volume ' + r.vol + ' n’existe pas sur ce serveur.', nofile: () => 'Le fichier spécifié est introuvable.', notboot: () => 'Ce fichier ne contient pas d’image de démarrage.', notinstall: () => 'Ce fichier ne contient pas d’image d’installation.',
  nores: () => 'Le fichier image spécifié ne contenait pas de section ressource.', nogroup: () => 'Le groupe d’images spécifié est introuvable.', needgroup: () => 'Précisez le groupe d’images.', noimage: () => 'L’image spécifiée est introuvable.', exists: r => 'Un élément portant ce nom existe déjà' + (r && r.name ? ' : ' + r.name : '') + '.', fileexists: () => 'Le fichier existe déjà.', badname: () => 'Le nom spécifié n’est pas valide.',
  notinf: () => 'Le fichier spécifié n’est pas un fichier .inf. Un paquet de pilotes se compose des fichiers .inf, .sys et .cat ; un programme d’installation (.exe, .msi) n’est pas accepté.', arch: r => 'L’architecture du pilote (' + r.arch + ') ne correspond pas.'
};
WD.msg = r => (MSG[r.code] || (() => 'Erreur ' + r.code))(r);
const ANSWER = { All: 'Oui', Known: 'Oui', None: 'Non' };
WD.ANSWER_LABEL = { None: 'Ne pas répondre aux ordinateurs clients', Known: 'Répondre uniquement aux ordinateurs clients connus', All: 'Répondre à tous les ordinateurs clients (connus et inconnus)' };
U.av('wds-answer-labels', 'Console WDS, onglet Réponse PXE : libellés français des trois choix reconstitués de l’anglais (Do not respond…, Respond only to known…, Respond to all…).');

/* ------------------------------------------------------------------ copies de fichiers réelles (copy, Copy-Item) */
/* rend true si la source existe et a été copiée ; null : source inconnue du modèle (l'ancienne réponse s'applique) */
WD.copy = function (W, d, src, dst) {
  if (!WD.hasFile(d, src) && !WD.wim(d, src)) return null; const name = src.slice(src.lastIndexOf('\\') + 1); const isDir = !!W_.dirNode(W, d, dst); let to = isDir ? dst.replace(/\\$/, '') + '\\' + name : dst;
  if (!W_.dirNode(W, d, to.slice(0, to.lastIndexOf('\\')))) return 'path'; if (!(W_.localRights(W, d, to.slice(0, to.lastIndexOf('\\'))) & 2)) return 'denied';
  const t = WD.text(d, src), w = WD.wim(d, src); if (t !== null) WD.write(d, to, t); else { WD.addFile(d, to); if (w) { d.win.wims = d.win.wims || {}; d.win.wims[to] = U.clone(w); } } W.touch('file'); return true;
};
/* suppression d'un fichier : true ; 'nofile' | 'path' | 'denied' ; null : réel, mais hors du modèle (dossier, joker, partage, fichier d'un autre rôle) */
WD.remove = function (W, d, path, o) {
  if (/^\\\\|[*?]/.test(path) || W_.dirNode(W, d, path)) return null; const i = path.lastIndexOf('\\'), dir = path.slice(0, i) || path.slice(0, 3), nd = W_.dirNode(W, d, dir); if (!nd) return 'path';
  if (![...nd.files.keys()].some(x => lc(x) === lc(path.slice(i + 1)))) return 'nofile'; if (!(o && o.rights) && !(W_.localRights(W, d, dir) & 2)) return 'denied';
  const mem = Object.keys(d._rt.userFiles || {}).some(x => lc(x) === lc(path)); if (!mem && (!d.win.wims || /^c:\\windows(\\|$)/i.test(path))) return null;
  WD.delFile(d, path); Object.keys(d.win.wims || {}).filter(x => lc(x) === lc(path)).forEach(x => delete d.win.wims[x]); d._rt.userFilesVer = (d._rt.userFilesVer || 0) + 1; W.touch('file'); return true;
};
/* « *.log », « budget-?.xlsx » : les fichiers du dossier qui correspondent. « * » seul (tout le dossier, avec confirmation) reste hors du modèle. */
const expand = (W, d, f) => { const i = f.lastIndexOf('\\'), mask = f.slice(i + 1); if (/^\\\\|[*?].*\\/.test(f) || !/[*?]/.test(mask) || /^\*(\.\*)?$/.test(mask)) return null; if (!W_.dirNode(W, d, f.slice(0, i + 1))) return null; const m = W_.dirMatch(W, d, f); return m ? [...m.files.keys()].map(n => f.slice(0, i + 1) + n) : []; };
const needArg = n => U.av('ps-needarg', 'PowerShell demanderait ici, ligne par ligne, la valeur de ' + n + ' ; le simulateur attend la commande complète.');
const notDel = f => U.av('del-unsupported', 'Suppression réelle, non gérée par le simulateur pour cet élément : ' + f + '. Un fichier précis, désigné par son chemin local, se supprime.');
C.del = C.erase = (s, a, o, r) => {
  const fs = a.filter(x => !/^\/[a-z](:.*)?$/i.test(x)); if (!fs.length) { o.e('La syntaxe de la commande n’est pas correcte.'); r.ok = false; return; }
  if (a.some(x => /^\/s$/i.test(x))) {   // /s : le même motif dans le dossier et tous ses sous-dossiers
    fs.map(x => W_.normPath(s.cwd, x)).forEach(f => {
      const i = f.lastIndexOf('\\'), mask = f.slice(i + 1); if (/^\\\\/.test(f) || /^\*(\.\*)?$/.test(mask) || W_.dirNode(s.W, s.d, f)) { o.w(notDel(f)); r.ok = false; return; }
      let n = 0; const walk = dir => { const nd = W_.dirNode(s.W, s.d, dir + (dir.length < 3 ? '\\' : '')); if (!nd) return; const m = W_.dirMatch(s.W, s.d, dir + '\\' + mask); (m ? [...m.files.keys()] : []).forEach(k => { const x = WD.remove(s.W, s.d, dir + '\\' + k); n++; if (x === true) { r.mutated = true; o.l(U.av('del-s-line', 'Fichier supprimé - ') + dir + '\\' + k); } else { r.ok = false; if (x === 'denied') { o.l(dir + '\\' + k); o.e('Accès refusé.'); } else o.w(notDel(dir + '\\' + k)); } }); [...nd.dirs].sort().forEach(k => walk(dir + '\\' + k)); };
      walk(f.slice(0, i)); if (!n) { o.e('Impossible de trouver ' + f); r.ok = false; }
    }); return;
  }
  fs.map(x => W_.normPath(s.cwd, x)).reduce((l, f) => { const x = expand(s.W, s.d, f); return l.concat(x && x.length ? x : [f].map(y => (x ? { none: y } : y))); }, []).forEach(f => { if (f.none) { o.e('Impossible de trouver ' + f.none); r.ok = false; return; } const x = WD.remove(s.W, s.d, f); if (x === true) { r.mutated = true; return; } r.ok = false; if (x === null) o.w(notDel(f)); else if (x === 'denied') { o.l(f); o.e('Accès refusé.'); } else o.e(x === 'path' ? 'Le chemin d’accès spécifié est introuvable.' : 'Impossible de trouver ' + f); });
};
K.def('Remove-Item', { p: ['path', 'literalpath'], pos: ['path'], sw: ['force', 'recurse', 'confirm', 'whatif'] }, (ctx, P) => {
  const piped = (ctx.input || []).map(x => x && x.FullName).filter(Boolean); const raw = P.path !== undefined ? P.path : P.literalpath !== undefined ? P.literalpath : piped.length ? piped : undefined; if (raw === undefined) return { objs: [], raw: [needArg('-Path')] }; const errLines = []; let mutated = false;
  if (P.whatif) return { objs: [], raw: [notDel('-WhatIf')] };
  [].concat(raw).map(String).reduce((l, q) => { const x = /^[A-Za-z]{3,}:/.test(q) ? null : expand(ctx.W, ctx.d, W_.normPath(ctx.s.cwd, q)); return l.concat(x || [q]); }, []).forEach(q => { const f = /^[A-Za-z]{3,}:/.test(q) ? q : W_.normPath(ctx.s.cwd, q); const x = f === q && /^[A-Za-z]{3,}:/.test(q) ? null : WD.remove(ctx.W, ctx.d, f); if (x === true) { mutated = true; return; }
    if (x === null) errLines.push(L(notDel(f), 'w'), L('')); else if (x === 'denied') errLines.push(...K.psError(ctx.name, 'Impossible de supprimer l’élément ' + f + ' : L’accès au chemin d’accès « ' + f + ' » est refusé.', 'PermissionDenied: (' + f + ':FileInfo) [Remove-Item], UnauthorizedAccessException', 'RemoveFileSystemItemUnAuthorizedAccess,Microsoft.PowerShell.Commands.RemoveItemCommand', ctx.text));
    else errLines.push(...K.psError(ctx.name, 'Impossible de trouver le chemin d’accès « ' + f + ' », car il n’existe pas.', 'ObjectNotFound: (' + f + ':String) [Remove-Item], ItemNotFoundException', 'PathNotFound,Microsoft.PowerShell.Commands.RemoveItemCommand', ctx.text)); });
  return { objs: [], errLines, mutated };
});
const copy0 = C.copy;
C.copy = (s, a, o, r, text) => { const f = a.filter(x => !/^\//.test(x)); if (!f.length) { o.e('La syntaxe de la commande n’est pas correcte.'); r.ok = false; return; } if (f.length < 2) return copy0(s, a, o, r, text); const x = WD.copy(s.W, s.d, W_.normPath(s.cwd, f[0]), W_.normPath(s.cwd, f[1])); if (x === null) return copy0(s, a, o, r, text); if (x !== true) { o.e(x === 'denied' ? 'Accès refusé.' : 'Le chemin d’accès spécifié est introuvable.'); r.ok = false; return; } o.l('        1 fichier(s) copié(s).'); r.mutated = true; };
K.def('Copy-Item', { p: ['path', 'destination'], pos: ['path', 'destination'], sw: ['force', 'recurse', 'passthru'] }, (ctx, P) => {
  if (P.path === undefined || P.destination === undefined) return { objs: [], raw: [needArg('-Path et -Destination')] }; const src = W_.normPath(ctx.s.cwd, String(P.path)); const x = WD.copy(ctx.W, ctx.d, src, W_.normPath(ctx.s.cwd, String(P.destination)));
  if (x === true) return { objs: [], mutated: true }; if (x === 'denied') return { err: K.psError(ctx.name, 'L’accès au chemin d’accès est refusé.', 'PermissionDenied: (' + src + ':FileInfo) [Copy-Item], UnauthorizedAccessException', 'CopyFileInfoItemUnauthorizedAccessError,Microsoft.PowerShell.Commands.CopyItemCommand', ctx.text) };
  return { err: K.psError(ctx.name, 'Impossible de trouver le chemin d’accès « ' + (x === 'path' ? P.destination : src) + ' », car il n’existe pas.', 'ObjectNotFound: (' + src + ':String) [Copy-Item], ItemNotFoundException', 'PathNotFound,Microsoft.PowerShell.Commands.CopyItemCommand', ctx.text) };
});

/* ------------------------------------------------------------------ chemins réseau (\\serveur\partage ou lecteur réseau S:) dans dir, type, cd et les redirections : mêmes contrôles que l'Explorateur (AD.shareAccess) */
const unc = (W, d, p) => { const m = /^\\\\([^\\]+)\\([^\\]+)(?:\\(.*))?$/.exec(p); if (!m) return null; const a = AD.shareAccess(W, d.id, p, 'read'); if (!a.ok && a.code !== 'denied') return null;
  const rs = U.isIP(m[1]) ? { ok: true, ip: m[1] } : N.resolve(W, d.id, m[1]); const c = rs.ok ? N.connect(W, d.id, rs.ip, 'tcp', 445) : null; if (!c || c.state !== 'open') return null;
  const srv = W.d(c.dstDev); const sh = (srv.win.shares || []).find(x => lc(x.name) === lc(m[2])); return sh ? { srv, path: sh.path.replace(/\\$/, '') + (m[3] ? '\\' + m[3] : ''), rights: a.ok ? a.rights : 0 } : null; };
const dirNode0 = W_.dirNode, rights0 = W_.localRights, read0 = E.WinShell.prototype.readFile; const isUnc = p => String(p).indexOf('\\\\') === 0;
W_.dirNode = (W, d, p) => { const q = W_.netPath(d, p); if (!q) return dirNode0(W, d, p); const u = unc(W, d, q); const n = u && dirNode0(W, u.srv, u.path); return n ? Object.assign({}, n, { name: q === p ? p : p.replace(/\\$/, '') }) : null; };
W_.localRights = (W, d, p) => { const q = W_.netPath(d, p); if (!q) return rights0(W, d, p); const u = unc(W, d, q); return u ? u.rights : 0; };
E.WinShell.prototype.readFile = function (path) {
  const q = W_.netPath(this.d, path); if (!q) return read0.call(this, path); const u = unc(this.W, this.d, q); if (!u) return { err: 'path' }; if (!(u.rights & 1)) return { err: 'denied' };
  const t = WD.text(u.srv, u.path); if (t !== null) return { text: t }; const i = u.path.lastIndexOf('\\'); const n = dirNode0(this.W, u.srv, u.path.slice(0, i)); const f = n && [...n.files.keys()].find(x => lc(x) === lc(u.path.slice(i + 1))); return f ? { text: '[contenu du fichier ' + f + ']' } : { err: 'file' };
};
/* « echo test > S:\essai.txt » écrit sur le serveur, avec les droits du partage et du dossier : la façon la plus courte de prouver un accès en écriture */
const write0 = E.WinShell.prototype.writeFile;
E.WinShell.prototype.writeFile = function (path, content, append, inner) {
  const q = W_.netPath(this.d, path); if (!q) return write0.call(this, path, content, append, inner);
  const res = { out: [], mutated: !!(inner && inner.mutated), ok: true }, fail = t => { res.out.push(L(t, 'e')); res.ok = false; return res; };
  const dir = q.slice(0, q.lastIndexOf('\\')), u = unc(this.W, this.d, dir); if (!u || !dirNode0(this.W, u.srv, u.path)) return fail('Le chemin d’accès spécifié est introuvable.');
  if (!(u.rights & 2)) return fail('Accès refusé.');
  const to = u.path.replace(/\\$/, '') + q.slice(q.lastIndexOf('\\')); WD.write(u.srv, to, (append ? WD.text(u.srv, to) || '' : '') + content); W_.seenShare(this.env, this.devId, q); return res;
};

/* ------------------------------------------------------------------ rôle */
W_.features = W_.features || Object.create(null);
W_.features.wds = (ctx, P) => {
  const had = WD.installed(ctx.d); if (!had) { WD.install(ctx.W, ctx.d); ctx.s.env.advance(60); ctx.s.env.touch('feature'); }
  return { objs: [], mutated: !had, raw: ['', 'Success Restart Needed Exit Code      Feature Result', '------- -------------- ---------      --------------', had ? 'True    No             NoChangeNeeded {}' : 'True    No             Success        {Services de déploiement Windows, Serveur de déploiement, Serveur de transport}', ''] };
};
U.av('ps-get-feature', 'Get-WindowsFeature : colonnes Display Name, Name et Install State d’après la documentation ; le simulateur n’affiche que les rôles qu’il connaît (la vraie liste en compte plus de deux cents). Noms français des rôles reconstitués.');
K.def('Get-WindowsFeature', { p: ['name', 'computername'], pos: ['name'], sw: [] }, (ctx, P) => {
  const d = ctx.d, w = d.win; if (!isServer(d) && d.id !== 'PC-ADM') return { err: K.notRecognized(ctx) };   /* module ServerManager : absent d'un poste sans les outils d'administration */
  if (!isServer(d)) return { err: K.psError(ctx.name, U.av('ps-install-feature-client', 'Install-WindowsFeature ne s’exécute que sur Windows Server : la cible est un système client.').replace('Install-', 'Get-'), 'DeviceError: (localhost:String) [Get-WindowsFeature], Exception', 'WindowsServer_NotSupported_ClientSKU,Microsoft.Windows.ServerManager.Commands.GetWindowsFeatureCommand', ctx.text) };
  const rows = [['AD-Domain-Services', 'Services AD DS', !!w.ad || !!(w.features && w.features['AD-Domain-Services'])], ['DHCP', 'Serveur DHCP', !!w.dhcp], ['DNS', 'Serveur DNS', !!w.dns], ['Web-Server', 'Serveur Web (IIS)', !!w.iis], ['WDS', 'Services de déploiement Windows', WD.installed(d)], ['WDS-Deployment', 'Serveur de déploiement', WD.installed(d), 1], ['WDS-Transport', 'Serveur de transport', WD.installed(d), 1]];
  const pats = K.listOf(P.name).map(String); const hit = rows.filter(r => !pats.length || pats.some(p => U.globToRe(lc(p)).test(lc(r[0]))));
  if (!hit.length) return { err: K.psError(ctx.name, U.av('ps-get-feature-unknown', 'Le simulateur ne connaît pas cette fonctionnalité : ' + pats.join(', ') + '.'), 'ObjectNotFound: (' + pats.join(',') + ':String) [Get-WindowsFeature], Exception', 'NameDoesNotExist,Microsoft.Windows.ServerManager.Commands.GetWindowsFeatureCommand', ctx.text) };
  return { objs: [], raw: ['', E.padR('Display Name', 56) + E.padR('Name', 24) + 'Install State', E.padR('------------', 56) + E.padR('----', 24) + '-------------'].concat(hit.map(r => E.padR(' '.repeat(r[3] ? 4 : 0) + '[' + (r[2] ? 'X' : ' ') + '] ' + r[1], 56) + E.padR(r[0], 24) + '    ' + (r[2] ? 'Installed' : 'Available')), ['']) };
});

/* contenu d'un .wim : le numéro et le nom servent à choisir l'image à importer */
U.av('ps-windows-image', 'Get-WindowsImage : propriétés ImageIndex, ImageName et ImageDescription exactes (Microsoft Learn) ; ImageSize n’est pas affichée, le simulateur ne connaît pas la taille des images.');
K.def('Get-WindowsImage', { p: ['imagepath', 'index', 'name'], pos: [], sw: [] }, (ctx, P) => {
  if (P.imagepath === undefined) return K.badArg(ctx, 'le paramètre -ImagePath est obligatoire (les images montées ne sont pas simulées)');
  if (!ctx.s.elevated) return { err: K.psError(ctx.name, 'L’opération demandée nécessite une élévation.', 'NotSpecified: (:) [Get-WindowsImage], COMException', 'Microsoft.Dism.Commands.GetWindowsImageCommand') };
  const path = W_.normPath(ctx.s.cwd, String(P.imagepath)), w = WD.wim(ctx.d, path); if (!w) return { err: K.psError(ctx.name, 'Le fichier spécifié est introuvable.', 'NotSpecified: (:) [Get-WindowsImage], COMException', 'Microsoft.Dism.Commands.GetWindowsImageCommand') };
  const l = w.images.filter(x => (P.index === undefined || +P.index === x.index) && (P.name === undefined || lc(P.name) === lc(x.name)));
  return { objs: l.map(x => ({ ImageIndex: x.index, ImageName: x.name, ImageDescription: x.name, __t: 'wimimage' })) };
});

/* ------------------------------------------------------------------ wdsutil */
U.av('wdsutil-output', 'wdsutil : bannière, titres de /Get-Server /Show:Config, « La commande s’est terminée correctement. » et messages d’erreur traduits de l’anglais ; /Show:Config réduit aux rubriques que le simulateur calcule.');
U.av('wdsutil-unsupported', 'Option réelle de wdsutil non gérée par le simulateur. Gérées : /Initialize-Server, /Uninitialize-Server, /Get-Server, /Set-Server (/AnswerClients, /UseDhcpPorts, /DhcpOption60, /NewMachineNamingPolicy, /WdsUnattend), /Start-Server, /Stop-Server, /Add-Image, /Set-Image.');
const REAL_VERB = /^\/(add|approve|convert|copy|create|delete|disable|disconnect|enable|export|get|initialize|new|prestage|reject|remove|replace|set|start|stop|uninitialize|update)-[a-z]+$/i;
C.wdsutil = (s, a, o) => {
  const d = s.d, W = s.W; if (!isServer(d) || !WD.installed(d)) { o.l('\'wdsutil\' n’est pas reconnu en tant que commande interne', 'e'); o.l('ou externe, un programme exécutable ou un fichier de commandes.', 'e'); o.blank(); return { ok: false }; }
  const opt = {}; const flags = []; a.forEach(x => { const m = x.match(/^[\/-]([A-Za-z0-9-]+)(?::([\s\S]*))?$/); if (m) { const k = lc(m[1]); opt[k] = m[2] === undefined ? true : m[2].replace(/^"|"$/g, ''); flags.push(k); } });
  const verb = '/' + (flags.find(f => /-/.test(f) && !/^(progress|verbose)$/.test(f)) || flags[0] || ''); o.blank(); o.l('Services de déploiement Windows - Utilitaire de gestion [version ' + W_.build(d) + ']'); o.l('© Microsoft Corporation. Tous droits réservés.'); o.blank();
  const end = (mut) => { o.l('La commande s’est terminée correctement.'); o.blank(); return { ok: true, mutated: !!mut }; };
  const err = m => { o.e('Une erreur s’est produite lors de l’exécution de la commande.'); o.e('Description de l’erreur : ' + m); o.blank(); return { ok: false }; };
  const nope = x => { o.w(U.av('wdsutil-unsupported', 'Option réelle de wdsutil non gérée par le simulateur : ' + x + '. Gérées : /Initialize-Server, /Uninitialize-Server, /Get-Server, /Set-Server, /Start-Server, /Stop-Server, /Add-Image, /Set-Image. La console Services de déploiement Windows et les applets …-Wds… font le reste.')); o.blank(); return { ok: false }; };
  if (opt.server && lc(opt.server).split('.')[0] !== lc(d.name)) return nope('/Server:' + opt.server);
  if (!s.elevated) return err('Accès refusé.');
  const c = WD.cfg(d); const bool = v => (/^(yes|oui)$/i.test(v) ? true : /^(no|non)$/i.test(v) ? false : null);
  if (verb === '/initialize-server') { if (typeof opt.reminst !== 'string') return err('Le paramètre /RemInst:<chemin> est obligatoire.'); const r = WD.initialize(W, d, opt.reminst); if (!r.ok) return err(WD.msg(r)); s.env.advance(20); s.env.touch('wds'); return end(true); }
  if (verb === '/uninitialize-server') { const r = WD.uninitialize(W, d); if (!r.ok) return err(WD.msg(r)); s.env.advance(10); s.env.touch('wds'); return end(true); }
  if (verb === '/start-server') { if (!c.init) return err(WD.msg({ code: 'noinit' })); if (d.win.svc.WDSServer.start === 'disabled') return err('Le service ne peut pas être démarré, car il est désactivé.'); WIN.setSvc(W, d.id, 'WDSServer', 'running'); s.env.touch('wds'); return end(true); }
  if (verb === '/stop-server') { WIN.setSvc(W, d.id, 'WDSServer', 'stopped'); s.env.touch('wds'); return end(true); }
  if (verb === '/get-server') { if (!opt.show) return err('Le paramètre /Show:{Config | Images | All} est obligatoire.'); const what = lc(opt.show); if (['config', 'images', 'all'].indexOf(what) < 0) return err('Valeur non valide pour /Show.'); if (what !== 'images') showConfig(o, W, d); if (what !== 'config') showImages(o, d); return end(); }
  if (verb === '/set-server') {
    if (!c.init) return err(WD.msg({ code: 'noinit' })); const known = ['set-server', 'server', 'answerclients', 'usedhcpports', 'dhcpoption60', 'newmachinenamingpolicy', 'wdsunattend', 'policy', 'file', 'architecture', 'commandlineprecedence', 'verbose', 'progress']; const bad = flags.find(f => known.indexOf(f) < 0); if (bad) return nope('/' + bad);
    let n = 0; const todo = [];
    if (opt.answerclients !== undefined) { const v = { all: 'All', known: 'Known', none: 'None' }[lc(opt.answerclients)]; if (!v) return err('Valeur non valide pour /AnswerClients : All, Known ou None.'); todo.push(() => { c.answer = v; }); n++; }
    if (opt.usedhcpports !== undefined) { const v = bool(opt.usedhcpports); if (v === null) return err('Valeur non valide pour /UseDhcpPorts : Yes ou No.'); if (!v && !d.win.dhcp) return nope('/UseDhcpPorts:No sur un serveur sans DHCP (le port 67 n’a pas d’autre occupant : laisse Yes)'); todo.push(() => { c.noDhcpPorts = !v; }); n++; }
    if (opt.dhcpoption60 !== undefined) { const v = bool(opt.dhcpoption60); if (v === null) return err('Valeur non valide pour /DhcpOption60 : Yes ou No.'); if (v && !d.win.dhcp) return err(U.av('wdsutil-opt60', 'Le service DHCP n’est pas installé sur ce serveur : l’option 60 n’a de sens que si DHCP et WDS sont sur la même machine.')); n++; }
    if (opt.newmachinenamingpolicy !== undefined) { const v = String(opt.newmachinenamingpolicy); if (!/%\d*(Username|#|First|Last|MAC)/i.test(v)) return err('Stratégie de nommage non valide.'); todo.push(() => { c.naming = v; }); n++; }
    if (opt.wdsunattend) {
      if (opt.policy !== undefined) { if (!/^(enabled|disabled)$/i.test(opt.policy)) return err('Valeur non valide pour /Policy : Enabled ou Disabled.'); todo.push(() => { c.unattend.enabled = /^enabled$/i.test(opt.policy); }); n++; }
      if (opt.file !== undefined) { if (!/^x64(uefi)?$/i.test(opt.architecture || '')) return err('Le paramètre /Architecture est obligatoire avec /File.'); if (opt.file && WD.text(d, c.remInst + '\\' + opt.file) === null) return err(WD.msg({ code: 'nofile' })); if (!/uefi/i.test(opt.architecture)) return nope('/Architecture:x64 (postes BIOS : aucun dans ce lab ; le poste neuf démarre en UEFI, x64uefi)'); todo.push(() => { c.unattend.file = opt.file === true ? '' : opt.file; }); n++; }
    }
    if (!n) return err('Aucun paramètre à modifier.'); todo.forEach(f => f()); s.env.touch('wds'); return end(true);
  }
  if (verb === '/add-image') {
    if (typeof opt.imagefile !== 'string') return err('Le paramètre /ImageFile:<chemin> est obligatoire.'); const p = W_.normPath(s.cwd, opt.imagefile); let r;
    if (/^boot$/i.test(opt.imagetype || '')) r = WD.addBoot(W, d, p, { name: opt.name }); else if (/^install$/i.test(opt.imagetype || '')) { if (opt.imagegroup && !c.groups.some(x => lc(x.name) === lc(opt.imagegroup))) { const q = WD.addGroup(W, d, opt.imagegroup); if (!q.ok) return err(WD.msg(q)); } r = WD.addInstall(W, d, p, { group: opt.imagegroup, names: opt.singleimage ? [opt.singleimage] : null, newName: opt.name }); } else return err('Le paramètre /ImageType:{Boot | Install} est obligatoire.');
    if (!r.ok) return err(WD.msg(r)); s.env.advance(90); s.env.touch('wds'); return end(true);
  }
  if (verb === '/set-image') {
    if (!/^install$/i.test(opt.imagetype || '')) return nope('/Set-Image sur une image de démarrage'); const x = WD.findImage(d, opt.image || '', opt.imagegroup); if (!x) return err(WD.msg({ code: 'noimage' })); let n = 0;
    if (opt.enabled !== undefined) { const v = bool(opt.enabled); if (v === null) return err('Valeur non valide pour /Enabled : Yes ou No.'); x.im.enabled = v; n++; }
    if (opt.unattendfile !== undefined) { const r = WD.attach(W, d, x.gr, x.im, opt.unattendfile === '' || opt.unattendfile === true ? '' : W_.normPath(s.cwd, opt.unattendfile)); if (!r.ok) return err(WD.msg(r)); n++; }
    if (!n) return nope('/Set-Image sans /Enabled ni /UnattendFile'); s.env.touch('wds'); return end(true);
  }
  if (!flags.length || opt['?'] || opt.help) return nope('/? (aide)');
  if (REAL_VERB.test(verb)) return nope(verb); return err('Commande non reconnue : ' + (a[0] || '') + '.');
};
const oui = v => (v ? 'Oui' : 'Non');
function showConfig(o, W, d) {
  const c = WD.cfg(d); const dh = d.win.dhcp; const row = (k, v) => o.l('    ' + k + ' : ' + v);
  o.l('INFORMATIONS DE CONFIGURATION DU SERVEUR ' + W_.fqdn(d)); o.blank(); o.l('  État de l’installation :'); row('Emplacement de RemoteInstall', c.init ? c.remInst : '<non configuré>'); row('État du service WDSServer', WIN.svcRunning(d, 'WDSServer') ? 'En cours d’exécution' : 'Arrêté'); o.blank(); if (!c.init) return;
  o.l('  Stratégie de réponse :'); row('Répondre aux clients', ANSWER[c.answer]); row('Répondre uniquement aux clients connus', oui(c.answer === 'Known')); o.blank();
  o.l('  Configuration DHCP :'); row('Service DHCP', dh ? 'Installé' : 'Non installé'); row('Option DHCP 60 configurée', oui(!!(dh && (dh.serverOptions || {})[60] !== undefined))); row('Utiliser les ports DHCP', oui(!c.noDhcpPorts)); o.blank();
  o.l('  Stratégie de nommage des nouveaux ordinateurs :'); row('Stratégie', c.naming); o.blank();
  o.l('  Stratégie d’installation sans assistance (client WDS) :'); row('Activée', oui(c.unattend.enabled)); row('Fichier x64 UEFI', c.unattend.file || '<non configuré>'); o.blank();
}
function showImages(o, d) {
  const c = WD.cfg(d); o.l('IMAGES DE DÉMARRAGE'); o.blank(); if (!c.boot.length) o.l('    <aucune>'); c.boot.forEach(b => o.l('    ' + b.name + '   [' + b.file + ', ' + b.arch + ', ' + b.build + ', ' + (b.enabled ? 'activée' : 'désactivée') + ']')); o.blank();
  o.l('IMAGES D’INSTALLATION'); o.blank(); if (!c.groups.length) o.l('    <aucun groupe d’images>'); c.groups.forEach(gr => { o.l('  Groupe : ' + gr.name); gr.images.forEach(i => o.l('    ' + i.name + '   [' + i.file + ', ' + i.build + ', ' + (i.enabled ? 'activée' : 'désactivée') + ', fichier de réponses : ' + (i.unattend ? 'oui' : 'non') + ']')); }); o.blank();
}

/* ------------------------------------------------------------------ module PowerShell WDS */
U.av('ps-wds-output', 'Module WDS : noms d’applets et de paramètres d’après Microsoft Learn ; propriétés affichées réduites à celles que le simulateur tient à jour (ImageName, FileName, Architecture, Enabled…), ordre et mise en page non relevés.');
const wds = (name, spec, fn, ro) => K.def(name, spec, (ctx, P) => {
  if (!WD.installed(ctx.d)) return { err: K.psError(ctx.name, 'Le terme «' + ctx.name + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + ctx.name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', ctx.text) };
  if (!ctx.s.elevated) return { err: K.psError(ctx.name, 'Accès refusé.', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'MI RESULT 2,' + ctx.name, ctx.text) };
  if (P.__unknown) return K.badArg(ctx, 'paramètre non géré par le simulateur : ' + P.__unknown);
  const c = WD.cfg(ctx.d); if (!c.init) return fail(ctx, { code: 'noinit' }); return fn(ctx, P, c);
});
const fail = (ctx, r) => ({ err: K.psError(ctx.name, WD.msg(r), 'InvalidOperation: (:) [' + ctx.name + '], CimException', 'WDS,' + ctx.name, ctx.text) });
const path = (ctx, p) => W_.normPath(ctx.s.cwd, String(p || ''));
const bObj = b => ({ __t: 'wdsboot', ImageName: b.name, FileName: b.file, Architecture: 'X64', Version: b.build, DisplayOrder: b.order, Enabled: b.enabled, DriverPackages: '{' + b.drivers.map(x => x.name).join(', ') + '}' });
const iObj = (gr, i) => ({ __t: 'wdsinst', ImageName: i.name, ImageGroup: gr.name, FileName: i.file, Architecture: 'X64', Version: i.build, Enabled: i.enabled, UnattendFilePresent: !!i.unattend });
const dObj = x => ({ __t: 'wdsdrv', Name: x.name, Id: x.id, Class: x.cls, Architecture: x.arch === 'x64' ? 'X64' : 'X86', InfFile: x.inf, Enabled: x.enabled });
const done = (ctx, objs, sec) => { if (sec) ctx.s.env.advance(sec); ctx.s.env.touch('wds'); return { objs: objs || [], mutated: true }; };
const inName = (ctx, v) => String(v !== undefined ? v : (ctx.input[0] && ctx.input[0].ImageName) || '');
const bootOf = (ctx, P, c) => c.boot.find(b => lc(b.name) === lc(inName(ctx, P.imagename)) && (!P.filename || lc(b.file) === lc(P.filename)));
const instOf = (ctx, P) => WD.findImage(ctx.d, inName(ctx, P.imagename), P.imagegroup || (P.imagename === undefined && ctx.input[0] && ctx.input[0].ImageGroup));
wds('Import-WdsBootImage', { p: ['path', 'newimagename', 'newdescription', 'displayorder', 'newfilename', 'transmissionname'], pos: ['path'], sw: ['skipverify', 'multicast'] }, (ctx, P) => { const r = WD.addBoot(ctx.W, ctx.d, path(ctx, P.path), { name: P.newimagename && String(P.newimagename), desc: P.newdescription && String(P.newdescription), order: +P.displayorder || undefined, file: P.newfilename && String(P.newfilename) }); return r.ok ? done(ctx, [bObj(r.boot)], 60) : fail(ctx, r); });
wds('Get-WdsBootImage', { p: ['imagename', 'architecture', 'filename'], pos: [], sw: [] }, (ctx, P, c) => { const l = c.boot.filter(b => !P.imagename || lc(b.name) === lc(P.imagename)); return P.imagename && !l.length ? fail(ctx, { code: 'noimage' }) : { objs: l.map(bObj) }; });
wds('Remove-WdsBootImage', { p: ['imagename', 'architecture', 'filename'], pos: [], sw: ['confirm'] }, (ctx, P, c) => { const b = bootOf(ctx, P, c); if (!b) return fail(ctx, { code: 'noimage' }); c.boot = c.boot.filter(x => x !== b); WD.delFile(ctx.d, WD.bootPath(ctx.d, b)); return done(ctx); });
[['Enable', true], ['Disable', false]].forEach(([v, on]) => {
  wds(v + '-WdsBootImage', { p: ['imagename', 'architecture', 'filename'], pos: [], sw: [] }, (ctx, P, c) => { const b = bootOf(ctx, P, c); if (!b) return fail(ctx, { code: 'noimage' }); b.enabled = on; return done(ctx, [bObj(b)]); });
  wds(v + '-WdsInstallImage', { p: ['imagename', 'imagegroup', 'filename'], pos: [], sw: [] }, (ctx, P) => { const x = instOf(ctx, P); if (!x) return fail(ctx, { code: 'noimage' }); x.im.enabled = on; return done(ctx, [iObj(x.gr, x.im)]); });
});
wds('New-WdsInstallImageGroup', { p: ['name', 'securitydescriptor'], pos: ['name'], sw: [] }, (ctx, P) => { if (P.securitydescriptor) return K.badArg(ctx, '-SecurityDescriptor n’est pas géré par le simulateur : crée le groupe, puis règle ses droits avec icacls ou l’onglet Sécurité'); const r = WD.addGroup(ctx.W, ctx.d, String(P.name || '')); return r.ok ? done(ctx, [{ __t: 'wdsgrp', Name: r.group.name }]) : fail(ctx, r); });
wds('Get-WdsInstallImageGroup', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P, c) => { const l = c.groups.filter(x => !P.name || lc(x.name) === lc(P.name)); return P.name && !l.length ? fail(ctx, { code: 'nogroup' }) : { objs: l.map(x => ({ __t: 'wdsgrp', Name: x.name, Path: WD.groupPath(ctx.d, x) })) }; });
wds('Import-WdsInstallImage', { p: ['path', 'imagegroup', 'imagename', 'unattendfile', 'newimagename', 'newdescription', 'displayorder', 'newfilename'], pos: ['path'], sw: ['skipverify', 'multicast'] }, (ctx, P) => {
  const uf = P.unattendfile ? path(ctx, P.unattendfile) : ''; if (uf && WD.text(ctx.d, uf) === null) return fail(ctx, { code: 'nofile' });
  const r = WD.addInstall(ctx.W, ctx.d, path(ctx, P.path), { group: P.imagegroup && String(P.imagegroup), names: P.imagename ? K.listOf(P.imagename).map(String) : null, newName: P.newimagename && String(P.newimagename) }); if (!r.ok) return fail(ctx, r); if (uf) r.images.forEach(i => WD.attach(ctx.W, ctx.d, r.group, i, uf)); return done(ctx, r.images.map(i => iObj(r.group, i)), 240);
});
wds('Get-WdsInstallImage', { p: ['imagename', 'imagegroup', 'filename'], pos: [], sw: [] }, (ctx, P, c) => { const out = []; c.groups.forEach(gr => { if (!P.imagegroup || lc(gr.name) === lc(P.imagegroup)) gr.images.forEach(i => { if (!P.imagename || lc(i.name) === lc(P.imagename)) out.push(iObj(gr, i)); }); }); return P.imagename && !out.length ? fail(ctx, { code: 'noimage' }) : { objs: out }; });
wds('Set-WdsInstallImage', { p: ['imagename', 'imagegroup', 'filename', 'unattendfile', 'newimagename', 'newdescription', 'displayorder', 'userfilter'], pos: [], sw: ['overwriteunattend'] }, (ctx, P) => {
  const x = instOf(ctx, P); if (!x) return fail(ctx, { code: 'noimage' }); if (P.userfilter !== undefined) return K.badArg(ctx, '-UserFilter (descripteur SDDL) n’est pas géré par le simulateur : les droits se règlent sur le groupe d’images (icacls ou onglet Sécurité)');
  if (P.unattendfile) { if (x.im.unattend && !P.overwriteunattend) return { err: K.psError(ctx.name, U.av('ps-wds-overwrite', 'Un fichier d’installation sans assistance est déjà associé à cette image. Utilisez -OverwriteUnattend pour le remplacer.'), 'ResourceExists: (:) [Set-WdsInstallImage], CimException', 'WDS,Set-WdsInstallImage', ctx.text) }; const r = WD.attach(ctx.W, ctx.d, x.gr, x.im, path(ctx, P.unattendfile)); if (!r.ok) return fail(ctx, r); }
  if (P.newimagename) x.im.name = String(P.newimagename); if (P.newdescription) x.im.desc = String(P.newdescription); return done(ctx, [iObj(x.gr, x.im)]);
});
wds('Remove-WdsInstallImage', { p: ['imagename', 'imagegroup', 'filename'], pos: [], sw: ['confirm'] }, (ctx, P) => { const x = instOf(ctx, P); if (!x) return fail(ctx, { code: 'noimage' }); if (x.im.unattend) WD.delFile(ctx.d, x.im.unattend); x.gr.images = x.gr.images.filter(i => i !== x.im); WD.delFile(ctx.d, WD.wimPath(ctx.d, x.gr, x.im)); return done(ctx); });
wds('Export-WdsInstallImage', { p: ['destination', 'imagename', 'imagegroup', 'filename', 'newimagename', 'newdescription'], pos: ['destination'], sw: ['append', 'force'] }, (ctx, P) => { const x = instOf(ctx, P); if (!x) return fail(ctx, { code: 'noimage' }); const dst = path(ctx, P.destination); if (P.force && WD.wim(ctx.d, dst) && (ctx.d.win.wims || {})[dst]) delete ctx.d.win.wims[dst]; const r = WD.exportImage(ctx.W, ctx.d, x.gr, x.im, dst); return r.ok ? done(ctx, [iObj(x.gr, x.im)], 180) : fail(ctx, r); });
wds('Import-WdsDriverPackage', { p: ['path', 'architecture', 'displayname', 'groupname'], pos: ['path'], sw: [] }, (ctx, P) => {
  const raw = String(P.path || ''); if (!/^([A-Za-z]:\\|\\\\)/.test(raw)) return K.badArg(ctx, '-Path attend un chemin d’accès complet vers le fichier .inf'); const p0 = path(ctx, raw); if (P.groupname) return K.badArg(ctx, '-GroupName : les groupes de pilotes ne sont pas gérés par le simulateur');
  const r = WD.addDriver(ctx.W, ctx.d, p0, { arch: P.architecture && String(P.architecture), name: P.displayname && String(P.displayname) }); return r.ok ? done(ctx, [dObj(r.pkg)], 10) : fail(ctx, r);
});
wds('Get-WdsDriverPackage', { p: ['name', 'id', 'architecture'], pos: ['name'], sw: [] }, (ctx, P, c) => ({ objs: c.drivers.filter(x => (!P.name || lc(x.name) === lc(P.name)) && (!P.id || lc(x.id) === lc(P.id))).map(dObj) }));
const drvOf = (ctx, P, c) => { const i = ctx.input[0]; const nm = P.name !== undefined ? P.name : i && i.Name, id = P.id !== undefined ? P.id : i && !P.name && i.Id; return c.drivers.find(x => (id ? lc(x.id) === lc(id) : lc(x.name) === lc(nm)) && (P.architecture === undefined || lc(x.arch) === lc(P.architecture))); };
wds('Add-WdsDriverPackage', { p: ['name', 'id', 'architecture', 'imagename', 'filename', 'groupname'], pos: ['name'], sw: [] }, (ctx, P, c) => {
  if (P.groupname) return K.badArg(ctx, '-GroupName : les groupes de pilotes ne sont pas gérés par le simulateur'); if (!P.imagename) return K.badArg(ctx, '-ImageName (image de démarrage) et -Architecture sont obligatoires'); const x = drvOf(ctx, P, c); if (!x) return fail(ctx, { code: 'nofile' });
  const b = c.boot.find(y => lc(y.name) === lc(P.imagename)); if (!b) return fail(ctx, { code: 'noimage' }); const r = WD.injectDriver(ctx.W, ctx.d, x, b); return r.ok ? done(ctx, [dObj(x)], 60) : fail(ctx, r);
});
wds('Remove-WdsDriverPackage', { p: ['name', 'id', 'architecture'], pos: ['name'], sw: ['confirm'] }, (ctx, P, c) => { const x = drvOf(ctx, P, c); if (!x) return fail(ctx, { code: 'nofile' }); c.drivers = c.drivers.filter(y => y !== x); return done(ctx); });
K.unsupported('Select-String', 'le Bloc-notes (notepad suivi du nom du fichier)');
/* applets réelles du module, non émulées : dit comme tel */
['Get-WdsClient', 'Approve-WdsClient', 'Deny-WdsClient', 'New-WdsClient', 'Set-WdsClient', 'Remove-WdsClient', 'Set-WdsBootImage', 'Set-WdsInstallImageGroup', 'Remove-WdsInstallImageGroup', 'Copy-WdsInstallImage', 'Export-WdsBootImage', 'Enable-WdsDriverPackage', 'Disable-WdsDriverPackage'].forEach(n => K.unsupported(n, 'la console « Services de déploiement Windows »'));
/* cmd : dir dit pourquoi un partage n'est pas joignable ; cd refuse un chemin réseau (seul PowerShell sait s'y placer) */
U.av('cmd-unc', 'cmd.exe et les chemins réseau : « Le chemin réseau n’a pas été trouvé. », « Le nom de réseau est introuvable. » et le refus de cd (« CMD ne prend pas en charge les chemins UNC comme répertoires en cours. ») reconstitués en français, à valider par capture.');
const dir0 = C.dir, cd0 = C.cd; const target = a => a.find(x => !/^\//.test(x)) || '';
C.dir = (s, a, o, r, text) => { const f = W_.normPath(s.cwd, target(a) || '.'), p = W_.netPath(s.d, f); if (p && !W_.dirNode(s.W, s.d, f)) { const x = AD.shareAccess(s.W, s.devId, p, 'read'); const m = x.ok ? '' : { badnetpath: 'Le chemin réseau n’a pas été trouvé.', badnetname: 'Le nom de réseau est introuvable.', badpath: 'La syntaxe du nom de fichier, de répertoire ou de volume est incorrecte.' }[x.code]; if (m) { o.e(m); r.ok = false; return; } } dir0(s, a, o, r, text); if (p && r.ok !== false) W_.seenShare(s.env, s.devId, p); };
/* contenu d'un partage affiché : même preuve que l'ouvrir dans l'explorateur ou par net use */
W_.seenShare = (env, id, p) => { const m = /^\\\\[^\\]+\\[^\\]+/.exec(p); if (m) env.obs('share:' + id + ':' + m[0], true); };
C.cd = C.chdir = (s, a, o, r, text) => { const p = target(a); if (isUnc(p)) { o.e("'" + p + "'"); o.e('CMD ne prend pas en charge les chemins UNC comme répertoires en cours.'); r.ok = false; return; } return cd0(s, a, o, r, text); };

/* ------------------------------------------------------------------ DHCP : retirer une option */
K.def('Remove-DhcpServerv4OptionValue', { p: ['scopeid', 'optionid', 'computername'], pos: [], sw: ['confirm'] }, (ctx, P) => {
  const dh = ctx.d.win.dhcp; if (!dh) return { err: K.psError(ctx.name, 'Le terme «' + ctx.name + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable.', 'ObjectNotFound: (' + ctx.name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', ctx.text) };
  if (!ctx.s.elevated) return { err: K.psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'WIN32 5,' + ctx.name, ctx.text) }; if (P.optionid === undefined) return K.badArg(ctx, 'le paramètre -OptionId est obligatoire');
  const sc = P.scopeid ? dh.scopes.find(x => x.id === String(P.scopeid)) : null; if (P.scopeid && !sc) return { err: K.psError(ctx.name, 'L’étendue DHCP spécifiée est introuvable.', 'ObjectNotFound: (:) [' + ctx.name + '], CimException', 'DHCP 20010,' + ctx.name, ctx.text) }; const h = sc ? sc.options : dh.serverOptions; const ids = K.listOf(P.optionid).map(Number);
  if (ids.some(i => !h || h[i] === undefined)) return { err: K.psError(ctx.name, U.av('ps-dhcp-remove-option', 'L’option spécifiée est introuvable' + (sc ? ' dans l’étendue ' + sc.id : ' dans les options de serveur') + '.'), 'ObjectNotFound: (:) [' + ctx.name + '], CimException', 'DHCP 20010,' + ctx.name, ctx.text) }; ids.forEach(i => { delete h[i]; }); ctx.s.env.touch('dhcp'); return { objs: [], mutated: true };
});

/* ------------------------------------------------------------------ registre : reg.exe sur les clés que le simulateur connaît */
U.av('reg-exe', 'reg query, add et delete : mise en page de reg query et « L’opération a réussi. » conformes à l’usage ; texte français de l’erreur « clé ou valeur introuvable » reconstitué.');
const long = k => k.replace(/^HKLM/, 'HKEY_LOCAL_MACHINE');
const num = (t, v) => (t === 'REG_DWORD' ? (/^0x/i.test(v) ? parseInt(v, 16) : /^\d+$/.test(v) ? +v : NaN) : v);
C.reg = (s, a, o) => {
  const d = s.d; const op = lc(a[0]); const key = WD.hive(a[1] || ''); const arg = f => { const i = a.findIndex(x => lc(x) === f); return i < 0 ? undefined : a[i + 1]; }; const has = f => a.some(x => lc(x) === f); const missing = () => { o.e('ERREUR : Le système n’a pas trouvé la clé ou la valeur de Registre spécifiée.'); return { ok: false }; };
  const other = () => { o.w(U.av('reg-unsupported', 'Commande reg réelle, mais le simulateur ne gère que query, add et delete sur les clés utiles aux tickets (service WdsServer).')); o.blank(); return { ok: false }; };
  if (['query', 'add', 'delete'].indexOf(op) < 0 || !/\\services\\wdsserver(\\|$)/i.test(key)) return other(); const regs = d.win.reg || {}; const under = Object.keys(regs).filter(k => lc(k) === lc(key) || lc(k).indexOf(lc(key) + '\\') === 0); if (!under.length) return missing();
  const show = (k, names) => { o.blank(); o.l(long(k)); names.forEach(n => { const v = regs[k][n]; o.l('    ' + n + '    ' + v.type + '    ' + (v.type === 'REG_DWORD' ? '0x' + (+v.data).toString(16) : v.data)); }); }; const exact = Object.keys(regs).find(k => lc(k) === lc(key)); const vn = arg('/v'); const find = n => Object.keys(regs[exact]).find(x => lc(x) === lc(n));
  if (op === 'query') { if (vn !== undefined) { if (!exact || !find(vn)) { o.blank(); return missing(); } show(exact, [find(vn)]); o.blank(); return { ok: true }; } if (exact) show(exact, Object.keys(regs[exact])); if (has('/s') || !exact) under.filter(k => k !== exact).forEach(k => { if (has('/s')) show(k, Object.keys(regs[k])); else { o.blank(); o.l(long(k)); } }); o.blank(); return { ok: true }; }
  if (!s.elevated) { o.e('ERREUR : Accès refusé.'); return { ok: false }; } if (!exact || vn === undefined) return other();
  if (op === 'add') { const t = (arg('/t') || 'REG_SZ').toUpperCase(); const v = num(t, arg('/d') === undefined ? (t === 'REG_DWORD' ? '0' : '') : arg('/d')); if (t === 'REG_DWORD' && isNaN(v)) { o.e('ERREUR : Syntaxe non valide.'); return { ok: false }; } const wr = () => { regs[exact][find(vn) || vn] = { type: t, data: v }; s.env.touch('reg'); return [L('L’opération a réussi.'), L('')]; };
    if (find(vn) && !has('/f')) return { out: [], ok: true, ask: { prompt: 'La valeur ' + vn + ' existe déjà, voulez-vous la remplacer (Oui/Non) ? ', echo: true, cb: x => { if (!/^o/i.test(x)) return { out: [L('L’opération a été annulée par l’utilisateur.'), L('')], ok: true }; const out = wr(); s.env.act({ kind: 'cmd', dev: s.devId, text: a.join(' ') + '   [confirmé]', mutates: true, shell: 'cmd' }); return { out, ok: true }; } } }; o.add(wr()); return { ok: true, mutated: true }; }
  if (!find(vn)) return missing(); const rm = () => { delete regs[exact][find(vn)]; s.env.touch('reg'); return [L('L’opération a réussi.'), L('')]; }; if (has('/f')) { o.add(rm()); return { ok: true, mutated: true }; }
  return { out: [], ok: true, ask: { prompt: 'Supprimer la valeur de Registre ' + vn + ' (Oui/Non) ? ', echo: true, cb: x => { if (!/^o/i.test(x)) return { out: [L('L’opération a été annulée par l’utilisateur.'), L('')], ok: true }; const out = rm(); s.env.act({ kind: 'cmd', dev: s.devId, text: 'reg ' + a.join(' ') + '   [confirmé]', mutates: true, shell: 'cmd' }); return { out, ok: true }; } } };
};
W_.apps['wdsmgmt.msc'] = 'wds'; W_.apps.wdsmgmt = 'wds'; W_.apps.imgmgr = 'wsim';

/* ------------------------------------------------------------------ Windows PE : console ouverte par Maj+F10 */
U.av('winpe-shell', 'Console de Windows PE (Maj+F10) : invite X:\\Sources>, carte présentée par ipconfig et textes français reconstitués ; seules ipconfig, ping, type, dir, cls, wpeutil et exit y répondent dans le simulateur.');
function PeShell(env, devId, opts) { E.Session.call(this, env, devId, opts); this.kind = 'cmd'; this.opts = opts || {}; }
PeShell.prototype = Object.create(E.Session.prototype); PeShell.prototype.constructor = PeShell;
PeShell.prototype.prompt = function () { return (this.dir || PE_DIR(this.opts)) + '>'; };
const PE_DIR = o => (o.oobe ? 'C:\\Windows\\System32' : 'X:\\Sources'), OS_DIRS = ['C:\\', 'C:\\Windows', 'C:\\Windows\\System32', 'C:\\Windows\\debug', 'C:\\Windows\\Panther'];
PeShell.prototype.run = function (line) {
  const o = new E.Out(); const a = E.splitWin(line.trim()); const c = lc((a[0] || '').replace(/\.exe$/i, '')); const d = this.d, W = this.W, i = d.ifaces.Ethernet0; if (!c) return { out: [] };
  const nic = this.opts.oobe || this.opts.nic !== false; const lease = nic && N.linkUp(W, d, 'Ethernet0') ? i._lease : null;
  if (c === 'ipconfig') {
    o.blank(); o.l('Configuration IP de Windows'); o.blank(); if (/^\/renew$/i.test(a[1] || '')) { if (nic) { N.dhcpRenew(W, d.id, 'Ethernet0'); this.env.touch('dhcp'); } return PeShell.prototype.run.call(this, 'ipconfig'); }
    if (!nic) { this.env.obs('winpe:' + d.id + ':nonic', true); return { out: o.lines }; }
    const all = /^\/all$/i.test(a[1] || ''); const row = (k, v) => o.l('   ' + k.padEnd(39, ' .').slice(0, 39) + ' : ' + v); o.blank(); o.l('Carte Ethernet Ethernet :'); o.blank(); if (!N.linkUp(W, d, 'Ethernet0')) { row('Statut du média. ', 'Média déconnecté'); o.blank(); return { out: o.lines }; }
    row('Suffixe DNS propre à la connexion. ', lease ? lease.suffix || '' : ''); if (all) { row('Description', d.bare.nic.name); row('Adresse physique ', E.macDash(i.mac)); row('DHCP activé', 'Oui'); } row('Adresse IPv4', lease ? lease.ip : i._apipa || ''); row('Masque de sous-réseau. ', lease ? lease.mask : '255.255.0.0'); row('Passerelle par défaut', lease ? lease.gw : ''); if (all && lease) { row('Serveur DHCP ', lease.server); row('Serveurs DNS', (lease.dns || []).join(', ')); } o.blank(); return { out: o.lines };
  }
  if (c === 'ping' && lease) { const r = {}; C.ping(this, a.slice(1), o, r); return Object.assign({ out: o.lines }, r); }
  if (c === 'ping') { const t = a.slice(1).find(x => !/^[-\/]/.test(x)); if (!t) o.e('Une adresse IP doit être spécifiée.'); else if (!U.isIP(t)) o.l('La requête Ping n’a pas pu trouver l’hôte ' + t + '. Vérifiez le nom et essayez à nouveau.'); else { o.blank(); o.l('Envoi d’une requête \'Ping\'  ' + t + ' avec 32 octets de données :'); for (let j = 0; j < 4; j++) o.l('PING : échec de la transmission. Défaillance générale.'); o.blank(); } return { out: o.lines }; }
  /* sur le poste installé, cd suit les dossiers utiles au diagnostic : « cd \Windows\debug » puis « type NetSetup.LOG » marche comme en vrai */
  if ((c === 'cd' || c === 'chdir') && this.opts.oobe) { const to = a.slice(1).filter(x => !/^\/d$/i.test(x)).join(' '); if (!to) { o.l(this.prompt().slice(0, -1)); o.blank(); return { out: o.lines }; } const p = lc(W_.normPath(this.dir || PE_DIR(this.opts), to)), hit = OS_DIRS.find(x => lc(x) === p || lc(x) === p + '\\'); if (hit) this.dir = hit; else o.e('Le chemin d’accès spécifié est introuvable.'); o.blank(); return { out: o.lines }; }
  if (c === 'type') { const p = W_.normPath(this.dir || PE_DIR(this.opts), (a[1] || '').replace(/\//g, '\\')); if (this.opts.oobe && lc(p) === 'c:\\windows\\debug\\netsetup.log' && d.bare.os) { WD.netsetup(W, d).split('\r\n').forEach(x => o.l(x)); this.env.obs('netsetup:' + d.id, true); return { out: o.lines }; } o.e('Le fichier spécifié est introuvable.'); return { out: o.lines }; }
  if (c === 'hostname' && this.opts.oobe) { o.l(d.bare.os.name); return { out: o.lines }; }
  if (c === 'cls') return { out: [], clear: true }; if (c === 'exit') return { out: [], exit: true };
  if (c === 'wpeutil' && !this.opts.oobe) { if (/^reboot$/i.test(a[1] || '')) { if (this.opts.onReboot) this.opts.onReboot(); return { out: [], exit: true }; } o.w(U.av('winpe-unsupported', 'Commande réelle de Windows PE non gérée par le simulateur : wpeutil ' + (a[1] || '') + '.')); return { out: o.lines }; }
  if (/^(dir|help|diskpart|drvload|dism|net|netsh|notepad|regedit|startnet|copy|echo|set|ver|cd|tracert|nslookup|whoami|route|arp)$/.test(c) || (this.opts.oobe && ([E.REAL_CMD_UNSUPPORTED, C, W_.apps].some(t => Object.prototype.hasOwnProperty.call(t, c)) || E.REAL_CATALOG.hasCmd(d, c)))) { o.w(this.opts.oobe ? U.av('oobe-unsupported', 'Commande réelle non gérée par le simulateur sur ce poste : ' + c + '. Gérées ici : ipconfig, ping, hostname, cd, type C:\\Windows\\debug\\NetSetup.LOG, exit.') : U.av('winpe-unsupported', 'Commande réelle de Windows PE non gérée par le simulateur : ' + c + '. Gérées ici : ipconfig, ping, wpeutil reboot, exit.')); o.blank(); return { out: o.lines }; }
  o.e('\'' + a[0] + '\' n’est pas reconnu en tant que commande interne'); o.e('ou externe, un programme exécutable ou un fichier de commandes.'); o.blank(); return { out: o.lines };
};
E.openPeShell = (env, devId, opts) => new PeShell(env, devId, opts);
})(typeof globalThis !== 'undefined' ? globalThis : window);
