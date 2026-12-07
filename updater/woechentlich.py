"""Wöchentliche Aktualisierung in einem Schritt (für die Routine am Montag 08:00 Zürich).

Ablauf: git pull --rebase → X-Posts zuordnen (falls Rohdateien da) → Analysen neu (ohne Cache) →
Plausibilitätsprüfung → Kurse → Titelindex → Handelbarkeit (Swissquote) → Commit und Push.
Bricht ein Thema ab, bleibt dessen alte Datei bestehen; der Lauf meldet das mit Exit-Code ≠ 0 und pusht
trotzdem die gültigen Teile nur, wenn die Prüfung bestanden ist.

Aufruf:  python3 updater/woechentlich.py [--ohne-push] [--ohne-x]
Exit-Codes: 0 ok · 1 Prüfung fehlgeschlagen (nichts gepusht) · 2 einzelne Schritte fehlgeschlagen · 3 Push fehlgeschlagen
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


def schritt(name: str, *args: str, pflicht: bool = False) -> bool:
    t0 = time.time()
    print(f"\n=== {name}: {' '.join(args)}", flush=True)
    r = subprocess.run([PY, *args], cwd=ROOT)
    ok = r.returncode == 0
    print(f"=== {name}: {'ok' if ok else f'Fehler (Exit {r.returncode})'} nach {round(time.time() - t0)} s", flush=True)
    if not ok and pflicht:
        raise SystemExit(f"Abbruch: {name} fehlgeschlagen")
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
    if not schritt("Analysen", "updater/analysen.py", "--ohne-cache", "--ohne-kurse"):
        probleme.append("Analysen (einzelne Themen mit alten Daten)")
    if not schritt("Prüfung", "updater/pruefen.py"):
        print("Prüfung fehlgeschlagen: nichts wird gepusht. Bitte Log ansehen.")
        return 1
    for name, args in (("Kurse", ["updater/kurse.py"]), ("Titelindex", ["updater/suchindex.py"]),
                       ("Handelbarkeit", ["updater/handelbarkeit.py"])):
        if not schritt(name, *args):
            probleme.append(name)
    if "--ohne-push" not in sys.argv:
        if not push_data(f"wöchentliche Analysen {today()}"):
            print("Push fehlgeschlagen.")
            return 3
    print("\nFertig." + (f" Probleme: {', '.join(probleme)}" if probleme else " Ohne Probleme."))
    return 2 if probleme else 0


if __name__ == "__main__":
    sys.exit(main())
