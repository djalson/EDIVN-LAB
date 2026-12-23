/* ============================================================================
   Active Directory à la souris : ce que le chapitre 13 demandait de taper.
   - Assistant Délégation de contrôle (clic droit sur une OU, un conteneur ou le domaine) ;
   - Affichage > Fonctionnalités avancées : onglets « Sécurité » et « Éditeur d'attributs » (quota ms-DS-MachineAccountQuota) ;
   - Nouvel objet - Ordinateur ;
   - Centre d'administration Active Directory (dsac.exe) : stratégies de mot de passe affinées et stratégie résultante d'un compte.
   Les fenêtres écrivent les mêmes données que dsacls, Set-ADDomain et New-ADFineGrainedPasswordPolicy (src/engine/36-ad-priv.js).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui, AD = SIM.ad, PR = SIM.adPriv, h = UI.h, ad = UI.ad;
const DG = UI.adDeleg = {};
const lc = s => String(s == null ? '' : s).toLowerCase();
SIM.AVREG['aduc-delegwiz'] = 'Assistant Délégation de contrôle : enchaînement des pages et libellés (tâches courantes, « Créer une tâche personnalisée à déléguer », type d’objet, autorisations) reconstitués ; seule la création d’objets Ordinateur agit, les autres tâches réelles sont annoncées comme non gérées. À vérifier par capture.';
SIM.AVREG['aduc-advanced'] = 'ADUC, Fonctionnalités avancées : l’onglet Sécurité ne montre que les délégations modélisées et l’Éditeur d’attributs du domaine que quelques attributs ; le conteneur System et LostAndFound, visibles sur un vrai domaine, ne sont pas ajoutés à l’arbre.';
SIM.AVREG['dsac-gui'] = 'Centre d’administration Active Directory : arborescence, formulaire « Créer Paramètres de mot de passe » et fenêtre des paramètres résultants reconstitués ; les autres objets y sont en lecture seule. À vérifier par capture.';
const errBox = () => h('div', { style: { color: '#b00020', minHeight: '18px', marginTop: '6px' } });
const boxed = (rows, ht) => h('div', { style: { border: '1px solid #adadad', background: '#fff', height: ht + 'px', overflow: 'auto', padding: '4px 6px', margin: '4px 0' } }, rows);

/* ------------------------------------------------------------------ assistant Délégation de contrôle */
const COMMON = ['Créer, supprimer et gérer les comptes d’utilisateurs', 'Réinitialiser les mots de passe utilisateur et forcer le changement de mot de passe à la prochaine ouverture de session', 'Lire toutes les informations sur l’utilisateur', 'Créer, supprimer et gérer les groupes', 'Modifier l’appartenance à un groupe', 'Gérer les liens de stratégie de groupe'];
const JOIN = 'Joindre un ordinateur au domaine';
const KINDS = ['compte', 'contact', 'Groupe', 'Imprimante', 'Ordinateur', 'Unité d’organisation', 'Utilisateur'];
const NOTE = 'Tâche réelle, non gérée par le simulateur : ici, seule la création d’objets Ordinateur peut être déléguée.';
DG.grant = function (A, dn, who) {
  if (PR.aces(A).some(x => lc(x.dn) === lc(dn) && lc(x.who) === lc(who) && x.right === 'createComputer')) return false;
  A.aces = PR.aces(A).concat([{ dn, who, right: 'createComputer' }]); return true;
};
DG.wizard = function (desk, win, t, dn, changed) {
  const A = t.A, root = ad.domDn(A), isRoot = lc(dn) === lc(root);
  const st = { who: [], mode: 'common', common: {}, scope: 'all', kinds: {}, create: false, del: false, perms: {} };
  const err = errBox(), host = h('div', { style: { height: '290px' } }); let page = 0, dlg;
  const check = (label, get, set) => h('div', { style: { padding: '1px 0' } }, UI.w.check(label, get, set));
  const pages = {
    welcome: () => h('div', h('h3', { style: { margin: '4px 0 12px', fontWeight: 600 } }, 'Assistant Délégation de contrôle'), h('p', 'Cet Assistant vous permet de déléguer le contrôle d’objets Active Directory. Vous pouvez accorder aux utilisateurs l’autorisation de gérer des utilisateurs, des groupes, des ordinateurs, des unités d’organisation et d’autres objets stockés dans Active Directory.'), h('p', 'Pour continuer, cliquez sur Suivant.')),
    who: () => {
      let sel = -1; const list = h('div'); const draw = () => { UI.clear(list); list.append(boxed(st.who.map((x, i) => h('div.dli' + (i === sel ? '.sel' : ''), { on: { click: () => { sel = i; draw(); } } }, x.label + ' (' + A.netbios + '\\' + x.member + ')')), 150)); }; draw();
      return h('div', h('b', 'Utilisateurs ou groupes'), h('p', 'Sélectionnez un ou plusieurs utilisateurs ou groupes auxquels vous souhaitez déléguer le contrôle.'), h('div', 'Utilisateurs et groupes sélectionnés :'), list,
        h('div', { style: { display: 'flex', gap: '8px' } }, UI.w.btn('Ajouter…', () => ad.pick(desk, dlg, t, { kinds: ['user', 'group'], title: 'Sélectionnez des utilisateurs, des ordinateurs ou des groupes', onOk: r => { r.forEach(x => { if (!st.who.some(y => lc(y.member) === lc(x.member))) st.who.push(x); }); err.textContent = ''; draw(); } })), UI.w.btn('Supprimer', () => { if (sel >= 0) { st.who.splice(sel, 1); sel = -1; draw(); } })));
    },
    tasks: () => { const tasks = (isRoot ? [JOIN, COMMON[5]] : COMMON); return h('div', h('b', 'Tâches à déléguer'), h('p', 'Vous pouvez sélectionner des tâches courantes ou créer des tâches personnalisées.'),
      UI.w.radio('dgm', 'Déléguer les tâches courantes suivantes :', st.mode === 'common', () => { st.mode = 'common'; }), boxed(tasks.map(x => check(x, !!st.common[x], v => { st.common[x] = v; })), 140),
      UI.w.radio('dgm', 'Créer une tâche personnalisée à déléguer', st.mode === 'custom', () => { st.mode = 'custom'; })); },
    type: () => h('div', h('b', 'Type d’objet Active Directory'), h('p', { style: { margin: '6px 0' } }, 'Indiquez l’étendue de la tâche que vous voulez déléguer. Déléguer le contrôle de :'),
      UI.w.radio('dgs', 'Ce dossier, des objets existants dans ce dossier et de la création de nouveaux objets dans ce dossier', st.scope === 'all', () => { st.scope = 'all'; }), UI.w.radio('dgs', 'Seulement des objets suivants dans le dossier :', st.scope === 'only', () => { st.scope = 'only'; }),
      boxed(KINDS.map(x => check('Objets ' + x, !!st.kinds[x], v => { st.kinds[x] = v; })), 110), check('Créer les objets sélectionnés dans ce dossier', st.create, v => { st.create = v; }), check('Supprimer les objets sélectionnés dans ce dossier', st.del, v => { st.del = v; })),
    perms: () => h('div', h('b', 'Autorisations'), h('p', 'Sélectionnez les autorisations que vous voulez déléguer.'), h('div', 'Autorisations :'), boxed(['Contrôle total', 'Lire', 'Écrire', 'Créer tous les objets enfants', 'Supprimer tous les objets enfants', 'Lire toutes les propriétés', 'Écrire toutes les propriétés'].map(x => check(x, !!st.perms[x], v => { st.perms[x] = v; })), 170)),
    done: () => h('div', h('h3', { style: { margin: '4px 0 12px', fontWeight: 600 } }, 'Fin de l’Assistant Délégation de contrôle'), h('p', 'Vous avez terminé l’Assistant Délégation de contrôle.'), h('div', 'Vous avez choisi de déléguer le contrôle des objets situés dans le dossier Active Directory suivant'), h('p', A.domain + '/' + (isRoot ? '' : pathOf(dn))), h('div', 'Les groupes, utilisateurs ou ordinateurs auxquels vous avez donné le contrôle sont :'), h('p', st.who.map(x => x.label + ' (' + A.netbios + '\\' + x.member + ')').join(', ')), h('p', st.mode === 'common' ? JOIN : 'Création d’objets Ordinateur dans ce dossier'))
  };
  const flow = () => (st.mode === 'custom' ? ['welcome', 'who', 'tasks', 'type', 'perms', 'done'] : ['welcome', 'who', 'tasks', 'done']);
  /* null = page valide ; sinon le motif */
  const bad = p => {
    if (p === 'who' && !st.who.length) return 'Sélectionnez au moins un utilisateur ou un groupe.';
    if (p === 'tasks' && st.mode === 'common') { const on = Object.keys(st.common).filter(x => st.common[x]); if (!on.length) return 'Sélectionnez au moins une tâche.'; if (on.some(x => x !== JOIN)) return NOTE; }
    if (p === 'type') { const on = KINDS.filter(x => st.kinds[x]); if (st.scope === 'all') return NOTE; if (!on.length) return 'Sélectionnez au moins un type d’objet.'; if (on.length !== 1 || on[0] !== 'Ordinateur' || !st.create || st.del) return NOTE + ' Coche « Objets Ordinateur » et « Créer les objets sélectionnés dans ce dossier ».'; }
    if (p === 'perms' && !Object.keys(st.perms).some(x => st.perms[x])) return 'Sélectionnez au moins une autorisation.';
    return null;
  };
  const draw = () => { UI.clear(host); err.textContent = ''; host.append(pages[flow()[page]]()); if (dlg) { dlg.bar.children[0].disabled = page === 0; dlg.bar.children[1].textContent = flow()[page] === 'done' ? 'Terminer' : 'Suivant >'; } };
  dlg = UI.dialog(desk, win, { title: 'Assistant Délégation de contrôle', w: 560, h: 420, body: h('div', host, err), buttons: [
    { label: '< Précédent', disabled: true, fn: () => { if (page) { page--; draw(); } return false; } },
    { label: 'Suivant >', def: true, fn: () => {
      const cur = flow()[page]; const b = bad(cur); if (b) { err.textContent = b; return false; }
      if (cur !== 'done') { page++; draw(); return false; }
      const n = st.who.filter(x => DG.grant(A, dn, x.member)); changed('AD : délégation « créer des objets Ordinateur » sur ' + dn + ' pour ' + st.who.map(x => x.member).join(', ') + (n.length ? '' : ' (déjà en place)'));
    } }, { label: 'Annuler' }] });
  draw();
};
const pathOf = dn => dn.split(',').filter(x => !/^DC=/i.test(x)).map(x => x.replace(/^(OU|CN)=/i, '')).reverse().join('/');

