"""X-Posts importieren (wöchentlich, vor analysen.py).

Die X-Suche läuft nicht in diesem Skript (kein API-Schlüssel im Repo). Eine Routine bzw. ein
Agent mit X-Zugang führt die Suchen aus (siehe README, «X-Gerüchte») und speichert die rohen
Antworten (JSON der X-API v2: data, includes.users) als Dateien. Dieses Skript ordnet die Posts
den Titeln zu – US-Titel über Cashtags, übrige über den Firmennamen im Text – filtert
offensichtlichen Spam und schreibt app/data/x-posts.json.

Aufruf:  python3 updater/x_import.py pfad/zu/x-antwort-1.json [weitere.json ...]
         python3 updater/x_import.py --abfragen      (zeigt die empfohlenen Suchabfragen)
"""
from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, load_json, now_iso, today, write_json  # noqa: E402

KONTEXT = re.compile(r"(stock|shares|aktie|kurs|analyst|earnings|price target|kursziel|rating|upgrade|downgrade|"
                     r"tse:|swx|six:|ebit|umsatz|revenue|guidance|dividend|\$[a-z]{2,5})", re.I)
FALSCH = re.compile(r"(nat schindler|hexagon purus|hexagon composites)", re.I)
SPAM = re.compile(r"(whatsapp|telegram|discord|join (my|our)|dm me|free signals?|link in bio|giveaway|airdrop|"
                  r"100x|pump|medbed|exclusive access|watchlist ready|alerts? (group|room)|subscribe|promo code|🚀{3,})", re.I)


MAX_CASHTAGS = 3  # Posts mit vielen Cashtags sind fast immer Listen/Werbung, keine Aussage zu einem Titel


# Kurz-Symbole, die auch gewöhnliche Wörter sind: als Cashtag nur in Grossschreibung anerkannt
CASHTAG_WORT = {"ALSO", "ITC", "NEC", "SMC", "ALL", "NOW", "ON", "OR", "IT", "BIG", "CAT", "SEE", "KEY", "ARE", "TWO", "SIX", "RUN", "LOW", "HOT", "SON"}
# Grosse, bekannte Firmen: zählen für die Erkennung von Listen/Ranglisten (nicht für die Zuordnung)
FIRMEN = ["Eli Lilly", "Johnson & Johnson", "Novartis", "Roche", "Novo Nordisk", "Pfizer", "Merck", "AstraZeneca", "Sanofi", "AbbVie", "Bayer", "Bristol Myers", "GSK", "Amgen",
          "Nvidia", "Microsoft", "Apple", "Alphabet", "Amazon", "Tesla", "Meta", "Samsung", "TSMC", "Intel", "AMD", "Siemens", "SAP", "Nestl", "Keyence", "Hitachi", "Sony", "Toyota"]
LISTE_RE = re.compile(r"(top \d+|\d+ (stocks|aktien|companies|unternehmen)|watchlist|stocks to (watch|track)|morning (brief|update)|europa heute|wall street (close|open)|week in review|wochenrückblick)", re.I)


# Firmennamen, die auch gewöhnliche Wörter oder Nachnamen sind: nur mit Firmenzusatz bzw. gross geschrieben im Börsenkontext
WORT_NAMEN = {"Also", "Comet", "Titan", "Trent", "Organo", "Avio", "Nec", "NEC", "Eternity"}
PERSON_RE = re.compile(r"\b(Philipp|Alfred|Robert|Werner|Otto) Schindler\b")
# Tochterfirmen mit eigenem Börsengang: Nennung zählt nicht für den Mutterkonzern
TOCHTER_RE = {"Hitachi": re.compile(r"Hitachi (Energy|Construction|High-Tech|Astemo)", re.I),
             "Siemens": re.compile(r"Siemens (Energy|Healthineers)", re.I)}


def namenstreffer(n: str, text: str) -> bool:
    if n in WORT_NAMEN:
        # nur exakte Grossschreibung wie im Firmennamen und mit Firmenzusatz (Holding/AG/Aktie) oder Börsenkürzel
        return bool(re.search(r"\b" + re.escape(n) + r"\b(?![-‑]\w)", text) and
                    re.search(r"\b" + re.escape(n) + r"\b\s*(Holding|AG|Aktie|Group|shares|stock|-Aktie)", text))
    t = text
    if n in TOCHTER_RE:
        t = TOCHTER_RE[n].sub(" ", t)
    return bool(re.search(r"\b" + re.escape(n.lower()) + r"\b(?![-‑](style|like))", t.lower()))


