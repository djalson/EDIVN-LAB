/* ============================================================================
   Cisco IOS — commandes RÉELLES que le simulateur ne modélise pas.
   Elles ne sont pas invalides sur un vrai IOS : répondre « % Invalid input » apprendrait à l'élève qu'il s'est trompé.
   Cette liste n'est PAS enregistrée dans l'arbre de commandes (l'aide « ? », la complétion et les abréviations des commandes
   émulées restent inchangées) : elle n'est consultée qu'au moment où l'interpréteur allait refuser la ligne.
   Règle d'entretien : n'ajouter qu'une commande dont l'existence sur IOS 15 (2960 ou 2911) ne fait pas de doute.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U;
const I = SIM.emu.ios;

/* Écriture d'un motif : un mot par jeton, abrégeable (2 lettres au moins). « ~ » fixe l'abréviation minimale (« ipv~6 »),
   « # » autorise un numéro collé (« loopback# » accepte « loopback0 »), « * » accepte n'importe quel jeton, « = » une adresse IPv4.
   Tout ce qui suit le motif est accepté. */
const LIST = [];
const add = (modes, kind, text) => text.split('|').forEach(p => LIST.push({ modes, kind, words: p.trim().split(/\s+/) }));

/* ---- mode utilisateur et privilégié ---- */
add('UP', '', 'show inventory|show environment|show lldp|show sessions|show hosts|show line|show aliases|show snmp|show ntp|show memory|show processes');
add('UP', '', 'show ip cef|show ipv~6|show ip route =|show ip dhcp snooping|show ip arp inspection');
add('UP', 'sw', 'show power inline|show sdm prefer|show vtp|show udld|show errdisable|show interfaces counters|show interfaces * counters|show interfaces * trunk|show interfaces status err-disabled');
add('UP', 'sw', 'show spanning-tree summary|show spanning-tree interface|show spanning-tree detail|show spanning-tree root|show spanning-tree bridge|show etherchannel port-channel|show etherchannel detail|show etherchannel protocol');
add('UP', 'sw', 'show ip interface fastethernet#|show ip interface gigabitethernet#|show ip igmp snooping|show ip dhcp binding|show ip dhcp pool|show ip dhcp conflict|show ip dhcp server');
add('UP', 'rt', 'show ip eigrp|show ip bgp|show ip ospf database|show ip sla|show track');
add('UP', '', 'ping * source|ping * size|ping * timeout|ping * df-bit|traceroute * numeric|traceroute * source|traceroute * probe');

/* ---- mode privilégié ---- */
add('P', '', 'reload in|reload at|reload cancel|show controllers|show boot|show flash|show crypto|show tech-support|show file systems|show archive|dir~|verify /md5|verify flash:|more flash:|more nvram:|more system:');
add('P', 'sw', 'show monitor|test cable-diagnostics');
add('P', 'rt', 'show license');
add('P', '', 'clock set|clear ip dhcp binding|undebug all|no debug all');
add('P', '', 'debug ip|debug spanning-tree|debug standby|debug cdp|debug condition|debug dot1q|debug etherchannel|debug lacp|debug ppp|debug aaa');
add('P', '', 'copy running-config tftp|copy running-config ftp|copy startup-config tftp|copy running-config tftp:|copy running-config ftp:|copy running-config scp:|copy running-config flash:|copy running-config usbflash#:|copy startup-config tftp:|copy startup-config flash:|copy startup-config running-config|copy tftp:|copy ftp:|copy scp:|copy flash:|copy usbflash#:');

/* ---- configuration globale ---- */
add('C', '', 'security passwords|login block-for|login on-success|login on-failure|login delay|errdisable recovery|errdisable detect|aaa|radius server|radius-server|tacacs server|tacacs-server|dot1x|lldp|archive|alias|boot system|clock summer-time|kerberos|key chain|control-plane|class-map|policy-map|banner login|banner exec');
add('C', '', 'ip name-server|ip http|ip scp|ip cef|ip classless|ip subnet-zero|ip access-list resequence|ip prefix-list|ip tftp source-interface|ip ftp|route-map');
add('C', 'sw', 'udld enable|udld aggressive|ip igmp snooping|ip dhcp snooping|ip arp inspection|ip routing|vtp|mac address-table|monitor session|sdm prefer|mls qos|power inline|system mtu');
add('C', 'rt', 'config-register|router rip|router eigrp|router bgp|ipv~6|interface loopback#|interface tunnel#|crypto isakmp|crypto ipsec|crypto map|ip sla|track|ip flow-export|line aux|voice-port|zone security|zone-pair|object-group');

