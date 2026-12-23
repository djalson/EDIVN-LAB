/* ============================================================================
   Commande Linux du chapitre 17 (incidents de sécurité) : deluser, la version Debian de userdel (25-bash-builtin.js).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, LX = SIM.lx, E = SIM.emu, B = E.lx;
U.av('deluser-text', 'deluser (Debian 13) : « fatal: The user `x\' does not exist. » est relevé ; les lignes « info: Removing … » d’une suppression réussie sont reconstituées sur le même modèle.');
B.sbin.deluser = (s, a, o, r) => {
  const p = a.filter(x => x[0] !== '-'), opt = a.find(x => x[0] === '-' && x !== '--remove-home'); if (opt) { o.l(U.av('deluser-limits', 'Option de deluser non gérée par le simulateur : ') + opt + '. Usage géré : deluser [--remove-home] compte, deluser compte groupe.', 'w'); return 1; }
  if (s.euser() !== 'root') { o.l('fatal: Only root may remove a user or group from the system.', 'e'); return 1; } if (!p.length || p.length > 2) { o.l('fatal: Only one or two names allowed.', 'e'); return 1; }
  const u = LX.user(s.d, p[0]); if (!u) { o.l('fatal: The user `' + p[0] + '\' does not exist.', 'e'); return 2; } if (p.length === 2) return B.cmds.gpasswd(s, ['-d', p[0], p[1]], o, r);
  const home = a.indexOf('--remove-home') >= 0; const k = o.lines.length; const st = B.sbin.userdel(s, home ? ['-r', p[0]] : [p[0]], o, r); if (st) return st; o.lines.length = k;
  if (home) o.l('info: Removing files ...'); o.l('info: Removing user `' + p[0] + '\' ...'); return 0;
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
