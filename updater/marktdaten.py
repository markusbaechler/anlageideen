"""Marktdaten für das ganze Universum (wöchentlich, vor den Wetten).

Je Titel und ETF (app/data/universum.json, plus US-Proxys der Rotations-ETFs):
  * Monatskurse bis 20 Jahre (Yahoo, adjustiert inkl. Dividenden) -> Saisonstatistik je Kalendermonat
  * Tageskurse 1 Jahr -> «überverkauft» (RSI 14, Abstand zum 52-Wochen-Hoch), Chart
  * Titel zusätzlich: Kennzahlen, Analysten (Konsens, Kursziele, Hoch-/Herabstufungen), Termine (Zahlen, Ex-Dividende),
    Gewinnüberraschungen der letzten 4 Quartale, Insider-Transaktionen (Yahoo, für US-Titel aus SEC Form 4)
Fehlt ein Wert, bleibt er null. Nichts wird geschätzt.

Schreibt:
  app/data/saison-rotation.json   Saisonstatistik der Rotations-ETFs, ihrer US-Proxys und der Indizes (klein, für die App)
  updater/cache/v3/saison.json    volle Saisonstatistik je Symbol (lokal, für die Wetten; je Symbol auch in charts/<SYM>.json)
  app/data/kennzahlen.json        schmale Tabelle aller Titel (für Suche, Listen, Auswahl)
  app/data/info/<SYM>.json        Detaildaten je Titel (Analysten, Termine, Insider)
  app/data/charts/<SYM>.json      1 Jahr Wochenkurse + 10 Jahre Monatskurse (Fokus-Titel täglich mit Tageskursen, siehe kurse.py)

Aufruf:  python3 updater/marktdaten.py [--cache-tage 6] [--nur SYM,SYM] [--threads 6]
"""
from __future__ import annotations

import json
import math
import statistics
import sys
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import APP_DATA, CONFIG, ROOT, Yahoo, load_json, now_iso, today, ts_date, write_json  # noqa: E402

CACHE = HIER / "cache" / "v3"
MODS = ("price,summaryDetail,financialData,defaultKeyStatistics,recommendationTrend,upgradeDowngradeHistory,"
        "calendarEvents,earningsHistory,insiderTransactions")
_tl = threading.local()


def yh() -> Yahoo:
    if not hasattr(_tl, "y"):
        _tl.y = Yahoo(pause=0.1)
    return _tl.y


def safe(sym: str) -> str:
    return sym.replace("^", "_").replace("=", "_").replace("/", "_")


def arg(name: str, default=None):
    if name in sys.argv:
        i = sys.argv.index(name)
        return sys.argv[i + 1] if i + 1 < len(sys.argv) else default
    return default


CACHE_TAGE = int(arg("--cache-tage", "6"))


def cached(kind: str, sym: str, fn):
    d = CACHE / kind
    d.mkdir(parents=True, exist_ok=True)
    f = d / (safe(sym) + ".json")
    if f.exists() and (time.time() - f.stat().st_mtime) < CACHE_TAGE * 86400:
        try:
            return json.loads(f.read_text())
        except Exception:
            pass
    v = fn()
    if v is not None:
        f.write_text(json.dumps(v))
    return v


def raw(d, k):
    v = (d or {}).get(k)
    return v.get("raw") if isinstance(v, dict) else v


def series(chart, adj=True):
    if not chart:
        return []
    ts = chart.get("timestamp") or []
    ind = chart.get("indicators") or {}
    c = None
    if adj and ind.get("adjclose"):
        c = (ind["adjclose"][0] or {}).get("adjclose")
    if not c:
        c = ((ind.get("quote") or [{}])[0]).get("close") or []
    out = []
    for t, v in zip(ts, c):
        if v is None or v <= 0:
            continue
        d = ts_date(t)
        if out and out[-1][0] == d:
            out[-1] = (d, float(v))
        else:
            out.append((d, float(v)))
    return out


