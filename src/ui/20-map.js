/* ============================================================================
   Carte des sites : un onglet par site (Toulouse, Bordeaux, Ramonville, Labège, Colomiers, extérieur). Topologie
   NOMINALE (documentation du réseau) : la carte ne montre aucun état en direct — une liaison
   coupée, un équipement éteint ou un service arrêté ne s'y voient pas, comme sur un schéma papier.
   Un clic sur un équipement ouvre son écran / sa console ; « Poste physique » donne accès au
   câblage et à l'alimentation. Au clavier : Tab passe d'un équipement à l'autre, Entrée ouvre son menu.
   Écran étroit : la liste des équipements par zone (avec leurs liaisons nominales) remplace le schéma, qui reste à un appui.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui, h = UI.h;

/* sites : zones (only : dessinée seulement si cet équipement est là), noeuds (id, x, y, type, libellé secondaire) et liaisons nominales */
const SITES = {
  toulouse: {
    label: 'Toulouse', w: 1180, h: 650,
    zones: [{ x: 30, y: 10, w: 640, h: 120, t: 'Périmètre' }, { x: 30, y: 250, w: 580, h: 130, t: 'Salle serveurs' }, { x: 640, y: 250, w: 450, h: 130, t: 'Étage — commutateurs d’accès' }, { x: 520, y: 420, w: 640, h: 160, t: 'Bureaux' }, { x: 700, y: 10, w: 390, h: 120, t: 'DMZ' },
      { x: 385, y: 420, w: 128, h: 160, t: 'Atelier', only: 'PC-NEUF' }],
    nodes: [
      ['ISP', 60, 30, 'cloud', 'Internet (FAI)'], ['pfsense-tls', 360, 30, 'firewall', 'Pare-feu pfSense'],
      ['SW-DMZ', 740, 30, 'switch', 'Commutateur DMZ'], ['SRV-WEB', 940, 30, 'linux', 'Serveur web (DMZ)'],
      ['SW-T1', 360, 170, 'switch', 'Cœur de réseau (L3)'],
      ['SRV-DC1', 70, 275, 'server', 'Contrôleur de domaine'], ['SRV-FIC', 230, 275, 'server', 'Serveur de fichiers / web'], ['SRV-LNX', 400, 275, 'linux', 'Serveur Debian'], ['SRV-DC3', 505, 275, 'server', 'Second contrôleur'], ['SRV-WDS', 505, 275, 'server', 'Déploiement'],
      ['SW-T2', 690, 275, 'switch', 'Étage 1'], ['SW-T3', 930, 275, 'switch', 'Étage 2'],
      ['PC-ADM', 550, 460, 'pc', 'Administration'], ['PATCH-T', 690, 460, 'patch', 'Prises murales / baie'], ['PC-01', 810, 460, 'pc', 'Poste T-114'], ['PC-NEUF', 400, 460, 'pc', 'Atelier, prise T-115'], ['PC-02', 930, 460, 'pc', 'Poste RH'], ['IMP-T1', 1040, 460, 'printer', 'Imprimante']
    ],
    links: [['ISP', 'pfsense-tls'], ['pfsense-tls', 'SW-DMZ'], ['SW-DMZ', 'SRV-WEB'], ['pfsense-tls', 'SW-T1'], ['SW-T1', 'SRV-DC1'], ['SW-T1', 'SRV-FIC'], ['SW-T1', 'SRV-LNX'], ['SW-T1', 'SRV-DC3'], ['SW-T1', 'SRV-WDS'], ['SW-T1', 'SW-T2'], ['SW-T2', 'SW-T3'], ['SW-T2', 'PATCH-T'], ['PATCH-T', 'PC-01'], ['SW-T2', 'PC-NEUF'], ['SW-T2', 'PC-ADM'], ['SW-T3', 'PC-02'], ['SW-T3', 'IMP-T1']]
  },
  bordeaux: {
    label: 'Bordeaux', w: 900, h: 590,
    zones: [{ x: 20, y: 10, w: 840, h: 556, t: 'Site de Bordeaux' }],
    nodes: [['ISP', 100, 40, 'cloud', 'Internet (FAI)'], ['pfsense-bdx', 330, 40, 'firewall', 'Pare-feu pfSense'], ['R-B1', 330, 190, 'router', 'Routeur (ROAS)'], ['SW-B1', 330, 330, 'switch', 'Commutateur'], ['SRV-DC2', 160, 450, 'server', 'Contrôleur de domaine'], ['PC-B1', 500, 450, 'pc', 'Poste utilisateur']],
    links: [['ISP', 'pfsense-bdx'], ['pfsense-bdx', 'R-B1'], ['R-B1', 'SW-B1'], ['SW-B1', 'SRV-DC2'], ['SW-B1', 'PC-B1']]
  },
  ramonville: {
    label: 'Ramonville', w: 900, h: 590,
    zones: [{ x: 20, y: 10, w: 840, h: 556, t: 'Site de Ramonville (domaine ramonville.lan)' }],
    nodes: [['ISP', 100, 40, 'cloud', 'Internet (FAI)'], ['R-RV1', 330, 100, 'router', 'Routeur / pare-feu'], ['SW-RVA', 150, 270, 'switch', 'Commutateur A'], ['SW-RVB', 400, 270, 'switch', 'Commutateur B'], ['SRV-RV', 650, 270, 'linux', 'Serveur Debian'], ['PC-RV1', 150, 430, 'pc', 'Poste'], ['PC-RV2', 400, 430, 'pc', 'Poste']],
    links: [['ISP', 'R-RV1'], ['R-RV1', 'SW-RVA'], ['R-RV1', 'SW-RVB'], ['R-RV1', 'SRV-RV'], ['SW-RVA', 'PC-RV1'], ['SW-RVB', 'PC-RV2']]
  },
  labege: {
    label: 'Labège', w: 900, h: 590,
    zones: [{ x: 20, y: 10, w: 840, h: 556, t: 'Site de Labège (maquette OSPF : zone 0 + zone 1, domaine labege.lan)' }],
    nodes: [['ISP', 60, 40, 'cloud', 'Internet (FAI)'], ['R-LB1', 300, 40, 'router', 'Bordure (NAT)'], ['R-LB2', 620, 120, 'router', 'Routeur bureaux'], ['R-LB3', 560, 280, 'router', 'Routeur'], ['R-LB4', 300, 330, 'router', 'Routeur atelier'], ['R-LB5', 60, 230, 'router', 'Routeur'], ['PC-LB2', 740, 260, 'pc', 'Poste bureau'], ['PC-LB4', 300, 440, 'pc', 'Poste atelier'], ['R-LB6', 680, 390, 'router', 'Routeur zone 1'], ['PC-LB6', 760, 470, 'pc', 'Poste annexe']],
    links: [['ISP', 'R-LB1'], ['R-LB1', 'R-LB2'], ['R-LB2', 'R-LB3'], ['R-LB3', 'R-LB4'], ['R-LB4', 'R-LB5'], ['R-LB5', 'R-LB1'], ['R-LB2', 'PC-LB2'], ['R-LB4', 'PC-LB4'], ['R-LB3', 'R-LB6'], ['R-LB6', 'PC-LB6']]
  },
  colomiers: {
    label: 'Colomiers', w: 900, h: 590,
    zones: [{ x: 20, y: 10, w: 840, h: 556, t: 'Site de Colomiers (maquette EtherChannel / Spanning Tree / HSRP : cœur SW-CA, Port-channel 1 vers SW-CB, passerelle doublée)' }],
    nodes: [['R-CA1', 90, 80, 'router', 'Passerelle principale (HSRP)'], ['R-CA2', 580, 80, 'router', 'Passerelle de secours (HSRP)'], ['SW-CA', 330, 80, 'switch', 'Cœur (racine STP)'], ['SW-CB', 150, 270, 'switch', 'Commutateur B (Po1 vers SW-CA)'], ['SW-CC', 560, 270, 'switch', 'Commutateur C (Fa0/23 vers SW-CA)'], ['PC-C1', 60, 430, 'pc', 'Bureau (VLAN 10)'], ['PC-C3', 250, 430, 'pc', 'Atelier (VLAN 20)'], ['PC-C2', 470, 430, 'pc', 'Bureau (VLAN 10)'], ['PC-C4', 660, 430, 'pc', 'Atelier (VLAN 20)']],
    links: [['SW-CA', 'R-CA1'], ['SW-CA', 'R-CA2'], ['SW-CA', 'SW-CB'], ['SW-CA', 'SW-CC'], ['SW-CB', 'PC-C1'], ['SW-CB', 'PC-C3'], ['SW-CC', 'PC-C2'], ['SW-CC', 'PC-C4']]
  },
  exterieur: {
    label: 'Extérieur', w: 700, h: 420,
    zones: [{ x: 20, y: 10, w: 640, h: 380, t: 'Hors site' }],
    nodes: [['ISP', 150, 90, 'cloud', 'Internet (FAI)'], ['PCEXT', 400, 200, 'pc', 'Poste nomade (domicile)']],
    links: [['ISP', 'PCEXT']]
  }
};
UI.SITES = SITES;
/* place de la maquette 3D de chaque site : une zone sans équipement, liaison ni libellé */
const ART_AT = { toulouse: { x: 90, y: 396, w: 336 }, bordeaux: { x: 556, y: 36, w: 292 }, ramonville: { x: 560, y: 16, w: 286 }, labege: { x: 318, y: 128, w: 232 }, colomiers: { x: 288, y: 212, w: 236 }, exterieur: { x: 56, y: 186, w: 262 } };
/* équipements qui n'existent que dans le monde d'un chapitre : absents de la carte partout ailleurs */
const OPTIONAL = { 'SRV-DC3': true, 'SRV-WDS': true, 'PC-NEUF': true };
const TYPE_ICON = { cloud: 'cloud', firewall: 'firewall', switch: 'switch', router: 'router', server: 'server', linux: 'linux', pc: 'pc', printer: 'printer', patch: 'patch' };

