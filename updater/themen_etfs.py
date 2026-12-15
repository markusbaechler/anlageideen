#!/usr/bin/env python3
"""Themen-ETFs für Bereich D (Megathemen), je Thema alle passenden, an der SIX handelbaren ETFs mit ihren Handelslinien.

Eingabe (von Hand gepflegt):  config/themen-etfs.json
  je Thema die ISINs mit Passung («passend» = bildet das Thema im Kern ab, «teilweise» = deckt nur einen Teil ab oder ist
  breiter) und optional einen Hinweis; dazu je Thema die justETF-Themenseiten («seiten») für die Suche nach neuen Fonds.
Ausgabe:  app/data/themen-etfs.json (Schema 2)
  je Thema: Passung, Hinweis und «etfs» = [{ isin, name, ter, groesseEurMio, groesseChfMio, kriterienOk, ertrag, replikation,
  domizil, fondswhg, waehrungsgesichert, index, anbieter, passung, quelle, linien: [{ ccy, ticker, s (Yahoo-Symbol) }] }],
  dazu «nichtSix» = geprüfte Fonds ohne SIX-Kotierung (werden nicht gezeigt).

Quellen: justETF-Profilseite je ISIN (öffentlich: TER, Fondsgrösse, Ertrag, Domizil, Index) und SIX Swiss Exchange
(öffentliche Referenzdaten www.six-group.com/fqs/ref.json: alle Handelslinien je ISIN mit Ticker und Handelswährung; fällt die
SIX-Abfrage aus, gelten die SIX-Linien laut justETF). Es werden nur veröffentlichte Werte übernommen; fehlt ein Wert, bleibt er null und die App
zeigt «keine Daten». Kriterium für den Vorschlag (wie im ETF-Universum): an der SIX kotiert und Fondsgrösse mindestens
200 Mio. CHF (EUR-Fondsgrösse mit dem EZB-Referenzkurs aus etf-universum.json umgerechnet). Kleinere Fonds werden gezeigt und
als «unter 200 Mio. CHF» markiert, aber nicht vorgeschlagen. Yahoo-Symbol einer Linie = SIX-Ticker + ".SW"; die Kurse holt
updater/kurse.py täglich mit.

Aufruf:  python3 updater/themen_etfs.py              # alle ISINs abrufen und themen-etfs.json schreiben (ca. 8 Min.)
         python3 updater/themen_etfs.py --cache      # justETF-Profile vom selben Tag aus updater/cache/ wiederverwenden
         python3 updater/themen_etfs.py --entdecken  # justETF-Themenseiten nach ISINs durchsuchen, die noch nicht erfasst sind
Danach:  python3 updater/kurse.py
Quartalsweise genügt (TER, Grösse, Kotierung ändern sich langsam). Bricht ab, wenn justETF für mehr als ein Viertel der
Fonds nichts liefert; dann bleibt die bisherige Datei unverändert.
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.request

from lib import APP_DATA, CONFIG, ROOT, load_json, now_iso, today, write_json

CACHE = ROOT / "updater" / "cache" / "themen-etfs-justetf.json"
SIX_URL = "https://www.six-group.com/fqs/ref.json?select=ValorSymbol,ISIN,TradingBaseCurrency,PortalSegment&where=ISIN="

PAUSE = 1.5
UA = {"User-Agent": "Mozilla/5.0", "Accept-Language": "en"}
ISIN_RE = re.compile(r"\b(?:IE|LU|DE|FR|CH|JE|GB|NL)[A-Z0-9]{9}\d\b")


def get(url: str) -> str:
    time.sleep(PAUSE)
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=40).read().decode("utf8", "replace")


def txt(x: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip()


def row(s: str, tid: str) -> str | None:
    m = re.search(r'data-testid="%s">(.*?)</tr>' % tid, s, re.S)
    return txt(m.group(1)) if m else None


def lese(isin: str) -> dict:
    s = get(f"https://www.justetf.com/en/etf-profile.html?isin={isin}")
    t = re.search(r"<title>(.*?)</title>", s, re.S)
    name = txt(t.group(1)).split(" | ")[0] if t else None
    if not name or isin not in s:
        raise ValueError("keine Profilseite")
    ter = re.search(r"([0-9.]+)% p\.a\.", row(s, "etf-basics_row_ter") or "")
    gr = re.search(r"EUR ([0-9,.]+) m", row(s, "etf-basics_row_fund-size") or "")
    repl = (row(s, "etf-basics_row_replication") or "").replace("Replication", "").strip()
    linien = []
    for m in re.finditer(r'data-testid="etf-trade-data-panel_row-xswx">(.*?)</tr>', s, re.S):
        z = txt(m.group(1)).split()  # SIX Swiss Exchange CCY TICKER ...
        if len(z) >= 5 and re.fullmatch(r"[A-Z]{3}", z[3]) and re.fullmatch(r"[A-Z0-9]{2,12}", z[4]):
            l = {"ccy": z[3], "ticker": z[4], "s": z[4] + ".SW"}
            if l not in linien:
                linien.append(l)
    dist = row(s, "etf-basics_row_distribution-policy") or ""
    return {
        "isin": isin, "name": name, "ter": float(ter.group(1)) if ter else None,
        "groesseEurMio": float(gr.group(1).replace(",", "")) if gr else None,
        "ertrag": "thesaurierend" if "Accumulating" in dist else "ausschüttend" if "Distributing" in dist else None,
        "replikation": {"Physical ( Full replication )": "physisch (voll)", "Physical ( Optimized sampling )": "physisch (Stichprobe)",
                        "Synthetic ( Unfunded swap )": "synthetisch (Swap)", "Synthetic ( Funded swap )": "synthetisch (Swap)"}.get(repl, repl or None),
        "domizil": {"Ireland": "Irland", "Luxembourg": "Luxemburg", "Switzerland": "Schweiz", "Germany": "Deutschland", "France": "Frankreich"}.get(
            (row(s, "etf-basics_row_domicile-country") or "").replace("Fund domicile", "").strip(), None),
        "fondswhg": (row(s, "etf-basics_row_fund-currency") or "").replace("Fund currency", "").strip() or None,
        "waehrungsgesichert": (row(s, "etf-basics_row_currency-hedge") or "").strip().endswith("Yes"),
        "index": (row(s, "etf-basics_row_index-name") or "").replace("Index", "", 1).strip() or None,
        "anbieter": (row(s, "etf-basics_row_fund-provider") or "").replace("Fund Provider", "").strip() or None,
        "linien": sorted(linien, key=lambda l: ({"CHF": 0, "USD": 1}.get(l["ccy"], 2), l["ccy"], l["ticker"])),
    }


def six_linien(isin: str) -> list[dict] | None:
    """Alle Handelslinien an der SIX laut SIX-Referenzdaten; None, wenn die Abfrage scheitert."""
    try:
        time.sleep(0.3)
        req = urllib.request.Request(SIX_URL + isin, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        j = json.loads(urllib.request.urlopen(req, timeout=30).read().decode("utf8"))
    except Exception as exc:
        print(f"  SIX {isin}: {exc}")
        return None
    out = []
    for sym, i, ccy, seg in j.get("rowData") or []:
        if i == isin and sym and ccy and re.fullmatch(r"[A-Z]{3}", ccy):
            l = {"ccy": ccy, "ticker": sym, "s": sym + ".SW"}
            if l not in out:
                out.append(l)
    return sorted(out, key=lambda l: ({"CHF": 0, "USD": 1}.get(l["ccy"], 2), l["ccy"], l["ticker"]))


def entdecken(cfg: dict) -> None:
    for tid, c in cfg["themen"].items():
        bekannt = {x["isin"] for x in c.get("isins", [])} | set(c.get("ausschluss", []))
        neu = []
        for slug in c.get("seiten", []):
            try:
                s = get(f"https://www.justetf.com/en/how-to/{slug}.html")
            except Exception as exc:
                print(f"{tid}: Seite {slug} nicht abrufbar ({exc})")
                continue
            neu += [i for i in dict.fromkeys(ISIN_RE.findall(s)) if i not in bekannt and i not in neu]
        print(f"{tid}: {len(neu)} noch nicht erfasste ISINs auf justETF-Themenseiten: {' '.join(neu) or '–'}")


def main() -> None:
    cfg = load_json(CONFIG / "themen-etfs.json")
    if "--entdecken" in sys.argv:
        entdecken(cfg)
        return
    min_chf = cfg.get("minChfMio", 200)
    fx_info = (load_json(APP_DATA / "etf-universum.json") or {})["fx"]
    fx = fx_info["eurChf"]
    abruf = f"justETF, abgerufen {today()[8:10]}.{today()[5:7]}.{today()[:4]}"
    cache: dict[str, dict | None] = {}
    alt = load_json(CACHE, {}) or {}
    if "--cache" in sys.argv and alt.get("stand") == today():
        cache = {k: v for k, v in (alt.get("profile") or {}).items() if v}
        print(f"{len(cache)} justETF-Profile aus dem Cache vom {today()}")
    six_cache: dict[str, list | None] = {}
    n_six = 0
    themen, n_ok, n_fehler = {}, 0, 0
    for tid, c in cfg["themen"].items():
        etfs, nicht_six, fehlt = [], [], []
        for x in c.get("isins", []):
            isin = x["isin"]
            if isin not in cache:
                try:
                    cache[isin] = lese(isin)
                    n_ok += 1
                except Exception as exc:
                    print(f"  {isin}: {exc}")
                    cache[isin] = None
                    n_fehler += 1
            d = cache[isin]
            if d is None:
                fehlt.append(isin)
                continue
            if isin not in six_cache:
                six_cache[isin] = six_linien(isin)
            d = dict(d)
            if six_cache[isin] is not None:
                n_six += 1
                d["linien"], d["linienQuelle"] = six_cache[isin], "SIX Swiss Exchange (Referenzdaten)"
            else:
                d["linienQuelle"] = "justETF"
            if not d["linien"]:
                nicht_six.append({"isin": isin, "name": d["name"]})
                continue
            chf = round(d["groesseEurMio"] * fx) if d["groesseEurMio"] is not None else None
            etfs.append({**{k: v for k, v in d.items()}, "groesseChfMio": chf, "kriterienOk": chf is not None and chf >= min_chf,
                         "passung": x.get("passung", "passend"), **({"hinweis": x["hinweis"]} if x.get("hinweis") else {}),
                         "quelle": abruf, "url": f"https://www.justetf.com/en/etf-profile.html?isin={isin}"})
        etfs.sort(key=lambda e: (not e["kriterienOk"], e["passung"] != "passend", -(e["groesseChfMio"] or 0)))
        themen[tid] = {"passung": c.get("passung") or ("keiner" if not any(e["kriterienOk"] for e in etfs) else "passend" if any(e["passung"] == "passend" and e["kriterienOk"] for e in etfs) else "teilweise"),
                       "hinweis": c.get("hinweis", ""), "etfs": etfs, **({"nichtSix": nicht_six} if nicht_six else {}), **({"nichtAbrufbar": fehlt} if fehlt else {})}
        print(f"{tid}: {len(etfs)} ETFs an der SIX ({sum(e['kriterienOk'] for e in etfs)} ≥ {min_chf} Mio. CHF), "
              f"Linien CHF {sum(any(l['ccy'] == 'CHF' for l in e['linien']) for e in etfs)} / USD {sum(any(l['ccy'] == 'USD' for l in e['linien']) for e in etfs)} / "
              f"übrige {sum(any(l['ccy'] not in ('CHF', 'USD') for l in e['linien']) for e in etfs)}; nicht an der SIX {len(nicht_six)}, nicht abrufbar {len(fehlt)}", flush=True)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({"stand": today(), "profile": cache}, ensure_ascii=False), encoding="utf-8")
    if n_fehler > 0.25 * max(1, n_ok + n_fehler):
        sys.exit(f"Abbruch: {n_fehler} von {n_ok + n_fehler} Profilen nicht abrufbar – themen-etfs.json bleibt unverändert.")
    write_json(APP_DATA / "themen-etfs.json", {
        "schema": 2, "stand": today(), "erstellt": now_iso(),
        "quelle": "justETF-Profilseiten (TER, Fondsgrösse, Ertrag) und SIX-Referenzdaten (Handelslinien)",
        "kriterium": f"Vorschlag nur für Fonds mit SIX-Kotierung und Fondsgrösse ab {min_chf} Mio. CHF; kleinere Fonds sind markiert.",
        "fx": {"eurChf": fx, "quelle": fx_info.get("quelle")},
        "gruppen": "ETF CHF / ETF USD / ETF übrige = Handelslinie an der SIX Swiss Exchange in CHF, USD bzw. einer anderen Währung (EUR, GBP …)",
        "themen": themen,
    })
    print(f"themen-etfs.json: {sum(len(x['etfs']) for x in themen.values())} ETF-Zuordnungen, {n_ok} Profile neu gelesen, {n_fehler} nicht abrufbar, SIX-Linien für {n_six}")


if __name__ == "__main__":
    main()
