# Relevé d'un ou plusieurs modules Jacdac : identité, services, registres.
# Lecture seule : aucun registre n'est écrit, rien ne bouge, rien ne sonne.
# Le même programme tourne sur la carte et au simulateur ; on compare les deux textes.
from time import sleep_ms

import jacdac

REGISTRES = (
    0x001, 0x002, 0x003, 0x004, 0x007,
    0x080, 0x081, 0x082, 0x083, 0x084,
    0x101, 0x102, 0x103, 0x104, 0x105, 0x106, 0x107, 0x108, 0x109, 0x10A,
    0x110, 0x111,
    0x180, 0x181, 0x182, 0x183, 0x184, 0x185,
)


def lire(bus, appareil, service, registre):
    appareil.mute = False  # un registre absent ne dit rien du suivant
    return bus.get(appareil, service, registre, 30, 1)


bus = jacdac.get_bus()
sleep_ms(1500)  # les modules s'annoncent deux fois par seconde
bus.poll()
appareils = bus.devices()
print("APPAREILS", len(appareils))
for a in appareils:
    p = lire(bus, a, 0, 0x181)
    produit = int.from_bytes(p[:4], "little") if p else None
    print("APPAREIL", a.id.hex(), "produit", produit, "redemarrages", a.restarts)
    for i, classe in enumerate(a.services):
        print(" SERVICE", i + 1, "{:08x}".format(classe))
        for r in REGISTRES:
            v = lire(bus, a, i + 1, r)
            if v is not None:
                print("  {:03x} {}".format(r, v.hex()))
print("FIN")
