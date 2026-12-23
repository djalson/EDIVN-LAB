/* ============================================================================
   curl, commun à Windows (curl.exe) et à Debian 13 (curl 8.14.1). Messages du second relevés
   dans les sources de curl 8.14.1 (lib/connect.c, lib/strerror.c, lib/vtls/openssl.c,
   src/tool_operate.c). Comme en vrai : une redirection n'est suivie qu'avec -L, -s fait
   aussi taire les erreurs (sauf avec -S), les options courtes se combinent (-sI, -skL).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, E = SIM.emu, WEB = SIM.web;

U.av('curl-win-errors', 'Messages d’erreur de curl.exe sous Windows (schannel) : formulation exacte non vérifiée pour les erreurs de certificat.');
const CERT = {
  ERR_CERT_DATE_INVALID: { win: 'Le certificat a expiré.', lx: 'SSL certificate problem: certificate has expired' },
  ERR_CERT_COMMON_NAME_INVALID: { win: 'Le nom du certificat ne correspond pas au nom d’hôte.' },
  ERR_CERT_AUTHORITY_INVALID: { win: 'La chaîne de certificats a été fournie par une autorité qui n’est pas approuvée.', lx: 'SSL certificate problem: unable to get local issuer certificate' }
};
const MORE = ['More details here: https://curl.se/docs/sslcerts.html', '', 'curl failed to verify the legitimacy of the server and therefore could not', 'establish a secure connection to it. To learn more about this situation and', 'how to fix it, please visit the webpage mentioned above.'];

/* lignes d'erreur d'un résultat de WEB.fetch ; `ms` : durée affichée */
E.curlError = function (res, host, flavor, ms) {
  const win = flavor === 'win', fail = (code, t, why) => ['curl: (' + code + ') Failed to connect to ' + host + ' port ' + (res.port || '') + ' after ' + t + ' ms: ' + why];
  if (res.err === 'dns') return ['curl: (6) Could not resolve host: ' + host];
  if (res.err === 'refused') return fail(7, 0, win ? 'Connection refused' : 'Could not connect to server');
  if (res.err === 'timeout' && res.limited) return ['curl: (28) Connection timed out after ' + ms + ' milliseconds'];
  if (res.err === 'timeout') return win ? fail(7, ms, 'Couldn\'t connect to server') : fail(res.errCode === 'ERR_ADDRESS_UNREACHABLE' ? 7 : 28, ms, 'Could not connect to server');
  if (res.err === 'tls') {
    const c = CERT[res.errCode] || CERT.ERR_CERT_AUTHORITY_INVALID;
    if (win) return ['curl: (35) schannel: SEC_E_UNTRUSTED_ROOT (0x80090325) - ' + c.win];
    return ['curl: (60) ' + (c.lx || 'SSL: no alternative certificate subject name matches target ' + (U.isIP(host) ? 'ipv4 address' : 'hostname') + ' \'' + host + '\'')].concat(MORE);
  }
  if (res.err === 'redirect-loop') return ['curl: (47) Maximum (50) redirects followed'];
  return ['curl: (56) Failure with receive data from peer'];
};

/* ------------------------------------------------------------------ options */
const LONG = { head: 'I', insecure: 'k', silent: 's', 'show-error': 'S', verbose: 'v', include: 'i', location: 'L', fail: 'f', output: 'o', 'max-time': 'm', request: 'X', 'write-out': 'w', 'connect-timeout': 'CT' };
const KNOWN = 'aEKCbcdqDfFPGgIHhikjlLMmnNoZxUpQreJORXSsYytzTBuAvVw';   // toutes les lettres de curl 8.14.1 (man curl)
const WITHARG = ['o', 'm', 'X', 'w', 'CT'];
/* { f: {lettre: valeur}, urls } | { bad: [lignes] } (erreur réelle) | { todo: option } (réelle, non simulée) */
function parse(a) {
  const f = {}, urls = []; const need = x => ({ bad: ['curl: option ' + x + ': requires parameter'] });
  for (let i = 0; i < a.length; i++) {
    const x = a[i]; if (x[0] !== '-' || x === '-') { urls.push(x); continue; }
    if (x[1] === '-') { const k = LONG[x.slice(2)]; if (!k) return { todo: x }; if (WITHARG.indexOf(k) < 0) f[k] = true; else { if (a[i + 1] === undefined) return need(x); f[k] = a[++i]; } continue; }
    for (let j = 1; j < x.length; j++) {
      const c = x[j]; if (KNOWN.indexOf(c) < 0) return { bad: ['curl: option ' + x + ': is unknown'] };
      if (WITHARG.indexOf(c) >= 0) { const v = x.slice(j + 1) || a[++i]; if (v === undefined) return need(x); f[c] = v; break; }
      if ('IksSviLf'.indexOf(c) < 0) return { todo: '-' + c }; f[c] = true;
    }
  }
  return { f, urls };
}

