"""Analysen, Kategorien und Gerüchte (wöchentlich).

Für jedes Thema mit status "vollstaendig" in config/themen.json:
  1. Fundamentaldaten und Analystenmeinungen aller Pool-Titel bei Yahoo Finance holen
  2. Kategorien regelbasiert bestimmen: Loosers (je 10), Leader, Rising Stars, CH-Aktien
  3. Für die 40 gewählten Titel: News (Yahoo Finance, Google News), Insider- und
     Grossanleger-Transaktionen (Yahoo), X-Posts (aus app/data/x-posts.json, siehe README)
  4. Scores, regelbasiertes Fazit und Themen-Einschätzung berechnen
  5. app/data/themen/<id>.json und app/data/themen.json schreiben
Anschliessend laufen die Kurse (updater/kurse.py).

Aufruf:  python3 updater/analysen.py [--thema gesundheit] [--push] [--ohne-cache]
"""
from __future__ import annotations

import copy
import html
import re
import statistics
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import (APP_DATA, CONFIG, ROOT, UA, Yahoo, load_json, now_iso, parse_closes, pct, raw,  # noqa: E402
                 ret_from, rnd, today, ts_date, write_json)

CACHE = ROOT / "updater" / "cache"
MODS = ("price,summaryDetail,defaultKeyStatistics,financialData,assetProfile,recommendationTrend,"
        "upgradeDowngradeHistory,insiderTransactions,institutionOwnership,netSharePurchaseActivity")
SRC = {
    "Y_QS": "Yahoo Finance quoteSummary (Kurs, Kennzahlen, financialData)",
    "Y_TS": "Yahoo Finance Fundamentals-Zeitreihe (Jahresumsatz)",
    "Y_AN": "Yahoo Finance Analysten (financialData, recommendationTrend, upgradeDowngradeHistory)",
    "Y_CH": "Yahoo Finance Kurshistorie",
    "Y_IN": "Yahoo Finance insiderTransactions und institutionOwnership (aus Pflichtmeldungen, v. a. SEC Form 4 / 13F)",
    "Y_NW": "Yahoo Finance News-Suche",
    "G_NW": "Google News RSS (deutschsprachig, Schweiz)",
    "X": "Posts auf X (Suche nach Cashtag/Firmenname)",
    "CALC": "Eigene Rechnung aus den genannten Daten",
}
# Nur echte Gerüchte/Spekulation: unbestätigte Berichte, «Kreise», Gespräche, Erwägungen. Gemeldete,
# abgeschlossene Übernahmen oder Fusionen sind keine Gerüchte.
# Sport-Spielberichte u. ä.: keine Unternehmensnachrichten (z. B. NHL «SEA»)
SPORT_RE = re.compile(r"(spielbericht|game recap|\bnhl\b|\bnba\b|\bnfl\b|\bmlb\b|match report|box score|\bf/ot\b|spieltag)", re.I)
GERUECHT_RE = re.compile(r"(gerücht|gerüchte|rumou?r|reportedly|sources say|people familiar|according to (people|sources)|"
                         r"in (early |advanced )?talks|held talks|explor(es|ing) (a )?(sale|options|bid|deal|merger)|"
                         r"weighs? (a )?(sale|bid|offer|deal|merger)|considering (a )?(sale|bid|offer|deal|merger|takeover)|"
                         r"takeover (interest|approach|speculation|target)|approach(ed)? .{0,30}(takeover|bid)|"
                         r"spekulation|spekuliert|insidern zufolge|kreisen zufolge|aus (informierten )?kreisen|"
                         r"erwägt (einen |den )?(verkauf|übernahme|fusion|abspaltung)|prüft (einen |den )?verkauf|"
                         r"in gesprächen|übernahmefantasie|übernahmespekulation|(?<![a-zäöü])bericht: )", re.I)


# ---------------------------------------------------------------- Abruf

def cached(key: str, fn, use_cache: bool):
    CACHE.mkdir(parents=True, exist_ok=True)
    p = CACHE / f"{today()}_{re.sub(r'[^A-Za-z0-9_.-]', '_', key)}.json"
    if use_cache and p.exists():
        return load_json(p)
    v = fn()
    if v is not None:
        write_json(p, v, compact=True)
    return v


def fx_table(y: Yahoo, curs: set[str]) -> dict[str, float]:
    fx = {"CHF": 1.0}
    for c in sorted(curs):
        if not c or c in fx:
            continue
        base = c.upper() if c not in ("GBp", "ILA", "ZAc") else {"GBp": "GBP", "ILA": "ILS", "ZAc": "ZAR"}[c]
        ch = y.chart(f"{base}CHF=X", "5d", "1d")
        s = parse_closes(ch)
        if s:
            rate = s[-1][1]
            if c in ("GBp", "ILA", "ZAc"):
                rate /= 100
            fx[c] = rate
    return fx


def fetch_raw(y: Yahoo, sym: str, use_cache: bool) -> dict | None:
    def f():
        qs = y.quote_summary(sym, MODS)
        if not qs:
            return None
        ts = y.timeseries(sym, "annualTotalRevenue")
        d1 = parse_closes(y.chart(sym, "1y", "1d"))
        w5 = parse_closes(y.chart(sym, "5y", "1wk"))
        return {"qs": qs, "ts": ts, "d1": d1, "w5": w5}
    return cached("raw_" + sym, f, use_cache)


def g_news(query: str, n: int = 5) -> list[dict]:
    url = ("https://news.google.com/rss/search?q=" + urllib.parse.quote(query + " when:45d") +
           "&hl=de&gl=CH&ceid=CH:de")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=20) as r:
            root = ET.fromstring(r.read())
    except Exception:
        return []
    out = []
    for it in root.iter("item"):
        title = it.findtext("title") or ""
        srcname = it.findtext("source") or ""
        if srcname and title.endswith(" - " + srcname):
            title = title[: -len(" - " + srcname)]
        try:
            d = parsedate_to_datetime(it.findtext("pubDate")).date().isoformat()
        except Exception:
            d = None
        out.append({"typ": "medien", "titel": html.unescape(title.strip()), "quelle": srcname or "Google News",
                    "datum": d, "url": it.findtext("link"), "src": "G_NW", "sprache": "de"})
        if len(out) >= n:
            break
    return out


