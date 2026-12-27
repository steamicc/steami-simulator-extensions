// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  return { essai, statut: () => essai.lire(0, 0, 'power_status') };
}

test('un module qui compte pour deux appareils, et qui alimente', () => {
  const { essai, statut } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Module Power', produit: 1015787249, appareils: 2, branche: true },
      services: ['power'],
    },
  ]);
  assert.equal(statut(), 1, 'POWERING');
  assert.deepEqual(essai.evenements, []);
});

test('un autre état : le registre, et l’évènement que was_overloaded() attend', async () => {
  const { essai, statut } = poser();
  for (const [etat, code] of [
    ['OVERLOAD', 2],
    ['OVERPROVISION', 3],
    ['DISALLOWED', 0],
    ['POWERING', 1],
  ]) {
    await essai.agir('etat', etat);
    assert.equal(statut(), code);
    const evenement = { module: 0, service: 0, nom: 'power_status_changed', valeur: code };
    assert.deepEqual(essai.evenements.at(-1), evenement);
  }
  assert.equal(essai.evenements.length, 4);
});

test('débranché, puis rebranché : l’état du panneau, sans nouvel évènement', async () => {
  const { essai, statut } = poser();
  await essai.agir('etat', 'OVERLOAD');
  essai.brancher(0, false);
  assert.equal(statut(), null);
  essai.brancher(0, true);
  assert.equal(statut(), 2);
  assert.equal(essai.evenements.length, 1);
});
