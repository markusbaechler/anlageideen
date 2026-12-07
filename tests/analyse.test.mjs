// Tests v1.6: Live-Potenzial, Signale, Regionen, Risiko ohne Erfahrung, Vergleich ohne Belohnung von Lücken, Sicherung.
import assert from "node:assert/strict";
import { potenzialLive, einheitFaktor, signalText, looserGruppe, MIN_ANALYSTEN } from "../app/js/analyse.js";
import { region, profil, MIN_POSITION } from "../app/js/genius.js";
import { vergleichen } from "../app/js/vergleich.js";

// Potenzial
const a = { anzahl: 12, kurszielMittel: 120, kurszielHoch: 150, kurszielTief: 90, waehrung: "USD", datum: "2026-12-07" };
let r = potenzialLive(a, { preis: 100, waehrung: "USD", datum: "2026-12-04" }, { p: 110, cur: "USD", d: "2026-12-07" });
assert.equal(r.wert, 9.1); assert.equal(r.live, true); assert.equal(r.extrem, false);
r = potenzialLive(a, { preis: 100, waehrung: "USD", datum: "2026-12-04" }, null);
assert.equal(r.wert, 20); assert.equal(r.live, false);
r = potenzialLive({ ...a, anzahl: MIN_ANALYSTEN - 1 }, { preis: 100 }, null);
assert.equal(r.wert, null); assert.match(r.grund, /erst ab 3/);
r = potenzialLive({ ...a, kurszielMittel: 300, kurszielHoch: 400, kurszielTief: 100 }, { preis: 100 }, null);
assert.equal(r.extrem, true);
assert.equal(einheitFaktor("GBp", "GBP"), 0.01); assert.equal(einheitFaktor("GBP", "GBp"), 100); assert.equal(einheitFaktor("USD", "EUR"), null);
// GBp-Kursziel, Live-Kurs in GBP
r = potenzialLive({ ...a, kurszielMittel: 1200, waehrung: "GBp" }, { preis: 1000, waehrung: "GBp" }, { p: 11, cur: "GBP", d: "2026-12-07" });
assert.equal(r.wert, 9.1);

// Signale ohne Handlungsanweisung
assert.equal(signalText("Meiden"), "Vorsicht"); assert.equal(signalText("Erholungskandidat"), "Neutral");
assert.equal(looserGruppe("meiden"), "schwach");

// Regionen nach MSCI
assert.equal(region({ symbol: "SHOP.TO" }), "europa");
assert.equal(region({ symbol: "BHP.AX" }), "europa");
assert.equal(region({ symbol: "7203.T" }), "japan");
assert.equal(region({ symbol: "NESN.SW", ch: true }), "schweiz");
assert.equal(region({ symbol: "005930.KS" }), "em");
assert.equal(region({ symbol: "AAPL", land: "United States" }), "usa");

// Erfahrung beeinflusst das Risiko nicht
const basis = { ziel: 2, reaktion: 2, horizont: 2, einzeltitel: 1 };
assert.equal(profil({ ...basis, erfahrung: 0 }).risiko, profil({ ...basis, erfahrung: 3 }).risiko);
assert.ok(MIN_POSITION >= 1);

// Vergleich: 100 % Liquidität wird nicht belohnt
const etf = (w, ter) => ({ w, klasse: "aktien", typ: "etf", e: { name: "Welt", ter, typ: "aktien" }, det: null });
const muster = [etf(60, 0.2), { w: 30, klasse: "obli", typ: "etf", e: { name: "Obli", ter: 0.15 } }, { w: 10, klasse: "liq", typ: "konto" }];
const nurLiq = vergleichen([{ w: 100, klasse: "liq", typ: "konto" }], muster, {});
const kosten = nurLiq.dims.find((d) => d.id === "kosten"), konz = nurLiq.dims.find((d) => d.id === "konzentration");
assert.equal(kosten.score, 0); assert.equal(konz.score, 0);
assert.ok(nurLiq.gesamt.score < 20, "nur Liquidität: " + nurLiq.gesamt.score);
// Kosten: Liquidität senkt die bewertete TER nicht
const halbLiq = vergleichen([etf(50, 0.5), { w: 50, klasse: "liq", typ: "konto" }], muster, {});
const k2 = halbLiq.dims.find((d) => d.id === "kosten");
assert.ok(k2.score < 50, "teurer ETF-Teil bleibt teuer: " + k2.score);
console.log("analyse.test: ok", { nurLiquiditaet: nurLiq.gesamt.score, kostenHalbLiq: k2.score });

// Sicherung: Export/Import mit Fake-Speicher
const { sicherungDaten, importDatei } = await import("../app/js/sicherung.js");
const { CONFIG } = await import("../app/js/config.js");
const mk = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const ls1 = mk(); ls1.setItem(CONFIG.speicherPrefix + "portfolio", JSON.stringify({ positionen: [{ ref: "AAPL", w: 10 }] })); ls1.setItem(CONFIG.speicherPrefix + "themenwahl", JSON.stringify({ version: 1 }));
const dump = JSON.stringify(sicherungDaten(ls1));
const ls2 = mk(); const teile = importDatei(dump, ls2);
assert.deepEqual(JSON.parse(ls2.getItem(CONFIG.speicherPrefix + "portfolio")), { positionen: [{ ref: "AAPL", w: 10 }] });
assert.ok(teile.includes("Mein Portfolio") && teile.includes("Megathemen-Auswahl"));
assert.throws(() => importDatei("{}", ls2)); assert.throws(() => importDatei("kaputt", ls2));
console.log("sicherung.test: ok");
