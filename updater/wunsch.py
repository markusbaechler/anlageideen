"""Wunschliste für «Mein Portfolio»: freie Eingaben (Ticker/ISIN) in die tägliche Kursaktualisierung aufnehmen.

Die App ist statisch und kann Börsendaten nicht live abrufen (kein Zugriff aus dem Browser). Freie Eingaben
bleiben in der App «Daten folgen mit nächstem Update». Dieses Skript macht daraus echte Daten:

  config/wunschliste.json   Eingaben (von Hand oder aus dem Export der App)
  app/data/extra.json       aufgelöste Titel: Name, Art, Land, Sektor, Währung, Börse, Kennzahlen (Yahoo Finance)
  app/data/kurse.json       Kurs und Renditen der Wunschlisten-Titel (täglich weiter durch kurse.py)
  app/data/charts/<SYM>.json  Kursverlauf

Aufruf:
  python3 updater/wunsch.py                          # alle Einträge der Wunschliste (neu) auflösen
  python3 updater/wunsch.py --add "ORCL;aktie" "US0378331005"
  python3 updater/wunsch.py --text-env ISSUE_BODY    # Text mit Zeilen «Eingabe;Art» nach dem Marker WUNSCH (GitHub-Issue)
  Zusätze: --push  (Daten committen und pushen)

Nichts wird erfunden: Was Yahoo nicht liefert, bleibt null («keine Daten» in der App). Eingaben werden streng geprüft
(nur Ticker-Zeichen oder ISIN, höchstens 25 Einträge je Lauf).
"""
from __future__ import annotations

import os
import re
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, CONFIG, Yahoo, load_json, now_iso, raw, today, write_json  # noqa: E402
from kurse import fetch_one, safe  # noqa: E402

ARTEN = ("aktie", "etf", "etf-obli", "etf-gold", "andere")
RE_TICKER = re.compile(r"^[A-Z0-9][A-Z0-9.\-^=]{0,14}$")
RE_ISIN = re.compile(r"^[A-Z]{2}[A-Z0-9]{9}\d$")
WL = CONFIG / "wunschliste.json"
MAX_NEU = 25


def norm(s: str) -> str:
    return re.sub(r"\s+", "", str(s or "")).upper()


def gueltig(e: str) -> bool:
    return bool(RE_TICKER.match(e) or RE_ISIN.match(e))


def zeilen_parsen(text: str) -> list[dict]:
    """Zeilen «Eingabe;Art» (Art optional) nach dem Marker WUNSCH; ohne Marker alle passenden Zeilen."""
    t = text or ""
    if re.search(r"^\s*WUNSCH\s*$", t, re.M):
        t = re.split(r"^\s*WUNSCH\s*$", t, maxsplit=1, flags=re.M)[1]
    out = []
    for z in t.splitlines():
        m = re.match(r"^\s*([A-Za-z0-9.\-^=]{1,16})\s*(?:;\s*([a-z\-]+))?\s*$", z)
        if not m:
            continue
        e = norm(m.group(1))
        art = m.group(2) if m.group(2) in ARTEN else "aktie"
        if gueltig(e):
            out.append({"eingabe": e, "art": art})
    return out[:MAX_NEU]


def bekannte_symbole() -> tuple[dict[str, str], dict[str, str]]:
    """Symbole der Megathemen und ETF-Ticker/ISIN der App (Eingabe -> Symbol)."""
    themen = {}
    for f in (APP_DATA / "themen").glob("*.json"):
        for t in (load_json(f, {}) or {}).get("titel") or []:
            themen[t["symbol"].upper()] = t["symbol"]
    etfs = {}
    for e in (load_json(APP_DATA / "etf-universum.json", {}) or {}).get("etfs") or []:
        etfs[e["ticker"].upper()] = e["ticker"]
        etfs[str(e.get("isin", "")).upper()] = e["ticker"]
    return themen, etfs


def aufloesen(y: Yahoo, eingabe: str) -> tuple[str | None, str | None]:
    """Eingabe -> Yahoo-Symbol. ISIN über die Yahoo-Suche; Ticker direkt (Prüfung über die Chart-Abfrage)."""
    if RE_ISIN.match(eingabe):
        j = y.json(f"https://query2.finance.yahoo.com/v1/finance/search?q={urllib.parse.quote(eingabe)}&quotesCount=5&newsCount=0") or {}
        qs = [q for q in (j.get("quotes") or []) if q.get("symbol") and q.get("quoteType") in ("EQUITY", "ETF", "MUTUALFUND")]
        if not qs:
            return None, "ISIN bei Yahoo Finance nicht gefunden"
        return qs[0]["symbol"], None
    return eingabe, None


