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
    return out


def fetch_one(y: Yahoo, sym: str) -> tuple[dict | None, dict | None]:
    d1 = y.chart(sym, "1y", "1d")
    w5 = y.chart(sym, "5y", "1wk")
    daily = parse_closes(d1)
    weekly = parse_closes(w5)
    if not daily and not weekly:
        return None, None
    meta = (d1 or w5 or {}).get("meta") or {}
    price = meta.get("regularMarketPrice")
    pdate = None
    if meta.get("regularMarketTime"):
        from lib import ts_date
        pdate = ts_date(meta["regularMarketTime"])
    if price is None and daily:
        price = daily[-1][1]
        pdate = daily[-1][0]
    prev = daily[-2][1] if len(daily) >= 2 else None
    if daily and pdate and daily[-1][0] == pdate and len(daily) >= 2:
        prev = daily[-2][1]
    k = {
        "p": round(price, 4) if price is not None else None,
        "cur": meta.get("currency"),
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
        "cur": meta.get("currency"),
        "d1": [[d, round(c, 4)] for d, c in daily],
        "w5": [[d, round(c, 4)] for d, c in weekly],
    }
    return k, ch


def run(push: bool = False) -> dict:
    syms = collect_symbols()
    y = Yahoo(pause=0.15)
    old = load_json(APP_DATA / "kurse.json", {}) or {}
    kurse = {"asOf": now_iso(), "stand": today(),
             "quelle": "Yahoo Finance (inoffizielle Chart-API), Schlusskurse, teils verzögert",
             "werte": {}, "fehlend": []}
    for i, sym in enumerate(sorted(syms)):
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
    if push:
        from git_push import push_data
        push_data("Kurse " + today())
    return kurse


if __name__ == "__main__":
    run(push="--push" in sys.argv)
