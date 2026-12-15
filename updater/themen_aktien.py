#!/usr/bin/env python3
"""Aktien je Megathema für Bereich D (ohne Netzwerk, rechnet nur aus den Repo-Daten).

Quellen (reproduzierbar):
  config/themen.json        redaktionelle Themen-Pools «pool» (Welt) und «poolCH» (Schweiz) sowie die Einordnung «reinheit»
                            (rein = Kerngeschäft im Thema, stark = bedeutender Themenanteil, übrige = breit)
  app/data/themen/<id>.json die wöchentlich analysierten Titel des Themas (Leader, Rising Stars, Kursverlierer, CH-Titel)
  app/data/universum.json   das Titeluniversum (MSCI ACWI inkl. Schwellenländer + SPI-Näherung) mit Land und Region

Je Thema: Vereinigung aus Pool, CH-Pool und analysierten Titeln. Massgebend sind Titel im Universum; Titel aus der
Themenanalyse, die nicht im Universum sind (z. B. US-Nebenwerte oder ADR-Linien), stehen mit Kennzeichen «ausserhalb
ACWI/SPI» dabei. Pool-Titel ohne Universum und ohne Themenanalyse haben in der App keine Daten und entfallen (gezählt).
Gruppen: «Aktien CH» = Schweizer Titel (Region CH bzw. SIX-Kotierung .SW), «Aktien übrige» = alle anderen.
Reihenfolge: rein, stark, breit; innerhalb nach ACWI-Gewicht bzw. Börsenwert.

Aufruf:  python3 updater/themen_aktien.py      -> app/data/themen-aktien.json
Läuft in der wöchentlichen Routine nach den Analysen (woechentlich.py) und in der Datenprüfung (pruefen.py).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, CONFIG, load_json, now_iso, today, write_json  # noqa: E402

LAND = {"United States": "USA", "Switzerland": "Schweiz", "Japan": "Japan", "India": "Indien", "United Kingdom": "Grossbritannien",
        "Canada": "Kanada", "Germany": "Deutschland", "France": "Frankreich", "South Korea": "Südkorea", "Sweden": "Schweden",
        "Italy": "Italien", "Australia": "Australien", "Netherlands": "Niederlande", "Denmark": "Dänemark", "Israel": "Israel",
        "China": "China", "Ireland": "Irland", "Singapore": "Singapur", "Indonesia": "Indonesien", "Norway": "Norwegen",
        "Austria": "Österreich", "Chile": "Chile", "Luxembourg": "Luxemburg", "Brazil": "Brasilien", "Poland": "Polen",
        "Argentina": "Argentinien", "Spain": "Spanien", "Taiwan": "Taiwan", "Cayman Islands": "Kaimaninseln", "Hong Kong": "Hongkong",
        "Uruguay": "Uruguay", "Belgium": "Belgien", "Finland": "Finnland", "Mexico": "Mexiko", "South Africa": "Südafrika"}
EM = {"Indien", "China", "Südkorea", "Taiwan", "Brasilien", "Indonesien", "Chile", "Polen", "Mexiko", "Südafrika", "Argentinien", "Uruguay", "Kaimaninseln", "Hongkong"}
EUROPA = {"Grossbritannien", "Deutschland", "Frankreich", "Schweden", "Italien", "Niederlande", "Dänemark", "Irland", "Norwegen", "Österreich", "Luxemburg", "Spanien", "Belgien", "Finnland"}
SEKTOR = {"Technology": "Technologie", "Healthcare": "Gesundheit", "Industrials": "Industrie", "Financial Services": "Finanzen",
          "Consumer Cyclical": "Zyklischer Konsum", "Consumer Defensive": "Basiskonsum", "Basic Materials": "Rohstoffe", "Energy": "Energie",
          "Utilities": "Versorger", "Communication Services": "Kommunikation", "Real Estate": "Immobilien"}
REIN = {"rein": 0, "stark": 1, "breit": 2}


def region(land: str) -> str:
    if land == "Schweiz":
        return "CH"
    if land == "USA":
        return "USA"
    if land == "Japan":
        return "Japan"
    if land in EM:
        return "EM"
    if land in EUROPA:
        return "Europa"
    return "Uebrige"


def bauen() -> dict:
    cfg = load_json(CONFIG / "themen.json")
    uni = load_json(APP_DATA / "universum.json")
    U = {t["s"]: t for t in uni["titel"]}
    themen, fehlend_total = {}, 0
    for t in cfg["themen"]:
        tid = t["id"]
        th = load_json(APP_DATA / "themen" / f"{tid}.json", {}) or {}
        analyse = {x["symbol"]: x for x in th.get("titel") or []}
        rein = t.get("reinheit") or {}
        stufe = {s: "rein" for s in rein.get("rein", [])} | {s: "stark" for s in rein.get("stark", [])}
        if "alle" in rein:  # breite Themen (Gesundheit, Qualität): alle gleich
            stufe = {s: "rein" for s in rein["alle"]}
        syms = list(dict.fromkeys((t.get("pool") or []) + (t.get("poolCH") or []) + list(analyse)))
        ch, ueb, fehlend = [], [], []
        for s in syms:
            u = U.get(s)
            a = analyse.get(s)
            if u:
                e = {"s": s, "n": u["n"], "l": u["l"], "r": u["r"], "sek": u.get("sek"), "w": u.get("w"), "uni": True}
            elif a:
                land = LAND.get(a.get("land") or "", a.get("land") or None)
                e = {"s": s, "n": a.get("anzeigename") or a.get("kurzname") or a.get("name") or s, "l": land,
                     "r": "CH" if s.endswith(".SW") else region(land or ""), "sek": SEKTOR.get(a.get("sektor") or "", a.get("sektor")),
                     "mcap": a.get("boersenwertChfMrd"), "uni": False}
            else:
                fehlend.append(s)
                continue
            e["rein"] = stufe.get(s, "breit")
            if a:
                e["kat"] = a.get("kategorie")
            (ch if e["r"] == "CH" or s.endswith(".SW") else ueb).append(e)
        key = lambda e: (REIN[e["rein"]], 0 if e["uni"] else 1, -(e.get("w") or 0), -(e.get("mcap") or 0), e["n"])
        ch.sort(key=key)
        ueb.sort(key=key)
        fehlend_total += len(fehlend)
        themen[tid] = {"ch": ch, "uebrige": ueb, "ohneDaten": fehlend}
    return {
        "schema": 1, "stand": today(), "erstellt": now_iso(),
        "quelle": "Redaktionelle Themen-Pools (config/themen.json) und wöchentliche Themenanalyse, abgeglichen mit dem Titeluniversum (MSCI ACWI inkl. Schwellenländer, SPI-Näherung)",
        "regeln": "Aktien CH = Schweizer Titel (SPI-Näherung bzw. SIX-Kotierung), Aktien übrige = alle anderen. Reihenfolge: Kerngeschäft im Thema (rein), bedeutender Themenanteil (stark), übrige (breit). «ausserhalb ACWI/SPI» = Titel aus der Themenanalyse, die nicht im Universum sind.",
        "ohneDatenTotal": fehlend_total, "themen": themen,
    }


def main() -> None:
    d = bauen()
    write_json(APP_DATA / "themen-aktien.json", d, compact=True)
    for tid, x in d["themen"].items():
        print(f"{tid}: CH {len(x['ch'])}, übrige {len(x['uebrige'])}, ohne Daten {len(x['ohneDaten'])}")


if __name__ == "__main__":
    main()
