# Anlageideen · mb (Version 3.5)

Statische Web-App ohne Build-Schritt, mobil zuerst, Marke **mb**. Information und Modellrechnungen – **keine Anlageberatung**.
Eigenständig, unabhängig von Advisor Bae (`markusbaechler/anlage-app`).

- **Live:** https://markusbaechler.github.io/anlageideen/
- **Neustart-Dokumentation:** [docs/neustart-v3.md](docs/neustart-v3.md)

## Aufbau in vier Töpfen

Mit vier Reglern wird das Vermögen auf **A**, **B**, **C** und **D** verteilt (Summe immer 100 %, 5-%-Schritte). Neue Nutzer starten seit 3.5 mit **A 90 / B 0 / C 0 / D 10**; gespeicherte Aufteilungen bleiben unverändert. Die App zeigt CHF-Beträge je Topf und je Position und hält die Mindesttranche ein (Standard CHF 5'000, anpassbar).

| Topf | Inhalt | Rhythmus |
| --- | --- | --- |
| **A · Strategisch** | Modellportfolio nach Risikoprofil (Karten-Quiz): ETF-Kern, Einzeltitel-Favoriten (Schweiz, Welt, Schwellenländer), monatlicher Sparplan | Favoriten wöchentlich |
| **B · Konjunktur & Zinsen** | **Keine Wetten, kein Geld** (seit 3.5). Lagebild: Zinskurve 10J–3M und 10J–2J, Kreditaufschlag Baa, US-Teuerung, US-Arbeitslosigkeit (Sahm-Regel), Leitzinsen Fed/EZB/CHF – jeweils mit Datum. Beobachtungsposten «Teuerungsregel» ohne Geld mit Live-Protokoll ab 15.12.2026 | täglich Mo–Fr |
| **C · Trend & Charts** | **Keine neuen Wetten, kein Geld** (seit 3.5). Lagebild: Welt-Aktien (ACWI) in CHF gegenüber 200-Tage-Linie und vorläufiger 8-Monats-Regel, stärkste 3 Sektoren und Regionen über 12 Monate in CHF. Die C-Wetten der KW 51 laufen nach alten Regeln bis 23.12.2026 für die Bilanz | täglich Mo–Fr |
| **D · Megathemen** | 18 Themen mit je fünf Gruppen; Vorschlag ein ETF je gewähltes Thema | Analysen montags, ETFs quartalsweise |

Warum B und C ohne Wetten: Die Rückrechnung *analyse36* (115 Regeln zu Konjunktur, Zinsen und Trend; Auswahl 2005–2014, Test 2015–11.2026, in CHF, nach Kosten) fand keine Regel, die Buy-and-hold nachweisbar schlägt. Details in der App unter Methodik → «B und C seit 3.5». «Diese Woche zu tun» enthält nie B oder C.

Die **Bilanz** (`app/data/wetten.json`) zählt nur echte, abgeschlossene Wetten seit dem Start; Einstieg, Ziel und Stopp werden bei der Veröffentlichung festgelegt.

## Universum

Alle Titel des MSCI ACWI (iShares-ACWI-Positionen, inkl. Schwellenländer) und die an der SIX primärkotierten Aktien (Näherung an den SPI), dazu ETFs des SIX-Universums und Sektor-/Länder-ETFs. Zahlen siehe `app/data/universum.json` → `abdeckung` und die Seite «Methodik» in der App.

## Aktualisierung

| Was | Befehl | Wann |
| --- | --- | --- |
| Kurse + Auswertung der laufenden Wetten + Lagebild B/C + Beobachtungsposten | `python3 updater/kurse.py` (ruft `updater/lagebild.py` auf; GitHub Action `pages.yml`) | täglich Mo–Fr 22:15 UTC |
| Megathemen, Universum, Kennzahlen, Favoriten A, Anreichern der laufenden alten Wetten, Kurse/Lagebild (keine neuen C-Wetten seit 3.5) | `python3 updater/woechentlich.py` | Montag |
| Monatslauf ohne Wetten: Kurse, Lagebild, Monatsende-Status des Beobachtungspostens, Prüfung, Push | `python3 updater/monatlich.py` | Monatsende/-anfang |
| Datenprüfung | `python3 updater/pruefen.py` | in jeder Routine und in der Action |
| Frische der Kurse (Issue «Daten veraltet» bei Fehler) | `python3 updater/pruefen.py --frische` | täglich in der Action |
| Wetten anreichern (Analysten, SEC, SIX, Termine) | `python3 updater/anreichern.py` | wöchentlich (in `woechentlich.py`) |
| X-Stimmung der C-Wetten | `python3 updater/x_stimmung.py --abfragen`, dann `… updater/x-stimmung.json --push` | wöchentlich (Routine mit X-Zugang) |

## Tests

- `node tests/modell.test.mjs` – Aufteilung, Modellportfolio, Sparplan, Mindesttranche, Wetten-Schema, 3.5: nie B/C in «Diese Woche zu tun», Lagebild und Beobachtungsposten (läuft in der Action).
- `python3 tests/v3_e2e.py http://localhost:PORT/` – Playwright bei 390, 768 und 1366 px mit axe, Überlauf, Touch-Zielen, Weiterleitungen alter Links, Sicherungscode und strenger CSP (in der Action, Job `e2e`; lokal `python3 -m http.server PORT -d app`).

## Daten und Datenschutz

Keine Konten, keine Cookies, kein Tracking. Eingaben (Profil, Aufteilung, Spiel-Stand) bleiben im `localStorage` des Browsers und werden beim Lesen geprüft; mitnehmen per Sicherungscode (Mehr → Sicherungscode). Strenge Content-Security-Policy, keine fremden Skripte. Private Nutzung, kein Impressum. Daten aus öffentlichen Quellen mit Datum; fehlende Werte werden als «keine Daten» angezeigt, nie geschätzt.

## Änderungen

- **3.5.0 (16.12.2026):** B wird «Konjunktur & Zinsen», C wird «Trend & Charts» – beide ohne Wetten und ohne Geld («Kein Signal hat den Test bestanden – nichts zu tun», Grund: Rückblick 2015–2026 nach Kosten schlechter als Buy-and-hold). Neues Lagebild (FRED, Yahoo) mit Datum je Wert und Markierung veralteter Werte; Beobachtungsposten «Teuerungsregel» ohne Geld, nicht gesichert, Live-Protokoll ab 15.12.2026. Geplante B-Wetten Januar 2027 vor dem Einstieg gestrichen; C-Wetten KW 51 laufen als «alte Regeln» bis 23.12.2026. `wetten.py neu-b/neu-c` abgeschaltet, `monatlich.py` und `woechentlich.py` ohne Wetten-Schritt, `pruefen.py` verbietet neue Wetten. Neue Nutzer starten mit A 90 / B 0 / C 0 / D 10; Hinweis bei Geld in B oder C. Methodik mit Abschnitt zur Rückrechnung (115 Regeln). «%» bricht nicht mehr allein um.
- **3.4.0 (15.12.2026):** nur Kaufen-Wetten mit Qualitätsfilter (Trefferquote ≥ 60 %, Chance-Risiko ≥ 2 : 1), «Diese Woche nichts zu tun» mit nächstem Schritt.
- **3.3.0:** Sicherungscode, strenge CSP, Analysten- und Insider-Daten strukturiert, Methodik.
