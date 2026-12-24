/* ============================================================================
   Commandes du chapitre 14 (secrets et comptes de service) :
   - module LAPS (Windows LAPS) ; module Kds ; applets gMSA du module ActiveDirectory ; module ScheduledTasks ;
   - GroupPolicy : New-GPO, New-GPLink, Set-GPLink, Set-GPRegistryValue, Get-GPRegistryValue (clés LAPS seulement) ;
   - comptes et groupes locaux (net localgroup, *-LocalGroupMember, Get-/Enable-/Disable-LocalUser), klist purge, robocopy, scripts .ps1.
   L'état et les règles vivent dans src/engine/37-laps-gmsa.js : ici, on lit, on modifie et on affiche.
   L'ancien LAPS (module AdmPwd.PS) n'est pas installé dans le lab : ses applets répondent « n'est pas reconnu », comme sur une vraie machine sans lui.
   Sorties : docs/A-VERIFIER.md (laps-*, gmsa-*, wtask-*, gpo-ps).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, AD = SIM.ad, PR = SIM.adPriv, LP = SIM.laps, GM = SIM.gmsa, TK = SIM.wtask, E = SIM.emu;
const L = E.L, W_ = E.win, C = W_.cmds, K = W_.psKit;
const wild = (pat, v) => U.globToRe(String(pat).toLowerCase()).test(String(v).toLowerCase());
const { CMD, psError, adCtx, adAdmin, adDenied, adNotFound, badArg, idOf, idTok, listOf } = K;
const lc = s => String(s == null ? '' : s).toLowerCase();
const def = (name, spec, fn) => { K.unlist(lc(name)); K.def(name, spec, fn); };
const cls = ctx => ctx.name.replace(/-/g, '');
const guid = seed => { const h = k => U.hash8(seed + k); return [h(''), h('a').slice(0, 4), h('b').slice(0, 4), h('c').slice(0, 4), h('d') + h('e').slice(0, 4)].join('-'); };
const unknownCmd = ctx => ({ err: psError(ctx.name, 'Le terme «' + ctx.name + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + ctx.name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', ctx.text) });
const notHandled = msg => ({ err: [L(U.av('ch14-limits', 'Non géré par le simulateur : ') + msg, 'w'), L('')] });
const needElev = ctx => (ctx.s.elevated ? null : { err: psError(ctx.name, 'Accès refusé.', 'PermissionDenied: (:) [' + ctx.name + '], UnauthorizedAccessException', 'UnauthorizedAccess,' + ctx.name, ctx.text) });
const bare = v => String(v).replace(/^.*\\/, '').replace(/@.*$/, '');

W_.build = SIM.win.buildOf;                                                       // version portée par la machine (d.win.build) si le scénario la fixe
/* console d'un serveur sans session ouverte à l'écran : c'est celle de son administrateur */
const localRights0 = W_.localRights;
W_.localRights = (W, d, p) => (!W_.sessionUser(d) && W_.isServer(d) && d.win.ntfs && AD.ntfsFolder(d, p) ? AD.ntfsEffective(d, p, new Set(['builtin\\administrateurs', 'tout le monde'])).rights : localRights0(W, d, p));

/* ================================================================== module LAPS */
U.av('laps-output', 'Module LAPS : colonnes et valeurs de Get-LapsADPassword, Set-LapsADComputerSelfPermission et Set-LapsADReadPasswordPermission relevées sur les captures du TP LAPS ; Find-LapsADExtendedRights, Set-LapsADPasswordExpirationTime et l’erreur « isolated name » viennent des exemples ANGLAIS de la documentation Microsoft. Sans droit de lecture, Get-LapsADPassword n’affiche rien (capture) ; le même silence est repris quand aucun mot de passe n’est encore enregistré (à confirmer).');
U.av('laps-denied', 'Module LAPS : texte exact du refus de Update-LapsADSchema sans le groupe Administrateurs du schéma, et des applets Set-LapsAD… sans droit sur l’OU, non relevé : message générique « Accès refusé ».');
/* le module LAPS est livré avec Windows (mises à jour d'avril 2023) : absent d'une version plus ancienne */
const laps = (name, spec, fn) => def(name, spec, (ctx, P) => {
  if (!LP.hasClient(ctx.d)) return unknownCmd(ctx);
  if (ctx.d.win.ad) return fn(ctx, P, ctx.d.win.ad);
  const dc = ctx.d.win.domain && AD.locateDC(ctx.W, ctx.d.id, ctx.d.win.domain); if (!dc || !dc.ok) return { err: psError(ctx.name, 'Le domaine spécifié n’existe pas ou n’a pas pu être contacté.', 'NotSpecified: (:) [' + ctx.name + '], ActiveDirectoryObjectNotFoundException', 'ActiveDirectoryObjectNotFoundException,Microsoft.Windows.LAPS.' + cls(ctx), ctx.text) };
  return fn(ctx, P, dc.dev.win.ad);
});
const lapsErr = (ctx, msg, cat, id) => ({ err: psError(ctx.name, msg, cat + ': (:) [' + ctx.name + '], LapsPowershellException', id + ',Microsoft.Windows.LAPS.' + cls(ctx), ctx.text) });
const lapsDenied = ctx => lapsErr(ctx, 'Accès refusé.', 'PermissionDenied', 'Access denied');
const ouOf = (A, id) => { const s = String(id || ''); return A.ous.find(o => lc(o.dn) === lc(s)) || A.ous.find(o => lc(o.dn.split(',')[0]) === 'ou=' + lc(s)) || (lc(s) === lc(PR.root(A)) ? { dn: PR.root(A) } : null); };
const ouName = dn => dn.split(',')[0].replace(/^(OU|DC)=/, '');
K.TABLES.lapsou = ['Name', 'DistinguishedName']; K.TABLES.lapsexp = ['DistinguishedName', 'Status']; K.TABLES.lapsrights = ['ObjectDN', 'ExtendedRightHolders']; K.LISTS.add('lapspwd');

