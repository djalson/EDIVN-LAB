/* ============================================================================
   Écran d'un poste nu (chapitre 16) : démarrage réseau UEFI, Windows PE, client WDS, installation, premier démarrage.
   Chaque écran affiche ce que le moteur répond (SIM.wds.pxe, winpe, login, images, run) ; rien n'est décidé ici.
   Bouton « Démarrer sur le réseau » : allume ou redémarre le poste, touche F12. Maj+F10 : invite de commandes, dans Windows PE et au premier démarrage.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, UI = SIM.ui, E = SIM.emu, N = SIM.net, WD = SIM.wds, h = UI.h;
SIM.AVREG['bare-pxe'] = 'Démarrage réseau UEFI : textes « >>Start PXE over IPv4 », « Station IP address is », « NBP filename is », « NBP file downloaded successfully » et codes PXE-E12, E16, E18 d’après le code public EDK2 ; l’habillage varie selon le constructeur.';
SIM.AVREG['bare-wdsmgfw'] = 'Gestionnaire de démarrage WDS (« Press ENTER for network boot service », menu des images, « Loading files… ») : disposition reconstituée.';
SIM.AVREG['bare-noboot'] = 'Serveur WDS sans image de démarrage : cause documentée par Microsoft, mais le texte exact affiché par le poste n’est pas connu ; le simulateur affiche une phrase générale, signalée comme telle.';
SIM.AVREG['bare-w11'] = 'Message du boot.wim de Windows 11 en mode WDS : texte anglais exact (Microsoft Learn, « WDS boot.wim support ») ; sa version française n’est pas connue.';
SIM.AVREG['bare-wdsclient'] = 'Client WDS dans Windows PE (paramètres régionaux, connexion, choix de l’image et du disque, étapes de l’installation) : écrans et libellés français reconstitués. Message d’absence d’adresse IP : texte anglais documenté.';
SIM.AVREG['bare-noimages'] = 'Liste d’images vide : cause documentée par Microsoft (droits de lecture sur le groupe d’images) ; phrase affichée reconstituée.';
SIM.AVREG['bare-oobe'] = 'Premier démarrage après déploiement : écran résumé. Les écrans réels de premier démarrage ne sont pas reproduits un par un.';

function BareSurface(run, devId) {
  this.run = run; this.W = run.W; this.env = run.env; this.devId = devId; this.d = run.W.d(devId);
  this.scr = h('div.barescr', { tabindex: 0 }); this.over = h('div.mover'); const self = this;
  this.bNet = h('button.btn.small.primary', { 'data-act': 'pxe', on: { click: () => self.netboot() } }, 'Démarrer sur le réseau (F12)');
  this.bF10 = h('button.btn.small', { 'data-act': 'f10', on: { click: () => self.shell() } }, 'Maj+F10'); this.hint = h('span.muted');
  this.main = h('div.cmain', this.scr, this.over, h('div.barebar', this.bNet, this.bF10, this.hint));
  this.frame = UI.Frame(run, devId, this.main, { icon: 'pc', subtitle: this.d.model || 'Poste nu', mainLabel: 'Écran', onShow: () => self.focus() }); this.el = this.frame.el;
  this.tok = 0; this.was = N.powered(this.d); this.term = null; this.onWorld = () => self.update(); run.on('world', this.onWorld);
  this.scr.addEventListener('keydown', e => { if (e.key === 'F10' && e.shiftKey) { e.preventDefault(); self.shell(); return; } if (e.key === 'F12' && !self.termEl) { e.preventDefault(); if (!self.bNet.disabled) self.netboot(); return; } if (e.target !== self.scr) return; if (self.keys && self.keys[e.key]) { e.preventDefault(); self.keys[e.key](); } });
  if (this.d.bare.os) this.oobe(); else this.idle(); this.update();
}
UI.BareSurface = BareSurface;
const P = BareSurface.prototype;
P.focus = function () { if (this.term) this.term.focus(); else this.scr.focus({ preventScroll: true }); };
P.destroy = function () { this.tok++; this.run.off('world', this.onWorld); this.closeTerm(); };
P.closeTerm = function () { if (this.term) { this.term.destroy(); this.term = null; } if (this.termEl) { this.termEl.remove(); this.termEl = null; } };
P.act = function (text, o) { this.run.act(this.devId, text, Object.assign({ mutates: false }, o || {})); };
/* minuterie liée à l'écran courant : un redémarrage ou une coupure l'annule */
P.later = function (ms, fn) { const t = this.tok, self = this; setTimeout(() => { if (self.tok === t && N.powered(self.d)) fn(); }, ms); };
P.set = function (el, o) { this.closeTerm(); this.keys = (o && o.keys) || null; this.f10 = (o && o.f10) || null; UI.clear(this.scr); this.scr.append(el); this.bF10.disabled = !this.f10; this.hint.textContent = (o && o.hint) || ''; if (!this.scr.contains(document.activeElement)) this.focus(); };
P.update = function () {
  const on = N.powered(this.d), sc = UI.screenState(this.d); UI.clear(this.over); this.over.classList.toggle('hidden', sc.k === 'ok');
  if (sc.k !== 'ok') this.over.append(h('div.monitorscr', sc.k === 'dark' ? null : h('div.nosig', h('div.src', 'Entrée : ' + sc.src), h('div.msg', 'Aucun signal'))));
  this.bNet.disabled = !on;
  if (on !== this.was) { this.was = on; this.tok++; if (on) this.netboot(true); else this.set(h('div')); }
};
P.text = function (lines, extra) { return h('div.pxe', h('div', lines.join('\n')), extra || null); };
P.idle = function () { this.set(this.text(['Aucun système d’exploitation sur le disque.', '', 'Le poste peut démarrer sur le réseau.']), { hint: 'Poste sorti du carton : disque vide.' }); };

