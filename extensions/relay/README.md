# Relay

Le module relais du kit B de KittenBot, virtuel, pour essayer un programme qui utilise la classe `Relay`
de `jacdac` sans avoir le module.

- **Contact ouvert** ou **Contact fermé** : ce que le programme a demandé. Débranché, le relais ouvre
  son contact, et le garde ouvert une fois rebranché.

Le [module Power](../power/README.md) vient avec lui.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import Relay

pompe = Relay()

while True:
    pompe.on()
    sleep_ms(2000)
    pompe.off()
    sleep_ms(3000)
```

## Et le vrai module ?

L'extension est écrite d'après la [norme Jacdac](https://jacdac.github.io/jacdac-docs/services/relay/),
et n'est pas encore comparée à un vrai module. Avec un vrai relais, ne commuter que de petites tensions,
comme celle d'une pile : **jamais le secteur**.
