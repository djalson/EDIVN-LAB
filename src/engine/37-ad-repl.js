/* ============================================================================
   Plusieurs contrôleurs de domaine (chapitre 12) : chaque contrôleur a SA copie de l'annuaire (dev.win.ad) et de ses
   zones DNS intégrées ; la réplication recopie les changements, sens par sens, comme un vrai contrôleur TIRE ceux de son partenaire.
   Avec un seul contrôleur par domaine (le monde sain, chapitres 1 à 11 et 13), rien ici ne s'exécute.

   dev.win.repl = { conns: [partenaires dont ce contrôleur tire les changements], noIn, noOut }   (état, lu par les racines des pannes)
   dev._rt.repl[src] = { base, lastOk, code }                                                     (mémoire de la dernière réplication)

   Modélisé : objets de connexion et KCC (15 min, ou repadmin /kcc), options DISABLE_INBOUND_REPL / DISABLE_OUTBOUND_REPL, résolution DNS du
   partenaire puis repli NetBIOS dans le même sous-réseau, port RPC 135 et LDAP 389, écart d'horloge de plus de 5 minutes, délai de notification
   de 15 s, changement de mot de passe transmis aussitôt à l'émulateur PDC, mot de passe refusé redemandé au PDC.
   Non modélisé (docs/LIMITES.md) : conflit entre deux modifications du même attribut avant réplication (le premier sens qui réplique gagne),
   objets fantômes, DFSR séparé (les stratégies suivent la réplication de l'annuaire), CNAME GUID._msdcs (le nom complet du partenaire suffit).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, AD = SIM.ad, WIN = SIM.win;
const R = SIM.adRepl = {};
const lc = s => String(s).toLowerCase();
R.LINK_SEC = 15; R.KCC_SEC = 900; R.SKEW_MIN = 5; R.PARTITIONS = 5;   /* schéma, configuration, domaine, DomainDnsZones, ForestDnsZones */
/* Codes et textes français : « System Error Codes » de Microsoft Learn (1300-1699, 1700-3999, 8200-8999) */
R.ERR = {
  1396: 'Le nom du compte cible est incorrect.',
  1398: 'Il existe une différence d’heure et/ou de date entre le client et le serveur.',
  1722: 'Le serveur RPC n’est pas disponible.',
  8456: 'Le serveur source rejette actuellement les demandes de réplication.',
  8457: 'Le serveur de destination rejette actuellement les demandes de réplication.',
  8524: 'L’opération DSA ne peut pas se poursuivre en raison d’un échec de recherche DNS.'
};
R.cfg = dev => (dev.win.repl = dev.win.repl || { conns: [], noIn: false, noOut: false });
R.peers = (W, dev) => AD.dcs(W, dev.win.ad.domain).filter(x => x !== dev);
R.byName = (W, dom, name) => AD.dcs(W, dom).find(x => lc(x.name) === lc(String(name).split('.')[0])) || null;
R.fqdn = dev => lc(dev.name) + '.' + lc(dev.win.ad.domain);
R.isUp = dev => N.powered(dev) && WIN.svcRunning(dev, 'NTDS');
R.st = (dst, srcId) => { const m = dst._rt.repl = dst._rt.repl || {}; return m[srcId] = m[srcId] || { base: null, lastOk: null, code: 0 }; };