# ---------------------------------------------------------------- Aufbereitung

KLEIN = {"AG", "SA", "SE", "AB", "NV", "LS", "HD", "GE", "ABB", "BKW", "VAT", "SFS", "SMC", "THK", "AES", "EMCOR", "MYR", "UBS", "CRISPR", "II", "AI"}


NAMEN = {"Merck & Co., Inc.": "Merck & Co.", "Eli Lilly and Company": "Eli Lilly", "Vertiv Holdings Co": "Vertiv",
         "Johnson & Johnson": "Johnson & Johnson", "Siemens Energy AG": "Siemens Energy"}


def anzeigename(name: str) -> str:
    if name in NAMEN:
        return NAMEN[name]
    n = re.sub(r"(?:,\s*|\s+)(Inc\.?|Corporation|Incorporated|Aktiengesellschaft|plc|PLC|S\.A\.|SA/NV|N\.V\.|S\.E\.|Ltd\.?|Limited|"
               r"Co\.,\s?Ltd\.?|Company,? Limited|Holding AG|Holdings AG|Holdings?,? Inc\.?|AG|SA|SE|A/S|ASA|AB \(publ\)|AB|"
               r"S\.p\.A\.|Corp\.?|Co\.)$", "", name.strip(), flags=re.I).strip(" ,")
    n = re.sub(r"(?:,\s*|\s+)(Inc\.?|Corp\.?|Co\.|Ltd\.?|AG|SA|Group AG)$", "", n, flags=re.I).strip(" ,") or name
    def fix(w):
        return w if (w in KLEIN or len(w) <= 3 or not w.isupper()) else w.capitalize()
    return " ".join(fix(w) for w in n.split())


def to_chf(v, cur, fx):
    if v is None or cur not in fx:
        return None
    return v * fx[cur]


