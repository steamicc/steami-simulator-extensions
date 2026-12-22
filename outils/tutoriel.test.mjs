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

// Ce que radio.value('STATION') de la bibliothèque steami lit : le nom (bloc 0x09), puis un entier
// signé d'un octet (bloc 0xff).
function valeur(annonce) {
  const octets = Buffer.from(annonce);
  const nom = octets.subarray(2, 1 + octets[0]);
  assert.equal(octets[1], 0x09);
  assert.equal(nom.toString(), 'STATION');
  const reste = octets.subarray(1 + octets[0]);
  assert.deepEqual([...reste.subarray(0, 2)], [2, 0xff]);
  assert.equal(reste.length, 3);
  return reste.readInt8(2);
}

// L'annonce de radio.advertise('CARTE', n, size=1).
const carte = (n) => Uint8Array.of(6, 0x09, ...Buffer.from('CARTE'), 2, 0xff, n);

const sansCommentaires = (code) =>
  code
    .split('\n')
    .map((ligne) => ligne.replace(/(^|\s+)(\/\/|#) .*$|^\/\/$/, ''))
    .filter((ligne) => ligne.trim() !== '')
    .join('\n');

test('le tutoriel a quatre étapes et deux programmes', () => {
  assert.equal(ETAPES.length, 4);
  assert.equal(PROGRAMMES.length, 2);
});

test('étape 1 : une phrase dans le panneau, rien à la radio', async () => {
  const { essai } = await demarrer(ETAPES[0]);
  assert.equal(essai.controle('etat').texte, 'Il fait 20 °C.');
  assert.equal(essai.annonces.length, 0);
});

test('étape 2 : la station annonce 20', async () => {
  const { essai } = await demarrer(ETAPES[1]);
  assert.deepEqual(essai.annonces.map(valeur), [20]);
});

test('étape 3 : le curseur change l’annonce, sous zéro aussi', async () => {
  const { essai } = await demarrer(ETAPES[2]);
  await essai.agir('temperature', 21);
  await essai.agir('temperature', -10);
  assert.deepEqual(essai.annonces.map(valeur), [20, 21, -10]);
});

for (const [nom, code] of [
  ['étape 4', ETAPES[3]],
  ['modele/', lire('modele/extension.mjs')],
]) {
  test(`${nom} : la station écoute la carte, puis annonce de nouveau`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { essai } = await demarrer(code);
    const texteDe = () => essai.controle('reponse').texte;
    const ecouter = async (...entendues) => {
      const fin = essai.agir('ecouter');
      // Un second appui, et le curseur pendant l'écoute : la station ne s'arrête pas.
      await essai.agir('ecouter');
      await essai.agir('temperature', -5);
      assert.equal(texteDe(), 'Écoute…');
      const avant = essai.annonces.length;
      for (const entendue of entendues) essai.entendre(...entendue);
      await new Promise(setImmediate);
      t.mock.timers.tick(2000);
      await fin;
      assert.equal(essai.annonces.length, avant + 1);
      assert.equal(valeur(essai.annonces.at(-1)), -5);
      return texteDe();
    };
    assert.equal(await ecouter(), 'Aucune réponse de la carte.');
    const autre = { adresse: 'c0:ff:ff:ff:ff:ff' };
    assert.equal(await ecouter([carte(1), autre]), 'Aucune réponse de la carte.');
    assert.equal(await ecouter([carte(1)], [carte(0), autre]), 'La carte signale du gel.');
    assert.equal(await ecouter([carte(0)]), 'La carte : pas de gel.');
  });
}

test('modele/ est la fin du tutoriel, avec des commentaires', () => {
  assert.equal(sansCommentaires(lire('modele/extension.mjs')), sansCommentaires(ETAPES[3]));
  assert.equal(sansCommentaires(lire('modele/programme.py')), sansCommentaires(PROGRAMMES[1]));
  assert.ok(existsSync(new URL('modele/README.md', RACINE)));
  assert.doesNotMatch(lire('modele/extension.mjs'), /^\s*import\b/m);
});

test('l’erreur de l’étape 5 est possible, et les liens du tutoriel existent', () => {
  assert.ok(ETAPES[3].includes('radio.annoncer('));
  for (const [, lien] of texte.matchAll(/\]\((?!https:)([^)#]+)/g)) {
    assert.ok(existsSync(new URL(lien, TUTORIEL)), lien);
  }
});
