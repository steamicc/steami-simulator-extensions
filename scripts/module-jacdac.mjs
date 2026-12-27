// SPDX-License-Identifier: GPL-3.0-or-later
//
// Writes the extension of a Jacdac sensor from the catalogue of Jacdac, as scripts/jacdac_services.py
// writes its driver in the two libraries:
//
//   npm run new-sensor -- PhSensor --product 931094303 --measures "le pH du liquide" --method ph
//
// PhSensor: the class of the library. --measures: what it measures, in French, with its article.
// --method: the method of the class, when it is not named as the register. --range min,max,start[,step]:
// the slider, when the unit does not tell it (RANGES) or for another one. --devices and --services: the
// files of the catalogue, instead of downloading them.
//
// It writes extensions/<id>/ (the extension, its test, its README) and adds the extension to
// catalogue.json, to the README and to the scopes of commitlint. A sensor with one service, whose reading
// is one number, is known; the others are written by hand.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { format, resolveConfig } from 'prettier';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
// The commit of outils/servicesJacdac.json.
const COMMIT = '0c480fa7d79025f23ec18fd5bcb2f48b3b3056c6';
const SOURCE = `https://raw.githubusercontent.com/microsoft/jacdac/${COMMIT}/dist`;
const SHA256 = {
  services: '2aeab2951d4faade61e491b86d3335710f19b8a2606e60ba593591bbac931f2b',
  devices: 'cfbf9ff0addfc454f0c9ba91bcb2e023531725b1118139defc6f99ea4c00db68',
};
// Registers intensity and value: with one of them, the module takes orders (an angle, a switch).
const ORDERS = [0x1, 0x2];
const READING = 0x101;
const NUMBER = /^[iu]\d+(\.\d+)?$/;
const COLUMNS = 100;

// Unit of the catalogue -> the slider. factor: from the unit of the catalogue to that of the slider,
// which is the one of the library.
const RANGES = {
  '/': { min: 0, max: 100, start: 50, unit: '%', factor: 100 },
  '%RH': { min: 0, max: 100, start: 45, unit: '%' },
  '°C': { min: -10, max: 50, start: 22, step: 0.1, unit: '°C' },
  m: { min: 2, max: 400, start: 50, unit: 'cm', factor: 100 },
  pH: { min: 0, max: 14, start: 7, step: 0.1, unit: '' },
};

const kebab = (name) => name.replace(/(?<=[a-z0-9])(?=[A-Z])/g, '-').toLowerCase();
const typographic = (text) => text.replaceAll("'", '’');

