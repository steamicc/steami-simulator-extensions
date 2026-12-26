// SPDX-License-Identifier: GPL-3.0-or-later
//
// docs/interface.md : chacun de ses codes est exécuté tel qu'il est écrit. Les extensions entières
// ont aussi leur essai ici, et les numéros des programmes sont ceux de la norme.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
const ESSAIS = JS.filter(({ code }) => code.startsWith('import '));
const EXTRAITS = JS.filter((bloc) => !ENTIERES.includes(bloc) && !ESSAIS.includes(bloc));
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

// À côté de la première extension et des fichiers que la page dit de copier, avec sa commande.
test('le fichier d’essai de la page marche tel quel', (t) => {
  assert.equal(ESSAIS.length, 1);
  const dossier = mkdtempSync(join(tmpdir(), 'essai-extension-'));
  t.after(() => rmSync(dossier, { recursive: true }));
  writeFileSync(join(dossier, 'extension.mjs'), ENTIERES[0].code);
  writeFileSync(join(dossier, 'extension.test.mjs'), ESSAIS[0].code);
  const copies = ['fausse-api.mjs', 'fausse-jacdac.mjs', 'servicesJacdac.json', 'LICENSE-jacdac'];
  for (const nom of copies) {
    assert.ok(texte.includes(`\`${nom}\``) || texte.includes(`outils/${nom}\``), nom);
    copyFileSync(new URL(nom, import.meta.url), join(dossier, nom));
  }
  assert.match(texte, /^node --test$/m);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // un essai dans un essai
  const { status, stdout } = spawnSync(process.execPath, ['--test'], {
    ...{ cwd: dossier, env, encoding: 'utf8' },
  });
  assert.equal(status, 0, stdout);
  assert.match(stdout, /pass 1\b/);
});

