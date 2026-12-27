# Relevé du kit B, 2026-12-27

Partie 1 de `DEROULE.md` seulement, à distance : personne n'était près de la carte.

- Carte : V1b (les modules y étaient déjà branchés). Firmware et bibliothèque : `micropython-steami-lib` v0.89.12.
- `reel-kit-b-1.txt` : au démarrage du programme. `reel-kit-b-2.txt` : dans le même programme, une minute après.
- La carte venait d'être reprogrammée, mais les modules sont restés alimentés, et des programmes précédents
  s'en étaient déjà servis. Ce n'est donc pas un relevé « juste après le branchement » : l'état des capteurs endormis
  n'a pas pu être observé (registre 103 à 0 partout), et un registre modifiable peut garder un réglage antérieur.
- Modules : deux Power, RGB Strip, Haptic, Accelerometer, Servo, Env Sensor, Relay. Pas d'Ultrasonic Sensor dans la chaîne.

## Résultat : 21 écarts, les mêmes dans les deux relevés

Seules les mesures (accélération, température, humidité) changent entre les deux.

| Module | Vrai module | Simulateur |
| --- | --- | --- |
| Env Sensor, température | bornes de -40 à 85 °C, erreur 0,4 °C | bornes de -10 à 50 °C, pas d'erreur annoncée |
| Env Sensor, humidité | bornes 104 et 105 comme le simulateur, erreur 2 % | pas d'erreur annoncée |
| Env Sensor, les deux services | 001 = 1, 004 = 1000, 103 = 0 | 001 et 103 sans réponse, 004 = 100 |
| Accelerometer | 001 = 1, 004 = 0 | 001 sans réponse, 004 = 100 |
| RGB Strip | longueur 32, longueur max 32, luminosité 15, 107 = 1 | longueur 15, longueur max 300, luminosité 13, 107 sans réponse |
| Power, les deux appareils | 007 = 900 | sans réponse |
| Servo, les deux services | 083 = 500 | sans réponse |
| Haptic, Relay | aucun écart | |

La longueur et la luminosité du RGB Strip se règlent : ces deux valeurs peuvent venir d'un essai précédent.
« redemarrages 15 » n'est pas un nombre de redémarrages : ce compteur monte à 15 après un démarrage, puis y reste.

## Pas essayé

- Lignes 1 à 12 de la partie 2 : personne près de la carte.
- Climate Action Kit : aucun module au banc.
- Relevé juste après le branchement : il faut débrancher les modules.
