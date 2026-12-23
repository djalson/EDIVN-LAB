/* ============================================================================
   ufw 0.36.2 (Debian 13). Écrit d'après le comportement du vrai programme : tests/ufw-real.js rejoue
   plus de mille commandes et compare chaque sortie, mot pour mot (tests/ufw-ref.json).
   À retenir, parce que c'est ce qui surprend en vrai :
   - ajouter une règle déjà présente avec une AUTRE action la remplace sur place (« Rule updated ») ;
   - IPv4 et IPv6 sont deux listes, numérotées à la suite ; insert refuse une position qui n'existe pas ;
   - pare-feu inactif, les règles sont enregistrées quand même (« Rules updated »).
   Une règle du monde : { to: '22/tcp' | '53' | '80,443/tcp' | 'Anywhere' | 'Anywhere/udp', from, action }
   + dst, sport, ifc, dir: 'out', log, comment s'il y a lieu ; fam = 4 ou 6 quand une seule des deux familles existe.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, E = SIM.emu, B = E.lx, S = B.sbin, L = E.L;

/* services de /etc/services (Debian 13) : un nom servi en TCP et en UDP donne une règle sans protocole */
const SERVICES = { ftp: '21/tcp', ssh: '22/tcp', telnet: '23/tcp', smtp: '25/tcp', mail: '25/tcp', domain: '53', bootps: '67/udp', tftp: '69/udp', http: '80/tcp', www: '80/tcp', kerberos: '88', pop3: '110/tcp', ntp: '123/udp', 'netbios-ssn': '139/tcp',
  imap: '143/tcp', imap2: '143/tcp', snmp: '161', syslog: '514', ldap: '389', https: '443', 'microsoft-ds': '445/tcp', submissions: '465/tcp', submission: '587/tcp', ldaps: '636', rsync: '873/tcp', ftps: '990/tcp', imaps: '993/tcp', pop3s: '995/tcp', openvpn: '1194', 'ms-sql-s': '1433/tcp',
  radius: '1812', nfs: '2049', mysql: '3306/tcp', sip: '5060', postgresql: '5432/tcp', postgres: '5432/tcp', redis: '6379/tcp', 'http-alt': '8080/tcp', 'zabbix-agent': '10050/tcp', 'zabbix-trapper': '10051/tcp', git: '9418/tcp' };
const HELP = ['', 'Usage: ufw COMMAND', '', 'Commands:'].concat([['enable', 'enables the firewall'], ['disable', 'disables the firewall'], ['default ARG', 'set default policy'], ['logging LEVEL', 'set logging to LEVEL'], ['allow ARGS', 'add allow rule'], ['deny ARGS', 'add deny rule'],
  ['reject ARGS', 'add reject rule'], ['limit ARGS', 'add limit rule'], ['delete RULE|NUM', 'delete RULE'], ['insert NUM RULE', 'insert RULE at NUM'], ['prepend RULE', 'prepend RULE'], ['route RULE', 'add route RULE'], ['route delete RULE|NUM', 'delete route RULE'],
  ['route insert NUM RULE', 'insert route RULE at NUM'], ['reload', 'reload firewall'], ['reset', 'reset firewall'], ['status', 'show firewall status'], ['status numbered', 'show firewall status as numbered list of RULES'], ['status verbose', 'show verbose firewall status'],
  ['show ARG', 'show firewall report'], ['version', 'display version information']].map(x => ' ' + B.padR(x[0], 31) + ' ' + x[1]), ['', 'Application profile commands:'], [['app list', 'list application profiles'], ['app info PROFILE', 'show information on PROFILE'],
  ['app update PROFILE', 'update PROFILE'], ['app default ARG', 'set default application policy']].map(x => ' ' + B.padR(x[0], 31) + ' ' + x[1]), ['']);
const FILES = ['user.rules', 'before.rules', 'after.rules', 'user6.rules', 'before6.rules', 'after6.rules'];
const stamp = s => s.W.now().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '_');   // extension des sauvegardes : AAAAMMJJ_HHMMSS

