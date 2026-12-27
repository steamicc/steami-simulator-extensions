// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Module Power » : le module d'alimentation du kit B de KittenBot. Il vient avec les modules qui
// demandent plus de courant que la carte n'en donne. Écrit d'après la norme Jacdac
// (https://jacdac.github.io/jacdac-docs/services/power/), pas encore comparé à un vrai module.

// Les états de la norme, comme les donne status() de PowerModule.
const ETATS = [
  { valeur: 'POWERING', nom: 'Il alimente la chaîne', code: 1 },
  { valeur: 'OVERLOAD', nom: 'Surcharge ou court-circuit', code: 2 },
  { valeur: 'OVERPROVISION', nom: 'Un autre module alimente déjà', code: 3 },
  { valeur: 'DISALLOWED', nom: 'Alimentation refusée', code: 0 },
];
const codeDe = (etat) => ETATS.find(({ valeur }) => valeur === etat).code;

function demarrer({ jacdac, panneau }) {
  // Le vrai se montre comme deux appareils, un par sortie.
  const module = jacdac.brancher({
    ...{ produit: 1015787249, appareils: 2 },
    services: [{ service: 'power', valeurs: { power_status: codeDe('POWERING') } }],
  });
  const [courant] = module.services;
  panneau.decrire([
    {
      ...{ type: 'groupe', id: 'essais', nom: 'Essayer une surcharge' },
      contenu: [
        {
          ...{ type: 'choix', id: 'etat', nom: 'État', valeur: 'POWERING' },
          liste: ETATS.map(({ valeur, nom }) => ({ valeur, nom })),
          action(etat) {
            courant.changer('power_status', codeDe(etat));
            courant.envoyer('power_status_changed', codeDe(etat));
          },
        },
      ],
    },
  ]);
  // Rebranché, il a oublié son état : lui redonner celui du panneau.
  module.surBranchement((branche) => {
    if (branche) courant.changer('power_status', codeDe(panneau.lire('etat')));
  });
}

export default {
  interface: 2,
  nom: 'Module Power',
  branchements: ['jacdac'],
  // Ceux que la bibliothèque n'alimente pas sans lui (J05).
  utile: { classes: ['PowerModule'], avec: ['Servo', 'Relay', 'RgbStrip'] },
  demarrer,
};
