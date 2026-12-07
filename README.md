# Anlageideen · mb

Web-App mit zwei Ebenen, im eigenen Erscheinungsbild der Marke **mb** (Kobalt, Mint, Koralle; spielerische Elemente mit Stufen, Abzeichen und Entdecken-Fortschritt). Statisch, ohne Build-Schritt, mobil zuerst. Eigenständige App, unabhängig von Advisor Bae (`markusbaechler/anlage-app`), dessen Themenliste, ETF-Universum und Hausmeinungs-Quellen als Ausgangspunkt dienten. **Keine Anlageberatung.**

- **Live:** https://markusbaechler.github.io/anlageideen/
- **Repository:** https://github.com/markusbaechler/anlageideen

## Inhalt

**Ebene 1 · Strategischer Investment Genius.** Fünf Quiz-Karten (Ziel, Horizont, Reaktion auf −20 %, Erfahrung, Einzeltitel-Aufwand; tippen oder wischen) ergeben ein Risikoprofil 0–100 und einen Typ (Bewahrer … Pionier). Daraus folgt die Hausmeinung:

1. Neutraler Anker: MSCI-ACWI-Marktgewichte (30.11.2026).
2. Konsens-Tilt: Mittel der 10-Jahres-Renditeerwartungen von Research Affiliates, Vanguard, J.P. Morgan und BlackRock; Gewicht × exp(0.12 × Abweichung), begrenzt auf 0.6×–1.5×.
3. Heimmarkt Schweiz 20 % der Aktien (Annahme, im Ergebnis per Schieberegler änderbar).
4. Profil → Aktienquote 15–95 %, gedeckelt durch den Horizont; Gold 5 %; Liquidität je Horizont; Rest Obligationen CHF.
5. Zuschaltbar **«Markus' Sicht»** (Name optional änderbar): Standard Europa auf 10 % des Hausgewichts, Japan verdoppelt. Pro Region (USA, Europa, Schweiz, Japan, Schwellenländer inkl. Indonesien u. a.) und pro Megathema lässt sich eine Über- oder Untergewichtung per Regler einstellen (bis ganz raus), mit Live-Vorschau auf Einzeltitel und ETFs. Zurücksetzen stellt den Standard wieder her. Speicherung vorerst in `localStorage` (`anlageideen:sicht`), vorbereitet für spätere Synchronisation mit Logins (`app/js/sicht.js`).

Output 1 (Einzeltitel): Kern-Satellit. Der Einzeltitel-Anteil der Aktien (aus dem Quiz, änderbar) geht in 8–20 Titel aus den ausgearbeiteten Megathemen (Leader und CH-Aktien, ab Risikoprofil 55 auch Rising Stars; nur Fazit «Positiv»/«Neutral»), je Region nach Score, Anzahl proportional zum Regionsgewicht. Der Rest bleibt im ETF-Kern. Output 2 (ETFs): ganzes Vermögen über SIX-ETFs (Ticker, ISIN, TER, Handels- und Fondswährung), je Baustein Fondsgrösse ≥ 300 Mio. CHF und tiefste TER. Referenzwährung CHF. Datei: `app/data/hausmeinung.json`, Modell: `app/js/genius.js`.

**Profil und Anlagevorschlag sind getrennt (ab 1.3).** Routen: `#/genius` (Einstieg: mit Profil direkt `#/anlage`, sonst das Quiz), `#/profil` (Profil ansehen, einzelne Antworten ändern, «Profil neu bestimmen»), `#/profil/quiz`, `#/anlage` (Anlagevorschlag, Output 1 Einzeltitel / Output 2 ETFs), `#/anlage/aktie/<thema>/<symbol>` (Einzeltitel-Detail mit Kurs und Fundamentaldaten), `#/anlage/etf/<ticker>` (ETF-Detail: Kurs, Kennzahlen, Zusammensetzung). Das Quiz wird einmal gemacht; das Ergebnis liegt versioniert in `localStorage` (`anlageideen:nutzerprofil`, `{v, antworten, erstellt, geaendert}`; Modul `app/js/profilstore.js`, Platzhalter für den Server-Abgleich nach einem Login: `ladenRemote`/`speichernRemote`). Alte Profile (`anlageideen:antworten`) werden automatisch übernommen.

