/* ============================================================================
   Chapitre 17 : incidents de sécurité. État, évolution dans le temps, étapes d'injection et sondes.
   - un intrus branché sur le réseau (kind 'intrus') : empoisonnement ARP, réponses LLMNR, serveur DHCP pirate ;
   - interception SSH : tant que la passerelle est usurpée, le client parle à l'intrus (empreinte différente, mots de passe lus) ;
   - services réglés par stratégie de groupe (Services système) ;
   - rançongiciel : un poste chiffre les partages de sa session ouverte, tant qu'il les atteint ;
   - persistance Linux : une tâche cron remet en place ce qu'on enlève.
   Tout est point de vue du DÉFENSEUR : aucune commande d'attaque n'existe dans le jeu.
   Rien de tout cela n'existe dans le monde sain : chaque crochet sort tout de suite s'il n'y a pas d'incident.
   Mécanique des protections de couche 2 : 44-l2sec.js.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, AD = SIM.ad, WIN = SIM.win, LX = SIM.lx, L2S = SIM.l2sec, K = SIM.kinds;
const lc = s => String(s == null ? '' : s).toLowerCase();
const X = SIM.sec = {};

/* ------------------------------------------------------------------ l'intrus */
K.intrus = {
  icmpReply: (W, d) => !!d.pingable,
  listening: (W, d, proto, port) => (d.listen || []).indexOf(proto + '/' + port) >= 0,
  dhcpOffer: (W, d, req) => {
    const r = d.rogue; if (!r || req.giaddr) return null;
    const n = parseInt(U.hash8(String(req.mac)).slice(0, 2), 16) % 60; return { ip: U.n2ip(U.ip2n(r.start) + n), mask: r.mask, gw: r.gw, dns: r.dns.slice(), suffix: r.suffix || '', serverIp: d.ifaces.eth0.ip, leaseSec: 86400 };
  }
};
X.intruders = W => Object.keys(W.dev).filter(id => W.dev[id].kind === 'intrus').map(id => W.dev[id]);
const seen = (W, d) => (N.linkUp(W, d, 'eth0') ? N.l2Endpoints(W, d, 'eth0') : []);
/* l'intrus se fait-il passer pour ip auprès de viewer ? { dev, mac } ou null (hors de portée, ou trame ARP jetée par DAI) */
X.arpSpoof = function (W, viewer, ip) {
  const L = X.intruders(W); if (!L.length) return null;
  for (const it of L) {
    if ((it.arp || []).indexOf(ip) < 0) continue;
    const e = seen(W, it).find(x => x.dev === viewer.id && N.l3up(W, viewer).some(l => l.name === x.iface && U.inNet(ip, l.ip, l.mask))); if (!e) continue;
    if (L2S.arpDrop(W, e.path, L2S.macOf(it, 'eth0'), ip)) continue;
    return { dev: it, mac: it.ifaces.eth0.mac };
  }
  return null;
};
/* premier saut de src vers ip : passe-t-il par l'intrus ? */
X.mitm = function (W, srcId, ip) {
  if (!X.intruders(W).length) return null; const src = W.d(srcId); const rt = N.route(W, src, ip); if (!rt) return null; const s = X.arpSpoof(W, src, rt.nh || ip); return s ? s.dev : null;
};
/* mots de passe lus par l'intrus : { ad, sam, pwd } ou { lx, user, pwd } ; need = compte que la mission demande de remettre en sûreté */
X.steal = function (it, e) { it.loot = it.loot || []; const same = x => x.ad === e.ad && x.lx === e.lx && lc(x.sam || x.user) === lc(e.sam || e.user); const need = it.loot.some(x => x.need && same(x)); if (!it.loot.some(x => same(x) && x.pwd === e.pwd)) it.loot.push(Object.assign({ need }, e)); };
/* mot de passe tapé dans une session SSH qui passe par l'intrus : il le lit aussi */
X.typed = function (s, user, pwd) { const m = s.from && X.mitm(s.W, s.from.dev, s.from.ip); if (m) X.steal(m, { lx: s.d.id, user, pwd }); };
/* identifiants tapés dans la fenêtre d'un faux serveur : s'ils sont bons, le compte est à remettre en sûreté */
X.fakeLogon = function (W, id, host, raw, pwd) {
  const it = W.dev[id], dom = host.win && host.win.domain, A = dom && AD.byDomain(W, dom); if (!it || !A) return false; const sam = String(raw).replace(/^.*\\/, '').replace(/@.*$/, ''), u = AD.userOf(A.win.ad, sam); if (!u || u.pwd !== pwd) return false;
  X.steal(it, { ad: dom, sam: u.sam, pwd }); it.loot.filter(x => x.ad === dom && lc(x.sam) === lc(u.sam)).forEach(x => { x.need = true; }); W.touch('intrus'); return true;
};
const cur = (W, e) => { if (e.lx) return (W.d(e.lx).pwds || {})[e.user]; const A = AD.byDomain(W, e.ad); const u = A && AD.userOf(A.win.ad, e.sam); return u && u.enabled !== false ? u.pwd : undefined; };

