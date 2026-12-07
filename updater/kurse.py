"""Kurse und Charts (täglich).

Liest alle Titel aus app/data/themen/*.json und alle ETFs aus app/data/etf-universum.json,
holt Schlusskurse bei Yahoo Finance und schreibt
  app/data/kurse.json           Kurs, Währung, Datum, 1T/1M/1J/5J-Rendite je Symbol
  app/data/charts/<SYM>.json    1 Jahr Tageskurse + 5 Jahre Wochenkurse je Symbol

Aufruf:  python3 updater/kurse.py [--push]
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, Yahoo, load_json, now_iso, parse_closes, raw, ret_from, today, write_json  # noqa: E402


def safe(sym: str) -> str:
    return sym.replace("^", "_").replace("=", "_").replace("/", "_")


def collect_symbols() -> dict[str, dict]:
    out: dict[str, dict] = {}
    for f in sorted((APP_DATA / "themen").glob("*.json")):
        d = load_json(f, {})
        for t in d.get("titel") or []:
            out[t["symbol"]] = {"art": "aktie"}
    uni = load_json(APP_DATA / "etf-universum.json", {})
    for e in uni.get("etfs") or []:
        if e.get("ticker"):
            out[e["ticker"] + ".SW"] = {"art": "etf"}
    # Titel der Wunschliste (Mein Portfolio, siehe updater/wunsch.py): täglich mitführen
    for sym in ((load_json(APP_DATA / "extra.json", {}) or {}).get("titel") or {}):
        out.setdefault(sym, {"art": "aktie"})
    return out


ETF_SUFFIXE = [".SW", ".L", ".DE", ".MI", ".AS"]  # SIX zuerst; Ausweichlinien nur, wenn die SIX-Reihe bei Yahoo unbrauchbar ist
WAEHRUNG_PRIO = {"CHF": 0, "USD": 1, "EUR": 2, "GBP": 3}


def entspitzen(serie, schwelle=0.15):
    """Entfernt einzelne Ausreisser-Balken (Yahoo-Datenfehler): ein Balken, der von beiden Nachbarn um mehr als
    15 % in entgegengesetzte Richtung abweicht, während die Nachbarn zueinander passen."""
    out = []
    n = len(serie)
    for i, (d, c) in enumerate(serie):
        if 0 < i < n - 1:
            a, b = serie[i - 1][1], serie[i + 1][1]
            if a > 0 and b > 0 and abs(c / a - 1) > schwelle and abs(c / b - 1) > schwelle and (c > a) == (c > b) and abs(b / a - 1) < schwelle:
                continue
        out.append((d, c))
    return out


def probleme(daily):
    """Prüft eine Tagesreihe auf Datenfehler: Niveausprung (>15 % an einem Tag), erstarrte Kurse, zu kurze Historie."""
    p = []
    if len(daily) < 200:
        p.append(f"nur {len(daily)} Tageskurse")
        return p
    spr = [d for (d0, c0), (d, c) in zip(daily, daily[1:]) if c0 > 0 and abs(c / c0 - 1) > 0.15]
    if spr:
        p.append("Niveausprung am " + ", ".join(spr[:3]))
    stale = sum(1 for (_, c0), (_, c) in zip(daily, daily[1:]) if c == c0) / max(1, len(daily) - 1)
    if stale > 0.5:
        p.append(f"{stale:.0%} der Tage unverändert")
    return p


def fetch_one(y: Yahoo, sym: str, ysym: str | None = None) -> tuple[dict | None, dict | None]:
    ysym = ysym or sym
    d1 = y.chart(ysym, "1y", "1d")
    w5 = y.chart(ysym, "5y", "1wk")
    daily = entspitzen(parse_closes(d1))
    weekly = entspitzen(parse_closes(w5))
    if not daily and not weekly:
        return None, None
    meta = (d1 or w5 or {}).get("meta") or {}
    cur = meta.get("currency")
    fak = 1.0
    if cur in ("GBp", "GBX"):  # Pence -> Pfund (exakte Umrechnung)
        fak, cur = 0.01, "GBP"
    daily = [(d, c * fak) for d, c in daily]
    weekly = [(d, c * fak) for d, c in weekly]
    price = meta.get("regularMarketPrice")
    price = price * fak if price is not None else None
    pdate = None
    if meta.get("regularMarketTime"):
        from lib import ts_date
        pdate = ts_date(meta["regularMarketTime"])
    # Yahoo liefert bei selten gehandelten Linien teils einen uralten «regularMarketPrice»: dann zählt der letzte Schlusskurs
    if daily and (price is None or not pdate or pdate < daily[-1][0]):
        price, pdate = daily[-1][1], daily[-1][0]
    prev = None
    if daily:
        prev = daily[-2][1] if (len(daily) >= 2 and daily[-1][0] == pdate) else daily[-1][1]
    k = {
        "p": round(price, 4) if price is not None else None,
        "cur": cur,
        "d": pdate,
        "r1t": round((price / prev - 1) * 100, 2) if price and prev else None,
        "r1m": ret_from(daily, 30, price),
        "r1j": ret_from(daily, 365, price) if daily else ret_from(weekly, 365, price),
        "r5j": ret_from(weekly, 365 * 5, price),
        "hi52": round(max(c for _, c in daily), 4) if daily else None,
        "lo52": round(min(c for _, c in daily), 4) if daily else None,
    }
    ch = {
        "symbol": sym,
        "cur": cur,
        "d1": [[d, round(c, 4)] for d, c in daily],
        "w5": [[d, round(c, 4)] for d, c in weekly],
    }
    if ysym != sym:
        k["yahoo"] = ysym
        ch["yahoo"] = ysym
    k["boerse"] = meta.get("exchangeName")
    return k, ch


def fetch_etf(y: Yahoo, sym: str) -> tuple[dict | None, dict | None, list[str]]:
    """SIX-Linie (.SW) bevorzugt. Ist deren Reihe bei Yahoo unbrauchbar (Niveausprung, erstarrt), nimmt die
    Funktion eine andere Handelslinie desselben ETFs (LSE, Xetra, Mailand, Amsterdam); Währung und Börse stehen dann im Datensatz."""
    ticker = sym[:-3]
    k, ch = fetch_one(y, sym)
    prob = probleme([(d, c) for d, c in ch["d1"]]) if ch else ["keine Daten"]
    if k and not prob:
        return k, ch, []
    best = None
    for suf in ETF_SUFFIXE[1:]:
        k2, ch2 = fetch_one(y, sym, ticker + suf)
        if not k2 or probleme([(d, c) for d, c in ch2["d1"]]):
            continue
        if k and k2["d"] and k["d"] and k2["d"] < k["d"]:
            continue
        rank = WAEHRUNG_PRIO.get(k2["cur"], 9)
        if best is None or rank < best[0]:
            best = (rank, k2, ch2)
    if best:
        return best[1], best[2], prob
    if k:
        k["qualitaet"] = "unsicher: " + "; ".join(prob)
    return k, ch, prob


def run(push: bool = False) -> dict:
    syms = collect_symbols()
    y = Yahoo(pause=0.15)
    old = load_json(APP_DATA / "kurse.json", {}) or {}
    kurse = {"asOf": now_iso(), "stand": today(),
             "quelle": "Yahoo Finance (inoffizielle Chart-API), Schlusskurse, teils verzögert",
             "werte": {}, "fehlend": []}
    for i, sym in enumerate(sorted(syms)):
        if syms[sym]["art"] == "etf":
            k, ch, prob = fetch_etf(y, sym)
            if k and k.get("yahoo"):
                print(f"  {sym}: SIX-Reihe unbrauchbar ({'; '.join(prob)}) -> {k['yahoo']} {k['boerse']} {k['cur']}", flush=True)
            elif k and k.get("qualitaet"):
                print(f"  {sym}: {k['qualitaet']}", flush=True)
        else:
            k, ch = fetch_one(y, sym)
        if not k:
            kurse["fehlend"].append(sym)
            prev = (old.get("werte") or {}).get(sym)
            if prev:
                prev = dict(prev)
                prev["veraltet"] = True
                kurse["werte"][sym] = prev
            continue
        k["art"] = syms[sym]["art"]
        kurse["werte"][sym] = k
        write_json(APP_DATA / "charts" / f"{safe(sym)}.json", ch, compact=True)
        if i % 20 == 0:
            print(f"  {i+1}/{len(syms)} {sym} {k['p']} {k['cur']}", flush=True)
    if len(kurse["fehlend"]) > 0.5 * max(1, len(syms)):
        raise SystemExit(f"Abbruch: {len(kurse['fehlend'])} von {len(syms)} Symbolen ohne Kurs – kurse.json bleibt unverändert.")
    write_json(APP_DATA / "kurse.json", kurse, compact=True)
    print(f"Kurse: {len(kurse['werte'])} Symbole, fehlend: {kurse['fehlend']}")
    try:  # schmaler Titelindex für Suche und Portfolio-Vergleich (ohne Netzwerk)
        import suchindex
        suchindex.run()
    except Exception as exc:  # der Index ist abgeleitet; ein Fehler darf die Kurse nicht verhindern
        print("Titelindex nicht aktualisiert:", exc)
    if push:
        from git_push import push_data
        push_data("Kurse " + today())
    return kurse


if __name__ == "__main__":
    run(push="--push" in sys.argv)
