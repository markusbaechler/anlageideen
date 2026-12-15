// Anlageideen 3.2 · mb – vier Bereiche: A Strategisch, B Saisonale Wetten (Monate), C Kurze Wetten (Wochen), D Megathemen.
import { CONFIG } from "./config.js";
import { data, store, safeSym, prueferSetzen } from "./data.js";
import { esc, num, datum, icon, reveal, toast, reduced, donut } from "./ui.js";
import { FRAGEN, profil } from "./genius.js";
import { profilLaden, profilSpeichern, profilLoeschen } from "./profilstore.js";
import { anteilSetzen, anteilSchritt, betraege, wettenBetraege, modellA, sparplan, wetteStatus, etfVorschlag, themenBetraege, TOEPFE } from "./modell.js";
import { clampTranche } from "./tranchen.js";
import * as spiel from "./spiel.js";
import { wochenAktionen, kursVeraltet } from "./woche.js";
import { PRUEFER, codeErstellen, codeLesen, zusammenfassung, SCHLUESSEL } from "./sicherung.js";
import { grundFavorit, grundThema } from "./grund.js";
import { main, set, mehr, risiko, DISCLAIMER, RISIKO_WETTEN, RISIKO_A, RISIKO_D, kurs, pct, chf, curName, aufteilungLaden, aufteilungSpeichern, MONATE, MON_K, periodeText, SIGNAL, ring, richtungPill, kursChart, saisonBalken, animieren } from "./comp.js";

prueferSetzen(PRUEFER); // 3.3: gespeicherte Einstellungen werden beim Lesen geprüft

const REGION_NAME = { CH: "Schweiz", USA: "USA", Europa: "Europa", Japan: "Japan", Uebrige: "Übrige Industrieländer", EM: "Schwellenländer" };
const GRUPPE = { ch: "Schweiz", welt: "Welt", em: "Schwellenländer" };
const ABC = { a: { k: "A", n: "Strategisch", c: "#3554F4", href: "#/a" }, b: { k: "B", n: "Konjunktur & Zinsen", c: "#00A08A", href: "#/b" }, c: { k: "C", n: "Trend & Charts", c: "#E8590C", href: "#/c" }, d: { k: "D", n: "Megathemen", c: "#7C3AED", href: "#/d" } };

// Bereich D: Themen in Reihenfolge der Attraktivität (Modellzahl der Themenanalyse), je mit ETFs, Aktien und vorgeschlagenem ETF.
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

function aktuellePeriode(wetten, bereich) {
  const ws = wetten.filter((w) => w.bereich === bereich);
  if (!ws.length) return { periode: null, liste: [] };
  const per = [...new Set(ws.map((w) => w.periode))].sort();
  const heute = new Date().toISOString().slice(0, 10);
  // B: der jüngste Monat, der noch läuft oder geplant ist; C: die jüngste Woche
  let p = per[per.length - 1];
  if (bereich === "B") {
    const laufend = per.filter((x) => ws.some((w) => w.periode === x && w.status !== "abgeschlossen"));
    if (laufend.length) p = laufend[0];
  }
  void heute;
  return { periode: p, liste: ws.filter((w) => w.periode === p), alle: per };
}

// ---------------------------------------------------------------- Übersicht
async function viewStart() {
  const pr = profilLaden();
  const [wd, kurse, idx, te, ta, haus, uni, st] = await Promise.all([data.wetten(), data.kurse(), data.index(), data.themenEtfs(), data.themenAktien(),
    pr ? data.haus() : null, pr ? data.etfs() : null, pr ? data.strategie() : null]);
  const auf = aufteilungLaden();
  const bt = betraege(auf);
  const p = pr?.abgeleitet;
  const m = p && haus && uni && st ? modellA({ haus, etfs: uni.etfs, favoriten: st.favoriten }, p, bt.a, auf.tranche) : null;
  const kw = kurse.werte || {};
  // Beträge je Wette (pro Bereich und Periode verteilt)
  const proWette = {};
  const gruppen = {};
  wd.wetten.forEach((w) => { (gruppen[w.bereich + w.periode] ||= []).push(w); });
  Object.values(gruppen).forEach((ws) => { const b = wettenBetraege(ws, ws[0].bereich === "B" ? bt.b : bt.c, auf.tranche); Object.assign(proWette, b.proWette); });
  const dl = dThemen(idx, te, ta, kw), wahl = themenWahl();
  const db = dBetraege(dl, wahl, bt.d, auf.tranche);
  const erst = [];
  if (m && bt.a > 0) erst.push({ key: "erst-A", titel: "Modellportfolio A aufbauen", chf: bt.a, href: "#/a", bereich: "A", text: m.positionen.length + " Positionen" });
  dl.filter((x) => wahl.has(x.id) && db.proThema[x.id]?.chf > 0).forEach((x) => erst.push({ key: "erst-D-" + x.id, titel: x.t.name + " (" + x.etf.linie.ticker + ")", chf: db.proThema[x.id].chf, href: "#/d/" + x.id, bereich: "D",
    kurs: kw[x.etf.linie.s] ? { p: kw[x.etf.linie.s].p, cur: kw[x.etf.linie.s].cur, d: kw[x.etf.linie.s].d } : null, text: "Erstkauf Thema" }));
  const erledigt = erledigtLaden();
  const spar = m && bt.a > 0 ? { betrag: auf.sparplan ?? 500, tag: sparTag() } : null;
  const aktiv = { a: auf.a, b: auf.b, c: auf.c, d: auf.d || 0 };
  const r = wochenAktionen({ heute: heuteIso(), wetten: wd.wetten, kurse: kw, betrag: (w) => proWette[w.id]?.chf || 0, spar, erstkaeufe: erst, erledigt: new Set(Object.keys(erledigt)), aktiv });
  const wo = r.woche;
  const span = wo.mo.slice(0, 7) === wo.fr.slice(0, 7) ? wo.mo.slice(8) + ".–" + datum(wo.fr) : datum(wo.mo) + "–" + datum(wo.fr);
  const zeile = (z, fertig) => {
    const farbe = ABC[z.bereich.toLowerCase()]?.c || "#545D78";
    const kursTxt = z.kurs ? kurs(z.kurs.p, z.kurs.cur) + " (" + datum(z.kurs.d).slice(0, 6) + ")" + kursAlt(z.kurs.d) : z.typ === "erstkauf" || z.typ === "sparplan" ? esc(z.info) : '<span class="nodata">kein Kurs</span>';
    return '<li class="todo' + (fertig ? " done" : "") + '"><a class="todo-a" href="' + z.href + '"><span class="tk sm" style="--tc:' + farbe + '" aria-hidden="true">' + esc(z.bereich) + "</span>" +
      '<span class="pn"><b>' + esc(z.titel) + '</b><small><span class="act act-' + z.typ + '">' + esc(z.aktion) + "</span> bis " + wtag(z.frist) + " · " + kursTxt + "</small></span>" +
      '<span class="pv"><b>' + (z.chf > 0 ? chf(z.chf) : '<span class="nodata">kein Budget</span>') + '</b></span></a>' +
      '<button type="button" class="todo-ok" data-key="' + esc(z.key) + '" aria-pressed="' + !!fertig + '" aria-label="' + (fertig ? "Wieder offen: " : "Erledigt: ") + esc(z.aktion + " " + z.titel) + '">' + HAKEN + "</button></li>";
  };
  const nt = r.naechste;
  const ntTag = (iso) => wtag(iso) + iso.slice(0, 4);
  const posten = (xs) => (xs.length ? '<ul class="plist naechst">' + xs.map((x) => '<li><a class="prow" href="' + x.href + '"><span class="pn"><b>' + esc(x.titel) + '</b></span><span class="pv"><b>' + (x.chf > 0 ? chf(x.chf) : '<span class="nodata">kein Budget</span>') + "</b></span></a></li>").join("") + "</ul>" : "");
  const leer = !r.zeilen.length ? '<div class="card leer" id="leer"><p class="leer-t"><b>' + (r.erledigt.length ? "Alles erledigt für diese Woche." : "Diese Woche nichts zu tun.") + "</b></p>" +
    (nt ? '<p class="naechst-t">Nächster Schritt: <b>' + esc(nt.typ === "kauf" ? nt.text + " am " + ntTag(nt.datum) : nt.text) + "</b>" + (nt.typ === "kauf" ? "" : " · " + ntTag(nt.datum) + (nt.ungefaehr ? " (sobald erzeugt)" : "")) + "</p>" +
      (nt.typ === "kauf" ? '<p class="src">Einstieg zum Schlusskurs; Beträge aus deiner Aufteilung (Topf ' + esc(nt.bereich) + ").</p>" : "") + posten(nt.posten || []) : '<p class="src">Kein Termin mit Geld geplant. <a href="#/aufteilung">Aufteilung prüfen</a></p>') + "</div>" : "";
  // 3.4: richtiger Grund, wenn Kaufen-Wetten kein Geld erhalten (Bereich auf 0 % oder Mindesttranche)
  const ohneNach = {};
  r.ohneBudget.forEach((z) => { (ohneNach[z.bereich] ||= []).push(z); });
  const ohneTxt = Object.entries(ohneNach).map(([b, xs]) => {
    const n = xs.length, wort = n === 1 ? "Wette" : "Wetten";
    if (!(auf[b.toLowerCase()] > 0)) return '<p class="src ohne">Bereich ' + b + " steht auf 0 % – " + (n === 1 ? "die laufende Kaufen-Wette" : "die " + n + " Kaufen-Wetten") + " dort " + (n === 1 ? "erhält" : "erhalten") + ' kein Geld. <a href="#/aufteilung">Aufteilung ändern</a></p>';
    return '<p class="src ohne">' + n + " Kaufen-" + wort + " in " + b + " " + (n === 1 ? "erhält" : "erhalten") + " kein Geld, weil Topf " + b + " (" + chf(bt[b.toLowerCase()]) + ") mit der Mindesttranche von " + chf(auf.tranche) + " nicht für alle reicht (" + xs.map((z) => esc(z.titel)).join(", ") + '). <a href="#/aufteilung">Aufteilung ändern</a></p>';
  }).join("");
  const Bp = aktuellePeriode(wd.wetten, "B"), Cp = aktuellePeriode(wd.wetten, "C");
  const offenePos = (per) => per.liste.filter((w) => w.richtung === "kaufen" && ["offen", "geplant"].includes(w.status) && proWette[w.id]?.chf > 0);
  const nB = offenePos(Bp), nC = offenePos(Cp);
  // 3.5: B und C erhalten keine Wetten mehr (kein Signal hat den Test bestanden) – nur Lagebild
  void nB; void nC;
  const posTxt = (xs, k) => (!(auf[k] > 0) ? "steht auf 0 % · keine Wetten, nur Lagebild" : "keine Wetten – Geld nach A oder D verschieben");
  const bcHinweis = bcGeldHinweis(auf, bt);
  const nD = Object.values(db.proThema).filter((x) => x.chf > 0).length;
  const topf = (k, sub) => '<li><a class="prow" href="' + ABC[k].href + '"><span class="tk sm" style="--tc:' + ABC[k].c + '" aria-hidden="true">' + ABC[k].k + '</span><span class="pn"><b>' + ABC[k].k + " · " + ABC[k].n + "</b><small>" + sub + '</small></span><span class="pv"><b>' + chf(bt[k]) + "</b><small>" + auf[k] + " %</small></span></a></li>";
  set('<header class="phead wrap"><p class="eyebrow">KW ' + wo.kw + " · " + span + '</p><h1>Diese Woche zu tun</h1><p class="lead">Was du diese Woche kaufen oder verkaufen solltest – passend zu deiner Aufteilung.</p></header>' +
    '<div class="wrap stack">' +
    (p ? "" : '<a class="card cta" href="#/profil/quiz"><span class="ico">' + icon("ziel") + '</span><span><b>Profil bestimmen</b><small>5 Karten, 1 Minute. Danach erscheinen Modellportfolio A und Sparplan in der Liste.</small></span>' + icon("chevron", "go") + "</a>") +
    (r.zeilen.length ? '<ol class="card todos" aria-label="Aktionen dieser Woche">' + r.zeilen.map((z) => zeile(z, false)).join("") + "</ol>" : leer) +
    ohneTxt + bcHinweis +
    (r.erledigt.length ? '<details class="card mehr"><summary>Erledigt (' + r.erledigt.length + ')</summary><ol class="todos">' + r.erledigt.map((z) => zeile(z, true)).join("") + "</ol></details>" : "") +
    '<h2 class="lh">Deine Aufteilung</h2><ul class="card plist toepfe">' +
    topf("a", !(auf.a > 0) ? "steht auf 0 %" : m ? m.positionen.length + " Positionen" : "Profil fehlt") + topf("b", posTxt(nB, "b")) + topf("c", posTxt(nC, "c")) + topf("d", !(auf.d > 0) ? "steht auf 0 %" : nD ? nD + (nD === 1 ? " Thema" : " Themen") + " mit Betrag" : "kein Thema gewählt") + "</ul>" +
    '<p class="row"><a class="btn ghost small" href="#/aufteilung">' + icon("regler") + 'Aufteilung</a><a class="btn ghost small" href="#/bilanz">' + icon("pokal") + "Bilanz</a></p>" +
    '<details class="mehr-txt"><summary>Mehr erfahren: Wie entsteht die Liste?</summary><p>Die Liste zeigt nur, was du diese Woche (Montag bis Freitag) wirklich tun musst – nur für Töpfe mit mehr als 0 % und nur Käufe und Verkäufe (kein «Meiden»): den Sparplan A an deinem Ausführungstag (' + sparTag() + '. des Monats, bei Wochenende oder Feiertag am nächsten Handelstag; <a href="#/a/sparplan">ändern</a>) und Erstkäufe für A und gewählte Themen in D, bis du sie als erledigt markierst. Beträge aus deiner Aufteilung und der Mindesttranche, Kurse mit Datum aus Yahoo Finance (verzögert). B und C erscheinen seit Version 3.5 nie in der Liste: Dort hat kein Signal den Test bestanden, es gibt nur ein Lagebild ohne Geld.</p></details>' +
    "</div>" + DISCLAIMER, "Diese Woche");
  main().querySelectorAll(".todo-ok").forEach((b) => b.addEventListener("click", () => {
    const e = erledigtLaden(); const k = b.dataset.key;
    if (e[k]) delete e[k]; else e[k] = heuteIso();
    store.set("erledigt", e);
    toast(e[k] ? "Als erledigt markiert" : "Wieder offen");
    viewStart().then(() => { const x = main().querySelector('.todo-ok[data-key="' + CSS.escape(k) + '"]'); (x || main().querySelector("h1"))?.focus({ preventScroll: true }); });
  }));
}

