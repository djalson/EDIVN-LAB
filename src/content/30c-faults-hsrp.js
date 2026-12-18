/* ============================================================================
   Pannes — lot J : redondance de passerelle HSRP, site de Colomiers (R-CA1 principal, R-CA2 secours, sous-interfaces
   Gi0/0.10 et Gi0/0.20, groupes 10 et 20, adresses virtuelles 10.40.10.254 et 10.40.20.254).
   Données pures : rôles Active / Standby et adresse virtuelle sont DÉRIVÉS de la configuration (src/engine/43-hsrp.js).
   Compétence de la fiche v21 : « Redondance de passerelle — HSRP » (id : hsrp).
   Ordre du chapitre : d'abord la MISE EN PLACE (hsrp_setup, seule panne HSRP de niveau 2 : le tirage de campagne la propose
   avant les autres), puis les pannes associées (niveau 3).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const add = f => SIM.faults.push(f);
const tk = (from, subject, body) => ({ from, subject, body, site: 'colomiers' });
const SUB = { 10: 'GigabitEthernet0/0.10', 20: 'GigabitEthernet0/0.20' };
const HS = (dev, v) => dev + ".ifaces['" + SUB[v] + "'].hsrp";
const VIP = v => '10.40.' + v + '.254';
const GOOD = { 'R-CA1': v => ({ [v]: { ip: VIP(v), prio: 110, preempt: true } }), 'R-CA2': v => ({ [v]: { ip: VIP(v) } }) };
const setHs = (dev, v) => ({ do: 'set', path: HS(dev, v), value: GOOD[dev](v) });
const delHs = (dev, v) => ({ do: 'del', path: HS(dev, v) });
const GW = pc => pc + '.ifaces.Ethernet0.gw';
const role = (dev, v, state, hidden) => Object.assign({ t: 'hsrprole', dev, iface: SUB[v], grp: v, state: state || 'Active' }, hidden ? { hidden: true } : {});
const FAIL1 = { t: 'failover', down: 'R-CA1', from: 'PC-C1', to: '10.40.20.11' };   /* bureaux (VLAN 10) → atelier (VLAN 20) si R-CA1 tombe */
const FAIL2 = { t: 'failover', down: 'R-CA1', from: 'PC-C2', to: '10.40.20.12', hidden: true };
const VERIFY_SHOW = { verify: ['show:R-CA*:standby-brief'], verifyText: 'Une fois la correction faite, constater depuis la console de R-CA1 ou de R-CA2 l’état des groupes HSRP de Colomiers.' };

