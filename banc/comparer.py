#!/usr/bin/env python3
"""Compare un relevé fait sur la carte (releve.py) à ce que répond le simulateur.

python3 comparer.py reel.txt [attendu/]
"""
import re
import struct
import sys
from pathlib import Path

NOMS = {1031216668: "accelerometer", 998683858: "env-sensor", 837852806: "haptic",
        1015787249: "power", 830413461: "relay", 1033734884: "rgb-strip", 918447378: "servo",
        983895657: "ultrasonic-sensor", 870361737: "moisture-sensor", 1005257879: "solar-sensor",
        926591985: "sonar-sensor", 1000568338: "line-sensor"}
# classe -> {registre: (sens, format, diviseur, unité)}
DECODE = {
    "1421bac7": {r: (n, "<i", 1024, "°C") for r, n in ((0x101, "mesure"), (0x104, "min"), (0x105, "max"), (0x106, "erreur"))},
    "16c810b8": {r: (n, "<I", 1024, "%") for r, n in ((0x101, "mesure"), (0x104, "min"), (0x105, "max"), (0x106, "erreur"))},
    "141a6b8a": {r: (n, "<I", 655.36, "cm") for r, n in ((0x101, "mesure"), (0x104, "min"), (0x105, "max"))},
    "1d4aa3b3": {0x101: ("mesure", "<H", 655.36, "%")},
    "17dc9a1c": {0x101: ("mesure", "<H", 655.36, "%")},
    "126c4cb2": {0x101: ("mesure", "<H", 655.36, "%")},
    "1f140409": {0x101: ("forces brutes", "<iii", 1048576, "g")},
    "1fa4c95a": {0x001: ("autorisé", "<B", 1, ""), 0x181: ("état", "<B", 1, "")},
    "183fe656": {0x001: ("contact", "<B", 1, "")},
    "126f00e0": {0x001: ("luminosité", "<B", 1, "/255"), 0x007: ("courant max", "<H", 1, "mA"),
                 0x081: ("longueur", "<H", 1, "LED"), 0x180: ("luminosité réelle", "<B", 1, "/255"),
                 0x181: ("longueur max", "<H", 1, "LED")},
    "12fc9103": {0x001: ("commandé", "<B", 1, ""), 0x002: ("angle", "<i", 65536, "°"),
                 0x110: ("angle min", "<i", 65536, "°"), 0x111: ("angle max", "<i", 65536, "°")},
}
VARIE = {0x101}  # une mesure : elle dépend de la pièce, pas un écart


def lire(texte):
    """[(produit, [(classe, {registre: hexa})])], dans l'ordre du relevé."""
    appareils = []
    for ligne in texte.splitlines():
        if m := re.match(r"APPAREIL (\w+) produit (\w+)", ligne):
            appareils.append((int(m[2]) if m[2].isdigit() else None, []))
        elif m := re.match(r" SERVICE \d+ (\w+)", ligne):
            appareils[-1][1].append((m[1], {}))
        elif m := re.match(r"  ([0-9a-f]{3}) ([0-9a-f]*)$", ligne):
            appareils[-1][1][-1][1][int(m[1], 16)] = m[2]
    return appareils


def dire(classe, registre, hexa):
    if hexa is None:
        return "pas de réponse"
    regle = DECODE.get(classe, {}).get(registre)
    if regle and len(hexa) // 2 >= struct.calcsize(regle[1]):
        valeurs = struct.unpack_from(regle[1], bytes.fromhex(hexa))
        return " ; ".join(f"{v / regle[2]:.4g}" for v in valeurs) + f" {regle[3]}".rstrip() + f"  ({hexa})"
    return hexa


def main():
    reel = Path(sys.argv[1]).read_text()
    dossier = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).parent / "attendu")
    if "FIN" not in reel.split():
        print("ATTENTION : relevé incomplet, la ligne FIN manque.")
    ecarts = 0
    for produit, services in lire(reel):
        nom = NOMS.get(produit)
        print(f"\n== {nom or 'module inconnu'} (produit {produit})")
        if not nom:
            continue
        attendu = next(s for p, s in lire((dossier / f"{nom}.txt").read_text()) if p == produit)
        if [c for c, _ in services] != [c for c, _ in attendu]:
            ecarts += 1
            print(f"  ÉCART services : vrai {[c for c, _ in services]}, simulé {[c for c, _ in attendu]}")
        for i, ((classe, vrai), (autre, simule)) in enumerate(zip(services, attendu), 1):
            if classe != autre:
                continue
            for r in sorted(vrai.keys() | simule.keys()):
                a, b = vrai.get(r), simule.get(r)
                if a == b:
                    continue
                marque = "mesure" if r in VARIE and a and b and len(a) == len(b) else "ÉCART "
                ecarts += marque == "ÉCART "
                sens = DECODE.get(classe, {}).get(r, ("",))[0]
                print(f"  {marque} service {i}, {r:03x} {sens} : vrai {dire(classe, r, a)} | simulé {dire(classe, r, b)}")
    print(f"\n{ecarts} écart(s)")


main()
