# Neustart Version 3.0 (15.12.2026), ergänzt um Bereich D (3.1) und die Wochenliste (3.2)

Die App «Anlageideen» wurde von Grund auf neu gebaut und ersetzt Version 2.0 unter derselben Adresse.
Sicherung des alten Stands: Git-Tag `v2.0.0-vor-neustart`.

## Version 3.2.0 (15.12.2026): «Diese Woche zu tun», konkrete Begründungen, aufgeräumt

Rückmeldung: «Anlageideen sind mir zu unspezifisch, zu wenig aufgeräumt» – Begründungen zu allgemein, unklar was diese Woche zu tun ist, zu viele Karten und Zahlen, Navigation unklar.

- **Startseite «Diese Woche zu tun»** (ersetzt die Übersicht mit Hero und grossen Karten). Kopf mit Kalenderwoche und Datum (Montag–Freitag). Priorisierte Liste aus echten Daten (`wochenAktionen` in `app/js/woche.js`, reine Funktionen):
  1. **Verkaufen:** Kaufen-Wette mit Ausstiegsdatum in dieser Woche oder mit erreichtem Ziel/Stopp (Ergebnisdatum in dieser Woche). Meiden-Wetten haben keine Position, darum kein Verkaufen.
  2. **Kaufen (C):** neue kurze Wetten der aktuellen ISO-Woche, Frist Freitag. Einstieg/Ziel/Stopp stehen im Detail.
  3. **Kaufen (B):** saisonale Wetten, deren Einstieg (letzter Handelstag vor dem Monat) oder Monatsanfang in diese Woche fällt.
  4. **Sparplan ausführen (A):** am Ausführungstag (neu einstellbar im Reiter Sparplan, Standard **25.** des Monats, Tag 1–28; Wochenende und feste SIX-Feiertage 1.1., 2.1., 1.5., 1.8., 24.–26.12., 31.12. → nächster Handelstag; bewegliche Feiertage wie Ostern sind nicht berücksichtigt). Nur mit Profil.
  5. **Kaufen (Erstkauf):** Modellportfolio A (eine Zeile mit Gesamtbetrag und Anzahl Positionen) und jedes gewählte Thema in D mit Betrag – so lange, bis die Zeile als erledigt markiert wird (die App kennt keine Depotbestände).
  6. **Meiden** (ohne Betrag), Frist = Ausstieg.
  Jede Zeile: Bereich, Titel, Aktion, Frist (Wochentag), aktueller Kurs mit Datum (aus `kurse.json`, fehlt er: «kein Kurs»), CHF-Betrag aus Aufteilung und Mindesttranche. Tippen öffnet das Detail. Rechts ein Haken (44 × 44 px) markiert «erledigt» (localStorage `anlageideen:erledigt`, Schlüssel je Aktion, Sparplan je Monat); erledigte Zeilen stehen unter «Erledigt». Kaufen-Wetten ohne Budget (Mindesttranche reicht nicht) sind keine Zeile, sondern ein Hinweis darunter. Ist nichts fällig: «Diese Woche nichts zu tun» mit dem nächsten Termin (nächster Wettstart/-ausstieg, Sparplan oder neue C-Wetten nächste Woche). Darunter A–D als kompakte Zeilen (Name, CHF, Anteil, Anzahl Positionen).
- **Konkrete Begründungen (B und C):** neues Modul `updater/begruendung.py`. Jede Wette speichert `fakten` (strukturierte Werte mit Datum), daraus entstehen 2–3 Sätze in `begruendung` und pro Satz der Quellen-Index in `begruendungQ`; Daten-Quellen (Yahoo-Historie, Insider-Transaktionen, Analysen, SIX Exchange Regulation, Notenbank-Kalender, Medien-Link der Analysten-Meldung) werden mit URL in `quellen` ergänzt. Muster: Ereignis mit Zahl, Datum, Quelle – dann warum es zählt, mit der Rückrechnung aus unseren Daten («stieg in 277 von 548 Fällen innert 10 Handelstagen (51 %) – nur knapp besser als ein Münzwurf»). Saisonale Wetten: Jahre im Plus/Minus, Median/Mittel und schwächstes bzw. bestes Jahr aus den Jahresrenditen der Wette; als zweiter Satz ein Termin (Quartalszahlen, Ex-Dividende), der Rotationsvorsprung oder – ohne Zahl – die bekannte Mechanik des Monats. Fehlt ein Fakt, fällt der Satz weg.
  - `python3 updater/begruendung.py neu` schreibt die Begründungen laufender und geplanter Wetten neu und **prüft, dass Einstieg, Ziel, Stopp, Ausstieg, Status, Ergebnis und Trefferquote unverändert bleiben** (Bilanz unverändert). Bestehende Wetten erhalten ihre Fakten aus `info/<symbol>.json`, `kennzahlen.json` und den gespeicherten Signalzeilen (deren Zahlen stammen aus den Daten bei Erstellung). `wetten.py neu-b`/`neu-c` erzeugen neue Wetten direkt so.
  - `anzeigeName`: lesbarer Firmenname aus Yahoo (z. B. «PSP Swiss Property» statt «Psp N»); `name` bleibt.
