"""Wetten: saisonale Wetten (Bereich B, monatlich) und kurze Wetten (Bereich C, wöchentlich) plus Bilanz.

  python3 updater/wetten.py neu-b / neu-c   seit 3.5 abgeschaltet (keine neuen Wetten in B und C), wertet nur noch aus

Seit 3.4 (Entscheid 15.12.2026): nur Kaufen, Qualitätsfilter siehe updater/qualitaet.py (Trefferquote ≥ 60 % mit derselben
Ziel-/Stopp-/Haltedauer-Logik, B ≥ 20 Jahre, C ≥ 30 Fälle, Chance-Risiko ≥ 2 : 1, Erwartungswert nach 0.5 % Kosten > 0, höchstens 5).
  python3 updater/wetten.py auswerten                                offene Wetten auswerten (läuft täglich in kurse.py)

Datengrundlage (keine erfundenen Zahlen):
  * B: Saisonstatistik je Titel/ETF aus echten Monatskursen (app/data/saison.json, bis 20 Jahre, mind. 10 Jahre für eine Wette),
    Rotation über Sektor- und Länder-ETFs (US-Proxy für lange Historie), Kalendereffekte (S&P 500, SPI, ACWI, Schwellenländer),
    Termine (Quartalszahlen, Ex-Dividende) aus Yahoo.
  * C: Analysten-Hoch-/Herabstufungen der letzten 7 Tage, Insider-Käufe (SEC Form 4 via Yahoo; SIX-Management-Transaktionen),
    stark überverkaufte Titel (RSI 14 < 30 und mind. 15 % unter dem 52-Wochen-Hoch, mit positivem Analystenbild),
    Quartalszahlen im Haltezeitraum, Notenbank-Termine (config/termine.json), Medien (Google News) und X-Posts als Quellen.
    Charttechnik/Momentum ist kein eigenes Signal.
  * Trefferquoten: B = Anteil der Jahre mit Kursplus im Monat; C = Rückrechnung des Signals über das ganze Universum (1 Jahr,
    Rendite nach 10 Handelstagen) bzw. bei Quartalszahlen die Quote übertroffener Gewinnschätzungen (4 Quartale).

Erfolgsregeln (auch in der App beschrieben):
  * Kaufen: Erfolg, wenn der Schlusskurs das Kursziel erreicht, bevor der Stopp-Loss fällt, oder am Ausstiegsdatum über dem Einstieg liegt.
  * Meiden: Erfolg, wenn der Schlusskurs das (tiefere) Kursziel erreicht, bevor er den Stopp (höher) erreicht, oder am Ausstiegsdatum
    unter dem Einstieg liegt. Keine Short-Positionen: «Meiden» heisst, den Titel in dieser Zeit nicht zu kaufen bzw. nicht aufzustocken.
"""
from __future__ import annotations

import html
import re
import json
import math
import statistics
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import APP_DATA, CONFIG, UA, load_json, now_iso, today, write_json  # noqa: E402
import begruendung as BG  # noqa: E402
import anreichern as ANR  # noqa: E402
import qualitaet as Q  # noqa: E402


def TERMINE():
    return (load_json(CONFIG / "firmentermine.json", {}) or {}).get("termine") or {}

DATEI = APP_DATA / "wetten.json"
MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]
REGION = {"CH": "Schweiz", "USA": "USA", "Europa": "Europa", "Japan": "Japan", "Uebrige": "Übrige Industrieländer", "EM": "Schwellenländer"}
REGELN = {
    "kaufen": "Erfolg, wenn der Schlusskurs das Kursziel erreicht, bevor er den Stopp-Loss erreicht, oder wenn er am Ausstiegsdatum über dem Einstieg liegt. Sonst Misserfolg.",
    "meiden": "Nur Wetten nach alten Regeln (bis 3.3): Erfolg, wenn der Schlusskurs das tiefere Kursziel erreicht, bevor er den Stopp (höher) erreicht, oder wenn er am Ausstiegsdatum unter dem Einstieg liegt. Sonst Misserfolg. «Meiden» heisst: in dieser Zeit nicht kaufen bzw. nicht aufstocken; es gibt keine Short-Positionen, CFDs oder inversen ETFs.",
    "kurse": "Ausgewertet werden Schlusskurse in Handelswährung (Yahoo Finance), täglich nach US-Börsenschluss. Ziel und Stopp gelten als erreicht, wenn ein Schlusskurs sie berührt; Kursbewegungen während des Tages zählen nicht.",
    "filter": "Seit 3.4 (15.12.2026): nur Kaufen; neue Wetten nur mit Trefferquote ≥ 60 % in der Rückrechnung mit derselben Ziel-/Stopp-/Haltedauer-Logik (B: mindestens 20 Jahre, C: mindestens 30 Fälle), Chance-Risiko ≥ 2 : 1 und positivem Erwartungswert nach rund 0.5 % Kosten; höchstens 5 je Monat bzw. Woche, keine Auffüllung.",
    "rendite": "Rendite einer Kaufen-Wette = Kursänderung vom Einstieg bis zum Ausstieg (bzw. bis Ziel oder Stopp). Bei Meiden wird die vermiedene Kursänderung gezeigt (Kursrückgang = Erfolg).",
}


def arg(name, default=None):
    if name in sys.argv:
        i = sys.argv.index(name)
        return sys.argv[i + 1] if i + 1 < len(sys.argv) and not sys.argv[i + 1].startswith("--") else True
    return default


def safe(sym):
    return sym.replace("^", "_").replace("=", "_").replace("/", "_")


def laden():
    d = load_json(DATEI, None)
    if not d:
        d = {"schema": "anlageideen-wetten-1", "start": today(), "wetten": []}
    d["regeln"] = REGELN
    return d


def speichern(d):
    d["stand"] = today()
    d["erstellt"] = now_iso()
    d["bilanz"] = bilanz(d["wetten"])
    write_json(DATEI, d)


def r2(v):
    return None if v is None else round(v, 2)


def kursrund(p):
    if p is None:
        return None
    if p >= 1000:
        return round(p, 0)
    if p >= 100:
        return round(p, 1)
    if p >= 1:
        return round(p, 2)
    return round(p, 4)


def wilson(k, n, z=1.64):
    if n == 0:
        return 0
    p = k / n
    d = 1 + z * z / n
    c = p + z * z / (2 * n)
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (c - m) / d


def g_news(query, n=3, tage=14):
    url = ("https://news.google.com/rss/search?q=" + urllib.parse.quote(f"{query} when:{tage}d") + "&hl=en&gl=US&ceid=US:en")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=20) as r:
            root = ET.fromstring(r.read())
    except Exception:
        return []
    out = []
    for it in root.iter("item"):
        title = it.findtext("title") or ""
        src = it.findtext("source") or ""
        if src and title.endswith(" - " + src):
            title = title[: -len(" - " + src)]
        try:
            d = parsedate_to_datetime(it.findtext("pubDate")).date().isoformat()
        except Exception:
            d = None
        out.append({"typ": "medien", "text": html.unescape(title.strip()), "quelle": src or "Google News", "datum": d,
                    "url": it.findtext("link")})
        if len(out) >= n:
            break
    return out


