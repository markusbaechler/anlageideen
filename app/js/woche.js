// Woche: Aktionsliste «Diese Woche zu tun» (reine Funktionen, mit festen Daten testbar).
// Grundlage sind nur echte Daten: Wetten (Einstieg, Ziel, Stopp, Ausstieg, Ergebnis), Kurse, Aufteilung, Sparplan-Tag
// und die Liste der Erstkäufe (gewählte Themen und Modellportfolio A, solange nicht als erledigt markiert).

const pad = (n) => String(n).padStart(2, "0");
const isoAus = (d) => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
const tagAus = (iso) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
export const plusTage = (iso, n) => { const d = tagAus(iso); d.setUTCDate(d.getUTCDate() + n); return isoAus(d); };
const wochentag = (iso) => (tagAus(iso).getUTCDay() + 6) % 7; // 0 = Montag

// ISO-Kalenderwoche: { jahr, kw, key "2026-W51", mo, fr } (Montag bis Freitag)
export function isoWoche(iso) {
  const d = tagAus(iso);
  const mo = plusTage(iso, -wochentag(iso));
  const t = new Date(d); t.setUTCDate(d.getUTCDate() + 3 - wochentag(iso)); // Donnerstag derselben Woche
  const jahr = t.getUTCFullYear();
  const j1 = new Date(Date.UTC(jahr, 0, 4));
  const kw = 1 + Math.round(((t - j1) / 864e5 - 3 + ((j1.getUTCDay() + 6) % 7)) / 7);
  return { jahr, kw, key: jahr + "-W" + pad(kw), mo, fr: plusTage(mo, 4) };
}

// Börsenfeiertage SIX: feste Tage und (ab 3.3) die beweglichen rund um Ostern, berechnet
const FEIERTAGE = ["01-01", "01-02", "05-01", "08-01", "12-24", "12-25", "12-26", "12-31"];
// Ostersonntag (gregorianisch, Algorithmus nach Meeus/Jones/Butcher) als "YYYY-MM-DD"
export function ostern(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return jahr + "-" + pad(monat) + "-" + pad(tag);
}
const fCache = new Map();
// Alle SIX-Feiertage eines Jahres: Neujahr, Berchtoldstag, Karfreitag, Ostermontag, 1. Mai, Auffahrt, Pfingstmontag,
// 1. August, Heiligabend, Weihnachten, Stephanstag, Silvester
export function feiertage(jahr) {
  if (!fCache.has(jahr)) {
    const o = ostern(jahr);
    const beweglich = [plusTage(o, -2), plusTage(o, 1), plusTage(o, 39), plusTage(o, 50)];
    fCache.set(jahr, new Set([...FEIERTAGE.map((md) => jahr + "-" + md), ...beweglich]));
  }
  return fCache.get(jahr);
}
export const istHandelstag = (iso) => wochentag(iso) < 5 && !feiertage(+iso.slice(0, 4)).has(iso);
export function naechsterHandelstag(iso) {
  let x = iso;
  while (!istHandelstag(x)) x = plusTage(x, 1);
  return x;
}
// Anzahl Handelstage nach «von» bis und mit «bis» (0, wenn bis <= von)
export function handelstageNach(von, bis) {
  if (!von || !bis || !/^\d{4}-\d{2}-\d{2}/.test(von) || !/^\d{4}-\d{2}-\d{2}/.test(bis)) return Infinity;
  let n = 0, x = von.slice(0, 10);
  for (let i = 0; i < 4000 && x < bis.slice(0, 10); i++) { x = plusTage(x, 1); if (istHandelstag(x)) n++; }
  return n;
}
// Kurs gilt als veraltet, wenn er älter als 2 Handelstage ist (Grundlage für das Abzeichen «Kurs vom …»)
export const KURS_FRIST = 2;
export const kursVeraltet = (d, heute) => handelstageNach(d, heute) > KURS_FRIST;

// Ausführungsdatum des Sparplans in einem Monat (Tag 1–28, bei Wochenende/Feiertag am nächsten Handelstag)
export function sparDatum(jahr, monat, tag) {
  const t = Math.min(28, Math.max(1, Math.round(tag ?? 25)));
  return naechsterHandelstag(jahr + "-" + pad(monat) + "-" + pad(t));
}
// nächste Ausführung am oder nach iso
export function naechsteSparung(iso, tag) {
  let y = +iso.slice(0, 4), m = +iso.slice(5, 7);
  for (let i = 0; i < 3; i++) {
    const d = sparDatum(y, m, tag);
    if (d >= iso) return d;
    m++; if (m > 12) { m = 1; y++; }
  }
  return null;
}

