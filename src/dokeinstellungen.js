/* TexRay – Dokument-Einstellungen aus den Tabs Layout und Dokument (ab 0.16)
   Jede Einstellung wird zu festen LaTeX-Zeilen und beim Öffnen wieder erkannt.
   Erkannt wird nur, was exakt so aussieht, wie TexRay es schreibt (oder ein gleichwertiges
   \setcounter); alles andere bleibt unverändert in der Präambel bzw. im Text. */

export const STANDARD_EINST = {
  spalten: 1, absatz: "einzug", nummerTiefe: null, tocTiefe: null, proKapitel: false, links: null,
  druck: "einseitig", seitenzahlen: "arabisch", untertitel: "", wasserzeichen: false, zeilennummern: false,
};

const PARSKIP = "\\usepackage{parskip}";
const LINKS = {
  farbig: "\\usepackage[hidelinks]{hyperref}\\hypersetup{colorlinks=true,linkcolor=blue!50!black,urlcolor=blue!50!black,citecolor=green!40!black}",
  umrandet: "\\usepackage[hidelinks]{hyperref}\\hypersetup{colorlinks=false,pdfborder={0 0 1}}",
  unsichtbar: "\\usepackage[hidelinks]{hyperref}\\hypersetup{hidelinks}",
};
const WZ_TEXT = { de: "Entwurf", "de-CH": "Entwurf", en: "Draft" };
const WZ = (lang) => `\\usepackage{draftwatermark}\\SetWatermarkText{${WZ_TEXT[lang] || "Draft"}}\\SetWatermarkScale{1}`;
const WZ_RE = /^\\usepackage\{draftwatermark\}\\SetWatermarkText\{[^}]*\}\\SetWatermarkScale\{1\}$/;
const LINENO = "\\usepackage{lineno}\\linenumbers";
const UT_DEF = "\\newcommand{\\TRut}[1]{\\\\[.4em]{\\large #1}}";
const KAPITEL = (eltern) => ["equation", "figure", "table"].map((z) => `\\counterwithin{${z}}{${eltern}}`);
const NUMMERN = { roemisch: "\\pagenumbering{roman}", ohne: "\\pagenumbering{gobble}" };

const elternFuer = (cls) => (/report|book|scrreprt|scrbook/.test(cls || "") ? "chapter" : "section");

export function praeambelZeilen(e, { cls, lang } = {}) {
  const z = [];
  if (e.absatz === "leerzeile") z.push(PARSKIP);
  if (e.nummerTiefe != null) z.push(`\\setcounter{secnumdepth}{${e.nummerTiefe}}`);
  if (e.tocTiefe != null) z.push(`\\setcounter{tocdepth}{${e.tocTiefe}}`);
  if (e.proKapitel) z.push(...KAPITEL(elternFuer(cls)));
  if (e.links && LINKS[e.links]) z.push(LINKS[e.links]);
  if (e.untertitel) z.push(UT_DEF);
  if (e.wasserzeichen) z.push(WZ(lang));
  if (e.zeilennummern) z.push(LINENO);
  return z;
}
// Zwei Spalten für das ganze Dokument über die Klassenoption: so bleiben Abbildungen und Tabellen erhalten
// (in multicols dürfen keine Gleitobjekte stehen). Drei Spalten gibt es «ab hier» (neue-befehle.js).
export const klassenOptionen = (e) => [...(e.spalten === 2 ? ["twocolumn"] : []), ...(e.druck === "beidseitig" ? ["twoside"] : [])];
export function koerperAnfang(e) {
  const z = [];
  if (NUMMERN[e.seitenzahlen]) z.push(NUMMERN[e.seitenzahlen]);
  return z;
}
export const koerperEnde = () => [];

export const titelBauen = (titel, e) => (e && e.untertitel ? `${titel}\\TRut{${e.untertitel}}` : titel);
export function titelTeilen(wert) {
  const m = /^([\s\S]*?)\\TRut\{([\s\S]*)\}\s*$/.exec(wert || "");
  return m ? { titel: m[1], untertitel: m[2] } : { titel: wert || "", untertitel: "" };
}

/** Präambel-Zeilen, Klassenoptionen und Text eines geöffneten Dokuments: erkannte Einstellungen
    herausnehmen, alles andere unverändert zurückgeben */
export function ausDokument({ praeambel, klassenOpt, koerper, titel = "" }) {
  const e = { ...STANDARD_EINST };
  let p = [...praeambel];
  const weg = (pred) => { const i = p.findIndex(pred); if (i < 0) return null; const [l] = p.splice(i, 1); return l; };

  let k = koerper;
  const zeilen = k.replace(/\n$/, "").split("\n");
  const numZeile = Object.entries(NUMMERN).find(([, l]) => zeilen[0] === l);
  if (numZeile) { e.seitenzahlen = numZeile[0]; zeilen.shift(); }
  k = zeilen.join("\n") + "\n";
  if (k === "\n" && !koerper.trim()) k = koerper;

  if (weg((l) => l === PARSKIP)) e.absatz = "leerzeile";
  const sn = weg((l) => /^\\setcounter\{secnumdepth\}\{-?\d\}$/.test(l));
  if (sn) e.nummerTiefe = Math.max(0, +/\{(-?\d)\}$/.exec(sn)[1]);
  const td = weg((l) => /^\\setcounter\{tocdepth\}\{-?\d\}$/.test(l));
  if (td) e.tocTiefe = +/\{(-?\d)\}$/.exec(td)[1];
  for (const eltern of ["section", "chapter"]) {
    const satz = KAPITEL(eltern);
    if (satz.every((l) => p.includes(l))) { p = p.filter((l) => !satz.includes(l)); e.proKapitel = true; break; }
  }
  const li = Object.entries(LINKS).find(([, l]) => p.includes(l));
  if (li) { e.links = li[0]; weg((l) => l === li[1]); }
  const tt = titelTeilen(titel);
  if (p.includes(UT_DEF) && tt.untertitel) { weg((l) => l === UT_DEF); e.untertitel = tt.untertitel; titel = tt.titel; }
  if (weg((l) => WZ_RE.test(l))) e.wasserzeichen = true;
  if (weg((l) => l === LINENO)) e.zeilennummern = true;

  const ko = [...klassenOpt];
  const tc = ko.indexOf("twocolumn");
  if (tc >= 0) { e.spalten = 2; ko.splice(tc, 1); }
  const ts = ko.indexOf("twoside");
  if (ts >= 0) { e.druck = "beidseitig"; ko.splice(ts, 1); }
  return { e, praeambel: p, klassenOpt: ko, koerper: k, titel };
}
