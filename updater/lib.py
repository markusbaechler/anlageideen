"""Gemeinsame Hilfen für die Daten-Updater von «Anlageideen».

Nur öffentliche Marktdaten. Quelle: Yahoo Finance (inoffizielle API), Google News RSS,
optional X-Posts aus einer separat importierten Datei. Fehlt ein Wert, bleibt er null –
es werden keine Zahlen erfunden.
"""
from __future__ import annotations

import http.cookiejar
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT / "app" / "data"
CONFIG = ROOT / "config"
UA = "Mozilla/5.0"


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def today() -> str:
    return datetime.now().date().isoformat()


def load_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, obj: Any, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if compact:
        txt = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    else:
        txt = json.dumps(obj, ensure_ascii=False, indent=1)
    # atomar schreiben: ein Abbruch mitten im Schreiben hinterlässt nie eine halbe Datei
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(txt + "\n", encoding="utf-8")
    os.replace(tmp, path)


def ts_date(epoch: Any) -> str | None:
    try:
        return datetime.fromtimestamp(int(epoch), tz=timezone.utc).date().isoformat()
    except Exception:
        return None


class Yahoo:
    """Kleine Sitzung mit Cookie und Crumb für die Yahoo-Endpunkte."""

    def __init__(self, pause: float = 0.25):
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.crumb: str | None = None
        self.pause = pause

    def _get(self, url: str, tries: int = 3) -> str | None:
        for i in range(tries):
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
            try:
                with self.opener.open(req, timeout=25) as r:
                    return r.read().decode("utf-8", "replace")
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    try:
                        return e.read().decode("utf-8", "replace")
                    except Exception:
                        return None
                if e.code in (401, 403) and "crumb" in url:
                    self.crumb = None
                    self.ensure_crumb(force=True)
                    url = _replace_crumb(url, self.crumb)
                time.sleep(1.5 * (i + 1))
            except Exception:
                time.sleep(1.5 * (i + 1))
        return None

    def ensure_crumb(self, force: bool = False) -> str | None:
        if self.crumb and not force:
            return self.crumb
        try:
            self.opener.open(urllib.request.Request("https://fc.yahoo.com", headers={"User-Agent": UA}), timeout=15)
        except Exception:
            pass  # 404 ist normal, Cookie wird trotzdem gesetzt
        for _ in range(3):
            c = self._get("https://query1.finance.yahoo.com/v1/test/getcrumb", tries=1)
            if c and "Too Many" not in c and len(c) < 40:
                self.crumb = c.strip()
                return self.crumb
            time.sleep(2)
        return None

    def json(self, url: str) -> Any:
        txt = self._get(url)
        time.sleep(self.pause)
        if not txt:
            return None
        try:
            return json.loads(txt)
        except Exception:
            return None

    def quote_summary(self, sym: str, modules: str) -> dict | None:
        crumb = self.ensure_crumb() or ""
        url = (f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{urllib.parse.quote(sym)}"
               f"?modules={modules}&crumb={urllib.parse.quote(crumb)}")
        j = self.json(url)
        res = ((j or {}).get("quoteSummary") or {}).get("result")
        return res[0] if res else None

    def chart(self, sym: str, range_: str = "5y", interval: str = "1wk") -> dict | None:
        url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}"
               f"?range={range_}&interval={interval}&includeAdjustedClose=true")
        j = self.json(url)
        res = ((j or {}).get("chart") or {}).get("result")
        return res[0] if res else None

    def news(self, query: str, count: int = 12) -> list[dict]:
        url = (f"https://query2.finance.yahoo.com/v1/finance/search?q={urllib.parse.quote(query)}"
               f"&newsCount={count}&quotesCount=0")
        j = self.json(url) or {}
        return j.get("news") or []

    def timeseries(self, sym: str, types: str) -> dict:
        p2 = int(time.time()) + 86400
        url = (f"https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/{urllib.parse.quote(sym)}"
               f"?type={types}&period1=1420070400&period2={p2}&merge=false")
        j = self.json(url) or {}
        out = {}
        for rr in ((j.get("timeseries") or {}).get("result") or []):
            k = (rr.get("meta") or {}).get("type", [None])[0]
            if k and rr.get(k):
                out[k] = [(x["asOfDate"], x["reportedValue"]["raw"], x.get("currencyCode"))
                          for x in rr[k] if x and x.get("reportedValue")]
        return out


def _replace_crumb(url: str, crumb: str | None) -> str:
    if "crumb=" not in url:
        return url
    base, _, rest = url.partition("crumb=")
    rest = rest.split("&", 1)
    return base + "crumb=" + urllib.parse.quote(crumb or "") + ("&" + rest[1] if len(rest) > 1 else "")


def raw(d: dict | None, k: str) -> Any:
    v = (d or {}).get(k)
    if isinstance(v, dict):
        return v.get("raw")
    return v


def parse_closes(chart: dict | None) -> list[tuple[str, float]]:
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
            out[-1] = (d, c)
        else:
            out.append((d, float(c)))
    return out


def ret_from(series: list[tuple[str, float]], days: int, last_price: float | None = None) -> float | None:
    """Rendite über ca. `days` Kalendertage aus einer Datums-Schlusskurs-Reihe."""
    if not series:
        return None
    from datetime import date, timedelta
    last_d = date.fromisoformat(series[-1][0])
    target = last_d - timedelta(days=days)
    first_d = date.fromisoformat(series[0][0])
    if first_d > target + timedelta(days=10):
        return None  # Reihe zu kurz
    base = None
    for d, c in series:
        if date.fromisoformat(d) <= target:
            base = c
        else:
            break
    if base is None:
        base = series[0][1]
    lp = last_price if last_price is not None else series[-1][1]
    if not base:
        return None
    return round((lp / base - 1) * 100, 1)


def pct(v: Any, nd: int = 1) -> float | None:
    if v is None or not isinstance(v, (int, float)):
        return None
    return round(v * 100, nd)


def rnd(v: Any, nd: int = 2) -> float | None:
    if v is None or not isinstance(v, (int, float)):
        return None
    return round(float(v), nd)
