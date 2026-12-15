import { CONFIG } from "./config.js";
import { auth } from "./auth.js";

const cache = new Map();
export async function getJSON(pfad) {
  if (cache.has(pfad)) return cache.get(pfad);
  const p = fetch(CONFIG.datenBasis + pfad, { headers: auth.authHeaders(), cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status + " " + pfad); return r.json(); })
    .catch((e) => { cache.delete(pfad); throw e; });
  cache.set(pfad, p);
  return p;
}
export const safeSym = (s) => String(s).replace(/[\^=\/]/g, "_");
export const data = {
  universum: () => getJSON("universum.json"),
  wetten: () => getJSON("wetten.json").catch(() => ({ wetten: [], bilanz: {}, regeln: {} })),
  strategie: () => getJSON("strategie.json"),
  kurse: () => getJSON("kurse.json").catch(() => ({ werte: {} })),
  chart: (sym) => getJSON("charts/" + safeSym(sym) + ".json").catch(() => null),
  info: (sym) => getJSON("info/" + safeSym(sym) + ".json").catch(() => null),
  rotation: () => getJSON("saison-rotation.json").catch(() => ({ werte: {} })),
  index: () => getJSON("themen.json"),
  thema: (id) => getJSON("themen/" + id + ".json"),
  titelIndex: () => getJSON("titel-index.json").catch(() => ({ titel: [], themen: {} })),
  etfs: () => getJSON("etf-universum.json"),
  themenEtfs: () => getJSON("themen-etfs.json").catch(() => ({ themen: {} })),
  themenAktien: () => getJSON("themen-aktien.json").catch(() => ({ themen: {} })),
  etfDetails: () => getJSON("etf-details.json").catch(() => ({ etfs: {} })),
  haus: () => getJSON("hausmeinung.json"),
  // 3.5: Lagebild B/C und Beobachtungsposten (nur Information)
  lagebild: () => getJSON("lagebild.json").catch(() => null),
  beobachtung: () => getJSON("beobachtung.json").catch(() => null),
};

// Lokaler Speicher (Profil, Aufteilung, Einstellungen). Später pro Benutzer serverseitig ersetzbar.
// 3.3: Werte werden beim Lesen geprüft (Prüfer aus sicherung.js); ungültige Werte werden verworfen und gelöscht.
const pruefer = {};
export function prueferSetzen(p) { Object.assign(pruefer, p); }
export const store = {
  get(k, d = null) {
    try {
      const roh = localStorage.getItem(CONFIG.speicherPrefix + k);
      if (!roh || roh.length > 200000) return d;
      const v = JSON.parse(roh);
      if (!pruefer[k]) return v;
      const g = pruefer[k](v);
      if (g == null) { localStorage.removeItem(CONFIG.speicherPrefix + k); return d; }
      return g;
    } catch { return d; }
  },
  set(k, v) { try { localStorage.setItem(CONFIG.speicherPrefix + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(CONFIG.speicherPrefix + k); } catch {} },
};
