"""Stimmung auf X für die kurzen Wetten (Bereich C) – bescheiden und klar gekennzeichnet (ab 3.3).

Die X-Suche läuft nicht hier (kein API-Schlüssel im Repo), sondern in der wöchentlichen Routine mit dem X-Zugang des Bots.
Ablauf in der Routine (nach woechentlich.py):
  1. python3 updater/x_stimmung.py --abfragen          → Suchabfragen für die C-Wetten der aktuellen Woche
  2. Routine sucht auf X (letzte 7 Tage, ohne Retweets/Antworten), bewertet jeden passenden Post mit
     ton = positiv | negativ | neutral (Aussage zum Kurs des Titels) und schreibt updater/x-stimmung.json (Format unten)
  3. python3 updater/x_stimmung.py updater/x-stimmung.json --push

Eingabe (updater/x-stimmung.json):
  {"schema": "anlageideen-x-stimmung-1", "woche": "2026-W52", "erstellt": "2026-12-21",
   "titel": {"UNH": {"posts": [{"url": "https://x.com/<autor>/status/<id>", "autor": "<autor>", "datum": "2026-12-20",
                                "ton": "positiv", "text": "<Auszug, höchstens 200 Zeichen>", "follower": 1234, "likes": 10}]}}}

Wirkung: pro C-Wette der Woche ein Feld xStimmung {stand, n, positiv, negativ, neutral, posts (höchstens 2 mit Link)}.
Die App zeigt es als eigene Zeile «Stimmung auf X» unter der Begründung. Die Stimmung verändert weder Signal, Richtung,
Kursziel, Stopp noch Trefferquote – sie ist ein Auszug, nicht repräsentativ. Ungültige Einträge werden verworfen.
"""
from __future__ import annotations

import json
import re
import sys
from datetime import date, timedelta
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
from lib import APP_DATA, load_json, now_iso, today, write_json  # noqa: E402

TOENE = ("positiv", "negativ", "neutral")
RX_URL = re.compile(r"^https://(x|twitter)\.com/[A-Za-z0-9_]{1,15}/status/\d{5,25}$")
HINWEIS = "Auszug aus öffentlichen X-Posts der letzten 7 Tage, von der Routine eingestuft; nicht repräsentativ und nicht in Signal, Kursziel oder Trefferquote eingerechnet."


def aktuelle_woche(d: date | None = None) -> str:
    d = d or date.today()
    y, w, _ = d.isocalendar()
    return f"{y}-W{w:02d}"


def abfragen(woche: str) -> list[str]:
    d = load_json(APP_DATA / "wetten.json", {}) or {}
    out = []
    for w in d.get("wetten") or []:
        if w["bereich"] != "C" or w.get("periode") != woche:
            continue
        name = w.get("anzeigeName") or w["name"]
        sym = w["symbol"]
        if "." not in sym:
            # ohne «$»: die X-Suche des Bots entfernt Cashtags; Ticker plus Name
            out.append(sym + ': (' + sym + ' stock OR "' + name + '") -is:retweet -is:reply lang:en')
        else:
            out.append(sym + ': "' + name + '" (stock OR shares OR Aktie OR analyst OR earnings) -is:retweet -is:reply')
    return out


def gueltig(p: dict, heute: date) -> dict | None:
    if not isinstance(p, dict):
        return None
    url = str(p.get("url") or "").strip()
    ton = str(p.get("ton") or "").strip().lower()
    if not RX_URL.match(url) or ton not in TOENE:
        return None
    try:
        dd = date.fromisoformat(str(p.get("datum"))[:10])
    except ValueError:
        return None
    if not (heute - timedelta(days=10) <= dd <= heute):
        return None
    text = re.sub(r"\s+", " ", str(p.get("text") or "")).strip()[:200]
    try:
        likes, fol = int(p.get("likes") or 0), int(p.get("follower") or 0)
    except (TypeError, ValueError):
        likes, fol = 0, 0
    return {"url": url.replace("https://twitter.com/", "https://x.com/"), "autor": str(p.get("autor") or url.split("/")[3])[:30],
            "datum": dd.isoformat(), "ton": ton, "text": text, "likes": likes, "follower": fol}


def anwenden(eingabe: dict, heute: date | None = None) -> int:
    heute = heute or date.today()
    woche = eingabe.get("woche") or aktuelle_woche(heute)
    d = load_json(APP_DATA / "wetten.json")
    n = 0
    for w in d["wetten"]:
        if w["bereich"] != "C" or w.get("periode") != woche:
            continue
        roh = ((eingabe.get("titel") or {}).get(w["symbol"]) or {}).get("posts") or []
        posts, gesehen = [], set()
        for p in roh[:30]:
            g = gueltig(p, heute)
            if g and g["url"] not in gesehen:
                gesehen.add(g["url"])
                posts.append(g)
        if not posts:
            w.pop("xStimmung", None)
            continue
        z = {t: sum(1 for p in posts if p["ton"] == t) for t in TOENE}
        top = sorted(posts, key=lambda p: (p["likes"] + p["follower"] / 1000), reverse=True)[:2]
        w["xStimmung"] = {"stand": today(), "n": len(posts), **z, "hinweis": HINWEIS,
                          "posts": [{k: p[k] for k in ("url", "autor", "datum", "ton", "text")} for p in top]}
        qs = w.setdefault("quellen", [])
        for p in top:
            if not any(q.get("url") == p["url"] for q in qs):
                qs.append({"typ": "x", "text": p["text"] or "Post auf X", "quelle": "X @" + p["autor"], "datum": p["datum"], "url": p["url"]})
        n += 1
    write_json(APP_DATA / "wetten.json", d)
    write_json(APP_DATA / "x-stimmung.json", {"schema": "anlageideen-x-stimmung-1", "woche": woche, "erstellt": now_iso(), "hinweis": HINWEIS,
                                             "titel": {w["symbol"]: w["xStimmung"] for w in d["wetten"] if w.get("xStimmung") and w.get("periode") == woche}})
    return n


def main() -> int:
    if "--abfragen" in sys.argv:
        woche = sys.argv[sys.argv.index("--woche") + 1] if "--woche" in sys.argv else aktuelle_woche()
        print("\n".join(abfragen(woche)) or f"Keine C-Wetten für {woche}.")
        return 0
    dateien = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not dateien:
        print(__doc__)
        return 1
    eingabe = json.loads(Path(dateien[0]).read_text(encoding="utf-8"))
    if eingabe.get("schema") != "anlageideen-x-stimmung-1":
        print("Falsches Schema (erwartet anlageideen-x-stimmung-1).")
        return 1
    n = anwenden(eingabe)
    print(f"X-Stimmung bei {n} C-Wetten eingetragen.")
    if "--push" in sys.argv:
        from git_push import push_data
        return 0 if push_data(f"X-Stimmung {eingabe.get('woche') or aktuelle_woche()}") else 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
