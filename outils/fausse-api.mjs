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
//   api.essai.valeurs.at(-1);                     // la même, lue : { nom, valeur }
//   api.essai.entendreValeur('CARTE', 1);         // la carte annonce une valeur
//   api.essai.controle('temperature').valeur;     // ce que le panneau montre
//
//   const carte = api.essai.poserCarte({           // une carte où l'extension peut se connecter
//     '181a': { '2a6e': { lire: true, suivre: true, valeur: Uint8Array.of(1) } } });
//   carte.changer('181a', '2a6e', Uint8Array.of(2));   // sa valeur change
//   carte.partir();                               // son programme s'arrête
//
// Avec le branchement jacdac (fausse-jacdac.mjs) :
//
//   const api = creerFausseApi(extension);        // les branchements que l'extension demande
//   extension.demarrer(api);
//   api.essai.ecrire(0, 0, 'angle', 90);          // le programme écrit un registre
//   api.essai.lire(0, 0, 'angle');                // ce qu'il y lit
//   api.essai.brancher(0, false);                 // l'élève débranche le module

import { creerFausseJacdac, montrer } from './fausse-jacdac.mjs';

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

function octetsDe(donnees, nom, max = DONNEES_MAX) {
  if (!(donnees instanceof Uint8Array)) throw new TypeError(`${nom} : un Uint8Array est attendu`);
  if (donnees.length > max) {
    throw new RangeError(`${nom} : ${donnees.length} octets, ${max} au plus`);
  }
  return donnees.slice();
}

// Un nom et une valeur dans une annonce, comme steami.Radio (lib/steami/README.md de
// micropython-steami-lib) : le nom (0x09), puis la valeur (0xff), un entier de 2 octets ou un
// texte. L'éditeur fait de même dans harnais.js ; les exemples de interface.json les comparent.
const ENTETES = 4; // la longueur et le type des deux blocs
const MARQUE_TEXTE = 0x02;
const TYPES_NOM = [0x08, 0x09];
const DONNEE = 0xff;

function octetsDeValeur(valeur) {
  if (typeof valeur === 'string') {
    const texte = new TextEncoder().encode(valeur);
    // Trois octets au moins : un ou deux seraient un nombre.
    const octets = new Uint8Array(Math.max(3, texte.length + 1));
    octets[0] = MARQUE_TEXTE;
    octets.set(texte, 1);
    return octets;
  }
  const nombre = typeof valeur === 'boolean' ? Number(valeur) : valeur;
  if (typeof nombre !== 'number' || Number.isNaN(nombre)) {
    throw new Error(`une valeur à annoncer est un nombre ou un texte, pas ${valeur}`);
  }
  // Comme round() en Python : un demi va au nombre pair.
  const entier = Math.abs(nombre % 1) === 0.5 ? 2 * Math.round(nombre / 2) : Math.round(nombre);
  if (entier < -32768 || entier > 32767) {
    throw new Error(`${valeur} ne peut pas être annoncé : de -32768 à 32767.`);
  }
  return Uint8Array.of(entier & 0xff, (entier >> 8) & 0xff);
}
function trameDe(nom, valeur) {
  if (typeof nom !== 'string' || nom === '') {
    throw new Error('radio.annoncerValeur : donner un nom, puis une valeur');
  }
  const lettres = new TextEncoder().encode(nom);
  const octets = octetsDeValeur(valeur);
  if (ENTETES + lettres.length + octets.length > DONNEES_MAX) {
    const texte = typeof valeur === 'string';
    const place = DONNEES_MAX - ENTETES - (texte ? 1 : octets.length);
    const pris = lettres.length + (texte ? octets.length - 1 : 0);
    const quoi = texte ? 'le nom et le texte font' : 'le nom fait';
    throw new Error(
      `Trop long : ${quoi} ${pris} octets, ${place} au plus. Une lettre accentuée en prend 2.`,
    );
  }
  const nomme = [lettres.length + 1, 0x09, ...lettres];
  return Uint8Array.of(...nomme, octets.length + 1, DONNEE, ...octets);
}

function nomSeul(nom) {
  const lettres = new TextEncoder().encode(nom);
  return Uint8Array.of(lettres.length + 1, 0x09, ...lettres);
}

