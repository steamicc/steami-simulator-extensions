// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

// Les gestes de la bibliothèque, dans l'ordre des codes d'évènement (jacdac_accelerometer.py).
const GESTES = {
  ...{ tilt_up: 'tilt_left', tilt_down: 'tilt_right', tilt_left: 'tilt_down' },
  ...{ tilt_right: 'tilt_up', face_up: 'face_down', face_down: 'face_up' },
  ...{ freefall: 'freefall', shake: 'shake', force_2g: '2g', force_3g: '3g' },
};

function poser(t) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  const lire = () => {
    // Comme read() de la bibliothèque.
    const [x, y, z] = essai.lire(0, 0, 'forces');
    return [-y, x, -z];
  };
  return {
    ...{ essai, lire, attendre: (ms) => t.mock.timers.tick(ms) },
    forces: () => lire().map((force) => Math.round(force * 100) / 100 + 0),
    gestes: () => essai.evenements.map(({ nom }) => GESTES[nom]),
    position: () => essai.controle('position').texte,
  };
}

test('à plat au départ, et prêt à mesurer', (t) => {
  const { essai, forces, gestes, position } = poser(t);
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Accelerometer', produit: 1031216668, appareils: 1, branche: true },
      services: ['accelerometer'],
    },
  ]);
  assert.deepEqual([forces(), position(), gestes()], [[0, 0, -1], 'À plat.', []]);
  assert.deepEqual(essai.lire(0, 0, 'status_code'), [0, 0]);
});

test('chaque côté : les axes, le geste et la position', async (t) => {
  for (const [curseur, degres, axes, geste, position] of [
    ['droite', -90, [-1, 0, 0], 'tilt_left', 'Penché à gauche.'],
    ['droite', 90, [1, 0, 0], 'tilt_right', 'Penché à droite.'],
    ['avant', 90, [0, -1, 0], 'tilt_down', 'Penché en avant.'],
    ['avant', -90, [0, 1, 0], 'tilt_up', 'Penché en arrière.'],
    ['avant', 180, [0, 0, 1], 'face_down', 'À l’envers.'],
    ['avant', -180, [0, 0, 1], 'face_down', 'À l’envers.'],
  ]) {
    await t.test(`${curseur} ${degres}`, async (t2) => {
      const module = poser(t2);
      await module.essai.agir(curseur, degres);
      assert.deepEqual(module.forces(), axes);
      assert.deepEqual(module.gestes(), [geste]);
      assert.equal(module.position(), position);
      await module.essai.agir(curseur, 0);
      assert.deepEqual(module.gestes(), [geste, 'face_up']);
      assert.equal(module.position(), 'À plat.');
    });
  }
});

test('un geste par changement de position, pas à chaque degré', async (t) => {
  const { essai, gestes, forces, position } = poser(t);
  for (const degres of [10, 30, 45, 50]) await essai.agir('droite', degres);
  assert.deepEqual([gestes(), position()], [[], 'En biais.']);
  await essai.agir('droite', 30);
  assert.deepEqual([gestes(), forces()], [['face_up'], [0.5, 0, -0.87]]);
  for (const degres of [60, 70, 80]) await essai.agir('droite', degres);
  assert.deepEqual(gestes(), ['face_up', 'tilt_right']);
});

test('une force de 1 g dans toutes les inclinaisons', async (t) => {
  const { essai, lire } = poser(t);
  for (const [avant, droite] of [
    [35, -60],
    [-120, 45],
    [170, 90],
  ]) {
    await essai.agir('avant', avant);
    await essai.agir('droite', droite);
    assert.ok(Math.abs(Math.hypot(...lire()) - 1) < 0.001);
  }
});

test('« Secouer » : plus de 3 g dans les deux sens, puis le repos', async (t) => {
  const { essai, lire, forces, gestes, attendre } = poser(t);
  await essai.agir('secouer');
  assert.deepEqual(gestes(), ['shake', '2g', '3g']);
  assert.ok(Math.hypot(...lire()) > 3);
  const premier = forces()[0];
  attendre(100);
  assert.equal(forces()[0], -premier);
  attendre(900);
  assert.deepEqual(forces(), [0, 0, -1]);
  attendre(1000);
  assert.equal(gestes().length, 3);
});

test('« Faire tomber » : plus de poids pendant une seconde', async (t) => {
  const { essai, forces, gestes, attendre } = poser(t);
  await essai.agir('tomber');
  assert.deepEqual([forces(), gestes()], [[0, 0, 0], ['freefall']]);
  await essai.agir('droite', 90);
  assert.deepEqual(forces(), [0, 0, 0], 'il tombe encore');
  attendre(1000);
  assert.deepEqual(forces(), [1, 0, 0]);
});

test('« Retourner » : à l’envers, puis à plat, avec les curseurs', async (t) => {
  const { essai, forces, gestes } = poser(t);
  await essai.agir('droite', 20);
  await essai.agir('retourner');
  assert.deepEqual(forces(), [0, 0, 1]);
  assert.deepEqual(
    ['avant', 'droite'].map((id) => essai.controle(id).valeur),
    [180, 0],
  );
  await essai.agir('retourner');
  assert.deepEqual(
    [forces(), gestes()],
    [
      [0, 0, -1],
      ['face_down', 'face_up'],
    ],
  );
  assert.equal(essai.controle('avant').valeur, 0);
});

test('débranché pendant une secousse, puis rebranché : l’inclinaison des curseurs', async (t) => {
  const { essai, forces, attendre } = poser(t);
  await essai.agir('droite', 90);
  await essai.agir('secouer');
  essai.brancher(0, false);
  attendre(300);
  assert.equal(essai.lire(0, 0, 'forces'), null);
  essai.brancher(0, true);
  assert.deepEqual(forces(), [1, 0, 0]);
  attendre(1000);
  assert.deepEqual(forces(), [1, 0, 0]);
});
