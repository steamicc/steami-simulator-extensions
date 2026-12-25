// SPDX-License-Identifier: GPL-3.0-or-later
//
// Les modules Jacdac de la fausse api : ce que donne le branchement « jacdac », et de quoi jouer le
// programme et l'élève (fausse-api.mjs dit comment s'en servir).
//
// La première moitié (les formats, les noms, la description d'un module) reprend harnais.jacdac.js
// de l'éditeur, https://github.com/steamicc/micropython-steami-editor, pour avoir ses phrases : à
// changer avec lui. servicesJacdac.json est sa table des services, tirée de la norme Jacdac
// (https://github.com/microsoft/jacdac, licence MIT : LICENSE-jacdac).
//
// Ce qui n'est pas simulé : les groupes de 50 ms (ici, chaque écriture arrive seule, aussitôt), les
// changer() d'une même fonction qui partent ensemble (ici, chacun est lu aussitôt), une écriture du
// programme qui croise un changement de l'extension, « Relancer », et la limite de 100 messages par
// seconde.
import { readFileSync } from 'node:fs';

const LIMITES = { appareils: 16, services: 8, registres: 40, octets: 236, numero: 0xfff, nom: 40 };

// nom -> [classe, [[genre, nom, numéro, format, facultatif, première valeur ?], ...]]
let table = null;
function lireTable() {
  table ??= new Map(
    Object.entries(
      JSON.parse(readFileSync(new URL('servicesJacdac.json', import.meta.url), 'utf8')).services,
    ),
  );
  return table;
}

export const montrer = (valeur) => {
  if (typeof valeur === 'object' && valeur !== null) return 'un objet';
  const texte = typeof valeur === 'string' ? `« ${valeur} »` : String(valeur);
  return texte.length > 40 ? `${texte.slice(0, 40)}…` : texte;
};

// --- Les formats ---------------------------------------------------------------------
//
// Un format est une suite de parties, 'u8 u16'. Une partie : { taille, ecrire(valeur, quoi),
// lire(octets) }. taille : en octets, null quand elle dépend de la valeur. lire() reçoit taille
// octets, ou tout ce qui reste pour une partie sans taille, et dit alors ce qu'elle a pris :
// { valeur, pris }.

const octetsDe = (texte) => new TextEncoder().encode(texte);
const texteDe = (octets) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(octets);
const jusquAuZero = (octets) => {
  const fin = octets.indexOf(0);
  return fin < 0 ? octets : octets.subarray(0, fin);
};

function verifierNombre(valeur, quoi) {
  if (typeof valeur !== 'number' || !Number.isFinite(valeur)) {
    throw new TypeError(`${quoi} : un nombre est attendu, pas ${montrer(valeur)}`);
  }
}
function verifierTexte(valeur, quoi) {
  if (typeof valeur !== 'string') {
    throw new TypeError(`${quoi} : un texte est attendu, pas ${montrer(valeur)}`);
  }
  return octetsDe(valeur);
}
function verifierOctets(valeur, quoi) {
  if (!(valeur instanceof Uint8Array)) {
    throw new TypeError(`${quoi} : un Uint8Array est attendu, pas ${montrer(valeur)}`);
  }
  return Uint8Array.from(valeur);
}

// u8, i16.16... : un entier de tant de bits, divisé par 2 ** virgule. u0.16 va jusqu'à 1 compris, et
// i1.15 accepte 1 aussi, écrit à son maximum.
function partieNombre(signe, entiers, virgule) {
  const bits = entiers + virgule;
  const echelle = !signe && entiers === 0 ? 2 ** bits - 1 : 2 ** virgule;
  const min = signe ? -(2 ** (bits - 1)) : 0;
  const fin = signe ? 2 ** (bits - 1) : 2 ** bits; // le premier trop grand
  const fraction = signe ? entiers === 1 : entiers === 0;
  const plusGrand = 2n ** BigInt(signe ? bits - 1 : bits) - 1n;
  // Pour une phrase : un nombre accepté. 64 bits en contiennent plus que JavaScript.
  function montrerMax() {
    if (fraction) return 1;
    const max = (fin - Math.max(1, fin / 2 ** 53)) / echelle;
    return max < 2 ** 30 ? Math.floor(max * 1e4) / 1e4 : max;
  }
  return {
    taille: bits / 8,
    ecrire(valeur, quoi) {
      verifierNombre(valeur, quoi);
      const n = Math.round(valeur * echelle);
      const plein = fraction && n >= fin && valeur <= 1;
      if (n < min || (n >= fin && !plein)) {
        throw new RangeError(
          `${quoi} : ${valeur} est hors du format, de ${min / echelle} à ${montrerMax()}`,
        );
      }
      const octets = new Uint8Array(bits / 8);
      let reste = BigInt.asUintN(bits, plein ? plusGrand : BigInt(n));
      for (let i = 0; i < octets.length; i++) {
        octets[i] = Number(reste & 0xffn);
        reste >>= 8n;
      }
      return octets;
    },
    lire(octets) {
      const n = octets.reduceRight((somme, octet) => (somme << 8n) | BigInt(octet), 0n);
      return Number(signe ? BigInt.asIntN(bits, n) : n) / echelle;
    },
  };
}

