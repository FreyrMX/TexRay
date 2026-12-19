/* TexRay – neue Einfüge-Funktionen (ab 0.16), die es bisher nur mit LaTeX-Code gab
   Jeder Baustein beschreibt nur, was eingefügt wird; main.js setzt ihn mit den bestehenden
   Helfern ein (wrap, insertBlock). Pakete kommen über NEUE_PKG_RULES/NEUE_MAKROS automatisch
   in die Präambel und werden beim Öffnen wieder herausgefiltert.
   Arten: wrap { cmd } · block { vor, mitte, nach } · inline { vor, mitte, nach } · wahl { optionen: [{ wert, text, baustein }] } */

const W = (cmd, braucht) => ({ art: "wrap", cmd, braucht });
const B = (vor, mitte, nach, braucht) => ({ art: "block", vor, mitte, nach, braucht });
const I = (vor, mitte, nach, braucht) => ({ art: "inline", vor, mitte, nach, braucht });

const listenstil = (label, umg = "enumerate") => B(`\\begin{${umg}}[label=${label}]\n  \\item `, "Erster Punkt", `\n\\end{${umg}}\n`, ["enumitem"]);

export const BEFEHLE = {
  zitat: B("\\begin{quote}\n", "Zitat", "\n\\end{quote}\n"),
  begriffe: B("\\begin{description}\n  \\item[", "Begriff", "] Erklärung\n\\end{description}\n"),
  listenstil: { art: "wahl", braucht: ["enumitem"], optionen: [
    { wert: "1.", text: "1. 2. 3.", baustein: listenstil("\\arabic*.") },
    { wert: "a)", text: "a) b) c)", baustein: listenstil("\\alph*)") },
    { wert: "A.", text: "A. B. C.", baustein: listenstil("\\Alph*.") },
    { wert: "i)", text: "i) ii) iii)", baustein: listenstil("\\roman*)") },
    { wert: "–", text: "– Strich", baustein: listenstil("--", "itemize") },
    { wert: "✓", text: "✓ Häkchen", baustein: listenstil("$\\checkmark$", "itemize") },
  ] },
  code: B("\\begin{lstlisting}\n", "print(\"Hallo\")", "\n\\end{lstlisting}\n", ["listings"]),
  ohneNummer: B("\\section*{", "Überschrift", "}\n"),
  kapitaelchen: W("textsc"),
  mono: W("texttt"),
  serifenlos: W("textsf"),
  umrahmen: W("fbox"),
  abstand: { art: "wahl", optionen: [
    { wert: "klein", text: "Klein", baustein: B("\\smallskip", "", "\n") },
    { wert: "mittel", text: "Mittel", baustein: B("\\medskip", "", "\n") },
    { wert: "gross", text: "Gross", baustein: B("\\bigskip", "", "\n") },
    { wert: "1cm", text: "1 cm", baustein: B("\\vspace{", "1cm", "}\n") },
  ] },
  ohneEinzug: B("\\noindent ", "", "\n"),
  gleichung: B("\\begin{equation}\n  ", "a^2 + b^2 = c^2", "\n\\end{equation}\n"),
  rechenweg: B("\\begin{align}\n  ", "a &= b + c \\\\\n    &= d", "\n\\end{align}\n"),
  einheit: I("\\SI{", "9.81", "}{\\metre\\per\\second\\squared}", ["siunitx"]),
  einrahmen: I("$\\boxed{", "x = 2", "}$"),
  nebeneinander: B("\\begin{figure}[htbp]\n  \\centering\n  \\begin{subfigure}{0.48\\textwidth}\n    \\centering\n    \\includegraphics[width=\\linewidth]{example-image-a}\n    \\caption{",
    "Erstes Bild", "}\n  \\end{subfigure}\\hfill\n  \\begin{subfigure}{0.48\\textwidth}\n    \\centering\n    \\includegraphics[width=\\linewidth]{example-image-b}\n    \\caption{Zweites Bild}\n  \\end{subfigure}\n  \\caption{Zwei Bilder nebeneinander}\n\\end{figure}\n", ["subcaption"]),
  langeTabelle: B("\\begin{longtable}{lll}\n  \\toprule\n  ", "Spalte 1 & Spalte 2 & Spalte 3", " \\\\\n  \\midrule\n  \\endhead\n  a & b & c \\\\\n  \\bottomrule\n\\end{longtable}\n", ["longtable"]),
  merksatz: B("\\begin{TRmerksatz}\n", "Merksatz", "\n\\end{TRmerksatz}\n", ["TRmerksatz"]),
  definition: B("\\begin{TRdefinition}\n", "Text der Definition", "\n\\end{TRdefinition}\n", ["TRsaetze"]),
  satz: B("\\begin{TRsatz}\n", "Aussage", "\n\\end{TRsatz}\n\\begin{proof}\n  Beweis\n\\end{proof}\n", ["TRsaetze"]),
  beispiel: B("\\begin{TRbeispiel}\n", "Beispiel", "\n\\end{TRbeispiel}\n", ["TRsaetze"]),
  zitieren: I("\\cite{", "", "}"),
  randnotiz: W("marginpar"),
  literatur: B("\\printbibliography", "", "\n"),
  zusammenfassung: B("\\begin{abstract}\n", "Worum es geht", "\n\\end{abstract}\n"),
  abbVerz: B("\\listoffigures", "", "\n"),
  tabVerz: B("\\listoftables", "", "\n"),
  anhang: B("\\appendix", "", "\n"),
  querSeite: B("\\begin{landscape}\n", "Breiter Inhalt", "\n\\end{landscape}\n", ["pdflscape"]),
  spaltenAbHier: { art: "wahl", braucht: ["multicol"], optionen: [
    { wert: "2", text: "2 Spalten", baustein: B("\\begin{multicols}{2}\n", "Text in Spalten", "\n\\end{multicols}\n") },
    { wert: "3", text: "3 Spalten", baustein: B("\\begin{multicols}{3}\n", "Text in Spalten", "\n\\end{multicols}\n") },
  ] },
  notiz: W("todo", ["todonotes"]),
};