- **A-Favoriten und D-Themen:** kurze Begründung aus vorhandenen Kennzahlen (`app/js/grund.js`): Favorit aufklappbar (Eigenkapitalrendite, Umsatzwachstum, erwartetes KGV, Analysten, Kursziel, Stärken); Thema oben in der aufgeklappten Karte (Mediane der Titel, Treiber, Bewertung). Fehlende Werte fallen weg.
- **Aufgeräumt:** Wetten in B/C als einzeilige Listen (Titel, Kaufen/Meiden, eine Kennzahl, Betrag, Status) statt Karten mit Kennzahl-Raster und Signal-Pills. Wett-Detail: zuerst «Warum?» mit Quellen-Links, dann Einstieg/Ziel/Stopp/Ausstieg/letzter Kurs/Betrag und Chart; Trefferquote mit Jahren, alle Quellen und Erfolgsregel sind aufklappbar. Kalendereffekte/Rotation (B), Auslöser/Treffsicherheit/Termine (C), Score-Methodik (A), Verteilung und Quellen (D) stehen hinter «Mehr erfahren». **Risikohinweise** auf jeder Wette sowie in A, B, C und D als aufklappbare Zeile mit Kurzfassung («spekulativ, Verluste bis Totalverlust möglich»).
- **Navigation:** unten «Woche», «A Strategisch», «B Saisonal», «C Kurz», «D Themen», «Mehr» (6 × 65 px bei 390 px, alle ≥ 44 px); volle Namen im Seitenkopf. «Mehr» enthält Profil, Aufteilung, Bilanz, Methodik, Datenschutz, Impressum (Aufteilung markiert jetzt «Mehr»). «Zurück» geht innerhalb der App einen Schritt zurück (z. B. Wette → Wochenliste), bei Direktaufruf zum Bereich.
- **Spielerisch ruhiger:** keine Fortschrittskarte mehr auf der Startseite; für neue Nutzer standardmässig aus (unter «Mehr» einschaltbar; bestehende Einstellungen bleiben).
- Tests: `modell.test.mjs` (Kalenderwochen, Sparplan-Datum, Aktionsliste mit festen Daten inkl. Reihenfolge, Erledigt, ohne Budget, «nichts zu tun»; jede Zahl und jedes Datum in den Begründungen ist in Fakten, Rückrechnung oder Jahresrenditen belegt), `v3_e2e.py` (Startseite, Erledigt, Detail und Zurück, Navigation, Begründung mit Quelle, Risikohinweise).

## Version 3.1.1 (15.12.2026): Regler weniger empfindlich

Rückmeldung: «Die Regler sind zu sensitiv, verstellen sich zu leicht» (vor allem am Handy).

- **5-%-Schritte:** Der geänderte Regler rastet auf 0, 5, …, 100 ein; die übrigen Töpfe teilen den Rest im bisherigen Verhältnis und landen ebenfalls im 5-%-Raster (grösster Rest), Summe genau 100. Gespeicherte Werte ausserhalb des Rasters bleiben beim Laden unverändert und kommen bei der nächsten Änderung ins Raster.
- **Kein Verstellen beim Scrollen:** Die Regler haben `touch-action: pan-y`; senkrechtes Wischen scrollt die Seite. Ein Regler bewegt sich nur bei einem waagrechten Zug (mindestens 6 px, mehr waagrecht als senkrecht), der auf dem Griff beginnt (höchstens 24 px vom Griff). Tippen auf die Spur ändert nichts. Wird die Geste vom Browser abgebrochen, gilt der Stand vor dem Zug. (`viewAufteilung` in `app.js`)
- **Tasten − / +** neben jedem Regler (±5 %, 44 × 44 px, Beschriftung z. B. «A um 5 % verringern»). Steht ein Wert ausserhalb des Rasters, springt die Taste zuerst auf das nächste Raster in dieser Richtung (33 → 35 bzw. 30).
- **Tastatur:** Pfeile und Bild auf/ab ±5 %, Pos1/Ende 0/100 %. Der Wert wird mit `aria-valuetext` (Prozent und CHF) angesagt.
- Tests: `modell.test.mjs` (Raster, −/+-Schritte, Summe 100), `v3_e2e.py` (Tasten, Pfeiltasten, Tippen auf die Spur, senkrechtes Wischen per Touch über Griff und Spur, waagrechter Zug am Griff).

