"""Plausibilitätsprüfung der Themen-Daten (nach analysen.py, vor dem Push).

Prüft: Margen/Renditen ohne Ausreisser (|Wert| > 100 % bzw. ROE > 200 %), kein Potenzial unter 3 Analysten,
Signal passt zum Score und ist in allen Themen gleich, nur bekannte Signale, Kategorien vorhanden, Insider nur
Käufe/Verkäufe, Stand nicht älter als 9 Tage.
Ab 3.0 zusätzlich: Titeluniversum (Abdeckung inkl. Schwellenländer), Wetten (Pflichtfelder, Richtung, Ziel/Stopp passend zur
Richtung, Trefferquote mit Basis, höchstens 5 je Periode, eindeutige IDs, Bilanz stimmt), Favoriten Bereich A, Kurse.
Ab 3.1 zusätzlich Bereich D: alle Themen in themen-etfs.json (Schema 2) und themen-aktien.json, ETF-Pflichtfelder (ISIN, Quelle,
mindestens eine SIX-Linie mit Yahoo-Symbol), Kriterium 200 Mio. CHF richtig gesetzt, Kurse für die ETF-Linien vorhanden.
Exit-Code 1 bei Fehlern.

Aufruf:  python3 updater/pruefen.py
"""
from __future__ import annotations

import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, load_json  # noqa: E402

SIGNALE = {"Positiv", "Neutral", "Vorsicht", "Zu wenige Daten"}
MARGEN = ("bruttomarge", "opMarge", "nettomarge")


def signal_von(score):
    if score is None:
        return None
    return "Positiv" if score >= 60 else "Neutral" if score >= 40 else "Vorsicht"


PFLICHT = ("id", "bereich", "periode", "erstellt", "symbol", "name", "richtung", "einstieg", "zielPct", "stoppPct", "ausstieg",
           "trefferquote", "begruendung", "quellen", "status")