/* ------------------------------------------------------------------ LLMNR */
/* « Désactiver la résolution de noms multidiffusion » : Activé = le poste n'interroge plus ses voisins */
X.LLMNR = 'dns.llmnrOff';
const yes1 = v => v === 'enabled' || +v === 1;
X.llmnrOff = d => { const c = d._rt.gp && d._rt.gp.computer; const s = c && c.settings[X.LLMNR]; return !!s && yes1(s.value); };
const resolve0 = N.resolve;
N.resolve = function (W, hostId, name, opts) {
  const r = resolve0(W, hostId, name, opts); if (r.ok || String(name).replace(/\.$/, '').indexOf('.') >= 0) return r;
  const L = X.intruders(W).filter(x => x.llmnr); if (!L.length) return r; const d = W.d(hostId); if (d.kind !== 'win' || X.llmnrOff(d)) return r;
  const it = L.find(x => seen(W, x).some(e => e.dev === hostId)); return it ? { ok: true, ip: it.ifaces.eth0.ip, ips: [it.ifaces.eth0.ip], fqdn: name, llmnr: true } : r;
};

/* ------------------------------------------------------------------ services réglés par GPO */
WIN.SVC_DISPLAY.Spooler = 'Spouleur d’impression';
U.av('gpo-svc-stop', 'GPO « Services système » : le type de démarrage est écrit à l’actualisation ; le simulateur arrête aussi tout de suite un service passé à « Désactivé ». Selon les versions, l’arrêt peut n’avoir lieu qu’au redémarrage : à confirmer sur une vraie machine (sc query Spooler juste après gpupdate /force).');
const applyGP0 = AD.applyGP;
AD.applyGP = function (W, hostId, sam, opts) {
  const r = applyGP0(W, hostId, sam, opts); if (!r.ok || (opts && opts.computer === false)) return r; const d = W.d(hostId); const c = d._rt.gp && d._rt.gp.computer; if (!c) return r;
  Object.keys(c.settings).filter(id => id.indexOf('svc.') === 0).forEach(id => { const n = id.slice(4), sv = d.win.svc[n]; if (!sv) return; const v = c.settings[id].value; if (sv.start !== v) sv.start = v; if (v === 'disabled' && sv.state === 'running') WIN.setSvc(W, hostId, n, 'stopped'); });
  return r;
};