const flottant = (taille) => ({
  taille,
  ecrire(valeur, quoi) {
    verifierNombre(valeur, quoi);
    const vue = new DataView(new ArrayBuffer(taille));
    if (taille === 4) vue.setFloat32(0, valeur, true);
    else vue.setFloat64(0, valeur, true);
    if (taille === 4 && !Number.isFinite(vue.getFloat32(0, true))) {
      throw new RangeError(`${quoi} : ${valeur} est hors du format`);
    }
    return new Uint8Array(vue.buffer);
  },
  lire(octets) {
    const vue = new DataView(Uint8Array.from(octets).buffer);
    return taille === 4 ? vue.getFloat32(0, true) : vue.getFloat64(0, true);
  },
});

const PARTIES = {
  bool: {
    taille: 1,
    ecrire: (valeur, quoi) => Uint8Array.of(Number(vraiOuFaux(valeur, quoi))),
    lire: (octets) => octets[0] !== 0,
  },
  f32: flottant(4),
  f64: flottant(8),
  // Tout le reste : à la fin seulement.
  s: {
    taille: null,
    ecrire: verifierTexte,
    lire: (octets) => ({ valeur: texteDe(octets), pris: octets.length }),
  },
  b: {
    taille: null,
    ecrire: verifierOctets,
    lire: (octets) => ({ valeur: Uint8Array.from(octets), pris: octets.length }),
  },
  // Un texte fini par un zéro.
  z: {
    taille: null,
    ecrire(valeur, quoi) {
      const octets = verifierTexte(valeur, quoi);
      if (octets.includes(0)) throw new RangeError(`${quoi} : un texte sans « \\0 » est attendu`);
      return Uint8Array.of(...octets, 0);
    },
    lire(octets) {
      const texte = jusquAuZero(octets);
      return { valeur: texteDe(texte), pris: texte.length + 1 };
    },
  },
};
const texteFixe = (taille) => ({
  taille,
  ecrire(valeur, quoi) {
    const lettres = verifierTexte(valeur, quoi);
    if (lettres.length > taille) {
      throw new RangeError(`${quoi} : ${lettres.length} octets, ${taille} au plus`);
    }
    const octets = new Uint8Array(taille);
    octets.set(lettres);
    return octets;
  },
  lire: (octets) => texteDe(jusquAuZero(octets)),
});
const octetsFixes = (taille) => ({
  taille,
  ecrire(valeur, quoi) {
    const octets = verifierOctets(valeur, quoi);
    if (octets.length !== taille) {
      throw new RangeError(`${quoi} : ${taille} octets attendus, pas ${octets.length}`);
    }
    return octets;
  },
  lire: (octets) => Uint8Array.from(octets),
});

// null pour une partie qui n'existe pas.
function partieDe(mot) {
  if (Object.hasOwn(PARTIES, mot)) return PARTIES[mot];
  const [, genre, taille] = /^([sb])\[([1-9]\d{0,3})\]$/.exec(mot) ?? [];
  if (genre) return (genre === 's' ? texteFixe : octetsFixes)(Number(taille));
  const [, signe, entiers, virgule = '0'] = /^([ui])(\d{1,2})(?:\.(\d{1,2}))?$/.exec(mot) ?? [];
  if (!signe || ![8, 16, 32, 64].includes(Number(entiers) + Number(virgule))) return null;
  return partieNombre(signe === 'i', Number(entiers), Number(virgule));
}

