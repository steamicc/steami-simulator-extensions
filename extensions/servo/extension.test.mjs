// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

const [SERVO, POWER] = [0, 1]; // les modules, dans l'ordre de l'extension

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { controle, ecrire } = api.essai;
  return {
    ...{ essai: api.essai, bras: (sortie) => controle(`bras${sortie}`) },
    angles: () => [1, 2].map((sortie) => controle(`bras${sortie}`).valeur),
    repos: () => [1, 2].map((sortie) => controle(`bras${sortie}`).repos),
    // Comme Servo(output=sortie).set_angle(angle) la première fois : l'angle, puis « enabled ».
    tourner(sortie, angle) {
      ecrire(SERVO, sortie - 1, 'angle', angle);
      ecrire(SERVO, sortie - 1, 'enabled', true);
    },
  };
}

test('un module à deux sorties, et son module Power qui compte pour deux', () => {
  const { essai } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Servo', produit: 918447378, appareils: 1, branche: true },
      services: ['servo', 'servo'],
    },
    {
      ...{ nom: 'Module Power', produit: 1015787249, appareils: 2, branche: true },
      services: ['power'],
    },
  ]);
  for (const sortie of [0, 1]) {
    assert.equal(essai.lire(SERVO, sortie, 'min_angle'), 0);
    assert.equal(essai.lire(SERVO, sortie, 'max_angle'), 180);
    assert.equal(essai.lire(SERVO, sortie, 'enabled'), false);
  }
  assert.equal(essai.lire(POWER, 0, 'power_status'), 1, 'POWERING');
});

test('au départ, deux cadrans de 0 à 180°, au repos', () => {
  const { bras } = poser();
  for (const sortie of [1, 2]) {
    const { type, nom, min, max, unite, vitesse, valeur, repos } = bras(sortie);
    assert.deepEqual([type, nom], ['cadran', `Sortie ${sortie}`]);
    assert.deepEqual([min, max, unite, vitesse], [0, 180, '°', 400]);
    assert.deepEqual([valeur, repos], [0, true]);
  }
});

test('chaque sortie a son cadran', () => {
  const { angles, repos, tourner } = poser();
  tourner(2, 90);
  assert.deepEqual(
    [angles(), repos()],
    [
      [0, 90],
      [true, false],
    ],
  );
  tourner(1, 45.5);
  assert.deepEqual(
    [angles(), repos()],
    [
      [45.5, 90],
      [false, false],
    ],
  );
});

test('le bras s’arrête à 0 et à 180°', () => {
  const { angles, tourner } = poser();
  tourner(1, 200);
  tourner(2, -10);
  assert.deepEqual(angles(), [180, 0]);
});

test('« enabled » à faux : cette sortie est au repos, là où elle était', () => {
  const { essai, angles, repos, tourner } = poser();
  tourner(1, 90);
  tourner(2, 30);
  essai.ecrire(SERVO, 0, 'enabled', false);
  assert.deepEqual(
    [angles(), repos()],
    [
      [90, 30],
      [true, false],
    ],
  );
  essai.ecrire(SERVO, 0, 'enabled', true);
  assert.deepEqual(repos(), [false, false]);
});

test('débranché, puis rebranché : au repos, jusqu’à ce que le programme le commande', () => {
  const { essai, angles, repos, tourner } = poser();
  tourner(1, 90);
  tourner(2, 30);
  essai.brancher(SERVO, false);
  assert.deepEqual(
    [angles(), repos()],
    [
      [90, 30],
      [true, true],
    ],
  );
  essai.brancher(SERVO, true);
  assert.deepEqual(
    [angles(), repos()],
    [
      [90, 30],
      [true, true],
    ],
    'rien ne le fait bouger',
  );
  tourner(1, 120);
  assert.deepEqual(
    [angles(), repos()],
    [
      [120, 30],
      [false, true],
    ],
  );
});

test('débrancher le module Power ne change pas les cadrans', () => {
  const { essai, angles, repos, tourner } = poser();
  tourner(1, 90);
  essai.brancher(POWER, false);
  assert.deepEqual(
    [angles(), repos()],
    [
      [90, 0],
      [false, true],
    ],
  );
});
