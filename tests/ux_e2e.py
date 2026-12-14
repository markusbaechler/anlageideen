"""Playwright 2.0 (mobile first): Start · Themen · Portfolio · Mehr, Anpassen-Sheet, globale Suche, Vollbild-Details.
Läuft bei 390 px (Handy), 768 px (Tablet) und 1366 px (Desktop); prüft ausserdem axe, CLS, horizontales Überlaufen
und Touch-Ziele. Deckt die mit «U» markierten Punkte der Funktionsliste docs/funktionsliste.md ab.
Aufruf: python3 tests/ux_e2e.py http://localhost:18555/ [ausgabeordner]"""
import sys, os, json, re
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:18555/"
out = sys.argv[2] if len(sys.argv) > 2 else "shots-ux"
os.makedirs(out, exist_ok=True)
AXE_PFAD = next((p for p in ["/workspace/ux/axe.min.js", "/workspace/anlageideen-audit/node_modules/axe-core/axe.min.js"] if os.path.exists(p)), None)
AXE = open(AXE_PFAD).read() if AXE_PFAD else None
fehler, info = [], {}
PROFIL = {"v": 1, "antworten": {"ziel": 3, "horizont": 2, "reaktion": 2, "erfahrung": 2, "einzeltitel": 1}, "erstellt": "2026-12-07T10:00:00Z", "geaendert": "2026-12-07T10:00:00Z"}
# Nur Verschiebungen seit dem letzten Seitenwechsel zählen: Die App wechselt Seiten per Hash, das Dokument bleibt dasselbe,
# deshalb würden gepufferte Einträge früherer Seiten/Interaktionen (Sheets, Aufklapper) sonst mitgezählt.
CLS_JS = "() => { window.__clsT = performance.now(); return new Promise(r => { let c = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput && e.startTime >= window.__clsT - 1500) c += e.value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => r(c), 1500); }); }"
SMALL_JS = """() => [...document.querySelectorAll('main button, main .chip, main .btn, main .tab, nav a, .botnav a, main summary, .sheet button, .sheet summary, .sheet input:not([type=range]), #such-btn')]
  .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('sr-only') && !e.closest('[hidden]'); })
  .map(e => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: Math.round(r.height), w: Math.round(r.width) }; })
  .filter(x => x.h < 40 || x.w < 24)"""

def check(c, m):
    if not c:
        fehler.append(m); print("FAIL", m, flush=True)

def hash_(pg):
    return pg.evaluate("location.hash")

def profil_setzen(pg):
    pg.goto(base); pg.evaluate("localStorage.clear(); sessionStorage.clear()")
    pg.evaluate("(p) => localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p))", PROFIL)

def sheet_zu(pg):
    if pg.locator(".sheet-wrap").count():
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)

def anpassen(pg, ab=None):
    sheet_zu(pg)
    pg.click("#anpassen-btn"); pg.wait_for_timeout(600)
    if ab:
        pg.evaluate(f"document.querySelector('.sheet [data-ab={ab}]').open = true"); pg.wait_for_timeout(200)

def acc_auf(pg):
    pg.evaluate("document.querySelectorAll('main details').forEach(d => d.open = true)"); pg.wait_for_timeout(200)

def opt(pg):
    return json.loads(pg.evaluate("localStorage.getItem('anlageideen:ergebnisOpt')") or "{}")

