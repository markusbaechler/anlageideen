// Zusammensetzung eines Anlagevorschlags: Länder, Branchen, Währungen.
// Rechnet nur mit veröffentlichten Daten: Einzeltitel (Sitzland, Sektor, Handelswährung laut Yahoo Finance)
// und ETF-Zusammensetzung (justETF, etf-details.json). Was nicht ausgewiesen ist, heisst «Übrige» bzw.
// «keine Daten» und wird nie geschätzt. Die Währungsverteilung ist eine klar markierte Näherung.

export const LAND_DE = {
  "United States": "USA", Switzerland: "Schweiz", Japan: "Japan", Germany: "Deutschland", France: "Frankreich", "United Kingdom": "Grossbritannien",
  Ireland: "Irland", Denmark: "Dänemark", Netherlands: "Niederlande", Belgium: "Belgien", Spain: "Spanien", Italy: "Italien", Sweden: "Schweden",
  Norway: "Norwegen", "South Korea": "Südkorea", China: "China", "Hong Kong": "Hongkong", Canada: "Kanada", Bermuda: "Bermuda", Israel: "Israel",
  Taiwan: "Taiwan", Austria: "Österreich", Finland: "Finnland", Jersey: "Jersey", Luxembourg: "Luxemburg", Australia: "Australien", Brazil: "Brasilien",
  Chile: "Chile", India: "Indien", Liechtenstein: "Liechtenstein", Malaysia: "Malaysia", Mexico: "Mexiko", Poland: "Polen", "Saudi Arabia": "Saudi-Arabien",
  Singapore: "Singapur", "South Africa": "Südafrika", Thailand: "Thailand", "United Arab Emirates": "Vereinigte Arabische Emirate",
};
export const landDe = (l) => LAND_DE[l] || l;
export const UEBRIGE = "Übrige";
export const KEINE_DATEN = "keine Daten";

// Hauptwährung je Land (Näherung für die Währungsverteilung)
const LAND_WAEHRUNG = {
  "United States": "USD", Switzerland: "CHF", Liechtenstein: "CHF", Japan: "JPY", "United Kingdom": "GBP", Canada: "CAD", Australia: "AUD",
  Denmark: "DKK", Sweden: "SEK", Norway: "NOK", "Hong Kong": "HKD", China: "CNY", Taiwan: "TWD", "South Korea": "KRW", India: "INR", Brazil: "BRL",
  Mexico: "MXN", Singapore: "SGD", "South Africa": "ZAR", Poland: "PLN", Malaysia: "MYR", Thailand: "THB", Chile: "CLP", "Saudi Arabia": "SAR",
  "United Arab Emirates": "AED", Israel: "ILS",
  Germany: "EUR", France: "EUR", Netherlands: "EUR", Ireland: "EUR", Italy: "EUR", Spain: "EUR", Belgium: "EUR", Finland: "EUR", Austria: "EUR", Luxembourg: "EUR", Portugal: "EUR",
};
export const WAEHRUNG_NAME = { CHF: "Schweizer Franken", USD: "US-Dollar", EUR: "Euro", JPY: "Yen", GBP: "Pfund", CAD: "Kanad. Dollar", AUD: "Austral. Dollar", DKK: "Dän. Krone", SEK: "Schwed. Krone", NOK: "Norweg. Krone", HKD: "HK-Dollar", CNY: "Renminbi", TWD: "Taiwan-Dollar", KRW: "Won", INR: "Rupie", BRL: "Real" };
const normWhg = (c) => (c === "GBp" || c === "GBX" ? "GBP" : c);

// Branchen vereinheitlicht (justETF/TRBC und Yahoo/Morningstar -> eine Liste). Näherung: die Anbieter gliedern leicht unterschiedlich.
const SEKTOR = {
  technology: "Technologie", "financial services": "Finanzen", finance: "Finanzen", healthcare: "Gesundheit", industrials: "Industrie", "business services": "Industrie",
  "consumer defensive": "Basiskonsum", "consumer non-cyclicals": "Basiskonsum", "consumer cyclical": "Zyklischer Konsum", "consumer cyclicals": "Zyklischer Konsum",
  "consumer services": "Zyklischer Konsum", energy: "Energie", "basic materials": "Grundstoffe", "non-energy materials": "Grundstoffe", utilities: "Versorger",
  "communication services": "Kommunikation", telecommunication: "Kommunikation", "real estate": "Immobilien", sovereign: "Staatsanleihen", "non-corporate": "Staatsnahe Anleihen",
  municipal: "Staatsnahe Anleihen", other: UEBRIGE,
};
export const sektorDe = (s) => (s ? SEKTOR[String(s).toLowerCase()] || s : null);

export const FARBEN = ["#3554F4", "#00C2A8", "#FF6B6B", "#FFB020", "#6B4DFF", "#7B9CFF", "#FF8C42", "#12A150", "#C0287A", "#4DB6E8"];
export const FARBE_REST = "#C5CADB";
const FIX = { USA: "#3554F4", Schweiz: "#E11D48", Japan: "#00C2A8", USD: "#3554F4", CHF: "#E11D48", JPY: "#00C2A8", EUR: "#7B9CFF", GBP: "#FF8C42" };

