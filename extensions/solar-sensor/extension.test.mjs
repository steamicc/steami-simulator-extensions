// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  // En %, comme la bibliothèque.
  return { essai, mesure: () => Math.round(essai.lire(0, 0, 'light_level') * 1000) / 10 };
}

test('le module, et sa première mesure', () => {
  const { essai, mesure } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Solar Sensor', produit: 1005257879, appareils: 1, branche: true },
      services: ['lightlevel'],
    },
  ]);
  assert.equal(mesure(), 50);
});

test('le curseur change la mesure, jusqu’à ses deux bouts', async () => {
  const { essai, mesure } = poser();
  for (const valeur of [0, 100, 57]) {
    await essai.agir('lumiere', valeur);
    assert.equal(mesure(), valeur);
  }
});

test('débranché, puis rebranché : la mesure est celle du curseur', async () => {
  const { essai, mesure } = poser();
  await essai.agir('lumiere', 57);
  essai.brancher(0, false);
  assert.equal(essai.lire(0, 0, 'light_level'), null);
  essai.brancher(0, true);
  assert.equal(mesure(), 57);
});