const texteDe = (octets) => {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(octets);
  } catch {
    return null;
  }
};
function valeurDans(octets) {
  if (!octets) return null;
  if (octets.length === 1) return (octets[0] << 24) >> 24;
  if (octets.length === 2) return ((octets[0] | (octets[1] << 8)) << 16) >> 16;
  if (octets.length < 3 || octets[0] !== MARQUE_TEXTE) return null;
  let fin = octets.length;
  while (fin > 1 && octets[fin - 1] === 0) fin -= 1;
  return texteDe(octets.subarray(1, fin));
}
// { nom, valeur } de toute annonce : nom vaut null sans nom, et valeur vaut null quand value() de
// steami.Radio donne None.
function lireTrame(trame) {
  let nom = null;
  let donnee = null;
  for (let i = 0; i + 1 < trame.length && trame[i] > 0; i += 1 + trame[i]) {
    const contenu = trame.subarray(i + 2, i + 1 + trame[i]);
    if (TYPES_NOM.includes(trame[i + 1])) nom = texteDe(contenu);
    else if (trame[i + 1] === DONNEE) donnee ??= contenu;
  }
  return { nom, valeur: valeurDans(donnee) };
}

const MELANGE =
  'annoncerValeur() et ecouterValeurs() ne vont pas avec annoncer() et scanner() : arrêter les uns (arreterAnnonce(), arreterScan()) avant les autres.';
// Un appareil muet plus longtemps est entendu comme un nouveau.
const SILENCE_MS = 3000;

// Les versions de l'interface, et celle qui a apporté un contrôle arrivé après les premiers.
const VERSIONS = [1, 2, 3];
const VERSION_DE = { touche: 3, leds: 3 };
// Dans l'ordre où l'éditeur les cite.
const TYPES = [
  ...['champ', 'nombre', 'curseur', 'bouton', 'touche', 'choix', 'valeur', 'cadran', 'leds'],
  ...['journal', 'ligne', 'groupe'],
];
// La valeur d'un contrôle qui n'en dit pas ; ceux de BORNES sont à leur minimum.
const VALEURS = { champ: '', choix: '', groupe: false };
const BORNES = ['nombre', 'curseur', 'cadran'];
const LEDS_MAX = { bande: 300, anneau: 24 }; // selon la forme
const OCTETS_LEDS_MAX = 3 * LEDS_MAX.bande;

const LIBELLE_MAX = 80;

const absent = (valeur) => valeur === undefined || valeur === null;

function verifierType(type, version) {
  const voulue = Object.hasOwn(VERSION_DE, type) ? VERSION_DE[type] : 1;
  if (version < voulue) {
    throw new Error(
      `le contrôle « ${type} » demande l’interface ${voulue} : écrire interface: ${voulue}`,
    );
  }
  if (TYPES.includes(type)) return;
  throw new Error(`type inconnu, ${montrer(type)} : ${TYPES.join(', ')} sont possibles`);
}

// L'éditeur montre un contrôle d'après son id : seule une ligne peut s'en passer.
function verifierId({ type, id }) {
  if (absent(id)) throw new Error(`${type} : « id » manque`);
  if (typeof id === 'string' && /^[a-z][\w-]{0,39}$/i.test(id)) return;
  throw new Error(`id ${montrer(id)} : des lettres sans accent et des chiffres`);
}

function verifierNom({ id, nom }) {
  if (absent(nom) || (typeof nom === 'string' && nom.trim() === '')) {
    throw new Error(`« ${id} », nom manque`);
  }
  if (typeof nom !== 'string') {
    throw new Error(`« ${id} », nom : un texte est attendu, pas ${montrer(nom)}`);
  }
  if (nom.length > LIBELLE_MAX) {
    throw new Error(`« ${id} », nom : ${nom.length} caractères, ${LIBELLE_MAX} au plus`);
  }
}

// Ce que l'éditeur refuse d'un contrôle « leds », avec ses phrases, et ce qu'il en montre.
function verifierLeds({ id, nom, forme, nombre, valeur, luminosite }) {
  const montree = absent(forme) ? 'bande' : forme;
  if (typeof montree !== 'string' || !Object.hasOwn(LEDS_MAX, montree)) {
    const formes = Object.keys(LEDS_MAX).join(', ');
    throw new Error(`« ${id} », forme inconnue, ${montrer(forme)} : ${formes} sont possibles`);
  }
  const max = LEDS_MAX[montree];
  if (!Number.isInteger(nombre) || nombre < 1 || nombre > max) {
    throw new Error(
      `« ${id} », nombre : un entier de 1 à ${max} est attendu, pas ${montrer(nombre)}`,
    );
  }
  const force = absent(luminosite) ? 1 : luminosite;
  if (!Number.isFinite(force)) {
    throw new Error(`« ${id} », luminosite : un nombre est attendu, pas ${montrer(force)}`);
  }
  verifierNom({ id, nom });
  return {
    ...{ forme: montree, luminosite: Math.min(1, Math.max(0, force)) },
    valeur: octetsDe(valeur ?? new Uint8Array(0), `« ${id} », valeur`, OCTETS_LEDS_MAX),
  };
}

