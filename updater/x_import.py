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
            for s, n in namen.items():
                laengere = [m.lower() for m in namen.values() if m != n and m.lower().startswith(n.lower())]
                low_s = low
                for m in laengere:
                    low_s = low_s.replace(m, " ")
                base = s.split(".")[0].upper()
                if base in tags:
                    treffer.append(s)
                elif not tags and len(n) >= 4 and re.search(r"\b" + re.escape(n.lower()) + r"\b", low_s) and KONTEXT.search(text) and not FALSCH.search(text):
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
