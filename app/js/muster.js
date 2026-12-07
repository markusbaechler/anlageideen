// Musterportfolio zum gespeicherten Profil (Output 1: mit Einzeltiteln, Output 2: nur ETFs).
// Eine einzige Rechenstelle für den Anlagevorschlag (viewAnlage) und den Vergleich in «Mein Portfolio».
// Reine Funktionen, ohne DOM: in Node testbar.
import { satellitBerechnen, satellitPositionen, standardWahl } from "./themenmix.js";
import { anlageklassen, regionsGewichte, etfFuer, einzeltitelAuswahl, REG_NAME, REG_KEYS, MIN_POSITION } from "./genius.js";
import { mindesttrancheAnwenden, MIN_TRANCHE_STD } from "./tranchen.js";

export const ETF_KLASSE = { gold: "gold", obligationen: "obli", rohstoffe: "andere" };
export const klasseVonBaustein = (b) => ETF_KLASSE[b] || "aktien";

// Standard-Einstellungen des Anlagevorschlags (gleiche Schlüssel wie «ergebnisOpt» im localStorage)
export const musterOptionen = (haus, p, gespeichert = null) => ({ markus: false, betrag: 100000, schweiz: haus.modell.schweizAnteil, out: "1", et: p.etAnteil, ...(gespeichert || {}) });

// «neutral» | «sicht». Ohne neue Einstellung gilt der alte Schalter st.markus.
export function regionenModus(st) {
  if (st && (st.regionen === "neutral" || st.regionen === "sicht")) return st.regionen;
  return st && st.markus ? "sicht" : "neutral";
}