// ---------------------------------------------------------------- Aufteilung (Regler)
async function viewAufteilung() {
  const [wd, idx, te, ta] = await Promise.all([data.wetten(), data.index(), data.themenEtfs(), data.themenAktien()]);
  let auf = aufteilungLaden();
  const dl = dThemen(idx, te, ta), wahl = themenWahl();
  const B = aktuellePeriode(wd.wetten, "B"), C = aktuellePeriode(wd.wetten, "C");
  const regler = (k) => '<div class="regler" style="--tc:' + ABC[k].c + '"><div class="rg-top"><label for="r-' + k + '"><span class="tk" aria-hidden="true">' + ABC[k].k + "</span> " + ABC[k].n + '</label><output id="o-' + k + '" for="r-' + k + '"></output></div>' +
    '<div class="rg-zeile"><button type="button" class="rg-btn" id="m-' + k + '" data-k="' + k + '" data-r="-1" aria-label="' + ABC[k].k + ' um 5 % verringern" aria-controls="r-' + k + '">−</button>' +
    '<input type="range" id="r-' + k + '" min="0" max="100" step="5" value="' + auf[k] + '" aria-describedby="h-' + k + '">' +
    '<button type="button" class="rg-btn" id="p-' + k + '" data-k="' + k + '" data-r="1" aria-label="' + ABC[k].k + ' um 5 % erhöhen" aria-controls="r-' + k + '">+</button></div>' +
    '<p class="src" id="h-' + k + '"></p></div>';
  set(zurueck("#/", "Woche") + kopf("Aufteilung", "Wie viel in welchen Topf?", "Verschiebe den Griff eines Reglers waagrecht oder nutze die Tasten − und +. Jeder Schritt sind 5 %. Die Summe bleibt immer 100 %. Gespeichert wird nur auf diesem Gerät.") +
    '<div class="wrap stack"><div class="card"><label class="fld" for="verm">Vermögen in CHF</label><input id="verm" class="inp" inputmode="numeric" autocomplete="off" value="' + num(auf.vermoegen, 0) + '"><p class="src">Beispielwert, bitte anpassen. Die App überträgt nichts.</p></div>' +
    '<div class="card">' + TOEPFE.map(regler).join("") + '<div class="aufbar" aria-hidden="true">' + TOEPFE.map((k) => '<i id="b' + k + '"></i>').join("") + '</div><p class="src rg-hilfe">Damit sich beim Scrollen nichts verstellt: Ein Regler bewegt sich nur, wenn du seinen Griff waagrecht ziehst. Tippen auf die Spur ändert nichts.</p></div>' +
    '<div class="card"><label class="fld" for="tr">Mindesttranche je Position (CHF)</label><input id="tr" class="inp" inputmode="numeric" autocomplete="off" value="' + num(auf.tranche, 0) + '"><p class="src">Kleinere Positionen lohnen sich wegen Courtagen kaum. Standard CHF 5’000.</p><button type="button" class="btn ghost small" id="std">Standard wiederherstellen</button></div>' +
    '<div class="card" id="folgen" aria-live="polite"></div></div>' + DISCLAIMER, "Aufteilung");
  const $ = (id) => document.getElementById(id);
  const zahl = (s) => Number(String(s).replace(/[^\d]/g, "")) || 0;
  function zeichnen() {
    const bt = betraege(auf);
    TOEPFE.forEach((k) => { $("r-" + k).value = auf[k]; $("r-" + k).style.setProperty("--fill", auf[k] + "%"); $("o-" + k).innerHTML = "<b>" + auf[k] + " %</b> · " + chf(bt[k]); $("b" + k).style.width = auf[k] + "%"; $("r-" + k).setAttribute("aria-valuetext", auf[k] + " Prozent, " + chf(bt[k])); });
    const wb = (liste, budget) => wettenBetraege(liste.filter((w) => w.status !== "abgeschlossen"), budget, auf.tranche);
    const xb = wb(B.liste, bt.b), xc = wb(C.liste, bt.c);
    const xd = dBetraege(dl, wahl, bt.d, auf.tranche);
    $("h-a").textContent = "Modellportfolio mit ETF-Kern, Favoriten und Sparplan.";
    $("h-d").textContent = !wahl.size ? "Noch keine Themen gewählt." : xd.n ? xd.n + " von " + xd.nGewaehlt + " gewählten Themen à " + chf(xd.jeThema) : xd.nMitEtf ? "Zu wenig für eine Tranche – keine Position." : "Kein gewähltes Thema mit passendem ETF.";
    void xb; void xc;
    // 3.5: keine Wetten in B und C – Geld dort bleibt ohne Aufgabe
    ["b", "c"].forEach((k) => { $("h-" + k).textContent = auf[k] > 0 ? "Keine Wetten (seit 3.5) – dieses Geld bleibt ohne Aufgabe. Besser nach A oder D verschieben." : "Keine Wetten (seit 3.5), nur Lagebild – 0 % passt."; $("h-" + k).classList.toggle("warn-t", auf[k] > 0); });
    $("folgen").innerHTML = "<h2 class=\"h3\">Was daraus folgt</h2><ul class=\"plain\"><li><b>A:</b> " + chf(bt.a) + ' fürs <a href="#/a">Modellportfolio</a>.</li><li><b>B:</b> ' + chf(bt.b) + " → " + esc($("h-b").textContent) + '</li><li><b>C:</b> ' + chf(bt.c) + " → " + esc($("h-c").textContent) + '</li><li><b>D:</b> ' + chf(bt.d) + " → " + esc($("h-d").textContent) + ' <a href="#/d">Themen wählen</a></li></ul><p class="src">B und C erhalten seit 3.5 keine Wetten (Standard für neue Nutzer: A 90 %, D 10 %). In D erhalten bei knappem Betrag die attraktivsten gewählten Themen eine Tranche.</p>';
  }
  const speichern = () => { aufteilungSpeichern(auf); belohnen("aufteilung"); };
  const schritt = (k, r) => { const neu = anteilSchritt(auf, k, r); if (TOEPFE.some((x) => neu[x] !== auf[x])) { auf = neu; zeichnen(); speichern(); } };
  // Regler: nur ein waagrechter Zug, der auf dem Griff beginnt, verschiebt den Wert (in 5-%-Schritten). Tippen auf die Spur
  // und senkrechtes Scrollen ändern nichts. Tastatur: Pfeile, Bild auf/ab ±5 %, Pos1/Ende 0/100 %.
  const GRIFF = 14, SCHWELLE = 6;
  const griffX = (inp) => { const r = inp.getBoundingClientRect(); return r.left + GRIFF + ((Number(inp.value) || 0) / 100) * (r.width - 2 * GRIFF); };
  TOEPFE.forEach((k) => {
    const inp = $("r-" + k);
    let z = null;
    inp.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault(); // kein Sprung beim Tippen auf die Spur, kein natives Ziehen
      inp.focus({ preventScroll: true });
      const aufGriff = Math.abs(e.clientX - griffX(inp)) <= 24 && Math.abs(e.clientY - (inp.getBoundingClientRect().top + inp.getBoundingClientRect().height / 2)) <= 24;
      z = { id: e.pointerId, x: e.clientX, y: e.clientY, aktiv: aufGriff, zieht: false, dx: e.clientX - griffX(inp), start: { ...auf } };
    });
    inp.addEventListener("pointermove", (e) => {
      if (!z || e.pointerId !== z.id || !z.aktiv) return;
      const dx = e.clientX - z.x, dy = e.clientY - z.y;
      if (!z.zieht) {
        if (Math.abs(dy) > SCHWELLE && Math.abs(dy) >= Math.abs(dx)) { z.aktiv = false; return; } // senkrecht: Scrollen
        if (Math.abs(dx) < SCHWELLE || Math.abs(dx) <= Math.abs(dy)) return;
        z.zieht = true;
        try { inp.setPointerCapture(e.pointerId); } catch {}
        inp.classList.add("zieht");
      }
      const r = inp.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (e.clientX - z.dx - r.left - GRIFF) / (r.width - 2 * GRIFF)));
      const neu = anteilSetzen(auf, k, Math.round(p * 100));
      if (TOEPFE.some((x) => neu[x] !== auf[x])) { auf = neu; zeichnen(); }
    });
    const ende = (e, abbruch) => {
      if (!z || e.pointerId !== z.id) return;
      if (abbruch && z.zieht) auf = z.start; // vom Browser abgebrochen (z. B. Geste): Stand vor dem Zug
      const geaendert = z.zieht && TOEPFE.some((x) => auf[x] !== z.start[x]);
      z = null; inp.classList.remove("zieht");
      zeichnen();
      if (geaendert) speichern();
    };
    inp.addEventListener("pointerup", (e) => ende(e, false));
    inp.addEventListener("pointercancel", (e) => ende(e, true));
    inp.addEventListener("keydown", (e) => {
      const r = { ArrowRight: 1, ArrowUp: 1, PageUp: 1, ArrowLeft: -1, ArrowDown: -1, PageDown: -1 }[e.key];
      if (r) { e.preventDefault(); schritt(k, r); }
      else if (e.key === "Home" || e.key === "End") { e.preventDefault(); const neu = anteilSetzen(auf, k, e.key === "Home" ? 0 : 100); if (TOEPFE.some((x) => neu[x] !== auf[x])) { auf = neu; zeichnen(); speichern(); } }
    });
    // Änderung ohne Zeiger (z. B. Hilfstechnik, die den Wert direkt setzt): übernehmen, falls sie nicht vom eigenen Zug stammt
    inp.addEventListener("input", () => { if (z) return; const v = Number(inp.value); if (v !== auf[k]) { auf = anteilSetzen(auf, k, v); zeichnen(); } });
    inp.addEventListener("change", () => { if (!z) speichern(); });
  });
  main().querySelectorAll(".rg-btn").forEach((b) => b.addEventListener("click", () => schritt(b.dataset.k, Number(b.dataset.r))));
  $("verm").addEventListener("change", (e) => { auf.vermoegen = zahl(e.target.value); e.target.value = num(auf.vermoegen, 0); zeichnen(); speichern(); });
  $("tr").addEventListener("change", (e) => { auf.tranche = clampTranche(e.target.value); e.target.value = num(auf.tranche, 0); zeichnen(); speichern(); });
  $("std").addEventListener("click", () => { auf.tranche = 5000; $("tr").value = num(5000, 0); zeichnen(); speichern(); toast("Mindesttranche auf CHF 5’000 gesetzt"); });
  zeichnen();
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
        else { const pr = profilSpeichern(antw); belohnen("profil"); toast("Profil gespeichert: " + pr.abgeleitet.persona.name); location.hash = "#/a"; }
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
const etfHref = (e) => (e ? "#/etf/" + encodeURIComponent(e.ticker + ".SW") : "#/a");
const KLASSE = { aktien: ["Aktien", "#3554F4"], obli: ["Obligationen CHF", "#00C2A8"], gold: ["Gold", "#F5A524"], liq: ["Liquidität", "#AEB5CC"] };

