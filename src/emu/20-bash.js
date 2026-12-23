/* ============================================================================
   Debian 13 — shell bash : analyse de ligne (tubes, redirections, && || ;, variables, globbing),
   commandes de fichiers / droits / texte / système lues et modifiées dans le VFS du monde (LX),
   éditeur (nano/vi) délégué à l'interface, sudo/su, historique, complétion.
   Les commandes réseau, systemd, démons, MariaDB, apt sont dans 21-bash-sys.js.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, LX = SIM.lx;
const E = SIM.emu; const L = E.L;
const B = E.lx = { cmds: {}, sbin: {} };
const C = B.cmds;
const lc = s => String(s).toLowerCase();

U.av('ls-format', 'Mise en forme de ls (colonnes, ls -l, dates « Oct 27 07:12 », total en blocs de 1 Kio) : approximation de coreutils 9.x.');
U.av('df-format', 'Sortie de df -h (noms de périphériques /dev/sda1, lignes udev/tmpfs et tailles de tmpfs) : valeurs plausibles d’une VM Debian 13, non issues d’une capture.');
U.av('uname-string', 'Chaîne complète de uname -a pour le noyau 6.12.x de Debian 13 (numéro de build et date) : à vérifier.');
U.av('ps-format', 'Sortie de ps aux (colonnes, processus noyau et systemd, tailles mémoire) : plausible, non issue d’une capture.');

/* octets UTF-8 d'un texte */
B.utf8 = s => { const out = []; for (const ch of String(s)) { const c = ch.codePointAt(0); if (c < 0x80) out.push(c); else if (c < 0x800) out.push(192 | c >> 6, 128 | c & 63); else if (c < 0x10000) out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63); else out.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63); } return out; };
const byteLen = B.byteLen = s => /^[\x00-\x7f]*$/.test(s) ? s.length : B.utf8(s).length;
const MON = E.EN_MONTHS, DAY = E.EN_DAYS;

/* ------------------------------------------------------------------ utilitaires */
B.hsize = function (n, si) {
  const base = 1024; const u = ['', 'K', 'M', 'G', 'T']; let i = 0; let v = n;
  if (v < base) return String(v);
  while (v >= base && i < 4) { v /= base; i++; }
  const r = v < 10 ? Math.ceil(v * 10) / 10 : Math.ceil(v);
  return (v < 10 ? r.toFixed(1) : String(r)) + u[i];   /* « 4.0K », « 1.5G », « 24K » : une décimale sous 10 */
};
B.nodeSize = n => n.t === 'd' ? 4096 : n.t === 'l' ? byteLen(n.target) : (n.sz ? Math.round(n.sz * 1048576) : byteLen(n.c || ''));
B.dateLs = function (W, ms) {
  const dt = new Date(ms || (W.clock.base - 30 * 86400000)); const now = W.now().getTime(); const old = (now - dt.getTime()) > 15778800000 || dt.getTime() > now + 3600000;
  const day = String(dt.getUTCDate()).padStart(2, ' ');
  return MON[dt.getUTCMonth()] + ' ' + day + ' ' + (old ? ' ' + dt.getUTCFullYear() : U.pad2(dt.getUTCHours()) + ':' + U.pad2(dt.getUTCMinutes()));
};
B.primaryGroup = (d, user) => { const u = LX.user(d, user); return u ? LX.groupName(d, u.gid) : user; };
B.padR = (s, n) => String(s).length >= n ? String(s) : String(s) + ' '.repeat(n - String(s).length);
B.padL = (s, n) => String(s).length >= n ? String(s) : ' '.repeat(n - String(s).length) + String(s);
B.sortKey = n => n.replace(/^\./, '').toLowerCase();
B.cmpName = (a, b) => { const x = B.sortKey(a), y = B.sortKey(b); return x < y ? -1 : x > y ? 1 : (a < b ? -1 : a > b ? 1 : 0); };

/* ------------------------------------------------------------------ session */
function LxShell(env, devId, opts) {
  E.Session.call(this, env, devId, opts);
  opts = opts || {}; const d = this.d;
  this.kind = 'bash'; this.user = opts.user || 'tech'; this.eff = null;
  this.vars = Object.create(null); this.status = 0; this.funcs = Object.create(null); this.args = []; this.script = null; this.inFunc = false; this.depth = 0; this.ro = new Set(); this.exported = new Set(); this.flags = {}; this.umask = 0o22; this.dirs = []; this.locals = null; this.userPath = false; this.aliases = this.user === 'root' || opts.emergency ? {} : { ls: 'ls --color=auto' };   /* seul alias actif du .bashrc fourni par Debian (/etc/skel) */ this.sudoUntil = -1; this.stack = []; this.remote = opts.remote || null; this.tty = opts.tty || 'pts/0';
  this.emergency = !!opts.emergency || !!d._rt.emergency;
  if (this.emergency) { this.user = 'root'; if (d._rt.rootRO === undefined) d._rt.rootRO = true; }
  const pw = LX.user(d, this.user); this.cwd = opts.cwd || (pw ? pw.home : '/');
  this.prevCwd = null; this.loginAt = this.W.now().getTime();
  this.cols = opts.cols || 80; this.toTty = true; this.login = opts.login !== undefined ? !!opts.login : !!(opts.remote || /^tty/.test(opts.tty || ''));   /* session ouverte par login ou ssh : bash s'annonce « -bash » */
}
LxShell.prototype = Object.create(E.Session.prototype);
LxShell.prototype.constructor = LxShell;
E.LxShell = LxShell;
E.openLxShell = (env, devId, opts) => new LxShell(env, devId, opts);

LxShell.prototype.euser = function () { return this.eff || this.user; };
LxShell.prototype.home = function () { const u = LX.user(this.d, this.euser()); return u ? u.home : '/'; };
LxShell.prototype.host = function () { return this.d.hostname || this.d.name; };
LxShell.prototype.prompt = function () {
  if (this.ask) return this.ask.prompt;
  const h = this.home(); const w = this.cwd === h ? '~' : (this.cwd.indexOf(h + '/') === 0 && h !== '/' ? '~' + this.cwd.slice(h.length) : this.cwd);
  return this.euser() + '@' + this.host() + ':' + w + (this.euser() === 'root' ? '# ' : '$ ');
};
LxShell.prototype.banner = function () {
  const d = this.d;
  if (this.emergency) return [L('You are in emergency mode. After logging in, type "journalctl -xb" to view'), L('system logs, "systemctl reboot" to reboot, "systemctl default" or "exit"'), L('to boot into default mode.')];
  const dt = this.W.now(); const last = 'Last login: ' + DAY[dt.getUTCDay()] + ' ' + MON[dt.getUTCMonth()] + ' ' + String(dt.getUTCDate()).padStart(2, ' ') + ' ' + E.frTime(new Date(dt.getTime() - 3 * 3600000)).slice(0, 8) + ' ' + dt.getUTCFullYear() + ' from 10.10.30.10';
  return [L('Linux ' + (d.hostname || d.name) + ' ' + d.kernel + ' #1 SMP PREEMPT_DYNAMIC Debian ' + d.kernel.replace('+deb13-amd64', '-1') + ' x86_64'), L(''), L('The programs included with the Debian GNU/Linux system are free software;'), L('the exact distribution terms for each program are described in the'), L('individual files in /usr/share/doc/*/copyright.'), L(''), L('Debian GNU/Linux comes with ABSOLUTELY NO WARRANTY, to the extent'), L('permitted by applicable law.'), L(this.remote ? last : last.replace(/ from .*$/, ' on tty1'))];
};
LxShell.prototype.envVar = function (name) {
  const v = this.vars; if (v[name] !== undefined) return v[name]; if (this.unset_ && this.unset_[name]) return undefined;
  switch (name) {
    case 'HOME': return this.home(); case 'USER': case 'LOGNAME': return this.euser(); case 'PWD': return this.cwd; case 'OLDPWD': return this.prevCwd === null ? undefined : this.prevCwd;
    case 'SHELL': return '/bin/bash'; case 'HOSTNAME': return this.host(); case 'LANG': return 'en_US.UTF-8'; case 'TERM': return 'xterm-256color';
    case 'PATH': return this.euser() === 'root' && !this.userPath ? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' : '/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games';
    case 'SHLVL': return '1'; case 'BASH_VERSION': return '5.2.37(1)-release'; case 'IFS': return ' \t\n'; case 'RANDOM': return String(parseInt(U.hash8('r' + this.W.clock.elapsed + ':' + (this.rnd = (this.rnd || 0) + 1)), 16) % 32768); case 'SECONDS': return String(Math.max(0, Math.round((this.W.now().getTime() - this.loginAt) / 1000))); case 'EUID': case 'UID': return String((LX.user(this.d, this.euser()) || {}).uid); case '?': return String(this.status);
  }
  return undefined;
};
LxShell.prototype.abs = function (p) { if (p === '~' ) return this.home(); if (p.indexOf('~/') === 0) p = this.home() + p.slice(1); return LX.norm(p, this.cwd); };

/* --- droits et écritures --- */
LxShell.prototype.can = function (path, mode) { return LX.access(this.d, this.euser(), path, mode); };
LxShell.prototype.mountPct = function (path) { const d = this.d; if (!d.disk) return 0; const k = LX.mountOf(d, path); return d.disk[k] ? d.disk[k].usePct : 0; };
/* Écrit un fichier en vérifiant droits, système de fichiers en lecture seule et espace. Retourne null ou un message d'erreur (sans le préfixe) */
LxShell.prototype.writeFile = function (path, content, append) {
  const d = this.d, W = this.W, eu = this.euser(); const abs = LX.resolve(d, LX.norm(path));
  if (d._rt.rootRO && abs.indexOf('/tmp') !== 0 && abs.indexOf('/run') !== 0 && abs.indexOf('/dev') !== 0) return 'Read-only file system';
  const n = d.fs[abs];
  if (n && n.t === 'd') return 'Is a directory';
  if (n) { const a = this.can(abs, 'w'); if (!a.ok) return a.kind === 'noent' ? 'No such file or directory' : 'Permission denied'; }
  else {
    const par = LX.dirname(abs); if (!LX.isDir(d, par)) return 'No such file or directory';
    const a = this.can(par, 'w'); if (!a.ok) return 'Permission denied'; if (eu !== 'root') { const px = this.can(par, 'x'); if (!px.ok) return 'Permission denied'; }
  }
  const text = append && n ? (n.c || '') + content : content;
  if (content.length && this.mountPct(abs) >= 100 && !(n && n.sz && !append && content.length < (n.sz * 1048576))) return 'No space left on device';
  if (n) { if (n.sz && !append) delete n.sz; LX.write(W, d, abs, text); }
  else LX.write(W, d, abs, text, { m: this.newMode(0o666), o: eu, g: B.primaryGroup(d, eu) });
  LX.recalcDisk(d); if (eu !== 'root') this.env.obs('write:' + d.id + ':' + eu + ':' + abs, true);   /* preuve d'un droit d'écriture : le compte a vraiment enregistré un fichier */
  return null;
};
LxShell.prototype.newMode = function (base) { return (base & ~this.umask).toString(8).padStart(4, '0'); };   /* droits d'un fichier créé : umask */
LxShell.prototype.readFile = function (path) {
  const d = this.d; const abs = LX.resolve(d, LX.norm(path)); const n = d.fs[abs];
  const a = this.can(abs, 'r');
  if (!n && abs !== '/') return { err: 'No such file or directory' };
  if (!a.ok) return { err: a.kind === 'noent' ? 'No such file or directory' : 'Permission denied' };
  if (n && n.t === 'd') return { err: 'Is a directory' };
  return { text: n.c || '', node: n, abs };
};
LxShell.prototype.mut = function (r, why) { LX.recalcDisk(this.d); this.env.touch(why || 'fs'); if (r) r.mutated = true; };

