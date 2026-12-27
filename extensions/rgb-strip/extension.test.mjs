// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

const [ROUGE, VERT, BLEU] = [
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
];

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  const leds = () => {
    const octets = [...essai.controle('leds').valeur];
    return Array.from({ length: octets.length / 3 }, (_, i) => octets.slice(3 * i, 3 * i + 3));
  };
  return {
    ...{ essai, leds, nombre: () => essai.controle('leds').nombre },
    allumees: () => leds().filter((led) => led.some((octet) => octet > 0)).length,
    lancer: (...octets) => essai.commander(0, 0, 'run', Uint8Array.from(octets.flat(2))),
    // Comme show() de la bibliothèque : une couleur par LED.
    montrer: (couleurs) =>
      essai.commander(
        ...[0, 0, 'run'],
        Uint8Array.from([0xd0, 0xc0, couleurs.length, ...couleurs.flat(), 0xd5, 0]),
      ),
  };
}

test('une bande de 15 LED, éteinte', () => {
  const { essai, nombre, leds, allumees } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'RGB Strip', produit: 1033734884, appareils: 1, branche: true },
      services: ['ledstrip'],
    },
  ]);
  assert.deepEqual([nombre(), leds().length, allumees()], [15, 15, 0]);
  assert.equal(essai.controle('leds').forme, 'bande');
});

test('les couleurs du programme, dans l’ordre', () => {
  const { leds, montrer } = poser();
  const couleurs = Array.from({ length: 15 }, (_, i) => [ROUGE, VERT, BLEU][i % 3]);
  montrer(couleurs);
  assert.deepEqual(leds(), couleurs);
});

test('la luminosité, relue dans actual_brightness', () => {
  const { essai } = poser();
  essai.ecrire(0, 0, 'brightness', 0.2);
  assert.ok(Math.abs(essai.controle('leds').luminosite - 0.2) < 0.01);
  assert.ok(Math.abs(essai.lire(0, 0, 'actual_brightness') - 0.2) < 0.01);
});

test('une autre longueur : la bande change, et repart éteinte', () => {
  const { essai, nombre, leds, allumees, montrer } = poser();
  montrer(Array(15).fill(ROUGE));
  essai.ecrire(0, 0, 'num_pixels', 30);
  assert.deepEqual([nombre(), leds().length, allumees()], [30, 30, 0]);
  montrer(Array(30).fill(BLEU));
  assert.equal(allumees(), 30);
  essai.ecrire(0, 0, 'num_pixels', 0);
  assert.equal(nombre(), 1);
});

test('plus de 32 LED demandées : la bande en a 32, comme la vraie', () => {
  const { essai, nombre, allumees, montrer } = poser();
  assert.equal(essai.lire(0, 0, 'max_pixels'), 32);
  for (const demandee of [33, 75, 1000]) {
    essai.ecrire(0, 0, 'num_pixels', 10);
    essai.ecrire(0, 0, 'num_pixels', demandee);
    assert.deepEqual([nombre(), essai.lire(0, 0, 'num_pixels')], [32, 32]);
  }
  montrer(Array(32).fill(ROUGE));
  assert.equal(allumees(), 32);
});

test('peu de couleurs se répètent, et rien ne se voit avant « montrer »', () => {
  const { leds, allumees, lancer } = poser();
  lancer(0xd0, 0xc2, ROUGE, VERT);
  assert.equal(allumees(), 0);
  lancer(0xd5); // sans durée
  assert.deepEqual(leds().slice(0, 4), [ROUGE, VERT, ROUGE, VERT]);
  lancer(0xd0, 0xc1, BLEU, 0xd5, 0x81, 0x00, 0xd0, 0xc1, VERT); // une durée sur deux octets
  assert.deepEqual(leds()[14], BLEU);
});

test('un programme inconnu ou coupé ne change rien, ou s’arrête là', () => {
  const { leds, allumees, lancer } = poser();
  for (const programme of [[], [0xd1, 0xc1, ROUGE], [0xd0], [0xd0, 0xc0, 0, 0xd5, 0]]) {
    lancer(...programme);
    assert.equal(allumees(), 0);
  }
  lancer(0xd0, 0xc1, ROUGE, 0xd5, 0, 0xff, 0xd0, 0xc1, VERT, 0xd5, 0);
  assert.deepEqual(leds()[0], ROUGE);
});

test('débranchée, puis rebranchée : éteinte, à sa première longueur', () => {
  const { essai, nombre, allumees, montrer } = poser();
  essai.ecrire(0, 0, 'num_pixels', 30);
  montrer(Array(30).fill(ROUGE));
  essai.brancher(0, false);
  assert.deepEqual([nombre(), allumees()], [30, 0]);
  essai.brancher(0, true);
  assert.deepEqual([nombre(), allumees()], [15, 0]);
  montrer(Array(15).fill(VERT));
  assert.equal(allumees(), 15);
});
