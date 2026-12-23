/* ============================================================================
   Chapitre 14 : étapes d'injection et sondes (LAPS, gMSA, tâche planifiée). Moteur : src/engine/37-laps-gmsa.js.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, AD = SIM.ad, LP = SIM.laps, GM = SIM.gmsa, TK = SIM.wtask;
const lc = s => String(s == null ? '' : s).toLowerCase();

/* ------------------------------------------------------------------ étapes d'injection */
const S = SIM.steps;
S.winfile = (W, s) => { const d = W.d(s.dev); d._rt.userFiles = d._rt.userFiles || {}; d._rt.userFiles[s.path] = s.content; d._rt.fileSeen = d._rt.fileSeen || {}; d._rt.fileSeen[lc(s.path)] = { text: s.content, t: W.clock.base - 86400000 * (s.days || 12) }; d._rt.userFilesVer = (d._rt.userFilesVer || 0) + 1; };
S.ntfsdir = (W, s) => { const d = W.d(s.dev); d.win.ntfs = d.win.ntfs || {}; d.win.files = d.win.files || {}; if (s.acl) d.win.ntfs[s.path] = { inherit: !!s.inherit, owner: 'BUILTIN\\Administrateurs', acl: U.clone(s.acl) }; if (!d.win.files[s.path]) d.win.files[s.path] = []; };
/* fige les groupes que le serveur connaît de lui-même (ticket en cours) ; without : groupe ajouté depuis, que le ticket ignore encore */
S.comptoken = (W, s) => { const d = W.d(s.dev); const A = AD.byDomain(W, d.win.domain).win.ad; d._rt.compGroups = [...AD.token(W, d.win.domain, d.name + '$', { computer: true })].filter(x => !s.without || x !== lc(AD.pid(A, s.without))); };
/* mot de passe LAPS sauvegardé il y a s.days jours, valable 30 jours ; le journal LAPS du poste recule d'autant */
S.lapsage = (W, s) => { const A = AD.byDomain(W, W.d(s.dev).win.domain).win.ad; const c = AD.compOf(A, s.dev); const at = W.now().getTime() - s.days * 86400000; if (!c.laps && !c.admPwd) return; if (c.laps) c.laps.updated = at; (c.laps || c.admPwd).expires = at + 30 * 86400000; W.logs(s.dev, 'evt:LAPS').forEach(e => { e.t = at; }); };
/* LAPS n'a jamais fonctionné sur ce poste : journal vierge */
S.lapsnever = (W, s) => { const L = (W.d(s.dev)._rt.logs || {}); delete L['evt:LAPS']; };
S.gpocomputer = (W, s) => { AD.applyGP(W, s.dev, null, { user: false }); };                       // actualisation de la partie ordinateur seule
S.laps = (W, s) => { LP.process(W, s.dev, { reset: !!s.reset }); };
/* night : exécution programmée de la veille au soir */
S.task = (W, s) => { const d = W.d(s.dev); const t = TK.find(d, s.name); let when;
  if (s.clean) { const in0 = p => lc(p).indexOf(lc(s.clean) + '\\') === 0; const f = d._rt.userFiles || {}; Object.keys(f).filter(in0).forEach(k => delete f[k]); Object.keys(d.win.files).filter(in0).forEach(k => delete d.win.files[k]); d.win.files[s.clean + '\\logs'] = []; d._rt.userFilesVer++; }
  if (s.night) { when = new Date(TK.nextRun(W, d, t) - 86400000); } TK.run(W, d, t, when); };
S.kds = (W, s) => { const A = AD.byDomain(W, s.domain || 'toulouse.local').win.ad; A.kdsKeys = (A.kdsKeys || []).concat([GM.newKey(W, s.hours || 0)]); };
const reboot0 = S.reboot;
S.reboot = (W, s) => { const d = W.d(s.dev); if (d.kind === 'win' && d.win.domain) GM.refreshTicket(W, d); if (reboot0) reboot0(W, s); };

