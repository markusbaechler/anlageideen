"""Wöchentliche Aktualisierung in einem Schritt (Routine Montag 08:00 Zürich).

Ablauf: git pull --rebase → X-Posts zuordnen (falls Rohdateien da) → Megathemen-Analysen → Titeluniversum (ACWI, SPI, ETFs) →
Aktien je Megathema →
Marktdaten des Universums (Saison, Kennzahlen, Analysten, Termine, Insider; für die Titelseiten) →
Anreichern der noch laufenden alten Wetten (Analysten strukturiert, SEC-Formular 4, SIX-Funktion, Firmentermine) →
Kurse, Auswertung der alten Wetten bis zum Abschluss, Lage (Ampeln) und Teuerungsschutz → Prüfung → Handelbarkeit (Swissquote) → Commit und Push (nur app/data, nie --force).

Aufruf:  python3 updater/woechentlich.py [--ohne-push] [--ohne-x] [--ohne-themen]
Exit-Codes: 0 ok · 1 Prüfung fehlgeschlagen (nichts gepusht) · 2 einzelne Schritte fehlgeschlagen · 3 Push fehlgeschlagen
Seit 3.5 (16.12.2026) entstehen keine neuen Wetten mehr (Schritt «Wetten C» entfernt).
Seit 4.0 (16.12.2026) keine Einzeltitel-Favoriten mehr (analyse37 nicht bestanden): Schritt «Favoriten A» (strategie.py) entfernt,
strategie.json bleibt als eingefrorener Stand im Repo, die App liest sie nicht mehr.
"""
from __future__ import annotations

import subprocess
import sys
import time
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from git_push import git, push_data  # noqa: E402
from lib import ROOT, today  # noqa: E402

PY = sys.executable


def schritt(name: str, *args: str) -> bool:
    t0 = time.time()
    print(f"\n=== {name}: {' '.join(args)}", flush=True)
    r = subprocess.run([PY, *args], cwd=ROOT)
    ok = r.returncode == 0
    print(f"=== {name}: {'ok' if ok else f'Fehler (Exit {r.returncode})'} nach {round(time.time() - t0)} s", flush=True)
    return ok


def main() -> int:
    probleme = []
    pr = git("pull", "--rebase", "--autostash")
    print("git pull --rebase:", (pr.stdout or pr.stderr).strip()[:200])
    if pr.returncode != 0:
        print("Abbruch: Repo nicht aktualisierbar (lokale Konflikte?).")
        return 2
    rohe = sorted((HIER / "x-raw").glob("*.json"))
    if rohe and "--ohne-x" not in sys.argv:
        if not schritt("X-Posts", "updater/x_import.py", *map(str, rohe)):
            probleme.append("X-Import")
    if "--ohne-themen" not in sys.argv:
        if not schritt("Megathemen-Analysen", "updater/analysen.py", "--ohne-cache", "--ohne-kurse"):
            probleme.append("Megathemen (einzelne Themen mit alten Daten)")
    if not schritt("Universum", "updater/universum.py"):
        probleme.append("Universum (bisherige Liste bleibt)")
    if not schritt("Aktien je Megathema", "updater/themen_aktien.py"):
        probleme.append("Aktien je Megathema")
    if not schritt("Marktdaten", "updater/marktdaten.py", "--cache-tage", "0"):
        print("Marktdaten fehlgeschlagen: Titelseiten bleiben auf dem alten Stand.")
        return 2
    if not schritt("Anreichern (Analysten, SEC, SIX, Termine)", "updater/anreichern.py"):
        probleme.append("Anreichern")
    if not schritt("Kurse und Auswertung", "updater/kurse.py"):
        probleme.append("Kurse")
    if not schritt("Prüfung", "updater/pruefen.py"):
        print("Prüfung fehlgeschlagen: nichts wird gepusht. Bitte Log ansehen.")
        return 1
    if not schritt("Handelbarkeit", "updater/handelbarkeit.py"):
        probleme.append("Handelbarkeit")
    if "--ohne-push" not in sys.argv:
        if not push_data(f"wöchentliche Analysen {today()}"):
            print("Push fehlgeschlagen.")
            return 3
    print("\nFertig." + (f" Probleme: {', '.join(probleme)}" if probleme else " Ohne Probleme."))
    return 2 if probleme else 0


if __name__ == "__main__":
    sys.exit(main())
