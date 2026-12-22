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
const fits = (words, toks) => toks.length >= words.length && words.every((w, k) => wordOk(w, toks[k]));

/* La ligne que l'interpréteur refuse est-elle une commande réelle non modélisée ? */
I.isRealUnsupported = function (sess, toks, mode) {
  const sw = sess.d.kind === 'ios-sw'; const config = mode !== 'U' && mode !== 'P';
  const forms = [toks];
  if (config && toks.length > 1 && /^no$/i.test(toks[0])) forms.push(toks.slice(1));
  if (mode === 'C') {
    if (toks.length > 2 && /^default$/i.test(toks[0]) && wordOk('interface', toks[1])) return true;
    if (sw && toks.length === 2 && wordOk('vlan', toks[0]) && /^\d+([,-]\d+)+$/.test(toks[1])) return true;   /* « vlan 10,20,30 » */
  }
  return forms.some(f => LIST.some(e => e.modes.indexOf(mode) >= 0 && (!e.kind || (e.kind === 'sw') === sw) && fits(e.words, f)));
};
U.av('ios-unsupported', 'Commandes IOS réelles non modélisées : le terminal répond « non gérée par le simulateur » au lieu de « Invalid input ». La liste (src/emu/36-ios-real.js) est volontairement limitée aux commandes sûres ; les abréviations acceptées sont approximatives.');
I.UNSUPPORTED_NOTE = 'Commande réelle non gérée par le simulateur : elle existe sur un vrai IOS mais n’a aucun effet ici. Utilise « ? » pour voir les commandes gérées.';
})(typeof window !== 'undefined' ? window : globalThis);