/* ======================= MISE EN PLACE ======================= */
add({ id: 'hsrp_setup', level: 2, title: 'HSRP : mettre en place la passerelle redondante de Colomiers', skills: ['hsrp', 'roas', 'diag'],
  vary: { m: [
    { key: 'vierge', ctx: 'Rien n’est encore configuré pour la redondance : les postes ont toujours pour passerelle l’adresse de R-CA1 (.252).',
      inj: [delHs('R-CA1', 10), delHs('R-CA1', 20), delHs('R-CA2', 10), delHs('R-CA2', 20), { do: 'set', path: GW('PC-C1'), value: '10.40.10.252' }, { do: 'set', path: GW('PC-C2'), value: '10.40.10.252' }, { do: 'set', path: GW('PC-C3'), value: '10.40.20.252' }, { do: 'set', path: GW('PC-C4'), value: '10.40.20.252' }],
      fix: [setHs('R-CA1', 10), setHs('R-CA1', 20), setHs('R-CA2', 10), setHs('R-CA2', 20), { do: 'set', path: GW('PC-C1'), value: VIP(10) }, { do: 'set', path: GW('PC-C2'), value: VIP(10) }, { do: 'set', path: GW('PC-C3'), value: VIP(20) }, { do: 'set', path: GW('PC-C4'), value: VIP(20) }] },
    { key: 'moitie', ctx: 'Un collègue a commencé hier : R-CA1 est configuré et les postes pointent déjà sur .254, mais il a été appelé ailleurs avant de terminer.',
      inj: [delHs('R-CA2', 10), delHs('R-CA2', 20)],
      fix: [setHs('R-CA2', 10), setHs('R-CA2', 20)] }
  ] },
  ticket: tk('Karim Benali (technicien réseau)', 'Colomiers : mettre en service la passerelle de secours R-CA2', 'Bonjour, mardi R-CA1 a redémarré tout seul et les bureaux ont perdu l’accès aux machines de l’atelier pendant dix minutes. Nous avons installé un second routeur, R-CA2 : il est câblé en trunk sur SW-CA et déjà adressé en .253 sur les deux VLAN (R-CA1 est en .252). {{m.ctx}} Il faut que la prochaine panne de l’un des deux routeurs ne coupe plus rien, sans toucher aux postes ce jour-là. R-CA1 reste le routeur principal tant qu’il est en service. La passerelle prévue pour les postes est l’adresse .254 de chaque VLAN.'),
  cause: 'La redondance de passerelle n’était pas en place : {{m.ctx}} Si R-CA1 tombe, aucun autre routeur ne reprend l’adresse que les postes utilisent comme passerelle.',
  solution: 'Sur les sous-interfaces Gi0/0.10 et Gi0/0.20 des deux routeurs : standby <VLAN> ip 10.40.<VLAN>.254 ; sur R-CA1 en plus : standby <VLAN> priority 110 et standby <VLAN> preempt. Les postes ont pour passerelle l’adresse virtuelle .254. Vérifier avec show standby brief : R-CA1 Active, R-CA2 Standby dans les deux groupes.',
  hints: ['Le besoin n’est pas une panne visible : c’est la bascule. Commencez par voir ce qui existe déjà sur chaque routeur et sur les postes.', 'show standby brief sur R-CA1 et R-CA2, show running-config sur les sous-interfaces Gi0/0.10 et Gi0/0.20, ipconfig /all sur un poste : quelle passerelle utilisent-ils ?', 'HSRP partage une adresse virtuelle entre les deux routeurs : standby 10 ip 10.40.10.254 sur Gi0/0.10 (et le groupe 20 sur Gi0/0.20). Pour que R-CA1 reste principal, il lui faut une priorité plus forte ET preempt.'],
  inject: '{{m.inj}}',
  probes: [Object.assign({}, FAIL1), FAIL2, role('R-CA1', 10, 'Active', true), role('R-CA1', 20, 'Active', true), { t: 'ping', from: 'PC-C1', to: '10.40.20.11', hidden: true }],
  roots: [{ probe: FAIL1 }, { probe: FAIL2 }, { probe: role('R-CA1', 10) }, { probe: role('R-CA1', 20) }, { probe: role('R-CA2', 10, 'Standby') }, { probe: role('R-CA2', 20, 'Standby') }],   /* R-CA2 Standby dans les MÊMES groupes : un numéro de groupe différent n'est pas une mise en place */
  fix: '{{m.fix}}',
  ...VERIFY_SHOW,
  closeNote: 'Les postes se parlent déjà tant que R-CA1 fonctionne : un ping réussi ne prouve pas la bascule. La clôture exige d’avoir constaté l’état des groupes HSRP après la mise en place.',
  traps: ['Donner aux postes l’adresse réelle de R-CA2 (.253) ne fait que déplacer le point unique de défaillance.', 'Sans « preempt », R-CA1 ne reprend pas son rôle après un redémarrage, même avec la plus forte priorité.', 'Les deux routeurs doivent annoncer la même adresse virtuelle dans le même groupe : un numéro de groupe différent crée deux groupes séparés.'],
  optimal: ['show standby brief sur les deux routeurs', 'ipconfig /all sur un poste : passerelle utilisée', 'standby <VLAN> ip 10.40.<VLAN>.254 sur les deux routeurs, priorité 110 et preempt sur R-CA1', 'Passerelle .254 sur les postes si besoin', 'show standby brief : R-CA1 Active, R-CA2 Standby'] });

