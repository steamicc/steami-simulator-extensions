// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Sonar Sensor » : le capteur de distance à ultrasons du Climate Action Kit de Forward Education.
// Écrit d'après la norme Jacdac et son catalogue, pas encore comparé à un vrai module.

const PORTEE = { min: 2, max: 400 }; // cm, l'ordre de grandeur d'un capteur à ultrasons

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({
    produit: 926591985,
    services: [
      {
        service: 'distance',
        valeurs: { min_range: PORTEE.min / 100, max_range: PORTEE.max / 100 },
      },
    ],
  });
  // La norme compte en mètres.
  const donner = (cm) => module.services[0].changer('distance', cm / 100);
  panneau.decrire([
    {
      ...{ type: 'curseur', id: 'distance', nom: 'Distance' },
      ...{ ...PORTEE, valeur: 50, unite: 'cm', action: donner },
    },
  ]);
  donner(panneau.lire('distance'));
  // Rebranché, le module a oublié sa mesure : lui redonner celle du curseur.
  module.surBranchement((branche) => {
    if (branche) donner(panneau.lire('distance'));
  });
}

export default {
  interface: 2,
  nom: 'Sonar Sensor',
  branchements: ['jacdac'],
  utile: { classes: ['SonarSensor'], parObjet: true },
  demarrer,
};
