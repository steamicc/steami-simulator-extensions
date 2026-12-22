// SPDX-License-Identifier: GPL-3.0-or-later
//
// Le tutoriel docs/creer-une-extension.md : chacun de ses codes est exécuté tel qu'il est écrit, et
// le dernier est celui de modele/, sans ses commentaires.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { creerFausseApi } from './fausse-api.mjs';

const RACINE = new URL('../', import.meta.url);
const TUTORIEL = new URL('docs/creer-une-extension.md', RACINE);
const lire = (nom) => readFileSync(new URL(nom, RACINE), 'utf8');
const texte = readFileSync(TUTORIEL, 'utf8');
const blocs = (langage) =>
  [...texte.matchAll(new RegExp(`^\`\`\`${langage}\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map((b) => b[1]);
const ETAPES = blocs('js');
const PROGRAMMES = blocs('python');

const importer = async (code) =>
  (await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)).default;

async function demarrer(code) {
  const extension = await importer(code);
  assert.equal(extension.interface, 1);
  assert.equal(extension.nom, 'Station météo');
  const api = creerFausseApi();
  await extension.demarrer(api);
  return api;
}

const sansCommentaires = (code) =>
  code
    .split('\n')
    .map((ligne) => ligne.replace(/(^|\s+)(\/\/|#) .*$|^\/\/$/, ''))
    .filter((ligne) => ligne.trim() !== '')
    .join('\n');

const STATION = (valeur) => ({ nom: 'STATION', valeur });

test('le tutoriel a trois étapes et deux programmes', () => {
  assert.equal(ETAPES.length, 3);
  assert.equal(PROGRAMMES.length, 2);
});

test('étape 1 : une phrase dans le panneau, et la station annonce 20', async () => {
  const { essai } = await demarrer(ETAPES[0]);
  assert.equal(essai.controle('etat').texte, 'Il fait 20 °C.');
  assert.deepEqual(essai.valeurs, [STATION(20)]);
});

for (const [nom, code] of [
  ['étape 2', ETAPES[1]],
  ['étape 3', ETAPES[2]],
  ['modele/', lire('modele/extension.mjs')],
]) {
  test(`${nom} : le curseur change la valeur annoncée, sous zéro aussi`, async () => {
    const { essai } = await demarrer(code);
    await essai.agir('temperature', 21);
    await essai.agir('temperature', -10);
    assert.deepEqual(essai.valeurs, [STATION(20), STATION(21), STATION(-10)]);
  });
}

for (const [nom, code] of [
  ['étape 3', ETAPES[2]],
  ['modele/', lire('modele/extension.mjs')],
]) {
  test(`${nom} : la station affiche la réponse de la carte, pas celle d’une autre`, async () => {
    const { essai } = await demarrer(code);
    const texteDe = () => essai.controle('reponse').texte;
    essai.entendreValeur('AUTRE', 'Bonjour', { adresse: 'c0:ff:ff:ff:ff:ff' });
    assert.equal(texteDe(), 'La carte ne dit rien.');
    essai.entendreValeur('CARTE', 'Pas de gel');
    assert.equal(texteDe(), 'La carte dit : Pas de gel');
    essai.entendreValeur('CARTE', 'Gel !');
    assert.equal(texteDe(), 'La carte dit : Gel !');
  });
}

test('modele/ est la fin du tutoriel, avec des commentaires', () => {
  assert.equal(sansCommentaires(lire('modele/extension.mjs')), sansCommentaires(ETAPES[2]));
  assert.equal(sansCommentaires(lire('modele/programme.py')), sansCommentaires(PROGRAMMES[1]));
  assert.ok(existsSync(new URL('modele/README.md', RACINE)));
  assert.doesNotMatch(lire('modele/extension.mjs'), /^\s*import\b/m);
});

test('l’erreur de l’étape 4 est possible, et les liens du tutoriel existent', () => {
  assert.ok(ETAPES[2].includes('radio.annoncerValeur('));
  for (const [, lien] of texte.matchAll(/\]\((?!https:)([^)#]+)/g)) {
    assert.ok(existsSync(new URL(lien, TUTORIEL)), lien);
  }
});
