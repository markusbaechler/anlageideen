"""Begründungen für die Wetten B und C: 2–3 Sätze aus gespeicherten Fakten (keine erfundenen Zahlen).

Jede Wette erhält
  fakten          Liste strukturierter Fakten (Typ, Werte, Datum, Quelle), aus denen die Sätze entstehen
  begruendung     2–3 deutsche Sätze: Ereignis mit Zahl, Datum und Quelle, dann warum es für den Kurs zählt
  begruendungQ    pro Satz der Index der Quelle in quellen (oder None)
Fehlt ein Fakt, fällt der Satz weg – es gibt keine Füllsätze. Zahlen kommen nur aus den Fakten, der Trefferquote
(Rückrechnung) und den Jahresrenditen der Wette; ein paar feste Methodenzahlen (RSI 14, 52 Wochen, 10 Handelstage,
12 Monate, 4 Quartale, Skala 1–5) sind in METHODE aufgezählt und werden von den Tests geprüft.

Aufruf:  python3 updater/begruendung.py neu      Begründungen der laufenden und geplanten Wetten neu schreiben
         (Einstieg, Ziel, Stopp, Daten und Ergebnisse bleiben unverändert; die Bilanz ändert sich nicht.)
"""
from __future__ import annotations

import json
import re
import statistics
import sys
from datetime import datetime
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import APP_DATA, load_json, today, write_json  # noqa: E402

MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]
METHODE = [1, 4, 5, 10, 12, 14, 52]
SER_URL = "https://www.ser-ag.com/en/resources/notifications-market-participants/management-transactions.html"
NB_URL = {
    "Fed": "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    "EZB": "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html",
    "BoJ": "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm",
    "BoE": "https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates",
    "SNB": "https://www.snb.ch/en/the-snb/mandates-goals/monetary-policy/decisions",
}
SIX_FUNKTION = {"1": "ein exekutives Mitglied des Verwaltungsrats oder der Geschäftsleitung", "2": "ein nicht exekutives Mitglied des Verwaltungsrats",
                "unbekannt": "eine meldepflichtige Person (Funktion unbekannt)"}
NB_NAME = {"Fed": "die US-Notenbank Fed", "EZB": "die EZB", "BoJ": "die Bank of Japan", "BoE": "die Bank of England", "SNB": "die SNB"}
ROLLE = {"director": "Verwaltungsrat", "officer": "Geschäftsleitungsmitglied", "chief executive officer": "CEO", "ceo": "CEO",
         "chief financial officer": "Finanzchef", "cfo": "Finanzchef", "president": "Präsident", "chairman": "Präsident des Verwaltungsrats",
         "beneficial owner": "Grossaktionär", "10% owner": "Grossaktionär"}
# Mechanik eines Monatsmusters ohne Zahlen (nur wo ein bekannter Grund existiert)
MONAT_GRUND = {
    1: ("Zu Jahresbeginn fliesst oft neues Geld in die Märkte (Pensionskassen, Boni, neue Jahresbudgets der Fonds), und Titel, "
        "die im Dezember aus Steuergründen verkauft wurden, werden zurückgekauft."),
    4: "Im April zahlen viele Firmen Dividenden aus, und ein Teil davon wird wieder angelegt.",
    9: "Der September ist oft schwach, weil Fonds nach der Sommerpause Positionen abbauen und Firmen vorsichtige Ausblicke geben.",
    11: "Ab November beginnt die saisonal stärkere Winterhälfte; Fonds bauen vor dem Jahresende Positionen in Gewinnern auf.",
    12: "Im Dezember stützen Dividendenzahlungen und das Herausputzen der Fonds-Portfolios zum Jahresende («Window Dressing») viele Kurse.",
}
MONAT_GRUND_ALLG = "Wiederkehrende Monatsmuster entstehen oft durch feste Termine wie Quartalszahlen, Dividenden oder die Budgetzyklen grosser Anleger."
MONAT_GRUND_MEIDEN = ("Ein Titel, der im gleichen Monat immer wieder fällt, leidet oft unter wiederkehrenden Terminen "
                      "(Zahlen, Ausblick, Dividendenabschlag) oder Gewinnmitnahmen.")


