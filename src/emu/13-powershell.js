/* ============================================================================
   Windows PowerShell — interpréteur d'objets simplifié : cmdlets qui produisent des objets (état réel du monde),
   tubes Where-Object / Select-Object / Sort-Object / ForEach-Object / Format-Table / Format-List,
   variables, hashtables, sous-expressions. Les modules AD / DHCP / DNS / pare-feu ne sont présents que là où le rôle l'est.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, WIN = SIM.win, AD = SIM.ad, WEB = SIM.web;
const E = SIM.emu; const L = E.L, W_ = E.win;
const lc = s => String(s).toLowerCase();

U.av('ps-formats', 'Mise en forme PowerShell (tables, listes, en-têtes de Get-WinEvent, Get-Service, Get-DhcpServerv4Scope, Get-DnsServerResourceRecord…) : colonnes fidèles aux propriétés réelles, largeurs et libellés d’erreur en français reconstitués de mémoire.');
U.av('ps-errors-fr', 'Messages d’erreur PowerShell en français (« n’est pas reconnu en tant que nom d’applet de commande… », « Impossible de trouver un service… », « Ce nom n’existe pas. ») reconstitués de mémoire.');

/* ------------------------------------------------------------------ tokenisation PowerShell */
function psTokens(str) {
  const out = []; let i = 0; const n = str.length;
  while (i < n) {
    while (i < n && /\s/.test(str[i])) i++;
    if (i >= n) break;
    let tok = ''; let depth = 0; let q = null;
    while (i < n) {
      const c = str[i];
      if (q) { tok += c; if (c === q) q = null; i++; continue; }
      if (c === '"' || c === "'") { q = c; tok += c; i++; continue; }
      if (c === '{' || c === '(' || c === '[') { depth++; tok += c; i++; continue; }
      if (c === '}' || c === ')' || c === ']') { depth--; tok += c; i++; continue; }
      if (/\s/.test(c) && depth <= 0) break;
      tok += c; i++;
    }
    out.push(tok);
  }
  return out;
}
function splitTop(str, sep) {
  const out = []; let cur = ''; let depth = 0; let q = null;
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if ('{(['.indexOf(c) >= 0) depth++; if ('})]'.indexOf(c) >= 0) depth--;
    if (c === sep && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur); return out;
}