## Version 3.1.0 (15.12.2026): Bereich D · Megathemen

- **Neuer Topf D** neben A, B und C mit eigenem (viertem) Regler und CHF-Betrag. Die vier Regler ergeben immer 100 %; ändert ein Regler, teilen die übrigen den Rest im bisherigen Verhältnis (ganzzahlig, grösster Rest).
- **Migration:** Gespeicherte Stände aus 3.0 (Felder `a`, `b`, `c` ohne `d`) behalten ihre Aufteilung, D startet bei **0 %**. Neue Nutzer starten mit A 70 / B 10 / C 10 / D 10 %. (`aufteilungNormal` in `modell.js`)
- **A ohne Megathemen:** Die Megathemen-Beimischung (früher 0–15 % der Aktien) und der Reiter «Megathemen» in A entfallen; dieser Anteil bleibt im ETF-Kern. `#/a/themen` und `#/themen` leiten auf `#/d` um.
- **D zeigt alle 18 Themen** als Karten (Reihenfolge nach Attraktivität). Aufklappbar je Thema fünf Gruppen: «ETF CHF», «ETF USD», «ETF übrige» (Handelslinien an der SIX in CHF, USD bzw. EUR/GBP/…), «Aktien CH», «Aktien übrige». Alle passenden Titel, leere Gruppen mit «keine passenden Titel gefunden». Links auf die ETF- und Titel-Detailseiten.
- **Vorschlag:** Themen per Schalter wählen (localStorage `anlageideen:themenWahl`). Topf D wird gleichmässig auf die gewählten Themen verteilt, je Thema ein ETF (Fondsgrösse ≥ 200 Mio. CHF; passend vor teilweise; CHF-Linie bevorzugt, sonst USD). Die Mindesttranche gilt: reicht der Betrag nicht, erhalten die attraktivsten gewählten Themen je eine Tranche, mit Hinweis. Themen ohne geeigneten ETF erhalten keinen Betrag (Hinweis). (`etfVorschlag`, `themenBetraege` in `modell.js`)
- **Daten:** `config/themen-etfs.json` (von Hand gepflegte ISIN-Liste je Thema mit Passung) → `updater/themen_etfs.py` → `app/data/themen-etfs.json` (Schema 2: je ETF ISIN, Name, TER, Fondsgrösse EUR/CHF, Ertrag, Index, Anbieter, Passung, Kriterium, Quelle und alle SIX-Linien mit Ticker, Währung und Yahoo-Symbol). `updater/themen_aktien.py` → `app/data/themen-aktien.json` (Pools aus `config/themen.json` + Themenanalyse, abgeglichen mit dem Universum). Die Kurse der ETF-Linien holt `kurse.py` täglich; `pruefen.py` prüft D.
- Die früheren Themen-ETFs `th-*` sind aus `etf-universum.json` entfernt (sie stehen jetzt in `themen-etfs.json`).

## Ziele

- Radikal einfach, mobil zuerst, ohne an Tiefe zu verlieren.
- Drei Töpfe A (strategisch), B (saisonal, Monate), C (kurz, Wochen), aufgeteilt per Regler mit CHF-Beträgen und Mindesttranche.
- Breites Universum inklusive Schwellenländer; echte Daten, ehrliche Trefferquoten, Bilanz ab null.
- Neutrale Hausmeinung (die persönliche Regionensicht aus 2.0 entfällt).

## Was wegfällt

- Eigenes Portfolio erfassen und vergleichen, Wunschliste, Export/Import (`pfviews`, `vergleich`, `pfmodell`, `pfstore`, `portfolio`, `muster`, `sicht`, `themenmix`, `analyse`, `progress`, `sicherung`).
- «Markus' Sicht» (Regionen-Regler).

## Was bleibt

Karten-Quiz (`genius.js`, `profilstore.js`), Mindesttranche (`tranchen.js`), Titel- und ETF-Detailseiten mit Chart, Analysten und Saisonmuster, die 18 Megathemen, abschaltbare spielerische Elemente (neu: `spiel.js`), Datenschutz und Impressum (Platzhalter für Postadresse und E-Mail bleibt).

