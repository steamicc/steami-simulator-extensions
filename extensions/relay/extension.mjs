// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Relay » : le module relais du kit B de KittenBot, un interrupteur que le programme ouvre et ferme.
// Écrit d'après la norme Jacdac (https://jacdac.github.io/jacdac-docs/services/relay/), pas encore
// comparé à un vrai module.

const FERME = 'Contact fermé : le courant passe.';
const OUVERT = 'Contact ouvert : le courant ne passe pas.';

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({ produit: 830413461, services: ['relay'] });
  const montrer = (ferme) => panneau.changer('contact', { texte: ferme ? FERME : OUVERT });
  panneau.decrire([{ type: 'ligne', id: 'contact', texte: OUVERT }]);
  module.services[0].surEcriture('active', montrer);
  // Un relais relâche son contact sans alimentation, et le garde ouvert une fois rebranché.
  module.surBranchement(() => montrer(false));
}

export default {
  interface: 2,
  nom: 'Relay',
  branchements: ['jacdac'],
  utile: { classes: ['Relay'], parObjet: true },
  demarrer,
};
