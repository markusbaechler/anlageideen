"""Playwright-Test 3.2 (mobil zuerst): alle Hauptseiten bei 390 px (Handy), 768 px (Tablet) und 1366 px (Desktop).
Prüft: keine JS-Fehler, axe ohne Verstösse, kein horizontales Überlaufen, Touch-Ziele ≥ 44 px, alte Links leiten weiter,
vier Regler halten die Summe 100 %, alter 3.0-Stand wird mit D = 0 % übernommen, Bereich D (Themen aufklappen, fünf Gruppen,
Auswahl speichern, Mindesttranche-Hinweis), A ohne Megathemen, Suche findet Titel, Spiel-Elemente lassen sich abschalten.
3.2: Startseite «Diese Woche zu tun» (Zeilen, Erledigt, Töpfe), Navigation unten, Detail mit Begründung und Quellen, Zurück.
3.3: Sicherungscode (hin und zurück, ungültiger Code), Analysten-Karte, X-Stimmung, «Kurs vom …», Methodik, Version unter Mehr,
     strenge Content-Security-Policy ohne Umgehung (keine Fehler), axe Pflicht mit AXE_PFLICHT=1 (CI).
Aufruf: python3 tests/v3_e2e.py http://localhost:18563/ [ausgabeordner]   (axe: AXE=/pfad/axe.min.js, sonst wird axe übersprungen)"""
import sys, os, json, re
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:18563/"
out = sys.argv[2] if len(sys.argv) > 2 else None
if out: os.makedirs(out, exist_ok=True)
AXE_PFAD = next((p for p in [os.environ.get("AXE", ""), "/workspace/ux/axe.min.js", "node_modules/axe-core/axe.min.js"] if p and os.path.exists(p)), None)
AXE = open(AXE_PFAD).read() if AXE_PFAD else None
if os.environ.get("AXE_PFLICHT") and not AXE:
    sys.exit("axe.min.js nicht gefunden (AXE_PFLICHT gesetzt)")
PROFIL = {"v": 1, "antworten": {"ziel": 3, "horizont": 2, "reaktion": 2, "erfahrung": 2, "einzeltitel": 1}, "erstellt": "2026-12-07T10:00:00Z", "geaendert": "2026-12-07T10:00:00Z"}
SEITEN = ["#/", "#/aufteilung", "#/a", "#/a/sparplan", "#/a/favoriten", "#/b", "#/c", "#/d", "#/d/ki-halbleiter", "#/d/sicherheit", "#/etf/SMHV.SW", "#/bilanz", "#/mehr", "#/methodik",
          "#/datenschutz", "#/sicherung", "#/etf/DEFV.SW", "#/profil", "#/profil/quiz", "#/titel/NESN.SW", "#/titel/MELI", "#/titel/2330.TW", "#/etf/CHSPI.SW", "#/thema/ki-halbleiter"]