/* ======================= PRIORITÉS INVERSÉES ======================= */
add({ id: 'hsrp_priority', level: 3, title: 'HSRP : le routeur de secours est devenu le routeur actif', skills: ['hsrp', 'diag'],
  vary: { m: [
    { key: 'inverse', label: 'les priorités ont été inversées lors d’une reprise de configuration : R-CA1 est revenu à la priorité par défaut (100) et R-CA2 a reçu « standby <VLAN> priority 110 » et « standby <VLAN> preempt »',
      inj: [10, 20].map(v => ({ do: 'set', path: HS('R-CA1', v) + '.' + v + '.prio', value: 100 })).concat([10, 20].map(v => ({ do: 'set', path: HS('R-CA2', v), value: { [v]: { ip: VIP(v), prio: 110, preempt: true } } }))),
      fix: [10, 20].map(v => setHs('R-CA1', v)).concat([10, 20].map(v => setHs('R-CA2', v))) },
    { key: 'test-120', label: 'R-CA2 a gardé « standby <VLAN> priority 120 » et « standby <VLAN> preempt », posés pour un test de bascule et jamais retirés',
      inj: [10, 20].map(v => ({ do: 'set', path: HS('R-CA2', v), value: { [v]: { ip: VIP(v), prio: 120, preempt: true } } })),
      fix: [10, 20].map(v => setHs('R-CA2', v)) }
  ] },
  ticket: tk('Supervision réseau (alerte automatique)', 'ALERTE — Colomiers : la passerelle de secours R-CA2 porte le trafic', 'Alerte reçue : depuis l’intervention d’hier soir, R-CA2, le routeur de secours de Colomiers, est le routeur actif des deux VLAN alors que R-CA1 est en service. Les postes fonctionnent. R-CA2 est un modèle d’entrée de gamme sans contrat de maintenance : il ne doit porter le trafic que si R-CA1 tombe.'),
  cause: 'Sur la passerelle HSRP de Colomiers, {{m.label}}. Avec une priorité plus forte et « preempt », R-CA2 prend le rôle Active dès qu’il est en service.',
  solution: 'Rendre à R-CA1 la priorité la plus forte (standby <VLAN> priority 110, avec preempt) et ramener R-CA2 à la priorité par défaut (no standby <VLAN> priority, no standby <VLAN> preempt), dans les deux groupes. Vérifier avec show standby brief : R-CA1 Active.',
  hints: ['Les postes fonctionnent : la panne est dans le choix du routeur actif. C’est l’état HSRP qu’il faut lire.', 'show standby brief sur R-CA1 et sur R-CA2 : comparez les colonnes Pri, P et State dans les deux groupes.', 'Le routeur Active est celui qui a la plus forte priorité (si preempt est configuré). Corrigez les lignes « standby … priority » sur le ou les routeurs concernés.'],
  inject: '{{m.inj}}',
  probes: [role('R-CA1', 10), role('R-CA1', 20, 'Active', true), { t: 'ping', from: 'PC-C1', to: '10.40.20.11', hidden: true }],
  roots: [{ probe: { t: 'hsrpprio', better: 'R-CA1', than: 'R-CA2', iface: SUB[10], grp: 10 } }, { probe: { t: 'hsrpprio', better: 'R-CA1', than: 'R-CA2', iface: SUB[20], grp: 20 } }, { probe: role('R-CA1', 10) }, { probe: role('R-CA1', 20) }],
  fix: '{{m.fix}}',
  ...VERIFY_SHOW,
  closeNote: 'Les postes se parlent déjà : le trafic passe par R-CA2. Un ping réussi ne dit rien du routeur actif ; la clôture exige d’avoir constaté l’état des groupes HSRP après la correction.',
  traps: ['Redémarrer R-CA2 ne règle rien : avec sa priorité plus forte et preempt, il reprend le rôle Active dès son retour.', 'Le ping entre les VLAN réussit : ne vous arrêtez pas à un test réussi, la panne est dans le rôle des routeurs.'],
  optimal: ['show standby brief sur les deux routeurs : R-CA2 Active', 'Comparer les priorités (colonne Pri) et la préemption (colonne P)', 'Corriger les lignes standby priority / preempt', 'show standby brief : R-CA1 Active dans les deux groupes'] });