def pruefe_v3(fehler, warn):
    uni = load_json(APP_DATA / "universum.json", {}) or {}
    ab = uni.get("abdeckung") or {}
    if (ab.get("titel") or 0) < 1500:
        fehler.append(f"Universum: nur {ab.get('titel')} Titel")
    if (ab.get("proRegion") or {}).get("EM", 0) < 500:
        fehler.append(f"Universum: nur {(ab.get('proRegion') or {}).get('EM')} Schwellenländer-Titel")
    for land in ("China", "Indien", "Taiwan", "Südkorea", "Brasilien"):
        if (ab.get("schwellenlaender") or {}).get(land, 0) < 20:
            fehler.append(f"Universum: {land} mit weniger als 20 Titeln")
    if (ab.get("proRegion") or {}).get("CH", 0) < 150:
        fehler.append("Universum: weniger als 150 Schweizer Titel")
    if (ab.get("etfs") or 0) < 40:
        fehler.append("Universum: weniger als 40 ETFs")
    w = load_json(APP_DATA / "wetten.json", {}) or {}
    ids, proPeriode = set(), {}
    for x in w.get("wetten") or []:
        wid = x.get("id")
        for k in PFLICHT:
            if k not in x:
                fehler.append(f"Wette {wid}: Feld {k} fehlt")
        if wid in ids:
            fehler.append(f"Wette {wid}: doppelte ID")
        ids.add(wid)
        key = (x.get("bereich"), x.get("periode"))
        proPeriode[key] = proPeriode.get(key, 0) + 1
        if x.get("bereich") not in ("B", "C"):
            fehler.append(f"Wette {wid}: Bereich {x.get('bereich')!r}")
        r = x.get("richtung")
        if r not in ("kaufen", "meiden"):
            fehler.append(f"Wette {wid}: Richtung {r!r}")
        zp, sp = x.get("zielPct"), x.get("stoppPct")
        if zp is None or sp is None or (r == "kaufen" and not (zp > 0 > sp)) or (r == "meiden" and not (zp < 0 < sp)):
            fehler.append(f"Wette {wid}: Ziel {zp} / Stopp {sp} passen nicht zur Richtung {r}")
        e = x.get("einstieg") or {}
        if e.get("kurs") is not None and x.get("ziel") is not None:
            if (r == "kaufen" and not (x["ziel"] > e["kurs"] > x["stopp"])) or (r == "meiden" and not (x["ziel"] < e["kurs"] < x["stopp"])):
                fehler.append(f"Wette {wid}: Kurse Ziel/Einstieg/Stopp inkonsistent")
        if e.get("datum") and x.get("ausstieg") and x["ausstieg"] <= e["datum"]:
            fehler.append(f"Wette {wid}: Ausstieg vor Einstieg")
        tq = x.get("trefferquote") or {}
        if tq.get("wert") is not None and not tq.get("n"):
            fehler.append(f"Wette {wid}: Trefferquote ohne Basis")
        if tq.get("wert") is not None and not (0 <= tq["wert"] <= 100):
            fehler.append(f"Wette {wid}: Trefferquote {tq['wert']}")
        if not x.get("begruendung"):
            fehler.append(f"Wette {wid}: keine Begründung")
        if x.get("status") == "abgeschlossen" and not x.get("ergebnis"):
            fehler.append(f"Wette {wid}: abgeschlossen ohne Ergebnis")
        if x.get("status") not in ("geplant", "offen", "abgeschlossen", "keine Daten"):
            fehler.append(f"Wette {wid}: Status {x.get('status')!r}")
        # 3.4: Qualitätsfilter für neue Wetten
        if x.get("regelwerk") == "3.4":
            q = x.get("qualitaet") or {}
            if r != "kaufen":
                fehler.append(f"Wette {wid}: nach Regeln 3.4 nur Kaufen")
            if not q or (q.get("n") or 0) < (q.get("minN") or 99) or (q.get("quote") or 0) < 60 or (q.get("ev") or -1) <= 0:
                fehler.append(f"Wette {wid}: Qualitätsfilter nicht erfüllt ({q.get('quote')} %, n={q.get('n')}, EV {q.get('ev')})")
            if zp is not None and sp and zp / -sp < 2 - 0.01:
                fehler.append(f"Wette {wid}: Chance-Risiko {zp / -sp:.2f} < 2")
            if not q.get("satz"):
                fehler.append(f"Wette {wid}: Satz zum Filter fehlt")
        elif not x.get("regelwerk"):
            fehler.append(f"Wette {wid}: Regelwerk fehlt")
    for (b, per), n in proPeriode.items():
        if n > 5:
            fehler.append(f"Wetten {b} {per}: {n} statt höchstens 5")
        if n < 5:
            warn.append(f"Wetten {b} {per}: nur {n} (Qualitätsfilter, keine Auffüllung)")
    bil = (w.get("bilanz") or {}).get("alle") or {}
    fertig = [x for x in w.get("wetten") or [] if x.get("status") == "abgeschlossen"]
    if w.get("wetten") and bil.get("abgeschlossen") != len(fertig):
        fehler.append("Bilanz stimmt nicht mit den abgeschlossenen Wetten überein")
    st = load_json(APP_DATA / "strategie.json", {}) or {}
    for g in ("ch", "welt", "em"):
        n = len(((st.get("favoriten") or {}).get(g) or {}).get("titel") or [])
        if n == 0:
            fehler.append(f"Favoriten A: Gruppe {g} leer")
        elif n < 10:
            warn.append(f"Favoriten A: Gruppe {g} mit {n} Titeln")
    k = load_json(APP_DATA / "kurse.json", {}) or {}
    try:
        date.fromisoformat(k.get("stand"))
    except Exception:
        fehler.append("Kurse: kein gültiger Stand")
    # 3.5: keine neuen Wetten in B und C (Entscheid 16.12.2026)
    for x in w.get("wetten") or []:
        if (x.get("erstellt") or "") >= "2026-12-16":
            fehler.append(f"Wette {x.get('id')}: seit 3.5 keine neuen Wetten in B und C")
    pruefe_lagebild(fehler, warn)
    pruefe_frische(fehler, warn)
    pruefe_wetten33(fehler, warn, w)
    pruefe_d(fehler, warn, k)
    return len(ids)