/* ------------------------------------------------------------------ sondes */
const P = SIM.probes = SIM.probes || {};
const dom = (W, p) => { const dev = AD.byDomain(W, p.domain || 'toulouse.local'); return dev ? dev.win.ad : null; };
const no = why => ({ ok: false, why }), yes = why => ({ ok: true, why });
P.lapsschema = (W, p) => { const A = dom(W, p); return A && A.lapsSchema ? yes('schéma étendu') : no('attributs ms-LAPS absents du schéma'); };
/* groupe qui doit être vide (Administrateurs du schéma une fois le schéma étendu) */
P.groupempty = (W, p) => { const A = dom(W, p); const x = A && A.groups.find(y => lc(y.name) === lc(p.group)); return x && !(x.members || []).length ? yes('groupe vide') : no((x ? x.members.join(', ') : p.group) + ' : encore dans le groupe'); };
P.lapsself = (W, p) => (LP.selfOk(dom(W, p), p.dn) ? yes('les postes écrivent leur mot de passe') : no('aucun droit SELF sur ' + p.dn));
/* stratégie LAPS résultante d'un poste, lue dans l'annuaire (ce que gpupdate lui donnerait) */
P.lapspolicy = (W, p) => {
  const r = AD.rsop(W, p.host, null); const pol = r && LP.policyFrom(r.computer.settings); if (!pol || pol.source !== 'gpo') return no('aucune stratégie Windows LAPS pour ' + p.host);
  if (+pol.BackupDirectory !== 2) return no('répertoire de sauvegarde : ' + pol.BackupDirectory);
  if (p.minLen && +pol.PasswordLength < p.minLen) return no('longueur ' + pol.PasswordLength);
  if (p.minLen && +pol.PasswordComplexity !== 4) return no('complexité ' + pol.PasswordComplexity);
  if (p.maxAge && +pol.PasswordAgeDays > p.maxAge) return no('âge ' + pol.PasswordAgeDays);
  if (p.decryptor) { const q = LP.resolvePrincipal(dom(W, p), pol.ADPasswordEncryptionPrincipal); if (!+pol.ADPasswordEncryptionEnabled) return no('chiffrement désactivé'); if (!q.ok || lc(q.name) !== lc(p.decryptor)) return no('déchiffreur : ' + (pol.ADPasswordEncryptionPrincipal || 'Admins du domaine (défaut)')); }
  return yes('stratégie conforme');
};
/* p.user lit-il (et déchiffre-t-il) le mot de passe de p.host ? et ce mot de passe est-il bien celui du poste ? */
P.lapsread = (W, p) => {
  const A = dom(W, p); const c = AD.compOf(A, p.host); const u = AD.userOf(A, p.user); if (!c || !u) return no('compte ou poste absent');
  const r = LP.read(W, A, c, AD.token(W, A.domain, p.user)); if (!r) return no(p.user + ' ne lit rien pour ' + p.host);
  if (!r.pwd) return no(p.user + ' : ' + r.status); if (p.encrypted && r.kind !== 'EncryptedPassword') return no('mot de passe en clair dans l’annuaire (' + r.kind + ')');
  const d = W.d(p.host); const acc = (d.win.localUsers || []).find(x => lc(x.name) === lc(r.account || 'Administrateur')); if (!acc || acc.pwd !== r.pwd) return no('le mot de passe de l’annuaire n’est pas celui du poste');
  return yes('mot de passe lu par ' + p.user);
};
/* p.allow lisent et déchiffrent, p.deny n'obtiennent aucun mot de passe */
P.lapsaccess = (W, p) => { const A = dom(W, p); const c = AD.compOf(A, p.host); if (!c) return no('poste absent'); for (const u of p.allow) { const r = P.lapsread(W, { host: p.host, user: u, encrypted: true }); if (!r.ok) return r; } for (const u of p.deny || []) { const r = LP.read(W, A, c, AD.token(W, A.domain, u)); if (r && r.pwd) return no(u + ' lit aussi le mot de passe'); } return yes('lecture réservée à ' + p.allow.join(', ')); };
/* mot de passe Windows LAPS présent et non expiré */
P.lapsfresh = (W, p) => { const c = AD.compOf(dom(W, p), p.host); return !c || !c.laps ? no('aucun mot de passe Windows LAPS pour ' + p.host) : c.laps.expires > W.now().getTime() ? yes('mot de passe à jour') : no('mot de passe expiré, non renouvelé'); };
/* mot de passe récent chiffré pour le bon principal */
P.lapspwd = (W, p) => { const c = AD.compOf(dom(W, p), p.host); if (!c || !c.laps) return no('aucun mot de passe Windows LAPS pour ' + p.host); if (p.decryptor && lc(c.laps.decryptor || '') !== lc(p.decryptor)) return no('chiffré pour ' + (c.laps.decryptor || 'personne')); return yes('mot de passe sauvegardé'); };
P.localadmin = (W, p) => { const u = (W.d(p.host).win.localUsers || []).find(x => lc(x.name) === 'administrateur'); return u && u.enabled !== false ? yes('compte Administrateur actif') : no('compte Administrateur désactivé'); };
/* « Comptes : statut du compte Administrateur » activé par une GPO qui s'applique au poste */
P.adminstatus = (W, p) => { const r = AD.rsop(W, p.host, null); const s = r && r.computer.settings['sec.adminStatus']; return s && s.value === 'enabled' ? yes('activé par ' + s.gpo) : no('statut du compte Administrateur : ' + (s ? 'désactivé par ' + s.gpo : 'non défini')); };
P.kdskey = (W, p) => { const A = dom(W, p); return GM.keyReady(W, A) ? yes('clé racine KDS utilisable') : no(GM.keys(A).length ? 'clé KDS pas encore effective' : 'aucune clé racine KDS'); };
P.gmsa = (W, p) => { const A = dom(W, p); const a = GM.find(A, p.name); if (!a) return no('gMSA absent : ' + p.name); if (p.group) { const pr = (a.principals || []).map(lc); if (pr.length !== 1 || pr[0] !== lc(p.group)) return no('principaux autorisés : ' + ((a.principals || []).join(', ') || 'aucun')); const gr = A.groups.find(x => lc(x.name) === lc(p.group)); if (!gr || !(gr.members || []).some(m => lc(m) === lc(p.member))) return no(p.member + ' absent de ' + p.group); } return yes('gMSA conforme'); };
P.gmsatest = (W, p) => { const r = GM.canRetrieve(W, W.d(p.host), p.name); return r.ok ? yes('Test-ADServiceAccount : True') : no('mot de passe du gMSA non récupérable (' + r.code + ')'); };
/* moindre privilège du compte de service : ni Admins du domaine, ni administrateur local */
P.svcpriv = (W, p) => { const d = W.d(p.host); const tok = TK.accountToken(W, d, p.user); const A = dom(W, p);
  if (tok.has(lc(AD.pid(A, 'Admins du domaine')))) return no(p.user + ' est membre des Admins du domaine'); if (p.domainOnly) return yes('pas administrateur du domaine');
  if (tok.has('builtin\\administrateurs')) return no(p.user + ' est administrateur'); if (p.backup && !tok.has('builtin\\' + lc(TK.BACKUP_OPS))) return no(p.user + ' n’est pas opérateur de sauvegarde'); return yes('droits limités'); };
