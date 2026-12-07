// Rechentest Ebene 1: node tests/genius.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { profil, regionsGewichte, anlageklassen, etfFuer, einzeltitelAuswahl } from "../app/js/genius.js";
import { standardSicht, clampFaktor, faktorText } from "../app/js/sicht.js";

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

const std = standardSicht(haus);
assert.equal(std.regionFaktoren.europa, 0.1);
assert.equal(std.regionFaktoren.japan, 2);
assert.equal(clampFaktor(-1), 0);
assert.equal(clampFaktor(9), 3);
assert.equal(faktorText(0), "ganz raus");

const ganzRaus = regionsGewichte(haus, { markus: true, faktoren: { usa: 0, europa: 0, schweiz: 0, japan: 0, em: 0 } }).w;
assert.ok(Math.abs(ganzRaus.schweiz - 100) < 1e-6, "alle Faktoren 0 → nur Schweiz");
const custom = regionsGewichte(haus, { markus: true, faktoren: { usa: 1, europa: 0, schweiz: 1, japan: 3, em: 1 } }).w;
assert.equal(custom.europa, 0);
assert.ok(custom.japan > m.japan, "Japan-Faktor 3 über Standard 2");
assert.ok(Math.abs(sum(custom) - 100) < 1e-6);

const titel = ["gesundheit", "stromnetze", "robotik"].flatMap((id) => JSON.parse(readFileSync(new URL(`../app/data/themen/${id}.json`, import.meta.url))).titel.map((t) => ({ ...t, themaId: id, themaName: id })));
const p = profil({ ziel: 2, horizont: 3, reaktion: 2, erfahrung: 2, einzeltitel: 2 });
const aus = einzeltitelAuswahl(titel, m, p);
assert.ok(aus.titel.length >= 8, "genug Einzeltitel");
assert.ok(aus.titel.every((t) => t.reg !== "europa"), "Standard-Sicht: keine Europa-Titel (Gewicht unter der Schwelle)");
const aus0 = einzeltitelAuswahl(titel, n, p, { themaFaktoren: { gesundheit: 0, stromnetze: 1, robotik: 1 } });
assert.ok(aus0.titel.every((t) => t.themaId !== "gesundheit"), "Thema-Faktor 0 schliesst Titel aus");
const ausE = einzeltitelAuswahl(titel, n, p);
assert.ok(ausE.titel.some((t) => t.reg === "europa") || n.europa < 3, "ohne Untergewichtung können Europa-Titel erscheinen");
console.log("genius.test: ok", { titel: aus.titel.length, europaNeutral: n.europa.toFixed(1), europaMarkus: m.europa.toFixed(1), japanMarkus: m.japan.toFixed(1), europaCustom: custom.europa.toFixed(1), japanCustom: custom.japan.toFixed(1) });

// ---- Zusammensetzung (Länder, Branchen, Währungen) aus echten Daten
import { zusammensetzung, kuerzen, faerben } from "../app/js/portfolio.js";
const det = JSON.parse(readFileSync(new URL("../app/data/etf-details.json", import.meta.url))).etfs;
const th = JSON.parse(readFileSync(new URL("../app/data/themen/robotik.json", import.meta.url))).titel;
const swda = uni.etfs.find((e) => e.ticker === "SWDA"), hchf = uni.etfs.find((e) => e.ticker === "WORLD"), spi = uni.etfs.find((e) => e.ticker === "SPICHA"), gold = uni.etfs.find((e) => e.ticker === "ZGLD");
assert.ok(swda && det.SWDA.laender.length >= 5 && det.SWDA.branchen.length >= 5, "ETF-Details vorhanden");
const pos = [
  { w: 40, klasse: "aktien", typ: "etf", e: swda, det: det.SWDA },
  { w: 10, klasse: "aktien", typ: "etf", e: spi, det: det.SPICHA },
  { w: 10, klasse: "aktien", typ: "aktie", t: th.find((t) => t.land === "Japan") },
  { w: 20, klasse: "obli", typ: "etf", e: uni.etfs.find((e) => e.ticker === "CSBGC7"), det: det.CSBGC7 },
  { w: 5, klasse: "gold", typ: "etf", e: gold, det: det.ZGLD },
  { w: 15, klasse: "liq", typ: "konto" },
];
const z = zusammensetzung(pos);
const tot = (l) => l.reduce((s, x) => s + x.w, 0);
assert.ok(Math.abs(tot(z.laender) - 100) < 0.5, "Länder summieren auf 100 % des Aktienteils: " + tot(z.laender));
assert.ok(Math.abs(tot(z.branchen) - 100) < 0.5, "Branchen summieren auf 100 %: " + tot(z.branchen));
assert.ok(Math.abs(tot(z.waehrung) - 100) < 0.5, "Währungen summieren auf 100 %: " + tot(z.waehrung));
assert.equal(z.laender[0].k, "USA");
assert.ok(z.waehrung.find((x) => x.k === "JPY"), "Yen-Anteil aus dem Japan-Titel");
// CHF-gesicherter ETF zählt als CHF
const h = zusammensetzung([{ w: 100, klasse: "aktien", typ: "etf", e: hchf, det: det.WORLD }]);
assert.equal(h.waehrung.length, 1); assert.equal(h.waehrung[0].k, "CHF");
// ohne Details: «keine Daten», nicht geschätzt
const nd = zusammensetzung([{ w: 50, klasse: "aktien", typ: "etf", e: swda, det: null }]);
assert.equal(nd.laender[0].k, "keine Daten");
const kz = kuerzen(z.laender, 3); assert.ok(kz.length <= 5 && Math.abs(tot(kz) - 100) < 0.5);
assert.ok(faerben(kz).every((x) => /^#/.test(x.c)));

// ---- Profil-Speicher (versioniert, einmal erfassen)
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { profilLaden, profilSpeichern, profilLoeschen } = await import("../app/js/profilstore.js");
assert.equal(profilLaden(), null);
assert.equal(profilSpeichern({ ziel: 1 }), null, "unvollständige Antworten werden nicht gespeichert");
const ant = { ziel: 2, horizont: 3, reaktion: 2, erfahrung: 1, einzeltitel: 1 };
const sp = profilSpeichern(ant);
assert.equal(sp.v, 1); assert.equal(profilLaden().abgeleitet.persona.name, sp.abgeleitet.persona.name);
profilSpeichern({ ...ant, reaktion: 0 });
assert.equal(profilLaden().antworten.reaktion, 0); assert.equal(profilLaden().erstellt, sp.erstellt, "Erstelldatum bleibt");
mem.set("anlageideen:antworten", JSON.stringify(ant)); mem.delete("anlageideen:nutzerprofil");
assert.ok(profilLaden(), "Übernahme des alten Speichers"); profilLoeschen(); assert.equal(profilLaden(), null);
console.log("OK portfolio + profilstore");
