// Anlageideen 4.0 · mb – vier Reiter: Woche, Portfolio (Kern und Megathemen), Lage (drei Ampeln ohne Geld), Mehr.
import { CONFIG } from "./config.js";
import { data, store, safeSym, prueferSetzen } from "./data.js";
import { esc, num, datum, icon, reveal, toast, reduced, donut } from "./ui.js";
import { FRAGEN, profil } from "./genius.js";
import { profilLaden, profilSpeichern, profilLoeschen } from "./profilstore.js";
import { megaSetzen, megaSchritt, betraege, wettenBetraege, modellA, sparplan, wetteStatus, etfVorschlag, themenBetraege, TOEPFE } from "./modell.js";
import { clampTranche } from "./tranchen.js";
import * as spiel from "./spiel.js";
import { wochenAktionen, kursVeraltet, isoWoche } from "./woche.js";
import { PRUEFER, codeErstellen, codeLesen, zusammenfassung, SCHLUESSEL } from "./sicherung.js";
import { grundFavorit, grundThema } from "./grund.js";
import { main, set, mehr, risiko, DISCLAIMER, RISIKO_WETTEN, RISIKO_A, RISIKO_D, kurs, pct, chf, curName, aufteilungLaden, aufteilungSpeichern, MONATE, MON_K, periodeText, SIGNAL, ring, richtungPill, kursChart, saisonBalken, animieren } from "./comp.js";

prueferSetzen(PRUEFER); // 3.3: gespeicherte Einstellungen werden beim Lesen geprüft

const REGION_NAME = { CH: "Schweiz", USA: "USA", Europa: "Europa", Japan: "Japan", Uebrige: "Übrige Industrieländer", EM: "Schwellenländer" };
const GRUPPE = { ch: "Schweiz", welt: "Welt", em: "Schwellenländer" };

// Megathemen: Themen in Reihenfolge der Attraktivität (Modellzahl der Themenanalyse), je mit ETFs, Aktien und vorgeschlagenem ETF.
function dThemen(idx, te, ta, kw = null) {
  const hatKurs = kw ? (s) => kw[s]?.p != null : null; // 3.3: ETF-Linien ohne Kurs werden nicht vorgeschlagen
  return [...idx.themen].sort((a, b) => (b.einschaetzung?.attraktivitaet ?? 0) - (a.einschaetzung?.attraktivitaet ?? 0) || (a.reihe ?? 99) - (b.reihe ?? 99)).map((t) => {
    const x = te.themen?.[t.id] || {};
    const etfs = x.etfs || [];
    return { id: t.id, t, info: x, etfs, aktien: ta.themen?.[t.id] || { ch: [], uebrige: [] }, etf: etfVorschlag(etfs, hatKurs) };
  });
}
const themenWahl = () => new Set((store.get("themenWahl", []) || []).filter((x) => typeof x === "string"));
const dBetraege = (liste, wahl, budget, tranche) => themenBetraege(liste.filter((x) => wahl.has(x.id)), budget, tranche);

function belohnen(id) { const a = spiel.verdienen(id); if (a) toast("Abzeichen: " + a.name + " (+" + a.xp + " XP)"); }
const fehlerBox = (e) => '<div class="wrap"><p class="notice warn" role="alert">Daten konnten nicht geladen werden (' + esc(e.message || e) + '). Bitte später erneut versuchen.</p></div>';
const kopf = (eyebrow, titel, text, extra = "") => '<header class="phead wrap"><p class="eyebrow">' + eyebrow + "</p><h1>" + titel + "</h1>" + (text ? '<p class="lead">' + text + "</p>" : "") + extra + "</header>";
const zurueck = (href, txt) => '<a class="back" data-back href="' + href + '">' + icon("zurueck") + esc(txt) + "</a>";
const pad2 = (n) => String(n).padStart(2, "0");
const heuteIso = () => { const d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };
// 3.3: sichtbares Abzeichen, wenn ein Kurs älter als 2 Handelstage ist
const kursAlt = (d) => (d && kursVeraltet(d, heuteIso()) ? ' <span class="pill warn kalt">Kurs vom ' + datum(d) + "</span>" : "");
const WTAG = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const wtag = (iso) => (iso ? WTAG[new Date(iso + "T12:00:00Z").getUTCDay()] + " " + datum(iso).slice(0, 6) : "–");
const sparTag = () => { const t = Number(store.get("sparTag", 25)); return t >= 1 && t <= 28 ? Math.round(t) : 25; };
const erledigtLaden = () => { const e = store.get("erledigt", {}); return e && typeof e === "object" && !Array.isArray(e) ? e : {}; };
const HAKEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

// ---------------------------------------------------------------- 4.0 · gemeinsame Bausteine
const ART = { kern: "Kern", mega: "Megathema" };
function heroSvg(art) {
  const linie = '<polyline points="18,92 62,74 96,82 136,52 172,62 214,34 252,44 300,18" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
  const sonne = '<circle cx="286" cy="26" r="14" fill="#fff" opacity=".35"/>';
  const ring = '<circle cx="64" cy="62" r="30" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="12"/><circle cx="64" cy="62" r="30" fill="none" stroke="#fff" stroke-width="12" stroke-dasharray="170 189" transform="rotate(-90 64 62)"/>';
  const ampel = '<rect x="40" y="18" width="44" height="92" rx="16" fill="#fff" opacity=".22"/><circle cx="62" cy="40" r="11" fill="#fff"/><circle cx="62" cy="64" r="11" fill="#fff" opacity=".7"/><circle cx="62" cy="88" r="11" fill="#fff" opacity=".45"/>';
  const links = art === "ampel" ? ampel : art === "donut" ? ring : "";
  const kurve = art === "linie" ? linie : '<polyline points="120,92 160,74 196,80 232,52 262,60 304,30" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
  return '<svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + sonne + links + kurve + "</svg>";
}
const hero = (eyebrow, titel, text, art = "linie") => '<header class="hero wrap"><div class="hero-bild">' + heroSvg(art) + '</div><p class="eyebrow">' + eyebrow + "</p><h1>" + titel + "</h1>" + (text ? '<p class="lead">' + text + "</p>" : "") + "</header>";
const kachel = (href, farbe, ic, titel, text, id = "") => '<a class="kachel k-' + farbe + '" href="' + href + '"' + (id ? ' id="' + id + '"' : "") + '><span class="k-ico">' + icon(ic) + "</span><b>" + titel + "</b><small>" + text + "</small></a>";
const wochenSpanne = (wo) => (wo.mo.slice(0, 7) === wo.fr.slice(0, 7) ? wo.mo.slice(8) + ".–" + datum(wo.fr) : datum(wo.mo) + "–" + datum(wo.fr));

// ---------------------------------------------------------------- Woche
async function viewWoche() {
  const pr = profilLaden();
  const p = pr?.abgeleitet;
  const [kurse, idx, te, ta, haus, uni, lb, bo] = await Promise.all([data.kurse(), data.index(), data.themenEtfs(), data.themenAktien(), p ? data.haus() : null, p ? data.etfs() : null, data.lagebild(), data.beobachtung()]);
  const auf = aufteilungLaden();
  const bt = betraege(auf);
  const heute = heuteIso();
  const lage = [ampelKonjunktur(lb), ampelTrend(lb), ampelTeuerung(bo)];
  const lageTxt = lage.map((x) => x.kurz + ": " + x.wort).join(" · ");
  const kacheln = (spar) => '<div class="kacheln">' +
    kachel("#/portfolio", "lav", "kuchen", "Portfolio", "Kern " + auf.a + " % · Megathemen " + auf.d + " %", "k-portfolio") +
    kachel("#/lage", "pink", "radar", "Lage", esc(lageTxt), "k-lage") +
    kachel("#/portfolio/kern", "peach", "kalender", "Sparplan", spar ? chf(spar.betrag) + " am " + spar.tag + ". des Monats" : "noch nicht eingerichtet", "k-spar") +
    kachel("#/methodik", "blue", "info", "Methodik", "Wie die App testet und rechnet", "k-methodik") + "</div>";
  if (!p) {
    const wo = isoWoche(heute);
    set(hero("KW " + wo.kw + " · " + wochenSpanne(wo), "Diese Woche: Profil bestimmen", "Das ist der einzige Schritt. 5 kurze Fragen, etwa 1 Minute – danach zeigt die App deinen Kern, den Sparplan und was wann zu kaufen ist.") +
      '<div class="wrap stack"><div class="card aufgabe" id="profil-aufgabe"><p class="aufgabe-t"><b>Profil bestimmen</b></p><p class="src">Deine Antworten bleiben auf diesem Gerät.</p><p class="row"><a class="btn" href="#/profil/quiz">Profil bestimmen</a><a class="btn ghost" href="#/sicherung">Sicherung einlesen</a></p></div>' +
      kacheln(null) + "</div>", "Woche");
    return;
  }
  const m = haus && uni ? modellA({ haus, etfs: uni.etfs }, p, bt.a, auf.tranche) : null;
  const kw = kurse.werte || {};
  const dl = dThemen(idx, te, ta, kw), wahl = themenWahl();
  const db = dBetraege(dl, wahl, bt.d, auf.tranche);
  const erst = [];
  if (m && bt.a > 0) erst.push({ key: "erst-A", titel: "Kern aufbauen", chf: bt.a, href: "#/portfolio/kern", art: "kern", text: m.positionen.length + " ETF-Positionen nach deinem Profil" });
  dl.filter((x) => wahl.has(x.id) && db.proThema[x.id]?.chf > 0).forEach((x) => { const k = kw[x.etf.linie.s]; erst.push({ key: "erst-D-" + x.id, titel: x.t.name + " (" + x.etf.linie.ticker + ")", chf: db.proThema[x.id].chf, href: "#/portfolio/megathemen/" + x.id, art: "mega", kurs: k ? { p: k.p, cur: k.cur, d: k.d } : null, text: "Erstkauf Megathema" }); });
  const erledigt = erledigtLaden();
  const spar = m && bt.a > 0 && (auf.sparplan || 0) > 0 ? { betrag: auf.sparplan, tag: sparTag() } : null;
  const r = wochenAktionen({ heute, spar, erstkaeufe: erst, erledigt: new Set(Object.keys(erledigt)), jahrescheck: m && bt.a + bt.d > 0 });
  const wo = r.woche;
  const zeile = (z, fertig) => {
    const sub = z.typ === "jahrescheck" ? esc(z.info) : (z.kurs ? kurs(z.kurs.p, z.kurs.cur) + " (" + datum(z.kurs.d).slice(0, 6) + ")" + kursAlt(z.kurs.d) : esc(z.info));
    return '<li class="todo' + (fertig ? " done" : "") + '"><a class="todo-a" href="' + z.href + '"><span class="tdot ' + z.art + '" aria-hidden="true"></span>' +
      '<span class="pn"><b>' + esc(z.titel) + '</b><small><span class="act">' + esc(z.aktion) + "</span> bis " + wtag(z.frist) + " · " + (ART[z.art] || "") + " · " + sub + "</small></span>" +
      (z.chf > 0 ? '<span class="pv"><b>' + chf(z.chf) + "</b></span>" : "") + "</a>" +
      '<button type="button" class="todo-ok" data-key="' + esc(z.key) + '" aria-pressed="' + !!fertig + '" aria-label="' + (fertig ? "Wieder offen: " : "Erledigt: ") + esc(z.aktion + " " + z.titel) + '">' + HAKEN + "</button></li>";
  };
  const nt = r.naechste;
  const ntTag = (iso) => wtag(iso) + iso.slice(0, 4);
  const offen = r.zeilen.length;
  const titel = offen ? "Diese Woche zu tun" : r.erledigt.length ? "Alles erledigt" : "Diese Woche nichts zu tun";
  const lead = offen ? (offen === 1 ? "Ein Schritt" : offen + " Schritte") + " bis Freitag, " + datum(wo.fr) + " – passend zu deinem Profil und deiner Aufteilung." : "Bis Freitag, " + datum(wo.fr) + ", steht kein Kauf an.";
  const naechst = !offen ? '<div class="card" id="naechst"><p class="eyebrow">Nächster Schritt</p>' + (nt ? '<p class="naechst-t"><b>' + esc(nt.text) + "</b> · " + ntTag(nt.datum) + (nt.chf > 0 ? " · " + chf(nt.chf) : "") + '</p><p class="src"><a href="' + nt.href + '">' + (nt.typ === "jahrescheck" ? "Aufteilung ansehen" : "Sparplan ansehen") + "</a></p>" : '<p class="naechst-t"><b>Kein Termin geplant.</b></p><p class="src"><a href="#/portfolio/kern">Sparplan einrichten</a></p>') + "</div>" : "";
  set(hero("KW " + wo.kw + " · " + wochenSpanne(wo), titel, lead) + '<div class="wrap stack">' +
    (offen ? '<ol class="card todos" aria-label="Schritte dieser Woche">' + r.zeilen.map((z) => zeile(z, false)).join("") + "</ol>" : naechst) +
    (r.erledigt.length ? '<details class="card mehr"><summary>Erledigt (' + r.erledigt.length + ')</summary><ol class="todos">' + r.erledigt.map((z) => zeile(z, true)).join("") + "</ol></details>" : "") +
    kacheln(spar) +
    '<details class="mehr-txt"><summary>Wie entsteht die Liste?</summary><p class="src">Die Liste enthält nur Schritte mit Geld: den Sparplan an deinem Ausführungstag (' + sparTag() + '. des Monats, sonst nächster Handelstag), Erstkäufe für den Kern und gewählte Megathemen, bis du sie abhakst, und einmal im Jahr in der ersten Handelswoche den Jahrescheck (Aufteilung zurück aufs Ziel). Verkauft wird nichts, ausser du schichtest beim Jahrescheck um. Taktische Signale zu Konjunktur und Trend erzeugen nie eine Aufgabe – keines hat den Test bestanden (<a href="#/methodik/analyse36">Methodik</a>). Beträge aus deiner Aufteilung, Kurse mit Datum (Yahoo Finance, verzögert).</p></details></div>', "Woche");
  main().querySelectorAll(".todo-ok").forEach((b) => b.addEventListener("click", () => {
    const e = erledigtLaden(); const k = b.dataset.key;
    if (e[k]) delete e[k]; else e[k] = heute;
    store.set("erledigt", e);
    toast(e[k] ? "Als erledigt markiert" : "Wieder offen");
    viewWoche();
  }));
  reveal(main());
}

