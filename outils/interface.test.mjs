// SPDX-License-Identifier: GPL-3.0-or-later
//
// docs/interface.md : chacun de ses codes est exécuté tel qu'il est écrit. Les extensions entières
// ont aussi leur essai ici, et les numéros des programmes sont ceux de la norme.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { creerFausseApi } from './fausse-api.mjs';

const DOC = new URL('../docs/interface.md', import.meta.url);
const texte = readFileSync(DOC, 'utf8');
const TABLE = JSON.parse(readFileSync(new URL('servicesJacdac.json', import.meta.url), 'utf8'));
const INTERFACE = JSON.parse(readFileSync(new URL('../interface.json', import.meta.url), 'utf8'));

const blocs = (langage) =>
  [...texte.matchAll(new RegExp(`^\`\`\`${langage}\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map((b) => ({
    code: b[1],
    ligne: texte.slice(0, b.index).split('\n').length + 1,
  }));
const importer = async (code) =>
  (await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)).default;

const JS = blocs('js');
const ENTIERES = JS.filter(({ code }) => code.startsWith('export default'));
const EXTRAITS = JS.filter(({ code }) => !code.startsWith('export default'));
const PANNEAU = EXTRAITS.find(({ code }) => code.startsWith('panneau.decrire(['));

// L'extension entière de ce nom, dans la documentation.
async function extensionDe(nom) {
  const lues = await Promise.all(ENTIERES.map(({ code }) => importer(code)));
  const trouvee = lues.find((e) => e.nom === nom && e.interface === 2);
  assert.ok(trouvee, nom);
  return trouvee;
}
async function demarrer(nom) {
  const extension = await extensionDe(nom);
  const api = creerFausseApi(extension);
  await extension.demarrer(api);
  return api;
}

for (const { code, ligne } of ENTIERES) {
  test(`docs/interface.md:${ligne} : l’extension démarre`, async () => {
    const extension = await importer(code);
    const api = creerFausseApi(extension);
    await extension.demarrer(api);
    api.essai.fermer();
  });
}

// Un extrait se sert de ce que le texte a déjà montré : les contrôles du panneau, une connexion, un
// module avec un servo, l'extension dont il parle.
const AsyncFunction = (async () => {}).constructor;
async function executer(code) {
  const api = creerFausseApi({ branchements: ['radio', 'jacdac'] });
  api.essai.poserCarte({
    '181a': { '2a6e': { ...{ lire: true, ecrire: true, suivre: true }, valeur: Uint8Array.of(1) } },
  });
  const noms = {
    ...{ api, assert, creerFausseApi, changerGroupe() {} },
    ...{ radio: api.radio, panneau: api.panneau, programme: api.programme, jacdac: api.jacdac },
    console: { log() {} },
    setTimeout: (fn) => setTimeout(fn),
    extension: await importer(ENTIERES[0].code),
  };
  if (code !== PANNEAU.code) {
    new Function('panneau', PANNEAU.code)(api.panneau);
    noms.lien = await api.radio.connecter(api.radio.adresseCarte);
    noms.module = api.jacdac.brancher({ services: ['servo'] });
    [noms.servo] = noms.module.services;
  }
  if (code.includes('essai.ecrire')) noms.extension = await extensionDe('Servo');
  // Entre accolades : un extrait peut donner un de ces noms à autre chose.
  await new AsyncFunction(...Object.keys(noms), `{ ${code} }`)(...Object.values(noms));
  await new Promise((r) => setTimeout(r));
  api.essai.fermer();
}
for (const { code, ligne } of EXTRAITS) {
  test(`docs/interface.md:${ligne} : l’extrait s’exécute`, () => executer(code));
}

test('le thermomètre Jacdac : le programme lit ce que règle l’élève', async () => {
  const { essai } = await demarrer('Thermomètre Jacdac');
  assert.equal(essai.lire(0, 0, 'temperature'), 20);
  await essai.agir('t', -4.5);
  assert.equal(essai.lire(0, 0, 'temperature'), -4.5);
});

test('le servo : l’aiguille suit le programme, et se repose quand il est débranché', async () => {
  const { essai } = await demarrer('Servo');
  const bras = () => [essai.controle('bras').valeur, essai.controle('bras').repos];
  assert.deepEqual(bras(), [0, true]);
  essai.ecrire(0, 0, 'angle', 45.5);
  essai.ecrire(0, 0, 'enabled', true);
  assert.deepEqual(bras(), [45.5, false]);
  essai.brancher(0, false);
  assert.deepEqual(bras(), [45.5, true]);
  essai.brancher(0, true);
  assert.deepEqual(bras(), [0, true]);
});

// CLASS et les numéros des registres et des commandes : 0x1421BAC7, get(0x101), set(0x02).
test('les programmes : des classes et des numéros de la norme', () => {
  const programmes = blocs('python').filter(({ code }) => code.includes('(Service)'));
  assert.ok(programmes.length >= 2);
  const parClasse = new Map(Object.values(TABLE.services));
  for (const { code, ligne } of programmes) {
    const [, classe] = /CLASS = (0x[0-9A-F]{8})\n/.exec(code);
    const lignes = parClasse.get(Number(classe));
    assert.ok(lignes, `ligne ${ligne} : ${classe}`);
    const genres = { get: ['ro', 'rw', 'const'], set: ['rw'], command: ['command'] };
    const appels = [...code.matchAll(/\.(get|set|command)\((0x[0-9A-F]+)/g)];
    assert.ok(appels.length > 0);
    for (const [, appel, numero] of appels) {
      assert.ok(
        lignes.some(([genre, , n]) => genres[appel].includes(genre) && n === Number(numero)),
        `ligne ${ligne} : ${appel}(${numero})`,
      );
    }
  }
});

test('le tableau des formats donne les octets de interface.json', () => {
  const lignes = [...texte.matchAll(/^\| `([^`]+)` +\| `([^`]+)` +\| `([0-9a-f ]+)` +\|/gm)];
  assert.ok(lignes.length >= 10);
  for (const [, format, valeur, octets] of lignes) {
    const exemple = INTERFACE.formats.find(
      (e) =>
        e.format === format &&
        JSON.stringify(e.valeur) === JSON.stringify(JSON.parse(valeur.replaceAll("'", '"'))),
    );
    assert.equal(octets.replaceAll(' ', ''), exemple?.octets, `${format} ${valeur}`);
  }
});

test('les liens de la page existent', () => {
  for (const [, lien] of texte.matchAll(/\]\((?!https:)([^)]+)\)/g)) {
    const [chemin, ancre] = lien.split('#');
    if (chemin) assert.ok(existsSync(new URL(chemin, DOC)), lien);
    else {
      const ancres = [...texte.matchAll(/^#+ (.+)$/gm)].map(([, titre]) =>
        titre
          .toLowerCase()
          .replace(/[^\p{L}\p{N} -]/gu, '')
          .replaceAll(' ', '-'),
      );
      assert.ok(ancres.includes(ancre), lien);
    }
  }
});