/* ------------------------------------------------------------------ copie de l'annuaire mise à plat : clé → valeur JSON */
const COLL = { users: 'sam', groups: 'name', computers: 'name', ous: 'dn', gpos: 'id', psos: 'name' };
const SEP = '\u0001'; const js = JSON.stringify;
const recId = r => [r.name, r.type, r.data].map(lc).join('|');
const intZones = dev => (dev.win.dns ? dev.win.dns.zones.filter(z => z.adIntegrated) : []);
R.flat = function (dev) {
  const A = dev.win.ad, out = {};
  for (const k of Object.keys(A)) {
    if (k[0] === '_') continue;
    const idk = COLL[k]; if (!idk) { out['v' + SEP + k] = js(A[k]); continue; }
    for (const o of A[k] || []) {
      const id = lc(o[idk]); out['o' + SEP + k + SEP + id] = js(o[idk]);
      for (const f of Object.keys(o)) {
        if (f[0] === '_' || f === idk || o[f] === undefined) continue;
        if (k === 'groups' && f === 'members') { o.members.forEach(m => { out['m' + SEP + id + SEP + lc(m)] = js(m); }); continue; }
        out['a' + SEP + k + SEP + id + SEP + f] = js(o[f]);
      }
    }
  }
  for (const z of intZones(dev)) {
    out['z' + SEP + lc(z.name)] = js({ name: z.name, type: z.type, dynUpdate: z.dynUpdate, reverse: z.reverse, delegations: z.delegations });
    for (const r of z.records) out['r' + SEP + lc(z.name) + SEP + recId(r)] = js(r);
  }
  return out;
};
/* applique un changement à la copie `dst` ; v === undefined : suppression. Renvoie l'objet d'annuaire touché (marqué « reçu de ») */
function applyKey(dst, key, v) {
  const p = key.split(SEP); const A = dst.win.ad; const val = v === undefined ? undefined : JSON.parse(v);
  if (p[0] === 'v') { if (v === undefined) delete A[p[1]]; else A[p[1]] = val; return null; }
  if (p[0] === 'o' || p[0] === 'a') {
    const coll = p[1], idk = COLL[coll]; const list = A[coll] = A[coll] || []; const i = list.findIndex(x => lc(x[idk]) === p[2]);
    if (p[0] === 'o') { if (v === undefined) { if (i >= 0) list.splice(i, 1); return null; } if (i < 0) { const o = { [idk]: val }; if (coll === 'groups') o.members = []; list.push(o); return o; } list[i][idk] = val; return list[i]; }
    if (i < 0) return null; if (v === undefined) delete list[i][p[3]]; else list[i][p[3]] = val; return list[i];
  }
  if (p[0] === 'm') { const gr = (A.groups || []).find(x => lc(x.name) === p[1]); if (!gr) return null; gr.members = (gr.members || []).filter(m => lc(m) !== p[2]); if (v !== undefined) gr.members.push(val); return gr; }
  if (!dst.win.dns) return null;
  const zones = dst.win.dns.zones; const zi = zones.findIndex(z => lc(z.name) === p[1]);
  if (p[0] === 'z') { if (v === undefined) { if (zi >= 0) zones.splice(zi, 1); } else if (zi < 0) zones.push(Object.assign({ state: 'running', adIntegrated: true, records: [] }, val)); else Object.assign(zones[zi], val); return null; }
  if (zi < 0) return null; const z = zones[zi]; const ri = z.records.findIndex(r => recId(r) === p[2]);
  if (v === undefined) { if (ri >= 0) z.records.splice(ri, 1); } else if (ri < 0) z.records.push(val); else z.records[ri] = val;
  return null;
}
const ORDER = { v: 0, z: 1, o: 2, a: 3, m: 4, r: 5 };

/* ------------------------------------------------------------------ un contrôleur peut-il tirer les changements de l'autre ? */
/* Nom du partenaire vu de dst : DNS (nom complet), sinon diffusion NetBIOS si elle est active des deux côtés et que le sous-réseau est commun */
R.locate = function (W, dst, src) {
  const r = N.resolve(W, dst.id, R.fqdn(src), { noCache: true }); if (r.ok) return { ok: true, ip: r.ip, via: 'dns' };
  const a = N.l3up(W, dst)[0], b = N.l3up(W, src)[0];
  if (!dst.win.netbtOff && !src.win.netbtOff && a && b && U.inNet(b.ip, a.ip, a.mask)) return { ok: true, ip: b.ip, via: 'netbios' };
  return { ok: false };
};
R.check = function (W, dst, src) {
  const ko = (code, why) => ({ ok: false, code, why });
  if (R.cfg(dst).noIn) return ko(8457, 'réplication entrante désactivée sur ' + dst.name);
  const l = R.locate(W, dst, src); if (!l.ok) return ko(8524, dst.name + ' ne résout pas ' + R.fqdn(src));
  const c = N.connect(W, dst.id, l.ip, 'tcp', 135); if (c.state !== 'open') return ko(1722, dst.name + ' ne joint pas le RPC de ' + src.name + ' (' + c.state + ')');
  if (c.dstDev !== src.id) return ko(1396, R.fqdn(src) + ' mène à ' + c.dstDev);
  if (Math.abs(W.nowOf(dst.id).getTime() - W.nowOf(src.id).getTime()) > R.SKEW_MIN * 60000) return ko(1398, 'écart d’horloge entre ' + dst.name + ' et ' + src.name);
  if (R.cfg(src).noOut) return ko(8456, 'réplication sortante désactivée sur ' + src.name);
  return { ok: true, code: 0, via: l.via };
};