// ---------------------------------------------------------------- Portfolio: Aufteilung, Kern, Megathemen
async function viewPortfolio(sub = "aufteilung", offen = null) {
  const pr = profilLaden();
  const p = pr?.abgeleitet;
  const [haus, uni, idx, te, ta, ku] = await Promise.all([data.haus(), data.etfs(), data.index(), data.themenEtfs(), data.themenAktien(), data.kurse()]);
  let roh = null; try { roh = JSON.parse(localStorage.getItem(CONFIG.speicherPrefix + "aufteilung") || "null"); } catch {} // roh, vor der Prüfung (die B+C schon in den Kern legt)
  const altBC = roh && typeof roh === "object" ? (Number(roh.b) || 0) + (Number(roh.c) || 0) : 0;
  let auf = aufteilungLaden();
  if (altBC > 0) aufteilungSpeichern(auf); // 4.0: B und C einmalig in den Kern übernommen
  const liste = dThemen(idx, te, ta, ku.werte || {});
  let wahl = themenWahl();
  const $ = (id) => document.getElementById(id);
  // Aufteilung
  const pAuf = (altBC > 0 ? '<p class="notice" id="migr">Seit Version 4.0 gibt es nur noch Kern und Megathemen. Dein früherer Anteil für Konjunktur und Trend (' + altBC + ' %) liegt jetzt im Kern.</p>' : "") +
    '<div class="card"><label class="fld" for="verm">Vermögen in CHF</label><input id="verm" class="inp" inputmode="numeric" autocomplete="off" value="' + num(auf.vermoegen, 0) + '"><p class="src">Beispielwert, bitte anpassen. Gespeichert nur auf diesem Gerät.</p></div>' +
    '<div class="card regler1"><div class="rg-kopf"><span class="rk kern"><small>Kern</small><output id="o-kern" for="r-mega"></output></span><span class="rk mega"><small>Megathemen</small><output id="o-mega" for="r-mega"></output></span></div>' +
    '<div class="rg-zeile"><button type="button" class="rg-btn" data-r="-1" id="m-mega" aria-label="Megathemen um 5 % verringern" aria-controls="r-mega">−</button>' +
    '<input type="range" id="r-mega" min="0" max="100" step="5" value="' + auf.d + '" aria-label="Anteil Megathemen" aria-describedby="h-mega">' +
    '<button type="button" class="rg-btn" data-r="1" id="p-mega" aria-label="Megathemen um 5 % erhöhen" aria-controls="r-mega">+</button></div>' +
    '<div class="aufbar" aria-hidden="true"><i id="b-kern"></i><i id="b-mega"></i></div><p class="src" id="h-mega"></p>' +
    '<p class="src rg-hilfe">Der Regler bewegt sich nur, wenn du den Griff waagrecht ziehst – Scrollen und Tippen auf die Spur verändern nichts. Jeder Schritt sind 5 %.</p></div>' +
    '<details class="card mehr"><summary>Mindesttranche je Position</summary><label class="fld" for="tr">Mindesttranche (CHF)</label><input id="tr" class="inp" inputmode="numeric" autocomplete="off" value="' + num(auf.tranche, 0) + '"><p class="src">Kleinere Positionen lohnen sich wegen Courtagen kaum. Standard CHF 5’000.</p><button type="button" class="btn ghost small" id="std">Standard wiederherstellen</button></details>';
  // Kern
  const bt0 = betraege(auf);
  const m = p ? modellA({ haus, etfs: uni.etfs }, p, bt0.a, auf.tranche) : null;
  let pKern;
  if (!m) {
    pKern = '<div class="card aufgabe"><p class="aufgabe-t"><b>Profil fehlt</b></p><p class="src">Mit 5 kurzen Fragen bestimmst du dein Risikoprofil. Daraus entsteht der Kern.</p><p><a class="btn" href="#/profil/quiz">Profil bestimmen</a></p></div>';
  } else {
    const kl = ["aktien", "obli", "gold", "liq"].map((k) => ({ n: KLASSE[k][0], w: m.ak[k], c: KLASSE[k][1] }));
    const P = m.positionen;
    const gruppe = (titel, xs) => (xs.length ? '<h2 class="lh">' + titel + '</h2><ul class="plist">' + xs.map(posZeile).join("") + "</ul>" : "");
    pKern = '<div class="card"><div class="alloc"><div>' + donut(kl, "Aktien:" + m.ak.aktien + " %") + '</div><ul class="legend">' + kl.map((x) => '<li><i style="background:' + x.c + '"></i>' + x.n + "<b>" + x.w + "\u00a0%</b></li>").join("") + "</ul></div>" +
      '<p class="src">Profil «' + esc(p.persona.name) + "» (Risiko " + p.risiko + "/100) · " + chf(bt0.a) + " im Kern. Regionen nach MSCI-ACWI-Gewichten (Stand " + esc(haus.stand) + ').</p>' +
      (m.entfernt.length ? '<p class="notice">' + m.entfernt.length + " kleine Position(en) unter der Mindesttranche von " + chf(auf.tranche) + " wurden auf die übrigen Positionen derselben Anlageklasse verteilt.</p>" : "") +
      gruppe("Aktien über ETFs", P.filter((x) => x.baustein === "kern")) + gruppe("Obligationen und Gold", P.filter((x) => x.baustein === "obli" || x.baustein === "gold")) + gruppe("Liquidität", P.filter((x) => x.baustein === "liq")) +
      '<p class="notice" id="ohne-einzeltitel"><b>Keine Einzeltitel.</b> Die früheren Einzeltitel-Favoriten haben den strengen Test nicht bestanden. Der Kern besteht deshalb nur aus ETFs. <a href="#/methodik/analyse37">So wurde getestet</a></p></div>' +
      '<div class="card" id="sparplan"><h2 class="h3">Sparplan</h2><label class="fld" for="spar">Monatlicher Betrag (CHF)</label><input id="spar" class="inp" inputmode="numeric" autocomplete="off" value="' + num(auf.sparplan || 0, 0) + '"><label class="fld" for="spartag">Ausführungstag im Monat (1–28)</label><input id="spartag" class="inp" type="number" inputmode="numeric" min="1" max="28" value="' + sparTag() + '"><p class="src">Erscheint in «Woche»; fällt der Tag auf ein Wochenende oder einen Feiertag, gilt der nächste Handelstag.</p><div id="sparliste" aria-live="polite"></div><p class="src">Nur in die ETFs des Kerns, im gleichen Verhältnis. Beträge unter CHF 50 gehen in die grösste Position. Ob ein ETF bei deiner Bank als Sparplan verfügbar ist, bitte vorher prüfen.</p></div>';
  }
  pKern += risiko(RISIKO_A, "Verluste von 30 % und mehr möglich");
  // Megathemen
  const nEtf = (x) => x.etfs.reduce((s, e) => s + (e.linien || []).length, 0);
  const nAkt = (x) => (x.aktien.ch || []).length + (x.aktien.uebrige || []).length;
  const karte = (x) => '<li class="card dth" id="dt-' + x.id + '" style="--tc:' + esc(x.t.farbe || "#7C3AED") + '"><div class="dth-top"><span class="tdot2" aria-hidden="true"></span><span class="pn"><h3 class="h3">' + esc(x.t.name) + "</h3><small>" + esc(x.t.kurz) + '</small></span><span class="pv" id="dv-' + x.id + '"></span></div>' +
    '<div class="switch-row"><span><b id="dl-' + x.id + '">In den Vorschlag</b><small id="ds-' + x.id + '">' + (x.etf ? "ETF: " + esc(x.etf.etf.name) + " (" + esc(x.etf.linie.ccy) + "-Linie)" : "Kein ETF, der die Kriterien erfüllt – kein Betrag") + '</small></span><button type="button" role="switch" class="switch" data-id="' + x.id + '" aria-labelledby="dl-' + x.id + " dn-" + x.id + '" aria-checked="' + wahl.has(x.id) + '"><i></i><span class="sr-only" id="dn-' + x.id + '">' + esc(x.t.name) + "</span></button></div>" +
    '<details data-id="' + x.id + '"' + (x.id === offen ? " open" : "") + "><summary>Titel anzeigen <small>" + nEtf(x) + " ETF-Linien · " + nAkt(x) + ' Aktien</small></summary><div class="dth-in">' + (x.id === offen ? dInhalt(x) : "") + "</div></details></li>";
  const pMega = '<p class="notice warn" id="mega-wette"><b>Bewusste Wette, nicht statistisch belegt.</b> Megathemen sind eine Beimischung aus Überzeugung. Ein Test, dass sie den Weltmarkt schlagen, gibt es nicht.</p>' +
    '<div class="card" id="dsum" aria-live="polite"></div><div class="row"><button type="button" class="btn ghost small" id="d-alle">Alle wählen</button><button type="button" class="btn ghost small" id="d-keine">Keine wählen</button></div>' +
    '<ul class="dlist">' + liste.map(karte).join("") + "</ul>" +
    '<details class="mehr-txt"><summary>Reihenfolge und Quellen</summary><p class="src">' + liste.length + " Themen. Reihenfolge nach Attraktivität 1–5 (Mittel aus Wachstum, Analystenpotenzial, Bewertung und Momentum der Titel je Thema; Modellzahl, wöchentlich neu, nicht getestet). Je Thema ein ETF: passend vor teilweise, CHF-Linie an der SIX bevorzugt, Fondsgrösse mindestens 200 Mio. CHF. ETFs: " + esc(te.quelle || "") + (te.stand ? ", Stand " + datum(te.stand) : "") + ". Aktien: " + esc(ta.quelle || "") + (ta.stand ? ", Stand " + datum(ta.stand) : "") + ".</p></details>" +
    risiko(RISIKO_D, "konzentriert, Verluste von 50 % und mehr möglich");
  set(hero("Portfolio", "Kern und Megathemen", "Der Kern trägt dein Vermögen. Megathemen sind eine bewusste, kleine Beimischung.", "donut") +
    '<div class="wrap">' + tabs("tp", [["aufteilung", "Aufteilung"], ["kern", "Kern"], ["megathemen", "Megathemen"]], sub) +
    '<section id="pan-aufteilung" role="tabpanel" aria-labelledby="tab-aufteilung" class="stack"' + (sub !== "aufteilung" ? " hidden" : "") + ">" + pAuf + "</section>" +
    '<section id="pan-kern" role="tabpanel" aria-labelledby="tab-kern" class="stack"' + (sub !== "kern" ? " hidden" : "") + ">" + pKern + "</section>" +
    '<section id="pan-megathemen" role="tabpanel" aria-labelledby="tab-megathemen" class="stack"' + (sub !== "megathemen" ? " hidden" : "") + ">" + pMega + "</section></div>", "Portfolio");
  tabsBinden("tp", (k) => history.replaceState(null, "", "#/portfolio/" + k));
  // Regler Kern ↔ Megathemen
  const zahl = (s) => Number(String(s).replace(/[^\d]/g, "")) || 0;
  function zeichnen() {
    const bt = betraege(auf);
    const inp = $("r-mega");
    inp.value = auf.d; inp.style.setProperty("--fill", auf.d + "%");
    inp.setAttribute("aria-valuetext", "Megathemen " + auf.d + " Prozent, " + chf(bt.d) + "; Kern " + auf.a + " Prozent, " + chf(bt.a));
    $("o-kern").innerHTML = "<b>" + auf.a + "\u00a0%</b> " + chf(bt.a);
    $("o-mega").innerHTML = "<b>" + auf.d + "\u00a0%</b> " + chf(bt.d);
    $("b-kern").style.width = auf.a + "%"; $("b-mega").style.width = auf.d + "%";
    const xd = dBetraege(liste, wahl, bt.d, auf.tranche);
    $("h-mega").textContent = !(auf.d > 0) ? "Megathemen 0 %: alles im Kern." : !wahl.size ? "Noch keine Megathemen gewählt – wähle sie im Reiter «Megathemen»." : xd.n ? xd.n + " von " + xd.nGewaehlt + " gewählten Megathemen à " + chf(xd.jeThema) + "." : xd.nMitEtf ? "Zu wenig für eine Tranche – keine Position." : "Kein gewähltes Thema mit passendem ETF.";
    zeichnenMega();
  }
  function zeichnenMega() {
    const bt = betraege(auf);
    const dbx = dBetraege(liste, wahl, bt.d, auf.tranche);
    liste.forEach((x) => {
      const b = dbx.proThema[x.id];
      $("dv-" + x.id).innerHTML = wahl.has(x.id) ? (b?.chf > 0 ? "<b>" + chf(b.chf) + "</b><small>Vorschlag</small>" : "<b>CHF 0</b><small>" + (b?.grund === "kein-etf" ? "kein ETF" : "zu wenig Betrag") + "</small>") : "<small>nicht gewählt</small>";
      main().querySelector('.switch[data-id="' + x.id + '"]').setAttribute("aria-checked", wahl.has(x.id));
    });
    const gew = liste.filter((x) => wahl.has(x.id));
    const ohne = gew.filter((x) => !x.etf);
    const mit = gew.filter((x) => dbx.proThema[x.id]?.chf > 0);
    $("dsum").innerHTML = '<h2 class="h3">Vorschlag Megathemen</h2><p>' + chf(bt.d) + " (" + auf.d + "\u00a0% deines Vermögens) · Mindesttranche " + chf(auf.tranche) + "</p>" +
      (!gew.length ? '<p class="notice">Noch keine Themen gewählt. Schalte unten «In den Vorschlag» ein.</p>' :
        (mit.length ? '<ul class="plist">' + mit.map((x) => '<li><a class="prow" href="#/etf/' + encodeURIComponent(x.etf.linie.s) + '"><span class="pn"><b>' + esc(x.t.name) + "</b><small>" + esc(x.etf.etf.name) + " · " + esc(x.etf.linie.ticker) + " (" + esc(x.etf.linie.ccy) + ')</small></span><span class="pv"><b>' + chf(dbx.proThema[x.id].chf) + "</b></span></a></li>").join("") + "</ul>" : "") +
        (dbx.n < dbx.nMitEtf ? '<p class="notice warn">Mit ' + chf(bt.d) + " und einer Mindesttranche von " + chf(auf.tranche) + " reicht es für " + dbx.n + " von " + dbx.nMitEtf + " gewählten Themen mit ETF; die attraktivsten erhalten einen Betrag.</p>" : "") +
        (ohne.length ? '<p class="notice">Ohne ETF, der die Kriterien erfüllt (kein Betrag): ' + ohne.map((x) => esc(x.t.name)).join(", ") + ".</p>" : ""));
  }
  const speichern = () => { aufteilungSpeichern(auf); belohnen("aufteilung"); };
  const setzen = (neu) => { if (neu.d !== auf.d || neu.a !== auf.a) { auf = neu; zeichnen(); return true; } return false; };
  main().querySelectorAll(".rg-btn").forEach((b) => b.addEventListener("click", () => { if (setzen(megaSchritt(auf, Number(b.dataset.r)))) speichern(); }));
  const inp = $("r-mega");
  const GRIFF = 14, SCHWELLE = 6;
  const griffX = () => { const r = inp.getBoundingClientRect(); return r.left + GRIFF + ((Number(inp.value) || 0) / 100) * (r.width - 2 * GRIFF); };
  let z = null;
  inp.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    inp.focus({ preventScroll: true });
    const rr = inp.getBoundingClientRect();
    const aufGriff = Math.abs(e.clientX - griffX()) <= 24 && Math.abs(e.clientY - (rr.top + rr.height / 2)) <= 24;
    z = { id: e.pointerId, x: e.clientX, y: e.clientY, aktiv: aufGriff, zieht: false, dx: e.clientX - griffX(), start: { ...auf } };
  });
  inp.addEventListener("pointermove", (e) => {
    if (!z || e.pointerId !== z.id || !z.aktiv) return;
    const dx = e.clientX - z.x, dy = e.clientY - z.y;
    if (!z.zieht) {
      if (Math.abs(dy) > SCHWELLE && Math.abs(dy) >= Math.abs(dx)) { z.aktiv = false; return; }
      if (Math.abs(dx) < SCHWELLE || Math.abs(dx) <= Math.abs(dy)) return;
      z.zieht = true;
      try { inp.setPointerCapture(e.pointerId); } catch {}
      inp.classList.add("zieht");
    }
    const r = inp.getBoundingClientRect();
    const q = Math.max(0, Math.min(1, (e.clientX - z.dx - r.left - GRIFF) / (r.width - 2 * GRIFF)));
    setzen(megaSetzen(auf, Math.round(q * 100)));
  });
  const ende = (e, abbruch) => {
    if (!z || e.pointerId !== z.id) return;
    if (abbruch && z.zieht) auf = z.start;
    const geaendert = z.zieht && (auf.d !== z.start.d);
    z = null; inp.classList.remove("zieht");
    zeichnen();
    if (geaendert) speichern();
  };
  inp.addEventListener("pointerup", (e) => ende(e, false));
  inp.addEventListener("pointercancel", (e) => ende(e, true));
  inp.addEventListener("keydown", (e) => {
    const rr = { ArrowRight: 1, ArrowUp: 1, PageUp: 1, ArrowLeft: -1, ArrowDown: -1, PageDown: -1 }[e.key];
    if (rr) { e.preventDefault(); if (setzen(megaSchritt(auf, rr))) speichern(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); if (setzen(megaSetzen(auf, e.key === "Home" ? 0 : 100))) speichern(); }
  });
  inp.addEventListener("input", () => { if (z) return; const v = Number(inp.value); if (v !== auf.d) setzen(megaSetzen(auf, v)); });
  inp.addEventListener("change", () => { if (!z) speichern(); });
  $("verm").addEventListener("change", (e) => { auf.vermoegen = zahl(e.target.value); e.target.value = num(auf.vermoegen, 0); zeichnen(); speichern(); });
  $("tr").addEventListener("change", (e) => { auf.tranche = clampTranche(e.target.value); e.target.value = num(auf.tranche, 0); zeichnen(); speichern(); });
  $("std").addEventListener("click", () => { auf.tranche = 5000; $("tr").value = num(5000, 0); zeichnen(); speichern(); toast("Mindesttranche auf CHF 5’000 gesetzt"); });
  // Megathemen-Schalter
  const themenSpeichern = () => { store.set("themenWahl", [...wahl]); belohnen("themen"); };
  main().querySelectorAll(".switch[data-id]").forEach((b) => b.addEventListener("click", () => { const id = b.dataset.id; if (wahl.has(id)) wahl.delete(id); else wahl.add(id); themenSpeichern(); zeichnen(); }));
  $("d-alle").addEventListener("click", () => { wahl = new Set(liste.map((x) => x.id)); themenSpeichern(); zeichnen(); toast("Alle Themen gewählt"); });
  $("d-keine").addEventListener("click", () => { wahl = new Set(); themenSpeichern(); zeichnen(); toast("Keine Themen gewählt"); });
  main().querySelectorAll("details[data-id]").forEach((d) => d.addEventListener("toggle", () => { const inn = d.querySelector(".dth-in"); if (d.open && !inn.innerHTML) inn.innerHTML = dInhalt(liste.find((x) => x.id === d.dataset.id)); }));
  // Sparplan
  if (m) {
    const sp = $("spar");
    const zeichneSpar = () => {
      const v = zahl(sp.value);
      const rows = sparplan(m.positionen, v);
      $("sparliste").innerHTML = rows.length ? '<ul class="plist">' + rows.map((r) => '<li><a class="prow" href="' + etfHref(r.e) + '"><span class="pn"><b>' + esc(r.e.name) + "</b><small>" + esc(r.e.ticker) + " · " + esc(r.name) + '</small></span><span class="pv"><b>' + chf(r.chf) + "</b><small>pro Monat</small></span></a></li>").join("") + '</ul><p class="src">Pro Jahr: ' + chf(v * 12) + ".</p>" : '<p class="nodata">Kein Betrag – kein Sparplan.</p>';
      return v;
    };
    sp.addEventListener("change", () => { const v = zeichneSpar(); sp.value = num(v, 0); auf.sparplan = v; aufteilungSpeichern(auf); belohnen("sparplan"); });
    zeichneSpar();
    const tg = $("spartag");
    tg.addEventListener("change", () => { const v = Math.min(28, Math.max(1, Math.round(Number(tg.value) || 25))); tg.value = v; store.set("sparTag", v); toast("Sparplan am " + v + ". des Monats"); });
  }
  zeichnen();
  reveal(main());
  if (offen && $("dt-" + offen)) setTimeout(() => $("dt-" + offen).scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" }), 0);
}

