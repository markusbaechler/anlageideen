// Themen-Satellit im Anlagevorschlag: Auswahl, Gewichtung und Berechnung.
// Ein Block, eine Bedienung: Markus wählt Megathemen und gewichtet sie; daraus entstehen
//   Variante A (früher Output 1): Einzeltitel aus den gewählten Themen (Leader/Rising Stars je nach Risikoprofil)
//   Variante B (früher Output 2): ein Themen-ETF je Thema (echte SIX-Produkte, themen-etfs.json); fehlt einer, bleibt der Anteil im Regionen-Kern und es steht «kein ETF».
// Reine Funktionen ohne DOM (in Node testbar). Gespeichert wird nur die Auswahl («themenwahl» im localStorage).
import { region, MIN_POSITION } from "./genius.js";

export const WAHL_KEY = "themenwahl";
export const GEWICHT_MIN = 0.5, GEWICHT_MAX = 3, GEWICHT_STEP = 0.5;
export const ANTEIL_MIN = 0, ANTEIL_MAX = 30, ANTEIL_STEP = 1, ANTEIL_STD = 10;

const r05 = (v) => Math.round(Number(v) * 2) / 2;
export const clampGewicht = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.min(GEWICHT_MAX, Math.max(GEWICHT_MIN, r05(n))) : 1; };
export const clampAnteil = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.min(ANTEIL_MAX, Math.max(ANTEIL_MIN, Math.round(n))) : ANTEIL_STD; };
export const standardWahl = () => ({ version: 1, anteil: ANTEIL_STD, aktiv: {} });

// Gespeicherte Auswahl prüfen: nur bekannte Themen, Gewichte und Anteil in den Grenzen.
export function wahlNormieren(raw, gueltig) {
  const w = standardWahl();
  if (!raw || typeof raw !== "object") return w;
  w.anteil = raw.anteil == null ? ANTEIL_STD : clampAnteil(raw.anteil);
  Object.entries(raw.aktiv || {}).forEach(([id, g]) => { if (!gueltig || gueltig.includes(id)) w.aktiv[id] = clampGewicht(g); });
  return w;
}

// Übernahme der früheren Megathemen-Regler aus «Markus' Sicht» (Faktor > 1 = Thema bevorzugt): einmalig, nur wenn noch keine Auswahl besteht.
export function wahlAusSicht(rawSicht, gueltig) {
  const w = standardWahl();
  Object.entries(rawSicht?.themaFaktoren || {}).forEach(([id, f]) => {
    if (Number(f) > 1.05 && (!gueltig || gueltig.includes(id))) w.aktiv[id] = clampGewicht(f);
  });
  return Object.keys(w.aktiv).length ? w : null;
}

// st: Speicher mit get/set (store aus data.js)
export function wahlLaden(st, gueltig) {
  const raw = st.get(WAHL_KEY);
  if (raw && typeof raw === "object") return wahlNormieren(raw, gueltig);
  const mig = wahlAusSicht(st.get("sicht"), gueltig);
  if (mig) { st.set(WAHL_KEY, mig); return { ...mig, migriert: true }; }
  return standardWahl();
}
export const wahlSpeichern = (st, wahl) => { st.set(WAHL_KEY, { version: 1, anteil: wahl.anteil, aktiv: { ...wahl.aktiv } }); };

const KAT_RANG = { leader: 0, ch: 1, rising: 2 };

