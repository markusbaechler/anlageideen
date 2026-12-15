"""Lagebild (seit 3.5): Konjunktur & Zinsen (B) und Trend & Charts (C) als reine Information, ohne Geld und ohne Aufgabe.
Dazu der Beobachtungsposten «Teuerungsregel» (B3) mit ehrlichem Live-Protokoll ab Start (keine nachträgliche Historie).

Quellen (kostenlos): FRED (St. Louis Fed, CSV ohne Schlüssel) und Yahoo Finance (Tageskurse inkl. Dividenden, USD/CHF).
Fällt eine Quelle aus, bleiben die letzten Werte mit ihrem Datum stehen und werden in der App als veraltet markiert.
Logik wie analyse36 (Rückrechnung 2005–2026): Publikationsverzug beachtet, alles in CHF.

Aufruf:  python3 updater/lagebild.py        (läuft auch am Ende von kurse.py)
"""
from __future__ import annotations

import csv
import io
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import APP_DATA, Yahoo, load_json, now_iso, today, write_json  # noqa: E402

DATEI = APP_DATA / "lagebild.json"
BEOB = APP_DATA / "beobachtung.json"
FRED = ["T10Y3M", "T10Y2Y", "BAA10Y", "CPIAUCSL", "UNRATE", "DFF", "ECBDFR", "IRSTCI01CHM156N"]
SEKTOREN = {"XLB": "Rohstoffe", "XLE": "Energie", "XLF": "Finanzen", "XLI": "Industrie", "XLK": "Technologie",
            "XLP": "Basiskonsum", "XLU": "Versorger", "XLV": "Gesundheit", "XLY": "Zyklischer Konsum"}
UCITS = {"XLB": "SXLB.L", "XLE": "SXLE.L", "XLF": "SXLF.L", "XLI": "SXLI.L", "XLK": "SXLK.L", "XLP": "SXLP.L", "XLU": "SXLU.L",
         "XLV": "SXLV.L", "XLY": "SXLY.L", "SPY": "CSSPX.SW", "EZU": "CSEMU.SW", "EWJ": "SJPA.SW", "EWL": "CHSPI.SW", "EEM": "EIMI.SW",
         "ACWI": "SSAC.SW", "GLD": "ZGLD.SW"}
REGIONEN = {"SPY": "USA", "EZU": "Eurozone", "EWJ": "Japan", "EWL": "Schweiz", "EEM": "Schwellenländer"}
YAHOO = ["ACWI", "CHF=X", "GLD", *SEKTOREN, *REGIONEN]
# Kosten wie analyse36: 0.30 % je Seite (Courtage, Umsatzabgabe, Spread)
KOSTEN_SEITE = 0.003
# FRED antwortet auf einen Browser-Kennzeichner teils nicht (Zeitlimit); ein eigener Kennzeichner funktioniert
FRED_UA = "anlageideen-updater/3.5 (+https://github.com/markusbaechler/anlageideen)"


def fred(sid: str) -> list[tuple[str, float]] | None:
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}"
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": FRED_UA}), timeout=60) as r:
                txt = r.read().decode("utf-8", "replace")
            out = []
            for row in list(csv.reader(io.StringIO(txt)))[1:]:
                try:
                    out.append((row[0], float(row[1])))
                except (ValueError, IndexError):
                    pass
            if out:
                return out
        except Exception as e:  # noqa: BLE001
            print(f"  FRED {sid}: Versuch {i + 1} fehlgeschlagen ({e})", flush=True)
            time.sleep(3 * (i + 1))
    return None


def yahoo_tag(y: Yahoo, sym: str) -> list[tuple[str, float]] | None:
    ch = y.chart(sym, range_="2y", interval="1d")
    if not ch:
        return None
    ts = ch.get("timestamp") or []
    ind = ch.get("indicators") or {}
    adj = ((ind.get("adjclose") or [{}])[0].get("adjclose")) or ((ind.get("quote") or [{}])[0].get("close")) or []
    off = (ch.get("meta") or {}).get("gmtoffset") or 0
    out: list[tuple[str, float]] = []
    for t, c in zip(ts, adj):
        if c:
            d = datetime.fromtimestamp(t + off, tz=timezone.utc).date().isoformat()
            if out and out[-1][0] == d:
                out[-1] = (d, c)
            else:
                out.append((d, c))
    return out or None


