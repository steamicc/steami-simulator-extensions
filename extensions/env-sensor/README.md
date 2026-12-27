# Env Sensor

Le module Env Sensor du kit B de KittenBot, virtuel, pour essayer un programme qui utilise la classe
`EnvSensor` de `jacdac` sans avoir le module.

- **Température** : celle de l'air, de -10 à 50 °C.
- **Humidité de l'air** : de 0 à 100 %.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import EnvSensor

air = EnvSensor()

while True:
    print(air.temperature(), "°C", air.humidity(), "%")
    sleep_ms(1000)
```

## Et le vrai module ?

L'extension est écrite d'après la norme Jacdac
([température](https://jacdac.github.io/jacdac-docs/services/temperature/),
[humidité](https://jacdac.github.io/jacdac-docs/services/humidity/)). Un vrai module annonce de -40 à
85 °C, à 0,4 °C près, et de 0 à 100 % d'humidité, à 2 % près. Le curseur de température s'arrête à -10
et 50 °C, plus près de ce qui se rencontre en classe.
