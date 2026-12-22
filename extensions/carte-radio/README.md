# Carte radio

Une deuxième carte STeaMi, pour essayer un programme qui utilise `steami.Radio` dans un seul onglet.

- **Envoyer un message** : le programme le reçoit avec `radio.receive()`.
- **Envoyer une valeur** : avec un nom, `21` part comme un entier, `21.5` ou `21,5` comme un nombre
  décimal, le reste comme un texte.
- **Messages** : ce que l'appareil a envoyé et ce que le programme lui envoie.
- **Groupe** : celui de `radio.set_group()` dans le programme, tant qu'il n'est pas changé à la main.

Le format des messages et le rythme d'envoi sont ceux de `radio.py` et `radio_msg.py` de
[micropython-steami-lib](https://github.com/steamicc/micropython-steami-lib). `vecteurs.json` est une
copie de `tests/vectors/radio_msg.json` de ce dépôt : à recopier quand il y change.
