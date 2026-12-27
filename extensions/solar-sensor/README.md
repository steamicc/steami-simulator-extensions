# Solar Sensor

Le capteur de lumière du Climate Action Kit de Forward Education, virtuel, pour essayer un programme
qui utilise la classe `SolarSensor` de `jacdac` sans avoir le module.

- **Lumière** : de 0 % (noir) à 100 % (le plus de lumière que mesure le capteur).

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import SolarSensor

soleil = SolarSensor()

while True:
    print(soleil.light_level(), "%")
    sleep_ms(1000)
```

## Et le vrai module ?

L'extension est écrite d'après la
[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/lightlevel/), et n'est pas encore comparée
à un vrai module.
