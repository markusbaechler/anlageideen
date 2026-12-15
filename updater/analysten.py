"""Analysten-Daten strukturiert (ab 3.3): Haus, Datum, Einstufung von/zu und Kursziel – ohne Schlüssel, kostenlos.

Reihenfolge der Quellen
  1. Finviz (finviz.com/quote.ashx, nur US-Titel): Tabelle der Analysten-Änderungen mit Datum, Haus, Einstufung
     «alt → neu» und Kursziel «alt → neu». Aktuell und vollständig für US-Titel.
  2. Yahoo Finance quoteSummary (upgradeDowngradeHistory), alle Börsen; führt Änderungen teils mit Wochen Verzögerung.
  3. Google News (Schlagzeilen) nur noch als Ersatz – in App und Begründung als «Schlagzeile, Ersatzquelle» markiert.
Konsens (Anzahl Analysten, Mittelwert 1–5, mittleres Kursziel) stammt aus Yahoo financialData.

Aufruf zum Testen:  python3 updater/analysten.py UNH STLAM.MI
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import APP_DATA, load_json  # noqa: E402

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
AKT = {"upgrade": "up", "downgrade": "down", "initiated": "init", "resumed": "init", "reiterated": "reit", "main": "main", "up": "up", "down": "down", "init": "init", "reit": "reit"}
RX_EVENT = re.compile(r'\{"dateTimestamp":(\d+),"eventType":"chartEvent/ratings","ratings":(\[.*?\])\}')


def ist_us(sym: str) -> bool:
    return "." not in sym and bool(re.fullmatch(r"[A-Z]{1,5}(-[A-Z])?", sym))


def finviz_url(sym: str) -> str:
    return f"https://finviz.com/quote.ashx?t={sym.replace('-', '.')}&p=d"


def _pfeil(txt: str) -> tuple[str | None, str | None]:
    t = html.unescape(html.unescape(txt or "")).strip()
    if "→" in t:
        a, b = [x.strip() for x in t.split("→", 1)]
        return a or None, b or None
    return None, t or None


def _zahl(txt: str | None) -> float | None:
    if not txt:
        return None
    m = re.search(r"([\d,]+(?:\.\d+)?)", txt)
    return float(m.group(1).replace(",", "")) if m else None


def finviz(sym: str, versuche: int = 3) -> list[dict] | None:
    """Analysten-Änderungen von Finviz (neueste zuerst) oder None, wenn die Seite nicht abrufbar war."""
    if not ist_us(sym):
        return None
    for i in range(versuche):
        try:
            req = urllib.request.Request(finviz_url(sym), headers={"User-Agent": UA, "Accept": "text/html", "Accept-Language": "en-US,en;q=0.9"})
            with urllib.request.urlopen(req, timeout=25) as r:
                b = r.read().decode("utf-8", "replace")
            break
        except Exception as exc:
            if i == versuche - 1:
                print(f"  Finviz {sym}: nicht abrufbar ({exc})", flush=True)
                return None
            time.sleep(2.0 * (i + 1))
    out = []
    for ts, arr in RX_EVENT.findall(b):
        try:
            rs = json.loads(arr)
        except ValueError:
            continue
        d = datetime.fromtimestamp(int(ts), tz=timezone.utc).date().isoformat()
        for x in rs:
            von, zu = _pfeil(x.get("rating"))
            kzv, kz = _pfeil(x.get("targetPrice"))
            out.append({"d": d, "haus": (x.get("analyst") or "").strip(), "akt": AKT.get((x.get("action") or "").strip().lower(), (x.get("action") or "").lower() or None),
                        "von": von, "zu": zu, "kz": _zahl(kz), "kzVor": _zahl(kzv), "cur": "USD", "quelle": "Finviz", "url": finviz_url(sym)})
    gesehen, eindeutig = set(), []
    for u in out:  # Finviz führt jedes Ereignis zweimal (Chart und Tabelle)
        key = (u["d"], u["haus"], u["akt"], u["zu"], u["kz"])
        if key not in gesehen:
            gesehen.add(key)
            eindeutig.append(u)
    eindeutig.sort(key=lambda u: u["d"], reverse=True)
    return eindeutig


def yahoo_ups(sym: str, info: dict | None = None) -> list[dict]:
    info = info if info is not None else (load_json(APP_DATA / "info" / f"{re.sub(r'[\^=/]', '_', sym)}.json", {}) or {})
    out = []
    for u in info.get("ups") or []:
        out.append({"d": u.get("d"), "haus": u.get("haus"), "akt": AKT.get((u.get("akt") or "").lower(), u.get("akt")), "von": u.get("von"), "zu": u.get("zu"),
                    "kz": u.get("kz"), "kzVor": u.get("kzVor"), "cur": info.get("cur"), "quelle": "Yahoo Finance",
                    "url": f"https://finance.yahoo.com/quote/{sym}/analysis/"})
    return [u for u in out if u["d"]]


def profil(sym: str, info: dict | None = None, stand: str | None = None) -> dict:
    """Analystenbild eines Titels: Konsens (Yahoo) und die letzten Änderungen (Finviz, sonst Yahoo)."""
    info = info if info is not None else (load_json(APP_DATA / "info" / f"{re.sub(r'[\^=/]', '_', sym)}.json", {}) or {})
    fv = finviz(sym)
    if fv:
        aend, quelle, url = fv, "Finviz", finviz_url(sym)
    else:
        aend, quelle, url = yahoo_ups(sym, info), "Yahoo Finance", f"https://finance.yahoo.com/quote/{sym}/analysis/"
    return {
        "stand": stand, "quelle": quelle, "url": url,
        "konsens": info.get("konsens"), "mittel": info.get("mittel"), "anz": info.get("anz"),
        "kz": info.get("kz"), "kzH": info.get("kzH"), "kzT": info.get("kzT"), "cur": info.get("cur"),
        "quelleKonsens": "Yahoo Finance (financialData)", "urlKonsens": f"https://finance.yahoo.com/quote/{sym}/analysis/",
        "aenderungen": [{k: v for k, v in u.items() if k not in ("url", "quelle")} for u in aend[:5]],
    }


def gleiches_haus(a: str, b: str) -> bool:
    ta = re.sub(r"[^a-z ]", "", (a or "").lower()).split()
    tb = re.sub(r"[^a-z ]", "", (b or "").lower()).split()
    return bool(ta and tb and ta[0][:5] == tb[0][:5])


if __name__ == "__main__":
    for s in sys.argv[1:]:
        p = profil(s)
        print(s, p["quelle"], json.dumps(p["aenderungen"][:3], ensure_ascii=False))
