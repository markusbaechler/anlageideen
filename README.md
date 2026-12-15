# Anlageideen · mb (Version 4.0)

Statische Web-App ohne Build-Schritt, mobil zuerst, Marke **mb**. Information und Modellrechnungen – **keine Anlageberatung**.
Eigenständig, unabhängig von Advisor Bae (`markusbaechler/anlage-app`).

- **Live:** https://markusbaechler.github.io/anlageideen/
- **Dokumentation 4.0:** [docs/neustart-v4.md](docs/neustart-v4.md) (Vorgeschichte: [docs/neustart-v3.md](docs/neustart-v3.md))

## Aufbau: vier Reiter

| Reiter | Inhalt |
| --- | --- |
| **Woche** | Eine Liste: Sparplan, Käufe für Kern und Megathemen, im Januar der Jahrescheck (Aufteilung zurück aufs Ziel). Ohne Profil ist «Profil bestimmen» die einzige Aufgabe. Sonst «Diese Woche nichts zu tun» mit dem nächsten Schritt und Datum. |
| **Portfolio** | **Ein Regler Kern ↔ Megathemen** (Standard 90/10, 5-%-Schritte, −/+ und Pfeiltasten, nur waagrechter Zug am Griff). **Kern:** ETFs nach Risikoprofil plus Sparplan (Tag 1–28, Standard 25.), **keine Einzeltitel**. **Megathemen:** 18 Themen, je ein ETF (≥ CHF 200 Mio., CHF-Linie bevorzugt), ausdrücklich «bewusste Wette, nicht statistisch belegt». |
| **Lage** | Drei Ampeln in Alltagssprache: Konjunktur & Zinsen, Trend, Teuerungsschutz (Beobachtungsposten ohne Geld, nicht gesichert, Live-Protokoll). Technische Details aufklappbar, jeder Wert mit Stand. Hinweis: kein taktisches Signal hat den Test 2015–2026 bestanden. |
| **Mehr** | Profil, Bilanz der alten Wetten (KW 51 bis 23.12.2026, danach nur noch Rückblick), Sicherungscode, Methodik, Datenschutz, Version und Datenstand. |

Intern heissen Kern und Megathemen weiterhin `a` und `d` im `localStorage` (`anlageideen:aufteilung`), damit alte Sicherungscodes (MB1) gültig bleiben. Ein alter Anteil in B oder C wird beim Lesen dem Kern zugeschlagen; die Portfolio-Seite zeigt das einmal an.

### Warum keine Einzeltitel mehr (analyse37)

Die Favoriten-Regel (Qualität, Wachstum, Bewertung, Bilanz; max. 3 je Sektor) wurde streng getestet: Auswahl bis 2014, Test 2015–11.2026, in CHF, Saxo-Kosten 0.7 % je Seite (Stress 1 %). Nur der US-Teil war mit freien Daten (SEC XBRL, Yahoo) nachbaubar, und nur mit dem heutigen Titelkreis (Survivorship-Bias). Gegenüber diesem Titelkreis (gleich gewichtet) brachte die Auswahl nach Kosten keinen gesicherten Mehrertrag (beste Variante t = 1.38, nahe Regel −2.9 % p. a.). Schweiz, Schwellenländer und der Analysten-Teil sind nicht testbar. Ergebnis: **nicht bestanden – Favoriten entfernt**. Details in der App unter Methodik.

### Warum keine taktischen Signale (analyse36)

115 Regeln zu Konjunktur, Zinsen und Trend (Auswahl 2005–2014, Test 2015–11.2026, in CHF, nach Kosten): keine schlug Buy-and-hold nachweisbar. Die Lage zeigt deshalb nur Information, keine Aufgaben.

## Universum

Alle Titel des MSCI ACWI (iShares-ACWI-Positionen, inkl. Schwellenländer) und die an der SIX primärkotierten Aktien (Näherung an den SPI), dazu ETFs des SIX-Universums und Sektor-/Länder-ETFs. Die Titelseiten bleiben über die Suche erreichbar. Zahlen siehe `app/data/universum.json` → `abdeckung` und Methodik.

## Aktualisierung

