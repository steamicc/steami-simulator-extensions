// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

const [AIR, EAU] = [0, 1]; // les services

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  const lire = (service, nom) => Math.round(essai.lire(0, service, nom) * 10) / 10;
  return { essai, mesures: () => [lire(AIR, 'temperature'), lire(EAU, 'humidity')] };
}

test('un module à deux services, la température puis l’humidité', () => {
  const { essai, mesures } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Env Sensor', produit: 998683858, appareils: 1, branche: true },
      services: ['temperature', 'humidity'],
    },
  ]);
  assert.deepEqual(mesures(), [22, 45]);
  assert.equal(essai.lire(0, AIR, 'min_temperature'), -40);
  assert.equal(essai.lire(0, AIR, 'max_temperature'), 85);
  assert.equal(essai.lire(0, EAU, 'max_humidity'), 100);
});

test('chaque curseur change sa mesure', async () => {
  const { essai, mesures } = poser();
  await essai.agir('temperature', -9.7);
  assert.deepEqual(mesures(), [-9.7, 45]);
  await essai.agir('humidite', 100);
  assert.deepEqual(mesures(), [-9.7, 100]);
});

test('débranché, puis rebranché : les mesures sont celles des curseurs', async () => {
  const { essai, mesures } = poser();
  await essai.agir('temperature', 30.5);
  await essai.agir('humidite', 80);
  essai.brancher(0, false);
  assert.equal(essai.lire(0, AIR, 'temperature'), null);
  essai.brancher(0, true);
  assert.deepEqual(mesures(), [30.5, 80]);
});