/* ------------------------------------------------------------------ 1. micrologiciel : PXE sur IPv4 */
P.netboot = function (cold) {
  if (!N.powered(this.d)) return; const self = this; const t = ++this.tok; this.env.advance(15);
  this.run.act(this.devId, (cold ? 'Allumage' : 'Démarrage réseau') + ' de ' + this.devId, { kind: 'physical', mutates: false });
  const px = WD.pxe(this.W, this.devId); this.env.obs('pxe:' + this.devId, px.ok); const pre = h('div'); this.set(h('div.pxe', pre), { hint: 'Démarrage réseau…' });
  let i = 0; const step = () => { if (self.tok !== t) return; pre.textContent = px.lines.slice(0, ++i).join('\n'); if (i < px.lines.length) { self.later(i === 1 ? 700 : 110, step); return; } if (px.ok) self.later(500, () => self.nbp(px)); else { self.act('Écran de ' + self.devId + ' : ' + px.msg, { kind: 'read' }); self.hint.textContent = 'Échec du démarrage réseau. Le poste n’a rien d’autre sur quoi démarrer.'; self.run.check && self.run.check(); } };
  step();
};
/* ------------------------------------------------------------------ 2. gestionnaire de démarrage WDS */
P.nbp = function (px) {
  const self = this; const go = () => { self.tok++; const l = WD.bootList(self.W.d(px.server)); if (!l.length) { self.act('Écran de ' + self.devId + ' : aucune image de démarrage', { kind: 'read' }); self.set(self.text(['WDS Boot Manager', '', U.av('bare-noboot', 'Le serveur n’a aucune image de démarrage active à proposer.')])); return; } if (l.length === 1) self.load(px, l[0]); else self.menu(px, l); };
  const b = h('button.key', { 'data-act': 'enter', on: { click: go } }, 'Entrée');
  this.set(this.text(['WDS Boot Manager', '', 'Client IP: ' + px.ip, 'Server IP: ' + px.serverIp, '', 'Press ENTER for network boot service.'], b), { keys: { Enter: go }, hint: 'Appuie sur Entrée pour continuer.' });
};
P.menu = function (px, l) {
  let i = 0; const self = this; const host = h('div'); const pick = k => { self.tok++; self.load(px, l[k]); };
  const draw = () => { UI.clear(host); l.forEach((b, k) => host.append(h('span.pm' + (k === i ? '.inv' : ''), { 'data-boot': b.name, on: { click: () => pick(k) } }, b.name))); }; draw();
  this.set(h('div.pxe', h('div', 'Windows Boot Manager (' + px.serverIp + ')\n\nChoose an operating system to start:\n'), host, h('div', '\nENTER=Choose')), { keys: { ArrowDown: () => { i = (i + 1) % l.length; draw(); }, ArrowUp: () => { i = (i + l.length - 1) % l.length; draw(); }, Enter: () => pick(i) }, hint: 'Flèches et Entrée, ou clic.' });
};
P.load = function (px, b) {
  const self = this; const bar = h('i'); this.env.advance(40); this.set(h('div.pewait', h('div', 'Loading files...'), h('div.bootbar', { style: { width: '320px' } }, bar), h('div.muted', 'IP: ' + px.serverIp + ', File: \\Boot\\x64\\Images\\' + b.file)), { hint: 'Chargement de l’image de démarrage…' });
  let p = 0; const step = () => { p += 20; bar.style.width = p + '%'; self.later(130, p < 100 ? step : () => { self.set(h('div.pewait', h('div.spin')), { hint: 'Démarrage de Windows PE…' }); self.later(600, () => self.pe(px, b)); }); }; step();
};

