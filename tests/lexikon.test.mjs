import { test } from "node:test";
import assert from "node:assert/strict";
import { LEXIKON, ausMenue, suche, normal } from "../src/lexikon.js";
import { MENUE } from "../src/menue.js";

const enVon = (s) => s; // im Test reicht der deutsche Name
// wie in der App: Menüfunktionen zuerst, dann die übrigen Einträge
const ALLE = [...ausMenue(MENUE, enVon), ...LEXIKON];
const erster = (q) => suche(ALLE, q)[0];

test("mindestens 500 Einträge", () => {
  assert.ok(ALLE.length >= 500, "nur " + ALLE.length);
});

test("ids sind eindeutig", () => {
  const ids = ALLE.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("jeder Eintrag hat Namen und je zwei Stichwörter auf Deutsch und Englisch", () => {
  for (const e of LEXIKON) {
    assert.ok(e.name.de && e.name.en, e.id);
    assert.ok(e.stichwoerter.de.length >= 2, e.id + " de");
    assert.ok(e.stichwoerter.en.length >= 2, e.id + " en");
  }
});

test("Gruppen sind bekannt", () => {
  const g = new Set(["formeln", "symbole", "text", "einfuegen", "layout", "chemie", "tasten"]);
  for (const e of ALLE) assert.ok(g.has(e.gruppe), e.id + ": " + e.gruppe);
});

test("normal: klein, Umlaute und ß vereinheitlicht", () => {
  assert.equal(normal("Brüche"), normal("Brueche"));
  assert.equal(normal("Grösse"), normal("Größe"));
  assert.equal(normal("  Zwei   SPALTEN "), "zwei spalten");
});

test("Bruch wird gefunden – auch auf Englisch, mit ue und als «geteilt»", () => {
  for (const q of ["Bruch", "fraction", "Bruech", "geteilt"]) assert.match(erster(q).befehl || "", /\\frac/, q);
});

test("Tippfehler: «Wurzle» findet die Wurzel", () => {
  assert.match(erster("Wurzle").befehl, /\\sqrt/);
});

test("«zwei Spalten» findet das Menü-Element Spalten", () => {
  const e = erster("zwei Spalten");
  assert.equal(e.elId, "e-spalten");
  assert.equal(e.ort, "Layout → Spalten");
});

test("Menü-Einträge zeigen ihren Ort und kennen ihr Element", () => {
  const m = ausMenue(MENUE, enVon).find((e) => e.elId === "e-merksatz");
  assert.equal(m.ort, "Einfügen → Kästen");
  assert.equal(m.gruppe, "einfuegen");
});

test("leere Suche ergibt nichts", () => {
  assert.deepEqual(suche(ALLE, ""), []);
  assert.deepEqual(suche(ALLE, "   "), []);
});

test("Unsinn ergibt nichts", () => {
  assert.deepEqual(suche(ALLE, "qxzvbnm"), []);
});

test("Alpha findet α vor anderen", () => {
  assert.equal(erster("alpha").befehl, "\\alpha");
});

test("Pfeil nach rechts", () => {
  assert.equal(erster("Pfeil rechts").befehl, "\\rightarrow");
});

test("Wasser findet H2O", () => {
  assert.match(erster("Wasser").einfuegen, /\\ce\{H2O\}/);
});

test("einfügbare Einträge bringen ihre Pakete mit", () => {
  for (const e of LEXIKON) {
    if (!e.einfuegen) continue;
    if (/\\ce\{/.test(e.einfuegen)) assert.ok((e.pakete || []).includes("mhchem"), e.id);
    if (/\\(SI|si|num|qty|unit)\{/.test(e.einfuegen)) assert.ok((e.pakete || []).includes("siunitx"), e.id);
  }
});

import { NEUE_PKG_RULES } from "../src/neue-befehle.js";
// Kopie der bestehenden Regeln aus PKG_RULES in main.js
const BESTEHEND = [
  { pkg: "siunitx", re: /\\(SI|si|num|qty|unit)\{/ }, { pkg: "mhchem", re: /\\ce\{/ }, { pkg: "ulem", re: /\\(sout|uline|uwave|xout)\{/ },
  { pkg: "booktabs", re: /\\(toprule|midrule|bottomrule)\b/ }, { pkg: "hyperref", re: /\\(href|url|autoref)\b/ },
];
test("jedes Paket eines Eintrags wird beim Einfügen automatisch erkannt", () => {
  const regeln = [...NEUE_PKG_RULES, ...BESTEHEND];
  for (const e of LEXIKON) for (const p of e.pakete || []) {
    const r = regeln.find((x) => x.pkg === p);
    assert.ok(r, e.id + ": keine Regel für " + p);
    assert.ok(r.re.test(e.einfuegen), e.id + ": Regel " + p + " trifft nicht");
  }
});

test("ein Wort im Namen zählt mehr als dasselbe Stichwort («pfeil»)", () => {
  assert.match(erster("pfeil").name.de, /Pfeil/);
});

test("«einheit» findet Einheiten, keine chemischen Formeln", () => {
  const top = suche(ALLE, "einheit").slice(0, 8).map((e) => e.befehl || "");
  assert.ok(top.some((b) => /\\S?I\{|\\si\{|\\SI\{/.test(b)), String(top));
  assert.equal(top.some((b) => b.startsWith("\\ce{")), false, String(top));
});