// Ce que l'éditeur refuse d'un contrôle de BORNES, avec ses phrases (controle.mjs), et la valeur
// qu'il montre : ramenée entre min et max.
function verifierNombre({ type, id, min, max, valeur, pas, vitesse, repos }) {
  const nombre = (n, champ) => {
    if (Number.isFinite(n)) return n;
    throw new Error(`« ${id} », ${champ} : un nombre est attendu, pas ${montrer(n)}`);
  };
  const positif = (n, champ) => {
    if (absent(n) || nombre(n, champ) > 0) return;
    throw new Error(`« ${id} », ${champ} : un nombre positif est attendu`);
  };
  if (nombre(min, 'min') >= nombre(max, 'max')) {
    throw new Error(`« ${id} » : min doit être plus petit que max`);
  }
  const montree = absent(valeur) ? min : nombre(valeur, 'valeur');
  if (type !== 'cadran') positif(pas, 'pas');
  else {
    positif(vitesse, 'vitesse');
    if (!absent(repos) && typeof repos !== 'boolean') {
      throw new Error(`« ${id} », repos : true ou false est attendu, pas ${montrer(repos)}`);
    }
  }
  return Math.min(max, Math.max(min, montree));
}

const BRANCHEMENTS = ['radio', 'jacdac'];
const NOM_MAX = 40;

// L'en-tête d'une extension entière.
function verifierEntete({ interface: version, nom, utile }) {
  if (!VERSIONS.includes(version)) {
    const lues = new Intl.ListFormat('fr').format(VERSIONS.map(String)); // 1, 2 et 3
    throw new Error(
      `interface ${version} demandée par l’extension, l’éditeur lit les interfaces ${lues}`,
    );
  }
  if (absent(nom) || (typeof nom === 'string' && nom.trim() === '')) throw new Error('nom manque');
  if (typeof nom !== 'string') {
    throw new Error(`nom : un texte est attendu, pas ${montrer(nom)}`);
  }
  if (nom.length > NOM_MAX) {
    throw new Error(`nom : ${nom.length} caractères, ${NOM_MAX} au plus`);
  }
  const parObjet = utile?.parObjet;
  if (!absent(parObjet) && parObjet !== true) {
    throw new Error(`utile.parObjet : true est attendu, pas ${montrer(parObjet)}`);
  }
}

// Ceux que l'extension reçoit, comme dans l'éditeur.
function branchementsDe({ interface: version, branchements }) {
  if (version === 1) return ['radio'];
  if (absent(branchements)) {
    if (version === undefined) return ['radio'];
    throw new Error("branchements manque : ['radio']");
  }
  if (!Array.isArray(branchements)) throw new Error('branchements : une liste est attendue');
  for (const nom of branchements) {
    if (typeof nom !== 'string') {
      throw new Error(`branchements : un texte est attendu, pas ${montrer(nom)}`);
    }
    if (BRANCHEMENTS.includes(nom)) continue;
    throw new Error(`branchement inconnu, « ${nom} » : ${BRANCHEMENTS.join(', ')} sont possibles`);
  }
  return branchements;
}