/* ------------------------------------------------------------------ réplication d'un sens : dst tire les changements de src */
R.pull = function (W, dst, src) {
  if (!R.isUp(dst) || R.cfg(dst).conns.indexOf(src.name) < 0) return { ok: false, code: null, n: 0 };
  const st = R.st(dst, src.id); st.lastTry = W.clock.elapsed;
  const k = R.check(W, dst, src); st.code = k.code; if (!k.ok) return { ok: false, code: k.code, why: k.why, n: 0 };
  const cur = R.flat(src), base = st.base || {}, rev = R.st(src, dst.id); const dns = !!(src.win.dns && dst.win.dns);
  const ch = Object.keys(cur).filter(x => cur[x] !== base[x]).concat(Object.keys(base).filter(x => cur[x] === undefined)).filter(x => dns || (x[0] !== 'z' && x[0] !== 'r'));
  ch.sort((a, b) => ORDER[a[0]] - ORDER[b[0]]);
  const mine = R.flat(dst); let n = 0;
  for (const key of ch) {
    if (mine[key] === cur[key]) { if (rev.base) { if (cur[key] === undefined) delete rev.base[key]; else rev.base[key] = cur[key]; } continue; }
    const o = applyKey(dst, key, cur[key]); if (o && st.base) o._via = src.id; n++;
    if (rev.base) { if (cur[key] === undefined) delete rev.base[key]; else rev.base[key] = cur[key]; }
  }
  st.base = cur; st.lastOk = W.clock.elapsed;
  return { ok: true, code: 0, n };
};
/* KCC : crée les objets de connexion manquants (deux contrôleurs d'un même site répliquent toujours directement l'un avec l'autre) */
R.kcc = function (W, dev) {
  const c = R.cfg(dev); let n = 0;
  R.peers(W, dev).forEach(p => { if (c.conns.indexOf(p.name) < 0) { c.conns.push(p.name); n++; } });
  dev._rt.kccAt = W.clock.elapsed; return n;
};
/* toutes les liaisons, dans les deux sens, deux passes (un changement peut traverser) */
R.syncAll = function (W, domain) { const all = AD.dcs(W, domain); let n = 0; for (let k = 0; k < 2; k++) for (const dst of all) for (const src of all) if (src !== dst && R.isUp(src)) n += R.pull(W, dst, src).n; return n; };
R.multi = W => { const seen = {}; const out = []; AD.allDcs(W).forEach(d => { const k = lc(d.win.ad.domain); (seen[k] = seen[k] || []).push(d); }); Object.keys(seen).forEach(k => { if (seen[k].length > 1) out.push(seen[k]); }); return out; };
R.tick = function (W) {
  for (const all of R.multi(W)) for (const dst of all) {
    if (!R.isUp(dst)) continue; const now = W.clock.elapsed;
    if (dst._rt.kccAt === undefined) dst._rt.kccAt = now; if (now - dst._rt.kccAt >= R.KCC_SEC) R.kcc(W, dst);
    for (const src of all) { if (src === dst || R.cfg(dst).conns.indexOf(src.name) < 0) continue; const st = R.st(dst, src.id); if (st.lastTry === undefined || now - st.lastTry >= R.LINK_SEC) R.pull(W, dst, src); }
  }
};
const tick0 = AD.tick; AD.tick = W => { tick0(W); R.tick(W); };
/* état d'une liaison pour l'affichage : null si l'objet de connexion n'existe pas (repadmin ne la montre pas) */
R.link = function (W, dst, src) {
  if (R.cfg(dst).conns.indexOf(src.name) < 0) return null; const st = R.st(dst, src.id);
  const k = R.isUp(src) ? R.check(W, dst, src) : { ok: false, code: 1722, why: src.name + ' est arrêté' };
  return { dst, src, ok: k.ok, code: k.code, why: k.why, age: st.lastOk === null ? null : Math.max(0, W.clock.elapsed - st.lastOk) };
};

