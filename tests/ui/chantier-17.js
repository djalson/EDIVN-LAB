/* Chapitre 17 par l'interface (docs/CHANTIERS.md) : les incidents se traitent à la souris et au clavier, comme un joueur.
   1. campagne : le chapitre 17 est verrouillé, puis s'ouvre sur sa mise en place ; l'examen s'ouvre après 7 tickets ;
   2. sec_partage_e : Gestion de l'ordinateur, partages E et E$ ;
   3. sec_ssh_expose : pfSense (Port Forward supprimé), nano dans la console de SRV-WEB, clôture par une connexion SSH ;
   4. sec_dmz_contournee : tabulation dans nano, navigateur de PCEXT (session locale, visite malgré une alerte de certificat) ;
   5. sec_utilman : bouton d'ergonomie détourné (invite SYSTÈME), puis remis en état ;
   6. sec_llmnr : fausse fenêtre d'identification, éditeur de GPO, mot de passe changé dans ADUC ;
   7. sec_arp : alerte de clé de PuTTY ; sec_rancon : Sessions et Fichiers ouverts.
   Chaque incident doit se clore à 100 sans fausse manipulation. EDIVN_SHOTS=<dossier> : captures ; EDIVN_ONLY=<mot> : une seule partie. */
'use strict';
const { chromium } = require('playwright'); const path = require('path');
const URL = require('url').pathToFileURL(path.join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
const DOM = ['TOULOUSE\\Administrateur', 'Adm!n2026'], ACC = { 'SRV-DC1': DOM, 'SRV-FIC': DOM, 'PC-ADM': ['tssr', 'Tssr-2026!'], PCEXT: ['tssr', 'Tssr-2026!'], 'PC-01': ['a.martin', 'Compta#2026'], 'PC-02': ['b.durand', 'Ress0urces!'] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(8000); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  let ok = true, ns = 0; const chk = (n, c, more) => { console.log((c ? '✓ ' : '✗ ') + n + (c || !more ? '' : '\n    ' + String(more).slice(-500))); if (!c) ok = false; };
  const shot = async n => { if (process.env.EDIVN_SHOTS) await p.screenshot({ path: path.join(process.env.EDIVN_SHOTS, String(++ns).padStart(2, '0') + '-' + n + '.png') }); };

  /* ---- outils */
  const wait = ms => p.waitForTimeout(ms), V = s => p.locator(s + ' >> visible=true'), top = () => V('.win.active').last();
  const keys = async (...a) => { for (const k of a) await p.keyboard.press(k); };
  const begin = async id => { await p.goto('about:blank'); await p.goto(URL + '#legacy'); await p.waitForFunction(() => window.SIM_APP); await p.evaluate(id => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'u1', faultId: id }), id); await wait(500); };
  const tab = async t => { await p.locator('.tabs .tab', { hasText: new RegExp('^' + t) }).first().click(); await wait(200); };
  const opened = d => p.locator('.tabs .tab', { hasText: new RegExp('^' + d) }).count();
  /* carte → équipement → entrée du menu ; ou onglet déjà ouvert */
  const node = async (d, what) => { if (await opened(d)) { await tab(d); return false; } await tab(d === 'PCEXT' ? 'Extérieur' : 'Toulouse'); await p.locator('.map .node', { has: p.locator('.nm', { hasText: new RegExp('^' + d + '$') }) }).first().click(); await p.getByText(what).first().click(); await wait(600); return true; };
  const screen = async (d, pwd) => {
    await node(d, /Utiliser le poste|Ouvrir la session/); if (!await V('.logon').count()) return; const c = ACC[d];
    await V('.logon').first().click(); await wait(200); const u = V('.logon input[type=text]'); if (await u.count()) await u.first().fill(c[0]); await V('.logon input[type=password]').first().fill(pwd || c[1]); await keys('Enter'); await V('.taskbar').first().waitFor(); await wait(400);
  };
  const find = async q => { await V('.taskbar .search').first().click(); await V('.startmenu input').first().fill(q); await wait(100); await keys('Enter'); await wait(500); };
  const line = async (t, ms) => { await p.keyboard.type(t); await keys('Enter'); await wait(ms || 250); return await V('.term').count() ? V('.term').last().innerText() : ''; };
  const lines = async (l, ms) => { let t = ''; for (const x of l) t = await line(x, ms); return t; };
  const console_ = async (d, l, ms) => { const first = await node(d, /câble console|Console \(/); const login = !first ? [] : /^SW/.test(d) ? ['', 'enable', 'Enable#2026'] : ['tssr', 'Tssr-2026!']; await lines(login, 400); return lines(l, ms); };
  const url = async u => { await V('.baddr').last().fill(u); await keys('Enter'); await wait(900); };
  const bypass = async () => { if (await V('.bwarn').count()) { await V('.bwarn button').filter({ hasText: 'Paramètres avancés' }).click(); await V('.bwarn a').filter({ hasText: 'Continuer' }).click(); await wait(900); } };
  const row = t => top().locator('.lvr', { hasText: t }).first();
  const menu = async (loc, item) => { await loc.click({ button: 'right' }); await wait(120); await p.getByText(item, { exact: true }).last().click(); await wait(350); };
  /* arbre d'une console MMC : déplie les ancêtres, puis choisit le nœud */
  const tree = async ks => { for (const k of ks.slice(0, -1)) { const e = top().locator('.tvr[data-k="' + k + '"]').first().locator('.tvx'); if (/▸/.test(await e.innerText())) await e.click(); await wait(80); } const n = top().locator('.tvr[data-k="' + ks[ks.length - 1] + '"]').first(); await n.click(); await wait(200); return n; };
  const state = () => p.evaluate(() => { const m = SIM_APP.run.m; return m.state + ' ' + m.parts[0].rt.status + ' ' + m.counters.detour + '/' + m.counters.regress + ' ' + (m.result ? m.result.total : '-') + ' ' + m.trace.filter(e => e.cls === 'detour' || e.cls === 'regress').map(e => e.text).join(' ; ') + ' ' + m.parts[0].rt.probes.filter(x => !x.ok).map(x => x.why).join(' | '); });
  const closed = async n => { await p.waitForFunction(() => SIM_APP.run.m.state === 'done', null, { timeout: 6000 }).catch(() => { }); const s = await state(); chk(n + ' : clos à 100, aucune fausse manipulation', /^done resolved 0\/0 100/.test(s), s); };
  const only = process.env.EDIVN_ONLY, part = async (name, fn) => { if (only && name.indexOf(only) < 0) return; const t = Date.now(); try { await fn(); } catch (e) { await shot('echec-' + name); chk(name + ' : ' + e.message.split('\n').slice(0, 3).join(' '), false, await state().catch(() => '')); } console.log('  (' + name + ' : ' + ((Date.now() - t) / 1000).toFixed(1) + ' s)'); };

  /* ---- 1. campagne et examen */
  await part('campagne', async () => {
    const prof = f => p.evaluate(f => { const q = SIM.game.profile(); f.exams.forEach(i => { q.camp.exams[i] = 80; }); q.camp.ok = q.camp.ok || {}; f.ok.forEach(i => { q.camp.ok[i] = 90; }); SIM.game.saveProfile(q); SIM_APP.home(); }, f).then(() => wait(300)).then(() => p.click('.cnavb[data-tab=camp]')).then(() => wait(200));
    await p.goto(URL); await p.waitForFunction(() => window.SIM_APP); await wait(300); const n = p.locator('.cpathx .cnode', { hasText: 'Incidents de sécurité' });
    await prof({ exams: Array.from({ length: 15 }, (x, i) => i + 1), ok: [] }); chk('chapitre 17 annoncé, verrouillé derrière le chapitre 16', await n.count() === 1 && await n.isDisabled());
    await prof({ exams: [16], ok: [] }); chk('examen du chapitre 16 réussi : il s’ouvre', await n.isEnabled()); await n.click(); await wait(200);
    chk('mise en place à faire, examen fermé', /chapitre 17/i.test(await p.textContent('.ccard .ckick')) && await p.$eval('.ccard [data-act=exam]', e => e.disabled)); await shot('campagne');
    await p.click('.ccard [data-act=ticket]'); await p.click('.chmodal .btn.primary'); await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m); await wait(300);
    chk('premier ticket : la mise en place, sans les commandes', await p.evaluate(() => SIM_APP.run.m.parts[0].id === 'sec_mise_en_place') && !/ip dhcp snooping vlan|gpupdate|username admin/.test(await p.innerText('.ticket')));
    await prof({ exams: [], ok: ['sec_mise_en_place', 'sec_partage_e', 'sec_spouleur', 'sec_type7', 'sec_snooping_casse', 'sec_utilman', 'sec_llmnr'] }); await n.click(); await wait(150); chk('6 tickets sur 7 : examen encore fermé', await p.$eval('.ccard [data-act=exam]', e => e.disabled));
    await prof({ exams: [], ok: ['sec_dhcp_pirate'] }); await n.click(); await wait(150); await p.click('.ccard [data-act=exam]'); await wait(300);
    await p.locator('.modal button', { hasText: 'Commencer l’examen' }).click(); await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m.camp && SIM_APP.run.m.camp.exam);
    chk('examen lancé sur un incident du chapitre', await p.evaluate(() => /^sec_/.test(SIM_APP.run.m.parts[0].id) && SIM_APP.run.m.parts[0].id !== 'sec_mise_en_place'));
  });

  /* ---- 2. partage de tout le disque */
  await part('partage', async () => {
    await begin('sec_partage_e'); await screen('SRV-FIC'); await find('gestion de l’ordi'); if (await top().locator('.tvr', { hasText: 'Dossiers partagés' }).count() && !await row('E$').count()) await top().locator('.tvr', { hasText: 'Partages' }).last().click();
    const cell = t => top().locator('.lvr').getByText(t, { exact: true }).first();
    await menu(cell('E$'), 'Arrêter le partage'); chk('partage administratif E$ : la console prévient qu’il revient', /E\$|administrat/i.test(await top().innerText())); await keys('Enter'); await wait(300);
    await menu(cell('E'), 'Arrêter le partage'); await top().getByText('Oui', { exact: true }).click(); await wait(400); await shot('partage');
    await closed('partage E'); chk('le partage E a disparu, les autres restent', await p.evaluate(() => { const s = SIM_APP.run.W.dev['SRV-FIC'].win.shares; const n = (Array.isArray(s) ? s.map(x => x.name) : Object.keys(s)); return !n.includes('E') && n.includes('Commun'); }));
  });

  /* ---- 3. SSH ouvert sur Internet */
  await part('ssh', async () => {
    await begin('sec_ssh_expose'); await screen('PC-ADM'); await find('edge'); await url('https://10.10.0.1'); await bypass();
    await V('.pfw-login input[type=text]').fill('admin'); await V('.pfw-login input[type=password]').fill('pfSense#2026'); await V('.pfw-login .btn-primary').click(); await wait(600);
    await V('.pfw-mi').filter({ hasText: 'Firewall' }).first().click(); await wait(120); await V('.pfw-mi.open .pfw-dd a').filter({ hasText: 'NAT' }).first().click(); await wait(500);
    const box = await V('.pfw-table').first().evaluate(t => { const a = t.getBoundingClientRect().right, b = t.closest('.pfw-panel').getBoundingClientRect().right; if (a > b + 1) return a <= b + 1 ? '' : a + ' > ' + b; }); chk('pfSense : le tableau des redirections tient dans son panneau', !box, box);
    /* la police du système change d'un poste à l'autre : même contrôle avec une police plus large */
    const large = await V('.pfw-table').first().evaluate(t => { const r = t.closest('.pfw'), f = r.style.fontFamily; r.style.fontFamily = '"DejaVu Sans", Verdana, sans-serif'; const o = Math.round(t.getBoundingClientRect().right - t.closest('.pfw-panel').getBoundingClientRect().right); r.style.fontFamily = f; return o > 1 ? 'dépasse de ' + o + ' px' : ''; }); chk('pfSense : il y tient aussi avec une police large', !large, large);
    await V('.pfw-main tr').filter({ hasText: 'dépannage vendredi' }).locator('[title*="elete"]').first().click(); await wait(200); await p.getByText('Confirm', { exact: true }).click(); await wait(300); await V('.pfw-main .btn').filter({ hasText: /Apply/ }).first().click(); await wait(400);
    chk('la publication du site (443) est gardée', /443/.test(await V('.pfw-main').last().innerText()) && !/dépannage/.test(await V('.pfw-main').last().innerText())); await shot('pfsense');
    let t = await console_('SRV-WEB', ['sudo ufw delete allow 22/tcp', 'Tssr-2026!'], 400); chk('ufw : la règle IPv4 et sa jumelle v6 partent ensemble', /Rule deleted\s+Rule deleted \(v6\)/.test(t), t);
    chk('le journal des actions attribue l’effet à la commande sudo', await p.evaluate(() => SIM_APP.run.m.trace.some(e => /^sudo ufw delete/.test(e.text) && e.cls === 'progress')));
    await line('sudo nano /etc/ssh/sshd_config', 500); await keys(...Array(8).fill('ArrowDown'), 'End', 'Backspace', 'Backspace', 'Backspace'); await p.keyboard.type('no'); await keys('Control+o', 'Enter'); await wait(150); await keys('Control+x'); await wait(300);
    t = await lines(['grep ^PasswordAuth /etc/ssh/sshd_config', 'sudo sshd -t', 'sudo systemctl restart ssh', 'sudo journalctl -u ssh | grep Accepted'], 350); chk('nano a changé la bonne ligne', /PasswordAuthentication no/.test(t), t); chk('le journal prouve que seul PC-ADM est entré', /sshd-session\[\d+\]: Accepted publickey for tssr from 10\.10\.30\.10/.test(t) && !/Accepted password/.test(t), t);
    await tab('PC-ADM'); await find('cmd'); await line('ssh tssr@10.10.50.10', 900); await closed('SSH exposé');
  });

  /* ---- 4. accès direct qui contourne le pare-feu */
  await part('dmz', async () => {
    await begin('sec_dmz_contournee'); await screen('PCEXT'); chk('PCEXT : session du compte local ouverte', await V('.taskbar').count() > 0); await find('navigateur'); await url('https://vitrine.formatech.fr'); chk('le site officiel ne répond pas', /trop long/.test(await top().innerText()));
    await url('https://198.51.100.130'); chk('l’adresse inconnue répond', /pas privée/.test(await top().innerText()));
    await console_('SRV-WEB', ['sudo ifdown eth1', 'Tssr-2026!', 'sudo nano /etc/network/interfaces'], 450);
    await keys(...Array(13).fill('ArrowDown'), 'End', 'Enter', 'Tab'); await p.keyboard.type('gateway 10.10.50.1'); await keys('ArrowDown', 'Home', ...Array(6).fill('Control+k')); await shot('nano'); await keys('Control+o', 'Enter'); await wait(150); await keys('Control+x'); await wait(300);
    const t = await lines(['sudo systemctl restart networking', 'ip route'], 500); chk('la route par défaut repasse par pfSense', /default via 10\.10\.50\.1 dev eth0/.test(t), t);
    await tab('PCEXT'); await url('https://198.51.100.2'); await bypass(); await closed('DMZ contournée (site ouvert par son adresse)');
  });

  /* ---- 5. bouton d'ergonomie détourné */
  await part('utilman', async () => {
    await begin('sec_utilman'); await screen('PC-02'); const out = async () => { await V('.taskbar .startb').first().click(); await wait(200); await V('.startmenu .ri[title=Alimentation]').click(); await wait(150); await p.getByText('Se déconnecter').last().click(); await V('.logon').first().waitFor(); await wait(300); };
    await out(); await V('.logon').first().click(); await wait(150); await V('.ease').click(); await wait(400); const t = await line('whoami'); chk('le bouton ouvre une invite de commandes SYSTÈME', /autorite nt\\syst/i.test(t), t); await shot('utilman');
    await line('sfc /scannow', 1); /* tapé pendant que sfc travaille : gardé, puis joué à l'invite suivante */ await line('net user Admin /delete', 1500); const u = await line('net user', 400); chk('frappe en avance : la commande tapée pendant sfc est jouée ensuite', /CBS\.log[\s\S]*>net user Admin \/delete/i.test(u), u); chk('compte Admin supprimé', !/\bAdmin\b(?!istr)/.test(u.slice(u.lastIndexOf('net user'))), u); await V('.easettl button').click(); await wait(200);
    await V('.ease').click(); await wait(300); chk('fichier réparé : le vrai menu d’ergonomie revient', /Narrateur/.test(await p.innerText('body'))); await closed('Ergonomie');
  });

  /* ---- 6. LLMNR : faux serveur, GPO, mot de passe */
  await part('llmnr', async () => {
    await begin('sec_llmnr'); await screen('PC-01'); await find('explorateur'); await top().locator('input').first().fill('\\\\SRV-FICH'); await keys('Enter'); await wait(500);
    chk('\\\\SRV-FICH : une fenêtre demande un mot de passe', /Sécurité Windows/.test(await top().innerText()) && /SRV-FICH/i.test(await top().innerText())); await shot('faux-serveur'); await top().getByText('Annuler', { exact: true }).click(); await wait(200);
    await console_('SW-T3', ['configure terminal', 'interface fa0/3', 'shutdown', 'end']);
    await screen('SRV-DC1'); await find('gestion de stratégie'); const g = await p.evaluate(() => SIM_APP.run.W.dev['SRV-DC1'].win.ad.gpos.find(x => x.name === 'GPO_Sans_LLMNR').id); await menu(await tree(['gpos', 'g:' + g]), 'Modifier…');
    const A = 'computer|Stratégies', M = A + '/Modèles d’administration'; await tree(['computer', A, M, M + '/Réseau', M + '/Réseau/Client DNS'].filter((k, i) => i)); await row('multidiffusion').dblclick(); await wait(250); await shot('gpo-llmnr'); await top().locator('label', { hasText: /^Activé$/ }).click(); await top().locator('button', { hasText: 'OK' }).click(); await wait(250);
    chk('« Désactiver la résolution… » : Activé', /Activé/.test(await row('multidiffusion').innerText()));
    await find('utilisateurs et ordi'); await top().locator('.tvr', { hasText: 'toulouse.local' }).first().click(); await wait(150);
    const ou = await p.evaluate(() => SIM_APP.run.W.dev['SRV-DC1'].win.ad.users.find(u => u.sam === 'a.martin').ou); await p.evaluate(ou => { const w = SIM_APP.run.surfaces['SRV-DC1'].desk.wm.wins.filter(w => w.mmc && !w.closed).pop(); w.mmc.tree.select(ou, true); }, ou); await wait(200);
    await menu(row(/Martin/), 'Réinitialiser le mot de passe…'); const pw = top().locator('input[type=password]'); await pw.nth(0).fill('Nouveau#Compta26'); await pw.nth(1).fill('Nouveau#Compta26'); await top().getByText('OK', { exact: true }).click(); await wait(300); await shot('aduc'); await keys('Enter');
    for (const d of ['PC-02', 'PC-ADM']) { await screen(d); await find('cmd'); await line('gpupdate /force', 1500); }
    const t = await line('ping srv-fich', 900); chk('ping srv-fich : plus personne ne répond', /impossible de trouver|n’a pas pu trouver/i.test(t.slice(t.lastIndexOf('srv-fich') - 40)), t); await screen('PC-01'); await find('cmd'); await line('gpupdate /force', 1500); await line('gpresult /r', 900); await closed('LLMNR');
  });

  /* ---- 7. alerte de clé de PuTTY ; sessions ouvertes sur le serveur de fichiers */
  await part('putty', async () => {
    await begin('sec_arp'); await screen('PC-ADM'); await find('putty'); await top().locator('input').first().fill('10.10.10.30'); await top().getByText('Open', { exact: true }).click(); await wait(600);
    const t = await p.innerText('body'); await shot('putty'); chk('PuTTY : boîte « Security Alert » avec une empreinte', /PuTTY Security Alert/.test(t) && /SHA256:/.test(t), t);
  });
  await part('sessions', async () => {
    await begin('sec_rancon'); await screen('SRV-FIC'); await find('gestion de l’ordi'); await top().locator('.tvr', { hasText: 'Fichiers ouverts' }).first().click().catch(() => { }); await wait(300); chk('Fichiers ouverts : les fichiers de a.martin', /a\.martin/i.test(await top().innerText()));
    await top().locator('.tvr', { hasText: /Sessions/ }).first().click(); await wait(300); await shot('sessions'); chk('Sessions : a.martin et son poste', /a\.martin/i.test(await top().innerText())); await menu(row(/a\.martin/i), 'Fermer la session'); if (await top().getByText('Oui', { exact: true }).count()) await top().getByText('Oui', { exact: true }).click(); await wait(400);
    const s = await state(); chk('fermer la session n’est pas une fausse manipulation', / 0\/0 /.test(s), s);
  });

  chk('aucune erreur de page', !errs.length, errs.slice(0, 5).join('\n    ')); await b.close();
  console.log(ok ? 'OK chapitre 17' : 'ÉCHEC chapitre 17'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('✗ ' + e.message); process.exit(1); });
