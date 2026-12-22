# Station météo

_Remplacer ce texte par celui de l'activité._

Un appareil virtuel pour le simulateur de <https://python.steami.cc> : une station météo dont on
règle la température.

## L'ajouter

1. Ouvrir <https://python.steami.cc> et choisir « Simulateur ».
2. Coller le programme [programme.py](programme.py) dans l'éditeur.
3. Dans « Appareils voisins », choisir « + Ajouter », puis « Ajouter par une adresse… ».
4. Coller l'adresse de ce dépôt : `https://github.com/compte/depot` _(à remplacer)_.

## S'en servir

- **Température** : ce que la station annonce à la carte.
- Sous le curseur, la station affiche le dernier texte annoncé par la carte.

## Pour écrire le programme

- La station s'appelle `STATION` et annonce un nombre entier, en °C.
- La carte répond par un texte court, avec `radio.advertise("CARTE", …)`.

Écrit à partir du
[modèle d'extension STeaMi](https://github.com/steamicc/steami-simulator-extensions/tree/main/modele),
sous licence GPL-3.0-or-later.
