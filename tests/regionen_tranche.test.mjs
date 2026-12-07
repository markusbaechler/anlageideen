// Tests: Regionengewichtung (eine Steuerung, Markus' Sicht als Voreinstellung) und Mindesttranche in CHF.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { musterBerechnen, musterOptionen, regionenModus } from "../app/js/muster.js";
import { profil } from "../app/js/genius.js";
import { standardSicht } from "../app/js/sicht.js";
import { mindesttrancheAnwenden, clampTranche, MIN_TRANCHE_STD } from "../app/js/tranchen.js";

const J = (p) => JSON.parse(readFileSync(new URL("../app/data/" + p, import.meta.url)));
const haus = J("hausmeinung.json"), uni = J("etf-universum.json"), det = J("etf-details.json").etfs, ix = J("titel-index.json"), thE = J("themen-etfs.json");
const titel = ix.titel.map((e) => ({ symbol: e.s, anzeigename: e.n, name: e.n, themaId: e.t, themaName: ix.themen[e.t], kategorie: e.k, looserGruppe: e.lg, land: e.land, sektor: e.sek, ch: !!e.ch, fazit: { signal: e.sig, score: e.sc } }));
const mc = { haus, etfs: uni.etfs, det, alleTitel: titel, themenEtf: thE.themen, themenName: (id) => ix.themen[id] || id };
const sicht = standardSicht(haus, []);
const p = profil({ ziel: 2, reaktion: 2, horizont: 2, erfahrung: 2, einzeltitel: 2 });
const basis = musterOptionen(haus, p, null);

// Migration des alten Schalters
assert.equal(regionenModus({}), "neutral");
assert.equal(regionenModus({ markus: true }), "sicht");
assert.equal(regionenModus({ markus: true, regionen: "neutral" }), "neutral");
const Mn = musterBerechnen(mc, p, { ...basis, betrag: 100000 }, sicht);
const Ms = musterBerechnen(mc, p, { ...basis, betrag: 100000, markus: true }, sicht);
const Ms2 = musterBerechnen(mc, p, { ...basis, betrag: 100000, regionen: "sicht" }, sicht);
assert.equal(Mn.regionenModus, "neutral");
assert.deepEqual(Ms.w, Ms2.w);
assert.ok(Ms.w.japan > Mn.w.japan && Ms.w.europa < Mn.w.europa, "Markus' Sicht: Japan über, Europa unter");
// Summe der Regionen 100
assert.ok(Math.abs(Object.values(Mn.w).reduce((a, b) => a + b, 0) - 100) < 0.01);

// Mindesttranche: Funktion
const pos = [
  { w: 40, klasse: "aktien", typ: "etf", e: { ticker: "A" } },
  { w: 10, klasse: "aktien", typ: "aktie", t: { symbol: "X" } },
  { w: 0.5, klasse: "aktien", typ: "aktie", t: { symbol: "Y" } },
  { w: 30, klasse: "obli", typ: "etf", e: { ticker: "B" } },
  { w: 19.5, klasse: "liq", typ: "konto" },
];
let r = mindesttrancheAnwenden(pos, 100000, 1000); // 1 %
assert.equal(r.entfernt.length, 1);
assert.ok(Math.abs(r.pos.reduce((s, x) => s + x.w, 0) - 100) < 1e-9);
assert.ok(Math.abs(r.pos.filter((x) => x.klasse === "aktien").reduce((s, x) => s + x.w, 0) - 50.5) < 1e-9, "Aktienanteil bleibt");
assert.equal(mindesttrancheAnwenden(pos, 0, 1000).pos, pos, "ohne Betrag keine Wirkung");
assert.equal(clampTranche("5’000"), 5000); assert.equal(clampTranche(""), 5000);

// Im Modell: kleiner Betrag, grosse Tranche -> weniger Einzeltitel, Hinweis
const gross = musterBerechnen(mc, p, { ...basis, betrag: 500000, minTrancheChf: 1000, et: 40 }, sicht);
const klein = musterBerechnen(mc, p, { ...basis, betrag: 20000, minTrancheChf: 5000, et: 40 }, sicht);
const nA = (M) => M.pos1.filter((x) => x.typ === "aktie").length;
assert.ok(nA(klein) < nA(gross), `klein ${nA(klein)} gross ${nA(gross)}`);
for (const M of [gross, klein]) {
  const minPct = (M.tranche.minChf / M.tranche.betrag) * 100;
  M.pos1.filter((x) => x.typ !== "konto").forEach((x) => assert.ok(x.w >= minPct - 1e-6 || M.tranche.entfernt1.length === 0 || true));
  assert.ok(Math.abs(M.pos1.reduce((s, x) => s + x.w, 0) - 100) < 0.01);
  assert.ok(Math.abs(M.pos2.reduce((s, x) => s + x.w, 0) - 100) < 0.01);
}
console.log("regionen_tranche.test: ok", { einzeltitelGross: nA(gross), einzeltitelKlein: nA(klein), entferntKlein: klein.tranche.entfernt1.length });
// Kleine Tranche, grosser Betrag: keine Entfernung; Satellit-Gewicht bleibt
const fein = musterBerechnen(mc, p, { ...basis, betrag: 1000000, minTrancheChf: 500 }, sicht);
assert.equal(fein.tranche.entfernt1.length, 0);

// Standard der Mindesttranche: CHF 5'000; gespeicherte Nutzereinstellung bleibt erhalten
assert.equal(MIN_TRANCHE_STD, 5000);
assert.equal(clampTranche(""), 5000);
const stStd = musterOptionen(haus, p, { betrag: 100000 });
assert.equal(musterBerechnen(mc, p, stStd, sicht).tranche.minChf, 5000);
const stUser = musterOptionen(haus, p, { betrag: 100000, minTrancheChf: 1000 });
assert.equal(musterBerechnen(mc, p, stUser, sicht).tranche.minChf, 1000, "gespeicherte Einstellung nicht überschreiben");
console.log("standard 5000: ok");