// { depart, texte, ecrire(valeur, quoi), lire(octets) }, ou null. depart : ses octets sans valeur,
// des zéros. texte : il en contient un. Une partie : une valeur ; plusieurs : la liste de leurs
// valeurs ; aucune : undefined ; avec r:, qui répète, les octets eux-mêmes.
export function formatDe(format) {
  if (typeof format !== 'string') return null;
  const mots = format === '' ? [] : format.split(' ');
  const repete = mots.includes('r:');
  const parties = mots.filter((mot) => mot !== 'r:').map(partieDe);
  if (parties.includes(null)) return null;
  if (repete) return { depart: new Uint8Array(0), texte: false, ...enOctets };
  const sansFin = [PARTIES.s, PARTIES.b];
  if (parties.slice(0, -1).some((partie) => sansFin.includes(partie))) return null;
  const taille = parties.reduce((somme, partie) => somme + (partie.taille ?? 0), 0);
  return {
    depart: new Uint8Array(taille),
    texte: mots.some((mot) => /^[sz]/.test(mot)),
    ecrire(valeur, quoi) {
      if (parties.length === 0) {
        if (valeur === undefined) return new Uint8Array(0);
        throw new TypeError(`${quoi} : aucune valeur n’est attendue`);
      }
      const valeurs = parties.length === 1 ? [valeur] : valeur;
      if (!Array.isArray(valeurs) || valeurs.length !== parties.length) {
        throw new TypeError(
          `${quoi} : ${parties.length} valeurs sont attendues, pour « ${format} »`,
        );
      }
      return Uint8Array.of(...parties.flatMap((p, i) => [...p.ecrire(valeurs[i], quoi)]));
    },
    // Trop court, complété par des zéros ; trop long, coupé.
    lire(octets) {
      let debut = 0;
      const valeurs = parties.map((partie) => {
        if (partie.taille === null) {
          const { valeur, pris } = partie.lire(octets.subarray(debut));
          debut += pris;
          return valeur;
        }
        const siens = new Uint8Array(partie.taille);
        siens.set(octets.subarray(debut, debut + partie.taille));
        debut += partie.taille;
        return partie.lire(siens);
      });
      return parties.length > 1 ? valeurs : valeurs[0];
    },
  };
}
const enOctets = { ecrire: verifierOctets, lire: (octets) => Uint8Array.from(octets) };

// --- Les noms ------------------------------------------------------------------------

// Les lettres à ajouter, enlever ou changer pour aller de l'un à l'autre.
function ecart(un, autre) {
  let ligne = Array.from({ length: autre.length + 1 }, (_, i) => i);
  for (let i = 0; i < un.length; i++) {
    const suite = [i + 1];
    for (let j = 0; j < autre.length; j++) {
      suite.push(Math.min(ligne[j + 1] + 1, suite[j] + 1, ligne[j] + (un[i] === autre[j] ? 0 : 1)));
    }
    ligne = suite;
  }
  return ligne.at(-1);
}
const NOMS_MONTRES = 12;
// Ce qu'il faut écrire à la place d'un nom.
function conseil(nom, noms) {
  const reduit = (texte) => texte.toLowerCase().replace(/[^a-z\d]/g, '');
  const voulu = reduit(String(nom).slice(0, 40));
  const proches = noms.filter((n) => ecart(voulu, reduit(n)) <= (voulu.length > 3 ? 1 : 0));
  if (proches.length > 0) return `${proches.join(', ')} ?`;
  const reste = noms.length > 2 * NOMS_MONTRES ? noms.slice(0, NOMS_MONTRES) : noms;
  if (reste.length === 0) return 'il n’y en a pas';
  return reste.length < noms.length ? `${reste.join(', ')}…` : reste.join(', ');
}
// genre: 'service inconnu'...
function trouver(table, nom, genre) {
  const trouve = typeof nom === 'string' ? table.get(nom) : undefined;
  if (trouve) return trouve;
  throw new Error(`${genre}, ${montrer(nom)} : ${conseil(nom, [...table.keys()])}`);
}

// --- La description d'un module ------------------------------------------------------

const QUOI = 'jacdac.brancher';

