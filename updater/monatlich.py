"""Monatliche Aktualisierung (Routine am Monatsanfang): 5 neue saisonale Wetten (Bereich B).

Ablauf: git pull --rebase → Marktdaten, falls älter als 7 Tage → bis zu 5 neue B-Wetten (nur Kaufen mit Qualitätsfilter, keine Auffüllung) → Kurse und Auswertung → Prüfung → Push.
Monat: bis zum 7. Tag der laufende Monat, danach der nächste (z. B. am 28.12. bereits Januar). Mit --monat JJJJ-MM fest wählbar.
Der Einstieg ist der Schlusskurs am letzten Handelstag vor Monatsbeginn; liegt er schon vor, setzt ihn die Auswertung sofort.

Aufruf:  python3 updater/monatlich.py [--monat 2027-02] [--ohne-push]
Exit-Codes: 0 ok · 1 Prüfung fehlgeschlagen (nichts gepusht) · 2 Schritt fehlgeschlagen · 3 Push fehlgeschlagen
"""
from __future__ import annotations

import subprocess
import sys
import time
from datetime import date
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
    if "--monat" in sys.argv:
        monat = sys.argv[sys.argv.index("--monat") + 1]
    else:
        h = date.today()
        y, m = (h.year, h.month) if h.day <= 7 else (h.year + (h.month == 12), h.month % 12 + 1)
        monat = f"{y}-{m:02d}"
    saison = HIER / "cache" / "v3" / "saison.json"
    if not saison.exists() or (time.time() - saison.stat().st_mtime) > 7 * 86400:
        if not schritt("Marktdaten", "updater/marktdaten.py", "--cache-tage", "0"):
            return 2
    if not schritt(f"Wetten B {monat}", "updater/wetten.py", "neu-b", "--monat", monat):
        return 2
    if not schritt("Kurse und Auswertung", "updater/kurse.py"):
        return 2
    if not schritt("Prüfung", "updater/pruefen.py"):
        print("Prüfung fehlgeschlagen: nichts wird gepusht.")
        return 1
    if "--ohne-push" not in sys.argv:
        if not push_data(f"saisonale Wetten B {monat}"):
            return 3
    print("\nFertig.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
