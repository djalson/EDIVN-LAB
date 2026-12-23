/* ============================================================================
   Langage de bash : découpage en mots, grammaire, développements. Aucune commande ici (voir 20-bash.js).
   E.sh.parse(ligne) → { list } | { incomplete } | { error: 'texte de bash' } | { unsupported: 'ce qui n'est pas géré' }
     list     : [{ sep, bg, pipe: { not, cmds: [cmd] } }]            (sep : opérateur qui PRÉCÈDE : null, ';', '&&', '||', '&')
     cmd      : { words: [brut], assign: [[nom, brut, ajout]], redirs: [{ fd, op, raw }] }
                ou composé { kind: 'for' | 'while' | 'until' | 'if' | 'case' | 'group' | 'subshell' | 'cond' | 'arith' | 'cfor' | 'func', …, redirs }
   Les mots restent BRUTS (guillemets compris) : ils sont développés au moment où la commande s'exécute, comme dans bash.
   « A=2; echo $A » ou « cat x; echo $? » dépendent de cet ordre.
   Relevés : bash 5.2.37 de Debian 13.8 (image officielle), tests/lx-debian13.js.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const E = SIM.emu;
const S = E.sh = {};

/* ------------------------------------------------------------------ lecture d'un mot brut */
/* fin d'une construction ouverte en i ( « ' », « " », « ` », « $( », « ${ » ) ; -1 si elle n'est pas refermée */
function closeAt(t, i) {
  const c = t[i];
  if (c === "'") { const j = t.indexOf("'", i + 1); return j < 0 ? -1 : j + 1; }
  if (c === '`') { let j = i + 1; while (j < t.length && t[j] !== '`') j += t[j] === '\\' ? 2 : 1; return j >= t.length ? -1 : j + 1; }
  if (c === '"') { let j = i + 1; while (j < t.length && t[j] !== '"') { if (t[j] === '\\') { j += 2; continue; } if (t[j] === '`' || (t[j] === '$' && /[({]/.test(t[j + 1] || ''))) { j = closeAt(t, j); if (j < 0) return -1; continue; } j++; } return j >= t.length ? -1 : j + 1; }
  if (c === '$' && (t[i + 1] === '(' || t[i + 1] === '{')) {
    const open = t[i + 1], close = open === '(' ? ')' : '}'; let depth = 1, j = i + 2;
    while (j < t.length && depth) { if (t[j] === '\\') { j += 2; continue; } if (/['"`]/.test(t[j]) || (t[j] === '$' && /[({]/.test(t[j + 1] || ''))) { j = closeAt(t, j); if (j < 0) return -1; continue; } if (t[j] === open) depth++; else if (t[j] === close) depth--; j++; }
    return depth ? -1 : j;
  }
  return i + 1;
}
S.closeAt = closeAt;
const OPS = ['&&', '||', ';;', '|', '&', ';', '(', ')', '\n'];
/* jetons : { t: 'w', v } mot brut ; { t: 'op', v } ; { t: 'redir', fd, op } */
S.lex = function (text) {
  const out = []; let i = 0, ln = 1, seen = 0; const n = text.length; let docs = [];   /* documents « << » dont le texte commence à la ligne suivante */
  while (i < n) {
    while (seen < i) if (text[seen++] === '\n') ln++;
    const c = text[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '\\' && text[i + 1] === '\n') { i += 2; continue; }
    if (c === '\\' && i + 1 >= n) return { incomplete: true };
    if (c === '#') { while (i < n && text[i] !== '\n') i++; continue; }
    const last = out[out.length - 1];
    if (text.startsWith('((', i) && (!last || last.t === 'op' || (last.t === 'w' && /^(for|if|while|until|then|do|else|elif|!)$/.test(last.v)))) { const j = closeAt('$' + text.slice(i), 0); if (j < 0) return { incomplete: true }; if (text[i + j - 3] === ')') { out.push({ t: 'arith', v: text.slice(i + 2, i + j - 3), ln }); i += j - 1; continue; } }
    const rd = text.slice(i).match(/^(?:(&>>|&>)|(\d*)(<<<|<<-?|>>|>\||<>|<|>)(&(?:\d|-)?)?)/);
    if (rd) {
      i += rd[0].length;
      if (rd[1]) { out.push({ t: 'redir', fd: 'both', op: rd[1] === '&>>' ? '>>' : '>' }); continue; }
      if (rd[4] && rd[4] !== '&') { out.push({ t: 'redir', fd: rd[2] === '' ? (rd[3] === '<' ? 0 : 1) : +rd[2], op: 'dup', to: rd[4].slice(1) }); continue; }
      out.push({ t: 'redir', fd: rd[4] === '&' && rd[2] === '' ? 'both' : rd[2] === '' ? (rd[3][0] === '<' ? 0 : 1) : +rd[2], op: rd[3] === '>|' ? '>' : rd[3] }); if (/^<<-?$/.test(rd[3])) docs.push(out[out.length - 1]); continue;
    }
    const op = OPS.find(o => text.startsWith(o, i)); if (op) {
      out.push({ t: 'op', v: op, ln }); i += op.length; if (op !== '\n' || !docs.length) continue;
      for (const d of docs) { const w = out[out.indexOf(d) + 1], end = S.show(S.expand(w.v, { get: () => '', special: () => '' }, { one: true }).map(x => x.s).join('')); d.quoted = /['"\\]/.test(w.v); d.doc = []; for (;;) { if (i >= n) return { incomplete: true }; let j = text.indexOf('\n', i); if (j < 0) j = n; let l = text.slice(i, j); i = j + 1; if (d.op === '<<-') l = l.replace(/^\t+/, ''); if (l === end) break; d.doc.push(l); } }
      docs = []; if (i > n) i = n; continue;
    }
    const from = i;
    while (i < n && !/[\s;&|<>()]/.test(text[i])) {
      if (text[i] === '\\') { if (i + 1 >= n) return { incomplete: true }; i += 2; continue; }
      if (/['"`]/.test(text[i]) || (text[i] === '$' && /[({]/.test(text[i + 1] || ''))) { const j = closeAt(text, i); if (j < 0) return { incomplete: true }; i = j; continue; }
      i++;
    }
    out.push({ t: 'w', v: text.slice(from, i), ln });
  }
  return docs.length ? { incomplete: true } : { toks: out };
};

/* ------------------------------------------------------------------ grammaire */
const unexpected = v => ({ error: 'syntax error near unexpected token `' + (v === '\n' || v === undefined ? 'newline' : v) + "'" });
S.parse = function (text) {
  const lx = S.lex(text); if (lx.incomplete) return lx;
  const T = lx.toks; let p = 0; const peek = () => T[p]; const isOp = v => !!T[p] && T[p].t === 'op' && T[p].v === v; const isWord = v => !!T[p] && T[p].t === 'w' && T[p].v === v;
  const stop = x => { throw x; };
  const more = () => { if (p >= T.length) stop({ incomplete: true }); };
  const skipNl = () => { while (isOp('\n')) p++; };
  const need = w => { more(); if (!isWord(w)) stop(unexpected(T[p].v)); p++; };
  const RESERVED = ['then', 'elif', 'else', 'fi', 'do', 'done', 'esac', '}'];
  function redirs(into) {
    while (T[p] && T[p].t === 'redir') {
      const r = T[p++]; if (r.op === 'dup') { into.push(r); continue; }
      if (!T[p]) stop(unexpected('\n')); if (T[p].t !== 'w') stop(unexpected(T[p].t === 'op' ? T[p].v : T[p].op)); into.push({ fd: r.fd, op: r.op, raw: T[p++].v, doc: r.doc, quoted: r.quoted });
    }
  }
  function list(ends) {
    const out = []; let sep = null; skipNl();
    for (;;) {
      if (p >= T.length) break;
      if (T[p].t === 'w' && ends.indexOf(T[p].v) >= 0) break; if (T[p].t === 'op' && ends.indexOf(T[p].v) >= 0) break;
      if (T[p].t === 'op' && T[p].v !== '(') stop(unexpected(T[p].v));
      const node = { sep, pipe: pipeline() }; out.push(node); sep = null;
      if (p >= T.length) break; const o = T[p]; if (o.t !== 'op') stop(unexpected(o.v));
      if (ends.indexOf(o.v) >= 0) break;
      if (o.v === '&&' || o.v === '||') { sep = o.v; p++; skipNl(); more(); continue; }
      if (o.v === ';' || o.v === '\n' || o.v === '&') { if (o.v === '&') node.bg = true; sep = o.v === '&' ? '&' : ';'; p++; skipNl(); continue; }
      stop(unexpected(o.v));
    }
    return out;
  }
  function pipeline() {
    const r = { not: false, cmds: [] }; while (isWord('!')) { r.not = !r.not; p++; } more();
    for (;;) { r.cmds.push(command()); if (!isOp('|')) return r; p++; skipNl(); more(); if (T[p].t === 'op' && T[p].v !== '(') stop(unexpected(T[p].v)); }
  }
  const body = ends => { const l = list(ends); if (p >= T.length) stop({ incomplete: true, want: ends[ends.length - 1] }); if (!l.length) stop(unexpected(T[p].v)); return l; };
  function command() {
    const t = peek(); more();
    if (t.t === 'op' && t.v === '(') { p++; const b = body([')']); p++; const c = { kind: 'subshell', body: b, redirs: [] }; redirs(c.redirs); return c; }
    if (t.t === 'arith') { p++; const c = { kind: 'arith', expr: t.v, redirs: [] }; redirs(c.redirs); return c; }
    if (t.t === 'op') stop(unexpected(t.v));
    if (t.t === 'w') {
      if (RESERVED.indexOf(t.v) >= 0) stop(unexpected(t.v));
      if (t.v === '{') { p++; const b = body(['}']); p++; const c = { kind: 'group', body: b, redirs: [] }; redirs(c.redirs); return c; }
      if (t.v === 'while' || t.v === 'until') { p++; const cond = body(['do']); p++; const b = body(['done']); p++; const c = { kind: t.v, cond, body: b, redirs: [] }; redirs(c.redirs); return c; }
      if (t.v === 'if') {
        p++; const c = { kind: 'if', arms: [], other: null, redirs: [] }; let cond = body(['then']); p++; c.arms.push({ cond, body: body(['elif', 'else', 'fi']) });
        while (isWord('elif')) { p++; cond = body(['then']); p++; c.arms.push({ cond, body: body(['elif', 'else', 'fi']) }); }
        if (isWord('else')) { p++; c.other = body(['fi']); } need('fi'); redirs(c.redirs); return c;
      }
      if (t.v === 'for') {
        p++; more(); if (T[p].t === 'arith') { const e = T[p++].v.split(';'); if (e.length !== 3) stop({ error: 'syntax error: arithmetic expression required' }); if (isOp(';')) p++; skipNl(); need('do'); const b = body(['done']); p++; const c = { kind: 'cfor', init: e[0], cond: e[1], step: e[2], body: b, redirs: [] }; redirs(c.redirs); return c; } if (T[p].t !== 'w') stop(unexpected(T[p].v)); const name = T[p++].v; if (!/^[A-Za-z_]\w*$/.test(name)) stop({ error: "`" + name + "': not a valid identifier" }); skipNl(); let words = null;
        if (isWord('in')) { p++; words = []; while (T[p] && T[p].t === 'w') words.push(T[p++].v); more(); if (!isOp(';') && !isOp('\n')) stop(unexpected(T[p].v)); p++; } else if (isOp(';')) p++;
        skipNl(); need('do'); const b = body(['done']); p++; const c = { kind: 'for', name, words, body: b, redirs: [] }; redirs(c.redirs); return c;
      }
      if (t.v === 'case') {
        p++; more(); const c = { kind: 'case', word: T[p++].v, arms: [], redirs: [] }; skipNl(); need('in'); skipNl(); more();
        while (!isWord('esac')) { if (isOp('(')) p++; const pats = []; for (;;) { more(); if (T[p].t !== 'w') stop(unexpected(T[p].v)); pats.push(T[p++].v); if (isOp('|')) { p++; continue; } break; } more(); if (!isOp(')')) stop(unexpected(T[p].v)); p++; const b = list([';;', 'esac']); more(); c.arms.push({ pats, body: b }); if (isOp(';;')) { p++; skipNl(); more(); } }
        p++; redirs(c.redirs); return c;
      }
      if (t.v === '[[') { p++; const w = []; for (;;) { more(); if (isWord(']]')) { p++; break; } w.push(T[p].t === 'redir' ? T[p].op : T[p].v); p++; } const c = { kind: 'cond', words: w, redirs: [] }; redirs(c.redirs); return c; }
      if (t.v === 'function' || (T[p + 1] && T[p + 2] && T[p + 1].v === '(' && T[p + 1].t === 'op' && T[p + 2].v === ')' && T[p + 2].t === 'op')) { if (t.v === 'function') p++; more(); const name = T[p++].v; if (isOp('(')) { p++; if (!isOp(')')) stop(unexpected((T[p] || {}).v)); p++; } skipNl(); more(); const b = command(); if (!b.kind) stop(unexpected(b.words[0] || '\n')); return { kind: 'func', name, body: b, redirs: [] }; }
      if (t.v === 'select' || t.v === 'coproc') stop({ unsupported: 'mot-clé « ' + t.v + ' »' });
    }
    const c = { words: [], assign: [], redirs: [], line: T[p].ln };
    while (T[p]) {
      const k = T[p];
      if (k.t === 'redir') { redirs(c.redirs); continue; }
      if (k.t === 'op') { if (k.v === '(') { if (!c.words.length && c.assign.length) stop({ unsupported: 'tableau' }); stop(unexpected('(')); } break; }
      const m = !c.words.length && k.v.match(/^([A-Za-z_]\w*)(\+?)=([\s\S]*)$/); if (m) c.assign.push([m[1], m[3], !!m[2]]); else c.words.push(k.v); p++;
    }
    return c;
  }
  try { const l = list([]); if (p < T.length) return unexpected(T[p].v); return { list: l }; } catch (x) { if (x instanceof Error) throw x; return x; }
};

/* ------------------------------------------------------------------ calcul $(( … )) : entiers, comme bash */
S.arith = function (src, get, set) {
  const T = src.match(/\d+|0x[0-9a-fA-F]+|[A-Za-z_]\w*|\*\*|<=|>=|==|!=|&&|\|\||<<|>>|\+\+|--|[-+*/%]=|[-+*/%<>()!~&|^?:=]|\S/g) || []; let p = 0; const bad = () => { const e = new Error('arith'); e.tok = T[p - 1] === undefined ? T[T.length - 1] : T[p - 1]; e.end = p > T.length; throw e; };
  const prim = () => { const t = T[p++]; if (t === undefined) return bad(); if (t === '(') { const v = tern(); if (T[p++] !== ')') bad(); return v; } if (t === '++' || t === '--') { const v = (parseInt(get(T[p]), 10) || 0) + (t === '++' ? 1 : -1); set(T[p++], String(v)); return v; } if (t === '-') return -prim(); if (t === '+') return prim(); if (t === '!') return prim() ? 0 : 1; if (t === '~') return ~prim(); if (/^\d/.test(t)) return /^0x/i.test(t) ? parseInt(t, 16) : /^0\d/.test(t) ? parseInt(t, 8) : parseInt(t, 10); if (/^[A-Za-z_]/.test(t)) { let v = parseInt(get(t), 10) || 0; if (T[p] === '++' || T[p] === '--') { const k = T[p++] === '++' ? 1 : -1; set(t, String(v + k)); } else if (T[p] === '=') { p++; v = tern(); set(t, String(v)); } else if (/^[-+*/%]=$/.test(T[p] || '')) { const o = T[p++][0], b = tern(); if (/[/%]/.test(o) && b === 0) throw new Error('div0'); v = o === '+' ? v + b : o === '-' ? v - b : o === '*' ? v * b : o === '/' ? Math.trunc(v / b) : v % b; set(t, String(v)); } return v; } return bad(); };
  const pow = () => { const a = prim(); if (T[p] === '**') { p++; return Math.pow(a, pow()); } return a; };
  const LV = [['*', '/', '%'], ['+', '-'], ['<<', '>>'], ['<', '<=', '>', '>='], ['==', '!='], ['&'], ['^'], ['|'], ['&&'], ['||']];
  const bin = k => { if (k < 0) return pow(); let a = bin(k - 1); while (LV[k].indexOf(T[p]) >= 0) { const o = T[p++], b = bin(k - 1); if ((o === '/' || o === '%') && b === 0) throw new Error('div0'); a = { '*': () => a * b, '/': () => Math.trunc(a / b), '%': () => a % b, '+': () => a + b, '-': () => a - b, '<<': () => a << b, '>>': () => a >> b, '<': () => +(a < b), '<=': () => +(a <= b), '>': () => +(a > b), '>=': () => +(a >= b), '==': () => +(a === b), '!=': () => +(a !== b), '&': () => a & b, '^': () => a ^ b, '|': () => a | b, '&&': () => +(!!a && !!b), '||': () => +(!!a || !!b) }[o](); } return a; };
  function tern() { const c = bin(LV.length - 1); if (T[p] === '?') { p++; const a = tern(); if (T[p++] !== ':') bad(); const b = tern(); return c ? a : b; } return c; }
  if (!T.length) return 0; const v = tern(); if (p < T.length) bad(); return v;
};

/* ------------------------------------------------------------------ développements */
/* accolades : a{b,c}d, {1..5}, {01..03} ; ignorées dans les guillemets et après « $ » */
S.braces = function (raw) {
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\') { i++; continue; } if (/['"`]/.test(raw[i]) || (raw[i] === '$' && /[({]/.test(raw[i + 1] || ''))) { const j = closeAt(raw, i); if (j < 0) return [raw]; i = j - 1; continue; }
    if (raw[i] !== '{') continue;
    let depth = 1, j = i + 1; const cuts = []; while (j < raw.length && depth) { if (raw[j] === '\\') { j += 2; continue; } if (/['"`]/.test(raw[j]) || (raw[j] === '$' && /[({]/.test(raw[j + 1] || ''))) { const k = closeAt(raw, j); if (k < 0) return [raw]; j = k; continue; } if (raw[j] === '{') depth++; else if (raw[j] === '}') depth--; else if (raw[j] === ',' && depth === 1) cuts.push(j); j++; }
    if (depth) continue;
    const pre = raw.slice(0, i), inner = raw.slice(i + 1, j - 1), post = S.braces(raw.slice(j)); let items = null;
    if (cuts.length) { items = []; let from = i + 1; cuts.concat(j - 1).forEach(k => { items = items.concat(S.braces(raw.slice(from, k))); from = k + 1; }); }
    else {
      const m = inner.match(/^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/), l = inner.match(/^([A-Za-z])\.\.([A-Za-z])$/);
      if (m) { items = []; const a = +m[1], b = +m[2], st = Math.max(1, Math.abs(+(m[3] || 1))), w = /^-?0\d/.test(m[1]) || /^-?0\d/.test(m[2]) ? Math.max(m[1].length, m[2].length) : 0; for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? st : -st) { items.push(w ? String(x).padStart(w, '0') : String(x)); if (items.length > 5000) break; } }
      else if (l) { items = []; const a = l[1].charCodeAt(0), b = l[2].charCodeAt(0); for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? 1 : -1) items.push(String.fromCharCode(x)); }
    }
    if (!items) continue;
    const out = []; items.forEach(x => post.forEach(z => out.push(pre + x + z))); return out;
  }
  return [raw];
};
/* caractères de motif protégés par des guillemets : remplacés le temps du développement des noms de fichiers */
const HIDE = { '*': '\uE000', '?': '\uE001', '[': '\uE002' }, SHOW = { '\uE000': '*', '\uE001': '?', '\uE002': '[' };
const hide = s => s.replace(/[*?[]/g, c => HIDE[c]); S.show = s => s.replace(/[\uE000-\uE002]/g, c => SHOW[c]);
const globRe = (p, how) => { let b = p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, how === 'short' ? '.*?' : '.*').replace(/\?/g, '.'); b = S.show(b.replace(/[\uE000-\uE002]/g, c => '\\' + SHOW[c])); return b; };
S.match = (pat, s) => { try { return new RegExp('^(?:' + globRe(pat) + ')$', 's').test(s); } catch (e) { return S.show(pat) === s; } };

/* mot brut → champs [{ s, glob }]. ctx : { get(nom), set(nom, v), special(c), subst(cmd), home, args } ; opts.one : pas de découpage (affectation, case, redirection) */
S.expand = function (raw, ctx, opts) {
  opts = opts || {}; const fields = []; let cur = null; const add = (s, q) => { if (cur === null) cur = ''; cur += q ? hide(s) : s; };
  const value = v => { /* développement hors guillemets : découpé sur les blancs */
    if (opts.one) { add(v); return; } if (v === '') return; if (/^\s/.test(v) && cur !== null) { fields.push(cur); cur = null; } const parts = v.split(/\s+/).filter(x => x !== ''); parts.forEach((x, k) => { if (k) { fields.push(cur); cur = null; } add(x); }); if (parts.length && /\s$/.test(v)) { fields.push(cur); cur = null; } };
  const dollar = (t, i) => { /* t[i] === '$' → { v, i } */
    if (t.startsWith('$((', i)) { const j = closeAt(t, i); const e = t.slice(i + 3, j - 2); const src = S.expand(e, ctx, { one: true }).map(x => x.s).join(''); try { return { v: String(S.arith(src, n => ctx.get(n), (n, v) => ctx.set(n, v))), i: j }; } catch (x) { throw { error: x.message === 'div0' ? src.trim() + ': division by 0 (error token is "' + (src.trim().match(/[^/%]*$/) || [''])[0].trim() + '")' : src.trim() + (x.end ? ': syntax error: operand expected' : ': syntax error in expression') + (x.tok ? ' (error token is "' + (x.end ? x.tok : src.slice(src.lastIndexOf(x.tok)).trim()) + '")' : '') }; } }
    if (t[i + 1] === '(') { const j = closeAt(t, i); return { v: ctx.subst(t.slice(i + 2, j - 1)), i: j }; }
    if (t[i + 1] === '{') {
      const j = closeAt(t, i), inn = t.slice(i + 2, j - 1); let m = inn.match(/^#([A-Za-z_]\w*|\d)$/); if (m) return { v: String((ctx.get(m[1]) || '').length), i: j };
      m = inn.match(/^([A-Za-z_]\w*|[\d?$#@*!])(?:(:?[-=+?]|%%?|##?|\/\/?|:(?=\s*-?\d)|\^\^?|,,?)([\s\S]*))?$/); if (!m) throw { error: t.slice(i, j) + ': bad substitution' };
      const nm = m[1], v0 = /^\w+$/.test(nm) && !/^\d$/.test(nm) ? ctx.get(nm) : ctx.special(nm), v = v0 === undefined ? '' : v0, op = m[2], sub = m[3] === undefined ? '' : m[3]; const word = () => S.show(S.expand(sub, ctx, { one: true }).map(x => x.s).join('')); const pat = () => S.expand(sub, ctx, { one: true, keep: true }).map(x => x.s).join('');
      if (!op) { if (v0 === undefined && ctx.nounset) throw { error: nm + ': unbound variable' }; return { v, i: j }; } const unset = op[0] === ':' && op.length > 1 ? v === '' : v0 === undefined; const o = op.replace(/^:(?=[-=+?])/, '');
      if (o === '-') return { v: unset ? word() : v, i: j }; if (o === '+') return { v: unset ? '' : word(), i: j }; if (o === '=') { if (unset) { const w = word(); ctx.set(nm, w); return { v: w, i: j }; } return { v, i: j }; } if (o === '?') { if (unset) throw { error: nm + ': ' + (word() || 'parameter null or not set') }; return { v, i: j }; }
      if (o === '#' || o === '##') return { v: v.replace(new RegExp('^(?:' + globRe(pat(), o === '#' ? 'short' : '') + ')', 's'), ''), i: j };
      if (o === '%' || o === '%%') { const re = new RegExp('^(?:' + globRe(pat()) + ')$', 's'); const ks = Array.from({ length: v.length + 1 }, (x, k) => k); if (o === '%') ks.reverse(); const k = ks.find(q => re.test(v.slice(q))); return { v: k === undefined ? v : v.slice(0, k), i: j }; }
      if (o === '/' || o === '//') { const w = pat(), k = w.indexOf('/'); return { v: v.replace(new RegExp(globRe(k < 0 ? w : w.slice(0, k)), o === '//' ? 'gs' : 's'), () => S.show(k < 0 ? '' : w.slice(k + 1))), i: j }; }
      if (o === ':') { const q = sub.split(':').map(x => parseInt(x, 10)); const a = q[0] < 0 ? v.length + q[0] : q[0]; return { v: q[1] === undefined ? v.slice(a) : q[1] < 0 ? v.slice(a, q[1]) : v.substr(a, q[1]), i: j }; }
      return { v: o === '^^' ? v.toUpperCase() : o === ',,' ? v.toLowerCase() : o === '^' ? v.slice(0, 1).toUpperCase() + v.slice(1) : v.slice(0, 1).toLowerCase() + v.slice(1), i: j };
    }
    const m = t.slice(i + 1).match(/^(?:[A-Za-z_]\w*|[\d?$#@*!-])/); if (!m) return { v: '$', i: i + 1 };
    const n = m[0], v = /^[A-Za-z_]/.test(n) ? ctx.get(n) : ctx.special(n); if (v === undefined && ctx.nounset) throw { error: n + ': unbound variable' }; return { v: v === undefined ? '' : v, i: i + 1 + n.length };
  };
  let i = 0; const t = raw; const n = t.length;
  if (t[0] === '~' && (n === 1 || t[1] === '/')) { add(ctx.home, true); i = 1; }
  while (i < n) {
    const c = t[i];
    if (c === '\\') { if (t[i + 1] !== '\n') add(t[i + 1] || '', true); i += 2; continue; }
    if (c === "'") { const j = closeAt(t, i); add(t.slice(i + 1, j - 1), true); i = j; continue; }
    if (c === '$' && t[i + 1] === "'") { const j = closeAt(t, i + 1); add(t.slice(i + 2, j - 1).replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r').replace(/\\(['"\\])/g, '$1'), true); i = j; continue; }
    if (c === '"') {
      const j = closeAt(t, i) - 1; i++; add('', true);
      while (i < j) { if (t[i] === '\\' && /["\\$`\n]/.test(t[i + 1] || '')) { if (t[i + 1] !== '\n') add(t[i + 1], true); i += 2; continue; }
        if (t[i] === '$' && t[i + 1] === '@' && !opts.one) { const l = ctx.args || []; l.forEach((x, k) => { if (k) { fields.push(cur); cur = null; } add(x, true); }); i += 2; continue; }
        if (t[i] === '$') { const r = dollar(t, i); add(r.v, true); i = r.i; continue; } if (t[i] === '`') { const k = closeAt(t, i); add(ctx.subst(t.slice(i + 1, k - 1).replace(/\\([`$\\])/g, '$1')), true); i = k; continue; } add(t[i], true); i++; }
      i = j + 1; continue;
    }
    if (c === '$') { const r = dollar(t, i); if (r.v === '$' && r.i === i + 1) add('$'); else value(r.v); i = r.i; continue; }
    if (c === '`') { const k = closeAt(t, i); value(ctx.subst(t.slice(i + 1, k - 1).replace(/\\([`$\\])/g, '$1'))); i = k; continue; }
    add(c); i++;
  }
  if (cur !== null) fields.push(cur);
  return fields.map(s => ({ s: opts.keep ? s : s, glob: /[*?[]/.test(s) }));
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
