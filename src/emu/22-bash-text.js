/* ============================================================================
   Debian 13 — outils de texte et de fichiers (coreutils, grep, sed, awk) : options, messages d'erreur et mises en forme
   calés sur les relevés du vrai Debian 13.8 (tests/lx-debian13.js les rejoue sans la machine).
   Règle : une option qui n'existe pas donne l'erreur du vrai programme ; une option réelle non modélisée le dit (« non gérée »),
   elle n'est jamais ignorée en silence.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, LX = SIM.lx; const E = SIM.emu, B = E.lx, C = B.cmds;
const bytes = B.byteLen;

/* options réelles (« commande --help » sur Debian 13.8) : courtes | longues */
const REAL = {
  ls: "1ABCDFGHILNQRSTUXZabcdfghiklmnopqrstuvwx|all almost-all author block-size classify color context dereference dereference-command-line dereference-command-line-symlink-to-dir directory dired escape file-type format full-time group-directories-first help hide hide-control-chars human-readable hyperlink ignore ignore-backups indicator-style inode kibibytes literal no-group numeric-uid-gid quote-name quoting-style recursive reverse show-control-chars si size sort tabsize time time-style version width zero",
  cp: "HLPRSTZabdfilnprstuvx|archive attributes-only backup context copy-contents debug dereference force help interactive keep-directory-symlink link no-clobber no-dereference no-preserve no-target-directory one-file-system parents preserve recursive reflink remove-destination sparse strip-trailing-slashes suffix symbolic-link target-directory update verbose version",
  mv: "STZbfintuv|backup context debug exchange force help interactive no-clobber no-copy no-target-directory strip-trailing-slashes suffix target-directory update verbose version",
  rm: "IRdfirv|dir force help interactive no-preserve-root one-file-system preserve-root recursive verbose version",
  mkdir: "Zmpv|context help mode parents verbose version",
  rmdir: "pv|help ignore-fail-on-non-empty parents verbose version",
  touch: "acdfhmrt|date help no-create no-dereference reference time version",
  ln: "FLPSTbdfinrstv|backup directory force help interactive logical no-dereference no-target-directory physical relative suffix symbolic target-directory verbose version",
  cat: "AETbenstuv|help number number-nonblank show-all show-ends show-nonprinting show-tabs squeeze-blank version",
  head: "cnqvz|bytes help lines quiet silent verbose version zero-terminated",
  tail: "Fcfnqsvz|bytes follow help lines max-unchanged-stats pid quiet retry silent sleep-interval verbose version zero-terminated",
  wc: "Lclmw|bytes chars files0-from help lines max-line-length total version words",
  sort: "CMRSTVbcdfghikmnorstuz|batch-size buffer-size check compress-program debug dictionary-order field-separator files0-from general-numeric-sort help human-numeric-sort ignore-case ignore-leading-blanks ignore-nonprinting key merge month-sort numeric-sort output parallel random-sort random-source reverse sort stable temporary-directory unique version version-sort zero-terminated",
  uniq: "Dcdfisuwz|all-repeated check-chars count group help ignore-case repeated skip-chars skip-fields unique version zero-terminated",
  cut: "Mbcdfnsz|bytes characters complement delimiter fields help only-delimited output-delimiter version zero-terminated",
  tr: "Ccdst|complement delete help squeeze-repeats truncate-set1 version",
  tee: "aip|append help ignore-interrupts output-error version",
  sed: "Eefilnrsuz|debug expression file follow-symlinks help in-place line-length null-data posix quiet regexp-extended sandbox separate silent unbuffered version",
  grep: "ABCDEFGHILPRTUVZabcdefhilmnoqrsvwxz|after-context basic-regexp before-context binary binary-files byte-offset color colour context count dereference-recursive devices directories exclude exclude-dir exclude-from extended-regexp file files-with-matches files-without-match fixed-strings group-separator help ignore-case include initial-tab invert-match label line-buffered line-number line-regexp max-count no-filename no-group-separator no-ignore-case no-messages null null-data only-matching perl-regexp quiet recursive regexp silent text version with-filename word-regexp",
  stat: "Lcft|cached dereference file-system help printf terse version",
  chmod: "HLPRcfhv|changes dereference help no-dereference no-preserve-root preserve-root quiet recursive reference silent verbose version",
  chown: "HLPRcfhv|changes dereference from help no-dereference no-preserve-root preserve-root quiet recursive reference silent verbose version",
  chgrp: "HLPRcfhv|changes dereference from help no-dereference no-preserve-root preserve-root quiet recursive reference silent verbose version",
  du: "0BDHLPSXabcdhklmstx|all apparent-size block-size bytes count-links dereference dereference-args exclude exclude-from files0-from help human-readable inodes max-depth no-dereference null one-file-system separate-dirs si summarize threshold time time-style total version",
  df: "BHPTahikltvx|all block-size exclude-type help human-readable inodes local no-sync output portability print-type si sync total type version",
  date: "IRdfrsu|date debug file help iso-8601 reference resolution rfc-3339 rfc-email set universal utc version",
  uname: "aimnoprsv|all hardware-platform help kernel-name kernel-release kernel-version machine nodename operating-system processor version",
  nproc: "|all help ignore version",
  whoami: "|help version",
  id: "GZagnruz|context group groups help name real user version zero",
  groups: "|help version",
  sleep: "|help version",
  basename: "asz|help multiple suffix version zero",
  dirname: "z|help version zero",
  readlink: "efmnqsvz|canonicalize canonicalize-existing canonicalize-missing help no-newline quiet silent verbose version zero",
  realpath: "LPemqsz|canonicalize-existing canonicalize-missing help logical no-symlinks physical quiet relative-base relative-to strip version zero",
  truncate: "cors|help io-blocks no-create reference size version",
  seq: "fsw|equal-width format help separator version",
  nl: "bdfhilnpsvw|body-numbering footer-numbering header-numbering help join-blank-lines line-increment no-renumber number-format number-separator number-width section-delimiter starting-line-number version",
  tac: "brs|before help regex separator version",
  rev: "0Vh|help version zero",
  paste: "dsz|delimiters help serial version zero-terminated",
  base64: "diw|decode help ignore-garbage version wrap",
  env: "0CSaiuv|argv0 block-signal chdir debug default-signal help ignore-environment ignore-signal list-signal-handling null split-string unset version",
  gzip: "19LNSVcdfhklnqrtv|best decompress fast force help keep license list name no-name quiet recursive rsyncable stdout suffix synchronous test verbose version",
  gunzip: "NScfklnqrtv|force help keep list name no-name quiet recursive stdout suffix synchronous test verbose version",
  zcat: "Sflqrtv|force help list quiet recursive suffix synchronous test verbose version",
  mktemp: "dpqtu|directory dry-run help quiet suffix tmpdir version",
  tar: "ABCFGHIJKLMNOPRSTUVWXZabcdfghijklmnoprstuvwxz|",
  md5sum: "bctwz|binary check help ignore-missing quiet status strict tag text version warn zero",
  sha256sum: "bctwz|binary check help ignore-missing quiet status strict tag text version warn zero"
};
const NOTE = what => U.av('lx-unsupported', 'Commande réelle non gérée par le simulateur : ') + what + '.';
const tryHelp = n => 'Try \'' + n + ' --help\' for more information.';
/* spec : lettres gérées, « : » si l'option prend une valeur ; long : { 'human-readable': 'h' } ; retour { o, rest } ou null (message affiché, statut posé) */
function getopt(name, a, spec, long, o, r, fail) {
  const has = {}; for (let i = 0; i < spec.length; i++) if (spec[i] !== ':') has[spec[i]] = spec[i + 1] === ':' ? 2 : 1;
  const real = (REAL[name] || '|').split('|'), longs = real[1].split(' '); const out = { o: {}, rest: [] }; const bad = (t, k) => { t.forEach(x => o.l(x, k || 'e')); r.status = fail || 1; r.ok = false; return null; };
  const set = (k, v) => { if (k === 'e' && out.o.e !== undefined && has[k] === 2) out.o.e.push(v); else out.o[k] = k === 'e' && has[k] === 2 ? [v] : v; (out.order = out.order || []).push(k); };
  for (let i = 0; i < a.length; i++) {
    const x = a[i]; if (x === '--') { out.rest = out.rest.concat(a.slice(i + 1)); break; } if (x[0] !== '-' || x === '-') { out.rest.push(x); continue; }
    if (x[1] === '-') {
      const eq = x.indexOf('='), nm = x.slice(2, eq < 0 ? undefined : eq); let k = long && long[nm]; if (k) { const need = has[k] === 2; if (need && eq < 0 && a[i + 1] === undefined) return bad([name + ': option \'--' + nm + '\' requires an argument', tryHelp(name)]); set(k, need ? (eq < 0 ? a[++i] : x.slice(eq + 1)) : true); continue; }
      if (longs.indexOf(nm) >= 0) return bad([NOTE(name + ' --' + nm)], 'w'); return bad([name + ': unrecognized option \'' + x + '\'', tryHelp(name)]);
    }
    for (let j = 1; j < x.length; j++) {
      const c = x[j]; if (has[c] === 2) { const v = x.slice(j + 1) || a[++i]; if (v === undefined) return bad([name + ': option requires an argument -- \'' + c + '\'', tryHelp(name)]); set(c, v); break; }
      if (has[c]) { set(c, true); continue; } if (real[0].indexOf(c) >= 0) return bad([NOTE(name + ' -' + c)], 'w'); return bad([name + ': invalid option -- \'' + c + '\''].concat(name === 'grep' ? ['Usage: grep [OPTION]... PATTERNS [FILE]...'] : [], tryHelp(name)));
    }
  }
  return out;
}
B.getopt = getopt; B.tryHelp = tryHelp; B.note = NOTE;
const fileLines = t => t === '' ? [] : t.replace(/\n$/, '').split('\n');
/* contenu des fichiers (ou de l'entrée) : [{ name, text, stdin }] ; les erreurs sont affichées au format de la commande */
function inputs(s, name, files, st, o, r, msg) {
  const out = []; (files.length ? files : ['-']).forEach(f => {
    if (f === '-') { if (s.inDir) { o.l(name + (name === 'head' || name === 'tail' ? ': error reading \'standard input\'' : ': -') + ': Is a directory', 'e'); r.status = 1; return; } out.push({ name: files.length ? '-' : '', text: B.stdin(st), stdin: true }); return; }
    const x = s.readFile(s.abs(f)); if (x.err) { o.l(msg ? msg(f, x.err) : name + ': ' + f + ': ' + x.err, 'e'); r.status = r.status || 1; r.ok = false; return; } out.push({ name: f, text: x.text, abs: x.abs }); });
  return out;
}
const put = (o, text) => { const l = fileLines(text); l.forEach(x => o.l(x)); if (l.length && !/\n$/.test(text)) o.lines[o.lines.length - 1].j = true; };
B.stdin = st => { const l = st.in || []; return l.length ? l.join('\n') + (l.noeol ? '' : '\n') : ''; };