function posZeile(x) {
  const href = x.typ === "aktie" ? "#/titel/" + encodeURIComponent(x.t.s) : x.typ === "etf" ? etfHref(x.e) : null;
  const sub = x.typ === "aktie" ? esc(x.t.s) + " · " + esc(x.t.l) + " · Score " + x.t.score : x.e ? esc(x.e.ticker) + " · TER " + num(x.e.ter, 2) + " % · " + esc(x.e.anbieter || "") : x.typ === "konto" ? "Bankkonto" : '<span class="nodata">kein passender ETF</span>';
  const inner = '<span class="pn"><b>' + esc(x.typ === "etf" && x.e ? x.e.name : x.name) + "</b><small>" + (x.typ === "etf" && x.e ? esc(x.name) + " · " : "") + sub + '</small></span><span class="pv"><b>' + chf(x.chf) + "</b><small>" + num(x.w, 1) + " %</small></span>";
  return "<li>" + (href ? '<a class="prow" href="' + href + '">' + inner + "</a>" : '<div class="prow">' + inner + "</div>") + "</li>";
}

async function viewA(sub = "portfolio") {
  const pr = profilLaden();
  const [haus, uni, st] = await Promise.all([data.haus(), data.etfs(), data.strategie()]);
  const auf = aufteilungLaden();
  const bt = betraege(auf);
  belohnen("strategie");
  const p = pr?.abgeleitet;
  const m = p ? modellA({ haus, etfs: uni.etfs, favoriten: st.favoriten }, p, bt.a, auf.tranche) : null;
  let portfolio = "";
  if (!m) {
    portfolio = '<a class="card cta" href="#/profil/quiz"><span class="ico">' + icon("ziel") + '</span><span><b>Profil fehlt</b><small>Mit 5 Karten bestimmst du dein Risikoprofil. Daraus entsteht das Modellportfolio.</small></span>' + icon("chevron", "go") + "</a>";
  } else {
    const kl = ["aktien", "obli", "gold", "liq"].map((k) => ({ n: KLASSE[k][0], w: m.ak[k === "liq" ? "liq" : k], c: KLASSE[k][1] }));
    const gruppe = (titel, liste, txt = "") => (liste.length ? '<h2 class="lh">' + titel + "</h2>" + (txt ? '<p class="src">' + txt + "</p>" : "") + '<ul class="plist">' + liste.map(posZeile).join("") + "</ul>" : "");
    const P = m.positionen;
    const entf = m.entfernt.length ? '<p class="notice">' + m.entfernt.length + " kleine Position(en) unter der Mindesttranche von " + chf(auf.tranche) + ' wurden auf die übrigen Positionen derselben Anlageklasse verteilt.</p>' : "";
    portfolio = '<div class="card"><div class="alloc"><div>' + donut(kl, "Aktien:" + m.ak.aktien + " %") + '</div><ul class="legend">' + kl.map((x) => '<li><i style="background:' + x.c + '"></i>' + x.n + "<b>" + x.w + " %</b></li>").join("") + '</ul></div><p class="src">Profil «' + esc(p.persona.name) + "» (Risiko " + p.risiko + "/100). Aktien: " + (100 - m.etPct) + " % ETF-Kern, " + m.etPct + ' % Einzeltitel.</p><details class="mehr-txt"><summary>Mehr erfahren: Regionen und Gewichte</summary><p class="src">Megathemen stehen separat in <a href="#/d">Bereich D</a>. Regionen neutral nach MSCI-ACWI-Gewichten mit Konsens-Tilt grosser Häuser (Stand ' + esc(haus.stand) + ').</p></details></div>' +
      '<div class="card">' + entf +
      gruppe("ETF-Kern", P.filter((x) => x.baustein === "kern")) +
      gruppe("Einzeltitel-Favoriten", P.filter((x) => x.baustein === "favorit"), m.nTitel < m.nSoll ? "Mit " + chf(bt.a) + " und einer Mindesttranche von " + chf(auf.tranche) + " reicht es für " + m.nTitel + " statt " + m.nSoll + " Titel." : "") +
      gruppe("Obligationen und Gold", P.filter((x) => x.baustein === "obli" || x.baustein === "gold")) +
      gruppe("Liquidität", P.filter((x) => x.baustein === "liq")) + "</div>";
  }
  const sparMonat = auf.sparplan || 500;
  const spar = m ? '<div class="card"><label class="fld" for="spar">Monatlicher Sparbetrag (CHF)</label><input id="spar" class="inp" inputmode="numeric" autocomplete="off" value="' + num(sparMonat, 0) + '"><label class="fld" for="spartag">Ausführungstag im Monat (1–28)</label><input id="spartag" class="inp" type="number" inputmode="numeric" min="1" max="28" value="' + sparTag() + '"><p class="src">Erscheint in «Diese Woche zu tun»; fällt der Tag auf ein Wochenende oder einen Feiertag, gilt der nächste Handelstag.</p><div id="sparliste" aria-live="polite"></div><p class="src">Der Sparplan fliesst nur in die ETFs des Modells (Kern, Obligationen, Gold), im gleichen Verhältnis. Beträge unter CHF 50 gehen in die grösste Position. Ob ein ETF bei Saxo als Sparplan verfügbar ist und was er kostet, bitte vor dem Einrichten prüfen.</p></div>' : '<p class="notice">Zuerst das Profil bestimmen.</p>';
  const fav = (g) => { const liste = st.favoriten[g]?.titel || []; return '<ol class="fav">' + liste.map((t, i) => { const gr = grundFavorit(t, st.stand); return '<li><details class="fz"><summary><span class="rank">' + (i + 1) + '</span><span class="pn"><b>' + esc(t.n) + "</b><small>" + esc(t.l) + " · " + esc(t.sek) + '</small></span><span class="pv"><b>' + t.score + '</b><small>Score</small></span></summary>' + (gr.length ? '<p class="grund">' + gr.map(esc).join(" ") + "</p>" : '<p class="nodata">keine Kennzahlen</p>') + '<p><a href="#/titel/' + encodeURIComponent(t.s) + '">' + esc(t.s) + " · Titel-Details und Kurs</a></p></details></li>"; }).join("") + "</ol>"; };
  const favs = '<div class="chips" role="group" aria-label="Region">' + Object.entries(GRUPPE).map(([g, n], i) => '<button type="button" class="chip" aria-pressed="' + (i === 0) + '" data-g="' + g + '">' + n + "</button>").join("") + '</div><div class="card" id="favliste">' + fav("ch") + '</div><details class="mehr-txt"><summary>Mehr erfahren: Wie entsteht der Score?</summary><p class="src">Neutrale Auswahl aus ' + (st.favoriten.ch.pool + st.favoriten.welt.pool + st.favoriten.em.pool) + " geprüften Titeln (Filter: " + esc(st.regeln.filter) + "). Score 0–100 aus Qualität 30, Wachstum 20, Bewertung 20, Bilanz 10, Analysten 20 – Perzentile im jeweiligen Pool. Stand " + datum(st.stand) + ", Daten Yahoo Finance. Keine Kaufempfehlung.</p></details>";
  set(kopf("A · Strategisch", "Langfristig anlegen", m ? "Modellportfolio für " + chf(bt.a) + " (Topf A, " + auf.a + " % deines Vermögens). ETFs bilden den Kern." : "Modellportfolio nach deinem Risikoprofil, mit ETFs als Kern.") +
    '<div class="wrap">' + tabs("ta", [["portfolio", "Portfolio"], ["sparplan", "Sparplan"], ["favoriten", "Favoriten"]], sub) +
    '<section id="pan-portfolio" role="tabpanel" aria-labelledby="tab-portfolio" class="stack"' + (sub !== "portfolio" ? " hidden" : "") + ">" + portfolio + "</section>" +
    '<section id="pan-sparplan" role="tabpanel" aria-labelledby="tab-sparplan" class="stack"' + (sub !== "sparplan" ? " hidden" : "") + ">" + spar + "</section>" +
    '<section id="pan-favoriten" role="tabpanel" aria-labelledby="tab-favoriten" class="stack"' + (sub !== "favoriten" ? " hidden" : "") + ">" + favs + "</section>" +
    risiko(RISIKO_A, "Verluste von 30 % und mehr möglich") + "</div>" + DISCLAIMER, "A · Strategisch");
  tabsBinden("ta", (k) => history.replaceState(null, "", "#/a" + (k === "portfolio" ? "" : "/" + k)));
  main().querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", () => {
    main().querySelectorAll("[data-g]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    document.getElementById("favliste").innerHTML = fav(b.dataset.g);
  }));
  if (m) {
    const inp = document.getElementById("spar");
    const zeichne = () => {
      const v = Number(String(inp.value).replace(/[^\d]/g, "")) || 0;
      const rows = sparplan(m.positionen, v);
      document.getElementById("sparliste").innerHTML = rows.length ? '<ul class="plist">' + rows.map((r) => '<li><a class="prow" href="' + etfHref(r.e) + '"><span class="pn"><b>' + esc(r.e.name) + "</b><small>" + esc(r.e.ticker) + " · " + esc(r.name) + '</small></span><span class="pv"><b>' + chf(r.chf) + "</b><small>pro Monat</small></span></a></li>").join("") + '</ul><p class="src">Pro Jahr: ' + chf(v * 12) + ".</p>" : '<p class="nodata">Betrag eingeben.</p>';
      return v;
    };
    inp.addEventListener("change", () => { const v = zeichne(); inp.value = num(v, 0); const a = aufteilungLaden(); a.sparplan = v; aufteilungSpeichern(a); belohnen("sparplan"); });
    zeichne();
    const tg = document.getElementById("spartag");
    tg.addEventListener("change", () => { const v = Math.min(28, Math.max(1, Math.round(Number(tg.value) || 25))); tg.value = v; store.set("sparTag", v); toast("Sparplan am " + v + ". des Monats"); });
  }
  reveal(main());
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
function bcGeldHinweis(auf, bt) {
  const k = ["b", "c"].filter((x) => auf[x] > 0);
  if (!k.length) return "";
  const teile = k.map((x) => x.toUpperCase() + " " + auf[x] + " % (" + chf(bt[x]) + ")").join(" und ");
  return '<p class="notice warn" id="bc-geld">' + teile + ": Dieses Geld erhält seit Version 3.5 keine Wetten mehr. Verschiebe es nach A oder D. " + '<a href="#/aufteilung">Aufteilung ändern</a></p>';
}
function statusKarte(k) {
  return '<div class="card status" id="' + k + '-status"><p class="leer-t"><b>' + KEIN_SIGNAL + "</b></p><p>Grund: " + KEIN_GRUND + '.</p><p class="src"><a href="#/methodik/analyse36">So wurde getestet</a> · keine Aufgabe in «Diese Woche zu tun»</p></div>';
}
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
function beobKurz(bo) {
  if (!bo) return '<a class="card cta" href="#/beobachtung"><span><b>Beobachtungsposten «Teuerungsregel»</b><small class="nodata">keine Daten</small></span>' + icon("chevron", "go") + "</a>";
  const l = bo.log[bo.log.length - 1];
  return '<a class="card cta" href="#/beobachtung" id="beob-kurz"><span><b>Beobachtungsposten «Teuerungsregel»</b><small>Ohne Geld · nicht gesichert · aktuell: ' + (bo.position === "teuerung" ? "Energie + Gold" : "Welt-Aktien") + " (Stand " + datum(l.datum) + ")</small></span>" + icon("chevron", "go") + "</a>";
}

