// Rechentest 4.0: node tests/modell.test.mjs – Aufteilung Kern ↔ Megathemen (ein Regler, Migration B+C → Kern), Kern ohne Einzeltitel,
// Sparplan, Woche (Sparplan, Erstkäufe, Jahrescheck), Megathemen (ETF-Vorschlag, Mindesttranche), Sicherungscode, Daten-Schema.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil, anlageklassen } from "../app/js/genius.js";
import { AUFTEILUNG_STD, SCHRITT, megaSetzen, megaSchritt, aufteilungNormal, betraege, wettenBetraege, modellA, sparplan, wetteStatus, etfVorschlag, themenBetraege } from "../app/js/modell.js";
import { clampTranche } from "../app/js/tranchen.js";
import { isoWoche, wochenAktionen, naechsterTermin, ersterHandelstag, sparDatum, naechsteSparung, naechsterHandelstag, ostern, feiertage, handelstageNach, kursVeraltet, istHandelstag } from "../app/js/woche.js";
import { codeErstellen, codeLesen, PRUEFER, pruefsumme } from "../app/js/sicherung.js";
import { grundFavorit, grundThema, unbelegt, werteIn, zahlenIn } from "../app/js/grund.js";

const j = (f) => JSON.parse(readFileSync(new URL("../app/data/" + f, import.meta.url)));
const haus = j("hausmeinung.json"), eu = j("etf-universum.json"), st = j("strategie.json"), th = j("themen.json"), te = j("themen-etfs.json");
const ta = j("themen-aktien.json");
const uni = j("universum.json"), wd = j("wetten.json"), cfg = readFileSync(new URL("../app/js/config.js", import.meta.url), "utf8");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// Version
ok(/version:\s*"4\.0\.0"/.test(cfg), "config.js Version 4.0.0");

// Aufteilung 4.0: ein Regler Kern (a) ↔ Megathemen (d), Summe 100, 5-%-Raster; B und C gibt es nicht mehr (Anteil geht in den Kern)
let a = aufteilungNormal({});
ok(a.a === 90 && a.b === 0 && a.c === 0 && a.d === 10 && a.vermoegen === AUFTEILUNG_STD.vermoegen, "Standard Kern 90 / Megathemen 10");
ok(SCHRITT === 5, "Schrittweite 5 %");
for (const v of [0, 3, 7, 12, 35, 50, 77, 98, 100, -10, 140]) { a = megaSetzen(aufteilungNormal({}), v); const z = Math.min(100, Math.max(0, Math.round(v / 5) * 5)); ok(a.d === z && a.a === 100 - z && a.b === 0 && a.c === 0, "megaSetzen " + v + " → " + z); }
a = megaSchritt({ ...AUFTEILUNG_STD, a: 90, d: 10 }, 1); ok(a.d === 15 && a.a === 85, "+5 Megathemen nimmt vom Kern");
a = megaSchritt({ ...AUFTEILUNG_STD, a: 90, d: 10 }, -1); ok(a.d === 5 && a.a === 95, "−5 Megathemen gibt dem Kern");
a = megaSchritt({ ...AUFTEILUNG_STD, a: 100, d: 0 }, -1); ok(a.d === 0 && a.a === 100, "− bei 0 % ändert nichts");
a = megaSchritt({ ...AUFTEILUNG_STD, a: 0, d: 100 }, 1); ok(a.d === 100 && a.a === 0, "+ bei 100 % ändert nichts");
a = megaSchritt(aufteilungNormal({ vermoegen: 1, a: 67, d: 33 }), 1); ok(a.d === 35 && a.a === 65, "+ rastet von 33 auf 35 ein");
// Migration 3.x → 4.0: B + C gehen in den Kern
let m = aufteilungNormal({ vermoegen: 100000, a: 60, b: 15, c: 15, d: 10, tranche: 5000, sparplan: 500 });
ok(m.a === 90 && m.b === 0 && m.c === 0 && m.d === 10 && m.vermoegen === 100000 && m.sparplan === 500, "Migration: A 60 + B 15 + C 15 → Kern 90");
m = aufteilungNormal({ vermoegen: 50000, a: 80, b: 10, c: 10, tranche: 5000 }); ok(m.a === 100 && m.d === 0, "Migration 3.0 (ohne D): alles Kern");
m = aufteilungNormal({ a: 0, b: 50, c: 50, d: 0 }); ok(m.a === 100 && m.d === 0, "Migration B/C 100 % → Kern 100 %");
m = aufteilungNormal({ a: 50, b: 50, c: 50, d: 50 }); ok(m.a + m.d === 100 && m.b === 0 && m.c === 0, "kaputter Stand wird repariert");
const bt = betraege({ ...AUFTEILUNG_STD, vermoegen: 200000, a: 80, b: 0, c: 0, d: 20 });
ok(bt.a === 160000 && bt.d === 40000 && bt.b === 0 && bt.c === 0, "CHF-Beträge Kern und Megathemen");
ok(clampTranche(-5) >= 0 && clampTranche("7000") === 7000, "Mindesttranche begrenzt");
// Wetten-Beträge: Mindesttranche, Meiden ohne Geld
const ws = [{ id: "1", richtung: "kaufen", trefferquote: { wert: 90 } }, { id: "2", richtung: "kaufen", trefferquote: { wert: 60 } }, { id: "3", richtung: "meiden", trefferquote: { wert: 80 } }, { id: "4", richtung: "kaufen", trefferquote: { wert: 70 } }];
let w = wettenBetraege(ws, 10000, 5000);
ok(w.n === 2 && w.proWette["1"].chf === 5000 && w.proWette["4"].chf === 5000 && w.proWette["2"].chf === 0 && w.proWette["3"].chf === 0, "nur 2 Tranchen, beste Trefferquote zuerst, Meiden 0");
w = wettenBetraege(ws, 4000, 5000); ok(w.n === 0, "zu wenig Budget: keine Position");
w = wettenBetraege(ws, 30000, 5000); ok(w.n === 3 && Math.abs(w.jeWette - 10000) < 1e-6, "Budget gleichmässig auf alle Kaufen-Wetten");
ok(wetteStatus({ status: "abgeschlossen", ergebnis: { erfolg: true } }).txt === "Erfolg", "Status Erfolg");