function objet(valeur, quoi) {
  if (typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur)) return valeur;
  throw new TypeError(`${quoi} : un objet est attendu, pas ${montrer(valeur)}`);
}
function vraiOuFaux(valeur, quoi) {
  if (typeof valeur === 'boolean') return valeur;
  throw new TypeError(`${quoi} : true ou false est attendu, pas ${montrer(valeur)}`);
}
function entier(valeur, quoi, min, max) {
  if (Number.isInteger(valeur) && valeur >= min && valeur <= max) return valeur;
  throw new TypeError(`${quoi} : un entier de ${min} à ${max} est attendu, pas ${montrer(valeur)}`);
}

function ecrire({ format }, valeur, quoi) {
  const octets = format.ecrire(valeur, quoi);
  if (octets.length > LIMITES.octets) {
    throw new RangeError(`${quoi} : ${octets.length} octets, ${LIMITES.octets} au plus`);
  }
  return octets;
}

// { nom, classe, registres, commandes, evenements } : des Map nom -> { numero, format }, et pour un
// registre octets, null quand le module ne l'a pas, et ecriture.
function deLaTable({ service, valeurs = {} }) {
  const [classe, lignes] = trouver(lireTable(), service, 'service inconnu');
  const lu = {
    ...{ nom: service, classe },
    ...{ registres: new Map(), commandes: new Map(), evenements: new Map() },
  };
  for (const [genre, nom, numero, format, facultatif, depart] of lignes) {
    const paquet = { numero, format: formatDe(format) };
    if (genre === 'command') lu.commandes.set(nom, paquet);
    else if (genre === 'event') lu.evenements.set(nom, paquet);
    else {
      paquet.ecriture = genre === 'rw';
      if (facultatif || paquet.format.texte) paquet.octets = null;
      else if (depart === undefined) paquet.octets = paquet.format.depart;
      else paquet.octets = ecrire(paquet, depart, nom);
      lu.registres.set(nom, paquet);
    }
  }
  for (const [nom, valeur] of Object.entries(objet(valeurs, `${QUOI}, valeurs`))) {
    const registre = trouver(lu.registres, nom, 'registre inconnu');
    registre.octets = ecrire(registre, valeur, nom);
  }
  return lu;
}

// Ceux d'un service décrit par l'auteur : descriptions, { nom: { numero, format } }, est son champ
// de ce nom. noms : pour en dire plusieurs. formatVide : le format quand il n'en dit pas, undefined
// quand il le doit.
function deLAuteur(descriptions, champ, { noms, max, formatVide }) {
  const lus = Object.entries(objet(descriptions, `${QUOI}, ${champ}`));
  if (lus.length > LIMITES.registres) {
    throw new RangeError(`${QUOI} : ${lus.length} ${noms}, ${LIMITES.registres} au plus`);
  }
  const numeros = new Set();
  return lus.map(([nom, description]) => {
    const { numero, format = formatVide, ...reste } = objet(description, nom);
    entier(numero, `${nom}, numero`, 0, max);
    if (numeros.has(numero)) throw new Error(`deux ${noms} ont le numéro ${numero}`);
    numeros.add(numero);
    const lu = format === '' && formatVide === undefined ? null : formatDe(format);
    if (!lu) {
      throw new Error(
        `${nom}, format inconnu, ${montrer(format)} : comme u8, i32, u0.16, i16.16, f32, bool, s, z, b, b[4] ou « u8 u16 »`,
      );
    }
    if (lu.depart.length > LIMITES.octets) {
      throw new RangeError(`${nom} : ${lu.depart.length} octets, ${LIMITES.octets} au plus`);
    }
    return [nom, { numero, format: lu }, reste];
  });
}
function serviceDeLAuteur({ classe, registres, commandes = {}, evenements = {} }) {
  const siens = deLAuteur(registres, 'registres', {
    ...{ noms: 'registres', max: LIMITES.numero, formatVide: undefined },
  }).map(([nom, lu, { valeur, ecriture = false }]) => {
    const octets = valeur === undefined ? lu.format.depart : ecrire(lu, valeur, nom);
    return [nom, { ...lu, octets, ecriture: vraiOuFaux(ecriture, `${nom}, ecriture`) }];
  });
  const options = { noms: 'commandes', max: LIMITES.numero, formatVide: '' };
  return {
    nom: null,
    classe: entier(classe, `${QUOI}, classe`, 1, 0xffffffff),
    registres: new Map(siens),
    commandes: new Map(deLAuteur(commandes, 'commandes', options)),
    evenements: new Map(
      deLAuteur(evenements, 'evenements', { ...options, noms: 'évènements', max: 255 }),
    ),
  };
}