def build_record(sym: str, r: dict, fx: dict, ist_ch: bool) -> dict:
    qs = r["qs"]
    p, s, k, f, a = (qs.get(x) or {} for x in ("price", "summaryDetail", "defaultKeyStatistics", "financialData", "assetProfile"))
    asof = today()
    cur = p.get("currency")
    fincur = f.get("financialCurrency") or cur
    price = raw(p, "regularMarketPrice")
    pdate = ts_date(raw(p, "regularMarketTime")) or asof
    mcap = raw(p, "marketCap")
    mcap_chf = to_chf(mcap, cur, fx)
    # Yahoo meldet den Börsenwert bei Kursen in Hundertstel-Einheiten (GBp, ILA, ZAc)
    # meist in der Hauptwährung (GBP, ILS, ZAR). Mit Aktienzahl × Kurs prüfen.
    if mcap_chf and cur in ("GBp", "ILA", "ZAc"):
        shares = raw(k, "sharesOutstanding") or raw(k, "impliedSharesOutstanding")
        if shares and price:
            q = mcap / (shares * price)
            if 0.003 < q < 0.03:
                mcap_chf *= 100
        elif cur == "GBp":
            mcap_chf *= 100
    debt, cash, ebitda = raw(f, "totalDebt"), raw(f, "totalCash"), raw(f, "ebitda")
    fcf = raw(f, "freeCashflow")
    nd_ebitda = None
    if debt is not None and cash is not None and ebitda and ebitda > 0:
        nd_ebitda = round((debt - cash) / ebitda, 2)
    fcf_yield = None
    if fcf is not None and mcap_chf:
        fcf_chf = to_chf(fcf, fincur, fx)
        if fcf_chf is not None:
            fcf_yield = round(fcf_chf / mcap_chf * 100, 1)
    # 3-Jahres-Umsatzwachstum aus Jahreswerten
    cagr = None
    rev = (r.get("ts") or {}).get("annualTotalRevenue") or []
    rev = [x for x in rev if x[1]]
    if len(rev) >= 4 and rev[-4][1] > 0 and rev[-1][1] > 0:
        cagr = round(((rev[-1][1] / rev[-4][1]) ** (1 / 3) - 1) * 100, 1)
        cagr_period = f"GJ {rev[-4][0][:4]}–{rev[-1][0][:4]}"
    else:
        cagr_period = None
    pe = raw(s, "trailingPE")
    fpe = raw(s, "forwardPE") or raw(k, "forwardPE")
    if isinstance(fpe, (int, float)) and (fpe <= 0 or fpe > 500):
        fpe_note = "nicht aussagekräftig"
    else:
        fpe_note = None
    ausreisser = {}

    def marge(key: str, out: str, grenze: float = 100.0):
        """Yahoo liefert für fehlende Margen oft 0 – das ist «keine Daten», nicht 0 %.
        Werte jenseits ±grenze % (z. B. operative Marge 9099.5 % bei winzigem Umsatz) sind Artefakte."""
        v = raw(f, key)
        if v is None or not isinstance(v, (int, float)) or v == 0:
            return None
        v = round(v * 100, 1)
        if abs(v) > grenze:
            ausreisser[out] = v
            return None
        return v
    if isinstance(pe, (int, float)) and (pe <= 0 or pe > 500):
        ausreisser["kgv"] = round(pe, 1)
        pe = None
    divy = raw(s, "dividendYield")
    if divy is not None and divy > 1:  # neuere Yahoo-Antworten liefern Prozent
        divy = divy / 100
    fund = {
        "kgv": rnd(pe, 1),
        "kgvForward": rnd(fpe, 1) if not fpe_note else None,
        "umsatzWachstum": pct(raw(f, "revenueGrowth")),
        "umsatzCagr3j": cagr, "umsatzCagrPeriode": cagr_period,
        "gewinnWachstum": pct(raw(f, "earningsGrowth")),
        "bruttomarge": marge("grossMargins", "bruttomarge"),
        "opMarge": marge("operatingMargins", "opMarge"),
        "nettomarge": marge("profitMargins", "nettomarge"),
        "roe": marge("returnOnEquity", "roe", 200.0),
        "nettoschuldenEbitda": nd_ebitda,
        "verschuldungsgrad": rnd(raw(f, "debtToEquity"), 0),
        "fcfRendite": fcf_yield,
        "divRendite": pct(divy, 2),
        "beta": rnd(raw(s, "beta") or raw(k, "beta"), 2),
        "evEbitda": rnd(raw(k, "enterpriseToEbitda"), 1),
        "kgvBuch": rnd(raw(k, "priceToBook"), 1),
        "src": "Y_QS", "datum": asof, "berichtswaehrung": fincur,
    }
    ug = fund["umsatzWachstum"]
    if ug is not None and ug > 500:
        ausreisser["umsatzWachstum"] = ug
        fund["umsatzWachstum"] = None
    if ausreisser:
        fund["ausreisser"] = ausreisser
        fund["ausreisserHinweis"] = ("Wert(e) ausserhalb des plausiblen Bereichs (Marge über ±100 %, ROE über ±200 %, "
                                     "KGV ≤ 0 oder über 500, Umsatzwachstum über 500 %) – meist sehr kleiner Umsatz oder "
                                     "Sondereffekt. Nicht im Score verwendet.")
    # Verlust trotz fehlender Nettomarge erkennen (für Score/Fazit): negatives Ergebnis je Aktie
    eps = raw(k, "trailingEps")
    fund["verlust"] = bool((isinstance(eps, (int, float)) and eps < 0) or (fund["nettomarge"] is not None and fund["nettomarge"] < 0)
                           or ausreisser.get("nettomarge", 0) < 0)
    # Analysten
    tmean = raw(f, "targetMeanPrice")
    n_an = raw(f, "numberOfAnalystOpinions")
    upside = None
    extrem = False
    if tmean and price and n_an and n_an >= MIN_ANALYSTEN:
        # Kursziel in Handelswährung (Yahoo). Die App rechnet das Potenzial live mit dem aktuellen Kurs neu.
        upside = round((tmean / price - 1) * 100, 1)
        hi, lo = raw(f, "targetHighPrice"), raw(f, "targetLowPrice")
        if abs(upside) > 400:
            upside = None
        extrem = bool(upside is not None and (abs(upside) >= POT_EXTREM or (hi and lo and lo > 0 and hi / lo >= 3)))
    trend = ((qs.get("recommendationTrend") or {}).get("trend") or [])
    dist = None
    for t in trend:
        if t.get("period") == "0m":
            dist = {kk: t.get(kk) for kk in ("strongBuy", "buy", "hold", "sell", "strongSell")}
            if not sum(v or 0 for v in dist.values()):
                dist = None
            break
    cut = (date.today() - timedelta(days=120)).isoformat()
    changes = []
    for h in ((qs.get("upgradeDowngradeHistory") or {}).get("history") or []):
        d = ts_date(h.get("epochGradeDate"))
        if not d or d < cut:
            continue
        changes.append({"datum": d, "haus": h.get("firm"), "aktion": h.get("action"),
                        "von": h.get("fromGrade") or None, "zu": h.get("toGrade") or None,
                        "kursziel": rnd(h.get("currentPriceTarget"), 2) or None,
                        "kurszielVorher": rnd(h.get("priorPriceTarget"), 2) or None})
        if len(changes) >= 8:
            break
    an = {
        "konsens": f.get("recommendationKey") if n_an else None,
        "mittel": rnd(raw(f, "recommendationMean"), 2) if n_an else None,
        "anzahl": n_an,
        "verteilung": dist,
        "kurszielMittel": rnd(tmean, 2) if n_an else None,
        "kurszielHoch": rnd(raw(f, "targetHighPrice"), 2) if n_an else None,
        "kurszielTief": rnd(raw(f, "targetLowPrice"), 2) if n_an else None,
        "potenzial": upside,
        "potenzialBasisKurs": rnd(price, 4) if upside is not None else None,
        "potenzialExtrem": extrem,
        "potenzialHinweis": (None if upside is not None else
                             ("weniger als 3 Analysten" if n_an and n_an < MIN_ANALYSTEN else ("kein Kursziel" if n_an else None))),
        "waehrung": cur,
        "aenderungen": changes,
        "src": "Y_AN", "datum": asof,
    }
    # Insider und Grossanleger
    ins = []
    cut_ins = (date.today() - timedelta(days=200)).isoformat()
    for t in ((qs.get("insiderTransactions") or {}).get("transactions") or []):
        d = ts_date(raw(t, "startDate"))
        if not d or d < cut_ins:
            continue
        txt = (t.get("transactionText") or "").strip()
        # Nur echte Käufe/Verkäufe am Markt (Form 4 «Purchase»/«Sale»); Zuteilungen, Schenkungen,
        # Optionsausübungen und Umwandlungen sind keine Meinungsäusserung des Insiders.
        m_art = re.match(r"^(Purchase|Sale)\b", txt, re.I)
        if not m_art:
            continue
        ins.append({"typ": "insider", "datum": d, "person": (t.get("filerName") or "").title(),
                    "rolle": t.get("filerRelation"), "text": txt,
                    "art": "kauf" if m_art.group(1).lower() == "purchase" else "verkauf",
                    "aktien": raw(t, "shares"), "wert": raw(t, "value"), "src": "Y_IN"})
    ins = ins[:6]
    gross = []
    for o in ((qs.get("institutionOwnership") or {}).get("ownershipList") or [])[:10]:
        ch = raw(o, "pctChange")
        rd = ts_date(raw(o, "reportDate"))
        if ch is None or abs(ch) < 0.05 or not rd or rd < cut_ins:
            continue
        gross.append({"typ": "grossanleger", "datum": ts_date(raw(o, "reportDate")), "person": o.get("organization"),
                      "anteil": pct(raw(o, "pctHeld"), 2), "veraenderung": pct(ch, 1), "src": "Y_IN"})
    nspa = qs.get("netSharePurchaseActivity") or {}
    netto = None
    if nspa and (raw(nspa, "buyInfoCount") or raw(nspa, "sellInfoCount")):
        netto = {"periode": nspa.get("period"), "kaeufe": raw(nspa, "buyInfoCount"), "verkaeufe": raw(nspa, "sellInfoCount"),
                 "nettoAktien": raw(nspa, "netInfoShares"), "src": "Y_IN", "datum": asof}
    d1 = [tuple(x) for x in r.get("d1") or []]
    w5 = [tuple(x) for x in r.get("w5") or []]
    kurs = {"preis": rnd(price, 4), "waehrung": cur, "datum": pdate,
            "r1m": ret_from(d1, 30, price), "r1j": ret_from(d1, 365, price) if d1 else ret_from(w5, 365, price),
            "r5j": ret_from(w5, 1825, price),
            "hoch52": rnd(raw(s, "fiftyTwoWeekHigh"), 2), "tief52": rnd(raw(s, "fiftyTwoWeekLow"), 2),
            "src": "Y_CH"}
    name = p.get("longName") or p.get("shortName") or sym
    short = p.get("shortName") or name
    if short.isupper() or len(short) > 28:
        short = name
    anzeige = anzeigename(name)
    summary = a.get("longBusinessSummary") or ""
    return {
        "symbol": sym, "name": name, "kurzname": short, "anzeigename": anzeige,
        "boerse": p.get("exchangeName"), "land": a.get("country"), "sektor": a.get("sector"), "branche": a.get("industry"),
        "website": a.get("website"), "beschreibungEn": summary[:420] + ("…" if len(summary) > 420 else ""),
        "ch": ist_ch, "boersenwertChfMrd": round(mcap_chf / 1e9, 2) if mcap_chf else None,
        "boersenwert": mcap, "kurs": kurs, "fundamental": fund, "analysten": an,
        "insider": ins, "grossanleger": gross, "insiderNetto": netto,
    }