// Modellportfolio A für drei Profile
const ctx = { haus, etfs: eu.etfs, favoriten: st.favoriten }; // 4.0: Favoriten werden auch dann nicht verwendet, wenn sie in den Daten stehen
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
    ok(!m.positionen.some((x) => x.baustein === "thema" || x.thema || x.satellit), "Kern ohne Megathemen");
    ok(!m.positionen.some((x) => x.baustein === "favorit" || x.typ === "aktie"), "4.0: Kern ohne Einzeltitel (analyse37 nicht bestanden)");
    const m0 = modellA({ haus, etfs: eu.etfs }, p, betrag, 5000);
    ok(JSON.stringify(m0.positionen.map((x) => [x.id, x.w])) === JSON.stringify(m.positionen.map((x) => [x.id, x.w])), "Kern unabhängig von Favoriten-Daten");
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

// ---------------------------------------------------------------- 4.0.0 · Woche: Sparplan, Erstkäufe, Jahrescheck – keine Wetten
{
  const spar = { betrag: 500, tag: 25 };
  const erst = [{ key: "erst-kern-welt", titel: "Kern aufbauen: Aktien Welt", chf: 20000, href: "#/portfolio/kern", art: "kern" }, { key: "erst-mega-ki", titel: "Megathema KI", chf: 5000, href: "#/portfolio/megathemen/ki", art: "mega" }, { key: "null", titel: "Null", chf: 0, art: "mega" }];
  let r = wochenAktionen({ heute: "2026-12-29", spar, erstkaeufe: erst, jahrescheck: true });
  ok(r.zeilen.map((z) => z.typ).join() === "sparplan,erstkauf,erstkauf", "KW 53: Reihenfolge Sparplan, Erstkäufe (ohne 0-CHF-Zeile)");
  ok(r.zeilen.every((z) => z.aktion !== "Verkaufen" && !/verkauf/i.test(z.titel)), "Woche: nie «verkaufen»");
  ok(r.zeilen.every((z) => z.typ !== "wette" && !z.bereich), "Woche: keine Wetten");
  ok(r.zeilen[0].frist === "2026-12-28" && r.zeilen[0].key === "spar-2026-12", "Sparplan 25.12. (Feiertag) → 28.12.");
  ok(r.naechste === null, "offene Aufgaben → kein nächster Schritt");
  r = wochenAktionen({ heute: "2026-12-15", spar, erstkaeufe: [], jahrescheck: true });
  ok(r.zeilen.length === 0 && r.naechste && r.naechste.typ === "spar" && r.naechste.datum === "2026-12-28", "nichts zu tun → nächster Schritt Sparplan 28.12.2026 (25. ist Feiertag)");
  r = wochenAktionen({ heute: "2026-12-29", spar, erstkaeufe: [], jahrescheck: true, erledigt: new Set(["spar-2026-12"]) });
  ok(ersterHandelstag(2027) === "2027-01-04", "erster Handelstag 2027: 4.1.");
  ok(r.zeilen.length === 0 && r.naechste && r.naechste.typ === "jahrescheck" && r.naechste.datum === "2027-01-04", "Altjahrswoche: nächster Schritt Jahrescheck 4.1.2027");
  r = wochenAktionen({ heute: "2027-01-06", spar, erstkaeufe: [], jahrescheck: true });
  ok(r.zeilen.length === 1 && r.zeilen[0].typ === "jahrescheck" && r.zeilen[0].key === "jahr-2027" && r.zeilen[0].chf === null && r.zeilen[0].href === "#/portfolio", "KW 1 2027: Jahrescheck");
  r = wochenAktionen({ heute: "2027-01-06", spar, erstkaeufe: [], jahrescheck: true, erledigt: new Set(["jahr-2027"]) });
  ok(r.zeilen.length === 0 && r.erledigt.length === 1 && r.naechste.typ === "spar" && r.naechste.datum === "2027-01-25", "Jahrescheck erledigt → nächster Sparplan 25.1.2027");
  ok(naechsterTermin({ heute: "2027-01-06", jahrescheck: true }).datum === "2028-01-03", "nächster Jahrescheck 2028");
  r = wochenAktionen({ heute: "2027-02-10", spar: null, erstkaeufe: [] });
  ok(r.zeilen.length === 0 && r.naechste === null, "ohne Sparplan und ohne Jahrescheck: kein Termin");
  r = wochenAktionen({ heute: "2027-02-22", spar: { betrag: 0, tag: 25 }, erstkaeufe: [] });
  ok(r.zeilen.length === 0, "Sparplan 0 CHF: keine Aufgabe");
  r = wochenAktionen({ heute: "2026-12-15", spar, erstkaeufe: erst, erledigt: new Set(["erst-kern-welt"]) });
  ok(r.zeilen.length === 1 && r.erledigt.length === 1 && r.erledigt[0].key === "erst-kern-welt", "erledigt wandert nach unten");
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
// ---------------------------------------------------------------- 4.0.0 · alte Wetten nur noch in der Bilanz, Sicherungscode aus 3.x, Lage-Daten
{
  // alter Sicherungscode aus 3.5 mit B und C wird gelesen, B + C landen im Kern
  const nutz = Buffer.from(JSON.stringify({ v: 1, t: "2026-12-10", d: { aufteilung: { vermoegen: 200000, a: 60, b: 20, c: 10, d: 10, tranche: 5000, sparplan: 800 }, themenWahl: ["wasser"], sparTag: 5 } })).toString("base64url");
  const alt = codeLesen("MB1." + nutz + "." + pruefsumme(nutz));
  ok(alt.ok, "alter Code (3.5) gültig");
  const au = PRUEFER.aufteilung(alt.daten.aufteilung);
  ok(au && au.a === 90 && au.d === 10 && au.b === 0 && au.c === 0 && au.vermoegen === 200000 && au.sparplan === 800, "alter Code: B 20 + C 10 → Kern 90");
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