/* ------------------------------------------------------------------ onglets des fonctionnalités avancées */
DG.securityTab = function (desk, t, dn, need, changed) {
  const A = t.A; const box = h('div'); let sel = null;
  const draw = () => {
    UI.clear(box); const l = PR.aces(A).filter(x => lc(x.dn) === lc(dn) || lc(dn).endsWith(',' + lc(x.dn)));
    box.append(boxed(l.length ? l.map(x => h('div.dli' + (x === sel ? '.sel' : ''), { on: { click: () => { sel = x; draw(); } } }, A.netbios + '\\' + x.who + '  —  Autoriser : créer des objets Ordinateur' + (lc(x.dn) === lc(dn) ? '' : '  —  hérité de ' + pathOf(x.dn)))) : h('div.muted', 'Aucune délégation sur cet objet.'), 170));
  }; draw();
  return h('div.pad', h('div', 'Autorisations déléguées :'), box, UI.w.btn('Supprimer', () => { if (!sel || !need()) return; if (lc(sel.dn) !== lc(dn)) { desk.msg({ title: 'Sécurité', icon: 'warning', text: 'Vous ne pouvez pas supprimer cette entrée : elle est héritée de l’objet parent.' }); return; } const x = sel; A.aces = PR.aces(A).filter(y => y !== x); sel = null; draw(); changed('AD : délégation retirée à ' + x.who + ' sur ' + dn); }),
    h('div.muted', { style: { marginTop: '10px' } }, 'Le simulateur ne montre ici que les droits délégués qu’il gère. Un vrai contrôleur liste toutes les autorisations de l’objet.'));
};
DG.domainProps = function (desk, win, t, adv, need, changed) {
  const A = t.A; const root = ad.domDn(A); let quota = PR.quota(A); let ps;
  const rows = () => { const pol = AD.passwordPolicy(desk.W, A); return [['dc', A.domain.split('.')[0]], ['distinguishedName', root], ['minPwdLength', pol.minPwdLen], ['ms-DS-MachineAccountQuota', quota], ['name', A.domain.split('.')[0]], ['objectClass', 'top; domain; domainDNS']].map(x => ({ name: x[0], val: String(x[1]) })); };
  const lv = UI.w.listView({ columns: [{ key: 'name', label: 'Attribut', w: 220 }, { key: 'val', label: 'Valeur', w: 240 }], rows: rows(), key: r => r.name, onOpen: r => edit(r) });
  const edit = r => {
    if (!r) return; if (r.name !== 'ms-DS-MachineAccountQuota') { desk.msg({ title: 'Éditeur d’attributs', icon: 'info', owner: ps, text: 'Le simulateur ne permet pas de modifier « ' + r.name + ' » ici.' }); return; }
    UI.prompt(desk, ps, { title: 'Éditeur d’attribut entier', label: 'Attribut : ms-DS-MachineAccountQuota. Valeur :', value: String(quota), onOk: v => { if (!/^\d{1,9}$/.test(String(v).trim())) return 'Entrez un nombre entier.'; quota = +String(v).trim(); lv.setRows(rows()); ps.markDirty(); } });
  };
  const save = () => { if (!need()) return false; if (quota !== PR.quota(A)) { A.machineQuota = quota; changed('AD : ms-DS-MachineAccountQuota = ' + quota); } return true; };
  const tabs = [{ label: 'Général', content: () => h('div.pad', UI.w.field('Nom de domaine :', h('span', A.domain), { lw: 230 }), UI.w.field('Nom antérieur à Windows 2000 :', h('span', A.netbios), { lw: 230 })) }];
  if (adv) tabs.push({ label: 'Sécurité', content: () => DG.securityTab(desk, t, root, need, changed) }, { label: 'Éditeur d’attributs', content: () => h('div.pad', h('div', 'Attributs :'), h('div', { style: { height: '270px', border: '1px solid #adadad', margin: '4px 0 8px' } }, lv.el), UI.w.btn('Modifier', () => edit(lv.selected()))) });
  lv.el.style.height = '100%';
  ps = UI.w.propertySheet({ wm: desk.wm, owner: win, title: 'Propriétés de ' + A.domain, icon: 'network', w: 520, h: 470, tabs, onOk: save, onApply: save });
};

