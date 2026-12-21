/* ============================================================================
   Terminaux sur écran tactile.
   1) Saisie : les claviers virtuels n'annoncent pas toujours la touche frappée (« Unidentified ») et composent des mots
      entiers. Le champ caché reflète donc la ligne en cours : on compare sa valeur à la ligne et on en déduit la frappe.
      Un caractère témoin placé devant permet de reconnaître un effacement quand la ligne est vide.
   2) Barre de touches : Tab, flèches, Ctrl, Échap et les signes rares sur un téléphone, au-dessus du clavier.
   Sur un ordinateur, rien de tout cela n'est installé : la saisie reste celle de 30-terminal.js.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui, h = UI.h;
const S = UI.soft = {}; const MARK = '\u200b';

const pseudo = (key, ctrl) => ({ key, ctrlKey: !!ctrl, altKey: false, metaKey: false, shiftKey: false, code: '', preventDefault() { }, stopPropagation() { } });

/* ------------------------------------------------------------------ saisie d'une ligne */
S.sync = function (term) {
  if (!term.soft) return; const s = term.session(); const line = term._acceptsText() && s ? term.buf : '';
  const want = MARK + line; if (term.ta.value !== want) term.ta.value = want;
  const at = 1 + (line ? term.pos : 0); if (document.activeElement === term.ta && (term.ta.selectionStart !== at || term.ta.selectionEnd !== at)) { try { term.ta.setSelectionRange(at, at); } catch (e) { /* champ détaché */ } }
};
S.input = function (term) {
  const v = term.ta.value; const was = MARK + (term._acceptsText() ? term.buf : '');
  if (v === was) return;
  /* pagination, « less », flux en cours : chaque caractère est une touche */
  if (!term._acceptsText()) {
    const add = v.replace(MARK, ''); if (!v.length || v.indexOf(MARK) < 0) term._key(pseudo('Backspace'));
    for (const ch of add) term._key(pseudo(ch === '\n' ? 'Enter' : ch)); S.sync(term); return;
  }
  /* préfixe et suffixe communs : ce qui reste est la frappe */
  let a = 0; while (a < v.length && a < was.length && v[a] === was[a]) a++;
  let b = 0; while (b < v.length - a && b < was.length - a && v[v.length - 1 - b] === was[was.length - 1 - b]) b++;
  const added = v.slice(a, v.length - b); const from = Math.max(0, a - 1), to = Math.max(from, was.length - 1 - b);
  term.buf = term.buf.slice(0, from) + term.buf.slice(to); term.pos = from; term.tabs = 0;
  const s = term.session();
  for (const ch of added) {
    if (ch === MARK) continue;
    if (ch === '\n' || ch === '\r') { term._enter(); continue; }
    if (ch === '\t') { term._tab(); continue; }
    if (ch === '?' && s && s.help && s.kind === 'ios' && !s.ask) { term._help(); continue; }
    if (!term._acceptsText()) { term._key(pseudo(ch)); continue; }
    /* apostrophes et tirets typographiques du clavier : un terminal attend les signes simples */
    const c = ch === '\u2019' || ch === '\u2018' ? "'" : ch === '\u201c' || ch === '\u201d' ? '"' : ch === '\u00a0' ? ' ' : ch;
    term.buf = term.buf.slice(0, term.pos) + c + term.buf.slice(term.pos); term.pos += c.length;
  }
  term.render(); S.sync(term);
};

