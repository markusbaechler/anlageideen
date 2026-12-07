// Rechentest Ebene 1: node tests/genius.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil, regionsGewichte, anlageklassen, etfFuer, einzeltitelAuswahl } from "../app/js/genius.js";

const haus = JSON.parse(readFileSync(new URL("../app/data/hausmeinung.json", import.meta.url)));
const uni = JSON.parse(readFileSync(new URL("../app/data/etf-universum.json", import.meta.url)));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

for (const a of [{ ziel: 0, horizont: 0, reaktion: 0, erfahrung: 0, einzeltitel: 0 }, { ziel: 3, horizont: 3, reaktion: 3, erfahrung: 3, einzeltitel: 3 }, { ziel: 2, horizont: 2, reaktion: 2, erfahrung: 1, einzeltitel: 1 }]) {
  const p = profil(a);
  const ak = anlageklassen(haus, p);
  assert.ok(Math.abs(ak.aktien + ak.obli + ak.gold + ak.liq - 100) <= 1, "Anlageklassen summieren auf 100");
  for (const markus of [false, true]) {
    const { w } = regionsGewichte(haus, { markus });
    assert.ok(Math.abs(sum(w) - 100) < 1e-6, "Regionen summieren auf 100");
  }
}
const n = regionsGewichte(haus, {}).w, m = regionsGewichte(haus, { markus: true }).w;
assert.ok(m.europa < n.europa * 0.2, "Markus' Sicht: Europa stark unter");
assert.ok(m.japan > n.japan * 1.5, "Markus' Sicht: Japan über");
assert.equal(profil({ ziel: 0, horizont: 0, reaktion: 0, erfahrung: 0, einzeltitel: 0 }).persona.name, "Bewahrer");
for (const k of ["usa", "europa", "schweiz", "japan", "em", "gold", "obliStaat", "obliFirma"]) assert.ok(etfFuer(uni.etfs, k), "ETF für " + k);
const titel = ["gesundheit", "stromnetze", "robotik"].flatMap((id) => JSON.parse(readFileSync(new URL(`../app/data/themen/${id}.json`, import.meta.url))).titel);
const p = profil({ ziel: 2, horizont: 3, reaktion: 2, erfahrung: 2, einzeltitel: 2 });
const aus = einzeltitelAuswahl(titel, n, p, { markus: true });
assert.ok(aus.titel.length >= 8, "genug Einzeltitel");
assert.ok(aus.titel.every((t) => t.reg !== "europa"), "Markus' Sicht: keine Europa-Titel");
console.log("genius.test: ok", { titel: aus.titel.length, europaNeutral: n.europa.toFixed(1), europaMarkus: m.europa.toFixed(1), japanMarkus: m.japan.toFixed(1) });