// ctx: { haus, etfs (uni.etfs), det (etf-details.etfs), alleTitel, themenEtf (themen-etfs.json -> themen), themenName }, p: abgeleitetes Profil,
// st: Optionen, sicht: persönliche Sicht, wahl: Themen-Auswahl (themenmix.js; ohne Auswahl wie bisher)
export function musterBerechnen(ctx, p, st, sicht, wahl = standardWahl()) {
  const { haus, etfs, det, alleTitel } = ctx;
  const regs = REG_KEYS;
  const ak = anlageklassen(haus, p);
  // Regionengewichtung: eine einzige Steuerung. Die Faktoren der persönlichen Sicht sind immer die Voreinstellung,
  // ausser die Gewichtung steht auf «neutral» (alle ×1). Früher schaltete «st.markus» die Sicht zu; das entspricht
  // jetzt regionen = "sicht" (Migration in regionenModus).
  const modus = regionenModus(st);
  const faktoren = modus === "neutral" ? null : sicht.regionFaktoren;
  const { w, neutral, tilt } = regionsGewichte(haus, { markus: modus !== "neutral", schweiz: st.schweiz, faktoren });
  const hausW = regionsGewichte(haus, { markus: false, schweiz: st.schweiz }).w;
  // Themen-Satellit: eigener Block aus dem Aktienteil; der Rest wird wie bisher aufgeteilt (Regionen-Kern plus allgemeine Einzeltitel)
  const B = st.betrag || 0;
  const minChf = st.minTrancheChf ?? MIN_TRANCHE_STD;
  const minPos = B > 0 && minChf > 0 ? Math.max(MIN_POSITION, (minChf / B) * 100) : MIN_POSITION;
  const sat = satellitBerechnen(ctx, wahl, { aktienW: ak.aktien, p, faktoren, minPos });
  const et = st.et;
  const A1 = ak.aktien - sat.platziert1, A2 = ak.aktien - sat.platziert2; // Aktienteil ohne Satellit (Variante A / Variante B)
  const sleeve = (A1 * et) / 100;
  const aus = einzeltitelAuswahl(alleTitel, w, p, { ausschluss: sat.symbole, sleeve, minPos });
  const parts = [
    { n: "Aktien", w: ak.aktien, c: "#3554F4" }, { n: "Obligationen CHF", w: ak.obli, c: "#00C2A8" },
    { n: "Gold", w: ak.gold, c: "#FFB020" }, { n: "Liquidität", w: ak.liq, c: "#C5CADB" },
  ];
  const etfRows = [];
  regs.forEach((r) => { etfRows.push({ key: r, name: "Aktien " + REG_NAME[r], w: (A2 * w[r]) / 100, e: etfFuer(etfs, r) }); });
  etfRows.push({ key: "obliStaat", name: "Obligationen CHF Staat", w: ak.obli / 2, e: etfFuer(etfs, "obliStaat") });
  etfRows.push({ key: "obliFirma", name: "Obligationen CHF Unternehmen", w: ak.obli / 2, e: etfFuer(etfs, "obliFirma") });
  etfRows.push({ key: "gold", name: "Gold", w: ak.gold, e: etfFuer(etfs, "gold") });
  const satRows2 = sat.themen.filter((x) => x.out2 === "etf").map((x) => ({ key: "th-" + x.id, name: x.name + " · Megathema", w: x.share, e: x.e, thema: x }));
  const satEtf1 = sat.themen.filter((x) => x.out1 === "etf").map((x) => ({ key: "th-" + x.id, name: x.name + " · Megathema", w: x.share, e: x.e, thema: x }));
  const terGes = [...etfRows, ...satRows2].reduce((s, r) => s + (r.e ? r.e.ter * r.w : 0), 0) / Math.max(1, [...etfRows, ...satRows2].reduce((s, r) => s + r.w, 0));
  const etfKern = regs.map((r) => ({ key: r, name: "Aktien " + REG_NAME[r] + (aus.gedeckt.includes(r) ? " (Kern)" : ""), w: ((A1 - sleeve) * w[r]) / 100 + (aus.gedeckt.includes(r) ? 0 : (sleeve * w[r]) / 100), e: etfFuer(etfs, r) }));
  const sleeveEff = aus.titel.reduce((s2, t) => s2 + (sleeve * t.gewichtImSleeve) / 100, 0);
  const dt = (e) => (e ? det[e.ticker] : null);
  const kl = (k) => (k === "gold" ? "gold" : k === "obliStaat" || k === "obliFirma" ? "obli" : "aktien");
  const konto = ak.liq ? [{ w: ak.liq, klasse: "liq", typ: "konto" }] : [];
  const pos1 = [
    ...satellitPositionen(sat, "1"),
    ...aus.titel.map((t) => ({ w: (sleeve * t.gewichtImSleeve) / 100, klasse: "aktien", typ: "aktie", t })),
    ...etfKern.filter((r) => r.w > 0.05).map((r) => ({ w: r.w, klasse: "aktien", typ: "etf", e: r.e, det: dt(r.e) })),
    ...etfRows.slice(5).filter((r) => r.w > 0.05).map((r) => ({ w: r.w, klasse: kl(r.key), typ: "etf", e: r.e, det: dt(r.e) })),
    ...konto,
  ];
  const pos2 = [...etfRows.filter((r) => r.w > 0.05).map((r) => ({ w: r.w, klasse: kl(r.key), typ: "etf", e: r.e, det: dt(r.e) })), ...satellitPositionen(sat, "2"), ...konto];
  // Mindesttranche auf alle investierten Positionen (Einzeltitel, Regionen-ETFs, Themen-ETFs, Obligationen, Gold)
  const t1 = mindesttrancheAnwenden(pos1, B, minChf), t2 = mindesttrancheAnwenden(pos2, B, minChf);
  const tranche = { minChf, minPos, betrag: B, entfernt1: t1.entfernt, entfernt2: t2.entfernt };
  return { ak, w, hausW, neutral, tilt, aus, et, B, parts, etfRows, satRows2, satEtf1, sat, terGes, sleeve, etfKern, sleeveEff, pos1: t1.pos, pos2: t2.pos, tranche, regionenModus: modus };
}
