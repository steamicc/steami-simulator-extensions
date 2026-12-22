# Le programme de la carte, à coller dans l'éditeur https://python.steami.cc
from time import sleep_ms

from steami import Radio

radio = Radio()
radio.listen()

while True:
    # Le nom annoncé par l'extension. None : rien n'est entendu.
    temperature = radio.value("STATION")
    if temperature is None:
        print("Station non entendue")
    else:
        gel = 1 if temperature <= 0 else 0
        print(temperature, "°C, gel :", gel)
        # La réponse à la station : 1 ou 0, dans un octet.
        radio.advertise("CARTE", gel, size=1)
    sleep_ms(500)
