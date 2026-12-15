// Hilfsfunktionen: Formatierung (Schweizer Schreibweise), Symbole, Diagramme, Animationen.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function num(v, nd = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return null;
  const s = Math.abs(v).toFixed(nd).split(".");
  s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, "’");
  return (v < 0 ? "−" : "") + s.join(".");
}
export const fmt = (v, nd = 1, suf = "") => (num(v, nd) === null ? `<span class="nodata">keine Daten</span>` : num(v, nd) + suf);
export const fpct = (v, nd = 1) => (v === null || v === undefined ? `<span class="nodata">keine Daten</span>` : (v > 0 ? "+" : "") + num(v, nd) + " %");
export const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
export const chf = (v) => "CHF " + num(Math.round(v), 0);
export function datum(iso) {
  if (!iso) return "–";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}
export function preis(v, cur) {
  if (v === null || v === undefined) return `<span class="nodata">keine Daten</span>`;
  const nd = v >= 1000 ? 0 : v >= 10 ? 2 : 3;
  return `${num(v, nd)} <small>${esc(cur || "")}</small>`;
}

const P = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  genius: '<path d="M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3z"/><path d="M9.5 20h5M10 17v3M14 17v3"/>',
  themen: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  zurueck: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  herz: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  blitz: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  roboter: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 16h6"/>',
  atom: '<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(120 12 12)"/>',
  quant: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  aehre: '<path d="M12 21V9M12 9c-3 0-4-2-4-5 3 0 4 2 4 5zM12 9c3 0 4-2 4-5-3 0-4 2-4 5zM12 14c-3 0-4-2-4-5 3 0 4 2 4 5zM12 14c3 0 4-2 4-5-3 0-4 2-4 5z"/>',
  tropfen: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  schild: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  kapsel: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.5 8.2l5 7.6"/>',
  sanduhr: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>',
  wuerfel: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  schloss: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  rakete: '<path d="M12 3c3 2 5 6 5 10l-2 3H9l-2-3c0-4 2-8 5-10z"/><circle cx="12" cy="10" r="1.6"/><path d="M9 16l-2 4M15 16l2 4"/>',
  bruecke: '<path d="M3 17h18M5 17V9M19 17V9M3 9h18M5 9c2 4 12 4 14 0M9 12v5M15 12v5"/>',
  karte: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/>',
  globus: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  ziel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  welle: '<path d="M3 15c3 0 3-6 6-6s3 9 6 9 3-6 6-6"/>',
  buch: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
  puzzle: '<path d="M9 4h4v3a2 2 0 1 0 4 0V4h3v6h-3a2 2 0 1 0 0 4h3v6h-6v-3a2 2 0 1 0-4 0v3H4v-6h3a2 2 0 1 0 0-4H4V4z"/>',
  stern: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  suche: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  kuchen: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  mehr: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  regler: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  pfeilHoch: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  hand: '<path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V11M16 11V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 5 16.5L3.6 13a1.5 1.5 0 0 1 2.6-1.5L7 13"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  pokal: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 20h8M9.5 17h5"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  kompass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
};
export const icon = (n, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.stern}</svg>`;

// Einblenden beim Scrollen
let io;
export function reveal(root = document) {
  const els = root.querySelectorAll(".reveal:not(.in)");
  if (reduced() || !("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
  io = io || new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -6% 0px" });
  els.forEach((e, i) => { e.style.transitionDelay = Math.min(i % 8, 7) * 45 + "ms"; io.observe(e); });
}

// Zähler-Animation für Zahlen
export function countUp(root = document) {
  root.querySelectorAll("[data-count]").forEach((el) => {
    const end = parseFloat(el.dataset.count), nd = parseInt(el.dataset.nd || "0"), suf = el.dataset.suf || "";
    if (reduced()) { el.textContent = num(end, nd) + suf; return; }
    const t0 = performance.now(), dur = 900;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = num(end * e, nd) + suf; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

// Liniendiagramm (SVG) mit Touch-/Maus-Tooltip
export function lineChart(box, pts, cur) {
  if (!pts || pts.length < 2) { box.innerHTML = `<p class="nodata">keine Kursdaten</p>`; return; }
  const W = 640, H = 300, pl = 8, pr = 52, pt = 30, pb = 24;
  const ys = pts.map((p) => p[1]);
  let mn = Math.min(...ys), mx = Math.max(...ys);
  const pad = (mx - mn) * 0.08 || mx * 0.05; mn -= pad; mx += pad;
  const x = (i) => pl + (i / (pts.length - 1)) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb);
  const d = pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p[1]).toFixed(1)).join("");
  const up = ys[ys.length - 1] >= ys[0];
  const col = up ? "#0b7a3e" : "#b3261e";
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => { const v = mn + f * (mx - mn); return `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${W - pr + 6}" y="${y(v) + 3}">${num(v, v >= 100 ? 0 : 2)}</text>`; }).join("");
  const lbls = [0, Math.floor(pts.length / 2), pts.length - 1].map((i, k) => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="${k === 0 ? "start" : k === 2 ? "end" : "middle"}">${datum(pts[i][0])}</text>`).join("");
  const gid = "g" + Math.random().toString(36).slice(2, 7);
  box.innerHTML = `<div class="tip" aria-hidden="true"></div>
  <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Kursverlauf von ${datum(pts[0][0])} bis ${datum(pts[pts.length - 1][0])}, von ${num(ys[0], 2)} auf ${num(ys[ys.length - 1], 2)} ${esc(cur || "")}">
    <defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".18"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    ${grid}${lbls}
    <path class="area" d="${d}L${x(pts.length - 1)} ${H - pb}L${x(0)} ${H - pb}Z" fill="url(#${gid})"/>
    <path class="line draw" d="${d}" style="stroke:${col}"/>
    <line class="cur" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="#333" stroke-width="1" opacity="0"/>
    <circle class="dot" r="4.5" fill="${col}" stroke="#fff" stroke-width="2" opacity="0"/>
  </svg>`;
  const svg = box.querySelector("svg"), line = svg.querySelector(".line"), tip = box.querySelector(".tip");
  try { line.style.setProperty("--len", Math.ceil(line.getTotalLength())); } catch {}
  const cl = svg.querySelector(".cur"), dot = svg.querySelector(".dot");
  const show = (ev) => {
    const r = svg.getBoundingClientRect();
    const cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width * W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((cx - pl) / (W - pl - pr)) * (pts.length - 1))));
    cl.setAttribute("x1", x(i)); cl.setAttribute("x2", x(i)); cl.setAttribute("opacity", ".35");
    dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(pts[i][1])); dot.setAttribute("opacity", "1");
    tip.innerHTML = `<b>${num(pts[i][1], 2)} ${esc(cur || "")}</b> · ${datum(pts[i][0])}`;
  };
  const hide = () => { cl.setAttribute("opacity", "0"); dot.setAttribute("opacity", "0"); tip.innerHTML = ""; };
  svg.addEventListener("pointermove", show); svg.addEventListener("pointerdown", show); svg.addEventListener("pointerleave", hide);
}

// Ringdiagramm
export function donut(parts, label) {
  const R = 80, C = 2 * Math.PI * R; let off = 0;
  const segs = parts.filter((p) => p.w > 0.05).map((p) => { const len = (p.w / 100) * C; const s = `<circle r="${R}" cx="110" cy="110" stroke="${p.c}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 110 110)"><title>${esc(p.n)}: ${num(p.w, 1)} %</title></circle>`; off += len; return s; }).join("");
  return `<svg class="donut" viewBox="0 0 220 220" role="img" aria-label="${esc(label)}">${segs}<text x="110" y="104" text-anchor="middle" font-size="15" fill="#6b6b6b">${esc(label.split(":")[0])}</text><text x="110" y="130" text-anchor="middle" font-size="26" font-weight="600" fill="#141414">${esc(label.split(":")[1] || "")}</text></svg>`;
}

// Horizontale Balken (animiert), mit Text-Werten. liste: [{ n, w, c, rest }], Balkenlänge relativ zum grössten Wert.
export function balken(liste) {
  if (!liste || !liste.length) return `<p class="nodata">keine Daten</p>`;
  const max = Math.max(...liste.map((x) => x.w), 0.0001);
  return `<ul class="hbars">${liste.map((x, i) => `<li class="hb${x.rest ? " rest" : ""}" style="--c:${x.c};--d:${i * 70}ms"><span class="hl">${esc(x.n)}</span><b class="hv">${num(x.w, 1)} %</b><span class="ht" aria-hidden="true"><i style="width:${Math.max(1.5, (x.w / max) * 100).toFixed(1)}%"></i></span></li>`).join("")}</ul>`;
}

export function toast(msg) {
  const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
  const n = document.querySelectorAll(".toast").length;
  t.style.bottom = `calc(var(--nav-h) + 16px + ${n * 54}px)`;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2800);
}


// Kreis-Gauge für Scores (0–max), respektiert prefers-reduced-motion
export function gauge(val, max = 100, opts = {}) {
  if (val === null || val === undefined || Number.isNaN(val)) return `<span class="nodata">keine Daten</span>`;
  const size = opts.size || 72, label = opts.label || "", sub = opts.sub || "";
  const pct = Math.max(0, Math.min(1, val / max));
  const r = 15.5, c = 2 * Math.PI * r, dash = pct * c;
  const col = opts.color || (pct >= 0.6 ? "var(--mint)" : pct >= 0.4 ? "var(--p)" : "var(--coral)");
  const cls = "gauge" + (opts.size && opts.size <= 44 ? " sm" : "");
  const txt = opts.center != null ? opts.center : (max === 100 ? String(Math.round(val)) : num(val, 1));
  return `<span class="${cls}" style="--gs:${size}px;--gc:${col}" role="img" aria-label="${esc(label || "Wert")} ${esc(String(txt))}${max === 100 ? " von 100" : " von " + max}">
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle class="gtrack full" cx="20" cy="20" r="${r}"/>
      <circle class="gval" cx="20" cy="20" r="${r}" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 20 20)"/>
    </svg>
    <span class="gcenter"><b>${esc(txt)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>
  </span>`;
}

export function ring(done, total, opts = {}) {
  const size = opts.size || 64;
  const t = Math.max(1, total || 1), pct = Math.max(0, Math.min(1, (done || 0) / t));
  const r = 15.5, c = 2 * Math.PI * r, dash = pct * c;
  return `<span class="prings" style="--gs:${size}px" role="img" aria-label="${opts.label || (done + " von " + total)}">
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle class="gtrack full" cx="20" cy="20" r="${r}"/>
      <circle class="gval" cx="20" cy="20" r="${r}" pathLength="${c.toFixed(2)}" stroke-dasharray="${dash.toFixed(2)} ${(c - dash).toFixed(2)}" stroke-dashoffset="0" transform="rotate(-90 20 20)"/>
    </svg>
    <span class="gcenter"><b>${done}</b><small>/${total}</small></span>
  </span>`;
}

// Kurzes Konfetti nach dem Quiz. Bei prefers-reduced-motion keine Partikel.
export function konfetti() {
  if (reduced() || typeof document === "undefined") return;
  const cvs = document.createElement("canvas");
  cvs.className = "konfetti";
  cvs.setAttribute("aria-hidden", "true");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = innerWidth, h = innerHeight;
  cvs.width = w * dpr; cvs.height = h * dpr;
  cvs.style.width = w + "px"; cvs.style.height = h + "px";
  document.body.appendChild(cvs);
  const ctx = cvs.getContext("2d");
  ctx.scale(dpr, dpr);
  const cols = ["#3554F4", "#7B5CFF", "#00C2A8", "#FF4D6D", "#FFB020", "#5B8CFF"];
  const N = 110;
  const parts = Array.from({ length: N }, (_, i) => ({
    x: w * 0.15 + Math.random() * w * 0.7,
    y: -20 - Math.random() * 80,
    vx: (Math.random() - 0.5) * 6,
    vy: 2 + Math.random() * 5,
    g: 0.12 + Math.random() * 0.12,
    s: 5 + Math.random() * 7,
    rot: Math.random() * 6,
    vr: (Math.random() - 0.5) * 0.3,
    c: cols[i % cols.length],
    typ: i % 3,
  }));
  const t0 = performance.now();
  const tick = (now) => {
    const t = now - t0;
    ctx.clearRect(0, 0, w, h);
    parts.forEach((p) => {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      if (p.typ === 0) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      else if (p.typ === 1) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.4, 0, 6.3); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(0, -p.s / 2); ctx.lineTo(p.s / 2, p.s / 2); ctx.lineTo(-p.s / 2, p.s / 2); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    });
    if (t < 1600) requestAnimationFrame(tick);
    else cvs.remove();
  };
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------ Bottom-Sheet (Dialog)
// Handy: von unten, Desktop: rechts als Seitenleiste. Fokusfalle, Escape, Tippen auf den Hintergrund und
// die Zurück-Taste des Browsers schliessen. Animation nur ohne «reduzierte Bewegung».
let sheetOffen = null;
export function sheetSchliessen(still = false) { if (sheetOffen) sheetOffen.zu(still); }
export function sheet({ titel, html = "", id = "sheet", voll = false, onClose = null, onOpen = null }) {
  if (sheetOffen) sheetOffen.zu(true);
  const vorher = document.activeElement;
  const w = document.createElement("div");
  w.className = "sheet-wrap" + (voll ? " voll" : "");
  w.innerHTML = `<div class="sheet-bg" data-sheet-zu></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="${id}-h" id="${id}">
      <div class="sheet-grip" aria-hidden="true"></div>
      <div class="sheet-h"><h2 id="${id}-h">${titel}</h2><button type="button" class="sheet-x" data-sheet-zu aria-label="Schliessen">${icon("x")}</button></div>
      <div class="sheet-b">${html}</div>
    </div>`;
  document.body.appendChild(w);
  const draussen = [...document.body.children].filter((el) => el !== w && !el.classList.contains("toast"));
  draussen.forEach((el) => el.setAttribute("inert", ""));
  document.documentElement.classList.add("sheet-auf");
  history.pushState({ sheet: id }, "");
  let zu = false;
  const pop = () => schliessen(true, true);
  const schliessen = (still = false, ausHistory = false) => {
    if (zu) return; zu = true;
    window.removeEventListener("popstate", pop);
    document.removeEventListener("keydown", key, true);
    draussen.forEach((el) => el.removeAttribute("inert"));
    document.documentElement.classList.remove("sheet-auf");
    if (!ausHistory && !still && history.state && history.state.sheet === id) history.back();
    sheetOffen = null;
    const weg = () => w.remove();
    if (still || reduced()) weg(); else { w.classList.remove("on"); setTimeout(weg, 260); }
    if (onClose) onClose();
    if (!still && vorher && document.contains(vorher)) vorher.focus({ preventScroll: true });
  };
  const key = (e) => {
    if (e.key === "Escape") { e.preventDefault(); schliessen(); return; }
    if (e.key !== "Tab") return;
    const f = [...w.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  };
  window.addEventListener("popstate", pop);
  document.addEventListener("keydown", key, true);
  w.addEventListener("click", (e) => { if (e.target.closest("[data-sheet-zu]")) schliessen(); });
  // nach unten wischen am Griff oder Kopf schliesst
  const kopf = w.querySelector(".sheet-grip"), s = w.querySelector(".sheet");
  let y0 = null;
  [kopf, w.querySelector(".sheet-h")].forEach((el) => {
    el.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") y0 = e.clientY; });
    el.addEventListener("pointermove", (e) => { if (y0 !== null && e.clientY - y0 > 0 && !reduced()) s.style.transform = `translateY(${e.clientY - y0}px)`; });
    el.addEventListener("pointerup", (e) => { if (y0 === null) return; const d = e.clientY - y0; y0 = null; s.style.transform = ""; if (d > 90) schliessen(); });
    el.addEventListener("pointercancel", () => { y0 = null; s.style.transform = ""; });
  });
  sheetOffen = { zu: schliessen, el: s };
  requestAnimationFrame(() => w.classList.add("on"));
  const body = w.querySelector(".sheet-b");
  if (onOpen) onOpen(body);
  setTimeout(() => { const ziel = s.querySelector("[autofocus]") || s.querySelector(".sheet-x"); ziel.focus({ preventScroll: true }); }, 30);
  return { el: s, body, zu: schliessen };
}
