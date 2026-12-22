// SPDX-License-Identifier: GPL-3.0-or-later
//
// Le simulateur sans l'éditeur, pour essayer une extension avec node:test : l'objet donné à
// demarrer(), et de quoi jouer l'élève, le programme et les autres cartes. Son contenu est celui
// de docs/interface.md ; interface.json, que l'éditeur vérifie aussi, les garde d'accord.
//
//   const { radio, panneau, programme } = (api = creerFausseApi());
//   extension.demarrer(api);
//   await api.essai.agir('temperature', 21);      // l'élève déplace le curseur
//   api.essai.annonces.at(-1);                    // ce que l'appareil a annoncé
//   api.essai.controle('temperature').valeur;     // ce que le panneau montre

const DONNEES_MAX = 31;

let suivante = 1;
function nouvelleAdresse() {
  const n = suivante++;
  return `c0:00:00:00:${(n >> 8).toString(16).padStart(2, '0')}:${(n & 0xff).toString(16).padStart(2, '0')}`;
}

// Des cartes et des appareils qui s'entendent. Une annonce est entendue tout de suite, puis à
// chaque intervalle.
export function creerAir() {
  const postes = new Set();
  return {
    ajouter: (poste) => postes.add(poste),
    diffuser(de, annonce) {
      for (const poste of postes) if (poste !== de) poste.entendre?.(annonce);
    },
  };
}

function octetsDe(donnees, nom) {
  if (!(donnees instanceof Uint8Array)) throw new TypeError(`${nom} : un Uint8Array est attendu`);
  if (donnees.length > DONNEES_MAX) {
    throw new RangeError(`${nom} : ${donnees.length} octets, ${DONNEES_MAX} au plus`);
  }
  return donnees.slice();
}

const VALEURS = { champ: '', nombre: 0, curseur: 0, groupe: false };

// adresseCarte : celle de la carte de l'onglet. air : creerAir(), pour plusieurs appareils.
export function creerFausseApi({
  adresse = nouvelleAdresse(),
  adresseCarte = nouvelleAdresse(),
  air = creerAir(),
} = {}) {
  const controles = new Map();
  const annonces = [];
  const suivis = new Map();
  let emission = null;
  let surAnnonce = null;

  const poste = {
    entendre(annonce) {
      surAnnonce?.(annonce);
    },
  };
  air.ajouter(poste);

  function controle(id) {
    const c = controles.get(id);
    if (!c) throw new Error(`aucun contrôle « ${id} » dans le panneau`);
    return c;
  }
  function inscrire(liste) {
    for (const { contenu, options, ...champs } of liste) {
      if (champs.id !== undefined) {
        if (controles.has(champs.id)) throw new Error(`deux contrôles « ${champs.id} »`);
        const c = { valeur: VALEURS[champs.type], erreur: null, ...champs };
        if (champs.type === 'groupe') c.valeur = champs.ouvert ?? false;
        if (champs.type === 'journal') c.messages = [];
        controles.set(champs.id, c);
      }
      inscrire(contenu ?? options ?? []);
    }
  }
  function taire() {
    clearInterval(emission);
    emission = null;
  }

  return {
    radio: {
      adresse,
      nom: `STeaMi-${adresse.replaceAll(':', '').slice(-4).toUpperCase()}`,
      adresseCarte,
      async annoncer(donnees, { intervalle = 100, reponse } = {}) {
        const octets = octetsDe(donnees, 'donnees');
        if (reponse) octetsDe(reponse, 'reponse');
        if (surAnnonce)
          throw new Error('La radio écoute : appeler arreterScan() avant annoncer().');
        taire();
        annonces.push(octets);
        const annonce = { adresse, donnees: octets, rssi: -75, reponse: false };
        const envoyer = () => air.diffuser(poste, annonce);
        emission = setInterval(envoyer, Math.max(20, intervalle));
        emission.unref();
        envoyer();
      },
      async arreterAnnonce() {
        taire();
      },
      async scanner(fn) {
        if (emission)
          throw new Error('La radio annonce : appeler arreterAnnonce() avant scanner().');
        surAnnonce = fn;
      },
      async arreterScan() {
        surAnnonce = null;
      },
    },
    panneau: {
      decrire(liste) {
        controles.clear();
        inscrire(liste);
      },
      changer(id, champs) {
        Object.assign(controle(id), champs);
      },
      lire: (id) => controle(id).valeur,
      ajouter(id, message) {
        controle(id).messages.push(message);
      },
    },
    programme: {
      suivreAppel(nom, fn) {
        suivis.set(nom, fn);
        fn(undefined);
      },
    },

    // Ce qui n'existe que dans les essais.
    essai: {
      // Toutes les annonces faites, la dernière à la fin.
      annonces,
      controle,
      // L'élève écrit, déplace ou appuie. Pour un champ avec un bouton, il l'envoie : le texte
      // reste, avec l'erreur, quand l'action renvoie une phrase.
      async agir(id, valeur) {
        const c = controle(id);
        if (c.type !== 'bouton') c.valeur = valeur;
        c.erreur = (await c.action?.(valeur)) ?? null;
        if (c.type === 'champ' && c.bouton && c.erreur === null) c.valeur = '';
      },
      // Le programme affiché appelle nom(valeur). undefined : il ne l'appelle pas. null : seule
      // l'exécution peut dire avec quelle valeur.
      donnerAppel: (nom, valeur) => suivis.get(nom)?.(valeur),
      // Une autre carte annonce ces octets, une fois.
      entendre: (donnees, { adresse: de = adresseCarte, rssi = -75, reponse = false } = {}) =>
        poste.entendre({ adresse: de, donnees, rssi, reponse }),
      fermer: taire,
    },
  };
}
