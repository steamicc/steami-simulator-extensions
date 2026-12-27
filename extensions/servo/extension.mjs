// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Servo » : le module Servo du kit B de KittenBot, avec ses deux sorties. Le module Power qui
// l'alimente a son extension, « power ». Écrit d'après la norme Jacdac
// (https://jacdac.github.io/jacdac-docs/services/servo/), comparé à un vrai module pour ses limites
// seulement.

const ANGLES = { min: 0, max: 180 };
const VITESSE = 400; // degrés par seconde, l'ordre de grandeur d'un petit servomoteur

function demarrer({ jacdac, panneau }) {
  // Deux servomoteurs, deux services identiques.
  const sortie = {
    service: 'servo',
    valeurs: { min_angle: ANGLES.min, max_angle: ANGLES.max },
  };
  const module = jacdac.brancher({ produit: 918447378, services: [sortie, sortie] });

  const bras = module.services.map((service, i) => ({ service, id: `bras${i + 1}` }));
  panneau.decrire(
    bras.map(({ id }, i) => ({
      ...{ type: 'cadran', id, nom: `Sortie ${i + 1}` },
      ...{ ...ANGLES, unite: '°', vitesse: VITESSE, repos: true },
    })),
  );

  for (const { service, id } of bras) {
    // Un angle hors des bornes est ramené à la borne : un vrai module relit 0 après -30. Pour plus de
    // 180, c'est une supposition.
    service.surEcriture('angle', (degres) => {
      const angle = Math.min(ANGLES.max, Math.max(ANGLES.min, degres));
      if (angle !== degres) service.changer('angle', angle);
      panneau.changer(id, { valeur: angle });
    });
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
