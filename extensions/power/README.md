# Module Power

Le module d'alimentation du kit B de KittenBot, virtuel. Il vient seul avec les modules qui demandent
plus de courant que la carte n'en donne : `Servo`, `Relay` et `RgbStrip` de `jacdac`. Un seul suffit pour
tous. Débrancher « Module Power », puis relancer le programme : la bibliothèque le réclame, avec le
message J05.

- **Essayer une surcharge**, replié : l'état du module, que lit la classe `PowerModule`. Choisir
  « Surcharge ou court-circuit » pour essayer un programme qui la détecte.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import PowerModule

alimentation = PowerModule()

while True:
    print(alimentation.status())
    if alimentation.was_overloaded():
        print("Surcharge : débrancher le dernier module ajouté")
    sleep_ms(1000)
```

## Et le vrai module ?

L'extension est écrite d'après la [norme Jacdac](https://jacdac.github.io/jacdac-docs/services/power/),
et n'est pas encore comparée à un vrai module. Dans le simulateur, les autres modules marchent même en
surcharge ou sans le module Power ; les vrais s'arrêtent ou marchent mal.