# ------------------------------------------------------------------ 3.3: Frische der Kurse
def ostern(y: int) -> date:
    """Ostersonntag (gregorianisch, Algorithmus nach Meeus/Jones/Butcher)."""
    a, b, c = y % 19, y // 100, y % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l_ = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l_) // 451
    mon = (h + l_ - 7 * m + 114) // 31
    tag = ((h + l_ - 7 * m + 114) % 31) + 1
    return date(y, mon, tag)


def feiertage_six(y: int) -> set[str]:
    o = ostern(y)
    beweglich = [o - timedelta(days=2), o + timedelta(days=1), o + timedelta(days=39), o + timedelta(days=50)]  # Karfreitag, Ostermontag, Auffahrt, Pfingstmontag
    fest = [f"{y}-{md}" for md in ("01-01", "01-02", "05-01", "08-01", "12-24", "12-25", "12-26", "12-31")]
    return set(fest) | {x.isoformat() for x in beweglich}


def handelstage_nach(a: str, b: str) -> int:
    """Anzahl Handelstage (SIX-Kalender, Mo–Fr ohne Feiertage) nach a bis und mit b."""
    try:
        d, ende = date.fromisoformat(a[:10]), date.fromisoformat(b[:10])
    except (TypeError, ValueError):
        return 999
    n, fei = 0, {}
    while d < ende:
        d += timedelta(days=1)
        if d.year not in fei:
            fei[d.year] = feiertage_six(d.year)
        if d.weekday() < 5 and d.isoformat() not in fei[d.year]:
            n += 1
    return n


def pruefe_lagebild(fehler, warn, streng=False, heute=None):
    """3.5: Lagebild B/C und Beobachtungsposten vorhanden, mit Datum; veraltete Werte als Hinweis (die App markiert sie)."""
    heute = heute if isinstance(heute, str) else (heute or date.today()).isoformat()
    lb = load_json(APP_DATA / "lagebild.json", None)
    if not lb:
        fehler.append("Lagebild: lagebild.json fehlt")
        return
    lauf = lb.get("lauf") or ""
    if handelstage_nach(lauf, heute) > 2:
        (fehler if streng else warn).append(f"Lagebild: letzter Lauf {lauf or '–'} ist älter als 2 Handelstage")
    b = lb.get("b") or {}
    for grp in ("indikatoren", "zinsen"):
        for k, v in (b.get(grp) or {}).items():
            if v.get("wert") is None:
                warn.append(f"Lagebild: {k} ohne Wert")
            elif not v.get("stand"):
                fehler.append(f"Lagebild: {k} ohne Stand")
            else:
                alt = (date.fromisoformat(heute) - date.fromisoformat(v["stand"][:10])).days
                if alt > (7 if v.get("takt") == "tag" else 100):
                    warn.append(f"Lagebild: {k} veraltet (Stand {v['stand']})")
    a = (lb.get("c") or {}).get("acwi")
    if not a or not a.get("stand"):
        warn.append("Lagebild: ACWI-Trend ohne Daten")
    bo = load_json(APP_DATA / "beobachtung.json", None)
    if not bo:
        warn.append("Beobachtungsposten: beobachtung.json fehlt")
    elif not bo.get("log") or bo["log"][0].get("art") != "start" or bo["log"][0].get("datum") != bo.get("start"):
        fehler.append("Beobachtungsposten: Protokoll beginnt nicht mit dem Start (keine nachträgliche Historie)")


