// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Moisture Sensor » : le capteur d'humidité du sol du Climate Action Kit de Forward Education. Écrit
// d'après la norme Jacdac et son catalogue, pas encore comparé à un vrai module.

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({ produit: 870361737, services: ['soilmoisture'] });
  const donner = (valeur) => module.services[0].changer('moisture', valeur / 100);
  panneau.decrire([
    {
      ...{ type: 'curseur', id: 'humidite', nom: 'Humidité du sol' },
      ...{ min: 0, max: 100, valeur: 50, unite: '%', action: donner },
    },
  ]);
  donner(panneau.lire('humidite'));
  // Rebranché, le module a oublié sa mesure : lui redonner celle du curseur.
  module.surBranchement((branche) => {
    if (branche) donner(panneau.lire('humidite'));
  });
}

export default {
  interface: 2,
  nom: 'Moisture Sensor',
  branchements: ['jacdac'],
  utile: { classes: ['MoistureSensor'], parObjet: true },
  demarrer,
};