/* ---- configuration d'interface ---- */
add('I', '', 'bandwidth|delay|cdp enable|lldp transmit|lldp receive|load-interval|keepalive|service-policy|arp timeout|logging event');
add('I', 'sw', 'switchport voice|switchport mode dynamic|switchport protected|switchport block|switchport port-security aging|mdix|storm-control|ip dhcp snooping|ip arp inspection|udld port|authentication|dot1x|power inline|mls qos|priority-queue|srr-queue|macro');
add('I', 'rt', 'mtu|ip mtu|ip tcp adjust-mss|ip proxy-arp|ip redirects|ip unreachables|ip directed-broadcast|ip ospf network|ip ospf authentication|ip ospf message-digest-key|ipv~6|negotiation|media-type|zone-member|crypto map');

/* ---- sous-modes ---- */
add('L', '', 'privilege level|history|session-limit|absolute-timeout|flowcontrol|stopbits|autocommand|motd-banner|length|width|ipv~6 access-class');
add('L', '', 'login local|transport input');   /* formes « no … » dont l'effet exact n'est pas modélisé */
add('R', '', 'redistribute|maximum-paths|area|timers|distance|default-metric|neighbor|summary-address');
add('D', '', 'option|client-identifier|host|next-server|netbios-name-server|bootfile|update|import');

/* ---- deuxième passe (22/12) : 1 300 commandes d'IOS 15 essayées une par une sur un 2960, un 3560 et un 2911 ----
   « $ » en fin de motif : rien ne doit suivre (sinon la vraie erreur reste). « l3 » : Catalyst 3560 seulement. */
add('UP', '', 'show clock detail|show interfaces summary|show interfaces stats|show interfaces * stats|show cdp interface|show cdp entry|show cdp traffic|show terminal|show protocols|show buffers|show stacks|show ip protocols|show ip traffic|show ip sockets|show tcp|show udp|show aaa|show debugging|show reload|show parser|show policy-map|show class-map|show route-map|show ip prefix-list|show key chain|show adjacency|show configuration|show template|show subsys|show region|show rmon|show dhcp|show ip dns|show platform|show logging history|show login|show ip http|show users all|show file|show bootvar|show event manager|show ip sla|show arp summary|show alignment|show async|show data-corruption|show hardware|show idprom|show ip arp *|show running-config all');
add('UP', '', 'ping $|traceroute $|ping ip|ping * data|ping * validate|ping vrf|telnet * *|ssh -v|ssh -c|connect *|resume|disconnect|enable *|login $|lock $|name-connection|systat|where $|help $|terminal exec|terminal escape-character|terminal no|terminal default|access-enable');
add('P', '', 'pwd|cd|rename|mkdir|rmdir|format|squeeze|erase nvram~:|write terminal|write network|configure replace|configure memory|configure network|configure overwrite-network|send|debug all|debug arp|debug interface|debug ntp|debug tcp|debug radius|debug tacacs|no debug|test aaa|setup|tclsh|start-chat|auto secure|show auto secure|crypto key|crypto pki|no terminal|event manager');
add('P', '', 'clear line|clear cdp|clear ip route|clear access-list|clear ip access-list|clear host|clear tcp|clear aaa|clear ip dhcp|clear counters *|clear ip arp *|clear spanning-tree|clear lacp|clear pagp|clear logging');
add('UP', 'rt', 'show calendar|show diag|show vrrp|show glbp|show standby|show vrf|show ip vrf|show ip mroute|show ip multicast|show ip pim|show ip igmp|show ip rip|show ip route summary|show ip route connected|show ip ospf *|show ip nat translations *|show interfaces * accounting|show interfaces accounting|show interfaces irb|show interfaces rate-limit|show interfaces fair-queue|show ip flow|show ip cache|show zone|show policy-firewall|show ip inspect|show ip ips|show frame-relay|show ppp|show pppoe|show vpdn|show dialer|show vlans $|show vlans dot1q|show ip nhrp|show dmvpn|show usb|show usbflash#:|show rom-monitor|show ip redirects|show ip policy|show ip local|show ip rpf|show ip dhcp relay|show ip dhcp server|show ip dhcp database|show ip dhcp import|show mac-address-table');
add('P', 'rt', 'show voice|show telephony-service|show dial-peer|show hw-module|upgrade|clock update-calendar|clock read-calendar|monitor capture|clear ip nat|clear ip ospf *|clear ip bgp|clear crypto|debug crypto|license install|license boot|license save|undebug ip');
add('UP', 'sw', 'show system mtu|show vlan summary|show vlan internal|show interfaces * capabilities|show interfaces capabilities|show interfaces vlan#|show interfaces vlan *|show interfaces etherchannel|show interfaces * etherchannel|show interfaces transceiver|show interfaces * transceiver|show interfaces * pruning|show interfaces pruning|show mac address-table|show spanning-tree active|show spanning-tree inconsistentports|show spanning-tree mst|show spanning-tree uplinkfast|show spanning-tree backbonefast|show spanning-tree pathcost|show etherchannel load-balance|show etherchannel port|show etherchannel * *|show lacp|show pagp|show dtp|show storm-control|show dot1x|show authentication|show ip verify|show ip source|show mls|show cable-diagnostics|show cluster|show link state|show flowcontrol|show macro|show parser macro|show vmps|show setup|show ip dhcp|show ip igmp');
add('UP', 'l3', 'show ip ospf|show ip bgp|show standby|show ip vrf|show ip mroute|show ip pim|show ip route summary|show ip route connected|show ip route static|show ip route ospf|show ip eigrp|show ip rip|show track|show vlan access-map|show vlan filter');
add('P', 'l3', 'clear ip ospf|clear ip nat');
add('P', 'sw', 'clear port-security|clear mac address-table dynamic *|udld reset|archive download-sw|archive upload-sw|archive tar|clear ip dhcp snooping|clear ip arp inspection');

