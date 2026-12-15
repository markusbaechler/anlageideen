"""Ersatzquelle für Schlusskurse, wenn Yahoo ausfällt oder für einzelne Symbole nichts liefert (ab 3.3).

Quelle: öffentlicher Kurs-Dienst von CNBC (quote.cnbc.com, ohne Schlüssel). Yahoo-Symbole werden auf die CNBC-Schreibweise
abgebildet (z. B. ROP.SW → ROP-CH, 0700.HK → 700-HK, BRK-B → BRK.B). Jeder Abruf hat ein Zeitlimit und bis zu drei Versuche
mit wachsender Pause. Werte werden nur übernommen, wenn sie plausibel sind (Währung gleich wie bisher, höchstens Faktor 2
Abweichung zum letzten bekannten Kurs) – sonst bleibt das Symbol ohne neuen Kurs und wird in der App als veraltet markiert.

Aufruf zum Testen:  python3 updater/kurs_ersatz.py ROP.SW DFEU.SW AAPL
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
QUELLE = "CNBC (Ersatzquelle)"
LAND = {"SW": "CH", "TO": "CA", "L": "GB", "MI": "IT", "TW": "TW", "NS": "IN", "DE": "DE", "PA": "FR", "AS": "NL", "MC": "ES",
        "T": "JP", "HK": "HK", "AX": "AU", "SI": "SG", "SA": "BR", "SS": "CN", "SZ": "CN", "BK": "TH", "MX": "MX", "BR": "BE",
        "HE": "FI", "OL": "NO", "CO": "DK", "ST": "SE", "VI": "AT", "LS": "PT", "IR": "IE", "NZ": "NZ", "JK": "ID"}


def cnbc_symbol(sym: str) -> str | None:
    if "." not in sym:
        return sym.replace("-", ".") if re.fullmatch(r"[A-Z]{1,5}(-[A-Z])?", sym) else None
    basis, suf = sym.rsplit(".", 1)
    land = LAND.get(suf)
    if not land:
        return None
    if suf == "HK":
        basis = basis.lstrip("0") or "0"
    return f"{basis}-{land}"


def _zahl(s) -> float | None:
    try:
        return float(str(s).replace(",", ""))
    except (TypeError, ValueError):
        return None


def _abruf(chunk: list[str], versuche: int = 3, timeout: int = 15) -> list[dict]:
    url = ("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" + urllib.parse.quote("|".join(chunk), safe="|")
           + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=0&output=json")
    for i in range(versuche):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                q = json.loads(r.read())["FormattedQuoteResult"]["FormattedQuote"]
            return q if isinstance(q, list) else [q]
        except Exception as exc:  # Netzwerk, Format oder Sperre: kurz warten, erneut versuchen
            if i == versuche - 1:
                print(f"  Ersatzquelle: {len(chunk)} Symbole ohne Antwort ({exc})", flush=True)
            time.sleep(1.5 * (i + 1))
    return []


def kurse(syms: list[str], alt: dict | None = None, pause: float = 0.3) -> dict[str, dict]:
    """Gibt {yahoo_symbol: {p, d, cur, q}} zurück; nur plausible Werte."""
    alt = alt or {}
    abb = {cnbc_symbol(s): s for s in syms if cnbc_symbol(s)}
    liste = list(abb)
    out: dict[str, dict] = {}
    for i in range(0, len(liste), 10):
        for x in _abruf(liste[i:i + 10]):
            ys = abb.get(x.get("symbol"))
            p = _zahl(x.get("last"))
            if not ys or str(x.get("code")) != "0" or not p or p <= 0:
                continue
            d = (x.get("last_time") or "")[:10]
            try:
                datetime.fromisoformat(d)
            except ValueError:
                continue
            cur = x.get("currencyCode")
            vor = alt.get(ys) or {}
            if vor.get("cur") and cur and vor["cur"] != cur:
                continue  # andere Währung/Einheit als bisher (z. B. GBP statt GBp): lieber kein Wert
            if vor.get("p") and not (0.5 <= p / vor["p"] <= 2.0):
                continue  # unplausibler Sprung
            out[ys] = {"p": round(p, 4), "d": d, "cur": cur, "q": "cnbc"}
        time.sleep(pause)
    return out


if __name__ == "__main__":
    print(json.dumps(kurse(sys.argv[1:]), indent=1))
