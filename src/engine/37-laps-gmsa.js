/* ============================================================================
   Secrets et comptes de service (chapitre 14) : Windows LAPS, gMSA, tâche planifiée de sauvegarde.

   WINDOWS LAPS (SIM.laps)
   - Client intégré à Windows depuis les mises à jour du 11/04/2023 : une version plus ancienne n'a ni client ni applets.
   - Le poste applique la stratégie LAPS DÉJÀ REÇUE par la stratégie de groupe (host._rt.gp), pas celle qui vient d'être écrite :
     il faut un gpupdate. Une racine de stratégie gagne en bloc : Windows LAPS, sinon l'ancien LAPS (émulation), sinon rien.
   - Un cycle de traitement réussit ou échoue pour une raison précise (schéma, droit d'écriture, déchiffreur…), journalisée dans
     LAPS/Operational. Le mot de passe local n'est JAMAIS modifié si l'annuaire a refusé l'écriture.
   - Lire n'est pas déchiffrer : le droit de lecture porte sur l'attribut, le déchiffrement sur le principal inscrit dans le mot
     de passe au moment où il a été chiffré (changer la stratégie ne change rien avant la prochaine rotation).
   gMSA (SIM.gmsa)
   - Clé racine KDS utilisable à partir de sa date d'effet ; mot de passe récupérable par les seuls principaux autorisés.
   - Un serveur ajouté à un groupe ne le sait qu'après renouvellement de son ticket (redémarrage ou klist -li 0x3e7 purge) :
     host._rt.compGroups fige les groupes connus du serveur ; absent, le jeton est calculé en direct (comportement d'origine).
   TÂCHES (SIM.wtask)
   - Le script est un vrai fichier (d._rt.userFiles) que le joueur modifie ; il est LU et interprété, jamais supposé.
   Le monde sain ne porte aucun de ces champs. Sources : docs/A-VERIFIER.md (laps-*, gmsa-*, wtask-*).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, AD = SIM.ad, WIN = SIM.win, PR = SIM.adPriv;
const LP = SIM.laps = {}, GM = SIM.gmsa = {}, TK = SIM.wtask = {};
const lc = s => String(s == null ? '' : s).toLowerCase();
const DAY = 86400000;
const isAncestorOrSelf = (anc, dn) => lc(dn) === lc(anc) || lc(dn).endsWith(',' + lc(anc));
const nowMs = W => W.now().getTime();

/* ------------------------------------------------------------------ versions de Windows */
/* première version qui embarque Windows LAPS, par branche (mises à jour du 11/04/2023 : KB5025221, KB5025229, KB5025230) */
const LAPS_MIN = { 17763: 4252, 19045: 2846, 20348: 1668 };
WIN.buildOf = d => (d.win && d.win.build) || (/Server/i.test(d.os || '') ? '10.0.20348.2113' : '10.0.19045.2006');
LP.hasClient = d => { const m = /^10\.0\.(\d+)\.(\d+)$/.exec(WIN.buildOf(d)); return !!m && (+m[1] > 20348 || (LAPS_MIN[m[1]] !== undefined && +m[2] >= LAPS_MIN[m[1]])); };

/* ------------------------------------------------------------------ droits LAPS sur les OU (A.lapsAces) */
/* right : 'self' (le poste écrit son mot de passe), 'read', 'reset' ; 'legacySelf' (attributs ms-Mcs-AdmPwd de l'ancien LAPS) */
LP.aces = A => A.lapsAces || [];
LP.selfOk = (A, dn, legacy) => LP.aces(A).some(a => a.right === (legacy ? 'legacySelf' : 'self') && isAncestorOrSelf(a.dn, dn));
LP.grant = function (A, dn, who, right) {
  A.lapsAces = LP.aces(A).filter(a => !(lc(a.dn) === lc(dn) && lc(a.who || '') === lc(who || '') && a.right === right));
  const e = { dn, right }; if (who) e.who = who; A.lapsAces.push(e);
};
LP.can = (W, A, tok, dn, right) => PR.isAdmin(A, tok) || LP.aces(A).some(a => a.right === right && isAncestorOrSelf(a.dn, dn) && tok.has(lc(AD.pid(A, a.who))));
/* principaux qui lisent les mots de passe d'une OU (droits posés sur cette OU ou hérités d'une OU parente), plus les titulaires permanents */
LP.holders = (A, dn) => ['AUTORITE NT\\Système', A.netbios + '\\Admins du domaine'].concat(LP.aces(A).filter(a => a.right === 'read' && isAncestorOrSelf(a.dn, dn)).map(a => A.netbios + '\\' + a.who)).filter((x, i, l) => l.indexOf(x) === i);