# ---------------------------------------------------------------- Scores

def pctl(values: list[float], v: float, higher_better: bool = True) -> float:
    vs = sorted(values)
    if len(vs) < 3:
        return 50.0
    below = sum(1 for x in vs if x < v)
    eq = sum(1 for x in vs if x == v)
    p = (below + 0.5 * eq) / len(vs) * 100
    return p if higher_better else 100 - p


RISING_MAX_MRD = 50  # Börsenwert-Obergrenze für Rising Stars in Mrd. CHF
MIN_ANALYSTEN = 3  # Kursziel-Potenzial erst ab so vielen Analysten
POT_EXTREM = 50  # ab diesem Potenzial (±, in %) oder Kursziel-Spanne hoch/tief ≥ 3 als «extrem» markiert
MAX_THEMEN_BREIT = 2
LEADER_MIN_MRD = 5     # Mrd. CHF: reine/stark themenbezogene Titel ab dieser Grösse sind immer Leader
LEADER_RESERVE = 6  # ein nur «breit» zum Thema passender Titel erscheint in höchstens so vielen Themen
REINHEIT_RANG = {"rein": 0, "stark": 1, "breit": 2}
GEWICHTE = {"bewertung": 25, "qualitaet": 20, "wachstum": 15, "bilanz": 10, "momentum": 10, "analysten": 20}


def scores(recs: list[dict]) -> None:
    def fv(r):
        fd = r["fundamental"]
        pe = fd["kgvForward"] or fd["kgv"]
        return pe
    pes = [fv(r) for r in recs if fv(r)]
    qual = lambda r: (statistics.mean([x for x in (r["fundamental"]["opMarge"], r["fundamental"]["roe"]) if x is not None])
                      if any(x is not None for x in (r["fundamental"]["opMarge"], r["fundamental"]["roe"])) else None)
    quals = [qual(r) for r in recs if qual(r) is not None]
    grow = lambda r: r["fundamental"]["umsatzWachstum"] if r["fundamental"]["umsatzWachstum"] is not None else r["fundamental"]["umsatzCagr3j"]
    grows = [grow(r) for r in recs if grow(r) is not None]
    bil = lambda r: r["fundamental"]["nettoschuldenEbitda"]
    bils = [bil(r) for r in recs if bil(r) is not None]
    mom = lambda r: r["kurs"]["r1j"]
    moms = [mom(r) for r in recs if mom(r) is not None]
    def ana(r):
        a = r["analysten"]
        if a["potenzial"] is None or a["mittel"] is None or not a["anzahl"] or a["anzahl"] < 3:
            return None
        return a["potenzial"] - (a["mittel"] - 2.5) * 10
    anas = [ana(r) for r in recs if ana(r) is not None]
    for r in recs:
        sc = {}
        pe = fv(r)
        if pe:
            sc["bewertung"] = pctl(pes, pe, False)
        elif r["fundamental"].get("verlust"):
            sc["bewertung"] = 5.0  # Verlust: kein KGV
        if qual(r) is not None:
            sc["qualitaet"] = pctl(quals, qual(r))
        if grow(r) is not None:
            sc["wachstum"] = pctl(grows, grow(r))
        if bil(r) is not None:
            sc["bilanz"] = pctl(bils, bil(r), False)
        elif r["fundamental"]["nettoschuldenEbitda"] is None and r["fundamental"]["opMarge"] is not None and r["fundamental"]["opMarge"] < 0:
            sc["bilanz"] = 15.0
        if mom(r) is not None:
            sc["momentum"] = pctl(moms, mom(r))
        if ana(r) is not None:
            sc["analysten"] = pctl(anas, ana(r))
        sc = {k2: round(v, 0) for k2, v in sc.items()}
        if len(sc) >= 4:
            w = sum(GEWICHTE[k2] for k2 in sc)
            total = round(sum(sc[k2] * GEWICHTE[k2] for k2 in sc) / w)
        else:
            total = None
        r["scores"] = {"teil": sc, "total": total, "src": "CALC",
                       "basis": f"Perzentil (0–100) im Gesamtuniversum aller {len(recs)} Pool-Titel aller Themen – derselbe Score in jedem Thema; "
                                "Gewichte Bewertung 25, Qualität 20, Wachstum 15, Bilanz 10, Momentum 10, Analysten 20. "
                                "Ausreisser und fehlende Werte zählen nicht; unter 4 Bausteinen kein Score"}


# ---------------------------------------------------------------- Kategorien

def reinheit_von(th: dict, sym: str) -> str:
    """Thematische Reinheit laut config/themen.json: «rein» = Kerngeschäft im Thema, «stark» = bedeutender
    Themenanteil (diversifiziert), sonst «breit» = profitiert, aber Thema ist nur ein Teil des Geschäfts."""
    r = th.get("reinheit") or {}
    if r.get("alle"):
        return r["alle"]
    if sym in (r.get("rein") or []):
        return "rein"
    if sym in (r.get("stark") or []):
        return "stark"
    return "breit"


