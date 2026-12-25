# Créer un module Jacdac

Un module Jacdac se branche sur la carte STeaMi avec un câble : un bouton, un capteur, un moteur. Une
extension peut en ajouter un au simulateur de <https://python.steami.cc>, même sans avoir le vrai.

Ce tutoriel construit un capteur d'humidité du sol, à planter dans un pot de fleurs. L'élève règle
l'humidité avec un curseur, ou arrose la plante, et le programme de la carte dit quand il faut le
faire. Il suffit de connaître un peu Python : le JavaScript est à copier.

![À gauche, le programme, et la console qui passe de « 20 % : il faut arroser » à « 34 % » ; à droite, sous « Modules Jacdac », le capteur « Humidité du sol » avec son curseur à 34 % et le bouton « Arroser »](images/module-jacdac.webp)

**D'abord, la station météo.** Le tutoriel [Créer une extension](creer-une-extension.md) explique
comment enregistrer un fichier `extension.mjs` et l'ouvrir dans l'éditeur. Celui-ci reprend à partir
de là.

## 1. Un premier module

Ouvrir <https://python.steami.cc>, choisir « Simulateur », remplacer le programme par celui-ci, puis
cliquer sur « Essayer ». Il sert pour tout le tutoriel.

```python
from struct import unpack
from time import sleep_ms

from jacdac import Module, Service


class ServiceHumiditeSol(Service):
    CLASS = 0x1D4AA3B3


class HumiditeSol(Module):
    _SERVICES = (ServiceHumiditeSol,)
    _NAME = "Humidite du sol"

    def humidite(self):
        octets = self._services[0].get(0x101) if self._bind() else None
        if octets is None:
            return None
        return unpack("<H", octets)[0] * 100 / 65535


capteur = HumiditeSol()

while True:
    humidite = capteur.humidite()
    if humidite is None:
        print("Pas de mesure")
    elif humidite < 30:
        print(round(humidite), "% : il faut arroser")
    else:
        print(round(humidite), "%")
    sleep_ms(500)
```

Le programme affiche `Humidite du sol: not on the Jacdac bus (J01)`, puis `Pas de mesure` : le module
n'est pas encore branché. Le laisser tourner.

Si la station météo est encore là, la retirer avec sa croix, dans l'onglet « Voisins ». Puis créer un
autre fichier `extension.mjs`, dans un nouveau dossier, et y coller :

```js
export default {
  interface: 2,
  nom: 'Humidité du sol',
  branchements: ['jacdac'],
  utile: { modules: ['jacdac'] },
  demarrer({ jacdac, panneau }) {
    const module = jacdac.brancher({ services: ['soilmoisture'] });
    const capteur = module.services[0];

    panneau.decrire([{ type: 'ligne', id: 'etat', texte: 'Le sol est à 40 %.' }]);
    capteur.changer('moisture', 0.4);
  },
};
```

Dans l'éditeur, sous la carte, à côté de « Modules Jacdac », choisir « + Ajouter », puis « Ouvrir un
fichier… », et ouvrir ce fichier. L'éditeur garde un seul fichier de ce nom : la station disparaît de
« Mes extensions », dans le menu de l'onglet « Voisins ».

**Résultat :** « Humidité du sol » apparaît, et le programme affiche `40 %`.

- `branchements: ['jacdac']` dit que l'appareil se branche sur le connecteur Jacdac. Il faut alors
  `interface: 2`.
- `utile` marque l'extension « utile pour ce programme » dans le menu, quand le programme importe
  `jacdac`.
- `jacdac.brancher` branche le module. Un module a un ou plusieurs **services**, un pour chaque chose
  qu'il sait faire. Celui-ci n'en a qu'un, `soilmoisture` : c'est le nom de l'humidité du sol dans la
  norme Jacdac.
- Un service a des **registres**, des cases qui contiennent une valeur. `capteur.changer` met une
  valeur dans le registre `moisture`, et le programme la lit. Elle va de 0, sec, à 1, mouillé : `0.4`
  donne 40 %.

### Ce que fait le programme

La bibliothèque `jacdac` n'a pas de classe pour ce capteur. Le programme écrit donc la sienne, en deux
parties :

- `ServiceHumiditeSol` donne le numéro du service dans la norme, `0x1D4AA3B3` ;
- `HumiditeSol` est le module, avec la liste de ses services et son nom dans les messages.

Dans `humidite()` :

- `self._bind()` cherche le module, et donne `False` s'il n'est pas branché ;
- `get(0x101)` lit le registre numéro `0x101`, `moisture`. La réponse est en octets, ou `None` ;
- `unpack` change ces octets en un nombre de 0 à 65535, ramené ensuite de 0 à 100.

## 2. Ajouter un curseur

Remplacer tout le contenu du fichier par :

```js
export default {
  interface: 2,
  nom: 'Humidité du sol',
  branchements: ['jacdac'],
  utile: { modules: ['jacdac'] },
  demarrer({ jacdac, panneau }) {
    const module = jacdac.brancher({ services: ['soilmoisture'] });
    const capteur = module.services[0];

    function mesurer(humidite) {
      capteur.changer('moisture', humidite / 100);
    }

    panneau.decrire([
      {
        type: 'curseur',
        id: 'humidite',
        nom: 'Humidité',
        min: 0,
        max: 100,
        valeur: 40,
        unite: '%',
        action: mesurer,
      },
    ]);
    mesurer(40);

    module.surBranchement((branche) => {
      if (branche) mesurer(panneau.lire('humidite'));
    });
  },
};
```

Enregistrer, puis cliquer sur « Recharger » à côté du capteur. Firefox et Safari redemandent le
fichier.

