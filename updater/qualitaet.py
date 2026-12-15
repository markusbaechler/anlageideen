"""Qualitätsfilter für neue Wetten ab Version 3.4 (Bereiche B und C).

Regeln (Entscheid Markus Baechler, 15.12.2026):
  * Nur noch «Kaufen»-Wetten, kein «Meiden» mehr.
  * Ziel und Stopp folgen einer festen, vorab bestimmten Regel: Stopp = 1.5 × die übliche Schwankung über die Haltedauer
    (Standardabweichung der Tagesrenditen der letzten 250 Handelstage × Wurzel der Haltedauer), Ziel = 2 × Stopp.
    Damit ist das Chance-Risiko-Verhältnis immer 2 : 1; kleine Ziele zum Schönen der Trefferquote sind ausgeschlossen.
  * Trefferquote = ehrliche Rückrechnung mit genau dieser Logik: Einstieg zum Schlusskurs, Ziel/Stopp auf Schlusskursbasis,
    Ausstieg nach derselben Haltedauer; Erfolg = Ziel vor Stopp oder Schlusskurs am Ausstieg über dem Einstieg
    (wie bei echten Wetten). Die Schwankung wird nur aus Kursen vor dem jeweiligen Einstieg berechnet.
  * Eine Wette entsteht nur, wenn Trefferquote ≥ 60 %, Stichprobe gross genug (B: ≥ 20 Jahre, C: ≥ 30 Fälle),
    Chance-Risiko ≥ 2 : 1 und Erwartungswert nach groben Kosten (0.5 % je Wette) positiv.
  * Höchstens 5 Wetten je Monat (B) bzw. Woche (C), keine Auffüllung mit schwächeren Wetten.
"""
from __future__ import annotations

import json
import math
import statistics
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import load_json  # noqa: E402

REGELWERK = "3.4"
KOSTEN = 0.5          # % je Wette, hin und zurück (Courtage, Spread, Währungstausch; grobe Annahme)
MIN_QUOTE = 60.0
MIN_RR = 2.0
MIN_N = {"B": 20, "C": 30}
STOPP_SIGMA = 1.5
GRENZEN = {"B": (3.0, 15.0), "C": (2.5, 12.0)}   # Stopp in % (unten, oben); Ziel = 2 × Stopp
MAX_WETTEN = 5
CACHE = HIER / "cache" / "v3" / "dmax"


def safe(sym):
    return sym.replace("/", "_").replace("^", "_")