NEWS_QUERIES = ["upgrades to buy", "upgrades to outperform", "upgrades to overweight", "upgrades to strong buy",
                "downgrades to sell", "downgrades to underperform", "downgrades to underweight", "downgrades to neutral",
                "downgrades to hold", "downgrades to equal weight", "upgrades to neutral", "upgrades to hold"]
RX_RATING = re.compile(r"^(?P<haus>[A-Z][\w&.'’ -]{1,40}?) (?P<akt>upgrades|downgrades|upgraded|downgraded) (?P<firma>[A-Z0-9][\w&.'’ -]{1,50}?) to (?P<zu>[A-Za-z][A-Za-z -]{1,20}?)(?: from (?P<von>[A-Za-z][A-Za-z -]{1,20}?))?(?:,| -|$)")
STOP = {"inc", "corp", "corporation", "co", "ltd", "plc", "ag", "sa", "se", "nv", "the", "group", "holdings", "holding", "class", "a", "b", "n"}


def norm_tokens(name):
    t = re.sub(r"[^a-z0-9 ]+", " ", (name or "").lower()).split()
    return [x for x in t if x not in STOP]


def analysten_news(titel, tage=7):
    """Analysten-Hoch-/Herabstufungen der letzten Tage aus Schlagzeilen (Google News RSS); Yahoo führt diese Daten verzögert.
    Zuordnung zum Universum nur bei eindeutigem Namenstreffer; jede Meldung behält den Link zur Quelle."""
    index = {}
    for sym, t in titel.items():
        tok = norm_tokens(t["n"])
        if tok:
            index.setdefault(tok[0], []).append((sym, tok))
    gesehen, out = set(), {}
    for q in NEWS_QUERIES:
        for it in g_news(q, 60, tage):
            m = RX_RATING.match(it["text"])
            if not m:
                continue
            ft = norm_tokens(m.group("firma"))
            if not ft or len(ft[0]) < 3:
                continue
            treffer = [(s, tok) for s, tok in index.get(ft[0], []) if len(ft) < 2 or (len(tok) > 1 and tok[1][:4] == ft[1][:4])]
            if len(treffer) != 1:
                continue
            sym = treffer[0][0]
            akt = "up" if m.group("akt").startswith("up") else "down"
            key = (sym, m.group("haus").strip().lower(), akt)
            if key in gesehen:
                continue
            gesehen.add(key)
            out.setdefault(sym, []).append({"d": it["datum"], "haus": m.group("haus").strip(), "akt": akt, "zu": m.group("zu").strip(),
                                            "von": (m.group("von") or "").strip() or None, "url": it["url"], "quelle": it["quelle"], "titel": it["text"]})
        time.sleep(0.5)
    return out


def analysten_struktur(titel, kenn, seit):
    """3.3: Hoch-/Herabstufungen seit «seit» aus strukturierten Quellen (Finviz für US-Titel, sonst Yahoo upgradeDowngradeHistory).
    Bricht Finviz fünfmal in Folge ab, wird für den Rest Yahoo verwendet."""
    import analysten as AN
    out, fehler_folge, n = {}, 0, 0
    for sym, t in titel.items():
        if not gross_genug(t, kenn.get(sym) or {}):
            continue
        liste = None
        if AN.ist_us(sym) and fehler_folge < 5:
            liste = AN.finviz(sym, versuche=2)
            n += 1
            fehler_folge = 0 if liste is not None else fehler_folge + 1
            time.sleep(0.4)
        if liste is None:
            liste = AN.yahoo_ups(sym)
        for u in liste:
            if (u.get("d") or "") >= seit and u.get("akt") in ("up", "down") and u.get("zu"):
                out.setdefault(sym, []).append({"d": u["d"], "haus": u["haus"], "akt": u["akt"], "zu": u["zu"], "von": u.get("von"), "kz": u.get("kz"),
                                                "url": u["url"], "quelle": u["quelle"], "struktur": True,
                                                "titel": f"{u['haus']}: {t['n']} {'hoch' if u['akt'] == 'up' else 'herab'}gestuft auf {u['zu']}"})
    print(f"Analysten strukturiert: {n} Finviz-Abrufe, {sum(len(v) for v in out.values())} Änderungen bei {len(out)} Titeln", flush=True)
    return out


def x_posts(sym):
    xp = load_json(APP_DATA / "x-posts.json", {}) or {}
    out = []
    for p in ((xp.get("posts") or xp.get("titel") or {}).get(sym) or [])[:3]:
        out.append({"typ": "x", "text": p.get("text") or p.get("titel"), "quelle": "X @" + (p.get("autor") or p.get("handle") or ""),
                    "datum": p.get("datum"), "url": p.get("url")})
    return out


def basis():
    uni = load_json(APP_DATA / "universum.json")
    voll = HIER / "cache" / "v3" / "kennzahlen-voll.json"
    kenn = (load_json(voll if voll.exists() else APP_DATA / "kennzahlen.json") or {}).get("werte") or {}
    sais = (load_json(HIER / "cache" / "v3" / "saison.json") or {}).get("werte") or {}
    if not sais:
        raise SystemExit("Keine Saisonstatistik: zuerst python3 updater/marktdaten.py laufen lassen.")
    titel = {t["s"]: t for t in uni["titel"]}
    etfs = {e["s"]: e for e in uni["etfs"]}
    return uni, titel, etfs, kenn, sais


def gross_genug(t, k):
    """Liquiditätsfilter für Einzeltitel-Wetten: ACWI-Gewicht ≥ 0.005 % (rund 4–5 Mrd. USD Streubesitz) oder
    bei SPI-Titeln ausserhalb des ACWI ein Börsenwert ≥ 1 Mrd. CHF."""
    if (t.get("w") or 0) >= 0.005:
        return True
    return t["r"] == "CH" and (k.get("cur") == "CHF") and (k.get("mcap") or 0) >= 1e9


def wochen_vol(sym):
    ch = load_json(APP_DATA / "charts" / f"{safe(sym)}.json", {}) or {}
    w = [c for _, c in (ch.get("w1") or []) if c]
    if len(w) < 20:
        return None
    rets = [math.log(b / a) for a, b in zip(w, w[1:]) if a > 0 and b > 0]
    return statistics.pstdev(rets) * 100 if len(rets) > 10 else None


def letzter_kurs(sym, kenn):
    ch = load_json(APP_DATA / "charts" / f"{safe(sym)}.json", {}) or {}
    reihe = ch.get("d1") or ch.get("w1") or []
    k = kenn.get(sym) or {}
    if k.get("p") and k.get("d"):
        if not reihe or reihe[-1][0] <= k["d"]:
            return k["p"], k["d"], k.get("cur") or ch.get("cur")
    if reihe:
        return reihe[-1][1], reihe[-1][0], ch.get("cur")
    return None, None, None


def monatsende(y, m):
    n = date(y + (m == 12), m % 12 + 1, 1)
    return n - timedelta(days=1)


