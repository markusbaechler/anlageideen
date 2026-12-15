"""Kurse (täglich, GitHub Action Mo–Fr nach US-Börsenschluss) und Auswertung der Wetten.

1. Schlusskurse für das ganze Universum (Titel und ETFs aus app/data/universum.json, dazu alle SIX-Handelslinien der
   Themen-ETFs aus app/data/themen-etfs.json für Bereich D) über die Yahoo-Spark-Schnittstelle
   (20 Symbole je Abruf) -> app/data/kurse.json
2. Tageskurse 1 Jahr für die Fokus-Titel (ETFs, offene und geplante Wetten, Favoriten in Bereich A, Titel der Megathemen,
   Wunschliste) -> app/data/charts/<SYM>.json (Feld d1; Wochen-/Monatskurse und Saison bleiben aus marktdaten.py erhalten)
3. Wetten auswerten (Einstieg setzen, Ziel/Stopp/Ausstieg prüfen, Bilanz) -> app/data/wetten.json

Preise in Handelswährung wie bei Yahoo (z. B. GBp = Pence). Fehlt ein Kurs, bleibt der letzte mit Kennzeichen «veraltet».
Aufruf:  python3 updater/kurse.py [--push] [--ohne-fokus]
"""
from __future__ import annotations

import sys
from datetime import date, timedelta
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, Yahoo, load_json, now_iso, today, ts_date, write_json  # noqa: E402


def safe(sym: str) -> str:
    return sym.replace("^", "_").replace("=", "_").replace("/", "_")


def entspitzen(serie, schwelle=0.25):
    """Entfernt einzelne Ausreisser-Balken (Yahoo-Datenfehler), wenn beide Nachbarn zueinander passen."""
    out = []
    n = len(serie)
    for i, (d, c) in enumerate(serie):
        if 0 < i < n - 1:
            a, b = serie[i - 1][1], serie[i + 1][1]
            if a > 0 and b > 0 and abs(c / a - 1) > schwelle and abs(c / b - 1) > schwelle and (c > a) == (c > b) and abs(b / a - 1) < schwelle:
                continue
        out.append((d, c))
    return out