// ---------------------------------------------------------------- Lage: drei Ampeln
const AMPEL_WORT = { gruen: "grün", gelb: "gelb", rot: "rot" };
const KURZNAME = { T10Y3M: "Zinsen lang gegen kurz", T10Y2Y: "Zinsen lang gegen mittel", BAA10Y: "Zinsaufschlag für Firmen", CPI: "Teuerung", UNRATE: "Arbeitslosigkeit" };
const istAlt = (x) => !x || !x.stand || tageSeit(x.stand) > (x.takt === "monat" ? 100 : 7);
function ampelKonjunktur(lb) {
  const ind = lb?.b?.indikatoren;
  const leer = { id: "konj", kurz: "Konjunktur", titel: "Konjunktur & Zinsen", farbe: null, wort: "keine Daten", text: "Die Daten konnten nicht geladen werden.", stand: "" };
  if (!ind) return leer;
  const xs = Object.entries(ind).filter(([, x]) => x.ampel);
  if (!xs.length) return leer;
  const rot = xs.filter(([, x]) => x.ampel === "rot"), gelb = xs.filter(([, x]) => x.ampel === "gelb");
  const namen = (l) => l.map(([k, x]) => (KURZNAME[k] || x.name) + " (" + x.text + ")").join(", ");
  const farbe = rot.length ? "rot" : gelb.length ? "gelb" : "gruen";
  const wort = rot.length ? "Warnzeichen" : gelb.length ? "Gemischt" : "Ruhig";
  const text = rot.length ? "Ein klassisches Warnzeichen für eine Rezession leuchtet: " + namen(rot) + "." + (gelb.length ? " Genauer hinschauen: " + namen(gelb) + "." : "")
    : gelb.length ? "Kein Alarm, aber genauer hinschauen: " + namen(gelb) + ". " + (xs.length - gelb.length) + " von " + xs.length + " Anzeichen sind unauffällig."
    : "Zinsen, Firmenkredite, Teuerung und Arbeitsmarkt zeigen keine Warnzeichen.";
  const alt = xs.filter(([, x]) => istAlt(x)).length;
  const neu = xs.map(([, x]) => x.stand).filter(Boolean).sort().pop();
  return { id: "konj", kurz: "Konjunktur", titel: "Konjunktur & Zinsen", farbe, wort, text, stand: "Stand bis " + datum(neu) + (alt ? ' <span class="pill warn">' + alt + " Wert" + (alt === 1 ? "" : "e") + " veraltet</span>" : "") };
}
function ampelTrend(lb) {
  const a = lb?.c?.acwi;
  if (!a) return { id: "trend", kurz: "Trend", titel: "Trend der Weltbörsen", farbe: null, wort: "keine Daten", text: "Die Daten konnten nicht geladen werden.", stand: "" };
  const ue = (v) => (v ? "über" : "unter");
  let farbe, wort;
  if (a.ueber && a.ueber8) { farbe = "gruen"; wort = "Aufwärts"; }
  else if (!a.ueber && !a.ueber8 && a.abstand < -5) { farbe = "rot"; wort = "Abwärts"; }
  else if (!a.ueber && !a.ueber8) { farbe = "gelb"; wort = "Schwach"; }
  else { farbe = "gelb"; wort = "Unentschieden"; }
  const text = "Welt-Aktien in CHF liegen " + num(Math.abs(a.abstand), 1) + "\u00a0% " + ue(a.ueber) + " ihrem Durchschnitt der letzten 200 Handelstage und " + num(Math.abs(a.abstand8), 1) + "\u00a0% " + ue(a.ueber8) + " dem Mittel der letzten 8 Monate (vorläufig bis Monatsende).";
  return { id: "trend", kurz: "Trend", titel: "Trend der Weltbörsen", farbe, wort, text, stand: lbStand(a) };
}
function ampelTeuerung(bo) {
  const l = bo?.log?.[bo.log.length - 1];
  if (!bo || !l) return { id: "teuer", kurz: "Teuerungsschutz", titel: "Teuerungsschutz", farbe: null, wort: "keine Daten", text: "Die Daten konnten nicht geladen werden.", stand: "", ng: true };
  const t = l.teuerung, v6 = l.vor6;
  const aktiv = bo.position === "teuerung";
  const grund = t == null ? "Teuerung ohne Daten" : t > 3 ? (v6 != null && t > v6 ? "über 3 % und höher als vor 6 Monaten (" + num(v6, 2) + "\u00a0%)" : "über 3 %, aber tiefer als vor 6 Monaten (" + num(v6, 2) + "\u00a0%)") : "unter 3 %";
  const text = "US-Teuerung " + (t == null ? "–" : num(t, 2) + "\u00a0%") + ": " + grund + ". " + (aktiv ? "Die Regel hält deshalb zur Hälfte Energie und Gold – nur beobachtet, ohne Geld." : "Die Regel bleibt deshalb bei Welt-Aktien.");
  const alt = tageSeit(bo.stand) > 7;
  return { id: "teuer", kurz: "Teuerungsschutz", titel: "Teuerungsschutz", farbe: aktiv ? "gelb" : "gruen", wort: aktiv ? "Aktiv" : "Nicht aktiv", text, stand: "Stand " + datum(bo.stand) + (alt ? ' <span class="pill warn">veraltet</span>' : ""), ng: true };
}
const ampelKarte = (x) => '<li class="card ampel' + (x.farbe ? " ak-" + x.farbe : "") + '" id="amp-' + x.id + '"><span class="amp-gross ' + (x.farbe ? "amp-" + x.farbe : "amp-leer") + '" aria-hidden="true"></span><div class="ampel-in"><p class="eyebrow">' + esc(x.titel) + '</p><h2 class="h3">' + esc(x.wort) + ' <small class="amp-wort">' + (x.farbe ? "Ampel " + AMPEL_WORT[x.farbe] : "ohne Ampel") + "</small></h2>" +
  (x.ng ? '<p class="ng"><span class="pill warn">nicht gesichert</span> <span class="pill">ohne Geld</span></p>' : "") + "<p>" + esc(x.text) + '</p><p class="src">' + x.stand + "</p></div></li>";
function teuerungDetails(bo) {
  if (!bo) return '<p class="nodata">keine Daten</p>';
  const l = bo.log[bo.log.length - 1];
  const diff = bo.index.regel - bo.index.acwi;
  const kz = (n, v) => "<div><dt>" + n + "</dt><dd>" + v + "</dd></div>";
  const zeile = (x) => '<tr><th scope="row">' + datum(x.datum) + "</th><td>" + (x.art === "start" ? "Start" : "Monatsende") + "</td><td>" + (x.teuerung == null ? '<span class="nodata">keine Daten</span>' : num(x.teuerung, 2) + "\u00a0% (" + esc(MONATE[+x.cpiMonat.slice(5) - 1].slice(0, 3)) + ")") + "</td><td>" + (x.vor6 == null ? "–" : num(x.vor6, 2) + "\u00a0%") + "</td><td>" + (x.bedingung == null ? "–" : x.bedingung ? "ja" : "nein") + "</td><td>" + (x.position === "teuerung" ? "Energie + Gold" : "Welt") + "</td><td>" + num(x.regel, 2) + "</td><td>" + num(x.acwi, 2) + "</td></tr>";
  return '<div id="beob"><p class="notice warn" id="beob-warn"><b>Nicht gesichert, ohne Geld.</b> Im Rückblick 2015–11.2026 lag die Regel nur dank 2022 vorne (+1.38\u00a0% pro Jahr gegenüber Welt-Aktien, statistisch nicht gesichert; ohne 2022 −0.74\u00a0% pro Jahr). Darum wird sie ab 15.12.2026 nur live beobachtet.</p>' +
    "<p><b>Regel:</b> " + esc(bo.regel) + '</p><p class="src">' + esc(bo.instrumente.welt) + " · " + esc(bo.instrumente.energie) + " · " + esc(bo.instrumente.gold) + ". " + esc(bo.instrumente.hinweis) + "</p>" +
    '<dl class="kgrid" id="beob-stand">' + kz("Position jetzt", bo.position === "teuerung" ? "50 % Welt, 25 % Energie, 25 % Gold" : "100 % Welt-Aktien") + kz("Letzte Prüfung", datum(l.datum)) +
    kz("Regel seit Start", pct(bo.index.regel - 100, 2)) + kz("Welt-Aktien seit Start", pct(bo.index.acwi - 100, 2)) + kz("Unterschied", (diff > 0 ? "+" : "") + num(diff, 2) + "\u00a0Prozentpunkte") + kz("Stand", datum(bo.stand)) + "</dl>" +
    '<p class="src">Hypothetisch ab dem Start am ' + datum(bo.start) + ", ohne nachträglich gerechnete Vergangenheit. Nächste Prüfung am letzten Handelstag des Monats.</p>" +
    '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Live-Protokoll Teuerungsschutz"><table class="tbl" id="beob-log"><caption>Live-Protokoll</caption><thead><tr><th scope="col">Datum</th><th scope="col">Art</th><th scope="col">Teuerung</th><th scope="col">vor 6 Mt</th><th scope="col">erfüllt</th><th scope="col">Position</th><th scope="col">Regel</th><th scope="col">Welt</th></tr></thead><tbody>' + bo.log.map(zeile).join("") + '</tbody></table></div><p class="src">Index Start = 100. Quelle: FRED (CPIAUCSL), Yahoo Finance.</p></div>';
}
async function viewLage(teil = null) {
  const [lb, bo] = await Promise.all([data.lagebild(), data.beobachtung()]);
  belohnen("saison");
  const amps = [ampelKonjunktur(lb), ampelTrend(lb), ampelTeuerung(bo)];
  set(hero("Lage", "Wie steht die Welt da?", "Drei Ampeln in einfachen Worten – nur zur Information. Daraus folgt kein Kauf und kein Verkauf.", "ampel") +
    '<div class="wrap stack"><ul class="ampeln">' + amps.map(ampelKarte).join("") + "</ul>" +
    '<p class="notice" id="lage-test"><b>Warum ohne Geld?</b> Kein taktisches Signal hat den Rückblick 2015–2026 bestanden: Nach Kosten waren alle 115 getesteten Regeln schlechter, als einfach investiert zu bleiben. <a href="#/methodik/analyse36">So wurde getestet</a></p>' +
    '<details class="card mehr" id="lage-details"' + (teil === "details" ? " open" : "") + "><summary>Technische Details: Zinskurve, Kreditaufschlag, 200-Tage-Linie</summary>" + lagebildB(lb) + lagebildC(lb) + "</details>" +
    '<details class="card mehr" id="lage-teuerung"' + (teil === "teuerung" ? " open" : "") + "><summary>Teuerungsschutz: Regel und Live-Protokoll</summary>" + teuerungDetails(bo) + "</details>" +
    (lb ? '<p class="src">Quellen: ' + esc(lb.quellen || "") + ". Letzter Lauf " + datum(lb.lauf) + (lb.fehlend?.length ? ' · <span class="pill warn">nicht geladen: ' + esc(lb.fehlend.join(", ")) + "</span>" : "") + "</p>" : "") + "</div>", "Lage");
}

// ---------------------------------------------------------------- Mehr
async function viewMehr() {
  const [wd, uni, ku, lb, bo] = await Promise.all([data.wetten(), data.universum(), data.kurse(), data.lagebild(), data.beobachtung()]);
  const zeile = (href, t, sub, ic) => '<li><a class="prow" href="' + href + '"><span class="ico sm">' + icon(ic) + '</span><span class="pn"><b>' + t + "</b><small>" + sub + "</small></span>" + icon("chevron", "go") + "</a></li>";
  const pr = profilLaden();
  const offen = wd.wetten.filter((w) => w.status !== "abgeschlossen");
  const kz = (n, v) => "<div><dt>" + n + "</dt><dd>" + v + "</dd></div>";
  set(kopf("Mehr", "Einstellungen und Infos", "") + '<div class="wrap stack"><ul class="card plist menu">' +
    zeile("#/profil", "Profil", pr ? "Typ «" + esc(pr.abgeleitet.persona.name) + "», Risiko " + pr.abgeleitet.risiko + "/100" : "Noch nicht bestimmt", "ziel") +
    zeile("#/bilanz", "Bilanz der alten Wetten", offen.length ? offen.length + " laufen ohne Geld bis " + datum(offen.map((w) => w.ausstieg).sort().pop()) : "alle abgeschlossen", "pokal") +
    zeile("#/sicherung", "Sicherungscode", "Einstellungen auf ein anderes Gerät mitnehmen", "schloss") +
    zeile("#/methodik", "Methodik", "Wie getestet und gerechnet wird", "info") +
    zeile("#/datenschutz", "Datenschutz", "Was wo gespeichert wird", "schild") +
    '</ul><div class="card"><div class="switch-row"><span><b id="sp-l">Spielerische Elemente</b><small>Stufen, Erfahrungspunkte und Abzeichen</small></span><button type="button" role="switch" class="switch" id="sp" aria-labelledby="sp-l" aria-checked="' + spiel.aktiv() + '"><i></i></button></div></div>' +
    '<div class="card" id="version"><h2 class="h3">Version und Datenstand</h2><dl class="kgrid">' +
    kz("App-Version", "<b>" + esc(CONFIG.version) + "</b>") +
    kz("Kurse", datum(ku.stand) + kursAlt(ku.stand)) +
    kz("Lagebild", lb ? datum(lb.lauf) : '<span class="nodata">keine Daten</span>') +
    kz("Teuerungsschutz", bo ? datum(bo.stand) : '<span class="nodata">keine Daten</span>') +
    kz("Universum und Analysen", datum(uni.stand)) +
    '</dl><p class="src">Private Nutzung. Kurse und Lage täglich Montag bis Freitag nach US-Börsenschluss, Megathemen montags.</p></div></div>', "Mehr");
  document.getElementById("sp").addEventListener("click", (e) => { const an = e.currentTarget.getAttribute("aria-checked") !== "true"; spiel.setAktiv(an); e.currentTarget.setAttribute("aria-checked", an); toast(an ? "Spielerische Elemente an" : "Spielerische Elemente aus"); });
}


// ---------------------------------------------------------------- Profil-Quiz
function viewProfil() {
  const pr = profilLaden();
  if (!pr) { location.hash = "#/profil/quiz"; return; }
  const p = pr.abgeleitet;
  const zeilen = FRAGEN.map((q) => '<li><span class="ico sm">' + icon(q.icon) + "</span><span><small>" + esc(q.titel) + "</small><b>" + esc(q.opts[pr.antworten[q.id]][0]) + "</b></span></li>").join("");
  set(zurueck("#/mehr", "Mehr") + kopf("Profil", "Typ «" + esc(p.persona.name) + "»", esc(p.persona.text)) +
    '<div class="wrap stack"><div class="card prof"><div class="pf-score">' + ring(p.risiko, true) + '<span><b>Risikoprofil ' + p.risiko + ' von 100</b><small>aus Ziel, Horizont und Reaktion auf Verluste. Einzeltitel-Anteil der Aktien: ' + p.etAnteil + ' %' + (p.etGedeckelt ? " (wegen wenig Erfahrung begrenzt)" : "") + '</small></span></div><ul class="answers">' + zeilen + '</ul><div class="row"><a class="btn" href="#/profil/quiz">Profil neu bestimmen</a><button type="button" class="btn ghost" id="del">Profil löschen</button></div></div></div>' + DISCLAIMER, "Profil");
  document.getElementById("del").addEventListener("click", () => { if (confirm("Profil auf diesem Gerät löschen?")) { profilLoeschen(); toast("Profil gelöscht"); location.hash = "#/"; } });
  animieren();
}

function viewQuiz() {
  const alt = profilLaden();
  const antw = { ...(alt?.antworten || {}) };
  let i = 0;
  function karte() {
    const q = FRAGEN[i];
    set('<div class="wrap quiz"><div class="qtop"><button type="button" class="btn ghost small" id="qback">' + icon("zurueck") + (i ? "Zurück" : "Abbrechen") + '</button><ol class="dots" aria-label="Frage ' + (i + 1) + " von " + FRAGEN.length + '">' + FRAGEN.map((_, k) => '<li class="' + (k < i ? "done" : k === i ? "cur" : "") + '"></li>').join("") + "</ol></div>" +
      '<section class="qcard" aria-labelledby="qh"><span class="ico">' + icon(q.icon) + '</span><p class="eyebrow">Frage ' + (i + 1) + " von " + FRAGEN.length + '</p><h1 id="qh" tabindex="-1">' + esc(q.titel) + '</h1><p class="src">' + esc(q.hint) + '</p><div class="opts">' +
      q.opts.map((o, k) => '<button type="button" class="opt' + (antw[q.id] === k ? " sel" : "") + '" data-k="' + k + '" aria-pressed="' + (antw[q.id] === k) + '"><b>' + esc(o[0]) + "</b><small>" + esc(o[1]) + "</small></button>").join("") + "</div></section></div>", "Profil-Quiz");
    document.getElementById("qh").focus();
    document.getElementById("qback").addEventListener("click", () => { if (i) { i--; karte(); } else history.back(); });
    main().querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => {
      antw[q.id] = +b.dataset.k;
      b.classList.add("sel");
      setTimeout(() => {
        if (i < FRAGEN.length - 1) { i++; karte(); }
        else { const pr = profilSpeichern(antw); belohnen("profil"); toast("Profil gespeichert: " + pr.abgeleitet.persona.name); location.hash = "#/portfolio/kern"; }
      }, reduced() ? 0 : 220);
    }));
  }
  karte();
}