/* --- globbing --- */
LxShell.prototype.glob = function (pat) {
  const d = this.d; const abs = pat[0] === '/'; const segs = pat.split('/').filter(x => x !== '');
  let cur = [abs ? '/' : this.cwd]; let prefixes = [abs ? '/' : ''];
  segs.forEach((sg, idx) => {
    const next = [], np = [];
    cur.forEach((base, bi) => {
      if (!/[*?\[]/.test(sg)) { const p = LX.norm(sg, base); if (LX.exists(d, p)) { next.push(p); np.push(prefixes[bi] + sg + (idx < segs.length - 1 ? '/' : '')); } return; }
      const re = U.globToRe(sg); LX.list(d, base).forEach(nm => { if (nm[0] === '.' && sg[0] !== '.') return; if (re.test(nm)) { const p = LX.norm(nm, base); if (idx < segs.length - 1 && !LX.isDir(d, p)) return; next.push(p); np.push(prefixes[bi] + nm + (idx < segs.length - 1 ? '/' : '')); } });
    });
    cur = next; prefixes = np;
  });
  return prefixes.map(p => p.replace(/\/$/, '') || '/').sort(B.cmpName);
};

/* ------------------------------------------------------------------ exécution
   Analyse et développements : 19-bash-lang.js. L'interpréteur est un générateur : quand une commande pose une question (sudo, apt, ufw…),
   il s'arrête, l'interface affiche l'invite, et la suite de la ligne (tube, « && », redirection, boucle) reprend avec la réponse. */
const KEEP = ['push', 'pop', 'clear', 'launch', 'stream', 'pager', 'exit', 'edit'];
const HANDS_OVER = r => !!(r.push || r.exit || r.stream || r.edit || r.pager);   /* la fenêtre passe à autre chose : la fin de la ligne n'est pas jouée */
const LINE_FILTERS = { grep: 1, egrep: 1, fgrep: 1, sed: 1, awk: 1, cut: 1, tr: 1, tee: 1, cat: 1 };
const LOOP_MAX = 200;
/* lignes sans retour à la ligne final (echo -n, printf, fichier non terminé) : la suivante s'écrit à leur suite */
const glue = B.glue = rows => { if (!rows.some(x => x.j)) return rows; const out = []; rows.forEach(x => { const p = out[out.length - 1]; if (p && p.j && p.k === x.k) out[out.length - 1] = Object.assign({}, p, { t: p.t + x.t, j: x.j }); else out.push(x); }); return out; };
const toFeed = rows => { const l = glue(rows.filter(x => x.k !== 'e' && x.k !== 'w')); const f = l.map(x => x.t); if (l.length && l[l.length - 1].j) f.noeol = true; return f; };
LxShell.prototype.subst = function (sub) { const o = this.runLine(sub, { capture: true }); this.subErr = (this.subErr || []).concat(o.out.filter(x => x.k === 'e' || x.k === 'w')); if (o.mutated) this.subMut = true; this.substStatus = this.status; return o.text.replace(/\n+$/, ''); };
LxShell.prototype.run = function (line) { return this.runLine(line, { top: true }); };
LxShell.prototype.expCtx = function () {
  return { get: n => this.envVar(n), nounset: this.flags.u, set: (n, v) => { this.vars[n] = v; }, home: this.home(), args: this.args, subst: s => this.subst(s),
    special: c => /^[1-9]$/.test(c) ? this.args[+c - 1] : c === '#' ? String(this.args.length) : c === '@' || c === '*' ? this.args.join(' ') : c === '?' ? String(this.status) : c === '$' ? '1234' : c === '0' ? this.script || (this.login ? '-bash' : 'bash') : c === '-' ? 'himBHs' : undefined };
};
/* mots bruts → arguments : accolades, développements, noms de fichiers */
LxShell.prototype.words = function (raws) {
  const out = []; const cx = this.expCtx();
  raws.forEach(raw => E.sh.braces(raw).forEach(b => E.sh.expand(b, cx).forEach(f => { if (f.glob) { const m = this.glob(f.s); if (m.length) { m.forEach(x => out.push(x)); return; } } out.push(E.sh.show(f.s)); })));
  return out;
};
LxShell.prototype.word1 = function (raw) { return E.sh.show(E.sh.expand(raw, this.expCtx(), { one: true }).map(x => x.s).join('')); };
const notShell = what => U.av('lx-shell-syntax', 'Syntaxe réelle de bash non gérée par le simulateur') + ' : ' + what + '.';
LxShell.prototype.runLine = function (line, opts) {
  opts = opts || {}; const io = { res: { out: [], mutated: false } };
  const fail = (t, k, st) => { this.status = st; io.res.out.push(L(t, k)); return this.finish(io, opts); };
  if (B.isShellSyntax(line)) return fail(notShell('rappel d’historique « ! » (utilise la flèche du haut)'), 'w', 1);
  const ast = E.sh.parse(line);
  if (ast.incomplete) {   /* guillemet ouvert, tube ou « && » en fin de ligne, « do » sans « done »… : bash affiche « > » et attend la suite */
    if (opts.top) return { out: [], mutated: false, ask: { prompt: '> ', echo: true, cb: l => { const x = this.runLine(line + '\n' + l, opts); if (!x.ask || x.ask.prompt !== '> ') { this.history[this.history.length - 1] = line + ' ' + l; this.env.act({ kind: 'cmd', dev: this.devId, text: (line + '\n' + l).trim(), mutates: !!x.mutated, shell: this.kind, danger: x.danger, impact: x.impact }); } else this.history[this.history.length - 1] = line + ' ' + l; return x; } } };
    return fail('bash: syntax error: unexpected end of file', 'e', 2);
  }
  if (ast.unsupported) return fail(notShell(ast.unsupported), 'w', 1);
  if (ast.error) return fail('bash: ' + ast.error, 'e', 2);
  return this.drive(this.list(ast.list, io, opts, null), io, opts);
};
/* fait avancer le générateur ; une question posée par une commande devient celle de la ligne entière */
LxShell.prototype.drive = function (gen, io, opts, val) {
  const s = gen.next(val);
  if (s.done) return this.finish(io, opts);
  if (opts.capture) return this.drive(gen, io, opts, { out: [], ok: false });
  const wrap = ask => Object.assign({}, ask, { cb: l => { const x = this.normalize(ask.cb(l)); if (x.ask) return Object.assign({}, x, { ask: wrap(x.ask) }); io.res = { out: [], mutated: false }; return this.drive(gen, io, opts, x); } });
  io.res.ask = wrap(s.value); return io.res;
};
/* erreurs et modifications d'un $( … ) : elles sortent avant celles de la commande */
LxShell.prototype.flushSub = function (io) { if (this.subErr && this.subErr.length) { io.res.out = io.res.out.concat(this.subErr); this.subErr = []; } if (this.subMut) { io.res.mutated = true; this.subMut = false; } };
LxShell.prototype.finish = function (io, opts) {
  const res = io.res; this.flushSub(io); res.out = glue(res.out); if (opts.capture) res.text = res.out.filter(x => x.k !== 'e' && x.k !== 'w').map(x => x.t).join('\n');
  if (this.login) res.out = res.out.map(x => x.k === 'e' && x.t.indexOf('bash: ') === 0 ? Object.assign({}, x, { t: '-' + x.t }) : x);   /* shell de connexion : $0 vaut « -bash » */
  res.ok = this.status === 0; return res;
};
LxShell.prototype.list = function* (nodes, io, opts, input) {
  for (const n of nodes) {
    if (n.sep === '&&' && this.status !== 0) continue; if (n.sep === '||' && this.status === 0) continue;
    const c = n.pipe.cmds[0], w = n.pipe.cmds.length === 1 && !c.kind ? c.words[0] : '';
    if (w === 'break' || w === 'continue') { if (!opts.loop) { io.res.out.push(L('bash: ' + w + ': only meaningful in a `for\', `while\', or `until\' loop', 'e')); this.status = 0; continue; } this.status = 0; return { brk: +(c.words[1] || 1), next: w === 'continue' }; }
    if ((w === 'exit' && (this.script || opts.sub || opts.capture)) || (w === 'return' && this.inFunc)) { const v = this.words(c.words.slice(1))[0]; if (v !== undefined) this.status = parseInt(v, 10) & 255; return { ret: w }; }
    const r = yield* this.pipeline(n.pipe, io, opts, input);
    if (r) return r;
    if (this.flags.e && this.status && !opts.cond && !n.pipe.not && !(nodes[nodes.indexOf(n) + 1] && /^(&&|\|\|)$/.test(nodes[nodes.indexOf(n) + 1].sep))) { if (this.script) return { ret: 'exit' }; io.res.exit = true; return 'leave'; }
  }
  return null;
};
/* une seule commande : ses lignes vont droit à l'écran ; un tube : les sorties d'erreur s'affichent, la sortie standard nourrit la suivante */
LxShell.prototype.pipeline = function* (pipe, io, opts, input) {
  let feed = input; const n = pipe.cmds.length; let leave = null, worst = 0;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1; const cmd = pipe.cmds[i];
    if (cmd.kind) {
      const sub = { res: { out: [], mutated: false } }; const direct = last && !cmd.redirs.length; const to = direct ? io : sub;
      leave = yield* this.compound(cmd, to, Object.assign({}, opts, { piped: opts.piped || !direct }), feed);
      if (!direct) { this.absorb(io, sub.res); let rows = sub.res.out; if (cmd.redirs.length) { const plan = this.redirect(cmd.redirs, io); if (plan) rows = this.route(rows, plan, io, sub.res); else rows = []; } if (last) rows.forEach(x => io.res.out.push(x)); else { rows.filter(x => x.k === 'e' || x.k === 'w').forEach(x => io.res.out.push(x)); feed = toFeed(rows); } }
      if (this.status) worst = this.status; if (leave) break; continue;
    }
    const r = yield* this.simple(cmd, feed, io, Object.assign({}, opts, { piped: opts.piped || !last }));
    this.absorb(io, r); this.status = r.status || 0; if (this.status) worst = this.status; if (r.leave) return r.leave;
    if (!last && r.pager) { r.pager.lines.forEach(x => r.out.push(typeof x === 'string' ? L(x) : x)); delete io.res.pager; r.pager = undefined; }   /* « less fichier | grep » : less copie son entrée */
    if (!last && r.stream && pipe.cmds.slice(i + 1).every(c => !c.kind && !c.redirs.length && LINE_FILTERS[c.words[0]])) { io.res.stream = this.pipeStream(r.stream, pipe.cmds.slice(i + 1), opts); feed = toFeed(r.out); r.out.filter(x => x.k === 'e').forEach(x => io.res.out.push(x)); this.filterRows(pipe.cmds.slice(i + 1), feed, opts).forEach(x => io.res.out.push(x)); return 'leave'; }
    if (last || HANDS_OVER(r)) { r.out.forEach(x => io.res.out.push(x)); if (HANDS_OVER(r)) return 'leave'; }
    else { r.out.filter(x => x.k === 'e' || x.k === 'w').forEach(x => io.res.out.push(x)); feed = toFeed(r.out); }
  }
  if (this.flags.pipefail) this.status = worst;
  if (pipe.not) this.status = this.status ? 0 : 1;
  return leave;
};
LxShell.prototype.absorb = function (io, r) {
  const to = io.res; if (to === r) return; if (r.mutated) to.mutated = true; if (r.impact && !to.impact) to.impact = r.impact; if (r.danger && !to.danger) to.danger = r.danger;   /* tags du barème (D-109) : le premier compte */
  KEEP.forEach(k => { if (r[k] !== undefined) to[k] = r[k]; });
};
/* « tail -f journal | grep motif » : chaque nouvelle ligne passe par les filtres */
LxShell.prototype.filterRows = function (cmds, lines, opts) { const io = { res: { out: [], mutated: false } }; if (lines.length) this.drive(this.pipeline({ not: false, cmds }, io, opts, lines), io, {}); return io.res.out; };
LxShell.prototype.pipeStream = function (st, cmds, opts) { const f = rows => this.filterRows(cmds, (rows || []).map(x => typeof x === 'string' ? x : x.t), opts); return Object.assign({}, st, { next: () => f(st.next()), stop: () => f(st.stop ? st.stop() : []) }); };
LxShell.prototype.compound = function* (c, io, opts, input) {
  const go = body => this.list(body, io, opts, input); let r = null;
  if (c.kind === 'func') { this.funcs[c.name] = c.body; this.status = 0; return null; }
  if (c.kind === 'group') return yield* go(c.body);
  if (c.kind === 'subshell') { const keep = { vars: Object.assign({}, this.vars), cwd: this.cwd, prev: this.prevCwd }; r = yield* this.list(c.body, io, Object.assign({}, opts, { sub: true, loop: false }), input); if (r && r.ret === 'exit') r = null; this.vars = keep.vars; this.cwd = keep.cwd; this.prevCwd = keep.prev; return r; }
  if (c.kind === 'arith') { this.status = this.calc(c.expr, io) ? 0 : 1; return null; }
  if (c.kind === 'cond') { this.status = this.testCond(c.words); return null; }
  if (c.kind === 'if') { const test = body => this.list(body, io, Object.assign({}, opts, { cond: true }), input); for (const a of c.arms) { r = yield* test(a.cond); if (r) return r; if (this.status === 0) return yield* go(a.body); } if (c.other) return yield* go(c.other); this.status = 0; return null; }
  if (c.kind === 'case') { const v = this.word1(c.word); const pat = p => E.sh.expand(p, this.expCtx(), { one: true }).map(x => x.s).join(''); const arm = c.arms.find(a => a.pats.some(p => E.sh.match(pat(p), v))); this.status = 0; return arm ? yield* go(arm.body) : null; }
  const inner = Object.assign({}, opts, { loop: true }); let n = 0; const tooMany = () => { io.res.out.push(L('Boucle arrêtée par le simulateur après ' + LOOP_MAX + ' tours (sur une vraie machine : Ctrl+C).', 'w')); this.status = 130; return 'loop'; };
  const step = function* (sh) { const x = yield* sh.list(c.body, io, inner, input); if (x && x.brk) { x.brk--; return x.brk > 0 ? x : x.next ? 'next' : 'out'; } return x; };
  if (c.kind === 'for') { const items = c.words ? this.words(c.words) : []; this.status = 0; for (const w of items) { if (++n > LOOP_MAX) return tooMany(); this.vars[c.name] = w; r = yield* step(this); if (r === 'out') break; if (r && r !== 'next') return r; } return null; }
  if (c.kind === 'cfor') { this.calc(c.init, io); while (c.cond.trim() === '' || this.calc(c.cond, io)) { if (++n > LOOP_MAX) return tooMany(); r = yield* step(this); if (r === 'out') break; if (r && r !== 'next') return r; this.calc(c.step, io); } return null; }
  let st = 0; const test = Object.assign({}, inner, { cond: true }); for (;;) { r = yield* this.list(c.cond, io, test, input); if (r) return r; if ((this.status === 0) !== (c.kind === 'while')) break; if (++n > LOOP_MAX) return tooMany(); r = yield* step(this); st = this.status; if (r === 'out') break; if (r && r !== 'next') return r; } this.status = st; return null;
};
/* calcul (( … )) : valeur ; une erreur s'affiche et vaut 0 */
LxShell.prototype.calc = function (src, io) {
  if (!src.trim()) return 0; const cx = this.expCtx();
  try { return E.sh.arith(this.word1('"' + src.replace(/"/g, '') + '"'), n => cx.get(n), (n, v) => cx.set(n, v)); } catch (x) { io.res.out.push(L('bash: ((: ' + src.trim() + (x.message === 'div0' ? ': division by 0' : ': syntax error in expression'), 'e')); return 0; }
};
/* [[ … ]] : pas de découpage des mots ; à droite de == et !=, un motif */
LxShell.prototype.testCond = function (words) {
  let p = 0; const v = raw => this.word1(raw); const self = this;
  const or = () => { let a = and(); while (words[p] === '||') { p++; const b = and(); a = a || b; } return a; }; const and = () => { let a = not(); while (words[p] === '&&') { p++; const b = not(); a = a && b; } return a; };
  const not = () => { if (words[p] === '!') { p++; return !not(); } if (words[p] === '(') { p++; const a = or(); p++; return a; } return prim(); };
  const prim = () => {
    const a = words[p++]; if (/^-[a-zA-Z]$/.test(a) && words[p] !== undefined && !/^(==|=|!=|&&|\|\|)$/.test(words[p])) return C.test(self, [a, v(words[p++])], new E.Out(), {}) === 0;
    const op = words[p]; if (/^(==|=|!=)$/.test(op || '')) { p++; const pat = E.sh.expand(words[p++], self.expCtx(), { one: true }).map(x => x.s).join(''); return E.sh.match(pat, v(a)) === (op !== '!='); }
    if (op === '=~') { p++; try { return new RegExp(v(words[p++])).test(v(a)); } catch (e) { return false; } } if (op === '<' || op === '>') { p++; const b = v(words[p++]); return op === '<' ? v(a) < b : v(a) > b; }
    if (/^-(eq|ne|lt|gt|le|ge)$/.test(op || '')) { p++; return C.test(self, [v(a), op, v(words[p++])], new E.Out(), {}) === 0; } return v(a) !== ''; };
  return or() ? 0 : 1;
};
/* redirections, dans l'ordre d'écriture : « > f 2>&1 » n'est pas « 2>&1 > f ». null : ouverture refusée (la commande n'est pas lancée) */
LxShell.prototype.redirect = function (redirs, io) {
  const plan = { 1: 'out', 2: 'err', stdin: undefined, files: [] };
  for (const rd of redirs) {
    if (rd.op === 'dup') { if (rd.to === '-') plan[rd.fd] = 'null'; else plan[rd.fd] = plan[rd.to] || 'null'; continue; }
    if (rd.doc) { plan.stdin = rd.quoted ? rd.doc.slice() : rd.doc.length ? this.word1('"' + rd.doc.join('\n').replace(/"/g, '\\"') + '"').split('\n') : []; continue; }
    const target = this.words([rd.raw]); if (rd.op !== '<<<' && target.length !== 1) { io.res.out.push(L('bash: ' + rd.raw + ': ambiguous redirect', 'e')); this.status = 1; return null; } const t = target[0];
    if (rd.op === '<<<') { plan.stdin = this.word1(rd.raw).split('\n'); continue; }
    if (rd.op === '<') { if (t === '/dev/null') { plan.stdin = []; continue; } const rf = this.readFile(this.abs(t)); if (rf.err === 'Is a directory') { plan.stdin = []; plan.isDir = true; continue; } if (rf.err) { io.res.out.push(L('bash: ' + t + ': ' + rf.err, 'e')); this.status = 1; return null; } plan.stdin = rf.text === '' ? [] : rf.text.replace(/\n$/, '').split('\n'); continue; }
    let f = null;
    if (t === '/dev/null') f = 'null'; else if (/^\/dev\/(tty|stdout|stderr)$/.test(t)) f = t === '/dev/stderr' ? 'err' : 'out';
    else {
      f = { name: t, abs: this.abs(t), append: rd.op === '>>', rows: [] }; const special = /^\/(proc|sys|dev)\//.test(f.abs);
      if (!special) { const e = this.writeFile(f.abs, '', f.append); if (e) { io.res.out.push(L('bash: ' + t + ': ' + e, 'e')); this.status = 1; return null; } io.res.mutated = true; } plan.files.push(f);
    }
    if (rd.fd === 'both') { plan[1] = f; plan[2] = f; } else plan[rd.fd] = f;
  }
  return plan;
};
LxShell.prototype.route = function (rows, plan, io, r) {
  const left = [];
  rows.forEach(x => { const to = plan[x.k === 'e' ? 2 : 1]; if (x.k === 'w' && typeof to === 'object') { left.push(x); return; } if (to === 'null') return; if (to === 'out') left.push(x.k === 'e' ? Object.assign({}, x, { k: 'o' }) : x); else if (to === 'err') left.push(x.k === 'e' ? x : Object.assign({}, x, { k: 'e' })); else to.rows.push(x); });
  plan.files.forEach(f => { if (!f.rows.length) return; const e = this.writeFile(f.abs, (g1 => g1.map(x => x.t).join('\n') + (g1[g1.length - 1].j ? '' : '\n'))(glue(f.rows.map(x => ({ t: x.t, j: x.j })))), f.append); if (e) { left.push(L('bash: ' + f.name + ': ' + e, 'e')); r.status = 1; } else r.mutated = true; });
  if (plan.files.length) this.env.touch('fs');
  return left;
};
/* commande simple : développements, affectations, redirections, puis exécution */
LxShell.prototype.simple = function* (cmd, input, io, opts) {
  const none = st => ({ out: [], status: st });
  let argv, assign, plan;
  try {
    this.substStatus = 0; this.line = (cmd.line || 1); argv = cmd.argv || this.words(this.unalias(cmd.words)); assign = cmd.assign.map(a => [a[0], (a[2] ? this.envVar(a[0]) || '' : '') + this.word1(a[1])]);
    plan = cmd.redirs.length ? this.redirect(cmd.redirs, io) : null; if (cmd.redirs.length && !plan) return none(1);
  } catch (x) { if (x instanceof Error) throw x; io.res.out.push(L('bash: ' + x.error, 'e')); return none(1); }
  this.flushSub(io); const locked = assign.find(a => this.ro.has(a[0])); if (locked) { io.res.out.push(L('bash: ' + locked[0] + ': readonly variable', 'e')); return none(1); }
  if (this.flags.x) assign.map(a => a[0] + '=' + this.trace([a[1]])).concat(argv.length ? [this.trace(argv)] : []).forEach(t => io.res.out.push(L('+ ' + t, 'e')));
  if (!argv.length) { assign.forEach(a => { this.vars[a[0]] = a[1]; }); return none(this.substStatus || 0); }
  const sub = new E.Out(); const r = { out: sub.lines, status: 0, ok: true }; const saved = {}; const tty = this.toTty, outer = this.inDir;
  const tmp = this.tmpEnv; if (assign.length) this.tmpEnv = (tmp || []).concat(assign.map(a => a[0])); assign.forEach(a => { saved[a[0]] = this.vars[a[0]]; this.vars[a[0]] = a[1]; });
  this.toTty = !opts.piped && !opts.capture && !(plan && plan[1] !== 'out'); this.inDir = !!(plan && plan.isDir);
  const feed = plan && plan.stdin !== undefined ? plan.stdin : input; this.fromFile = !!(plan && plan.stdin !== undefined);
  if (this.funcs[argv[0]] && this.depth < 60) {
    const sio = { res: { out: r.out, mutated: false } }, keep = [this.args, this.inFunc, this.locals]; this.args = argv.slice(1); this.inFunc = true; this.locals = {}; this.depth++;
    const w = yield* this.compound(this.funcs[argv[0]], sio, Object.assign({}, opts, { loop: false }), feed); if (w && w.ret === 'exit') r.leave = w; this.depth--; Object.keys(this.locals).forEach(k => { if (this.locals[k] === undefined) delete this.vars[k]; else this.vars[k] = this.locals[k]; }); this.args = keep[0]; this.inFunc = keep[1]; this.locals = keep[2]; this.absorb(r, sio.res); r.mutated = r.mutated || sio.res.mutated; r.out = sio.res.out; r.status = this.status;
  } else { const w0 = this.outAbs; this.outAbs = plan && plan[1] && plan[1].abs ? plan[1].abs : null; this.dispatch(argv[0], argv.slice(1), sub, r, feed, opts); this.outAbs = w0; if (r.noeol && r.out.length) r.out[r.out.length - 1].j = true; }
  while (r.ask) { r.out.forEach(x => io.res.out.push(x)); const x = yield r.ask; r.ask = undefined; r.out = x.out; if (x.mutated) r.mutated = true; KEEP.concat('impact', 'danger').forEach(k => { if (x[k] !== undefined) r[k] = x[k]; }); r.ok = x.ok; r.status = x.ok === false ? (x.status || 1) : 0; }
  this.toTty = tty; this.inDir = outer; this.tmpEnv = tmp; Object.keys(saved).forEach(k => { if (saved[k] === undefined) delete this.vars[k]; else this.vars[k] = saved[k]; });
  if (r.ok === false && !r.status) r.status = 1; if (r.run) { const j = r.run; r.run = undefined; yield* this.script_(j, r, Object.assign({}, opts, { piped: opts.piped || !!(plan && plan[1] !== 'out') }), feed); }
  if (this.script) r.out = r.out.map(x => x.k === 'e' && x.t.indexOf('bash: ') === 0 ? Object.assign({}, x, { t: this.inScript(x.t.slice(6), cmd.line || 1) }) : x);
  if (r.out.some(x => x.t.indexOf('\n') >= 0)) r.out = r.out.reduce((l, x) => l.concat(x.t.split('\n').map((t, i, q) => Object.assign({}, x, { t, j: i === q.length - 1 ? x.j : undefined }))), []);
  if (plan) { if (r.pager && plan[1] !== 'out') { r.pager.lines.forEach(x => r.out.push(typeof x === 'string' ? L(x) : x)); r.pager = undefined; } r.out = this.route(r.out, plan, io, r); }
  if (r.mutated) this.env.touch('fs');
  return r;
};
/* préfixe des erreurs d'un script : « x.sh: line 3: nx: command not found » sous bash, « x.sh: 3: nx: not found » sous sh (dash) */
LxShell.prototype.inScript = function (t, line) { return this.dash ? this.script + ': ' + line + ': ' + t.replace(/: command not found$/, ': not found').replace(/^cd: (.*): (No such file or directory|Not a directory|Permission denied)$/, "cd: can't cd to $1") : this.script + ': line ' + line + ': ' + t; };
/* « set -x » : les arguments à protéger sont montrés entre quotes */
LxShell.prototype.trace = function (argv) { return argv.map(x => x === '' ? "''" : /^[\w@%+=:,./-]+$/.test(x) && x !== '[' && x !== ']' ? x : "'" + x.replace(/'/g, "'\\''") + "'").join(' '); };
/* alias : le premier mot est remplacé par sa définition, une seule fois pour un même nom */
LxShell.prototype.unalias = function (words) {
  const done = {}; let w = words; while (w.length && this.aliases[w[0]] !== undefined && !done[w[0]] && !this.script) { done[w[0]] = 1; const lx = E.sh.lex(this.aliases[w[0]]); if (!lx.toks || lx.toks.some(t => t.t !== 'w')) return w; w = lx.toks.map(t => t.v).concat(w.slice(1)); } return w;
};
/* script du joueur (ou « source », « eval », « bash -c ») : son texte est vraiment interprété, bloc par bloc comme bash le lit, donc les lignes qui précèdent
   une erreur de syntaxe sont jouées. job : { name, text, args, sub (nouveau shell : variables, fonctions et dossier rendus à la fin), same (eval), dash, flags } */
LxShell.prototype.script_ = function* (job, r, opts, input) {
  const keep = { script: this.script, args: this.args, funcs: this.funcs, vars: this.vars, cwd: this.cwd, prev: this.prevCwd, fn: this.inFunc, dash: this.dash, flags: this.flags, ro: this.ro, umask: this.umask, locals: this.locals }; const sio = { res: { out: r.out, mutated: false } };
  if (!job.same) { this.script = job.name; if (job.sub) { this.dash = !!job.dash; this.args = job.args; this.vars = Object.create(null); (this.tmpEnv || []).concat([...this.exported]).forEach(k => { if (keep.vars[k] !== undefined) this.vars[k] = keep.vars[k]; }); this.funcs = Object.create(null); this.flags = Object.assign({}, job.flags); this.ro = new Set(); this.locals = null; this.inFunc = false; } else { if (job.args.length) this.args = job.args; this.inFunc = true; } }
  this.depth++; this.status = 0; const lines = job.text.replace(/\n$/, '').split('\n'); let from = 0, w = null; const err = (n, t) => { const m = 'bash: ' + t; sio.res.out.push(L(this.script ? (this.dash ? this.script + ': ' + n + ': ' + t.replace(/^syntax error: unexpected end of file/, 'Syntax error: end of file unexpected').replace(/^syntax error near unexpected token `(.*)'$/, 'Syntax error: "$1" unexpected') : this.script + ': line ' + n + ': ' + t) : m, 'e')); this.status = 2; };
  if (this.depth > 20) { sio.res.out.push(L('bash: fork: retry: Resource temporarily unavailable', 'e')); this.status = 254; } else while (from < lines.length && !w) {
    let to = from + 1, ast; for (;;) { ast = E.sh.parse('\n'.repeat(from) + lines.slice(from, to).join('\n')); if (!ast.incomplete || to >= lines.length) break; to++; }
    if (ast.incomplete) { err(lines.length + 1, 'syntax error: unexpected end of file' + (this.dash && ast.want ? ' (expecting "' + ast.want + '")' : '')); break; } if (ast.unsupported) { sio.res.out.push(L(notShell(ast.unsupported), 'w')); this.status = 1; break; }
    if (ast.error) { err(to, ast.error); if (!this.dash && this.script) sio.res.out.push(L(this.script + ': line ' + to + ': `' + lines[to - 1] + "'", 'e')); break; }
    w = yield* this.list(ast.list, sio, Object.assign({}, opts, { loop: false, cond: false }), input); from = to;
  }
  this.depth--; r.status = this.status; r.ok = r.status === 0; r.out = sio.res.out; if (sio.res.mutated) r.mutated = true; KEEP.concat('impact', 'danger').forEach(k => { if (sio.res[k] !== undefined) r[k] = sio.res[k]; }); if (w && w.ret === 'exit' && !job.sub) r.leave = w; if (w && w.ret === 'return' && job.same) r.leave = w;
  if (!job.same) { this.script = keep.script; this.inFunc = keep.fn; this.args = job.sub || job.args.length ? keep.args : this.args; if (job.sub) { this.dash = keep.dash; this.funcs = keep.funcs; this.vars = keep.vars; this.flags = keep.flags; this.ro = keep.ro; this.umask = keep.umask; this.locals = keep.locals; this.cwd = keep.cwd; this.prevCwd = keep.prev; } }
};
/* exécute une liste d'arguments déjà développés (sudo, xargs, find -exec) */
LxShell.prototype.runArgv = function (argv, stdin, opts) {
  const io = { res: { out: [], mutated: false } }; const tty = this.toTty; opts = Object.assign({}, opts, { piped: tty === false });
  return this.drive(this.pipeline({ not: false, cmds: [{ argv, words: [argv[0]], assign: [], redirs: [] }] }, io, opts, stdin || null), io, {});
};

/* sudo : élévation pour la durée d'une commande */
LxShell.prototype.sudoOk = function () { const d = this.d; const groups = LX.groupsOf(d, this.user); return this.user === 'root' || groups.indexOf('sudo') >= 0 || groups.indexOf('admin') >= 0; };
LxShell.prototype.dispatch = function (name, args, o, r, stdin, opts) {
  if (name.indexOf('/') >= 0) return this.runPath(name, args, o, r, stdin);
  const fn = C[name] || B.sbin[name];
  if (fn) {
    if (B.sbin[name] && !C[name] && (this.euser() !== 'root' || this.userPath) && !B.sbinUser[name] && !(opts && opts.byPath)) { /* binaires de /usr/sbin : hors du PATH d'un utilisateur ordinaire */ o.l('bash: ' + name + ': command not found', 'e'); r.status = 127; r.ok = false; return; }
    if (!B.available(this, name)) { o.l('bash: ' + name + ': command not found', 'e'); r.status = 127; r.ok = false; return; }
    const ret = fn(this, args, o, r, { in: stdin, opts });
    if (typeof ret === 'number') r.status = ret;
    return;
  }
  if (B.SHELL_WORDS.has(name)) { o.l(U.av('lx-unsupported', 'Commande réelle non gérée par le simulateur : ') + name + ' (commande interne de bash). Utilise le bouton « Aide-mémoire » de la fenêtre pour la liste des commandes disponibles.', 'w'); r.status = 1; r.ok = false; return; }
  /* commande présente sur une Debian de base mais non modélisée : ne pas prétendre qu'elle n'existe pas */
  if (B.realPath(this, name)) { o.l(U.av('lx-unsupported', 'Commande réelle non gérée par le simulateur : ') + name + '. Utilise le bouton « Aide-mémoire » de la fenêtre pour la liste des commandes disponibles.', 'w'); r.status = 1; r.ok = false; return; }
  /* alias de répertoire (cd implicite non pris en charge) */
  o.l('bash: ' + name + ': command not found', 'e'); r.status = 127; r.ok = false;
};
/* commandes réelles non modélisées, par dossier : contenu de /usr/bin et /usr/sbin d'une Debian 13.8, plus les outils de systemd, e2fsprogs, kmod… installés d'office.
   « last » et « lastlog » n'y sont pas : ils ont quitté Debian 13 */
const REAL_BIN = 'wget apt-cdrom apt-config apt-mark b2sum base32 basenc chage chcon chfn chg choom chrt chsh cksum clear_console comm csplit dd debconf debconf-apt-progress debconf-set-selections debconf-show diff3 dircolors dnsdomainname domainname dpkg dpkg-deb dpkg-divert dpkg-query dpkg-split dpkg-statoverride dpkg-trigger expand expiry factor fallocate flock fmt fold getconf getopt gzexe hardlink hostid iconv infocmp infotocap install ionice ipcmk ipcrm ipcs ischroot join ldd link locale localedef login lsipc lslocks lslogins lsmem lsns mcookie mkfifo mknod more mountpoint namei nawk newgrp nisdomainname nsenter numfmt od openssl pager partx pathchk perl pidwait pinky pldd pmap pr prlimit ptx pwdx rbash renice rgrep run-parts runcon savelog script scriptlive scriptreplay sdiff select-editor sensible-browser sensible-pager sensible-terminal setarch setpriv setsid setterm sftp sg sha1sum sha224sum sha384sum sha512sum shred shuf skill slabtop snice split ssh-add ssh-agent ssh-copy-id ssh-keyscan stdbuf stty sudoedit sum tabs taskset tempfile tic tload toe tset tsort tzselect ucf uclampset uncompress unexpand unlink unshare update-alternatives users vdir vmstat wall watch wdctl whereis yes ypdomainname zcmp zdiff zdump zegrep zfgrep zforce zless zmore znew less bzip2 bunzip2 bzcat xz unxz xzcat loginctl localectl busctl networkctl coredumpctl systemd-analyze systemd-cgls systemd-cgtop systemd-cat systemd-delta systemd-detect-virt systemd-escape systemd-id128 systemd-inhibit systemd-notify systemd-path systemd-run systemd-socket-activate systemd-tmpfiles systemd-sysusers systemd-ac-power systemd-machine-id-setup systemd-ask-password systemd-mount systemd-umount systemd-stdio-bridge systemd-creds lsattr chattr lspci whiptail column hexdump look colrm bridge rtstat lnstat nstat kmod lsmod dbus-send dbus-monitor'.split(' ');
const REAL_SBIN = 'add-shell addgroup agetty blkdiscard blkzone blockdev chcpu chgpasswd chmem chpasswd chroot delgroup dpkg-preconfigure dpkg-reconfigure faillock findfs fsck fsfreeze fstrim getty groupmod grpck grpconv grpunconv installkernel invoke-rc.d isosize killall5 ldattach ldconfig losetup mkfs mkswap newusers nologin pam-auth-update pam_getenv pam_timestamp_check pivot_root pwck pwconv pwunconv readprofile remove-shell rtcwake runuser shadowconfig start-stop-daemon sulogin swaplabel swapoff swapon switch_root sysctl update-ca-certificates update-rc.d update-shells vigr vipw visudo wipefs zramctl mkfs.ext4 mkfs.ext3 mkfs.ext2 mke2fs tune2fs resize2fs dumpe2fs e2label e2fsck fsck.ext4 debugfs fdisk sfdisk cfdisk nft modprobe insmod rmmod depmod modinfo tc arpd cron grub-install grub-mkconfig update-grub update-initramfs logrotate sshd dhcpcd ifup ifdown ifquery hwclock'.split(' ');
B.REAL_UNSUPPORTED = REAL_BIN.concat(REAL_SBIN);
/* commandes internes de bash : non modélisées (SHELL_WORDS) ou gérées plus haut ; aucune n'a de chemin */
B.SHELL_WORDS = new Set('ulimit trap time shopt hash bind disown suspend getopts return break continue caller compgen complete enable mapfile readarray times'.split(' '));
B.BUILTINS = new Set([...B.SHELL_WORDS].filter(x => x !== 'time').concat('cd echo pwd export unset exit logout read test [ kill type alias source . history printf true false : wait command help set umask jobs fg bg unalias exec eval let declare typeset local readonly pushd popd dirs builtin shift'.split(' ')));
B.isShellSyntax = line => /^\s*(?:!!|!-?\d+\s*$|![A-Za-z]\w*)/.test(line);
/* chemin d'une commande réelle non modélisée pour l'utilisateur courant ; /usr/sbin est hors du PATH d'un utilisateur ordinaire */
B.realPath = (s, n) => REAL_BIN.indexOf(n) >= 0 ? '/usr/bin/' + n : REAL_SBIN.indexOf(n) >= 0 && s.euser() === 'root' && !s.userPath ? '/usr/sbin/' + n : null;
B.sbinUser = { ip: 1, ss: 1, ifconfig: 0, ping: 1, sysctl: 0 };
B.PKG = { dig: 'bind9-dnsutils', host: 'bind9-host', nslookup: 'bind9-dnsutils', mysql: 'mariadb-client', mysqldump: 'mariadb-client', curl: 'curl', wget: 'wget', nano: 'nano', vim: 'vim', traceroute: 'traceroute', 'net-tools': 'net-tools', netstat: 'net-tools', ifconfig: 'net-tools', tcpdump: 'tcpdump', lsof: 'lsof', nc: 'netcat-openbsd', telnet: 'telnet', rsync: 'rsync', tree: 'tree', htop: 'htop', mtr: 'mtr-tiny', zip: 'zip', unzip: 'unzip' };
/* paquets présents par défaut sur une VM serveur Debian 13 de ce laboratoire */
B.DEFAULT_PKGS = ['curl', 'nano', 'bind9-host', 'bind9-dnsutils', 'mariadb-client'];
B.available = function (s, name) {
  const pk = B.PKG[name]; if (!pk) return true;
  const d = s.d; d.pkgs = d.pkgs || B.DEFAULT_PKGS.slice();
  if (name === 'mysql' || name === 'mysqldump') return d.pkgs.indexOf('mariadb-client') >= 0 || d.pkgs.indexOf('mariadb-server') >= 0 || !!d.svc.mariadb;
  return d.pkgs.indexOf(pk) >= 0;
};
LxShell.prototype.runPath = function (name, args, o, r, stdin) {
  const d = this.d; const abs = this.abs(name); const resolved = LX.resolve(d, abs); const n = d.fs[resolved];
  const shown = name;
  if (/^\/(usr\/)?(local\/)?(s?bin)\//.test(resolved) && !n) {
    const base = LX.basename(resolved); if ((C[base] || B.sbin[base]) && B.available(this, base)) return this.dispatch(base, args, o, r, stdin, { byPath: true }); if (REAL_BIN.indexOf(base) >= 0 || REAL_SBIN.indexOf(base) >= 0) { o.l(B.note(base), 'w'); r.status = 1; r.ok = false; return; }
    o.l('bash: ' + shown + ': No such file or directory', 'e'); r.status = 127; r.ok = false; return;
  }
  if (!n) { o.l('bash: ' + shown + ': No such file or directory', 'e'); r.status = 127; r.ok = false; return; }
  if (n.t === 'd') { o.l('bash: ' + shown + ': Is a directory', 'e'); r.status = 126; r.ok = false; return; }
  const acc = this.can(resolved, 'x');
  if (!acc.ok) { o.l('bash: ' + shown + ': Permission denied', 'e'); r.status = 126; r.ok = false; return; }
  const first = (n.c || '').split('\n')[0];
  if (/^#!/.test(first)) {
    const interp = first.slice(2).replace(/^[ \t]+/, '').split(/[ \t]+/)[0];
    if (['/bin/bash', '/bin/sh', '/bin/dash', '/usr/bin/bash', '/usr/bin/env', '/usr/bin/python3', '/usr/bin/perl'].indexOf(interp) < 0) { o.l('bash: ' + shown + ': ' + interp.replace(/\r/g, '^M') + ': bad interpreter: No such file or directory', 'e'); r.status = 126; r.ok = false; return; }
    if (/(python3|perl)/.test(first)) { o.l(U.av('lx-unsupported', 'Commande réelle non gérée par le simulateur : ') + 'script ' + interp.replace(/.*\//, '') + '.', 'w'); r.status = 1; r.ok = false; return; }
    return this.runScript(resolved, n, args, o, r, { name: shown, dash: /\/(sh|dash)$/.test(interp), flags: /\s-\w*x/.test(first) ? { x: true } : /\s-\w*e/.test(first) ? { e: true } : {} });
  } else if (n.c === undefined || n.c === '') { return; }
  return this.runScript(resolved, n, args, o, r, { name: shown });
};
/* exécution d'un script du VFS : évaluation fidèle à cron (droits, interpréteur, dépendances), effets de bord déclarés (cronOut) */
LxShell.prototype.runScript = function (path, node, args, o, r, job) {
  const d = this.d, W = this.W;
  const ev = LX.cronEval(W, d, { file: '(shell)', user: this.euser(), cmd: path });
  const out = (d.cronOut || {})[path]; if (!out && !(ev && ev.stage === 'db')) { r.run = Object.assign({ text: (node.c || '').replace(/^#!.*/, ''), args, sub: true }, job); return; }   /* script écrit par le joueur */
  const cronBad = ev && !ev.ok && ev.stage !== 'service' && ev.stage !== 'insecure';
  if (cronBad) { String(ev.bash || ev.msg).split('\n').forEach(l => o.l(l, 'e')); r.status = ev.stage === 'cmd' ? 127 : 1; r.ok = false; return; }
  if (out) {
    const dt = W.now(); const f = dt.getUTCFullYear() + '-' + U.pad2(dt.getUTCMonth() + 1) + '-' + U.pad2(dt.getUTCDate());
    const p = out.dir + '/' + out.name.replace('%F', f);
    if (this.can(out.dir, 'w').ok || this.euser() === 'root') {
      LX.write(W, d, p, '', { m: '0644', o: this.euser(), g: B.primaryGroup(d, this.euser()) }); d.fs[p].sz = out.sizeMB || 1; LX.recalcDisk(d); r.mutated = true; this.env.touch('fs'); this.env.obs('run:' + d.id + ':' + path, true);
    } else { o.l('mkdir: cannot create directory ‘' + out.dir + '’: Permission denied', 'e'); r.status = 1; r.ok = false; }
  }
  W.advance && W.advance(0);
  this.env.advance(3);
};

/* historique / complétion */
LxShell.prototype.complete = function (buf) {
  const m = buf.match(/(\S*)$/); const word = m ? m[1] : ''; const from = buf.length - word.length; const firstWord = !/\s/.test(buf.slice(0, from).trim() ? buf.slice(0, from).trim() : '') && buf.slice(0, from).trim() === '';
  const d = this.d; let list = [];
  if (firstWord && word.indexOf('/') < 0) { list = Object.keys(C).concat(this.euser() === 'root' ? Object.keys(B.sbin) : Object.keys(B.sbinUser)).filter(x => x.indexOf(word) === 0 && B.available(this, x)); }
  else {
    const dirPart = word.indexOf('/') >= 0 ? word.slice(0, word.lastIndexOf('/') + 1) : ''; const base = word.slice(dirPart.length);
    const dirAbs = this.abs(dirPart || '.');
    if (LX.isDir(d, dirAbs) && this.can(dirAbs, 'r').ok) LX.list(d, dirAbs).forEach(nm => { if (nm.indexOf(base) === 0 && (nm[0] !== '.' || base[0] === '.')) list.push(dirPart + nm + (LX.isDir(d, LX.norm(nm, dirAbs)) ? '/' : '')); });
  }
  return { list: U.uniq(list).sort(), from, word };
};

/* ------------------------------------------------------------------ éditeur (nano / vi) */
LxShell.prototype.openEditor = function (editor, file, r, o) {
  this.editAs = this.euser();
  const abs = this.abs(file); const d = this.d; const resolved = LX.resolve(d, abs); const n = d.fs[resolved];
  if (n && n.t === 'd') { o.l(editor === 'nano' ? 'nano: ' + file + ' is a directory' : '"' + file + '" is a directory', 'e'); r.status = 1; return; }
  let text = '', exists = !!n;
  if (n) { const a = this.can(resolved, 'r'); if (!a.ok) { if (editor === 'nano') o.l('Error reading ' + file + ': Permission denied', 'e'); else o.l('E484: Can\'t open file ' + file, 'e'); r.status = 1; return; } text = n.c || ''; }
  r.edit = { editor, path: resolved, name: file, text, exists, readonly: false };
};
/* appelée par l'interface à l'enregistrement : écrit, trace, avance l'horloge */
/* « sudo nano » : le fichier s'enregistre avec l'identité qui a ouvert l'éditeur, même si sudo a rendu la main au shell entre-temps */
LxShell.prototype.editorSave = function (path, text) {
  const prev = this.eff; if (this.editAs) this.eff = this.editAs; let err; try { err = this.writeFile(path, text, false); } finally { this.eff = prev; }
  if (err) return { ok: false, msg: err };
  this.env.touch('fs'); this.env.advance(20);
  this.env.act({ kind: 'edit', dev: this.devId, text: 'edit ' + path, mutates: true, shell: 'bash', path });
  return { ok: true };
};
LxShell.prototype.help = function () { return null; };

/* ------------------------------------------------------------------ commandes : internes */
/* ------------------------------------------------------------------ fichiers : lecture */
B.lsColumns = function (names, width) {
  if (!names.length) return [];
  const n = names.length; let best = null;
  for (let cols = Math.min(n, Math.floor(width / 3)); cols >= 1; cols--) {
    const rows = Math.ceil(n / cols); const widths = []; for (let c = 0; c < cols; c++) { let w = 0; for (let r2 = 0; r2 < rows; r2++) { const nm = names[c * rows + r2]; if (nm !== undefined) w = Math.max(w, nm.length); } widths.push(w); }
    const total = widths.reduce((t, w) => t + w, 0) + 2 * (cols - 1);
    if (total <= width || cols === 1) { best = { rows, widths, cols }; break; }
  }
  const lines = [];
  for (let r2 = 0; r2 < best.rows; r2++) { let line = ''; for (let c = 0; c < best.cols; c++) { const nm = names[c * best.rows + r2]; if (nm === undefined) continue; line += (c < best.cols - 1 && names[(c + 1) * best.rows + r2] !== undefined ? B.padR(nm, best.widths[c] + 2) : nm); } lines.push(line); }
  return lines;
};
/* less, more : le texte est affiché page par page ; dans un tube, il est recopié */
const pager = name => (s, a, o, r, st) => {
  const F = a.filter(x => x[0] !== '-' && x[0] !== '+'); if (!F.length && !(st && st.in)) { o.l(name === 'less' ? 'Missing filename ("less --help" for help)' : 'more: bad usage', 'e'); if (name === 'more') o.l(B.tryHelp('more'), 'e'); return 1; }
  const lines = []; let bad = 0; if (!F.length) st.in.forEach(l => lines.push(l)); F.forEach(f => { const x = s.readFile(s.abs(f)); if (x.err) { o.l(name === 'more' ? (x.err === 'Is a directory' ? '\n*** ' + f + ': directory ***\n' : 'more: cannot open ' + f + ': ' + x.err) : x.err === 'Is a directory' ? f + ' is a directory' : f + ': ' + x.err, 'e'); bad = 1; return; } if (x.text) x.text.replace(/\n$/, '').split('\n').forEach(l => lines.push(l)); });
  if (F.length && !lines.length && bad) return 1; if (s.toTty === false) { lines.forEach(l => o.l(l)); return bad; } r.pager = { lines, title: F[0] || '' };
};
C.less = pager('less'); C.more = pager('more'); C.pager = C.less;
C.nano = (s, a, o, r) => { const f = a.filter(x => x[0] !== '-')[0]; if (!f) { s.editAs = s.euser(); r.edit = { editor: 'nano', path: null, name: '', text: '', exists: false, readonly: false }; return; } s.openEditor('nano', f, r, o); };
C.vi = (s, a, o, r) => { const f = a.filter(x => x[0] !== '-')[0]; if (!f) { s.editAs = s.euser(); r.edit = { editor: 'vi', path: null, name: '', text: '', exists: false, readonly: false }; return; } s.openEditor('vi', f, r, o); };
C.vim = C.vi; C['vim.tiny'] = C.vi; C.editor = C.nano; C['sensible-editor'] = C.nano;
/* ------------------------------------------------------------------ fichiers : écriture, droits */
C.getfacl = (s, a, o, r) => {
  a.filter(x => x[0] !== '-').forEach((f, i) => {
    const abs = LX.resolve(s.d, s.abs(f)); const n = s.d.fs[abs] || (abs === '/' ? { t: 'd', m: '0755', o: 'root', g: 'root' } : null); if (!n) { o.l('getfacl: ' + f + ': No such file or directory', 'e'); r.ok = false; return; }
    if (i) o.blank(); const dg = LX.modeDigits(n.m); const sp = v => ((v & 4) ? 'r' : '-') + ((v & 2) ? 'w' : '-') + ((v & 1) ? 'x' : '-');
    o.l('# file: ' + f.replace(/^\//, '')); o.l('# owner: ' + n.o); o.l('# group: ' + n.g); o.l('user::' + sp(dg[0]));
    if (n.acl) { Object.keys(n.acl.users || {}).forEach(u => o.l('user:' + u + ':' + n.acl.users[u])); o.l('group::' + sp(dg[1])); Object.keys(n.acl.groups || {}).forEach(g2 => o.l('group:' + g2 + ':' + n.acl.groups[g2])); o.l('mask::' + (n.acl.mask || 'rwx')); } else o.l('group::' + sp(dg[1]));
    o.l('other::' + sp(dg[2])); o.blank();
  });
};
const pbits = p => (/r/.test(p || '') ? 4 : 0) | (/w/.test(p || '') ? 2 : 0) | (/x/.test(p || '') ? 1 : 0);
C.setfacl = (s, a, o, r) => {
  let mod = null, rm = null, clear = false; const files = [];
  let noRecalc = false;
  for (let i = 0; i < a.length; i++) { if (a[i] === '-m') mod = a[++i]; else if (a[i] === '-x') rm = a[++i]; else if (a[i] === '-b') clear = true; else if (a[i] === '-n') noRecalc = true; else if (a[i][0] !== '-') files.push(a[i]); }
  if (!files.length) { o.l('Usage: setfacl [-bkndRLP] { -m|-M|-x|-X ... } file ...', 'e'); return 2; } let bad = 0;
  files.forEach(f => { const abs = LX.resolve(s.d, s.abs(f)); const n = s.d.fs[abs]; if (!n) { o.l('setfacl: ' + f + ': No such file or directory', 'e'); bad = 1; return; } if (s.euser() !== 'root' && n.o !== s.euser()) { o.l('setfacl: ' + f + ': Operation not permitted', 'e'); bad = 1; return; } if (s.d._rt.rootRO) { o.l('setfacl: ' + f + ': Read-only file system', 'e'); bad = 1; return; }
    if (clear) { delete n.acl; r.mutated = true; return; } n.acl = n.acl || { users: {}, groups: {}, mask: 'rwx' }; n.acl.users = n.acl.users || {}; n.acl.groups = n.acl.groups || {};
    const each = (spec, fn) => spec.split(',').forEach(p => { const m = p.split(':'); fn(m[0], m[1], m[2]); });
    if (mod) each(mod, (kind, who, perm) => { if (kind === 'u' || kind === 'user') { if (who) n.acl.users[who] = perm; } else if (kind === 'g' || kind === 'group') { if (who) n.acl.groups[who] = perm; } else if (kind === 'm' || kind === 'mask') n.acl.mask = perm || who; });
    if (rm) each(rm, (kind, who) => { if (kind[0] === 'u') delete n.acl.users[who]; else if (kind[0] === 'g') delete n.acl.groups[who]; });
    /* comportement de setfacl (man setfacl) : sans -n ni entrée de masque explicite, le masque est recalculé (union des droits de la classe groupe) */
    const explicitMask = !!mod && mod.split(',').some(p => /^(m|mask):/.test(p));
    if (n.acl && !noRecalc && !explicitMask) { const dg = LX.modeDigits(n.m); let u = dg[1]; Object.keys(n.acl.users).forEach(k => { u |= pbits(n.acl.users[k]); }); Object.keys(n.acl.groups).forEach(k => { u |= pbits(n.acl.groups[k]); }); n.acl.mask = ((u & 4) ? 'r' : '-') + ((u & 2) ? 'w' : '-') + ((u & 1) ? 'x' : '-'); }
    if (!Object.keys(n.acl.users).length && !Object.keys(n.acl.groups).length) delete n.acl; r.mutated = true; });
  s.mut(r); return bad;
};

/* ------------------------------------------------------------------ comptes / identité */
C.who = (s, a, o) => { const dt = new Date(s.loginAt); o.l(B.padR(s.user, 8) + ' ' + B.padR(s.tty, 12) + ' ' + dt.getUTCFullYear() + '-' + U.pad2(dt.getUTCMonth() + 1) + '-' + U.pad2(dt.getUTCDate()) + ' ' + E.frTime(dt).slice(0, 5) + (s.remote ? ' (' + s.remote.ip + ')' : '')); };
C.w = (s, a, o) => { const now = s.W.now(); const up = s.uptimeSec(); o.l(' ' + E.frTime(now) + ' up ' + B.uptimeTxt(up) + ',  1 user,  load average: 0.00, 0.01, 0.00'); o.l('USER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU  WHAT'); const dt = new Date(s.loginAt); o.l(B.padR(s.user, 8) + ' ' + B.padR(s.tty, 8) + ' ' + B.padR(s.remote ? s.remote.ip : '-', 16) + ' ' + E.frTime(dt).slice(0, 5) + '    0.00s  0.01s  0.00s w'); };
LxShell.prototype.uptimeSec = function () { const d = this.d; const b = d._rt.bootAt !== undefined ? d._rt.bootAt : -(12 * 86400 + 3 * 3600); return Math.max(0, Math.round(this.W.clock.elapsed - b)); };
B.uptimeTxt = sec => { const dd = Math.floor(sec / 86400), hh = Math.floor(sec % 86400 / 3600), mm = Math.floor(sec % 3600 / 60); return (dd ? dd + ' day' + (dd > 1 ? 's' : '') + ', ' : '') + (dd || hh ? hh + ':' + U.pad2(mm) : mm + ' min'); };
C.uptime = (s, a, o) => { const now = s.W.now(); const up = s.uptimeSec(); if (a.indexOf('-p') >= 0) { const dd = Math.floor(up / 86400), hh = Math.floor(up % 86400 / 3600), mm = Math.floor(up % 3600 / 60); o.l('up ' + [dd ? dd + ' day' + (dd > 1 ? 's' : '') : '', hh ? hh + ' hour' + (hh > 1 ? 's' : '') : '', mm + ' minute' + (mm !== 1 ? 's' : '')].filter(Boolean).join(', ')); return; } o.l(' ' + E.frTime(now) + ' up ' + B.uptimeTxt(up) + ',  1 user,  load average: 0.00, 0.01, 0.00'); };
C.free = (s, a, o) => { const h = a.some(x => /h/.test(x)); const m = a.some(x => /m/.test(x)); const tot = 1964 * 1024, used = 412 * 1024, fr = 1020 * 1024, sh = 1024, bc = 560 * 1024, av = tot - used; const f = v => h ? (v ? B.hsize(v * 1024) + 'i' : '0B') : m ? String(Math.round(v / 1024)) : String(v); o.l('               total        used        free      shared  buff/cache   available'); o.l('Mem:' + [tot, used, fr, sh, bc, av].map(v => B.padL(f(v), 12)).join('')); o.l('Swap:' + [1024 * 1024, 0, 1024 * 1024].map(v => B.padL(f(v), 12)).join('')); };
C.lscpu = (s, a, o) => { o.l('Architecture:                         x86_64'); o.l('CPU(s):                               2'); };
C.df = (s, a, o) => {
  const d = s.d; const h = a.some(x => /h/.test(x)); const T = a.some(x => /T/.test(x)); const rows = [];
  const mk = (src, k, mp, type) => { const dk = d.disk[k]; const size = dk.sizeMB * 1048576; const used = Math.round((dk.usedMB !== undefined ? dk.usedMB : dk.sizeMB * dk.usePct / 100) * 1048576); const avail = Math.max(0, size - used); rows.push({ src, type, size, used, avail, pct: dk.usePct + '%', mp }); };
  rows.push({ src: 'udev', type: 'devtmpfs', size: 987 * 1048576, used: 0, avail: 987 * 1048576, pct: '0%', mp: '/dev' });
  rows.push({ src: 'tmpfs', type: 'tmpfs', size: 197 * 1048576, used: 1.2 * 1048576 | 0, avail: 196 * 1048576, pct: '1%', mp: '/run' });
  mk('/dev/sda1', 'root', '/', 'ext4'); if (d.disk.var) mk('/dev/sdb1', 'var', '/var', 'ext4');
  rows.push({ src: 'tmpfs', type: 'tmpfs', size: 984 * 1048576, used: 0, avail: 984 * 1048576, pct: '0%', mp: '/dev/shm' });
  rows.push({ src: 'tmpfs', type: 'tmpfs', size: 5 * 1048576, used: 0, avail: 5 * 1048576, pct: '0%', mp: '/run/lock' });
  const hd = rows.map(r => ({ src: r.src, type: r.type, size: h ? B.hsize(r.size) : String(Math.ceil(r.size / 1024)), used: h ? B.hsize(r.used) : String(Math.ceil(r.used / 1024)), avail: h ? B.hsize(r.avail) : String(Math.floor(r.avail / 1024)), pct: r.pct, mp: r.mp }));
  const w = (k, hdr) => Math.max(hdr.length, ...hd.map(r => String(r[k]).length));
  const ws = Math.max(14, w('src', 'Filesystem')), wt = w('type', 'Type'), wz = Math.max(5, w('size', h ? 'Size' : '1K-blocks')), wu = Math.max(5, w('used', 'Used')), wa = Math.max(5, w('avail', h ? 'Avail' : 'Available'));
  o.l(B.padR('Filesystem', ws) + ' ' + (T ? B.padR('Type', wt) + ' ' : '') + B.padL(h ? 'Size' : '1K-blocks', wz) + ' ' + B.padL('Used', wu) + ' ' + B.padL(h ? 'Avail' : 'Available', wa) + ' Use% Mounted on');
  hd.forEach(r => o.l(B.padR(r.src, ws) + ' ' + (T ? B.padR(r.type, wt) + ' ' : '') + B.padL(r.size, wz) + ' ' + B.padL(r.used, wu) + ' ' + B.padL(r.avail, wa) + ' ' + B.padL(r.pct, 4) + ' ' + r.mp));
};
C.lsblk = (s, a, o) => { const d = s.d; o.l('NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS'); const gb = k => B.hsize(d.disk[k].sizeMB * 1048576).replace(/\.0(?=[A-Z])/, ''); o.l('sda      8:0    0   ' + B.padL(gb('root'), 3) + ' 0 disk '); o.l('└─sda1   8:1    0   ' + B.padL(gb('root'), 3) + ' 0 part /'); if (d.disk.var) { o.l('sdb      8:16   0    ' + B.padL(gb('var'), 2) + ' 0 disk '); o.l('└─sdb1   8:17   0    ' + B.padL(gb('var'), 2) + ' 0 part /var'); } };
C.blkid = (s, a, o) => { const d = s.d; if (s.euser() !== 'root') return 2; o.l('/dev/sda1: UUID="' + d.disk.root.uuid + '" BLOCK_SIZE="4096" TYPE="' + d.disk.root.fstype + '" PARTUUID="' + U.hash8(d.id + 'a') + '-01"'); if (d.disk.var) o.l('/dev/sdb1: UUID="' + d.disk.var.uuid + '" BLOCK_SIZE="4096" TYPE="' + d.disk.var.fstype + '" PARTUUID="' + U.hash8(d.id + 'b') + '-01"'); if (d.swapUuid) o.l('/dev/sda2: UUID="' + d.swapUuid + '" TYPE="swap" PARTUUID="' + U.hash8(d.id + 'c') + '-02"'); };
C.findmnt = (s, a, o) => { const d = s.d; o.l('TARGET SOURCE    FSTYPE OPTIONS'); o.l('/      /dev/sda1 ext4   ' + (d._rt.rootRO ? 'ro' : 'rw') + ',relatime,errors=remount-ro'); if (d.disk.var) o.l('/var   /dev/sdb1 ext4   rw,relatime'); };
C.mount = (s, a, o, r) => {
  const d = s.d;
  if (!a.length) { o.l('sysfs on /sys type sysfs (rw,nosuid,nodev,noexec,relatime)'); o.l('proc on /proc type proc (rw,nosuid,nodev,noexec,relatime)'); o.l('udev on /dev type devtmpfs (rw,nosuid,relatime,size=1010592k,nr_inodes=252648,mode=755)'); o.l('/dev/sda1 on / type ext4 (' + (d._rt.rootRO ? 'ro' : 'rw') + ',relatime,errors=remount-ro)'); if (d.disk.var && !d._rt.emergency) o.l('/dev/sdb1 on /var type ext4 (rw,relatime)'); return; }
  if (s.euser() !== 'root') { o.l('mount: only root can do that', 'e'); return 1; }
  if (a.indexOf('-a') >= 0) { const bc = LX.bootCheck(d, true); if (!bc.ok) { bc.errs.forEach(e => { if (e.kind === 'device') o.l('mount: ' + e.mp + ': special device UUID=' + e.uuid + ' does not exist.', 'e'); else o.l(e.msg, 'e'); }); return 32; } if (d.disk.var) { /* montage effectif */ } return 0; }
  const oi = a.indexOf('-o'); if (oi >= 0 && /remount/.test(a[oi + 1] || '')) { const rw = /rw/.test(a[oi + 1]); const tgt = a[a.length - 1]; if (tgt === '/' ) { d._rt.rootRO = !rw; r.mutated = true; s.env.touch('mount'); return 0; } return 0; }
  const F = a.filter((x, i) => x[0] !== '-' && !/^-[ot]$/.test(a[i - 1] || '')); if (F.length === 1) { const e = LX.fstab ? LX.fstab(d).find(q => q.mp === F[0] || q.dev === F[0]) : null; if (e) { o.l('mount: ' + e.mp + ': ' + (e.mp === '/' ? '/dev/sda1' : '/dev/sdb1') + ' already mounted on ' + e.mp + '.', 'e'); o.l('       dmesg(1) may have more information after failed mount system call.', 'e'); return 32; } o.l('mount: ' + F[0] + ': can\'t find in /etc/fstab.', 'e'); return 1; }
  const mp = F[1] || ''; if (!LX.isDir(d, LX.resolve(d, s.abs(mp)))) { o.l('mount: ' + mp + ': mount point does not exist.', 'e'); o.l('       dmesg(1) may have more information after failed mount system call.', 'e'); return 32; }
  if (/^\/dev\/sd[ab]1?$/.test(F[0])) { o.l(B.note('mount ' + F.join(' ')), 'w'); return 1; }
  o.l('mount: ' + mp + ': fsconfig() failed: ' + F[0] + ': Can\'t lookup blockdev.', 'e'); o.l('       dmesg(1) may have more information after failed mount system call.', 'e'); return 32;
};
C.umount = (s, a, o) => {
  const F = a.filter(x => x[0] !== '-'); if (!F.length && a.indexOf('-a') < 0) { o.l('umount: bad usage', 'e'); o.l(B.tryHelp('umount'), 'e'); return 1; } if (!F.length) { o.l(B.note('umount -a'), 'w'); return 1; }
  let st = 0; F.forEach(f => {
    const p = s.abs(f); const mp = p === '/' || p === '/dev/sda1' ? '/' : (p === '/var' || p === '/dev/sdb1') && s.d.disk.var && !s.d._rt.emergency ? '/var' : /^\/(proc|sys|dev|run)$/.test(p) ? p : null;
    if (!mp) { o.l('umount: ' + f + (LX.exists(s.d, p) ? ': not mounted.' : ': no mount point specified.'), 'e'); st = 32; return; }
    if (s.euser() !== 'root') { o.l('umount: ' + mp + ': must be superuser to unmount.', 'e'); st = 32; return; }
    o.l('umount: ' + mp + ': target is busy.', 'e'); st = 32;
  }); return st;
};
/* processus visibles : systemd, services actifs, session du joueur ; line : la commande qui les liste */
B.procs = (s, line) => {
  const d = s.d; const W = s.W; const rows = []; const t0 = d._rt.bootAt !== undefined ? d._rt.bootAt : -(12 * 86400 + 3 * 3600);
  const start = ms => { const x = new Date(ms); const today = W.now().getUTCDate() === x.getUTCDate(); return today ? U.pad2(x.getUTCHours()) + ':' + U.pad2(x.getUTCMinutes()) : MON[x.getUTCMonth()] + U.pad2(x.getUTCDate()); };
  const bootMs = W.clock.base + t0 * 1000;
  rows.push({ u: 'root', pid: 1, cpu: '0.0', mem: '0.4', vsz: 22160, rss: 12288, tty: '?', stat: 'Ss', st: start(bootMs), cmd: '/sbin/init' });
  rows.push({ u: 'root', pid: 189, cpu: '0.0', mem: '0.7', vsz: 63896, rss: 14336, tty: '?', stat: 'Ss', st: start(bootMs), cmd: '/usr/lib/systemd/systemd-journald' });
  rows.push({ u: 'root', pid: 221, cpu: '0.0', mem: '0.3', vsz: 33112, rss: 6912, tty: '?', stat: 'Ss', st: start(bootMs), cmd: '/usr/lib/systemd/systemd-udevd' });
  Object.keys(d.svc).forEach(k => { const run = LX.svcRun(d, k); if (!run || d.svc[k].state !== 'active') return; const def = LX.SERVICES[k]; const user = k === 'mariadb' ? 'mysql' : k === 'bind9' ? 'bind' : k === 'apache2' || k === 'nginx' ? 'root' : 'root'; rows.push({ u: user, pid: run.pid, cpu: '0.0', mem: '1.2', vsz: 98000, rss: 24000, tty: '?', stat: 'Ss', st: start(run.since), cmd: def.exec.replace(/^\/usr\/sbin\/apachectl start$/, '/usr/sbin/apache2 -k start') });
    if (k === 'apache2') for (let i = 1; i <= 2; i++) rows.push({ u: 'www-data', pid: run.pid + i, cpu: '0.0', mem: '0.6', vsz: 1950000, rss: 8200, tty: '?', stat: 'S', st: start(run.since), cmd: '/usr/sbin/apache2 -k start' });
    if (k === 'nginx') rows.push({ u: 'www-data', pid: run.pid + 1, cpu: '0.0', mem: '0.4', vsz: 56000, rss: 5200, tty: '?', stat: 'S', st: start(run.since), cmd: 'nginx: worker process' }); });
  rows.push({ u: s.user, pid: 3120, cpu: '0.0', mem: '0.2', vsz: 8200, rss: 5400, tty: s.tty, stat: 'Ss', st: start(s.loginAt), cmd: '-bash' });
  if (line) rows.push({ u: s.euser(), pid: 3399, cpu: '0.0', mem: '0.1', vsz: 11000, rss: 4300, tty: s.tty, stat: 'R+', st: start(W.now().getTime()), cmd: line.trim() });
  return rows;
};
C.top = (s, a, o) => { o.l('top - ' + E.frTime(s.W.now()) + ' up ' + B.uptimeTxt(s.uptimeSec()) + ',  1 user,  load average: 0.00, 0.01, 0.00'); o.l('Tasks:  98 total,   1 running,  97 sleeping,   0 stopped,   0 zombie'); o.l('%Cpu(s):  0.3 us,  0.2 sy,  0.0 ni, 99.5 id,  0.0 wa,  0.0 hi,  0.0 si,  0.0 st'); o.l('MiB Mem :   1964.0 total,   1020.0 free,    412.0 used,    560.0 buff/cache'); };
/* saisie d'un mot de passe avec 3 essais : check(line) → bool ; onOk() → résultat */
B.askPassword = function (prompt, check, onOk, failMsg, giveUp, user) {
  const mk = (tries) => ({ prompt, echo: false, user, cb: (line) => {
    if (check(line)) return onOk();
    const n = tries + 1; const out = new E.Out();
    if (n >= 3) { out.l(giveUp, 'e'); return { out: out.lines, ok: false }; }
    if (failMsg) out.l(failMsg, 'e');
    return { out: out.lines, ask: mk(n) };
  } });
  return mk(0);
};
C.logger = (s, a, o) => { LX.jlog(s.W, s.d, 'user', s.euser(), a.filter(x => x[0] !== '-').join(' '), 6); s.env.touch('log'); };
C.dmesg = (s, a, o) => { if (s.euser() !== 'root') { o.l('dmesg: read kernel buffer failed: Operation not permitted', 'e'); return 1; } o.l(U.av('dmesg-lines', '[    0.000000] Linux version ' + s.d.kernel + ' (debian-kernel@lists.debian.org)')); o.l('[    1.842310] EXT4-fs (sda1): mounted filesystem with ordered data mode. Quota mode: none.'); };
C.tput = () => 0; C.reset = (s, a, o, r) => { r.clear = true; };

B.sbin = B.sbin || {};
/* commandes connues pour le contrôle statique des scripts (LX.shCheck) : celles de l'émulateur + quelques programmes courants non simulés */
const SCRIPT_KNOWN = ['mysqldump', 'mysql', 'gzip', 'gunzip', 'zcat', 'tar', 'rsync', 'scp', 'ssh', 'logger', 'mail', 'tee', 'basename', 'dirname', 'date', 'sleep', 'find', 'xargs', 'curl', 'wget', 'local', 'read', 'return', 'exit', 'set', 'shift', 'trap', 'declare', 'eval', 'exec', 'let', 'getopts', 'break', 'continue', 'source', '.', ':', 'true', 'false', 'test', 'export', 'unset', 'echo', 'printf', 'cd', 'pwd', 'alias', 'umask', 'wait', 'hash', 'mktemp', 'sync', 'nice', 'ionice', 'flock', 'timeout', 'systemctl', 'service', 'apt', 'apt-get', 'dpkg'];
LX.knownCmd = n => !!(C[n] || B.sbin[n] || (B.sbinUser && B.sbinUser[n] !== undefined) || SCRIPT_KNOWN.indexOf(n) >= 0);
})(typeof globalThis !== 'undefined' ? globalThis : window);