// "l'humidité du sol" -> "Humidité du sol", "le pH du liquide" -> "pH du liquide".
function labelOf(measures) {
  const found = /^(?:l['’]|(?:le|la|les) )(\S.*)$/.exec(measures ?? '');
  if (!found) throw new Error('--measures: what the sensor measures, as "le pH du liquide"');
  const [, name] = found;
  const label = /^.[A-Z]/.test(name) ? name : name[0].toUpperCase() + name.slice(1);
  return typographic(label);
}

// The first word of the label, in letters of an identifier.
const controlId = (label) =>
  label
    .split(/[ ’]/)[0]
    .normalize('NFD')
    .replace(/[^A-Za-z0-9]/g, '')
    .toLowerCase();

function wrap(text, prefix = '') {
  const lines = [''];
  for (const word of text.split(' ')) {
    const line = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (prefix.length + line.length <= COLUMNS) lines[lines.length - 1] = line;
    else lines.push(word);
  }
  return lines.map((line) => prefix + line).join('\n');
}

function sliderOf(range, unit, packFormat) {
  const known = packFormat.startsWith('i') && unit === '/' ? undefined : RANGES[unit];
  if (range === undefined) {
    if (!known) throw new Error(`no slider is known for ${packFormat} in ${unit}: give --range`);
    return { factor: 1, step: 1, ...known };
  }
  const [min, max, start, step = 1, ...rest] = range.split(',').map(Number);
  if (rest.length || ![min, max, start, step].every(Number.isFinite) || step <= 0) {
    throw new Error('--range: min,max,start or min,max,start,step');
  }
  if (!(min < max && min <= start && start <= max)) {
    throw new Error('--range: min < max, and start between them');
  }
  const { unit: shown, factor } = { unit, factor: 1, ...RANGES[unit] };
  return { min, max, start, step, unit: shown, factor };
}

// What the catalogue and the options say of the sensor. Throws when it is not a simple one.
export function describe(options, { services, devices }) {
  const { name, product, measures, method, range } = options;
  if (!/^[A-Z][A-Za-z0-9]*$/.test(name ?? ''))
    throw new Error('the class of the library is missing');
  const device = devices.find((d) => d.productIdentifiers?.includes(product));
  if (!device) throw new Error(`product ${product} is not in the catalogue`);
  if (device.services?.length !== 1) {
    throw new Error(
      `${device.name} has ${device.services?.length ?? 0} services: write it by hand`,
    );
  }
  const service = services.find((s) => s.classIdentifier === device.services[0]);
  const reading = service?.packets.find((p) => p.kind === 'ro' && p.identifier === READING);
  if (!reading || !NUMBER.test(reading.packFormat)) {
    throw new Error(`${device.name}: its reading is not one number, write it by hand`);
  }
  const orders = service.packets.filter((p) => p.kind === 'rw' && ORDERS.includes(p.identifier));
  if (orders.length > 0) {
    const names = orders.map((p) => p.name).join(', ');
    throw new Error(`${device.name} also takes orders (${names}): write it by hand`);
  }
  const label = labelOf(measures);
  return {
    ...{
      class: name,
      id: kebab(name),
      product,
      name: device.name,
      company: device.company,
    },
    ...{ service: service.shortId, register: reading.name },
    ...{
      method: method ?? reading.name,
      measures,
      label,
      control: controlId(label),
    },
    slider: sliderOf(range, reading.fields[0].unit, reading.packFormat),
  };
}

const quote = (text) => `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

function extensionOf(s) {
  const { min, max, start, step, unit, factor } = s.slider;
  const value = factor === 1 ? 'valeur' : `valeur / ${factor}`;
  const settings = [
    ...[`min: ${min}`, `max: ${max}`],
    ...(step === 1 ? [] : [`pas: ${step}`]),
    `valeur: ${start}`,
    ...(unit ? [`unite: ${quote(unit)}`] : []),
    'action: donner',
  ].join(', ');
  const about =
    `« ${s.name} » : un capteur Jacdac de ${s.company}, qui mesure ${s.measures}. ` +
    "Écrit d'après la norme Jacdac et son catalogue, pas encore comparé à un vrai module.";
  return `// SPDX-License-Identifier: GPL-3.0-or-later
//
${wrap(about, '// ')}

function demarrer({ jacdac, panneau }) {
  const module = jacdac.brancher({ produit: ${s.product}, services: [${quote(s.service)}] });
  const donner = (valeur) => module.services[0].changer(${quote(s.register)}, ${value});
  panneau.decrire([
    {
      ...{ type: 'curseur', id: ${quote(s.control)}, nom: ${quote(s.label)} },
      ...{ ${settings} },
    },
  ]);
  donner(panneau.lire(${quote(s.control)}));
  // Rebranché, le module a oublié sa mesure : lui redonner celle du curseur.
  module.surBranchement((branche) => {
    if (branche) donner(panneau.lire(${quote(s.control)}));
  });
}

export default {
  interface: 2,
  nom: ${quote(s.name)},
  branchements: ['jacdac'],
  utile: { classes: [${quote(s.class)}], parObjet: true },
  demarrer,
};
`;
}

function testOf(s) {
  const { min, max, start, step, unit, factor } = s.slider;
  const digits = Math.max(1, `${step}`.split('.')[1]?.length ?? 0);
  const between = Number((min + Math.round(((max - min) * 0.57) / step) * step).toFixed(digits));
  const read = `essai.lire(0, 0, ${quote(s.register)})`;
  return `// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension from './extension.mjs';

function poser() {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  const { essai } = api;
  // ${unit ? `En ${unit}, comme` : 'Comme'} la bibliothèque.
  return { essai, mesure: () => Math.round(${read} * ${factor * 10 ** digits}) / ${10 ** digits} };
}

test('le module, et sa première mesure', () => {
  const { essai, mesure } = poser();
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: ${quote(s.name)}, produit: ${s.product}, appareils: 1, branche: true },
      services: [${quote(s.service)}],
    },
  ]);
  assert.equal(mesure(), ${start});
});

test('le curseur change la mesure, jusqu’à ses deux bouts', async () => {
  const { essai, mesure } = poser();
  for (const valeur of [${min}, ${max}, ${between}]) {
    await essai.agir(${quote(s.control)}, valeur);
    assert.equal(mesure(), valeur);
  }
});

test('débranché, puis rebranché : la mesure est celle du curseur', async () => {
  const { essai, mesure } = poser();
  await essai.agir(${quote(s.control)}, ${between});
  essai.brancher(0, false);
  assert.equal(${read}, null);
  essai.brancher(0, true);
  assert.equal(mesure(), ${between});
});
`;
}

function readmeOf(s) {
  const { min, max, unit } = s.slider;
  const about =
    `Un capteur Jacdac de ${s.company}, qui mesure ${s.measures}. Il est virtuel, pour essayer un ` +
    `programme qui utilise la classe \`${s.class}\` de \`jacdac\` sans avoir le module.`;
  const real =
    "L'extension est écrite d'après la " +
    `[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/${s.service}/), et n'est pas ` +
    'encore comparée à un vrai module.';
  return `# ${s.name}

${wrap(about)}

- **${s.label}** : de ${min} à ${max}${unit && ` ${unit}`}.

## Un programme d'exemple

\`\`\`python
from time import sleep_ms

from jacdac import ${s.class}

capteur = ${s.class}()

while True:
    print(capteur.${s.method}()${unit && `, "${unit}"`})
    sleep_ms(1000)
\`\`\`

## Et le vrai module ?

${wrap(real)}
`;
}