// ---------------------------------------------------------------- A · Strategisch
function tabs(id, liste, aktiv) {
  return '<div class="seg" role="tablist" aria-label="Ansicht wählen" id="' + id + '">' + liste.map(([k, n]) => '<button type="button" role="tab" id="tab-' + k + '" aria-controls="pan-' + k + '" aria-selected="' + (k === aktiv) + '" tabindex="' + (k === aktiv ? 0 : -1) + '" data-k="' + k + '">' + n + "</button>").join("") + "</div>";
}
function tabsBinden(id, onWechsel) {
  const box = document.getElementById(id);
  const btns = [...box.querySelectorAll("[role=tab]")];
  const wahl = (b, fokus) => {
    btns.forEach((x) => { const an = x === b; x.setAttribute("aria-selected", an); x.tabIndex = an ? 0 : -1; const p = document.getElementById("pan-" + x.dataset.k); if (p) p.hidden = !an; });
    if (fokus) b.focus();
    onWechsel && onWechsel(b.dataset.k);
  };
  btns.forEach((b, i) => {
    b.addEventListener("click", () => wahl(b));
    b.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); wahl(btns[(i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length], true); } });
  });
}
const etfHref = (e) => (e ? "#/etf/" + encodeURIComponent(e.ticker + ".SW") : "#/portfolio/kern");
const KLASSE = { aktien: ["Aktien", "#3554F4"], obli: ["Obligationen CHF", "#00C2A8"], gold: ["Gold", "#F5A524"], liq: ["Liquidität", "#AEB5CC"] };

function posZeile(x) {
  const href = x.typ === "aktie" ? "#/titel/" + encodeURIComponent(x.t.s) : x.typ === "etf" ? etfHref(x.e) : null;
  const sub = x.typ === "aktie" ? esc(x.t.s) + " · " + esc(x.t.l) + " · Score " + x.t.score : x.e ? esc(x.e.ticker) + " · TER " + num(x.e.ter, 2) + " % · " + esc(x.e.anbieter || "") : x.typ === "konto" ? "Bankkonto" : '<span class="nodata">kein passender ETF</span>';
  const inner = '<span class="pn"><b>' + esc(x.typ === "etf" && x.e ? x.e.name : x.name) + "</b><small>" + (x.typ === "etf" && x.e ? esc(x.name) + " · " : "") + sub + '</small></span><span class="pv"><b>' + chf(x.chf) + "</b><small>" + num(x.w, 1) + " %</small></span>";
  return "<li>" + (href ? '<a class="prow" href="' + href + '">' + inner + "</a>" : '<div class="prow">' + inner + "</div>") + "</li>";
}

// ---------------------------------------------------------------- Wetten: Karten, B, C
function wetteKarte(w, betrag, ohneGeld = false) {
  const st = wetteStatus(w);
  const tq = w.trefferquote || {};
  const b = betrag?.proWette?.[w.id];
  const geld = ohneGeld ? "<small>ohne Geld</small>" : w.richtung === "meiden" ? "<small>keine Position</small>" : b && b.chf > 0 ? chf(b.chf) : '<span class="nodata">kein Budget</span>';
  const qq = w.regelwerk === "3.4" ? w.qualitaet : null;
  const kennzahl = qq ? "Treffer " + num(qq.quote, 0) + " % (n = " + qq.n + ") · EV " + pct(qq.ev) : (tq.art === "saison" ? tq.k + " von " + tq.n + " Jahren" : tq.wert != null ? "Treffer " + tq.wert + " %" : "") + " · alte Regeln";
  const verlauf = w.ergebnis ? pct(w.ergebnis.kursPct) : w.aktuell ? pct(w.aktuell.pct) : "";
  return '<li><a class="prow wz" href="#/wette/' + encodeURIComponent(w.id) + '"><span class="pn"><b>' + esc(w.anzeigeName || w.name) + '</b><small><span class="act act-' + (w.richtung === "kaufen" ? "kaufenC" : "meiden") + '">' + (w.richtung === "kaufen" ? "Kaufen" : "Meiden") + "</span> " + kennzahl + "</small></span>" +
    '<span class="pv"><b>' + geld + '</b><small><span class="pill ' + st.cls + '">' + st.txt + "</span>" + (verlauf ? " " + verlauf : "") + "</small></span></a></li>";
}

// ---------------------------------------------------------------- B und C seit 3.5: kein Signal, nur Lagebild (Information)
const KEIN_SIGNAL = "Kein Signal hat den Test bestanden – nichts zu tun";
const KEIN_GRUND = "Rückblick 2015–2026: nach Kosten schlechter als Buy-and-hold";
const tageSeit = (iso) => (iso ? Math.round((Date.parse(heuteIso() + "T12:00:00Z") - Date.parse(iso.slice(0, 10) + "T12:00:00Z")) / 864e5) : Infinity);
// Stand eines Werts mit Datum; veraltet: Tageswerte älter als 7 Tage, Monatswerte älter als 100 Tage (Monatsbeginn)
function lbStand(x) {
  if (!x || !x.stand) return '<span class="nodata">kein Stand</span>';
  const monat = x.takt === "monat";
  const txt = monat ? MONATE[+x.stand.slice(5, 7) - 1] + " " + x.stand.slice(0, 4) : datum(x.stand);
  const alt = tageSeit(x.stand) > (monat ? 100 : 7);
  return "Stand " + txt + (alt ? ' <span class="pill warn">veraltet</span>' : "");
}
const AMPEL = { gruen: ["unauffällig", "gruen"], gelb: ["beobachten", "gelb"], rot: ["Warnsignal", "rot"] };
const zahlTxt = (x) => (x?.wert == null ? '<span class="nodata">keine Daten</span>' : num(x.wert, 2) + (x.einheit === "%" ? " %" : " Pp."));
function lagebildB(lb) {
  const b = lb?.b;
  if (!b) return '<section class="card" id="lb-b"><h2 class="h3">Lagebild Konjunktur &amp; Zinsen</h2><p class="nodata">keine Daten</p></section>';
  const ind = Object.values(b.indikatoren || {});
  const zaehl = { gruen: 0, gelb: 0, rot: 0 };
  ind.forEach((x) => { if (x.ampel) zaehl[x.ampel]++; });
  const zeile = (x) => {
    const a = AMPEL[x.ampel];
    const extra = x.mittel6 != null ? " · Mittel 6 Mt " + num(x.mittel6, 2) + ", 12 Mt " + num(x.mittel12, 2) : x.vor6 != null ? " · vor 6 Monaten " + num(x.vor6, 2) + " %" : x.mittel12 != null ? " · Mittel 12 Mt " + num(x.mittel12, 2) + " %" : "";
    return '<li class="lb"><span class="amp ' + (a ? "amp-" + a[1] : "amp-leer") + '" aria-hidden="true"></span><span class="pn"><b>' + esc(x.name) + '</b><small class="lb-st">' + esc((x.text || "") + extra) + "</small><small>" + esc(x.erkl || "") + '</small><small class="src">' + lbStand(x) + "</small></span>" +
      '<span class="pv"><b>' + zahlTxt(x) + "</b><small>" + (a ? "Ampel: " + a[0] : '<span class="nodata">ohne Ampel</span>') + "</small></span></li>";
  };
  const zins = Object.values(b.zinsen || {}).map((x) => '<li class="lb"><span class="amp amp-info" aria-hidden="true"></span><span class="pn"><b>' + esc(x.name) + '</b><small class="src">' + lbStand(x) + "</small></span>" +
    '<span class="pv"><b>' + zahlTxt(x) + "</b><small>" + (x.richtung ? "6 Mt: " + esc(x.richtung) + (x.vor6 != null ? " (" + num(x.vor6, 2) + " %)" : "") : '<span class="nodata">keine Daten</span>') + "</small></span></li>").join("");
  return '<section class="card" id="lb-b"><h2 class="h3">Lagebild Konjunktur &amp; Zinsen</h2><p class="src">Nur Information, kein Signal für Geld. Ampeln: ' + zaehl.rot + " rot, " + zaehl.gelb + " gelb, " + zaehl.gruen + " grün.</p>" +
    '<ul class="plist lbl">' + ind.map(zeile).join("") + '</ul><h3 class="lh">Leitzinsen</h3><p class="src">Höhe und Richtung gegenüber 6 Monaten zuvor – ohne Ampel.</p><ul class="plist lbl">' + zins + "</ul>" +
    '<p class="src">Quelle: FRED (Federal Reserve Bank of St. Louis), täglich Montag bis Freitag aktualisiert. Monatswerte erscheinen mit rund 2–6 Wochen Verzug.' + (lb.fehlend?.length ? " Beim letzten Lauf nicht erreichbar: " + esc(lb.fehlend.join(", ")) + " (letzte Werte bleiben mit Datum stehen)." : "") + "</p></section>";
}
function lagebildC(lb) {
  const c = lb?.c;
  const a = c?.acwi;
  const top = (xs, titel, id) => '<h3 class="lh">' + titel + '</h3><ol class="plist lbl" id="' + id + '">' + (xs && xs.length ? xs.slice(0, 3).map((x) => '<li class="lb"><span class="pn"><b>' + esc(x.name) + "</b><small>" + esc(x.s) + (x.ucits ? " · umsetzbar z. B. mit " + esc(x.ucits) : "") + '</small><small class="src">' + lbStand(x) + '</small></span><span class="pv"><b>' + pct(x.r12) + "</b><small>12 Monate, CHF</small></span></li>").join("") : '<li class="nodata">keine Daten</li>') + "</ol>";
  const acwi = a ? '<ul class="plist lbl"><li class="lb"><span class="amp ' + (a.ueber ? "amp-gruen" : "amp-gelb") + '" aria-hidden="true"></span><span class="pn"><b>Welt-Aktien (ACWI) in CHF gegenüber der 200-Tage-Linie</b><small>Liegt der Kurs unter dem Durchschnitt der letzten 200 Handelstage, ist der Trend schwach. Im Test kostete das Aussteigen danach mehr, als es brachte.</small><small class="src">' + lbStand(a) + '</small></span><span class="pv"><b>' + pct(a.abstand, 2) + "</b><small>" + (a.ueber ? "über der Linie" : "unter der Linie") + "</small></span></li>" +
    '<li class="lb"><span class="amp ' + (a.ueber8 ? "amp-gruen" : "amp-gelb") + '" aria-hidden="true"></span><span class="pn"><b>Monatsregel: über dem Mittel der letzten 8 Monatsschlüsse</b><small>Vorläufig: Der laufende Monat (' + esc(MONATE[+a.monatVorlaeufig.slice(5) - 1]) + ") zählt erst am Monatsende.</small><small class=\"src\">" + lbStand(a) + '</small></span><span class="pv"><b>' + pct(a.abstand8, 2) + "</b><small>" + (a.ueber8 ? "darüber" : "darunter") + " (vorläufig)</small></span></li></ul>" : '<p class="nodata">keine Daten</p>';
  return '<section class="card" id="lb-c"><h2 class="h3">Lagebild Trend &amp; Charts</h2><p class="src">Nur Information, kein Signal für Geld.</p>' + acwi + top(c?.sektoren, "Stärkste Sektoren", "lb-sek") + top(c?.regionen, "Stärkste Regionen", "lb-reg") +
    '<p class="src">Gemessen mit US-ETFs als Stellvertreter, in CHF umgerechnet, inklusive Dividenden (Yahoo Finance). Stärke der letzten 12 Monate sagt im Test nichts Verlässliches über die nächsten Monate.</p></section>';
}
// 4.0: Texte der Methodik (Kern und Megathemen, strenger Test der Einzeltitel-Favoriten, Lage)
const KERN_MEGA = "<p><b>Kern:</b> Profil aus 5 Fragen → Aktienquote 15–95 %, Gold, Liquidität, Rest Obligationen CHF. Aktien nur über ETFs, Regionen neutral nach MSCI-ACWI-Gewichten mit begrenztem Tilt aus den 10-Jahres-Erwartungen grosser Häuser; Schweiz 20 % der Aktien. Dazu ein Sparplan (Tag 1–28, sonst nächster Handelstag) in die ETFs des Kerns. Einmal im Jahr, in der ersten Handelswoche, erinnert die Wochenliste an den Jahrescheck: Weicht die Aufteilung mehr als 5 Prozentpunkte vom Ziel ab, mit dem Sparplan oder durch Umschichten ausgleichen.</p>" +
  "<p><b>Megathemen (bewusste Wette, nicht statistisch belegt):</b> 18 Themen; der Anteil Megathemen wird gleichmässig auf die gewählten Themen verteilt, je ein ETF (passend vor teilweise, CHF-Linie an der SIX bevorzugt, Fondsgrösse mindestens 200 Mio. CHF, nur Linien mit Kurs). Die Reihenfolge nach Attraktivität ist eine ungetestete Modellzahl. Standard: Kern 90 %, Megathemen 10 %.</p>" +
  "<p><b>Seit 4.0</b> gibt es nur noch diese zwei Teile. Frühere Anteile für Konjunktur und Trend (bis 3.5) werden beim Laden und beim Einlesen eines alten Sicherungscodes dem Kern zugeschlagen.</p>";
const ANALYSE37 = "<p><b>Frage (Auftrag vom 16.12.2026):</b> Schlägt die Auswahlregel der früheren Einzeltitel-Favoriten nach Kosten den Weltmarkt – und zwar wegen der Auswahl und nicht wegen eines verzerrten Universums?</p>" +
  '<ul class="plain"><li><b>Regel bis 3.5:</b> je 10 Titel für Schweiz, Welt und Schwellenländer; Filter mindestens 5 Analysten und Konsens ≤ 2.6; Score aus Qualität 30 (Eigenkapitalrendite, Marge), Wachstum 20 (Umsatz), Bewertung 20 (Forward-KGV), Bilanz 10 (Verschuldung), Analysten 20; höchstens 3 je Branche.</li>' +
  "<li><b>Was sich nachbauen liess:</b> nur der US-Teil. Kennzahlen aus den Jahresberichten bei der US-Börsenaufsicht (SEC XBRL, frei), jeweils erst ab Ende April des Folgejahres verwendet; Trailing- statt Forward-KGV; der Analysten-Teil (20 %) fehlt, weil es keine freien historischen Analystendaten gibt. Schweiz und Schwellenländer: keine freien historischen Kennzahlen – nicht testbar.</li>" +
  "<li><b>Aufbau:</b> 465 heutige US-Titel des App-Universums, je Jahr 90–250 mit vollständigen Kennzahlen; jährlicher Wechsel Ende April, gleich gewichtet, in CHF, Kosten wie bei Saxo für ausländische Titel 1.4 % je Kauf und Verkauf zusammen (Stresstest 2 %). Auswahl der Variante nur mit 2010–2014, Prüfung 2015 bis November 2026 (143 Monate). 12 Varianten gezählt (4 Gewichtungen × 5, 10 oder 20 Titel).</li>" +
  "<li><b>Massstab:</b> Welt-Aktien (ACWI) in CHF: 8.83 % pro Jahr. Weil nur heute noch existierende Firmen im Universum sind (Überlebens-Verzerrung), zählt als eigentlicher Test der Vergleich mit allen Titeln desselben Universums, gleich gewichtet: 16.67 % pro Jahr – also schon 7.85 Prozentpunkte über dem Weltmarkt, ganz ohne Auswahl. Bestanden hätte die Regel nur mit Mehrertrag gegenüber diesem Universum nach Kosten und einem t-Wert von mindestens 2.</li>" +
  "<li><b>Ergebnis: nicht bestanden.</b> Nachbau der Regel (10 Titel): 13.80 % pro Jahr, +4.97 Prozentpunkte gegenüber dem Weltmarkt (t = 2.04), aber −2.88 Prozentpunkte gegenüber dem Universum (t = −0.55). Die mit 2010–2014 gewählte Variante (nur Bewertung, 5 Titel): +2.31 Prozentpunkte gegenüber dem Universum, t = 0.86 – nicht gesichert. Keine der 12 Varianten erreicht t ≥ 2 gegenüber dem Universum.</li>" +
  "<li><b>Folge seit 4.0:</b> Die Einzeltitel-Favoriten sind entfernt. Der Kern besteht nur aus ETFs.</li></ul>" +
  '<p class="src">Grenzen: SEC-Werte stammen teils aus späteren Jahresberichten (Vorjahreszahlen); Aktien-Kurse aus Yahoo Finance (Monatsschlüsse inklusive Dividenden); ohne Steuern und Spreads. Skripte und Ergebnisse: analyse37 (Arbeitsordner, nicht in der App).</p>';
const LAGE_TXT = '<ul class="plain"><li><b>Konjunktur & Zinsen:</b> fünf Anzeichen aus FRED – Zinskurven 10 Jahre minus 3 Monate und minus 2 Jahre (USA), Zinsaufschlag für Firmenkredite (Baa) gegenüber seinem 6- und 12-Monats-Mittel, US-Teuerung und ihre Richtung, Arbeitslosigkeit gegenüber dem 12-Monats-Mittel (Sahm-Regel). Rot, sobald eines rot ist; gelb, sobald eines gelb ist; sonst grün. Leitzinsen Fed, EZB und CHF nur zur Information.</li>' +
  "<li><b>Trend:</b> Welt-Aktien (ACWI) in CHF gegenüber dem Durchschnitt der letzten 200 Handelstage und dem Mittel der letzten 8 Monatsschlüsse (laufender Monat vorläufig). Grün: beide darüber; rot: beide darunter und mehr als 5 % unter dem 200-Tage-Durchschnitt; sonst gelb.</li>" +
  "<li><b>Teuerungsschutz:</b> der Beobachtungsposten «Teuerungsregel» (nicht gesichert, ohne Geld, live ab 15.12.2026). Gelb, wenn die Regel gerade Energie und Gold halten würde, sonst grün.</li>" +
  "<li>Jeder Wert trägt sein Datum. Tageswerte älter als 7 Tage und Monatswerte älter als 100 Tage sind als «veraltet» markiert. Keine Ampel löst einen Kauf oder Verkauf aus.</li></ul>";

