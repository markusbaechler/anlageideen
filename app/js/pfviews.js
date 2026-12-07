// «Mein Portfolio»: Erfassen (freie Titelwahl) und Vergleich mit dem Musterportfolio.
// Rechenlogik: pfmodell.js (Auflösung, Suche), muster.js (Muster), vergleich.js (Bewertung). Hier nur Darstellung und Bedienung.
import { data, store } from "./data.js";
import { esc, num, chf, fpct, cls, datum, icon, reveal, countUp, gauge, ring, toast, konfetti, reduced } from "./ui.js";
import { spielAn } from "./progress.js";
import { profilLaden } from "./profilstore.js";
import { sichtLaden } from "./sicht.js";
import { wahlLaden } from "./themenmix.js";
import { musterBerechnen, musterOptionen } from "./muster.js";
import { REG_NAME } from "./genius.js";
import { vergleichen, DIMENSIONEN, SCHWELLEN, stufe } from "./vergleich.js";
import { kontextBauen, aufloesen, suchEintraege, suchen, eingabeFinden, liveVon } from "./pfmodell.js";
import { pfLaden, pfSpeichern, pfLoeschen, pfSumme, pfGewichtPct, pfBetragChf, pfModusWechseln, neueId, FREI_ARTEN, normEingabe, istIsin, istTicker, parseZahl } from "./pfstore.js";
import { zusammensetzung, landDe } from "./portfolio.js";

