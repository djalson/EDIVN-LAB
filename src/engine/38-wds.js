/* ============================================================================
   Services de déploiement Windows (chapitre 16) : démarrage réseau d'un poste nu, Windows PE, client WDS, installation, jonction.
   Rien n'est écrit en dur : chaque écran du poste neuf se déduit du réseau (câble, VLAN, relais, options DHCP), du rôle WDS, de
   l'annuaire, des droits NTFS et du TEXTE des fichiers de réponses.

   État porté par le serveur : d.win.wds = { init, remInst, answer: 'None'|'Known'|'All', naming, order, boot: [], groups: [], drivers: [], unattend: {…} }
   État porté par le poste nu : d.kind = 'bare', d.bare = { nic: { name, hwid, inbox }, disk, os }

   Messages « >>Start PXE over IPv4 », PXE-E16, PXE-E18 et ordre de choix des offres : code source EDK2 (NetworkPkg/UefiPxeBcDxe).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, K = SIM.kinds, WIN = SIM.win, AD = SIM.ad, PR = SIM.adPriv;
const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase();
const WD = SIM.wds = {};

WIN.SVC_DISPLAY.WDSServer = U.av('svc-wds-name', 'Serveur des services de déploiement Windows');
WD.HANDSFREE_KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\WdsServer\\Providers\\WdsImgSrv\\Unattend';
WD.HANDSFREE = 'AllowHandsFreeFunctionality';
WD.NAMING = '%61Username%#';                                              // stratégie de nommage par défaut des clients inconnus (Microsoft Learn, wdsutil /Set-Server)

/* ------------------------------------------------------------------ rôle et service */
WD.cfg = d => (d && d.win && d.win.wds) || null;
WD.installed = d => !!WD.cfg(d);
WD.running = d => !!WD.cfg(d) && WD.cfg(d).init === true && WIN.svcRunning(d, 'WDSServer');
WD.install = function (W, d) {
  if (WD.cfg(d)) return false;
  d.win.wds = { init: false, remInst: '', answer: 'None', naming: WD.NAMING, boot: [], groups: [], drivers: [], unattend: { enabled: false, file: '' } };
  d.win.svc.WDSServer = { state: 'stopped', start: 'auto' };
  /* deux règles créées avec le rôle ; les vraies visent un programme, celles-ci les ports qu'il ouvre */
  const rule = (id, name, proto, lport) => ({ id, name, enabled: true, dir: 'in', action: 'allow', profiles: ['domain', 'private', 'public'], proto, lport, group: U.av('wds-fw-group', 'Services de déploiement Windows') });
  d.win.fw.rules.push(rule('wds-udp', U.av('wds-fw-udp', 'Services de déploiement Windows (UDP-Entrée)'), 'UDP', '67,69,4011'), rule('wds-rpc', U.av('wds-fw-rpc', 'Services de déploiement Windows (RPC-Entrée)'), 'TCP', '135,5040'));
  W.touch('wds'); return true;
};
const listening0 = WIN.listening;
WIN.listening = function (W, d, proto, port, ifn) {
  if (listening0(W, d, proto, port, ifn)) return true;
  if (!WD.running(d)) return false;
  return (proto === 'udp' && [67, 69, 4011].indexOf(port) >= 0) || (proto === 'tcp' && (port === 135 || port === 5040));
};

/* ------------------------------------------------------------------ fichiers du serveur */
const dirOf = p => p.slice(0, p.lastIndexOf('\\')), baseOf = p => p.slice(p.lastIndexOf('\\') + 1);
WD.bump = d => { d._rt.userFilesVer = (d._rt.userFilesVer || 0) + 1; };
WD.addFile = function (d, path) { const f = d.win.files = d.win.files || {}; const dir = dirOf(path); const k = Object.keys(f).find(x => lc(x) === lc(dir)) || dir; f[k] = f[k] || []; if (!f[k].some(x => lc(x) === lc(baseOf(path)))) f[k].push(baseOf(path)); WD.bump(d); };
WD.delFile = function (d, path) { const f = d.win.files || {}; const k = Object.keys(f).find(x => lc(x) === lc(dirOf(path))); if (k) f[k] = f[k].filter(x => lc(x) !== lc(baseOf(path))); const m = d._rt.userFiles || {}; const u = Object.keys(m).find(x => lc(x) === lc(path)); if (u) delete m[u]; WD.bump(d); };
WD.hasFile = (d, path) => { const f = d.win.files || {}; const k = Object.keys(f).find(x => lc(x) === lc(dirOf(path))); return !!(k && f[k].some(x => lc(x) === lc(baseOf(path)))) || WD.text(d, path) !== null; };
WD.text = (d, path) => { const m = d._rt.userFiles || {}; const k = Object.keys(m).find(x => lc(x) === lc(path)); return k ? m[k] : null; };
WD.write = function (d, path, text) { const m = d._rt.userFiles = d._rt.userFiles || {}; const k = Object.keys(m).find(x => lc(x) === lc(path)) || path; m[k] = text; WD.bump(d); };
/* un fichier .wim connu du serveur : { kind:'boot'|'install', os, build, images:[{index,name}], res } ; res:false = métadonnées sans données */
WD.wim = function (d, path) {
  const w = d.win.wims || {}; const k = Object.keys(w).find(x => lc(x) === lc(path)); if (k) return w[k];
  const c = WD.cfg(d); if (!c || !c.init) return null;
  for (const gr of c.groups) for (const im of gr.images) if (lc(WD.wimPath(d, gr, im)) === lc(path)) return { kind: 'install', os: im.os, build: im.build, res: false, images: [{ index: 1, name: im.name }] };
  const b = c.boot.find(x => lc(WD.bootPath(d, x)) === lc(path)); return b ? { kind: 'boot', os: b.os, build: b.build, res: true, images: [{ index: 1, name: b.name }] } : null;
};
/* taille d'un fichier d'image, dans l'ordre de grandeur réel : les données d'un groupe sont dans Res.rwm, le .wim du groupe n'est qu'une description */
WD.sizeOf = function (d, path) {
  if (!/\.(wim|rwm)$/i.test(path)) return undefined; const n = U.hash8(path).charCodeAt(0) * 4099, w = WD.wim(d, path);
  if (/\.rwm$/i.test(path)) return 4710000000 + n; if (!w) return undefined; return w.kind === 'boot' ? 530000000 + n : w.res === false ? 14000 + n % 5000 : 4790000000 + n;
};
WD.groupPath = (d, gr) => WD.cfg(d).remInst + '\\Images\\' + (gr.name || gr);
WD.wimPath = (d, gr, im) => WD.groupPath(d, gr) + '\\' + im.file;
WD.bootPath = (d, b) => WD.cfg(d).remInst + '\\Boot\\x64\\Images\\' + b.file;
WD.unattendPath = (d, gr, im) => WD.groupPath(d, gr) + '\\' + im.file.replace(/\.wim$/i, '') + '\\Unattend\\ImageUnattend.xml';
WD.findImage = function (d, name, group) { const c = WD.cfg(d); if (!c) return null; const hits = []; c.groups.forEach(gr => { if (!group || lc(gr.name) === lc(group)) gr.images.forEach(im => { if (lc(im.name) === lc(name)) hits.push({ gr, im }); }); }); return hits[0] || null; };

