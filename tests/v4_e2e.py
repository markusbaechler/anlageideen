"""Playwright-Test 4.0 (mobil zuerst): alle Hauptseiten bei 390 px (Handy), 768 px (Tablet) und 1366 px (Desktop).
Prüft: keine JS-Fehler, axe ohne Verstösse (Pflicht mit AXE_PFLICHT=1), kein horizontales Überlaufen, Touch-Ziele ≥ 44 px,
alte Links leiten weiter, strenge Content-Security-Policy ohne fremde Anfragen.
4.0: nur vier Reiter (Woche, Portfolio, Lage, Mehr), keine Buchstaben A–D, Woche ohne Widersprüche (ohne Profil genau eine Aufgabe,
     sonst Liste oder «nichts zu tun» mit nächstem Schritt, kein «verkaufen»), ein Regler Kern ↔ Megathemen (5-%-Raster, −/+,
     Tastatur, nur waagrechter Zug am Griff), Standard 90/10, Migration B+C → Kern, alter Sicherungscode wird übernommen,
     Kern ohne Einzeltitel, Megathemen als bewusste Wette, Lage mit drei Ampeln und aufklappbaren Details, ein einziger Hinweis.
Aufruf: python3 tests/v4_e2e.py http://localhost:18563/ [ausgabeordner]   (axe: AXE=/pfad/axe.min.js, sonst wird axe übersprungen)"""
import sys, os, json, re, base64
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:18563/"
out = sys.argv[2] if len(sys.argv) > 2 else None
if out: os.makedirs(out, exist_ok=True)
AXE_PFAD = next((p for p in [os.environ.get("AXE", ""), "/workspace/ux/axe.min.js", "node_modules/axe-core/axe.min.js"] if p and os.path.exists(p)), None)
AXE = open(AXE_PFAD).read() if AXE_PFAD else None
if os.environ.get("AXE_PFLICHT") and not AXE:
    sys.exit("axe.min.js nicht gefunden (AXE_PFLICHT gesetzt)")
PROFIL = {"v": 1, "antworten": {"ziel": 3, "horizont": 2, "reaktion": 2, "erfahrung": 2, "einzeltitel": 1}, "erstellt": "2026-12-07T10:00:00Z", "geaendert": "2026-12-07T10:00:00Z"}
SEITEN = ["#/", "#/portfolio", "#/portfolio/kern", "#/portfolio/megathemen", "#/portfolio/megathemen/ki-halbleiter", "#/lage", "#/lage/details", "#/lage/teuerung", "#/mehr", "#/bilanz",
          "#/methodik", "#/methodik/analyse36", "#/methodik/analyse37", "#/datenschutz", "#/sicherung", "#/profil", "#/profil/quiz", "#/etf/SMHV.SW", "#/etf/DEFV.SW", "#/etf/CHSPI.SW",
          "#/titel/NESN.SW", "#/titel/MELI", "#/titel/2330.TW", "#/thema/ki-halbleiter"]
ALT = {"#/a": "#/portfolio/kern", "#/a/sparplan": "#/portfolio/kern", "#/a/favoriten": "#/portfolio/kern", "#/a/themen": "#/portfolio/megathemen", "#/d": "#/portfolio/megathemen",
       "#/d/wasser": "#/portfolio/megathemen/wasser", "#/b": "#/lage", "#/c": "#/lage", "#/c/2026-W51": "#/lage", "#/lagebild": "#/lage/details", "#/beobachtung": "#/lage/teuerung",
       "#/aufteilung": "#/portfolio", "#/genius": "#/portfolio/kern", "#/themen": "#/portfolio/megathemen", "#/start": "#/", "#/info": "#/methodik", "#/impressum": "#/mehr",
       "#/anlage/aktie/ki-halbleiter/NVDA": "#/titel/NVDA", "#/portfolio/etf/CHSPI": "#/etf/CHSPI.SW", "#/titel/ki-halbleiter/NVDA": "#/titel/NVDA"}