def in_chf(reihe, fx):
    """USD-Reihe in CHF: Schlusskurs × USD/CHF des gleichen oder letzten bekannten Tages."""
    fxd = dict(fx)
    tage = sorted(fxd)
    out, j, last = [], 0, None
    for d, p in reihe:
        while j < len(tage) and tage[j] <= d:
            last = fxd[tage[j]]
            j += 1
        if last:
            out.append((d, p * last))
    return out


def monat_minus(ym: str, n: int) -> str:
    y, m = int(ym[:4]), int(ym[5:7])
    m -= n
    while m <= 0:
        m += 12
        y -= 1
    return f"{y}-{m:02d}"


def teuerung(cpi: dict, ym: str):
    """US-Teuerung gegenüber Vorjahr in % für Monat ym (Schlüssel 'JJJJ-MM'), oder None."""
    a, b = cpi.get(ym), cpi.get(monat_minus(ym, 12))
    return round((a / b - 1) * 100, 2) if a and b else None


def teuerungsregel(cpi: dict, ym: str):
    """B3: Teuerung > 3 % und höher als 6 Monate zuvor (beide aus veröffentlichten Monatswerten)."""
    jetzt, vor6 = teuerung(cpi, ym), teuerung(cpi, monat_minus(ym, 6))
    if jetzt is None or vor6 is None:
        return None, jetzt, vor6
    return (jetzt > 3 and jetzt > vor6), jetzt, vor6


def mittel(xs):
    return sum(xs) / len(xs) if xs else None


def runden(v, nd=2):
    return None if v is None else round(v, nd)


