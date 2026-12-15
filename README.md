# Anlageideen · mb (Version 3.4)

Statische Web-App ohne Build-Schritt, mobil zuerst, Marke **mb**. Information und Modellrechnungen – **keine Anlageberatung**.
Eigenständig, unabhängig von Advisor Bae (`markusbaechler/anlage-app`).

- **Live:** https://markusbaechler.github.io/anlageideen/
- **Neustart-Dokumentation:** [docs/neustart-v3.md](docs/neustart-v3.md)

## Aufbau in drei Töpfen

Mit drei Reglern wird das Vermögen auf **A**, **B** und **C** verteilt (Summe immer 100 %). Die App zeigt CHF-Beträge je Topf und je Position und hält die Mindesttranche ein (Standard CHF 5'000, anpassbar).

| Topf | Inhalt | Rhythmus |
| --- | --- | --- |
| **A · Strategisch** | Modellportfolio nach Risikoprofil (Karten-Quiz): ETF-Kern, langfristige Einzeltitel-Favoriten (Schweiz, Welt, Schwellenländer), Megathemen-Beimischung (18 Themen), monatlicher Sparplan | Favoriten wöchentlich |
| **B · Saisonal** | 5 Wetten pro Monat aus Monatsmustern von mindestens 10 Jahren, Sektor- und Länder-Rotation, Kalendereffekte, Dividenden- und Zahlentermine | monatlich |
| **C · Kurz** | 5 Wetten pro Woche: Insider-Käufe (SEC Form 4, SIX-Management-Transaktionen), Analysten-Änderungen, stark überverkaufte Titel, Quartalszahlen, Notenbank-Termine, Medien | wöchentlich |

Jede Wette: Richtung **Kaufen** oder **Meiden** (keine Shorts, CFDs oder inversen ETFs), Einstieg, Kursziel, Stopp, Haltedauer mit Ausstiegsdatum, Trefferquote aus echten Kursen, Begründung mit Quellen. Die **Bilanz** (`app/data/wetten.json`) wird täglich ausgewertet und startete am 15.12.2026 bei null.

## Universum

Alle Titel des MSCI ACWI (iShares-ACWI-Positionen, inkl. Schwellenländer) und die an der SIX primärkotierten Aktien (Näherung an den SPI), dazu ETFs des SIX-Universums und Sektor-/Länder-ETFs. Zahlen siehe `app/data/universum.json` → `abdeckung` und die Seite «Methodik» in der App.

## Aktualisierung

| Was | Befehl | Wann |
| --- | --- | --- |
| Kurse + Auswertung der Wetten | `python3 updater/kurse.py` (GitHub Action `pages.yml`) | täglich Mo–Fr 22:15 UTC |
| Universum, Kennzahlen, Favoriten A, bis 5 neue C-Wetten (Qualitätsfilter) | `python3 updater/woechentlich.py` | Montag |
| bis 5 neue B-Wetten (Qualitätsfilter) | `python3 updater/monatlich.py` | Monatsende/-anfang |
| Datenprüfung | `python3 updater/pruefen.py` | in jeder Routine und in der Action |
| Frische der Kurse (Issue «Daten veraltet» bei Fehler) | `python3 updater/pruefen.py --frische` | täglich in der Action |
| Wetten anreichern (Analysten, SEC, SIX, Termine) | `python3 updater/anreichern.py` | wöchentlich (in `woechentlich.py`) |
| X-Stimmung der C-Wetten | `python3 updater/x_stimmung.py --abfragen`, dann `… updater/x-stimmung.json --push` | wöchentlich (Routine mit X-Zugang) |

## Tests

- `node tests/modell.test.mjs` – Aufteilung, Modellportfolio, Sparplan, Mindesttranche, Wetten-Schema (läuft in der Action).
- `python3 tests/v3_e2e.py http://localhost:PORT/` – Playwright bei 390, 768 und 1366 px mit axe, Überlauf, Touch-Zielen, Weiterleitungen alter Links, Sicherungscode und strenger CSP (in der Action, Job `e2e`; lokal `python3 -m http.server PORT -d app`).

## Daten und Datenschutz

Keine Konten, keine Cookies, kein Tracking. Eingaben (Profil, Aufteilung, Spiel-Stand) bleiben im `localStorage` des Browsers und werden beim Lesen geprüft; mitnehmen per Sicherungscode (Mehr → Sicherungscode). Strenge Content-Security-Policy, keine fremden Skripte. Private Nutzung, kein Impressum. Daten aus öffentlichen Quellen mit Datum; fehlende Werte werden als «keine Daten» angezeigt, nie geschätzt.