test('le thermomètre Jacdac : le programme lit ce que règle l’élève', async () => {
  const { essai } = await demarrer('Thermomètre Jacdac');
  assert.equal(essai.lire(0, 0, 'temperature'), 20);
  await essai.agir('t', -4.5);
  assert.equal(essai.lire(0, 0, 'temperature'), -4.5);
  // Rebranché, il redonne ce que le curseur montre.
  essai.brancher(0, false);
  essai.brancher(0, true);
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

// Le bouton de « Un bouton à garder appuyé », avec une horloge et un minuteur simulés.
test('le bouton : un « hold » toutes les 500 ms, même après un retard, puis « up »', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const { code } = ENTIERES.find((e) => e.code.includes("type: 'touche'"));
  const extension = await importer(code);
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  const recus = () =>
    essai.evenements
      .splice(0)
      .map(({ nom, valeur }) => (valeur === undefined ? nom : [nom, valeur]));
  const etat = () => [essai.lire(0, 0, 'pressure'), essai.lire(0, 0, 'pressed')];

  await essai.agir('appui', true);
  assert.deepEqual([recus(), etat()], [['down'], [1, true]]);
  t.mock.timers.tick(499);
  assert.deepEqual(recus(), []);
  t.mock.timers.tick(501);
  assert.deepEqual(recus(), [
    ['hold', 500],
    ['hold', 1000],
  ]);
  await essai.agir('appui', false);
  assert.deepEqual([recus(), etat()], [[['up', 1000]], [0, false]]);
  t.mock.timers.tick(5000);
  assert.deepEqual(recus(), []);

  // La page est bloquée : l'horloge avance, le minuteur non.
  await essai.agir('appui', true);
  t.mock.timers.setTime(Date.now() + 1801);
  await essai.agir('appui', false);
  assert.deepEqual(recus(), ['down', ['hold', 500], ['hold', 1000], ['hold', 1500], ['up', 1801]]);

  // L'ordinateur se met en veille une heure : les 20 derniers seulement.
  await essai.agir('appui', true);
  t.mock.timers.setTime(Date.now() + 3600000);
  await essai.agir('appui', false);
  const [bas, ...suite] = recus();
  assert.equal(bas, 'down');
  assert.deepEqual(suite.pop(), ['up', 3600000]);
  assert.deepEqual(
    suite,
    Array.from({ length: 20 }, (_, i) => ['hold', 3590500 + 500 * i]),
  );

  // Débranché pendant l'appui, puis rebranché : toujours appuyé.
  await essai.agir('appui', true);
  essai.brancher(0, false);
  essai.brancher(0, true);
  assert.deepEqual(etat(), [1, true]);
  await essai.agir('appui', false);
  assert.deepEqual(etat(), [0, false]);
});

// Nommer KeycapButton branche aussi le bouton du kit A : KeycapButton() peut écouter l'autre.
test('le bouton : son programme choisit entre lui et celui du kit A', () => {
  const [, section] = /\n### Un bouton à garder appuyé\n([\s\S]*?)\n### /.exec(texte);
  const [, programme] = /```python\n([\s\S]*?)```/.exec(section) ?? [];
  assert.match(programme ?? '', /= KeycapButton\.choose\("/);
});

// Le service que l'extrait « Un service à soi » décrit, comme une ligne de la table.
function serviceASoi() {
  const { code } = EXTRAITS.find((e) => e.code.includes('classe: 0x'));
  const service = { surEcriture() {}, surCommande() {}, changer() {}, envoyer() {} };
  let lu;
  const jacdac = {
    brancher({ services }) {
      [lu] = services;
      return { services: [service] };
    },
  };
  new Function('jacdac', code)(jacdac);
  const lignes = (paquets, genre) =>
    Object.entries(paquets).map(([nom, p]) => [genre(p), nom, p.numero, p.format]);
  return [
    lu.classe,
    [
      ...lignes(lu.registres, (r) => (r.ecriture ? 'rw' : 'ro')),
      ...lignes(lu.commandes, () => 'command'),
      ...lignes(lu.evenements, () => 'event'),
    ],
  ];
}

// CLASS et les numéros des registres et des commandes : 0x1421BAC7, get(0x101), set(0x02).
test('les programmes : des classes et des numéros de la norme', () => {
  const programmes = blocs('python').filter(({ code }) => code.includes('(Service)'));
  assert.ok(programmes.length >= 2);
  const parClasse = new Map([...Object.values(TABLE.services), serviceASoi()]);
  for (const { code, ligne } of programmes) {
    const [, classe] = /CLASS = (0x[0-9A-F]{8})\n/i.exec(code);
    const lignes = parClasse.get(Number(classe));
    assert.ok(lignes, `ligne ${ligne} : ${classe}`);
    const genres = {
      get: ['ro', 'rw', 'const'],
      set: ['rw'],
      command: ['command'],
      code: ['event'],
    };
    const appels = [...code.matchAll(/(?:\.(get|set|command)\(|\b(code) == )(0x[0-9A-F]+)/g)].map(
      ([, appel, evenement, numero]) => [appel ?? evenement, numero],
    );
    assert.ok(appels.length > 0);
    for (const [appel, numero] of appels) {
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

// pack("<h", int(1 * 32767)) : à refaire avec une autre valeur, sans dépasser aux bornes du format.
test('les calculs du tableau des formats donnent ces octets, et tiennent aux bornes', () => {
  const lignes = [
    ...texte.matchAll(
      /^\| `([^`]+)` +\| `[^`]+` +\| `([^`]+)` +\| `pack\("<(\w)", int\((\S+) \* (\d+)\)\)`/gm,
    ),
  ];
  assert.ok(lignes.length >= 6);
  const TAILLES = { B: [1, false], H: [2, false], h: [2, true], I: [4, false], i: [4, true] };
  for (const [, format, octets, type, valeur, facteur] of lignes) {
    const [taille, signe] = TAILLES[type];
    const ecrit = Buffer.alloc(taille);
    ecrit[signe ? 'writeIntLE' : 'writeUIntLE'](Math.trunc(valeur * facteur), 0, taille);
    assert.equal(ecrit.toString('hex'), octets.replaceAll(' ', ''), `${format} ${valeur}`);
    const max = 2 ** (8 * taille - (signe ? 1 : 0)) - 1;
    if (/^(u0|i1)\./.test(format)) assert.ok(facteur <= max, `${format} : 1 déborde`);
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
