// SPDX-License-Identifier: GPL-3.0-or-later
//
// Ce que toutes les extensions du dépôt respectent, et l'accord entre interface.json (que
// l'éditeur vérifie aussi), la fausse api et la documentation.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { creerFausseApi } from './fausse-api.mjs';

const RACINE = new URL('../', import.meta.url);
const lire = (nom) => readFileSync(new URL(nom, RACINE), 'utf8');
const CATALOGUE = JSON.parse(lire('catalogue.json'));
const INTERFACE = JSON.parse(lire('interface.json'));
const TAILLE_MAX = 256 * 1024;

test('un dossier par extension, tous dans le catalogue', () => {
  assert.deepEqual(
    readdirSync(new URL('extensions/', RACINE)).sort(),
    CATALOGUE.map((e) => e.id).sort(),
  );
});

for (const { id, nom, utile = {} } of CATALOGUE) {
  test(`${id} : un seul fichier, le nom et l’utilité du catalogue, un README`, async () => {
    assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    const chemin = `extensions/${id}/extension.mjs`;
    const { default: extension } = await import(new URL(chemin, RACINE));
    assert.equal(extension.interface, INTERFACE.version);
    assert.equal(extension.nom, nom);
    assert.deepEqual(extension.utile ?? {}, utile);
    assert.equal(typeof extension.demarrer, 'function');
    const code = lire(chemin);
    assert.ok(Buffer.byteLength(code) <= TAILLE_MAX);
    assert.doesNotMatch(code, /^\s*import\b/m, 'aucun import : l’extension tient dans un fichier');
    assert.ok(existsSync(new URL(`extensions/${id}/README.md`, RACINE)));
  });
}

test('la fausse api et la documentation ont tout ce que dit interface.json', async () => {
  const api = creerFausseApi();
  api.essai.poserCarte({});
  api.lien = await api.radio.connecter(api.radio.adresseCarte);
  const doc = lire('docs/interface.md');
  for (const partie of ['radio', 'panneau', 'programme', 'lien']) {
    assert.deepEqual(Object.keys(api[partie]).sort(), INTERFACE[partie], partie);
    for (const nom of INTERFACE[partie]) assert.ok(doc.includes(`${partie}.${nom}`), nom);
  }
  for (const type of INTERFACE.controles) assert.ok(doc.includes(`type: '${type}'`), type);
  assert.ok(doc.includes(`interface: ${INTERFACE.version}`));
});

test('le premier exemple de la documentation marche', async () => {
  const [, code] = /```js\n(export default[\s\S]*?)```/.exec(lire('docs/interface.md'));
  const { default: extension } = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  );
  const api = creerFausseApi();
  extension.demarrer(api);
  await api.essai.agir('t', 25);
  assert.deepEqual(
    api.essai.annonces.map((octets) => [...octets]),
    [
      [2, 0xff, 20],
      [2, 0xff, 25],
    ],
  );
});
