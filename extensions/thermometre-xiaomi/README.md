# Thermomètre Xiaomi

Un thermo-hygromètre Xiaomi LYWSD03MMC virtuel, pour essayer un programme qui utilise le module
`xiaomi_ble` sans en avoir un vrai.

- **Température**, **Humidité**, **Pile** : ce que le thermomètre mesure et annonce en Bluetooth.
- Son nom est `ATC_` suivi de la fin de son adresse. Deux thermomètres ont des noms différents.

Il annonce ses mesures toutes les 2,5 secondes, comme le vrai : un changement peut mettre quelques
secondes à arriver dans le programme.

Le vrai thermomètre a besoin du micrologiciel
[pvvx](https://github.com/pvvx/ATC_MiThermometer), réglé sur le format d'annonce « custom ». C'est ce
format que l'extension reproduit.
