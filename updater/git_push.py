"""Committet und pusht nur die öffentlichen Datendateien unter app/data/ (mit Wiederholung, nie --force)."""
from __future__ import annotations

import subprocess
import time
from lib import ROOT


def git(*a):
    return subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True)


def push_data(msg: str, pfade=("app/data",), versuche: int = 3) -> bool:
    git("add", *pfade)
    if git("diff", "--cached", "--quiet").returncode == 0:
        print("Keine Datenänderung, nichts zu pushen.")
        return True
    r = git("commit", "-m", f"Daten: {msg}")
    print(r.stdout.strip() or r.stderr.strip())
    for i in range(versuche):
        pr = git("pull", "--rebase", "--autostash")
        if pr.returncode != 0:
            print("pull --rebase fehlgeschlagen:", pr.stderr.strip()[:300])
            git("rebase", "--abort")
        r = git("push")
        if r.returncode == 0:
            print(r.stderr.strip() or "gepusht")
            return True
        print(f"Push-Versuch {i + 1} fehlgeschlagen:", r.stderr.strip()[:300])
        time.sleep(10 * (i + 1))
    return False