// options : une extension entière, dont l'en-tête est alors vérifié ; ou seulement
// { branchements, nom }, et sans branchements la radio seule, dans la dernière version de
// l'interface. adresseCarte : celle de la carte de l'onglet. air : creerAir(), pour plusieurs
// appareils.
export function creerFausseApi(options = {}) {
  const {
    nom: nomExtension = 'Extension',
    interface: version = VERSIONS.at(-1),
    adresse = nouvelleAdresse(),
    adresseCarte = nouvelleAdresse(),
    air = creerAir(),
  } = options;
  if (options.demarrer) verifierEntete(options);
  const demandes = branchementsDe(options);
  const jacdac = demandes.includes('jacdac') ? creerFausseJacdac({ nom: nomExtension }) : null;
  let controles = new Map(); // id -> ce que le panneau montre
  let valeurs = new Map(); // id -> ce que donne panneau.lire()
  const annonces = [];
  const suivis = new Map();
  const cartes = new Map(); // adresse -> une carte de poserCarte()
  let emission = null;
  let surAnnonce = null;
  // annoncerValeur() et ecouterValeurs(). L'éditeur les fait à tour de rôle ; ici, en même temps.
  let trame = null;
  let surValeur = null;
  const entendus = new Map(); // adresse -> { dit, t } de sa dernière annonce

  const poste = {
    entendre(annonce) {
      surAnnonce?.(annonce);
      if (surValeur) entendreValeur(annonce);
    },
  };
  function entendreValeur({ adresse: de, donnees, rssi }) {
    const { nom, valeur } = lireTrame(donnees);
    if (nom === null) return;
    const dit = JSON.stringify([nom, valeur, rssi]);
    const avant = entendus.get(de);
    const t = Date.now();
    entendus.set(de, { dit, t });
    if (avant?.dit === dit && t - avant.t <= SILENCE_MS) return;
    surValeur({ nom, valeur, rssi, deLaCarte: de === adresseCarte });
  }
  air.ajouter(poste);

  function controle(id) {
    const c = controles.get(id);
    if (!c) throw new Error(`aucun contrôle « ${id} » dans le panneau`);
    return c;
  }
  // Ce qu'un contrôle montre, une fois vérifié.
  function verifier(c) {
    if (BORNES.includes(c.type)) c.valeur = verifierNombre(c);
    else if (c.type === 'leds') Object.assign(c, verifierLeds(c));
    else if (c.type === 'touche') verifierNom(c);
  }
  function inscrire(liste, controles, valeurs) {
    for (const { contenu, options, ...champs } of liste) {
      verifierType(champs.type, version);
      if (Object.hasOwn(VERSION_DE, champs.type)) verifierId(champs);
      if (champs.id !== undefined) {
        if (controles.has(champs.id)) {
          throw new Error(`deux contrôles ont l’id « ${champs.id} »`);
        }
        const c = { valeur: VALEURS[champs.type], erreur: null, visible: true, ...champs };
        if (champs.type === 'cadran') c.repos ??= false;
        if (champs.type === 'groupe') c.valeur = champs.ouvert ?? false;
        if (champs.type === 'journal') c.messages = [];
        if (champs.type === 'choix') choisir(c);
        if (champs.type === 'touche') c.valeur = false; // c'est l'élève qui appuie
        const donnee = BORNES.includes(champs.type) ? (champs.valeur ?? champs.min) : c.valeur;
        verifier(c);
        controles.set(champs.id, c);
        valeurs.set(champs.id, donnee ?? c.valeur);
      }
      inscrire(contenu ?? options ?? [], controles, valeurs);
    }
  }
  // Une touche tenue le reste dans le panneau qui vient. Si elle n'y est plus, son action reçoit le
  // relâchement maintenant : personne d'autre ne l'entendrait.
  function garderTenues(suivants, lues) {
    for (const [id, c] of controles) {
      if (c.type !== 'touche' || !c.valeur) continue;
      const suivant = suivants.get(id);
      if (suivant?.type === 'touche') {
        suivant.valeur = true;
        lues.set(id, true);
      } else {
        regler(id, false);
        c.action?.(false);
      }
    }
  }
  function regler(id, valeur) {
    controle(id).valeur = valeur;
    valeurs.set(id, valeur);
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
    trame = null;
  }
  function emettre(octets, intervalle) {
    taire();
    annonces.push(octets);
    const annonce = { adresse, donnees: octets, rssi: -75, reponse: false, connectable: false };
    const envoyer = () => air.diffuser(poste, annonce);
    emission = setInterval(envoyer, Math.max(20, intervalle));
    emission.unref();
    envoyer();
  }
  // Les valeurs ou les octets, pas les deux.
  function verifierSansValeurs() {
    if (trame || surValeur) throw new Error(MELANGE);
  }
  function verifierSansOctets() {
    if ((emission && !trame) || surAnnonce) throw new Error(MELANGE);
  }

  const api = {
    radio: {
      adresse,
      nom: `STeaMi-${adresse.replaceAll(':', '').slice(-4).toUpperCase()}`,
      adresseCarte,
      async annoncer(donnees, { intervalle = 100, reponse } = {}) {
        verifierSansValeurs();
        const octets = octetsDe(donnees, 'donnees');
        if (reponse) octetsDe(reponse, 'reponse');
        if (surAnnonce)
          throw new Error('La radio écoute : appeler arreterScan() avant annoncer().');
        emettre(octets, intervalle);
      },
      annoncerValeur(nom, valeur) {
        verifierSansOctets();
        const nouvelle = trameDe(nom, valeur);
        if (nouvelle.join() === trame?.join()) return;
        emettre(nouvelle, 100);
        trame = nouvelle;
      },
      async arreterAnnonce() {
        taire();
      },
      async scanner(fn) {
        verifierSansValeurs();
        if (emission)
          throw new Error('La radio annonce : appeler arreterAnnonce() avant scanner().');
        surAnnonce = fn;
      },
      ecouterValeurs(fn) {
        if (typeof fn !== 'function') {
          throw new TypeError('radio.ecouterValeurs : une fonction est attendue');
        }
        verifierSansOctets();
        entendus.clear();
        surValeur = fn;
      },
      async arreterScan() {
        surAnnonce = null;
        surValeur = null;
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
        const [suivants, lues] = [new Map(), new Map()];
        inscrire(liste, suivants, lues);
        garderTenues(suivants, lues);
        controles = suivants;
        valeurs = lues;
      },
      changer(id, champs) {
        const c = controle(id);
        if (c.type === 'touche' && champs.valeur !== undefined) {
          throw new Error(`« ${id} », valeur : elle ne se change pas, c’est l’élève qui appuie`);
        }
        const change = { ...c, ...champs, type: c.type, id: c.id };
        if (c.type === 'touche') change.valeur = c.valeur;
        verifier(change);
        Object.assign(c, change);
        if (c.type === 'choix') choisir(c);
        if (!BORNES.includes(c.type) && c.type !== 'leds') valeurs.set(id, c.valeur);
        else if (champs.valeur !== undefined) valeurs.set(id, champs.valeur);
      },
      lire(id) {
        controle(id);
        return valeurs.get(id);
      },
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
      // Les mêmes, lues : [{ nom, valeur }].
      get valeurs() {
        return annonces.map(lireTrame);
      },
      controle,
      // L'élève écrit, déplace ou appuie. Pour un champ avec un bouton, il l'envoie : le texte
      // reste, avec l'erreur, quand l'action renvoie une phrase. Une touche : true, puis false.
      async agir(id, valeur) {
        const c = controle(id);
        const touche = c.type === 'touche';
        if (touche && typeof valeur !== 'boolean') {
          throw new Error(`le contrôle « ${id} » attend true ou false, pas ${montrer(valeur)}`);
        }
        // Une touche qui vient d'être cachée se relâche quand même.
        if (!c.visible && !(touche && valeur === false)) {
          throw new Error(`le contrôle « ${id} » est caché`);
        }
        if (c.type === 'leds') {
          throw new Error(`le contrôle « ${id} » ne se règle pas : il ne fait que montrer`);
        }
        if (touche && valeur === c.valeur) return; // déjà dit
        if (c.type !== 'bouton') regler(id, valeur);
        c.erreur = (await c.action?.(valeur)) ?? null;
        if (c.type === 'champ' && c.bouton && c.erreur === null) regler(id, '');
      },
      // Le programme affiché appelle nom(valeur). undefined : il ne l'appelle pas. null : seule
      // l'exécution peut dire avec quelle valeur.
      donnerAppel: (nom, valeur) => suivis.get(nom)?.(valeur),
      // Une autre carte annonce ces octets, une fois.
      entendre: (
        donnees,
        { adresse: de = adresseCarte, rssi = -75, reponse = false, connectable = false } = {},
      ) => poste.entendre({ adresse: de, donnees, rssi, reponse, connectable }),
      // La carte de l'onglet annonce ce nom et cette valeur, comme radio.advertise(nom, valeur).
      // valeur null : le nom seul. adresse, facultatif : celle d'une autre carte.
      entendreValeur: (nom, valeur, { adresse: de = adresseCarte, rssi = -75 } = {}) => {
        const donnees = valeur === null ? nomSeul(nom) : trameDe(nom, valeur);
        poste.entendre({ adresse: de, donnees, rssi, reponse: false, connectable: false });
      },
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
  if (!demandes.includes('radio')) delete api.radio;
  if (jacdac) {
    api.jacdac = jacdac.api;
    // modules, evenements, ecrire, lire, commander, brancher. Pas une simple copie : modules se lit
    // à chaque fois.
    Object.defineProperties(api.essai, Object.getOwnPropertyDescriptors(jacdac.essai));
  }
  return api;
}
