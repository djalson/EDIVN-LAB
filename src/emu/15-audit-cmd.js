/* ============================================================================
   Commandes du chapitre 15 (audit et centralisation des journaux) : auditpol, wevtutil, wecutil, winrm, et
   « net localgroup » sur le groupe intégré Lecteurs des journaux d'événements du contrôleur.
   - « net user » et « net localgroup » sur un contrôleur agissent sur l'annuaire (il n'a pas de comptes locaux).
   - En lecture, elles répondent partout. En écriture, seulement là où le chapitre modélise l'audit ou la collecte.
   - Toute option non modélisée répond « non gérée » : jamais de sortie inventée.
   Moteur : src/engine/74-audit-wef.js. Sorties reconstituées : docs/A-VERIFIER.md (clés audit-*).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, AD = SIM.ad, WIN = SIM.win, AU = SIM.audit, E = SIM.emu; const L = E.L, W_ = E.win, C = W_.cmds;
const lc = s => String(s == null ? '' : s).toLowerCase(); const unq = v => String(v == null ? '' : v).replace(/^"(.*)"$/, '$1');
const notFound = name => ({ out: [L('\'' + name + '\' n’est pas reconnu en tant que commande interne', 'e'), L('ou externe, un programme exécutable ou un fichier de commandes.', 'e'), L('')], ok: false });
const unsup = what => ({ out: [L(U.av('win-unsupported-cmd', 'Commande réelle non gérée par le simulateur : ' + what + '. Utilise le bouton « Aide-mémoire » de la fenêtre pour la liste des commandes disponibles.'), 'w'), L('')], ok: false });
const outside = what => ({ out: [L(U.av('audit-hors-chapitre', 'Le simulateur ne modélise « ' + what + ' » que dans les missions du chapitre « Voir et prouver » (audit et journaux).'), 'w'), L('')], ok: false });
const fail = (o, lines) => { lines.forEach(l => o.e(l)); return { ok: false }; };

/* auteur des changements d'annuaire : le compte de la console (celui de runas le cas échéant) */
const exec0 = E.Session.prototype.exec;
E.Session.prototype.exec = function (line) { const prev = this.W._actor; const who = (this.runas && this.runas.user) || this.user; if (this.d && this.d.win && who) this.W._actor = who; try { return exec0.call(this, line); } finally { this.W._actor = prev; } };

/* ------------------------------------------------------------------ auditpol */
const PAD = 42;                      /* colonne « Paramètre », relevée sur capture */
const cell = (n, v) => { const t = '  ' + n; return t + (t.length < PAD ? ' '.repeat(PAD - t.length) : '') + v; };
U.av('audit-auditpol-msg', 'auditpol : message de réussite « La commande s’est correctement exécutée. », erreurs 0x00000522 et 0x00000057 et leur texte français reconstitués (l’en-tête et la mise en colonnes de /get viennent d’une capture).');
const need522 = o => fail(o, ['L’erreur 0x00000522 s’est produite :', 'Le client ne dispose pas d’un privilège nécessaire.', '']);
const bad57 = o => fail(o, ['L’erreur 0x00000057 s’est produite :', 'Paramètre incorrect.', '']);
const policyOf = d => { if (AU.has(d)) return AU.effective(d); const e = {}; const dc = !!d.win.ad; AU.SUBS.forEach(s => { e[s.key] = !dc && ['cptordi', 'grpsecu', 'dsacces', 'kerbticket', 'kerbauth', 'validation'].indexOf(s.key) >= 0 ? '' : s.def; }); return e; };
const optVal = (args, name) => { const x = args.find(y => new RegExp('^/' + name + ':', 'i').test(y)); return x === undefined ? undefined : unq(x.slice(name.length + 2)); };
C.auditpol = (s, a, o, r) => {
  const d = s.d; if (!d.win) return notFound('auditpol'); const verb = lc(a[0]);
  if (!verb || verb === '/?') { ['Syntaxe : AuditPol commande [<sous-commande><options>]', '', '  /get    Affiche la stratégie d’audit actuelle.', '  /set    Définit la stratégie d’audit.', '', 'Exemples :', '  auditpol /get /category:*', '  auditpol /set /subcategory:"Gestion des groupes de sécurité" /success:enable /failure:enable', ''].forEach(l => o.l(l)); return { ok: true }; }
  if (['/list', '/backup', '/restore', '/clear', '/remove', '/resourcesacl'].indexOf(verb) >= 0) return unsup('auditpol ' + verb);
  if (verb !== '/get' && verb !== '/set') return bad57(o);
  if (!s.elevated) return need522(o);
  const args = a.slice(1); if (args.some(x => /^\/(user|option|sd|r|include|exclude)\b/i.test(x))) return unsup('auditpol ' + verb + ' ' + args.find(x => /^\/(user|option|sd|r|include|exclude)\b/i.test(x)));
  const cat = optVal(args, 'category'), sub = optVal(args, 'subcategory'); if (cat === undefined && sub === undefined) return bad57(o);
  const names = String(cat !== undefined ? cat : sub).split(',').map(x => AU.norm(unq(x))).filter(Boolean); let picks = [];
  if (cat !== undefined) { if (names[0] === '*') picks = AU.SUBS.slice(); else for (const n of names) { const c = AU.CATS.find(x => AU.norm(x.name) === n); if (!c) return bad57(o); picks = picks.concat(AU.SUBS.filter(x => x.cat === c.key)); } }
  else for (const n of names) { const x = AU.SUBS.find(y => AU.norm(y.name) === n); if (!x) return bad57(o); picks.push(x); }
  if (verb === '/get') {
    const e = policyOf(d); o.l('Stratégie d’audit système'); o.l('Catégorie/Sous-catégorie' + ' '.repeat(PAD - 24) + 'Paramètre');
    AU.CATS.forEach(c => { const mine = picks.filter(x => x.cat === c.key); if (!mine.length) return; o.l(c.name); mine.forEach(x => o.l(cell(x.name, AU.VAL(e[x.key])))); });
    o.blank(); s.env.obs('auditpol:' + d.id, true); return { ok: true };
  }
  if (!AU.has(d)) return outside('auditpol /set');
  const flag = n => { const v = optVal(args, n); return v === undefined ? undefined : lc(v) === 'enable' ? true : lc(v) === 'disable' ? false : null; }; const su = flag('success'), fa = flag('failure');
  if (su === null || fa === null || (su === undefined && fa === undefined)) return bad57(o);
  picks.forEach(x => { const cur = AU.effective(d)[x.key] || ''; const S = su === undefined ? cur.indexOf('S') >= 0 : su, FF = fa === undefined ? cur.indexOf('F') >= 0 : fa; AU.setLocal(s.W, d, x.key, (S ? 'S' : '') + (FF ? 'F' : '')); });
  o.l('La commande s’est correctement exécutée.'); o.blank(); s.changed(null, 'auditpol'); return { ok: true, mutated: true };
};

