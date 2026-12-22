// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Carte radio » : une carte qui envoie et entend les messages de steami.Radio, pour un
// programme qui tourne dans un seul onglet. Tout est dans ce fichier : le format des messages,
// l'envoi et l'écoute, puis le panneau.

// --- Le format des messages -------------------------------------------------------------
// Comme radio_msg.py de micropython-steami-lib : un texte, ou un nom avec un entier, un décimal
// ou un texte, découpé en trames qui tiennent chacune dans une annonce Bluetooth. Une trame
// (données « fabricant » de l'annonce) :
//   [0] MARQUE  [1] groupe  [2..3] expéditeur, octet bas d'abord  [4] numéro du message
//   [5] (rang << 4) | total  [6] genre (GENRES)  [7..] un morceau du corps, MORCEAU octets au plus
// Le corps, en UTF-8 : le texte, ou le nom, un octet nul et la valeur écrite en texte.
export const GENRES = Object.freeze({ texte: 0, entier: 1, decimal: 2, texteNomme: 3 });
export const CORPS_MAX = 128;

const MARQUE = 0x03;
const ENTETE = 7;
const MORCEAU = 22;
const FABRICANT = 0xff; // type des données « fabricant » dans une annonce

const encodeur = new TextEncoder();

// Comme MicroPython écrit un décimal (printf('%g') du C) : 6 chiffres, sans zéros inutiles.
export function ecrireDecimal(nombre) {
  if (nombre === 0) return Object.is(nombre, -0) ? '-0' : '0';
  const [mantisse, puissance] = nombre.toExponential(5).split('e');
  const n = Number(puissance);
  const sansZeros = (texte) => (texte.includes('.') ? texte.replace(/\.?0+$/, '') : texte);
  if (n >= -4 && n < 6) return sansZeros(nombre.toFixed(5 - n));
  return `${sansZeros(mantisse)}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
}

// Le corps d'un message (octets). nom : null pour GENRES.texte. valeur : un texte, un nombre,
// ou un BigInt pour un grand entier.
export function corpsDe(genre, nom, valeur) {
  if (genre === GENRES.texte) return encodeur.encode(valeur);
  if (nom.includes('\0')) throw new RangeError('un nom sans octet nul est attendu');
  if (genre === GENRES.decimal && !Number.isFinite(valeur)) {
    throw new RangeError('un nombre fini est attendu');
  }
  return encodeur.encode(`${nom}\0${genre === GENRES.decimal ? ecrireDecimal(valeur) : valeur}`);
}

const decodeur = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function lireEntier(texte) {
  if (!/^\s*[+-]?\d+\s*$/.test(texte)) return null;
  const nombre = Number(texte);
  return Number.isSafeInteger(nombre) ? nombre : BigInt(texte.trim().replace(/^\+/, ''));
}

function lireDecimal(texte) {
  if (!/^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(texte)) return null;
  const nombre = Number(texte);
  return Number.isFinite(nombre) ? nombre : null;
}

// { nom, valeur } d'un corps, nom null pour GENRES.texte. Il vient d'une autre carte : null
// quand il est mal formé.
export function lireCorps(genre, corps) {
  try {
    if (genre === GENRES.texte) return { nom: null, valeur: decodeur.decode(corps) };
    const fin = corps.indexOf(0);
    if (fin < 0) return null;
    const nom = decodeur.decode(corps.subarray(0, fin));
    const texte = decodeur.decode(corps.subarray(fin + 1));
    if (genre === GENRES.texteNomme) return { nom, valeur: texte };
    const lire = { [GENRES.entier]: lireEntier, [GENRES.decimal]: lireDecimal }[genre];
    const valeur = lire?.(texte) ?? null;
    return valeur === null ? null : { nom, valeur };
  } catch {
    return null;
  }
}

// Les trames d'un message. corps : CORPS_MAX octets au plus.
export function encoder({ groupe, expediteur, numero, genre, corps }) {
  if (corps.length > CORPS_MAX)
    throw new RangeError(`${corps.length} octets, ${CORPS_MAX} au plus`);
  const total = Math.max(1, Math.ceil(corps.length / MORCEAU));
  return Array.from({ length: total }, (_, i) =>
    Uint8Array.of(
      ...[MARQUE, groupe, expediteur & 0xff, expediteur >> 8, numero, (i << 4) | total, genre],
      ...corps.subarray(i * MORCEAU, (i + 1) * MORCEAU),
    ),
  );
}

// Une trame en annonce, et l'inverse : null pour une autre annonce (celle d'un nom et d'une
// valeur, de steami.Radio.advertise(), n'a pas la marque).
export const annonceDe = (trame) => Uint8Array.of(trame.length + 1, FABRICANT, ...trame);
export function trameDans(annonce) {
  for (let i = 0; i + 1 < annonce.length && annonce[i] > 0; i += 1 + annonce[i]) {
    if (annonce[i + 1] !== FABRICANT) continue;
    const trame = annonce.subarray(i + 2, i + 1 + annonce[i]);
    return trame.length >= ENTETE && trame[0] === MARQUE ? trame : null;
  }
  return null;
}

// Remet les trames ensemble, quel que soit leur ordre. Un message se reconnaît à son expéditeur
// et à son numéro : il est donné une seule fois, et oublié après memoireMs s'il reste incomplet.
export function creerAssembleur(memoireMs = 10_000) {
  const ouverts = new Map(); // clé -> { debut, groupe, genre, morceaux, reste }
  const finis = new Map(); // clé -> quand il a été complet

  return {
    // { groupe, expediteur, numero, genre, corps } quand la trame, entendue à maintenant (ms),
    // complète un message, sinon null.
    ajouter(trame, maintenant) {
      for (const [cle, { debut }] of ouverts) {
        if (maintenant - debut > memoireMs) ouverts.delete(cle);
      }
      for (const [cle, fin] of finis) if (maintenant - fin > memoireMs) finis.delete(cle);
      if (trame.length < ENTETE || trame[0] !== MARQUE) return null;
      const [, groupe, bas, haut, numero, rangs, genre] = trame;
      const total = rangs & 0x0f;
      const rang = rangs >> 4;
      if (rang >= total || genre > GENRES.texteNomme) return null;
      const expediteur = bas | (haut << 8);
      const cle = `${expediteur}/${numero}`;
      if (finis.has(cle)) return null;
      if (!ouverts.has(cle)) {
        const morceaux = Array(total).fill(null);
        ouverts.set(cle, { debut: maintenant, groupe, genre, morceaux, reste: total });
      }
      const message = ouverts.get(cle);
      const { morceaux } = message;
      if (message.groupe !== groupe || message.genre !== genre || morceaux.length !== total) {
        return null;
      }
      if (morceaux[rang]) return null;
      morceaux[rang] = trame.slice(ENTETE);
      message.reste -= 1;
      if (message.reste > 0) return null;
      ouverts.delete(cle);
      finis.set(cle, maintenant);
      const corps = Uint8Array.from(morceaux.flatMap((m) => [...m]));
      return { groupe, expediteur, numero, genre, corps };
    },
  };
}

// --- Ce qui est saisi, ce qui est montré ------------------------------------------------

const GROUPE_DEFAUT = 0; // celui de la bibliothèque
const estGroupe = (n) => Number.isInteger(n) && n >= 0 && n <= 255;

// Ce que l'élève a saisi -> { genre, nom, valeur } : un texte sans nom ; avec un nom, un nombre
// s'il est écrit comme un nombre (21, 21.5 ou 21,5), sinon un texte.
export function lireSaisie(nom, texte) {
  if (!nom) return { genre: GENRES.texte, nom: null, valeur: texte };
  const nombre = texte.trim().replace(',', '.');
  if (/^[+-]?\d+$/.test(nombre)) {
    return { genre: GENRES.entier, nom, valeur: BigInt(nombre.replace('+', '')) };
  }
  if (/^[+-]?(\d+\.\d*|\.\d+)$/.test(nombre) && Number.isFinite(Number(nombre))) {
    return { genre: GENRES.decimal, nom, valeur: Number(nombre) };
  }
  return { genre: GENRES.texteNomme, nom, valeur: texte };
}

// Une valeur, comme print() du programme l'affiche.
function montrer({ nom, valeur }, genre) {
  const entiere = genre === GENRES.decimal && Number.isInteger(valeur) && Math.abs(valeur) < 1e16;
  const texte = entiere ? `${valeur}.0` : String(valeur);
  return nom === null ? texte : `${nom} = ${texte}`;
}

// --- L'appareil ---------------------------------------------------------------------------

// Les durées de radio.py : _MSG_HOLD_MS, _MSG_ROUNDS, _MSG_INTERVAL_MS, _MSG_QUIET_MS et
// _MSG_WAIT_MAX_MS.
const TENUE_MS = 200;
const TOURS = 3;
const INTERVALLE_MS = 30;
const CALME_MS = 300;
const ATTENTE_MAX_MS = 3000;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function demarrer({ radio, panneau, programme }) {
  const expediteur = parseInt(radio.adresse.replaceAll(':', '').slice(-4), 16);
  const assembleur = creerAssembleur();
  let numero = Math.floor(Math.random() * 256);
  let groupe = GROUPE_DEFAUT;
  let choisi = false; // par l'élève : le groupe ne suit plus rien
  let derniere = -Infinity; // quand une trame d'une autre carte a été entendue
  const file = []; // les messages à envoyer, chacun ses annonces
  let envoiEnCours = false;

  panneau.decrire([
    {
      type: 'champ',
      id: 'message',
      nom: 'Envoyer un message',
      bouton: 'Envoyer',
      nomBouton: 'Envoyer le message',
      action: envoyer,
      options: [
        {
          type: 'groupe',
          id: 'avecNom',
          nom: 'Envoyer une valeur',
          contenu: [
            {
              type: 'champ',
              id: 'nom',
              nom: 'Nom de la valeur',
              aide: 'Avec le nom temperature, le message 21 devient temperature = 21.',
            },
          ],
        },
      ],
    },
    { type: 'journal', id: 'messages', nom: 'Messages', vide: 'Aucun message pour l’instant.' },
    {
      type: 'nombre',
      id: 'groupe',
      nom: 'Groupe',
      min: 0,
      max: 255,
      valeur: groupe,
      action: choisir,
    },
    { type: 'ligne', id: 'ailleurs' },
  ]);

  // Le groupe : celui du programme et de la carte de l'onglet, jusqu'au choix de l'élève.
  function changerGroupe(n) {
    groupe = n;
    panneau.changer('groupe', { valeur: n });
    panneau.changer('ailleurs', { texte: '' });
  }
  function choisir(n) {
    choisi = true;
    changerGroupe(n);
  }
  programme.suivreAppel('set_group', (lu) => {
    // null : seule l'exécution peut le dire.
    const n = lu === undefined ? GROUPE_DEFAUT : lu;
    if (!choisi && estGroupe(n) && n !== groupe) changerGroupe(n);
  });

  function entendre({ adresse, donnees }) {
    const trame = trameDans(donnees);
    if (!trame) return;
    derniere = performance.now();
    const recu = assembleur.ajouter(trame, derniere);
    if (!recu) return;
    const de = `STeaMi-${recu.expediteur.toString(16).toUpperCase().padStart(4, '0')}`;
    if (recu.groupe !== groupe) {
      if (choisi || adresse !== radio.adresseCarte) {
        const texte = `${de} envoie dans le groupe ${recu.groupe} : choisir ce groupe pour voir ses messages.`;
        panneau.changer('ailleurs', { texte });
        return;
      }
      changerGroupe(recu.groupe);
    }
    panneau.changer('ailleurs', { texte: '' });
    const lu = lireCorps(recu.genre, recu.corps);
    if (lu) panneau.ajouter('messages', { de, texte: montrer(lu, recu.genre) });
  }
  radio.scanner(entendre);

  // Une phrase renvoyée s'affiche comme une erreur, sous le champ.
  function envoyer(texte) {
    if (texte === '') return 'Écrire d’abord un message.';
    const nom = panneau.lire('avecNom') ? panneau.lire('nom') : '';
    const saisie = lireSaisie(nom.replaceAll('\0', '').trim(), texte);
    const { genre } = saisie;
    const corps = corpsDe(genre, saisie.nom, saisie.valeur);
    if (corps.length > CORPS_MAX) {
      return `Message trop long : ${corps.length} octets, ${CORPS_MAX} au plus (une lettre accentuée en prend 2).`;
    }
    file.push(encoder({ groupe, expediteur, numero, genre, corps }).map(annonceDe));
    numero = (numero + 1) & 0xff;
    // Relu comme il part : un décimal a 6 chiffres.
    panneau.ajouter('messages', { envoye: true, texte: montrer(lireCorps(genre, corps), genre) });
    if (!envoiEnCours) viderFile();
    return undefined;
  }

  // Comme radio.py : chaque trame est tenue un moment, plusieurs tours de suite, et la carte
  // n'entend rien pendant ce temps. D'abord le message en cours d'une autre carte.
  async function viderFile() {
    envoiEnCours = true;
    while (file.length > 0) {
      const debut = performance.now();
      while (
        performance.now() - derniere < CALME_MS &&
        performance.now() - debut < ATTENTE_MAX_MS
      ) {
        await pause(CALME_MS / 6);
      }
      radio.arreterScan();
      const annonces = file.shift();
      for (let i = 0; i < TOURS * annonces.length; i += 1) {
        radio.annoncer(annonces[i % annonces.length], { intervalle: INTERVALLE_MS });
        await pause(TENUE_MS);
      }
      radio.arreterAnnonce();
      radio.scanner(entendre);
    }
    envoiEnCours = false;
  }
}

export default {
  interface: 1,
  nom: 'Carte radio',
  utile: { classes: ['Radio'] },
  demarrer,
};