def b_teil(f: dict) -> dict:
    ind = {}

    def tag_reihe(sid):
        r = f.get(sid) or []
        return r

    for sid, name, txt in [("T10Y3M", "Zinskurve 10 Jahre minus 3 Monate (USA)", "Liegen kurze Zinsen über langen (invers), folgte oft eine Rezession – meist mit Verzögerung."),
                           ("T10Y2Y", "Zinskurve 10 Jahre minus 2 Jahre (USA)", "Gleiche Idee mit 2-jährigen Zinsen; invers gilt als Warnsignal.")]:
        r = tag_reihe(sid)
        if not r:
            ind[sid] = {"name": name, "erkl": txt, "wert": None}
            continue
        d, v = r[-1]
        jahr = [x for dd, x in r if dd >= (date.fromisoformat(d) - timedelta(days=365)).isoformat()]
        invers12 = any(x < 0 for x in jahr)
        st = "rot" if v < 0 else "gelb" if invers12 else "gruen"
        ind[sid] = {"name": name, "erkl": txt, "wert": round(v, 2), "einheit": "Prozentpunkte", "stand": d, "takt": "tag", "ampel": st,
                    "text": "invers" if v < 0 else ("positiv, aber in den letzten 12 Monaten invers" if invers12 else "positiv (normal)")}
    r = tag_reihe("BAA10Y")
    if r:
        d, v = r[-1]
        mon = {}
        for dd, x in r:
            mon[dd[:7]] = x  # letzter Wert je Monat
        ms = [mon[k] for k in sorted(mon)]
        m6, m12 = mittel(ms[-6:]), mittel(ms[-12:])
        ueber = (v > m6) + (v > m12)
        ind["BAA10Y"] = {"name": "Kreditaufschlag Unternehmensanleihen (Moody's Baa minus 10-jährige US-Staatsanleihe)",
                         "erkl": "Steigt der Aufschlag, verlangen Anleger mehr Schutz vor Ausfällen – ein Zeichen von Stress.",
                         "wert": round(v, 2), "einheit": "Prozentpunkte", "stand": d, "takt": "tag", "mittel6": runden(m6), "mittel12": runden(m12),
                         "ampel": ["gruen", "gelb", "rot"][ueber],
                         "text": ("über dem 6- und 12-Monats-Mittel" if ueber == 2 else "über einem der beiden Mittel" if ueber == 1 else "unter dem 6- und 12-Monats-Mittel")}
    else:
        ind["BAA10Y"] = {"name": "Kreditaufschlag Unternehmensanleihen", "erkl": "", "wert": None}
    cpi = {d[:7]: v for d, v in f.get("CPIAUCSL") or []}
    if cpi:
        ym = max(cpi)
        bed, jetzt, vor6 = teuerungsregel(cpi, ym)
        st = "rot" if bed else ("gelb" if (jetzt or 0) > 3 or (jetzt is not None and vor6 is not None and jetzt > vor6) else "gruen")
        ind["CPI"] = {"name": "Teuerung USA (Konsumentenpreise gegenüber Vorjahr)", "erkl": "Hohe und steigende Teuerung drückt auf Anleihen und teure Wachstumswerte.",
                      "wert": jetzt, "einheit": "%", "stand": ym + "-01", "monat": ym, "takt": "monat", "vor6": vor6, "ampel": st,
                      "text": ("über 3 % und steigend" if bed else ("steigend" if jetzt is not None and vor6 is not None and jetzt > vor6 else "nicht steigend") + (", über 3 %" if (jetzt or 0) > 3 else ""))}
    else:
        ind["CPI"] = {"name": "Teuerung USA", "erkl": "", "wert": None}
    un = f.get("UNRATE") or []
    if len(un) >= 15:
        vs = [v for _, v in un]
        m12 = mittel(vs[-12:])
        d3 = [mittel(vs[i - 2:i + 1]) for i in range(len(vs) - 12, len(vs))]
        sahm = d3[-1] - min(d3)
        st = "rot" if sahm >= 0.5 else "gelb" if vs[-1] > m12 else "gruen"
        ind["UNRATE"] = {"name": "Arbeitslosenquote USA", "erkl": "Steigt sie deutlich über das Mittel der letzten 12 Monate, begann oft eine Rezession (Sahm-Regel: +0.5 Punkte).",
                         "wert": vs[-1], "einheit": "%", "stand": un[-1][0], "monat": un[-1][0][:7], "takt": "monat", "mittel12": runden(m12), "sahm": runden(sahm), "ampel": st,
                         "text": ("Sahm-Regel ausgelöst" if sahm >= 0.5 else "über dem 12-Monats-Mittel" if vs[-1] > m12 else "unter dem 12-Monats-Mittel")}
    else:
        ind["UNRATE"] = {"name": "Arbeitslosenquote USA", "erkl": "", "wert": None}
    zins = {}
    for sid, name, takt in [("DFF", "US-Leitzins (Fed, Tagesgeld)", "tag"), ("ECBDFR", "EZB-Einlagesatz", "tag"), ("IRSTCI01CHM156N", "CHF-Tagesgeld (OECD, Näherung für den SNB-Leitzins)", "monat")]:
        r = f.get(sid) or []
        if not r:
            zins[sid] = {"name": name, "wert": None}
            continue
        d, v = r[-1]
        alt = [x for dd, x in r if dd <= (date.fromisoformat(d) - timedelta(days=182)).isoformat()]
        v6 = alt[-1] if alt else None
        rich = None if v6 is None else ("steigt" if v > v6 + 0.05 else "sinkt" if v < v6 - 0.05 else "unverändert")
        zins[sid] = {"name": name, "wert": round(v, 2), "einheit": "%", "stand": d, "takt": takt, "vor6": runden(v6), "richtung": rich}
    return {"indikatoren": ind, "zinsen": zins}