def classify(th: dict, recs: list[dict], recs_ch: list[dict], breit_zaehler: dict[str, int]) -> dict[str, list[dict]]:
    """Kategorien je Thema. Leader nach thematischer Reinheit, dann Börsenwert. Nur «breit» passende Titel
    erscheinen in höchstens MAX_THEMEN_BREIT Themen (Doppelungen reduzieren)."""
    rh = {r["symbol"]: reinheit_von(th, r["symbol"]) for r in recs + recs_ch}

    def frei(r):
        return rh[r["symbol"]] != "breit" or breit_zaehler.get(r["symbol"], 0) < MAX_THEMEN_BREIT

    ok = [r for r in recs if r["kurs"]["r1j"] is not None and r["boersenwertChfMrd"] and frei(r)]
    # Zuerst die grössten reinen bzw. stark themenbezogenen Titel als Leader reservieren (auch wenn sie
    # schwach gelaufen sind), damit ein Thema nicht nur von breiten Profiteuren angeführt wird.
    kern = sorted([r for r in ok if rh[r["symbol"]] != "breit" and r["boersenwertChfMrd"] >= LEADER_MIN_MRD],
                  key=lambda r: (REINHEIT_RANG[rh[r["symbol"]]], -r["boersenwertChfMrd"]))[:LEADER_RESERVE]
    used = {r["symbol"] for r in kern}
    losers = sorted([r for r in ok if r["symbol"] not in used], key=lambda r: r["kurs"]["r1j"])[:10]
    for r in losers:
        used.add(r["symbol"])
        f, a = r["fundamental"], r["analysten"]
        erholung = ((f["umsatzWachstum"] is not None and f["umsatzWachstum"] >= 0) and
                    (f["opMarge"] is not None and f["opMarge"] > 0) and
                    (a["potenzial"] is not None and a["potenzial"] >= 10) and
                    (a["mittel"] is not None and a["mittel"] <= 2.6))
        r["looserGruppe"] = "erholung" if erholung else "schwach"
    rest = [r for r in ok if r["symbol"] not in used]
    leaders = sorted(kern + sorted(rest, key=lambda r: (REINHEIT_RANG[rh[r["symbol"]]], -r["boersenwertChfMrd"]))[:10 - len(kern)],
                     key=lambda r: (REINHEIT_RANG[rh[r["symbol"]]], -r["boersenwertChfMrd"]))
    used |= {r["symbol"] for r in leaders}
    rest = [r for r in rest if r["symbol"] not in used and r["boersenwertChfMrd"] < RISING_MAX_MRD
            and r["fundamental"]["umsatzWachstum"] is not None and r["fundamental"]["umsatzWachstum"] > 0]
    nicht_breit = [r for r in rest if rh[r["symbol"]] != "breit"]
    if len(nicht_breit) >= 5:
        rest = nicht_breit
    rising = sorted(rest, key=lambda r: -((r["scores"]["teil"].get("wachstum") or 0) + (r["scores"]["teil"].get("momentum") or 0)))[:10]
    ch = sorted([r for r in recs_ch if r["boersenwertChfMrd"] and frei(r)],
                key=lambda r: (REINHEIT_RANG[rh[r["symbol"]]], -r["boersenwertChfMrd"]))[:10]
    out = {"leader": leaders, "rising": rising, "loosers": sorted(losers, key=lambda r: (r["looserGruppe"] != "schwach", r["kurs"]["r1j"])), "ch": ch}
    for k in out.values():
        for r in k:
            if rh[r["symbol"]] == "breit":
                breit_zaehler[r["symbol"]] = breit_zaehler.get(r["symbol"], 0) + 1
    return out, rh


# ---------------------------------------------------------------- Fazit

KONSENS_DE = {"strong_buy": "Stark kaufen", "buy": "Kaufen", "hold": "Halten", "underperform": "Untergewichten",
              "sell": "Verkaufen", "strong_sell": "Stark verkaufen", "none": None}


def f1(v, suf=" %"):
    return "keine Daten" if v is None else (f"{v:+.1f}{suf}".replace("+", "+") if suf == " %" else f"{v:.1f}{suf}")


