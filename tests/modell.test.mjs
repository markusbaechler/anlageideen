// Rechentest 3.1: node tests/modell.test.mjs – Aufteilung A/B/C/D, Modellportfolio A (ohne Megathemen), Sparplan, Wetten-Beträge,
// Bereich D (ETF-Vorschlag, Mindesttranche), Daten-Schema.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil, anlageklassen } from "../app/js/genius.js";
import { AUFTEILUNG_STD, TOEPFE, SCHRITT, anteilSetzen, anteilSchritt, aufteilungNormal, betraege, wettenBetraege, modellA, sparplan, wetteStatus, etfVorschlag, themenBetraege } from "../app/js/modell.js";
import { clampTranche } from "../app/js/tranchen.js";
import { isoWoche, wochenAktionen, naechsterTermin, sparDatum, naechsteSparung, naechsterHandelstag, ostern, feiertage, handelstageNach, kursVeraltet, istHandelstag } from "../app/js/woche.js";
import { codeErstellen, codeLesen, PRUEFER, pruefsumme } from "../app/js/sicherung.js";
import { grundFavorit, grundThema, unbelegt, werteIn, zahlenIn } from "../app/js/grund.js";

const j = (f) => JSON.parse(readFileSync(new URL("../app/data/" + f, import.meta.url)));
const haus = j("hausmeinung.json"), eu = j("etf-universum.json"), st = j("strategie.json"), th = j("themen.json"), te = j("themen-etfs.json");
const ta = j("themen-aktien.json");
const uni = j("universum.json"), wd = j("wetten.json"), cfg = readFileSync(new URL("../app/js/config.js", import.meta.url), "utf8");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// Version
ok(/version:\s*"3\.5\.0"/.test(cfg), "config.js Version 3.5.0");

// Aufteilung: vier Töpfe, Summe immer 100, Regler verschiebt die anderen proportional
const summe = (x) => TOEPFE.reduce((s, k) => s + x[k], 0);
ok(TOEPFE.join() === "a,b,c,d", "vier Töpfe A–D");
let a = aufteilungNormal({});
ok(summe(a) === 100 && a.d === 10 && a.a === 90 && a.b === 0 && a.c === 0 && a.vermoegen === AUFTEILUNG_STD.vermoegen, "Standard-Aufteilung 90/0/0/10 (seit 3.5)");
for (const [k, v] of [["a", 50], ["b", 0], ["c", 100], ["d", 35], ["a", 33], ["b", 77], ["d", 0], ["d", 100]]) { a = anteilSetzen(a, k, v); ok(summe(a) === 100 && a[k] === Math.round(v / 5) * 5 && TOEPFE.every((x) => a[x] >= 0 && a[x] % 5 === 0), "Summe 100, 5-%-Raster nach " + k + "=" + v); }
ok(SCHRITT === 5, "Schrittweite 5 %");
// 3.1.1: Regler rasten auf 5 % ein, auch die übrigen Töpfe; gespeicherte Werte ausserhalb des Rasters bleiben bis zur nächsten Änderung
a = anteilSetzen({ a: 70, b: 10, c: 10, d: 10 }, "b", 37); ok(a.b === 35 && summe(a) === 100 && TOEPFE.every((k) => a[k] % 5 === 0), "37 rastet auf 35 ein, übrige im 5-%-Raster");
a = anteilSetzen({ a: 33, b: 33, c: 17, d: 17 }, "c", 20); ok(a.c === 20 && summe(a) === 100 && a.a % 5 === 0 && a.b % 5 === 0 && a.d % 5 === 0, "Änderung bringt alte Werte ins 5-%-Raster");
const altRaster = aufteilungNormal({ vermoegen: 100000, a: 33, b: 33, c: 17, d: 17 });
ok(altRaster.a === 33 && altRaster.b === 33 && altRaster.c === 17 && altRaster.d === 17, "gespeicherte Werte ausserhalb des Rasters bleiben beim Laden");
a = anteilSchritt(altRaster, "a", 1); ok(a.a === 35 && summe(a) === 100, "+5 von 33 → 35");
a = anteilSchritt(altRaster, "b", -1); ok(a.b === 30 && summe(a) === 100, "−5 von 33 → 30");
a = anteilSchritt({ a: 70, b: 10, c: 10, d: 10 }, "d", 1); ok(a.d === 15 && a.a === 65 && a.b === 10 && a.c === 10, "+5 auf D nimmt 5 von A");
a = anteilSchritt({ a: 70, b: 10, c: 10, d: 10 }, "b", -1); ok(a.b === 5 && summe(a) === 100 && TOEPFE.every((k) => a[k] % 5 === 0), "−5 auf B, Summe 100, Raster");
a = anteilSchritt({ a: 0, b: 50, c: 50, d: 0 }, "a", -1); ok(a.a === 0 && a.b === 50 && a.c === 50, "− bei 0 % ändert nichts");
a = anteilSchritt({ a: 100, b: 0, c: 0, d: 0 }, "a", 1); ok(a.a === 100, "+ bei 100 % ändert nichts");
a = anteilSchritt({ a: 100, b: 0, c: 0, d: 0 }, "b", 1); ok(a.b === 5 && a.a === 95, "+ auf B nimmt von A");
for (let v = 0; v <= 100; v += 5) for (const k of TOEPFE) { const x = anteilSetzen({ a: 45, b: 25, c: 20, d: 10 }, k, v); ok(summe(x) === 100 && x[k] === v && TOEPFE.every((q) => x[q] % 5 === 0 && x[q] >= 0), "Raster " + k + "=" + v); }
a = anteilSetzen({ ...AUFTEILUNG_STD, a: 100, b: 0, c: 0, d: 0 }, "a", 61); ok(summe(a) === 100 && a.a === 60 && a.b + a.c + a.d === 40 && Math.max(a.b, a.c, a.d) - Math.min(a.b, a.c, a.d) <= 5 && TOEPFE.every((k) => a[k] % 5 === 0), "bei 0/0/0 zu gleichen Teilen (5-%-Raster)");
a = anteilSetzen({ ...AUFTEILUNG_STD, a: 60, b: 20, c: 20, d: 0 }, "d", 20); ok(a.a === 50 && a.b === 15 && a.c === 15 && a.d === 20, "D nimmt proportional von A/B/C (5-%-Raster)");
// Migration: Stand aus 3.0 (drei Töpfe) behält seine Aufteilung, D startet bei 0 %
const alt = aufteilungNormal({ vermoegen: 50000, a: 80, b: 10, c: 10, tranche: 5000 });
ok(alt.a === 80 && alt.b === 10 && alt.c === 10 && alt.d === 0 && summe(alt) === 100, "Migration 3.0 → 3.1: D = 0 %");
ok(summe(aufteilungNormal({ a: 50, b: 50, c: 50, d: 50 })) === 100, "kaputter Stand wird repariert");
const bt = betraege({ ...AUFTEILUNG_STD, vermoegen: 200000, a: 60, b: 20, c: 10, d: 10 });
ok(bt.a === 120000 && bt.b === 40000 && bt.c === 20000 && bt.d === 20000, "CHF-Beträge je Topf inkl. D");
ok(clampTranche(-5) >= 0 && clampTranche("7000") === 7000, "Mindesttranche begrenzt");

