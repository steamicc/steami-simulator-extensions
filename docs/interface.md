# L'interface d'une extension

Pour une première extension, commencer par le tutoriel :
[Créer une extension](creer-une-extension.md).

Une extension est un module JavaScript, dans un seul fichier. La plus petite, un thermomètre qui
annonce sa température par radio :

```js
export default {
  interface: 1,
  nom: 'Thermomètre',
  demarrer({ radio, panneau }) {
    const annoncer = (t) => radio.annoncerValeur('THERMO', t);
    panneau.decrire([
      {
        type: 'curseur',
        id: 't',
        nom: 'Température',
        min: 0,
        max: 40,
        valeur: 20,
        action: annoncer,
      },
    ]);
    annoncer(20);
  },
};
```

- `interface` : la version de cette page, `1`.
- `nom` : celui de l'appareil dans l'éditeur, 40 caractères au plus.
- `utile`, facultatif : `{ modules: ['bluetooth'], classes: ['Radio'], fonctions: ['gap_scan'] }`.
  Le menu place l'extension en premier pour un programme qui importe un de ces modules, utilise une
  de ces classes de `steami` ou appelle une de ces fonctions.
- `demarrer({ radio, panneau, programme })` : appelée une fois, quand l'appareil est ajouté.

## Le dépôt d'une extension

Pour la donner aux élèves, un dépôt **public** contient :

- `extension.mjs` **à la racine** ;
- un `README.md`, qui dit à quoi elle sert.

L'élève colle l'adresse du dépôt dans l'éditeur (« + Ajouter », « Ajouter par une adresse… »). Hôtes
acceptés : github.com, gitlab.com, forge.apps.education.fr et codeberg.org. Un dépôt peut contenir
plusieurs extensions : donner alors l'adresse du dossier, copiée depuis le navigateur, par exemple
`https://github.com/compte/depot/tree/main/thermometre`. Le nom de la branche ne doit pas contenir
de `/`.

Après une modification, « Mettre à jour » charge la dernière version. GitHub peut donner
l'ancienne pendant 5 minutes.

## Le panneau

`panneau.decrire(liste)` décrit les contrôles, une seule fois. Chacun a un `type`, un `id` (lettres
sans accent et chiffres) et un `nom`, qui s'affiche.

```js
panneau.decrire([
  // Un curseur. pas vaut 1 par défaut.
  {
    type: 'curseur',
    id: 't',
    nom: 'Température',
    min: -10,
    max: 40,
    pas: 0.5,
    unite: '°C',
    action: (n) => {},
  },
  // Un nombre à écrire. action n'est appelée que pour un nombre entre min et max.
  { type: 'nombre', id: 'groupe', nom: 'Groupe', min: 0, max: 255, valeur: 1, action: (n) => {} },
  // Un texte. Sans bouton, action est appelée à chaque lettre.
  {
    type: 'champ',
    id: 'nom',
    nom: 'Nom',
    aide: 'Une phrase sous le champ.',
    action: (texte) => {},
  },
  // Avec un bouton, action est appelée à l'envoi, puis le champ se vide.
  { type: 'champ', id: 'message', nom: 'Message', bouton: 'Envoyer', action: (texte) => {} },
  { type: 'bouton', id: 'alerte', nom: 'Alerte', action: () => {} },
  // Un choix dans une liste, 50 au plus. Sans valeur, rien n'est choisi : ''.
  {
    type: 'choix',
    id: 'lieu',
    nom: 'Lieu',
    liste: [
      { valeur: 'dehors', nom: 'Dehors' },
      { valeur: 'dedans', nom: 'Dans la salle' },
    ],
    valeur: 'dedans',
    action: (valeur) => {},
  },
  // Une valeur affichée, une ligne de texte, une liste de messages (les 50 derniers).
  { type: 'valeur', id: 'lue', nom: 'Température lue', valeur: 21, unite: '°C' },
  { type: 'ligne', id: 'etat', texte: 'En attente' },
  { type: 'journal', id: 'messages', nom: 'Messages', vide: 'Aucun message.' },
  // Des contrôles repliés sous un titre. ouvert vaut false par défaut.
  { type: 'groupe', id: 'plus', nom: 'Plus de réglages', contenu: [{ type: 'ligne', texte: '…' }] },
]);
```

Quand `action` renvoie une phrase, elle s'affiche comme une erreur sous le contrôle, et le champ
garde son texte :

```js
const envoyer = (texte) => (texte === '' ? 'Écrire d’abord un message.' : undefined);
```