def c_teil(ys: dict) -> dict:
    fx = ys.get("CHF=X")
    out = {"acwi": None, "sektoren": [], "regionen": []}
    if not fx:
        return out
    acwi = ys.get("ACWI")
    if acwi and len(acwi) > 210:
        a = in_chf(acwi, fx)
        d, p = a[-1]
        sma = mittel([x for _, x in a[-200:]])
        mon = {}
        for dd, x in a:
            mon[dd[:7]] = (dd, x)
        me = [mon[k][1] for k in sorted(mon)][-8:]  # 8 Monatsschlüsse, der laufende Monat vorläufig
        m8 = mittel(me)
        out["acwi"] = {"stand": d, "kurs": round(p, 2), "linie200": round(sma, 2), "abstand": round((p / sma - 1) * 100, 2), "ueber": p > sma,
                       "mittel8": round(m8, 2), "abstand8": round((p / m8 - 1) * 100, 2), "ueber8": p > m8, "monatVorlaeufig": d[:7]}

    def r12(sym):
        r = ys.get(sym)
        if not r or len(r) < 240:
            return None
        c = in_chf(r, fx)
        d, p = c[-1]
        ziel = (date.fromisoformat(d) - timedelta(days=365)).isoformat()
        vor = [x for dd, x in c if dd <= ziel]
        return (d, round((p / vor[-1] - 1) * 100, 1)) if vor else None

    for gruppe, namen in [("sektoren", SEKTOREN), ("regionen", REGIONEN)]:
        liste = []
        for s, n in namen.items():
            x = r12(s)
            if x:
                liste.append({"s": s, "name": n, "ucits": UCITS.get(s), "r12": x[1], "stand": x[0]})
        liste.sort(key=lambda z: -z["r12"])
        out[gruppe] = liste
    return out


def beobachtung(ys: dict, cpi: dict) -> dict | None:
    """Teuerungsregel live: Start mit dem ersten Lauf, danach Status an jedem Monatsende. Keine Rückrechnung im Protokoll."""
    fx = ys.get("CHF=X")
    if not fx or not all(ys.get(s) for s in ("ACWI", "XLE", "GLD")):
        return None
    px = {s: dict(in_chf(ys[s], fx)) for s in ("ACWI", "XLE", "GLD")}
    tage = sorted(set(px["ACWI"]) & set(px["XLE"]) & set(px["GLD"]))
    if not tage:
        return None
    b = load_json(BEOB, None)
    if not b:
        d = tage[-1]
        ym_bekannt = max(k for k in cpi if k < d[:7])  # am Starttag veröffentlichter Monat
        bed, jetzt, vor6 = teuerungsregel(cpi, ym_bekannt)
        pos = "teuerung" if bed else "welt"
        b = {"schema": "anlageideen-beobachtung-1", "start": d, "position": pos,
             "letzte": {"datum": d, "preise": {s: round(px[s][d], 4) for s in px}},
             "index": {"regel": 100.0, "acwi": 100.0},
             "log": [{"datum": d, "art": "start", "cpiMonat": ym_bekannt, "teuerung": jetzt, "vor6": vor6, "bedingung": bed, "position": pos, "regel": 100.0, "acwi": 100.0}]}
    pos = b["position"]
    letzte = b["letzte"]["datum"]
    preise = dict(b["letzte"]["preise"])
    neue = [d for d in tage if d > letzte]
    for d in neue:
        # Monatswechsel zwischen letzte und d: der Tag «letzte» war der letzte Handelstag des Monats → Status protokollieren
        if d[:7] != letzte[:7]:
            ym_bekannt = max((k for k in cpi if k < letzte[:7]), default=None)
            bed, jetzt, vor6 = teuerungsregel(cpi, ym_bekannt) if ym_bekannt else (None, None, None)
            neu = pos if bed is None else ("teuerung" if bed else "welt")
            if neu != pos:  # Umschichtung von 50 % des Postens: Kosten je Seite
                b["index"]["regel"] *= 1 - 0.5 * 2 * KOSTEN_SEITE
            pos = neu
            b["log"].append({"datum": letzte, "art": "monatsende", "monat": letzte[:7], "cpiMonat": ym_bekannt, "teuerung": jetzt, "vor6": vor6,
                             "bedingung": bed, "position": pos, "regel": round(b["index"]["regel"], 2), "acwi": round(b["index"]["acwi"], 2)})
        r = {s: px[s][d] / preise[s] - 1 for s in px}
        w = {"ACWI": 0.5, "XLE": 0.25, "GLD": 0.25} if pos == "teuerung" else {"ACWI": 1.0}
        b["index"]["regel"] *= 1 + sum(w[s] * r[s] for s in w)
        b["index"]["acwi"] *= 1 + r["ACWI"]
        preise = {s: px[s][d] for s in px}
        letzte = d
    b["position"] = pos
    b["letzte"] = {"datum": letzte, "preise": {s: round(v, 4) for s, v in preise.items()}}
    b["index"] = {k: round(v, 4) for k, v in b["index"].items()}
    b["stand"] = letzte
    b["erstellt"] = now_iso()
    b["regel"] = ("Liegt die US-Teuerung (Konsumentenpreise gegenüber Vorjahr, zuletzt veröffentlichter Monat) über 3 % und höher als 6 Monate zuvor, "
                  "hält der Posten 50 % Welt-Aktien, 25 % Energie und 25 % Gold statt 100 % Welt-Aktien. Geprüft wird nur am Monatsende.")
    b["instrumente"] = {"welt": "ACWI (umsetzbar z. B. mit SSAC.SW)", "energie": "XLE (z. B. SXLE.L)", "gold": "GLD (z. B. ZGLD.SW)",
                        "hinweis": "Hypothetisch mit US-ETFs als Stellvertreter in CHF, täglich neu gewichtet, 0.3 % Kosten je Seite bei Wechseln, ohne Steuern."}
    return b