/* nom du canal affiché par Get-WinEvent (LogName) : jamais traduit, même sur un Windows français */
W_.evtLogName = Object.assign({ 'Système': 'System', 'Sécurité': 'Security', 'DNS-Server': 'DNS Server', GroupPolicy: 'Microsoft-Windows-GroupPolicy/Operational', Forwarding: 'Microsoft-Windows-Forwarding/Operational' }, W_.evtLogName);
/* ------------------------------------------------------------------ wevtutil */
const LOGS = { security: ['Security', 'Sécurité', 'Security.evtx', 'Admin'], system: ['System', 'Système', 'System.evtx', 'Admin'], application: ['Application', 'Application', 'Application.evtx', 'Admin'], forwardedevents: ['ForwardedEvents', 'ForwardedEvents', 'ForwardedEvents.evtx', 'Operational'], 'microsoft-windows-forwarding/operational': ['Microsoft-Windows-Forwarding/Operational', 'Forwarding', 'Microsoft-Windows-Forwarding%4Operational.evtx', 'Operational'] };
const SEC_SDDL = 'O:BAG:SYD:(A;;0xf0005;;;SY)(A;;0x5;;;BA)(A;;0x1;;;S-1-5-32-573)';
U.av('audit-wevtutil', 'wevtutil gl : noms de champs (name, enabled, type, channelAccess, retention, maxSize…) non traduits et descripteur par défaut du journal Security (S-1-5-32-573 = Lecteurs des journaux d’événements) donnés de mémoire ; textes d’erreur reconstitués.');
const noChan = o => fail(o, ['Échec de lecture de la configuration du journal.', 'Le canal spécifié est introuvable.', '']);
const denied = o => fail(o, ['Accès refusé.', '']);
C.wevtutil = (s, a, o) => {
  const d = s.d; const verb = lc(a[0]); const VERBS = { el: 'el', 'enum-logs': 'el', gl: 'gl', 'get-log': 'gl', sl: 'sl', 'set-log': 'sl', cl: 'cl', 'clear-log': 'cl' };
  if (!verb || verb === '/?' || verb === '-?') { ['Utilitaire de ligne de commande des événements Windows.', '', 'Commandes gérées par le simulateur :', '', 'el | enum-logs          Liste les noms des journaux.', 'gl | get-log            Obtient la configuration d’un journal.', 'sl | set-log            Modifie la configuration d’un journal (/ms:<octets>, /ca:<SDDL>).', 'cl | clear-log          Efface un journal.', ''].forEach(l => o.l(l)); return { ok: true }; }
  const v = VERBS[verb]; if (!v) return unsup('wevtutil ' + a[0]);
  if (v === 'el') { Object.keys(LOGS).map(k => LOGS[k][0]).sort().forEach(l => o.l(l)); o.blank(); return { ok: true }; }
  const info = LOGS[lc(unq(a[1]))]; if (!info) return noChan(o); const isSec = info[0] === 'Security';
  if (!s.elevated && (isSec || v !== 'gl')) return denied(o);
  const opts = a.slice(2);
  if (v === 'gl') {
    if (opts.length) return unsup('wevtutil gl ' + opts[0]);
    const kb = isSec && AU.has(d) ? AU.logKB(d) : 20480;
    ['name: ' + info[0], 'enabled: true', 'type: ' + info[3], 'owningPublisher:', 'isolation: ' + (isSec ? 'Custom' : 'Application')].forEach(l => o.l(l));
    if (isSec) o.l('channelAccess: ' + ((AU.has(d) && d.win.audit.ca) || SEC_SDDL));
    ['logging:', '  logFileName: %SystemRoot%\\System32\\Winevt\\Logs\\' + info[2], '  retention: false', '  autoBackup: false', '  maxSize: ' + kb * 1024, 'publishing:', '  fileMax: 1', ''].forEach(l => o.l(l));
    s.env.obs('evtlog:' + d.id + ':' + info[0], true); return { ok: true };
  }
  if (v === 'cl') {
    if (opts.length) return unsup('wevtutil cl ' + opts[0]); const ch = 'evt:' + info[1];
    if (isSec && AU.has(d)) AU.clearLog(s.W, d); else if (d._rt.logs) d._rt.logs[ch] = [];
    s.changed(null, 'wevtutil'); return { ok: true, mutated: true, danger: 'logclear' };
  }
  if (!AU.has(d) || !isSec) return outside('wevtutil sl ' + info[0]);
  const other = opts.find(x => !/^\/(ms|maxsize|ca|channelaccess):/i.test(x)); if (other || !opts.length) return other ? unsup('wevtutil sl ' + other) : fail(o, ['Paramètre incorrect.', '']);
  for (const x of opts) {
    const val = unq(x.slice(x.indexOf(':') + 1));
    if (/^\/m/i.test(x)) { if (!/^\d+$/.test(val) || +val < 1048576) return fail(o, ['Échec de l’enregistrement de la configuration du journal Security.', 'Paramètre incorrect.', '']); d.win.audit.logKB = Math.floor(+val / 1024); d._rt.logKB = d.win.audit.logKB; }
    else { if (!/^O:\S*D:(\(\w*;\w*;\w*;;;[\w-]+\))+$/i.test(val)) return fail(o, ['Échec de l’enregistrement de la configuration du journal Security.', 'Le descripteur de sécurité n’est pas valide.', '']); d.win.audit.ca = val; if (d._rt.wef) d._rt.wef.next = 0; }
  }
  s.changed(null, 'wevtutil'); return { ok: true, mutated: true };
};

