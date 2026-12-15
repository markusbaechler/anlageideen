"""Titeluniversum (wöchentlich oder bei Bedarf).

Quellen (öffentlich):
  * MSCI ACWI: Positionen des iShares MSCI ACWI ETF (BlackRock, latest-holdings.csv) – Industrie- und Schwellenländer.
  * SPI: an der SIX Swiss Exchange primärkotierte Beteiligungspapiere (SIX Referenzdaten fqs/ref.json,
    Segmente Blue Chips und Swiss Domestic, ohne zweite Handelslinien, plus primärkotierte ausländische Gesellschaften).
    Das ist eine dokumentierte Näherung an den SPI (die offizielle Mitgliederliste ist nicht frei abrufbar).
  * ETFs: app/data/etf-universum.json (SIX-kotiert) und config/rotation.json (Sektor- und Länder-ETFs, UCITS, über Saxo handelbar).
Yahoo-Symbole werden aus Börse und Ticker abgeleitet; was so nicht auflösbar ist, löst die Yahoo-Suche über den Namen auf.
Titel ohne Yahoo-Kurs werden mit Grund in «fehlend» geführt, nicht geschätzt.

Schreibt app/data/universum.json.
Aufruf:  python3 updater/universum.py [--ohne-netz-pruefung]
"""
from __future__ import annotations

import csv
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, CONFIG, UA, Yahoo, load_json, now_iso, today, write_json  # noqa: E402

ACWI_URL = "https://www.ishares.com/us/products/239600/ishares-msci-acwi-etf/latest-holdings.csv"
SIX_URL = ("https://www.six-group.com/fqs/ref.json?select=ValorSymbol,ISIN,ShortName,ProductLine,IndustrySectorDesc,"
           "TradingBaseCurrency&where=PortalSegment=EQ&orderby=ShortName&page=1&pagesize=99999")
# primärkotierte ausländische Gesellschaften an der SIX (SPI-Mitglieder, Segment «FS» der SIX-Referenzdaten)
SIX_AUSLAND_PRIMAER = {"AMS", "BMAG", "CMHC", "EPH", "LMN", "LLBN", "NWRN", "SHLTN", "VPBN", "WQEY"}

SUFFIX = {
    "NASDAQ": "", "NYSE": "", "Cboe BZX": "", "National Stock Exchange Of India": ".NS", "Bse Ltd": ".BO",
    "Tokyo Stock Exchange": ".T", "Hong Kong Exchanges And Clearing Ltd": ".HK", "Shanghai Stock Exchange": ".SS",
    "Shenzhen Stock Exchange": ".SZ", "Toronto Stock Exchange": ".TO", "Korea Exchange (Stock Market)": ".KS",
    "Korea Exchange (Kosdaq)": ".KQ", "Taiwan Stock Exchange": ".TW", "Gretai Securities Market": ".TWO",
    "London Stock Exchange": ".L", "Nyse Euronext - Euronext Paris": ".PA", "Xetra": ".DE", "Deutsche Boerse Xetra": ".DE",
    "Asx - All Markets": ".AX", "SIX Swiss Exchange": ".SW", "XBSP": ".SA", "Nasdaq Omx Nordic": ".ST",
    "Saudi Stock Exchange": ".SR", "Johannesburg Stock Exchange": ".JO", "Euronext Amsterdam": ".AS",
    "Borsa Italiana": ".MI", "Bolsa De Madrid": ".MC", "Bolsa Mexicana De Valores": ".MX", "Bursa Malaysia": ".KL",
    "Warsaw Stock Exchange/Equities/Main Market": ".WA", "Omx Nordic Exchange Copenhagen A/S": ".CO",
    "Singapore Exchange": ".SI", "Tel Aviv Stock Exchange": ".TA", "Nyse Euronext - Euronext Brussels": ".BR",
    "Nasdaq Omx Helsinki Ltd.": ".HE", "Oslo Bors Asa": ".OL", "Stock Exchange Of Thailand": ".BK",
    "Athens Exchange S.A. Cash Market": ".AT", "Istanbul Stock Exchange": ".IS", "Abu Dhabi Securities Exchange": ".AD",
    "Santiago Stock Exchange": ".SN", "Dubai Financial Market": ".AE", "Qatar Exchange": ".QA",
    "Philippine Stock Exchange Inc.": ".PS", "Indonesia Stock Exchange": ".JK", "Nyse Euronext - Euronext Lisbon": ".LS",
    "Wiener Boerse Ag": ".VI", "Kuwait Stock Exchange": ".KW", "Irish Stock Exchange - All Market": ".IR",
    "New Zealand Exchange Ltd": ".NZ", "Budapest Stock Exchange": ".BD", "Bolsa De Valores De Colombia": ".CL",
    "Prague Stock Exchange": ".PR", "Egyptian Exchange": ".CA",
}
EXCHANGE_YAHOO = {  # Yahoo-exchange-Codes für die Suche (Fallback)
    ".KL": "KLS", ".AD": "ABU", ".AE": "DFM", ".KW": "KUW", ".QA": "DOH", ".CA": "CAI", ".PS": "PHS", ".SN": "SGO",
}

