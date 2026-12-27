# Accelerometer

Le module accéléromètre du kit B de KittenBot, virtuel, pour essayer un programme qui utilise la classe
`Accelerometer` de `jacdac` sans avoir le module. Celui de la carte est un autre capteur, réglé dans
« Inclinaison » du simulateur.

- **Vers l'avant**, de -180 à 180° : un nombre négatif penche le module vers l'arrière.
- **Vers la droite**, de -90 à 90° : un nombre négatif le penche vers la gauche.
- La position que le module reconnaît : « À plat », « Penché à gauche »… Chaque changement envoie un
  geste au programme. « En biais » n'en envoie pas.
- **Secouer**, **Faire tomber** : pendant une seconde, les mesures changent aussi.
- **Retourner** : à l'envers, ou de nouveau à plat.

| Position ou bouton | Geste de `was_gesture()`  |
| ------------------ | ------------------------- |
| À plat             | `"face_up"`               |
| À l'envers         | `"face_down"`             |
| Penché à gauche    | `"tilt_left"`             |
| Penché à droite    | `"tilt_right"`            |
| Penché en avant    | `"tilt_down"`             |
| Penché en arrière  | `"tilt_up"`               |
| Secouer            | `"shake"`, `"2g"`, `"3g"` |
| Faire tomber       | `"freefall"`              |

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import Accelerometer

capteur = Accelerometer()

while True:
    print(capteur.read())
    if capteur.was_gesture("shake"):
        print("Secoué !")
    sleep_ms(200)
```

## Et le vrai module ?

L'extension est écrite d'après la
[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/accelerometer/) et d'après la bibliothèque
de la carte, et n'est pas encore comparée à un vrai module. L'inclinaison à partir de laquelle il
reconnaît une position, un peu plus de 53°, est un ordre de grandeur.
