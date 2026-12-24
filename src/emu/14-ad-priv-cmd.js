/* ============================================================================
   Commandes du chapitre 13 (moindre privilège) : runas, redircmp, dsacls.
   - runas /user:DOMAINE\compte <programme> : demande le mot de passe, vérifie le compte auprès du contrôleur, puis ouvre une
     nouvelle console (cmd ou PowerShell) qui agit avec les droits Active Directory de ce compte (s.runas). C'est ainsi que le
     cahier de tests prouve un droit délégué depuis PC-ADM, sans jamais tester avec le compte de l'administrateur.
   - redircmp <DN> : conteneur par défaut des ordinateurs joints (src/engine/36-ad-priv.js).
   - dsacls <DN> [/G principal:CC;computer] : seule la délégation « créer des objets ordinateur » est modélisée.
   Sorties reconstituées, sans capture : docs/A-VERIFIER.md (clés adpriv-*).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, AD = SIM.ad, PR = SIM.adPriv, E = SIM.emu; const L = E.L, W_ = E.win, C = W_.cmds;
const lc = s => String(s).toLowerCase();
const hasAdTools = d => !!(d.win && (d.win.ad || d.id === 'PC-ADM'));
const notFound = name => ({ out: [L('\'' + name + '\' n’est pas reconnu en tant que commande interne', 'e'), L('ou externe, un programme exécutable ou un fichier de commandes.', 'e'), L('')], ok: false });
const domA = s => { const d = s.d; if (d.win.ad) return d.win.ad; const dc = d.win.domain && AD.locateDC(s.W, d.id, d.win.domain); return dc && dc.ok ? dc.dev.win.ad : null; };
const unq = v => String(v || '').replace(/^"(.*)"$/, '$1');

/* ------------------------------------------------------------------ runas */
/* jeton d'une console ouverte par runas : celui du compte du domaine ; un compte LOCAL n'a aucun droit dans l'annuaire */
W_.runasToken = (W, ra, A) => (ra.local ? new Set(['tout le monde']) : AD.token(W, ra.domain || A.domain, ra.user, !ra.domain || lc(ra.domain) === lc(A.domain) ? { A } : {}));   /* { A } : la copie de l'annuaire du contrôleur interrogé (chapitre 12) */
U.av('adpriv-runas', 'runas : invite « Entrez le mot de passe de DOMAINE\\compte : », message « Tentative de lancement de … en tant qu’utilisateur « … »… », erreur « ERREUR DE RUNAS : impossible d’exécuter - … » suivie de « 1326 : Nom d’utilisateur ou mot de passe incorrect. », titre de la console ouverte « … (en tant qu’utilisateur DOMAINE\\compte) » : invite, message de lancement et titre relevés sur les captures du TP LAPS (Windows 10 et Server 2022 en français) ; textes d’erreur reconstitués.');
const RUNAS_USAGE = ['SYNTAXE DE RUNAS :', '', 'RUNAS /user:<nom_utilisateur> programme', '', '   /user       <nom_utilisateur> doit être sous la forme UTILISATEUR@DOMAINE ou DOMAINE\\UTILISATEUR', '   programme   ligne de commande pour EXE. Voir les exemples ci-dessous', '', 'Exemples :', '> runas /user:TOULOUSE\\y.mercier powershell', '> runas /user:y.mercier@toulouse.local cmd', ''];
/* codes d'erreur Win32 (winerror.h) ; textes français : ceux de l'écran de connexion */
const RUNAS_ERR = { nologon: 1311, hours: 1328, workstation: 1329, pwdexp: 1330, acctexp: 1793, locked: 1909 };
C.runas = (s, a, o) => {
  const d = s.d, W = s.W; const ua = a.find(x => /^\/user:/i.test(x)); const prog = unq(a.filter(x => !/^\//.test(x)).join(' ')).trim();
  if (!ua || !prog) { RUNAS_USAGE.forEach(l => o.l(l)); return { ok: false }; }
  let who = ua.slice(6).replace(/^"(.*)"$/, '$1'); let dom = null, sam = who;
  if (who.indexOf('\\') >= 0) { dom = who.split('\\')[0]; sam = who.split('\\')[1]; } else if (who.indexOf('@') >= 0) { sam = who.split('@')[0]; dom = who.split('@')[1]; }
  const app = /^(powershell)(\.exe)?$/i.test(prog) ? 'powershell' : /^(cmd)(\.exe)?$/i.test(prog) ? 'cmd' : null;
  if (!app) { o.e(U.av('adpriv-runas-prog', 'Le simulateur n’ouvre par runas qu’une invite de commandes (cmd) ou une console PowerShell (powershell).')); return { ok: false }; }
  const shown = (dom === '.' ? '.\\' : dom ? (dom.indexOf('.') >= 0 ? dom.split('.')[0].toUpperCase() : dom.toUpperCase()) + '\\' : '') + sam;
  /* compte local du poste : .\compte ou NOM-DU-POSTE\compte */
  const local = dom === '.' || (dom && lc(dom) === lc(d.name)) || (!dom && !d.win.domain);
  const fail = code => { const out = new E.Out(); out.e('ERREUR DE RUNAS : impossible d’exécuter - ' + prog); const n = RUNAS_ERR[code]; out.e(n ? n + ' : ' + AD.MSG[code] : code === 'disabled' ? U.av('runas-1331', '1331 : Cet utilisateur ne peut pas se connecter car ce compte est actuellement désactivé.') : '1326 : Nom d’utilisateur ou mot de passe incorrect.'); out.blank(); return { out: out.lines, ok: false }; };
  return { ok: true, ask: { prompt: 'Entrez le mot de passe de ' + shown + ' :', echo: false, cb: pw => {
    if (local) {
      const l = SIM.laps.localLogon(d, sam, pw); s.env.obs('locallogin:' + d.id + ':' + (l.user || sam), l.ok); if (!l.ok) return fail(l.code);
      const o3 = new E.Out(); o3.l('Tentative de lancement de ' + prog + ' en tant qu’utilisateur "' + d.name.toUpperCase() + '\\' + l.user + '" ...'); o3.blank();
      return { out: o3.lines, ok: true, launch: [{ app, arg: '', cmd: prog, as: l.user, runas: { user: l.user, domain: null, local: true } }] };
    }
    if (!d.win.domain || (dom && lc(dom) !== lc(d.win.domain) && lc(dom) !== lc(W_.netbios(W, d)))) return fail();
    const r = AD.logon(W, d.id, sam, pw); if (!r.ok) return fail(r.code);   /* vraie authentification : 4624 ou 4625 journalisé, échec compté pour le verrouillage */
    const out = new E.Out(); out.l('Tentative de lancement de ' + prog + ' en tant qu’utilisateur "' + W_.netbios(W, d) + '\\' + r.user + '" ...'); out.blank();
    return { out: out.lines, ok: true, launch: [{ app, arg: '', cmd: prog, as: r.user, runas: { user: r.user, domain: d.win.domain } }] };
  } } };
};

/* ------------------------------------------------------------------ redircmp */
U.av('adpriv-redircmp', 'redircmp : messages « La redirection a réussi. » et « Erreur, impossible de trouver le conteneur … » reconstitués (anglais : « Redirection was successful. ») ; présence de redircmp.exe sur PC-ADM (RSAT) non vérifiée.');
C.redircmp = (s, a, o) => {
  if (!hasAdTools(s.d)) return notFound('redircmp');
  const A = domA(s); if (!A) { o.e('Erreur, impossible de contacter un contrôleur de domaine.'); return { ok: false }; }
  const dn = unq(a.join(' ')).trim(); if (!dn) { o.l('Syntaxe : redircmp nom-unique-du-conteneur'); o.blank(); return { ok: false }; }
  const tok = s.runas ? W_.runasToken(s.W, s.runas, A) : W_.token(s.W, s.d);
  if ((s.runas || !s.d.win.ad) && !PR.isAdmin(A, tok)) { o.e('Erreur, accès refusé.'); return { ok: false }; }
  if (!PR.containerExists(A, dn)) { o.e('Erreur, impossible de trouver le conteneur ' + dn + '.'); o.blank(); return { ok: false }; }
  A.computersContainer = /^CN=Computers,/i.test(dn) ? undefined : (A.ous.find(x => lc(x.dn) === lc(dn)) || { dn }).dn; if (A.computersContainer === undefined) delete A.computersContainer;
  o.l('La redirection a réussi.'); o.blank(); s.changed(null, 'redircmp'); return { ok: true, mutated: true };
};

/* ------------------------------------------------------------------ dsacls */
U.av('adpriv-dsacls', 'dsacls : la sortie réelle liste TOUT le descripteur de sécurité (propriétaire, groupe, entrées héritées). Le simulateur n’affiche que l’en-tête, les droits délégués qu’il modélise (« Créer des objets ordinateur ») et « La commande s’est correctement déroulée ». Format et libellés à relever sur un contrôleur réel.');
const RIGHTS = { createComputer: 'CREATE CHILD <Ordinateur>' };
C.dsacls = (s, a, o) => {
  if (!hasAdTools(s.d)) return notFound('dsacls');
  const A = domA(s); if (!A) { o.e('Impossible de contacter un contrôleur de domaine.'); return { ok: false }; }
  const pos = a.filter(x => !/^\//.test(x)); const dn = unq(pos[0] || '');
  if (!dn) { o.l('Affiche ou modifie les autorisations (ACL) d’un objet de l’annuaire.'); o.blank(); o.l('DSACLS nom_objet [/G <groupe/utilisateur>:<autorisations> [...]]'); o.blank(); return { ok: false }; }
  if (!PR.containerExists(A, dn)) { o.e('Aucun objet de ce type sur le serveur.'); o.blank(); o.l('La commande n’a pas pu s’exécuter.'); o.blank(); return { ok: false }; }
  const gi = a.findIndex(x => /^\/g$/i.test(x));
  if (gi >= 0) {
    const tok = s.runas ? W_.runasToken(s.W, s.runas, A) : W_.token(s.W, s.d);
    if ((s.runas || !s.d.win.ad) && !PR.isAdmin(A, tok)) { o.e('Accès refusé.'); o.blank(); o.l('La commande n’a pas pu s’exécuter.'); o.blank(); return { ok: false }; }
    const spec = unq(a[gi + 1] || ''); const m = spec.match(/^(?:([^\\:]+)\\)?([^:]+):CC;computer$/i);
    if (!m) { o.e(U.av('adpriv-dsacls-spec', 'Le simulateur ne modélise que la délégation « créer des objets ordinateur » : /G DOMAINE\\groupe:CC;computer.')); return { ok: false }; }
    const who = m[2]; const gr = A.groups.find(x => lc(x.name) === lc(who)); const u = AD.userOf(A, who);
    if (!gr && !u) { o.e('Aucun mappage entre les noms de compte et les ID de sécurité n’a été effectué.'); o.blank(); o.l('La commande n’a pas pu s’exécuter.'); o.blank(); return { ok: false }; }
    const name = gr ? gr.name : u.sam; const ou = A.ous.find(x => lc(x.dn) === lc(dn)); const tdn = ou ? ou.dn : dn;
    A.aces = PR.aces(A).filter(x => !(lc(x.dn) === lc(tdn) && lc(x.who) === lc(name) && x.right === 'createComputer')).concat([{ dn: tdn, who: name, right: 'createComputer' }]);
    s.changed(null, 'dsacls');
  }
  o.l('Propriétaire : ' + A.netbios + '\\Admins du domaine'); o.l('Groupe : ' + A.netbios + '\\Admins du domaine'); o.blank();
  const mine = PR.aces(A).filter(x => lc(x.dn) === lc(dn) || lc(dn).endsWith(',' + lc(x.dn)));
  mine.forEach(x => { const inh = lc(x.dn) !== lc(dn); o.l((inh ? 'Accès autorisé hérité ' : 'Accès autorisé ') + A.netbios + '\\' + x.who + '        ' + RIGHTS[x.right]); });
  if (!mine.length) o.l(U.av('adpriv-dsacls-none', '(aucune délégation « créer des objets ordinateur » sur cet objet ; les autres entrées ne sont pas modélisées par le simulateur)'));
  o.blank(); o.l('La commande s’est correctement déroulée'); o.blank();
  return { ok: true, mutated: gi >= 0 };
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
