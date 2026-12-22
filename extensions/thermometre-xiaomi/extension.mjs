// SPDX-License-Identifier: GPL-3.0-or-later
//
// « Thermomètre Xiaomi » : un thermo-hygromètre LYWSD03MMC avec le micrologiciel pvvx
// (https://github.com/pvvx/ATC_MiThermometer), réglé sur son format « custom ». Il annonce ses
// mesures en Bluetooth, sans connexion : tout tient dans une annonce de 22 octets.

// Les durées du micrologiciel, sans réglage (def_cfg dans app.c).
const ANNONCE_MS = 2500;
const MESURE_MS = 10_000;
// Un curseur déplacé donne une mesure dès qu'il s'arrête : attendre 10 s n'apprendrait rien.
const REGLAGE_MS = 200;

// L'annonce : des blocs « longueur, type, données ». Les nombres de plus d'un octet, et
// l'adresse, commencent par l'octet de poids faible (« little-endian »).
export function annonceDe({ adresse, temperature, humidite, pile, compteur }) {
  const annonce = new Uint8Array(22);
  const vue = new DataView(annonce.buffer);
  annonce.set([2, 0x01, 0x06]); // premier bloc : appareil visible, Bluetooth LE seulement
  annonce.set([18, 0x16, 0x1a, 0x18], 3); // second bloc : les données du service 0x181A
  annonce.set([...adresse].reverse(), 7);
  vue.setInt16(13, Math.round(temperature * 100), true); // en centièmes de degré
  vue.setUint16(15, Math.round(humidite * 100), true); // en centièmes de %
  vue.setUint16(17, 2200 + 8 * pile, true); // en mV : 2200 pour une pile vide, 3000 pleine
  annonce[19] = pile; // en %
  annonce[20] = compteur; // le numéro de la mesure, qui revient à 0 après 255
  annonce[21] = 0; // l'état d'une sortie à seuil, que cet appareil n'a pas
  return annonce;
}

function demarrer({ radio, panneau }) {
  // L'adresse annoncée est celle de la radio, comme sur le vrai, et son nom en vient.
  const adresse = radio.adresse.split(':').map((octet) => parseInt(octet, 16));
  const nom = `ATC_${radio.adresse.replaceAll(':', '').slice(-6).toUpperCase()}`;
  // La réponse au scan : un seul bloc, le nom complet (type 0x09).
  const reponse = Uint8Array.of(nom.length + 1, 0x09, ...new TextEncoder().encode(nom));
  let compteur = 0;
  let prochaine;

  function mesurer() {
    const mesure = {
      temperature: panneau.lire('temperature'),
      humidite: panneau.lire('humidite'),
      pile: panneau.lire('pile'),
    };
    compteur += 1;
    radio.annoncer(annonceDe({ adresse, compteur, ...mesure }), {
      intervalle: ANNONCE_MS,
      reponse,
    });
    mesurerDans(MESURE_MS);
  }
  function mesurerDans(ms) {
    clearTimeout(prochaine);
    prochaine = setTimeout(mesurer, ms);
  }

  const curseur = { type: 'curseur', action: () => mesurerDans(REGLAGE_MS) };
  const pourcent = { min: 0, max: 100, unite: '%' };
  panneau.decrire([
    // Celui que le programme affiche : avec deux thermomètres, il dit lequel on règle.
    { type: 'valeur', id: 'nom', nom: 'Nom', valeur: nom },
    {
      ...curseur,
      id: 'temperature',
      nom: 'Température',
      min: -10,
      max: 50,
      pas: 0.1,
      valeur: 21,
      unite: '°C',
    },
    { ...curseur, id: 'humidite', nom: 'Humidité', ...pourcent, valeur: 50 },
    { ...curseur, id: 'pile', nom: 'Pile', ...pourcent, valeur: 90 },
  ]);
  mesurer();
}

export default {
  interface: 1,
  nom: 'Thermomètre Xiaomi',
  utile: { modules: ['xiaomi_ble'] },
  demarrer,
};