def fazit(r: dict, kat: str, med: dict) -> dict:
    f, a, k, sc = r["fundamental"], r["analysten"], r["kurs"], r["scores"]
    staerken, schwaechen = [], []
    pe = f["kgvForward"] or f["kgv"]
    lbl = "Forward-KGV" if f["kgvForward"] else "KGV"
    if pe and med.get("pe"):
        if pe < med["pe"] * 0.8:
            staerken.append(f"Bewertung im Themenvergleich günstig ({lbl} {pe:.1f} vs. Median {med['pe']:.1f})")
        elif pe > med["pe"] * 1.3:
            schwaechen.append(f"Bewertung über dem Themenschnitt ({lbl} {pe:.1f} vs. Median {med['pe']:.1f})")
    elif not pe and f.get("verlust"):
        schwaechen.append(f"schreibt Verluste (Nettomarge {f['nettomarge']:.1f} %)" if f["nettomarge"] is not None else "schreibt Verluste")
    if f["umsatzWachstum"] is not None:
        if f["umsatzWachstum"] >= 150:
            staerken.append(f"Umsatz ggü. Vorjahresquartal ausserordentlich gestiegen ({f['umsatzWachstum']:+.0f} %, vermutlich Basis- oder Sondereffekt – Quartalsbericht prüfen)")
        elif f["umsatzWachstum"] >= 15:
            staerken.append(f"Umsatz wächst stark ({f['umsatzWachstum']:+.1f} % ggü. Vorjahresquartal)")
        elif f["umsatzWachstum"] < 0:
            schwaechen.append(f"Umsatz rückläufig ({f['umsatzWachstum']:+.1f} % ggü. Vorjahresquartal)")
    if f["opMarge"] is not None:
        if f["opMarge"] >= 25:
            staerken.append(f"hohe operative Marge ({f['opMarge']:.1f} %)")
        elif f["opMarge"] < 0:
            schwaechen.append(f"operativ defizitär (Marge {f['opMarge']:.1f} %)")
    if f["nettoschuldenEbitda"] is not None:
        if f["nettoschuldenEbitda"] > 3:
            schwaechen.append(f"hohe Verschuldung (Nettoschulden/EBITDA {f['nettoschuldenEbitda']:.1f})")
        elif f["nettoschuldenEbitda"] < 0:
            staerken.append("Nettoliquidität (mehr Cash als Finanzschulden)")
    if k["r1j"] is not None:
        if k["r1j"] <= -25:
            schwaechen.append(f"starker Kursrückgang ({k['r1j']:+.1f} % in 1 Jahr)")
        elif k["r1j"] >= 40:
            staerken.append(f"starkes Momentum ({k['r1j']:+.1f} % in 1 Jahr)")
    an_txt = None
    if a["anzahl"]:
        kd = KONSENS_DE.get(a["konsens"] or "none") or "kein Konsens"
        an_txt = f"Analysten-Konsens laut Yahoo: «{kd}» ({a['anzahl']} Meinungen"
        if a["potenzial"] is not None:
            an_txt += f", Kursziel-Mittel {a['potenzial']:+.1f} % zum Kurs vom {date.fromisoformat(a['datum']).strftime('%d.%m.%Y')}"
            if a.get("potenzialExtrem"):
                an_txt += ", Kursziele weit gestreut"
        an_txt += ")"
    total = sc.get("total")
    # Gesamtsignal: nur aus dem themenübergreifenden Score – derselbe Titel hat in jedem Thema dasselbe Signal.
    # Die Rolle im Thema (Leader, Rising Star, Kursverlierer, CH-Titel) ist davon getrennt.
    if total is None:
        signal = "Zu wenige Daten"
    elif total >= 60:
        signal = "Positiv"
    elif total >= 40:
        signal = "Neutral"
    else:
        signal = "Vorsicht"
    teile = []
    if staerken:
        teile.append("Stärken: " + "; ".join(staerken[:3]) + ".")
    if schwaechen:
        teile.append("Schwächen: " + "; ".join(schwaechen[:3]) + ".")
    if an_txt:
        teile.append(an_txt + ".")
    if kat == "loosers":
        if r.get("looserGruppe") == "erholung":
            teile.append("Rolle im Thema: Kursverlierer mit erfüllten Erholungskriterien (Umsatz nicht rückläufig, operativ profitabel, Analysten-Kursziel mindestens 10 % über dem Kurs bei positivem Konsens).")
        else:
            teile.append("Rolle im Thema: Kursverlierer mit schwachem Profil – die Erholungskriterien (Umsatz, Marge oder Analystensicht) sind nicht erfüllt.")
    return {"signal": signal, "score": total, "text": " ".join(teile) or "Keine ausreichenden Daten für ein Fazit.",
            "art": "Regelbasierte Datenauswertung, keine Empfehlung zum Kauf oder Verkauf", "datum": today()}


# ---------------------------------------------------------------- Gerüchte

def name_query(r: dict) -> str:
    n = r.get("anzeigename") or r["name"]
    n = re.sub(r"\b(Inc\.?|Corporation|Corp\.?|plc|PLC|AG|SA|S\.A\.|SE|N\.V\.|Ltd\.?|Limited|Holding[s]?|Co\.,?|Company|Group|"
               r"Kabushiki Kaisha|Incorporated|A/S|AB|ASA|Aktiengesellschaft|\(publ\)|S\.p\.A\.|Class [AB])\b", "", n)
    n = re.sub(r"[,]+", " ", n)
    return re.sub(r"\s+", " ", n).strip()


def geruechte(y: Yahoo, r: dict, xposts: dict, use_cache: bool) -> dict:
    sym = r["symbol"]
    base = sym.split(".")[0]
    q = name_query(r)
    raw_news = cached("news_" + sym, lambda: y.news(q, 15), use_cache) or []
    news = []
    seen = set()
    kern = [w for w in q.split(" ") if len(w) >= 3][:2] or [q]
    def passt(title: str) -> bool:
        tl = title.lower()
        if len(kern[0]) >= 5 or len(kern) == 1:
            return re.search(r"\b" + re.escape(kern[0].lower()) + r"\b", tl) is not None
        return " ".join(kern).lower() in tl
    for n in raw_news:
        rel = set(n.get("relatedTickers") or [])
        title = n.get("title") or ""
        if not (sym in rel or base in rel or passt(title)):
            continue
        key = title.lower()[:60]
        if key in seen:
            continue
        seen.add(key)
        news.append({"typ": "medien", "titel": html.unescape(title), "quelle": n.get("publisher"), "datum": ts_date(n.get("providerPublishTime")),
                     "url": n.get("link"), "src": "Y_NW", "sprache": "en"})
    gq = f"\"{q}\" Aktie" if r["ch"] else f"\"{q}\""
    for n in cached("gnews_" + sym, lambda: g_news(gq, 6), use_cache) or []:
        key = (n["titel"] or "").lower()[:60]
        if key in seen or not passt(n["titel"] or ""):
            continue
        seen.add(key)
        news.append(n)
    news = [n for n in news if not SPORT_RE.search(n.get("titel") or "")]
    # Gerüchte zuerst, dann nach Datum
    news.sort(key=lambda x: x.get("datum") or "", reverse=True)
    news.sort(key=lambda x: not bool(GERUECHT_RE.search(x.get("titel") or "")))
    news = news[:8]
    for n in news:
        n["geruecht"] = bool(GERUECHT_RE.search(n.get("titel") or ""))
    xs = xposts.get(sym) or []
    return {"medien": news, "x": xs[:5], "insider": r.pop("insider"), "grossanleger": r.pop("grossanleger"),
            "insiderNetto": r.pop("insiderNetto"), "stand": today()}


# ---------------------------------------------------------------- Thema

def med(vals):
    v = [x for x in vals if x is not None]
    return round(statistics.median(v), 1) if len(v) >= 3 else None


