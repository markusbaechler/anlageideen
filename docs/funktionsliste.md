> **Hinweis:** Diese Funktionsliste beschreibt Version 2.0. Für Version 3.0 siehe [neustart-v3.md](neustart-v3.md).

# Funktionsliste – Umbau 2.0 (mobile first)

Zweck: Beim Umbau auf die neue Struktur (Start · Themen · Portfolio · Mehr) darf keine Funktion verloren gehen.
Rückfallpunkt vor dem Umbau: Tag `v1.11.0-vor-ux` (Commit b612789).

Legende Test: S = tests/smoke.py, T = tests/themen_e2e.py, P = tests/portfolio_e2e.py, U = tests/ux_e2e.py (neu, 390/768/1366 px), N = Node-Tests.

| # | Funktion | bisher (1.11) | neu (2.0) | Test |
|---|----------|---------------|-----------|------|
| 1 | Profil-Quiz (5 Karten, Wischen, Zurück) | #/genius → #/profil/quiz | Start (neu) → «Los geht's» → #/profil/quiz → direkt Ergebnis auf Start | S, U |
| 2 | Profil ansehen, einzelne Antworten ändern, neu bestimmen, Abbrechen | #/profil | #/profil (Profil-Chip auf Start, Mehr → Mein Profil) | S |
| 3 | Modell-Allokation (Donut Aktien/Obli/Gold/Liquidität) | #/anlage oben | Start: Hauptaussage | S, U |
| 4 | Variante A (Einzeltitel) / B (nur ETFs) | Tabs unter #/anlage | Anpassen-Sheet «Umsetzung» + Zusammenfassung auf Start | S, U |
| 5 | Anlagebetrag CHF | #/anlage | Anpassen-Sheet | U |
| 6 | Mindesttranche je Position (Std. CHF 5'000) | #/anlage | Anpassen-Sheet | U, N |
| 7 | Einzeltitel-Anteil an den Aktien (Regler) | Variante A | Anpassen-Sheet | U |
| 8 | Regionengewichtung: neutral / persönliche Sicht, Regler, Name, Zurücksetzen | Box in #/anlage | Anpassen-Sheet «Regionen» | S, U |
| 9 | Heimmarkt Schweiz (Regler) | #/anlage | Anpassen-Sheet «Regionen» | U |
| 10 | Megathemen-Satellit: Themen wählen, gewichten, Anteil, leeren | Block in #/anlage | Anpassen-Sheet «Megathemen» | S, U |
| 11 | Live-Vorschau der Allokation | in der Regionen-Box | oben im Anpassen-Sheet (immer sichtbar) | U |
| 12 | Grafiken: Asset Allocation, Währungen, Länder, Branchen, Megathemen + Tabelle | #/anlage | Start → Aufklapper «Grafiken» | S |
| 13 | Positionen mit Detail-Links (Aktie/ETF), Tranche-Hinweis, Satellit-Liste | #/anlage | Start → Aufklapper «Positionen» | S |
| 14 | Aktien nach Regionen (Balken, MSCI, Konsens) | #/anlage | Start → Aufklapper «Regionen» | S |
| 15 | Methodik des Modells | Aufklapper in #/anlage | Start → Aufklapper «So entsteht das Modell» | – |
| 16 | Risikohinweis beim Modell und Vergleich | 2× auf #/anlage | 1× kompakt auf Start, beim Vergleich | U |
| 17 | ETF-Detail (Kurs, Kennzahlen, Swissquote/Saxo, Wechselkosten, Zusammensetzung) | #/anlage/etf/… | gleiche Route als Vollbild-Sheet | S |
| 18 | 18 Megathemen mit Bewertung, Filter | #/themen | #/themen Kartenliste mit klarer Bewertung | T, U |
| 19 | Thema: Einschätzung, Treiber/Risiken, Kategorien (Leader, Rising Stars, Kursverlierer, Schweiz), Regel | #/thema/… | #/thema/… Segment für Kategorien, Einschätzung aufklappbar | T, U |
| 20 | Titelzeile (Name, Signal, Score, Kurs) | Liste | Zeile: Name, Signal, Potenzial | T |
| 21 | Titel-Detail: Fazit, Kurs, Fundamental, Analysten, Gerüchte (Medien, X, Insider, Grossanleger) | #/titel/… Tabs | Vollbild-Sheet, Sektionen Überblick · Kurs · Fundament · Analysten · Gerüchte | S, T, U |
| 22 | Titel in mehreren Themen («Auch in»), Umleitung bei Themenwechsel | #/titel | unverändert | T |
| 23 | Suche (Titel/ETF) | nur in «Mein Portfolio» | globale Suche (Lupe oben, Taste «/»): Themen, Titel, ETFs; in Portfolio weiter zum Hinzufügen | U, P |
| 24 | Mein Portfolio erfassen (Suche, freie Eingabe, Konto, % / CHF, Aktionen) | #/portfolio | #/portfolio, Schritt 1 | P, U |
| 25 | Wunschliste (öffentliche Notiz/Issue-Text) | #/portfolio | unverändert | P |
| 26 | Vergleich mit Muster: Gesamtnote, Datenlücke, Abweichungen, Bereiche, Methodik | #/portfolio/vergleich | Schritt 2: Note zuerst, Bereiche aufklappbar | P, U |
| 27 | Export / Import (JSON) | #/info | Mehr → «Daten sichern» | U |
| 28 | Gamification-Schalter, Fortschritt, Abzeichen | #/info, Start | Mehr → «Darstellung»; Fortschritt dezent auf Start/Themen (nur wenn an) | U |
| 29 | Zurücksetzen (Profil, Sicht, Fortschritt) | #/info | Mehr → «Zurücksetzen» | – |
| 30 | Methodik, Quellen, Aktualität | #/info | Mehr → «Methodik und Quellen» (#/info) | U |
| 31 | Datenschutz, Impressum | #/datenschutz, #/impressum | Mehr → Links (Routen gleich) | U |
| 32 | Fehlerseiten (offline, nicht gefunden, 404) | Router | unverändert | – |
| 33 | Scroll-Position bei Zurück | Router | unverändert | U |
| 34 | Alte Links (#/genius, #/anlage, #/genius/ergebnis) | – | leiten weiter auf Start | U |

## Abgleich beim Abschluss (14.12.2026, v2.0.0)

Alle 34 Punkte geprüft (Code, `tests/ux_e2e.py` bei 390/768/1366 px, `smoke.py`, `themen_e2e.py`, `portfolio_e2e.py`, Node-Tests, `updater/pruefen.py`). Nichts entfernt.

| # | Status | Wo jetzt / Hinweis |
|---|--------|--------------------|
| 1 | ✓ | Start ohne Profil: «Los geht's» → #/profil/quiz (Vollbild) → Ergebnis direkt auf Start |
| 2 | ✓ | #/profil über Profil-Chip auf Start oder Mehr → «Mein Profil»; Antworten ändern, neu bestimmen, Abbrechen |
| 3 | ✓ | Start: Donut und Aufteilung als Hauptaussage |
| 4 | ✓ | Anpassen-Sheet → «Umsetzung» (Mit Einzeltiteln / Nur ETFs); aktuelle Wahl als Chip auf Start |
| 5 | ✓ | Anpassen-Sheet → «Betrag und Mindesttranche» |
| 6 | ✓ | Anpassen-Sheet → «Betrag und Mindesttranche», Standard CHF 5'000 |
| 7 | ✓ | Anpassen-Sheet → «Umsetzung» (Regler, nur bei Einzeltiteln) |
| 8 | ✓ | Anpassen-Sheet → «Regionen» (neutral / persönliche Sicht, Regler, Name, Wiederherstellen) |
| 9 | ✓ | Anpassen-Sheet → «Regionen» (Regler Heimmarkt Schweiz) |
| 10 | ✓ | Anpassen-Sheet → «Megathemen» (wählen, gewichten, Anteil, leeren) |
| 11 | ✓ | Anpassen-Sheet: Vorschau oben, bleibt beim Scrollen sichtbar |
| 12 | ✓ | Start → Aufklapper «Grafiken» inkl. Tabelle aller Werte |
| 13 | ✓ | Start → Aufklapper «Positionen» inkl. Detail-Links, Tranchen-Hinweis, Satellit |
| 14 | ✓ | Start → Aufklapper «Aktien nach Regionen» |
| 15 | ✓ | Start → Aufklapper «So entsteht das Modell» |
| 16 | ✓ | Start: 1× kompakt; Vergleich: unverändert |
| 17 | ✓ | #/anlage/etf/… als Vollbild mit Zurück-Leiste |
| 18 | ✓ | #/themen: Kartenliste mit Bewertung, Filter «Alle» / «Attraktiv» |
| 19 | ✓ | #/thema/…: Einschätzung aufklappbar, Kategorien als Segment |
| 20 | ✓ | Titelzeile: Name, Signal, Potenzial |
| 21 | ✓ | Vollbild mit Sektionen Überblick · Kurs · Fundament · Analysten · Gerüchte |
| 22 | ✓ | «Auch in» und Umleitung unverändert |
| 23 | ✓ | Lupe oben (Taste «/»): Themen, Titel, ETFs; Portfolio-Suche zum Hinzufügen bleibt |
| 24 | ✓ | #/portfolio, Schritt «1 Erfassen» (Suche, freie Eingabe, Konto, % / CHF) |
| 25 | ✓ | Wunschliste unter #/portfolio |
| 26 | ✓ | Schritt «2 Vergleichen»: Note zuerst, Musterwahl und Bereiche aufklappbar |
| 27 | ✓ | Mehr → «Daten sichern» (Export / Import) |
| 28 | ✓ | Mehr → «Darstellung»; Fortschritt als dezente Zeile auf Start/Themen |
| 29 | ✓ | Mehr → Aufklapper «Zurücksetzen» |
| 30 | ✓ | Mehr → «Methodik und Quellen» (#/info) |
| 31 | ✓ | Mehr → Datenschutz / Impressum (auch Fusszeile) |
| 32 | ✓ | Fehlerseiten unverändert (Text verweist auf Suche) |
| 33 | ✓ | Scroll-Position bei Zurück unverändert (ux_e2e: identisch) |
| 34 | ✓ | #/genius, #/genius/ergebnis, #/anlage → Start (ohne Profil: #/genius → Quiz) |

Ergänzung: Der frühere Tab «Mein Portfolio vergleichen» beim Modell ist jetzt die Karte «Nächster Schritt» auf Start.

## Ergänzungen 3.3.0 (15.12.2026)

- Mehr: Sicherungscode (kopieren, prüfen, übernehmen), Methodik, Version und Datenstand, «Private Nutzung» statt Impressum.
- Wette: Karte «Analysten» (Konsens, Kursziel, letzte Änderungen mit Haus und Datum), X-Stimmung (gekennzeichnet, nicht eingerechnet), Insider mit Funktion und SEC-Link.
- Überall: Abzeichen «Kurs vom …», wenn ein Kurs älter als 2 Handelstage ist.
