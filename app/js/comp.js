// Gemeinsame Bausteine der Oberfläche (ohne Router).
import { esc, num, datum, icon, reduced } from "./ui.js";
import { store } from "./data.js";
import { aufteilungNormal } from "./modell.js";

export const main = () => document.getElementById("main");
export function set(html, titel) {
  const m = main();
  m.innerHTML = '<div class="view">' + html + "</div>";
  document.title = (titel ? titel + " · " : "") + "Anlageideen · mb";
}

export const DISCLAIMER = '<aside class="disclaimer" role="note"><strong>Information, keine Anlageberatung.</strong> Modellrechnungen und Daten aus öffentlichen Quellen mit Datum (u. a. Yahoo Finance, iShares/BlackRock, SIX, Google News). Kein Angebot und keine Empfehlung zum Kauf oder Verkauf von Finanzinstrumenten; deine persönliche Situation ist nicht vollständig berücksichtigt. Kurse können verzögert sein. Vergangene Entwicklungen und historische Trefferquoten sind kein verlässlicher Hinweis auf künftige Ergebnisse. <a href="#/methodik">Methodik</a> · <a href="#/datenschutz">Datenschutz</a> · <a href="#/impressum">Impressum</a></aside>';
export const RISIKO_WETTEN = '<p class="notice warn" role="note"><b>Risikohinweis zu den Wetten:</b> Saisonale und kurzfristige Wetten sind spekulativ. Einzelne Titel können in kurzer Zeit stark fallen, ein Totalverlust ist möglich. Historische Muster können ausbleiben, Signale können falsch sein. Setze nur Geld ein, dessen Verlust du verkraften kannst. «Meiden» heisst: den Titel in dieser Zeit nicht kaufen oder nicht aufstocken – es gibt keine Short-Positionen, CFDs oder inversen ETFs. Stopp-Loss-Kurse sind Modellwerte und werden nicht automatisch ausgeführt; Kurslücken können zu tieferen Verkaufskursen führen. Courtagen, Spreads, Stempel und Steuern sind nicht eingerechnet.</p>';
export const RISIKO_D = '<p class="notice warn" role="note"><b>Risikohinweis zu den Megathemen:</b> Themen-ETFs und Themenaktien sind konzentriert (wenige Branchen, oft nur einige Dutzend Titel) und schwanken deutlich stärker als breite ETFs. Verluste von 50 % und mehr sind möglich, auch über mehrere Jahre. Beliebte Themen sind oft hoch bewertet und können aus der Mode fallen; kleine Fonds können geschlossen werden. Fremdwährungen bringen Währungsrisiken gegenüber dem CHF. Die Listen ordnen Titel einem Thema zu und sind keine Empfehlung einzelner Titel. Prüfe Handelslinie, Kosten und Eignung vor jedem Kauf.</p>';
export const RISIKO_A = '<p class="notice" role="note"><b>Risikohinweis:</b> Das Modellportfolio ist eine schematische Aufteilung nach deinem Profil, keine persönliche Empfehlung. Aktien schwanken stark, Verluste von 30 % und mehr sind möglich. Einzeltitel tragen zusätzliche Firmenrisiken. Fremdwährungen bringen Währungsrisiken gegenüber dem CHF. Prüfe Handelslinie, Kosten und Eignung vor jedem Kauf.</p>';

// Ausklappbarer Teil («Mehr erfahren») und Risikohinweis: immer im Dokument, standardmässig zu
export const mehr = (titel, inhalt, offen = false) => '<details class="card mehr"' + (offen ? " open" : "") + "><summary>" + titel + "</summary>" + inhalt + "</details>";
export const risiko = (html, kurz) => '<details class="risk"><summary><span><b>Risikohinweis:</b> ' + kurz + "</span></summary>" + html + "</details>";
export const CUR = { GBp: "GBp (Pence)", ZAc: "ZAc (Cent)", ILA: "ILA (Agorot)", KWF: "KWF (Fils)" };
export const curName = (c) => CUR[c] || c || "";
export function kurs(v, cur) {
  if (v === null || v === undefined) return '<span class="nodata">keine Daten</span>';
  const nd = v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 2 : 4;
  return num(v, nd) + ' <small>' + esc(curName(cur)) + "</small>";
}
export const pct = (v, nd = 1) => (v === null || v === undefined ? '<span class="nodata">keine Daten</span>' : (v > 0 ? "+" : "") + num(v, nd) + " %");
export const chf = (v) => "CHF " + num(Math.round(v || 0), 0);