function lireService(element) {
  if (typeof element === 'string') return deLaTable({ service: element });
  const service = objet(element, `${QUOI}, services`);
  return service.classe === undefined ? deLaTable(service) : serviceDeLAuteur(service);
}

// { nom, produit, appareils, services }, vérifiée. nomExtension : quand elle n'a pas de nom.
function lireDescription(description, nomExtension) {
  const { nom = nomExtension, produit = null, appareils = 1, services } = objet(description, QUOI);
  if (typeof nom !== 'string' || nom.trim() === '') {
    throw new TypeError(`${QUOI}, nom : un texte est attendu, pas ${montrer(nom)}`);
  }
  if (nom.length > LIMITES.nom) {
    throw new RangeError(`${QUOI}, nom : ${nom.length} caractères, ${LIMITES.nom} au plus`);
  }
  if (produit !== null) entier(produit, `${QUOI}, produit`, 1, 0xffffffff);
  entier(appareils, `${QUOI}, appareils`, 1, LIMITES.appareils);
  if (!Array.isArray(services)) {
    throw new TypeError(`${QUOI}, services : une liste est attendue, pas ${montrer(services)}`);
  }
  if (services.length < 1 || services.length > LIMITES.services) {
    throw new RangeError(`${QUOI} : ${services.length} services, de 1 à ${LIMITES.services}`);
  }
  return { nom: nom.trim(), produit, appareils, services: Array.from(services, lireService) };
}

function fonction(fn, nom) {
  if (typeof fn !== 'function') throw new TypeError(`${nom} : une fonction est attendue`);
  return fn;
}

// --- Les modules -----------------------------------------------------------------------
//
// Comme dans l'éditeur, un registre a deux copies : celle de l'extension (octets), et celle de la
// carte (carte), que le programme lit et écrit. Ce que fait la carte arrive à l'extension par un
// message. rang : celui du dernier changement demandé par l'extension ; un message parti avant lui
// ne le cache pas.

