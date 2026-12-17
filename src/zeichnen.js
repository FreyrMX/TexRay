/* Zeichnen direkt im Dokument (seit 0.14): Stift, Touchpad, Maus oder Finger.
 *
 * Aufbau
 * - Alle Zeichnungen eines Dokuments liegen in EINER Datei «zeichnungen.pdf» im Ordner des Dokuments:
 *   eine Seite pro Zeichnung (Vektorgrafik), dazu unsichtbar die Strichdaten zum Weiterbearbeiten.
 * - Im Text steht ein Anker: \TRzeichnungS{Nr}{x}{y} (seit pre-0.14.1). x/y (in bp) = linke obere Ecke der Zeichnung
 *   ab der linken oberen Ecke der Seite. Die Zeichnung bleibt fest an dieser Stelle der Seite; der Anker bestimmt nur,
 *   auf welcher Seite sie liegt (Wunsch von Crown: lieber fest auf der Seite als mit dem Text wandernd).
 * - Ältere Zeichnungen: \TRzeichnung{Nr}{dx}{dy}, dx/dy relativ zum Anfang des Worts (auf der Grundlinie) – wandern mit dem Text.
 * - Striche, die sich berühren, gehören zur selben Zeichnung. Eine neue Zeichnung hängt am Wort unter ihrer Mitte.
 *
 * Grundsatz für das Zeichnen: Was man sieht, wird genau so gespeichert. Ein Strich wird beim Abheben des Stifts
 * nicht neu berechnet oder «verschönert» – er endet genau dort, wo der Stift abhebt.
 */
import { WidgetType } from "@codemirror/view";
import { pdfDoc } from "./pdfthumb.js";

const BP_CM = 28.3465; // PostScript-Punkte pro cm
export const DATEI = "zeichnungen.pdf";
// Gruppen: 1 = «S» (fest auf der Seite) oder leer (am Wort, bis pre-0.14.1), 2 = Nr, 3 = x/dx, 4 = y/dy
export const ZEICHNUNG_SRC = "\\\\TRzeichnung(S?)\\{(\\d+)\\}\\{(-?\\d+(?:\\.\\d+)?)bp\\}\\{(-?\\d+(?:\\.\\d+)?)bp\\}";
export const ZEICHNUNG_LINE = "\\newcommand*\\TRzeichnung[3]{\\leavevmode\\rlap{\\hspace*{#2}\\raisebox{\\dimexpr-\\height-#3\\relax}[0pt][0pt]{\\includegraphics[page=#1]{" + DATEI + "}}}}";
/* Fest auf der Seite (seit pre-0.14.1): \TRzeichnungS{Nr}{x}{y} – x/y = linke obere Ecke ab der linken oberen Ecke der Seite.
   Der Anker im Text bestimmt nur die Seite. Seine Lage auf der Seite misst zref-savepos (zweiter Durchlauf),
   dann wird die Zeichnung um die Differenz verschoben. */
export const ZEICHNUNG_S_LINE = "\\usepackage{zref-savepos}\\newcommand*\\TRzeichnungS[3]{\\leavevmode\\zsavepos{TRz#1}\\rlap{\\hspace*{\\dimexpr#2-\\zposx{TRz#1}sp\\relax}\\raisebox{\\dimexpr\\paperheight-#3-\\zposy{TRz#1}sp-\\height\\relax}[0pt][0pt]{\\includegraphics[page=#1]{" + DATEI + "}}}}";
const FARBEN = ["#1b1b1b", "#1c3f94", "#d64545", "#2f9e7f", "#e8a317", "#8e44ad"];
const DICKEN = [0.6, 1.4, 3];
const RADIERER = 4; // Radius des Radierers in bp (etwa 1,4 mm)

/* ------------------------------------------------------------------ */
/* Daten                                                              */
/* ------------------------------------------------------------------ */
// D[id] = { w, h, s: [Strich] }  –  Strich = { c: "#rrggbb", a: Deckkraft, b: Dicke (bp), d: Druck ja/nein, pts: [x, y, p, …] }
// Koordinaten in bp, relativ zur linken oberen Ecke der Zeichnung
let D = {};
const ver = {}; // Versionszähler je Zeichnung (damit der Editor neu zeichnet)
const wartend = new Set(); // neue Zeichnungen, deren Anker gerade vermessen wird (noch nicht zeigen)
const r2 = (n) => Math.round(n * 100) / 100;
const fmt = (n) => { const v = r2(n); return Object.is(v, -0) ? "0" : String(v); };
const tick = (id) => { ver[id] = (ver[id] || 0) + 1; };

/* ------------------------------------------------------------------ */
/* Geometrie: weiche Kurven (Catmull-Rom) und Strichbreite nach Druck  */
/* ------------------------------------------------------------------ */
const breite = (s, p) => (s.d ? s.b * (0.25 + 1.5 * p) : s.b);
const P = (pts, i) => ({ x: pts[3 * i], y: pts[3 * i + 1], p: pts[3 * i + 2] });
/* Zwischenpunkte für das Teilstück i → i+1. Für das letzte Teilstück zählt nur, was schon da ist –
   darum bleibt ein fertiger Strich beim Abheben genau so, wie er beim Zeichnen zu sehen war. */
function teilstueck(pts, i, n) {
  const p0 = P(pts, Math.max(0, i - 1)), p1 = P(pts, i), p2 = P(pts, i + 1), p3 = P(pts, Math.min(n - 1, i + 2));
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const k = Math.min(10, Math.max(1, Math.ceil(len / 1.2)));
  const out = [];
  for (let j = 1; j <= k; j++) {
    const t = j / k, t2 = t * t, t3 = t2 * t;
    const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), p: p1.p + (p2.p - p1.p) * t });
  }
  return out;
}
function dicht(pts) {
  const n = pts.length / 3;
  const out = [P(pts, 0)];
  for (let i = 0; i < n - 1; i++) out.push(...teilstueck(pts, i, n));
  return out;
}
const flaeche = (q) => { let a = 0; for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; a += x1 * y2 - x2 * y1; } return a; };
/* Viereck entlang der äusseren Tangenten zweier Kreise (gleiche Drehrichtung wie die Kreise) */
function tangente(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
  if (L <= Math.abs(a.r - b.r) + 1e-6) return null;
  const th = Math.atan2(dy, dx), ph = Math.acos(Math.max(-1, Math.min(1, (a.r - b.r) / L)));
  const at = (c, w) => [c.x + c.r * Math.cos(w), c.y + c.r * Math.sin(w)];
  const q = [at(a, th + ph), at(b, th + ph), at(b, th - ph), at(a, th - ph)];
  if (flaeche(q) < 0) q.reverse();
  return q;
}
/* Strich → Form. Ohne Druck: eine Linie mit runden Enden. Mit Druck: Kreise + Verbindungsvierecke,
   alle gleich gedreht und als EINE Fläche gefüllt – so ist die Deckkraft überall gleich (keine dunkleren Stellen). */
