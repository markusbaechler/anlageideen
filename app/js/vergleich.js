// Vergleich «Mein Portfolio» gegen das Musterportfolio – Bewertungslogik (reine Funktionen, ohne DOM).
//
// Eingabe: zwei Positionslisten im Format von zusammensetzung() (portfolio.js):
//   { w (% des Gesamtportfolios), klasse: "aktien"|"obli"|"gold"|"liq"|"andere", typ: "aktie"|"etf"|"konto",
//     t?, e?, det?, symbol?, name? }
// Es werden nur veröffentlichte Daten verglichen. Was fehlt, steht als «keine Daten» und zählt nicht mit
// (Länder, Branchen, Währungen werden dann auf den bekannten Teil umgerechnet; unter 50 % Abdeckung
// wird der Bereich nicht bewertet). Die Bewertung ist ein Modell mit festen, unten dokumentierten Regeln
// und keine Anlageberatung.
import { zusammensetzung, KEINE_DATEN, UEBRIGE } from "./portfolio.js";

// Gewichte (Summe 100) und «Toleranz» Dmax: ab dieser Abweichung (in Prozentpunkten, Summe der halben absoluten
// Differenzen) gibt es 0 Punkte. Beispiel Asset Allocation: 20 Prozentpunkte Abweichung bei Dmax 40 = 50 Punkte.
export const DIMENSIONEN = [
  { id: "asset", titel: "Asset Allocation", kurz: "Anlageklassen", gewicht: 25, dmax: 40, art: "struktur" },
  { id: "waehrung", titel: "Währungen", kurz: "Währungen", gewicht: 10, dmax: 50, art: "struktur", naeherung: true },
  { id: "laender", titel: "Länder", kurz: "Länder", gewicht: 15, dmax: 60, art: "struktur" },
  { id: "branchen", titel: "Branchen", kurz: "Branchen", gewicht: 10, dmax: 50, art: "struktur" },
  { id: "themen", titel: "Megathemen", kurz: "Megathemen", gewicht: 10, dmax: 40, art: "struktur" },
  { id: "kosten", titel: "Kosten (TER)", kurz: "Kosten", gewicht: 15, art: "relativ" },
  { id: "konzentration", titel: "Konzentration", kurz: "Klumpenrisiko", gewicht: 10, art: "relativ" },
  { id: "anzahl", titel: "Anzahl Titel", kurz: "Streuung", gewicht: 5, art: "relativ" },
];
export const SCHWELLEN = { kosten: { punkteProPp: 100 / 0.3, gleich: 0.03 }, konz: { einzelOk: 5, einzelMax: 25, top3Ok: 15, top3Max: 50 }, deckungMin: 50, viele: 40 };

export const ASSET_NAME = { aktien: "Aktien", obli: "Obligationen", gold: "Gold", liq: "Liquidität", andere: "Rohstoffe / Übrige" };
const ASSET_ORDER = ["aktien", "obli", "gold", "liq", "andere"];

const r1 = (v) => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pp = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(r1(v)).toFixed(1) + " Prozentpunkte";
const de = (v, nd = 1) => (Math.round(v * 10 ** nd) / 10 ** nd).toFixed(nd);

export const noteVon = (score) => Math.round((1 + (5 * score) / 100) * 10) / 10;
export function stufe(score) {
  if (score >= 85) return { key: "top", name: "Musterschüler", ton: "pos", text: "Sehr nah am Musterportfolio." };
  if (score >= 70) return { key: "gut", name: "Sehr solide", ton: "pos", text: "Nah am Muster, mit einzelnen Abweichungen." };
  if (score >= 55) return { key: "ok", name: "Solide Basis", ton: "info", text: "Gute Basis, aber mit spürbaren Abweichungen." };
  if (score >= 40) return { key: "pot", name: "Mit Potenzial", ton: "warn", text: "Deutliche Abweichungen vom Muster." };
  return { key: "weit", name: "Noch weit weg", ton: "neg", text: "Das Portfolio unterscheidet sich stark vom Muster." };
}

const normiere = (pos) => {
  const s = pos.reduce((a, p) => a + (p.w > 0 ? p.w : 0), 0) || 1;
  return pos.filter((p) => p.w > 0).map((p) => ({ ...p, w: (p.w / s) * 100 }));
};

