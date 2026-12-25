// SPDX-License-Identifier: GPL-3.0-or-later
//
// Les modules Jacdac de la fausse api : ce que l'éditeur ferait de la même extension. Les phrases
// et les octets attendus sont ceux de ses essais (jacdac.test.mjs).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { creerFausseApi } from './fausse-api.mjs';
import { formatDe } from './fausse-jacdac.mjs';

const lire = (nom) => readFileSync(new URL(nom, import.meta.url));
const TABLE = JSON.parse(lire('servicesJacdac.json')).services;
const INTERFACE = JSON.parse(lire('../interface.json'));

const tour = () => new Promise((r) => setTimeout(r));
const poser = (...services) => {
  const { jacdac, essai } = creerFausseApi({ branchements: ['jacdac'], nom: 'Essai' });
  const module = jacdac.brancher({ services });
  return { jacdac, essai, module, s: module.services[0] };
};

// Pour la changer : prendre celle d'une version publiée de l'éditeur, puis écrire ici son commit et
// son sha256. Elle vient de https://github.com/microsoft/jacdac (son commit est dans le fichier).
test('la table des services est celle de l’éditeur, à l’octet près', () => {
  // apps/editor/src/simulateur/extensions/servicesJacdac.json de
  // https://github.com/steamicc/micropython-steami-editor/tree/f20980e87da2a574a3ec7dd46c80e20ff0877d34
  assert.equal(
    createHash('sha256').update(lire('servicesJacdac.json')).digest('hex'),
    '598bb47f08791f4381845adaf6a21731d5916d088995a2362270dc9d92dda5f7',
  );
  assert.match(lire('LICENSE-jacdac').toString(), /^MIT License\n\nCopyright \(c\) Microsoft/);
});

test('les branchements : seulement ceux que l’extension demande', () => {
  const parties = (options) =>
    Object.keys(creerFausseApi(options))
      .filter((nom) => nom !== 'essai')
      .sort();
  assert.deepEqual(parties(), ['panneau', 'programme', 'radio']);
  assert.deepEqual(parties({ branchements: ['jacdac'] }), ['jacdac', 'panneau', 'programme']);
  assert.deepEqual(parties({ branchements: ['radio', 'jacdac'] }).length, 4);
  // Une extension entière : l'interface 1 ne lit pas « branchements ».
  assert.deepEqual(parties({ interface: 1, branchements: ['jacdac'] }), [
    ...['panneau', 'programme', 'radio'],
  ]);
  assert.throws(() => creerFausseApi({ interface: 2 }), /^Error: branchements manque/);
  assert.throws(
    () => creerFausseApi({ branchements: ['wifi'] }),
    /branchement inconnu, « wifi » : radio, jacdac sont possibles/,
  );
});

test('les formats : les octets de interface.json, dans les deux sens', () => {
  const enOctets = (hexa) => Uint8Array.from(Buffer.from(hexa, 'hex'));
  const revivre = (v) => (v?.octets ? Uint8Array.from(v.octets) : v);
  assert.equal(INTERFACE.formats.length, 21);
  for (const { format, valeur, octets } of INTERFACE.formats) {
    const f = formatDe(format);
    assert.equal(Buffer.from(f.ecrire(revivre(valeur), 'x')).toString('hex'), octets, format);
    const lue = f.lire(enOctets(octets));
    if (typeof valeur === 'number') assert.ok(Math.abs(lue - valeur) < 0.002, `${format} ${lue}`);
    else assert.deepEqual(lue, revivre(valeur), format);
  }
});

test('les formats : tous ceux de la table existent', () => {
  for (const [service, [, lignes]] of Object.entries(TABLE)) {
    for (const [, nom, , format] of lignes) assert.ok(formatDe(format), `${service}.${nom}`);
  }
});

