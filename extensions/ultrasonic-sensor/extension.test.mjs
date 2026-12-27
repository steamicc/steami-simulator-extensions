// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  // En cm, comme la bibliothèque.
  return { essai, mesure: () => Math.round(essai.lire(0, 0, 'distance') * 1000) / 10 };
}

test('le module, et sa première mesure', () => {
  const { essai, mesure } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Ultrasonic Sensor', produit: 983895657, appareils: 1, branche: true },
      services: ['distance'],
    },
  ]);
  assert.equal(mesure(), 50);
  assert.equal(Math.round(essai.lire(0, 0, 'max_range')), 4, 'en mètres');
});

test('le curseur change la mesure, jusqu’à ses deux bouts', async () => {
  const { essai, mesure } = poser();
  for (const valeur of [2, 400, 57]) {
    await essai.agir('distance', valeur);
    assert.equal(mesure(), valeur);
  }
});

test('débranché, puis rebranché : la mesure est celle du curseur', async () => {
  const { essai, mesure } = poser();
  await essai.agir('distance', 57);
  essai.brancher(0, false);
  assert.equal(essai.lire(0, 0, 'distance'), null);
  essai.brancher(0, true);
  assert.equal(mesure(), 57);
});