const REPO = "markusbaechler/anlageideen";
const SVG = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  weg: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  suche: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  stern: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
};
const ico = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n]}</svg>`;
const TYP = { aktie: "Aktie", etf: "ETF", extra: "Wunschliste", frei: "Frei", konto: "Konto" };

export function pfViews(h) {
  const { main, set, DISCLAIMER, RISIKO = "", segNav, umleiten, bindKurs, chipsHtml } = h;

  async function laden() {
    const [haus, uni, idx, kurse, etfDet, extra, titel, thE] = await Promise.all([data.haus(), data.etfs(), data.index(), data.kurse(), data.etfDetails(), data.extra(), data.titelListe(), data.themenEtfs()]);
    const ctx = kontextBauen({ titel, etfs: uni.etfs, det: etfDet.etfs || {}, extra, kurse, themenEtf: thE.themen });
    return { haus, uni, idx, kurse, extra, titel, ctx, thE, themenIds: idx.themen.map((t) => t.id) };
  }
  const tabsHtml = (aktiv) => `<div class="tabs" role="tablist" aria-label="Mein Portfolio">
    <a class="tab" role="tab" href="#/portfolio" aria-selected="${aktiv === "erfassen"}" data-pftab="erfassen">1 · Erfassen</a>
    <a class="tab" role="tab" href="#/portfolio/vergleich" aria-selected="${aktiv === "vergleich"}" data-pftab="vergleich">2 · Vergleich zum Muster</a></div>`;

  // ---------------------------------------------------------------- Erfassen
  async function viewPortfolio() {
    const L = await laden();
    const { ctx, kurse } = L;
    let pf = pfLaden();
    const S = { q: "", filter: "alle", freiOffen: false, fokus: null };
    const eintraege = suchEintraege(ctx);
    const einheit = () => (pf.modus === "chf" ? "CHF" : "%");
    const wertText = (v) => (pf.modus === "chf" ? num(Math.round(v), 0) : String(Math.round(v * 100) / 100).replace(".", ","));
    const speichern = () => { pf = pfSpeichern(pf); };
    const aufg = () => pf.positionen.map((p) => aufloesen(ctx, p));

    const rowHtml = (r) => {
      const p = r.p, live = r.kind === "etf" || r.kind === "aktie" || r.kind === "extra" ? liveVon(ctx, { typ: r.kind === "etf" ? "etf" : "aktie", ref: p.ref }) : null;
      const gew = pfGewichtPct(pf, p);
      const typTxt = r.kind === "konto" ? "Konto" : r.kind === "frei" ? FREI_ARTEN[p.art || "aktie"] : r.kind === "extra" ? (r.x.art === "etf" ? "ETF" : "Aktie") + " (Wunschliste)" : TYP[r.kind];
      const name = r.href ? `<a class="pf-name" href="${r.href}" data-detail>${esc(r.name)}</a>` : `<span class="pf-name">${esc(r.name)}</span>`;
      const betrag = pf.modus === "pct" && pf.betrag > 0 ? `≈ ${chf((pf.betrag * gew) / 100)}` : pf.modus === "chf" ? `${num(gew, 1)} %` : "";
      return `<li class="pf-row${r.daten ? "" : " folgt"}${S.fokus === p.id ? " neu" : ""}" data-id="${p.id}">
        <div class="pf-main"><span class="pf-typ k-${r.kind}" aria-hidden="true">${r.kind === "konto" ? "CHF" : r.kind === "etf" ? "ETF" : r.kind === "frei" ? "?" : "A"}</span>
          <div class="pf-t">${name}<div class="pf-sub">${esc(r.sub)}</div>
            <div class="pf-meta"><span class="pill ${r.daten ? "info" : "warn"}">${esc(typTxt)}</span>${r.daten ? "" : `<span class="pill warn">Daten folgen mit nächstem Update</span>`}${live?.p ? `<span class="pill">Kurs ${num(live.p, 2)} ${esc(live.cur || "")}</span>${live.r1j != null ? `<span class="pill ${cls(live.r1j) === "up" ? "pos" : cls(live.r1j) === "down" ? "neg" : ""}">${fpct(live.r1j, 1)} 1 J</span>` : ""}` : ""}</div>
          </div></div>
        <div class="pf-edit"><label class="pf-in"><span class="sr-only">Gewicht von ${esc(r.name)} in ${einheit()}</span><input type="text" inputmode="decimal" autocomplete="off" data-w="${p.id}" value="${wertText(p.wert)}" aria-label="Gewicht von ${esc(r.name)} in ${einheit()}"><span class="u" aria-hidden="true">${einheit()}</span></label>
          <span class="pf-eq" data-eq="${p.id}">${betrag}</span>
          <button type="button" class="icon-btn" data-del="${p.id}" aria-label="${esc(r.name)} entfernen">${ico("weg")}</button></div>
      </li>`;
    };
    const summeHtml = () => {
      const sum = pfSumme(pf), n = pf.positionen.length;
      if (!n) return `<p class="nodata" style="margin:0">Noch keine Positionen. Suche oben einen Titel oder ETF und tippe auf «Hinzufügen».</p>`;
      const pct = pf.modus === "pct";
      const ok = pct && Math.abs(sum - 100) < 0.05;
      const rest = 100 - sum;
      const txt = pct ? (ok ? `Summe 100 %: passt genau.` : rest > 0 ? `Summe ${num(sum, 1)} %: noch ${num(rest, 1)} % offen. Für den Vergleich wird auf 100 % hochgerechnet.` : `Summe ${num(sum, 1)} %: ${num(-rest, 1)} % zu viel. Für den Vergleich wird auf 100 % heruntergerechnet.`) : `Gesamtbetrag ${chf(sum)}. Die Gewichte ergeben sich aus den Beträgen.`;
      return `<div class="pf-sum">${pct ? gauge(Math.min(100, sum), 100, { size: 64, label: "Summe der Gewichte", center: num(sum, 0) + " %", color: ok ? "var(--mint)" : "var(--p)" }) : `<span class="pf-big">${chf(sum)}</span>`}
        <div><b>${n} ${n === 1 ? "Position" : "Positionen"}</b><span>${esc(txt)}</span></div></div>`;
    };
    const wunschHtml = () => {
      const offen = aufg().filter((r) => r.kind === "frei");
      if (!offen.length) return "";
      const zeilen = offen.map((r) => `${normEingabe(r.p.eingabe)};${r.p.art || "aktie"}`);
      const body = `Bitte in die Kursaktualisierung aufnehmen (Eingabe;Art):\n\nWUNSCH\n${zeilen.join("\n")}\n`;
      const url = `https://github.com/${REPO}/issues/new?title=${encodeURIComponent("Wunschliste: " + offen.map((r) => normEingabe(r.p.eingabe)).join(", ").slice(0, 80))}&body=${encodeURIComponent(body)}`;
      return `<section class="card white wunsch" aria-labelledby="h-wunsch">
        <h3 id="h-wunsch">Wunschliste: Daten folgen mit nächstem Update</h3>
        <p style="font-size:14px">Die App ist statisch und kann Kurse nicht live von Börsendaten-Anbietern abrufen (diese erlauben keinen Zugriff aus dem Browser). Diese ${offen.length === 1 ? "Eingabe wird" : offen.length + " Eingaben werden"} in den Vergleich aufgenommen, so weit es ohne Daten geht (Anlageklasse laut deiner Angabe, Gewicht, Anzahl). Länder, Branchen und Währung folgen, sobald der Titel in die tägliche Kursaktualisierung (<code>updater/kurse.py</code>) aufgenommen ist.</p>
        <div class="kv" style="margin-bottom:12px">${offen.map((r) => `<span class="pill warn">${esc(normEingabe(r.p.eingabe))} · ${esc(FREI_ARTEN[r.p.art || "aktie"])}</span>`).join("")}</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" class="btn ghost small" id="wunsch-kopieren">Wunschliste kopieren</button>
          <a class="btn small" href="${url}" target="_blank" rel="noopener noreferrer">Als GitHub-Wunsch einreichen (öffentlich)</a></div>
        <p class="src">Hinweis: Ein GitHub-Wunsch ist ein öffentliches Issue – die eingegebenen Ticker/ISIN und dein GitHub-Konto sind dort für alle sichtbar. Wer das nicht möchte, kopiert die Liste und schickt sie direkt. Eintrag in <code>config/wunschliste.json</code> (oder Issue mit Titel «Wunschliste: …»): <code>python3 updater/wunsch.py</code> löst Ticker und ISIN bei Yahoo Finance auf und nimmt den Titel mit Kurs, Land, Sektor und Währung auf. Danach erscheint er hier automatisch mit Daten.</p>
        <textarea class="sr-only" id="wunsch-text" tabindex="-1" aria-hidden="true">${esc(body)}</textarea></section>`;
    };
    const resHtml = () => {
      const q = S.q.trim();
      if (q.length < 1) return "";
      const hits = suchen(eintraege, q, S.filter, 8);
      const schon = (e) => pf.positionen.some((p) => (p.typ === e.typ || (p.typ === "extra" && e.typ === "extra")) && p.ref === e.ref);
      const li = hits.map((e) => `<li class="res"><div class="res-t"><b>${esc(e.name)}</b><span>${esc(e.sub)}</span></div><span class="pill ${e.typ === "etf" ? "info" : "pos"}">${e.typ === "etf" ? "ETF" : e.typ === "extra" ? "Wunschliste" : "Aktie"}</span>
        <button type="button" class="btn small" data-add="${e.typ}|${esc(e.ref)}|${esc(e.thema || "")}" ${schon(e) ? "disabled" : ""} aria-label="${esc(e.name)} ${schon(e) ? "ist bereits im Portfolio" : "hinzufügen"}">${schon(e) ? "Schon drin" : ico("plus") + " Hinzufügen"}</button></li>`).join("");
      const eing = normEingabe(q);
      const gueltig = istIsin(eing) || istTicker(eing);
      const exakt = hits.some((e) => e.ids.some((i) => normEingabe(i) === eing));
      const frei = !exakt && q.length >= 2 && (!hits.length || istIsin(eing)) ? `<li class="res frei"><div class="res-t"><b>«${esc(q)}» ist nicht in der App?</b><span>${gueltig ? "Ticker oder ISIN frei hinzufügen. Daten folgen mit dem nächsten Update." : "Für die freie Eingabe bitte einen Ticker (z. B. ORCL, SAP.DE) oder eine ISIN eingeben."}</span></div>
        ${gueltig ? (S.freiOffen ? `<div class="frei-form"><label class="field">Art<select id="frei-art">${Object.entries(FREI_ARTEN).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></label><label class="field">Name (optional)<input type="text" id="frei-name" maxlength="60" placeholder="z. B. Oracle"></label><button type="button" class="btn small" id="frei-add">${ico("plus")} Frei hinzufügen</button></div>` : `<button type="button" class="btn ghost small" id="frei-offen">Frei hinzufügen</button>`) : ""}</li>` : "";
      return `<ul class="pf-res" aria-label="Suchergebnisse">${li}${frei}${!li && !frei ? `<li class="res"><span class="nodata">Keine Treffer.</span></li>` : ""}</ul>`;
    };

    const aktualisiereListe = (anim) => {
      const L2 = aufg();
      const box = main.querySelector("#pf-list");
      box.innerHTML = L2.length ? L2.map(rowHtml).join("") : "";
      main.querySelector("#pf-sum").innerHTML = summeHtml();
      main.querySelector("#pf-wunsch").innerHTML = wunschHtml();
      bindWunsch();
      const cta = main.querySelector("#pf-cta"); if (cta) cta.hidden = !L2.length;
      main.querySelectorAll("#pf-actions [data-act]").forEach((b) => { const a = b.dataset.act; b.hidden = !L2.length && a !== "konto"; if (a === "skalieren") b.hidden = pf.modus !== "pct" || !L2.length || Math.abs(pfSumme(pf) - 100) < 0.05; if (a === "rest") b.hidden = pf.modus !== "pct" || pfSumme(pf) >= 99.95 || !L2.length; if (a === "konto") b.hidden = L2.some((r) => r.kind === "konto"); });
      if (anim) reveal(main);
      main.querySelectorAll(".pf-row").forEach((r) => r.classList.add("in"));
      S.fokus = null;
    };
    const aktualisiereRes = () => { main.querySelector("#pf-res").innerHTML = resHtml(); bindRes(); };
    const patchGewichte = () => {
      pf.positionen.forEach((p) => { const el = main.querySelector(`[data-eq="${p.id}"]`); if (el) { const g = pfGewichtPct(pf, p); el.textContent = pf.modus === "pct" && pf.betrag > 0 ? `≈ ${chf((pf.betrag * g) / 100)}` : pf.modus === "chf" ? `${num(g, 1)} %` : ""; } });
      main.querySelector("#pf-sum").innerHTML = summeHtml();
      main.querySelectorAll("#pf-actions [data-act]").forEach((b) => { const a = b.dataset.act; if (a === "skalieren") b.hidden = pf.modus !== "pct" || Math.abs(pfSumme(pf) - 100) < 0.05; if (a === "rest") b.hidden = pf.modus !== "pct" || pfSumme(pf) >= 99.95; });
    };
    const standardWert = () => (pf.modus === "chf" ? Math.max(1000, Math.round(pf.betrag / 10 / 500) * 500) : 10);
    const hinzufuegen = (neu, name) => {
      const schon = pf.positionen.find((p) => p.typ === neu.typ && p.ref === neu.ref && (neu.typ !== "frei" || normEingabe(p.eingabe) === normEingabe(neu.eingabe)));
      if (schon) { toast("Ist schon im Portfolio"); const el = main.querySelector(`[data-w="${schon.id}"]`); if (el) { el.focus(); el.select(); } return; }
      const p = { id: neueId(), wert: standardWert(), ...neu };
      pf.positionen.push(p); speichern(); S.fokus = p.id;
      aktualisiereListe(true);
      aktualisiereRes();
      toast((name || "Position") + " hinzugefügt");
      const el = main.querySelector(`[data-w="${p.id}"]`); if (el) { el.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" }); el.focus({ preventScroll: true }); el.select(); }
    };
    const bindRes = () => {
      main.querySelectorAll("#pf-res [data-add]").forEach((b) => b.addEventListener("click", () => {
        const [typ, ref, thema] = b.dataset.add.split("|");
        const e = eintraege.find((x) => x.typ === typ && x.ref === ref);
        hinzufuegen(typ === "aktie" ? { typ, ref, thema } : { typ, ref }, e?.name);
      }));
      const fo = main.querySelector("#frei-offen"); if (fo) fo.addEventListener("click", () => { S.freiOffen = true; aktualisiereRes(); main.querySelector("#frei-art")?.focus(); });
      const fa = main.querySelector("#frei-add");
      if (fa) fa.addEventListener("click", () => {
        const eing = normEingabe(S.q);
        const bekannt = eingabeFinden(ctx, eing);
        if (bekannt) { hinzufuegen(bekannt, S.q); return; }
        const art = main.querySelector("#frei-art").value, nm = main.querySelector("#frei-name").value.trim();
        hinzufuegen({ typ: "frei", ref: eing, eingabe: eing, art, ...(nm ? { name: nm } : {}) }, nm || eing);
        S.q = ""; S.freiOffen = false; main.querySelector("#pf-q").value = ""; aktualisiereRes();
      });
    };
    const bindWunsch = () => {
      const k = main.querySelector("#wunsch-kopieren");
      if (k) k.addEventListener("click", async () => {
        const txt = main.querySelector("#wunsch-text").value;
        try { await navigator.clipboard.writeText(txt); toast("Wunschliste kopiert"); }
        catch { const t = main.querySelector("#wunsch-text"); t.classList.remove("sr-only"); t.select(); try { document.execCommand("copy"); toast("Wunschliste kopiert"); } catch { toast("Bitte Text von Hand kopieren"); } t.classList.add("sr-only"); }
      });
    };

    set(`<div class="wrap">
      ${segNav("portfolio")}
      <section class="sec" style="padding-bottom:6px">
        <p class="eyebrow">Anlage · Mein Portfolio</p>
        <h1 style="margin:0 0 6px;font-size:clamp(26px,5vw,40px)">Mein Portfolio</h1>
        <p style="max-width:720px;margin:0">Wähle frei Aktien und ETFs, gib Gewichte in Prozent oder Franken an und vergleiche dein Portfolio mit dem Musterportfolio für dein Profil. Alles bleibt in diesem Browser gespeichert.</p>
        ${tabsHtml("erfassen")}
      </section>
      <section class="card white reveal" aria-labelledby="h-add" style="margin-top:14px">
        <h2 id="h-add" style="font-size:20px">Titel suchen und hinzufügen</h2>
        <label class="field"><span class="row"><span>Name, Ticker oder ISIN</span></span>
          <span class="pf-search">${ico("suche")}<input type="text" id="pf-q" role="combobox" aria-expanded="false" aria-controls="pf-res" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. Roche, SWDA oder ORCL"></span></label>
        <div class="chips" role="group" aria-label="Art filtern" style="margin-top:8px">${[["alle", "Alles"], ["aktie", "Aktien"], ["etf", "ETFs"]].map(([k, l]) => `<button class="chip" type="button" data-f="${k}" aria-pressed="${k === "alle"}">${l}</button>`).join("")}</div>
        <div id="pf-res" aria-live="polite"></div>
        <p class="src" style="margin-top:6px">Die Suche umfasst alle ${eintraege.filter((e) => e.typ === "aktie").length} Titel der ausgearbeiteten Megathemen und alle ${eintraege.filter((e) => e.typ === "etf").length} ETFs des SIX-Universums${eintraege.some((e) => e.typ === "extra") ? " sowie nachgeführte Wunschlisten-Titel" : ""}. Anderes: Ticker oder ISIN frei eingeben.</p>
      </section>
      <section class="card white reveal" aria-labelledby="h-pos" style="margin-top:14px">
        <div class="sec-h" style="margin-bottom:10px"><h2 id="h-pos" style="font-size:20px">Meine Positionen</h2>
          <div class="seg-mini" role="group" aria-label="Eingabe in">${[["pct", "Prozent"], ["chf", "Betrag CHF"]].map(([k, l]) => `<button type="button" class="chip" data-modus="${k}" aria-pressed="${pf.modus === k}">${l}</button>`).join("")}</div></div>
        <label class="field pf-betrag" id="pf-betrag-box" ${pf.modus === "chf" ? "hidden" : ""}>Anlagebetrag in CHF (optional, für Frankenbeträge und Kosten)<input type="text" inputmode="numeric" id="pf-betrag" value="${num(pf.betrag, 0)}"></label>
        <div id="pf-sum" style="margin:12px 0"></div>
        <ul class="pf-list" id="pf-list"></ul>
        <div class="pf-actions" id="pf-actions">
          <button type="button" class="btn ghost small" data-act="skalieren">Auf 100 % skalieren</button>
          <button type="button" class="btn ghost small" data-act="rest">Rest als Liquidität</button>
          <button type="button" class="btn ghost small" data-act="gleich">Gleich gewichten</button>
          <button type="button" class="btn ghost small" data-act="konto">Liquidität (CHF) hinzufügen</button>
          <button type="button" class="btn ghost small" data-act="leeren">Alles löschen</button>
        </div>
      </section>
      <div id="pf-wunsch" style="margin-top:14px"></div>
      <div class="pf-cta" id="pf-cta"><a class="btn" href="#/portfolio/vergleich">Mit dem Muster vergleichen ${icon("pfeil")}</a><span>Abweichungen, Rating und Hinweise für dein Portfolio</span></div>
    </div>${DISCLAIMER}`, "Mein Portfolio");

    // Ereignisse
    const q = main.querySelector("#pf-q");
    q.addEventListener("input", () => { S.q = q.value; S.freiOffen = false; aktualisiereRes(); q.setAttribute("aria-expanded", String(!!S.q.trim())); });
    q.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { const b = main.querySelector("#pf-res [data-add]:not([disabled])"); if (b) b.click(); else main.querySelector("#frei-offen")?.click(); } if (ev.key === "Escape") { q.value = ""; S.q = ""; aktualisiereRes(); } });
    main.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { S.filter = b.dataset.f; main.querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-pressed", x === b)); aktualisiereRes(); }));
    main.querySelectorAll("[data-modus]").forEach((b) => b.addEventListener("click", () => {
      pf = pfSpeichern(pfModusWechseln(pf, b.dataset.modus));
      main.querySelectorAll("[data-modus]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      main.querySelector("#pf-betrag-box").hidden = pf.modus === "chf";
      aktualisiereListe(false);
    }));
    main.querySelector("#pf-betrag").addEventListener("change", (e) => { const v = parseZahl(e.target.value); pf.betrag = v > 0 ? Math.round(v) : pf.betrag; e.target.value = num(pf.betrag, 0); speichern(); patchGewichte(); });
    const liste = main.querySelector("#pf-list");
    liste.addEventListener("input", (e) => {
      const id = e.target.dataset.w; if (!id) return;
      const v = parseZahl(e.target.value);
      const p = pf.positionen.find((x) => x.id === id);
      e.target.setAttribute("aria-invalid", String(v === null));
      if (!p || v === null) return;
      p.wert = v; speichern(); patchGewichte();
    });
    liste.addEventListener("change", (e) => { const id = e.target.dataset.w; if (!id) return; const p = pf.positionen.find((x) => x.id === id); if (p) { e.target.value = wertText(p.wert); e.target.setAttribute("aria-invalid", "false"); } });
    liste.addEventListener("click", (e) => {
      const d = e.target.closest("[data-del]");
      if (d) {
        const p = pf.positionen.find((x) => x.id === d.dataset.del); if (!p) return;
        const r = aufloesen(ctx, p);
        const li = d.closest(".pf-row"); const fertig = () => { pf.positionen = pf.positionen.filter((x) => x.id !== p.id); speichern(); aktualisiereListe(false); aktualisiereRes(); toast(r.name + " entfernt"); };
        if (reduced()) fertig(); else { li.classList.add("weg"); setTimeout(fertig, 220); }
        return;
      }
      if (e.target.closest("a[data-detail]")) sessionStorage.setItem("anlageY", String(window.scrollY));
    });
    main.querySelector("#pf-actions").addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const sum = pfSumme(pf);
      if (b.dataset.act === "skalieren" && sum > 0) pf.positionen.forEach((p) => { p.wert = Math.round(((p.wert / sum) * 100) * 10) / 10; });
      else if (b.dataset.act === "rest") { const rest = Math.round((100 - sum) * 10) / 10; const k = pf.positionen.find((p) => p.typ === "konto"); if (k) k.wert = Math.round((k.wert + rest) * 10) / 10; else pf.positionen.push({ id: neueId(), typ: "konto", ref: "CHF", wert: rest }); }
      else if (b.dataset.act === "gleich") { const n = pf.positionen.length; pf.positionen.forEach((p) => { p.wert = pf.modus === "pct" ? Math.round((1000 / n)) / 10 : Math.round(sum / n); }); }
      else if (b.dataset.act === "konto") { pf.positionen.push({ id: neueId(), typ: "konto", ref: "CHF", wert: pf.modus === "chf" ? Math.max(1000, Math.round(pf.betrag / 20 / 500) * 500) : 5 }); }
      else if (b.dataset.act === "leeren") { if (!window.confirm("Wirklich alle Positionen löschen?")) return; pf.positionen = []; pfLoeschen(); toast("Portfolio gelöscht"); aktualisiereListe(false); aktualisiereRes(); return; }
      speichern(); aktualisiereListe(false);
    });
    aktualisiereListe(false); aktualisiereRes();
  }

  // ---------------------------------------------------------------- Vergleich
  const fmtZeile = (d, r, v) => {
    if (d.id === "kosten") return num(v, 2) + " %";
    if (r.ganz) return num(v, 0);
    if (r.dez) return num(v, r.dez);
    return num(v, 1) + " %";
  };
  function spiegel(d) {
    const rows = d.id === "asset" || d.id === "themen" ? d.rows : d.rows;
    const lim = d.id === "laender" || d.id === "branchen" || d.id === "waehrung" ? 8 : 99;
    let zeigen = rows.slice(0, lim);
    const rest = rows.slice(lim);
    if (rest.length) {
      const own = rest.reduce((s, r) => s + r.own, 0), mu = rest.reduce((s, r) => s + r.muster, 0);
      zeigen = [...zeigen, { k: "weitere", n: `${rest.length} weitere`, own, muster: mu, delta: own - mu, rest: true }];
    }
    const max = Math.max(...zeigen.map((r) => Math.max(r.own, r.muster)), 0.0001);
    const relativ = d.art === "relativ";
    const deltaText = (r) => (d.id === "kosten" ? `${r.delta > 0 ? "+" : r.delta < 0 ? "−" : "±"}${num(Math.abs(r.delta), 2)} Prozentpunkte` : r.ganz ? `${r.delta > 0 ? "+" : r.delta < 0 ? "−" : "±"}${num(Math.abs(r.delta), 0)}` : r.dez ? `${r.delta > 0 ? "+" : r.delta < 0 ? "−" : "±"}${num(Math.abs(r.delta), r.dez)}` : `${r.delta > 0.049 ? "+" : r.delta < -0.049 ? "−" : "±"}${num(Math.abs(r.delta), 1)} Prozentpunkte`);
    const ton = (r) => {
      const a = Math.abs(r.delta);
      if (relativ) { if (d.id === "anzahl") return "info"; return a < 0.0001 ? "info" : r.delta > 0 ? "neg" : "pos"; }
      return a >= 10 ? "warn" : "info";
    };
    return `<div class="mir" role="group" aria-label="Gegenüberstellung ${esc(d.titel)}: dein Portfolio links, Muster rechts">
      <div class="mir-leg" aria-hidden="true"><span><i class="o"></i>Dein Portfolio</span><span>Muster<i class="m"></i></span></div>
      <ul class="mir-rows">${zeigen.map((r, i) => `<li class="mir-row${r.rest ? " rest" : ""}" style="--d:${i * 60}ms">
        <div class="mir-l"><span>${esc(r.n)}</span><span class="pill ${ton(r)}" title="Abweichung">${deltaText(r)}</span></div>
        <div class="mir-o"><b>${fmtZeile(d, r, r.own)}</b><span class="t"><i style="--w:${Math.max(r.own > 0 ? 1.5 : 0, (r.own / max) * 100)}%"></i></span></div>
        <div class="mir-m"><span class="t"><i style="--w:${Math.max(r.muster > 0 ? 1.5 : 0, (r.muster / max) * 100)}%"></i></span><b>${fmtZeile(d, r, r.muster)}</b></div>
      </li>`).join("")}</ul></div>`;
  }
  const dimKarte = (d, i) => {
    const wert = d.bewertet ? gauge(d.score, 100, { size: 56, label: d.titel + " Bewertung", sub: "" }) : `<span class="pill">–</span>`;
    return `<section class="card white dim reveal${d.bewertet ? "" : " nb"}" id="dim-${d.id}" aria-labelledby="dh-${d.id}">
      <header class="dim-h">${wert}<div><h3 id="dh-${d.id}">${esc(d.titel)}${d.naeherung ? ` <span class="appr">Näherung</span>` : ""}</h3>
        <div class="kv"><span class="pill ${d.verdict.ton}">${esc(d.verdict.text)}</span><span class="pill">${esc(d.einheit)}</span><span class="pill">Gewicht ${d.gewicht} %</span>${d.bewertet && d.art === "struktur" ? `<span class="pill">Abweichung ${num(d.D, 1)} Prozentpunkte</span>` : ""}</div></div></header>
      ${d.bewertet || d.rows?.length ? spiegel(d) : ""}
      <p class="dim-w"><b>Warum:</b> ${esc(d.warum)}</p>
      ${d.hinweise.length ? `<ul class="dim-tip">${d.hinweise.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    </section>`;
  };
  const badgesFuer = (v, n) => {
    const dim = (id) => v.dims.find((x) => x.id === id);
    const la = dim("laender");
    const top = la?.bewertet ? Math.max(...la.rows.map((r) => r.own)) : 100;
    return [
      { id: "erfasst", name: "Portfolio erfasst", text: "Mindestens eine Position erfasst.", ok: n > 0 },
      { id: "muster", name: "Musterschüler", text: "Gesamtrating ab 85.", ok: v.gesamt.score >= 85 },
      { id: "kosten", name: "Kostenbewusst", text: "Kosten besser oder gleich wie das Muster.", ok: dim("kosten")?.bewertet && dim("kosten").score >= 95 },
      { id: "streuung", name: "Gut gestreut", text: "Keine Klumpen und breite Streuung (Konzentration ≥ 90, Streuung ≥ 70).", ok: dim("konzentration").score >= 90 && dim("anzahl").score >= 70 },
      { id: "welt", name: "Weltbürger", text: "Kein Land über 60 % des Aktienteils.", ok: !!la?.bewertet && top < 60 },
    ];
  };

  async function viewVergleich() {
    const L = await laden();
    const { ctx, haus, uni, themenIds, idx, titel, thE } = L;
    const pf = pfLaden();
    const gespeichert = profilLaden();
    const kopf = `${segNav("portfolio")}
      <section class="sec" style="padding-bottom:6px"><p class="eyebrow">Anlage · Mein Portfolio</p>
        <h1 style="margin:0 0 6px;font-size:clamp(26px,5vw,40px)">Vergleich mit dem Muster</h1>${tabsHtml("vergleich")}</section>`;
    if (!pf.positionen.length) { set(`<div class="wrap">${kopf}<div class="card white"><h2 style="font-size:20px">Zuerst das Portfolio erfassen</h2><p>Für den Vergleich braucht es mindestens eine Position.</p><a class="btn" href="#/portfolio">Portfolio erfassen</a></div></div>${DISCLAIMER}`, "Vergleich"); return; }
    if (!gespeichert) { set(`<div class="wrap">${kopf}<div class="card white"><h2 style="font-size:20px">Zuerst das Profil bestimmen</h2><p>Das Musterportfolio hängt von deinem Profil ab (fünf kurze Fragen, einmalig).</p><a class="btn" href="#/profil/quiz">Profil in 1 Minute</a></div></div>${DISCLAIMER}`, "Vergleich"); return; }
    const p = gespeichert.abgeleitet;
    const det = L.ctx.det;
    const opt0 = store.get("vergleichOpt") || {};
    const aufg = pf.positionen.map((q) => aufloesen(ctx, q));
    const eigen = aufg.map((r) => ({ ...r.pl, w: pfGewichtPct(pf, r.p) }));
    const einzelAnteil = eigen.filter((x) => x.typ === "aktie").reduce((s, x) => s + x.w, 0);
    const auto = einzelAnteil >= 15 ? "1" : "2";
    const render = () => {
      const o = store.get("vergleichOpt") || {};
      const muster = o.muster === "1" || o.muster === "2" ? o.muster : auto;
      const st = musterOptionen(haus, p, store.get("ergebnisOpt"));
      const sicht = sichtLaden(haus, []);
      const themaName0 = (id) => (idx.themen.find((t) => t.id === id) || {}).name || id;
      const wahl = wahlLaden(store, themenIds);
      const M = musterBerechnen({ haus, etfs: uni.etfs, det, alleTitel: titel, themenEtf: thE.themen, themenName: themaName0 }, p, st, sicht, wahl);
      const mpos = muster === "1" ? M.pos1 : M.pos2;
      const musterEtfs = mpos.filter((x) => x.typ === "etf" && x.e).map((x) => x.e);
      const alternative = (e) => {
        const same = (uni.etfs || []).filter((x) => x.baustein === e.baustein && x.aktiv !== false && (x.groesseChfMio ?? 0) >= 300 && x.ter < e.ter).sort((a, b) => a.ter - b.ter)[0];
        return same || musterEtfs.find((x) => x.baustein === e.baustein && x.ter < e.ter) || null;
      };
      const themaName = (id) => (idx.themen.find((t) => t.id === id) || {}).name || id;
      const v = vergleichen(eigen, mpos, { betrag: pfBetragChf(pf), alternative, themaName, themenVon: (s) => ctx.themenVon.get(s), musterOut: muster, persona: p.persona.name });
      const g = v.gesamt, nb = g.nichtBewertet;
      const ohneDaten = aufg.filter((r) => !r.daten).reduce((s, r) => s + pfGewichtPct(pf, r.p), 0);
      const badges = badgesFuer(v, pf.positionen.length);
      const bhtml = badges.map((b) => `<span class="badge${b.ok ? "" : " off"}" title="${esc(b.text)}"><span class="dot" aria-hidden="true">${b.ok ? "✓" : "○"}</span>${esc(b.name)}</span>`).join("");
      const ak = M.ak;
      set(`<div class="wrap">
        ${kopf}
        <section class="card white reveal" aria-labelledby="h-vm" style="margin-top:14px">
          <h2 id="h-vm" style="font-size:20px">Gegen welches Muster?</h2>
          <div class="chips" role="group" aria-label="Muster wählen">
            <button class="chip" type="button" data-muster="1" aria-pressed="${muster === "1"}">Variante A · mit Einzeltiteln</button>
            <button class="chip" type="button" data-muster="2" aria-pressed="${muster === "2"}">Variante B · nur ETFs</button></div>
          <p style="font-size:13.5px;margin:2px 0 10px">${o.muster ? "Von dir gewählt." : `Automatisch gewählt: dein Portfolio besteht zu ${num(einzelAnteil, 0)} % aus Einzeltiteln.`} Muster für Typ «${esc(p.persona.name)}»: Aktien ${num(ak.aktien, 0)} %, Obligationen ${num(ak.obli, 0)} %, Gold ${num(ak.gold, 0)} %, Liquidität ${num(ak.liq, 0)} %.</p>
          <label class="switch"><input type="checkbox" id="v-markus" ${st.markus ? "checked" : ""}><span><b style="color:var(--ink)">${esc(sicht.name || "Markus' Sicht")} im Muster</b><br><small style="color:var(--muted)">${st.markus ? "Das Muster enthält die persönliche Sicht (Regionen), eingestellt im Anlagevorschlag." : "Neutrales Muster ohne persönliche Sicht. Zuschalten verschiebt die Regionen und Megathemen im Muster."}</small></span></label>
          <p class="src">Das Muster ist dasselbe wie im <a href="#/anlage">Anlagevorschlag</a> (Schweiz-Anteil ${num(st.schweiz, 0)} %, Einzeltitel-Anteil ${num(st.et, 0)} % der Aktien). ${M.sat.aktiv ? `Es enthält deine Megathemen-Auswahl: ${num(muster === "1" ? M.sat.platziert1 : M.sat.platziert2, 1)} % des Vermögens in ${M.sat.themen.map((x) => esc(x.name)).join(", ")}${muster === "2" && M.sat.ohneEtf.length ? ` (ohne ${M.sat.ohneEtf.map((x) => esc(x.name)).join(", ")}: kein geeigneter ETF)` : ""}.` : `Es enthält keine Megathemen-Auswahl; im Anlagevorschlag lassen sich Megathemen ins Muster aufnehmen.`}</p>
        </section>
        <section class="score-hero reveal" aria-labelledby="h-score">
          <div class="sh-ring">${gauge(g.score, 100, { size: 132, label: "Gesamtrating", sub: "von 100", color: g.score >= 70 ? "#6BF2D8" : g.score >= 40 ? "#fff" : "#FFB3C0" })}</div>
          <div class="sh-t"><p class="eyebrow" style="color:rgba(255,255,255,.8);margin:0">Gesamtrating</p>
            <h2 id="h-score">${esc(g.stufe.name)} · Note ${num(g.note, 1)} von 6</h2>
            <p>${esc(g.summe)}</p>
            <div class="kv"><span class="pill dark" style="background:rgba(255,255,255,.2)">${v.dims.filter((x) => x.bewertet).length} von ${v.dims.length} Bereichen bewertet</span>${nb.length ? `<span class="pill" style="background:rgba(255,255,255,.2);color:#fff" title="${esc(nb.join(", "))}">Nicht bewertet: ${esc(nb.join(", "))}</span>` : ""}</div></div>
        </section>
        ${ohneDaten > 0.5 ? `<p class="notice" style="margin-top:12px">${num(ohneDaten, 0)} % deines Portfolios sind freie Eingaben ohne Daten («Daten folgen mit nächstem Update»). Sie zählen bei Anlageklasse und Konzentration mit, bei Ländern, Branchen und Währungen nicht. <a href="#/portfolio">Zur Wunschliste</a></p>` : ""}
        ${g.luecken?.length ? `<p class="notice warn" style="margin-top:12px">Datenlücke bei ${esc(g.luecken.join(", "))}: diese Bereiche zählen in der Gesamtnote mit höchstens 50 Punkten, damit fehlende Daten das Rating nicht verbessern.</p>` : ""}
        <div style="margin-top:12px">${RISIKO}</div>
        ${spielAn() ? `<section class="card white reveal" aria-labelledby="h-ab" style="margin-top:14px"><h2 id="h-ab" style="font-size:20px">Abzeichen</h2><div class="badges" style="margin-top:6px">${bhtml}</div></section>` : ""}
        <section class="card white prio reveal" aria-labelledby="h-prio" style="margin-top:14px"><h2 id="h-prio" style="font-size:20px">Grösste Abweichungen vom Muster</h2>
          ${v.prio.length ? `<ol class="prio-l">${v.prio.map((x) => `<li><a href="#dim-${x.dim}" data-scroll="dim-${x.dim}"><b>${esc(x.titel)}</b></a><span>${esc(x.text)}</span><span class="pill info">Anteil an der Abweichung: ${x.punkte} Punkte</span></li>`).join("")}</ol>` : `<p style="margin:0">Keine grossen Abweichungen: Das Portfolio liegt in allen bewerteten Bereichen nahe am Muster.</p>`}
        </section>
        <h2 style="font-size:22px;margin:26px 0 12px">Bereich für Bereich</h2>
        <div class="dim-grid">${v.dims.map(dimKarte).join("")}</div>
        <details class="more reveal" style="margin-top:18px"><summary>So wird bewertet (Bewertungslogik)</summary><div style="font-size:14px;margin-top:10px">${methodik(v)}</div></details>
        <p class="src">Vergleich vom ${datum(new Date().toISOString())}. Datenbasis: Einzeltitel mit Sitzland, Sektor und Handelswährung (Yahoo Finance), ETFs mit Zusammensetzung (justETF) und TER (justETF, ${datum(uni.stand)}). Näherungen sind markiert. Modellrechnung, keine Anlageberatung.</p>
      </div>${DISCLAIMER}`, "Vergleich mit dem Muster");
      main.querySelectorAll("[data-muster]").forEach((b) => b.addEventListener("click", () => { store.set("vergleichOpt", { ...(store.get("vergleichOpt") || {}), muster: b.dataset.muster }); const y = scrollY; render(); window.scrollTo(0, y); }));
      main.querySelector("#v-markus").addEventListener("change", (e) => { store.set("ergebnisOpt", { ...st, markus: e.target.checked }); const y = scrollY; render(); window.scrollTo(0, y); toast(e.target.checked ? "Muster mit persönlicher Sicht" : "Neutrales Muster"); });
      main.querySelectorAll("[data-scroll]").forEach((a) => a.addEventListener("click", (ev) => { ev.preventDefault(); const t = main.querySelector("#" + a.dataset.scroll); if (t) t.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }); }));
      reveal(main); countUp(main);
      if (spielAn() && g.score >= 85 && !sessionStorage.getItem("pfKonfetti")) { sessionStorage.setItem("pfKonfetti", "1"); konfetti(); }
    };
    render();
  }

  function methodik(v) {
    const S = SCHWELLEN;
    return `<p>Das Gesamtrating (0–100) ist der gewichtete Mittelwert der bewerteten Bereiche. Bereiche ohne vergleichbaren Inhalt fallen heraus. Bereiche, die nur wegen fehlender Daten (unter 50 % Abdeckung, unbekannte TER) nicht bewertbar sind, zählen mit höchstens 50 Punkten (bzw. dem tieferen Schnitt der übrigen Bereiche) – fehlende Daten verbessern das Rating nie. Ein Portfolio nur aus Liquidität erhält bei Kosten, Konzentration, Anzahl, Ländern und Branchen 0 Punkte. Kosten: verglichen wird die durchschnittliche TER des ETF-Teils; Einzeltitel haben keine TER, ihre Transaktionskosten sind nicht erfasst. Note = 1 + 5 × Rating / 100 (Skala 1–6). Stufen: ab 85 «Musterschüler», ab 70 «Sehr solide», ab 55 «Solide Basis», ab 40 «Mit Potenzial», darunter «Noch weit weg».</p>
    <p>Die Gewichte im Portfolio werden auf 100 % normiert (Summe der Eingaben = 100 %). Referenz ist das Musterportfolio des gespeicherten Profils (Variante A oder B, inkl. persönlicher Sicht, falls eingeschaltet), gerechnet mit denselben Daten und Funktionen wie im Anlagevorschlag.</p>
    <table class="ftable"><caption class="sr-only">Bewertungsbereiche</caption><thead><tr><th scope="col">Bereich</th><th scope="col" class="r">Gewicht</th></tr></thead><tbody>
    ${DIMENSIONEN.map((d) => `<tr><th scope="row">${esc(d.titel)}<small>${d.art === "struktur" ? `Abweichung vom Muster A = ½ · Σ |dein Anteil − Muster-Anteil| in Prozentpunkten. Punkte = 100 × (1 − A / ${d.dmax}), mindestens 0.` : ""}${d.id === "kosten" ? `Laufende Produktkosten (TER) in % des Gesamtportfolios; Einzeltitel und Liquidität zählen mit 0 %. Gleich bis ±${S.kosten.gleich} Prozentpunkte. Punkte = 100, solange nicht teurer als das Muster, sonst 100 − 100 × Mehrkosten / 0.30 Prozentpunkte. Unter ${S.deckungMin} % bekannter TER bei den ETFs: nicht bewertet.` : ""}${d.id === "konzentration" ? `Grösster Einzeltitel und Summe der drei grössten (in % des Portfolios). Punkte = 100 − bis zu 60 (grösster Titel von ${S.konz.einzelOk} % bis ${S.konz.einzelMax} %) − bis zu 40 (Top 3 von ${S.konz.top3Ok} % bis ${S.konz.top3Max} %). ETFs gelten als breit gestreut. Besser/schlechter = Punkte im Vergleich zum Muster (± 5).` : ""}${d.id === "anzahl" ? `Effektive Anzahl = 1 / Σ (Anteil²) über alle Positionen ohne Liquidität. Punkte = 100 × min(1, deine effektive Anzahl / Muster), −10 bei mehr als ${S.viele} Positionen.` : ""}${d.id === "themen" ? "Nur bewertet, wenn das Muster Einzeltitel enthält (Output 1). Einzeltitel in mehreren Megathemen zählen zu gleichen Teilen. ETFs zählen nicht zu Megathemen." : ""}${d.naeherung ? " Währung ist eine Näherung: Einzeltitel = Handelswährung, ETFs = Hauptwährung ihrer Länder, CHF-gesicherte ETFs = CHF." : ""}</small></th><td class="v">${d.gewicht} %</td></tr>`).join("")}</tbody></table>
    <p>Struktur-Bereiche (Anlageklassen, Währungen, Länder, Branchen, Megathemen) messen die <b>Nähe zum Muster</b>: Eine Abweichung ist nicht automatisch schlecht, zeigt aber, wo dein Portfolio vom Modell für dein Profil abweicht. Länder und Branchen beziehen sich auf den Aktienteil. Kosten, Konzentration und Streuung werden dagegen <b>direkt verglichen</b> («Besser/Gleichwertig/Schlechter als Muster»).</p>
    <p>Länder, Branchen und Währungen werden nur auf Basis vorliegender Daten verglichen: «keine Daten» wird herausgerechnet, unter ${S.deckungMin} % Abdeckung gibt es keine Bewertung. Freie Eingaben ohne Daten werden nie geschätzt. Schwellen und Gewichte sind Faustregeln dieses Modells, keine wissenschaftlichen Grenzwerte.</p>`;
  }

  // ---------------------------------------------------------------- Detail eines nachgeführten Titels (Wunschliste)
  async function viewExtra(sym) {
    const [extra, k] = await Promise.all([data.extra(), data.kurse()]);
    const x = (extra.titel || {})[sym];
    if (!x) throw new Error("Titel nicht gefunden");
    const live = k.werte?.[sym] || {};
    const cur = live.cur || x.waehrung;
    const rets = { "1M": live.r1m, "1J": live.r1j, "5J": live.r5j };
    const zeile = (l, v, s) => `<tr><th scope="row">${l}${s ? `<small>${s}</small>` : ""}</th><td class="v">${v == null || v === "" ? `<span class="nodata">keine Daten</span>` : v}</td></tr>`;
    const kz = x.kennzahlen || {};
    set(`<div class="wrap">
      <a class="back" href="#/portfolio">${icon("zurueck")} Zurück zu Mein Portfolio</a>
      <header class="dhead"><div class="kv"><span class="pill dark">Wunschliste</span><span class="pill">${esc(sym)}</span>${x.boerse ? `<span class="pill">${esc(x.boerse)}</span>` : ""}${x.land ? `<span class="pill">${esc(landDe(x.land))}</span>` : ""}</div>
        <h1 style="font-size:clamp(26px,5.5vw,44px);margin:6px 0 0">${esc(x.name)}</h1>
        <p style="margin:0;color:var(--muted)">${esc([x.branche, x.sektor].filter(Boolean).join(" · "))}</p>
        <div class="dprice" style="margin-top:8px"><b>${live.p != null ? `${num(live.p, live.p >= 1000 ? 0 : 2)} <small>${esc(cur || "")}</small>` : `<span class="nodata">keine Daten</span>`}</b>${live.r1t != null ? `<span class="${cls(live.r1t)}">${fpct(live.r1t, 2)} heute</span>` : ""}<span style="font-size:12.5px;color:var(--muted)">Stand ${datum(live.d)}</span></div></header>
      <p class="notice info" style="margin-top:12px">Dieser Titel wurde über die Wunschliste nachgeführt: Kurs und Stammdaten täglich/auf Abruf, aber noch ohne Fundamentalanalyse, Analystenmeinungen und Gerüchte (die gibt es für die Titel der Megathemen).</p>
      <section class="card white" style="margin-top:14px"><h3>Kursverlauf</h3>${chipsHtml()}<div class="chartbox" id="chart"><div class="skeleton" style="height:220px"></div></div>
        <div class="rets">${Object.entries(rets).map(([l, v]) => `<div class="stat"><div class="l">${l.replace("M", " Monat").replace("J", " Jahr").replace("5 Jahr", "5 Jahre")}</div><div class="v ${cls(v)}">${fpct(v)}</div></div>`).join("")}</div>
        <p class="src">Quelle: Yahoo Finance, Schlusskurse. Renditen in Handelswährung, ohne Dividenden.</p></section>
      <section class="card white" style="margin-top:14px"><h3>Stammdaten und Kennzahlen</h3><table class="ftable"><caption class="sr-only">Stammdaten</caption><tbody>
        ${zeile("Art", x.art === "etf" ? "ETF/Fonds" : "Aktie")}${zeile("ISIN", esc(x.isin || ""))}${zeile("Währung", esc(x.waehrung || ""))}${zeile("Land (Sitz)", esc(landDe(x.land) || ""))}${zeile("Sektor", esc(x.sektor || ""))}${zeile("Branche", esc(x.branche || ""))}
        ${zeile("Börsenwert", kz.boersenwertMrd != null ? num(kz.boersenwertMrd, 1) + " Mrd. " + esc(x.waehrung || "") : null)}${zeile("KGV (Trailing)", kz.kgv != null ? num(kz.kgv, 1) : null)}${zeile("Dividendenrendite", kz.dividendenrendite != null ? num(kz.dividendenrendite, 2) + " %" : null)}${x.art === "etf" ? zeile("TER", x.ter != null ? num(x.ter, 2) + " %" : null) : ""}
      </tbody></table><p class="src">Quelle: Yahoo Finance (quoteSummary), Stand ${datum(x.stand)}. Fehlt ein Wert, steht «keine Daten».</p></section>
    </div>${DISCLAIMER}`, x.name);
    bindKurs(sym)("1J");
  }

  return { viewPortfolio, viewVergleich, viewExtra };
}