// Wetten-Beträge: Mindesttranche, Meiden ohne Geld
const ws = [{ id: "1", richtung: "kaufen", trefferquote: { wert: 90 } }, { id: "2", richtung: "kaufen", trefferquote: { wert: 60 } }, { id: "3", richtung: "meiden", trefferquote: { wert: 80 } }, { id: "4", richtung: "kaufen", trefferquote: { wert: 70 } }];
let w = wettenBetraege(ws, 10000, 5000);
ok(w.n === 2 && w.proWette["1"].chf === 5000 && w.proWette["4"].chf === 5000 && w.proWette["2"].chf === 0 && w.proWette["3"].chf === 0, "nur 2 Tranchen, beste Trefferquote zuerst, Meiden 0");
w = wettenBetraege(ws, 4000, 5000); ok(w.n === 0, "zu wenig Budget: keine Position");
w = wettenBetraege(ws, 30000, 5000); ok(w.n === 3 && Math.abs(w.jeWette - 10000) < 1e-6, "Budget gleichmässig auf alle Kaufen-Wetten");
ok(wetteStatus({ status: "abgeschlossen", ergebnis: { erfolg: true } }).txt === "Erfolg", "Status Erfolg");

// Modellportfolio A für drei Profile
const ctx = { haus, etfs: eu.etfs, favoriten: st.favoriten };
for (const ant of [{ ziel: 0, horizont: 0, reaktion: 0, erfahrung: 0, einzeltitel: 0 }, { ziel: 2, horizont: 2, reaktion: 2, erfahrung: 2, einzeltitel: 1 }, { ziel: 3, horizont: 3, reaktion: 3, erfahrung: 3, einzeltitel: 3 }]) {
  const p = profil(ant);
  const ak = anlageklassen(haus, p);
  ok(Math.abs(ak.aktien + ak.obli + ak.gold + ak.liq - 100) <= 1, "Anlageklassen = 100");
  for (const betrag of [20000, 80000, 500000]) {
    const m = modellA(ctx, p, betrag, 5000);
    const sumW = m.positionen.reduce((s, x) => s + x.w, 0), sumC = m.positionen.reduce((s, x) => s + x.chf, 0);
    ok(Math.abs(sumW - 100) < 0.6, "Gewichte = 100 (" + p.persona.name + ", " + betrag + "): " + sumW.toFixed(2));
    ok(Math.abs(sumC - betrag) < 50, "CHF = Betrag");
    ok(m.positionen.every((x) => x.chf >= 5000 - 1 || m.positionen.filter((y) => y.klasse === x.klasse).length === 1), "Positionen ≥ Mindesttranche (ausser einzige Position ihrer Anlageklasse)");
    ok(m.positionen.some((x) => x.baustein === "kern" && x.e), "ETF-Kern vorhanden");
    ok(!m.positionen.some((x) => x.baustein === "thema" || x.thema || x.satellit), "A ohne Megathemen");
    const sp = sparplan(m.positionen, 500);
    ok(Math.abs(sp.reduce((s, x) => s + x.chf, 0) - 500) < 1, "Sparplan = 500");
  }
}