def einschaetzung(alle: list[dict]) -> dict:
    pes = [(r["fundamental"]["kgvForward"] or r["fundamental"]["kgv"]) for r in alle]
    m = {"kgvMedian": med(pes), "umsatzWachstumMedian": med([r["fundamental"]["umsatzWachstum"] for r in alle]),
         "opMargeMedian": med([r["fundamental"]["opMarge"] for r in alle]),
         "r1jMedian": med([r["kurs"]["r1j"] for r in alle]), "r1mMedian": med([r["kurs"]["r1m"] for r in alle]),
         "potenzialMedian": med([r["analysten"]["potenzial"] for r in alle]),
         "anteilKaufen": None, "anzahlTitel": len(alle)}
    kons = [r["analysten"]["konsens"] for r in alle if r["analysten"]["konsens"]]
    if kons:
        m["anteilKaufen"] = round(sum(1 for c in kons if c in ("buy", "strong_buy")) / len(kons) * 100)
    def stufe(v, grenzen, labels):
        if v is None:
            return None
        for g, l in zip(grenzen, labels):
            if v < g:
                return l
        return labels[-1]
    bew = stufe(m["kgvMedian"], [16, 22, 30], ["günstig", "fair", "erhöht", "teuer"])
    mom = stufe(m["r1jMedian"], [-10, 5, 25], ["schwach", "verhalten", "positiv", "stark"])
    ana = stufe(m["potenzialMedian"], [5, 12, 20], ["gering", "moderat", "solide", "hoch"])
    wac = stufe(m["umsatzWachstumMedian"], [0, 6, 12], ["rückläufig", "moderat", "solide", "hoch"])
    # Attraktivität 1–5: Mittel aus Wachstum, Analystenpotenzial, Bewertung (invers), Momentum
    pts = []
    if m["umsatzWachstumMedian"] is not None:
        pts.append(min(5, max(1, 1 + m["umsatzWachstumMedian"] / 4)))
    if m["potenzialMedian"] is not None:
        pts.append(min(5, max(1, 1 + m["potenzialMedian"] / 6)))
    if m["kgvMedian"] is not None:
        pts.append(min(5, max(1, 5 - (m["kgvMedian"] - 14) / 5)))
    if m["r1jMedian"] is not None:
        pts.append(min(5, max(1, 3 + m["r1jMedian"] / 20)))
    attr = round(statistics.mean(pts), 1) if pts else None
    return {"kennzahlen": m, "bewertungsniveau": bew, "momentum": mom, "analystenpotenzial": ana, "wachstum": wac,
            "attraktivitaet": attr, "src": "CALC", "datum": today(),
            "basis": "Mediane der 40 ausgewählten Titel (Yahoo Finance). Attraktivität 1–5 = Mittel aus Wachstum, Analystenpotenzial, Bewertung (invers) und Momentum; Modellzahl, keine Prognose."}


def lade_rohdaten(y: Yahoo, themen: list[dict], use_cache: bool) -> dict[str, dict]:
    """Rohdaten aller Pool-Titel aller Themen (jedes Symbol einmal)."""
    raws: dict[str, dict] = {}
    fehl: list[str] = []
    syms = list(dict.fromkeys(s for th in themen for s in th["pool"] + th["poolCH"]))
    for i, sym in enumerate(syms, 1):
        rr = None
        for versuch in range(3):
            try:
                rr = fetch_raw(y, sym, use_cache)
            except Exception as e:  # Netzwerk- oder Formatfehler: nochmals versuchen
                print("   Fehler", sym, e, flush=True)
                rr = None
            if rr:
                break
            time.sleep(3 * (versuch + 1))
            y.ensure_crumb(force=True)
        if rr:
            raws[sym] = rr
        else:
            fehl.append(sym)
        if i % 50 == 0:
            print(f"   {i}/{len(syms)} Titel geladen", flush=True)
    print(f"Rohdaten: {len(raws)} von {len(syms)} Titeln, ohne Daten: {', '.join(fehl) or '–'}", flush=True)
    if len(raws) < 0.6 * len(syms):
        raise SystemExit(f"Abbruch: nur {len(raws)} von {len(syms)} Titeln mit Daten – bestehende Dateien bleiben unverändert.")
    return raws