/* ------------------------------------------------------------------ opérations d'administration (console, wdsutil et PowerShell appellent les mêmes) */
const no = (code, x) => Object.assign({ ok: false, code }, x || {}), yes = x => Object.assign({ ok: true }, x || {});
WD.initialize = function (W, d, remInst) {
  const c = WD.cfg(d); if (!c) return no('norole'); if (c.init) return no('already');
  const p = String(remInst || '').replace(/\\+$/, ''); if (!/^[A-Za-z]:\\[^\\]/.test(p)) return no('badpath');
  if (!(d.win.volumes || ['C:']).some(v => lc(v) === lc(p.slice(0, 2)))) return no('novolume', { vol: p.slice(0, 2) });
  c.init = true; c.remInst = p[0].toUpperCase() + p.slice(1); c.answer = 'None'; const old = (d.win.wdsStores || {})[lc(c.remInst)]; if (old) Object.assign(c, U.clone(old));
  const nt = d.win.ntfs = d.win.ntfs || {}; const ace = (who, rights) => ({ who, type: 'allow', rights, applies: 'this+sub' });
  nt[c.remInst] = { inherit: false, owner: 'BUILTIN\\Administrateurs', acl: [ace('NT AUTHORITY\\Système', 'FullControl'), ace('BUILTIN\\Administrateurs', 'FullControl'), ace('Utilisateurs authentifiés', 'ReadAndExecute')] };
  ['Boot', 'Images', 'WdsClientUnattend'].forEach(x => { nt[c.remInst + '\\' + x] = { inherit: true, acl: [] }; });
  ['bootmgfw.efi', 'wdsmgfw.efi', 'wdsnbp.com', 'pxeboot.n12'].forEach(f => WD.addFile(d, c.remInst + '\\Boot\\x64\\' + f));
  d.win.shares = d.win.shares || []; if (!d.win.shares.some(s => s.name === 'REMINST')) d.win.shares.push({ name: 'REMINST', path: c.remInst, comment: U.av('wds-reminst-comment', 'Partage des services de déploiement Windows'), perms: [{ who: 'Utilisateurs authentifiés', access: 'Read' }] });
  WIN.setSvc(W, d.id, 'WDSServer', 'running'); W.touch('wds'); return yes();
};
/* annuler la configuration : le service s'arrête, le partage disparaît ; le dossier RemoteInstall reste sur le disque, et ses images reviennent si on le reprend */
WD.uninitialize = function (W, d) {
  const c = WD.cfg(d); if (!c) return no('norole'); if (!c.init) return no('noinit');
  (d.win.wdsStores = d.win.wdsStores || {})[lc(c.remInst)] = U.clone({ boot: c.boot, groups: c.groups, drivers: c.drivers });
  d.win.shares = d.win.shares.filter(x => x.name !== 'REMINST'); Object.assign(c, { init: false, remInst: '', answer: 'None', naming: WD.NAMING, boot: [], groups: [], drivers: [], unattend: { enabled: false, file: '' } });
  WIN.setSvc(W, d.id, 'WDSServer', 'stopped'); W.touch('wds'); return yes();
};
WD.addBoot = function (W, d, path, o) {
  o = o || {}; const c = WD.cfg(d); if (!c || !c.init) return no('noinit'); const w = WD.wim(d, path); if (!w) return no('nofile');
  if (w.kind !== 'boot') return no('notboot');
  const name = o.name || w.images[w.images.length - 1].name; if (c.boot.some(b => lc(b.name) === lc(name))) return no('exists', { name });
  let file = o.file || baseOf(path); if (c.boot.some(b => lc(b.file) === lc(file))) { if (o.file) return no('fileexists', { file }); let k = 2; const st = file.replace(/\.wim$/i, ''); while (c.boot.some(b => lc(b.file) === lc(st + '-' + k + '.wim'))) k++; file = st + '-' + k + '.wim'; }
  const b = { name, file, desc: o.desc || name, arch: 'x64', os: w.os, build: w.build, enabled: true, order: o.order || 500000, drivers: [] };
  c.boot.push(b); WD.addFile(d, WD.bootPath(d, b)); W.touch('wds'); return yes({ boot: b });
};
WD.addGroup = function (W, d, name) {
  const c = WD.cfg(d); if (!c || !c.init) return no('noinit'); if (!name || /[\\\/:*?"<>|]/.test(name)) return no('badname'); if (c.groups.some(x => lc(x.name) === lc(name))) return no('exists', { name });
  const gr = { name, images: [] }; c.groups.push(gr); d.win.ntfs[WD.groupPath(d, gr)] = { inherit: true, acl: [] }; W.touch('wds'); return yes({ group: gr });
};
/* names : noms à importer (tous si absent) ; un groupe est obligatoire, sauf s'il n'y en a qu'un */
WD.addInstall = function (W, d, path, o) {
  o = o || {}; const c = WD.cfg(d); if (!c || !c.init) return no('noinit'); const w = WD.wim(d, path); if (!w) return no('nofile'); if (w.kind !== 'install') return no('notinstall'); if (!w.res) return no('nores');
  const gr = o.group ? c.groups.find(x => lc(x.name) === lc(o.group)) : c.groups.length === 1 ? c.groups[0] : null; if (!gr) return no(o.group ? 'nogroup' : 'needgroup');
  const pick = o.names && o.names.length ? o.names.map(n => w.images.find(x => lc(x.name) === lc(n))) : w.images; if (pick.some(x => !x)) return no('noimage');
  const out = []; for (const x of pick) {
    const name = o.newName && pick.length === 1 ? o.newName : x.name; if (gr.images.some(i => lc(i.name) === lc(name))) return no('exists', { name });
    let file = baseOf(path), k = 1; const st = file.replace(/\.wim$/i, ''); while (gr.images.some(i => lc(i.file) === lc(file))) file = st + '-(' + (++k) + ').wim';
    const im = { name, file, desc: name, arch: 'x64', os: w.os, build: w.build, enabled: true, unattend: '' }; gr.images.push(im); WD.addFile(d, WD.wimPath(d, gr, im)); WD.addFile(d, WD.groupPath(d, gr) + '\\Res.rwm'); out.push(im);
  }
  W.touch('wds'); return yes({ images: out, group: gr });
};
/* rattacher un fichier de réponses : WDS en garde SA copie, sous le dossier de l'image */
WD.attach = function (W, d, gr, im, path) {
  if (!path) { if (im.unattend) WD.delFile(d, im.unattend); im.unattend = ''; W.touch('wds'); return yes(); }
  const t = WD.text(d, path); if (t === null) return no('nofile'); const dst = WD.unattendPath(d, gr, im); WD.write(d, dst, t); im.unattend = dst; W.touch('wds'); return yes({ path: dst });
};
WD.exportImage = function (W, d, gr, im, dest) {
  const p = String(dest || ''); if (!/^[A-Za-z]:\\.+\.wim$/i.test(p)) return no('badpath'); if (WD.wim(d, p)) return no('fileexists');
  d.win.wims = d.win.wims || {}; d.win.wims[p] = { kind: 'install', os: im.os, build: im.build, res: true, images: [{ index: 1, name: im.name }] }; WD.addFile(d, p); W.touch('wds'); return yes({ path: p });
};
/* pilotes : un paquet = le .inf, avec son .sys et son .cat. Un installeur (.exe, .msi) n'en est pas un */
WD.addDriver = function (W, d, path, o) {
  o = o || {}; const c = WD.cfg(d); if (!c || !c.init) return no('noinit'); if (!/\.inf$/i.test(path)) return no('notinf'); const lib = d.win.drivers || {}; const k = Object.keys(lib).find(x => lc(x) === lc(path)); if (!k) return no('nofile');
  const x = lib[k]; if (o.arch && lc(o.arch) !== lc(x.arch)) return no('arch', { arch: x.arch }); if (c.drivers.some(y => lc(y.inf) === lc(baseOf(k)))) return no('exists', { name: x.name });
  const pk = { id: '{' + [U.hash8(k), U.hash8(k + 'a').slice(0, 4), U.hash8(k + 'b').slice(0, 4), U.hash8(k + 'c').slice(0, 4), U.hash8(k + 'd') + U.hash8(k + 'e').slice(0, 4)].join('-').toUpperCase() + '}', name: o.name || x.name, inf: baseOf(k), arch: x.arch, cls: x.cls || 'Net', hwids: x.hwids.slice(), enabled: true };
  c.drivers.push(pk); W.touch('wds'); return yes({ pkg: pk });
};
WD.injectDriver = function (W, d, pk, b) {
  if (lc(pk.arch) !== lc(b.arch)) return no('arch', { arch: pk.arch }); if (b.drivers.some(x => x.id === pk.id)) return no('exists');
  b.drivers.push({ id: pk.id, name: pk.name, hwids: pk.hwids.slice() }); W.touch('wds'); return yes();
};
/* Assistant Gestion d'installation (ADK) : le catalogue se construit à partir des DONNÉES de l'image, pas de ses seules métadonnées */
WD.catalog = function (W, d, path, name) {
  const w = WD.wim(d, path); if (!w) return no('nofile'); if (!w.res) return no('nores'); if (w.kind !== 'install') return no('notinstall');
  const im = name ? w.images.find(x => lc(x.name) === lc(name)) : w.images[0]; if (!im) return no('noimage');
  const out = dirOf(path) + '\\' + baseOf(path).replace(/\.wim$/i, '') + '_' + im.name + '.clg'; d.win.catalogs = d.win.catalogs || []; if (!d.win.catalogs.some(x => lc(x.path) === lc(out))) d.win.catalogs.push({ path: out, image: im.name });
  WD.addFile(d, out); W.touch('wsim'); return yes({ path: out, image: im.name });
};

/* ------------------------------------------------------------------ registre (valeurs utiles au chapitre) */
const hive = k => String(k).replace(/^HKEY_LOCAL_MACHINE/i, 'HKLM').replace(/^HKLM:?\\/i, 'HKLM\\').replace(/\\+$/, '');
WD.regKey = (d, key) => { const r = d.win.reg || {}; const k = Object.keys(r).find(x => lc(x) === lc(hive(key))); return k ? r[k] : null; };
WD.hive = hive;
/* 1 = mains libres autorisé ; 0 ou valeur absente = bloqué (défaut depuis les mises à jour d'avril 2026, CVE-2026-0386) */
WD.handsFree = d => { const k = WD.regKey(d, WD.HANDSFREE_KEY); const n = k && Object.keys(k).find(x => lc(x) === lc(WD.HANDSFREE)); return !!(n && +k[n].data === 1); };

/* ------------------------------------------------------------------ fichiers de réponses : lus tels qu'ils sont écrits */
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&amp;/g, '&');
WD.xmlOk = function (t) {
  const body = String(t).replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, ''); const st = []; const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/g; let m, last = 0, root = 0;
  while ((m = re.exec(body))) { if (/[<>]/.test(body.slice(last, m.index))) return false; last = re.lastIndex; if (m[1]) { if (st.pop() !== m[2]) return false; } else if (!m[4]) { if (!st.length) root++; st.push(m[2]); } }
  return !st.length && root === 1 && !/[<>]/.test(body.slice(last));
};
const sect = (t, tag) => { const m = String(t).match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i')); return m ? m[1] : null; };
const val = (t, tag) => { const s = t === null ? null : sect(t, tag); return s === null ? null : unesc(s.trim()); };
WD.parse = function (text) {
  const t = String(text).replace(/<!--[\s\S]*?-->/g, ''); if (!WD.xmlOk(text) || !/<unattend[\s>]/i.test(t)) return { ok: false };
  const id = sect(t, 'Identification'); const cr = id === null ? null : sect(id, 'Credentials'); const lg = sect(t, 'Login'); const lcr = lg === null ? null : sect(lg, 'Credentials');
  return { ok: true, ident: id !== null, unsecure: /^true$/i.test(val(id, 'UnsecureJoin') || ''), joinDomain: val(id, 'JoinDomain'), cred: cr === null ? null : { domain: val(cr, 'Domain') || '', user: val(cr, 'Username') || '', pwd: val(cr, 'Password') || '' },
    login: lcr === null ? null : { domain: val(lcr, 'Domain') || '', user: val(lcr, 'Username') || '', pwd: val(lcr, 'Password') || '' }, image: val(sect(t, 'ImageSelection'), 'ImageName'),
    computer: val(t, 'ComputerName'), tz: val(t, 'TimeZone'), locale: val(t, 'UserLocale'), input: val(t, 'InputLocale'), eula: /^true$/i.test(val(t, 'HideEULAPage') || ''), accounts: /<(DomainAccount|LocalAccount)[\s>]/i.test(t) };
};
/* mots de passe écrits en toutes lettres (une variable %…% n'en est pas un) */
WD.secretsIn = text => { const out = []; const re = /<(Password|AdministratorPassword)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi; let m; const t = String(text).replace(/<!--[\s\S]*?-->/g, ''); while ((m = re.exec(t))) { const v = sect(m[2], 'Value'); const s = unesc((v === null ? m[2] : v).trim()); if (s && !/^%[A-Z]+%$/i.test(s)) out.push(s); } return out; };
/* fichiers de réponses publiés par le partage REMINST : tous ceux qui sont sous RemoteInstall */
WD.published = d => { const c = WD.cfg(d); if (!c || !c.init) return []; const root = lc(c.remInst) + '\\'; const m = d._rt.userFiles || {}; return Object.keys(m).filter(p => lc(p).indexOf(root) === 0 && /\.xml$/i.test(p)); };
WD.secrets = d => { const out = []; WD.published(d).forEach(p => WD.secretsIn(d._rt.userFiles[p]).forEach(v => out.push({ path: p, value: v }))); return out; };

/* ------------------------------------------------------------------ 1. démarrage réseau (UEFI) */
const answers = (W, srv, client) => { if (!WD.running(srv)) return false; const a = WD.cfg(srv).answer; if (a === 'All') return true; return a === 'Known' && !!WD.device(W, srv, client); };
/* poste connu : compte d'ordinateur déjà associé à cette carte (netbootGUID) */
WD.device = function (W, srv, client) { const dc = srv.win.domain && AD.dcFor(W, srv.id, srv.win.domain); return dc ? dc.win.ad.computers.find(c => c.netboot && c.netboot === client.ifaces.Ethernet0.mac) || null : null; };
const opt60 = (W, srv, req) => { const dh = srv.win && srv.win.dhcp; if (!dh) return ''; const sc = WIN.dhcpScopeFor(W, srv, req); const v = sc && sc.options && sc.options[60] !== undefined ? sc.options[60] : (dh.serverOptions || {})[60]; return v === undefined || v === null ? '' : String(v); };
WD.offers = function (W, id) {
  const d = W.d(id), ifn = 'Ethernet0', mac = d.ifaces[ifn].mac; const out = { dhcp: null, pxe: null, trace: [] };
  const ask = (srv, req, dev) => {
    const h = K[srv.kind] || {}; if (!out.dhcp && h.dhcpOffer) { const o = h.dhcpOffer(W, srv, req); if (o && !o.error) out.dhcp = Object.assign({ from: srv.id, opt60: opt60(W, srv, req) }, o); }
    if (!out.pxe && answers(W, srv, d)) { const own = N.l3up(W, srv)[0]; if (own) out.pxe = { from: srv.id, ip: own.ip }; }
  };
  for (const e of N.l2Endpoints(W, d, ifn)) {
    const sd = W.dev[e.dev]; const wdsDirect = WD.running(sd) && WIN.fwAllows(W, sd, e.iface, { proto: 'udp', dport: 67 }) === 'allow';
    if ((K[sd.kind] || {}).dhcpOffer || wdsDirect) ask(sd, { via: e.iface, giaddr: null, mac, clientId: id });
    const helpers = (sd.ifaces && sd.ifaces[e.iface] && sd.ifaces[e.iface].helpers) || (sd.svi && sd.svi[e.iface] && sd.svi[e.iface].helpers) || []; if (!helpers.length) continue;
    const l3 = N.l3(W, sd).find(x => x.name === e.iface); if (!l3 || !l3.up || !l3.ip) continue;
    helpers.forEach(ip => { const c = N.connect(W, sd.id, ip, 'udp', 67, { srcIp: l3.ip }); out.trace.push({ relay: sd.id, helper: ip, state: c.state }); if (c.state === 'open') ask(W.dev[c.dstDev], { via: c.dstIf, giaddr: l3.ip, mac, clientId: id }); });
  }
  return out;
};
WD.pxe = function (W, id) {
  const d = W.d(id); const L = ['>>Start PXE over IPv4.']; const fail = (code, msg) => ({ ok: false, stage: 'pxe', code, msg: code + ': ' + msg, lines: L.concat('  ' + code + ': ' + msg) });
  if (!N.powered(d)) return { ok: false, stage: 'power', code: 'off', msg: 'Poste hors tension', lines: [] };
  if (!N.linkUp(W, d, 'Ethernet0')) return fail('PXE-E12', 'Could not detect network connection.');
  const o = WD.offers(W, id);
  if (!o.dhcp && !o.pxe) return fail('PXE-E18', 'Server response timeout.');
  if (!o.dhcp) return fail('PXE-E16', 'No valid offer received.');
  /* « PXEClient » dans l'offre DHCP : le poste s'en remet à CE serveur (port 4011), qui n'a pas de service de démarrage */
  if (/^PXEClient/i.test(o.dhcp.opt60) && !(o.pxe && o.pxe.from === o.dhcp.from)) { L.push('  Station IP address is ' + o.dhcp.ip); return fail('PXE-E16', 'No valid offer received.'); }
  if (!o.pxe) return fail('PXE-E16', 'No valid offer received.');
  L.push('  Station IP address is ' + o.dhcp.ip);
  if (WIN.fwAllows(W, W.dev[o.pxe.from], (N.l3up(W, W.dev[o.pxe.from])[0] || {}).name, { proto: 'udp', dport: 69 }) !== 'allow') return fail('PXE-E18', 'Server response timeout.');   /* TFTP filtré */
  L.push('', '  Server IP address is ' + o.pxe.ip, '  NBP filename is boot\\x64\\wdsmgfw.efi', '  NBP filesize is ' + U.av('pxe-nbp-size', '1154976') + ' Bytes', ' Downloading NBP file...', '', '  NBP file downloaded successfully.');
  return { ok: true, stage: 'pxe', server: o.pxe.from, serverIp: o.pxe.ip, ip: o.dhcp.ip, lines: L };
};
WD.bootList = srv => WD.cfg(srv).boot.filter(b => b.enabled).slice().sort((a, b) => a.order - b.order);

/* ------------------------------------------------------------------ 2. Windows PE et client WDS */
/* Programme d'installation : client WDS d'une image de démarrage Windows 11 bloqué (Microsoft Learn, « WDS boot.wim support ») */
WD.setupBlocked = b => /Windows 11/i.test(b.os);
WD.nicOk = (d, b) => !!d.bare.nic.inbox || b.drivers.some(x => x.hwids.some(h => lc(h) === lc(d.bare.nic.hwid)));
WD.winpe = function (W, id, srvId, bootName) {
  const d = W.d(id), srv = W.d(srvId); const list = WD.bootList(srv); if (!list.length) return { ok: false, stage: 'boot', code: 'noboot' };
  const b = bootName ? list.find(x => lc(x.name) === lc(bootName)) : list[0]; if (!b) return { ok: false, stage: 'boot', code: 'noboot' };
  if (WD.setupBlocked(b)) return { ok: false, stage: 'winpe', code: 'blocked', boot: b };
  if (!WD.nicOk(d, b)) return { ok: false, stage: 'winpe', code: 'nonic', boot: b };
  if (N.dhcpDiscover(W, id, 'Ethernet0').none) return { ok: false, stage: 'winpe', code: 'noip', boot: b };
  return { ok: true, stage: 'winpe', boot: b };
};
/* « DOMAINE\nom », « nom@domaine » ou « nom » (domaine du serveur) */
WD.splitUser = function (raw, dom) { const s = String(raw || '').trim(); let m = s.match(/^([^\\]*)\\(.*)$/); if (m) return { domain: m[1], user: m[2] }; m = s.match(/^([^@]+)@(.+)$/); return m ? { domain: m[2], user: m[1] } : { domain: dom || '', user: s }; };
const isDom = (A, name) => lc(name) === lc(A.domain) || lc(name) === lc(A.netbios);
WD.login = function (W, srvId, raw, pwd, o) {
  const srv = W.d(srvId); const dom = srv.win.domain; const u = WD.splitUser(raw, dom); const dc = dom ? AD.dcFor(W, srvId, dom) : null; if (!dc) return { ok: false, stage: 'login', code: 'nologon', msg: AD.MSG.nologon };
  const A = dc.win.ad; if (!u.user || !isDom(A, u.domain)) return { ok: false, stage: 'login', code: 'badpwd', msg: AD.MSG.badpwd };
  const r = AD.logon(W, srvId, u.user, String(pwd || ''), { dry: !!(o && o.dry) }); if (!r.ok || !r.token) return { ok: false, stage: 'login', code: r.code || 'nologon', msg: r.msg || AD.MSG.nologon };
  const tok = new Set(r.token); if (PR.isAdmin(A, tok)) tok.add('builtin\\administrateurs');
  return { ok: true, user: r.user, domain: u.domain, A, tok };
};
/* images proposées : celles que CE compte peut lire (droits du groupe d'images, partage REMINST) */
WD.images = function (W, srvId, tok) {
  const srv = W.d(srvId), c = WD.cfg(srv); const sh = (srv.win.shares || []).find(s => s.name === 'REMINST'); if (!sh || !WIN.svcRunning(srv, 'LanmanServer') || !(AD.shareRights(sh, tok) & 1)) return [];
  const out = []; c.groups.forEach(gr => { if (!(AD.ntfsEffective(srv, WD.groupPath(srv, gr), tok).rights & 1)) return; gr.images.forEach(im => { if (im.enabled) out.push({ group: gr.name, name: im.name, gr, im }); }); }); return out;
};
/* identifiants du fichier client (mains libres) : servis seulement si l'administrateur a rouvert la fonction */
WD.auto = function (srv) { const c = WD.cfg(srv); if (!c.unattend.enabled || !c.unattend.file || !WD.handsFree(srv)) return null; const t = WD.text(srv, c.remInst + '\\' + c.unattend.file); if (t === null) return null; const p = WD.parse(t); return p.ok && p.login && p.login.user ? { user: p.login.domain && !/@/.test(p.login.user) ? p.login.domain + '\\' + p.login.user : p.login.user, pwd: p.login.pwd, image: p.image } : null; };

/* ------------------------------------------------------------------ 3. nom du poste, jonction, installation */
WD.nextName = function (A, policy, user) {
  let s = String(policy || WD.NAMING).replace(/%(\d*)Username/i, (m, n) => user.slice(0, n ? +n : undefined)).replace(/%(\d*)(First|Last)/ig, '');
  const m = s.match(/%(0?)(\d*)#/); const mk = k => (m ? s.replace(m[0], m[1] ? String(k).padStart(+m[2] || 1, '0') : String(k)) : s).toUpperCase().slice(0, 15);
  let k = 1; if (m) while (AD.compOf(A, mk(k)) && k < 500) k++; return mk(k);
};
const JOIN = { 1326: ['0x52e', 'Le nom d’utilisateur ou le mot de passe est incorrect.'], 1355: ['0x54b', 'Le domaine spécifié n’existe pas ou n’a pas pu être contacté.'], 8557: ['0x216d', 'Le compte a dépassé le nombre de comptes d’ordinateurs qu’il est autorisé à créer dans ce domaine.'] };
U.av('wds-join-text', 'Codes de jonction 1326 (0x52e), 1355 (0x54b) et 8557 (0x216d) : numéros exacts ; textes français de 1355 et 8557 reconstitués.');
WD.JOIN = JOIN;
WD.join = function (W, srv, who, pwd, p) {
  const dc = AD.dcFor(W, srv.id, srv.win.domain), A = dc.win.ad; const sub = v => String(v || '').replace(/%USERDOMAIN%/ig, who.domain).replace(/%USERNAME%/ig, who.user).replace(/%USERPASSWORD%/ig, pwd).replace(/%MACHINEDOMAIN%/ig, srv.win.domain);
  if (p && p.ident && !p.unsecure && !p.joinDomain && !p.cred) return { ok: false, code: 0 };
  const dom = p && p.joinDomain ? sub(p.joinDomain) : srv.win.domain; if (!isDom(A, dom)) return { ok: false, code: 1355, dom, as: '' };
  let user = who.user;
  if (p && p.cred) { const s = WD.splitUser(sub(p.cred.user), sub(p.cred.domain)); const as = s.domain + '\\' + s.user; const u = isDom(A, s.domain) ? AD.userOf(A, s.user) : null; if (!u || u.enabled === false || u.pwd !== sub(p.cred.pwd)) return { ok: false, code: 1326, dom, as }; user = u.sam; }
  return { ok: true, dom: A.domain, user, A };
};
/* chaîne complète : { ok, stage, code, … }. dry : aucune trace, pour les sondes */
WD.run = function (W, id, o) {
  o = o || {}; const d = W.d(id); const px = WD.pxe(W, id); if (!px.ok) return px; const srv = W.d(px.server);
  const pe = WD.winpe(W, id, px.server, o.boot); if (!pe.ok) return Object.assign({ server: px.server }, pe);
  const lg = WD.login(W, px.server, o.user, o.pwd, { dry: o.dry }); if (!lg.ok) return lg;
  const list = WD.images(W, px.server, lg.tok); if (!list.length) return { ok: false, stage: 'images', code: 'noimages' };
  const pick = o.image ? list.find(x => lc(x.name) === lc(o.image) && (!o.group || lc(x.group) === lc(o.group))) : list[0]; if (!pick) return { ok: false, stage: 'images', code: 'noimage' };
  const im = pick.im; const text = im.unattend ? WD.text(srv, im.unattend) : null; const p = text === null ? null : WD.parse(text);
  if (p && !p.ok) { if (!o.dry) { d.bare.os = null; W.touch('deploy'); } return { ok: false, stage: 'unattend', code: 'badxml', image: im.name }; }
  const j = WD.join(W, srv, lg, String(o.pwd || ''), p); const A = lg.A; let code = j.ok ? 0 : j.code; let name = '';
  const known = WD.device(W, srv, d); name = known ? known.name : WD.nextName(A, WD.cfg(srv).naming, lg.user);
  if (j.ok && !known) { const c = PR.canCreateComputer(W, A, j.user); if (!c.ok) code = 8557; }
  const joined = j.ok && !code; const os = { image: im.name, os: im.os, build: im.build, name, domain: joined ? A.domain : null, workgroup: joined ? null : 'WORKGROUP', joinCode: code, joinAs: j.as || lg.domain + '\\' + (j.user || lg.user), joinDomain: j.dom || '', tz: p && p.tz, locale: p && p.locale, input: p && p.input, auto: !!(p && p.eula && p.accounts), at: W.clock.elapsed };
  const res = { ok: joined, stage: 'done', code: joined ? 'ok' : 'nojoin', server: px.server, image: im.name, os };
  if (o.dry) return res;
  if (joined && !known) { const r = PR.createComputer(W, A, j.user, name); if (r.ok) r.obj.netboot = d.ifaces.Ethernet0.mac; }
  d.bare.os = os; W.touch('deploy'); N.dhcpRenew(W, id, 'Ethernet0'); return res;
};
/* C:\Windows\debug\NetSetup.LOG du poste installé */
U.av('wds-netsetup', 'C:\\Windows\\debug\\NetSetup.LOG : forme des lignes « NetpDoDomainJoin », « Machine », « Domain », « Account », « status: 0x… » d’après des journaux publiés par Microsoft ; journal réduit aux lignes utiles.');
WD.netsetup = function (W, d) {
  const o = d.bare.os; if (!o) return null; const t = new Date(W.clock.base + o.at * 1000); const p = U.pad2; const h = p(t.getUTCMonth() + 1) + '/' + p(t.getUTCDate()) + '/' + t.getUTCFullYear() + ' ' + p(t.getUTCHours()) + ':' + p(t.getUTCMinutes()) + ':' + p(t.getUTCSeconds()) + ':000 ';
  const L = ['-----------------------------------------------------------------', 'NetpDoDomainJoin', 'NetpMachineValidToJoin: \'' + o.name + '\'', '\tMachine: ' + o.name, '\tDomain: ' + (o.joinDomain || '(NULL)'), '\tMachineAccountOU: (NULL)', '\tAccount: ' + (o.joinAs || '(NULL)')];
  const st = o.domain ? '0x0' : o.joinCode ? JOIN[o.joinCode][0] : '0x0'; if (!o.domain && o.joinCode === 1326) L.push('NetUseAdd to \\\\' + 'SRV-DC1.toulouse.local' + '\\IPC$ returned 1326'); L.push('NetpDoDomainJoin: status: ' + st); return L.map(x => h + x).join('\r\n') + '\r\n';
};

/* ------------------------------------------------------------------ type d'appareil « poste nu » */
K.bare = { forwards: false, fwIn: () => 'allow', listening: () => false, icmpReply: () => false };
SIM.semProjectors.bare = function (d, id) { const out = {}; const c = { ifaces: {}, bare: { nic: d.bare.nic, os: d.bare.os ? { image: d.bare.os.image, domain: d.bare.os.domain } : null }, phys: d.phys }; for (const n of Object.keys(d.ifaces)) { const i = d.ifaces[n]; c.ifaces[n] = { cable: i.cable ? { plugged: i.cable.plugged, to: i.cable.to } : null }; } U.flat(c, id, out); return out; };

/* ------------------------------------------------------------------ sondes */
const P = SIM.probes, S = SIM.steps;
const STAGE = { power: 'poste hors tension', pxe: 'démarrage réseau', boot: 'image de démarrage', winpe: 'Windows PE', login: 'identifiants', images: 'liste des images', unattend: 'fichier de réponses', done: 'jonction au domaine' };
const pwdOf = (W, user) => { const A = AD.allDcs(W)[0].win.ad; const u = AD.userOf(A, user); return u ? u.pwd : ''; };
/* le poste `dev` peut-il être déployé de bout en bout par ce technicien ? */
P.wdsdeploy = (W, p) => { const r = WD.run(W, p.dev, { user: 'TOULOUSE\\' + p.user, pwd: pwdOf(W, p.user), image: p.image, dry: true }); return { ok: r.ok, why: r.ok ? 'déploiement complet' : STAGE[r.stage] + ' : ' + r.code }; };
P.wdspxe = (W, p) => { const r = WD.pxe(W, p.dev); return { ok: r.ok && (!p.server || r.server === p.server), why: r.ok ? 'servi par ' + r.server : r.code }; };
P.wdsinit = (W, p) => { const d = W.d(p.dev), c = WD.cfg(d); if (!c || !c.init) return { ok: false, why: c ? 'non configuré' : 'rôle absent' }; const vol = lc(c.remInst.slice(0, 2)); return { ok: WD.running(d) && c.answer === (p.answer || 'All') && vol !== lc(p.notVol || ''), why: c.remInst + ', répond : ' + c.answer }; };
P.wdsboot = (W, p) => { const c = WD.cfg(W.d(p.dev)); const l = c && c.init ? WD.bootList(W.d(p.dev)) : []; return { ok: !!l.length && !WD.setupBlocked(l[0]) && l.every(b => !WD.setupBlocked(b) || p.first), why: l.map(b => b.name + ' / ' + b.os).join(', ') || 'aucune image de démarrage active' }; };
P.wdsunattend = (W, p) => { const d = W.d(p.dev); const c = WD.cfg(d); if (!c || !c.init) return { ok: false, why: 'WDS non configuré' }; let best = 'aucune image'; for (const gr of c.groups) for (const im of gr.images) { const t = im.unattend ? WD.text(d, im.unattend) : null; const q = t === null ? null : WD.parse(t); if (q && q.ok && (!p.tz || q.tz === p.tz) && q.eula && q.accounts) return { ok: true, why: im.name }; best = im.name + ' : ' + (q ? 'fichier incomplet' : 'aucun fichier de réponses'); } return { ok: false, why: best }; };
P.wdsnosecret = (W, p) => { const l = WD.secrets(W.d(p.dev)); return { ok: !l.length, why: l.length ? 'mot de passe lisible dans ' + l[0].path : 'aucun mot de passe' }; };
P.wdshandsfree = (W, p) => { const on = WD.handsFree(W.d(p.dev)); return { ok: on, why: on ? 'mains libres autorisé' : 'mains libres bloqué' }; };
/* when : image concernée par la panne ; absente du monde de référence, la question ne se pose pas */
P.wdsclg = (W, p) => { if (p.when && !WD.findImage(W.d(p.dev), p.when)) return { ok: true, why: 'image absente' }; const l = W.d(p.dev).win.catalogs || []; return { ok: l.some(x => lc(x.image) === lc(p.image)), why: l.map(x => x.image).join(', ') || 'aucun catalogue' }; };
P.wdsopt60 = (W, p) => { const dh = W.d(p.dev).win.dhcp; const hit = (dh.serverOptions || {})[60] !== undefined || dh.scopes.some(s => (s.options || {})[60] !== undefined); return { ok: hit, why: hit ? 'option 060 présente' : 'pas d’option 060' }; };
P.wdsdriver = (W, p) => { const d = W.d(p.dev); const l = WD.bootList(d); return { ok: l.length > 0 && l.every(b => b.drivers.some(x => x.hwids.some(h => lc(h) === lc(p.hwid)))), why: l.map(b => b.name + ' : ' + b.drivers.length + ' pilote(s) ajouté(s)').join(', ') }; };
P.pwdchanged = (W, p) => { const u = AD.userOf(W.d(p.dc || 'SRV-DC1').win.ad, p.user); const ok = !u || u.pwd !== p.was || u.enabled === false; return { ok, why: ok ? 'mot de passe changé ou compte désactivé' : 'le mot de passe exposé est toujours valable' }; };

P.dhcpok = (W, p) => { const r = N.dhcpDiscover(W, p.host, 'Ethernet0'); return { ok: !r.none, why: r.none ? 'aucune offre DHCP' : 'offre ' + r.ip }; };
P.wdsnoopt60 = (W, p) => { const r = P.wdsopt60(W, p); return { ok: !r.ok, why: r.why }; };
P.notadmin = (W, p) => { const A = W.d(p.dc || 'SRV-DC1').win.ad; const adm = !!AD.userOf(A, p.user) && PR.isAdmin(A, AD.token(W, A.domain, p.user, { A })); return { ok: !adm, why: adm ? p.user + ' est administrateur du domaine' : 'compte ordinaire' }; };

/* ------------------------------------------------------------------ étapes scriptées */
const must = r => { if (!r.ok) throw new Error('wds : ' + r.code + (r.stage ? ' (' + r.stage + ')' : '')); return r; };
S['wds.install'] = (W, s) => { WD.install(W, W.d(s.dev)); };
S['wds.init'] = (W, s) => { must(WD.initialize(W, W.d(s.dev), s.path)); if (s.answer) WD.cfg(W.d(s.dev)).answer = s.answer; W.touch('wds'); };
S['wds.boot'] = (W, s) => { must(WD.addBoot(W, W.d(s.dev), s.path, s)); };
S['wds.unboot'] = (W, s) => { const c = WD.cfg(W.d(s.dev)); const n = c.boot.length; c.boot = c.boot.filter(b => b.name !== s.name); if (c.boot.length === n) throw new Error('wds.unboot : image absente ' + s.name); W.touch('wds'); };
S['wds.group'] = (W, s) => { must(WD.addGroup(W, W.d(s.dev), s.name)); };
S['wds.image'] = (W, s) => { const r = must(WD.addInstall(W, W.d(s.dev), s.path, { group: s.group, names: s.names, newName: s.newName })); if (s.unattend) must(WD.attach(W, W.d(s.dev), r.group, r.images[0], s.unattend)); };
/* ageH : le fichier a été écrit par quelqu'un il y a tant d'heures (visible dans dir et l'Explorateur) */
const aged = (W, d, p, s) => { if (s.ageH) (d._rt.fileSeen = d._rt.fileSeen || {})[lc(p)] = { text: s.text, t: W.now().getTime() - s.ageH * 3600000 }; };
S['wds.unattend'] = (W, s) => { const d = W.d(s.dev); const x = WD.findImage(d, s.image); if (!x) throw new Error('wds.unattend : image absente ' + s.image); if (s.text !== undefined) { const p = WD.unattendPath(d, x.gr, x.im); WD.write(d, p, s.text); aged(W, d, p, s); x.im.unattend = p; W.touch('wds'); } else must(WD.attach(W, d, x.gr, x.im, s.path)); };
S['wds.file'] = (W, s) => { const d = W.d(s.dev); if (s.text === null) WD.delFile(d, s.path); else { WD.write(d, s.path, s.text); aged(W, d, s.path, s); } W.touch('file'); };
S['wds.driver'] = (W, s) => { const d = W.d(s.dev); const r = must(WD.addDriver(W, d, s.path)); WD.bootList(d).forEach(b => must(WD.injectDriver(W, d, r.pkg, b))); };
S['wds.export'] = (W, s) => { const d = W.d(s.dev); const x = WD.findImage(d, s.image); must(WD.exportImage(W, d, x.gr, x.im, s.path)); };
S['wds.catalog'] = (W, s) => { must(WD.catalog(W, W.d(s.dev), s.path, s.image)); };
S['wds.reg'] = (W, s) => { const d = W.d(s.dev); d.win.reg = d.win.reg || {}; const k = d.win.reg[WD.HANDSFREE_KEY] = d.win.reg[WD.HANDSFREE_KEY] || {}; if (s.value === null) delete k[WD.HANDSFREE]; else k[WD.HANDSFREE] = { type: 'REG_DWORD', data: s.value }; W.touch('reg'); };
S['wds.deploy'] = (W, s) => { const r = WD.run(W, s.dev, { user: 'TOULOUSE\\' + s.user, pwd: pwdOf(W, s.user), image: s.image }); W.observe('deploy:' + s.dev, r.ok); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
