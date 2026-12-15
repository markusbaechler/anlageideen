// Rechenkern von Anlageideen 4.0: zwei Teile – Kern (ETF-Kern nach Profil + Sparplan) und Megathemen (bewusste Wette).
// Intern bleiben die Schlüssel a (Kern) und d (Megathemen); b und c (bis 3.5 Konjunktur und Trend) sind immer 0 und werden beim Laden in den Kern verschoben.
// Reine Funktionen ohne DOM, in Node testbar (tests/modell.test.mjs). Keine Anlageberatung: Modellrechnungen.
import { anlageklassen, regionsGewichte, etfFuer } from "./genius.js";
import { mindesttrancheAnwenden, MIN_TRANCHE_STD, clampTranche } from "./tranchen.js";

export const TOEPFE = ["a", "b", "c", "d"];
// Standard für neue Nutzer seit 3.5: A 90 %, B 0 %, C 0 %, D 10 % (B und C ohne Wetten). Gespeicherte Stände bleiben unverändert.
// Früher (bis 3.4): A 70 %, B 10 %, C 10 %, D 10 %. Gespeicherte Stände aus 3.0 (ohne D) behalten ihre
// Aufteilung und erhalten D = 0 % (siehe aufteilungNormal), damit sich nichts unbemerkt verschiebt.
export const AUFTEILUNG_STD = { vermoegen: 100000, a: 90, b: 0, c: 0, d: 10, tranche: MIN_TRANCHE_STD, sparplan: 500 };

export const SCHRITT = 5; // Regler A–D in 5-%-Schritten (seit 3.1.1)