def run_thema(y: Yahoo, th: dict, recs_alle: dict[str, dict], fx_cache: dict, xposts: dict, use_cache: bool,
              breit_zaehler: dict[str, int], g_memo: dict[str, dict], schreiben: bool = True) -> dict:
    print(f"== Thema {th['id']}", flush=True)
    total = len(th["pool"]) + len(th["poolCH"])
    recs = [recs_alle[s] for s in th["pool"] if s in recs_alle]
    recs_ch = [recs_alle[s] for s in th["poolCH"] if s in recs_alle]
    if len(recs) + len(recs_ch) < 0.6 * total:
        raise RuntimeError(f"nur {len(recs) + len(recs_ch)} von {total} Titeln mit Daten für {th['id']}")
    kats, rh = classify(th, recs, recs_ch, breit_zaehler)
    alle = [r for k in ("leader", "rising", "loosers", "ch") for r in kats[k]]
    m = {"pe": med([(r["fundamental"]["kgvForward"] or r["fundamental"]["kgv"]) for r in recs + recs_ch])}
    titel = []
    for kat in ("leader", "rising", "loosers", "ch"):
        for rang, r0 in enumerate(kats[kat], 1):
            r = copy.deepcopy(r0)
            r["kategorie"] = kat
            r["rang"] = rang
            r["reinheit"] = rh[r["symbol"]]
            if kat != "loosers":
                r.pop("looserGruppe", None)
            r["fazit"] = fazit(r, kat, m)
            if r["symbol"] not in g_memo:
                g_memo[r["symbol"]] = geruechte(y, r, xposts, use_cache)
            for k2 in ("insider", "grossanleger", "insiderNetto"):
                r.pop(k2, None)
            r["geruechte"] = g_memo[r["symbol"]]
            titel.append(r)
    ein = einschaetzung(alle)
    out = {
        "schema": "anlageideen-thema", "id": th["id"], "name": th["name"], "stand": today(), "erstellt": now_iso(),
        "quellen": SRC, "fx": {k2: round(v, 6) for k2, v in fx_cache.items() if k2},
        "fxHinweis": "Umrechnung in CHF mit Yahoo-Devisenkursen (letzter Schlusskurs) für Börsenwert und FCF-Rendite.",
        "regeln": {
            "loosers": "Die 10 Titel des Pools (ohne CH-Liste und ohne die reservierten Leader) mit der schwächsten 1-Jahres-Kursentwicklung. «Erholungskriterien erfüllt», wenn Umsatz nicht rückläufig, operative Marge positiv, Analysten-Kursziel ≥ 10 % über dem Kurs und Konsens mindestens «Kaufen/Halten» (Mittel ≤ 2.6); sonst «Schwaches Profil». Das ist eine Einordnung, keine Handlungsanweisung.",
            "leader": f"Zuerst die bis zu {LEADER_RESERVE} grössten reinen bzw. stark themenbezogenen Titel ab {LEADER_MIN_MRD} Mrd. CHF Börsenwert (unabhängig vom Kursverlauf), dann bis 10 weitere nach Reinheit und Börsenwert; breite Profiteure zuletzt.",
            "rising": f"Unter den übrigen Titeln mit Börsenwert unter {RISING_MAX_MRD} Mrd. CHF und positivem Umsatzwachstum die 10 mit dem höchsten Mittel aus Wachstums- und Momentum-Perzentil (reine und starke Themenwerte bevorzugt).",
            "ch": "Die grössten an der SIX kotierten Schweizer Titel des Themas, zuerst nach thematischer Reinheit, dann nach Börsenwert (höchstens 10).",
            "pool": f"Pool: {len(th['pool'])} internationale und {len(th['poolCH'])} Schweizer Kandidaten (config/themen.json), davon mit Daten: {len(recs)} + {len(recs_ch)}. Titel, die nur breit zum Thema passen, erscheinen in höchstens {MAX_THEMEN_BREIT} Themen.",
            "signal": "Gesamtsignal (Positiv ≥ 60, Neutral 40–59, Vorsicht < 40) aus dem themenübergreifenden Score: gleich in allen Themen. Die Rolle im Thema (Kategorie) kann je Thema verschieden sein.",
            "reinheit": "Thematische Reinheit: «rein» = Kerngeschäft im Thema, «stark» = bedeutender Themenanteil, «breit» = profitiert, Thema ist nur ein Teil des Geschäfts (redaktionelle Einordnung in config/themen.json).",
        },
        "medianKgvPool": m["pe"],
        "einschaetzung": ein,
        "titel": titel,
    }
    if schreiben:
        write_json(APP_DATA / "themen" / f"{th['id']}.json", out)
    print(f"   geschrieben: {len(titel)} Titel", flush=True)
    return out


def write_index(cfg: dict, done: dict[str, dict]) -> None:
    idx = {"schema": "anlageideen-index", "stand": today(), "themen": []}
    old = {t["id"]: t for t in (load_json(APP_DATA / "themen.json", {}) or {}).get("themen", [])}
    for th in cfg["themen"]:
        e = {k: th.get(k) for k in ("id", "name", "quelle", "status", "icon", "farbe", "reihe", "kurz", "treiber", "risiken", "warumNeu", "etf") if th.get(k) is not None}
        d = done.get(th["id"])
        if d is None and th.get("status") == "vollstaendig":
            d = load_json(APP_DATA / "themen" / f"{th['id']}.json")
        if d:
            e["einschaetzung"] = d["einschaetzung"]
            e["stand"] = d["stand"]
            e["anzahl"] = len(d["titel"])
            e["top"] = [{"symbol": t["symbol"], "name": t["kurzname"], "kategorie": t["kategorie"]} for t in d["titel"] if t["rang"] <= 2]
        elif th["id"] in old and old[th["id"]].get("einschaetzung"):
            e["einschaetzung"] = old[th["id"]]["einschaetzung"]
        idx["themen"].append(e)
    write_json(APP_DATA / "themen.json", idx)


def main():
    args = sys.argv[1:]
    use_cache = "--ohne-cache" not in args
    only = args[args.index("--thema") + 1] if "--thema" in args else None
    cfg = load_json(CONFIG / "themen.json")
    xfile = load_json(APP_DATA / "x-posts.json", {}) or {}
    xposts = xfile.get("posts") or {}
    y = Yahoo(pause=0.2)
    themen = sorted([th for th in cfg["themen"] if th.get("status") == "vollstaendig"], key=lambda t: t.get("reihe", 999))
    # Alle Pools laden und gemeinsam bewerten: ein Titel hat in jedem Thema denselben Score und dasselbe Signal
    raws = lade_rohdaten(y, themen, use_cache)
    curs = set()
    for rr in raws.values():
        curs.add((rr["qs"].get("price") or {}).get("currency"))
        curs.add((rr["qs"].get("financialData") or {}).get("financialCurrency"))
    fx_cache: dict[str, float] = fx_table(y, {c for c in curs if c})
    ch_syms = {s for th in themen for s in th["poolCH"]}
    recs_alle = {}
    for sym, rr in raws.items():
        try:
            recs_alle[sym] = build_record(sym, rr, fx_cache, sym in ch_syms)
        except Exception as e:
            print("   Datensatz fehlerhaft:", sym, e, flush=True)
    scores(list(recs_alle.values()))
    done, fehler = {}, []
    breit_zaehler: dict[str, int] = {}
    g_memo: dict[str, dict] = {}
    for th in themen:
        try:
            done[th["id"]] = run_thema(y, th, recs_alle, fx_cache, xposts, use_cache, breit_zaehler, g_memo,
                                       schreiben=not only or th["id"] == only)
        except Exception as e:  # ein Thema scheitert: alte Datei bleibt, die übrigen laufen weiter
            fehler.append(th["id"])
            print(f"   FEHLER {th['id']}: {e} – bestehende Datei bleibt unverändert", flush=True)
    if only:
        done = {k: v for k, v in done.items() if k == only}
    write_index(cfg, done)
    if "--ohne-kurse" not in args:
        import kurse
        kurse.run(push=False)
    if "--push" in args and not fehler:
        from git_push import push_data
        push_data("Analysen " + today())
    if fehler:
        print("Themen mit Fehler:", ", ".join(fehler))
        sys.exit(2)


if __name__ == "__main__":
    main()