LAND_DE = {
    "United States": "USA", "China": "China", "India": "Indien", "Japan": "Japan", "Canada": "Kanada",
    "Korea (South)": "Südkorea", "Taiwan": "Taiwan", "United Kingdom": "Grossbritannien", "France": "Frankreich",
    "Germany": "Deutschland", "Brazil": "Brasilien", "Australia": "Australien", "Switzerland": "Schweiz",
    "Sweden": "Schweden", "Netherlands": "Niederlande", "Saudi Arabia": "Saudi-Arabien", "South Africa": "Südafrika",
    "Hong Kong": "Hongkong", "Italy": "Italien", "Spain": "Spanien", "Mexico": "Mexiko", "Malaysia": "Malaysia",
    "United Arab Emirates": "VAE", "Israel": "Israel", "Poland": "Polen", "Denmark": "Dänemark",
    "Singapore": "Singapur", "Belgium": "Belgien", "Finland": "Finnland", "Norway": "Norwegen", "Thailand": "Thailand",
    "Greece": "Griechenland", "Turkey": "Türkei", "Chile": "Chile", "Qatar": "Katar", "Philippines": "Philippinen",
    "Indonesia": "Indonesien", "Portugal": "Portugal", "Austria": "Österreich", "Kuwait": "Kuwait", "Ireland": "Irland",
    "New Zealand": "Neuseeland", "Hungary": "Ungarn", "Peru": "Peru", "Colombia": "Kolumbien",
    "Czech Republic": "Tschechien", "Egypt": "Ägypten", "Luxembourg": "Luxemburg", "Liechtenstein": "Liechtenstein",
}
EM = {"China", "Indien", "Taiwan", "Südkorea", "Brasilien", "Saudi-Arabien", "Südafrika", "Mexiko", "Malaysia", "VAE",
      "Polen", "Thailand", "Indonesien", "Griechenland", "Türkei", "Chile", "Katar", "Philippinen", "Kuwait", "Ungarn",
      "Peru", "Kolumbien", "Tschechien", "Ägypten"}
EUROPA = {"Grossbritannien", "Frankreich", "Deutschland", "Schweden", "Niederlande", "Italien", "Spanien", "Dänemark",
          "Belgien", "Finnland", "Norwegen", "Portugal", "Österreich", "Irland", "Luxemburg"}
UEBRIGE = {"Kanada", "Australien", "Hongkong", "Singapur", "Neuseeland", "Israel"}
SEKTOR_DE = {
    "Information Technology": "Technologie", "Financials": "Finanzen", "Health Care": "Gesundheit",
    "Consumer Discretionary": "Zyklischer Konsum", "Communication": "Kommunikation", "Industrials": "Industrie",
    "Consumer Staples": "Basiskonsum", "Energy": "Energie", "Materials": "Rohstoffe", "Utilities": "Versorger",
    "Real Estate": "Immobilien",
}
SIX_SEKTOR = {
    "Chemicals, Pharma": "Gesundheit", "Banks": "Finanzen", "Insurances": "Finanzen", "Investment companies": "Finanzen",
    "Real-estate companies": "Immobilien", "Machinery": "Industrie", "Misc. Industrials": "Industrie",
    "Electrical engineering & electronics": "Technologie", "Food, luxury goods": "Basiskonsum", "Utilities": "Versorger",
    "Transport": "Industrie", "Building contractors & materials": "Rohstoffe", "Retailers": "Zyklischer Konsum",
    "Misc. services": "Dienstleistungen",
}


