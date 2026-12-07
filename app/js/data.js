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
export const safeSym = (s) => s.replace(/[\^=\/]/g, "_");
export const data = {
  index: () => getJSON("themen.json"),
  thema: (id) => getJSON(`themen/${id}.json`),
  kurse: () => getJSON("kurse.json").catch(() => ({ werte: {} })),
  chart: (sym) => getJSON(`charts/${safeSym(sym)}.json`),
  etfs: () => getJSON("etf-universum.json"),
  themenEtfs: () => getJSON("themen-etfs.json").catch(() => ({ themen: {} })),
  etfDetails: () => getJSON("etf-details.json").catch(() => ({ etfs: {} })),
  haus: () => getJSON("hausmeinung.json"),
  extra: () => getJSON("extra.json").catch(() => ({ titel: {}, offen: [] })),
  handelbarkeit: () => getJSON("handelbarkeit.json").catch(() => ({ etfs: {} })),
  titelIndex: () => getJSON("titel-index.json"),
  // Alle Titel aller ausgearbeiteten Themen in der Form, die der Anlagevorschlag und das Portfolio brauchen.
  // Schmaler Index statt aller Themen-Dateien; Rückfall auf die Themen-Dateien, falls der Index fehlt.
  async titelListe() {
    try {
      const ix = await data.titelIndex();
      return ix.titel.map((e) => ({
        symbol: e.s, anzeigename: e.n, kurzname: e.n, name: e.n, themaId: e.t, themaName: ix.themen[e.t] || e.t, kategorie: e.k,
        looserGruppe: e.lg, land: e.land, sektor: e.sek, ch: !!e.ch, kurs: { waehrung: e.whg, preis: e.kp ?? null, datum: e.kd ?? null },
        reinheit: e.r || null,
        fazit: { signal: e.sig, score: e.sc },
        analysten: e.an ? { anzahl: e.an.n, kurszielMittel: e.an.kz, kurszielHoch: e.an.hi, kurszielTief: e.an.lo, datum: e.an.d, waehrung: e.an.w, potenzial: e.pot } : { potenzial: e.pot },
      }));
    } catch {
      const idx = await data.index();
      const fertig = idx.themen.filter((t) => t.status === "vollstaendig");
      const themen = await Promise.all(fertig.map((t) => data.thema(t.id)));
      return themen.flatMap((th) => th.titel.map((t) => ({ ...t, themaId: th.id, themaName: th.name })));
    }
  },
};

// Lokaler Speicher (Profil). Später pro Benutzer serverseitig ersetzbar.
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(CONFIG.speicherPrefix + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(CONFIG.speicherPrefix + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(CONFIG.speicherPrefix + k); } catch {} },
};
