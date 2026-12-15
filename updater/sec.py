"""Insider-Käufe direkt bei der US-Börsenaufsicht prüfen: SEC EDGAR, Formular 4 (ab 3.3, kostenlos, ohne Schlüssel).

Die SEC verlangt einen User-Agent mit Name und Kontaktadresse. Standard: «Markus Baechler kontakt@anlageideen.invalid»;
mit der Umgebungsvariable SEC_UA lässt sich ein eigener Wert setzen (z. B. als Repository-Variable).
Höchstens 10 Abrufe pro Sekunde erlaubt; hier mit Pause 0.15 s.

kaeufe(ticker, seit) → Liste von Käufen (Transaktionscode P = Kauf am Markt) mit Person, Funktion, Datum, Stückzahl, Preis,
Betrag und Link auf die Meldung. Fehler oder Sperren ergeben eine leere Liste (dann bleibt die Angabe aus Yahoo, markiert).

Aufruf zum Testen:  python3 updater/sec.py MELI 2026-12-01
"""
from __future__ import annotations

import gzip
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import load_json, write_json  # noqa: E402

UA = os.environ.get("SEC_UA") or "Markus Baechler kontakt@anlageideen.invalid"
CACHE = HIER / "cache" / "sec"
QUELLE = "SEC EDGAR, Formular 4"
ROLLE_DE = {"chief executive officer": "CEO", "ceo": "CEO", "chief financial officer": "Finanzchef", "cfo": "Finanzchef",
            "president": "Präsident", "chairman": "Präsident des Verwaltungsrats", "executive chairman": "exekutiver Präsident des Verwaltungsrats",
            "chief operating officer": "COO", "coo": "COO", "general counsel": "Chefjurist"}


def _get(url: str, timeout: int = 25) -> str | None:
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    b = gzip.decompress(b)
            time.sleep(0.15)
            return b.decode("utf-8", "replace")
        except Exception as exc:
            if i == 2:
                print(f"  SEC: {url[:90]} nicht abrufbar ({exc})", flush=True)
            time.sleep(1.0 * (i + 1))
    return None


def cik(ticker: str) -> int | None:
    f = CACHE / "company_tickers.json"
    j = load_json(f, None)
    if not j or (time.time() - f.stat().st_mtime) > 7 * 86400:
        txt = _get("https://www.sec.gov/files/company_tickers.json")
        if txt:
            j = json.loads(txt)
            CACHE.mkdir(parents=True, exist_ok=True)
            write_json(f, j, compact=True)
    t = ticker.upper().replace("-", ".")
    for v in (j or {}).values():
        if str(v.get("ticker", "")).upper().replace("-", ".") == t:
            return int(v["cik_str"])
    return None


def _wert(block: str, tag: str) -> str | None:
    m = re.search(r"<" + tag + r">\s*(?:<value>\s*)?([^<]*?)\s*(?:</value>\s*)?</" + tag + ">", block, re.S)
    return m.group(1).strip() if m else None


def funktion(xml: str) -> str:
    """Funktion der meldenden Person auf Deutsch (aus reportingOwnerRelationship)."""
    teile = []
    titel = (_wert(xml, "officerTitle") or "").strip()
    if (_wert(xml, "isOfficer") or "0") in ("1", "true"):
        teile.append(ROLLE_DE.get(titel.lower(), f"Geschäftsleitung ({titel})" if titel else "Geschäftsleitungsmitglied"))
    if (_wert(xml, "isDirector") or "0") in ("1", "true"):
        teile.append("Verwaltungsrat")
    if (_wert(xml, "isTenPercentOwner") or "0") in ("1", "true"):
        teile.append("Grossaktionär (über 10 %)")
    return ", ".join(teile) or "Funktion unbekannt"


def kaeufe(ticker: str, seit: str, max_meldungen: int = 12) -> list[dict]:
    c = cik(ticker)
    if not c:
        return []
    txt = _get(f"https://data.sec.gov/submissions/CIK{c:010d}.json")
    if not txt:
        return []
    rec = (json.loads(txt).get("filings") or {}).get("recent") or {}
    out = []
    n = 0
    for i, form in enumerate(rec.get("form") or []):
        if form != "4" or (rec["filingDate"][i] or "") < seit:
            continue
        n += 1
        if n > max_meldungen:
            break
        acc = rec["accessionNumber"][i]
        doc = (rec["primaryDocument"][i] or "").split("/")[-1]
        basis = f"https://www.sec.gov/Archives/edgar/data/{c}/{acc.replace('-', '')}"
        xml = _get(f"{basis}/{doc}")
        if not xml:
            continue
        wer = _wert(xml, "rptOwnerName") or ""
        fn = funktion(xml)
        for tr in re.findall(r"<nonDerivativeTransaction>(.*?)</nonDerivativeTransaction>", xml, re.S):
            if _wert(tr, "transactionCode") != "P":
                continue
            d = (_wert(tr, "transactionDate") or "")[:10]
            try:
                stk = float(_wert(tr, "transactionShares") or 0)
                preis = float(_wert(tr, "transactionPricePerShare") or 0)
            except ValueError:
                continue
            if d < seit or stk <= 0:
                continue
            out.append({"d": d, "wer": wer, "funktion": fn, "stk": stk, "preis": preis, "wert": round(stk * preis),
                        "url": f"{basis}/{acc}-index.htm", "meldung": rec["filingDate"][i], "quelle": QUELLE})
    # gleiche Person am gleichen Tag zusammenfassen (mehrere Teilkäufe)
    zus: dict[tuple, dict] = {}
    for k in out:
        key = (k["wer"], k["d"])
        if key in zus:
            z = zus[key]
            z["stk"] += k["stk"]
            z["wert"] += k["wert"]
        else:
            zus[key] = dict(k)
    return sorted(zus.values(), key=lambda x: x["d"], reverse=True)


def browse_url(ticker: str) -> str | None:
    c = cik(ticker)
    return f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={c:010d}&type=4&owner=include&count=40" if c else None


if __name__ == "__main__":
    print(json.dumps(kaeufe(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "2026-11-01"), indent=1, ensure_ascii=False))