add('C', '', 'enable algorithm-type|service tcp-keepalives-in|service tcp-keepalives-out|service sequence-numbers|service pad|service config|service dhcp|service tcp-small-servers|service udp-small-servers|service finger|service nagle|service linenumber|service compress-config|ip finger|ip bootp|ip source-route|ip domain-list|ip domain list|ip host|ip default-network|ip telnet|ip radius|ip tacacs|ip ssh source-interface|ip ssh logging|ip ssh dh|ip ssh port|ip ssh server|ip ssh client|ip ssh pubkey-chain|crypto key generate rsa general-keys|crypto key generate rsa label|crypto pki|banner incoming|banner prompt-timeout|login quiet-mode|security authentication|cdp timer|cdp holdtime|cdp advertise-v2|ip access-list log-update|ip access-list logging|ip dhcp relay|ip dhcp ping|ip dhcp use|ip dhcp bootp|ip dhcp database|ip dhcp class|ip forward-protocol|privilege|parser|event manager|file prompt|file verify|scheduler|process|exception|memory|define|macro|template|ip sla|arp|tftp-server|prompt|time-range|vstack|menu|access-list * * object-group|interface null#|interface null|do-exec|logging *|snmp-server|ntp|clock');
add('C', 'rt', 'router ospf * vrf|ip nat inside source static * * * interface|ip nat inside source static * interface|ip nat inside source route-map|ip nat inside destination|interface dialer#|interface dialer|interface multilink#|interface multilink|interface port-channel#|interface port-channel|bridge|router isis|router mobile|router odr|ip vrf|vrf definition|ip multicast-routing|ip nat outside|ip nat translation|ip nat log|ip nat service|ip nat pool * * * prefix-length|ip inspect|ip ips|ip urlfilter|flow exporter|flow monitor|flow record|ip accounting-threshold|ip accounting-list|ip local|ip as-path|ip community-list|ip dns|ip ddns|ip wccp|ip dhcp-client|ip dhcp-server|ip nhrp|bba-group|vpdn|vpdn-group|dialer-list|frame-relay|license|redundancy|multilink|crypto ikev2|telephony-service|ephone|ephone-dn|dial-peer|controller|isdn|hw-module|card|call-home|mpls ip|netconf|warm-reboot|gatekeeper|fhrp|memory-size|kron|calendar-valid|ip options|username * autocommand|key config-key|ip default-gateway');
add('C', 'sw', 'vlan access-map|vlan filter|vlan internal|ip source binding|ip verify|authentication|link state|auto qos|cluster|ip device tracking|ip admission|rmon|interface range vlan|setup|network-policy|spanning-tree *|port-channel *|lacp *');
add('C', 'sw', 'ip dhcp pool|ip dhcp excluded-address|shutdown vlan|vlan dot1q');
add('C', 'l3', 'ip route|interface loopback#|interface loopback|interface tunnel#|ip vrf|ip multicast-routing|router *|track|ipv~6');

