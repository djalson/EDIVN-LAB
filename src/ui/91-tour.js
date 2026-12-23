/* ============================================================================
   Tutoriel de prise en main : visite guidée (projecteur + carte d'explication) jouée sur un vrai
   ticket de démonstration en mode guidé. Non bloquant : les éléments éclairés restent cliquables.
   Proposé à la première partie ; rejouable depuis l'accueil. Textes originaux.
   Fin : pas de débrief ordinaire. Le ticket réparé ramène à l'accueil, où une fenêtre présente les modes de jeu (UI.Tour.end).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui, Game = SIM.game, h = UI.h;
const P = UI.App.prototype;

P.startTour = function () { this.begin({ level: 1, mode: 'guided', seed: 'tuto', faultId: 'phys_eth', tour: true }); };

const phone = () => !!(UI.device && UI.device.phone());
const byText = (sel, txt) => Array.from(document.querySelectorAll(sel)).find(e => (e.textContent || '').trim().indexOf(txt) === 0) || null;
const done = () => { const p = Game.profile(); p.tourDone = true; const res = SIM.prog.award(p); Game.saveProfile(p); if (UI.prog) UI.prog.toastBump(res); };

UI.Tour = {
  steps(run) {
    const host = ((run.m.parts[0].vars || {}).c || {}).host || 'PC-01';
    const q = s => () => document.querySelector(s);
    const drv = SIM.emu.win.driveMaps(run.m.W.d(host)).map(m => m.unc.split('\\')[3] + ' (' + m.letter + ')').pop();   /* le partage du service : celui que le ticket réclame */
    const node = () => document.querySelector('.node[title="' + host + '"]') || Array.from(document.querySelectorAll('.pnode')).find(e => e.querySelector('b').textContent === host) || null;   /* schéma, ou liste sur téléphone */
    const pop = () => document.querySelector('.pop[aria-label="' + host + '"]');   /* le menu du poste du ticket, pas celui d'une autre machine */
    /* go : l'écran que l'étape décrit, affiché si le joueur a cliqué sur Suivant ou Précédent au lieu de faire l'action */
    const map = app => app.showSite(), dev = app => app.showDev(host), menu = app => { app.showSite(); if (!pop()) { const n = node(); if (n) n.click(); } };
    /* textes courts : une idée par étape, ce qu'il faut savoir pour jouer son premier ticket */
    return [
      { title: 'Bienvenue dans EDIVN Lab', art: 'ch_bureau', text: 'Tu es technicien. Un utilisateur t’envoie un ticket : trouve la panne et répare-la avec les vrais outils.\n\nLa visite dure 3 minutes, puis tu finis le ticket seul. Échap pour la quitter.' },
      { title: 'Le ticket', text: 'Le message de l’utilisateur, vague comme dans la vraie vie. La ligne « Pour clôturer » te dit quel test prouvera la réparation.', go: app => app.showTicket(), target: q('.side .ticket'), place: 'right' },
      { title: 'Indices', text: 'Bloqué ? Trois indices, du plus vague au plus précis. Gratuits en mode guidé, ils coûtent des points en mode libre.', target: () => byText('.gbar .btn', 'Indice'), place: 'bottom' },
      { title: 'Assistant pas à pas', text: 'En mode guidé seulement : une méthode de diagnostic, étape par étape, qui ne donne pas la réponse.', go: app => app.showTicket(), target: () => byText('.side .card', 'Assistant'), place: 'right' },
      { title: 'Journal de tes actions', text: 'Tout ce que tu ouvres, tapes ou modifies est noté ici. Le débrief s’en sert pour comparer ton chemin au chemin optimal.', go: app => app.showTicket(), target: q('.side .actlog'), place: 'right' },
      { title: 'Choisis une machine', text: 'La carte montre les machines du site. Le ticket vient d’un poste : clique sur « ' + host + ' ».', go: map, target: node, place: 'left', wait: () => !!pop() },
      { title: 'Écran ou poste physique', text: 'Chaque machine a deux faces : l’écran (bureau, console) et le poste physique (câbles, alimentation, prises). Certaines pannes sont matérielles !\n\nClique sur la première entrée pour ouvrir l’écran.', go: menu, target: pop, place: 'left', wait: () => { const t = document.querySelector('.tabs .tab.on .x'); return !!t && t.parentNode.getAttribute('aria-label') === host; } },
      { title: 'Basculer entre les deux faces', text: 'Cette barre fait passer de l’écran au poste physique, à tout moment.', go: dev, target: q('.frame .fbar'), place: 'bottom' },
      { title: 'Un vrai bureau', text: 'Menu Démarrer, clic droit, invite de commandes, consoles d’administration : tout fonctionne. Les commandes (ipconfig, ping, show running-config…) répondent selon l’état réel du réseau.', go: dev, target: q('.frame .desk'), place: 'center' },
      { title: 'Identifiants', text: 'Les comptes dont tu as besoin sont ici : technicien, administrateur, utilisateurs. Prends le moins privilégié qui suffit.' + (phone() ? '\n\nSur cet écran étroit, le bouton « Identifiants » est dans le menu ⋯.' : ''), target: () => phone() ? document.querySelector('.gbar .gmore') : byText('.gbar .btn', 'Identifiants'), place: 'bottom' },
      { title: 'Clôturer le ticket', text: 'Après ta réparation, refais depuis le poste de l’utilisateur ce qui échouait : le ticket se clôt tout seul. Une courte fiche te demande alors la cause et la correction.\n\nCe bouton sert à clôturer toi-même ; trop tôt, ça coûte des points.', target: () => document.querySelector('.gbar .gclose') || document.querySelector('.gbar .btn.primary'), place: 'bottom' },
      { title: 'À toi de jouer', art: 'node_pc', text: 'Constate la panne comme l’utilisatrice : sur le bureau de ' + host + ', ouvre « Ce PC ». Ses dossiers partagés ont une croix rouge, et l’icône réseau aussi. Va ensuite voir le poste physique.\n\nUne fois réparé, ouvre ' + (drv || 'un dossier partagé') + ' dans « Ce PC » : c’est la preuve attendue, le ticket se clôt tout seul.', last: true }
    ];
  },
  start(app, run) {
    this.stop(); const steps = this.steps(run); let i = 0; let timer = null; let stopped = false; const self = this;
    const shade = h('div.tshade'); const card = h('div.tcard', { role: 'dialog', 'aria-label': 'Tutoriel' }); this.coach(app, run);
    document.body.append(shade, card);
    const finish = (quit) => { stopped = true; clearInterval(timer); shade.remove(); card.remove(); document.removeEventListener('keydown', onKey, true); done(); self.cur = null; if (quit === 'home') app.home(); };
    const target = () => { const s = steps[i]; try { return s.target ? s.target() : null; } catch (e) { return null; } };
    const place = () => {
      if (stopped) return; const s = steps[i]; const el = target(); const vw = innerWidth, vh = innerHeight;
      if (!el || !el.getBoundingClientRect || !el.isConnected) { shade.style.cssText = 'left:50%;top:50%;width:0;height:0;'; card.style.left = Math.max(10, (vw - card.offsetWidth) / 2) + 'px'; card.style.top = Math.max(10, (vh - card.offsetHeight) / 2) + 'px'; return; }
      const r = el.getBoundingClientRect(); const pad = 6;
      shade.style.left = (r.left - pad) + 'px'; shade.style.top = (r.top - pad) + 'px'; shade.style.width = (r.width + 2 * pad) + 'px'; shade.style.height = (r.height + 2 * pad) + 'px';
      const cw = card.offsetWidth, ch = card.offsetHeight; let x, y;
      if (s.place === 'right') { x = r.right + 16; y = r.top; } else if (s.place === 'left') { x = r.left - cw - 16; y = r.top; } else if (s.place === 'bottom') { x = r.left; y = r.bottom + 16; } else { x = r.left + r.width / 2 - cw / 2; y = r.top + r.height / 2 - ch / 2; }
      if (phone() && s.place !== 'center') y = r.bottom + 12 + ch < vh ? r.bottom + 12 : r.top - 12 - ch > 0 ? r.top - 12 - ch : vh;   /* écran étroit : dessous, sinon dessus, sinon en bas */
      if (x + cw > vw - 10) x = vw - cw - 10; if (x < 10) x = 10; if (y + ch > vh - 10) y = vh - ch - 10; if (y < 10) y = 10;
      card.style.left = x + 'px'; card.style.top = y + 'px';
    };
    const draw = () => {
      const s = steps[i]; UI.clear(card); const art = s.art && UI.artImg && UI.artImg(s.art, '.tart'); card.classList.toggle('big', !!art);
      const dots = h('div.tdots', steps.map((_, k) => h('i' + (k === i ? '.on' : k < i ? '.past' : ''))));
      card.append(...[art, h('div.tkick', 'Tutoriel · étape ' + (i + 1) + ' / ' + steps.length), h('h3', s.title), UI.paras(s.text), s.wait ? h('div.twait', '▶ Fais l’action indiquée pour continuer (ou clique sur Suivant).') : null, dots,
        h('div.tbtns', s.last ? null : h('button.btn.tskip', { on: { click: () => finish() } }, 'Passer le tutoriel'), h('div.grow'), i > 0 ? h('button.btn.tprev', { on: { click: () => go(i - 1) } }, 'Précédent') : null,
          s.last ? [h('button.btn.thome', { on: { click: () => finish('home') } }, 'Retour à l’accueil'), h('button.btn.primary.tnext', { on: { click: () => finish() } }, 'Jouer ce ticket')] : h('button.btn.primary.tnext', { on: { click: () => go(i + 1) } }, 'Suivant →'))].filter(Boolean));
      place(); const el = target(); if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: phone() && steps[i].wait ? 'center' : 'nearest', inline: 'nearest' }); } catch (e) { /* ignore */ } }
      setTimeout(place, 60);
    };
    const go = n => { i = Math.max(0, Math.min(steps.length - 1, n)); if (steps[i].go) steps[i].go(app); draw(); };
    const onKey = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); finish(); } else if (ev.key === 'ArrowRight' && !/INPUT|TEXTAREA/.test((ev.target || {}).tagName || '')) { if (i < steps.length - 1) go(i + 1); } else if (ev.key === 'ArrowLeft' && !/INPUT|TEXTAREA/.test((ev.target || {}).tagName || '')) { if (i > 0) go(i - 1); } };
    document.addEventListener('keydown', onKey, true);
    let advancing = false;
    timer = setInterval(() => {
      if (stopped) return;
      if (!app.run || app.run !== run) { finish(); return; }
      const s = steps[i];
      if (s.wait && !advancing && s.wait()) { advancing = true; setTimeout(() => { advancing = false; if (!stopped && steps[i] === s) go(i + 1); }, 350); return; }
      place();
    }, 300);
    this.cur = { finish }; go(0);
  },
  stop() { if (this.cur) this.cur.finish(); },
  /* panne réparée mais pas encore prouvée : le débutant ne sait pas qu'il reste un geste, on le lui dit une fois */
  coach(app, run) {
    let told = false, tip = null; run.on('end', () => { if (tip) tip.remove(); }); run.on('act', () => {
      const p = run.m.parts[0]; if (told || run.ended || app.run !== run || !p.rt || p.rt.status !== 'fixed') return; told = true;
      const m = SIM.emu.win.driveMaps(run.m.W.d(((p.vars || {}).c || {}).host || 'PC-01')).pop();
      tip = UI.toast('Le réseau est revenu. Dernière étape : sur le bureau, ouvre « Ce PC » puis ' + (m ? m.unc.split('\\')[3] + ' (' + m.letter + ')' : 'un dossier partagé') + ' pour prouver que tout remarche.', 'ok', 14000);
    });
  },
  /* fin du ticket de démonstration : accueil, onglet Campagne, et les modes de jeu dans une fenêtre */
  end(app, m, rec) {
    const r = m.result, d = m.debrief(), pg = rec && rec.prog, won = r.kind === 'resolved'; done();
    app.lastSeed = ''; app.lastMode = undefined; app.homeTab = 'camp'; Game.store.set('hometab', 'camp'); app.home();
    let mm; const close = fn => () => { mm.close(); if (fn) fn(); };
    const tab = t => close(() => { app.homeTab = t; Game.store.set('hometab', t); app.home(); });
    const n = SIM.camp.state(Game.profile()).current;
    const MODES = [
      { id: 'camp', art: 'ch_bureau', name: 'Campagne', tag: 'Commence ici', text: SIM.camp.last() + ' chapitres, du poste de travail à l’astreinte. Un examen ouvre le chapitre suivant.', btn: 'Prendre un ticket', go: close(() => app.campTicket(n)) },
      { id: 'duty', art: 'ob_jour', name: 'Astreinte', text: 'Un ticket du jour, le même pour tous, et des incidents à plusieurs pannes qui s’ouvrent avec ton niveau.', btn: 'Voir l’astreinte', go: tab('duty') },
      { id: 'sandbox', art: 'lv_3', name: 'Bac à sable', text: 'Tout est ouvert : tu choisis la difficulté et le mode, guidé, libre ou chronométré.', btn: 'Choisir un ticket', go: tab('sandbox') }
    ];
    const wrong = r.report && !r.report.allOk;
    const body = h('div.tend',
      h('div.tendh', UI.artImg && UI.artImg(won ? 'cup_or' : 'cup_ko', '.tendcup'), h('div.grow',
        h('p.tends', won ? 'Premier ticket réparé en ' + UI.fmtDur(d.mttrSec) + '. Tu connais maintenant la boucle du jeu : lire, constater, réparer, prouver.' : 'Tu n’as pas fini ce ticket, ce n’est pas grave : un tutoriel interrompu ne compte pas dans tes notes.'),
        !won || wrong ? h('p.tendc', h('b', 'La panne : '), d.fault.cause, ' ', h('b', 'La réparation : '), d.fault.solution) : null,
        pg ? h('div.dhchips', h('span.dchip', '+' + pg.xp + ' XP'), pg.levelUps.length ? h('span.dchip', '★ Niveau ' + pg.to.level + ' atteint') : null) : null)),
      h('h3', 'À quoi veux-tu jouer ?'),
      h('div.tmodes', MODES.map(x => h('section.tmode' + (x.tag ? '.on' : ''), { 'data-mode': x.id }, UI.artImg && UI.artImg(x.art, '.tmart'), h('h4', x.name, x.tag ? h('span.tag', x.tag) : null), h('p', x.text), h('button.btn' + (x.tag ? '.primary' : ''), { on: { click: x.go } }, x.btn + (x.tag ? ' ▶' : ''))))),
      h('p.muted.tendx', h('b', 'Et après ? '), 'La campagne terminée ouvre le parcours Sécurisation (chapitres 12 à 17) : tu mets le service en place, puis tu le dépannes. En campagne, « Accompagné » donne les indices gratuitement, « Autonome » rapporte plus d’XP.'));
    mm = UI.modal(won ? 'Tutoriel terminé' : 'Tutoriel interrompu', body, [{ label: 'Refaire le tutoriel', fn: () => app.startTour() }, { label: 'Fermer' }]);
    mm.el.classList.add('tendm'); return mm;
  }
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