/* ------------------------------------------------------------------ 3. Windows PE et client WDS */
P.box = function (title, body, buttons, o) { this.set(h('div.pe', h('div.pebox', h('div.peh', title), h('div.peb', body), buttons ? h('div.pef', buttons) : null)), Object.assign({ f10: { oobe: false, nic: true } }, o || {}));
  const first = this.scr.querySelector('.peli') || this.scr.querySelector('.pef button'); if (first) first.focus({ preventScroll: true }); };   /* tout l'assistant se suit au clavier, comme le vrai */
const btn = (label, fn, def, act) => { const b = UI.w.btn(label, fn, { def }); if (act) b.dataset.act = act; return b; };
P.pe = function (px, b) {
  const self = this; const pe = WD.winpe(this.W, this.devId, px.server, b.name); const st = { px, b }; const T = 'Installation de Windows'; const reboot = btn('OK', () => self.netboot(), true, 'reboot');
  if (!pe.ok) { this.act('Écran de ' + this.devId + ' : ' + ({ blocked: 'client WDS bloqué (image de démarrage Windows 11)', nonic: 'Windows PE sans adresse IP', noip: 'Windows PE sans adresse IP' }[pe.code] || pe.code), { kind: 'read' });
    if (pe.code === 'blocked') { this.box('Windows Setup', h('div', h('p', 'Windows Deployment Services client functionality is being partly deprecated. Please visit https://aka.ms/WDSSupport for more details on what is deprecated and what is still supported.')), reboot); return; }
    if (pe.code === 'nonic' || pe.code === 'noip') { this.box('Windows Deployment Services', h('p', 'WdsClient: An error occurred while obtaining an IP address from the DHCP server. Please check to ensure that there is an operational DHCP server on this network segment.'), reboot, { f10: { oobe: false, nic: pe.code !== 'nonic' }, hint: 'Maj+F10 ouvre une invite de commandes.' }); return; }
    this.box(T, h('p', 'Le démarrage de Windows PE a échoué.'), reboot); return; }
  N.dhcpRenew(this.W, this.devId, 'Ethernet0'); const auto = WD.auto(this.W.d(px.server));
  if (auto) { st.user = auto.user; st.pwd = auto.pwd; st.auto = auto; this.box('Services de déploiement Windows', h('div', h('p', 'Installation sans assistance : identifiants et image fournis par le serveur.'), h('p.muted', 'Compte utilisé : ' + auto.user)), null, { hint: 'Personne n’a rien tapé : le serveur a donné ces identifiants au poste.' }); this.later(1500, () => self.login(st)); return; }
  const loc = UI.w.select(['Français (France)', 'Anglais (États-Unis)'], 'Français (France)', () => { }), kb = UI.w.select(['Français', 'États-Unis'], 'Français', () => { });
  this.box('Services de déploiement Windows', h('div', UI.w.field('Paramètres régionaux :', loc, { lw: 190 }), UI.w.field('Clavier ou méthode d’entrée :', kb, { lw: 190 })), btn('Suivant', () => self.ask(st), true, 'next'), { hint: 'Windows PE démarré depuis ' + px.server + '.' });
};
P.ask = function (st, msg) {
  const self = this, srv = this.W.d(st.px.server); const u = UI.w.text(st.user || '', { w: 260 }), p = UI.w.text('', { w: 260, password: true }); const vf = UI.vault.field({ user: u, pwd: p, kinds: ['win'] }); const go = () => { vf.submit(); st.user = u.value.trim(); st.pwd = p.value; self.login(st); };
  [u, p].forEach(x => x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } })); u.dataset.f = 'user'; p.dataset.f = 'pwd';
  this.box('Connexion à ' + srv.name, h('div', h('p', 'Entrez les informations d’identification d’un compte du domaine autorisé à installer Windows.'), UI.w.field('Nom d’utilisateur :', u, { lw: 140 }), UI.w.field('Mot de passe :', p, { lw: 140 }), vf.btn, h('div.muted', 'Exemple : TOULOUSE\\nom'), h('div.peerr', msg || '')), btn('OK', go, true, 'login'));
  (st.user ? p : u).focus();
};
P.login = function (st) {
  const r = WD.login(this.W, st.px.server, st.user, st.pwd); this.act('Client WDS sur ' + this.devId + ' : connexion avec ' + st.user + (r.ok ? '' : ' refusée'), { kind: 'login' });
  if (!r.ok) { this.ask(st, r.msg); return; } st.list = WD.images(this.W, st.px.server, r.tok); this.pick(st);
};
P.pick = function (st) {
  const self = this; const T = 'Sélectionnez le système d’exploitation à installer';
  if (!st.list.length) { this.act('Écran de ' + this.devId + ' : aucune image proposée à ' + st.user, { kind: 'read' }); this.box(T, h('div', h('div.pelist'), h('p', { style: { marginTop: '10px' } }, U.av('bare-noimages', 'Aucune image d’installation n’est disponible pour cet utilisateur.'))), btn('Changer d’utilisateur', () => self.ask(st), true, 'back')); return; }
  if (st.auto) { const x = st.list.find(y => y.name.toLowerCase() === String(st.auto.image || '').toLowerCase()); if (x) { st.im = x; this.install(st); return; } }
  let cur = null; const next = btn('Suivant', () => { if (cur) { st.im = cur; self.disk(st); } }, true, 'next'); next.disabled = true;
  const rows = st.list.map(x => { const r = h('button.peli', { 'data-img': x.name, on: { click: e => { cur = x; rows.forEach(y => y.classList.toggle('on', y === r)); next.disabled = false; if (e.detail === 0) next.focus({ preventScroll: true }); }, dblclick: () => next.click() } }, h('span', x.name), h('span', 'x64'), h('span', x.group)); return r; });
  this.box(T, h('div', h('div.pelist', rows), h('p.muted', { style: { marginTop: '8px' } }, st.list.length + ' image(s) proposée(s) à ' + st.user)), next);
};
P.disk = function (st) { const self = this; this.box('Où souhaitez-vous installer Windows ?', h('div', h('div.pelist', h('button.peli.on', { on: { click: () => self.scr.querySelector('.pef button').focus({ preventScroll: true }) } }, h('span', 'Lecteur 0 Espace non alloué'), h('span', this.d.bare.disk + ' Go')))), btn('Suivant', () => self.install(st), true, 'next')); };