// Puts text before the first match of pattern after start. Throws rather than write elsewhere.
function insert(content, start, pattern, text, file) {
  const from = content.indexOf(start);
  const at = from < 0 ? -1 : content.slice(from).search(pattern);
  if (at < 0) throw new Error(`${file}: the place of the new sensor is not found`);
  return content.slice(0, from + at) + text + content.slice(from + at);
}

// { path: content } of the files to write, as Prettier writes them. read: path -> content of a file
// of this repository.
export async function filesOf(s, read) {
  const folder = `extensions/${s.id}`;
  const catalogue = JSON.parse(read('catalogue.json'));
  if (catalogue.some(({ id }) => id === s.id)) throw new Error(`${s.id} is in catalogue.json`);
  const entry =
    `,\n{\n"id": "${s.id}",\n"nom": "${s.name}",\n"branchements": ["jacdac"],\n` +
    `"utile": { "classes": ["${s.class}"], "parObjet": true }\n}`;
  const row =
    `| [${s.name}](${folder}/README.md) | ` +
    `un programme qui mesure ${s.measures} avec \`jacdac.${s.class}\` |\n`;
  const scopes = read('commitlint.config.js');
  const devices = scopes.slice(
    scopes.indexOf('// The devices of extensions/.'),
    scopes.indexOf('// Areas of the repository.'),
  );
  const next = [...devices.matchAll(/'([a-z0-9-]+)'/g)].find(([, scope]) => scope > s.id);
  const files = {
    [`${folder}/extension.mjs`]: extensionOf(s),
    [`${folder}/extension.test.mjs`]: testOf(s),
    [`${folder}/README.md`]: readmeOf(s),
    'catalogue.json': read('catalogue.json').replace(/\n\]\s*$/, () => `${entry}\n]\n`),
    'README.md': insert(
      read('README.md'),
      '| Appareil',
      /\n(?!\|)/,
      `\n${row.trimEnd()}`,
      'README',
    ),
    'commitlint.config.js': insert(
      ...[scopes, '// The devices of extensions/.'],
      next ? new RegExp(`'${next[1]}'`) : /\/\/ Areas/,
      ...[`'${s.id}',\n`, 'commitlint.config.js'],
    ),
  };
  const config = await resolveConfig(join(RACINE, 'package.json'));
  const written = Object.entries(files).map(async ([path, content]) => [
    path,
    await format(content, { ...config, filepath: path }),
  ]);
  return Object.fromEntries(await Promise.all(written));
}

async function catalogueFile(kind, file) {
  let bytes;
  if (file) bytes = readFileSync(file);
  else {
    const answer = await fetch(`${SOURCE}/${kind}.json`);
    if (!answer.ok) throw new Error(`${SOURCE}/${kind}.json: ${answer.status}`);
    bytes = Buffer.from(await answer.arrayBuffer());
  }
  if (createHash('sha256').update(bytes).digest('hex') !== SHA256[kind]) {
    throw new Error(`${kind}: not dist/${kind}.json of microsoft/jacdac at ${COMMIT}`);
  }
  return JSON.parse(bytes);
}

async function main() {
  const text = { type: 'string' };
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      ...{ product: text, measures: text, method: text, range: text },
      ...{ services: text, devices: text },
    },
  });
  if (positionals.length !== 1 || !/^\d+$/.test(values.product ?? '')) {
    throw new Error('usage: npm run new-sensor -- <Class> --product <number> --measures <French>');
  }
  const [services, devices] = await Promise.all(
    ['services', 'devices'].map((kind) => catalogueFile(kind, values[kind])),
  );
  const options = {
    ...values,
    name: positionals[0],
    product: Number(values.product),
  };
  const sensor = describe(options, { services, devices });
  const folder = join(RACINE, 'extensions', sensor.id);
  if (existsSync(folder)) throw new Error(`extensions/${sensor.id} exists`);
  const files = await filesOf(sensor, (path) => readFileSync(join(RACINE, path), 'utf8'));
  mkdirSync(folder);
  for (const [path, content] of Object.entries(files)) writeFileSync(join(RACINE, path), content);
  console.log(`${Object.keys(files).join('\n')}

written. Now, by hand:
- check the bounds of the slider, and the texts in French;
- say in its README what a real sensor does otherwise;
- npm test, npm run lint, then try it in the editor (EXTENSIONS_LOCALES, see the README);
- merge once the editor pins a library that has jacdac.${sensor.class}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`module-jacdac.mjs: ${err.message}`);
    process.exitCode = 1;
  });
}
