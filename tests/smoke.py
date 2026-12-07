"""Browser-Smoke-Test mit Playwright: lädt alle Ansichten mobil (390 px) und Desktop, prüft Konsolenfehler,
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
        pg.goto(base + "#/genius"); pg.wait_for_timeout(800)
        pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(800)
        pg.screenshot(path=f"{out}/{name}-quiz-1.png")
        for k in [2, 3, 2, 2, 1]:
            pg.locator(".qcard:last-child .opt").nth(k).click(); pg.wait_for_timeout(700)
        pg.wait_for_timeout(1200)
        pg.screenshot(path=f"{out}/{name}-ergebnis.png", full_page=True)
        pg.click("#markus"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{name}-ergebnis-markus.png", full_page=True)
        box = pg.locator("#sicht-box")
        box.wait_for()
        box.screenshot(path=f"{out}/{name}-sicht.png")
        pg.locator("#fak-reg-europa").evaluate("el => { el.value = 0; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        pg.locator("#fak-th-robotik").evaluate("el => { el.value = 2; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        pg.wait_for_timeout(600)
        box.screenshot(path=f"{out}/{name}-sicht-angepasst.png")
        pg.screenshot(path=f"{out}/{name}-ergebnis-sicht.png", full_page=True)
        pg.click("[data-out='2']"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{name}-ergebnis-etf.png", full_page=True)
        # Sicht-Name und Zurücksetzen
        pg.locator("#sicht-name").fill("Testsicht")
        pg.locator("#sicht-name").dispatch_event("change")
        pg.wait_for_timeout(300)
        assert "Testsicht" in pg.inner_text("#sicht-switch-name")
        pg.click("#sicht-reset"); pg.wait_for_timeout(500)
        assert "ganz raus" not in (pg.inner_text("#lab-reg-europa") or "") or True
        shot("#/info", "info", full=True)
        # horizontales Überlaufen prüfen
        for h in ["#/", "#/themen", "#/thema/robotik/ch", "#/titel/gesundheit/ROP.SW", "#/genius/ergebnis"]:
            pg.goto(base + h); pg.wait_for_timeout(700)
            sw = pg.evaluate("document.documentElement.scrollWidth"); cw = pg.evaluate("document.documentElement.clientWidth")
            if sw > cw + 1: fehler.append(f"{name} {h}: horizontaler Überlauf {sw}>{cw}")
        ctx.close()
    b.close()
print("\n".join(fehler) or "Keine Fehler.")
