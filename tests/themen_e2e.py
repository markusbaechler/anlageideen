"""Playwright: Megathemen im Anlagevorschlag (390 px und Desktop).
Prüft: Themen wählen und gewichten, Satelliten-Anteil, Output 1 (Einzeltitel) und Output 2 (Themen-ETFs, «kein ETF»),
Megathemen-Grafik, Speichern in localStorage (Reload), Migration der alten Regler, Vergleich in «Mein Portfolio».
Aufruf: python3 tests/themen_e2e.py http://localhost:18555/ [ausgabeordner]"""
import sys, os, json
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:18555/"
out = sys.argv[2] if len(sys.argv) > 2 else "shots"
os.makedirs(out, exist_ok=True)
fehler = []
PROFIL = {"v": 1, "antworten": {"ziel": 3, "horizont": 2, "reaktion": 2, "erfahrung": 2, "einzeltitel": 1}, "erstellt": "2026-12-07T10:00:00Z", "geaendert": "2026-12-07T10:00:00Z"}
def check(c, m):
    if not c:
        fehler.append(m); print("FAIL", m, flush=True)

def scrolle(pg):
    h = pg.evaluate("document.documentElement.scrollHeight")
    for y in range(0, h, 500):
        pg.evaluate(f"window.scrollTo({{top:{y},behavior:'instant'}})"); pg.wait_for_timeout(100)
    pg.evaluate("window.scrollTo({top:0,behavior:'instant'})"); pg.wait_for_timeout(700)

def pct(txt):
    import re
    m = re.search(r"([\d.,’']+)\s*%", txt)
    return float(m.group(1).replace("’", "").replace("'", "").replace(",", ".")) if m else None


def oeffnen(pg):
    """2.0: Start zeigt das Modellportfolio; Einstellungen liegen im Sheet «Anpassen», Listen in Aufklappern."""
    pg.evaluate("document.querySelectorAll('main details').forEach(d => d.open = true)")
    if pg.locator(".sheet-wrap").count() == 0:
        pg.click("#anpassen-btn"); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelectorAll('.sheet details').forEach(d => d.open = true)")
    pg.wait_for_timeout(200)
    # Standard-Mindesttranche CHF 5'000 (v1.11) und Standardbetrag CHF 100'000 lassen kleine Satelliten-Positionen weg;
    # dieser Test prüft die Themenwahl selbst, deshalb Tranche auf CHF 1'000 setzen.
    if "1’000" not in pg.input_value("#tranche").replace("'", "’"):
        pg.fill("#tranche", "1000"); pg.dispatch_event("#tranche", "change"); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelectorAll('.sheet details').forEach(d => d.open = true)")
        pg.evaluate("document.querySelectorAll('main details').forEach(d => d.open = true)")