/* ------------------------------------------------------------------ expressions régulières : BRE / ERE → JavaScript */
const CLS = { alpha: 'A-Za-zÀ-ÖØ-öø-ÿ', digit: '0-9', alnum: 'A-Za-z0-9À-ÖØ-öø-ÿ', upper: 'A-ZÀ-ÖØ-Þ', lower: 'a-zß-öø-ÿ', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f', word: 'A-Za-z0-9_', print: ' -~', cntrl: '\\x00-\\x1f' };
B.regex = function (p, ext) {
  let out = '', i = 0, depth = 0, start = true;
  while (i < p.length) {
    const c = p[i];
    if (c === '[') { let j = i + 1; if (p[j] === '^') j++; if (p[j] === ']') j++; while (j < p.length && p[j] !== ']') { if (p[j] === '[' && /[:.=]/.test(p[j + 1] || '')) { const k = p.indexOf(p[j + 1] + ']', j + 2); j = k < 0 ? p.length : k + 2; } else j++; } if (j >= p.length) throw new Error('['); let b = p.slice(i + 1, j); const neg = b[0] === '^'; if (neg) b = b.slice(1); b = b.replace(/\\/g, '\\\\').replace(/\[:(\w+):\]/g, (m, n) => { if (!CLS[n]) throw new Error('class'); return CLS[n]; }).replace(/\[(?![:.=])/g, '\\[').replace(/^\]/, '\\]'); out += '[' + (neg ? '^' : '') + b + ']'; i = j + 1; start = false; continue; }
    if (c === '\\') { const n = p[i + 1]; if (n === undefined) throw new Error('\\'); i += 2;
      if (!ext && /[(){}|+?]/.test(n)) { if (n === '(') { depth++; out += '('; start = true; continue; } if (n === ')') { if (--depth < 0) throw new Error(')'); out += ')'; continue; } if (n === '|') { out += '|'; start = true; continue; } if (n === '{') { const m = p.slice(i).match(/^(\d*)(,?)(\d*)\\\}/); if (!m) throw new Error('{'); out += '{' + (m[1] || '0') + m[2] + m[3] + '}'; i += m[0].length; continue; } out += n; continue; }
      out += n === '<' || n === '>' ? '\\b' : /[wWsSbB1-9]/.test(n) ? '\\' + n : n.replace(/[.*+?^${}()|[\]\\\/-]/, '\\$&'); start = false; continue; }
    if (ext) { if (c === '(') { depth++; out += c; start = true; i++; continue; } if (c === ')') { if (--depth < 0) { depth = 0; out += '\\)'; } else out += c; i++; start = false; continue; } if (c === '|') { out += c; start = true; i++; continue; } if (c === '{' && !/^\{\d*,?\d*\}/.test(p.slice(i))) { out += '\\{'; i++; continue; } if (/[*+?]/.test(c) && start) { i++; continue; } }
    else { if (/[(){}|+?]/.test(c)) { out += '\\' + c; i++; start = false; continue; } if (c === '*' && start) { out += '\\*'; i++; start = false; continue; } if (c === '^' && !start) { out += '\\^'; i++; continue; } if (c === '$' && i < p.length - 1 && !/^\\[)|]/.test(p.slice(i + 1))) { out += '\\$'; i++; continue; } }
    out += c === '/' ? '\\/' : c; if (c !== '^') start = false; i++;
  }
  if (depth) throw new Error('('); return out;
};

