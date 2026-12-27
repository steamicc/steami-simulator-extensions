// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  const lire = (service) => Math.round(essai.lire(0, service, 'brightness') * 100);
  return { essai, mesures: () => [0, 1, 2].map(lire) };
}

test('un module à trois points, une ligne noire sous celui du milieu', () => {
  const { essai, mesures } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Line Sensor', produit: 1000568338, appareils: 1, branche: true },
      services: ['reflectedlight', 'reflectedlight', 'reflectedlight'],
    },
  ]);
  assert.deepEqual(mesures(), [90, 10, 90]);
});

test('chaque curseur change son point, et lui seul', async () => {
  const { essai, mesures } = poser();
  await essai.agir('point1', 0);
  assert.deepEqual(mesures(), [0, 10, 90]);
  await essai.agir('point3', 35);
  assert.deepEqual(mesures(), [0, 10, 35]);
  await essai.agir('point2', 100);
  assert.deepEqual(mesures(), [0, 100, 35]);
});

test('débranché, puis rebranché : les mesures sont celles des curseurs', async () => {
  const { essai, mesures } = poser();
  await essai.agir('point2', 100);
  essai.brancher(0, false);
  assert.equal(essai.lire(0, 1, 'brightness'), null);
  essai.brancher(0, true);
  assert.deepEqual(mesures(), [90, 100, 90]);
});