## Navigation

Untere Leiste: Übersicht · A · B · C · D · Mehr, dazu die Suche (Lupe oder Taste «/») über Aktien, ETFs, ISIN, Themen und Wetten.

| Route | Inhalt |
| --- | --- |
| `#/` | Übersicht mit den vier Töpfen, Bilanz, Fortschritt |
| `#/aufteilung` | Vermögen, Regler A/B/C/D, Mindesttranche |
| `#/a`, `#/a/sparplan`, `#/a/favoriten` | Topf A |
| `#/d`, `#/d/<thema>` | Topf D: alle Megathemen, Vorschlag; mit Thema = Karte aufgeklappt |
| `#/b[/JJJJ-MM]`, `#/c[/JJJJ-Www]` | Wetten B und C (frühere Perioden über die Periode) |
| `#/wette/<id>` | Wette im Detail |
| `#/bilanz` | Track Record und Erfolgsregeln |
| `#/titel/<symbol>`, `#/etf/<symbol>`, `#/thema/<id>` | Details |
| `#/mehr`, `#/profil`, `#/profil/quiz`, `#/methodik`, `#/datenschutz`, `#/impressum` | Mehr |

Alte Links leiten weiter: `#/genius`, `#/anlage` → `#/a`; `#/themen`, `#/a/themen` → `#/d`; `#/portfolio…` → `#/aufteilung`; `#/anlage|portfolio/aktie/<thema>/<sym>` und `#/titel/<thema>/<sym>` → `#/titel/<sym>`; `#/anlage|portfolio/etf/<t>` → `#/etf/<t>.SW`; `#/info` → `#/methodik`; `#/start` → `#/`.

## Daten und Skripte

| Datei | Erzeugt von | Inhalt |
| --- | --- | --- |
| `app/data/universum.json` | `updater/universum.py` | Titel (Symbol, Name, Land, Region, Sektor, ACWI-Gewicht), ETFs, Abdeckung |
| `app/data/kennzahlen.json`, `info/<sym>.json`, `charts/<sym>.json`, `saison-rotation.json` | `updater/marktdaten.py` | Fundamentaldaten, Analysten, Insider, Termine; Kurse 1 Jahr täglich, Wochen, 10 Jahre monatlich; Saisonmuster bis 20 Jahre |
| `app/data/strategie.json` | `updater/strategie.py` | Favoriten Schweiz, Welt, Schwellenländer (je 10) |
| `app/data/wetten.json` | `updater/wetten.py` | Wetten B und C, Kalendereffekte, Notenbank-Termine, Rückrechnungen, Bilanz |
| `app/data/kurse.json` | `updater/kurse.py` | Schlusskurse aller Titel (Yahoo spark), danach `wetten.auswerten()` |
| `app/data/themen-etfs.json` | `updater/themen_etfs.py` aus `config/themen-etfs.json` | Themen-ETFs je Megathema mit SIX-Linien (justETF-Kennzahlen, SIX-Referenzdaten), quartalsweise |
| `app/data/themen-aktien.json` | `updater/themen_aktien.py` (wöchentlich, ohne Netzwerk) | Aktien je Megathema, CH und übrige, mit Land, Region, Themenbezug |
| `config/rotation.json`, `config/termine.json` | von Hand | Sektor-/Länder-ETFs mit US-Proxy; Notenbank- und Feiertagstermine mit Quellen |

Grosse Zwischenstände (volle Saisonstatistik, Ereignislisten der Rückrechnung) liegen im Cache `updater/cache/v3/` und werden nicht veröffentlicht.

## Routinen

```
# Montag (Universum, Kennzahlen, Favoriten, 5 neue C-Wetten, Kurse, Prüfung, Push)
cd /workspace/anlageideen && python3 updater/woechentlich.py
# Optionen: --ohne-push, --ohne-x, --ohne-themen

# Monatlich, idealerweise in den letzten Tagen des Vormonats (5 neue B-Wetten für den Folgemonat;
# bis zum 7. eines Monats für den laufenden Monat)
cd /workspace/anlageideen && python3 updater/monatlich.py
```

Themen-ETFs (quartalsweise): `python3 updater/themen_etfs.py --entdecken` (neue Fonds auf den justETF-Themenseiten finden, dann in `config/themen-etfs.json` eintragen), danach `python3 updater/themen_etfs.py` und `python3 updater/kurse.py`.