**Résultat :** déplacer le curseur change le nombre affiché. Au-dessous de 30, le programme ajoute
« il faut arroser ».

- `action` est la fonction appelée à chaque changement ; elle reçoit la valeur du curseur.
- `module.surBranchement` sert quand l'élève clique sur « Débrancher », puis « Brancher ». Comme un
  vrai module privé de courant, celui-ci a oublié sa mesure : la fonction lui redonne celle du curseur.

## 3. Arroser

Un bouton va faire monter l'humidité de 20 points, un par un, comme l'eau qui pénètre dans la terre.
Remplacer le contenu du fichier, puis « Recharger » :

```js
export default {
  interface: 2,
  nom: 'Humidité du sol',
  branchements: ['jacdac'],
  utile: { modules: ['jacdac'] },
  demarrer({ jacdac, panneau }) {
    const module = jacdac.brancher({ services: ['soilmoisture'] });
    const capteur = module.services[0];

    function mesurer(humidite) {
      capteur.changer('moisture', humidite / 100);
    }

    let minuteur = null;
    function arroser() {
      let reste = 20;
      clearInterval(minuteur);
      minuteur = setInterval(() => {
        const humidite = Math.min(100, panneau.lire('humidite') + 1);
        panneau.changer('humidite', { valeur: humidite });
        mesurer(humidite);
        reste = reste - 1;
        if (reste === 0) clearInterval(minuteur);
      }, 200);
    }

    panneau.decrire([
      {
        type: 'curseur',
        id: 'humidite',
        nom: 'Humidité',
        min: 0,
        max: 100,
        valeur: 40,
        unite: '%',
        action: mesurer,
      },
      { type: 'bouton', id: 'arroser', nom: 'Arroser', action: arroser },
    ]);
    mesurer(40);

    module.surBranchement((branche) => {
      if (branche) mesurer(panneau.lire('humidite'));
    });
  },
};
```

**Résultat :** mettre le curseur sur 20, puis cliquer sur « Arroser ». Le curseur avance seul, le
nombre monte, et « il faut arroser » disparaît à 30.

- `setInterval` appelle une fonction à intervalles réguliers, ici toutes les 200 millisecondes.
  `clearInterval` l'arrête, après 20 fois.
- Le premier `clearInterval` arrête l'arrosage en cours, quand l'élève clique de nouveau.
- `Math.min` garde le plus petit des deux nombres : l'humidité s'arrête à 100.
- `panneau.changer` déplace le curseur, sans appeler `action`. Il faut donc aussi appeler `mesurer`.

## 4. Quand ça ne marche pas

- **`not on the Jacdac bus` (J01)** : le module n'est pas ajouté, il est débranché, ou `CLASS` n'est
  pas le numéro de son service.
- **Le curseur ne change rien, ou `2 on the bus, using…` (J02)** : le module est ajouté deux fois. En
  retirer un. Le message n'apparaît qu'après « Essayer ».
- **Un message rouge à côté du module** : le code de l'extension a une erreur. Voir
  [Quand il y a une erreur](creer-une-extension.md#4-quand-il-y-a-une-erreur).

## 5. Le donner aux élèves

Déposer `extension.mjs` dans un dépôt public, comme pour
[la station météo](creer-une-extension.md#5-la-donner-aux-élèves).

**L'élève** a besoin de deux choses :

- l'adresse du dépôt, à coller avec « + Ajouter » à côté de « Modules Jacdac », puis « Ajouter par une
  adresse… » ;
- le programme, ou au moins ses deux classes. Il doit importer `jacdac` : sans cela, « Modules
  Jacdac » n'apparaît pas.

L'élève ajoute toujours ce module lui-même : l'éditeur ne branche pas seul une extension qui vient
d'une adresse ou d'un fichier.

## Aller plus loin

- **Partir du modèle** : le dossier [modele-jacdac](../modele-jacdac) contient le capteur de ce
  tutoriel, commenté, son programme et un `README.md` à compléter.
- **Changer de capteur** : le fichier [servicesJacdac.json](../outils/servicesJacdac.json) donne tous les
  services de la norme. Sous `"soilmoisture"` se trouvent le numéro de sa classe, `491430835`, soit
  `0x1D4AA3B3`, puis ses registres, avec leur numéro : `257`, soit `0x101`, pour `moisture`. Python
  accepte les deux écritures. Le plus simple pour commencer est le niveau d'eau, `waterlevel` : son
  registre `level` a le même numéro et le même format que `moisture`. Changer les noms du service et
  du registre dans l'extension, puis `CLASS` dans le programme. Un nom avec une apostrophe s'écrit entre
  guillemets : `nom: "Niveau d'eau"`.
- **Un capteur d'un autre format** que `u0.16` : changer aussi `unpack` et les calculs. Pour `distance`,
  en `u16.16`, retirer `/ 100` dans l'extension, et lire `unpack("<I", octets)[0] / 65536` dans le
  programme. Voir comment
  [lire une ligne du fichier](interface.md#daprès-la-norme-pas-daprès-le-module), puis
  [les formats](interface.md#les-formats).
- **Un moteur, un son, un évènement, un module à soi** :
  [l'interface d'une extension](interface.md#des-modules-jacdac).

**Et avec un vrai module ?** Le simulateur suit la [norme](https://jacdac.github.io/jacdac-docs/services/soilmoisture/),
pas un modèle du commerce. Un vrai capteur peut répondre plus lentement, ou s'écarter de la norme.
Essayer le programme avec lui avant la séance. Ses mesures dépendent aussi de la terre et de la
profondeur : chercher à partir de quel nombre il faut vraiment arroser.
