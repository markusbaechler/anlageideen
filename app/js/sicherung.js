// Export/Import der lokal gespeicherten Daten als JSON-Datei (nur auf dem Gerät, keine Übertragung).
import { CONFIG } from "./config.js";

const SCHEMA = "anlageideen-sicherung";
export const TEILE = {
  nutzerprofil: "Profil",
  themenwahl: "Megathemen-Auswahl",
  antworten: "Profil-Antworten",
  profil: "Profil (alt)",
  ergebnisOpt: "Einstellungen Modellportfolio",
  vergleichOpt: "Einstellungen Vergleich",
  sicht: "Persönliche Sicht",
  portfolio: "Mein Portfolio",
  fortschritt: "Entdecken-Fortschritt",
  spiel: "Darstellung",
};

export function sicherungDaten(ls = globalThis.localStorage) {
  const daten = {};
  for (const k of Object.keys(TEILE)) {
    const v = ls.getItem(CONFIG.speicherPrefix + k);
    if (v != null) { try { daten[k] = JSON.parse(v); } catch { /* defekter Eintrag wird übersprungen */ } }
  }
  return { schema: SCHEMA, version: CONFIG.version, erstellt: new Date().toISOString(), daten };
}

export function exportDatei() {
  const blob = new Blob([JSON.stringify(sicherungDaten(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `anlageideen-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function importDatei(text, ls = globalThis.localStorage) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error("keine gültige JSON-Datei"); }
  if (!j || j.schema !== SCHEMA || typeof j.daten !== "object" || j.daten === null) throw new Error("keine Sicherungsdatei dieser App");
  const teile = Object.keys(j.daten).filter((k) => k in TEILE);
  if (!teile.length) throw new Error("die Datei enthält keine bekannten Daten");
  for (const k of teile) ls.setItem(CONFIG.speicherPrefix + k, JSON.stringify(j.daten[k]));
  return [...new Set(teile.map((k) => TEILE[k]))];
}