// ctx: { alleTitel, themenEtf: themen-etfs.json -> themen, etfs (Universum), det (etf-details), themenName: (id) => Name }
// opt: { aktienW (Aktienquote in % des Vermögens), p (Profil), faktoren (Regionen-Faktoren von Markus' Sicht oder null) }
export function satellitBerechnen(ctx, wahl, { aktienW, p, faktoren = null, minPos = MIN_POSITION }) {
  const { alleTitel, themenEtf = {}, etfs, det = {}, themenName = (id) => id } = ctx;
  const ids = Object.keys(wahl.aktiv).filter((id) => wahl.aktiv[id] > 0);
  const S = ids.length ? Math.min(clampAnteil(wahl.anteil), Math.max(0, aktienW)) : 0;
  const sumG = ids.reduce((s, id) => s + wahl.aktiv[id], 0) || 1;
  const okKat = p.risiko >= 55 ? ["leader", "ch", "rising"] : ["leader", "ch"];
  const f = (t) => (faktoren ? faktoren[region(t)] ?? 1 : 1);
  const benutzt = new Set();
  const dt = (e) => (e ? det[e.ticker] || null : null);
  const themen = ids.map((id) => {
    const g = wahl.aktiv[id];
    const share = (S * g) / sumG;
    const map = themenEtf[id] || null;
    const e = map?.etf ? etfs.find((x) => x.id === map.etf) || null : null;
    // Nur thematisch reine Titel («rein», sonst «stark»); breite Profiteure gehören nicht in einen Themen-Satelliten
    const basis = alleTitel
      .filter((t) => t.themaId === id && okKat.includes(t.kategorie) && t.fazit && ["Positiv", "Neutral"].includes(t.fazit.signal) && t.fazit.score != null)
      .map((t) => ({ ...t, reg: region(t) }))
      .filter((t) => f(t) > 0);
    const rein = basis.filter((t) => (t.reinheit || "rein") === "rein");
    const pool = (rein.length >= 2 ? rein : basis.filter((t) => (t.reinheit || "rein") !== "breit"))
      .sort((a, b) => b.fazit.score * f(b) - a.fazit.score * f(a) || (KAT_RANG[a.kategorie] ?? 9) - (KAT_RANG[b.kategorie] ?? 9));
    const pick = [];
    // höchstens 4 Titel, jeder mindestens MIN_POSITION % des Vermögens
    const n = share < minPos ? 0 : Math.max(1, Math.min(4, Math.round(share / 1.5), Math.floor(share / minPos + 1e-9)));
    for (const t of pool) { if (pick.length >= n) break; if (benutzt.has(t.symbol)) continue; benutzt.add(t.symbol); pick.push(t); }
    return {
      id, name: themenName(id), gewicht: g, share, e, passung: map?.passung || "keiner", hinweis: map?.hinweis || "", kern: !!map?.kern, kandidaten: map?.kandidaten || [],
      titel: pick.map((t) => ({ t, w: share / pick.length })),
      // Output 1: Titel; fehlen Titel, ersatzweise der Themen-ETF; fehlt beides, bleibt der Anteil im Kern
      out1: pick.length ? "titel" : e ? "etf" : "kern",
      // Output 2: Themen-ETF oder Kern
      out2: e ? "etf" : "kern",
      det: dt(e),
    };
  });
  const platziert1 = themen.filter((x) => x.out1 !== "kern").reduce((s, x) => s + x.share, 0);
  const platziert2 = themen.filter((x) => x.out2 !== "kern").reduce((s, x) => s + x.share, 0);
  return { themen, anteil: S, gewollt: clampAnteil(wahl.anteil), platziert1, platziert2, symbole: benutzt, ohneEtf: themen.filter((x) => !x.e), aktiv: ids.length };
}

// Positionen für Output 1 bzw. 2 (w in % des Gesamtportfolios)
export function satellitPositionen(sat, out) {
  const pos = [];
  sat.themen.forEach((x) => {
    if (out === "1" && x.out1 === "titel") x.titel.forEach(({ t, w }) => pos.push({ w, klasse: "aktien", typ: "aktie", t, themen: [x.id], satellit: true }));
    else if ((out === "1" && x.out1 === "etf") || (out === "2" && x.out2 === "etf")) pos.push({ w: x.share, klasse: "aktien", typ: "etf", e: x.e, det: x.det, themen: [x.id], satellit: true });
  });
  return pos;
}

// Verteilung auf Megathemen (% des Gesamtportfolios). Einzeltitel zählen mit ihrem Megathema, Themen-ETFs mit ihrem Thema.
export function themenVerteilung(pos) {
  const m = new Map();
  let gesamt = 0;
  pos.forEach((p) => {
    if (!(p.w > 0)) return;
    gesamt += p.w;
    let ids = null;
    if (p.typ === "aktie") ids = p.themen?.length ? p.themen : p.t?.themaId ? [p.t.themaId] : null;
    else if (p.typ === "etf" && p.themen?.length) ids = p.themen;
    if (!ids) return;
    ids.forEach((id) => {
      const x = m.get(id) || { id, w: 0, einzel: 0, etf: 0 };
      const a = p.w / ids.length;
      x.w += a; if (p.typ === "aktie") x.einzel += a; else x.etf += a;
      m.set(id, x);
    });
  });
  const liste = [...m.values()].sort((a, b) => b.w - a.w);
  const mit = liste.reduce((s, x) => s + x.w, 0);
  return { liste, mit, ohne: Math.max(0, gesamt - mit), gesamt };
}
