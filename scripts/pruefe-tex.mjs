/* Prüft neue LaTeX-Bausteine mit Tectonic im echten PDF (nur für die Entwicklung).
   node scripts/pruefe-tex.mjs einstellungen | befehle | lexikon
   Kompiliert im Temp-Ordner, druckt Fehler und Warnungen und endet mit Code 1, wenn ein Lauf scheitert. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STANDARD_EINST, praeambelZeilen, klassenOptionen, koerperAnfang, koerperEnde, titelBauen } from "../src/dokeinstellungen.js";
import { BEFEHLE, NEUE_PKG_RULES, NEUE_MAKROS, befehlText } from "../src/neue-befehle.js";
import { LEXIKON } from "../src/lexikon.js";

const hier = path.dirname(fileURLToPath(import.meta.url));
const TECTONIC = path.join(hier, "..", "src-tauri", "binaries", "tectonic-x86_64-pc-windows-msvc.exe");
const KOPF = ["\\usepackage{fontspec}", "\\usepackage[english,ngerman]{babel}", "\\usepackage{amsmath}", "\\usepackage{amssymb}", "\\usepackage{graphicx}", "\\usepackage[table]{xcolor}"];
const TEXT = "Eine Ellipse ist die Menge aller Punkte, deren Abstände zu zwei festen Punkten zusammen gleich gross sind. ".repeat(12);

export function kompiliere(name, tex, dateien = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "texray-pruefe-"));
  fs.writeFileSync(path.join(dir, name + ".tex"), tex);
  for (const [n, inhalt] of Object.entries(dateien)) fs.writeFileSync(path.join(dir, n), inhalt);
  try {
    const out = execFileSync(TECTONIC, ["-X", "compile", "--keep-logs", name + ".tex"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const log = fs.readFileSync(path.join(dir, name + ".log"), "utf8");
    const warn = (log.match(/^(LaTeX|Package) [^\n]*Warning[^\n]*/gm) || []).filter((w) => !/Font shape|Label\(s\) may have changed|rerun/i.test(w));
    return { ok: fs.existsSync(path.join(dir, name + ".pdf")), warn, dir, out };
  } catch (e) {
    return { ok: false, fehler: String(e.stderr || e.message).split("\n").filter((l) => /error|!/.test(l)).slice(0, 12).join("\n"), dir };
  }
}

function dokument({ e = STANDARD_EINST, cls = "article", lang = "de", praeambel = [], koerper }) {
  const opts = klassenOptionen(e);
  return [
    `\\documentclass${opts.length ? `[${opts.join(",")}]` : ""}{${cls}}`, ...KOPF, ...praeambel, ...praeambelZeilen(e, { cls, lang }),
    `\\title{${titelBauen("Kegelschnitte", e)}}`, "\\author{Test}", "\\date{\\today}",
    "\\begin{document}", ...koerperAnfang(e), koerper, ...koerperEnde(e), "\\end{document}", "",
  ].join("\n");
}

const KOERPER = `\\maketitle\n\\tableofcontents\n\\section{Einleitung}\n${TEXT}\n\\subsection{Mehr}\n${TEXT}\n\\begin{equation}a^2+b^2=c^2\\end{equation}\n\\begin{figure}[h]\\centering\\rule{2cm}{1cm}\\caption{Ein Bild}\\end{figure}\n\\href{https://texray.org}{TexRay}\n\\subsubsection{Noch tiefer}\n${TEXT}`;

function einstellungen() {
  const faelle = [
    ["alles an (article)", { spalten: 2, absatz: "leerzeile", nummerTiefe: 2, tocTiefe: 2, proKapitel: true, links: "farbig", druck: "beidseitig", seitenzahlen: "roemisch", untertitel: "Maturaarbeit", wasserzeichen: true, zeilennummern: true }, "article"],
    ["umrandete Links, pro Kapitel (report)", { proKapitel: true, links: "umrandet", seitenzahlen: "ohne" }, "report"],
    ["unsichtbare Links, keine Nummern", { links: "unsichtbar", nummerTiefe: 0 }, "article"],
  ];
  let ok = true;
  for (const [name, x, cls] of faelle) {
    const r = kompiliere("einst", dokument({ e: { ...STANDARD_EINST, ...x }, cls, praeambel: ["\\usepackage[hidelinks]{hyperref}"], koerper: KOERPER.replace("\\section{Einleitung}", cls === "report" ? "\\chapter{Einleitung}\\section{Einleitung}" : "\\section{Einleitung}") }));
    console.log((r.ok ? "OK   " : "FEHLER ") + name + (process.env.PRUEFE_ORDNER ? "  [" + r.dir + "]" : "") + (r.fehler ? "\n" + r.fehler : "") + (r.warn && r.warn.length ? "\n  " + r.warn.join("\n  ") : ""));
    ok = ok && r.ok;
  }
  return ok;
}