# ------------------------------------------------------------------ Bereich B
def kalender(sais, mon):
    """Kalendereffekte aus echten Monatsrenditen (S&P 500, SPI-Proxy, ACWI, Schwellenländer, Nebenwerte)."""
    def st(sym, m):
        s = sais.get(sym)
        return (s or {}).get("m", [None] * 12)[m - 1] if s else None

    out = {"monat": MONATE[mon - 1], "indizes": []}
    for sym, name in (("^GSPC", "S&P 500"), ("^SSMI", "SMI"), ("ACWI", "MSCI ACWI (ETF)"), ("EEM", "Schwellenländer (ETF)"), ("IWM", "US-Nebenwerte (Russell 2000)")):
        x = st(sym, mon)
        if x:
            out["indizes"].append({"symbol": sym, "name": name, "n": x["n"], "auf": x["auf"], "mittel": x["mittel"], "median": x["median"],
                                   "von": sais[sym]["von"][:4]})
    # Sell in May: mittlere Monatsrendite Mai–Oktober gegen November–April
    sim = []
    for sym, name in (("^GSPC", "S&P 500"), ("^SSMI", "SMI"), ("ACWI", "MSCI ACWI")):
        s = sais.get(sym)
        if not s:
            continue
        som = [x["mittel"] for i, x in enumerate(s["m"]) if x and 4 <= i <= 9]
        win = [x["mittel"] for i, x in enumerate(s["m"]) if x and (i >= 10 or i <= 3)]
        if som and win:
            sim.append({"name": name, "sommer": round(statistics.mean(som), 2), "winter": round(statistics.mean(win), 2),
                        "von": s["von"][:4]})
    out["sellInMay"] = sim
    # Januar-Effekt: Nebenwerte gegen Grosse im Januar
    a, b = sais.get("IWM"), sais.get("SPY")
    if a and b and a["m"][0] and b["m"][0]:
        ja = dict(a["m"][0]["jahre"])
        jb = dict(b["m"][0]["jahre"])
        jahre = sorted(set(ja) & set(jb))
        besser = sum(1 for j in jahre if ja[j] > jb[j])
        out["januarEffekt"] = {"jahre": len(jahre), "nebenwerteBesser": besser,
                               "mittelDiff": round(statistics.mean(ja[j] - jb[j] for j in jahre), 2) if jahre else None}
    x = st("^GSPC", 12)
    if x:
        out["jahresendrally"] = {"n": x["n"], "auf": x["auf"], "mittel": x["mittel"], "name": "S&P 500 im Dezember"}
    return out