def region_von(land: str) -> str:
    if land == "Schweiz" or land == "Liechtenstein":
        return "CH"
    if land == "USA":
        return "USA"
    if land == "Japan":
        return "Japan"
    if land in EM:
        return "EM"
    if land in EUROPA:
        return "Europa"
    return "Uebrige"


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8-sig", "replace")


def yahoo_symbol(ticker: str, exch: str) -> str | None:
    suf = SUFFIX.get(exch)
    if suf is None or ticker in ("-", ""):
        return None
    t = ticker.strip()
    if suf == ".HK":
        t = t.zfill(4)
    elif suf in (".BK",) and t.endswith(".R"):
        t = t[:-2]
    elif suf == ".IS" and t.endswith(".E"):
        t = t[:-2]
    elif suf == ".MX":
        t = t.replace("*", "")
    elif suf == ".L":
        t = t.rstrip(".").replace(".", "-").replace("/", "-")
    t = t.replace(" ", "-")
    if suf in ("", ".TO", ".SN"):
        t = t.replace(".", "-")
    return t + suf


def acwi() -> tuple[list[dict], str]:
    txt = get(ACWI_URL)
    rows = list(csv.reader(io.StringIO(txt)))
    stand = next((r[1] for r in rows[:5] if r and r[0].startswith("Fund Holdings as of")), "")
    hi = next(i for i, r in enumerate(rows) if r and r[0] == "Ticker")
    h = rows[hi]
    out = []
    for r in rows[hi + 1:]:
        if len(r) != len(h):
            continue
        d = dict(zip(h, r))
        if d["Asset Class"] != "Equity" or d["Exchange"] in ("Standard-Classica-Forts", "NO MARKET (E.G. UNLISTED)"):
            continue
        land = LAND_DE.get(d["Location"], d["Location"])
        try:
            gew = float(d["Weight (%)"].replace(",", ""))
        except ValueError:
            gew = None
        out.append({"t": d["Ticker"], "boerse": d["Exchange"], "name": d["Name"].title(), "land": land,
                    "sektor": SEKTOR_DE.get(d["Sector"], d["Sector"]), "gew": gew, "q": "ACWI"})
    if len(out) < 1500:
        raise SystemExit(f"Abbruch: ACWI-Datei mit nur {len(out)} Aktien – Universum bleibt unverändert.")
    return out, stand


def spi() -> list[dict]:
    d = json.loads(get(SIX_URL))
    cols = d["colNames"]
    out = []
    for row in d["rowData"]:
        x = dict(zip(cols, row))
        line, name = x["ProductLine"], x["ShortName"]
        if "LINIE" in name.upper():
            continue
        if x["ISIN"][:2] in ("CH", "LI") and line in ("BC", "DS"):
            pass
        elif x["ValorSymbol"] in SIX_AUSLAND_PRIMAER:
            pass
        else:
            continue
        land = "Liechtenstein" if x["ISIN"].startswith("LI") else "Schweiz"
        out.append({"t": x["ValorSymbol"], "boerse": "SIX Swiss Exchange", "name": name.title(), "land": land,
                    "isin": x["ISIN"], "sektor": SIX_SEKTOR.get(x.get("IndustrySectorDesc") or "", "Übrige"), "q": "SPI"})
    if len(out) < 150:
        raise SystemExit(f"Abbruch: nur {len(out)} SIX-Titel – Universum bleibt unverändert.")
    return out


def spark(y: Yahoo, syms: list[str]) -> dict[str, dict]:
    res = {}
    for i in range(0, len(syms), 20):
        chunk = syms[i:i + 20]
        url = ("https://query1.finance.yahoo.com/v7/finance/spark?symbols=" + urllib.parse.quote(",".join(chunk))
               + "&range=5d&interval=1d")
        j = y.json(url) or {}
        for r in ((j.get("spark") or {}).get("result") or []):
            resp = (r.get("response") or [{}])[0]
            meta = resp.get("meta") or {}
            if meta.get("regularMarketPrice") is not None:
                res[r["symbol"]] = meta
    return res


