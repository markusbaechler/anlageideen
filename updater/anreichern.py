"""Wetten B und C mit geprüften Daten anreichern (ab 3.3). Ändert nie Einstieg, Ziel, Stopp, Ausstieg, Status oder Bilanz.

Pro laufender oder geplanter Wette (Einzeltitel):
  analysten     Konsens (Yahoo) und die letzten Änderungen mit Haus, Datum, Einstufung von/zu, Kursziel (Finviz für US-Titel,
                sonst Yahoo). Analysten-Signale aus Schlagzeilen werden gegen diese Daten geprüft: bestätigt → strukturierte
                Werte; nicht bestätigt → bleibt als «Schlagzeile, Ersatzquelle» markiert.
  Insider USA   direkt bei der SEC (EDGAR, Formular 4) geprüft: Person, Funktion, Stückzahl, Betrag, Link zur Meldung.
  SIX           Funktion der meldenden Person aus den Management-Transaktionen der SIX Exchange Regulation (Code 1/2),
                sonst «Funktion unbekannt».
  termin (B)    Firmentermine aus config/firmentermine.json, wenn sie in den Wettmonat fallen.
  Links         Quellenzeilen ohne Link erhalten den passenden Link (SEC, SIX, Yahoo, Finviz).
Danach werden die Begründungen aus den Fakten neu geschrieben (begruendung.anwenden).

Aufruf:  python3 updater/anreichern.py [--ohne-netz]
"""
from __future__ import annotations

import json
import sys
import time
import urllib.request
from datetime import date, timedelta
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import APP_DATA, CONFIG, UA, load_json, today, write_json  # noqa: E402
import analysten as AN  # noqa: E402
import begruendung as BG  # noqa: E402
import sec as SEC  # noqa: E402

SER_API = "https://www.ser-ag.com/sheldon/management_transactions/v1/overview.json?pageSize=200&pageNumber={}&sortAttribute=byDate"
SCHUETZ = ("einstieg", "ziel", "stopp", "zielPct", "stoppPct", "ausstieg", "status", "ergebnis", "trefferquote")
_ser_cache: list | None = None