/* Get-WinEvent -ListLog : mode, taille maximale en octets, nombre d'événements */
U.av('audit-listlog', 'Get-WinEvent -ListLog : colonnes LogMode, MaximumSizeInBytes, RecordCount, LogName ; la taille des journaux autres que Security est la valeur par défaut (20 971 520 octets).');
AU.listLog = function (ctx, P, T) {
  const d = ctx.d; if (P.computername && lc(P.computername) !== lc(d.name)) return { raw: T.psNotHandled('Get-WinEvent -ListLog sur un autre ordinateur').map(x => x.t), objs: [] };
  const objs = []; AU.sync(ctx.W);
  for (const n of T.listOf(P.listlog).map(String)) {
    if (n.indexOf('*') >= 0) return { raw: T.psNotHandled('Get-WinEvent -ListLog ' + n + ' (avec un joker)').map(x => x.t), objs: [] };
    const k = lc(n) === 'sécurité' || lc(n) === 'système' ? null : lc(n); const info = LOGS[k];
    if (!info || !T.CHAN[k]) return { err: T.psError(ctx.name, 'Aucun journal d’événements n’a été trouvé pour « ' + n + ' ».', 'ObjectNotFound: (' + n + ':String) [Get-WinEvent], Exception', 'NoMatchingLogsFound,Microsoft.PowerShell.Commands.GetWinEventCommand', ctx.text) };
    if (k === 'security' && !ctx.s.elevated) return { err: T.psError(ctx.name, 'Tentative d’accès au journal « Security » non autorisée.', 'NotSpecified: (:) [Get-WinEvent], UnauthorizedAccessException', 'System.UnauthorizedAccessException,Microsoft.PowerShell.Commands.GetWinEventCommand', ctx.text) };
    objs.push({ __t: 'evtchan', LogMode: 'Circular', MaximumSizeInBytes: (k === 'security' && AU.has(d) ? AU.logKB(d) : 20480) * 1024, RecordCount: ctx.W.logs(d.id, 'evt:' + T.CHAN[k]).length, LogName: info[0] }); ctx.s.env.obs('evtlog:' + d.id + ':' + info[0], true);
  }
  return { objs };
};