// Bereich D: ETF-Vorschlag (CHF-Linie bevorzugt, nur Fonds ≥ 200 Mio. CHF) und Verteilung mit Mindesttranche
const L = (ccy, t) => ({ ccy, ticker: t, s: t + ".SW" });
const fx = [
  { isin: "X1", passung: "passend", kriterienOk: true, groesseChfMio: 900, linien: [L("USD", "AAA")] },
  { isin: "X2", passung: "passend", kriterienOk: true, groesseChfMio: 400, linien: [L("USD", "BBU"), L("CHF", "BBC")] },
  { isin: "X3", passung: "passend", kriterienOk: false, groesseChfMio: 50, linien: [L("CHF", "CCC")] },
  { isin: "X4", passung: "teilweise", kriterienOk: true, groesseChfMio: 5000, linien: [L("CHF", "DDD")] },
];
let v = etfVorschlag(fx); ok(v && v.etf.isin === "X2" && v.linie.ccy === "CHF", "Vorschlag: passend, ≥ 200 Mio., CHF-Linie bevorzugt");
v = etfVorschlag([fx[0]]); ok(v && v.linie.ccy === "USD", "ohne CHF-Linie: USD");
ok(etfVorschlag([fx[2]]) === null, "kleiner Fonds wird nicht vorgeschlagen");
ok(etfVorschlag([]) === null, "ohne ETF kein Vorschlag");
const T = [{ id: "t1", etf: v }, { id: "t2", etf: v }, { id: "t3", etf: null }, { id: "t4", etf: v }];
let d = themenBetraege(T, 30000, 5000);
ok(d.n === 3 && Math.abs(d.jeThema - 10000) < 1e-6 && d.proThema.t3.chf === 0 && d.proThema.t3.grund === "kein-etf", "D gleichmässig, Thema ohne ETF ohne Betrag");
d = themenBetraege(T, 10000, 5000); ok(d.n === 2 && d.proThema.t1.chf === 5000 && d.proThema.t2.chf === 5000 && d.proThema.t4.chf === 0 && d.proThema.t4.grund === "budget", "Mindesttranche: weniger Themen erhalten Geld (Reihenfolge)");
d = themenBetraege(T, 4999, 5000); ok(d.n === 0 && d.jeThema === 0, "zu wenig für eine Tranche: kein Betrag");
d = themenBetraege(T, 12000, 0); ok(d.n === 3 && Math.abs(d.jeThema - 4000) < 1e-6, "ohne Mindesttranche alle Themen mit ETF");
d = themenBetraege([], 50000, 5000); ok(d.n === 0, "keine Themen gewählt");
// Daten D: alle 18 Themen mit fünf Gruppen-Grundlagen, Vorschlags-ETF wo vorhanden
ok(te.schema === 2 && th.themen.length === 18, "themen-etfs.json Schema 2, 18 Themen");
let nVorschlag = 0;
for (const t of th.themen) {
  const x = te.themen[t.id];
  ok(x && Array.isArray(x.etfs), t.id + ": ETF-Liste");
  for (const e of x.etfs) {
    ok(e.isin && e.quelle && e.linien.length && e.linien.every((l) => l.s.endsWith(".SW") && /^[A-Z]{3}$/.test(l.ccy)), t.id + "/" + e.isin + ": ISIN, Quelle, SIX-Linien");
    ok(e.kriterienOk === (e.groesseChfMio != null && e.groesseChfMio >= 200), t.id + "/" + e.isin + ": Kriterium 200 Mio. CHF");
    ok(e.ter == null || (e.ter > 0 && e.ter < 2), t.id + "/" + e.isin + ": TER plausibel");
  }
  if (etfVorschlag(x.etfs)) nVorschlag++;
  const a = ta.themen[t.id];
  ok(a && a.ch.every((y) => y.r === "CH" || y.s.endsWith(".SW")) && a.uebrige.every((y) => !y.s.endsWith(".SW")), t.id + ": Aktien CH/übrige getrennt");
  ok(a.ch.length + a.uebrige.length >= 10, t.id + ": mindestens 10 Aktien");
}
ok(nVorschlag >= 14, "mindestens 14 Themen mit Vorschlags-ETF (" + nVorschlag + ")");

// Universum: breit inkl. Schwellenländer
const ab = uni.abdeckung;
ok(ab.titel >= 2000 && ab.proRegion.EM >= 500 && ab.proRegion.CH >= 150 && ab.etfs >= 50, "Universum breit (" + ab.titel + " Titel, EM " + ab.proRegion.EM + ")");
for (const l of ["China", "Indien", "Taiwan", "Südkorea", "Brasilien"]) ok((ab.schwellenlaender[l] || 0) >= 20, "EM " + l);

// Wetten: Pflichtfelder, Richtung nur Kaufen/Meiden, Ausstieg an Werktag
for (const x of wd.wetten) {
  ok(["kaufen", "meiden"].includes(x.richtung), x.id + " Richtung");
  ok(["B", "C"].includes(x.bereich) && x.ausstieg && x.haltedauer && x.trefferquote && (x.begruendung || []).length && (x.quellen || []).length, x.id + " Pflichtfelder");
  ok(x.zielPct != null && x.stoppPct != null && (x.richtung === "kaufen" ? x.zielPct > 0 && x.stoppPct < 0 : x.zielPct < 0 && x.stoppPct > 0), x.id + " Ziel/Stopp-Richtung");
  const d = new Date(x.ausstieg + "T12:00:00Z").getUTCDay(); ok(d >= 1 && d <= 5, x.id + " Ausstieg an Werktag");
}
ok(wd.regeln?.kaufen && wd.regeln?.meiden, "Erfolgsregeln dokumentiert");

