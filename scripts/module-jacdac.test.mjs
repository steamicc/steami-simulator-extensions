// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { describe, filesOf } from './module-jacdac.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const TABLE = JSON.parse(read('outils/servicesJacdac.json')).services;

// What the script reads of the catalogue of Jacdac: the numbers come from the table of this repository,
// the units and the products from dist/ of microsoft/jacdac.
const UNITS = {
  ...{ soilmoisture: ['/'], lightlevel: ['/'], acidity: ['pH'], magneticfieldlevel: ['/'] },
  ...{ accelerometer: ['g', 'g', 'g'], weightscale: ['kg'], servo: ['°'] },
};
const services = Object.entries(UNITS).map(([shortId, units]) => {
  const [classIdentifier, packets] = TABLE[shortId];
  return {
    ...{ shortId, classIdentifier },
    packets: packets.map(([kind, name, identifier, packFormat]) => ({
      ...{ kind, name, identifier, packFormat },
      fields: units.map((unit) => ({ unit })),
    })),
  };
});
const company = 'Forward Education';
const device = (product, name, ...ids) => ({
  ...{ name, company, productIdentifiers: [product] },
  services: ids.map((id) => TABLE[id][0]),
});
const devices = [
  device(870361737, 'Moisture Sensor', 'soilmoisture'),
  device(1005257879, 'Solar Sensor', 'lightlevel'),
  device(931094303, 'pH Sensor', 'acidity'),
  device(1, 'Magnet', 'magneticfieldlevel'),
  device(2, 'Forces', 'accelerometer'),
  device(3, 'Two', 'acidity', 'lightlevel'),
  device(4, 'Scale', 'weightscale'),
  device(5, 'Motor', 'servo'),
  { name: 'Old', company },
];
const CATALOGUE = { services, devices };
const PH = { name: 'PhSensor', product: 931094303, measures: 'le pH du liquide', method: 'ph' };
const other = (options) => describe({ ...PH, ...options }, CATALOGUE);

// This repository before the sensor.
const before = (path) => (path === 'catalogue.json' ? '[\n  { "id": "servo" }\n]\n' : read(path));
const code = (text) => text.slice(text.indexOf('\nfunction demarrer'));
const withoutComment = (text) => text.replace(/^ *\/\/ .*bibliothèque\.\n/m, '');

for (const [id, options, own = false] of [
  [
    'moisture-sensor',
    { name: 'MoistureSensor', product: 870361737, measures: "l'humidité du sol" },
  ],
  ['solar-sensor', { name: 'SolarSensor', product: 1005257879, measures: 'la lumière' }],
  ['ph-sensor', PH, true],
]) {
  test(`${id}: the script writes the extension of this repository, and its test`, async () => {
    const files = await filesOf(describe(options, CATALOGUE), before);
    const folder = `extensions/${id}`;
    const written = files[`${folder}/extension.mjs`];
    if (own) assert.equal(written, read(`${folder}/extension.mjs`));
    else assert.equal(code(written), code(read(`${folder}/extension.mjs`)));
    assert.equal(
      withoutComment(files[`${folder}/extension.test.mjs`]),
      withoutComment(read(`${folder}/extension.test.mjs`)),
    );
  });
}

test('the shared files: one entry, one row and one scope more', async () => {
  const sensor = { ...other({}), id: 'zz-sensor', class: 'ZzSensor', name: 'Zz Sensor' };
  const files = await filesOf(sensor, read);
  const old = JSON.parse(read('catalogue.json'));
  assert.deepEqual(JSON.parse(files['catalogue.json']), [
    ...old,
    {
      ...{ id: 'zz-sensor', nom: 'Zz Sensor', branchements: ['jacdac'] },
      utile: { classes: ['ZzSensor'], parObjet: true },
    },
  ]);
  const added = (path) => {
    const lines = new Set(read(path).split('\n'));
    return files[path].split('\n').filter((line) => !lines.has(line));
  };
  assert.equal(added('README.md').length, 1);
  assert.match(
    added('README.md')[0],
    /^\| \[Zz Sensor\]\(extensions\/zz-sensor\/README\.md\) .*\|$/,
  );
  assert.deepEqual(added('commitlint.config.js'), ["        'zz-sensor',"]);
  const example = files['extensions/zz-sensor/README.md'];
  assert.match(example, /print\(capteur\.ph\(\)\)/);
  await assert.rejects(filesOf(other({}), read), /ph-sensor is in catalogue\.json/);
});

test('the slider: from the unit, or from --range', async () => {
  assert.deepEqual(other({}).slider, { factor: 1, step: 0.1, min: 0, max: 14, start: 7, unit: '' });
  const slider = { min: 2, max: 12, start: 7, step: 0.5, unit: '', factor: 1 };
  assert.deepEqual(other({ range: '2,12,7,0.5' }).slider, slider);
  // Signed, or of an unknown unit: nothing is guessed.
  assert.throws(() => other({ product: 1 }), /no slider is known for i1\.15 in \/: give --range/);
  assert.throws(() => other({ product: 4 }), /no slider is known for u16\.16 in kg/);
  assert.equal(other({ product: 4, range: '0,5,1,0.1' }).slider.unit, 'kg');
  for (const range of ['0,14', '0,14,7,0', '0,14,7,1,2', 'a,14,7', '14,0,7', '0,14,15']) {
    assert.throws(() => other({ range }), /--range: min/, range);
  }
});

test('the label comes from what is measured', () => {
  for (const [measures, label, control] of [
    ['le pH du liquide', 'pH du liquide', 'ph'],
    ["l'humidité de l'air", 'Humidité de l’air', 'humidite'],
    ['la lumière', 'Lumière', 'lumiere'],
  ]) {
    const sensor = other({ measures });
    assert.deepEqual([sensor.label, sensor.control], [label, control]);
  }
  for (const measures of [undefined, '', 'pH', 'le ']) {
    assert.throws(() => other({ measures }), /--measures: what the sensor measures/);
  }
});

test('a module that is not a simple sensor is refused', () => {
  assert.throws(() => other({ product: 99 }), /product 99 is not in the catalogue/);
  assert.throws(() => other({ product: 2 }), /its reading is not one number/);
  assert.throws(() => other({ product: 3 }), /Two has 2 services/);
  // A servo measures its angle, but it is told where to go.
  assert.throws(
    () => other({ product: 5, range: '0,180,90' }),
    /Motor also takes orders \(angle, enabled\)/,
  );
  assert.throws(() => other({ name: 'ph sensor' }), /the class of the library is missing/);
});
