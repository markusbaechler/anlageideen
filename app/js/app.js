import { CONFIG } from "./config.js";
import { auth } from "./auth.js";
import { data, store } from "./data.js";
import { esc, fmt, fpct, cls, chf, datum, preis, icon, reveal, countUp, lineChart, donut, balken, num, reduced, toast, gauge, ring, konfetti } from "./ui.js";
import { profilLaden, profilSpeichern, profilLoeschen } from "./profilstore.js";
import { zusammensetzung, kuerzen, faerben } from "./portfolio.js";
import { musterBerechnen, musterOptionen } from "./muster.js";
import { pfViews } from "./pfviews.js";
import { FRAGEN, profil, regionsGewichte, anlageklassen, etfFuer, einzeltitelAuswahl, region, REG_NAME, REG_HINT, REG_FARBE, REG_KEYS } from "./genius.js";
import { wahlLaden, wahlSpeichern, themenVerteilung, clampGewicht, clampAnteil, GEWICHT_MIN, GEWICHT_MAX, GEWICHT_STEP, ANTEIL_MIN, ANTEIL_MAX, ANTEIL_STEP } from "./themenmix.js";
import { sichtLaden, sichtSpeichern, sichtZuruecksetzen, standardSicht, istStandard, faktorText, clampFaktor, FAKTOR_MIN, FAKTOR_MAX, FAKTOR_STEP } from "./sicht.js";
import { tagBuchen, themaBuchen, titelBuchen, quizBuchen, sichtBuchen, stand, titelGesehen, fortschrittLoeschen } from "./progress.js";

