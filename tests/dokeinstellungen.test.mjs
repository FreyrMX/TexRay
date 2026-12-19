import { test } from "node:test";
import assert from "node:assert/strict";
import { STANDARD_EINST, praeambelZeilen, klassenOptionen, koerperAnfang, koerperEnde, titelBauen, titelTeilen, ausDokument } from "../src/dokeinstellungen.js";

const opt = { cls: "article", lang: "de" };
const bauen = (e, fremd = [], koerper = "Hallo\n") => ({
  praeambel: [...fremd, ...praeambelZeilen(e, opt)],
  klassenOpt: klassenOptionen(e),
  koerper: [...koerperAnfang(e), koerper.trimEnd(), ...koerperEnde(e)].join("\n") + "\n",
  titel: titelBauen("Kegelschnitte", e),
});
const mit = (x) => ({ ...STANDARD_EINST, ...x });

const FAELLE = {
  "zwei Spalten": { spalten: 2 },
  "Leerzeile zwischen Absätzen": { absatz: "leerzeile" },
  "keine Nummern": { nummerTiefe: 0 },
  "Nummern bis Ebene 2": { nummerTiefe: 2 },
  "Inhaltsverzeichnis Tiefe 1": { tocTiefe: 1 },
  "pro Kapitel": { proKapitel: true },
  "Links farbig": { links: "farbig" },
  "Links umrandet": { links: "umrandet" },
  "Links unsichtbar": { links: "unsichtbar" },
  "beidseitig": { druck: "beidseitig" },
  "römische Seitenzahlen": { seitenzahlen: "roemisch" },
  "ohne Seitenzahlen": { seitenzahlen: "ohne" },
  "Untertitel": { untertitel: "Maturaarbeit" },
  "Wasserzeichen": { wasserzeichen: true },
  "Zeilennummern": { zeilennummern: true },
};

test("Standard erzeugt keine Zeilen", () => {
  assert.deepEqual(praeambelZeilen(STANDARD_EINST, opt), []);
  assert.deepEqual(klassenOptionen(STANDARD_EINST), []);
  assert.deepEqual(koerperAnfang(STANDARD_EINST), []);
  assert.deepEqual(koerperEnde(STANDARD_EINST), []);
});

for (const [name, x] of Object.entries(FAELLE)) {
  test("Rundweg: " + name, () => {
    const e = mit(x);
    const d = ausDokument(bauen(e), opt);
    assert.deepEqual(d.e, e);
    assert.deepEqual(d.praeambel, []);
    assert.deepEqual(d.klassenOpt, []);
    assert.equal(d.koerper, "Hallo\n");
    assert.equal(d.titel, "Kegelschnitte");
  });
}

test("Rundweg: alles zusammen", () => {
  const e = mit(Object.assign({}, ...Object.values(FAELLE).filter((x) => !("links" in x) && !("seitenzahlen" in x) && !("spalten" in x) && !("nummerTiefe" in x)), { links: "farbig", seitenzahlen: "roemisch", spalten: 2, nummerTiefe: 2 }));
  const d = ausDokument(bauen(e), opt);
  assert.deepEqual(d.e, e);
  assert.deepEqual(d.praeambel, []);
  assert.equal(d.koerper, "Hallo\n");
});

test("fremde Präambel-Zeilen bleiben unverändert und in Reihenfolge", () => {
  const fremd = ["\\usepackage{tikz}", "\\newcommand{\\R}{\\mathbb{R}}", "\\usepackage{multicol}"];
  const d = ausDokument(bauen(mit({ nummerTiefe: 1 }), fremd), opt);
  assert.deepEqual(d.praeambel, fremd);
  assert.equal(d.e.nummerTiefe, 1);
});

test("von Hand geschriebenes secnumdepth wird erkannt", () => {
  const d = ausDokument({ praeambel: ["\\setcounter{secnumdepth}{2}"], klassenOpt: [], koerper: "x\n" }, opt);
  assert.equal(d.e.nummerTiefe, 2);
  assert.deepEqual(praeambelZeilen(d.e, opt), ["\\setcounter{secnumdepth}{2}"]);
});

test("von Hand geschriebene multicols ohne TexRay-Marker bleiben im Text", () => {
  const koerper = "\\begin{multicols}{2}\nText\n\\end{multicols}\n";
  const d = ausDokument({ praeambel: [], klassenOpt: [], koerper }, opt);
  assert.equal(d.e.spalten, 1);
  assert.equal(d.koerper, koerper);
});

test("zwei Spalten über die Klassenoption twocolumn (Bilder bleiben erhalten)", () => {
  const e = mit({ spalten: 2 });
  assert.deepEqual(klassenOptionen(e), ["twocolumn"]);
  assert.deepEqual(praeambelZeilen(e, opt), []);
  assert.deepEqual(koerperAnfang(e), []);
});

test("fremde Klassenoptionen bleiben", () => {
  const d = ausDokument({ praeambel: [], klassenOpt: ["a4paper", "twoside", "draft"], koerper: "x\n" }, opt);
  assert.equal(d.e.druck, "beidseitig");
  assert.deepEqual(d.klassenOpt, ["a4paper", "draft"]);
});

test("pro Kapitel nimmt bei report die Kapitel", () => {
  assert.ok(praeambelZeilen(mit({ proKapitel: true }), { cls: "report", lang: "de" }).some((l) => l.includes("{chapter}")));
  assert.ok(praeambelZeilen(mit({ proKapitel: true }), opt).some((l) => l.includes("{section}")));
});

test("Wasserzeichen in der Dokumentsprache", () => {
  assert.match(praeambelZeilen(mit({ wasserzeichen: true }), opt).join(), /Entwurf/);
  assert.match(praeambelZeilen(mit({ wasserzeichen: true }), { cls: "article", lang: "en" }).join(), /Draft/);
});

test("Titel mit Untertitel hin und zurück", () => {
  const t = titelBauen("Kegelschnitte", mit({ untertitel: "Maturaarbeit 2026" }));
  assert.deepEqual(titelTeilen(t), { titel: "Kegelschnitte", untertitel: "Maturaarbeit 2026" });
  assert.equal(titelBauen("Kegelschnitte", STANDARD_EINST), "Kegelschnitte");
  assert.deepEqual(titelTeilen("Nur Titel"), { titel: "Nur Titel", untertitel: "" });
});
