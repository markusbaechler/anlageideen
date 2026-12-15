// Rechentest 3.0: node tests/modell.test.mjs – Aufteilung A/B/C, Modellportfolio A, Sparplan, Wetten-Beträge, Daten-Schema.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil, anlageklassen } from "../app/js/genius.js";
import { AUFTEILUNG_STD, anteilSetzen, aufteilungNormal, betraege, wettenBetraege, modellA, sparplan, wetteStatus, satellitAnteil } from "../app/js/modell.js";
import { clampTranche } from "../app/js/tranchen.js";

const j = (f) => JSON.parse(readFileSync(new URL("../app/data/" + f, import.meta.url)));
const haus = j("hausmeinung.json"), eu = j("etf-universum.json"), st = j("strategie.json"), th = j("themen.json"), te = j("themen-etfs.json");
const uni = j("universum.json"), wd = j("wetten.json"), cfg = readFileSync(new URL("../app/js/config.js", import.meta.url), "utf8");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// Version
ok(/version:\s*"3\.0\.1"/.test(cfg), "config.js Version 3.0.1");

// Aufteilung: Summe immer 100, Regler verschiebt die anderen proportional
let a = aufteilungNormal({});
ok(a.a + a.b + a.c === 100 && a.vermoegen === AUFTEILUNG_STD.vermoegen, "Standard-Aufteilung");
for (const [k, v] of [["a", 50], ["b", 0], ["c", 100], ["a", 33], ["b", 77]]) { a = anteilSetzen(a, k, v); ok(a.a + a.b + a.c === 100 && a[k] === v, "Summe 100 nach " + k + "=" + v); }
a = anteilSetzen({ ...AUFTEILUNG_STD, a: 100, b: 0, c: 0 }, "a", 60); ok(a.b === 20 && a.c === 20, "bei 0/0 hälftig");
const bt = betraege({ ...AUFTEILUNG_STD, vermoegen: 200000, a: 70, b: 20, c: 10 });
ok(bt.a === 140000 && bt.b === 40000 && bt.c === 20000, "CHF-Beträge je Topf");
ok(clampTranche(-5) >= 0 && clampTranche("7000") === 7000, "Mindesttranche begrenzt");

// Wetten-Beträge: Mindesttranche, Meiden ohne Geld
const ws = [{ id: "1", richtung: "kaufen", trefferquote: { wert: 90 } }, { id: "2", richtung: "kaufen", trefferquote: { wert: 60 } }, { id: "3", richtung: "meiden", trefferquote: { wert: 80 } }, { id: "4", richtung: "kaufen", trefferquote: { wert: 70 } }];
let w = wettenBetraege(ws, 10000, 5000);
ok(w.n === 2 && w.proWette["1"].chf === 5000 && w.proWette["4"].chf === 5000 && w.proWette["2"].chf === 0 && w.proWette["3"].chf === 0, "nur 2 Tranchen, beste Trefferquote zuerst, Meiden 0");
w = wettenBetraege(ws, 4000, 5000); ok(w.n === 0, "zu wenig Budget: keine Position");
w = wettenBetraege(ws, 30000, 5000); ok(w.n === 3 && Math.abs(w.jeWette - 10000) < 1e-6, "Budget gleichmässig auf alle Kaufen-Wetten");
ok(wetteStatus({ status: "abgeschlossen", ergebnis: { erfolg: true } }).txt === "Erfolg", "Status Erfolg");

// Modellportfolio A für drei Profile
const ctx = { haus, etfs: eu.etfs, favoriten: st.favoriten, themen: th.themen, themenEtfs: te.themen };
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
    const sp = sparplan(m.positionen, 500);
    ok(Math.abs(sp.reduce((s, x) => s + x.chf, 0) - 500) < 1, "Sparplan = 500");
  }
  ok(satellitAnteil(p.risiko) >= 0 && satellitAnteil(p.risiko) <= 15, "Megathemen 0–15 %");
}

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
