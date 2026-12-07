"""Kompakter Titelindex für Suche und «Mein Portfolio» (ohne Netzwerk, rechnet nur aus den Repo-Daten).

Liest app/data/themen/*.json (alle ausgearbeiteten Themen) und schreibt app/data/titel-index.json:
je Thema und Titel ein schmaler Eintrag (Name, Sitzland, Sektor, Währung, Kategorie, Fazit-Signal und -Score,
Analysten-Potenzial). Die App lädt damit nicht mehr alle Themen-Dateien (mehrere MB), um Titel zu suchen,
das Portfolio zu bewerten oder den Anlagevorschlag zu berechnen.

Aufruf:  python3 updater/suchindex.py
Läuft automatisch nach jedem Kurs-Update (kurse.py) und beim Veröffentlichen (pages.yml).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, load_json, now_iso, today, write_json  # noqa: E402


def bauen() -> dict:
    idx = load_json(APP_DATA / "themen.json", {}) or {}
    reihenfolge = [t["id"] for t in idx.get("themen", [])]
    dateien = {f.stem: f for f in (APP_DATA / "themen").glob("*.json")}
    ids = [i for i in reihenfolge if i in dateien] + sorted(i for i in dateien if i not in reihenfolge)
    eintraege = []
    for tid in ids:
        th = load_json(dateien[tid], {}) or {}
        for t in th.get("titel") or []:
            fz = t.get("fazit") or {}
            kurs = t.get("kurs") or {}
            an = t.get("analysten") or {}
            e = {
                "s": t["symbol"],
                "n": t.get("anzeigename") or t.get("kurzname") or t.get("name") or t["symbol"],
                "t": tid,
                "k": t.get("kategorie"),
                "land": t.get("land"),
                "sek": t.get("sektor"),
                "ch": bool(t.get("ch")),
                "whg": kurs.get("waehrung"),
                "sig": fz.get("signal"),
                "sc": fz.get("score"),
                "pot": an.get("potenzial"),
                # für das Live-Potenzial (App rechnet mit dem Tageskurs neu)
                "an": {"n": an.get("anzahl"), "kz": an.get("kurszielMittel"), "hi": an.get("kurszielHoch"),
                       "lo": an.get("kurszielTief"), "d": an.get("datum"), "w": an.get("waehrung") or kurs.get("waehrung")}
                if an.get("anzahl") else None,
                "kp": kurs.get("preis"),
                "kd": kurs.get("datum"),
                "r": t.get("reinheit"),
            }
            if t.get("looserGruppe"):
                e["lg"] = t["looserGruppe"]
            eintraege.append(e)
    return {
        "schema": "anlageideen-titelindex",
        "stand": today(),
        "erzeugt": now_iso(),
        "hinweis": "Abgeleitet aus app/data/themen/*.json (updater/suchindex.py). Nicht von Hand ändern.",
        "themen": {i: (th_name(dateien[i])) for i in ids},
        "titel": eintraege,
    }


def th_name(pfad: Path) -> str:
    return (load_json(pfad, {}) or {}).get("name") or pfad.stem


def run() -> dict:
    d = bauen()
    write_json(APP_DATA / "titel-index.json", d, compact=True)
    print(f"Titelindex: {len(d['titel'])} Einträge aus {len(d['themen'])} Themen")
    return d


if __name__ == "__main__":
    run()