Einzelschritte: `python3 updater/wetten.py neu-c [--ersetzen]`, `python3 updater/wetten.py neu-b [--monat JJJJ-MM] [--ersetzen]`, `python3 updater/wetten.py auswerten`, `python3 updater/pruefen.py`.
Täglich wertet die GitHub Action (`pages.yml`, Mo–Fr 22:15 UTC) die Wetten mit den neuen Schlusskursen aus.

## Regeln der Wetten

- **Kaufen** ist erfolgreich, wenn ein Schlusskurs das Kursziel erreicht, bevor er den Stopp erreicht, oder wenn der Schlusskurs am Ausstiegsdatum über dem Einstieg liegt.
- **Meiden** ist erfolgreich, wenn ein Schlusskurs das tiefere Kursziel erreicht, bevor er den (höheren) Stopp erreicht, oder wenn der Schlusskurs am Ausstiegsdatum unter dem Einstieg liegt. Meiden heisst nicht kaufen oder nicht aufstocken, keine Short-Position.
- Massgebend sind Schlusskurse in Handelswährung (Yahoo Finance); Kursbewegungen während des Tages zählen nicht.
- **B:** Einstieg zum Schlusskurs am letzten Handelstag des Vormonats, Ausstieg am letzten Werktag des Monats. Ziel = mittlere Rendite der positiven Jahre (2–15 %), Stopp = 1.5 × mittlerer Verlust der negativen Jahre (4–20 %). Auswahl nach der unteren Grenze des Wilson-Konfidenzintervalls der Trefferquote, mit Streuung (Rotations-ETF, Schwellenland, Schweiz, Meiden-Fall).
- **C:** Einstieg zum letzten Schlusskurs bei Erstellung, Ausstieg am Freitag der Folgewoche (Feiertage berücksichtigt). Ziel = 1.5 ×, Stopp = 1 × die übliche Schwankung über die Haltedauer. Je Signalart höchstens eine Wette, höchstens zwei je Region. Trefferquote = Rückrechnung des Signals über das ganze Universum der letzten 12 Monate (10 Handelstage).

## Qualitätssicherung

- `node tests/modell.test.mjs` (in der Action), `python3 updater/pruefen.py` (in der Action und den Routinen).
- `python3 tests/v3_e2e.py` lokal: alle Seiten (inkl. D) bei 390/768/1366 px, vier Regler, Migration 3.0 → 3.1, Bereich D (Auswahl, Mindesttranche, fünf Gruppen), axe ohne Verstösse, kein horizontales Überlaufen, Touch-Ziele ≥ 44 px, Weiterleitungen, Regler, Suche, Abschalten der Spiel-Elemente.

## Grenzen

- Yahoo Finance ist inoffiziell. Die Analysten-Historie dort ist verzögert; aktuelle Hoch- und Herabstufungen kommen deshalb aus Schlagzeilen (Google News) mit eindeutiger Namenszuordnung.
- openinsider war nicht erreichbar; US-Insider über Yahoo (SEC Form 4). Schweizer Management-Transaktionen über SIX Exchange Regulation (ohne Vergütungsfälle).
- Abu Dhabi und die Philippinen fehlen bei Yahoo (22 ACWI-Titel ohne Kurs).
- Die SPI-Liste ist eine Näherung (an der SIX primärkotierte Aktien).
- SIX-Kurse sind bei Yahoo teils einen Tag verzögert.
- Viele kurzfristige Signale liegen nahe bei 50 % Trefferquote – das zeigt die App offen.
- X-Posts fliessen nur ein, wenn sie für die Woche importiert wurden.
- Impressum: Postadresse und E-Mail sind noch Platzhalter.
- D: An der SIX haben die meisten Themen-ETFs nur eine Handelslinie (CHF oder USD); «ETF übrige» ist deshalb oft leer. Für Antibiotika-Resistenzen gibt es keinen ETF; für Nahrung gibt es nur kleine Fonds, für Raumfahrt, Alterung und Quantencomputing höchstens einen bis zwei Fonds über 200 Mio. CHF.
- D: Die Aktienlisten beruhen auf redaktionellen Pools je Thema (`config/themen.json`), nicht auf einer automatischen Branchen-Zuordnung. Pool-Titel, die weder im Universum noch in der Themenanalyse sind, entfallen (in `themen-aktien.json` unter `ohneDaten`). Titel ausserhalb des Universums (z. B. ADR-Linien wie TSM statt 2330.TW) stehen gekennzeichnet dabei.
- D: Die Handelbarkeit der Themen-ETFs bei Saxo und Swissquote ist nicht einzeln geprüft (SIX-Kotierung als Näherung).
