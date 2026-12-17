/* Auswahl für «Paket hinzufügen»: Gruppen, kurze Beschreibung, verständliche Varianten statt roher Optionen.
   Texte auf Deutsch und Englisch; andere Sprachen zeigen Englisch. */
export const PKG_CATALOG = [
  { group: { de: "Mathematik", en: "Mathematics" }, items: [
    { name: "amsmath", de: "Formel-Umgebungen (align, Matrizen …)", en: "Equation environments (align, matrices …)" },
    { name: "amssymb", de: "Zusätzliche mathematische Symbole", en: "Extra math symbols" },
    { name: "mathtools", de: "Erweiterungen und Verbesserungen für Formeln", en: "Extensions and fixes for equations" },
    { name: "physics", de: "Physik-Schreibweisen (Ableitungen, Beträge, Vektoren)", en: "Physics notation (derivatives, absolute values, vectors)" },
    { name: "siunitx", de: "Zahlen und Einheiten richtig setzen (\\SI{5}{\\meter})", en: "Numbers and units (\\SI{5}{\\meter})", variants: [
      { opts: "locale=DE", de: "Komma als Dezimalzeichen (Schweiz/Deutschland)", en: "Decimal comma (German style)" },
      { opts: "", de: "Punkt als Dezimalzeichen (Englisch)", en: "Decimal point (English style)" } ] },
    { name: "bm", de: "Fette Formelzeichen (\\bm{x})", en: "Bold math symbols (\\bm{x})" },
    { name: "cancel", de: "Durchstreichen in Formeln (Kürzen)", en: "Strike through terms in equations" },
  ] },
  { group: { de: "Naturwissenschaften", en: "Science" }, items: [
    { name: "chemfig", de: "Strukturformeln zeichnen", en: "Draw structural formulas" },
    { name: "mhchem", de: "Chemische Formeln und Reaktionen (\\ce{H2O})", en: "Chemical formulas and reactions (\\ce{H2O})", variants: [
      { opts: "version=4", de: "Aktuelle Version (empfohlen)", en: "Current version (recommended)" } ] },
    { name: "circuitikz", de: "Schaltpläne", en: "Circuit diagrams", variants: [
      { opts: "european", de: "Europäische Schaltzeichen", en: "European symbols" },
      { opts: "american", de: "Amerikanische Schaltzeichen", en: "American symbols" } ] },
    { name: "tikz", de: "Zeichnungen und Grafiken", en: "Drawings and graphics" },
    { name: "pgfplots", de: "Diagramme aus Daten oder Funktionen", en: "Plots from data or functions" },
    { name: "eurosym", de: "Euro-Zeichen (\\euro)", en: "Euro sign (\\euro)" },
  ] },
  { group: { de: "Tabellen", en: "Tables" }, items: [
    { name: "booktabs", de: "Schöne Tabellenlinien", en: "Professional table rules" },
    { name: "multirow", de: "Zellen über mehrere Zeilen", en: "Cells spanning several rows" },
    { name: "tabularx", de: "Tabellen in fester Breite mit umbrechenden Spalten", en: "Fixed-width tables with wrapping columns" },
    { name: "longtable", de: "Tabellen über mehrere Seiten", en: "Tables across several pages" },
  ] },
  { group: { de: "Bilder", en: "Images" }, items: [
    { name: "float", de: "Bilder genau an dieser Stelle ([H])", en: "Images exactly here ([H])" },
    { name: "subcaption", de: "Mehrere Bilder nebeneinander mit eigener Beschriftung", en: "Several images side by side with captions" },
    { name: "wrapfig", de: "Text fliesst um ein Bild", en: "Text flows around an image" },
    { name: "pdfpages", de: "Seiten aus anderen PDFs einfügen", en: "Insert pages from other PDFs" },
  ] },
  { group: { de: "Text und Layout", en: "Text and layout" }, items: [
    { name: "fancyhdr", de: "Eigene Kopf- und Fusszeilen", en: "Custom headers and footers" },
    { name: "multicol", de: "Text in mehreren Spalten", en: "Text in several columns" },
    { name: "titlesec", de: "Aussehen der Überschriften ändern", en: "Change how headings look" },
    { name: "microtype", de: "Schöneres Schriftbild, weniger Lücken", en: "Finer typography, fewer gaps" },
    { name: "csquotes", de: "Anführungszeichen passend zur Sprache (\\enquote{…})", en: "Quotation marks for the language (\\enquote{…})", variants: [
      { opts: "autostyle=true,german=swiss", de: "Schweizer «Guillemets»", en: "Swiss «guillemets»" },
      { opts: "autostyle=true,german=quotes", de: "Deutsch „so“", en: "German „like this“" },
      { opts: "autostyle=true", de: "Passend zur Dokumentsprache", en: "Match the document language" } ] },
    { name: "tcolorbox", de: "Farbige Kästen (z.B. für Merksätze)", en: "Coloured boxes (e.g. for key facts)" },
    { name: "todonotes", de: "Notizen am Rand (\\todo{…})", en: "Margin notes (\\todo{…})" },
    { name: "lipsum", de: "Blindtext zum Ausprobieren (\\lipsum)", en: "Dummy text for testing (\\lipsum)" },
  ] },
  { group: { de: "Verweise und Literatur", en: "References and bibliography" }, items: [
    { name: "hyperref", de: "Anklickbare Links und Verweise im PDF", en: "Clickable links and references in the PDF", variants: [
      { opts: "hidelinks", de: "Links ohne farbige Rahmen (empfohlen)", en: "Links without coloured boxes (recommended)" },
      { opts: "colorlinks", de: "Farbige Links", en: "Coloured links" },
      { opts: "", de: "Mit Rahmen (LaTeX-Standard)", en: "With boxes (LaTeX default)" } ] },
    { name: "cleveref", de: "Verweise schreiben „Abbildung 3“ automatisch (\\cref)", en: "References say “Figure 3” automatically (\\cref)" },
    { name: "biblatex", de: "Literaturverzeichnis", en: "Bibliography", variants: [
      { opts: "style=numeric", de: "Mit Nummern [1]", en: "Numbered [1]" },
      { opts: "style=authoryear", de: "Autor und Jahr (Müller 2020)", en: "Author and year (Miller 2020)" },
      { opts: "style=apa", de: "APA-Stil", en: "APA style" } ] },
  ] },
  { group: { de: "Programmcode", en: "Program code" }, items: [
    { name: "listings", de: "Programmcode mit Hervorhebung", en: "Program code with highlighting" },
    { name: "algorithm2e", de: "Algorithmen in Pseudocode", en: "Algorithms in pseudocode" },
  ] },
];
export function catalogEntry(name) {
  for (const g of PKG_CATALOG) for (const it of g.items) if (it.name === name) return it;
  return null;
}
