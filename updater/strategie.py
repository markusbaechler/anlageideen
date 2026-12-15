"""SEIT 4.0 NICHT MEHR IN BETRIEB (analyse37: Favoriten-Regel nicht bestanden; die App liest strategie.json nicht mehr).
Früher Bereich A: langfristige Einzeltitel-Favoriten (wöchentlich, ohne Netzwerk, nach marktdaten.py).

Neutrale, datenbasierte Auswahl aus dem ganzen Universum (Schweiz, Welt, Schwellenländer), je 10 Titel:
  Filter: mindestens 5 Analysten, Konsens ≤ 2.6 (1 = Kaufen, 5 = Verkaufen), Kennzahlen vorhanden, Grösse
          (Welt/Schwellenländer: ACWI-Gewicht ≥ 0.02 %; Schweiz: Börsenwert ≥ 2 Mrd. CHF).
  Score 0–100 = Perzentile im Pool: Qualität 30 (Eigenkapitalrendite, operative Marge), Wachstum 20 (Umsatz),
          Bewertung 20 (Forward-KGV, tiefer = besser), Bilanz 10 (Verschuldung, tiefer = besser), Analysten 20
          (Konsens und Kursziel-Potenzial).
  Streuung: höchstens 3 Titel je Branche, höchstens 4 je Land (USA in «Welt» höchstens 5; in «Schweiz» ohne Landesgrenze), je Firma nur eine Aktienklasse.
Schreibt app/data/strategie.json.  Aufruf: python3 updater/strategie.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, load_json, now_iso, today, write_json  # noqa: E402

GEW = {"qualitaet": 30, "wachstum": 20, "bewertung": 20, "bilanz": 10, "analysten": 20}


def pctl(werte, v, hoch_gut=True):
    if v is None or not werte:
        return None
    unter = sum(1 for w in werte if w < v)
    gleich = sum(1 for w in werte if w == v)
    p = (unter + 0.5 * gleich) / len(werte) * 100
    return p if hoch_gut else 100 - p


def main():
    uni = load_json(APP_DATA / "universum.json")
    kenn = (load_json(APP_DATA / "kennzahlen.json") or {}).get("werte") or {}
    gruppen = {"ch": [], "welt": [], "em": []}
    for t in uni["titel"]:
        k = kenn.get(t["s"]) or {}
        if (k.get("anz") or 0) < 5 or (k.get("mittel") or 9) > 2.6:
            continue
        if None in (k.get("roe"), k.get("opM"), k.get("umsW"), k.get("p")) or not k.get("kgvF") or k["kgvF"] <= 0:
            continue
        g = "ch" if t["r"] == "CH" else "em" if t["r"] == "EM" else "welt"
        if g == "ch":
            if k.get("cur") != "CHF" or (k.get("mcap") or 0) < 2e9:
                continue
        elif (t.get("w") or 0) < 0.02:
            continue
        pot = (k["kz"] / k["p"] - 1) * 100 if k.get("kz") else None
        gruppen[g].append({"t": t, "k": k, "pot": pot})
    out = {}
    for g, pool in gruppen.items():
        roe = [x["k"]["roe"] for x in pool]
        opm = [x["k"]["opM"] for x in pool]
        ums = [x["k"]["umsW"] for x in pool]
        kgv = [x["k"]["kgvF"] for x in pool]
        de = [x["k"]["de"] for x in pool if x["k"].get("de") is not None]
        mit = [x["k"]["mittel"] for x in pool]
        pot = [x["pot"] for x in pool if x["pot"] is not None]
        for x in pool:
            k = x["k"]
            teil = {
                "qualitaet": (pctl(roe, k["roe"]) + pctl(opm, k["opM"])) / 2,
                "wachstum": pctl(ums, k["umsW"]),
                "bewertung": pctl(kgv, k["kgvF"], False),
                "bilanz": pctl(de, k.get("de"), False) if k.get("de") is not None else 50.0,
                "analysten": (pctl(mit, k["mittel"], False) + (pctl(pot, x["pot"]) if x["pot"] is not None else 50.0)) / 2,
            }
            x["teil"] = {kk: round(v) for kk, v in teil.items()}
            x["score"] = round(sum(teil[kk] * GEW[kk] for kk in GEW) / 100)
        pool.sort(key=lambda x: -x["score"])
        wahl, sek, land, firmen = [], {}, {}, set()
        for x in pool:
            t = x["t"]
            maxl = 99 if g == "ch" else 5 if (g == "welt" and t["l"] == "USA") else 4
            firma = " ".join(t["n"].lower().replace(",", " ").split()[:2])  # Aktienklassen derselben Firma nur einmal
            if sek.get(t["sek"], 0) >= 3 or land.get(t["l"], 0) >= maxl or firma in firmen:
                continue
            firmen.add(firma)
            wahl.append(x)
            sek[t["sek"]] = sek.get(t["sek"], 0) + 1
            land[t["l"]] = land.get(t["l"], 0) + 1
            if len(wahl) >= 10:
                break
        liste = []
        for x in wahl:
            t, k = x["t"], x["k"]
            staerken = sorted(x["teil"].items(), key=lambda kv: -kv[1])[:2]
            namen = {"qualitaet": "Qualität", "wachstum": "Wachstum", "bewertung": "Bewertung", "bilanz": "Bilanz", "analysten": "Analysten"}
            liste.append({
                "s": t["s"], "n": t["n"], "l": t["l"], "r": t["r"], "sek": t["sek"], "score": x["score"], "teil": x["teil"],
                "kz": {"roe": round(k["roe"] * 100, 1), "opM": round(k["opM"] * 100, 1), "umsW": round(k["umsW"] * 100, 1),
                       "kgvF": round(k["kgvF"], 1), "mittel": round(k["mittel"], 2), "anz": k["anz"],
                       "pot": round(x["pot"], 1) if x["pot"] is not None else None, "div": round(k["div"] * 100, 2) if k.get("div") else None},
                "staerken": [namen[a] for a, _ in staerken],
            })
        out[g] = {"pool": len(pool), "titel": liste}
    write_json(APP_DATA / "strategie.json", {
        "schema": "anlageideen-strategie-1", "stand": today(), "erstellt": now_iso(),
        "quelle": "Kennzahlen und Analystendaten: Yahoo Finance (kennzahlen.json); Universum: iShares MSCI ACWI, SIX",
        "regeln": {"gewichte": GEW, "filter": "mind. 5 Analysten, Konsens ≤ 2.6, Kennzahlen vorhanden; Welt/Schwellenländer ACWI-Gewicht ≥ 0.02 %, Schweiz Börsenwert ≥ 2 Mrd. CHF",
                   "streuung": "höchstens 3 je Branche, 4 je Land (USA in «Welt» 5)"},
        "favoriten": out,
    })
    for g, v in out.items():
        print(g, v["pool"], [x["s"] for x in v["titel"]])


if __name__ == "__main__":
    main()