// ---------------------------------------------------------------- 3.2.0 · Woche «Diese Woche zu tun» (feste Daten)
{
  const w51 = isoWoche("2026-12-15");
  ok(w51.kw === 51 && w51.key === "2026-W51" && w51.mo === "2026-12-14" && w51.fr === "2026-12-18", "KW 51: 14.–18.12.2026");
  const w53 = isoWoche("2027-01-01");
  ok(w53.kw === 53 && w53.jahr === 2026 && w53.mo === "2026-12-28" && w53.fr === "2027-01-01", "01.01.2027 gehört zu KW 53/2026");
  ok(isoWoche("2027-01-04").key === "2027-W01" && isoWoche("2026-01-01").key === "2026-W01" && isoWoche("2026-12-20").key === "2026-W51", "ISO-Wochen über den Jahreswechsel");
  ok(naechsterHandelstag("2026-12-25") === "2026-12-28" && naechsterHandelstag("2027-01-01") === "2027-01-04" && naechsterHandelstag("2026-12-15") === "2026-12-15", "Handelstag nach Wochenende/Feiertag");
  ok(sparDatum(2026, 12, 25) === "2026-12-28" && sparDatum(2027, 1, 25) === "2027-01-25" && sparDatum(2027, 2, 31) === "2027-03-01" && sparDatum(2027, 1, 0) === "2027-01-04", "Sparplan-Datum: Tag 1–28, Handelstag");
  ok(naechsteSparung("2026-12-15", 25) === "2026-12-28" && naechsteSparung("2026-12-29", 25) === "2027-01-25", "nächste Sparplan-Ausführung");
  const W = (o) => ({ bereich: "C", periode: "2026-W51", richtung: "kaufen", status: "offen", einstieg: { datum: "2026-12-14", kurs: 100, cur: "USD" }, ziel: 110, stopp: 95, ausstieg: "2026-12-23", ...o });
  const fix = [
    W({ id: "C-neu", symbol: "AAA", name: "Alpha" }),
    W({ id: "C-mei", symbol: "BBB", name: "Beta", richtung: "meiden", ziel: 90, stopp: 105 }),
    W({ id: "C-alt", symbol: "CCC", name: "Gamma", periode: "2026-W50", ausstieg: "2026-12-16" }),
    W({ id: "C-ziel", symbol: "DDD", name: "Delta", periode: "2026-W50", status: "abgeschlossen", ausstieg: "2026-12-16", ergebnis: { art: "ziel", datum: "2026-12-15", erfolg: true, kurs: 110, kursPct: 10 } }),
    W({ id: "C-mzu", symbol: "EEE", name: "Epsilon", periode: "2026-W50", richtung: "meiden", ausstieg: "2026-12-16" }),
    W({ id: "C-vorher", symbol: "FFF", name: "Zeta", periode: "2026-W49", status: "abgeschlossen", ausstieg: "2026-12-09", ergebnis: { art: "ablauf", datum: "2026-12-09", erfolg: false } }),
    { id: "B-jan", bereich: "B", periode: "2027-01", symbol: "GGG", name: "Eta", richtung: "kaufen", status: "geplant", einstieg: { datum: "2026-12-31", kurs: null, cur: "CHF" }, ziel: null, stopp: null, ausstieg: "2027-01-29" },
    { id: "B-jan-m", bereich: "B", periode: "2027-01", symbol: "HHH", name: "Theta", richtung: "meiden", status: "geplant", einstieg: { datum: "2026-12-31", kurs: null, cur: "CHF" }, ausstieg: "2027-01-29" },
  ];
  const kurseFix = { AAA: { p: 101.5, d: "2026-12-14", cur: "USD" }, CCC: { p: 99, d: "2026-12-14", cur: "USD" } };
  const betrag = (w) => ({ "C-neu": 5000, "C-alt": 5000, "C-ziel": 5000, "B-jan": 5000 })[w.id] || 0;
  const erst = [{ key: "erst-D-ki", titel: "KI & Halbleiter", chf: 10000, href: "#/d/ki", bereich: "D" }, { key: "erst-D-leer", titel: "Ohne Betrag", chf: 0, href: "#/d/x", bereich: "D" }];
  let r = wochenAktionen({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, kurse: kurseFix, betrag, spar: { betrag: 500, tag: 25 }, erstkaeufe: erst });
  const ids = r.zeilen.map((z) => z.key);
  ok(JSON.stringify(ids) === JSON.stringify(["zu-C-ziel", "zu-C-alt", "kauf-C-neu", "erst-D-ki"]), "KW 51: Reihenfolge Verkaufen → Kaufen C → Erstkauf, kein Meiden (" + ids.join(",") + ")");
  ok(r.zeilen[0].frist === "2026-12-15" && /Kursziel erreicht/.test(r.zeilen[0].info) && r.zeilen[0].aktion === "Verkaufen", "Ziel erreicht → sofort verkaufen");
  ok(r.zeilen[1].frist === "2026-12-16" && r.zeilen[1].chf === 5000, "Ausstiegsdatum in der Woche → schliessen mit Betrag");
  const kn = r.zeilen[2];
  ok(kn.chf === 5000 && kn.kurs.p === 101.5 && kn.kurs.d === "2026-12-14" && kn.frist === "2026-12-18" && kn.einstieg === 100 && kn.ziel === 110 && kn.stopp === 95, "neue C-Wette: Betrag, Kurs mit Datum, Frist Freitag, Einstieg/Ziel/Stopp");
  ok(!r.zeilen.some((z) => z.aktion === "Meiden") && !r.ohneBudget.some((z) => z.aktion === "Meiden"), "3.4: Meiden ist nie eine Aufgabe");
  ok(!ids.includes("zu-C-mzu") && !ids.some((k) => k.includes("C-vorher")) && !ids.some((k) => k.includes("B-jan")), "kein Schliessen bei Meiden, nichts aus früheren Wochen, B noch nicht");
  ok(!ids.some((k) => k.startsWith("spar")), "Sparplan (28.12.) nicht in KW 51");
  r = wochenAktionen({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, kurse: kurseFix, betrag: (w) => (w.id === "C-neu" ? 0 : betrag(w)) });
  ok(!r.zeilen.some((z) => z.key === "kauf-C-neu") && r.ohneBudget.length === 1 && r.ohneBudget[0].key === "kauf-C-neu", "Kaufen ohne Budget ist keine Zeile, wird separat gezählt");
  ok(r.zeilen.some((z) => z.key === "zu-C-alt"), "Verkaufen bleibt auch ohne Betrag sichtbar");
  r = wochenAktionen({ wettenAktiv: true, heute: "2026-12-29", wetten: fix, kurse: kurseFix, betrag, spar: { betrag: 500, tag: 25 }, erstkaeufe: [] });
  const k53 = r.zeilen.map((z) => z.key);
  ok(k53.includes("kauf-B-jan") && !k53.includes("meiden-B-jan-m") && r.zeilen.find((z) => z.key === "kauf-B-jan").frist === "2026-12-31", "KW 53: saisonale Wetten starten (Einstieg 31.12.), Meiden nicht");
  ok(k53.includes("spar-2026-12") && r.zeilen.find((z) => z.key === "spar-2026-12").frist === "2026-12-28" && r.zeilen.find((z) => z.key === "spar-2026-12").chf === 500, "KW 53: Sparplan 28.12. (25.12. ist Feiertag)");
  ok(k53.indexOf("kauf-B-jan") < k53.indexOf("spar-2026-12"), "KW 53: Kaufen B vor Sparplan");
  r = wochenAktionen({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, kurse: kurseFix, betrag, erstkaeufe: erst, erledigt: new Set(["kauf-C-neu", "erst-D-ki"]) });
  ok(!r.zeilen.some((z) => z.key === "kauf-C-neu") && r.erledigt.length === 2, "erledigte Zeilen wandern nach unten");
  r = wochenAktionen({ wettenAktiv: true, heute: "2027-02-10", wetten: [], spar: { betrag: 500, tag: 25 } });
  ok(r.zeilen.length === 0 && r.naechste && r.naechste.datum === "2027-02-15" && /KW 7/.test(r.naechste.text), "nichts zu tun → nächster Termin (neue C-Wetten KW 7)");
  const nt = naechsterTermin({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, spar: { betrag: 500, tag: 25 } });
  ok(nt.datum === "2026-12-21" , "nächster Termin nach KW 51: 21.12. (" + nt.datum + ")");
  r = wochenAktionen({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, spar: { betrag: 0, tag: 25 }, kurse: kurseFix, betrag });
  ok(r.zeilen.every((z) => z.titel && z.aktion && z.frist && z.href), "jede Zeile hat Titel, Aktion, Frist und Ziel-Link");
  // echte Daten der laufenden Woche
  const ku = j("kurse.json").werte || {};
  const bt0 = betraege(aufteilungNormal({ ...AUFTEILUNG_STD, a: 70, b: 10, c: 10, d: 10 }));
  const perC = wd.wetten.filter((w) => w.bereich === "C" && w.periode === "2026-W51");
  const wbC = wettenBetraege(perC, bt0.c, AUFTEILUNG_STD.tranche);
  r = wochenAktionen({ wettenAktiv: true, heute: "2026-12-15", wetten: wd.wetten, kurse: ku, betrag: (w) => wbC.proWette[w.id]?.chf || 0 });
  ok(r.zeilen.length >= 1 && r.zeilen.every((z) => z.aktion !== "Meiden" && z.chf >= 0), "echte KW 51: " + r.zeilen.length + " Zeilen, kein Meiden");
  ok(r.zeilen.filter((z) => z.kurs).every((z) => z.kurs.p === ku[wd.wetten.find((w) => z.href.endsWith(encodeURIComponent(w.id))).symbol].p), "echte KW 51: Kurse aus kurse.json");
}

