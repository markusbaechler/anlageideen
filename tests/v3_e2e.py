"""Playwright-Test 3.0 (mobil zuerst): alle Hauptseiten bei 390 px (Handy), 768 px (Tablet) und 1366 px (Desktop).
Prüft: keine JS-Fehler, axe ohne Verstösse, kein horizontales Überlaufen, Touch-Ziele ≥ 44 px, alte Links leiten weiter,
Regler halten die Summe 100 %, Suche findet Titel, Spiel-Elemente lassen sich abschalten.
Aufruf: python3 tests/v3_e2e.py http://localhost:18563/ [ausgabeordner]   (axe: AXE=/pfad/axe.min.js, sonst wird axe übersprungen)"""
import sys, os, json
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:18563/"
out = sys.argv[2] if len(sys.argv) > 2 else None
if out: os.makedirs(out, exist_ok=True)
AXE_PFAD = next((p for p in [os.environ.get("AXE", ""), "/workspace/ux/axe.min.js", "node_modules/axe-core/axe.min.js"] if p and os.path.exists(p)), None)
AXE = open(AXE_PFAD).read() if AXE_PFAD else None
PROFIL = {"v": 1, "antworten": {"ziel": 3, "horizont": 2, "reaktion": 2, "erfahrung": 2, "einzeltitel": 1}, "erstellt": "2026-12-07T10:00:00Z", "geaendert": "2026-12-07T10:00:00Z"}
SEITEN = ["#/", "#/aufteilung", "#/a", "#/a/sparplan", "#/a/favoriten", "#/a/themen", "#/b", "#/c", "#/bilanz", "#/mehr", "#/methodik",
          "#/datenschutz", "#/impressum", "#/profil", "#/profil/quiz", "#/titel/NESN.SW", "#/titel/MELI", "#/titel/2330.TW", "#/etf/CHSPI.SW", "#/thema/ki-halbleiter"]
ALT = {"#/genius": "#/a", "#/anlage": "#/a", "#/themen": "#/a/themen", "#/portfolio": "#/aufteilung", "#/start": "#/", "#/info": "#/methodik",
       "#/anlage/aktie/ki-halbleiter/NVDA": "#/titel/NVDA", "#/portfolio/etf/CHSPI": "#/etf/CHSPI.SW", "#/titel/ki-halbleiter/NVDA": "#/titel/NVDA"}
KLEIN = """() => [...document.querySelectorAll('main button, main .chip, main .btn, main .prow, main input, main summary, nav a, #such-btn, .back')]
  .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; })
  .map(e => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: Math.round(r.height), w: Math.round(r.width) }; })
  .filter(x => x.h < 44 || x.w < 44)"""
fehler = []
def check(c, m):
    if not c: fehler.append(m); print("FAIL", m, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    for breite, hoehe in [(390, 844), (768, 1024), (1366, 900)]:
        ctx = b.new_context(viewport={"width": breite, "height": hoehe}, reduced_motion="reduce", bypass_csp=True)
        pg = ctx.new_page()
        js = []
        pg.on("pageerror", lambda e: js.append(str(e)[:200]))
        pg.on("console", lambda m: js.append(m.text[:200]) if m.type == "error" else None)
        pg.goto(base); pg.evaluate("(p) => { localStorage.clear(); localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p)); }", PROFIL)
        wid = pg.evaluate("fetch('data/wetten.json').then(r => r.json()).then(d => d.wetten.map(w => w.id))")
        for h in SEITEN + ["#/wette/" + wid[0], "#/wette/" + wid[-1]]:
            n0 = len(js)
            pg.goto(base + h); pg.wait_for_selector("main h1", timeout=15000); pg.wait_for_timeout(500)
            check(len(js) == n0, f"{breite}px {h}: JS-Fehler {js[n0:]}")
            ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check(ov <= 0, f"{breite}px {h}: horizontales Überlaufen {ov}px")
            if breite == 390:
                k = pg.evaluate(KLEIN)
                check(not k, f"{breite}px {h}: Touch-Ziele < 44 px {k[:4]}")
            if AXE:
                pg.add_script_tag(content=AXE)
                v = pg.evaluate("axe.run(document, { resultTypes: ['violations'] }).then(r => r.violations.map(v => v.id + ' (' + v.impact + '): ' + v.nodes.slice(0,2).map(n => n.target.join(' ')).join(', ')))")
                check(not v, f"{breite}px {h}: axe {v}")
            if out and breite == 390 and h in ("#/", "#/b", "#/c", "#/aufteilung"):
                pg.screenshot(path=os.path.join(out, f"{breite}-{h.strip('#/').replace('/', '-') or 'start'}.png"))
        for alt, ziel in ALT.items():
            pg.goto(base + alt); pg.wait_for_timeout(700)
            check(pg.evaluate("location.hash") == ziel, f"{breite}px Weiterleitung {alt} -> {pg.evaluate('location.hash')} (erwartet {ziel})")
        if breite == 390:
            pg.goto(base + "#/aufteilung"); pg.wait_for_selector("#r-a")
            pg.fill("#r-b", "40"); pg.dispatch_event("#r-b", "change"); pg.wait_for_timeout(200)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(a.get("b") == 40 and a.get("a", 0) + a.get("b", 0) + a.get("c", 0) == 100, f"Regler: Summe 100 und gespeichert {a}")
            pg.goto(base + "#/c"); pg.wait_for_selector("main h1")
            pg.click("#such-btn"); pg.fill("#such-i", "nestle"); pg.wait_for_timeout(1500)
            check(pg.locator("#such-r a").count() >= 1, "Suche findet Nestlé")
            pg.keyboard.press("Escape"); check(pg.locator("#such").count() == 0, "Suche schliesst mit Escape")
            pg.goto(base + "#/mehr"); pg.wait_for_selector("#sp"); pg.click("#sp")
            pg.goto(base + "#/"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check(pg.locator(".spiel").count() == 0, "Spiel-Elemente abschaltbar")
            ver = pg.evaluate("import('./js/config.js').then(m => m.CONFIG.version)")
            check(ver == "3.0.0", f"Version {ver}")
        ctx.close()
    b.close()
print(("OK – " if not fehler else f"{len(fehler)} Fehler – ") + "v3_e2e" + ("" if AXE else " (ohne axe)"))
sys.exit(1 if fehler else 0)
