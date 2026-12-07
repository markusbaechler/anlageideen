// Ebene 1 – «Strategischer Investment Genius»: Profil, Hausmeinung, Einzeltitel- und ETF-Allokation.
// Alle Gewichte sind Modellrechnungen aus datierten Quellen (hausmeinung.json), keine Anlageberatung.

export const FRAGEN = [
  { id: "ziel", icon: "ziel", titel: "Was soll dein Geld für dich tun?", hint: "Es gibt kein Richtig oder Falsch – nur dein Ziel.",
    opts: [["Erhalten", "Kaufkraft sichern, ruhig schlafen"], ["Ruhig wachsen", "etwas mehr als das Sparkonto"], ["Kräftig wachsen", "Vermögen langfristig aufbauen"], ["Chancen packen", "maximale Rendite, ich halte Schwankungen aus"]] },
  { id: "horizont", icon: "uhr", titel: "Wann brauchst du das Geld?", hint: "Je länger der Horizont, desto mehr Zeit für Erholungen.",
    opts: [["In weniger als 3 Jahren", "z. B. Wohnung, Auto"], ["In 3 bis 7 Jahren", "mittelfristiges Ziel"], ["In 7 bis 15 Jahren", "z. B. Ausbildung der Kinder"], ["In mehr als 15 Jahren", "z. B. Altersvorsorge"]] },
  { id: "reaktion", icon: "welle", titel: "Dein Depot fällt in drei Monaten um 20 %. Was tust du?", hint: "Das passiert an den Aktienmärkten etwa alle paar Jahre.",
    opts: [["Alles verkaufen", "Hauptsache raus"], ["Einen Teil verkaufen", "das Risiko reduzieren"], ["Abwarten", "das geht vorbei"], ["Nachkaufen", "jetzt ist es günstig"]] },
  { id: "erfahrung", icon: "buch", titel: "Wie vertraut bist du mit Aktien und ETFs?", hint: "Fliesst nicht ins Risikoprofil ein. Bei «Ganz neu» startet der Einzeltitel-Anteil tiefer.",
    opts: [["Ganz neu", "noch nie investiert"], ["Etwas", "Fonds oder ETFs schon gekauft"], ["Erfahren", "Einzeltitel seit Jahren"], ["Profi", "ich lese Geschäftsberichte"]] },
  { id: "einzeltitel", icon: "puzzle", titel: "Wie viel Einzeltitel-Aufwand magst du?", hint: "ETFs sind einfach und breit. Einzeltitel brauchen Zeit und Nerven.",
    opts: [["Möglichst wenig", "fast alles über ETFs"], ["Ein bisschen", "einige ausgewählte Titel"], ["Gerne", "ein guter Teil in Einzeltiteln"], ["Sehr gerne", "ich will viele Einzeltitel"]] },
];

const PERSONAS = [
  { max: 25, name: "Bewahrer", icon: "schild", text: "Sicherheit zuerst: wenig Aktien, viel Stabilität." },
  { max: 45, name: "Balancierer", icon: "kompass", text: "Vorsichtig wachsen mit einem soliden Sicherheitsnetz." },
  { max: 65, name: "Stratege", icon: "ziel", text: "Ausgewogenes Wachstum, Schwankungen gehören dazu." },
  { max: 82, name: "Wachstumsjäger", icon: "rakete", text: "Langfristig kräftig wachsen, Rückschläge aushalten." },
  { max: 101, name: "Pionier", icon: "stern", text: "Maximale Chancen mit hoher Aktienquote." },
];

// Risikoprofil nur aus Ziel, Verlust-Reaktion und Horizont (Erfahrung ist keine Risikobereitschaft).
export const RISIKO_GEWICHTE = { ziel: 0.35, reaktion: 0.4, horizont: 0.25 };
export function profil(a) {
  const v = (k) => (a[k] ?? 1) / 3;
  const risiko = Math.round(Object.entries(RISIKO_GEWICHTE).reduce((s, [k, g]) => s + v(k) * g, 0) * 100);
  const hKey = ["kurz", "mittel", "lang", "sehrLang"][a.horizont ?? 2];
  const persona = PERSONAS.find((p) => risiko < p.max);
  let etAnteil = [15, 30, 45, 60][a.einzeltitel ?? 1];
  const etGedeckelt = a.erfahrung === 0 && etAnteil > 15;
  if (etGedeckelt) etAnteil = 15;
  return { risiko, hKey, persona, etAnteil, etGedeckelt };
}

