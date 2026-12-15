// Spielerische Ebene (abschaltbar): Erfahrungspunkte, Stufen und Abzeichen. Nur auf diesem Gerät (localStorage).
import { store } from "./data.js";

const KEY = "spiel3";
export const STUFEN = [
  { min: 0, name: "Neuling" }, { min: 30, name: "Entdecker" }, { min: 80, name: "Stratege" },
  { min: 150, name: "Saison-Profi" }, { min: 250, name: "Markt-Kenner" },
];
export const ABZEICHEN = [
  { id: "profil", name: "Profil gepackt", text: "Dein Anlegerprofil steht.", xp: 30 },
  { id: "aufteilung", name: "Vier Töpfe", text: "Du hast A, B, C und D aufgeteilt.", xp: 20 },
  { id: "themen", name: "Themen-Kenner", text: "Die Megathemen in D angesehen.", xp: 10 },
  { id: "strategie", name: "Langfrist-Blick", text: "Modellportfolio angesehen.", xp: 10 },
  { id: "saison", name: "Saison-Spürnase", text: "Saisonale Wetten angesehen.", xp: 10 },
  { id: "kurz", name: "Wochen-Scout", text: "Kurze Wetten angesehen.", xp: 10 },
  { id: "wette", name: "Genau hingeschaut", text: "Eine Wette im Detail gelesen.", xp: 10 },
  { id: "bilanz", name: "Ehrlich bilanziert", text: "Die Bilanz der Wetten geprüft.", xp: 10 },
  { id: "sparplan", name: "Dranbleiber", text: "Einen Sparplan berechnet.", xp: 15 },
  { id: "serie3", name: "3-Tage-Serie", text: "An drei Tagen in Folge da.", xp: 20 },
];
const pad = (n) => String(n).padStart(2, "0");
const heute = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };

export function laden() {
  const s = store.get(KEY);
  return s && typeof s === "object" ? { an: s.an !== false, abz: s.abz || {}, tage: Array.isArray(s.tage) ? s.tage : [] } : { an: false, abz: {}, tage: [] }; // 3.2: neu standardmässig aus (ruhiger)
}
const speichern = (s) => store.set(KEY, s);
export const aktiv = () => laden().an;
export function setAktiv(an) { const s = laden(); s.an = !!an; speichern(s); }
export function xp(s = laden()) { return ABZEICHEN.filter((a) => s.abz[a.id]).reduce((t, a) => t + a.xp, 0); }
export function stufe(s = laden()) {
  const p = xp(s);
  let i = 0; STUFEN.forEach((st, k) => { if (p >= st.min) i = k; });
  const next = STUFEN[i + 1];
  return { ...STUFEN[i], xp: p, next, pct: next ? Math.round(((p - STUFEN[i].min) / (next.min - STUFEN[i].min)) * 100) : 100 };
}
// gibt das neue Abzeichen zurück (für eine kurze Meldung) oder null
export function verdienen(id) {
  const s = laden();
  if (s.abz[id]) return null;
  s.abz[id] = heute();
  speichern(s);
  return s.an ? ABZEICHEN.find((a) => a.id === id) || null : null;
}
export function besuch() {
  const s = laden(); const t = heute();
  if (!s.tage.includes(t)) { s.tage = [...s.tage, t].slice(-30); speichern(s); }
  const set = new Set(s.tage); let n = 0; const d = new Date();
  for (;;) { const k = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); if (!set.has(k)) break; n++; d.setDate(d.getDate() - 1); }
  return n >= 3 ? verdienen("serie3") : null;
}
export function zuruecksetzen() { const s = laden(); speichern({ an: s.an, abz: {}, tage: [] }); }