def run() -> int:
    alt = load_json(DATEI, {}) or {}
    with ThreadPoolExecutor(4) as ex:
        fr = dict(zip(FRED, ex.map(fred, FRED)))
    fehlend = [k for k, v in fr.items() if not v]
    # Fehlt eine FRED-Reihe, bleiben die letzten gespeicherten Werte stehen (mit ihrem Stand)
    y = Yahoo(pause=0.3)
    ys = {}
    for s in YAHOO:
        r = yahoo_tag(y, s)
        if r:
            ys[s] = r
        else:
            fehlend.append(s)
    print(f"Lagebild: FRED {len(FRED) - sum(1 for k in FRED if k in fehlend)}/{len(FRED)}, Yahoo {len(ys)}/{len(YAHOO)}", flush=True)
    neu_b = b_teil(fr)
    neu_c = c_teil(ys)
    # Fallback auf alte Werte je Indikator
    for grp in ("indikatoren", "zinsen"):
        for k, v in neu_b[grp].items():
            if v.get("wert") is None and ((alt.get("b") or {}).get(grp) or {}).get(k, {}).get("wert") is not None:
                neu_b[grp][k] = alt["b"][grp][k]
    for k in ("acwi", "sektoren", "regionen"):
        if not neu_c.get(k) and (alt.get("c") or {}).get(k):
            neu_c[k] = alt["c"][k]
    write_json(DATEI, {"schema": "anlageideen-lagebild-1", "erstellt": now_iso(), "lauf": today(), "fehlend": fehlend,
                       "quellen": "FRED (Federal Reserve Bank of St. Louis): T10Y3M, T10Y2Y, BAA10Y, CPIAUCSL, UNRATE, DFF, ECBDFR, IRSTCI01CHM156N (OECD); Yahoo Finance: ETF-Tageskurse inkl. Dividenden und USD/CHF",
                       "b": neu_b, "c": neu_c})
    cpi = {d[:7]: v for d, v in fr.get("CPIAUCSL") or []}
    if cpi:
        bb = beobachtung(ys, cpi)
        if bb:
            write_json(BEOB, bb)
            print(f"Beobachtungsposten: Position {bb['position']}, Regel {bb['index']['regel']}, ACWI {bb['index']['acwi']}, Protokoll {len(bb['log'])}")
    else:
        print("Beobachtungsposten: keine Teuerungsdaten, unverändert")
    if fehlend:
        print("Lagebild: fehlend", ", ".join(fehlend))
    return 0


if __name__ == "__main__":
    sys.exit(run())