/* ------------------------------------------------------------------ analyse d'une règle */
class Bad extends Error {} class Todo extends Error {} class Usage extends Error {}
const bad = t => { throw new Bad(t); }, todo = t => { throw new Todo(t); }, usage = () => { throw new Usage(); };
const NUM = /^\d([0-9,:]*\d)?$/;
/* « 80,443 » → liste triée, ou null */
function ports(t) {
  const one = x => { const m = /^(\d+)(?::(\d+))?$/.exec(x); if (!m) return null; const lo = +m[1], hi = m[2] === undefined ? lo : +m[2]; return lo >= 1 && hi <= 65535 && (m[2] === undefined || lo < hi) ? x : null; };
  const l = t.split(',').map(one); return l.length > 15 || l.some(x => !x) ? null : l.sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).join(',');
}
const multi = p => /[,:]/.test(p);
function addr(v, what) {
  const t = String(v).toLowerCase(); if (t === 'any' || t === '0.0.0.0/0') return ''; if (t.indexOf(':') >= 0) todo('ufw avec une adresse IPv6');
  const m = /^([\d.]+)(?:\/([\d.]+))?$/.exec(t); const len = m && (m[2] === undefined ? 32 : /^\d+$/.test(m[2]) ? +m[2] : U.isIP(m[2]) ? U.mask2len(m[2]) : 99); if (!m || !U.isIP(m[1]) || !(len >= 0 && len <= 32)) bad('Bad ' + what + ' address');
  if (len === 32) return m[1]; const n = len ? (U.ip2n(m[1]) & ((~0 << (32 - len)) >>> 0)) >>> 0 : 0; return U.n2ip(n) + '/' + len;
}
/* args : ce qui suit l'action. Rend { to, from, dst, sport, ifc, dir, log, comment, warn } */
function parse(args) {
  const a = args.slice(), R = { dst: '', from: '', sport: '', dir: 'in', ifc: '', log: '', comment: '' }; let dport = '', proto = '', both = true, svcProto = null;
  const low = i => String(a[i] === undefined ? '' : a[i]).toLowerCase(); let ifc = false;
  if (low(0) === 'in' || low(0) === 'out') { if (a.length > 1 && a[1] !== 'on') { R.dir = low(0); a.shift(); } else if (a.length > 1) R.dir = low(0); }
  if (a.indexOf('in') >= 0 || a.indexOf('out') >= 0) { if (a.length > 1 || low(0) !== 'in') { if (low(0) !== 'in' && low(0) !== 'out') bad('Invalid interface clause'); if (a.length < 2 || low(1) !== 'on') bad('Invalid interface clause'); a.splice(1, 1); ifc = a.length > 1; } }
  const lg = ifc && a.length > 2 && /^log(-all)?$/.test(low(2)) ? 2 : a.length > 1 && /^log(-all)?$/.test(low(0)) ? 0 : -1; if (lg >= 0) { R.log = low(lg); a.splice(lg, 1); }
  ['log', 'log-all'].forEach(x => { if (a.indexOf(x) >= 0) bad('Option \'' + x + '\' not allowed here'); });
  const ci = a.indexOf('comment'); if (ci >= 0) { if (ci === a.length - 1) bad('Option \'comment\' missing required argument'); R.comment = a[ci + 1]; if (R.comment.indexOf('\'') >= 0) usage(); a.splice(ci, 2); }
  if (!a.length || a.length > 12) usage();
  const service = (name, pr) => { const v = SERVICES[name]; if (!v) return null; const m = v.split('/'); const p = m[1] || 'any'; svcProto = svcProto && svcProto !== 'any' ? svcProto : p; if (pr && p !== 'any' && p !== pr) bad('Protocol mismatch with specified protocol ' + pr); return m[0]; };
  if (a.length === 1) {
    const w = a[0].split('/'); if (w.length > 2) bad('Bad port'); if (w[1] !== undefined && ['tcp', 'udp', 'any'].indexOf(w[1]) < 0) bad('Bad port'); proto = w[1] === 'any' ? '' : w[1] || '';
    if (NUM.test(w[0])) dport = ports(w[0]) || bad('Bad port');
    else {
      if (/[,:]/.test(w[0])) bad('Port ranges must be numeric'); const p = service(w[0], proto);
      if (p) dport = p; else if (w[1] === undefined && /^[A-Za-z0-9][A-Za-z0-9 _.+-]*$/.test(w[0])) { if (/^[A-Z]/.test(w[0])) todo('ufw : profils d’application (« ' + w[0] + ' »)'); bad('Could not find a profile matching \'' + w[0] + '\''); } else bad('Bad port');
    }
  } else {
    if (a.length % 2) bad('Wrong number of arguments'); if (['from', 'to', 'in', 'out'].every(k => a.indexOf(k) < 0)) bad('Need \'to\' or \'from\' clause');
    const KEYS = ['proto', 'from', 'to', 'port', 'app', 'in', 'out'], n = k => a.filter(x => x === k).length;
    if (n('to') > 1 || n('from') > 1 || n('proto') > 1 || n('port') > 2 || n('in') > 1 || n('out') > 1) bad('Improper rule syntax'); if (n('app')) todo('ufw : profils d’application (app)');
    const pi = a.indexOf('proto'), pr = pi >= 0 && pi % 2 === 0 ? a[pi + 1] : ''; let loc = '';
    for (let i = 0; i < a.length; i += 2) {
      const k = a[i], v = a[i + 1]; if (KEYS.indexOf(k) < 0) bad('Invalid token \'' + k + '\'');
      if (k === 'proto') { if (['tcp', 'udp', 'any'].indexOf(v) < 0) { if (['ah', 'esp', 'ipv6', 'igmp', 'gre', 'vrrp'].indexOf(v) >= 0) todo('ufw proto ' + v); bad('Unsupported protocol \'' + v + '\''); } proto = v === 'any' ? '' : v; }
      else if (k === 'in' || k === 'out') { if (!/^[A-Za-z0-9_.+-]{1,15}$/.test(v)) bad('Bad interface name'); R.ifc = v; }
      else if (k === 'from') { R.from = addr(v, 'source'); R.warn = R.warn || changed(v, R.from); loc = 'src'; } else if (k === 'to') { R.dst = addr(v, 'destination'); R.warn = R.warn || changed(v, R.dst); loc = 'dst'; }
      else { if (!loc) bad('Need \'from\' or \'to\' with \'port\''); let p; if (NUM.test(v)) p = ports(v); else { if (/[,:]/.test(v)) bad('Port ranges must be numeric'); p = service(v, pr === 'any' ? '' : pr); } if (!p) bad('Bad port \'' + v + '\''); if (loc === 'src') R.sport = p; else dport = p; }
    }
    both = !R.from && !R.dst;
  }
  if (!proto && svcProto && svcProto !== 'any') proto = svcProto;
  if (!proto && (multi(dport) || multi(R.sport))) bad('Must specify \'tcp\' or \'udp\' with multiple ports');
  return Object.assign(R, { to: (dport || 'Anywhere') + (proto ? '/' + proto : ''), both });
}
const changed = (typed, got) => !!got && /\/\d+$/.test(typed) && typed.toLowerCase() !== got && !/\/32$/.test(typed);