**Grafiken im Anlagevorschlag** (`app/js/portfolio.js`): Asset Allocation, Währungen, Länder, Branchen, je für Output 1 und Output 2, animiert, mit Textwerten und Tabelle; sie rechnen sofort mit, wenn «Markus' Sicht», die Regler oder der Einzeltitel-Anteil geändert werden. Datenbasis: Einzeltitel mit Sitzland, Sektor und Handelswährung (Yahoo Finance); ETFs mit der veröffentlichten Zusammensetzung (`app/data/etf-details.json`: Länder, Branchen, Top-10-Positionen, Stand und Quelle je ETF, erzeugt von `updater/etf_details.py` aus den justETF-Profilseiten). «Übrige» = vom Anbieter nicht einzeln ausgewiesen; ohne Daten steht «keine Daten». Länder und Branchen beziehen sich auf den Aktienteil. **Währungen sind eine gekennzeichnete Näherung** (Einzeltitel = Handelswährung, ETFs = Hauptwährung der enthaltenen Länder, CHF-gesicherte ETFs = CHF, Obligationen/Gold = Fondswährung). Branchen sind zwischen Anbietern (justETF/TRBC, Yahoo/Morningstar) vereinheitlicht und können leicht abweichen. Gold-ETFs haben keine Länder-/Branchenaufteilung.

**Output 3 · Mein Portfolio (ab 1.4).** Routen: `#/portfolio` (Erfassen), `#/portfolio/vergleich` (Vergleich zum Muster), Detailseiten `#/portfolio/aktie/<thema>/<symbol>`, `#/portfolio/etf/<ticker>` (dieselben Detailseiten wie im Anlagevorschlag, Zurück-Link zum Portfolio) und `#/portfolio/extra/<symbol>` (Titel der Wunschliste: Kurs und Stammdaten).

- **Freie Titelwahl:** Suche über alle Titel der ausgearbeiteten Megathemen (schmaler Index `app/data/titel-index.json`, erzeugt von `updater/suchindex.py`), alle ETFs des SIX-Universums (Name, Ticker oder ISIN) und nachgeführte Wunschlisten-Titel. Gewichte in **Prozent oder CHF-Betrag** (Umschalter rechnet um), bearbeiten, löschen, «Auf 100 % skalieren», «Rest als Liquidität», «Gleich gewichten», Liquiditätskonto. Gespeichert versioniert im `localStorage` (`anlageideen:portfolio`, Modul `app/js/pfstore.js`, Platzhalter `ladenRemote`/`speichernRemote` für Logins; Aufbau siehe Kopfkommentar).
- **Freie Eingabe (Ticker/ISIN):** Börsendaten-Anbieter erlauben keinen Abruf aus dem Browser (kein CORS), die App ist statisch. Darum: Der Titel wird mit der gewählten Art (Aktie, ETF, Obligationen-ETF, Gold, Anderes) aufgenommen und als **«Daten folgen mit nächstem Update»** gekennzeichnet. Er zählt bei Anlageklasse, Konzentration und Anzahl mit, nie bei Ländern, Branchen und Währungen (keine erfundenen Daten). Die Wunschliste lässt sich in der App kopieren oder als GitHub-Issue («Wunschliste: …») einreichen; `config/wunschliste.json` + `python3 updater/wunsch.py` (oder der Workflow `wunschliste.yml`: Issue des Eigentümers oder «Run workflow» mit Eingabe) lösen Ticker/ISIN bei Yahoo Finance auf, schreiben `app/data/extra.json` (Name, Art, Land, Sektor, Währung, Börse, Kennzahlen, bei ETFs TER) und führen den Titel in `kurse.py` täglich mit. Danach erscheint der Eintrag in der App automatisch mit Daten (Abgleich über Symbol, ETF-Ticker, ISIN oder `zuordnung` in `extra.json`).
- **Vergleich:** gegen das Musterportfolio des gespeicherten Profils, wählbar Output 1 (mit Einzeltiteln) oder Output 2 (nur ETFs; automatisch nach dem Einzeltitel-Anteil vorgewählt), inkl. «Markus' Sicht», falls im Anlagevorschlag eingeschaltet (Schalter auch im Vergleich). Das Muster wird mit derselben Funktion gerechnet wie im Anlagevorschlag (`app/js/muster.js`). Gegenüberstellung als gespiegelte Balken (links dein Portfolio, rechts Muster), Score-Ring, Note 1–6, Abzeichen, priorisierte Hinweise.