def meta_holen(y: Yahoo, sym: str) -> dict | None:
    r = y.quote_summary(sym, "price,summaryProfile,summaryDetail,defaultKeyStatistics,fundProfile,assetProfile")
    if not r:
        return None
    price = r.get("price") or {}
    prof = r.get("summaryProfile") or r.get("assetProfile") or {}
    sd = r.get("summaryDetail") or {}
    dk = r.get("defaultKeyStatistics") or {}
    fp = r.get("fundProfile") or {}
    qt = price.get("quoteType")
    cap = raw(price, "marketCap") or raw(sd, "marketCap")
    ter = raw((fp.get("feesExpensesInvestment") or {}), "annualReportExpenseRatio") or raw(dk, "annualReportExpenseRatio")
    dy = raw(sd, "dividendYield")
    pe = raw(sd, "trailingPE")
    return {
        "name": price.get("longName") or price.get("shortName") or sym,
        "quoteType": qt,
        "boerse": price.get("exchangeName"),
        "waehrung": price.get("currency"),
        "land": prof.get("country"),
        "sektor": prof.get("sector"),
        "branche": prof.get("industry"),
        "kennzahlen": {
            "boersenwertMrd": round(cap / 1e9, 2) if isinstance(cap, (int, float)) and cap else None,
            "kgv": round(pe, 1) if isinstance(pe, (int, float)) else None,
            "dividendenrendite": round(dy * 100, 2) if isinstance(dy, (int, float)) else None,
        },
        "ter": round(ter * 100, 2) if isinstance(ter, (int, float)) and ter < 0.2 else None,
    }


def run(add: list[dict] | None = None, push: bool = False) -> dict:
    wl = load_json(WL, {"eintraege": []}) or {"eintraege": []}
    eintraege = wl.get("eintraege") or []
    have = {norm(e["eingabe"]) for e in eintraege}
    for a in add or []:
        if a["eingabe"] not in have:
            eintraege.append({**a, "datum": today()})
            have.add(a["eingabe"])
    wl["eintraege"] = eintraege
    write_json(WL, wl)
    if not eintraege:
        print("Wunschliste leer.")
        return {}
    themen, etfs = bekannte_symbole()
    alt = load_json(APP_DATA / "extra.json", {}) or {}
    extra = {"schema": "anlageideen-extra", "stand": today(), "erzeugt": now_iso(),
             "hinweis": "Per Wunschliste nachgeführte Titel (updater/wunsch.py). Nicht von Hand ändern.",
             "titel": dict(alt.get("titel") or {}), "zuordnung": dict(alt.get("zuordnung") or {}), "offen": []}
    y = Yahoo(pause=0.3)
    kurse = load_json(APP_DATA / "kurse.json", {}) or {"werte": {}}
    neue_kurse = 0
    for e in eintraege:
        eing = norm(e["eingabe"])
        art = e.get("art") if e.get("art") in ARTEN else "aktie"
        # schon in der App (ETF-Ticker/ISIN oder Titel eines Megathemas)?
        k = eing[:-3] if eing.endswith(".SW") else eing
        if etfs.get(k) or etfs.get(eing):
            extra["zuordnung"][eing] = etfs.get(k) or etfs.get(eing)
            continue
        if themen.get(eing):
            extra["zuordnung"][eing] = themen[eing]
            continue
        sym, grund = aufloesen(y, eing)
        if not sym:
            extra["offen"].append({"eingabe": eing, "grund": grund})
            continue
        if themen.get(sym.upper()):
            extra["zuordnung"][eing] = themen[sym.upper()]
            continue
        kk, ch = fetch_one(y, sym)
        if not kk:
            extra["offen"].append({"eingabe": eing, "grund": f"Keine Kursdaten bei Yahoo Finance für «{sym}»"})
            continue
        m = meta_holen(y, sym) or {}
        etf = m.get("quoteType") in ("ETF", "MUTUALFUND") or art.startswith("etf")
        klasse = "obli" if art == "etf-obli" else "gold" if art == "etf-gold" else "andere" if art == "andere" else "aktien"
        extra["titel"][sym] = {
            "symbol": sym, "isin": eing if RE_ISIN.match(eing) else None, "eingabe": eing, "art": "etf" if etf else "aktie", "klasse": klasse,
            "name": m.get("name") or sym, "boerse": m.get("boerse") or kk.get("boerse"), "waehrung": m.get("waehrung") or kk.get("cur"),
            "land": None if etf else m.get("land"), "sektor": None if etf else m.get("sektor"), "branche": None if etf else m.get("branche"),
            "kennzahlen": m.get("kennzahlen") or {}, "ter": m.get("ter") if etf else None, "stand": today(),
            "quelle": "Yahoo Finance (quoteSummary, Chart)",
        }
        extra["zuordnung"][eing] = sym
        kk["art"] = "aktie"
        kurse.setdefault("werte", {})[sym] = kk
        write_json(APP_DATA / "charts" / f"{safe(sym)}.json", ch, compact=True)
        neue_kurse += 1
        print(f"  {eing} -> {sym}: {extra['titel'][sym]['name']} ({extra['titel'][sym]['art']}, {kk['cur']})", flush=True)
    for o in extra["offen"]:
        print(f"  offen: {o['eingabe']}: {o['grund']}")
    write_json(APP_DATA / "extra.json", extra)
    if neue_kurse:
        write_json(APP_DATA / "kurse.json", kurse, compact=True)
    print(f"Wunschliste: {len(extra['titel'])} Titel nachgeführt, {len(extra['offen'])} offen.")
    if push:
        from git_push import push_data
        push_data("Wunschliste " + today())
    return extra


if __name__ == "__main__":
    a = sys.argv[1:]
    add = []
    if "--add" in a:
        for z in a[a.index("--add") + 1:]:
            if z.startswith("--"):
                break
            add += zeilen_parsen(z)
    if "--text-env" in a:
        add += zeilen_parsen(os.environ.get(a[a.index("--text-env") + 1], ""))
    run(add=add, push="--push" in a)