/* ------------------------------------------------------------------ règles */
const norm = r => ({ to: r.to || 'Anywhere', from: r.from && r.from !== 'Anywhere' ? r.from : '', dst: r.dst || '', sport: r.sport || '', ifc: r.ifc || '', dir: r.dir || 'in' });
const key = r => JSON.stringify(norm(r)), same = (a, b) => key(a) === key(b);
const deed = r => [r.action, r.log || '', r.comment || ''].join('\n'), act = r => [r.action, r.log || ''].join('\n');
const any = r => !norm(r).from && !norm(r).dst;
const v4 = d => d.ufw.rules.filter(r => r.fam !== 6), v6 = d => d.ufw.rules.filter(r => r.fam !== 4 && any(r));
/* remet les deux listes en une : une règle identique dans les deux familles reste un seul objet, dans l'ordre de chacune */
function store(d, l4, l6) {
  const out = []; let at = 0; const put = (r, fam) => { const o = Object.assign({}, r); delete o.fam; if (fam) o.fam = fam; out.push(o); };
  l4.forEach(r => { const j = any(r) ? l6.findIndex((x, i) => i >= at && same(x, r) && deed(x) === deed(r)) : -1; if (j < 0) return put(r, any(r) ? 4 : 0); while (at < j) put(l6[at++], 6); put(r, 0); at = j + 1; });
  while (at < l6.length) put(l6[at++], 6); d.ufw.rules.splice(0, d.ufw.rules.length, ...out);
}
/* une règle dans une liste (une famille) : { list, msg } */
function place(d, list, rule, pos, remove, six) {
  const on = d.ufw.enabled, tail = six ? ' (v6)' : ''; const has = list.findIndex(x => same(x, rule)); const say = t => (on ? t : 'Rules updated') + tail;
  if (remove) { const i = has >= 0 && act(list[has]) === act(rule) && (!rule.comment || rule.comment === list[has].comment) ? has : -1; return i < 0 ? { list, msg: 'Could not delete non-existent rule' + tail } : { list: list.filter((x, k) => k !== i), msg: say('Rule deleted') }; }
  if (pos > 0 && has >= 0) return { list, msg: 'Skipping inserting existing rule' + tail };
  if (has >= 0) return deed(list[has]) === deed(rule) ? { list, msg: 'Skipping adding existing rule' + tail } : { list: list.map((x, k) => (k === has ? rule : x)), msg: say('Rule updated') };
  return pos > 0 ? { list: list.slice(0, pos - 1).concat([rule], list.slice(pos - 1)), msg: say('Rule inserted') } : { list: list.concat([rule]), msg: say('Rule added') };
}
/* place d'une règle dans l'autre famille : celle de sa jumelle, 0 si elle n'en a pas */
const twin = (from, to, pos) => { const r = from[pos - 1]; return r ? to.findIndex(x => same(x, r) && deed(x) === deed(r)) + 1 : 0; };
function apply(d, p, action, pos, remove) {
  const rule = { to: p.to, from: p.from || 'Anywhere', action }; ['dst', 'sport', 'ifc', 'log', 'comment'].forEach(k => { if (p[k]) rule[k] = p[k]; }); if (p.dir === 'out') rule.dir = 'out';
  let l4 = v4(d), l6 = v6(d); const n4 = l4.length, wrong = () => bad('Invalid position \'' + pos + '\''); if (pos > n4 + l6.length) wrong();
  if (!p.both) { if (pos > n4) wrong(); const x = place(d, l4, rule, pos < 0 ? (n4 ? 1 : 0) : pos, remove, false); store(d, x.list, l6); return [x.msg]; }
  const p4 = pos < 0 ? (n4 ? 1 : 0) : pos > n4 ? twin(l6, l4, pos - n4) : pos; const x4 = place(d, l4, rule, p4, remove, false); l4 = x4.list;
  let p6 = 0; if (pos < 0) p6 = l6.length ? 1 : 0; else if (pos > 0) p6 = pos + 1 > l4.length ? pos + 1 - l4.length : twin(l4, l6, pos + 1);
  if (p6 > l6.length) { store(d, l4, l6); return { bad: p6 }; }   /* comme le vrai : la règle IPv4 est déjà enregistrée */ const x6 = place(d, l6, rule, p6, remove, true); store(d, l4, x6.list); return [x4.msg, x6.msg];
}

