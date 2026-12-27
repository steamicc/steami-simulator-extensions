// SPDX-License-Identifier: GPL-3.0-or-later
//
// « pH Sensor » : un capteur Jacdac de Forward Education, qui mesure le pH du liquide. Écrit
// d'après la norme Jacdac et son catalogue, pas encore comparé à un vrai module.

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({ produit: 931094303, services: ['acidity'] });
  const donner = (valeur) => module.services[0].changer('acidity', valeur);
  panneau.decrire([
    {
      ...{ type: 'curseur', id: 'ph', nom: 'pH du liquide' },
      ...{ min: 0, max: 14, pas: 0.1, valeur: 7, action: donner },
    },
  ]);
  donner(panneau.lire('ph'));
  // Rebranché, le module a oublié sa mesure : lui redonner celle du curseur.
  module.surBranchement((branche) => {
    if (branche) donner(panneau.lire('ph'));
  });
}

export default {
  interface: 2,
  nom: 'pH Sensor',
  branchements: ['jacdac'],
  utile: { classes: ['PhSensor'], parObjet: true },
  demarrer,
};