// nom : celui de l'extension.
export function creerFausseJacdac({ nom: nomExtension }) {
  const modules = []; // dans l'ordre de brancher()
  const evenements = [];
  let appareilsPris = 0;
  let rang = 0;

  const messages = []; // des fonctions, dans l'ordre
  function livrer() {
    while (messages.length > 0) messages.shift()();
  }

  function registreDe({ registres }, nom) {
    const registre = trouver(registres, nom, 'registre inconnu');
    if (registre.octets !== null) return registre;
    throw new Error(
      `le registre « ${nom} » est facultatif : le donner dans « valeurs » de ${QUOI}()`,
    );
  }
  function registreEcrit(service, nom) {
    const registre = registreDe(service, nom);
    if (registre.ecriture) return registre;
    throw new Error(`le programme ne peut pas écrire le registre « ${nom} »`);
  }
  function accorder(registre, lus, rangLu) {
    if ((registre.rang ?? 0) <= rangLu) registre.octets = lus;
  }

  // Par l'élève ou par l'extension. Rebranché, un module a ses premières valeurs.
  function alimenter(etat, oui) {
    if (etat.branche === oui) return;
    etat.branche = oui;
    const registres = etat.services
      .flatMap((service) => [...service.registres.values()])
      .filter(({ octets }) => oui && octets !== null);
    for (const registre of registres) registre.carte = registre.depart;
    const rangLu = rang;
    messages.push(() => {
      for (const registre of registres) accorder(registre, registre.depart, rangLu);
      // Personne n'écoute encore : dit à la première fonction donnée.
      etat.manque = !oui && etat.surBranchement === null;
      etat.surBranchement?.(oui);
    });
  }
  // L'extension n'apprend ce qu'elle a demandé qu'à la fin du tour.
  function demander(etat, oui) {
    alimenter(etat, oui);
    queueMicrotask(livrer);
  }

  function creerService(etat, service, place) {
    return Object.freeze({
      changer(nom, valeur) {
        const registre = registreDe(service, nom);
        const octets = ecrire(registre, valeur, nom);
        if (octets.join() === registre.octets.join()) return;
        rang += 1;
        Object.assign(registre, { octets, rang, carte: octets });
      },
      lire(nom) {
        const { format, octets } = registreDe(service, nom);
        return format.lire(octets);
      },
      surEcriture(nom, fn) {
        registreEcrit(service, nom).surEcriture = fonction(fn, 'surEcriture');
      },
      surCommande(nom, fn) {
        const commande = trouver(service.commandes, nom, 'commande inconnue');
        commande.surCommande = fonction(fn, 'surCommande');
      },
      envoyer(nom, ...valeurs) {
        const evenement = trouver(service.evenements, nom, 'évènement inconnu');
        const octets = ecrire(evenement, valeurs.length > 1 ? valeurs : valeurs[0], nom);
        if (!etat.branche) return;
        evenements.push({ ...place, nom, valeur: evenement.format.lire(octets) });
      },
    });
  }

  function brancher(description) {
    const lue = lireDescription(description, nomExtension);
    if (appareilsPris + lue.appareils > LIMITES.appareils) {
      throw new RangeError(
        `${QUOI} : ${appareilsPris + lue.appareils} modules, ${LIMITES.appareils} au plus`,
      );
    }
    appareilsPris += lue.appareils;
    for (const { registres } of lue.services) {
      for (const registre of registres.values()) {
        Object.assign(registre, { depart: registre.octets, carte: registre.octets });
      }
    }
    const etat = { ...lue, branche: true, surBranchement: null, manque: false };
    const module = modules.push(etat) - 1;
    return Object.freeze({
      services: Object.freeze(
        lue.services.map((service, i) => creerService(etat, service, { module, service: i })),
      ),
      debrancher: () => demander(etat, false),
      rebrancher: () => demander(etat, true),
      surBranchement(fn) {
        etat.surBranchement = fonction(fn, 'surBranchement');
        if (!etat.manque) return;
        etat.manque = false;
        queueMicrotask(() => etat.surBranchement(false));
      },
    });
  }

  function moduleDe(numero) {
    if (modules[numero]) return modules[numero];
    throw new Error(`pas de module ${numero} : ${modules.length} en tout, à partir de 0`);
  }
  function serviceDe(module, numero) {
    const { nom, services } = moduleDe(module);
    if (services[numero]) return services[numero];
    throw new Error(
      `pas de service ${numero} dans « ${nom} » : ${services.length} en tout, à partir de 0`,
    );
  }

  return {
    api: Object.freeze({ brancher }),
    // Pour les essais. module et service : leur numéro, à partir de 0, dans l'ordre où l'extension
    // les donne.
    essai: {
      // [{ nom, produit, appareils, branche, services }], services : leurs noms, ou leur classe pour
      // ceux que l'extension décrit.
      get modules() {
        return modules.map(({ nom, produit, appareils, branche, services }) => ({
          ...{ nom, produit, appareils, branche },
          services: services.map((s) => s.nom ?? s.classe),
        }));
      },
      // [{ module, service, nom, valeur }] : ceux que l'extension a envoyés, le dernier à la fin.
      evenements,
      // Le programme écrit un registre. Débranché, le module n'en sait rien.
      ecrire(module, service, nom, valeur) {
        const registre = registreEcrit(serviceDe(module, service), nom);
        const octets = ecrire(registre, valeur, nom);
        livrer();
        if (!moduleDe(module).branche) return;
        registre.carte = octets;
        registre.octets = octets;
        registre.surEcriture?.(registre.format.lire(octets));
        livrer();
      },
      // Ce que le programme y lit ; null quand le module est débranché.
      lire(module, service, nom) {
        const { format, carte } = registreDe(serviceDe(module, service), nom);
        return moduleDe(module).branche ? format.lire(carte) : null;
      },
      // Le programme envoie une commande. valeur : une liste pour une suite, comme 'u16 u16'.
      commander(module, service, nom, valeur) {
        const commande = trouver(serviceDe(module, service).commandes, nom, 'commande inconnue');
        const octets = ecrire(commande, valeur, nom);
        livrer();
        if (!moduleDe(module).branche) return;
        commande.surCommande?.(commande.format.lire(octets));
        livrer();
      },
      // Le bouton « Débrancher » ou « Brancher » de l'élève.
      brancher(module, oui) {
        vraiOuFaux(oui, 'essai.brancher');
        livrer();
        alimenter(moduleDe(module), oui);
        livrer();
      },
    },
  };
}