// Kennzahlen eines Portfolios (ein Satz Positionen)
export function kennzahlen(posRoh, themenVon = () => null) {
  const pos = normiere(posRoh);
  const klassen = Object.fromEntries(ASSET_ORDER.map((k) => [k, 0]));
  pos.forEach((p) => { klassen[p.klasse in klassen ? p.klasse : "andere"] += p.w; });
  const z = zusammensetzung(pos);
  const themen = new Map();
  let einzel = 0;
  let themaEtf = 0; // Themen-ETFs (Satellit): zählen zum Megathema, nicht zu den Einzeltiteln
  pos.forEach((p) => {
    if (p.typ === "etf" && p.themen?.length) {
      themaEtf += p.w;
      p.themen.forEach((id) => themen.set(id, (themen.get(id) || 0) + p.w / p.themen.length));
      return;
    }
    if (p.typ !== "aktie") return;
    einzel += p.w;
    const th = p.themen || themenVon(p.t?.symbol || p.symbol) || [];
    if (th.length) th.forEach((id) => themen.set(id, (themen.get(id) || 0) + p.w / th.length));
    else themen.set("ohne", (themen.get("ohne") || 0) + p.w);
  });
  const mitThema = [...themen.entries()].filter(([k]) => k !== "ohne").reduce((s, [, v]) => s + v, 0);
  // Kosten: laufende Produktkosten (TER) in % des Gesamtportfolios; ETFs ohne bekannte TER werden getrennt ausgewiesen
  let terSumme = 0, etfW = 0, etfOhneTer = 0;
  pos.filter((p) => p.typ === "etf").forEach((p) => {
    etfW += p.w;
    if (p.e && p.e.ter != null) terSumme += (p.w * p.e.ter) / 100; else etfOhneTer += p.w;
  });
  const anlage = pos.filter((p) => p.typ !== "konto");
  const sumA = anlage.reduce((s, p) => s + p.w, 0) || 1;
  const neff = anlage.length ? 1 / anlage.reduce((s, p) => s + (p.w / sumA) ** 2, 0) : 0;
  const aktien = pos.filter((p) => p.typ === "aktie").sort((a, b) => b.w - a.w);
  const nameVon = (p) => p.name || p.t?.anzeigename || p.t?.name || p.e?.name || p.symbol || "Position";
  return {
    pos, klassen, z, themen, einzel, mitThema, themaEtf, etfW,
    ter: terSumme, terBekanntAnteil: etfW > 0 ? ((etfW - etfOhneTer) / etfW) * 100 : 100, etfOhneTer,
    nEinzel: aktien.length, nEtf: pos.filter((p) => p.typ === "etf").length, nGesamt: anlage.length, neff,
    maxEinzel: aktien[0] ? aktien[0].w : 0, maxEinzelName: aktien[0] ? nameVon(aktien[0]) : null,
    top3: aktien.slice(0, 3).reduce((s, p) => s + p.w, 0), top3Namen: aktien.slice(0, 3).map(nameVon),
    deckungLaender: z.aktienW > 0 ? 100 - ((z.laender.find((x) => x.k === KEINE_DATEN)?.w) || 0) : null,
    deckungBranchen: z.aktienW > 0 ? 100 - ((z.branchen.find((x) => x.k === KEINE_DATEN)?.w) || 0) : null,
    deckungWaehrung: 100 - ((z.waehrung.find((x) => x.k === KEINE_DATEN)?.w) || 0),
  };
}

// Zwei Verteilungen gegenüberstellen. Listen: [{ k, n, w, rest }]; «keine Daten» wird entfernt und neu auf 100 % gerechnet.
export function gegenueber(listeEigen, listeMuster, nameVon = null) {
  const bereinigt = (l) => {
    const known = l.filter((x) => x.k !== KEINE_DATEN);
    const s = known.reduce((a, x) => a + x.w, 0);
    return { s, map: new Map(known.map((x) => [x.k, { n: x.n, w: s > 0 ? (x.w / s) * 100 : 0 }])) };
  };
  const a = bereinigt(listeEigen), m = bereinigt(listeMuster);
  const keys = new Set([...a.map.keys(), ...m.map.keys()]);
  const rows = [...keys].map((k) => {
    const own = a.map.get(k)?.w || 0, mu = m.map.get(k)?.w || 0;
    return { k, n: nameVon ? nameVon(k) : (a.map.get(k) || m.map.get(k)).n, own, muster: mu, delta: own - mu, rest: k === UEBRIGE };
  });
  rows.sort((x, y) => (x.rest - y.rest) || Math.max(y.own, y.muster) - Math.max(x.own, x.muster));
  const D = rows.reduce((s, r) => s + Math.abs(r.delta), 0) / 2;
  return { rows, D, hatEigen: a.s > 0, hatMuster: m.s > 0 };
}