add('I', '', 'carrier-delay|hold-queue|rmon|default *|ntp|mop|ip tcp|max-reserved-bandwidth');
add('I', 'rt', 'mac-address|tx-ring-limit|clock rate|priority-group|custom-queue-list|dialer-group|mpls|encapsulation hdlc|encapsulation isl|media-type|ip address * * secondary|ip address dhcp|ip address negotiated|ip nat enable|ip ospf *|ip mask-reply|ip unnumbered|ip verify|ip policy|ip route-cache|ip flow|ip virtual-reassembly|ip inspect|ip ips|ip accounting|ip summary-address|ip bandwidth-percent|ip hello-interval|ip hold-time|ip authentication|ip rip|ip split-horizon|ip pim|ip igmp|ip nbar|ip load-sharing|ip broadcast-address|ip dhcp|tunnel|fair-queue|random-detect|traffic-shape|rate-limit|pppoe|pppoe-client|bridge-group|channel-group|vrrp|glbp|bfd|vrf|ip vrf|backup|ip cef|ip mroute-cache|ip nhrp|ppp|dialer|encapsulation ppp');
add('I', 'sw', 'ip access-group|switchport mode dot1q-tunnel|switchport access vlan dynamic|switchport trunk pruning|switchport port-security maximum * vlan|switchport port-security violation shutdown vlan|switchport port-security mac-address * vlan|switchport backup|switchport host|switchport priority|switchport private-vlan|channel-group * mode desirable non-silent|channel-group * mode auto non-silent|lacp|pagp|ip verify|flowcontrol|mab|auto qos|l2protocol-tunnel|link state|network-policy|ip igmp|vtp|spanning-tree *|port-channel|ip address dhcp|ip redirects|ip proxy-arp|ip local-proxy-arp|ip unreachables|ip route-cache|autostate|private-vlan|mac access-group|ip device|cisp|mac-address|ip dhcp|snmp|speed nonegotiate|speed auto *|media-type|energywise|nmsp|medium');
add('I', 'l3', 'standby|no switchport|switchport $|ip ospf|ip pim|ip vrf|ipv~6|mtu|ip mtu|ip policy|ip helper-address|channel-group');

add('L', '', 'login authentication|transport output|transport preferred|access-class * in vrf-also|access-class * out|session-timeout|authorization|accounting|exec|speed|databits|parity|escape-character|exec-banner|monitor|notify|rotary|location|modem|rxspeed|txspeed|vacant-message|refuse-message|dispatch-character|private|prompt|timeout|international|insecure|lockable|disconnect-character|terminal-type|data-character-bits|exec-character-bits|activation-character|start-character|stop-character|hold-character|full-help|editing|padding|autobaud|autohangup|callback|special-character-bits|start-chat|telnet|usb-inactivity-timeout|media-type');
add('V', '', 'shutdown|remote-span|private-vlan|mtu|media|backupcrf|bridge|parent|ring|said|ste|stp|tb-vlan1|tb-vlan2|are|state');
add('R', '', 'default-information originate|max-metric|capability|shutdown|ispf|nsf|prefix-suppression|discard-route|distribute-list|bfd|ttl-security|queue-depth|compatible|domain-id|limit|traffic-share|ignore|nssa|auto-cost|log-adjacency-changes|network');
add('A', '', 'evaluate|dynamic');
add('D', '', 'client-name|netbios-node-type|utilization|vrf|accounting|class|origin|relay|update|import|host|hardware-address|client-identifier|bootfile|next-server|netbios-name-server|lease infinite|address *|subnet|remember');