### Bewertungslogik «Mein Portfolio» (`app/js/vergleich.js`)

Gesamtrating 0–100 = gewichteter Mittelwert der bewerteten Bereiche (nicht bewertbare fallen heraus, Gewichte werden auf 100 hochgerechnet); Note = 1 + 5 × Rating / 100; Stufen ab 85 «Musterschüler», 70 «Sehr solide», 55 «Solide Basis», 40 «Mit Potenzial», darunter «Noch weit weg». Die Gewichte des Portfolios werden auf 100 % normiert.

| Bereich | Gewicht | Messung | Punkte |
| --- | --- | --- | --- |
| Asset Allocation (Aktien, Obligationen, Gold, Liquidität, Übrige) | 25 | Abweichung A = ½ · Σ \|Anteil − Muster\| in Pp | 100 × (1 − A / 40) |
| Währungen (**Näherung**) | 10 | A wie oben, auf bekannte Daten umgerechnet | 100 × (1 − A / 50) |
| Länder (Aktienteil) | 15 | A wie oben | 100 × (1 − A / 60) |
| Branchen (Aktienteil) | 10 | A wie oben | 100 × (1 − A / 50) |
| Megathemen | 10 | A über Themen, «ohne Thema», «keine Einzeltitel» (Anteil am Gesamtportfolio); nur bei Muster Output 1 | 100 × (1 − A / 40) |
| Kosten (TER) | 15 | laufende TER in % des Gesamtportfolios (Einzeltitel, Liquidität = 0) gegen Muster; gleichwertig bis ±0.03 Pp | 100, wenn nicht teurer; sonst 100 − 100 × Mehrkosten / 0.30 Pp |
| Konzentration | 10 | grösster Einzeltitel und Top 3 (in % des Portfolios); ETFs gelten als breit | 100 − bis 60 (5 % → 25 %) − bis 40 (Top 3: 15 % → 50 %) |
| Anzahl Titel | 5 | effektive Anzahl 1 / Σ Anteil² (ohne Liquidität) gegen Muster | 100 × min(1, eigene / Muster), −10 bei über 40 Positionen |

Struktur-Bereiche (Anlageklassen bis Megathemen) messen die **Nähe zum Muster** (Abweichung ist nicht automatisch schlecht, zeigt aber den Unterschied zum Modell für das Profil; Anzeige «Nah am Muster / Leicht anders / Deutlich anders / Weit weg»: ab 85 / 65 / 40 Punkten). Kosten, Konzentration und Anzahl werden **direkt verglichen** («Besser / Gleichwertig / Schlechter als Muster»). Jeder Bereich erklärt das «Warum» (grösste Über- und Untergewichte mit Zahlen) und liefert konkrete Hinweise; die Top-4-Hebel stehen priorisiert oben (Gewicht × fehlende Punkte). Ohne Daten wird nichts geschätzt: «keine Daten» wird herausgerechnet, unter 50 % Abdeckung (bzw. unter 50 % bekannter TER bei den ETFs) gibt es für den Bereich keine Bewertung. Schwellen und Gewichte sind Faustregeln dieses Modells, keine Grenzwerte; Courtagen, Depotgebühren und Spreads sind in den Kosten nicht enthalten. Rechentest: `node tests/portfolio.test.mjs`.