def ser_liste(seiten: int = 6) -> list[dict]:
    global _ser_cache
    if _ser_cache is not None:
        return _ser_cache
    out = []
    for s in range(seiten):
        try:
            req = urllib.request.Request(SER_API.format(s), headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                items = json.loads(r.read()).get("itemList") or []
        except Exception as exc:
            print("  SIX-Meldungen nicht abrufbar:", exc)
            break
        if not items:
            break
        out.extend(items)
        time.sleep(0.4)
    _ser_cache = out
    return out


def six_funktion(isin: str | None, datum: str, netz: bool = True) -> tuple[str, bool]:
    """('1'|'2'|'unbekannt', nahestehende Person?) für den Kauf am datum."""
    if not isin or not netz:
        return "unbekannt", False
    dd = int(datum.replace("-", ""))
    for x in ser_liste():
        if x.get("ISIN") == isin and x.get("transactionDate") == dd and x.get("buySellIndicator") == "1":
            code = str(x.get("obligorFunctionCode") or "")
            return (code if code in ("1", "2") else "unbekannt"), bool((x.get("obligorRelatedPartyInd") or "").strip())
    return "unbekannt", False


def links_ergaenzen(w: dict, sec_url: str | None = None) -> int:
    sym = w["symbol"]
    n = 0
    for q in w.get("quellen") or []:
        if q.get("url"):
            continue
        qu, tx = (q.get("quelle") or ""), (q.get("text") or "")
        if "SEC" in qu:
            url = sec_url or BG.yahoo(sym, "insider-transactions/")
        elif "SIX" in qu:
            url = BG.SER_URL
        elif "Google News" in qu:
            med = next((m for m in w.get("quellen") or [] if m.get("typ") == "medien" and m.get("url")
                        and tx.split(" ")[0].lower() in (m.get("text") or "").lower()), None)
            url = med["url"] if med else (AN.finviz_url(sym) if AN.ist_us(sym) else BG.yahoo(sym, "analysis/"))
        elif tx.startswith("Monatskurse"):
            url = BG.yahoo(sym, "history/")
        elif "Analysten" in qu or "Berechnet" in qu:
            url = BG.yahoo(sym, "analysis/")
        else:
            url = BG.yahoo(sym)
        q["url"] = url
        n += 1
    return n


def anreichern_wette(w: dict, uni_titel: dict | None = None, termine: dict | None = None, netz: bool = True) -> dict:
    sym = w["symbol"]
    vorher = {k: json.dumps(w.get(k), sort_keys=True) for k in SCHUETZ}
    info = load_json(APP_DATA / "info" / f"{BG.safe(sym)}.json", {}) or {}
    fk = {f["typ"]: f for f in w.get("fakten") or []}
    sec_url = None
    if w.get("art") == "aktie":
        liste = (AN.finviz(sym) if netz else None)
        if liste:
            quelle, url = "Finviz", AN.finviz_url(sym)
        else:
            liste, quelle, url = AN.yahoo_ups(sym, info), "Yahoo Finance", BG.yahoo(sym, "analysis/")
        p = {"stand": today(), "quelle": quelle, "url": url, "konsens": info.get("konsens"), "mittel": info.get("mittel"), "anz": info.get("anz"),
                 "kz": info.get("kz"), "kzH": info.get("kzH"), "kzT": info.get("kzT"), "cur": info.get("cur"),
                 "quelleKonsens": "Yahoo Finance (financialData)", "urlKonsens": BG.yahoo(sym, "analysis/"),
                 "aenderungen": [{k: v for k, v in u.items() if k not in ("url", "quelle")} for u in liste[:5]]}
        w["analysten"] = p
        a = fk.get("analyst")
        if a and a.get("d"):
            ad = date.fromisoformat(a["d"])
            treffer = next((u for u in liste if AN.gleiches_haus(u.get("haus"), a.get("haus")) and u.get("akt") == a.get("akt")
                            and abs((date.fromisoformat(u["d"]) - ad).days) <= 21), None)
            if treffer:
                a.update({"d": treffer["d"], "von": treffer.get("von") or a.get("von"), "zu": treffer.get("zu") or a.get("zu"),
                          "kz": treffer.get("kz"), "kzCur": treffer.get("cur"), "quelle": treffer["quelle"], "url": treffer["url"],
                          "titel": f"Analysten-Änderungen {sym}", "ersatz": False})
                if a.get("kz") is None:
                    a.pop("kz", None)
                    a.pop("kzCur", None)
            else:
                a["ersatz"] = True
        ins = fk.get("insider")
        if ins and AN.ist_us(sym) and netz:
            frueh = min(k["d"] for k in ins["kaeufe"]) if ins.get("kaeufe") else w.get("erstellt")
            seit = (date.fromisoformat(frueh) - timedelta(days=3)).isoformat()
            sk = SEC.kaeufe(sym, seit)
            sec_url = SEC.browse_url(sym)
            if sk:
                ins["kaeufe"] = [{"wer": k["wer"], "funktion": k["funktion"], "wert": k["wert"], "stk": k["stk"], "d": k["d"], "url": k["url"]} for k in sk]
                ins.update({"quelle": SEC.QUELLE, "url": sk[0]["url"], "bestaetigt": True})
                sec_url = sk[0]["url"]
            else:
                ins["bestaetigt"] = False
        six = fk.get("six")
        if six:
            isin = (uni_titel or {}).get(sym, {}).get("isin")
            code, nah = six_funktion(isin, six["letzte"], netz)
            six["funktion"], six["nahestehend"] = code, nah
    if w["bereich"] == "B":
        w["fakten"] = [f for f in w.get("fakten") or [] if f["typ"] != "termin"]
        for t in (termine or {}).get(sym, []):
            if t.get("monat") == w["periode"]:
                w["fakten"].append({"typ": "termin", **t})
    links_ergaenzen(w, sec_url)
    BG.anwenden(w)
    nachher = {k: json.dumps(w.get(k), sort_keys=True) for k in SCHUETZ}
    assert vorher == nachher, f"{w['id']}: Wettdaten verändert"
    return w


def main() -> int:
    netz = "--ohne-netz" not in sys.argv
    datei = APP_DATA / "wetten.json"
    d = load_json(datei)
    uni = load_json(APP_DATA / "universum.json", {}) or {}
    titel = {t["s"]: t for t in uni.get("titel") or []}
    termine = (load_json(CONFIG / "firmentermine.json", {}) or {}).get("termine") or {}
    n = nl = 0
    for w in d["wetten"]:
        if w["bereich"] not in ("B", "C"):
            continue
        if w["status"] in ("offen", "geplant"):
            anreichern_wette(w, titel, termine, netz)
            n += 1
            print(w["id"], w["symbol"], "|", " ".join(w["begruendung"])[:260])
        else:
            nl += links_ergaenzen(w)  # abgeschlossene Wetten: nur Links ergänzen, Texte bleiben
    write_json(datei, d)
    print(f"{n} Wetten angereichert, {nl} Links in abgeschlossenen Wetten ergänzt.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