/* commandes qui ouvrent un mode de configuration non modélisé : les lignes tapées ensuite sont réelles, elles non plus ne sont pas « invalides » */
const OPENS = 'aaa group|archive|class-map|policy-map|route-map|control-plane|key chain|router *|ip sla #|track #|crypto isakmp policy|crypto map|crypto ipsec transform-set|crypto ipsec profile|crypto pki|crypto ikev2|crypto isakmp profile|crypto isakmp client|zone security|zone-pair|object-group|radius server|tacacs server|spanning-tree mst configuration|vlan access-map|time-range|event manager applet|parser view|template|ip vrf|vrf definition|flow exporter|flow monitor|flow record|interface loopback#|interface loopback|interface tunnel#|interface tunnel|interface dialer#|interface dialer|interface null#|interface multilink#|interface port-channel#|interface port-channel|bba-group|vpdn-group|redundancy|kron policy-list|ip dhcp pool|ip dhcp class|line aux|line tty|ip ddns update method|network-policy|voice-port|dot1x credentials|vlan #|interface range vlan'.split('|').map(p => p.split(' '));
/* même chose pour des formes réelles d'une commande par ailleurs gérée, quand sa fonction les a refusées */
const REFUSED = [
  ['C', '', 'ip route * * null0'], ['C', 'rt', 'username * autocommand|interface vlan#'],
  ['P', '', 'show archive config differences'], ['I', 'sw', 'speed auto *'], ['I', 'rt', 'encapsulation hdlc|encapsulation ppp|encapsulation isl'],
  ['V', '', 'state|private-vlan'], ['R', '', 'network * * area *']
].map(x => ({ modes: x[0], kind: x[1], pats: x[2].split('|').map(p => p.split(' ')) }));
/* listes de contrôle d'accès : protocoles et options réels que le simulateur ne sait pas évaluer */
const ACL_PROTO = 'ahp eigrp esp gre icmp igmp ip ipinip nos ospf pcp pim tcp udp'.split(' ');
const ACL_FLAG = 'syn ack fin psh rst urg fragments log-input log administratively-prohibited echo echo-reply host-unreachable net-unreachable packet-too-big parameter-problem port-unreachable protocol-unreachable redirect source-quench time-exceeded timestamp-reply timestamp-request traceroute ttl-exceeded unreachable mask-reply mask-request host-unknown net-unknown'.split(' ');
const ACL_ARG = { dscp: 1, precedence: 1, tos: 1, 'time-range': 1, reflect: 1, timeout: 1, option: 1, 'match-any': 1, 'match-all': 1 };
function aclReal(toks) {
  let t = toks.map(x => x.toLowerCase());
  if (t[0] === 'access-list') { const n = +t[1]; if (!((n >= 100 && n <= 199) || (n >= 2000 && n <= 2699))) return false; t = t.slice(2); }
  if (t[0] === 'no') t = t.slice(1);
  if (/^\d+$/.test(t[0])) t = t.slice(1);
  if (t[0] !== 'permit' && t[0] !== 'deny') return false;
  if (t.indexOf('object-group') > 0) return t.length >= 5;
  if (ACL_PROTO.indexOf(t[1]) < 0 && !(/^\d+$/.test(t[1]) && +t[1] < 256)) return false;
  let k = t.length;
  for (;;) {
    if (k > 4 && ACL_FLAG.indexOf(t[k - 1]) >= 0) k--;
    else if (k > 5 && (ACL_ARG[t[k - 2]] || (/^(eq|gt|lt|neq)$/.test(t[k - 2]) && t[k - 3] === 'ttl'))) k -= t[k - 3] === 'ttl' ? 3 : 2;
    else break;
  }
  const base = t.slice(0, k); const eq = base.findIndex(x => x === 'eq' || x === 'neq');
  if (eq > 0) { let z = eq + 2; while (z < base.length && /^\d+$/.test(base[z])) z++; base.splice(eq + 2, z - eq - 2); }   /* « eq 80 443 » */
  if (base[1] !== 'tcp' && base[1] !== 'udp') base[1] = 'ip';
  return I.parseAclEntry('extended', base).err === undefined;
}
I.refusedButReal = function (sess, toks, mode) {
  const sw = sess.d.kind === 'ios-sw'; const forms = [toks]; if (/^no$/i.test(toks[0])) forms.push(toks.slice(1));
  if (forms.some(f => REFUSED.some(e => e.modes.indexOf(mode) >= 0 && (!e.kind || (e.kind === 'sw') === sw) && e.pats.some(w => fits(w, f))))) return true;
  /* PortFast et BPDU Guard existent aussi sur une agrégation ; le simulateur ne les gère que sur un port physique */
  if (mode === 'I' && (sess.ctx.ifs || []).length && sess.ctx.ifs.every(n => /^Port-channel/.test(n)) && forms.some(f => fits(['spanning-tree', 'portfast'], f) || fits(['spanning-tree', 'bpduguard'], f))) return true;
  const acl = sess.ctx && sess.ctx.acl && (sess.d.acls || {})[sess.ctx.acl.name];
  return (mode === 'A' && !(acl && acl.type === 'standard') || (mode === 'C' && /^access-list$/i.test(toks[0]))) && aclReal(toks);
};
const opens = toks => !/^no$/i.test(toks[0]) && OPENS.some(w => toks.length >= w.length && w.every((x, k) => (x === '#' ? /^\d/.test(toks[k]) : wordOk(x, toks[k]))));

