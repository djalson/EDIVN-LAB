/* Cohérence de chaque situation : la fiche propose des soupçons crédibles et jamais défendables, et le ticket ne parle que de ce que l'écran montre.
   Règle d'origine (essai du 23/12) : un ticket citait des dossiers partagés invisibles à l'écran, et trois réponses du questionnaire sur quatre
   n'avaient aucun rapport avec le symptôme.
   Usage : node tests/coherence.js [--part=i/n] (all.js lance les parts en parallèle) */
'use strict';
const SIM = require('./load.js')(); const F = SIM.fault, R = SIM.report, P = SIM.probes, C = SIM.camp;
const U_IP = /^\d+(?:\.\d+){3}$/;
const [part, of] = ((process.argv.find(a => /^--part=/.test(a)) || '--part=0/1').slice(7)).split('/').map(Number);
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗ ' + m); } };
const world = i => { const W = SIM.buildHealthyWorld({ seed: 's' }); const base = W.sem(); F.runSteps(W, i.inject, { inst: i }); return { W, base }; };
const holds = (W, p, i) => { try { const r = P[p.t](W, p, i); return p.not ? !r.ok : !!r.ok; } catch (e) { return null; } };
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

/* une instance par texte différent : deux variantes qui ne changent que l'utilisateur ne sont vues qu'une fois */
const cases = []; SIM.faults.filter(d => d.kind !== 'setup').filter((d, k) => k % of === part).forEach(d => {
  const seen = new Set(); F.variantCombos(d, 24).forEach(c => { const i = F.instantiate(d, 's', c); const k = Object.values(i.vars).map(v => (v || {}).key || '').join('/') || 'seul'; if (seen.has(k)) return; seen.add(k); cases.push({ d, c, i, name: d.id + (k === 'seul' ? '' : ' (' + k + ')') }); });
});