def closes(chart):
    if not chart:
        return []
    ts = chart.get("timestamp") or []
    q = (((chart.get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []
    out = []
    for t, c in zip(ts, q):
        if c is None:
            continue
        d = ts_date(t)
        if out and out[-1][0] == d:
            out[-1] = (d, float(c))
        else:
            out.append((d, float(c)))
    return out


def r4(v):
    return None if v is None else float(f"{v:.5g}")


def themen_etf_symbole() -> list[str]:
    """Alle SIX-Handelslinien der Themen-ETFs (Bereich D), z. B. SMHV.SW."""
    te = load_json(APP_DATA / "themen-etfs.json", {}) or {}
    out = []
    for x in (te.get("themen") or {}).values():
        for e in x.get("etfs") or []:
            out += [l["s"] for l in e.get("linien") or [] if l.get("s")]
    return list(dict.fromkeys(out))


def fokus_symbole(uni) -> set[str]:
    s = {e["s"] for e in uni.get("etfs") or []} | set(themen_etf_symbole())
    w = load_json(APP_DATA / "wetten.json", {}) or {}
    for x in w.get("wetten") or []:
        if x.get("status") in ("geplant", "offen") or (x.get("ergebnis") or {}).get("datum", "") >= today()[:8]:
            s.add(x["symbol"])
    st = load_json(APP_DATA / "strategie.json", {}) or {}
    for g in (st.get("favoriten") or {}).values():
        s |= {t["s"] for t in g.get("titel") or []}
    for f in sorted((APP_DATA / "themen").glob("*.json")):
        d = load_json(f, {}) or {}
        s |= {t["symbol"] for t in d.get("titel") or []}
    s |= set(((load_json(APP_DATA / "extra.json", {}) or {}).get("titel") or {}).keys())
    return s


def spark_alle(y: Yahoo, syms: list[str]) -> dict[str, dict]:
    out = {}
    for i in range(0, len(syms), 20):
        chunk = syms[i:i + 20]
        url = ("https://query1.finance.yahoo.com/v7/finance/spark?symbols=" + urllib.parse.quote(",".join(chunk)) + "&range=5d&interval=1d")
        j = y.json(url) or {}
        for r in ((j.get("spark") or {}).get("result") or []):
            resp = (r.get("response") or [{}])[0]
            meta = resp.get("meta") or {}
            cl = closes(resp)
            if not cl:
                continue
            p, d = cl[-1][1], cl[-1][0]
            out[r["symbol"]] = {"p": r4(p), "d": d, "cur": meta.get("currency"),
                                "r1t": round((p / cl[-2][1] - 1) * 100, 2) if len(cl) >= 2 and cl[-2][1] else None}
        if i % 400 == 0:
            print(f"  Spark {i + len(chunk)}/{len(syms)}", flush=True)
    return out


def run(push=False, fokus=True):
    uni = load_json(APP_DATA / "universum.json")
    syms = list(dict.fromkeys([t["s"] for t in uni["titel"]] + [e["s"] for e in uni["etfs"]] + themen_etf_symbole()))
    y = Yahoo(pause=0.12)
    alt = (load_json(APP_DATA / "kurse.json", {}) or {}).get("werte") or {}
    try:
        werte = spark_alle(y, syms)
    except Exception as exc:  # Yahoo ganz ausgefallen: alles über die Ersatzquelle versuchen
        print("Yahoo-Kurse nicht abrufbar:", exc, flush=True)
        werte = {}
    # Yahoo liefert manchmal einen alten Schluss (Symbol ohne Handel oder Datenlücke): auch diese über die Ersatzquelle prüfen
    neuest = max((v.get("d") or "" for v in werte.values()), default="")
    if neuest:
        grenze = (date.fromisoformat(neuest) - timedelta(days=3)).isoformat()
        alt_yahoo = [s for s, v in werte.items() if (v.get("d") or "") < grenze]
    else:
        alt_yahoo = []
    fehlend = [s for s in syms if s not in werte] + alt_yahoo
    if fehlend:
        # 3.3: Ersatzquelle (CNBC, ohne Schlüssel) mit Zeitlimit, Wiederholungen und Plausibilitätsprüfung
        import kurs_ersatz
        print(f"Ersatzquelle für {len(fehlend)} Symbole ohne Yahoo-Kurs …", flush=True)
        ers = kurs_ersatz.kurse(fehlend, {**alt, **werte})
        for sy, v in ers.items():
            if sy not in werte or (werte[sy].get("d") or "") < v["d"]:
                werte[sy] = v
        print(f"  Ersatzquelle lieferte {len(ers)} Kurse", flush=True)
        fehlend = [s for s in syms if s not in werte]
    if len(fehlend) > 0.5 * len(syms):
        raise SystemExit(f"Abbruch: {len(fehlend)} von {len(syms)} Symbolen ohne Kurs – kurse.json bleibt unverändert.")
    for s in fehlend:
        if s in alt:
            werte[s] = dict(alt[s], veraltet=True)
    if fokus:
        fs = sorted(fokus_symbole(uni))
        print(f"Fokus-Titel mit Tageskursen: {len(fs)}", flush=True)
        for i, s in enumerate(fs):
            ch = y.chart(s, "1y", "1d")
            d1 = entspitzen(closes(ch))
            if len(d1) < 5:
                continue
            f = APP_DATA / "charts" / f"{safe(s)}.json"
            old = load_json(f, {}) or {}
            meta = (ch or {}).get("meta") or {}
            cur = meta.get("currency") or old.get("cur")
            if old.get("cur") and cur and old["cur"] != cur:
                old.pop("w1", None)  # Einheit hat gewechselt (z. B. GBP -> GBp): alte Reihen verwerfen
                old.pop("m10", None)
            old.pop("w5", None)
            old.update({"symbol": s, "cur": cur, "d1": [[d, r4(c)] for d, c in d1]})
            write_json(f, old, compact=True)
            k = werte.get(s) or {}
            p = d1[-1][1]
            if not k or (k.get("d") or "") <= d1[-1][0]:
                k.update({"p": r4(p), "d": d1[-1][0], "cur": cur})
            if len(d1) > 22:
                k["r1m"] = round((p / d1[-22][1] - 1) * 100, 1)
            if len(d1) > 200:
                k["r1j"] = round((p / d1[0][1] - 1) * 100, 1)
            werte[s] = k
            if i % 100 == 0:
                print(f"  Fokus {i + 1}/{len(fs)} {s}", flush=True)
    write_json(APP_DATA / "kurse.json", {"schema": "anlageideen-kurse-3", "asOf": now_iso(), "stand": today(),
                                          "quelle": "Yahoo Finance (inoffizielle Schnittstelle), Schlusskurse in Handelswährung, teils verzögert; Ersatzquelle CNBC (Feld q = cnbc)",
                                          "werte": werte, "fehlend": fehlend}, compact=True)
    print(f"Kurse: {len(werte)} Symbole, fehlend {len(fehlend)}")
    try:
        import wetten
        wetten.auswerten()
    except SystemExit:
        raise
    except Exception as exc:  # die Kurse sollen auch bei einem Fehler in der Auswertung gespeichert bleiben
        print("Wetten nicht ausgewertet:", exc)
    try:  # 3.5: Lagebild B/C und Beobachtungsposten (nur Information); Fehler dürfen die Kurse nicht verhindern
        import lagebild
        lagebild.run()
    except Exception as exc:  # noqa: BLE001
        print("Lagebild nicht aktualisiert:", exc)
    if push:
        from git_push import push_data
        push_data("Kurse " + today())


if __name__ == "__main__":
    run(push="--push" in sys.argv, fokus="--ohne-fokus" not in sys.argv)