Un champ avec un bouton accepte aussi `nomBouton` (le nom complet du bouton pour un lecteur
d'écran) et `options` (des contrôles placés sous lui, qui précisent ce qui est envoyé).

**`panneau.changer(id, champs)`** change un contrôle. L'état d'un groupe est aussi sa `valeur`.

```js
panneau.changer('lue', { valeur: 22 });
panneau.changer('plus', { valeur: true }); // déplié
```

Avec `visible: false`, un contrôle est caché ; il garde sa valeur. C'est possible dès `decrire`.

```js
panneau.changer('alerte', { visible: false });
```

La `liste` d'un choix peut changer à tout moment. Ce que l'élève a choisi reste choisi, tant que
c'est encore dans la liste.

```js
panneau.changer('lieu', { liste: [{ valeur: 'dedans', nom: 'Dans la salle' }] });
```

**`panneau.lire(id)`** donne la valeur d'un contrôle : ce que l'élève a réglé ou écrit en dernier.

```js
const seuil = panneau.lire('t');
```

**`panneau.ajouter(id, message)`** ajoute une ligne à un journal. `de`, facultatif, dit de qui elle
vient ; `envoye: true` la place à droite, comme envoyée par l'appareil.

```js
panneau.ajouter('messages', { de: 'STeaMi-1A2B', texte: 'Bonjour' });
panneau.ajouter('messages', { envoye: true, texte: 'Salut' });
```

Les textes s'affichent tels quels : du HTML n'est pas interprété.

## Des valeurs par radio

Un nom et une valeur, comme `radio.advertise()` et `radio.value()` de `steami.Radio` dans le
programme de la carte. C'est le plus simple, et cela suffit à la plupart des appareils.

**`radio.annoncerValeur(nom, valeur)`** annonce une valeur, jusqu'à la suivante ou jusqu'à
**`radio.arreterAnnonce()`**. Le programme la lit avec `radio.value("STATION")`.

```js
radio.annoncerValeur('STATION', 21);
radio.annoncerValeur('STATION', 'pluie');
```

- Un **nombre** est arrondi à l'entier, de -32768 à 32767. Pour des dixièmes, annoncer dix fois la
  valeur (`t * 10`) et diviser par 10 dans le programme.
- Un **texte** est court : 26 octets au plus avec le nom. Une lettre accentuée en prend 2. Avec un
  nombre, le nom a 25 octets au plus.
- Une valeur qui ne convient pas est une erreur, qui arrête l'extension. Pour un texte écrit par
  l'élève, l'attraper et la montrer :

```js
const envoyer = (texte) => {
  try {
    radio.annoncerValeur('STATION', texte);
  } catch (erreur) {
    return erreur.message;
  }
};
```

**`radio.ecouterValeurs(fn)`** appelle `fn` quand une carte ou un appareil annonce une valeur, jusqu'à
**`radio.arreterScan()`**.

```js
radio.ecouterValeurs(({ nom, valeur, rssi, deLaCarte }) => {
  if (deLaCarte) panneau.changer('lue', { valeur });
});
```

- `deLaCarte` vaut `true` pour la carte simulée de l'onglet, `false` pour les autres.
- `valeur` est un nombre ou un texte, ou `null` quand il n'y a qu'un nom.
- `rssi` est la force du signal, en dBm : elle baisse avec la distance.
- `fn` est appelée la première fois, puis quand `nom`, `valeur` ou `rssi` change. Un appareil muet
  pendant 3 secondes est ensuite traité comme un nouveau.

Les deux vont ensemble, sans rien arrêter : la radio annonce et écoute à tour de rôle. Une valeur
peut donc mettre presque une seconde à arriver.

## Des octets par radio

Pour imiter un appareil qui a son propre format, comme le thermomètre Xiaomi.

L'appareil a sa propre radio Bluetooth. Comme sur la carte, elle ne peut pas annoncer et écouter en
même temps : avec `annoncer` et `scanner`, arrêter l'un avant de commencer l'autre. Arrêter aussi les
valeurs avant de passer aux octets, et l'inverse. Les données sont des `Uint8Array`, les adresses
des textes comme `'c0:01:02:03:04:05'`. `annoncer`, `scanner` et les deux fonctions d'arrêt renvoient
une promesse, qui échoue si la radio refuse ; il n'est pas obligatoire de l'attendre.

**`radio.annoncer(donnees, options)`** annonce 31 octets au plus, en boucle, jusqu'à la suivante ou
jusqu'à **`radio.arreterAnnonce()`**. `intervalle` est en millisecondes (100 par défaut, 20 au
moins) ; `reponse` est la réponse au scan, 31 octets au plus.

```js
await radio.annoncer(Uint8Array.of(2, 0x01, 0x06), { intervalle: 200 });
await radio.arreterAnnonce();
```

**`radio.scanner(fn)`** appelle `fn` pour chaque annonce entendue, jusqu'à **`radio.arreterScan()`**.
Avec `{ reponses: true }`, les réponses au scan arrivent aussi, avec `reponse` à `true`.
`connectable` dit si l'appareil qui annonce accepte une connexion.

```js
radio.scanner(({ adresse, donnees, rssi, reponse }) => console.log(adresse, rssi, donnees));
setTimeout(() => radio.arreterScan(), 5000);
```

**`radio.adresse`** est l'adresse de l'appareil, **`radio.nom`** son nom pour les cartes STeaMi
(`STeaMi-1A2B`), **`radio.adresseCarte`** l'adresse de la carte simulée de l'onglet.

