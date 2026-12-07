#!/usr/bin/env python3
"""ETF-Zusammensetzung (Länder, Branchen, Top-Positionen) -> app/data/etf-details.json

Quelle: justETF-Profilseite jedes ETFs (öffentlich, ISIN aus etf-universum.json),
Es werden NUR
veröffentlichte Werte übernommen; fehlt etwas, bleibt das Feld leer
(die App zeigt dann «keine Daten» bzw. eine klar markierte Näherung).

Aufruf:  python3 etf_details.py            # alle ETFs (ca. 3 Min., 1.5 s Pause pro Anfrage)
         python3 etf_details.py SWDA CSSPX # nur bestimmte Ticker
Wöchentlich genügt (Zusammensetzung ändert sich langsam).
"""
import sys, re, time, json, html, datetime, http.cookiejar, urllib.request
from lib import APP_DATA, write_json, load_json

PAUSE = 1.5
UA = {"User-Agent": "Mozilla/5.0", "Accept-Language": "en"}
BASE = "https://www.justetf.com"


class Je:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def get(self, url, extra=None):
        h = dict(UA); h.update(extra or {})
        time.sleep(PAUSE)
        with self.op.open(urllib.request.Request(url, headers=h), timeout=40) as r:
            return r.read().decode("utf8", "replace")


def pct(s):
    try:
        return round(float(s.replace("%", "").replace(",", "").strip()), 2)
    except ValueError:
        return None


def rows(fragment, kind):
    """kind: countries | sectors | top-holdings -> [(name, %)]"""
    out = []
    pat = re.compile(r'etf-holdings_%s_row"(.*?)</tr>' % kind, re.S)
    for m in pat.finditer(fragment):
        blk = m.group(1)
        n = re.search(r'(?:value_name|link_name)"[^>]*?(?:title="([^"]*)")?[^>]*>(?:<span>)?([^<]+)', blk)
        v = re.search(r'value_percentage">([^<]+)<', blk)
        if n and v:
            name = html.unescape((n.group(1) or n.group(2)).strip())
            p = pct(v.group(1))
            if p is not None:
                out.append({"name": name, "pct": p})
    return out


def holdings_top(page):
    out = []
    pat = re.compile(r'etf-holdings_top-holdings_row"(.*?)</tr>', re.S)
    for m in pat.finditer(page):
        blk = m.group(1)
        n = re.search(r'title="([^"]*)"', blk)
        i = re.search(r'stock-profiles/([A-Z0-9]{12})', blk)
        v = re.search(r'value_percentage">([^<]+)<', blk)
        if n and v:
            out.append({"name": html.unescape(n.group(1)), "isin": i.group(1) if i else None, "pct": pct(v.group(1))})
    return out


def more(je, page, isin, which):
    m = re.search(r'"u":"(/en/etf-profile\.html\?[^"]*loadMore%s[^"]*)"' % which, page)
    if not m:
        return None
    r = je.get(BASE + m.group(1).replace("\\/", "/"), {
        "Wicket-Ajax": "true", "X-Requested-With": "XMLHttpRequest",
        "Wicket-Ajax-BaseURL": "en/etf-profile.html?0&isin=%s" % isin})
    return r


def von_justetf(je, e):
    isin = e["isin"]
    page = je.get("%s/en/etf-profile.html?isin=%s" % (BASE, isin))
    res = {"laender": [], "branchen": [], "top": holdings_top(page)}
    mt = re.search(r'top-holdings_count">out of ([\d,\']+)<', page)
    mw = re.search(r'top-holdings_weight">([\d.]+)%', page)
    res["anzahlPositionen"] = int(re.sub(r"\D", "", mt.group(1))) if mt else None
    res["top10Pct"] = float(mw.group(1)) if mw else None
    ma = re.search(r"As of (\d\d)/(\d\d)/(\d{4})", page)
    res["stand"] = "%s.%s.%s" % ma.groups() if ma else None
    for which, kind, key in (("Countries", "countries", "laender"), ("Sectors", "sectors", "branchen")):
        r = more(je, page, isin, which)
        src = r if r else page
        res[key] = rows(src, kind)
    return res


def main(only):
    uni = load_json(APP_DATA / "etf-universum.json")
    alt = load_json(APP_DATA / "etf-details.json", {}) or {}
    daten = dict(alt.get("etfs", {}))
    je = Je()
    for e in uni["etfs"]:
        if only and e["ticker"] not in only:
            continue
        try:
            d = von_justetf(je, e)
        except Exception as ex:
            print("FEHLER", e["ticker"], ex); continue
        d["quelle"] = "justETF (justetf.com), Profilseite %s" % e["isin"]
        d["abgerufen"] = datetime.date.today().strftime("%d.%m.%Y")
        daten[e["ticker"]] = d
        print("%-8s Länder %2d  Branchen %2d  Top %2d  Stand %s" % (e["ticker"], len(d["laender"]), len(d["branchen"]), len(d["top"]), d["stand"]))
    write_json(APP_DATA / "etf-details.json", {
        "hinweis": "Zusammensetzung laut Anbieter-/Datenportal-Angaben; «Other/Übrige» = Rest ausserhalb der veröffentlichten Positionen.",
        "aktualisiert": datetime.datetime.now().strftime("%d.%m.%Y %H:%M"),
        "etfs": daten})


if __name__ == "__main__":
    main(set(sys.argv[1:]))
