// Joue releve.py au simulateur, un module à la fois, et garde ce qu'il répond dans attendu/.
//   node simuler.mjs <worktree de l'éditeur, construit>
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const app = `${resolve(process.argv[2])}/apps/editor`;
const { executer } = await import(pathToFileURL(`${app}/scripts/essai-simulateur.mjs`));
const { normaliser } = await import(pathToFileURL(`${app}/scripts/scenario.mjs`));
const catalogue = JSON.parse(await readFile(`${app}/public/extensions/index.json`, 'utf8'));
const releve = await readFile(new URL('releve.py', import.meta.url), 'utf8');
const MODULES = {
  'env-sensor': 'EnvSensor', accelerometer: 'Accelerometer', 'ultrasonic-sensor': 'UltrasonicSensor',
  relay: 'Relay', haptic: 'Haptic', servo: 'Servo', 'rgb-strip': 'RgbStrip', power: 'PowerModule',
  'moisture-sensor': 'MoistureSensor', 'solar-sensor': 'SolarSensor', 'sonar-sensor': 'SonarSensor',
  'line-sensor': 'LineSensor',
};
await Promise.all(
  Object.entries(MODULES).map(async ([id, classe]) => {
    // Nommer la classe fait venir le module, sans la charger.
    const contenu = `${releve}\nif False:\n    from jacdac import ${classe}\n    ${classe}()\n`;
    const r = await executer([{ nom: 'main.py', contenu }], normaliser([{ fin: true, delai: 60000 }]), {
      lire: null, site: catalogue.catalogue ? catalogue : { catalogue },
    });
    const texte = r.texte ?? r.sortie ?? JSON.stringify(r, null, 1);
    await writeFile(new URL(`attendu/${id}.txt`, import.meta.url), texte.replaceAll('\r', ''));
    console.log(id, texte.includes('FIN') ? 'ok' : `PAS FINI ${r.erreur ?? ''}`);
  }),
);
process.exit(0);
