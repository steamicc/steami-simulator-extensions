# À quelle inclinaison l'accéléromètre du kit B annonce-t-il une position ?
# Pencher lentement : chaque geste s'affiche avec les forces lues au même moment.
# Le simulateur suppose un seuil de 0,8 g, soit un peu plus de 53°.
from time import sleep_ms, ticks_diff, ticks_ms

from jacdac import Accelerometer

capteur = Accelerometer()
debut = ticks_ms()
print("DEBUT")
while ticks_diff(ticks_ms(), debut) < 60000:
    x, y, z = capteur.read()
    gestes = [g for g in capteur.GESTURES if capteur.was_gesture(g)]
    if gestes:
        print("{:6d} ms  {:+.2f} {:+.2f} {:+.2f}  {}".format(
            ticks_diff(ticks_ms(), debut), x, y, z, " ".join(gestes)))
    sleep_ms(50)
print("FIN")
