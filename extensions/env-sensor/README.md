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
[humidité](https://jacdac.github.io/jacdac-docs/services/humidity/)), et n'est pas encore comparée à un
vrai module. Les bornes des curseurs sont un choix de l'extension, pas les limites du vrai capteur.
