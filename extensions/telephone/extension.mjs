// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Téléphone » : ce que fait une application comme nRF Connect ou Serial Bluetooth Terminal,
// réduit à l'essentiel. Il cherche les appareils Bluetooth, se connecte à la carte, montre ses
// mesures et échange des textes avec elle.
//
// Une fois connecté, un appareil présente des « services ». Chacun contient des
// « caractéristiques » : des valeurs à lire, à écrire, ou à suivre quand elles changent. Chaque
// service et chaque caractéristique a un numéro, son UUID.

// --- Ce que le téléphone sait reconnaître -------------------------------------------------

// Les mesures dont le format est fixé par la norme Bluetooth : le nombre d'octets, et comment en
// faire une valeur. Les octets de poids faible sont les premiers (le « true » de getInt16).
const MESURES = {
  '2a6e': {
    ...{ id: 'temperature', nom: 'Température', unite: '°C' },
    ...{ taille: 2, lire: (vue) => vue.getInt16(0, true) / 100 }, // en centièmes de degré
  },
  '2a6f': {
    ...{ id: 'humidite', nom: 'Humidité', unite: '%' },
    ...{ taille: 2, lire: (vue) => vue.getUint16(0, true) / 100 }, // en centièmes de %
  },
  '2a6d': {
    ...{ id: 'pression', nom: 'Pression', unite: 'hPa' },
    ...{ taille: 4, lire: (vue) => vue.getUint32(0, true) / 1000 }, // en dixièmes de pascal
  },
  '2a19': {
    ...{ id: 'batterie', nom: 'Batterie', unite: '%' },
    ...{ taille: 1, lire: (vue) => vue.getUint8(0) },
  },
};

// La « liaison série » de Nordic (Nordic UART Service) : des textes dans les deux sens.
const SERIE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const VERS_LA_CARTE = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const DE_LA_CARTE = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

// Les autres caractéristiques, celles qu'un élève invente par exemple : les premières sont
// montrées, sans savoir ce qu'elles veulent dire.
const AUTRES = ['autre1', 'autre2', 'autre3', 'autre4', 'autre5', 'autre6'];

const RECHERCHE_MS = 30_000;
// Le panneau est mis à jour 5 fois par seconde au plus, même si la carte envoie sans arrêt.
const AFFICHAGE_MS = 200;
const LIGNES_MAX = 5; // de texte reçu, à chaque mise à jour

// --- Des octets au texte ------------------------------------------------------------------

// Le nom dans une annonce, faite de blocs « longueur, type, données » : type 9, ou 8 pour un
// nom raccourci. null sans nom.
export function nomDans(annonce) {
  for (let i = 0; i + 1 < annonce.length && annonce[i] > 0; i += 1 + annonce[i]) {
    if (annonce[i + 1] !== 9 && annonce[i + 1] !== 8) continue;
    const nom = new TextDecoder().decode(annonce.subarray(i + 2, i + 1 + annonce[i]));
    return nom.trim() || null;
  }
  return null;
}

// Des octets dont le sens est inconnu : en hexadécimal, suivis du texte quand c'en est un.
export function montrerOctets(octets) {
  if (octets.length === 0) return 'vide';
  const hexa = Array.from(octets.subarray(0, 20), (o) => o.toString(16).padStart(2, '0'));
  const suite = octets.length > 20 ? ' …' : '';
  const texte = new TextDecoder().decode(octets);
  const lisible = /^[\p{L}\p{N}\p{P}\p{S} ]+$/u.test(texte) && !texte.includes('\ufffd');
  return hexa.join(' ').toUpperCase() + suite + (lisible ? ` « ${texte} »` : '');
}

// Ce que montre le panneau pour une mesure. Quand la carte n'a pas écrit le bon nombre d'octets,
// les octets eux-mêmes : c'est souvent une erreur de format dans le programme.
export function montrerMesure({ taille, lire, unite }, octets) {
  if (octets.length !== taille) return { valeur: montrerOctets(octets), unite: null };
  const nombre = lire(new DataView(octets.buffer, octets.byteOffset, taille));
  return { valeur: nombre.toLocaleString('fr-FR'), unite };
}

// --- L'appareil ---------------------------------------------------------------------------