BOERSE_HINWEIS = {
    "SW": re.compile(r"\b(SIX|SWX|SIX Swiss|Swiss Exchange|Schweizer B(ö|oe)rse)\b", re.I),
    "T": re.compile(r"\b(TSE|Tokyo Stock Exchange|T[oō]ky[oō])\b|\d{4}\.T\b", re.I),
    "L": re.compile(r"\b(LSE|London Stock Exchange|FTSE)\b", re.I),
    "PA": re.compile(r"\b(Euronext Paris|CAC ?40)\b", re.I),
    "DE": re.compile(r"\b(Xetra|Frankfurt|DAX)\b", re.I),
    "NS": re.compile(r"\b(NSE|National Stock Exchange of India|BSE)\b", re.I),
    "KS": re.compile(r"\b(KRX|Korea Exchange|KOSPI)\b", re.I),
    "HK": re.compile(r"\b(HKEX|Hong Kong Stock Exchange)\b", re.I),
}


def titel_liste() -> dict[str, dict]:
    out = {}
    for f in sorted((APP_DATA / "themen").glob("*.json")):
        for t in (load_json(f, {}) or {}).get("titel", []):
            out[t["symbol"]] = {"name": t.get("anzeigename") or t.get("name"), "us": "." not in t["symbol"] and not t["symbol"][0].isdigit()}
    return out


def abfragen(titel: dict) -> list[str]:
    us = [s for s, v in titel.items() if v["us"]]
    non = [v["name"] for s, v in titel.items() if not v["us"]]
    q = []
    for i in range(0, len(us), 8):
        q.append("(" + " OR ".join("$" + s for s in us[i:i + 8]) + ") -is:retweet -is:reply lang:en")
    for i in range(0, len(non), 7):
        q.append("(" + " OR ".join(f'"{n}"' for n in non[i:i + 7]) + ") (stock OR shares OR Aktie OR analyst OR earnings) -is:retweet -is:reply")
    return q


def lade(pfad: Path) -> dict:
    txt = pfad.read_text(encoding="utf-8", errors="replace")
    i, j = txt.find("{"), txt.rfind("}")
    # Rohantwort kann von Hinweistext umgeben sein; das erste vollständige JSON-Objekt nehmen
    dec = json.JSONDecoder(strict=False)
    try:
        obj, _ = dec.raw_decode(txt[i:])
        return obj
    except Exception:
        return json.loads(txt[i:j + 1], strict=False)