const SCHEMA = LP.SCHEMA_ATTRS = ['ms-LAPS-Password', 'ms-LAPS-PasswordExpirationTime', 'ms-LAPS-EncryptedPassword', 'ms-LAPS-EncryptedPasswordHistory', 'ms-LAPS-EncryptedDSRMPassword', 'ms-LAPS-EncryptedDSRMPasswordHistory'];
U.av('laps-schema-prompt', 'Update-LapsADSchema : question posée pour chaque attribut manquant, relevée sur capture pour les premiers attributs ; ordre des suivants et question d’ajout à la classe « computer » non relevés.');
const YES = '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ';
laps('Update-LapsADSchema', { p: [], sw: ['verbose', 'confirm', 'force'] }, (ctx, P, A) => {
  const tok = ctx.s.runas || ctx.d._rt.session ? idTok(ctx, A) : AD.token(ctx.W, A.domain, ctx.s.user || 'Administrateur');
  if (!tok.has(lc(A.netbios + '\\Administrateurs du schéma'))) return lapsDenied(ctx);
  const missing = A.lapsSchema ? [] : SCHEMA.filter(x => (A.lapsSchemaPart || []).indexOf(x) < 0);
  const verb = P.verbose ? ['COMMENTAIRES : ' + (missing.length ? missing.length + ' attribut(s) à ajouter au schéma.' : 'Le schéma contient déjà les attributs LAPS.')] : [];
  if (!missing.length) return { objs: [], raw: verb };
  const add = a => { A.lapsSchemaPart = (A.lapsSchemaPart || []).concat([a]); if (A.lapsSchemaPart.length === SCHEMA.length) { A.lapsSchema = true; delete A.lapsSchemaPart; } ctx.s.env.touch('lapsschema'); };
  if (P.confirm === false || P.force) { missing.forEach(add); return { objs: [], raw: verb, mutated: true }; }
  let i = 0; const note = () => ctx.s.env.act({ kind: 'cmd', dev: ctx.d.id, text: ctx.text + '   [attribut ' + missing[i] + ' ajouté]', mutates: true, shell: 'ps' });
  const q = () => [L(''), L('The \'' + missing[i] + '\' schema attribute needs to be added to the AD schema.'), L('Do you want to proceed?')];
  const ask = () => ({ prompt: YES, echo: true, cb: line => {
    const a = lc(String(line || '').trim());
    if (a === '' || a === 'o') { add(missing[i]); note(); i++; } else if (a === 't') { for (; i < missing.length; i++) { add(missing[i]); note(); } } else if (a === 'n') i++; else if (a === 'u') i = missing.length;
    return i < missing.length ? { out: q(), ask: ask(), ok: true } : { out: [L('')], ok: true };
  } });
  return { objs: [], raw: verb.concat(q().map(x => x.t)), ask: ask() };
});
const permission = right => (ctx, P, A) => {
  const o = ouOf(A, idOf(P.identity)); if (!o) return lapsErr(ctx, 'Impossible de trouver l’unité d’organisation « ' + (idOf(P.identity) || '') + ' ».', 'ObjectNotFound', 'OU not found');
  if (!adAdmin(ctx, A)) return lapsDenied(ctx);
  if (!A.lapsSchema) return lapsErr(ctx, LP.EVENTS[10012][1], 'InvalidOperation', 'Schema not updated');
  if (right === 'self') LP.grant(A, o.dn, null, 'self');
  else {
    const who = listOf(P.allowedprincipals).map(String); if (!who.length) return badArg(ctx, 'le paramètre -AllowedPrincipals est obligatoire'); const res = [];
    for (const w of who) {
      if (/^(Domain Admins|Admins du domaine|Administrateurs du domaine)$/i.test(w)) { res.push('Admins du domaine'); continue; }     // nom connu : seul cas où un nom isolé est admis
      const r = LP.resolvePrincipal(A, w); if (r.ok) { res.push(r.name); continue; }
      return lapsErr(ctx, r.ev === 10034 ? 'The \'' + w + '\' account appears to be an isolated name but is not a well-known name. Please use a fully qualified name instead, such as "LAPSAdmins@contoso.com" or "contoso\\LAPSAdmins"' : 'The \'' + w + '\' account could not be mapped to a known account.', 'InvalidArgument', 'Invalid principal specified');
    }
    res.forEach(n => LP.grant(A, o.dn, n, right));
  }
  ctx.s.env.touch('lapsacl'); return { objs: [{ __t: 'lapsou', Name: ouName(o.dn), DistinguishedName: o.dn }], mutated: true };
};
laps('Set-LapsADComputerSelfPermission', { p: ['identity', 'domain', 'domaincontroller'], pos: ['identity'], sw: [] }, permission('self'));
laps('Set-LapsADReadPasswordPermission', { p: ['identity', 'allowedprincipals', 'domain'], pos: ['identity'], sw: [] }, permission('read'));
laps('Set-LapsADResetPasswordPermission', { p: ['identity', 'allowedprincipals', 'domain'], pos: ['identity'], sw: [] }, permission('reset'));
laps('Find-LapsADExtendedRights', { p: ['identity', 'domain'], pos: ['identity'], sw: ['includecomputers'] }, (ctx, P, A) => {
  const o = ouOf(A, idOf(P.identity)); if (!o) return lapsErr(ctx, 'Impossible de trouver l’unité d’organisation « ' + (idOf(P.identity) || '') + ' ».', 'ObjectNotFound', 'OU not found');
  return { objs: [{ __t: 'lapsrights', ObjectDN: o.dn, ExtendedRightHolders: '{' + LP.holders(A, o.dn).join(', ') + '}' }] };
});
const compId = v => String(idOf(v) || '').replace(/\$$/, '').replace(/^CN=([^,]+),.*$/i, '$1');
laps('Get-LapsADPassword', { p: ['identity', 'domain', 'domaincontroller', 'port'], pos: ['identity'], sw: ['asplaintext', 'includehistory', 'recoverymode'] }, (ctx, P, A) => {
  const ids = P.identity !== undefined ? listOf(P.identity) : ctx.input; if (!ids.length) return badArg(ctx, 'le paramètre -Identity est obligatoire');
  if (P.includehistory || P.recoverymode) return notHandled('Get-LapsADPassword -IncludeHistory et -RecoveryMode (l’historique des mots de passe n’est pas modélisé).');
  const tok = !ctx.s.runas && !ctx.d._rt.session && ctx.d.win.ad ? AD.token(ctx.W, A.domain, 'Administrateur') : idTok(ctx, A); const who = ctx.s.runas ? ctx.s.runas.user : (W_.sessionUser(ctx.d) || 'Administrateur'); const out = [];
  for (const id of ids) {
    const c = AD.compOf(A, compId(id)); if (!c) return lapsErr(ctx, 'Impossible de trouver l’ordinateur « ' + compId(id) + ' » dans Active Directory.', 'ObjectNotFound', 'Computer not found');
    const r = LP.read(ctx.W, A, c, tok); const key = ctx.d.id + ':' + lc(who) + ':' + c.name;
    ctx.s.env.obs('lapsread:' + key, !!(r && r.pwd)); ctx.s.env.obs('lapsdeny:' + key, !(r && r.pwd));
    if (!r) continue;
    const o = { __t: 'lapspwd', ComputerName: c.name, DistinguishedName: 'CN=' + c.name + ',' + c.ou, Account: r.account || '', Password: r.pwd ? (P.asplaintext ? r.pwd : 'System.Security.SecureString') : '', PasswordUpdateTime: r.updated ? new Date(r.updated) : '', ExpirationTimestamp: new Date(r.expires), Source: r.kind, DecryptionStatus: r.status, AuthorizedDecryptor: r.decryptor };
    out.push(o);
  }
  return { objs: out };
});
laps('Set-LapsADPasswordExpirationTime', { p: ['identity', 'wheneffective', 'domain'], pos: ['identity'], sw: [] }, (ctx, P, A) => {
  if (!A.lapsSchema && !A.admPwdSchema) return lapsErr(ctx, LP.EVENTS[10012][1], 'InvalidOperation', 'Schema not updated');
  const c = AD.compOf(A, compId(P.identity)); if (!c) return lapsErr(ctx, 'Impossible de trouver l’ordinateur « ' + compId(P.identity) + ' » dans Active Directory.', 'ObjectNotFound', 'Computer not found');
  if (!adAdmin(ctx, A) && !LP.can(ctx.W, A, idTok(ctx, A), c.ou, 'reset')) return lapsDenied(ctx);
  if (P.wheneffective !== undefined && !(P.wheneffective instanceof Date)) return notHandled('-WhenEffective attend une date calculée, par exemple ((Get-Date).AddDays(1)).');
  const t = P.wheneffective ? P.wheneffective.getTime() : ctx.W.now().getTime(); const x = c.laps || c.admPwd; if (x) x.expires = t;
  ctx.s.env.touch('lapsexp'); return { objs: [{ __t: 'lapsexp', DistinguishedName: 'CN=' + c.name + ',' + c.ou, Status: 'PasswordReset' }], mutated: true };
});
/* cycle immédiat sur la machine locale : silencieux s'il réussit ; le motif d'un échec se lit dans le journal LAPS */
U.av('laps-invoke-error', 'Invoke-LapsPolicyProcessing et Reset-LapsPassword : silencieux en cas de réussite ; en cas d’échec, texte générique suivi du renvoi vers le journal LAPS/Operational (le vrai texte cite un code d’erreur, non relevé).');
const cycle = reset => ctx => {
  const e = needElev(ctx); if (e) return e; const r = LP.process(ctx.W, ctx.d.id, { reset }); ctx.s.env.touch('laps');
  if (r.ok) return { objs: [], mutated: true };
  return Object.assign(lapsErr(ctx, 'LAPS policy processing failed. See the Microsoft-Windows-LAPS/Operational event log for more information.', 'InvalidOperation', 'Policy processing failed'), { mutated: true });
};
def('Invoke-LapsPolicyProcessing', { p: [], sw: ['verbose'] }, ctx => (LP.hasClient(ctx.d) ? cycle(false)(ctx) : unknownCmd(ctx)));
def('Reset-LapsPassword', { p: [], sw: ['verbose', 'force'] }, ctx => (LP.hasClient(ctx.d) ? cycle(true)(ctx) : unknownCmd(ctx)));

/* journal LAPS/Operational */
K.CHAN['microsoft-windows-laps/operational'] = 'LAPS'; K.CHAN.laps = 'LAPS'; K.EVT_LOGS.push('LAPS'); W_.evtLogName = Object.assign({ LAPS: 'Microsoft-Windows-LAPS/Operational' }, W_.evtLogName);

/* Get-ADComputer -Properties : attributs de l'ancien LAPS et date d'expiration de Windows LAPS, visibles avec le droit de lecture */
const filetime = ms => String((BigInt(Math.floor(ms)) + 11644473600000n) * 10000n);
const getComp = CMD['get-adcomputer'].fn;
CMD['get-adcomputer'].fn = (ctx, P) => {
  const r = getComp(ctx, P); const want = listOf(P.properties).map(lc); if (r.err || !want.length) return r; const A = adCtx(ctx).A; const tok = idTok(ctx, A);
  r.objs.forEach(o => {
    const c = AD.compOf(A, o.Name); const rd = adAdmin(ctx, A) || LP.can(ctx.W, A, tok, c.ou, 'read'); const has = k => want.indexOf('*') >= 0 || want.indexOf(lc(k)) >= 0;
    if (A.admPwdSchema && c.admPwd && has('ms-Mcs-AdmPwd') && rd) o['ms-Mcs-AdmPwd'] = c.admPwd.pwd;
    if (A.admPwdSchema && c.admPwd && has('ms-Mcs-AdmPwdExpirationTime')) o['ms-Mcs-AdmPwdExpirationTime'] = filetime(c.admPwd.expires);
    if (A.lapsSchema && c.laps && has('msLAPS-PasswordExpirationTime')) o['msLAPS-PasswordExpirationTime'] = filetime(c.laps.expires);
    if (has('MemberOf')) o.MemberOf = A.groups.filter(x => (x.members || []).some(m => lc(m) === lc(c.name + '$'))).map(x => 'CN=' + x.name + ',' + x.ou);
  });
  return r;
};

/* ================================================================== membres de groupes : ordinateurs et gMSA (NOM$) */
const princ = (A, v) => { const o = v && typeof v === 'object' ? v.SamAccountName || v.Name : v; const m = /^CN=([^,]+),(.*)$/i.exec(String(o || '')); if (m) return AD.compOf(A, m[1]) ? GM.principalOf(A, m[1] + '$') : GM.find(A, m[1]) ? GM.principalOf(A, m[1] + '$') : null; return GM.principalOf(A, bare(o)); };
const addM = CMD['add-adgroupmember'].fn;
CMD['add-adgroupmember'].fn = (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return addM(ctx, P); const all = listOf(P.members); const sp = [], rest = []; all.forEach(m => { const x = princ(c.A, m); if (x) sp.push(x); else rest.push(m); });
  if (!sp.length) return addM(ctx, P);
  const r = addM(ctx, Object.assign({}, P, { members: rest })); if (r.err) return r;
  const grp = c.A.groups.find(x => lc(x.name) === lc(idOf(P.identity))); sp.forEach(x => { if (grp.members.map(lc).indexOf(lc(x.name)) < 0) grp.members.push(x.name); });
  ctx.s.env.touch('member'); return r;
};
const rmM = CMD['remove-adgroupmember'].fn;
CMD['remove-adgroupmember'].fn = (ctx, P) => { const c = adCtx(ctx); return c.err ? c : rmM(ctx, Object.assign({}, P, { members: listOf(P.members).map(m => { const x = princ(c.A, m); return x ? x.name : m; }) })); };
/* présentation réelle (captures du TP) : une liste, avec GUID et SID */
delete K.TABLES.adgrp; K.LISTS.add('adgrp');
const sidOf = (A, n) => 'S-1-5-21-' + [0, 1, 2].map(k => parseInt(U.hash8(A.domain + k), 16) % 2000000000 + 1000000000).join('-') + '-' + (1100 + parseInt(U.hash8(n).slice(0, 3), 16) % 6000);
const getM = CMD['get-adgroupmember'].fn;
CMD['get-adgroupmember'].fn = (ctx, P) => {
  const r = getM(ctx, P); if (r.err) return r; const A = adCtx(ctx).A;
  return { objs: r.objs.map(o => { const x = GM.principalOf(A, o.SamAccountName); const n = x ? x.name : o.SamAccountName; return { __t: 'adgrp', distinguishedName: x ? x.dn : o.DistinguishedName, name: x ? x.name.slice(0, -1) : o.Name, objectClass: x ? (x.kind === 'gmsa' ? 'msDS-GroupManagedServiceAccount' : 'computer') : o.ObjectClass, objectGUID: guid(n), SamAccountName: n, SID: sidOf(A, n) }; }) };
};