async function viewB() {
  const [lb, bo] = await Promise.all([data.lagebild(), data.beobachtung()]);
  belohnen("saison");
  const auf = aufteilungLaden();
  const bt = betraege(auf);
  set(kopf("B · Konjunktur & Zinsen", "Nichts zu tun", "Hier gibt es keine Wetten und kein Geld – nur ein Lagebild zur Information.") +
    '<div class="wrap stack">' + statusKarte("b") + bcGeldHinweis({ ...auf, c: 0 }, bt) + lagebildB(lb) + beobKurz(bo) + "</div>" + DISCLAIMER, "B · Konjunktur & Zinsen");
}

async function viewC(periodeWahl = null) {
  const [wd, lb] = await Promise.all([data.wetten(), data.lagebild()]);
  belohnen("kurz");
  const auf = aufteilungLaden();
  const bt = betraege(auf);
  const akt = aktuellePeriode(wd.wetten, "C");
  const per = periodeWahl || akt.periode;
  const liste = per ? wd.wetten.filter((w) => w.bereich === "C" && w.periode === per) : [];
  const laufend = liste.filter((w) => w.status !== "abgeschlossen");
  const frueher = (akt.alle || []).filter((x) => x !== per);
  const alt = liste.length ? '<section class="card" id="c-alt"><h2 class="h3">Wetten nach alten Regeln · ' + esc(periodeText({ bereich: "C", periode: per })) + "</h2>" +
    '<p class="src">' + (laufend.length ? "Laufen ohne neues Geld bis zum Ausstieg am " + datum(liste[0].ausstieg) + " weiter – nur für eine ehrliche Bilanz. Keine Aufgabe." : "Abgeschlossen, zählen in der Bilanz.") + ' <a href="#/bilanz">Bilanz</a></p><ul class="plist wlist">' + liste.map((w) => wetteKarte(w, null, true)).join("") + "</ul></section>" : "";
  set(kopf("C · Trend & Charts", "Nichts zu tun", "Hier gibt es keine neuen Wetten und kein Geld – nur ein Lagebild zur Information.") +
    '<div class="wrap stack">' + statusKarte("c") + bcGeldHinweis({ ...auf, b: 0 }, bt) + lagebildC(lb) + alt +
    (frueher.length ? mehr("Frühere Wochen", '<ul class="plain">' + frueher.map((x) => '<li><a href="#/c/' + x + '">' + periodeText({ bereich: "C", periode: x }) + "</a></li>").join("") + "</ul>") : "") +
    (liste.length ? risiko(RISIKO_WETTEN, "zu den alten Wetten") : "") + "</div>" + DISCLAIMER, "C · Trend & Charts");
}

async function viewLagebild() {
  const lb = await data.lagebild();
  set(zurueck("#/mehr", "Mehr") + kopf("Lagebild B · C", "Konjunktur, Zinsen und Trend", "Nur Information: kein Signal, kein Geld, keine Aufgabe. Jeder Wert mit Datum; Veraltetes ist markiert.") +
    '<div class="wrap stack">' + lagebildB(lb) + lagebildC(lb) + '<p class="src">Warum ohne Geld? ' + KEIN_GRUND + '. <a href="#/methodik/analyse36">So wurde getestet</a></p></div>' + DISCLAIMER, "Lagebild");
}

