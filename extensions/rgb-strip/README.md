# RGB Strip

La bande de LED du kit B de KittenBot, virtuelle, pour essayer un programme qui utilise la classe
`RgbStrip` de `jacdac` sans avoir le module.

- **LED** : les couleurs demandées par le programme. La bande a 15 LED, ou le nombre donné par
  `RgbStrip(length=30)`, 32 au plus : le module n'en commande pas davantage.

Le [module Power](../power/README.md) vient avec elle.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import RgbStrip

bande = RgbStrip(length=30)
place = 0

while True:
    for i in range(bande.num_pixels()):
        bande.set_pixel(i, (0, 0, 0))
    bande.set_pixel(place, (255, 120, 0))
    bande.show()
    place = (place + 1) % 30
    sleep_ms(100)
```

## Et le vrai module ?

L'extension est écrite d'après la
[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/ledstrip/). La longueur est comparée à
un vrai module, qui se règle à 32 LED quand le programme en demande plus ; les couleurs ne le sont
pas encore. Au-delà de 32, `num_pixels()` donne ici le nombre demandé, et 32 avec le vrai module. Le
vrai module comprend aussi des animations, que la bibliothèque n'envoie pas : l'extension les
ignore. Elle ne baisse pas non plus la lumière quand le courant demandé dépasse la limite.
