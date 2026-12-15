// Sicherungscode und Prüfung gespeicherter Einstellungen (ab 3.3). Reine Funktionen, mit Node testbar.
// Alles bleibt im Browser: Der Code ist eine kompakte Textform der Einstellungen (Base64), kein Server ist beteiligt.
// Aufbau:  MB1.<base64url(JSON {v:1, t:"YYYY-MM-DD", d:{schlüssel: wert}})>.<Prüfsumme FNV-1a, 8 Hex-Zeichen>
import { FRAGEN } from "./genius.js";
import { aufteilungNormal } from "./modell.js";

export const CODE_PREFIX = "MB1";
export const CODE_MAX = 20000;
const istObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const istIso = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}/.test(s) && s.length <= 30;
const zahl = (x) => typeof x === "number" && Number.isFinite(x);

// Prüfer je Schlüssel: geben den bereinigten Wert zurück oder null (ungültig → wird verworfen)
export const PRUEFER = {
  aufteilung(x) {
    if (!istObj(x)) return null;
    for (const k of ["vermoegen", "a", "b", "c", "d", "tranche", "sparplan"]) if (x[k] != null && !zahl(x[k])) return null;
    if (x.vermoegen != null && (x.vermoegen < 0 || x.vermoegen > 1e11)) return null;
    return aufteilungNormal({ vermoegen: x.vermoegen, a: x.a, b: x.b, c: x.c, d: x.d, tranche: x.tranche, sparplan: x.sparplan });
  },
  nutzerprofil(x) {
    if (!istObj(x) || !istObj(x.antworten)) return null;
    const a = {};
    for (const q of FRAGEN) {
      const v = x.antworten[q.id];
      if (!Number.isInteger(v) || v < 0 || v >= q.opts.length) return null;
      a[q.id] = v;
    }
    return { v: 1, antworten: a, erstellt: istIso(x.erstellt) ? x.erstellt : null, geaendert: istIso(x.geaendert) ? x.geaendert : null };
  },
  themenWahl(x) {
    if (!Array.isArray(x) || x.length > 40) return null;
    return [...new Set(x.filter((s) => typeof s === "string" && /^[a-z0-9-]{1,40}$/.test(s)))];
  },
  sparTag(x) { return Number.isInteger(x) && x >= 1 && x <= 28 ? x : null; },
  erledigt(x) {
    if (!istObj(x)) return null;
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(x)) {
      if (n >= 500) break;
      if (/^[\w:.\-]{1,100}$/.test(k) && (istIso(v) || v === true)) { out[k] = v; n++; }
    }
    return out;
  },
  spiel3(x) {
    if (!istObj(x)) return null;
    const abz = {};
    if (istObj(x.abz)) for (const [k, v] of Object.entries(x.abz)) if (/^[a-z0-9_-]{1,40}$/i.test(k) && (v === true || istIso(v) || zahl(v))) abz[k] = v;
    const tage = Array.isArray(x.tage) ? x.tage.filter(istIso).slice(-400) : [];
    return { an: x.an === true, abz, tage };
  },
};
export const SCHLUESSEL = Object.keys(PRUEFER);

// FNV-1a 32 bit über die UTF-8-Bytes
export function pruefsumme(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
const b64url = (text) => { let s = ""; for (const b of new TextEncoder().encode(text)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const vonB64url = (s) => { const t = s.replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(t + "===".slice((t.length + 3) % 4)); return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); };

// Einstellungen → Code. lesen(k) liefert den gespeicherten Wert (oder null); nur gültige Werte kommen in den Code.
export function codeErstellen(lesen, heute = new Date().toISOString().slice(0, 10)) {
  const d = {};
  for (const k of SCHLUESSEL) { const v = lesen(k); if (v != null) { const g = PRUEFER[k](v); if (g != null) d[k] = g; } }
  const nutz = b64url(JSON.stringify({ v: 1, t: heute, d }));
  return CODE_PREFIX + "." + nutz + "." + pruefsumme(nutz);
}

// Code → { ok, daten, fehler, t }. daten enthält nur geprüfte Werte; unbekannte Schlüssel werden ignoriert.
export function codeLesen(code) {
  const c = String(code || "").replace(/\s+/g, "");
  if (!c) return { ok: false, fehler: "Kein Code eingefügt." };
  if (c.length > CODE_MAX) return { ok: false, fehler: "Der Code ist zu lang." };
  const teile = c.split(".");
  if (teile.length !== 3 || teile[0] !== CODE_PREFIX || !/^[A-Za-z0-9_-]+$/.test(teile[1]) || !/^[0-9a-f]{8}$/.test(teile[2])) return { ok: false, fehler: "Das ist kein gültiger Sicherungscode (er beginnt mit «MB1.»)." };
  if (pruefsumme(teile[1]) !== teile[2]) return { ok: false, fehler: "Der Code ist unvollständig oder verändert (Prüfsumme stimmt nicht)." };
  let obj;
  try { obj = JSON.parse(vonB64url(teile[1])); } catch { return { ok: false, fehler: "Der Code lässt sich nicht lesen." }; }
  if (!istObj(obj) || obj.v !== 1 || !istObj(obj.d)) return { ok: false, fehler: "Unbekannte Version des Codes." };
  const daten = {}, verworfen = [];
  for (const k of SCHLUESSEL) {
    if (!(k in obj.d)) continue;
    const g = PRUEFER[k](obj.d[k]);
    if (g == null) verworfen.push(k); else daten[k] = g;
  }
  if (!Object.keys(daten).length) return { ok: false, fehler: "Der Code enthält keine gültigen Einstellungen." };
  return { ok: true, daten, verworfen, t: istIso(obj.t) ? obj.t.slice(0, 10) : null };
}

// Kurzbeschreibung für die Bestätigung
export function zusammenfassung(daten) {
  const z = [];
  if (daten.nutzerprofil) z.push("Profil");
  if (daten.aufteilung) z.push("Aufteilung (Vermögen CHF " + Math.round(daten.aufteilung.vermoegen).toLocaleString("de-CH") + ", A/B/C/D " + [daten.aufteilung.a, daten.aufteilung.b, daten.aufteilung.c, daten.aufteilung.d].join("/") + " %)");
  if (daten.themenWahl) z.push(daten.themenWahl.length + (daten.themenWahl.length === 1 ? " Thema" : " Themen") + " in D");
  if (daten.sparTag) z.push("Sparplan am " + daten.sparTag + ".");
  if (daten.erledigt) z.push(Object.keys(daten.erledigt).length + " erledigte Aufgaben");
  if (daten.spiel3) z.push("Spiel-Einstellungen");
  return z;
}
