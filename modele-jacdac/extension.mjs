// SPDX-License-Identifier: GPL-3.0-or-later
//
// Un capteur d'humidité du sol, branché sur le connecteur Jacdac : l'élève règle l'humidité ou
// arrose, et le programme de la carte la lit. À copier, puis à changer. Le tutoriel l'explique pas à
// pas :
// https://github.com/steamicc/steami-simulator-extensions/blob/main/docs/creer-un-module-jacdac.md
export default {
  interface: 2, // ne pas changer
  nom: 'Humidité du sol', // le nom affiché dans l'éditeur
  branchements: ['jacdac'], // sur le connecteur Jacdac de la carte
  utile: { modules: ['jacdac'] }, // en premier dans le menu d'un programme qui importe jacdac

  // Appelée une fois, quand le module est ajouté.
  demarrer({ jacdac, panneau }) {
    // soilmoisture : l'humidité du sol, dans la norme Jacdac.
    const module = jacdac.brancher({ services: ['soilmoisture'] });
    const capteur = module.services[0];

    // Le programme de la carte lit cette valeur. humidite : de 0 à 100 ; moisture : de 0 à 1.
    function mesurer(humidite) {
      capteur.changer('moisture', humidite / 100);
    }

    // Un point de plus toutes les 200 ms, 20 fois.
    let minuteur = null;
    function arroser() {
      let reste = 20;
      clearInterval(minuteur); // l'arrosage en cours, s'il y en a un
      minuteur = setInterval(() => {
        const humidite = Math.min(100, panneau.lire('humidite') + 1);
        panneau.changer('humidite', { valeur: humidite });
        mesurer(humidite);
        reste = reste - 1;
        if (reste === 0) clearInterval(minuteur);
      }, 200);
    }

    // Ce que l'élève voit. action : la fonction appelée quand il déplace le curseur ou clique.
    panneau.decrire([
      {
        type: 'curseur',
        id: 'humidite',
        nom: 'Humidité',
        min: 0,
        max: 100,
        valeur: 40,
        unite: '%',
        action: mesurer,
      },
      { type: 'bouton', id: 'arroser', nom: 'Arroser', action: arroser },
    ]);
    mesurer(40);

    // Débranché puis rebranché, le module a oublié sa mesure : lui redonner celle du curseur.
    module.surBranchement((branche) => {
      if (branche) mesurer(panneau.lire('humidite'));
    });
  },
};