// Verteilt «rest» Prozent auf «keys» im bisherigen Verhältnis dieser Töpfe (alle 0: zu gleichen Teilen).
// Alle Werte ganzzahlig, Summe genau «rest». «raster» = Schrittweite der übrigen Töpfe (5), ausser der Rest selbst
// ist kein Vielfaches davon (gespeicherter Wert nicht im 5er-Raster) – dann ganze Prozente.
function verteilen(auf, keys, rest, raster) {
  const sum = keys.reduce((s, k) => s + (auf[k] || 0), 0);
  const r = rest % raster === 0 ? raster : 1;
  const einh = rest / r;
  const roh = keys.map((k) => (sum > 0 ? (einh * (auf[k] || 0)) / sum : einh / keys.length));
  const ganz = roh.map(Math.floor);
  let fehlt = einh - ganz.reduce((s, x) => s + x, 0);
  const reihe = roh.map((x, i) => [x - ganz[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; fehlt > 0; j++, fehlt--) ganz[reihe[j % reihe.length][1]]++;
  const out = {};
  keys.forEach((k, i) => (out[k] = ganz[i] * r));
  return out;
}

// Summe immer 100. Der geänderte Regler rastet auf das 5-%-Raster ein (0, 5, …, 100); die übrigen Töpfe teilen den Rest
// im bisherigen Verhältnis und landen dabei ebenfalls im 5-%-Raster (grösster Rest).
export function anteilSetzen(auf, key, wert) {
  const v = Math.max(0, Math.min(100, Math.round((Number(wert) || 0) / SCHRITT) * SCHRITT));
  const andere = TOEPFE.filter((k) => k !== key);
  return { ...auf, [key]: v, ...verteilen(auf, andere, 100 - v, SCHRITT) };
}

// −/+-Tasten und Pfeiltasten: ein 5-%-Schritt. Steht der Regler nicht im Raster (alter gespeicherter Wert), springt er
// zuerst auf das nächste Raster in dieser Richtung (z. B. 33 → 35 bzw. 30). Ist die Änderung nicht möglich (0 % bzw. 100 %,
// oder die übrigen Töpfe können nichts mehr abgeben), bleibt alles unverändert.
export function anteilSchritt(auf, key, richtung) {
  const cur = Math.max(0, Math.min(100, Math.round(Number(auf[key]) || 0)));
  const ziel = richtung > 0 ? Math.min(100, (Math.floor(cur / SCHRITT) + 1) * SCHRITT) : Math.max(0, (Math.ceil(cur / SCHRITT) - 1) * SCHRITT);
  if (ziel === cur) return { ...auf };
  const andere = TOEPFE.filter((k) => k !== key);
  if (ziel > cur && andere.every((k) => !(auf[k] > 0))) return { ...auf };
  return anteilSetzen(auf, key, ziel);
}

export function aufteilungNormal(auf) {
  const alt = auf && typeof auf === "object" && auf.a != null && auf.d == null; // Stand aus 3.0 mit drei Töpfen
  const a = { ...AUFTEILUNG_STD, ...(alt ? { d: 0 } : {}), ...(auf || {}) };
  a.vermoegen = Math.max(0, Math.round(Number(a.vermoegen) || 0));
  a.tranche = clampTranche(a.tranche);
  a.sparplan = Math.max(0, Math.round(Number(a.sparplan) || 0));
  TOEPFE.forEach((k) => (a[k] = Math.max(0, Math.min(100, Math.round(Number(a[k]) || 0)))));
  // 4.0: B und C gibt es nicht mehr – ihr Anteil geht in den Kern
  a.a = a.a + a.b + a.c; a.b = 0; a.c = 0;
  const s = a.a + a.b + a.c + a.d;
  if (s !== 100) { // reparieren: Abweichung in A
    a.a = Math.max(0, a.a + 100 - s);
    const s2 = a.a + a.b + a.c + a.d;
    if (s2 !== 100) { a.a = AUFTEILUNG_STD.a; a.b = AUFTEILUNG_STD.b; a.c = AUFTEILUNG_STD.c; a.d = AUFTEILUNG_STD.d; }
  }
  return a;
}

// 4.0: ein Regler Kern ↔ Megathemen. wert = Anteil Megathemen in %, rastet auf 5 % ein; Kern = Rest.
export function megaSetzen(auf, wert) {
  const d = Math.max(0, Math.min(100, Math.round((Number(wert) || 0) / SCHRITT) * SCHRITT));
  return { ...auf, a: 100 - d, b: 0, c: 0, d };
}
// −/+ und Pfeiltasten: ein 5-%-Schritt; ausserhalb des Rasters zuerst aufs nächste Raster in dieser Richtung
export function megaSchritt(auf, richtung) {
  const cur = Math.max(0, Math.min(100, Math.round(Number(auf.d) || 0)));
  const ziel = richtung > 0 ? Math.min(100, (Math.floor(cur / SCHRITT) + 1) * SCHRITT) : Math.max(0, (Math.ceil(cur / SCHRITT) - 1) * SCHRITT);
  return ziel === cur ? { ...auf } : megaSetzen(auf, ziel);
}

export const betraege = (auf) => ({ a: (auf.vermoegen * auf.a) / 100, b: (auf.vermoegen * auf.b) / 100, c: (auf.vermoegen * auf.c) / 100, d: (auf.vermoegen * (auf.d || 0)) / 100 });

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

// Kern (früher Bereich A): ETF-Kern nach Regionen, Obligationen, Gold, Liquidität. Seit 4.0 ohne Einzeltitel.
// Seit 3.1 ohne Megathemen-Beimischung (die stehen separat). ctx: { haus, etfs (etf-universum.etfs) }; Favoriten werden seit 4.0 ignoriert
export function modellA(ctx, p, betrag, tranche = MIN_TRANCHE_STD) {
  const { haus, etfs, favoriten } = ctx;
  const ak = anlageklassen(haus, p);
  const { w } = regionsGewichte(haus, { markus: false });
  const etPct = 0; // 4.0: keine Einzeltitel-Favoriten mehr (strenger Test analyse37 nicht bestanden) – Aktien nur über ETFs
  const aktien = ak.aktien;
  const etW = (aktien * etPct) / 100;
  const kernW = aktien - etW;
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
  pos.push({ id: "obli-staat", typ: "etf", klasse: "obli", baustein: "obli", name: "Obligationen CHF Staat", e: etfFuer(etfs, "obliStaat"), w: ak.obli / 2 });
  pos.push({ id: "obli-firma", typ: "etf", klasse: "obli", baustein: "obli", name: "Obligationen CHF Unternehmen", e: etfFuer(etfs, "obliFirma"), w: ak.obli / 2 });
  pos.push({ id: "gold", typ: "etf", klasse: "gold", baustein: "gold", name: "Gold", e: etfFuer(etfs, "gold"), w: ak.gold });
  if (ak.liq > 0) pos.push({ id: "liq", typ: "konto", klasse: "liq", baustein: "liq", name: "Liquidität (Konto)", w: ak.liq });
  const roh = pos.filter((x) => x.w > 0.01);
  const t = mindesttrancheAnwenden(roh, betrag, tranche);
  const final = t.pos.map((x) => ({ ...x, chf: (betrag * x.w) / 100 }));
  return { ak, w, etPct, positionen: final, entfernt: t.entfernt, nTitel: final.filter((x) => x.typ === "aktie").length, nSoll, maxTitel };
}

// Sparplan: monatlicher Betrag nur in ETFs von A (Kern, Obligationen, Gold) im Verhältnis des Modells; Positionen unter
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

// ---------------------------------------------------------------- Megathemen (früher Bereich D)
// Bevorzugter ETF eines Themas für den Vorschlag: zuerst Fonds, die das Kriterium erfüllen (SIX, ≥ 200 Mio. CHF),
// dann Passung «passend» vor «teilweise», dann mit CHF-Linie, dann grösserer Fonds. Rückgabe { etf, linie } oder null.
// 3.3: hatKurs(symbol) – optional; Linien ohne Kurs werden nicht vorgeschlagen (z. B. wenn keine Quelle einen Kurs liefert)
export function etfVorschlag(etfs, hatKurs = null) {
  const ok = (l) => !hatKurs || hatKurs(l.s);
  const kand = (etfs || []).filter((e) => (e.linien || []).some(ok) && e.passung !== "keiner");
  if (!kand.length) return null;
  const rang = (e) => [e.kriterienOk ? 0 : 1, e.passung === "passend" ? 0 : 1, e.linien.some((l) => l.ccy === "CHF" && ok(l)) ? 0 : 1, -(e.groesseChfMio || 0)];
  const s = [...kand].sort((x, y) => { const a = rang(x), b = rang(y); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; });
  const etf = s[0];
  if (!etf.kriterienOk) return null; // kleine Fonds werden gezeigt, aber nicht vorgeschlagen
  const lin = etf.linien.filter(ok);
  const linie = lin.find((l) => l.ccy === "CHF") || lin.find((l) => l.ccy === "USD") || lin[0];
  return { etf, linie };
}

// Betrag D gleichmässig auf die gewählten Themen. Nur Themen mit vorschlagbarem ETF erhalten Geld. Reicht der Betrag nicht
// für alle in Mindesttranchen-Grösse, erhalten die Themen in der übergebenen Reihenfolge (App: Attraktivität absteigend)
// je eine Tranche, die übrigen nichts. themen: [{ id, etf: {etf, linie} | null }]
export function themenBetraege(themen, budget, tranche) {
  const out = {};
  const mitEtf = themen.filter((t) => t.etf);
  themen.forEach((t) => { out[t.id] = { chf: 0, grund: t.etf ? "budget" : "kein-etf" }; });
  const nMax = tranche > 0 ? Math.floor((budget + 1e-6) / tranche) : mitEtf.length;
  const n = Math.max(0, Math.min(mitEtf.length, nMax));
  const jeThema = n > 0 ? budget / n : 0;
  mitEtf.slice(0, n).forEach((t) => { out[t.id] = { chf: jeThema, grund: null }; });
  return { proThema: out, n, nGewaehlt: themen.length, nMitEtf: mitEtf.length, jeThema };
}

// Status einer Wette in Worten (für Liste und Detail)
export function wetteStatus(w) {
  if (w.status === "geplant") return { txt: "geplant", cls: "info" };
  if (w.status === "offen") return { txt: "läuft", cls: "dark" };
  if (w.status === "abgeschlossen") return w.ergebnis?.erfolg ? { txt: "Erfolg", cls: "pos" } : { txt: "Misserfolg", cls: "neg" };
  return { txt: "keine Daten", cls: "warn" };
}