test('un servo : branché aussitôt, avec les premières valeurs de la norme', () => {
  const { jacdac, essai } = creerFausseApi({ branchements: ['jacdac'], nom: 'Servo' });
  const { services } = jacdac.brancher({
    produit: 918447378,
    services: ['servo', { service: 'servo', valeurs: { max_angle: 270, instance_name: 'bras' } }],
  });
  jacdac.brancher({ nom: 'Module Power', services: ['power', { classe: 5, registres: {} }] });
  assert.deepEqual(essai.modules, [
    {
      ...{ nom: 'Servo', produit: 918447378, appareils: 1, branche: true },
      services: ['servo', 'servo'],
    },
    {
      ...{ nom: 'Module Power', produit: null, appareils: 1, branche: true },
      services: ['power', 5],
    },
  ]);
  const [un, deux] = services;
  assert.deepEqual([un.lire('angle'), un.lire('enabled'), un.lire('max_angle')], [0, false, 0]);
  assert.deepEqual([deux.lire('max_angle'), deux.lire('instance_name')], [270, 'bras']);
  assert.equal(essai.lire(1, 0, 'allowed'), true, 'true dans la table');
  assert.equal(essai.lire(0, 1, 'instance_name'), 'bras');
});

test('lire() : après changer(), et après une écriture du programme', () => {
  const { essai, s } = poser('servo');
  s.changer('angle', 90);
  assert.deepEqual([s.lire('angle'), essai.lire(0, 0, 'angle')], [90, 90]);
  const lus = [];
  s.surEcriture('angle', () => assert.fail('remplacée'));
  s.surEcriture('angle', (v) => lus.push([v, s.lire('angle')]));
  essai.ecrire(0, 0, 'angle', 45.5);
  assert.deepEqual(lus, [[45.5, 45.5]]);
  assert.equal(essai.lire(0, 0, 'angle'), 45.5);
  // Un registre que personne n'écoute.
  essai.ecrire(0, 0, 'enabled', true);
  assert.equal(s.lire('enabled'), true);
  // Arrondi à ce que le format contient.
  const { s: potentiometre } = poser('potentiometer');
  potentiometre.changer('position', 0.5);
  assert.notEqual(potentiometre.lire('position'), 0.5);
});

test('les commandes et les évènements, d’un service de la norme et d’un service décrit', () => {
  const { essai, module } = poser('buzzer', {
    classe: 0x1abcdef0,
    registres: { seuil: { numero: 0x80, format: 'u8', valeur: 3, ecriture: true } },
    commandes: { sonner: { numero: 0x80 }, regler: { numero: 0x81, format: 'u8 u16' } },
    evenements: { fini: { numero: 0 }, touche: { numero: 1, format: 'u8' } },
  });
  const [buzzer, sien] = module.services;
  const recues = [];
  buzzer.surCommande('play_tone', (v) => recues.push(v));
  sien.surCommande('sonner', (...v) => recues.push(v));
  essai.commander(0, 0, 'play_tone', [1000, 500, 200]);
  essai.commander(0, 1, 'sonner');
  essai.commander(0, 1, 'regler', [1, 2]); // que personne n'écoute
  assert.deepEqual(recues, [[1000, 500, 200], [undefined]]);
  assert.equal(essai.lire(0, 1, 'seuil'), 3);

  sien.envoyer('fini');
  sien.envoyer('touche', 5);
  buzzer.envoyer('status_code_changed', 1, 2);
  assert.deepEqual(essai.evenements, [
    { module: 0, service: 1, nom: 'fini', valeur: undefined },
    { module: 0, service: 1, nom: 'touche', valeur: 5 },
    { module: 0, service: 0, nom: 'status_code_changed', valeur: [1, 2] },
  ]);
});

test('débranché puis rebranché par l’élève : l’extension le sait, premières valeurs', () => {
  const { essai, module, s } = poser('servo', 'power');
  module.services[1].surCommande('shutdown', () => assert.fail('débranché'));
  const dits = [];
  s.surEcriture('angle', (v) => dits.push(v));
  module.surBranchement((oui) => dits.push([oui, s.lire('angle')]));
  s.changer('angle', 7);
  essai.brancher(0, true); // déjà branché
  essai.brancher(0, false);
  assert.equal(essai.modules[0].branche, false);
  // Le programme n'atteint plus le module.
  essai.ecrire(0, 0, 'angle', 9);
  essai.commander(0, 1, 'shutdown');
  assert.equal(essai.lire(0, 0, 'angle'), null);
  s.envoyer('status_code_changed', 1, 2);
  assert.deepEqual(essai.evenements, []);
  essai.brancher(0, true);
  assert.deepEqual(dits, [
    [false, 7],
    [true, 0],
  ]);
  assert.equal(essai.lire(0, 0, 'angle'), 0);
});