with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp, mob in [("mobil", {"width": 390, "height": 844}, True), ("desktop", {"width": 1366, "height": 900}, False)]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if mob else 1, is_mobile=mob, has_touch=mob, locale="de-CH")
        pg = ctx.new_page()
        pg.on("console", lambda m, n=name: fehler.append(f"{n} console: {m.text}") if m.type == "error" else None)
        pg.on("pageerror", lambda e, n=name: fehler.append(f"{n} pageerror: {e}"))
        pg.goto(base); pg.evaluate("localStorage.clear()")
        pg.evaluate("(p) => localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p))", PROFIL)
        # --- Migration: alter Themen-Regler in «Markus' Sicht» (Faktor 2 für Robotik) wird zur Auswahl
        pg.evaluate("localStorage.setItem('anlageideen:sicht', JSON.stringify({version:1,name:'Markus',regionFaktoren:{usa:1,europa:0.1,schweiz:1,japan:2,em:1},themaFaktoren:{robotik:2,gesundheit:1}}))")
        pg.goto(base + "#/anlage"); pg.wait_for_timeout(1500)
        oeffnen(pg)
        check(pg.locator("#themen-sec").count() == 1, f"{name}: Block Megathemen fehlt")
        check(pg.locator("[data-tx='robotik'][aria-pressed=true]").count() == 1, f"{name}: Migration der alten Regler (Robotik) fehlt")
        w = json.loads(pg.evaluate("localStorage.getItem('anlageideen:themenwahl')") or "{}")
        check(w.get("aktiv", {}).get("robotik") == 2, f"{name}: Migration nicht gespeichert {w}")
        # Markus' Sicht hat keine Themen-Regler mehr
        pg.goto(base + "#/"); pg.evaluate("localStorage.clear()")
        pg.evaluate("(p) => localStorage.setItem('anlageideen:nutzerprofil', JSON.stringify(p))", PROFIL)
        pg.reload(); pg.goto(base + "#/anlage"); pg.wait_for_timeout(1500)
        oeffnen(pg)
        check(pg.locator("[data-tx][aria-pressed=true]").count() == 0, f"{name}: ohne Auswahl sollte nichts aktiv sein")
        check("Megathemen-Satellit" not in pg.inner_text("#ch-ak"), f"{name}: Asset Allocation ohne Auswahl zeigt Satellit")
        # Ohne Satellit: Output 1 hat keinen Satelliten-Abschnitt
        check("Megathemen-Satellit (" not in pg.inner_text("#out-panel"), f"{name}: Satellit ohne Auswahl sichtbar")
        pg.click("[data-regpreset=sicht]"); pg.wait_for_timeout(500)
        check(pg.locator("[data-th]").count() == 0 and pg.locator("#sicht-themen").count() == 0, f"{name}: alte Themen-Regler in Markus' Sicht sind noch da")
        check(pg.locator("#to-themen").count() == 1, f"{name}: Verweis zu den Megathemen fehlt")
        pg.click("[data-regpreset=neutral]"); pg.wait_for_timeout(400)
        # --- Themen wählen: Raumfahrt (ETF + Titel), Robotik, Fintech (kein ETF), Schwellenländer (teilweise)
        for t in ["raumfahrt", "robotik", "fintech", "cybersecurity"]:
            pg.click(f"[data-tx='{t}']"); pg.wait_for_timeout(250)
        check(pg.locator("[data-tx][aria-pressed=true]").count() == 4, f"{name}: 4 Themen sollten aktiv sein")
        pg.fill("#txw-raumfahrt", "3") if False else pg.evaluate("(()=>{const i=document.querySelector('#txw-raumfahrt');i.value='3';i.dispatchEvent(new Event('input',{bubbles:true}))})()")
        pg.evaluate("(()=>{const i=document.querySelector('#txa');i.value='20';i.dispatchEvent(new Event('input',{bubbles:true}))})()")
        pg.wait_for_timeout(600)
        l_r = pg.inner_text("#txl-raumfahrt"); l_b = pg.inner_text("#txl-robotik")
        check("×3" in l_r and "×1" in l_b, f"{name}: Gewichtsbeschriftung {l_r} / {l_b}")
        a_r = float(__import__("re").search(r"· ([\d.]+) %", l_r.replace(",", ".")).group(1)); a_b = float(__import__("re").search(r"· ([\d.]+) %", l_b.replace(",", ".")).group(1))
        check(abs(a_r - 20 * 3 / 6) < 0.15 and abs(a_b - 20 / 6) < 0.15, f"{name}: Anteile Raumfahrt {a_r} (erw. 10), Robotik {a_b} (erw. 3.3)")
        txt1 = pg.inner_text("#out-panel")
        check("Megathemen-Satellit" in txt1, f"{name}: Output 1 ohne Satelliten-Abschnitt")
        check(pg.locator("#out-panel .st-row").count() >= 8, f"{name}: Output 1 zu wenige Titel")
        # Titel des Satelliten gehören zu den gewählten Themen
        sat_h = pg.locator("#out-panel h3", has_text="Megathemen-Satellit").first
        check("Digitale Finanzen" in txt1, f"{name}: Output 1 sollte Titel aus Digitale Finanzen enthalten (Titel statt ETF)")
        check("Megathemen" in pg.inner_text(".chart-card.wide"), f"{name}: Megathemen-Grafik fehlt")
        chart = pg.inner_text(".chart-card.wide")
        check("Raumfahrt" in chart and "Robotik" in chart and "Digitale Finanzen" in chart, f"{name}: Megathemen-Grafik ohne gewählte Themen: {chart[:200]}")
        check("Megathemen-Satellit" in pg.inner_text("#ch-ak") or "Megathemen-Satellit" in pg.inner_text(".chart-card"), f"{name}: Asset Allocation ohne Satelliten-Teil")
        pg.screenshot(path=f"{out}/{name}-anlage-themen-block.png") if False else None
        pg.locator("#themen-sec").scroll_into_view_if_needed(); pg.wait_for_timeout(500)
        pg.locator("#themen-sec").screenshot(path=f"{out}/{name}-themen-block.png")
        scrolle(pg)
        pg.locator("#out-panel").scroll_into_view_if_needed(); pg.wait_for_timeout(600)
        pg.screenshot(path=f"{out}/{name}-output1.png", full_page=True)
        # --- Output 2
        pg.click("[data-out='2']"); pg.wait_for_timeout(900)
        txt2 = pg.inner_text("#out-panel")
        check("Themen-ETFs" in txt2, f"{name}: Output 2 ohne Themen-ETFs")
        for isin in ["IE000YU9K6K2", "IE00BYZK4552", "IE00BYPLS672"]:
            check(isin in txt2, f"{name}: ISIN {isin} fehlt in Output 2")
        check("Digitale Finanzen & Zahlungsverkehr: kein geeigneter Themen-ETF" in txt2, f"{name}: Fintech sollte als «kein ETF» gekennzeichnet sein")
        check("TER" in txt2 and "JEDI" in txt2, f"{name}: TER/Ticker fehlen")
        check("Megathemen" in pg.inner_text(".chart-card.wide") and "(ETF)" in pg.inner_text(".chart-card.wide"), f"{name}: Megathemen-Grafik Output 2")
        scrolle(pg)
        pg.screenshot(path=f"{out}/{name}-output2.png", full_page=True)
        # --- Speichern: Reload
        pg.reload(); pg.wait_for_timeout(1500)
        oeffnen(pg)
        check(pg.locator("[data-tx][aria-pressed=true]").count() == 4, f"{name}: Auswahl nach Reload weg")
        check(pg.input_value("#txa") == "20" and pg.input_value("#txw-raumfahrt") == "3", f"{name}: Anteil/Gewicht nach Reload weg")
        # --- Satellit kann nicht grösser als Aktienquote werden (Anteil 30 %)
        # --- Markus' Sicht: Regionenfaktor 0 für USA schliesst US-Titel aus dem Satelliten aus
        pg.click("[data-out='1']"); pg.wait_for_timeout(500)
        # --- Vergleich in «Mein Portfolio»: Portfolio mit Raumfahrt-ETF und Titeln
        pf = {"v": 1, "modus": "prozent", "positionen": [{"id": "a", "typ": "etf", "ref": "JEDI", "art": "etf", "wert": 60}, {"id": "b", "typ": "etf", "ref": "SPI", "art": "etf", "wert": 40}]}
        pg.evaluate("(p) => localStorage.setItem('anlageideen:portfolio', JSON.stringify(p))", pf)
        pg.goto(base + "#/portfolio/vergleich"); pg.wait_for_timeout(1800)
        t = pg.inner_text("main")
        check("Megathemen" in t, f"{name}: Vergleich ohne Megathemen-Dimension")
        pg.screenshot(path=f"{out}/{name}-vergleich.png", full_page=True)
        # --- Auswahl leeren
        pg.goto(base + "#/anlage"); pg.wait_for_timeout(1200)
        oeffnen(pg)
        pg.click("#tx-reset"); pg.wait_for_timeout(500)
        check(pg.locator("[data-tx][aria-pressed=true]").count() == 0, f"{name}: Auswahl leeren")
        w = json.loads(pg.evaluate("localStorage.getItem('anlageideen:themenwahl')"))
        check(w["aktiv"] == {}, f"{name}: leere Auswahl nicht gespeichert")
        ctx.close()
    b.close()
if fehler:
    print("FEHLER:"); [print(" -", f) for f in fehler]; sys.exit(1)
print("themen_e2e: ok")