/* ------------------------------------------------------------------ émulateur PDC */
/* dc (secondaire) joint-il l'émulateur PDC ? Même chemin que la réplication, sans les options de réplication */
R.pdcOf = function (W, dc) {
  const all = AD.dcs(W, dc.win.ad.domain); if (all.length < 2 || AD.isPdc(dc)) return null;
  const pdc = all.find(x => AD.isPdc(x)); if (!pdc || !R.isUp(pdc)) return null;
  const l = R.locate(W, dc, pdc); if (!l.ok) return null; const c = N.connect(W, dc.id, l.ip, 'tcp', 135);
  return c.state === 'open' && c.dstDev === pdc.id ? pdc : null;
};
AD.askPdc = function (W, dc, sam, pwd) { const pdc = R.pdcOf(W, dc); if (!pdc) return null; const u = AD.userOf(pdc.win.ad, sam); return { ok: !!u && u.enabled !== false && !u.locked && u.pwd === pwd, u }; };
AD.lockOnPdc = function (W, dc, u, from) { const pdc = R.pdcOf(W, dc); const v = pdc && AD.userOf(pdc.win.ad, u.sam); if (!v || v.locked) return; v.locked = true; v.lockedAt = u.lockedAt; AD.evSec(W, pdc.id, 4740, 'Succès de l’audit', 'Un compte d’utilisateur a été verrouillé.\n\nCompte verrouillé : ' + u.sam + '\nNom de l’ordinateur appelant : ' + from); };
AD.pwdToPdc = function (W, dc, u) { const pdc = R.pdcOf(W, dc); const v = pdc && AD.userOf(pdc.win.ad, u.sam); if (!v) return; ['pwd', 'pwdSetDays', 'mustChange'].forEach(k => { v[k] = u[k]; }); v._bad = 0; };

/* ------------------------------------------------------------------ promotion d'un serveur membre en contrôleur supplémentaire */
/* opts : { dns } ; src : contrôleur qui sert de partenaire. Juste après la promotion, seul le NOUVEAU contrôleur a son objet de connexion :
   l'autre sens attend que le KCC du partenaire passe (incident vécu en TP, réglé par repadmin /kcc). */
R.promote = function (W, devId, src, opts) {
  opts = opts || {}; const d = W.d(devId); const S0 = src.win.ad; const root = 'DC=' + S0.domain.split('.').join(',DC='); const on = { state: 'running', start: 'auto' };
  /* le compte d'ordinateur devient celui d'un contrôleur ; le partenaire inscrit le nouveau contrôleur dans l'annuaire */
  let c = AD.compOf(S0, d.name); if (!c) { c = { name: d.name, enabled: true }; S0.computers.push(c); } c.ou = 'OU=Domain Controllers,' + root; c.dc = true;
  if (S0.dcs && S0.dcs.indexOf(d.name) < 0) S0.dcs.push(d.name);
  d.win.ad = JSON.parse(JSON.stringify(S0, (k, v) => (k[0] === '_' ? undefined : v))); d.win.localUsers = [];
  ['NTDS', 'Kdc', 'Netlogon'].forEach(k => { d.win.svc[k] = Object.assign({}, on); });
  const roles = ['ad'];
  if (opts.dns !== false) {
    roles.push('dns'); d.win.svc.DNS = Object.assign({}, on);
    d.win.dns = { recursion: true, forwarders: U.clone((src.win.dns && src.win.dns.forwarders) || []), listen: [], condForwarders: U.clone((src.win.dns && src.win.dns.condForwarders) || []), zones: U.clone(intZones(src)), scavenging: false, cacheMaxTtl: 86400 };
  }
  const have = d.win.fw.rules.map(r => r.id); SIM.WB.winFwRules(roles).forEach(r => { if (have.indexOf(r.id) < 0) d.win.fw.rules.push(r); });
  d.win.shares = (d.win.shares || []).filter(s => !/^(SYSVOL|NETLOGON)$/i.test(s.name)).concat(U.clone((src.win.shares || []).filter(s => /^(SYSVOL|NETLOGON)$/i.test(s.name))));
  R.cfg(src); d.win.repl = { conns: [src.name], noIn: false, noOut: false };
  /* Netlogon et le client DNS inscrivent le nouveau contrôleur dans les zones du partenaire et dans les siennes */
  R.registerDns(W, src, d); if (d.win.dns) R.registerDns(W, d, d);
  const now = W.clock.elapsed; const a = R.st(d, src.id), b = R.st(src, d.id); a.base = R.flat(src); a.lastOk = now; a.lastTry = now; a.code = 0; b.base = R.flat(d); b.lastOk = null; b.code = 0;
  src._rt.kccAt = now; d._rt.kccAt = now;
  W.touch('promote'); return d;
};
/* enregistrements DNS du contrôleur `dc` dans les zones tenues par `srv` */
R.registerDns = function (W, srv, dc) {
  const zones = (srv.win.dns && srv.win.dns.zones) || []; const dom = lc(dc.win.ad.domain); const fq = R.fqdn(dc) + '.'; const ip = (N.l3(W, dc)[0] || {}).ip; if (!ip) return;
  const put = (zn, name, type, data, id) => { const z = zones.find(x => lc(x.name) === zn); if (!z || z.records.some(r => lc(r.name) === lc(name) && r.type === type && lc(r.data) === lc(data))) return; z.records.push({ id: id || name + '|' + type, name, type, data }); };
  const z0 = zones.find(x => lc(x.name) === dom); if (z0) z0.records = z0.records.filter(r => !(lc(r.name) === lc(dc.name) && r.type === 'A' && r.data !== ip));
  put(dom, lc(dc.name), 'A', ip); put(dom, '@', 'A', ip, '@|A|' + ip); if (dc.win.dns) put(dom, '@', 'NS', fq, '@|NS|' + fq);
  const o = ip.split('.'); put(o[2] + '.' + o[1] + '.' + o[0] + '.in-addr.arpa', o[3], 'PTR', fq);
  put('_msdcs.' + dom, '_ldap._tcp.dc', 'SRV', '0 100 389 ' + fq, '_ldap._tcp.dc|SRV|' + fq); put('_msdcs.' + dom, '_kerberos._tcp.dc', 'SRV', '0 100 88 ' + fq, '_kerberos._tcp.dc|SRV|' + fq);
};