/* ------------------------------------------------------------------ affichage */
const parts = r => { const n = norm(r), m = n.to.split('/'); return Object.assign(n, { dport: m[0] === 'Anywhere' ? '' : m[0], proto: m[1] || '' }); };
function text(r, six) {
  const n = parts(r), v = six ? ' (v6)' : '', on = n.ifc ? ' on ' + n.ifc : ''; const pr = () => (n.proto ? '/' + n.proto : '');
  /* le protocole se lit à côté d'un port ; sans port, à côté de l'adresse donnée (ou des deux quand il n'y en a aucune) */
  const side = (ip, port, oip, oport) => { let t = ip; if (port) t = (t ? t + ' ' : '') + port + pr(); else { t = t || 'Anywhere'; if (!oport && (ip || !oip)) t += pr(); } return ip ? t : t + v; };
  return { to: side(n.dst, n.dport, n.from, n.sport) + (n.dir === 'out' ? '' : on), from: side(n.from, n.sport, n.dst, n.dport) + (n.dir === 'out' ? on : '') };
}
/* la règle telle qu'on la taperait (delete N, show added) */
function command(r) {
  const n = parts(r); const cm = r.comment ? ' comment \'' + r.comment + '\'' : '', log = r.log ? ' ' + r.log : ''; let t = r.action.toLowerCase();
  if (!n.dst && !n.from && !n.sport && !n.ifc && n.dport) return t + (n.dir === 'out' ? ' out' : '') + log + ' ' + n.to + cm;
  t += (n.ifc ? ' ' + n.dir + ' on ' + n.ifc : n.dir === 'out' ? ' out' : '') + log; const has = n.from || n.sport || n.dst || n.dport;
  if (n.from || n.sport) t += ' from ' + (n.from || 'any') + (n.sport ? ' port ' + n.sport : ''); if (n.dst || n.dport) t += ' to ' + (n.dst || 'any') + (n.dport ? ' port ' + n.dport : ''); if (!has && !n.ifc) t += ' to any';
  return t + (n.proto ? ' proto ' + n.proto : '') + cm;
}
const rows = d => v4(d).map(rl => ({ rl, six: false })).concat(v6(d).map(rl => ({ rl, six: true })));
function status(d, o, verbose, numbered) {
  const u = d.ufw; if (!u.enabled) { o.l('Status: inactive'); return; } o.l('Status: active');
  if (verbose) { const lv = u.logging === undefined ? 'low' : u.logging; o.l('Logging: ' + (lv === 'off' ? 'off' : 'on (' + lv + ')')); o.l('Default: ' + u.defaultIn + ' (incoming), ' + (u.defaultOut || 'allow') + ' (outgoing), disabled (routed)'); o.l('New profiles: skip'); }
  const all = rows(d); if (!all.length) return; const pre = numbered ? '     ' : '', cols = (a, b, c) => B.padR(a, 26) + ' ' + B.padR(b, 12) + c;
  const line = (x, i) => { const t = text(x.rl, x.six), out = x.rl.dir === 'out', at = []; if (x.rl.log) at.push(x.rl.log); if (out && numbered) at.push('out'); return ((numbered ? '[' + B.padL(i + 1, 2) + '] ' : '') + cols(t.to, x.rl.action + (out ? ' OUT' : verbose || numbered ? ' IN' : ''), B.padR(t.from, 26) + (at.length ? ' (' + at.join(', ') + ')' : '') + (x.rl.comment ? ' # ' + x.rl.comment : ''))).trimEnd(); };
  o.blank(); o.l(pre + cols('To', 'Action', 'From')); o.l(pre + cols('--', '------', '----'));
  if (numbered) all.forEach((x, i) => o.l(line(x, i))); else { const i = all.filter(x => x.rl.dir !== 'out'), q = all.filter(x => x.rl.dir === 'out'); i.forEach(x => o.l(line(x))); if (i.length && q.length) o.blank(); q.forEach(x => o.l(line(x))); }
  o.blank();
}

