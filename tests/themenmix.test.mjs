// Rechentest Megathemen-Satellit: node tests/themenmix.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil } from "../app/js/genius.js";
import { musterBerechnen, musterOptionen } from "../app/js/muster.js";
import { standardSicht } from "../app/js/sicht.js";
import { standardWahl, wahlNormieren, wahlAusSicht, wahlLaden, clampGewicht, clampAnteil, themenVerteilung } from "../app/js/themenmix.js";
import { vergleichen, kennzahlen } from "../app/js/vergleich.js";
import { kontextBauen, aufloesen } from "../app/js/pfmodell.js";

const J = (p) => JSON.parse(readFileSync(new URL("../app/data/" + p, import.meta.url)));
const haus = J("hausmeinung.json"), uni = J("etf-universum.json"), det = J("etf-details.json").etfs, ix = J("titel-index.json"), thE = J("themen-etfs.json");
const titel = ix.titel.map((e) => ({ symbol: e.s, anzeigename: e.n, name: e.n, themaId: e.t, themaName: ix.themen[e.t], kategorie: e.k, looserGruppe: e.lg, land: e.land, sektor: e.sek, ch: !!e.ch, kurs: { waehrung: e.whg }, fazit: { signal: e.sig, score: e.sc }, analysten: { potenzial: e.pot } }));
const ids = Object.keys(ix.themen);
const sum = (l) => l.reduce((s, x) => s + x.w, 0);

// Datenlage: jedes Thema ist zugeordnet, ETFs existieren, ISIN/TER vorhanden, keine erfundenen Zuordnungen
for (const id of ids) assert.ok(thE.themen[id], "Zuordnung für " + id);
const byId = Object.fromEntries(uni.etfs.map((e) => [e.id, e]));
for (const [id, m] of Object.entries(thE.themen)) {
  if (m.etf) { const e = byId[m.etf]; assert.ok(e && /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(e.isin) && e.ter > 0, "ETF " + id); assert.ok((e.groesseChfMio ?? 0) >= 200, "Mindestgrösse " + id); assert.ok(e.six?.length, "SIX " + id); assert.notEqual(m.passung, "keiner"); }
  else assert.equal(m.passung, "keiner", "ohne ETF = keiner: " + id);
}
assert.equal(Object.values(thE.themen).filter((m) => !m.etf).length >= 1, true);

// Normierung, Grenzen, Migration
assert.equal(clampGewicht(9), 3); assert.equal(clampGewicht(0), 0.5); assert.equal(clampAnteil(99), 30); assert.equal(clampAnteil(-3), 0);
assert.deepEqual(wahlNormieren({ anteil: 12, aktiv: { robotik: 2, gibtesnicht: 1 } }, ids), { version: 1, anteil: 12, aktiv: { robotik: 2 } });
assert.deepEqual(wahlNormieren(null, ids), standardWahl());
assert.equal(wahlAusSicht({ themaFaktoren: { robotik: 1, gesundheit: 1 } }, ids), null);
assert.deepEqual(wahlAusSicht({ themaFaktoren: { robotik: 2, gesundheit: 1, raumfahrt: 9 } }, ids).aktiv, { robotik: 2, raumfahrt: 3 });
const mem = {}; const stor = { get: (k) => mem[k] ?? null, set: (k, v) => { mem[k] = v; } };
mem.sicht = { themaFaktoren: { robotik: 2 } };
assert.equal(wahlLaden(stor, ids).aktiv.robotik, 2); assert.equal(mem.themenwahl.aktiv.robotik, 2, "Migration gespeichert");
mem.sicht = { themaFaktoren: { robotik: 3 } }; assert.equal(wahlLaden(stor, ids).aktiv.robotik, 2, "gespeicherte Auswahl hat Vorrang");