/* ------------------------------------------------------------------ audit de la gestion des comptes : écrit sur le SEUL contrôleur qui a traité l'opération */
U.av('evt-sec-4724', '4724 : première phrase relevée sur un Windows Server 2022 français (compte rendu de TP) ; disposition des champs réduite à l’essentiel.');
U.av('evt-sec-accounts', 'Événements 4720 (créé), 4722 (activé), 4725 (désactivé) et 4726 (supprimé) : première phrase reconstituée de mémoire en français.');
R.AUDIT = { 4720: 'Un compte d’utilisateur a été créé.', 4722: 'Un compte d’utilisateur a été activé.', 4724: 'Une tentative de réinitialisation de mot de passe d’un compte a été effectuée.', 4725: 'Un compte d’utilisateur a été désactivé.', 4726: 'Un compte d’utilisateur a été supprimé.' };
R.auditMsg = (A, id, who, target) => R.AUDIT[id] + '\n\nSujet :\n   Nom du compte : ' + who + '\n   Domaine du compte : ' + A.netbios + '\n\nCompte cible :\n   Nom du compte : ' + target + '\n   Domaine du compte : ' + A.netbios;
/* chapitre 15 : quand la stratégie d'audit d'un contrôleur est modélisée, c'est elle qui décide de ce qui s'écrit (src/engine/74-audit-wef.js) ; rien à ajouter ici */
R.audit = function (W, dc, id, who, target, ageSec) { if (SIM.audit && SIM.audit.has(dc)) return; W.log(dc.id, 'evt:Sécurité', { id, level: 'Succès de l’audit', source: 'Microsoft-Windows-Security-Auditing', msg: R.auditMsg(dc.win.ad, id, who, target) }, ageSec || 0); };