/* ------------------------------------------------------------------ barre de touches */
const KEYS = {
  ios: ['Tab', '?', '↑', '↓', '←', '→', 'Espace', '^Z', '^C', '/', '|', '-'],
  bash: ['Tab', '↑', '↓', 'Ctrl', 'Échap', '/', '-', '|', '~', '"', '$', '*', '>', '←', '→', '^C'],
  ps: ['Tab', '↑', '↓', '←', '→', '-', '|', '$', '"', '\\', '*', '{', '}', '^C'],
  cmd: ['Tab', '↑', '↓', '←', '→', '\\', '/', '-', '"', '%', '|', '>', '^C'],
  pf: ['↑', '↓', '/', '-', '^C', '←', '→']
};
const NAMES = { '↑': ['ArrowUp', 'Commande précédente'], '↓': ['ArrowDown', 'Commande suivante'], '←': ['ArrowLeft', 'Curseur à gauche'], '→': ['ArrowRight', 'Curseur à droite'], 'Échap': ['Escape', 'Échap'], Tab: ['Tab', 'Tabulation'], Espace: [' ', 'Espace'] };
/* déplacement du curseur dans la zone de texte de nano : le navigateur ne le fait pas pour un évènement fabriqué */
function moveIn(ta, key) {
  const v = ta.value; let p = ta.selectionStart; const bol = v.lastIndexOf('\n', p - 1) + 1; const col = p - bol;
  if (key === 'ArrowLeft') p = Math.max(0, p - 1); else if (key === 'ArrowRight') p = Math.min(v.length, p + 1);
  else if (key === 'ArrowUp') { if (bol > 0) { const pb = v.lastIndexOf('\n', bol - 2) + 1; p = Math.min(pb + col, bol - 1); } }
  else if (key === 'ArrowDown') { const e = v.indexOf('\n', p); if (e >= 0) { const ne = v.indexOf('\n', e + 1); p = Math.min(e + 1 + col, ne < 0 ? v.length : ne); } }
  ta.setSelectionRange(p, p);
}
S.press = function (term, key, ctrl) {
  if (!term.edit) { if (key.length === 1 && !ctrl && term._acceptsText() && key !== '?') { term._insert(key); } else if (key === '?' && term._acceptsText()) { const s = term.session(); if (s && s.help && s.kind === 'ios' && !s.ask) term._help(); else term._insert('?'); } else term._key(pseudo(key, ctrl)); S.sync(term); return; }
  /* éditeurs : la touche va au champ actif de l'éditeur */
  const full = term.full; if (!full) return; let t = document.activeElement; if (!full.contains(t)) t = full.querySelector('.ninput, .ntext, .tin') || full;
  const ev = new KeyboardEvent('keydown', { key, ctrlKey: !!ctrl, bubbles: true, cancelable: true }); const native = t.dispatchEvent(ev);
  if (!native || !/^(TEXTAREA|INPUT)$/.test(t.tagName) || t.classList.contains('tin')) return;
  if (/^Arrow/.test(key)) { if (t.tagName === 'TEXTAREA') moveIn(t, key); return; }
  const ch = key === 'Tab' ? '\t' : key; if (ch.length === 1 && !ctrl) { t.setRangeText(ch, t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); }
};
S.attach = function (term) {
  if (term.soft || !UI.device || !UI.device.touch()) return; term.soft = true;
  term.ta.setAttribute('autocorrect', 'off'); term.ta.setAttribute('enterkeyhint', 'send'); term.ta.setAttribute('inputmode', 'text');
  let ctrl = false; const bar = h('div.kbar', { role: 'toolbar', 'aria-label': 'Touches du terminal' });
  const hold = e => { e.preventDefault(); e.stopPropagation(); };   /* garder le clavier virtuel ouvert : le bouton ne prend pas le focus */
  let ctrlBtn = null; const setCtrl = v => { ctrl = v; if (ctrlBtn) { ctrlBtn.classList.toggle('on', v); ctrlBtn.setAttribute('aria-pressed', String(v)); } };
  (KEYS[term.theme] || KEYS.cmd).forEach(k => {
    const nm = NAMES[k]; const isC = /^\^./.test(k);
    const b = h('button.kbk' + (k.length > 1 ? '.w' : ''), { type: 'button', tabindex: -1, 'aria-label': nm ? nm[1] : isC ? 'Ctrl + ' + k[1] : k, on: { mousedown: hold, click: e => {
      e.stopPropagation();
      if (k === 'Ctrl') { setCtrl(!ctrl); return; }
      if (isC) S.press(term, k[1].toLowerCase(), true); else S.press(term, nm ? nm[0] : k, ctrl);
      setCtrl(false);
    } } }, isC ? 'Ctrl+' + k[1] : k);
    if (k === 'Ctrl') ctrlBtn = b; bar.append(b);
  });
  /* Ctrl armé puis lettre du clavier virtuel */
  term.softCtrl = ch => { if (!ctrl) return false; setCtrl(false); S.press(term, ch.toLowerCase(), true); return true; };
  term.el.classList.add('soft'); term.el.append(bar); term.kbar = bar;
  term.el.addEventListener('beforeinput', e => { if (ctrl && e.data && e.data.length === 1) { e.preventDefault(); term.softCtrl(e.data); } }, true);
  /* raccourcis affichés au pied de nano : on peut les toucher */
  term.el.addEventListener('click', e => { const n = e.target.closest && e.target.closest('.nkey'); if (!n) return; const t = n.querySelector('b').textContent.trim(); e.stopPropagation(); if (t[0] === '^') S.press(term, t.slice(1).toLowerCase(), true); else if (/^[YN]$/.test(t)) S.press(term, t.toLowerCase()); });
  S.sync(term);
};
/* vi n'a pas de champ de saisie : on lui en donne un, caché, dont chaque caractère devient une touche */
S.viInput = function (root, key) {
  if (!UI.device || !UI.device.touch()) return null;
  const ta = h('textarea.tin', { autocapitalize: 'off', autocomplete: 'off', spellcheck: false, 'aria-label': 'Saisie de l’éditeur vi', value: MARK });
  ta.setAttribute('autocorrect', 'off');
  ta.addEventListener('input', () => { const v = ta.value; if (v.indexOf(MARK) < 0) key(pseudo('Backspace')); for (const ch of v.replace(MARK, '')) key(pseudo(ch === '\n' ? 'Enter' : ch)); ta.value = MARK; ta.setSelectionRange(1, 1); });
  root.append(ta); root.addEventListener('click', () => ta.focus({ preventScroll: true }));
  return ta;
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