# ------------------------------------------------------------------ Formatierung
def zahl(v, nd=1):
    s = f"{abs(v):,.{nd}f}".replace(",", "’")
    return ("−" if v < 0 and round(abs(v), nd) != 0 else "") + s


def proz(v, nd=1, vorzeichen=True):
    return ("+" if vorzeichen and v > 0 and round(v, nd) != 0 else "") + zahl(v, nd) + " %"


def tag(iso):
    return datetime.fromisoformat(iso[:10]).strftime("%d.%m.%Y")


SUFFIX = re.compile(r"[ ,]+(AG|SA|S\.A\.|N\.V\.|NV|Inc\.?|Corp\.?|Corporation|Ltd\.?|Limited|plc|PLC|Co\.,? Ltd\.?|Co\.?|Holdings?|S\.p\.A\.|SE|N|Incorporated)$")


def firma(w):
    inf = load_json(APP_DATA / "info" / f"{safe(w['symbol'])}.json", {}) or {}
    n = inf.get("name") or w.get("name") or w["symbol"]
    for _ in range(3):
        n2 = SUFFIX.sub("", n).strip(" ,")
        if n2 == n:
            break
        n = n2
    return n


def safe(sym):
    return re.sub(r"[\^=/]", "_", sym)


def person(wer):
    """Yahoo liefert «NACHNAME VORNAME M» – daraus «Vorname M. Nachname»."""
    teile = [t for t in (wer or "").split() if t]
    if len(teile) < 2:
        return (wer or "").title()
    nach, vor = teile[0], teile[1:]
    vor = [(t + "." if len(t) == 1 else t.title()) for t in vor]
    return " ".join(vor + [nach.title()])


def rolle(r):
    return ROLLE.get((r or "").strip().lower(), "Insider")


# ------------------------------------------------------------------ Quellen
def quelle_index(w, url, text, quelle, datum=None):
    qs = w.setdefault("quellen", [])
    for i, q in enumerate(qs):
        if q.get("url") == url:
            return i
    q = {"typ": "daten", "text": text, "quelle": quelle, "datum": datum or today(), "url": url}
    qs.append(q)
    return len(qs) - 1


def yahoo(sym, teil=""):
    return f"https://finance.yahoo.com/quote/{sym}/{teil}"


# ------------------------------------------------------------------ Statistik aus den Jahresrenditen der Wette
def saison_werte(jahre, richtung):
    rs = [(str(j), float(r)) for j, r in jahre if r is not None]
    if not rs:
        return None
    vals = [r for _, r in rs]
    schlecht = min(rs, key=lambda x: x[1]) if richtung == "kaufen" else max(rs, key=lambda x: x[1])
    return {"median": round(statistics.median(vals), 1), "mittel": round(statistics.mean(vals), 1),
            "schlechtJahr": schlecht[0], "schlecht": schlecht[1], "von": rs[0][0], "bis": rs[-1][0]}