def monatsrenditen(m):
    """[(YYYY-MM, Rendite %)] aus Monatsschlusskursen; der laufende Monat fällt weg."""
    cur = date.today().strftime("%Y-%m")
    pts = [(d[:7], c) for d, c in m if d[:7] < cur]
    # Yahoo-Monatsbalken: Datum = Monatsanfang, Wert = Schlusskurs des Monats
    out = []
    for (m0, c0), (m1, c1) in zip(pts, pts[1:]):
        if c0 > 0:
            r = (c1 / c0 - 1) * 100
            if abs(r) < 80:  # offensichtliche Datenfehler (Splits ohne Anpassung) nicht mitzählen
                out.append((m1, r))
    return out


def saison(m):
    rets = monatsrenditen(m)
    if len(rets) < 24:
        return None
    rets = rets[-240:]  # höchstens 20 Jahre
    alle = [r for _, r in rets]
    mittel_alle = statistics.mean(alle)
    stats = []
    for mon in range(1, 13):
        rs = [r for mm, r in rets if int(mm[5:7]) == mon]
        if not rs:
            stats.append(None)
            continue
        pos = [r for r in rs if r > 0]
        neg = [r for r in rs if r <= 0]
        stats.append({
            "n": len(rs), "auf": len(pos), "mittel": round(statistics.mean(rs), 2),
            "median": round(statistics.median(rs), 2),
            "mPos": round(statistics.mean(pos), 2) if pos else None, "mNeg": round(statistics.mean(neg), 2) if neg else None,
            "vorsprung": round(statistics.mean(rs) - mittel_alle, 2),
            "jahre": [[mm[:4], round(r, 1)] for mm, r in rets if int(mm[5:7]) == mon][-20:],
        })
    return {"von": rets[0][0], "bis": rets[-1][0], "monate": len(rets), "m": stats,
            "volMonat": round(statistics.pstdev(alle), 2)}


def rsi(closes, n=14):
    if len(closes) < n + 1:
        return None
    gains, losses = [], []
    for a, b in zip(closes[-(n + 1):-1], closes[-n:]):
        d = b - a
        gains.append(max(d, 0))
        losses.append(max(-d, 0))
    ag, al = sum(gains) / n, sum(losses) / n
    if al == 0:
        return 100.0
    return round(100 - 100 / (1 + ag / al), 1)


def rsi_serie(closes, n=14):
    """Wilder-RSI über die ganze Reihe (für die Rückrechnung «überverkauft»)."""
    if len(closes) < n + 2:
        return []
    out = [None] * len(closes)
    g = l = 0.0
    for i in range(1, n + 1):
        d = closes[i] - closes[i - 1]
        g += max(d, 0)
        l += max(-d, 0)
    g, l = g / n, l / n
    out[n] = 100 - 100 / (1 + g / l) if l else 100
    for i in range(n + 1, len(closes)):
        d = closes[i] - closes[i - 1]
        g = (g * (n - 1) + max(d, 0)) / n
        l = (l * (n - 1) + max(-d, 0)) / n
        out[i] = 100 - 100 / (1 + g / l) if l else 100
    return out


def wochen(daily):
    out, last = [], None
    for d, c in daily:
        wk = date.fromisoformat(d).isocalendar()[:2]
        if out and last == wk:
            out[-1] = (d, c)
        else:
            out.append((d, c))
        last = wk
    return out


def r4(v):
    if v is None:
        return None
    if v == 0:
        return 0
    return float(f"{v:.5g}")