/* ======================= PREEMPT ABSENT ======================= */
add({ id: 'hsrp_preempt', level: 3, title: 'HSRP : R-CA1 est réparé, mais le trafic passe toujours par le secours', skills: ['hsrp', 'diag'],
  vary: { m: [
    { key: 'deux', label: 'les lignes « standby 10 preempt » et « standby 20 preempt » manquent sur R-CA1 (configuration restaurée depuis une sauvegarde faite avant l’ajout de preempt)', vlans: [10, 20] },
    { key: 'vlan10', label: 'la ligne « standby 10 preempt » manque sur la sous-interface Gi0/0.10 de R-CA1 (le groupe 20 l’a bien)', vlans: [10] }
  ] },
  ticket: tk('Karim Benali (technicien réseau)', 'Colomiers : R-CA1 est revenu, mais ne reprend pas la main', 'Bonjour, R-CA1 a été remis en service ce matin après le remplacement de son alimentation (configuration restaurée depuis notre sauvegarde). Pendant la panne, R-CA2 a bien pris le relais et personne n’a rien remarqué. Mais depuis le retour de R-CA1, la supervision montre que R-CA2 porte encore le trafic. Les priorités n’ont pas changé : 110 sur R-CA1, 100 sur R-CA2. Pouvez-vous regarder ?'),
  cause: 'Sur R-CA1, {{m.label}}. Sans « preempt », un routeur HSRP qui revient ne reprend pas le rôle Active, même avec une priorité plus forte : R-CA2 reste Active.',
  solution: 'Sur R-CA1, ajouter « standby <VLAN> preempt » sur la ou les sous-interfaces concernées. R-CA1 reprend aussitôt le rôle Active. Vérifier avec show standby brief.',
  hints: ['Les postes fonctionnent : la panne est dans le rôle des routeurs après le retour de R-CA1. Lisez l’état HSRP.', 'show standby brief sur R-CA1 : la priorité est bien 110, mais regardez la colonne P et l’état (Standby). Comparez les deux groupes.', 'Une priorité plus forte ne suffit pas pour reprendre le rôle Active : il faut « standby <groupe> preempt » sur l’interface.'],
  inject: '{{m.inj}}',
  probes: [role('R-CA1', 10), role('R-CA1', 20, 'Active', true), { t: 'ping', from: 'PC-C1', to: '10.40.20.11', hidden: true }],
  roots: '{{m.roots}}',
  fix: '{{m.fix}}',
  ...VERIFY_SHOW,
  closeNote: 'Les postes se parlent déjà : le trafic passe par R-CA2. Un ping réussi ne dit rien du routeur actif ; la clôture exige d’avoir constaté l’état des groupes HSRP après la correction.',
  workarounds: { 'redemarrer-r-ca2': [{ do: 'hsrp.reload', dev: 'R-CA2' }] },
  traps: ['Redémarrer R-CA2 ou couper son interface rend la main à R-CA1 aujourd’hui, mais la prochaine panne de R-CA1 recréera la même situation : preempt manque toujours.', 'Augmenter encore la priorité de R-CA1 ne change rien sans preempt.'],
  optimal: ['show standby brief sur R-CA1 : Standby malgré la priorité 110, pas de P', 'show running-config : ligne standby preempt absente', 'standby <VLAN> preempt sur la sous-interface', 'show standby brief : R-CA1 Active'] });
/* variantes : injection (preempt retiré puis R-CA1 redémarré), racines et correction calculées par groupe */
(function () {
  const f = SIM.faults.find(x => x.id === 'hsrp_preempt');
  f.vary.m.forEach(m => {
    m.inj = m.vlans.map(v => ({ do: 'del', path: HS('R-CA1', v) + '.' + v + '.preempt' })).concat([{ do: 'hsrp.reload', dev: 'R-CA1' }]);
    m.fix = m.vlans.map(v => ({ do: 'set', path: HS('R-CA1', v) + '.' + v + '.preempt', value: true }));
    m.roots = [10, 20].map(v => ({ probe: role('R-CA1', v) })).concat(m.vlans.map(v => ({ path: HS('R-CA1', v) + '.' + v + '.preempt', eq: true })));
  });
})();

