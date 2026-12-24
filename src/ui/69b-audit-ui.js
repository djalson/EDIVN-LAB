/* ============================================================================
   Fenêtres du chapitre 15 (audit et centralisation des journaux) :
   - Éditeur de gestion des stratégies de groupe : stratégie d'audit de base et avancée, option « force… », taille du journal
     Sécurité, Gestionnaire d'abonnements cible. Entrées visibles seulement si l'audit est modélisé (SIM.audit.on) ;
   - Observateur d'événements : nœud Abonnements (liste, création, propriétés, état d'exécution) et taille du journal Sécurité ;
   - Utilisateurs et ordinateurs AD : SERVICE RÉSEAU comme membre du groupe Lecteurs des journaux d'événements.
   Appelées par 60-app-svc-evt.js, 67-app-aduc.js et 68-app-gpmc.js. Moteur : src/engine/74-audit-wef.js.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, UI = SIM.ui, AU = SIM.audit, WIN = SIM.win, h = UI.h;
const A_ = UI.audit = {};
SIM.AVREG['audit-gui-gpo'] = 'Éditeur de GPO, audit : nœuds, colonnes (« Sous-catégorie », « Événements d’audit »), « Réussite, Échec », taille en kilo-octets et « Configurer le Gestionnaire d’abonnements cible » viennent de captures ; valeur affichée d’une sous-catégorie (« Succès et échec »), textes des cases à cocher, bornes de la taille (64 à 4 194 240 Ko) reconstitués.';
SIM.AVREG['audit-gui-abonnements'] = 'Observateur d’événements, Abonnements : colonnes, « Propriétés de l’abonnement », « Filtre de requête », « Paramètres d’abonnement avancés » et état d’exécution viennent de captures ; question posée à la première ouverture (configuration du service), messages d’erreur et texte d’une source inactive reconstitués.';
SIM.AVREG['audit-gui-limites'] = 'Abonnements : seul le type « initialisé par l’ordinateur source », le journal Sécurité et la destination Événements transférés sont simulés ; le filtre n’accepte que des ID (listes et plages).';
const errBox = () => h('div', { style: { color: '#b00020', minHeight: '16px', marginTop: '6px' } });
const ck = el => el.querySelector('input').checked;
const SECU = ['Stratégies', 'Paramètres Windows', 'Paramètres de sécurité'];

/* ------------------------------------------------------------------ éditeur de GPO */
const ENTRIES = [].concat(
  AU.CATS.slice().sort((a, b) => a.basic.localeCompare(b.basic, 'fr')).map(c => ({ id: 'audit.basic.' + c.key, path: SECU.concat('Stratégies locales', 'Stratégie d’audit'), label: c.basic, kind: 'basic' })),
  [{ id: 'audit.force', path: SECU.concat('Stratégies locales', 'Options de sécurité'), label: AU.FORCE_LABEL, kind: 'force' },
    { id: 'evtlog.security.maxKB', path: SECU.concat('Journal des événements'), label: AU.label('evtlog.security.maxKB'), kind: 'size' }],
  ['connexion', 'comptes', 'suivi', 'ds', 'session', 'objets', 'strategie', 'privilege', 'systeme'].reduce((l, k) => { const c = AU.CATS.find(x => x.key === k); return l.concat(AU.SUBS.filter(s => s.cat === k).map(s => ({ id: 'audit.adv.' + s.key, path: SECU.concat('Configuration avancée de la stratégie d’audit', 'Stratégies d’audit', c.gpo), label: s.gpo, kind: 'adv' }))); }, []),
  [{ id: 'wef.submgr', path: ['Stratégies', 'Modèles d’administration', 'Composants Windows', 'Transfert d’événements'], label: AU.label('wef.submgr'), kind: 'mgr' }]
).map(e => Object.assign({ scope: 'computer', audit: true }, e));
A_.gpoEntries = W => (AU.on(W) ? ENTRIES : []);
const BASIC = v => ({ SF: 'Réussite, Échec', S: 'Réussite', F: 'Échec' }[v] || 'Pas d’audit');
/* valeur lisible d'un paramètre de GPO (éditeur, rapport, résultats) ; null = pas un paramètre d'audit */
A_.show = (id, v) => (/^audit\.adv\./.test(id) ? AU.VAL(v) : /^audit\.basic\./.test(id) ? BASIC(v) : id === 'audit.force' ? (v ? 'Activé' : 'Désactivé') : id === 'evtlog.security.maxKB' ? v + ' kilo-octets' : id === 'wef.submgr' ? String(v) : null);
A_.valTxt = (c, s) => (c.kind === 'mgr' ? (s ? 'Activé' : 'Non configuré') : s ? A_.show(c.id, s.value) : c.kind === 'adv' ? 'Non configuré' : 'Non défini');
A_.columns = items => { const k = items[0] && items[0].audit && items[0].kind; return k === 'adv' ? ['Sous-catégorie', 'Événements d’audit'] : k === 'mgr' || !k ? null : ['Stratégie', 'Paramètre de stratégie']; };
/* boîte de propriétés d'un paramètre ; x : { desk, win, gpo, A, entry, setting, done(texte) } */
A_.edit = function (x) {
  const c = x.entry, s = x.setting; const err = errBox(); let body, read;
  if (c.kind === 'basic' || c.kind === 'adv') {
    const on = UI.w.check(c.kind === 'adv' ? 'Configurer les événements d’audit suivants :' : 'Définir ces paramètres de stratégie', !!s, () => sync()); const v = s ? s.value : '';
    const ok = UI.w.check(c.kind === 'adv' ? 'Succès' : 'Réussite', v.indexOf('S') >= 0), ko = UI.w.check('Échec', v.indexOf('F') >= 0);
    const sync = () => [ok, ko].forEach(e => { e.querySelector('input').disabled = !ck(on); }); sync();
    body = h('div', on, c.kind === 'basic' ? h('div', { style: { margin: '8px 0 4px' } }, 'Auditer les tentatives des types suivants :') : null, h('div', { style: { margin: '6px 0 0 22px' } }, ok, ko));
    read = () => (ck(on) ? (ck(ok) ? 'S' : '') + (ck(ko) ? 'F' : '') : null);
  } else if (c.kind === 'force') {
    const on = UI.w.check('Définir ce paramètre de stratégie', !!s, () => sync()); const a = UI.w.radio('force', 'Activé', !!s && !!s.value), b = UI.w.radio('force', 'Désactivé', !!s && !s.value);
    const sync = () => [a, b].forEach(e => { e.querySelector('input').disabled = !ck(on); }); sync();
    body = h('div', on, h('div', { style: { margin: '6px 0 0 22px' } }, a, b)); read = () => (!ck(on) ? null : ck(a) ? 1 : ck(b) ? 0 : (err.textContent = 'Choisissez Activé ou Désactivé.', undefined));
  } else if (c.kind === 'size') {
    const on = UI.w.check('Définir ce paramètre de stratégie', !!s, () => { n.disabled = !ck(on); if (!n.disabled) n.focus(); }); const n = UI.w.text(s ? s.value : '', { w: 110, disabled: !s });
    body = h('div', on, h('div', { style: { margin: '8px 0' } }, n, ' kilo-octets')); read = () => { if (!ck(on)) return null; const v = n.value.replace(/\s/g, ''); if (!/^\d+$/.test(v) || +v < 64 || +v > AU.MAX_KB) { err.textContent = 'La valeur doit être comprise entre 64 et 4194240.'; return undefined; } return Math.floor(+v / 64) * 64; };
  } else {
    let val = s ? String(s.value) : ''; const nc = UI.w.radio('mgr', 'Non configuré', !s, () => { show.disabled = true; }), en = UI.w.radio('mgr', 'Activé', !!s, () => { show.disabled = false; }); const shown = h('div.muted', { style: { margin: '6px 0', wordBreak: 'break-all' } });
    const paint = () => { shown.textContent = val ? '1 valeur : ' + val : 'Aucune valeur.'; }; paint();
    const open = () => { const t = UI.w.text(val, { w: 560 }); UI.dialog(x.desk, dlg, { title: 'Afficher le contenu', w: 640, h: 200, body: h('div', h('div', { style: { fontWeight: 600, marginBottom: '6px' } }, 'SubscriptionManagers'), UI.w.field('Valeur', t, { lw: 50 })), buttons: [{ label: 'OK', def: true, fn: () => { val = t.value.trim(); paint(); } }, { label: 'Annuler' }] }); setTimeout(() => t.focus(), 30); };
    const show = UI.w.btn('Afficher…', open, { disabled: !s });
    body = h('div', nc, en, h('div', { style: { margin: '10px 0 4px' } }, 'Options : SubscriptionManagers ', show), shown, h('div.muted', 'Syntaxe pour HTTP : Server=http://<nom complet du collecteur>:5985/wsman/SubscriptionManager/WEC,Refresh=<secondes>'));
    read = () => { if (!ck(en)) return null; if (!val) { err.textContent = 'Entrez au moins une valeur (Afficher…).'; return undefined; } return val; };
  }
  const dlg = UI.dialog(x.desk, x.win, { title: 'Propriétés de ' + c.label, w: 560, h: c.kind === 'mgr' ? 340 : 270, body: h('div', body, err), buttons: [{ label: 'OK', def: true, fn: () => {
    err.textContent = ''; const v = read(); if (v === undefined) return false; if (v === (s ? s.value : null)) return; AU.gpoSet(x.A, x.gpo.name, c.id, v);
    x.done(c.label + ' = ' + (v === null ? (c.kind === 'adv' || c.kind === 'mgr' ? 'Non configuré' : 'Non défini') : A_.show(c.id, v)));
  } }, { label: 'Annuler' }] });
  return dlg;
};