const scoreStruktur = (D, dmax) => Math.round(100 * (1 - Math.min(1, D / dmax)));
export function verdictStruktur(score) {
  if (score >= 85) return { ton: "pos", text: "Nah am Muster" };
  if (score >= 65) return { ton: "info", text: "Leicht anders" };
  if (score >= 40) return { ton: "warn", text: "Deutlich anders" };
  return { ton: "neg", text: "Weit weg vom Muster" };
}
const VERDICT_REL = { besser: { ton: "pos", text: "Besser als Muster" }, gleich: { ton: "info", text: "Gleichwertig" }, schlechter: { ton: "neg", text: "Schlechter als Muster" } };

const abweichText = (rows, nameFn = (r) => r.n, schwelle = 3, n = 2) => {
  const ueber = rows.filter((r) => r.delta >= schwelle && !r.rest).sort((a, b) => b.delta - a.delta).slice(0, n);
  const unter = rows.filter((r) => r.delta <= -schwelle && !r.rest).sort((a, b) => a.delta - b.delta).slice(0, n);
  const teile = [];
  if (ueber.length) teile.push("Mehr als im Muster: " + ueber.map((r) => `${nameFn(r)} ${de(r.own, 0)} % statt ${de(r.muster, 0)} %`).join(", "));
  if (unter.length) teile.push("Weniger als im Muster: " + unter.map((r) => `${nameFn(r)} ${de(r.own, 0)} % statt ${de(r.muster, 0)} %`).join(", "));
  return teile.join(". ") + (teile.length ? "." : "");
};

