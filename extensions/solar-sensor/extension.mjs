// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Solar Sensor » : le capteur de lumière du Climate Action Kit de Forward Education. Écrit d'après la
// norme Jacdac et son catalogue, pas encore comparé à un vrai module.

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({ produit: 1005257879, services: ['lightlevel'] });
  const donner = (valeur) => module.services[0].changer('light_level', valeur / 100);
  panneau.decrire([
    {
      ...{ type: 'curseur', id: 'lumiere', nom: 'Lumière' },
      ...{ min: 0, max: 100, valeur: 50, unite: '%', action: donner },
    },
  ]);
  donner(panneau.lire('lumiere'));
  // Rebranché, le module a oublié sa mesure : lui redonner celle du curseur.
  module.surBranchement((branche) => {
    if (branche) donner(panneau.lire('lumiere'));
  });
}

export default {
  interface: 2,
  nom: 'Solar Sensor',
  branchements: ['jacdac'],
  utile: { classes: ['SolarSensor'], parObjet: true },
  demarrer,
};