/* ------------------------------------------------------------------ Nouvel objet - Ordinateur */
DG.newComputer = function (desk, win, t, dn, where, changed) {
  const A = t.A; const nm = UI.w.text('', { w: 260 }), old = h('span', ''); const err = errBox();
  nm.addEventListener('input', () => { old.textContent = nm.value.trim().slice(0, 15).toUpperCase(); err.textContent = ''; });
  UI.dialog(desk, win, { title: 'Nouvel objet - Ordinateur', w: 500, h: 300, body: h('div', where, UI.w.field('Nom de l’ordinateur :', nm, { lw: 190 }), UI.w.field('Nom antérieur à Windows 2000 :', old, { lw: 190 }), h('div', { style: { marginTop: '10px' } }, 'L’utilisateur ou le groupe suivant peut joindre cet ordinateur à un domaine :'), h('p', 'Valeur par défaut : Admins du domaine'), err),
    buttons: [{ label: 'OK', def: true, fn: () => {
      const n = nm.value.trim(); if (!/^[A-Za-z0-9-]{1,63}$/.test(n) || /^\d+$/.test(n)) { err.textContent = 'Entrez un nom d’ordinateur valide (lettres, chiffres et tirets).'; return false; }
      if (AD.compOf(A, n)) { err.textContent = 'Un objet portant ce nom existe déjà.'; return false; }
      A.computers.push({ name: n, ou: dn, enabled: true }); desk.W.touch('adcomputer'); changed('AD : compte ordinateur ' + n + ' créé dans ' + dn);
    } }, { label: 'Annuler' }] });
};

