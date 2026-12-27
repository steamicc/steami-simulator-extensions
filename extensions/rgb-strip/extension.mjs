// SPDX-License-Identifier: GPL-3.0-or-later
//
// « RGB Strip » : la bande de LED du kit B de KittenBot. Le module reçoit de petits programmes de
// lumière ; l'extension comprend ceux qu'envoie la bibliothèque : des couleurs, puis « montrer ».
// Écrit d'après la norme Jacdac (https://jacdac.github.io/jacdac-docs/services/ledstrip/) ; la longueur
// est comparée à un vrai module.

const LED_MAX = 32; // un vrai module se règle à 32 quand on lui en demande plus

// Les octets d'un programme de lumière.
const COULEURS = 0xd0; // « setall » : répéter des couleurs sur toute la bande
const MONTRER = 0xd5; // « show », puis une durée
const PLUSIEURS = 0xc0; // un nombre de couleurs, puis 3 octets par couleur
const TROIS = 0xc3; // 0xc1, 0xc2 et 0xc3 : une, deux ou trois couleurs

// Une durée tient sur un octet, ou sur deux à partir de 128.
const tailleDuree = (octet) => (octet === undefined || octet >= 0xc0 ? 0 : octet < 0x80 ? 1 : 2);

// Les LED après ce programme, et celles qu'il montre (null : il ne montre rien).
function jouer(programme, avant) {
  let leds = avant;
  let montrees = null;
  for (let i = 0; i < programme.length;) {
    const ordre = programme[i++];
    if (ordre === MONTRER) {
      i += tailleDuree(programme[i]);
      montrees = leds;
    } else if (ordre === COULEURS && programme[i] >= PLUSIEURS && programme[i] <= TROIS) {
      const forme = programme[i++];
      const nombre = forme === PLUSIEURS ? programme[i++] : forme - PLUSIEURS;
      const couleurs = programme.subarray(i, i + 3 * nombre);
      i += 3 * nombre;
      if (couleurs.length > 0) leds = avant.map((_, octet) => couleurs[octet % couleurs.length]);
    } else {
      break; // un ordre que la bibliothèque n'envoie pas
    }
  }
  return { leds, montrees };
}

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({
    produit: 1033734884,
    services: [{ service: 'ledstrip', valeurs: { max_pixels: LED_MAX } }],
  });
  const [bande] = module.services;
  const nombre = () => Math.min(LED_MAX, Math.max(1, bande.lire('num_pixels')));
  let leds; // les couleurs que le module garde, montrées ou non

  function eteindre() {
    leds = new Uint8Array(3 * nombre());
    panneau.changer('leds', { nombre: nombre(), valeur: leds });
  }
  function regler() {
    const luminosite = bande.lire('brightness');
    bande.changer('actual_brightness', luminosite);
    panneau.changer('leds', { luminosite });
  }

  panneau.decrire([{ type: 'leds', id: 'leds', nom: 'LED', forme: 'bande', nombre: nombre() }]);
  eteindre();
  regler();
  bande.surCommande('run', (programme) => {
    const resultat = jouer(programme, leds);
    leds = resultat.leds;
    if (resultat.montrees) panneau.changer('leds', { valeur: resultat.montrees });
  });
  bande.surEcriture('brightness', regler);
  bande.surEcriture('num_pixels', () => {
    bande.changer('num_pixels', nombre()); // la longueur retenue, après l'accusé
    eteindre();
  });
  // Débranchée, la bande s'éteint, à la longueur qu'elle avait ; rebranchée, elle repart de zéro.
  module.surBranchement((branche) => {
    if (!branche) panneau.changer('leds', { valeur: new Uint8Array(leds.length) });
    else {
      eteindre();
      regler();
    }
  });
}

export default {
  interface: 3,
  nom: 'RGB Strip',
  branchements: ['jacdac'],
  utile: { classes: ['RgbStrip'], parObjet: true },
  demarrer,
};