/* seuls Administrateurs et Système peuvent écrire dans le dossier ; p.reader doit pouvoir lire */
const ADM = /^(builtin\\administrateurs|nt authority\\système)$/;
P.acllocked = (W, p) => {
  const d = W.d(p.host); const F = AD.ntfsFolder(d, p.path); if (!F || lc(F) !== lc(p.path)) return no('aucune ACL propre sur ' + p.path); const fd = d.win.ntfs[F];
  if (fd.inherit) return no('le dossier hérite encore des droits du disque');
  const w = (fd.acl || []).find(a => a.type !== 'deny' && (AD.rightBits(a.rights) & 2) && !ADM.test(lc(a.who))); if (w) return no(w.who + ' peut modifier le script');
  if (p.only) { const o = (fd.acl || []).find(a => a.type !== 'deny' && !ADM.test(lc(a.who)) && lc(a.who) !== lc(p.reader)); if (o) return no(o.who + ' a encore un droit sur le dossier'); }
  if (p.reader && !(AD.ntfsEffective(d, p.path, TK.accountToken(W, d, p.reader)).rights & 1)) return no(p.reader + ' ne peut pas lire le script'); return yes('dossier protégé');
};
P.task = (W, p) => { const d = W.d(p.host); const t = TK.find(d, p.name); if (!t) return no('tâche absente : ' + p.name); if (p.user && lc(t.user) !== lc(p.user)) return no('exécutée par ' + t.user); if (p.at && (!t.trigger || t.trigger.at !== p.at)) return no('déclencheur : ' + (t.trigger ? t.trigger.at : 'aucun')); if (t.enabled === false) return no('tâche désactivée'); const r = TK.exec(W, d, t, { dry: true }); if (r.unsupported) return no('non géré : ' + r.unsupported); return r.code === 0 && r.good ? yes('la tâche se termine avec le résultat 0') : no('résultat ' + r.code + (r.good ? '' : ' (sauvegarde incomplète)')); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