/* ------------------------------------------------------------------ wecutil */
const MODES = { normal: 'Normal', minlatency: 'MinLatency', minbandwidth: 'MinBandwidth', custom: 'Custom' };
/* identifiants d'événements d'une requête XPath : « EventID=4720 », plage « (EventID >= 4727 and EventID <= 4730) », ou « * » (liste vide =
   aucune restriction). null = la requête contient autre chose que des ID : elle n'est pas modélisée, on le dit au lieu de l'ignorer. */
AU.parseIds = q => {
  const ids = []; const add = n => { if (ids.indexOf(n) < 0) ids.push(n); return ' '; }; let big = false;
  const x = String(q || '').replace(/<!--[\s\S]*?-->/g, ''); const sel = (x.match(/<Select\b[^>]*>[\s\S]*?<\/Select>/gi) || [x]).map(t => t.replace(/<\/?Select\b[^>]*>/gi, ' ')).join(' or ');
  const rest = sel.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/EventID\s*>=\s*(\d+)\s+and\s+EventID\s*<=\s*(\d+)/gi, (m, a, b) => { if (b - a > 500) big = true; else for (let k = +a; k <= +b; k++) add(k); return ' '; }).replace(/EventID\s*=\s*(\d+)/gi, (m, n) => add(+n)).replace(/\bSystem\b|\bor\b|[*[\]()\s]/gi, '');
  return big || rest || /<Suppress\b/i.test(x) ? null : ids;
};
AU.queryOf = s => '<QueryList><Query Id="0"><Select Path="Security">*' + (s.ids && s.ids.length ? '[System[(' + s.ids.map(i => 'EventID=' + i).join(' or ') + ')]]' : '') + '</Select></Query></QueryList>';
/* SDDL des ordinateurs autorisés : DC = ordinateurs du domaine, DD = contrôleurs de domaine (alias Microsoft), NS = service réseau */
AU.sddlOf = s => { const has = n => (s.sources || []).some(x => AU.norm(x) === AU.norm(n)); const a = []; if (has(AU.G_COMP)) a.push('(A;;GA;;;DC)'); if (has(AU.G_DC)) a.push('(A;;GA;;;DD)'); (s.sources || []).forEach(x => { if (AU.norm(x) !== AU.norm(AU.G_COMP) && AU.norm(x) !== AU.norm(AU.G_DC)) a.push('(A;;GA;;;S-1-5-21-' + [0, 1, 2].map(k => parseInt(U.hash8('toulouse.local' + k), 16) % 2000000000 + 1000000000).join('-') + '-' + (1100 + parseInt(U.hash8(lc(x)).slice(0, 3), 16) % 6000) + ')'); }); return 'O:NSG:NSD:' + a.join('') + '(A;;GA;;;NS)'; };
AU.parseXml = function (x) {
  const tag = n => { const m = new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i').exec(x); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : undefined; };
  if (!/<Subscription\b/i.test(x) || !/<\/Subscription>/i.test(x)) return { err: 'xml' }; const id = tag('SubscriptionId'); if (!id) return { err: 'xml' };
  if (!/^SourceInitiated$/i.test(tag('SubscriptionType') || '')) return { err: 'type' }; const mode = MODES[lc(tag('ConfigurationMode') || 'Normal')]; if (!mode) return { err: 'xml' };
  const q = tag('Query') || ''; if (!/Path\s*=\s*["']Security["']/i.test(q)) return { err: 'query' }; const ids = AU.parseIds(q); if (!ids) return { err: 'xpath' }; const lf = tag('LogFile') || 'ForwardedEvents'; if (!/^ForwardedEvents$/i.test(lf)) return { err: 'log' };
  const sd = tag('AllowedSourceDomainComputers') || ''; const src = []; if (/;;;DC\)/i.test(sd)) src.push(AU.G_COMP); if (/;;;DD\)/i.test(sd)) src.push(AU.G_DC); if (/;;;S-1-5-21/i.test(sd)) return { err: 'sid' };
  return { sub: { id, desc: tag('Description') || '', enabled: !/^false$/i.test(tag('Enabled') || 'true'), mode, ids, sources: src, existing: /^true$/i.test(tag('ReadExistingEvents') || 'false') } };
};
U.av('audit-wecutil', 'wecutil : seule la réponse de qc vient d’une capture ; gs et gr affichent les champs documentés par Microsoft (SubscriptionId, ConfigurationMode, RunTimeStatus, LastError, LastHeartbeatTime…) dans une mise en page reconstituée ; messages d’erreur reconstitués.');
SIM.AVREG['audit-wecutil-sid'] = 'wecutil gs : le SID d’un ordinateur ajouté par son nom est calculé par le simulateur ; un fichier XML qui autorise un SID précis n’est pas géré (utiliser DC, DD ou la fenêtre Abonnements).';
const noSub = (o, id) => fail(o, ['Échec de l’opération sur l’abonnement ' + id + '.', 'L’abonnement est introuvable.', '']);
const iso = (W, sec) => new Date(W.clock.base + sec * 1000).toISOString().replace('Z', '');
/* « wecutil qc » et l'ouverture du nœud Abonnements font la même chose : Wecsvc en démarrage automatique différé, et démarré */
AU.quickConfig = function (W, d) { d.win.wec = d.win.wec || { subs: [] }; const sv = d.win.svc.Wecsvc; sv.start = 'auto-delayed'; WIN.setSvc(W, d.id, 'Wecsvc', 'running'); };
const readSub = (s, o, file, verb, head) => {
  const f = s.readFile(W_.normPath(s.cwd, unq(file))); if (f.err) return fail(o, ['Échec de l’ouverture du fichier de configuration.', 'Le fichier spécifié est introuvable.', '']);
  const p = AU.parseXml(f.text); if (p.sub) return p;
  const no = { sid: 'AllowedSourceDomainComputers avec un SID précis', type: 'abonnement initialisé par le collecteur', log: 'journal autre que Security vers ForwardedEvents', query: 'journal autre que Security vers ForwardedEvents', xpath: 'requête XPath autre qu’une liste ou une plage d’ID' }[p.err];
  return no ? unsup('wecutil ' + verb + ' (' + no + ')') : fail(o, [head, 'Le fichier de configuration n’est pas valide.', '']);
};
C.wecutil = (s, a, o) => {
  const d = s.d, W = s.W; const verb = lc(a[0]); const V = { es: 'es', 'enum-subscription': 'es', gs: 'gs', 'get-subscription': 'gs', gr: 'gr', 'get-subscriptionruntimestatus': 'gr', ss: 'ss', 'set-subscription': 'ss', cs: 'cs', 'create-subscription': 'cs', ds: 'ds', 'delete-subscription': 'ds', rs: 'rs', 'retry-subscription': 'rs', qc: 'qc', 'quick-config': 'qc' }[verb];
  if (!verb || verb === '/?' || verb === '-?') { ['Utilitaire de collecteur d’événements Windows.', '', 'Commandes :', '', 'es    Liste les abonnements existants.', 'gs    Obtient la configuration d’un abonnement.', 'gr    Obtient l’état d’exécution d’un abonnement.', 'ss    Définit la configuration d’un abonnement (/c:, /e:, /cm:, /q:).', 'cs    Crée un abonnement à partir d’un fichier XML.', 'ds    Supprime un abonnement.', 'rs    Retente un abonnement.', 'qc    Configure le service Collecteur d’événements Windows.', ''].forEach(l => o.l(l)); return { ok: true }; }
  if (!V) return unsup('wecutil ' + a[0]); const col = d.win.wec;
  if (!s.elevated && V !== 'es') return denied(o);
  if (V === 'es') { ((col && col.subs) || []).forEach(x => o.l(x.id)); o.blank(); return { ok: true }; }
  if (!d.win.svc.Wecsvc) return outside('wecutil ' + a[0]);
  if (V === 'qc') {
    const quiet = a.slice(1).some(x => /^\/q(uiet)?(:true)?$/i.test(x)); const go = out => { AU.quickConfig(W, d); s.env.advance(2); s.env.touch('wecqc'); out.l('Le service Collecteur d’événements Windows a été configuré.'); out.blank(); return { ok: true, mutated: true }; };
    if (quiet) return go(o);
    o.l(U.av('audit-wecutil-qc', 'Le mode de démarrage du service sera changé en Démarrage automatique (début différé). Voulez-vous continuer (O- oui ou N- non) ?'));
    return { ok: true, ask: { prompt: '', cb: x => { const out = new E.Out(); const r = /^\s*[oy]/i.test(x) ? go(out) : { ok: false }; return Object.assign({ out: out.lines }, r); } } };
  }
  if (!WIN.svcRunning(d, 'Wecsvc') || !col) return fail(o, ['Échec de l’opération.', 'Le service Collecteur d’événements Windows n’est pas démarré.', '']);
  if (V === 'cs') {
    if (!a[1]) return fail(o, ['Paramètre incorrect.', '']); if (/^\/(c|cun|cup)/i.test(a[1])) return unsup('wecutil cs ' + a[1].split(':')[0]);
    const p = readSub(s, o, a[1], 'cs', 'Échec de la création de l’abonnement.'); if (!p.sub) return p; if (AU.sub4(d, p.sub.id)) return fail(o, ['Échec de la création de l’abonnement ' + p.sub.id + '.', 'L’abonnement existe déjà.', '']);
    col.subs.push(p.sub); s.changed(null, 'wecsub'); return { ok: true, mutated: true };
  }
  const id = unq(a[1]); const sub = AU.sub4(d, id); if (!id) return fail(o, ['Paramètre incorrect.', '']); if (!sub) return noSub(o, id); const opts = a.slice(2);
  if (V === 'gs') {
    if (opts.length) return unsup('wecutil gs ' + opts[0]);
    ['Subscription Id: ' + sub.id, 'SubscriptionType: SourceInitiated', 'Description: ' + (sub.desc || ''), 'Enabled: ' + (sub.enabled !== false), 'Uri: http://schemas.microsoft.com/wbem/wsman/1/windows/EventLog', 'ConfigurationMode: ' + sub.mode, 'DeliveryMaxLatencyTime: ' + AU.LAT[sub.mode] * 1000,
      'Query: ' + AU.queryOf(sub), 'ReadExistingEvents: ' + !!sub.existing, 'TransportName: HTTP', 'ContentFormat: RenderedText', 'LogFile: ForwardedEvents', 'AllowedSourceDomainComputers: ' + AU.sddlOf(sub), ''].forEach(l => o.l(l)); return { ok: true };
  }
  if (V === 'gr') {
    if (opts.length) return unsup('wecutil gr avec une source'); s.env.touch('wecgr'); const st = AU.status(W, d, sub);
    o.l('Subscription: ' + sub.id); o.l('        RunTimeStatus: ' + st.state); o.l('        LastError: 0'); o.l('        EventSources:');
    st.sources.forEach(x => { o.l('                ' + x.host); o.l('                        RunTimeStatus: ' + x.state); o.l('                        LastError: 0'); if (x.last !== undefined) o.l('                        LastHeartbeatTime: ' + iso(W, x.last)); }); o.blank();
    s.env.obs('wec:' + d.id + ':' + sub.id, st.sources.some(x => x.state === 'Active')); return { ok: true };
  }
  if (V === 'ds') { col.subs = col.subs.filter(x => x !== sub); s.changed(null, 'wecsub'); return { ok: true, mutated: true }; }
  if (V === 'rs') { if (sub.enabled === false) return fail(o, ['Échec de la nouvelle tentative de l’abonnement ' + sub.id + '.', 'L’abonnement est désactivé.', '']); s.env.touch('wecrs'); return { ok: true }; }
  /* ss : /e:, /cm:, /q: */
  if (!opts.length) return fail(o, ['Paramètre incorrect.', '']); const set = {}; const cfg = opts.find(x => /^\/c:/i.test(x));
  if (cfg) { if (opts.length > 1) return unsup('wecutil ss /c avec d’autres options'); const p = readSub(s, o, cfg.slice(3), 'ss', 'Échec de la modification de l’abonnement.'); if (!p.sub) return p; if (lc(p.sub.id) !== lc(sub.id)) return fail(o, ['Échec de la modification de l’abonnement.', 'Le fichier de configuration n’est pas valide.', '']); Object.assign(sub, p.sub); s.changed(null, 'wecsub'); return { ok: true, mutated: true }; }
  for (const x of opts) {
    const m = /^\/(e|cm|q)(?::([\s\S]*))?$/i.exec(x); if (!m) return unsup('wecutil ss ' + x.split(':')[0]); const k = lc(m[1]), v = unq(m[2]);
    if (k === 'e') { if (v && !/^(true|false)$/i.test(v)) return fail(o, ['Paramètre incorrect.', '']); set.enabled = !/^false$/i.test(v); }
    else if (k === 'cm') { if (!MODES[lc(v)]) return fail(o, ['Paramètre incorrect.', '']); if (lc(v) === 'custom') return unsup('wecutil ss /cm:Custom'); set.mode = MODES[lc(v)]; }
    else { if (!/Path\s*=\s*["']?Security/i.test(v)) return unsup('wecutil ss /q: (journal autre que Security)'); set.ids = AU.parseIds(v); if (!set.ids) return unsup('wecutil ss /q: (requête XPath autre qu’une liste ou une plage d’ID)'); }
  }
  Object.assign(sub, set); s.changed(null, 'wecsub'); return { ok: true, mutated: true };
};

/* ------------------------------------------------------------------ winrm */
U.av('audit-winrm', 'winrm quickconfig : les deux lignes « déjà en cours d’exécution » / « déjà configuré » viennent d’une capture ; le cas du service arrêté est reconstitué. winrm enumerate winrm/config/listener : noms de champs non traduits, donnés de mémoire.');
C.winrm = (s, a, o) => {
  const d = s.d, W = s.W; const verb = lc(a[0]); const sv = d.win.svc.WinRM;
  if (!verb || /^[-/]\?$/.test(verb)) { ['Outil en ligne de commande de gestion à distance de Windows', '', 'Commandes gérées par le simulateur :', '', '  winrm quickconfig [-q]                      Configure cet ordinateur pour la gestion à distance.', '  winrm enumerate winrm/config/listener       Affiche les écouteurs.', ''].forEach(l => o.l(l)); return { ok: true }; }
  if (verb === 'quickconfig' || verb === 'qc') {
    if (!sv) return outside('winrm quickconfig'); if (!s.elevated) return denied(o);
    if (a.slice(1).some(x => !/^[-/]q(uiet)?$/i.test(x))) return unsup('winrm quickconfig ' + a[1]);
    if (sv.state === 'running' && !(d.win.winrm && d.win.winrm.listener === false)) { o.l('Le service WinRM est déjà en cours d’exécution sur cet ordinateur.'); o.l('WinRM est déjà configuré pour la gestion à distance sur cet ordinateur.'); o.blank(); return { ok: true }; }
    sv.start = 'auto'; if (d.win.winrm) d.win.winrm.listener = true; WIN.setSvc(W, d.id, 'WinRM', 'running'); s.env.advance(2); s.env.touch('svc'); o.l('WinRM a été mis à jour pour la réception des demandes.'); o.l('Le service WinRM a démarré.'); o.blank(); return { ok: true, mutated: true };
  }
  if ((verb === 'enumerate' || verb === 'enum' || verb === 'e') && lc(a[1]) === 'winrm/config/listener' && a.length === 2) {
    if (!sv) return outside('winrm enumerate'); if (!s.elevated) return denied(o);
    if (sv.state !== 'running') return fail(o, ['WSManFault', '    Message = Le client ne peut pas se connecter à la destination spécifiée dans la demande. Vérifiez que le service s’exécute sur la destination et qu’il accepte les demandes.', '']);
    const ips = SIM.net.l3up(W, d).map(x => x.ip).concat(['127.0.0.1', '::1']);
    ['Listener', '    Address = *', '    Transport = HTTP', '    Port = 5985', '    Hostname', '    Enabled = true', '    URLPrefix = wsman', '    CertificateThumbprint', '    ListeningOn = ' + ips.join(', '), ''].forEach(l => o.l(l)); return { ok: true };
  }
  return unsup('winrm ' + a.slice(0, 2).join(' '));
};

/* ------------------------------------------------------------------ net sur un contrôleur de domaine */
/* Un contrôleur n'a ni comptes ni groupes locaux : « net user » et « net localgroup » y agissent sur l'annuaire, avec ou sans /domain. */
U.av('audit-net-dc', 'net user /add et /delete, net localgroup sur un contrôleur de domaine : messages d’erreur 5, 1332, 1377, 1378 et 2224, commentaire du groupe des lecteurs de journaux reconstitués (la ligne « La commande s’est terminée correctement. » vient d’une capture).');
const net0 = C.net;
const DONE = 'La commande s’est terminée correctement.', DASH = '-------------------------------------------------------------------------------';
const usersOf = (s, args) => { const d = s.d; const lent = !d._rt.session; if (lent) { const u = (s.runas && s.runas.user) || s.user || 'Administrateur'; d._rt.session = { user: u, token: [...AD.token(s.W, d.win.domain, u)] }; } try { return net0.call(C, s, args[0], args[1], args[2]); } finally { if (lent) d._rt.session = null; } };
C.net = C.net1 = function (s, a, o, r) {
  const d = s.d; const A = d.win && d.win.ad; const verb = lc(a[0]); const has = f => a.some(x => lc(x) === f);
  if (verb === 'accounts' && (A || AU.on(s.W))) { const res = net0.call(this, s, A && a.length === 1 ? ['accounts', '/domain'] : a, o, r); if (A || has('/domain')) { const dc = AD.byDomain(s.W, d.win.domain); s.env.obs('netacc:' + d.id, !!dc && AD.passwordPolicy(s.W, dc.win.ad).lockoutThreshold > 0); } return res; }
  if (A && verb === 'group' && !d._rt.session) return usersOf(s, [has('/domain') ? a : a.concat('/domain'), o, r]);
  if (!A || (verb !== 'user' && verb !== 'localgroup')) return net0.apply(this, arguments);
  const args = a.slice(1).filter(x => !/^\//.test(x)).map(unq); const add = has('/add'), del = has('/delete');
  const err = (n, t) => { o.e('L’erreur système ' + n + ' s’est produite.'); o.blank(); o.e(t); o.blank(); return { ok: false }; };
  const done = why => { o.l(DONE); o.blank(); if (!why) return { ok: true }; s.changed(null, why); return { ok: true, mutated: true }; };
  if (verb === 'user') {
    if (!add && !del) return usersOf(s, [has('/domain') ? a : a.concat('/domain'), o, r]);
    if (!s.elevated) return err(5, 'Accès refusé.'); const u = AD.userOf(A, args[0]);
    if (del) { if (!u) return err(2221, 'Le nom d’utilisateur est introuvable.'); if (lc(u.sam) === 'administrateur') return err(1371, 'Impossible d’effectuer cette opération sur des comptes intégrés.'); AU.dropUser(A, u); return done('aduser'); }
    if (u) return err(2224, 'Le compte existe déjà.'); if (!/^[^"/\\[\]:;|=,+*?<>]{1,20}$/.test(args[0] || '')) return err(2202, 'Le nom d’utilisateur ou le nom de groupe spécifié n’est pas valide.');
    const pw = args[1]; if (pw === '*') return unsup('net user * /add (mot de passe demandé à l’écran)'); const pol = AD.passwordPolicy(s.W, A); const cx = pw && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d|[^A-Za-z0-9]/.test(pw);
    if (!pw || pw.length < pol.minPwdLen || (pol.complexity && !cx)) { o.e('Le mot de passe ne répond pas aux exigences de stratégie de mot de passe. Vérifiez la longueur minimale du mot de passe, sa complexité et les exigences d’historique des mots de passe.'); o.blank(); o.e('Vous pouvez obtenir une aide supplémentaire en entrant NET HELPMSG 2245.'); return { ok: false }; }
    A.users.push({ sam: args[0], name: args[0], ou: 'CN=Users,DC=' + A.domain.split('.').join(',DC='), enabled: true, pwd: pw, pwdSetDays: 0 }); return done('aduser');
  }
  const locals = A.groups.filter(x => x.scope === 'DomainLocal');
  if (!args[0]) { o.blank(); o.l('Alias pour \\\\' + d.name.toUpperCase()); o.blank(); o.l(DASH); locals.map(x => x.name).sort((x, y) => x.localeCompare(y, 'fr')).forEach(x => o.l('*' + x)); return done(); }
  const gr = locals.find(x => AU.norm(x.name) === AU.norm(args[0])); if (!gr) return err(1376, 'Le groupe local spécifié n’existe pas.');
  const reader = AU.norm(gr.name) === AU.norm(AU.READERS);
  if (!args[1]) { o.l('Nom de l’alias     ' + gr.name); o.l('Commentaire        ' + (reader ? 'Les membres de ce groupe peuvent lire les journaux d’événements à partir de l’ordinateur local' : '')); o.blank(); o.l('Membres'); o.blank(); o.l(DASH); gr.members.forEach(m => o.l(m)); return done(); }
  if (!s.elevated) return err(5, 'Accès refusé.');
  if (add === del) { o.e('La syntaxe de cette commande est :'); o.blank(); o.e('NET LOCALGROUP'); o.e('[nom_groupe [/COMMENT:"texte"]] [/DOMAIN]'); o.e('              nom_groupe nom [...] {/ADD | /DELETE} [/DOMAIN]'); o.blank(); return { ok: false }; }
  const w = args[1], short = w.split('\\').pop(); const u = AD.userOf(A, short), g2 = A.groups.find(x => AU.norm(x.name) === AU.norm(short)); const who = AU.isNS(w) ? AU.NS : u ? u.sam : g2 ? g2.name : null;
  if (!who) return err(1332, 'Le mappage entre les noms de compte et les ID de sécurité n’a pas été effectué.');
  if (who === AU.NS && !reader) return unsup('net localgroup avec SERVICE RÉSEAU sur un autre groupe');
  const i = gr.members.findIndex(m => (AU.isNS(m) && AU.isNS(who)) || AU.norm(m) === AU.norm(who));
  if (add) { if (i >= 0) return err(1378, 'Le nom de compte spécifié est déjà membre du groupe.'); gr.members.push(who); } else { if (i < 0) return err(1377, 'Le nom de compte spécifié n’est pas membre du groupe.'); gr.members.splice(i, 1); }
  return done('member');
};
AU.dropUser = (A, u) => { A.users = A.users.filter(x => x !== u); A.groups.forEach(x => { x.members = (x.members || []).filter(m => lc(m) !== lc(u.sam)); }); };

/* ------------------------------------------------------------------ lecture des journaux : preuve de réception */
/* des événements ARRIVÉS PAR LE TRANSFERT (live) affichés à l'écran prouvent la chaîne ; ceux du récit de la panne ne prouvent rien */
AU.onRead = function (env, d, list) { if (!AU.on(env.W)) return; const ids = new Set(list.filter(e => e.live || e.__live).map(e => e.__rid !== undefined ? e.__rid : e.rid !== undefined ? e.rid : e.id)); ids.forEach(i => { if (i !== 111) env.obs('fwd:' + d.id + ':' + i, true); }); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