**Ebene 2 · Megathemen.** 18 Themen in einer gemeinsamen, thematisch sortierten Liste (ohne Herkunftskennzeichnung), **alle vollständig ausgearbeitet** (Stand 07.12.2026, 694 Titel). Je Thema bis zu 4 × 10 Titel (Leader, Rising Stars, Loosers getrennt in «Meiden/Verkaufen» und «Erholungskandidaten», CH-Aktien). Wo es an der SIX weniger als 10 themenrelevante Titel gibt, zeigt die App weniger CH-Titel statt sachfremde Firmen (Wasser, Energie, Kupfer 6; Cybersecurity 7; Quantencomputing, Raumfahrt, Nahrung, Sicherheit 8); bei Quantencomputing (8) und Schwellenländer (9) erfüllen nicht 10 Titel die Rising-Star-Regel. Pro Thema: Einschätzung (Bewertungsniveau, Momentum, Wachstum, Analystenpotenzial, Attraktivität 1–5, Treiber, Risiken). Pro Titel: Fundamentalanalyse, Kurs (Chart 1M/1J/5J), Analysten (Konsens, Verteilung, Kursziele, Änderungen), Gerüchte (Medien, X, Insider, Grossanleger, je mit Quelle und Datum), regelbasiertes Gesamtfazit mit Score. Fehlende Werte (z. B. KGV bei Verlust, Insider bei Nicht-US-Titeln) stehen als «keine Daten».

### Kategorie-Regeln (wöchentlich, `updater/analysen.py`)

| Kategorie | Regel |
| --- | --- |
| Loosers | Die 10 Pool-Titel (ohne CH-Liste) mit der schwächsten 1-Jahres-Kursentwicklung. **Erholungskandidat**, wenn Umsatz nicht rückläufig, operative Marge > 0, Analysten-Kursziel ≥ 10 % über Kurs und Konsens-Mittel ≤ 2.6; sonst **Meiden/Verkaufen**. |
| Leader | Die 10 grössten übrigen Titel nach Börsenwert in CHF. |
| Rising Stars | Übrige Titel mit Börsenwert < 50 Mrd. CHF und positivem Umsatzwachstum, Top 10 nach Mittel aus Wachstums- und Momentum-Perzentil. |
| CH-Aktien | Die 10 grössten SIX-Titel des Themas nach Börsenwert. |

Score 0–100: Perzentile im Themen-Pool, Gewichte Bewertung 25, Qualität 20, Wachstum 15, Bilanz 10, Momentum 10, Analysten 20. Signal: ≥ 60 Positiv, 40–59 Neutral, < 40 Vorsicht. Kandidaten-Pools pflegen in `config/themen.json` (dort auch Status `vollstaendig`/`folgt`).

### Keine erfundenen Zahlen

Jede Kennzahl trägt Quelle und Datum. Fehlt ein Wert, zeigt die App «keine Daten». Abbruchregeln: Liefert Yahoo für weniger als 60 % eines Pools Daten (bzw. fehlen bei den Kursen mehr als 50 %), bricht das Skript ab und lässt die bestehenden Dateien unverändert.

## Daten-Updates