KLEIN = """() => [...document.querySelectorAll('main button, main .chip, main .btn, main .prow, main input, main summary, main .kachel, nav a, #such-btn, .back')]
  .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; })
  .map(e => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: Math.round(r.height), w: Math.round(r.width) }; })
  .filter(x => x.h < 44 || x.w < 44)"""
fehler = []
def check(c, m):
    if not c: fehler.append(m); print("FAIL", m, flush=True)
def fnv(t):
    h = 0x811c9dc5
    for b in t.encode():
        h ^= b; h = (h * 0x01000193) & 0xffffffff
    return "%08x" % h
def alter_code(d):
    nutz = base64.urlsafe_b64encode(json.dumps({"v": 1, "t": "2026-12-10", "d": d}).encode()).decode().rstrip("=")
    return "MB1." + nutz + "." + fnv(nutz)
auf = lambda pg: json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")

with sync_playwright() as p:
    b = p.chromium.launch()
    for breite, hoehe in [(390, 844), (768, 1024), (1366, 900)]:
        ctx = b.new_context(viewport={"width": breite, "height": hoehe}, reduced_motion="reduce", bypass_csp=True, has_touch=True)
        pg = ctx.new_page()
        js = []
        pg.on("pageerror", lambda e: js.append(str(e)[:200]))
        pg.on("console", lambda m: js.append(m.text[:200]) if m.type == "error" else None)
        pg.goto(base); pg.evaluate("(p) => { localStorage.clear(); localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p)); }", PROFIL)
        wid = pg.evaluate("fetch('data/wetten.json').then(r => r.json()).then(d => d.wetten.map(w => w.id))")
        for h in SEITEN + ["#/wette/" + wid[0], "#/wette/" + wid[-1]]:
            n0 = len(js)
            pg.goto(base + h); pg.wait_for_selector("main h1", timeout=15000); pg.wait_for_timeout(450)
            check(len(js) == n0, f"{breite}px {h}: JS-Fehler {js[n0:]}")
            ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check(ov <= 0, f"{breite}px {h}: horizontales Überlaufen {ov}px")
            txt = pg.inner_text("main")
            bm = re.search(r"\b[ABCD] · |Bereich [ABCD]\b|Topf [ABCD]\b", txt)
            check(not bm, f"{breite}px {h}: Buchstaben A–D sichtbar " + (repr(txt[max(0, bm.start() - 50):bm.end() + 30]) if bm else ""))
            check("ß" not in txt, f"{breite}px {h}: ß statt ss")
            check(pg.locator(".disclaimer").count() == 0 and pg.locator("footer.foot").count() == 1, f"{breite}px {h}: genau ein Hinweis (Fuss)")
            if breite == 390:
                k = pg.evaluate(KLEIN)
                check(not k, f"{breite}px {h}: Touch-Ziele < 44 px {k[:4]}")
            if AXE:
                pg.add_script_tag(content=AXE)
                v = pg.evaluate("axe.run(document, { resultTypes: ['violations'] }).then(r => r.violations.map(v => v.id + ' (' + v.impact + '): ' + v.nodes.slice(0,2).map(n => n.target.join(' ')).join(', ')))")
                check(not v, f"{breite}px {h}: axe {v}")
        for alt, ziel in ALT.items():
            pg.goto(base + alt); pg.wait_for_timeout(600)
            check(pg.evaluate("location.hash") == ziel, f"{breite}px Weiterleitung {alt} -> {pg.evaluate('location.hash')} (erwartet {ziel})")
        # Navigation: vier Reiter
        pg.goto(base + "#/"); pg.wait_for_selector("main h1")
        nav = ".botnav a" if breite < 900 else ".topnav a"
        check(pg.locator(nav).all_inner_texts() == ["Woche", "Portfolio", "Lage", "Mehr"], f"{breite}px: vier Reiter {pg.locator(nav).all_inner_texts()}")
        if breite == 1366:
            mb = pg.locator("main").bounding_box()
            check(mb["width"] <= 780 and abs((mb["x"] + mb["width"] / 2) - 683) < 20, f"Desktop: zentrierte Karte {mb}")
        if breite == 390:
            # Woche ohne Profil: genau eine Aufgabe
            pg.evaluate("localStorage.clear()"); pg.goto(base + "#/"); pg.reload(); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check(pg.inner_text("main h1") == "Diese Woche: Profil bestimmen", "Woche ohne Profil: Titel " + pg.inner_text("main h1"))
            check(pg.locator("main .todos").count() == 0 and pg.locator("#profil-aufgabe").count() == 1 and pg.locator("main h1").count() == 1, "Woche ohne Profil: nur die Aufgabe Profil")
            check("verkauf" not in pg.inner_text("main .hero").lower(), "Woche: kein «verkaufen» im Kopf")
            if out: pg.screenshot(path=os.path.join(out, "390-woche-ohne-profil.png"), full_page=True)
            # neuer Nutzer: Standard Kern 90 / Megathemen 10
            pg.goto(base + "#/portfolio"); pg.wait_for_selector("#r-mega"); pg.wait_for_timeout(200)
            check(pg.eval_on_selector("#r-mega", "e => e.value") == "10" and "90" in pg.inner_text("#o-kern"), "neuer Nutzer: Kern 90 %, Megathemen 10 %")
            check(pg.locator("main input[type=range]").count() == 1, "genau ein Regler")
            # Profil gesetzt: Woche mit Liste oder «nichts zu tun» + nächster Schritt
            pg.evaluate("(p) => localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p))", PROFIL)
            pg.goto(base + "#/"); pg.reload(); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            h1 = pg.inner_text("main h1")
            check(h1 in ("Diese Woche zu tun", "Diese Woche nichts zu tun", "Alles erledigt"), "Woche mit Profil: Titel " + h1)
            check(pg.locator("main h1").count() == 1 and "Profil bestimmen" not in pg.inner_text("main"), "Woche mit Profil: keine widersprüchlichen Titel")
            check("verkauf" not in pg.inner_text("main .hero").lower(), "Woche mit Profil: kein «verkaufen» im Kopf")
            zeilen = pg.locator("main .todos .todo").all_inner_texts()
            check(all("Wette" not in z for z in zeilen), f"Woche: keine Wetten {zeilen}")
            if zeilen:
                check(any("Kern aufbauen" in z for z in zeilen), f"Woche: Kern aufbauen {zeilen}")
                pg.locator("main .todos .todo-ok").first.click(); pg.wait_for_timeout(300)
                check(pg.locator("main details.mehr .todo.done").count() == 1, "Woche: erledigt wandert nach unten")
                if out: pg.screenshot(path=os.path.join(out, "390-woche-erledigt.png"), full_page=True)
                pg.evaluate("localStorage.removeItem('anlageideen:erledigt')")
            else:
                check(pg.locator("#naechst").count() == 1, "Woche: nächster Schritt")
            # Regler Kern ↔ Megathemen
            pg.evaluate("localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 100000, a: 90, b: 0, c: 0, d: 10, tranche: 5000, sparplan: 500}))")
            pg.goto(base + "#/portfolio"); pg.reload(); pg.wait_for_selector("#r-mega"); pg.wait_for_timeout(300)
            check(pg.locator(".rg-btn").count() == 2, "zwei Tasten −/+")
            pg.click("#p-mega"); pg.wait_for_timeout(150); a = auf(pg)
            check(a.get("d") == 15 and a.get("a") == 85 and a.get("b") == 0 and a.get("c") == 0, f"+ Megathemen: {a}")
            pg.click("#m-mega"); pg.click("#m-mega"); pg.wait_for_timeout(150); a = auf(pg)
            check(a.get("d") == 5 and a.get("a") == 95, f"− zweimal: {a}")
            pg.focus("#r-mega"); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(150); a = auf(pg)
            check(a.get("d") == 10 and a.get("a") == 90, f"Pfeiltaste +5: {a}")
            pg.keyboard.press("End"); pg.wait_for_timeout(150); a = auf(pg)
            check(a.get("d") == 100 and a.get("a") == 0, f"Ende 100 %: {a}")
            pg.keyboard.press("Home"); pg.wait_for_timeout(150); pg.keyboard.press("ArrowRight"); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(150); a = auf(pg)
            check(a.get("d") == 10, f"Pos1 und zweimal +: {a}")
            stand = lambda: pg.eval_on_selector("#r-mega", "e => e.value")
            vorher = stand()
            bb = pg.locator("#r-mega").bounding_box()
            pg.mouse.click(bb["x"] + bb["width"] * 0.9, bb["y"] + bb["height"] / 2); pg.wait_for_timeout(150)
            check(stand() == vorher, f"Tippen auf die Spur ändert nichts ({vorher} -> {stand()})")
            cdp = ctx.new_cdp_session(pg)
            def wischen(dx, dy, auf_griff=True):
                bb = pg.locator("#r-mega").bounding_box()
                v = float(stand())
                x = bb["x"] + 14 + v / 100 * (bb["width"] - 28) if auf_griff else bb["x"] + bb["width"] * 0.9
                y = bb["y"] + bb["height"] / 2
                cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                for i in range(1, 9):
                    cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + dx * i / 8, "y": y + dy * i / 8}]})
                    pg.wait_for_timeout(16)
                cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                pg.wait_for_timeout(200)
            pg.locator("#r-mega").scroll_into_view_if_needed(); vorher = stand()
            wischen(3, -160)
            check(stand() == vorher, f"senkrechtes Wischen ändert nichts ({vorher} -> {stand()})")
            pg.locator("#r-mega").scroll_into_view_if_needed(); pg.wait_for_timeout(200); vorher = stand()
            wischen(80, 2)
            a = auf(pg)
            check(stand() != vorher and a.get("d", 0) % 5 == 0 and a.get("a", 0) + a.get("d", 0) == 100, f"waagrechter Zug verschiebt im 5-%-Raster ({vorher} -> {stand()}, {a})")
            pg.mouse.move(0, 0)
            if out: pg.screenshot(path=os.path.join(out, "390-portfolio-aufteilung.png"), full_page=True)
            # Migration: alter Stand mit B und C -> Kern
            pg.evaluate("localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 100000, a: 60, b: 15, c: 15, d: 10, tranche: 5000, sparplan: 500}))")
            pg.goto(base + "#/portfolio"); pg.reload(); pg.wait_for_selector("#r-mega"); pg.wait_for_timeout(300)
            a = auf(pg)
            check(a.get("a") == 90 and a.get("d") == 10 and a.get("b") == 0 and a.get("c") == 0, f"Migration B+C -> Kern: {a}")
            check(pg.locator("#migr").count() == 1 and "30" in pg.inner_text("#migr"), "Migration: Hinweis mit altem Anteil")
            pg.reload(); pg.wait_for_selector("#r-mega"); pg.wait_for_timeout(200)
            check(pg.locator("#migr").count() == 0, "Migration: Hinweis nur einmal")
            # Kern: nur ETFs, Hinweis auf den Test, Sparplan
            pg.goto(base + "#/portfolio/kern"); pg.wait_for_selector("#pan-kern:not([hidden])"); pg.wait_for_timeout(300)
            check(pg.locator('#pan-kern a[href^="#/titel/"]').count() == 0 and pg.locator("#ohne-einzeltitel").count() == 1, "Kern ohne Einzeltitel, mit Hinweis")
            check(pg.locator("#sparliste .prow").count() >= 1, "Kern: Sparplan-Liste")
            check(pg.locator("#pan-aufteilung").is_hidden() and pg.locator("#pan-megathemen").is_hidden(), "Reiter: nur ein Teil sichtbar")
            # Megathemen
            pg.evaluate("localStorage.removeItem('anlageideen:themenWahl')")
            pg.goto(base + "#/portfolio/megathemen"); pg.reload(); pg.wait_for_selector("#dsum"); pg.wait_for_timeout(300)
            check("nicht statistisch belegt" in pg.inner_text("#mega-wette"), "Megathemen: bewusste Wette")
            check(pg.locator(".dth").count() == 18, f"Megathemen: 18 Themen ({pg.locator('.dth').count()})")
            pg.click("#d-alle"); pg.wait_for_timeout(200)
            check(len(json.loads(pg.evaluate("localStorage.getItem('anlageideen:themenWahl')") or "[]")) == 18 and "reicht es für 2 von" in pg.inner_text("#dsum"), "Megathemen: Auswahl und Mindesttranche-Hinweis")
            pg.click("#d-keine"); pg.click('.switch[data-id="cybersecurity"]'); pg.wait_for_timeout(150)
            check(json.loads(pg.evaluate("localStorage.getItem('anlageideen:themenWahl')")) == ["cybersecurity"], "Megathemen: Schalter speichert")
            pg.click('#dt-wasser summary'); pg.wait_for_timeout(200)
            check(all(g in pg.inner_text("#dt-wasser") for g in ["ETF CHF", "ETF USD", "Aktien CH"]), "Megathemen: Gruppen sichtbar")
            pg.goto(base + "#/"); pg.reload(); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check(any("Cybersecurity" in z or "Cyber" in z for z in pg.locator("main .todos .todo").all_inner_texts()), "Woche: Erstkauf Megathema")
            # Lage
            pg.goto(base + "#/lage"); pg.wait_for_selector(".ampeln"); pg.wait_for_timeout(300)
            check(pg.locator(".ampeln > li").count() == 3, "Lage: drei Ampeln")
            for i in ("amp-konj", "amp-trend", "amp-teuer"):
                check("Stand" in pg.inner_text("#" + i), f"Lage {i}: Stand")
            check("nicht gesichert" in pg.inner_text("#amp-teuer") and "ohne Geld" in pg.inner_text("#amp-teuer"), "Teuerungsschutz: nicht gesichert, ohne Geld")
            check(not pg.locator("#lage-details").get_attribute("open") is not None, "Details zu Beginn zu")
            check(pg.locator('#lage-test a[href="#/methodik/analyse36"]').count() == 1, "Lage: Hinweis auf den Test")
            pg.click("#lage-details summary"); pg.wait_for_timeout(200)
            check(pg.locator("#lb-b").is_visible() and pg.locator("#lb-c").is_visible(), "Lage: Details aufklappbar")
            pg.click("#lage-teuerung summary"); pg.wait_for_timeout(200)
            check(pg.locator("#beob-log tbody tr").count() >= 1 and "Start" in pg.inner_text("#beob-log"), "Teuerungsschutz: Live-Protokoll")
            if out: pg.screenshot(path=os.path.join(out, "390-lage-details.png"), full_page=True)
            # Methodik
            pg.goto(base + "#/methodik/analyse37"); pg.wait_for_selector("#m-analyse37[open]")
            check("nicht bestanden" in pg.inner_text("#m-analyse37"), "Methodik: Favoriten-Test nicht bestanden")
            # Mehr, Version, Bilanz
            pg.goto(base + "#/mehr"); pg.wait_for_selector("#version")
            vt = pg.inner_text("#version")
            check("4.0.0" in vt and "Lagebild" in vt and "Private Nutzung" in vt, "Mehr: Version 4.0.0 und Datenstand")
            check(pg.locator('a[href="#/impressum"]').count() == 0, "kein Impressum-Link")
            pg.goto(base + "#/bilanz"); pg.wait_for_selector("main h1")
            check(pg.locator('main a[href^="#/wette/"]').count() == len(wid), "Bilanz: alle alten Wetten")
            pg.goto(base + "#/wette/" + wid[0]); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check("ohne Geld" in pg.inner_text("main .w-top"), "alte Wette: ohne Geld")
            # Suche, Spiel
            pg.click("#such-btn"); pg.fill("#such-i", "nestle"); pg.wait_for_timeout(1500)
            check(pg.locator("#such-r a").count() >= 1, "Suche findet Nestlé")
            pg.keyboard.press("Escape"); check(pg.locator("#such").count() == 0, "Suche schliesst mit Escape")
            ver = pg.evaluate("import('./js/config.js').then(m => m.CONFIG.version)")
            check(ver == "4.0.0", f"Version {ver}")
            # Sicherungscode: hin und zurück und alter Code aus 3.5 mit B/C
            pg.evaluate("localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 321000, a: 85, b: 0, c: 0, d: 15, tranche: 5000, sparplan: 700})); localStorage.setItem('anlageideen:sparTag', '12')")
            pg.goto(base + "#/sicherung"); pg.wait_for_selector("#sc-code")
            code = pg.input_value("#sc-code")
            check(code.startswith("MB1."), "Sicherungscode erzeugt")
            pg.fill("#sc-ein", "MB1.kaputt.00000000"); pg.click("#sc-pruef"); pg.wait_for_timeout(200)
            check(pg.locator("#sc-msg [role=alert]").count() == 1, "ungültiger Code: Meldung")
            pg.evaluate("localStorage.clear()")
            pg.fill("#sc-ein", code); pg.click("#sc-pruef"); pg.wait_for_selector("#sc-ok"); pg.click("#sc-ok"); pg.wait_for_timeout(500)
            a = auf(pg)
            check(a.get("vermoegen") == 321000 and a.get("d") == 15 and pg.evaluate("localStorage.getItem('anlageideen:sparTag')") == "12", f"Code übernommen {a}")
            alt = alter_code({"aufteilung": {"vermoegen": 200000, "a": 60, "b": 20, "c": 10, "d": 10, "tranche": 5000, "sparplan": 800}, "themenWahl": ["wasser"], "sparTag": 5})
            pg.goto(base + "#/sicherung"); pg.wait_for_selector("#sc-ein")
            pg.fill("#sc-ein", alt); pg.click("#sc-pruef"); pg.wait_for_selector("#sc-ok")
            check("Kern 90" in pg.inner_text("#sc-msg"), "alter Code: Zusammenfassung mit Kern 90 % " + pg.inner_text("#sc-msg")[:120])
            pg.click("#sc-ok"); pg.wait_for_timeout(500)
            a = auf(pg)
            check(a.get("a") == 90 and a.get("d") == 10 and a.get("b") == 0 and a.get("c") == 0 and a.get("vermoegen") == 200000, f"alter Code (3.5, B 20 / C 10) importiert: {a}")
        ctx.close()
    # strenge CSP ohne Umgehung – App läuft, keine Verstösse, keine fremden Anfragen
    ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    pg = ctx.new_page()
    meld, fremd = [], []
    pg.on("console", lambda m: meld.append(m.text[:160]) if m.type in ("error", "warning") and ("Content Security Policy" in m.text or "Refused" in m.text) else None)
    pg.on("pageerror", lambda e: meld.append(str(e)[:160]))
    pg.on("request", lambda r: fremd.append(r.url) if not r.url.startswith(base.split("#")[0].rsplit("/", 1)[0]) and not r.url.startswith("data:") else None)
    for h in ["#/", "#/portfolio", "#/lage", "#/methodik", "#/sicherung", "#/titel/MELI"]:
        pg.goto(base + h); pg.wait_for_selector("main h1", timeout=15000); pg.wait_for_timeout(400)
    check(not meld, f"CSP: keine Verstösse/Fehler {meld[:3]}")
    check(not fremd, f"keine Anfragen an fremde Server {fremd[:3]}")
    ctx.close()
    b.close()
print(("OK – " if not fehler else f"{len(fehler)} Fehler – ") + "v4_e2e" + ("" if AXE else " (ohne axe)"))
sys.exit(1 if fehler else 0)
