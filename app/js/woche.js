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
// 4.0: Die Wochenliste kennt nur noch Käufe mit Geld: Sparplan Kern und Erstkäufe (Kern, gewählte Megathemen).
// Wetten (bis 3.5) erzeugen nie eine Aufgabe; verkauft wird nichts.
export const PRIO = { sparplan: 1, erstkauf: 2, jahrescheck: 3 };
// Erster Handelstag eines Jahres (SIX-Kalender): Termin für den Jahrescheck (Rebalancing)
export const ersterHandelstag = (jahr) => naechsterHandelstag(jahr + "-01-01");
const JAHRESCHECK = (jahr, d) => ({ key: "jahr-" + jahr, typ: "jahrescheck", prio: PRIO.jahrescheck, aktion: "Prüfen", titel: "Jahrescheck: Aufteilung zurück aufs Ziel", art: "kern", chf: null, kurs: null, frist: d, href: "#/portfolio", info: "Weicht Kern oder Megathemen mehr als 5 Prozentpunkte vom Ziel ab: mit dem Sparplan oder durch Umschichten ausgleichen" });

// heute "YYYY-MM-DD"; spar { betrag, tag } oder null; erstkaeufe [{ key, titel, chf, href, art: "kern"|"mega", text, kurs }]; erledigt Set
export function wochenAktionen({ heute, spar = null, erstkaeufe = [], erledigt = new Set(), jahrescheck = false }) {
  const wo = isoWoche(heute);
  const inWoche = (iso) => !!iso && iso >= wo.mo && iso <= wo.fr;
  const z = [];
  if (spar && spar.betrag > 0) {
    const d = naechsteSparung(wo.mo, spar.tag);
    if (inWoche(d)) z.push({ key: "spar-" + d.slice(0, 7), typ: "sparplan", prio: PRIO.sparplan, aktion: "Sparplan ausführen", titel: "Sparplan Kern", art: "kern", chf: spar.betrag, kurs: null, frist: d, href: "#/portfolio/kern", info: "Monatlicher Betrag in die ETFs des Kerns" });
  }
  for (const x of erstkaeufe) {
    if (!(x.chf > 0)) continue;
    z.push({ key: x.key, typ: "erstkauf", prio: PRIO.erstkauf, aktion: "Kaufen", titel: x.titel, art: x.art || "kern", chf: x.chf, kurs: x.kurs || null, frist: wo.fr, href: x.href, info: x.text || "Erstkauf" });
  }
  if (jahrescheck) for (const j of new Set([+wo.mo.slice(0, 4), +wo.fr.slice(0, 4)])) { const d = ersterHandelstag(j); if (inWoche(d)) z.push(JAHRESCHECK(j, d)); }
  z.sort((a, b) => a.prio - b.prio || String(a.frist).localeCompare(String(b.frist)) || (b.chf || 0) - (a.chf || 0) || a.titel.localeCompare(b.titel));
  const offen = z.filter((x) => !erledigt.has(x.key));
  const fertig = z.filter((x) => erledigt.has(x.key));
  return { woche: wo, zeilen: offen, erledigt: fertig, naechste: offen.length ? null : naechsterTermin({ heute, wo, spar, jahrescheck }) };
}

// Nächster Termin nach dieser Woche (für «Diese Woche nichts zu tun»): nächste Sparplan-Ausführung oder Jahrescheck, sonst null
export function naechsterTermin({ heute, wo = isoWoche(heute), spar = null, jahrescheck = false }) {
  const kand = [];
  if (spar && spar.betrag > 0) { const d = naechsteSparung(plusTage(wo.fr, 1), spar.tag); if (d) kand.push({ datum: d, typ: "spar", text: "Sparplan Kern ausführen", chf: spar.betrag, href: "#/portfolio/kern" }); }
  if (jahrescheck) { let j = +wo.fr.slice(0, 4); if (ersterHandelstag(j) <= wo.fr) j++; kand.push({ datum: ersterHandelstag(j), typ: "jahrescheck", text: "Jahrescheck: Aufteilung zurück aufs Ziel", chf: null, href: "#/portfolio" }); }
  kand.sort((a, b) => a.datum.localeCompare(b.datum));
  return kand[0] || null;
}