// ---------------------------------------------------------------- 3.4.0 · Woche mit Aufteilung B 100 %, Qualitätsfilter
{
  const W = (o) => ({ bereich: "C", periode: "2026-W51", richtung: "kaufen", status: "offen", einstieg: { datum: "2026-12-14", kurs: 100, cur: "USD" }, ziel: 110, stopp: 95, ausstieg: "2026-12-23", ...o });
  const fix = [
    W({ id: "C1", symbol: "AAA", name: "Alpha" }), W({ id: "C2", symbol: "BBB", name: "Beta" }),
    W({ id: "C-mei", symbol: "STL", name: "Stellantis", richtung: "meiden", ziel: 90, stopp: 105 }),
    { id: "B1", bereich: "B", periode: "2027-01", symbol: "GGG", name: "Eta", richtung: "kaufen", status: "geplant", einstieg: { datum: "2026-12-31", kurs: null, cur: "CHF" }, ausstieg: "2027-01-29" },
    { id: "B2", bereich: "B", periode: "2027-01", symbol: "HHH", name: "Theta", richtung: "kaufen", status: "geplant", einstieg: { datum: "2026-12-31", kurs: null, cur: "CHF" }, ausstieg: "2027-01-29" },
  ];
  const betrag = (w) => (w.bereich === "B" ? 50000 : 0);
  const aktiv = { a: 0, b: 100, c: 0, d: 0 };
  const r = wochenAktionen({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, kurse: {}, betrag, spar: null, aktiv });
  ok(r.zeilen.length === 0, "B 100 %: diese Woche nichts zu tun (" + r.zeilen.map((z) => z.key).join(",") + ")");
  ok(r.ohneBudget.length === 2 && r.ohneBudget.every((z) => z.bereich === "C"), "B 100 %: C-Wetten ohne Geld separat (Grund: Bereich C 0 %)");
  ok(r.naechste && r.naechste.typ === "kauf" && r.naechste.datum === "2026-12-31" && r.naechste.posten.length === 2 && r.naechste.posten.every((x) => x.chf === 50000), "nächster Schritt: B-Käufe am 31.12.2026 mit Titeln und Beträgen");
  ok(!/Meiden|Stellantis/.test(JSON.stringify(r)), "Meiden-Wette taucht nicht auf");
  const nt = naechsterTermin({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, betrag, aktiv: { a: 0, b: 0, c: 100, d: 0 } });
  ok(nt && nt.typ === "neuC" && nt.datum === "2026-12-21", "C 100 %: nächster Schritt neue C-Wetten (21.12.)");
  const nt0 = naechsterTermin({ wettenAktiv: true, heute: "2026-12-15", wetten: fix, betrag, aktiv: { a: 100, b: 0, c: 0, d: 0 } });
  ok(nt0 === null, "A 100 % ohne Sparplan: kein Wetten-Termin");
}
{
  const neu = wd.wetten.filter((x) => x.regelwerk === "3.4");
  const proPer = {};
  for (const x of neu) {
    const q = x.qualitaet || {};
    ok(x.richtung === "kaufen", x.id + " 3.4: nur Kaufen");
    ok(q.quote >= 60 && q.n >= q.minN && q.minN >= 20 && q.ev > 0 && q.satz, x.id + " 3.4: Filter (Quote " + q.quote + " %, n " + q.n + ", EV " + q.ev + ")");
    ok(x.zielPct / -x.stoppPct >= 1.99, x.id + " 3.4: Chance-Risiko ≥ 2 : 1");
    ok(x.trefferquote.n === q.n && x.trefferquote.k === q.k, x.id + " 3.4: Trefferquote = Rückrechnung");
    proPer[x.bereich + x.periode] = (proPer[x.bereich + x.periode] || 0) + 1;
  }
  ok(Object.values(proPer).every((n) => n <= 5), "3.4: höchstens 5 je Periode");
  ok(wd.wetten.every((x) => x.regelwerk), "jede Wette mit Regelwerk (alte beschriftet)");
  ok(!wd.wetten.some((x) => x.bereich === "B" && x.periode === "2027-01" && x.regelwerk !== "3.4"), "B Januar 2027 neu nach Regeln 3.4");
}

