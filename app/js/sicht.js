// Persönliche Marktsicht («Markus' Sicht»).
// Speicherung vorerst nur auf diesem Gerät (localStorage über store in data.js).
// Für spätere Logins: sichtSpeichern/sichtLaden hier um eine Server-Synchronisation
// ergänzen, sobald auth.benutzer() einen Benutzer liefert. Die Ansichten bleiben gleich.

import { store } from "./data.js";
import { auth } from "./auth.js";

export const SICHT_KEY = "sicht";
export const FAKTOR_MIN = 0;
export const FAKTOR_MAX = 3;
export const FAKTOR_STEP = 0.1;
const REGS = ["usa", "europa", "schweiz", "japan", "em"];

const rund = (v) => Number((Math.round(Number(v) * 10) / 10).toFixed(1));

export function clampFaktor(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.min(FAKTOR_MAX, Math.max(FAKTOR_MIN, rund(n)));
}

export function standardSicht(haus, themaIds = []) {
  const ms = haus.markusSicht || {};
  const regionFaktoren = {
    usa: 1,
    europa: ms.europaFaktor ?? 0.1,
    schweiz: 1,
    japan: ms.japanFaktor ?? 2,
    em: 1,
    ...(ms.regionFaktoren || {}),
  };
  REGS.forEach((k) => { regionFaktoren[k] = clampFaktor(regionFaktoren[k] ?? 1); });
  const themaFaktoren = {};
  themaIds.forEach((id) => { themaFaktoren[id] = 1; });
  return { version: 1, name: ms.titel || "Markus' Sicht", regionFaktoren, themaFaktoren };
}

export function istStandard(sicht, haus, themaIds = []) {
  const s = standardSicht(haus, themaIds);
  if ((sicht.name || "").trim() !== s.name) return false;
  for (const k of REGS) {
    if (Math.abs((sicht.regionFaktoren?.[k] ?? 1) - s.regionFaktoren[k]) > 1e-6) return false;
  }
  for (const id of themaIds) {
    if (Math.abs((sicht.themaFaktoren?.[id] ?? 1) - 1) > 1e-6) return false;
  }
  return true;
}

export function sichtLaden(haus, themaIds = []) {
  const std = standardSicht(haus, themaIds);
  const raw = store.get(SICHT_KEY);
  if (!raw || typeof raw !== "object") return { ...std, regionFaktoren: { ...std.regionFaktoren }, themaFaktoren: { ...std.themaFaktoren } };
  const regionFaktoren = { ...std.regionFaktoren };
  for (const k of REGS) {
    if (raw.regionFaktoren && raw.regionFaktoren[k] != null) regionFaktoren[k] = clampFaktor(raw.regionFaktoren[k]);
  }
  const themaFaktoren = { ...std.themaFaktoren };
  Object.assign(themaFaktoren, raw.themaFaktoren || {});
  Object.keys(themaFaktoren).forEach((id) => { themaFaktoren[id] = clampFaktor(themaFaktoren[id]); });
  const name = String(raw.name || std.name).trim().slice(0, 60) || std.name;
  return { version: 1, name, regionFaktoren, themaFaktoren };
}

export function sichtSpeichern(sicht) {
  const payload = {
    version: 1,
    name: String(sicht.name || "Markus' Sicht").trim().slice(0, 60) || "Markus' Sicht",
    regionFaktoren: { ...sicht.regionFaktoren },
    themaFaktoren: { ...sicht.themaFaktoren },
    aktualisiert: new Date().toISOString(),
  };
  store.set(SICHT_KEY, payload);
  // Später, mit Login: if (auth.benutzer()) return syncSicht(auth.benutzer(), payload);
  return payload;
}

export function sichtZuruecksetzen(haus, themaIds = []) {
  store.del(SICHT_KEY);
  return standardSicht(haus, themaIds);
}

export function faktorText(f, num) {
  const n = num || ((v, d) => Number(v).toFixed(d));
  if (f <= 0) return "ganz raus";
  if (Math.abs(f - 1) < 1e-6) return "neutral · ×1";
  if (f < 1) return n((1 - f) * 100, 0) + " % unter · ×" + n(f, 1);
  return n((f - 1) * 100, 0) + " % über · ×" + n(f, 1);
}