function MapView(run, onOpen) {
  this.run = run; this.onOpen = onOpen; this.el = h('div.mapwrap');
  this.views = {};
}
UI.MapView = MapView;
MapView.prototype.siteView = function (id) { return UI.device && UI.device.phone() ? this.phoneView(id) : this.schemaView(id); };
/* « Relié à » : les liaisons du schéma, dites en toutes lettres */
const neighbours = (S, nid, vis) => S.links.filter(l => l.indexOf(nid) >= 0).map(l => l[0] === nid ? l[1] : l[0]).filter(vis).map(x => x === 'ISP' ? 'Internet' : /^PATCH/.test(x) ? 'baie de brassage' : x);
MapView.prototype.phoneView = function (id) {
  const S = SITES[id], run = this.run, self = this; const scope = run.scope ? run.scope.devs : null; const vis = nid => (!OPTIONAL[nid] || !!run.W.dev[nid]) && (!scope || scope.indexOf(nid) >= 0);
  const flat = !!(UI.rewards && UI.rewards.has(run.m, 'nomap')); const nodes = S.nodes.filter(n => vis(n[0]));
  const root = h('div.pmap'); const body = h('div.pmapb');
  const paint = () => {
    UI.clear(body); this.closePop(); const plan = !flat && this.plan;
    if (plan) { body.append(this.schemaView(id)); return; }
    const list = h('div.plist'); body.append(list);
    const card = ([nid, , , type, sub]) => {
      const label = type === 'patch' ? 'Baie de brassage' : nid; const art = UI.ART && document.documentElement.classList.contains('v3ui') && UI.ART['node_' + TYPE_ICON[type]]; const near = flat ? [] : neighbours(S, nid, vis);
      const b = h('button.pnode', { type: 'button', on: { click: () => self.popup(nid, type, b, null, flat ? '' : sub) } }, art ? h('img', { src: art, alt: '', width: 52, height: 52, draggable: false }) : UI.icon(TYPE_ICON[type], 34),
        h('span.pnt', h('b', label), flat && type !== 'patch' ? null : h('span.muted', sub), near.length ? h('span.pnl', 'Relié à ' + near.join(', ')) : null), h('span.pna', { 'aria-hidden': 'true' }, '›')); return b;
    };
    if (flat) { list.append(h('div.mapscope', 'Contrat « Sans plan » : la topologie n’est pas affichée.')); nodes.slice().sort((a, b) => a[0] < b[0] ? -1 : 1).forEach(n => list.append(card(n))); return; }
    const left = nodes.slice(); const inZ = (z, n) => n[1] + 56 >= z.x && n[1] + 56 <= z.x + z.w && n[2] + 26 >= z.y && n[2] + 26 <= z.y + z.h;
    const groups = S.zones.filter(z => !z.only || vis(z.only)).map(z => ({ t: z.t, n: nodes.filter(n => inZ(z, n)) })); groups.forEach(gp => gp.n.forEach(n => { const i = left.indexOf(n); if (i >= 0) left.splice(i, 1); }));
    if (left.length) groups.splice(1, 0, { t: 'Cœur de réseau', n: left });
    groups.filter(gp => gp.n.length).forEach(gp => list.append(h('h3.pzone', gp.t), ...gp.n.map(card)));
    if (scope && S.nodes.length > nodes.length) list.append(h('div.mapscope', UI.icon('network', 14), ' Chapitre ' + run.scope.n + ' : tu vois ton périmètre d’intervention.'));
  };
  if (!flat) {
    const bt = (label, v) => h('button.btn.small' + (!!this.plan === v ? '.on' : ''), { type: 'button', 'aria-pressed': String(!!this.plan === v), on: { click: ev => { this.plan = v; ev.currentTarget.parentNode.querySelectorAll('button').forEach(x => { const on = x === ev.currentTarget; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); paint(); } } }, label);
    root.append(h('div.pmaph', bt('Équipements', false), bt('Schéma', true)));
  }
  root.append(body); paint(); return root;
};
MapView.prototype.schemaView = function (id) {
  if (this.views[id]) return this.views[id];
  const S = SITES[id]; const run = this.run; const self = this;
  const map = h('div.map'); const inner = h('div.mapin');
  const pos = {};
  /* campagne : seuls les équipements du périmètre sont dessinés ; une zone vide n'est pas tracée */
  const scope = run.scope ? run.scope.devs : null; const here = nid => !OPTIONAL[nid] || !!run.W.dev[nid]; const vis = nid => here(nid) && (!scope || scope.indexOf(nid) >= 0);
  const inZone = z => S.nodes.some(([nid, x, y]) => vis(nid) && x + 56 >= z.x && x + 56 <= z.x + z.w && y + 26 >= z.y && y + 26 <= z.y + z.h);
  /* cadrage : en campagne la carte se resserre sur ce qui est visible (ox, oy : décalage ; MW, MH : taille utile) */
  let ox = 0, oy = 0, MW = S.w, MH = S.h;
  if (scope) {
    const zs = S.zones.filter(z => (!z.only || vis(z.only)) && inZone(z)), ns = S.nodes.filter(n => vis(n[0])); const pad = 30;
    const x0 = Math.min.apply(null, zs.map(z => z.x).concat(ns.map(n => n[1]))), y0 = Math.min.apply(null, zs.map(z => z.y).concat(ns.map(n => n[2])));
    const x1 = Math.max.apply(null, zs.map(z => z.x + z.w).concat(ns.map(n => n[1] + 130))), y1 = Math.max.apply(null, zs.map(z => z.y + z.h).concat(ns.map(n => n[2] + 90)));
    if (isFinite(x0) && isFinite(y0)) { ox = x0 - pad; oy = y0 - pad; MW = Math.max(520, x1 - x0 + 2 * pad); MH = Math.max(300, y1 - y0 + 2 * pad); }
  }
  /* contrat « Sans plan » : plus de topologie, une simple liste d'équipements rangés par nom */
  const flat = !!(UI.rewards && UI.rewards.has(run.m, 'nomap')); const flatPos = {};
  if (flat) { const ns = S.nodes.filter(n => vis(n[0])).map(n => n[0]).sort(); ns.forEach((id, i) => { flatPos[id] = [30 + (i % 5) * 150, 30 + Math.floor(i / 5) * 110]; }); ox = 0; oy = 0; MW = 800; MH = Math.max(300, 60 + Math.ceil(ns.length / 5) * 110); }
  inner.style.width = MW + 'px'; inner.style.height = MH + 'px';
  S.zones.filter(z => !flat && (!z.only || vis(z.only)) && (!scope || inZone(z))).forEach(z => inner.append(h('div.zone', { style: { left: (z.x - ox) + 'px', top: (z.y - oy) + 'px', width: z.w + 'px', height: z.h + 'px' } }, z.t)));
  /* maquette du site, dans un coin libre de la carte (décor seul, jamais un état du réseau) ; absente si le périmètre resserré ne la contient pas */
  let A = ART_AT[id];
  /* une zone propre à un chapitre prend sa place dans le coin libre : la maquette se réduit, jamais de recouvrement */
  if (A) S.zones.filter(z => z.only && vis(z.only) && z.x > A.x && z.x < A.x + A.w + 14).forEach(z => { const w = z.x - 14 - A.x; A = { x: A.x, y: A.y + (A.w - w) * 0.375, w }; });
  const ah = A ? A.w * 0.75 : 0;
  if (A && !flat && A.x >= ox && A.y >= oy && A.x + A.w <= ox + MW && A.y + ah <= oy + MH) { const im = UI.artImg('site_' + id, '.siteart'); if (im) { im.style.left = (A.x - ox) + 'px'; im.style.top = (A.y - oy) + 'px'; im.style.width = A.w + 'px'; inner.append(im); } }
  const svgNS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('class', 'links'); svg.setAttribute('width', MW); svg.setAttribute('height', MH);
  inner.append(svg);
  S.nodes.filter(n => vis(n[0])).forEach(([nid, x, y, type, sub]) => {
    if (flat) { x = flatPos[nid][0]; y = flatPos[nid][1]; if (type !== 'patch') sub = ''; } else { x -= ox; y -= oy; } pos[nid] = { x: x + 56, y: y + 26 };
    const dev = run.W.dev[nid];
    const label = type === 'patch' ? 'Baie de brassage' : nid;
    /* hors jeu d'origine : illustration 3D de l'équipement (assets/ui/), sinon l'icône dessinée */
    const art = UI.artImg('node_' + TYPE_ICON[type], '', { width: 72, height: 72 });
    const ic = h('div.ic' + (art ? '.ic3d' : ''), art || UI.icon(TYPE_ICON[type], 36));
    const n = h('div.node', { style: { left: x + 'px', top: y + 'px' }, title: label, on: { click: ev => { ev.stopPropagation(); self.popup(nid, type, n, inner, sub); } } }, ic, h('div.nm', label), h('div.sub', sub));
    UI.keyable(n, label + (sub ? ', ' + sub : ''));
    inner.append(n); pos[nid].el = n; pos[nid].art = !!art;
  });
  const lines = [];
  S.links.filter(([a, b]) => !flat && pos[a] && pos[b]).forEach(([a, b]) => {
    const l = document.createElementNS(svgNS, 'line'); l.setAttribute('x1', pos[a].x); l.setAttribute('y1', pos[a].y); l.setAttribute('x2', pos[b].x); l.setAttribute('y2', pos[b].y);
    l.setAttribute('stroke', '#4a6286'); l.setAttribute('stroke-width', '2'); svg.append(l); lines.push({ a, b, el: l });
  });
  /* outil « voyants de liaison » : liens colorés selon l'état réel, repeints à chaque action */
  this._lines = lines; if (UI.rewards) { UI.rewards.paintLinks(run, lines); if (!this._ledHook) { this._ledHook = true; run.on('act', () => { if (self._lines) UI.rewards.paintLinks(run, self._lines); }); } }
  if (flat) map.append(h('div.mapscope', 'Contrat « Sans plan » : la topologie n’est pas affichée.'));
  map.append(inner); map.addEventListener('click', () => this.closePop());
  if (scope) { const hidden = S.nodes.filter(n => here(n[0]) && !vis(n[0])).length; if (hidden) map.append(h('div.mapscope', UI.icon('network', 14), ' Chapitre ' + run.scope.n + ' : tu vois ton périmètre d’intervention. Le reste de l’infrastructure se dévoile au fil de la campagne.')); }
  /* les liens s'arrêtent au bord des équipements 3D (icône et étiquette) au lieu de passer derrière ; un lien trop court garde son tracé entier */
  const trim = () => lines.forEach(({ a, b, el }) => {
    const A = pos[a], B = pos[b]; if (!A.art || !B.art) return;
    const dx = B.x - A.x, dy = B.y - A.y;
    const exit = (P, ux, uy) => Math.min(ux ? 36 / Math.abs(ux) : Infinity, uy ? (uy > 0 ? P.el.offsetHeight - 24 : 26) / Math.abs(uy) : Infinity);
    const s = exit(A, dx, dy), e = 1 - exit(B, -dx, -dy);
    if ((e - s) * Math.hypot(dx, dy) < 18) return;
    el.setAttribute('x1', A.x + dx * s); el.setAttribute('y1', A.y + dy * s); el.setAttribute('x2', A.x + dx * e); el.setAttribute('y2', A.y + dy * e);
  });
  /* mise à l'échelle : la carte tient toujours dans la zone visible (jamais de nœud rogné) et profite d'un grand écran ; aspect d'origine : jamais agrandie */
  const legacy = !document.documentElement.classList.contains('v3ui'); const foot = map.querySelector('.mapscope') ? 40 : 0; let trimmed = legacy;
  const fit = () => {
    const w = map.clientWidth, hh = map.clientHeight - foot; if (!w || hh <= 0) return;
    /* téléphone : le schéma garde une taille lisible et se fait défiler */
    const k = UI.device.phone() ? Math.min(1, Math.max(0.6, w / MW, hh / MH)) : Math.min(legacy ? 1 : 1.5, w / MW, hh / MH);
    /* petite fenêtre : étiquettes agrandies et sur deux lignes, pour rester lisibles une fois la carte réduite */
    const tight = !legacy && k < 0.85; if (!trimmed || tight !== map.classList.contains('tight')) { map.classList.toggle('tight', tight); if (!legacy) trim(); trimmed = true; }
    const x = scope || !legacy ? Math.max(0, Math.round((w - MW * k) / 2)) : 0, y = scope || !legacy ? Math.max(0, Math.round((hh - MH * k) / (legacy ? 3 : 2.4))) : 0;
    inner.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')'; self.closePop();
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(map); setTimeout(fit, 0);
  this.views[id] = map; return map;
};
MapView.prototype.closePop = function (refocus) { if (this.pop) { const f = this.popFrom; this.pop.remove(); this.pop = null; this.popFrom = null; if (refocus && f && f.isConnected) f.focus({ preventScroll: true }); } };
MapView.prototype.popup = function (nid, type, nodeEl, inner, sub) {
  this.closePop(); const run = this.run; const self = this;
  const btn = (label, fn, icon) => h('button.btn', { on: { click: () => { self.closePop(); fn(); } } }, label);
  const items = [];
  const dev = run.W.dev[nid];
  if (type === 'patch') items.push(btn('Ouvrir la baie de brassage', () => self.onOpen(nid, 'patch')));
  else if (nid === 'ISP') items.push(h('div.muted', 'Réseau de l’opérateur : hors périmètre d’intervention.'));
  else if (dev && dev.kind === 'win') { items.push(btn(dev.win.server || /Server/i.test(dev.os || '') ? 'Ouvrir la session (écran du serveur)' : 'Utiliser le poste (écran)', () => self.onOpen(nid, 'main'))); items.push(btn('Poste physique (arrière, câbles, alimentation)', () => self.onOpen(nid, 'rig'))); }
  else if (dev && dev.kind === 'bare') { items.push(btn('Allumer et regarder l’écran', () => self.onOpen(nid, 'main'))); items.push(btn('Poste physique (arrière, câbles, alimentation)', () => self.onOpen(nid, 'rig'))); }
  else if (dev && dev.kind === 'linux') { items.push(btn('Console (écran / clavier)', () => self.onOpen(nid, 'main'))); items.push(btn('Alimentation et câblage', () => self.onOpen(nid, 'rig'))); }
  else if (dev && (dev.kind === 'ios-sw' || dev.kind === 'ios-rt')) { items.push(btn('Brancher le câble console', () => self.onOpen(nid, 'main'))); items.push(btn('Voyants, câbles et alimentation', () => self.onOpen(nid, 'rig'))); }
  else if (dev && dev.kind === 'pf') { items.push(btn('Console de la VM (menu pfSense)', () => self.onOpen(nid, 'main'))); items.push(btn('Alimentation et câblage', () => self.onOpen(nid, 'rig'))); }
  else if (dev && dev.kind === 'printer') { items.push(btn('Panneau de commande', () => self.onOpen(nid, 'main'))); items.push(btn('Alimentation et câblage', () => self.onOpen(nid, 'rig'))); }
  else items.push(btn('Voyants, câbles et alimentation', () => self.onOpen(nid, 'rig')));
  if (UI.rewards) UI.rewards.popupItems(run, nid, btn).forEach(x => items.push(x));
  const pop = h('div.pop', { role: 'dialog', 'aria-label': type === 'patch' ? 'Baie de brassage' : nid, on: { click: e => e.stopPropagation(), keydown: e => { if (e.key === 'Escape') { e.stopPropagation(); self.closePop(true); } } } }, h('h4', type === 'patch' ? 'Baie de brassage' : nid), h('div.muted', { style: { marginBottom: '6px' } }, sub), items);
  this.popFrom = nodeEl; const kb = document.activeElement === nodeEl;
  if (UI.device && UI.device.phone()) {
    /* écran étroit : le menu monte du bas de l'écran */
    pop.append(h('button.btn.pclose', { on: { click: () => self.closePop(true) } }, 'Fermer'));
    this.pop = h('div.psheet', { on: { click: () => self.closePop(true) } }, pop); document.body.append(this.pop); if (kb) pop.querySelector('button').focus({ preventScroll: true }); return;
  }
  /* le menu garde sa taille quelle que soit l'échelle de la carte, et reste entier dans la zone visible (à gauche de l'équipement s'il n'y a pas la place à droite) */
  const map = inner.parentNode; map.append(pop); this.pop = pop;
  const M = map.getBoundingClientRect(), N = nodeEl.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  let left = N.right - M.left + 6; if (left + pw > M.width - 8) left = N.left - M.left - pw - 6;
  pop.style.left = Math.max(8, Math.min(left, M.width - pw - 8)) + 'px'; pop.style.top = Math.max(8, Math.min(N.top - M.top, M.height - ph - 8)) + 'px';
  if (kb) { const b = pop.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
