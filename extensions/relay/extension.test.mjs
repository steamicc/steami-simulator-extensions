// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  return {
    essai,
    contact: () => essai.controle('contact').texte.split(' :')[0],
    actif: () => essai.lire(0, 0, 'active'),
  };
}

test('le module, son contact ouvert', () => {
  const { essai, contact, actif } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Relay', produit: 830413461, appareils: 1, branche: true },
      services: ['relay'],
    },
  ]);
  assert.deepEqual([contact(), actif()], ['Contact ouvert', false]);
});

test('le programme ferme le contact, puis l’ouvre', () => {
  const { essai, contact } = poser();
  essai.ecrire(0, 0, 'active', true);
  assert.equal(contact(), 'Contact fermé');
  essai.ecrire(0, 0, 'active', false);
  assert.equal(contact(), 'Contact ouvert');
});

test('débranché : le contact s’ouvre, et reste ouvert une fois rebranché', () => {
  const { essai, contact, actif } = poser();
  essai.ecrire(0, 0, 'active', true);
  essai.brancher(0, false);
  assert.equal(contact(), 'Contact ouvert');
  essai.brancher(0, true);
  assert.deepEqual([contact(), actif()], ['Contact ouvert', false]);
});
