import { CONFIG } from "./config.js";
import { auth } from "./auth.js";
import { data, store } from "./data.js";
import { esc, fmt, fpct, cls, chf, datum, preis, icon, reveal, countUp, lineChart, donut, balken, num, reduced, toast, gauge, ring, konfetti, sheet, sheetSchliessen } from "./ui.js";
import { profilLaden, profilSpeichern, profilLoeschen } from "./profilstore.js";
import { zusammensetzung, kuerzen, faerben } from "./portfolio.js";
import { musterBerechnen, musterOptionen, regionenModus } from "./muster.js";
import { clampTranche, tranchenHinweis, MIN_TRANCHE_STD } from "./tranchen.js";
import { pfViews } from "./pfviews.js";
import { FRAGEN, profil, regionsGewichte, anlageklassen, etfFuer, einzeltitelAuswahl, region, REG_NAME, REG_HINT, REG_FARBE, REG_KEYS, MIN_POSITION } from "./genius.js";
import { wahlLaden, wahlSpeichern, themenVerteilung, clampGewicht, clampAnteil, GEWICHT_MIN, GEWICHT_MAX, GEWICHT_STEP, ANTEIL_MIN, ANTEIL_MAX, ANTEIL_STEP } from "./themenmix.js";
import { sichtLaden, sichtSpeichern, sichtZuruecksetzen, standardSicht, istStandard, faktorText, clampFaktor, FAKTOR_MIN, FAKTOR_MAX, FAKTOR_STEP } from "./sicht.js";
import { tagBuchen, themaBuchen, titelBuchen, quizBuchen, sichtBuchen, stand, titelGesehen, fortschrittLoeschen, spielAn, spielSetzen } from "./progress.js";
import { KAT, KAT_TXT, SIG_CLS, LOOSER_GRUPPE, looserGruppe, REINHEIT, signalText, potenzialLive, potenzialKurz, fundWert, MIN_ANALYSTEN } from "./analyse.js";
import { exportDatei, importDatei } from "./sicherung.js";

const main = document.getElementById("main");
const LAND = { "United States": "USA", Switzerland: "Schweiz", Japan: "Japan", Germany: "Deutschland", France: "Frankreich", "United Kingdom": "Grossbritannien", Ireland: "Irland", Denmark: "Dänemark", Netherlands: "Niederlande", Belgium: "Belgien", Spain: "Spanien", Italy: "Italien", Sweden: "Schweden", Norway: "Norwegen", "South Korea": "Südkorea", China: "China", "Hong Kong": "Hongkong", Canada: "Kanada", Bermuda: "Bermuda", Israel: "Israel", Taiwan: "Taiwan", Austria: "Österreich", Finland: "Finnland", Jersey: "Jersey", Luxembourg: "Luxemburg" };
const land = (l) => LAND[l] || l;
const KONSENS = { strong_buy: "Stark kaufen", buy: "Kaufen", hold: "Halten", underperform: "Untergewichten", sell: "Verkaufen", strong_sell: "Stark verkaufen" };
const sortThemen = (list) => [...list].sort((a, b) => (a.reihe ?? 999) - (b.reihe ?? 999) || a.name.localeCompare(b.name, "de-CH"));
const toastBadges = (list) => { if (spielAn()) (list || []).forEach((b, i) => setTimeout(() => toast("Abzeichen: " + b.name), 500 + i * 800)); };
function htmlFortschritt(idx) {
  if (!spielAn()) return "";
  const fertigIds = (idx.themen || []).filter((x) => x.status === "vollstaendig").map((x) => x.id);
  const st = stand(fertigIds);
  const lv = st.level;
  const ziel = lv.next ? lv.next.min : lv.min || 1;
  const basis = lv.min;
  const pct = lv.next ? Math.max(4, Math.round(((st.punkte - basis) / (ziel - basis)) * 100)) : 100;
  const badges = st.badges.map((b) => `<span class="badge" title="${esc(b.text)}"><span class="dot" aria-hidden="true">✓</span>${esc(b.name)}</span>`).join("");
  const offen = st.offen.slice(0, 2).map((b) => `<span class="badge off" title="${esc(b.text)}"><span class="dot" aria-hidden="true">○</span>${esc(b.name)}</span>`).join("");
  return `<section class="card white xp reveal" aria-labelledby="h-xp">
    ${ring(st.themenZahl, (idx.themen || []).length || 18, { size: 86, label: `${st.themenZahl} von ${(idx.themen || []).length} Themen erkundet` })}
    <div class="xp-copy">
      <h2 id="h-xp">Stufe «${esc(lv.name)}»</h2>
      <p>${esc(lv.text)} <b data-count="${st.punkte}">${st.punkte}</b> Punkte${lv.next ? ` · noch ${lv.next.min - st.punkte} bis «${esc(lv.next.name)}»` : " · höchste Stufe erreicht"}.</p>
      <div class="xp-bar" style="--w:${pct}%" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <div class="xp-meta">
        ${st.serie >= 2 ? `<span class="serie">Serie · ${st.serie} Tage</span>` : `<span class="pill">Schau morgen wieder vorbei – so startet deine Serie</span>`}
        <span class="pill">${st.themenZahl} Themen erkundet</span>
        <span class="pill">${st.titelZahl} Titel gelesen</span>
      </div>
      <div class="badges">${badges || `<span class="badge off"><span class="dot">○</span>Noch keine Abzeichen – starte mit dem Profil oder einem Thema</span>`}${offen}</div>
    </div>
  </section>`;
}

const DISCLAIMER = `<div class="disclaimer wrap" role="note"><strong>Keine Anlageberatung.</strong> Diese App zeigt Modellrechnungen und Daten aus öffentlichen Quellen (u. a. Yahoo Finance, Google News, X) mit Datum. Sie ist kein Angebot und keine Empfehlung zum Kauf oder Verkauf von Finanzinstrumenten, berücksichtigt deine persönliche finanzielle Situation nicht vollständig und ersetzt keine persönliche Beratung. Kurse können verzögert sein. Vergangene Entwicklungen sind kein verlässlicher Hinweis auf künftige Ergebnisse. <a href="#/info">Methodik</a> · <a href="#/datenschutz">Datenschutz</a> · <a href="#/impressum">Impressum</a></div>`;
// Risikohinweis direkt beim Modellportfolio und beim Vergleich
const RISIKO = `<div class="notice risk" role="note"><b>Risikohinweis:</b> Das Modellportfolio ist eine schematische Modellrechnung aus wenigen Profilfragen und öffentlichen Daten – keine persönliche Anlageberatung und keine Aufforderung zum Kauf oder Verkauf. Aktien, Themen- und Einzeltitel können stark schwanken; ein Totalverlust einzelner Titel ist möglich. Fremdwährungen bringen ein Währungsrisiko. Prüfe vor jeder Anlage Kosten, Produktunterlagen (Basisinformationsblatt) und ob sie zu deiner gesamten finanziellen Lage passt.</div>`;