// Regionen nach MSCI-Länderklassifikation (Sitzland; Holding-Sitze wie Irland/Bermuda/Jersey bei US-Kotierung = USA,
// wie MSCI z. B. Accenture, Medtronic, Eaton im MSCI USA führt). «Europa & übrige Industrieländer» umfasst auch
// Kanada, Australien, Neuseeland, Singapur, Hongkong (MSCI: entwickelt) und Israel.
const EUROPA = ["Denmark", "United Kingdom", "France", "Germany", "Netherlands", "Belgium", "Italy", "Spain", "Sweden", "Norway", "Finland", "Austria", "Portugal", "Ireland", "Luxembourg", "Switzerland", "Jersey", "Guernsey", "Isle of Man"];
const UEBRIGE_IL = ["Canada", "Australia", "New Zealand", "Singapore", "Hong Kong", "Israel"];
const EM = ["South Korea", "China", "Taiwan", "India", "Brazil", "Mexico", "Kazakhstan", "Indonesia", "Thailand", "Vietnam", "South Africa", "Turkey", "Poland", "Chile", "Malaysia", "Philippines", "Peru", "Colombia", "Saudi Arabia", "United Arab Emirates", "Qatar", "Kuwait", "Greece", "Hungary", "Czech Republic", "Egypt", "Argentina"];
const US_BOERSE = (sym) => !/\./.test(sym) || /\.(US)$/.test(sym);
export function region(t) {
  const sym = t.symbol || "";
  if (t.ch || /\.SW$/.test(sym)) return "schweiz";
  if (/\.T$/.test(sym) || t.land === "Japan") return "japan";
  if (/\.(KS|KQ|TW|TWO|NS|BO|SS|SZ|JK|BK|KL|SA|MX|WA|IS|JO)$/.test(sym)) return "em";
  if (/\.HK$/.test(sym)) return t.land === "Hong Kong" ? "europa" : "em"; // in Hongkong kotierte China-Titel = Schwellenland
  if (/\.(TO|V|AX|NZ|SI|TA)$/.test(sym)) return "europa"; // Kanada, Australien, Neuseeland, Singapur, Israel
  if (/\.(PA|DE|MI|MC|BR|CO|ST|OL|AS|L|IL|HE|VI|LS|IR)$/.test(sym)) return "europa";
  if (EM.includes(t.land)) return "em";
  if (UEBRIGE_IL.includes(t.land)) return "europa";
  // US-kotierte Titel mit Sitz in Europa (z. B. ADRs von Novo Nordisk, ASML): Europa – ausser reine Holding-Sitze
  if (EUROPA.includes(t.land) && !(US_BOERSE(sym) && ["Ireland", "Jersey", "Guernsey", "Isle of Man", "Luxembourg", "Switzerland"].includes(t.land))) return "europa";
  return "usa";
}
export const REG_NAME = { usa: "USA", europa: "Europa & übrige Industrieländer", schweiz: "Schweiz", japan: "Japan", em: "Schwellenländer" };
export const REG_HINT = { em: "inkl. Indien, China, Korea, Taiwan, Indonesien und weitere Emerging Markets", europa: "inkl. Kanada, Australien, Singapur, Hongkong und Israel (MSCI: übrige Industrieländer)" };
export const REG_FARBE = { usa: "#3554F4", europa: "#7B9CFF", schweiz: "#E11D48", japan: "#00C2A8", em: "#FF8C42" };
export const REG_KEYS = ["usa", "europa", "schweiz", "japan", "em"];

export function regionsGewichte(haus, { markus = false, schweiz = null, faktoren = null } = {}) {
  const m = haus.modell, mg = haus.marktGewichte.gewichte, er = haus.erwarteteRenditen.regionen;
  const regs = ["usa", "europa", "japan", "em"];
  const summeMg = regs.reduce((s, r) => s + mg[r], 0);
  const avg = regs.reduce((s, r) => s + er[r].mittel * mg[r], 0) / summeMg; // marktgewichteter Durchschnitt
  const roh = {}, tilt = {};
  regs.forEach((r) => { tilt[r] = Math.min(m.tiltMax, Math.max(m.tiltMin, Math.exp(m.tiltProPp * (er[r].mittel - avg)))); roh[r] = mg[r] * tilt[r]; });
  if (markus) {
    const f = faktoren || { europa: haus.markusSicht.europaFaktor, japan: haus.markusSicht.japanFaktor, usa: 1, em: 1, schweiz: 1 };
    regs.forEach((r) => { roh[r] *= f[r] ?? 1; });
  }
  let ch = schweiz ?? m.schweizAnteil;
  if (markus) {
    const f = faktoren || { schweiz: 1 };
    ch = Math.max(0, Math.min(100, ch * (f.schweiz ?? 1)));
  }
  const s = regs.reduce((a, r) => a + roh[r], 0);
  const w = {};
  if (s <= 0) {
    w.schweiz = 100;
    regs.forEach((r) => (w[r] = 0));
  } else {
    w.schweiz = ch;
    regs.forEach((r) => (w[r] = (roh[r] / s) * (100 - ch)));
  }
  const neutral = { schweiz: schweiz ?? m.schweizAnteil }; regs.forEach((r) => (neutral[r] = (mg[r] / summeMg) * (100 - neutral.schweiz)));
  return { w, neutral, tilt, avg };
}

export function anlageklassen(haus, p) {
  const m = haus.modell;
  let aktien = m.aktienquote.min + (p.risiko / 100) * (m.aktienquote.max - m.aktienquote.min);
  aktien = Math.min(aktien, m.horizontKappe[p.hKey]);
  const gold = m.gold.anteil, liq = m.liquiditaet[p.hKey];
  aktien = Math.min(aktien, 100 - gold - liq);
  const obli = Math.max(0, 100 - aktien - gold - liq);
  return { aktien: Math.round(aktien), obli: Math.round(obli), gold, liq };
}

