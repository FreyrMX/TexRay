/* Kopf- und Fusszeilen, Seitenzahlen: Einstellungen in meta.page.hf, daraus fancyhdr-Code für die Präambel.
 * Der erzeugte Code steht in EINER Präambelzeile mit dem Kommentar "% TexRay-KF {json}" am Ende –
 * so lässt sich die Datei wieder einlesen und im Fenster bearbeiten. */
import { tr, getLang } from "./i18n.js";

export const SLOTS = ["hl", "hc", "hr", "fl", "fc", "fr"];
const TOKENS = ["titel", "autor", "datum", "kapitel", "seite", "seiten", "logo"];
const TOKEN_NAMES = {
  de: { titel: "Titel", autor: "Autor", datum: "Datum", kapitel: "Kapitel", seite: "Seite", seiten: "Seiten", logo: "Logo" },
  en: { titel: "Title", autor: "Author", datum: "Date", kapitel: "Chapter", seite: "Page", seiten: "Pages", logo: "Logo" },
};
const tokName = (k) => (TOKEN_NAMES[getLang()] || TOKEN_NAMES.en)[k];
/* gespeichert wird {seite}; angezeigt in der Sprache der Oberfläche, z.B. {Seite} / {Page} */
export function toDisplay(s) { return String(s || "").replace(/\{(\w+)\}/g, (m, k) => (TOKENS.includes(k) ? "{" + tokName(k) + "}" : m)); }
export function fromDisplay(s) {
  return String(s || "").replace(/\{([^{}]+)\}/g, (m, n) => {
    const low = n.trim().toLowerCase();
    for (const L of Object.values(TOKEN_NAMES)) for (const [k, v] of Object.entries(L)) if (v.toLowerCase() === low) return "{" + k + "}";
    return m;
  });
}

export const HF_DEFAULT = () => ({
  kopf: ["", "", ""], fuss: ["", "", ""], erste: "gleich", ersteKopf: ["", "", ""], ersteFuss: ["", "", ""],
  linieKopf: false, linieFuss: false,
  stil: { gr: "small", art: "", farbe: "" },
  nr: { pos: "fc", fmt: "n", ab: 1, gr: "normalsize", art: "", farbe: "" },
  logo: null,
});
export function normHf(h) {
  const d = HF_DEFAULT();
  if (!h || typeof h !== "object") return null;
  const arr = (a) => (Array.isArray(a) ? [0, 1, 2].map((i) => String(a[i] || "").slice(0, 200)) : ["", "", ""]);
  return {
    kopf: arr(h.kopf), fuss: arr(h.fuss), erste: ["gleich", "eigen", "leer"].includes(h.erste) ? h.erste : "gleich",
    ersteKopf: arr(h.ersteKopf), ersteFuss: arr(h.ersteFuss), linieKopf: !!h.linieKopf, linieFuss: !!h.linieFuss,
    stil: { ...d.stil, ...(h.stil || {}) }, nr: { ...d.nr, ...(h.nr || {}), ab: Math.max(1, Math.min(999, parseInt(h.nr?.ab, 10) || 1)) },
    logo: h.logo && h.logo.name ? { name: String(h.logo.name), h: Math.max(0.3, Math.min(5, +h.logo.h || 1)) } : null,
  };
}

