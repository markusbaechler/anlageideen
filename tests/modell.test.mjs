// Rechentest 3.1: node tests/modell.test.mjs – Aufteilung A/B/C/D, Modellportfolio A (ohne Megathemen), Sparplan, Wetten-Beträge,
// Bereich D (ETF-Vorschlag, Mindesttranche), Daten-Schema.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil, anlageklassen } from "../app/js/genius.js";
import { AUFTEILUNG_STD, TOEPFE, anteilSetzen, aufteilungNormal, betraege, wettenBetraege, modellA, sparplan, wetteStatus, etfVorschlag, themenBetraege } from "../app/js/modell.js";
import { clampTranche } from "../app/js/tranchen.js";

const j = (f) => JSON.parse(readFileSync(new URL("../app/data/" + f, import.meta.url)));
const haus = j("hausmeinung.json"), eu = j("etf-universum.json"), st = j("strategie.json"), th = j("themen.json"), te = j("themen-etfs.json");
const ta = j("themen-aktien.json");
const uni = j("universum.json"), wd = j("wetten.json"), cfg = readFileSync(new URL("../app/js/config.js", import.meta.url), "utf8");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// Version
ok(/version:\s*"3\.1\.0"/.test(cfg), "config.js Version 3.1.0");

// Aufteilung: vier Töpfe, Summe immer 100, Regler verschiebt die anderen proportional
const summe = (x) => TOEPFE.reduce((s, k) => s + x[k], 0);
ok(TOEPFE.join() === "a,b,c,d", "vier Töpfe A–D");
let a = aufteilungNormal({});
ok(summe(a) === 100 && a.d === 10 && a.a === 70 && a.vermoegen === AUFTEILUNG_STD.vermoegen, "Standard-Aufteilung 70/10/10/10");
for (const [k, v] of [["a", 50], ["b", 0], ["c", 100], ["d", 35], ["a", 33], ["b", 77], ["d", 0], ["d", 100]]) { a = anteilSetzen(a, k, v); ok(summe(a) === 100 && a[k] === v && TOEPFE.every((x) => a[x] >= 0 && Number.isInteger(a[x])), "Summe 100 nach " + k + "=" + v); }
a = anteilSetzen({ ...AUFTEILUNG_STD, a: 100, b: 0, c: 0, d: 0 }, "a", 61); ok(summe(a) === 100 && a.b + a.c + a.d === 39 && Math.max(a.b, a.c, a.d) - Math.min(a.b, a.c, a.d) <= 1, "bei 0/0/0 zu gleichen Teilen");
a = anteilSetzen({ ...AUFTEILUNG_STD, a: 60, b: 20, c: 20, d: 0 }, "d", 20); ok(a.a === 48 && a.b === 16 && a.c === 16 && a.d === 20, "D nimmt proportional von A/B/C");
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
console.log("modell.test.mjs: " + n + " Prüfungen ok");
