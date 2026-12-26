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
    [{ ...radio, interface: 4 }, { branchements: ['radio'] }, /interface 4, 3 au plus/],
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

// false n'est pas permis : l'éditeur le refuse, dans le catalogue comme dans l'extension.
function verifierParObjet(utile) {
  if ('parObjet' in utile) assert.equal(utile.parObjet, true, 'utile.parObjet vaut true');
}

test('utile.parObjet vaut true, ou n’est pas là', () => {
  const avec = (utile) => ({ interface: 1, nom: 'Vibreur', utile, demarrer() {} });
  for (const utile of [undefined, {}, { classes: ['Haptic'] }, { parObjet: true }]) {
    creerFausseApi(avec(utile));
    verifierParObjet(utile ?? {});
  }
  for (const parObjet of [false, 'oui', 1]) {
    assert.throws(() => creerFausseApi(avec({ parObjet })), /utile\.parObjet : true est attendu/);
    assert.throws(() => verifierParObjet({ parObjet }), /utile\.parObjet vaut true/);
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
    verifierParObjet(utile);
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

// Un Uint8Array s'écrit { "octets": […] } dans interface.json.
const enOctets = (_, v) => (Array.isArray(v?.octets) ? Uint8Array.from(v.octets) : v);

test('les panneaux : la fausse api accepte et refuse comme interface.json le dit', () => {
  for (const { controle, refus } of INTERFACE.panneaux) {
    const lu = JSON.parse(JSON.stringify(controle), enOctets);
    let dit = null;
    try {
      creerFausseApi().panneau.decrire([lu]);
    } catch (erreur) {
      dit = erreur.message;
    }
    assert.equal(dit, refus, JSON.stringify(controle));
  }
  const acceptes = INTERFACE.panneaux.filter(({ refus }) => refus === null);
  assert.deepEqual([...new Set(acceptes.map(({ controle }) => controle.type))].sort(), [
    'leds',
    'touche',
  ]);
});

// Ce qu'un contrôle demande en plus de son nom.
const BORNES = { min: 0, max: 1 };
const EXIGES = { nombre: BORNES, curseur: BORNES, cadran: BORNES, leds: { nombre: 8 } };

test('un contrôle inconnu, ou d’une interface plus récente, est refusé', () => {
  const decrire = (type, options) =>
    creerFausseApi(options).panneau.decrire([
      {
        ...{ type: 'groupe', id: 'g', nom: 'G' },
        contenu: [{ type, id: 'a', nom: 'A', ...EXIGES[type] }],
      },
    ]);
  // Sans interface ni demarrer, la fausse api a la dernière version.
  for (const type of INTERFACE.controles) decrire(type);
  for (const version of [1, 2]) {
    const options = { interface: version, branchements: ['radio'] };
    for (const type of INTERFACE.controles) {
      if (type !== 'touche' && type !== 'leds') decrire(type, options);
      else {
        assert.throws(() => decrire(type, options), {
          message: `le contrôle « ${type} » demande l’interface 3 : écrire interface: 3`,
        });
      }
    }
  }
  const possibles =
    'champ, nombre, curseur, bouton, touche, choix, valeur, cadran, leds, journal, ligne, groupe sont possibles';
  for (const [type, montre] of [
    ['bouttn', '« bouttn »'],
    ['toString', '« toString »'],
    [undefined, 'undefined'],
  ]) {
    for (const version of [1, 2, 3]) {
      assert.throws(() => decrire(type, { interface: version, branchements: [] }), {
        message: `type inconnu, ${montre} : ${possibles}`,
      });
    }
  }
});

// Une touche « appui », et ce que son action reçoit : [valeur, panneau.lire('appui')].
function tenir(champs) {
  const { panneau, essai } = creerFausseApi();
  const recus = [];
  const action = (appuye) => {
    recus.push([appuye, panneau.lire('appui')]);
  };
  const touche = { type: 'touche', id: 'appui', nom: 'Appuyer', action, ...champs };
  panneau.decrire([touche]);
  return { panneau, essai, recus, touche };
}

test('un bouton tenu : appuyé, puis relâché', async () => {
  // Relâché au départ, quoi que dise sa description.
  const { panneau, essai, recus } = tenir({ valeur: true });
  assert.deepEqual([essai.controle('appui').valeur, panneau.lire('appui')], [false, false]);
  await essai.agir('appui', false);
  await essai.agir('appui', true);
  await essai.agir('appui', true);
  // Sa valeur est à l'élève ; son nom peut changer pendant l'appui.
  for (const valeur of [true, false, null]) {
    assert.throws(() => panneau.changer('appui', { valeur }), {
      message: '« appui », valeur : elle ne se change pas, c’est l’élève qui appuie',
    });
  }
  panneau.changer('appui', { nom: 'Encore', valeur: undefined, type: 'bouton', id: 'b' });
  assert.deepEqual([essai.controle('appui').valeur, panneau.lire('appui')], [true, true]);
  await essai.agir('appui', false);
  assert.deepEqual(recus, [
    [true, true],
    [false, false],
  ]);
  await assert.rejects(essai.agir('appui'), {
    message: 'le contrôle « appui » attend true ou false, pas undefined',
  });
});

test('une touche et des LED : l’id et le nom que l’éditeur refuse', () => {
  const { panneau } = creerFausseApi();
  for (const type of ['touche', 'leds']) {
    const controle = { type, id: 'a', nom: 'A', nombre: 8 };
    for (const [champs, message] of [
      [{ id: undefined }, `${type} : « id » manque`],
      [{ id: null }, `${type} : « id » manque`],
      [{ id: 'é' }, 'id « é » : des lettres sans accent et des chiffres'],
      [{ id: 3 }, 'id 3 : des lettres sans accent et des chiffres'],
      [{ nom: undefined }, '« a », nom manque'],
      [{ nom: 4 }, '« a », nom : un texte est attendu, pas 4'],
      [{ nom: 'N'.repeat(81) }, '« a », nom : 81 caractères, 80 au plus'],
    ]) {
      assert.throws(() => panneau.decrire([{ ...controle, ...champs }]), { message });
    }
    assert.throws(() => panneau.decrire([controle, controle]), {
      message: 'deux contrôles ont l’id « a »',
    });
    panneau.decrire([{ ...controle, nom: 'N'.repeat(80) }]);
  }
  // De deux fautes, la même que l'éditeur.
  assert.throws(() => panneau.decrire([{ type: 'leds', id: 'a', nombre: 0 }]), {
    message: '« a », nombre : un entier de 1 à 300 est attendu, pas 0',
  });
});

test('un bouton tenu, puis caché : il se relâche encore', async () => {
  const { panneau, essai, recus } = tenir();
  await essai.agir('appui', true);
  panneau.changer('appui', { visible: false });
  await assert.rejects(essai.agir('appui', true), /caché/);
  await essai.agir('appui', false);
  assert.deepEqual(
    recus.map(([valeur]) => valeur),
    [true, false],
  );
});

test('un bouton tenu, décrit de nouveau : tenu encore, ou relâché s’il a disparu', async () => {
  const nouveaux = [];
  const action = (valeur) => {
    nouveaux.push(valeur);
  };
  const meme = { type: 'touche', id: 'appui', nom: 'Autre', action };
  // Le même, où qu'il soit maintenant : la nouvelle action reçoit le relâchement.
  for (const suite of [
    meme,
    { type: 'groupe', id: 'g', nom: 'G', contenu: [meme] },
    { type: 'champ', id: 'c', nom: 'C', bouton: 'Envoyer', options: [meme] },
  ]) {
    const { panneau, essai, recus } = tenir();
    await essai.agir('appui', true);
    panneau.decrire([suite]);
    assert.equal(panneau.lire('appui'), true);
    await essai.agir('appui', false);
    assert.equal(essai.controle('appui').valeur, false);
    assert.deepEqual(recus, [[true, true]]);
    assert.deepEqual(nouveaux.splice(0), [false]);
  }
  // Disparu, ou un autre contrôle : l'ancienne action reçoit false, une fois.
  for (const suite of [
    { type: 'ligne', id: 'l' },
    { ...meme, type: 'bouton' },
  ]) {
    const { panneau, essai, recus } = tenir();
    await essai.agir('appui', true);
    panneau.decrire([suite]);
    panneau.decrire([suite]);
    assert.deepEqual(recus, [
      [true, true],
      [false, false],
    ]);
    assert.deepEqual(nouveaux, []);
  }
  // Un panneau refusé ne change rien.
  const { panneau, essai, recus } = tenir();
  await essai.agir('appui', true);
  assert.throws(() => panneau.decrire([{ type: '?', id: 'x' }]), /type inconnu/);
  assert.equal(panneau.lire('appui'), true);
  assert.equal(recus.length, 1);
});

test('les LED : leurs octets gardés entiers, leur luminosité entre 0 et 1', () => {
  const { panneau, essai } = creerFausseApi();
  const valeur = Uint8Array.of(1, 2, 3, 4, 5, 6);
  panneau.decrire([{ type: 'leds', id: 'a', nom: 'A', nombre: 2, luminosite: 7 }]);
  const montre = () => {
    const { forme, nombre, valeur: octets, luminosite } = essai.controle('a');
    return [forme, nombre, [...octets], luminosite];
  };
  assert.deepEqual(montre(), ['bande', 2, [], 1]);
  assert.deepEqual(panneau.lire('a'), new Uint8Array(0));
  panneau.changer('a', { valeur, luminosite: -1 });
  valeur[0] = 9; // le panneau a sa copie
  panneau.changer('a', { nombre: 1 });
  assert.deepEqual(montre(), ['bande', 1, [1, 2, 3, 4, 5, 6], 0]);
  assert.equal(panneau.lire('a'), valeur, 'le tableau donné par l’extension');
  assert.throws(() => panneau.changer('a', { forme: 'anneau', nombre: 25 }), {
    message: '« a », nombre : un entier de 1 à 24 est attendu, pas 25',
  });
  assert.equal(essai.controle('a').nombre, 1);
});

test('les LED : l’élève ne les règle pas', async () => {
  const { panneau, essai } = creerFausseApi();
  panneau.decrire([{ type: 'leds', id: 'a', nom: 'A', nombre: 2 }]);
  await assert.rejects(essai.agir('a', Uint8Array.of(1, 2, 3)), {
    message: 'le contrôle « a » ne se règle pas : il ne fait que montrer',
  });
  assert.deepEqual(essai.controle('a').valeur, new Uint8Array(0));
});
