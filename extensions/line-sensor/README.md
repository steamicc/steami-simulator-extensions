# Line Sensor

Le capteur de ligne du Climate Action Kit de Forward Education, virtuel, pour essayer un programme qui
utilise la classe `LineSensor` de `jacdac` sans avoir le module.

- **Clarté**, points 1, 2 et 3 : la lumière que la surface renvoie sous chaque point, de 0 %
  (noir) à 100 % (blanc). Au départ, une ligne noire passe sous le point du milieu.

## Un programme d'exemple

```python
from time import sleep_ms

from jacdac import LineSensor

ligne = LineSensor()

while True:
    print(ligne.read())
    if not ligne.is_bright(2):
        print("Ligne noire sous le point 2")
    sleep_ms(500)
```

## Et le vrai module ?

L'extension est écrite d'après la
[norme Jacdac](https://jacdac.github.io/jacdac-docs/services/reflectedlight/), et n'est pas encore
comparée à un vrai module. Un vrai capteur n'atteint pas forcément 0 ni 100 % : relever ses valeurs sur
la ligne, puis à côté. L'ordre des trois points sur le vrai module est à confirmer.