// ctx: { betrag (CHF, optional), etfAlternativen: (e) => ETF des Musters mit gleichem Baustein, themaName: (id) => Name, profilName }
export function vergleichen(eigenPos, musterPos, opt = {}) {
  const { betrag = 0, alternative = () => null, themaName = (id) => id, themenVon = () => null, musterOut = "1", persona = "" } = opt;
  const E = kennzahlen(eigenPos, themenVon), M = kennzahlen(musterPos, themenVon);
  const dims = [];
  const rund = (v) => (v >= 2000 ? Math.round(v / 100) * 100 : Math.round(v / 10) * 10);
  const fr = (v) => Math.round(v).toLocaleString("de-CH").replace(/[’']/g, "’");
  const chf = (pct) => (betrag > 0 ? ` (rund CHF ${fr(rund((betrag * Math.abs(pct)) / 100))})` : "");

  // 1 Asset Allocation
  {
    const d = DIMENSIONEN[0];
    const rows = ASSET_ORDER.map((k) => ({ k, n: ASSET_NAME[k], own: E.klassen[k], muster: M.klassen[k], delta: E.klassen[k] - M.klassen[k] })).filter((r) => r.own > 0.05 || r.muster > 0.05);
    const D = rows.reduce((s, r) => s + Math.abs(r.delta), 0) / 2;
    const score = scoreStruktur(D, d.dmax);
    const da = E.klassen.aktien - M.klassen.aktien;
    const hinweise = [];
    let warum = `Aktienanteil ${de(E.klassen.aktien, 0)} % (Muster ${de(M.klassen.aktien, 0)} %). `;
    if (da > 5) { warum += `Das Portfolio ist riskanter als das Muster für den Typ «${persona}».`; hinweise.push(`Der Aktienanteil liegt rund ${de(da, 0)} Prozentpunkte${chf(da)} über dem Muster; im Muster ist dieser Teil in Obligationen CHF oder Liquidität.`); }
    else if (da < -5) { warum += `Das Portfolio ist defensiver als das Muster: weniger Schwankung, aber auch weniger Renditechance.`; hinweise.push(`Der Aktienanteil liegt rund ${de(-da, 0)} Prozentpunkte${chf(da)} unter dem Muster. Das Muster setzt voraus, dass Horizont und Risikobereitschaft zum Profil passen.`); }
    else warum += "Das Risiko liegt in der Nähe des Musters. ";
    const o = abweichText(rows.filter((r) => r.k !== "aktien"), (r) => r.n, 4);
    if (o) warum += " " + o;
    if (E.klassen.andere > 5) hinweise.push(`${de(E.klassen.andere, 0)} % liegen in Rohstoffen oder nicht zugeordneten Positionen. Das Muster hat dafür nur Gold.`);
    dims.push({ ...d, score, bewertet: true, D, rows, verdict: verdictStruktur(score), warum: warum.trim(), hinweise, einheit: "Anteil am Gesamtportfolio" });
  }

  // 2–4 Währungen, Länder, Branchen
  const verteil = (d, listeE, listeM, deckung, mindestAktien) => {
    const g = gegenueber(listeE, listeM);
    const nb = (grund) => ({ ...d, score: null, bewertet: false, grund, rows: g.rows, D: g.D, verdict: { ton: "", text: "Nicht bewertet" }, warum: grund, hinweise: [], einheit: d.id === "waehrung" ? "Anteil am Gesamtportfolio" : "Anteil am Aktienteil" });
    if (mindestAktien && E.z.aktienW < 5) {
      if (M.z.aktienW >= 5) return { ...nb("Kein nennenswerter Aktienteil im Portfolio, das Muster hat einen: keine Streuung über Länder und Branchen, daher 0 Punkte."), score: 0, bewertet: true, verdict: verdictStruktur(0) };
      return nb("Kein nennenswerter Aktienteil im Portfolio.");
    }
    if (deckung != null && deckung < SCHWELLEN.deckungMin) return { ...nb(`Für ${de(100 - deckung, 0)} % des Bereichs liegen keine Daten vor (unter ${SCHWELLEN.deckungMin} % Abdeckung): Datenlücke, zählt in der Gesamtnote mit höchstens 50 Punkten.`), luecke: true };
    if (!g.hatEigen || !g.hatMuster) return nb("Keine vergleichbaren Daten.");
    const score = scoreStruktur(g.D, d.dmax);
    return { ...d, score, bewertet: true, D: g.D, rows: g.rows, deckung, verdict: verdictStruktur(score), einheit: d.id === "waehrung" ? "Anteil am Gesamtportfolio" : "Anteil am Aktienteil", warum: "", hinweise: [] };
  };
  const wd = verteil(DIMENSIONEN[1], E.z.waehrung, M.z.waehrung, E.deckungWaehrung, false);
  if (wd.bewertet) {
    wd.warum = abweichText(wd.rows, (r) => r.k, 4) || "Die Währungsverteilung liegt nahe am Muster.";
    const top = wd.rows.filter((r) => r.delta > 8 && r.k !== "CHF" && !r.rest).sort((a, b) => b.delta - a.delta)[0];
    if (top) wd.hinweise.push(`${top.k} macht ${de(top.own, 0)} % aus (Muster ${de(top.muster, 0)} %). Das Muster hat hier weniger Fremdwährungsrisiko (z. B. über CHF-abgesicherte ETFs oder Titel in CHF).`);
    const ch = wd.rows.find((r) => r.k === "CHF");
    if (ch && ch.delta < -8) wd.hinweise.push(`Nur ${de(ch.own, 0)} % in CHF (Muster ${de(ch.muster, 0)} %): Das Muster hält den Franken-Anteil über Schweizer Titel, Obligationen CHF und Liquidität.`);
  }
  dims.push(wd);
  const ld = verteil(DIMENSIONEN[2], E.z.laender, M.z.laender, E.deckungLaender, true);
  if (ld.bewertet) {
    ld.warum = abweichText(ld.rows, (r) => r.n, 4) || "Die Länderverteilung des Aktienteils liegt nahe am Muster.";
    const top = ld.rows.filter((r) => r.delta > 8 && !r.rest).sort((a, b) => b.delta - a.delta)[0];
    const fehlt = ld.rows.filter((r) => r.delta < -6 && !r.rest).sort((a, b) => a.delta - b.delta).slice(0, 2).map((r) => r.n);
    if (top) ld.hinweise.push(`${top.n} ist mit ${de(top.own, 0)} % deutlich höher gewichtet als im Muster (${de(top.muster, 0)} %)${fehlt.length ? `; untervertreten: ${fehlt.join(" und ")}` : ""}. Das ist ein Länder-Klumpenrisiko.`);
  }
  dims.push(ld);
  const bd = verteil(DIMENSIONEN[3], E.z.branchen, M.z.branchen, E.deckungBranchen, true);
  if (bd.bewertet) {
    bd.warum = abweichText(bd.rows, (r) => r.n, 4) || "Die Branchenverteilung des Aktienteils liegt nahe am Muster.";
    const top = bd.rows.filter((r) => r.delta > 7 && !r.rest).sort((a, b) => b.delta - a.delta)[0];
    if (top) bd.hinweise.push(`${top.n} hat ${de(top.own, 0)} % Anteil (Muster ${de(top.muster, 0)} %). Eine breitere Branchenstreuung verringert die Abhängigkeit von einer Branche.`);
  }
  dims.push(bd);

  // 5 Megathemen
  {
    const d = DIMENSIONEN[4];
    const keys = new Set([...E.themen.keys(), ...M.themen.keys()]);
    const rows = [...keys].map((k) => ({ k, n: k === "ohne" ? "Einzeltitel ohne Megathema" : themaName(k), own: E.themen.get(k) || 0, muster: M.themen.get(k) || 0 }))
      .map((r) => ({ ...r, delta: r.own - r.muster })).sort((a, b) => (a.k === "ohne") - (b.k === "ohne") || Math.max(b.own, b.muster) - Math.max(a.own, a.muster));
    const gesE = E.einzel + E.themaEtf, gesM = M.einzel + M.themaEtf; // Einzeltitel und Themen-ETFs
    // Vergleichsbasis: Anteil am Gesamtportfolio, plus Rest = ETFs/Anleihen/Gold/Liquidität (kein Einzeltitel)
    const restE = 100 - gesE, restM = 100 - gesM;
    const alle = [...rows.filter((r) => r.k !== "ohne"), ...rows.filter((r) => r.k === "ohne"), { k: "etf", n: "Keine Megathemen (breite ETFs, Anleihen, Gold, Liquidität)", own: restE, muster: restM, delta: restE - restM, rest: true }];
    const D = alle.reduce((s, r) => s + Math.abs(r.delta), 0) / 2;
    if (M.mitThema < 1) {
      dims.push({ ...d, score: null, bewertet: false, grund: "Das Muster enthält keine Megathemen (Einzeltitel oder Themen-ETFs): nur zur Information, keine Bewertung. Unter «Anlagevorschlag» lassen sich Megathemen ins Muster aufnehmen.", rows: alle, D, verdict: { ton: "", text: "Nicht bewertet" }, warum: `Du hältst ${de(E.mitThema, 0)} % in Megathemen (Einzeltitel und Themen-ETFs). Das Muster hält keine.`, hinweise: [], einheit: "Anteil am Gesamtportfolio" });
    } else {
      const score = scoreStruktur(D, d.dmax);
      const hinweise = [];
      const dm = E.mitThema - M.mitThema;
      let warum = `Megathemen (Einzeltitel und Themen-ETFs): ${de(E.mitThema, 0)} % deines Portfolios (Muster ${de(M.mitThema, 0)} %). `;
      if (dm > 15) { warum += "Das Portfolio ist thematischer als das Muster: höhere Chancen, aber auch höhere Schwankung."; hinweise.push(`Der Anteil in Megathemen (Einzeltitel und Themen-ETFs) liegt ${de(dm, 0)} Prozentpunkte über dem Muster. Im Muster begrenzt ein breiter ETF-Kern das Risiko.`); }
      else if (dm < -10) { warum += "Das Muster setzt stärker auf Megathemen."; hinweise.push(`Das Muster hält ${de(M.mitThema, 0)} % in Megathemen (gestreut über mehrere Themen); Informationen dazu unter «Megathemen».`); }
      const o = abweichText(rows.filter((r) => r.k !== "ohne"), (r) => r.n, 3);
      if (o) warum += o;
      dims.push({ ...d, score, bewertet: true, D, rows: alle, verdict: verdictStruktur(score), warum: warum.trim(), hinweise, einheit: "Anteil am Gesamtportfolio" });
    }
  }

  // 6 Kosten
  {
    const d = DIMENSIONEN[5];
    // TER bezogen auf den ETF-Teil (gewichteter Durchschnitt): Liquidität und Einzeltitel senken die Kennzahl nicht künstlich.
    const terEtf = (m) => (m.etfW - m.etfOhneTer > 0 ? (m.ter * 100) / (m.etfW - m.etfOhneTer) : null);
    const tE = terEtf(E), tM = terEtf(M);
    const rows = [
      { k: "teretf", n: "Durchschnittliche TER der ETFs", own: tE ?? 0, muster: tM ?? 0, delta: (tE ?? 0) - (tM ?? 0), einheitText: "%" },
      { k: "ter", n: "Laufende Produktkosten auf das ganze Portfolio", own: E.ter, muster: M.ter, delta: E.ter - M.ter, einheitText: "%" },
    ];
    const nbK = (grund, extra = {}) => ({ ...d, score: null, bewertet: false, grund, rows, verdict: { ton: "", text: "Nicht bewertet" }, warum: grund, hinweise: [], einheit: "Prozent pro Jahr", ...extra });
    if (E.nGesamt === 0) {
      dims.push({ ...nbK("Keine investierten Positionen (nur Liquidität): keine Produktkosten, aber auch keine Anlage – 0 Punkte."), score: 0, bewertet: true, verdict: VERDICT_REL.schlechter });
    } else if (E.etfW > 0 && E.terBekanntAnteil < SCHWELLEN.deckungMin) {
      dims.push(nbK(`Für ${de(100 - E.terBekanntAnteil, 0)} % der ETF-Positionen ist keine TER bekannt: Datenlücke, zählt in der Gesamtnote mit höchstens 50 Punkten.`, { luecke: true }));
    } else if (tE == null || tM == null) {
      dims.push(nbK(E.etfW > 0 ? "Das Muster enthält keine ETFs mit bekannter TER: kein Kostenvergleich." : "Nur Einzeltitel: Aktien haben keine TER. Kosten entstehen beim Kauf und Verkauf (Courtage, Spread, Stempelsteuer, allenfalls Wechselkurszuschlag) – diese sind nicht erfasst, deshalb keine Bewertung."));
    } else {
      const diff = tE - tM;
      const score = Math.round(clamp(100 - Math.max(0, diff) * SCHWELLEN.kosten.punkteProPp, 0, 100));
      const v = diff <= -SCHWELLEN.kosten.gleich ? "besser" : diff <= SCHWELLEN.kosten.gleich ? "gleich" : "schlechter";
      const hinweise = [];
      let warum = `Durchschnittliche TER der ETFs ${de(tE, 2)} % pro Jahr (Muster ${de(tM, 2)} %); aufs ganze Portfolio ${de(E.ter, 2)} %${betrag > 0 ? `, rund CHF ${fr(Math.round((betrag * E.ter) / 100))} bei CHF ${fr(betrag)}` : ""}. `;
      warum += v === "besser" ? "Das ist günstiger als das Muster." : v === "gleich" ? "Das entspricht etwa dem Muster." : "Das ist teurer als das Muster.";
      warum += " Bewertet wird die TER des ETF-Teils. Einzeltitel haben keine TER, verursachen aber Transaktionskosten; Courtagen, Depotgebühren, Spreads und Wechselkurszuschläge sind nicht enthalten.";
      if (diff > SCHWELLEN.kosten.gleich) {
        const teuer = E.pos.filter((p) => p.typ === "etf" && p.e?.ter != null).map((p) => ({ p, k: (p.w * p.e.ter) / 100 })).sort((a, b) => b.k - a.k)[0];
        if (teuer) {
          const alt = alternative(teuer.p.e);
          hinweise.push(`${teuer.p.e.name || teuer.p.name} (TER ${de(teuer.p.e.ter, 2)} %) verursacht den grössten Teil der Kosten${alt && alt.ter < teuer.p.e.ter ? `; im Muster für denselben Baustein: ${alt.name} (TER ${de(alt.ter, 2)} %)` : "; ETFs auf denselben Index gibt es teils mit tieferer TER"}.`);
        }
      }
      dims.push({ ...d, score, bewertet: true, rows, verdict: VERDICT_REL[v], warum, hinweise, einheit: "Prozent pro Jahr", terBekannt: E.terBekanntAnteil });
    }
  }

  // 7 Konzentration / Klumpenrisiko
  {
    const d = DIMENSIONEN[6];
    const S = SCHWELLEN.konz;
    const punkte = (m) => Math.round(100 - clamp(((m.maxEinzel - S.einzelOk) / (S.einzelMax - S.einzelOk)) * 60, 0, 60) - clamp(((m.top3 - S.top3Ok) / (S.top3Max - S.top3Ok)) * 40, 0, 40));
    const sE = punkte(E), sM = punkte(M);
    const v = sE >= sM + 5 ? "besser" : sE >= sM - 5 ? "gleich" : "schlechter";
    const rows = [
      { k: "max", n: "Grösster Einzeltitel", own: E.maxEinzel, muster: M.maxEinzel, delta: E.maxEinzel - M.maxEinzel },
      { k: "top3", n: "Top 3 Einzeltitel zusammen", own: E.top3, muster: M.top3, delta: E.top3 - M.top3 },
    ];
    const hinweise = [];
    let warum = E.nEinzel ? `Grösster Einzeltitel: ${E.maxEinzelName} mit ${de(E.maxEinzel, 1)} % (Muster ${de(M.maxEinzel, 1)} %); die drei grössten machen ${de(E.top3, 1)} % aus (Muster ${de(M.top3, 1)} %). ` : "Keine Einzeltitel im Portfolio: kein Klumpenrisiko durch einzelne Aktien. ";
    warum += v === "besser" ? "Das ist breiter gestreut als das Muster." : v === "gleich" ? "Das entspricht etwa dem Muster." : "Das ist konzentrierter als das Muster.";
    if (E.maxEinzel > S.einzelOk) hinweise.push(`${E.maxEinzelName} hat ${de(E.maxEinzel, 0)} % Gewicht. Eine verbreitete Faustregel sieht einzelne Titel bei höchstens ${S.einzelOk}–10 % des Portfolios; die Position liegt ${de(E.maxEinzel - 8, 0)} Prozentpunkte${chf(E.maxEinzel - 8)} darüber.`);
    else if (E.top3 > S.top3Ok + 10) hinweise.push(`Die drei grössten Einzeltitel (${E.top3Namen.join(", ")}) machen ${de(E.top3, 0)} % aus: ein Klumpenrisiko.`);
    if (E.nGesamt === 0) dims.push({ ...d, score: 0, scoreMuster: sM, bewertet: true, rows, verdict: VERDICT_REL.schlechter, warum: "Keine investierten Positionen (nur Liquidität): nicht als Streuung gewertet, 0 Punkte.", hinweise: [], einheit: "Prozent des Gesamtportfolios" });
    else dims.push({ ...d, score: clamp(sE, 0, 100), scoreMuster: sM, bewertet: true, rows, verdict: VERDICT_REL[v], warum, hinweise, einheit: "Prozent des Gesamtportfolios" });
  }

  // 8 Anzahl Titel
  {
    const d = DIMENSIONEN[7];
    const ratio = M.neff > 0 ? E.neff / M.neff : 1;
    const viele = E.nGesamt > SCHWELLEN.viele;
    const score = Math.round(clamp(100 * Math.min(1, ratio) - (viele ? 10 : 0), 0, 100));
    const v = viele ? "schlechter" : ratio >= 1.15 ? "besser" : ratio >= 0.85 ? "gleich" : "schlechter";
    const rows = [
      { k: "ein", n: "Einzeltitel", own: E.nEinzel, muster: M.nEinzel, delta: E.nEinzel - M.nEinzel, ganz: true },
      { k: "etf", n: "ETFs", own: E.nEtf, muster: M.nEtf, delta: E.nEtf - M.nEtf, ganz: true },
      { k: "ges", n: "Positionen gesamt", own: E.nGesamt, muster: M.nGesamt, delta: E.nGesamt - M.nGesamt, ganz: true },
      { k: "neff", n: "Effektive Anzahl (gleich gross gedacht)", own: E.neff, muster: M.neff, delta: E.neff - M.neff, dez: 1 },
    ];
    const hinweise = [];
    let warum = `${E.nGesamt} ${E.nGesamt === 1 ? "Position" : "Positionen"} (${E.nEinzel} ${E.nEinzel === 1 ? "Einzeltitel" : "Einzeltitel"}, ${E.nEtf} ${E.nEtf === 1 ? "ETF" : "ETFs"}), effektiv wie ${de(E.neff, 1)} gleich grosse Positionen; das Muster kommt auf ${de(M.neff, 1)}. `;
    warum += viele ? `Mit mehr als ${SCHWELLEN.viele} Positionen wird es unübersichtlich.` : v === "besser" ? "Das ist breiter aufgestellt als das Muster." : v === "gleich" ? "Das entspricht etwa dem Muster." : "Das ist weniger breit aufgestellt als das Muster.";
    warum += " Ein ETF enthält selbst viele Titel: wenige ETFs sind kein Klumpenrisiko, siehe Länder und Branchen.";
    if (viele) hinweise.push(`Mit ${E.nGesamt} Positionen ist die Übersicht schwer; viele kleine Positionen bringen kaum zusätzliche Streuung.`);
    else if (ratio < 0.85) hinweise.push(`Nur ${E.nGesamt} ${E.nGesamt === 1 ? "Position" : "Positionen"}: die Streuung ist geringer als im Muster.`);
    dims.push({ ...d, score, bewertet: true, rows, verdict: VERDICT_REL[v], warum, hinweise, einheit: "Anzahl" });
  }

  // Gesamt
  // Datenlücken werden nicht belohnt: Bereiche, die nur wegen fehlender Daten unbewertet sind, zählen mit
  // höchstens 50 Punkten (bzw. dem tieferen Schnitt der bewerteten Bereiche) in die Gesamtnote.
  const echt = dims.filter((x) => x.bewertet);
  const schnitt = echt.length ? echt.reduce((s, x) => s + x.score * x.gewicht, 0) / (echt.reduce((s, x) => s + x.gewicht, 0) || 1) : 0;
  dims.filter((x) => !x.bewertet && x.luecke).forEach((x) => { x.scoreLuecke = Math.round(Math.min(50, schnitt)); });
  const bew = [...echt, ...dims.filter((x) => x.scoreLuecke != null).map((x) => ({ ...x, score: x.scoreLuecke }))];
  const gsum = bew.reduce((s, x) => s + x.gewicht, 0) || 1;
  const gesamt = Math.round(bew.reduce((s, x) => s + x.score * x.gewicht, 0) / gsum);
  const stufeG = stufe(gesamt);
  const verlust = bew.filter((x) => x.bewertet).map((x) => ({ x, v: (x.gewicht * (100 - x.score)) / gsum })).sort((a, b) => b.v - a.v);
  const staerken = [...bew].sort((a, b) => b.score - a.score).filter((x) => x.score >= 80).slice(0, 2);
  const schwaechen = verlust.filter((o) => o.x.score < 80).slice(0, 2).map((o) => o.x);
  const prio = verlust.filter((o) => o.x.score < 85 && o.x.hinweise.length).slice(0, 4).map((o) => ({ dim: o.x.id, titel: o.x.titel, text: o.x.hinweise[0], punkte: Math.round(o.v) }));
  const summe = `${stufeG.text} ${staerken.length ? "Stärken: " + staerken.map((x) => x.kurz).join(", ") + ". " : ""}${schwaechen.length ? "Grösste Abweichungen: " + schwaechen.map((x) => x.kurz).join(", ") + "." : "Keine grösseren Schwächen gegenüber dem Muster."}`;
  return { E, M, dims, gesamt: { score: gesamt, note: noteVon(gesamt), stufe: stufeG, summe, bewertetGewicht: gsum, nichtBewertet: dims.filter((x) => !x.bewertet).map((x) => x.titel), luecken: dims.filter((x) => x.scoreLuecke != null).map((x) => x.titel) }, prio };
}