function form(s) {
  const d = dicht(s.pts);
  if (!s.d) return { linie: true, w: s.b, d };
  const kr = d.map((q) => ({ x: q.x, y: q.y, r: breite(s, q.p) / 2 }));
  const vier = [], kreise = [];
  let wPrev = null;
  for (let i = 0; i < kr.length; i++) {
    const q = i ? tangente(kr[i - 1], kr[i]) : null;
    if (q) vier.push(q);
    // Kreise nur, wo sie sichtbar etwas beitragen: Enden, Knicke, Dickenwechsel.
    // In einer Kurve klafft aussen zwischen zwei Vierecken ein Keil (Breite ≈ Radius × Winkel). Früher galt erst ein
    // Winkel ab 0.1 als Knick: bei dicken Strichen blieben die Keile als feine weisse Linien sichtbar.
    const w = i ? Math.atan2(kr[i].y - kr[i - 1].y, kr[i].x - kr[i - 1].x) : null;
    const knick = w != null && wPrev != null && kr[i].r * Math.abs(((w - wPrev + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 0.02;
    const dick = i && Math.abs(kr[i].r - kr[i - 1].r) > 0.08 * kr[i].r;
    if (i === 0 || i === kr.length - 1 || knick || dick) kreise.push(kr[i]);
    if (w != null) wPrev = w;
  }
  return { linie: false, kreise, vier };
}
function svgPfad(f) {
  if (f.linie) return f.d.map((q, i) => (i ? "L" : "M") + fmt(q.x) + " " + fmt(q.y)).join("") + (f.d.length === 1 ? "l0.01 0" : "");
  let s = "";
  for (const c of f.kreise) { const r = fmt(c.r); s += `M${fmt(c.x + c.r)} ${fmt(c.y)}A${r} ${r} 0 1 1 ${fmt(c.x - c.r)} ${fmt(c.y)}A${r} ${r} 0 1 1 ${fmt(c.x + c.r)} ${fmt(c.y)}Z`; }
  for (const q of f.vier) s += "M" + q.map((p) => fmt(p[0]) + " " + fmt(p[1])).join("L") + "Z";
  return s;
}
const formCache = new WeakMap();
const formVon = (s) => { let f = formCache.get(s); if (!f) { f = form(s); formCache.set(s, f); } return f; };
function svgStrich(s) {
  const f = formVon(s), d = svgPfad(f);
  return f.linie
    ? `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${fmt(f.w)}" stroke-linecap="round" stroke-linejoin="round"${s.a < 1 ? ` stroke-opacity="${s.a}"` : ""}/>`
    : `<path d="${d}" fill="${s.c}"${s.a < 1 ? ` fill-opacity="${s.a}"` : ""}/>`;
}
function grenzen(s) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, pm = 0;
  for (let i = 0; i < s.pts.length; i += 3) { const x = s.pts[i], y = s.pts[i + 1]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); pm = Math.max(pm, s.pts[i + 2]); }
  const h = breite(s, s.d ? pm : 0.5) / 2 + 0.5;
  return { x0: x0 - h, y0: y0 - h, x1: x1 + h, y1: y1 + h };
}
const vereint = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const ueberlappt = (a, b, m) => a.x0 - m < b.x1 && b.x0 - m < a.x1 && a.y0 - m < b.y1 && b.y0 - m < a.y1;
function verschiebe(s, dx, dy) { for (let i = 0; i < s.pts.length; i += 3) { s.pts[i] = r2(s.pts[i] + dx); s.pts[i + 1] = r2(s.pts[i + 1] + dy); } formCache.delete(s); }
/* Trifft der Radierer (Punkt q, Radius R) diesen Strich? */
function getroffen(s, q, R) {
  const d = dicht(s.pts);
  const lim = (p) => R + breite(s, p) / 2;
  if (d.length === 1) return Math.hypot(d[0].x - q.x, d[0].y - q.y) <= lim(d[0].p);
  for (let i = 1; i < d.length; i++) {
    const a = d[i - 1], b = d[i], vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1e-9;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * vx + (q.y - a.y) * vy) / l2));
    if (Math.hypot(a.x + t * vx - q.x, a.y + t * vy - q.y) <= lim(a.p)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* zeichnungen.pdf schreiben und lesen                                 */
/* ------------------------------------------------------------------ */
const enc = new TextEncoder();
async function packen(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()); }
async function entpacken(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()); }
const rgb = (hex) => [1, 3, 5].map((i) => fmt(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");
function pdfStrich(s, h, gs) {
  const f = formVon(s), Y = (y) => fmt(h - y), X = fmt;
  const farbe = rgb(s.c);
  let o = `/${gs} gs `;
  if (f.linie) {
    o += `${farbe} RG ${fmt(f.w)} w 1 J 1 j `;
    o += f.d.map((q, i) => `${X(q.x)} ${Y(q.y)} ${i ? "l" : "m"}`).join(" ");
    if (f.d.length === 1) o += ` ${X(f.d[0].x + 0.01)} ${Y(f.d[0].y)} l`;
    return o + " S\n";
  }
  o += `${farbe} rg `;
  for (const c of f.kreise) {
    const { x, y, r } = c, k = r * 0.5523;
    o += `${X(x + r)} ${Y(y)} m ${X(x + r)} ${Y(y + k)} ${X(x + k)} ${Y(y + r)} ${X(x)} ${Y(y + r)} c ${X(x - k)} ${Y(y + r)} ${X(x - r)} ${Y(y + k)} ${X(x - r)} ${Y(y)} c ${X(x - r)} ${Y(y - k)} ${X(x - k)} ${Y(y - r)} ${X(x)} ${Y(y - r)} c ${X(x + k)} ${Y(y - r)} ${X(x + r)} ${Y(y - k)} ${X(x + r)} ${Y(y)} c h `;
  }
  for (const q of f.vier) o += `${X(q[0][0])} ${Y(q[0][1])} m ${X(q[1][0])} ${Y(q[1][1])} l ${X(q[2][0])} ${Y(q[2][1])} l ${X(q[3][0])} ${Y(q[3][1])} l h `;
  return o + "f\n";
}
async function pdfBauen(daten) {
  const ids = Object.keys(daten).map(Number).filter((n) => n > 0).sort((a, b) => a - b);
  const max = ids.length ? ids[ids.length - 1] : 0;
  const teile = [], offs = [];
  let len = 0;
  const add = (x) => { const u = typeof x === "string" ? enc.encode(x) : x; teile.push(u); len += u.length; };
  const obj = (nr, kopf, strom) => {
    offs[nr] = len;
    add(`${nr} 0 obj\n${kopf}`);
    if (strom) { add("\nstream\n"); add(strom); add("\nendstream"); }
    add("\nendobj\n");
  };
  add(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 53, 10, 37, 0xe2, 0xe3, 0xcf, 0xd3, 10])); // %PDF-1.5 + Binärzeile
  const seiteNr = (i) => 3 + 2 * (i - 1), datenNr = 3 + 2 * max;
  obj(1, `<< /Type /Catalog /Pages 2 0 R /TexRayZeichnungen ${datenNr} 0 R >>`);
  obj(2, `<< /Type /Pages /Kids [${Array.from({ length: max }, (_, i) => `${seiteNr(i + 1)} 0 R`).join(" ")}] /Count ${max} >>`);
  for (let i = 1; i <= max; i++) {
    const z = daten[i];
    const leer = !z || !z.s.length;
    const w = leer ? 1 : Math.max(1, z.w), h = leer ? 1 : Math.max(1, z.h);
    const alphas = leer ? [] : [...new Set(z.s.map((s) => s.a))];
    const gs = alphas.map((a, k) => `/G${k} << /Type /ExtGState /CA ${fmt(a)} /ca ${fmt(a)} >>`).join(" ");
    const inhalt = leer ? "" : z.s.map((s) => pdfStrich(s, h, "G" + alphas.indexOf(s.a))).join("");
    const gepackt = await packen(enc.encode(inhalt));
    obj(seiteNr(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(w)} ${fmt(h)}] /Contents ${seiteNr(i) + 1} 0 R /Resources << /ExtGState << ${gs} >> >> >>`);
    obj(seiteNr(i) + 1, `<< /Length ${gepackt.length} /Filter /FlateDecode >>`, gepackt);
  }
  const json = await packen(enc.encode(JSON.stringify({ v: 1, d: daten })));
  add("%TexRayZeichnungen\n");
  obj(datenNr, `<< /Type /TexRayZeichnungen /Length ${json.length} /Filter /FlateDecode >>`, json);
  const xref = len, n = datenNr + 1;
  let x = `xref\n0 ${n}\n0000000000 65535 f \n`;
  for (let i = 1; i < n; i++) x += String(offs[i] || 0).padStart(10, "0") + " 00000 n \n";
  add(x + `trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let p = 0;
  for (const t of teile) { out.set(t, p); p += t.length; }
  return out;
}
async function pdfLesen(bytes) {
  const txt = new TextDecoder("latin1").decode(bytes);
  const m = /%TexRayZeichnungen\n\d+ 0 obj\n<<[^>]*\/Length (\d+)[^>]*>>\nstream\n/.exec(txt);
  if (!m) return {};
  const start = m.index + m[0].length, roh = bytes.subarray(start, start + +m[1]);
  const j = JSON.parse(new TextDecoder().decode(await entpacken(roh)));
  return geprueft(j && j.d);
}
/* Zeichnungen aus der Datei prüfen: Sie kann aus einem fremden Dokument kommen, und Farbe, Deckkraft und Punkte
   landen als SVG in der Seite. Nur echte Zahlen und Farben wie #1a2b3c übernehmen. */
export function geprueft(d) {
  const out = {}, z = (x, sonst) => (typeof x === "number" && Number.isFinite(x) ? x : sonst);
  for (const id of Object.keys(d && typeof d === "object" ? d : {})) {
    const e = d[id];
    if (!/^\d+$/.test(id) || !e || typeof e !== "object") continue;
    const s = (Array.isArray(e.s) ? e.s : []).filter((s) => s && Array.isArray(s.pts) && s.pts.length >= 3 && s.pts.length % 3 === 0 && s.pts.every((n) => Number.isFinite(n)))
      .map((s) => ({ ...s, c: /^#[0-9a-f]{6}$/i.test(s.c) ? s.c : "#000000", a: Math.max(0, Math.min(1, z(s.a, 1))), b: z(s.b, 1) }));
    out[id] = { ...e, w: z(e.w, 1), h: z(e.h, 1), s };
  }
  return out;
}
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { const b = atob(s.slice(s.indexOf(",") + 1)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

/* ------------------------------------------------------------------ */
/* Anzeige im Editor                                                  */
/* ------------------------------------------------------------------ */
function svgZeichnung(z, dx, dy, seite) {
  const k = (n) => `calc(var(--cm, 37.8px) * ${(n / BP_CM).toFixed(4)})`;
  // fest auf der Seite: die Lage setzt lageAllen() (hängt davon ab, wo die Seite beginnt), bis dahin unsichtbar
  const pos = seite ? "visibility:hidden" : `left:${k(dx)};top:${k(dy)}`;
  return `<svg class="zc-svg" viewBox="0 0 ${fmt(z.w)} ${fmt(z.h)}" style="${pos};width:${k(z.w)};height:${k(z.h)}" aria-hidden="true">${z.s.map(svgStrich).join("")}</svg>`;
}
let lagePlan = 0, lageFn = null;
/* Lage aller Zeichnungen «fest auf der Seite» im nächsten Bild neu setzen */
function planeLage() { if (!lagePlan && lageFn) lagePlan = requestAnimationFrame(() => { lagePlan = 0; lageFn && lageFn(); }); }
export class ZeichnungWidget extends WidgetType {
  constructor(id, dx, dy, seite = false) { super(); this.id = id; this.dx = dx; this.dy = dy; this.seite = seite; this.v = ver[id] || 0; }
  eq(o) { return o.id === this.id && o.dx === this.dx && o.dy === this.dy && o.seite === this.seite && o.v === this.v; }
  toDOM() { const s = document.createElement("span"); s.className = "cm-zeichnung"; this.fuellen(s); return s; }
  updateDOM(dom) { this.fuellen(dom); return true; }
  fuellen(s) {
    s.dataset.id = this.id;
    if (this.seite) { s.dataset.seite = "1"; s.dataset.x = this.dx; s.dataset.y = this.dy; }
    else { delete s.dataset.seite; delete s.dataset.x; delete s.dataset.y; }
    const z = D[this.id];
    s.innerHTML = z && z.s.length && !wartend.has(this.id) ? svgZeichnung(z, this.dx, this.dy, this.seite) : "";
    if (this.seite) planeLage();
  }
  ignoreEvent() { return true; }
}

/* ------------------------------------------------------------------ */
/* Zeichen-Werkzeug                                                   */
/* ------------------------------------------------------------------ */
export function initZeichnen(o) {
  const { view, store, invoke, imgBase, tr, toast, refresh } = o;
  // Anker nur im Fliesstext, nie in Titeln/Überschriften (die wandern ins Inhaltsverzeichnis) oder Labels
  const VERBOTEN = /^(part|chapter|(sub)*section|(sub)?paragraph|caption|title|author|date|label|ref|eqref|cite\w*|url|href|footnote\w*|hyperref|include\w*|input|textcolor|color|hlc|begin|end|usepackage)\*?$/;
  function inPlainText(st, p) {
    if (!o.inPlainText(st, p)) return false;
    const t = st.doc.sliceString(Math.max(0, p - 400), p);
    let tiefe = 0;
    for (let i = t.length - 1; i >= 0; i--) {
      const c = t[i];
      if (c === "\n" && t[i - 1] === "\n") break;
      if (c === "}" && t[i - 1] !== "\\") tiefe++;
      else if (c === "{" && t[i - 1] !== "\\") {
        if (tiefe) { tiefe--; continue; }
        const m = /\\([a-zA-Z@]+\*?)\s*(\[[^\]]*\])?\s*$/.exec(t.slice(0, i));
        if (m && VERBOTEN.test(m[1])) return false;
      }
    }
    return true;
  }
  const paper = document.querySelector(".paper"), stage = document.querySelector(".stage");
  let aktiv = false, werkzeug = "stift", ziel = store.get("drawTarget", "editor");
  let farbe = store.get("drawColor", FARBEN[1]), dicke = +store.get("drawWidth", DICKEN[1]) || DICKEN[1], deckkraft = +store.get("drawAlpha", 1) || 1;
  let leiste = null, ebene = null, basis = null, geladen = Promise.resolve();
  let undo = [], speicherTimer = 0, dateiDa = false;

  /* --- Laden / Speichern --- */
  function laden() {
    basis = imgBase();
    undo = [];
    if (offen.length) { offen.length = 0; for (const l of [...schichten]) liveEnde(l); } // anderes Dokument: Angefangenes verwerfen
    if (!invoke) { tickAll(); return (geladen = Promise.resolve()); }
    D = {};
    const b = basis;
    geladen = invoke("read_image", { path: b, name: DATEI })
      .then(async (u) => { const d = await pdfLesen(unb64(u)); if (b !== basis) return; D = d; dateiDa = true; })
      .catch(() => { dateiDa = false; })
      .finally(() => { tickAll(); view.dispatch({ effects: refresh.of(null) }); });
    return geladen;
  }
  function tickAll() { for (const id of Object.keys(D)) tick(id); }
  // Speichern (baut die ganze zeichnungen.pdf) erst nach einer echten Pause, nicht zwischen zwei schnellen Strichen
  function speichernBald() { clearTimeout(speicherTimer); speicherTimer = setTimeout(speichern, 1200); }
  async function speichern() {
    clearTimeout(speicherTimer);
    const bytes = await pdfBauen(D);
    if (!invoke) { window.__zeichnungenPdf = bytes; return; }
    try {
      await invoke("save_drawings", { path: basis, data: b64(bytes) });
      if (!dateiDa) { dateiDa = true; o.onFileCreated && o.onFileCreated(); }
      o.onSaved && o.onSaved();
    } catch (e) { toast(tr("Zeichnungen konnten nicht gespeichert werden: {0}", String(e)), "err"); }
  }
  // neue Nummer: grösser als alle bekannten Zeichnungen UND alle Anker im Text (auch solche ohne Daten)
  const neueId = () => Math.max(0, ...Object.keys(D).map(Number), ...[...view.state.doc.toString().matchAll(/\\TRzeichnungS?\{(\d+)\}/g)].map((m) => +m[1])) + 1;

  /* --- Anker im Text --- */
  // Zwei Arten: \TRzeichnungS (fest auf der Seite, alle neuen Zeichnungen) und \TRzeichnung (am Wort, ältere Zeichnungen).
  // dx/dy heissen bei beiden so: linke obere Ecke – auf der Seite bzw. relativ zum Wort.
  const ankerRe = (id) => new RegExp(`\\\\TRzeichnungS?\\{${id}\\}\\{[^{}]*\\}\\{[^{}]*\\}`);
  const ankerText = (id, dx, dy, seite = true) => `\\TRzeichnung${seite ? "S" : ""}{${id}}{${fmt(dx)}bp}{${fmt(dy)}bp}`;
  function ankerFinden(id) {
    const t = view.state.doc.toString(), m = ankerRe(id).exec(t);
    return m ? { from: m.index, to: m.index + m[0].length, text: m[0], ...ankerWerte(m[0]) } : null;
  }
  function ankerWerte(text) { const m = new RegExp(ZEICHNUNG_SRC).exec(text); return m ? { seite: m[1] === "S", dx: +m[3], dy: +m[4] } : { seite: true, dx: 0, dy: 0 }; }
  function ankerSetzen(id, dx, dy, history = true) {
    const a = ankerFinden(id);
    if (!a) return;
    view.dispatch({ changes: { from: a.from, to: a.to, insert: ankerText(id, dx, dy, a.seite) }, userEvent: "input.zeichnung", annotations: history ? [] : [o.noHistory] });
  }

  /* --- Zeichnungen «fest auf der Seite» im Editor platzieren --- */
  // Die Seite bestimmt der Anker: o.seitenUrsprung(pos) liefert die linke obere Ecke dieser Seite (Bildschirm-Pixel).
  function lageAllen() {
    if (!o.seitenUrsprung) return;
    const spans = paper.querySelectorAll('.cm-zeichnung[data-seite]');
    if (!spans.length) return;
    const m = massstab(), k = m.pr.width / (paper.offsetWidth || 1) || 1;
    for (const sp of spans) {
      const svg = sp.firstElementChild;
      if (!svg) continue;
      let pos = null;
      try { pos = view.posAtDOM(sp); } catch {}
      const u = pos == null ? null : o.seitenUrsprung(pos);
      if (!u) { svg.style.visibility = "hidden"; continue; }
      const r = sp.getBoundingClientRect();
      svg.style.left = (u.left + +sp.dataset.x * m.bpPx - r.left) / k + "px";
      svg.style.top = (u.top + +sp.dataset.y * m.bpPx - r.top) / k + "px";
      svg.style.visibility = "";
    }
  }
  lageFn = lageAllen;
  /* Lage auf der Seite (bp) für einen Punkt auf dem Bildschirm, bezogen auf die Seite des Ankers an pos */
  function aufSeite(pos, m, x, y) {
    const u = o.seitenUrsprung ? o.seitenUrsprung(pos) : null;
    const left = u ? u.left : m.pr.left, top = u ? u.top : m.pr.top;
    return { x: (x - left) / m.bpPx, y: (y - top) / m.bpPx };
  }
  function ankerWeg(id) { const a = ankerFinden(id); if (a) view.dispatch({ changes: { from: a.from, to: a.to }, userEvent: "delete.zeichnung" }); return a; }
  const istWort = (c) => /[\p{L}\p{N}]/u.test(c || "");
  /* Gute Stelle für einen Anker: Anfang eines Worts im normalen Text, möglichst nahe bei pos */
  function ankerStelle(pos, cx, cy) {
    const st = view.state, doc = st.doc;
    const wortAnfang = (p) => { while (p > 0 && istWort(doc.sliceString(p - 1, p))) p--; return p; };
    // nie mitten in einen anderen Anker (z.B. vor die Zahl in «{-11.53bp}»): das zerstörte beide Anker
    const imAnker = (vor) => /\\TRzeichnung(\{[^{}]*\}?){0,3}$/.test(vor) && !/\\TRzeichnung\{[^{}]*\}\{[^{}]*\}\{[^{}]*\}$/.test(vor);
    const gut = (p) => { if (!istWort(doc.sliceString(p, p + 1)) || istWort(doc.sliceString(p - 1, p))) return false; const vor = doc.sliceString(Math.max(0, p - 60), p); return !/\\[a-zA-Z@]*$/.test(vor) && !imAnker(vor) && inPlainText(st, p); };
    const p0 = wortAnfang(pos);
    if (gut(p0) && cx == null) return p0;
    // sonst (oder zum Vergleich): das Wort mit dem kleinsten Abstand auf dem Bildschirm, zeilenweise nach aussen suchen
    // Abstand von der Mitte der Zeichnung zur Mitte des Worts (senkrecht zählt mehr: lieber dieselbe Zeile)
    const abstand = (p) => {
      const c = view.coordsAtPos(p, 1);
      if (!c) return Infinity;
      let e = p; while (e < doc.length && istWort(doc.sliceString(e, e + 1))) e++;
      const c2 = view.coordsAtPos(e, -1);
      const mitte = c2 && Math.abs(c2.top - c.top) < 4 ? (c.left + c2.right) / 2 : c.left + 20;
      const dy = Math.max(0, c.top - cy, cy - c.bottom);
      return dy * 3 + Math.abs(cx - mitte);
    };
    const L0 = doc.lineAt(pos).number;
    // Nur Wörter in einem Band von einigen Bildschirmzeilen um die Zeichnung ansehen: ein Absatz ist in LaTeX oft
    // eine einzige lange Zeile, früher wurde dann für jedes Wort des ganzen Absatzes die Lage gemessen (spürbares Stocken)
    let lo = 0, hi = doc.length;
    if (cx != null) {
      const pr = paper.getBoundingClientRect(), band = view.defaultLineHeight * 4;
      const a = view.posAtCoords({ x: pr.left + 1, y: cy - band }, false), b = view.posAtCoords({ x: pr.right - 1, y: cy + band }, false);
      if (a != null && b != null) { lo = Math.min(a, b, pos); hi = Math.max(a, b, pos); }
    }
    const suche = (lo, hi) => {
      let best = null, bestD = Infinity;
      for (let d = 0; d <= 6; d++) {
        for (const n of d ? [L0 - d, L0 + d] : [L0]) {
          if (n < 1 || n > doc.lines) continue;
          const L = doc.line(n);
          if (L.to < lo || L.from > hi) continue;
          for (let q = Math.max(L.from, lo); q < Math.min(L.to, hi + 1); q++) {
            if (!gut(q)) continue;
            const a = cx == null ? Math.abs(q - pos) : abstand(q);
            if (a < bestD) { bestD = a; best = q; }
          }
        }
        if (best != null) break;
      }
      return best;
    };
    const best = suche(lo, hi);
    return best == null && (lo > 0 || hi < doc.length) ? suche(0, doc.length) : best;
  }

  /* --- Masse: Blatt-Koordinaten in bp --- */
  function massstab() {
    const pr = paper.getBoundingClientRect(), k = pr.width / (paper.offsetWidth || 1);
    const cm = parseFloat(getComputedStyle(paper).getPropertyValue("--cm")) || 37.8;
    return { pr, bpPx: (cm * k) / BP_CM };
  }
  const nachBild = (m, cx, cy) => ({ x: (cx - m.pr.left) / m.bpPx, y: (cy - m.pr.top) / m.bpPx });
  /* sichtbare Zeichnungen mit ihrer Lage auf dem Blatt (bp) */
  function sichtbare(m) {
    lageAllen(); // Lage der Seiten-Zeichnungen frisch setzen, bevor sie gemessen wird
    const out = [];
    for (const sp of paper.querySelectorAll(".cm-zeichnung")) {
      const svg = sp.firstElementChild, id = +sp.dataset.id;
      if (!svg || !D[id]) continue;
      const r = svg.getBoundingClientRect(), a = nachBild(m, r.left, r.top);
      out.push({ id, el: svg, box: { x0: a.x, y0: a.y, x1: a.x + D[id].w, y1: a.y + D[id].h } });
    }
    return out;
  }

  /* --- Rückgängig (eigener Verlauf im Zeichenmodus) --- */
  const kopie = (z) => (z ? JSON.parse(JSON.stringify(z)) : null);
  function merken(id) { const a = ankerFinden(id); undo.push({ id, z: kopie(D[id]), anker: a ? a.text : null, pos: a ? a.from : null }); if (undo.length > 200) undo.shift(); }
  /* Strg+Z / Knopf: noch offene Striche zuerst übernehmen, dann den letzten Schritt zurücknehmen */
  async function zurueck() {
    await uebernehmenAlle();
    if (ziel === "pdf") pdfModus.rueckgaengig(); else rueckgaengig();
  }
  function rueckgaengig() {
    const u = undo.pop();
    if (!u) return;
    if (u.z) D[u.id] = u.z; else delete D[u.id];
    tick(u.id);
    const a = ankerFinden(u.id);
    if (u.anker == null) { if (a) view.dispatch({ changes: { from: a.from, to: a.to }, userEvent: "delete.zeichnung" }); }
    else if (a) view.dispatch({ changes: { from: a.from, to: a.to, insert: u.anker }, userEvent: "input.zeichnung" });
    else if (u.pos != null) view.dispatch({ changes: { from: Math.min(u.pos, view.state.doc.length), insert: u.anker }, userEvent: "input.zeichnung" });
    view.dispatch({ effects: refresh.of(null) });
    speichernBald();
  }

  /* --- Strich übernehmen (Editor) --- */
  async function uebernehmen(s) {
    const m = massstab(), g = grenzen(s);
    const nah = sichtbare(m).find((v) => ueberlappt(v.box, g, 6));
    if (nah) return anfuegen(nah.id, nah.box, s, g);
    // neue Zeichnung: Anker am Wort unter der Mitte
    const cx = m.pr.left + ((g.x0 + g.x1) / 2) * m.bpPx, cy = m.pr.top + ((g.y0 + g.y1) / 2) * m.bpPx;
    const roh = view.posAtCoords({ x: cx, y: cy }, false);
    const pos = roh == null ? null : ankerStelle(roh, cx, cy);
    if (pos == null) { toast(tr("Hier kann keine Zeichnung verankert werden – zeichne näher beim Text."), "warn"); return false; }
    const id = neueId();
    // fest auf der Seite (Wunsch von Crown): Lage ab der linken oberen Ecke der Seite, auf der das Wort steht
    const ecke = aufSeite(pos, m, m.pr.left + g.x0 * m.bpPx, m.pr.top + g.y0 * m.bpPx);
    verschiebe(s, -g.x0, -g.y0);
    D[id] = { w: r2(g.x1 - g.x0), h: r2(g.y1 - g.y0), s: [s] };
    tick(id);
    undo.push({ id, z: null, anker: null, pos: null });
    view.dispatch({ changes: { from: pos, insert: ankerText(id, ecke.x, ecke.y) }, userEvent: "input.zeichnung" });
    lageAllen();
    speichernBald();
    return true;
  }
  function anfuegen(id, box, s, g) {
    merken(id);
    const z = D[id], U = vereint(box, g), a = ankerFinden(id);
    const sx = box.x0 - U.x0, sy = box.y0 - U.y0;
    if (sx || sy) for (const t of z.s) verschiebe(t, sx, sy);
    verschiebe(s, -U.x0, -U.y0);
    z.s.push(s); z.w = r2(U.x1 - U.x0); z.h = r2(U.y1 - U.y0);
    tick(id);
    if (a && (sx || sy)) ankerSetzen(id, a.dx - sx, a.dy - sy);
    else view.dispatch({ effects: refresh.of(null) });
    speichernBald();
    return true;
  }
  /* Zeichnung nach dem Radieren eng zuschneiden (Datei bleibt klein, Anker stimmt weiter) */
  function zuschneiden(id) {
    const z = D[id];
    if (!z.s.length) { ankerWeg(id); tick(id); return; }
    let g = grenzen(z.s[0]);
    for (const t of z.s) g = vereint(g, grenzen(t));
    const a = ankerFinden(id);
    if (g.x0 || g.y0) for (const t of z.s) verschiebe(t, -g.x0, -g.y0);
    z.w = r2(g.x1 - g.x0); z.h = r2(g.y1 - g.y0);
    tick(id);
    if (a && (g.x0 || g.y0)) ankerSetzen(id, a.dx + g.x0, a.dy + g.y0);
  }
  function radieren(cx, cy) {
    const m = massstab(), R = RADIERER;
    const q = nachBild(m, cx, cy);
    let geaendert = false;
    for (const v of sichtbare(m)) {
      if (!ueberlappt(v.box, { x0: q.x, y0: q.y, x1: q.x, y1: q.y }, R)) continue;
      const z = D[v.id], lq = { x: q.x - v.box.x0, y: q.y - v.box.y0 };
      const weg = z.s.filter((s) => getroffen(s, lq, R));
      if (!weg.length) continue;
      merken(v.id);
      z.s = z.s.filter((s) => !weg.includes(s));
      zuschneiden(v.id);
      geaendert = true;
    }
    if (geaendert) { view.dispatch({ effects: refresh.of(null) }); speichernBald(); }
  }

  /* --- Live-Ebene: der Strich, der gerade gezeichnet wird --- */
  // Zwei Leinwände in einem Rahmen: «fest» bekommt die fertigen Teilstücke, «spitze» das letzte Stück und die
  // Vorhersage (wird bei jedem Punkt neu gemalt). Die Deckkraft wirkt auf den ganzen Rahmen – keine dunkleren Überlappungen.
  // Die Leinwände werden wiederverwendet (nicht bei jedem Strich neu angelegt – das kostete beim schnellen Zeichnen viel Zeit)
  // Schnelles Zeichnen: Striche kurz hintereinander kommen auf dieselbe Ebene und werden erst in einer kurzen Pause
  // ins Dokument übernommen (Anker setzen, Editor neu aufbauen). Früher geschah das nach jedem Strich sofort, und der
  // nächste Strich stockte.
  let live = null, liveVorrat = null;
  const schichten = new Set(); // sichtbare Ebenen mit noch nicht übernommenen Strichen
  function liveStart(rect, ziel2) {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
    const alpha = deckkraft < 1 ? deckkraft : 1;
    // gleiche Ebene weiterverwenden, solange Ziel, Lage und Deckkraft stimmen
    if (live && live.ziel === ziel2 && live.w === w && live.h === h && live.alpha === alpha && live.rect.left === rect.left && live.rect.top === rect.top) {
      for (const c of [live.fest, live.spitze]) c.fillStyle = c.strokeStyle = farbe;
      live.fertig = 0; live.schmutz = null;
      return live;
    }
    let v = liveVorrat;
    liveVorrat = null;
    if (!v || v.w !== w || v.h !== h) {
      const box = document.createElement("div");
      box.className = "zc-live";
      const mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; box.appendChild(c); return c.getContext("2d", { desynchronized: true }); };
      v = { box, fest: mk(), spitze: mk(), w, h };
    } else { v.fest.clearRect(0, 0, w, h); v.spitze.clearRect(0, 0, w, h); }
    Object.assign(v.box.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px", opacity: alpha < 1 ? alpha : "", display: "" });
    for (const c of [v.fest, v.spitze]) { c.fillStyle = c.strokeStyle = farbe; c.lineCap = "round"; c.lineJoin = "round"; }
    if (!v.box.isConnected) document.body.appendChild(v.box);
    live = { ...v, dpr, rect, ziel: ziel2, alpha, fertig: 0, schmutz: null };
    schichten.add(live);
    return live;
  }
  function liveEnde(l = live) {
    if (!l) return;
    if (live === l) live = null;
    schichten.delete(l);
    l.box.style.display = "none";
    if (!liveVorrat) liveVorrat = { box: l.box, fest: l.fest, spitze: l.spitze, w: l.w, h: l.h };
    else l.box.remove();
  }
  /* fertigen Strich ganz auf «fest» übertragen und die Spitze leeren (die Ebene nimmt dann den nächsten Strich auf) */
  function liveAbschliessen(s, toPx, k) {
    const L = live;
    if (!L) return;
    const n = s.pts.length / 3;
    while (L.fertig < n - 1) { const i = L.fertig; malen(L.fest, s, teilstueck(s.pts, i, n), P(s.pts, i), toPx, k); L.fertig++; }
    if (n === 1) malen(L.fest, s, [], P(s.pts, 0), toPx, k);
    if (L.schmutz) { const d = L.schmutz; L.spitze.clearRect(d[0], d[1], d[2] - d[0], d[3] - d[1]); L.schmutz = null; }
  }
  const offen = []; // gezeichnet, aber noch nicht im Dokument
  let offenTimer = 0, uebernimmt = null;
  function bald() { clearTimeout(offenTimer); offenTimer = setTimeout(() => uebernehmenAlle(), 300); }
  /* alle offenen Striche ins Dokument übernehmen; danach verschwinden die Ebenen */
  function uebernehmenAlle() {
    clearTimeout(offenTimer);
    if (uebernimmt) return uebernimmt.then(() => (offen.length ? uebernehmenAlle() : undefined));
    if (!offen.length) return Promise.resolve();
    if (strich && !strich.radierer) { bald(); return Promise.resolve(); } // Stift ist gerade unten: weiter warten
    const liste = offen.splice(0), weg = [...schichten];
    live = null; // der nächste Strich bekommt eine neue Ebene, diese bleiben bis zum Übernehmen stehen
    uebernimmt = (async () => {
      try { for (const x of liste) { try { await x.ziel.uebernehmen(x.s); } catch (e) { console.error(e); } } }
      finally {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // erst weg, wenn die Zeichnung im Dokument steht
        for (const l of weg) liveEnde(l);
        uebernimmt = null;
      }
    })();
    return uebernimmt;
  }
  /* Teilstück malen: Punkte in bp → Leinwand */
  function malen(c, s, punkte, start, toPx, k) {
    if (!s.d) {
      c.lineWidth = s.b * k;
      c.beginPath(); const a = toPx(start); c.moveTo(a[0], a[1]);
      for (const q of punkte) { const b = toPx(q); c.lineTo(b[0], b[1]); }
      if (!punkte.length) c.lineTo(a[0] + 0.01, a[1]);
      c.stroke();
      return;
    }
    let prev = { ...start, r: breite(s, start.p) / 2 };
    const kreis = (q) => { const p = toPx(q); c.moveTo(p[0] + q.r * k, p[1]); c.arc(p[0], p[1], q.r * k, 0, Math.PI * 2); };
    c.beginPath();
    kreis(prev);
    for (const q0 of punkte) {
      const q = { ...q0, r: breite(s, q0.p) / 2 };
      const t = tangente(prev, q);
      if (t) { const p = t.map((v) => toPx({ x: v[0], y: v[1] })); c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < 4; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); }
      kreis(q);
      prev = q;
    }
    c.fill();
  }
  function liveMalen(s, vorhersage, toPx, k) {
    if (!live) return;
    const n = s.pts.length / 3;
    // fertige Teilstücke (ihr Nachfolgepunkt ist bekannt): einmal auf «fest»
    while (live.fertig < n - 2) { const i = live.fertig; malen(live.fest, s, teilstueck(s.pts, i, n), P(s.pts, i), toPx, k); live.fertig++; }
    const c = live.spitze;
    // nur den Bereich der letzten Spitze löschen, nicht die ganze Leinwand (passiert bei jedem Stift-Ereignis)
    if (live.schmutz) { const d = live.schmutz; c.clearRect(d[0], d[1], d[2] - d[0], d[3] - d[1]); }
    const start = n === 1 ? P(s.pts, 0) : P(s.pts, n - 2), stueck = n === 1 ? [] : teilstueck(s.pts, n - 2, n);
    const rand = s.b * k * 1.5 + 4;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const q of [start, ...stueck, ...vorhersage]) { const p = toPx(q); box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); }
    live.schmutz = [Math.floor(box[0] - rand), Math.floor(box[1] - rand), Math.ceil(box[2] + rand), Math.ceil(box[3] + rand)];
    malen(c, s, stueck, start, toPx, k);
    // Vorhersage des Browsers: zeigt die Linie schon dort, wo der Stift gleich sein wird (wird nicht gespeichert)
    if (vorhersage.length) malen(c, s, vorhersage, P(s.pts, n - 1), toPx, k);
  }

  /* --- Eingabe --- */
  let strich = null;
  const druckVon = (e) => (e.pointerType === "pen" ? Math.max(0.05, Math.min(1, e.pressure || 0.5)) : 0.5);
  function zeigerAb(e, ziel2) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (strich && e.pointerType === "touch" && strich.typ === "touch") { // zweiter Finger: Zoomen statt Zeichnen
      strich = null;
      if (offen.length) uebernehmenAlle(); else liveEnde(); // der angefangene Strich verschwindet mit der Ebene
      return;
    }
    if (strich) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    if (werkzeug === "radierer") {
      strich = { id: e.pointerId, typ: e.pointerType, radierer: true, ziel: ziel2 };
      if (offen.length) uebernehmenAlle(); // erst übernehmen, dann kann man die Striche auch radieren
      ziel2.radieren(e.clientX, e.clientY);
      return;
    }
    clearTimeout(offenTimer);
    const m = ziel2.massstab();
    const p = druckVon(e), q = ziel2.nach(m, e.clientX, e.clientY);
    strich = { id: e.pointerId, typ: e.pointerType, m, ziel: ziel2, s: { c: farbe, a: deckkraft, b: dicke, d: e.pointerType === "pen", pts: [r2(q.x), r2(q.y), r2(p)] }, p };
    liveStart(ziel2.liveRect(), ziel2);
    const L = live;
    const toPx = (v) => [(m.pr.left + v.x * m.bpPx - L.rect.left) * L.dpr, (m.pr.top + v.y * m.bpPx - L.rect.top) * L.dpr];
    strich.toPx = toPx; strich.k = m.bpPx * L.dpr;
    liveMalen(strich.s, [], toPx, strich.k);
  }
  function punktDazu(st, x) {
    const m = st.m, q = st.ziel.nach(m, x.clientX, x.clientY), pts = st.s.pts, n = pts.length;
    const dx = q.x - pts[n - 3], dy = q.y - pts[n - 2];
    if (dx * dx + dy * dy < 0.01) return false; // < 0.1 bp: nur Zittern
    // Druck leicht glätten (nur der neue Punkt, nichts Gezeichnetes ändert sich)
    if (st.s.d) st.p += (druckVon(x) - st.p) * 0.45;
    pts.push(r2(q.x), r2(q.y), r2(st.p));
    return true;
  }
  function zeigerZug(e) {
    if (!strich || e.pointerId !== strich.id) return;
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    // Radierer nur auf normale Bewegungen (sonst lief er doppelt und bei jedem rohen Stift-Ereignis)
    if (strich.radierer) { if (e.type === "pointerrawupdate") return; for (const x of evs.length ? evs : [e]) strich.ziel.radieren(x.clientX, x.clientY); return; }
    let neu = false;
    for (const x of evs.length ? evs : [e]) neu = punktDazu(strich, x) || neu;
    const pr = (e.getPredictedEvents && e.getPredictedEvents()) || [];
    const vorh = pr.slice(0, 2).map((x) => ({ ...strich.ziel.nach(strich.m, x.clientX, x.clientY), p: strich.p }));
    if (neu || vorh.length) liveMalen(strich.s, vorh, strich.toPx, strich.k);
  }
  function zeigerAuf(e) {
    if (!strich || e.pointerId !== strich.id) return;
    const st = strich;
    strich = null;
    if (st.radierer) return;
    if (e.type === "pointerup") punktDazu(st, e);
    liveMalen(st.s, [], st.toPx, st.k); // ohne Vorhersage: genau der gespeicherte Strich
    liveAbschliessen(st.s, st.toPx, st.k);
    offen.push({ s: st.s, ziel: st.ziel });
    bald(); // übernehmen, sobald eine kurze Pause entsteht
  }
  const zugEvent = "onpointerrawupdate" in window ? "pointerrawupdate" : "pointermove";
  function verbinde(el, z) {
    el.addEventListener("pointerdown", (e) => zeigerAb(e, z));
    el.addEventListener(zugEvent, zeigerZug);
    if (zugEvent !== "pointermove") el.addEventListener("pointermove", (e) => { if (strich && strich.radierer) zeigerZug(e); });
    el.addEventListener("pointerup", zeigerAuf);
    el.addEventListener("pointercancel", zeigerAuf);
    el.addEventListener("lostpointercapture", (e) => { if (strich && e.pointerId === strich.id) zeigerAuf(e); });
  }
  const editorZiel = {
    massstab, nach: nachBild, uebernehmen, radieren,
    liveRect: () => { const r = stage.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; },
  };

  /* --- Werkzeugleiste --- */
  function leisteBauen() {
    leiste = document.createElement("div");
    leiste.className = "zc-leiste";
    leiste.setAttribute("role", "toolbar");
    leiste.innerHTML = `
      <div class="zc-griff" title="${tr("Leiste verschieben")}"></div>
      <button type="button" class="zc-wz" data-wz="stift" title="${tr("Stift (P)")}"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.5l3 3L7 16H4v-3z"/><path d="M11.5 5.5l3 3"/></svg></button>
      <button type="button" class="zc-wz" data-wz="radierer" title="${tr("Radierer (E): ganze Striche entfernen")}"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16h9"/><path d="M3.5 12.5l7-7a1.5 1.5 0 0 1 2 0l3 3a1.5 1.5 0 0 1 0 2L10 16H7z"/></svg></button>
      <div class="zc-trenn"></div>
      <div class="zc-farben">${FARBEN.map((c) => `<button type="button" class="zc-farbe" data-farbe="${c}" style="--c:${c}" title="${c}"></button>`).join("")}
        <label class="zc-farbe zc-eigen" title="${tr("Eigene Farbe")}"><input type="color" value="${farbe}"></label></div>
      <div class="zc-trenn"></div>
      <div class="zc-dicken">${DICKEN.map((d, i) => `<button type="button" class="zc-dicke" data-dicke="${d}" title="${tr(["Fein", "Mittel", "Dick"][i])}"><i style="--d:${3 + i * 3}px"></i></button>`).join("")}</div>
      <label class="zc-regler" title="${tr("Strichdicke")}"><span>${tr("Dicke")}</span><input type="range" min="0.3" max="12" step="0.1" data-r="dicke"><b data-v="dicke"></b></label>
      <label class="zc-regler" title="${tr("Deckkraft")}"><span>${tr("Deckkraft")}</span><input type="range" min="0.1" max="1" step="0.05" data-r="deck"><b data-v="deck"></b></label>
      <div class="zc-trenn"></div>
      <div class="zc-ziel" title="${tr("Wo zeichnen?")}"><button type="button" data-ziel="editor">${tr("Editor")}</button><button type="button" data-ziel="pdf">PDF</button></div>
      <button type="button" class="zc-knopf" data-a="undo" title="${tr("Rückgängig (Strg+Z)")}"><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5L3.5 8.5 7 12"/><path d="M4 8.5h7.5a4.5 4.5 0 0 1 0 9H9"/></svg></button>
      <button type="button" class="zc-knopf zc-fertig" data-a="fertig" title="${tr("Zeichnen beenden (Esc)")}">${tr("Fertig")}</button>`;
    document.body.appendChild(leiste);
    leiste.addEventListener("mousedown", (e) => { if (!e.target.closest("input")) e.preventDefault(); });
    leiste.querySelectorAll("[data-wz]").forEach((b) => (b.onclick = () => setWerkzeug(b.dataset.wz)));
    leiste.querySelectorAll("[data-farbe]").forEach((b) => (b.onclick = () => setFarbe(b.dataset.farbe)));
    leiste.querySelector(".zc-eigen input").oninput = (e) => setFarbe(e.target.value);
    leiste.querySelectorAll("[data-dicke]").forEach((b) => (b.onclick = () => setDicke(+b.dataset.dicke)));
    leiste.querySelector('[data-r="dicke"]').oninput = (e) => setDicke(+e.target.value);
    leiste.querySelector('[data-r="deck"]').oninput = (e) => setDeck(+e.target.value);
    leiste.querySelectorAll("[data-ziel]").forEach((b) => (b.onclick = () => setZiel(b.dataset.ziel)));
    leiste.querySelector('[data-a="undo"]').onclick = zurueck;
    leiste.querySelector('[data-a="fertig"]').onclick = aus;
    // Leiste mit dem Griff verschieben
    const griff = leiste.querySelector(".zc-griff");
    griff.addEventListener("pointerdown", (e) => {
      e.preventDefault(); griff.setPointerCapture(e.pointerId);
      const r = leiste.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
      const mv = (ev) => { leiste.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, ev.clientX - ox)) + "px"; leiste.style.top = Math.max(4, Math.min(innerHeight - r.height - 4, ev.clientY - oy)) + "px"; leiste.style.right = "auto"; };
      const up = () => { griff.removeEventListener("pointermove", mv); griff.removeEventListener("pointerup", up); store.set("drawBarPos", [parseInt(leiste.style.left), parseInt(leiste.style.top)]); };
      griff.addEventListener("pointermove", mv); griff.addEventListener("pointerup", up);
    });
    zeigeWerte();
  }
  function zeigeWerte() {
    if (!leiste) return;
    leiste.querySelectorAll("[data-wz]").forEach((b) => b.classList.toggle("on", b.dataset.wz === werkzeug));
    // Mit dem Radierer ist keine Farbe/Dicke aktiv (ein Klick darauf wechselt zurück zum Stift)
    const stift = werkzeug !== "radierer";
    leiste.querySelectorAll("[data-farbe]").forEach((b) => b.classList.toggle("on", stift && b.dataset.farbe.toLowerCase() === farbe.toLowerCase()));
    const eigen = leiste.querySelector(".zc-eigen");
    eigen.classList.toggle("on", stift && !FARBEN.some((c) => c.toLowerCase() === farbe.toLowerCase()));
    eigen.style.setProperty("--c", farbe);
    leiste.querySelectorAll("[data-dicke]").forEach((b) => b.classList.toggle("on", stift && Math.abs(+b.dataset.dicke - dicke) < 0.05));
    leiste.querySelector('[data-r="dicke"]').value = dicke;
    leiste.querySelector('[data-v="dicke"]').textContent = (Math.round(dicke * 10) / 10).toLocaleString() + " pt";
    leiste.querySelector('[data-r="deck"]').value = deckkraft;
    leiste.querySelector('[data-v="deck"]').textContent = Math.round(deckkraft * 100) + " %";
    leiste.querySelectorAll("[data-ziel]").forEach((b) => b.classList.toggle("on", b.dataset.ziel === ziel));
    leiste.style.setProperty("--c", farbe);
    document.body.classList.toggle("zc-radiert", werkzeug === "radierer");
  }
  function setWerkzeug(w) { werkzeug = w; zeigeWerte(); }
  function setFarbe(c) { farbe = c; store.set("drawColor", c); if (werkzeug === "radierer") werkzeug = "stift"; zeigeWerte(); }
  function setDicke(d) { dicke = Math.max(0.3, Math.min(12, d)); store.set("drawWidth", dicke); if (werkzeug === "radierer") werkzeug = "stift"; zeigeWerte(); }
  function setDeck(a) { deckkraft = Math.max(0.1, Math.min(1, a)); store.set("drawAlpha", deckkraft); zeigeWerte(); }
  function setZiel(z) {
    if (z === ziel && aktiv) return;
    if (offen.length || uebernimmt) { uebernehmenAlle().then(() => setZiel(z)); return; }
    if (ziel === "pdf") pdfModus.aus();
    ziel = z; store.set("drawTarget", z);
    zeigeWerte();
    if (aktiv) { ebeneSetzen(); if (z === "pdf") pdfModus.an(); }
  }
  function ebeneSetzen() {
    if (ziel === "editor") {
      if (!ebene) { ebene = document.createElement("div"); ebene.className = "zc-ebene"; paper.appendChild(ebene); verbinde(ebene, editorZiel); }
    } else if (ebene) { ebene.remove(); ebene = null; }
  }
  function taste(e) {
    const el = e.target instanceof Element ? e.target : null;
    if (!aktiv || (el && el.closest("input, textarea, select") )) return;
    if (e.key === "Escape") { e.preventDefault(); aus(); }
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") { e.preventDefault(); e.stopPropagation(); zurueck(); }
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "e") { e.preventDefault(); setWerkzeug("radierer"); }
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "p") { e.preventDefault(); setWerkzeug("stift"); }
  }
  async function an() {
    if (aktiv) return;
    await geladen;
    aktiv = true;
    if (!leiste) leisteBauen();
    leiste.hidden = false;
    const pos = store.get("drawBarPos", null);
    if (pos) { leiste.style.left = Math.min(innerWidth - 80, pos[0]) + "px"; leiste.style.top = Math.min(innerHeight - 120, pos[1]) + "px"; leiste.style.right = "auto"; }
    document.body.classList.add("zc-an");
    document.addEventListener("keydown", taste, true);
    ebeneSetzen();
    if (ziel === "pdf") pdfModus.an();
    zeigeWerte();
    o.onToggle && o.onToggle(true);
  }
  function aus() {
    if (!aktiv) return;
    if (offen.length || uebernimmt) { strich = null; uebernehmenAlle().then(aus); return; } // zuerst die letzten Striche übernehmen
    aktiv = false; strich = null;
    for (const l of [...schichten]) liveEnde(l);
    if (leiste) leiste.hidden = true;
    if (ebene) { ebene.remove(); ebene = null; }
    pdfModus.aus();
    document.body.classList.remove("zc-an", "zc-radiert");
    document.removeEventListener("keydown", taste, true);
    if (speicherTimer) speichern();
    o.onToggle && o.onToggle(false);
    view.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Zeichnen auf der PDF-Vorschau: exakt, weil man auf der fertigen Seite */
  /* zeichnet. Der Anker kommt an das Wort, das im PDF unter der Zeichnung */
  /* liegt (Zeile über SyncTeX, Wort über den Text des PDFs).              */
  /* ------------------------------------------------------------------ */
  const pdfModus = (() => {
    let box = null, doc = null, seiten = [], skala = 1, sitzung = [], undoP = [], neuTimer = 0, bauen = 0;
    const pane = () => document.querySelector(".pdfpane");
    async function an() {
      o.showPdf && o.showPdf();
      const p = pane();
      if (!p) return;
      box = document.createElement("div");
      box.className = "zc-pdf";
      box.innerHTML = `<div class="zc-pdf-msg">${tr("PDF wird geladen …")}</div>`;
      p.appendChild(box);
      p.classList.add("zc-pdf-an");
      box.addEventListener("wheel", (e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        skala = Math.min(4, Math.max(0.4, skala * Math.exp(-(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * 0.0025)));
        clearTimeout(bauen); bauen = setTimeout(() => zeigen(true), 120);
      }, { passive: false });
      await neu();
    }
    function aus() {
      clearTimeout(neuTimer);
      if (box) { box.remove(); box = null; }
      pane()?.classList.remove("zc-pdf-an");
      if (doc) { doc.destroy(); doc = null; }
      seiten = [];
      if (sitzung.length && o.compile) o.compile(); // gezeichnete Striche ins PDF übernehmen
      sitzung = []; undoP = [];
    }
    /* PDF (neu) laden. Mehrere Aufrufe können sich überholen (z.B. Erstellen fertig → pdfNeu, während der erste
       Aufruf noch auf das Erstellen wartet): nur der neueste zählt, ältere hören still auf. Früher zerstörte ein
       älterer Aufruf das Dokument des neueren, und «PDF wird erstellt …» blieb stehen. */
    let neuGen = 0;
    async function neu() {
      if (!box) return;
      const my = ++neuGen, alt = () => my !== neuGen || !box;
      const meldung = (t) => { if (box) box.innerHTML = `<div class="zc-pdf-msg">${t}</div>`; };
      try {
        let bytes = o.pdfBytes ? await o.pdfBytes() : null;
        if (alt()) return;
        if (!bytes && o.compile) {
          meldung(tr("PDF wird erstellt …"));
          await o.compile(); // läuft schon ein Erstellen, kommt compile sofort zurück: dann darauf warten
          while (o.busy && o.busy()) { await new Promise((r) => setTimeout(r, 300)); if (alt()) return; }
          if (alt()) return;
          bytes = o.pdfBytes ? await o.pdfBytes() : null;
          if (alt()) return;
        }
        if (!bytes) { meldung(tr("Noch kein PDF – erstelle zuerst ein PDF.")); return; }
        // nie ewig warten: hängt das Laden, nach 15 s eine Meldung
        const d = await Promise.race([pdfDoc(bytes), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000))]);
        if (alt()) { d.destroy(); return; }
        if (doc) doc.destroy();
        doc = d;
        await zeigen(false);
      } catch (e) {
        if (alt()) return;
        console.error("Zeichnen auf dem PDF:", e);
        doc = null;
        meldung(tr("Das PDF konnte nicht zum Zeichnen geladen werden. Schalte das Zeichnen aus und wieder ein."));
      }
    }
    async function zeigen(behalten) {
      if (!box || !doc) return;
      const st = box.scrollTop / Math.max(1, box.scrollHeight);
      box.replaceChildren();
      seiten = [];
      const breiteBox = box.clientWidth - 24;
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        const sk = (breiteBox / vp1.width) * skala;
        const el = document.createElement("div");
        el.className = "zc-seite";
        el.style.width = vp1.width * sk + "px"; el.style.height = vp1.height * sk + "px";
        const cv = document.createElement("canvas"), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", `0 0 ${vp1.width} ${vp1.height}`); svg.classList.add("zc-sitzung");
        el.append(cv, svg);
        box.appendChild(el);
        const s = { nr: i, page, el, cv, svg, sk, vp1, gerendert: false, text: null };
        seiten.push(s);
        verbinde(el, seitenZiel(s));
      }
      if (behalten) box.scrollTop = st * box.scrollHeight;
      sitzungZeigen();
      sichtbarRendern();
      box.onscroll = () => { clearTimeout(box._t); box._t = setTimeout(sichtbarRendern, 60); };
    }
    async function sichtbarRendern() {
      if (!box) return;
      const r = box.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      for (const s of seiten) {
        const er = s.el.getBoundingClientRect();
        if (s.gerendert || er.bottom < r.top - 400 || er.top > r.bottom + 400) continue;
        s.gerendert = true;
        const vp = s.page.getViewport({ scale: s.sk * dpr });
        s.cv.width = Math.ceil(vp.width); s.cv.height = Math.ceil(vp.height);
        await s.page.render({ canvasContext: s.cv.getContext("2d"), viewport: vp }).promise.catch(() => {});
      }
    }
    function sitzungZeigen() {
      for (const s of seiten) s.svg.innerHTML = sitzung.filter((z) => z.seite === s.nr && D[z.id] && !z.imPdf).map((z) => `<g transform="translate(${fmt(z.box.x0)} ${fmt(z.box.y0)})">${D[z.id].s.map(svgStrich).join("")}</g>`).join("");
    }
    function seitenZiel(s) {
      return {
        massstab: () => ({ pr: s.el.getBoundingClientRect(), bpPx: s.el.getBoundingClientRect().width / s.vp1.width }),
        nach: nachBild,
        liveRect: () => { const r = box.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; },
        uebernehmen: (st) => uebernehmenPdf(s, st),
        radieren: (cx, cy) => radierenPdf(s, cx, cy),
      };
    }
    /* Wort im PDF unter (x, y): Text der Seite, Lage der Wörter über die Breite der Zeichen */
    const messer = document.createElement("canvas").getContext("2d");
    async function wortBei(s, x, y) {
      if (!s.text) s.text = await s.page.getTextContent();
      let best = null;
      for (const it of s.text.items) {
        if (!it.str || !it.str.trim()) continue;
        const [, , c, d, e, f] = it.transform;
        const fs = Math.hypot(c, d) || 10;
        const [X, Y] = s.vp1.convertToViewportPoint(e, f);
        const box2 = { x0: X, x1: X + it.width, y0: Y - fs * 0.75, y1: Y + fs * 0.25 };
        const dist = Math.max(0, box2.x0 - x, x - box2.x1) + Math.max(0, box2.y0 - y, y - box2.y1) * 2;
        if (!best || dist < best.dist) best = { it, X, Y, fs, dist };
      }
      if (!best) return null;
      const { it, X, Y } = best;
      messer.font = `100px "CMU Serif", "Latin Modern Roman", serif`;
      const ganz = messer.measureText(it.str).width || 1;
      const xAt = (i) => X + (messer.measureText(it.str.slice(0, i)).width / ganz) * it.width;
      const woerter = [...it.str.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu)].map((m) => ({ w: m[0].replace(/[.-]+$/, ""), i: m.index, x: xAt(m.index), x1: xAt(m.index + m[0].length) }));
      const brauchbar = woerter.filter((w) => w.w.length >= 2 && !/-$/.test(it.str.slice(w.i, w.i + w.w.length + 1)));
      const liste = brauchbar.length ? brauchbar : woerter;
      if (!liste.length) return null;
      let k = 0, kd = Infinity;
      liste.forEach((w, i) => { const d2 = Math.max(0, w.x - x, x - w.x1); if (d2 < kd) { kd = d2; k = i; } });
      const w = liste[k];
      return { wort: w.w, vor: (woerter[woerter.indexOf(w) - 1] || {}).w || "", nach: (woerter[woerter.indexOf(w) + 1] || {}).w || "", x: w.x, y: Y };
    }
    /* passende Stelle im Text: dasselbe Wort, möglichst mit denselben Nachbarn, nahe der Zeile aus SyncTeX */
    function stelleImText(w, zeile) {
      const doc2 = view.state.doc, text = doc2.toString();
      const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(w.wort)}(?![\\p{L}\\p{N}])`, "gu");
      let best = null;
      for (const m of text.matchAll(re)) {
        const pos = m.index;
        if (!inPlainText(view.state, pos)) continue;
        const vorher = text.slice(Math.max(0, pos - 80), pos), nachher = text.slice(pos + w.wort.length, pos + w.wort.length + 80);
        let score = 0;
        if (w.vor && new RegExp(`${esc(w.vor)}[^\\p{L}\\p{N}]*$`, "u").test(vorher.replace(/\\[a-zA-Z]+\*?(\{|\s*)/g, " ").replace(/[{}]/g, ""))) score += 3;
        if (w.nach && new RegExp(`^[^\\p{L}\\p{N}]*${esc(w.nach)}`, "u").test(nachher.replace(/\\[a-zA-Z]+\*?(\{|\s*)/g, " ").replace(/[{}]/g, ""))) score += 3;
        if (zeile) score -= Math.min(6, Math.abs(doc2.lineAt(pos).number - zeile) * 0.5);
        if (!best || score > best.score) best = { pos, score };
      }
      return best ? best.pos : null;
    }
    async function uebernehmenPdf(s, st) {
      const g = grenzen(st);
      // an eine Zeichnung aus dieser Sitzung auf derselben Seite anhängen, wenn sie sich berühren
      const nah = sitzung.find((z) => z.seite === s.nr && D[z.id] && ueberlappt(z.box, g, 6));
      if (nah) {
        undoP.push({ id: nah.id, z: kopie(D[nah.id]), box: { ...nah.box }, anker: ankerFinden(nah.id)?.text ?? null });
        const z = D[nah.id], U = vereint(nah.box, g), a = ankerFinden(nah.id);
        const sx = nah.box.x0 - U.x0, sy = nah.box.y0 - U.y0;
        if (sx || sy) for (const t of z.s) verschiebe(t, sx, sy);
        verschiebe(st, -U.x0, -U.y0);
        z.s.push(st); z.w = r2(U.x1 - U.x0); z.h = r2(U.y1 - U.y0); nah.box = U; nah.imPdf = false;
        tick(nah.id);
        if (a && (sx || sy)) ankerSetzen(nah.id, a.dx - sx, a.dy - sy); else view.dispatch({ effects: refresh.of(null) });
        return fertig();
      }
      const w = await wortBei(s, (g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2);
      if (!w) { toast(tr("Hier liegt kein Text, an dem die Zeichnung hängen könnte."), "warn"); return; }
      let zeile = null;
      try {
        const z = await invoke("synctex_line", { pdfPath: o.pdfPath(), page: s.nr, x: w.x, y: w.y });
        if (z) zeile = z - (o.bodyLine ? o.bodyLine() : 1) + 1;
      } catch {}
      const pos = stelleImText(w, zeile);
      if (pos == null) { toast(tr("Die Stelle im Text wurde nicht gefunden – zeichne im Editor."), "warn"); return; }
      const id = neueId();
      verschiebe(st, -g.x0, -g.y0);
      D[id] = { w: r2(g.x1 - g.x0), h: r2(g.y1 - g.y0), s: [st] };
      tick(id);
      sitzung.push({ id, seite: s.nr, box: g });
      undoP.push({ id, z: null, box: null, anker: null });
      // fest auf der Seite: genau dort, wo auf der PDF-Seite gezeichnet wurde (der Anker bestimmt nur die Seite)
      view.dispatch({ changes: { from: pos, insert: ankerText(id, g.x0, g.y0) }, userEvent: "input.zeichnung" });
      fertig();
    }
    function fertig() {
      sitzungZeigen();
      speichernBald();
      // nach einer kurzen Pause das PDF neu erstellen, damit die Zeichnung auch dort fest drin ist
      clearTimeout(neuTimer);
      neuTimer = setTimeout(() => { if (box && o.compile) o.compile(); }, 2500);
    }
    function radierenPdf(s, cx, cy) {
      const m = { pr: s.el.getBoundingClientRect(), bpPx: s.el.getBoundingClientRect().width / s.vp1.width };
      const q = nachBild(m, cx, cy), R = RADIERER;
      let geaendert = false;
      for (const z of sitzung) {
        if (z.seite !== s.nr || !D[z.id] || !ueberlappt(z.box, { x0: q.x, y0: q.y, x1: q.x, y1: q.y }, R)) continue;
        const d = D[z.id], lq = { x: q.x - z.box.x0, y: q.y - z.box.y0 };
        const weg = d.s.filter((t) => getroffen(t, lq, R));
        if (!weg.length) continue;
        undoP.push({ id: z.id, z: kopie(d), box: { ...z.box }, anker: ankerFinden(z.id)?.text ?? null });
        d.s = d.s.filter((t) => !weg.includes(t));
        if (!d.s.length) { ankerWeg(z.id); tick(z.id); }
        else { tick(z.id); view.dispatch({ effects: refresh.of(null) }); }
        geaendert = true;
      }
      if (!geaendert && !radierenPdf.hinweis) { radierenPdf.hinweis = true; toast(tr("Auf dem PDF lassen sich nur Striche radieren, die du gerade gezeichnet hast. Ältere Zeichnungen radierst du im Editor."), "info"); }
      if (geaendert) fertig();
    }
    function rueckgaengig() {
      const u = undoP.pop();
      if (!u) return;
      const z = sitzung.find((x) => x.id === u.id);
      if (u.z) { D[u.id] = u.z; if (z && u.box) z.box = u.box; } else { delete D[u.id]; sitzung = sitzung.filter((x) => x.id !== u.id); }
      tick(u.id);
      const a = ankerFinden(u.id);
      if (u.anker == null) { if (a) view.dispatch({ changes: { from: a.from, to: a.to }, userEvent: "delete.zeichnung" }); }
      else if (a) view.dispatch({ changes: { from: a.from, to: a.to, insert: u.anker }, userEvent: "input.zeichnung" });
      view.dispatch({ effects: refresh.of(null) });
      fertig();
    }
    /* neues PDF fertig: Seiten neu zeichnen, die Striche dieser Sitzung stehen jetzt im PDF selbst */
    function pdfNeu() { if (!box) return; for (const z of sitzung) z.imPdf = true; neu(); }
    return { an, aus, rueckgaengig, pdfNeu };
  })();

  return {
    laden, an, aus,
    toggle: () => (aktiv ? aus() : an()),
    get aktiv() { return aktiv; },
    widget: (id, dx, dy, seite) => new ZeichnungWidget(id, dx, dy, seite),
    lage: planeLage,
    pdfNeu: () => pdfModus.pdfNeu(),
    speichernJetzt: () => (speicherTimer ? speichern() : null),
    // für Tests
    _daten: () => D, _pdfBauen: pdfBauen, _pdfLesen: pdfLesen, _form: form, _pdfDoc: pdfDoc,
  };
}