| Was | Befehl | Wann |
| --- | --- | --- |
| Kurse, Auswertung der alten Wetten bis zum Abschluss, Lage (`updater/lagebild.py`) und Teuerungsschutz | `python3 updater/kurse.py` (GitHub Action `pages.yml`) | täglich Mo–Fr 22:15 UTC |
| Megathemen, Universum, Aktien je Megathema, Kennzahlen (Titelseiten), Anreichern, Kurse/Lage, Prüfung, Handelbarkeit, Push | `python3 updater/woechentlich.py` | Montag |
| Kurse, Lage, Monatsende-Status des Teuerungsschutzes, Prüfung, Push | `python3 updater/monatlich.py` | Monatsende/-anfang |
| Datenprüfung | `python3 updater/pruefen.py` | in jeder Routine und in der Action |
| Frische der Kurse (Issue «Daten veraltet» bei Fehler) | `python3 updater/pruefen.py --frische` | täglich in der Action |
| X-Stimmung der alten Wetten (nur bis 23.12.2026 sinnvoll) | `python3 updater/x_stimmung.py --abfragen`, dann `… updater/x-stimmung.json --push` | wöchentlich (Routine mit X-Zugang) |

`updater/strategie.py` (Favoriten) läuft seit 4.0 nicht mehr; `app/data/strategie.json` bleibt als eingefrorener Stand liegen und wird von der App nicht gelesen.

## Tests

- `node tests/modell.test.mjs` – Regler Kern ↔ Megathemen, Migration B+C → Kern, Kern ohne Einzeltitel, Sparplan, Woche (Sparplan, Erstkäufe, Jahrescheck, nächster Schritt), Megathemen, alter Sicherungscode, Daten-Schema, Lage-Daten.
- `python3 tests/v4_e2e.py http://localhost:PORT/` – Playwright bei 390, 768 und 1366 px mit axe, Überlauf, Touch-Zielen ≥ 44 px, vier Reitern ohne Buchstaben, Woche ohne Widersprüche, Regler (Tasten, Tastatur, Wischen), Migration, Lage, Sicherungscode alt/neu, Weiterleitungen alter Links und strenger CSP (in der Action, Job `e2e`; lokal `python3 -m http.server PORT -d app`).

## Daten und Datenschutz

Keine Konten, keine Cookies, kein Tracking. Eingaben (Profil, Aufteilung, Spiel-Stand) bleiben im `localStorage` des Browsers und werden beim Lesen geprüft; mitnehmen per Sicherungscode (Mehr → Sicherungscode). Strenge Content-Security-Policy, keine fremden Skripte. Private Nutzung, kein Impressum. Ein einziger Hinweis «keine Anlageberatung» im Fuss. Daten aus öffentlichen Quellen mit Datum; fehlende Werte werden als «keine Daten» angezeigt, nie geschätzt.

## Änderungen

- **4.0.0 (16.12.2026):** Neubau der Oberfläche. Vier Reiter (Woche, Portfolio, Lage, Mehr) statt Bereiche A–D; keine Buchstaben mehr. Woche mit einer Liste ohne widersprüchliche Titel und ohne «verkaufen»; Jahrescheck in der ersten Handelswoche des Jahres. Ein Regler Kern ↔ Megathemen (90/10); B und C entfernt, ihr Anteil geht in den Kern (alte Einstellungen und Codes werden übernommen). Einzeltitel-Favoriten entfernt (analyse37 nicht bestanden). Lage auf einer Seite mit drei Ampeln, Details aufklappbar. Alte Wetten nur noch in der Bilanz unter Mehr. Ein Hinweis statt zwei. Neues Design (Lavendel, weisse Karte, Violett-Pink-Verlauf, Pastell-Kacheln). Updater ohne Favoriten-Schritt; Tests neu (`v4_e2e.py`).

- **3.5.0 (16.12.2026):** B wird «Konjunktur & Zinsen», C wird «Trend & Charts» – beide ohne Wetten und ohne Geld («Kein Signal hat den Test bestanden – nichts zu tun», Grund: Rückblick 2015–2026 nach Kosten schlechter als Buy-and-hold). Neues Lagebild (FRED, Yahoo) mit Datum je Wert und Markierung veralteter Werte; Beobachtungsposten «Teuerungsregel» ohne Geld, nicht gesichert, Live-Protokoll ab 15.12.2026. Geplante B-Wetten Januar 2027 vor dem Einstieg gestrichen; C-Wetten KW 51 laufen als «alte Regeln» bis 23.12.2026. `wetten.py neu-b/neu-c` abgeschaltet, `monatlich.py` und `woechentlich.py` ohne Wetten-Schritt, `pruefen.py` verbietet neue Wetten. Neue Nutzer starten mit A 90 / B 0 / C 0 / D 10; Hinweis bei Geld in B oder C. Methodik mit Abschnitt zur Rückrechnung (115 Regeln). «%» bricht nicht mehr allein um.
- **3.4.0 (15.12.2026):** nur Kaufen-Wetten mit Qualitätsfilter (Trefferquote ≥ 60 %, Chance-Risiko ≥ 2 : 1), «Diese Woche nichts zu tun» mit nächstem Schritt.
- **3.3.0:** Sicherungscode, strenge CSP, Analysten- und Insider-Daten strukturiert, Methodik.