// ---------------------------------------------------------------- 3.2.0 · Begründungen ohne erfundene Zahlen
{
  ok(JSON.stringify(zahlenIn("Am 08.12.2026 kaufte X 3’500 Aktien für 5.03 Mio. USD, −4.2 % (2383.TW)").zahlen) === JSON.stringify([3500, 5.03, -4.2]), "Zahlen-Erkennung (Tausender, Minus, Ticker ignoriert)");
  ok(unbelegt("Kurs stieg um 7.7 % am 01.02.2026", { zahlen: [7.65], daten: [] }).length === 1, "erfundenes Datum wird erkannt");
  ok(unbelegt("Kurs stieg um 9.9 %", { zahlen: [7.65], daten: [] })[0] === "9.9", "erfundene Zahl wird erkannt");
  const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  let nG = 0;
  for (const w of wd.wetten.filter((x) => ["offen", "geplant"].includes(x.status))) {
    const g = w.begruendung || [];
    ok(g.length >= 2 && g.length <= 3, w.id + ": 2–3 Sätze");
    ok(Array.isArray(w.fakten) && w.fakten.length >= 1, w.id + ": Fakten gespeichert");
    ok((w.begruendungQ || []).length === g.length && w.begruendungQ.every((q) => q === null || (w.quellen[q] && /^https:\/\//.test(w.quellen[q].url))), w.id + ": Quellen je Satz verlinkt");
    ok(w.begruendungQ.some((q) => q !== null), w.id + ": mindestens ein Satz mit Quelle");
    const tq = w.trefferquote || {};
    const jw = (tq.jahre || []).map((x) => x[1]);
    const abg = jw.length ? [med(jw), jw.reduce((s, v) => s + v, 0) / jw.length, tq.n - tq.k] : [];
    const belege = werteIn({ f: w.fakten, tq, e: w.einstieg, a: w.ausstieg });
    for (const satz of g) {
      const u = unbelegt(satz, belege, abg);
      ok(u.length === 0, w.id + ": alle Zahlen belegt (" + u.join(", ") + ") in «" + satz.slice(0, 60) + "…»");
      ok(!/undefined|NaN|null|ß/.test(satz), w.id + ": keine Platzhalter, Schweizer ss");
      nG++;
    }
    ok(!/Gegenargument|Termin der Woche/.test(g.join(" ")), w.id + ": keine alten Formeln");
  }
  ok(nG >= Math.min(20, 2 * wd.wetten.length), "Begründungssätze geprüft: " + nG); // 3.5: nur noch die 5 C-Wetten der KW 51
  // A-Favoriten und D-Themen: nur vorhandene Werte
  const fav = st.favoriten.welt.titel[0];
  const gf = grundFavorit(fav, st.stand);
  ok(gf.length >= 2 && gf.length <= 3 && gf.every((x) => !/undefined|NaN|null/.test(x)), "A-Favorit: 2–3 Sätze");
  ok(gf.every((x) => unbelegt(x, werteIn({ fav, s: st.stand })).length === 0), "A-Favorit: Zahlen aus den Kennzahlen");
  const gl = grundFavorit({ n: "Leer", kz: { roe: null, umsW: undefined, kgvF: null, anz: 0, pot: null }, staerken: [] }, null);
  ok(gl.length === 0, "A-Favorit ohne Daten: kein Satz (keine Füllsätze)");
  const g2 = grundFavorit({ n: "Teil", kz: { roe: 12.3, anz: 7 }, staerken: [] }, "2026-12-14");
  ok(g2.length === 2 && !/Kursziel|KGV|Umsatz/.test(g2.join(" ")), "A-Favorit: fehlende Werte fallen weg");
  for (const t of th.themen) {
    const gt = grundThema(t);
    ok(gt.every((x) => !/undefined|NaN|null/.test(x) && unbelegt(x, werteIn({ e: t.einschaetzung })).length === 0), "D " + t.id + ": Zahlen aus der Themenanalyse");
  }
  ok(grundThema({ name: "Leer" }).length === 0, "D-Thema ohne Daten: kein Satz");
}

// 3.3: bewegliche Feiertage, veraltete Kurse, Sicherungscode, Prüfung gespeicherter Werte, ETF ohne Kurs, Analysten/X in den Wetten
{
  ok(ostern(2026) === "2026-04-05" && ostern(2027) === "2027-03-28" && ostern(2028) === "2028-04-16" && ostern(2019) === "2019-04-21", "Ostern berechnet (2019, 2026–2028)");
  const f27 = feiertage(2027);
  for (const t of ["2027-03-26", "2027-03-29", "2027-05-06", "2027-05-17", "2027-01-01", "2027-08-01", "2027-12-24"]) ok(f27.has(t), "SIX-Feiertag " + t);
  ok(!istHandelstag("2027-03-26") && istHandelstag("2027-03-30"), "Karfreitag kein Handelstag");
  ok(sparDatum(2027, 3, 26) === "2027-03-30", "Sparplan am Karfreitag → Dienstag nach Ostern");
  ok(sparDatum(2027, 5, 6) === "2027-05-07", "Sparplan an Auffahrt → Freitag");
  ok(naechsterHandelstag("2027-05-15") === "2027-05-18", "Pfingstmontag übersprungen");
  ok(sparDatum(2026, 4, 3) === "2026-04-07", "Karfreitag 2026 + Ostermontag übersprungen");
  ok(handelstageNach("2026-12-11", "2026-12-15") === 2 && handelstageNach("2026-12-23", "2026-12-28") === 1, "Handelstage zählen (Wochenende, Weihnachten)");
  ok(!kursVeraltet("2026-12-11", "2026-12-15") && kursVeraltet("2026-12-11", "2026-12-16") && kursVeraltet(null, "2026-12-16"), "Kurs veraltet ab mehr als 2 Handelstagen");
  // Sicherungscode
  const st = { aufteilung: { vermoegen: 250000, a: 60, b: 15, c: 15, d: 10, tranche: 5000, sparplan: 800 }, nutzerprofil: { v: 1, antworten: { ziel: 3, horizont: 2, reaktion: 2, erfahrung: 2, einzeltitel: 1 } },
    themenWahl: ["ki-halbleiter", "<img onerror=x>"], sparTag: 12, erledigt: { "erst-A": "2026-12-15", "x y": "boese" }, spiel3: { an: true, abz: { wette: true }, tage: ["2026-12-15"] } };
  const code = codeErstellen((k) => st[k] ?? null, "2026-12-15");
  ok(/^MB1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/.test(code) && code.length < 2000, "Sicherungscode kompakt");
  const l = codeLesen(code);
  ok(l.ok && l.daten.aufteilung.vermoegen === 250000 && l.daten.sparTag === 12 && l.t === "2026-12-15", "Sicherungscode hin und zurück");
  ok(JSON.stringify(l.daten.themenWahl) === '["ki-halbleiter"]' && !("x y" in l.daten.erledigt), "ungültige Einträge verworfen");
  ok(!codeLesen(code.slice(0, -2) + (code.endsWith("00") ? "11" : "00")).ok, "veränderte Prüfsumme erkannt");
  ok(!codeLesen("MB1." + code.split(".")[1].slice(0, -3) + "." + code.split(".")[2]).ok, "abgeschnittener Code erkannt");
  ok(!codeLesen("").ok && !codeLesen("x".repeat(30000)).ok && !codeLesen("MB2.abc.12345678").ok, "leer, zu lang, falsche Version");
  const fremd = Buffer.from(JSON.stringify({ v: 1, d: { sparTag: 99, aufteilung: "x" } })).toString("base64url");
  ok(!codeLesen("MB1." + fremd + "." + pruefsumme(fremd)).ok, "Code nur mit ungültigen Werten abgelehnt");
  ok(PRUEFER.sparTag(0) === null && PRUEFER.sparTag(28) === 28 && PRUEFER.aufteilung({ a: "70" }) === null && PRUEFER.nutzerprofil({ antworten: { ziel: 99 } }) === null, "Prüfer für gespeicherte Werte");
  // ETF-Linie ohne Kurs wird nicht vorgeschlagen
  const e1 = { name: "A", passung: "passend", kriterienOk: true, groesseChfMio: 900, linien: [{ s: "AAA.SW", ccy: "CHF" }, { s: "AAU.SW", ccy: "USD" }] };
  const e2 = { name: "B", passung: "passend", kriterienOk: true, groesseChfMio: 500, linien: [{ s: "BBB.SW", ccy: "CHF" }] };
  ok(etfVorschlag([e1, e2]).linie.s === "AAA.SW", "ohne Kursfilter wie bisher");
  ok(etfVorschlag([e1, e2], (s) => s !== "AAA.SW").linie.s === "BBB.SW", "CHF-Linie ohne Kurs: anderer Fonds mit CHF-Linie");
  ok(etfVorschlag([e1], (s) => s !== "AAA.SW").linie.s === "AAU.SW", "sonst USD-Linie mit Kurs");
  ok(etfVorschlag([e1], () => false) === null, "keine Linie mit Kurs → kein Vorschlag");
  // Wetten: Analysten strukturiert, Insider/SIX geprüft, X-Stimmung zählt auf, alle Quellen verlinkt
  for (const w of wd.wetten) {
    ok((w.quellen || []).every((q) => /^https:\/\//.test(q.url || "")), w.id + ": jede Quellenzeile verlinkt");
    if (!["offen", "geplant"].includes(w.status)) continue;
    if (w.art === "aktie") ok(w.analysten && Array.isArray(w.analysten.aenderungen) && w.analysten.aenderungen.every((u) => u.d && u.haus) && /^https:\/\//.test(w.analysten.url), w.id + ": Analystendaten mit Haus und Datum");
    const fa = (w.fakten || []).find((f) => f.typ === "analyst");
    if (fa) ok(fa.ersatz === false ? /^https:\/\//.test(fa.url) && !/Schlagzeile/.test(w.begruendung[0]) : /Ersatzquelle/.test(w.begruendung[0]), w.id + ": Analysten-Signal strukturiert oder als Ersatz gekennzeichnet");
    const fi = (w.fakten || []).find((f) => f.typ === "insider");
    if (fi && fi.bestaetigt) ok(fi.kaeufe.every((k) => /sec\.gov/.test(k.url) && k.funktion), w.id + ": Insider bei der SEC geprüft, mit Funktion");
    const fs = (w.fakten || []).find((f) => f.typ === "six");
    if (fs) ok(["1", "2", "unbekannt"].includes(fs.funktion), w.id + ": Funktion der SIX-Meldung bekannt oder «unbekannt»");
    const x = w.xStimmung;
    if (x) ok(x.n === x.positiv + x.negativ + x.neutral && x.posts.every((p) => /^https:\/\/x\.com\//.test(p.url)) && /nicht/.test(x.hinweis), w.id + ": X-Stimmung zählt auf, verlinkt, gekennzeichnet");
  }
  const kj = j("kurse.json");
  ok(Object.values(kj.werte).every((v) => !v.q || v.q === "cnbc"), "Kurse: Herkunft gekennzeichnet");
}
// ---------------------------------------------------------------- 3.5.0 · B und C ohne Wetten, Lagebild, Beobachtungsposten
{
  const W = (o) => ({ bereich: "C", periode: "2026-W51", richtung: "kaufen", status: "offen", einstieg: { datum: "2026-12-14", kurs: 100, cur: "USD" }, ziel: 110, stopp: 95, ausstieg: "2026-12-23", ...o });
  const fix = [W({ id: "C1", symbol: "AAA", name: "Alpha" }), W({ id: "C2", symbol: "BBB", name: "Beta", periode: "2026-W50", ausstieg: "2026-12-16" }),
    W({ id: "C3", symbol: "CCC", name: "Gamma", status: "abgeschlossen", ergebnis: { art: "ziel", datum: "2026-12-15", erfolg: true, kurs: 110, kursPct: 10 } }),
    { id: "B1", bereich: "B", periode: "2027-01", symbol: "GGG", name: "Eta", richtung: "kaufen", status: "geplant", einstieg: { datum: "2026-12-31", kurs: null, cur: "CHF" }, ausstieg: "2027-01-29" }];
  const betrag = () => 50000;
  for (const heute of ["2026-12-15", "2026-12-22", "2026-12-29", "2027-01-05"]) {
    for (const aktiv of [null, { a: 70, b: 10, c: 10, d: 10 }, { a: 0, b: 50, c: 50, d: 0 }]) {
      const r = wochenAktionen({ heute, wetten: fix, kurse: {}, betrag, spar: { betrag: 500, tag: 25 }, erstkaeufe: [], aktiv });
      ok([...r.zeilen, ...r.erledigt, ...r.ohneBudget].every((z) => z.bereich !== "B" && z.bereich !== "C"), "3.5: keine B/C-Aufgabe (" + heute + ", " + JSON.stringify(aktiv) + ")");
      ok(!r.naechste || (r.naechste.bereich !== "B" && r.naechste.bereich !== "C"), "3.5: nächster Schritt nie B/C (" + heute + ")");
    }
  }
  const leer = wochenAktionen({ heute: "2026-12-15", wetten: fix, kurse: {}, betrag, spar: null, erstkaeufe: [], aktiv: { a: 0, b: 50, c: 50, d: 0 } });
  ok(leer.zeilen.length === 0 && leer.naechste === null, "3.5: nur B/C mit Geld → nichts zu tun, kein Termin mit Geld");
  const sp = wochenAktionen({ heute: "2026-12-15", wetten: fix, kurse: {}, betrag, spar: { betrag: 500, tag: 25 }, erstkaeufe: [] });
  ok(sp.zeilen.length === 0 && sp.naechste && sp.naechste.typ === "spar" && sp.naechste.datum === "2026-12-28", "3.5: nichts zu tun → nächster Schritt Sparplan A 28.12.");
  ok(naechsterTermin({ heute: "2026-12-15", wetten: fix, betrag, aktiv: { a: 0, b: 0, c: 100, d: 0 } }) === null, "3.5: C 100 % → kein Termin «neue C-Wetten»");
  const a35 = aufteilungNormal(null);
  ok(a35.a === 90 && a35.b === 0 && a35.c === 0 && a35.d === 10, "3.5: neue Nutzer A 90 / B 0 / C 0 / D 10");
  const alt = aufteilungNormal({ vermoegen: 100000, a: 70, b: 10, c: 10, d: 10, tranche: 5000, sparplan: 500 });
  ok(alt.a === 70 && alt.b === 10 && alt.c === 10, "3.5: gespeicherte Aufteilung bleibt unverändert");
  // Daten: keine B-Wetten Januar 2027, keine neuen Wetten seit 16.12.2026, C KW 51 nach alten Regeln
  ok(!wd.wetten.some((w) => w.bereich === "B" && w.periode === "2027-01"), "3.5: B-Wetten Januar 2027 gestrichen");
  ok(wd.wetten.every((w) => (w.erstellt || "") < "2026-12-16"), "3.5: keine neuen Wetten seit 16.12.2026");
  ok(wd.wetten.filter((w) => w.periode === "2026-W51").every((w) => w.regelwerk !== "3.4"), "3.5: C KW 51 nach alten Regeln");
  const lb = j("lagebild.json");
  ok(lb.schema === "anlageideen-lagebild-1" && /^\d{4}-\d{2}-\d{2}$/.test(lb.lauf), "Lagebild: Schema und Lauf-Datum");
  const ind = Object.entries(lb.b.indikatoren);
  ok(["T10Y3M", "T10Y2Y", "BAA10Y", "CPI", "UNRATE"].every((k) => lb.b.indikatoren[k]), "Lagebild B: alle Indikatoren vorhanden");
  for (const [k, x] of ind) {
    ok(x.wert == null || (/^\d{4}-\d{2}-\d{2}$/.test(x.stand) && ["gruen", "gelb", "rot"].includes(x.ampel) && x.erkl && x.name), "Lagebild " + k + ": Wert mit Stand, Ampel und Erklärung");
  }
  for (const [k, x] of Object.entries(lb.b.zinsen)) ok(x.wert == null || /^\d{4}-\d{2}-\d{2}$/.test(x.stand), "Lagebild Zins " + k + ": mit Stand");
  const c = lb.c;
  ok(!c.acwi || (c.acwi.ueber === c.acwi.kurs > c.acwi.linie200 && Math.abs((c.acwi.kurs / c.acwi.linie200 - 1) * 100 - c.acwi.abstand) < 0.02), "Lagebild C: ACWI über/unter 200-Tage-Linie konsistent");
  ok(c.sektoren.every((x, i, xs) => i === 0 || xs[i - 1].r12 >= x.r12) && c.regionen.every((x, i, xs) => i === 0 || xs[i - 1].r12 >= x.r12), "Lagebild C: Sektoren und Regionen absteigend");
  const bo = j("beobachtung.json");
  ok(bo.log.length >= 1 && bo.log[0].art === "start" && bo.log[0].datum === bo.start && bo.log[0].regel === 100 && bo.log[0].acwi === 100, "Beobachtungsposten: Protokoll beginnt beim Start mit 100 (keine Rückrechnung)");
  ok(bo.log.every((x, i, xs) => i === 0 || (x.art === "monatsende" && x.datum > xs[i - 1].datum)), "Beobachtungsposten: danach nur Monatsenden, aufsteigend");
  ok(["welt", "teuerung"].includes(bo.position) && bo.position === bo.log[bo.log.length - 1].position, "Beobachtungsposten: Position = letzter Protokolleintrag");
  ok(bo.log.every((x) => x.bedingung == null || x.bedingung === (x.teuerung > 3 && x.teuerung > x.vor6)), "Beobachtungsposten: Bedingung = Teuerung > 3 % und höher als vor 6 Monaten");
}
console.log("modell.test.mjs: " + n + " Prüfungen ok");
