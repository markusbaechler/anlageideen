// Rechentest «Mein Portfolio»: node tests/portfolio.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil } from "../app/js/genius.js";
import { musterBerechnen, musterOptionen } from "../app/js/muster.js";
import { standardSicht } from "../app/js/sicht.js";
import { vergleichen, DIMENSIONEN, noteVon, gegenueber, kennzahlen } from "../app/js/vergleich.js";
import { kontextBauen, aufloesen, suchEintraege, suchen, eingabeFinden } from "../app/js/pfmodell.js";
import { pfModusWechseln, pfSumme } from "../app/js/pfstore.js";

const J = (p) => JSON.parse(readFileSync(new URL("../app/data/" + p, import.meta.url)));
const haus = J("hausmeinung.json"), uni = J("etf-universum.json"), det = J("etf-details.json").etfs, ix = J("titel-index.json"), kurse = J("kurse.json");
const titel = ix.titel.map((e) => ({ symbol: e.s, anzeigename: e.n, name: e.n, themaId: e.t, themaName: ix.themen[e.t], kategorie: e.k, looserGruppe: e.lg, land: e.land, sektor: e.sek, ch: !!e.ch, kurs: { waehrung: e.whg }, fazit: { signal: e.sig, score: e.sc }, analysten: { potenzial: e.pot } }));
const ctx = kontextBauen({ titel, etfs: uni.etfs, det, extra: { titel: {}, zuordnung: {} }, kurse });
const a = { ziel: 2, horizont: 2, reaktion: 2, erfahrung: 1, einzeltitel: 1 };
const p = profil(a);
const st = musterOptionen(haus, p);
const sicht = standardSicht(haus, Object.keys(ix.themen));
const mc = { haus, etfs: uni.etfs, det, alleTitel: titel };
const M1 = musterBerechnen(mc, p, st, sicht), M2 = musterBerechnen(mc, p, { ...st, out: "2" }, sicht);
const opt = (o) => ({ betrag: 100000, themenVon: (s) => ctx.themenVon.get(s), themaName: (id) => ix.themen[id] || id, musterOut: o, persona: p.persona.name, alternative: () => null });

// 1. Identisches Portfolio = 100 Punkte, Note 6
for (const [o, M] of [["1", M1], ["2", M2]]) {
  const pos = o === "1" ? M.pos1 : M.pos2;
  const v = vergleichen(pos, pos, opt(o));
  assert.equal(v.gesamt.score, 100, "identisch = 100 (Output " + o + ")");
  assert.equal(v.gesamt.note, 6);
  // Konzentration misst absolut (grösster Einzeltitel > 5 % kostet Punkte), auch wenn Portfolio und Muster identisch sind
  v.dims.filter((d) => d.bewertet && d.id !== "konzentration").forEach((d) => assert.equal(d.score, 100, d.id));
  const kz = v.dims.find((d) => d.id === "konzentration"); if (kz.bewertet) assert.equal(kz.verdict.text === "Gleich wie Muster" || Math.abs(kz.score - kz.scoreMuster) < 1e-9 || kz.score >= 95, true, "konzentration identisch");
}
// 2. Gewichte summieren auf 100
assert.equal(DIMENSIONEN.reduce((s, d) => s + d.gewicht, 0), 100);
// 3. Schiefes Portfolio: 100 % Tesla -> schlecht, Konzentration 0, mit Hinweisen
// Tesla, falls in den aktuellen Daten; sonst ein anderer Robotik-Titel (Auswahl ändert sich wöchentlich)
const einzel = ix.titel.find((e) => e.s === "TSLA") || ix.titel.find((e) => e.t === "robotik" && !e.ch);
const tsla = aufloesen(ctx, { typ: "aktie", ref: einzel.s, thema: einzel.t, wert: 100 });
assert.ok(tsla.daten);
const v = vergleichen([{ ...tsla.pl, w: 100 }], M1.pos1, opt("1"));
assert.ok(v.gesamt.score < 35, "Tesla allein ist weit vom Muster: " + v.gesamt.score);
assert.ok(v.dims.find((d) => d.id === "konzentration").score <= 5);
assert.ok(v.prio.length >= 2);
assert.equal(v.dims.find((d) => d.id === "asset").verdict.ton, "neg");
// 4. Ein einziger breiter Welt-ETF: Kosten besser, wenig Titel
const welt = uni.etfs.filter((e) => e.baustein === "welt").sort((x, y) => x.ter - y.ter)[0];
const w1 = aufloesen(ctx, { typ: "etf", ref: welt.ticker, wert: 100 });
const v2 = vergleichen([{ ...w1.pl, w: 100 }], M2.pos2, opt("2"));
assert.equal(v2.dims.find((d) => d.id === "kosten").verdict.text, "Besser als Muster");
assert.equal(v2.dims.find((d) => d.id === "themen").bewertet, false, "Themen nur bei Output 1 bewertet");
assert.ok(v2.dims.find((d) => d.id === "laender").bewertet);
// 5. Freie Eingabe ohne Daten wird nicht bewertet (keine Daten), nicht erfunden
const frei = aufloesen(ctx, { typ: "frei", eingabe: "ZZZZ", art: "aktie", wert: 50 });
assert.equal(frei.daten, false);
const v3 = vergleichen([{ ...frei.pl, w: 100 }], M1.pos1, opt("1"));
assert.equal(v3.dims.find((d) => d.id === "laender").bewertet, false);
assert.equal(v3.dims.find((d) => d.id === "branchen").bewertet, false);
// 6. Normierung: Summe ≠ 100 ändert nichts
const vN = vergleichen(M1.pos1.map((q) => ({ ...q, w: q.w * 0.5 })), M1.pos1, opt("1"));
assert.equal(vN.gesamt.score, 100);
// 7. gegenueber: keine Daten raus, auf 100 normiert
const g = gegenueber([{ k: "A", n: "A", w: 30 }, { k: "keine Daten", n: "keine Daten", w: 70 }], [{ k: "A", n: "A", w: 50 }, { k: "B", n: "B", w: 50 }]);
assert.equal(g.rows.find((r) => r.k === "A").own, 100); assert.ok(Math.abs(g.D - 50) < 1e-9);
// 8. Kennzahlen: effektive Anzahl bei 4 gleichen Positionen = 4
assert.ok(Math.abs(kennzahlen([1, 2, 3, 4].map((i) => ({ w: 25, klasse: "aktien", typ: "aktie", symbol: "X" + i, t: { symbol: "X" + i } }))).neff - 4) < 1e-9);
// 9. Suche über alle Titel, Ticker und ISIN
const se = suchEintraege(ctx);
assert.ok(suchen(se, einzel.n).some((e) => e.ref === einzel.s), "Suche nach Name " + einzel.n);
assert.ok(suchen(se, welt.isin)[0].ref === welt.ticker);
assert.ok(suchen(se, "welt etf").length > 0 || suchen(se, "msci world").length > 0);
assert.deepEqual(eingabeFinden(ctx, welt.isin), { typ: "etf", ref: welt.ticker });
// 10. Moduswechsel Prozent <-> CHF
const pf = { modus: "pct", betrag: 50000, positionen: [{ wert: 60 }, { wert: 40 }] };
const c = pfModusWechseln(pf, "chf");
assert.deepEqual(c.positionen.map((q) => q.wert), [30000, 20000]);
assert.equal(pfModusWechseln(c, "pct").betrag, 50000);
assert.ok(noteVon(0) === 1 && noteVon(100) === 6);
console.log("portfolio.test.mjs: ok", { gesamtTesla: v.gesamt.score, gesamtWeltETF: v2.gesamt.score });