/* ------------------------------------------------------------------ LaTeX */
const SIZE_CMD = { tiny: "\\scriptsize", footnotesize: "\\footnotesize", small: "\\small", normalsize: "\\normalsize", large: "\\large" };
const ART_CMD = { "": "", it: "\\itshape", bf: "\\bfseries", sc: "\\scshape", bfit: "\\bfseries\\itshape" };
const hex = (c) => (/^#[0-9a-fA-F]{6}$/.test(c || "") && c.toLowerCase() !== "#000000" ? c.slice(1).toUpperCase() : "");
function stilCmd(s) {
  const c = (SIZE_CMD[s.gr] || "") + (ART_CMD[s.art] || "") + (hex(s.farbe) ? `\\color[HTML]{${hex(s.farbe)}}` : "");
  return c ? c + "\\relax " : "";
}
function escTex(t) {
  return t.replace(/[\\{}$&#%_^~]/g, (c) => ({ "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", $: "\\$", "&": "\\&", "#": "\\#", "%": "\\%", _: "\\_", "^": "\\^{}", "~": "\\~{}" })[c]);
}
function feldTex(s, hf) {
  const out = [];
  let last = 0;
  for (const m of String(s || "").matchAll(/\{(\w+)\}/g)) {
    if (!TOKENS.includes(m[1])) continue;
    out.push(escTex(s.slice(last, m.index)));
    last = m.index + m[0].length;
    const k = m[1];
    if (k === "titel") out.push("{\\TRflat\\TRtitel}");
    else if (k === "autor") out.push("{\\TRflat\\def\\and{\\unskip, }\\TRautor}");
    else if (k === "datum") out.push("\\TRdatum");
    else if (k === "kapitel") out.push("{\\TRnocaps\\TRkap}");
    else if (k === "seite") out.push("\\TRn");
    else if (k === "seiten") out.push("\\TRm");
    else if (k === "logo" && hf.logo) out.push(`\\includegraphics[height=${hf.logo.h}cm]{${hf.logo.name}}`);
  }
  out.push(escTex(String(s || "").slice(last)));
  return out.join("");
}
export function nrText(fmt, n, m, lang) {
  const en = lang === "en";
  if (fmt === "seite") return (en ? "Page " : "Seite ") + n;
  if (fmt === "nm") return n + " / " + m;
  if (fmt === "seitenm") return en ? `Page ${n} of ${m}` : `Seite ${n} von ${m}`;
  return String(n);
}
/* Platz für eine Kopfzeile mit Logo: mindestens 5 mm bis zum Blattrand. Reicht der Seitenrand nicht, rückt die Kopfzeile näher
   an den Text (bis 8 pt) und dann der Text nach unten. hfLine setzt dasselbe in LaTeX um. -> { oben: cm, abstand: pt } */
const CM = 28.4528, KOPF_FREI = 0.5, KOPF_MIN = 8, KOPF_STD = 25;
const hatLogo = (hf) => !!hf && !!hf.logo && /\{logo\}/.test([...hf.kopf, ...hf.ersteKopf].join(" "));
const kopfHoehe = (hf) => Math.max(15, hatLogo(hf) ? Math.ceil(hf.logo.h * CM + 6) : 0);
export function kopfPlatz(hfRaw, obenCm) {
  const hf = normHf(hfRaw);
  if (!hatLogo(hf)) return { oben: obenCm, abstand: KOPF_STD };
  const hh = kopfHoehe(hf), frei = KOPF_FREI * CM;
  const abstand = Math.max(KOPF_MIN, Math.min(KOPF_STD, obenCm * CM - hh - frei));
  return { oben: Math.max(obenCm, (hh + abstand + frei) / CM), abstand };
}
/* Präambelzeile (oder null) */
export function hfLine(hfRaw, lang, extraPkgs) {
  const hf = normHf(hfRaw);
  if (!hf || extraPkgs.has("fancyhdr")) return null;
  const ab = hf.nr.ab;
  const nrFmt = nrText(hf.nr.fmt, "\\TRn", "\\TRm", lang).replace(/ /g, "~").replace("~/~", "\\,/\\,");
  const brauchtLogo = !!hf.logo && /\{logo\}/.test([...hf.kopf, ...hf.fuss, ...hf.ersteKopf, ...hf.ersteFuss].join(" "));
  const parts = ["\\usepackage{fancyhdr}"];
  if (!extraPkgs.has("xcolor") && (hex(hf.stil.farbe) || hex(hf.nr.farbe))) parts.push("\\usepackage{xcolor}");
  if (brauchtLogo) parts.push("\\usepackage{graphicx}");
  parts.push("\\makeatletter",
    // Kopfzeile: nur die erste Zeile des Titels (ohne Untertitel nach \\\\)
    "\\def\\TR@first#1\\\\#2\\TR@end{\\def\\TRtitel{#1}}",
    "\\AtBeginDocument{\\expandafter\\TR@first\\@title\\\\\\TR@end\\let\\TRautor\\@author\\let\\TRdatum\\@date}",
    "\\providecommand\\TRletzte{1}",
    // Kapitel in der Kopfzeile wie geschrieben: biblatex, Inhaltsverzeichnis & Co. setzen sonst «LITERATUR» in Grossbuchstaben
    "\\AtBeginDocument{\\let\\TR@mb\\markboth\\def\\markboth#1#2{\\begingroup\\let\\MakeUppercase\\@firstofone\\TR@mb{#1}{#2}\\endgroup}\\let\\TR@mr\\markright\\def\\markright#1{\\begingroup\\let\\MakeUppercase\\@firstofone\\TR@mr{#1}\\endgroup}}",
    "\\def\\TRnocaps{\\let\\MakeUppercase\\@firstofone\\let\\MakeMarkcase\\@firstofone\\expandafter\\let\\csname MakeUppercase \\endcsname\\@firstofone\\expandafter\\let\\csname MakeMarkcase \\endcsname\\@firstofone}",
    // Titel/Autor einzeilig: \\ (auch \\[4pt]) wird zum Leerzeichen, Grössenbefehle wirken nicht
    "\\def\\TRflat{\\def\\\\{\\@ifstar\\TR@nl\\TR@nl}\\def\\TR@nl{\\@ifnextchar[\\TR@nlo{\\space}}\\def\\TR@nlo[##1]{\\space}\\let\\large\\relax\\let\\Large\\relax\\let\\LARGE\\relax\\let\\huge\\relax\\let\\Huge\\relax\\let\\small\\relax\\let\\footnotesize\\relax\\let\\normalsize\\relax\\let\\bfseries\\relax\\let\\newline\\space}",
    "\\AtEndDocument{\\clearpage\\immediate\\write\\@auxout{\\string\\gdef\\string\\TRletzte{\\the\\numexpr\\value{page}-1\\relax}}}",
    `\\newcommand\\TRn{\\the\\numexpr\\value{page}-${ab - 1}\\relax}`,
    `\\newcommand\\TRm{\\the\\numexpr\\TRletzte-${ab - 1}\\relax}`,
    `\\newcommand\\TRnr{\\ifnum\\value{page}<${ab}\\relax\\else{${stilCmd(hf.nr)}${nrFmt}}\\fi}`,
    `\\newcommand\\TRkf{${stilCmd(hf.stil)}}`,
    "\\@ifundefined{chapter}{\\renewcommand\\sectionmark[1]{\\markright{\\ifnum\\c@secnumdepth>\\z@\\thesection\\quad\\fi#1}}\\renewcommand\\subsectionmark[1]{}\\renewcommand\\subsubsectionmark[1]{}\\def\\TRkap{\\rightmark}}{\\renewcommand\\chaptermark[1]{\\markboth{#1}{}}\\def\\TRkap{\\leftmark}}",
    "\\makeatother");
  // Kopfzeile mit Logo: genug Höhe reservieren, der Text bleibt an derselben Stelle
  const hh = kopfHoehe(hf);
  parts.push(`\\ifdim\\headheight<${hh}pt\\addtolength{\\topmargin}{-\\dimexpr${hh}pt-\\headheight\\relax}\\setlength{\\headheight}{${hh}pt}\\fi`);
  // Logo nicht über den Blattrand hinaus (siehe kopfPlatz); erst bei \begin{document}, weil geometry die Masse dort festlegt
  if (hatLogo(hf)) parts.push("\\makeatletter\\AtBeginDocument{\\@tempdima\\dimexpr" + KOPF_FREI + "cm-1in-\\topmargin\\relax\\ifdim\\@tempdima>\\z@"
    + "\\@tempdimb\\dimexpr\\headsep-" + KOPF_MIN + "pt\\relax\\ifdim\\@tempdimb>\\@tempdima\\@tempdimb\\@tempdima\\fi\\ifdim\\@tempdimb<\\z@\\@tempdimb\\z@\\fi"
    + "\\global\\advance\\headsep-\\@tempdimb\\global\\advance\\topmargin\\@tempdima\\advance\\@tempdima-\\@tempdimb"
    + "\\global\\advance\\textheight-\\@tempdima\\global\\@colht\\textheight\\global\\@colroom\\textheight\\global\\vsize\\textheight\\fi}\\makeatother");
  const def = [];
  def.push("\\fancyhf{}", `\\renewcommand{\\headrulewidth}{${hf.linieKopf ? "0.4pt" : "0pt"}}`, `\\renewcommand{\\footrulewidth}{${hf.linieFuss ? "0.4pt" : "0pt"}}`);
  const POS = { hl: ["head", "L"], hc: ["head", "C"], hr: ["head", "R"], fl: ["foot", "L"], fc: ["foot", "C"], fr: ["foot", "R"] };
  SLOTS.forEach((slot, i) => {
    const kopf = i < 3, j = i % 3;
    const txt = feldTex((kopf ? hf.kopf : hf.fuss)[j], hf);
    const normal = [txt, hf.nr.pos === slot ? "\\TRnr" : ""].filter(Boolean).join(txt && hf.nr.pos === slot ? "\\quad " : "");
    const erste = hf.erste === "gleich" ? normal : hf.erste === "leer" ? "" : feldTex((kopf ? hf.ersteKopf : hf.ersteFuss)[j], hf);
    if (!normal && !erste) return;
    const code = normal === erste ? normal : `\\ifnum\\value{page}=1 ${erste}\\else ${normal}\\fi`;
    def.push(`\\fancy${POS[slot][0]}[${POS[slot][1]}]{{\\TRkf ${code}}}`);
  });
  const body = def.join("");
  // Linien auf einer leeren ersten Seite ausblenden
  if (hf.erste === "leer" && (hf.linieKopf || hf.linieFuss)) parts.push("\\let\\TRhr\\headrule\\renewcommand\\headrule{\\ifnum\\value{page}=1 \\else\\TRhr\\fi}\\let\\TRfr\\footrule\\renewcommand\\footrule{\\ifnum\\value{page}=1 \\else\\TRfr\\fi}");
  // \maketitle setzt die erste Seite auf «plain» – plain bekommt dieselbe Einstellung
  parts.push(`\\pagestyle{fancy}${body}\\fancypagestyle{plain}{${body}}`);
  return parts.join("") + " % TexRay-KF " + JSON.stringify(hf);
}
/* Präambelzeilen durchsuchen: { hf, lines } */
export function parseHf(lines) {
  const i = lines.findIndex((l) => /% TexRay-KF (\{.*\})\s*$/.test(l));
  if (i < 0) return { hf: null, lines };
  let hf = null;
  try { hf = normHf(JSON.parse(/% TexRay-KF (\{.*\})\s*$/.exec(lines[i])[1])); } catch {}
  return { hf, lines: lines.filter((_, k) => k !== i) };
}

/* ------------------------------------------------------------------ Anzeige im Editor */
const SIZE_EM = { tiny: 0.7, footnotesize: 0.8, small: 0.9, normalsize: 1, large: 1.2 };
function styleCss(s) {
  return `font-size:${SIZE_EM[s.gr] || 1}em;${/it/.test(s.art) ? "font-style:italic;" : ""}${/bf/.test(s.art) ? "font-weight:700;" : ""}${s.art === "sc" ? "font-variant:small-caps;" : ""}${hex(s.farbe) ? "color:#" + hex(s.farbe) + ";" : ""}`;
}
const escHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/* info: { page, pages, title, author, date, chapter, lang, logoUrl } */
function feldHtml(s, hf, info) {
  return escHtml(s || "").replace(/\{(\w+)\}/g, (m, k) => {
    const n = info.page - hf.nr.ab + 1, total = info.pages - hf.nr.ab + 1;
    if (k === "titel") return escHtml(info.title);
    if (k === "autor") return escHtml(info.author);
    if (k === "datum") return escHtml(info.date);
    if (k === "kapitel") return escHtml(info.chapter || "");
    if (k === "seite") return String(n);
    if (k === "seiten") return String(total);
    if (k === "logo") return info.logoUrl ? `<img src="${info.logoUrl}" style="height:calc(${hf.logo.h} * var(--cm));vertical-align:baseline" alt="">` : hf.logo ? "▣" : "";
    return m;
  });
}
export function slotHtml(hfRaw, kopf, info) {
  const hf = normHf(hfRaw);
  if (!hf) return null;
  const cells = [0, 1, 2].map((j) => {
    const slot = (kopf ? "h" : "f") + "lcr"[j];
    if (info.page === 1 && hf.erste === "leer") return "";
    const txt = info.page === 1 && hf.erste === "eigen" ? (kopf ? hf.ersteKopf : hf.ersteFuss)[j] : (kopf ? hf.kopf : hf.fuss)[j];
    let h = feldHtml(txt, hf, info);
    const mitNr = hf.nr.pos === slot && !(info.page === 1 && hf.erste !== "gleich") && info.page >= hf.nr.ab;
    if (mitNr) h += (h ? "&emsp;" : "") + `<span style="${styleCss(hf.nr)}">${escHtml(nrText(hf.nr.fmt, info.page - hf.nr.ab + 1, info.pages - hf.nr.ab + 1, info.lang))}</span>`;
    return h;
  });
  const linie = (kopf ? hf.linieKopf : hf.linieFuss) && !(info.page === 1 && hf.erste === "leer");
  return { html: cells.map((c, j) => `<span class="hf-cell hf-${"lmr"[j]}">${c}</span>`).join(""), css: styleCss(hf.stil), linie, leer: cells.every((c) => !c) && !linie };
}

/* ------------------------------------------------------------------ Fenster */
const VORLAGEN = [
  { id: "nur", name: "Nur Seitenzahl unten in der Mitte", set: { nr: { pos: "fc", fmt: "n" } } },
  { id: "rechts", name: "Seitenzahl unten rechts: «Seite 2 von 10»", set: { nr: { pos: "fr", fmt: "seitenm" } } },
  { id: "titel", name: "Titel links, Datum rechts (Kopf) · Seitenzahl unten", set: { kopf: ["{titel}", "", "{datum}"], linieKopf: true, nr: { pos: "fc", fmt: "n" } } },
  { id: "bericht", name: "Bericht: Titel | Kapitel (Kopf) · Autor | Seite x von y (Fuss)", set: { kopf: ["{titel}", "", "{kapitel}"], fuss: ["{autor}", "", ""], linieKopf: true, linieFuss: true, nr: { pos: "fr", fmt: "seitenm" }, erste: "leer" } },
  { id: "logo", name: "Logo links, Titel rechts (Kopf) · Seitenzahl unten rechts", set: { kopf: ["{logo}", "", "{titel}"], linieKopf: true, nr: { pos: "fr", fmt: "n" } } },
  { id: "keine", name: "Keine Kopf- und Fusszeile, keine Seitenzahl", set: { nr: { pos: "" } } },
];

export function initKopfFuss({ getMeta, apply, pickLogo, readImage, docLang }) {
  let dlg = null, hf = null, fokus = null;
  const $ = (s) => dlg.querySelector(s);

  function bauen() {
    dlg = document.createElement("div");
    dlg.className = "modal kf-modal";
    dlg.hidden = true;
    dlg.innerHTML = `<div class="ds-dialog kf-dialog" role="dialog" aria-modal="true">
      <div class="ds-head"><div class="ds-title">${tr("Kopf- und Fusszeile")}</div><button class="ds-x" data-x title="${tr("Schliessen")}">×</button></div>
      <div class="ds-body kf-body">
        <div class="kf-row"><label class="kf-l">${tr("Vorlage")}</label><select id="kf-vorlage"><option value="">${tr("– Vorlage wählen (füllt die Felder, danach frei änderbar) –")}</option>${VORLAGEN.map((v) => `<option value="${v.id}">${tr(v.name)}</option>`).join("")}</select></div>
        <div class="kf-blatt">
          <div class="kf-zone kf-kopf"><div class="kf-zt">${tr("Kopfzeile")}<label class="kf-chk"><input type="checkbox" id="kf-lk"> ${tr("Linie darunter")}</label></div>
            <div class="kf-felder" data-teil="kopf">${[0, 1, 2].map((j) => `<input data-j="${j}" placeholder="${tr(["links", "Mitte", "rechts"][j])}">`).join("")}</div></div>
          <div class="kf-mitte">${tr("Text des Dokuments")}</div>
          <div class="kf-zone kf-fuss"><div class="kf-zt">${tr("Fusszeile")}<label class="kf-chk"><input type="checkbox" id="kf-lf"> ${tr("Linie darüber")}</label></div>
            <div class="kf-felder" data-teil="fuss">${[0, 1, 2].map((j) => `<input data-j="${j}" placeholder="${tr(["links", "Mitte", "rechts"][j])}">`).join("")}</div></div>
        </div>
        <div class="kf-tokens"><span>${tr("Einfügen:")}</span>${TOKENS.map((k) => `<button type="button" data-tok="${k}">${tokName(k)}</button>`).join("")}</div>
        <div class="kf-logo" hidden><img alt=""><span></span><label>${tr("Höhe")} <input type="number" id="kf-lh" min="0.3" max="5" step="0.1"> cm</label><button type="button" class="rbtn" id="kf-lneu">${tr("Anderes Logo")}</button><button type="button" class="rbtn" id="kf-lweg">${tr("Entfernen")}</button></div>
        <div class="kf-grid">
          <div class="kf-box"><div class="kf-h">${tr("Schrift der Kopf- und Fusszeile")}</div>${stilFelder("st")}</div>
          <div class="kf-box"><div class="kf-h">${tr("Seitenzahl")}</div>
            <div class="kf-row"><label class="kf-l">${tr("Position")}</label><select id="kf-npos"><option value="">${tr("Keine")}</option><option value="fl">${tr("Unten links")}</option><option value="fc">${tr("Unten Mitte")}</option><option value="fr">${tr("Unten rechts")}</option><option value="hl">${tr("Oben links")}</option><option value="hc">${tr("Oben Mitte")}</option><option value="hr">${tr("Oben rechts")}</option></select></div>
            <div class="kf-row"><label class="kf-l">${tr("Format")}</label><select id="kf-nfmt"></select></div>
            <div class="kf-row"><label class="kf-l" title="${tr("Davor steht keine Seitenzahl, z.B. für Titelblatt und Inhaltsverzeichnis")}">${tr("Zählen ab Seite")}</label><input type="number" id="kf-nab" min="1" max="999" step="1" style="width:70px"></div>
            ${stilFelder("nr")}
          </div>
        </div>
        <div class="kf-row"><label class="kf-l">${tr("Erste Seite")}</label><select id="kf-erste"><option value="gleich">${tr("Wie alle anderen Seiten")}</option><option value="eigen">${tr("Eigene Kopf- und Fusszeile")}</option><option value="leer">${tr("Ohne Kopf- und Fusszeile")}</option></select></div>
        <div class="kf-blatt kf-erste" hidden>
          <div class="kf-zone kf-kopf"><div class="kf-zt">${tr("Kopfzeile der ersten Seite")}</div><div class="kf-felder" data-teil="ersteKopf">${[0, 1, 2].map((j) => `<input data-j="${j}" placeholder="${tr(["links", "Mitte", "rechts"][j])}">`).join("")}</div></div>
          <div class="kf-zone kf-fuss"><div class="kf-zt">${tr("Fusszeile der ersten Seite")}</div><div class="kf-felder" data-teil="ersteFuss">${[0, 1, 2].map((j) => `<input data-j="${j}" placeholder="${tr(["links", "Mitte", "rechts"][j])}">`).join("")}</div></div>
        </div>
        <div class="kf-hinweis" id="kf-hinweis"></div>
      </div>
      <div class="kf-actions"><button class="rbtn" id="kf-std" title="${tr("Wie ohne Einstellungen: Seitenzahl unten in der Mitte")}">${tr("LaTeX-Standard")}</button><span class="sp"></span><button class="rbtn" data-x>${tr("Abbrechen")}</button><button class="primary" id="kf-ok">${tr("Übernehmen")}</button></div>
    </div>`;
    document.body.appendChild(dlg);
    dlg.querySelectorAll("[data-x]").forEach((b) => (b.onclick = zu));
    dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) zu(); });
    dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); zu(); } });
    dlg.querySelectorAll(".kf-felder input").forEach((inp) => {
      inp.addEventListener("focus", () => (fokus = inp));
      inp.addEventListener("input", () => { lesen(); vorschau(); });
    });
    dlg.querySelectorAll("[data-tok]").forEach((b) => {
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.onclick = async () => {
        const k = b.dataset.tok;
        if (k === "logo" && !hf.logo) { if (!(await logoWaehlen())) return; }
        const inp = fokus || dlg.querySelector('.kf-felder[data-teil="kopf"] input');
        const t = "{" + tokName(k) + "}", a = inp.selectionStart ?? inp.value.length, z = inp.selectionEnd ?? a;
        inp.value = inp.value.slice(0, a) + t + inp.value.slice(z);
        inp.focus(); inp.setSelectionRange(a + t.length, a + t.length);
        lesen(); vorschau();
      };
    });
    $("#kf-vorlage").onchange = async (e) => {
      const v = VORLAGEN.find((x) => x.id === e.target.value);
      e.target.value = "";
      if (!v) return;
      const neu = HF_DEFAULT();
      neu.stil = hf.stil; neu.logo = hf.logo;
      Object.assign(neu, JSON.parse(JSON.stringify(v.set)), { nr: { ...neu.nr, ...hf.nr, ...v.set.nr, ab: hf.nr.ab } });
      if (v.id === "logo" && !neu.logo) { hf = neu; if (!(await logoWaehlen())) { neu.kopf[0] = ""; } neu.logo = hf.logo; }
      hf = neu; fuellen();
    };
    $("#kf-lk").onchange = $("#kf-lf").onchange = () => { lesen(); vorschau(); };
    for (const id of ["kf-npos", "kf-nfmt", "kf-nab", "kf-erste", "kf-lh"]) $("#" + id).addEventListener("change", () => { lesen(); fuellen(); });
    dlg.querySelectorAll(".kf-stil select, .kf-stil input").forEach((x) => x.addEventListener("change", () => { lesen(); vorschau(); }));
    $("#kf-lneu").onclick = () => logoWaehlen().then(() => fuellen());
    $("#kf-lweg").onclick = () => {
      hf.logo = null;
      for (const t of ["kopf", "fuss", "ersteKopf", "ersteFuss"]) hf[t] = hf[t].map((s) => s.replace(/\{logo\}/g, "").trim());
      fuellen();
    };
    $("#kf-std").onclick = () => { apply(null); zu(); };
    $("#kf-ok").onclick = () => { lesen(); apply(normHf(hf)); zu(); };
  }
  function stilFelder(p) {
    return `<div class="kf-stil" data-stil="${p}">
      <select data-k="gr" title="${tr("Grösse")}"><option value="footnotesize">${tr("Sehr klein")}</option><option value="small">${tr("Klein")}</option><option value="normalsize">${tr("Normal")}</option><option value="large">${tr("Gross")}</option></select>
      <select data-k="art" title="${tr("Stil")}"><option value="">${tr("Normal")}</option><option value="it">${tr("Kursiv")}</option><option value="bf">${tr("Fett")}</option><option value="bfit">${tr("Fett kursiv")}</option><option value="sc">${tr("Kapitälchen")}</option></select>
      <input type="color" data-k="farbe" title="${tr("Farbe")}"></div>`;
  }
  async function logoWaehlen() {
    const name = await pickLogo();
    if (!name) return false;
    hf.logo = { name, h: hf.logo?.h || 1 };
    return true;
  }
  function lesen() {
    for (const teil of ["kopf", "fuss", "ersteKopf", "ersteFuss"]) hf[teil] = [...dlg.querySelectorAll(`.kf-felder[data-teil="${teil}"] input`)].map((i) => fromDisplay(i.value));
    hf.linieKopf = $("#kf-lk").checked; hf.linieFuss = $("#kf-lf").checked;
    hf.nr.pos = $("#kf-npos").value; hf.nr.fmt = $("#kf-nfmt").value || "n";
    hf.nr.ab = Math.max(1, Math.min(999, parseInt($("#kf-nab").value, 10) || 1));
    hf.erste = $("#kf-erste").value;
    for (const [p, ziel] of [["st", hf.stil], ["nr", hf.nr]]) dlg.querySelectorAll(`.kf-stil[data-stil="${p}"] [data-k]`).forEach((x) => { ziel[x.dataset.k] = x.value; });
    if (hf.logo) hf.logo.h = Math.max(0.3, Math.min(5, parseFloat(String($("#kf-lh").value).replace(",", ".")) || 1));
  }
  function fuellen() {
    for (const teil of ["kopf", "fuss", "ersteKopf", "ersteFuss"]) dlg.querySelectorAll(`.kf-felder[data-teil="${teil}"] input`).forEach((i, j) => (i.value = toDisplay(hf[teil][j])));
    $("#kf-lk").checked = hf.linieKopf; $("#kf-lf").checked = hf.linieFuss;
    $("#kf-npos").value = hf.nr.pos;
    const L = docLang();
    $("#kf-nfmt").innerHTML = ["n", "seite", "nm", "seitenm"].map((f) => `<option value="${f}">${escHtml(nrText(f, 2, 10, L))}</option>`).join("");
    $("#kf-nfmt").value = hf.nr.fmt; $("#kf-nfmt").disabled = !hf.nr.pos;
    $("#kf-nab").value = hf.nr.ab;
    $("#kf-erste").value = hf.erste;
    $(".kf-erste").hidden = hf.erste !== "eigen";
    for (const [p, q] of [["st", hf.stil], ["nr", hf.nr]]) dlg.querySelectorAll(`.kf-stil[data-stil="${p}"] [data-k]`).forEach((x) => { x.value = x.dataset.k === "farbe" ? (q.farbe || "#000000") : q[x.dataset.k] || ""; });
    const lb = $(".kf-logo");
    lb.hidden = !hf.logo;
    if (hf.logo) {
      lb.querySelector("span").textContent = hf.logo.name;
      $("#kf-lh").value = hf.logo.h;
      readImage(hf.logo.name).then((u) => (lb.querySelector("img").src = u)).catch(() => {});
    }
    vorschau();
  }
  function vorschau() {
    // Hinweise: Seitenzahl im selben Feld wie Text, Kapitel nur mit Überschriften usw.
    const h = [];
    const slotIdx = SLOTS.indexOf(hf.nr.pos);
    dlg.querySelectorAll(".kf-felder input").forEach((i) => i.classList.remove("kf-nr"));
    if (slotIdx >= 0) {
      const inp = dlg.querySelectorAll(`.kf-felder[data-teil="${slotIdx < 3 ? "kopf" : "fuss"}"] input`)[slotIdx % 3];
      inp.classList.add("kf-nr");
      inp.placeholder = tr("Seitenzahl");
    }
    dlg.querySelectorAll('.kf-felder[data-teil="kopf"] input, .kf-felder[data-teil="fuss"] input').forEach((i) => { if (!i.classList.contains("kf-nr")) i.placeholder = tr(["links", "Mitte", "rechts"][+i.dataset.j]); });
    if (hf.nr.ab > 1) h.push(tr("Die Seiten vor Seite {0} haben keine Seitenzahl, Seite {0} ist dann «1».", hf.nr.ab));
    if (getMeta().extraHasFancy) h.push(tr("In der Präambel steht schon eigener fancyhdr-Code – solange er dort ist, werden diese Einstellungen nicht verwendet."));
    $("#kf-hinweis").textContent = h.join(" ");
  }
  function zu() { dlg.hidden = true; }
  return {
    open() {
      if (!dlg) bauen();
      hf = normHf(getMeta().hf) || HF_DEFAULT();
      fokus = null;
      fuellen();
      dlg.hidden = false;
      dlg.querySelector('.kf-felder[data-teil="kopf"] input').focus();
    },
  };
}
