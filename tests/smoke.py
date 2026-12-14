"""Browser-Smoke-Test (angepasst an 2.0: Modellportfolio auf Start, Einstellungen im Sheet «Anpassen», Grafiken/Positionen in Aufklappern). mit Playwright: lädt alle Ansichten mobil (390 px) und Desktop, prüft Konsolenfehler,
spielt das Quiz durch und speichert Screenshots.
Aufruf: python3 tests/smoke.py http://localhost:18555/ [ausgabeordner]"""
import sys, os
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:18555/"
out = sys.argv[2] if len(sys.argv) > 2 else "shots"
os.makedirs(out, exist_ok=True)
fehler = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp, mob in [("mobil", {"width": 390, "height": 844}, True), ("desktop", {"width": 1366, "height": 900}, False)]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if mob else 1, is_mobile=mob, has_touch=mob, locale="de-CH", reduced_motion="reduce")
        pg = ctx.new_page()
        pg.on("console", lambda m: fehler.append(f"{name} console {m.type}: {m.text}") if m.type in ("error",) else None)
        pg.on("pageerror", lambda e: fehler.append(f"{name} pageerror: {e}"))
        def shot(h, fn, full=False, wait=900):
            pg.goto(base + h); pg.wait_for_timeout(wait); pg.screenshot(path=f"{out}/{name}-{fn}.png", full_page=full)
        shot("#/", "start", full=True)
        shot("#/themen", "themen", full=True)
        txt = pg.inner_text("main")
        for s in ("blinder Fleck", "Aus Advisor Bae", "Neu ergänzt", "blinde Flecken"):
            if s in txt: fehler.append(f"{name} themen: Herkunftstext sichtbar: {s}")
        shot("#/thema/gesundheit", "thema-gesundheit", full=True)
        shot("#/thema/stromnetze/loosers", "thema-stromnetze-loosers", full=True)
        shot("#/titel/robotik/6861.T", "titel-keyence", full=True)
        pg.click("[data-tab=kurs]"); pg.wait_for_timeout(1500); pg.screenshot(path=f"{out}/{name}-titel-kurs.png")
        pg.click("[data-r='5J']"); pg.wait_for_timeout(1300); pg.screenshot(path=f"{out}/{name}-titel-kurs5j.png")
        pg.click("[data-tab=analysten]"); pg.wait_for_timeout(700); pg.screenshot(path=f"{out}/{name}-titel-analysten.png", full_page=True)
        pg.click("[data-tab=geruechte]"); pg.wait_for_timeout(500); pg.screenshot(path=f"{out}/{name}-titel-geruechte.png", full_page=True)
        pg.click("[data-tab=fundamental]"); pg.wait_for_timeout(500); pg.screenshot(path=f"{out}/{name}-titel-fundamental.png", full_page=True)
        # --- Profil einmalig (Quiz), danach direkt Anlagevorschlag
        pg.goto(base + "#/genius"); pg.wait_for_timeout(600)
        pg.evaluate("localStorage.clear()"); pg.goto(base + "#/genius"); pg.wait_for_timeout(900)
        if "#/profil/quiz" not in pg.url: fehler.append(f"{name}: ohne Profil sollte #/genius das Quiz öffnen ({pg.url})")
        pg.screenshot(path=f"{out}/{name}-quiz-1.png")
        for k in [2, 3, 2, 2, 1]:
            pg.locator(".qcard:last-child .opt").nth(k).click(); pg.wait_for_timeout(700)
        pg.wait_for_timeout(1200)
        if not (pg.url.endswith("#/") or pg.url.endswith("/")): fehler.append(f"{name}: nach dem Quiz sollte der Start mit dem Modellportfolio offen sein ({pg.url})")
        if pg.locator("#anpassen-btn").count() != 1: fehler.append(f"{name}: nach dem Quiz fehlt das Modellportfolio auf Start")
        pg.goto(base + "#/profil"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{name}-profil.png", full_page=True)
        # einzelne Antwort ändern
        pg.locator("[data-edit=reaktion]").click(); pg.wait_for_timeout(300)
        pg.locator(".ans-opts .opt").nth(1).click(); pg.wait_for_timeout(500)
        if "Antwort gespeichert" not in pg.content() and "Profil aktualisiert" not in pg.content(): fehler.append(f"{name}: Änderung einer Antwort nicht bestätigt")
        pg.screenshot(path=f"{out}/{name}-profil-aendern.png", full_page=True)
        pg.get_by_role("link", name="Modellportfolio ansehen").click(); pg.wait_for_timeout(1500)
        if not (pg.url.endswith("#/") or pg.url.endswith("/")): fehler.append(f"{name}: CTA führt nicht zum Start mit dem Modellportfolio ({pg.url})")
        # Reload: Profil bleibt, #/genius -> direkt Anlagevorschlag
        pg.goto(base + "#/genius"); pg.wait_for_timeout(300); pg.reload(); pg.wait_for_timeout(1500)
        if not (pg.url.endswith("#/") or pg.url.endswith("/")): fehler.append(f"{name}: mit Profil sollte #/genius direkt den Start (Modellportfolio) öffnen ({pg.url})")
        pg.evaluate("document.querySelectorAll('main details[data-acc]').forEach(d => d.open = true)"); pg.wait_for_timeout(300)
        if pg.locator(".chart-card").count() != 5: fehler.append(f"{name}: erwartet 5 Grafik-Karten, {pg.locator('.chart-card').count()}")
        for t in ("Asset Allocation", "Währungen", "Länder", "Branchen"):
            if t not in pg.inner_text("#charts"): fehler.append(f"{name}: Grafik «{t}» fehlt")
        pg.screenshot(path=f"{out}/{name}-anlage-out1.png", full_page=True)
        la1 = pg.inner_text(".chart-card:nth-child(3)")
        pg.click("#anpassen-btn"); pg.wait_for_timeout(500)
        for ab in ("regionen", "themen"):
            pg.evaluate(f"(() => {{ const d = document.querySelector('.sheet [data-ab={ab}]'); if (d) d.open = true; }})()")
        pg.wait_for_timeout(300)
        pg.click("[data-regpreset=sicht]"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{name}-anlage-markus.png", full_page=True)
        box = pg.locator(".sheet-b"); box.wait_for()
        box.screenshot(path=f"{out}/{name}-sicht.png")
        vorher = pg.inner_text(".chart-card:nth-child(3)") + pg.inner_text(".chart-card:nth-child(2)")
        pg.locator("#fak-reg-japan").evaluate("el => { el.value = 0; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        pg.locator("#fak-reg-europa").evaluate("el => { el.value = 3; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        pg.locator("[data-tx='robotik']").click()  # Megathema aufnehmen (statt früherer Themen-Regler in Markus' Sicht)
        pg.wait_for_timeout(600)
        nachher = pg.inner_text(".chart-card:nth-child(3)") + pg.inner_text(".chart-card:nth-child(2)")
        if vorher == nachher: fehler.append(f"{name}: Grafiken reagieren nicht auf «Markus' Sicht»")
        box.screenshot(path=f"{out}/{name}-sicht-angepasst.png")
        pg.screenshot(path=f"{out}/{name}-anlage-sicht.png", full_page=True)
        # alle Detail-Links: Kursdaten vorhanden?
        links = pg.eval_on_selector_all("#out-panel a[data-detail]", "els => els.map(e => e.getAttribute('href'))")
        if len(links) < 5: fehler.append(f"{name}: zu wenige Detail-Links ({len(links)})")
        # Einzeltitel -> Detail
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelectorAll('main details[data-acc]').forEach(d => d.open = true)"); pg.wait_for_timeout(300)
        pg.locator("#out-panel a[data-detail][href*='/aktie/']").first.click(); pg.wait_for_timeout(1800)
        if "/anlage/aktie/" not in pg.url: fehler.append(f"{name}: Aktien-Detail nicht geöffnet ({pg.url})")
        pg.click("[data-tab=kurs]"); pg.wait_for_timeout(1500)  # Kursdiagramm liegt in der Sektion «Kurs»
        if pg.locator("#chart svg").count() == 0: fehler.append(f"{name}: Aktien-Detail ohne Kursdiagramm")
        pg.screenshot(path=f"{out}/{name}-aktie-detail.png", full_page=False)
        pg.click("[data-tab=kurs]"); pg.wait_for_timeout(900)  # Zeitraum-Wahl liegt in der Sektion «Kurs»
        pg.click("[data-r='6M']"); pg.wait_for_timeout(900)
        pg.click("[data-tab=fundamental]"); pg.wait_for_timeout(500)
        if "Kurs-Gewinn" not in pg.inner_text("#p-fundamental") and "KGV" not in pg.inner_text("#p-fundamental"): fehler.append(f"{name}: Fundamentaldaten fehlen")
        pg.screenshot(path=f"{out}/{name}-aktie-fundamental.png", full_page=True)
        pg.click("a.back"); pg.wait_for_timeout(1500)
        if not (pg.url.endswith("#/") or pg.url.endswith("/")): fehler.append(f"{name}: Zurück-Link zur Aktie führt nicht zum Start ({pg.url})")
        pg.evaluate("document.querySelectorAll('main details[data-acc]').forEach(d => d.open = true)")
        pg.click("#anpassen-btn"); pg.wait_for_timeout(500)
        pg.click("[data-out='2']"); pg.wait_for_timeout(400)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelectorAll('main details[data-acc]').forEach(d => d.open = true)"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{name}-anlage-out2.png", full_page=True)
        # jeder ETF-Link: Detailseite lädt, Kursdaten und Kennzahlen vorhanden
        etf_links = pg.eval_on_selector_all("#out-panel a[data-detail][href*='/etf/']", "els => els.map(e => e.getAttribute('href'))")
        if len(etf_links) < 5: fehler.append(f"{name}: zu wenige ETF-Detail-Links ({len(etf_links)})")
        pg.locator("#out-panel a[data-detail][href*='/etf/']").first.click(); pg.wait_for_timeout(1800)
        if "/anlage/etf/" not in pg.url: fehler.append(f"{name}: ETF-Detail nicht geöffnet ({pg.url})")
        if pg.locator("#chart svg").count() == 0: fehler.append(f"{name}: ETF-Detail ohne Kursdiagramm")
        pg.screenshot(path=f"{out}/{name}-etf-detail.png")
        pg.click("[data-tab=kennzahlen]"); pg.wait_for_timeout(400)
        for t in ("TER", "Replikation", "ISIN", "Fondsgrösse"):
            if t not in pg.inner_text("#p-kennzahlen"): fehler.append(f"{name}: ETF-Kennzahl {t} fehlt")
        pg.screenshot(path=f"{out}/{name}-etf-kennzahlen.png", full_page=True)
        pg.click("[data-tab=zusammensetzung]"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{name}-etf-zusammensetzung.png", full_page=True)
        for h in etf_links:
            pg.goto(base + h); pg.wait_for_timeout(500)
            if pg.locator("#chart svg").count() == 0 and "keine Kursdaten" in pg.inner_text("#chart"): fehler.append(f"{name}: {h} ohne Kursdaten")
        for h in links:
            if "/aktie/" in h:
                pg.goto(base + h); pg.wait_for_timeout(400)
                if "Hoppla" in pg.inner_text("main"): fehler.append(f"{name}: {h} lädt nicht")
        # Sicht zurücksetzen
        pg.goto(base + "#/"); pg.wait_for_timeout(1200)
        pg.click("#anpassen-btn"); pg.wait_for_timeout(500)
        pg.evaluate("(() => { const d = document.querySelector('.sheet [data-ab=regionen]'); if (d) d.open = true; })()"); pg.wait_for_timeout(200)
        pg.click("[data-regpreset=sicht]"); pg.wait_for_timeout(400)
        pg.locator("#sicht-name").fill("Testsicht"); pg.locator("#sicht-name").dispatch_event("change"); pg.wait_for_timeout(300)
        assert "Testsicht" in pg.inner_text("[data-regpreset=sicht]")
        pg.click("#sicht-reset"); pg.wait_for_timeout(500)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
        # Profil neu bestimmen -> Quiz leer, Abbrechen behält Profil
        pg.goto(base + "#/profil"); pg.wait_for_timeout(700)
        pg.get_by_role("link", name="Profil neu bestimmen").click(); pg.wait_for_timeout(700)
        if "#/profil/quiz" not in pg.url or pg.locator(".opt[aria-checked=true]").count() != 0: fehler.append(f"{name}: «Profil neu bestimmen» startet nicht mit leerem Quiz")
        pg.get_by_role("link", name="Abbrechen").click(); pg.wait_for_timeout(500)
        if pg.evaluate("localStorage.getItem('anlageideen:nutzerprofil')") is None: fehler.append(f"{name}: Profil nach Abbrechen verloren")
        shot("#/info", "info", full=True)
        # horizontales Überlaufen prüfen
        for h in ["#/", "#/themen", "#/thema/robotik/ch", "#/titel/gesundheit/ROP.SW", "#/profil", "#/anlage", "#/anlage/etf/SWDA", "#/anlage/etf/ZGLD", "#/anlage/aktie/gesundheit/ROP.SW"]:
            pg.goto(base + h); pg.wait_for_timeout(700)
            sw = pg.evaluate("document.documentElement.scrollWidth"); cw = pg.evaluate("document.documentElement.clientWidth")
            if sw > cw + 1: fehler.append(f"{name} {h}: horizontaler Überlauf {sw}>{cw}")
        ctx.close()
    b.close()
print("\n".join(fehler) or "Keine Fehler.")