| Was | Wie oft | Skript | Schreibt |
| --- | --- | --- | --- |
| Kurse und Charts | täglich (Mo–Fr) | `python3 updater/kurse.py [--push]` | `app/data/kurse.json`, `app/data/charts/*.json` |
| Wöchentlicher Gesamtlauf | Montag 08:00 (Routine) | `python3 updater/woechentlich.py` | alles unten, geprüft und gepusht |
| Datenprüfung | nach jeder Analyse, im Deploy-Workflow | `python3 updater/pruefen.py` | Exit 1 bei Ausreissern, inkonsistenten Signalen |
| Handelbarkeit Swissquote | wöchentlich | `python3 updater/handelbarkeit.py` | `app/data/handelbarkeit.json` |
| X-Posts zuordnen | wöchentlich, vor den Analysen | `python3 updater/x_import.py updater/x-raw/*.json` | `app/data/x-posts.json` |
| ETF-Zusammensetzung (Länder, Branchen, Top 10) | wöchentlich (oder nach Änderungen im ETF-Universum) | `python3 updater/etf_details.py [TICKER …]` (ca. 3 Min., 1.5 s Pause pro Abruf) | `app/data/etf-details.json` |
| Titelindex für Suche und Portfolio (aus den Themen-Dateien, ohne Netzwerk) | automatisch nach jedem Kurs-Update und bei jedem Veröffentlichen | `python3 updater/suchindex.py` | `app/data/titel-index.json` |
| Wunschliste («Mein Portfolio», freie Ticker/ISIN) | bei Bedarf (Issue, Workflow oder von Hand), danach täglich mit den Kursen | `python3 updater/wunsch.py [--add "ORCL;aktie" …] [--push]` | `config/wunschliste.json`, `app/data/extra.json`, Kurse und Charts |
| Analysen, Kategorien, Medien, Insider, Fazit | wöchentlich | `python3 updater/analysen.py [--push] [--thema id] [--ohne-cache]` | `app/data/themen/*.json`, `app/data/themen.json`, danach Kurse |

**Kurs-Qualität bei ETFs:** `kurse.py` bereinigt einzelne Ausreisser-Balken, nimmt bei veraltetem Yahoo-Preis den letzten Schlusskurs und wechselt bei ETFs auf eine andere Handelslinie (LSE, Xetra, Mailand, Amsterdam), wenn die SIX-Reihe bei Yahoo unbrauchbar ist (Niveausprung, erstarrt). Börse und Währung stehen dann in `kurse.json` (`yahoo`, `boerse`, `cur`) und im ETF-Detail. Alle 39 ETFs und alle Titel der ausgearbeiteten Themen sind enthalten; neue Themen und ETFs werden automatisch mitgenommen.

`--push` committet nur `app/data/` und pusht; GitHub Pages veröffentlicht danach automatisch. Rohantworten werden pro Tag in `updater/cache/` gespeichert (nicht im Repo).

**Täglich automatisch:** Der Workflow `.github/workflows/pages.yml` läuft Mo–Fr um 22:15 UTC (23:15 Zürich), führt `updater/kurse.py` aus, committet und veröffentlicht. Manuell: Actions → «Run workflow» (optional mit Analysen). Fällt Yahoo für GitHub-Server aus, kann dieselbe Aufgabe eine Routine auf dem Computer übernehmen: `python3 updater/kurse.py --push`.

**Wöchentlich (Routine auf dem Computer, Montag 08:00 Zürich):**

1. Optional X: `python3 updater/x_import.py --abfragen` zeigt die X-Suchabfragen. Die Routine führt jede Abfrage mit dem X-Werkzeug aus (Suche `search_posts_all`, Felder `created_at, public_metrics, author_id, entities`, Erweiterung `author_id`, `user.fields` `username, verified, public_metrics`) und speichert jede rohe JSON-Antwort als Datei in `updater/x-raw/` (alte Dateien vorher nach `updater/x-raw/alt/` verschieben).
2. Danach eine Befehlszeile – sie holt den neuesten Stand, ordnet X-Posts zu (≤ 3 Cashtags, Firmenname nur ohne Cashtag), rechnet alle Analysen ohne Cache neu (ca. 45–60 Min.), prüft die Daten (`updater/pruefen.py`), aktualisiert Kurse, Titelindex und Swissquote-Handelbarkeit und pusht (mit `pull --rebase`-Wiederholung, nie `--force`):

