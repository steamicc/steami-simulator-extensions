# Le programme de la carte, à coller dans l'éditeur https://python.steami.cc
from struct import unpack
from time import sleep_ms

from jacdac import Module, Service


# Le service, avec son numéro dans la norme Jacdac.
class ServiceHumiditeSol(Service):
    CLASS = 0x1D4AA3B3


# Le module. La bibliothèque jacdac n'a pas de classe pour ce capteur.
class HumiditeSol(Module):
    _SERVICES = (ServiceHumiditeSol,)
    _NAME = "Humidite du sol"

    # De 0, sec, à 100, mouillé. None : le module ne répond pas.
    def humidite(self):
        # 0x101 : le registre de la mesure, un nombre de 0 à 65535.
        octets = self._services[0].get(0x101) if self._bind() else None
        if octets is None:
            return None
        return unpack("<H", octets)[0] * 100 / 65535


capteur = HumiditeSol()

while True:
    humidite = capteur.humidite()
    if humidite is None:
        print("Pas de mesure")
    elif humidite < 30:
        print(round(humidite), "% : il faut arroser")
    else:
        print(round(humidite), "%")
    sleep_ms(500)