const ANALYSE36 = '<p><b>Frage (Entscheid vom 15.12.2026):</b> Gibt es Regeln aus Konjunktur, Zinsen oder Trend, die nach Kosten nachweisbar besser sind als Buy-and-hold? Massstab: MSCI ACWI in CHF (bzw. die neun US-Sektoren gleich gewichtet). Trefferquote zweitrangig.</p>' +
  '<ul class="plain"><li><b>115 Regeln</b> getestet und alle gezählt: 80 zu Konjunktur und Zinsen (Zinskurve 10J–3M und 10J–2J, Kreditaufschlag Baa, Leitzinsen Fed/EZB/CHF steigend oder sinkend, Arbeitslosigkeit und Sahm-Regel, Industrieproduktion, Teuerung, Finanzierungsbedingungen NFCI, Makro-Punktzahl; jeweils Aktien ↔ Cash oder CHF-gesicherte Anleihen, zyklische ↔ defensive Sektoren, Energie + Gold), 35 zum Trend (Trendfilter 6–12 Monate und 150/200 Tage, Sektor- und Regionen-Rotation nach 3–12 Monaten, Dual Momentum, Ausbrüche).</li>' +
  "<li><b>Ohne Blick in die Zukunft:</b> Je Familie wurde die Regel nur mit Daten 2005–2014 gewählt und erst danach 2015 bis November 2026 (143 Monate) geprüft. Wirtschaftsdaten erst ab ihrer Veröffentlichung (Arbeitslosigkeit und Teuerung 1 Monat, Industrieproduktion 2 Monate später).</li>" +
  "<li><b>In CHF und nach Kosten:</b> 0.3 % je Kauf oder Verkauf (Courtage, Umsatzabgabe, Spread), im Stresstest 0.7 %. Bestanden hätte eine Regel nur mit Mehrertrag auch bei Stresskosten, höherer Sharpe-Kennzahl und einem t-Wert von mindestens 1.65.</li>" +
  "<li><b>Ergebnis: 0 von 115 bestanden.</b> Welt-Aktien in CHF: 8.83 % pro Jahr, Sharpe 0.65, grösster Rückgang −21.6 % (Monatsende). Nur 6 von 111 Monatsregeln brachten überhaupt einen Mehrertrag, keine statistisch gesichert.</li>" +
  "<li><b>Konjunktur und Zinsen:</b> Teuerungsregel +1.38 % pro Jahr (t = 0.88; ohne 2022 −0.74 % pro Jahr) · zyklisch/defensiv nach Leitzins −0.19 % · Aktien/Cash nach Leitzins −1.47 % · Aktien/Anleihen −2.88 %.</li>" +
  "<li><b>Trend:</b> Trendfilter 8 Monate −4.73 % pro Jahr (dafür grösster Rückgang −16.9 % statt −21.6 %) · 200-Tage-Linie wöchentlich −6.9 bis −9.1 % · Sektor-Rotation −2.19 % · Dual Momentum −3.92 % · Ausbrüche −5.37 %.</li>" +
  "<li><b>Warum:</b> 2005–2014 wirkte fast alles dank 2008. Danach verpassten die Regeln die schnellen Erholungen (2016, 2019, 2020, 2025).</li>" +
  "<li><b>Grenzen:</b> US-ETFs als Stellvertreter (in CHF umgerechnet), Anleihen-Absicherung angenähert, NFCI in heutiger (revidierter) Fassung, OECD-Frühindikator und Einkaufsmanagerindizes nicht frei verfügbar, Einzelaktien nicht getestet (kein freies Universum ohne Überlebens-Verzerrung).</li></ul>" +
  '<p><b>Folge:</b> Seit 3.5 gibt es keine taktischen Wetten mehr, seit 4.0 auch keine eigenen Töpfe dafür. Es bleibt die <a href="#/lage">Lage</a> mit drei Ampeln zur Information und die Teuerungsregel als Beobachtung ohne Geld (live ab 15.12.2026). Die kurzen Wetten der KW 51 laufen nach alten Regeln bis zum Ausstieg für die Bilanz.</p>' +
  '<p class="src">Skripte und Ergebnisse: analyse36 (Arbeitsordner, nicht in der App). Kostenlose Quellen: FRED, Yahoo Finance.</p>';

async function viewWette(id) {
  const [wd, kurse] = await Promise.all([data.wetten(), data.kurse()]);
  const w = wd.wetten.find((x) => x.id === id);
  if (!w) { set(zurueck("#/", "Woche") + '<div class="wrap"><h1>Wette nicht gefunden</h1></div>', "Wette"); return; }
  belohnen("wette");
  const auf = aufteilungLaden(); const bt = betraege(auf);
  const geschw = wd.wetten.filter((x) => x.bereich === w.bereich && x.periode === w.periode);
  const wb = wettenBetraege(geschw, w.bereich === "B" ? bt.b : bt.c, auf.tranche);
  const b = wb.proWette[w.id];
  const st = wetteStatus(w);
  const e = w.einstieg || {};
  const cur = e.cur;
  const tq = w.trefferquote || {};
  const zurHref = w.bereich === "B" ? "#/b" : "#/c";
  const ind = w.zielIndikativ ? ' <small class="nodata">indikativ</small>' : "";
  const einstieg = e.kurs != null ? kurs(e.kurs, cur) + "<small> am " + datum(e.festDatum || e.datum) + "</small>" : '<span class="nodata">wird gesetzt</span><br><small>Schlusskurs am ' + datum(e.datum) + (e.indikativ ? "; aktuell " + num(e.indikativ, 2) + " " + esc(curName(cur)) + " (" + datum(e.indikativDatum) + ")" : "") + "</small>";
  const jahre = (tq.jahre || []);
  const jb = jahre.length ? '<ul class="jahre" aria-label="' + (tq.art === "rueckrechnung" ? "Ergebnis der Rückrechnung je Jahr" : "Monatsrendite je Jahr") + '">' + jahre.map(([j, r]) => { const h = Math.min(46, Math.abs(r) * 3 + 2); return '<li title="' + j + ": " + num(r, 1) + ' %"><span class="jb"><i class="' + (r > 0 ? "pos" : "neg") + '" style="height:' + h.toFixed(0) + "px;" + (r > 0 ? "bottom:50%" : "top:50%") + '"></i></span><small>' + String(j).slice(2) + "</small></li>"; }).join("") + '</ul><p class="src">' + jahre.map(([j, r]) => j + ": " + num(r, 1) + " %").join(" · ") + "</p>" : "";
  const qs = w.quellen || [];
  const quellen = qs.map((q) => "<li>" + (q.url ? '<a href="' + esc(q.url) + '" target="_blank" rel="noopener noreferrer">' + esc(q.text) + "</a>" : esc(q.text)) + "<small>" + esc(q.quelle || "") + (q.datum ? " · " + datum(q.datum) : "") + "</small></li>").join("");
  const gq = w.begruendungQ || [];
  const grund = (w.begruendung || []).map((g, i) => { const q = gq[i] != null ? qs[gq[i]] : null; return esc(g) + (q?.url ? ' <a class="ql" href="' + esc(q.url) + '" target="_blank" rel="noopener noreferrer">' + esc(q.quelle || "Quelle") + '<span class="sr-only"> (Quelle, öffnet neues Fenster)</span></a>' : ""); }).join(" ");
  const aktKurs = kurse.werte?.[w.symbol];
  const geld = w.richtung === "meiden" ? "keine Position" : "ohne Geld"; void b; // 4.0: alte Wetten laufen ohne Geld
  void zurHref;
  set(zurueck("#/bilanz", "Bilanz") +
    '<header class="phead wrap"><p class="eyebrow">' + (w.bereich === "B" ? "Alte saisonale Wette · " : "Alte kurze Wette · ") + esc(periodeText(w)) + '</p><h1>' + esc(w.anzeigeName || w.name) + '</h1><p class="w-top">' + richtungPill(w.richtung) + '<span class="pill ' + st.cls + '">' + st.txt + "</span> <b>" + geld + "</b></p></header>" +
    '<div class="wrap stack">' +
    '<div class="card"><h2 class="h3">Warum?</h2><p class="grund">' + (grund || '<span class="nodata">keine Begründung</span>') + "</p>" + xStimmung(w.xStimmung) + "</div>" +
    qualitaetKarte(w) +
    analystenKarte(w) +
    '<div class="card"><dl class="kgrid">' +
    "<div><dt>Einstieg</dt><dd>" + einstieg + "</dd></div>" +
    "<div><dt>Kursziel</dt><dd>" + (w.ziel != null ? kurs(w.ziel, cur) : "") + " <small>" + pct(w.zielPct) + "</small>" + ind + "</dd></div>" +
    "<div><dt>Stopp-Loss</dt><dd>" + (w.stopp != null ? kurs(w.stopp, cur) : "") + " <small>" + pct(w.stoppPct) + "</small>" + ind + "</dd></div>" +
    "<div><dt>Ausstieg</dt><dd>" + datum(w.ausstieg) + "<small> Schlusskurs</small></dd></div>" +
    "<div><dt>Letzter Kurs</dt><dd>" + (aktKurs ? kurs(aktKurs.p, aktKurs.cur) + "<small> " + datum(aktKurs.d) + "</small>" + kursAlt(aktKurs.d) : '<span class="nodata">keine Daten</span>') + "</dd></div>" +
    "<div><dt>Betrag</dt><dd>" + geld + "</dd></div></dl>" +
    (w.aktuell ? '<p class="w-akt">Seit Einstieg ' + pct(w.aktuell.pct) + " (Schlusskurs " + datum(w.aktuell.datum) + ")</p>" : "") +
    (w.ergebnis ? '<p class="notice ' + (w.ergebnis.erfolg ? "ok" : "warn") + '"><b>' + (w.ergebnis.erfolg ? "Erfolg" : "Misserfolg") + ":</b> " + esc({ ziel: "Kursziel erreicht", stopp: "Stopp-Loss erreicht", ablauf: "Ausstiegsdatum erreicht" }[w.ergebnis.art]) + " am " + datum(w.ergebnis.datum) + ", Kurs " + kurs(w.ergebnis.kurs, cur) + " (" + pct(w.ergebnis.kursPct) + ").</p>" : "") +
    '<div class="chart" id="wchart"></div><p class="src"><a href="' + (w.art === "etf" ? "#/etf/" : "#/titel/") + encodeURIComponent(w.symbol) + '">' + esc(w.symbol) + " · Titel-Details</a></p></div>" +
    mehr("Trefferquote" + (tq.wert != null ? " " + tq.wert + " %" : "") + (jahre.length ? " und Jahre" : ""), '<div class="tq">' + ring(tq.wert, true) + "<p>" + esc(tq.text || "keine Daten") + "</p></div>" + jb) +
    mehr("Alle Quellen (" + qs.length + ")", '<ul class="quellen">' + quellen + "</ul>") +
    mehr("Wann gilt die Wette als Erfolg?", "<p>" + esc(wd.regeln?.[w.richtung] || "") + '</p><p class="src">' + esc(wd.regeln?.kurse || "") + "</p>") +
    risiko(RISIKO_WETTEN, "spekulativ, Verluste bis Totalverlust möglich") + "</div>" + DISCLAIMER, w.name + " · Wette");
  const ch = await data.chart(w.symbol);
  const box = document.getElementById("wchart");
  if (box) {
    const reihe = ch?.d1 || ch?.w1 || [];
    const ab = new Date(); ab.setMonth(ab.getMonth() - 6);
    const iso = ab.toISOString().slice(0, 10);
    const pts = reihe.filter((p) => p[0] >= iso);
    const ek = e.kurs ?? e.indikativ;
    kursChart(box, pts.length > 5 ? pts : reihe, ch?.cur || cur, [{ v: ek, l: "Einstieg", c: "#3554F4" }, { v: w.ziel, l: "Ziel", c: "#0A6A3A" }, { v: w.stopp, l: "Stopp", c: "#C02636" }]);
  }
}

// 3.4: Qualitätsfilter in der Wette (Trefferquote mit n, Chance-Risiko, Erwartungswert, ein Satz) bzw. Hinweis «alte Regeln»
function qualitaetKarte(w) {
  const q = w.regelwerk === "3.4" ? w.qualitaet : null;
  if (!q) return '<p class="notice" id="w-alt">Nach den alten Regeln (bis Version 3.3) erstellt – ohne Qualitätsfilter' + (w.richtung === "meiden" ? "; «Meiden»-Wetten gibt es seit 3.4 nicht mehr" : "") + ". Sie läuft bzw. zählt für eine ehrliche Bilanz unverändert.</p>";
  const rr = q.rrWette ?? q.rr;
  return '<div class="card qual" id="w-qual"><h2 class="h3">Warum diese Wette den Filter bestanden hat</h2><dl class="kgrid">' +
    "<div><dt>Trefferquote</dt><dd>" + num(q.quote, 0) + " %<small> " + q.k + " von " + q.n + (w.bereich === "B" ? " Jahren" : " Fällen") + " (mind. " + q.minN + ")</small></dd></div>" +
    "<div><dt>Chance : Risiko</dt><dd>" + num(rr, 1) + " : 1<small> Ziel " + pct(w.zielPct) + " / Stopp " + pct(w.stoppPct) + "</small></dd></div>" +
    "<div><dt>Erwartungswert</dt><dd>" + pct(q.ev) + "<small> je Wette nach rund " + num(q.kosten, 1) + " % Kosten</small></dd></div>" +
    "<div><dt>Haltedauer</dt><dd>" + q.haltedauer + "<small> Handelstage, wie in der Rückrechnung</small></dd></div></dl>" +
    '<p class="satz">' + esc(q.satz || "") + '</p><p class="src">Rückrechnung, keine Garantie. <a href="#/methodik">Regeln</a></p></div>';
}

async function viewBilanz() {
  const wd = await data.wetten();
  belohnen("bilanz");
  const bil = wd.bilanz || {};
  const kach = (k, n) => { const x = bil[k] || {}; return '<div class="card kach"><p class="eyebrow">' + n + '</p><p class="big">' + (x.quote != null ? x.quote + " %" : "–") + "</p><p class=\"src\">" + (x.abgeschlossen ? x.erfolge + " von " + x.abgeschlossen + " erfolgreich · Ø Rendite " + pct(x.mittelRendite) : "noch keine abgeschlossene Wette") + " · " + (x.offen || 0) + " offen/geplant</p></div>"; };
  const alle = [...wd.wetten].sort((a, b) => (b.erstellt + b.id).localeCompare(a.erstellt + a.id));
  set(zurueck("#/mehr", "Mehr") + kopf("Bilanz", "Bilanz der alten Wetten", "Bis Version 3.5 gab es saisonale und kurze Wetten. Seit 4.0 entstehen keine neuen; die letzten laufen ohne Geld nach alten Regeln bis zum Ausstieg und zählen hier.") +
    '<div class="wrap stack"><p class="notice" role="note"><b>Startet ehrlich bei null.</b> Die Bilanz beginnt am ' + datum(wd.start) + " mit den ersten Wetten. Es gibt keine nachträglich erfundene Vergangenheit; Trefferquoten in den Wetten sind Rückrechnungen, die Bilanz hier zählt nur echte Wetten der App.</p>" +
    '<div class="grid g3">' + kach("alle", "Alle Wetten") + kach("B", "Saisonal (bis 3.5)") + kach("C", "Kurz (bis 3.5)") + "</div>" +
    '<div class="card"><h2 class="h3">Alle Wetten</h2><ul class="plist">' + alle.map((w) => { const s = wetteStatus(w); return '<li><a class="prow" href="#/wette/' + encodeURIComponent(w.id) + '"><span class="pn"><b>' + esc(w.name) + "</b><small>" + esc(periodeText(w)) + " · " + (w.richtung === "kaufen" ? "Kaufen" : "Meiden") + (w.regelwerk === "3.4" ? "" : " · alte Regeln") + '</small></span><span class="pv"><span class="pill ' + s.cls + '">' + s.txt + "</span><small>" + (w.ergebnis ? pct(w.ergebnis.kursPct) : w.aktuell ? pct(w.aktuell.pct) : "") + "</small></span></a></li>"; }).join("") + "</ul></div>" +
    '<div class="card"><h2 class="h3">Regeln</h2><ul class="plain"><li><b>Kaufen:</b> ' + esc(wd.regeln?.kaufen || "") + "</li><li><b>Meiden (nur alte Regeln bis 3.3):</b> " + esc(wd.regeln?.meiden || "") + "</li><li>" + esc(wd.regeln?.kurse || "") + "</li><li>" + esc(wd.regeln?.rendite || "") + "</li></ul></div></div>" + DISCLAIMER, "Bilanz");
}


