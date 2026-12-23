/* ============================================================================
   Debian 13 — apt, apt-get, apt-cache (apt 3.0.4). Textes, ordre des lignes et codes de retour relevés sur Debian 13.8, y compris
   quand la résolution de noms ou la connexion à deb.debian.org échoue. Non montrés : la taille des téléchargements et les dépendances
   tirées par un paquet (le simulateur ne les connaît pas), et la version d'un paquet quand elle n'a pas été relevée.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net; const E = SIM.emu, L = E.L, B = E.lx, C = B.cmds; const NOTE = B.note;
const isRoot = s => s.euser() === 'root';
const KNOWN = { traceroute: 'traceroute', 'net-tools': 'net-tools', tcpdump: 'tcpdump', lsof: 'lsof', 'netcat-openbsd': 'netcat-openbsd', nc: 'netcat-openbsd', telnet: 'telnet', rsync: 'rsync', tree: 'tree', htop: 'htop', 'mtr-tiny': 'mtr-tiny', mtr: 'mtr-tiny', zip: 'zip', unzip: 'unzip', vim: 'vim', wget: 'wget', dnsutils: 'bind9-dnsutils', 'bind9-dnsutils': 'bind9-dnsutils', curl: 'curl', nano: 'nano', ufw: 'ufw', 'iputils-ping': 'iputils-ping' };
/* paquets Debian qui existent bel et bien, mais que le simulateur n'installe pas : le dire, au lieu de prétendre qu'ils sont introuvables */
const REAL = 'acl adduser ansible apache2 apache2-utils apparmor apparmor-utils apt-transport-https apticron aptitude arp-scan arping at attr auditd autofs autossh bash bash-completion bc bind9 bind9-host bind9-utils borgbackup bridge-utils btop btrfs-progs build-essential bzip2 ca-certificates certbot chrony cifs-utils clamav clamav-daemon cmake cockpit coreutils cowsay cron cryptsetup debian-goodies default-jdk default-jre dhcpcd dialog dnsmasq docker-cli docker-compose docker.io dovecot-imapd duplicity e2fsprogs ethtool etckeeper exim4 fail2ban fdisk ffmpeg figlet file fio firewalld fping freeradius ftp gawk gcc gdb git git-lfs glances glpi gnupg golang gparted grub-pc haproxy hdparm hostapd hping3 hydra iftop ifupdown ifupdown2 inetutils-telnet inotify-tools iotop iperf iperf3 iproute2 ipset iptables iptables-persistent isc-dhcp-client isc-dhcp-server jq kea keepalived kexec-tools krb5-user ldap-utils libapache2-mod-php libapache2-mod-security2 libnss-ldapd libpam-google-authenticator links linux-image-amd64 lm-sensors locales logrotate logwatch lsb-release lshw lvm2 lynis lynx mailutils make man-db mariadb-client mariadb-server masscan mc mdadm memcached minicom moreutils mosh msmtp nagios4 ncdu ncat neofetch netdata nethogs nfs-common nfs-kernel-server nftables nginx ngrep nikto nmap nodejs npm nsd ntp ntpdate ntpsec nut open-vm-tools openjdk-21-jre openssh-client openssh-server openssl openvpn parted passwd patch php php-cli php-curl php-fpm php-gd php-intl php-ldap php-mbstring php-mysql php-xml php-zip php8.4 php8.4-fpm php8.4-mysql phpmyadmin podman postfix postgresql prometheus prometheus-node-exporter psmisc pv python3 python3-pip python3-venv qemu-guest-agent rclone realmd redis redis-server resolvconf restic ripgrep rkhunter rng-tools-debian rsyslog ruby samba samba-client screen sed shellcheck smartmontools smbclient snmp snmpd snort socat software-properties-common sqlite3 squid sshfs sshpass sssd strace stress stress-ng strongswan sudo suricata syslog-ng sysstat systemd-resolved systemd-timesyncd tar tasksel tcpflow terminator testdisk tftpd-hpa tigervnc-viewer time tmux tshark tzdata unattended-upgrades unbound usbutils util-linux varnish vim-tiny vlan vsftpd wakeonlan whois wireguard wireguard-tools wireshark wpasupplicant xfsprogs xz-utils zabbix-agent zabbix-server-mysql zfsutils-linux zsh zstd'.split(' ');
/* versions relevées sur Debian 13.8 ; les autres restent muettes */
const VER = { curl: '8.14.1-2+deb13u7', wget: '1.25.0-2' };
const DEB = 'http://deb.debian.org/debian', SUITES = [[DEB, 'trixie'], [DEB, 'trixie-updates'], [DEB + '-security', 'trixie-security']];