ALT = {"#/genius": "#/a", "#/anlage": "#/a", "#/themen": "#/d", "#/a/themen": "#/d", "#/portfolio": "#/aufteilung", "#/start": "#/", "#/info": "#/methodik", "#/impressum": "#/mehr",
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
        ctx = b.new_context(viewport={"width": breite, "height": hoehe}, reduced_motion="reduce", bypass_csp=True, has_touch=True)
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
            if out and breite == 390 and h in ("#/", "#/b", "#/c", "#/d/ki-halbleiter", "#/aufteilung", "#/mehr", "#/etf/DEFV.SW"):
                pg.screenshot(path=os.path.join(out, f"{breite}-{h.strip('#/').replace('/', '-') or 'start'}.png"))
        for alt, ziel in ALT.items():
            pg.goto(base + alt); pg.wait_for_timeout(700)
            check(pg.evaluate("location.hash") == ziel, f"{breite}px Weiterleitung {alt} -> {pg.evaluate('location.hash')} (erwartet {ziel})")
        if breite == 390:
            pg.goto(base + "#/aufteilung"); pg.wait_for_selector("#r-a")
            check(pg.locator("main input[type=range]").count() == 4, "vier Regler A–D")
            pg.fill("#r-b", "40"); pg.dispatch_event("#r-b", "change"); pg.wait_for_timeout(200)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            summe = lambda a: sum(a.get(k, 0) for k in "abcd")
            check(a.get("b") == 40 and summe(a) == 100, f"Regler: Summe 100 und gespeichert {a}")
            pg.fill("#r-d", "25"); pg.dispatch_event("#r-d", "change"); pg.wait_for_timeout(200)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(a.get("d") == 25 and summe(a) == 100, f"Regler D: Summe 100 {a}")
            check("CHF" in pg.inner_text("#o-d"), "Regler D zeigt CHF-Betrag")
            # 3.1.1: 5-%-Schritte, −/+-Tasten, Tippen auf die Spur und senkrechtes Wischen ändern nichts
            raster = lambda a: all(a.get(k, 0) % 5 == 0 for k in "abcd")
            pg.evaluate("localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 100000, a: 70, b: 10, c: 10, d: 10, tranche: 5000, sparplan: 500}))")
            pg.reload(); pg.wait_for_selector("#r-d"); pg.wait_for_timeout(300)
            check(pg.locator(".rg-btn").count() == 8, "8 Tasten −/+ für A–D")
            labels = pg.eval_on_selector_all(".rg-btn", "es => es.map(e => e.getAttribute('aria-label'))")
            check("A um 5 % verringern" in labels and "D um 5 % erhöhen" in labels, f"aria-labels {labels}")
            klein = pg.eval_on_selector_all(".rg-btn", "es => es.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }).filter(([w, h]) => w < 44 || h < 44)")
            check(not klein, f"−/+-Tasten ≥ 44 px {klein}")
            pg.click("#p-d"); pg.wait_for_timeout(150)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(a.get("d") == 15 and a.get("a") == 65 and summe(a) == 100, f"Taste + D: {a}")
            pg.click("#m-d"); pg.click("#m-d"); pg.wait_for_timeout(150)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(a.get("d") == 5 and summe(a) == 100 and raster(a), f"Taste − D zweimal: {a}")
            pg.focus("#r-b"); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(150)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(a.get("b") % 5 == 0 and summe(a) == 100 and raster(a), f"Pfeiltaste Schritt 5: {a}")
            b_vor = a.get("b")
            pg.keyboard.press("ArrowLeft"); pg.wait_for_timeout(150)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(a.get("b") == b_vor - 5, f"Pfeiltaste links −5: {a}")
            stand = lambda: pg.evaluate("['a','b','c','d'].map(k => document.getElementById('r-' + k).value).join('/')")
            vorher = stand()
            # Tippen auf die Spur (weit weg vom Griff)
            box = pg.locator("#r-a").bounding_box()
            pg.mouse.click(box["x"] + box["width"] * 0.95, box["y"] + box["height"] / 2); pg.wait_for_timeout(150)
            check(stand() == vorher, f"Tippen auf die Spur ändert nichts ({vorher} -> {stand()})")
            # Senkrechtes Wischen über den Griff (Touch)
            cdp = ctx.new_cdp_session(pg)
            def wischen(sel, dx, dy, auf_griff=True):
                bb = pg.locator(sel).bounding_box()
                v = float(pg.eval_on_selector(sel, "e => e.value"))
                x = bb["x"] + 14 + v / 100 * (bb["width"] - 28) if auf_griff else bb["x"] + bb["width"] * 0.9
                y = bb["y"] + bb["height"] / 2
                cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                for i in range(1, 9):
                    cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + dx * i / 8, "y": y + dy * i / 8}]})
                    pg.wait_for_timeout(16)
                cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                pg.wait_for_timeout(200)
            pg.locator("#r-b").scroll_into_view_if_needed()
            vorher = stand()
            wischen("#r-b", 3, -160)
            check(stand() == vorher, f"senkrechtes Wischen über den Griff ändert nichts ({vorher} -> {stand()})")
            wischen("#r-a", 0, -120, auf_griff=False)
            check(stand() == vorher, f"senkrechtes Wischen über die Spur ändert nichts ({vorher} -> {stand()})")
            pg.locator("#r-b").scroll_into_view_if_needed(); pg.wait_for_timeout(200)
            vorher = stand()
            wischen("#r-b", 60, 2)
            nach = stand()
            check(nach != vorher and summe(json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")) == 100, f"waagrechter Zug am Griff verschiebt ({vorher} -> {nach})")
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(raster(a), f"Zug rastet auf 5 % ein {a}")
            pg.mouse.move(0, 0)
            # Migration: Stand aus 3.0 (drei Töpfe) -> D = 0 %, A/B/C unverändert
            pg.evaluate("localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 100000, a: 80, b: 10, c: 10, tranche: 5000, sparplan: 500}))")
            pg.reload(); pg.wait_for_selector("#r-d"); pg.wait_for_timeout(300)
            check(pg.eval_on_selector("#r-d", "e => e.value") == "0" and pg.eval_on_selector("#r-a", "e => e.value") == "80", "Migration 3.0: D = 0 %, A = 80 %")
            # A ohne Megathemen
            pg.goto(base + "#/a"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check(pg.locator("#tab-themen").count() == 0 and "Megathemen-Beimischung" not in pg.inner_text("main"), "A ohne Megathemen")
            # Bereich D: Vermögen 100'000, D 10 % -> 10'000, Tranche 5'000 -> höchstens 2 Themen mit Betrag
            pg.evaluate("localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 100000, a: 70, b: 10, c: 10, d: 10, tranche: 5000, sparplan: 500})); localStorage.removeItem('anlageideen:themenWahl')")
            pg.goto(base + "#/d"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check(pg.locator(".dth").count() == 18, f"D: 18 Themen ({pg.locator('.dth').count()})")
            check("Noch keine Themen gewählt" in pg.inner_text("#dsum"), "D: Hinweis ohne Auswahl")
            pg.click("#d-alle"); pg.wait_for_timeout(200)
            wahl = json.loads(pg.evaluate("localStorage.getItem('anlageideen:themenWahl')") or "[]")
            check(len(wahl) == 18, f"D: Auswahl gespeichert ({len(wahl)})")
            check("reicht es für 2 von" in pg.inner_text("#dsum"), "D: Mindesttranche-Hinweis bei kleinem Betrag")
            check(pg.locator("#dsum .plist li").count() == 2, "D: zwei Themen mit Betrag")
            pg.click("#d-keine"); pg.wait_for_timeout(100)
            pg.click('.switch[data-id="cybersecurity"]'); pg.wait_for_timeout(100)
            check(json.loads(pg.evaluate("localStorage.getItem('anlageideen:themenWahl')")) == ["cybersecurity"], "D: Schalter speichert ein Thema")
            check("10’000" in pg.inner_text("#dv-cybersecurity") or "10'000" in pg.inner_text("#dv-cybersecurity"), "D: ganzer Betrag auf ein Thema")
            pg.click('#dt-wasser summary'); pg.wait_for_timeout(200)
            txt = pg.inner_text("#dt-wasser")
            check(all(g in txt for g in ["ETF CHF", "ETF USD", "ETF übrige", "Aktien CH", "Aktien übrige"]), "D: fünf Gruppen sichtbar")
            check("keine passenden Titel gefunden" in txt, "D: leere Gruppe sichtbar markiert")
            pg.goto(base + "#/d/amr"); pg.wait_for_selector("#dt-amr details[open]")
            check(pg.locator("#dt-amr .dth-in .nodata").count() >= 3, "D: AMR ohne ETF, leere Gruppen markiert")
            pg.goto(base + "#/c"); pg.wait_for_selector("main h1")
            pg.click("#such-btn"); pg.fill("#such-i", "nestle"); pg.wait_for_timeout(1500)
            check(pg.locator("#such-r a").count() >= 1, "Suche findet Nestlé")
            pg.keyboard.press("Escape"); check(pg.locator("#such").count() == 0, "Suche schliesst mit Escape")
            pg.goto(base + "#/mehr"); pg.wait_for_selector("#sp"); pg.click("#sp")
            pg.goto(base + "#/"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check(pg.locator(".spiel").count() == 0, "Spiel-Elemente abschaltbar")
            ver = pg.evaluate("import('./js/config.js').then(m => m.CONFIG.version)")
            check(ver == "3.4.0", f"Version {ver}")
            # 3.3: Version und Datenstand unter Mehr
            pg.goto(base + "#/mehr"); pg.wait_for_selector("#version")
            vt = pg.inner_text("#version")
            check("3.4.0" in vt and "Kurse" in vt and "Private Nutzung" in vt, "Mehr: Version und Datenstand sichtbar")
            check(pg.locator('a[href="#/impressum"]').count() == 0, "kein Impressum-Link mehr")
            # 3.3: Sicherungscode hin und zurück
            pg.evaluate("localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 321000, a: 55, b: 15, c: 15, d: 15, tranche: 5000, sparplan: 700})); localStorage.setItem('anlageideen:sparTag', '12'); localStorage.setItem('anlageideen:themenWahl', JSON.stringify(['wasser']))")
            pg.goto(base + "#/sicherung"); pg.wait_for_selector("#sc-code")
            code = pg.input_value("#sc-code")
            check(code.startswith("MB1.") and len(code) < 3000, f"Sicherungscode erzeugt ({len(code)} Zeichen)")
            if out: pg.screenshot(path=os.path.join(out, "390-sicherungscode.png"), full_page=True)
            pg.fill("#sc-ein", "MB1.kaputt.00000000"); pg.click("#sc-pruef"); pg.wait_for_timeout(200)
            check(pg.locator("#sc-msg [role=alert]").count() == 1, "ungültiger Code: Meldung")
            pg.evaluate("localStorage.clear()")
            pg.fill("#sc-ein", code); pg.click("#sc-pruef"); pg.wait_for_selector("#sc-ok")
            check("Aufteilung" in pg.inner_text("#sc-msg"), "gültiger Code: Zusammenfassung")
            if out: pg.screenshot(path=os.path.join(out, "390-sicherungscode-pruefen.png"), full_page=True)
            pg.click("#sc-ok"); pg.wait_for_timeout(600)
            a = json.loads(pg.evaluate("localStorage.getItem('anlageideen:aufteilung')") or "{}")
            check(a.get("vermoegen") == 321000 and pg.evaluate("localStorage.getItem('anlageideen:sparTag')") == "12" and pg.evaluate("location.hash") == "#/", f"Code übernommen {a}")
            # 3.3: ungültige Werte im Speicher werden verworfen
            pg.evaluate("localStorage.setItem('anlageideen:sparTag', '99'); localStorage.setItem('anlageideen:themenWahl', '\"<img>\"')")
            pg.goto(base + "#/a/sparplan"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check(pg.evaluate("localStorage.getItem('anlageideen:sparTag')") is None, "ungültiger Sparplan-Tag verworfen")
            # 3.3: Wette mit Analysten-Karte und X-Stimmung
            wd = pg.evaluate("fetch('data/wetten.json').then(r => r.json())")
            mit_a = next((w for w in wd["wetten"] if w.get("analysten") and w["status"] in ("offen", "geplant") and w["bereich"] == "C" and any(f["typ"] == "analyst" for f in w.get("fakten", []))), None) \
                or next((w for w in wd["wetten"] if w.get("analysten")), None)
            if mit_a:
                pg.goto(base + "#/wette/" + mit_a["id"]); pg.wait_for_selector("main h1"); pg.wait_for_timeout(500)
                check(pg.locator("main h2:text-is('Analysten')").count() == 1, "Wette: Analysten-Karte")
                if out: pg.screenshot(path=os.path.join(out, "390-wette-analysten.png"), full_page=True)
            mit_x = next((w for w in wd["wetten"] if w.get("xStimmung")), None)
            if mit_x:
                pg.goto(base + "#/wette/" + mit_x["id"]); pg.wait_for_selector("main h1"); pg.wait_for_timeout(500)
                check("Stimmung auf X" in pg.inner_text(".xs") and "nicht eingerechnet" in pg.inner_text(".xs"), "Wette: X-Stimmung gekennzeichnet")
                if out: pg.screenshot(path=os.path.join(out, "390-wette-x-stimmung.png"), full_page=True)
            # 3.3: «Kurs vom …»-Abzeichen im richtigen Format
            for h in ["#/etf/DEFV.SW", "#/"]:
                pg.goto(base + h); pg.wait_for_selector("main h1"); pg.wait_for_timeout(400)
                for t in pg.locator(".kalt").all_inner_texts():
                    check(re.match(r"^Kurs vom \d\d\.\d\d\.\d{4}$", t.strip()) is not None, f"Abzeichen {t!r}")
            # 3.3: Methodik mit Abschnitten
            pg.goto(base + "#/methodik"); pg.wait_for_selector("details.mth")
            mt = pg.inner_text("main")
            check(pg.locator("details.mth").count() >= 6 and all(x in mt for x in ["Trefferquoten", "Rückrechnung", "Ersatzquelle", "Bilanz"]), "Methodik: Abschnitte")
            if out: pg.screenshot(path=os.path.join(out, "390-methodik.png"), full_page=True)
            pg.locator("details.mth summary").nth(1).click(); pg.wait_for_timeout(200)
            check("Überlebens-Verzerrung" in pg.inner_text("main"), "Methodik: Grenzen der Rückrechnung")
            if out: pg.screenshot(path=os.path.join(out, "390-methodik-rueckrechnung.png"), full_page=True)
            pg.evaluate("(p) => { localStorage.clear(); localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p)); }", PROFIL)
            # 3.4: Aufteilung B 100 % – nichts zu tun, nächster Schritt B-Käufe, richtiger Grund für C ohne Geld, kein Meiden
            pg.evaluate("(p) => { localStorage.clear(); localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p)); localStorage.setItem('anlageideen:aufteilung', JSON.stringify({vermoegen: 100000, a: 0, b: 100, c: 0, d: 0, tranche: 5000, sparplan: 500})); }", PROFIL)
            pg.goto(base + "#/"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(500)
            st = pg.inner_text("main")
            wd34 = pg.evaluate("fetch('data/wetten.json').then(r => r.json())")
            hat_b = any(w["bereich"] == "B" and w["status"] == "geplant" and w["richtung"] == "kaufen" for w in wd34["wetten"])
            heute_kw = pg.evaluate("new Date().toISOString().slice(0,10)")
            if heute_kw <= "2026-12-27" and hat_b:
                check(pg.locator("#leer").count() == 1 and "Diese Woche nichts zu tun" in st, "B 100 %: «Diese Woche nichts zu tun»")
                check("Nächster Schritt: B-Käufe am" in st and pg.locator("#leer .naechst li").count() >= 1, "B 100 %: nächster Schritt B-Käufe mit Titeln")
                if out: pg.screenshot(path=os.path.join(out, "390-start-b100.png"), full_page=True)
            check("Meiden" not in pg.inner_text(".todos") if pg.locator(".todos").count() else True, "Start: kein Meiden als Aufgabe")
            check("Mindesttranche" not in "".join(pg.locator(".ohne").all_inner_texts()), "C auf 0 %: kein falscher Mindesttranche-Grund")
            if pg.locator(".ohne").count():
                check("Bereich C steht auf 0 %" in pg.inner_text(".ohne"), "C auf 0 %: richtiger Grund")
            check("steht auf 0 %" in pg.inner_text(".toepfe"), "Aufteilung: 0 %-Töpfe beschriftet")
            # B mit Filter-Zusammenfassung, Wette mit Qualitätskarte
            pg.goto(base + "#/b"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(400)
            if (wd34.get("kalender") or {}).get("2027-01", {}).get("filter"):
                check(pg.locator("#b-filter").count() == 1 and "Kandidaten" in pg.inner_text("#b-filter"), "B: Qualitätsfilter-Zusammenfassung")
            if out: pg.screenshot(path=os.path.join(out, "390-b-januar.png"), full_page=True)
            neu34 = next((w for w in wd34["wetten"] if w.get("regelwerk") == "3.4"), None)
            if neu34:
                pg.goto(base + "#/wette/" + neu34["id"]); pg.wait_for_selector("#w-qual"); pg.wait_for_timeout(400)
                qt = pg.inner_text("#w-qual")
                check(all(x in qt for x in ["Trefferquote", "Chance : Risiko", "Erwartungswert", "Bestanden, weil"]) and " von " in qt, "Wette: Qualitätskarte mit n, Chance-Risiko, Erwartungswert und Satz")
                if out: pg.screenshot(path=os.path.join(out, "390-wette-qualitaet.png"), full_page=True)
            alt34 = next((w for w in wd34["wetten"] if w.get("regelwerk") != "3.4"), None)
            if alt34:
                pg.goto(base + "#/wette/" + alt34["id"]); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
                check(pg.locator("#w-alt").count() == 1 and "alten Regeln" in pg.inner_text("#w-alt"), "alte Wette: «alte Regeln» beschriftet")
            pg.goto(base + "#/bilanz"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            check("alte Regeln" in pg.inner_text("main") or not alt34, "Bilanz: alte Wetten beschriftet")
            pg.goto(base + "#/methodik"); pg.wait_for_selector("details.mth")
            check("Qualitätsfilter" in pg.inner_text("main") and "60 %" in pg.inner_text("main"), "Methodik: neue Regeln")
            pg.evaluate("(p) => { localStorage.clear(); localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p)); }", PROFIL)
            # 3.2: Startseite «Diese Woche zu tun»
            pg.evaluate("(p) => { localStorage.clear(); localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p)); }", PROFIL)
            pg.goto(base + "#/"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(400)
            check(pg.inner_text("main h1") == "Diese Woche zu tun", "Start: Titel «Diese Woche zu tun»")
            check(pg.inner_text("main .eyebrow").startswith("KW "), "Start: Kalenderwoche mit Datum")
            check(pg.locator(".spiel, .hero").count() == 0, "Start: keine Spiel-Karte und kein Hero (ruhig)")
            zeilen = pg.locator(".todos .todo")
            n_z = zeilen.count()
            check(n_z >= 1 or pg.locator(".leer").count() == 1, f"Start: Aktionsliste oder «nichts zu tun» ({n_z} Zeilen)")
            check(pg.locator(".toepfe .prow").count() == 4, "Start: A–D als kompakte Zeilen")
            if n_z:
                z0 = zeilen.nth(0)
                check(z0.locator(".act").count() == 1 and z0.locator(".pn b").inner_text().strip() != "", "Zeile: Titel und Aktion")
                check(" bis " in " " + z0.locator(".pn > small").inner_text(), "Zeile: Frist")
                key = z0.locator(".todo-ok").get_attribute("data-key")
                z0.locator(".todo-ok").click(); pg.wait_for_timeout(400)
                e = json.loads(pg.evaluate("localStorage.getItem('anlageideen:erledigt')") or "{}")
                check(key in e and pg.locator("details.mehr .todo.done").count() >= 1, "Erledigt: gespeichert und nach unten verschoben")
                pg.locator("details.mehr summary").first.click(); pg.locator(f'.todo-ok[data-key="{key}"]').click(); pg.wait_for_timeout(400)
                check(key not in json.loads(pg.evaluate("localStorage.getItem('anlageideen:erledigt')") or "{}"), "Erledigt: wieder offen")
                href = pg.locator(".todos .todo-a").first.get_attribute("href")
                pg.locator(".todos .todo-a").first.click(); pg.wait_for_timeout(600)
                check(pg.evaluate("location.hash") == href, f"Zeile öffnet Detail {href}")
                pg.locator("a.back").first.click(); pg.wait_for_timeout(600)
                check(pg.evaluate("location.hash") in ("#/", ""), f"Zurück führt zur Woche ({pg.evaluate('location.hash')})")
            # Navigation unten
            labels = [x.strip() for x in pg.locator(".botnav a").all_inner_texts()]
            check(len(labels) == 6 and labels[0] == "Woche" and labels[-1] == "Mehr", f"Navigation: {labels}")
            pg.locator('.botnav a[data-nav="c"]').click(); pg.wait_for_timeout(600)
            check(pg.locator('.botnav a[data-nav="c"]').get_attribute("aria-current") == "page" and "C · Kurze Wetten" in pg.text_content("main .eyebrow"), "Navigation: C aktiv, voller Name im Kopf")
            check(pg.locator(".wlist .wz").count() >= 1 and pg.locator(".w-kz").count() == 0, "C: kompakte Zeilen ohne Kennzahl-Raster")
            check(pg.locator("details.risk").count() == 1, "C: Risikohinweis erreichbar")
            pg.locator(".wlist .wz").first.click(); pg.wait_for_timeout(800)
            g = pg.inner_text(".grund")
            check(2 <= g.count(". ") + 1 and len(g) > 120, "Wette: Begründung in Sätzen")
            check(pg.locator(".grund a.ql").count() >= 1 and pg.locator(".grund a.ql").first.get_attribute("href").startswith("https://"), "Wette: Quelle verlinkt")
            check(pg.locator("details.risk").count() == 1, "Wette: Risikohinweis erreichbar")
            pg.locator("details.risk summary").click(); check(pg.locator("details.risk[open] .notice").is_visible(), "Wette: Risikohinweis aufklappbar")
            pg.locator("a.back").first.click(); pg.wait_for_timeout(600)
            check(pg.evaluate("location.hash") == "#/c", "Zurück von der Wette zur Liste C")
            for h in ["#/a", "#/b", "#/d"]:
                pg.goto(base + h); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
                check(pg.locator("details.risk").count() == 1, f"{h}: Risikohinweis erreichbar")
            pg.goto(base + "#/a/favoriten"); pg.wait_for_selector("main h1"); pg.wait_for_timeout(300)
            pg.locator("#favliste details.fz summary").first.click()
            check(len(pg.locator("#favliste details.fz[open] .grund").inner_text()) > 40, "A-Favorit: Begründung aufklappbar")
        ctx.close()
    # 3.3: strenge CSP ohne Umgehung – App läuft, keine Verstösse, keine fremden Anfragen
    ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    pg = ctx.new_page()
    meld, fremd = [], []
    pg.on("console", lambda m: meld.append(m.text[:160]) if m.type in ("error", "warning") and ("Content Security Policy" in m.text or "Refused" in m.text) else None)
    pg.on("pageerror", lambda e: meld.append(str(e)[:160]))
    pg.on("request", lambda r: fremd.append(r.url) if not r.url.startswith(base.split("#")[0].rsplit("/", 1)[0]) and not r.url.startswith("data:") else None)
    for h in ["#/", "#/c", "#/methodik", "#/sicherung", "#/titel/MELI", "#/d/ki-halbleiter"]:
        pg.goto(base + h); pg.wait_for_selector("main h1", timeout=15000); pg.wait_for_timeout(400)
    check(not meld, f"CSP: keine Verstösse/Fehler {meld[:3]}")
    check(not fremd, f"keine Anfragen an fremde Server {fremd[:3]}")
    ctx.close()
    b.close()
print(("OK – " if not fehler else f"{len(fehler)} Fehler – ") + "v3_e2e" + ("" if AXE else " (ohne axe)"))
sys.exit(1 if fehler else 0)