export function aufteilungLaden() { return aufteilungNormal(store.get("aufteilung")); }
export function aufteilungSpeichern(a) { store.set("aufteilung", aufteilungNormal(a)); }

export const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const MON_K = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
export function periodeText(w) {
  if (w.bereich === "B") { const [y, m] = w.periode.split("-"); return MONATE[+m - 1] + " " + y; }
  const [y, k] = w.periode.split("-W"); return "Woche " + (+k) + " / " + y;
}
export const SIGNAL = { "Monatsmuster": "Monatsmuster", "Rotation": "Rotation", "Kalendereffekt": "Kalendereffekt", "Zahlen": "Quartalszahlen", "Dividende": "Dividende",
  insider: "Insider-Käufe", analysten: "Analysten", ueberverkauft: "Überverkauft", zahlen: "Quartalszahlen" };

// Ring für eine Trefferquote (0–100). Text daneben erklärt die Basis.
export function ring(wert, gross = false) {
  const r = gross ? 34 : 22, s = gross ? 84 : 56, c = 2 * Math.PI * r;
  if (wert === null || wert === undefined) return '<span class="ring nodata" style="--s:' + s + 'px">–</span>';
  const len = (wert / 100) * c;
  const col = wert >= 65 ? "var(--pos)" : wert >= 50 ? "var(--p)" : "var(--warn)";
  return '<span class="ring" style="--s:' + s + 'px"><svg viewBox="0 0 ' + s + " " + s + '" aria-hidden="true"><circle cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" class="rt"/><circle cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" class="rv" stroke="' + col + '" stroke-dasharray="' + len.toFixed(1) + " " + (c - len).toFixed(1) + '" transform="rotate(-90 ' + s / 2 + " " + s / 2 + ')"/></svg><b>' + wert + "<small>%</small></b></span>";
}

export function richtungPill(r) {
  return r === "kaufen" ? '<span class="pill pos">' + icon("pfeilHoch") + "Kaufen</span>" : '<span class="pill neg">' + icon("hand") + "Meiden</span>";
}

// Kurs-Chart mit Bezugslinien (Einstieg, Ziel, Stopp)
export function kursChart(box, pts, cur, refs = []) {
  if (!pts || pts.length < 2) { box.innerHTML = '<p class="nodata">keine Kursdaten</p>'; return; }
  const W = 640, H = 280, pl = 8, pr = 58, pt = 18, pb = 24;
  const ys = pts.map((p) => p[1]).concat(refs.map((r) => r.v).filter((v) => v != null));
  let mn = Math.min(...ys), mx = Math.max(...ys);
  const pad = (mx - mn) * 0.08 || mx * 0.05; mn -= pad; mx += pad;
  const x = (i) => pl + (i / (pts.length - 1)) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb);
  const d = pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p[1]).toFixed(1)).join("");
  const up = pts[pts.length - 1][1] >= pts[0][1];
  const col = up ? "#0A6A3A" : "#C02636";
  const nd = mx >= 100 ? 0 : 2;
  const grid = [0, 0.5, 1].map((f) => { const v = mn + f * (mx - mn); return '<line class="gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="ax" x="' + (W - pr + 6) + '" y="' + (y(v) + 4) + '">' + num(v, nd) + "</text>"; }).join("");
  const lbls = [0, pts.length - 1].map((i, k) => '<text class="ax" x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="' + (k ? "end" : "start") + '">' + datum(pts[i][0]) + "</text>").join("");
  const rl = refs.filter((r) => r.v != null).map((r) => '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(r.v) + '" y2="' + y(r.v) + '" stroke="' + r.c + '" stroke-width="1.5" stroke-dasharray="6 5"/><text class="ax ref" x="' + (W - pr + 6) + '" y="' + (y(r.v) + 4) + '" fill="' + r.c + '">' + esc(r.l) + "</text>").join("");
  const lab = "Kursverlauf " + datum(pts[0][0]) + " bis " + datum(pts[pts.length - 1][0]) + ": von " + num(pts[0][1], 2) + " auf " + num(pts[pts.length - 1][1], 2) + " " + curName(cur) + (refs.length ? ". Linien: " + refs.filter((r) => r.v != null).map((r) => r.l + " " + num(r.v, 2)).join(", ") : "");
  box.innerHTML = '<div class="tip" aria-hidden="true"></div><svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(lab) + '">' + grid + lbls + rl +
    '<path class="line draw" d="' + d + '" style="stroke:' + col + '"/><circle class="dot" r="5" fill="' + col + '" stroke="#fff" stroke-width="2" opacity="0"/></svg>';
  const svg = box.querySelector("svg"), tip = box.querySelector(".tip"), dot = svg.querySelector(".dot"), line = svg.querySelector(".line");
  try { line.style.setProperty("--len", Math.ceil(line.getTotalLength())); } catch {}
  const show = (ev) => {
    const r = svg.getBoundingClientRect();
    const cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width * W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((cx - pl) / (W - pl - pr)) * (pts.length - 1))));
    dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(pts[i][1])); dot.setAttribute("opacity", "1");
    tip.innerHTML = "<b>" + num(pts[i][1], 2) + " " + esc(curName(cur)) + "</b> · " + datum(pts[i][0]);
  };
  svg.addEventListener("pointermove", show); svg.addEventListener("pointerdown", show);
  svg.addEventListener("pointerleave", () => { dot.setAttribute("opacity", "0"); tip.innerHTML = ""; });
}

