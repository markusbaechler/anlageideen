// Analysten-Potenzial live und Begriffe der Titel-Analyse (reine Funktionen, ohne DOM: in Node testbar).
//
// Das Kursziel-Mittel stammt aus der wöchentlichen Analyse (Stand-Datum sichtbar). Das Potenzial wird bei jeder
// Anzeige aus dem aktuellen Kurs (kurse.json, täglich) neu berechnet – nicht eingefroren.
// Regeln: erst ab MIN_ANALYSTEN Meinungen; |Potenzial| ≥ POT_EXTREM % oder Kursziel-Spanne hoch/tief ≥ 3 = «extrem».
export const MIN_ANALYSTEN = 3;
export const POT_EXTREM = 50;

// Hundertstel-Einheiten (Pence, Agorot, Cents): Yahoo meldet Kursziele in der Einheit des Kurses der Analyse,
// kurse.json führt teilweise die Hauptwährung. Faktor, um einen Kurs in der Währung «von» in die Einheit «nach» umzurechnen.
const HUNDERTSTEL = { GBp: "GBP", ILA: "ILS", ZAc: "ZAR" };
export function einheitFaktor(von, nach) {
  if (!von || !nach || von === nach) return 1;
  if (HUNDERTSTEL[nach] === von) return 100; // Kurs in GBP, Kursziel in GBp
  if (HUNDERTSTEL[von] === nach) return 0.01;
  return null; // nicht vergleichbar
}

// a: analysten-Block des Titels, kurs: { preis, waehrung, datum } aus der Analyse, live: Eintrag aus kurse.json (optional)
export function potenzialLive(a, kurs, live) {
  const leer = (grund) => ({ wert: null, grund, extrem: false });
  if (!a || !a.anzahl) return leer("keine Analystendaten");
  if (a.anzahl < MIN_ANALYSTEN) return leer(`nur ${a.anzahl} ${a.anzahl === 1 ? "Analyst" : "Analysten"} (Potenzial erst ab ${MIN_ANALYSTEN})`);
  if (!a.kurszielMittel) return leer("kein Kursziel");
  const zielWhg = a.waehrung || kurs?.waehrung;
  let p = null, d = null, liveKurs = false;
  if (live && live.p) {
    const f = einheitFaktor(live.cur, zielWhg);
    if (f !== null) { p = live.p * f; d = live.d; liveKurs = true; }
  }
  if (p === null && kurs?.preis) { p = kurs.preis; d = kurs.datum; }
  if (!p) return leer("kein Kurs");
  const wert = Math.round((a.kurszielMittel / p - 1) * 1000) / 10;
  const spanne = a.kurszielHoch && a.kurszielTief && a.kurszielTief > 0 ? a.kurszielHoch / a.kurszielTief : null;
  const extrem = Math.abs(wert) >= POT_EXTREM || (spanne !== null && spanne >= 3);
  return { wert, kursDatum: d, live: liveKurs, kursziel: a.kurszielMittel, zielDatum: a.datum, waehrung: zielWhg, extrem, spanne, grund: null };
}

// Kurztext für Listen: «+12.3 %» oder «–» mit Grund im title
export function potenzialKurz(pl, fpct) {
  if (pl.wert === null) return { html: "–", title: pl.grund || "" };
  return { html: fpct(pl.wert) + (pl.extrem ? " ⚠" : ""), title: pl.extrem ? "Extremwert: Kursziele weit gestreut oder sehr weit vom Kurs – mit Vorsicht lesen" : "" };
}

// Rollen und Begriffe
export const KAT = { leader: "Leader", rising: "Rising Stars", loosers: "Kursverlierer", ch: "Schweizer Titel" };
export const KAT_TXT = {
  leader: "Die grössten Titel des Themas nach Börsenwert – zuerst reine Themenwerte und Titel mit starkem Themenbezug (auch wenn sie schwach gelaufen sind), breite Profiteure zuletzt.",
  rising: "Kleinere Titel (unter 50 Mrd. CHF Börsenwert) mit dem stärksten Wachstum und Momentum.",
  loosers: "Die Titel mit der schwächsten Kursentwicklung der letzten 12 Monate – getrennt nach «Schwaches Profil» und «Erholungskriterien erfüllt». Eine Einordnung, keine Handlungsanweisung.",
  ch: "An der SIX kotierte Schweizer Titel mit Bezug zum Thema, zuerst nach thematischer Reinheit.",
};
export const LOOSER_GRUPPE = {
  schwach: { name: "Schwaches Profil", text: "schwacher Kurs, und Umsatz, Marge oder Analystensicht erfüllen die Erholungskriterien nicht" },
  erholung: { name: "Erholungskriterien erfüllt", text: "schwacher Kurs, aber Umsatz, Marge und Analystensicht erfüllen die Kriterien" },
};
export const looserGruppe = (g) => (g === "meiden" ? "schwach" : g); // ältere Daten: «meiden»
export const REINHEIT = {
  rein: { name: "Reiner Themenwert", kurz: "rein", text: "Das Kerngeschäft liegt im Thema." },
  stark: { name: "Starker Themenbezug", kurz: "stark", text: "Bedeutender Teil des Geschäfts liegt im Thema, das Unternehmen ist aber breiter aufgestellt." },
  breit: { name: "Breiter Profiteur", kurz: "breit", text: "Profitiert vom Thema, das Thema ist aber nur ein Teil des Geschäfts." },
};
// Ältere Signale (vor 1.6) auf die neuen Begriffe abbilden
export const signalText = (s) => ({ Meiden: "Vorsicht", Erholungskandidat: "Neutral" }[s] || s);
export const SIG_CLS = { Positiv: "pos", Neutral: "info", Vorsicht: "neg", "Zu wenige Daten": "" };

// Fundamentalwert mit Ausreisser-Kennzeichnung: { wert, ausreisser }
export function fundWert(f, key) {
  const v = f?.[key];
  const ar = f?.ausreisser?.[key];
  return { wert: v === undefined ? null : v, ausreisser: ar === undefined ? null : ar };
}