/* ------------------------------------------------------------------ cat, head, tail, wc, tac, rev, nl */
C.cat = (s, a, o, r, st) => {
  const p = getopt('cat', a, 'nbsETAuv', { number: 'n', 'number-nonblank': 'b', 'squeeze-blank': 's', 'show-ends': 'E', 'show-tabs': 'T', 'show-all': 'A' }, o, r); if (!p) return; let k = 0, prev = false;
  inputs(s, 'cat', p.rest, st, o, r).forEach(f => { if (f.abs && f.abs === s.outAbs && f.text) { o.l('cat: ' + f.name + ': input file is output file', 'e'); r.status = 1; return; } fileLines(f.text).forEach(l => { if (p.o.s && l === '' && prev) return; prev = l === ''; let t = l; if (p.o.T || p.o.A) t = t.replace(/\t/g, '^I'); if (p.o.A) t = t.replace(/\r/g, '^M').replace(/[^\x00-\x7f]/g, c => B.utf8(c).map(b => 'M-' + (b - 128 < 32 ? '^' + String.fromCharCode(b - 64) : String.fromCharCode(b - 128))).join('')); if (p.o.E || p.o.A) t = t.replace(p.o.A ? /$/ : /\r?$/, m => (m ? '^M' : '') + '$'); if (p.o.b ? l !== '' : p.o.n) t = B.padL(++k, 6) + '\t' + t; o.l(t); }); if (f.text && !/\n$/.test(f.text) && o.lines.length) o.lines[o.lines.length - 1].j = true; });
};
function headTail(name) {
  return (s, a, o, r, st) => {
    a = a.map((x, i) => i === 0 && /^-\d+[qv]?$/.test(x) ? '-n' + x.slice(1) : name === 'tail' && i === 0 && /^\+\d+$/.test(x) ? '-n' + x : x);
    const p = getopt(name, a, name === 'tail' ? 'n:c:qvfFs:' : 'n:c:qv', { lines: 'n', bytes: 'c', quiet: 'q', silent: 'q', verbose: 'v', follow: 'f' }, o, r); if (!p) return; const byB = p.o.c !== undefined; const spec = String(byB ? p.o.c : p.o.n === undefined ? '10' : p.o.n);
    const m = spec.match(/^([+-]?)(\d+)([kKMG]?)$/); if (!m) { o.l(name + ': invalid number of ' + (byB ? 'bytes' : 'lines') + ': ‘' + spec + '’', 'e'); return 1; } const n = +m[2] * ({ k: 1024, K: 1024, M: 1048576, G: 1073741824 }[m[3]] || 1); const many = p.rest.length > 1; let shown = 0;
    const list = inputs(s, name, p.rest, st, o, r, (f, e) => e === 'Is a directory' ? name + ': error reading \'' + f + '\': Is a directory' : name + ': cannot open \'' + f + '\' for reading: ' + e);
    list.forEach(f => { if ((many && !p.o.q) || p.o.v) { if (shown) o.l(''); o.l('==> ' + (f.stdin ? 'standard input' : f.name) + ' <=='); } shown++; const pick = l => name === 'head' ? (m[1] === '-' ? l.slice(0, Math.max(0, l.length - n)) : l.slice(0, n)) : m[1] === '+' ? l.slice(Math.max(0, n - 1)) : n === 0 ? l.slice(0, 0) : l.slice(-n); if (byB) put(o, pick(f.text)); else pick(fileLines(f.text)).forEach(l => o.l(l)); });
    if ((p.o.f || p.o.F) && p.rest.length && list.length) { const abs = list[list.length - 1].abs; let seen = ((s.d.fs[abs] || {}).c || '').length; r.stream = { interval: 1000, next: () => { const nd = s.d.fs[abs]; if (!nd) return []; const c = nd.c || ''; if (c.length < seen) { seen = c.length; return []; } if (c.length === seen) { s.env.advance(1); return []; } const add = fileLines(c.slice(seen)); seen = c.length; return add.map(x => E.L(x)); }, stop: () => [] }; }
  };
}
C.head = headTail('head'); C.tail = headTail('tail');
C.wc = (s, a, o, r, st) => {
  const p = getopt('wc', a, 'lwcmL', { lines: 'l', words: 'w', bytes: 'c', chars: 'm', 'max-line-length': 'L' }, o, r); if (!p) return; const any = 'lwcmL'.split('').some(k => p.o[k]); const cols = 'lwmcL'.split('').filter(k => any ? p.o[k] : 'lwc'.indexOf(k) >= 0);
  const cnt = t => ({ l: (t.match(/\n/g) || []).length, w: t.trim() ? t.trim().split(/\s+/).length : 0, c: bytes(t), m: Array.from(t).length, L: Math.max(0, ...fileLines(t).map(x => x.length)) });
  const errs = []; const got = {}; inputs(s, 'wc', p.rest, st, { l: t => errs.push(t) }, r).forEach(f => { got[f.name] = cnt(f.text); }); const names = p.rest.length ? p.rest : ['']; const size = names.reduce((t, f) => t + (got[f] ? got[f].c : 0), 0);
  const w = cols.length === 1 && names.length === 1 ? 1 : !p.rest.length && !s.fromFile ? 7 : Math.max(1, String(size).length); const tot = { l: 0, w: 0, c: 0, m: 0, L: 0 }; const row = (x, n) => o.l(cols.map(k => B.padL(x[k], w)).join(' ') + (n ? ' ' + n : ''));
  names.forEach(f => { if (!got[f]) { const e = errs.shift(); if (e) o.l(e, 'e'); return; } row(got[f], f); Object.keys(tot).forEach(k => { tot[k] = k === 'L' ? Math.max(tot[k], got[f][k]) : tot[k] + got[f][k]; }); }); if (names.length > 1) row(tot, 'total');
};
C.tac = (s, a, o, r, st) => { const p = getopt('tac', a, '', {}, o, r); if (!p) return; inputs(s, 'tac', p.rest, st, o, r, (f, e) => 'tac: failed to open \'' + f + '\' for reading: ' + e).forEach(f => fileLines(f.text).reverse().forEach(l => o.l(l))); };
C.rev = (s, a, o, r, st) => { const p = getopt('rev', a, '', {}, o, r); if (!p) return; inputs(s, 'rev', p.rest, st, o, r, (f, e) => 'rev: cannot open ' + f + ': ' + e).forEach(f => fileLines(f.text).forEach(l => o.l(Array.from(l).reverse().join('')))); };
C.nl = (s, a, o, r, st) => { const p = getopt('nl', a, 'b:w:s:v:', { 'body-numbering': 'b', 'number-width': 'w', 'number-separator': 's', 'starting-line-number': 'v' }, o, r); if (!p) return; let k = p.o.v === undefined ? 1 : +p.o.v; const w = +(p.o.w || 6), sep = p.o.s === undefined ? '\t' : p.o.s; inputs(s, 'nl', p.rest, st, o, r).forEach(f => fileLines(f.text).forEach(l => o.l(p.o.b === 'n' || (l === '' && p.o.b !== 'a') ? ' '.repeat(w + 1) + l : B.padL(k++, w) + sep + l))); };