/* ------------------------------------------------------------------ rançongiciel */
X.EXT = '.verrouille'; X.NOTE = 'LISEZ-MOI-RECUPERER.txt';
const ENC = '[données chiffrées illisibles]';
const inDir = (p, dir) => lc(p).indexOf(lc(dir) + '\\') === 0;
/* fichiers lisibles d'une arborescence : déclarés (win.files) ou écrits en cours de partie (userFiles) */
X.filesIn = function (d, dir) { const out = []; Object.keys(d.win.files || {}).forEach(k => { if (lc(k) === lc(dir) || inDir(k, dir)) d.win.files[k].forEach(f => out.push(k + '\\' + f)); }); Object.keys(d._rt.userFiles || {}).forEach(p => { if (inDir(p, dir) && !/\\\.keep$/.test(p) && !out.some(x => lc(x) === lc(p))) out.push(p); }); return out; };
const plain = p => !lc(p).endsWith(X.EXT) && !lc(p).endsWith('\\' + lc(X.NOTE));
/* taille et date d'un fichier : déclarées (même calcul que W_.tree, 10-winshell.js) ou connues (_rt.fileMeta) */
const metaOf = (W, d, p) => { const i = p.lastIndexOf('\\'), dir = p.slice(0, i), f = p.slice(i + 1); const m = (d._rt.fileMeta || {})[lc(p)]; return m || { size: 12288 + U.hash8(dir + f).charCodeAt(0) * 211, t: W.clock.base - 86400000 * (3 + U.hash8(f).charCodeAt(1) % 40) }; };
const setMeta = (d, p, m) => { (d._rt.fileMeta = d._rt.fileMeta || {})[lc(p)] = m; };
X.encryptOne = function (W, d, p) {
  const m0 = metaOf(W, d, p); setMeta(d, p + X.EXT, { size: m0.size + 512, t: W.now().getTime() });
  const i = p.lastIndexOf('\\'), dir = p.slice(0, i), f = p.slice(i + 1); const k = Object.keys(d.win.files || {}).find(x => lc(x) === lc(dir)); if (k) d.win.files[k] = d.win.files[k].filter(x => lc(x) !== lc(f));
  const u = d._rt.userFiles = d._rt.userFiles || {}; Object.keys(u).filter(x => lc(x) === lc(p)).forEach(x => delete u[x]); u[p + X.EXT] = ENC; u[dir + '\\' + X.NOTE] = 'Vos fichiers sont chiffrés.\r\nN’éteignez pas vos serveurs.\r\n'; d._rt.userFilesVer = (d._rt.userFilesVer || 0) + 1;
};
const mwUser = (W, d) => { const A = d.win.domain && AD.byDomain(W, d.win.domain); return A ? AD.userOf(A.win.ad, d.malware.user) : null; };
/* le poste infecté peut-il (encore) écrire sur le serveur ? une session SMB ouverte survit à la désactivation du compte ; fermée, elle se rouvre si le compte marche toujours */
X.ransomAlive = function (W, d) {
  const m = d.malware; if (!m) return { live: false }; const c = N.connect(W, d.id, m.ip, 'tcp', 445); if (c.state !== 'open') return { live: false, why: 'poste isolé' };
  const u = mwUser(W, d); const can = !!(u && u.enabled !== false && !u.locked && u.pwd === m.pwd); return m.session ? { live: true, open: true } : { live: can, why: can ? 'session rouverte' : 'compte neutralisé' };
};
/* une session SMB sur le serveur srv, telle que Get-SmbSession la montre */
X.smbSessions = function (W, srv) {
  const out = []; const sip = (N.l3up(W, srv)[0] || {}).ip; if (!sip) return out; Object.keys(W.dev).forEach(id => {
    const d = W.dev[id]; if (d.kind !== 'win' || d.id === srv.id) return; const l3 = N.l3up(W, d)[0]; if (!l3) return;
    if (d.malware && d.malware.srv === srv.id) { const a = X.ransomAlive(W, d); if (a.live) out.push({ ip: l3.ip, user: (W.d(srv.id).win.domain || '').split('.')[0].toUpperCase() + '\\' + d.malware.user, host: id, files: d.malware.busy || [] }); return; }
    const s = d._rt.session; if (s && !s.local && d.win.domain === srv.win.domain && d._rt.gp && d._rt.gp.user && Object.keys(d._rt.gp.user.settings).some(k => k.indexOf('drive.') === 0) && N.connect(W, id, sip, 'tcp', 445).state === 'open') out.push({ ip: l3.ip, user: d.win.domain.split('.')[0].toUpperCase() + '\\' + s.user, host: id, files: [] });
  });
  return out.map((x, i) => Object.assign(x, { id: 4398046511000 + parseInt(U.hash8(x.host + x.user).slice(0, 5), 16) % 900 + i }));
};
function ransomTick(W, d, now) {
  const m = d.malware; const srv = W.dev[m.srv]; const a = X.ransomAlive(W, d); m.session = a.live; if (!a.live) { m.next = now + m.every; m.busy = []; return; }
  while (m.next <= now) { const p = [].concat(...m.dirs.map(x => X.filesIn(srv, x))).filter(plain)[0]; if (!p) break; X.encryptOne(W, srv, p); W._bgMoved = true; m.next += m.every; }
  if (m.next <= now) m.next = now + m.every; const left = [].concat(...m.dirs.map(x => X.filesIn(srv, x))).filter(plain); m.busy = left.length ? [left[0]] : [m.dirs[0]];
}