def info_aus(qs: dict) -> dict:
    fd = qs.get("financialData") or {}
    ks = qs.get("defaultKeyStatistics") or {}
    sd = qs.get("summaryDetail") or {}
    pr = qs.get("price") or {}
    ce = qs.get("calendarEvents") or {}
    rt = ((qs.get("recommendationTrend") or {}).get("trend") or [])
    rt0 = next((t for t in rt if t.get("period") == "0m"), None)
    ups = []
    grenze = time.time() - 400 * 86400
    for u in ((qs.get("upgradeDowngradeHistory") or {}).get("history") or []):
        if (u.get("epochGradeDate") or 0) < grenze:
            continue
        ups.append({"d": ts_date(u.get("epochGradeDate")), "haus": u.get("firm"), "akt": u.get("action"),
                    "von": u.get("fromGrade") or None, "zu": u.get("toGrade") or None,
                    "kz": u.get("currentPriceTarget") or None, "kzVor": u.get("priorPriceTarget") or None})
    ups = ups[:12]
    eh = []
    for e in ((qs.get("earningsHistory") or {}).get("history") or []):
        eh.append({"q": raw(e, "quarter") and ts_date(raw(e, "quarter")), "ist": raw(e, "epsActual"),
                   "schaetzung": raw(e, "epsEstimate"), "ueberr": raw(e, "surprisePercent")})
    ins = []
    for t in ((qs.get("insiderTransactions") or {}).get("transactions") or [])[:40]:
        txt = (t.get("transactionText") or "")
        art = "kauf" if txt.lower().startswith("purchase") else "verkauf" if txt.lower().startswith("sale") else None
        if not art:
            continue
        ins.append({"d": ts_date(raw(t, "startDate")), "wer": t.get("filerName"), "rolle": t.get("filerRelation"),
                    "art": art, "wert": raw(t, "value"), "stk": raw(t, "shares")})
    ed = [ts_date(raw({"x": x}, "x")) for x in ((ce.get("earnings") or {}).get("earningsDate") or [])]
    return {
        "name": pr.get("longName") or pr.get("shortName"), "cur": pr.get("currency"), "mcap": raw(pr, "marketCap"),
        "kgv": raw(sd, "trailingPE"), "kgvF": raw(sd, "forwardPE") or raw(ks, "forwardPE"), "kbv": raw(ks, "priceToBook"),
        "div": raw(sd, "dividendYield"), "beta": raw(sd, "beta") or raw(ks, "beta"),
        "umsW": raw(fd, "revenueGrowth"), "gewW": raw(fd, "earningsGrowth"), "brutto": raw(fd, "grossMargins"),
        "opM": raw(fd, "operatingMargins"), "netM": raw(fd, "profitMargins"), "roe": raw(fd, "returnOnEquity"),
        "de": raw(fd, "debtToEquity"), "fcf": raw(fd, "freeCashflow"), "ebitda": raw(fd, "ebitda"),
        "cash": raw(fd, "totalCash"), "schuld": raw(fd, "totalDebt"),
        "konsens": fd.get("recommendationKey"), "mittel": raw(fd, "recommendationMean"),
        "anz": raw(fd, "numberOfAnalystOpinions"), "kz": raw(fd, "targetMeanPrice"), "kzH": raw(fd, "targetHighPrice"),
        "kzT": raw(fd, "targetLowPrice"), "kurs": raw(fd, "currentPrice") or raw(pr, "regularMarketPrice"),
        "fcur": fd.get("financialCurrency"),
        "vert": ({k: rt0.get(k) for k in ("strongBuy", "buy", "hold", "sell", "strongSell")} if rt0 else None),
        "ups": ups, "zahlen": [d for d in ed if d], "exDiv": ts_date(raw(ce, "exDividendDate")) if raw(ce, "exDividendDate") else None,
        "divDatum": ts_date(raw(ce, "dividendDate")) if raw(ce, "dividendDate") else None,
        "eps": eh, "insider": ins[:8],
    }


def lade(sym: str, ist_titel: bool):
    y = yh()
    m = cached("m20", sym, lambda: y.chart(sym, "20y", "1mo"))
    d = cached("d1", sym, lambda: y.chart(sym, "1y", "1d"))
    qs = None
    if ist_titel:
        qs = cached("qs", sym, lambda: y.quote_summary(sym, MODS))
    return sym, m, d, qs


