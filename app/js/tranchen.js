// Mindesttranchengrösse: Positionen unter dem Minimum (in CHF) entfallen, ihr Gewicht wird proportional
// auf die übrigen Positionen derselben Anlageklasse verteilt (damit die Aufteilung Aktien/Obligationen/Gold gleich bleibt).
// Reine Funktionen, ohne DOM: in Node testbar.

export const MIN_TRANCHE_STD = 5000; // CHF, Standard
export const MIN_TRANCHE_MAX = 1000000;

export function clampTranche(v) {
  const txt = String(v ?? "").replace(/[^\d.]/g, "");
  if (!txt) return MIN_TRANCHE_STD;
  const n = Math.round(Number(txt));
  if (!Number.isFinite(n) || n < 0) return MIN_TRANCHE_STD;
  return Math.min(MIN_TRANCHE_MAX, n);
}

// pos: [{ w (% des Gesamtportfolios), klasse, typ: "aktie"|"etf"|"konto", ... }]
// Rückgabe: { pos, entfernt: [...], minPct }
export function mindesttrancheAnwenden(pos, betrag, minChf) {
  if (!(betrag > 0) || !(minChf > 0)) return { pos, entfernt: [], minPct: null };
  const minPct = (minChf / betrag) * 100;
  const fix = pos.filter((p) => p.typ === "konto"); // Liquidität/Konto ist keine Tranche
  const inv = pos.filter((p) => p.typ !== "konto");
  const entfernt = [];
  const behalten = [];
  // Gruppen: Anlageklasse, beim Aktienteil zusätzlich ETF-Kern, Einzeltitel und Megathemen-Satellit getrennt,
  // damit die Gewichtung der Megathemen durch das Entfernen kleiner Positionen nicht verschoben wird.
  const gruppe = (p) => p.klasse + (p.klasse === "aktien" ? (p.satellit || p.themen?.length ? "|sat" : p.typ === "aktie" ? "|titel" : "|kern") : "");
  const klassen = [...new Set(inv.map(gruppe))];
  klassen.forEach((k) => {
    const liste = inv.filter((p) => gruppe(p) === k).sort((a, b) => b.w - a.w);
    const sumK = liste.reduce((s, p) => s + p.w, 0);
    let ok = liste.filter((p) => p.w >= minPct - 1e-9);
    if (!ok.length && liste.length) ok = [liste[0]]; // grösste Position der Klasse bleibt (sonst verschwände die Anlageklasse)
    const weg = liste.filter((p) => !ok.includes(p));
    entfernt.push(...weg);
    const sumOk = ok.reduce((s, p) => s + p.w, 0) || 1;
    ok.forEach((p) => behalten.push({ ...p, w: (p.w / sumOk) * sumK }));
  });
  const reihenfolge = new Map(pos.map((p, i) => [p, i]));
  const out = [...behalten, ...fix].sort((a, b) => (reihenfolge.get(pos.find((q) => q === a)) ?? 0) - (reihenfolge.get(pos.find((q) => q === b)) ?? 0));
  return { pos: out, entfernt, minPct };
}

// Hinweis, wenn der Betrag für die gewünschte Streuung mit Einzeltiteln zu klein ist.
// sollTitel: Anzahl Einzeltitel, die das Profil vorsieht; istTitel: Anzahl nach Mindesttranche
export function tranchenHinweis({ betrag, minChf, sollTitel, istTitel, sleevePct }) {
  if (!(betrag > 0) || !(minChf > 0)) return null;
  const maxTitel = Math.floor((betrag * (sleevePct || 0)) / 100 / minChf + 1e-9);
  if (istTitel >= Math.min(sollTitel, 5) && maxTitel >= Math.min(sollTitel, 5)) return null;
  const noetig = Math.ceil((minChf * Math.min(sollTitel, 8)) / Math.max(1, (sleevePct || 0)) * 100);
  return { maxTitel, noetig };
}