/** Text, den ein Baustein einfügt (ohne Auswahl; für Tests, Lexikon und Prüfung) */
export function befehlText(id, wert) {
  let b = BEFEHLE[id];
  if (!b) return "";
  if (b.art === "wahl") b = (b.optionen.find((o) => o.wert === wert) || b.optionen[0]).baustein;
  if (b.art === "wrap") return `\\${b.cmd}{}`;
  return b.vor + b.mitte + b.nach;
}

/** Pakete, die TexRay automatisch einbindet (Form wie PKG_RULES in main.js) */
export const NEUE_PKG_RULES = [
  { pkg: "listings", line: "\\usepackage{listings}\\lstset{basicstyle=\\ttfamily\\small,breaklines=true,columns=fullflexible,keepspaces=true,frame=single,framerule=0.4pt,showstringspaces=false}", re: /\\begin\{lstlisting\}/, why: "Code-Block" },
  { pkg: "subcaption", re: /\\begin\{subfigure\}/, why: "Bilder nebeneinander" },
  { pkg: "longtable", re: /\\begin\{longtable\}/, why: "Tabelle über mehrere Seiten" },
  { pkg: "pdflscape", re: /\\begin\{landscape\}/, why: "Einzelne Seite quer" },
  { pkg: "multicol", re: /\\begin\{multicols\*?\}/, why: "Spalten" },
  { pkg: "todonotes", re: /\\todo(\[[^\]]*\])?\{/, why: "Notizen im PDF" },
  { pkg: "cancel", re: /\\cancel\{/, why: "Durchstreichen in Formeln" },
  { pkg: "csquotes", re: /\\enquote\{/, why: "Anführungszeichen" },
  { pkg: "eurosym", re: /\\euro(?![a-zA-Z])/, why: "Euro-Zeichen" },
];

/** Hilfsdefinitionen (Form wie MACROS in main.js); die Zeilen sind sprachneutral, damit sie beim Öffnen sicher wegfallen */
export const NEUE_MAKROS = [
  { name: "TRmerksatz", line: "\\usepackage{tcolorbox}\\newtcolorbox{TRmerksatz}[1][]{colback=yellow!8,colframe=orange!75!black,boxrule=0.6pt,arc=2pt,left=6pt,right=6pt,top=4pt,bottom=4pt,#1} % TexRay: Merksatz",
    re: /\\begin\{TRmerksatz\}/, def: /\\newtcolorbox\{TRmerksatz\}/, why: "Merksatz-Kasten" },
  { name: "TRsaetze", line: "\\usepackage{amsthm}\\theoremstyle{definition}\\newtheorem{TRdefinition}{\\iflanguage{english}{Definition}{Definition}}[section]\\newtheorem{TRbeispiel}[TRdefinition]{\\iflanguage{english}{Example}{Beispiel}}\\theoremstyle{plain}\\newtheorem{TRsatz}[TRdefinition]{\\iflanguage{english}{Theorem}{Satz}} % TexRay: Sätze",
    re: /\\begin\{TR(definition|satz|beispiel)\}/, def: /\\newtheorem\{TRsatz\}/, why: "Definition, Satz, Beispiel" },
];

/** Namen der neuen Umgebungen im Editor (zusätzlich zu ENV_LABEL in main.js) */
export const NEUE_ENV_LABEL = {
  TRmerksatz: "Merksatz", TRdefinition: "Definition", TRsatz: "Satz", TRbeispiel: "Beispiel", proof: "Beweis",
  lstlisting: "Code", multicols: "Spalten", landscape: "Querseite", longtable: "Lange Tabelle", subfigure: "Teilbild",
};
