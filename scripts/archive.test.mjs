// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { construire, verifier } from './archive.mjs';

test('the archive: the same bytes each time, and what the editor reads', () => {
  const zip = construire();
  assert.deepEqual(construire(), zip);
  assert.doesNotThrow(() => verifier(zip));
  const noms = Object.keys(unzipSync(zip));
  for (const nom of ['catalogue.json', 'interface.json', 'extensions/carte-radio/extension.mjs']) {
    assert.ok(noms.includes(nom), nom);
  }
  assert.ok(!noms.some((nom) => nom.includes('.test.')));
});

test('an archive changed, or with one file more, is refused', () => {
  const fichiers = unzipSync(construire());
  assert.throws(() => verifier(zipSync({ ...fichiers, 'x.mjs': strToU8('1') })), /x\.mjs/);
  assert.throws(
    () => verifier(zipSync({ ...fichiers, 'catalogue.json': strToU8('[]') })),
    /catalogue\.json differs/,
  );
});

// The title of a pull request becomes the commit on main, and decides the release.
test('check-pr-title.sh: the titles accepted and refused', () => {
  const script = fileURLToPath(new URL('./check-pr-title.sh', import.meta.url));
  const verifierTitre = (titre, PR_AUTHOR = '') =>
    spawnSync('bash', [script, titre], { env: { ...process.env, PR_AUTHOR } }).status;
  assert.equal(verifierTitre('feat(radio): Add the radio board.'), 0);
  assert.equal(verifierTitre('docs: Explain the panel.'), 0);
  for (const titre of [
    'Add the radio board.',
    'feat(radio): add the radio board.',
    'feat(radio): Add the radio board',
    'feat(radio)!: Change the interface.',
    `feat: ${'A'.repeat(100)}.`,
    'feat: Add.\nSecond line.',
  ]) {
    assert.equal(verifierTitre(titre), 1, titre);
  }
  const deps = 'chore(deps): bump the npm group with 2 updates';
  assert.equal(verifierTitre(deps, 'dependabot[bot]'), 0);
  assert.equal(verifierTitre(deps, 'someone'), 1);
  const flux = readFileSync(new URL('../.github/workflows/pr-title.yml', import.meta.url), 'utf8');
  assert.ok(flux.includes('PR_AUTHOR: ${{ github.event.pull_request.user.login }}'));
});
