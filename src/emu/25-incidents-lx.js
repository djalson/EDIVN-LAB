/* ============================================================================
   Commandes Linux du chapitre 17 (incidents de sécurité) : passwd, userdel, deluser.
   Un mot de passe tapé dans une session interceptée est lu par l'intrus (SIM.sec.steal).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, LX = SIM.lx, X = SIM.sec, E = SIM.emu;
const L = E.L, B = E.lx;

/* ------------------------------------------------------------------ Linux : mots de passe et comptes */
U.av('passwd-text', 'passwd : invites et messages de Linux-PAM / shadow (« New password: », « Retype new password: », « passwd: password updated successfully ») ; refus d’un mot de passe trop court par un utilisateur ordinaire (« The password is too short. »). Texte à comparer à une capture sur Debian 13.');
U.av('deluser-text', 'deluser et userdel : messages de Debian (« Removing user `x\' ... », « userdel: user \'x\' does not exist ») ; la forme exacte sur Debian 13 (adduser 3.15x) est à comparer à une capture.');
B.cmds.passwd = (s, a, o, r) => {
  const d = s.d; const me = s.euser(); const who = a.filter(x => x[0] !== '-')[0] || me; const root = me === 'root'; const f = a.find(x => x[0] === '-');
  if (f) { o.l(U.av('passwd-unsupported', 'Option de passwd non gérée par le simulateur : ' + f + '. Usage géré : passwd [utilisateur]'), 'w'); return 2; }
  if (!LX.user(d, who)) { o.l('passwd: user \'' + who + '\' does not exist', 'e'); return 1; } if (!root && who !== me) { o.l('passwd: You may not view or modify password information for ' + who + '.', 'e'); return 1; }
  const fail = m => ({ out: [L(m, 'e'), L('passwd: Authentication token manipulation error', 'e'), L('passwd: password unchanged', 'e')], ok: false });
  const pw = t => { d.pwds = d.pwds || {}; d.pwds[who] = t; const m = s.from && X.mitm(s.W, s.from.dev, s.from.ip); if (m) X.steal(m, { lx: d.id, user: who, pwd: t }); LX.jlog(s.W, d, 'passwd', 'passwd', 'pam_unix(passwd:chauthtok): password changed for ' + who, 5); s.env.touch('pwd'); s.env.act({ kind: 'cmd', dev: s.devId, text: 'passwd ' + who, mutates: true, shell: 'bash' }); return { out: [L('passwd: password updated successfully')], mutated: true }; };
  const ask2 = t => ({ prompt: 'Retype new password: ', echo: false, cb: l => (l === t ? pw(t) : fail('Sorry, passwords do not match.')) });
  const ask1 = () => ({ prompt: 'New password: ', echo: false, cb: l => (!l ? fail('No password has been supplied.') : !root && l.length < 6 ? fail('The password is too short.') : { out: [], ask: ask2(l) }) });
  if (root) { r.ask = ask1(); return; } o.l('Changing password for ' + who + '.'); r.ask = { prompt: 'Current password: ', echo: false, cb: l => ((d.pwds || {})[who] === l ? { out: [], ask: ask1() } : { out: [L('passwd: Authentication token manipulation error', 'e'), L('passwd: password unchanged', 'e')], ok: false }) };
};
const delUser = (s, name, home) => { X.userDel(s.W, s.d, name); if (home) Object.keys(s.d.fs).filter(p => p === home || p.indexOf(home + '/') === 0).forEach(p => { delete s.d.fs[p]; }); s.env.touch('user'); };
B.sbin.userdel = (s, a, o, r) => { const n = a.filter(x => x[0] !== '-')[0]; if (!n) { o.l('Usage: userdel [options] LOGIN', 'e'); return 2; } const u = LX.user(s.d, n); if (!u) { o.l('userdel: user \'' + n + '\' does not exist', 'e'); return 6; } if (u.name === s.user) { o.l('userdel: user ' + n + ' is currently used by process 1201', 'e'); return 8; } delUser(s, n, a.some(x => /^-r|^--remove$/.test(x)) ? u.home : null); r.mutated = true; };
B.sbin.deluser = (s, a, o, r) => {
  const p = a.filter(x => x[0] !== '-'); if (!p.length) { o.l('deluser: Only one or two names allowed.', 'e'); return 1; } const u = LX.user(s.d, p[0]); if (!u) { o.l('deluser: The user `' + p[0] + '\' does not exist.', 'e'); return 2; }
  if (p.length === 2) return B.cmds.gpasswd(s, ['-d', p[0], p[1]], o, r);
  if (u.name === s.user) { o.l('userdel: user ' + u.name + ' is currently used by process 1201', 'e'); return 8; } if (a.indexOf('--remove-home') >= 0) o.l('Removing files ...'); o.l('Removing user `' + p[0] + '\' ...'); delUser(s, p[0], a.indexOf('--remove-home') >= 0 ? u.home : null); o.l('Done.'); r.mutated = true;
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