```
cd anlageideen && python3 updater/woechentlich.py
```

Exit-Codes: 0 ok · 1 Datenprüfung fehlgeschlagen, nichts gepusht · 2 einzelne Schritte fehlgeschlagen (betroffene Themen behalten die alten Daten) · 3 Push fehlgeschlagen. Ein Thema, das abbricht, überschreibt nie die alte Datei (atomisches Schreiben). Ohne X-Schritt: `--ohne-x`; nur lokal: `--ohne-push`.

Alte Rohdateien in `updater/x-raw/` vor Schritt 2 in einen Unterordner verschieben (z. B. `updater/x-raw/alt/`), damit nur die Posts der letzten 7 Tage zählen. Die X-Suche liefert höchstens 25 Posts pro Abfrage; bei 75 Abfragen reicht das Tageskontingent (1000 Lesezugriffe) gut.

Quellen: Yahoo Finance (inoffizielle API: quoteSummary, Chart, Fundamentals-Zeitreihe, News-Suche, insiderTransactions, institutionOwnership), Google News RSS (deutsch, Schweiz), X-API v2. ETF-Universum: justETF (06.12.2026) via Advisor Bae. Hausmeinung: MSCI, Research Affiliates, Vanguard, J.P. Morgan, BlackRock (siehe `hausmeinung.json`).

Ein neues Thema ausarbeiten: in `config/themen.json` `pool` (international, ≥ 30 Titel) und `poolCH` (≥ 10 SIX-Titel), `treiber`, `risiken` ergänzen, `status` auf `vollstaendig`, dann `python3 updater/analysen.py --thema <id>`.

## Megathemen im Anlagevorschlag (Themen-Satellit)

Im Anlagevorschlag gibt es den Block «Megathemen im Anlagevorschlag»: Themen antippen, mit dem Regler gewichten (×0.5 bis ×3) und den Anteil des Satelliten am Gesamtvermögen einstellen (0 bis 30 %, höchstens die Aktienquote). Eine Bedienung für alles: Die früheren Megathemen-Regler in «Markus' Sicht» gibt es nicht mehr; Faktoren über 1 werden beim ersten Öffnen einmalig als Auswahl übernommen. «Markus' Sicht» steuert nur noch die Regionen, ein Regionen-Faktor von 0 schliesst Titel dieser Region auch aus dem Satelliten aus.

- **Output 1 (Einzeltitel):** je Thema 1 bis 4 Titel (nach Anteil), Kategorien nach Risikoprofil (Leader und CH-Aktien, ab Risiko 55 auch Rising Stars), Fazit «Positiv» oder «Neutral», höchste Scores zuerst. Der Satellit wird vor der Kern-Satelliten-Aufteilung aus dem Aktienteil genommen; kein Titel kommt doppelt vor. Gibt es für ein Thema keinen Titel, steht ersatzweise der Themen-ETF, sonst bleibt der Anteil im Kern.
- **Output 2 (ETFs):** je Thema ein echter, an der SIX kotierter Themen-ETF mit ISIN, TER und Fondsgrösse (`app/data/themen-etfs.json`, ETFs im `etf-universum.json` mit id `th-<ticker>`). Aufnahmekriterium: SIX-Kotierung und mindestens 200 Mio. CHF Fondsgrösse. Ohne geeigneten ETF steht «kein geeigneter Themen-ETF» samt Begründung und geprüften, aber nicht verwendeten Kandidaten (Antibiotika-Resistenzen, Nahrung, Digitale Finanzen); der Anteil bleibt dann im Regionen-Kern. Die Passung ist ehrlich gekennzeichnet: `passend`, `teilweise` (z. B. Gesundheit breit, Energie nur Uran, Infrastruktur nur USA, Schwellenländer breit) oder `keiner`.
- **Grafiken und Vergleich:** Asset Allocation (eigenes Segment «Megathemen-Satellit»), Währungen, Länder, Branchen und die neue Grafik «Megathemen» rechnen mit den Titeln und ETFs der Auswahl. «Mein Portfolio» vergleicht gegen dasselbe Muster; die Dimension «Megathemen» zählt Einzeltitel und Themen-ETFs.
- **Speicherung:** nur auf diesem Gerät, `localStorage` Schlüssel `anlageideen:themenwahl` (`{version, anteil, aktiv: {themaId: Gewicht}}`). Logik: `app/js/themenmix.js`, Einbindung `app/js/muster.js`.
- **Pflege der ETF-Zuordnung:** `python3 updater/themen_etfs.py` (justETF-Profilseiten: TER, Fondsgrösse, SIX-Ticker; bricht ab, wenn ein zugeordneter ETF die Kriterien verfehlt), danach `python3 updater/etf_details.py <neue Ticker>` und `python3 updater/kurse.py`. Quartalsweise genügt. Neue Zuordnung oder neuer Kandidat: Liste `THEMEN` in `updater/themen_etfs.py`.