// ------------------------------------------------------------ Router
const routes = [
  [/^#?\/?$/, viewStart, "start"],
  [/^#\/genius\/?$/, async () => umleiten(profilLaden() ? "#/" : "#/profil/quiz"), "start"],
  [/^#\/genius\/ergebnis$/, async () => umleiten("#/"), "start"],
  [/^#\/profil\/?$/, viewProfil, "start"],
  [/^#\/profil\/quiz$/, viewQuiz, "start", "voll"],
  [/^#\/anlage\/?$/, async () => umleiten("#/"), "start"],
  [/^#\/anlage\/aktie\/([\w-]+)\/(.+)$/, (tid, sym) => viewTitel(tid, sym, "anlage"), "start", "voll"],
  [/^#\/anlage\/etf\/([\w.-]+)$/, (t) => viewEtf(t, "anlage"), "start", "voll"],
  [/^#\/portfolio\/?$/, () => pf.viewPortfolio(), "portfolio"],
  [/^#\/portfolio\/vergleich$/, () => pf.viewVergleich(), "portfolio"],
  [/^#\/portfolio\/aktie\/([\w-]+)\/(.+)$/, (tid, sym) => viewTitel(tid, sym, "portfolio"), "portfolio", "voll"],
  [/^#\/portfolio\/etf\/([\w.-]+)$/, (t) => viewEtf(t, "portfolio"), "portfolio", "voll"],
  [/^#\/portfolio\/extra\/(.+)$/, (sym) => pf.viewExtra(sym), "portfolio", "voll"],
  [/^#\/themen$/, viewThemen, "themen"],
  [/^#\/thema\/([\w-]+)(?:\/(\w+))?$/, viewThema, "themen"],
  [/^#\/titel\/([\w-]+)\/(.+)$/, viewTitel, "themen", "voll"],
  [/^#\/mehr$/, viewMehr, "mehr"],
  [/^#\/info$/, viewInfo, "mehr"],
  [/^#\/datenschutz$/, viewDatenschutz, "mehr"],
  [/^#\/impressum$/, viewImpressum, "mehr"],
];
// Zurück-Navigation: Scroll-Position je Seite merken und beim Zurückkehren wiederherstellen
const verlauf = [];
const scrollPos = new Map();
const fehlerSeite = (titel, text, retry = true) => `<div class="wrap sec err-page"><h1>${esc(titel)}</h1><p>${text}</p><div class="err-actions">${retry ? `<button class="btn" type="button" data-retry>Erneut versuchen</button>` : ""}<a class="btn ghost" href="#/">Zur Startseite</a></div></div>`;
let letzteSeite = null;
let scrollZiel = null; // Ansicht kann eine Scroll-Position vorgeben (z. B. Kategorie-Wechsel im Thema)
async function route(ev) {
  const h = location.hash || "#/";
  if (letzteSeite) scrollPos.set(letzteSeite, window.scrollY);
  // Zurück (Browser oder Zurück-Link auf die vorherige Seite)? Dann gemerkte Position wiederherstellen
  const zurueck = verlauf.length >= 2 && verlauf[verlauf.length - 2] === h;
  if (zurueck) verlauf.pop(); else if (verlauf[verlauf.length - 1] !== h) verlauf.push(h);
  if (verlauf.length > 50) verlauf.shift();
  letzteSeite = h;
  sheetSchliessen(true);
  for (const [re, fn, nav, art] of routes) {
    const m = h.match(re);
    if (m) {
      document.documentElement.classList.toggle("vollbild", art === "voll");
      document.querySelectorAll("[data-nav]").forEach((a) => { if (a.dataset.nav === nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
      main.innerHTML = `<div class="wrap"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>`;
      try { tagBuchen(); await fn(...m.slice(1).map((x) => x && decodeURIComponent(x))); }
      catch (e) {
        console.error(e);
        const offline = navigator.onLine === false;
        const nichtGefunden = /nicht gefunden|^404/.test(e.message || "");
        main.innerHTML = offline
          ? fehlerSeite("Keine Verbindung", "Du bist offline. Die Daten werden geladen, sobald die Verbindung wieder steht. Gespeicherte Profile und Portfolios bleiben auf diesem Gerät erhalten.")
          : nichtGefunden
            ? fehlerSeite("Nicht gefunden", "Dieser Titel oder ETF ist in den aktuellen Daten nicht (mehr) enthalten – die Auswahl ändert sich mit der wöchentlichen Analyse. Über «Themen» oder die Suche (Lupe oben) findest du die aktuelle Liste.", false)
            : fehlerSeite("Daten nicht verfügbar", `Die Daten konnten nicht geladen werden. Bitte später nochmals versuchen. <small class="src">(Technisch: ${esc(e.message)})</small>`);
        main.querySelector("[data-retry]")?.addEventListener("click", () => route());
        document.title = "Fehler – " + CONFIG.appName + " · mb";
      }
      const y0 = scrollZiel !== null ? scrollZiel : zurueck ? scrollPos.get(h) : null;
      scrollZiel = null;
      window.scrollTo({ top: y0 ? +y0 : 0, behavior: "instant" });
      main.focus({ preventScroll: true });
      reveal(main); countUp(main);
      return;
    }
  }
  document.documentElement.classList.remove("vollbild");
  main.innerHTML = fehlerSeite("Seite nicht gefunden", "Diese Adresse gibt es in der App nicht. Vielleicht ist der Link veraltet.", false);
  document.title = "Nicht gefunden – " + CONFIG.appName + " · mb";
  main.focus({ preventScroll: true });
}
const sicherUrl = (u) => typeof u === "string" && /^https?:\/\//i.test(u);
const veraltetTage = (iso) => (iso ? Math.floor((Date.now() - new Date(iso + "T12:00:00").getTime()) / 864e5) : 999);
const set = (html, title) => { main.innerHTML = `<div class="view">${html}</div>`; document.title = (title ? title + " – " : "") + CONFIG.appName + " · mb"; };

// ------------------------------------------------------------ Start: mit Profil das Modellportfolio, sonst ein kurzer Einstieg
async function viewStart() {
  if (profilLaden()) return viewModell();
  const idx = await data.index();
  set(`<div class="wrap eng">
  <section class="welcome reveal" aria-labelledby="h1">
    <p class="eyebrow">Anlageideen · mb</p>
    <h1 id="h1">In einer Minute zu deinem Modellportfolio.</h1>
    <p class="m-lead">Fünf kurze Fragen – danach siehst du sofort, wie ein breit gestreutes Portfolio für dich aussehen kann. Mit ETFs oder Einzeltiteln, mit Quellen und Datum.</p>
    <a class="btn block big" href="#/profil/quiz">Los geht's ${icon("pfeil")}</a>
    <ol class="steps">
      <li><b>Profil</b><span>5 Fragen zu Ziel, Horizont und Risiko</span></li>
      <li><b>Modellportfolio</b><span>Aufteilung, Positionen und Grafiken</span></li>
      <li><b>Vergleich</b><span>Dein Portfolio gegen das Modell, mit Note</span></li>
    </ol>
    <p class="src" style="text-align:center">Gespeichert nur auf diesem Gerät. Information, keine Anlageberatung.</p>
  </section>
  <a class="next-link reveal" href="#/themen"><span><b>Lieber zuerst stöbern?</b><small>${idx.themen.length} Megathemen mit Bewertung und Titeln</small></span>${icon("chevron")}</a>
  </div>${DISCLAIMER}`);
}
// Fortschritt dezent (nur wenn Spielelemente an sind): eine Zeile statt einer Karte
function htmlFortschrittKurz(idx) {
  if (!spielAn()) return "";
  const fertigIds = (idx.themen || []).filter((x) => x.status === "vollstaendig").map((x) => x.id);
  const st = stand(fertigIds);
  return `<a class="xp-line" href="#/mehr#fortschritt">${ring(st.themenZahl, (idx.themen || []).length || 18, { size: 34, label: `${st.themenZahl} von ${(idx.themen || []).length} Themen erkundet` })}<span>Stufe «${esc(st.level.name)}» · <b>${st.punkte}</b> Punkte · ${st.badges.length} Abzeichen</span>${icon("chevron")}</a>`;
}

function meter(v, max = 5) {
  if (v === null || v === undefined) return `<span class="nodata">keine Daten</span>`;
  const on = Math.round(v);
  return `<span class="meter" role="img" aria-label="Attraktivität ${num(v, 1)} von ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < on ? "on" : ""}"></i>`).join("")}<b style="margin-left:6px;font-size:13px">${num(v, 1)}</b></span>`;
}
// Klare Bewertung: Attraktivität 1–5 (Modellzahl) als Wort und Zahl
const attrWort = (v) => (v == null ? "–" : v >= 4 ? "Attraktiv" : v >= 3.5 ? "Eher attraktiv" : v >= 2.5 ? "Ausgewogen" : "Zurückhaltend");
const attrTon = (v) => (v == null ? "" : v >= 4 ? "pos" : v >= 3.5 ? "info" : v >= 2.5 ? "" : "warn");
function themeCard(t) {
  const e = t.einschaetzung;
  const soon = t.status !== "vollstaendig";
  const gesehen = titelGesehen(t.id).length;
  const inner = `<span class="tico" style="--tc:${t.farbe}" aria-hidden="true">${icon(t.icon)}</span>
    <span class="tc-m"><b class="tc-n">${esc(t.name)}</b><span class="tc-k">${esc(t.kurz)}</span>
      <span class="tc-s">${soon ? "Folgt bald" : `${t.anzahl ?? "–"} Titel${e ? ` · Momentum ${esc(e.momentum || "–")} · Bewertung ${esc(e.bewertungsniveau || "–")}` : ""}${gesehen && spielAn() ? ` · ${gesehen} angesehen` : ""}`}</span></span>
    ${e ? `<span class="tc-r ${attrTon(e.attraktivitaet)}" aria-label="Attraktivität ${num(e.attraktivitaet, 1)} von 5, ${attrWort(e.attraktivitaet)}"><b>${num(e.attraktivitaet, 1)}</b><small>${attrWort(e.attraktivitaet)}</small></span>` : ""}`;
  return soon
    ? `<div class="theme-card soon reveal" aria-label="${esc(t.name)}, folgt bald">${inner}</div>`
    : `<a class="theme-card reveal" href="#/thema/${t.id}">${inner}</a>`;
}

// ------------------------------------------------------------ Themen
async function viewThemen() {
  const idx = await data.index();
  const themen = sortThemen(idx.themen);
  let f = sessionStorage.getItem("themenFilter") || "alle";
  const filt = { alle: () => true, attraktiv: (x) => (x.einschaetzung?.attraktivitaet ?? 0) >= 4, folgt: (x) => x.status !== "vollstaendig" };
  const n = (k) => themen.filter(filt[k]).length;
  if (!filt[f] || (f === "folgt" && !n("folgt"))) f = "alle";
  set(`<div class="wrap eng">
    <section class="sec" style="padding-top:18px">
      <h1>Megathemen</h1>
      <p class="m-lead">${themen.length} Themen, sortiert nach Reihenfolge. Rechts die Attraktivität von 1 bis 5 (Modellzahl aus Wachstum, Analysten, Bewertung und Momentum).</p>
      ${htmlFortschrittKurz(idx)}
      <div class="chips" role="group" aria-label="Filter" style="margin-top:12px">
        ${[["alle", "Alle"], ["attraktiv", "Attraktiv (ab 4)"], ["folgt", "Folgt bald"]].filter(([k]) => k !== "folgt" || n("folgt") > 0).map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${f === k}">${l}<span class="n">${n(k)}</span></button>`).join("")}
      </div>
      <div class="tc-list" id="tgrid">${themen.filter(filt[f]).map(themeCard).join("")}</div>
    </section></div>${DISCLAIMER}`, "Megathemen");
  main.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { sessionStorage.setItem("themenFilter", b.dataset.f); viewThemen().then(() => { reveal(main); countUp(main); main.querySelector(`[data-f="${b.dataset.f}"]`)?.focus(); }); }));
}

function trow(t, k, tid) {
  const live = k?.werte?.[t.symbol];
  const pl = potenzialLive(t.analysten, t.kurs, live);
  const sig = signalText(t.fazit.signal);
  const gesehen = spielAn() && titelGesehen(tid).includes(t.symbol);
  return `<a class="trow reveal" href="#/titel/${tid}/${encodeURIComponent(t.symbol)}">
    <span class="tr-m"><span class="nm">${gesehen ? `<i class="seen" title="Bereits angesehen"></i>` : ""}${esc(t.anzeigename || t.kurzname)}</span>
      <span class="sub">${esc(t.symbol)}${t.land ? " · " + esc(land(t.land)) : ""}${t.reinheit && t.reinheit !== "rein" ? " · " + esc(REINHEIT[t.reinheit].name) : ""}</span></span>
    <span class="pill ${SIG_CLS[sig] || ""}">${esc(sig)}</span>
    <span class="tr-p" title="${pl.wert === null ? esc(pl.grund || "kein Analysten-Potenzial") : "Analysten-Potenzial zum Kursziel-Mittel"}"><b class="${pl.wert === null ? "" : cls(pl.wert)}">${pl.wert === null ? "–" : fpct(pl.wert, 0)}</b><small>Potenzial</small></span>
  </a>`;
}

async function viewThema(id, kat = "leader") {
  const [idx, th, k] = await Promise.all([data.index(), data.thema(id), data.kurse()]);
  const fertigIds = idx.themen.filter((x) => x.status === "vollstaendig").map((x) => x.id);
  toastBadges(themaBuchen(id, fertigIds));
  const meta = idx.themen.find((x) => x.id === id) || {};
  const e = th.einschaetzung, km = e.kennzahlen;
  const liste = th.titel.filter((t) => t.kategorie === kat);
  let listHtml;
  if (kat === "loosers") {
    const g = (x) => liste.filter((t) => looserGruppe(t.looserGruppe) === x);
    listHtml = ["schwach", "erholung"].map((x) => `
      <div class="group-h ${x === "schwach" ? "meiden" : "erholung"}" role="heading" aria-level="3"><strong>${LOOSER_GRUPPE[x].name}</strong><span>${g(x).length} Titel · ${LOOSER_GRUPPE[x].text}</span></div>
      <div class="tlist">${g(x).map((t) => trow(t, k, id)).join("") || `<p class="nodata">Keine Titel in dieser Gruppe.</p>`}</div>`).join("");
  } else listHtml = `<div class="tlist">${liste.map((t) => trow(t, k, id)).join("") || `<p class="nodata">Keine Titel in dieser Gruppe.</p>`}</div>`;
  set(`<div class="wrap eng">
    <a class="back" href="#/themen">${icon("zurueck")} Alle Themen</a>
    <section class="th-kopf" aria-labelledby="h1">
      <div class="th-t"><span class="tico" style="--tc:${meta.farbe}" aria-hidden="true">${icon(meta.icon)}</span>
        <h1 id="h1">${esc(meta.name || th.name)}</h1>
        <span class="tc-r ${attrTon(e.attraktivitaet)}" aria-label="Attraktivität ${num(e.attraktivitaet, 1)} von 5, ${attrWort(e.attraktivitaet)}"><b>${num(e.attraktivitaet, 1)}</b><small>${attrWort(e.attraktivitaet)}</small></span></div>
      <p class="m-lead">${esc(meta.kurz || "")}</p>
      <details class="acc-i" id="th-einsch"><summary><span class="acc-t"><b>Einschätzung</b><small>Bewertung ${esc(e.bewertungsniveau || "–")} · Momentum ${esc(e.momentum || "–")} · Wachstum ${esc(e.wachstum || "–")}</small></span></summary><div class="acc-b">
        <div class="stats">
          <div class="stat"><div class="l">Bewertungsniveau</div><div class="v">${esc(e.bewertungsniveau || "–")}</div><div class="s">KGV-Median ${fmt(km.kgvMedian, 1)}</div></div>
          <div class="stat"><div class="l">Momentum</div><div class="v">${esc(e.momentum || "–")}</div><div class="s">1 J Median ${fpct(km.r1jMedian)}</div></div>
          <div class="stat"><div class="l">Wachstum</div><div class="v">${esc(e.wachstum || "–")}</div><div class="s">Umsatz-Median ${fpct(km.umsatzWachstumMedian)}</div></div>
          <div class="stat"><div class="l">Analysten</div><div class="v">${esc(e.analystenpotenzial || "–")}</div><div class="s">Potenzial-Median ${fpct(km.potenzialMedian)} · ${km.anteilKaufen ?? "–"} % «Kaufen»</div></div>
        </div>
        <div class="grid g2" style="margin-top:14px">
          <div><h3 style="font-size:15px">Treiber</h3><ul style="margin:0;padding-left:18px">${(meta.treiber || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
          <div><h3 style="font-size:15px">Risiken</h3><ul style="margin:0;padding-left:18px">${(meta.risiken || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
        </div>
        <p class="src">${esc(e.basis)} Stand ${datum(e.datum)}. Treiber und Risiken: redaktionelle Einschätzung.</p>
        ${spielAn() ? `<p class="src">${titelGesehen(id).length} von ${(th.titel || []).length} Titeln angesehen.</p>` : ""}
      </div></details>
    </section>
    <div class="tabs seg-tabs" role="tablist" aria-label="Kategorien">
      ${Object.entries(KAT).map(([kk, l]) => `<a class="tab" role="tab" href="#/thema/${id}/${kk}" aria-selected="${kk === kat}" data-kat="${kk}">${l} <span class="n">${th.titel.filter((t) => t.kategorie === kk).length}</span></a>`).join("")}
    </div>
    <section class="panel" role="tabpanel" aria-label="${KAT[kat]}">
      <p class="kat-txt">${KAT_TXT[kat]} <button type="button" class="linkbtn" data-regel aria-expanded="false" aria-controls="regel">Regel anzeigen</button></p>
      <p class="notice info" hidden id="regel">${esc(th.regeln[kat])} ${esc(th.regeln.pool)}${th.regeln.signal ? " " + esc(th.regeln.signal) : ""}${th.regeln.reinheit ? " " + esc(th.regeln.reinheit) : ""}</p>
      ${listHtml}
    </section>
  </div>${DISCLAIMER}`, meta.name);
  main.querySelector("[data-regel]").addEventListener("click", (ev) => { const r = main.querySelector("#regel"); r.hidden = !r.hidden; ev.currentTarget.setAttribute("aria-expanded", String(!r.hidden)); ev.currentTarget.textContent = r.hidden ? "Regel anzeigen" : "Regel ausblenden"; });
  if (sessionStorage.getItem("tabFocus")) { main.querySelector('.tab[aria-selected="true"]')?.focus({ preventScroll: true }); const y = +sessionStorage.getItem("tabFocus"); sessionStorage.removeItem("tabFocus"); if (y > 0) scrollZiel = y; }
  main.querySelectorAll(".seg-tabs .tab").forEach((a) => a.addEventListener("click", () => { sessionStorage.setItem("tabFocus", String(Math.round(window.scrollY))); }));
}

// ------------------------------------------------------------ Titel-Detail
const FUND = [
  ["kgv", "KGV (Kurs-Gewinn-Verhältnis)", "Kurs geteilt durch Gewinn der letzten 12 Monate", 1, ""],
  ["kgvForward", "Forward-KGV", "Kurs geteilt durch erwarteten Gewinn (Konsens)", 1, ""],
  ["umsatzWachstum", "Umsatzwachstum", "letztes Quartal gegenüber Vorjahresquartal", 1, "%"],
  ["umsatzCagr3j", "Umsatzwachstum 3 Jahre", "durchschnittlich pro Jahr", 1, "%"],
  ["bruttomarge", "Bruttomarge", "", 1, "%"],
  ["opMarge", "Operative Marge", "Betriebsergebnis in % des Umsatzes", 1, "%"],
  ["nettomarge", "Nettomarge", "", 1, "%"],
  ["roe", "Eigenkapitalrendite (ROE)", "", 1, "%"],
  ["nettoschuldenEbitda", "Nettoschulden / EBITDA", "negativ = mehr Cash als Schulden", 2, ""],
  ["verschuldungsgrad", "Verschuldungsgrad", "Finanzschulden in % des Eigenkapitals", 0, "%"],
  ["fcfRendite", "Free-Cashflow-Rendite", "Free Cashflow / Börsenwert", 1, "%"],
  ["divRendite", "Dividendenrendite", "", 2, "%"],
  ["evEbitda", "EV / EBITDA", "Unternehmenswert zu Betriebsgewinn vor Abschreibungen", 1, ""],
  ["beta", "Beta", "Schwankung im Vergleich zum Markt (1 = wie der Markt)", 2, ""],
];
async function viewTitel(tid, sym, von = null) {
  const [th, k, idx, tix] = await Promise.all([data.thema(tid), data.kurse(), data.index(), data.titelIndex().catch(() => ({ titel: [], themen: {} }))]);
  const t = th.titel.find((x) => x.symbol === sym);
  if (!t) {
    // Titel hat das Thema seit dem letzten Lauf gewechselt: im anderen Thema öffnen, falls vorhanden
    const anders = (tix.titel || []).find((e) => e.s === sym && e.t !== tid);
    if (anders) { location.replace(von === "anlage" ? `#/anlage/aktie/${anders.t}/${encodeURIComponent(sym)}` : `#/titel/${anders.t}/${encodeURIComponent(sym)}`); return; }
    throw new Error("Titel nicht gefunden");
  }
  const auchIn = (tix.titel || []).filter((e) => e.s === sym && e.t !== tid);
  const pl = potenzialLive(t.analysten, t.kurs, k.werte?.[sym]);
  const fertigIds = idx.themen.filter((x) => x.status === "vollstaendig").map((x) => x.id);
  toastBadges(titelBuchen(tid, sym, fertigIds));
  const meta = idx.themen.find((x) => x.id === tid) || {};
  const live = k.werte?.[sym] || {};
  const p = live.p ?? t.kurs.preis, cur = live.cur ?? t.kurs.waehrung;
  const f = t.fundamental, a = t.analysten, g = t.geruechte;
  const rets = { "1M": live.r1m ?? t.kurs.r1m, "1J": live.r1j ?? t.kurs.r1j, "5J": live.r5j ?? t.kurs.r5j };
  const dist = a.verteilung;
  const distHtml = dist ? (() => {
    const tot = Object.values(dist).reduce((s, v) => s + (v || 0), 0) || 1;
    const C = { strongBuy: ["#0b7a3e", "Stark kaufen"], buy: ["#5fb37f", "Kaufen"], hold: ["#c9ced6", "Halten"], sell: ["#e58b80", "Verkaufen"], strongSell: ["#b3261e", "Stark verkaufen"] };
    return `<div class="dist" role="img" aria-label="Verteilung der Analystenurteile">${Object.entries(C).map(([kk, [c]]) => `<i style="width:${((dist[kk] || 0) / tot) * 100}%;background:${c}"></i>`).join("")}</div>
      <div class="legend">${Object.entries(C).map(([kk, [c, l]]) => `<span style="--c:${c}">${l} ${dist[kk] || 0}</span>`).join("")}</div>`;
  })() : `<p class="nodata">Keine Verteilung der Analystenurteile verfügbar.</p>`;
  let rangeHtml = "";
  if (a.kurszielTief && a.kurszielHoch && p) {
    const lo = Math.min(a.kurszielTief, p) * 0.97, hi = Math.max(a.kurszielHoch, p) * 1.03, pos = (v) => ((v - lo) / (hi - lo)) * 100;
    rangeHtml = `<div class="range" role="img" aria-label="Kursziele von ${num(a.kurszielTief, 2)} bis ${num(a.kurszielHoch, 2)}, Mittel ${num(a.kurszielMittel, 2)}, aktueller Kurs ${num(p, 2)}">
      <div class="bar" style="left:${pos(a.kurszielTief)}%;right:${100 - pos(a.kurszielHoch)}%"></div>
      <div class="mk" style="left:${pos(p)}%"></div><div class="lb" style="left:${pos(p)}%">Kurs ${num(p, 2)}</div>
      <div class="mk t" style="left:${pos(a.kurszielMittel)}%"></div><div class="lb b" style="left:${pos(a.kurszielMittel)}%">Ziel Ø ${num(a.kurszielMittel, 2)}</div>
    </div><div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-top:16px"><span>Tiefstes Ziel ${num(a.kurszielTief, 2)}</span><span>Höchstes Ziel ${num(a.kurszielHoch, 2)}</span></div>`;
  }
  const aend = (a.aenderungen || []).map((c) => `<li><b>${datum(c.datum)}</b> · ${esc(c.haus)}: ${esc({ up: "Hochstufung", down: "Abstufung", init: "Neuaufnahme", main: "bestätigt", reit: "bestätigt" }[c.aktion] || c.aktion || "")} ${c.von && c.von !== c.zu ? esc(c.von) + " → " : ""}${esc(c.zu || "")}${c.kursziel ? `, Kursziel ${num(c.kursziel, 2)}${c.kurszielVorher ? ` (vorher ${num(c.kurszielVorher, 2)})` : ""}` : ""}</li>`).join("");
  const medien = (g.medien || []).map((n) => `<div class="item"><div class="meta"><span>${datum(n.datum)}</span><span>${esc(n.quelle || "")}</span>${n.geruecht ? `<span class="pill warn">Gerücht/Spekulation</span>` : ""}<span>${n.sprache === "de" ? "Deutsch" : "Englisch"}</span></div>${sicherUrl(n.url) ? `<a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.titel)}</a>` : esc(n.titel)}</div>`).join("");
  const xs = (g.x || []).map((x) => `<div class="item"><div class="meta"><span>${datum(x.datum)}</span><span>@${esc(x.autor)}</span>${x.likes != null ? `<span>${num(x.likes, 0)} Likes</span>` : ""}</div><p style="margin:0 0 4px">${esc(x.text)}</p>${sicherUrl(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" style="font-size:13px">Post auf X öffnen</a>` : ""}</div>`).join("");
  const insArt = (x) => x.art || (/^purchase/i.test(x.text || "") ? "kauf" : /^sale/i.test(x.text || "") ? "verkauf" : null);
  const ins = (g.insider || []).filter((x) => insArt(x)).map((x) => `<div class="item"><div class="meta"><span>${datum(x.datum)}</span><span class="pill ${insArt(x) === "kauf" ? "pos" : "neg"}">${insArt(x) === "kauf" ? "Kauf am Markt" : "Verkauf am Markt"}</span></div><b>${esc(x.person)}</b> <span style="color:var(--muted)">(${esc(x.rolle || "")})</span><div style="font-size:13.5px">${esc(x.text || "Meldung ohne Beschreibung")}${x.aktien ? ` · ${num(x.aktien, 0)} Aktien` : ""}${x.wert ? ` · Wert ${num(x.wert, 0)} ${esc(cur)}` : ""}</div></div>`).join("");
  const gross = (g.grossanleger || []).map((x) => `<div class="item"><div class="meta"><span>Meldung per ${datum(x.datum)}</span></div><b>${esc(x.person)}</b><div style="font-size:13.5px">Anteil ${fmt(x.anteil, 2, " %")} · Veränderung der Position <span class="${cls(x.veraenderung)}">${fpct(x.veraenderung)}</span></div></div>`).join("");
  const netto = g.insiderNetto ? `<p style="font-size:13.5px">Insider-Saldo (${esc(g.insiderNetto.periode)}): ${g.insiderNetto.kaeufe ?? 0} Käufe, ${g.insiderNetto.verkaeufe ?? 0} Verkäufe.</p>` : "";
  set(`<div class="wrap eng">
    ${von === "anlage" || von === "portfolio" ? fsBar(von === "portfolio" ? "#/portfolio" : "#/", von === "portfolio" ? "Portfolio" : "Modellportfolio", t.anzeigename || t.kurzname) : fsBar(`#/thema/${tid}/${t.kategorie}`, meta.name, t.anzeigename || t.kurzname)}
    <header class="dhead">
      <div class="kv"><span class="pill dark" title="Rolle im Thema «${esc(meta.name)}»">${KAT[t.kategorie]}${t.kategorie === "loosers" ? " · " + LOOSER_GRUPPE[looserGruppe(t.looserGruppe)].name : ""}</span>${t.reinheit ? `<span class="pill" title="${esc(REINHEIT[t.reinheit].text)}">${esc(REINHEIT[t.reinheit].name)}</span>` : ""}<span class="pill">${esc(t.symbol)}</span>${t.boerse ? `<span class="pill">${esc(t.boerse)}</span>` : ""}${t.land ? `<span class="pill">${esc(land(t.land))}</span>` : ""}</div>
      <h1 style="font-size:clamp(26px,5.5vw,44px);margin:6px 0 0">${esc(t.anzeigename || t.name)}</h1>
      <p style="margin:0;color:var(--muted)">${esc(t.branche || "")}${t.sektor ? " · " + esc(t.sektor) : ""}${t.boersenwertChfMrd ? ` · Börsenwert ${num(t.boersenwertChfMrd, 1)} Mrd. CHF` : ""}</p>
      <div class="dprice" style="margin-top:8px"><b>${preis(p, cur)}</b>${live.r1t != null ? `<span class="${cls(live.r1t)}">${fpct(live.r1t, 2)} heute</span>` : ""}<span style="font-size:12.5px;color:var(--muted)">Stand ${datum(live.d || t.kurs.datum)}${live.veraltet ? " (veraltet)" : ""}</span></div>
    </header>
    <div class="tabs fs-tabs" role="tablist" aria-label="Analyse">
      ${[["fazit", "Überblick"], ["kurs", "Kurs"], ["fundamental", "Fundament"], ["analysten", "Analysten"], ["geruechte", "Gerüchte"]].map(([kk, l], i) => `<button class="tab" role="tab" id="tab-${kk}" aria-controls="p-${kk}" aria-selected="${i === 0}" data-tab="${kk}">${l}</button>`).join("")}
    </div>
    <section class="panel" role="tabpanel" id="p-fazit" aria-labelledby="tab-fazit">
      <div class="fazit ${esc(signalText(t.fazit.signal))}">
        <div class="fazit-head">
          <div>
            <p class="eyebrow" style="margin:0">Gesamtsignal (Datenauswertung)</p>
            <div class="sig">${esc(signalText(t.fazit.signal))}</div>
          </div>
          ${t.fazit.score !== null ? gauge(t.fazit.score, 100, { size: 88, label: "Score", sub: "von 100" }) : ""}
        </div>
        <p style="margin:10px 0 0">${esc(t.fazit.text)}</p>
        <p class="src">${esc(t.fazit.art)}, Stand der Analyse ${datum(t.fazit.datum)}. Das Gesamtsignal ist für diesen Titel in allen Themen gleich; die Rolle im Thema (${esc(KAT[t.kategorie])}${t.kategorie === "loosers" ? ", " + esc(LOOSER_GRUPPE[looserGruppe(t.looserGruppe)].name) : ""}) gilt für «${esc(meta.name)}».${auchIn.length ? ` Auch in: ${auchIn.map((e) => `<a href="#/titel/${e.t}/${encodeURIComponent(sym)}">${esc(tix.themen[e.t] || e.t)}</a> (${esc(KAT[e.k] || e.k)})`).join(", ")}.` : ""}</p>
      </div>
      ${t.scores?.teil ? `<div class="card white" style="margin-top:12px"><h3 style="font-size:15px">Score-Bausteine</h3><div class="regbars">${Object.entries({ bewertung: "Bewertung", qualitaet: "Qualität", wachstum: "Wachstum", bilanz: "Bilanz", momentum: "Momentum", analysten: "Analysten" }).map(([kk, l]) => `<div class="rb"><div class="lbl"><span>${l}</span><span>${t.scores.teil[kk] ?? "–"}</span></div><div class="track"><i style="width:${t.scores.teil[kk] ?? 0}%"></i></div></div>`).join("")}</div><p class="src">${esc(t.scores.basis)}.</p></div>` : ""}
      ${t.beschreibungEn ? `<details class="more"><summary>Über das Unternehmen (Yahoo Finance, Englisch)</summary><p style="margin:8px 0 0;font-size:14px" lang="en">${esc(t.beschreibungEn)}</p></details>` : ""}
    </section>
    <section class="panel" role="tabpanel" id="p-kurs" aria-labelledby="tab-kurs" hidden>
      ${chipsHtml()}
      <div class="chartbox" id="chart"><div class="skeleton" style="height:220px"></div></div>
      <div class="rets">${Object.entries(rets).map(([l, v]) => `<div class="stat"><div class="l">${l.replace("M", " Monat").replace("J", " Jahr").replace("5 Jahr", "5 Jahre")}</div><div class="v ${cls(v)}">${fpct(v)}</div></div>`).join("")}</div>
      <p class="src">52-Wochen-Spanne: ${fmt(live.lo52 ?? t.kurs.tief52, 2)} bis ${fmt(live.hi52 ?? t.kurs.hoch52, 2)} ${esc(cur)}. Quelle: Yahoo Finance Kurshistorie, Schlusskurse, Stand ${datum(live.d || t.kurs.datum)}. Renditen in Handelswährung, ohne Dividenden.</p>
    </section>
    <section class="panel" role="tabpanel" id="p-fundamental" aria-labelledby="tab-fundamental" hidden>
      <table class="ftable"><caption class="sr-only">Fundamentaldaten</caption><tbody>
      ${FUND.map(([kk, l, s, nd, suf]) => { const fw = fundWert(f, kk); return `<tr><th scope="row">${l}${s ? `<small>${s}</small>` : ""}</th><td class="v">${fw.ausreisser !== null ? `<span class="nodata" title="Rohwert laut Yahoo: ${esc(num(fw.ausreisser, nd))}${suf ? " " + suf : ""}">nicht aussagekräftig</span>` : fw.wert === null ? `<span class="nodata">keine Daten</span>` : (suf === "%" && ["umsatzWachstum", "umsatzCagr3j"].includes(kk) ? fpct(fw.wert, nd) : num(fw.wert, nd) + (suf ? " " + suf : ""))}</td></tr>`; }).join("")}
      </tbody></table>
      ${f.ausreisser ? `<p class="notice" style="margin-top:10px">«Nicht aussagekräftig»: ${esc(f.ausreisserHinweis || "Wert ausserhalb des plausiblen Bereichs.")} Rohwerte: ${Object.entries(f.ausreisser).map(([kk, v]) => `${esc((FUND.find((x) => x[0] === kk) || [kk, kk])[1])} ${esc(num(v, 1))}`).join(", ")}.</p>` : ""}
      <p class="src">Quelle: Yahoo Finance (inoffizielle API), Stand ${datum(f.datum)}; Berichtswährung ${esc(f.berichtswaehrung || "–")}. ${f.umsatzCagrPeriode ? "3-Jahres-Wachstum " + esc(f.umsatzCagrPeriode) + " aus Jahreszahlen. " : ""}Nettoschulden/EBITDA und FCF-Rendite: eigene Rechnung. Nicht gegen den Geschäftsbericht geprüft.</p>
    </section>
    <section class="panel" role="tabpanel" id="p-analysten" aria-labelledby="tab-analysten" hidden>
      ${a.anzahl ? `<div class="stats">
        <div class="stat"><div class="l">Konsens</div><div class="v">${esc(KONSENS[a.konsens] || "–")}</div><div class="s">Mittel ${fmt(a.mittel, 2)} (1 = stark kaufen, 5 = verkaufen)</div></div>
        <div class="stat"><div class="l">Analysten</div><div class="v" data-count="${a.anzahl}">${a.anzahl}</div><div class="s">Meinungen</div></div>
        <div class="stat"><div class="l">Kursziel Ø</div><div class="v">${fmt(a.kurszielMittel, 2)}</div><div class="s">${esc(cur)}</div></div>
        <div class="stat"><div class="l">Potenzial</div><div class="v ${cls(pl.wert)}">${pl.wert === null ? `<span class="nodata">keine Angabe</span>` : fpct(pl.wert)}</div><div class="s">${pl.wert === null ? esc(pl.grund || "") : `Kursziel-Mittel vom ${datum(pl.zielDatum)} zum Kurs vom ${datum(pl.kursDatum)}`}</div></div>
      </div>
      ${pl.extrem ? `<p class="notice warn" style="margin-top:12px"><b>Extremwert:</b> ${Math.abs(pl.wert) >= 50 ? `Das Kursziel-Mittel liegt ${fpct(pl.wert)} vom aktuellen Kurs entfernt. ` : ""}${pl.spanne && pl.spanne >= 3 ? `Das höchste Kursziel ist ${num(pl.spanne, 1)}-mal so hoch wie das tiefste. ` : ""}Solche Werte sind oft veraltet oder sehr unsicher – mit Vorsicht lesen.</p>` : ""}
      <p class="src">Potenzial = Kursziel-Mittel ÷ aktueller Kurs − 1, bei jeder Anzeige mit dem Tageskurs neu gerechnet; erst ab ${MIN_ANALYSTEN} Analysten. Die Kursziele selbst stammen aus der wöchentlichen Analyse (Stand ${datum(a.datum)}) und können älter sein.</p>
      <h3 style="font-size:15px;margin-top:18px">Verteilung der Analystenurteile</h3>${distHtml}
      ${rangeHtml ? `<h3 style="font-size:15px;margin-top:18px">Kursziele</h3>${rangeHtml}` : ""}
      <h3 style="font-size:15px;margin-top:18px">Änderungen der letzten 4 Monate</h3>${aend ? `<ul style="padding-left:18px;font-size:14px">${aend}</ul>` : `<p class="nodata">Keine gemeldeten Änderungen (für Europa/Japan/Schweiz oft leer).</p>`}`
      : `<p class="nodata">Keine Analystendaten verfügbar.</p>`}
      <p class="src">Quelle: Yahoo Finance Analysten (financialData, recommendationTrend, upgradeDowngradeHistory), Stand ${datum(a.datum)}.</p>
    </section>
    <section class="panel" role="tabpanel" id="p-geruechte" aria-labelledby="tab-geruechte" hidden>
      <p class="notice">Medienberichte und Posts zeigen, worüber gesprochen wird – nicht, was stimmt. Als «Gerücht/Spekulation» markiert sind nur Berichte mit unbestätigten Angaben (z. B. «laut Kreisen», «in Gesprächen», «erwägt Verkauf»). Immer Quelle und Datum beachten.</p>
      <h3 style="font-size:16px;margin-top:16px">Wirtschaftsnews & Medien</h3><div class="feed">${medien || `<p class="nodata">Keine Daten.</p>`}</div>
      <h3 style="font-size:16px;margin-top:20px">Posts auf X</h3><div class="feed">${xs || `<p class="nodata">Keine Daten aus dem letzten X-Abruf.</p>`}</div>
      <h3 style="font-size:16px;margin-top:20px">Insider-Transaktionen</h3>${netto}<div class="feed">${ins || `<p class="nodata">Keine gemeldeten Insider-Käufe oder -Verkäufe am Markt in den letzten 6 Monaten (Zuteilungen, Schenkungen und Optionsausübungen werden nicht gezeigt; für nicht-US-Titel oft keine Daten).</p>`}</div>
      <h3 style="font-size:16px;margin-top:20px">Grossanleger (Positionsveränderungen ≥ 5 %, Meldungen der letzten 6 Monate)</h3><div class="feed">${gross || `<p class="nodata">Keine Daten.</p>`}</div>
      <p class="src">Quellen: Yahoo Finance News, Google News (RSS), X-Suche, Yahoo Finance insiderTransactions/institutionOwnership (v. a. SEC-Meldungen Form 4 und 13F). Stand ${datum(g.stand)}.</p>
    </section>
  </div>${DISCLAIMER}`, t.anzeigename || t.kurzname);
  const tabs = [...main.querySelectorAll("[data-tab]")];
  const showTab = (btn) => {
    tabs.forEach((b) => { const on = b === btn; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; main.querySelector("#p-" + b.dataset.tab).hidden = !on; });
    if (btn.dataset.tab === "kurs") drawChart("1J");
    reveal(main); countUp(main.querySelector("#p-" + btn.dataset.tab));
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => showTab(b));
    b.addEventListener("keydown", (ev) => { if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { const n = tabs[(i + (ev.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); showTab(n); } });
  });
  const drawChart = bindKurs(sym);
}

// ------------------------------------------------------------ Profil (Analyse) und Anlagevorschlag (Anlage) sind getrennt
// Kopfzeile der Vollbild-Ansichten (Titel, ETF): Zurück mit Ziel, Name mittig
const fsBar = (href, label, name) => `<div class="fs-bar"><a class="back fs-back" href="${href}">${icon("zurueck")}<span>${esc(label || "Zurück")}</span></a><span class="fs-t" aria-hidden="true">${esc(name || "")}</span></div>`;
const umleiten = (h) => { location.replace(location.pathname + location.search + h); };
const segNav = () => "";
function profilGeaendert(antworten) {
  const pr = profilSpeichern(antworten);
  const o = store.get("ergebnisOpt");
  if (o && pr) { o.et = pr.abgeleitet.etAnteil; store.set("ergebnisOpt", o); }
  return pr;
}


// ------------------------------------------------------------ Profil: Quiz (einmalig, oder «neu bestimmen»)
async function viewQuiz() {
  const vorhanden = profilLaden();
  const antworten = {};
  let i = 0;
  set(`<div class="wrap"><div class="fs-bar"><a class="fs-back" href="${vorhanden ? "#/profil" : "#/"}" aria-label="${vorhanden ? "Abbrechen, bisheriges Profil behalten" : "Abbrechen, zur Startseite"}">${icon("x")}</a><span class="fs-t">${vorhanden ? "Profil neu bestimmen" : "Dein Profil"}</span></div><section class="quiz" aria-labelledby="qh">
    <h1 id="qh" class="sr-only">Dein Anlegerprofil in fünf Fragen</h1>
    <div class="progress" aria-hidden="true">${FRAGEN.map(() => "<i></i>").join("")}</div>
    <p class="sr-only" aria-live="polite" id="qlive"></p>
    <div class="stack" id="stack"></div>
    <div class="qnav"><button class="btn ghost small" id="qback">${icon("zurueck")} Zurück</button><span id="qcount" aria-hidden="true"></span></div>
    <p class="src" style="text-align:center">Nur einmal nötig, gespeichert auf diesem Gerät.</p>
  </section></div>${DISCLAIMER}`, "Profil");
  const stack = main.querySelector("#stack");
  const render = (dir) => {
    const prog = main.querySelectorAll(".progress i");
    prog.forEach((p, k) => (p.className = k < i ? "done" : k === i ? "cur" : ""));
    main.querySelector("#qcount").textContent = `${i + 1} von ${FRAGEN.length}`;
    main.querySelector("#qback").disabled = i === 0;
    const q = FRAGEN[i];
    const html = (qq, extra) => `<div class="qcard ${extra}" ${extra ? 'aria-hidden="true"' : ""}>
      <span class="qico">${icon(qq.icon)}</span><h2>${esc(qq.titel)}</h2><p class="hint">${esc(qq.hint)}</p>
      <div class="opts" role="radiogroup" aria-label="${esc(qq.titel)}">${qq.opts.map(([l, s], k) => `<button class="opt" role="radio" aria-checked="${antworten[qq.id] === k}" data-k="${k}" ${extra ? 'tabindex="-1"' : ""}><span class="e">${"ABCD"[k]}</span><span>${esc(l)}<small>${esc(s)}</small></span></button>`).join("")}</div></div>`;
    stack.innerHTML = (FRAGEN[i + 2] ? html(FRAGEN[i + 2], "back2") : "") + (FRAGEN[i + 1] ? html(FRAGEN[i + 1], "back1") : "") + html(q, dir ? "in" : "");
    const card = stack.lastElementChild;
    main.querySelector("#qlive").textContent = `Frage ${i + 1} von ${FRAGEN.length}: ${q.titel}`;
    card.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => choose(+b.dataset.k, card)));
    // Wischen: nach links = weiter (wenn beantwortet), nach rechts = zurück
    let x0 = null;
    card.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") x0 = e.clientX; });
    card.addEventListener("pointerup", (e) => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (dx > 70 && i > 0) { i--; render(true); } else if (dx < -70 && antworten[q.id] !== undefined) next(card); });
    if (dir) setTimeout(() => card.querySelector('.opt[aria-checked="true"]') ? card.querySelector('.opt[aria-checked="true"]').focus() : card.querySelector(".opt").focus(), reduced() ? 0 : 350);
  };
  const next = (card) => {
    card.classList.add("out-l");
    setTimeout(() => {
      if (i < FRAGEN.length - 1) { i++; render(true); }
      else { profilGeaendert(antworten); sessionStorage.setItem("quizJustDone", "1"); location.hash = "#/"; }
    }, reduced() ? 0 : 320);
  };
  const choose = (k, card) => {
    antworten[FRAGEN[i].id] = k;
    card.querySelectorAll(".opt").forEach((b) => b.setAttribute("aria-checked", +b.dataset.k === k));
    if (navigator.vibrate) try { navigator.vibrate(8); } catch {}
    setTimeout(() => next(card), reduced() ? 0 : 180);
  };
  main.querySelector("#qback").addEventListener("click", () => { if (i > 0) { i--; render(true); } });
  render(false);
}

// ------------------------------------------------------------ Profil ansehen / einzelne Antworten ändern
async function viewProfil() {
  if (!profilLaden()) { umleiten("#/profil/quiz"); return; }
  const [haus, idx] = await Promise.all([data.haus(), data.index()]);
  const fertig = idx.themen.filter((t) => t.status === "vollstaendig").map((x) => x.id);
  let offen = null;
  const render = () => {
    const gp = profilLaden();
    const a = gp.antworten, p = gp.abgeleitet;
    const ak = anlageklassen(haus, p);
    const parts = [{ n: "Aktien", w: ak.aktien, c: "#3554F4" }, { n: "Obligationen CHF", w: ak.obli, c: "#00C2A8" }, { n: "Gold", w: ak.gold, c: "#FFB020" }, { n: "Liquidität", w: ak.liq, c: "#C5CADB" }];
    const antwort = (q) => FRAGEN.find((x) => x.id === q).opts[a[q]];
    const items = FRAGEN.map((q) => {
      const [l, s] = q.opts[a[q.id]];
      const op = offen === q.id;
      return `<li class="ans${op ? " open" : ""}"><div class="ans-h"><span class="ans-ico" aria-hidden="true">${icon(q.icon)}</span><div class="ans-t"><small>${esc(q.titel)}</small><b>${esc(l)}</b><span>${esc(s)}</span></div>
        <button type="button" class="btn ghost small" data-edit="${q.id}" aria-expanded="${op}" aria-controls="ao-${q.id}">${op ? "Schliessen" : "Ändern"}</button></div>
        ${op ? `<div class="opts ans-opts" id="ao-${q.id}" role="radiogroup" aria-label="${esc(q.titel)}">${q.opts.map(([ll, ss], k) => `<button type="button" class="opt" role="radio" aria-checked="${a[q.id] === k}" data-q="${q.id}" data-k="${k}"><span class="e">${"ABCD"[k]}</span><span>${esc(ll)}<small>${esc(ss)}</small></span></button>`).join("")}</div>` : ""}</li>`;
    }).join("");
    set(`<div class="wrap eng"><a class="back" href="#/">${icon("zurueck")} Modellportfolio</a>
      <section class="sec" style="padding:6px 0 10px">
        <p class="eyebrow">Mein Profil</p>
        <div class="persona"><span class="av">${icon(p.persona.icon)}</span><div><h1 style="margin:0;font-size:clamp(26px,5vw,40px)">Typ «${esc(p.persona.name)}»</h1><p style="margin:0">${esc(p.persona.text)}</p></div></div>
        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><a class="btn" href="#/">Modellportfolio ansehen ${icon("pfeil")}</a><a class="btn ghost" href="#/profil/quiz">Profil neu bestimmen</a></div>
        <p class="src">Einmal erfasst und auf diesem Gerät gespeichert (erstellt ${datum(gp.erstellt)}, zuletzt geändert ${datum(gp.geaendert)}). Beim nächsten Besuch zeigt «Start» direkt dein Modellportfolio. Sichern oder übertragen: <a href="#/mehr">Mehr → Daten sichern</a>.</p>
      </section>
      <section class="card white reveal" aria-labelledby="h-folge">
        <h2 id="h-folge" style="font-size:20px">Was daraus folgt</h2>
        <div class="profil-grid">
          <div class="pg-g">${gauge(p.risiko, 100, { size: 92, label: "Risikoprofil", sub: "von 100" })}<small>Risikoprofil</small></div>
          <div class="stats pg-s">
            <div class="stat"><div class="l">Aktienquote (Modell)</div><div class="v">${num(ak.aktien, 0)} %</div><div class="s">Obligationen ${num(ak.obli, 0)} % · Gold ${num(ak.gold, 0)} % · Liquidität ${num(ak.liq, 0)} %</div></div>
            <div class="stat"><div class="l">Anlagehorizont</div><div class="v" style="font-size:17px">${esc(antwort("horizont")[0])}</div><div class="s">begrenzt die Aktienquote (max. ${haus.modell.horizontKappe[p.hKey]} %)</div></div>
            <div class="stat"><div class="l">Einzeltitel-Anteil</div><div class="v">${num(p.etAnteil, 0)} %</div><div class="s">der Aktien, im Modellportfolio verstellbar${p.etGedeckelt ? " · wegen «Ganz neu» auf 15 % begrenzt" : ""}</div></div>
          </div>
        </div>
        <p class="src">So entsteht das Risikoprofil: Ziel 35 %, Reaktion auf Verluste 40 %, Anlagehorizont 25 %. Die Erfahrung fliesst nicht ins Risiko ein – sie begrenzt nur bei «Ganz neu» den Start-Anteil der Einzeltitel. Der Einzeltitel-Aufwand bestimmt, wie viel der Aktien in Einzeltiteln statt ETFs liegt.</p>
        <div class="donut-wrap" style="margin-top:14px">${donut(parts, "Aktien:" + num(ak.aktien, 0) + " %")}<div class="alloc">${parts.map((x) => `<div class="arow" style="--c:${x.c}"><i></i><span>${x.n}</span><b>${num(x.w, 0)} %</b></div>`).join("")}</div></div>
      </section>
      <section class="card white reveal" style="margin-top:14px" aria-labelledby="h-ans">
        <h2 id="h-ans" style="font-size:20px">Deine Antworten</h2>
        <p style="font-size:14px">Einzelne Antworten ändern: Das Modellportfolio passt sich sofort an. Alles zurück auf Anfang geht mit «Profil neu bestimmen».</p>
        <ul class="anslist">${items}</ul>
      </section>
    </div>${DISCLAIMER}`, "Mein Profil");
    main.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => {
      offen = offen === b.dataset.edit ? null : b.dataset.edit;
      const y = window.scrollY; render(); window.scrollTo(0, y);
      const n = main.querySelector(`[data-edit="${b.dataset.edit}"]`); if (n) n.focus({ preventScroll: true });
    }));
    main.querySelectorAll(".ans-opts .opt").forEach((b) => b.addEventListener("click", () => {
      const alt = profilLaden().abgeleitet.persona.name;
      const neu = { ...profilLaden().antworten, [b.dataset.q]: +b.dataset.k };
      const pr = profilGeaendert(neu);
      offen = null;
      const y = window.scrollY; render(); window.scrollTo(0, y);
      toast(pr.abgeleitet.persona.name === alt ? "Antwort gespeichert" : "Profil aktualisiert – neu: Typ «" + pr.abgeleitet.persona.name + "»");
      const n = main.querySelector(`[data-edit="${b.dataset.q}"]`); if (n) n.focus({ preventScroll: true });
    }));
    reveal(main); countUp(main);
  };
  render();
}

// ------------------------------------------------------------ Modellportfolio (Start mit Profil)
async function viewModell() {
  const gespeichert = profilLaden();
  if (!gespeichert) { umleiten("#/profil/quiz"); return; }
  const p = gespeichert.abgeleitet;
  const [haus, uni, idx, kurse, etfDet, thE, hb] = await Promise.all([data.haus(), data.etfs(), data.index(), data.kurse(), data.etfDetails(), data.themenEtfs(), data.handelbarkeit()]);
  const det = etfDet.etfs || {};
  const fertig = idx.themen.filter((t) => t.status === "vollstaendig");
  const themenIds = idx.themen.map((t) => t.id);
  const alleTitel = await data.titelListe();
  const st = musterOptionen(haus, p, store.get("ergebnisOpt"));
  let sicht = sichtLaden(haus, []);
  let wahl = wahlLaden(store, themenIds); // Megathemen-Auswahl (Satellit), übernimmt einmalig die früheren Regler aus «Markus' Sicht»
  const regs = REG_KEYS;
  const etfs = uni.etfs;
  const themaMeta = Object.fromEntries(idx.themen.map((t) => [t.id, t]));
  const themenName = (id) => themaMeta[id]?.name || id;
  const themaFarbe = (id) => themaMeta[id]?.farbe || "#6B4DFF";
  const PASSUNG = { passend: "passend", teilweise: "teilweise", keiner: "kein ETF" };
  const hbHtml = (e) => { const h = hb.etfs?.[e.ticker]; if (!h) return `<span title="Handelbarkeit nicht geprüft">Swissquote/Saxo: nicht geprüft</span>`; return `<span title="${esc(hb.hinweis || "")}">Swissquote: ${h.swissquote === "gelistet" ? `<b>gelistet</b>` : esc(h.swissquote)} · Saxo: nicht geprüft</span>`; };

  const compute = () => musterBerechnen({ haus, etfs, det, alleTitel, themenEtf: thE.themen, themenName }, p, st, sicht, wahl);

  const etfRow = (r, B) => {
    const e = r.e, live = e ? kurse.werte?.[e.ticker + ".SW"] : null;
    return `<div class="etf-row reveal"><div><b style="color:var(--ink)">${esc(r.name)}</b><div style="font-size:13px">${e ? `<a class="stretch" href="#/anlage/etf/${encodeURIComponent(e.ticker)}" data-detail>${esc(e.name)}</a>` : '<span class="nodata">kein ETF im Universum</span>'}</div></div>
      <div class="w">${num(r.w, 1)} %<div style="font:500 12px var(--b);color:var(--muted)">${B ? chf((B * r.w) / 100) : ""}</div></div>
      ${e ? `<div class="meta">${r.thema ? `<span class="pill ${r.thema.passung === "passend" ? "pos" : "info"}">Passung: ${esc(r.thema.passung)}</span>` : ""}<span>SIX-Ticker <b>${esc(e.ticker)}</b></span><span>ISIN <b>${esc(e.isin)}</b></span><span>TER <b>${num(e.ter, 2)} %</b></span><span>Handelswährung <b>${esc((e.six || []).map((x) => x.ccy).join(", ") || e.sixCcy)}</b>${!(e.six || []).some((x) => x.ccy === "CHF") && e.sixCcy !== "CHF" ? ` <span class="pill warn" title="Kauf in Fremdwährung: Die Bank wechselt CHF und verlangt dafür in der Regel einen Wechselkurszuschlag (je nach Bank verschieden).">keine CHF-Linie · Wechselkosten</span>` : ""}</span><span>Fondswährung ${esc(e.fondswhg)}</span>${hbHtml(e)}<span>${esc(e.ertrag)}</span>${e.groesseChfMio ? `<span>Fondsgrösse ${num(e.groesseChfMio / 1000, 1)} Mrd. CHF</span>` : ""}${live?.p ? `<span>Kurs ${num(live.p, 2)} ${esc(live.cur)} (${datum(live.d)})</span>` : ""}<span class="go-d">Kurs und Details ${icon("pfeil")}</span></div>${r.thema && r.thema.hinweis ? `<div class="tx-note">${esc(r.thema.hinweis)}</div>` : ""}` : ""}</div>`;
  };

  const mg = haus.marktGewichte;
  const htmlRegbars = (c) => regs.map((r) => `<div class="rb"><div class="lbl"><span>${REG_NAME[r]}</span><span>${num(c.w[r], 1)} %</span></div><div class="track"><i style="width:${c.w[r]}%;background:${REG_FARBE[r]}"></i><b style="left:${c.neutral[r]}%" title="Neutral (Indexgewicht nach Heimmarkt-Anteil)"></b></div><small>MSCI ACWI ${num(mg.gewichte[r], 1)} % · neutral mit Heimmarkt ${num(c.neutral[r], 1)} %${r !== "schweiz" ? ` · Langfrist-Konsens ${num(haus.erwarteteRenditen.regionen[r].mittel, 1)} % p.a. (${haus.erwarteteRenditen.regionen[r].werte.length} Häuser)` : " · Heimmarkt-Anteil (Annahme)"}${st.markus ? ` · Sicht ${num(c.w[r] - c.hausW[r], 1)} Prozentpunkte` : ""}</small></div>`).join("") + `<p class="src">Indexgewichte: ${esc(mg.quelle)}, Stand ${esc(mg.stand)}${sicherUrl(mg.url) ? ` (<a href="${esc(mg.url)}" target="_blank" rel="noopener noreferrer">Factsheet</a>)` : ""}. «Neutral mit Heimmarkt» = Indexgewichte ohne Schweiz, auf ${num(100 - st.schweiz, 0)} % verteilt, plus ${num(st.schweiz, 0)} % Schweiz. ${esc(mg.hinweis || "")}</p>`;

  const htmlVorschau = (c) => {
    const rows = regs.map((r) => {
      const d = c.w[r] - c.hausW[r];
      const clsD = d > 0.05 ? "up" : d < -0.05 ? "down" : "";
      return `<div class="arow" style="--c:${REG_FARBE[r]}"><i></i><span>${REG_NAME[r]}</span><b>${num(c.w[r], 1)} % <small class="delta ${clsD}" title="Prozentpunkte gegenüber dem neutralen Modell">${d === 0 ? "±0" : (d > 0 ? "+" : "") + num(d, 1)} Prozentpunkte</small></b></div>`;
    }).join("");
    const tv1 = themenVerteilung(c.pos1);
    const thLine = tv1.liste.slice(0, 6).map((x) => `${esc(themenName(x.id))} ${num(x.w, 1)} %`).join(" · ") || "keine passenden Titel";
    const etfN = c.etfRows.filter((r) => r.w > 0.05).length;
    return `<h4>Live-Vorschau der Allokation</h4>
      <p style="font-size:13px;margin:0 0 8px">Veränderung in Prozentpunkten gegenüber dem neutralen Modell (gleiche Schweiz-Quote, ohne persönliche Faktoren). Einzeltitel und ETFs unten werden mitgeführt.</p>
      <div class="alloc">${rows}</div>
      <p class="src" style="margin-top:10px"><b>Variante A (mit Einzeltiteln):</b> ${c.aus.titel.length + c.sat.themen.filter((x) => x.out1 === "titel").reduce((n, x) => n + x.titel.length, 0)} Einzeltitel, ${num(c.sleeveEff + c.sat.platziert1, 1)} % des Vermögens · Megathemen: ${thLine}.<br><b>Variante B (nur ETFs):</b> ${etfN + c.satRows2.length} ETFs (gewichtete TER ${num(c.terGes, 2)} %), davon ${c.satRows2.length} Themen-ETFs. Megathemen wählst du im Block «Megathemen im Modellportfolio».</p>`;
  };

  const legende = (l, B) => `<div class="alloc">${l.map((x) => `<div class="arow" style="--c:${x.c}"><i></i><span>${esc(x.n)}</span><b>${num(x.w, 1)} %${B ? `<small class="amt">${chf((B * x.w) / 100)}</small>` : ""}</b></div>`).join("")}</div>`;
  const htmlCharts = (c, out, anim) => {
    const z = zusammensetzung(out === "1" ? c.pos1 : c.pos2);
    const assets = (out === "1"
      ? [{ n: "Aktien · Einzeltitel", w: c.sleeveEff, c: "#6B4DFF" }, { n: "Aktien · ETFs", w: c.ak.aktien - c.sat.platziert1 - c.sleeveEff, c: "#3554F4" }, { n: "Megathemen-Satellit", w: c.sat.platziert1, c: "#FF8C42" }]
      : [{ n: "Aktien · ETFs", w: c.ak.aktien - c.sat.platziert2, c: "#3554F4" }, { n: "Megathemen-ETFs", w: c.sat.platziert2, c: "#FF8C42" }]
    ).concat([{ n: "Obligationen CHF", w: c.ak.obli, c: "#00C2A8" }, { n: "Gold", w: c.ak.gold, c: "#FFB020" }, { n: "Liquidität", w: c.ak.liq, c: "#C5CADB" }]).filter((x) => x.w > 0.05);
    const wh = faerben(kuerzen(z.waehrung, 6)), la = faerben(kuerzen(z.laender, 8)), br = faerben(kuerzen(z.branchen, 8));
    const gr = wh.find((x) => !x.rest);
    const tv = themenVerteilung(out === "1" ? c.pos1 : c.pos2);
    const th = tv.liste.map((x) => ({ n: themenName(x.id) + (x.etf > 0 && x.einzel > 0 ? " (Titel und ETF)" : x.etf > 0 ? " (ETF)" : ""), w: x.w, c: themaFarbe(x.id) }));
    if (th.length && tv.ohne > 0.05) th.push({ n: "Ohne Megathema (breite ETFs, Obligationen, Gold, Liquidität)", w: tv.ohne, c: "#C5CADB", rest: true });
    const tab = (titel, l) => `<table class="ftable"><caption>${titel}</caption><thead><tr><th scope="col">Name</th><th scope="col" class="r">Anteil</th></tr></thead><tbody>${l.map((x) => `<tr><th scope="row">${esc(x.n)}</th><td class="v">${num(x.w, 1)} %</td></tr>`).join("")}</tbody></table>`;
    const lang = (l) => faerben(l);
    const stand = z.staende.length ? `Stand der ETF-Zusammensetzung ${z.staende.sort((a, b) => a.split(".").reverse().join("").localeCompare(b.split(".").reverse().join("")))[0]}${z.staende.length > 1 ? " bis " + z.staende[z.staende.length - 1] : ""}. ` : "";
    return `<div class="charts${anim ? "" : " still"}">
      <section class="card white chart-card" aria-labelledby="ch-ak"><h3 id="ch-ak">Asset Allocation</h3><p class="cs">Aufteilung des gesamten Portfolios${c.B ? " (" + chf(c.B) + ")" : ""}</p>
        <div class="donut-wrap">${donut(assets, "Aktien:" + num(c.ak.aktien, 0) + " %")}${legende(assets, c.B)}</div></section>
      <section class="card white chart-card" aria-labelledby="ch-wh"><h3 id="ch-wh">Währungen <span class="appr">Näherung</span></h3><p class="cs">Wovon dein Portfolio abhängt, gesamtes Portfolio</p>
        <div class="donut-wrap">${donut(wh, "Grösste:" + (gr ? gr.k + " " + num(gr.w, 0) + " %" : "–"))}${legende(wh)}</div></section>
      <section class="card white chart-card" aria-labelledby="ch-la"><h3 id="ch-la">Länder</h3><p class="cs">Anteil am Aktienteil (${num(c.ak.aktien, 0)} % des Portfolios)</p>${balken(la)}</section>
      <section class="card white chart-card" aria-labelledby="ch-br"><h3 id="ch-br">Branchen</h3><p class="cs">Anteil am Aktienteil (${num(c.ak.aktien, 0)} % des Portfolios)</p>${balken(br)}</section>
      <section class="card white chart-card wide" aria-labelledby="ch-th"><h3 id="ch-th">Megathemen</h3><p class="cs">Anteil am gesamten Portfolio: Einzeltitel nach ihrem Megathema, Themen-ETFs nach ihrem Thema${out === "2" ? ". In Variante B zählen nur Themen-ETFs" : ""}</p>${th.length ? balken(th) : `<p class="nodata">keine Megathemen im Vorschlag</p>`}</section>
    </div>
    <details class="more"><summary>Alle Werte als Tabelle</summary><div class="tbl3">${tab("Währungen", lang(z.waehrung))}${tab("Länder (Aktienteil)", lang(z.laender))}${tab("Branchen (Aktienteil)", lang(z.branchen))}${tab("Megathemen (Gesamtportfolio)", th)}</div></details>
    <p class="src">Berechnet aus den Titeln und ETFs dieses Vorschlags. Einzeltitel: Sitzland, Sektor und Handelswährung laut Yahoo Finance. ETFs: Länder und Branchen aus der Zusammensetzung laut justETF (Anbieterdaten). ${stand}«Übrige» = vom Datenanbieter nicht einzeln ausgewiesen.${z.ohneDaten > 0.05 ? ` Für ${num(z.ohneDaten, 1)} % des Portfolios liegt keine Zusammensetzung vor («keine Daten»).` : ""}
    <br><b>Währungen sind eine Näherung:</b> Einzeltitel zählen mit ihrer Handelswährung, ETFs mit der Hauptwährung ihrer Länder, CHF-gesicherte ETFs als CHF (ohne perfekte Absicherung), Obligationen und Gold mit der Fondswährung. Umsatzwährungen der Unternehmen sind nicht enthalten. Branchen sind zwischen Anbietern vereinheitlicht und können leicht abweichen.</p>`;
  };

  const htmlOut = (c, anim = true) => {
    const sat = c.sat;
    const satT1 = sat.themen.filter((x) => x.out1 === "titel");
    const nSat = satT1.reduce((n, x) => n + x.titel.length, 0);
    const zeileTitel = (t, wv, x) => { const live = kurse.werte?.[t.symbol]; return `<div class="st-row reveal"><div><a href="#/anlage/aktie/${t.themaId}/${encodeURIComponent(t.symbol)}" data-detail>${esc(t.anzeigename || t.kurzname)}</a><div style="font-size:12.5px;color:var(--muted)">${esc(REG_NAME[t.reg])} · ${esc(t.themaName)} · ${KAT[t.kategorie]}${x ? ` · Gewicht ×${num(x.gewicht, 1)}` : ""}</div></div><div class="w">${num(wv, 1)} %<div style="font:500 12px var(--b);color:var(--muted)">${c.B ? chf((c.B * wv) / 100) : ""}</div></div><div class="meta"><span class="pill ${SIG_CLS[signalText(t.fazit.signal)] || ""}">Signal ${esc(signalText(t.fazit.signal))} · Score ${t.fazit.score}</span><span>${esc(t.symbol)}</span>${live?.p ? `<span>Kurs ${num(live.p, 2)} ${esc(live.cur)}</span>` : ""}${(() => { const pk = potenzialKurz(potenzialLive(t.analysten, t.kurs, live), fpct); return `<span title="${esc(pk.title)}">Analysten-Potenzial ${pk.html}</span>`; })()}${t.kurs?.waehrung && t.kurs.waehrung !== "CHF" ? `<span title="Handel in Fremdwährung: Wechselkosten beim Kauf und Verkauf, Währungsrisiko">Handel in ${esc(t.kurs.waehrung === "GBp" ? "GBP" : t.kurs.waehrung)}</span>` : ""}<span class="go-d">Kurs und Details ${icon("pfeil")}</span></div></div>`; };
    const satOut1 = !sat.aktiv ? "" : `
      <h3 style="margin-top:18px">Megathemen-Satellit (${sat.themen.length} ${sat.themen.length === 1 ? "Thema" : "Themen"}, ${num(sat.platziert1, 1)} % des Vermögens)</h3>
      <p class="src" style="margin:0 0 8px">Titel aus deinen gewählten Megathemen: nur reine Themenwerte (fehlen solche, Titel mit starkem Themenbezug), ${c.aus.kriterien.map((x) => KAT[x]).join(", ")} (je nach Risikoprofil ${p.risiko >= 55 ? "mit" : "ohne"} Rising Stars) mit Signal «Positiv» oder «Neutral», je Thema die höchsten Scores, jede Position mindestens ${MIN_POSITION} % des Vermögens${c.regionenModus === "sicht" ? "; Regionen mit Faktor 0 in «" + esc(sicht.name) + "» sind ausgeschlossen" : ""}. Anteil je Thema nach deinem Gewicht, gleichmässig auf die Titel verteilt.</p>
      <div class="tlist">${sat.themen.map((x) => x.out1 === "titel" ? x.titel.map(({ t, w: wv }) => zeileTitel(t, wv, x)).join("") : x.out1 === "etf" ? etfRow({ name: x.name + " · Megathema (kein passender Einzeltitel, ersatzweise ETF)", w: x.share, e: x.e, thema: x }, c.B) : `<div class="etf-row"><div><b style="color:var(--ink)">${esc(x.name)} · Megathema</b><div style="font-size:13px"><span class="nodata">${x.share < MIN_POSITION ? `Anteil ${num(x.share, 1)} % unter der Mindestgrösse von ${MIN_POSITION} %` : "weder passende reine Themenwerte noch Themen-ETF"}: ${num(x.share, 1)} % bleiben im Regionen-Kern</span></div></div></div>`).join("")}</div>`;
    const trancheHtml = (c, out) => {
      const tr = c.tranche; if (!tr) return "";
      if (!(tr.betrag > 0)) return tr.minChf > 0 ? `<p class="src">Mindesttranche ${chf(tr.minChf)}: Anlagebetrag eintragen, damit sie wirkt.</p>` : "";
      const weg = out === "2" ? tr.entfernt2 : tr.entfernt1;
      const name = (x) => x.t?.anzeigename || x.t?.name || x.e?.name || x.name || "Position";
      const nIst = (out === "2" ? c.pos2 : c.pos1).filter((x) => x.typ === "aktie").length;
      const h = tranchenHinweis({ betrag: tr.betrag, minChf: tr.minChf, sollTitel: c.aus.NSoll || 8, istTitel: nIst, sleevePct: c.sleeve });
      return `<p class="src" id="tranche-info">Mindesttranche ${chf(tr.minChf)} (= ${num(tr.minPos, 1)} % von ${chf(tr.betrag)}).${weg.length ? ` Entfallen, weil kleiner: ${weg.map((x) => `${esc(name(x))} (${num(x.w, 1)} %)`).join(", ")} – Gewicht proportional auf die übrigen Positionen derselben Anlageklasse verteilt.` : " Keine Position liegt darunter."}</p>
        ${h && out !== "2" ? `<p class="notice warn">Der Betrag ist für die gewünschte Streuung mit Einzeltiteln klein: Mit einer Mindesttranche von ${chf(tr.minChf)} sind im Einzeltitel-Anteil höchstens ${h.maxTitel} ${h.maxTitel === 1 ? "Position" : "Positionen"} möglich. Für eine breite Streuung eignen sich ETFs (Variante B); alternativ eine kleinere Mindesttranche wählen.</p>` : ""}`;
    };
    const out1 = `
      <div class="card white"><h3>Mit Einzeltiteln</h3>${trancheHtml(c, "1")}
      <p style="font-size:14px">Kern-Satellit: ${num(100 - c.et, 0)} % der Aktien bleiben als ETF-Kern (Regionen gemäss ${c.regionenModus === "sicht" ? "Regionengewichtung «" + esc(sicht.name) + "»" : "neutralem Modell"}), <b>${num(c.et, 0)} % der Aktien</b> sind im Modell für Einzeltitel vorgesehen; davon entfallen <b>${num(c.sleeveEff, 1)} % des Vermögens</b> auf ${c.aus.titel.length} Einzeltitel aus den ausgearbeiteten Megathemen.${c.aus.zuKlein ? ` <b>Der Einzeltitel-Anteil (${num(c.sleeve, 1)} % des Vermögens) reicht nicht für Positionen von mindestens ${MIN_POSITION} % – er bleibt im ETF-Kern.</b>` : ""}${sat.aktiv ? ` Zusätzlich bildet der Megathemen-Satellit einen eigenen Block mit <b>${num(sat.platziert1, 1)} % des Vermögens</b> (${nSat} Titel aus deinen gewählten Themen), der vor der Aufteilung aus dem Aktienteil herausgenommen wird.` : ""}</p>
      <p class="src">Auswahl: Kategorien ${c.aus.kriterien.map((x) => KAT[x]).join(", ")} mit Signal «Positiv» oder «Neutral», je Region die höchsten Scores, Anzahl proportional zum Regionsgewicht, gleichgewichtet innerhalb der Region, jede Position mindestens ${MIN_POSITION} % des Vermögens (sonst bleibt der Anteil im ETF-Kern)${sat.aktiv ? "; Titel des Satelliten sind hier nicht doppelt enthalten" : ""}. Regionen ohne passende Titel (${Object.keys(c.aus.ungedeckt).map((r) => REG_NAME[r]).join(", ") || "keine"}) bleiben vollständig im ETF-Kern.</p></div>
      ${satOut1}
      <h3 style="margin-top:18px">${sat.aktiv ? "Weitere Einzeltitel" : "Einzeltitel"} (${c.aus.titel.length})</h3>
      <div class="tlist">${c.aus.titel.map((t) => zeileTitel(t, (c.sleeve * t.gewichtImSleeve) / 100, null)).join("") || `<p class="nodata">Keine passenden Titel.</p>`}</div>
      <h3 style="margin-top:18px">Rest des Portfolios über ETFs</h3>
      <div class="tlist">${c.etfKern.filter((r) => r.w > 0.05).map((r) => etfRow(r, c.B)).join("")}${c.etfRows.slice(5).map((r) => etfRow(r, c.B)).join("")}
      ${c.ak.liq ? `<div class="etf-row"><div><b style="color:var(--ink)">Liquidität</b><div style="font-size:13px">Konto in CHF</div></div><div class="w">${num(c.ak.liq, 1)} %<div style="font:500 12px var(--b);color:var(--muted)">${c.B ? chf((c.B * c.ak.liq) / 100) : ""}</div></div></div>` : ""}</div>
`;
    const sat2 = !sat.aktiv ? "" : `
      <h3 style="margin-top:18px">Themen-ETFs · Megathemen-Satellit (${c.satRows2.length} von ${sat.themen.length} Themen, ${num(sat.platziert2, 1)} % des Vermögens)</h3>
      <div class="tlist">${c.satRows2.map((r) => etfRow(r, c.B)).join("") || `<p class="nodata">Für die gewählten Themen gibt es keinen geeigneten Themen-ETF.</p>`}</div>
      ${sat.ohneEtf.map((x) => `<div class="tx-none"><b>${esc(x.name)}: kein geeigneter Themen-ETF</b><p>${esc(x.hinweis)} Der Anteil von ${num(x.share, 1)} % bleibt im Regionen-Kern (Variante A enthält dafür passende Einzeltitel).</p>${x.kandidaten.length ? `<p class="src">Geprüft, aber nicht verwendet: ${x.kandidaten.map((k) => `${esc(k.ticker || k.name)} (${esc(k.isin)}, ${k.groesseChfMio != null ? "ca. " + num(k.groesseChfMio, 0) + " Mio. CHF" : "keine Grösse"}, TER ${k.ter != null ? num(k.ter, 2) + " %" : "keine Daten"}: ${esc(k.grund)})`).join("; ")}.</p>` : ""}</div>`).join("")}`;
    const out2 = `
      <div class="card white"><h3>Nur ETFs</h3>${trancheHtml(c, "2")}
      <p style="font-size:14px">Das ganze Vermögen im Modell über ${c.etfRows.filter((r) => r.w > 0.05).length + c.satRows2.length} liquide, günstige ETFs an der SIX. Gewichtete TER: <b>${num(c.terGes, 2)} %</b> pro Jahr.</p>
      <p class="src">Auswahl je Baustein: aktive Linie aus dem ETF-Universum (justETF, abgerufen 06.12.2026, übernommen aus Advisor Bae), Fondsgrösse ≥ 300 Mio. CHF, dann tiefste TER, bei Gleichstand CHF-Handelslinie und grösserer Fonds. Themen-ETFs: SIX-kotiert, Fondsgrösse ≥ 200 Mio. CHF, ISIN, TER und Grösse laut justETF (${esc(thE.stand ? thE.stand.split("-").reverse().join(".") : "")}). Handelbarkeit: ${hb.stand ? `Swissquote laut öffentlicher ETF-Liste vom ${datum(hb.stand)} geprüft; Saxo ist ohne Login nicht prüfbar (SIX-kotierte ETFs sind dort üblich, aber nicht bestätigt)` : "nicht geprüft"}. ETFs ohne CHF-Linie werden in Fremdwährung gekauft: Wechselkosten der Bank beachten.</p></div>
      <div class="tlist" style="margin-top:12px">${c.etfRows.filter((r) => r.w > 0.05).map((r) => etfRow(r, c.B)).join("")}
      ${c.ak.liq ? `<div class="etf-row"><div><b style="color:var(--ink)">Liquidität</b><div style="font-size:13px">Konto in CHF</div></div><div class="w">${num(c.ak.liq, 1)} %<div style="font:500 12px var(--b);color:var(--muted)">${c.B ? chf((c.B * c.ak.liq) / 100) : ""}</div></div></div>` : ""}</div>${sat2}`;
    return st.out === "1" ? out1 : out2;
  };

  const htmlMethode = (c) => {
    const er = haus.erwarteteRenditen.regionen;
    return `<p><b>1. Neutraler Anker:</b> Indexgewichte des MSCI ACWI (${esc(haus.marktGewichte.stand)}; ${esc(haus.marktGewichte.quelle)}): ${["usa", "europa", "schweiz", "japan", "em"].map((r) => `${REG_NAME[r]} ${num(haus.marktGewichte.gewichte[r], 2)} %`).join(", ")}. Zuordnung der Titel nach MSCI-Länderklassifikation (Kanada, Australien, Singapur, Hongkong, Israel = übrige Industrieländer).</p>
          <p><b>2. Konsens-Tilt:</b> Mittel der 10-Jahres-Renditeerwartungen von ${[...new Set(Object.values(er).flatMap((x) => x.werte.map((v) => v.haus)))].map(esc).join(", ")}. ${esc(haus.modell.tiltHinweis)} Ergebnis: ${["usa", "europa", "japan", "em"].map((r) => `${REG_NAME[r]} ×${num(c.tilt[r], 2)}`).join(", ")}.</p>
          <p><b>3. Heimmarkt:</b> ${esc(haus.modell.schweizHinweis)}</p>
          <p><b>4. Profil:</b> Risikoprofil aus Ziel (35 %), Reaktion auf Verluste (40 %) und Horizont (25 %); die Erfahrung zählt nicht. ${esc(haus.modell.aktienquote.hinweis)} Horizont-Obergrenze für «${esc(p.hKey)}»: ${haus.modell.horizontKappe[p.hKey]} %. ${esc(haus.modell.gold.hinweis)}</p>
          ${c.regionenModus === "sicht" ? `<p><b>${esc(sicht.name)}:</b> ${esc(haus.markusSicht.hinweis)} Aktuelle Regionen-Faktoren: ${regs.map((r) => `${REG_NAME[r]} ×${num(sicht.regionFaktoren[r], 1)}`).join(", ")}.</p>` : ""}
          ${c.sat.aktiv ? `<p><b>5. Megathemen-Satellit:</b> ${num(c.sat.anteil, 0)} % des Vermögens (höchstens die Aktienquote), verteilt nach deinen Gewichten auf ${c.sat.themen.map((x) => `${esc(x.name)} ×${num(x.gewicht, 1)}`).join(", ")}. Der Rest der Aktien wird wie oben auf Regionen verteilt.</p>` : ""}
          <p class="src">${esc(haus.herkunft)} ${esc(haus.erwarteteRenditen.hinweis)}</p>`;
  };

  // Megathemen-Auswahl: ein Block für Auswahl, Gewicht und Satelliten-Anteil (ersetzt die früheren Themen-Regler in «Markus' Sicht»)
  const thLabel = (x, c) => `×${num(x.gewicht, 1)} · ${num(x.share, 1)} % des Vermögens${c.B ? " (" + chf((c.B * x.share) / 100) + ")" : ""}`;
  const htmlThemen = (c) => {
    const sat = c.sat, anzahl = Object.keys(wahl.aktiv).length;
    const begrenzt = anzahl > 0 && sat.gewollt > c.ak.aktien;
    const karten = sortThemen(idx.themen).map((th) => {
      const on = wahl.aktiv[th.id] != null, m = thE.themen[th.id] || {}, e = m.etf ? etfs.find((x) => x.id === m.etf) : null;
      const bereit = th.status === "vollstaendig";
      const x = sat.themen.find((y) => y.id === th.id);
      const etfTxt = e ? (m.passung === "passend" ? "ETF " : "ETF teilweise ") + e.ticker : "kein ETF";
      return `<div class="tx${on ? " on" : ""}" style="--c:${th.farbe || "#6B4DFF"}">
        <button type="button" class="tx-btn" data-tx="${th.id}" aria-pressed="${on}" ${bereit ? "" : "disabled"}>
          <span class="tx-ic" aria-hidden="true">${icon(th.icon)}</span><span class="tx-n">${esc(th.name)}</span>
          <span class="tx-etf ${e ? (m.passung === "passend" ? "ok" : "teil") : "none"}" title="${esc(m.hinweis || (bereit ? "" : "Folgt bald"))}">${bereit ? esc(etfTxt) : "folgt bald"}</span></button>
        ${on && x ? `<div class="tx-w"><label for="txw-${th.id}"><span>Gewicht</span><b id="txl-${th.id}">${esc(thLabel(x, c))}</b></label>
          <input type="range" id="txw-${th.id}" data-txw="${th.id}" min="${GEWICHT_MIN}" max="${GEWICHT_MAX}" step="${GEWICHT_STEP}" value="${wahl.aktiv[th.id]}" aria-valuetext="${esc(thLabel(x, c))}"></div>` : ""}
      </div>`;
    }).join("");
    return `<label class="field" style="margin:4px 0 12px"><span class="row"><span>Anteil des Satelliten am Gesamtvermögen</span><b id="txav">${num(wahl.anteil, 0)} %</b></span>
        <input type="range" min="${ANTEIL_MIN}" max="${ANTEIL_MAX}" step="${ANTEIL_STEP}" value="${wahl.anteil}" id="txa" aria-describedby="txav txhint"></label>
      <p class="src" id="txhint" style="margin:-6px 0 12px">${anzahl ? `${anzahl} ${anzahl === 1 ? "Thema" : "Themen"} gewählt${begrenzt ? ` · begrenzt auf die Aktienquote (${num(c.ak.aktien, 0)} %)` : ""}${c.B ? ` · ${chf((c.B * sat.anteil) / 100)}` : ""}.` : "Noch kein Thema gewählt: Das Modell besteht aus Regionen-Kern und allgemeinen Einzeltiteln. Wähle Themen aus, um sie ins Modell aufzunehmen."}</p>
      <div class="tx-grid" id="tx-grid" role="group" aria-label="Megathemen wählen">${karten}</div>
      <div class="sicht-actions"><button type="button" class="btn ghost small" id="tx-reset" ${anzahl ? "" : "disabled"}>Auswahl leeren</button></div>`;
  };

  const htmlSicht = (c) => {
    const std = istStandard(sicht, haus, []);
    const modus = regionenModus(st);
    const neutralF = regs.every((r) => Math.abs((sicht.regionFaktoren[r] ?? 1) - 1) < 1e-6);
    const slidersReg = regs.map((r) => `<div class="fsrow"><div class="fs-top"><span>${esc(REG_NAME[r])}</span><b id="lab-reg-${r}">${esc(faktorText(sicht.regionFaktoren[r], num))}</b></div>
      ${REG_HINT[r] ? `<div class="fs-sub">${esc(REG_HINT[r])}</div>` : ""}
      <input type="range" min="${FAKTOR_MIN}" max="${FAKTOR_MAX}" step="${FAKTOR_STEP}" value="${sicht.regionFaktoren[r]}" id="fak-reg-${r}" data-reg="${r}" aria-label="Regionsfaktor ${esc(REG_NAME[r])}" aria-valuetext="${esc(faktorText(sicht.regionFaktoren[r], num))}"></div>`).join("");
    return `<div class="sicht-box" id="sicht-box">
      <p class="lead" id="sicht-h">Neutral nutzt die Indexgewichte. Oder gewichte selbst: 0 = ganz raus, 1 = unverändert, 3 = dreifach. «${esc(sicht.name)}» ist eine Voreinstellung (Europa stark unter-, Japan übergewichtet). Gilt auch für den Vergleich in «Portfolio».</p>
      <div class="chips" role="group" aria-label="Voreinstellung der Regionengewichtung" style="margin-bottom:12px">
        <button type="button" class="chip" data-regpreset="neutral" aria-pressed="${modus === "neutral"}">Neutral (Indexgewichte)</button>
        <button type="button" class="chip" data-regpreset="sicht" aria-pressed="${modus === "sicht"}">${esc(sicht.name)}</button>
      </div>
      ${modus === "neutral" && !neutralF ? `<p class="src" id="reg-neutral-hinweis">Die Regler unten zeigen die gespeicherte persönliche Sicht; solange «Neutral» gewählt ist, wirken alle Faktoren ×1.</p>` : ""}
      <label class="field" style="margin:4px 0 14px">Name deiner Gewichtung (optional)<input type="text" id="sicht-name" maxlength="60" value="${esc(sicht.name)}" placeholder="z. B. Markus' Sicht"></label>
      <div class="fsgrid" id="sicht-regionen">${slidersReg}</div>
      <p class="src" style="margin:6px 0 0">Faktor 0 schliesst Titel dieser Region auch bei den Megathemen aus. <button type="button" class="linkbtn" id="to-themen">Zu den Megathemen</button></p>
      <div class="sicht-actions"><button type="button" class="btn ghost small" id="sicht-reset" ${std ? "disabled" : ""}>«${esc(standardSicht(haus, []).name)}» wiederherstellen</button></div>
    </div>`;
  };

  // ---------------------------------------------------------- 2.0: Start = Modellportfolio auf einen Blick, Einstellungen im Sheet «Anpassen»
  const $ = (s) => document.querySelector(s);
  const posListe = (c) => (st.out === "1" ? c.pos1 : c.pos2).filter((x) => x.w > 0.05);
  const posAnzahl = (c) => posListe(c).filter((x) => x.typ !== "konto" && x.klasse !== "liq").length;
  const einstellungen = (c) => {
    const nTh = Object.keys(wahl.aktiv).length;
    return [
      st.out === "1" ? `Mit Einzeltiteln (${num(c.et, 0)} % der Aktien)` : "Nur ETFs",
      regionenModus(st) === "sicht" ? `Regionen: ${sicht.name}` : "Regionen neutral",
      nTh ? `${nTh} ${nTh === 1 ? "Megathema" : "Megathemen"} · ${num(c.sat.anteil, 0)} %` : "Ohne Megathemen",
      st.betrag ? chf(st.betrag) : "Ohne Betrag",
      `Tranche ab ${chf(st.minTrancheChf ?? MIN_TRANCHE_STD)}`,
    ];
  };
  // Live-Vorschau im Sheet: Aktien nach Regionen (Abweichung zum neutralen Modell) und Eckwerte der Umsetzung
  const htmlMini = (c) => {
    const n = posAnzahl(c);
    const bar = regs.map((r) => `<i style="width:${c.w[r]}%;background:${REG_FARBE[r]}"></i>`).join("");
    const leg = regs.map((r) => { const d = c.w[r] - c.hausW[r]; return `<span style="--c:${REG_FARBE[r]}"><i></i>${REG_NAME[r]} <b>${num(c.w[r], 0)} %</b>${Math.abs(d) >= 0.5 ? `<small class="delta ${d > 0 ? "up" : "down"}">${d > 0 ? "+" : "−"}${num(Math.abs(d), 0)}</small>` : ""}</span>`; }).join("");
    return `<p class="apv-t">Vorschau · Aktien ${num(c.ak.aktien, 0)} % nach Regionen</p>
      <div class="apv-bar" aria-hidden="true">${bar}</div>
      <div class="apv-leg">${leg}</div>
      <p class="apv-k"><b>${n}</b> Positionen · ${st.out === "1" ? `${c.aus.titel.length + c.sat.themen.filter((x) => x.out1 === "titel").reduce((k, x) => k + x.titel.length, 0)} Einzeltitel` : `TER ${num(c.terGes, 2)} %`}${c.sat.aktiv ? ` · Megathemen ${num(st.out === "1" ? c.sat.platziert1 : c.sat.platziert2, 1)} %` : ""}${c.tranche?.betrag > 0 ? ` · ab ${chf(c.tranche.minChf)} je Position` : ""}</p>`;
  };

  let R = null; // Körper des Sheets «Anpassen»
  const offen = new Set(["umsetzung"]);
  const save = () => store.set("ergebnisOpt", st);
  let seiteT = null;
  const seiteBald = () => { clearTimeout(seiteT); seiteT = setTimeout(() => seite(false), 160); };

  const patchAlloc = ({ ohneSicht = false } = {}) => {
    if (!ohneSicht) sichtSpeichern(sicht);
    const c = compute();
    c.sat.themen.forEach((x) => { const lab = $("#txl-" + x.id); if (lab) lab.textContent = thLabel(x, c); const inp = $("#txw-" + x.id); if (inp) inp.setAttribute("aria-valuetext", thLabel(x, c)); });
    const hint = $("#txhint"); if (hint && Object.keys(wahl.aktiv).length) hint.textContent = `${Object.keys(wahl.aktiv).length} ${Object.keys(wahl.aktiv).length === 1 ? "Thema" : "Themen"} gewählt${wahl.anteil > c.ak.aktien ? ` · begrenzt auf die Aktienquote (${num(c.ak.aktien, 0)} %)` : ""}${c.B ? ` · ${chf((c.B * c.sat.anteil) / 100)}` : ""}.`;
    const vp = $("#ap-vorschau"); if (vp) vp.innerHTML = htmlMini(c);
    const vs = $("#sicht-vorschau"); if (vs) vs.innerHTML = htmlVorschau(c);
    const rst = $("#sicht-reset"); if (rst) rst.disabled = istStandard(sicht, haus, []);
    abschnittTexte(c);
    seiteBald();
  };
  const abschnittTexte = (c) => {
    const e = einstellungen(c);
    const set1 = (id, t) => { const n = $("#ap-" + id + "-s"); if (n) n.textContent = t; };
    set1("umsetzung", e[0]); set1("betrag", `${e[3]} · ${e[4]}`); set1("regionen", `${e[1]} · Schweiz ${num(st.schweiz, 0)} %`); set1("themen", e[2]);
  };

  const abschnitt = (id, titel, inhalt, domId = "ap-" + id) => `<details class="acc-i" id="${domId}" data-ab="${id}"${offen.has(id) ? " open" : ""}><summary><span class="acc-t"><b>${titel}</b><small id="ap-${id}-s"></small></span></summary><div class="acc-b">${inhalt}</div></details>`;
  const sheetHtml = (c) => `<div class="ap-vorschau" id="ap-vorschau">${htmlMini(c)}</div>
    ${abschnitt("umsetzung", "Umsetzung", `<div class="seg2" role="radiogroup" aria-label="Umsetzung">
        <button type="button" role="radio" data-out="1" aria-checked="${st.out === "1"}"><b>Mit Einzeltiteln</b><small>ETF-Kern plus ausgewählte Aktien</small></button>
        <button type="button" role="radio" data-out="2" aria-checked="${st.out === "2"}"><b>Nur ETFs</b><small>günstig und breit, an der SIX</small></button></div>
      ${st.out === "1" ? `<label class="field" style="margin:14px 0 4px"><span class="row"><span>Anteil Einzeltitel an den Aktien</span><b id="etv">${num(c.et, 0)} %</b></span><input type="range" min="0" max="80" step="5" value="${c.et}" id="etr" aria-describedby="etv"></label>
      <p class="src">Rest bleibt im ETF-Kern. Jede Einzelposition ist mindestens ${MIN_POSITION} % des Vermögens.</p>` : ""}`)}
    ${abschnitt("betrag", "Betrag und Mindesttranche", `<label class="field">Anlagebetrag in CHF (optional)<input type="text" inputmode="numeric" id="betrag" value="${st.betrag ? num(st.betrag, 0) : ""}" placeholder="z. B. 100’000"></label>
      <label class="field" style="margin-top:10px">Mindesttranche je Position in CHF<input type="text" inputmode="numeric" id="tranche" value="${num(st.minTrancheChf ?? MIN_TRANCHE_STD, 0)}" placeholder="z. B. 5’000"></label>
      <p class="src" style="margin:6px 0 0">Kleinere Positionen fallen weg; ihr Gewicht geht an die übrigen derselben Anlageklasse. Wirkt, sobald ein Betrag eingetragen ist.</p>`)}
    ${abschnitt("regionen", "Regionen", `${htmlSicht(c)}
      <label class="field" style="margin-top:14px"><span class="row"><span>Heimmarkt Schweiz (Anteil an den Aktien)</span><b id="chv">${num(st.schweiz, 0)} %</b></span><input type="range" min="0" max="60" step="5" value="${st.schweiz}" id="chr" aria-describedby="chv"></label>`)}
    ${abschnitt("themen", "Megathemen", `<p class="src" style="margin:0 0 10px">Thema antippen, mit dem Regler gewichten. Daraus entsteht ein Satellit: mit Einzeltiteln reine Themenwerte, nur ETFs passende Themen-ETFs.</p><div id="themen-box">${htmlThemen(c)}</div>`, "themen-sec")}
    <div class="ap-fuss"><button type="button" class="btn block" data-sheet-zu>Fertig</button></div>`;

  const sheetRender = (fokusSel) => {
    if (!R) return;
    const sc = R.scrollTop;
    const c = compute();
    R.innerHTML = sheetHtml(c);
    abschnittTexte(c);
    bindSheet();
    R.scrollTop = sc;
    if (fokusSel) { const n = R.querySelector(fokusSel); if (n) n.focus({ preventScroll: true }); }
  };
  const anpassen = (ab) => {
    if (ab) offen.add(ab);
    const sh = sheet({ titel: "Anpassen", id: "anpassen", onClose: () => { R = null; seite(false); } });
    R = sh.body;
    sheetRender();
    if (ab) { const d = R.querySelector(`[data-ab="${ab}"]`); if (d) setTimeout(() => d.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" }), 60); }
  };

  const bindSheet = () => {
    R.querySelectorAll("details[data-ab]").forEach((d) => d.addEventListener("toggle", () => { if (d.open) offen.add(d.dataset.ab); else offen.delete(d.dataset.ab); }));
    R.querySelectorAll("[data-out]").forEach((b) => b.addEventListener("click", () => { st.out = b.dataset.out; save(); sheetRender(`[data-out="${st.out}"]`); seiteBald(); }));
    const etr = R.querySelector("#etr");
    if (etr) {
      etr.addEventListener("input", (e) => (R.querySelector("#etv").textContent = e.target.value + " %"));
      etr.addEventListener("change", (e) => { st.et = +e.target.value; save(); sheetRender("#etr"); seiteBald(); });
    }
    R.querySelector("#betrag").addEventListener("change", (e) => { st.betrag = parseInt(e.target.value.replace(/\D/g, "")) || 0; save(); sheetRender("#tranche"); seiteBald(); });
    R.querySelector("#tranche").addEventListener("change", (e) => { st.minTrancheChf = clampTranche(e.target.value === "" ? MIN_TRANCHE_STD : e.target.value); save(); sheetRender("#tranche"); seiteBald(); });
    R.querySelector("#chr").addEventListener("input", (e) => { R.querySelector("#chv").textContent = e.target.value + " %"; });
    R.querySelector("#chr").addEventListener("change", (e) => { st.schweiz = +e.target.value; save(); sheetRender("#chr"); seiteBald(); });
    R.querySelectorAll("[data-regpreset]").forEach((b) => b.addEventListener("click", () => {
      st.regionen = b.dataset.regpreset; st.markus = st.regionen === "sicht"; save();
      if (st.regionen === "sicht") toastBadges(sichtBuchen(fertig.map((x) => x.id)));
      sheetRender(`[data-regpreset="${st.regionen}"]`); seiteBald();
      toast(st.regionen === "sicht" ? `Regionen: ${sicht.name}` : "Regionen: neutral (Indexgewichte)");
    }));
    const nameEl = R.querySelector("#sicht-name");
    if (nameEl) nameEl.addEventListener("change", (e) => {
      sicht.name = (e.target.value || "").trim().slice(0, 60) || standardSicht(haus, []).name;
      e.target.value = sicht.name; sichtSpeichern(sicht);
      const pb = R.querySelector("[data-regpreset=sicht]"); if (pb) pb.textContent = sicht.name;
      abschnittTexte(compute()); seiteBald();
    });
    R.querySelectorAll("[data-reg]").forEach((el) => el.addEventListener("input", (e) => {
      const r = e.target.dataset.reg;
      sicht.regionFaktoren[r] = clampFaktor(e.target.value);
      if (regionenModus(st) === "neutral") { st.regionen = "sicht"; st.markus = true; save(); R.querySelectorAll("[data-regpreset]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.regpreset === "sicht"))); R.querySelector("#reg-neutral-hinweis")?.remove(); }
      const txt = faktorText(sicht.regionFaktoren[r], num);
      const lab = R.querySelector("#lab-reg-" + r); if (lab) lab.textContent = txt;
      e.target.setAttribute("aria-valuetext", txt);
      patchAlloc();
    }));
    const rst = R.querySelector("#sicht-reset");
    if (rst) rst.addEventListener("click", () => { sicht = sichtZuruecksetzen(haus, []); st.regionen = "sicht"; st.markus = true; save(); sheetRender("#sicht-reset"); seiteBald(); toast("Voreinstellung wiederhergestellt"); });
    const toT = R.querySelector("#to-themen");
    if (toT) toT.addEventListener("click", () => { const d = R.querySelector("#themen-sec"); if (d) { d.open = true; d.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }); } });
    bindThemen();
  };

  const bindThemen = () => {
    const box = $("#themen-box");
    if (!box) return;
    const speichern = () => wahlSpeichern(store, wahl);
    box.querySelectorAll("[data-tx]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.tx;
      if (wahl.aktiv[id] != null) delete wahl.aktiv[id]; else wahl.aktiv[id] = 1;
      speichern();
      box.innerHTML = htmlThemen(compute());
      bindThemen();
      patchAlloc({ ohneSicht: true });
      const n = box.querySelector(`[data-tx="${id}"]`); if (n) n.focus();
      if (wahl.aktiv[id] != null) { const m = thE.themen[id]; if (m && !m.etf) toast(themenName(id) + ": kein Themen-ETF, nur mit Einzeltiteln"); else toast(themenName(id) + " aufgenommen"); }
    }));
    box.querySelectorAll("[data-txw]").forEach((el) => el.addEventListener("input", (e) => {
      wahl.aktiv[e.target.dataset.txw] = clampGewicht(e.target.value);
      speichern(); patchAlloc({ ohneSicht: true });
    }));
    const a = box.querySelector("#txa");
    if (a) a.addEventListener("input", (e) => {
      wahl.anteil = clampAnteil(e.target.value);
      box.querySelector("#txav").textContent = num(wahl.anteil, 0) + " %";
      speichern(); patchAlloc({ ohneSicht: true });
    });
    const r = box.querySelector("#tx-reset");
    if (r) r.addEventListener("click", () => { wahl.aktiv = {}; speichern(); box.innerHTML = htmlThemen(compute()); bindThemen(); patchAlloc({ ohneSicht: true }); toast("Megathemen-Auswahl geleert"); });
  };

  const pfEigen = store.get("portfolio");
  const hatPf = !!(pfEigen && (pfEigen.positionen || []).length);
  const seite = (anim = true) => {
    const c = compute();
    const offenSeite = new Set([...main.querySelectorAll("details[data-acc][open]")].map((d) => d.dataset.acc));
    const y = window.scrollY;
    const e = einstellungen(c);
    const n = posAnzahl(c);
    const acc = (id, titel, sub, inhalt, domId) => `<details class="acc-i" data-acc="${id}" id="${domId || "acc-" + id}"${offenSeite.has(id) ? " open" : ""}><summary><span class="acc-t"><b>${titel}</b>${sub ? `<small>${sub}</small>` : ""}</span></summary><div class="acc-b">${inhalt}</div></details>`;
    const html = `<div class="wrap eng">
      <section class="m-hero reveal" aria-labelledby="h1">
        <a class="profil-chip" href="#/profil"><span class="av-s" aria-hidden="true">${icon(p.persona.icon)}</span><span>Typ «${esc(p.persona.name)}» · Risiko ${p.risiko} von 100</span>${icon("chevron")}</a>
        <h1 id="h1">Dein Modellportfolio</h1>
        <p class="m-lead">${num(c.ak.aktien, 0)} % Aktien${c.ak.obli ? `, ${num(c.ak.obli, 0)} % Obligationen` : ""}${c.ak.gold ? `, ${num(c.ak.gold, 0)} % Gold` : ""}${c.ak.liq ? `, ${num(c.ak.liq, 0)} % Liquidität` : ""}. ${st.out === "1" ? "Umgesetzt mit ETFs und Einzeltiteln." : "Umgesetzt nur mit ETFs."}</p>
        <div class="donut-wrap">${donut(c.parts, "Aktien:" + num(c.ak.aktien, 0) + " %")}
          <div class="alloc">${c.parts.map((x) => `<div class="arow" style="--c:${x.c}"><i></i><span>${x.n}</span><b>${num(x.w, 0)} %${c.B ? `<small class="amt">${chf((c.B * x.w) / 100)}</small>` : ""}</b></div>`).join("")}</div></div>
        <div class="einst" aria-label="Aktuelle Einstellungen">${e.map((x) => `<span>${esc(x)}</span>`).join("")}</div>
        <button type="button" class="btn ghost block" id="anpassen-btn">${icon("regler")} Anpassen</button>
      </section>
      <section class="next reveal" aria-labelledby="h-next">
        <p class="eyebrow">Nächster Schritt</p>
        <h2 id="h-next">${hatPf ? "Dein Portfolio im Vergleich" : "Vergleiche dein eigenes Portfolio"}</h2>
        <p>${hatPf ? "Note, grösste Abweichungen und Hinweise gegenüber diesem Modell." : "Erfasse deine Titel und ETFs – du siehst sofort, wo du vom Modell abweichst."}</p>
        <a class="btn block" data-output3 href="${hatPf ? "#/portfolio/vergleich" : "#/portfolio"}">${hatPf ? "Vergleich ansehen" : "Portfolio erfassen"} ${icon("pfeil")}</a>
      </section>
      <div class="acc reveal">
        ${acc("pos", "Positionen", `${n} Positionen · ${st.out === "1" ? "mit Einzeltiteln" : "nur ETFs"}`, `<div id="out-panel">${htmlOut(c, false)}</div>`)}
        ${acc("grafik", "Grafiken", "Anlageklassen, Währungen, Länder, Branchen, Megathemen", `<div id="charts">${htmlCharts(c, st.out, false)}</div>`)}
        ${acc("reg", "Aktien nach Regionen", e[1], `<div class="regbars" id="regbars">${htmlRegbars(c)}</div>`)}
        ${acc("methode", "So entsteht das Modell", "Indexgewichte, Konsens, Heimmarkt, Profil", `<div id="sicht-methode" style="font-size:14px">${htmlMethode(c)}</div>`)}
      </div>
      ${RISIKO}
      ${htmlFortschrittKurz(idx)}
    </div>${DISCLAIMER}`;
    if (anim) set(html, "Modellportfolio");
    else { main.innerHTML = `<div class="view still">${html}</div>`; window.scrollTo(0, y); }
    main.querySelector("#anpassen-btn").addEventListener("click", () => anpassen());
    main.querySelectorAll("a[data-detail]").forEach((a) => a.addEventListener("click", () => sessionStorage.setItem("startAcc", JSON.stringify([...main.querySelectorAll("details[data-acc][open]")].map((d) => d.dataset.acc)))));
    reveal(main); countUp(main);
  };
  // geöffnete Aufklapper beim Zurückkommen aus einem Detail wiederherstellen
  const merk = sessionStorage.getItem("startAcc");
  seite(true);
  if (merk) { sessionStorage.removeItem("startAcc"); try { JSON.parse(merk).forEach((id) => { const d = main.querySelector(`details[data-acc="${id}"]`); if (d) d.open = true; }); } catch {} }
  if (sessionStorage.getItem("quizJustDone")) {
    sessionStorage.removeItem("quizJustDone");
    const neu = quizBuchen(fertig.map((x) => x.id));
    if (spielAn()) konfetti();
    toast("Profil erstellt – Typ «" + p.persona.name + "»");
    toastBadges(neu);
  }
  if (sessionStorage.getItem("oeffneAnpassen")) { const ab = sessionStorage.getItem("oeffneAnpassen"); sessionStorage.removeItem("oeffneAnpassen"); anpassen(ab === "1" ? null : ab); }
}

// ------------------------------------------------------------ Kurs-Diagramm mit Zeiträumen (Aktie und ETF)
const ZEITRAEUME = ["1M", "6M", "1J", "5J"];
const chipsHtml = () => `<div class="chips" role="group" aria-label="Zeitraum">${ZEITRAEUME.map((r) => `<button class="chip" data-r="${r}" aria-pressed="${r === "1J"}">${r}</button>`).join("")}</div>`;
function bindKurs(sym) {
  let ch = null;
  const draw = async (r) => {
    const box = main.querySelector("#chart");
    try { ch = ch || (await data.chart(sym)); } catch { box.innerHTML = `<p class="nodata">keine Kursdaten</p>`; return; }
    let pts = r === "5J" ? ch.w5 : ch.d1;
    if (r === "1M") pts = ch.d1.slice(-22);
    if (r === "6M") pts = ch.d1.slice(-126);
    lineChart(box, pts, ch.cur);
  };
  main.querySelectorAll("[data-r]").forEach((b) => b.addEventListener("click", () => { main.querySelectorAll("[data-r]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(b.dataset.r); }));
  return draw;
}

// ------------------------------------------------------------ ETF-Detail
const BAUSTEIN_NAME = { welt: "Welt", "welt-acwi": "Welt inkl. Schwellenländer", usa: "USA", europa: "Europa", schweiz: "Schweiz", "schweiz-large": "Schweiz (Large Caps)", "schweiz-mid": "Schweiz (Mid Caps)", japan: "Japan", em: "Schwellenländer", qualitaet: "Qualität", minvol: "Minimale Volatilität", gesundheit: "Gesundheit", technologie: "Technologie", infrastruktur: "Infrastruktur", gold: "Gold", obligationen: "Obligationen CHF", rohstoffe: "Rohstoffe" };
async function viewEtf(ticker, von = "anlage") {
  const [uni, k, etfDet, hb] = await Promise.all([data.etfs(), data.kurse(), data.etfDetails(), data.handelbarkeit()]);
  const e = uni.etfs.find((x) => x.ticker === ticker);
  if (!e) throw new Error("ETF nicht gefunden");
  const d = etfDet.etfs?.[ticker];
  const sym = ticker + ".SW";
  const live = k.werte?.[sym] || {};
  const cur = live.cur || e.sixCcy;
  const rets = { "1M": live.r1m, "1J": live.r1j, "5J": live.r5j };
  const aktienLike = !["gold", "obligationen", "rohstoffe"].includes(e.baustein);
  const z = d ? zusammensetzung([{ w: 100, klasse: "aktien", typ: "etf", e, det: d }]) : null;
  const la = z ? faerben(kuerzen(z.laender, 10)) : [], br = z ? faerben(kuerzen(z.branchen, 10)) : [];
  const handel = (e.six || []).map((x) => `${esc(x.ccy)}: ${esc(x.ticker)}`).join(" · ") || `${esc(e.sixCcy)}: ${esc(e.ticker)}`;
  const zeile = (l, v, s) => `<tr><th scope="row">${l}${s ? `<small>${s}</small>` : ""}</th><td class="v">${v == null || v === "" ? `<span class="nodata">keine Daten</span>` : v}</td></tr>`;
  const zus = !d || (!d.top?.length && !la.length)
    ? `<p class="nodata">${e.baustein === "gold" ? "Physisch hinterlegtes Gold: Es gibt keine Aufteilung nach Ländern oder Branchen." : "Für diesen ETF liegt keine Zusammensetzung vor."}</p>`
    : `${d.top?.length ? `<h3 style="font-size:16px">Grösste Positionen</h3>
        <table class="ftable"><caption class="sr-only">Grösste Positionen</caption><tbody>${d.top.map((t, i) => `<tr><th scope="row">${i + 1}. ${esc(t.name)}</th><td class="v">${num(t.pct, 2)} %</td></tr>`).join("")}</tbody></table>
        <p class="src">Die 10 grössten Positionen machen zusammen ${d.top10Pct != null ? num(d.top10Pct, 1) + " %" : "–"} aus${d.anzahlPositionen ? ` (insgesamt ${num(d.anzahlPositionen, 0)} Positionen)` : ""}.</p>` : ""}
      ${la.length ? `<h3 style="font-size:16px;margin-top:18px">${e.baustein === "obligationen" ? "Länder der Emittenten" : "Länder"}</h3>${balken(la)}` : ""}
      ${br.length ? `<h3 style="font-size:16px;margin-top:18px">${e.baustein === "obligationen" ? "Branchen und Emittenten" : "Branchen"}</h3>${balken(br)}` : ""}
      <p class="src">Quelle: ${esc(d.quelle)}; Stand der Positionen ${esc(d.stand || "–")}, abgerufen ${esc(d.abgerufen)}. «Übrige» = vom Datenanbieter nicht einzeln ausgewiesen. Branchen vereinheitlicht (Näherung: Anbieter gliedern leicht unterschiedlich).</p>`;
  set(`<div class="wrap eng">
    ${fsBar(von === "portfolio" ? "#/portfolio" : "#/", von === "portfolio" ? "Portfolio" : "Modellportfolio", e.ticker)}
    <header class="dhead">
      <div class="kv"><span class="pill dark">ETF</span><span class="pill">${esc(BAUSTEIN_NAME[e.baustein] || e.baustein)}</span><span class="pill">SIX · ${esc(e.ticker)}</span><span class="pill">${esc(e.ertrag)}</span></div>
      <h1 style="font-size:clamp(24px,5vw,40px);margin:6px 0 0">${esc(e.name)}</h1>
      <p style="margin:0;color:var(--muted)">${esc(e.index)} · ${esc(e.anbieter)} · ISIN ${esc(e.isin)}</p>
      <div class="dprice" style="margin-top:8px">${live.p ? `<b>${preis(live.p, cur)}</b>${live.r1t != null ? `<span class="${cls(live.r1t)}">${fpct(live.r1t, 2)} heute</span>` : ""}<span style="font-size:12.5px;color:var(--muted)">Stand ${datum(live.d)}${live.veraltet ? " (veraltet)" : ""}</span>` : `<span class="nodata">keine Kursdaten</span>`}</div>
    </header>
    <div class="tabs fs-tabs" role="tablist" aria-label="ETF">
      ${[["kurs", "Kurs"], ["kennzahlen", "Kennzahlen"], ["zusammensetzung", "Zusammensetzung"]].map(([kk, l], i) => `<button class="tab" role="tab" id="tab-${kk}" aria-controls="p-${kk}" aria-selected="${i === 0}" data-tab="${kk}">${l}</button>`).join("")}
    </div>
    <section class="panel" role="tabpanel" id="p-kurs" aria-labelledby="tab-kurs">
      ${chipsHtml()}
      <div class="chartbox" id="chart"><div class="skeleton" style="height:220px"></div></div>
      <div class="rets">${Object.entries(rets).map(([l, v]) => `<div class="stat"><div class="l">${l.replace("M", " Monat").replace("J", " Jahr").replace("5 Jahr", "5 Jahre")}</div><div class="v ${cls(v)}">${fpct(v)}</div></div>`).join("")}</div>
      <p class="src">${live.lo52 != null ? `52-Wochen-Spanne: ${fmt(live.lo52, 2)} bis ${fmt(live.hi52, 2)} ${esc(cur)}. ` : ""}Quelle: Yahoo Finance Kurshistorie (Linie ${esc(sym)}, ${esc(cur)}), Schlusskurse, Stand ${datum(live.d)}. Renditen in Handelswährung, Ausschüttungen nicht eingerechnet.${live.yahoo ? ` <b>Hinweis:</b> Die SIX-Linie liefert bei Yahoo derzeit keine konsistente Kursreihe. Gezeigt wird deshalb dieselbe Anlage an der Börse ${esc(live.boerse || "")} (${esc(live.yahoo)}, ${esc(cur)}).` : ""}${live.qualitaet ? ` <b>Achtung:</b> ${esc(live.qualitaet)}.` : ""}</p>
    </section>
    <section class="panel" role="tabpanel" id="p-kennzahlen" aria-labelledby="tab-kennzahlen" hidden>
      <table class="ftable"><caption class="sr-only">Kennzahlen</caption><tbody>
        ${zeile("Gesamtkosten (TER)", e.ter != null ? num(e.ter, 2) + " % p.a." : null, "jährliche Verwaltungskosten")}
        ${zeile("Fondsgrösse", e.groesseChfMio ? num(e.groesseChfMio, 0) + " Mio. CHF" : null, e.groesseEurMio ? "entspricht " + num(e.groesseEurMio, 0) + " Mio. EUR" + (e.groesseUnter1Mrd ? " · unter 1 Mrd. CHF" : "") : "")}
        ${zeile("Replikation", esc(e.replikation), "wie der Index nachgebildet wird")}
        ${zeile("Ertragsverwendung", esc(e.ertrag), "thesaurierend = Erträge werden wieder angelegt")}
        ${zeile("Währung des Fonds", esc(e.fondswhg) + (e.waehrungsgesichert ? " · gegen CHF abgesichert" : ""), "")}
        ${zeile("SIX-Ticker und Handelswährung", handel, "")}
        ${zeile("ISIN", esc(e.isin), "")}
        ${zeile("Domizil", esc(e.domizil), "Irland oder Schweiz sind steuerlich meist günstig")}
        ${zeile("Index", esc(e.index), "")}
        ${zeile("Anbieter", esc(e.anbieter), "")}
        ${zeile("Swissquote", hb.etfs?.[ticker] ? esc(hb.etfs[ticker].swissquote) + (hb.etfs[ticker].swissquoteLinien?.length ? " · " + esc(hb.etfs[ticker].swissquoteLinien.join(", ")) : "") : "nicht geprüft", hb.stand ? `öffentliche Swissquote-ETF-Liste, Stand ${datum(hb.stand)}` : "")}
        ${zeile("Saxo", "nicht geprüft", "ohne Login nicht prüfbar; SIX-kotierte ETFs sind dort üblich – vor dem Kauf in der Handelsmaske bestätigen")}
        ${zeile("Wechselkosten", (e.six || []).some((x) => x.ccy === "CHF") || e.sixCcy === "CHF" ? "CHF-Linie vorhanden: Kauf ohne Währungswechsel möglich" : "keine CHF-Linie: Kauf in Fremdwährung, die Bank verlangt in der Regel einen Wechselkurszuschlag", "")}
      </tbody></table>
      ${e.hinweis ? `<p class="notice" style="margin-top:12px">${esc(e.hinweis)}</p>` : ""}
      <p class="src">Quelle: ${esc(e.quelle)}${e.groesseChfHinweis ? ". " + esc(e.groesseChfHinweis) : ""}</p>
    </section>
    <section class="panel" role="tabpanel" id="p-zusammensetzung" aria-labelledby="tab-zusammensetzung" hidden>${zus}</section>
  </div>${DISCLAIMER}`, e.name);
  const tabs = [...main.querySelectorAll("[data-tab]")];
  const draw = bindKurs(sym);
  const showTab = (btn) => {
    tabs.forEach((b) => { const on = b === btn; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; main.querySelector("#p-" + b.dataset.tab).hidden = !on; });
    if (btn.dataset.tab === "kurs") draw("1J");
    reveal(main);
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => showTab(b));
    b.addEventListener("keydown", (ev) => { if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { const n = tabs[(i + (ev.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); showTab(n); } });
  });
  draw("1J");
}

// ------------------------------------------------------------ Mehr: Profil, Daten sichern, Darstellung, Rechtliches
async function viewMehr() {
  const idx = await data.index();
  const gp = profilLaden();
  const zeile = (href, titel, sub, ic) => `<a class="m-row" href="${href}"><span class="m-ic" aria-hidden="true">${icon(ic)}</span><span class="acc-t"><b>${titel}</b>${sub ? `<small>${sub}</small>` : ""}</span>${icon("chevron")}</a>`;
  set(`<div class="wrap eng"><section class="sec" style="padding-top:18px">
    <h1>Mehr</h1>
    <div class="m-list">
      ${gp ? zeile("#/profil", "Mein Profil", `Typ «${esc(gp.abgeleitet.persona.name)}» · Antworten ändern`, gp.abgeleitet.persona.icon) : zeile("#/profil/quiz", "Profil bestimmen", "5 Fragen, eine Minute", "genius")}
    </div>
    <h2 class="m-h" id="sicherung">Daten sichern</h2>
    <div class="card white m-card">
      <p>Profil, Einstellungen, Megathemen-Auswahl und dein Portfolio liegen nur in diesem Browser. Mit dem Export entsteht eine Datei, die du hier wieder importierst – auch auf einem anderen Gerät.</p>
      <div class="m-btns"><button class="btn" type="button" id="export">Exportieren</button><label class="btn ghost filebtn">Importieren<input type="file" id="import" accept="application/json,.json" class="sr-only"></label></div>
      <p class="src" id="import-status" aria-live="polite"></p>
    </div>
    <h2 class="m-h">Darstellung</h2>
    <div class="card white m-card">
      <label class="switch"><input type="checkbox" id="spiel" ${spielAn() ? "checked" : ""}><span><b style="color:var(--ink)">Fortschritt und Abzeichen</b><br><small style="color:var(--muted)">Stufen, Serie und Abzeichen, dezent eingeblendet. Aus = rein sachlich.</small></span></label>
      ${spielAn() ? `<div id="fortschritt" style="margin-top:14px">${htmlFortschritt(idx)}</div>` : ""}
    </div>
    <h2 class="m-h">Über die App</h2>
    <div class="m-list">
      ${zeile("#/info", "Methodik und Quellen", "Wie Modell, Scores und Signale entstehen", "buch")}
      ${zeile("#/datenschutz", "Datenschutz", "Was wo gespeichert wird", "schloss")}
      ${zeile("#/impressum", "Impressum", "Verantwortlich, Haftung", "info")}
    </div>
    <details class="acc-i" style="margin-top:18px"><summary><span class="acc-t"><b>Zurücksetzen</b><small>Profil, Regionen-Sicht oder Fortschritt löschen</small></span></summary><div class="acc-b m-btns">
      <button class="btn ghost small" id="reset">Profil löschen</button><button class="btn ghost small" id="reset-sicht">Regionen-Sicht zurücksetzen</button><button class="btn ghost small" id="reset-xp">Fortschritt löschen</button></div></details>
    <p class="src" style="margin-top:18px">Version ${esc(CONFIG.version)}</p>
  </section></div>${DISCLAIMER}`, "Mehr");
  main.querySelector("#reset").addEventListener("click", () => { if (!window.confirm("Profil auf diesem Gerät löschen?")) return; profilLoeschen(); toast("Profil gelöscht"); viewMehr(); });
  main.querySelector("#reset-sicht").addEventListener("click", () => { store.del("sicht"); toast("Regionen-Sicht zurückgesetzt"); });
  main.querySelector("#reset-xp").addEventListener("click", () => { fortschrittLoeschen(); toast("Fortschritt gelöscht"); });
  main.querySelector("#spiel").addEventListener("change", (e) => { spielSetzen(e.target.checked); toast(e.target.checked ? "Fortschritt und Abzeichen eingeblendet" : "Spielelemente ausgeblendet"); const y = window.scrollY; viewMehr().then(() => { window.scrollTo(0, y); main.querySelector("#spiel")?.focus(); }); });
  main.querySelector("#export").addEventListener("click", () => { exportDatei(); toast("Datei gespeichert"); });
  main.querySelector("#import").addEventListener("change", async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const st = main.querySelector("#import-status");
    try { const r = importDatei(await f.text()); st.textContent = `Importiert: ${r.join(", ")}.`; toast("Import abgeschlossen"); }
    catch (err) { st.textContent = "Import fehlgeschlagen: " + err.message; }
    e.target.value = "";
  });
}

// ------------------------------------------------------------ Info
async function viewInfo() {
  const [idx, kurse] = await Promise.all([data.index(), data.kurse()]);
  set(`<div class="wrap eng"><a class="back" href="#/mehr">${icon("zurueck")} Mehr</a><section class="sec legal" style="padding-top:6px">
    <h1>Methodik, Quellen und Grenzen</h1>
    <h2 style="font-size:20px;margin-top:24px">Aktualität</h2>
    <p>Kurse: an Börsentagen täglich (letzter Lauf ${datum(kurse.stand)}). Analysen, Kategorien, Kursziele, Medienberichte und X-Posts: wöchentlich am Montag (letzter Lauf ${datum(idx.stand)}${veraltetTage(idx.stand) > 9 ? ", <b>älter als eine Woche</b>" : ""}). Das Analysten-Potenzial rechnet die App bei jeder Anzeige mit dem Tageskurs neu.</p>
    <h2 style="font-size:20px;margin-top:24px">Modellportfolio</h2>
    <p>Neutral hergeleitet: Indexgewichte des MSCI ACWI als Anker, leicht geneigt nach den Langfrist-Renditeerwartungen grosser Häuser (Research Affiliates, Vanguard, J.P. Morgan, BlackRock), plus Heimmarkt Schweiz. Das Risikoprofil (Ziel, Verlust-Reaktion, Horizont – nicht die Erfahrung) bestimmt Aktienquote, Obligationen, Gold und Liquidität. Einzeltitel-Positionen sind mindestens ${MIN_POSITION} % des Vermögens gross. Zusätzlich gilt eine einstellbare Mindesttranche in CHF (Standard ${MIN_TRANCHE_STD}): Positionen darunter entfallen, ihr Gewicht geht proportional an die übrigen Positionen derselben Anlageklasse. Die Regionengewichtung des Aktienteils (neutral oder «Markus' Sicht» als Voreinstellung, pro Region anpassbar) gilt für Einzeltitel und ETFs gleichermassen. «Markus' Sicht» ist eine zuschaltbare, persönliche Variante (Standard: Europa stark unter-, Japan übergewichtet) und lässt sich pro Region anpassen. Referenzwährung CHF. Das Modellportfolio ist eine schematische Information, keine persönliche Empfehlung.</p>
    <h2 style="font-size:20px;margin-top:24px">Megathemen</h2>
    <p>${idx.themen.length} Megathemen in einer gemeinsamen Liste, pro Thema ein Kandidaten-Pool mit redaktioneller Einordnung der thematischen Reinheit (rein / starker Bezug / breiter Profiteur). Rollen im Thema, wöchentlich nach festen Regeln: <b>Leader</b> = grösster Börsenwert, zuerst reine Themenwerte; <b>Rising Stars</b> = kleinere Titel mit stärkstem Wachstum und Momentum; <b>Kursverlierer</b> = schwächste 1-Jahres-Kursentwicklung, getrennt in «Schwaches Profil» und «Erholungskriterien erfüllt»; <b>Schweizer Titel</b> = SIX-kotiert, nach Reinheit und Börsenwert. Titel, die nur breit passen, erscheinen in höchstens zwei Themen.</p>
    <p><b>Score und Gesamtsignal</b> sind themenübergreifend: Perzentile im Gesamtuniversum aller Pool-Titel (Bewertung, Qualität, Wachstum, Bilanz, Momentum, Analysten). Ein Titel hat deshalb in jedem Thema dasselbe Signal (Positiv ≥ 60, Neutral 40–59, Vorsicht < 40); nur seine Rolle im Thema kann sich unterscheiden. Ausreisser (z. B. Margen über ±100 %) und fehlende Werte stehen als «nicht aussagekräftig» bzw. «keine Daten» und zählen nicht. Analysten-Potenzial erst ab ${MIN_ANALYSTEN} Analysten, Extremwerte sind markiert.</p>
    <h2 style="font-size:20px;margin-top:24px">Quellen</h2>
    <ul><li>Kurse, Kennzahlen, Analysten, Insider/Grossanleger: Yahoo Finance (inoffizielle Schnittstelle, teils verzögert, ohne Gewähr)</li><li>ETF-Zusammensetzung (Länder, Branchen, grösste Positionen): justETF-Profilseiten, mit Stand je ETF; ETF-Kennzahlen (TER, Fondsgrösse, Replikation): justETF, 06.12.2026</li><li>Handelbarkeit: öffentliche ETF-Liste von Swissquote; Saxo ohne Login nicht prüfbar</li><li>Medienberichte: Yahoo Finance News und Google News (RSS, deutschsprachig)</li><li>Posts auf X: X-Suche nach Cashtag bzw. Firmenname, nur eindeutig zugeordnete Posts</li><li>Insider: nur Käufe und Verkäufe am Markt (v. a. SEC Form 4); Zuteilungen, Schenkungen, Optionsausübungen ausgeblendet</li><li>Indexgewichte und Renditeerwartungen: MSCI, Research Affiliates, Vanguard, J.P. Morgan, BlackRock (Stand siehe Modellportfolio)</li></ul>
    <p>Fehlt ein Wert, steht «keine Daten» – es werden keine Zahlen geschätzt oder erfunden.</p>
    <h2 style="font-size:20px;margin-top:24px">Zugang</h2>
    <p>Version ${esc(CONFIG.version)} ist offen für alle, die den Link kennen (Modus «${esc(auth.modus)}»). Persönliche Logins sind vorbereitet. Daten sichern, Darstellung und Zurücksetzen findest du unter <a href="#/mehr">Mehr</a>.</p>
  </section></div>${DISCLAIMER}`, "Info");
}

// ------------------------------------------------------------ Datenschutz und Impressum
async function viewDatenschutz() {
  set(`<div class="wrap eng"><a class="back" href="#/mehr">${icon("zurueck")} Mehr</a><section class="sec legal" style="padding-top:6px">
    <h1>Datenschutz</h1>
    <p><b>Kurz:</b> Die App hat kein Benutzerkonto, keinen eigenen Server mit Personendaten, keine Cookies, kein Tracking und keine Werbung. Deine Eingaben bleiben in deinem Browser.</p>
    <h2>Was auf deinem Gerät gespeichert wird</h2>
    <p>Im lokalen Speicher deines Browsers (localStorage, Schlüssel mit Präfix «${esc(CONFIG.speicherPrefix)}»): deine Profil-Antworten, die Einstellungen des Modellportfolios (z. B. Anlagebetrag, Schweiz-Anteil), die Megathemen-Auswahl, die persönliche Sicht, «Mein Portfolio», die Darstellungs-Einstellung und der Entdecken-Fortschritt. Im Sitzungsspeicher (sessionStorage) kurzzeitig Filter und Navigationszustand. Diese Daten werden nicht übertragen. Du kannst sie unter <a href="#/info">Info</a> exportieren oder löschen; das Löschen der Browserdaten entfernt sie ebenfalls.</p>
    <h2>Hosting und Server-Protokolle</h2>
    <p>Die App wird über GitHub Pages (GitHub Inc., USA) ausgeliefert. Beim Abruf verarbeitet GitHub technisch notwendige Verbindungsdaten wie die IP-Adresse und kann sie in Server-Protokollen speichern (siehe Datenschutzerklärung von GitHub). Der Betreiber nutzt keine Analyse- oder Statistikdienste.</p>
    <h2>Fremdressourcen</h2>
    <p>Schriften, Symbole und Grafiken werden von derselben Adresse wie die App geladen (keine Google Fonts, keine CDNs, keine eingebetteten Inhalte Dritter). Erst wenn du einen Link zu einer Quelle öffnest (z. B. Nachrichtenartikel, Post auf X, Factsheet), verlässt du die App; dann gelten die Bestimmungen jener Anbieter.</p>
    <h2>Wunschliste in «Mein Portfolio»</h2>
    <p>Die Schaltfläche, um fehlende Titel zur Aufnahme vorzuschlagen, öffnet ein öffentliches Issue auf GitHub. Das ist freiwillig; der Inhalt (die eingegebenen Ticker/ISIN) und dein GitHub-Konto sind dort öffentlich sichtbar. Alternativ lässt sich die Liste kopieren und dem Betreiber direkt senden.</p>
    <h2>Kontakt</h2>
    <p>Verantwortlich: siehe <a href="#/impressum">Impressum</a>.</p>
    <p class="src">Stand: Version ${esc(CONFIG.version)}. Diese Beschreibung gibt den technischen Aufbau wieder und ersetzt keine rechtliche Prüfung.</p>
  </section></div>${DISCLAIMER}`, "Datenschutz");
}
async function viewImpressum() {
  set(`<div class="wrap eng"><a class="back" href="#/mehr">${icon("zurueck")} Mehr</a><section class="sec legal" style="padding-top:6px">
    <h1>Impressum</h1>
    <p><b>Verantwortlich für Inhalt und Betrieb</b><br>Markus Bächler</p>
    <p class="notice warn"><b>Platzhalter – noch nicht ausgefüllt:</b><br>[Postadresse]<br>[E-Mail-Adresse für Kontakt]</p>
    <h2>Art des Angebots</h2>
    <p>Private, nicht kommerzielle Informations-App für einen ausgewählten Personenkreis. Sie zeigt Modellrechnungen und Daten aus öffentlichen Quellen. Es werden keine Finanzdienstleistungen erbracht: keine Anlageberatung, keine Vermögensverwaltung, keine Annahme oder Übermittlung von Aufträgen.</p>
    <h2>Haftung</h2>
    <p>Die Daten stammen aus öffentlichen Quellen (u. a. Yahoo Finance, justETF, Swissquote, Google News, X) und werden automatisiert verarbeitet. Sie können fehlerhaft, unvollständig oder verzögert sein. Für Entscheide auf Grundlage dieser Informationen wird keine Haftung übernommen.</p>
    <h2>Marken und Quellen</h2>
    <p>Genannte Index-, Produkt- und Firmennamen gehören ihren Inhabern. Quellen sind bei den Daten jeweils mit Datum angegeben.</p>
  </section></div>${DISCLAIMER}`, "Impressum");
}

// ------------------------------------------------------------ Globale Suche (Lupe im Kopf, Taste «/»): Themen, Titel, ETFs
let suchDaten = null;
const normS = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.]+/g, " ").trim();
async function suchDatenLaden() {
  if (suchDaten) return suchDaten;
  const [idx, titel, uni] = await Promise.all([data.index(), data.titelListe(), data.etfs()]);
  const out = [];
  idx.themen.forEach((t) => out.push({ typ: "Thema", href: t.status === "vollstaendig" ? `#/thema/${t.id}` : "#/themen", name: t.name, sub: t.kurz, h: normS(t.name + " " + t.kurz + " " + t.id), nm: normS(t.name), sy: normS(t.id), r: t.reihe ?? 99 }));
  const seen = new Map();
  titel.forEach((t) => { if (!seen.has(t.symbol)) seen.set(t.symbol, { t, th: [] }); seen.get(t.symbol).th.push(t.themaName); });
  seen.forEach(({ t, th }, sym) => out.push({ typ: "Titel", href: `#/titel/${t.themaId}/${encodeURIComponent(sym)}`, name: t.anzeigename || t.name, sub: [sym, land(t.land), th.join(", ")].filter(Boolean).join(" · "), h: normS([t.anzeigename, t.name, sym, th.join(" "), t.land].join(" ")), nm: normS(t.anzeigename || t.name), sy: normS(sym), sig: signalText(t.fazit?.signal) }));
  (uni.etfs || []).forEach((e) => out.push({ typ: "ETF", href: `#/anlage/etf/${encodeURIComponent(e.ticker)}`, name: e.name, sub: `${e.ticker} · ${e.isin} · TER ${num(e.ter, 2)} %`, h: normS([e.name, e.ticker, e.isin, e.index, e.anbieter].join(" ")), nm: normS(e.name), sy: normS(e.ticker) }));
  return (suchDaten = out);
}
function suchTreffer(liste, query, n = 30) {
  const q = normS(query); if (!q) return [];
  const teile = q.split(" ");
  return liste.filter((e) => teile.every((t) => e.h.includes(t))).map((e) => {
    const s = e.sy === q ? 100 : e.sy.startsWith(q) ? 85 : e.nm.startsWith(q) ? 80 : e.nm.split(" ").some((w) => w.startsWith(teile[0])) ? 60 : 30;
    return { e, s: s + (e.typ === "Thema" ? 5 : 0) };
  }).sort((a, b) => b.s - a.s || a.e.name.localeCompare(b.e.name, "de-CH")).slice(0, n).map((x) => x.e);
}
async function sucheOeffnen() {
  const sh = sheet({ titel: "Suchen", id: "suche", voll: true, html: `<label class="sr-only" for="such-q">Themen, Titel oder ETFs suchen</label>
    <div class="such-feld">${icon("suche")}<input type="search" id="such-q" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. Nvidia, Robotik, SPI, IE00…" aria-describedby="such-n" autofocus></div>
    <p class="src" id="such-n" aria-live="polite">Themen, Einzeltitel und ETFs</p>
    <ul class="such-res" id="such-res"></ul>` });
  const q = sh.body.querySelector("#such-q"), res = sh.body.querySelector("#such-res"), info = sh.body.querySelector("#such-n");
  let liste = [];
  const zeig = () => {
    const t = suchTreffer(liste, q.value);
    if (!q.value.trim()) {
      const th = liste.filter((e) => e.typ === "Thema").sort((a, b) => a.r - b.r).slice(0, 8);
      res.innerHTML = `<li class="such-h">Megathemen</li>` + th.map((e) => `<li><a class="such-i" href="${e.href}"><span class="pill">Thema</span><span><b>${esc(e.name)}</b></span></a></li>`).join("");
      info.textContent = "Themen, Einzeltitel und ETFs"; return;
    }
    res.innerHTML = t.map((e) => `<li><a class="such-i" href="${e.href}"><span class="pill ${e.typ === "Thema" ? "info" : ""}">${e.typ}</span><span><b>${esc(e.name)}</b><small>${esc(e.sub || "")}</small></span>${e.sig ? `<span class="pill ${SIG_CLS[e.sig] || ""}">${esc(e.sig)}</span>` : ""}</a></li>`).join("") || `<li class="nodata">Nichts gefunden. Tipp: Ticker (z. B. NESN) oder ISIN probieren. Fehlende Titel kannst du in «Portfolio» frei erfassen.</li>`;
    info.textContent = t.length ? `${t.length === 30 ? "Mehr als 30" : t.length} Treffer` : "Keine Treffer";
  };
  q.addEventListener("input", zeig);
  q.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { const a = res.querySelector("a.such-i"); if (a) a.click(); } });
  res.addEventListener("click", (ev) => {
    const a = ev.target.closest("a.such-i"); if (!a) return;
    ev.preventDefault();
    const ziel = a.getAttribute("href");
    let fertig = false;
    const los = () => { if (fertig) return; fertig = true; location.hash = ziel; };
    window.addEventListener("popstate", los, { once: true });
    sh.zu();
    setTimeout(los, 350);
  });
  try { liste = await suchDatenLaden(); zeig(); } catch { info.textContent = "Suche gerade nicht verfügbar."; }
}
document.getElementById("such-btn")?.addEventListener("click", sucheOeffnen);
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (document.querySelector(".sheet-wrap")) return;
  e.preventDefault(); sucheOeffnen();
});

// ------------------------------------------------------------ Start
const pf = pfViews({ main, set, DISCLAIMER, RISIKO, segNav, umleiten, bindKurs, chipsHtml });
window.addEventListener("hashchange", route);
auth.ensureSession().then(route);