def neu_b(monat=None, ersetzen=False):
    uni, titel, etfs, kenn, sais = basis()
    heute = date.today()
    if monat:
        y, m = map(int, monat.split("-"))
    else:
        y, m = (heute.year + (heute.month == 12), heute.month % 12 + 1)
    mkey = f"{y}-{m:02d}"
    d = laden()
    if any(w["bereich"] == "B" and w.get("periode") == mkey for w in d["wetten"]):
        if not ersetzen:
            print(f"B-Wetten für {mkey} existieren schon (mit --ersetzen neu erzeugen).")
            return d
        d["wetten"] = [w for w in d["wetten"] if not (w["bereich"] == "B" and w.get("periode") == mkey and w["status"] == "geplant")]
    kand = []
    for sym, s in sais.items():
        x = s["m"][m - 1]
        if not x or x["n"] < 10:
            continue
        t, e = titel.get(sym), etfs.get(sym)
        if t:
            k = kenn.get(sym) or {}
            if not gross_genug(t, k):
                continue
            art, name, reg, land = "aktie", t["n"], t["r"], t["l"]
        elif e:
            art, name, reg, land = "etf", e["n"], None, None
        else:
            continue
        kand.append((sym, x, s, art, name, reg, land, None))
    # Rotations-ETFs mit kurzer eigener Historie: Statistik des US-Proxys
    for sym, e in etfs.items():
        p = e.get("proxy")
        if not p or p not in sais:
            continue
        x_eigen = (sais.get(sym) or {}).get("m", [None] * 12)[m - 1]
        if x_eigen and x_eigen["n"] >= 10:
            continue
        x = sais[p]["m"][m - 1]
        if x and x["n"] >= 10:
            kand.append((sym, x, sais[p], "etf", e["n"], None, None, p))
    rows = []
    for sym, x, s, art, name, reg, land, proxy in kand:
        n, auf = x["n"], x["auf"]
        # 3.4: nur noch Kaufen (kein Meiden); Vorfilter Monatsmuster wie bisher
        if x["mittel"] >= 1.0 and x["median"] >= 0.5 and x["vorsprung"] > 0 and auf / n >= 0.7:
            rows.append(("kaufen", wilson(auf, n), sym, x, s, art, name, reg, land, proxy))
    rows.sort(key=lambda r: (-r[1], -abs(r[3]["median"])))
    # 3.4: Qualitätsfilter – Rückrechnung mit derselben Ziel-/Stopp-/Haltedauer-Logik (Tageskurse, ganze Historie)
    vor_n = len(rows)
    geprueft, bestanden, qual, reihen, abgelehnt = 0, [], {}, {}, {}
    for r in rows:
        basis_sym = r[9] or r[2]
        if basis_sym not in qual:
            q, reihe = Q.b_rueckrechnung(basis_sym, m)
            qual[basis_sym], reihen[basis_sym] = q, reihe
        q = qual[basis_sym]
        geprueft += 1
        ok, nein = Q.pruefe(q)
        if ok:
            bestanden.append(r)
        else:
            abgelehnt[r[2]] = nein
    print(f"B {mkey}: {vor_n} Kandidaten mit Monatsmuster, {geprueft} zurückgerechnet, {len(bestanden)} bestehen den Filter")
    sorted_rows_all = list(rows)
    # Reihenfolge: verlässlichste zuerst (untere Grenze der Trefferquote, Wilson 90 %), dann Erwartungswert
    rows = sorted(bestanden, key=lambda r: (-wilson(qual[r[9] or r[2]]["k"], qual[r[9] or r[2]]["n"]), -(qual[r[9] or r[2]]["ev"])))
    gewaehlt, laender, sektoren = [], set(), {}

    def nimm(pred, maxn=1):
        c = 0
        for r in rows:
            if c >= maxn or len(gewaehlt) >= 5:
                break
            if r in gewaehlt or not pred(r):
                continue
            t = titel.get(r[2])
            if t and (t["l"] in laender and t["r"] != "EM"):
                continue
            sek = t["sek"] if t else None
            if sek and sektoren.get(sek, 0) >= 2:
                continue
            gewaehlt.append(r)
            if t:
                laender.add(t["l"])
                sektoren[sek] = sektoren.get(sek, 0) + 1
            c += 1

    nimm(lambda r: r[5] == "etf" and etfs[r[2]].get("bs") in ("sektor", "land", "stil"))  # Rotation
    nimm(lambda r: r[7] == "EM")                     # Schwellenland
    nimm(lambda r: r[7] == "CH")                     # Schweiz
    nimm(lambda r: r[5] == "aktie", 5)               # Rest: beste Einzeltitel, verschiedene Länder
    nimm(lambda r: True, 5)
    ein = monatsende(y - (m == 1), 12 if m == 1 else m - 1)
    aus = monatsende(y, m)
    while aus.weekday() >= 5:
        aus -= timedelta(days=1)
    kal = kalender(sais, m)
    neue = []
    for i, (richt, wl, sym, x, s, art, name, reg, land, proxy) in enumerate(gewaehlt, 1):
        p, pd, cur = letzter_kurs(sym, kenn)
        q = qual[proxy or sym]
        st = Q.b_stufen_jetzt(reihen[proxy or sym], q["haltedauer"])
        if not st:
            print(f"{sym}: keine aktuelle Schwankung berechenbar – übersprungen")
            continue
        ziel, stopp, sig_jetzt = st
        k = kenn.get(sym) or {}
        basis_txt = f"{proxy} (US-Proxy, gleicher Index-Ansatz)" if proxy else sym
        quote = f"{x['auf']} von {x['n']} Jahren" if richt == "kaufen" else f"{x['n'] - x['auf']} von {x['n']} Jahren"
        grund = [
            f"Im {MONATE[m - 1]} {'gestiegen' if richt == 'kaufen' else 'gefallen'} in {quote} ({s['von'][:4]}–{s['bis'][:4]}, Basis {basis_txt}).",
            f"Mittlere Monatsrendite im {MONATE[m - 1]} {x['mittel']:+.1f} % (Median {x['median']:+.1f} %), {x['vorsprung']:+.1f} Prozentpunkte gegenüber dem Durchschnittsmonat.",
        ]
        tags = ["Monatsmuster"]
        if art == "etf" and etfs[sym].get("bs") in ("sektor", "land", "stil"):
            tags.append("Rotation")
            grund.append("Sektor-/Länder-Rotation: Dieser Markt schnitt in diesem Monat historisch besser ab als in seinen übrigen Monaten." if richt == "kaufen"
                         else "Sektor-/Länder-Rotation: Dieser Markt schnitt in diesem Monat historisch schwächer ab als in seinen übrigen Monaten.")
        je = kal.get("januarEffekt") if m == 1 else None
        if je and art == "etf" and "Nebenwerte" in (etfs.get(sym, {}).get("kurz") or "") and \
                ((richt == "kaufen" and je["nebenwerteBesser"] / je["jahre"] >= 0.6) or (richt == "meiden" and je["nebenwerteBesser"] / je["jahre"] <= 0.4)):
            tags.append("Kalendereffekt")
            grund.append(f"Januar-Effekt: US-Nebenwerte schlugen die grossen Titel im Januar in {je['nebenwerteBesser']} von {je['jahre']} Jahren (Russell 2000 gegen S&P 500).")
        ereig = []
        if k.get("zahlen") and k["zahlen"][:7] == mkey:
            ereig.append(f"Quartalszahlen voraussichtlich am {datetime.fromisoformat(k['zahlen']).strftime('%d.%m.%Y')} (Yahoo-Termin, kann sich verschieben).")
            tags.append("Zahlen")
        if k.get("exDiv") and k["exDiv"][:7] == mkey:
            ereig.append(f"Ex-Dividende am {datetime.fromisoformat(k['exDiv']).strftime('%d.%m.%Y')}: Der Kurs sinkt am Ex-Tag um die Dividende (die Statistik enthält Dividenden).")
            tags.append("Dividende")
        grund += ereig
        jahre_reihe = x.get("jahre") or []
        w = {
            "id": f"B-{mkey}-{i}", "bereich": "B", "periode": mkey, "erstellt": today(), "symbol": sym, "name": name, "art": art,
            "region": REGION.get(reg) if reg else ("ETF"), "land": land, "richtung": richt,
            "signal": tags, "haltedauer": f"1 Monat ({MONATE[m - 1]} {y})",
            "einstieg": {"datum": ein.isoformat(), "kurs": None, "cur": cur, "regel": f"Schlusskurs am letzten Handelstag bis {ein.strftime('%d.%m.%Y')} (wird automatisch gesetzt)",
                         "indikativ": kursrund(p), "indikativDatum": pd},
            "zielPct": r2(ziel), "stoppPct": r2(stopp),
            "ziel": None, "stopp": None,
            "ausstieg": aus.isoformat(),
            "trefferquote": {"wert": round(q["quote"]), "k": q["k"], "n": q["n"], "art": "rueckrechnung",
                             "text": f"Rückrechnung {proxy or sym} mit derselben Regel (Einstieg Ende {MONATE[m - 2]}, Ziel = 2 × Stopp, Ausstieg Ende {MONATE[m - 1]}): "
                                     f"Erfolg in {q['k']} von {q['n']} Jahren ({q['von']}–{q['bis']})",
                             "jahre": [[str(j), r_] for j, r_, _ in q["jahre"]], "proxy": proxy,
                             "monatsmuster": {"auf": x["auf"], "n": x["n"], "mittel": x["mittel"], "median": x["median"]}},
            "qualitaet": dict({k_: v_ for k_, v_ in q.items() if k_ != "jahre"}, rrWette=round(ziel / -stopp, 2), sigma=sig_jetzt,
                              satz=Q.satz(q, f"dieselbe Wette im {MONATE[m - 1]} der letzten Jahre")),
            "begruendung": grund,
            "quellen": [{"typ": "daten", "text": f"Monatskurse {basis_txt}, {s['von']} bis {s['bis']}", "quelle": "Yahoo Finance", "datum": today()}],
            "status": "geplant",
        }
        if p:
            w["ziel"] = kursrund(p * (1 + ziel / 100))
            w["stopp"] = kursrund(p * (1 + stopp / 100))
            w["zielIndikativ"] = True
        # 2–3 Sätze mit Fakten, Datum und Quelle (alte Signalzeilen dienen nur als Faktenträger)
        w["fakten"] = BG.fakten_rueckbau(w, kenn)
        ANR.anreichern_wette(w, titel, TERMINE())  # 3.3: Analysten strukturiert, SEC, SIX-Funktion, Firmentermine, Links
        w["regelwerk"] = Q.REGELWERK
        neue.append(w)
    for i, w in enumerate(neue, 1):
        w["id"] = f"B-{mkey}-{i}"
    d["wetten"].extend(neue)
    kal["filter"] = {"kandidaten": vor_n, "geprueft": geprueft, "bestanden": len(bestanden), "gewaehlt": len(neue), "stand": today(),
                     "regel": f"Trefferquote ≥ {Q.MIN_QUOTE:.0f} %, mindestens {Q.MIN_N['B']} Jahre, Chance-Risiko ≥ 2 : 1, Erwartungswert nach {Q.KOSTEN} % Kosten > 0, höchstens {Q.MAX_WETTEN}",
                     "knapp": [{"symbol": r[2], "name": r[6], "quote": (qual[r[9] or r[2]] or {}).get("quote"), "n": (qual[r[9] or r[2]] or {}).get("n"),
                                "ev": (qual[r[9] or r[2]] or {}).get("ev"), "nein": abgelehnt.get(r[2])} for r in
                               sorted([r for r in sorted_rows_all if r[2] in abgelehnt and (qual[r[9] or r[2]] or {}).get("n")],
                                      key=lambda r: -((qual[r[9] or r[2]] or {}).get("quote") or 0))[:5]]}
    d.setdefault("kalender", {})[mkey] = kal
    speichern(d)
    for w in neue:
        qq = w["qualitaet"]
        print(f"{w['id']}: {w['symbol']:10} {w['name'][:34]:34} Ziel {w['zielPct']:+.1f} % Stopp {w['stoppPct']:+.1f} % Treffer {qq['quote']:.0f} % (n={qq['n']}) EV {qq['ev']:+.2f} %")
    if not neue:
        print(f"Keine B-Wette für {mkey} besteht den Qualitätsfilter – bewusst keine Auffüllung.")
    return d