with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp, mob in [("390", {"width": 390, "height": 844}, True), ("768", {"width": 768, "height": 1024}, False), ("1366", {"width": 1366, "height": 900}, False)]:
        ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, locale="de-CH", reduced_motion="reduce", bypass_csp=True, accept_downloads=True)
        pg = ctx.new_page()
        errs = []
        pg.on("console", lambda m, n=name: errs.append(m.text[:150]) if m.type == "error" else None)
        pg.on("pageerror", lambda e, n=name: errs.append(str(e)[:150]))
        pg.on("dialog", lambda d: d.accept())

        # --- #1 Start ohne Profil: Einstieg, «Los geht's» -> Quiz (5 Fragen) -> Ergebnis auf Start
        pg.goto(base); pg.evaluate("localStorage.clear(); sessionStorage.clear()")
        pg.goto(base + "#/"); pg.wait_for_timeout(1200)
        check("Los geht's" in pg.inner_text("main"), f"{name} #1: Einstieg ohne Profil fehlt")
        if name == "390": pg.screenshot(path=f"{out}/390-start-ohne-profil.png")
        pg.get_by_role("link", name=re.compile("Los geht's")).click(); pg.wait_for_timeout(900)
        check(hash_(pg) == "#/profil/quiz", f"{name} #1: «Los geht's» öffnet nicht das Quiz ({hash_(pg)})")
        check(pg.evaluate("document.documentElement.classList.contains('vollbild')"), f"{name} #1: Quiz nicht im Vollbild")
        for k in [2, 3, 2, 2, 1]:
            pg.locator(".qcard:last-child .opt").nth(k).click(); pg.wait_for_timeout(650)
        pg.wait_for_timeout(1400)
        check(hash_(pg) in ("#/", ""), f"{name} #1: nach dem Quiz nicht auf Start ({hash_(pg)})")
        check(pg.locator(".m-hero #anpassen-btn").count() == 1, f"{name} #1: Modellportfolio nach Quiz fehlt")

        # --- #34 alte Links
        profil_setzen(pg)
        for alt in ["#/genius", "#/genius/ergebnis", "#/anlage"]:
            pg.goto(base + alt); pg.wait_for_timeout(1200)
            check(hash_(pg) in ("#/", "") and pg.locator("#anpassen-btn").count() == 1, f"{name} #34: {alt} leitet nicht auf Start mit Modell")
        pg.goto(base); pg.evaluate("localStorage.removeItem('anlageideen:nutzerprofil')")
        pg.goto(base + "#/genius"); pg.wait_for_timeout(1000)
        check(hash_(pg) == "#/profil/quiz", f"{name} #34: #/genius ohne Profil öffnet nicht das Quiz")

        # --- #3 Start mit Profil: Modell-Allokation als Hauptaussage, Navigation
        profil_setzen(pg)
        pg.goto(base + "#/"); pg.wait_for_timeout(1500)
        t = pg.inner_text("main")
        check("Dein Modellportfolio" in t and "% Aktien" in t, f"{name} #3: Modell-Allokation nicht Hauptaussage")
        check(pg.locator(".m-hero .donut-wrap svg").count() >= 1, f"{name} #3: Donut fehlt")
        nav = ".botnav" if vp["width"] < 900 else ".topnav"
        labels = [x.strip() for x in pg.locator(f"{nav} a").all_inner_texts()]
        check(labels == ["Start", "Themen", "Portfolio", "Mehr"], f"{name}: Navigation {labels}")
        check(pg.locator(f"{nav} a[aria-current=page]").inner_text().strip() == "Start", f"{name}: Start nicht markiert")
        # --- #16 Risikohinweis kompakt
        check(pg.locator("main .notice.risk").count() == 1, f"{name} #16: Risikohinweis auf Start nicht genau 1×")
        pg.screenshot(path=f"{out}/{name}-start.png")

        # --- #12–#15 Aufklapper auf Start
        for acc, muss in [("pos", "#out-panel"), ("grafik", "#charts .chart-card"), ("reg", "#regbars .rb"), ("methode", "#sicht-methode")]:
            d = pg.locator(f"details[data-acc={acc}]")
            check(d.count() == 1, f"{name} #{acc}: Aufklapper fehlt")
            if d.count():
                check(not d.evaluate("e => e.open"), f"{name}: Aufklapper {acc} sollte zu Beginn zu sein")
                d.locator(":scope > summary").click(); pg.wait_for_timeout(300)
                check(pg.locator(muss).count() >= 1, f"{name}: Inhalt von {acc} fehlt")
        check(pg.locator("#charts .chart-card").count() == 5, f"{name} #12: erwartet 5 Grafiken")
        check(pg.locator("#out-panel a[data-detail]").count() >= 3, f"{name} #13: Positionen ohne Detail-Links")
        check("MSCI" in pg.inner_text("#regbars"), f"{name} #14: Regionen ohne MSCI-Angabe")
        check("Anker" in pg.inner_text("#sicht-methode"), f"{name} #15: Methodik fehlt")
        pg.screenshot(path=f"{out}/{name}-start-aufklapper.png", full_page=True)

        # --- #4–#11 Anpassen-Sheet
        pg.evaluate("window.scrollTo(0,0)")
        anpassen(pg)
        check(pg.locator(".sheet-wrap").count() == 1 and pg.get_attribute(".sheet", "role") == "dialog", f"{name}: Anpassen-Sheet öffnet nicht als Dialog")
        check(pg.evaluate("document.activeElement && !!document.activeElement.closest('.sheet')"), f"{name}: Fokus nicht im Sheet")
        check("Vorschau" in pg.inner_text("#ap-vorschau"), f"{name} #11: Live-Vorschau fehlt")
        if name == "390": pg.screenshot(path=f"{out}/390-anpassen.png")
        # Fokusfalle: Tab bleibt im Sheet
        for _ in range(25): pg.keyboard.press("Tab")
        check(pg.evaluate("!!document.activeElement.closest('.sheet')"), f"{name}: Fokus verlässt das Sheet (Tab)")
        # #4 Umsetzung
        v0 = pg.inner_text(".einst")
        pg.click(".sheet [data-out='2']"); pg.wait_for_timeout(700)
        check(opt(pg).get("out") == "2", f"{name} #4: Variante B nicht gespeichert")
        check("Nur ETFs" in pg.inner_text("#ap-umsetzung-s"), f"{name} #4: Zusammenfassung im Sheet")
        pg.click(".sheet [data-out='1']"); pg.wait_for_timeout(700)
        # #7 Einzeltitel-Anteil
        pg.locator("#etr").evaluate("el => { el.value = 60; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }"); pg.wait_for_timeout(700)
        check(opt(pg).get("et") == 60, f"{name} #7: Einzeltitel-Anteil nicht gespeichert {opt(pg)}")
        # #5 Betrag, #6 Mindesttranche (Standard 5'000)
        pg.evaluate("document.querySelector('.sheet [data-ab=betrag]').open = true"); pg.wait_for_timeout(200)
        check("5’000" in pg.input_value("#tranche").replace("'", "’"), f"{name} #6: Standard-Mindesttranche nicht 5'000 ({pg.input_value('#tranche')})")
        pg.fill("#betrag", "250000"); pg.dispatch_event("#betrag", "change"); pg.wait_for_timeout(700)
        check(opt(pg).get("betrag") == 250000, f"{name} #5: Betrag nicht gespeichert {opt(pg)}")
        pg.fill("#tranche", "2500"); pg.dispatch_event("#tranche", "change"); pg.wait_for_timeout(700)
        check(opt(pg).get("minTrancheChf") == 2500, f"{name} #6: Mindesttranche nicht gespeichert {opt(pg)}")
        # #8 Regionen, #9 Schweiz
        pg.evaluate("document.querySelector('.sheet [data-ab=regionen]').open = true"); pg.wait_for_timeout(200)
        vor = pg.inner_text("#ap-vorschau")
        pg.click("[data-regpreset=sicht]"); pg.wait_for_timeout(700)
        check(opt(pg).get("regionen") == "sicht", f"{name} #8: persönliche Sicht nicht gewählt")
        pg.locator("#fak-reg-japan").evaluate("el => { el.value = 0; el.dispatchEvent(new Event('input', { bubbles: true })); }"); pg.wait_for_timeout(700)
        check(pg.inner_text("#ap-vorschau") != vor, f"{name} #11: Vorschau reagiert nicht auf Regionen-Regler")
        pg.fill("#sicht-name", "Testsicht"); pg.dispatch_event("#sicht-name", "change"); pg.wait_for_timeout(400)
        check("Testsicht" in pg.inner_text("[data-regpreset=sicht]"), f"{name} #8: Name der Sicht")
        pg.click("#sicht-reset"); pg.wait_for_timeout(600)
        pg.evaluate("document.querySelector('.sheet [data-ab=regionen]').open = true")
        pg.locator("#chr").evaluate("el => { el.value = 35; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }"); pg.wait_for_timeout(700)
        check(opt(pg).get("schweiz") == 35, f"{name} #9: Heimmarkt Schweiz nicht gespeichert {opt(pg)}")
        # #10 Megathemen
        pg.evaluate("document.querySelector('.sheet [data-ab=themen]').open = true"); pg.wait_for_timeout(200)
        pg.click("[data-tx='robotik']"); pg.wait_for_timeout(600)
        check(pg.locator("[data-tx='robotik'][aria-pressed=true]").count() == 1, f"{name} #10: Megathema nicht gewählt")
        pg.locator("#txa").evaluate("el => { el.value = 15; el.dispatchEvent(new Event('input', {bubbles:true})); }"); pg.wait_for_timeout(500)
        pg.click("#tx-reset"); pg.wait_for_timeout(500)
        check(pg.locator("[data-tx][aria-pressed=true]").count() == 0, f"{name} #10: Megathemen leeren")
        pg.screenshot(path=f"{out}/{name}-anpassen-offen.png")
        # Schliessen mit «Fertig», Einstellungen auf Start sichtbar, Reload behält sie
        pg.click("button[data-sheet-zu]"); pg.wait_for_timeout(700)
        check(pg.locator(".sheet-wrap").count() == 0, f"{name}: «Fertig» schliesst das Sheet nicht")
        e = pg.inner_text(".einst")
        check("250’000" in e.replace("'", "’") and "2’500" in e.replace("'", "’"), f"{name}: Einstellungen nicht auf Start zusammengefasst: {e}")
        pg.reload(); pg.wait_for_timeout(1500)
        check(opt(pg).get("betrag") == 250000 and opt(pg).get("minTrancheChf") == 2500, f"{name}: Einstellungen nach Reload weg")
        # Zurück-Taste schliesst das Sheet, ohne die Seite zu verlassen
        anpassen(pg)
        pg.go_back(); pg.wait_for_timeout(800)
        check(pg.locator(".sheet-wrap").count() == 0 and hash_(pg) in ("#/", ""), f"{name}: Zurück-Taste schliesst das Sheet nicht ({hash_(pg)})")
        check(pg.locator("#anpassen-btn").count() == 1, f"{name}: nach Schliessen per Zurück fehlt Start")

        # --- #23 globale Suche (Lupe, Taste «/»)
        pg.click("#such-btn"); pg.wait_for_timeout(700)
        check(pg.locator("#such-q").count() == 1, f"{name} #23: Suche öffnet nicht")
        pg.fill("#such-q", "nesn"); pg.wait_for_timeout(700)
        check(pg.locator("#such-res a.such-i").count() >= 1, f"{name} #23: keine Treffer für NESN")
        if name == "390": pg.screenshot(path=f"{out}/390-suche.png")
        pg.locator("#such-res a.such-i").first.click(); pg.wait_for_timeout(1400)
        check("/titel/" in hash_(pg) or "/etf/" in hash_(pg), f"{name} #23: Treffer öffnet kein Detail ({hash_(pg)})")
        check(pg.locator(".sheet-wrap").count() == 0, f"{name} #23: Such-Sheet nach Auswahl offen")
        pg.goto(base + "#/themen"); pg.wait_for_timeout(1000)
        pg.keyboard.press("/"); pg.wait_for_timeout(600)
        check(pg.locator("#such-q").count() == 1, f"{name} #23: Taste «/» öffnet die Suche nicht")
        pg.fill("#such-q", "robotik"); pg.wait_for_timeout(600)
        arten = pg.locator("#such-res .pill").all_inner_texts()
        check("Thema" in arten, f"{name} #23: Themen nicht in der Suche {arten[:5]}")
        sheet_zu(pg)

        # --- #18 Themenliste, #19 Thema mit Segmenten
        pg.goto(base + "#/themen"); pg.wait_for_timeout(1200)
        check(pg.locator(".tc-list .theme-card").count() == 18, f"{name} #18: erwartet 18 Themen, {pg.locator('.tc-list .theme-card').count()}")
        pg.screenshot(path=f"{out}/{name}-themen.png")
        pg.goto(base + "#/thema/quantencomputing"); pg.wait_for_timeout(1200)
        check(pg.locator(".seg-tabs .tab").count() == 4, f"{name} #19: Segmente der Kategorien fehlen")
        check(pg.locator(".th-kopf details").count() >= 1, f"{name} #19: Einschätzung nicht aufklappbar")
        pg.locator(".seg-tabs .tab").nth(2).click(); pg.wait_for_timeout(1000)
        check("loosers" in hash_(pg), f"{name} #19: Segment Kursverlierer ({hash_(pg)})")
        pg.screenshot(path=f"{out}/{name}-thema.png")

        # --- #21 Titel-Detail als Vollbild mit Sektionen
        pg.goto(base + "#/titel/quantencomputing/IONQ"); pg.wait_for_timeout(1500)
        check(pg.locator(".fs-bar").count() == 1, f"{name} #21: Vollbild-Kopf fehlt")
        if vp["width"] < 900:
            check(not pg.locator(".botnav").is_visible(), f"{name} #21: untere Navigation im Vollbild sichtbar")
        tabs = pg.locator(".fs-tabs .tab").all_inner_texts()
        check(tabs == ["Überblick", "Kurs", "Fundament", "Analysten", "Gerüchte"], f"{name} #21: Sektionen {tabs}")
        for tb in ["kurs", "fundamental", "analysten", "geruechte"]:
            pg.click(f"[data-tab={tb}]"); pg.wait_for_timeout(900)
            check(pg.locator(f"#p-{tb}").is_visible(), f"{name} #21: Sektion {tb} nicht sichtbar")
        pg.click("[data-tab=fazit]"); pg.wait_for_timeout(300)
        if name == "390": pg.screenshot(path=f"{out}/390-titel.png")
        pg.locator(".fs-back").click(); pg.wait_for_timeout(1000)
        check(hash_(pg).startswith("#/thema/quantencomputing"), f"{name} #21: Zurück aus Titel ({hash_(pg)})")
        # #17 ETF-Detail Vollbild
        pg.goto(base + "#/anlage/etf/SWDA"); pg.wait_for_timeout(1500)
        check(pg.locator(".fs-bar").count() == 1 and pg.locator("#chart svg").count() == 1, f"{name} #17: ETF-Detail")

        # --- #24/#26 Portfolio Schritte
        pg.goto(base + "#/portfolio"); pg.wait_for_timeout(1000)
        check(pg.locator(".steps2 a").count() == 2 and pg.locator("#pf-q").count() == 1, f"{name} #24: Portfolio Schritt 1")
        pg.goto(base + "#/portfolio/vergleich"); pg.wait_for_timeout(1200)
        check(pg.locator(".steps2 a[aria-current=step]").inner_text().strip().endswith("Vergleichen"), f"{name} #26: Schritt 2 nicht markiert")

        # --- #27–#31 Mehr
        pg.goto(base + "#/mehr"); pg.wait_for_timeout(1000)
        tm = pg.evaluate("document.querySelector('main').textContent")
        for s in ["Mein Profil", "Daten sichern", "Darstellung", "Zurücksetzen", "Methodik und Quellen", "Datenschutz", "Impressum", "2.0.0"]:
            check(s in tm, f"{name}: Mehr ohne «{s}»")
        pg.screenshot(path=f"{out}/{name}-mehr.png", full_page=True)
        with pg.expect_download() as dl:
            pg.click("#export")
        pfad = os.path.join(out, f"{name}-sicherung.json"); dl.value.save_as(pfad)
        check("daten" in json.load(open(pfad)), f"{name} #27: Export")
        pg.evaluate("localStorage.removeItem('anlageideen:ergebnisOpt')")
        pg.set_input_files("#import", pfad); pg.wait_for_timeout(800)
        check(pg.evaluate("!!localStorage.getItem('anlageideen:ergebnisOpt')"), f"{name} #27: Import stellt Einstellungen nicht wieder her: {pg.inner_text('#import-status')}")
        pg.click("#spiel", force=True); pg.wait_for_timeout(500)
        check(pg.evaluate("JSON.parse(localStorage.getItem('anlageideen:spiel')||'{}').an") is False, f"{name} #28: Schalter Fortschritt")
        pg.goto(base + "#/"); pg.wait_for_timeout(1200)
        check(pg.locator(".xp-line").count() == 0, f"{name} #28: Fortschritt trotz «aus» sichtbar")
        pg.goto(base + "#/mehr"); pg.wait_for_timeout(800)
        pg.click("#spiel", force=True); pg.wait_for_timeout(500)
        pg.goto(base + "#/info"); pg.wait_for_timeout(900)
        check(len(pg.inner_text("main")) > 500, f"{name} #30: Methodik")
        for h, s in [("#/datenschutz", "localStorage"), ("#/impressum", "Markus")]:
            pg.goto(base + h); pg.wait_for_timeout(800)
            check(s in pg.inner_text("main"), f"{name} #31: {h}")

        # --- #33 Scroll-Position bei Zurück
        pg.goto(base + "#/thema/quantencomputing"); pg.wait_for_timeout(1500)
        pg.evaluate("window.scrollTo(0, 700)"); pg.wait_for_timeout(400)
        y0 = pg.evaluate("scrollY")
        links = pg.locator("main a[href^='#/titel/']")
        ziel = None
        for i in range(links.count()):
            bb = links.nth(i).bounding_box()
            if bb and 120 < bb["y"] < vp["height"] - 120: ziel = links.nth(i); break
        if ziel:
            ziel.click(); pg.wait_for_timeout(1200)
            pg.go_back(); pg.wait_for_timeout(1800)
            y1 = pg.evaluate("scrollY")
            info[f"{name} scroll"] = [y0, y1]
            check(abs(y1 - y0) <= 60, f"{name} #33: Zurück-Scroll {y0} -> {y1}")
        else:
            check(False, f"{name} #33: kein Titel-Link im Sichtbereich")

        # --- axe, CLS, Überlauf, Touch-Ziele
        profil_setzen(pg)
        for r in ["#/", "#/themen", "#/thema/quantencomputing", "#/titel/quantencomputing/IONQ", "#/portfolio", "#/portfolio/vergleich", "#/mehr", "#/profil", "#/anlage/etf/SWDA", "#/info", "#/datenschutz", "#/impressum", "#/gibtsnicht"]:
            pg.goto(base + r); pg.wait_for_timeout(1400)
            cls = pg.evaluate(CLS_JS)  # vor dem Aufklappen messen (Aufklappen ist eine Nutzeraktion)
            acc_auf(pg)
            ax = []
            if AXE:
                pg.evaluate(AXE)
                ax = pg.evaluate("() => axe.run(document, { resultTypes: ['violations'] }).then(r => r.violations.filter(v => ['serious','critical'].includes(v.impact)).map(v => v.id + ':' + v.nodes.length + ':' + v.nodes.map(n => n.target.join(' ')).slice(0,3).join(',')))")
            ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            small = pg.evaluate(SMALL_JS) if mob else []
            info[f"{name} {r}"] = {"cls": round(cls, 4), "axe": ax, "ueberlauf": ov, "klein": small[:6]}
            check(not ax, f"{name} axe {r}: {ax}")
            check(cls <= 0.1, f"{name} CLS {r}: {cls:.3f}")
            check(ov <= 1, f"{name} Überlauf {r}: {ov}px")
            check(not small, f"{name} Touch-Ziele {r}: {small[:4]}")
        # axe im Anpassen-Sheet und in der Suche
        pg.goto(base + "#/"); pg.wait_for_timeout(1400)
        for was, oeff in [("anpassen", lambda: pg.click("#anpassen-btn")), ("suche", lambda: pg.click("#such-btn"))]:
            oeff(); pg.wait_for_timeout(800)
            pg.evaluate("document.querySelectorAll('.sheet details').forEach(d => d.open = true)"); pg.wait_for_timeout(300)
            if AXE:
                pg.evaluate(AXE)
                ax = pg.evaluate("() => axe.run(document.querySelector('.sheet-wrap'), { resultTypes: ['violations'] }).then(r => r.violations.filter(v => ['serious','critical'].includes(v.impact)).map(v => v.id + ':' + v.nodes.length + ':' + v.nodes.map(n => n.target.join(' ')).slice(0,3).join(',')))")
                info[f"{name} sheet {was}"] = {"axe": ax, "klein": pg.evaluate(SMALL_JS)[:6] if mob else []}
                check(not ax, f"{name} axe Sheet {was}: {ax}")
            if mob:
                small = pg.evaluate(SMALL_JS)
                check(not small, f"{name} Touch-Ziele Sheet {was}: {small[:4]}")
            sheet_zu(pg)
        if errs: fehler.append(f"{name} Konsole: {errs[:4]}")
        print(name, "fertig", flush=True)
        ctx.close()
    b.close()
json.dump(info, open(os.path.join(out, "ux_e2e.json"), "w"), ensure_ascii=False, indent=1)
if fehler:
    print("FEHLER:"); [print(" -", f) for f in fehler]; sys.exit(1)
print("ux_e2e: ok")