const add = (m, k, v) => { if (v > 0) m.set(k, (m.get(k) || 0) + v); };

// pos: [{ w (% des Portfolios), klasse: "aktien"|"obli"|"gold"|"liq", typ: "aktie"|"etf"|"konto", t?: Titel, e?: ETF, det?: etf-details-Eintrag }]
export function zusammensetzung(pos) {
  const laender = new Map(), branchen = new Map(), whg = new Map();
  let aktienW = 0, ohneDaten = 0, gesamt = 0, etfBranchenLuecke = 0;
  const staende = new Set();
  for (const p of pos) {
    if (!(p.w > 0)) continue;
    gesamt += p.w;
    const aktie = p.klasse === "aktien";
    if (aktie) aktienW += p.w;
    // --- Länder / Branchen (nur Aktienteil)
    if (p.typ === "aktie") {
      add(laender, landDe(p.t.land) || KEINE_DATEN, p.w);
      add(branchen, sektorDe(p.t.sektor) || KEINE_DATEN, p.w);
      add(whg, normWhg(p.t.kurs?.waehrung) || KEINE_DATEN, p.w);
    } else if (p.typ === "etf") {
      const d = p.det;
      if (aktie) {
        if (d?.laender?.length) {
          let s = 0;
          d.laender.forEach((x) => { const n = x.name === "Other" ? UEBRIGE : landDe(x.name); add(laender, n, (p.w * x.pct) / 100); s += x.pct; });
          if (s < 99.5) add(laender, UEBRIGE, (p.w * (100 - s)) / 100);
        } else { add(laender, KEINE_DATEN, p.w); ohneDaten += p.w; }
        if (d?.branchen?.length) {
          let s = 0;
          d.branchen.forEach((x) => { add(branchen, sektorDe(x.name) || x.name, (p.w * x.pct) / 100); s += x.pct; });
          if (s < 99.5) add(branchen, UEBRIGE, (p.w * (100 - s)) / 100);
        } else { add(branchen, KEINE_DATEN, p.w); etfBranchenLuecke += p.w; }
        if (d?.stand) staende.add(d.stand);
      }
      // --- Währungen
      if (p.e?.waehrungsgesichert) add(whg, "CHF", p.w);
      else if (aktie && d?.laender?.length) {
        let s = 0;
        d.laender.forEach((x) => { const c = LAND_WAEHRUNG[x.name]; add(whg, c || UEBRIGE, (p.w * x.pct) / 100); s += x.pct; });
        if (s < 99.5) add(whg, UEBRIGE, (p.w * (100 - s)) / 100);
      } else if (aktie) add(whg, KEINE_DATEN, p.w);
      else add(whg, normWhg(p.e?.fondswhg) || KEINE_DATEN, p.w); // Obligationen/Gold: Fondswährung
    } else { add(whg, "CHF", p.w); } // Konto
  }
  const liste = (m, norm, nameFn) => [...m.entries()].map(([n, w]) => ({ k: n, n: nameFn ? nameFn(n) : n, w: (w / norm) * 100, rest: n === UEBRIGE || n === KEINE_DATEN }));
  const sortiert = (l) => l.sort((a, b) => (a.rest - b.rest) || b.w - a.w);
  return {
    laender: sortiert(liste(laender, aktienW || 1)),
    branchen: sortiert(liste(branchen, aktienW || 1)),
    waehrung: sortiert(liste(whg, gesamt || 1, (c) => (WAEHRUNG_NAME[c] ? `${c} · ${WAEHRUNG_NAME[c]}` : c))),
    aktienW, gesamt, ohneDaten, staende: [...staende],
  };
}

// Auf n Zeilen kürzen: der Rest wird zu «Übrige» (zusammen mit vorhandenem «Übrige»).
export function kuerzen(liste, n = 8) {
  const feste = liste.filter((x) => !x.rest), rest = liste.filter((x) => x.rest);
  const top = feste.slice(0, n), tail = feste.slice(n);
  const u = rest.find((x) => x.k === UEBRIGE);
  const uw = tail.reduce((s, x) => s + x.w, 0) + (u ? u.w : 0);
  const out = [...top];
  if (uw > 0.04) out.push({ k: UEBRIGE, n: tail.length ? `Übrige (${tail.length + (u ? 1 : 0)} weitere)` : UEBRIGE, w: uw, rest: true });
  rest.filter((x) => x.k === KEINE_DATEN).forEach((x) => out.push(x));
  return out;
}

export function faerben(liste) {
  let i = 0;
  return liste.map((x) => ({ ...x, c: x.rest ? (x.k === KEINE_DATEN ? "#E3E6F0" : FARBE_REST) : FIX[x.k] || FIX[x.n.split(" · ")[0]] || FARBEN[2 + (i++ % (FARBEN.length - 2))] }));
}
