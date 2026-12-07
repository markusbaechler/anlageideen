// «Mein Portfolio»: Auflösung der gespeicherten Positionen gegen die Daten der App, Suche über alle Titel.
// Reine Funktionen (ohne DOM), in Node testbar.
import { klasseVonBaustein } from "./muster.js";
import { FREI_KLASSE, normEingabe } from "./pfstore.js";
import { landDe } from "./portfolio.js";

export const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.\s^=-]/g, " ").replace(/\s+/g, " ").trim();

// ctx: { titel (titelListe), etfs, det, extra, kurse }
export function kontextBauen({ titel, etfs, det, extra, kurse, themenEtf = null }) {
  const themenVon = new Map(); // Symbol -> [Themen-IDs]
  const ersterTitel = new Map(); // Symbol -> Titel (erstes Thema)
  const themaNamen = new Map(); // Symbol -> [Themennamen]
  titel.forEach((t) => {
    if (!themenVon.has(t.symbol)) { themenVon.set(t.symbol, []); ersterTitel.set(t.symbol, t); themaNamen.set(t.symbol, []); }
    if (!themenVon.get(t.symbol).includes(t.themaId)) { themenVon.get(t.symbol).push(t.themaId); themaNamen.get(t.symbol).push(t.themaName); }
  });
  const etfNachTicker = new Map(etfs.map((e) => [e.ticker, e]));
  // Themen-ETFs (themen-etfs.json): ETF-Ticker -> Megathemen. Breite Kern-ETFs (kern: true, z. B. Schwellenländer) zählen nicht als Thema.
  const themenEtfVon = new Map();
  Object.entries(themenEtf || {}).forEach(([id, m]) => {
    const e = m.etf && !m.kern ? etfs.find((x) => x.id === m.etf) : null;
    if (e) themenEtfVon.set(e.ticker, [...(themenEtfVon.get(e.ticker) || []), id]);
  });
  const extraT = (extra && extra.titel) || {};
  const zuordnung = (extra && extra.zuordnung) || {};
  return { titel, etfs, det: det || {}, extra: extraT, zuordnung, kurse: kurse || { werte: {} }, themenVon, ersterTitel, themaNamen, etfNachTicker, themenEtfVon };
}

export function liveVon(ctx, p) {
  const sym = p.typ === "etf" ? p.ref + ".SW" : p.ref;
  return ctx.kurse.werte?.[sym] || null;
}

// Gespeicherte Freitext-Eingabe gegen bekannte Daten abgleichen (Symbol, ETF-Ticker, ISIN, Wunschlisten-Zuordnung)
export function eingabeFinden(ctx, eingabe) {
  const q = normEingabe(eingabe);
  if (!q) return null;
  const z = ctx.zuordnung[q];
  const cand = [q, z].filter(Boolean);
  for (const c of cand) {
    const t = ctx.ersterTitel.get(c) || [...ctx.ersterTitel.keys()].filter((s) => s.toUpperCase() === c).map((s) => ctx.ersterTitel.get(s))[0];
    if (t) return { typ: "aktie", ref: t.symbol, thema: t.themaId };
  }
  for (const c of cand) {
    const e = ctx.etfs.find((x) => x.ticker.toUpperCase() === c || String(x.isin).toUpperCase() === c);
    if (e) return { typ: "etf", ref: e.ticker };
  }
  for (const c of cand) {
    const k = Object.keys(ctx.extra).find((s) => s.toUpperCase() === c || String(ctx.extra[s].isin || "").toUpperCase() === c);
    if (k) return { typ: "extra", ref: k };
  }
  return null;
}

