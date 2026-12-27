# Essais sur carte : fix/observation-board (issue micropython-steami-editor#512)

Carte V1c (V1b en plus si possible), par la page construite depuis la branche `fix/observation-board`,
cible « Carte », onglet « Analyseur logique ». « Avant » : python.steami.cc ou `ec070f8`.
Seuls les messages d'arrêt changent dans le code Python de la carte (essai 1). Le reste est côté page.
Aucune correction ne change le temps d'une ligne observée : l'essai 7 le vérifie.

## 1. Arrêter pendant un envoi (code de la carte modifié)

Vue I²C, observer la ligne 6 :

    from steami import Temperature
    from time import sleep
    t = Temperature()

    while True:
        v = t.read()

1. « Essayer et observer la ligne », puis Arrêter environ 0,1 à 0,5 s après le début du programme (pendant
   l'envoi des captures). Recommencer 10 fois, en variant le moment.
2. Avant : une ligne vide reste parfois dans la Console. Après : aucune ligne vide, aucun morceau de
   message (`{"type"…`, `coupe`), aucun `File "_obs"`.
3. Relancer ensuite avec Essayer : le programme part normalement (l'observateur précédent est arrêté).
4. Refaire 3 fois avec la vue Jacdac (mêmes gestes, un module branché) et 3 fois avec la vue SPI.

## 2. Limite de temps de l'installation et de la fin

La limite est de 10 s sans aucun octet reçu. Mesurer, sur 5 observations de chaque vue (I²C, Série,
Jacdac avec 0 puis plusieurs modules, SPI), le plus long silence entre l'envoi du script et `pret`, puis
jusqu'au départ du programme, puis pendant la commande de fin. Attendu : moins de 3 s. Au-dessus de 5 s :
le dire, la limite serait à relever.

Installation bloquée : depuis un REPL, avant l'essai, mettre dans `/flash/lib/jacdac.py` (à retirer après ;
si la page réinstalle la bibliothèque, l'essai est impossible ainsi : le dire) :

    while True:
        pass

puis observer en vue Jacdac la ligne 2 de `import time` / `from jacdac import get_bus` (projet sans fichier
jacdac.py). Avant : la page attend sans fin. Après : au bout de 10 s le programme part (et se bloque sur le
même import, ce qui est normal) ; Arrêter rend la carte. Retirer le fichier.

Reset pendant l'installation : enregistrer sur la carte un `main.py` qui affiche une ligne puis se tait :

    import time
    print('main.py de la carte')
    while True:
        time.sleep(30)

Observer une ligne en vue Jacdac (installation la plus longue), appuyer sur Reset environ 0,5 s après le clic,
puis attendre 20 s sans rien toucher (5 essais au besoin). Attendu : « La carte a redémarré (bouton Reset) »
reste affiché, aucun `KeyboardInterrupt`, le `main.py` tourne toujours. Arrêter rend la carte.
Retirer ce `main.py` à la fin.

## 3. Arrêter pendant la commande de fin

Vue I²C, observer la ligne 3 (le balayage remplit la capture, dont l'envoi final dure près d'une seconde) :

    from machine import I2C
    i2c = I2C(1)
    v = 1 // (0 * len(i2c.scan()))

Cliquer Arrêter moins d'une seconde après le départ du programme, avant que l'erreur s'affiche (10 essais au
besoin). Avant : la trace est dans la Console, mais le message dit « Programme arrêté ». Après : la trace
ZeroDivisionError est dans la Console et le message dit que le programme s'est arrêté sur une erreur.

## 4. Texte d'un Timer pendant un message

Vue I²C, observer la ligne 7 :

    from machine import Timer
    def tic(t):
        print('tic')
    Timer(-1, period=7, callback=tic, hard=True)
    i = 0
    while True:
        i += 1

Laisser tourner 60 s, puis Arrêter, et copier la Console. Avant : des fins de message comme `1234"]}`.
Après : seulement des `tic`, dont quelques-uns manquent (limite connue). Vérifier qu'aucune ligne `tic` entière
n'est mangée après un message : compter les `tic` par 10 s, avant et après ; l'écart doit rester sous 5 %.
Refaire avec `hard=False` : aucun changement attendu.
Refaire avec `print('.', end='')` et `hard=True` : les points
s'affichent au fil de l'eau, sans rester bloqués jusqu'à la fin de ligne.

## 5. SPI fermé par la ligne, horloge rapide

Rien sur le connecteur. Vue SPI, observer la ligne 5 :

    from machine import SPI, Pin
    cs = Pin('P16', Pin.OUT, value=1)
    spi = SPI(2, baudrate=4_000_000)
    b = b'\x00' * 6
    cs.off(); spi.write(b); cs.on(); spi.deinit()

Avant : « aucun coup d'horloge sur P13 ». Après : l'horloge est réglée trop vite, essayer 1 MHz. Ou, si
quelques fronts d'horloge sont vus, un échange douteux « réglage non connu » : noter lequel des deux, sur 10
essais. Refaire avec 8_000_000, puis avec 1_000_000 (échange douteux « réglage non connu », inchangé).
Noter `cr1` et `cr1_debut` de l'en-tête de la capture (attendu : 0, et non nul).

## 6. Docstring et décodeur I²C (page seulement, contrôle rapide)

- Curseur sur la docstring `"""Doc."""` d'une fonction : le bouton nomme la ligne de l'instruction suivante.
- Vue I²C, 20 lectures de température : aucun échange « douteux » de plus qu'avant ; lecture d'une adresse
  absente : même affichage qu'avant.
- Vue I²C, écriture refusée : si un cas se présente (composant qui refuse un octet de donnée), la phrase
  « n’a pas été acquitté » doit rester affichée. Rien à provoquer exprès.

## 7. Mesures pour les points laissés

- Boucle sans pause (essai 4 sans Timer) : ajouter `time.ticks_us()` avant et après 10 000 tours, sans et avec
  observation, pour 1, 2 et 4 variables. Attendu, inchangé par la branche : environ 0,3 ms par tour. Pour
  décider d'une suite : la même mesure avec `@micropython.native` au-dessus de `def marque` (en local), avec
  la mémoire libre après installation. À ne garder que si le gain dépasse 30 % sans erreur `heap_lock`.
- Capture SPI refusée pendant que le micro tourne : 100 observations, et noter de chaque capture refusée
  l'en-tête complet (`f`, `n`, `us`, `pleine`, `defaut`, `cr1`). Il dira s'il manque des points
  (`n` < 0,98 × us × 4) ou s'il y en a trop, et combien. Sans ces nombres, la tolérance ne peut pas être choisie.