/* ------------------------------------------------------------------ persistance Linux */
const cronRun0 = LX.cronRun;
LX.cronRun = function (W, d, job, atMs) { const r = cronRun0(W, d, job, atMs); if (d.implant && r.ok && d.fs[d.implant.script] && lc(job.cmd).split(/\s+/)[0] === lc(d.implant.script)) X.implantRun(W, d); return r; };
const addMember = (d, grp, u) => LX.readFile(d, '/etc/group').split('\n').map(l => { const f = l.split(':'); if (f[0] !== grp) return l; const m = f[3] ? f[3].split(',') : []; if (m.indexOf(u) < 0) m.push(u); f[3] = m.join(','); return f.join(':'); }).join('\n');
X.implantRun = function (W, d) {
  W._bgMoved = true; const i = d.implant; const keep = p => { const n = d.fs[p]; return n ? { m: n.m, o: n.o, g: n.g } : {}; };
  if (i.user && !LX.user(d, i.user)) {
    LX.write(W, d, '/etc/passwd', LX.readFile(d, '/etc/passwd').replace(/\n?$/, '\n') + i.user + ':x:' + i.uid + ':' + i.uid + '::/home/' + i.user + ':/bin/bash\n', keep('/etc/passwd')); LX.write(W, d, '/etc/group', LX.readFile(d, '/etc/group').replace(/\n?$/, '\n') + i.user + ':x:' + i.uid + ':\n', keep('/etc/group'));
    LX.write(W, d, '/etc/shadow', LX.readFile(d, '/etc/shadow').replace(/\n?$/, '\n') + i.user + ':!:' + Math.floor(W.now().getTime() / 86400000) + ':0:99999:7:::\n', keep('/etc/shadow'));
    if (!d.fs['/home/' + i.user]) LX.mkdir(W, d, '/home/' + i.user, { m: '0700', o: i.user, g: i.user });
    (d.pwds = d.pwds || {})[i.user] = i.pwd;
  }
  if (i.user && LX.groupsOf(d, i.user).indexOf('sudo') < 0) LX.write(W, d, '/etc/group', addMember(d, 'sudo', i.user), keep('/etc/group'));
  if (i.key) { const p = i.akf; const t = LX.readFile(d, p) || ''; if (t.indexOf(i.key.split(/\s+/)[1]) < 0) LX.write(W, d, p, t.replace(/\n*$/, t ? '\n' : '') + i.key + '\n', d.fs[p] ? keep(p) : { m: '0600' }); }
};

/* ------------------------------------------------------------------ le temps passe */
const advance0 = SIM.sched.advance;
SIM.sched.advance = function (W, sec) { const ch = advance0(W, sec); X.tick(W); return ch; };
const dot = m => String(m).toLowerCase().replace(/[^0-9a-f]/g, '').replace(/(....)(....)(....)/, '$1.$2.$3');
X.tick = function (W) {
  const now = W.clock.elapsed;
  for (const id of Object.keys(W.dev)) { const d = W.dev[id]; if (d.malware) ransomTick(W, d, now); }
  /* un poste légitime sans liaison (adresse fixe, ou bail pris avant l'activation) : ses questions ARP sont jetées, le commutateur le dit */
  if (L2S.any(W, 'dai')) for (const id of Object.keys(W.dev)) {
    const d = W.dev[id]; if ((d.kind !== 'win' && d.kind !== 'printer') || now < (d._rt.daiSay || 0)) continue; d._rt.daiSay = now + 60; const l = N.l3up(W, d)[0]; if (!l) continue;
    const e = N.l2Endpoints(W, d, l.name)[0]; const mac = L2S.macOf(d, l.name); const dr = e && L2S.arpDrop(W, e.path, mac, l.ip); if (!dr) continue;
    L2S.count(W.dev[dr.sw], dr.vlan, 'dai', 4); W.log(dr.sw, 'syslog', { msg: '%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Req) on ' + SIM.emu.ios.shortIf(dr.port) + ', vlan ' + dr.vlan + '.([' + dot(mac) + '/' + l.ip + '/0000.0000.0000/' + ((l.cfg && l.cfg.gw) || l.ip) + '])' });
  }
  for (const it of X.intruders(W)) {
    if (!N.linkUp(W, it, 'eth0')) continue; it._rt.say = it._rt.say === undefined ? now : it._rt.say; if (now < it._rt.say) continue; it._rt.say = now + 60; const mac = L2S.macOf(it, 'eth0');
    if (it.arp && it.arp.length) { const e = seen(W, it)[0]; const dr = e && L2S.arpDrop(W, e.path, mac, it.arp[0]); if (dr) { L2S.count(W.dev[dr.sw], dr.vlan, 'dai', 30); W.log(dr.sw, 'syslog', { msg: '%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Res) on ' + SIM.emu.ios.shortIf(dr.port) + ', vlan ' + dr.vlan + '.([' + dot(mac) + '/' + it.arp[0] + '/0000.0000.0000/' + it.arp[0] + '])' }); } }
    if (it.rogue) for (const e of seen(W, it)) { const c = W.dev[e.dev]; const i = c.ifaces && c.ifaces[e.iface]; if (!i || !i.dhcp) continue; const b = L2S.offerBlocked(W, it, 'eth0', c, e.iface); if (b) L2S.sayDrop(W, b); break; }
  }
};

