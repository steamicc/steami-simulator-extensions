# Modules Jacdac : comparer le simulateur aux vrais modules

But : savoir où les modules simulés de <https://python.steami.cc> (éditeur 0.121.1) répondent autrement que les vrais.
Ce n'est pas un nouvel essai de la bibliothèque : ces essais-là sont listés dans
https://github.com/steamicc/micropython-steami-lib/issues/869 (kit B) et
https://github.com/steamicc/micropython-steami-lib/issues/883 (Climate Action Kit). Les faire en même temps évite de
rebrancher les modules deux fois ; cocher les cases là-bas.

## Avant de commencer

- La carte est partagée : demander « libre » à chaque session du Dell, et attendre toutes les réponses.
- Carte : une V1c. Si les modules sont déjà branchés à la V1b, l'utiliser et l'écrire dans le résultat.
- Quelqu'un doit être près de la carte pour les parties 2 et 3. La partie 1 se fait sans personne si les modules sont branchés.
- Bibliothèque : `micropython-steami-lib` en v0.89.11 ou plus. Les commandes se lancent depuis la racine de ce dépôt.
- `PORT` : le chemin `/dev/serial/by-id/…` de la carte. `D` : le dossier de ce fichier.

**À ne pas faire**

- Ne jamais brancher la Breakout Board du Climate Action Kit à la STeaMi : elle a sa propre batterie.
- Ne pas mouiller l'électronique du Moisture Sensor.
- Rien sur les contacts du relais, et jamais le secteur.
- Ne pas provoquer de surcharge ni de court-circuit sur le module Power : ce point demande l'accord de l'utilisateur.

## Partie 1 : le relevé, sans aucun geste (la plus utile)

`releve.py` lit l'identité et les registres de tous les modules branchés. Il n'écrit rien : rien ne bouge, rien ne sonne.

Chaîne du kit B : Env Sensor, Accelerometer, Relay, Haptic, Servo, RGB Strip et Power. Laisser l'Ultrasonic Sensor de côté :
il ne tient pas sur la STeaMi, voir https://github.com/steamicc/micropython-steami-lib/issues/866.
Climate Action Kit : un module à la fois.

```sh
mpremote connect $PORT mount lib/jacdac run $D/releve.py | tee reel-kit-b.txt
python3 $D/comparer.py reel-kit-b.txt
```

Faire le relevé deux fois : juste après avoir branché les modules, puis après une minute.

Le premier relevé peut montrer des capteurs du kit B endormis (registre 103 à 3, mesures à 0). C'est connu, et la
bibliothèque les réveille : le simulateur ne le montre pas, ce n'est pas un défaut.

Ce qu'on attend, module par module. « Choix » : une valeur que j'ai choisie faute de source, donc la plus susceptible d'être fausse.

| Module | Le simulateur répond | Origine |
| --- | --- | --- |
| Env Sensor | température de -10 à 50 °C, humidité de 0 à 100 % | choix |
| Sonar Sensor | de 2 à 400 cm | choix |
| Servo | deux services, angle de 0 à 180°, pas commandé au départ | choix pour les bornes |
| RGB Strip | 300 LED au plus | choix |
| RGB Strip | 15 LED, luminosité 13/255 et 200 mA au départ | valeurs par défaut de la norme |
| Power | deux appareils, chacun autorisé (1) et en état 1 (il alimente) | vu sur un vrai pour les deux appareils |
| Relay | contact ouvert au départ | norme |
| Haptic | aucun registre | norme |
| Line Sensor | trois services identiques | catalogue |
| Moisture, Solar | une mesure, pas de bornes | norme |

## Partie 2 : les gestes, avec quelqu'un près de la carte

Lancer les exemples de `lib/jacdac/examples/` avec `mpremote connect $PORT mount lib/jacdac run <fichier>`.

| Nº | Module | Geste | Le simulateur dit |
| --- | --- | --- | --- |
| 1 | Accelerometer | `$D/positions.py` (60 s) : pencher lentement de chaque côté, revenir à plat | un geste dès qu'un axe passe 0,8 g, un peu plus de 53° |
| 2 | Accelerometer | même programme : pencher en avant, en arrière, à gauche, à droite, retourner | `tilt_down`, `tilt_up`, `tilt_left`, `tilt_right`, `face_down` ; à plat : `face_up` |
| 3 | Accelerometer | même programme : secouer, puis lâcher de 30 cm sur un coussin, câble libre | `shake`, `2g` et `3g` ; puis `freefall` |
| 4 | Servo | un servomoteur sur la sortie 1, `servo.py`, à filmer | 0, 90 et 180° justes ; 90° en 0,23 s (400°/s) |
| 5 | Servo | arrêter le programme avec Ctrl-C pendant qu'il tourne | le bras garde son angle et reste tenu |
| 6 | Relay | `relay.py`, débrancher le module quand le contact est fermé, puis le rebrancher programme arrêté | le contact s'ouvre et reste ouvert |
| 7 | Haptic | `haptic.py` | 40 % se sent déjà ; un vrai moteur peut ne pas tourner si bas |
| 8 | RGB Strip | bande branchée, `rgb_strip.py`, quelques secondes | une seule LED allumée à la fois, dans l'ordre |
| 9 | Line Sensor | `line_sensor.py` : feuille blanche, ligne noire sous le point 2, tout noir | blanc vers 90 %, noir vers 10 %, points dans l'ordre 1, 2, 3 |
| 10 | Moisture Sensor | `moisture_sensor.py` : dans l'air, terre sèche, terre arrosée, eau jusqu'au repère | 0 % sec, 100 % très humide |
| 11 | Solar Sensor | `solar_sensor.py` : couvert, lumière de la pièce, lampe proche | 0 % noir, 100 % très clair |
| 12 | Sonar Sensor | `sonar_sensor.py` : panneau dur à 10, 50 et 200 cm, puis à moins de 2 cm, puis rien devant | juste de 2 à 400 cm ; **le simulateur n'a rien prévu pour « rien devant »** |

Noter pour chaque ligne la valeur lue, pas seulement « bon ».

## Partie 3 : rendre la carte

Suivre « Rendre la carte » dans `AGENTS.md` : firmware `battery_status`, volume remonté, pas de `FAIL.TXT`, sortie série reçue,
puis prévenir les autres sessions.

## Ce qu'il faut renvoyer

1. Les fichiers `reel-*.txt`, tels quels, et la sortie de `comparer.py`.
2. La sortie de `positions.py`.
3. Les lignes 4 à 12 avec la valeur lue ou « pas essayé », et la raison.
4. La révision de la carte, la version du firmware et celle de la bibliothèque.

Si le temps manque : partie 1, puis lignes 1 à 3, puis ligne 12.

## Et ensuite

| Résultat | Suite, côté simulateur |
| --- | --- |
| une borne ou une valeur de départ différente | la corriger dans l'extension du module |
| un geste ou un seuil différent | corriger l'extension, et ses essais |
| une valeur spéciale (« rien devant ») | l'ajouter au panneau et à la fiche |
| tout concorde | retirer « pas encore comparé à un vrai module » de la fiche, avec la date |
| la bibliothèque se trompe | une issue dans `micropython-steami-lib` |

## Les fichiers

- `releve.py` : le relevé, le même sur la carte et au simulateur. `positions.py` : les positions de l'accéléromètre.
- `comparer.py` : l'écart entre un relevé et `attendu/`.
- `attendu/` : les réponses du simulateur, refaites par `node simuler.mjs <worktree de l'éditeur, construit>`.