def reihe_aus_chart(j):
    if not j:
        return []
    off = (j.get("meta") or {}).get("gmtoffset") or 0
    ts = j.get("timestamp") or []
    cl = (((j.get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []
    out = []
    for t, c in zip(ts, cl):
        if c:
            d = datetime.fromtimestamp(t + off, tz=timezone.utc).date().isoformat()
            if out and out[-1][0] == d:
                out[-1] = [d, c]
            else:
                out.append([d, c])
    return out


def tagesreihe_lang(sym, cache_tage=20, netz=True):
    """Tageskurse über die ganze verfügbare Historie (Yahoo, range=max), lokal zwischengespeichert."""
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / (safe(sym) + ".json")
    if f.exists() and (time.time() - f.stat().st_mtime) < cache_tage * 86400:
        try:
            return json.loads(f.read_text())
        except Exception:
            pass
    if not netz:
        return json.loads(f.read_text()) if f.exists() else []
    from lib import Yahoo
    j = None
    for _ in range(2):
        try:
            import urllib.parse
            y = Yahoo(pause=0.15)
            url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}"
                   f"?period1=0&period2={int(time.time()) + 86400}&interval=1d&includeAdjustedClose=true")
            res = ((y.json(url) or {}).get("chart") or {}).get("result")
            j = res[0] if res else None
            break
        except Exception:
            time.sleep(2)
    r = reihe_aus_chart(j)
    if r:
        f.write_text(json.dumps(r, separators=(",", ":")))
    return r


def sigma_h(closes, i0, H, look=250, mind=120):
    """Übliche Schwankung in % über H Handelstage, nur aus Kursen bis und mit Index i0."""
    a = max(1, i0 - look + 1)
    if i0 - a + 1 < mind:
        return None
    rets = [math.log(closes[i] / closes[i - 1]) for i in range(a, i0 + 1) if closes[i] > 0 and closes[i - 1] > 0]
    if len(rets) < mind:
        return None
    return statistics.pstdev(rets) * math.sqrt(H) * 100


def stufen(sig, bereich):
    lo, hi = GRENZEN[bereich]
    sp = min(hi, max(lo, STOPP_SIGMA * sig))
    return round(2 * sp, 2), round(-sp, 2)


def simuliere(closes, i0, H, ziel, stopp):
    """Gleiche Logik wie die Auswertung echter Wetten (Schlusskurse). Gibt (Erfolg, Rendite in %) zurück."""
    c0 = closes[i0]
    ende = min(len(closes) - 1, i0 + H)
    for j in range(i0 + 1, ende + 1):
        r = (closes[j] / c0 - 1) * 100
        if r >= ziel:
            return True, r
        if r <= stopp:
            return False, r
    r = (closes[ende] / c0 - 1) * 100
    return r > 0, r


def kennzahl(erg, bereich, H=None, extra=None):
    """erg: Liste (Erfolg, Rendite, Ziel, Stopp)."""
    n = len(erg)
    if not n:
        return {"n": 0, "k": 0, "quote": None, "mittel": None, "ev": None, "rr": MIN_RR, "kosten": KOSTEN, "minN": MIN_N[bereich],
                "minQuote": MIN_QUOTE, "minRR": MIN_RR, "haltedauer": H, "regelwerk": REGELWERK}
    k = sum(1 for e in erg if e[0])
    mittel = statistics.mean(e[1] for e in erg)
    rr = statistics.median(e[2] / -e[3] for e in erg if e[3] < 0) if any(e[3] < 0 for e in erg) else MIN_RR
    q = {"n": n, "k": k, "quote": round(k / n * 100, 1), "mittel": round(mittel, 2), "ev": round(mittel - KOSTEN, 2),
         "rr": round(rr, 2), "kosten": KOSTEN, "minN": MIN_N[bereich], "minQuote": MIN_QUOTE, "minRR": MIN_RR,
         "haltedauer": H, "regelwerk": REGELWERK,
         "zielTreffer": sum(1 for e in erg if e[0] and e[1] >= e[2] - 1e-9), "stoppTreffer": sum(1 for e in erg if (not e[0]) and e[1] <= e[3] + 1e-9)}
    if extra:
        q.update(extra)
    return q


def pruefe(q, rr_wette=None):
    """(bestanden, Liste der Gründe für ein Nein)."""
    nein = []
    if not q or not q.get("n"):
        return False, ["keine Rückrechnung"]
    if q["n"] < q["minN"]:
        nein.append(f"Stichprobe {q['n']} < {q['minN']}")
    if (q.get("quote") or 0) < MIN_QUOTE:
        nein.append(f"Trefferquote {q['quote']:.0f} % < 60 %")
    rr = rr_wette if rr_wette is not None else q.get("rr")
    if (rr or 0) < MIN_RR - 1e-9:
        nein.append(f"Chance-Risiko {rr:.1f} < 2")
    if (q.get("ev") or -1) <= 0:
        nein.append(f"Erwartungswert {q.get('ev'):+.2f} % nach Kosten ≤ 0")
    return (not nein), nein


def num(v, d=1):
    return f"{v:.{d}f}"


def satz(q, art_text):
    """Ein klarer Satz, warum die Wette den Filter bestanden hat."""
    return (f"Bestanden, weil {art_text} in {q['k']} von {q['n']} Fällen ({num(q['quote'], 0)} %) erfolgreich war – mit derselben Regel "
            f"(Ziel = 2 × Stopp, gleiche Haltedauer) – und im Mittel {q['mittel']:+.1f} % brachte; nach rund {num(KOSTEN)} % Kosten "
            f"bleiben {q['ev']:+.1f} % je Wette. Mindestens nötig: {q['minN']} Fälle, 60 % Treffer, 2 : 1, Erwartungswert über null.")


# ------------------------------------------------------------------ B: Monatsmuster
def b_rueckrechnung(sym, monat, heute=None, netz=True):
    """Jedes Jahr: Einstieg am letzten Handelstag des Vormonats, Ausstieg am letzten Handelstag des Monats."""
    heute = heute or date.today().isoformat()
    reihe = tagesreihe_lang(sym, netz=netz)
    if len(reihe) < 300:
        return None, reihe
    closes = [c for _, c in reihe]
    letzte = {}
    for i, (d, _) in enumerate(reihe):
        letzte[d[:7]] = i
    erg, jahre, Hs = [], [], []
    for ym, i_end in letzte.items():
        y, m = int(ym[:4]), int(ym[5:])
        if m != monat:
            continue
        vor = f"{y - (m == 1)}-{12 if m == 1 else m - 1:02d}"
        if vor not in letzte:
            continue
        nach = f"{y + (m == 12)}-{m % 12 + 1:02d}"
        if nach not in letzte and reihe[i_end][0][:7] >= heute[:7]:
            continue  # Monat noch nicht abgeschlossen
        i0 = letzte[vor]
        H = i_end - i0
        if H < 10:
            continue
        sig = sigma_h(closes, i0, H)
        if sig is None:
            continue
        ziel, stopp = stufen(sig, "B")
        ok, r = simuliere(closes, i0, H, ziel, stopp)
        erg.append((ok, r, ziel, stopp))
        jahre.append([y, round(r, 2), ok])
        Hs.append(H)
    if not erg:
        return None, reihe
    H = round(statistics.median(Hs))
    q = kennzahl(erg, "B", H, {"von": jahre[0][0], "bis": jahre[-1][0], "jahre": jahre})
    return q, reihe


def b_stufen_jetzt(reihe, H):
    closes = [c for _, c in reihe]
    sig = sigma_h(closes, len(closes) - 1, H)
    if sig is None:
        return None
    return stufen(sig, "B") + (round(sig, 2),)


# ------------------------------------------------------------------ C: Signale der Woche
def c_rueckrechnung(ereignisse, reihen, H):
    """ereignisse: Liste (sym, datum ISO). reihen: sym -> [[d, c], ...] (Tageskurse, rund 1 Jahr)."""
    erg = []
    gesehen = set()
    for sym, d in ereignisse:
        if (sym, d) in gesehen:
            continue
        gesehen.add((sym, d))
        r = reihen.get(sym)
        if not r:
            continue
        i0 = next((i for i, (dd, _) in enumerate(r) if dd >= d), None)
        if i0 is None or i0 + H >= len(r):
            continue  # Fall noch nicht abgeschlossen
        closes = [c for _, c in r]
        sig = sigma_h(closes, i0, H, look=250, mind=60)
        if sig is None:
            continue
        ziel, stopp = stufen(sig, "C")
        ok, ret = simuliere(closes, i0, H, ziel, stopp)
        erg.append((ok, ret, ziel, stopp))
    return kennzahl(erg, "C", H)


def c_stufen_jetzt(reihe, H):
    closes = [c for _, c in reihe]
    sig = sigma_h(closes, len(closes) - 1, H, look=250, mind=60)
    if sig is None:
        return None
    return stufen(sig, "C") + (round(sig, 2),)


def handelstage(von_iso, bis_iso, feiertage=()):
    d, ende, n = date.fromisoformat(von_iso), date.fromisoformat(bis_iso), 0
    fei = set(feiertage)
    while d < ende:
        d += timedelta(days=1)
        if d.weekday() < 5 and d.isoformat() not in fei:
            n += 1
    return n
