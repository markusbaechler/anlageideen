# Version 4.0.0 (16.12.2026): vier Reiter, ein Regler, keine Einzeltitel

Auslöser: Review von Markus (Logik/Struktur 5.5/10): B/C mit Reglern und zwei Reitern, aber nur «nichts zu tun»; Lagebild auf mehrere Seiten verteilt;
widersprüchliche Titel auf der Startseite; «kaufen oder verkaufen» obwohl nichts verkauft wird; doppelter Hinweis; Buchstaben A–D; Fachjargon;
Favoriten in A und die Megathemen nie streng getestet.

## Struktur

- **Woche** (`#/`): ohne Profil genau eine Aufgabe «Profil bestimmen». Mit Profil eine Liste (Sparplan Kern, Erstkäufe Kern und Megathemen,
  Jahrescheck in der Woche des ersten SIX-Handelstags) oder «Diese Woche nichts zu tun» mit dem nächsten Schritt und Datum. Erledigt wandert nach unten.
- **Portfolio** (`#/portfolio`, `/kern`, `/megathemen(/id)`): ein Regler Kern ↔ Megathemen, Vermögen, Mindesttranche; Kern (ETFs nach Profil, Sparplan);
  Megathemen (18 Themen, je ein ETF, «bewusste Wette, nicht statistisch belegt»).
- **Lage** (`#/lage`, `/details`, `/teuerung`): drei Ampeln (Konjunktur & Zinsen, Trend, Teuerungsschutz), Details mit Stand, Hinweis auf analyse36.
- **Mehr** (`#/mehr`): Profil, Bilanz der alten Wetten, Sicherungscode, Methodik, Datenschutz, Version.
- Alte Links leiten weiter (`#/a…`, `#/b`, `#/c`, `#/d…`, `#/lagebild`, `#/beobachtung`, `#/aufteilung`, …).

## Datenmodell und Migration

`anlageideen:aufteilung` behält die Felder `a` (Kern) und `d` (Megathemen); `b` und `c` sind immer 0. `aufteilungNormal` legt einen alten Anteil
in B und C in den Kern (z. B. 60/15/15/10 → Kern 90, Megathemen 10). Gilt auch für Sicherungscodes aus 3.x. Neue Nutzer: 90/10.

## analyse37: strenger Test der Einzeltitel-Favoriten

Dateien: `/workspace/anlageideen-work/analyse37_daten.py`, `analyse37.py`, `analyse37_ergebnis.json` (nicht im Repo).
Punkt-in-Zeit nachgebaut für US-Titel mit SEC-XBRL-Kennzahlen (Frames API) und Yahoo-Monatskursen: Score Qualität 30 (ROE, operative Marge),
Wachstum 20 (Umsatz), Bewertung 20 (KGV), Bilanz 10 (Verschuldung); Analysten-Teil (20) und Forward-KGV nicht verfügbar. Max. 3 je Sektor,
jährlich Ende April neu, gleich gewichtet, in CHF, 0.7 % Kosten je Seite (Stress 1 %). Auswahl 2010-05 bis 2014-12, Test 2015-01 bis 2026-11, Newey-West-t.
Vorher festgelegtes Kriterium: Mehrertrag gegenüber dem (survivorship-verzerrten) Titelkreis nach Kosten mit t ≥ 2. Keine der 12 Varianten erfüllt es
(nahe Regel 10 Titel −2.9 % p. a., t −0.55; beste 10er-Variante +4.6 % p. a., t 1.38). Der scheinbare Vorsprung gegenüber dem ACWI in CHF stammt aus dem
Survivorship-Bias des heutigen Titelkreises (gleich gewichtet +7.9 % p. a. über ACWI). Schweiz, Schwellenländer und Analysten nicht testbar. → entfernt.

## Routinen

Unverändert aufrufen: täglich `kurse.py` (Action), Montag `woechentlich.py` (jetzt ohne Schritt «Favoriten A»), monatlich `monatlich.py`.
