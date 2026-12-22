// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension, { annonceDe } from './extension.mjs';

// Écrit d'après « Custom format (all data little-endian) » du README de pvvx, sans regarder
// l'extension : { mac, temperature, humidite, mV, pile, compteur, drapeaux }.
function lire(annonce) {
  const blocs = new Map();
  for (let i = 0; i < annonce.length; i += 1 + annonce[i]) {
    assert.ok(annonce[i] > 0 && i + annonce[i] < annonce.length, 'un bloc entier');
    blocs.set(annonce[i + 1], Buffer.from(annonce.subarray(i + 2, i + 1 + annonce[i])));
  }
  const service = blocs.get(0x16);
  assert.equal(service.length + 1, 18, 'size');
  assert.equal(service.readUInt16LE(0), 0x181a, 'UUID');
  return {
    mac: [...service.subarray(2, 8)]
      .reverse()
      .map((o) => o.toString(16).padStart(2, '0'))
      .join(':'),
    temperature: service.readInt16LE(8) / 100,
    humidite: service.readUInt16LE(10) / 100,
    mV: service.readUInt16LE(12),
    pile: service[14],
    compteur: service[15],
    drapeaux: service[16],
  };
}

// Le temps est celui de l'essai : t.mock.timers.tick(ms).
function poser(t, adresse) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const api = creerFausseApi({ adresse });
  const reglages = [];
  const { annoncer } = api.radio;
  api.radio.annoncer = (donnees, options) => {
    reglages.push(options);
    return annoncer(donnees, options);
  };
  extension.demarrer(api);
  const { annonces, agir, controle } = api.essai;
  return { annonces, reglages, agir, controle, derniere: () => lire(annonces.at(-1)) };
}

test('l’annonce, octet par octet', () => {
  const adresse = [0xa4, 0xc1, 0x38, 0x0b, 0xf8, 0xe1];
  const annonce = annonceDe({ adresse, temperature: 21.5, humidite: 48, pile: 90, compteur: 7 });
  assert.equal(
    Buffer.from(annonce).toString('hex'),
    ['020106', '12161a18', 'e1f80b38c1a4', '6608', 'c012', '680b', '5a', '07', '00'].join(''),
  );
  // Ce que xiaomi_ble.decode() de micropython-steami-sample lit dans ces octets : pvvx,
  // A4:C1:38:0B:F8:E1, 21.5 °C, 48.0 %, 90 %, 2.92 V.
  assert.deepEqual(lire(annonce), {
    mac: 'a4:c1:38:0b:f8:e1',
    ...{ temperature: 21.5, humidite: 48, mV: 2920, pile: 90, compteur: 7, drapeaux: 0 },
  });
});

test('les valeurs extrêmes, et une température sous zéro', () => {
  const adresse = [0, 1, 2, 3, 4, 5];
  for (const [temperature, humidite, pile, mV] of [
    [-10, 0, 0, 2200],
    [-0.1, 100, 100, 3000],
    [50, 1, 50, 2600],
    [20.3, 57, 1, 2208],
  ]) {
    const lu = lire(annonceDe({ adresse, temperature, humidite, pile, compteur: 0 }));
    assert.deepEqual(
      [lu.temperature, lu.humidite, lu.pile, lu.mV],
      [temperature, humidite, pile, mV],
    );
  }
});

test('dès son arrivée, il annonce son adresse, ses mesures et son nom, que le panneau montre', (t) => {
  const { annonces, reglages, derniere, controle } = poser(t, 'c0:01:02:0a:bc:de');
  assert.equal(annonces.length, 1);
  const { mac, temperature, humidite, pile } = derniere();
  assert.deepEqual([mac, temperature, humidite, pile], ['c0:01:02:0a:bc:de', 21, 50, 90]);
  const [{ intervalle, reponse }] = reglages;
  assert.equal(intervalle, 2500);
  assert.deepEqual([...reponse.subarray(0, 2)], [11, 0x09]);
  assert.equal(new TextDecoder().decode(reponse.subarray(2)), 'ATC_0ABCDE');
  assert.equal(controle('nom').valeur, 'ATC_0ABCDE');
});

test('un curseur déplacé donne une seule mesure, quand il s’arrête', async (t) => {
  const { annonces, agir, derniere } = poser(t);
  for (const valeur of [22, 23, 24.5]) {
    await agir('temperature', valeur);
    t.mock.timers.tick(50);
  }
  await agir('humidite', 60);
  await agir('pile', 10);
  assert.equal(annonces.length, 1);
  t.mock.timers.tick(200);
  assert.equal(annonces.length, 2);
  const { temperature, humidite, pile, mV } = derniere();
  assert.deepEqual([temperature, humidite, pile, mV], [24.5, 60, 10, 2280]);
});

test('une mesure toutes les 10 s, chacune avec son numéro', (t) => {
  const { annonces, derniere } = poser(t);
  const { compteur, ...mesure } = derniere();
  t.mock.timers.tick(9_999);
  assert.equal(annonces.length, 1);
  t.mock.timers.tick(1);
  assert.deepEqual(derniere(), { ...mesure, compteur: compteur + 1 });
  for (let i = 0; i < 255; i += 1) t.mock.timers.tick(10_000);
  assert.equal(annonces.length, 257);
  assert.equal(derniere().compteur, compteur, 'sur un octet');
});
