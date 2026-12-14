/* ============================================================================
   Commandes du moindre privilège : runas (console sous l'identité d'un compte d'administration), redircmp, dsacls.
   Moteur : src/engine/36-ad-priv.js. Les sorties sont calculées depuis l'état ; leurs libellés exacts sont à valider par capture (U.av).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, AD = SIM.ad; const E = SIM.emu; const W_ = E.win; const C = W_.cmds;
const lc = s => String(s == null ? '' : s).toLowerCase();
U.av('runas-format', 'runas : invite « Entrez le mot de passe de … : » et message « Tentative de démarrage de … en tant qu’utilisateur … » reconstitués de mémoire ; le vrai runas ouvre une NOUVELLE fenêtre, ici la console change d’identité jusqu’à « exit ».');
U.av('redircmp-format', 'redircmp : message de réussite « La redirection a réussi. » traduit de mémoire (« Redirection was successful. »), à valider par capture.');
U.av('dsacls-format', 'dsacls : liste simplifiée (seulement les délégations du jeu et la protection contre l’héritage), libellés reconstitués ; syntaxe des droits /G limitée à CC;computer (création d’ordinateurs), CA;Reset Password;user et WP;member;group.');
const unq = x => String(x || '').replace(/^"(.*)"$/, '$1');
const domOf = (W, d) => { const dom = d.win.ad ? d.win.ad.domain : d.win.domain; const dc = dom ? AD.byDomain(W, dom) : null; return dc ? dc.win.ad : null; };
const fullRights = (s, A) => { if (s.d.win.ad && !s.runas) return true; return AD.priv.isDomainAdmin(s.W, A, s.user); };

/* runas /user:DOMAINE\compte programme */
C.runas = (s, a, o, r) => {
  const W = s.W, d = s.d;
  const ua = a.find(x => /^\/user:/i.test(x)); const prog = unq(a.filter(x => !/^\//.test(x)).join(' ')).trim();
  if (!ua || !prog) { o.l('UTILISATION DE RUNAS :'); o.blank(); o.l('RUNAS [ [/noprofile | /profile] [/env] [/savecred | /netonly] ]'); o.l('        /user:<NomUtilisateur> programme'); o.blank(); o.l('   /user       <NomUtilisateur> doit être de la forme UTILISATEUR@DOMAINE ou DOMAINE\\UTILISATEUR'); o.l('   programme   ligne de commande pour EXE. Voir les exemples ci-dessous'); return; }
  const who = ua.slice(6); const m = who.match(/^([^\\@]+)\\(.+)$/) || who.match(/^(.+)@(.+)$/);
  const sam = m ? (who.indexOf('@') > 0 ? m[1] : m[2]) : who; const dname = m ? (who.indexOf('@') > 0 ? m[2] : m[1]) : null;
  const exe = lc(prog).replace(/\.exe$/, '');
  r.ask = { prompt: 'Entrez le mot de passe de ' + who + ' : ', echo: false, cb: pw => {
    const out = new E.Out();
    const res = d.win.domain || d.win.ad ? AD.logon(W, d.id, sam, pw) : { ok: false, code: 'badpwd' };
    if (dname && d.win.domain && lc(dname) !== lc(W_.netbios(W, d)) && lc(dname) !== lc(d.win.domain)) res.ok = false;
    if (!res.ok) { out.l('Tentative de démarrage de ' + prog + ' en tant qu’utilisateur « ' + who + ' »...'); out.l('ERREUR RUNAS : Impossible d’exécuter - ' + prog, 'e'); out.l(res.code === 'badpwd' ? '1326 : Le nom d’utilisateur ou le mot de passe est incorrect.' : '1327 : ' + (res.msg || 'Restriction de compte.'), 'e'); return { out: out.lines }; }
    if (['powershell', 'cmd', 'pwsh'].indexOf(exe) < 0) { out.l('Tentative de démarrage de ' + prog + ' en tant qu’utilisateur « ' + who + ' »...'); out.l('ERREUR RUNAS : Impossible d’exécuter - ' + prog, 'e'); out.l('2 : Le fichier spécifié est introuvable.', 'e'); return { out: out.lines }; }
    out.l('Tentative de démarrage de ' + prog + ' en tant qu’utilisateur « ' + who + ' »...');
    const sh = new E.WinShell(s.env, s.devId, { mode: exe === 'cmd' ? 'cmd' : 'ps', elevated: false, user: res.user || sam, cwd: 'C:\\Windows\\system32', runas: { domain: d.win.domain } });
    s.env.obs('runas:' + d.id + ':' + lc(sam), true);
    return { out: out.lines.concat(sh.banner ? sh.banner() : []), push: sh };
  } };
};

/* redircmp <DN de l'OU> : conteneur par défaut des nouveaux ordinateurs (contrôleur de domaine, administrateur) */
C.redircmp = (s, a, o, r) => {
  const W = s.W; const A = s.d.win.ad; if (!A) { o.l('« redircmp » n’est pas reconnu en tant que commande interne', 'e'); o.l('ou externe, un programme exécutable ou un fichier de commandes.', 'e'); r.ok = false; return; }
  const dn = unq(a.join(' ')).trim(); if (!dn) { o.l('Utilisation : redircmp container-dn'); return; }
  if (!s.elevated || !fullRights(s, A)) { o.l('Erreur, impossible de modifier l’attribut wellKnownObjects. Accès refusé.', 'e'); r.ok = false; return; }
  if (!A.ous.some(x => lc(x.dn) === lc(dn)) && lc(dn) !== lc(AD.priv.defaultComputers(A))) { o.l('Erreur, impossible de trouver l’objet « ' + dn + ' ».', 'e'); r.ok = false; return; }
  const real = A.ous.find(x => lc(x.dn) === lc(dn)); A.computersContainer = lc(dn) === lc(AD.priv.defaultComputers(A)) ? undefined : real.dn;
  s.env.touch('redircmp'); r.mutated = true; o.l('La redirection a réussi.');
};

/* dsacls <DN> [/G compte:droits] [/R compte] [/P:Y|N] [/I:T|S|P] */
const GRANTS = [[/^cc(dc)?;computer$/i, 'createComputer'], [/^ca;reset password;user$/i, 'resetPassword'], [/^wp;member;group$/i, 'groupMembers']];
C.dsacls = (s, a, o, r) => {
  const W = s.W; const A = domOf(W, s.d); if (!A || !(s.d.win.ad || s.d.id === 'PC-ADM')) { o.l('« dsacls » n’est pas reconnu en tant que commande interne', 'e'); o.l('ou externe, un programme exécutable ou un fichier de commandes.', 'e'); r.ok = false; return; }
  /* les jetons arrivent avec ou sans guillemets selon l'interpréteur : on regroupe tout ce qui suit un commutateur jusqu'au suivant */
  const toks = a.map(x => unq(x)).join(' ').split(/\s+(?=\/[a-z](?::|\s|$))/i); const args = [];
  toks.forEach(tk0 => { const tk = tk0.trim().replace(/"/g, ''); const m = tk.match(/^(\/[a-z])\s+(.*)$/i); if (m) { args.push(m[1]); args.push(m[2]); } else if (tk) args.push(tk); });
  const dn = args.find(x => !/^\//.test(x)); if (!dn) { o.l('Utilisation : dsacls [\\\\ordinateur\\]objet [/A] [/D {utilisateur | groupe}:autorisations [...]] [/G {utilisateur | groupe}:autorisations [...]] [/I:{T | S | P}] [/N] [/P:{Y | N}] [/R {utilisateur | groupe} [...]] [/S [/T]]'); return; }
  const ou = A.ous.find(x => lc(x.dn) === lc(dn)); const cn = (dn.match(/^CN=([^,]+),(.*)$/i) || []);
  const user = cn[1] ? A.users.find(u => lc(u.name) === lc(cn[1]) && lc(u.ou) === lc(cn[2])) : null;
  if (!ou && !user) { o.l('Échec de l’opération en raison d’une erreur d’annuaire : Il n’existe pas d’objet tel sur le serveur.', 'e'); r.ok = false; return; }
  const writes = args.filter(x => /^\/(g|r|p:)/i.test(x));
  if (writes.length) {
    if (!fullRights(s, A)) { o.l('Échec de l’opération : Accès refusé.', 'e'); r.ok = false; return; }
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (/^\/p:[yn]$/i.test(x)) { if (!user) { o.l('/P : objet non pris en charge par le simulateur (seulement un compte utilisateur).', 'e'); r.ok = false; return; } user.noInherit = /y$/i.test(x); }
      if (/^\/g$/i.test(x)) { const gr = args[++i] || ''; const k = gr.indexOf(':'); const who = gr.slice(0, k).replace(/^[^\\]+\\/, ''); const right = (GRANTS.find(([re]) => re.test(gr.slice(k + 1))) || [])[1];
        if (!ou || !right || !who) { o.l('Paramètre non valide : ' + gr, 'e'); r.ok = false; return; }
        if (!A.groups.some(g2 => lc(g2.name) === lc(who)) && !AD.userOf(A, who)) { o.l('Nom de compte non valide : ' + who, 'e'); r.ok = false; return; }
        A.acl = A.acl || []; if (!A.acl.some(e => lc(e.ou) === lc(ou.dn) && lc(e.who) === lc(who) && e.right === right)) A.acl.push({ ou: ou.dn, who, right }); }
      if (/^\/r$/i.test(x)) { const who = (args[++i] || '').replace(/^[^\\]+\\/, ''); if (ou) A.acl = (A.acl || []).filter(e => !(lc(e.ou) === lc(ou.dn) && lc(e.who) === lc(who))); }
    }
    s.env.touch('adacl'); r.mutated = true; o.l('La commande s’est terminée correctement.'); return;
  }
  const nbn = A.netbios.toUpperCase();
  o.l('Propriétaire : ' + nbn + '\\Admins du domaine'); o.l('Groupe : ' + nbn + '\\Admins du domaine'); o.blank();
  if (user && user.noInherit) { o.l('L’objet est protégé contre l’héritage des autorisations.'); o.blank(); }
  o.l('Liste des contrôles d’accès :');
  o.l(E.padR('Autoriser ' + nbn + '\\Admins du domaine', 50) + 'CONTRÔLE TOTAL');
  const label = { createComputer: 'ACCÈS SPÉCIAL pour computer\n' + ' '.repeat(50) + 'CRÉER UN ENFANT', resetPassword: 'Réinitialiser le mot de passe', groupMembers: 'ÉCRITURE DE PROPRIÉTÉ pour member', joinComputer: 'ACCÈS SPÉCIAL pour computer (jonction)', manageUsers: 'ACCÈS SPÉCIAL pour user' };
  const chain = ou ? AD.priv.chain(ou.dn) : user.noInherit ? [] : AD.priv.chain(user.ou);
  (A.acl || []).filter(e => chain.map(lc).indexOf(lc(e.ou)) >= 0).forEach(e => { const inh = !ou || lc(e.ou) !== lc(ou.dn); o.l(E.padR('Autoriser ' + nbn + '\\' + e.who, 50) + label[e.right] + (inh ? '   <hérité de ' + e.ou + '>' : '')); });
  o.blank(); o.l('La commande s’est terminée correctement.');
  s.env.obs('adcheck:' + s.d.id + ':acl', true);
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
