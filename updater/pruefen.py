"""Plausibilitätsprüfung der Themen-Daten (nach analysen.py, vor dem Push).

Prüft: Margen/Renditen ohne Ausreisser (|Wert| > 100 % bzw. ROE > 200 %), kein Potenzial unter 3 Analysten,
Signal passt zum Score und ist in allen Themen gleich, nur bekannte Signale, Kategorien vorhanden, Insider nur
Käufe/Verkäufe, Stand nicht älter als 9 Tage. Exit-Code 1 bei Fehlern.

Aufruf:  python3 updater/pruefen.py
"""
from __future__ import annotations

import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, load_json  # noqa: E402

SIGNALE = {"Positiv", "Neutral", "Vorsicht", "Zu wenige Daten"}
MARGEN = ("bruttomarge", "opMarge", "nettomarge")


def signal_von(score):
    if score is None:
        return None
    return "Positiv" if score >= 60 else "Neutral" if score >= 40 else "Vorsicht"


def main() -> int:
    fehler, warn = [], []
    idx = load_json(APP_DATA / "themen.json", {}) or {}
    signal = {}
    for f in sorted((APP_DATA / "themen").glob("*.json")):
        d = load_json(f, {}) or {}
        tid = d.get("id", f.stem)
        stand = d.get("stand")
        try:
            alter = (date.today() - date.fromisoformat(stand)).days
            if alter > 9:
                warn.append(f"{tid}: Stand {stand} ist {alter} Tage alt")
        except Exception:
            fehler.append(f"{tid}: kein gültiger Stand")
        titel = d.get("titel") or []
        if len(titel) < 10:
            fehler.append(f"{tid}: nur {len(titel)} Titel")
        kats = {t.get("kategorie") for t in titel}
        for k in ("leader", "rising"):
            if k not in kats:
                warn.append(f"{tid}: keine Kategorie {k}")
        for t in titel:
            s = t["symbol"]
            fu = t.get("fundamental") or {}
            for m in MARGEN:
                v = fu.get(m)
                if v is not None and abs(v) > 100:
                    fehler.append(f"{tid}/{s}: {m} {v} % (Ausreisser nicht gefiltert)")
            if fu.get("roe") is not None and abs(fu["roe"]) > 200:
                fehler.append(f"{tid}/{s}: ROE {fu['roe']} %")
            a = t.get("analysten") or {}
            if a.get("potenzial") is not None and (a.get("anzahl") or 0) < 3:
                fehler.append(f"{tid}/{s}: Potenzial bei {a.get('anzahl')} Analysten")
            fz = t.get("fazit") or {}
            sig, sc = fz.get("signal"), (t.get("scores") or {}).get("total")
            if sig not in SIGNALE:
                fehler.append(f"{tid}/{s}: unbekanntes Signal {sig!r}")
            erw = signal_von(sc)
            if erw and sig != erw:
                fehler.append(f"{tid}/{s}: Signal {sig} passt nicht zu Score {sc}")
            if s in signal and signal[s] != (sig, sc):
                fehler.append(f"{s}: Signal/Score in {tid} {sig}/{sc}, anderswo {signal[s]}")
            signal.setdefault(s, (sig, sc))
            for i in ((t.get("geruechte") or {}).get("insider") or []):
                if i.get("art") not in ("kauf", "verkauf"):
                    fehler.append(f"{tid}/{s}: Insider-Eintrag ohne Kauf/Verkauf")
    if not idx.get("themen"):
        fehler.append("themen.json ohne Themen")
    for w in warn:
        print("Hinweis:", w)
    for e in fehler[:60]:
        print("FEHLER:", e)
    print(f"Prüfung: {len(signal)} Titel, {len(fehler)} Fehler, {len(warn)} Hinweise")
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
