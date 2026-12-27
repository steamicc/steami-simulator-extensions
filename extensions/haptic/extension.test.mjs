// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

function poser(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  return {
    essai,
    vibrer: (...octets) => essai.commander(0, 0, 'vibrate', Uint8Array.from(octets)),
    force: () => (essai.controle('force').repos ? 'repos' : essai.controle('force').valeur),
    derniere: () => essai.controle('derniere').texte,
    attendre: (ms) => t.mock.timers.tick(ms),
  };
}

test('le module, au repos', (t) => {
  const { essai, force, derniere } = poser(t);
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Haptic', produit: 837852806, appareils: 1, branche: true },
      services: ['vibrationmotor'],
    },
  ]);
  assert.deepEqual([force(), derniere()], ['repos', 'Pas encore de vibration.']);
});

test('une vibration : sa force, sa durée, puis le repos', (t) => {
  const { vibrer, force, derniere, attendre } = poser(t);
  vibrer(25, 128); // Haptic().vibrate(200, 50)
  assert.equal(force(), 50);
  assert.equal(derniere(), 'Dernière vibration : 200 ms à 50 %.');
  attendre(199);
  assert.equal(force(), 50);
  attendre(1);
  assert.equal(force(), 'repos');
  assert.equal(derniere(), 'Dernière vibration : 200 ms à 50 %.');
});

test('plusieurs étapes : l’une après l’autre, une force de 0 est une pause', (t) => {
  const { vibrer, force, derniere, attendre } = poser(t);
  vibrer(255, 255, 10, 0, 10, 128);
  assert.equal(derniere(), 'Dernière vibration : 2200 ms à 100 %.');
  attendre(2040);
  assert.equal(force(), 'repos');
  attendre(80);
  assert.equal(force(), 50);
  attendre(80);
  assert.equal(force(), 'repos');
});

test('une nouvelle commande remplace la vibration, une commande vide l’arrête', (t) => {
  const { vibrer, force, derniere, attendre } = poser(t);
  vibrer(250, 255);
  attendre(1000);
  vibrer(250, 51);
  attendre(1500);
  assert.equal(force(), 20, 'la fin de la première ne l’arrête pas');
  vibrer();
  assert.equal(force(), 'repos');
  assert.equal(derniere(), 'Dernière vibration : 2000 ms à 20 %.');
});

test('débranché : il s’arrête, et ne reprend pas une fois rebranché', (t) => {
  const { essai, vibrer, force, attendre } = poser(t);
  vibrer(250, 255, 250, 255);
  essai.brancher(0, false);
  assert.equal(force(), 'repos');
  essai.brancher(0, true);
  attendre(2500);
  assert.equal(force(), 'repos');
});
