# Extensions du simulateur STeaMi

Des appareils virtuels pour le simulateur de l'éditeur MicroPython de la carte STeaMi,
<https://python.steami.cc>. Ils apparaissent dans le bloc « Appareils voisins » d'un programme qui
utilise la radio ou le Bluetooth, et parlent avec lui comme le ferait un vrai appareil posé à côté
de la carte.

Une extension peut aussi être un module Jacdac, branché sur la carte simulée :
[docs/interface.md](docs/interface.md#des-modules-jacdac).

| Appareil                                                      | Pour                                                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [Carte radio](extensions/carte-radio/README.md)               | un programme qui utilise `steami.Radio`, sans deuxième carte                          |
| [Thermomètre Xiaomi](extensions/thermometre-xiaomi/README.md) | un programme qui utilise le module `xiaomi_ble`, sans vrai thermomètre                |
| [Téléphone](extensions/telephone/README.md)                   | un programme qui attend une connexion Bluetooth, sans vrai téléphone                  |
| [Servo](extensions/servo/README.md)                           | un programme qui utilise `jacdac.Servo`, sans le module Servo du kit B                |
| [Env Sensor](extensions/env-sensor/README.md)                 | un programme qui mesure la température et l'humidité de l'air avec `jacdac.EnvSensor` |
| [Moisture Sensor](extensions/moisture-sensor/README.md)       | un programme qui mesure l'humidité du sol avec `jacdac.MoistureSensor`                |
| [Solar Sensor](extensions/solar-sensor/README.md)             | un programme qui mesure la lumière avec `jacdac.SolarSensor`                          |
| [Sonar Sensor](extensions/sonar-sensor/README.md)             | un programme qui mesure une distance avec `jacdac.SonarSensor`                        |
| [Ultrasonic Sensor](extensions/ultrasonic-sensor/README.md)   | un programme qui mesure une distance avec `jacdac.UltrasonicSensor`                   |
| [Line Sensor](extensions/line-sensor/README.md)               | un programme qui suit une ligne avec `jacdac.LineSensor`                              |
| [Relay](extensions/relay/README.md)                           | un programme qui ouvre et ferme un contact avec `jacdac.Relay`                        |
| [Haptic](extensions/haptic/README.md)                         | un programme qui fait vibrer avec `jacdac.Haptic`                                     |
| [RGB Strip](extensions/rgb-strip/README.md)                   | un programme qui allume une bande de LED avec `jacdac.RgbStrip`                       |
| [Accelerometer](extensions/accelerometer/README.md)           | un programme qui mesure une inclinaison avec `jacdac.Accelerometer`                   |
| [Module Power](extensions/power/README.md)                    | les modules qui demandent plus de courant : `Servo`, `Relay` et `RgbStrip`            |
| [pH Sensor](extensions/ph-sensor/README.md)                   | un programme qui mesure le pH du liquide avec `jacdac.PhSensor`                       |

## Écrire son extension

**Commencer par le tutoriel : [Créer une extension](docs/creer-une-extension.md).** En une dizaine
de minutes, il construit une station météo, puis la donne aux élèves. Il suffit de connaître un peu
Python.

- [modele/](modele) : la station du tutoriel, à copier et à changer ;
- [Créer un module Jacdac](docs/creer-un-module-jacdac.md) : le tutoriel d'un capteur branché sur la
  carte, et son modèle, [modele-jacdac/](modele-jacdac) ;
- [docs/interface.md](docs/interface.md) : tout ce qu'une extension peut utiliser.

Une extension tient dans **un seul fichier JavaScript**, `extension.mjs`, sans rien à installer ni à
compiler. Elle vit dans le dépôt de son auteur : il n'est pas nécessaire de passer par celui-ci. Elle
s'exécute à part, sans accès à la page, aux projets de l'élève ni à Internet.

## Ce dépôt

```
catalogue.json                    les appareils que l'éditeur propose à tous
interface.json                    ce qu'une extension peut utiliser, vérifié aussi par l'éditeur
extensions/<id>/extension.mjs     l'extension
extensions/<id>/*.test.mjs        ses essais
extensions/<id>/README.md         à quoi elle sert
outils/fausse-api.mjs             le simulateur sans l'éditeur, pour les essais
outils/fausse-jacdac.mjs          ses modules Jacdac
outils/servicesJacdac.json        les services de la norme Jacdac, la même table que l'éditeur
modele/                           une extension à copier, hors du catalogue
modele-jacdac/                    un module Jacdac à copier, hors du catalogue
docs/creer-une-extension.md       le tutoriel
docs/creer-un-module-jacdac.md    celui d'un module Jacdac
docs/interface.md                 la référence
```

```bash
npm ci
npm test                 # les essais, avec node:test
npm run lint
npm run format
```

Pour essayer ce dépôt dans une copie locale de
[l'éditeur](https://github.com/steamicc/micropython-steami-editor) :
`EXTENSIONS_LOCALES=<ce dossier> npm run dev -w apps/editor`.

### Générer un capteur Jacdac

Quand le module est dans le catalogue de Jacdac, et que sa classe existe dans la bibliothèque, une
commande écrit l'extension, son essai et son `README.md`, puis fait les inscriptions de « Ajouter un
appareil » :

```bash
npm run new-sensor -- PhSensor --product 931094303 --measures "le pH du liquide" --method ph
```

- `PhSensor` : la classe de la bibliothèque ; `--product` : le numéro du module dans
  [devices.json](https://github.com/microsoft/jacdac/blob/main/dist/devices.json) ;
- `--measures` : ce que mesure le capteur, avec son article ;
- `--method` : la méthode de la classe, quand elle n'a pas le nom du registre ;
- `--range min,max,départ[,pas]` : le curseur, quand l'unité ne suffit pas à le choisir.

Elle ne connaît que les capteurs simples : un seul service, dont la mesure est un nombre. Les autres
modules s'écrivent à la main. Relire ensuite les textes et les bornes du curseur.

### Ajouter un appareil

1. Créer `extensions/<id>/` avec `extension.mjs`, au moins un essai et un `README.md`.
2. L'inscrire dans `catalogue.json` : `id`, `nom`, et `utile` (les classes de `steami` ou de
   `jacdac`, les modules ou les fonctions qui font dire au menu « utile pour ce programme »), comme
   dans l'extension. À partir de `interface: 2`, y répéter aussi ses `branchements`. Un module Jacdac se
   branche seul quand un programme prend une de ses `classes` à `jacdac`. `avec` donne les classes des
   modules qu'il accompagne.
3. Ajouter son nom aux scopes de `commitlint.config.js`.

### Publier

Les commits et les titres de PR sont en anglais, au format Conventional Commits :
`feat(radio): Add the radio board.`. À chaque fusion sur `main`, semantic-release calcule la version
et prépare une release en brouillon ; `archive.yml` y attache
`steami-simulator-extensions-vX.Y.Z.zip` et sa somme de contrôle, puis la publie. L'éditeur épingle
cette archive (version et sha256) et un robot suit les releases.

## Licence

[GPL-3.0-or-later](LICENSE)

`outils/servicesJacdac.json` vient de [Jacdac](https://github.com/microsoft/jacdac), sous licence MIT
([outils/LICENSE-jacdac](outils/LICENSE-jacdac)).