/* joindre deb.debian.org : null si tout va bien, sinon les lignes d'erreur telles qu'apt les écrit (first : celles de la première tentative) */
function reach(s) {
  const d = s.d, h = 'deb.debian.org'; const rs = N.resolve(s.W, d.id, h); s.env.advance(2); s.env.obs('resolve:' + d.id + ':' + h, !!rs.ok);
  if (!rs.ok) { const t = 'Temporary failure resolving \'' + h + '\''; return { first: [t], all: t }; }
  const c = N.connect(s.W, d.id, rs.ip, 'tcp', 80); if (c.state === 'open') return null;
  const at = h + ':80 (' + rs.ip + ')'; const all = 'Unable to connect to ' + h + ':http:';
  if (c.state === 'refused') { s.env.advance(1); return { first: ['Could not connect to ' + at + '. - connect (111: Connection refused)', all], all }; }
  if (c.state === 'timeout') { s.env.advance(10); return { first: ['Could not connect to ' + at + ', connection timed out', all], all }; }
  return { first: ['Cannot initiate the connection to ' + at + '. - connect (' + (c.state === 'noroute' ? '101: Network is unreachable' : '113: No route to host') + ')', all], all };
}

function apt(s, a, o, r, name) {
  const d = s.d; const neu = name === 'apt'; const ERR = neu ? 'Error: ' : 'E: ', WARN = neu ? 'Warning: ' : 'W: '; d.pkgs = d.pkgs || B.DEFAULT_PKGS.slice();
  if (a.some(x => x === '-v' || x === '--version')) { o.l('apt 3.0.4 (amd64)'); return 0; } if (a.some(x => x === '-h' || x === '--help')) { B.usage(o, name); return 0; }
  const long = a.find(x => /^--/.test(x) && !/^--(yes|assume-yes|assume-no|quiet|installed|upgradable|all-versions|no-install-recommends|no-install-suggests|install-suggests|reinstall|purge|auto-remove|autoremove|simulate|dry-run|download-only|fix-broken|fix-missing|only-upgrade|allow-\w[\w-]*|show-upgraded|verbose-versions|option.*|target-release.*|names-only|full|no-download|force-yes|no-upgrade|color|no-color|update)$/.test(x));
  if (long) { o.l(ERR + 'Command line option ' + long + ' is not understood in combination with the other options', 'e'); return 100; }
  const verb = a.filter(x => x[0] !== '-')[0]; const args = a.slice(a.indexOf(verb) + 1).filter(x => x[0] !== '-'); const has = re => a.some(x => re.test(x));
  if (!verb) { B.usage(o, name); return 0; }
  const yes = has(/^(-[a-z]*y[a-z]*|--yes|--assume-yes)$/), quiet = has(/^(-q+|-y?q+y?|--quiet)$/), qq = has(/^-y?qq+y?$/), sim = has(/^(-s|--simulate|--dry-run)$/);
  const steps = (...l) => { if (!qq && (!neu || quiet)) l.forEach(t => o.l(t + '...' + (quiet ? '' : ' Done'))); }; const lists = () => steps('Reading package lists', 'Building dependency tree', 'Reading state information');
  const count = (up, add, del) => { if (qq) return; if (neu) { o.l('Summary:'); o.l('  Upgrading: ' + up + ', Installing: ' + add + ', Removing: ' + del + ', Not Upgrading: 0'); } else o.l(up + ' upgraded, ' + add + ' newly installed, ' + del + ' to remove and 0 not upgraded.'); };
  const NEEDROOT = /^(update|install|reinstall|upgrade|remove|purge|full-upgrade|dist-upgrade|autoremove|autopurge|clean|autoclean)$/;
  if (NEEDROOT.test(verb) && !isRoot(s) && !sim) {
    if (verb === 'update') { steps('Reading package lists'); o.l(ERR + 'Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)', 'e'); o.l(ERR + 'Unable to lock directory /var/lib/apt/lists/', 'e'); }
    else { o.l(ERR + 'Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)', 'e'); o.l(ERR + 'Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?', 'e'); }
    return 100;
  }
  const ask = (go) => { if (yes) { go(o); r.mutated = true; return 0; } if (has(/^--assume-no$/)) { o.l('Abort.'); return 1; } if (neu) o.blank(); r.ask = { prompt: neu ? 'Continue? [Y/n] ' : 'Do you want to continue? [Y/n] ', echo: true, cb: l => { const out = new E.Out(); if (/^\s*(y|$)/i.test(l)) { const st = go(out); return { out: out.lines, status: st || 0, mutated: true }; } out.l('Abort.'); return { out: out.lines, status: 1 }; } }; };
  const ver = p => VER[p] ? ' (' + VER[p] + ')' : '';

  if (verb === 'update') {
    const ko = reach(s); s.env.advance(4); const url = (i, w) => w + ':' + (i + 1) + ' ' + SUITES[i][0] + ' ' + SUITES[i][1] + ' InRelease';
    if (!ko) { [0, 1, 2].forEach(i => o.l(url(i, 'Hit'))); steps('Reading package lists'); if (neu) o.l('All packages are up to date.'); return 0; }
    [0, 1, 2, 2, 1, 0, 0, 1, 2].forEach(i => o.l(url(i, 'Ign'))); [2, 1, 0].forEach(i => { o.l(url(i, 'Err')); (i ? [ko.all] : ko.first).forEach(t => o.l('  ' + t)); });
    steps('Reading package lists'); if (neu) o.l('All packages are up to date.');
    SUITES.forEach(x => o.l(WARN + 'Failed to fetch ' + x[0] + '/dists/' + x[1] + '/InRelease  ' + ko.all, 'e')); o.l(WARN + 'Some index files failed to download. They have been ignored, or old ones used instead.', 'e'); return 0;
  }
  if (verb === 'install' || verb === 'reinstall') {
    lists(); if (!args.length) { count(0, 0, 0); return 0; }
    const real = args.find(x => !KNOWN[x] && REAL.indexOf(x.replace(/=.*/, '')) >= 0 || /[=/]/.test(x) || /\.deb$/.test(x)); if (real) { o.l(NOTE(name + ' ' + verb + ' ' + real), 'w'); return 1; }
    const bad = args.filter(x => !KNOWN[x]); if (bad.length) { bad.forEach(b => o.l(ERR + 'Unable to locate package ' + b, 'e')); return 100; }
    const want = U.uniq(args.map(x => KNOWN[x])); const old = want.filter(x => d.pkgs.indexOf(x) >= 0), fresh = want.filter(x => d.pkgs.indexOf(x) < 0);
    if (old.length && (verb === 'reinstall' || has(/^--reinstall$/))) { o.l(NOTE(name + ' reinstall'), 'w'); return 1; }
    old.forEach(x => o.l(x + ' is already the newest version' + ver(x) + '.')); if (!fresh.length) { count(0, 0, 0); return 0; }
    if (neu) { o.l('Installing:'); o.l('  ' + fresh.join('  ')); o.blank(); } else { o.l('The following NEW packages will be installed:'); o.l('  ' + fresh.join(' ')); } count(0, fresh.length, 0); if (sim) return 0;
    return ask(out => {
      const ko = reach(s); const ln = (x, i, w) => w + ':' + (i + 1) + ' ' + DEB + ' trixie/main amd64 ' + x + ' amd64' + (VER[x] ? ' ' + VER[x] : ''); if (neu) out.blank();
      if (ko) {
        for (let k = 0; k < 3; k++) fresh.forEach((x, i) => out.l(ln(x, i, 'Ign'))); fresh.forEach((x, i) => { out.l(ln(x, i, 'Err')); (i ? [ko.all] : ko.first).forEach(t => out.l('  ' + t)); });
        fresh.forEach(x => out.l(ERR + 'Failed to fetch ' + DEB + '/pool/main/' + x[0] + '/' + x + '/' + x + (VER[x] ? '_' + VER[x] : '') + '_amd64.deb  ' + ko.all, 'e')); out.l(ERR + 'Unable to fetch some archives, maybe run apt-get update or try with --fix-missing?', 'e'); return 100;
      }
      fresh.forEach((x, i) => out.l(ln(x, i, 'Get'))); fresh.forEach(x => { out.l('Selecting previously unselected package ' + x + '.'); out.l('Unpacking ' + x + ver(x) + ' ...'); }); fresh.forEach(x => { out.l('Setting up ' + x + ver(x) + ' ...'); d.pkgs.push(x); });
      s.env.advance(12); s.env.touch('pkg'); return 0;
    });
  }
  if (verb === 'remove' || verb === 'purge') {
    lists(); const real = args.find(x => !KNOWN[x] && REAL.indexOf(x) >= 0 && d.pkgs.indexOf(x) < 0); if (real) { o.l(NOTE(name + ' ' + verb + ' ' + real), 'w'); return 1; }
    const bad = args.filter(x => !KNOWN[x] && d.pkgs.indexOf(x) < 0); if (bad.length) { bad.forEach(b => o.l(ERR + 'Unable to locate package ' + b, 'e')); return 100; }
    const want = U.uniq(args.map(x => KNOWN[x] || x)); const got = want.filter(x => d.pkgs.indexOf(x) >= 0); want.filter(x => got.indexOf(x) < 0).forEach(x => o.l('Package \'' + x + '\' is not installed, so not removed')); if (!got.length) { count(0, 0, 0); return 0; }
    const st = verb === 'purge' ? '*' : ''; if (neu) { o.l('REMOVING:'); o.l('  ' + got.map(x => x + st).join('  ')); o.blank(); } else { o.l('The following packages will be REMOVED:'); o.l('  ' + got.map(x => x + st).join(' ')); } count(0, 0, got.length); if (sim) return 0;
    return ask(out => { if (neu) out.blank(); got.forEach(x => { out.l('Removing ' + x + ver(x) + ' ...'); d.pkgs.splice(d.pkgs.indexOf(x), 1); }); s.env.advance(5); s.env.touch('pkg'); return 0; });
  }
  if (/^(upgrade|full-upgrade|dist-upgrade)$/.test(verb)) { lists(); steps('Calculating upgrade'); count(0, 0, 0); return 0; }
  if (/^(autoremove|autopurge)$/.test(verb)) { lists(); count(0, 0, 0); return 0; } if (verb === 'clean' || verb === 'autoclean') return 0; if (verb === 'check') { lists(); return 0; }
  if (verb === 'list' && neu && has(/^--(installed|upgradable)$/)) {
    o.l('Listing...'); if (has(/^--installed$/)) d.pkgs.slice().sort().filter(p => !args.length || args.indexOf(p) >= 0).forEach(p => o.l(p + '/stable,now' + (VER[p] ? ' ' + VER[p] : '') + ' amd64 [installed]')); return 0;
  }
  if (/^(search|show|list|policy|edit-sources|source|build-dep|download|changelog|depends|rdepends|showsrc|satisfy|moo|dselect-upgrade|indextargets|history-(list|info|undo|redo|rollback)|why|why-not|modernize-sources|help|markauto|unmarkauto)$/.test(verb)) { o.l(NOTE(name + ' ' + verb), 'w'); return 1; }
  o.l(ERR + 'Invalid operation ' + verb, 'e'); return 100;
}
C.apt = (s, a, o, r) => apt(s, a, o, r, 'apt'); C['apt-get'] = (s, a, o, r) => apt(s, a, o, r, 'apt-get');
C['apt-cache'] = (s, a, o) => {
  const verb = a.filter(x => x[0] !== '-')[0]; if (!verb) { B.usage(o, 'apt-cache'); return 0; } const d = s.d; const P = a.slice(a.indexOf(verb) + 1).filter(x => x[0] !== '-'); const pk = d.pkgs || B.DEFAULT_PKGS;
  if (verb === 'policy' && P.length) { P.forEach(x => {
    const p = KNOWN[x] || x; if (!KNOWN[x] && pk.indexOf(x) < 0) { if (REAL.indexOf(x) >= 0) o.l(NOTE('apt-cache policy ' + x), 'w'); else o.l('N: Unable to locate package ' + x, 'e'); return; } if (!VER[p]) { o.l(NOTE('apt-cache policy ' + x), 'w'); return; }
    const on = pk.indexOf(p) >= 0; o.l(p + ':'); o.l('  Installed: ' + (on ? VER[p] : '(none)')); o.l('  Candidate: ' + VER[p]); o.l('  Version table:'); o.l((on ? ' *** ' : '     ') + VER[p] + ' 500'); o.l('        500 ' + DEB + ' trixie/main amd64 Packages'); if (on) o.l('        100 /var/lib/dpkg/status'); }); return 0; }
  if (/^(policy|search|show|showpkg|showsrc|depends|rdepends|pkgnames|stats|madison|dump|dumpavail|unmet|dotty|xvcg|gencaches|help)$/.test(verb)) { o.l(NOTE('apt-cache ' + verb), 'w'); return 1; }
  o.l('E: Invalid operation ' + verb, 'e'); return 100;
};
void L;
})(typeof globalThis !== 'undefined' ? globalThis : window);