/* ------------------------------------------------------------------ la commande */
const POL = ['allow', 'deny', 'reject'], ACT = ['allow', 'deny', 'reject', 'limit'], DIRS = { incoming: 'incoming', input: 'incoming', outgoing: 'outgoing', output: 'outgoing', routed: 'routed', forward: 'routed' };
S.ufw = (s, a, o, r) => {
  const d = s.d; if (!d.ufw) { o.l('ufw: command not found', 'e'); return 127; }
  const u = d.ufw, force = a[0] === '--force', args = a.slice(force ? 1 : 0), verb = String(args[0] || '').toLowerCase(); const touch = () => { r.mutated = true; s.env.touch('ufw'); };
  const root = () => { if (s.euser() !== 'root') bad('You need to be root to run this script'); };
  /* la question sur les connexions SSH n'est posée qu'à travers SSH ; seuls « y » et « yes » valent oui */
  const sure = (q, go) => { r.ask = { prompt: q + ' (y|n)? ', echo: true, cb: l => (/^\s*(y|yes)\s*$/i.test(l) ? (r.mutated = true, go()) : { out: [L('Aborted')] }) }; };
  const done = (go, q) => { if (q) sure(q, go); else o.lines.push(...go().out); };
  try {
    if (!args.length) { o.l('ERROR: not enough args', 'e'); HELP.forEach(x => o.l(x)); return 1; }
    if (verb === '--dry-run') todo('ufw --dry-run'); if (verb === 'app') todo('ufw app'); if (verb === 'route') todo('ufw route');
    if (['help', '--help', '-h'].indexOf(verb) >= 0) { HELP.forEach(x => o.l(x)); return 0; }
    if (verb === 'version' || verb === '--version') { o.l('ufw 0.36.2'); o.l('Copyright 2008-2023 Canonical Ltd.'); return 0; }
    const num = /^-?\d+$/.test(args[1] || '');
    if (['enable', 'disable', 'reload', 'reset'].indexOf(verb) >= 0 && args.length > 1) usage();
    if (verb === 'status') { if (args.length > 2 || (args[1] && ['verbose', 'numbered'].indexOf(args[1]) < 0)) usage(); root(); status(d, o, args[1] === 'verbose', args[1] === 'numbered'); return 0; }
    if (verb === 'show') { if (args.length !== 2) usage(); if (args[1] !== 'added') { if (['raw', 'builtins', 'before-rules', 'user-rules', 'after-rules', 'logging-rules', 'listening'].indexOf(args[1]) >= 0) todo('ufw show ' + args[1]); usage(); } root();
      o.l('Added user rules (see \'ufw status\' for running firewall):'); const seen = new Set(rows(d).map(x => command(x.rl))); if (!seen.size) o.l('(None)'); seen.forEach(x => o.l('ufw ' + x)); return 0; }
    if (verb === 'enable') { root(); done(() => { u.enabled = true; touch(); return { out: [L('Firewall is active and enabled on system startup')] }; }, !force && s.remote ? 'Command may disrupt existing ssh connections. Proceed with operation' : ''); return 0; }
    if (verb === 'disable') { root(); u.enabled = false; touch(); o.l('Firewall stopped and disabled on system startup'); return 0; }
    if (verb === 'reload') { root(); if (u.enabled) touch(); o.l(u.enabled ? 'Firewall reloaded' : 'Firewall not enabled (skipping reload)'); return 0; }
    if (verb === 'reset') {
      root();
      const go = () => { const x = stamp(s); u.rules = []; u.enabled = false; touch(); return { out: FILES.map(f => L('Backing up \'' + f + '\' to \'/etc/ufw/' + f + '.' + x + '\'')) }; };
      if (!force && s.remote) o.l('Resetting all rules to installed defaults. This may disrupt existing ssh'); done(go, force ? '' : s.remote ? 'connections. Proceed with operation' : 'Resetting all rules to installed defaults. Proceed with operation'); return 0;
    }
    if (verb === 'default') {
      const dir = args[2] === undefined ? 'incoming' : DIRS[args[2].toLowerCase()], pol = String(args[1] || '').toLowerCase(); if (args.length > 3 || POL.indexOf(pol) < 0 || !dir) usage(); if (dir === 'routed') todo('ufw default … routed'); root();
      if (dir === 'incoming') u.defaultIn = pol; else u.defaultOut = pol; touch(); o.l('Default ' + dir + ' policy changed to \'' + pol + '\''); o.l('(be sure to update your rules accordingly)'); return 0;
    }
    if (verb === 'logging') { const lv = String(args[1] || '').toLowerCase(); if (args.length !== 2 || ['on', 'off', 'low', 'medium', 'high', 'full'].indexOf(lv) < 0) usage(); root(); u.logging = lv === 'on' ? 'low' : lv; touch(); o.l(lv === 'off' ? 'Logging disabled' : 'Logging enabled'); return 0; }
    if (verb === 'delete' && num) {
      root(); const n = +args[1], x = rows(d)[n - 1]; if (!x) bad('Could not find rule \'' + (n < 0 ? '' : n) + '\'');
      const go = () => { store(d, x.six ? v4(d) : v4(d).filter(y => y !== x.rl), x.six ? v6(d).filter(y => y !== x.rl) : v6(d)); touch(); return { out: [L((u.enabled ? 'Rule deleted' : 'Rules updated') + (x.six ? ' (v6)' : ''))] }; };
      if (!force) { o.l('Deleting:'); o.l(' ' + command(x.rl)); } done(go, force ? '' : 'Proceed with operation'); return 0;
    }
    let rest = args.slice(1), pos = 0, action = verb; const remove = verb === 'delete' && args.length > 1;
    if (remove) { action = rest[0]; rest = rest.slice(1); } else if (verb === 'insert') { if (args.length < 4) usage(); if (args[1] === '0' || args[1] === '-1') bad('Cannot insert rule at position \'' + args[1] + '\''); pos = args[1]; action = rest[1]; rest = rest.slice(2); } else if (verb === 'prepend') { pos = -1; action = rest[0]; rest = rest.slice(1); }
    if (ACT.indexOf(action) < 0 || !rest.length) usage(); const p = parse(rest); if (pos && pos !== -1) { if (!/^\d+$/.test(pos)) bad('Insert position \'' + pos + '\' is not a valid position'); pos = +pos; }
    root(); const before = JSON.stringify(u.rules), msg = apply(d, p, action.toUpperCase(), pos, remove); if (JSON.stringify(u.rules) !== before) touch(); if (msg.bad) bad('Invalid position \'' + msg.bad + '\''); if (p.warn) o.l('WARN: Rule changed after normalization', 'e'); msg.forEach(x => o.l(x)); return 0;
  } catch (x) {
    if (x instanceof Todo) { o.l(B.note(x.message), 'w'); return 1; } if (x instanceof Usage) { o.l('ERROR: Invalid syntax', 'e'); HELP.forEach(y => o.l(y)); return 1; }
    if (x instanceof Bad) { o.l('ERROR: ' + x.message, 'e'); return 1; } throw x;
  }
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
