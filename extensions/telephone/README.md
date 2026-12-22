# Téléphone

Un téléphone virtuel, avec une application qui se connecte à la carte en Bluetooth, comme nRF
Connect ou Serial Bluetooth Terminal. Pour essayer un programme qui attend une connexion, comme les
exemples `communication/ble-temperature` et `communication/ble-telephone`.

1. Lancer le programme de la carte.
2. **Chercher** : les appareils qui acceptent une connexion apparaissent, avec leur nom.
3. **Se connecter** : le téléphone montre ce que la carte propose, et le suit.
   - **Température**, **Humidité**, **Pression**, **Batterie** : les mesures dont le format est fixé
     par la norme Bluetooth (caractéristiques 0x2A6E, 0x2A6F, 0x2A6D et 0x2A19) ;
   - **Textes** : les textes d'une liaison série de Nordic (Nordic UART Service), avec un champ pour
     en envoyer ;
   - **Autres valeurs** : les 6 premières des autres caractéristiques, avec leur UUID et leurs octets
     en hexadécimal, suivis du texte quand c'en est un.

Quand le programme de la carte s'arrête, le téléphone le dit, et propose de se connecter de nouveau.

À savoir :

- un texte part tel qu'il est écrit. Certaines applications ajoutent un retour à la ligne à la fin ;
- une mesure qui n'a pas le bon nombre d'octets est montrée en hexadécimal : le programme de la carte
  n'utilise pas le format de la norme ;
- le téléphone n'écrit que dans la liaison série, pas dans les autres caractéristiques.