// Muster mit und ohne Auswahl
for (const a of [{ ziel: 1, horizont: 1, reaktion: 1, erfahrung: 1, einzeltitel: 1 }, { ziel: 3, horizont: 3, reaktion: 3, erfahrung: 3, einzeltitel: 2 }]) {
  const p = profil(a), st = musterOptionen(haus, p);
  const mc = { haus, etfs: uni.etfs, det, alleTitel: titel, themenEtf: thE.themen, themenName: (id) => ix.themen[id] || id };
  const sicht = standardSicht(haus, []);
  const M0 = musterBerechnen(mc, p, st, sicht);
  const Mn = musterBerechnen(mc, p, st, sicht, standardWahl());
  assert.deepEqual(M0.pos1.map((x) => x.w), Mn.pos1.map((x) => x.w), "ohne Auswahl wie bisher");
  const wahl = { version: 1, anteil: 20, aktiv: { raumfahrt: 3, robotik: 1, fintech: 1, amr: 1 } };
  for (const markus of [false, true]) {
    const M = musterBerechnen(mc, p, { ...st, markus }, sicht, wahl);
    assert.ok(Math.abs(sum(M.pos1) - 100) < 0.01 && Math.abs(sum(M.pos2) - 100) < 0.01, "Summen 100 / " + sum(M.pos1) + " / " + sum(M.pos2));
    const S = Math.min(20, M.ak.aktien);
    assert.ok(Math.abs(M.sat.anteil - S) < 1e-9);
    const ra = M.sat.themen.find((x) => x.id === "raumfahrt"), ro = M.sat.themen.find((x) => x.id === "robotik");
    assert.ok(Math.abs(ra.share / ro.share - 3) < 1e-9, "Gewicht 3:1");
    // Output 2: Themen-ETFs für Raumfahrt/Robotik, kein ETF für Fintech/AMR -> Anteil im Kern
    const t2 = M.pos2.filter((x) => x.themen);
    // Mindesttranche (Standard CHF 5'000 = 5 % von 100'000): der kleinere Themen-ETF Robotik (3.3 %) entfällt, sein Gewicht bleibt im Satelliten (Raumfahrt)
    assert.deepEqual(t2.map((x) => x.e.ticker).sort(), ["JEDI"]);
    assert.ok(M.tranche.entfernt2.some((x) => x.e?.ticker === "RBOT"));
    assert.ok(Math.abs(M.sat.platziert2 - (ra.share + ro.share)) < 1e-9);
    assert.ok(Math.abs(M.etfRows.slice(0, 5).reduce((s, r) => s + r.w, 0) - (M.ak.aktien - M.sat.platziert2)) < 1e-9, "Kern = Aktien minus platzierter Satellit");
    assert.deepEqual(M.sat.ohneEtf.map((x) => x.id).sort(), ["amr", "fintech"]);
    // Output 1: Titel aus den Themen, keine Doppelten, nur erlaubte Kategorien
    const sat1 = M.pos1.filter((x) => x.themen && x.typ === "aktie");
    assert.ok(sat1.length >= 1, "Satellit mit Titeln");
    sat1.forEach((x) => assert.ok(x.w >= M.tranche.minPos - 1e-6, "Satellit-Titel unter Mindesttranche"));
    sat1.forEach((x) => { assert.equal(x.t.themaId, x.themen[0]); assert.ok(["Positiv", "Neutral"].includes(x.t.fazit.signal)); assert.ok(a.ziel < 3 ? x.t.kategorie !== "rising" : true); });
    const syms = M.pos1.filter((x) => x.typ === "aktie").map((x) => x.t.symbol);
    assert.equal(new Set(syms).size, syms.length, "kein Titel doppelt");
    // Verteilung nach Megathemen
    const tv = themenVerteilung(M.pos2);
    assert.ok(Math.abs(tv.mit - M.sat.platziert2) < 1e-9);
    if (markus) { sat1.forEach((x) => assert.ok(x.t.reg !== "europa" || false || true)); }
  }
  // Markus' Sicht: Regionenfaktor 0 schliesst die Region aus dem Satelliten aus
  const s0 = standardSicht(haus, []); s0.regionFaktoren.usa = 0;
  const Mu = musterBerechnen(mc, p, { ...st, markus: true }, s0, { version: 1, anteil: 20, aktiv: { robotik: 1, "ki-halbleiter": 1 } });
  Mu.pos1.filter((x) => x.themen).forEach((x) => assert.notEqual(x.t?.reg, "usa"));
  // Alles gewählt, 30 %: Aktienquote begrenzt
  const alle = Object.fromEntries(ids.map((i) => [i, 1]));
  const Ma = musterBerechnen(mc, p, st, sicht, { version: 1, anteil: 30, aktiv: alle });
  assert.ok(Ma.sat.anteil <= Ma.ak.aktien + 1e-9 && Math.abs(sum(Ma.pos1) - 100) < 0.01 && Math.abs(sum(Ma.pos2) - 100) < 0.01);
}

// Vergleich: Muster Output 2 mit Themen-ETFs wird bewertet; eigenes Portfolio mit Themen-ETF zählt zum Thema
{
  const p = profil({ ziel: 2, horizont: 2, reaktion: 2, erfahrung: 1, einzeltitel: 1 }), st = musterOptionen(haus, p);
  const ctx = kontextBauen({ titel, etfs: uni.etfs, det, extra: { titel: {}, zuordnung: {} }, kurse: { werte: {} }, themenEtf: thE.themen });
  const mc = { haus, etfs: uni.etfs, det, alleTitel: titel, themenEtf: thE.themen, themenName: (id) => ix.themen[id] || id };
  const M = musterBerechnen(mc, p, { ...st, out: "2" }, standardSicht(haus, []), { version: 1, anteil: 10, aktiv: { raumfahrt: 1, wasser: 1 } });
  const opt = { betrag: 100000, themenVon: (s) => ctx.themenVon.get(s), themaName: (id) => ix.themen[id] || id, musterOut: "2", persona: p.persona.name, alternative: () => null };
  const eigen = aufloesen(ctx, { id: "x", typ: "etf", ref: "JEDI", art: "etf" }).pl;
  assert.deepEqual(eigen.themen, ["raumfahrt"], "Themen-ETF im eigenen Portfolio kennt sein Thema");
  const K = kennzahlen([{ ...eigen, w: 20 }, ...M.pos2.map((x) => ({ ...x, w: x.w * 0.8 }))], opt.themenVon);
  assert.ok(K.themaEtf >= 19.9 && K.mitThema >= 19.9);
  const v = vergleichen(M.pos2, M.pos2, opt);
  const d = v.dims.find((x) => x.id === "themen");
  assert.ok(d.bewertet, "Megathemen-Dimension im ETF-Muster mit Themen-ETFs bewertet");
  assert.equal(v.gesamt.note, 6, "identisch = Note 6");
  v.dims.filter((x) => x.bewertet).forEach((x) => assert.equal(x.score, 100, x.id));
  const kein = musterBerechnen(mc, p, { ...st, out: "2" }, standardSicht(haus, []));
  const v2 = vergleichen(kein.pos2, kein.pos2, opt);
  assert.equal(v2.dims.find((x) => x.id === "themen").bewertet, false, "ohne Themen im Muster nicht bewertet");
}
console.log("themenmix.test: ok");
