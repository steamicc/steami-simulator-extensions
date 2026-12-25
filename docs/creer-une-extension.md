# Créer une extension

Une extension ajoute un appareil virtuel au simulateur de <https://python.steami.cc> : une station
météo, une balise de musée, un capteur de porte. L'élève règle l'appareil, et le programme de la carte
l'entend par radio. C'est un seul fichier, écrit en JavaScript, que l'élève ajoute en collant une
adresse.

![À gauche, le programme et ce qu'il affiche ; à droite, la station météo, avec son curseur et la réponse de la carte](images/station.webp)

Ce tutoriel construit cette station météo en une dizaine de minutes. Il suffit de connaître un peu
Python : le JavaScript est à copier. Si un message rouge apparaît, voir
[Quand il y a une erreur](#4-quand-il-y-a-une-erreur).

**Une extension n'est pas toujours utile.** Regarder d'abord :

- les appareils déjà dans le menu « + Ajouter » : une carte radio, un thermomètre Xiaomi, un
  téléphone ;
- un second onglet de l'éditeur : son programme joue une deuxième carte, que la première entend.

> **Sécurité.** Une extension s'exécute à part : elle ne peut ni voir la page, ni lire les projets de
> l'élève, ni aller sur Internet. Elle a seulement son panneau, sa radio et le nombre écrit dans
> quelques appels du programme.

## 1. Un premier appareil

Ouvrir <https://python.steami.cc>, choisir « Simulateur », remplacer le programme par celui-ci, puis
cliquer sur « Essayer » :

```python
from time import sleep_ms

from steami import Radio

radio = Radio()
radio.listen()

while True:
    print(radio.value("STATION"))
    sleep_ms(500)
```

Ce programme demande sans arrêt la valeur annoncée par un appareil nommé `STATION`. Il affiche `None` :
cet appareil n'existe pas encore. Le laisser tourner.

Sur l'ordinateur, créer un fichier `extension.mjs` avec un éditeur de texte simple (le Bloc-notes
convient), et y coller :

```js
export default {
  interface: 1,
  nom: 'Station météo',
  demarrer({ radio, panneau }) {
    panneau.decrire([{ type: 'ligne', id: 'etat', texte: 'Il fait 20 °C.' }]);
    radio.annoncerValeur('STATION', 20);
  },
};
```

Avec le Bloc-notes, choisir le type « Tous les fichiers » à l'enregistrement. Sinon, le fichier
s'appelle `extension.mjs.txt`.

Dans l'éditeur, sous la carte, l'onglet « Voisins » apparaît pour un programme qui utilise la radio. Y
choisir « + Ajouter », puis « Ouvrir un fichier… », et ouvrir ce fichier.

![Le menu « + Ajouter », avec « Ouvrir un fichier… » en dernier](images/menu.webp)

**Résultat :** « Station météo » apparaît, et le programme affiche `20`.

- `nom` est le nom affiché dans l'éditeur.
- `demarrer` est appelée quand l'appareil est ajouté.
- `panneau.decrire` donne la liste de ce que l'élève voit.
- `radio.annoncerValeur` annonce un nom et une valeur : un nombre entier ou un texte court. Le même
  programme entendrait une vraie carte qui exécute `radio.advertise("STATION", 20)`.

## 2. Ajouter un curseur

Remplacer tout le contenu du fichier par :

```js
export default {
  interface: 1,
  nom: 'Station météo',
  demarrer({ radio, panneau }) {
    function annoncer(temperature) {
      radio.annoncerValeur('STATION', temperature);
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

Enregistrer, puis cliquer sur « Recharger » à côté de la station. Firefox et Safari redemandent le
fichier.

**Résultat :** déplacer le curseur change le nombre affiché par le programme.

`action` est la fonction appelée à chaque changement ; elle reçoit la valeur du curseur.

## 3. Afficher la réponse de la carte

La carte va maintenant répondre par un texte. Remplacer le programme, puis cliquer sur « Essayer » :

```python
from time import sleep_ms

from steami import Radio

radio = Radio()
radio.listen()

while True:
    temperature = radio.value("STATION")
    print(temperature)
    if temperature is not None:
        radio.advertise("CARTE", "Gel !" if temperature <= 0 else "Pas de gel")
    sleep_ms(500)
```

Côté station, il faut une ligne de texte, et écouter. Remplacer le contenu du fichier, puis
« Recharger » :

```js
export default {
  interface: 1,
  nom: 'Station météo',
  demarrer({ radio, panneau }) {
    function annoncer(temperature) {
      radio.annoncerValeur('STATION', temperature);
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
      { type: 'ligne', id: 'reponse', texte: 'La carte ne dit rien.' },
    ]);
    annoncer(20);

    radio.ecouterValeurs(({ valeur, deLaCarte }) => {
      if (deLaCarte) panneau.changer('reponse', { texte: `La carte dit : ${valeur}` });
    });
  },
};
```

**Résultat :** la station affiche « La carte dit : Pas de gel ». À 0 °C ou moins, elle affiche
« La carte dit : Gel ! », au bout d'une à deux secondes.

- `radio.ecouterValeurs` appelle la fonction donnée quand une valeur nouvelle est entendue.
- `deLaCarte` vaut `true` pour la carte de l'élève : les autres voisins sont ignorés.
- `panneau.changer` modifie un contrôle, désigné par son `id`.

## 4. Quand il y a une erreur

En provoquer une : écrire `radio.anoncerValeur` au lieu de `radio.annoncerValeur`, enregistrer, puis
« Recharger ».

![« Extension arrêtée : son code a une erreur. », puis le numéro de la ligne et le message](images/erreur.webp)

La station s'arrête, et le message donne le numéro de la ligne à corriger. Le programme de la carte
continue. Corriger, enregistrer, puis « Recharger » : la station repart. (« Relancer » redémarre
l'extension sans relire le fichier.)

## 5. La donner aux élèves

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

**L'élève** ouvre un programme qui utilise la radio, choisit « + Ajouter » dans l'onglet « Voisins »,
puis « Ajouter par une adresse… », et colle l'adresse. L'extension reste ensuite dans son menu.

![Le champ « Adresse du dépôt de l'extension », rempli](images/adresse.webp)

**Après une correction**, déposer de nouveau le fichier. L'élève clique sur « Mettre à jour ». GitHub
peut donner l'ancienne version pendant 5 minutes.

## Aller plus loin

- **Partir du modèle** : le dossier [modele](../modele) contient la station de ce tutoriel, commentée,
  son programme et un `README.md` à compléter.
- **Un module à brancher sur la carte** : [Créer un module Jacdac](creer-un-module-jacdac.md).
- **Tous les contrôles et toutes les fonctions** : [l'interface d'une extension](interface.md).
- **Lire d'autres extensions**, de la plus simple à la plus longue :
  [thermomètre Xiaomi](../extensions/thermometre-xiaomi/extension.mjs) (le format d'un vrai
  appareil, octet par octet),
  [carte radio](../extensions/carte-radio/extension.mjs) (des messages),
  [téléphone](../extensions/telephone/extension.mjs) (une connexion).
- **Se connecter** à une carte qui propose un service Bluetooth :
  `const lien = await radio.connecter(radio.adresseCarte)`, puis
  [lire, écrire ou suivre ses valeurs](interface.md#se-connecter).
