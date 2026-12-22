// SPDX-License-Identifier: GPL-3.0-or-later
//
// Une station météo : l'élève règle sa température, elle l'annonce par radio, et elle affiche la
// réponse de la carte. À copier, puis à changer. Le tutoriel l'explique pas à pas :
// https://github.com/steamicc/steami-simulator-extensions/blob/main/docs/creer-une-extension.md
export default {
  interface: 1, // ne pas changer
  nom: 'Station météo', // le nom affiché dans l'éditeur

  // Appelée une fois, quand l'appareil est ajouté.
  demarrer({ radio, panneau }) {
    // Le programme de la carte lit cette valeur avec radio.value("STATION").
    function annoncer(temperature) {
      radio.annoncerValeur('STATION', temperature);
    }

    // Ce que l'élève voit. action : la fonction appelée quand il déplace le curseur.
    panneau.decrire([
      {
        type: 'curseur',
        id: 'temperature',
        nom: 'Température',
        min: -10,
        max: 40,
        valeur: 20,
        unite: '°C',
        action: annoncer,
      },
      { type: 'ligne', id: 'reponse', texte: 'La carte ne dit rien.' },
    ]);
    annoncer(20);

    // Appelée quand une carte ou un appareil annonce une nouvelle valeur.
    radio.ecouterValeurs(({ valeur, deLaCarte }) => {
      // Seulement la carte de l'élève, pas ses autres voisins.
      if (deLaCarte) panneau.changer('reponse', { texte: `La carte dit : ${valeur}` });
    });
  },
};
