/* ============================================================================
   Aides de dialogue communes aux applications du bureau Windows.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui, h = UI.h;

/* Boîte de dialogue modale : body = élément ou fonction ; buttons : [{ label, def, fn(win) }] ; fn retourne false pour garder la boîte ouverte */
UI.dialog = function (desk, owner, o) {
  let win; const bar = h('div.mbbtns', (o.buttons || [{ label: 'OK', def: true }]).map(b => UI.w.btn(b.label, () => { if (b.fn && b.fn(win) === false) { focusFirst(true); return; } win.close(true); }, { def: !!b.def, disabled: !!b.disabled })));
  const body = typeof o.body === 'function' ? o.body(() => win) : o.body;
  win = desk.wm.open({ title: o.title || '', icon: o.icon, w: o.w || 420, h: o.h || 260, owner: owner || undefined, resizable: !!o.resizable, minimizable: false, maximizable: false, className: o.className || 'dlg2', body: () => h('div.pad.dlgbody', body, bar) });
  win.bar = bar;
  /* comme sous Windows : le curseur est dans le premier champ, Entrée valide, Échap annule (sauf au doigt : le clavier virtuel ne s'ouvre pas tout seul) */
  const touch = g.matchMedia && g.matchMedia('(pointer: coarse)').matches;
  /* again : après un bouton qui n'a pas fermé la fenêtre (page suivante d'un assistant, saisie refusée) */
  function focusFirst(again) {
    setTimeout(() => {
      const cur = document.activeElement; if (!win || win.closed || touch || win.children.length) return;
      if (win.el.contains(cur) && cur !== win.el && !(again && bar.contains(cur))) return;
      const f = Array.from(win.el.querySelectorAll('.dlgbody input[type=text], .dlgbody input[type=password], .dlgbody textarea')).find(x => !x.disabled && !x.readOnly); (f || win.el).focus();
    }, 20);
  }
  focusFirst(false);
  win.el.addEventListener('keydown', e => {
    if (e.defaultPrevented || win.children.length) return;
    if (e.key === 'Enter' && !e.target.closest('button, textarea, select, .lvb, .tv, .term')) { const b = bar.querySelector('button.def:not([disabled])'); if (b) { e.preventDefault(); b.click(); } }
    else if (e.key === 'Escape') { const b = Array.from(bar.querySelectorAll('button')).find(x => /^(annuler|fermer)$/i.test(x.textContent)); if (b) { e.preventDefault(); b.click(); } }
  });
  return win;
};
/* Confirmation Oui / Non */
/* espaces insécables d'un texte français affiché (ticket, critère de clôture) : pas de guillemet ni de « : » seul en début de ligne.
   Réservé aux textes à lire : une commande à recopier garde ses espaces ordinaires. */
UI.typo = s => (typeof s === 'string' ? s.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»').replace(/([\p{L}\d»)]) ([:;?!])(?=\s|$)/gu, '$1\u00a0$2') : s);
UI.confirm = function (desk, owner, o) {
  desk.msg({ title: o.title || '', icon: o.icon || 'question', owner, text: o.text, buttons: [{ label: o.yes || 'Oui', default: true, fn: o.onYes }, { label: o.no || 'Non', fn: o.onNo }] });
};
/* Saisie d'une valeur texte */
UI.prompt = function (desk, owner, o) {
  const t = UI.w.text(o.value || '', { w: o.fw || 280 }); const err = h('div', { style: { color: '#b00020', minHeight: '16px', marginTop: '4px' } });
  const w = UI.dialog(desk, owner, { title: o.title, w: o.w || 420, h: o.h || 190, body: h('div', h('div', { style: { marginBottom: '6px' } }, o.label || ''), t, err), buttons: [{ label: 'OK', def: true, fn: () => { const r = o.onOk(t.value); if (typeof r === 'string') { err.textContent = r; return false; } if (r === false) return false; } }, { label: 'Annuler' }] });
  setTimeout(() => t.focus(), 30); return w;
};
/* Pile de lignes de formulaire */
UI.rows = (pairs, lw) => h('div', pairs.map(p => (p ? UI.w.field(p[0], p[1], { lw: lw || 140 }) : h('div', { style: { height: '8px' } }))));
})(typeof globalThis !== 'undefined' ? globalThis : window);