// ETF-Auswahl je Baustein: aktiv, Kriterien erfüllt, grösser 300 Mio. CHF, dann tiefste TER,
// bei Gleichstand grösserer Fonds und CHF-Handelslinie bevorzugt.
const BAUSTEIN = { usa: "usa", europa: "eu", schweiz: "ch", japan: "jp", em: "em", gold: "gold", obliStaat: "bond-gov-ch", obliFirma: "bond-corp-ch" };
export function etfFuer(etfs, key) {
  const pre = BAUSTEIN[key];
  let c = etfs.filter((e) => (e.id === pre || e.id.startsWith(pre + "-")) && e.aktiv !== false);
  if (key === "schweiz") c = c.filter((e) => /spi/i.test(e.id) && !/mid/i.test(e.id));
  const gross = c.filter((e) => (e.groesseChfMio ?? 0) >= 300);
  const pool = gross.length ? gross : c;
  pool.sort((a, b) => a.ter - b.ter || (b.sixCcy === "CHF") - (a.sixCcy === "CHF") || (b.groesseChfMio ?? 0) - (a.groesseChfMio ?? 0));
  return pool[0] || null;
}

// Mindestgrösse einer Einzeltitel-Position in % des Gesamtvermögens: kleinere Positionen lohnen sich wegen
// Courtagen kaum und täuschen Streuung vor. Ist der Einzeltitel-Anteil kleiner, bleibt er im ETF-Kern.
export const MIN_POSITION = 1;
// ausschluss: Symbole, die schon im Themen-Satelliten stehen (kein Titel doppelt)
// sleeve: Einzeltitel-Anteil in % des Gesamtvermögens (für die Mindestgrösse; ohne Angabe keine Begrenzung)
// minPos: Mindestgrösse einer Position in % des Gesamtvermögens (aus der Mindesttranche in CHF; Standard MIN_POSITION)
export function einzeltitelAuswahl(alleTitel, regW, p, { themaFaktoren = null, ausschluss = null, sleeve = null, minPos = MIN_POSITION } = {}) {
  const MINP = Math.max(0.01, minPos ?? MIN_POSITION);
  let N = Math.round(8 + (p.risiko / 100) * 12);
  const NSoll = N;
  if (sleeve != null) N = Math.min(N, Math.floor(sleeve / MINP + 1e-9));
  const okKat = p.risiko >= 55 ? ["leader", "ch", "rising"] : ["leader", "ch"];
  const tf = (t) => {
    const f = themaFaktoren?.[t.themaId];
    return f == null ? 1 : f;
  };
  const seen = new Set();
  const kand = alleTitel
    .filter((t) => okKat.includes(t.kategorie) && t.fazit && ["Positiv", "Neutral"].includes(t.fazit.signal) && t.fazit.score != null)
    .filter((t) => !ausschluss?.has(t.symbol))
    .filter((t) => (seen.has(t.symbol) ? false : (seen.add(t.symbol), true)))
    .map((t) => ({ ...t, reg: region(t) }))
    .filter((t) => tf(t) > 0);
  const proReg = {};
  kand.forEach((t) => (proReg[t.reg] = proReg[t.reg] || []).push(t));
  Object.values(proReg).forEach((l) => l.sort((a, b) => (b.fazit.score * tf(b)) - (a.fazit.score * tf(a)) || b.fazit.score - a.fazit.score));
  // Anzahl je Region proportional zum Regionsgewicht (mindestens 1, wenn Gewicht ≥ 3 % und die Position
  // die Mindestgrösse erreicht)
  const regAnteil = (r) => (sleeve == null ? Infinity : (sleeve * regW[r]) / 100);
  const regs = N < 1 ? [] : Object.keys(regW).filter((r) => regW[r] >= 3 && proReg[r]?.length && regAnteil(r) >= MINP);
  const tot = regs.reduce((s, r) => s + regW[r], 0);
  const out = []; const ungedeckt = {};
  Object.keys(regW).forEach((r) => { if (!regs.includes(r)) ungedeckt[r] = regW[r]; });
  regs.forEach((r) => {
    const n = Math.max(1, Math.min(Math.round((N * regW[r]) / tot), Math.floor(regAnteil(r) / MINP + 1e-9)));
    const pick = proReg[r].slice(0, n);
    const sumF = pick.reduce((s, t) => s + tf(t), 0);
    pick.forEach((t) => out.push({ ...t, gewichtImSleeve: regW[r] * (tf(t) / sumF) }));
  });
  out.sort((a, b) => b.gewichtImSleeve - a.gewichtImSleeve || b.fazit.score - a.fazit.score);
  // gewichtImSleeve in % des Einzeltitel-Anteils; nicht gedeckte Regionen bleiben im ETF-Kern
  return { titel: out, ungedeckt, gedeckt: regs, N, NSoll, minPos: MINP, kriterien: okKat, zuKlein: sleeve != null && sleeve > 0 && !regs.length };
}