def pruefe_frische(fehler, warn, streng=False, heute=None):
    """Kurse frisch? Fehler, wenn der Stand älter als 2 Handelstage ist oder mehr als 15 % der Kurse veraltet sind;
    veraltete Kurse laufender Wetten sind im strengen Modus (tägliche Action) ein Fehler, sonst ein Hinweis."""
    heute = heute if isinstance(heute, str) else (heute or date.today()).isoformat()
    k = load_json(APP_DATA / "kurse.json", {}) or {}
    werte = k.get("werte") or {}
    ht = handelstage_nach(k.get("stand") or "", heute)
    if ht > 2:
        fehler.append(f"Frische: Kurse-Stand {k.get('stand')} ist {ht} Handelstage alt")
    if not werte:
        fehler.append("Frische: keine Kurse")
        return []
    neuest = max((v.get("d") or "") for v in werte.values())
    alt = sorted(s for s, v in werte.items() if handelstage_nach(v.get("d") or "", neuest) > 2)
    anteil = len(alt) / len(werte)
    if anteil > 0.15:
        fehler.append(f"Frische: {len(alt)} von {len(werte)} Kursen ({anteil:.0%}) älter als 2 Handelstage (neuester {neuest})")
    elif alt:
        warn.append(f"Frische: {len(alt)} Kurse älter als 2 Handelstage, z. B. {', '.join(alt[:8])}")
    w = load_json(APP_DATA / "wetten.json", {}) or {}
    alt_set = set(alt)
    wet = sorted({x["symbol"] for x in w.get("wetten") or [] if x.get("status") in ("offen", "geplant") and (x["symbol"] in alt_set or x["symbol"] not in werte)})
    if wet:
        (fehler if streng else warn).append(f"Frische: laufende Wetten ohne aktuellen Kurs: {', '.join(wet)}")
    ersatz = sum(1 for v in werte.values() if v.get("q") == "cnbc")
    if ersatz:
        warn.append(f"Frische: {ersatz} Kurse aus der Ersatzquelle (CNBC)")
    return alt


def pruefe_d(fehler, warn, kurse):
    idx = load_json(APP_DATA / "themen.json", {}) or {}
    te = load_json(APP_DATA / "themen-etfs.json", {}) or {}
    ta = load_json(APP_DATA / "themen-aktien.json", {}) or {}
    werte = kurse.get("werte") or {}
    if te.get("schema") != 2:
        fehler.append("themen-etfs.json: Schema 2 erwartet (Bereich D)")
        return
    ohne_kurs = []
    for t in idx.get("themen") or []:
        tid = t["id"]
        x = (te.get("themen") or {}).get(tid)
        if x is None:
            fehler.append(f"D {tid}: fehlt in themen-etfs.json")
            continue
        if tid not in (ta.get("themen") or {}):
            fehler.append(f"D {tid}: fehlt in themen-aktien.json")
        elif not ((ta["themen"][tid].get("ch") or []) + (ta["themen"][tid].get("uebrige") or [])):
            warn.append(f"D {tid}: keine Aktien")
        for e in x.get("etfs") or []:
            if not e.get("isin") or not e.get("quelle") or not e.get("name"):
                fehler.append(f"D {tid}: ETF ohne ISIN/Name/Quelle")
            if not e.get("linien"):
                fehler.append(f"D {tid}: {e.get('isin')} ohne SIX-Handelslinie")
            for l in e.get("linien") or []:
                if not l.get("s", "").endswith(".SW") or not l.get("ccy"):
                    fehler.append(f"D {tid}: {e.get('isin')} Linie ohne Yahoo-Symbol/Währung")
                elif l["s"] not in werte:
                    ohne_kurs.append(l["s"])
            g = e.get("groesseChfMio")
            if bool(e.get("kriterienOk")) != (g is not None and g >= 200):
                fehler.append(f"D {tid}: {e.get('isin')} Kriterium 200 Mio. CHF falsch gesetzt ({g})")
        if not x.get("etfs"):
            warn.append(f"D {tid}: kein ETF")
    if ohne_kurs:
        warn.append(f"D: {len(set(ohne_kurs))} ETF-Linien ohne Kurs (z. B. {', '.join(sorted(set(ohne_kurs))[:5])})")