// 3.5 (Entscheid 16.12.2026): B und C ohne Wetten – sie erscheinen nie in «Diese Woche zu tun» und nie als nächster Schritt.
// Die alte Logik bleibt testbar (wettenAktiv: true).
export const WETTEN_AKTIV = false;

export const PRIO = { verkaufen: 1, kaufenC: 2, kaufenB: 3, sparplan: 4, erstkauf: 5, meiden: 6 };

// Haupt-Funktion. Eingaben:
//  heute "YYYY-MM-DD"; wetten (aus wetten.json); kurse {sym: {p, d, cur}}; betrag(w) → CHF der Wette oder 0;
//  spar { betrag, tag } oder null (kein Profil oder 0); erstkaeufe [{ key, titel, chf, href, bereich, text }]; erledigt Set von Schlüsseln
export function wochenAktionen({ heute, wetten = [], kurse = {}, betrag = () => 0, spar = null, erstkaeufe = [], erledigt = new Set(), aktiv = null, wettenAktiv = WETTEN_AKTIV }) {
  const wo = isoWoche(heute);
  const inWoche = (iso) => !!iso && iso >= wo.mo && iso <= wo.fr;
  const k = (w) => { const x = kurse[w.symbol]; return x && x.p != null ? { p: x.p, cur: x.cur || w.einstieg?.cur, d: x.d } : null; };
  const href = (w) => "#/wette/" + encodeURIComponent(w.id);
  let z = [];
  for (const w of wettenAktiv ? wetten : []) {
    if (w.bereich !== "B" && w.bereich !== "C") continue;
    // 3.4: «Meiden» ist nie eine Aufgabe (keine Position) – solche Wetten erscheinen nicht in der Liste
    if (w.richtung !== "kaufen") continue;
    const e = w.einstieg || {};
    const kauf = w.richtung === "kaufen";
    const chf = kauf ? betrag(w) || 0 : 0;
    // 1) schliessen: Ziel/Stopp erreicht oder Ausstiegsdatum in dieser Woche (nur Kaufen-Wetten haben eine Position)
    if (kauf && w.status === "abgeschlossen" && w.ergebnis && inWoche(w.ergebnis.datum)) {
      const grund = { ziel: "Kursziel erreicht", stopp: "Stopp-Loss erreicht", ablauf: "Ausstiegsdatum erreicht" }[w.ergebnis.art] || "abgeschlossen";
      z.push({ key: "zu-" + w.id, typ: "verkaufen", prio: PRIO.verkaufen, aktion: "Verkaufen", titel: w.anzeigeName || w.name, bereich: w.bereich, chf, kurs: k(w), frist: w.ergebnis.datum, href: href(w),
        info: "Wette schliessen: " + grund });
      continue;
    }
    if (kauf && w.status === "offen" && inWoche(w.ausstieg)) {
      z.push({ key: "zu-" + w.id, typ: "verkaufen", prio: PRIO.verkaufen, aktion: "Verkaufen", titel: w.anzeigeName || w.name, bereich: w.bereich, chf, kurs: k(w), frist: w.ausstieg, href: href(w),
        info: "Wette schliessen zum Schlusskurs (Ausstiegsdatum)" });
      continue;
    }
    // 2) neue kurze Wetten dieser Woche
    if (w.bereich === "C" && w.periode === wo.key && (w.status === "offen" || w.status === "geplant")) {
      z.push(kauf
        ? { key: "kauf-" + w.id, typ: "kaufenC", prio: PRIO.kaufenC, aktion: "Kaufen", titel: w.anzeigeName || w.name, bereich: "C", chf, kurs: k(w), frist: wo.fr, href: href(w),
          info: "Neue kurze Wette", ziel: w.ziel, stopp: w.stopp, einstieg: e.kurs, cur: e.cur }
        : { key: "meiden-" + w.id, typ: "meiden", prio: PRIO.meiden, aktion: "Meiden", titel: w.anzeigeName || w.name, bereich: "C", chf: null, kurs: k(w), frist: w.ausstieg, href: href(w),
          info: "Nicht kaufen und nicht aufstocken" });
      continue;
    }
    // 3) saisonale Wetten, die mit dem Monatswechsel in dieser Woche starten
    if (w.bereich === "B" && w.status === "geplant" && (inWoche(e.datum) || inWoche(w.periode + "-01"))) {
      z.push(kauf
        ? { key: "kauf-" + w.id, typ: "kaufenB", prio: PRIO.kaufenB, aktion: "Kaufen", titel: w.anzeigeName || w.name, bereich: "B", chf, kurs: k(w), frist: e.datum, href: href(w),
          info: "Einstieg zum Schlusskurs am " + e.datum, ziel: w.ziel, stopp: w.stopp, cur: e.cur }
        : { key: "meiden-" + w.id, typ: "meiden", prio: PRIO.meiden, aktion: "Meiden", titel: w.anzeigeName || w.name, bereich: "B", chf: null, kurs: k(w), frist: w.ausstieg, href: href(w),
          info: "Nicht kaufen und nicht aufstocken" });
    }
  }
  // 4) Sparplan A
  if (spar && spar.betrag > 0) {
    const d = naechsteSparung(wo.mo, spar.tag);
    if (inWoche(d)) z.push({ key: "spar-" + d.slice(0, 7), typ: "sparplan", prio: PRIO.sparplan, aktion: "Sparplan ausführen", titel: "Sparplan Modellportfolio A", bereich: "A", chf: spar.betrag, kurs: null, frist: d, href: "#/a/sparplan", info: "Monatlicher Sparplan in die ETFs von A" });
  }
  // 5) Erstkäufe (Thema oder Modellportfolio noch ohne Tranche)
  for (const x of erstkaeufe) {
    if (!(x.chf > 0)) continue;
    z.push({ key: x.key, typ: "erstkauf", prio: PRIO.erstkauf, aktion: "Kaufen", titel: x.titel, bereich: x.bereich, chf: x.chf, kurs: x.kurs || null, frist: wo.fr, href: x.href, info: x.text || "Erstkauf" });
  }
  z.sort((a, b) => a.prio - b.prio || String(a.frist).localeCompare(String(b.frist)) || (b.chf || 0) - (a.chf || 0) || a.titel.localeCompare(b.titel));
  // Kaufen ohne Budget (Mindesttranche reicht nicht) ist keine Aufgabe: separat zählen statt als Zeile zeigen
  const ohneBudget = z.filter((x) => x.chf === 0 && x.typ !== "verkaufen");
  z = z.filter((x) => !ohneBudget.includes(x));
  const offen = z.filter((x) => !erledigt.has(x.key));
  const fertig = z.filter((x) => erledigt.has(x.key));
  return { woche: wo, zeilen: offen, erledigt: fertig, ohneBudget, naechste: offen.length ? null : naechsterTermin({ heute, wo, wetten, spar, betrag, aktiv, wettenAktiv }) };
}