// ---------------------------------------------------------------- Titel- und ETF-Detail
function chartUmschalter(box, ch, cur) {
  const d1 = ch?.d1 || [], w1 = ch?.w1 || [], m10 = ch?.m10 || [];
  const opt = [];
  if (d1.length > 40 || w1.length > 8) opt.push(["3M", d1.length > 40 ? d1.slice(-63) : w1.slice(-13)]);
  if (d1.length > 100 || w1.length > 20) opt.push(["1J", d1.length > 100 ? d1 : w1]);
  if (m10.length > 24) opt.push(["10J", m10.map(([m, c]) => [m + "-01", c])]);
  if (!opt.length) { box.innerHTML = '<p class="nodata">keine Kursdaten' + (ch?.hinweis ? " – " + esc(ch.hinweis) : "") + "</p>"; return; }
  const def = opt.find((o) => o[0] === "1J") || opt[0];
  box.innerHTML = '<div class="chips" role="group" aria-label="Zeitraum">' + opt.map((o) => '<button type="button" class="chip" aria-pressed="' + (o === def) + '" data-z="' + o[0] + '">' + o[0] + '</button>').join("") + '</div><div class="chart"></div>';
  const c = box.querySelector(".chart");
  kursChart(c, def[1], cur);
  box.querySelectorAll("[data-z]").forEach((b) => b.addEventListener("click", () => { box.querySelectorAll("[data-z]").forEach((x) => x.setAttribute("aria-pressed", x === b)); kursChart(c, opt.find((o) => o[0] === b.dataset.z)[1], cur); }));
}
const kz = (n, v) => "<div><dt>" + n + "</dt><dd>" + v + "</dd></div>";
const p100 = (v, nd = 1) => (v == null ? '<span class="nodata">keine Daten</span>' : num(v * 100, nd) + " %");
const gross = (v, cur) => (v == null ? '<span class="nodata">keine Daten</span>' : (v >= 1e12 ? num(v / 1e12, 2) + " Bio." : v >= 1e9 ? num(v / 1e9, 1) + " Mrd." : num(v / 1e6, 0) + " Mio.") + " " + esc(curName(cur)));
const KONSENS = { strong_buy: "Stark kaufen", buy: "Kaufen", hold: "Halten", underperform: "Untergewichten", sell: "Verkaufen", none: "keiner" };

async function viewTitel(sym) {
  const [uni, info, ch, kurse, wd, ti] = await Promise.all([data.universum(), data.info(sym), data.chart(sym), data.kurse(), data.wetten(), data.titelIndex()]);
  const t = uni.titel.find((x) => x.s === sym);
  const k = kurse.werte?.[sym] || {};
  const name = t?.n || info?.name || ti.titel.find((x) => x.s === sym)?.n || sym;
  const cur = k.cur || info?.cur || ch?.cur;
  const i = info || {};
  const pot = i.kz && i.kurs && (i.anz || 0) >= 3 ? (i.kz / i.kurs - 1) * 100 : null;
  const vert = i.vert ? Object.entries(i.vert) : [];
  const vsum = vert.reduce((s, [, v]) => s + (v || 0), 0);
  const VN = { strongBuy: "Stark kaufen", buy: "Kaufen", hold: "Halten", sell: "Verkaufen", strongSell: "Stark verkaufen" };
  const VC = { strongBuy: "#0A6A3A", buy: "#3FA66B", hold: "#AEB5CC", sell: "#E07A5F", strongSell: "#C02636" };
  const themen = ti.titel.filter((x) => x.s === sym);
  const wetten = wd.wetten.filter((w) => w.symbol === sym);
  set(zurueck("javascript:history.back()", "Zurück") +
    '<header class="phead wrap"><p class="eyebrow">' + esc(t ? REGION_NAME[t.r] + " · " + t.l + " · " + t.sek : "Titel") + "</p><h1>" + esc(name) + '</h1><p class="lead">' + esc(sym) + " · " + kurs(k.p, cur) + (k.r1t != null ? ' <span class="' + (k.r1t >= 0 ? "up" : "down") + '">' + pct(k.r1t, 2) + "</span>" : "") + (k.d ? "<small> · " + datum(k.d) + "</small>" + kursAlt(k.d) : "") + "</p></header>" +
    '<div class="wrap stack"><div class="card" id="tchart"></div>' +
    '<div class="card"><h2 class="h3">Kennzahlen</h2><dl class="kgrid">' + kz("KGV", i.kgv != null ? num(i.kgv, 1) : '<span class="nodata">keine Daten</span>') + kz("KGV erwartet", i.kgvF != null ? num(i.kgvF, 1) : '<span class="nodata">keine Daten</span>') + kz("Dividendenrendite", p100(i.div, 2)) + kz("Umsatzwachstum", p100(i.umsW)) + kz("Operative Marge", p100(i.opM)) + kz("Eigenkapitalrendite", p100(i.roe)) + kz("Verschuldung (FK/EK)", i.de != null ? num(i.de, 0) + " %" : '<span class="nodata">keine Daten</span>') + kz("Börsenwert", gross(i.mcap, i.cur || cur)) + kz("1 Jahr", pct(k.r1j)) + '</dl><p class="src">Quelle Yahoo Finance, Stand ' + datum(uni.stand) + ". Fehlende Werte werden nicht geschätzt.</p></div>" +
    '<div class="card"><h2 class="h3">Analysten</h2>' + ((i.anz || 0) > 0 ? '<p><b>' + esc(KONSENS[i.konsens] || i.konsens || "–") + "</b> · Konsens " + (i.mittel != null ? num(i.mittel, 2) : "–") + " (1 = Stark kaufen, 5 = Verkaufen) · " + i.anz + " Analysten</p>" +
      (vsum ? '<div class="vbar" role="img" aria-label="' + esc(vert.map(([kk, v]) => VN[kk] + " " + v).join(", ")) + '">' + vert.map(([kk, v]) => v ? '<i style="flex:' + v + ";background:" + VC[kk] + '" title="' + VN[kk] + ": " + v + '"></i>' : "").join("") + '</div><p class="src">' + vert.map(([kk, v]) => VN[kk] + " " + v).join(" · ") + "</p>" : "") +
      ((i.anz || 0) >= 3 ? '<dl class="kgrid">' + kz("Kursziel Mittel", kurs(i.kz, cur)) + kz("Hoch / Tief", (i.kzH != null ? num(i.kzH, 2) : "–") + " / " + (i.kzT != null ? num(i.kzT, 2) : "–")) + kz("Potenzial", pct(pot)) + "</dl>" : '<p class="src">Kursziel erst ab 3 Analysten.</p>') +
      ((i.ups || []).length ? '<h2 class="lh">Letzte Änderungen</h2><ul class="plain small">' + i.ups.slice(0, 6).map((u) => "<li>" + datum(u.d) + " · " + esc(u.haus || "") + ": " + esc({ up: "Hochstufung", down: "Herabstufung", init: "Neu", main: "bestätigt", reit: "bestätigt" }[u.akt] || u.akt || "") + (u.zu ? " «" + esc(u.zu) + "»" : "") + (u.kz ? ", Ziel " + num(u.kz, 2) : "") + "</li>").join("") + '</ul><p class="src">Yahoo führt Analysten-Änderungen teils mit Verzögerung.</p>' : "")
      : '<p class="nodata">keine Analystendaten</p>') + "</div>" +
    '<div class="card"><h2 class="h3">Termine und Insider</h2><dl class="kgrid">' + kz("Quartalszahlen", i.zahlen?.length ? datum(i.zahlen[0]) : '<span class="nodata">keine Daten</span>') + kz("Ex-Dividende", i.exDiv ? datum(i.exDiv) : '<span class="nodata">keine Daten</span>') + "</dl>" +
      ((i.insider || []).length ? '<ul class="plain small">' + i.insider.slice(0, 6).map((x) => "<li>" + datum(x.d) + " · " + esc(x.wer || "") + " (" + esc(x.rolle || "") + "): " + (x.art === "kauf" ? "Kauf" : "Verkauf") + (x.wert ? " für " + num(x.wert / 1e6, 2) + " Mio. " + esc(curName(cur)) : "") + "</li>").join("") + '</ul><p class="src">Insider-Transaktionen: SEC Form 4 über Yahoo (nur US-Titel).</p>' : '<p class="src">Keine Insider-Daten (Yahoo liefert sie nur für US-Titel).</p>') + "</div>" +
    '<div class="card"><h2 class="h3">Saisonmuster</h2>' + saisonBalken(ch?.saison) + "</div>" +
    (themen.length ? '<div class="card"><h2 class="h3">In Megathemen</h2><ul class="plain">' + themen.map((x) => '<li><a href="#/thema/' + x.t + '">' + esc(ti.themen[x.t] || x.t) + "</a> · " + esc({ leader: "Leader", rising: "Rising Star", loosers: "Kursverlierer", ch: "CH-Aktie" }[x.k] || x.k) + (x.sig ? " · Fazit " + esc(x.sig) : "") + "</li>").join("") + "</ul></div>" : "") +
    (wetten.length ? '<div class="card"><h2 class="h3">Alte Wetten zu diesem Titel</h2><ul class="plain">' + wetten.map((w) => '<li><a href="#/wette/' + encodeURIComponent(w.id) + '">' + (w.bereich === "B" ? "Saisonal" : "Kurz") + " · " + esc(periodeText(w)) + " · " + (w.richtung === "kaufen" ? "Kaufen" : "Meiden") + "</a> (" + wetteStatus(w).txt + ")</li>").join("") + "</ul></div>" : "") +
    "</div>" + DISCLAIMER, name);
  chartUmschalter(document.getElementById("tchart"), ch, ch?.cur || cur);
}

async function viewEtf(sym) {
  const [uni, eu, ch, kurse, det, te] = await Promise.all([data.universum(), data.etfs(), data.chart(sym), data.kurse(), data.etfDetails(), data.themenEtfs()]);
  const tick = sym.replace(/\.SW$/, "");
  // Themen-ETFs (Megathemen) stehen in themen-etfs.json, mit allen SIX-Handelslinien
  let th = null, thLinie = null, thThemen = [];
  Object.entries(te.themen || {}).forEach(([tid, x]) => (x.etfs || []).forEach((f) => { const l = (f.linien || []).find((y) => y.s === sym); if (l) { th = th || f; thLinie = thLinie || l; thThemen.push(tid); } }));
  const e = uni.etfs.find((x) => x.s === sym) || (th ? { s: sym, n: th.name, isin: th.isin, q: "SIX" } : {});
  const ee = eu.etfs.find((x) => x.ticker === tick && sym.endsWith(".SW")) || (th ? { name: th.name, isin: th.isin, ter: th.ter, index: th.index, ertrag: th.ertrag, groesseEurMio: th.groesseEurMio, ticker: tick, hinweis: th.hinweis, quelle: th.quelle } : {});
  const k = kurse.werte?.[sym] || {};
  const d = det.etfs?.[tick];
  const cur = k.cur || ch?.cur;
  let sais = ch?.saison;
  let proxyTxt = "";
  if ((!sais || (sais.m?.[0]?.[0] ?? 0) < 10) && e.proxy) { const pc = await data.chart(e.proxy); if (pc?.saison) { sais = pc.saison; proxyTxt = '<p class="src">Saisonmuster über den US-Proxy ' + esc(e.proxy) + " (längere Historie, gleicher Markt).</p>"; } }
  set(zurueck("javascript:history.back()", "Zurück") +
    '<header class="phead wrap"><p class="eyebrow">ETF' + (e.q ? " · " + esc(e.q) : "") + "</p><h1>" + esc(ee.name || e.n || sym) + '</h1><p class="lead">' + esc(sym) + " · " + kurs(k.p, cur) + (k.r1t != null ? ' <span class="' + (k.r1t >= 0 ? "up" : "down") + '">' + pct(k.r1t, 2) + "</span>" : "") + (k.d ? "<small> · " + datum(k.d) + "</small>" + kursAlt(k.d) : "") + "</p></header>" +
    '<div class="wrap stack"><div class="card" id="tchart"></div><div class="card"><h2 class="h3">Steckbrief</h2><dl class="kgrid">' +
    kz("ISIN", esc(ee.isin || e.isin || "") || '<span class="nodata">keine Daten</span>') + kz("TER", ee.ter != null ? num(ee.ter, 2) + " %" : '<span class="nodata">keine Daten</span>') + kz("Index", esc(ee.index || "") || '<span class="nodata">keine Daten</span>') + kz("Ertrag", esc(ee.ertrag || "") || '<span class="nodata">keine Daten</span>') + kz("Fondsgrösse", ee.groesseEurMio ? "EUR " + num(ee.groesseEurMio, 0) + " Mio." : '<span class="nodata">keine Daten</span>') + kz("Handel", e.q === "SIX" || sym.endsWith(".SW") ? "SIX (Saxo, Swissquote)" : esc(e.q || "") + " (über Saxo)") +
    "</dl>" + (th ? '<p class="src">Handelslinien an der SIX: ' + th.linien.map((l) => (l.s === sym ? "<b>" : "") + esc(l.ticker) + " (" + esc(l.ccy) + ")" + (l.s === sym ? "</b>" : "")).join(", ") + (th.groesseChfMio != null ? " · Fondsgrösse rund CHF " + num(th.groesseChfMio, 0) + " Mio." : "") + (th.kriterienOk ? "" : " · erfüllt das Kriterium von 200 Mio. CHF nicht") + '. Megathema: ' + thThemen.map((t) => '<a href="#/d/' + esc(t) + '">' + esc(t) + "</a>").join(", ") + ".</p>" : "") + (ee.hinweis ? '<p class="src">' + esc(ee.hinweis) + "</p>" : "") + '<p class="src">Quelle: ' + esc(ee.quelle || (ee.ticker ? "justETF, SIX" : "Yahoo Finance")) + ". Vor dem Kauf Handelslinie und Kosten prüfen.</p></div>" +
    (d?.top?.length ? '<div class="card"><h2 class="h3">Grösste Positionen</h2><ul class="plain small">' + d.top.slice(0, 10).map((x) => "<li>" + esc(x.name) + " · " + num(x.pct, 2) + " %</li>").join("") + '</ul><p class="src">' + esc(d.quelle || "justETF") + (d.stand ? ", Stand " + esc(d.stand) : "") + "</p></div>" : "") +
    '<div class="card"><h2 class="h3">Saisonmuster</h2>' + saisonBalken(sais) + proxyTxt + "</div></div>" + DISCLAIMER, ee.name || e.n || sym);
  chartUmschalter(document.getElementById("tchart"), ch, ch?.cur || cur);
}

async function viewThema(id) {
  const [th, uni, te, eu] = await Promise.all([data.thema(id), data.universum(), data.themenEtfs(), data.etfs()]);
  const ein = th.einschaetzung || {};
  const imUni = new Set(uni.titel.map((x) => x.s));
  const KAT = [["leader", "Leader"], ["rising", "Rising Stars"], ["loosers", "Kursverlierer"], ["ch", "Schweizer Titel"]];
  const vs = etfVorschlag(te.themen?.[id]?.etfs || []);
  void eu;
  const liste = (kat) => (th.titel || []).filter((t) => t.kategorie === kat).map((t) => '<li><a class="prow" href="#/titel/' + encodeURIComponent(t.symbol) + '"><span class="pn"><b>' + esc(t.anzeigename || t.name) + "</b><small>" + esc(t.symbol) + " · " + esc(t.land || "") + (kat === "loosers" && t.looserGruppe ? " · " + esc(t.looserGruppe === "erholung" ? "Erholungskandidat" : "Meiden") : "") + (imUni.has(t.symbol) ? "" : " · ausserhalb ACWI/SPI") + '</small></span><span class="pv"><b>' + (t.scores?.total ?? "–") + "</b><small>" + esc(t.fazit?.signal || "") + "</small></span></a></li>").join("");
  set(zurueck("#/portfolio/megathemen/" + id, "Megathemen") + kopf("Megathema", esc(th.name), esc((await data.index()).themen.find((x) => x.id === id)?.kurz || "")) +
    '<div class="wrap stack"><div class="card"><dl class="kgrid">' + kz("Attraktivität", ein.attraktivitaet != null ? num(ein.attraktivitaet, 1) + " von 5" : "–") + kz("Bewertung", esc(ein.bewertungsniveau || "–")) + kz("Wachstum", esc(ein.wachstum || "–")) + kz("Analystenpotenzial", esc(ein.analystenpotenzial || "–")) + '</dl><p class="src">' + esc(ein.basis || "") + " Stand " + datum(th.stand) + ".</p>" +
    (vs ? '<p>Vorgeschlagener ETF bei den Megathemen: <a href="#/etf/' + encodeURIComponent(vs.linie.s) + '">' + esc(vs.etf.name) + "</a> (" + esc(vs.linie.ccy) + "-Linie, TER " + (vs.etf.ter != null ? num(vs.etf.ter, 2) + " %" : "keine Daten") + ')</p>' : '<p class="nodata">Kein ETF, der die Kriterien erfüllt.</p>') + '<p><a href="#/portfolio/megathemen/' + esc(id) + '">Alle ETFs und Aktien des Themas bei den Megathemen</a></p></div>' +
    KAT.map(([k, n]) => { const l = liste(k); return l ? '<div class="card"><h2 class="h3">' + n + '</h2><ul class="plist">' + l + "</ul></div>" : ""; }).join("") +
    "</div>" + DISCLAIMER, th.name);
}

