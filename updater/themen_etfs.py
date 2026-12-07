#!/usr/bin/env python3
"""Themen-ETFs für den Themen-Satelliten im Anlagevorschlag.

Pflegt zwei Dateien:
  app/data/etf-universum.json  – die verwendbaren Themen-ETFs (id «th-<ticker>», baustein «thema»), damit Anlagevorschlag,
                                 Kurse, ETF-Details und «Mein Portfolio» sie wie alle anderen ETFs behandeln
  app/data/themen-etfs.json    – Zuordnung Megathema -> ETF, Passung, Hinweise und Kandidaten, die nicht verwendet werden

Quelle: justETF-Profilseite je ISIN (öffentlich: TER, Fondsgrösse, Replikation, Ertrag, Domizil, Index, SIX-Kotierung).
Es werden nur veröffentlichte Werte übernommen. Aufnahmekriterium (wie im ETF-Universum): an der SIX kotiert,
Fondsgrösse mindestens 200 Mio. CHF. Was darunter liegt oder nicht an der SIX gehandelt wird, steht als Kandidat
mit Grund in themen-etfs.json und wird nicht verwendet. Hat ein Thema keinen geeigneten ETF, steht «keiner».

Aufruf:  python3 updater/themen_etfs.py          # alle abrufen und beide Dateien schreiben (ca. 1 Min.)
Danach: python3 updater/etf_details.py <neue Ticker>   und   python3 updater/kurse.py
Quartalsweise genügt (TER, Grösse, Kotierung ändern sich langsam).
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.request

from lib import APP_DATA, load_json, now_iso, today, write_json

MIN_CHF_MIO = 200
PAUSE = 1.5
UA = {"User-Agent": "Mozilla/5.0", "Accept-Language": "en"}

# Megathema -> Auswahl. «isin»: wird von justETF geholt und ins Universum aufgenommen; «universum»: vorhandener ETF.
# passung: passend = bildet das Thema im Kern ab; teilweise = deckt nur einen Teil oder ist breiter; keiner = kein geeigneter ETF.
THEMEN = {
    "ki-halbleiter": {"isin": "IE00BMC38736", "passung": "passend", "hinweis": "Hält die grössten Halbleiterfirmen (Chips, Anlagen, Design). Software und Rechenzentrum-Zulieferer sind nur am Rand enthalten."},
    "quantencomputing": {"isin": "IE0007Y8Y157", "passung": "passend", "hinweis": "Junger, schwankungsreicher Fonds mit Unternehmen aus Quantencomputing und Zulieferern."},
    "robotik": {"isin": "IE00BYZK4552", "passung": "passend", "hinweis": "Automatisierung, Robotik und Industrie-KI weltweit; an der SIX in USD."},
    "cybersecurity": {"isin": "IE00BYPLS672", "passung": "passend", "hinweis": "Reiner Cybersecurity-Fonds, an der SIX in CHF."},
    "raumfahrt": {"isin": "IE000YU9K6K2", "passung": "passend", "hinweis": "Satelliten, Raketen und Raumfahrt-Infrastruktur; nur rund 25 Titel, daher konzentriert."},
    "gesundheit": {"universum": "hc-xtrackers", "passung": "teilweise", "hinweis": "Breiter Gesundheitssektor der Industrieländer, nicht nur die ausgewählten Gesundheitsthemen."},
    "alterung": {"isin": "IE00BYZK4669", "passung": "passend", "hinweis": "Pflege, Hörgeräte, Implantate und Vorsorge für eine alternde Gesellschaft; an der SIX in USD."},
    "amr": {"passung": "keiner", "hinweis": "Für Antibiotikaresistenz gibt es keinen eigenen UCITS-ETF. Breite Biotech- oder Healthcare-Innovation-ETFs enthalten das Thema nur am Rand und werden hier nicht als Ersatz verwendet."},
    "nahrung": {"passung": "keiner", "hinweis": "Kein geeigneter Fonds: Rize Sustainable Future of Food (ESSN) ist an der SIX kotiert, aber zu klein; der grössere iShares Agribusiness (ISAG) ist an der SIX nicht kotiert.",
                "kandidaten": [{"isin": "IE00BLRPQH31", "grund": "zu klein"}, {"isin": "IE00B6R52143", "grund": "nicht an der SIX kotiert"}, {"isin": "IE000GLK5WA7", "grund": "zu klein"}]},
    "wasser": {"isin": "IE00B1TXK627", "passung": "passend", "hinweis": "Wasserversorger, Aufbereitung und Infrastruktur; ausschüttend, an der SIX in USD."},
    "stromnetze": {"isin": "IE000J80JTL1", "passung": "passend", "hinweis": "Intelligente Stromnetze und Elektro-Infrastruktur.",
                   "kandidaten": [{"isin": "IE000YYVSM16", "grund": "zu klein"}, {"isin": "IE000O7Q2E56", "grund": "zu klein"}]},
    "energie": {"isin": "IE0005YK6564", "passung": "teilweise", "hinweis": "Deckt nur den Uran-Teil des Themas (Uran-Minen). Gasinfrastruktur und Kernkraftwerk-Zulieferer sind nicht enthalten."},
    "kupfer": {"isin": "IE0003Z9E2Y3", "passung": "passend", "hinweis": "Kupferminen weltweit (Aktien, kein physisches Kupfer); lässt sich von Rohstoffpreisen stark bewegen."},
    "infrastruktur": {"isin": "IE00BLCHJ534", "passung": "teilweise", "hinweis": "Nur USA: Baustoffe, Bau und Industrie rund um Infrastruktur. Europäische Titel des Themas fehlen."},
    "fintech": {"passung": "keiner", "hinweis": "Kein geeigneter Fonds: alle UCITS-Fintech-ETFs an der SIX sind mit unter 60 Mio. CHF zu klein.",
                "kandidaten": [{"isin": "IE00BYMS5W68", "grund": "zu klein"}, {"isin": "IE00BLCHJZ35", "grund": "zu klein"}, {"isin": "IE00BF92J153", "grund": "zu klein"}]},
    "schwellenlaender": {"universum": "em-ishares-imi", "passung": "teilweise", "kern": True, "hinweis": "Breiter Schwellenländer-ETF (Näherung): enthält Indien und die übrigen Schwellenländer, aber nicht gezielt Konsum und Digitalisierung. Er ist zugleich der Regionen-Kern für Schwellenländer.",
                         "kandidaten": [{"isin": "IE000N70F6V6", "grund": "zu klein"}, {"isin": "IE00BZCQB185", "grund": "nicht an der SIX kotiert"}]},
    "sicherheit": {"isin": "IE000YYE6WK5", "passung": "passend", "hinweis": "Rüstung, Verteidigungselektronik und Cybersecurity für Verteidigung; stark in US- und Europa-Titeln."},
    "qualitaet": {"universum": "qual-ishares", "passung": "passend", "hinweis": "Qualitätsfaktor-ETF (hohe Kapitalrendite, stabile Gewinne, wenig Schulden) auf den MSCI World."},
}


def get(isin: str) -> str:
    time.sleep(PAUSE)
    req = urllib.request.Request(f"https://www.justetf.com/en/etf-profile.html?isin={isin}", headers=UA)
    return urllib.request.urlopen(req, timeout=40).read().decode("utf8", "replace")


def txt(x: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip()


def row(s: str, tid: str) -> str | None:
    m = re.search(r'data-testid="%s">(.*?)</tr>' % tid, s, re.S)
    return txt(m.group(1)) if m else None


def lese(isin: str) -> dict:
    s = get(isin)
    t = re.search(r"<title>(.*?)</title>", s, re.S)
    name = txt(t.group(1)).split(" | ")[0] if t else isin
    ter = re.search(r"([0-9.]+)% p\.a\.", row(s, "etf-basics_row_ter") or "")
    gr = re.search(r"EUR ([0-9,.]+) m", row(s, "etf-basics_row_fund-size") or "")
    repl = (row(s, "etf-basics_row_replication") or "").replace("Replication", "").strip()
    six = []
    for m in re.finditer(r'data-testid="etf-trade-data-panel_row-xswx">(.*?)</tr>', s, re.S):
        z = txt(m.group(1)).split()  # SIX Swiss Exchange CCY TICKER ...
        if len(z) >= 5 and z[3] in ("CHF", "USD", "EUR") and z[4] not in ("-", ""):
            six.append({"ccy": z[3], "ticker": z[4]})
    return {
        "isin": isin, "name": name, "ter": float(ter.group(1)) if ter else None,
        "groesseEurMio": float(gr.group(1).replace(",", "")) if gr else None,
        "ertrag": "thesaurierend" if "Accumulating" in (row(s, "etf-basics_row_distribution-policy") or "") else "ausschüttend",
        "replikation": {"Physical ( Full replication )": "physisch (voll)", "Physical ( Optimized sampling )": "physisch (Stichprobe)"}.get(repl, repl or None),
        "domizil": {"Ireland": "Irland", "Luxembourg": "Luxemburg", "Switzerland": "Schweiz"}.get((row(s, "etf-basics_row_domicile-country") or "").replace("Fund domicile", "").strip(), None),
        "fondswhg": (row(s, "etf-basics_row_fund-currency") or "").replace("Fund currency", "").strip() or None,
        "waehrungsgesichert": (row(s, "etf-basics_row_currency-hedge") or "").strip().endswith("Yes"),
        "index": (row(s, "etf-basics_row_index-name") or "").replace("Index", "", 1).strip() or None,
        "anbieter": (row(s, "etf-basics_row_fund-provider") or "").replace("Fund Provider", "").strip() or None,
        "six": six,
    }


def main() -> None:
    uni = load_json(APP_DATA / "etf-universum.json")
    fx = uni["fx"]["eurChf"]
    behalten = [e for e in uni["etfs"] if e.get("baustein") != "thema"]
    nach_id = {e["id"]: e for e in behalten}
    neue, themen = [], {}
    for tid, c in THEMEN.items():
        eintrag = {"passung": c["passung"], "hinweis": c["hinweis"], "etf": None}
        if c.get("kern"):
            eintrag["kern"] = True
        if c.get("universum"):
            if c["universum"] not in nach_id:
                sys.exit(f"Universum-ETF {c['universum']} fehlt")
            eintrag["etf"] = c["universum"]
        elif c.get("isin"):
            d = lese(c["isin"])
            chf = round(d["groesseEurMio"] * fx) if d["groesseEurMio"] else None
            six = sorted(d["six"], key=lambda x: x["ccy"] != "CHF")
            if not six or chf is None or chf < MIN_CHF_MIO or d["ter"] is None:
                sys.exit(f"{tid}: {d['name']} erfüllt die Kriterien nicht (SIX {six}, CHF {chf} Mio.). Zuordnung prüfen.")
            e = {
                "id": "th-" + six[0]["ticker"].lower(), "baustein": "thema", "themaId": tid, "name": d["name"], "isin": d["isin"],
                "ticker": six[0]["ticker"], "sixCcy": six[0]["ccy"], "six": six, "ter": d["ter"], "groesseEurMio": d["groesseEurMio"],
                "ertrag": d["ertrag"], "replikation": d["replikation"], "domizil": d["domizil"], "fondswhg": d["fondswhg"],
                "waehrungsgesichert": d["waehrungsgesichert"], "index": d["index"], "anbieter": d["anbieter"], "hinweis": c["hinweis"],
                "groesseChfMio": chf,
                "groesseChfHinweis": f"Umgerechnet aus der justETF-Fondsgrösse in EUR mit dem EZB-Referenzkurs EUR/CHF {fx} ({uni['fx']['quelle']}).",
                "quelle": f"justETF, abgerufen {today()[8:10]}.{today()[5:7]}.{today()[:4]}", "saxo": "SIX-kotiert, wahrscheinlich", "verifiziert": True,
                "groesseUnter1Mrd": chf < 1000, "kriterienOk": True, "aktiv": True,
            }
            neue.append(e)
            eintrag["etf"] = e["id"]
        kand = []
        for k in c.get("kandidaten", []):
            d = lese(k["isin"])
            kand.append({"isin": d["isin"], "name": d["name"], "ticker": (d["six"][0]["ticker"] if d["six"] else None), "ter": d["ter"],
                         "groesseChfMio": round(d["groesseEurMio"] * fx) if d["groesseEurMio"] else None, "grund": k["grund"]})
        if kand:
            eintrag["kandidaten"] = kand
        themen[tid] = eintrag
        print(tid, "->", eintrag["etf"], eintrag["passung"])
    uni["etfs"] = behalten + neue
    (APP_DATA / "etf-universum.json").write_text(json.dumps(uni, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_json(APP_DATA / "themen-etfs.json", {
        "schema": 1, "stand": today(), "erstellt": now_iso(),
        "quelle": "justETF-Profilseiten (TER, Fondsgrösse, Kotierung), abgerufen am Erstellungsdatum; Fondsgrösse in CHF mit EZB-Referenzkurs umgerechnet",
        "kriterium": f"An der SIX kotiert und Fondsgrösse mindestens {MIN_CHF_MIO} Mio. CHF. Kleinere oder nicht an der SIX gehandelte Fonds stehen als Kandidaten und werden nicht verwendet.",
        "themen": themen,
    })
    print(len(neue), "neue Themen-ETFs")


if __name__ == "__main__":
    main()
