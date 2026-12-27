# Haptic

Le module vibreur du kit B de KittenBot, virtuel, pour essayer un programme qui utilise la classe `Haptic`
de `jacdac` sans avoir le module. Rien ne vibre ni ne sonne sur l'ordinateur.

- **Vibration** : la force en cours, de 0 à 100 %, ou « au repos ».
- **Dernière vibration** : sa durée et sa force, pour voir aussi les plus courtes. Le module compte par
  pas de 8 ms : 100 ms demandées en donnent 96.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import Haptic

vibreur = Haptic()

while True:
    vibreur.vibrate(200)
    sleep_ms(1000)
    vibreur.vibrate(500, 40)
    sleep_ms(1500)
```

## Et le vrai module ?

L'extension est écrite d'après la
[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/vibrationmotor/), et n'est pas encore
comparée à un vrai module. Un vrai moteur met un peu de temps à démarrer et peut ne pas tourner aux
forces les plus faibles.
