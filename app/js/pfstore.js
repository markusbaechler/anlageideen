// «Mein Portfolio» (Output 3): Speicher im Browser (localStorage), versioniert und serialisierbar.
//   { v: 1, modus: "pct" | "chf", betrag, positionen: [Position], erstellt, geaendert }
//   Position: { id, typ: "aktie" | "etf" | "extra" | "frei" | "konto", ref, thema?, name?, wert, art?, eingabe? }
//     aktie  = Titel aus einem Megathema (ref = Symbol, thema = Themen-ID)
//     etf    = ETF aus dem SIX-Universum (ref = Ticker)
//     extra  = per Wunschliste nachgeführter Titel (ref = Symbol, Daten in extra.json)
//     frei   = freie Eingabe (Ticker/ISIN), Daten folgen mit dem nächsten Update (eingabe, art)
//     konto  = Liquidität in CHF
//   wert = Gewicht in Prozent (modus «pct») bzw. Betrag in CHF (modus «chf»).
// Login-Vorbereitung: nur ladenRemote/speichernRemote ersetzen; die App liest und schreibt ausschliesslich über pfLaden/pfSpeichern.
import { store } from "./data.js";

export const PF_VERSION = 1;
const KEY = "portfolio";
export const FREI_ARTEN = {
  aktie: "Aktie", etf: "ETF auf Aktien", "etf-obli": "ETF auf Obligationen", "etf-gold": "Gold-ETF/-Produkt", andere: "Anderes (Rohstoffe, Fonds …)",
};
export const FREI_KLASSE = { aktie: "aktien", etf: "aktien", "etf-obli": "obli", "etf-gold": "gold", andere: "andere" };

async function ladenRemote() { return null; } // später: GET /portfolio mit auth.authHeaders()
async function speichernRemote(_pf) { /* später: PUT /portfolio */ }
export { ladenRemote };

export const neueId = () => Math.random().toString(36).slice(2, 9);
export const leer = () => { const j = new Date().toISOString(); return { v: PF_VERSION, modus: "pct", betrag: 100000, positionen: [], erstellt: j, geaendert: j }; };

const gueltig = (p) => p && typeof p === "object" && ["aktie", "etf", "extra", "frei", "konto"].includes(p.typ) && Number.isFinite(Number(p.wert)) && Number(p.wert) >= 0;

export function pfLaden() {
  const raw = store.get(KEY);
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.positionen)) return leer();
  const pf = { ...leer(), ...raw, modus: raw.modus === "chf" ? "chf" : "pct" };
  pf.betrag = Number(pf.betrag) > 0 ? Number(pf.betrag) : 100000;
  pf.positionen = raw.positionen.filter(gueltig).map((p) => ({ ...p, id: p.id || neueId(), wert: Number(p.wert) }));
  return pf;
}
export function pfSpeichern(pf) {
  const out = { ...pf, v: PF_VERSION, geaendert: new Date().toISOString() };
  store.set(KEY, out);
  speichernRemote(out);
  return out;
}
export const pfLoeschen = () => { store.del(KEY); };
export const pfHatPositionen = () => (pfLaden().positionen || []).length > 0;

// Summe der Eingaben (Prozent bzw. CHF)
export const pfSumme = (pf) => pf.positionen.reduce((s, p) => s + (Number(p.wert) || 0), 0);
// Normiertes Gewicht in % des Gesamtportfolios (Summe der Eingaben = 100 %)
export const pfGewichtPct = (pf, p) => { const s = pfSumme(pf); return s > 0 ? ((Number(p.wert) || 0) / s) * 100 : 0; };
// Gesamtbetrag in CHF (Betrag-Modus: Summe, Prozent-Modus: gewählter Anlagebetrag)
export const pfBetragChf = (pf) => (pf.modus === "chf" ? pfSumme(pf) : pf.betrag);
export function pfModusWechseln(pf, neu) {
  if (neu === pf.modus) return pf;
  const out = { ...pf, positionen: pf.positionen.map((p) => ({ ...p })) };
  if (neu === "chf") {
    const T = pf.betrag || 100000;
    out.positionen.forEach((p) => { p.wert = Math.round((p.wert * T) / 100); });
  } else {
    const s = pfSumme(pf);
    out.betrag = s > 0 ? Math.round(s) : pf.betrag;
    out.positionen.forEach((p) => { p.wert = s > 0 ? Math.round(((p.wert / s) * 100) * 10) / 10 : 0; });
  }
  out.modus = neu;
  return out;
}

export const normEingabe = (s) => String(s || "").trim().toUpperCase().replace(/\s+/g, "");
export const istIsin = (s) => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(normEingabe(s));
export const istTicker = (s) => /^[A-Z0-9][A-Z0-9.\-^=]{0,14}$/.test(normEingabe(s));
// Zahl aus Eingabe lesen (12,5 · 12.5 · 1’000)
export const parseZahl = (s) => { const n = Number(String(s ?? "").replace(/[’'\s]/g, "").replace(",", ".")); return Number.isFinite(n) && n >= 0 ? n : null; };
