/* ============================================================================
   Commandes Linux du chapitre 17 (incidents de sécurité) : deluser, la version Debian de userdel (25-bash-builtin.js), et dpkg -S.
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

/* dpkg -S : de quel paquet vient ce fichier ? (seule option gérée ; les fichiers livrés par les paquets apt, dpkg et cron sont connus,
   et rien dans /home, /usr/local, /opt, /srv, /root ou /tmp n'appartient à un paquet) */
const OWNER = { '/etc/cron.daily/apt-compat': 'apt', '/etc/cron.daily/dpkg': 'dpkg', '/etc/crontab': 'cron' };
B.cmds.dpkg = (s, a, o, r) => {
  if (!a.length) { B.usage(o, 'dpkg'); return 2; } if (!/^(-S|--search)$/.test(a[0])) { o.l(B.note('dpkg ' + a[0]), 'w'); return 1; }
  if (a.length < 2) { o.l('dpkg-query: error: --search needs at least one file name pattern argument', 'e'); o.blank(); o.l('Use --help for help about querying packages.', 'e'); return 2; }
  let st = 0; a.slice(1).forEach(p => {
    const f = p.length > 1 ? p.replace(/\/$/, '') : p; if (OWNER[f]) { o.l(OWNER[f] + ': ' + f); return; }
    if (f[0] === '/' && !/^\/(home|usr\/local|opt|srv|root|tmp|etc\/cron\.[a-z]+\/)/.test(f) && LX.exists(s.d, f)) { o.l(B.note('dpkg -S ' + p), 'w'); st = 1; return; }
    o.l('dpkg-query: no path found matching pattern ' + p, 'e'); st = 1;
  }); return st;
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
