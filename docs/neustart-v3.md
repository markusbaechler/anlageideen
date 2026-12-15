# Neustart Version 3.0 (15.12.2026)

Die App «Anlageideen» wurde von Grund auf neu gebaut und ersetzt Version 2.0 unter derselben Adresse.
Sicherung des alten Stands: Git-Tag `v2.0.0-vor-neustart`.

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

Untere Leiste: Übersicht · A · B · C · Mehr, dazu die Suche (Lupe oder Taste «/») über Aktien, ETFs, ISIN, Themen und Wetten.

| Route | Inhalt |
| --- | --- |
| `#/` | Übersicht mit den drei Töpfen, Bilanz, Fortschritt |
| `#/aufteilung` | Vermögen, Regler A/B/C, Mindesttranche |
| `#/a`, `#/a/sparplan`, `#/a/favoriten`, `#/a/themen` | Topf A |
| `#/b[/JJJJ-MM]`, `#/c[/JJJJ-Www]` | Wetten B und C (frühere Perioden über die Periode) |
| `#/wette/<id>` | Wette im Detail |
| `#/bilanz` | Track Record und Erfolgsregeln |
| `#/titel/<symbol>`, `#/etf/<symbol>`, `#/thema/<id>` | Details |
| `#/mehr`, `#/profil`, `#/profil/quiz`, `#/methodik`, `#/datenschutz`, `#/impressum` | Mehr |

Alte Links leiten weiter: `#/genius`, `#/anlage` → `#/a`; `#/themen` → `#/a/themen`; `#/portfolio…` → `#/aufteilung`; `#/anlage|portfolio/aktie/<thema>/<sym>` und `#/titel/<thema>/<sym>` → `#/titel/<sym>`; `#/anlage|portfolio/etf/<t>` → `#/etf/<t>.SW`; `#/info` → `#/methodik`; `#/start` → `#/`.

## Daten und Skripte

| Datei | Erzeugt von | Inhalt |
| --- | --- | --- |
| `app/data/universum.json` | `updater/universum.py` | Titel (Symbol, Name, Land, Region, Sektor, ACWI-Gewicht), ETFs, Abdeckung |
| `app/data/kennzahlen.json`, `info/<sym>.json`, `charts/<sym>.json`, `saison-rotation.json` | `updater/marktdaten.py` | Fundamentaldaten, Analysten, Insider, Termine; Kurse 1 Jahr täglich, Wochen, 10 Jahre monatlich; Saisonmuster bis 20 Jahre |
| `app/data/strategie.json` | `updater/strategie.py` | Favoriten Schweiz, Welt, Schwellenländer (je 10) |
| `app/data/wetten.json` | `updater/wetten.py` | Wetten B und C, Kalendereffekte, Notenbank-Termine, Rückrechnungen, Bilanz |
| `app/data/kurse.json` | `updater/kurse.py` | Schlusskurse aller Titel (Yahoo spark), danach `wetten.auswerten()` |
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
- `python3 tests/v3_e2e.py` lokal: alle Seiten bei 390/768/1366 px, axe ohne Verstösse, kein horizontales Überlaufen, Touch-Ziele ≥ 44 px, Weiterleitungen, Regler, Suche, Abschalten der Spiel-Elemente.

## Grenzen

- Yahoo Finance ist inoffiziell. Die Analysten-Historie dort ist verzögert; aktuelle Hoch- und Herabstufungen kommen deshalb aus Schlagzeilen (Google News) mit eindeutiger Namenszuordnung.
- openinsider war nicht erreichbar; US-Insider über Yahoo (SEC Form 4). Schweizer Management-Transaktionen über SIX Exchange Regulation (ohne Vergütungsfälle).
- Abu Dhabi und die Philippinen fehlen bei Yahoo (22 ACWI-Titel ohne Kurs).
- Die SPI-Liste ist eine Näherung (an der SIX primärkotierte Aktien).
- SIX-Kurse sind bei Yahoo teils einen Tag verzögert.
- Viele kurzfristige Signale liegen nahe bei 50 % Trefferquote – das zeigt die App offen.
- X-Posts fliessen nur ein, wenn sie für die Woche importiert wurden.
- Impressum: Postadresse und E-Mail sind noch Platzhalter.