/* ---------------------------------------------------------------- 1. fausses réponses de la fiche */
const twins = {}; const twin = i => { const k = i.id + '|' + JSON.stringify(i.vars); return twins[k] || (twins[k] = world(i).W); };
if (part === 0) {   /* entrées du fichier : tout ce qu'elles citent existe */
  const ids = new Set(SIM.faults.map(f => f.id)); const keysOf = id => { const o = new Set(); const d = SIM.faults.find(f => f.id === id); Object.values(d.vary || {}).forEach(l => l.forEach(v => v && v.key && o.add(v.key))); return o; };
  SIM.DECOYS.forEach(b => { b.ids.forEach(id => ok(ids.has(id), 'fausses réponses : panne inconnue « ' + id + ' »'));
    b.near.forEach(x => { x = x.replace(/!$/, ''); if (x[0] === '#') ok(b.ids.some(id => keysOf(id).has(x.slice(1))), b.ids[0] + ' : variante « ' + x + ' » inconnue'); else { const [id, k] = x.split(':'); ok(ids.has(id) && (!k || keysOf(id).has(k)), b.ids[0] + ' : sosie « ' + x + ' » inconnu'); } });
    if (b.when) { const [v, l] = b.when.split('='); ok(b.ids.every(id => l.split('|').some(k => keysOf(id).has(k))) && /^\w+\.key$/.test(v), b.ids[0] + ' : condition « ' + b.when + ' » sans effet'); } });
  Object.keys(SIM.DECOYS.short).forEach(id => SIM.DECOYS.short[id].forEach(a => ok(ids.has(id) && (!a.key || keysOf(id).has(a.key)), 'version courte : « ' + id + ' ' + a.key + ' » inconnu')));
}
cases.forEach(x => {
  const w = world(x.i).W; const broken = x.i.probes.filter(p => holds(w, p, x.i) === false); const list = R.decoys(x.i, [], 's');
  ['cause', 'solution'].forEach(f => {
    const good = R.text(x.i, f), t = list.map(z => z[f]).filter(z => z && norm(z) !== norm(good)), u = new Set(t.map(norm)); const what = f === 'cause' ? 'causes' : 'corrections';
    ok(u.size >= R.CHOICES - 1, x.name + ' : ' + u.size + ' fausses ' + what + ' préparées, il en faut ' + (R.CHOICES - 1));
    const long = Math.max(0, ...t.map(z => z.length)); ok(good.length <= Math.max(90, long * 1.7), x.name + ' : la bonne ' + (f === 'cause' ? 'cause' : 'correction') + ' se repère à sa longueur (' + good.length + ' contre ' + long + ')');
    [good].concat(t).forEach(z => ok(!/\{\{|undefined|\bnull\b/.test(z), x.name + ' : texte mal formé « ' + z.slice(0, 80) + ' »'));
  });
  list.filter(z => z.inst).forEach(z => {
    /* une sonde d'état (« eq ») dit ce qui est cassé, pas ce que voit la personne : rien à comparer */
    const tw = twin(z.inst); if (broken.every(p => p.t === 'eq')) return; const shared = broken.filter(p => holds(tw, p, x.i) === false);
    ok(!broken.length || shared.length > 0, x.name + ' : « ' + z.from + ' » ne donne pas le symptôme du ticket');
    /* corriger le sosie ne doit pas réparer la panne jouée, sinon la réponse serait défendable. Les variantes d'une même panne partagent leur correction de test : relues à la main (« ! ») */
    if (z.solution && z.from[0] !== '#' && shared.length === broken.length) { let same = false; try { const a = world(x.i); const i = F.instantiate(x.d, 's', x.c); F.runSteps(a.W, z.inst.fix || z.inst.fixes[Object.keys(z.inst.fixes)[0]], { inst: z.inst }); const r = F.evaluate(a.W, i, a.base); same = r.allOk && r.rootsFixed; } catch (e) { /* correction inapplicable ici */ }
      ok(!same, x.name + ' : la correction de « ' + z.from + ' » répare aussi cette panne (réponse défendable)'); }
  });
});
/* ---------------------------------------------------------------- 2. ce que le ticket cite existe, et l'écran montre ce qu'il décrit */
const read = f => require('fs').readFileSync(require('path').join(__dirname, '..', 'src', f), 'utf8');
const favs = new Set((read('ui/70-app-browser.js').match(/browserFavs = [\s\S]*?\n};/)[0].match(/https?:\/\/[^']+/g) || []).map(u => SIM.web.parseUrl(u).host));
/* cités exprès alors qu'ils n'existent pas (ou plus) : le ticket le dit lui-même */
const ABSENT = { 'SRV-FICH': 'faute de frappe volontaire (LLMNR)', 'PC-TEST-N1': 'poste que la personne n’arrive pas à créer' };
/* messages d'écran : ce que la personne lit entre guillemets doit s'afficher pour de vrai. Les autres guillemets sont des mots de la personne. */
const NET = { 'a refusé la connexion': 'ERR_CONNECTION_REFUSED', 'impossible de se connecter au serveur proxy': 'ERR_PROXY_CONNECTION_FAILED', 'impossible de trouver l’adresse ip du serveur': 'ERR_NAME_NOT_RESOLVED', 'votre connexion n’est pas privée': 'ERR_CERT_', 'le nom du serveur ne correspond pas au certificat': 'ERR_CERT_COMMON_NAME_INVALID', 'erreur de tunnel': 'ERR_TUNNEL_CONNECTION_FAILED' };
const PAGE = ['404 not found', 'not found', '403 forbidden', 'forbidden', 'unauthorized', 'bad request - invalid hostname', 'service unavailable', 'service momentanément indisponible', 'access denied', 'request denied by pfsense proxy', 'unable to determine ip address from host name'];
const USERS = { 'PC-01': 'a.martin', 'PC-02': 'b.durand', 'PC-ADM': 'tssr', 'PC-B1': 'e.garcia' };
const viewers = i => { const f = i.ticket.from || ''; const l = /Martin/.test(f) ? ['PC-01'] : /Durand/.test(f) ? ['PC-02'] : ['PC-01', 'PC-02', 'PC-ADM']; return [...new Set(i.probes.map(p => p.from).filter(Boolean).concat(l, i.ticket.site === 'ramonville' ? ['PC-RV1'] : []))]; };
const urls = t => (t.match(/https?:\/\/[^\s»,)<]+/g) || []).map(u => u.replace(/[.;:]+$/, ''));
const SITES = ['http://intranet.toulouse.local/', 'http://portail.toulouse.local:8080/', 'http://gestion.toulouse.local/', 'http://srv-fic/', 'https://srv-fic.toulouse.local/', 'https://www.wikipedia.org/', 'http://neverssl.com/', 'https://vitrine.formatech.fr/'];
const web = (W, h, u) => { const r = SIM.web.fetch(W, h, u, { dry: true, noCache: true, noTunnelReuse: true }); return [r.errCode || '', r.status || '', r.status ? SIM.web.bodyOf({ status: r.status, page: r.page, error: r.error, serverKind: r.serverKind, location: r.location }) : ''].join(' ').replace(/&#39;|'/g, '’').toLowerCase(); };
const shareOk = (W, h, u) => SIM.ad.shareAccess(W, h, u, 'read', { noCache: true }).ok;
const known = W => { const names = new Set(Object.keys(W.dev)); const people = new Set(), groups = new Set(); Object.keys(W.dev).forEach(id => { const d = W.dev[id]; const ad = d.win && d.win.ad; JSON.stringify(ad || {}, (k, v) => { if (v && typeof v === 'object') Object.keys(v).forEach(x => groups.add(x)); if (typeof v === 'string') groups.add(v); return v; }); JSON.stringify([d.lx && d.lx.users, d.ios && d.ios.users, d.win && d.win.users] || [], (k, v) => { people.add(k); if (typeof v === 'string') people.add(v); return v; }); }); return { names, people, groups }; };
SIM.faults.filter((d, k) => k % of === part).forEach(d => {
  const seen = new Set(); let H = null, K = null;
  F.variantCombos(d, 24).forEach(c => {
    const i = F.instantiate(d, 's', c); const t = i.ticket.subject + ' \n ' + i.ticket.body; if (seen.has(t)) return; seen.add(t);
    if (!H) { H = SIM.buildHealthyWorld({ seed: 's' }); if (i.baseSteps) F.runSteps(H, i.baseSteps, { inst: i }); K = known(H); }
    const W = SIM.buildHealthyWorld({ seed: 's' }); F.runSteps(W, i.inject, { inst: i }); const KW = known(W);
    const who = viewers(i), low = t.toLowerCase().replace(/'/g, '’'); const say = m => d.id + ' : ' + m;
    /* machines, comptes, groupes, GPO */
    (t.match(/\b(?:SRV|PC|SW|R|IMP)-[A-Z0-9]+(?:-[A-Z0-9]+)?\b/g) || []).forEach(x => ok(ABSENT[x] || K.names.has(x) || KW.names.has(x) || KW.groups.has(x), say('la machine ' + x + ' n’existe pas')));
    if (d.kind !== 'setup') (t.match(/\b(?:GG|DL|GPO|PSO)_\w+|\b[a-z]\.[a-z]{3,}\b(?!\.)|\b(?:adm|svc|dep)-[a-z]+/g) || []).forEach(x => ok(KW.groups.has(x) || KW.people.has(x) || K.groups.has(x), say('« ' + x + ' » n’existe pas dans l’annuaire')));
    /* adresses web : le site s'ouvre quand rien n'est cassé, et le navigateur du poste le propose */
    if (d.kind !== 'setup') urls(t).forEach(u => { const h = (SIM.web.parseUrl(u) || {}).host; ok(who.some(m => / 200 /.test(web(H, m, u)) || / 200 /.test(web(W, m, u))), say(u + ' ne s’ouvre ni avant, ni pendant la panne')); ok(favs.has(h) || favs.has(String(h).replace(/\.toulouse\.local$/, '')) || U_IP.test(h) || i.probes.every(p => /^SRV-/.test(p.from || '')), say(u + ' n’est pas dans les favoris du navigateur')); });
    /* partages et lecteurs */
    (t.match(/\\\\[A-Za-z0-9.-]+(?:\\[^\s»,)]+)?/g) || []).map(x => x.replace(/[.;:]+$/, '')).forEach(x => { const [srv, sh] = x.slice(2).split('\\'); if (ABSENT[srv.toUpperCase()]) return; const id = srv.toUpperCase().split('.')[0]; const w = (KW.names.has(id) ? W : H).dev[id]; ok(w && w.win && (!sh || (w.win.shares || []).some(s => s.name.toUpperCase() === sh.toUpperCase())) || K.names.has(id) || /WDS/.test(id), say(x + ' : serveur ou partage inconnu')); });
    if (/lecteur|\b[PRS]:/.test(t)) (t.match(/\b[PRS]:/g) || []).forEach(l => ok(Object.keys(USERS).some(m => H.dev[m] && SIM.emu.win.driveMaps(H.d(m)).some(z => z.letter === l)), say('le lecteur ' + l + ' n’est monté sur aucun poste')));
    (t.match(/\b(?:dossier|partage) (?:partagé )?(?:« )?(Compta|RH|Commun|Factures)\b/g) || []).forEach(x => { const s = x.split(' ').pop(); ok(Object.keys(USERS).some(m => shareOk(H, m, '\\\\SRV-FIC\\' + (s === 'Factures' ? 'Compta\\Factures' : s))), say('le dossier ' + s + ' ne s’ouvre sur aucun poste')); });
    /* messages lus à l'écran */
    if (d.kind === 'setup') return; const said = urls(t).concat(i.probes.map(p => p.url).filter(Boolean)); const list = said.length ? said : SITES; let txt = null; const shown = () => txt === null ? (txt = who.map(m => list.map(u => web(W, m, u)).join('\n')).join('\n')) : txt;
    (low.match(/« [^»]+ »/g) || []).map(x => x.slice(2, -2)).concat(/erreur de tunnel/.test(low) ? ['erreur de tunnel'] : []).forEach(q => { const k = Object.keys(NET).find(z => q.endsWith(z)); const w = k ? NET[k].toLowerCase() : PAGE.includes(q) ? q : null; if (w) ok(shown().includes(w), say('la personne lit « ' + q + ' », le navigateur ne l’affiche pas')); });
    (t.match(/(?:erreur |« |\()(40[0-4]|50[0-3])\b/g) || []).forEach(x => { const code = x.slice(-3); ok(new RegExp('(^|\\n)\\s*' + code + ' ').test(shown()), say('la personne voit une erreur ' + code + ', le navigateur ne l’affiche pas')); });
    (t.match(/PXE-E\d+/g) || []).forEach(x => ok(SIM.wds.pxe(W, 'PC-NEUF').code === x, say('la personne lit ' + x + ', PC-NEUF ne l’affiche pas')));
  });
});
console.log(cases.length + ' situations, ' + n + ' contrôles, ' + bad + ' échec' + (bad > 1 ? 's' : ''));
process.exit(bad ? 1 : 0);