## Logins nachrüsten

Version 1 ist offen (wer den Link kennt; `noindex`). Alle Datenzugriffe laufen über `app/js/data.js`, das `auth.authHeaders()` anhängt; `app/js/auth.js` kapselt den Anbieter, `app/js/config.js` setzt `auth.modus`. Für persönliche Logins:

- **Schnellste Variante ohne Code:** die App hinter Cloudflare Access oder Netlify (Passwort/Identity) betreiben; GitHub Pages selbst kann keinen Zugriffsschutz.
- **Mit Benutzerkonten:** einen Anbieter (z. B. Supabase Auth, Auth0) in `auth.js` als neuen Modus ergänzen (`ensureSession` = Login-Weiterleitung/Token, `authHeaders` = Bearer-Token) und die Daten auf einen geschützten Speicher legen. Das Anlegerprofil und die persönliche Sicht liegen heute im `localStorage` (`store` in `data.js` bzw. `sicht.js`) und können dann pro Benutzer serverseitig gespeichert werden. In `sicht.js` ist die Stelle für die Synchronisation nach einem Login vorbereitet.

## Lokal testen

```bash
cd app && python3 -m http.server 18555        # http://localhost:18555
node tests/genius.test.mjs                    # Rechentest Ebene 1
node tests/portfolio.test.mjs                 # Rechentest Mein Portfolio (Bewertung, Suche, Speicher-Umrechnung)
node tests/themenmix.test.mjs                 # Rechentest Megathemen-Satellit (Auswahl, Migration, Output 1/2, Vergleich)
python3 tests/themen_e2e.py http://localhost:18555/ shots      # Playwright: Megathemen wählen, Output 1/2, Reload, Vergleich
python3 tests/portfolio_e2e.py http://localhost:18555/ shots   # Playwright: Portfolio erfassen, Reload, Vergleich
python3 tests/smoke.py http://localhost:18555/ shots   # Playwright, 390 px und Desktop
```

Barrierefreiheit: Tastaturbedienung (Tabs mit Pfeiltasten, Quiz als Radiogruppe), sichtbarer Fokus, Kontraste ≥ 4.5:1 für Text, `prefers-reduced-motion` schaltet Animationen ab, Diagramme mit Textalternative.

Erscheinungsbild: Wortmarke und Zeichen «mb» (SVG), Farbwelt Kobalt/Mint/Koralle auf kühlem Weiss, weiche Karten. Schriften: Fraunces (Titel) und Manrope (Text), SIL Open Font License, lokal eingebettet. Entdecken-Fortschritt, Stufen und Abzeichen liegen im `localStorage` (`app/js/progress.js`); Animationen und Konfetti respektieren `prefers-reduced-motion`.