/* ------------------------------------------------------------------ étapes et sondes */
const S = SIM.steps = SIM.steps || {}, P = SIM.probes = SIM.probes || {};
S['ad.promote'] = (W, s) => { R.promote(W, s.dev, W.d(s.from), s); };
S['ad.kcc'] = (W, s) => { R.kcc(W, W.d(s.dev)); W.touch('kcc'); };
S['ad.sync'] = (W, s) => { R.syncAll(W, s.domain || 'toulouse.local'); W.touch('adsync'); };
/* fin d'une construction : tout est répliqué, et rien de ce qui précède ne compte comme « reçu » par le test croisé */
S['ad.settle'] = (W, s) => { R.syncAll(W, s.domain || 'toulouse.local'); AD.dcs(W, s.domain || 'toulouse.local').forEach(d => Object.keys(COLL).forEach(k => (d.win.ad[k] || []).forEach(o => { delete o._via; }))); W.touch('adsync'); };
/* âge du dernier succès d'une liaison (la panne dure depuis plusieurs heures) */
S['ad.lastok'] = (W, s) => { R.st(W.d(s.dst), s.src).lastOk = W.clock.elapsed - (s.at ? W.ageAt(s.at, s.ago) : s.ago); };
S['ad.audit'] = (W, s) => { R.audit(W, W.d(s.dev), s.id, s.who, s.target, s.at ? W.ageAt(s.at, s.ageSec) : s.ageSec); };
S.observe = (W, s) => { W.observe(s.key, true); };
/* la copie de p.dst reçoit-elle les changements de p.src ? */
P.adrepl = (W, p) => {
  const src = W.dev[p.src], dst = W.dev[p.dst]; if (!src || !dst || !src.win.ad || !dst.win.ad) return { ok: false, why: 'contrôleur absent' };
  const l = R.link(W, dst, src); if (!l) return { ok: false, why: 'aucune connexion entrante de ' + src.name + ' sur ' + dst.name };
  return { ok: l.ok, why: l.ok ? 'réplication ' + src.name + ' vers ' + dst.name + ' correcte' : l.code + ' : ' + l.why };
};
P.isdc = (W, p) => {
  const d = W.dev[p.dev]; if (!d || !d.win.ad) return { ok: false, why: p.dev + ' n’est pas contrôleur de domaine' };
  if (!d.win.dns || !WIN.svcRunning(d, 'DNS')) return { ok: false, why: 'pas de serveur DNS' };
  if (['SYSVOL', 'NETLOGON'].some(n => !(d.win.shares || []).some(s => s.name === n))) return { ok: false, why: 'SYSVOL ou NETLOGON non partagé' };
  return { ok: R.isUp(d), why: 'contrôleur de domaine en service' };
};
/* compte d'annuaire lu sur UN contrôleur : p.enabled attendu */
P.aduser = (W, p) => { const d = W.dev[p.dev]; const u = d && d.win.ad && AD.userOf(d.win.ad, p.user); if (!u) return { ok: false, why: p.user + ' absent de ' + p.dev }; return { ok: p.enabled === undefined || (u.enabled !== false) === p.enabled, why: p.user + (u.enabled === false ? ' désactivé' : ' actif') + ' sur ' + p.dev }; };
P.dnsclient = (W, p) => { const d = W.dev[p.dev]; const l = d ? N.dnsServersOf(W, d) : []; return { ok: js(l) === js(p.servers), why: 'DNS de ' + p.dev + ' : ' + (l.join(', ') || 'aucun') }; };
P.dhcpdns = (W, p) => {
  const sc = W.d(p.dev).win.dhcp.scopes.find(x => x.id === p.scope); if (!sc) return { ok: false, why: 'étendue absente' };
  const o = sc.options && sc.options[6] !== undefined ? sc.options[6] : (W.d(p.dev).win.dhcp.serverOptions || {})[6]; const l = String(o || '').split(/[,\s]+/).filter(Boolean);
  return { ok: p.has.every(x => l.indexOf(x) >= 0) && l.length === p.has.length, why: 'option 006 : ' + l.join(', ') };
};
/* « et si ce serveur tombait ? » : il est coupé le temps du calcul, sans trace ni notification, puis remis */
P.whatif = (W, p) => {
  const d = W.dev[p.down]; if (!d) return { ok: false, why: p.down + ' absent' }; const was = d.phys.on; d.phys.on = false;
  try { const r = SIM.probes[p.test.t](W, p.test); return { ok: p.test.not ? !r.ok : r.ok, why: p.down + ' arrêté : ' + r.why }; } finally { d.phys.on = was; }
};
/* preuve lue par le joueur (journal du bon contrôleur) */
P.seen = (W, p) => ({ ok: W.observedOk(p.key, 0), why: W.observedOk(p.key, 0) ? 'preuve lue' : 'preuve non lue : ' + p.what });
/* le mot de passe utilisé par la sonde d'ouverture de session est celui que connaît l'utilisateur (dernier posé), pas celui d'une copie en retard */
R.seen = function (env, dcDev, o) { if (o && o._via && dcDev) env.obs('replic:' + o._via + '>' + dcDev.id, true); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