// ---------------------------------------------------------------- D · Megathemen
const GRUPPEN_D = [["chf", "ETF CHF"], ["usd", "ETF USD"], ["ueb", "ETF übrige"], ["ach", "Aktien CH"], ["aueb", "Aktien übrige"]];
const REIN_TXT = { rein: "Kerngeschäft", stark: "starker Bezug", breit: "breiter Bezug" };
function etfZeilen(x, gruppe) {
  const passt = (l) => (gruppe === "chf" ? l.ccy === "CHF" : gruppe === "usd" ? l.ccy === "USD" : l.ccy !== "CHF" && l.ccy !== "USD");
  const rows = [];
  x.etfs.forEach((e) => (e.linien || []).filter(passt).forEach((l) => rows.push({ e, l })));
  rows.sort((a, b) => (b.e.kriterienOk ? 1 : 0) - (a.e.kriterienOk ? 1 : 0) || (b.e.groesseChfMio || 0) - (a.e.groesseChfMio || 0));
  return rows.map(({ e, l }) => {
    const vor = x.etf && x.etf.etf === e && x.etf.linie === l;
    const tags = (vor ? '<span class="pill info">Vorschlag</span>' : "") + (e.passung === "teilweise" ? '<span class="pill">deckt das Thema teilweise</span>' : "") + (!e.kriterienOk ? '<span class="pill warn">' + (e.groesseChfMio == null ? "Fondsgrösse unbekannt" : "unter 200 Mio. CHF") + "</span>" : "") + (e.waehrungsgesichert ? '<span class="pill">währungsgesichert</span>' : "");
    return '<li><a class="prow" href="#/etf/' + encodeURIComponent(l.s) + '"><span class="pn"><b>' + esc(e.name) + "</b><small>" + esc(l.ticker) + " · " + esc(l.ccy) + " · TER " + (e.ter != null ? num(e.ter, 2) + " %" : '<span class="nodata">keine Daten</span>') + " · " + (e.groesseChfMio != null ? "CHF " + num(e.groesseChfMio, 0) + " Mio." : '<span class="nodata">Grösse keine Daten</span>') + (e.ertrag ? " · " + esc(e.ertrag) : "") + "</small>" + (tags ? '<span class="tags">' + tags + "</span>" : "") + "</span></a></li>";
  });
}
function aktieZeilen(liste) {
  return liste.map((a) => '<li><a class="prow" href="#/titel/' + encodeURIComponent(a.s) + '"><span class="pn"><b>' + esc(a.n) + "</b><small>" + esc(a.s) + " · " + esc(a.l || "Land unbekannt") + (a.sek ? " · " + esc(a.sek) : "") + (a.uni ? "" : " · ausserhalb ACWI/SPI") + '</small></span><span class="pv"><small>' + esc(REIN_TXT[a.rein] || "") + "</small></span></a></li>");
}
function dInhalt(x) {
  const listen = { chf: etfZeilen(x, "chf"), usd: etfZeilen(x, "usd"), ueb: etfZeilen(x, "ueb"), ach: aktieZeilen(x.aktien.ch || []), aueb: aktieZeilen(x.aktien.uebrige || []) };
  const gr = grundThema(x.t);
  return (gr.length ? '<p class="grund">' + gr.map(esc).join(" ") + "</p>" : "") + GRUPPEN_D.map(([k, n]) => '<h3 class="lh">' + n + ' <small class="cnt">' + listen[k].length + "</small></h3>" + (listen[k].length ? '<ul class="plist">' + listen[k].join("") + "</ul>" : '<p class="nodata">keine passenden Titel gefunden</p>')).join("") +
    (x.info.hinweis ? '<p class="src">' + esc(x.info.hinweis) + "</p>" : "") +
    '<p class="src">ETF CHF/USD/übrige = Handelslinien an der SIX Swiss Exchange in dieser Währung (ein Fonds kann mehrere Linien haben). Aktien: Themen-Pool und Themenanalyse, abgeglichen mit dem Universum. <a href="#/thema/' + esc(x.id) + '">Themenanalyse mit Kennzahlen</a></p>';
}
// ---------------------------------------------------------------- Mehr, Methodik, Rechtliches
// ---------------------------------------------------------------- Sicherungscode (3.3)
function viewSicherung() {
  const code = codeErstellen((k) => store.get(k));
  set(zurueck("#/mehr", "Mehr") + kopf("Mehr", "Sicherungscode", "Nimm deine Einstellungen auf ein anderes Gerät mit: Code kopieren, dort einfügen. Kein Server, kein Konto.") +
    '<div class="wrap stack">' +
    '<div class="card stack"><h2 class="h3">Code dieses Geräts</h2><label class="sr-only" for="sc-code">Sicherungscode dieses Geräts</label>' +
    '<textarea id="sc-code" class="code" rows="4" readonly spellcheck="false">' + esc(code) + '</textarea>' +
    '<p class="row"><button type="button" class="btn" id="sc-kopie">Code kopieren</button></p>' +
    '<p class="src">Enthält Profil, Aufteilung (mit Vermögen), gewählte Themen, Sparplan-Tag, erledigte Aufgaben und Spiel-Einstellungen. Behandle den Code wie eine private Notiz.</p></div>' +
    '<div class="card stack"><h2 class="h3">Code übernehmen</h2><label for="sc-ein"><b>Code einfügen</b><small class="blk">beginnt mit «MB1.»</small></label>' +
    '<textarea id="sc-ein" class="code" rows="4" spellcheck="false" autocomplete="off"></textarea>' +
    '<p class="row"><button type="button" class="btn ghost" id="sc-pruef">Prüfen</button></p><div id="sc-msg" aria-live="polite"></div></div>' +
    '<details class="mehr-txt"><summary>Mehr erfahren: Wie sicher ist das?</summary><p>Der Code ist deine Einstellungen in Textform (Base64) mit einer Prüfsumme. Er ist nicht verschlüsselt. Beim Übernehmen prüft die App jeden Wert (Bereiche, Typen, bekannte Themen-Schlüssel) und verwirft alles Unbekannte. Dasselbe gilt für die Werte im Speicher des Browsers bei jedem Start.</p></details>' +
    "</div>", "Sicherungscode");
  const $ = (id) => document.getElementById(id);
  $("sc-kopie").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(code); toast("Code kopiert"); }
    catch { $("sc-code").focus(); $("sc-code").select(); toast("Code markiert – bitte kopieren"); }
  });
  $("sc-pruef").addEventListener("click", () => {
    const r = codeLesen($("sc-ein").value);
    const msg = $("sc-msg");
    if (!r.ok) { msg.innerHTML = '<p class="notice warn" role="alert">' + esc(r.fehler) + "</p>"; return; }
    msg.innerHTML = '<div class="notice"><p><b>Gültiger Code' + (r.t ? " vom " + datum(r.t) : "") + ".</b> Enthält: " + esc(zusammenfassung(r.daten).join(", ")) + "." +
      (r.verworfen.length ? " Verworfen (ungültig): " + esc(r.verworfen.join(", ")) + "." : "") + '</p><p>Übernehmen ersetzt die Einstellungen auf diesem Gerät.</p><p class="row"><button type="button" class="btn" id="sc-ok">Übernehmen</button></p></div>';
    $("sc-ok").addEventListener("click", () => {
      SCHLUESSEL.forEach((k) => (k in r.daten ? store.set(k, r.daten[k]) : store.del(k)));
      toast("Einstellungen übernommen");
      location.hash = "#/";
    });
    $("sc-ok").focus();
  });
}

// ---------------------------------------------------------------- Bausteine Wette (3.3)
const AKT_TXT = { up: "Hochstufung", down: "Herabstufung", init: "Erstbewertung", main: "bestätigt", reit: "bestätigt" };
function aenderungTxt(u, cur) {
  const ziel = u.kz != null ? (u.kzVor != null && u.kzVor !== u.kz ? ", Ziel " + num(u.kzVor, 0) + " → " + num(u.kz, 0) : ", Ziel " + num(u.kz, u.kz < 20 ? 2 : 0)) + " " + esc(curName(u.cur || cur)) : "";
  const stufe = u.zu ? (u.von && u.von !== u.zu ? " «" + esc(u.von) + "» → «" + esc(u.zu) + "»" : " «" + esc(u.zu) + "»") : "";
  return datum(u.d) + " · " + esc(u.haus || "") + ": " + esc(AKT_TXT[u.akt] || u.akt || "") + stufe + ziel;
}
function analystenKarte(w) {
  const a = w.analysten;
  if (!a) return "";
  const KON = { strong_buy: "Stark kaufen", buy: "Kaufen", hold: "Halten", underperform: "Untergewichten", sell: "Verkaufen", none: "keiner" };
  const kon = a.anz ? "<b>" + esc(KON[a.konsens] || a.konsens || "–") + "</b> · " + a.anz + " Analysten · Mittel " + (a.mittel != null ? num(a.mittel, 1) : "–") + " (1 = Kaufen, 5 = Verkaufen)" +
    (a.kz != null ? " · Kursziel im Mittel " + kurs(a.kz, a.cur) : "") : '<span class="nodata">kein Konsens verfügbar</span>';
  const ae = a.aenderungen || [];
  const quelle = '<a href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">' + esc(a.quelle) + '</a>';
  return '<div class="card"><h2 class="h3">Analysten</h2><p>' + kon + "</p>" +
    (ae.length ? '<p class="small">Letzte Änderung: ' + aenderungTxt(ae[0], a.cur) + "</p>" +
      (ae.length > 1 ? '<details class="mehr-txt"><summary>Weitere Änderungen (' + (ae.length - 1) + ')</summary><ul class="plain small">' + ae.slice(1).map((u) => "<li>" + aenderungTxt(u, a.cur) + "</li>").join("") + "</ul></details>" : "")
      : '<p class="small"><span class="nodata">keine Änderungen gemeldet</span></p>') +
    '<p class="src">Änderungen: ' + quelle + (a.quelle === "Yahoo Finance" ? " (teils mit Verzögerung)" : "") + ' · Konsens: <a href="' + esc(a.urlKonsens) + '" target="_blank" rel="noopener noreferrer">' + esc(a.quelleKonsens || "Yahoo Finance") + "</a> · Stand " + datum(a.stand) + "</p></div>";
}
function xStimmung(x) {
  if (!x || !x.n) return "";
  const bsp = (x.posts || [])[0];
  return '<p class="xs small"><b>Stimmung auf X</b> (Auszug, nicht eingerechnet): ' + x.n + (x.n === 1 ? " Post" : " Posts") + " – " + x.positiv + " positiv, " + x.negativ + " negativ, " + x.neutral + " neutral" +
    (bsp ? ' · <a href="' + esc(bsp.url) + '" target="_blank" rel="noopener noreferrer">Beispiel @' + esc(bsp.autor) + '<span class="sr-only"> (öffnet X)</span></a>' : "") + '. <span class="src">Stand ' + datum(x.stand) + "</span></p>";
}

async function viewMethodik(teil = null) {
  const [uni, wd, ku] = await Promise.all([data.universum(), data.wetten(), data.kurse()]);
  const ab = uni.abdeckung;
  const reg = Object.entries(ab.proRegion).sort((a, b) => b[1] - a[1]).map(([r, n]) => "<li>" + esc(REGION_NAME[r]) + ": <b>" + num(n, 0) + "</b></li>").join("");
  const em = Object.entries(ab.schwellenlaender).map(([l, n]) => esc(l) + " " + n).join(" · ");
  const bil = wd.bilanz || {};
  const nAbg = (wd.wetten || []).filter((w) => w.status === "abgeschlossen").length;
  const nErsatz = Object.values(ku.werte || {}).filter((v) => v.q === "cnbc").length;
  const nAlt = Object.values(ku.werte || {}).filter((v) => v.d && kursVeraltet(v.d, heuteIso())).length;
  const abschnitt = (titel, inhalt, offen = false) => '<details class="card mth"' + (offen ? " open" : "") + "><summary><h2 class=\"h3\">" + titel + "</h2></summary>" + inhalt + "</details>";
  set(zurueck("#/mehr", "Mehr") + kopf("Methodik", "Wie die App rechnet", "Alle Zahlen stammen aus öffentlichen Quellen und tragen ein Datum. Fehlt ein Wert, steht «keine Daten» – geschätzt wird nicht.") +
    '<div class="wrap stack legal">' +
    '<div class="card"><h2 class="h3">Kurz gesagt</h2><ul class="plain">' +
    "<li><b>Zwei Teile:</b> Der <a href=\"#/portfolio/kern\">Kern</a> besteht aus ETFs nach deinem Risikoprofil plus Sparplan. <a href=\"#/portfolio/megathemen\">Megathemen</a> sind eine bewusste Wette – nicht statistisch belegt.</li>" +
    "<li><b>Keine Einzeltitel mehr:</b> Die früheren Favoriten haben den strengen Test nicht bestanden (siehe unten).</li>" +
    "<li><b>Keine taktischen Signale:</b> Von 115 Regeln zu Konjunktur, Zinsen und Trend schlug keine nach Kosten das einfache Investiert-Bleiben (Test 2015–11.2026, in CHF). Die <a href=\"#/lage\">Lage</a> zeigt drei Ampeln nur zur Information.</li>" +
    "<li><b>Alte Wetten</b> (bis 3.5) laufen ohne Geld bis zum Ausstieg und zählen in der <a href=\"#/bilanz\">Bilanz</a> (bisher " + nAbg + " abgeschlossen).</li>" +
    "<li><b>Veraltete Kurse</b> (älter als 2 Handelstage) sind mit «Kurs vom …» markiert" + (nAlt ? " – aktuell " + (nAlt === 1 ? "1 Kurs" : nAlt + " Kurse") : " – aktuell keiner") + ".</li></ul></div>" +
    abschnitt("Kern und Megathemen", KERN_MEGA, !teil) +
    abschnitt("Einzeltitel-Favoriten: strenger Test", ANALYSE37, teil === "analyse37").replace('<details class="card mth"', '<details class="card mth" id="m-analyse37"') +
    abschnitt("Konjunktur, Zinsen und Trend: 115 Regeln getestet", ANALYSE36, teil === "analyse36").replace('<details class="card mth"', '<details class="card mth" id="m-analyse36"') +
    abschnitt("Lage: so entstehen die drei Ampeln", LAGE_TXT) +
    abschnitt("Alte Wetten (bis 3.5): Regeln",
      "<p><b>Qualitätsfilter (seit 3.4, Entscheid vom 15.12.2026).</b> Jede neue Wette musste alle Punkte erfüllen: nur «Kaufen»; Trefferquote in der Rückrechnung mindestens 60 %; genug Fälle (saisonal: mindestens 20 Jahre, kurz: mindestens 30 Fälle); Chance-Risiko mindestens 2 : 1 (Abstand zum Ziel mindestens doppelt so gross wie zum Stopp); Erwartungswert nach groben Kosten von 0.5 % je Wette (Courtage, Spread, Währungstausch, hin und zurück) über null. Höchstens 5 Wetten je Monat bzw. Woche – es werden keine Plätze mit schwächeren Wetten aufgefüllt, notfalls gibt es keine.</p>" +
      "<p><b>Ziel und Stopp</b> folgen einer festen Regel, die vorher feststeht: Stopp = 1.5 × die übliche Schwankung über die Haltedauer (Standardabweichung der Tagesrenditen der letzten 250 Handelstage × Wurzel der Haltedauer; saisonal 3–15 %, kurz 2.5–12 %), Ziel = 2 × Stopp. So kann niemand die Trefferquote mit kleinen Zielen schönen.</p>" +
      "<p><b>Saisonal (bis 5 pro Monat).</b> Vorfilter wie bisher: Titel und ETFs mit mindestens 10 Jahren Monatskursen, mindestens 70 % der Jahre im Zielmonat im Plus, Mittel ≥ 1 %, Median ≥ 0.5 % und besser als der Durchschnittsmonat. Dann die Rückrechnung mit Tageskursen über die ganze Historie: jedes Jahr Einstieg am letzten Handelstag des Vormonats, Ziel und Stopp nach der Regel oben, Ausstieg am letzten Handelstag des Monats. Rangfolge nach der unteren Grenze der Trefferquote (Wilson, 90 %); Streuung: Rotations-ETF, Schwellenland, Schweiz, Länder- und Branchengrenzen.</p>" +
      "<p><b>Kurz (bis 5 pro Woche).</b> Auslöser: Insider-Käufe (USA ab USD 250’000 in 14 Tagen, direkt bei der SEC geprüft; Schweiz: Management-Käufe ab CHF 100’000 bei der SIX, ohne Vergütungsfälle), Analysten-Hochstufungen der letzten 7 Tage, stark überverkaufte Titel (RSI 14 unter 30, mindestens 15 % unter dem 52-Wochen-Hoch, Analysten positiv) und Quartalszahlen. Eine Wette entsteht nur, wenn ihr Signal die Rückrechnung besteht: alle Fälle dieses Signals im Universum der letzten 12 Monate, Einstieg zum Schlusskurs am Signaltag, gleiche Haltedauer in Handelstagen wie die Wette, Ziel und Stopp nach der Regel oben. Quartalszahlen haben zu wenige Fälle und begründen allein keine Wette mehr.</p>" +
      "<p><b>Erfolg</b> wie bisher: Ziel vor Stopp (Schlusskurse) oder Schlusskurs am Ausstieg über dem Einstieg. Der Erwartungswert ist die mittlere Rendite der zurückgerechneten Fälle minus Kosten.</p>" +
      "<p><b>Alte Wetten:</b> Wetten bis Version 3.3 (darunter «Meiden», Chance-Risiko 1.5 : 1) laufen unverändert weiter und bleiben in der Bilanz, beschriftet mit «alte Regeln». «Meiden» hiess: nicht kaufen bzw. nicht halten – keine Leerverkäufe.</p>") +
    abschnitt("Alte Wetten: Trefferquoten und Rückrechnung",
      "<p><b>Seit 3.4</b> ist die Trefferquote der Anteil erfolgreicher Fälle mit genau der Logik der Wette (Ziel, Stopp, Haltedauer) und steht immer mit der Zahl der Fälle (n). <b>Saisonal:</b> ein Fall je Jahr (Tageskurse, bis über 30 Jahre). <b>Kurz:</b> alle Fälle des Signals in den letzten 12 Monaten über alle Titel des Universums. Alte Wetten zeigen noch die frühere Quote (Jahre mit Kursplus bzw. Kurs nach 10 Handelstagen höher).</p>" +
      '<p><b>Grenzen der Rückrechnung:</b></p><ul class="plain"><li>Das Universum besteht aus heutigen Indexmitgliedern; Firmen, die verschwunden sind, fehlen (Überlebens-Verzerrung, Quoten eher zu gut).</li><li>Kosten nur grob mit 0.5 % je Wette eingerechnet; Steuern und Währungsschwankungen nicht.</li><li>Bei kurzen Wetten stammen alle Fälle aus den letzten 12 Monaten, also aus einer einzigen Marktphase.</li><li>Viele Titel werden geprüft; einige bestehen den Filter auch zufällig. Die Bilanz zeigt, ob es trägt.</li><li>Signale überlappen zeitlich; die Fälle sind nicht unabhängig.</li><li>20 bis 30 Jahre sind nur 20 bis 30 Beobachtungen – ein Monatsmuster kann Zufall sein.</li><li>Die Vergangenheit sagt die Zukunft nicht voraus.</li></ul>') +
    abschnitt("Alte Wetten: Bilanz",
      '<ul class="plain"><li><b>Kaufen:</b> ' + esc(wd.regeln?.kaufen || "") + "</li><li><b>Meiden (nur alte Regeln bis 3.3):</b> " + esc(wd.regeln?.meiden || "") + "</li><li>" + esc(wd.regeln?.kurse || "") + "</li></ul>" +
      "<p>Die Bilanz beginnt bei null und wächst nur mit abgeschlossenen Wetten. Einstieg, Ziel und Stopp werden bei der Veröffentlichung festgelegt und danach nicht mehr verändert." + (bil.alle?.abgeschlossen ? " Bisher: " + bil.alle.abgeschlossen + " abgeschlossene Wetten." : " Noch keine Wette abgeschlossen.") + "</p>") +
    abschnitt("Quellen und Ersatzquellen",
      '<ul class="plain">' +
      "<li><b>Kurse:</b> Yahoo Finance (inoffiziell, verzögert). Fällt Yahoo aus oder liefert alte Werte, springt CNBC als Ersatzquelle ein (Zeitlimit, drei Versuche, Plausibilitätsprüfung)" + (nErsatz ? "; heute " + nErsatz + " Kurse aus der Ersatzquelle" : "") + ". Sonst bleibt der letzte Kurs mit «Kurs vom …».</li>" +
      "<li><b>Analysten:</b> Finviz für US-Titel (Haus, Datum, Einstufung von/zu, Kursziel), sonst Yahoo Finance (teils Wochen verzögert). Schlagzeilen über Google News nur noch als Ersatz – dann steht «nur Schlagzeile, Ersatzquelle» in der Begründung. Konsens und mittleres Kursziel aus Yahoo.</li>" +
      "<li><b>Insider USA:</b> direkt bei der US-Börsenaufsicht (SEC EDGAR, Formular 4) mit Person, Funktion und Link zur Meldung.</li>" +
      "<li><b>Management-Käufe Schweiz:</b> SIX Exchange Regulation; Funktion laut Meldung (exekutiv / nicht exekutiv), sonst «Funktion unbekannt». Namen werden in der Schweiz nicht veröffentlicht.</li>" +
      "<li><b>Termine:</b> Quartalszahlen und Dividenden aus Yahoo, fehlende Firmentermine von Hand mit Quelle ergänzt; Notenbanken aus den offiziellen Kalendern; Börsenfeiertage inklusive Ostern, Auffahrt und Pfingsten berechnet.</li>" +
      "<li><b>Stimmung auf X:</b> wöchentlich ein kleiner Auszug öffentlicher Posts zu den alten kurzen Wetten, eingestuft als positiv, negativ oder neutral. Nicht repräsentativ und nicht in Signal, Ziel oder Trefferquote eingerechnet.</li>" +
      "<li><b>Universum:</b> " + num(ab.titel, 0) + " Aktien und " + ab.etfs + ' ETFs.</li></ul><ul class="plain">' + reg + '</ul><p class="src">Schwellenländer: ' + em + ". " + esc(uni.quellen.ACWI) + ". " + esc(uni.quellen.SPI) + ". ETFs: " + esc(uni.quellen.ETF) + ". " + ab.fehlend + " Titel ohne Kurs bei Yahoo sind nicht enthalten.</p>") +
    abschnitt("Aktualisierung und Prüfungen",
      '<ul class="plain"><li>Kurse, Lage (Ampeln) und Teuerungsschutz: täglich Montag bis Freitag nach US-Börsenschluss. Sind Kurse oder Lage älter als 2 Handelstage, schlägt die automatische Prüfung fehl und meldet es (GitHub-Issue).</li><li>Universum, Kennzahlen und Aktien je Megathema: montags. Themen-ETFs: quartalsweise. Teuerungsschutz: Status am Monatsende.</li><li>Neue Wetten entstehen keine mehr; die Prüfung schlägt fehl, falls doch.</li><li>Bei jeder Änderung laufen Rechentests und Browsertests (Handy, Tablet, Desktop, Barrierefreiheit mit axe).</li></ul>') +
    abschnitt("Was die App nicht kann",
      '<ul class="plain"><li>Sie kennt dein Depot nicht: Rebalancing ist deshalb ein Jahrescheck, den du selbst mit deinen Beständen machst, und sie prüft nicht, ob ein Titel bei deiner Bank handelbar ist.</li><li>Kostenlose Quellen können ausfallen, verzögert sein oder ihr Format ändern; die App zeigt dann alte Werte markiert an, statt zu schätzen.</li><li>Die SPI-Liste ist eine Näherung (alle an der SIX primärkotierten Aktien).</li><li>Analysten-Änderungen ausserhalb der USA kommen teils mit Wochen Verzögerung.</li><li>Information, keine Anlageberatung.</li></ul>') +
    "</div>" + DISCLAIMER, "Methodik");
  if (teil) document.getElementById("m-" + teil)?.scrollIntoView({ block: "start" });
}