test('débranché puis rebranché par l’extension : dit à la fin du tour, dans l’ordre', async () => {
  const { essai, module, s } = poser('servo');
  const dits = [];
  module.surBranchement((oui) => dits.push([oui, s.lire('angle')]));
  s.changer('angle', 7);
  module.debrancher();
  module.debrancher();
  assert.deepEqual(dits, []);
  module.rebrancher();
  s.changer('angle', 5);
  await tour();
  assert.deepEqual(dits, [
    [false, 5],
    [true, 5],
  ]);
  assert.equal(essai.lire(0, 0, 'angle'), 5);
});

test('débranché avant surBranchement() : dit ensuite, une fois, sauf s’il est rebranché', async () => {
  const { essai, module } = poser('servo');
  const dits = [];
  essai.brancher(0, false);
  essai.brancher(0, true);
  module.surBranchement((oui) => dits.push(oui));
  await tour();
  assert.deepEqual(dits, []);

  const autre = poser('servo');
  autre.essai.brancher(0, false);
  autre.module.surBranchement(() => assert.fail('remplacée'));
  autre.module.surBranchement((oui) => dits.push(oui));
  assert.deepEqual(dits, []);
  await tour();
  assert.deepEqual(dits, [false]);
});

const seul = (registre) => [{ classe: 0x1abcdef0, registres: { r: registre } }];
const paquets = (champs) => [{ classe: 0x1abcdef0, registres: {}, ...champs }];
const plusieurs = (n, de) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`x${i}`, de(i)]));
const DESCRIPTIONS = [
  [undefined, /^TypeError: jacdac.brancher : un objet est attendu, pas undefined$/],
  [['servoo'], /^Error: service inconnu, « servoo » : servo \?$/],
  [['Servo'], /« Servo » : servo \?$/],
  [['light_level'], /« light_level » : lightlevel \?$/],
  [['toString'], /« toString » : accelerometer, .*…$/],
  [[5], /jacdac.brancher, services : un objet est attendu, pas 5/],
  ['servo', /services : une liste est attendue, pas « servo »/],
  [[], /^RangeError: jacdac.brancher : 0 services, de 1 à 8$/],
  [Array(9).fill('servo'), /9 services, de 1 à 8/],
  [[{ service: 'servo', valeurs: { angl: 1 } }], /registre inconnu, « angl » : angle \?/],
  [[{ service: 'servo', valeurs: { angle: 'x' } }], /angle : un nombre est attendu, pas « x »/],
  [
    [{ service: 'servo', valeurs: { instance_name: 'é'.repeat(119) } }],
    /instance_name : 238 octets, 236 au plus/,
  ],
  [[{ classe: -1, registres: {} }], /classe : un entier de 1 à 4294967295/],
  [[{ classe: 0x1abcdef0 }], /registres : un objet est attendu/],
  [seul({ format: 'u8' }), /r, numero : un entier de 0 à 4095/],
  [seul({ numero: 0x1000, format: 'u8' }), /numero/],
  [seul({ numero: 1 }), /format inconnu, undefined/],
  [seul({ numero: 1, format: 'u7' }), /format inconnu, « u7 » : comme u8, i32/],
  [seul({ numero: 1, format: 's u8' }), /format inconnu/],
  [seul({ numero: 1, format: 'b[237]' }), /237 octets, 236 au plus/],
  [seul({ numero: 1, format: 'b[2]', valeur: new Uint8Array(3) }), /2 octets attendus, pas 3/],
  [seul({ numero: 1, format: 'u8', ecriture: 1 }), /r, ecriture : true ou false .*pas 1/],
  [
    [{ classe: 5, registres: plusieurs(2, () => ({ numero: 1, format: 'u8' })) }],
    /deux registres ont le numéro 1/,
  ],
  [
    [{ classe: 5, registres: plusieurs(41, (i) => ({ numero: i, format: 'u8' })) }],
    /41 registres, 40 au plus/,
  ],
  [paquets({ commandes: { c: { numero: 1, format: 'u7' } } }), /c, format inconnu, « u7 »/],
  [paquets({ commandes: plusieurs(41, (i) => ({ numero: i })) }), /41 commandes, 40 au plus/],
  [paquets({ evenements: { e: { numero: 256 } } }), /e, numero : un entier de 0 à 255/],
  [paquets({ evenements: plusieurs(2, () => ({ numero: 1 })) }), /deux évènements ont le numéro 1/],
];
const USAGES = [
  [(s) => s.changer('toto', 1), /registre inconnu, « toto » : .*angle.*enabled/],
  [(s) => s.lire('constructor'), /registre inconnu/],
  [(s) => s.changer('angle', NaN), /angle : un nombre est attendu, pas NaN/],
  [(s) => s.changer('angle', 40000), /^RangeError: angle : 40000 .*de -32768 à 32767.9999$/],
  [(s) => s.changer('enabled', 1), /enabled : true ou false est attendu, pas 1/],
  [
    (s) => s.changer('actual_angle', 1),
    /le registre « actual_angle » est facultatif : le donner dans « valeurs » de jacdac.brancher\(\)/,
  ],
  [(s) => s.lire('instance_name'), /est facultatif/],
  [
    (s) => s.surEcriture('min_angle', () => {}),
    /le programme ne peut pas écrire le registre « min_angle »/,
  ],
  [(s) => s.surEcriture('angle'), /surEcriture : une fonction est attendue/],
  [(s) => s.surCommande('vibrer', () => {}), /commande inconnue, « vibrer » : il n’y en a pas/],
  [(s) => s.envoyer('oh'), /évènement inconnu, « oh » : status_code_changed/],
  [(s) => s.envoyer('status_code_changed', 1), /2 valeurs sont attendues, pour « u16 u16 »/],
];