# ------------------------------------------------------------------ Sätze
def saetze(w):
    """Gibt [(satz, quellenIndex|None), ...] zurück (2–3 Sätze), nur aus w['fakten'], w['trefferquote'] und den Jahresrenditen."""
    f = {x["typ"]: x for x in w.get("fakten") or []}
    tq = w.get("trefferquote") or {}
    n_ = firma(w)
    out = []
    if w["bereich"] == "B":
        s = f.get("saison")
        if not s or not tq.get("n"):
            return out
        sw = saison_werte(tq.get("jahre") or [], w["richtung"])
        mon = MONATE[int(w["periode"][5:]) - 1]
        k, n = tq["k"], tq["n"]
        qi = quelle_index(w, yahoo(s.get("basis") or w["symbol"], "history/"), f"Monatskurse {s.get('basis') or w['symbol']} (Historie)", "Yahoo Finance")
        wer = f"Gemessen am US-Pendant {s['proxy']} " if s.get("proxy") else ""
        subj = "der Sektor" if s.get("proxy") else n_
        verb = "stieg" if w["richtung"] == "kaufen" else "fiel"
        t = (f"{wer}{verb} {subj}" if wer else f"{n_} {verb}") + f" im {mon} in {k} der letzten {n} Jahre"
        if tq.get("art") == "rueckrechnung":  # 3.4: Rückrechnung mit derselben Ziel-/Stopp-Regel
            t = ((f"{wer}wäre" if wer else f"Bei {n_} wäre") + f" dieselbe Wette – Einstieg Ende Vormonat, Ziel doppelt so weit weg wie der Stopp, "
                 f"Ausstieg Ende {mon} – in {k} der letzten {n} Jahre aufgegangen")
        if sw:
            t += f" ({sw['von']}–{sw['bis']}), im Median um {proz(sw['median'])} (Mittel {proz(sw['mittel'])})"
            t += (f"; das schwächste Jahr war {sw['schlechtJahr']} mit {proz(sw['schlecht'])}." if w["richtung"] == "kaufen"
                  else f"; im besten Jahr waren es {proz(sw['schlecht'])} ({sw['schlechtJahr']}).")
        else:
            t += "."
        out.append((t, qi))
        m = int(w["periode"][5:])
        if f.get("zahlen"):
            z = f["zahlen"]
            qz = quelle_index(w, yahoo(w["symbol"]), f"Termine {w['symbol']}", "Yahoo Finance", z.get("stand"))
            out.append((f"Am {tag(z['datum'])} legt {n_} voraussichtlich Quartalszahlen vor (Termin laut Yahoo Finance, kann sich verschieben); "
                        "solche Termine können das Muster verstärken oder brechen.", qz))
        elif f.get("exdiv"):
            z = f["exdiv"]
            qz = quelle_index(w, yahoo(w["symbol"]), f"Termine {w['symbol']}", "Yahoo Finance", z.get("stand"))
            out.append((f"Am {tag(z['datum'])} ist Ex-Dividende-Tag: Viele Anleger kaufen vorher, um die Dividende zu erhalten; "
                        "am Ex-Tag sinkt der Kurs um den Dividendenbetrag (in der Statistik eingerechnet).", qz))
        elif f.get("termin"):
            z = f["termin"]
            qz = quelle_index(w, z["url"], z.get("quelle") or "Firmentermine", z.get("quelle") or "", z.get("abgerufen"))
            if z.get("art") == "frist":
                out.append((f"Bis {tag(z['datum'])} muss {n_} {z['was']} melden ({z['regel']}; im Vorjahr am {tag(z['vorjahr'])}) – "
                            "eine starke Zahl kann das Muster stützen, eine schwache es brechen.", qz))
            elif z.get("art") == "keiner":
                out.append((f"Für den {mon} hat {n_} keinen Firmentermin angekündigt (Stand {tag(z['abgerufen'])}); der nächste ist am "
                            f"{tag(z['naechster'])} ({z['naechsterText']}) – das Muster hängt also an keinem bekannten Termin.", qz))
            else:
                out.append((f"Am {tag(z['datum'])} steht bei {n_} ein Termin an ({z.get('was') or 'Firmentermin'}); er kann das Muster verstärken oder brechen.", qz))
        elif f.get("rotation") and f["rotation"].get("vorsprung") is not None:
            v = f["rotation"]["vorsprung"]
            out.append((f"Im {mon} lag {'der Sektor' if s.get('proxy') or w['art'] == 'etf' else n_} im Mittel {zahl(abs(v))} Prozentpunkte "
                        f"{'über' if v > 0 else 'unter'} dem Durchschnittsmonat – ein Hinweis, dass Anleger zu dieser Zeit regelmässig "
                        f"{'in diesen Bereich' if v > 0 else 'aus diesem Bereich'} umschichten.", qi))
        else:
            out.append(((MONAT_GRUND.get(m) or MONAT_GRUND_ALLG) if w["richtung"] == "kaufen" else MONAT_GRUND_MEIDEN, None))
        if n - k > 0:
            out.append((f"Eine Garantie ist das nicht: In {n - k} der {n} Jahre ging die Rechnung nicht auf.", None))
        return out[:3]

    # Bereich C
    rq = ""
    if tq.get("k") is not None and tq.get("n"):
        verb = "stieg" if w["richtung"] == "kaufen" else "fiel"
        rq = (f"in unserer Rückrechnung (alle Titel, letzte 12 Monate) {verb} der Kurs danach in {zahl(tq['k'], 0)} von {zahl(tq['n'], 0)} Fällen "
              f"innert 10 Handelstagen ({tq['wert']} %)")
        if w.get("regelwerk") == "3.4" and w.get("qualitaet"):
            qq = w["qualitaet"]
            rq = (f"in unserer Rückrechnung (alle Titel, letzte 12 Monate, gleiche Regel: Ziel doppelt so weit wie der Stopp, {qq.get('haltedauer')} Handelstage) "
                  f"ging dieselbe Wette in {zahl(tq['k'], 0)} von {zahl(tq['n'], 0)} Fällen auf ({tq['wert']} %)")
        if (tq.get("wert") or 0) < 50:
            rq += " – für sich allein also kein verlässliches Signal"
        elif (tq.get("wert") or 0) < 55:
            rq += " – nur knapp besser als ein Münzwurf"
    vorne = {"insider": ["insider", "six"], "analysten": ["analyst"], "ueberverkauft": ["ueberverkauft"], "zahlen": ["zahlenC"]}.get(tq.get("art"), [])
    reihe = vorne + [t for t in ("insider", "six", "analyst", "ueberverkauft", "zahlenC") if t not in vorne]
    haupt = next((t for t in reihe if f.get(t)), None)
    if haupt == "insider":
        x = f["insider"]
        kk = x["kaeufe"]
        a = kk[0]
        if x.get("bestaetigt") and a.get("url"):
            qi = quelle_index(w, a["url"], f"Formular 4: {person(a.get('wer'))} ({a.get('funktion') or 'Funktion unbekannt'})", "SEC EDGAR", a.get("d"))
        else:
            qi = quelle_index(w, yahoo(w["symbol"], "insider-transactions/"), f"Insider-Transaktionen {w['symbol']} (SEC Form 4)", "Yahoo Finance / SEC")
        if a.get("funktion"):
            t = f"Am {tag(a['d'])} kaufte {person(a.get('wer'))} ({a['funktion']}) "
        else:
            t = f"Am {tag(a['d'])} kaufte {rolle(a.get('rolle'))} {person(a.get('wer'))} "
        t += (f"{zahl(a['stk'], 0)} Aktien von {n_} für {zahl(a['wert'] / 1e6, 2)} Mio. {x['cur']}" if a.get("stk") else f"Aktien von {n_} für {zahl(a['wert'] / 1e6, 2)} Mio. {x['cur']}")
        if len(kk) > 1:
            t += f"; insgesamt {len(kk)} Insider-Käufe über {zahl(sum(i['wert'] for i in kk) / 1e6, 2)} Mio. {x['cur']}"
        if x.get("bestaetigt"):
            out.append((t + " (SEC Form 4, direkt bei der SEC geprüft).", qi))
        elif x.get("bestaetigt") is False:
            out.append((t + " (SEC Form 4 laut Yahoo; bei der SEC nicht gefunden).", qi))
        else:
            out.append((t + " (SEC Form 4).", qi))
        s2 = "Insider kennen ihr Unternehmen am besten; wer mit eigenem Geld kauft, hält den Kurs meist für zu tief"
        kurs = f.get("kurs")
        if kurs and kurs.get("dd") is not None and kurs["dd"] <= -10:
            qk = quelle_index(w, yahoo(w["symbol"]), f"Kurs {w['symbol']}", "Yahoo Finance", kurs.get("d"))
            out.append((s2 + f" – zumal die Aktie am {tag(kurs['d'])} {zahl(abs(kurs['dd']), 0)} % unter ihrem 52-Wochen-Hoch lag.", qk))
        else:
            out.append((s2 + ".", None))
        if rq:
            out.append((rq[0].upper() + rq[1:] + ".", None))
    elif haupt == "six":
        x = f["six"]
        qi = quelle_index(w, SER_URL, "Management-Transaktionen (Meldungen nach Art. 56 KR)", "SIX Exchange Regulation")
        wer = SIX_FUNKTION.get(x.get("funktion"), "ein Mitglied des Managements" if x.get("funktion") is None else "eine meldepflichtige Person (Funktion unbekannt)")
        if x.get("nahestehend"):
            wer = "eine nahestehende Person eines Organmitglieds"
        if x["anzahl"] > 1:
            t = f"Bis am {tag(x['letzte'])} meldete das Management von {n_} bei der SIX {x['anzahl']} Käufe über zusammen CHF {zahl(x['chf'] / 1e6, 2)} Mio."
        else:
            t = f"Am {tag(x['letzte'])} meldete {wer} von {n_} bei der SIX einen Kauf über CHF {zahl(x['chf'] / 1e6, 2)} Mio."
        out.append((t, qi))
        out.append(("Management-Käufe mit eigenem Geld gelten als Vertrauenssignal" + ("; " + rq if rq else "") + ".", None))
    elif haupt == "analyst":
        x = f["analyst"]
        qi = quelle_index(w, x["url"], x.get("titel") or "Analysten-Meldung", x.get("quelle") or "", x.get("d")) if x.get("url") else None
        if x["akt"] == "up":
            t = f"{x['haus']} stufte {n_} am {tag(x['d'])} auf «{x['zu']}» hoch" + (f" (von «{x['von']}»)" if x.get("von") else "")
        else:
            t = f"{x['haus']} stufte {n_} am {tag(x['d'])}" + (f" von «{x['von']}»" if x.get("von") else "") + f" auf «{x['zu']}» herab"
        if x.get("ersatz") is False:
            if x.get("kz") is not None:
                t += f", Kursziel {zahl(x['kz'], 0)} {x.get('kzCur') or ''}".rstrip()
            out.append((t + f" ({x['quelle']}).", qi))
        else:
            if x.get("kz") is not None:
                t += f", Kursziel {zahl(x['kz'], 0)} {x.get('kzCur') or ''} laut Meldung".rstrip()
            herk = f"{x['quelle']} über Google News" if x.get("quelle") else "Google News"
            if x.get("ersatz"):
                endung = f" (nur Schlagzeile, {herk}; Ersatzquelle, nicht strukturiert bestätigt)."
            else:
                endung = f" ({x['quelle']})." if x.get("quelle") else "."
            out.append((t + endung, qi))
        if x["akt"] == "up":
            s2 = "Hochstufungen grosser Häuser lösen oft Käufe von Fonds und Privatanlegern aus"
        else:
            s2 = "Herabstufungen können Verkäufe auslösen, weil viele Fonds den Empfehlungen folgen"
        out.append((s2 + ("; " + rq if rq else "") + ".", None))
    elif haupt == "ueberverkauft":
        x = f["ueberverkauft"]
        qi = quelle_index(w, yahoo(w["symbol"], "analysis/"), f"Kurs und Analystendaten {w['symbol']}", "Yahoo Finance", x.get("d"))
        out.append((f"{n_} lag am {tag(x['d'])} {zahl(abs(x['dd']), 0)} % unter dem 52-Wochen-Hoch; der RSI (14 Tage) von {zahl(x['rsi'], 0)} "
                    "zeigt einen stark überverkauften Kurs.", qi))
        out.append((f"Gleichzeitig bleiben {x['anz']} Analysten positiv (Konsens {zahl(x['mittel'], 1)} auf der Skala 1 = Kaufen bis 5 = Verkaufen, "
                    f"mittleres Kursziel {proz(x['pot'], 0)} über dem Kurs).", qi))
        if rq:
            out.append(("Nach solchen Übertreibungen erholen sich Kurse oft; " + rq + ".", None))
    elif haupt == "zahlenC":
        x = f["zahlenC"]
        qi = quelle_index(w, yahoo(w["symbol"], "analysis/"), f"Termine und Gewinnhistorie {w['symbol']}", "Yahoo Finance", x.get("stand"))
        t = f"Am {tag(x['datum'])} legt {n_} Quartalszahlen vor; die Gewinnschätzungen hat die Firma in {x['beats']} der letzten 4 Quartale übertroffen"
        out.append((t + (f", im Mittel um {proz(x['mu'], 0)}." if x.get("mu") is not None else "."), qi))
        out.append(("Wer die Erwartungen regelmässig schlägt, wird oft auch beim nächsten Termin mit Kursgewinnen belohnt." if w["richtung"] == "kaufen"
                    else "Wer die Erwartungen oft verfehlt, wird am Zahlentag häufig mit Kursverlusten abgestraft.", None))
    nb = f.get("notenbank")
    if nb and len(out) < 3:
        qn = quelle_index(w, NB_URL.get(nb["bank"], ""), f"Sitzungskalender {nb['bank']}", nb["bank"]) if NB_URL.get(nb["bank"]) else None
        out.append((f"In der Haltedauer entscheidet {NB_NAME.get(nb['bank'], nb['bank'])} am {tag(nb['datum'])} über die Zinsen – das kann den ganzen Markt bewegen.", qn))
    return out[:3]


