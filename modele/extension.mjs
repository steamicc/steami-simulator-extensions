// SPDX-License-Identifier: GPL-3.0-or-later
//
// Une station météo : l'élève règle sa température, elle l'annonce par radio, et elle écoute la
// réponse de la carte. À copier, puis à changer. Le tutoriel l'explique pas à pas :
// https://github.com/steamicc/steami-simulator-extensions/blob/main/docs/creer-une-extension.md
export default {
  interface: 1, // ne pas changer
  nom: 'Station météo', // le nom affiché dans l'éditeur

  // Appelée une fois, quand l'appareil est ajouté.
  demarrer({ radio, panneau }) {
    // Le nom que le programme de la carte cherche : radio.value("STATION").
    const nom = new TextEncoder().encode('STATION');
    let ecoute = false;

    // Un nombre entier, de -128 à 127, après le nom.
    function annoncer() {
      if (ecoute) return; // la radio ne peut pas annoncer et écouter en même temps
      const temperature = panneau.lire('temperature');
      radio.annoncer(Uint8Array.of(nom.length + 1, 0x09, ...nom, 2, 0xff, temperature));
    }

    async function ecouter() {
      if (ecoute) return;
      ecoute = true;
      let reponse = 'Aucune réponse de la carte.';
      panneau.changer('reponse', { texte: 'Écoute…' });
      await radio.arreterAnnonce();
      await radio.scanner(({ adresse, donnees }) => {
        if (adresse !== radio.adresseCarte) return; // un autre appareil
        // Le dernier octet est le nombre annoncé par la carte.
        reponse = donnees.at(-1) === 1 ? 'La carte signale du gel.' : 'La carte : pas de gel.';
      });
      await new Promise((suite) => setTimeout(suite, 2000)); // attendre 2 secondes
      await radio.arreterScan();
      ecoute = false;
      panneau.changer('reponse', { texte: reponse });
      annoncer();
    }

    // Ce que l'élève voit. action : la fonction appelée quand il s'en sert.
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
      { type: 'bouton', id: 'ecouter', nom: 'Écouter la carte', action: ecouter },
      { type: 'ligne', id: 'reponse', texte: '' },
    ]);
    annoncer();
  },
};