async function viewBeobachtung() {
  const bo = await data.beobachtung();
  const kopfHtml = zurueck("#/b", "B · Konjunktur & Zinsen") + kopf("B · Beobachtungsposten ohne Geld", "Teuerungsregel", "Wir schauen live zu, ob die Regel ab jetzt etwas taugt – ohne Geld und ohne Aufgabe.");
  if (!bo) { set(kopfHtml + '<div class="wrap"><p class="nodata">keine Daten</p></div>' + DISCLAIMER, "Teuerungsregel"); return; }
  const l = bo.log[bo.log.length - 1];
  const diff = bo.index.regel - bo.index.acwi;
  const zeile = (x) => "<tr><th scope=\"row\">" + datum(x.datum) + "</th><td>" + (x.art === "start" ? "Start" : "Monatsende") + "</td><td>" + (x.teuerung == null ? '<span class="nodata">keine Daten</span>' : num(x.teuerung, 2) + " % (" + esc(MONATE[+x.cpiMonat.slice(5) - 1].slice(0, 3)) + ")") + "</td><td>" + (x.vor6 == null ? "–" : num(x.vor6, 2) + " %") + "</td><td>" + (x.bedingung == null ? "–" : x.bedingung ? "ja" : "nein") + "</td><td>" + (x.position === "teuerung" ? "Energie + Gold" : "Welt") + "</td><td>" + num(x.regel, 2) + "</td><td>" + num(x.acwi, 2) + "</td></tr>";
  set(kopfHtml + '<div class="wrap stack">' +
    '<p class="notice warn" id="beob-warn"><b>Nicht gesichert.</b> Im Rückblick 2015–11.2026 lag die Regel nur dank 2022 vorne (+1.38 % pro Jahr gegenüber Welt-Aktien, statistisch nicht gesichert; ohne 2022 −0.74 % pro Jahr). Deshalb kein Geld.</p>' +
    '<div class="card"><h2 class="h3">Regel</h2><p>' + esc(bo.regel) + '</p><p class="src">' + esc(bo.instrumente.welt) + " · " + esc(bo.instrumente.energie) + " · " + esc(bo.instrumente.gold) + ". " + esc(bo.instrumente.hinweis) + "</p></div>" +
    '<div class="card" id="beob-stand"><h2 class="h3">Stand ' + datum(bo.stand) + '</h2><dl class="kgrid">' +
    kz("Position jetzt", "<b>" + (bo.position === "teuerung" ? "50 % Welt, 25 % Energie, 25 % Gold" : "100 % Welt-Aktien") + "</b>") +
    kz("Letzte Prüfung", datum(l.datum) + " · Teuerung " + (l.teuerung == null ? "–" : num(l.teuerung, 2) + " %") + " (vor 6 Mt " + (l.vor6 == null ? "–" : num(l.vor6, 2) + " %") + ")") +
    kz("Regel seit Start", pct(bo.index.regel - 100, 2)) + kz("Welt-Aktien seit Start", pct(bo.index.acwi - 100, 2)) + kz("Unterschied", (diff > 0 ? "+" : "") + num(diff, 2) + " Prozentpunkte") +
    "</dl><p class=\"src\">Hypothetisch, Start " + datum(bo.start) + " (Schlusskurs), in CHF. Nur Werte ab Start – keine nachträgliche Historie. Nächste Prüfung am letzten Handelstag des Monats.</p></div>" +
    '<div class="card"><h2 class="h3">Live-Protokoll</h2><div class="tscroll" tabindex="0" role="region" aria-label="Protokoll Teuerungsregel"><table class="tbl2"><thead><tr><th scope="col">Datum</th><th scope="col">Art</th><th scope="col">Teuerung</th><th scope="col">vor 6 Mt</th><th scope="col">erfüllt</th><th scope="col">Position</th><th scope="col">Regel</th><th scope="col">Welt</th></tr></thead><tbody>' +
    bo.log.map(zeile).join("") + '</tbody></table></div><p class="src">Regel und Welt als Index, Start = 100. Teuerung: zuletzt veröffentlichter Monat (FRED, CPIAUCSL).</p></div></div>' + DISCLAIMER, "Teuerungsregel");
}

const ANALYSE36 = '<p><b>Frage (Entscheid vom 15.12.2026):</b> Gibt es Regeln aus Konjunktur, Zinsen oder Trend, die nach Kosten nachweisbar besser sind als Buy-and-hold? Massstab: MSCI ACWI in CHF (bzw. die neun US-Sektoren gleich gewichtet). Trefferquote zweitrangig.</p>' +
  '<ul class="plain"><li><b>115 Regeln</b> getestet und alle gezählt: B 80 (Zinskurve 10J–3M und 10J–2J, Kreditaufschlag Baa, Leitzinsen Fed/EZB/CHF steigend oder sinkend, Arbeitslosigkeit und Sahm-Regel, Industrieproduktion, Teuerung, Finanzierungsbedingungen NFCI, Makro-Punktzahl; jeweils Aktien ↔ Cash oder CHF-gesicherte Anleihen, zyklische ↔ defensive Sektoren, Energie + Gold), C 35 (Trendfilter 6–12 Monate und 150/200 Tage, Sektor- und Regionen-Rotation nach 3–12 Monaten, Dual Momentum, Ausbrüche).</li>' +
  "<li><b>Ohne Blick in die Zukunft:</b> Je Familie wurde die Regel nur mit Daten 2005–2014 gewählt und erst danach 2015 bis November 2026 (143 Monate) geprüft. Wirtschaftsdaten erst ab ihrer Veröffentlichung (Arbeitslosigkeit und Teuerung 1 Monat, Industrieproduktion 2 Monate später).</li>" +
  "<li><b>In CHF und nach Kosten:</b> 0.3 % je Kauf oder Verkauf (Courtage, Umsatzabgabe, Spread), im Stresstest 0.7 %. Bestanden hätte eine Regel nur mit Mehrertrag auch bei Stresskosten, höherer Sharpe-Kennzahl und einem t-Wert von mindestens 1.65.</li>" +
  "<li><b>Ergebnis: 0 von 115 bestanden.</b> Welt-Aktien in CHF: 8.83 % pro Jahr, Sharpe 0.65, grösster Rückgang −21.6 % (Monatsende). Nur 6 von 111 Monatsregeln brachten überhaupt einen Mehrertrag, keine statistisch gesichert.</li>" +
  "<li><b>B:</b> Teuerungsregel +1.38 % pro Jahr (t = 0.88; ohne 2022 −0.74 % pro Jahr) · zyklisch/defensiv nach Leitzins −0.19 % · Aktien/Cash nach Leitzins −1.47 % · Aktien/Anleihen −2.88 %.</li>" +
  "<li><b>C:</b> Trendfilter 8 Monate −4.73 % pro Jahr (dafür grösster Rückgang −16.9 % statt −21.6 %) · 200-Tage-Linie wöchentlich −6.9 bis −9.1 % · Sektor-Rotation −2.19 % · Dual Momentum −3.92 % · Ausbrüche −5.37 %.</li>" +
  "<li><b>Warum:</b> 2005–2014 wirkte fast alles dank 2008. Danach verpassten die Regeln die schnellen Erholungen (2016, 2019, 2020, 2025).</li>" +
  "<li><b>Grenzen:</b> US-ETFs als Stellvertreter (in CHF umgerechnet), Anleihen-Absicherung angenähert, NFCI in heutiger (revidierter) Fassung, OECD-Frühindikator und Einkaufsmanagerindizes nicht frei verfügbar, Einzelaktien nicht getestet (kein freies Universum ohne Überlebens-Verzerrung).</li></ul>" +
  '<p><b>Folge seit 3.5:</b> B und C erhalten keine Wetten und kein Geld; «Diese Woche zu tun» enthält nie B oder C. Es bleibt ein <a href="#/lagebild">Lagebild</a> zur Information und die Teuerungsregel als <a href="#/beobachtung">Beobachtungsposten ohne Geld</a> (live ab 15.12.2026). Die C-Wetten der KW 51 laufen nach alten Regeln bis zum Ausstieg für die Bilanz; die geplanten B-Wetten für Januar 2027 wurden vor dem Einstieg gestrichen.</p>' +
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
  const geld = w.richtung === "meiden" ? "keine Position" : b?.chf > 0 ? chf(b.chf) : '<span class="nodata">kein Budget</span>';
  set(zurueck(zurHref, w.bereich === "B" ? "B · Saisonale Wetten" : "C · Kurze Wetten") +
    '<header class="phead wrap"><p class="eyebrow">' + (w.bereich === "B" ? "B · Saisonale Wette · " : "C · Kurze Wette · ") + esc(periodeText(w)) + '</p><h1>' + esc(w.anzeigeName || w.name) + '</h1><p class="w-top">' + richtungPill(w.richtung) + '<span class="pill ' + st.cls + '">' + st.txt + "</span> <b>" + geld + "</b></p></header>" +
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
    "<div><dt>Betrag (Topf " + w.bereich + ")</dt><dd>" + geld + "</dd></div></dl>" +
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
  set(zurueck("#/", "Woche") + kopf("Bilanz", "Wie gut waren die Wetten?", "Jede Wette wird mit Datum und Einstiegskurs gespeichert und täglich nach Börsenschluss ausgewertet.") +
    '<div class="wrap stack"><p class="notice" role="note"><b>Startet ehrlich bei null.</b> Die Bilanz beginnt am ' + datum(wd.start) + " mit den ersten Wetten. Es gibt keine nachträglich erfundene Vergangenheit; Trefferquoten in den Wetten sind Rückrechnungen, die Bilanz hier zählt nur echte Wetten der App.</p>" +
    '<div class="grid g3">' + kach("alle", "Alle Wetten") + kach("B", "B · Saisonal") + kach("C", "C · Kurz") + "</div>" +
    '<div class="card"><h2 class="h3">Alle Wetten</h2><ul class="plist">' + alle.map((w) => { const s = wetteStatus(w); return '<li><a class="prow" href="#/wette/' + encodeURIComponent(w.id) + '"><span class="pn"><b>' + esc(w.name) + "</b><small>" + w.bereich + " · " + esc(periodeText(w)) + " · " + (w.richtung === "kaufen" ? "Kaufen" : "Meiden") + (w.regelwerk === "3.4" ? "" : " · alte Regeln") + '</small></span><span class="pv"><span class="pill ' + s.cls + '">' + s.txt + "</span><small>" + (w.ergebnis ? pct(w.ergebnis.kursPct) : w.aktuell ? pct(w.aktuell.pct) : "") + "</small></span></a></li>"; }).join("") + "</ul></div>" +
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
      ((i.insider || []).length ? '<ul class="plain small">' + i.insider.slice(0, 6).map((x) => "<li>" + datum(x.d) + " · " + esc(x.wer || "") + " (" + esc(x.rolle || "") + "): " + (x.art === "kauf" ? "Kauf" : "Verkauf") + (x.wert ? " für " + num(x.wert / 1e6, 2) + " Mio. " + esc(curName(cur)) : "") + "</li>").join("") + '</ul><p class="src">Insider-Transaktionen: SEC Form 4 über Yahoo (nur US-Titel).</p>' : '<p class="src">Keine Insider-Daten (Yahoo liefert sie nur für US-Titel; Schweizer Management-Transaktionen fliessen in Bereich C ein).</p>') + "</div>" +
    '<div class="card"><h2 class="h3">Saisonmuster</h2>' + saisonBalken(ch?.saison) + "</div>" +
    (themen.length ? '<div class="card"><h2 class="h3">In Megathemen</h2><ul class="plain">' + themen.map((x) => '<li><a href="#/thema/' + x.t + '">' + esc(ti.themen[x.t] || x.t) + "</a> · " + esc({ leader: "Leader", rising: "Rising Star", loosers: "Kursverlierer", ch: "CH-Aktie" }[x.k] || x.k) + (x.sig ? " · Fazit " + esc(x.sig) : "") + "</li>").join("") + "</ul></div>" : "") +
    (wetten.length ? '<div class="card"><h2 class="h3">Wetten zu diesem Titel</h2><ul class="plain">' + wetten.map((w) => '<li><a href="#/wette/' + encodeURIComponent(w.id) + '">' + w.bereich + " · " + esc(periodeText(w)) + " · " + (w.richtung === "kaufen" ? "Kaufen" : "Meiden") + "</a> (" + wetteStatus(w).txt + ")</li>").join("") + "</ul></div>" : "") +
    "</div>" + DISCLAIMER, name);
  chartUmschalter(document.getElementById("tchart"), ch, ch?.cur || cur);
}

