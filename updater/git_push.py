"""Committet und pusht nur die öffentlichen Datendateien unter app/data/."""
from __future__ import annotations

import subprocess
from lib import ROOT


def push_data(msg: str) -> None:
    def git(*a):
        return subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True)
    git("add", "app/data")
    st = git("diff", "--cached", "--quiet")
    if st.returncode == 0:
        print("Keine Datenänderung, nichts zu pushen.")
        return
    r = git("commit", "-m", f"Daten: {msg}")
    print(r.stdout.strip() or r.stderr.strip())
    git("pull", "--rebase", "--autostash")
    r = git("push")
    print(r.stdout.strip() or r.stderr.strip() or "gepusht")