# ------------------------------------------------------------------ Bereich C
def ser_transaktionen(tage=400):
    """SIX-Management-Transaktionen (SER, Art. 56 KR) der letzten Tage, öffentlich über ser-ag.com."""
    out = []
    grenze = int((date.today() - timedelta(days=tage)).strftime("%Y%m%d"))
    for seite in range(0, 40):
        url = f"https://www.ser-ag.com/sheldon/management_transactions/v1/overview.json?pageSize=200&pageNumber={seite}&sortAttribute=byDate"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                j = json.loads(r.read())
        except Exception:
            break
        items = j.get("itemList") or []
        if not items:
            break
        out.extend(items)
        if items[-1].get("transactionDate", 0) < grenze:
            break
        time.sleep(0.4)
    return [x for x in out if x.get("transactionDate", 0) >= grenze]


def tages_reihe(sym):
    f = HIER / "cache" / "v3" / "d1" / (safe(sym) + ".json")
    j = load_json(f, None)
    if not j:
        ch = load_json(APP_DATA / "charts" / f"{safe(sym)}.json", {}) or {}
        return ch.get("d1") or []
    ts = j.get("timestamp") or []
    c = (((j.get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []
    out = []
    for t, v in zip(ts, c):
        if v:
            out.append([datetime.fromtimestamp(t, tz=timezone.utc).date().isoformat(), v])
    return out


def nach10(reihe, datum):
    for i, (dd, c) in enumerate(reihe):
        if dd >= datum:
            if i + 10 < len(reihe):
                return (reihe[i + 10][1] / c - 1) * 100
            return None
    return None


def quote(ev, positiv=True):
    if not ev:
        return None
    k = sum(1 for e in ev if (e > 0) == positiv)
    return {"k": k, "n": len(ev), "wert": round(k / len(ev) * 100)}


def freitag_folgewoche(heute):
    fr = heute + timedelta(days=(4 - heute.weekday()) % 7)
    if heute.weekday() >= 4:
        fr += timedelta(days=7)
    return fr + timedelta(days=7)


def frischer_schluss(sym):
    """Letzter abgeschlossener Tages-Schlusskurs (Yahoo, 5 Tage); ein laufender Handelstag zählt nicht."""
    try:
        from lib import Yahoo
        j = Yahoo(pause=0.2).chart(sym, "5d", "1d")
    except Exception:
        return None
    if not j:
        return None
    meta = j.get("meta") or {}
    ts = j.get("timestamp") or []
    cl = (((j.get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []
    ende = (((meta.get("currentTradingPeriod") or {}).get("regular") or {}).get("end")) or 0
    start = (((meta.get("currentTradingPeriod") or {}).get("regular") or {}).get("start")) or 0
    jetzt = time.time()
    bars = [(t, c) for t, c in zip(ts, cl) if c]
    if bars and start <= bars[-1][0] <= ende and jetzt < ende:
        bars = bars[:-1]  # Handelstag läuft noch
    if not bars:
        return None
    off = meta.get("gmtoffset") or 0
    t, c = bars[-1]
    fak = 0.01 if meta.get("currency") in ("GBp", "GBX", "ZAc", "ILA") else 1.0
    return c * fak, datetime.fromtimestamp(t + off, tz=timezone.utc).date().isoformat(), meta.get("currency")


def neu_c(ersetzen=False):
    uni, titel, etfs, kenn, sais = basis()
    heute = date.today()
    wk = heute.isocalendar()
    wkey = f"{wk[0]}-W{wk[1]:02d}"
    d = laden()
    if any(w["bereich"] == "C" and w.get("periode") == wkey for w in d["wetten"]):
        if not ersetzen:
            print(f"C-Wetten für {wkey} existieren schon (mit --ersetzen neu erzeugen).")
            return d
        d["wetten"] = [w for w in d["wetten"] if not (w["bereich"] == "C" and w.get("periode") == wkey and w["status"] in ("offen", "geplant") and w["einstieg"]["datum"] >= today())] \
            if False else [w for w in d["wetten"] if not (w["bereich"] == "C" and w.get("periode") == wkey)]
    aus = freitag_folgewoche(heute)
    term = load_json(CONFIG / "termine.json", {}) or {}
    fei = set((term.get("boersenfeiertage") or {}).get("XNYS") or []) | set((term.get("boersenfeiertage") or {}).get("XSWX") or [])
    while aus.isoformat() in fei or aus.weekday() >= 5:
        aus -= timedelta(days=1)
    nb = [x for x in (term.get("notenbanken") or []) if heute.isoformat() <= x["datum"] <= aus.isoformat()]
    # 3.4: Haltedauer in Handelstagen (letzter Schlusskurs vor heute bis Ausstieg) – gleich in Wette und Rückrechnung
    letzt = heute - timedelta(days=1)
    while letzt.weekday() >= 5 or letzt.isoformat() in fei:
        letzt -= timedelta(days=1)
    H = Q.handelstage(letzt.isoformat(), aus.isoformat(), fei)
    # Rückrechnungen über das Universum
    os_ev, up_ev, dn_ev, ins_ev = [], [], [], []
    for sym, k in kenn.items():
        if sym not in titel:
            continue
        os_ev += k.get("osEv") or []
        for a, r in k.get("upEv") or []:
            (up_ev if a == "up" else dn_ev).append(r)
        ins_ev += k.get("insEv") or []
    q_os, q_up, q_dn, q_ins = quote(os_ev), quote(up_ev), quote(dn_ev, positiv=False), quote(ins_ev)
    # SIX-Management-Käufe (Rückrechnung mit Tageskursen aus dem Cache)
    ser = ser_transaktionen()
    isin_sym = {t.get("isin"): s for s, t in titel.items() if t.get("isin")}
    ser_ev, ser_neu = [], {}
    g14 = int((heute - timedelta(days=14)).strftime("%Y%m%d"))
    for x in ser:
        sym = isin_sym.get(x.get("ISIN"))
        # nur freie Käufe: keine Vergütungs-/Zuteilungsfälle (Bedingungen oder Beschreibung ausgefüllt), keine Betrags-Platzhalter
        if not sym or x.get("buySellIndicator") != "1" or (x.get("transactionConditions") or "").strip() or (x.get("securityDescription") or "").strip() \
                or (x.get("transactionSize") or 0) <= 1:
            continue
        if (x.get("transactionAmountCHF") or 0) < 100000:
            continue
        dd = str(x["transactionDate"])
        diso = f"{dd[:4]}-{dd[4:6]}-{dd[6:]}"
        r = nach10(tages_reihe(sym), diso)
        if r is not None:
            ser_ev.append(r)
        if x["transactionDate"] >= g14:
            ser_neu.setdefault(sym, []).append({"datum": diso, "chf": x["transactionAmountCHF"], "firma": x.get("notificationSubmitter"),
                                                "funktion": x.get("obligorFunctionCode")})
    q_ser = quote(ser_ev)
    sig_q, _ = c_signal_rueckrechnungen(titel, kenn, H, ser)
    print("C-Rückrechnung (Haltedauer " + str(H) + " Handelstage): " + "; ".join(
        f"{t_}: {q_.get('quote')} % (n={q_['n']}, EV {q_.get('ev')}) {'ok' if q_['bestanden'] else 'nein'}" for t_, q_ in sig_q.items()))
    g7 = (heute - timedelta(days=7)).isoformat()
    g14i = (heute - timedelta(days=14)).isoformat()
    kand = {}
    extra_quellen = {}
    struktur = analysten_struktur(titel, kenn, g7)
    news_ups = analysten_news(titel)  # nur noch Ersatz (Schlagzeilen), wenn die strukturierten Quellen nichts liefern
    print(f"Analysten-Schlagzeilen (Ersatz, 7 Tage, zugeordnet): {sum(len(v) for v in news_ups.values())} bei {len(news_ups)} Titeln")

    def add(sym, typ, richt, staerke, text, q, quelle=None):
        kand.setdefault(sym, []).append({"typ": typ, "richtung": richt, "staerke": staerke, "text": text, "q": q, "quelle": quelle})

    for sym, k in kenn.items():
        t = titel.get(sym)
        if not t or not gross_genug(t, k):
            continue
        inf = load_json(APP_DATA / "info" / f"{safe(sym)}.json", {}) or {}
        pot = (k["kz"] / k["p"] - 1) * 100 if k.get("kz") and k.get("p") and (k.get("anz") or 0) >= 3 else None
        # Analysten (Schlagzeilen der letzten 7 Tage; Rückrechnung mit der Yahoo-Historie)
        for richt, akt, q in (("kaufen", "up", q_up), ("meiden", "down", q_dn)):
            us = [u for u in struktur.get(sym, []) if u["akt"] == akt and u["d"] >= g7] or \
                [u for u in news_ups.get(sym, []) if u["akt"] == akt and u.get("d") and u["d"] >= g7]
            if us:
                haeuser = sorted({u["haus"] for u in us})
                txt = "; ".join(f"{u['haus']} {'hebt' if akt == 'up' else 'senkt'} auf «{u['zu']}»" + (f" (von «{u['von']}»)" if u.get("von") else "") +
                                f" am {datetime.fromisoformat(u['d']).strftime('%d.%m.')}" for u in us[:3])
                herkunft = (us[0]["quelle"] + " (strukturiert)") if us[0].get("struktur") else \
                    "Schlagzeilen über Google News (Ersatzquelle): " + ", ".join(sorted({u['quelle'] for u in us[:3]}))
                add(sym, "analysten", richt, min(2.0, 1.0 * len(haeuser)), txt, q, herkunft)
                for u in us[:3]:
                    extra_quellen.setdefault(sym, []).append({"typ": "medien", "text": u["titel"], "quelle": u["quelle"], "datum": u["d"], "url": u["url"]})
        # Insider USA (SEC Form 4 via Yahoo)
        kaeufe = [i for i in inf.get("insider") or [] if i.get("art") == "kauf" and i.get("d") and i["d"] >= g14i]
        summe = sum(i.get("wert") or 0 for i in kaeufe)
        if kaeufe and summe >= 250000:
            txt = "; ".join(f"{i.get('wer')} ({i.get('rolle') or 'Insider'}) kauft für {i['wert'] / 1e6:.2f} Mio. {k.get('cur') or ''} am {datetime.fromisoformat(i['d']).strftime('%d.%m.')}"
                            for i in kaeufe[:3] if i.get("wert"))
            add(sym, "insider", "kaufen", 2.0 if summe >= 1e6 else 1.5, txt, q_ins, "SEC Form 4 (über Yahoo Finance)")
        if sym in ser_neu:
            tot = sum(x["chf"] for x in ser_neu[sym])
            add(sym, "insider", "kaufen", 2.0 if tot >= 1e6 else 1.5,
                f"Management-Kauf gemeldet bei SIX: {len(ser_neu[sym])} Transaktion(en), zusammen CHF {tot / 1e6:.2f} Mio. (letzte am {datetime.fromisoformat(ser_neu[sym][0]['datum']).strftime('%d.%m.')})",
                q_ser, "SIX Exchange Regulation, Management-Transaktionen")
        # Überverkauft (gemessen, keine Charttechnik-Prognose)
        if k.get("rsi") is not None and k["rsi"] < 30 and (k.get("dd") or 0) <= -15 and (k.get("mittel") or 9) <= 2.5 and (k.get("anz") or 0) >= 5 and pot is not None and pot >= 15:
            add(sym, "ueberverkauft", "kaufen", 1.0,
                f"Stark überverkauft: RSI 14 bei {k['rsi']:.0f}, {abs(k['dd']):.0f} % unter dem 52-Wochen-Hoch; Analysten weiter positiv (Konsens {k['mittel']:.1f}, {k['anz']} Analysten, Kursziel {pot:+.0f} %).",
                q_os, "Berechnet aus Yahoo-Tageskursen und -Analystendaten")
        # Quartalszahlen im Haltezeitraum
        z = k.get("zahlen")
        if z and heute.isoformat() <= z <= aus.isoformat():
            eps = [e for e in inf.get("eps") or [] if e.get("ueberr") is not None][-4:]
            beats = sum(1 for e in eps if e["ueberr"] > 0)
            if len(eps) == 4:
                mu = statistics.mean(e["ueberr"] for e in eps) * 100
                qz = {"k": beats, "n": 4, "wert": beats * 25, "art": "zahlen"}
                zt = datetime.fromisoformat(z).strftime("%d.%m.%Y")
                if beats >= 4 and mu >= 3 and (k.get("mittel") or 9) <= 2.3:
                    add(sym, "zahlen", "kaufen", 1.0, f"Quartalszahlen am {zt}; Gewinnschätzungen in {beats} von 4 Quartalen übertroffen (im Mittel {mu:+.0f} %).", qz, "Yahoo Finance (Termine, Gewinnhistorie)")
                elif beats <= 1 and (k.get("mittel") or 0) >= 2.8:
                    add(sym, "zahlen", "meiden", 1.0, f"Quartalszahlen am {zt}; Gewinnschätzungen nur in {beats} von 4 Quartalen übertroffen.",
                        {"k": 4 - beats, "n": 4, "wert": (4 - beats) * 25, "art": "zahlen"}, "Yahoo Finance (Termine, Gewinnhistorie)")
    rows = []
    c_kand, c_ohne = 0, 0
    for sym, sigs in kand.items():
        pro = sum(s["staerke"] for s in sigs if s["richtung"] == "kaufen")
        contra = sum(s["staerke"] for s in sigs if s["richtung"] == "meiden")
        richt = "kaufen" if pro >= contra else "meiden"
        netto = abs(pro - contra)
        if netto < 1.0 or richt != "kaufen":  # 3.4: nur noch Kaufen
            continue
        c_kand += 1
        gute = [s for s in sigs if s["richtung"] == "kaufen" and sig_q.get(s["typ"], {}).get("bestanden")]
        if not gute:  # 3.4: kein Kaufsignal mit bestandener Rückrechnung
            c_ohne += 1
            continue
        haupt = max(gute, key=lambda s: (s["staerke"], sig_q[s["typ"]].get("quote") or 0))
        typen = {s["typ"] for s in sigs if s["richtung"] == richt}
        rows.append((netto + 0.25 * (len(typen) - 1), richt, sym, sigs, haupt))
    rows.sort(key=lambda r: (-r[0], -((r[4]["q"] or {}).get("wert") or 0)))
    # Auswahl: Vielfalt der Auslöser (je Signaltyp zuerst der stärkste Kandidat), höchstens 2 je Region, ein klares
    # «Meiden» (z. B. Herabstufung auf Verkaufen), wenn vorhanden; danach nach Stärke auffüllen.
    gew, proReg = [], {}

    def passt(r):
        t = titel[r[2]]
        return r not in gew and proReg.get(t["r"], 0) < 2

    def nimm(r):
        gew.append(r)
        t = titel[r[2]]
        proReg[t["r"]] = proReg.get(t["r"], 0) + 1

    for typ in ("insider", "analysten", "ueberverkauft", "zahlen"):
        r = next((r for r in rows if r[4]["typ"] == typ and r[1] == "kaufen" and passt(r)), None)
        if r and len(gew) < 5:
            nimm(r)
    for r in rows:
        if len(gew) >= 5:
            break
        if passt(r):
            nimm(r)
    neue = []
    tw = ((aus - heute).days + 1) / 7
    for i, (score, richt, sym, sigs, haupt) in enumerate(gew, 1):
        t = titel[sym]
        k = kenn.get(sym) or {}
        p, pd, cur = letzter_kurs(sym, kenn)
        fr = frischer_schluss(sym)
        if fr and (not pd or fr[1] >= pd):
            p, pd = fr[0], fr[1]
        st = Q.c_stufen_jetzt(tages_reihe(sym), H)
        if not st:
            print(f"{sym}: keine Schwankung berechenbar – übersprungen")
            continue
        ziel, stopp, sig_jetzt = st
        vol = sig_jetzt / math.sqrt(max(1, H) / 5)
        grund = [s["text"] for s in sigs if s["richtung"] == richt]
        gegen = [s["text"] for s in sigs if s["richtung"] != richt]
        if gegen:
            grund.append("Gegenargument: " + "; ".join(gegen))
        reg_nb = {"USA": "Fed", "Europa": "EZB", "Japan": "BoJ", "CH": "SNB"}
        for x in nb:
            if x["bank"] == reg_nb.get(t["r"]) or (x["bank"] == "BoE" and t["l"] == "Grossbritannien") or (x["bank"] == "EZB" and t["r"] == "Europa"):
                grund.append(f"Termin der Woche: Zinsentscheid {x['bank']} am {datetime.fromisoformat(x['datum']).strftime('%d.%m.%Y')} kann den Markt bewegen.")
        q = haupt["q"] or {}
        sq = sig_q[haupt["typ"]]
        qart = {"analysten": "Rückrechnung Analysten-Änderungen", "insider": "Rückrechnung Insider-Käufe", "ueberverkauft": "Rückrechnung überverkaufte Titel",
                "zahlen": "Gewinnschätzungen übertroffen"}[haupt["typ"]]
        if haupt["typ"] == "zahlen":
            qtext = f"Gewinnschätzung in {q.get('k')} von {q.get('n')} Quartalen übertroffen" if richt == "kaufen" else f"Gewinnschätzung in {q.get('k')} von {q.get('n')} Quartalen verfehlt"
        elif q:
            qtext = f"{qart}: in {q['k']} von {q['n']} Fällen {'stieg' if richt == 'kaufen' else 'fiel'} der Kurs in den 10 Handelstagen danach (alle Titel des Universums, letzte 12 Monate)"
        else:
            qtext = "keine Rückrechnung verfügbar"
        quellen = [{"typ": "daten", "text": s["text"][:140], "quelle": s.get("quelle") or "", "datum": today()} for s in sigs if s["richtung"] == richt]
        quellen += extra_quellen.get(sym, [])
        quellen += g_news(f'"{t["n"]}" stock', 3)
        quellen += x_posts(sym)
        w = {
            "id": f"C-{wkey}-{i}", "bereich": "C", "periode": wkey, "erstellt": today(), "symbol": sym, "name": t["n"], "art": "aktie",
            "region": REGION.get(t["r"]), "land": t["l"], "richtung": richt,
            "signal": sorted({s["typ"] for s in sigs if s["richtung"] == richt}), "haltedauer": f"bis {aus.strftime('%d.%m.%Y')} (rund {round(tw)} Wochen)",
            "einstieg": {"datum": pd, "kurs": kursrund(p), "cur": cur, "regel": f"Letzter Schlusskurs vor Veröffentlichung ({datetime.fromisoformat(pd).strftime('%d.%m.%Y') if pd else 'keine Daten'})"},
            "zielPct": r2(ziel), "stoppPct": r2(stopp),
            "ziel": kursrund(p * (1 + ziel / 100)) if p else None, "stopp": kursrund(p * (1 + stopp / 100)) if p else None,
            "ausstieg": aus.isoformat(),
            "trefferquote": {"wert": round(sq["quote"]), "k": sq["k"], "n": sq["n"], "art": haupt["typ"],
                             "text": f"{qart} mit derselben Regel (Stopp = 1.5 × Schwankung, Ziel = 2 × Stopp, {H} Handelstage): Erfolg in {sq['k']} von {sq['n']} Fällen "
                                     "(Titel des Universums, letzte 12 Monate)"},
            "qualitaet": dict({k_: v_ for k_, v_ in sq.items() if k_ not in ("bestanden", "nein")}, rrWette=round(ziel / -stopp, 2), sigma=sig_jetzt,
                              satz=Q.satz(sq, {"analysten": "eine Analysten-Hochstufung", "insider": "ein Insider-Kauf", "ueberverkauft": "ein stark überverkaufter Titel"}.get(haupt["typ"], "dieses Signal"))),
            "regelwerk": Q.REGELWERK,
            "begruendung": grund, "quellen": quellen, "status": "offen" if p else "keine Daten",
            "volWoche": round(vol, 2),
        }
        w["fakten"] = BG.fakten_rueckbau(w, kenn)
        ANR.anreichern_wette(w, titel, TERMINE())  # 3.3: Analysten strukturiert, SEC, SIX-Funktion, Firmentermine, Links
        neue.append(w)
    for i, w in enumerate(neue, 1):
        w["id"] = f"C-{wkey}-{i}"
    d["wetten"].extend(neue)
    d.setdefault("wochen", {})[wkey] = {
        "notenbanken": nb, "rueckrechnung": {"ueberverkauft": q_os, "hochstufung": q_up, "herabstufung": q_dn, "insiderUSA": q_ins, "managementSIX": q_ser},
        "kandidaten": len(rows), "erstellt": today(),
        "filter": {"kandidaten": c_kand, "ohneBestandenesSignal": c_ohne, "bestanden": len(rows), "gewaehlt": len(neue), "haltedauer": H,
                   "signale": {t_: {x_: q_.get(x_) for x_ in ("n", "k", "quote", "mittel", "ev", "bestanden", "nein")} for t_, q_ in sig_q.items()},
                   "regel": f"Trefferquote ≥ {Q.MIN_QUOTE:.0f} %, mindestens {Q.MIN_N['C']} Fälle, Chance-Risiko ≥ 2 : 1, Erwartungswert nach {Q.KOSTEN} % Kosten > 0, höchstens {Q.MAX_WETTEN}"},
    }
    speichern(d)
    for w in neue:
        print(f"{w['id']}: {w['richtung']:6} {w['symbol']:10} {w['name'][:30]:30} {','.join(w['signal'])} Treffer {w['trefferquote']['wert']}% ({w['trefferquote']['text'][:60]})")
    if len(neue) < 5:
        print(f"Hinweis: nur {len(neue)} Wetten bestehen den Qualitätsfilter (keine Auffüllung mit schwächeren Wetten).")
    return d


# ------------------------------------------------------------------ 3.4: Rückrechnung der C-Signale mit Ziel/Stopp-Logik
def c_signal_rueckrechnungen(titel, kenn, H, ser=None, nur_gross=True):
    """Je Kaufsignal alle Fälle der letzten rund 12 Monate im Universum, simuliert mit derselben Regel wie die Wette
    (Einstieg Schlusskurs am Signaltag, Stopp = 1.5 × Schwankung über H Tage, Ziel = 2 × Stopp, Ausstieg nach H Handelstagen)."""
    from marktdaten import rsi_serie
    ev = {"analysten": [], "insider": [], "ueberverkauft": [], "zahlen": []}
    reihen = {}
    for sym, t in titel.items():
        k = kenn.get(sym) or {}
        if nur_gross and not gross_genug(t, k):
            continue
        r = tages_reihe(sym)
        if len(r) < 80:
            continue
        reihen[sym] = r
        inf = load_json(APP_DATA / "info" / f"{safe(sym)}.json", {}) or {}
        for u in inf.get("ups") or []:
            if u.get("akt") == "up" and u.get("d"):
                ev["analysten"].append((sym, u["d"]))
        for i in inf.get("insider") or []:
            if i.get("art") == "kauf" and i.get("d") and (i.get("wert") or 0) >= 250000:
                ev["insider"].append((sym, i["d"]))
        closes = [c for _, c in r]
        rs = rsi_serie(closes)
        for j in range(15, len(closes)):
            if rs[j] is not None and rs[j] < 30 and (rs[j - 1] is None or rs[j - 1] >= 30):
                hoch = max(closes[max(0, j - 250):j + 1])
                if (closes[j] / hoch - 1) * 100 <= -15:
                    ev["ueberverkauft"].append((sym, r[j][0]))
    isin_sym = {t.get("isin"): s for s, t in titel.items() if t.get("isin")}
    for x in ser or []:
        sym = isin_sym.get(x.get("ISIN"))
        if not sym or sym not in reihen or x.get("buySellIndicator") != "1" or (x.get("transactionConditions") or "").strip() \
                or (x.get("securityDescription") or "").strip() or (x.get("transactionSize") or 0) <= 1 or (x.get("transactionAmountCHF") or 0) < 100000:
            continue
        dd = str(x["transactionDate"])
        ev["insider"].append((sym, f"{dd[:4]}-{dd[4:6]}-{dd[6:]}"))
    out = {}
    for typ, e in ev.items():
        q = Q.c_rueckrechnung(e, reihen, H)
        ok, nein = Q.pruefe(q)
        q["bestanden"], q["nein"] = ok, nein
        out[typ] = q
    return out, reihen


# ------------------------------------------------------------------ Auswertung (täglich)
def reihe_fuer(sym):
    ch = load_json(APP_DATA / "charts" / f"{safe(sym)}.json", {}) or {}
    return ch.get("d1") or ch.get("w1") or []


def auswerten(d=None, schreiben=True):
    d = d or laden()
    heute = today()
    geaendert = 0
    for w in d["wetten"]:
        if w["status"] not in ("geplant", "offen"):
            continue
        reihe = reihe_fuer(w["symbol"])
        if not reihe:
            continue
        e = w["einstieg"]
        if w["status"] == "geplant":
            if heute < e["datum"] or reihe[-1][0] <= e["datum"]:
                # Kurs am Einstiegstag liegt erst vor, wenn ein späterer Schlusskurs existiert oder der Tag vorbei ist
                if not (heute > e["datum"] and reihe[-1][0] >= e["datum"]):
                    continue
            vor = [x for x in reihe if x[0] <= e["datum"]]
            if not vor:
                continue
            e["kurs"], e["festDatum"] = kursrund(vor[-1][1]), vor[-1][0]
            w["ziel"] = kursrund(e["kurs"] * (1 + w["zielPct"] / 100))
            w["stopp"] = kursrund(e["kurs"] * (1 + w["stoppPct"] / 100))
            w.pop("zielIndikativ", None)
            w["status"] = "offen"
            geaendert += 1
        ek = e["kurs"]
        if not ek:
            continue
        start = e.get("festDatum") or e["datum"]
        danach = [x for x in reihe if x[0] > start]
        kauf = w["richtung"] == "kaufen"
        ende = None
        for dd, c in danach:
            if dd > w["ausstieg"]:
                break
            if kauf and c >= w["ziel"]:
                ende = ("ziel", dd, c, True)
            elif kauf and c <= w["stopp"]:
                ende = ("stopp", dd, c, False)
            elif not kauf and c <= w["ziel"]:
                ende = ("ziel", dd, c, True)
            elif not kauf and c >= w["stopp"]:
                ende = ("stopp", dd, c, False)
            if ende:
                break
        if not ende:
            bis = [x for x in danach if x[0] <= w["ausstieg"]]
            fertig = (reihe[-1][0] >= w["ausstieg"]) or (heute > (date.fromisoformat(w["ausstieg"]) + timedelta(days=3)).isoformat())
            if fertig and bis:
                dd, c = bis[-1]
                ende = ("ablauf", dd, c, (c > ek) if kauf else (c < ek))
        letzt = danach[-1] if danach else None
        if letzt:
            w["aktuell"] = {"datum": letzt[0], "kurs": kursrund(letzt[1]), "pct": round((letzt[1] / ek - 1) * 100, 2)}
        if ende:
            art, dd, c, ok = ende
            w["status"] = "abgeschlossen"
            pct = (c / ek - 1) * 100
            w["ergebnis"] = {"art": art, "datum": dd, "kurs": kursrund(c), "kursPct": round(pct, 2), "erfolg": ok,
                             "rendite": round(pct if kauf else -pct, 2)}
            geaendert += 1
    if schreiben:
        speichern(d)
    print(f"Wetten ausgewertet: {geaendert} Änderungen, offen {sum(1 for w in d['wetten'] if w['status'] == 'offen')}, geplant {sum(1 for w in d['wetten'] if w['status'] == 'geplant')}")
    return d


def bilanz(wetten):
    out = {}
    for ber in ("B", "C", "alle"):
        ws = [w for w in wetten if (ber == "alle" or w["bereich"] == ber)]
        fertig = [w for w in ws if w["status"] == "abgeschlossen"]
        erf = [w for w in fertig if w["ergebnis"]["erfolg"]]
        out[ber] = {"total": len(ws), "abgeschlossen": len(fertig), "erfolge": len(erf),
                    "quote": round(len(erf) / len(fertig) * 100) if fertig else None,
                    "mittelRendite": round(statistics.mean(w["ergebnis"]["rendite"] for w in fertig), 2) if fertig else None,
                    "offen": sum(1 for w in ws if w["status"] in ("offen", "geplant"))}
    return out


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "auswerten"
    if cmd in ("neu-b", "neu-c"):
        # 3.5 (Entscheid 16.12.2026): keine neuen Wetten in B und C. Die Rückrechnung analyse36 (115 Regeln, 2015–11.2026, CHF,
        # nach Kosten) fand kein Signal, das Buy-and-hold schlägt. Laufende Wetten werden weiter ausgewertet (Bilanz).
        print(f"{cmd}: seit 3.5 abgeschaltet – keine neuen Wetten in B und C (kein Signal hat den Test bestanden). Nur Auswertung.")
        auswerten()
    else:
        auswerten()