/* ------------------------------------------------------------------ Centre d'administration Active Directory */
const PSC = 'psc';
function psoDialog(desk, win, t, p, done) {
  const A = t.A, W = desk.W; const pol = AD.passwordPolicy(W, A); const v = p || { name: '', precedence: '', minPwdLen: pol.minPwdLen, complexity: pol.complexity !== false, maxPwdAgeDays: pol.maxPwdAgeDays, minPwdAgeDays: pol.minPwdAgeDays, history: pol.history, lockoutThreshold: pol.lockoutThreshold, lockoutDurationMin: pol.lockoutDurationMin, lockoutWindowMin: pol.lockoutWindowMin, appliesTo: [] };
  const num = (x, w) => UI.w.text(x === undefined ? '' : x, { w: w || 70 }); const f = { name: UI.w.text(v.name, { w: 240, disabled: !!p }), prec: num(v.precedence), len: num(v.minPwdLen), hist: num(v.history), min: num(v.minPwdAgeDays), max: num(v.maxPwdAgeDays), thr: num(v.lockoutThreshold), win: num(v.lockoutWindowMin), dur: num(v.lockoutDurationMin) };
  let cx = v.complexity !== false, lock = !!(+v.lockoutThreshold); const on = { len: +v.minPwdLen > 0, hist: +v.history > 0, min: +v.minPwdAgeDays > 0, max: +v.maxPwdAgeDays > 0 };
  const who = (v.appliesTo || []).slice(); let sel = -1; const list = h('div'); const err = errBox(); let dlg;
  const drawWho = () => { UI.clear(list); list.append(boxed(who.map((x, i) => h('div.dli' + (i === sel ? '.sel' : ''), { on: { click: () => { sel = i; drawWho(); } } }, x)), 74)); }; drawWho();
  const line = (label, key, input, unit) => h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', margin: '3px 0' } }, h('div', { style: { flex: '1' } }, UI.w.check(label, on[key], x => { on[key] = x; })), input, h('span', { style: { width: '38px' } }, unit || ''));
  const body = h('div', { style: { overflow: 'auto', height: '408px', paddingRight: '6px' } }, UI.w.field('Nom :', f.name, { lw: 90 }), UI.w.field('Priorité :', f.prec, { lw: 90 }),
    line('Appliquer la longueur minimale du mot de passe', 'len', f.len), line('Appliquer l’historique des mots de passe', 'hist', f.hist), UI.w.check('Le mot de passe doit respecter des exigences de complexité', cx, x => { cx = x; }),
    line('Appliquer l’âge minimal de mot de passe', 'min', f.min, 'jours'), line('Appliquer l’âge maximal de mot de passe', 'max', f.max, 'jours'),
    UI.w.check('Appliquer la stratégie de verrouillage des comptes :', lock, x => { lock = x; }), UI.w.field('Nombre de tentatives de connexion échouées autorisées :', f.thr, { lw: 420 }), UI.w.field('Réinitialiser le nombre de tentatives échouées après (min) :', f.win, { lw: 420 }), UI.w.field('Verrouiller le compte pendant (min) :', f.dur, { lw: 420 }),
    h('div', { style: { marginTop: '8px', fontWeight: 600 } }, 'S’applique directement à'), list, h('div', { style: { display: 'flex', gap: '8px' } }, UI.w.btn('Ajouter…', () => ad.pick(desk, dlg, t, { kinds: ['user', 'group'], title: 'Sélectionner des utilisateurs ou des groupes', onOk: r => { r.forEach(x => { if (!who.some(y => lc(y) === lc(x.member))) who.push(x.member); }); drawWho(); } })), UI.w.btn('Supprimer', () => { if (sel >= 0) { who.splice(sel, 1); sel = -1; drawWho(); } })));
  dlg = UI.dialog(desk, win, { title: p ? p.name : 'Créer Paramètres de mot de passe', w: 600, h: 530, body: h('div', body, err), buttons: [{ label: 'OK', def: true, fn: () => {
    const nm = f.name.value.trim(); const int = (x, lo) => { const s = String(x.value).trim(); return /^\d{1,5}$/.test(s) && +s >= lo ? +s : null; };
    const fail = m => { err.textContent = m; return false; };
    if (!nm) return fail('Entrez un nom.'); if (!p && PR.pso(A, nm)) return fail('Un objet portant ce nom existe déjà.');
    const pr = int(f.prec, 1); if (pr === null) return fail('La priorité est un entier supérieur ou égal à 1.');
    const val = { len: int(f.len, 0), hist: int(f.hist, 0), min: int(f.min, 0), max: int(f.max, 0), thr: int(f.thr, 0), win: int(f.win, 0), dur: int(f.dur, 0) };
    const LAB = { len: 'la longueur minimale', hist: 'l’historique', min: 'l’âge minimal', max: 'l’âge maximal', thr: 'le nombre de tentatives', win: 'le délai de réinitialisation', dur: 'la durée de verrouillage' };
    const k = Object.keys(val).find(x => val[x] === null && (on[x] || (lock && /thr|win|dur/.test(x)))); if (k) return fail('Valeur incorrecte pour ' + LAB[k] + '.');
    if (lock && val.dur && val.win > val.dur) return fail('Le délai de réinitialisation ne peut pas dépasser la durée de verrouillage.');
    if (on.min && on.max && val.max && val.min >= val.max) return fail('L’âge minimal doit être inférieur à l’âge maximal.');
    if (!ad.canWrite(desk, t)) { ad.denied(desk, win); return false; }
    const o = p || { name: nm }; Object.assign(o, { precedence: pr, minPwdLen: on.len ? val.len : 0, history: on.hist ? val.hist : 0, complexity: cx, minPwdAgeDays: on.min ? val.min : 0, maxPwdAgeDays: on.max ? val.max : 0, lockoutThreshold: lock ? val.thr : 0, lockoutWindowMin: lock ? val.win : 0, lockoutDurationMin: lock ? val.dur : 0, appliesTo: who.slice() });
    if (!p) A.psos = PR.psos(A).concat([o]); desk.W.touch('pso'); done('AD : paramètres de mot de passe « ' + nm + ' » ' + (p ? 'modifiés' : 'créés') + ' (priorité ' + pr + (who.length ? ', appliqués à ' + who.join(', ') : ', appliqués à personne') + ')');
  } }, { label: 'Annuler' }] });
}
UI.app('dsac', {
  title: 'Centre d’administration Active Directory', icon: 'users', admin: true, single: true,
  open: desk => {
    const t = ad.target(desk); if (t.err) { desk.msg({ title: 'Centre d’administration Active Directory', icon: 'error', text: t.err }); return null; }
    const A = t.A, W = desk.W, root = ad.domDn(A); let win, api, cur = root, lv = null;
    const need = () => { if (!ad.canWrite(desk, t)) { ad.denied(desk, win); return false; } return true; };
    const changed = txt => { desk.env.touch('ad'); desk.change(txt, { dev: t.dev.id }); refresh(); };
    const roots = () => { const top = ad.containerTree(A)[0]; const kids = top.children; return [{ key: root, label: A.domain.split('.')[0] + ' (local)', icon: 'network', expanded: true, children: () => kids().concat([{ key: 'system', label: 'System', icon: 'folder', children: [{ key: PSC, label: 'Password Settings Container', icon: 'folder' }] }]).sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' })) }]; };
    const resultant = u => {
      const r = PR.resultant(W, A, u.sam); desk.env.obs('pso:' + desk.devId + ':' + lc(u.sam), true);
      if (r) psoDialog(desk, win, t, r, changed); else desk.msg({ title: 'Paramètres de mot de passe résultants', icon: 'info', owner: win, text: 'Aucun paramètre de mot de passe affiné ne s’applique à ' + u.name + ' : la stratégie de mot de passe du domaine s’applique.' });
    };
    const open = r => { if (!r) return; if (r.kind === 'ou' || r.kind === 'cn') { api.tree.select(r.key, true); return; } if (r.kind === 'pso') { if (need()) psoDialog(desk, win, t, r.obj, changed); return; } desk.msg({ title: 'Centre d’administration Active Directory', icon: 'info', owner: win, text: 'Dans le simulateur, les propriétés de cet objet se règlent dans « Utilisateurs et ordinateurs Active Directory ».' }); };
    const delPso = r => { if (!need()) return; UI.confirm(desk, win, { title: 'Confirmation de la suppression', text: 'Voulez-vous vraiment supprimer « ' + r.name + ' » ?', onYes: () => { A.psos = PR.psos(A).filter(x => x !== r.obj); W.touch('pso'); changed('AD : paramètres de mot de passe « ' + r.name + ' » supprimés'); } }); };
    const newPso = () => { if (need()) psoDialog(desk, win, t, null, changed); };
    const newMenu = () => [{ label: 'Paramètres de mot de passe', disabled: cur !== PSC, fn: newPso }];
    const ctx = r => (r.kind === 'pso' ? [{ label: 'Supprimer', fn: () => delPso(r) }, '-', { label: 'Propriétés', def: true, fn: () => open(r) }] : r.kind === 'user' ? [{ label: 'Afficher les paramètres de mot de passe résultants…', fn: () => resultant(r.obj) }, '-', { label: 'Propriétés', def: true, fn: () => open(r) }] : [{ label: 'Propriétés', def: true, fn: () => open(r) }]);
    const acts = r => { const l = []; if (r) l.push({ title: r.name, items: ctx(r).filter(x => x !== '-') }); l.push({ title: cur === root ? A.domain.split('.')[0] + ' (local)' : cur === PSC ? 'Password Settings Container' : cur === 'system' ? 'System' : ad.rdnLabel(cur), items: [{ label: 'Nouveau', items: newMenu() }, { label: 'Actualiser', fn: refresh }] }); return l; };
    const rowsOf = dn => {
      if (dn === PSC) return PR.psos(A).map(p => ({ kind: 'pso', name: p.name, prec: p.precedence, obj: p, type: 'Paramètres de mot de passe', desc: (p.appliesTo || []).join(', ') }));
      if (dn === 'system') return [{ kind: 'cn', key: PSC, name: 'Password Settings Container', type: 'Conteneur Paramètres de mot de passe', desc: '' }];
      const node = ad.containerTree(A)[0]; const find = n => { if (n.key === dn) return n; for (const k of n.children()) { const r = find(k); if (r) return r; } return null; }; const n = find(node);
      return (n ? n.children() : []).map(k => ({ kind: k.icon === 'ou' ? 'ou' : 'cn', key: k.key, name: k.label, type: k.icon === 'ou' ? 'Unité d’organisation' : 'Conteneur', desc: '' })).concat(dn === root ? [{ kind: 'cn', key: 'system', name: 'System', type: 'Conteneur', desc: '' }] : [],
        A.users.filter(u => u.ou === dn).map(u => ({ kind: 'user', name: u.name, type: 'Utilisateur', obj: u, desc: u.desc || '' })), A.groups.filter(u => u.ou === dn).map(u => ({ kind: 'group', name: u.name, type: 'Groupe', obj: u, desc: u.desc || '' })), A.computers.filter(u => u.ou === dn).map(u => ({ kind: 'computer', name: u.name, type: 'Ordinateur', obj: u, desc: u.desc || '' })));
    };
    const show = n => {
      cur = n.key; const psc = cur === PSC;
      lv = UI.w.listView({ columns: psc ? [{ key: 'name', label: 'Nom', w: 200, icon: () => 'key' }, { key: 'prec', label: 'Priorité', w: 90, sort: 'num' }, { key: 'type', label: 'Type', w: 190 }, { key: 'desc', label: 'S’applique à', w: 220 }] : [{ key: 'name', label: 'Nom', w: 230, icon: r => ({ ou: 'ou', cn: 'folder', user: 'user', group: 'users', computer: 'pc' })[r.kind] }, { key: 'type', label: 'Type', w: 200 }, { key: 'desc', label: 'Description', w: 240 }], rows: rowsOf(cur), key: r => r.kind + ':' + r.name, sort: { key: psc ? 'prec' : 'name' }, onOpen: open, onSelect: r => api.setActions(acts(r)), onContext: (r, e) => UI.w.contextMenu(e.clientX, e.clientY, ctx(r)), onContextEmpty: e => UI.w.contextMenu(e.clientX, e.clientY, [{ label: 'Nouveau', items: newMenu() }, '-', { label: 'Actualiser', fn: refresh }]), onDelete: r => { if (r.kind === 'pso') delPso(r); }, onRefresh: refresh });
      api.setMid(lv.el); api.setActions(acts(null));
    };
    function refresh() { api.tree.setRoots(roots()); const s = api.tree.selected(); if (s) show(s); }
    win = UI.w.mmc({ wm: desk.wm, title: 'Centre d’administration Active Directory', icon: 'users', w: 1000, h: 580, menu: [{ label: 'Gérer', items: [{ label: 'Quitter', fn: () => win.close() }] }, { label: 'Affichage', items: [{ label: 'Actualiser', fn: refresh }] }], roots: roots(), select: root, onSelect: (n, a) => { api = a; show(n); }, onRefresh: refresh, onTreeContext: n => { api.tree.select(n.key, true); return [{ label: 'Nouveau', items: newMenu() }, '-', { label: 'Actualiser', fn: refresh }]; } });
    api = win.mmc; win.appId = 'dsac'; desk.act('Ouverture du Centre d’administration Active Directory (' + A.domain + ')', { kind: 'ui' });
    return win;
  }
});
})(typeof globalThis !== 'undefined' ? globalThis : window);
