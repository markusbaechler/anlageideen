// Entdecken-Fortschritt, Serie und Abzeichen. Liegt auf diesem Gerät (localStorage).
import { store } from "./data.js";

const KEY = "fortschritt";

const LEVELS = [
  { min: 0, name: "Neuling", text: "Starte mit dem Profil oder einem ersten Thema." },
  { min: 25, name: "Entdecker", text: "Du hast den ersten Schritt gemacht." },
  { min: 55, name: "Scout", text: "Du schaust dir die Themen genauer an." },
  { min: 100, name: "Kenner", text: "Du kennst schon mehrere Ideen im Detail." },
  { min: 160, name: "Stratege", text: "Profil und Themen sitzen – starker Überblick." },
  { min: 250, name: "Meister", text: "Du hast die App in der Breite erkundet." },
];

const BADGES = [
  { id: "profil", name: "Profil gepackt", text: "Dein Anlegerprofil ist erstellt." },
  { id: "thema1", name: "Erstes Thema", text: "Du hast ein Megathema geöffnet." },
  { id: "thema3", name: "Trio komplett", text: "Alle ausgearbeiteten Themen angesehen." },
  { id: "titel10", name: "Zehn Titel", text: "10 Einzeltitel im Detail gelesen." },
  { id: "serie3", name: "3-Tage-Serie", text: "An drei Tagen in Folge hier gewesen." },
  { id: "serie7", name: "Wochen-Serie", text: "Sieben Tage in Folge entdeckt." },
  { id: "sicht", name: "Eigene Sicht", text: "«Markus' Sicht» eingeschaltet." },
];

const pad = (n) => String(n).padStart(2, "0");
export function heute() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function addTage(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function leer() {
  return { version: 1, themen: {}, quizAm: null, sichtAm: null, tage: [] };
}

export function laden() {
  const raw = store.get(KEY);
  if (!raw || typeof raw !== "object") return leer();
  return {
    version: 1,
    themen: raw.themen && typeof raw.themen === "object" ? raw.themen : {},
    quizAm: raw.quizAm || null,
    sichtAm: raw.sichtAm || null,
    tage: Array.isArray(raw.tage) ? raw.tage.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)) : [],
  };
}
function speichern(s) { store.set(KEY, s); return s; }

export function serieVon(tage, tag = heute()) {
  const set = new Set(tage);
  if (!set.has(tag)) return 0;
  let n = 0, t = tag;
  while (set.has(t)) { n++; t = addTage(t, -1); }
  return n;
}

function titelZahl(s) {
  return Object.values(s.themen).reduce((n, th) => n + Object.keys(th.titel || {}).length, 0);
}

function punkteVon(s, fertigIds = []) {
  let p = 0;
  if (s.quizAm) p += 25;
  if (s.sichtAm) p += 10;
  Object.keys(s.themen).forEach((id) => {
    p += fertigIds.includes(id) ? 15 : 8;
    p += Math.min(20, Object.keys(s.themen[id].titel || {}).length) * 3;
  });
  p += serieVon(s.tage) >= 2 ? Math.min(35, serieVon(s.tage) * 5) : 0;
  return p;
}

export function levelVon(punkte) {
  let cur = LEVELS[0], next = null;
  for (let i = 0; i < LEVELS.length; i++) {
    if (punkte >= LEVELS[i].min) cur = LEVELS[i];
    else { next = LEVELS[i]; break; }
  }
  return { ...cur, next, punkte };
}

function verdient(s, fertigIds = []) {
  const ids = [];
  if (s.quizAm) ids.push("profil");
  const gesehen = Object.keys(s.themen);
  if (gesehen.length >= 1) ids.push("thema1");
  if (fertigIds.length && fertigIds.every((id) => s.themen[id])) ids.push("thema3");
  if (titelZahl(s) >= 10) ids.push("titel10");
  const se = serieVon(s.tage);
  if (se >= 3) ids.push("serie3");
  if (se >= 7) ids.push("serie7");
  if (s.sichtAm) ids.push("sicht");
  return ids;
}

export function stand(fertigIds = []) {
  const s = laden();
  const punkte = punkteVon(s, fertigIds);
  const level = levelVon(punkte);
  const badgeIds = verdient(s, fertigIds);
  const badges = BADGES.filter((b) => badgeIds.includes(b.id));
  const offen = BADGES.filter((b) => !badgeIds.includes(b.id));
  const themenZahl = Object.keys(s.themen).length;
  return {
    punkte, level, badges, offen, alleBadges: BADGES,
    serie: serieVon(s.tage),
    themenZahl,
    titelZahl: titelZahl(s),
    quiz: !!s.quizAm,
    themen: s.themen,
  };
}

function neueAbzeichen(vorher, nachher, fertigIds) {
  const a = new Set(verdient(vorher, fertigIds));
  return BADGES.filter((b) => verdient(nachher, fertigIds).includes(b.id) && !a.has(b.id));
}

export function tagBuchen() {
  const s = laden();
  const t = heute();
  if (!s.tage.includes(t)) { s.tage.push(t); if (s.tage.length > 400) s.tage = s.tage.slice(-400); speichern(s); }
  return serieVon(s.tage);
}

export function themaBuchen(id, fertigIds = []) {
  const vorher = laden();
  const s = laden();
  if (!s.themen[id]) s.themen[id] = { am: heute(), titel: {} };
  speichern(s);
  return neueAbzeichen(vorher, s, fertigIds);
}

export function titelBuchen(tid, sym, fertigIds = []) {
  const vorher = laden();
  const s = laden();
  if (!s.themen[tid]) s.themen[tid] = { am: heute(), titel: {} };
  s.themen[tid].titel = s.themen[tid].titel || {};
  s.themen[tid].titel[sym] = heute();
  speichern(s);
  return neueAbzeichen(vorher, s, fertigIds);
}

export function quizBuchen(fertigIds = []) {
  const vorher = laden();
  const s = laden();
  s.quizAm = s.quizAm || heute();
  speichern(s);
  return neueAbzeichen(vorher, s, fertigIds);
}

export function sichtBuchen(fertigIds = []) {
  const vorher = laden();
  const s = laden();
  if (s.sichtAm) return [];
  s.sichtAm = heute();
  speichern(s);
  return neueAbzeichen(vorher, s, fertigIds);
}

export function titelGesehen(tid) {
  return Object.keys(laden().themen[tid]?.titel || {});
}

export function fortschrittLoeschen() { store.del(KEY); }

export { BADGES, LEVELS };

// Spielerische Elemente (Stufen, Serie, Abzeichen) – abschaltbar unter Info.
export function spielAn() { return store.get("spiel", { an: true })?.an !== false; }
export function spielSetzen(an) { store.set("spiel", { an: !!an }); }