```js
radio.scanner(({ adresse }) => {
  if (adresse === radio.adresseCarte) panneau.changer('etat', { texte: 'Carte entendue' });
});
```

## Se connecter

Un programme peut proposer des services Bluetooth, comme `communication/ble-temperature` des
exemples. **`radio.connecter(adresse)`** s'y connecte, et donne un `lien`. Une carte n'accepte une
connexion que pendant qu'elle annonce.

```js
const lien = await radio.connecter(radio.adresseCarte);
const octets = await lien.lire('181a', '2a6e'); // le service, puis la caractéristique
await lien.suivre('181a', '2a6e', (octets) => console.log(octets));
```

Les services et les caractéristiques se désignent par leur UUID, un texte : `'181a'`, ou les 128
bits avec des tirets. Les valeurs sont des `Uint8Array`.

- **`lien.lire(service, caracteristique)`** donne la valeur.
- **`lien.ecrire(service, caracteristique, octets)`** l'écrit, 253 octets au plus.
  `{ reponse: false }`, en plus, écrit sans attendre de réponse, si la caractéristique le permet.
- **`lien.suivre(service, caracteristique, fn)`** appelle `fn(octets)` à chaque changement annoncé.
- **`lien.services`** dit ce que l'autre appareil propose :
  `[{ uuid: '181a', caracteristiques: [{ uuid: '2a6e', lire, ecrire, ecrireSansReponse, suivre }] }]`,
  où les quatre derniers valent `true` ou `false`. **`lien.adresse`** est son adresse.
- **`lien.surDepart(fn)`** appelle `fn` une fois, quand l'autre appareil est parti : son programme
  s'est arrêté, ou son onglet est fermé.
- **`lien.fermer()`** termine la connexion. `surDepart` n'est alors pas appelée.

`connecter` abandonne après 10 secondes, ou le `delai` donné en millisecondes :
`radio.connecter(adresse, { delai: 3000 })`. Elle arrête aussi l'écoute commencée par
`radio.scanner` ; celle de `radio.ecouterValeurs` reprend ensuite. Un appareil a 4 connexions au plus, une par adresse.

Une demande peut échouer : le message de l'erreur est une phrase, qui peut être montrée à l'élève.
Une erreur que l'extension n'attrape pas l'arrête, sauf quand l'autre appareil est parti :
`surDepart` suffit alors.

```js
try {
  await lien.ecrire('181a', '2a6e', Uint8Array.of(1));
} catch (erreur) {
  panneau.changer('etat', { texte: erreur.message });
}
```

## Le programme

Une extension ne voit pas le programme de l'élève. **`programme.suivreAppel(nom, fn)`** lui donne
seulement le nombre écrit dans le premier appel d'une fonction, au début puis à chaque
changement : `4` pour `radio.set_group(4)`, `undefined` sans appel, `null` quand seule l'exécution
peut le dire. Une seule fonction suit chaque nom, 10 noms au plus.

```js
programme.suivreAppel('set_group', (n) => {
  if (n !== null) changerGroupe(n ?? 0);
});
```

## Ce qui est possible, et ce qui ne l'est pas

- Tout le langage JavaScript, `setTimeout` et `setInterval`, `TextEncoder`, `console.log` (dans la
  console du navigateur).
- Ni la page, ni Internet, ni `import` : tout est dans le fichier.
- 256 Ko au plus pour le fichier, 40 contrôles, 100 messages par seconde en moyenne vers l'éditeur
  (`changer`, `ajouter`, `annoncer`…). Une carte peut envoyer plus vite que cela : ne pas
  appeler `ajouter` ou `changer` à chaque valeur suivie, mais quelques fois par seconde.
- Une extension qui a une erreur, ou qui ne répond plus pendant quelques secondes (une boucle sans
  fin), est arrêtée. Sa ligne dans l'éditeur donne le message et le numéro de la ligne, avec un
  bouton « Relancer ».

## L'essayer sans l'éditeur

`outils/fausse-api.mjs` de ce dépôt remplace le simulateur dans un essai `node:test` : il joue
l'élève, le programme et les autres cartes.

```js
const api = creerFausseApi();
extension.demarrer(api);
await api.essai.agir('t', 25);
assert.deepEqual(api.essai.valeurs.at(-1), { nom: 'THERMO', valeur: 25 });
```

`api.essai.entendreValeur('CARTE', 1)` joue la carte qui annonce une valeur, et
`api.essai.annonces` donne les octets annoncés.

`api.essai.poserCarte` ajoute une carte où se connecter :

```js
const carte = api.essai.poserCarte({
  '181a': { '2a6e': { lire: true, suivre: true, valeur: Uint8Array.of(1) } },
});
const lien = await api.radio.connecter(api.radio.adresseCarte);
await lien.suivre('181a', '2a6e', (octets) => console.log(octets));
carte.changer('181a', '2a6e', Uint8Array.of(2)); // fn reçoit [2]
carte.partir(); // surDepart est appelée
```
