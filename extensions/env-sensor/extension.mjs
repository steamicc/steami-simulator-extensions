// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Env Sensor » : le module Env Sensor du kit B de KittenBot, qui mesure la température et l'humidité
// de l'air. Écrit d'après la norme Jacdac ; le numéro de produit vient d'un vrai module.

const TEMPERATURE = { min: -10, max: 50 }; // °C : ce que règle le curseur
const HUMIDITE = { min: 0, max: 100 }; // %

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({
    produit: 998683858,
    services: [
      {
        service: 'temperature',
        // Ce qu'annonce un vrai module.
        valeurs: { min_temperature: -40, max_temperature: 85, temperature_error: 0.4 },
      },
      {
        service: 'humidity',
        valeurs: { min_humidity: HUMIDITE.min, max_humidity: HUMIDITE.max, humidity_error: 2 },
      },
    ],
  });
  const [air, eau] = module.services;
  const chauffer = (degres) => air.changer('temperature', degres);
  const humidifier = (pourcent) => eau.changer('humidity', pourcent);
  function mesurer() {
    chauffer(panneau.lire('temperature'));
    humidifier(panneau.lire('humidite'));
  }
  panneau.decrire([
    {
      ...{ type: 'curseur', id: 'temperature', nom: 'Température', ...TEMPERATURE },
      ...{ pas: 0.1, valeur: 22, unite: '°C', action: chauffer },
    },
    {
      ...{ type: 'curseur', id: 'humidite', nom: 'Humidité de l’air', ...HUMIDITE },
      ...{ valeur: 45, unite: '%', action: humidifier },
    },
  ]);
  mesurer();
  // Rebranché, le module a oublié ses mesures : lui redonner celles des curseurs.
  module.surBranchement((branche) => {
    if (branche) mesurer();
  });
}

export default {
  interface: 2,
  nom: 'Env Sensor',
  branchements: ['jacdac'],
  utile: { classes: ['EnvSensor'], parObjet: true },
  demarrer,
};
