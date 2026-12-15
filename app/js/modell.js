// Rechenkern von Anlageideen 3.0: Aufteilung A/B/C, Modellportfolio (Bereich A), Beträge für Wetten (B/C), Sparplan.
// Reine Funktionen ohne DOM, in Node testbar (tests/modell.test.mjs). Keine Anlageberatung: Modellrechnungen.
import { anlageklassen, regionsGewichte, etfFuer } from "./genius.js";
import { mindesttrancheAnwenden, MIN_TRANCHE_STD, clampTranche } from "./tranchen.js";

export const AUFTEILUNG_STD = { vermoegen: 100000, a: 80, b: 10, c: 10, tranche: MIN_TRANCHE_STD, sparplan: 500 };

// Ganzzahlige Prozente, Summe immer 100. Ändert ein Regler seinen Wert, teilen die beiden anderen den Rest im bisherigen Verhältnis.
export function anteilSetzen(auf, key, wert) {
  const keys = ["a", "b", "c"];
  const v = Math.max(0, Math.min(100, Math.round(Number(wert) || 0)));
  const andere = keys.filter((k) => k !== key);
  const rest = 100 - v;
  const sum = andere.reduce((s, k) => s + (auf[k] || 0), 0);
  const out = { ...auf, [key]: v };
  if (sum <= 0) { out[andere[0]] = Math.ceil(rest / 2); out[andere[1]] = Math.floor(rest / 2); return out; }
  const x = Math.round((rest * (auf[andere[0]] || 0)) / sum);
  out[andere[0]] = x;
  out[andere[1]] = rest - x;
  return out;
}

export function aufteilungNormal(auf) {
  const a = { ...AUFTEILUNG_STD, ...(auf || {}) };
  a.vermoegen = Math.max(0, Math.round(Number(a.vermoegen) || 0));
  a.tranche = clampTranche(a.tranche);
  a.sparplan = Math.max(0, Math.round(Number(a.sparplan) || 0));
  ["a", "b", "c"].forEach((k) => (a[k] = Math.max(0, Math.min(100, Math.round(Number(a[k]) || 0)))));
  const s = a.a + a.b + a.c;
  if (s !== 100) { // reparieren: Abweichung in A
    a.a = Math.max(0, a.a + 100 - s);
    const s2 = a.a + a.b + a.c;
    if (s2 !== 100) { a.a = 80; a.b = 10; a.c = 10; }
  }
  return a;
}

export const betraege = (auf) => ({ a: (auf.vermoegen * auf.a) / 100, b: (auf.vermoegen * auf.b) / 100, c: (auf.vermoegen * auf.c) / 100 });

// Wetten-Budget: nur «Kaufen»-Wetten erhalten Geld (Meiden = keine Position). Reicht das Budget nicht für alle Wetten
// in Mindesttranchen-Grösse, erhalten die Wetten mit der höchsten Trefferquote eine Tranche, die übrigen keine.
export function wettenBetraege(wetten, budget, tranche) {
  const kauf = wetten.filter((w) => w.richtung === "kaufen" && w.status !== "abgeschlossen");
  const sortiert = [...kauf].sort((x, y) => (y.trefferquote?.wert ?? -1) - (x.trefferquote?.wert ?? -1));
  const nMax = tranche > 0 ? Math.floor((budget + 1e-6) / tranche) : sortiert.length;
  const n = Math.min(sortiert.length, nMax);
  const jeWette = n > 0 ? budget / n : 0;
  const out = {};
  wetten.forEach((w) => { out[w.id] = { chf: 0, grund: w.richtung === "meiden" ? "meiden" : "budget" }; });
  sortiert.slice(0, n).forEach((w) => { out[w.id] = { chf: jeWette, grund: null }; });
  return { proWette: out, n, nKauf: sortiert.length, jeWette };
}

const REG = { usa: "USA", europa: "Europa & übrige Industrieländer", schweiz: "Schweiz", japan: "Japan", em: "Schwellenländer" };
export function satellitAnteil(risiko) { return risiko < 35 ? 0 : risiko < 55 ? 5 : risiko < 80 ? 10 : 15; } // % des Aktienteils

