// SPDX-License-Identifier: GPL-3.0-or-later
//
// Ce que toutes les extensions du dépôt respectent, et l'accord entre interface.json (que
// l'éditeur vérifie aussi), la fausse api et la documentation.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { creerAir, creerFausseApi } from './fausse-api.mjs';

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

// Chacune a sa version : une extension de l'interface 1 marche encore, sans changement. À partir de
// la 2, elle dit ses branchements, et le catalogue les répète pour le menu de l'éditeur.
function verifierVersion(extension, { branchements }) {
  const { interface: version } = extension;
  assert.ok(Number.isInteger(version) && version >= 1, `interface ${version}`);
  assert.ok(version <= INTERFACE.version, `interface ${version}, ${INTERFACE.version} au plus`);
  if (version === 1) {
    assert.equal(extension.branchements, undefined, 'l’interface 1 n’a pas de branchements');
    assert.equal(branchements, undefined, 'catalogue.json : l’interface 1 n’a pas de branchements');
    return;
  }
  assert.ok(extension.branchements?.length > 0, 'branchements manque');
  assert.deepEqual(extension.branchements, branchements, 'branchements de catalogue.json');
  for (const nom of branchements) assert.ok(INTERFACE.branchements.includes(nom), nom);
}

test('la version et les branchements d’une extension', () => {
  const radio = { interface: 2, branchements: ['radio'] };
  verifierVersion({ interface: 1 }, {});
  verifierVersion(radio, { branchements: ['radio'] });
  verifierVersion({ interface: 2, branchements: ['jacdac'] }, { branchements: ['jacdac'] });
  for (const [extension, entree, motif] of [
    [{}, {}, /interface undefined/],
    [{ ...radio, interface: 3 }, { branchements: ['radio'] }, /interface 3, 2 au plus/],
    [{ interface: 1 }, { branchements: ['radio'] }, /catalogue.json : l’interface 1/],
    [{ ...radio, interface: 1 }, {}, /^AssertionError.*l’interface 1/],
    [{ interface: 2 }, {}, /branchements manque/],
    [radio, {}, /branchements de catalogue/],
    [radio, { branchements: ['radio', 'jacdac'] }, /branchements de catalogue/],
    [{ interface: 2, branchements: ['wifi'] }, { branchements: ['wifi'] }, /wifi/],
  ]) {
    assert.throws(() => verifierVersion(extension, entree), motif);
  }
});

for (const { id, nom, utile = {}, ...reste } of CATALOGUE) {
  test(`${id} : un seul fichier, le nom et l’utilité du catalogue, un README`, async () => {
    assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    const chemin = `extensions/${id}/extension.mjs`;
    const { default: extension } = await import(new URL(chemin, RACINE));
    verifierVersion(extension, reste);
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
  const api = creerFausseApi({ branchements: INTERFACE.branchements });
  api.essai.poserCarte({});
  api.lien = await api.radio.connecter(api.radio.adresseCarte);
  api.module = api.jacdac.brancher({ services: ['servo'] });
  [api.service] = api.module.services;
  assert.deepEqual(INTERFACE.branchements, ['jacdac', 'radio']);
  const doc = lire('docs/interface.md');
  for (const partie of ['radio', 'panneau', 'programme', 'lien', 'jacdac', 'module', 'service']) {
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
  assert.deepEqual(api.essai.valeurs, [
    { nom: 'THERMO', valeur: 20 },
    { nom: 'THERMO', valeur: 25 },
  ]);
});

// Les octets sont ceux de radio.advertise() de la bibliothèque steami, que l'éditeur compare aussi.
test('les valeurs : la fausse api annonce les octets de interface.json, et les relit', () => {
  for (const { nom, valeur, octets } of INTERFACE.valeurs) {
    const api = creerFausseApi();
    api.radio.annoncerValeur(nom, valeur);
    assert.equal(
      Buffer.from(api.essai.annonces.at(-1)).toString('hex'),
      octets,
      `${nom} ${valeur}`,
    );
    api.radio.arreterAnnonce();
    const lues = [];
    api.radio.ecouterValeurs((lue) => lues.push(lue));
    api.essai.entendre(Uint8Array.from(Buffer.from(octets, 'hex')));
    assert.deepEqual(lues, [{ ...api.essai.valeurs.at(-1), rssi: -75, deLaCarte: true }]);
  }
});

test('les valeurs : deux appareils s’entendent, et un changement est dit une fois', () => {
  const air = creerAir();
  const [a, b] = [creerFausseApi({ air }), creerFausseApi({ air, adresseCarte: 'x' })];
  const lues = [];
  b.radio.ecouterValeurs(({ nom, valeur, deLaCarte }) => lues.push([nom, valeur, deLaCarte]));
  a.radio.ecouterValeurs(() => {});
  a.radio.annoncerValeur('A', 1);
  a.radio.annoncerValeur('A', 1);
  a.radio.annoncerValeur('A', 'é');
  b.essai.entendreValeur('CARTE', -5, { rssi: -60 });
  b.essai.entendreValeur('CARTE', -5, { rssi: -60 });
  b.essai.entendreValeur('CARTE', null);
  b.essai.entendre(Uint8Array.of(2, 0xff, 1));
  assert.deepEqual(lues, [
    ['A', 1, false],
    ['A', 'é', false],
    ['CARTE', -5, true],
    ['CARTE', null, true],
  ]);
  assert.deepEqual(a.essai.valeurs, [
    { nom: 'A', valeur: 1 },
    { nom: 'A', valeur: 'é' },
  ]);
  for (const { essai } of [a, b]) essai.fermer();
});

test('les valeurs : ce qui est refusé', async () => {
  const { radio, essai } = creerFausseApi();
  for (const [nom, valeur, message] of [
    ['', 1, /donner un nom/],
    ['S', undefined, /un nombre ou un texte, pas undefined/],
    ['S', NaN, /pas NaN/],
    ['S', 32768, /de -32768 à 32767/],
    ['N'.repeat(26), 1, /le nom fait 26 octets, 25 au plus/],
    ['S', 'x'.repeat(26), /le nom et le texte font 27 octets, 26 au plus/],
  ]) {
    assert.throws(() => radio.annoncerValeur(nom, valeur), message);
  }
  radio.annoncerValeur('S', 1);
  await assert.rejects(
    radio.scanner(() => {}),
    /ne vont pas avec/,
  );
  await radio.arreterAnnonce();
  await radio.scanner(() => {});
  assert.throws(() => radio.ecouterValeurs(() => {}), /ne vont pas avec/);
  await radio.arreterScan();
  radio.ecouterValeurs(() => {});
  await assert.rejects(radio.annoncer(Uint8Array.of(1, 9)), /ne vont pas avec/);
  essai.fermer();
});
