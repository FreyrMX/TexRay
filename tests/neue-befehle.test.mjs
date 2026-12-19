import { test } from "node:test";
import assert from "node:assert/strict";
import { BEFEHLE, NEUE_PKG_RULES, NEUE_MAKROS, NEUE_ENV_LABEL, befehlText } from "../src/neue-befehle.js";
import { MENUE } from "../src/menue.js";

const IDS = ["zitat", "begriffe", "listenstil", "code", "ohneNummer", "kapitaelchen", "mono", "serifenlos", "umrahmen", "abstand", "ohneEinzug",
  "gleichung", "rechenweg", "einheit", "einrahmen", "nebeneinander", "langeTabelle", "merksatz", "definition", "satz", "beispiel",
  "zitieren", "randnotiz", "literatur", "zusammenfassung", "abbVerz", "tabVerz", "anhang", "querSeite", "spaltenAbHier", "notiz"];
const NORMALER_TEXT = "\\section{Einleitung}\nEin \\textbf{fetter} Satz mit $a^2$ und \\begin{itemize}\n\\item eins\n\\end{itemize}\n\\begin{figure}\\end{figure}";
// bestehende Regeln aus PKG_RULES in main.js (dort unverändert), hier als Kopie
const BESTEHEND = [{ pkg: "enumitem", re: /\\begin\{(itemize|enumerate)\}\[/ }, { pkg: "siunitx", re: /\\(SI|si|num|qty|unit)\{/ }];
const alleRegeln = [...NEUE_PKG_RULES, ...NEUE_MAKROS, ...BESTEHEND];

test("alle Befehle aus dem Plan sind da", () => {
  assert.deepEqual(Object.keys(BEFEHLE).sort(), [...IDS].sort());
});

test("jeder Befehl im Menü hat einen Baustein", () => {
  for (const t of MENUE) for (const b of t.bloecke) for (const e of b.el) if (e.befehl) assert.ok(BEFEHLE[e.befehl], e.befehl);
});

test("befehlText liefert die erwarteten Bausteine", () => {
  assert.equal(befehlText("zitat"), "\\begin{quote}\nZitat\n\\end{quote}\n");
  assert.equal(befehlText("kapitaelchen"), "\\textsc{}");
  assert.equal(befehlText("ohneNummer"), "\\section*{Überschrift}\n");
  assert.equal(befehlText("gleichung"), "\\begin{equation}\n  a^2 + b^2 = c^2\n\\end{equation}\n");
  assert.equal(befehlText("listenstil", "a)"), "\\begin{enumerate}[label=\\alph*)]\n  \\item Erster Punkt\n\\end{enumerate}\n");
  assert.equal(befehlText("abstand", "gross"), "\\bigskip\n");
  assert.equal(befehlText("spaltenAbHier", "3"), "\\begin{multicols}{3}\nText in Spalten\n\\end{multicols}\n");
  assert.equal(befehlText("literatur"), "\\printbibliography\n");
});

test("jeder Baustein, der ein Paket braucht, wird von seiner Regel erkannt", () => {
  for (const id of IDS) {
    const b = BEFEHLE[id];
    for (const opt of b.optionen ? b.optionen.map((o) => o.wert) : [undefined]) {
      const t = befehlText(id, opt);
      for (const name of b.braucht || []) {
        const r = alleRegeln.find((x) => (x.pkg || x.name) === name);
        assert.ok(r, "Regel fehlt: " + name);
        assert.ok(r.re.test(t), `${id}${opt ? "/" + opt : ""}: Regel ${name} trifft nicht`);
      }
    }
  }
});

test("die neuen Regeln treffen keinen gewöhnlichen Text", () => {
  for (const r of [...NEUE_PKG_RULES, ...NEUE_MAKROS]) assert.equal(r.re.test(NORMALER_TEXT), false, r.pkg || r.name);
});

test("Makro-Zeilen definieren, was sie erkennen", () => {
  for (const m of NEUE_MAKROS) assert.ok(m.def.test(m.line), m.name);
});

test("neue Umgebungen haben einen Namen im Editor", () => {
  for (const env of ["TRmerksatz", "TRdefinition", "TRsatz", "TRbeispiel", "proof", "lstlisting", "multicols", "landscape", "longtable", "subfigure"]) assert.ok(NEUE_ENV_LABEL[env], env);
});
