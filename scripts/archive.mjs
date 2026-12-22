// SPDX-License-Identifier: GPL-3.0-or-later
//
// The archive of a release, which the editor pins and serves:
//   catalogue.json, interface.json, LICENSE, extensions/<id>/extension.mjs, SHA256SUMS
//
//   node scripts/archive.mjs build --tag v0.1.0 --out <zip>
//   node scripts/archive.mjs verify --zip <zip>     compares it with this tree
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOMMES = 'SHA256SUMS';

const sha256 = (octets) => createHash('sha256').update(octets).digest('hex');

// { path: bytes } of what the tree gives, in a stable order.
export function fichiersArchive(racine = RACINE) {
  const lire = (nom) => new Uint8Array(readFileSync(join(racine, nom)));
  const ids = JSON.parse(strFromU8(lire('catalogue.json'))).map(({ id }) => id);
  const noms = [
    ...['catalogue.json', 'interface.json', 'LICENSE'],
    ...ids.map((id) => `extensions/${id}/extension.mjs`),
  ].sort();
  const fichiers = Object.fromEntries(noms.map((nom) => [nom, lire(nom)]));
  const sommes = noms.map((nom) => `${sha256(fichiers[nom])}  ${nom}\n`).join('');
  return { ...fichiers, [SOMMES]: strToU8(sommes) };
}

// The same bytes for the same tree: no date of the day.
export const construire = (racine) =>
  zipSync(fichiersArchive(racine), { level: 9, mtime: new Date(1980, 0, 1) });

// Throws when the archive is not that of the tree.
export function verifier(zip, racine) {
  const attendus = fichiersArchive(racine);
  const lus = unzipSync(zip);
  const noms = (o) => Object.keys(o).sort().join('\n');
  if (noms(lus) !== noms(attendus)) {
    throw new Error(`the archive holds:\n${noms(lus)}\nexpected:\n${noms(attendus)}`);
  }
  for (const [nom, octets] of Object.entries(attendus)) {
    if (sha256(lus[nom]) !== sha256(octets)) throw new Error(`${nom} differs from the tree`);
  }
}

function principal() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { tag: { type: 'string' }, out: { type: 'string' }, zip: { type: 'string' } },
  });
  const [ordre] = positionals;
  if (ordre === 'build' && values.out && /^v\d+\.\d+\.\d+$/.test(values.tag ?? '')) {
    const zip = construire();
    writeFileSync(values.out, zip);
    console.log(`${values.out}: ${values.tag}, ${zip.length} bytes, sha256 ${sha256(zip)}`);
  } else if (ordre === 'verify' && values.zip) {
    verifier(new Uint8Array(readFileSync(values.zip)));
    console.log(`${values.zip}: the files of this tree`);
  } else {
    throw new Error('usage: archive.mjs build --tag vX.Y.Z --out <zip> | verify --zip <zip>');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    principal();
  } catch (err) {
    console.error(`archive.mjs: ${err.message}`);
    process.exitCode = 1;
  }
}
