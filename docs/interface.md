# L'interface d'une extension

Une extension est un module JavaScript, dans un seul fichier. La plus petite, un thermomètre qui
annonce sa température en Bluetooth :

```js
export default {
  interface: 1,
  nom: 'Thermomètre',
  demarrer({ radio, panneau }) {
    const annoncer = (t) => radio.annoncer(Uint8Array.of(2, 0xff, t));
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
- `utile`, facultatif : `{ modules: ['bluetooth'], classes: ['Radio'] }`. Le menu place l'extension
  en premier pour un programme qui importe un de ces modules, ou qui utilise une de ces classes de
  `steami`.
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

## La radio

L'appareil a sa propre radio Bluetooth. Comme sur la carte, elle ne peut pas annoncer et écouter en
même temps : arrêter l'un avant de commencer l'autre. Les données sont des `Uint8Array`, les
adresses des textes comme `'c0:01:02:03:04:05'`. Chaque fonction renvoie une promesse, qui échoue
si la radio refuse ; il n'est pas obligatoire de l'attendre.

**`radio.annoncer(donnees, options)`** annonce 31 octets au plus, en boucle, jusqu'à la suivante ou
jusqu'à **`radio.arreterAnnonce()`**. `intervalle` est en millisecondes (100 par défaut, 20 au
moins) ; `reponse` est la réponse au scan, 31 octets au plus.

```js
await radio.annoncer(Uint8Array.of(2, 0x01, 0x06), { intervalle: 200 });
await radio.arreterAnnonce();
```

**`radio.scanner(fn)`** appelle `fn` pour chaque annonce entendue, jusqu'à **`radio.arreterScan()`**.
Avec `{ reponses: true }`, les réponses au scan arrivent aussi, avec `reponse` à `true`.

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

Se connecter à un appareil Bluetooth n'est pas encore possible.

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
  (`changer`, `ajouter`, `annoncer`…).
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
assert.deepEqual([...api.essai.annonces.at(-1)], [2, 0xff, 25]);
```