function demarrer({ radio, panneau }) {
  const trouves = new Map(); // adresse -> { nom, connectable }
  let finRecherche; // la minuterie qui arrête la recherche
  let lien = null; // la connexion
  let occupe = false; // depuis « Se connecter », jusqu'à la fin de la connexion

  const cache = { visible: false };
  panneau.decrire([
    { type: 'ligne', id: 'etat', texte: 'Lancer le programme de la carte, puis chercher.' },
    { type: 'bouton', id: 'chercher', nom: 'Chercher', action: chercher },
    { type: 'choix', id: 'appareils', nom: 'Appareils trouvés', ...cache },
    { type: 'bouton', id: 'connecter', nom: 'Se connecter', action: connecter, ...cache },
    { type: 'bouton', id: 'deconnecter', nom: 'Se déconnecter', action: deconnecter, ...cache },
    ...Object.values(MESURES).map(({ id, nom }) => ({ type: 'valeur', id, nom, ...cache })),
    { type: 'journal', id: 'textes', nom: 'Textes', vide: 'Aucun texte reçu.', ...cache },
    {
      ...{ type: 'champ', id: 'envoi', nom: 'Envoyer un texte', bouton: 'Envoyer', ...cache },
      ...{ nomBouton: 'Envoyer le texte', action: envoyer },
    },
    {
      ...{ type: 'groupe', id: 'autres', nom: 'Autres valeurs', ...cache },
      contenu: [
        ...AUTRES.map((id) => ({ type: 'valeur', id, nom: 'Autre valeur', ...cache })),
        { type: 'ligne', id: 'reste' },
      ],
    },
  ]);

  const dire = (texte) => panneau.changer('etat', { texte });
  const montrer = (...ids) => ids.forEach((id) => panneau.changer(id, { visible: true }));
  const cacher = (...ids) => ids.forEach((id) => panneau.changer(id, { visible: false }));

  // --- Chercher ---

  function chercher() {
    if (occupe) return;
    trouves.clear();
    listerAppareils();
    dire('Recherche…');
    radio.scanner(entendre, { reponses: true });
    clearTimeout(finRecherche);
    finRecherche = setTimeout(() => {
      radio.arreterScan();
      dire(
        panneau.lire('appareils') === ''
          ? 'Aucun appareil trouvé : lancer le programme de la carte, puis chercher de nouveau.'
          : '',
      );
    }, RECHERCHE_MS);
  }

  // Le nom est dans l'annonce, ou dans la réponse au scan, qui arrive après.
  function entendre({ adresse, donnees, connectable }) {
    const avant = trouves.get(adresse) ?? { nom: null, connectable: false };
    const vu = {
      nom: nomDans(donnees) ?? avant.nom,
      connectable: connectable || avant.connectable,
    };
    trouves.set(adresse, vu);
    if (vu.nom !== avant.nom || vu.connectable !== avant.connectable) listerAppareils();
  }

  // Un appareil sans nom, ou qui a le même nom qu'un autre, se reconnaît à son adresse.
  function nomDe(adresse) {
    const { nom } = trouves.get(adresse);
    const pareils = [...trouves.values()].filter((a) => a.connectable && a.nom === nom);
    if (nom === null) return adresse;
    return pareils.length > 1 ? `${nom} (${adresse})` : nom;
  }

  // Seulement ceux qui acceptent une connexion. Le premier trouvé est choisi d'avance.
  function listerAppareils() {
    const adresses = [...trouves.keys()].filter((a) => trouves.get(a).connectable).slice(0, 50);
    const visible = adresses.length > 0;
    panneau.changer('appareils', {
      liste: adresses.map((adresse) => ({ valeur: adresse, nom: nomDe(adresse) })),
      valeur: panneau.lire('appareils') || (adresses[0] ?? ''),
      visible,
    });
    panneau.changer('connecter', { visible });
  }

  // --- Se connecter ---

  async function connecter() {
    if (occupe) return; // appuyé deux fois
    occupe = true;
    const adresse = panneau.lire('appareils');
    const nom = nomDe(adresse);
    clearTimeout(finRecherche);
    cacher('chercher', 'appareils', 'connecter');
    dire(`Connexion à ${nom}…`);
    try {
      lien = await radio.connecter(adresse);
    } catch (erreur) {
      revenir(`${erreur.message} Vérifier que le programme de la carte tourne.`);
      return;
    }
    lien.surDepart(() => {
      revenir('La carte est partie. Relancer son programme, puis se connecter de nouveau.');
    });
    dire(`Connecté à ${nom}.`);
    montrer('deconnecter');
    montrerServices();
  }

  function deconnecter() {
    if (!lien) return; // la carte est partie au même moment
    lien.fermer();
    revenir('Déconnecté.');
  }

  // Comme avant la connexion : la liste est encore là, pour se connecter de nouveau.
  function revenir(texte) {
    lien = null;
    occupe = false;
    aMontrer.clear();
    recus = [];
    cacher('deconnecter', 'textes', 'envoi', 'autres', ...AUTRES);
    cacher(...Object.values(MESURES).map(({ id }) => id));
    montrer('chercher', 'appareils', 'connecter');
    dire(texte);
  }

  // --- Ce que la carte propose ---

  function montrerServices() {
    const inconnues = [];
    const vues = new Set();
    for (const { uuid: service, caracteristiques } of lien.services) {
      for (const c of caracteristiques) {
        const mesure = MESURES[c.uuid];
        if (service === SERIE && c.uuid === DE_LA_CARTE && c.suivre) {
          montrer('textes');
          const decodeur = new TextDecoder(); // une lettre peut être coupée entre deux envois
          lien.suivre(service, c.uuid, (octets) => {
            recevoirTexte(decodeur.decode(octets, { stream: true }));
          });
        } else if (service === SERIE && c.uuid === VERS_LA_CARTE) {
          montrer('textes', 'envoi');
        } else if (mesure && (c.lire || c.suivre) && !vues.has(mesure.id)) {
          vues.add(mesure.id);
          suivreValeur(service, c, mesure.id, (octets) => montrerMesure(mesure, octets));
        } else {
          inconnues.push({ service, c });
        }
      }
    }
    if (inconnues.length === 0) return;
    // Dépliées quand la carte ne propose rien d'autre.
    const seules = vues.size === 0 && !lien.services.some(({ uuid }) => uuid === SERIE);
    const n = inconnues.length;
    panneau.changer('autres', {
      nom: n === 1 ? '1 autre valeur' : `${n} autres valeurs`,
      valeur: seules,
      visible: true,
    });
    AUTRES.slice(0, n).forEach((id, i) => {
      const { service, c } = inconnues[i];
      panneau.changer(id, { nom: c.uuid });
      suivreValeur(service, c, id, (octets) => ({ valeur: montrerOctets(octets) }));
    });
    const reste = n - AUTRES.length;
    panneau.changer('reste', { texte: reste > 0 ? `Et ${reste} de plus, non affichées.` : '' });
  }

  // Une valeur : lue une fois, puis à chaque changement si la carte les annonce. L'abonnement
  // vient en premier, pour ne pas manquer un changement entre les deux.
  async function suivreValeur(service, { uuid, lire, suivre }, id, traduire) {
    const attente = lire || suivre ? 'en attente' : 'écriture seulement';
    panneau.changer(id, { valeur: attente, unite: null, visible: true });
    const actuel = lien;
    const afficher = (octets) => changerBientot(id, traduire(octets));
    try {
      if (suivre) await lien.suivre(service, uuid, afficher);
      if (lire) afficher(await actuel.lire(service, uuid));
    } catch (erreur) {
      if (lien === actuel) changerBientot(id, { valeur: erreur.message, unite: null });
    }
  }

  // --- Les textes ---

  async function envoyer(texte) {
    if (texte === '') return 'Écrire d’abord un texte.';
    if (!lien) return undefined;
    try {
      await lien.ecrire(SERIE, VERS_LA_CARTE, new TextEncoder().encode(texte));
    } catch (erreur) {
      return erreur.message; // affichée sous le champ
    }
    panneau.ajouter('textes', { envoye: true, texte });
    return undefined;
  }

  function recevoirTexte(texte) {
    recus.push(...texte.split(/\r?\n/).filter((ligne) => ligne !== ''));
    prevoirAffichage();
  }

  // --- L'affichage, quelques fois par seconde ---

  const aMontrer = new Map(); // id -> ce qui change, le dernier seulement
  let recus = []; // les lignes de texte
  let prevu = false;

  function changerBientot(id, champs) {
    aMontrer.set(id, champs);
    prevoirAffichage();
  }
  function prevoirAffichage() {
    if (prevu) return;
    prevu = true;
    setTimeout(() => {
      prevu = false;
      for (const [id, champs] of aMontrer) panneau.changer(id, champs);
      aMontrer.clear();
      const trop = recus.length - LIGNES_MAX;
      if (trop > 0) panneau.ajouter('textes', { texte: `(${trop} lignes non affichées)` });
      for (const texte of recus.slice(-LIGNES_MAX)) panneau.ajouter('textes', { texte });
      recus = [];
    }, AFFICHAGE_MS);
  }
}

export default {
  interface: 1,
  nom: 'Téléphone',
  // Les fonctions qui créent des services, avec aioble et avec bluetooth.
  utile: { fonctions: ['register_services', 'gatts_register_services'] },
  demarrer,
};
