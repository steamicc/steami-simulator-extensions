// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Accelerometer » : le module accéléromètre du kit B de KittenBot. Écrit d'après la norme Jacdac
// (https://jacdac.github.io/jacdac-docs/services/accelerometer/), pas encore comparé à un vrai module.
//
// Sur le module, la puce est tournée d'un quart de tour et à l'envers : ses axes et ses évènements ne
// sont pas ceux que lit le programme. La bibliothèque les corrige ; l'extension fait l'inverse.

const RADIANS = Math.PI / 180;
const SEUIL_G = 0.8; // au-delà, le module est penché de ce côté, ou à plat
const DUREE_MS = 1000; // une secousse, une chute
const PERIODE_MS = 100; // la secousse change de sens
const SECOUSSE_G = 3 / Math.SQRT2; // ±3 g en tout, comme « Secouer » de la carte

// Les positions que le module reconnaît : l'axe du programme, son sens et l'évènement de la puce.
const POSITIONS = [
  { axe: 0, sens: -1, evenement: 'tilt_up', texte: 'Penché à gauche.' },
  { axe: 0, sens: 1, evenement: 'tilt_down', texte: 'Penché à droite.' },
  { axe: 1, sens: -1, evenement: 'tilt_left', texte: 'Penché en avant.' },
  { axe: 1, sens: 1, evenement: 'tilt_right', texte: 'Penché en arrière.' },
  { axe: 2, sens: -1, evenement: 'face_down', texte: 'À plat.' },
  { axe: 2, sens: 1, evenement: 'face_up', texte: 'À l’envers.' },
];
const positionDe = (forces) => POSITIONS.find(({ axe, sens }) => forces[axe] * sens > SEUIL_G);

// La pesanteur au repos, dans les axes du programme : x vers la droite, y vers le bas du module.
function pesanteur(avant, droite) {
  const [a, d] = [avant * RADIANS, droite * RADIANS];
  return [Math.sin(d) * Math.cos(a), -Math.sin(a), -Math.cos(d) * Math.cos(a)];
}
// Les mêmes forces, dans les axes de la puce.
const versPuce = ([x, y, z]) => [y, -x, -z];

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({
    produit: 1031216668,
    services: [
      {
        service: 'accelerometer',
        // « status_code » dit que le module est prêt : trois forces nulles sont alors une chute.
        valeurs: { forces: versPuce(pesanteur(0, 0)), status_code: [0, 0] },
      },
    ],
  });
  const [mesures] = module.services;
  const inclinaison = { avant: 0, droite: 0 }; // en degrés
  let position = positionDe(pesanteur(0, 0));
  let geste; // la minuterie d'une secousse ou d'une chute

  const repos = () => pesanteur(inclinaison.avant, inclinaison.droite);
  const donner = (forces) => mesures.changer('forces', versPuce(forces));

  function pencher(change) {
    Object.assign(inclinaison, change);
    if (geste === undefined) donner(repos());
    const nouvelle = positionDe(repos());
    if (nouvelle === position) return;
    position = nouvelle;
    panneau.changer('position', { texte: position?.texte ?? 'En biais.' });
    if (position) mesures.envoyer(position.evenement);
  }
  function arreter() {
    clearInterval(geste);
    geste = undefined;
  }
  // Pendant DUREE_MS, des forces qui changent à chaque période, puis le repos.
  function bouger(forcesDe) {
    arreter();
    let tour = 0;
    donner(forcesDe(tour));
    geste = setInterval(() => {
      tour += 1;
      if (tour * PERIODE_MS < DUREE_MS) {
        donner(forcesDe(tour));
        return;
      }
      arreter();
      donner(repos());
    }, PERIODE_MS);
  }

  function secouer() {
    bouger((tour) => {
      const [x, y, z] = repos();
      const force = tour % 2 ? -SECOUSSE_G : SECOUSSE_G;
      return [x + force, y + force, z];
    });
    for (const evenement of ['shake', 'force_2g', 'force_3g']) mesures.envoyer(evenement);
  }
  function tomber() {
    bouger(() => [0, 0, 0]);
    mesures.envoyer('freefall');
  }
  function retourner() {
    const avant = Math.abs(inclinaison.avant) > 90 ? 0 : 180;
    panneau.changer('avant', { valeur: avant });
    panneau.changer('droite', { valeur: 0 });
    pencher({ avant, droite: 0 });
  }

  panneau.decrire([
    {
      ...{ type: 'curseur', id: 'avant', nom: 'Vers l’avant', unite: '°' },
      ...{ min: -180, max: 180, valeur: 0, action: (avant) => pencher({ avant }) },
    },
    {
      ...{ type: 'curseur', id: 'droite', nom: 'Vers la droite', unite: '°' },
      ...{ min: -90, max: 90, valeur: 0, action: (droite) => pencher({ droite }) },
    },
    { type: 'ligne', id: 'position', texte: position.texte },
    { type: 'bouton', id: 'secouer', nom: 'Secouer', action: secouer },
    { type: 'bouton', id: 'tomber', nom: 'Faire tomber', action: tomber },
    { type: 'bouton', id: 'retourner', nom: 'Retourner', action: retourner },
  ]);
  // Rebranché, le module a oublié ses mesures : lui redonner l'inclinaison des curseurs.
  module.surBranchement((branche) => {
    arreter();
    if (branche) donner(repos());
  });
}

export default {
  interface: 2,
  nom: 'Accelerometer',
  branchements: ['jacdac'],
  utile: { classes: ['Accelerometer'], parObjet: true },
  demarrer,
};