const BIB = "@book{knuth,\n  author = {Donald E. Knuth},\n  title = {The TeXbook},\n  publisher = {Addison-Wesley},\n  year = {1984}\n}\n";
function befehle() {
  const teile = [];
  for (const [id, b] of Object.entries(BEFEHLE)) {
    for (const o of b.optionen ? b.optionen.map((x) => x.wert) : [undefined]) {
      let t = befehlText(id, o);
      if (b.art === "wrap" || (b.optionen && b.optionen[0].baustein.art === "wrap")) t = t.replace("{}", "{Beispieltext}");
      if (id === "zitieren") t = "\\cite{knuth}";
      teile.push(`% ${id}${o ? " " + o : ""}\n${t}`);
    }
  }
  const pre = ["\\usepackage{siunitx}", "\\usepackage{enumitem}", "\\usepackage{booktabs}", "\\usepackage[backend=bibtex]{biblatex}", "\\addbibresource{quellen.bib}",
    ...NEUE_PKG_RULES.map((r) => r.line || `\\usepackage{${r.pkg}}`), ...NEUE_MAKROS.map((m) => m.line)];
  let ok = true;
  for (const lang of ["de", "en"]) {
    const babel = lang === "en" ? "\\usepackage[ngerman,english]{babel}" : "";
    const tex = dokument({ praeambel: babel ? [babel, ...pre] : pre, koerper: "\\maketitle\n\\section{Alles}\n" + TEXT + "\n" + teile.join("\n\n") + "\n" });
    const r = kompiliere("befehle", tex, { "quellen.bib": BIB });
    console.log((r.ok ? "OK   " : "FEHLER ") + "alle Bausteine (" + lang + ")" + (process.env.PRUEFE_ORDNER ? "  [" + r.dir + "]" : "") + (r.fehler ? "\n" + r.fehler : "") + (r.warn && r.warn.length ? "\n  " + r.warn.join("\n  ") : ""));
    ok = ok && r.ok;
  }
  return ok;
}

/* Lexikon: Bruchstücke (\\item, \\hline …) in eine passende Umgebung setzen */
function imKontext(e) {
  const x = e.einfuegen;
  if (/^\\item$/.test(x)) return "\\begin{itemize}\n\\item Punkt\n\\end{itemize}";
  if (/^\\caption\{/.test(x)) return "\\begin{figure}[h]\\centering\\rule{1cm}{1cm}\\caption{Bild}\\end{figure}";
  if (/^\\(hline|toprule|midrule|bottomrule)$/.test(x)) return `\\begin{tabular}{ll}${x}\na & b \\\\\n${x}\n\\end{tabular}`;
  if (/^\\multicolumn/.test(x)) return "\\begin{tabular}{ll}\\multicolumn{2}{c}{Kopf} \\\\\na & b\n\\end{tabular}";
  if (/^(\\\\|\\newline)$/.test(x)) return "Erste Zeile" + x + " zweite Zeile";
  if (/includegraphics/.test(x)) return x.replace("{bild}", "{example-image}");
  if (/^\\(input|chapter)\{/.test(x)) return null; // eigene Datei bzw. nur in Berichten
  return x.replace(/\{\}/g, "{Text}");
}
function lexikon() {
  const eintraege = LEXIKON.filter((e) => e.einfuegen);
  const pakete = [...new Set(eintraege.flatMap((e) => e.pakete || []))];
  const pre = ["\\usepackage[backend=bibtex]{biblatex}", "\\addbibresource{quellen.bib}", "\\usepackage{booktabs}",
    ...pakete.map((p) => { const r = NEUE_PKG_RULES.find((x) => x.pkg === p); return r && r.line ? r.line : p === "mhchem" ? "\\usepackage[version=4]{mhchem}" : p === "ulem" ? "\\usepackage[normalem]{ulem}" : `\\usepackage{${p}}`; }),
    "\\usepackage[hidelinks]{hyperref}"];
  const stueck = (e) => { const k = imKontext(e); return k == null ? null : `% ${e.id.replace(/\s+/g, " ")}\n${k}\n`; };
  const lauf = (liste) => kompiliere("lexikon", dokument({ praeambel: pre, koerper: "\\section{Test}\\label{sec:a}\n" + liste.map(stueck).filter(Boolean).join("\n") }), { "quellen.bib": BIB });
  let ok = true, n = 0;
  const gruppen = [...new Set(eintraege.map((e) => e.gruppe))];
  for (const g of gruppen) {
    const liste = eintraege.filter((e) => e.gruppe === g);
    n += liste.filter((e) => imKontext(e) != null).length;
    const r = lauf(liste);
    if (r.ok) { console.log(`OK   ${g} (${liste.length})`); continue; }
    ok = false;
    console.log(`FEHLER in ${g} – einzeln prüfen …`);
    for (const e of liste) { if (imKontext(e) == null) continue; const r1 = lauf([e]); if (!r1.ok) console.log("  FEHLER " + e.id + "\n" + (r1.fehler || "")); }
  }
  console.log(n + " Einträge gesetzt; nicht einzeln prüfbar: " + eintraege.filter((e) => imKontext(e) == null).map((e) => e.id).join(", "));
  return ok;
}

const was = process.argv[2] || "einstellungen";
const laeufe = { einstellungen, befehle, lexikon };
if (!laeufe[was]) { console.error("Unbekannt: " + was); process.exit(2); }
process.exit(laeufe[was]() ? 0 : 1);
