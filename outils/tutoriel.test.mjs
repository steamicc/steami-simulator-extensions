// SPDX-License-Identifier: GPL-3.0-or-later
//
// Les tutoriels docs/creer-une-extension.md et docs/creer-un-module-jacdac.md : chacun de leurs codes
// est exécuté tel qu'il est écrit, et le dernier est celui de modele/ ou de modele-jacdac/, sans ses
// commentaires.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { creerFausseApi } from './fausse-api.mjs';

const RACINE = new URL('../', import.meta.url);
const TUTORIEL = 'docs/creer-une-extension.md';
const lire = (nom) => readFileSync(new URL(nom, RACINE), 'utf8');
const texte = lire(TUTORIEL);
const blocs = (page, langage) =>
  [...page.matchAll(new RegExp(`^\`\`\`${langage}\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map((b) => b[1]);
const ETAPES = blocs(texte, 'js');
const PROGRAMMES = blocs(texte, 'python');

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

// Les titres d'une page, comme GitHub les écrit dans une adresse.
const ancres = (page) =>
  [...page.matchAll(/^#+ (.*)$/gm)].map(([, titre]) =>
    titre
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s/g, '-'),
  );
function verifierLiens(nom) {
  const page = new URL(nom, RACINE);
  const liens = [...lire(nom).matchAll(/\]\((?!https:)([^)#]*)(?:#([^)]+))?\)/g)];
  assert.ok(liens.length > 0);
  for (const [, chemin, ancre] of liens) {
    const cible = chemin === '' ? page : new URL(chemin, page);
    assert.ok(existsSync(cible), chemin);
    if (ancre) assert.ok(ancres(readFileSync(cible, 'utf8')).includes(ancre), `${chemin}#${ancre}`);
  }
}

test('l’erreur de l’étape 4 est possible, et les liens du tutoriel existent', () => {
  assert.ok(ETAPES[2].includes('radio.annoncerValeur('));
  verifierLiens(TUTORIEL);
});

// --- docs/creer-un-module-jacdac.md ---------------------------------------------------

const JACDAC = 'docs/creer-un-module-jacdac.md';
const pageJacdac = lire(JACDAC);
const MODULES = blocs(pageJacdac, 'js');
const MODELE_JACDAC = lire('modele-jacdac/extension.mjs');

async function brancher(code) {
  const extension = await importer(code);
  assert.equal(extension.interface, 2);
  assert.equal(extension.nom, 'Humidité du sol');
  assert.deepEqual(extension.branchements, ['jacdac']);
  const { essai, ...api } = creerFausseApi(extension);
  await extension.demarrer(api);
  assert.deepEqual(
    essai.modules.map(({ nom, services }) => [nom, services]),
    [['Humidité du sol', ['soilmoisture']]],
  );
  // Comme le programme : en %, arrondi. null : pas de réponse.
  const humidite = () => {
    const lue = essai.lire(0, 0, 'moisture');
    return lue === null ? null : Math.round(lue * 100);
  };
  return { essai, humidite };
}

test('module Jacdac : trois étapes et un programme', () => {
  assert.equal(MODULES.length, 3);
  assert.equal(blocs(pageJacdac, 'python').length, 1);
});

test('module Jacdac, étape 1 : le programme lit 40 %', async () => {
  const { essai, humidite } = await brancher(MODULES[0]);
  assert.equal(essai.controle('etat').texte, 'Le sol est à 40 %.');
  assert.equal(humidite(), 40);
});

for (const [nom, code] of [
  ['étape 2', MODULES[1]],
  ['étape 3', MODULES[2]],
  ['modele-jacdac/', MODELE_JACDAC],
]) {
  test(`module Jacdac, ${nom} : le programme lit le curseur, rebranché aussi`, async () => {
    const { essai, humidite } = await brancher(code);
    assert.equal(essai.controle('humidite').valeur, 40);
    assert.equal(humidite(), 40);
    for (const valeur of [0, 100, 20]) {
      await essai.agir('humidite', valeur);
      assert.equal(humidite(), valeur);
    }
    essai.brancher(0, false);
    assert.equal(humidite(), null);
    essai.brancher(0, true);
    assert.equal(humidite(), 20);
  });
}

for (const [nom, code] of [
  ['étape 3', MODULES[2]],
  ['modele-jacdac/', MODELE_JACDAC],
]) {
  test(`module Jacdac, ${nom} : « Arroser » fait monter l’humidité peu à peu`, async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    const { essai, humidite } = await brancher(code);
    const attendre = (fois) => {
      for (let i = 0; i < fois; i++) t.mock.timers.tick(200);
      assert.equal(essai.controle('humidite').valeur, humidite());
      return humidite();
    };
    await essai.agir('humidite', 20);
    await essai.agir('arroser');
    assert.equal(attendre(0), 20);
    assert.equal(attendre(1), 21);
    assert.equal(attendre(9), 30);
    // Un appui pendant l'arrosage le recommence, sans aller plus vite.
    await essai.agir('arroser');
    assert.equal(attendre(1), 31);
    assert.equal(attendre(100), 50);
    // Pas plus de 100 %.
    await essai.agir('humidite', 95);
    await essai.agir('arroser');
    assert.equal(attendre(100), 100);
    // Débranché, le module est muet, mais la terre se mouille quand même.
    await essai.agir('humidite', 0);
    await essai.agir('arroser');
    essai.brancher(0, false);
    t.mock.timers.tick(20 * 200);
    assert.equal(humidite(), null);
    essai.brancher(0, true);
    assert.equal(attendre(0), 20);
  });
}

test('modele-jacdac/ est la fin du tutoriel, avec des commentaires', () => {
  assert.equal(sansCommentaires(MODELE_JACDAC), sansCommentaires(MODULES[2]));
  const [programme] = blocs(pageJacdac, 'python');
  assert.equal(sansCommentaires(lire('modele-jacdac/programme.py')), sansCommentaires(programme));
  assert.ok(existsSync(new URL('modele-jacdac/README.md', RACINE)));
  assert.doesNotMatch(MODELE_JACDAC, /^\s*import\b/m);
});

test('module Jacdac : les numéros du programme et de la page sont ceux de la norme', () => {
  const { soilmoisture, waterlevel, distance } = JSON.parse(
    lire('outils/servicesJacdac.json'),
  ).services;
  const [classe, lignes] = soilmoisture;
  const [programme] = blocs(pageJacdac, 'python');
  assert.equal(Number(/CLASS = (0x[0-9A-F]+)$/m.exec(programme)[1]), classe);
  const [genre, , numero, format] = lignes.find(([, nom]) => nom === 'moisture');
  assert.deepEqual([genre, format], ['ro', 'u0.16']);
  assert.deepEqual(
    [...programme.matchAll(/\.get\((\w+)\)/g)].map(([, lu]) => Number(lu)),
    [numero],
  );
  assert.ok(pageJacdac.includes(`\`${classe}\``));
  assert.ok(pageJacdac.includes(`\`${numero}\``));
  const level = waterlevel[1].find(([, nom]) => nom === 'level');
  assert.deepEqual(level.slice(2, 4), [numero, format]);
  const mesure = distance[1].find(([, nom]) => nom === 'distance');
  assert.deepEqual(mesure.slice(2, 4), [numero, 'u16.16']);
});

test('module Jacdac : les liens de la page existent, et on la trouve', () => {
  verifierLiens(JACDAC);
  for (const page of [TUTORIEL, 'docs/interface.md', 'README.md']) {
    assert.ok(lire(page).includes('creer-un-module-jacdac.md'), page);
    verifierLiens(page);
  }
});