def main():
    titel = titel_liste()
    if "--abfragen" in sys.argv:
        print("\n".join(abfragen(titel)))
        return
    files = [Path(a) for a in sys.argv[1:] if not a.startswith("--")]
    posts: dict[str, list] = {}
    seen = set()
    namen = {s: v["name"] for s, v in titel.items() if not v["us"]}
    for f in files:
        try:
            d = lade(f)
        except Exception as e:
            print("Datei nicht lesbar:", f, e)
            continue
        users = {u["id"]: u for u in (d.get("includes") or {}).get("users", [])}
        daten = d.get("data")
        if not isinstance(daten, list):
            continue
        for p in daten:
            if not isinstance(p, dict) or "id" not in p or p["id"] in seen:
                continue
            text = html.unescape(((p.get("note_tweet") or {}).get("text")) or p.get("text") or "")
            ents = (p.get("note_tweet") or {}).get("entities") or p.get("entities") or {}
            tags = {c["tag"].upper() for c in ents.get("cashtags", [])}
            if SPAM.search(text) or len(tags) > MAX_CASHTAGS:
                continue
            u = users.get(p.get("author_id"), {})
            likes = (p.get("public_metrics") or {}).get("like_count", 0)
            fol = (u.get("public_metrics") or {}).get("followers_count", 0)
            if likes < 1 and fol < 2000:
                continue
            treffer = [s for s in titel if titel[s]["us"] and s.upper() in tags]
            low = text.lower()
            # Treffer über den Cashtag: Basis-Symbole, die gewöhnliche Wörter sind (z. B. ALSO, ITC), nur in Grossbuchstaben
            for s in titel:
                base = s.split(".")[0].upper()
                if not titel[s]["us"] and base in tags and base not in CASHTAG_WORT:
                    # Kürzel von Auslandstiteln sind oft mehrdeutig (z. B. $NOVN = Novan an der Nasdaq, nicht Novartis):
                    # nur mit Börsenhinweis (SIX, SWX, TSE …) oder Firmenname im Text
                    if re.search(r"[-‑](style|like)\b", text, re.I) and re.search(r"\$" + re.escape(base) + r"[-‑]", text, re.I):
                        continue
                    boerse = BOERSE_HINWEIS.get(s.split(".")[-1].upper())
                    if (boerse and boerse.search(text)) or namenstreffer(titel[s]["name"] or "", text):
                        treffer.append(s)
            # Namenszuordnung nur bei Posts ohne fremde Cashtags; Listen/Ranglisten mit vielen Firmen ignorieren
            cashtags = set(re.findall(r"\$([A-Za-z][A-Za-z0-9.]*)", text))
            fremd = (tags | {c.upper() for c in cashtags}) - {s.split(".")[0].upper() for s in titel}
            n_firmen = len({n for n in FIRMEN if re.search(r"\b" + re.escape(n.lower()) + r"\b", low)})
            # Sektor-Listen: viele Komma-Aufzählungen oder mehrere Abschnitts-Überschriften «… -»
            kommas = len(re.findall(r",\s+[A-Z]", text))
            abschnitte = len(re.findall(r"(?:^|\n)[^\n,]{3,40}\s[-–]\s", text))
            liste = n_firmen >= 3 or LISTE_RE.search(text) or len(re.findall(r"(?:^|\s)\d+\.\s", text)) >= 3 or kommas >= 8 or abschnitte >= 3
            namens_ok = not fremd and not liste
            for s, n in namen.items():
                if s in treffer or not n:
                    continue
                laengere = [m.lower() for m in namen.values() if m != n and m.lower().startswith(n.lower())]
                low_s = low
                for m in laengere:
                    low_s = low_s.replace(m, " ")
                base = s.split(".")[0].upper()
                if namens_ok and len(n) >= 4 and namenstreffer(n, text) and KONTEXT.search(text) and not FALSCH.search(text) and not PERSON_RE.search(text):
                    treffer.append(s)
            if not treffer:
                continue
            seen.add(p["id"])
            eintrag = {"id": p["id"], "datum": (p.get("created_at") or "")[:10], "autor": u.get("username") or p.get("author_id"),
                       "verifiziert": bool(u.get("verified")), "follower": fol, "likes": likes,
                       "text": text[:400] + ("…" if len(text) > 400 else ""),
                       "url": p.get("url") or f"https://x.com/i/status/{p['id']}", "src": "X"}
            for s in set(treffer):
                posts.setdefault(s, []).append(eintrag)
    for s in posts:
        posts[s].sort(key=lambda x: (x["likes"] + x["follower"] / 1000), reverse=True)
        posts[s] = posts[s][:5]
        posts[s].sort(key=lambda x: x["datum"], reverse=True)
    old = load_json(APP_DATA / "x-posts.json", {}) or {}
    out = {"schema": "anlageideen-x", "stand": today(), "erstellt": now_iso(),
           "quelle": "X (Suche über die X-API v2, öffentliche Posts der letzten 7 Tage)",
           "filter": "ohne Retweets/Antworten; ohne offensichtlichen Spam; mindestens 1 Like oder 2'000 Follower; höchstens 3 Cashtags pro Post; Zuordnung über Cashtag oder – nur bei Posts ohne Cashtag – über den Firmennamen mit Börsen-Kontext",
           "posts": posts or old.get("posts", {})}
    write_json(APP_DATA / "x-posts.json", out)
    print(f"X-Posts: {sum(len(v) for v in posts.values())} Zuordnungen für {len(posts)} Titel")


if __name__ == "__main__":
    main()