/* ------------------------------------------------------------------ réponses */
const REASON = { 200: 'OK', 301: 'Moved Permanently', 302: 'Found', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 502: 'Bad Gateway', 503: 'Service Unavailable' };
const NGT = { 302: '302 Found', 503: '503 Service Temporarily Unavailable' };
function bodyOf(res) {
  if (res.page) return res.page.html || '';
  if (res.error) return '<html><head><title>' + res.error.code + ' - ' + res.error.title + '</title></head><body>' + res.error.detail + '</body></html>';
  const t = res.status + ' ' + (REASON[res.status] || '');
  if (res.serverKind === 'nginx') { const n = NGT[res.status] || t; return '<html>\n<head><title>' + n + '</title></head>\n<body>\n<center><h1>' + n + '</h1></center>\n<hr><center>nginx</center>\n</body>\n</html>\n'; }
  if (res.serverKind === 'apache') {
    const p = { 301: 'The document has moved <a href="' + res.location + '">here</a>.', 302: 'The document has moved <a href="' + res.location + '">here</a>.', 403: 'You don\'t have permission to access this resource.', 404: 'The requested URL was not found on this server.' }[res.status];
    if (p) return '<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">\n<html><head>\n<title>' + t + '</title>\n</head><body>\n<h1>' + REASON[res.status] + '</h1>\n<p>' + p + '</p>\n</body></html>\n';
  }
  return '';
}
const bytes = t => unescape(encodeURIComponent(t)).length;
function headers(s, res, body) {
  const srv = { iis: 'Microsoft-IIS/10.0', pfsense: 'nginx', nginx: 'nginx' }[res.serverKind] || U.av('http-server-banner', 'Apache/2.4 (Debian) : numéro de version exact non vérifié');
  const h = ['HTTP/1.1 ' + res.status + ' ' + (REASON[res.status] || (res.error && res.error.title) || ''), 'Server: ' + srv, 'Date: ' + new Date(s.W.nowOf(s.d.id)).toUTCString(), 'Content-Type: text/html', 'Content-Length: ' + bytes(body)];
  if (res.location) h.push('Location: ' + res.location);
  return h;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const asn = t => { const d = new Date(t), p = n => (n < 10 ? '0' : '') + n; return MON[d.getUTCMonth()] + ' ' + (d.getUTCDate() < 10 ? ' ' : '') + d.getUTCDate() + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ' ' + d.getUTCFullYear() + ' GMT'; };
/* -v : bloc « Server certificate » écrit par curl avec OpenSSL */
function certLines(tls, host) {
  const c = tls && tls.cert; if (!c) return [];
  const l = ['* Server certificate:', '*  subject: CN=' + c.cn]; if (c.notBefore) l.push('*  start date: ' + asn(c.notBefore), '*  expire date: ' + asn(c.notAfter));
  if (tls.code === 'ERR_CERT_COMMON_NAME_INVALID') { l.push('*  subjectAltName does not match ' + (U.isIP(host) ? 'ipv4 address' : 'hostname') + ' ' + host); return l; }
  if (!U.isIP(host)) l.push('*  subjectAltName: host "' + host + '" matched cert\'s "' + ((c.san || [])[0] || c.cn) + '"');
  l.push('*  issuer: CN=' + (typeof c.issuer === 'string' ? c.issuer : c.cn)); if (tls.ok) l.push('*  SSL certificate verify ok.');
  return l;
}

/* ------------------------------------------------------------------ la commande */
const TRY = 'curl: try \'curl --help\' or \'curl --manual\' for more information';
E.curlRun = function (s, a, o, r, flavor) {
  const d = s.d, lx = flavor === 'lx'; const p = parse(a);
  const stop = lines => { lines.forEach(l => o.l(l, 'e')); r.ok = false; };
  if (p.bad) return stop(p.bad.concat(TRY));
  if (p.todo) { if (lx) o.l(E.lx.note('curl ' + p.todo), 'w'); else o.l('Option réelle de curl non gérée par le simulateur : ' + p.todo, 'w'); r.ok = false; return; }
  const f = p.f, url = p.urls[0]; if (!url) return stop(lx && a.length ? ['curl: (2) no URL specified', TRY] : [TRY]);
  const mute = f.s && !f.S, err = lines => { if (mute) r.ok = false; else stop(lines); };
  const sch = String(url).match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (lx && sch && !/^https?$/i.test(sch[1])) { if (/^(dict|file|ftps?|gophers?|imaps?|ldaps?|mqtt|pop3s?|rtmp[est]*|rtsp|scp|sftp|smbs?|smtps?|telnet|tftp|wss?)$/i.test(sch[1])) { o.l(E.lx.note('curl ' + sch[1] + '://'), 'w'); r.ok = false; return; } return err(['curl: (1) Protocol "' + sch[1] + '" not supported']); }
  const pu = WEB.parseUrl(url); if (!pu) return err(['curl: (3) URL using bad/illegal format or missing URL']);

  const res = WEB.fetch(s.W, d.id, url, { ignoreTls: !!f.k, noCache: false, noFollow: !f.L });
  let ms = 0, limited = false;
  if (res.err === 'timeout') {   // Windows abandonne au bout de 21 s ; Linux 6.12 après ses relances SYN, environ 2 min ; un voisin sans réponse ARP, 3 s
    ms = !lx ? 21045 : res.errCode === 'ERR_ADDRESS_UNREACHABLE' ? 3072 : 134512; const lim = Math.min(+f.m || Infinity, +f.CT || Infinity) * 1000; if (lim < ms) { ms = lim + 2; limited = true; }
  }
  s.env.advance(Math.max(1, Math.round(ms / 1000)));
  s.env.obs('http:' + d.id + ':' + url, !!res.ok);
  const at = res.finalUrl ? WEB.parseUrl(res.finalUrl) : res.url ? WEB.parseUrl(res.url) : pu;
  if (f.v && lx && at.scheme === 'https') { const tls = res.tls || (res.cert ? { ok: false, code: res.errCode, cert: res.cert } : null); certLines(tls, at.host).forEach(l => o.l(l)); }
  if (res.err) { err(E.curlError(Object.assign({ limited }, res, { port: at.port }), at.host, flavor, ms)); if (f.w && lx) o.l(f.w.replace(/%\{(http_code|response_code)\}/g, '000').replace(/\\n/g, '')); return; }
  const body = bodyOf(res), h = headers(s, res, body);
  if (f.v && lx) { o.l('> ' + (f.I ? 'HEAD ' : 'GET ') + at.path + at.query + ' HTTP/1.1'); o.l('> Host: ' + at.host); o.l('> User-Agent: curl/8.14.1'); o.l('> Accept: */*'); o.l('> '); h.forEach(l => o.l('< ' + l)); o.l('< '); }
  if (f.f && res.status >= 400) return err(['curl: (22) The requested URL returned error: ' + res.status]);
  if (f.I || f.i || (f.v && !lx)) { h.forEach(l => o.l(l)); o.blank(); }
  if (!f.I && body && !f.o) o.l(body.replace(/\n$/, ''));
  if (f.o && f.o !== '/dev/null' && lx) { const e = s.writeFile(f.o[0] === '/' ? f.o : s.abs(f.o), body, false); if (e) err(['curl: (23) client returned ERROR on write, 0 bytes in output']); else r.mutated = true; }
  if (f.w) { const t = f.w.replace(/%\{(http_code|response_code)\}/g, res.status).replace(/%\{redirect_url\}/g, res.location || '').replace(/%\{url_effective\}/g, res.finalUrl || url).replace(/\\n/g, ''); if (t) o.l(t); }
  if (!res.ok && lx) r.ok = true; else if (!res.ok) r.ok = res.status < 400;
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
