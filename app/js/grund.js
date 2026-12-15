// Begründungen in der App (A-Favoriten, D-Themen) aus vorhandenen Kennzahlen, plus Prüfung «keine erfundenen Zahlen».
// Fehlt ein Wert, fällt der Teil weg – keine Füllsätze.
import { num, datum } from "./ui.js";

const ok = (v) => v !== null && v !== undefined && !Number.isNaN(v);
const pz = (v, nd = 0) => (v > 0 ? "+" : "") + num(v, nd) + " %";
const liste = (xs) => (xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " und " + xs[xs.length - 1]);

// A · Einzeltitel-Favorit: t = { n, kz: { roe, umsW, kgvF, anz, pot, mittel }, staerken, score }, stand ISO
export function grundFavorit(t, stand) {
  const kz = t.kz || {};
  const teile = [];
  if (ok(kz.roe)) teile.push("Eigenkapitalrendite " + num(kz.roe, 0) + " %");
  if (ok(kz.umsW)) teile.push("Umsatz " + pz(kz.umsW) + " zum Vorjahr");
  if (ok(kz.kgvF)) teile.push("erwartetes KGV " + num(kz.kgvF, 1));
  const s = [];
  if (teile.length) s.push(t.n + ": " + liste(teile) + " (Yahoo Finance" + (stand ? ", Stand " + datum(stand) : "") + ").");
  if (ok(kz.anz) && kz.anz > 0) s.push(kz.anz + " Analysten" + (ok(kz.mittel) ? " mit Konsens " + num(kz.mittel, 1) + " (1 = Kaufen bis 5 = Verkaufen)" : "") + (ok(kz.pot) ? ", mittleres Kursziel " + pz(kz.pot) + " über dem Kurs" : "") + ".");
  if ((t.staerken || []).length && ok(t.score)) s.push("Im Vergleich zum Pool stark bei " + liste(t.staerken) + " – darum Score " + t.score + " von 100.");
  return s.slice(0, 3);
}

// D · Thema: t aus themen.json (einschaetzung.kennzahlen, treiber)
export function grundThema(t) {
  const e = t.einschaetzung || {};
  const k = e.kennzahlen || {};
  const s = [];
  const a = [];
  if (ok(k.umsatzWachstumMedian)) a.push("Umsatz im Median " + pz(k.umsatzWachstumMedian, 1));
  if (ok(k.anteilKaufen)) a.push(num(k.anteilKaufen, 0) + " % mit Analysten-Konsens «Kaufen»");
  if (ok(k.potenzialMedian)) a.push("mittleres Kursziel " + pz(k.potenzialMedian, 0));
  if (a.length && ok(k.anzahlTitel)) s.push("Die " + k.anzahlTitel + " Titel des Themas: " + liste(a) + " (Yahoo Finance" + (e.datum ? ", Stand " + datum(e.datum) : "") + ").");
  if ((t.treiber || []).length) s.push("Treiber: " + t.treiber[0] + ".");
  if (ok(k.kgvMedian) && e.bewertungsniveau) s.push("Bewertung " + e.bewertungsniveau + " (KGV-Median " + num(k.kgvMedian, 1) + ")" + (e.momentum ? ", Momentum " + e.momentum : "") + ".");
  return s.slice(0, 3);
}

// Zahlen in einem Text (Datumsangaben separat). Liefert { zahlen: [Number], daten: [ISO] }
export function zahlenIn(text) {
  const daten = [];
  let t = String(text).replace(/(\d{2})\.(\d{2})\.(\d{4})/g, (_, d, m, y) => { daten.push(y + "-" + m + "-" + d); return " "; });
  t = t.replace(/\b\d+\.[A-Z]{1,3}\b/g, " ").replace(/[A-Z][A-Za-z]*\d[\w.]*/g, " "); // Tickersymbole wie 2383.TW, RSI14
  const zahlen = (t.match(/[−+-]?\d[\d’]*(?:\.\d+)?/g) || []).map((s) => Number(s.replace(/’/g, "").replace("−", "-")));
  return { zahlen, daten };
}

// Alle Zahlen und ISO-Daten aus einem Objekt (rekursiv)
export function werteIn(obj, out = { zahlen: [], daten: [] }) {
  if (obj === null || obj === undefined) return out;
  if (typeof obj === "number") out.zahlen.push(obj);
  else if (typeof obj === "string") { if (/^\d{4}-\d{2}-\d{2}/.test(obj)) out.daten.push(obj.slice(0, 10)); else if (/^\d{4}$/.test(obj)) out.zahlen.push(+obj); else if (/^-?\d+(\.\d+)?$/.test(obj)) out.zahlen.push(+obj); }
  else if (Array.isArray(obj)) obj.forEach((x) => werteIn(x, out));
  else if (typeof obj === "object") Object.values(obj).forEach((x) => werteIn(x, out));
  return out;
}

// Prüft, ob jede Zahl im Text belegt ist: direkt (gerundet), als abgeleiteter Wert oder als Methodenzahl.
export const METHODE = [1, 4, 5, 10, 12, 14, 52, 100];
export function unbelegt(text, belege, abgeleitet = []) {
  const { zahlen, daten } = zahlenIn(text);
  const basis = belege.zahlen;
  // abgeleitete Werte (Median, Mittel aus den Jahresrenditen) dürfen um eine Rundungsstelle abweichen
  const passt = (z) => METHODE.includes(Math.abs(z)) || abgeleitet.some((b) => Math.abs(Math.abs(z) - Math.abs(b)) <= 0.0501) || basis.some((b) => [0, 1, 2].some((nd) => Math.abs(Math.abs(z) - Math.abs(Math.round(b * 10 ** nd) / 10 ** nd)) < 1e-9) || Math.abs(Math.abs(z) - Math.abs(b) / 1e6) < 0.006);
  return [...zahlen.filter((z) => !passt(z)).map(String), ...daten.filter((d) => !belege.daten.includes(d))];
}
