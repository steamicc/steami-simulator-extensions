# pH Sensor

Un capteur Jacdac de Forward Education, qui mesure le pH du liquide. Il est virtuel, pour essayer un
programme qui utilise la classe `PhSensor` de `jacdac` sans avoir le module.

- **pH du liquide** : de 0 à 14. À 7, le liquide est neutre ; plus bas, il est acide, comme le jus de
  citron ; plus haut, il est basique, comme l'eau savonneuse.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import PhSensor

capteur = PhSensor()

while True:
    print(capteur.ph())
    sleep_ms(1000)
```

## Et le vrai module ?

L'extension est écrite d'après la [norme
Jacdac](https://jacdac.github.io/jacdac-docs/services/acidity/), et n'est pas encore comparée à un
vrai module. Une vraie sonde se dérègle avec le temps : la vérifier dans une solution dont le pH est
connu, avant une mesure.