test('ce qui est refusé, avec les phrases de l’éditeur', () => {
  const { jacdac } = creerFausseApi({ branchements: ['jacdac'] });
  for (const [services, motif] of DESCRIPTIONS) {
    assert.throws(() => jacdac.brancher(services && { services }), motif);
  }
  for (const [champs, motif] of [
    [{ nom: 5 }, /nom : un texte est attendu, pas 5/],
    [{ nom: 'x'.repeat(41) }, /nom : 41 caractères, 40 au plus/],
    [{ produit: 2 ** 32 }, /produit : un entier de 1 à 4294967295/],
    [{ appareils: 17 }, /appareils : un entier de 1 à 16/],
  ]) {
    assert.throws(() => jacdac.brancher({ services: ['servo'], ...champs }), motif);
  }
  const { s, module } = poser('servo');
  for (const [agir, motif] of USAGES) assert.throws(() => agir(s), motif);
  assert.throws(() => module.surBranchement(), /surBranchement : une fonction est attendue/);
  jacdac.brancher({ services: ['servo'], appareils: 16 });
  assert.throws(() => jacdac.brancher({ services: ['servo'] }), /17 modules, 16 au plus/);
});

test('une erreur dans un essai : le module, le service et le registre qui n’existent pas', () => {
  const { essai } = poser('servo');
  assert.throws(() => essai.ecrire(1, 0, 'angle', 1), /pas de module 1 : 1 en tout, à partir de 0/);
  assert.throws(() => essai.ecrire(0, 1, 'angle', 1), /pas de service 1 .* 1 en tout/);
  assert.throws(() => essai.ecrire(0, 0, 'angl', 1), /registre inconnu, « angl » : angle \?/);
  assert.throws(() => essai.ecrire(0, 0, 'min_angle', 1), /ne peut pas écrire/);
  assert.throws(() => essai.ecrire(0, 0, 'angle', 'x'), /un nombre est attendu/);
  assert.throws(() => essai.commander(0, 0, 'x'), /commande inconnue/);
  assert.throws(() => essai.lire(0, 0, 'actual_angle'), /est facultatif/);
  assert.throws(() => essai.brancher(0), /true ou false est attendu/);
});

test('une erreur de l’extension dans sa fonction arrive à l’essai', () => {
  const { essai, s } = poser('servo');
  s.surEcriture('angle', () => s.changer('angle', 1e6));
  assert.throws(() => essai.ecrire(0, 0, 'angle', 1), /hors du format/);
  // La suivante n'en souffre pas.
  s.surEcriture('angle', () => {});
  essai.ecrire(0, 0, 'angle', 2);
  assert.equal(s.lire('angle'), 2);
});

