/* ============================================================================
   Planificateur de tâches (taskschd.msc) : lit et commande d.win.tasks (moteur : src/engine/37-laps-gmsa.js).
   Lecture, exécution, activation, suppression et changement d'heure ou de programme. La création reste en PowerShell : l'assistant réel
   demande un mot de passe, qu'un gMSA n'a pas (constat du TP).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, UI = SIM.ui, E = SIM.emu, h = UI.h, TK = SIM.wtask, W_ = E.win;
SIM.AVREG['taskschd-gui'] = 'Planificateur de tâches : colonnes, onglets (Général, Déclencheurs, Actions, Conditions, Paramètres, Historique), « Prêt », « À 22:00 tous les jours » et options de sécurité relevés sur les captures du TP ; phrases de la colonne « Résultat de la dernière exécution » reconstituées, code hexadécimal exact. Création d’une tâche, conditions, historique et bibliothèque Microsoft non simulés.';
const fmt = ms => { const d = new Date(ms); return U.pad2(d.getUTCDate()) + '/' + U.pad2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ' ' + U.pad2(d.getUTCHours()) + ':' + U.pad2(d.getUTCMinutes()) + ':' + U.pad2(d.getUTCSeconds()); };
const RES = { 0: 'L’opération a réussi.', [TK.NEVER]: 'La tâche n’a pas encore été exécutée.', [TK.BADLOGON]: 'Le nom d’utilisateur ou le mot de passe est incorrect.' };
const resTxt = t => { const c = t._last ? t._last.result : TK.NEVER; return (RES[c] ? RES[c] + ' ' : '') + '(0x' + c.toString(16).toUpperCase() + ')'; };
const trigTxt = t => (t.trigger ? 'À ' + t.trigger.at + ' tous les jours' : '');
W_.apps.taskschd = 'taskschd'; W_.apps['taskschd.msc'] = 'taskschd';
UI.app('taskschd', {
  title: 'Planificateur de tâches', icon: 'clock', admin: true, single: true,
  open: desk => {
    const d = desk.d, W = desk.W; let win, api, lv; const det = h('div.evdet');
    /* lire la liste, c'est lire le résultat de la dernière exécution : même preuve que Get-ScheduledTaskInfo */
    const seen = () => TK.list(d).forEach(t => desk.env.obs('task:' + d.id + ':' + t.name, TK.proof(W, d, t)));
    const rows = () => TK.list(d).map(t => { const nx = TK.nextRun(W, d, t); return { t, name: t.name, st: t.enabled === false ? 'Désactivé' : 'Prêt', trig: trigTxt(t), next: nx && t.enabled !== false ? fmt(nx) : '', last: t._last ? fmt(t._last.t) : '', res: resTxt(t) }; });
    const general = t => h('div.pad', UI.w.field('Nom :', h('span', t.name), { lw: 120 }), UI.w.field('Emplacement :', h('span', '\\'), { lw: 120 }), UI.w.field('Description :', h('span', t.desc || ''), { lw: 120 }),
      UI.w.group('Options de sécurité', h('div', 'Lors de l’exécution de la tâche, utiliser le compte d’utilisateur suivant :'), h('div', { style: { fontWeight: 600, margin: '4px 0' } }, t.user), UI.w.check('Exécuter même si l’utilisateur n’est pas connecté', true, null, { disabled: true }), h('br'), UI.w.check('Exécuter avec les autorisations maximales', !!t.highest, null, { disabled: true })));
    const table = (cols, r) => { const l = UI.w.listView({ columns: cols, rows: r, empty: '' }); l.el.style.height = '110px'; return l.el; };
    const detail = r => {
      UI.clear(det); if (!r) { det.append(h('div.muted.pad', 'Sélectionnez une tâche pour afficher ses propriétés.')); return; } const t = r.t; const na = x => () => h('div.pad.muted', x);
      const tabs = UI.w.tabs([{ label: 'Général', content: () => general(t) }, { label: 'Déclencheurs', content: () => table([{ key: 'a', label: 'Déclencheur', w: 160 }, { key: 'b', label: 'Détails', w: 260 }, { key: 'c', label: 'Statut', w: 100 }], t.trigger ? [{ a: 'Quotidien', b: trigTxt(t), c: 'Activé' }] : []) },
        { label: 'Actions', content: () => table([{ key: 'a', label: 'Action', w: 170 }, { key: 'b', label: 'Détails', w: 560 }], [{ a: 'Démarrer un programme', b: t.exe + ' ' + (t.args || '') }]) }, { label: 'Conditions', content: na('Aucune condition modélisée.') }, { label: 'Paramètres', content: na('Paramètres par défaut.') }, { label: 'Historique (désactivé)', content: na('L’historique de cette tâche est désactivé.') }]); tabs.el.style.height = '100%'; det.append(tabs.el);
    };
    const refresh = () => { const s = lv.selected(); lv.setRows(rows(), true); const r = lv.selected() || (s && rows().find(x => x.name === s.name)); detail(r); api.setActions(actions(r)); seen(); };
    const run = r => {
      if (r.t.enabled === false) { desk.msg({ title: 'Planificateur de tâches', icon: 'error', owner: win, text: 'La tâche est désactivée.' }); return; }
      const x = TK.run(W, d, r.t); if (x.unsupported) { desk.msg({ title: 'Planificateur de tâches', icon: 'warning', owner: win, text: 'Non géré par le simulateur : la tâche n’a pas été exécutée (' + x.unsupported + ').' }); return; }
      desk.env.advance(5); desk.env.touch('task'); desk.act('Planificateur de tâches : exécution de « ' + r.t.name + ' »', { kind: 'ui' }); refresh(); desk.act('Planificateur de tâches : dernier résultat de « ' + r.t.name + ' » = ' + resTxt(r.t), { kind: 'read' });
    };
    const toggle = r => { r.t.enabled = r.t.enabled === false; desk.env.touch('task'); desk.change('Planificateur de tâches : « ' + r.t.name + ' » ' + (r.t.enabled ? 'activée' : 'désactivée'), { dev: d.id }); refresh(); };
    const del = r => UI.confirm(desk, win, { title: 'Planificateur de tâches', text: 'Voulez-vous supprimer cette tâche ?', onYes: () => { d.win.tasks = TK.list(d).filter(x => x !== r.t); desk.env.touch('task'); desk.change('Planificateur de tâches : « ' + r.t.name + ' » supprimée', { dev: d.id }); refresh(); } });
    const props = r => {
      const t = r.t; const at = UI.w.text(t.trigger ? t.trigger.at : '', { w: 70 }), exe = UI.w.text(t.exe, { w: 330 }), args = UI.w.text(t.args || '', { w: 330 }); const mark = () => ps.markDirty(); [at, exe, args].forEach(i => i.addEventListener('input', mark));
      const save = () => {
        const a = at.value.trim(); if (a && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(a)) { desk.msg({ title: 'Planificateur de tâches', icon: 'error', owner: win, text: 'L’heure de début n’est pas valide (hh:mm).' }); return false; } if (!exe.value.trim()) { desk.msg({ title: 'Planificateur de tâches', icon: 'error', owner: win, text: 'Indiquez un programme ou un script.' }); return false; }
        const nt = a ? { at: a.padStart(5, '0') } : null; const bef = JSON.stringify([t.trigger, t.exe, t.args || '']); if (bef === JSON.stringify([nt, exe.value.trim(), args.value.trim()])) return true;
        t.trigger = nt; t.exe = exe.value.trim(); t.args = args.value.trim(); desk.env.touch('task'); desk.change('Planificateur de tâches : « ' + t.name + ' » modifiée', { dev: d.id }); refresh(); return true;
      };
      const ps = UI.w.propertySheet({ wm: desk.wm, owner: win, title: 'Propriétés de ' + t.name + ' (Ordinateur local)', icon: 'clock', w: 620, h: 420, tabs: [{ label: 'Général', content: () => general(t) }, { label: 'Déclencheurs', content: () => h('div.pad', UI.w.field('Lancer la tâche :', h('span', 'À l’heure programmée, tous les jours'), { lw: 150 }), UI.w.field('Démarrer à (hh:mm) :', at, { lw: 150 })) }, { label: 'Actions', content: () => h('div.pad', UI.w.field('Action :', h('span', 'Démarrer un programme'), { lw: 190 }), UI.w.field('Programme/script :', exe, { lw: 190 }), UI.w.field('Ajouter des arguments :', args, { lw: 190 })) }], onOk: save, onApply: save });
    };
    const items = r => [{ label: 'Exécuter', disabled: r.t.enabled === false, fn: () => run(r) }, { label: 'Fin', disabled: true }, { label: r.t.enabled === false ? 'Activer' : 'Désactiver', fn: () => toggle(r) }, { label: 'Exporter…', disabled: true }, { label: 'Propriétés', def: true, fn: () => props(r) }, { label: 'Supprimer', fn: () => del(r) }];
    const create = () => desk.msg({ title: 'Planificateur de tâches', icon: 'info', owner: win, text: 'Création non simulée dans cette fenêtre : l’assistant réel demande un mot de passe, et personne ne connaît celui d’un gMSA.\nUtilise PowerShell : New-ScheduledTaskPrincipal -LogonType Password, puis Register-ScheduledTask.' });
    const actions = r => [{ title: 'Bibliothèque du Planificateur de tâches', items: [{ label: 'Créer une tâche de base…', disabled: true }, { label: 'Créer une tâche…', fn: create }, { label: 'Actualiser', fn: refresh }] }].concat(r ? [{ title: 'Élément sélectionné', items: items(r).filter(x => !x.disabled) }] : []);
    lv = UI.w.listView({ columns: [{ key: 'name', label: 'Nom', w: 130, icon: () => 'clock' }, { key: 'st', label: 'Statut', w: 60 }, { key: 'trig', label: 'Déclencheurs', w: 145 }, { key: 'next', label: 'Prochaine exécution', w: 128 }, { key: 'last', label: 'Dernière exécution', w: 128 }, { key: 'res', label: 'Résultat de la dernière exécution', w: 215 }], rows: rows(), key: r => r.name, onSelect: r => { detail(r); api.setActions(actions(r)); }, onOpen: r => props(r), onContext: (r, e) => UI.w.contextMenu(e.clientX, e.clientY, items(r)), onDelete: r => del(r), onRefresh: refresh, empty: 'Aucune tâche dans ce dossier.' });
    const mid = h('div.evmid', h('div.evlist', lv.el), det);
    const menu = [{ label: 'Fichier', items: [{ label: 'Quitter', fn: () => win.close() }] }, { label: 'Action', items: () => { const r = lv.selected(); return (r ? items(r).concat(['-']) : []).concat([{ label: 'Créer une tâche…', fn: create }, { label: 'Actualiser', fn: refresh }]); } }, { label: 'Affichage', items: [{ label: 'Actualiser', fn: refresh }] }, { label: '?', items: [{ label: 'À propos', disabled: true }] }];
    win = UI.w.mmc({ wm: desk.wm, title: 'Planificateur de tâches', icon: 'clock', w: 1100, h: 560, wideTree: true, menu, roots: [{ key: 'root', label: 'Planificateur de tâches (Local)', icon: 'clock', expanded: true, children: [{ key: 'lib', label: 'Bibliothèque du Planificateur de tâches', icon: 'folder' }] }], select: 'lib', onSelect: (n, a) => {
      api = a; if (n.key === 'root') { a.setMid(h('div.pad.muted', 'Sélectionnez la bibliothèque pour afficher les tâches.')); a.setActions([]); return; } a.setMid(mid); lv.setRows(rows(), true); detail(lv.selected()); a.setActions(actions(lv.selected())); seen();
    }, onRefresh: refresh });
    api = win.mmc; win.appId = 'taskschd'; desk.act('Ouverture du Planificateur de tâches', { kind: 'ui' }); return win;
  }
});
})(typeof globalThis !== 'undefined' ? globalThis : window);
