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
//
//   const carte = api.essai.poserCarte({           // une carte où l'extension peut se connecter
//     '181a': { '2a6e': { lire: true, suivre: true, valeur: Uint8Array.of(1) } } });
//   carte.changer('181a', '2a6e', Uint8Array.of(2));   // sa valeur change
//   carte.partir();                               // son programme s'arrête

const DONNEES_MAX = 31;
const ECRITURE_MAX = 253;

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

const VALEURS = { champ: '', choix: '', nombre: 0, curseur: 0, groupe: false };

// adresseCarte : celle de la carte de l'onglet. air : creerAir(), pour plusieurs appareils.
export function creerFausseApi({
  adresse = nouvelleAdresse(),
  adresseCarte = nouvelleAdresse(),
  air = creerAir(),
} = {}) {
  const controles = new Map();
  const annonces = [];
  const suivis = new Map();
  const cartes = new Map(); // adresse -> une carte de poserCarte()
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
        const c = { valeur: VALEURS[champs.type], erreur: null, visible: true, ...champs };
        if (champs.type === 'groupe') c.valeur = champs.ouvert ?? false;
        if (champs.type === 'journal') c.messages = [];
        if (champs.type === 'choix') choisir(c);
        controles.set(champs.id, c);
      }
      inscrire(contenu ?? options ?? []);
    }
  }
  // Rien n'est choisi quand la valeur n'est pas dans la liste.
  function choisir(c) {
    c.liste ??= [];
    if (!c.liste.some(({ valeur }) => valeur === c.valeur)) c.valeur = '';
  }

  // Ce que donne radio.connecter().
  function creerLien(de, carte) {
    let ouvert = true;
    let surDepart = null;
    const abonnes = new Map(); // caractéristique -> fn
    carte.liens.add({
      prevenir: (c) => abonnes.get(c)?.(c.valeur.slice()),
      partir() {
        if (!ouvert) return;
        ouvert = false;
        surDepart?.();
      },
    });
    function caracteristique(service, uuid, droit, refus) {
      if (!ouvert) throw new Error('La connexion est terminée.');
      const c = carte.trouver(service, uuid);
      if (!c[droit]) throw new Error(`La caractéristique ${uuid} ${refus}`);
      return c;
    }
    return {
      adresse: de,
      services: carte.services.map(({ uuid, caracteristiques }) => ({
        uuid,
        caracteristiques: caracteristiques.map((c) => ({
          uuid: c.uuid,
          lire: Boolean(c.lire),
          ecrire: Boolean(c.ecrire),
          ecrireSansReponse: Boolean(c.ecrireSansReponse),
          suivre: Boolean(c.suivre),
        })),
      })),
      async lire(service, uuid) {
        return caracteristique(service, uuid, 'lire', 'ne se lit pas.').valeur.slice();
      },
      async ecrire(service, uuid, octets, { reponse } = {}) {
        if (!(octets instanceof Uint8Array)) {
          throw new TypeError('lien.ecrire : un Uint8Array est attendu');
        }
        if (octets.length > ECRITURE_MAX) {
          throw new Error(`Trop long : ${octets.length} octets, ${ECRITURE_MAX} au plus.`);
        }
        const avec = reponse ?? Boolean(carte.trouver(service, uuid).ecrire);
        const droit = avec ? 'ecrire' : 'ecrireSansReponse';
        caracteristique(service, uuid, droit, 'ne s’écrit pas.').valeur = octets.slice();
        carte.ecrits.push({ service, caracteristique: uuid, octets: octets.slice() });
      },
      async suivre(service, uuid, fn) {
        if (typeof fn !== 'function') {
          throw new TypeError('lien.suivre : une fonction est attendue');
        }
        const refus = 'n’annonce pas ses changements : la lire.';
        abonnes.set(caracteristique(service, uuid, 'suivre', refus), fn);
      },
      surDepart(fn) {
        surDepart = fn;
        if (!ouvert) queueMicrotask(fn);
      },
      async fermer() {
        surDepart = null;
        ouvert = false;
      },
    };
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
        const annonce = { adresse, donnees: octets, rssi: -75, reponse: false, connectable: false };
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
      async connecter(de) {
        surAnnonce = null;
        const carte = cartes.get(de);
        if (!carte) throw new Error('Pas de réponse de l’autre appareil.');
        return creerLien(de, carte);
      },
    },
    panneau: {
      decrire(liste) {
        controles.clear();
        inscrire(liste);
      },
      changer(id, champs) {
        const c = Object.assign(controle(id), champs);
        if (c.type === 'choix') choisir(c);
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
        if (!c.visible) throw new Error(`le contrôle « ${id} » est caché`);
        if (c.type !== 'bouton') c.valeur = valeur;
        c.erreur = (await c.action?.(valeur)) ?? null;
        if (c.type === 'champ' && c.bouton && c.erreur === null) c.valeur = '';
      },
      // Le programme affiché appelle nom(valeur). undefined : il ne l'appelle pas. null : seule
      // l'exécution peut dire avec quelle valeur.
      donnerAppel: (nom, valeur) => suivis.get(nom)?.(valeur),
      // Une autre carte annonce ces octets, une fois.
      entendre: (
        donnees,
        { adresse: de = adresseCarte, rssi = -75, reponse = false, connectable = false } = {},
      ) => poste.entendre({ adresse: de, donnees, rssi, reponse, connectable }),
      // Une carte qui accepte une connexion. services : { uuid: { uuid: { lire, ecrire,
      // ecrireSansReponse, suivre, valeur } } }. Elle reste muette : voir entendre().
      poserCarte(services, { adresse: de = adresseCarte } = {}) {
        const carte = {
          liens: new Set(),
          ecrits: [],
          services: Object.entries(services).map(([uuid, siennes]) => ({
            uuid,
            caracteristiques: Object.entries(siennes).map(([sien, champs]) => ({
              ...{ uuid: sien, valeur: new Uint8Array(0) },
              ...champs,
            })),
          })),
          trouver(service, uuid) {
            const s = carte.services.filter((x) => x.uuid === service.toLowerCase());
            if (s.length === 0) throw new Error(`L’autre appareil n’a pas de service ${service}.`);
            const c = s
              .flatMap((x) => x.caracteristiques)
              .find((x) => x.uuid === uuid.toLowerCase());
            if (c) return c;
            throw new Error(
              `L’autre appareil n’a pas de caractéristique ${uuid} dans le service ${service}.`,
            );
          },
        };
        cartes.set(de, carte);
        return {
          // [{ service, caracteristique, octets }] : ce que l'extension a écrit.
          ecrits: carte.ecrits,
          changer(service, uuid, octets) {
            const c = carte.trouver(service, uuid);
            c.valeur = octets;
            for (const lien of carte.liens) lien.prevenir(c);
          },
          partir() {
            cartes.delete(de);
            for (const lien of carte.liens) lien.partir();
          },
        };
      },
      fermer: taire,
    },
  };
}