const main = document.getElementById("main");
const KAT = { leader: "Leader", rising: "Rising Stars", loosers: "Loosers", ch: "CH-Aktien" };
const KAT_TXT = {
  leader: "Die grössten Titel des Themas nach Börsenwert.",
  rising: "Kleinere Titel (unter 50 Mrd. CHF Börsenwert) mit dem stärksten Wachstum und Momentum.",
  loosers: "Die schwächsten Titel der letzten 12 Monate – klar getrennt nach «Meiden/Verkaufen» und «Erholungskandidaten».",
  ch: "Die grössten an der SIX kotierten Schweizer Titel des Themas.",
};
const LAND = { "United States": "USA", Switzerland: "Schweiz", Japan: "Japan", Germany: "Deutschland", France: "Frankreich", "United Kingdom": "Grossbritannien", Ireland: "Irland", Denmark: "Dänemark", Netherlands: "Niederlande", Belgium: "Belgien", Spain: "Spanien", Italy: "Italien", Sweden: "Schweden", Norway: "Norwegen", "South Korea": "Südkorea", China: "China", "Hong Kong": "Hongkong", Canada: "Kanada", Bermuda: "Bermuda", Israel: "Israel", Taiwan: "Taiwan", Austria: "Österreich", Finland: "Finnland", Jersey: "Jersey", Luxembourg: "Luxemburg" };
const land = (l) => LAND[l] || l;
const KONSENS = { strong_buy: "Stark kaufen", buy: "Kaufen", hold: "Halten", underperform: "Untergewichten", sell: "Verkaufen", strong_sell: "Stark verkaufen" };
const SIG_CLS = { Positiv: "pos", Erholungskandidat: "pos", Neutral: "info", Vorsicht: "neg", Meiden: "neg", "Zu wenige Daten": "" };
const sortThemen = (list) => [...list].sort((a, b) => (a.reihe ?? 999) - (b.reihe ?? 999) || a.name.localeCompare(b.name, "de-CH"));
const toastBadges = (list) => (list || []).forEach((b, i) => setTimeout(() => toast("Abzeichen: " + b.name), 500 + i * 800));
function htmlFortschritt(idx) {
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

const DISCLAIMER = `<div class="disclaimer wrap" role="note"><strong>Keine Anlageberatung.</strong> Diese App zeigt Modellrechnungen und Daten aus öffentlichen Quellen (u. a. Yahoo Finance, Google News, X) mit Datum. Sie ist keine Empfehlung zum Kauf oder Verkauf von Finanzinstrumenten und ersetzt keine persönliche Beratung. Kurse können verzögert sein. Vergangene Entwicklungen sind kein verlässlicher Hinweis auf künftige Ergebnisse.</div>`;

// ------------------------------------------------------------ Router
const routes = [
  [/^#?\/?$/, viewStart, "start"],
  [/^#\/genius\/?$/, viewGeniusEinstieg, "genius"],
  [/^#\/genius\/ergebnis$/, async () => umleiten("#/anlage"), "genius"],
  [/^#\/profil\/?$/, viewProfil, "genius"],
  [/^#\/profil\/quiz$/, viewQuiz, "genius"],
  [/^#\/anlage\/?$/, viewAnlage, "genius"],
  [/^#\/anlage\/aktie\/([\w-]+)\/(.+)$/, (tid, sym) => viewTitel(tid, sym, "anlage"), "genius"],
  [/^#\/anlage\/etf\/([\w.-]+)$/, (t) => viewEtf(t, "anlage"), "genius"],
  [/^#\/portfolio\/?$/, () => pf.viewPortfolio(), "genius"],
  [/^#\/portfolio\/vergleich$/, () => pf.viewVergleich(), "genius"],
  [/^#\/portfolio\/aktie\/([\w-]+)\/(.+)$/, (tid, sym) => viewTitel(tid, sym, "portfolio"), "genius"],
  [/^#\/portfolio\/etf\/([\w.-]+)$/, (t) => viewEtf(t, "portfolio"), "genius"],
  [/^#\/portfolio\/extra\/(.+)$/, (sym) => pf.viewExtra(sym), "genius"],
  [/^#\/themen$/, viewThemen, "themen"],
  [/^#\/thema\/([\w-]+)(?:\/(\w+))?$/, viewThema, "themen"],
  [/^#\/titel\/([\w-]+)\/(.+)$/, viewTitel, "themen"],
  [/^#\/info$/, viewInfo, "info"],
];
async function route() {
  const h = location.hash || "#/";
  for (const [re, fn, nav] of routes) {
    const m = h.match(re);
    if (m) {
      document.querySelectorAll("[data-nav]").forEach((a) => { if (a.dataset.nav === nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
      main.innerHTML = `<div class="wrap"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>`;
      try { tagBuchen(); await fn(...m.slice(1).map((x) => x && decodeURIComponent(x))); }
      catch (e) { console.error(e); main.innerHTML = `<div class="wrap sec"><h1>Hoppla</h1><p>Die Daten konnten nicht geladen werden (${esc(e.message)}).</p><a class="btn" href="#/">Zur Startseite</a></div>`; }
      const y0 = ["#/anlage", "#/portfolio", "#/portfolio/vergleich"].includes(h) ? sessionStorage.getItem("anlageY") : null;
      window.scrollTo({ top: y0 ? +y0 : 0, behavior: "instant" });
      sessionStorage.removeItem("anlageY");
      main.focus({ preventScroll: true });
      reveal(main); countUp(main);
      return;
    }
  }
  location.hash = "#/";
}
const set = (html, title) => { main.innerHTML = `<div class="view">${html}</div>`; document.title = (title ? title + " – " : "") + CONFIG.appName + " · mb"; };

// ------------------------------------------------------------ Start
async function viewStart() {
  const [idx, kurse] = await Promise.all([data.index(), data.kurse()]);
  const fertig = sortThemen(idx.themen.filter((t) => t.status === "vollstaendig"));
  const prof = profilLaden();
  set(`
  <section class="hero" aria-labelledby="h1">
    <p class="eyebrow">mb · Anlageideen</p>
    <h1 id="h1">Klare Anlageideen. Von der Strategie bis zum Einzeltitel.</h1>
    <p>Eine neutral hergeleitete Hausmeinung, die sich deinem Profil anpasst – und Megathemen mit Leadern, Rising Stars, Loosers und Schweizer Titeln. Mit Quellen und Datum.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
      <a class="btn light" href="${prof ? "#/anlage" : "#/genius"}">${icon("genius")} ${prof ? "Mein Anlagevorschlag" : "Profil in 1 Minute"}</a>
      <a class="btn light" href="#/themen">Megathemen entdecken</a>
    </div>
  </section>
  <div class="wrap">
    <section class="sec" aria-label="Dein Fortschritt">${htmlFortschritt(idx)}</section>
    <section class="sec" aria-label="Die zwei Ebenen" style="padding-top:0">
      <div class="grid g2">
        <a class="card entry feat reveal" href="#/genius">
          <span class="ico">${icon("genius")}</span>
          <p class="eyebrow" style="color:rgba(255,255,255,.8)">Ebene 1</p>
          <h3>Strategischer Investment Genius</h3>
          <p>Einmal fünf spielerische Fragen (Profil), danach direkt dein Anlagevorschlag: Output 1 in Einzeltiteln, Output 2 in günstigen, liquiden ETFs an der SIX, Output 3 dein eigenes Portfolio im Vergleich mit dem Muster. Mit Asset Allocation, Währungen, Ländern und Branchen. Zuschaltbar und einstellbar: «Markus' Sicht».</p>
          <span class="go">${prof ? "Anlagevorschlag ansehen" : "Los geht's"} ${icon("pfeil")}</span>
        </a>
        <a class="card entry reveal" href="#/themen">
          <span class="ico">${icon("themen")}</span>
          <p class="eyebrow">Ebene 2</p>
          <h3>Megathemen</h3>
          <p>${idx.themen.length} Themen mit Einschätzung und Bewertung. Pro Thema 4 × 10 Titel mit Fundamentalanalyse, Kursentwicklung, Analystenmeinungen, Gerüchten und Fazit.</p>
          <span class="go">Zu den Themen ${icon("pfeil")}</span>
        </a>
      </div>
    </section>
    <section class="sec" aria-labelledby="h-ready">
      <div class="sec-h"><h2 id="h-ready">Bereits ausgearbeitet</h2><a href="#/themen">Alle ${idx.themen.length} Themen</a></div>
      <div class="grid g3">${fertig.map(themeCard).join("")}</div>
    </section>
    <p class="src">Kurse vom ${datum(kurse.stand)} (${esc(kurse.quelle || "Yahoo Finance")}). Analysen vom ${datum(idx.stand)}.</p>
  </div>${DISCLAIMER}`);
}

function meter(v, max = 5) {
  if (v === null || v === undefined) return `<span class="nodata">keine Daten</span>`;
  const on = Math.round(v);
  return `<span class="meter" role="img" aria-label="Attraktivität ${num(v, 1)} von ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < on ? "on" : ""}"></i>`).join("")}<b style="margin-left:6px;font-size:13px">${num(v, 1)}</b></span>`;
}
function themeCard(t) {
  const e = t.einschaetzung;
  const soon = t.status !== "vollstaendig";
  const gesehen = titelGesehen(t.id).length;
  const inner = `
    <div class="tc-top"><span class="tico">${icon(t.icon)}</span><div><h3>${esc(t.name)}</h3>
    <div class="kv" style="margin-top:4px">${soon ? `<span class="pill warn">Folgt bald</span>` : `<span class="pill pos">${t.anzahl || 40} Titel</span>`}${!soon && gesehen ? `<span class="pill info">${gesehen} angesehen</span>` : ""}</div></div></div>
    <p>${esc(t.kurz)}</p>
    ${e ? `<div class="kv"><span class="pill">Bewertung: ${esc(e.bewertungsniveau || "–")}</span><span class="pill">Momentum: ${esc(e.momentum || "–")}</span><span class="pill">Wachstum: ${esc(e.wachstum || "–")}</span></div>
    <div class="tc-foot"><span style="font-size:12.5px">Attraktivität (Modell)</span>${gauge(e.attraktivitaet, 5, { size: 56, label: "Attraktivität", sub: "von 5" })}</div>` : `<p style="font-size:12.5px"><em>Einschätzung und Titelauswahl folgen in einer nächsten Runde.</em></p>`}
    ${!soon ? `<div class="tc-foot" style="margin-top:8px">${ring(gesehen, t.anzahl || 40, { size: 48, label: `${gesehen} von ${t.anzahl || 40} Titeln angesehen` })}<span style="font-size:12.5px;color:var(--muted)">${gesehen ? `${gesehen} von ${t.anzahl || 40} Titeln angesehen` : "Noch kein Titel angesehen"}</span></div>` : ""}`;
  return soon
    ? `<div class="card theme-card soon reveal" style="--tc:${t.farbe}" aria-label="${esc(t.name)}, folgt bald">${inner}</div>`
    : `<a class="card theme-card reveal" style="--tc:${t.farbe}" href="#/thema/${t.id}">${inner}</a>`;
}

// ------------------------------------------------------------ Themen
async function viewThemen() {
  const idx = await data.index();
  const themen = sortThemen(idx.themen);
  let f = sessionStorage.getItem("themenFilter") || "alle";
  if (f === "neu" || f === "bae") f = "alle";
  const filt = { alle: () => true, fertig: (x) => x.status === "vollstaendig", folgt: (x) => x.status !== "vollstaendig" };
  const n = (k) => themen.filter(filt[k]).length;
  if (f === "folgt" && !n("folgt")) f = "alle";
  set(`<div class="wrap">
    <section class="sec">
      <p class="eyebrow">Ebene 2</p><h1>Megathemen</h1>
      <p style="max-width:720px">18 Themen in einer Liste – von KI und Robotik über Gesundheit und Energie bis zu Schwellenländern. ${n("folgt") ? `${n("fertig")} sind vollständig ausgearbeitet, die übrigen folgen bald.` : "Alle sind vollständig ausgearbeitet, je mit Leadern, Rising Stars, Loosers und CH-Aktien."}</p>
      ${htmlFortschritt(idx)}
      <div class="chips" role="group" aria-label="Filter" style="margin-top:18px">
        ${[["alle", "Alle"], ["fertig", "Ausgearbeitet"], ["folgt", "Folgt bald"]].filter(([k]) => k !== "folgt" || n("folgt") > 0).map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${f === k}">${l}<span class="n">${n(k)}</span></button>`).join("")}
      </div>
      <div class="grid g3" id="tgrid" style="margin-top:10px">${themen.filter(filt[f]).map(themeCard).join("")}</div>
    </section></div>${DISCLAIMER}`, "Megathemen");
  main.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { sessionStorage.setItem("themenFilter", b.dataset.f); viewThemen().then(() => { reveal(main); countUp(main); }); }));
}

function trow(t, k, tid) {
  const live = k?.werte?.[t.symbol];
  const p = live?.p ?? t.kurs.preis, cur = live?.cur ?? t.kurs.waehrung, r1j = live?.r1j ?? t.kurs.r1j;
  const sc = t.fazit.score;
  const gesehen = titelGesehen(tid).includes(t.symbol);
  return `<a class="trow reveal" href="#/titel/${tid}/${encodeURIComponent(t.symbol)}">
    <span class="rk" aria-hidden="true">${t.rang}</span>
    <span><span class="nm">${gesehen ? `<i class="seen" title="Bereits angesehen"></i>` : ""}${esc(t.anzeigename || t.kurzname)}</span>
      <span class="sub"><span>${esc(t.symbol)}</span>${t.land ? `<span>${esc(land(t.land))}</span>` : ""}<span class="pill ${SIG_CLS[t.fazit.signal]}">${esc(t.fazit.signal)}</span>
      ${sc !== null ? `<span class="sg" title="Score ${sc} von 100">${gauge(sc, 100, { size: 36, label: "Score" })}</span>` : ""}</span></span>
    <span class="rt"><b>${preis(p, cur)}</b><span class="${cls(r1j)}">${fpct(r1j)}</span> <small>1 J</small></span>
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
    const g = (x) => liste.filter((t) => t.looserGruppe === x);
    listHtml = `
      <div class="group-h meiden" role="heading" aria-level="3"><strong>Meiden / Verkaufen</strong><span>${g("meiden").length} Titel · schwache Kurse und schwache Fundamentaldaten oder Analystensicht</span></div>
      <div class="tlist">${g("meiden").map((t) => trow(t, k, id)).join("") || `<p class="nodata">Keine Titel in dieser Gruppe.</p>`}</div>
      <div class="group-h erholung" role="heading" aria-level="3"><strong>Erholungskandidaten</strong><span>${g("erholung").length} Titel · Kurs schwach, Fundament und Analysten intakt</span></div>
      <div class="tlist">${g("erholung").map((t) => trow(t, k, id)).join("") || `<p class="nodata">Keine Titel in dieser Gruppe.</p>`}</div>`;
  } else listHtml = `<div class="tlist">${liste.map((t) => trow(t, k, id)).join("")}</div>`;
  set(`<div class="wrap">
    <a class="back" href="#/themen">${icon("zurueck")} Alle Themen</a>
    <section class="sec" style="padding-top:8px">
      <div style="display:flex;gap:14px;align-items:center"><span class="tico" style="width:56px;height:56px;border-radius:16px;display:grid;place-items:center;background:${meta.farbe}1a;color:${meta.farbe}">${icon(meta.icon)}</span>
      <div><p class="eyebrow" style="margin:0">Megathema</p><h1 style="margin:0;font-size:clamp(26px,5vw,42px)">${esc(meta.name || th.name)}</h1></div></div>
      <p style="margin-top:12px;max-width:760px">${esc(meta.kurz || "")}</p>
      <div class="card white" style="margin-top:14px">
        <div class="sec-h" style="margin-bottom:10px"><h2 style="font-size:20px">Einschätzung & Bewertung</h2>${gauge(e.attraktivitaet, 5, { size: 72, label: "Attraktivität", sub: "von 5" })}</div>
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
      </div>
      <div class="card white" style="margin-top:12px;display:flex;align-items:center;gap:12px">
        ${ring(titelGesehen(id).length, 40, { size: 56, label: "Titel angesehen" })}
        <div><b>Dein Entdecken in diesem Thema</b><p style="margin:0;font-size:13.5px;color:var(--muted)">${titelGesehen(id).length} von ${(th.titel || []).length || 40} Titeln angesehen.</p></div>
      </div>
    </section>
    <div class="tabs" role="tablist" aria-label="Kategorien">
      ${Object.entries(KAT).map(([kk, l]) => `<a class="tab" role="tab" href="#/thema/${id}/${kk}" aria-selected="${kk === kat}">${l} <span class="n" style="opacity:.6">${th.titel.filter((t) => t.kategorie === kk).length}</span></a>`).join("")}
    </div>
    <section class="panel" role="tabpanel" aria-label="${KAT[kat]}">
      <p style="font-size:13.5px;color:var(--muted)">${KAT_TXT[kat]} <a href="#" data-regel>Regel anzeigen</a></p>
      <p class="notice info" hidden id="regel">${esc(th.regeln[kat])} ${esc(th.regeln.pool)}</p>
      ${listHtml}
    </section>
  </div>${DISCLAIMER}`, meta.name);
  main.querySelector("[data-regel]").addEventListener("click", (ev) => { ev.preventDefault(); const r = main.querySelector("#regel"); r.hidden = !r.hidden; });
  if (sessionStorage.getItem("tabFocus")) { main.querySelector('.tab[aria-selected="true"]')?.focus(); sessionStorage.removeItem("tabFocus"); }
  main.querySelectorAll(".tab").forEach((a) => a.addEventListener("click", () => { sessionStorage.setItem("tabFocus", "1"); }));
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
  const [th, k, idx] = await Promise.all([data.thema(tid), data.kurse(), data.index()]);
  const t = th.titel.find((x) => x.symbol === sym);
  if (!t) throw new Error("Titel nicht gefunden");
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
    return `<div class="dist" role="img" aria-label="Verteilung der Empfehlungen">${Object.entries(C).map(([kk, [c]]) => `<i style="width:${((dist[kk] || 0) / tot) * 100}%;background:${c}"></i>`).join("")}</div>
      <div class="legend">${Object.entries(C).map(([kk, [c, l]]) => `<span style="--c:${c}">${l} ${dist[kk] || 0}</span>`).join("")}</div>`;
  })() : `<p class="nodata">Keine Verteilung der Empfehlungen verfügbar.</p>`;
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
  const medien = (g.medien || []).map((n) => `<div class="item"><div class="meta"><span>${datum(n.datum)}</span><span>${esc(n.quelle || "")}</span>${n.geruecht ? `<span class="pill warn">Gerücht/Spekulation</span>` : ""}<span>${n.sprache === "de" ? "Deutsch" : "Englisch"}</span></div><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.titel)}</a></div>`).join("");
  const xs = (g.x || []).map((x) => `<div class="item"><div class="meta"><span>${datum(x.datum)}</span><span>@${esc(x.autor)}</span>${x.likes != null ? `<span>${num(x.likes, 0)} Likes</span>` : ""}</div><p style="margin:0 0 4px">${esc(x.text)}</p><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" style="font-size:13px">Post auf X öffnen</a></div>`).join("");
  const ins = (g.insider || []).map((x) => `<div class="item"><div class="meta"><span>${datum(x.datum)}</span><span class="pill ${/purchase|buy|kauf/i.test(x.text || "") ? "pos" : /sale|sell/i.test(x.text || "") ? "neg" : ""}">${/purchase|buy/i.test(x.text || "") ? "Kauf" : /sale|sell/i.test(x.text || "") ? "Verkauf" : "Transaktion"}</span></div><b>${esc(x.person)}</b> <span style="color:var(--muted)">(${esc(x.rolle || "")})</span><div style="font-size:13.5px">${esc(x.text || "Meldung ohne Beschreibung")}${x.aktien ? ` · ${num(x.aktien, 0)} Aktien` : ""}${x.wert ? ` · Wert ${num(x.wert, 0)} ${esc(cur)}` : ""}</div></div>`).join("");
  const gross = (g.grossanleger || []).map((x) => `<div class="item"><div class="meta"><span>Meldung per ${datum(x.datum)}</span></div><b>${esc(x.person)}</b><div style="font-size:13.5px">Anteil ${fmt(x.anteil, 2, " %")} · Veränderung der Position <span class="${cls(x.veraenderung)}">${fpct(x.veraenderung)}</span></div></div>`).join("");
  const netto = g.insiderNetto ? `<p style="font-size:13.5px">Insider-Saldo (${esc(g.insiderNetto.periode)}): ${g.insiderNetto.kaeufe ?? 0} Käufe, ${g.insiderNetto.verkaeufe ?? 0} Verkäufe.</p>` : "";
  set(`<div class="wrap">
    ${von === "anlage" || von === "portfolio" ? `<a class="back" href="${von === "portfolio" ? "#/portfolio" : "#/anlage"}">${icon("zurueck")} ${von === "portfolio" ? "Zurück zu Mein Portfolio" : "Zurück zum Anlagevorschlag"}</a>` : `<a class="back" href="#/thema/${tid}/${t.kategorie}">${icon("zurueck")} ${esc(meta.name)} · ${KAT[t.kategorie]}</a>`}
    <header class="dhead">
      <div class="kv"><span class="pill dark">${KAT[t.kategorie]}${t.kategorie === "loosers" ? " · " + (t.looserGruppe === "meiden" ? "Meiden/Verkaufen" : "Erholungskandidat") : ""}</span><span class="pill">${esc(t.symbol)}</span>${t.boerse ? `<span class="pill">${esc(t.boerse)}</span>` : ""}${t.land ? `<span class="pill">${esc(land(t.land))}</span>` : ""}</div>
      <h1 style="font-size:clamp(26px,5.5vw,44px);margin:6px 0 0">${esc(t.anzeigename || t.name)}</h1>
      <p style="margin:0;color:var(--muted)">${esc(t.branche || "")}${t.sektor ? " · " + esc(t.sektor) : ""}${t.boersenwertChfMrd ? ` · Börsenwert ${num(t.boersenwertChfMrd, 1)} Mrd. CHF` : ""}</p>
      <div class="dprice" style="margin-top:8px"><b>${preis(p, cur)}</b>${live.r1t != null ? `<span class="${cls(live.r1t)}">${fpct(live.r1t, 2)} heute</span>` : ""}<span style="font-size:12.5px;color:var(--muted)">Stand ${datum(live.d || t.kurs.datum)}${live.veraltet ? " (veraltet)" : ""}</span></div>
    </header>
    <div class="tabs" role="tablist" aria-label="Analyse">
      ${[["fazit", "Fazit"], ["kurs", "Kurs"], ["fundamental", "Fundamental"], ["analysten", "Analysten"], ["geruechte", "Gerüchte"]].map(([kk, l], i) => `<button class="tab" role="tab" id="tab-${kk}" aria-controls="p-${kk}" aria-selected="${i === 0}" data-tab="${kk}">${l}</button>`).join("")}
    </div>
    <section class="panel" role="tabpanel" id="p-fazit" aria-labelledby="tab-fazit">
      <div class="fazit ${esc(t.fazit.signal)}">
        <div class="fazit-head">
          <div>
            <p class="eyebrow" style="margin:0">Gesamtfazit</p>
            <div class="sig">${esc(t.fazit.signal)}</div>
          </div>
          ${t.fazit.score !== null ? gauge(t.fazit.score, 100, { size: 88, label: "Score", sub: "von 100" }) : ""}
        </div>
        <p style="margin:10px 0 0">${esc(t.fazit.text)}</p>
        <p class="src">${esc(t.fazit.art)}, Stand ${datum(t.fazit.datum)}.</p>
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
      ${FUND.map(([kk, l, s, nd, suf]) => `<tr><th scope="row">${l}${s ? `<small>${s}</small>` : ""}</th><td class="v">${f[kk] === null || f[kk] === undefined ? `<span class="nodata">keine Daten</span>` : (suf === "%" && ["umsatzWachstum", "umsatzCagr3j"].includes(kk) ? fpct(f[kk], nd) : num(f[kk], nd) + (suf ? " " + suf : ""))}</td></tr>`).join("")}
      </tbody></table>
      <p class="src">Quelle: Yahoo Finance (inoffizielle API), Stand ${datum(f.datum)}; Berichtswährung ${esc(f.berichtswaehrung || "–")}. ${f.umsatzCagrPeriode ? "3-Jahres-Wachstum " + esc(f.umsatzCagrPeriode) + " aus Jahreszahlen. " : ""}Nettoschulden/EBITDA und FCF-Rendite: eigene Rechnung. Nicht gegen den Geschäftsbericht geprüft.</p>
    </section>
    <section class="panel" role="tabpanel" id="p-analysten" aria-labelledby="tab-analysten" hidden>
      ${a.anzahl ? `<div class="stats">
        <div class="stat"><div class="l">Konsens</div><div class="v">${esc(KONSENS[a.konsens] || "–")}</div><div class="s">Mittel ${fmt(a.mittel, 2)} (1 = stark kaufen, 5 = verkaufen)</div></div>
        <div class="stat"><div class="l">Analysten</div><div class="v" data-count="${a.anzahl}">${a.anzahl}</div><div class="s">Meinungen</div></div>
        <div class="stat"><div class="l">Kursziel Ø</div><div class="v">${fmt(a.kurszielMittel, 2)}</div><div class="s">${esc(cur)}</div></div>
        <div class="stat"><div class="l">Potenzial</div><div class="v ${cls(a.potenzial)}">${fpct(a.potenzial)}</div><div class="s">zum Kurs am ${datum(a.datum)}</div></div>
      </div>
      <h3 style="font-size:15px;margin-top:18px">Empfehlungen</h3>${distHtml}
      ${rangeHtml ? `<h3 style="font-size:15px;margin-top:18px">Kursziele</h3>${rangeHtml}` : ""}
      <h3 style="font-size:15px;margin-top:18px">Änderungen der letzten 4 Monate</h3>${aend ? `<ul style="padding-left:18px;font-size:14px">${aend}</ul>` : `<p class="nodata">Keine gemeldeten Änderungen (für Europa/Japan/Schweiz oft leer).</p>`}`
      : `<p class="nodata">Keine Analystendaten verfügbar.</p>`}
      <p class="src">Quelle: Yahoo Finance Analysten (financialData, recommendationTrend, upgradeDowngradeHistory), Stand ${datum(a.datum)}.</p>
    </section>
    <section class="panel" role="tabpanel" id="p-geruechte" aria-labelledby="tab-geruechte" hidden>
      <p class="notice">Gerüchte und Medienberichte sind unbestätigt. Sie zeigen, worüber gesprochen wird – nicht, was stimmt. Immer Quelle und Datum beachten.</p>
      <h3 style="font-size:16px;margin-top:16px">Wirtschaftsnews & Medien</h3><div class="feed">${medien || `<p class="nodata">Keine Daten.</p>`}</div>
      <h3 style="font-size:16px;margin-top:20px">Posts auf X</h3><div class="feed">${xs || `<p class="nodata">Keine Daten aus dem letzten X-Abruf.</p>`}</div>
      <h3 style="font-size:16px;margin-top:20px">Insider-Transaktionen</h3>${netto}<div class="feed">${ins || `<p class="nodata">Keine gemeldeten Insider-Transaktionen der letzten 6 Monate (für nicht-US-Titel oft nicht verfügbar).</p>`}</div>
      <h3 style="font-size:16px;margin-top:20px">Grossanleger (Positionsveränderungen ≥ 5 %)</h3><div class="feed">${gross || `<p class="nodata">Keine Daten.</p>`}</div>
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
  if (von === "anlage" || von === "portfolio") showTab(main.querySelector('[data-tab="kurs"]'));
}

// ------------------------------------------------------------ Profil (Analyse) und Anlagevorschlag (Anlage) sind getrennt
const umleiten = (h) => { location.replace(location.pathname + location.search + h); };
const segNav = (aktiv) => `<nav class="seg" aria-label="Investment Genius"><a href="#/anlage"${aktiv === "anlage" ? ' aria-current="page"' : ""}>Anlagevorschlag</a><a href="#/portfolio"${aktiv === "portfolio" ? ' aria-current="page"' : ""}>Mein Portfolio</a><a href="#/profil"${aktiv === "profil" ? ' aria-current="page"' : ""}>Mein Profil</a></nav>`;
function profilGeaendert(antworten) {
  const pr = profilSpeichern(antworten);
  const o = store.get("ergebnisOpt");
  if (o && pr) { o.et = pr.abgeleitet.etAnteil; store.set("ergebnisOpt", o); }
  return pr;
}

// Einstieg «Investment Genius»: mit gespeichertem Profil direkt der Anlagevorschlag, sonst das Quiz
async function viewGeniusEinstieg() { umleiten(profilLaden() ? "#/anlage" : "#/profil/quiz"); }

// ------------------------------------------------------------ Profil: Quiz (einmalig, oder «neu bestimmen»)
async function viewQuiz() {
  const vorhanden = profilLaden();
  const antworten = {};
  let i = 0;
  set(`<div class="wrap"><section class="quiz" aria-labelledby="qh">
    <p class="eyebrow">${vorhanden ? "Mein Profil · neu bestimmen" : "Analyse · Dein Anlegerprofil"}</p>
    <h1 id="qh" style="font-size:clamp(24px,5vw,34px)">Dein Anlegerprofil in fünf Karten</h1>
    <div class="progress" aria-hidden="true">${FRAGEN.map(() => "<i></i>").join("")}</div>
    <p class="sr-only" aria-live="polite" id="qlive"></p>
    <div class="stack" id="stack"></div>
    <div class="qnav"><button class="btn ghost small" id="qback">${icon("zurueck")} Zurück</button><span id="qcount"></span></div>
    <p class="src" style="text-align:center">Du machst das nur einmal: Das Profil wird auf diesem Gerät gespeichert.${vorhanden ? ` <a href="#/profil">Abbrechen, bisheriges Profil behalten</a>` : ""}</p>
  </section></div>${DISCLAIMER}`, "Profil");
  const stack = main.querySelector("#stack");
  const render = (dir) => {
    const prog = main.querySelectorAll(".progress i");
    prog.forEach((p, k) => (p.className = k < i ? "done" : k === i ? "cur" : ""));
    main.querySelector("#qcount").textContent = `Karte ${i + 1} von ${FRAGEN.length}`;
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
      else { profilGeaendert(antworten); sessionStorage.setItem("quizJustDone", "1"); location.hash = "#/profil"; }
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
    set(`<div class="wrap">${segNav("profil")}
      <section class="sec" style="padding-bottom:10px">
        <p class="eyebrow">Analyse · Mein Profil</p>
        <div class="persona"><span class="av">${icon(p.persona.icon)}</span><div><h1 style="margin:0;font-size:clamp(26px,5vw,40px)">Typ «${esc(p.persona.name)}»</h1><p style="margin:0">${esc(p.persona.text)}</p></div></div>
        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><a class="btn" href="#/anlage">Anlagevorschlag ansehen ${icon("pfeil")}</a><a class="btn ghost" href="#/profil/quiz">Profil neu bestimmen</a></div>
        <p class="src">Einmal erfasst und auf diesem Gerät gespeichert (erstellt ${datum(gp.erstellt)}, zuletzt geändert ${datum(gp.geaendert)}). Beim nächsten Besuch öffnet «Investment Genius» direkt den Anlagevorschlag.</p>
      </section>
      <section class="card white reveal" aria-labelledby="h-folge">
        <h2 id="h-folge" style="font-size:20px">Was daraus folgt</h2>
        <div class="profil-grid">
          <div class="pg-g">${gauge(p.risiko, 100, { size: 92, label: "Risikoprofil", sub: "von 100" })}<small>Risikoprofil</small></div>
          <div class="stats pg-s">
            <div class="stat"><div class="l">Aktienquote (Hausmeinung)</div><div class="v">${num(ak.aktien, 0)} %</div><div class="s">Obligationen ${num(ak.obli, 0)} % · Gold ${num(ak.gold, 0)} % · Liquidität ${num(ak.liq, 0)} %</div></div>
            <div class="stat"><div class="l">Anlagehorizont</div><div class="v" style="font-size:17px">${esc(antwort("horizont")[0])}</div><div class="s">begrenzt die Aktienquote (max. ${haus.modell.horizontKappe[p.hKey]} %)</div></div>
            <div class="stat"><div class="l">Einzeltitel-Anteil</div><div class="v">${num(p.etAnteil, 0)} %</div><div class="s">der Aktien, im Anlagevorschlag verstellbar</div></div>
          </div>
        </div>
        <div class="donut-wrap" style="margin-top:14px">${donut(parts, "Aktien:" + num(ak.aktien, 0) + " %")}<div class="alloc">${parts.map((x) => `<div class="arow" style="--c:${x.c}"><i></i><span>${x.n}</span><b>${num(x.w, 0)} %</b></div>`).join("")}</div></div>
      </section>
      <section class="card white reveal" style="margin-top:14px" aria-labelledby="h-ans">
        <h2 id="h-ans" style="font-size:20px">Deine Antworten</h2>
        <p style="font-size:14px">Einzelne Antworten ändern: Der Anlagevorschlag passt sich sofort an. Alles zurück auf Anfang geht mit «Profil neu bestimmen».</p>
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
  if (sessionStorage.getItem("quizJustDone")) {
    sessionStorage.removeItem("quizJustDone");
    const neu = quizBuchen(fertig);
    konfetti();
    toast("Profil erstellt – Typ «" + profilLaden().abgeleitet.persona.name + "»");
    toastBadges(neu);
  }
}

// ------------------------------------------------------------ Anlagevorschlag
async function viewAnlage() {
  const gespeichert = profilLaden();
  if (!gespeichert) { umleiten("#/profil/quiz"); return; }
  const p = gespeichert.abgeleitet;
  const [haus, uni, idx, kurse, etfDet, thE] = await Promise.all([data.haus(), data.etfs(), data.index(), data.kurse(), data.etfDetails(), data.themenEtfs()]);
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

  const compute = () => musterBerechnen({ haus, etfs, det, alleTitel, themenEtf: thE.themen, themenName }, p, st, sicht, wahl);

  const etfRow = (r, B) => {
    const e = r.e, live = e ? kurse.werte?.[e.ticker + ".SW"] : null;
    return `<div class="etf-row reveal"><div><b style="color:var(--ink)">${esc(r.name)}</b><div style="font-size:13px">${e ? `<a class="stretch" href="#/anlage/etf/${encodeURIComponent(e.ticker)}" data-detail>${esc(e.name)}</a>` : '<span class="nodata">kein ETF im Universum</span>'}</div></div>
      <div class="w">${num(r.w, 1)} %<div style="font:500 12px var(--b);color:var(--muted)">${B ? chf((B * r.w) / 100) : ""}</div></div>
      ${e ? `<div class="meta">${r.thema ? `<span class="pill ${r.thema.passung === "passend" ? "pos" : "info"}">Passung: ${esc(r.thema.passung)}</span>` : ""}<span>SIX-Ticker <b>${esc(e.ticker)}</b></span><span>ISIN <b>${esc(e.isin)}</b></span><span>TER <b>${num(e.ter, 2)} %</b></span><span>Handelswährung <b>${esc((e.six || []).map((x) => x.ccy).join(", ") || e.sixCcy)}</b></span><span>Fondswährung ${esc(e.fondswhg)}</span><span>${esc(e.ertrag)}</span>${e.groesseChfMio ? `<span>Fondsgrösse ${num(e.groesseChfMio / 1000, 1)} Mrd. CHF</span>` : ""}${live?.p ? `<span>Kurs ${num(live.p, 2)} ${esc(live.cur)} (${datum(live.d)})</span>` : ""}<span class="go-d">Kurs und Details ${icon("pfeil")}</span></div>${r.thema && r.thema.hinweis ? `<div class="tx-note">${esc(r.thema.hinweis)}</div>` : ""}` : ""}</div>`;
  };

  const htmlRegbars = (c) => regs.map((r) => `<div class="rb"><div class="lbl"><span>${REG_NAME[r]}</span><span>${num(c.w[r], 1)} %</span></div><div class="track"><i style="width:${c.w[r]}%;background:${REG_FARBE[r]}"></i><b style="left:${c.neutral[r]}%" title="Marktgewicht"></b></div><small>Marktgewicht ${num(c.neutral[r], 1)} %${r !== "schweiz" ? ` · Langfrist-Konsens ${num(haus.erwarteteRenditen.regionen[r].mittel, 1)} % p.a. (${haus.erwarteteRenditen.regionen[r].werte.length} Häuser)` : " · Heimmarkt-Anteil (Annahme)"}${st.markus ? ` · Sicht ${num(c.w[r] - c.hausW[r], 1)} Pp` : ""}</small></div>`).join("");

  const htmlVorschau = (c) => {
    const rows = regs.map((r) => {
      const d = c.w[r] - c.hausW[r];
      const clsD = d > 0.05 ? "up" : d < -0.05 ? "down" : "";
      return `<div class="arow" style="--c:${REG_FARBE[r]}"><i></i><span>${REG_NAME[r]}</span><b>${num(c.w[r], 1)} % <small class="delta ${clsD}">${d === 0 ? "±0" : (d > 0 ? "+" : "") + num(d, 1)} Pp</small></b></div>`;
    }).join("");
    const tv1 = themenVerteilung(c.pos1);
    const thLine = tv1.liste.slice(0, 6).map((x) => `${esc(themenName(x.id))} ${num(x.w, 1)} %`).join(" · ") || "keine passenden Titel";
    const etfN = c.etfRows.filter((r) => r.w > 0.05).length;
    return `<h4>Live-Vorschau der Allokation</h4>
      <p style="font-size:13px;margin:0 0 8px">Veränderung gegenüber der Hausmeinung (gleiche Schweiz-Quote, ohne persönliche Faktoren). Einzeltitel und ETFs unten werden mitgeführt.</p>
      <div class="alloc">${rows}</div>
      <p class="src" style="margin-top:10px"><b>Output 1:</b> ${c.aus.titel.length + c.sat.themen.filter((x) => x.out1 === "titel").reduce((n, x) => n + x.titel.length, 0)} Einzeltitel, ${num(c.sleeveEff + c.sat.platziert1, 1)} % des Vermögens · Megathemen: ${thLine}.<br><b>Output 2:</b> ${etfN + c.satRows2.length} ETFs (gewichtete TER ${num(c.terGes, 2)} %), davon ${c.satRows2.length} Themen-ETFs. Megathemen wählst du im Block «Megathemen im Anlagevorschlag».</p>`;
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
      <section class="card white chart-card wide" aria-labelledby="ch-th"><h3 id="ch-th">Megathemen</h3><p class="cs">Anteil am gesamten Portfolio: Einzeltitel nach ihrem Megathema, Themen-ETFs nach ihrem Thema${out === "2" ? ". In Output 2 zählen nur Themen-ETFs" : ""}</p>${th.length ? balken(th) : `<p class="nodata">keine Megathemen im Vorschlag</p>`}</section>
    </div>
    <details class="more"><summary>Alle Werte als Tabelle</summary><div class="tbl3">${tab("Währungen", lang(z.waehrung))}${tab("Länder (Aktienteil)", lang(z.laender))}${tab("Branchen (Aktienteil)", lang(z.branchen))}${tab("Megathemen (Gesamtportfolio)", th)}</div></details>
    <p class="src">Berechnet aus den Titeln und ETFs dieses Vorschlags. Einzeltitel: Sitzland, Sektor und Handelswährung laut Yahoo Finance. ETFs: Länder und Branchen aus der Zusammensetzung laut justETF (Anbieterdaten). ${stand}«Übrige» = vom Datenanbieter nicht einzeln ausgewiesen.${z.ohneDaten > 0.05 ? ` Für ${num(z.ohneDaten, 1)} % des Portfolios liegt keine Zusammensetzung vor («keine Daten»).` : ""}
    <br><b>Währungen sind eine Näherung:</b> Einzeltitel zählen mit ihrer Handelswährung, ETFs mit der Hauptwährung ihrer Länder, CHF-gesicherte ETFs als CHF (ohne perfekte Absicherung), Obligationen und Gold mit der Fondswährung. Umsatzwährungen der Unternehmen sind nicht enthalten. Branchen sind zwischen Anbietern vereinheitlicht und können leicht abweichen.</p>`;
  };

  const htmlOut = (c, anim = true) => {
    const sat = c.sat;
    const satT1 = sat.themen.filter((x) => x.out1 === "titel");
    const nSat = satT1.reduce((n, x) => n + x.titel.length, 0);
    const zeileTitel = (t, wv, x) => { const live = kurse.werte?.[t.symbol]; return `<div class="st-row reveal"><div><a href="#/anlage/aktie/${t.themaId}/${encodeURIComponent(t.symbol)}" data-detail>${esc(t.anzeigename || t.kurzname)}</a><div style="font-size:12.5px;color:var(--muted)">${esc(REG_NAME[t.reg])} · ${esc(t.themaName)} · ${KAT[t.kategorie]}${x ? ` · Gewicht ×${num(x.gewicht, 1)}` : ""}</div></div><div class="w">${num(wv, 1)} %<div style="font:500 12px var(--b);color:var(--muted)">${c.B ? chf((c.B * wv) / 100) : ""}</div></div><div class="meta"><span class="pill ${SIG_CLS[t.fazit.signal]}">${esc(t.fazit.signal)} · Score ${t.fazit.score}</span><span>${esc(t.symbol)}</span>${live?.p ? `<span>Kurs ${num(live.p, 2)} ${esc(live.cur)}</span>` : ""}<span>Analysten ${t.analysten.potenzial != null ? fpct(t.analysten.potenzial) : "–"}</span><span class="go-d">Kurs und Details ${icon("pfeil")}</span></div></div>`; };
    const satOut1 = !sat.aktiv ? "" : `
      <h3 style="margin-top:18px">Megathemen-Satellit (${sat.themen.length} ${sat.themen.length === 1 ? "Thema" : "Themen"}, ${num(sat.platziert1, 1)} % des Vermögens)</h3>
      <p class="src" style="margin:0 0 8px">Titel aus deinen gewählten Megathemen: ${c.aus.kriterien.map((x) => KAT[x]).join(", ")} (je nach Risikoprofil ${p.risiko >= 55 ? "mit" : "ohne"} Rising Stars) mit Fazit «Positiv» oder «Neutral», je Thema die höchsten Scores${st.markus ? "; Regionen mit Faktor 0 in «" + esc(sicht.name) + "» sind ausgeschlossen" : ""}. Anteil je Thema nach deinem Gewicht, gleichmässig auf die Titel verteilt.</p>
      <div class="tlist">${sat.themen.map((x) => x.out1 === "titel" ? x.titel.map(({ t, w: wv }) => zeileTitel(t, wv, x)).join("") : x.out1 === "etf" ? etfRow({ name: x.name + " · Megathema (kein passender Einzeltitel, ersatzweise ETF)", w: x.share, e: x.e, thema: x }, c.B) : `<div class="etf-row"><div><b style="color:var(--ink)">${esc(x.name)} · Megathema</b><div style="font-size:13px"><span class="nodata">weder passende Titel noch Themen-ETF: ${num(x.share, 1)} % bleiben im Regionen-Kern</span></div></div></div>`).join("")}</div>`;
    const out1 = `
      <div class="card white"><h3>Output 1 · Allokation mit Einzeltiteln</h3>
      <p style="font-size:14px">Kern-Satellit: ${num(100 - c.et, 0)} % der Aktien bleiben als ETF-Kern (Regionen gemäss ${st.markus ? "persönlicher Sicht" : "Hausmeinung"}), <b>${num(c.et, 0)} % der Aktien</b> sind für Einzeltitel vorgesehen; davon gehen <b>${num(c.sleeveEff, 1)} % des Vermögens</b> in ${c.aus.titel.length} Einzeltitel aus den ausgearbeiteten Megathemen.${sat.aktiv ? ` Zusätzlich bildet der Megathemen-Satellit einen eigenen Block mit <b>${num(sat.platziert1, 1)} % des Vermögens</b> (${nSat} Titel aus deinen gewählten Themen), der vor der Aufteilung aus dem Aktienteil herausgenommen wird.` : ""}</p>
      <label class="field" style="margin:10px 0 4px"><span class="row"><span>Anteil Einzeltitel an den Aktien</span><b id="etv">${num(c.et, 0)} %</b></span><input type="range" min="0" max="80" step="5" value="${c.et}" id="etr" aria-describedby="etv"></label>
      <p class="src">Auswahl: Kategorien ${c.aus.kriterien.map((x) => KAT[x]).join(", ")} mit Fazit «Positiv» oder «Neutral», je Region die höchsten Scores, Anzahl proportional zum Regionsgewicht, gleichgewichtet innerhalb der Region${sat.aktiv ? "; Titel des Satelliten sind hier nicht doppelt enthalten" : ""}. Regionen ohne passende Titel (${Object.keys(c.aus.ungedeckt).map((r) => REG_NAME[r]).join(", ") || "keine"}) bleiben vollständig im ETF-Kern.</p></div>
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
      ${sat.ohneEtf.map((x) => `<div class="tx-none"><b>${esc(x.name)}: kein geeigneter Themen-ETF</b><p>${esc(x.hinweis)} Der Anteil von ${num(x.share, 1)} % bleibt im Regionen-Kern (Output 1 enthält dafür passende Einzeltitel).</p>${x.kandidaten.length ? `<p class="src">Geprüft, aber nicht verwendet: ${x.kandidaten.map((k) => `${esc(k.ticker || k.name)} (${esc(k.isin)}, ${k.groesseChfMio != null ? "ca. " + num(k.groesseChfMio, 0) + " Mio. CHF" : "keine Grösse"}, TER ${k.ter != null ? num(k.ter, 2) + " %" : "keine Daten"}: ${esc(k.grund)})`).join("; ")}.</p>` : ""}</div>`).join("")}`;
    const out2 = `
      <div class="card white"><h3>Output 2 · Allokation nur mit ETFs</h3>
      <p style="font-size:14px">Das ganze Vermögen über ${c.etfRows.filter((r) => r.w > 0.05).length + c.satRows2.length} liquide, günstige ETFs an der SIX (handelbar z. B. bei Saxo und Swissquote). Gewichtete TER: <b>${num(c.terGes, 2)} %</b> pro Jahr.</p>
      <p class="src">Auswahl je Baustein: aktive Linie aus dem ETF-Universum (justETF, abgerufen 06.12.2026, übernommen aus Advisor Bae), Fondsgrösse ≥ 300 Mio. CHF, dann tiefste TER, bei Gleichstand CHF-Handelslinie und grösserer Fonds. Themen-ETFs: SIX-kotiert, Fondsgrösse ≥ 200 Mio. CHF, ISIN, TER und Grösse laut justETF (${esc(thE.stand ? thE.stand.split("-").reverse().join(".") : "")}). Verfügbarkeit bei Saxo/Swissquote vor dem Kauf in der Handelsmaske prüfen.</p></div>
      <div class="tlist" style="margin-top:12px">${c.etfRows.filter((r) => r.w > 0.05).map((r) => etfRow(r, c.B)).join("")}
      ${c.ak.liq ? `<div class="etf-row"><div><b style="color:var(--ink)">Liquidität</b><div style="font-size:13px">Konto in CHF</div></div><div class="w">${num(c.ak.liq, 1)} %<div style="font:500 12px var(--b);color:var(--muted)">${c.B ? chf((c.B * c.ak.liq) / 100) : ""}</div></div></div>` : ""}</div>${sat2}`;
    return htmlCharts(c, st.out, anim) + (st.out === "1" ? out1 : out2);
  };

  const htmlMethode = (c) => {
    const er = haus.erwarteteRenditen.regionen;
    return `<p><b>1. Neutraler Anker:</b> Marktgewichte des MSCI ACWI (${esc(haus.marktGewichte.stand)}; ${esc(haus.marktGewichte.quelle)}).</p>
          <p><b>2. Konsens-Tilt:</b> Mittel der 10-Jahres-Renditeerwartungen von ${[...new Set(Object.values(er).flatMap((x) => x.werte.map((v) => v.haus)))].map(esc).join(", ")}. ${esc(haus.modell.tiltHinweis)} Ergebnis: ${["usa", "europa", "japan", "em"].map((r) => `${REG_NAME[r]} ×${num(c.tilt[r], 2)}`).join(", ")}.</p>
          <p><b>3. Heimmarkt:</b> ${esc(haus.modell.schweizHinweis)}</p>
          <p><b>4. Profil:</b> ${esc(haus.modell.aktienquote.hinweis)} Horizont-Obergrenze für «${esc(p.hKey)}»: ${haus.modell.horizontKappe[p.hKey]} %. ${esc(haus.modell.gold.hinweis)}</p>
          ${st.markus ? `<p><b>${esc(sicht.name)}:</b> ${esc(haus.markusSicht.hinweis)} Aktuelle Regionen-Faktoren: ${regs.map((r) => `${REG_NAME[r]} ×${num(sicht.regionFaktoren[r], 1)}`).join(", ")}.</p>` : ""}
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
      <p class="src" id="txhint" style="margin:-6px 0 12px">${anzahl ? `${anzahl} ${anzahl === 1 ? "Thema" : "Themen"} gewählt${begrenzt ? ` · begrenzt auf die Aktienquote (${num(c.ak.aktien, 0)} %)` : ""}${c.B ? ` · ${chf((c.B * sat.anteil) / 100)}` : ""}.` : "Noch kein Thema gewählt: Der Vorschlag besteht aus Regionen-Kern und allgemeinen Einzeltiteln. Wähle Themen aus, um sie ins Portfolio aufzunehmen."}</p>
      <div class="tx-grid" id="tx-grid" role="group" aria-label="Megathemen wählen">${karten}</div>
      <div class="sicht-actions"><button type="button" class="btn ghost small" id="tx-reset" ${anzahl ? "" : "disabled"}>Auswahl leeren</button></div>`;
  };

  const htmlSicht = (c) => {
    if (!st.markus) return "";
    const std = istStandard(sicht, haus, []);
    const slidersReg = regs.map((r) => `<div class="fsrow"><div class="fs-top"><span>${esc(REG_NAME[r])}</span><b id="lab-reg-${r}">${esc(faktorText(sicht.regionFaktoren[r], num))}</b></div>
      ${REG_HINT[r] ? `<div class="fs-sub">${esc(REG_HINT[r])}</div>` : ""}
      <input type="range" min="${FAKTOR_MIN}" max="${FAKTOR_MAX}" step="${FAKTOR_STEP}" value="${sicht.regionFaktoren[r]}" id="fak-reg-${r}" data-reg="${r}" aria-valuetext="${esc(faktorText(sicht.regionFaktoren[r], num))}"></div>`).join("");
    return `<div class="sicht-box" id="sicht-box">
      <h3 id="sicht-h">${esc(sicht.name)} einstellen</h3>
      <p class="lead">Faktoren relativ zur Hausmeinung: 0 = ganz raus, 1 = unverändert, bis 3 = dreifach. Die Vorschau und die Outputs darunter aktualisieren sich sofort. Gespeichert auf diesem Gerät.</p>
      <label class="field" style="margin-bottom:14px">Name der Sicht (optional)<input type="text" id="sicht-name" maxlength="60" value="${esc(sicht.name)}" placeholder="z. B. Markus' Sicht"></label>
      <div class="sicht-v" id="sicht-vorschau">${htmlVorschau(c)}</div>
      <h3 style="font-size:16px;margin:0 0 8px">Regionen</h3>
      <div class="fsgrid" id="sicht-regionen">${slidersReg}</div>
      <p class="lead" style="margin:6px 0 0">Megathemen wählst und gewichtest du weiter unten im Block «Megathemen im Anlagevorschlag». Ein Regionen-Faktor von 0 schliesst Titel dieser Region auch dort aus.
        <button type="button" class="btn ghost small" id="to-themen" style="margin-left:6px">Zu den Megathemen</button></p>
      <div class="sicht-actions"><button type="button" class="btn ghost small" id="sicht-reset" ${std ? "disabled" : ""}>Zurücksetzen auf Standard</button></div>
    </div>`;
  };

  const bindOut = () => {
    const etr = main.querySelector("#etr");
    if (etr) {
      etr.addEventListener("input", (e) => (main.querySelector("#etv").textContent = e.target.value + " %"));
      etr.addEventListener("change", (e) => { st.et = +e.target.value; rerender(); const n = main.querySelector("#etr"); if (n) n.focus(); });
    }
  };

  const patchAlloc = ({ ohneSicht = false } = {}) => {
    if (!ohneSicht) sichtSpeichern(sicht);
    const c = compute();
    // Beschriftungen der Themen-Regler und des Satelliten nachführen (ohne den Block neu zu zeichnen: Fokus bleibt)
    c.sat.themen.forEach((x) => { const lab = main.querySelector("#txl-" + x.id); if (lab) lab.textContent = thLabel(x, c); const inp = main.querySelector("#txw-" + x.id); if (inp) inp.setAttribute("aria-valuetext", thLabel(x, c)); });
    const hint = main.querySelector("#txhint"); if (hint && Object.keys(wahl.aktiv).length) hint.textContent = `${Object.keys(wahl.aktiv).length} ${Object.keys(wahl.aktiv).length === 1 ? "Thema" : "Themen"} gewählt${wahl.anteil > c.ak.aktien ? ` · begrenzt auf die Aktienquote (${num(c.ak.aktien, 0)} %)` : ""}${c.B ? ` · ${chf((c.B * c.sat.anteil) / 100)}` : ""}.`;
    const rb = main.querySelector("#regbars"); if (rb) rb.innerHTML = htmlRegbars(c);
    const vp = main.querySelector("#sicht-vorschau"); if (vp) vp.innerHTML = htmlVorschau(c);
    const md = main.querySelector("#sicht-methode"); if (md) md.innerHTML = htmlMethode(c);
    const op = main.querySelector("#out-panel"); if (op) { op.innerHTML = htmlOut(c, false); bindOut(); }
    const rst = main.querySelector("#sicht-reset"); if (rst) rst.disabled = istStandard(sicht, haus, []);
    main.querySelectorAll("#out-panel a[data-detail]").forEach((a) => a.addEventListener("click", () => sessionStorage.setItem("anlageY", String(window.scrollY))));
    reveal(main);
  };

  const render = () => {
    const c = compute();
    const sichtName = sicht.name || "Markus' Sicht";
    set(`<div class="wrap">
      ${segNav("anlage")}
      <section class="sec" style="padding-bottom:10px">
        <p class="eyebrow">Anlage · Dein Anlagevorschlag</p>
        <h1 style="margin:0 0 6px;font-size:clamp(26px,5vw,40px)">Anlagevorschlag für Typ «${esc(p.persona.name)}»</h1>
        <p class="profil-chip"><span class="av-s" aria-hidden="true">${icon(p.persona.icon)}</span><span>Risikoprofil <b>${p.risiko}</b>/100 · Horizont ${esc(FRAGEN[1].opts[gespeichert.antworten.horizont][0].toLowerCase())}</span><a href="#/profil">Profil ansehen oder ändern</a></p>
      </section>
      <section class="card white reveal" aria-labelledby="h-mix">
        <h2 id="h-mix" style="font-size:20px">Hausmeinung für dein Profil</h2>
        <div class="donut-wrap">${donut(c.parts, "Aktien:" + num(c.ak.aktien, 0) + " %")}
          <div class="alloc">${c.parts.map((x) => `<div class="arow" style="--c:${x.c}"><i></i><span>${x.n}</span><b>${num(x.w, 0)} %</b></div>`).join("")}
          <label class="field" style="margin-top:8px">Anlagebetrag in CHF (optional)<input type="text" inputmode="numeric" id="betrag" value="${st.betrag ? num(st.betrag, 0) : ""}" placeholder="z. B. 100’000"></label></div>
        </div>
        <label class="switch" style="margin-top:14px"><input type="checkbox" id="markus" ${st.markus ? "checked" : ""}><span><b style="color:var(--ink)" id="sicht-switch-name">${esc(sichtName)} zuschalten</b><br><small style="color:var(--muted)">${esc(haus.markusSicht.beschreibung)}</small></span></label>
        ${htmlSicht(c)}
        <h3 style="font-size:16px;margin-top:18px">Aktien nach Regionen</h3>
        <div class="regbars" id="regbars">${htmlRegbars(c)}</div>
        <label class="field" style="margin-top:12px"><span class="row"><span>Heimmarkt Schweiz (Anteil an den Aktien, vor persönlichem Faktor)</span><b id="chv">${num(st.schweiz, 0)} %</b></span><input type="range" min="0" max="60" step="5" value="${st.schweiz}" id="chr"></label>
        <details class="more"><summary>Wie die Hausmeinung entsteht</summary><div id="sicht-methode" style="font-size:13.5px;margin-top:8px">${htmlMethode(c)}</div></details>
      </section>
      <section class="card white reveal" id="themen-sec" aria-labelledby="h-thx" style="margin-top:18px">
        <h2 id="h-thx" style="font-size:20px">Megathemen im Anlagevorschlag</h2>
        <p style="font-size:14px;margin:0 0 10px">Nimm die Megathemen auf, die du im Portfolio haben willst: Thema antippen, mit dem Regler gewichten. Daraus entsteht ein <b>Satellit</b>: in Output 1 mit Einzeltiteln aus den Themen, in Output 2 mit passenden Themen-ETFs. Grafiken und der Vergleich in «Mein Portfolio» berücksichtigen die Auswahl. Gespeichert auf diesem Gerät.</p>
        <div id="themen-box">${htmlThemen(c)}</div>
      </section>
      <div class="tabs" role="tablist" aria-label="Umsetzung" style="margin-top:22px">
        <button class="tab" role="tab" data-out="1" aria-selected="${st.out === "1"}">Output 1 · Einzeltitel</button>
        <button class="tab" role="tab" data-out="2" aria-selected="${st.out === "2"}">Output 2 · ETFs</button>
        <a class="tab" role="tab" href="#/portfolio" aria-selected="false" data-output3>Output 3 · Mein Portfolio</a>
      </div>
      <section class="panel" role="tabpanel" id="out-panel">${htmlOut(c)}</section>
    </div>${DISCLAIMER}`, "Dein Ergebnis");
    const save = () => store.set("ergebnisOpt", st);
    const yKeep = () => window.scrollY;
    main.querySelector("#markus").addEventListener("change", (e) => { st.markus = e.target.checked; save(); if (st.markus) toastBadges(sichtBuchen(fertig.map((x) => x.id))); const y = yKeep(); render(); window.scrollTo(0, y); toast(st.markus ? `${sicht.name} ist eingeschaltet` : "Neutrale Hausmeinung"); const n = main.querySelector("#markus"); if (n) n.focus(); });
    main.querySelector("#chr").addEventListener("input", (e) => { main.querySelector("#chv").textContent = e.target.value + " %"; });
    main.querySelector("#chr").addEventListener("change", (e) => { st.schweiz = +e.target.value; save(); const y = yKeep(); render(); window.scrollTo(0, y); main.querySelector("#chr").focus(); });
    main.querySelector("#betrag").addEventListener("change", (e) => { st.betrag = parseInt(e.target.value.replace(/\D/g, "")) || 0; save(); const y = yKeep(); render(); window.scrollTo(0, y); });
    main.querySelectorAll("[data-out]").forEach((b) => b.addEventListener("click", () => { st.out = b.dataset.out; save(); const y = yKeep(); render(); window.scrollTo(0, y); const n = main.querySelector(`[data-out="${st.out}"]`); if (n) n.focus(); }));
    bindOut();
    const nameEl = main.querySelector("#sicht-name");
    if (nameEl) {
      nameEl.addEventListener("change", (e) => {
        sicht.name = (e.target.value || "").trim().slice(0, 60) || standardSicht(haus, []).name;
        e.target.value = sicht.name;
        sichtSpeichern(sicht);
        const sw = main.querySelector("#sicht-switch-name"); if (sw) sw.textContent = sicht.name + " zuschalten";
        const h = main.querySelector("#sicht-h"); if (h) h.textContent = sicht.name + " einstellen";
      });
    }
    main.querySelectorAll("[data-reg]").forEach((el) => {
      el.addEventListener("input", (e) => {
        const r = e.target.dataset.reg;
        sicht.regionFaktoren[r] = clampFaktor(e.target.value);
        const lab = main.querySelector("#lab-reg-" + r);
        const txt = faktorText(sicht.regionFaktoren[r], num);
        if (lab) lab.textContent = txt;
        e.target.setAttribute("aria-valuetext", txt);
        patchAlloc();
      });
    });
    const rst = main.querySelector("#sicht-reset");
    if (rst) rst.addEventListener("click", () => { sicht = sichtZuruecksetzen(haus, []); save(); const y = yKeep(); render(); window.scrollTo(0, y); toast("Standard wiederhergestellt (Europa stark unter, Japan über)"); });
    main.querySelectorAll("a[data-detail]").forEach((a) => a.addEventListener("click", () => sessionStorage.setItem("anlageY", String(window.scrollY))));
    const toT = main.querySelector("#to-themen"); if (toT) toT.addEventListener("click", () => { const t = main.querySelector("#themen-sec"); if (t) t.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }); });
    bindThemen();
    countUp(main);
    reveal(main);
  };
  const bindThemen = () => {
    const box = main.querySelector("#themen-box");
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
      if (wahl.aktiv[id] != null) { const m = thE.themen[id]; if (m && !m.etf) toast(themenName(id) + ": kein geeigneter Themen-ETF, siehe Output 2"); else toast(themenName(id) + " aufgenommen"); }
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
  const rerender = () => { store.set("ergebnisOpt", st); const y = window.scrollY; render(); window.scrollTo(0, y); reveal(main); };
  render();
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
  const [uni, k, etfDet] = await Promise.all([data.etfs(), data.kurse(), data.etfDetails()]);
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
  set(`<div class="wrap">
    <a class="back" href="${von === "portfolio" ? "#/portfolio" : "#/anlage"}">${icon("zurueck")} ${von === "portfolio" ? "Zurück zu Mein Portfolio" : "Zurück zum Anlagevorschlag"}</a>
    <header class="dhead">
      <div class="kv"><span class="pill dark">ETF</span><span class="pill">${esc(BAUSTEIN_NAME[e.baustein] || e.baustein)}</span><span class="pill">SIX · ${esc(e.ticker)}</span><span class="pill">${esc(e.ertrag)}</span></div>
      <h1 style="font-size:clamp(24px,5vw,40px);margin:6px 0 0">${esc(e.name)}</h1>
      <p style="margin:0;color:var(--muted)">${esc(e.index)} · ${esc(e.anbieter)} · ISIN ${esc(e.isin)}</p>
      <div class="dprice" style="margin-top:8px">${live.p ? `<b>${preis(live.p, cur)}</b>${live.r1t != null ? `<span class="${cls(live.r1t)}">${fpct(live.r1t, 2)} heute</span>` : ""}<span style="font-size:12.5px;color:var(--muted)">Stand ${datum(live.d)}${live.veraltet ? " (veraltet)" : ""}</span>` : `<span class="nodata">keine Kursdaten</span>`}</div>
    </header>
    <div class="tabs" role="tablist" aria-label="ETF">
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
        ${zeile("Saxo / Swissquote", esc(e.saxo), "vor dem Kauf in der Handelsmaske prüfen")}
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

// ------------------------------------------------------------ Info
async function viewInfo() {
  const [idx, kurse] = await Promise.all([data.index(), data.kurse()]);
  set(`<div class="wrap"><section class="sec" style="max-width:820px">
    <p class="eyebrow">Über die App</p><h1>Methodik, Quellen und Grenzen</h1>
    <h2 style="font-size:20px;margin-top:24px">Aktualität</h2>
    <p>Kurse: täglich (letzter Lauf ${datum(kurse.stand)}). Analysen, Kategorien und Gerüchte: wöchentlich (letzter Lauf ${datum(idx.stand)}).</p>
    <h2 style="font-size:20px;margin-top:24px">Ebene 1 · Hausmeinung</h2>
    <p>Neutral hergeleitet: Marktgewichte des MSCI ACWI als Anker, leicht geneigt nach den Langfrist-Renditeerwartungen grosser Häuser (Research Affiliates, Vanguard, J.P. Morgan, BlackRock), plus Heimmarkt Schweiz. Das Anlegerprofil bestimmt Aktienquote, Obligationen, Gold und Liquidität. «Markus' Sicht» ist eine zuschaltbare, persönliche Variante (Standard: Europa stark unter-, Japan übergewichtet) und lässt sich pro Region und Megathema mit Reglern anpassen. Die Einstellungen bleiben auf diesem Gerät und sind für eine spätere Synchronisation mit Logins vorbereitet. Referenzwährung CHF.</p>
    <h2 style="font-size:20px;margin-top:24px">Ebene 2 · Megathemen</h2>
    <p>Alle 18 Megathemen stehen in einer gemeinsamen, thematisch sortierten Liste. Pro Thema ein Kandidaten-Pool. Die Kategorien werden wöchentlich nach festen Regeln aus den Daten bestimmt: <b>Loosers</b> = schwächste 1-Jahres-Kursentwicklung, getrennt in «Meiden/Verkaufen» und «Erholungskandidaten»; <b>Leader</b> = grösster Börsenwert; <b>Rising Stars</b> = kleinere Titel mit stärkstem Wachstum und Momentum; <b>CH-Aktien</b> = grösste Schweizer Titel. Score und Fazit sind regelbasiert (Perzentile im Themen-Pool) und keine Empfehlung.</p>
    <h2 style="font-size:20px;margin-top:24px">Quellen</h2>
    <ul><li>Kurse, Kennzahlen, Analysten, Insider/Grossanleger: Yahoo Finance (inoffizielle API, teils verzögert)</li><li>ETF-Zusammensetzung (Länder, Branchen, grösste Positionen): justETF-Profilseiten, mit Stand je ETF; ETF-Kennzahlen (TER, Fondsgrösse, Replikation): justETF, 06.12.2026</li><li>Medienberichte: Yahoo Finance News und Google News (RSS, deutschsprachig)</li><li>Posts auf X: X-Suche nach Cashtag bzw. Firmenname</li><li>ETF-Universum: justETF (06.12.2026), übernommen aus Advisor Bae</li><li>Marktgewichte und Renditeerwartungen: MSCI, Research Affiliates, Vanguard, J.P. Morgan, BlackRock (Stand siehe Hausmeinung)</li></ul>
    <p>Fehlt ein Wert, steht «keine Daten» – es werden keine Zahlen geschätzt oder erfunden.</p>
    <h2 style="font-size:20px;margin-top:24px">Zugang</h2>
    <p>Version ${esc(CONFIG.version)} ist offen für alle, die den Link kennen (Modus «${esc(auth.modus)}»). Persönliche Logins sind vorbereitet und können später ergänzt werden. Dein Profil, deine persönliche Sicht und dein Entdecken-Fortschritt bleiben nur in diesem Browser gespeichert.</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn ghost small" id="reset">Mein Profil auf diesem Gerät löschen</button><button class="btn ghost small" id="reset-sicht">Persönliche Sicht zurücksetzen</button><button class="btn ghost small" id="reset-xp">Entdeckungs-Fortschritt löschen</button></div>
  </section></div>${DISCLAIMER}`, "Info");
  main.querySelector("#reset").addEventListener("click", () => { profilLoeschen(); toast("Profil gelöscht"); });
  main.querySelector("#reset-sicht").addEventListener("click", () => { store.del("sicht"); toast("Persönliche Sicht zurückgesetzt"); });
  main.querySelector("#reset-xp").addEventListener("click", () => { fortschrittLoeschen(); toast("Entdeckungs-Fortschritt gelöscht"); });
}

// ------------------------------------------------------------ Start
const pf = pfViews({ main, set, DISCLAIMER, segNav, umleiten, bindKurs, chipsHtml });
window.addEventListener("hashchange", route);
auth.ensureSession().then(route);
