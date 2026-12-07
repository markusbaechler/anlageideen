"""Handelbarkeit der ETFs bei Swissquote prüfen (öffentliche ETF-Liste, ohne Login).

Swissquote veröffentlicht unter «ETF-Suche» eine Liste der an der SIX handelbaren ETF-Linien
(Symbol, Name, Währung). Dieses Skript liest alle Seiten, gleicht sie mit app/data/etf-universum.json
und app/data/themen-etfs.json ab und schreibt app/data/handelbarkeit.json.
Saxo lässt sich ohne Login nicht prüfen – der Status bleibt dort ehrlich «nicht geprüft».

Aufruf:  python3 updater/handelbarkeit.py
"""
from __future__ import annotations

import http.cookiejar
import re
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, UA, load_json, now_iso, today, write_json  # noqa: E402

BASIS = ("https://www.swissquote.ch/sqi_web_search/market/equity/etfs/EtfSearch.action"
         "?form=&lang=de&viewMode=restricted&sort=symbol&dir=asc&page={}")


WAEHRUNGEN = {"CHF", "USD", "EUR", "GBP", "GBX", "JPY", "CAD", "AUD", "SEK", "NOK", "DKK", "HKD", "SGD", "CNY", "CNH", "PLN"}


def swissquote_liste(max_seiten: int = 80) -> list[dict]:
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    out, last = [], None
    for page in range(1, max_seiten + 1):
        h = None
        for versuch in range(3):
            try:
                req = urllib.request.Request(BASIS.format(page), headers={"User-Agent": UA})
                h = op.open(req, timeout=30).read().decode("utf-8", "replace")
                break
            except Exception:
                time.sleep(3 * (versuch + 1))
        if h is None:
            raise RuntimeError(f"Seite {page} nicht abrufbar")
        got = []
        for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
            cells = [c.strip() for c in re.sub(r"\s+", " ", re.sub("<[^>]+>", "|", r)).split("|")]
            cells = [c for c in cells if c and c != "&nbsp"]
            if len(cells) >= 5 and cells[0] == "Trade":
                whg = next((c for c in cells[3:7] if c in WAEHRUNGEN), "")
                got.append({"symbol": cells[1], "name": cells[2], "waehrung": whg})
        if not got or got == last:
            break
        last = got
        out += got
        time.sleep(1)
    return out


def main():
    liste = swissquote_liste()
    if len(liste) < 300:
        raise SystemExit(f"Abbruch: nur {len(liste)} Linien gelesen – bestehende Datei bleibt.")
    sq = {(x["symbol"].upper(), x["waehrung"].upper()) for x in liste}
    sq_sym = {x["symbol"].upper() for x in liste}
    uni = load_json(APP_DATA / "etf-universum.json", {}) or {}
    th = load_json(APP_DATA / "themen-etfs.json", {}) or {}
    etfs = list(uni.get("etfs") or [])
    ergebnis = {}
    for e in etfs:
        linien = e.get("six") or [{"ccy": e.get("sixCcy"), "ticker": e.get("ticker")}]
        gefunden = [l for l in linien if (str(l.get("ticker", "")).upper(), str(l.get("ccy", "")).upper()) in sq]
        ergebnis[e["ticker"]] = {
            "swissquote": "gelistet" if gefunden else ("Symbol gelistet, andere Handelswährung" if e["ticker"].upper() in sq_sym else "nicht in der Liste gefunden"),
            "swissquoteLinien": [f"{l['ticker']} ({l['ccy']})" for l in gefunden],
            "saxo": "nicht geprüft (nur mit Login prüfbar)",
        }
    for tid, m in (th.get("themen") or {}).items():
        for k in m.get("kandidaten") or []:
            t = (k.get("ticker") or "").upper()
            if t and t not in ergebnis:
                ergebnis[t] = {"swissquote": "gelistet" if t in sq_sym else "nicht in der Liste gefunden", "swissquoteLinien": [], "saxo": "nicht geprüft (nur mit Login prüfbar)"}
    out = {"schema": "anlageideen-handelbarkeit", "stand": today(), "erstellt": now_iso(),
           "quelle": "Swissquote, öffentliche ETF-Suche (sqi_web_search, viewMode=restricted), alle Seiten",
           "anzahlSwissquote": len(liste),
           "hinweis": "Gelistet = Symbol und Handelswährung erscheinen in der öffentlichen Swissquote-ETF-Liste. «Nicht in der Liste gefunden» heisst nicht zwingend «nicht handelbar»: SIX-Titel lassen sich bei Swissquote oft trotzdem handeln – in der Handelsmaske prüfen. Saxo veröffentlicht keine Liste ohne Login; SIX-kotierte ETFs sind dort üblicherweise handelbar, das ist aber nicht geprüft.",
           "etfs": ergebnis}
    write_json(APP_DATA / "handelbarkeit.json", out)
    n = sum(1 for v in ergebnis.values() if v["swissquote"] == "gelistet")
    print(f"Swissquote: {len(liste)} Linien gelesen; {n} von {len(ergebnis)} ETFs der App gelistet")


if __name__ == "__main__":
    main()