// Saisonmuster: 12 Monate, Balken = mittlere Monatsrendite, Zahl = Anteil Jahre im Plus. m: [[n, auf, mittel, median] | null]
export function saisonBalken(s, markMonat = null) {
  if (!s || !s.m) return '<p class="nodata">keine Saisondaten (zu kurze Kurshistorie)</p>';
  const max = Math.max(1, ...s.m.filter(Boolean).map((v) => Math.abs(v[2])));
  const cols = s.m.map((v, i) => {
    if (!v) return '<li class="sb leer"><span class="sv">–</span><span class="sbar"></span><span class="sm">' + MON_K[i] + "</span></li>";
    const h = Math.max(3, (Math.abs(v[2]) / max) * 48);
    const quote = Math.round((v[1] / v[0]) * 100);
    return '<li class="sb' + (markMonat === i + 1 ? " mark" : "") + '"><span class="sv">' + quote + '%</span><span class="sbar"><i class="' + (v[2] >= 0 ? "pos" : "neg") + '" style="height:' + h.toFixed(0) + "px;" + (v[2] >= 0 ? "bottom:50%" : "top:50%") + '"></i></span><span class="sm">' + MON_K[i] + "</span></li>";
  }).join("");
  const rows = s.m.map((v, i) => "<tr><th scope=\"row\">" + MONATE[i] + "</th><td>" + (v ? v[1] + " von " + v[0] : "–") + "</td><td>" + (v ? pct(v[2]) : "–") + "</td><td>" + (v ? pct(v[3]) : "–") + "</td></tr>").join("");
  return '<ul class="saison" aria-hidden="true">' + cols + '</ul><p class="src">Zahl oben: Anteil der Jahre mit Kursplus im Monat. Balken: mittlere Monatsrendite. Zeitraum ' + esc(s.von.slice(0, 4)) + "–" + esc(s.bis.slice(0, 4)) + ', Yahoo Finance (inkl. Dividenden).</p><details class="tbl"><summary>Als Tabelle</summary><div class="tscroll"><table><thead><tr><th scope="col">Monat</th><th scope="col">Jahre im Plus</th><th scope="col">Mittel</th><th scope="col">Median</th></tr></thead><tbody>' + rows + "</tbody></table></div></details>";
}

export function animieren(root = main()) {
  if (reduced()) return;
  root.querySelectorAll(".ring .rv").forEach((c) => { const da = c.getAttribute("stroke-dasharray"); c.setAttribute("stroke-dasharray", "0 999"); requestAnimationFrame(() => requestAnimationFrame(() => c.setAttribute("stroke-dasharray", da))); });
}
