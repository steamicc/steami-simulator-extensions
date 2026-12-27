import jacdac
from time import sleep_ms
bus = jacdac.get_bus()
sleep_ms(1500)
bus.poll()
d = next(a for a in bus.devices() if a.index_of(0x126F00E0) > 0)
i = d.index_of(0x126F00E0)
for n in (10, 32, 33, 75, 32):
    ok = bus.set(d, i, 0x81, bytes((n, 0)))
    sleep_ms(300)
    d.mute = False
    print(n, "accuse", ok, "relu", bus.get(d, i, 0x81), "max", bus.get(d, i, 0x181), "redemarrages", d.restarts)
    # ajout : les annonces des deux secondes suivantes, un redemarrage y ferait retomber le compteur
    vus = []
    for _ in range(200):
        bus.poll()
        if not vus or vus[-1] != d.restarts:
            vus.append(d.restarts)
        sleep_ms(10)
    d.mute = False
    print("   2 s apres : relu", bus.get(d, i, 0x81), "compteur", vus)
print("FIN")
