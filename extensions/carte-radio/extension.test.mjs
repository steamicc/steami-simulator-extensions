// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerAir, creerFausseApi } from '../../outils/fausse-api.mjs';
import extension, { GENRES, annonceDe, corpsDe, encoder, lireSaisie } from './extension.mjs';

// Des cartes radio qui s'entendent. La première est, pour les autres, la carte de leur onglet.
function cartes(n) {
  const air = creerAir();
  const apis = [];
  for (let i = 0; i < n; i += 1) {
    const adresseCarte = apis[0]?.radio.adresse;
    const api = creerFausseApi({ air, ...(adresseCarte && { adresseCarte }) });
    extension.demarrer(api);
    apis.push(api);
  }
  return apis.map(({ radio, essai }) => ({
    nom: radio.nom,
    essai,
    choisir: (groupe) => essai.agir('groupe', groupe),
    // Avec un nom, le groupe « Envoyer une valeur » est déplié.
    async envoyer(nom, texte) {
      await essai.agir('avecNom', nom !== '');
      await essai.agir('nom', nom);
      await essai.agir('message', texte);
      return essai.controle('message').erreur;
    },
    get messages() {
      return essai.controle('messages').messages.map((m) => [m.envoye ? null : m.de, m.texte]);
    },
    get groupe() {
      return essai.controle('groupe').valeur;
    },
    get ailleurs() {
      return essai.controle('ailleurs').texte ?? '';
    },
  }));
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function attendre(condition) {
  for (let i = 0; i < 700; i += 1) {
    if (condition()) return;
    await pause(10);
  }
  assert.fail('pas vu');
}

test('la saisie : un texte seul, sinon un nombre quand il est écrit comme un nombre', () => {
  const lire = (nom, texte) => {
    const { genre, valeur } = lireSaisie(nom, texte);
    return [genre, valeur];
  };
  assert.deepEqual(lire('', '21'), [GENRES.texte, '21']);
  assert.deepEqual(lire('t', '21'), [GENRES.entier, 21n]);
  assert.deepEqual(lire('t', ' -3 '), [GENRES.entier, -3n]);
  assert.deepEqual(lire('t', '+4'), [GENRES.entier, 4n]);
  assert.deepEqual(lire('t', '21.5'), [GENRES.decimal, 21.5]);
  assert.deepEqual(lire('t', '21,5'), [GENRES.decimal, 21.5]);
  assert.deepEqual(lire('t', '1,2,3'), [GENRES.texteNomme, '1,2,3']);
  assert.deepEqual(lire('t', '12 h'), [GENRES.texteNomme, '12 h']);
  assert.deepEqual(lire('t', ''), [GENRES.texteNomme, '']);
});

test('un texte et des valeurs vont d’une carte à l’autre, une fois chacun, dans l’ordre', async () => {
  const [a, b] = cartes(2);
  assert.equal(await a.envoyer('', 'Zoé'), null);
  assert.equal(await a.envoyer('temp', '21,50'), null);
  assert.equal(await a.envoyer('temp', '3,0'), null);
  const textes = ['Zoé', 'temp = 21.5', 'temp = 3.0'];
  assert.deepEqual(
    a.messages,
    textes.map((t) => [null, t]),
  );
  await attendre(() => b.messages.length === 3);
  await pause(700);
  assert.deepEqual(
    b.messages,
    textes.map((t) => [a.nom, t]),
  );
});

test('replié, le nom de la valeur ne compte pas', async () => {
  const [a] = cartes(1);
  await a.envoyer('temp', '21');
  await a.essai.agir('avecNom', false);
  await a.essai.agir('message', '21');
  assert.deepEqual(
    a.messages.map(([, t]) => t),
    ['temp = 21', '21'],
  );
});

test('deux appareils qui envoient en même temps s’entendent', async () => {
  const [a, b] = cartes(2);
  await a.envoyer('', 'x'.repeat(60));
  await pause(300);
  await b.envoyer('', 'reponse'); // il attend la fin de l'autre
  await attendre(() => a.messages.length === 2 && b.messages.length === 2);
  assert.equal(b.messages.at(-1)[1], 'x'.repeat(60));
});

test('les erreurs : rien d’écrit, trop long', async () => {
  const [a] = cartes(1);
  assert.equal(await a.envoyer('', ''), 'Écrire d’abord un message.');
  assert.match(await a.envoyer('', 'é'.repeat(65)), /^Message trop long : 130 octets, 128 au plus/);
  assert.match(await a.envoyer('nom', 'x'.repeat(125)), /129 octets/);
  assert.deepEqual(a.messages, []);
  assert.equal(await a.envoyer('', 'x'.repeat(128)), null);
});

test('le groupe : celui du programme, jusqu’au choix de l’élève', async () => {
  const [a] = cartes(1);
  const { donnerAppel } = a.essai;
  assert.equal(a.groupe, 0);
  donnerAppel('set_group', 4);
  assert.equal(a.groupe, 4);
  donnerAppel('set_group', null);
  assert.equal(a.groupe, 4, 'seule l’exécution peut le dire');
  donnerAppel('set_group', 300);
  assert.equal(a.groupe, 4, 'pas un groupe');
  donnerAppel('set_group', undefined);
  assert.equal(a.groupe, 0);
  await a.choisir(9);
  donnerAppel('set_group', 5);
  assert.equal(a.groupe, 9);
});

test('le groupe suit la carte de l’onglet, pas une autre, qui est signalée', async () => {
  const [carte, autre, appareil] = cartes(3);
  await autre.choisir(7);
  await autre.envoyer('', 'ailleurs');
  await attendre(() => appareil.ailleurs !== '');
  assert.equal(
    appareil.ailleurs,
    `${autre.nom} envoie dans le groupe 7 : choisir ce groupe pour voir ses messages.`,
  );
  assert.deepEqual([appareil.groupe, appareil.messages.length], [0, 0]);

  await carte.choisir(3);
  await carte.envoyer('', 'bonjour');
  await attendre(() => appareil.messages.length === 1);
  assert.deepEqual([appareil.groupe, appareil.ailleurs], [3, '']);

  // Une fois choisi par l'élève, il reste, et une ligne dit pourquoi rien n'arrive.
  await appareil.choisir(5);
  await carte.envoyer('', 'encore');
  await attendre(() => appareil.ailleurs !== '');
  assert.match(appareil.ailleurs, /dans le groupe 3 /);
  assert.deepEqual([appareil.groupe, appareil.messages.length], [5, 1]);
  await appareil.choisir(3);
  assert.equal(appareil.ailleurs, '');
});

test('une annonce nommée de steami.Radio n’est pas un message', () => {
  const [a] = cartes(1);
  a.essai.entendre(Uint8Array.of(3, 9, 0x41, 0x42, 3, 0xff, 0x1f, 0x01));
  a.essai.entendre(new Uint8Array(0));
  assert.deepEqual([a.messages.length, a.ailleurs], [0, '']);
});

test('un message mal formé d’une autre carte est ignoré', () => {
  const [a] = cartes(1);
  const message = { groupe: 0, expediteur: 1, numero: 1, genre: GENRES.entier };
  const entendre = (corps) =>
    encoder({ ...message, numero: message.numero++, corps }).forEach((t) =>
      a.essai.entendre(annonceDe(t)),
    );
  entendre(Uint8Array.of(0xc3));
  assert.deepEqual(a.messages, []);
  entendre(corpsDe(GENRES.entier, 'n', 4));
  assert.deepEqual(a.messages, [['STeaMi-0001', 'n = 4']]);
});