function viewDatenschutz() {
  set(zurueck("#/mehr", "Mehr") + '<div class="wrap legal stack"><h1>Datenschutz</h1>' +
    "<p><b>Kurz:</b> Die App hat kein Benutzerkonto, keinen eigenen Server mit Personendaten, keine Cookies, kein Tracking und keine Werbung. Deine Eingaben bleiben in deinem Browser.</p>" +
    "<h2>Schutz im Browser</h2><p>Eine strenge Content-Security-Policy erlaubt nur Skripte, Schriften und Daten von der eigenen Adresse; Drittanbieter-Skripte gibt es keine. Gespeicherte Einstellungen und eingefügte Sicherungscodes werden beim Lesen geprüft; ungültige Werte werden verworfen.</p>" +
    "<h2>Was auf deinem Gerät gespeichert wird</h2><p>Im lokalen Speicher deines Browsers (localStorage, Schlüssel mit Präfix «" + esc(CONFIG.speicherPrefix) + "»): deine Profil-Antworten, die Aufteilung auf A, B, C und D (Vermögen, Anteile, Mindesttranche, Sparbetrag), die in D gewählten Megathemen, der Sparplan-Tag, erledigte Aufgaben der Wochenliste und der Stand der spielerischen Elemente. Diese Daten werden nicht übertragen. Das Löschen der Browserdaten entfernt sie; das Profil lässt sich auch unter «Profil» löschen.</p>" +
    "<h2>Hosting und Server-Protokolle</h2><p>Die App wird über GitHub Pages (GitHub Inc., USA) ausgeliefert. Beim Abruf verarbeitet GitHub technisch notwendige Verbindungsdaten wie die IP-Adresse und kann sie in Server-Protokollen speichern (siehe Datenschutzerklärung von GitHub). Der Betreiber nutzt keine Analyse- oder Statistikdienste.</p>" +
    "<h2>Fremdressourcen</h2><p>Schriften, Symbole und Daten werden von derselben Adresse wie die App geladen (keine Google Fonts, keine CDNs). Erst wenn du einen Link zu einer Quelle öffnest (z. B. Nachrichtenartikel), verlässt du die App; dann gelten die Bestimmungen jener Anbieter.</p>" +
    '<h2>Private Nutzung</h2><p>Die App wird nur privat genutzt. Mit dem <a href="#/sicherung">Sicherungscode</a> nimmst du deine Einstellungen auf ein anderes Gerät mit – ohne Server.</p><p class="src">Stand: Version ' + esc(CONFIG.version) + ".</p></div>" + DISCLAIMER, "Datenschutz");
}
// ---------------------------------------------------------------- Globale Suche
let suchIndex = null;
const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.]+/g, " ").trim();
async function suchIndexLaden() {
  if (suchIndex) return suchIndex;
  const [uni, idx, wd, te] = await Promise.all([data.universum(), data.index(), data.wetten(), data.themenEtfs()]);
  const out = [];
  const etfSyms = new Set(uni.etfs.map((e) => e.s));
  wd.wetten.filter((w) => w.status !== "abgeschlossen").forEach((w) => out.push({ typ: "Alte Wette", href: "#/wette/" + encodeURIComponent(w.id), n: w.name, sub: (w.richtung === "kaufen" ? "Kaufen" : "Meiden") + " · " + periodeText(w), h: norm(w.name + " " + w.symbol), r: 0 }));
  idx.themen.forEach((t) => out.push({ typ: "Megathema", href: "#/portfolio/megathemen/" + t.id, n: t.name, sub: t.kurz, h: norm(t.name + " " + t.kurz), r: 1 }));
  uni.etfs.forEach((e) => out.push({ typ: "ETF", href: "#/etf/" + encodeURIComponent(e.s), n: e.n, sub: e.s + (e.isin ? " · " + e.isin : ""), h: norm(e.n + " " + e.s + " " + (e.isin || "") + " " + (e.kurz || "")), r: 2 }));
  Object.values(te.themen || {}).forEach((x) => (x.etfs || []).forEach((e) => (e.linien || []).forEach((l) => { if (etfSyms.has(l.s)) return; etfSyms.add(l.s); out.push({ typ: "ETF", href: "#/etf/" + encodeURIComponent(l.s), n: e.name, sub: l.s + " · " + l.ccy + " · " + e.isin, h: norm(e.name + " " + l.s + " " + e.isin), r: 2 }); })));
  uni.titel.forEach((t) => out.push({ typ: "Aktie", href: "#/titel/" + encodeURIComponent(t.s), n: t.n, sub: t.s + " · " + t.l, h: norm(t.n + " " + t.s + " " + (t.isin || "") + " " + t.l), r: 3, w: t.w || 0 }));
  suchIndex = out;
  return out;
}
function sucheOeffnen() {
  if (document.getElementById("such")) return;
  const vorher = document.activeElement;
  const d = document.createElement("div");
  d.id = "such"; d.className = "such"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Suche");
  d.innerHTML = '<div class="such-in"><div class="such-top"><label class="sr-only" for="such-i">Suchen nach Aktie, ETF, ISIN, Thema oder Wette</label><input id="such-i" class="inp" type="search" placeholder="Aktie, ETF, ISIN, Thema …" autocomplete="off" enterkeyhint="search"><button type="button" class="btn ghost small" id="such-x" aria-label="Suche schliessen">' + icon("x") + '</button></div><p class="src" id="such-n" aria-live="polite"></p><ul class="plist" id="such-r"></ul></div>';
  document.body.appendChild(d);
  document.body.classList.add("modal");
  const inp = d.querySelector("#such-i");
  const zu = () => { d.remove(); document.body.classList.remove("modal"); if (vorher && vorher.focus) vorher.focus(); };
  d.querySelector("#such-x").addEventListener("click", zu);
  d.addEventListener("keydown", (e) => { if (e.key === "Escape") zu(); });
  d.addEventListener("click", (e) => { if (e.target === d) zu(); if (e.target.closest("a")) zu(); });
  inp.focus();
  let ix = null;
  suchIndexLaden().then((x) => { ix = x; inp.dispatchEvent(new Event("input")); });
  inp.addEventListener("input", () => {
    const q = norm(inp.value);
    const r = document.getElementById("such-r"), n = document.getElementById("such-n");
    if (!ix) { n.textContent = "Lade …"; return; }
    if (q.length < 2) { r.innerHTML = ""; n.textContent = "Mindestens 2 Zeichen eingeben."; return; }
    const teile = q.split(" ");
    const treffer = ix.filter((x) => teile.every((tt) => x.h.includes(tt))).sort((a, b) => a.r - b.r || (b.h.startsWith(q) - a.h.startsWith(q)) || (b.w || 0) - (a.w || 0)).slice(0, 30);
    n.textContent = treffer.length ? treffer.length + (treffer.length === 30 ? "+" : "") + " Treffer" : "Keine Treffer";
    r.innerHTML = treffer.map((x) => '<li><a class="prow" href="' + x.href + '"><span class="pn"><b>' + esc(x.n) + "</b><small>" + esc(x.sub || "") + '</small></span><span class="pill">' + esc(x.typ) + "</span></a></li>").join("");
  });
}

// ---------------------------------------------------------------- Router
const umleiten = (h) => { location.replace(h); };
const routes = [
  [/^#?\/?$/, viewWoche, "start"],
  [/^#\/portfolio(?:\/(aufteilung|kern|megathemen))?(?:\/([\w-]+))?\/?$/, (t, id) => viewPortfolio(t || (id ? "megathemen" : "aufteilung"), id || null), "portfolio"],
  [/^#\/lage(?:\/(details|teuerung))?$/, (t) => viewLage(t || null), "lage"],
  [/^#\/mehr$/, viewMehr, "mehr"],
  [/^#\/wette\/(.+)$/, viewWette, "mehr"],
  [/^#\/bilanz$/, viewBilanz, "mehr"],
  [/^#\/titel\/([\w-]+)\/([^/]+)$/, (_t, s) => umleiten("#/titel/" + encodeURIComponent(s)), null],
  [/^#\/titel\/([^/]+)$/, viewTitel, null],
  [/^#\/etf\/([^/]+)$/, viewEtf, null],
  [/^#\/thema\/([\w-]+)(?:\/\w+)?$/, viewThema, "portfolio"],
  [/^#\/profil\/?$/, viewProfil, "mehr"],
  [/^#\/profil\/quiz$/, viewQuiz, "mehr"],
  [/^#\/methodik(?:\/(analyse36|analyse37))?$/, (t) => viewMethodik(t), "mehr"],
  [/^#\/datenschutz$/, viewDatenschutz, "mehr"],
  [/^#\/impressum$/, () => umleiten("#/mehr"), null],
  [/^#\/sicherung$/, viewSicherung, "mehr"],
  // alte Adressen (bis 3.5) sinnvoll weiterleiten
  [/^#\/aufteilung$/, () => umleiten("#/portfolio"), null],
  [/^#\/a(?:\/(portfolio|sparplan|favoriten|themen))?$/, (t) => umleiten(t === "themen" ? "#/portfolio/megathemen" : "#/portfolio/kern"), null],
  [/^#\/d(?:\/([\w-]+))?$/, (id) => umleiten("#/portfolio/megathemen" + (id ? "/" + id : "")), null],
  [/^#\/(?:b|c)(?:\/[\w-]+)?$/, () => umleiten("#/lage"), null],
  [/^#\/lagebild$/, () => umleiten("#/lage/details"), null],
  [/^#\/beobachtung$/, () => umleiten("#/lage/teuerung"), null],
  [/^#\/(genius|anlage)(\/ergebnis)?\/?$/, () => umleiten("#/portfolio/kern"), null],
  [/^#\/(?:anlage|portfolio)\/aktie\/[\w-]+\/(.+)$/, (s) => umleiten("#/titel/" + encodeURIComponent(s)), null],
  [/^#\/(?:anlage|portfolio)\/etf\/([\w.-]+)$/, (t) => umleiten("#/etf/" + encodeURIComponent(t + ".SW")), null],
  [/^#\/portfolio\/extra\/(.+)$/, (s) => umleiten("#/titel/" + encodeURIComponent(s)), null],
  [/^#\/themen\/?$/, () => umleiten("#/portfolio/megathemen"), null],
  [/^#\/(start|home)\/?$/, () => umleiten("#/"), null],
  [/^#\/info\/?$/, () => umleiten("#/methodik"), null],
];

async function route() {
  const h = location.hash || "#/";
  const m = main();
  for (const [re, fn, nav] of routes) {
    const mm = h.match(re);
    if (!mm) continue;
    document.querySelectorAll("[data-nav]").forEach((a) => { if (a.dataset.nav === nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    m.innerHTML = '<div class="wrap" aria-busy="true"><div class="skeleton"></div><div class="skeleton"></div></div>';
    try {
      await fn(...mm.slice(1).map((x) => (x ? decodeURIComponent(x) : x)));
    } catch (e) {
      console.error(e);
      m.innerHTML = fehlerBox(e);
    }
    window.scrollTo(0, 0);
    const h1 = m.querySelector("h1");
    if (h1 && !h1.hasAttribute("tabindex")) { h1.setAttribute("tabindex", "-1"); }
    if (h1 && route.erste) h1.focus({ preventScroll: true });
    route.erste = true;
    return;
  }
  set('<div class="wrap phead"><h1>Seite nicht gefunden</h1><p><a class="btn" href="#/">Zur Übersicht</a></p></div>', "Nicht gefunden");
}

// Zurück: innerhalb der App einen Schritt zurück (z. B. von der Wette zur Wochenliste), sonst zum Link-Ziel
let schritte = 0;
window.addEventListener("hashchange", () => { schritte++; route(); });
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a.back[data-back]");
  if (a && schritte > 0 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); schritte -= 2; history.back(); }
});
document.getElementById("such-btn").addEventListener("click", sucheOeffnen);
document.addEventListener("keydown", (e) => { if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName || "") && !document.getElementById("such")) { e.preventDefault(); sucheOeffnen(); } });
const serie = spiel.besuch();
route().then(() => { if (serie) toast("Abzeichen: " + serie.name); });