def run():
    uni = load_json(APP_DATA / "universum.json")
    titel = {t["s"]: t for t in uni["titel"]}
    etfs = {e["s"]: e for e in uni["etfs"]}
    proxys = {e["proxy"] for e in uni["etfs"] if e.get("proxy")} | {"ACWI", "SPY", "EWL", "EEM", "^GSPC", "^SSMI", "IWM", "QQQ"}
    syms = list(titel) + list(etfs) + sorted(p for p in proxys if p not in titel and p not in etfs)
    # 3.3: auch Themen-ETF-Linien (Bereich D), die nicht im Universum stehen, erhalten eine Kurshistorie
    te = load_json(APP_DATA / "themen-etfs.json", {}) or {}
    bekannt = set(syms)
    for t in (te.get("themen") or {}).values():
        for e in t.get("etfs") or []:
            for l in e.get("linien") or []:
                if l.get("s") and l["s"] not in bekannt:
                    syms.append(l["s"]); bekannt.add(l["s"])
    nur = arg("--nur")
    if nur:
        syms = [s for s in syms if s in nur.split(",")]
    threads = int(arg("--threads", "6"))
    saisonD, kenn, fehlt = {}, {}, []
    t0 = time.time()
    with ThreadPoolExecutor(threads) as ex:
        futs = [ex.submit(lade, s, s in titel) for s in syms]
        for i, f in enumerate(as_completed(futs)):
            try:
                sym, m, d, qs = f.result()
            except Exception as exc:  # einzelner Titel darf den Lauf nicht stoppen
                print("Fehler:", exc, flush=True)
                continue
            ms = series(m)
            ds = series(d, adj=False)
            if not ms and not ds:
                fehlt.append(sym)
                # 3.3: leere, gekennzeichnete Datei statt 404 – die App zeigt «keine Kursdaten» mit Grund
                f0 = APP_DATA / "charts" / f"{safe(sym)}.json"
                if not f0.exists():
                    write_json(f0, {"symbol": sym, "w1": [], "m10": [], "hinweis": "Yahoo Finance liefert für diese Handelslinie keine Kurshistorie (Stand " + today() + ")."}, compact=True)
                continue
            s = saison(ms)
            if s:
                saisonD[sym] = s
            meta = ((d or m or {}).get("meta") or {})
            cur = meta.get("currency")
            closes = [c for _, c in ds]
            rs = rsi(closes)
            hi = max(closes) if closes else None
            p = closes[-1] if closes else None
            k = {"p": r4(p), "d": ds[-1][0] if ds else None, "cur": cur, "rsi": rs,
                 "dd": round((p / hi - 1) * 100, 1) if p and hi else None,
                 "r1m": round((p / closes[-22] - 1) * 100, 1) if len(closes) > 22 else None,
                 "r1j": round((p / closes[0] - 1) * 100, 1) if len(closes) > 200 else None,
                 "r5t": round((p / closes[-6] - 1) * 100, 1) if len(closes) > 6 else None}
            if s:
                k["sj"] = round(s["monate"] / 12)
            # Rückrechnung «überverkauft» (RSI < 30) -> Rendite nach 10 Handelstagen, nur abgeschlossene Fälle
            rser = rsi_serie(closes)
            ev = []
            for j in range(15, len(closes) - 10):
                if rser[j] is not None and rser[j] < 30 and (rser[j - 1] is None or rser[j - 1] >= 30):
                    ev.append(round((closes[j + 10] / closes[j] - 1) * 100, 2))
            if ev:
                k["osEv"] = ev
            if qs:
                inf = info_aus(qs)
                inf["symbol"] = sym
                write_json(APP_DATA / "info" / f"{safe(sym)}.json", inf, compact=True)
                for kk in ("mcap", "kgv", "kgvF", "div", "umsW", "opM", "roe", "de", "mittel", "anz", "kz", "konsens"):
                    k[kk] = inf.get(kk)
                if inf.get("zahlen"):
                    k["zahlen"] = inf["zahlen"][0]
                if inf.get("exDiv"):
                    k["exDiv"] = inf["exDiv"]
                # Hoch-/Herabstufungen: Ereignisse mit Kursreaktion nach 10 Handelstagen (Rückrechnung, 1 Jahr)
                idx = {dd: n for n, (dd, _) in enumerate(ds)}
                ue = []
                for u in inf["ups"]:
                    if u["akt"] in ("up", "down") and u["d"]:
                        n0 = next((idx[x] for x in sorted(idx) if x >= u["d"]), None)
                        if n0 is not None and n0 + 10 < len(ds):
                            ue.append([u["akt"], round((ds[n0 + 10][1] / ds[n0][1] - 1) * 100, 2)])
                if ue:
                    k["upEv"] = ue
                ie = []
                for t in inf["insider"]:
                    if t["art"] == "kauf" and t["d"]:
                        n0 = next((idx[x] for x in sorted(idx) if x >= t["d"]), None)
                        if n0 is not None and n0 + 10 < len(ds):
                            ie.append(round((ds[n0 + 10][1] / ds[n0][1] - 1) * 100, 2))
                if ie:
                    k["insEv"] = ie
            kenn[sym] = k
            ch = {"symbol": sym, "cur": cur, "w1": [[dd, r4(c)] for dd, c in wochen(ds)],
                  "m10": [[dd[:7], r4(c)] for dd, c in series(m, adj=False)[-121:]]}
            if s:
                ch["saison"] = {"von": s["von"], "bis": s["bis"], "m": [[v["n"], v["auf"], v["mittel"], v["median"]] if v else None for v in s["m"]]}
            old = load_json(APP_DATA / "charts" / f"{safe(sym)}.json", None)
            if old and old.get("d1"):
                ch["d1"] = old["d1"]  # Tageskurse der Fokus-Titel pflegt kurse.py
            write_json(APP_DATA / "charts" / f"{safe(sym)}.json", ch, compact=True)
            if i % 100 == 0:
                print(f"  {i + 1}/{len(syms)} {sym} nach {round(time.time() - t0)} s", flush=True)
    if len(kenn) < 0.7 * len(syms):
        raise SystemExit(f"Abbruch: nur {len(kenn)} von {len(syms)} Symbolen mit Daten – Dateien bleiben unverändert.")
    if nur:
        alt = load_json(CACHE / "saison.json", {}) or {}
        alt.get("werte", {}).update(saisonD)
        saisonD = alt.get("werte", saisonD)
        altk = load_json(CACHE / "kennzahlen-voll.json", {}) or {}
        altk.get("werte", {}).update(kenn)
        kenn = altk.get("werte", kenn)
    quelle_s = "Yahoo Finance, Monatsschlusskurse (adjustiert inkl. Dividenden), bis 20 Jahre; laufender Monat nicht enthalten"
    # volle Saisonstatistik und Ereignis-Rückrechnungen nur lokal (für die Wetten); je Symbol steckt sie in charts/<SYM>.json
    write_json(CACHE / "saison.json", {"stand": today(), "quelle": quelle_s, "werte": saisonD}, compact=True)
    write_json(CACHE / "kennzahlen-voll.json", {"stand": today(), "werte": kenn, "fehlend": fehlt}, compact=True)
    rot = load_json(CONFIG / "rotation.json", {}) or {}
    kurz_syms = {e["yahoo"] for e in rot.get("etfs") or []} | {e["proxy"] for e in rot.get("etfs") or []} | {"^GSPC", "^SSMI", "ACWI", "EEM", "IWM", "SPY", "EWL"}
    kurz = {}
    for sy in kurz_syms:
        if sy in saisonD:
            x = saisonD[sy]
            kurz[sy] = {"von": x["von"], "bis": x["bis"], "m": [[v["n"], v["auf"], v["mittel"], v["median"]] if v else None for v in x["m"]]}
    write_json(APP_DATA / "saison-rotation.json", {"schema": "anlageideen-saison-rotation-1", "stand": today(), "quelle": quelle_s,
                                                   "felder": ["Jahre", "davon im Plus", "Mittel %", "Median %"], "werte": kurz}, compact=True)
    schmal = {}
    for sy, k in kenn.items():
        schmal[sy] = {kk: (r4(vv) if isinstance(vv, float) else vv) for kk, vv in k.items() if kk not in ("osEv", "upEv", "insEv")}
    write_json(APP_DATA / "kennzahlen.json", {"schema": "anlageideen-kennzahlen-1", "stand": today(), "erstellt": now_iso(),
                                              "quelle": "Yahoo Finance (Kurse, quoteSummary)", "werte": schmal, "fehlend": fehlt},
               compact=True)
    print(f"Marktdaten: {len(kenn)} Symbole, Saison {len(saisonD)}, fehlend {len(fehlt)}, {round(time.time() - t0)} s")


if __name__ == "__main__":
    run()