/* ------------------------------------------------------------------ évaluation de valeurs */
function interp(s, ctx) {
  return s.replace(/\$\(([^)]*)\)|\$env:(\w+)|\$(\w+)((?:\.\w+)*)/g, (m, sub, env, v, props) => {
    if (sub !== undefined) { const r = evalExpr(sub, ctx); return Array.isArray(r) ? r.join(' ') : String(r === undefined || r === null ? '' : r); }
    if (env) { const x = ctx.s.envVar(env); return x === undefined ? '' : x; }
    if (/^(true|false)$/i.test(v) && !props) return /^true$/i.test(v) ? 'True' : 'False';
    let val = v === '_' ? ctx.cur : ctx.vars[v];
    if (props) props.split('.').filter(Boolean).forEach(p => { val = val == null ? undefined : val[p] !== undefined ? val[p] : val[Object.keys(val).find(k => lc(k) === lc(p))]; });
    return val === undefined || val === null ? '' : (Array.isArray(val) ? val.join(' ') : String(val));
  });
}
function evalValue(tok, ctx) {
  tok = tok.trim();
  if (tok === '') return '';
  /* « "a","b" » : liste, à reconnaître avant la chaîne entre guillemets */
  if (/^["']/.test(tok) && tok.indexOf(',') > 0) { const l = splitTop(tok, ','); if (l.length > 1 && l.every(x => /^\s*("[^"]*"|'(?:[^']|'')*'|[^"'\s]+)\s*$/.test(x))) return l.map(x => evalValue(x, ctx)); }
  if (/^'.*'$/s.test(tok)) return tok.slice(1, -1).replace(/''/g, "'");
  if (/^".*"$/s.test(tok)) return interp(tok.slice(1, -1).replace(/`n/g, '\n'), ctx);
  if (/^\$true$/i.test(tok)) return true; if (/^\$false$/i.test(tok)) return false; if (/^\$null$/i.test(tok)) return null;
  if (/^-?\d+(\.\d+)?$/.test(tok)) return +tok;
  if (/^@\{.*\}$/s.test(tok)) { const o = {}; splitTop(tok.slice(2, -1), ';').forEach(kv => { const i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i).trim()] = evalValue(kv.slice(i + 1), ctx); }); return o; }
  if (/^@\(.*\)$/s.test(tok)) return splitTop(tok.slice(2, -1), ',').map(x => evalValue(x, ctx));
  if (/^\{.*\}$/s.test(tok)) return { __block: tok.slice(1, -1) };
  if (/^\(.*\)$/s.test(tok)) { const r = evalExpr(tok.slice(1, -1), ctx); return r; }
  if (tok.indexOf(',') > 0 && !/^[-\$]/.test(tok)) return splitTop(tok, ',').map(x => evalValue(x, ctx));
  const vm = tok.match(/^\$(\w+)((?:\.\w+)*)$/);
  if (vm) { let val = vm[1] === '_' ? ctx.cur : ctx.vars[vm[1]]; if (vm[2]) vm[2].split('.').filter(Boolean).forEach(p => { if (val == null) return; if (Array.isArray(val) && val.length === 1) val = val[0]; val = val[p] !== undefined ? val[p] : val[Object.keys(val).find(k => lc(k) === lc(p))]; }); return val; }
  const em = tok.match(/^\$env:(\w+)$/i); if (em) return ctx.s.envVar(em[1]);
  return tok;
}
/* expression : commande, ou opération de comparaison dans un bloc */
function evalExpr(expr, ctx) {
  expr = expr.trim();
  if (!expr) return null;
  const r = runStatement(expr, ctx, null);
  /* commande entre parenthèses inconnue de l'émulateur : signalée par la commande qui l'emploie (voir subErr) */
  if (!r) { if (ctx.sub) ctx.sub.bad = ctx.sub.bad || psTokens(expr)[0]; return null; }
  if (r.objs !== undefined) return r.objs.length === 1 ? r.objs[0] : r.objs;
  return null;
}

/* « Commande (Get-Credential) » : la sous-commande n'est pas émulée ; on le dit au lieu d'exécuter la commande avec une valeur vide */
function subErr(nm, text) {
  const cn = lc(nm);
  if (cn === 'get-credential') return [L(U.av('ps-getcredential-sub', 'Get-Credential : applet de commande réelle non gérée par le simulateur. Sans -Credential, la commande utilise le compte de la session ouverte. La commande n’a pas été exécutée.'), 'w'), L('')];
  if (cn === 'read-host' || REAL_PS_UNSUPPORTED[cn] || REAL_UNSUPPORTED[cn] || W_.cmds[cn] || !/^[a-z]+-[a-z]+$/.test(cn)) return [L(U.av('ps-unsupported-sub', 'Expression entre parenthèses non gérée par le simulateur : ' + nm + '. La commande n’a pas été exécutée.'), 'w'), L('')];
  return psError(nm, 'Le terme «' + nm + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + nm + ':String) [], CommandNotFoundException', 'CommandNotFoundException', text);
}

/* condition d'un Where-Object : comparaisons chaînées par -and / -or */
function evalCond(expr, ctx) {
  expr = expr.trim();
  const orParts = expr.split(/\s+-or\s+/i);
  if (orParts.length > 1) return orParts.some(p => evalCond(p, ctx));
  const andParts = expr.split(/\s+-and\s+/i);
  if (andParts.length > 1) return andParts.every(p => evalCond(p, ctx));
  if (/^\(.*\)$/.test(expr)) return evalCond(expr.slice(1, -1), ctx);
  const neg = expr.match(/^(?:-not|!)\s*(.*)$/i); if (neg) return !evalCond(neg[1], ctx);
  const m = expr.match(/^(.+?)\s+-(eq|ne|like|notlike|match|notmatch|gt|lt|ge|le|contains|notcontains|in|ceq|cne)\s+(.+)$/is);
  if (!m) { const v = evalValue(expr, ctx); return !!(Array.isArray(v) ? v.length : v); }
  let a = evalValue(m[1], ctx), b = evalValue(m[3], ctx); const op = m[2].toLowerCase();
  if (Array.isArray(a) && a.length === 1) a = a[0];
  const sa = String(a === null || a === undefined ? '' : a), sb = String(b === null || b === undefined ? '' : b);
  switch (op) {
    case 'eq': case 'ceq': return typeof a === 'number' && typeof b === 'number' ? a === b : lc(sa) === lc(sb);
    case 'ne': case 'cne': return typeof a === 'number' && typeof b === 'number' ? a !== b : lc(sa) !== lc(sb);
    case 'like': return U.globToRe(lc(sb)).test(lc(sa));
    case 'notlike': return !U.globToRe(lc(sb)).test(lc(sa));
    case 'match': try { return new RegExp(sb, 'i').test(sa); } catch (e) { return false; }
    case 'notmatch': try { return !new RegExp(sb, 'i').test(sa); } catch (e) { return false; }
    case 'gt': return +a > +b; case 'lt': return +a < +b; case 'ge': return +a >= +b; case 'le': return +a <= +b;
    case 'contains': return Array.isArray(a) && a.some(x => lc(x) === lc(b));
    case 'notcontains': return !(Array.isArray(a) && a.some(x => lc(x) === lc(b)));
    case 'in': return Array.isArray(b) && b.some(x => lc(x) === lc(a));
  }
  return false;
}

/* ------------------------------------------------------------------ format de sortie */
const TABLES = {
  service: ['Status', 'Name', 'DisplayName'],
  evtchan: ['LogMode', 'MaximumSizeInBytes', 'RecordCount', 'LogName'],
  scope: ['ScopeId', 'SubnetMask', 'Name', 'State', 'StartRange', 'EndRange', 'LeaseDuration'],
  dnsrr: ['HostName', 'RecordType', 'Type', 'Timestamp', 'TimeToLive', 'RecordData'],
  dnszone: ['ZoneName', 'ZoneType', 'IsAutoCreated', 'IsDsIntegrated', 'IsReverseLookupZone', 'IsSigned'],
  adapter: ['Name', 'InterfaceDescription', 'ifIndex', 'Status', 'MacAddress', 'LinkSpeed'],
  dnsclient: ['InterfaceAlias', 'Interface', 'AddressFamily', 'ServerAddresses'],
  share: ['Name', 'ScopeName', 'Path', 'Description'],
  shareacc: ['Name', 'ScopeName', 'AccountName', 'AccessControlType', 'AccessRight'],
  ping: ['Source', 'Destination', 'IPV4Address', 'IPV6Address', 'Bytes', 'Time(ms)'],
  fwprofile: [],
  excl: ['ScopeId', 'StartRange', 'EndRange'],
  lease: ['IPAddress', 'ScopeId', 'ClientId', 'HostName', 'AddressState', 'LeaseExpiryTime'],
  resv: ['IPAddress', 'ScopeId', 'ClientId', 'Name', 'Description'],
  option: ['OptionId', 'Name', 'Type', 'Value'],
  dnsres: ['Name', 'Type', 'TTL', 'Section', 'IPAddress'],
  dnscache: ['Entry', 'RecordName', 'RecordType', 'Status', 'Section', 'TimeToLive', 'DataLength', 'Data'],
  process: ['Handles', 'NPM(K)', 'PM(K)', 'WS(K)', 'CPU(s)', 'Id', 'SI', 'ProcessName'],
  grp: ['SamAccountName', 'ObjectClass', 'Name'],
  adgrp: ['DistinguishedName', 'Name', 'ObjectClass', 'SamAccountName'],
  ou: ['DistinguishedName', 'Name']
};
const RIGHT = { ifIndex: 1, Id: 1, 'Bytes': 1, 'Time(ms)': 1, TTL: 1, Handles: 1, 'NPM(K)': 1, 'PM(K)': 1, 'WS(K)': 1, 'CPU(s)': 1, SI: 1 };
const LISTS = new Set(['wimimage', 'pso', 'addomain', 'adobject', 'netconnprof', 'netipconfig', 'netip', 'aduser', 'adcomputer', 'fwrule', 'fwprof', 'tnc', 'tncp', 'date', 'adgroup', 'gpo', 'dhcpopt', 'cim']);
function fmtVal(v) { if (v === null || v === undefined) return ''; if (v === true) return 'True'; if (v === false) return 'False'; if (Array.isArray(v)) return v.map(x => (x && x.Name !== undefined && typeof x === 'object' ? x.Name : String(x))).join(', '); if (v instanceof Date) return E.frDate(v) + ' ' + E.frTime(v); if (typeof v === 'object') return '{' + Object.keys(v).map(k => k + '=' + v[k]).join(', ') + '}'; return String(v); }
/* une cellule de tableau ne garde que la première ligne d'un texte (« … supprimé.... »), comme Format-Table de Windows PowerShell 5.1 sans -Wrap */
const cell1 = v => { const i = v.indexOf('\n'); return i < 0 ? v : v.slice(0, i).replace(/\r$/, '') + '...'; };
function formatTable(objs, cols, wrap) {
  const rows = objs.map(o => cols.map(c => (wrap ? fmtVal(propOf(o, c)) : cell1(fmtVal(propOf(o, c))))));
  const widths = cols.map((c, i) => Math.max(c.length, ...rows.map(r => r[i].length)));
  const out = [''];
  out.push(cols.map((c, i) => (RIGHT[c] ? E.padL(c, widths[i]) : E.padR(c, widths[i]))).join(' ').replace(/\s+$/, ''));
  out.push(cols.map((c, i) => (RIGHT[c] ? E.padL : E.padR)('-'.repeat(c.length), widths[i])).join(' ').replace(/\s+$/, ''));
  rows.forEach(r => out.push(r.map((v, i) => (RIGHT[cols[i]] ? E.padL(v, widths[i]) : E.padR(v, widths[i]))).join(' ').replace(/\s+$/, '')));
  out.push('');
  return out;
}
function formatList(objs, cols) {
  const out = [];
  objs.forEach(o => {
    const keys = cols || Object.keys(o).filter(k => k[0] !== '_');
    const w = Math.max(...keys.map(k => k.length));
    out.push(''); keys.forEach(k => { const v = fmtVal(propOf(o, k)); const lines = v.split('\n'); out.push(E.padR(k, w) + ' : ' + lines[0]); lines.slice(1).forEach(l => out.push(' '.repeat(w + 3) + l)); });
  });
  out.push(''); return out;
}
function propOf(o, k) { if (o == null) return undefined; if (typeof o !== 'object') return o; if (o[k] !== undefined) return o[k]; const kk = Object.keys(o).find(x => lc(x) === lc(k)); return kk ? o[kk] : undefined; }
function formatDefault(objs) {
  if (!objs.length) return [];
  if (objs.every(o => typeof o !== 'object' || o === null || o instanceof Date)) { const l = objs.map(o => (o instanceof Date ? E.frLong(o) : fmtVal(o))); return objs.every(o => o instanceof Date) ? [''].concat(l, ['']) : l; }
  const t = objs[0].__t;
  if (t === 'event') {
    const out = []; const by = {}; objs.forEach(o => { (by[o.ProviderName] = by[o.ProviderName] || []).push(o); });
    Object.keys(by).forEach(pn => { out.push(''); out.push('   ProviderName: ' + pn); out.push(''); const rows = by[pn].map(o => [E.frDateTime(new Date(o.TimeCreated)), String(o.Id), o.LevelDisplayName, cell1(String(o.Message))]); const w0 = Math.max(11, ...rows.map(r => r[0].length)), w1 = Math.max(2, ...rows.map(r => r[1].length)), w2 = Math.max(16, ...rows.map(r => r[2].length)); out.push(E.padR('TimeCreated', w0) + ' ' + E.padL('Id', w1) + ' ' + E.padR('LevelDisplayName', w2) + ' Message'); out.push('-'.repeat(11).padEnd(w0) + ' ' + '--'.padStart(w1) + ' ' + '----------------'.padEnd(w2) + ' -------'); rows.forEach(r => out.push(E.padR(r[0], w0) + ' ' + E.padL(r[1], w1) + ' ' + E.padR(r[2], w2) + ' ' + r[3])); });
    out.push(''); return out;
  }
  if (t && TABLES[t] && TABLES[t].length) return formatTable(objs, TABLES[t]);
  if (t && LISTS.has(t)) return formatList(objs);
  const keys = Object.keys(objs[0]).filter(k => k[0] !== '_');
  if (keys.length <= 4 && (objs.length > 1 || objs[0].__sel || !t)) return formatTable(objs, keys); /* quatre propriétés au plus : tableau, même pour un seul objet choisi par Select-Object */
  return formatList(objs);
}

/* ------------------------------------------------------------------ erreurs PowerShell */
/* soulignement : le nom seul quand la commande est inconnue (à sa place dans la ligne), l'instruction entière sinon */
function psError(cmd, msg, cat, fq, text) {
  const at = /^CommandNotFound/.test(fq) ? lc(text).indexOf(lc(cmd)) : -1;
  const line = '~'.repeat(Math.max(1, Math.min(at >= 0 ? cmd.length : text.length, 40)));
  return [L(cmd + ' : ' + msg, 'e'), L('Au caractère Ligne:1 : ' + (Math.max(0, at) + 1), 'e'), L('+ ' + text, 'e'), L('+ ' + ' '.repeat(Math.max(0, at)) + line, 'e'), L('    + CategoryInfo          : ' + cat, 'e'), L('    + FullyQualifiedErrorId : ' + fq, 'e'), L('')];
}

/* ------------------------------------------------------------------ définition des cmdlets */
const CMD = {}; const ALIAS = {
  gsv: 'get-service', ls: 'get-childitem', dir: 'get-childitem', gci: 'get-childitem', cat: 'get-content', gc: 'get-content', type: 'get-content', cd: 'set-location', sl: 'set-location', pwd: 'get-location', gl: 'get-location',
  echo: 'write-output', write: 'write-output', cls: 'clear-host', clear: 'clear-host', where: 'where-object', '?': 'where-object', foreach: 'foreach-object', '%': 'foreach-object', select: 'select-object', sort: 'sort-object', ft: 'format-table', fl: 'format-list',
  sls: 'select-string', measure: 'measure-object', gcm: 'get-command', ps: 'get-process', gps: 'get-process', sasv: 'start-service', spsv: 'stop-service', gwmi: 'get-ciminstance', icm: 'invoke-command', iwr: 'invoke-webrequest', curl: 'invoke-webrequest', wget: 'invoke-webrequest',
  gdr: 'get-psdrive', ipconfig: null, ping: null, h: 'get-history', history: 'get-history', man: 'get-help', help: 'get-help', gp: 'get-itemproperty', ni: 'new-item', mkdir: 'new-item', ri: 'remove-item', rm: 'remove-item', del: 'remove-item', cp: 'copy-item', copy: 'copy-item', mv: 'move-item', move: 'move-item', rvpa: 'resolve-path', gm: 'get-member', tnc: 'test-netconnection', ogv: null
};
const GPMC = 'la console « Gestion de stratégie de groupe »', DHCPM = 'la console DHCP', DNSM = 'la console DNS', IISM = 'le « Gestionnaire des services Internet (IIS) »', ADUC = 'la console « Utilisateurs et ordinateurs Active Directory »', NETC = 'les « Connexions réseau » ou avec netsh';
const REAL_UNSUPPORTED = { 'set-gplink': GPMC, 'new-gplink': GPMC, 'remove-gplink': GPMC, 'set-gpinheritance': GPMC, 'set-gppermission': GPMC, 'get-gpo': GPMC, 'new-gpo': GPMC, 'add-dhcpserverindc': DHCPM, 'set-dnsserverresourcerecord': DNSM,
  'start-webapppool': IISM, 'stop-webapppool': IISM, 'add-webconfigurationproperty': IISM, 'set-netipaddress': NETC, 'remove-netipaddress': NETC, 'new-netroute': NETC, 'remove-netroute': NETC, 'test-computersecurechannel': 'la commande « nltest /sc_verify »',
  'clear-adaccountexpiration': ADUC, 'set-adaccountexpiration': ADUC };
/* D-99 : applets dont l'existence sur Windows Server 2019 ET Windows 10 ne fait pas de doute (modules livrés avec PowerShell 5.1 / Windows), non émulées. Les applets liées à un rôle ou à RSAT (Get-ADDomain, Get-Website, Get-WindowsFeature, Install-WindowsFeature, Get-DhcpServerInDC, Get-WebBinding…) n'y sont PAS : leur présence dépend de la machine, laissées « à vérifier ». */
const REAL_PS_UNSUPPORTED = {}; ['get-hotfix', 'get-computerinfo', 'get-netroute', 'get-acl', 'get-volume', 'get-disk', 'get-localuser', 'get-scheduledtask', 'invoke-command', 'enter-pssession', 'get-item', 'get-itemproperty', 'get-netadapterbinding', 'get-nettcpconnection', 'get-printer', 'get-module',
  'get-alias', 'get-member', 'set-executionpolicy', 'get-executionpolicy', 'export-csv', 'import-csv', 'new-item', 'set-content', 'add-content', 'move-item', 'rename-item',
  'start-process', 'stop-computer', 'get-ciminstance', 'get-wmiobject', 'get-netudpendpoint', 'get-counter', 'get-netneighbor', 'get-netadapterstatistics',
  'new-localuser', 'add-localgroupmember', 'get-localgroup', 'get-localgroupmember', 'get-timezone', 'set-timezone', 'get-credential', 'get-partition', 'get-physicaldisk', 'get-pnpdevice',
  'get-variable', 'read-host', 'start-sleep', 'compare-object', 'convertto-json', 'convertto-html', 'get-psdrive', 'get-pssession', 'new-pssession', 'rename-computer', 'add-computer', 'get-random', 'out-gridview', 'new-psdrive', 'out-file',
  'limit-eventlog', 'write-eventlog', 'test-wsman', 'enable-psremoting', 'set-wsmanquickconfig'].forEach(c => { REAL_PS_UNSUPPORTED[c] = 1; });
E.REAL_PS_UNSUPPORTED = REAL_PS_UNSUPPORTED;
/* applets réelles liées à un rôle ou à RSAT, non modélisées : signalées seulement sur une machine qui les aurait (ailleurs « n'est pas reconnu » est la vraie réponse) */
const REAL_PS_ROLE = { 'get-adforest': 'ad', 'get-adreplicationfailure': 'ad', 'remove-adgroup': 'ad', 'set-adgroup': 'ad', 'remove-adorganizationalunit': 'ad', 'set-adcomputer': 'ad', 'get-addefaultdomainpasswordpolicy': 'ad', 'set-gpregistryvalue': 'ad', 'get-gpregistryvalue': 'ad', 'test-adserviceaccount': 'ad',
  'get-gporeport': 'ad', 'get-gpinheritance': 'ad', 'invoke-gpupdate': 'ad', 'get-windowsfeature': 'server', 'install-windowsfeature': 'server', 'uninstall-windowsfeature': 'server',
  'get-dnsserver': 'dns', 'get-dnsserverdiagnostics': 'dns', 'get-dhcpserverindc': 'dhcp', 'get-dhcpserverv4scopestatistics': 'dhcp', 'get-dhcpserverv4statistics': 'dhcp' };
/* modules ActiveDirectory, DnsServer, DhcpServer et ServerManager : le reste des applets qu'un technicien peut essayer devant deux contrôleurs (chapitre 12) */
[['ad', ['get-adreplicationconnection', 'set-adreplicationconnection', 'get-adreplicationsite', 'new-adreplicationsite', 'set-adreplicationsite', 'remove-adreplicationsite', 'get-adreplicationsitelink', 'new-adreplicationsitelink', 'set-adreplicationsitelink', 'get-adreplicationsubnet', 'new-adreplicationsubnet',
  'get-adreplicationuptodatenessvectortable', 'get-adreplicationqueueoperation', 'get-adreplicationattributemetadata', 'sync-adobject', 'move-addirectoryserver', 'move-addirectoryserveroperationmasterrole', 'get-adoptionalfeature', 'enable-adoptionalfeature', 'restore-adobject', 'get-adtrust', 'get-adrootdse',
  'new-adobject', 'remove-adobject', 'rename-adobject', 'set-adaccountcontrol', 'set-adforest', 'set-addefaultdomainpasswordpolicy', 'set-adorganizationalunit', 'get-adaccountauthorizationgroup', 'add-adprincipalgroupmembership', 'remove-adprincipalgroupmembership',
  'get-adserviceaccount', 'new-adserviceaccount', 'set-adserviceaccount', 'remove-adserviceaccount', 'install-adserviceaccount', 'uninstall-adserviceaccount']],
 ['adds', ['install-addsforest', 'install-addsdomain', 'uninstall-addsdomaincontroller', 'add-addsreadonlydomaincontrolleraccount', 'test-addsdomaincontrollerinstallation', 'test-addsdomaincontrolleruninstallation', 'test-addsdomaininstallation', 'test-addsforestinstallation']],
 ['server', ['add-windowsfeature', 'remove-windowsfeature']],
 ['dns', ['test-dnsserver', 'get-dnsserversetting', 'get-dnsserverstatistics', 'get-dnsservercache', 'sync-dnsserverzone', 'restore-dnsserverprimaryzone']],
 ['dhcp', ['get-dhcpserverv4failover', 'add-dhcpserverv4failover', 'backup-dhcpserver', 'restore-dhcpserver', 'export-dhcpserver', 'import-dhcpserver']]].forEach(([role, l]) => l.forEach(c => { REAL_PS_ROLE[c] = role; }));
E.REAL_PS_ROLE = REAL_PS_ROLE;
/* module ADDSDeployment : livré avec le rôle AD DS (installé ou déjà promu) */
const hasAdds = d => !!(d.win && (d.win.ad || (d.win.features && d.win.features['AD-Domain-Services'])));
const roleOk = (d, role) => role === 'laps' ? !!(SIM.laps && SIM.laps.hasClient(d)) : role === 'server' ? W_.isServer(d) : role === 'adds' ? hasAdds(d) : hasRole(d, role) || (role === 'ad' && d.id === 'PC-ADM');
const psNotHandled = typed => [L(U.av('ps-unsupported', 'Applet de commande réelle non gérée par le simulateur : ' + typed + '. Utilise le bouton « Aide-mémoire » de la fenêtre pour la liste des commandes disponibles.'), 'w'), L('')];
/* nom canonique d'une applet réelle non modélisée sur CETTE machine (null sinon) ; les commandes de la table cmd (mkdir, copy, del…) restent prioritaires */
W_.roleOk = (d, role) => roleOk(d, role); W_.realPsKnown = c => !!(REAL_PS_UNSUPPORTED[c] || REAL_PS_ROLE[c] || REAL_UNSUPPORTED[c]);   /* pour le catalogue (18-real-catalog.js) */
const unsupportedHere = (d, typed, cn) => !W_.cmds[typed] && !!cn && (E.REAL_CATALOG.hasPs(d, cn) || !!REAL_PS_UNSUPPORTED[cn] || (!!REAL_PS_ROLE[cn] && roleOk(d, REAL_PS_ROLE[cn])));
/* une applet émulée (ici ou par un fichier de chapitre) sort d'elle-même de la table des « non gérées » */
function def(name, spec, fn) { CMD[name] = { spec: spec || {}, fn }; delete REAL_PS_ROLE[name]; }
/* « a, b » : l'espace autour de la virgule ne coupe pas une liste */
const joinLists = toks => toks.reduce((l, t) => { const p = l[l.length - 1]; if (l.length && ((/,$/.test(p) && !/^-/.test(t)) || (/^,/.test(t) && !/^-/.test(p)))) l[l.length - 1] = p + t; else l.push(t); return l; }, []);
function bind(spec, toks, ctx) {
  if (toks.some(t => /^,|,$/.test(t))) toks = joinLists(toks);
  const P = {}; const pos = []; const vals = (spec.p || []).map(lc), sws = (spec.sw || []).map(lc);
  const all = vals.concat(sws);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (/^-[A-Za-z]/.test(t)) {
      const inl = t.match(/^-([A-Za-z]+):(.+)$/); /* forme -Param:valeur (ex. -Confirm:$false) */
      const nm = lc(inl ? inl[1] : t.slice(1).replace(/:$/, ''));
      let hit = all.filter(x => x === nm); if (!hit.length) hit = all.filter(x => x.indexOf(nm) === 0);
      if (hit.length >= 1) {
        const h = hit[0];
        if (inl) { const v = evalValue(inl[2], ctx); P[h] = sws.indexOf(h) >= 0 ? !(v === false || /^(false|0)$/i.test(String(v))) : v; continue; }
        if (sws.indexOf(h) >= 0) { const nx = toks[i + 1]; if (nx && /^\$(true|false)$/i.test(nx)) { P[h] = /true/i.test(nx); i++; } else P[h] = true; }
        else { const raw = toks[++i]; P[h] = raw === undefined ? undefined : evalValue(raw, ctx); }
        continue;
      }
      P.__unknown = t; continue;
    }
    pos.push(evalValue(t, ctx));
  }
  (spec.pos || []).forEach((nm, k) => { if (P[lc(nm)] === undefined && pos[k] !== undefined) P[lc(nm)] = pos[k]; });
  P.__pos = pos;
  return P;
}
/* Arithmétique entière/décimale de base (+ - * /) sans eval : la CSP du jeu interdit `Function`/`eval`. Retourne null si l'expression est mal formée. */
U.av('ps-divzero', 'Division par zéro en PowerShell : message « Tentative de division par zéro. » reconstitué de mémoire (la vraie sortie ajoute les lignes « Au caractère Ligne:1 : … » et CategoryInfo).');
function arith(src) {
  const t = String(src).replace(/\s+/g, '').match(/\d+(?:\.\d+)?|[-+*\/]/g); if (!t || t.join('') !== String(src).replace(/\s+/g, '')) return null;
  let i = 0;
  const num = () => { let neg = false; while (t[i] === '-' || t[i] === '+') { if (t[i] === '-') neg = !neg; i++; } if (i >= t.length || !/^\d/.test(t[i])) throw new Error('syntaxe'); const v = parseFloat(t[i++]); return neg ? -v : v; };
  const term = () => { let v = num(); while (t[i] === '*' || t[i] === '/') { const op = t[i++]; const r = num(); v = op === '*' ? v * r : v / r; } return v; };
  const expr = () => { let v = term(); while (t[i] === '+' || t[i] === '-') { const op = t[i++]; const r = term(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = expr(); return i === t.length ? v : null; } catch (e) { return null; }
}
function listOf(v) { if (v === undefined || v === null) return []; return Array.isArray(v) ? v : [v]; }
const wild = (pat, v) => U.globToRe(lc(pat)).test(lc(v));

/* le contexte ctx porte : s (shell), W, d, vars, cur, input, text */
const hasRole = (d, role) => role === 'ad' ? !!(d.win && (d.win.ad || d.win.adModule)) : role === 'dhcp' ? !!(d.win && d.win.dhcp) : role === 'dns' ? !!(d.win && d.win.dns) : true;
const notRecognized = (ctx, text) => psError(ctx.name, 'Le terme «' + ctx.name + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + ctx.name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', text || ctx.text);
const needRole = (ctx, role, cmdName, text) => { if (hasRole(ctx.d, role) || (role === 'ad' && ctx.d.id === 'PC-ADM')) return null; return notRecognized(ctx, text); };
const adDev = (ctx) => {
  const d = ctx.d; const want = ctx.P && ctx.P.server !== undefined && ctx.P.server !== null && ctx.P.server !== true ? String(ctx.P.server) : '';
  /* -Server <contrôleur ou domaine> : c'est LA copie de ce contrôleur qui est lue ou modifiée (chapitre 12) */
  if (want && lc(want) !== lc(d.win.domain || '')) {
    const self = d.win.ad && [lc(d.name), lc(W_.fqdn(d)), 'localhost'].indexOf(lc(want)) >= 0; if (self) return { dev: d };
    const r = U.isIP(want) ? { ok: true, ip: want } : N.resolve(ctx.W, d.id, want); if (!r.ok) return null;
    const c = N.connect(ctx.W, d.id, r.ip, 'tcp', 389); const t = c.state === 'open' && ctx.W.dev[c.dstDev]; return t && t.win && t.win.ad ? { dev: t } : null;
  }
  if (d.win.ad) return { dev: d }; const dc = AD.locateDC(ctx.W, d.id, d.win.domain); return dc.ok ? { dev: dc.dev } : null;
};
/* ce contrôleur a reçu l'objet affiché par réplication : c'est la preuve du test croisé */
const adSeen = (ctx, dev, list) => { if (SIM.adRepl) list.forEach(o => SIM.adRepl.seen(ctx.s.env, dev, o)); };
const adWho = (ctx, A) => (ctx.s.runas ? ctx.s.runas.user : ctx.d.win.ad ? 'Administrateur' : W_.sessionUser(ctx.d) || 'Administrateur');
const adAudit = (ctx, dev, id, target) => { if (SIM.adRepl) SIM.adRepl.audit(ctx.W, dev, id, adWho(ctx), target); };
const adErrServer = (ctx) => psError(ctx.name, 'Impossible de trouver un contrôleur de domaine Active Directory Web Services (ADWS) qui exécute le service.', 'ResourceUnavailable: (:) [' + ctx.name + '], ADServerDownException', 'ActiveDirectoryServer:1355,Microsoft.ActiveDirectory.Management.Commands.' + ctx.name.replace('-', '') + 'Command', ctx.text);

/* --- services --- */
function svcObj(d, k) { const s = d.win.svc[k]; return { __t: 'service', Status: s.state === 'running' ? 'Running' : 'Stopped', Name: k, DisplayName: WIN.SVC_DISPLAY[k] || k, StartType: ({ auto: 'Automatic', 'auto-delayed': 'Automatic', manual: 'Manual', disabled: 'Disabled' })[s.start], CanStop: s.state === 'running' }; }
def('get-service', { p: ['name', 'displayname', 'computername'], pos: ['name'], sw: [] }, (ctx, P) => {
  let d = ctx.d; if (P.computername && lc(P.computername) !== lc(d.name) && P.computername !== '.') { const t = W_.svcTarget(ctx.s, '\\\\' + P.computername); if (t.err) return { err: psError(ctx.name, 'Impossible d’ouvrir le gestionnaire de contrôle des services sur l’ordinateur « ' + P.computername + ' ». Ce problème peut se produire car l’ordinateur n’existe pas ou est inaccessible.', 'NotSpecified: (:) [Get-Service], InvalidOperationException', 'System.InvalidOperationException,Microsoft.PowerShell.Commands.GetServiceCommand', ctx.text) }; d = t.dev; }
  let names = listOf(P.name || P.displayname); const keys = Object.keys(d.win.svc);
  if (!names.length) return { objs: keys.map(k => svcObj(d, k)) };
  const out = []; for (const n of names) { const hit = keys.filter(k => wild(n, k) || wild(n, WIN.SVC_DISPLAY[k] || k)); if (!hit.length && !/[*?]/.test(n)) return { err: psError(ctx.name, 'Impossible de trouver un service dont le nom de service est « ' + n + ' ».', 'ObjectNotFound: (' + n + ':String) [Get-Service], ServiceCommandException', 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand', ctx.text) }; hit.forEach(k => { out.push(svcObj(d, k)); ctx.s.env.obs('svc:' + d.id + ':' + k, true); }); }
  return { objs: out };
});
function svcAction(act) {
  return (ctx, P) => {
    const d = ctx.d; const names = listOf(P.name || P.inputobject).concat(ctx.input.map(o => (o && o.Name) || o)).filter(Boolean);
    if (!names.length) return { err: psError(ctx.name, 'Impossible de lier le paramètre «Name» : l’argument est null ou vide.', 'InvalidData: (:) [' + ctx.name + '], ParameterBindingException', 'ParameterArgumentValidationError', ctx.text) };
    const res = { objs: [], mutated: false }; const errs = [];
    for (const n of names) {
      const nm = typeof n === 'object' ? n.Name : n; const k = W_.svcFind(d, nm);
      if (!k) { errs.push(...psError(ctx.name, 'Impossible de trouver un service dont le nom de service est « ' + nm + ' ».', 'ObjectNotFound: (' + nm + ':String) [' + ctx.name + '], ServiceCommandException', 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.' + ctx.name.replace('-', '') + 'Command', ctx.text)); continue; }
      const sv = d.win.svc[k]; const disp = (WIN.SVC_DISPLAY[k] || k) + ' (' + k + ')';
      if (!ctx.s.elevated) { errs.push(...psError(ctx.name, 'Impossible d’ouvrir le service ' + disp + ' sur l’ordinateur « . ».', 'PermissionDenied: (System.ServiceProcess.ServiceController:ServiceController) [' + ctx.name + '], ServiceCommandException', 'CouldNotStartService,Microsoft.PowerShell.Commands.' + ctx.name.replace('-', '') + 'Command', ctx.text)); continue; }
      if (act === 'start' || act === 'restart') {
        if (act === 'restart' && sv.state === 'running') WIN.setSvc(ctx.W, d.id, k, 'stopped');
        if (sv.state !== 'running') {
          if (sv.start === 'disabled') { errs.push(...psError(ctx.name, 'Impossible de démarrer le service ' + disp + ' sur l’ordinateur « . ».', 'OpenError: (System.ServiceProcess.ServiceController:ServiceController) [' + ctx.name + '], ServiceCommandException', 'CouldNotStartService,Microsoft.PowerShell.Commands.' + ctx.name.replace('-', '') + 'Command', ctx.text)); continue; }
          WIN.setSvc(ctx.W, d.id, k, 'running'); ctx.s.env.advance(2);
        }
      } else if (act === 'stop') { if (sv.state === 'running') { WIN.setSvc(ctx.W, d.id, k, 'stopped'); ctx.s.env.advance(2); res.impact = 'svc-stop'; } }
      res.mutated = true; if (P.passthru) res.objs.push(svcObj(d, k));
    }
    if (res.mutated) ctx.s.env.touch('svc');
    res.errLines = errs; return res;
  };
}
def('start-service', { p: ['name', 'displayname', 'inputobject'], pos: ['name'], sw: ['passthru', 'force'] }, svcAction('start'));
def('stop-service', { p: ['name', 'displayname', 'inputobject'], pos: ['name'], sw: ['passthru', 'force'] }, svcAction('stop'));
def('restart-service', { p: ['name', 'displayname', 'inputobject'], pos: ['name'], sw: ['passthru', 'force'] }, svcAction('restart'));
def('set-service', { p: ['name', 'startuptype', 'status', 'displayname'], pos: ['name'], sw: ['passthru'] }, (ctx, P) => {
  const d = ctx.d; const k = W_.svcFind(d, P.name || ''); if (!k) return { err: psError(ctx.name, 'Le service « ' + P.name + ' » est introuvable sur l’ordinateur « . ».', 'ObjectNotFound: (' + P.name + ':String) [Set-Service], ServiceCommandException', 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.SetServiceCommand', ctx.text) };
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Impossible d’ouvrir le service ' + k + ' sur l’ordinateur « . ».', 'PermissionDenied: (:) [Set-Service], ServiceCommandException', 'CouldNotSetService,Microsoft.PowerShell.Commands.SetServiceCommand', ctx.text) };
  const map = { automatic: 'auto', automaticdelayedstart: 'auto-delayed', manual: 'manual', disabled: 'disabled' };
  if (P.startuptype) { const v = map[lc(P.startuptype)]; if (!v) return { err: psError(ctx.name, 'Impossible de lier le paramètre « StartupType ». Impossible de convertir la valeur « ' + P.startuptype + ' ».', 'InvalidArgument: (:) [Set-Service], ParameterBindingException', 'CannotConvertArgumentNoMessage', ctx.text) }; d.win.svc[k].start = v; }
  if (P.status) { WIN.setSvc(ctx.W, d.id, k, /run|start/i.test(P.status) ? 'running' : 'stopped'); }
  ctx.s.env.touch('svc'); return { objs: [], mutated: true };
});
/* --- réseau --- */
def('get-netipconfiguration', { p: ['interfacealias'], pos: ['interfacealias'], sw: ['detailed', 'all'] }, (ctx, P) => {
  const d = ctx.d; const out = [];
  W_.ifaceNames(d).forEach((n, i) => { const c = N.effCfg(d, n); const up = N.linkUp(ctx.W, d, n); if (P.interfacealias && lc(P.interfacealias) !== lc(n)) return; out.push({ __t: 'netipconfig', InterfaceAlias: n, InterfaceIndex: 6 + i, InterfaceDescription: W_.nicDesc, 'NetProfile.Name': (d.win.domain ? d.win.domain : 'Réseau non identifié'), IPv4Address: up && c && c.ip !== '0.0.0.0' ? c.ip : '', IPv6DefaultGateway: '', IPv4DefaultGateway: up && c ? c.gw : '', DNSServer: up && c ? c.dns : [] }); });
  return { objs: out };
});
def('get-netipaddress', { p: ['interfacealias', 'addressfamily', 'ipaddress'], sw: [] }, (ctx, P) => {
  const d = ctx.d; const out = [];
  W_.ifaceNames(d).forEach((n, i) => { const c = N.effCfg(d, n); if (c && c.ip && c.ip !== '0.0.0.0' && N.linkUp(ctx.W, d, n)) out.push({ __t: 'netip', IPAddress: c.ip, InterfaceIndex: 6 + i, InterfaceAlias: n, AddressFamily: 'IPv4', Type: 'Unicast', PrefixLength: U.mask2len(c.mask), PrefixOrigin: c.mode === 'dhcp' ? 'Dhcp' : 'Manual', SuffixOrigin: c.mode === 'dhcp' ? 'Dhcp' : 'Manual', AddressState: 'Preferred' }); });
  return { objs: out.filter(o => !P.interfacealias || lc(o.InterfaceAlias) === lc(P.interfacealias)) };
});
def('get-netadapter', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => ({ objs: W_.ifaceNames(ctx.d).map((n, i) => ({ __t: 'adapter', Name: n, InterfaceDescription: W_.nicDesc, ifIndex: 6 + i, Status: ctx.d.ifaces[n].adminDown ? 'Disabled' : N.linkUp(ctx.W, ctx.d, n) ? 'Up' : 'Disconnected', MacAddress: E.macDash(ctx.d.ifaces[n].mac), LinkSpeed: N.linkUp(ctx.W, ctx.d, n) ? '1 Gbps' : '0 bps' })).filter(o => !P.name || wild(P.name, o.Name)) }));
def('get-dnsclientserveraddress', { p: ['interfacealias', 'addressfamily'], sw: [] }, (ctx, P) => ({ objs: W_.ifaceNames(ctx.d).map((n, i) => { const c = N.effCfg(ctx.d, n); return { __t: 'dnsclient', InterfaceAlias: n, Interface: 6 + i, AddressFamily: 'IPv4', ServerAddresses: c ? c.dns : [] }; }).filter(o => !P.interfacealias || lc(o.InterfaceAlias) === lc(P.interfacealias)) }));
def('set-dnsclientserveraddress', { p: ['interfacealias', 'serveraddresses'], sw: ['resetserveraddresses', 'passthru'] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (MSFT_DNSClientServerAddress:root/StandardCimv2/MSFT_DNSClientServerAddress) [Set-DnsClientServerAddress], CimException', 'Windows System Error 5,Set-DnsClientServerAddress', ctx.text) };
  const nm = W_.ifaceNames(ctx.d).find(n => lc(n) === lc(P.interfacealias || '')); if (!nm) return { err: psError(ctx.name, 'Aucune carte réseau ne correspond au nom « ' + P.interfacealias + ' ».', 'ObjectNotFound: (:) [Set-DnsClientServerAddress], CimJobException', 'CmdletizationQuery_NotFound_InterfaceAlias', ctx.text) };
  const ic = ctx.d.ifaces[nm];
  if (P.resetserveraddresses) { ic.dnsManual = []; if (!ic.dhcp) ic.dns = []; } else if (ic.dhcp) ic.dnsManual = listOf(P.serveraddresses).map(String); else ic.dns = listOf(P.serveraddresses).map(String);
  ctx.s.env.touch('ipv4'); return { objs: [], mutated: true };
});
def('new-netipaddress', { p: ['interfacealias', 'ipaddress', 'prefixlength', 'defaultgateway', 'addressfamily'], sw: [] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [New-NetIPAddress], CimException', 'Windows System Error 5,New-NetIPAddress', ctx.text) };
  const nm = W_.ifaceNames(ctx.d).find(n => lc(n) === lc(P.interfacealias || '')); if (!nm) return { err: psError(ctx.name, 'Aucune carte réseau ne correspond au nom « ' + P.interfacealias + ' ».', 'ObjectNotFound: (:) [New-NetIPAddress], CimJobException', 'CmdletizationQuery_NotFound_InterfaceAlias', ctx.text) };
  const ic = ctx.d.ifaces[nm]; ic.dhcp = false; ic.ip = String(P.ipaddress); ic.mask = U.len2mask(+P.prefixlength || 24); ic.gw = P.defaultgateway ? String(P.defaultgateway) : ''; ctx.s.env.touch('ipv4'); return { objs: [], mutated: true };
});
def('set-netipinterface', { p: ['interfacealias', 'dhcp'], sw: [] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Set-NetIPInterface], CimException', 'Windows System Error 5,Set-NetIPInterface', ctx.text) };
  const nm = W_.ifaceNames(ctx.d).find(n => lc(n) === lc(P.interfacealias || '')); if (!nm) return { err: psError(ctx.name, 'Aucune carte réseau ne correspond au nom « ' + P.interfacealias + ' ».', 'ObjectNotFound: (:) [Set-NetIPInterface], CimJobException', 'CmdletizationQuery_NotFound_InterfaceAlias', ctx.text) };
  const on = /enabled/i.test(P.dhcp); ctx.d.ifaces[nm].dhcp = on; if (on) N.dhcpRenew(ctx.W, ctx.d.id, nm); ctx.s.env.touch('ipv4'); return { objs: [], mutated: true };
});
def('clear-dnsclientcache', {}, ctx => { ctx.d._rt.dnsCache = {}; ctx.s.env.touch('flushdns'); return { objs: [], mutated: true }; });
def('get-dnsclientcache', {}, ctx => { const c = ctx.d._rt.dnsCache || {}; return { objs: Object.keys(c).map(k => ({ __t: 'dnscache', Entry: k, RecordName: k, RecordType: 1, Status: 0, Section: 1, TimeToLive: Math.max(1, SIM.sched.cacheTtl(c[k]) - Math.round(ctx.W.clock.elapsed - c[k].t)), DataLength: 4, Data: c[k].ip })) }; });
def('register-dnsclient', {}, ctx => ({ objs: [] }));
def('test-netconnection', { p: ['computername', 'port', 'informationlevel', 'commonTCPPort'.toLowerCase()], pos: ['computername', 'port'], sw: [] }, (ctx, P) => {
  const d = ctx.d, W = ctx.W; const target = P.computername || 'internetbeacon.msedge.net'; const port = P.port !== undefined ? +P.port : (P.commontcpport ? ({ smb: 445, http: 80, rdp: 3389, winrm: 5985 })[lc(P.commontcpport)] : null);
  const quiet = lc(P.informationlevel || '') === 'quiet';
  let ip = target; const warn = [];
  if (!U.isIP(target)) { const r = N.resolve(W, d.id, target); ctx.s.env.advance(r.ok ? 0 : 3); if (!r.ok) { warn.push('AVERTISSEMENT : Name resolution of ' + target + ' failed'); return { objs: quiet ? [false] : [{ __t: 'tnc', ComputerName: target, RemoteAddress: '', NameResolutionResults: '', PingSucceeded: false }], warn, ok: false }; } ip = r.ip; }
  const l3 = N.l3up(W, d); const rt = N.route(W, d, ip); const ifc = rt ? l3.find(x => x.name === rt.iface) : l3[0];
  if (port) {
    const c = N.connect(W, d.id, ip, 'tcp', port); const okc = c.state === 'open'; ctx.s.env.advance(okc ? 0 : 21);
    if (!okc) warn.push('AVERTISSEMENT : TCP connect to (' + ip + ' : ' + port + ') failed');
    const pg = okc ? null : N.ping(W, d.id, ip); if (pg && !pg.ok) warn.push('AVERTISSEMENT : Ping to ' + ip + ' failed with status: ' + (pg.kind === 'timeout' ? 'TimedOut' : 'DestinationHostUnreachable'));
    ctx.s.env.obs('connect:' + d.id + ':' + ip + ':' + port, okc);
    if (quiet) return { objs: [okc], warn };
    const o = { __t: 'tnc', ComputerName: target, RemoteAddress: ip, RemotePort: port, InterfaceAlias: ifc ? ifc.name : '', SourceAddress: ifc ? ifc.ip : '' };
    /* port fermé : l'applet tente aussi un ping et l'affiche (machine joignable, port filtré ou service absent) */
    if (pg) { o.PingSucceeded = pg.ok; if (pg.ok) o['PingReplyDetails (RTT)'] = E.rttMs(pg.trace, 0) + ' ms'; } o.TcpTestSucceeded = okc;
    return { objs: [o], warn };
  }
  const pg = N.ping(W, d.id, ip); ctx.s.env.obs('ping:' + d.id + ':' + target, pg.ok); ctx.s.env.advance(pg.ok ? 1 : 4);
  if (!pg.ok) warn.push('AVERTISSEMENT : Ping to ' + ip + ' failed with status: ' + (pg.kind === 'timeout' ? 'TimedOut' : 'DestinationHostUnreachable'));
  if (quiet) return { objs: [pg.ok], warn };
  const o = { __t: 'tnc', ComputerName: target, RemoteAddress: ip, InterfaceAlias: ifc ? ifc.name : '', SourceAddress: ifc ? ifc.ip : '', PingSucceeded: pg.ok }; if (pg.ok) o['PingReplyDetails (RTT)'] = E.rttMs(pg.trace, 0) + ' ms';
  return { objs: [o], warn };
});
def('test-connection', { p: ['computername', 'count'], pos: ['computername'], sw: ['quiet'] }, (ctx, P) => {
  const d = ctx.d, W = ctx.W; const tg = P.computername;
  if (tg === undefined || tg === true || tg === '') return { err: psError(ctx.name, 'Impossible de traiter la commande en raison d’un ou de plusieurs paramètres obligatoires manquants : ComputerName.', 'InvalidArgument: (:) [' + ctx.name + '], ParameterBindingException', 'MissingMandatoryParameter,Microsoft.PowerShell.Commands.TestConnectionCommand', ctx.text) };
  let ip = tg; if (!U.isIP(tg)) { const r = N.resolve(W, d.id, tg); if (!r.ok) return { err: psError(ctx.name, 'Test-Connection : Impossible de tester la connexion à l’ordinateur « ' + tg + ' » en raison de l’erreur suivante : Aucune ressource de ce type n’est connue.', 'ResourceUnavailable: (' + tg + ':String) [Test-Connection], PingException', 'TestConnectionException,Microsoft.PowerShell.Commands.TestConnectionCommand', ctx.text) }; ip = r.ip; }
  const n = +(P.count || 4); const out = []; let ok = false;
  for (let i = 0; i < n; i++) { const pg = N.ping(W, d.id, ip); ctx.s.env.advance(1); ctx.s.env.obs('ping:' + d.id + ':' + tg, pg.ok); if (pg.ok) { ok = true; out.push({ __t: 'ping', Source: d.name.toUpperCase(), Destination: tg, IPV4Address: ip, IPV6Address: '', Bytes: 32, 'Time(ms)': E.rttMs(pg.trace, i) }); } else out.push({ __t: 'err' }); }
  const good = out.filter(o => o.__t === 'ping'); if (P.quiet) return { objs: [ok] };
  const errs = out.length - good.length ? psError(ctx.name, 'Test-Connection : Échec de la commande de test (Délai d’attente dépassé) pour l’ordinateur « ' + tg + ' »...', 'ResourceUnavailable: (' + ip + ':String) [Test-Connection], PingException', 'TestConnectionException,Microsoft.PowerShell.Commands.TestConnectionCommand', ctx.text) : [];
  return { objs: good, errLines: errs };
});
def('resolve-dnsname', { p: ['name', 'type', 'server', 'dnsonly'], pos: ['name'], sw: ['dnsonly', 'nohostsfile'] }, (ctx, P) => {
  const d = ctx.d, W = ctx.W; const name = String(P.name || ''); const type = (P.type || (U.isIP(name) ? 'PTR' : 'A')).toUpperCase();
  const servers = P.server ? [P.server] : N.dnsServersOf(W, d);
  if (!servers.length) return { err: psError(ctx.name, name + ' : Aucun serveur DNS n’est configuré', 'ResourceUnavailable: (' + name + ':String) [Resolve-DnsName], Win32Exception', 'DNS_ERROR_RCODE_SERVER_FAILURE,Microsoft.DnsClient.Commands.ResolveDnsName', ctx.text) };
  let qn = name.replace(/\.$/, ''); if (U.isIP(qn)) qn = qn.split('.').reverse().join('.') + '.in-addr.arpa';
  const cands = qn.indexOf('.') < 0 ? N.searchList(W, d).map(sf => qn + '.' + sf).concat([qn]) : [qn];
  let lastErr = null;
  for (const c of cands) {
    for (const sv of servers) {
      const r = N.dnsQuery(W, d.id, sv, c, type);
      if (r.state !== 'ok') { lastErr = 'timeout'; ctx.s.env.advance(2); continue; }
      if (r.rcode === 'NOERROR' && r.answers && r.answers.length) { ctx.s.env.obs('resolve:' + d.id + ':' + name, true); return { objs: r.answers.map(a => ({ __t: 'dnsres', Name: a.name || c, Type: a.type, TTL: a.ttl || 3600, Section: 'Answer', IPAddress: a.type === 'A' ? a.data : undefined, NameHost: a.type === 'PTR' || a.type === 'NS' ? a.data : undefined, NameAdministrator: undefined, Data: a.data })) }; }
      lastErr = r.rcode; if (r.rcode === 'NXDOMAIN') break; if (r.rcode === 'REFUSED' || r.rcode === 'SERVFAIL') continue; break;
    }
  }
  ctx.s.env.obs('resolve:' + d.id + ':' + name, false);
  const msg = lastErr === 'NXDOMAIN' ? 'Ce nom n’existe pas.' : lastErr === 'timeout' ? 'Le délai d’attente de l’opération a expiré.' : lastErr === 'REFUSED' ? 'Opération refusée par le serveur DNS.' : lastErr === 'SERVFAIL' ? 'Échec du serveur DNS.' : 'Aucun enregistrement de ce type n’existe.';
  return { err: psError(ctx.name, name + ' : ' + msg, 'ResourceUnavailable: (' + name + ':String) [Resolve-DnsName], Win32Exception', (lastErr === 'NXDOMAIN' ? 'DNS_ERROR_RCODE_NAME_ERROR' : lastErr === 'timeout' ? 'ERROR_TIMEOUT' : 'DNS_ERROR_RCODE_SERVER_FAILURE') + ',Microsoft.DnsClient.Commands.ResolveDnsName', ctx.text) };
});
def('invoke-webrequest', { p: ['uri', 'method'], pos: ['uri'], sw: ['usebasicparsing', 'skipcertificatecheck'] }, (ctx, P) => {
  const url = String(P.uri || ''); const r = WEB.fetch(ctx.W, ctx.d.id, url, { ignoreTls: !!P.skipcertificatecheck }); ctx.s.env.advance(r.err === 'timeout' ? 21 : 1); ctx.s.env.obs('http:' + ctx.d.id + ':' + url, !!r.ok);
  if (r.err) { const msg = r.err === 'dns' ? 'Le nom distant n’a pas pu être résolu : \'' + (WEB.parseUrl(url) || {}).host + '\'' : r.err === 'refused' ? 'Impossible de se connecter au serveur distant' : r.err === 'timeout' ? 'Délai d’attente de l’opération dépassé.' : r.err === 'tls' ? 'La connexion sous-jacente a été fermée : Impossible d’établir une relation d’approbation pour le canal sécurisé SSL/TLS.' : 'Échec de la requête.'; return { err: psError(ctx.name, msg, 'InvalidOperation: (System.Net.HttpWebRequest:HttpWebRequest) [Invoke-WebRequest], WebException', 'WebCmdletWebResponseException,Microsoft.PowerShell.Commands.InvokeWebRequestCommand', ctx.text) }; }
  if (!r.ok) return { err: psError(ctx.name, 'Le serveur distant a retourné une erreur : (' + r.status + ') ' + (r.error ? r.error.title : '') + '.', 'InvalidOperation: (System.Net.HttpWebRequest:HttpWebRequest) [Invoke-WebRequest], WebException', 'WebCmdletWebResponseException,Microsoft.PowerShell.Commands.InvokeWebRequestCommand', ctx.text) };
  return { objs: [{ __t: 'web', StatusCode: r.status, StatusDescription: 'OK', Content: r.page ? r.page.html : '', RawContentLength: (r.page ? r.page.html : '').length }] };
});
/* --- pare-feu --- */
const ruleObj = (r) => ({ __t: 'fwrule', Name: r.id, DisplayName: r.name, Group: r.group || '', Enabled: r.enabled ? 'True' : 'False', Profile: r.profiles.map(p => ({ domain: 'Domain', private: 'Private', public: 'Public' })[p]).join(', '), Direction: r.dir === 'in' ? 'Inbound' : 'Outbound', Action: r.action === 'allow' ? 'Allow' : 'Block', Protocol: r.proto, LocalPort: r.lport });
def('get-netfirewallrule', { p: ['displayname', 'name', 'enabled', 'direction', 'displaygroup'], pos: ['name'], sw: [] }, (ctx, P) => {
  let rs = ctx.d.win.fw.rules.map(ruleObj);
  if (P.displayname) rs = rs.filter(r => wild(P.displayname, r.DisplayName)); if (P.name) rs = rs.filter(r => wild(P.name, r.Name)); if (P.enabled !== undefined) rs = rs.filter(r => lc(r.Enabled) === lc(String(P.enabled))); if (P.direction) rs = rs.filter(r => lc(r.Direction) === lc(P.direction)); if (P.displaygroup) rs = rs.filter(r => wild(P.displaygroup, r.Group));
  if (!rs.length && (P.displayname || P.name)) return { err: psError(ctx.name, 'Aucune règle de pare-feu ne correspond aux critères spécifiés.', 'ObjectNotFound: (:) [Get-NetFirewallRule], CimJobException', 'CmdletizationQuery_NotFound_Name,Get-NetFirewallRule', ctx.text) };
  return { objs: rs };
});
function fwToggle(on) { return (ctx, P) => {
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'Windows System Error 5,' + ctx.name, ctx.text) };
  let rs = ctx.d.win.fw.rules; const input = ctx.input.map(o => o && o.Name).filter(Boolean);
  if (P.displayname) rs = rs.filter(r => wild(P.displayname, r.name)); else if (P.name) rs = rs.filter(r => wild(P.name, r.id)); else if (P.displaygroup) rs = rs.filter(r => wild(P.displaygroup, r.group || '')); else if (input.length) rs = rs.filter(r => input.indexOf(r.id) >= 0); else rs = [];
  if (!rs.length) return { err: psError(ctx.name, 'Aucune règle de pare-feu ne correspond aux critères spécifiés.', 'ObjectNotFound: (:) [' + ctx.name + '], CimJobException', 'CmdletizationQuery_NotFound_DisplayName,' + ctx.name, ctx.text) };
  rs.forEach(r => { r.enabled = on; }); ctx.s.env.touch('fw'); return { objs: [], mutated: true };
}; }
def('enable-netfirewallrule', { p: ['displayname', 'name', 'displaygroup'], pos: ['name'], sw: [] }, fwToggle(true));
def('disable-netfirewallrule', { p: ['displayname', 'name', 'displaygroup'], pos: ['name'], sw: [] }, fwToggle(false));
/* Set-NetFirewallRule : seul -Enabled True|False est modélisé ; les autres réglages d'une règle le disent */
def('set-netfirewallrule', { p: ['displayname', 'name', 'displaygroup', 'enabled', 'action', 'profile', 'direction', 'protocol', 'localport', 'remoteaddress', 'newdisplayname'], pos: ['name'], sw: [] }, (ctx, P) => {
  const other = ['action', 'profile', 'direction', 'protocol', 'localport', 'remoteaddress', 'newdisplayname'].find(k => P[k] !== undefined); const v = lc(P.enabled);
  if (other || P.enabled === undefined) return { raw: psNotHandled('Set-NetFirewallRule ' + (other ? '-' + other : 'sans -Enabled')).map(x => x.t), objs: [] };
  if (v !== 'true' && v !== 'false') return { err: psError(ctx.name, 'Impossible de traiter la transformation d’argument sur le paramètre « Enabled ». Valeurs possibles : True, False.', 'InvalidData: (:) [Set-NetFirewallRule], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Set-NetFirewallRule', ctx.text) };
  return fwToggle(v === 'true')(ctx, P);
});
/* Get-NetConnectionProfile : profil réseau (catégorie) que Windows a attribué à chaque carte connectée — c'est lui qui décide du profil de pare-feu appliqué. Lecture seule. */
U.av('ps-netconnectionprofile', 'Get-NetConnectionProfile : nom du réseau affiché quand le domaine n’est pas détecté (« Réseau ») et valeurs IPv4Connectivity / IPv6Connectivity reconstitués ; à vérifier par capture.');
def('get-netconnectionprofile', { p: ['interfacealias', 'name'], sw: [] }, (ctx, P) => {
  const d = ctx.d; const out = [];
  W_.ifaceNames(d).forEach((n, i) => { if (!N.linkUp(ctx.W, d, n)) return; const prof = (d.ifaces[n].fwProfile || (d.win.domain ? 'domain' : 'private'));
    const o = { __t: 'netconnprof', Name: prof === 'domain' && d.win.domain ? d.win.domain : 'Réseau', InterfaceAlias: n, InterfaceIndex: 6 + i, NetworkCategory: prof === 'domain' ? 'DomainAuthenticated' : prof === 'private' ? 'Private' : 'Public', IPv4Connectivity: N.effCfg(d, n) && N.effCfg(d, n).gw ? 'Internet' : 'LocalNetwork', IPv6Connectivity: 'NoTraffic' };
    if (!P.interfacealias || String(P.interfacealias).toLowerCase() === n.toLowerCase()) out.push(o); });
  return { objs: out };
});
def('get-netfirewallprofile', { p: ['name'], pos: ['name'], sw: [] }, ctx => ({ objs: ['domain', 'private', 'public'].map(p => ({ __t: 'fwprof', Name: p[0].toUpperCase() + p.slice(1), Enabled: ctx.d.win.fw.profiles[p].enabled ? 'True' : 'False', DefaultInboundAction: ctx.d.win.fw.profiles[p].defIn === 'block' ? 'Block' : 'Allow', DefaultOutboundAction: ctx.d.win.fw.profiles[p].defOut === 'allow' ? 'Allow' : 'Block' })).filter(o => !ctx.P || true) }));
def('set-netfirewallprofile', { p: ['name', 'enabled', 'profile'], pos: ['name'], sw: [] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Set-NetFirewallProfile], CimException', 'Windows System Error 5,Set-NetFirewallProfile', ctx.text) };
  const names = listOf(P.name || P.profile).length ? listOf(P.name || P.profile).map(lc) : ctx.input.map(o => lc(o.Name)); const on = lc(String(P.enabled)) === 'true';
  (names.indexOf('all') >= 0 ? ['domain', 'private', 'public'] : names).forEach(p => { if (ctx.d.win.fw.profiles[p]) ctx.d.win.fw.profiles[p].enabled = on; }); ctx.s.env.touch('fw'); return { objs: [], mutated: true };
});
def('new-netfirewallrule', { p: ['displayname', 'direction', 'protocol', 'localport', 'action', 'profile', 'enabled'], sw: [] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [New-NetFirewallRule], CimException', 'Windows System Error 5,New-NetFirewallRule', ctx.text) };
  const rules = ctx.d.win.fw.rules; rules.push({ id: '{' + U.hash8(P.displayname + rules.length) + '}', name: String(P.displayname), enabled: true, dir: lc(P.direction || 'inbound') === 'outbound' ? 'out' : 'in', action: lc(P.action || 'allow') === 'block' ? 'block' : 'allow', profiles: ['domain', 'private', 'public'], proto: String(P.protocol || 'Any').toUpperCase(), lport: P.localport !== undefined ? String(P.localport) : '' });
  ctx.s.env.touch('fw'); return { objs: [], mutated: true };
});
/* --- journaux --- */
const EVT_LIST = ['TimeCreated', 'ProviderName', 'Id', 'Message'];   /* vue « liste » par défaut d'un événement ; Format-List * donne tout */
/* journal Sécurité : succès ou échec est un mot clé, pas un niveau (LevelDisplayName vaut « Information ») ; un événement transféré garde le nom de son journal d'origine */
const AUDITED = /(Succès|Échec) de l’audit/;
W_.evtLevel = e => (AUDITED.test(e.level || '') ? 'Information' : e.level || 'Information');
W_.evtFrom = (chan, e) => (chan === 'ForwardedEvents' && AUDITED.test(e.level || '') ? 'Sécurité' : chan);
function evObj(d, chan, e) { chan = W_.evtFrom(chan, e); return { __t: 'event', ProviderName: e.source || '', TimeCreated: new Date(e.t), Id: SIM.codes.ev(e.source || '', e.id, 'journal'), __rid: e.id, LevelDisplayName: W_.evtLevel(e), Message: e.msg, LogName: (W_.evtLogName || {})[chan] || chan, MachineName: e.host || W_.fqdn(d), __live: e.live }; }
const CHAN = { system: 'Système', application: 'Application', security: 'Sécurité', 'dhcp-server': 'DHCP-Server', 'dns-server': 'DNS-Server', 'microsoft-windows-dhcp-server/operational': 'DHCP-Server', 'microsoft-windows-dhcp-server/admin': 'DHCP-Server', 'dns server': 'DNS-Server', 'microsoft-windows-grouppolicy/operational': 'GroupPolicy', grouppolicy: 'GroupPolicy', forwardedevents: 'ForwardedEvents', 'microsoft-windows-forwarding/operational': 'Forwarding' };
const EVT_LOGS = ['Système', 'Application', 'Sécurité', 'DHCP-Server', 'DNS-Server', 'GroupPolicy', 'ForwardedEvents'];
def('get-winevent', { p: ['logname', 'maxevents', 'filterhashtable', 'computername', 'listlog', 'filterxpath', 'filterxml', 'providername', 'listprovider', 'path'], pos: ['logname'], sw: ['oldest', 'force'] }, (ctx, P) => {
  const other = ['filterxpath', 'filterxml', 'providername', 'listprovider', 'path'].find(k => P[k] !== undefined); if (other) return { raw: psNotHandled('Get-WinEvent -' + { filterxpath: 'FilterXPath', filterxml: 'FilterXml', providername: 'ProviderName', listprovider: 'ListProvider', path: 'Path' }[other]).map(x => x.t), objs: [] };
  if (P.listlog !== undefined) return SIM.audit.listLog(ctx, P, { CHAN, psError, psNotHandled, listOf });
  if (P.filterhashtable !== undefined && (P.filterhashtable === null || typeof P.filterhashtable !== 'object')) return { err: psError(ctx.name, U.av('ps-winevent-hash', 'Impossible de lier le paramètre « FilterHashtable ». Il attend une table entre accolades : @{LogName="Security";Id=4720}.'), 'InvalidArgument: (:) [Get-WinEvent], ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.PowerShell.Commands.GetWinEventCommand', ctx.text) };
  const raw = P.filterhashtable || {}, h = {}; const KEYS = { logname: 'LogName', id: 'Id', providername: 'ProviderName', level: 'Level' };   /* PowerShell ne distingue pas la casse des clés */
  for (const k of Object.keys(raw)) { if (!KEYS[lc(k)]) return { raw: psNotHandled('Get-WinEvent -FilterHashtable avec la clé ' + k).map(x => x.t), objs: [] }; h[KEYS[lc(k)]] = raw[k]; }
  const ln = (P.logname && typeof P.logname === 'object' && !Array.isArray(P.logname) ? 'System.Collections.Hashtable' : P.logname) || h.LogName; const keys = ln ? listOf(ln) : ['System'];
  const allowed = EVT_LOGS;
  let d = ctx.d; if (P.computername && lc(P.computername) !== lc(d.name)) { const t = W_.svcTarget(ctx.s, '\\\\' + P.computername); if (t.err) return { err: psError(ctx.name, 'Impossible de se connecter à l’ordinateur « ' + P.computername + ' » : le serveur RPC n’est pas disponible.', 'NotSpecified: (:) [Get-WinEvent], EventLogException', 'System.Diagnostics.Eventing.Reader.EventLogException,Microsoft.PowerShell.Commands.GetWinEventCommand', ctx.text) }; d = t.dev; }
  let out = []; SIM.audit.sync(ctx.W);
  for (const k of keys) {
    const chan = CHAN[lc(k)] || (EVT_LOGS.indexOf(k) >= 0 ? k : null);
    if (!chan) return { err: psError(ctx.name, 'Aucun journal d’événements n’a été trouvé pour « ' + k + ' ».', 'ObjectNotFound: (' + k + ':String) [Get-WinEvent], Exception', 'NoMatchingLogsFound,Microsoft.PowerShell.Commands.GetWinEventCommand', ctx.text) };
    if (chan === 'Sécurité' && !ctx.s.elevated) return { err: psError(ctx.name, 'Tentative d’accès au journal « Security » non autorisée.', 'NotSpecified: (:) [Get-WinEvent], UnauthorizedAccessException', 'System.UnauthorizedAccessException,Microsoft.PowerShell.Commands.GetWinEventCommand', ctx.text) };
    ctx.W.logs(d.id, 'evt:' + chan).forEach(e => out.push(evObj(d, chan, e)));
  }
  if (h.Id !== undefined) { const ids = listOf(h.Id).map(Number); out = out.filter(e => ids.indexOf(e.__rid) >= 0); }
  if (h.ProviderName) out = out.filter(e => wild(h.ProviderName, e.ProviderName));
  if (h.Level !== undefined) { const lv = { 1: 'Critique', 2: 'Erreur', 3: 'Avertissement', 4: 'Information' }; const want = listOf(h.Level).map(x => lv[x]); out = out.filter(e => want.indexOf(e.LevelDisplayName) >= 0); }
  out.reverse().sort((a, b) => b.TimeCreated - a.TimeCreated); if (P.oldest) out.reverse();
  if (P.maxevents) out = out.slice(0, +P.maxevents);
  U.uniq(out.map(e => e.__rid)).forEach(id => { if (id >= 4720 && id <= 4740) ctx.s.env.obs('evt:' + d.id + ':' + id, true); });   /* événement de gestion de compte lu sur CE contrôleur */
  if (!out.length) return { err: psError(ctx.name, 'Aucun événement correspondant aux critères de sélection spécifiés n’a été trouvé.', 'ObjectNotFound: (:) [Get-WinEvent], Exception', 'NoMatchingEventsFound,Microsoft.PowerShell.Commands.GetWinEventCommand', ctx.text) };
  if (SIM.audit.onRead) SIM.audit.onRead(ctx.s.env, d, out);   /* chapitre 15 : lire les événements transférés prouve la collecte */
  return { objs: out };
});
def('get-eventlog', { p: ['logname', 'newest', 'entrytype', 'source', 'instanceid'], pos: ['logname'], sw: ['list'] }, (ctx, P) => {
  if (P.list) return { raw: psNotHandled('Get-EventLog -List').map(x => x.t), objs: [] };
  const chan = CHAN[lc(P.logname || '')]; if (!chan) return { err: psError(ctx.name, 'Impossible de trouver un journal d’événements avec le nom « ' + P.logname + ' ».', 'ObjectNotFound: (:) [Get-EventLog], InvalidOperationException', 'System.InvalidOperationException,Microsoft.PowerShell.Commands.GetEventLogCommand', ctx.text) };
  let out = ctx.W.logs(ctx.d.id, 'evt:' + chan).map(e => ({ __t: 'evlog', Index: 0, Time: e.t, EntryType: ({ Erreur: 'Error', Avertissement: 'Warning', Information: 'Information', 'Succès de l’audit': 'SuccessAudit', 'Échec de l’audit': 'FailureAudit' })[e.level] || 'Information', Source: e.source, InstanceID: SIM.codes.ev(e.source || '', e.id, 'journal'), __rid: e.id, Message: e.msg }));
  if (P.entrytype) out = out.filter(e => lc(e.EntryType) === lc(P.entrytype)); if (P.source) out = out.filter(e => wild(P.source, e.Source)); if (P.instanceid !== undefined) out = out.filter(e => e.__rid === +P.instanceid);
  out.sort((a, b) => b.Time - a.Time); if (P.newest) out = out.slice(0, +P.newest); if (chan === 'Sécurité') U.uniq(out.map(e => e.__rid)).forEach(id => { if (id >= 4720 && id <= 4740) ctx.s.env.obs('evt:' + ctx.d.id + ':' + id, true); }); out.forEach((e, i) => { e.Index = 1000 - i; });
  return { objs: out, table: ['Index', 'Time', 'EntryType', 'Source', 'InstanceID', 'Message'], fmt: { Time: v => E.EN_MONTHS[new Date(v).getUTCMonth()] + ' ' + String(new Date(v).getUTCDate()).padStart(2, '0') + ' ' + E.frTime(new Date(v)).slice(0, 5) } };
});
/* --- Active Directory --- */
function adUserObj(A, u, props) {
  const o = { __t: 'aduser', DistinguishedName: 'CN=' + u.name + ',' + u.ou, Enabled: u.enabled !== false, GivenName: u.name.split(' ')[0], Name: u.name, ObjectClass: 'user', ObjectGUID: [U.hash8(u.sam), U.hash8(u.sam + 'a').slice(0, 4), U.hash8(u.sam + 'b').slice(0, 4), U.hash8(u.sam + 'c').slice(0, 4), U.hash8(u.sam + 'd') + U.hash8(u.sam + 'e').slice(0, 4)].join('-'), SamAccountName: u.sam, SID: 'S-1-5-21-' + [0, 1, 2].map(k => parseInt(U.hash8(A.domain + k), 16) % 2000000000 + 1000000000).join('-') + '-' + (1100 + parseInt(U.hash8(u.sam).slice(0, 3), 16) % 6000), Surname: u.name.split(' ').slice(1).join(' '), UserPrincipalName: u.sam + '@' + A.domain };
  return o;
}
/* Filtre AD, sous-ensemble : « Champ -eq|-ne|-like|-notlike valeur », reliés par -and, en texte ou entre accolades.
   null = forme non modélisée : on le dit, au lieu de renvoyer TOUS les objets (qui partiraient ensuite dans un « | Disable-ADAccount »). */
function adFilter(raw, fields) {
  const f = String(raw && raw.__block !== undefined ? raw.__block : raw).trim();
  if (f === '*') return () => true;
  const tests = [];
  for (const part of f.split(/\s+-and\s+/i)) {
    const m = part.trim().replace(/^\((.*)\)$/, '$1').match(/^(\w+)\s+-(eq|ne|like|notlike)\s+(?:'([^']*)'|"([^"]*)"|(\$?[^\s'"$()]+))$/i);
    const get = m && fields[lc(m[1])]; if (!get) return null;
    const want = m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : m[5].replace(/^\$(?=(true|false)$)/i, '');
    const op = lc(m[2]); const neg = op === 'ne' || op === 'notlike';
    tests.push(o => { const v = String(get(o)); return (op === 'like' || op === 'notlike' ? wild(want, v) : lc(v) === lc(want)) !== neg; });
  }
  return o => tests.every(t => t(o));
}
const filterNotHandled = ctx => [L(U.av('ps-filter', 'Filtre réel non géré par le simulateur : seules les formes « Champ -eq|-ne|-like valeur », reliées par -and, sont comprises (' + ctx.name + ').'), 'w'), L('')];
function adExtra(ctx, A, u, o, props) {
  const W = ctx.W; const all = props.indexOf('*') >= 0; const has = k => all || props.map(lc).indexOf(lc(k)) >= 0; const pol = AD.userPolicy(W, A, u.sam);   /* PSO résultante comprise (src/engine/36-ad-priv.js) */
  const age = AD.pwdAgeDays(W, u); const exp = !u.pwdNeverExpires && pol.maxPwdAgeDays > 0 && age > pol.maxPwdAgeDays;
  if (has('BadLogonCount')) o.BadLogonCount = u._bad || 0; if (has('LockedOut')) o.LockedOut = !!u.locked; if (has('PasswordExpired')) o.PasswordExpired = !!(exp || u.mustChange); if (has('PasswordNeverExpires')) o.PasswordNeverExpires = !!u.pwdNeverExpires; if (has('PasswordLastSet')) o.PasswordLastSet = new Date(W.clock.base - age * 86400000);
  if (has('AccountExpirationDate')) o.AccountExpirationDate = u.expires ? new Date(Date.parse(u.expires)) : null; if (has('MemberOf')) { const tok = AD.token(W, A.domain, u.sam, { A }); o.MemberOf = A.groups.filter(g2 => tok.has(lc(A.netbios) + '\\' + lc(g2.name)) && g2.members.some(m => lc(m) === lc(u.sam))).map(g2 => 'CN=' + g2.name + ',' + g2.ou); }
  if (has('LogonWorkstations')) o.LogonWorkstations = (u.allowedWorkstations || []).join(','); if (has('Description')) o.Description = ''; if (has('LastLogonDate')) o.LastLogonDate = new Date(W.clock.base - 3600000); if (has('mail')) o.mail = u.sam + '@' + A.domain; if (has('LogonHours')) o.LogonHours = u.logonHours ? 'restreint' : null;
}
def('get-aduser', { p: ['identity', 'filter', 'properties', 'searchbase', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad;
  const props = listOf(P.properties).map(String); let users = A.users;
  if (P.identity) { const id = typeof P.identity === 'object' ? P.identity.SamAccountName : P.identity; users = users.filter(u => lc(u.sam) === lc(id) || lc(u.name) === lc(id) || lc(u.sam + '@' + A.domain) === lc(id)); if (!users.length) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + id + ' » sous : « ' + A.ous[0].dn.replace(/^.*?(DC=.*)$/, '$1') + ' ».', 'ObjectNotFound: (' + id + ':ADUser) [Get-ADUser], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.GetADUser', ctx.text) }; }
  else if (P.filter && P.filter !== '*') {
    const test = adFilter(P.filter, { samaccountname: u => u.sam, name: u => u.name, enabled: u => u.enabled !== false, lockedout: u => !!u.locked, givenname: u => u.name.split(' ')[0], surname: u => u.name.split(' ').slice(1).join(' '), userprincipalname: u => u.sam + '@' + A.domain, distinguishedname: u => 'CN=' + u.name + ',' + u.ou });
    if (!test) return { err: filterNotHandled(ctx) }; users = users.filter(test); }
  else if (!P.filter) return { err: psError(ctx.name, 'Impossible de lier le paramètre « Filter » ou « Identity ».', 'InvalidArgument: (:) [Get-ADUser], ParameterBindingException', 'MissingParameter', ctx.text) };
  adSeen(ctx, dd.dev, users);
  return { objs: users.map(u => { const o = adUserObj(A, u, props); adExtra(ctx, A, u, o, props); return o; }) };
});
function adAct(fn, needAdmin) { return (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad;
  const tok = ctx.s.runas ? idTok(ctx, A) : W_.token(ctx.W, ctx.d); if ((ctx.s.runas || !ctx.d.win.ad) && !(tok.has && tok.has(lc(A.netbios) + '\\admins du domaine'))) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (' + (P.identity || '') + ':ADUser) [' + ctx.name + '], UnauthorizedAccessException', 'ActiveDirectoryServer:5,Microsoft.ActiveDirectory.Management.Commands.' + ctx.name.replace('-', ''), ctx.text) };
  if (P.identity === undefined && ctx.input.length > 1) {
    const errLines = []; let done = 0;
    for (const one of ctx.input) {
      const idn = typeof one === 'object' && one ? one.SamAccountName || one.Name : one; const x = AD.userOf(A, idn);
      if (!x) { errLines.push(...psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + idn + ' ».', 'ObjectNotFound: (' + idn + ':ADUser) [' + ctx.name + '], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.' + ctx.name.replace('-', ''), ctx.text)); continue; }
      const r1 = fn(ctx, P, A, x, dd.dev) || {}; if (r1.err) errLines.push(...r1.err); else done++;
    }
    ctx.s.env.touch('aduser'); return { objs: [], mutated: done > 0, errLines };
  }
  const idv = P.identity !== undefined ? P.identity : ctx.input[0]; const id = typeof idv === 'object' && idv ? idv.SamAccountName || idv.Name : idv;
  const u = AD.userOf(A, id); if (!u) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + id + ' ».', 'ObjectNotFound: (' + id + ':ADUser) [' + ctx.name + '], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.' + ctx.name.replace('-', ''), ctx.text) };
  const r = fn(ctx, P, A, u, dd.dev); ctx.s.env.touch('aduser'); return Object.assign({ objs: [], mutated: true }, r || {});
}; }
def('unlock-adaccount', { p: ['identity', 'server'], pos: ['identity'], sw: [] }, adAct((ctx, P, A, u) => { u.locked = false; u._bad = 0; }));
def('enable-adaccount', { p: ['identity', 'server'], pos: ['identity'], sw: [] }, adAct((ctx, P, A, u, dc) => { u.enabled = true; adAudit(ctx, dc, 4722, u.sam); }));
def('disable-adaccount', { p: ['identity', 'server'], pos: ['identity'], sw: [] }, adAct((ctx, P, A, u, dc) => { u.enabled = false; adAudit(ctx, dc, 4725, u.sam); }));
def('set-adaccountpassword', { p: ['identity', 'newpassword', 'oldpassword', 'server'], pos: ['identity'], sw: ['reset'] }, adAct((ctx, P, A, u, dc) => {
  const m = ctx.text.match(/-NewPassword\s+\(ConvertTo-SecureString\s+(?:-String\s+)?(?:"([^"]*)"|'([^']*)')/i); const pw = m ? (m[1] !== undefined ? m[1] : m[2]) : (typeof P.newpassword === 'string' ? P.newpassword : null);
  if (!pw) return { objs: [], mutated: false };
  const pol = AD.userPolicy(ctx.W, A, u.sam); const cx = /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d|[^A-Za-z0-9]/.test(pw);
  if (pw.length < pol.minPwdLen || (pol.complexity && !cx)) return { err: psError(ctx.name, 'Le mot de passe ne répond pas aux exigences de la stratégie de mot de passe. Vérifiez la longueur minimale du mot de passe, sa complexité et les exigences d’historique des mots de passe.', 'InvalidData: (' + u.sam + ':ADAccount) [Set-ADAccountPassword], ADPasswordComplexityException', 'ActiveDirectoryServer:1325,Microsoft.ActiveDirectory.Management.Commands.SetADAccountPassword', ctx.text), mutated: false };
  AD.setPassword(ctx.W, ctx.d.win.domain || A.domain, u.sam, pw, false, dc); adAudit(ctx, dc, 4724, u.sam);
}));
def('set-aduser', { p: ['identity', 'enabled', 'accountexpirationdate', 'clear', 'changepasswordatlogon', 'passwordneverexpires', 'logonworkstations', 'server'], pos: ['identity'], sw: [] }, adAct((ctx, P, A, u) => {
  if (P.clear && lc(String(P.clear)).indexOf('accountexpirationdate') >= 0) u.expires = null; if (P.accountexpirationdate === null && /-AccountExpirationDate\s+\$null/i.test(ctx.text)) u.expires = null;
  if (P.enabled !== undefined) u.enabled = !!P.enabled;
  if (P.changepasswordatlogon !== undefined) u.mustChange = !!P.changepasswordatlogon; if (P.passwordneverexpires !== undefined) u.pwdNeverExpires = !!P.passwordneverexpires; if (P.logonworkstations !== undefined) u.allowedWorkstations = String(P.logonworkstations || '').split(',').filter(Boolean);
}));
def('add-adgroupmember', { p: ['identity', 'members', 'server'], pos: ['identity', 'members'], sw: [] }, (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad;
  const tok = ctx.s.runas ? idTok(ctx, A) : W_.token(ctx.W, ctx.d); if ((ctx.s.runas || !ctx.d.win.ad) && !(tok.has && tok.has(lc(A.netbios) + '\\admins du domaine'))) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Add-ADGroupMember], UnauthorizedAccessException', 'ActiveDirectoryServer:5,Microsoft.ActiveDirectory.Management.Commands.AddADGroupMember', ctx.text) };
  const grp = A.groups.find(x => lc(x.name) === lc(typeof P.identity === 'object' ? P.identity.Name : P.identity)); if (!grp) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + P.identity + ' ».', 'ObjectNotFound: (' + P.identity + ':ADGroup) [Add-ADGroupMember], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.AddADGroupMember', ctx.text) };
  for (const m of listOf(P.members)) { const nm = typeof m === 'object' ? m.SamAccountName || m.Name : m; if (!AD.userOf(A, nm) && !A.groups.find(x => lc(x.name) === lc(nm))) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + nm + ' ».', 'ObjectNotFound: (' + nm + ':ADPrincipal) [Add-ADGroupMember], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.AddADGroupMember', ctx.text) }; if (grp.members.map(lc).indexOf(lc(nm)) < 0) grp.members.push(nm); }
  ctx.s.env.touch('member'); return { objs: [], mutated: true };
});
def('get-adgroupmember', { p: ['identity', 'recursive', 'server'], pos: ['identity'], sw: ['recursive'] }, (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad;
  const grp = A.groups.find(x => lc(x.name) === lc(typeof P.identity === 'object' ? P.identity.Name : P.identity)); if (!grp) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + P.identity + ' ».', 'ObjectNotFound: (' + P.identity + ':ADGroup) [Get-ADGroupMember], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.GetADGroupMember', ctx.text) };
  return { objs: grp.members.map(m => { const u = AD.userOf(A, m); const g2 = A.groups.find(x => lc(x.name) === lc(m)); const c2 = !u && !g2 && /\$$/.test(m) ? AD.compOf(A, m.slice(0, -1)) : null; return { __t: 'adgrp', DistinguishedName: u ? 'CN=' + u.name + ',' + u.ou : g2 ? 'CN=' + g2.name + ',' + g2.ou : c2 ? 'CN=' + c2.name + ',' + c2.ou : m, Name: u ? u.name : c2 ? c2.name : m, ObjectClass: u ? 'user' : g2 ? 'group' : c2 ? 'computer' : '', SamAccountName: u ? u.sam : m }; }) };
});
def('get-adgroup', { p: ['identity', 'filter', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => { const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad; let gs = A.groups; if (P.identity) gs = gs.filter(x => lc(x.name) === lc(P.identity));
  else if (P.filter) { const test = adFilter(P.filter, { name: x => x.name, samaccountname: x => x.name, groupscope: x => (x.scope === 'DomainLocal' ? 'DomainLocal' : 'Global'), groupcategory: () => 'Security', distinguishedname: x => 'CN=' + x.name + ',' + x.ou }); if (!test) return { err: filterNotHandled(ctx) }; gs = gs.filter(test); } adSeen(ctx, dd.dev, gs); return { objs: gs.map(x => ({ __t: 'adgroup', DistinguishedName: 'CN=' + x.name + ',' + x.ou, GroupCategory: 'Security', GroupScope: x.scope === 'DomainLocal' ? 'DomainLocal' : 'Global', Name: x.name, ObjectClass: 'group', SamAccountName: x.name })) }; });
const adList = x => ({ __t: 'adgroup', DistinguishedName: 'CN=' + x.name + ',' + x.ou, GroupCategory: 'Security', GroupScope: x.scope === 'DomainLocal' ? 'DomainLocal' : 'Global', Name: x.name, ObjectClass: 'group', SamAccountName: x.name });
def('search-adaccount', { p: ['server', 'searchbase'], pos: [], sw: ['lockedout', 'accountdisabled', 'accountexpired', 'passwordexpired', 'passwordneverexpires', 'usersonly', 'computersonly'] }, (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad;
  const asked = ['lockedout', 'accountdisabled', 'accountexpired', 'passwordexpired', 'passwordneverexpires'].filter(k => P[k]);
  if (asked.length !== 1) return { err: psError(ctx.name, 'Le jeu de paramètres ne peut pas être résolu à l’aide des paramètres nommés spécifiés.', 'InvalidArgument: (:) [Search-ADAccount], ParameterBindingException', 'AmbiguousParameterSet,Microsoft.ActiveDirectory.Management.Commands.SearchADAccount', ctx.text) };
  const want = asked[0]; if (P.computersonly) return { objs: [] };
  const rows = A.users.map(u => { const o = adUserObj(A, u, []); adExtra(ctx, A, u, o, ['LockedOut', 'PasswordExpired', 'PasswordNeverExpires', 'AccountExpirationDate', 'LastLogonDate']); return { u, o }; });
  const keep = { lockedout: r => r.o.LockedOut, accountdisabled: r => !r.o.Enabled, accountexpired: r => r.o.AccountExpirationDate && r.o.AccountExpirationDate.getTime() < ctx.W.clock.base + ctx.W.clock.elapsed * 1000, passwordexpired: r => r.o.PasswordExpired, passwordneverexpires: r => r.o.PasswordNeverExpires }[want];
  const order = ['AccountExpirationDate', 'DistinguishedName', 'Enabled', 'LastLogonDate', 'LockedOut', 'Name', 'ObjectClass', 'ObjectGUID', 'PasswordExpired', 'PasswordNeverExpires', 'SamAccountName', 'SID', 'UserPrincipalName'];
  return { objs: rows.filter(keep).map(r => { const n = { __t: 'adsearch' }; order.forEach(k => { n[k] = r.o[k]; }); return n; }) };
});
def('get-adprincipalgroupmembership', { p: ['identity', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad;
  const idv = P.identity !== undefined ? P.identity : ctx.input[0]; const id = typeof idv === 'object' && idv ? idv.SamAccountName || idv.Name : idv;
  const u = id !== undefined && AD.userOf(A, id);
  if (!u) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + (id === undefined ? '' : id) + ' ».', 'ObjectNotFound: (' + id + ':ADPrincipal) [Get-ADPrincipalGroupMembership], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.GetADPrincipalGroupMembership', ctx.text) };
  const mine = A.groups.filter(g2 => g2.members.some(m => lc(m) === lc(u.sam)));
  const primary = 'Utilisateurs du domaine';
  if (!mine.some(g2 => lc(g2.name) === lc(primary))) mine.unshift(A.groups.find(g2 => lc(g2.name) === lc(primary)) || { name: primary, ou: 'CN=Users,' + A.ous[0].dn.replace(/^.*?(DC=.*)$/, '$1'), scope: 'Global' });
  return { objs: mine.map(adList) };
});
/* Import-Module : silencieux si le module existe sur la machine ; un module lié à un rôle absent est introuvable */
const MODULES = { activedirectory: 'ad', grouppolicy: 'ad', dnsserver: 'dns', dhcpserver: 'dhcp', servermanager: 'server', netadapter: '', nettcpip: '', dnsclient: '', netsecurity: '', netconnection: '', smbshare: '', storage: '', scheduledtasks: '', cimcmdlets: '', pki: '', 'microsoft.powershell.management': '', 'microsoft.powershell.utility': '', 'microsoft.powershell.security': '' };
def('import-module', { p: ['name'], pos: ['name'], sw: ['force', 'verbose', 'passthru'] }, (ctx, P) => {
  if (P.name === undefined) return { err: psError(ctx.name, 'Impossible de traiter la commande en raison d’un ou de plusieurs paramètres obligatoires manquants : Name.', 'InvalidArgument: (:) [Import-Module], ParameterBindingException', 'MissingMandatoryParameter,Microsoft.PowerShell.Commands.ImportModuleCommand', ctx.text) };
  const name = String(P.name); const role = MODULES[lc(name)];
  if (role === undefined) return { raw: psNotHandled('Import-Module ' + name).map(x => x.t), objs: [] };
  if (role && !roleOk(ctx.d, role)) return { err: psError(ctx.name, 'Le module spécifié « ' + name + ' » n’a pas été chargé, car aucun fichier de module valide n’a été trouvé dans un répertoire de modules.', 'ResourceUnavailable: (' + name + ':String) [Import-Module], FileNotFoundException', 'Modules_ModuleNotFound,Microsoft.PowerShell.Commands.ImportModuleCommand', ctx.text) };
  return { objs: [] };
});
def('select-string', { p: ['pattern', 'path'], pos: ['pattern', 'path'], sw: ['casesensitive', 'notmatch', 'simplematch'] }, (ctx, P) => {
  if (P.pattern === undefined || P.path === undefined) return { raw: psNotHandled('Select-String sans -Pattern et -Path, ni tube').map(x => x.t), objs: [] };
  const path = W_.normPath(ctx.s.cwd, String(P.path)); const x = ctx.s.readFile(path);
  if (x.err) return { err: psError(ctx.name, x.err === 'denied' ? 'L’accès au chemin d’accès « ' + path + ' » est refusé.' : 'Impossible de trouver le chemin d’accès « ' + path + ' », car il n’existe pas.', (x.err === 'denied' ? 'InvalidArgument' : 'ObjectNotFound') + ': (:) [Select-String], ' + (x.err === 'denied' ? 'ArgumentException' : 'ItemNotFoundException'), (x.err === 'denied' ? 'ProcessingFile' : 'PathNotFound') + ',Microsoft.PowerShell.Commands.SelectStringCommand', ctx.text) };
  const pats = listOf(P.pattern).map(String); let test;
  try { const res = pats.map(p => (P.simplematch ? { test: l => (P.casesensitive ? l.indexOf(p) >= 0 : lc(l).indexOf(lc(p)) >= 0) } : new RegExp(p, P.casesensitive ? '' : 'i'))); test = l => res.some(r => r.test(l)); }
  catch (e) { return { err: psError(ctx.name, 'La chaîne ' + pats.join(',') + ' n’est pas une expression régulière valide.', 'InvalidArgument: (:) [Select-String], Exception', 'InvalidRegex,Microsoft.PowerShell.Commands.SelectStringCommand', ctx.text) }; }
  const out = []; x.text.replace(/\r\n$/, '').split(/\r?\n/).forEach((l, k) => { if (test(l) !== !!P.notmatch) out.push(path + ':' + (k + 1) + ':' + l); });
  return { raw: out.length ? [''].concat(out, ['']) : [], objs: [] };
});
def('get-adcomputer', { p: ['identity', 'filter', 'properties', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad; let cs = A.computers;
  if (P.identity) { const id = typeof P.identity === 'object' ? P.identity.Name : P.identity; cs = cs.filter(c => lc(c.name) === lc(id) || lc(c.name + '$') === lc(id)); if (!cs.length) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + id + ' ».', 'ObjectNotFound: (' + id + ':ADComputer) [Get-ADComputer], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.GetADComputer', ctx.text) }; }
  else if (P.filter) { const test = adFilter(P.filter, { name: c => c.name, samaccountname: c => c.name + '$', enabled: c => c.enabled !== false }); if (!test) return { err: filterNotHandled(ctx) }; cs = cs.filter(test); }
  adSeen(ctx, dd.dev, cs);
  return { objs: cs.map(c => ({ __t: 'adcomputer', DistinguishedName: 'CN=' + c.name + ',' + c.ou, DNSHostName: c.name.toLowerCase() + '.' + A.domain, Enabled: c.enabled !== false, Name: c.name, ObjectClass: 'computer', SamAccountName: c.name + '$' })) };
});
def('move-adobject', { p: ['identity', 'targetpath', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad;
  const idv = P.identity !== undefined ? P.identity : ctx.input && ctx.input[0]; const id = idv && typeof idv === 'object' ? idv.DistinguishedName : String(idv || ''); const nm = (id.match(/^CN=([^,]+),/i) || [])[1]; const tgt = String(P.targetpath || '');
  if (!A.ous.some(o => lc(o.dn) === lc(tgt)) && lc(tgt) !== lc('CN=Users,' + A.ous[0].dn.replace(/^.*?(DC=.*)$/, '$1'))) return { err: psError(ctx.name, 'Le chemin de destination est introuvable : « ' + tgt + ' ».', 'ObjectNotFound: (' + tgt + ':String) [Move-ADObject], ADIdentityNotFoundException', 'ActiveDirectoryServer:8240,Microsoft.ActiveDirectory.Management.Commands.MoveADObject', ctx.text) };
  const c = AD.compOf(A, nm); const u = A.users.find(x => lc(x.name) === lc(nm)); const o = c || u; if (!o) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + id + ' ».', 'ObjectNotFound: (' + id + ':ADObject) [Move-ADObject], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.MoveADObject', ctx.text) };
  o.ou = tgt; ctx.s.env.touch('adou'); return { objs: [], mutated: true };
});
def('get-adorganizationalunit', { p: ['filter', 'identity', 'server'], sw: [] }, (ctx, P) => { const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; return { objs: dd.dev.win.ad.ous.map(o => ({ __t: 'ou', DistinguishedName: o.dn, Name: o.dn.split(',')[0].replace(/^OU=/, '') })) }; });
/* sans -Filter ni -Identity : le contrôleur interrogé ; -Filter * : tous ceux que l'annuaire connaît, y compris un contrôleur arrêté */
def('get-addomaincontroller', { p: ['filter', 'identity', 'server'], pos: ['identity'], sw: ['discover'] }, (ctx, P) => {
  const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; const A = dd.dev.win.ad; let l = [dd.dev];
  if (P.filter || P.identity) l = AD.dcs(ctx.W, A.domain).filter(x => x === dd.dev || (A.dcs || []).indexOf(x.name) >= 0);
  if (P.identity) { const id = lc(String(P.identity)).split('.')[0]; l = l.filter(x => lc(x.name) === id); if (!l.length) return { err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + P.identity + ' ».', 'ObjectNotFound: (' + P.identity + ':ADDomainController) [Get-ADDomainController], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.GetADDomainController', ctx.text) }; }
  return { objs: l.map(dc => ({ __t: 'adcomputer', Name: dc.name, HostName: W_.fqdn(dc), IPv4Address: (N.l3(ctx.W, dc)[0] || {}).ip || '', Domain: A.domain, Forest: A.domain, Site: 'Default-First-Site-Name', IsGlobalCatalog: true })) };
});
/* --- DHCP --- */
const durFmt = sec => { const d = Math.floor(sec / 86400); const h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return d + '.' + U.pad2(h) + ':' + U.pad2(m) + ':' + U.pad2(s); };
const scopeObj = sc => ({ __t: 'scope', ScopeId: sc.id, SubnetMask: sc.mask, Name: sc.name, State: sc.active === false ? 'InActive' : 'Active', StartRange: sc.start, EndRange: sc.end, LeaseDuration: durFmt(sc.leaseSec || 691200) });
const dhcpSrv = (ctx) => { if (!ctx.d.win.dhcp) return { err: psError(ctx.name, 'Le terme «' + ctx.name + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + ctx.name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', ctx.text) }; return null; };
def('get-dhcpserverv4scope', { p: ['scopeid', 'computername'], pos: ['scopeid'], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; if (!WIN.svcRunning(ctx.d, 'DHCPServer')) return { err: psError(ctx.name, 'Impossible de se connecter au serveur DHCP sur le port RPC (le service DHCP Server n’est pas démarré).', 'NotSpecified: (:) [Get-DhcpServerv4Scope], CimException', 'WIN32 1722,Get-DhcpServerv4Scope', ctx.text) }; let sc = ctx.d.win.dhcp.scopes; if (P.scopeid) sc = sc.filter(x => x.id === String(P.scopeid)); if (P.scopeid && !sc.length) return { err: psError(ctx.name, 'Le portée DHCP spécifiée est introuvable.', 'ObjectNotFound: (:) [Get-DhcpServerv4Scope], CimException', 'DHCP 20010,Get-DhcpServerv4Scope', ctx.text) }; return { objs: sc.map(scopeObj) }; });
def('set-dhcpserverv4scope', { p: ['scopeid', 'state', 'name', 'startrange', 'endrange'], pos: ['scopeid'], sw: [] }, (ctx, P) => {
  const e = dhcpSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Set-DhcpServerv4Scope], CimException', 'WIN32 5,Set-DhcpServerv4Scope', ctx.text) };
  const sc = ctx.d.win.dhcp.scopes.find(x => x.id === String(P.scopeid)); if (!sc) return { err: psError(ctx.name, 'Le portée DHCP spécifiée est introuvable.', 'ObjectNotFound: (:) [Set-DhcpServerv4Scope], CimException', 'DHCP 20010,Set-DhcpServerv4Scope', ctx.text) };
  if (P.state) sc.active = /^active$/i.test(P.state); if (P.name) sc.name = String(P.name); if (P.startrange) sc.start = String(P.startrange); if (P.endrange) sc.end = String(P.endrange); ctx.s.env.touch('dhcp'); return { objs: [], mutated: true };
});
def('get-dhcpserverv4exclusionrange', { p: ['scopeid'], pos: ['scopeid'], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; const out = []; ctx.d.win.dhcp.scopes.filter(x => !P.scopeid || x.id === String(P.scopeid)).forEach(sc => (sc.exclusions || []).forEach(x => out.push({ __t: 'excl', ScopeId: sc.id, StartRange: x.start, EndRange: x.end }))); return { objs: out }; });
def('remove-dhcpserverv4exclusionrange', { p: ['scopeid', 'startrange', 'endrange'], pos: ['scopeid'], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'WIN32 5,' + ctx.name, ctx.text) }; const sc = ctx.d.win.dhcp.scopes.find(x => x.id === String(P.scopeid)); if (!sc) return { err: psError(ctx.name, 'Le portée DHCP spécifiée est introuvable.', 'ObjectNotFound: (:) [' + ctx.name + '], CimException', 'DHCP 20010,' + ctx.name, ctx.text) }; const n0 = (sc.exclusions || []).length; sc.exclusions = (sc.exclusions || []).filter(x => !(x.start === String(P.startrange) && x.end === String(P.endrange))); if (sc.exclusions.length === n0) return { err: psError(ctx.name, 'La plage d’exclusion spécifiée est introuvable.', 'ObjectNotFound: (:) [' + ctx.name + '], CimException', 'DHCP 20011,' + ctx.name, ctx.text) }; ctx.s.env.touch('dhcp'); return { objs: [], mutated: true }; });
def('add-dhcpserverv4exclusionrange', { p: ['scopeid', 'startrange', 'endrange'], pos: ['scopeid'], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'WIN32 5,' + ctx.name, ctx.text) }; const sc = ctx.d.win.dhcp.scopes.find(x => x.id === String(P.scopeid)); if (!sc) return { err: psError(ctx.name, 'Le portée DHCP spécifiée est introuvable.', 'ObjectNotFound: (:) [' + ctx.name + '], CimException', 'DHCP 20010,' + ctx.name, ctx.text) }; sc.exclusions = sc.exclusions || []; sc.exclusions.push({ start: String(P.startrange), end: String(P.endrange) }); ctx.s.env.touch('dhcp'); return { objs: [], mutated: true }; });
def('get-dhcpserverv4optionvalue', { p: ['scopeid', 'optionid'], pos: ['scopeid'], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; const NAMES = { 3: 'Router', 6: 'DNS Servers', 15: 'DNS Domain Name', 51: 'Lease', 60: 'PXEClient' }; const sc = P.scopeid ? ctx.d.win.dhcp.scopes.find(x => x.id === String(P.scopeid)) : null; const src = sc ? sc.options : ctx.d.win.dhcp.serverOptions; return { objs: Object.keys(src || {}).filter(k => !P.optionid || +k === +P.optionid).map(k => ({ __t: 'option', OptionId: +k, Name: NAMES[k] || 'Option ' + k, Type: +k === 60 || +k === 15 ? 'String' : +k === 51 ? 'DWord' : 'IPv4Address', Value: String(src[k]).split(',').map(x => x.trim()) })) }; });
def('set-dhcpserverv4optionvalue', { p: ['scopeid', 'router', 'dnsserver', 'dnsdomain', 'optionid', 'value'], pos: [], sw: [] }, (ctx, P) => {
  const e = dhcpSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Set-DhcpServerv4OptionValue], CimException', 'WIN32 5,Set-DhcpServerv4OptionValue', ctx.text) };
  const tgt = P.scopeid ? ctx.d.win.dhcp.scopes.find(x => x.id === String(P.scopeid)) : null; if (P.scopeid && !tgt) return { err: psError(ctx.name, 'Le portée DHCP spécifiée est introuvable.', 'ObjectNotFound: (:) [Set-DhcpServerv4OptionValue], CimException', 'DHCP 20010,Set-DhcpServerv4OptionValue', ctx.text) };
  const opts = tgt ? tgt.options : ctx.d.win.dhcp.serverOptions; if (P.router !== undefined) opts[3] = listOf(P.router).join(','); if (P.dnsserver !== undefined) opts[6] = listOf(P.dnsserver).join(','); if (P.dnsdomain !== undefined) opts[15] = String(P.dnsdomain);
  if (P.optionid !== undefined) opts[+P.optionid] = listOf(P.value).join(','); ctx.s.env.touch('dhcp'); return { objs: [], mutated: true };
});
def('get-dhcpserverv4lease', { p: ['scopeid'], pos: ['scopeid'], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; const out = []; ctx.d.win.dhcp.scopes.filter(x => !P.scopeid || x.id === String(P.scopeid)).forEach(sc => { const ls = sc._leases || {}; Object.keys(ls).map(m => ls[m]).sort((a, b) => U.ip2n(a.ip) - U.ip2n(b.ip)).forEach(l => out.push({ __t: 'lease', IPAddress: l.ip, ScopeId: sc.id, ClientId: lc(l.mac || ''), HostName: l.name || '', AddressState: (sc.reservations || []).some(r => r.ip === l.ip) ? 'ActiveReservation' : 'Active', LeaseExpiryTime: new Date(ctx.W.clock.base + (l.expires || 0) * 1000) })); }); return { objs: out }; });
def('get-dhcpserverv4reservation', { p: ['scopeid'], pos: ['scopeid'], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; const out = []; ctx.d.win.dhcp.scopes.filter(x => !P.scopeid || x.id === String(P.scopeid)).forEach(sc => (sc.reservations || []).forEach(r => out.push({ __t: 'resv', IPAddress: r.ip, ScopeId: sc.id, ClientId: E.macDash(r.mac).toLowerCase(), Name: r.name, Description: r.desc || '' }))); return { objs: out }; });
def('set-dhcpserverv4reservation', { p: ['ipaddress', 'clientid', 'name', 'description', 'scopeid'], pos: [], sw: [] }, (ctx, P) => { const e = dhcpSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Set-DhcpServerv4Reservation], CimException', 'WIN32 5,Set-DhcpServerv4Reservation', ctx.text) }; let hit = null; ctx.d.win.dhcp.scopes.forEach(sc => (sc.reservations || []).forEach(r => { if (r.ip === String(P.ipaddress)) hit = r; })); if (!hit) return { err: psError(ctx.name, 'La réservation spécifiée est introuvable.', 'ObjectNotFound: (:) [Set-DhcpServerv4Reservation], CimException', 'DHCP 20013,Set-DhcpServerv4Reservation', ctx.text) }; if (P.clientid) hit.mac = String(P.clientid).toUpperCase().replace(/[:]/g, '-'); if (P.name) hit.name = String(P.name); ctx.s.env.touch('dhcp'); return { objs: [], mutated: true }; });
/* --- DNS serveur --- */
const dnsSrv = (ctx) => { if (!ctx.d.win.dns) return { err: psError(ctx.name, 'Le terme «' + ctx.name + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + ctx.name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', ctx.text) }; if (!WIN.svcRunning(ctx.d, 'DNS')) return { err: psError(ctx.name, 'Impossible de se connecter au serveur DNS : le serveur RPC n’est pas disponible.', 'ConnectionError: (:) [' + ctx.name + '], CimException', 'WIN32 1722,' + ctx.name, ctx.text) }; return null; };
def('get-dnsserverzone', { p: ['name', 'computername'], pos: ['name'], sw: [] }, (ctx, P) => { const e = dnsSrv(ctx); if (e) return e; let z = ctx.d.win.dns.zones; if (P.name) z = z.filter(x => lc(x.name) === lc(P.name)); if (P.name && !z.length) return { err: psError(ctx.name, 'La zone ' + P.name + ' est introuvable sur le serveur ' + ctx.d.name + '.', 'ObjectNotFound: (' + P.name + ':root/Microsoft/...) [Get-DnsServerZone], CimException', 'WIN32 9601,Get-DnsServerZone', ctx.text) }; return { objs: z.map(x => ({ __t: 'dnszone', ZoneName: x.name, ZoneType: 'Primary', IsAutoCreated: false, IsDsIntegrated: !!x.adIntegrated, IsReverseLookupZone: !!x.reverse || /in-addr\.arpa$/.test(x.name), IsSigned: false })) }; });
def('get-dnsserverresourcerecord', { p: ['zonename', 'name', 'rrtype', 'computername'], pos: [], sw: [] }, (ctx, P) => { const e = dnsSrv(ctx); if (e) return e; const z = ctx.d.win.dns.zones.find(x => lc(x.name) === lc(P.zonename || '')); if (!z) return { err: psError(ctx.name, 'La zone ' + P.zonename + ' est introuvable sur le serveur ' + ctx.d.name + '.', 'ObjectNotFound: (' + P.zonename + ':root/Microsoft/...) [Get-DnsServerResourceRecord], CimException', 'WIN32 9601,Get-DnsServerResourceRecord', ctx.text) }; let rs = z.records; if (P.name) rs = rs.filter(r => lc(r.name) === lc(P.name)); if (P.rrtype) rs = rs.filter(r => r.type === String(P.rrtype).toUpperCase()); if (P.name && !rs.length) return { err: psError(ctx.name, 'Impossible de trouver l’enregistrement ' + P.name + ' dans la zone ' + z.name + '.', 'ObjectNotFound: (' + P.name + ':root/Microsoft/...) [Get-DnsServerResourceRecord], CimException', 'WIN32 9714,Get-DnsServerResourceRecord', ctx.text) }; return { objs: rs.map(r => ({ __t: 'dnsrr', HostName: r.name, RecordType: r.type, Type: ({ A: 1, NS: 2, CNAME: 5, PTR: 12, SRV: 33, MX: 15, TXT: 16 })[r.type] || 0, Timestamp: 0, TimeToLive: '01:00:00', RecordData: r.data })) }; });
def('add-dnsserverresourcerecorda', { p: ['zonename', 'name', 'ipv4address', 'computername'], pos: [], sw: [] }, (ctx, P) => { const e = dnsSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Add-DnsServerResourceRecordA], CimException', 'WIN32 5,Add-DnsServerResourceRecordA', ctx.text) }; const z = ctx.d.win.dns.zones.find(x => lc(x.name) === lc(P.zonename || '')); if (!z) return { err: psError(ctx.name, 'La zone ' + P.zonename + ' est introuvable sur le serveur ' + ctx.d.name + '.', 'ObjectNotFound: (:) [Add-DnsServerResourceRecordA], CimException', 'WIN32 9601,Add-DnsServerResourceRecordA', ctx.text) }; z.records.push({ id: P.name + '|A', name: String(P.name), type: 'A', data: String(P.ipv4address) }); ctx.s.env.touch('dns'); return { objs: [], mutated: true }; });
def('remove-dnsserverresourcerecord', { p: ['zonename', 'name', 'rrtype', 'recorddata'], pos: [], sw: ['force'] }, (ctx, P) => { const e = dnsSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Remove-DnsServerResourceRecord], CimException', 'WIN32 5,Remove-DnsServerResourceRecord', ctx.text) }; const z = ctx.d.win.dns.zones.find(x => lc(x.name) === lc(P.zonename || '')); if (!z) return { err: psError(ctx.name, 'La zone est introuvable.', 'ObjectNotFound: (:) [Remove-DnsServerResourceRecord], CimException', 'WIN32 9601,Remove-DnsServerResourceRecord', ctx.text) }; const n0 = z.records.length; z.records = z.records.filter(r => !(lc(r.name) === lc(P.name) && (!P.rrtype || r.type === String(P.rrtype).toUpperCase()) && (!P.recorddata || r.data === String(P.recorddata)))); if (z.records.length === n0) return { err: psError(ctx.name, 'Impossible de trouver l’enregistrement.', 'ObjectNotFound: (:) [Remove-DnsServerResourceRecord], CimException', 'WIN32 9714,Remove-DnsServerResourceRecord', ctx.text) }; ctx.s.env.touch('dns'); return { objs: [], mutated: true }; });
def('get-dnsserverforwarder', {}, ctx => { const e = dnsSrv(ctx); if (e) return e; return { objs: [{ __t: 'dnsfwd', UseRootHint: true, Timeout: 3, EnableReordering: true, IPAddress: ctx.d.win.dns.forwarders.slice() }] }; });
def('set-dnsserverforwarder', { p: ['ipaddress'], pos: ['ipaddress'], sw: ['passthru'] }, (ctx, P) => { const e = dnsSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Set-DnsServerForwarder], CimException', 'WIN32 5,Set-DnsServerForwarder', ctx.text) }; ctx.d.win.dns.forwarders = listOf(P.ipaddress).map(String); ctx.s.env.touch('dns'); return { objs: [], mutated: true }; });
def('clear-dnsservercache', { p: [], sw: ['force'] }, ctx => { const e = dnsSrv(ctx); if (e) return e; return { objs: [] }; });
/* --- partages / fichiers --- */
def('get-smbshare', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => { const sh = ctx.d.win.shares || []; const all = W_.adminShares(ctx.d).map(x => ({ __t: 'share', Name: x.name, ScopeName: '*', Path: x.path, Description: x.desc })).concat(sh.map(x => ({ __t: 'share', Name: x.name, ScopeName: '*', Path: x.path, Description: x.comment || '' }))); if (P.name === undefined) { ctx.s.env.obs('shares:' + ctx.d.id, true); return { objs: all }; } const sel = listOf(P.name).map(String); const objs = all.filter(o => sel.some(n => wild(n, o.Name))); if (!objs.length) return { err: smbNotFound(ctx, sel[0]) }; return { objs }; });
def('get-smbshareaccess', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => { const sh = (ctx.d.win.shares || []).find(x => lc(x.name) === lc(P.name || '')); if (!sh) return { err: psError(ctx.name, 'Aucun partage SMB ne correspond au nom « ' + P.name + ' ».', 'ObjectNotFound: (' + P.name + ':String) [Get-SmbShareAccess], CimException', 'CmdletizationQuery_NotFound_Name,Get-SmbShareAccess', ctx.text) }; return { objs: (sh.perms || []).map(p => ({ __t: 'shareacc', Name: sh.name, ScopeName: '*', AccountName: p.who, AccessControlType: p.type === 'deny' ? 'Deny' : 'Allow', AccessRight: ({ Modify: 'Change', FullControl: 'Full', Read: 'Read', ReadAndExecute: 'Read' })[p.access] || p.access })) }; });
U.av('ps-smb-write', 'New-SmbShare / Remove-SmbShare / Grant-SmbShareAccess / Revoke-SmbShareAccess : paramètres, objets retournés et messages d’erreur reconstitués de mémoire (l’invite de confirmation de Remove-/Revoke- sans -Force est émulée : voir ps-confirm).');
const smbDenied = (ctx) => psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [' + ctx.name + '], CimException', 'Windows System Error 5,' + ctx.name, ctx.text);
const smbNotFound = (ctx, n) => psError(ctx.name, 'Aucun partage SMB ne correspond au nom « ' + n + ' ».', 'ObjectNotFound: (' + n + ':String) [' + ctx.name + '], CimException', 'CmdletizationQuery_NotFound_Name,' + ctx.name, ctx.text);
const smbRow = x => ({ __t: 'share', Name: x.name, ScopeName: '*', Path: x.path, Description: x.comment || '' });
def('new-smbshare', { p: ['name', 'path', 'description', 'fullaccess', 'changeaccess', 'readaccess', 'noaccess', 'folderenumerationmode'], pos: [], sw: [] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: smbDenied(ctx) };
  if (!P.name || !P.path) return { err: psError(ctx.name, 'Impossible de lier le paramètre : les paramètres Name et Path sont obligatoires.', 'InvalidArgument: (:) [' + ctx.name + '], ParameterBindingException', 'MissingMandatoryParameter,' + ctx.name, ctx.text) };
  const perms = []; const add = (list, access, type) => listOf(list).forEach(a => { const r = { who: W_.shareWho(a), access }; if (type) r.type = type; perms.push(r); });
  add(P.fullaccess, 'FullControl'); add(P.changeaccess, 'Modify'); add(P.readaccess, 'Read'); add(P.noaccess, 'FullControl', 'deny');
  const res = W_.shareCreate(ctx.s, String(P.name), String(P.path), { remark: P.description ? String(P.description) : '', perms });
  if (!res.ok) return { err: psError(ctx.name, res.code === 2118 ? 'Le nom est déjà partagé.' : 'Le chemin d’accès spécifié est introuvable.', 'InvalidArgument: (MSFT_SmbShare:ROOT/Microsoft/Windows/SMB/MSFT_SmbShare) [New-SmbShare], CimException', 'Windows System Error ' + res.code + ',New-SmbShare', ctx.text) };
  return { objs: [smbRow(res.share)], mutated: true };
});
def('remove-smbshare', { p: ['name'], pos: ['name'], sw: ['force'] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: smbDenied(ctx) };
  if (!W_.shareRemove(ctx.s, String(P.name || ''))) return { err: smbNotFound(ctx, P.name) };
  return { objs: [], mutated: true };
});
def('grant-smbshareaccess', { p: ['name', 'accountname', 'accessright', 'accesscontroltype'], pos: [], sw: ['force'] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: smbDenied(ctx) };
  const sh = (ctx.d.win.shares || []).find(x => lc(x.name) === lc(P.name || '')); if (!sh) return { err: smbNotFound(ctx, P.name) };
  const right = W_.shareRight(P.accessright || ''); if (!right) return { err: psError(ctx.name, 'Impossible de lier le paramètre « AccessRight ». Impossible de convertir la valeur « ' + (P.accessright || '') + ' » en type « Microsoft.PowerShell.Cmdletization.GeneratedTypes.SmbShare.ShareAccessRight ». Les valeurs autorisées sont : Full, Change, Read, Custom.', 'InvalidArgument: (:) [' + ctx.name + '], ParameterBindingException', 'CannotConvertArgumentNoMessage,' + ctx.name, ctx.text) };
  sh.perms = sh.perms || [];
  listOf(P.accountname).forEach(a => { const who = W_.shareWho(a); const ex = sh.perms.find(x => lc(x.who) === lc(who) && (x.type === 'deny') === (lc(P.accesscontroltype || 'allow') === 'deny')); if (ex) ex.access = right; else { const n = { who, access: right }; if (lc(P.accesscontroltype || '') === 'deny') n.type = 'deny'; sh.perms.push(n); } });
  ctx.s.env.touch('acl');
  return { objs: sh.perms.map(p => ({ __t: 'shareacc', Name: sh.name, ScopeName: '*', AccountName: p.who, AccessControlType: p.type === 'deny' ? 'Deny' : 'Allow', AccessRight: ({ Modify: 'Change', FullControl: 'Full', Read: 'Read' })[p.access] || p.access })), mutated: true };
});
def('revoke-smbshareaccess', { p: ['name', 'accountname'], pos: [], sw: ['force'] }, (ctx, P) => {
  if (!ctx.s.elevated) return { err: smbDenied(ctx) };
  const sh = (ctx.d.win.shares || []).find(x => lc(x.name) === lc(P.name || '')); if (!sh) return { err: smbNotFound(ctx, P.name) };
  const who = listOf(P.accountname).map(a => lc(W_.shareWho(a))); sh.perms = (sh.perms || []).filter(p => who.indexOf(lc(p.who)) < 0); ctx.s.env.touch('acl');
  return { objs: sh.perms.map(p => ({ __t: 'shareacc', Name: sh.name, ScopeName: '*', AccountName: p.who, AccessControlType: p.type === 'deny' ? 'Deny' : 'Allow', AccessRight: ({ Modify: 'Change', FullControl: 'Full', Read: 'Read' })[p.access] || p.access })), mutated: true };
});
/* --- IIS (modules WebAdministration / IISAdministration) --- */
U.av('ps-iis', 'Get-Website / Start-Website / Stop-Website / Get-WebBinding / Set-WebBinding / Get-IISSite / Start-IISSite / Stop-IISSite : colonnes (Name, ID, State, Physical Path, Bindings ; protocol, bindingInformation, sslFlags), PhysicalPath en %SystemDrive%, libellé « Started/Stopped » et messages d’erreur reconstitués de mémoire ; les liaisons multiples d’un site sont réduites à la première ligne.');
const iisSrv = (ctx) => { if (!ctx.d.win.iis) return { err: psError(ctx.name, 'Le terme «' + ctx.name + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + ctx.name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', ctx.text) }; return null; };
const iisFind = (ctx, n) => (ctx.d.win.iis.sites || []).find(x => lc(x.name) === lc(n || ''));
const iisBind = b => b.proto + ' ' + b.ip + ':' + b.port + ':' + (b.host || '');
const iisRow = (x, stateKey) => { const o = { Name: x.name, ID: x.id }; o[stateKey] = x.state === 'started' ? 'Started' : 'Stopped'; o.PhysicalPath = x.path.replace(/^C:\\inetpub/i, '%SystemDrive%\\inetpub'); o.Bindings = x.bindings.map(iisBind).join('\n'); Object.defineProperty(o, 'Physical Path', { value: o.PhysicalPath, enumerable: false }); return o; };
const iisNotFound = (ctx, n) => psError(ctx.name, 'Le site web « ' + n + ' » est introuvable.', 'ObjectNotFound: (' + n + ':String) [' + ctx.name + '], ItemNotFoundException', 'SiteNotFound,' + ctx.name, ctx.text);
const iisSites = (ctx, P, stateKey) => { const e = iisSrv(ctx); if (e) return e; let l = ctx.d.win.iis.sites || []; if (P.name) { const x = iisFind(ctx, P.name); if (!x) return { err: iisNotFound(ctx, P.name) }; l = [x]; } return { objs: l.map(x => iisRow(x, stateKey)), table: ['Name', 'ID', stateKey, 'Physical Path', 'Bindings'] }; };
const iisSetState = (ctx, P, state) => { const e = iisSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [' + ctx.name + '], UnauthorizedAccessException', 'UnauthorizedAccess,' + ctx.name, ctx.text) }; const x = iisFind(ctx, P.name); if (!x) return { err: iisNotFound(ctx, P.name) }; x.state = state; ctx.s.env.touch('iis'); return { objs: [], mutated: true }; };
def('get-website', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => iisSites(ctx, P, 'State'));
def('get-iissite', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => iisSites(ctx, P, 'Status'));
def('start-website', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => iisSetState(ctx, P, 'started'));
def('stop-website', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => iisSetState(ctx, P, 'stopped'));
def('start-iissite', { p: ['name'], pos: ['name'], sw: ['passthru'] }, (ctx, P) => iisSetState(ctx, P, 'started'));
def('stop-iissite', { p: ['name'], pos: ['name'], sw: ['confirm', 'passthru'] }, (ctx, P) => iisSetState(ctx, P, 'stopped'));
def('get-webbinding', { p: ['name', 'port', 'ip', 'hostheader', 'protocol'], pos: [], sw: [] }, (ctx, P) => {
  const e = iisSrv(ctx); if (e) return e; let sites = ctx.d.win.iis.sites || [];
  if (P.name) { const x = iisFind(ctx, P.name); if (!x) return { err: iisNotFound(ctx, P.name) }; sites = [x]; }
  const rows = []; sites.forEach(x => x.bindings.forEach(b => { if (P.port && +P.port !== +b.port) return; if (P.hostheader !== undefined && P.hostheader !== null && lc(P.hostheader) !== lc(b.host || '')) return; if (P.protocol && lc(P.protocol) !== b.proto) return; rows.push({ protocol: b.proto, bindingInformation: b.ip + ':' + b.port + ':' + (b.host || ''), sslFlags: b.proto === 'https' ? 0 : 0 }); }));
  return { objs: rows, table: ['protocol', 'bindingInformation', 'sslFlags'] };
});
def('set-webbinding', { p: ['name', 'bindinginformation', 'propertyname', 'value'], pos: [], sw: [] }, (ctx, P) => {
  const e = iisSrv(ctx); if (e) return e; if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Set-WebBinding], UnauthorizedAccessException', 'UnauthorizedAccess,Set-WebBinding', ctx.text) };
  const x = iisFind(ctx, P.name); if (!x) return { err: iisNotFound(ctx, P.name) };
  const bi = String(P.bindinginformation || '*:80:'); const b = x.bindings.find(y => (y.ip + ':' + y.port + ':' + (y.host || '')) === bi);
  if (!b) return { err: psError(ctx.name, 'Aucune liaison ne correspond à « ' + bi + ' » sur le site « ' + x.name + ' ».', 'ObjectNotFound: (' + bi + ':String) [Set-WebBinding], ItemNotFoundException', 'BindingNotFound,Set-WebBinding', ctx.text) };
  const pn = lc(P.propertyname || ''); const v = P.value === undefined || P.value === null ? '' : String(P.value);
  if (pn === 'hostheader') b.host = v; else if (pn === 'port') b.port = +v; else if (pn === 'ipaddress') b.ip = v; else return { err: psError(ctx.name, 'La propriété « ' + (P.propertyname || '') + ' » n’est pas prise en charge par cette émulation.', 'InvalidArgument: (:) [Set-WebBinding], ParameterBindingException', 'UnsupportedProperty,Set-WebBinding', ctx.text) };
  ctx.s.env.touch('iis'); return { objs: [], mutated: true };
});
U.av('ps-netadapter-admin', 'Enable-NetAdapter / Disable-NetAdapter : Enable s’exécute sans invite, Disable demande confirmation sans -Confirm:$false (voir ps-confirm) ; Get-NetAdapter affiche « Disabled » pour une carte désactivée (LinkSpeed 0 bps) — à confirmer par capture.');
const nicSet = (down) => (ctx, P) => {
  if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (MSFT_NetAdapter:ROOT/StandardCimv2/MSFT_NetAdapter) [' + ctx.name + '], CimException', 'Windows System Error 5,' + ctx.name, ctx.text) };
  const names = W_.ifaceNames(ctx.d).filter(n => !P.name || wild(P.name, n));
  if (!names.length) return { err: psError(ctx.name, 'Aucune carte réseau ne correspond aux critères « ' + (P.name || '') + ' ».', 'ObjectNotFound: (' + (P.name || '') + ':String) [' + ctx.name + '], CimJobException', 'CmdletizationQuery_NotFound_Name,' + ctx.name, ctx.text) };
  names.forEach(n => { const i = ctx.d.ifaces[n]; i.adminDown = down; if (!down && i.dhcp) N.dhcpRenew(ctx.W, ctx.d.id, n); });
  ctx.s.env.advance(2); ctx.s.env.touch('nic');
  return { objs: P.passthru ? names.map(n => ({ __t: 'adapter', Name: n, InterfaceDescription: W_.nicDesc, ifIndex: 6 + W_.ifaceNames(ctx.d).indexOf(n), Status: down ? 'Disabled' : (N.linkUp(ctx.W, ctx.d, n) ? 'Up' : 'Disconnected'), MacAddress: E.macDash(ctx.d.ifaces[n].mac), LinkSpeed: down || !N.linkUp(ctx.W, ctx.d, n) ? '0 bps' : '1 Gbps' })) : [], mutated: true };
};
def('enable-netadapter', { p: ['name'], pos: ['name'], sw: ['passthru', 'confirm'] }, nicSet(false));
def('disable-netadapter', { p: ['name'], pos: ['name'], sw: ['passthru', 'confirm'] }, nicSet(true));
def('get-childitem', { p: ['path', 'filter', 'include'], pos: ['path', 'filter'], sw: ['recurse', 'force', 'file', 'directory'] }, (ctx, P) => {
  const s = ctx.s; let p = W_.normPath(s.cwd, String(P.path || '.')), last = '';
  if (/[*?][^\\]*$/.test(p)) { last = p.slice(p.lastIndexOf('\\') + 1); p = p.slice(0, p.lastIndexOf('\\')) || p; if (/^[A-Za-z]:$/.test(p)) p += '\\'; }   /* joker sur le dernier élément : D:\Pilotes\*.inf */
  const pats = [last, P.filter].filter(Boolean).map(String), inc = P.include === undefined ? null : [].concat(P.include).map(String);   /* -Include (une liste) n'agit qu'avec -Recurse ou un joker, comme le vrai */
  const keep = x => pats.every(q => wild(q, x.Name)) && (!inc || ((P.recurse || last) && inc.some(q => wild(q, x.Name)))) && !(P.file && x.Mode[0] === 'd') && !(P.directory && x.Mode[0] !== 'd'); let node = W_.dirNode(ctx.W, ctx.d, p);
  if (!node && !last && p.lastIndexOf('\\') > 1) { const up = W_.dirNode(ctx.W, ctx.d, p.slice(0, p.lastIndexOf('\\')) + (p.lastIndexOf('\\') === 2 ? '\\' : '')), nm = p.slice(p.lastIndexOf('\\') + 1); if (up && [...up.files.keys()].some(n => lc(n) === lc(nm))) { pats.push(nm); node = up; } }   /* chemin d'un fichier : une seule ligne */
  if (!node) return { err: psError(ctx.name, 'Impossible de trouver le chemin d’accès « ' + p + ' », car il n’existe pas.', 'ObjectNotFound: (' + p + ':String) [Get-ChildItem], ItemNotFoundException', 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand', ctx.text) };
  if (!(W_.localRights(ctx.W, ctx.d, node.name) & 1)) return { err: psError(ctx.name, 'Accès au chemin d’accès « ' + p + ' » refusé.', 'PermissionDenied: (' + p + ':String) [Get-ChildItem], UnauthorizedAccessException', 'DirUnauthorizedAccessError,Microsoft.PowerShell.Commands.GetChildItemCommand', ctx.text) };
  const list = nd => [...nd.dirs].sort().map(n => ({ __t: 'item', Mode: 'd-----', LastWriteTime: W_.dirDate(ctx.W, ctx.d, nd.name.replace(/\\$/, '') + '\\' + n), Length: '', Name: n, FullName: nd.name.replace(/\\$/, '') + '\\' + n, __dir: nd.name }))
    .concat([...nd.files.keys()].sort().map(n => ({ __t: 'item', Mode: '-a----', LastWriteTime: nd.files.get(n).date, Length: nd.files.get(n).size, Name: n, FullName: nd.name.replace(/\\$/, '') + '\\' + n, __dir: nd.name })));
  /* -Recurse : un tableau par dossier, un dossier illisible donne une erreur sans arrêter le parcours */
  const rows = [], errLines = []; const walk = nd => { list(nd).filter(keep).forEach(x => rows.push(x)); if (P.recurse) [...nd.dirs].sort().forEach(n => { const c = W_.dirNode(ctx.W, ctx.d, nd.name.replace(/\\$/, '') + '\\' + n); if (!c) return; if (!(W_.localRights(ctx.W, ctx.d, c.name) & 1)) { errLines.push(...psError(ctx.name, 'L’accès au chemin d’accès « ' + c.name + ' » est refusé.', 'PermissionDenied: (' + c.name + ':String) [Get-ChildItem], UnauthorizedAccessException', 'DirUnauthorizedAccessError,Microsoft.PowerShell.Commands.GetChildItemCommand', ctx.text)); return; } walk(c); }); }; walk(node);
  return { objs: rows, errLines, head: '    Répertoire : ' + node.name, table: ['Mode', 'LastWriteTime', 'Length', 'Name'], fmt: { LastWriteTime: v => E.frDate(v) + '   ' + E.frTime(v).slice(0, 5) } };
});
def('get-content', { p: ['path'], pos: ['path'], sw: [] }, (ctx, P) => { const path = W_.normPath(ctx.s.cwd, String(P.path || '')); const x = ctx.s.readFile(path); if (x.err === 'denied') return { err: psError(ctx.name, 'Accès au chemin d’accès « ' + path + ' » refusé.', 'PermissionDenied: (' + path + ':String) [Get-Content], UnauthorizedAccessException', 'GetContentReaderUnauthorizedAccessError,Microsoft.PowerShell.Commands.GetContentCommand', ctx.text) }; if (x.err) return { err: psError(ctx.name, 'Impossible de trouver le chemin d’accès « ' + path + ' », car il n’existe pas.', 'ObjectNotFound: (' + path + ':String) [Get-Content], ItemNotFoundException', 'PathNotFound,Microsoft.PowerShell.Commands.GetContentCommand', ctx.text) }; return { objs: x.text.replace(/\r\n$/, '').split(/\r?\n/) }; });
def('set-location', { p: ['path'], pos: ['path'], sw: [] }, (ctx, P) => { const p = W_.normPath(ctx.s.cwd, String(P.path || '')); const node = W_.dirNode(ctx.W, ctx.d, p); if (!node) return { err: psError(ctx.name, 'Impossible de trouver le chemin d’accès « ' + p + ' », car il n’existe pas.', 'ObjectNotFound: (' + p + ':String) [Set-Location], ItemNotFoundException', 'PathNotFound,Microsoft.PowerShell.Commands.SetLocationCommand', ctx.text) }; ctx.s.cwd = node.name.length === 2 ? node.name + '\\' : node.name; return { objs: [] }; });
def('get-location', {}, ctx => ({ objs: [], head: '', raw: ['', 'Path', '----', ctx.s.cwd, ''] }));
def('test-path', { p: ['path'], pos: ['path'], sw: [] }, (ctx, P) => { const p = W_.normPath(ctx.s.cwd, String(P.path || '')); const node = W_.dirNode(ctx.W, ctx.d, p); if (node) return { objs: [true] }; const dp = p.slice(0, p.lastIndexOf('\\')); const n = W_.dirNode(ctx.W, ctx.d, dp); const name = p.slice(p.lastIndexOf('\\') + 1); return { objs: [!!(n && [...n.files.keys()].some(f => lc(f) === lc(name)))] }; });
def('get-date', { p: ['format'], sw: [] }, (ctx, P) => { const dt = ctx.W.nowOf(ctx.d.id); if (P.format) return { objs: [String(P.format).replace(/yyyy/g, dt.getUTCFullYear()).replace(/MM/g, U.pad2(dt.getUTCMonth() + 1)).replace(/dd/g, U.pad2(dt.getUTCDate())).replace(/HH/g, U.pad2(dt.getUTCHours())).replace(/mm/g, U.pad2(dt.getUTCMinutes())).replace(/ss/g, U.pad2(dt.getUTCSeconds()))] }; return { objs: [dt] }; });
def('write-output', { p: [], sw: [] }, (ctx, P) => ({ objs: P.__pos.length ? P.__pos : ctx.input }));
def('write-host', { p: ['foregroundcolor', 'backgroundcolor', 'separator'], sw: ['nonewline'] }, (ctx, P) => ({ objs: [], raw: [P.__pos.map(x => fmtVal(x)).join(' ')] }));
def('clear-host', {}, ctx => ({ objs: [], clear: true }));
def('get-process', { p: ['name'], pos: ['name'], sw: [] }, (ctx, P) => { const base = [['svchost', 880], ['explorer', 4120], ['powershell', 5132], ['lsass', 704], ['services', 692], ['winlogon', 612]]; if (ctx.d.malware && ctx.d.malware.image) base.push([ctx.d.malware.image.replace(/\.exe$/, ''), 6644]); return { objs: base.filter(b => !P.name || wild(P.name, b[0])).map((b, i) => ({ __t: 'process', Handles: 200 + i * 37, 'NPM(K)': 12, 'PM(K)': 8400 + i * 900, 'WS(K)': 21000 + i * 1300, 'CPU(s)': (0.2 + i * 0.7).toFixed(2), Id: b[1], SI: 1, ProcessName: b[0] })) }; });
def('restart-computer', { p: ['computername'], sw: ['force', 'wait'] }, (ctx, P) => { if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (:) [Restart-Computer], UnauthorizedAccessException', 'RestartComputerFailed,Microsoft.PowerShell.Commands.RestartComputerCommand', ctx.text) }; SIM.steps.reboot(ctx.W, { dev: ctx.d.id }); ctx.s.env.touch('reboot'); return { objs: [], mutated: true, impact: 'reboot' }; });
def('get-help', { p: [], sw: [] }, ctx => ({ objs: [], raw: ['', 'NOM', '    ' + (ctx.args0 || ''), '', 'SYNOPSIS', '    L’aide en ligne n’est pas disponible dans cette simulation.', ''] }));
/* --- Active Directory : moindre privilège (chapitre 13, src/engine/36-ad-priv.js) ---------------------------------------------
   Identité : une console ouverte par « runas /user:… » agit avec le jeton du compte demandé (s.runas), pas avec celui de la session. */
U.av('ps-adpriv-output', 'Get-ADObject (racine du domaine, ms-DS-MachineAccountQuota), Get-/New-/Set-ADFineGrainedPasswordPolicy, Add-ADFineGrainedPasswordPolicySubject, Get-ADUserResultantPasswordPolicy et New-ADComputer : propriétés et ordre reconstitués de mémoire (liste alphabétique, TimeSpan « 90.00:00:00 »), à comparer avec un Windows Server 2022 réel. Valeurs par défaut d’une PSO créée sans paramètre : celles de la stratégie du domaine dans le simulateur, non vérifiées.');
const PR = SIM.adPriv;
const idSam = ctx => (ctx.s.runas ? ctx.s.runas.user : W_.sessionUser(ctx.d));
const idTok = (ctx, A) => (ctx.s.runas ? W_.runasToken(ctx.W, ctx.s.runas, A) : W_.token(ctx.W, ctx.d));
/* administrateur du domaine (jeton de la console) ; sur le contrôleur, une console sans runas est celle de l'administrateur */
const adAdmin = (ctx, A) => (!ctx.s.runas && ctx.d.win.ad) || PR.isAdmin(A, idTok(ctx, A));
const adDenied = (ctx, obj) => ({ err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (' + (obj || '') + ':ADObject) [' + ctx.name + '], UnauthorizedAccessException', 'ActiveDirectoryServer:5,Microsoft.ActiveDirectory.Management.Commands.' + ctx.name.replace(/-/g, ''), ctx.text) });
const adNotFound = (ctx, id, kind) => ({ err: psError(ctx.name, 'Impossible de trouver un objet avec l’identité : « ' + id + ' ».', 'ObjectNotFound: (' + id + ':' + (kind || 'ADObject') + ') [' + ctx.name + '], ADIdentityNotFoundException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.' + ctx.name.replace(/-/g, ''), ctx.text) });
const adCtx = ctx => { const rs = needRole(ctx, 'ad'); if (rs) return { err: rs }; const dd = adDev(ctx); if (!dd) return { err: adErrServer(ctx) }; return { A: dd.dev.win.ad, dev: dd.dev }; };
const idOf = v => (v && typeof v === 'object' ? v.Name || v.SamAccountName || v.DistinguishedName : v);
const tsDays = d => (d > 0 ? d + '.00:00:00' : '00:00:00');
const tsMin = m => { m = +m || 0; const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60; return (d ? d + '.' : '') + String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':00'; };
/* « 90.00:00:00 » / « 90 » → jours ; « 00:30:00 » → minutes */
const parseTs = (v, unit) => { const s = String(v).trim(); let m = s.match(/^(\d+)$/); if (m) return unit === 'min' ? +m[1] * 1440 : +m[1]; m = s.match(/^(?:(\d+)\.)?(\d{1,2}):(\d{2})(?::(\d{2}))?$/); if (!m) return null; const min = (+(m[1] || 0)) * 1440 + (+m[2]) * 60 + (+m[3]); return unit === 'min' ? min : Math.floor(min / 1440); };
const psoDn = (A, p) => 'CN=' + p.name + ',CN=Password Settings Container,CN=System,' + PR.root(A);
const subjectDn = (A, x) => { const gr = A.groups.find(g2 => lc(g2.name) === lc(x)); if (gr) return 'CN=' + gr.name + ',' + gr.ou; const u = AD.userOf(A, x); return u ? 'CN=' + u.name + ',' + u.ou : x; };
const psoObj = (A, p) => ({ __t: 'pso', AppliesTo: (p.appliesTo || []).map(x => subjectDn(A, x)), ComplexityEnabled: p.complexity !== false, DistinguishedName: psoDn(A, p), LockoutDuration: tsMin(p.lockoutDurationMin), LockoutObservationWindow: tsMin(p.lockoutWindowMin), LockoutThreshold: p.lockoutThreshold || 0, MaxPasswordAge: tsDays(p.maxPwdAgeDays), MinPasswordAge: tsDays(p.minPwdAgeDays), MinPasswordLength: p.minPwdLen, Name: p.name, ObjectClass: 'msDS-PasswordSettings', ObjectGUID: [U.hash8(p.name), U.hash8(p.name + 'a').slice(0, 4), U.hash8(p.name + 'b').slice(0, 4), U.hash8(p.name + 'c').slice(0, 4), U.hash8(p.name + 'd') + U.hash8(p.name + 'e').slice(0, 4)].join('-'), PasswordHistoryCount: p.history || 0, Precedence: p.precedence, ReversibleEncryptionEnabled: false });
const psoArgs = ['name', 'precedence', 'minpasswordlength', 'maxpasswordage', 'minpasswordage', 'complexityenabled', 'passwordhistorycount', 'lockoutthreshold', 'lockoutduration', 'lockoutobservationwindow', 'reversibleencryptionenabled', 'displayname', 'description', 'protectedfromaccidentaldeletion', 'server'];
/* applique les paramètres de PSO ; renvoie un message d'erreur ou null */
function psoApply(p, P) {
  const num = (k, f) => { if (P[k] === undefined) return null; const v = parseInt(P[k], 10); if (!isFinite(v) || v < 0) return 'valeur invalide pour -' + k; p[f] = v; return null; };
  const e = num('precedence', 'precedence') || num('minpasswordlength', 'minPwdLen') || num('passwordhistorycount', 'history') || num('lockoutthreshold', 'lockoutThreshold'); if (e) return e;
  if (P.precedence !== undefined && !(p.precedence > 0)) return 'la précédence doit être un entier strictement positif';
  if (P.complexityenabled !== undefined) p.complexity = !!P.complexityenabled && !/^(\$?false|0)$/i.test(String(P.complexityenabled));
  for (const [k, f, unit] of [['maxpasswordage', 'maxPwdAgeDays', 'day'], ['minpasswordage', 'minPwdAgeDays', 'day'], ['lockoutduration', 'lockoutDurationMin', 'min'], ['lockoutobservationwindow', 'lockoutWindowMin', 'min']]) { if (P[k] === undefined) continue; const v = parseTs(P[k], unit); if (v === null) return 'valeur de durée invalide pour -' + k; p[f] = v; }
  return null;
}
const badArg = (ctx, msg) => ({ err: psError(ctx.name, 'Impossible de valider l’argument : ' + msg + '.', 'InvalidData: (:) [' + ctx.name + '], ParameterBindingValidationException', 'ParameterArgumentValidationError,Microsoft.ActiveDirectory.Management.Commands.' + ctx.name.replace(/-/g, ''), ctx.text) });
def('get-adobject', { p: ['identity', 'properties', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const id = String(idOf(P.identity) || '');
  if (!id) return { err: psError(ctx.name, 'Impossible de lier le paramètre « Filter » ou « Identity ».', 'InvalidArgument: (:) [Get-ADObject], ParameterBindingException', 'MissingParameter', ctx.text) };
  const props = listOf(P.properties).map(String); const want = k => props.some(x => x === '*' || lc(x) === lc(k));
  if (lc(id) === lc(PR.root(A))) { const o = { __t: 'adobject', DistinguishedName: PR.root(A) }; if (want('ms-DS-MachineAccountQuota')) o['ms-DS-MachineAccountQuota'] = PR.quota(A); Object.assign(o, { Name: A.domain.split('.')[0], ObjectClass: 'domainDNS', ObjectGUID: [U.hash8(A.domain), U.hash8(A.domain + 'a').slice(0, 4), U.hash8(A.domain + 'b').slice(0, 4), U.hash8(A.domain + 'c').slice(0, 4), U.hash8(A.domain + 'd') + U.hash8(A.domain + 'e').slice(0, 4)].join('-') }); return { objs: [o] }; }
  const ou = A.ous.find(o => lc(o.dn) === lc(id)); if (ou) return { objs: [{ __t: 'adobject', DistinguishedName: ou.dn, Name: ou.dn.split(',')[0].replace(/^OU=/i, ''), ObjectClass: 'organizationalUnit', ObjectGUID: U.hash8(ou.dn) }] };
  return adNotFound(ctx, id);
});
/* Get-ADDomain : sous-ensemble des propriétés (celles que le chapitre « moindre privilège » fait lire : conteneur des ordinateurs après redircmp). */
U.av('ps-addomain-format', 'Get-ADDomain : sous-ensemble des propriétés (ComputersContainer, DistinguishedName, DNSRoot, Name, NetBIOSName, ObjectClass, PDCEmulator, UsersContainer) ; le vrai cmdlet en affiche une trentaine (DomainMode, Forest, RIDMaster, QuotasContainer…). Ordre alphabétique et libellés reconstitués de mémoire, à valider par capture.');
def('get-addomain', { p: ['identity', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const id = String(idOf(P.identity) || '');
  if (id && lc(id) !== lc(A.domain) && lc(id) !== lc(A.netbios) && lc(id) !== lc(PR.root(A))) return adNotFound(ctx, id, 'ADDomain');
  const dcName = (AD.dcs(ctx.W, A.domain).find(AD.isPdc) || c.dev).name;
  return { objs: [{ __t: 'addomain', ComputersContainer: PR.computersContainer(A), DistinguishedName: PR.root(A), DNSRoot: A.domain, Name: A.domain.split('.')[0], NetBIOSName: A.netbios, ObjectClass: 'domainDNS', PDCEmulator: dcName + '.' + A.domain, UsersContainer: 'CN=Users,' + PR.root(A) }] };
});
/* ms-DS-MachineAccountQuota : Set-ADDomain -Replace @{…} ou Set-ADObject <racine> -Replace @{…} */
const setQuota = (ctx, P, A) => {
  const h = P.replace && typeof P.replace === 'object' ? P.replace : null; if (!h) return { objs: [], mutated: false };
  const k = Object.keys(h).find(x => lc(x.replace(/["']/g, '')) === 'ms-ds-machineaccountquota'); if (!k) return { objs: [], mutated: false };
  if (!adAdmin(ctx, A)) return adDenied(ctx, PR.root(A));
  const v = parseInt(String(h[k]).replace(/["']/g, ''), 10); if (!isFinite(v) || v < 0) return badArg(ctx, 'ms-DS-MachineAccountQuota');
  A.machineQuota = v; ctx.s.env.touch('adquota'); return { objs: [], mutated: true };
};
def('set-addomain', { p: ['identity', 'replace', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => { const c = adCtx(ctx); if (c.err) return c; const id = String(idOf(P.identity) || ''); if (lc(id) !== lc(c.A.domain) && lc(id) !== lc(c.A.netbios) && lc(id) !== lc(PR.root(c.A))) return adNotFound(ctx, id, 'ADDomain'); return setQuota(ctx, P, c.A); });
def('set-adobject', { p: ['identity', 'replace', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => { const c = adCtx(ctx); if (c.err) return c; const id = String(idOf(P.identity) || ''); if (lc(id) !== lc(PR.root(c.A))) return adNotFound(ctx, id); return setQuota(ctx, P, c.A); });
/* New-ADComputer : la création passe par le droit délégué sur le conteneur, sinon par le quota (jeton de la console, runas compris).
   Toute réponse tranchée (créé, refus de droit ou de quota) est une observation du cahier de tests : joinright:<poste>:<compte>. */
U.av('ps-newadcomputer-refus', 'New-ADComputer refusé faute de droit et de quota : message, catégorie et identifiant d’erreur reconstitués (code 8557, quota de comptes ordinateur dépassé), à relever sur un domaine réel avec ms-DS-MachineAccountQuota = 0 et un compte sans délégation.');
def('new-adcomputer', { p: ['name', 'path', 'samaccountname', 'enabled', 'description', 'server'], pos: ['name'], sw: ['passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const name = String(P.name || '').replace(/\$$/, '');
  if (!name) return { err: psError(ctx.name, 'Impossible de lier l’argument au paramètre « Name », car il s’agit d’une chaîne vide.', 'InvalidData: (:) [New-ADComputer], ParameterBindingValidationException', 'ParameterArgumentValidationErrorEmptyStringNotAllowed,Microsoft.ActiveDirectory.Management.Commands.NewADComputer', ctx.text) };
  const sam = idSam(ctx); const dn = P.path ? String(P.path) : PR.computersContainer(A); const obs = ok => ctx.s.env.obs('joinright:' + ctx.d.id + ':' + lc(sam), ok);
  if (!PR.containerExists(A, dn)) return adNotFound(ctx, dn);
  if (AD.compOf(A, name)) return { err: psError(ctx.name, U.av('ps-newadcomputer-exists', 'Le compte spécifié existe déjà'), 'ResourceExists: (CN=' + name + ',' + dn + ':String) [New-ADComputer], ADIdentityAlreadyExistsException', 'ActiveDirectoryServer:1316,Microsoft.ActiveDirectory.Management.Commands.NewADComputer', ctx.text) };
  const r = (!ctx.s.runas && ctx.d.win.ad) ? Object.assign({ obj: (() => { const o = { name, ou: dn, enabled: true }; A.computers.push(o); ctx.W.touch('adcomputer'); return o; })() }, { ok: true, via: 'admin' }) : PR.createComputer(ctx.W, A, sam, name, dn);
  if (!r.ok) { obs(true); return { err: psError(ctx.name, 'Le nombre maximal de comptes d’ordinateurs que vous êtes autorisé à créer dans ce domaine a été dépassé', 'NotSpecified: (CN=' + name + ',' + dn + ':String) [New-ADComputer], ADException', 'ActiveDirectoryServer:8557,Microsoft.ActiveDirectory.Management.Commands.NewADComputer', ctx.text) }; }
  ctx.s.env.touch('adcomputer'); obs(true);   /* observation APRÈS la mutation : sinon elle date d'avant l'état réparé */
  return { objs: P.passthru ? [{ __t: 'adcomputer', DistinguishedName: 'CN=' + name + ',' + dn, DNSHostName: null, Enabled: true, Name: name, ObjectClass: 'computer', SamAccountName: name + '$' }] : [], mutated: true };
});
/* PSO */
const findPso = (A, v) => PR.pso(A, String(idOf(v) || '').replace(/^CN=([^,]+),.*$/i, '$1'));
def('get-adfinegrainedpasswordpolicy', { p: ['identity', 'filter', 'properties', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A;
  if (P.identity !== undefined) { const p = findPso(A, P.identity); if (!p) return adNotFound(ctx, idOf(P.identity), 'ADFineGrainedPasswordPolicy'); return { objs: [psoObj(A, p)] }; }
  if (P.filter === undefined) return { err: psError(ctx.name, 'Impossible de lier le paramètre « Filter » ou « Identity ».', 'InvalidArgument: (:) [Get-ADFineGrainedPasswordPolicy], ParameterBindingException', 'MissingParameter', ctx.text) };
  return { objs: PR.psos(A).slice().sort((a, b) => a.precedence - b.precedence).map(p => psoObj(A, p)) };
});
def('new-adfinegrainedpasswordpolicy', { p: psoArgs, pos: ['name'], sw: ['passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; if (!adAdmin(ctx, A)) return adDenied(ctx);
  const name = String(P.name || ''); if (!name) return badArg(ctx, 'le paramètre -Name est obligatoire');
  if (P.precedence === undefined) return badArg(ctx, 'le paramètre -Precedence est obligatoire');
  if (PR.pso(A, name)) return { err: psError(ctx.name, U.av('ps-pso-exists', 'Un objet portant ce nom existe déjà'), 'ResourceExists: (' + name + ':String) [New-ADFineGrainedPasswordPolicy], ADIdentityAlreadyExistsException', 'ActiveDirectoryServer:8305,Microsoft.ActiveDirectory.Management.Commands.NewADFineGrainedPasswordPolicy', ctx.text) };
  const pol = AD.passwordPolicy(ctx.W, A);
  const p = { name, precedence: 0, minPwdLen: pol.minPwdLen, complexity: pol.complexity !== false, maxPwdAgeDays: pol.maxPwdAgeDays, minPwdAgeDays: pol.minPwdAgeDays, history: pol.history, lockoutThreshold: pol.lockoutThreshold, lockoutDurationMin: pol.lockoutDurationMin, lockoutWindowMin: pol.lockoutWindowMin, appliesTo: [] };
  const e = psoApply(p, P); if (e) return badArg(ctx, e);
  A.psos = PR.psos(A).concat([p]); ctx.s.env.touch('pso'); return { objs: P.passthru ? [psoObj(A, p)] : [], mutated: true };
});
def('set-adfinegrainedpasswordpolicy', { p: ['identity'].concat(psoArgs.filter(x => x !== 'name')), pos: ['identity'], sw: ['passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const p = findPso(A, P.identity); if (!p) return adNotFound(ctx, idOf(P.identity), 'ADFineGrainedPasswordPolicy');
  if (!adAdmin(ctx, A)) return adDenied(ctx, p.name); const e = psoApply(p, P); if (e) return badArg(ctx, e); ctx.s.env.touch('pso'); return { objs: P.passthru ? [psoObj(A, p)] : [], mutated: true };
});
def('add-adfinegrainedpasswordpolicysubject', { p: ['identity', 'subjects', 'server'], pos: ['identity', 'subjects'], sw: [] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const p = findPso(A, P.identity); if (!p) return adNotFound(ctx, idOf(P.identity), 'ADFineGrainedPasswordPolicy');
  if (!adAdmin(ctx, A)) return adDenied(ctx, p.name);
  const subs = listOf(P.subjects).map(x => String(idOf(x)));
  for (const s of subs) { if (!A.groups.some(g2 => lc(g2.name) === lc(s)) && !AD.userOf(A, s)) return adNotFound(ctx, s, 'ADPrincipal'); }
  p.appliesTo = p.appliesTo || []; subs.forEach(s => { const gr = A.groups.find(g2 => lc(g2.name) === lc(s)); const nm = gr ? gr.name : AD.userOf(A, s).sam; if (!p.appliesTo.some(x => lc(x) === lc(nm))) p.appliesTo.push(nm); });
  ctx.s.env.touch('pso'); return { objs: [], mutated: true };
});
def('remove-adfinegrainedpasswordpolicy', { p: ['identity', 'confirm', 'server'], pos: ['identity'], sw: ['confirm'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const p = findPso(A, P.identity); if (!p) return adNotFound(ctx, idOf(P.identity), 'ADFineGrainedPasswordPolicy');
  if (!adAdmin(ctx, A)) return adDenied(ctx, p.name);
  A.psos = PR.psos(A).filter(x => x !== p); ctx.s.env.touch('pso'); return { objs: [], mutated: true };
});
/* PSO résultante : rien quand c'est la stratégie du domaine qui s'applique. Observation pso:<poste>:<compte> pour la vérification. */
def('remove-adfinegrainedpasswordpolicysubject', { p: ['identity', 'subjects', 'confirm', 'server'], pos: ['identity', 'subjects'], sw: ['confirm'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const p = findPso(A, P.identity); if (!p) return adNotFound(ctx, idOf(P.identity), 'ADFineGrainedPasswordPolicy');
  if (!adAdmin(ctx, A)) return adDenied(ctx, p.name);
  const subs = listOf(P.subjects).map(x => String(idOf(x))); const left = (p.appliesTo || []).filter(x => !subs.some(s => lc(s) === lc(x))); if (left.length === (p.appliesTo || []).length) return adNotFound(ctx, subs.join(','), 'ADPrincipal');
  p.appliesTo = left; ctx.s.env.touch('pso'); return { objs: [], mutated: true };
});
U.av('ps-adremove-confirm', 'Remove-ADComputer, Remove-ADGroupMember et Remove-ADFineGrainedPasswordPolicy demandent confirmation (documentation Microsoft : -Confirm:$false pour l’éviter) ; opération « Set » ou « Remove » et nom distinctif de la cible de mémoire, à comparer avec un Windows Server réel. Remove-ADFineGrainedPasswordPolicySubject : confirmation non émulée.');
def('remove-adcomputer', { p: ['identity', 'confirm', 'server'], pos: ['identity'], sw: ['confirm'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const id = String(idOf(P.identity) || '').replace(/\$$/, ''); const cm = AD.compOf(A, id); if (!cm) return adNotFound(ctx, id, 'ADComputer');
  if (!adAdmin(ctx, A)) return adDenied(ctx, id); if (cm.dc) return { err: psError(ctx.name, 'Le contrôleur de domaine ne peut pas être supprimé de cette façon.', 'PermissionDenied: (' + id + ':ADComputer) [Remove-ADComputer], ADException', 'ActiveDirectoryServer:8453,Microsoft.ActiveDirectory.Management.Commands.RemoveADComputer', ctx.text) };
  A.computers = A.computers.filter(x => x !== cm); ctx.s.env.touch('adcomputer'); return { objs: [], mutated: true };
});
def('remove-adgroupmember', { p: ['identity', 'members', 'confirm', 'server'], pos: ['identity', 'members'], sw: ['confirm'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const grp = A.groups.find(x => lc(x.name) === lc(idOf(P.identity))); if (!grp) return adNotFound(ctx, idOf(P.identity), 'ADGroup');
  if (!adAdmin(ctx, A)) return adDenied(ctx, grp.name);
  for (const m of listOf(P.members)) { const nm = String(idOf(m)); const i = (grp.members || []).findIndex(x => lc(x) === lc(nm)); if (i < 0) return { err: psError(ctx.name, 'Le membre spécifié n’est pas membre du groupe : « ' + nm + ' ».', 'ObjectNotFound: (' + nm + ':ADPrincipal) [Remove-ADGroupMember], ADException', 'ActiveDirectoryServer:1387,Microsoft.ActiveDirectory.Management.Commands.RemoveADGroupMember', ctx.text) }; grp.members.splice(i, 1); }
  ctx.s.env.touch('member'); return { objs: [], mutated: true };
});
def('get-aduserresultantpasswordpolicy', { p: ['identity', 'server'], pos: ['identity'], sw: [] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; const id = String(idOf(P.identity) || ''); const u = AD.userOf(A, id); if (!u) return adNotFound(ctx, id, 'ADUser');
  const p = PR.resultant(ctx.W, A, u.sam); ctx.s.env.obs('pso:' + ctx.d.id + ':' + lc(u.sam), true); return { objs: p ? [psoObj(A, p)] : [] };
});
/* création d'objets de l'annuaire (mise en place du chapitre 13) : mêmes règles que la console graphique (src/ui/67-app-aduc.js) */
const parentOk = (A, path) => PR.containerExists(A, path) || lc(path) === lc(PR.root(A));
def('new-adorganizationalunit', { p: ['name', 'path', 'description', 'protectedfromaccidentaldeletion', 'server'], pos: ['name'], sw: ['passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; if (!adAdmin(ctx, A)) return adDenied(ctx);
  const name = String(P.name || ''); const path = String(P.path || PR.root(A)); if (!name) return badArg(ctx, 'le paramètre -Name est obligatoire');
  if (!parentOk(A, path)) return adNotFound(ctx, path);
  const dn = 'OU=' + name + ',' + path;
  if (A.ous.some(o => lc(o.dn) === lc(dn))) return { err: psError(ctx.name, 'Un objet portant ce nom existe déjà', 'ResourceExists: (' + dn + ':String) [New-ADOrganizationalUnit], ADException', 'ActiveDirectoryServer:8305,Microsoft.ActiveDirectory.Management.Commands.NewADOrganizationalUnit', ctx.text) };
  A.ous.push({ dn, block: false }); ctx.s.env.touch('adou'); return { objs: P.passthru ? [{ __t: 'ou', DistinguishedName: dn, Name: name }] : [], mutated: true };
});
def('new-adgroup', { p: ['name', 'samaccountname', 'groupscope', 'groupcategory', 'path', 'description', 'server'], pos: ['name'], sw: ['passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; if (!adAdmin(ctx, A)) return adDenied(ctx);
  const name = String(P.name || ''); if (!name) return badArg(ctx, 'le paramètre -Name est obligatoire');
  const sc = { global: 'Global', domainlocal: 'DomainLocal', universal: 'Universal' }[lc(P.groupscope || '')]; if (!sc) return badArg(ctx, 'le paramètre -GroupScope est obligatoire (DomainLocal, Global ou Universal)');
  const path = String(P.path || 'CN=Users,' + PR.root(A)); if (!parentOk(A, path)) return adNotFound(ctx, path);
  if (A.groups.some(x => lc(x.name) === lc(name))) return { err: psError(ctx.name, 'Le compte spécifié existe déjà', 'ResourceExists: (CN=' + name + ',' + path + ':String) [New-ADGroup], ADIdentityAlreadyExistsException', 'ActiveDirectoryServer:1317,Microsoft.ActiveDirectory.Management.Commands.NewADGroup', ctx.text) };
  A.groups.push({ name, scope: sc, ou: path, members: [] }); ctx.s.env.touch('adgroup'); return { objs: P.passthru ? [{ __t: 'adgroup', DistinguishedName: 'CN=' + name + ',' + path, Name: name, GroupScope: sc }] : [], mutated: true };
});
def('new-aduser', { p: ['name', 'samaccountname', 'userprincipalname', 'path', 'accountpassword', 'enabled', 'givenname', 'surname', 'description', 'changepasswordatlogon', 'server'], pos: ['name'], sw: ['passthru'] }, (ctx, P) => {
  const c = adCtx(ctx); if (c.err) return c; const A = c.A; if (!adAdmin(ctx, A)) return adDenied(ctx);
  const name = String(P.name || ''); const sam = String(P.samaccountname || name); if (!name) return badArg(ctx, 'le paramètre -Name est obligatoire');
  const path = String(P.path || 'CN=Users,' + PR.root(A)); if (!parentOk(A, path)) return adNotFound(ctx, path);
  if (AD.userOf(A, sam)) return { err: psError(ctx.name, 'Le compte spécifié existe déjà', 'ResourceExists: (CN=' + name + ',' + path + ':String) [New-ADUser], ADIdentityAlreadyExistsException', 'ActiveDirectoryServer:1317,Microsoft.ActiveDirectory.Management.Commands.NewADUser', ctx.text) };
  const m = ctx.text.match(/-AccountPassword\s+\(ConvertTo-SecureString\s+(?:-String\s+)?(?:"([^"]*)"|'([^']*)')/i); const pw = m ? (m[1] !== undefined ? m[1] : m[2]) : null;
  const wantOn = P.enabled !== undefined && !/^(\$?false|0)$/i.test(String(P.enabled));
  if (wantOn && !pw) return { err: psError(ctx.name, 'Le mot de passe ne répond pas aux exigences de la stratégie de mot de passe. Vérifiez la longueur minimale du mot de passe, sa complexité et les exigences d’historique des mots de passe.', 'InvalidData: (CN=' + name + ',' + path + ':String) [New-ADUser], ADPasswordComplexityException', 'ActiveDirectoryServer:1325,Microsoft.ActiveDirectory.Management.Commands.NewADUser', ctx.text) };
  if (pw) { const pol = AD.passwordPolicy(ctx.W, A); const cx = /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d|[^A-Za-z0-9]/.test(pw); if (pw.length < pol.minPwdLen || (pol.complexity && !cx)) return { err: psError(ctx.name, 'Le mot de passe ne répond pas aux exigences de la stratégie de mot de passe. Vérifiez la longueur minimale du mot de passe, sa complexité et les exigences d’historique des mots de passe.', 'InvalidData: (CN=' + name + ',' + path + ':String) [New-ADUser], ADPasswordComplexityException', 'ActiveDirectoryServer:1325,Microsoft.ActiveDirectory.Management.Commands.NewADUser', ctx.text) }; }
  A.users.push({ sam, name, ou: path, enabled: wantOn, pwd: pw || '', pwdSetDays: 0, mustChange: !!P.changepasswordatlogon && !/^(\$?false|0)$/i.test(String(P.changepasswordatlogon)) });
  adAudit(ctx, c.dev, 4720, sam); ctx.s.env.touch('aduser'); return { objs: P.passthru ? [{ __t: 'aduser', DistinguishedName: 'CN=' + name + ',' + path, Enabled: wantOn, Name: name, SamAccountName: sam, ObjectClass: 'user' }] : [], mutated: true };
});
/* module d'origine (Source) et version (colonnes de Get-Command) : noms de modules exacts ; versions à vérifier */
U.av('ps-get-command-modules', 'Get-Command : colonne Source (module) et Version affichées par le simulateur selon le nom de l’applet de commande (ActiveDirectory 1.0.1.0, DhcpServer / DnsServer / NetSecurity / SmbShare / NetAdapter 2.0.0.0, NetTCPIP / DnsClient 1.0.0.0, WebAdministration 1.0.0.0, IISAdministration 1.1.0.0, Management / Utility 3.1.0.0) : à comparer avec un Windows Server réel.');
const CMD_MODULE = [[/^install-addsdomaincontroller$/, 'ADDSDeployment', '1.0.0.0'], [/-windowsfeature$/, 'ServerManager', '2.0.0.0'], [/-wds/, 'WDS', '1.0.0.0'], [/^import-module$/, 'Microsoft.PowerShell.Core', '3.0.0.0'], [/^(get|set|add|move|unlock|enable|disable|new|remove|search)-ad/, 'ActiveDirectory', '1.0.1.0'], [/-dhcpserver/, 'DhcpServer', '2.0.0.0'], [/-dnsserver/, 'DnsServer', '2.0.0.0'], [/^(get|enable|disable|new|set)-netfirewall/, 'NetSecurity', '2.0.0.0'], [/-smbshare/, 'SmbShare', '2.0.0.0'],
  [/-netadapter$/, 'NetAdapter', '2.0.0.0'], [/^(get|new|set)-netip|^test-netconnection/, 'NetTCPIP', '1.0.0.0'], [/-dnsclient|^resolve-dnsname|^register-dnsclient/, 'DnsClient', '1.0.0.0'], [/-iissite$/, 'IISAdministration', '1.1.0.0'], [/-website$|-webbinding$/, 'WebAdministration', '1.0.0.0'],
  [/^(write-|get-date|invoke-webrequest|convertto|select-|format-)/, 'Microsoft.PowerShell.Utility', '3.1.0.0']];
const cmdModule = k => { const m = CMD_MODULE.find(x => x[0].test(k)); return m ? [m[1], m[2]] : ['Microsoft.PowerShell.Management', '3.1.0.0']; };
def('get-command', { p: [], sw: [] }, (ctx, P) => ({ objs: Object.keys(CMD).filter(k => !P.__pos[0] || wild(P.__pos[0], k)).sort().map(k => { const m = cmdModule(k); return { __t: 'cmd', CommandType: 'Cmdlet', Name: nameCase(k), Version: m[1], Source: m[0] }; }) }));
/* index pour l'aide-mémoire de l'interface : noms exacts des applets de commande émulées + alias */
W_.psIndex = () => ({ cmdlets: Object.keys(CMD).sort().map(k => ({ name: nameCase(k), module: cmdModule(k)[0] })), aliases: Object.keys(ALIAS).filter(k => ALIAS[k]).map(k => ({ alias: k, target: nameCase(ALIAS[k]) })) });
def('get-history', {}, ctx => ({ objs: ctx.s.history.map((h, i) => ({ __t: 'hist', Id: i + 1, CommandLine: h })) }));
def('convertto-securestring', { p: ['string'], pos: ['string'], sw: ['asplaintext', 'force'] }, (ctx, P) => ({ objs: [String(P.string || P.__pos[0] || '')] }));

/* filtres */
const FILTERS = {
  'where-object': (ctx, objs, toks) => { const blk = toks.find(t => /^\{/.test(t)); const expr = blk ? blk.slice(1, -1) : '$_.' + toks.join(' '); return objs.filter(o => { const c = Object.assign({}, ctx, { cur: o }); return evalCond(expr, c); }); },
  'foreach-object': (ctx, objs, toks) => { const blk = toks.find(t => /^\{/.test(t)); if (!blk) return objs; const stmts = splitTop(blk.slice(1, -1), ';'); const out = []; objs.forEach(o => { const c = Object.assign({}, ctx, { cur: o }); stmts.forEach(st => { const r = runStatement(st.trim(), c, null); if (r.objs) r.objs.forEach(x => out.push(x)); }); }); return out; },
  'select-object': (ctx, objs, toks) => {
    const names = []; let first = null, last = null, exp = null, uniq = false;
    for (let i = 0; i < toks.length; i++) { const t = toks[i]; if (/^-first$/i.test(t)) first = +toks[++i]; else if (/^-last$/i.test(t)) last = +toks[++i]; else if (/^-expandproperty$/i.test(t)) exp = String(evalValue(toks[++i], ctx)); else if (/^-unique$/i.test(t)) uniq = true; else if (/^-property$/i.test(t)) { listOf(evalValue(toks[++i], ctx)).forEach(x => names.push(String(x))); } else if (!/^-/.test(t)) listOf(evalValue(t, ctx)).forEach(x => names.push(String(x))); }
    for (let i = names.length; i--;) if (!names[i]) names.splice(i, 1);                     // « Select Name, Enabled » : l'espace après la virgule ne crée pas une propriété vide
    let out = objs; if (first !== null) out = out.slice(0, first); if (last !== null) out = out.slice(-last);
    if (exp) return out.reduce((a, o) => { const v = propOf(o, exp); return v === undefined || v === null ? a : a.concat(v); }, []);
    if (names.length) { const keys = names; out = out.map(o => { const n = { __t: undefined, __sel: true }; keys.forEach(k => { if (k.indexOf('*') >= 0 && typeof o === 'object') Object.keys(o).filter(x => wild(k, x) && x[0] !== '_').forEach(x => { n[x] = o[x]; }); else n[k] = propOf(o, k); }); return n; }); }
    if (uniq) { const seen = new Set(); out = out.filter(o => { const k = JSON.stringify(o); if (seen.has(k)) return false; seen.add(k); return true; }); }
    return out;
  },
  'sort-object': (ctx, objs, toks) => { const desc = toks.some(t => /^-descending$/i.test(t)); const prop = toks.filter(t => !/^-/.test(t))[0]; const key = prop ? String(evalValue(prop, ctx)) : null; const out = objs.slice().sort((a, b) => { const x = key ? propOf(a, key) : a, y = key ? propOf(b, key) : b; return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)); }); return desc ? out.reverse() : out; },
  'measure-object': (ctx, objs) => [{ __t: 'measure', Count: objs.length, Average: '', Sum: '', Maximum: '', Minimum: '', Property: '' }],
  'group-object': (ctx, objs, toks) => { const key = toks.filter(t => !/^-/.test(t))[0]; const g2 = {}; objs.forEach(o => { const k = String(propOf(o, key)); (g2[k] = g2[k] || []).push(o); }); return Object.keys(g2).map(k => ({ __t: 'grp2', Count: g2[k].length, Name: k, Group: g2[k] })); },
  'out-null': () => [], 'out-host': (c, o) => o, 'out-string': (c, o) => o, 'tee-object': (c, o) => o, 'format-wide': (c, o) => o
};
const ALIASF = { where: 'where-object', '?': 'where-object', foreach: 'foreach-object', '%': 'foreach-object', select: 'select-object', sort: 'sort-object', measure: 'measure-object', group: 'group-object' };

/* « (Get-Date).AddHours(-10) », « (Get-ScheduledTask X).Actions » : propriétés, et méthodes Add* d'une date. null = autre forme */
function memberExpr(text, ctx) {
  const m = text.match(/^(\$\w+|\(.+\))((?:\.\w+(?:\([^()]*\))?)+)$/s); if (!m) return null;
  if (m[1][0] === '(') { let depth = 0; for (let i = 0; i < m[1].length; i++) { if (m[1][i] === '(') depth++; else if (m[1][i] === ')' && --depth === 0 && i < m[1].length - 1) return null; } }
  let v = evalValue(m[1], ctx);
  for (const part of m[2].match(/\.\w+(?:\([^()]*\))?/g)) {
    const c = part.match(/^\.(\w+)(?:\(([^()]*)\))?$/);
    if (c[2] === undefined) { v = Array.isArray(v) ? v.map(x => propOf(x, c[1])).filter(x => x !== undefined) : propOf(v, c[1]); continue; }
    const unit = { adddays: 86400000, addhours: 3600000, addminutes: 60000, addseconds: 1000 }[lc(c[1])]; const k = arith(c[2]);
    if (!unit || !(v instanceof Date) || k === null) return { err: [L(U.av('ps-method', 'Méthode réelle non gérée par le simulateur : .' + c[1] + '(). Seules AddDays, AddHours, AddMinutes et AddSeconds d’une date sont comprises.'), 'w'), L('')] };
    v = new Date(v.getTime() + k * unit);
  }
  return { objs: v === undefined || v === null ? [] : Array.isArray(v) ? v : [v] };
}
/* ------------------------------------------------------------------ exécution d'une instruction */
/* « (Get-ADUser x).Enabled », « (Get-ADGroupMember g).Name », « (… ).Count » */
function parenProperty(inner, prop, ctx) {
  const segs = splitTop(inner, '|').map(x => x.trim()).filter(Boolean); if (!segs.length) return null;
  let r = runStatement(segs[0], ctx, null); if (!r) return null; if (r.err) return r;
  let objs = r.objs || [];
  for (let i = 1; i < segs.length; i++) {
    const toks = psTokens(segs[i]); const nm = lc(toks[0] || ''); const fn = ALIASF[nm] || ALIAS[nm] || nm;
    if (!FILTERS[fn]) return null; objs = FILTERS[fn](ctx, objs, toks.slice(1));
  }
  for (const p of prop.split('.')) {
    if (/^(count|length)$/i.test(p) && !(objs.length === 1 && objs[0] && objs[0][p] !== undefined)) { objs = [objs.length]; continue; }
    objs = objs.map(o => propOf(o, p)).reduce((a, v) => (v === undefined || v === null ? a : a.concat(v)), []);
  }
  return { objs, errLines: r.errLines, mutated: r.mutated };
}
/* Paramètres RÉELS non modélisés : communs à toutes les applets, -WhatIf / -Confirm des applets qui modifient, connexion des applets AD. La commande n'est pas exécutée :
   un « -WhatIf » ignoré modifierait la machine, un « introuvable » serait faux. */
const COMMON_P = ['verbose', 'debug', 'erroraction', 'warningaction', 'informationaction', 'errorvariable', 'warningvariable', 'informationvariable', 'outvariable', 'outbuffer', 'pipelinevariable', 'vb', 'db', 'ea', 'wa', 'infa', 'ev', 'wv', 'iv', 'ov', 'ob', 'pv'];
const CHANGE_VERB = /^(set|new|remove|add|enable|disable|restart|start|stop|clear|install|uninstall|unlock|move|rename|reset|register|unregister|import|update|suspend|resume|grant|revoke|block|unblock)-/;
const NO_WHATIF = { 'start-sleep': 1, 'new-timespan': 1, 'import-module': 1 };
/* Paramètres réels propres à une applet AD (documentation Microsoft du module ActiveDirectory), non modélisés */
const AD_USER_P = ['accountnotdelegated', 'allowreversiblepasswordencryption', 'cannotchangepassword', 'certificates', 'city', 'company', 'country', 'department', 'description', 'displayname', 'division', 'emailaddress', 'employeeid', 'employeenumber', 'fax', 'givenname', 'homedirectory', 'homedrive', 'homepage', 'homephone', 'initials', 'instance', 'kerberosencryptiontype', 'logonworkstations', 'manager', 'mobilephone', 'office', 'officephone', 'organization', 'othername', 'passwordneverexpires', 'passwordnotrequired', 'pobox', 'postalcode', 'profilepath', 'samaccountname', 'scriptpath', 'serviceprincipalnames', 'smartcardlogonrequired', 'state', 'streetaddress', 'surname', 'title', 'trustedfordelegation', 'userprincipalname', 'accountexpirationdate', 'passthru'];
const REAL_P = { 'set-aduser': AD_USER_P.concat(['add', 'remove', 'replace']), 'new-aduser': AD_USER_P.concat(['otherattributes', 'type']), 'get-aduser': ['ldapfilter', 'searchscope', 'resultpagesize', 'resultsetsize'],
  'unlock-adaccount': ['passthru'], 'enable-adaccount': ['passthru'], 'disable-adaccount': ['passthru'], 'set-adaccountpassword': ['passthru'], 'move-adobject': ['passthru', 'targetserver'], 'add-adgroupmember': ['passthru'], 'remove-adgroupmember': ['passthru'] };
function realParam(cn, tok) {
  const nm = lc(tok.slice(1).replace(/:.*$/, '')); const is = l => l.some(x => x === nm || (nm.length > 2 && x.indexOf(nm) === 0));
  return is(COMMON_P) || is(REAL_P[cn] || []) || (CHANGE_VERB.test(cn) && !NO_WHATIF[cn] && is(['whatif', 'confirm', 'wi', 'cf'])) || (/^[a-z]+-ad[a-z]/.test(cn) && !/^[a-z]+-adds/.test(cn) && is(['authtype', 'credential', 'partition', 'server']));
}
/* Paramètre attendu absent (« Disable-ADAccount » seul) : le vrai PowerShell le demande au clavier, invite non modélisée ; on nomme le paramètre au lieu d'afficher une identité vide */
const EXPECTED = { identity: ['unlock-adaccount', 'enable-adaccount', 'disable-adaccount', 'set-adaccountpassword', 'set-aduser', 'remove-aduser', 'add-adgroupmember', 'remove-adgroupmember', 'get-adgroupmember', 'get-adprincipalgroupmembership', 'move-adobject', 'set-addomain', 'set-adobject', 'remove-adcomputer', 'get-aduserresultantpasswordpolicy',
  'set-adfinegrainedpasswordpolicy', 'add-adfinegrainedpasswordpolicysubject', 'remove-adfinegrainedpasswordpolicy', 'remove-adfinegrainedpasswordpolicysubject'],
  name: ['set-service', 'get-smbshareaccess', 'remove-smbshare', 'grant-smbshareaccess', 'revoke-smbshareaccess', 'start-website', 'stop-website', 'start-iissite', 'stop-iissite', 'set-webbinding'], interfacealias: ['set-dnsclientserveraddress', 'new-netipaddress', 'set-netipinterface'], logname: ['get-eventlog'], zonename: ['get-dnsserverresourcerecord', 'add-dnsserverresourcerecorda', 'remove-dnsserverresourcerecord'] };
const EXPECTED_OF = {}; Object.keys(EXPECTED).forEach(p => EXPECTED[p].forEach(c => { EXPECTED_OF[c] = p; }));
const PNAME = { identity: 'Identity', name: 'Name', interfacealias: 'InterfaceAlias', logname: 'LogName', zonename: 'ZoneName' };
/* Paramètre inconnu ou réel mais non modélisé : erreur, la commande n'est pas exécutée (seule, ou après un tube). Une applet sans aucun paramètre décrit accepte tout. */
function paramError(cmd, cn, c2, P) {
  if (!P.__unknown || (!(cmd.spec.p || []).length && !(cmd.spec.sw || []).length)) return null;
  if (realParam(cn, P.__unknown)) return { err: [L(U.av('ps-unsupported-param', 'Paramètre réel non géré par le simulateur : ' + P.__unknown + ' (' + c2.name + '). La commande n’a pas été exécutée.'), 'w'), L('')] };
  return { err: psError(c2.name, 'Un paramètre correspondant au nom « ' + P.__unknown.slice(1) + ' » est introuvable.', 'InvalidArgument: (:) [' + c2.name + '], ParameterBindingException', 'NamedParameterNotFound,Microsoft.PowerShell.Commands.' + c2.name.replace('-', '') + 'Command', c2.text) };
}
function missingParam(cn, c2, P, r) {
  const need = EXPECTED_OF[cn]; if (!need || P[need] !== undefined || !r.err || /n’est pas reconnu/.test((r.err[0] || {}).t || '')) return r;
  return { err: [L(U.av('ps-missing-param', 'Paramètre attendu et absent : -' + PNAME[need] + ' (' + c2.name + '). Le vrai PowerShell le demande au clavier, le simulateur ne gère pas cette invite : relance la commande avec ce paramètre.'), 'w'), L('')] };
}
function runStatement(text, ctx, input) {
  text = text.trim();
  if (!text) return { objs: [] };
  /* affectation $x = ... */
  let m = text.match(/^\$(\w+)\s*=\s*(.+)$/s);
  if (m && !/^=/.test(m[2])) { const r = runStatement(m[2], ctx, null); ctx.vars[m[1]] = r.objs && r.objs.length === 1 ? r.objs[0] : (r.objs || []); const res = { objs: [], errLines: r.errLines, err: r.err, mutated: r.mutated }; return res; }
  /* variable seule ou propriété */
  if (/^\$[\w:]+(\.\w+)*$/.test(text)) { const v = evalValue(text, ctx); return { objs: v === undefined || v === null ? [] : Array.isArray(v) ? v : [v] }; }
  if (/^"/.test(text) || /^'/.test(text)) { return { objs: listOf(evalValue(text, ctx)) }; }
  const paren = text.match(/^\((.+)\)\.([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)$/s);
  if (paren) { const r = parenProperty(paren[1], paren[2], ctx); if (r) return r; }
  if (/^-?\d/.test(text) && /^[\d.+\-*\/ ]+$/.test(text)) { const v = arith(text); if (v === null) return { objs: [text] }; if (!isFinite(v)) return { err: [L('Tentative de division par zéro.', 'e')] }; return { objs: [v] }; }
  const mem = memberExpr(text, ctx); if (mem) return mem;
  const toks = psTokens(text); const name = lc(toks[0] || ''); const args = toks.slice(1);
  const cn = ALIAS[name] !== undefined ? ALIAS[name] : name;
  const cmd = cn ? CMD[cn] : null;
  if (cmd) {
    const c2 = Object.assign({}, ctx, { name: cn.split('-').map(x => x[0].toUpperCase() + x.slice(1)).join('-'), text, input: input || [], args0: args[0], sub: ctx.sub || {} });
    if (cn === 'get-service' || true) c2.name = nameCase(cn);
    const P = bind(cmd.spec, args, c2); c2.P = P; if (c2.sub.bad) { const b = c2.sub.bad; c2.sub.bad = null; return { err: subErr(b, text) }; }
    const ko = paramError(cmd, cn, c2, P); if (ko) return ko;
    const r0 = cmd.fn(c2, P) || { objs: [] }; return input ? r0 : missingParam(cn, c2, P, r0);
  }
  return null;
}
const EXTRA_NAMES = {};
function nameCase(cn) { if (EXTRA_NAMES[cn]) return EXTRA_NAMES[cn]; const special = { 'get-netconnectionprofile': 'Get-NetConnectionProfile', 'get-childitem': 'Get-ChildItem', 'get-eventlog': 'Get-EventLog', 'get-addomain': 'Get-ADDomain', 'get-aduser': 'Get-ADUser', 'remove-aduser': 'Remove-ADUser', 'set-netfirewallrule': 'Set-NetFirewallRule', 'unlock-adaccount': 'Unlock-ADAccount', 'enable-adaccount': 'Enable-ADAccount', 'disable-adaccount': 'Disable-ADAccount', 'set-adaccountpassword': 'Set-ADAccountPassword', 'set-aduser': 'Set-ADUser', 'add-adgroupmember': 'Add-ADGroupMember', 'get-adgroupmember': 'Get-ADGroupMember', 'get-adgroup': 'Get-ADGroup', 'search-adaccount': 'Search-ADAccount', 'get-adprincipalgroupmembership': 'Get-ADPrincipalGroupMembership', 'get-adcomputer': 'Get-ADComputer', 'move-adobject': 'Move-ADObject', 'get-adorganizationalunit': 'Get-ADOrganizationalUnit', 'get-addomaincontroller': 'Get-ADDomainController', 'get-dhcpserverv4scope': 'Get-DhcpServerv4Scope', 'set-dhcpserverv4scope': 'Set-DhcpServerv4Scope', 'get-dhcpserverv4exclusionrange': 'Get-DhcpServerv4ExclusionRange', 'remove-dhcpserverv4exclusionrange': 'Remove-DhcpServerv4ExclusionRange', 'add-dhcpserverv4exclusionrange': 'Add-DhcpServerv4ExclusionRange', 'get-dhcpserverv4optionvalue': 'Get-DhcpServerv4OptionValue', 'set-dhcpserverv4optionvalue': 'Set-DhcpServerv4OptionValue', 'get-dhcpserverv4lease': 'Get-DhcpServerv4Lease', 'get-dhcpserverv4reservation': 'Get-DhcpServerv4Reservation', 'set-dhcpserverv4reservation': 'Set-DhcpServerv4Reservation', 'get-dnsserverzone': 'Get-DnsServerZone', 'get-dnsserverresourcerecord': 'Get-DnsServerResourceRecord', 'add-dnsserverresourcerecorda': 'Add-DnsServerResourceRecordA', 'remove-dnsserverresourcerecord': 'Remove-DnsServerResourceRecord', 'get-dnsserverforwarder': 'Get-DnsServerForwarder', 'set-dnsserverforwarder': 'Set-DnsServerForwarder', 'clear-dnsservercache': 'Clear-DnsServerCache', 'get-netipconfiguration': 'Get-NetIPConfiguration', 'get-netipaddress': 'Get-NetIPAddress', 'new-netipaddress': 'New-NetIPAddress', 'set-netipinterface': 'Set-NetIPInterface', 'get-dnsclientserveraddress': 'Get-DnsClientServerAddress', 'set-dnsclientserveraddress': 'Set-DnsClientServerAddress', 'clear-dnsclientcache': 'Clear-DnsClientCache', 'get-dnsclientcache': 'Get-DnsClientCache', 'register-dnsclient': 'Register-DnsClient', 'test-netconnection': 'Test-NetConnection', 'resolve-dnsname': 'Resolve-DnsName', 'get-netfirewallrule': 'Get-NetFirewallRule', 'enable-netfirewallrule': 'Enable-NetFirewallRule', 'disable-netfirewallrule': 'Disable-NetFirewallRule', 'get-netfirewallprofile': 'Get-NetFirewallProfile', 'set-netfirewallprofile': 'Set-NetFirewallProfile', 'new-netfirewallrule': 'New-NetFirewallRule', 'get-winevent': 'Get-WinEvent', 'get-eventlog': 'Get-EventLog', 'get-smbshare': 'Get-SmbShare', 'get-smbshareaccess': 'Get-SmbShareAccess', 'new-smbshare': 'New-SmbShare', 'remove-smbshare': 'Remove-SmbShare', 'grant-smbshareaccess': 'Grant-SmbShareAccess', 'revoke-smbshareaccess': 'Revoke-SmbShareAccess', 'enable-netadapter': 'Enable-NetAdapter', 'disable-netadapter': 'Disable-NetAdapter', 'get-netadapter': 'Get-NetAdapter', 'get-website': 'Get-Website', 'start-website': 'Start-Website', 'stop-website': 'Stop-Website', 'get-iissite': 'Get-IISSite', 'start-iissite': 'Start-IISSite', 'stop-iissite': 'Stop-IISSite', 'get-webbinding': 'Get-WebBinding', 'set-webbinding': 'Set-WebBinding', 'invoke-webrequest': 'Invoke-WebRequest', 'convertto-securestring': 'ConvertTo-SecureString', 'new-adorganizationalunit': 'New-ADOrganizationalUnit', 'new-adgroup': 'New-ADGroup', 'new-aduser': 'New-ADUser', 'remove-adgroupmember': 'Remove-ADGroupMember', 'get-adobject': 'Get-ADObject', 'set-adobject': 'Set-ADObject', 'set-addomain': 'Set-ADDomain', 'new-adcomputer': 'New-ADComputer', 'remove-adcomputer': 'Remove-ADComputer', 'get-adfinegrainedpasswordpolicy': 'Get-ADFineGrainedPasswordPolicy', 'new-adfinegrainedpasswordpolicy': 'New-ADFineGrainedPasswordPolicy', 'set-adfinegrainedpasswordpolicy': 'Set-ADFineGrainedPasswordPolicy', 'remove-adfinegrainedpasswordpolicy': 'Remove-ADFineGrainedPasswordPolicy', 'add-adfinegrainedpasswordpolicysubject': 'Add-ADFineGrainedPasswordPolicySubject', 'remove-adfinegrainedpasswordpolicy': 'Remove-ADFineGrainedPasswordPolicy', 'remove-adfinegrainedpasswordpolicysubject': 'Remove-ADFineGrainedPasswordPolicySubject', 'get-aduserresultantpasswordpolicy': 'Get-ADUserResultantPasswordPolicy' }; return special[cn] || cn.split('-').map(x => x[0].toUpperCase() + x.slice(1)).join('-'); }

/* Affichage d'un résultat de cmdlet */
function render(res, fmt) {
  const out = [];
  if (res.err) res.err.forEach(x => out.push(x));
  if (res.errLines) res.errLines.forEach(x => out.push(x));
  (res.warn || []).forEach(w => out.push(L(w, 'w')));
  if (res.raw) res.raw.forEach(x => out.push(L(x)));
  const objs = res.objs || [];
  if (!objs.length) return out;
  const lines = fmt ? fmt(objs, res) : defaultFmt(objs, res);
  lines.forEach(x => out.push(typeof x === 'string' ? L(x) : x));
  return out;
}
const dirTitle = x => (/^[A-Za-z]:$/.test(x) ? x + '\\' : x);
function defaultFmt(objs, res) {
  if (res.head && res.table) {
    const dirs = [...new Set(objs.map(o => o && o.__dir).filter(Boolean))];   /* Get-ChildItem -Recurse : un titre et un tableau par dossier */
    if (dirs.length > 1) return [].concat(...dirs.map(x => defaultFmt(objs.filter(o => o.__dir === x), Object.assign({}, res, { head: '    Répertoire : ' + dirTitle(x) }))));
    if (dirs.length === 1) res = Object.assign({}, res, { head: '    Répertoire : ' + dirTitle(dirs[0]) });
    const cols = res.table; const f = res.fmt || {};
    const rows = objs.map(o => cols.map(c => (f[c] ? f[c](propOf(o, c)) : fmtVal(propOf(o, c)))));
    const w = cols.map((c, i) => Math.max(c.length, ...rows.map(r => String(r[i]).length)));
    const o2 = ['', '', res.head, '', cols.map((c, i) => RIGHT[c] ? E.padL(c, w[i]) : E.padR(c, w[i])).join(' ').replace(/\s+$/, ''), cols.map((c, i) => E.padR('-'.repeat(c.length), w[i])).join(' ').replace(/\s+$/, '')];
    rows.forEach(r => o2.push(r.map((v, i) => (RIGHT[cols[i]] ? E.padL(v, w[i]) : E.padR(v, w[i]))).join(' ').replace(/\s+$/, ''))); o2.push(''); return o2;
  }
  if (res.table) {
    const cols = res.table; const f = res.fmt || {};
    const rows = objs.map(o => cols.map(c => (f[c] ? f[c](propOf(o, c)) : fmtVal(propOf(o, c))).toString().split('\n')[0]));
    const w = cols.map((c, i) => Math.max(c.length, ...rows.map(r => String(r[i]).length)));
    const o2 = ['', cols.map((c, i) => E.padR(c, w[i])).join(' ').replace(/\s+$/, ''), cols.map((c, i) => E.padR('-'.repeat(c.length), w[i])).join(' ').replace(/\s+$/, '')];
    rows.forEach(r => o2.push(r.map((v, i) => E.padR(v, w[i])).join(' ').replace(/\s+$/, ''))); o2.push(''); return o2;
  }
  return formatDefault(objs);
}

/* --- confirmations interactives (ConfirmImpact « High ») : Remove-SmbShare, Revoke-SmbShareAccess, Disable-NetAdapter ---
   Sans -Force (SMB) ni -Confirm:$false, l'invite est affichée et l'action n'est exécutée qu'après la réponse du joueur. */
U.av('ps-confirm', 'Invite de confirmation PowerShell de Remove-SmbShare, Revoke-SmbShareAccess et Disable-NetAdapter : structure « Confirmer / Voulez-vous vraiment effectuer cette action ? / Opération « … » en cours sur la cible « … » » et ligne de choix « [O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide » reconstituées de mémoire en français ; libellés exacts, texte de la cible et traduction à confirmer par capture. Le choix S (suspendre) n’est pas émulé : l’invite est reposée.');
const CF_PROMPT = '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ';
const CF_HELP = ['O - Continuer avec uniquement l’étape suivante de l’opération.', 'T - Continuer avec toutes les étapes de l’opération.', 'N - Ignorer cette opération et passer à la suivante.', 'U - Ignorer cette opération et toutes les opérations suivantes.', 'S - Suspendre le pipeline actuel et retourner à l’invite de commandes. Tapez « exit » pour reprendre le pipeline.'];
const inNames = ctx => (ctx.input || []).filter(o => o && typeof o === 'object' && o.Name).map(o => String(o.Name));
const smbShareOf = (ctx, n) => (ctx.d.win.shares || []).find(x => lc(x.name) === lc(n || ''));
const adPlan = (dnOf, op) => (ctx, P) => { const c = adCtx(ctx); if (c.err || !adAdmin(ctx, c.A)) return null; const dn = dnOf(c.A, String(idOf(P.identity) || '')); return dn ? { steps: [{ op, target: dn, P: {} }] } : null; };
const CONFIRM = {
  'remove-smbshare': { force: true, plan: (ctx, P) => {
    if (!ctx.s.elevated) return { err: smbDenied(ctx) };
    const names = P.name !== undefined ? listOf(P.name).map(String) : inNames(ctx); const steps = [];
    for (const n of names) { const sh = smbShareOf(ctx, n); if (!sh) return { err: smbNotFound(ctx, n) }; steps.push({ target: 'Name: ' + sh.name + ' ScopeName: *', P: { name: sh.name } }); }
    return { steps };
  } },
  'revoke-smbshareaccess': { force: true, plan: (ctx, P) => {
    if (!ctx.s.elevated) return { err: smbDenied(ctx) };
    const names = P.name !== undefined ? listOf(P.name).map(String) : inNames(ctx); const steps = [];
    for (const n of names) { const sh = smbShareOf(ctx, n); if (!sh) return { err: smbNotFound(ctx, n) }; listOf(P.accountname).forEach(a => steps.push({ target: 'Name: ' + sh.name + ' ScopeName: * AccountName: ' + a, P: { name: sh.name, accountname: a } })); }
    return { steps };
  } },
  'disable-netadapter': { force: false, plan: (ctx, P) => {
    if (!ctx.s.elevated) return { err: psError(ctx.name, 'Accès refusé', 'PermissionDenied: (MSFT_NetAdapter:ROOT/StandardCimv2/MSFT_NetAdapter) [' + ctx.name + '], CimException', 'Windows System Error 5,' + ctx.name, ctx.text) };
    const given = P.name !== undefined ? listOf(P.name).map(String) : inNames(ctx);
    const names = W_.ifaceNames(ctx.d).filter(n => !given.length || given.some(g => wild(g, n)));
    if (!names.length) return null; /* l'absence de carte est signalée par la cmdlet elle-même */
    return { steps: names.map(n => ({ target: n, P: { name: n } })) };
  } },
  /* objet introuvable ou droit manquant : la cmdlet répond elle-même, sans question */
  'remove-adgroupmember': { plan: adPlan((A, id) => { const x = A.groups.find(y => lc(y.name) === lc(id)); return x && 'CN=' + x.name + ',' + (x.ou || 'CN=Users,' + PR.root(A)); }, 'Set') },
  'remove-adcomputer': { plan: adPlan((A, id) => { const x = AD.compOf(A, id.replace(/\$$/, '')); return x && !x.dc && 'CN=' + x.name + ',' + (x.ou || 'CN=Computers,' + PR.root(A)); }, 'Remove') },
  'remove-adfinegrainedpasswordpolicy': { plan: adPlan((A, id) => { const x = (A.psos || []).find(y => lc(y.name) === lc(id)); return x && 'CN=' + x.name + ',CN=Password Settings Container,CN=System,' + PR.root(A); }, 'Remove') }
};
const regConfirm = (cn, plan) => {
  const cmd = CMD[cn]; const orig = cmd.fn;
  cmd.spec.sw = (cmd.spec.sw || []).concat(cmd.spec.sw && cmd.spec.sw.indexOf('confirm') >= 0 ? [] : ['confirm']);
  cmd.fn = (ctx, P) => {
    if (ctx.noConfirm || P.confirm === false || (P.force && plan.force && P.confirm !== true)) return orig(ctx, P);
    const pl = plan.plan(ctx, P); if (!pl) return orig(ctx, P); if (pl.err) return pl; if (!pl.steps.length) return orig(ctx, P);
    return { objs: [], confirm: { text: ctx.text, steps: pl.steps.map(st => ({ op: st.op || ctx.name, target: st.target, silent: !!st.silent, run: () => orig(Object.assign({}, ctx, { noConfirm: true }), Object.assign({}, P, st.P, { confirm: false })) })) } };
  };
};
Object.keys(CONFIRM).forEach(cn => regConfirm(cn, CONFIRM[cn]));
function confirmFlow(ctx, cf, pre) {
  const s = ctx.s; const st = { all: false, none: false, i: 0 };
  const runStep = (step, ans) => {
    const r = step.run(); const lines = render(r);
    s.env.act({ kind: 'cmd', dev: s.devId, text: cf.text + '   [confirmé : ' + ans + ']', mutates: !r.err, shell: 'ps', impact: r.impact });
    return lines;
  };
  const again = () => ({ prompt: CF_PROMPT, echo: true, cb: answer });
  function next(out) {
    while (st.i < cf.steps.length) {
      const step = cf.steps[st.i];
      if (st.none) { st.i++; continue; }
      if (step.silent) { render(step.run()).forEach(x => out.push(x)); st.i++; continue; } /* objet introuvable : l'erreur s'affiche sans question */
      if (st.all) { runStep(step, 'T').forEach(x => out.push(x)); st.i++; continue; }
      [L(''), L('Confirmer'), L('Voulez-vous vraiment effectuer cette action ?'), L('Opération « ' + step.op + ' » en cours sur la cible « ' + step.target + ' ».')].forEach(x => out.push(x));
      return { out, ask: again(), ok: true };
    }
    return { out, ok: true };
  }
  function answer(line) {
    const a = lc(String(line || '').trim()); const out = [];
    if (a === '' || a === 'o') { runStep(cf.steps[st.i], 'O').forEach(x => out.push(x)); st.i++; return next(out); }
    if (a === 't') { st.all = true; return next(out); }
    if (a === 'n') { st.i++; return next(out); }
    if (a === 'u') { st.none = true; return next(out); }
    if (a === '?') CF_HELP.forEach(x => out.push(L(x)));
    return { out, ask: again(), ok: true };
  }
  return next(pre.slice());
}

/* Pipeline PowerShell complet (retourne null si la première commande n'est pas une cmdlet → exécution native) */
W_.psPipeline = function (s, text) {
  const segs = splitTop(text, '|').map(x => x.trim()).filter(Boolean);
  if (!segs.length) return { out: [], ok: true };
  const d = s.d, W = s.W; s.psVars = s.psVars || {};
  const ctx = { s, W, d, vars: s.psVars, cur: null, input: [] };
  /* première commande : cmdlet ou natif ? */
  const firstTok = lc(psTokens(segs[0])[0] || ''); const cn0 = ALIAS[firstTok] !== undefined ? ALIAS[firstTok] : firstTok;
  const isVar = /^\$/.test(segs[0]) || /^["']/.test(segs[0]) || /^-?\d/.test(segs[0]) || /^\(.+\)\.[\w.]+$/s.test(segs[0]);
  if (!CMD[cn0] && !isVar && !FILTERS[cn0] && !FILTERS[ALIASF[firstTok]]) {
    if (/^(format-(table|list|wide)|ft|fl|fw)$/.test(firstTok) && segs.length === 1) return { out: [], ok: true };   /* sans objet à mettre en forme, l'applet n'affiche rien */
    /* applet de commande RÉELLE que le simulateur n'implémente pas : on le dit, au lieu d'affirmer qu'elle n'existe pas (ce qui serait faux) */
    if (unsupportedHere(d, firstTok, cn0) && !REAL_UNSUPPORTED[cn0]) return { out: psNotHandled(psTokens(segs[0])[0]), ok: false };
    if (REAL_UNSUPPORTED[cn0]) return { out: [L(U.av('ps-unsupported', 'Applet de commande réelle non gérée par le simulateur : ' + psTokens(segs[0])[0] + '. Fais cette opération dans ' + REAL_UNSUPPORTED[cn0] + '.'), 'w'), L('')], ok: false };
    if (/^[A-Za-z]+-[A-Za-z]+$/.test(psTokens(segs[0])[0] || '') && !W_.cmds[firstTok]) return { out: render({ err: psError(psTokens(segs[0])[0], 'Le terme «' + psTokens(segs[0])[0] + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + psTokens(segs[0])[0] + ':String) [], CommandNotFoundException', 'CommandNotFoundException', segs[0]) }), ok: false };
    return null;
  }
  /* « (applet).Propriété » : si l'applet n'est pas modélisée, on répond comme à l'applet seule (jamais un écran vide) */
  const par = segs[0].match(/^\((.+)\)\.[\w.]+$/s);
  if (par) { const inner = lc(psTokens(splitTop(par[1], '|')[0] || '')[0] || ''); if (inner && !CMD[ALIAS[inner] || inner] && !/^[$("']/.test(inner)) return W_.psPipeline(s, par[1]); }
  let res = runStatement(segs[0], ctx, null) || { err: [L(U.av('ps-expression', 'Expression réelle non gérée par le simulateur : seules les formes « (applet).Propriété » avec des filtres simples sont comprises.'), 'w'), L('')] };
  if (res.err) { const o = render(res); return { out: o, ok: false, mutated: res.mutated }; }
  let objs = res.objs || []; let mutated = !!res.mutated; let impact = res.impact, danger = res.danger; let fmt = null; const outLines = []; let head = res;
  const errAcc = [].concat(res.errLines || []); const warnAcc = [].concat(res.warn || []); const rawAcc = [].concat(res.raw || []); let clear = !!res.clear;
  for (let i = 1; i < segs.length; i++) {
    const toks = psTokens(segs[i]); const nm = lc(toks[0] || ''); const fn = ALIASF[nm] || ALIAS[nm] || nm;
    if (fn === 'format-table' || fn === 'format-list') {
      const names = toks.slice(1).filter(t => !/^-/.test(t)).flatMap(t => listOf(evalValue(t, ctx))).map(String).filter(x => x !== 'true'); const wrap = toks.some(t => /^-wrap$/i.test(t));
      fmt = (os) => { const cols = names.length ? names : (os[0] && os[0].__t && TABLES[os[0].__t] && TABLES[os[0].__t].length ? TABLES[os[0].__t] : Object.keys(os[0] || {}).filter(k => k[0] !== '_')); const expanded = cols.indexOf('*') >= 0 ? Object.keys(os[0]).filter(k => k[0] !== '_') : cols; return fn === 'format-table' ? formatTable(os, expanded, wrap) : formatList(os, names.length ? expanded : os[0] && os[0].__t === 'event' ? EVT_LIST : null); };
      continue;
    }
    if (FILTERS[fn]) { objs = FILTERS[fn](ctx, objs, toks.slice(1)); head = { objs }; continue; }
    if (fn === 'out-file' && i === segs.length - 1) {
      const args = toks.slice(1); const append = args.some(t => /^-append$/i.test(t)); const names = args.filter((t, k) => !/^-/.test(t) && !/^-(encoding|width)$/i.test(args[k - 1] || ''));
      if (!names.length) return { out: psNotHandled('Out-File sans nom de fichier'), ok: false };
      const lines = render({ objs, raw: rawAcc, errLines: [], table: head.table, head: head.head, fmt: head.fmt }, fmt).map(x => x.t);
      const w = s.writeFile(W_.normPath(s.cwd, String(evalValue(names[0], ctx))), lines.join('\r\n') + (lines.length ? '\r\n' : ''), append, { mutated });
      return { out: outLines.concat(errAcc, w.out), ok: w.ok, mutated: w.mutated, impact };
    }
    const cmd = fn === 'select-string' ? null : CMD[fn];
    if (cmd) {
      const c2 = Object.assign({}, ctx, { name: nameCase(fn), text: segs[i], input: objs }); const P = bind(cmd.spec, toks.slice(1), c2); c2.P = P; const pe = paramError(cmd, fn, c2, P);
      /* tube vide (« Get-ADUser -Filter … » sans résultat) : l'applet suivante n'a aucun objet à traiter, elle ne fait et n'affiche rien */
      if (!pe && !objs.length && EXPECTED_OF[fn] === 'identity' && P.identity === undefined) { head = { objs: [] }; continue; }
      const r2 = pe || cmd.fn(c2, P) || { objs: [] };
      if (r2.err) { return { out: render(Object.assign({}, r2, { raw: rawAcc, errLines: errAcc })), ok: false, mutated: mutated || r2.mutated }; }
      mutated = mutated || !!r2.mutated; impact = impact || r2.impact; danger = danger || r2.danger; (r2.errLines || []).forEach(x => errAcc.push(x)); objs = r2.objs || []; head = r2; continue;
    }
    if (fn === 'select-string' || fn === 'findstr' || fn === 'find') {
      const lines = objs.map(o => typeof o === 'string' ? o : (o && typeof o === 'object' ? formatDefault([o]).map(x => (typeof x === 'string' ? x : x.t)).join('\n') : String(o))).join('\n').split('\n').map(x => L(x));
      const r3 = s.runFilter(segs[i], lines); r3.out.forEach(x => outLines.push(x)); objs = []; head = { objs: [] }; continue;
    }
    if (unsupportedHere(d, nm, fn) || E.REAL_CMD_UNSUPPORTED[fn] || E.REAL_CATALOG.hasCmd(d, fn)) return { out: psNotHandled(toks[0]), ok: false, mutated };
    return { out: render({ err: psError(nameCase(nm), 'Le terme «' + toks[0] + '» n’est pas reconnu en tant que nom d’applet de commande, fonction, fichier de script ou programme exécutable.', 'ObjectNotFound: (' + toks[0] + ':String) [], CommandNotFoundException', 'CommandNotFoundException', segs[i]) }), ok: false };
  }
  const final = render({ objs, raw: rawAcc, errLines: errAcc, warn: warnAcc, table: head.table, head: head.head, fmt: head.fmt }, fmt);
  if (head.flow) return head.flow;   /* applet interactive (Install-ADDSDomainController) : ses propres invites */
  if (head.ask) return { out: outLines.concat(final), ok: true, mutated, ask: head.ask };
  if (head.confirm) { const cf = confirmFlow(ctx, head.confirm, outLines.concat(final)); cf.mutated = mutated; return cf; }
  return { out: outLines.concat(final), ok: true, mutated, impact, danger, clear: clear || undefined };
};

/* point d'entrée pour une commande native en mode PowerShell (renvoie null → table cmd) */
W_.runPs = function (s, text, args) { return null; };
W_.psCmdlets = Object.keys(CMD);
/* point d'entrée d'un fichier de commandes de chapitre : ajouter des applets sans toucher à celui-ci (src/emu/15-*.js).
   enlist / unlist : table des applets réelles « non gérées » (par rôle, ou partout) */
W_.psKit = { unsupported: (name, where) => { REAL_UNSUPPORTED[lc(name)] = where; }, run: (cn, ctx, P) => CMD[cn].fn(ctx, P), CMD, TABLES, LISTS, CHAN, EVT_LOGS, CMD_MODULE, idSam, idTok, fmtVal, psError, notRecognized, adCtx, adDev, adAdmin, adDenied, adNotFound, adAudit, adErrServer, badArg, idOf, listOf, confirm: regConfirm,
  unlist: c => { delete REAL_UNSUPPORTED[c]; delete REAL_PS_UNSUPPORTED[c]; delete REAL_PS_ROLE[c]; }, enlist: (list, role) => list.forEach(c => { if (role) REAL_PS_ROLE[c] = role; else REAL_PS_UNSUPPORTED[c] = 1; }),
  def: (name, spec, fn) => { const cn = lc(name); EXTRA_NAMES[cn] = name; def(cn, spec, fn); if (W_.psCmdlets.indexOf(cn) < 0) W_.psCmdlets.push(cn); } };
})(typeof globalThis !== 'undefined' ? globalThis : window);
