# Créer une extension

Une extension ajoute un appareil virtuel au simulateur de <https://python.steami.cc> : une station
météo, une balise de musée, un capteur de porte. L'élève règle l'appareil, et le programme de la carte
l'entend par radio. C'est un seul fichier, écrit en JavaScript, que l'élève ajoute en collant une
adresse.

![À gauche, le programme et ce qu'il affiche ; à droite, la station météo, avec son curseur et son bouton](images/station.webp)

Ce tutoriel construit cette station météo en 15 minutes environ. Il suffit de connaître un peu
Python : le JavaScript est à copier. Si un message rouge apparaît, voir
[Quand il y a une erreur](#5-quand-il-y-a-une-erreur).

**Une extension n'est pas toujours utile.** Regarder d'abord :

- les appareils déjà dans le menu « + Ajouter » : une carte radio, un thermomètre Xiaomi, un
  téléphone ;
- un second onglet de l'éditeur : son programme joue une deuxième carte, que la première entend.

> **Sécurité.** Une extension s'exécute à part : elle ne peut ni voir la page, ni lire les projets de
> l'élève, ni aller sur Internet. Elle a seulement son panneau, sa radio et le nombre écrit dans
> quelques appels du programme.

## 1. Un premier appareil

Ouvrir <https://python.steami.cc>, choisir « Simulateur », puis remplacer le programme par celui-ci :

```python
from time import sleep_ms

from steami import Radio

radio = Radio()
radio.listen()

while True:
    print(radio.value("STATION"))
    sleep_ms(500)
```

Ce programme demande sans arrêt le nombre annoncé par un appareil nommé `STATION`. Comme il utilise la
radio, le bloc « Appareils voisins » apparaît sous la carte.

Sur l'ordinateur, créer un fichier `extension.mjs` avec un éditeur de texte simple (le Bloc-notes
convient), et y coller :

```js
export default {
  interface: 1,
  nom: 'Station météo',
  demarrer({ panneau }) {
    panneau.decrire([{ type: 'ligne', id: 'etat', texte: 'Il fait 20 °C.' }]);
  },
};
```

Avec le Bloc-notes, choisir le type « Tous les fichiers » à l'enregistrement. Sinon, le fichier
s'appelle `extension.mjs.txt`.

Dans « Appareils voisins », choisir « + Ajouter », puis « Ouvrir un fichier… », et ouvrir ce fichier.

![Le menu « + Ajouter », avec « Ouvrir un fichier… » en dernier](images/menu.webp)

**Résultat :** « Station météo » apparaît, avec la phrase « Il fait 20 °C. ».

`nom` est le nom affiché. `demarrer` est appelée quand l'appareil est ajouté, et `panneau.decrire`
donne la liste de ce que l'élève voit.

## 2. Parler à la carte

Cliquer sur « Essayer » : le programme affiche `None`, car la station ne dit encore rien. Laisser le
programme tourner, et remplacer tout le contenu du fichier par :

```js
export default {
  interface: 1,
  nom: 'Station météo',
  demarrer({ radio, panneau }) {
    const nom = new TextEncoder().encode('STATION');

    function annoncer(temperature) {
      radio.annoncer(Uint8Array.of(nom.length + 1, 0x09, ...nom, 2, 0xff, temperature));
    }

    panneau.decrire([{ type: 'ligne', id: 'etat', texte: 'Il fait 20 °C.' }]);
    annoncer(20);
  },
};
```

Enregistrer, puis cliquer sur « Recharger » à côté de la station. Firefox et Safari redemandent le
fichier.

**Résultat :** le programme affiche `20`.

La ligne `radio.annoncer(…)` est à copier telle quelle. Une annonce radio est une suite d'octets
(des nombres de 0 à 255), rangés ici en deux blocs. Chaque bloc commence par sa longueur, puis son
type :

| Longueur         | Type                | Contenu                   |
| ---------------- | ------------------- | ------------------------- |
| `nom.length + 1` | `0x09` : un nom     | `...nom` : les lettres    |
| `2`              | `0xff` : une donnée | `temperature` : un nombre |

Le nombre est un entier, de -128 à 127. C'est la forme que lit `radio.value()` : le même programme
entendrait une vraie carte qui exécute `radio.advertise("STATION", 20)`.

## 3. Ajouter un curseur

Remplacer le contenu du fichier, puis « Recharger » :

```js
export default {
  interface: 1,
  nom: 'Station météo',
  demarrer({ radio, panneau }) {
    const nom = new TextEncoder().encode('STATION');

    function annoncer(temperature) {
      radio.annoncer(Uint8Array.of(nom.length + 1, 0x09, ...nom, 2, 0xff, temperature));
    }

    panneau.decrire([
      {
        type: 'curseur',
        id: 'temperature',
        nom: 'Température',
        min: -10,
        max: 40,
        valeur: 20,
        unite: '°C',
        action: annoncer,
      },
    ]);
    annoncer(20);
  },
};
```

**Résultat :** déplacer le curseur change le nombre affiché par le programme.

`action` est la fonction appelée à chaque changement ; elle reçoit la valeur du curseur.

## 4. Écouter la carte

La carte va maintenant répondre : `1` s'il gèle, `0` sinon. Cliquer sur « Arrêter », et remplacer le
programme par :

```python
from time import sleep_ms

from steami import Radio

radio = Radio()
radio.listen()

while True:
    temperature = radio.value("STATION")
    if temperature is None:
        print("Station non entendue")
    else:
        gel = 1 if temperature <= 0 else 0
        print(temperature, "°C, gel :", gel)
        radio.advertise("CARTE", gel, size=1)
    sleep_ms(500)
```

Côté station, il faut un bouton et une ligne de texte. Remplacer le contenu du fichier, puis
« Recharger » :

```js
export default {
  interface: 1,
  nom: 'Station météo',
  demarrer({ radio, panneau }) {
    const nom = new TextEncoder().encode('STATION');
    let ecoute = false;

    function annoncer() {
      if (ecoute) return;
      const temperature = panneau.lire('temperature');
      radio.annoncer(Uint8Array.of(nom.length + 1, 0x09, ...nom, 2, 0xff, temperature));
    }

    async function ecouter() {
      if (ecoute) return;
      ecoute = true;
      let reponse = 'Aucune réponse de la carte.';
      panneau.changer('reponse', { texte: 'Écoute…' });
      await radio.arreterAnnonce();
      await radio.scanner(({ adresse, donnees }) => {
        if (adresse !== radio.adresseCarte) return;
        reponse = donnees.at(-1) === 1 ? 'La carte signale du gel.' : 'La carte : pas de gel.';
      });
      await new Promise((suite) => setTimeout(suite, 2000));
      await radio.arreterScan();
      ecoute = false;
      panneau.changer('reponse', { texte: reponse });
      annoncer();
    }

    panneau.decrire([
      {
        type: 'curseur',
        id: 'temperature',
        nom: 'Température',
        min: -10,
        max: 40,
        valeur: 20,
        unite: '°C',
        action: annoncer,
      },
      { type: 'bouton', id: 'ecouter', nom: 'Écouter la carte', action: ecouter },
      { type: 'ligne', id: 'reponse', texte: '' },
    ]);
    annoncer();
  },
};
```

Cliquer sur « Essayer », régler la température à -5 °C, attendre que le programme affiche `gel : 1`,
puis cliquer sur « Écouter la carte ».

**Résultat :** après 2 secondes, la station affiche « La carte signale du gel. ».

- La radio ne peut pas annoncer et écouter en même temps. `ecouter` arrête donc l'annonce, écoute
  2 secondes, puis annonce de nouveau.
- `await` attend la fin d'une action avant de passer à la suivante. Il ne s'écrit que dans une
  fonction `async`.
- `radio.adresseCarte` est l'adresse de la carte de l'élève : les autres appareils sont ignorés.
- `donnees.at(-1)` est le dernier octet de l'annonce, donc le nombre envoyé par la carte.
- `panneau.lire` donne la valeur d'un contrôle, et `panneau.changer` le modifie.

## 5. Quand il y a une erreur

En provoquer une : écrire `radio.anoncer` au lieu de `radio.annoncer`, enregistrer, « Recharger ».

![« Extension arrêtée : son code a une erreur. », puis le numéro de la ligne et le message](images/erreur.webp)

La station s'arrête, et le message donne le numéro de la ligne à corriger. Le programme de la carte
continue. Corriger, enregistrer, puis « Recharger » : la station repart. (« Relancer » redémarre
l'extension sans relire le fichier.)

## 6. La donner aux élèves

Il faut un dépôt **public** : un dossier en ligne, que tout le monde peut lire. Tout se fait dans le
navigateur, avec un compte.

**Sur GitHub**

1. En haut à droite, « + », puis « New repository ».
2. Donner un nom, choisir « Public », cocher l'ajout d'un « README », puis « Create repository ».
3. Dans le dépôt, « Add file », puis « Upload files » : y déposer `extension.mjs`.
4. Valider avec « Commit changes ».

**Sur la forge de l'Éducation nationale**, <https://forge.apps.education.fr>

1. « Nouveau projet », puis « Créer un projet vide ».
2. Donner un nom, choisir le niveau de visibilité « Public », garder « Initialiser le dépôt avec un
   README », puis « Créer le projet ».
3. Dans le projet, « + », puis « Téléverser un fichier » : choisir `extension.mjs` et valider.

Le fichier doit s'appeler exactement `extension.mjs`. L'adresse à donner est celle de la page du
dépôt, par exemple `https://github.com/compte/station-meteo`.

**L'élève** ouvre un programme qui utilise la radio, choisit « + Ajouter », puis « Ajouter par une
adresse… », et colle l'adresse. L'extension reste ensuite dans son menu.

![Le champ « Adresse du dépôt de l'extension », rempli](images/adresse.webp)

**Après une correction**, déposer de nouveau le fichier. L'élève clique sur « Mettre à jour ». GitHub
peut donner l'ancienne version pendant 5 minutes.

## Aller plus loin

- **Partir du modèle** : le dossier [modele](../modele) contient la station de ce tutoriel, commentée,
  son programme et un `README.md` à compléter.
- **Tous les contrôles et toutes les fonctions** : [l'interface d'une extension](interface.md).
- **Lire d'autres extensions**, de la plus simple à la plus longue :
  [thermomètre Xiaomi](../extensions/thermometre-xiaomi/extension.mjs) (des nombres à virgule),
  [carte radio](../extensions/carte-radio/extension.mjs) (des messages),
  [téléphone](../extensions/telephone/extension.mjs) (une connexion).
- **Se connecter** à une carte qui propose un service Bluetooth :
  `const lien = await radio.connecter(radio.adresseCarte)`, puis
  [lire, écrire ou suivre ses valeurs](interface.md#se-connecter).
