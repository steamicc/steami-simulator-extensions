// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Servo » : le module Servo du kit B de KittenBot, avec ses deux sorties, et le module Power qui
// l'alimente. Écrit d'après la norme Jacdac (https://jacdac.github.io/jacdac-docs/services/servo/),
// pas encore comparé à un vrai module.

const ANGLES = { min: 0, max: 180 };
const VITESSE = 400; // degrés par seconde, l'ordre de grandeur d'un petit servomoteur

function demarrer({ jacdac, panneau }) {
  // Deux servomoteurs, deux services identiques.
  const sortie = {
    service: 'servo',
    valeurs: { min_angle: ANGLES.min, max_angle: ANGLES.max },
  };
  const module = jacdac.brancher({ produit: 918447378, services: [sortie, sortie] });
  // Sans lui, la bibliothèque le réclame (J05). Le vrai se montre comme deux appareils.
  jacdac.brancher({
    nom: 'Module Power',
    produit: 1015787249,
    appareils: 2,
    services: [{ service: 'power', valeurs: { power_status: 1 } }], // POWERING : il alimente
  });

  const bras = module.services.map((service, i) => ({ service, id: `bras${i + 1}` }));
  panneau.decrire(
    bras.map(({ id }, i) => ({
      ...{ type: 'cadran', id, nom: `Sortie ${i + 1}` },
      ...{ ...ANGLES, unite: '°', vitesse: VITESSE, repos: true },
    })),
  );

  for (const { service, id } of bras) {
    // Un angle hors des bornes s'arrête au bord du cadran.
    service.surEcriture('angle', (degres) => panneau.changer(id, { valeur: degres }));
    // Faux : le servomoteur n'est plus commandé, et le bras reste où il est.
    service.surEcriture('enabled', (commande) => panneau.changer(id, { repos: !commande }));
  }
  // Débranché, puis rebranché avec « enabled » à faux : au repos dans les deux cas.
  module.surBranchement(() => {
    for (const { id } of bras) panneau.changer(id, { repos: true });
  });
}

export default {
  interface: 2,
  nom: 'Servo',
  branchements: ['jacdac'],
  utile: { classes: ['Servo'] },
  demarrer,
};