/* ------------------------------------------------------------------ étapes d'injection */
const S = SIM.steps;
S['sec.intrus'] = (W, s) => {
  const id = s.id || 'INTRUS'; const d = W.dev[id] = { kind: 'intrus', id, name: s.name || 'inconnu', ifaces: { eth0: { mac: s.mac, ip: s.ip, mask: s.mask || '255.255.255.0', gw: s.gw || '', dhcp: false, cable: null } }, phys: { on: true, psu: true, strip: true }, arp: s.arp || [], llmnr: !!s.llmnr, rogue: s.rogue || null, listen: s.listen || [], loot: [], _rt: {} };
  SIM.WB.link(W.dev, id + ':eth0', s.port); (s.loot || []).forEach(e => d.loot.push(Object.assign({ need: true, pwd: cur(W, e) }, e))); W.touch('intrus');
};
S['sec.arpseen'] = (W, s) => { const d = W.d(s.dev); d._rt.arp = d._rt.arp || {}; [].concat(s.ip).forEach(ip => { const sp = X.arpSpoof(W, d, ip); const m = sp ? sp.mac : SIM.emu.win.macOfIp(W, ip); if (m) d._rt.arp[ip] = { mac: m, t: W.clock.elapsed }; }); };
/* empreintes déjà acceptées par le client SSH d'un poste ; as : machine dont la clé a été enregistrée (par défaut, la vraie) */
S['sec.sshknown'] = (W, s) => { const d = W.d(s.dev); d._rt.knownHosts = d._rt.knownHosts || {}; s.ips.forEach(ip => { const o = N.findOwner(W, ip); const E = SIM.emu; d._rt.knownHosts[ip] = E.sshFp(s.as || o.dev.id, E.sshKeyType(o.dev)); }); };
/* copie de sauvegarde de la veille : arborescence recopiée dans dst\AAAAMMJJ ; %J dans un chemin = cette date */
X.dayTag = (W, back) => { const t = new Date(W.now().getTime() - (back || 0) * 86400000); return t.getUTCFullYear() + U.pad2(t.getUTCMonth() + 1) + U.pad2(t.getUTCDate()); };
S['sec.backup'] = (W, s) => { const d = W.d(s.dev); const u = d._rt.userFiles = d._rt.userFiles || {}; const to = s.dst + '\\' + X.dayTag(W, 1); X.filesIn(d, s.src).forEach(p => { const q = to + p.slice(s.src.length); u[q] = '[contenu du fichier ' + p.slice(p.lastIndexOf('\\') + 1) + ']'; setMeta(d, q, metaOf(W, d, p)); }); d._rt.userFilesVer = (d._rt.userFilesVer || 0) + 1; W.touch('files'); };
S['sec.restore'] = (W, s) => { const d = W.d(s.dev); const u = d._rt.userFiles; const from = s.src.replace('%J', X.dayTag(W, 1)); X.filesIn(d, s.dst).filter(p => !plain(p)).forEach(p => { delete u[p]; }); X.filesIn(d, from).forEach(p => { u[s.dst + p.slice(from.length)] = u[p]; }); d._rt.userFilesVer++; W.touch('files'); };
S['sec.ransom'] = (W, s) => { const d = W.d(s.dev); const srv = W.d(s.srv); d.malware = { kind: 'ransom', image: 'facture_octobre.exe', user: s.user, srv: s.srv, ip: N.l3up(W, srv)[0].ip, dirs: s.dirs, every: s.every || 180, next: W.clock.elapsed + (s.every || 180), session: true, busy: [] }; d.malware.pwd = mwUser(W, d).pwd; (s.done || []).forEach(dir => X.filesIn(srv, dir).filter(plain).forEach(p => X.encryptOne(W, srv, p))); ransomTick(W, d, W.clock.elapsed); W.touch('ransom'); };
S['sec.smbclose'] = (W, s) => { const d = W.d(s.dev); if (d.malware) { d.malware.session = false; W.touch('smb'); } };
S['sec.implant'] = (W, s) => { const d = W.d(s.dev); d.implant = s.set; [s.set.script, s.set.cron].forEach(p => LX.mkdir(W, d, LX.dirname(p))); LX.write(W, d, s.set.script, s.text, { m: '0755', o: 'root', g: 'root' }); LX.write(W, d, s.set.cron, s.cronText, { m: '0644', o: 'root', g: 'root' }); [s.set.script, s.set.cron].forEach(p => { d.fs[p].mt = W.now().getTime() - (s.ageSec || 0) * 1000; }); X.implantRun(W, d); W.touch('implant'); };
S['sec.unimplant'] = (W, s) => { const d = W.d(s.dev), i = d.implant; const w = (p, f) => { const n = d.fs[p]; LX.write(W, d, p, f(LX.readFile(d, p)), { m: n.m, o: n.o, g: n.g }); }; if (!s.keepCron) { LX.rm(d, i.cron); LX.rm(d, i.script); } w(i.akf, t => t.split('\n').filter(l => l.indexOf(i.key.split(/\s+/)[1]) < 0).join('\n')); X.userDel(W, d, i.user); LX.rm(d, '/home/' + i.user); W.touch('implant'); };
X.userDel = function (W, d, name) { const w = (p, f) => { const n = d.fs[p]; if (n) LX.write(W, d, p, f(LX.readFile(d, p)), { m: n.m, o: n.o, g: n.g }); }; w('/etc/passwd', t => t.split('\n').filter(l => l.split(':')[0] !== name).join('\n')); w('/etc/shadow', t => t.split('\n').filter(l => l.split(':')[0] !== name).join('\n')); w('/etc/group', t => t.split('\n').filter(l => l.split(':')[0] !== name).map(l => { const f = l.split(':'); if (f.length === 4) { f[3] = f[3].split(',').filter(x => x && x !== name).join(','); return f.join(':'); } return l; }).join('\n')); if (d.pwds) delete d.pwds[name]; };
/* journal SSH d'un serveur exposé depuis vendredi soir : essais de robots (adresses de documentation, RFC 5737), rares connexions légitimes par clé, aucun succès venu d'Internet */
S['sec.sshlog'] = (W, s) => {
  const d = W.d(s.dev), now = W.now(), L = d._rt.logs = d._rt.logs || {}; const day = (now.getUTCDay() + 2) % 7 || 7; const fri = day * 86400 + (now.getUTCHours() * 3600 + now.getUTCMinutes() * 60) - (19 * 3600 + 42 * 60);
  L.journal = (L.journal || []).filter(e => e.unit !== 'ssh.service'); const put = (proc, msg, ageSec, pid) => W.log(d.id, 'journal', { unit: 'ssh.service', proc, msg, prio: 6, pid }, ageSec);
  put('systemd', 'Stopped ssh.service - OpenBSD Secure Shell server.', fri, 1); put('systemd', 'Started ssh.service - OpenBSD Secure Shell server.', fri, 1); put('sshd', 'Server listening on 0.0.0.0 port 22.', fri, 812);
  const R = U.rng('sshlog' + s.dev).next, IPS = ['203.0.113.77', '192.0.2.201', '203.0.113.19', '192.0.2.44', '203.0.113.140'], WHO = ['root', 'root', 'root', 'admin', 'oracle', 'test', 'tssr', 'www-data', 'ubuntu', 'git', 'postgres'], REAL = /^(root|tssr|www-data)$/;
  /* échecs venus d'Internet, et les deux seules connexions réussies : l'administrateur, lundi aux heures de bureau */
  const ev = []; let t = fri - 2400;
  for (let i = 0; i < s.n && t > 40; i++) { const u = WHO[Math.floor(R() * WHO.length)], ip = IPS[Math.floor(R() * IPS.length)]; ev.push([Math.round(t), 'Failed password for ' + (REAL.test(u) ? '' : 'invalid user ') + u + ' from ' + ip + ' port ' + (32768 + Math.floor(R() * 28000)) + ' ssh2']); t -= (R() * 1.6 + .2) * (fri - 2400) / s.n; }
  [22 * 3600 + 420, 17 * 3600 + 1140].filter(a => a < fri).forEach((a, i) => ev.push([a, 'Accepted publickey for tssr from 10.10.30.10 port ' + (50112 + i * 2310) + ' ssh2: ED25519 ' + LX.keyFp(W.d('PC-ADM').sshPub || '')]));
  let pid = 900; ev.sort((a, b) => b[0] - a[0]).forEach(e => { pid += 2 + Math.floor(R() * 9); put('sshd-session', e[1], e[0], pid); });
};
/* câble direct entre deux machines ; fichiers système remis d'origine (ce que fait sfc /scannow) */
S['sec.cable'] = (W, s) => { SIM.WB.link(W.dev, s.a, s.b); W.touch('cable'); };
S['sec.sysfix'] = (W, s) => { const f = W.d(s.dev).sysfiles; Object.keys(f).forEach(k => { if (!/\.bak$/.test(k)) f[k] = k; }); W.touch('sfc'); };
S['sec.lxpwd'] = (W, s) => { W.d(s.dev).pwds[s.user] = s.pwd; W.touch('pwd'); };

