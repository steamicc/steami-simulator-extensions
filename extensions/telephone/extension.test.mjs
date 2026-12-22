// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from '../../outils/fausse-api.mjs';
import extension, { montrerMesure, montrerOctets, nomDans } from './extension.mjs';

const octets = (texte) => new TextEncoder().encode(texte);
const annonce = (nom) => {
  const lettres = octets(nom);
  return Uint8Array.of(2, 0x01, 0x06, lettres.length + 1, 0x09, ...lettres);
};
const CARTE = 'c0:01:02:03:04:05';
const SERIE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const TEMPERATURE = {
  '181a': { '2a6e': { lire: true, suivre: true, valeur: Uint8Array.of(0x66, 0x08) } },
};
const PORT_SERIE = { [SERIE]: { [TX]: { suivre: true }, [RX]: { ecrire: true } } };

// Le téléphone ; le temps est celui de l'essai. passer(ms) laisse aussi finir les promesses.
function poser(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const api = creerFausseApi({ adresseCarte: CARTE });
  extension.demarrer(api);
  const { essai } = api;
  const passer = async (ms = 250) => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
    t.mock.timers.tick(ms);
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const montre = (id) => essai.controle(id).visible;
  return {
    ...{ api, essai, passer, montre },
    etat: () => essai.controle('etat').texte,
    textes: () => essai.controle('textes').messages.map((m) => m.texte),
    // Une carte de ces services, trouvée puis connectée.
    async connecter(services, nom = 'STeaMi-temp') {
      const carte = essai.poserCarte(services);
      await essai.agir('chercher');
      essai.entendre(annonce(nom), { connectable: true });
      await essai.agir('connecter');
      await passer();
      return carte;
    },
  };
}

test('le nom dans une annonce', () => {
  assert.equal(nomDans(annonce('STeaMi-temp')), 'STeaMi-temp');
  assert.equal(nomDans(Uint8Array.of(2, 1, 6)), null);
  assert.equal(nomDans(Uint8Array.of(0, 9, 65)), null);
  assert.equal(nomDans(Uint8Array.of(9, 9, 65)), 'A', 'un bloc plus long que l’annonce');
  assert.equal(nomDans(new Uint8Array(0)), null);
});

test('des octets : en hexadécimal, avec le texte quand c’en est un', () => {
  assert.equal(montrerOctets(new Uint8Array(0)), 'vide');
  assert.equal(montrerOctets(Uint8Array.of(0, 255)), '00 FF');
  assert.equal(montrerOctets(octets('Zoé !')), '5A 6F C3 A9 20 21 « Zoé ! »');
  assert.equal(montrerOctets(new Uint8Array(100)), `${'00 '.repeat(20)}…`);
});

test('chercher : les appareils qui acceptent une connexion, avec leur nom', async (t) => {
  const { essai, etat, montre, passer } = poser(t);
  assert.deepEqual(['chercher', 'appareils', 'connecter', 'deconnecter'].map(montre), [
    ...[true, false, false, false],
  ]);
  await essai.agir('chercher');
  assert.equal(etat(), 'Recherche…');
  const noms = () => essai.controle('appareils').liste.map((o) => o.nom);
  essai.entendre(annonce('Balise'), { adresse: 'c0:00:00:00:00:01' });
  assert.equal(montre('connecter'), false, 'une balise n’accepte pas de connexion');

  // Le nom peut arriver après, dans la réponse au scan.
  essai.entendre(Uint8Array.of(2, 1, 6), { connectable: true });
  assert.deepEqual(noms(), [CARTE]);
  essai.entendre(annonce('Un'), { reponse: true });
  essai.entendre(annonce('Deux'), { adresse: 'c0:00:00:00:00:02', connectable: true });
  assert.deepEqual(noms(), ['Un', 'Deux']);
  assert.equal(essai.controle('appareils').valeur, CARTE, 'le premier est choisi');
  await essai.agir('appareils', 'c0:00:00:00:00:02');
  essai.entendre(annonce('Deux'), { adresse: 'c0:00:00:00:00:03', connectable: true });
  assert.deepEqual(noms(), ['Un', 'Deux (c0:00:00:00:00:02)', 'Deux (c0:00:00:00:00:03)']);
  assert.equal(essai.controle('appareils').valeur, 'c0:00:00:00:00:02', 'le choix reste');

  await passer(30_000);
  essai.entendre(annonce('Tard'), { adresse: 'c0:00:00:00:00:04', connectable: true });
  assert.equal(noms().length, 3, 'la recherche est finie');
  assert.equal(etat(), '');
  await essai.agir('chercher');
  assert.equal(montre('appareils'), false, 'une nouvelle liste');
  await passer(30_000);
  assert.match(etat(), /^Aucun appareil trouvé/);
});

test('une mesure : lue, suivie ; la carte part ; connecté de nouveau', async (t) => {
  const { essai, etat, montre, passer, connecter } = poser(t);
  let carte = await connecter(TEMPERATURE);
  assert.equal(etat(), 'Connecté à STeaMi-temp.');
  const montres = ['chercher', 'appareils', 'connecter', 'deconnecter', 'temperature', 'humidite'];
  assert.deepEqual(montres.map(montre), [false, false, false, true, true, false]);
  assert.deepEqual(['textes', 'envoi', 'autres'].map(montre), [false, false, false]);
  const { valeur, unite } = essai.controle('temperature');
  assert.deepEqual([valeur, unite], ['21,5', '°C']);
  carte.changer('181a', '2a6e', Uint8Array.of(0x9c, 0xff));
  await passer();
  assert.equal(essai.controle('temperature').valeur, '-1');

  carte.partir();
  assert.match(etat(), /^La carte est partie/);
  assert.deepEqual(montres.map(montre), [true, true, true, false, false, false]);
  await essai.agir('connecter');
  await passer();
  assert.match(etat(), /^Pas de réponse.* programme de la carte/);
  assert.equal(montre('connecter'), true);
  carte = await connecter(TEMPERATURE);
  assert.equal(essai.controle('temperature').valeur, '21,5');
  await essai.agir('deconnecter');
  assert.equal(etat(), 'Déconnecté.');
  carte.partir();
  assert.equal(etat(), 'Déconnecté.');
});

