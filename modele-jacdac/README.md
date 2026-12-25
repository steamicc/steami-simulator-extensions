# Humidité du sol

_Remplacer ce texte par celui de l'activité._

Un module Jacdac virtuel pour le simulateur de <https://python.steami.cc> : un capteur d'humidité du
sol, à planter dans un pot de fleurs.

## L'ajouter

1. Ouvrir <https://python.steami.cc> et choisir « Simulateur ».
2. Coller le programme [programme.py](programme.py) dans l'éditeur.
3. À côté de « Modules Jacdac », choisir « + Ajouter », puis « Ajouter par une adresse… ».
4. Coller l'adresse de ce dépôt : `https://github.com/compte/depot` _(à remplacer)_.
5. Cliquer sur « Essayer ».

## S'en servir

- **Humidité** : ce que le capteur mesure, de 0, sec, à 100, mouillé.
- **Arroser** : l'humidité monte de 20 points, en 4 secondes.

## Pour écrire le programme

- Garder les deux classes de `programme.py` : la bibliothèque `jacdac` n'en a pas pour ce capteur.
- `HumiditeSol().humidite()` donne un nombre de 0 à 100, ou `None` quand le module est débranché.

Le module suit la norme Jacdac : il n'a pas été comparé à un vrai capteur.

Écrit à partir du
[modèle de module Jacdac STeaMi](https://github.com/steamicc/steami-simulator-extensions/tree/main/modele-jacdac),
sous licence GPL-3.0-or-later.