/* ------------------------------------------------------------------ sondes */
const P = SIM.probes; const no = why => ({ ok: false, why }), yes = why => ({ ok: true, why });
/* valeur d'un paramètre ordinateur : ce que la GPO donnerait (rsop), ou ce que la machine a déjà reçu (applied) */
P['sec.gpo'] = (W, p) => { for (const h of [].concat(p.host)) { const d = W.d(h); const c = p.applied ? d._rt.gp && d._rt.gp.computer : (AD.rsop(W, h, null) || {}).computer; const s = c && c.settings[p.id]; if (!s) return no(h + ' : paramètre non défini'); if (p.eq === 'on' ? !yes1(s.value) : s.value !== p.eq) return no(h + ' : ' + s.value + ' (' + s.gpo + ')'); } return yes('appliqué'); };
P['sec.svc'] = (W, p) => { const s = W.d(p.dev).win.svc[p.name]; if (!s) return yes('service absent'); if (p.start && s.start !== p.start) return no('démarrage : ' + s.start); return s.state === (p.state || 'stopped') ? yes(s.state) : no(s.state); };
P['sec.snoop'] = (W, p) => { const d = W.d(p.dev); if (!L2S.snoopOn(d, p.vlan)) return no('DHCP snooping inactif sur le VLAN ' + p.vlan); if (p.dai && !L2S.daiOn(d, p.vlan)) return no('inspection ARP inactive'); const t = (p.trust || []).find(x => !L2S.trusted(d, x, 'snoopTrust') || (p.dai && !L2S.trusted(d, x, 'daiTrust'))); if (t) return no(t + ' non approuvé'); const u = Object.keys(d.ports).find(n => (p.trust || []).concat(p.may || []).indexOf(n) < 0 && !d.ports[n].logical && (L2S.trusted(d, n, 'snoopTrust') || L2S.trusted(d, n, 'daiTrust'))); return u ? no(u + ' est approuvé alors que c’est un port d’accès') : yes('protection active'); };
P['sec.dai'] = (W, p) => (L2S.daiOn(W.d(p.dev), p.vlan) ? yes('active') : no('inspection ARP inactive sur le VLAN ' + p.vlan));
/* le poste obtiendrait-il une adresse du bon serveur en ce moment ? (sans rien changer) */
P['sec.dhcp'] = (W, p) => { for (const h of [].concat(p.from)) { const r = N.dhcpDiscover(W, h, Object.keys(W.d(h).ifaces)[0]); if (r.none) return no(h + ' : aucun serveur DHCP'); if (r.serverIp !== p.server) return no(h + ' : servi par ' + r.serverIp); } return yes('servi par ' + p.server); };
P['sec.arp'] = (W, p) => { const d = W.d(p.from); const s = X.arpSpoof(W, d, p.ip); if (s) return no(p.ip + ' est usurpée (' + s.mac + ')'); const r = N.ping(W, p.from, p.ip); return r.ok ? yes('adresse MAC légitime') : no('passerelle injoignable'); };
/* l'intrus ne touche plus personne : port fermé, débranché, ou VLAN vide */
P['sec.contained'] = (W, p) => { const it = W.dev[p.intrus || 'INTRUS']; const l = it ? seen(W, it) : []; return l.length ? no('l’équipement inconnu atteint encore ' + l.map(x => x.dev).join(', ')) : yes('isolé'); };
P['sec.pwdsafe'] = (W, p) => { const it = W.dev[p.intrus || 'INTRUS']; if (!it) return yes('aucun intrus'); const need = (it.loot || []).filter(e => e.need); const b = need.find(e => cur(W, e) === e.pwd); return b ? no('mot de passe de ' + (b.sam || b.user) + ' connu de l’intrus') : yes('mots de passe changés'); };
P['sec.iosuser'] = (W, p) => { for (const id of [].concat(p.dev)) { const u = (W.d(id).users || []).find(x => x.name === p.user); if (!u) { if (p.gone) continue; return no(id + ' : compte absent'); } if (p.secret && u.kind === 'password') return no(id + ' : mot de passe réversible (type 7 ou clair)'); if (p.leaked && u.pwd === p.leaked) return no(id + ' : mot de passe divulgué'); } return yes('compte protégé'); };
P['sec.sshd'] = (W, p) => { const c = LX.parseSshd(W.d(p.dev)); if (c.passwordAuth) return no('mot de passe accepté'); if (!c.pubkeyAuth) return no('aucune méthode'); const f = P.lxfresh(W, { dev: p.dev, svc: 'ssh' }); return f.ok ? yes('clés seulement') : no('sshd_config modifié, ssh pas redémarré'); };
/* port : port de la machine visée ; changer le port public ne dépublie rien */
P['sec.nofwd'] = (W, p) => { const r = ((W.d(p.dev).nat || {}).portfwd || []).find(x => !x.disabled && !x.dis && String(x.tport || x.dport) === String(p.port)); return r ? no('port ' + p.port + ' redirigé vers ' + r.target) : yes('port non publié'); };
P['sec.rootshare'] = (W, p) => { const s = (W.d(p.dev).win.shares || []).find(x => /^[a-z]:\\?$/i.test(x.path)); return s ? no('le partage ' + s.name + ' expose ' + s.path) : yes('aucun disque entier partagé'); };
P['sec.local'] = (W, p) => { const u = (W.d(p.dev).win.localUsers || []).find(x => lc(x.name) === lc(p.user)); return !u ? yes('compte absent') : p.disabled && u.enabled === false ? yes('compte désactivé') : no('compte ' + p.user + (u.admin ? ', administrateur local' : '')); };
P['sec.sysfile'] = (W, p) => { const f = W.d(p.dev).sysfiles || {}; const b = Object.keys(f).find(k => f[k] && f[k] !== k && !/\.bak$/.test(k)); return b ? no(b + ' est en fait ' + f[b]) : yes('fichiers système d’origine'); };
P['sec.ransom'] = (W, p) => { const d = W.d(p.dev); const a = X.ransomAlive(W, d); return a.live ? no('le chiffrement continue') : yes(a.why || 'arrêté'); };
P['sec.isolated'] = (W, p) => { const d = W.d(p.dev); const n = Object.keys(d.ifaces)[0]; return N.linkUp(W, d, n) && N.l2Endpoints(W, d, n).length ? no(p.dev + ' est encore sur le réseau') : yes('isolé'); };
P['sec.account'] = (W, p) => { const d = W.d(p.dev); const u = mwUser(W, d); return !u || u.enabled === false || u.pwd !== d.malware.pwd ? yes('compte neutralisé') : no('le compte ' + d.malware.user + ' marche encore avec le mot de passe volé'); };
P['sec.files'] = (W, p) => { const d = W.d(p.dev); const src = p.backup.replace('%J', X.dayTag(W, 1)); const have = X.filesIn(d, p.dir); const e = have.find(x => !plain(x)); if (e) return no((/\.verrouille$/i.test(e) ? 'fichier chiffré : ' : 'message du rançongiciel encore là : ') + e.slice(p.dir.length + 1)); const miss = X.filesIn(d, src).map(x => p.dir + x.slice(src.length)).find(x => !have.some(y => lc(y) === lc(x))); return miss ? no('fichier manquant : ' + miss.slice(p.dir.length + 1)) : yes('fichiers restaurés'); };
P['sec.implant'] = (W, p) => { const d = W.d(p.dev), i = d.implant; if (!i) return yes('rien à signaler'); const w = p.what; if (w === 'user') return LX.user(d, i.user) ? no('compte ' + i.user + ' présent') : yes('compte supprimé'); if (w === 'key') return (LX.readFile(d, i.akf) || '').indexOf(i.key.split(/\s+/)[1]) >= 0 ? no('clé inconnue dans ' + i.akf) : yes('clé retirée'); return LX.cronJobs(d).jobs.some(j => lc(j.cmd).split(/\s+/)[0] === lc(i.script)) && d.fs[i.script] ? no('tâche planifiée active') : yes('tâche retirée'); };
P['sec.noif'] = (W, p) => { const d = W.d(p.dev); const i = d.ifaces[p.iface]; const cfg = LX.parseInterfaces(d).ifaces[p.iface]; if (i && !i.adminDown && i.ip && N.linkUp(W, d, p.iface)) return no(p.iface + ' active en ' + i.ip); return cfg ? no(p.iface + ' reviendra au prochain démarrage') : yes('une seule carte configurée'); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