function wordOk(w, tok) {
  if (w === '*') return true;
  if (w === '=') return U.isIP(tok);
  let t = tok.toLowerCase();
  const numbered = w.indexOf('#') >= 0; const tilde = w.indexOf('~'); const full = w.replace(/[~#]/g, '');
  if (/:$/.test(full)) {                              /* système de fichiers : « flash:vlan.dat », « usbflash0: », « tftp://… » */
    const m = t.match(/^([a-z]+)\d*:/); return !!m && m[1] === full.slice(0, -1);
  }
  if (numbered) t = t.replace(/\d.*$/, '');
  if (full === 'flash') t = t.replace(/:.*$/, '');
  const min = tilde >= 0 ? (full.length === tilde ? full.length : tilde) : Math.min(full.length, 2);
  return t.length >= min && full.indexOf(t) === 0;
}
const fits = (words, toks) => (words[words.length - 1] === '$' ? toks.length === words.length - 1 && words.slice(0, -1).every((w, k) => wordOk(w, toks[k])) : toks.length >= words.length && words.every((w, k) => wordOk(w, toks[k])));

/* La ligne que l'interpréteur refuse est-elle une commande réelle non modélisée ? */
I.isRealUnsupported = function (sess, toks, mode) {
  const sw = sess.d.kind === 'ios-sw'; const config = mode !== 'U' && mode !== 'P';
  const forms = [toks];
  if (config && toks.length > 1 && /^no$/i.test(toks[0])) forms.push(toks.slice(1));
  if (mode === 'C') {
    if (toks.length > 2 && /^default$/i.test(toks[0]) && wordOk('interface', toks[1])) return true;
    if (sw && toks.length === 2 && wordOk('vlan', toks[0]) && /^\d+([,-]\d+)+$/.test(toks[1])) return true;   /* « vlan 10,20,30 » */
  }
  const l3 = sw && /3560|3750|3650|3850/.test(sess.d.model || '');
  const kindOk = k => !k || (k === 'l3' ? l3 : (k === 'sw') === sw);
  const known = forms.some(f => LIST.some(e => e.modes.indexOf(mode) >= 0 && kindOk(e.kind) && fits(e.words, f)));
  if (known) { if (mode === 'C' && opens(toks)) sess.ghost = toks.join(' '); return true; }
  return false;
};
U.av('ios-unsupported', 'Commandes IOS réelles non modélisées : le terminal répond « non gérée par le simulateur » au lieu de « Invalid input ». La liste (src/emu/36-ios-real.js) est volontairement limitée aux commandes sûres ; les abréviations acceptées sont approximatives.');
I.opensUnmodelled = opens;
/* mode de configuration réel mais non modélisé : les lignes qui suivent n'y sont pas analysées */
I.ghostNote = name => 'Ligne non analysée : le mode ouvert par « ' + name + ' » n’est pas géré par le simulateur. « exit » pour en sortir.';
I.UNSUPPORTED_NOTE = 'Commande réelle non gérée par le simulateur : elle existe sur un vrai IOS mais n’a aucun effet ici. Utilise « ? » pour voir les commandes gérées.';
})(typeof window !== 'undefined' ? window : globalThis);