/* ------------------------------------------------------------------ groupe Lecteurs des journaux d'événements */
A_.isReaders = gr => AU.norm(gr.name) === AU.norm(AU.READERS);
A_.resolveNS = text => (AU.isNS(text) || /^service r/.test(U.plain(text)) && U.plain('service réseau').indexOf(U.plain(text)) === 0 ? { kind: 'group', obj: { name: 'SERVICE RÉSEAU' }, member: AU.NS, label: 'SERVICE RÉSEAU' } : null);

/* ------------------------------------------------------------------ Observateur d'événements : lecture et propriétés du journal */
A_.onRead = (desk, target, list) => { if (AU.on(desk.W)) AU.onRead(desk.env, target, list); };
/* propriétés du journal Sécurité d'une machine auditée ; false = boîte d'origine */
A_.logProps = function (desk, win, cur, target, count) {
  if (cur.chan !== 'Sécurité' || !AU.has(target)) return false; const n = UI.w.text(AU.logKB(target), { w: 110 }); const err = errBox();
  desk.env.obs('evtlog:' + target.id + ':Security', true);
  UI.dialog(desk, win, { title: 'Propriétés du journal - Sécurité (Type : Administration)', w: 560, h: 330, body: h('div', UI.w.field('Nom complet :', h('span', 'Security'), { lw: 200 }), UI.w.field('Chemin d’accès au journal :', h('span', '%SystemRoot%\\System32\\Winevt\\Logs\\Security.evtx'), { lw: 200 }), UI.w.field('Nombre d’événements :', h('span', String(count)), { lw: 200 }), UI.w.field('Taille maximale du journal (Ko) :', n, { lw: 200 }), h('div', { style: { margin: '8px 0 0' } }, 'Lorsque la taille maximale du journal des événements est atteinte :'), UI.w.radio('keep', 'Remplacer les événements si nécessaire (les événements les plus anciens en premier)', true), err),
    buttons: [{ label: 'OK', def: true, fn: () => { const v = +n.value.replace(/\s/g, ''); if (!v || v < 1024 || v > AU.MAX_KB || v % 64) { err.textContent = 'Entrez un multiple de 64, entre 1024 et 4194240.'; return false; } if (v === AU.logKB(target)) return; if (target.id !== desk.devId) { err.textContent = 'Modifiez la taille depuis la machine elle-même.'; return false; } target.win.audit.logKB = v; target._rt.logKB = v; desk.env.touch('evtlog'); desk.change('Journal Sécurité de ' + target.name + ' : taille maximale = ' + v + ' Ko', { dev: target.id }); } }, { label: 'Annuler' }] });
  return true;
};