/* ================================================================== clé racine KDS (contrôleur de domaine) */
U.av('gmsa-output', 'gMSA : Get-KdsRootKey, Get-ADServiceAccount, New-/Install-/Test-ADServiceAccount : présentation relevée sur les captures du TP ; messages d’erreur ANGLAIS de la documentation Microsoft (« Key does not exist », « {Access Denied} », « Test failed for Managed Service Account »), texte français à relever.');
const kds = (name, spec, fn) => def(name, spec, (ctx, P) => { if (!ctx.d.win.ad) return ctx.d.id === 'PC-ADM' ? notHandled(ctx.name + ' se lance ici sur le contrôleur de domaine (SRV-DC1), qui porte le service de distribution de clés.') : unknownCmd(ctx); return fn(ctx, P, ctx.d.win.ad); });
K.LISTS.add('kdskey'); K.TABLES.kdsid = ['Guid'];
kds('Add-KdsRootKey', { p: ['effectivetime'], sw: ['effectiveimmediately', 'localtestonly'] }, (ctx, P, A) => {
  if (ctx.s.runas ? !adAdmin(ctx, A) : !ctx.s.elevated) return adDenied(ctx, 'KDS'); const now = ctx.W.now().getTime(); let eff;
  /* « immédiatement » veut dire : date d'effet maintenant, clé utilisable 10 heures plus tard (documentation Microsoft) */
  if (P.effectiveimmediately) eff = now; else if (P.effectivetime instanceof Date) eff = P.effectivetime.getTime(); else if (P.effectivetime === undefined) return badArg(ctx, 'indiquez -EffectiveImmediately ou -EffectiveTime'); else return notHandled('-EffectiveTime attend une date calculée, par exemple ((Get-Date).AddHours(-10)).');
  const k = GM.newKey(ctx.W, 0); k.shown = eff; k.effective = eff + 10 * 3600000; A.kdsKeys = GM.keys(A).concat([k]); ctx.s.env.touch('kds');
  return { objs: [{ __t: 'kdsid', Guid: k.id }], mutated: true };
});
const kdsObj = (ctx, A, k) => ({ __t: 'kdskey', AttributeOfWrongFormat: '', KeyValue: '{' + [0, 2, 4, 6].map(i => parseInt(U.hash8(k.id + 'v').slice(i, i + 2), 16)).join(', ') + '...}', EffectiveTime: new Date(k.shown !== undefined ? k.shown : k.effective - 10 * 3600000), CreationTime: new Date(k.created), IsFormatValid: true, DomainController: 'CN=' + ctx.d.name + ',OU=Domain Controllers,' + PR.root(A), ServerConfiguration: 'Microsoft.KeyDistributionService.Cmdlets.KdsServerConfiguration', KeyId: k.id, VersionNumber: 1 });
kds('Get-KdsRootKey', {}, (ctx, P, A) => ({ objs: GM.keys(A).map(k => kdsObj(ctx, A, k)) }));

/* ================================================================== applets gMSA (module ActiveDirectory) */
K.LISTS.add('adsvc');
/* groupe intégré absent de A.groups : il contient tous les ordinateurs joints */
const ALLPC = 'Ordinateurs du domaine';
const DNPRINC = (A, n) => { const x = GM.principalOf(A, n); if (x) return x.dn; const gr = A.groups.find(y => lc(y.name) === lc(n)); if (gr) return 'CN=' + gr.name + ',' + gr.ou; const u = AD.userOf(A, n); return u ? 'CN=' + u.name + ',' + u.ou : lc(n) === lc(ALLPC) ? 'CN=' + ALLPC + ',CN=Users,' + AD.containerChain(A.ous[0].dn)[0] : n; };
const svcObj = (A, a, props) => { const o = { __t: 'adsvc', DistinguishedName: 'CN=' + a.name + ',' + GM.CONTAINER(A), Enabled: a.enabled !== false, Name: a.name, ObjectClass: 'msDS-GroupManagedServiceAccount', ObjectGUID: guid(a.name + 'gmsa') }; const has = k => props.some(p => p === '*' || lc(p) === lc(k));
  if (has('DNSHostName')) o.DNSHostName = a.dns; if (has('MemberOf')) o.MemberOf = '{' + A.groups.filter(x => (x.members || []).some(m => lc(m) === lc(a.name + '$'))).map(x => 'CN=' + x.name + ',' + x.ou).join(', ') + '}'; if (has('PrincipalsAllowedToRetrieveManagedPassword')) o.PrincipalsAllowedToRetrieveManagedPassword = '{' + (a.principals || []).map(p => DNPRINC(A, p)).join(', ') + '}';
  o.SamAccountName = a.name + '$'; o.SID = sidOf(A, a.name + '$'); o.UserPrincipalName = ''; return o; };
