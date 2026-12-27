// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Line Sensor » : le capteur de ligne du Climate Action Kit de Forward Education. Trois points
// distinguent une surface claire d'une surface sombre, avec un service Jacdac chacun. Écrit d'après la
// norme Jacdac et son catalogue, pas encore comparé à un vrai module.

const POINTS = [1, 2, 3]; // dans l'ordre du module, comme is_bright() de la bibliothèque

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({
    produit: 1000568338,
    services: POINTS.map(() => 'reflectedlight'),
  });
  // Le numéro du point, puis la lumière que la surface lui renvoie : 0 noir, 100 blanc.
  const eclairer = (point, pourcent) =>
    module.services[point - 1].changer('brightness', pourcent / 100);
  function mesurer() {
    for (const point of POINTS) eclairer(point, panneau.lire(`point${point}`));
  }
  // Au départ, une ligne noire sous le point du milieu.
  panneau.decrire(
    POINTS.map((point) => ({
      ...{ type: 'curseur', id: `point${point}`, nom: `Clarté, point ${point}` },
      ...{ min: 0, max: 100, valeur: point === 2 ? 10 : 90, unite: '%' },
      action: (pourcent) => eclairer(point, pourcent),
    })),
  );
  mesurer();
  // Rebranché, le module a oublié ses mesures : lui redonner celles des curseurs.
  module.surBranchement((branche) => {
    if (branche) mesurer();
  });
}

export default {
  interface: 2,
  nom: 'Line Sensor',
  branchements: ['jacdac'],
  utile: { classes: ['LineSensor'], parObjet: true },
  demarrer,
};