test('un cadran, un curseur et un nombre sans valeur sont à leur minimum', () => {
  const { panneau, essai } = creerFausseApi();
  panneau.decrire(
    ['cadran', 'curseur', 'nombre'].map((type) => ({ type, id: type, nom: 'N', min: -10, max: 5 })),
  );
  for (const type of ['cadran', 'curseur', 'nombre']) assert.equal(panneau.lire(type), -10, type);
  assert.equal(essai.controle('cadran').repos, false);
  panneau.changer('cadran', { repos: true });
  panneau.changer('cadran', { valeur: 3 });
  assert.deepEqual([panneau.lire('cadran'), essai.controle('cadran').repos], [3, true]);
});

test('un nombre du panneau : montré entre ses bornes, lu tel que l’extension l’a donné', () => {
  const { panneau, essai } = creerFausseApi();
  for (const type of ['cadran', 'curseur', 'nombre']) {
    panneau.decrire([{ type, id: 'a', nom: 'A', min: 0, max: 180, valeur: 200 }]);
    const vues = () => [essai.controle('a').valeur, panneau.lire('a')];
    assert.deepEqual(vues(), [180, 200], type);
    panneau.changer('a', { valeur: 270 });
    assert.deepEqual(vues(), [180, 270], type);
    panneau.changer('a', { valeur: -5 });
    assert.deepEqual(vues(), [0, -5], type);
    panneau.changer('a', { valeur: 90 });
    panneau.changer('a', { max: 45 });
    assert.deepEqual(vues(), [45, 90], type);
  }
});

test('un nombre du panneau : ce qui est refusé, avec les phrases de l’éditeur', () => {
  const bras = { type: 'cadran', id: 'b', nom: 'B', min: 0, max: 180 };
  for (const [champs, phrase] of [
    [{ min: undefined }, '« b », min : un nombre est attendu, pas undefined'],
    [{ max: '9' }, '« b », max : un nombre est attendu, pas « 9 »'],
    [{ min: 180 }, '« b » : min doit être plus petit que max'],
    [{ valeur: 'x' }, '« b », valeur : un nombre est attendu, pas « x »'],
    [{ valeur: NaN }, '« b », valeur : un nombre est attendu, pas NaN'],
    [{ vitesse: 0 }, '« b », vitesse : un nombre positif est attendu'],
    [{ repos: 1 }, '« b », repos : true ou false est attendu, pas 1'],
  ]) {
    const { panneau } = creerFausseApi();
    assert.throws(() => panneau.decrire([{ ...bras, ...champs }]), { message: phrase });
    panneau.decrire([bras]);
    assert.throws(() => panneau.changer('b', champs), { message: phrase });
  }
  for (const type of ['curseur', 'nombre']) {
    const { panneau } = creerFausseApi();
    assert.throws(() => panneau.decrire([{ ...bras, type, pas: 0 }]), {
      message: '« b », pas : un nombre positif est attendu',
    });
  }
});

test('une extension entière : son en-tête est celui que l’éditeur accepte', () => {
  const extension = { interface: 2, nom: 'E', branchements: ['jacdac'], demarrer() {} };
  creerFausseApi(extension);
  creerFausseApi({ ...extension, interface: 3 });
  creerFausseApi({ ...extension, interface: 1, branchements: undefined });
  const lues = 'demandée par l’extension, l’éditeur lit les interfaces 1, 2 et 3';
  for (const [champs, phrase] of [
    [{ interface: 4 }, `interface 4 ${lues}`],
    [{ interface: undefined }, `interface undefined ${lues}`],
    [{ nom: undefined }, 'nom manque'],
    [{ nom: ' ' }, 'nom manque'],
    [{ nom: 5 }, 'nom : un texte est attendu, pas 5'],
    [{ nom: 'x'.repeat(41) }, 'nom : 41 caractères, 40 au plus'],
    [{ branchements: null }, "branchements manque : ['radio']"],
    [{ branchements: 'jacdac' }, 'branchements : une liste est attendue'],
    [{ branchements: [5] }, 'branchements : un texte est attendu, pas 5'],
  ]) {
    assert.throws(() => creerFausseApi({ ...extension, ...champs }), { message: phrase });
  }
});