const principals = (ctx, A, v) => { const out = []; for (const x of listOf(v)) { const p = princ(A, x); const n = bare(idOf(x)); const gr = A.groups.find(y => lc(y.name) === lc(n)); const u = AD.userOf(A, n); if (!p && !gr && !u && lc(n) === lc(ALLPC)) { out.push(ALLPC); continue; } if (!p && !gr && !u) return { err: adNotFound(ctx, idOf(x), 'ADPrincipal').err }; out.push(p ? p.name : gr ? gr.name : u.sam); } return { list: out }; };
def('New-ADServiceAccount', { p: ['name', 'dnshostname', 'principalsallowedtoretrievemanagedpassword', 'samaccountname', 'description', 'enabled', 'path', 'managedpasswordintervalindays', 'kerberosencryptiontype', 'serviceprincipalnames', 'server'], pos: ['name'], sw: ['passthru', 'restricttosinglecomputer'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; if (!adAdmin(ctx, A)) return adDenied(ctx); const name = String(P.name || '').replace(/\$$/, ''); if (!name) return badArg(ctx, 'le paramètre -Name est obligatoire');
  if (P.restricttosinglecomputer) return notHandled('-RestrictToSingleComputer (compte de service géré autonome) : le chapitre porte sur les gMSA.');
  if (P.dnshostname === undefined) return badArg(ctx, 'le paramètre -DNSHostName est obligatoire pour un gMSA');
  if (name.length > 15) return badArg(ctx, 'le nom d’un gMSA est limité à 15 caractères');
  if (!GM.keyReady(ctx.W, A)) return { err: psError(ctx.name, 'Key does not exist', 'NotSpecified: (CN=' + name + ',' + GM.CONTAINER(A) + ':String) [New-ADServiceAccount], ADException', 'ActiveDirectoryServer:-2146893811,Microsoft.ActiveDirectory.Management.Commands.NewADServiceAccount', ctx.text) };
  if (GM.find(A, name)) return { err: psError(ctx.name, 'Le compte spécifié existe déjà', 'ResourceExists: (CN=' + name + ',' + GM.CONTAINER(A) + ':String) [New-ADServiceAccount], ADIdentityAlreadyExistsException', 'ActiveDirectoryServer:1316,Microsoft.ActiveDirectory.Management.Commands.NewADServiceAccount', ctx.text) };
  const pr = principals(ctx, A, P.principalsallowedtoretrievemanagedpassword); if (pr.err) return pr;
  const a = { name, dns: String(P.dnshostname), principals: pr.list, enabled: true }; A.gmsas = GM.list(A).concat([a]); ctx.s.env.touch('gmsa'); return { objs: P.passthru ? [svcObj(A, a, [])] : [], mutated: true };
});
const findSvc = (ctx, A, P) => { const id = idOf(P.identity !== undefined ? P.identity : ctx.input[0]); const a = id && GM.find(A, id); return a ? { a } : adNotFound(ctx, id || '', 'ADServiceAccount'); };
def('Get-ADServiceAccount', { p: ['identity', 'filter', 'properties', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const props = listOf(P.properties).map(String);
  if (P.identity === undefined) { if (P.filter !== '*') return P.filter === undefined ? badArg(ctx, 'indiquez -Identity ou -Filter') : notHandled('Get-ADServiceAccount : seul le filtre * est compris.'); return { objs: GM.list(A).map(a => svcObj(A, a, props)) }; }
  const f = findSvc(ctx, A, P); return f.err ? f : { objs: [svcObj(A, f.a, props)] };
});
def('Set-ADServiceAccount', { p: ['identity', 'principalsallowedtoretrievemanagedpassword', 'dnshostname', 'description', 'enabled', 'server'], pos: ['identity'], sw: ['passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const f = findSvc(ctx, A, P); if (f.err) return f; if (!adAdmin(ctx, A)) return adDenied(ctx, f.a.name);
  if (P.principalsallowedtoretrievemanagedpassword !== undefined) { const pr = principals(ctx, A, P.principalsallowedtoretrievemanagedpassword); if (pr.err) return pr; f.a.principals = pr.list; }
  if (P.dnshostname !== undefined) f.a.dns = String(P.dnshostname); ctx.s.env.touch('gmsa'); return { objs: [], mutated: true };
});
def('Remove-ADServiceAccount', { p: ['identity', 'server'], pos: ['identity'], sw: ['confirm'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const f = findSvc(ctx, A, P); if (f.err) return f; if (!adAdmin(ctx, A)) return adDenied(ctx, f.a.name);
  const run = () => { A.gmsas = GM.list(A).filter(x => x !== f.a); A.groups.forEach(x => { x.members = (x.members || []).filter(m => lc(m) !== lc(f.a.name + '$')); }); ctx.s.env.touch('gmsa'); return { objs: [], mutated: true }; };
  return P.confirm === false ? run() : { objs: [], confirm: { text: ctx.text, steps: [{ op: 'Remove', target: 'CN=' + f.a.name + ',' + GM.CONTAINER(A), run }] } };
});
def('Install-ADServiceAccount', { p: ['identity'], pos: ['identity'], sw: ['force', 'passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const f = findSvc(ctx, c.A, P); if (f.err) return f; const e = needElev(ctx); if (e) return e;
  const r = GM.canRetrieve(ctx.W, ctx.d, f.a.name); if (!r.ok) return { err: psError(ctx.name, 'Cannot install service account. Error Message: \'{Access Denied}' + '\r\n'.trim() + ' A process has requested access to an object, but has not been granted those access rights.\'.', 'WriteError: (' + f.a.name + ':String) [Install-ADServiceAccount], ADException', 'InstallADServiceAccount:PerformOperation:InstallServiceAcccountFailure,Microsoft.ActiveDirectory.Management.Commands.InstallADServiceAccount', ctx.text) };
  return { objs: [], mutated: false };
});
def('Uninstall-ADServiceAccount', { p: ['identity'], pos: ['identity'], sw: ['force', 'forceremovelocal'] }, (ctx, P) => { const c = adCtx(ctx); if (c.err) return c; const f = findSvc(ctx, c.A, P); return f.err ? f : needElev(ctx) || { objs: [] }; });
def('Test-ADServiceAccount', { p: ['identity'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const f = findSvc(ctx, c.A, P); if (f.err) return f; const r = GM.canRetrieve(ctx.W, ctx.d, f.a.name);
  ctx.s.env.obs('gmsatest:' + ctx.d.id + ':' + f.a.name, r.ok); if (r.ok) return { objs: [true] };
  return { objs: [false], warn: ['AVERTISSEMENT : Test failed for Managed Service Account ' + f.a.name + '. If standalone Managed Service Account, the account is linked to another computer object in the Active Directory. If group Managed Service Account, either this computer does not have permission to use the group MSA or this computer does not support all the Kerberos encryption types required for the gMSA. See the MSA operational log for more information.'] };
});

/* ================================================================== klist : ticket du compte ordinateur (session 0x3e7) */
U.av('gmsa-klist', 'klist -li 0x3e7 purge : textes « ID de connexion ciblé », « Suppression de tous les tickets : », « Ticket(s) purgé(s) ! » reconstitués de l’anglais (« Targeted LogonId is 0:0x3e7 », « Deleting all tickets: », « Ticket(s) purged! »). Effet : le serveur redemande un ticket et voit ses nouveaux groupes.');
const klist0 = C.klist;
C.klist = (s, a, o, r) => {
  const li = a.findIndex(x => /^-li$/i.test(x)); const purge = a.some(x => /^purge$/i.test(x)); if (li < 0 && !purge) return klist0(s, a, o, r);
  const sys = li >= 0 && /^0x3e7$/i.test(a[li + 1] || ''); if (li >= 0 && !sys) { o.l(U.av('ch14-limits', 'Non géré par le simulateur : ') + 'klist -li ne connaît ici que la session du compte ordinateur, 0x3e7.', 'w'); r.ok = false; return; }
  if (sys && !s.elevated) { o.e('Accès refusé.'); r.ok = false; return; }
  klist0(s, [], { blank: () => o.blank(), l: x => { if (!/^Tickets mis/.test(x)) o.l(x); } }, r); if (sys) o.l('ID de connexion ciblé : 0:0x3e7');
  if (!purge) { o.l(U.av('ch14-limits', 'Non géré par le simulateur : ') + 'la liste des tickets du compte ordinateur.', 'w'); r.ok = false; return; }
  o.l('        Suppression de tous les tickets :'); o.l('        Ticket(s) purgé(s) !'); o.blank();
  if (sys && s.d.win.domain) { SIM.gmsa.refreshTicket(s.W, s.d); s.env.touch('klist'); r.mutated = true; }
};

/* ================================================================== comptes et groupes locaux */
const RDP = 'Utilisateurs du Bureau à distance'; const LG = ['Administrateurs', TK.BACKUP_OPS, 'Utilisateurs', RDP];
const lgName = n => LG.find(x => lc(x) === lc(n)) || null;
/* DOMAINE\nom ou NOM$ → nom tel que l'annuaire l'affiche ; null = inconnu */
const mapPrinc = (W, d, raw) => { const s = String(raw || ''); const m = /^([^\\]+)\\(.+)$/.exec(s); const dc = d.win.domain && AD.byDomain(W, d.win.domain); const A = dc && dc.win.ad; const n = m ? m[2] : s;
  if (!m || lc(m[1]) === lc(d.name) || m[1] === '.') { const u = (d.win.localUsers || []).find(x => lc(x.name) === lc(n)); if (u) return u.name; if (m) return null; }
  if (!A || (m && lc(m[1]) !== lc(A.netbios) && lc(m[1]) !== lc(A.domain))) return null; const x = GM.principalOf(A, n); if (x) return A.netbios + '\\' + x.name; const gr = A.groups.find(y => lc(y.name) === lc(n)), u = AD.userOf(A, n); return gr ? A.netbios + '\\' + gr.name : u ? A.netbios + '\\' + u.sam : null; };
const lgMembers = (W, d, n) => (n === 'Administrateurs' ? ['Administrateur'].concat(d.win.domain ? [W_.netbios(W, d) + '\\Admins du domaine'] : [], (d.win.localUsers || []).filter(x => x.admin).map(x => x.name)) : n === 'Utilisateurs' && d.win.domain ? [W_.netbios(W, d) + '\\Utilisateurs du domaine'] : n === RDP ? ((d.win.rdp && d.win.rdp.users) || []).map(x => (x.indexOf('\\') < 0 && d.win.domain && !(d.win.localUsers || []).some(u => lc(u.name) === lc(x)) ? W_.netbios(W, d) + '\\' + x : x)) : []).concat(TK.localGroup(d, n));
/* le groupe « Utilisateurs du Bureau à distance » est la liste déjà utilisée par la connexion à distance (win.rdp.users) */
const lgAdd = (s, n, m) => { if (n === RDP) { const R = s.d.win.rdp = s.d.win.rdp || { enabled: false, users: [] }; R.users = (R.users || []).concat([m]); s.env.touch('localgroup'); return; } const G = s.d.win.localGroups = s.d.win.localGroups || {}; G[n] = (G[n] || []).concat([m]); s.env.touch('localgroup'); };
const lgDel = (s, n, m) => { if (n === RDP) { const R = s.d.win.rdp || {}; const i = lgMembers(s.W, s.d, n).findIndex(x => lc(x) === lc(m)); if (i < 0) return false; R.users = R.users.filter((x, k) => k !== i); s.env.touch('localgroup'); return true; } const G = s.d.win.localGroups || {}; const i = (G[n] || []).findIndex(x => lc(x) === lc(m)); if (i < 0) return false; G[n] = G[n].filter((x, k) => k !== i); s.env.touch('localgroup'); return true; };
U.av('localgroup-errors', 'net localgroup /add et /delete : messages « La commande s’est terminée correctement. », erreurs système 1376, 1378, 1377 et 1332 (textes français reconstitués). Seuls les groupes locaux Administrateurs, Opérateurs de sauvegarde, Utilisateurs et Utilisateurs du Bureau à distance existent dans le simulateur ; les membres d’origine ne s’y retirent pas.');
W_.localGroups = { names: LG, members: lgMembers, find: mapPrinc, add: lgAdd, del: lgDel };
const net0 = C.net;
C.net = (s, a, o, r, text) => {
  if (lc(a[0]) !== 'localgroup') return net0(s, a, o, r, text); const fl = a.slice(1).filter(x => /^\//.test(x)).map(lc); const pos = a.slice(1).filter(x => !/^\//.test(x)).map(x => x.replace(/^"(.*)"$/, '$1')); const d = s.d;
  const err = (n, msg) => { o.e('L’erreur système ' + n + ' s’est produite.'); o.blank(); o.e(msg); o.blank(); r.ok = false; };
  if (d.win.ad) return net0(s, a, o, r, text);
  if (!pos.length) { o.blank(); o.l('Alias de \\\\' + d.name.toUpperCase()); o.blank(); o.l('-'.repeat(79)); LG.slice().sort((x, y) => x.localeCompare(y, 'fr')).forEach(x => o.l('*' + x)); o.l('La commande s’est terminée correctement.'); o.blank(); return; }
  const n = lgName(pos[0]); if (!n) return err(1376, 'Le groupe local spécifié n’existe pas.');
  const add = fl.indexOf('/add') >= 0, del = fl.indexOf('/delete') >= 0 || fl.indexOf('/del') >= 0;
  if (add || del) {
    if (!s.elevated) return err(5, 'Accès refusé.'); if (!pos[1]) { o.e('La syntaxe de cette commande est incorrecte.'); r.ok = false; return; }
    for (const raw of pos.slice(1)) { const m = mapPrinc(s.W, d, raw); if (!m) return err(1332, 'Aucun mappage entre les noms de compte et les ID de sécurité n’a été effectué.'); if (add) { if (lgMembers(s.W, d, n).some(x => lc(x) === lc(m))) return err(1378, 'Le nom de compte spécifié est déjà membre du groupe.'); lgAdd(s, n, m); } else if (!lgDel(s, n, m)) return err(1377, 'Le nom de compte spécifié n’est pas membre du groupe.'); }
    r.mutated = true; o.l('La commande s’est terminée correctement.'); o.blank(); return;
  }
  o.l('Nom de l’alias     ' + n); o.l('Commentaire'); o.blank(); o.l('Membres'); o.blank(); o.l('-'.repeat(79)); lgMembers(s.W, d, n).filter((x, i, l) => l.indexOf(x) === i).forEach(x => o.l(x)); o.l('La commande s’est terminée correctement.'); o.blank();
};
K.TABLES.lgm = ['ObjectClass', 'Name', 'PrincipalSource']; K.TABLES.lusr = ['Name', 'Enabled', 'Description'];
const lgErr = (ctx, msg, id) => ({ err: psError(ctx.name, msg, 'ObjectNotFound: (:) [' + ctx.name + '], Exception', id + ',Microsoft.PowerShell.Commands.' + cls(ctx) + 'Command', ctx.text) });
const lgCmd = fn => (ctx, P) => { if (ctx.d.win.ad) return notHandled('un contrôleur de domaine n’a pas de groupes locaux.'); if (P.group === undefined) return badArg(ctx, 'le paramètre -Group est obligatoire'); const n = lgName(idOf(P.group)); if (!n) return lgErr(ctx, 'Le groupe ' + idOf(P.group) + ' est introuvable.', 'GroupNotFound'); return fn(ctx, P, n); };
def('Get-LocalGroupMember', { p: ['group', 'member'], pos: ['group'], sw: [] }, lgCmd((ctx, P, n) => ({ objs: lgMembers(ctx.W, ctx.d, n).filter((x, i, l) => l.indexOf(x) === i).map(m => ({ __t: 'lgm', ObjectClass: /\\(Admins du domaine|Utilisateurs du domaine|GG_|DL_)/.test(m) ? 'Groupe' : 'Utilisateur', Name: m.indexOf('\\') < 0 ? ctx.d.name.toUpperCase() + '\\' + m : m, PrincipalSource: m.indexOf('\\') < 0 ? 'Local' : 'ActiveDirectory' })) })));
const lgMut = add => lgCmd((ctx, P, n) => { const e = needElev(ctx); if (e) return e; for (const raw of listOf(P.member)) { const m = mapPrinc(ctx.W, ctx.d, idOf(raw)); if (!m) return lgErr(ctx, 'Le principal ' + idOf(raw) + ' est introuvable.', 'PrincipalNotFound'); if (add) { if (lgMembers(ctx.W, ctx.d, n).some(x => lc(x) === lc(m))) return lgErr(ctx, m + ' est déjà membre du groupe ' + n + '.', 'MemberExists'); lgAdd(ctx.s, n, m); } else if (!lgDel(ctx.s, n, m)) return lgErr(ctx, 'Le membre ' + m + ' est introuvable dans le groupe ' + n + '.', 'MemberNotFound'); } return { objs: [], mutated: true }; });
def('Add-LocalGroupMember', { p: ['group', 'member'], pos: ['group', 'member'], sw: [] }, lgMut(true));
def('Remove-LocalGroupMember', { p: ['group', 'member'], pos: ['group', 'member'], sw: [] }, lgMut(false));
U.av('localuser-integres', 'Get-LocalUser : descriptions françaises de DefaultAccount et Invité (WDAGUtilityAccount non montré), à vérifier par capture.');
const BUILTIN_LU = [{ name: 'DefaultAccount', enabled: false, descr: 'Compte utilisateur géré par le système.' }, { name: 'Invité', enabled: false, descr: 'Compte d’utilisateur invité' }];
def('Get-LocalUser', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => { if (ctx.d.win.ad) return notHandled('un contrôleur de domaine n’a pas de comptes locaux.'); const l = (ctx.d.win.localUsers || []).concat(BUILTIN_LU).filter(u => !P.name || wild(idOf(P.name), u.name)).sort((x, y) => x.name.localeCompare(y.name, 'fr')); if (!l.length) return lgErr(ctx, 'L’utilisateur ' + idOf(P.name) + ' est introuvable.', 'UserNotFound'); return { objs: l.map(u => ({ __t: 'lusr', Name: u.name, Enabled: u.enabled !== false, Description: u.name === 'Administrateur' ? 'Compte d’utilisateur d’administration' : u.descr || '' })) }; });
const luSet = on => (ctx, P) => {
  if (ctx.d.win.ad) return notHandled('un contrôleur de domaine n’a pas de comptes locaux.'); const names = P.name !== undefined ? listOf(P.name) : ctx.input; if (!names.length) return badArg(ctx, 'le paramètre -Name est obligatoire'); const e = needElev(ctx); if (e) return e; const us = [];
  for (const x of names) { const u = (ctx.d.win.localUsers || []).find(y => lc(y.name) === lc(idOf(x))); if (!u) return lgErr(ctx, 'L’utilisateur ' + idOf(x) + ' est introuvable.', 'UserNotFound'); us.push(u); }
  us.forEach(u => { u.enabled = on; }); ctx.s.env.touch('localuser'); return { objs: [], mutated: true };
};
def('Enable-LocalUser', { p: ['name'], pos: ['name'], sw: [] }, luSet(true)); def('Disable-LocalUser', { p: ['name'], pos: ['name'], sw: [] }, luSet(false));

/* ================================================================== GroupPolicy (clés de registre LAPS seulement) */
U.av('gpo-ps', 'Get-GPO, New-GPO, New-GPLink, Set-GPLink, Remove-GPLink, Get-GPInheritance, Set-GPRegistryValue, Get-GPRegistryValue, Remove-GPRegistryValue : propriétés affichées reconstituées de la documentation Microsoft. Set-GPRegistryValue ne comprend que les clés de Windows LAPS et de l’ancien LAPS (AdmPwd).');
const KEY_LAPS = 'hklm\\software\\microsoft\\windows\\currentversion\\policies\\laps', KEY_ADM = 'hklm\\software\\policies\\microsoft services\\admpwd';
K.LISTS.add('gpobj'); K.LISTS.add('gplink'); K.LISTS.add('gpreg'); K.LISTS.add('gpinh');
/* date « Modifié le » de la console GPMC (src/ui/68-app-gpmc.js) : la modification faite en PowerShell compte aussi */
const stampGpo = (ctx, x) => { x._mod = ctx.W.now().getTime(); delete x._seen; };
const gpObj = (ctx, A, x) => ({ __t: 'gpobj', DisplayName: x.name, DomainName: A.domain, Owner: A.netbios + '\\Admins du domaine', Id: W_.gpoGuid(x).replace(/[{}]/g, '').toLowerCase(), GpoStatus: x.enabled === false ? 'AllSettingsDisabled' : x.compEnabled === false ? 'ComputerSettingsDisabled' : x.userEnabled === false ? 'UserSettingsDisabled' : 'AllSettingsEnabled', Description: '' });
const gpFind = (ctx, A, P) => { const n = idOf(P.name) || (ctx.input[0] && ctx.input[0].DisplayName); const x = A.gpos.find(q => lc(q.name) === lc(n)); return x ? { x } : { err: psError(ctx.name, 'La stratégie de groupe « ' + (n || '') + ' » est introuvable dans le domaine ' + A.domain + '.', 'ObjectNotFound: (Microsoft.Group...tGpoByName:' + cls(ctx) + ') [' + ctx.name + '], ArgumentException', 'GpoWithNameNotFound,Microsoft.GroupPolicy.Commands.' + cls(ctx) + 'Command', ctx.text) }; };
const gp = (name, spec, write, fn) => def(name, spec, (ctx, P) => { const c = adCtx(ctx); if (c.err) return c; if (write && !adAdmin(ctx, c.A)) return adDenied(ctx); return fn(ctx, P, c.A); });
gp('New-GPO', { p: ['name', 'comment', 'domain'], pos: ['name'], sw: [] }, true, (ctx, P, A) => {
  const n = String(P.name || ''); if (!n) return badArg(ctx, 'le paramètre -Name est obligatoire'); if (A.gpos.some(x => lc(x.name) === lc(n))) return { err: psError(ctx.name, 'Un objet de stratégie de groupe nommé « ' + n + ' » existe déjà dans le domaine ' + A.domain + '.', 'InvalidArgument: (:) [New-GPO], ArgumentException', 'GpoAlreadyExists,Microsoft.GroupPolicy.Commands.NewGpoCommand', ctx.text) };
  const num = Math.max(0, ...A.gpos.map(x => +String(x.id).replace(/\D/g, '') || 0)) + 1; const x = { id: 'GPO' + num, name: n, enabled: true, userEnabled: true, compEnabled: true, links: [], secFilter: ['Utilisateurs authentifiés'], readers: ['Utilisateurs authentifiés'], settings: [] };
  x._made = x._mod = ctx.W.now().getTime(); A.gpos.push(x); ctx.s.env.touch('gpo'); return { objs: [gpObj(ctx, A, x)], mutated: true };
});
gp('Get-GPO', { p: ['name', 'guid', 'domain'], pos: ['guid'], sw: ['all'] }, false, (ctx, P, A) => {
  if (P.all) return { objs: A.gpos.map(x => gpObj(ctx, A, x)) }; if (P.guid !== undefined) { const x = A.gpos.find(q => lc(W_.gpoGuid(q).replace(/[{}]/g, '')) === lc(P.guid).replace(/[{}]/g, '')); return x ? { objs: [gpObj(ctx, A, x)] } : gpFind(ctx, A, { name: P.guid }); }
  if (P.name === undefined) return badArg(ctx, 'indique -Name ou -All'); const f = gpFind(ctx, A, P); return f.err ? f : { objs: [gpObj(ctx, A, f.x)] };
});
const linkObj = (A, x, l) => ({ __t: 'gplink', GpoId: W_.gpoGuid(x).replace(/[{}]/g, '').toLowerCase(), DisplayName: x.name, Enabled: l.enabled !== false, Enforced: !!l.enforced, Target: l.target, Order: l.order });
const yn = v => (v === undefined ? undefined : /^(yes|oui|true)$/i.test(String(v)));
gp('New-GPLink', { p: ['name', 'target', 'linkenabled', 'enforced', 'order', 'domain'], pos: [], sw: [] }, true, (ctx, P, A) => {
  const f = gpFind(ctx, A, P); if (f.err) return f; const o = ouOf(A, P.target); if (!o || lc(o.dn) !== lc(P.target)) return adNotFound(ctx, P.target || ''); f.x.links = f.x.links || [];
  if (f.x.links.some(l => lc(l.target) === lc(o.dn))) return { err: psError(ctx.name, 'L’objet de stratégie de groupe « ' + f.x.name + ' » est déjà lié à « ' + o.dn + ' ».', 'InvalidArgument: (:) [New-GPLink], ArgumentException', 'GpoLinkAlreadyExists,Microsoft.GroupPolicy.Commands.NewGPLinkCommand', ctx.text) };
  const mx = Math.max(0, ...A.gpos.map(x => (x.links || []).filter(l => lc(l.target) === lc(o.dn)).map(l => l.order || 0)).reduce((a, b) => a.concat(b), [])); const l = { target: o.dn, enforced: !!yn(P.enforced), enabled: yn(P.linkenabled) !== false, order: mx + 1 }; f.x.links.push(l);
  ctx.s.env.touch('gpo'); return { objs: [linkObj(A, f.x, l)], mutated: true };
});
gp('Set-GPLink', { p: ['name', 'target', 'linkenabled', 'enforced', 'domain'], pos: [], sw: [] }, true, (ctx, P, A) => {
  const f = gpFind(ctx, A, P); if (f.err) return f; const l = (f.x.links || []).find(q => lc(q.target) === lc(P.target)); if (!l) return adNotFound(ctx, P.target || '');
  if (P.linkenabled !== undefined) l.enabled = yn(P.linkenabled); if (P.enforced !== undefined) l.enforced = yn(P.enforced); ctx.s.env.touch('gpo'); return { objs: [linkObj(A, f.x, l)], mutated: true };
});
/* client DNS : EnableMulticast = 0 est la valeur écrite par « Désactiver la résolution de noms multidiffusion » = Activé (chapitre 17) */
const KEY_DNS = 'hklm\\software\\policies\\microsoft\\windows nt\\dnsclient', DNSREG = { pre: 'dns.llmnr', vals: ['EnableMulticast'], id: 'dns.llmnrOff', to: v => (v === 0 ? 'enabled' : 'disabled'), from: v => (v === 'enabled' ? 0 : 1) };
const regKey = ctx => { const k = lc(ctx.P.key || '').replace(/^hkey_local_machine/, 'hklm').replace(/\\+$/, ''); return k === KEY_LAPS ? { pre: 'laps.', vals: LP.VALUES } : k === KEY_ADM ? { pre: 'admpwd.', vals: LP.LEGACY_VALUES } : k === KEY_DNS ? DNSREG : null; };
const NOKEY = 'cette clé de registre. Clés comprises : HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS (Windows LAPS), HKLM\\Software\\Policies\\Microsoft Services\\AdmPwd (ancien LAPS) et HKLM\\Software\\Policies\\Microsoft\\Windows NT\\DNSClient (EnableMulticast). Les autres paramètres se règlent dans la console « Gestion de stratégie de groupe ».';
gp('Set-GPRegistryValue', { p: ['name', 'key', 'valuename', 'type', 'value', 'domain'], pos: [], sw: [] }, true, (ctx, P, A) => {
  const f = gpFind(ctx, A, P); if (f.err) return f; const k = regKey(ctx); if (!k) return notHandled(NOKEY); const vn = k.vals.find(v => lc(v) === lc(P.valuename)); if (!vn) return notHandled('la valeur « ' + (P.valuename || '') + ' ». Valeurs de cette clé : ' + k.vals.join(', ') + '.');
  const str = /Principal$|AccountName$/.test(vn); if (lc(P.type) !== (str ? 'string' : 'dword')) return badArg(ctx, '« ' + vn + ' » est de type ' + (str ? 'String' : 'DWord')); if (P.value === undefined) return badArg(ctx, 'le paramètre -Value est obligatoire'); if (!str && !/^\d+$/.test(String(P.value))) return badArg(ctx, '« ' + P.value + ' » n’est pas un entier');
  const v = k.to ? k.to(+P.value) : str ? String(P.value) : +P.value; const id = k.id || k.pre + vn; const s = (f.x.settings = f.x.settings || []).find(q => q.id === id); if (s) s.value = v; else f.x.settings.push({ scope: 'computer', id, value: v });
  stampGpo(ctx, f.x); ctx.s.env.touch('gpo'); return { objs: [gpObj(ctx, A, f.x)], mutated: true };
});
gp('Get-GPRegistryValue', { p: ['name', 'key', 'valuename', 'domain'], pos: [], sw: [] }, false, (ctx, P, A) => {
  const f = gpFind(ctx, A, P); if (f.err) return f; const k = regKey(ctx); if (!k) return notHandled(NOKEY); const l = (f.x.settings || []).filter(s => s.id.indexOf(k.pre) === 0 && (!P.valuename || lc(k.id ? k.vals[0] : s.id.slice(k.pre.length)) === lc(P.valuename)));
  if (!l.length) return { err: psError(ctx.name, 'Le chemin d’accès au Registre suivant est introuvable : « ' + P.key + ' ».', 'InvalidArgument: (:) [Get-GPRegistryValue], ArgumentException', 'UnableToRetrievePolicyRegistryItem,Microsoft.GroupPolicy.Commands.GetGPRegistryValueCommand', ctx.text) };
  return { objs: l.map(s => ({ __t: 'gpreg', KeyPath: String(P.key).replace(/^[^\\]+\\/, ''), FullKeyPath: String(P.key).replace(/^hklm/i, 'HKEY_LOCAL_MACHINE'), Hive: 'LocalMachine', PolicyState: 'Set', Value: k.from ? k.from(s.value) : s.value, Type: k.from || typeof s.value === 'number' ? 'DWord' : 'String', ValueName: k.id ? k.vals[0] : s.id.slice(k.pre.length), HasValue: true })) };
});

gp('Remove-GPRegistryValue', { p: ['name', 'key', 'valuename', 'domain'], pos: [], sw: [] }, true, (ctx, P, A) => {
  const f = gpFind(ctx, A, P); if (f.err) return f; const k = regKey(ctx); if (!k) return notHandled(NOKEY); const hit = s => s.id.indexOf(k.pre) === 0 && (!P.valuename || lc(k.id ? k.vals[0] : s.id.slice(k.pre.length)) === lc(P.valuename));
  if (!(f.x.settings || []).some(hit)) return { err: psError(ctx.name, 'Le chemin d’accès au Registre suivant est introuvable : « ' + P.key + ' ».', 'InvalidArgument: (:) [Remove-GPRegistryValue], ArgumentException', 'UnableToRetrievePolicyRegistryItem,Microsoft.GroupPolicy.Commands.RemoveGPRegistryValueCommand', ctx.text) };
  f.x.settings = f.x.settings.filter(s => !hit(s)); stampGpo(ctx, f.x); ctx.s.env.touch('gpo'); return { objs: [gpObj(ctx, A, f.x)], mutated: true };
});
gp('Remove-GPLink', { p: ['name', 'target', 'domain'], pos: [], sw: [] }, true, (ctx, P, A) => {
  const f = gpFind(ctx, A, P); if (f.err) return f; const l = (f.x.links || []).find(q => lc(q.target) === lc(P.target)); if (!l) return adNotFound(ctx, P.target || '');
  f.x.links = f.x.links.filter(q => q !== l); ctx.s.env.touch('gpo'); return { objs: [linkObj(A, f.x, l)], mutated: true };
});
/* liens posés sur le conteneur (tous, même désactivés) et stratégies héritées dans l'ordre d'application (la première l'emporte) */
gp('Get-GPInheritance', { p: ['target', 'domain'], pos: ['target'], sw: [] }, false, (ctx, P, A) => {
  const t = String(P.target || (ctx.input[0] && ctx.input[0].DistinguishedName) || ''); const root = lc(t) === lc(AD.containerChain(A.ous[0].dn)[0]); const o = root ? { dn: t } : A.ous.find(x => lc(x.dn) === lc(t)); if (!o) return adNotFound(ctx, t);
  const own = []; A.gpos.forEach(x => (x.links || []).forEach(l => { if (lc(l.target) === lc(o.dn)) own.push([x, l]); })); own.sort((a, b) => a[1].order - b[1].order);
  const row = (x, l, i) => Object.assign(linkObj(A, x, l), { Name: x.name, Order: i + 1 }); const inh = AD.collectGposFor(A, o.dn).filter(e => e.link.enabled !== false).reverse();
  return { objs: [{ __t: 'gpinh', Name: root ? A.domain : ouName(o.dn).toLowerCase(), ContainerType: root ? 'Domain' : 'OU', Path: o.dn.toLowerCase(), GpoInheritanceBlocked: o.block ? 'Yes' : 'No', GpoLinks: own.map((e, i) => row(e[0], e[1], i)), InheritedGpoLinks: inh.map((e, i) => row(e.gpo, e.link, i)) }] };
});

/* ================================================================== dossiers */
def('New-Item', { p: ['path', 'itemtype', 'name', 'type', 'value'], pos: ['path'], sw: ['force'] }, (ctx, P) => {
  const p = W_.normPath(ctx.s.cwd, String(P.path || '.') + (P.name ? '\\' + P.name : '')); const mk = /^\s*mkdir\b/i.test(ctx.text); const ty = lc(P.itemtype || P.type || (mk ? 'directory' : ''));
  if (ty !== 'directory') return notHandled('New-Item ne crée ici que des dossiers (-ItemType Directory). Pour un fichier, utilise le Bloc-notes.');
  const ex = W_.dirNode(ctx.W, ctx.d, p); if (ex && !P.force) return { err: psError(ctx.name, 'Un élément avec le nom spécifié ' + p + ' existe déjà.', 'ResourceExists: (' + p + ':String) [New-Item], IOException', 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand', ctx.text) };
  const up = p.slice(0, p.lastIndexOf('\\')); if (!(W_.localRights(ctx.W, ctx.d, up) & 2)) return { err: psError(ctx.name, 'L’accès au chemin d’accès « ' + p + ' » est refusé.', 'PermissionDenied: (' + p + ':String) [New-Item], UnauthorizedAccessException', 'CreateDirectoryUnauthorizedAccessError,Microsoft.PowerShell.Commands.NewItemCommand', ctx.text) };
  if (!ex) { TK.mkdir(ctx.d, p, ctx.W.now()); ctx.s.env.touch('mkdir'); }
  return { objs: [{ __t: 'item', Mode: 'd-----', LastWriteTime: ctx.W.now(), Length: '', Name: p.slice(p.lastIndexOf('\\') + 1) }], head: '    Répertoire : ' + (up.length === 2 ? up + '\\' : up), table: ['Mode', 'LastWriteTime', 'Length', 'Name'], fmt: { LastWriteTime: v => E.frDate(v) + '   ' + E.frTime(v).slice(0, 5) }, mutated: !ex };
});

/* ================================================================== scripts .ps1 et robocopy lancés à la main */
const adminTok = s => { const t = W_.token(s.W, s.d); if (s.elevated) t.add('builtin\\administrateurs'); t.add('builtin\\utilisateurs'); return t; };
U.av('robocopy-grave', 'robocopy, erreur grave (code 16) : motif affiché en clair par le simulateur, le vrai texte « ERREUR n (0x…) » n’est pas reproduit.');
const graveWhy = r => ({ privilege: 'l’option /B demande les privilèges de sauvegarde et de restauration, que ce compte n’a pas.', log: 'le fichier journal ne peut pas être ouvert : ' + r.log, source: 'le dossier source est introuvable : ' + r.src, sourcedenied: 'accès refusé au dossier source : ' + r.src, dest: 'le dossier de destination ne peut pas être créé : ' + r.dst }[r.why] || r.why || 'erreur grave');
const showScript = (s, r) => {
  if (r.unsupported) return { out: [L(U.av('ch14-limits', 'Non géré par le simulateur : ') + 'le script n’a pas été exécuté (' + r.unsupported + ').', 'w'), L('')], ok: false };
  if (r.why === 'scriptdenied') return { out: [L('Accès refusé.', 'e'), L('')], ok: false };
  s.psVars = s.psVars || {}; s.psVars.LASTEXITCODE = r.code; s.env.touch('script'); const out = r.robo && !r.robo.log ? (r.robo.text || 'ERREUR : ' + graveWhy(r.robo)).split('\r\n').map(x => L(x)) : r.robo ? [L(''), L('   Fichier journal : ' + r.robo.log), L('')] : [];
  return { out, ok: r.code === 0 };   /* un essai : si des fichiers changent, l'état le montre */
};
W_.runPs = function (s, text, args) {
  const f = String(args[0] || ''); if (!/\.ps1$/i.test(f)) return null; const p = W_.normPath(s.cwd, f); if (TK.fileText(s.d, p) === null || !/[\\/]/.test(f)) return null;
  return showScript(s, TK.runScript(s.W, s.d, adminTok(s), p, false));
};
const psh0 = C.powershell;
C.powershell = C.pwsh = (s, a, o, r, text) => {
  const i = a.findIndex(x => /^-file$/i.test(x)); if (i < 0) return psh0(s, a, o, r, text); const p = W_.normPath(s.cwd, String(a[i + 1] || '').replace(/^"(.*)"$/, '$1'));
  if (TK.fileText(s.d, p) === null) { o.e('L’argument « ' + (a[i + 1] || '') + ' » du paramètre -File n’existe pas. Indiquez le chemin d’accès à un fichier .ps1 existant comme argument du paramètre -File.'); r.ok = false; return; }
  return showScript(s, TK.runScript(s.W, s.d, adminTok(s), p, false));
};
if (E.REAL_CMD_UNSUPPORTED) delete E.REAL_CMD_UNSUPPORTED.robocopy;
C.robocopy = (s, a, o, r) => {
  if (a.length < 2) { o.l('Utilisation :: ROBOCOPY source destination [fichier [fichier]...] [options]'); r.ok = false; return; }
  const x = TK.robocopy(s.W, s.d, adminTok(s), a.map(y => y.replace(/^"(.*)"$/, '$1')), false);
  if (x.unsupported) { o.l(U.av('ch14-limits', 'Non géré par le simulateur : ') + 'robocopy, ' + x.unsupported + '.', 'w'); r.ok = false; return; }
  s.psVars = s.psVars || {}; s.psVars.LASTEXITCODE = x.code; (x.log ? ['', '   Fichier journal : ' + x.log, ''] : x.code === 16 ? ['', 'ERREUR : ' + graveWhy(x), ''] : x.text.split('\r\n')).forEach(l => o.l(l)); s.env.touch('robocopy'); r.ok = x.code < 8; r.mutated = true;
};

/* ================================================================== tâches planifiées */
U.av('wtask-output', 'Module ScheduledTasks : Register-ScheduledTask / Get-ScheduledTask (TaskPath, TaskName, State) et LastRunTime / LastTaskResult relevés sur les captures du TP ; autres propriétés et erreurs reconstituées. State « Ready » affiché en anglais par PowerShell. Seuls le déclencheur quotidien et l’action « powershell.exe -File script.ps1 » sont exécutés.');
K.TABLES.wtask = ['TaskPath', 'TaskName', 'State']; K.LISTS.add('wtinfo'); K.LISTS.add('wtact'); K.LISTS.add('wttrig'); K.LISTS.add('wtprin');
const actObj = (e, a) => ({ __t: 'wtact', Id: '', Arguments: a || '', Execute: e, WorkingDirectory: '', PSComputerName: '' });
const trigObj = (at, day) => ({ __t: 'wttrig', _at: at, Enabled: true, StartBoundary: (typeof day === 'string' ? day : day ? day.toISOString().slice(0, 11) : '') + at + ':00', DaysInterval: 1, PSComputerName: '' });
const prinObj = (u, lt, rl) => ({ __t: 'wtprin', DisplayName: '', GroupId: '', Id: 'Author', LogonType: lt, RunLevel: rl, UserId: u, PSComputerName: '' });
const tObj = t => ({ __t: 'wtask', TaskPath: '\\', TaskName: t.name, State: t.enabled === false ? 'Disabled' : 'Ready', Actions: [actObj(t.exe, t.args)], Principal: prinObj(t.user, t.logonType || 'Password', t.highest ? 'Highest' : 'Limited'), Triggers: t.trigger ? [trigObj(t.trigger.at, t.trigger.day)] : [], Description: t.desc || '' });
def('New-ScheduledTaskAction', { p: ['execute', 'argument', 'workingdirectory', 'id'], sw: [] }, (ctx, P) => (P.execute ? { objs: [actObj(String(P.execute), P.argument === undefined ? '' : String(P.argument))] } : badArg(ctx, 'le paramètre -Execute est obligatoire')));
def('New-ScheduledTaskTrigger', { p: ['at', 'daysinterval', 'daysofweek', 'randomdelay'], sw: ['daily', 'weekly', 'once', 'atstartup', 'atlogon'] }, (ctx, P) => {
  if (!P.daily || P.weekly || P.once || P.atstartup || P.atlogon || (P.daysinterval !== undefined && +P.daysinterval !== 1)) return notHandled('New-ScheduledTaskTrigger : seul le déclencheur quotidien est modélisé (-Daily -At 22:00).');
  let m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(String(P.at === undefined ? '' : P.at).trim()); if (!m || (m[2] === undefined && !m[3])) return badArg(ctx, 'impossible de convertir « ' + (P.at === undefined ? '' : P.at) + ' » en heure (exemple : -At 22:00)');
  let h = +m[1]; if (m[3]) { if (h < 1 || h > 12) return badArg(ctx, 'heure invalide'); h = h % 12 + (lc(m[3]) === 'pm' ? 12 : 0); } if (h > 23 || +(m[2] || 0) > 59) return badArg(ctx, 'heure invalide'); return { objs: [trigObj(U.pad2(h) + ':' + (m[2] || '00'), ctx.W.nowOf(ctx.d.id))] };
});
def('New-ScheduledTaskPrincipal', { p: ['userid', 'groupid', 'logontype', 'runlevel', 'id'], pos: ['userid', 'logontype', 'runlevel'], sw: [] }, (ctx, P) => (P.userid ? { objs: [prinObj(String(P.userid), P.logontype ? String(P.logontype) : 'None', /^highest$/i.test(P.runlevel || '') ? 'Highest' : 'Limited')] } : notHandled('New-ScheduledTaskPrincipal demande ici -UserId.')));
def('New-ScheduledTaskSettingsSet', { p: ['executiontimelimit', 'restartcount', 'restartinterval', 'multipleinstances', 'compatibility'], sw: ['startwhenavailable', 'allowstartifonbatteries', 'dontstopifgoingonbatteries', 'runonlyifnetworkavailable', 'hidden'] }, (ctx, P) => ({ objs: [{ __t: 'wtset', Enabled: true, AllowDemandStart: true, StartWhenAvailable: !!P.startwhenavailable, PSComputerName: '' }] }));
const tErr = (ctx, msg, code, cat) => ({ err: psError(ctx.name, msg, (cat || 'NotSpecified') + ': (PS_ScheduledTask:Root/Microsoft/...S_ScheduledTask) [' + ctx.name + '], CimException', code + ',' + ctx.name, ctx.text) });
const one = v => (Array.isArray(v) ? v[0] : v);
/* compte de la tâche : { user, logonType } ou une erreur */
const taskUser = (ctx, prin, P) => {
  const raw = prin ? prin.UserId : P.user; if (!raw) return notHandled('une tâche sans compte (-Principal ou -User) : le chapitre porte sur les comptes de service.');
  const sys = /^(system|système|nt authority\\syst.me|autorite nt\\syst.me)$/i.test(raw); if (sys) return notHandled('une tâche exécutée sous « Système ».');
  const m = mapPrinc(ctx.W, ctx.d, raw); if (!m) return tErr(ctx, 'Aucun mappage entre les noms de compte et les ID de sécurité n’a été effectué.', 'HRESULT 0x80070534');
  if (/\$$/.test(m)) { if (!GM.find(AD.byDomain(ctx.W, ctx.d.win.domain).win.ad, bare(m))) return notHandled('une tâche exécutée sous un compte ordinateur.'); if (!prin || lc(prin.LogonType) !== 'password') return notHandled('un gMSA se déclare avec New-ScheduledTaskPrincipal -LogonType Password (Windows va chercher le mot de passe lui-même). Le comportement des autres types d’ouverture n’est pas vérifié.'); return { user: m, logonType: 'Password' }; }
  if (m.indexOf('\\') < 0) return notHandled('une tâche exécutée sous un compte local.');
  if (P.password === undefined) return notHandled('une tâche exécutée sous un compte utilisateur sans -User et -Password.');
  const A = AD.byDomain(ctx.W, ctx.d.win.domain).win.ad; const u = AD.userOf(A, bare(m)); if (!u || u.pwd !== String(P.password)) return tErr(ctx, 'Le nom d’utilisateur ou le mot de passe est incorrect.', 'HRESULT 0x8007052E'); return { user: m, logonType: 'Password', pwd: u.pwd };
};
def('Register-ScheduledTask', { p: ['taskname', 'action', 'trigger', 'principal', 'settings', 'description', 'user', 'password', 'runlevel', 'taskpath'], pos: ['taskname'], sw: ['force'] }, (ctx, P) => {
  const e = needElev(ctx); if (e) return e; const d = ctx.d; const n = String(P.taskname || '').replace(/^\\/, ''); if (!n) return badArg(ctx, 'le paramètre -TaskName est obligatoire'); const act = one(P.action); if (!act || act.Execute === undefined) return badArg(ctx, 'le paramètre -Action attend le résultat de New-ScheduledTaskAction');
  if (TK.find(d, n) && !P.force) return tErr(ctx, 'Impossible de créer un fichier déjà existant.', 'HRESULT 0x800700B7', 'ResourceExists'); const w = taskUser(ctx, one(P.principal), P); if (w.err) return w; const tr = one(P.trigger), pr = one(P.principal);
  const t = { name: n, user: w.user, logonType: w.logonType, exe: act.Execute, args: act.Arguments, trigger: tr && tr._at ? { at: tr._at, day: tr.StartBoundary.slice(0, 11) } : null, highest: !!(pr && pr.RunLevel === 'Highest') || /^highest$/i.test(P.runlevel || ''), enabled: true, desc: P.description || '' }; if (w.pwd !== undefined) t.pwd = w.pwd;
  d.win.tasks = TK.list(d).filter(x => lc(x.name) !== lc(n)).concat([t]); ctx.s.env.touch('task'); return { objs: [tObj(t)], mutated: true };
});
const taskOf = (ctx, P) => { const n = P.taskname !== undefined ? P.taskname : P.inputobject !== undefined ? P.inputobject : ctx.input[0]; const t = TK.find(ctx.d, n && typeof n === 'object' ? n.TaskName : n); return t ? { t } : tErr(ctx, 'Le fichier spécifié est introuvable.', 'HRESULT 0x80070002', 'ObjectNotFound'); };
const TP = { p: ['taskname', 'taskpath', 'inputobject'], pos: ['taskname'], sw: [] };
def('Get-ScheduledTask', TP, (ctx, P) => {
  if (P.taskname === undefined && !TK.list(ctx.d).length) return { raw: notHandled('aucune tâche créée par un administrateur ici ; les tâches livrées avec Windows (dossier \\Microsoft\\Windows) ne sont pas simulées.').err.map(x => x.t), objs: [] };
  if (P.taskname === undefined) return { objs: TK.list(ctx.d).map(tObj) }; const l = TK.list(ctx.d).filter(t => U.globToRe(lc(P.taskname)).test(lc(t.name)));
  return l.length || /\*/.test(P.taskname) ? { objs: l.map(tObj) } : { err: psError(ctx.name, 'Aucun objet MSFT_ScheduledTask trouvé dont la propriété « TaskName » est égale à « ' + P.taskname + ' ». Vérifiez la valeur de la propriété et réessayez.', 'ObjectNotFound: (' + P.taskname + ':String) [Get-ScheduledTask], CimJobException', 'CmdletizationQuery_NotFound_TaskName,Get-ScheduledTask', ctx.text) };
});
TK.never = () => new Date(Date.UTC(1999, 10, 30));
def('Get-ScheduledTaskInfo', TP, (ctx, P) => {
  const f = taskOf(ctx, P); if (f.err) return f; const t = f.t; const nx = TK.nextRun(ctx.W, ctx.d, t); ctx.s.env.obs('task:' + ctx.d.id + ':' + t.name, TK.proof(ctx.W, ctx.d, t));
  return { objs: [{ __t: 'wtinfo', LastRunTime: t._last ? new Date(t._last.t) : TK.never(), LastTaskResult: t._last ? t._last.result : TK.NEVER, NextRunTime: nx && t.enabled !== false ? new Date(nx) : '', NumberOfMissedRuns: 0, TaskName: t.name, TaskPath: '\\', PSComputerName: '' }] };
});
def('Start-ScheduledTask', TP, (ctx, P) => {
  const e = needElev(ctx); if (e) return e; const f = taskOf(ctx, P); if (f.err) return f; if (f.t.enabled === false) return tErr(ctx, 'La tâche est désactivée.', 'HRESULT 0x80041326');
  const r = TK.run(ctx.W, ctx.d, f.t); if (r.unsupported) return notHandled('la tâche n’a pas été exécutée : ' + r.unsupported + '.'); ctx.s.env.advance(5); ctx.s.env.touch('task'); return { objs: [] };   /* un essai, pas une modification */
});
def('Unregister-ScheduledTask', { p: TP.p, pos: ['taskname'], sw: ['confirm'] }, (ctx, P) => { const e = needElev(ctx); if (e) return e; const f = taskOf(ctx, P); if (f.err) return f; const run = () => { ctx.d.win.tasks = TK.list(ctx.d).filter(x => x !== f.t); ctx.s.env.touch('task'); return { objs: [], mutated: true }; }; return P.confirm === false ? run() : { objs: [], confirm: { text: ctx.text, steps: [{ op: 'Supprimer', target: '\\' + f.t.name, run }] } }; });
def('Set-ScheduledTask', { p: ['taskname', 'action', 'trigger', 'principal', 'settings', 'user', 'password', 'taskpath'], pos: ['taskname'], sw: [] }, (ctx, P) => {
  const e = needElev(ctx); if (e) return e; const f = taskOf(ctx, P); if (f.err) return f; const t = f.t; const act = one(P.action), tr = one(P.trigger), pr = one(P.principal);
  if (pr || P.user) { const w = taskUser(ctx, pr, P); if (w.err) return w; t.user = w.user; if (w.pwd !== undefined) t.pwd = w.pwd; else delete t.pwd; if (pr) t.highest = pr.RunLevel === 'Highest'; }
  if (act && act.Execute !== undefined) { t.exe = act.Execute; t.args = act.Arguments; } if (tr && tr._at) t.trigger = { at: tr._at, day: tr.StartBoundary.slice(0, 11) }; ctx.s.env.touch('task'); return { objs: [tObj(t)], mutated: true };
});
const tOn = on => (ctx, P) => { const e = needElev(ctx); if (e) return e; const f = taskOf(ctx, P); if (f.err) return f; f.t.enabled = on; ctx.s.env.touch('task'); return { objs: [tObj(f.t)], mutated: true }; };
def('Enable-ScheduledTask', TP, tOn(true)); def('Disable-ScheduledTask', TP, tOn(false));

/* voisines réelles, non modélisées : elles répondent « non gérée » là où elles existent */
K.enlist(['stop-scheduledtask', 'export-scheduledtask', 'new-localgroup', 'remove-localgroup', 'set-localuser', 'remove-localuser', 'rename-localuser']);
K.enlist(['remove-gpo', 'rename-gpo', 'copy-gpo', 'backup-gpo', 'restore-gpo', 'import-gpo', 'get-gppermission', 'get-gpresultantsetofpolicy', 'test-kdsrootkey', 'get-kdsconfiguration', 'set-kdsconfiguration', 'add-adcomputerserviceaccount', 'get-adcomputerserviceaccount', 'remove-adcomputerserviceaccount', 'reset-adserviceaccountpassword'], 'ad');
K.enlist(['get-lapsdiagnostics', 'get-lapsaadpassword', 'set-lapsadauditing'], 'laps');

K.CMD_MODULE.unshift([/-laps/, 'LAPS', '1.0.0.0'], [/-kdsrootkey$/, 'Kds', '1.0.0.0'], [/^(install|uninstall|test)-adserviceaccount/, 'ActiveDirectory', '1.0.1.0'], [/-scheduledtask/, 'ScheduledTasks', '1.0.0.0'], [/-(gpo|gplink|gpregistryvalue|gpinheritance)$/, 'GroupPolicy', '1.0.0.0'], [/-local(user|groupmember)$/, 'Microsoft.PowerShell.LocalAccounts', '1.0.0.0']);
W_.psCmdlets = Object.keys(CMD);
})(typeof globalThis !== 'undefined' ? globalThis : window);