// Modellportfolio Bereich A. ctx: { haus, etfs (etf-universum.etfs), favoriten (strategie.favoriten), themen (themen.json.themen), themenEtfs (themen-etfs.themen) }
export function modellA(ctx, p, betrag, tranche = MIN_TRANCHE_STD) {
  const { haus, etfs, favoriten, themen, themenEtfs } = ctx;
  const ak = anlageklassen(haus, p);
  const { w } = regionsGewichte(haus, { markus: false });
  const satPct = satellitAnteil(p.risiko);
  const etPct = p.etAnteil;
  const aktien = ak.aktien;
  const satW = (aktien * satPct) / 100;
  const etW = (aktien * etPct) / 100;
  const kernW = aktien - satW - etW;
  const pos = [];
  Object.keys(REG).forEach((r) => { const e = etfFuer(etfs, r); pos.push({ id: "kern-" + r, typ: "etf", klasse: "aktien", baustein: "kern", name: "Aktien " + REG[r], e, w: (kernW * w[r]) / 100 }); });
  // Einzeltitel-Favoriten: Schweiz = Schweizer Anteil, Schwellenländer = EM-Anteil, Welt = USA + Europa + Japan
  const gruppen = [["ch", w.schweiz], ["welt", w.usa + w.europa + w.japan], ["em", w.em]];
  const maxTitel = tranche > 0 && betrag > 0 ? Math.floor((betrag * etW) / 100 / tranche + 1e-9) : 15;
  const nSoll = Math.min(15, Math.round(6 + (p.risiko / 100) * 9));
  const nGes = Math.max(0, Math.min(nSoll, maxTitel));
  let vergeben = 0;
  const anz = {};
  gruppen.forEach(([g, gw], i) => {
    const n = i === gruppen.length - 1 ? nGes - vergeben : Math.round((nGes * gw) / 100);
    anz[g] = Math.max(0, Math.min(n, (favoriten?.[g]?.titel || []).length));
    vergeben += anz[g];
  });
  const gedeckt = gruppen.filter(([g]) => anz[g] > 0);
  const gwSum = gedeckt.reduce((s, [, gw]) => s + gw, 0);
  gedeckt.forEach(([g, gw]) => {
    const liste = favoriten[g].titel.slice(0, anz[g]);
    liste.forEach((t) => pos.push({ id: "fav-" + t.s, typ: "aktie", klasse: "aktien", baustein: "favorit", gruppe: g, name: t.n, t, w: (etW * gw) / gwSum / liste.length }));
  });
  if (!gedeckt.length && etW > 0) { // Betrag zu klein für Einzeltitel: Anteil bleibt im ETF-Kern
    pos.filter((x) => x.baustein === "kern").forEach((x) => (x.w += (etW * w[x.id.slice(5)]) / 100));
  }
  // Megathemen-Beimischung: die drei attraktivsten Themen mit passendem, an der SIX kotiertem ETF, gleich gewichtet
  const thKand = (themen || []).filter((t) => t.status === "vollstaendig" && themenEtfs?.[t.id]?.etf && etfs.find((e) => e.id === themenEtfs[t.id].etf && e.aktiv !== false))
    .sort((a, b) => (b.einschaetzung?.attraktivitaet ?? 0) - (a.einschaetzung?.attraktivitaet ?? 0) || (a.reihe ?? 99) - (b.reihe ?? 99)).slice(0, satW > 0 ? (tranche > 0 && betrag > 0 ? Math.min(3, Math.floor((betrag * satW) / 100 / tranche + 1e-9)) : 3) : 0); // nur so viele Themen, wie Mindesttranchen Platz haben
  thKand.forEach((t) => pos.push({ id: "thema-" + t.id, typ: "etf", klasse: "aktien", baustein: "thema", satellit: true, name: t.name + " · Megathema", thema: t, e: etfs.find((e) => e.id === themenEtfs[t.id].etf), w: satW / thKand.length }));
  if (!thKand.length && satW > 0) pos.filter((x) => x.baustein === "kern").forEach((x) => (x.w += (satW * w[x.id.slice(5)]) / 100));
  pos.push({ id: "obli-staat", typ: "etf", klasse: "obli", baustein: "obli", name: "Obligationen CHF Staat", e: etfFuer(etfs, "obliStaat"), w: ak.obli / 2 });
  pos.push({ id: "obli-firma", typ: "etf", klasse: "obli", baustein: "obli", name: "Obligationen CHF Unternehmen", e: etfFuer(etfs, "obliFirma"), w: ak.obli / 2 });
  pos.push({ id: "gold", typ: "etf", klasse: "gold", baustein: "gold", name: "Gold", e: etfFuer(etfs, "gold"), w: ak.gold });
  if (ak.liq > 0) pos.push({ id: "liq", typ: "konto", klasse: "liq", baustein: "liq", name: "Liquidität (Konto)", w: ak.liq });
  const roh = pos.filter((x) => x.w > 0.01);
  const t = mindesttrancheAnwenden(roh, betrag, tranche);
  const final = t.pos.map((x) => ({ ...x, chf: (betrag * x.w) / 100 }));
  return { ak, w, satPct, etPct, positionen: final, entfernt: t.entfernt, nTitel: final.filter((x) => x.typ === "aktie").length, nSoll, maxTitel };
}

// Sparplan: monatlicher Betrag nur in ETFs (Kern, Obligationen, Gold, Megathemen) im Verhältnis des Modells; Positionen unter
// CHF 50 werden der grössten ETF-Position zugeschlagen; auf CHF 5 gerundet.
export function sparplan(positionen, monat) {
  const etf = positionen.filter((x) => x.typ === "etf" && x.e);
  const sum = etf.reduce((s, x) => s + x.w, 0);
  if (!(monat > 0) || !sum) return [];
  let rows = etf.map((x) => ({ id: x.id, name: x.name, e: x.e, chf: (monat * x.w) / sum }));
  rows.sort((a, b) => b.chf - a.chf);
  const klein = rows.filter((r) => r.chf < 50);
  rows = rows.filter((r) => r.chf >= 50);
  if (!rows.length) return [{ ...etf.sort((a, b) => b.w - a.w)[0], chf: monat }].map((x) => ({ id: x.id, name: x.name, e: x.e, chf: monat }));
  rows[0].chf += klein.reduce((s, r) => s + r.chf, 0);
  rows.forEach((r) => (r.chf = Math.round(r.chf / 5) * 5));
  const diff = monat - rows.reduce((s, r) => s + r.chf, 0);
  rows[0].chf += diff;
  return rows;
}

// Status einer Wette in Worten (für Liste und Detail)
export function wetteStatus(w) {
  if (w.status === "geplant") return { txt: "geplant", cls: "info" };
  if (w.status === "offen") return { txt: "läuft", cls: "dark" };
  if (w.status === "abgeschlossen") return w.ergebnis?.erfolg ? { txt: "Erfolg", cls: "pos" } : { txt: "Misserfolg", cls: "neg" };
  return { txt: "keine Daten", cls: "warn" };
}