/* ------------------------------------------------------------------ Abonnements */
const MODE = [['Normal', 'Normale'], ['MinBandwidth', 'Réduire la bande passante'], ['MinLatency', 'Minimiser la latence']];
const listIds = text => { const out = []; for (const p of text.split(/[,;\s]+/).filter(Boolean)) { const m = /^(\d+)(?:-(\d+))?$/.exec(p); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; if (b < a || b - a > 200) return null; for (let i = a; i <= b; i++) if (out.indexOf(i) < 0) out.push(i); } return out; };
const cSid = (A, name) => (A.computers.some(c => AU.norm(c.name) === AU.norm(name)) ? A.netbios + '\\' + name.toUpperCase() + '$' : A.netbios + '\\' + name);
/* page « Abonnements » ; ctx : { desk, win, api, target, reload() } */
A_.subs = function (ctx) {
  const { desk, win, api, target: d } = ctx; const W = desk.W;
  if (!d.win.svc.Wecsvc) { api.setMid(h('div.pad.muted', 'Les abonnements ne sont simulés que dans les missions du chapitre « Voir et prouver » (audit et journaux).')); api.setActions([{ title: 'Abonnements', items: [{ label: 'Créer un abonnement…', disabled: true }] }]); api.status(''); return; }
  const local = d.id === desk.devId; const subs = () => (d.win.wec && d.win.wec.subs) || []; const running = () => WIN.svcRunning(d, 'Wecsvc') && !!d.win.wec;
  const change = txt => { desk.env.touch('wecsub'); desk.change(txt, { dev: d.id }); draw(); };
  const ask = () => UI.confirm(desk, win, { title: 'Observateur d’événements', text: 'Pour utiliser les abonnements, le service Collecteur d’événements de Windows doit être en cours d’exécution et configuré.\nVoulez-vous démarrer ce service et le configurer pour qu’il démarre automatiquement quand cet ordinateur redémarre ?', onYes: () => { AU.quickConfig(W, d); desk.env.advance(2); change('Service Collecteur d’événements configuré sur ' + d.name); } });
  const lv = UI.w.listView({ columns: [{ key: 'id', label: 'Nom', w: 140, icon: () => 'list' }, { key: 'st', label: 'Statut', w: 60 }, { key: 'type', label: 'Type', w: 145 }, { key: 'n', label: 'Ordinateurs sources', w: 130 }, { key: 'log', label: 'Journal de destination', w: 150 }, { key: 'desc', label: 'Description', w: 240 }], rows: [], key: r => r.id, onSelect: () => acts(), onOpen: r => sheet(r.s), onContext: (r, e) => UI.w.contextMenu(e.clientX, e.clientY, items(r.s)), empty: 'Aucun abonnement.' });
  const rt = s => AU.status(W, d, s);
  const draw = () => { AU.sync(W); lv.setRows(subs().map(s => { const r = rt(s); return { s, id: s.id, st: r.state === 'Active' ? 'Actif' : r.state === 'Disabled' ? 'Désactivé' : 'Inactif', type: 'Initialisé par la source', n: r.sources.length, log: 'Événements transférés', desc: s.desc || '' }; }), true); api.status(subs().length + ' abonnement(s)'); acts(); };
  const items = s => [{ label: 'Propriétés', def: true, fn: () => sheet(s) }, { label: s.enabled === false ? 'Activer' : 'Désactiver', fn: () => { if (!guard()) return; s.enabled = s.enabled === false; change('Abonnement ' + s.id + (s.enabled ? ' activé' : ' désactivé')); } }, { label: 'État d’exécution', fn: () => status(s) }, { label: 'Réessayer', disabled: s.enabled === false, fn: () => { desk.env.touch('wecrs'); draw(); } }, { label: 'Supprimer', fn: () => { if (!guard()) return; UI.confirm(desk, win, { title: 'Observateur d’événements', text: 'Voulez-vous supprimer l’abonnement « ' + s.id + ' » ?', onYes: () => { d.win.wec.subs = subs().filter(x => x !== s); change('Abonnement ' + s.id + ' supprimé'); } }); } }];
  const guard = () => { if (!local) { desk.msg({ title: 'Observateur d’événements', icon: 'warning', owner: win, text: 'Le simulateur ne modifie les abonnements que depuis le collecteur lui-même (' + d.name + ').' }); return false; } if (!running()) { ask(); return false; } return true; };
  const acts = () => { const r = lv.selected(); api.setActions([{ title: 'Abonnements', items: [{ label: 'Créer un abonnement…', fn: () => { if (guard()) sheet(null); } }, { label: 'Actualiser', fn: draw }] }].concat(r ? [{ title: r.id, items: items(r.s) }] : [])); };
  const status = s => {
    AU.sync(W); const r = rt(s); const act = r.sources.filter(x => x.state === 'Active').length; if (act) desk.env.obs('wec:' + d.id + ':' + s.id, true);
    UI.dialog(desk, win, { title: 'État d’exécution de l’abonnement - ' + s.id, w: 600, h: 340, body: h('div', h('div', 'Ordinateurs sources : ' + r.sources.length + ' Total, ' + act + ' Actif'), h('div.dlist.tall', { style: { marginTop: '8px' } }, r.sources.length ? r.sources.map(x => h('div.dli', '[' + x.host + '] - ' + (x.state === 'Active' ? 'Actif - : aucun état supplémentaire.' : x.state === 'Disabled' ? 'Désactivé' : 'Inactif'))) : h('div.muted', 'Aucun ordinateur source.'))), buttons: [{ label: 'Fermer', def: true }] });
  };
  /* propriétés : création (s = null) ou modification */
  const sheet = s => {
    if (!guard()) return; const t = UI.ad.target(desk); const st = s ? { mode: s.mode, ids: (s.ids || []).slice(), sources: (s.sources || []).slice(), q: true } : { mode: 'Normal', ids: [], sources: [], q: false };
    const nm = UI.w.text(s ? s.id : '', { w: 300, readonly: !!s }), ds = UI.w.text(s ? s.desc || '' : '', { w: 380 }); const err = errBox(); const sum = h('div.muted', { style: { margin: '4px 0 8px', wordBreak: 'break-word' } });
    const paint = () => { err.textContent = ''; sum.textContent = 'Ordinateurs : ' + (st.sources.map(x => (t.err ? x : cSid(t.A, x))).join(', ') || 'aucun') + '. Événements : ' + (!st.q ? 'non définis' : 'Sécurité, ' + (st.ids.length ? 'ID ' + st.ids.join(', ') : 'tous les ID')) + '. Optimisation : ' + MODE.find(m => m[0] === st.mode)[1] + '.'; }; paint();
    const groups = () => { if (t.err) { desk.msg({ title: 'Groupes d’ordinateurs', icon: 'error', owner: dlg, text: t.err }); return; } let sel; const cur = st.sources.slice(); const box = h('div.dlist.tall'); const dr = () => { UI.clear(box); cur.forEach((x, i) => box.append(h('div.dli' + (i === sel ? '.sel' : ''), { on: { click: () => { sel = i; dr(); } } }, cSid(t.A, x)))); }; dr();
      const w2 = UI.dialog(desk, dlg, { title: 'Groupes d’ordinateurs', w: 500, h: 330, body: h('div', box, h('div', { style: { display: 'flex', gap: '8px', marginTop: '6px' } }, UI.w.btn('Ajouter des ordinateurs du domaine…', () => UI.ad.pick(desk, w2, t, { kinds: ['computer', 'group'], title: 'Sélectionnez un ordinateur ou un groupe', onOk: res => { res.forEach(r => { const n = r.kind === 'computer' ? r.obj.name.toUpperCase() : r.obj.name; if (cur.indexOf(n) < 0) cur.push(n); }); dr(); } })), UI.w.btn('Supprimer', () => { if (sel !== undefined) { cur.splice(sel, 1); sel = undefined; dr(); } }))), buttons: [{ label: 'OK', def: true, fn: () => { st.sources = cur; paint(); } }, { label: 'Annuler' }] }); };
    const query = () => { const ids = UI.w.text(st.ids.join(','), { w: 400 }); const e2 = errBox(); UI.dialog(desk, dlg, { title: 'Filtre de requête', w: 560, h: 260, body: h('div', UI.w.field('Journaux d’événements :', h('span', 'Sécurité'), { lw: 150 }), UI.w.field('Inclut les ID :', ids, { lw: 150 }), h('div.muted', 'Séparez les ID par des virgules ; une plage s’écrit 4727-4730. Vide : tous les ID.'), e2), buttons: [{ label: 'OK', def: true, fn: () => { const l = listIds(ids.value); if (!l) { e2.textContent = 'Entrez des ID ou des plages d’ID valides.'; return false; } st.ids = l; st.q = true; paint(); } }, { label: 'Annuler' }] }); setTimeout(() => ids.focus(), 30); };
    const adv = () => { let m = st.mode; UI.dialog(desk, dlg, { title: 'Paramètres d’abonnement avancés', w: 440, h: 270, body: h('div', UI.w.group('Optimisation de la remise des événements :', MODE.map(x => UI.w.radio('wecmode', x[1], m === x[0], () => { m = x[0]; })), UI.w.radio('wecmode', 'Personnalisés', false, null, { disabled: true })), UI.w.field('Protocole :', h('span', 'HTTP     Port : 5985'), { lw: 100 })), buttons: [{ label: 'OK', def: true, fn: () => { st.mode = m; paint(); } }, { label: 'Annuler' }] }); };
    const dlg = UI.dialog(desk, win, { title: 'Propriétés de l’abonnement' + (s ? ' - ' + s.id : ''), w: 600, h: 460, body: h('div', UI.w.field('Nom de l’abonnement :', nm, { lw: 150 }), UI.w.field('Description :', ds, { lw: 150 }), UI.w.field('Journal de destination :', h('span', 'Événements transférés'), { lw: 150 }), UI.w.group('Type d’abonnement et ordinateurs sources', UI.w.radio('wectype', 'Initialisation par le collecteur (non simulé)', false, null, { disabled: true }), UI.w.radio('wectype', 'Initialisation par l’ordinateur source', true), UI.w.btn('Sélectionner des groupes d’ordinateurs…', groups)), h('div', { style: { display: 'flex', gap: '8px', margin: '8px 0' } }, UI.w.btn('Sélectionner des événements…', query), UI.w.btn('Avancé…', adv)), sum, err),
      buttons: [{ label: 'OK', def: true, fn: () => {
        const id = nm.value.trim(); if (!id) { err.textContent = 'Entrez un nom d’abonnement.'; return false; } if (!s && AU.sub4(d, id)) { err.textContent = 'Un abonnement portant ce nom existe déjà.'; return false; }
        if (!st.sources.length) { err.textContent = 'Sélectionnez au moins un groupe d’ordinateurs.'; return false; } if (!st.q) { err.textContent = 'Sélectionnez les événements à collecter.'; return false; }
        const o = s || { id, enabled: true, existing: false }; o.desc = ds.value.trim(); o.mode = st.mode; o.ids = st.ids; o.sources = st.sources; if (!s) subs().push(o); change('Abonnement ' + id + (s ? ' modifié' : ' créé') + ' sur ' + d.name);
      } }, { label: 'Annuler' }] });
  };
  api.setMid(lv.el); draw(); if (local && !running()) ask();
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