// Einen Eintrag in alles auflösen, was Anzeige und Vergleich brauchen
export function aufloesen(ctx, p) {
  const basis = { p, id: p.id };
  if (p.typ === "konto") return { ...basis, kind: "konto", name: "Liquidität (CHF-Konto)", sub: "Konto in CHF", daten: true, href: null, pl: { typ: "konto", klasse: "liq", name: "Liquidität" } };
  let q = p;
  if (p.typ === "frei") { const f = eingabeFinden(ctx, p.eingabe); if (f) q = { ...p, ...f }; }
  if (q.typ === "aktie") {
    const sym = q.ref;
    const t = ctx.titel.find((x) => x.symbol === sym && (!q.thema || x.themaId === q.thema)) || ctx.ersterTitel.get(sym);
    if (t) {
      const themen = ctx.themenVon.get(sym) || [t.themaId];
      return { ...basis, kind: "aktie", name: t.anzeigename || t.name, sub: [sym, landDe(t.land), (ctx.themaNamen.get(sym) || []).join(", ")].filter(Boolean).join(" · "), daten: true, href: `#/portfolio/aktie/${t.themaId}/${encodeURIComponent(sym)}`, sym, t, themen,
        pl: { typ: "aktie", klasse: "aktien", t, symbol: sym, name: t.anzeigename || t.name, themen } };
    }
  }
  if (q.typ === "etf") {
    const e = ctx.etfNachTicker.get(q.ref);
    if (e) return { ...basis, kind: "etf", name: e.name, sub: [`${e.ticker}`, `TER ${e.ter.toFixed(2)} %`, e.isin].join(" · "), daten: true, href: `#/portfolio/etf/${encodeURIComponent(e.ticker)}`, e,
      pl: { typ: "etf", klasse: klasseVonBaustein(e.baustein), e, det: ctx.det[e.ticker] || null, name: e.name, ...(ctx.themenEtfVon?.get(e.ticker) ? { themen: ctx.themenEtfVon.get(e.ticker) } : {}) } };
  }
  if (q.typ === "extra") {
    const x = ctx.extra[q.ref];
    if (x) {
      const etf = x.art === "etf";
      return { ...basis, kind: "extra", name: x.name || q.ref, sub: [q.ref, landDe(x.land), x.boerse].filter(Boolean).join(" · "), daten: true, href: `#/portfolio/extra/${encodeURIComponent(q.ref)}`, sym: q.ref, x,
        pl: etf ? { typ: "etf", klasse: x.klasse || "aktien", name: x.name, e: { name: x.name, ter: x.ter ?? null, fondswhg: x.waehrung, waehrungsgesichert: false, baustein: x.klasse === "obli" ? "obligationen" : "welt" }, det: null }
          : { typ: "aktie", klasse: "aktien", name: x.name, symbol: q.ref, t: { land: x.land, sektor: x.sektor, kurs: { waehrung: x.waehrung }, anzeigename: x.name }, themen: [] } };
    }
  }
  // freie Eingabe ohne Daten
  const art = p.art || "aktie";
  const klasse = FREI_KLASSE[art] || "aktien";
  const aktie = art === "aktie";
  return { ...basis, kind: "frei", name: p.name || p.eingabe || p.ref, sub: `${p.eingabe || p.ref}`, daten: false, href: null,
    pl: aktie ? { typ: "aktie", klasse, name: p.name || p.eingabe, symbol: p.eingabe, t: { land: null, sektor: null, kurs: {} }, themen: [] } : { typ: "etf", klasse, name: p.name || p.eingabe, e: { name: p.name || p.eingabe, ter: null, baustein: art }, det: null } };
}

// Suche über alle Titel der App: Aktien (alle Themen), ETFs (SIX-Universum), nachgeführte Wunschlisten-Titel
export function suchEintraege(ctx) {
  const out = [];
  ctx.ersterTitel.forEach((t, sym) => {
    const tn = ctx.themaNamen.get(sym) || [];
    out.push({ typ: "aktie", ref: sym, thema: t.themaId, name: t.anzeigename || t.name, sub: [sym, landDe(t.land), tn.join(", ")].filter(Boolean).join(" · "), ids: [sym], h: norm([t.anzeigename, t.name, sym, tn.join(" "), t.land].join(" ")), nm: norm(t.anzeigename || t.name), sy: norm(sym) });
  });
  ctx.etfs.forEach((e) => out.push({ typ: "etf", ref: e.ticker, name: e.name, sub: `${e.ticker} · ${e.isin} · TER ${e.ter.toFixed(2)} %`, ids: [e.ticker, e.isin], h: norm([e.name, e.ticker, e.isin, e.index, e.anbieter].join(" ")), nm: norm(e.name), sy: norm(e.ticker) }));
  Object.entries(ctx.extra).forEach(([sym, x]) => out.push({ typ: "extra", ref: sym, name: x.name || sym, sub: [sym, x.art === "etf" ? "ETF" : "Aktie", x.boerse].filter(Boolean).join(" · "), ids: [sym, x.isin].filter(Boolean), h: norm([x.name, sym, x.isin].join(" ")), nm: norm(x.name), sy: norm(sym) }));
  return out;
}
export function suchen(eintraege, query, filter = "alle", n = 8) {
  const q = norm(query);
  if (!q) return [];
  const teile = q.split(" ");
  const res = [];
  for (const e of eintraege) {
    if (filter === "aktie" && e.typ === "etf") continue;
    if (filter === "etf" && e.typ === "aktie") continue;
    if (!teile.every((t) => e.h.includes(t))) continue;
    let s = 10;
    if (e.sy === q || e.ids.some((i) => norm(i) === q)) s = 100;
    else if (e.sy.startsWith(q)) s = 85;
    else if (e.nm.startsWith(q)) s = 80;
    else if (e.nm.split(" ").some((w) => w.startsWith(teile[0]))) s = 60;
    else s = 30;
    res.push({ e, s });
  }
  res.sort((a, b) => b.s - a.s || a.e.name.localeCompare(b.e.name, "de-CH"));
  return res.slice(0, n).map((r) => r.e);
}