/* ------------------------------------------------------------------ grep */
C.grep = (s, a, o, r, st) => {
  a = a.map(x => /^-\d+$/.test(x) ? '-C' + x.slice(1) : x); const p = getopt('grep', a, 'ivnclLrREFGwxqsHhoe:f:m:A:B:C:Ia', { 'ignore-case': 'i', 'invert-match': 'v', 'line-number': 'n', count: 'c', 'files-with-matches': 'l', 'files-without-match': 'L', recursive: 'r', 'extended-regexp': 'E', 'fixed-strings': 'F', 'word-regexp': 'w', 'line-regexp': 'x', quiet: 'q', silent: 'q', 'no-messages': 's', 'with-filename': 'H', 'no-filename': 'h', 'only-matching': 'o', regexp: 'e', file: 'f', 'max-count': 'm', 'after-context': 'A', 'before-context': 'B', context: 'C' }, o, r = r, 2);
  if (!p) return; const O = p.o, rest = p.rest.slice(); let pats = O.e ? O.e.slice() : []; if (O.f !== undefined) { const x = s.readFile(s.abs(O.f)); if (x.err) { o.l('grep: ' + O.f + ': ' + x.err, 'e'); return 2; } pats = pats.concat(fileLines(x.text)); }
  if (!pats.length && O.f === undefined) { if (!rest.length) { o.l('Usage: grep [OPTION]... PATTERNS [FILE]...', 'e'); o.l(tryHelp('grep'), 'e'); return 2; } pats = rest.shift().split('\n'); }
  let re; try { const src = pats.map(x => O.F ? x.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') : B.regex(x, O.E)).map(x => O.x ? '^(?:' + x + ')$' : O.w ? '(?<![A-Za-z0-9_])(?:' + x + ')(?![A-Za-z0-9_])' : x).join('|'); re = new RegExp(pats.length ? src : '$^', O.i ? 'iu' : 'u'); } catch (e) { try { re = null; if (!/^[[({)\\]$|^class$/.test(e.message)) re = new RegExp(pats.map(x => O.F ? x : B.regex(x, O.E)).join('|'), O.i ? 'i' : ''); } catch (e2) { re = null; } if (!re) { o.l('grep: ' + ({ '[': pats[0] === '[' ? 'Invalid regular expression' : 'Unmatched [, [^, [:, [., or [=', '(': 'Unmatched ( or \\(', ')': 'Unmatched ) or \\)', '{': 'Unmatched \\{', '\\': 'Trailing backslash', class: 'Invalid character class name' }[e.message] || 'Invalid regular expression'), 'e'); return 2; } }
  if (O.E && /^[*+?]/.test(pats[0] || '') && !O.F) o.l('grep: warning: ' + pats[0][0] + ' at start of expression', 'e');
  let any = false, bad = 0; const rec = O.r || O.R; const err = t => { bad = 2; if (!O.s) o.l(t, 'e'); }; const A = +(O.A || O.C || 0), Bf = +(O.B || O.C || 0), ctx = O.A !== undefined || O.B !== undefined || O.C !== undefined; let blocks = 0;
  const all = new RegExp(re.source, re.flags + 'g');
  const scan = (lines, label, name) => { let n = 0, lastShown = -1; const pre = (k, sep) => (name ? label + sep : '') + (O.n ? k + 1 + sep : ''); const max = O.m === undefined ? Infinity : +O.m; let tail = -1;
    for (let k = 0; k < lines.length; k++) { const hit = re.test(lines[k]) !== !!O.v; if (hit && n < max) { n++; any = true; if (O.q) return; if (O.c || O.l || O.L) continue; if (O.o) { if (!O.v) (lines[k].match(all) || []).filter(x => x !== '').forEach(x => o.l(pre(k, ':') + x)); continue; } if (ctx) { const from = Math.max(lastShown + 1, k - Bf); if (blocks && (lastShown < 0 || from > lastShown + 1)) o.l('--'); blocks++; for (let q = from; q < k; q++) o.l(pre(q, '-') + lines[q]); tail = k + A; } o.l(pre(k, ':') + lines[k]); lastShown = k; } else if (ctx && k <= tail) { o.l(pre(k, '-') + lines[k]); lastShown = k; } }
    if (O.q) return; if (O.c) o.l((name ? label + ':' : '') + n); if (O.l && n) o.l(label); if (O.L && !n) { o.l(label); any = true; } };
  const walk = (abs, shown, top) => { const n = s.d.fs[abs]; if (!n && abs !== '/') return err('grep: ' + shown + ': No such file or directory'); if (!n || n.t === 'd') { if (!rec) return err('grep: ' + shown + ': Is a directory'); if (!s.can(abs, 'r').ok) return err('grep: ' + shown + ': Permission denied'); LX.list(s.d, abs).forEach(nm => { const q = LX.norm(nm, abs); if (s.d.fs[q].t === 'l' && !O.R) return; walk(LX.resolve(s.d, q), (shown === '' ? '' : shown.replace(/\/$/, '') + '/') + nm); }); return; } const x = s.readFile(abs); if (x.err) return err('grep: ' + shown + ': ' + x.err); scan(fileLines(x.text), shown, O.H || (!O.h && (rest.length > 1 || rec && !(top && rest.length === 1)))); };
  if (!rest.length && !rec) scan(st.in || [], '(standard input)', O.H); else if (!rest.length) walk(s.cwd, ''); else rest.forEach(t => t === '-' ? scan(st.in || [], '(standard input)', rest.length > 1 && !O.h) : walk(LX.resolve(s.d, s.abs(t)), t, true));
  return bad && !(O.q && any) ? 2 : any ? 0 : 1;
};
C.egrep = (s, a, o, r, st) => { o.l('egrep: warning: egrep is obsolescent; using grep -E', 'e'); return C.grep(s, ['-E'].concat(a), o, r, st); }; C.fgrep = (s, a, o, r, st) => { o.l('fgrep: warning: fgrep is obsolescent; using grep -F', 'e'); return C.grep(s, ['-F'].concat(a), o, r, st); };

/* ------------------------------------------------------------------ sort, uniq, cut, tr, tee, paste, comm */
/* ordre de la locale en_US.UTF-8 : lettres et chiffres d'abord, sans tenir compte de la casse ni de la ponctuation, puis départage */
const loc = (x, y) => { const f = z => z.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(); const p = f(x), q = f(y); if (p !== q) return p < q ? -1 : 1; if (x === y) return 0; const u = x.toLowerCase(), v = y.toLowerCase(); if (u !== v) return u < v ? -1 : 1; return x > y ? -1 : 1; };
const numOf = x => { const m = x.match(/^\s*(-?\d*\.?\d*)/); return parseFloat(m[1]) || 0; }; const humOf = x => { const m = x.match(/^\s*(-?[\d.]+)([KMGTPE]?)/i); return m ? parseFloat(m[1]) * Math.pow(1024, ' KMGTPE'.indexOf((m[2] || ' ').toUpperCase())) : 0; };
C.sort = (s, a, o, r, st) => {
  const keys = []; const ks = []; for (let i = 0; i < a.length; i++) { const m = a[i].match(/^-([a-zA-Z]*)k(.*)$/); if (m && a[i][1] !== '-') { if (m[1]) ks.push('-' + m[1]); keys.push(m[2] || a[++i]); } else ks.push(a[i]); }
  const p = getopt('sort', ks, 'rnuft:hbo:Vsc', { reverse: 'r', 'numeric-sort': 'n', unique: 'u', 'ignore-case': 'f', 'field-separator': 't', 'human-numeric-sort': 'h', output: 'o', 'version-sort': 'V' }, o, r, 2); if (!p) return; const O = p.o;
  const K = []; for (const k of keys) { const m = String(k).match(/^(\d+)(?:\.(\d+))?([bfhnrV]*)(?:,(\d+)(?:\.(\d+))?([bfhnrV]*))?$/); if (!m || +m[1] === 0) { o.l('sort: ' + (m ? '-: invalid field specification' : 'invalid number at field start') + ': ' + (m ? '' : 'invalid count at start of ') + '‘' + k + '’', 'e'); return 2; } K.push({ f: +m[1], c: +(m[2] || 1), ef: m[4] ? +m[4] : 0, ec: +(m[5] || 0), fl: (m[3] || '') + (m[6] || '') }); }
  let L = []; const list = inputs(s, 'sort', p.rest, st, o, r, (f, e) => 'sort: ' + (e === 'Is a directory' ? 'read failed: ' : 'cannot read: ') + f + ': ' + e); if (r.status) return 2; list.forEach(f => { L = L.concat(fileLines(f.text)); });
  const field = (l, k) => { const F = O.t !== undefined ? l.split(O.t) : l.match(/\s*\S+/g) || []; const sep = O.t !== undefined ? O.t : ''; return F.slice(k.f - 1, k.ef || undefined).join(sep).slice(k.c - 1); };
  const cmp1 = (x, y, fl) => /h/.test(fl) ? humOf(x) - humOf(y) : /n/.test(fl) ? numOf(x) - numOf(y) : /V/.test(fl) ? x.localeCompare(y, 'en', { numeric: true }) : /f/.test(fl) ? loc(x.toLowerCase(), y.toLowerCase()) : loc(x, y); const glob = ['r', 'n', 'f', 'h', 'V'].filter(x => O[x]).join('');
  const keyCmp = (x, y) => { for (const k of K) { const fl = k.fl || glob; const c = cmp1(field(x, k), field(y, k), fl); if (c) return /r/.test(fl) ? -c : c; } if (!K.length) { const c = cmp1(x, y, glob); if (c) return O.r ? -c : c; } return 0; };
  const cmp = (x, y) => keyCmp(x, y) || (O.s || O.u ? 0 : (O.r ? -loc(x, y) : loc(x, y)));
  if (O.c) { const k = L.findIndex((x, i) => i && cmp(L[i - 1], x) > 0); if (k < 0) return 0; o.l('sort: ' + (p.rest[0] || '-') + ':' + (k + 1) + ': disorder: ' + L[k], 'e'); return 1; }
  L.sort(cmp); if (O.u) L = L.filter((x, i) => !i || keyCmp(L[i - 1], x) !== 0);
  if (O.o !== undefined) { const e = s.writeFile(s.abs(O.o), L.length ? L.join('\n') + '\n' : '', false); if (e) { o.l('sort: open failed: ' + O.o + ': ' + e, 'e'); return 2; } r.mutated = true; return; } L.forEach(l => o.l(l));
};
C.uniq = (s, a, o, r, st) => { const p = getopt('uniq', a, 'cdui', { count: 'c', repeated: 'd', unique: 'u', 'ignore-case': 'i' }, o, r); if (!p) return; const f = inputs(s, 'uniq', p.rest.slice(0, 1), st, o, r)[0]; if (!f) return 1; const G = []; const k = x => p.o.i ? x.toLowerCase() : x; fileLines(f.text).forEach(l => { const q = G[G.length - 1]; if (q && k(q.l) === k(l)) q.n++; else G.push({ l, n: 1 }); }); G.filter(x => (!p.o.d || x.n > 1) && (!p.o.u || x.n === 1)).forEach(x => o.l(p.o.c ? B.padL(x.n, 7) + ' ' + x.l : x.l)); };
C.cut = (s, a, o, r, st) => {
  const p = getopt('cut', a, 'd:f:c:b:s', { delimiter: 'd', fields: 'f', characters: 'c', bytes: 'b', 'only-delimited': 's', 'output-delimiter': 'O', complement: 'X' }, o, r); if (!p) return; const O = p.o; const kinds = ['f', 'c', 'b'].filter(k => O[k] !== undefined); const stop = t => { o.l('cut: ' + t, 'e'); o.l(tryHelp('cut'), 'e'); return 1; };
  if (!kinds.length) return stop('you must specify a list of bytes, characters, or fields'); if (kinds.length > 1) return stop('only one type of list may be specified'); if (O.d !== undefined && Array.from(O.d).length > 1) return stop('the delimiter must be a single character'); if (O.d !== undefined && kinds[0] !== 'f') return stop('an input delimiter may be specified only when operating on fields');
  const spec = O[kinds[0]], R = []; for (const x of spec.split(',')) { const m = x.match(/^(\d*)(-?)(\d*)$/); if (!m || (!m[1] && !m[3])) return stop(x === '-' ? 'invalid range with no endpoint: -' : kinds[0] === 'f' ? 'invalid field value ‘' + x + '’' : 'invalid byte/character position ‘' + x + '’'); if (m[1] === '0' || (m[3] === '0' && !m[2])) return stop(kinds[0] === 'f' ? 'fields are numbered from 1' : 'byte/character positions are numbered from 1'); const lo = m[1] ? +m[1] : 1, hi = m[2] ? (m[3] ? +m[3] : Infinity) : lo; if (hi < lo) return stop('invalid decreasing range'); R.push([lo, hi]); }
  const on = k => R.some(x => k >= x[0] && k <= x[1]); const d = O.d === undefined ? '\t' : O.d;
  inputs(s, 'cut', p.rest, st, o, r).forEach(f => fileLines(f.text).forEach(l => { if (kinds[0] !== 'f') { o.l(Array.from(l).filter((x, k) => on(k + 1)).join('')); return; } if (l.indexOf(d) < 0) { if (!O.s) o.l(l); return; } o.l(l.split(d).filter((x, k) => on(k + 1)).join(d)); }));
};
C.tr = (s, a, o, r, st) => {
  const p = getopt('tr', a, 'dscCt', { delete: 'd', 'squeeze-repeats': 's', complement: 'c' }, o, r); if (!p) return; const O = p.o, need = O.d ? (O.s ? 2 : 1) : O.s ? 1 : 2; const S = p.rest;
  if (S.length < need) { o.l('tr: missing operand' + (S.length ? ' after ‘' + S[S.length - 1] + '’' : ''), 'e'); if (S.length) o.l(need === 2 && !O.d ? 'Two strings must be given when translating.' : 'Two strings must be given when both deleting and squeezing repeats.', 'e'); o.l(tryHelp('tr'), 'e'); return 1; }
  const seq = (x, y) => { let z = ''; for (let k = x.charCodeAt(0); k <= y.charCodeAt(0); k++) z += String.fromCharCode(k); return z; }; const KL = { upper: seq('A', 'Z'), lower: seq('a', 'z'), digit: seq('0', '9'), alpha: seq('A', 'Z') + seq('a', 'z'), alnum: seq('0', '9') + seq('A', 'Z') + seq('a', 'z'), space: '\t\n\v\f\r ', blank: '\t ', punct: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~' };
  const ex = t => t.replace(/\\(n|t|r|\\|0?\d{1,3})/g, (m, c) => ({ n: '\n', t: '\t', r: '\r', '\\': '\\' })[c] || String.fromCharCode(parseInt(c, 8))).replace(/\[:(\w+):\]/g, (m, n) => KL[n] || m).replace(/([\s\S])-([\s\S])/g, (m, x, y) => y >= x ? seq(x, y) : m); const f = ex(S[0]), t = S[1] !== undefined ? ex(S[1]) : ''; const inn = c => (f.indexOf(c) >= 0) !== !!(O.c || O.C);
  const src = (st.in || []).length ? st.in.join('\n') + '\n' : ''; let out = ''; const sq = O.s ? (S.length > 1 ? (c => t.indexOf(c) >= 0) : inn) : null; for (const c of src) { let q = c; if (inn(c)) { if (O.d) continue; if (S.length > 1) q = (O.c || O.C) ? t[t.length - 1] : t[Math.min(f.indexOf(c), t.length - 1)]; } if (sq && sq(q) && out[out.length - 1] === q) continue; out += q; } put(o, out);
};
C.tee = (s, a, o, r, st) => { const p = getopt('tee', a, 'ai', { append: 'a' }, o, r); if (!p) return; const l = st.in || [], text = l.length ? l.join('\n') + '\n' : ''; let bad = 0; l.forEach(x => o.l(x)); p.rest.forEach(f => { const e = s.writeFile(s.abs(f), text, !!p.o.a); if (e) { o.l('tee: ' + f + ': ' + e, 'e'); bad = 1; } else r.mutated = true; }); return bad; };
C.paste = (s, a, o, r, st) => { const p = getopt('paste', a, 'd:s', { delimiters: 'd', serial: 's' }, o, r); if (!p) return; const F = inputs(s, 'paste', p.rest, st, o, r).map(f => fileLines(f.text)); if (r.status) return 1; const D = (p.o.d === undefined ? '\t' : p.o.d.replace(/\\n/g, '\n').replace(/\\t/g, '\t')) || '\t'; const join = l => l.reduce((t, x, k) => t + (k ? D[(k - 1) % D.length] : '') + x, ''); if (p.o.s) F.forEach(l => o.l(join(l))); else for (let k = 0; k < Math.max(0, ...F.map(x => x.length)); k++) o.l(join(F.map(x => x[k] === undefined ? '' : x[k]))); };

/* ------------------------------------------------------------------ sed */
C.sed = (s, a, o, r, st) => {
  let suf = null; a = a.filter(x => { const m = x.match(/^-([nEr]*)i(.*)$/) || x.match(/^--in-place(?:=(.*))?$/); if (!m) return true; suf = (x[1] === '-' ? m[1] : m[2]) || ''; if (x[1] !== '-' && m[1]) { if (/n/.test(m[1])) opt.n = true; if (/[Er]/.test(m[1])) opt.E = true; } return false; }, 0); const opt = {};
  const p = getopt('sed', a, 'nEre:f:s', { quiet: 'n', silent: 'n', 'regexp-extended': 'E', expression: 'e', file: 'f' }, o, r); if (!p) return; const O = p.o, ext = !!(O.E || O.r); const files = p.rest.slice(); let prog = O.e ? O.e.join('\n') : null; if (O.f !== undefined) { const x = s.readFile(s.abs(O.f)); if (x.err) { o.l('sed: couldn\'t open file ' + O.f + ': ' + x.err, 'e'); return 1; } prog = (prog === null ? '' : prog + '\n') + x.text; }
  if (prog === null) { if (!files.length) { B.usage(o, 'sed'); return 1; } prog = files.shift(); }
  let cmds; let i = 0; const err = t => { throw { sed: 'sed: -e expression #1, char ' + i + ': ' + t }; };
  const delim = (d, what) => { let out = ''; while (i < prog.length && prog[i] !== d) { if (prog[i] === '\\' && i + 1 < prog.length) { if (prog[i + 1] === d) { out += d; i += 2; continue; } out += prog[i] + prog[i + 1]; i += 2; continue; } if (prog[i] === '[' && what !== 'r') { const j = prog.indexOf(']', i + 2); if (j > 0 && prog.slice(i, j).indexOf('\n') < 0) { out += prog.slice(i, j + 1); i = j + 1; continue; } } out += prog[i++]; } if (i >= prog.length) return null; i++; return out; };
  const tab = z => z.replace(/\\(.)/g, (m, c) => (c === 't' ? '\t' : m));   /* GNU sed comprend \t (grep, non) */
  const mk = (src, fl) => { try { return new RegExp(B.regex(tab(src), ext), fl); } catch (e) { return err({ '(': 'Unmatched ( or \\(', ')': 'Unmatched ) or \\)', '[': 'unterminated address regex', '{': 'Unmatched { or \\{' }[e.message] || 'Invalid regular expression'); } };
  const addr = () => { let m = prog.slice(i).match(/^(\d+)~(\d+)/); if (m) { i += m[0].length; return { step: [+m[1], +m[2]] }; } m = prog.slice(i).match(/^\d+/); if (m) { i += m[0].length; return { n: +m[0] }; } if (prog[i] === '$') { i++; return { last: true }; } if (prog[i] === '/' || prog[i] === '\\') { let d = '/'; if (prog[i] === '\\') d = prog[++i]; i++; const x = delim(d); if (x === null) err('unterminated address regex'); const fl = prog[i] === 'I' ? (i++, 'i') : ''; return { re: mk(x, fl) }; } return null; };
  const parse = inner => {
    const L = []; for (;;) {
      while (i < prog.length && /[\s;]/.test(prog[i])) i++; if (i >= prog.length) { if (inner) err('unmatched `{\''); return L; } if (prog[i] === '#') { while (i < prog.length && prog[i] !== '\n') i++; continue; } if (prog[i] === '}') { i++; if (!inner) err('unexpected `}\''); return L; }
      const c = { a: addr() }; if (c.a && prog[i] === ',') { i++; const m = prog.slice(i).match(/^\+(\d+)/); if (m) { i += m[0].length; c.b = { plus: +m[1] }; } else c.b = addr(); if (!c.b) err('unexpected `,\''); } while (prog[i] === ' ') i++; if (prog[i] === '!') { c.not = true; i++; while (prog[i] === ' ') i++; }
      const k = prog[i++]; if (k === undefined) { i = prog.length; err('missing command'); } c.k = k;
      if (k === '{') { c.body = parse(true); L.push(c); continue; }
      if (k === 's' || k === 'y') { const d = prog[i++]; const x = d === undefined ? null : delim(d), y = x === null ? null : delim(d, 'r'); if (y === null) { i = prog.length; err('unterminated `' + k + '\' command'); } if (k === 'y') { const un = z => tab(z).replace(/\\n/g, '\n').replace(/\\\\/g, '\\'); c.from = Array.from(un(x)); c.to = Array.from(un(y)); if (c.from.length !== c.to.length) err('strings for `y\' command are different lengths'); } else { const m = prog.slice(i).match(/^[gpIie0-9]*/)[0]; i += m.length; if (/e/.test(m)) throw { note: 'sed s///e' }; if (prog[i] !== undefined && !/[\s;}#]/.test(prog[i])) { i++; err('unknown option to `s\''); } c.g = /g/.test(m); c.p = /p/.test(m); c.nth = +(m.match(/\d+/) || [0])[0]; c.re = mk(x, 'g' + (/i/i.test(m) ? 'i' : '')); c.rep = y; } }
      else if (/[aic]/.test(k)) { let t = prog.slice(i); const e = t.indexOf('\n', /^\\?\n/.test(t.trimStart()) ? t.indexOf('\n') + 1 : 0); t = e < 0 ? t : t.slice(0, e); i = e < 0 ? prog.length : i + e; if (!t.trim()) err('expected \\ after `a\', `c\' or `i\''); c.text = t.replace(/^\s*\\?\n?/, '').replace(/\\(.)/g, '$1'); }
      else if (/[dpq=DNnhHgGx]/.test(k)) { if (k === 'q') { const m = prog.slice(i).match(/^\s*(\d+)/); if (m) { c.code = +m[1]; i += m[0].length; } } while (prog[i] === ' ') i++; if (prog[i] !== undefined && !/[;\n}#]/.test(prog[i])) { i++; err('extra characters after command'); } }
      else if (/[btTrRwWlLeFzv:]/.test(k)) throw { note: 'sed « ' + k + ' »' }; else err('unknown command: `' + k + '\'');
      L.push(c);
    } };
  try { cmds = parse(false); } catch (x) { if (x instanceof Error) throw x; if (x.note) o.l(NOTE(x.note), 'w'); else o.l(x.sed, 'e'); return 1; }
  const quiet = O.n || opt.n; let code = 0;
  const run = lines => {
    const out = []; let hold = ''; const live = new Map(); let k = 0, quit = false;
    const hit = (c, ps) => { const one = x => x.n !== undefined ? k === x.n : x.last ? k === lines.length : x.step ? (x.step[1] ? k >= x.step[0] && (k - x.step[0]) % x.step[1] === 0 : k === x.step[0]) : x.re.test(ps); let ok; if (!c.a) ok = true; else if (!c.b) ok = one(c.a); else if (live.has(c)) { ok = true; const e = live.get(c); if (typeof e === 'number' ? k >= e : c.b.re ? c.b.re.test(ps) : c.b.last ? k === lines.length : k >= c.b.n) live.delete(c); if (typeof e === 'number' && k > e) ok = false; } else if (one(c.a)) { ok = true; if (c.b.plus !== undefined) { if (c.b.plus) live.set(c, k + c.b.plus); } else if (c.b.n !== undefined) { if (c.b.n > k) live.set(c, c.b.n); } else if (!(c.b.last && k === lines.length)) live.set(c, 're'); } else ok = false; return ok !== !!c.not; };
    while (k < lines.length && !quit) {
      let ps = lines[k++]; const after = []; let del = false;
      const exec = L => { for (const c of L) { if (!hit(c, ps)) continue; const K = c.k;
        if (K === '{') { if (exec(c.body)) return true; } else if (K === 'd') { del = true; return true; } else if (K === 'p') out.push(ps); else if (K === '=') out.push(String(k)); else if (K === 'q') { quit = true; code = c.code || 0; return true; } else if (K === 'a') after.push(c.text); else if (K === 'i') out.push(c.text); else if (K === 'c') { if (!c.b || !live.has(c)) out.push(c.text); del = true; return true; }
        else if (K === 'h') hold = ps; else if (K === 'H') hold += '\n' + ps; else if (K === 'g') ps = hold; else if (K === 'G') ps += '\n' + hold; else if (K === 'x') { const t = ps; ps = hold; hold = t; } else if (K === 'n') { if (!quiet) out.push(ps); if (k >= lines.length) { del = true; return true; } ps = lines[k++]; } else if (K === 'N') { if (k >= lines.length) return true; ps += '\n' + lines[k++]; } else if (K === 'D') { const q = ps.indexOf('\n'); if (q < 0) { del = true; return true; } ps = ps.slice(q + 1); }
        else if (K === 'y') ps = Array.from(ps).map(x => { const q = c.from.indexOf(x); return q < 0 ? x : c.to[q]; }).join('');
        else if (K === 's') { let n = 0, done = false; ps = ps.replace(c.re, function (m0) { n++; if (!c.g && n !== (c.nth || 1)) return m0; if (c.g && c.nth && n < c.nth) return m0; done = true; const gr = Array.prototype.slice.call(arguments, 0); return c.rep.replace(/\\([\s\S])|&/g, (m, x) => x === undefined ? m0 : /\d/.test(x) ? (gr[+x] === undefined || typeof gr[+x] === 'number' ? '' : gr[+x]) : x === 'n' ? '\n' : x === 't' ? '\t' : x); }); if (done && c.p) out.push(ps); } } return false; };
      exec(cmds); if (!del && !quiet) out.push(ps); after.forEach(t => out.push(t));
    }
    return out; };
  if (suf !== null) { if (!files.length) { o.l('sed: no input files', 'e'); return 1; } files.forEach(f => { const x = s.readFile(s.abs(f)); if (x.err) { o.l(x.err === 'Is a directory' ? 'sed: couldn\'t edit ' + f + ': not a regular file' : 'sed: can\'t read ' + f + ': ' + x.err, 'e'); code = x.err === 'Is a directory' ? 4 : 2; return; } const dir = LX.dirname(x.abs); if (s.d._rt.rootRO || (s.euser() !== 'root' && !s.can(dir, 'w').ok)) { o.l('sed: couldn\'t open temporary file ' + (f.indexOf('/') >= 0 ? f.replace(/\/[^/]*$/, '') : '.') + '/sed' + U.hash8(f).slice(0, 6) + ': ' + (s.d._rt.rootRO ? 'Read-only file system' : 'Permission denied'), 'e'); code = 4; return; } const L = run(fileLines(x.text)); if (suf) { const e0 = s.writeFile(x.abs + suf, x.text, false); if (e0) { o.l('sed: cannot rename ' + f + ': ' + e0, 'e'); code = 4; return; } } const e = s.writeFile(x.abs, L.length ? L.join('\n') + '\n' : '', false); if (e) { o.l('sed: couldn\'t flush ' + f + ': ' + e, 'e'); code = 4; } else r.mutated = true; }); return code; }
  let all = []; inputs(s, 'sed', files, st, o, r, (f, e) => e === 'Is a directory' ? 'sed: couldn\'t read ' + f + ': Is a directory' : 'sed: can\'t read ' + f + ': ' + e).forEach(f => { all = all.concat(fileLines(f.text)); }); if (r.status) r.status = 2; run(all).forEach(l => o.l(l)); return code || r.status;
};

/* ------------------------------------------------------------------ printf / echo */
const esc = t => t.replace(/\\(n|t|r|a|b|e|f|v|\\|"|x[0-9a-fA-F]{1,2}|0?[0-7]{1,3})/g, (m, c) => ({ n: '\n', t: '\t', r: '\r', a: '', b: '', e: '\x1b', f: '', v: '', '\\': '\\', '"': '"' })[c] !== undefined ? ({ n: '\n', t: '\t', r: '\r', a: '', b: '', e: '\x1b', f: '', v: '', '\\': '\\', '"': '"' })[c] : String.fromCharCode(c[0] === 'x' ? parseInt(c.slice(1), 16) : parseInt(c, 8)));
B.sprintf = function (fmt, args, num) {
  let k = 0, out = ''; const one = () => { let used = false; out += fmt.replace(/%%|%([-+ 0#]*)(\*|\d*)(?:\.(\d*))?([bqsdiouxXcfeEgG])/g, (m, fl, w, pr, c) => { if (m === '%%') return '%'; used = true; if (w === '*') w = String(num(args[k++], 'd')); let v = args[k++]; if (v === undefined) v = ''; let t; if (/[diouxX]/.test(c)) { const n = Math.trunc(num(v, c)); t = c === 'x' ? Math.abs(n).toString(16) : c === 'X' ? Math.abs(n).toString(16).toUpperCase() : c === 'o' ? Math.abs(n).toString(8) : String(n); if (/\+/.test(fl) && n >= 0) t = '+' + t; } else if (/[feEgG]/.test(c)) { const n = num(v, c), q = pr === undefined || pr === '' ? 6 : +pr; t = c === 'f' ? n.toFixed(q) : /e/i.test(c) ? n.toExponential(q).replace(/e([+-])(\d)$/, 'e$10$2') : String(+n.toPrecision(q || 1)); } else { t = c === 'b' ? esc(String(v)) : c === 'c' ? String(v).slice(0, 1) : c === 'q' ? (/^[\w@%+=:,./-]+$/.test(v) ? v : "'" + String(v).replace(/'/g, "'\\''") + "'") : String(v); if (pr !== undefined && c !== 'c') t = t.slice(0, +pr); }
    return /-/.test(fl) ? t.padEnd(+w || 0) : t.padStart(+w || 0, /0/.test(fl) && !/[scbq]/.test(c) ? '0' : ' '); }); return used; };
  do { if (!one()) break; } while (k < args.length); return out;
};
C.printf = (s, a, o, r) => {
  if (a[0] === '-v') { const t = B.sprintf(esc(a[2] || ''), a.slice(3), v => parseFloat(v) || 0); s.vars[a[1]] = t; return 0; } if (a[0] === '--') a = a.slice(1); if (!a.length) { o.l('printf: usage: printf [-v var] format [arguments]', 'e'); return 2; } let bad = 0;
  const num = (v, c) => { if (v === undefined || v === '') return 0; if (/^['"]/.test(v)) return v.charCodeAt(1); const m = /[feEgG]/.test(c) ? v.match(/^-?[\d.]+(e[+-]?\d+)?$/i) : v.match(/^[+-]?(0x[\da-f]+|\d+)$/i); if (!m) { o.l('bash: printf: ' + v + ': invalid number', 'e'); bad = 1; return parseFloat(v) || 0; } return /^0x/i.test(v) ? parseInt(v, 16) : /^0\d/.test(v) ? parseInt(v, 8) : parseFloat(v); };
  const t = B.sprintf(esc(a[0]), a.slice(1), num); if (t !== '') put(o, t); return bad;
};
C.echo = (s, a, o, r) => { let e = false; while (a.length && /^-[neE]+$/.test(a[0])) { if (/n/.test(a[0])) r.noeol = true; e = /e/.test(a[0]) ? true : /E/.test(a[0]) ? false : e; a = a.slice(1); } let t = a.join(' '); if (e) { const c = t.indexOf('\\c'); if (c >= 0) { t = t.slice(0, c); r.noeol = true; } t = esc(t); } if (r.noeol && t === '') return; t.split('\n').forEach(l => o.l(l)); };

/* ------------------------------------------------------------------ seq, expr, base64 */
C.seq = (s, a, o, r) => {
  const neg = []; const rest = []; let w = false, sep = null, fmt = null; for (let i = 0; i < a.length; i++) { const x = a[i]; if (/^-[\d.]/.test(x)) rest.push(x); else if (x === '-w' || x === '--equal-width') w = true; else if (x === '-s') sep = a[++i]; else if (/^-s./.test(x)) sep = x.slice(2); else if (x === '-f') fmt = a[++i]; else if (x[0] === '-' && x.length > 1) { neg.push(x); } else rest.push(x); }
  if (neg.length) return void getopt('seq', neg, '', {}, o, r); if (!rest.length || rest.length > 3) { o.l('seq: ' + (rest.length ? 'extra operand ‘' + rest[3] + '’' : 'missing operand'), 'e'); o.l(tryHelp('seq'), 'e'); return 1; }
  const ko = rest.find(x => !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(x)); if (ko !== undefined) { o.l('seq: invalid floating point argument: ‘' + ko + '’', 'e'); o.l(tryHelp('seq'), 'e'); return 1; } const n = rest.map(Number), a0 = n.length > 1 ? n[0] : 1, st = n.length > 2 ? n[1] : 1, z = n[n.length - 1]; if (st === 0) { o.l('seq: invalid Zero increment value: ‘' + rest[1] + '’', 'e'); o.l(tryHelp('seq'), 'e'); return 1; }
  const dec = Math.max(...rest.slice(0, rest.length > 2 ? 2 : 1).concat(rest.length === 1 ? ['1'] : []).map(x => (x.split('.')[1] || '').length)); const L = []; for (let k = 0; k < 20000; k++) { const v = a0 + k * st; if (st > 0 ? v > z + 1e-10 : v < z - 1e-10) break; L.push(v.toFixed(dec)); } const W = Math.max(0, ...L.map(x => x.length)); const T = L.map(x => fmt ? B.sprintf(fmt, [x], Number) : w ? (x[0] === '-' ? '-' + x.slice(1).padStart(W - 1, '0') : x.padStart(W, '0')) : x); if (sep !== null) { if (T.length) put(o, T.join(sep.replace(/\\n/g, '\n').replace(/\\t/g, '\t'))); } else T.forEach(x => o.l(x));
};
C.expr = (s, a, o) => {
  let p = 0; const syn = t => { throw { x: t }; }; const int = v => /^-?\d+$/.test(v) ? +v : (() => { throw { x: 'non-integer argument' }; })(); const nul = v => v === '' || /^-?0+$/.test(v);
  const prim = () => { const t = a[p]; if (t === undefined) return syn('syntax error: missing argument after ‘' + a[p - 1] + '’'); if (t === '(') { p++; const v = or(); if (a[p] !== ')') syn('syntax error: expecting \')\' after ‘' + a[p - 1] + '’'); p++; return v; } if (t === 'length' && a[p + 1] !== undefined) { p += 2; return String(a[p - 1].length); } if (t === 'substr' && a.length > p + 3) { p += 4; return a[p - 3].substr(+a[p - 2] - 1, +a[p - 1]); } p++; return t; };
  const mat = () => { let v = prim(); while (a[p] === ':') { p++; const re = prim(); const m = v.match(new RegExp('^(?:' + B.regex(re, false) + ')')); v = /\\\(/.test(re) ? (m && m[1]) || '' : String(m ? m[0].length : 0); } return v; };
  const bin = (nx, ops) => () => { let v = nx(); while (ops[a[p]]) { const f = ops[a[p++]]; v = f(v, nx()); } return v; };
  const mul = bin(mat, { '*': (x, y) => String(int(x) * int(y)), '/': (x, y) => { int(x); if (int(y) === 0) syn('division by zero'); return String(Math.trunc(int(x) / int(y))); }, '%': (x, y) => { if (int(y) === 0) syn('division by zero'); return String(int(x) % int(y)); } }); const add = bin(mul, { '+': (x, y) => String(int(x) + int(y)), '-': (x, y) => String(int(x) - int(y)) });
  const c = f => (x, y) => { const n = /^-?\d+$/.test(x) && /^-?\d+$/.test(y); return f(n ? +x - +y : x < y ? -1 : x > y ? 1 : 0) ? '1' : '0'; }; const cmp = bin(add, { '=': c(d => d === 0), '==': c(d => d === 0), '!=': c(d => d !== 0), '<': c(d => d < 0), '>': c(d => d > 0), '<=': c(d => d <= 0), '>=': c(d => d >= 0) }); const and = bin(cmp, { '&': (x, y) => nul(x) || nul(y) ? '0' : x }); const or = bin(and, { '|': (x, y) => nul(x) ? (nul(y) ? '0' : y) : x });
  if (!a.length) { o.l('expr: missing operand', 'e'); o.l(tryHelp('expr'), 'e'); return 2; } try { const v = or(); if (p < a.length) syn('syntax error: unexpected argument ‘' + a[p] + '’'); o.l(v); return nul(v) ? 1 : 0; } catch (x) { if (x instanceof Error) throw x; o.l('expr: ' + x.x, 'e'); return 2; }
};
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
C.base64 = (s, a, o, r, st) => { const p = getopt('base64', a, 'diw:', { decode: 'd', wrap: 'w' }, o, r); if (!p) return; const f = inputs(s, 'base64', p.rest.slice(0, 1), st, o, r)[0]; if (!f) return 1; if (p.o.d) { const t = f.text.replace(/\s/g, ''); if (/[^A-Za-z0-9+/=]/.test(t) || t.length % 4) { o.l('base64: invalid input', 'e'); return 1; } const by = []; for (let i = 0; i < t.length; i += 4) { const q = [0, 1, 2, 3].map(k => A64.indexOf(t[i + k])); const v = (q[0] << 18) | (q[1] << 12) | ((q[2] & 63) << 6) | (q[3] & 63); by.push(v >> 16 & 255); if (t[i + 2] !== '=') by.push(v >> 8 & 255); if (t[i + 3] !== '=') by.push(v & 255); } put(o, new TextDecoder().decode(new Uint8Array(by))); return; }
  const by = B.utf8(f.text); let t = ''; for (let i = 0; i < by.length; i += 3) { const v = (by[i] << 16) | ((by[i + 1] || 0) << 8) | (by[i + 2] || 0); t += A64[v >> 18 & 63] + A64[v >> 12 & 63] + (i + 1 < by.length ? A64[v >> 6 & 63] : '=') + (i + 2 < by.length ? A64[v & 63] : '='); } const w = p.o.w === undefined ? 76 : +p.o.w; if (!w) { if (t) o.l(t); } else for (let i = 0; i < t.length; i += w) o.l(t.slice(i, i + w)); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
