// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Haptic » : le module vibreur du kit B de KittenBot. Écrit d'après la norme Jacdac
// (https://jacdac.github.io/jacdac-docs/services/vibrationmotor/), pas encore comparé à un vrai
// module.

const UNITE_MS = 8; // l'unité de durée de la norme

// Les étapes de la commande « vibrate » : une durée et une force par étape, un octet chacune.
function etapesDe(octets) {
  const etapes = [];
  for (let i = 0; i + 1 < octets.length; i += 2) {
    if (octets[i] === 0) continue;
    etapes.push({ duree: octets[i] * UNITE_MS, force: Math.round((octets[i + 1] / 255) * 100) });
  }
  return etapes;
}

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({ produit: 837852806, services: ['vibrationmotor'] });
  let suite; // la minuterie de l'étape en cours

  const montrer = (force) => panneau.changer('force', { valeur: force, repos: force === 0 });
  function jouer([etape, ...restantes]) {
    clearTimeout(suite);
    montrer(etape?.force ?? 0);
    if (etape) suite = setTimeout(() => jouer(restantes), etape.duree);
  }

  panneau.decrire([
    {
      ...{ type: 'cadran', id: 'force', nom: 'Vibration' },
      ...{ min: 0, max: 100, unite: '%', repos: true },
    },
    { type: 'ligne', id: 'derniere', texte: 'Pas encore de vibration.' },
  ]);
  // Une commande remplace la vibration en cours ; sans étape, elle l'arrête.
  module.services[0].surCommande('vibrate', (octets) => {
    const etapes = etapesDe(octets);
    jouer(etapes);
    // Une vibration courte se voit mal sur le cadran : la garder par écrit.
    const force = Math.max(0, ...etapes.map((etape) => etape.force));
    if (force === 0) return;
    const duree = etapes.reduce((somme, etape) => somme + etape.duree, 0);
    panneau.changer('derniere', { texte: `Dernière vibration : ${duree} ms à ${force} %.` });
  });
  module.surBranchement(() => jouer([]));
}

export default {
  interface: 2,
  nom: 'Haptic',
  branchements: ['jacdac'],
  utile: { classes: ['Haptic'], parObjet: true },
  demarrer,
};
