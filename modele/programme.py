# Le programme de la carte, à coller dans l'éditeur https://python.steami.cc
from time import sleep_ms

from steami import Radio

radio = Radio()
radio.listen()

while True:
    # Le nom annoncé par l'extension. None : rien n'est entendu.
    temperature = radio.value("STATION")
    print(temperature)
    if temperature is not None:
        # La réponse à la station : un texte court.
        radio.advertise("CARTE", "Gel !" if temperature <= 0 else "Pas de gel")
    sleep_ms(500)