// Nächster Termin nach dieser Woche (für «Diese Woche nichts zu tun»)
// 3.4: nur Schritte mit Geld (Bereich > 0 %), B-Käufe eines Tages zusammengefasst mit Titeln und Beträgen; Meiden nie.
// aktiv: { a, b, c, d } in % (null = alle aktiv)
export function naechsterTermin({ heute, wo = isoWoche(heute), wetten = [], spar = null, betrag = () => 0, aktiv = null, wettenAktiv = WETTEN_AKTIV }) {
  const nach = wo.fr;
  const an = (b) => !aktiv || (aktiv[b.toLowerCase()] || 0) > 0;
  const kand = [];
  const bKauf = {};
  for (const w of wettenAktiv ? wetten : []) {
    if (w.richtung !== "kaufen" || !an(w.bereich)) continue;
    if (w.status === "geplant" && w.einstieg?.datum > nach) {
      const x = (bKauf[w.bereich + w.einstieg.datum] ||= { datum: w.einstieg.datum, typ: "kauf", bereich: w.bereich, text: w.bereich + "-Käufe", posten: [] });
      x.posten.push({ titel: w.anzeigeName || w.name, chf: betrag(w) || 0, href: "#/wette/" + encodeURIComponent(w.id) });
    }
    if (w.status === "offen" && w.ausstieg > nach && (betrag(w) || 0) > 0) kand.push({ datum: w.ausstieg, typ: "verkauf", bereich: w.bereich, text: "Verkaufen: " + (w.anzeigeName || w.name) + " (Ausstieg)", posten: [] });
  }
  Object.values(bKauf).forEach((x) => { x.posten.sort((a, b) => b.chf - a.chf || a.titel.localeCompare(b.titel)); kand.push(x); });
  if (spar && spar.betrag > 0) { const d = naechsteSparung(plusTage(nach, 1), spar.tag); if (d) kand.push({ datum: d, typ: "spar", bereich: "A", text: "Sparplan A ausführen", posten: [{ titel: "Sparplan Modellportfolio A", chf: spar.betrag, href: "#/a/sparplan" }] }); }
  if (wettenAktiv && an("C")) {
    const mo = plusTage(wo.mo, 7);
    kand.push({ datum: mo, typ: "neuC", bereich: "C", text: "Neue kurze Wetten (C) für KW " + isoWoche(mo).kw + " – nur falls welche den Qualitätsfilter bestehen", ungefaehr: true, posten: [] });
  }
  kand.sort((a, b) => a.datum.localeCompare(b.datum) || (a.ungefaehr ? 1 : 0) - (b.ungefaehr ? 1 : 0));
  return kand[0] || null;
}
