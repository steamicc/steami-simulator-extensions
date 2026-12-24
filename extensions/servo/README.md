# Servo

Le module Servo du kit B de KittenBot, virtuel, pour essayer un programme qui utilise la classe
`Servo` de `jacdac` sans avoir le module.

- **Sortie 1**, **Sortie 2** : l'angle demandé par le programme à chacun des deux servomoteurs, de 0
  à 180°. Un angle plus grand ou plus petit s'arrête au bord.
- **au repos** : le programme ne commande pas cette sortie, ou le module est débranché.

Le module Power du kit est branché avec lui, car un servomoteur demande plus de courant que la carte
n'en donne. Débrancher « Module Power », puis relancer le programme : la bibliothèque le réclame,
avec le message J05.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import Servo

bras = Servo(output=1)
pince = Servo(output=2)

while True:
    bras.set_angle(0)
    pince.set_angle(90)
    sleep_ms(1000)
    bras.set_angle(180)
    pince.set_angle(45)
    sleep_ms(1000)
```

## Et le vrai module ?

L'extension est écrite d'après la [norme Jacdac](https://jacdac.github.io/jacdac-docs/services/servo/),
et n'est pas encore comparée à un vrai module. La vitesse de l'aiguille, 400° par seconde, est un
ordre de grandeur. Dans le simulateur, les servomoteurs tournent même sans le module Power ; avec
les vrais, le brancher.
