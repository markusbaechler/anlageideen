"""Monatliche Aktualisierung (Routine am 28. bzw. Monatsanfang) – seit 3.5 ohne neue Wetten.

Seit 3.5 (Entscheid 16.12.2026) entstehen in B (Konjunktur & Zinsen) keine Wetten mehr: Die Rückrechnung analyse36
fand kein Signal, das nach Kosten Buy-and-hold schlägt. Der Lauf hält nur noch die Daten frisch:
git pull --rebase → Kurse, Auswertung der laufenden Wetten, Lagebild und Beobachtungsposten (Monatsende-Status wird
beim ersten Lauf nach dem letzten Handelstag des Monats protokolliert) → Prüfung → Push (nur app/data, nie --force).

Aufruf:  python3 updater/monatlich.py [--ohne-push]
Exit-Codes: 0 ok · 1 Prüfung fehlgeschlagen (nichts gepusht) · 2 Schritt fehlgeschlagen · 3 Push fehlgeschlagen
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


def schritt(name, *args):
    t0 = time.time()
    print(f"\n=== {name}: {' '.join(args)}", flush=True)
    r = subprocess.run([PY, *args], cwd=ROOT)
    print(f"=== {name}: {'ok' if r.returncode == 0 else f'Fehler (Exit {r.returncode})'} nach {round(time.time() - t0)} s", flush=True)
    return r.returncode == 0


def main() -> int:
    pr = git("pull", "--rebase", "--autostash")
    print("git pull --rebase:", (pr.stdout or pr.stderr).strip()[:200])
    if pr.returncode != 0:
        return 2
    print("Seit 3.5 keine neuen Wetten in B (kein Signal hat den Test bestanden).")
    if not schritt("Kurse, Auswertung, Lagebild", "updater/kurse.py"):
        return 2
    if not schritt("Prüfung", "updater/pruefen.py"):
        print("Prüfung fehlgeschlagen: nichts wird gepusht.")
        return 1
    if "--ohne-push" not in sys.argv:
        if not push_data(f"Monatslauf {today()} (Lagebild, ohne Wetten)"):
            return 3
    print("\nFertig.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