def pruefe_wetten33(fehler, warn, w):
    """3.3: Analystendaten, Insider-Prüfung, X-Stimmung und Links der laufenden Wetten."""
    for x in w.get("wetten") or []:
        wid = x.get("id")
        for q in x.get("quellen") or []:
            if not str(q.get("url") or "").startswith("https://"):
                fehler.append(f"Wette {wid}: Quelle ohne https-Link ({(q.get('text') or '')[:40]})")
        if x.get("status") not in ("offen", "geplant"):
            continue
        a = x.get("analysten")
        if x.get("art") == "aktie" and not a:
            warn.append(f"Wette {wid}: keine Analystendaten")
        for u in (a or {}).get("aenderungen") or []:
            if not u.get("d") or not u.get("haus"):
                fehler.append(f"Wette {wid}: Analysten-Änderung ohne Datum oder Haus")
        for f in x.get("fakten") or []:
            if f.get("typ") == "analyst" and f.get("ersatz") is None:
                warn.append(f"Wette {wid}: Analysten-Signal nicht geprüft (anreichern.py)")
            if f.get("typ") == "insider" and f.get("bestaetigt") is False:
                warn.append(f"Wette {wid}: Insider-Kauf bei der SEC nicht gefunden")
        xs = x.get("xStimmung")
        if xs:
            if xs.get("n") != sum(xs.get(t, 0) for t in ("positiv", "negativ", "neutral")):
                fehler.append(f"Wette {wid}: X-Stimmung zählt nicht auf")
            for p_ in xs.get("posts") or []:
                if not str(p_.get("url") or "").startswith("https://x.com/"):
                    fehler.append(f"Wette {wid}: X-Post ohne Link")


def main() -> int:
    if "--frische" in sys.argv:  # tägliche Action: nur die Frische, streng
        fehler, warn = [], []
        pruefe_frische(fehler, warn, streng=True)
        pruefe_lagebild(fehler, warn, streng=True)
        for x in warn:
            print("Hinweis:", x)
        for e in fehler:
            print("FEHLER:", e)
        print(f"Frische: {len(fehler)} Fehler, {len(warn)} Hinweise")
        return 1 if fehler else 0
    fehler, warn = [], []
    idx = load_json(APP_DATA / "themen.json", {}) or {}
    signal = {}
    for f in sorted((APP_DATA / "themen").glob("*.json")):
        d = load_json(f, {}) or {}
        tid = d.get("id", f.stem)
        stand = d.get("stand")
        try:
            alter = (date.today() - date.fromisoformat(stand)).days
            if alter > 9:
                warn.append(f"{tid}: Stand {stand} ist {alter} Tage alt")
        except Exception:
            fehler.append(f"{tid}: kein gültiger Stand")
        titel = d.get("titel") or []
        if len(titel) < 10:
            fehler.append(f"{tid}: nur {len(titel)} Titel")
        kats = {t.get("kategorie") for t in titel}
        for k in ("leader", "rising"):
            if k not in kats:
                warn.append(f"{tid}: keine Kategorie {k}")
        for t in titel:
            s = t["symbol"]
            fu = t.get("fundamental") or {}
            for m in MARGEN:
                v = fu.get(m)
                if v is not None and abs(v) > 100:
                    fehler.append(f"{tid}/{s}: {m} {v} % (Ausreisser nicht gefiltert)")
            if fu.get("roe") is not None and abs(fu["roe"]) > 200:
                fehler.append(f"{tid}/{s}: ROE {fu['roe']} %")
            a = t.get("analysten") or {}
            if a.get("potenzial") is not None and (a.get("anzahl") or 0) < 3:
                fehler.append(f"{tid}/{s}: Potenzial bei {a.get('anzahl')} Analysten")
            fz = t.get("fazit") or {}
            sig, sc = fz.get("signal"), (t.get("scores") or {}).get("total")
            if sig not in SIGNALE:
                fehler.append(f"{tid}/{s}: unbekanntes Signal {sig!r}")
            erw = signal_von(sc)
            if erw and sig != erw:
                fehler.append(f"{tid}/{s}: Signal {sig} passt nicht zu Score {sc}")
            if s in signal and signal[s] != (sig, sc):
                fehler.append(f"{s}: Signal/Score in {tid} {sig}/{sc}, anderswo {signal[s]}")
            signal.setdefault(s, (sig, sc))
            for i in ((t.get("geruechte") or {}).get("insider") or []):
                if i.get("art") not in ("kauf", "verkauf"):
                    fehler.append(f"{tid}/{s}: Insider-Eintrag ohne Kauf/Verkauf")
    if not idx.get("themen"):
        fehler.append("themen.json ohne Themen")
    n_wetten = pruefe_v3(fehler, warn)
    for w in warn:
        print("Hinweis:", w)
    for e in fehler[:60]:
        print("FEHLER:", e)
    print(f"Prüfung: {len(signal)} Themen-Titel, {n_wetten} Wetten, {len(fehler)} Fehler, {len(warn)} Hinweise")
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