/* ======================= POSTES SUR L'ADRESSE RÉELLE ======================= */
add({ id: 'hsrp_gateway', level: 3, title: 'HSRP : un poste n’a pas basculé (passerelle réelle au lieu de virtuelle)', skills: ['hsrp', 'subnetting', 'diag'],
  vary: { m: [
    { key: 'c1', pc: 'PC-C1', ip: '10.40.10.11', vlan: 10, svc: 'les machines de l’atelier', other: '10.40.20.11', colleague: 'PC-C2', user: 'Sophie Marty (bureaux, Colomiers)' },
    { key: 'c4', pc: 'PC-C4', ip: '10.40.20.12', vlan: 20, svc: 'les postes des bureaux', other: '10.40.10.12', colleague: 'PC-C3', user: 'Julien Faure (atelier, Colomiers)' }
  ] },
  ticket: tk('{{m.user}}', 'Plus d’accès à l’autre bâtiment depuis mon poste', 'Bonjour, depuis ce matin mon poste ({{m.pc}}) n’atteint plus {{m.svc}}. Mon collègue sur {{m.colleague}}, dans le même service, n’a aucun problème. On m’a dit qu’un routeur était en panne mais que le secours avait pris le relais. Je n’ai rien changé sur mon poste.'),
  cause: 'La passerelle de {{m.pc}} est 10.40.{{m.vlan}}.252, l’adresse réelle de R-CA1, au lieu de l’adresse virtuelle HSRP 10.40.{{m.vlan}}.254 (saisie à la main lors d’un dépannage). R-CA1 est en panne : R-CA2 a bien pris l’adresse virtuelle, mais ce poste ne l’utilise pas.',
  solution: 'Mettre l’adresse virtuelle 10.40.{{m.vlan}}.254 en passerelle par défaut de {{m.pc}}, puis retester l’accès à l’autre VLAN.',
  hints: ['Un seul poste est touché alors que son voisin du même VLAN fonctionne : comparez leur configuration réseau.', 'ipconfig /all sur les deux postes : quelle passerelle chacun utilise-t-il ? Un ping de cette passerelle répond-il ? show standby brief sur R-CA2 donne l’adresse virtuelle.', 'Avec HSRP, les postes doivent avoir pour passerelle l’adresse virtuelle (.254) : c’est elle qui passe d’un routeur à l’autre, pas les adresses réelles (.252, .253).'],
  inject: [{ do: 'set', path: '{{m.pc}}.ifaces.Ethernet0.gw', value: '10.40.{{m.vlan}}.252' }, { do: 'set', path: 'R-CA1.phys.on', value: false }],
  probes: [{ t: 'ping', from: '{{m.pc}}', to: '{{m.other}}' }],
  roots: [{ path: '{{m.pc}}.ifaces.Ethernet0.gw', eq: '10.40.{{m.vlan}}.254' }],
  fix: [{ do: 'set', path: '{{m.pc}}.ifaces.Ethernet0.gw', value: '10.40.{{m.vlan}}.254' }],
  workarounds: { 'rallumer-r-ca1': [{ do: 'set', path: 'R-CA1.phys.on', value: true }], 'passerelle-r-ca2': [{ do: 'set', path: '{{m.pc}}.ifaces.Ethernet0.gw', value: '10.40.{{m.vlan}}.253' }] },
  traps: ['Mettre l’adresse réelle de R-CA2 (.253) rétablit l’accès aujourd’hui, mais le poste retombera en panne si R-CA2 s’arrête à son tour.', 'Rallumer R-CA1 masque le problème : le poste reste lié à un seul routeur.'],
  optimal: ['ipconfig /all sur le poste et sur celui du collègue', 'Ping de la passerelle configurée : pas de réponse', 'show standby brief : adresse virtuelle .254', 'Passerelle = adresse virtuelle .254', 'Retester l’accès à l’autre VLAN'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);
