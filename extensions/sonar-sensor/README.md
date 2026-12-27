# Sonar Sensor

Le capteur de distance à ultrasons du Climate Action Kit de Forward Education, virtuel, pour essayer un programme qui utilise la classe
`SonarSensor` de `jacdac` sans avoir le module.

- **Distance** : celle de l'obstacle, de 2 à 400 cm.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import SonarSensor

sonar = SonarSensor()

while True:
    print(sonar.distance(), "cm")
    sleep_ms(200)
```

## Et le vrai module ?

L'extension est écrite d'après la
[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/distance/), et n'est pas encore comparée à
un vrai module. La portée, de 2 à 400 cm, est l'ordre de grandeur d'un capteur à ultrasons ; un vrai
capteur voit mal un obstacle mou, petit ou de biais, ce que le curseur ne montre pas.