/* ------------------------------------------------------------------ 4. installation puis premier démarrage */
P.install = function (st) {
  const self = this; const S = ['Copie des fichiers de Windows', 'Préparation des fichiers pour l’installation', 'Installation des fonctionnalités', 'Installation des mises à jour', 'Fin en cours']; let i = 0;
  const draw = () => self.box('Installation de Windows', h('div', h('p', 'Statut'), S.map((x, k) => h('div.pest' + (k < i ? '.done' : k === i ? '.run' : '.wait'), x)), h('p.muted', { style: { marginTop: '12px' } }, st.im.name)), null, { hint: 'Installation de « ' + st.im.name + ' »…' });
  const step = () => { if (i < S.length) { draw(); i++; self.env.advance(60); self.later(420, step); return; } self.finish(st); }; step();
};
P.finish = function (st) {
  const r = WD.run(this.W, this.devId, { user: st.user, pwd: st.pwd, image: st.im.name, group: st.im.group, boot: st.b.name }); const self = this; const os = this.d.bare.os;
  if (r.stage !== 'done') { this.env.touch('deploy'); this.run.act(this.devId, 'Déploiement de ' + this.devId + ' interrompu : ' + (r.msg || r.code), { mutates: true }); this.env.obs('deploy:' + this.devId, false);
    this.box('Installation de Windows', h('p', r.code === 'badxml' ? U.av('bare-badxml', 'Windows n’a pas pu analyser ou traiter le fichier de réponses sans assistance. Le fichier contient une erreur.') : 'L’installation a été interrompue : le serveur de déploiement ne répond plus comme au départ.'), btn('OK', () => self.netboot(), true, 'reboot')); return; }
  this.env.touch('deploy'); this.run.act(this.devId, this.devId + ' : « ' + r.image + ' » installé, ' + (r.ok ? 'joint à ' + os.domain + ' sous le nom ' + os.name : 'resté dans ' + os.workgroup), { mutates: true });
  this.set(h('div.pewait', h('div.spin'), h('div', 'Redémarrage')), { hint: 'Premier démarrage…' });
  /* la preuve est retenue quand le résultat est à l'écran : le joueur voit le poste déployé avant le bilan */
  this.later(1100, () => { self.oobe(); self.later(1200, () => { self.env.obs('deploy:' + self.devId, r.ok); if (self.run.check) self.run.check(); }); });
};
P.oobe = function () {
  const o = this.d.bare.os; const row = (k, v) => [h('span', k), h('b', v)]; const dom = !!o.domain;
  this.set(h('div.oobe', h('div.oc', h('h2', dom ? o.name : 'Bonjour'), h('div', dom ? 'Appuyez sur Ctrl+Alt+Suppr pour ouvrir une session. Domaine : ' + o.domain : 'Ce poste n’appartient à aucun domaine.'),
    h('div.od', { 'data-oobe': dom ? 'domain' : 'workgroup' }, row('Système', o.image), row('Version', o.build), row('Nom du poste', o.name), row(dom ? 'Domaine' : 'Groupe de travail', dom ? o.domain : o.workgroup), row('Fuseau horaire', o.tz || 'non défini par le fichier de réponses'), row('Écrans de premier démarrage', o.auto ? 'passés automatiquement' : 'à remplir à la main')))),
  { f10: { oobe: true }, hint: dom ? 'Poste déployé.' : 'Déployé, mais hors du domaine. Maj+F10 : invite de commandes.' });
};
P.shell = function () {
  if (!this.f10 || this.termEl) { if (this.term) this.term.focus(); return; } const self = this; const f = this.f10;
  const t = new UI.Terminal({ theme: 'cmd', session: E.openPeShell(this.env, this.devId, { nic: f.nic, oobe: f.oobe, onReboot: () => { setTimeout(() => self.netboot(), 0); } }), cols: 100, onExit: () => { self.closeTerm(); self.focus(); } });
  this.term = t; this.termEl = h('div.peterm', h('div.pett', h('span', 'Administrateur : ' + (f.oobe ? 'C:\\Windows\\system32\\cmd.exe' : 'X:\\windows\\system32\\cmd.exe')), h('button.tb', { title: 'Fermer', on: { click: () => { self.closeTerm(); self.focus(); } } }, '✕')), h('div.petb', t.el));
  (this.scr.firstChild || this.scr).append(this.termEl); this.act('Maj+F10 sur ' + this.devId, { kind: 'ui' }); setTimeout(() => t.focus(), 30);
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