def suche(y: Yahoo, name: str, suf: str) -> str | None:
    url = ("https://query2.finance.yahoo.com/v1/finance/search?quotesCount=8&newsCount=0&q="
           + urllib.parse.quote(name))
    j = y.json(url) or {}
    for q in j.get("quotes") or []:
        s = q.get("symbol") or ""
        if q.get("quoteType") == "EQUITY" and (s.endswith(suf) if suf else "." not in s):
            return s
    return None


def main() -> int:
    titel, stand = acwi()
    six = spi()
    have = {}
    for t in titel:
        t["y"] = yahoo_symbol(t["t"], t["boerse"])
    for s in six:
        s["y"] = s["t"] + ".SW"
    alle = {}
    for t in titel + six:
        if not t["y"]:
            continue
        if t["y"] in alle:
            alle[t["y"]]["q"] = "ACWI+SPI"
            if t.get("isin"):
                alle[t["y"]]["isin"] = t["isin"]
            continue
        alle[t["y"]] = t
    y = Yahoo(pause=0.2)
    fehlend = []
    if "--ohne-netz-pruefung" not in sys.argv:
        meta = spark(y, list(alle))
        nicht = [s for s in alle if s not in meta]
        print(f"Spark: {len(meta)} ok, {len(nicht)} nicht gefunden – Suche über Namen …", flush=True)
        for s in nicht:
            t = alle[s]
            suf = SUFFIX.get(t["boerse"], "")
            alt = suche(y, t["name"], suf)
            if alt and alt not in alle:
                m2 = spark(y, [alt])
                if alt in m2:
                    meta[alt] = m2[alt]
                    t["y"] = alt
                    alle[alt] = t
                    del alle[s]
                    continue
            fehlend.append({"ticker": t["t"], "boerse": t["boerse"], "name": t["name"], "grund": "kein Yahoo-Kurs"})
            del alle[s]
        for s, m in meta.items():
            if s in alle:
                alle[s]["cur"] = m.get("currency")
    reihen = []
    for s, t in sorted(alle.items(), key=lambda kv: -(kv[1].get("gew") or 0)):
        reihen.append({"s": s, "n": t["name"], "l": t["land"], "r": region_von(t["land"]), "sek": t["sektor"],
                       "w": t.get("gew"), "q": t["q"], "cur": t.get("cur"), **({"isin": t["isin"]} if t.get("isin") else {})})
    etf = load_json(APP_DATA / "etf-universum.json", {}) or {}
    rot = load_json(CONFIG / "rotation.json", {}) or {}
    etfs = []
    for e in etf.get("etfs") or []:
        if e.get("ticker") and e.get("aktiv", True):
            etfs.append({"s": e["ticker"] + ".SW", "n": e["name"], "isin": e.get("isin"), "bs": e.get("baustein"),
                         "ter": e.get("ter"), "q": "SIX"})
    for e in rot.get("etfs") or []:
        etfs.append({"s": e["yahoo"], "n": e["name"], "bs": e["gruppe"], "proxy": e.get("proxy"), "kurz": e.get("kurz"), "q": e.get("boerse", "LSE"),
                     **({"isin": e["isin"]} if e.get("isin") else {})})
    zaehl = {}
    for t in reihen:
        zaehl[t["r"]] = zaehl.get(t["r"], 0) + 1
    em_l = {}
    for t in reihen:
        if t["r"] == "EM":
            em_l[t["l"]] = em_l.get(t["l"], 0) + 1
    out = {
        "schema": "anlageideen-universum-3", "stand": today(), "erstellt": now_iso(),
        "quellen": {
            "ACWI": f"iShares MSCI ACWI ETF, Positionen per {stand} (BlackRock, latest-holdings.csv)",
            "SPI": "SIX Swiss Exchange Referenzdaten (an der SIX primärkotierte Aktien, Näherung an den SPI), abgerufen " + today(),
            "ETF": "etf-universum.json (justETF, SIX) und config/rotation.json (Sektor- und Länder-ETFs)",
            "Kurse": "Yahoo Finance",
        },
        "abdeckung": {"titel": len(reihen), "proRegion": zaehl, "schwellenlaender": dict(sorted(em_l.items(), key=lambda kv: -kv[1])),
                      "etfs": len(etfs), "fehlend": len(fehlend)},
        "titel": reihen, "etfs": etfs, "fehlend": fehlend,
    }
    write_json(APP_DATA / "universum.json", out, compact=True)
    print(json.dumps(out["abdeckung"], ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