async function viewEtf(sym) {
  const [uni, eu, ch, kurse, det, te] = await Promise.all([data.universum(), data.etfs(), data.chart(sym), data.kurse(), data.etfDetails(), data.themenEtfs()]);
  const tick = sym.replace(/\.SW$/, "");
  // Themen-ETFs (Bereich D) stehen in themen-etfs.json, mit allen SIX-Handelslinien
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
  set(zurueck("#/d/" + id, "D · Megathemen") + kopf("Megathema", esc(th.name), esc((await data.index()).themen.find((x) => x.id === id)?.kurz || "")) +
    '<div class="wrap stack"><div class="card"><dl class="kgrid">' + kz("Attraktivität", ein.attraktivitaet != null ? num(ein.attraktivitaet, 1) + " von 5" : "–") + kz("Bewertung", esc(ein.bewertungsniveau || "–")) + kz("Wachstum", esc(ein.wachstum || "–")) + kz("Analystenpotenzial", esc(ein.analystenpotenzial || "–")) + '</dl><p class="src">' + esc(ein.basis || "") + " Stand " + datum(th.stand) + ".</p>" +
    (vs ? '<p>Vorgeschlagener ETF in Bereich D: <a href="#/etf/' + encodeURIComponent(vs.linie.s) + '">' + esc(vs.etf.name) + "</a> (" + esc(vs.linie.ccy) + "-Linie, TER " + (vs.etf.ter != null ? num(vs.etf.ter, 2) + " %" : "keine Daten") + ')</p>' : '<p class="nodata">Kein ETF, der die Kriterien erfüllt.</p>') + '<p><a href="#/d/' + esc(id) + '">Alle ETFs und Aktien des Themas in Bereich D</a></p></div>' +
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
async function viewD(offen = null) {
  const [idx, te, ta, ku] = await Promise.all([data.index(), data.themenEtfs(), data.themenAktien(), data.kurse()]);
  belohnen("themen");
  const auf = aufteilungLaden();
  const bt = betraege(auf);
  const liste = dThemen(idx, te, ta, ku.werte || {});
  let wahl = themenWahl();
  const nEtf = (x) => x.etfs.reduce((s, e) => s + (e.linien || []).length, 0);
  const nAkt = (x) => (x.aktien.ch || []).length + (x.aktien.uebrige || []).length;
  const karte = (x) => '<li class="card dth" id="dt-' + x.id + '" style="--tc:' + esc(x.t.farbe || "#7C3AED") + '"><div class="dth-top"><span class="tdot" aria-hidden="true"></span><span class="pn"><h2 class="h3">' + esc(x.t.name) + "</h2><small>" + esc(x.t.kurz) + '</small></span><span class="pv" id="dv-' + x.id + '"></span></div>' +
    '<div class="switch-row"><span><b id="dl-' + x.id + '">In den Vorschlag</b><small id="ds-' + x.id + '">' + (x.etf ? "ETF: " + esc(x.etf.etf.name) + " (" + esc(x.etf.linie.ccy) + "-Linie)" : "Kein ETF, der die Kriterien erfüllt – kein Betrag") + '</small></span><button type="button" role="switch" class="switch" data-id="' + x.id + '" aria-labelledby="dl-' + x.id + " dn-" + x.id + '" aria-checked="' + wahl.has(x.id) + '"><i></i><span class="sr-only" id="dn-' + x.id + '">' + esc(x.t.name) + "</span></button></div>" +
    '<details data-id="' + x.id + '"' + (x.id === offen ? " open" : "") + "><summary>Titel anzeigen <small>" + nEtf(x) + " ETF-Linien · " + nAkt(x) + " Aktien</small></summary><div class=\"dth-in\">" + (x.id === offen ? dInhalt(x) : "") + "</div></details></li>";
  set(kopf("D · Megathemen", "Megathemen gezielt beimischen", "Wähle Themen: Topf D wird gleichmässig auf sie verteilt.") +
    '<div class="wrap stack"><div class="card" id="dsum" aria-live="polite"></div>' +
    '<div class="row"><button type="button" class="btn ghost small" id="d-alle">Alle wählen</button><button type="button" class="btn ghost small" id="d-keine">Keine wählen</button></div>' +
    '<ul class="dlist">' + liste.map(karte).join("") + "</ul>" +
    '<details class="mehr-txt"><summary>Mehr erfahren: Reihenfolge und Quellen</summary><p class="src">' + liste.length + ' Themen mit passenden ETFs (nach Handelswährung an der SIX) und Aktien. Reihenfolge nach Attraktivität 1–5 (Mittel aus Wachstum, Analystenpotenzial, Bewertung und Momentum der Titel je Thema; Modellzahl, wöchentlich neu). ETFs: ' + esc(te.quelle || "") + (te.stand ? ", Stand " + datum(te.stand) : "") + ". " + esc(te.kriterium || "") + " Aktien: " + esc(ta.quelle || "") + (ta.stand ? ", Stand " + datum(ta.stand) : "") + ".</p></details>" +
    risiko(RISIKO_D, "konzentriert, Verluste von 50 % und mehr möglich") + "</div>" + DISCLAIMER, "D · Megathemen");
  const $ = (id) => document.getElementById(id);
  function zeichnen() {
    const db = dBetraege(liste, wahl, bt.d, auf.tranche);
    liste.forEach((x) => {
      const b = db.proThema[x.id];
      $("dv-" + x.id).innerHTML = wahl.has(x.id) ? (b?.chf > 0 ? "<b>" + chf(b.chf) + "</b><small>Vorschlag</small>" : "<b>CHF 0</b><small>" + (b?.grund === "kein-etf" ? "kein ETF" : "zu wenig Betrag") + "</small>") : "<small>nicht gewählt</small>";
      main().querySelector('.switch[data-id="' + x.id + '"]').setAttribute("aria-checked", wahl.has(x.id));
    });
    const gew = liste.filter((x) => wahl.has(x.id));
    const ohne = gew.filter((x) => !x.etf);
    const mitBetrag = gew.filter((x) => db.proThema[x.id]?.chf > 0);
    $("dsum").innerHTML = '<h2 class="h3">Vorschlag für Topf D</h2><p>Topf D: <b>' + chf(bt.d) + "</b> (" + auf.d + ' % deines Vermögens) · Mindesttranche ' + chf(auf.tranche) + ' · <a href="#/aufteilung">ändern</a></p>' +
      (!gew.length ? '<p class="notice">Noch keine Themen gewählt. Schalte unten bei den Themen «In den Vorschlag» ein.</p>' :
        (mitBetrag.length ? '<ul class="plist">' + mitBetrag.map((x) => '<li><a class="prow" href="#/etf/' + encodeURIComponent(x.etf.linie.s) + '"><span class="pn"><b>' + esc(x.t.name) + "</b><small>" + esc(x.etf.etf.name) + " · " + esc(x.etf.linie.ticker) + " (" + esc(x.etf.linie.ccy) + ')</small></span><span class="pv"><b>' + chf(db.proThema[x.id].chf) + "</b><small>" + num((db.proThema[x.id].chf / Math.max(1, bt.d)) * 100, 0) + " % von D</small></span></a></li>").join("") + "</ul>" : "") +
        (db.n < db.nMitEtf ? '<p class="notice warn">Mit ' + chf(bt.d) + " und einer Mindesttranche von " + chf(auf.tranche) + " reicht es für " + db.n + " von " + db.nMitEtf + " gewählten Themen mit ETF. Einen Betrag erhalten die attraktivsten gewählten Themen; die übrigen bleiben ohne Betrag. Mehr Themen: Anteil D erhöhen oder Mindesttranche senken.</p>" : "") +
        (ohne.length ? '<p class="notice">Ohne ETF, der die Kriterien erfüllt (daher kein Betrag): ' + ohne.map((x) => esc(x.t.name)).join(", ") + ". Die Aktienlisten bleiben zur Information.</p>" : "")) +
      '<details class="mehr-txt"><summary>Mehr erfahren: Wie wird verteilt?</summary><p class="src">Gleichmässige Verteilung auf die gewählten Themen; je Thema ein ETF (bevorzugt die CHF-Linie an der SIX, Fondsgrösse mindestens 200 Mio. CHF). Modellrechnung, keine Empfehlung. Die Auswahl wird nur auf diesem Gerät gespeichert.</p></details>';
  }
  const speichern = () => { store.set("themenWahl", [...wahl]); belohnen("aufteilung"); };
  main().querySelectorAll(".switch[data-id]").forEach((b) => b.addEventListener("click", () => { const id = b.dataset.id; if (wahl.has(id)) wahl.delete(id); else wahl.add(id); speichern(); zeichnen(); }));
  $("d-alle").addEventListener("click", () => { wahl = new Set(liste.map((x) => x.id)); speichern(); zeichnen(); toast("Alle Themen gewählt"); });
  $("d-keine").addEventListener("click", () => { wahl = new Set(); speichern(); zeichnen(); toast("Keine Themen gewählt"); });
  main().querySelectorAll("details[data-id]").forEach((d) => d.addEventListener("toggle", () => { const inn = d.querySelector(".dth-in"); if (d.open && !inn.innerHTML) { inn.innerHTML = dInhalt(liste.find((x) => x.id === d.dataset.id)); } }));
  zeichnen();
  reveal(main());
  if (offen && $("dt-" + offen)) setTimeout(() => $("dt-" + offen).scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" }), 0);
}

// ---------------------------------------------------------------- Mehr, Methodik, Rechtliches
async function viewMehr() {
  const [wd, uni, ku, lb] = await Promise.all([data.wetten(), data.universum(), data.kurse(), data.lagebild()]);
  const zeile = (href, t, sub, ic) => '<li><a class="prow" href="' + href + '"><span class="ico sm">' + icon(ic) + '</span><span class="pn"><b>' + t + "</b><small>" + sub + "</small></span>" + icon("chevron", "go") + "</a></li>";
  const pr = profilLaden();
  const kz = (n, v) => "<div><dt>" + n + "</dt><dd>" + v + "</dd></div>";
  set(kopf("Mehr", "Einstellungen und Infos", "") + '<div class="wrap stack"><ul class="card plist menu">' +
    zeile("#/profil", "Profil", pr ? "Typ «" + esc(pr.abgeleitet.persona.name) + "», Risiko " + pr.abgeleitet.risiko + "/100" : "Noch nicht bestimmt", "ziel") +
    zeile("#/aufteilung", "Aufteilung A · B · C · D", "Vermögen, Regler, Mindesttranche", "regler") +
    zeile("#/lagebild", "Lagebild B · C", "Konjunktur, Zinsen und Trend – nur Information", "info") +
    zeile("#/beobachtung", "Beobachtungsposten", "Teuerungsregel ohne Geld, nicht gesichert", "kalender") +
    zeile("#/bilanz", "Bilanz der Wetten", "Track Record seit " + datum(wd.start), "pokal") +
    zeile("#/sicherung", "Sicherungscode", "Einstellungen auf ein anderes Gerät mitnehmen", "schloss") +
    zeile("#/methodik", "Methodik", "Wie getestet und gerechnet wird", "info") +
    zeile("#/datenschutz", "Datenschutz", "Was wo gespeichert wird", "schild") +
    '</ul><div class="card"><div class="switch-row"><span><b id="sp-l">Spielerische Elemente</b><small>Stufen, Erfahrungspunkte und Abzeichen</small></span><button type="button" role="switch" class="switch" id="sp" aria-labelledby="sp-l" aria-checked="' + spiel.aktiv() + '"><i></i></button></div></div>' +
    '<div class="card" id="version"><h2 class="h3">Version und Datenstand</h2><dl class="kgrid">' +
    kz("App-Version", "<b>" + esc(CONFIG.version) + "</b>") +
    kz("Kurse", datum(ku.stand) + kursAlt(ku.stand)) +
    kz("Wetten ausgewertet", datum(wd.stand)) +
    kz("Lagebild", lb ? datum(lb.lauf) : '<span class="nodata">keine Daten</span>') +
    kz("Universum und Analysen", datum(uni.stand)) +
    '</dl><p class="src">Private Nutzung. Kurse täglich Montag bis Freitag nach US-Börsenschluss, Lagebild täglich, Analysen montags.</p></div></div>' + DISCLAIMER, "Mehr");
  document.getElementById("sp").addEventListener("click", (e) => { const an = e.currentTarget.getAttribute("aria-checked") !== "true"; spiel.setAktiv(an); e.currentTarget.setAttribute("aria-checked", an); toast(an ? "Spielerische Elemente an" : "Spielerische Elemente aus"); });
}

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
  const [uni, st, wd, ku] = await Promise.all([data.universum(), data.strategie(), data.wetten(), data.kurse()]);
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
    "<li><b>B und C</b> haben seit 3.5 keine Wetten: Von 115 getesteten Regeln zu Konjunktur, Zinsen und Trend schlug keine nach Kosten Buy-and-hold (Test 2015–11.2026, in CHF). Es bleibt ein <a href=\"#/lagebild\">Lagebild</a> ohne Geld.</li>" +
    "<li><b>Trefferquoten</b> sind Rückrechnungen über die Vergangenheit – ein Hinweis, keine Garantie.</li>" +
    "<li><b>Die Bilanz</b> zählt nur echte, abgeschlossene Wetten seit " + datum(wd.start) + " (heute " + nAbg + " abgeschlossen).</li>" +
    "<li><b>Veraltete Kurse</b> (älter als 2 Handelstage) sind mit «Kurs vom …» markiert" + (nAlt ? " – aktuell " + (nAlt === 1 ? "1 Kurs" : nAlt + " Kurse") : " – aktuell keiner") + ".</li></ul></div>" +
    abschnitt("B und C seit 3.5: Rückrechnung von 115 Regeln", ANALYSE36, teil === "analyse36").replace('<details class="card mth"', '<details class="card mth" id="m-analyse36"') +
    abschnitt("Alte Wetten (bis 3.4): Regeln",
      "<p><b>Qualitätsfilter (seit 3.4, Entscheid vom 15.12.2026).</b> Jede neue Wette in B und C muss alle Punkte erfüllen: nur «Kaufen»; Trefferquote in der Rückrechnung mindestens 60 %; genug Fälle (B: mindestens 20 Jahre, C: mindestens 30 Fälle); Chance-Risiko mindestens 2 : 1 (Abstand zum Ziel mindestens doppelt so gross wie zum Stopp); Erwartungswert nach groben Kosten von 0.5 % je Wette (Courtage, Spread, Währungstausch, hin und zurück) über null. Höchstens 5 Wetten je Monat bzw. Woche – es werden keine Plätze mit schwächeren Wetten aufgefüllt, notfalls gibt es keine.</p>" +
      "<p><b>Ziel und Stopp</b> folgen einer festen Regel, die vorher feststeht: Stopp = 1.5 × die übliche Schwankung über die Haltedauer (Standardabweichung der Tagesrenditen der letzten 250 Handelstage × Wurzel der Haltedauer; B: 3–15 %, C: 2.5–12 %), Ziel = 2 × Stopp. So kann niemand die Trefferquote mit kleinen Zielen schönen.</p>" +
      "<p><b>B · Saisonal (bis 5 pro Monat).</b> Vorfilter wie bisher: Titel und ETFs mit mindestens 10 Jahren Monatskursen, mindestens 70 % der Jahre im Zielmonat im Plus, Mittel ≥ 1 %, Median ≥ 0.5 % und besser als der Durchschnittsmonat. Dann die Rückrechnung mit Tageskursen über die ganze Historie: jedes Jahr Einstieg am letzten Handelstag des Vormonats, Ziel und Stopp nach der Regel oben, Ausstieg am letzten Handelstag des Monats. Rangfolge nach der unteren Grenze der Trefferquote (Wilson, 90 %); Streuung: Rotations-ETF, Schwellenland, Schweiz, Länder- und Branchengrenzen.</p>" +
      "<p><b>C · Kurz (bis 5 pro Woche).</b> Auslöser: Insider-Käufe (USA ab USD 250’000 in 14 Tagen, direkt bei der SEC geprüft; Schweiz: Management-Käufe ab CHF 100’000 bei der SIX, ohne Vergütungsfälle), Analysten-Hochstufungen der letzten 7 Tage, stark überverkaufte Titel (RSI 14 unter 30, mindestens 15 % unter dem 52-Wochen-Hoch, Analysten positiv) und Quartalszahlen. Eine Wette entsteht nur, wenn ihr Signal die Rückrechnung besteht: alle Fälle dieses Signals im Universum der letzten 12 Monate, Einstieg zum Schlusskurs am Signaltag, gleiche Haltedauer in Handelstagen wie die Wette, Ziel und Stopp nach der Regel oben. Quartalszahlen haben zu wenige Fälle und begründen allein keine Wette mehr.</p>" +
      "<p><b>Erfolg</b> wie bisher: Ziel vor Stopp (Schlusskurse) oder Schlusskurs am Ausstieg über dem Einstieg. Der Erwartungswert ist die mittlere Rendite der zurückgerechneten Fälle minus Kosten.</p>" +
      "<p><b>Alte Wetten:</b> Wetten bis Version 3.3 (darunter «Meiden», Chance-Risiko 1.5 : 1) laufen unverändert weiter und bleiben in der Bilanz, beschriftet mit «alte Regeln». «Meiden» hiess: nicht kaufen bzw. nicht halten – keine Leerverkäufe.</p>", true) +
    abschnitt("Trefferquoten und Rückrechnung",
      "<p><b>Seit 3.4</b> ist die Trefferquote der Anteil erfolgreicher Fälle mit genau der Logik der Wette (Ziel, Stopp, Haltedauer) und steht immer mit der Zahl der Fälle (n). <b>B:</b> ein Fall je Jahr (Tageskurse, bis über 30 Jahre). <b>C:</b> alle Fälle des Signals in den letzten 12 Monaten über alle Titel des Universums. Alte Wetten zeigen noch die frühere Quote (Jahre mit Kursplus bzw. Kurs nach 10 Handelstagen höher).</p>" +
      '<p><b>Grenzen der Rückrechnung:</b></p><ul class="plain"><li>Das Universum besteht aus heutigen Indexmitgliedern; Firmen, die verschwunden sind, fehlen (Überlebens-Verzerrung, Quoten eher zu gut).</li><li>Kosten nur grob mit 0.5 % je Wette eingerechnet; Steuern und Währungsschwankungen nicht.</li><li>Bei C stammen alle Fälle aus den letzten 12 Monaten, also aus einer einzigen Marktphase.</li><li>Viele Titel werden geprüft; einige bestehen den Filter auch zufällig. Die Bilanz zeigt, ob es trägt.</li><li>Signale überlappen zeitlich; die Fälle sind nicht unabhängig.</li><li>20 bis 30 Jahre sind nur 20 bis 30 Beobachtungen – ein Monatsmuster kann Zufall sein.</li><li>Die Vergangenheit sagt die Zukunft nicht voraus.</li></ul>') +
    abschnitt("Bilanz (Track Record)",
      '<ul class="plain"><li><b>Kaufen:</b> ' + esc(wd.regeln?.kaufen || "") + "</li><li><b>Meiden (nur alte Regeln bis 3.3):</b> " + esc(wd.regeln?.meiden || "") + "</li><li>" + esc(wd.regeln?.kurse || "") + "</li></ul>" +
      "<p>Die Bilanz beginnt bei null und wächst nur mit abgeschlossenen Wetten. Einstieg, Ziel und Stopp werden bei der Veröffentlichung festgelegt und danach nicht mehr verändert." + (bil.alle?.abgeschlossen ? " Bisher: " + bil.alle.abgeschlossen + " abgeschlossene Wetten." : " Noch keine Wette abgeschlossen.") + "</p>") +
    abschnitt("Quellen und Ersatzquellen",
      '<ul class="plain">' +
      "<li><b>Kurse:</b> Yahoo Finance (inoffiziell, verzögert). Fällt Yahoo aus oder liefert alte Werte, springt CNBC als Ersatzquelle ein (Zeitlimit, drei Versuche, Plausibilitätsprüfung)" + (nErsatz ? "; heute " + nErsatz + " Kurse aus der Ersatzquelle" : "") + ". Sonst bleibt der letzte Kurs mit «Kurs vom …».</li>" +
      "<li><b>Analysten:</b> Finviz für US-Titel (Haus, Datum, Einstufung von/zu, Kursziel), sonst Yahoo Finance (teils Wochen verzögert). Schlagzeilen über Google News nur noch als Ersatz – dann steht «nur Schlagzeile, Ersatzquelle» in der Begründung. Konsens und mittleres Kursziel aus Yahoo.</li>" +
      "<li><b>Insider USA:</b> direkt bei der US-Börsenaufsicht (SEC EDGAR, Formular 4) mit Person, Funktion und Link zur Meldung.</li>" +
      "<li><b>Management-Käufe Schweiz:</b> SIX Exchange Regulation; Funktion laut Meldung (exekutiv / nicht exekutiv), sonst «Funktion unbekannt». Namen werden in der Schweiz nicht veröffentlicht.</li>" +
      "<li><b>Termine:</b> Quartalszahlen und Dividenden aus Yahoo, fehlende Firmentermine von Hand mit Quelle ergänzt; Notenbanken aus den offiziellen Kalendern; Börsenfeiertage inklusive Ostern, Auffahrt und Pfingsten berechnet.</li>" +
      "<li><b>Stimmung auf X:</b> wöchentlich ein kleiner Auszug öffentlicher Posts zu den C-Wetten, eingestuft als positiv, negativ oder neutral. Nicht repräsentativ und nicht in Signal, Ziel oder Trefferquote eingerechnet.</li>" +
      "<li><b>Universum:</b> " + num(ab.titel, 0) + " Aktien und " + ab.etfs + ' ETFs.</li></ul><ul class="plain">' + reg + '</ul><p class="src">Schwellenländer: ' + em + ". " + esc(uni.quellen.ACWI) + ". " + esc(uni.quellen.SPI) + ". ETFs: " + esc(uni.quellen.ETF) + ". " + ab.fehlend + " Titel ohne Kurs bei Yahoo sind nicht enthalten.</p>") +
    abschnitt("A und D: Modellportfolio und Megathemen",
      "<p><b>A · Strategisch:</b> Profil aus dem Karten-Quiz → Aktienquote 15–95 %, Gold, Liquidität, Rest Obligationen CHF. Regionen neutral nach MSCI-ACWI-Gewichten mit begrenztem Tilt aus den 10-Jahres-Erwartungen grosser Häuser; Schweiz 20 % der Aktien. Einzeltitel-Favoriten: " + esc(st.regeln.filter) + "; Score aus Qualität, Wachstum, Bewertung, Bilanz und Analysten.</p>" +
      "<p><b>D · Megathemen:</b> 18 Themen mit je fünf Gruppen (ETF CHF, ETF USD, ETF übrige, Aktien CH, Aktien übrige). Vorschlag: Topf D gleichmässig auf die gewählten Themen, je ein ETF (passend vor teilweise, CHF-Linie bevorzugt, mindestens 200 Mio. CHF Fondsgrösse, nur Linien mit Kurs).</p>") +
    abschnitt("Aktualisierung und Prüfungen",
      '<ul class="plain"><li>Kurse und Auswertung der Wetten: täglich Montag bis Freitag nach US-Börsenschluss. Sind die Kurse älter als 2 Handelstage oder fehlen sie für laufende Wetten, schlägt die automatische Prüfung fehl und meldet es (GitHub-Issue).</li><li>Universum, Kennzahlen, Analysten, Favoriten A, Aktien je Megathema und 5 neue kurze Wetten: montags.</li><li>5 neue saisonale Wetten: monatlich; Themen-ETFs: quartalsweise.</li><li>Bei jeder Änderung laufen Rechentests und Browsertests (Handy, Tablet, Desktop, Barrierefreiheit mit axe).</li></ul>') +
    abschnitt("Was die App nicht kann",
      '<ul class="plain"><li>Sie kennt dein Depot nicht und prüft nicht, ob ein Titel bei deiner Bank handelbar ist.</li><li>Kostenlose Quellen können ausfallen, verzögert sein oder ihr Format ändern; die App zeigt dann alte Werte markiert an, statt zu schätzen.</li><li>Die SPI-Liste ist eine Näherung (alle an der SIX primärkotierten Aktien).</li><li>Analysten-Änderungen ausserhalb der USA kommen teils mit Wochen Verzögerung.</li><li>Information, keine Anlageberatung.</li></ul>') +
    "</div>" + DISCLAIMER, "Methodik");
  if (teil === "analyse36") document.getElementById("m-analyse36")?.scrollIntoView({ block: "start" });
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
  wd.wetten.filter((w) => w.status !== "abgeschlossen").forEach((w) => out.push({ typ: "Wette " + w.bereich, href: "#/wette/" + encodeURIComponent(w.id), n: w.name, sub: (w.richtung === "kaufen" ? "Kaufen" : "Meiden") + " · " + periodeText(w), h: norm(w.name + " " + w.symbol), r: 0 }));
  idx.themen.forEach((t) => out.push({ typ: "Megathema", href: "#/d/" + t.id, n: t.name, sub: t.kurz, h: norm(t.name + " " + t.kurz), r: 1 }));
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
  [/^#?\/?$/, viewStart, "start"],
  [/^#\/aufteilung$/, viewAufteilung, "mehr"],
  [/^#\/a\/themen$/, () => umleiten("#/d"), null],
  [/^#\/a(?:\/(portfolio|sparplan|favoriten))?$/, (s) => viewA(s || "portfolio"), "a"],
  [/^#\/b(?:\/(\d{4}-\d{2}))?$/, (p) => viewB(p), "b"],
  [/^#\/lagebild$/, viewLagebild, "mehr"],
  [/^#\/beobachtung$/, viewBeobachtung, "b"],
  [/^#\/c(?:\/(\d{4}-W\d{2}))?$/, (p) => viewC(p), "c"],
  [/^#\/d(?:\/([\w-]+))?$/, (id) => viewD(id), "d"],
  [/^#\/wette\/(.+)$/, viewWette, null],
  [/^#\/bilanz$/, viewBilanz, "mehr"],
  [/^#\/titel\/([\w-]+)\/([^/]+)$/, (_t, s) => umleiten("#/titel/" + encodeURIComponent(s)), null],
  [/^#\/titel\/([^/]+)$/, viewTitel, null],
  [/^#\/etf\/([^/]+)$/, viewEtf, null],
  [/^#\/thema\/([\w-]+)(?:\/\w+)?$/, viewThema, "d"],
  [/^#\/profil\/?$/, viewProfil, "mehr"],
  [/^#\/profil\/quiz$/, viewQuiz, "mehr"],
  [/^#\/mehr$/, viewMehr, "mehr"],
  [/^#\/methodik(?:\/(analyse36))?$/, (t) => viewMethodik(t), "mehr"],
  [/^#\/datenschutz$/, viewDatenschutz, "mehr"],
  [/^#\/impressum$/, () => umleiten("#/mehr"), null],
  [/^#\/sicherung$/, viewSicherung, "mehr"],
  // alte Adressen (bis 2.0) sinnvoll weiterleiten
  [/^#\/(genius|anlage)(\/ergebnis)?\/?$/, () => umleiten("#/a"), null],
  [/^#\/(?:anlage|portfolio)\/aktie\/[\w-]+\/(.+)$/, (s) => umleiten("#/titel/" + encodeURIComponent(s)), null],
  [/^#\/(?:anlage|portfolio)\/etf\/([\w.-]+)$/, (t) => umleiten("#/etf/" + encodeURIComponent(t + ".SW")), null],
  [/^#\/portfolio\/extra\/(.+)$/, (s) => umleiten("#/titel/" + encodeURIComponent(s)), null],
  [/^#\/portfolio(\/vergleich)?\/?$/, () => umleiten("#/aufteilung"), null],
  [/^#\/themen\/?$/, () => umleiten("#/d"), null],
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