/* ------------------------------------------------------------------ stratégie LAPS reçue par le poste */
/* identifiant du réglage dans une GPO → nom de la valeur de registre (documentation Microsoft « Windows LAPS policy settings ») */
LP.VALUES = ['BackupDirectory', 'PasswordAgeDays', 'PasswordLength', 'PasswordComplexity', 'PasswordExpirationProtectionEnabled', 'AdministratorAccountName', 'ADPasswordEncryptionEnabled', 'ADPasswordEncryptionPrincipal', 'ADEncryptedPasswordHistorySize', 'PostAuthenticationResetDelay', 'PostAuthenticationActions'];
LP.DEFAULTS = { BackupDirectory: 0, PasswordAgeDays: 30, PasswordLength: 14, PasswordComplexity: 4, ADPasswordEncryptionEnabled: 1 };
LP.LEGACY_VALUES = ['AdmPwdEnabled', 'PasswordComplexity', 'PasswordLength', 'PasswordAgeDays', 'AdminAccountName', 'PwdExpirationProtectionEnabled'];
LP.policyFrom = function (settings) {
  const pick = pre => { const o = {}; let n = 0, gpo = null; Object.keys(settings || {}).forEach(id => { if (id.indexOf(pre) !== 0) return; o[id.slice(pre.length)] = settings[id].value; gpo = settings[id].gpo; n++; }); return n ? { v: o, gpo } : null; };
  const w = pick('laps.'); if (w) return Object.assign({ source: 'gpo', gpo: w.gpo }, LP.DEFAULTS, w.v);
  const l = pick('admpwd.');
  if (l && +l.v.AdmPwdEnabled === 1) return { source: 'legacy', gpo: l.gpo, BackupDirectory: 2, PasswordAgeDays: l.v.PasswordAgeDays || 30, PasswordLength: l.v.PasswordLength || 14, PasswordComplexity: l.v.PasswordComplexity || 4, ADPasswordEncryptionEnabled: 0, AdministratorAccountName: l.v.AdminAccountName };
  return null;
};
LP.policy = d => LP.policyFrom(d._rt.gp && d._rt.gp.computer && d._rt.gp.computer.settings);
/* principal autorisé à déchiffrer : NETBIOS\nom ou nom@domaine ; un nom seul est refusé (événement 10034), un nom inconnu aussi (10035) */
LP.resolvePrincipal = function (A, raw) {
  const s = String(raw || '').trim(); if (!s) return { ok: true, name: 'Admins du domaine' };
  let nm = null; const m = /^([^\\@]+)\\(.+)$/.exec(s), u = /^(.+)@(.+)$/.exec(s);
  if (m) { if (lc(m[1]) !== lc(A.netbios) && lc(m[1]) !== lc(A.domain)) return { ok: false, ev: 10035 }; nm = m[2]; }
  else if (u) { if (lc(u[2]) !== lc(A.domain)) return { ok: false, ev: 10035 }; nm = u[1]; }
  else return { ok: false, ev: 10034 };
  const gr = A.groups.find(x => lc(x.name) === lc(nm)), us = AD.userOf(A, nm);
  return gr ? { ok: true, name: gr.name } : us ? { ok: true, name: us.sam } : { ok: false, ev: 10035 };
};
/* mot de passe aléatoire reproductible (même graine, même suite) ; longueur et familles de caractères de la stratégie */
const FAM = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '+-=!#%*?@:;.,'];
LP.genPwd = function (W, host, len, complexity, n) {
  const rng = U.rng('laps|' + (W.meta && W.meta.seed) + '|' + host + '|' + n + '|' + Math.floor(W.clock.elapsed)).next; const fams = FAM.slice(0, Math.max(1, Math.min(4, +complexity || 4)));
  const out = fams.map(f => f[Math.floor(rng() * f.length)]); const all = fams.join('');
  while (out.length < len) out.push(all[Math.floor(rng() * all.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = out[i]; out[i] = out[j]; out[j] = t; }
  /* pas de signe en première position : il se confondrait avec un paramètre ou une fin de phrase à la recopie */
  const k = out.findIndex(c => /[A-Za-z]/.test(c)); if (k > 0) { const t = out[0]; out[0] = out[k]; out[k] = t; }
  return out.join('');
};

/* ------------------------------------------------------------------ journal LAPS/Operational */
U.av('laps-events-lang', 'Journal Microsoft-Windows-LAPS/Operational : numéros et textes ANGLAIS relevés dans la documentation Microsoft (« Use Windows LAPS event logs », « Windows LAPS troubleshooting guidance »). Le texte français d’un Windows en français reste à relever. Le détail d’un échec (code d’erreur du 10005) n’est pas affiché quand la documentation ne le donne pas.');
const LEV = {
  10003: ['Information', 'LAPS policy processing is now starting.'],
  10004: ['Information', 'LAPS policy processing succeeded.'],
  10005: ['Erreur', 'LAPS policy processing failed with the error code below.'],
  10011: ['Erreur', 'LAPS failed when querying Active Directory for the current computer state.'],
  10012: ['Erreur', 'The Active Directory schema has not been updated with the necessary LAPS attributes.'],
  10013: ['Erreur', 'LAPS failed to find the currently configured local administrator account.'],
  10017: ['Erreur', 'LAPS failed to update Active Directory with the new password. The current password has not been modified.'],
  10018: ['Information', 'LAPS successfully updated Active Directory with the new password.'],
  10020: ['Information', 'LAPS successfully updated the local admin account with the new password.'],
  10021: ['Information', 'The current LAPS policy is configured as follows:'],
  10023: ['Information', 'The current LAPS policy is configured as follows:'],
  10024: ['Information', 'LAPS policy is configured as disabled.'],
  10034: ['Erreur', 'The configured encryption principal is an isolated (ambiguous) name. This must be corrected before the configured account\'s password can be managed. Please specify the name in either user@domain.com or domain\\user format.'],
  10035: ['Erreur', 'The configured encryption principal name could not be mapped to a known account. This must be corrected before the configured account\'s password can be managed.'],
  10065: ['Erreur', 'LAPS received an LDAP_INSUFFICIENT_RIGHTS error trying to update the password using the legacy LAPS password attribute. You should update the permissions on this computer\'s container using the Update-AdmPwdComputerSelfPermission cmdlet.'],
  /* le même refus pour les attributs de Windows LAPS : numéro et texte du manifeste du fournisseur (detection-wiki, page microsoft-windows-laps, lue le 23/12) */
  10066: ['Erreur', U.av('laps-ev-selfperm', 'LAPS received an LDAP_INSUFFICIENT_RIGHTS error trying to update the password using the LAPS password attribute. You should update the permissions on this computer\'s container using the Set-LapsADComputerSelfPermission cmdlet.')]
};
LP.EVENTS = LEV;
const SRC = 'Microsoft-Windows-LAPS';
const ev = (W, d, id, extra) => WIN.evt(W, d.id, 'LAPS', id, LEV[id][0], SRC, LEV[id][1] + (extra ? '\n\n' + extra : ''));

/* ------------------------------------------------------------------ cycle de traitement */
/* opts.reset : rotation demandée (Reset-LapsPassword). → { ok, code, rotated } ; code = raison de l'échec */
LP.process = function (W, hostId, opts) {
  opts = opts || {}; const d = W.d(hostId);
  if (!d.win || !d.win.domain || !LP.hasClient(d)) return { ok: false, code: 'noclient' };
  const pol = LP.policy(d); d._rt.lapsAt = W.clock.elapsed;
  const end = (ok, code, rotated) => { ev(W, d, ok ? 10004 : 10005); d._rt.lapsLast = { ok, code: code || null }; return { ok, code: code || null, rotated: !!rotated }; };
  ev(W, d, 10003);
  if (!pol || +pol.BackupDirectory !== 2) {
    ev(W, d, 10024);
    if (pol && +pol.BackupDirectory === 1) return end(false, 'entra');         // jonction Entra non modélisée
    return opts.reset ? end(false, 'disabled') : end(true, 'disabled');
  }
  const legacy = pol.source === 'legacy';
  ev(W, d, legacy ? 10023 : 10021, (legacy ? 'Policy source: Legacy LAPS' : 'Policy source: GPO') + '\nBackup directory: Active Directory' + '\nLocal administrator account name: ' + (pol.AdministratorAccountName || '') + '\nPassword age in days: ' + pol.PasswordAgeDays + '\nPassword complexity: ' + pol.PasswordComplexity + '\nPassword length: ' + pol.PasswordLength + (legacy ? '' : '\nPassword encryption enabled: ' + (+pol.ADPasswordEncryptionEnabled ? 1 : 0) + '\nPassword encryption target principal: ' + (pol.ADPasswordEncryptionPrincipal || '')));
  const dc = AD.locateDC(W, hostId, d.win.domain);
  if (!dc.ok) { ev(W, d, 10011); return end(false, 'dc'); }
  const A = dc.dev.win.ad; const c = AD.compOf(A, d.name);
  if (!c) { ev(W, d, 10011); return end(false, 'nocomputer'); }
  if (legacy ? !A.admPwdSchema : !A.lapsSchema) { ev(W, d, 10012); return end(false, 'schema'); }
  const accName = pol.AdministratorAccountName || 'Administrateur';
  const acc = (d.win.localUsers || []).find(x => lc(x.name) === lc(accName));
  if (!acc) { ev(W, d, 10013, 'Account name: ' + accName); return end(false, 'noaccount'); }
  let who = null;
  if (!legacy && +pol.ADPasswordEncryptionEnabled) { const p = LP.resolvePrincipal(A, pol.ADPasswordEncryptionPrincipal); if (!p.ok) { ev(W, d, p.ev, 'Principal: ' + pol.ADPasswordEncryptionPrincipal); return end(false, p.ev === 10034 ? 'isolated' : 'principal'); } who = p.name; }
  const cur = legacy ? c.admPwd : c.laps; const t = nowMs(W);
  const need = opts.reset || !cur || cur.expires <= t || (!legacy && cur.account !== acc.name) || (!legacy && !!cur.decryptor !== !!who);
  if (!need) return end(true, null, false);
  if (!LP.selfOk(A, c.ou, legacy)) { ev(W, d, legacy ? 10065 : 10066); ev(W, d, 10017); return end(false, 'selfperm'); }
  d._rt.lapsN = (d._rt.lapsN || 0) + 1;
  const pwd = LP.genPwd(W, d.name, +pol.PasswordLength, +pol.PasswordComplexity, d._rt.lapsN); const expires = t + (+pol.PasswordAgeDays) * DAY;
  if (legacy) c.admPwd = { pwd, expires }; else c.laps = { account: acc.name, pwd, decryptor: who, updated: t, expires };
  ev(W, d, 10018);
  acc.pwd = pwd;                                                                // compte désactivé compris : LAPS change le mot de passe, il n'active rien
  ev(W, d, 10020, 'Account name: ' + acc.name + (lc(acc.name) === 'administrateur' ? '\nAccount RID: 0x1F4' : ''));
  W.touch('laps'); return end(true, null, true);
};
/* lecture par un compte : null (attribut invisible ou vide), sinon { kind, account, pwd, status, decryptor… } */
LP.read = function (W, A, c, tok) {
  if (!LP.can(W, A, tok, c.ou, 'read')) return null;
  if (c.laps) {
    const L = c.laps; const dec = !L.decryptor || tok.has(lc(AD.pid(A, L.decryptor)));
    return { kind: L.decryptor ? 'EncryptedPassword' : 'CleartextPassword', status: !L.decryptor ? 'NotApplicable' : dec ? 'Success' : 'Unauthorized', account: dec ? L.account : null, pwd: dec ? L.pwd : null, updated: L.updated, expires: L.expires, decryptor: L.decryptor ? A.netbios + '\\' + L.decryptor : 'NotApplicable' };
  }
  if (c.admPwd) return { kind: 'LegacyLapsCleartextPassword', status: 'NotApplicable', account: null, pwd: c.admPwd.pwd, updated: null, expires: c.admPwd.expires, decryptor: 'NotApplicable' };
  return null;
};
/* ouverture de session LOCALE (.\compte) avec le vrai motif de refus : un compte désactivé ne se dit « désactivé » qu'avec le bon mot de passe */
LP.localLogon = function (d, sam, pwd) {
  const u = ((d.win && d.win.localUsers) || []).find(x => lc(x.name) === lc(sam)); const bad = { ok: false, code: 'badpwd', msg: AD.MSG.badpwd };
  if (!u || (u.pwd !== undefined && u.pwd !== pwd)) return bad;
  if (u.enabled === false) return d._rt.lapsAt === undefined ? bad : { ok: false, code: 'disabled', msg: AD.MSG.disabled };
  return { ok: true, code: 'local', user: u.name, local: true };
};
/* réglage de sécurité « Comptes : statut du compte Administrateur » (le changement reste en place si la GPO est retirée) */
LP.applySecurity = function (d) {
  const s = d._rt.gp && d._rt.gp.computer && d._rt.gp.computer.settings['sec.adminStatus']; if (!s) return;
  const u = (d.win.localUsers || []).find(x => lc(x.name) === 'administrateur'); if (u) u.enabled = s.value === 'enabled';
};
LP.concerned = d => !!(d.win && d.win.domain && d._rt.gp && d._rt.gp.computer && (LP.policy(d) || d._rt.lapsAt !== undefined));
/* accroches : application des stratégies de groupe (démarrage, gpupdate, 90 min) puis traitement LAPS ; cycle horaire (65-sched.js) */
const applyGP0 = AD.applyGP;
AD.applyGP = function (W, hostId, sam, opts) {
  const r = applyGP0(W, hostId, sam, opts);
  if (r.ok && !(opts && opts.computer === false)) { const d = W.d(hostId); LP.applySecurity(d); if (LP.concerned(d)) LP.process(W, hostId); }
  return r;
};
LP.tick = function (W) { for (const id of Object.keys(W.dev)) { const d = W.dev[id]; if (d.kind === 'win' && d._rt.lapsAt !== undefined && W.clock.elapsed - d._rt.lapsAt >= 3600) LP.process(W, id); } };

/* ================================================================== gMSA */
GM.CONTAINER = A => 'CN=Managed Service Accounts,' + PR.root(A);
GM.list = A => A.gmsas || [];
GM.find = (A, name) => { const n = lc(name).replace(/\$$/, ''); const m = /^cn=([^,]+),/i.exec(String(name || '')); return GM.list(A).find(x => lc(x.name) === (m ? lc(m[1]) : n)) || null; };
GM.keys = A => A.kdsKeys || [];
GM.keyReady = (W, A) => GM.keys(A).some(k => k.effective <= nowMs(W));
/* groupes du compte ordinateur tels que le serveur les connaît : ceux de son dernier ticket s'ils ont été figés, sinon l'annuaire */
GM.computerToken = function (W, d) {
  const live = AD.token(W, d.win.domain, d.name + '$', { computer: true }); if (!d._rt.compGroups) return live;
  return new Set(d._rt.compGroups);
};
GM.refreshTicket = (W, d) => { if (d._rt.compGroups) d._rt.compGroups = [...AD.token(W, d.win.domain, d.name + '$', { computer: true })]; };
/* le serveur peut-il récupérer le mot de passe du gMSA ? code : dc | absent | kds | denied */
GM.canRetrieve = function (W, d, name) {
  const dc = AD.locateDC(W, d.id, d.win.domain); if (!dc.ok && !d.win.ad) return { ok: false, code: 'dc' };
  const A = d.win.ad || dc.dev.win.ad; const a = GM.find(A, name); if (!a) return { ok: false, code: 'absent' };
  if (!GM.keyReady(W, A)) return { ok: false, code: 'kds', acc: a };
  const tok = GM.computerToken(W, d);
  return (a.principals || []).some(p => tok.has(lc(AD.pid(A, p)))) ? { ok: true, acc: a } : { ok: false, code: 'denied', acc: a };
};
GM.principalOf = (A, nm) => { nm = String(nm || ''); const c = /\$$/.test(nm) ? AD.compOf(A, nm.slice(0, -1)) : null; if (c) return { kind: 'computer', name: c.name + '$', dn: 'CN=' + c.name + ',' + c.ou, obj: c }; const m = /\$$/.test(nm) ? GM.find(A, nm) : null; return m ? { kind: 'gmsa', name: m.name + '$', dn: 'CN=' + m.name + ',' + GM.CONTAINER(A), obj: m } : null; };

/* ================================================================== jeton d'un compte sur un serveur (groupes locaux compris) */
TK.BACKUP_OPS = 'Opérateurs de sauvegarde';
TK.localGroup = (d, n) => { const G = d.win.localGroups || {}; const k = Object.keys(G).find(x => lc(x) === lc(n)); return k ? G[k] : []; };
TK.accountToken = function (W, d, user) {
  const nm = String(user).replace(/^[^\\]*\\/, ''); const dcDev = AD.byDomain(W, d.win.domain); const A = dcDev && dcDev.win.ad;
  const tok = A ? AD.token(W, d.win.domain, nm, /\$$/.test(nm) ? { computer: true } : {}) : new Set(['tout le monde']);
  tok.add('builtin\\utilisateurs');                                            // le groupe local Utilisateurs contient les Utilisateurs authentifiés
  if (A && PR.isAdmin(A, tok)) tok.add('builtin\\administrateurs');
  ['Administrateurs', TK.BACKUP_OPS, 'Utilisateurs'].forEach(n => { if (TK.localGroup(d, n).some(m => tok.has(lc(m)))) tok.add('builtin\\' + lc(n)); });
  return tok;
};
const ntfsBits = (d, p, tok) => (d.win.ntfs && AD.ntfsFolder(d, p) ? AD.ntfsEffective(d, p, tok).rights : 7);

/* ------------------------------------------------------------------ lecture du script de sauvegarde */
/* Sous-ensemble de PowerShell reconnu : affectations de chaînes, Get-Date -Format, New-Item d'un dossier, robocopy, $LASTEXITCODE, if … exit, exit.
   Une ligne hors de ce sous-ensemble n'est pas devinée : { ok:false, line } et la console le dit. */
TK.dateFmt = (dt, f) => f.replace(/yyyy/g, dt.getUTCFullYear()).replace(/MM/g, U.pad2(dt.getUTCMonth() + 1)).replace(/dd/g, U.pad2(dt.getUTCDate())).replace(/HH/g, U.pad2(dt.getUTCHours())).replace(/mm/g, U.pad2(dt.getUTCMinutes())).replace(/ss/g, U.pad2(dt.getUTCSeconds()));
function words(s) { const out = []; let cur = '', q = null, has = false; for (const c of s) { if (q) { if (c === q) q = null; else cur += c; continue; } if (c === '"' || c === "'") { q = c; has = true; continue; } if (/\s/.test(c)) { if (cur || has) out.push(cur); cur = ''; has = false; continue; } cur += c; } if (cur || has) out.push(cur); return out; }
TK.parse = function (text, dt) {
  const vars = {}; const ops = []; const src = String(text || '').replace(/`\r?\n/g, ' ').split(/\r?\n/);
  const sub = s => s.replace(/\$\(\s*Get-Date\s+-Format\s+["']?([^"')]+)["']?\s*\)/gi, (m, f) => TK.dateFmt(dt, f.trim())).replace(/\$\{?([A-Za-z_]\w*)\}?/g, (m, v) => (vars[lc(v)] !== undefined ? vars[lc(v)] : m));
  for (let i = 0; i < src.length; i++) {
    const ln = src[i].replace(/(^|\s)#.*$/, '').trim(); if (!ln) continue; let m;
    if ((m = /^\$(\w+)\s*=\s*\$LASTEXITCODE$/i.exec(ln))) { vars[lc(m[1])] = '%RC%'; continue; }
    if ((m = /^\$(\w+)\s*=\s*Get-Date\s+-Format\s+["']?([^"']+)["']?$/i.exec(ln))) { vars[lc(m[1])] = TK.dateFmt(dt, m[2].trim()); continue; }
    if ((m = /^\$(\w+)\s*=\s*(["'])(.*)\2$/.exec(ln))) { vars[lc(m[1])] = m[2] === '"' ? sub(m[3]) : m[3]; continue; }
    if ((m = /^(?:New-Item|ni|mkdir)\b(.*)$/i.exec(ln))) { const w = words(sub(m[1].replace(/\|\s*Out-Null\s*$/i, ''))); let p = null; for (let k = 0; k < w.length; k++) { if (/^-(ItemType|Type)$/i.test(w[k])) k++; else if (/^-Path$/i.test(w[k])) p = w[++k]; else if (!/^-/.test(w[k]) && !p) p = w[k]; } if (!p) return { ok: false, line: i + 1, text: ln }; ops.push({ op: 'mkdir', path: p }); continue; }
    if ((m = /^(?:&\s*)?robocopy(?:\.exe)?\s+(.*)$/i.exec(ln))) { ops.push({ op: 'robocopy', args: words(sub(m[1].replace(/\|\s*Out-Null\s*$/i, ''))) }); continue; }
    if ((m = /^if\s*\(\s*(\$\w+)\s+-(ge|gt|lt|le|eq|ne)\s+(\d+)\s*\)\s*\{\s*exit\s+(\$?\w+)\s*\}(?:\s*else\s*\{\s*exit\s+(\$?\w+)\s*\})?$/i.exec(ln))) { const v = x => (/^\$LASTEXITCODE$/i.test(x) || vars[lc(x.slice(1))] === '%RC%' ? 'rc' : /^\d+$/.test(x) ? +x : null); const a = v(m[1]), t = v(m[4]), e = m[5] ? v(m[5]) : undefined; if (a !== 'rc' || t === null || e === null) return { ok: false, line: i + 1, text: ln }; ops.push({ op: 'ifexit', cmp: lc(m[2]), n: +m[3], then: t, els: e }); continue; }
    if ((m = /^exit(?:\s+(\$?\w+))?$/i.exec(ln))) { const x = m[1]; const v = !x ? 0 : /^\$LASTEXITCODE$/i.test(x) || (x[0] === '$' && vars[lc(x.slice(1))] === '%RC%') ? 'rc' : /^\d+$/.test(x) ? +x : null; if (v === null) return { ok: false, line: i + 1, text: ln }; ops.push({ op: 'exit', v }); continue; }
    return { ok: false, line: i + 1, text: ln };
  }
  return { ok: true, ops };
};

/* ------------------------------------------------------------------ robocopy */
/* Codes de retour (documentation Microsoft) : 1 copié, 2 fichiers en trop, 4 discordance, 8 échec de copie, 16 erreur grave ; ils s'additionnent. */
U.av('wtask-robocopy', 'robocopy dans la tâche de sauvegarde : codes de retour de la documentation Microsoft (1, 2, 4, 8, 16, cumulables). Le code 16 pour une source, une destination ou un journal inaccessible et pour /B sans les privilèges de sauvegarde, et l’échec 8 quand /MIR veut supprimer son propre journal ouvert, sont déduits du comportement documenté et de l’incident du TP . Journal : « Nouveau fichier <taille> <nom> » et l’en-tête « Total Copié IgnoréDiscordance » relevés sur capture ; le reste de la mise en page est reconstitué, et les lignes Octets, Heures et Débit ne sont pas reproduites.');
const dirOf = p => p.slice(0, p.lastIndexOf('\\')); const base = p => p.slice(p.lastIndexOf('\\') + 1); const norm = p => String(p).replace(/\//g, '\\').replace(/\\+$/, '');
const inside = (root, p) => lc(p) === lc(root) || lc(p).indexOf(lc(root) + '\\') === 0;
/* date et taille des fichiers et dossiers écrits par une tâche : l'Explorateur, dir et Get-ChildItem les lisent dans l'arborescence */
const stamp = (d, p, at, size) => { d._rt.fileMeta = d._rt.fileMeta || {}; d._rt.fileMeta[lc(p)] = Object.assign({}, at ? { t: at.getTime() } : {}, size !== undefined ? { size } : {}); };
const sizeOf = (T, f) => { const n = T[lc(dirOf(f))]; const x = n && n.files.get(base(f)); return x ? x.size : 0; };
TK.known = /^\/(mir|l|e|s|purge|b|zb|z|np|ndl|nfl|njh|njs|tee|copyall|sec|r:\d+|w:\d+|mt(:\d+)?|copy:[datsou]+|dcopy:[dat]+|unilog\+?:.+|log\+?:.+|fft|xj|xo)$/i;
/* arborescence : dossiers et fichiers réellement présents sous un chemin */
function walk(W, d, root) {
  const T = SIM.emu.win.getTree(W, d); const node = T[lc(root)]; if (!node) return null; const dirs = [], files = [];
  const rec = (n) => { dirs.push(n.name); [...n.files.keys()].forEach(f => files.push(n.name + '\\' + f)); [...n.dirs].forEach(x => { const c = T[lc(n.name + '\\' + x)]; if (c) rec(c); }); };
  rec(node); return { dirs, files };
}
TK.robocopy = function (W, d, tok, args, dry, made, when) {
  const opt = args.filter(a => /^\//.test(a)); const pos = args.filter(a => !/^\//.test(a)); const xi = args.findIndex(a => /^\/xf$/i.test(a)); let xf = [];
  const bad = opt.find(o => !TK.known.test(o) && !/^\/xf$/i.test(o)); if (bad) return { unsupported: bad };
  if (xi >= 0) { for (let k = xi + 1; k < args.length && !/^\//.test(args[k]); k++) xf.push(lc(args[k])); }
  const p2 = pos.filter(x => !(xi >= 0 && args.indexOf(x) > xi && xf.indexOf(lc(x)) >= 0)); if (p2.length !== 2) return { unsupported: 'filtre de fichiers ou nombre d’arguments' };
  const src = norm(p2[0]), dst = norm(p2[1]); const has = re => opt.some(o => re.test(o));
  const mir = has(/^\/mir$/i), purge = mir || has(/^\/purge$/i), sub = mir || has(/^\/[es]$/i), bk = has(/^\/z?b$/i);
  const lo = opt.map(o => /^\/(?:uni)?log\+?:(.+)$/i.exec(o)).filter(Boolean)[0]; const log = lo ? norm(lo[1]) : null;
  const priv = tok.has('builtin\\administrateurs') || tok.has('builtin\\' + lc(TK.BACKUP_OPS));
  const R = { code: 0, src, dst, log, copied: [], failed: [], extras: [], why: null }; const T = SIM.emu.win.getTree(W, d);
  const grave = why => { R.code = 16; R.why = why; return R; };
  if (bk && !priv) return grave('privilege');
  const can = (p, bit) => (bk && priv) || !!(ntfsBits(d, p, tok) & bit);
  if (log && (!(T[lc(dirOf(log))] || (made || []).indexOf(lc(dirOf(log))) >= 0) || !(ntfsBits(d, dirOf(log), tok) & 2) && !(bk && priv && inside(dst, log)))) return grave('log');
  const S = walk(W, d, src); if (!S) return grave('source'); if (!can(src, 1)) return grave('sourcedenied');
  const parentOk = (() => { let p = dst; while (p.length > 2 && !T[lc(p)]) p = dirOf(p); return p.length === 2 ? !!T[lc(p)] && can(p, 2) : can(p, 2); })(); if (!parentOk) return grave('dest');
  const skip = f => xf.indexOf(lc(base(f))) >= 0;
  const okDir = p => can(p, 1); const files = S.files.filter(f => (sub || lc(dirOf(f)) === lc(src)) && !skip(f));
  if (sub) S.dirs.forEach(x => { if (!okDir(x)) R.failed.push(x); });
  files.forEach(f => { if (!okDir(dirOf(f))) return; const to = dst + f.slice(src.length); if (!d._rt.userFiles || d._rt.userFiles[to] === undefined) R.copied.push([f, to]); });
  const D = walk(W, d, dst); const want = new Set(files.map(f => lc(dst + f.slice(src.length))));
  if (D) D.files.forEach(f => { if (!want.has(lc(f)) && !skip(f) && !(log && lc(f) === lc(log))) R.extras.push(f); });
  if (log && inside(dst, log) && !skip(log)) { R.extras.push(log); if (purge) { R.failed.push(log); R.why = 'logmirror'; } }
  R.code = (R.copied.length ? 1 : 0) | (R.extras.length ? 2 : 0) | (R.failed.length ? 8 : 0);
  if (!R.why && R.failed.length) R.why = 'denied';
  R.total = files.length; R.dirs = sub ? S.dirs : S.dirs.slice(0, 1); R.newDirs = R.dirs.filter(x => !T[lc(dst + x.slice(src.length))]).length; const at = when || W.nowOf(d.id);
  if (!dry) {
    if (!log) R.text = TK.logText(R, opt, at, f => sizeOf(T, f));
    /* /L : liste seulement, rien n'est copié ni supprimé (le journal, lui, est écrit) */
    const lst = has(/^\/l$/i); d._rt.userFiles = d._rt.userFiles || {}; if (!lst) R.copied.forEach(([f, to]) => { d._rt.userFiles[to] = d._rt.userFiles[f] !== undefined ? d._rt.userFiles[f] : '[contenu du fichier ' + base(f) + ']'; stamp(d, to, null, sizeOf(T, f)); });
    if (purge && !lst) R.extras.forEach(f => { if (!log || lc(f) !== lc(log)) delete d._rt.userFiles[Object.keys(d._rt.userFiles).find(k => lc(k) === lc(f))]; });
    if (log) { d._rt.userFiles[log] = TK.logText(R, opt, at, f => sizeOf(T, f)); stamp(d, log, at); } if (!lst) R.dirs.forEach(x => { const to = dst + x.slice(src.length); if (!T[lc(to)]) stamp(d, to, at); });
    d._rt.userFilesVer = (d._rt.userFilesVer || 0) + 1;
  }
  return R;
};
TK.mkdir = (d, p, at) => { if (at) stamp(d, p, at); d.win.files = d.win.files || {}; if (!d.win.files[p]) d.win.files[p] = []; d._rt.userFilesVer = (d._rt.userFilesVer || 0) + 1; };
TK.logText = function (R, opt, at, size) {
  const E = SIM.emu; const bar = '-'.repeat(79); const has = re => opt.some(x => re.test(x)); const o = ['', bar, '   ROBOCOPY     ::     Copie de fichiers robuste pour Windows', bar, '', '  Début : ' + E.frLong(at), '   Source : ' + R.src + '\\', '     Dest : ' + R.dst + '\\', '', '    Fichiers : *.*', '',
    '  Options : *.* ' + (has(/^\/mir$/i) ? '/S /E /DCOPY:DA /COPY:DAT /PURGE ' : '') + opt.filter(x => !/^\/(uni)?log/i.test(x)).join(' '), '', bar, ''];
  const line = (tag, f) => '\t  ' + E.padR(tag, 18) + E.padL(String(size(f)), 14) + '\t' + base(f); const dst = x => R.dst + x.slice(R.src.length);
  R.dirs.forEach(x => { const c = R.copied.filter(y => lc(dirOf(y[0])) === lc(x)); o.push('\t' + E.padL(String(c.length), 28) + '\t' + x + '\\'); if (R.failed.indexOf(x) >= 0) o.push('ERREUR 5 (0x00000005) Accès au répertoire source ' + x + '\\', 'Accès refusé.');
    R.extras.filter(f => lc(dirOf(f)) === lc(dst(x))).forEach(f => { o.push(line('*Fichier SUPPL.', f)); if (f === R.log && R.failed.indexOf(f) >= 0) o.push('ERREUR 32 (0x00000020) Suppression du fichier SUPPL. ' + f, 'Le processus ne peut pas accéder au fichier car ce fichier est utilisé par un autre processus.'); });
    c.forEach(y => o.push(line('  Nouveau fichier', y[0]))); });
  const cell = v => E.padL(String(v), 10); const fd = R.failed.filter(f => R.dirs.indexOf(f) >= 0).length, ff = R.failed.length - fd;
  o.push('', bar, '', '               Total    Copié   IgnoréDiscordance     ÉCHEC    Extras', '   Rép. :' + [R.dirs.length, R.newDirs, R.dirs.length - R.newDirs - fd, 0, fd, 0].map(cell).join(''), 'Fichiers :' + [R.total, R.copied.length, R.total - R.copied.length, 0, ff, R.extras.length].map(cell).join(''), '', '  Fini : ' + E.frLong(at), ''); return o.join('\r\n');
};

/* ------------------------------------------------------------------ tâches planifiées */
U.av('wtask-results', 'Résultat de la dernière exécution d’une tâche (LastTaskResult) : 0 et le code de sortie du script sont certains ; 2147943726 (0x8007052E, nom d’utilisateur ou mot de passe incorrect) quand le serveur ne peut pas récupérer le mot de passe du gMSA, 4294770688 (0xFFFD0000) quand powershell.exe -File vise un fichier absent, et 267011 (tâche jamais exécutée) : à confirmer par capture.');
TK.list = d => d.win.tasks || [];
TK.find = (d, n) => TK.list(d).find(t => lc(t.name) === lc(String(n || '').replace(/^\\/, ''))) || null;
TK.NEVER = 267011; TK.BADLOGON = 2147943726; TK.NOFILE = 4294770688;
TK.scriptOf = t => { const m = /(?:^|\s)-File\s+(?:"([^"]+)"|(\S+))/i.exec(t.args || ''); return m ? (m[1] || m[2]) : null; };
TK.fileText = (d, p) => { const mem = d._rt.userFiles || {}; const k = Object.keys(mem).find(x => lc(x) === lc(p)); return k === undefined ? null : mem[k]; };
/* exécution : { code, good, robo } ; good = les données ont bien été sauvegardées. opts.dry : sans rien écrire (sondes) */
TK.exec = function (W, d, t, opts) {
  const dry = !!(opts && opts.dry); const user = t.user; const isG = /\$$/.test(user); let tok;
  if (isG) { const r = GM.canRetrieve(W, d, user.replace(/^[^\\]*\\/, '')); if (!r.ok) return { code: TK.BADLOGON, good: false, why: 'logon', retrieve: r.code }; }
  else { const dcDev = AD.byDomain(W, d.win.domain); const u = dcDev && AD.userOf(dcDev.win.ad, user.replace(/^[^\\]*\\/, '')); if (!u || u.enabled === false || (t.pwd !== undefined && t.pwd !== u.pwd)) return { code: TK.BADLOGON, good: false, why: 'logon' }; }
  tok = TK.accountToken(W, d, user);
  if (!/^(.*\\)?powershell(\.exe)?$/i.test(t.exe || '')) return { unsupported: 'programme « ' + t.exe + ' »' };
  const f = TK.scriptOf(t); if (!f) return { unsupported: 'arguments « ' + (t.args || '') + ' » (attendu : -File <script>)' };
  return TK.runScript(W, d, tok, f, dry, opts && opts.when);
};
/* script lu et interprété avec les droits du jeton donné (compte de la tâche, ou administrateur qui le lance à la main) */
TK.runScript = function (W, d, tok, f, dry, when) {
  const text = TK.fileText(d, f); if (text === null) return { code: TK.NOFILE, good: false, why: 'nofile' };
  if (!(ntfsBits(d, dirOf(f), tok) & 1)) return { code: TK.NOFILE, good: false, why: 'scriptdenied' };
  const P = TK.parse(text, when || W.nowOf(d.id)); if (!P.ok) return { unsupported: 'ligne ' + P.line + ' de ' + base(f) + ' : ' + P.text };
  const made = []; let rc = 0, robo = null, code = 0, done = false; const val = v => (v === 'rc' ? rc : v);
  for (const o of P.ops) {
    if (done) break;
    if (o.op === 'mkdir') { const p = norm(o.path); if (!SIM.emu.win.dirNode(W, d, p)) { if (dry) made.push(lc(p)); else if (ntfsBits(d, dirOf(p), tok) & 2) { TK.mkdir(d, p, when || W.nowOf(d.id)); (d._rt.madeDirs = d._rt.madeDirs || {})[p] = 1; } } }
    else if (o.op === 'robocopy') { const r = TK.robocopy(W, d, tok, o.args, dry, made, when); if (r.unsupported) return { unsupported: 'option robocopy « ' + r.unsupported + ' »' }; robo = r; rc = r.code; }
    else if (o.op === 'ifexit') { const c = { ge: rc >= o.n, gt: rc > o.n, lt: rc < o.n, le: rc <= o.n, eq: rc === o.n, ne: rc !== o.n }[o.cmp]; if (c) { code = val(o.then); done = true; } else if (o.els !== undefined) { code = val(o.els); done = true; } }
    else if (o.op === 'exit') { code = val(o.v); done = true; }
  }
  return { code, robo, good: !!robo && robo.code < 8 && inside('D:\\Partages', robo.src) && !inside(robo.src, robo.dst), tok };
};
/* empreinte de ce qui compte pour la preuve : une lecture du résultat ne vaut que si rien d'important n'a changé depuis l'exécution */
TK.sig = (W, d, t) => { const f = TK.scriptOf(t) || ''; const r = GM.canRetrieve(W, d, t.user.replace(/^[^\\]*\\/, '')); return U.hash8(JSON.stringify([t.user, t.exe, t.args, r.ok, [...TK.accountToken(W, d, t.user)].sort(), TK.fileText(d, f), d.win.ntfs && AD.ntfsFolder(d, f) ? d.win.ntfs[AD.ntfsFolder(d, f)] : null])); };
TK.run = function (W, d, t, when) {
  const r = TK.exec(W, d, t, { when }); if (r.unsupported) return r;
  t._last = { t: (when || W.nowOf(d.id)).getTime(), result: r.code, good: r.good, sig: TK.sig(W, d, t) }; W.touch('task'); return r;
};
/* le joueur lit le résultat de la dernière exécution : preuve si l'exécution a réussi et date de l'état actuel */
TK.proof = (W, d, t) => !!(t._last && t._last.result === 0 && t._last.good && t._last.sig && t._last.sig === TK.sig(W, d, t));
TK.nextRun = function (W, d, t) { const m = /^(\d{1,2}):(\d{2})/.exec((t.trigger && t.trigger.at) || ''); if (!m) return null; const n = W.nowOf(d.id); const x = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), +m[1], +m[2]); return x > n.getTime() ? x : x + DAY; };
GM.newKey = (W, hours) => { const t = nowMs(W); const h = k => U.hash8('kds' + t + hours + k); return { id: h('a') + '-' + h('b').slice(0, 4) + '-' + h('c').slice(0, 4) + '-' + h('d').slice(0, 4) + '-' + h('e') + h('f').slice(0, 4), created: t, effective: t + hours * 3600000 }; };
TK.tick = function (W, before) {
  for (const id of Object.keys(W.dev)) { const d = W.dev[id]; if (d.kind !== 'win' || !d.win.tasks) continue; const skew = (d.clockSkewMin || 0) * 60000; const t0 = W.clock.base + before * 1000 + skew, t1 = W.nowOf(id).getTime();
    d.win.tasks.forEach(t => { const m = /^(\d{1,2}):(\d{2})/.exec((t.trigger && t.trigger.at) || ''); if (!m || t.enabled === false) return; const a = new Date(t0); let x = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate(), +m[1], +m[2]); if (x <= t0) x += DAY; if (x <= t1) TK.run(W, d, t); }); }
};

})(typeof globalThis !== 'undefined' ? globalThis : window);