def anwenden(w):
    """Schreibt begruendung und begruendungQ aus den Fakten. Lässt alle übrigen Felder unverändert."""
    s = saetze(w)
    fn = firma(w)
    if fn and fn != w.get("name"):
        w["anzeigeName"] = fn  # lesbarer Name (z. B. «PSP Swiss Property» statt «Psp N»); name bleibt unverändert
    if s:
        w["begruendung"] = [t for t, _ in s]
        w["begruendungQ"] = [q for _, q in s]
    return w


# ------------------------------------------------------------------ Fakten für bestehende Wetten (Rückbau aus den Daten)
def _iso_aus_ddmm(dm, ref):
    d, m = dm.split(".")[:2]
    y = int(ref[:4])
    iso = f"{y}-{int(m):02d}-{int(d):02d}"
    return iso if iso <= ref else f"{y - 1}-{int(m):02d}-{int(d):02d}"


def fakten_rueckbau(w, kenn):
    """Baut die Fakten einer bestehenden Wette aus info/<sym>.json, kennzahlen.json und den gespeicherten Signaltexten
    (deren Zahlen stammen aus den Daten bei Erstellung). Nichts wird geschätzt."""
    sym, ref = w["symbol"], w.get("erstellt") or today()
    inf = load_json(APP_DATA / "info" / f"{safe(sym)}.json", {}) or {}
    k = kenn.get(sym) or {}
    alt = " ".join(w.get("begruendung") or [])
    fk = []
    if w["bereich"] == "B":
        tq = w.get("trefferquote") or {}
        s = {"typ": "saison", "basis": tq.get("proxy") or sym, "proxy": tq.get("proxy")}
        fk.append(s)
        mkey = w["periode"]
        z = (inf.get("zahlen") or [None])[0] if isinstance(inf.get("zahlen"), list) else inf.get("zahlen")
        if "Zahlen" in (w.get("signal") or []) and z and z[:7] == mkey:
            fk.append({"typ": "zahlen", "datum": z, "stand": ref})
        if "Dividende" in (w.get("signal") or []) and inf.get("exDiv") and inf["exDiv"][:7] == mkey:
            fk.append({"typ": "exdiv", "datum": inf["exDiv"], "stand": ref})
        m = re.search(r"([+\-−]?\d+(?:\.\d+)?) Prozentpunkte", alt)
        if "Rotation" in (w.get("signal") or []) and m:
            fk.append({"typ": "rotation", "vorsprung": float(m.group(1).replace("−", "-"))})
        return fk
    sig = set(w.get("signal") or [])
    if "insider" in sig and ".SW" not in sym:
        kaeufe = [i for i in inf.get("insider") or [] if i.get("art") == "kauf" and i.get("d") and i.get("wert")
                  and (datetime.fromisoformat(ref) - datetime.fromisoformat(i["d"])).days <= 14 and i["d"] <= ref]
        if kaeufe:
            fk.append({"typ": "insider", "cur": k.get("cur") or inf.get("cur") or "", "kaeufe": [
                {"wer": i.get("wer"), "rolle": i.get("rolle"), "wert": i["wert"], "stk": i.get("stk"), "d": i["d"]} for i in kaeufe]})
    m = re.search(r"SIX: (\d+) Transaktion\(en\), zusammen CHF ([\d.]+) Mio\. \(letzte am (\d\d\.\d\d)\.\)", alt)
    if "insider" in sig and m:
        fk.append({"typ": "six", "anzahl": int(m.group(1)), "chf": round(float(m.group(2)) * 1e6), "letzte": _iso_aus_ddmm(m.group(3), ref)})
    m = re.search(r"^(.+?) (hebt|senkt) auf «([^»]+)»(?: \(von «([^»]+)»\))? am (\d\d\.\d\d)\.", alt)
    if "analysten" in sig and m:
        d = _iso_aus_ddmm(m.group(5), ref)
        haus = m.group(1)
        med = next((q for q in w.get("quellen") or [] if q.get("typ") == "medien" and q.get("url") and haus.split()[0].lower() in q.get("text", "").lower()), None)
        a = {"typ": "analyst", "haus": haus, "akt": "up" if m.group(2) == "hebt" else "down", "zu": m.group(3), "von": m.group(4), "d": d}
        if med:
            a.update({"url": med["url"], "titel": med["text"], "quelle": med.get("quelle")})
            kz = re.search(r"\$\s?([\d,]+(?:\.\d+)?)\s*(?:price\s*)?target", med["text"], re.I)
            if kz:
                a["kz"], a["kzCur"] = float(kz.group(1).replace(",", "")), "USD"
        fk.append(a)
    m = re.search(r"RSI 14 bei (\d+), (\d+) % unter dem 52-Wochen-Hoch; Analysten weiter positiv \(Konsens ([\d.]+), (\d+) Analysten, Kursziel \+(\d+) %\)", alt)
    if "ueberverkauft" in sig and m:
        fk.append({"typ": "ueberverkauft", "rsi": int(m.group(1)), "dd": -int(m.group(2)), "mittel": float(m.group(3)), "anz": int(m.group(4)),
                   "pot": int(m.group(5)), "d": w["einstieg"]["datum"]})
    m = re.search(r"Quartalszahlen am (\d\d)\.(\d\d)\.(\d{4}); Gewinnschätzungen (?:nur )?in (\d) von 4 Quartalen übertroffen(?: \(im Mittel ([+\-−]?\d+) %\))?", alt)
    if "zahlen" in sig and m:
        fk.append({"typ": "zahlenC", "datum": f"{m.group(3)}-{m.group(2)}-{m.group(1)}", "beats": int(m.group(4)),
                   "mu": int(m.group(5).replace("−", "-")) if m.group(5) else None, "stand": ref})
    if k.get("dd") is not None and k.get("d") == w["einstieg"].get("datum"):
        fk.append({"typ": "kurs", "dd": k["dd"], "d": k["d"]})
    m = re.search(r"Zinsentscheid (\w+) am (\d\d)\.(\d\d)\.(\d{4})", alt)
    if m:
        fk.append({"typ": "notenbank", "bank": m.group(1), "datum": f"{m.group(4)}-{m.group(3)}-{m.group(2)}"})
    return fk


def neu():
    datei = APP_DATA / "wetten.json"
    d = load_json(datei)
    kenn = (load_json(APP_DATA / "kennzahlen.json") or {}).get("werte") or {}
    n = 0
    for w in d["wetten"]:
        if w["bereich"] not in ("B", "C") or w["status"] not in ("offen", "geplant"):
            continue
        vorher = {k: json.dumps(w.get(k), sort_keys=True) for k in ("einstieg", "ziel", "stopp", "zielPct", "stoppPct", "ausstieg", "status", "ergebnis", "trefferquote")}
        if not w.get("fakten"):
            w["fakten"] = fakten_rueckbau(w, kenn)
        anwenden(w)
        nachher = {k: json.dumps(w.get(k), sort_keys=True) for k in vorher}
        assert vorher == nachher, f"{w['id']}: Wettdaten verändert"
        n += 1
        print(w["id"], "|", " ".join(w["begruendung"]))
    write_json(datei, d)
    print(f"{n} Begründungen neu geschrieben.")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "neu":
        neu()
    else:
        print(__doc__)
