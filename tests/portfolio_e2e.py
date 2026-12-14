"""Playwright: Portfolio erfassen -> Reload -> Vergleich (390 px und Desktop).
Aufruf: python3 tests/portfolio_e2e.py http://localhost:18555/ [ausgabeordner]"""
import sys, os, json
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:18555/"
out = sys.argv[2] if len(sys.argv) > 2 else "shots"
os.makedirs(out, exist_ok=True)
fehler = []
PROFIL = {"v": 1, "antworten": {"ziel": 2, "horizont": 2, "reaktion": 2, "erfahrung": 1, "einzeltitel": 1}, "erstellt": "2026-12-07T10:00:00Z", "geaendert": "2026-12-07T10:00:00Z"}

def scrolle(pg):
    h = pg.evaluate("document.documentElement.scrollHeight")
    for y in range(0, h, 500):
        pg.evaluate(f"window.scrollTo({{top:{y},behavior:'instant'}})"); pg.wait_for_timeout(120)
    pg.evaluate("window.scrollTo({top:0,behavior:'instant'})"); pg.wait_for_timeout(900)

def check(c, msg):
    if not c: fehler.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp, mob in [("mobil", {"width": 390, "height": 844}, True), ("desktop", {"width": 1366, "height": 900}, False)]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if mob else 1, is_mobile=mob, has_touch=mob, locale="de-CH")
        pg = ctx.new_page()
        pg.on("console", lambda m, n=name: fehler.append(f"{n} console: {m.text}") if m.type == "error" else None)
        pg.on("pageerror", lambda e, n=name: fehler.append(f"{n} pageerror: {e}"))
        pg.on("dialog", lambda d: d.accept())
        pg.goto(base); pg.evaluate("localStorage.clear()")
        # ohne Profil: Vergleich verlangt zuerst Profil, ohne Position zuerst Portfolio
        pg.goto(base + "#/portfolio/vergleich"); pg.wait_for_timeout(700)
        check("Zuerst das Portfolio erfassen" in pg.inner_text("main"), f"{name}: leeres Portfolio nicht erkannt")
        pg.evaluate("(p) => localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p))", PROFIL)
        pg.goto(base + "#/portfolio"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{name}-pf-leer.png", full_page=True)
        def suche(q, add_text=None):
            pg.fill("#pf-q", q); pg.wait_for_timeout(250)
            return pg.locator("#pf-res [data-add]:not([disabled])")
        # Aktien
        for q in ["roche", "nvidia", "hitachi"]:
            btn = suche(q); check(btn.count() > 0, f"{name}: keine Treffer für {q}")
            if btn.count(): btn.first.click(); pg.wait_for_timeout(300)
        # ETF per ISIN / Name
        btn = suche("msci world"); check(btn.count() > 0, f"{name}: kein ETF msci world")
        if btn.count(): btn.first.click(); pg.wait_for_timeout(300)
        # frei: ORCL
        pg.fill("#pf-q", "ZZQX1"); pg.wait_for_timeout(250)
        check(pg.locator("#frei-offen").count() == 1, f"{name}: freie Eingabe nicht angeboten")
        pg.click("#frei-offen"); pg.select_option("#frei-art", "aktie"); pg.fill("#frei-name", "Testtitel"); pg.click("#frei-add"); pg.wait_for_timeout(400)
        # Liquidität
        pg.click("[data-act=konto]"); pg.wait_for_timeout(300)
        n = pg.locator(".pf-row").count(); check(n == 6, f"{name}: erwartet 6 Positionen, {n}")
        # Gewichte setzen: Roche 20, Nvidia 15, Hitachi 15, ETF 30, Testtitel 10, Konto 10
        gew = [20, 15, 15, 30, 10, 10]
        ins = pg.locator(".pf-row input[data-w]")
        for i, g in enumerate(gew):
            ins.nth(i).fill(str(g)); ins.nth(i).dispatch_event("input")
        pg.wait_for_timeout(300)
        check("Summe 100 %" in pg.inner_text("#pf-sum"), f"{name}: Summe 100 % nicht erkannt: {pg.inner_text('#pf-sum')[:80]}")
        check(pg.locator("#pf-wunsch .wunsch").count() == 1, f"{name}: Wunschliste fehlt")
        scrolle(pg); pg.screenshot(path=f"{out}/{name}-pf-erfasst.png", full_page=True)
        # Moduswechsel CHF und zurück
        pg.click("[data-modus=chf]"); pg.wait_for_timeout(300)
        v0 = pg.locator(".pf-row input[data-w]").first.input_value(); check(v0.replace("’", "") == "20000", f"{name}: CHF-Betrag {v0}")
        pg.click("[data-modus=pct]"); pg.wait_for_timeout(300)
        # Reload: bleibt gespeichert
        pg.reload(); pg.wait_for_timeout(1200)
        check(pg.locator(".pf-row").count() == 6, f"{name}: nach Reload nicht 6 Positionen")
        check(pg.locator(".pf-row input[data-w]").first.input_value() == "20", f"{name}: Gewicht nach Reload")
        # Detail öffnen (Roche) und zurück
        pg.locator(".pf-row a.pf-name").first.click(); pg.wait_for_timeout(1500)
        check("/portfolio/aktie/" in pg.url, f"{name}: Detail-URL {pg.url}")
        pg.click("[data-tab=kurs]"); pg.wait_for_timeout(1500)  # 2.0: Kursdiagramm in der Sektion «Kurs»
        check(pg.locator("#chart svg").count() == 1, f"{name}: Kurs-Chart fehlt im Detail")
        pg.screenshot(path=f"{out}/{name}-pf-detail-aktie.png")
        pg.locator("a.back").click(); pg.wait_for_timeout(900)
        check(pg.url.endswith("#/portfolio"), f"{name}: Zurück-Link {pg.url}")
        pg.locator(".pf-row a.pf-name").nth(3).click(); pg.wait_for_timeout(1200)
        check("/portfolio/etf/" in pg.url, f"{name}: ETF-Detail-URL {pg.url}")
        pg.go_back(); pg.wait_for_timeout(700)
        # Löschen + Rückgängig durch neu hinzufügen: Oracle löschen
        pg.locator("[data-del]").nth(4).click(); pg.wait_for_timeout(500)
        check(pg.locator(".pf-row").count() == 5, f"{name}: Löschen")
        pg.screenshot(path=f"{out}/{name}-pf-nach-loeschen.png", full_page=True)
        # Vergleich
        pg.click("#pf-cta a"); pg.wait_for_timeout(1800)
        check(pg.url.endswith("#/portfolio/vergleich"), f"{name}: Vergleich-URL {pg.url}")
        alle = pg.evaluate("document.querySelector('main').textContent")  # 2.0: Bereiche und Musterwahl liegen in Aufklappern
        for t in ("Gesamtrating", "Asset Allocation", "Währungen", "Länder", "Branchen", "Megathemen", "Kosten (TER)", "Konzentration", "Anzahl Titel", "Grösste Abweichungen vom Muster", "Bewertungslogik"):
            check(t.lower() in alle.lower(), f"{name}: Vergleich ohne «{t}»")
        check(pg.locator(".dim").count() == 8, f"{name}: erwartet 8 Bereiche, {pg.locator('.dim').count()}")
        check(pg.locator(".mir-row").count() > 20, f"{name}: zu wenige Spiegelbalken")
        scrolle(pg); pg.screenshot(path=f"{out}/{name}-pf-vergleich.png", full_page=True)
        pg.screenshot(path=f"{out}/{name}-pf-vergleich-top.png")
        s1 = pg.inner_text(".score-hero h2")
        pg.evaluate("document.querySelector('#v-muster').open = true")
        pg.click("[data-muster='2']"); pg.wait_for_timeout(900)
        s2 = pg.inner_text(".score-hero h2")
        check(pg.locator("#dim-themen.nb").count() == 1, f"{name}: Megathemen bei Output 2 sollte nicht bewertet sein")
        pg.evaluate("(()=>{const o=JSON.parse(localStorage.getItem('anlageideen:ergebnisOpt')||'{}');o.regionen='sicht';localStorage.setItem('anlageideen:ergebnisOpt',JSON.stringify(o))})()"); pg.reload(); pg.wait_for_timeout(1200)
        scrolle(pg); pg.screenshot(path=f"{out}/{name}-pf-vergleich-o2-markus.png", full_page=True)
        # Reload auf der Vergleichsseite
        pg.reload(); pg.wait_for_timeout(1500)
        check(pg.locator(".dim").count() == 8, f"{name}: Reload Vergleich")
        # Anlagevorschlag zeigt Output 3 Tab
        pg.goto(base + "#/anlage"); pg.wait_for_timeout(1500)
        check(pg.evaluate("location.hash") in ("#/", ""), f"{name}: #/anlage leitet nicht auf Start weiter")
        check(pg.locator("[data-output3]").count() == 1, f"{name}: Verweis zum Portfolio-Vergleich auf Start")
        pg.evaluate("document.querySelectorAll('main details[data-acc]').forEach(d => d.open = true)")
        check(pg.locator(".chart-card").count() == 5, f"{name}: Anlagevorschlag-Grafiken")
        # horizontaler Überlauf
        for h in ["#/portfolio", "#/portfolio/vergleich", "#/anlage"]:
            pg.goto(base + h); pg.wait_for_timeout(900)
            ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check(ov <= 1, f"{name}: horizontaler Überlauf {ov}px auf {h}")
        # Wunschliste: freie Einträge werden mit Daten verknüpft, sobald extra.json sie enthält (sonst «Daten folgen»)
        extra = pg.evaluate("fetch('data/extra.json').then(r=>r.json())")
        pf = {"v": 1, "modus": "pct", "betrag": 100000, "positionen": [
            {"id": "t1", "typ": "frei", "ref": "ORCL", "eingabe": "ORCL", "art": "aktie", "wert": 50},
            {"id": "t2", "typ": "frei", "ref": "US0378331005", "eingabe": "US0378331005", "art": "aktie", "wert": 30},
            {"id": "t3", "typ": "frei", "ref": "ZZZZNOPE", "eingabe": "ZZZZNOPE", "art": "etf-obli", "wert": 20}], "erstellt": "2026-12-07T10:00:00Z", "geaendert": "2026-12-07T10:00:00Z"}
        pg.evaluate("(p) => localStorage.setItem('anlageideen:portfolio', JSON.stringify(p))", pf)
        pg.goto(base + "#/portfolio"); pg.wait_for_timeout(1000)
        ix = pg.evaluate("fetch('data/titel-index.json').then(r=>r.json())")
        syms = {t["s"] for t in ix["titel"]}
        erwartet_extra = "ORCL" in (extra.get("titel") or {})
        # ORCL ist bekannt, wenn ein Megathema den Titel enthält oder die Wunschliste ihn nachführt; ISIN nur über extra.json
        bekannt_orcl = "ORCL" in syms or erwartet_extra
        bekannt_aapl = "US0378331005" in (extra.get("zuordnung") or {})
        erwartet_folgt = 1 + (0 if bekannt_orcl else 1) + (0 if bekannt_aapl else 1)
        folgt = pg.locator(".pf-row.folgt").count()
        check(folgt == erwartet_folgt, f"{name}: Wunschliste: {folgt} Einträge ohne Daten, erwartet {erwartet_folgt}")
        if erwartet_extra:
            pg.locator(".pf-row a.pf-name").first.click(); pg.wait_for_timeout(1500)
            check("/portfolio/extra/" in pg.url and pg.locator("#chart svg").count() == 1, f"{name}: Detail eines Wunschlisten-Titels {pg.url}")
            pg.screenshot(path=f"{out}/{name}-pf-detail-extra.png")
            pg.goto(base + "#/portfolio/vergleich"); pg.wait_for_timeout(1500)
            check(pg.locator(".dim").count() == 8, f"{name}: Vergleich mit Wunschlisten-Titeln")
        pg.goto(base + "#/portfolio"); pg.wait_for_timeout(600); pg.click("#wunsch-kopieren"); pg.wait_for_timeout(300)
        check("WUNSCH" in pg.inner_text("main") or pg.locator("#wunsch-text").input_value().count("WUNSCH") == 1, f"{name}: Wunschliste-Text")
        pg.screenshot(path=f"{out}/{name}-pf-wunschliste.png", full_page=True)
        print(name, "ok;", s1, "|", s2)
        ctx.close()
    b.close()
print("FEHLER:" if fehler else "keine Fehler"); [print(" -", f) for f in fehler]
sys.exit(1 if fehler else 0)