test('les mesures : chacune dans son format, et une autre taille en hexadécimal', async (t) => {
  const { essai, connecter } = poser(t);
  await connecter({
    '181a': {
      '2a6f': { lire: true, valeur: Uint8Array.of(0x88, 0x13) },
      '2a6d': { lire: true, valeur: Uint8Array.of(0x02, 0x76, 0x0f, 0x00) },
      '2a6e': { lire: true, valeur: octets('21.5') },
    },
    '180f': { '2a19': { lire: true, valeur: Uint8Array.of(90) } },
  });
  const lu = (id) => [essai.controle(id).valeur, essai.controle(id).unite];
  assert.deepEqual(lu('humidite'), ['50', '%']);
  assert.deepEqual(lu('pression'), [(1013.25).toLocaleString('fr-FR'), 'hPa']);
  assert.deepEqual(lu('batterie'), ['90', '%']);
  assert.deepEqual(lu('temperature'), ['32 31 2E 35 « 21.5 »', null]);
  // Une vue qui ne commence pas au début de son tampon.
  const mesure = { taille: 1, lire: (vue) => vue.getUint8(0), unite: null };
  assert.equal(montrerMesure(mesure, Uint8Array.of(1, 2).subarray(1)).valeur, '2');
});

test('la liaison série : les textes, dans les deux sens', async (t) => {
  const { essai, textes, montre, passer, connecter } = poser(t);
  const carte = await connecter(PORT_SERIE, 'WB55-UART');
  assert.deepEqual(['textes', 'envoi', 'autres'].map(montre), [true, true, false]);
  carte.changer(SERIE, TX, octets('21.5\n'));
  // Une lettre accentuée coupée en deux.
  const [debut, fin] = [octets('\r\né').subarray(0, 3), octets('é\n').subarray(1)];
  carte.changer(SERIE, TX, debut);
  carte.changer(SERIE, TX, fin);
  await passer();
  assert.equal(textes().join(), '21.5,é');

  await essai.agir('envoi', 'Été');
  assert.deepEqual(carte.ecrits, [{ service: SERIE, caracteristique: RX, octets: octets('Été') }]);
  assert.deepEqual(essai.controle('textes').messages.at(-1), { envoye: true, texte: 'Été' });
  await essai.agir('envoi', '');
  assert.equal(essai.controle('envoi').erreur, 'Écrire d’abord un texte.');
  await essai.agir('envoi', 'a'.repeat(300));
  assert.equal(essai.controle('envoi').erreur, 'Trop long : 300 octets, 253 au plus.');
});

test('une carte qui envoie sans arrêt : quelques lignes à la fois, et le nombre des autres', async (t) => {
  const { api, textes, passer, connecter } = poser(t);
  const carte = await connecter(PORT_SERIE);
  let messages = 0;
  const { ajouter } = api.panneau;
  api.panneau.ajouter = (...args) => ajouter(...args, (messages += 1));
  for (let i = 0; i < 1000; i++) carte.changer(SERIE, TX, octets(`ligne ${i}\n`));
  await passer();
  assert.equal(messages, 6);
  assert.deepEqual(textes(), [
    '(995 lignes non affichées)',
    ...[995, 996, 997, 998, 999].map((i) => `ligne ${i}`),
  ]);
});

test('les UUID d’un élève : leurs octets, ou ce qui se fait avec', async (t) => {
  const { essai, montre, passer, connecter } = poser(t);
  const sien = (n) => `1234567${n}-1234-5678-1234-56789abcdef0`;
  const carte = await connecter({
    [sien(0)]: {
      [sien(1)]: { lire: true, suivre: true, valeur: octets('oui') },
      [sien(2)]: { ecrire: true },
    },
  });
  const autres = essai.controle('autres');
  assert.deepEqual([autres.nom, autres.valeur, autres.visible], ['2 autres valeurs', true, true]);
  const lu = (id) => [essai.controle(id).nom, essai.controle(id).valeur];
  assert.deepEqual(lu('autre1'), [sien(1), '6F 75 69 « oui »']);
  assert.deepEqual(lu('autre2'), [sien(2), 'écriture seulement']);
  assert.equal(montre('autre3'), false);
  carte.changer(sien(0), sien(1), Uint8Array.of(1));
  await passer();
  assert.deepEqual(lu('autre1'), [sien(1), '01']);
  await essai.agir('deconnecter');
  assert.equal(montre('autres'), false);

  // À côté d'une mesure : repliées, et les premières seulement.
  const siennes = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [sien(n), { lire: true }]));
  await connecter({ ...TEMPERATURE, [sien(0)]: siennes });
  assert.deepEqual([autres.nom, autres.valeur], ['7 autres valeurs', false]);
  assert.equal(montre('autre6'), true);
  assert.equal(essai.controle('reste').texte, 'Et 1 de plus, non affichées.');
});

test('appuyer deux fois sur « Se connecter » ne casse rien', async (t) => {
  const { essai, etat, passer } = poser(t);
  essai.poserCarte(TEMPERATURE);
  await essai.agir('chercher');
  essai.entendre(annonce('Carte'), { connectable: true });
  const { action } = essai.controle('connecter');
  action();
  action();
  await passer();
  assert.equal(etat(), 'Connecté à Carte.');
});
