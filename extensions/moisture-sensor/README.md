# Moisture Sensor

Le capteur d'humidité du sol du Climate Action Kit de Forward Education, virtuel, pour essayer un
programme qui utilise la classe `MoistureSensor` de `jacdac` sans avoir le module.

- **Humidité du sol** : de 0 % (sec) à 100 % (très humide).

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import MoistureSensor

sol = MoistureSensor()

while True:
    print(sol.moisture(), "%")
    sleep_ms(1000)
```

## Et le vrai module ?

L'extension est écrite d'après la
[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/soilmoisture/), et n'est pas encore
comparée à un vrai module. Une vraie sonde n'atteint pas forcément 0 ni 100 % : relever ses valeurs
dans une terre sèche, puis dans une terre arrosée.
