import { test } from "node:test";
import assert from "node:assert/strict";
import { MENUE, leer, anordnung, setzeSicht, verschiebe, zuruecksetzen, findeEl, setzeAbstand, setzeZeilen, zeilen } from "../src/menue.js";

const AUSGEBLENDET = [
  "Begriffsliste", "Listenstil", "Code-Block", "Überschrift ohne Nummer", "Kapitälchen", "Schreibmaschine", "Serifenlos",
  "Umrahmen", "Ohne Einzug beginnen", "Zahl mit Einheit", "Formel einrahmen", "Unterschrift", "Bilder nebeneinander",
  "Tabelle über mehrere Seiten", "Definition", "Satz / Lemma / Beweis", "Beispiel", "Randnotiz", "Emoji", "Zusammenfassung",
  "Abbildungsverzeichnis", "Tabellenverzeichnis", "Anhang beginnen", "Einzelne Seite quer", "Ein- oder beidseitig",
  "Seitenzahlen", "Untertitel / Schule", "Tiefe im Inhaltsverzeichnis", "Nummern pro Kapitel", "Links im PDF",
  "Präambel", "Pakete", "Wasserzeichen «Entwurf»", "Zeilennummern", "Notiz im PDF",
];
const alleEl = () => MENUE.flatMap((t) => t.bloecke.flatMap((b) => b.el));

test("Tabs in der neuen Ordnung", () => {
  assert.deepEqual(MENUE.map((t) => t.id), ["start", "insert", "layout", "doc", "check"]);
  assert.deepEqual(MENUE.map((t) => t.name), ["Start", "Einfügen", "Layout", "Dokument", "Prüfen"]);
});

test("Blöcke pro Tab wie im Entwurf", () => {
  const namen = Object.fromEntries(MENUE.map((t) => [t.id, t.bloecke.map((b) => b.name)]));
  assert.deepEqual(namen.start, ["Absatz", "Schrift", "Farbe & Grösse", "Abstand"]);
  assert.deepEqual(namen.insert, ["Formeln", "Bilder & Zeichnen", "Tabellen", "Kästen", "Verweise", "Aufbau"]);
  assert.deepEqual(namen.layout, ["Seite", "Ränder", "Spalten", "Schrift & Abstand", "Kopf & Fuss"]);
  assert.deepEqual(namen.doc, ["Angaben", "Sprache & Art", "Nummerierung", "Links", "Für Fortgeschrittene"]);
  assert.deepEqual(namen.check, ["Rechtschreibung", "Schreibhilfen", "Aufräumen", "Überarbeiten"]);
});

test("Standardmässig ausgeblendet ist genau die Liste aus dem Entwurf", () => {
  const aus = alleEl().filter((e) => !e.standard).map((e) => e.text);
  assert.deepEqual([...aus].sort(), [...AUSGEBLENDET].sort());
});

test("ids sind eindeutig, jedes Element tut etwas", () => {
  const ids = [...MENUE.map((t) => t.id), ...MENUE.flatMap((t) => t.bloecke.map((b) => b.id)), ...alleEl().map((e) => e.id)];
  assert.equal(new Set(ids).size, ids.length);
  for (const e of alleEl()) assert.ok(e.act || e.menu || e.feldId || e.befehl || e.knopfId, "ohne Funktion: " + e.id);
});

test("ohne Anpassung: Standard-Reihenfolge und -Sichtbarkeit", () => {
  const a = anordnung(MENUE, leer(), true);
  const start = a.find((t) => t.tab.id === "start");
  assert.deepEqual(start.bloecke.map((b) => b.block.name), ["Absatz", "Schrift", "Farbe & Grösse", "Abstand"]);
  const absatz = start.bloecke[0];
  assert.ok(absatz.sichtbar.some((e) => e.text === "Zitat"));
  assert.ok(absatz.versteckt.some((e) => e.text === "Code-Block"));
});

test("setzeSicht speichert nur Abweichungen", () => {
  const zitat = alleEl().find((e) => e.text === "Zitat");
  let a = setzeSicht(leer(), zitat.id, false);
  assert.equal(a.sicht[zitat.id], false);
  a = setzeSicht(a, zitat.id, true);
  assert.equal(zitat.id in a.sicht, false);
});

test("alles ausgeblendet: Block bleibt mit leerer Sichtbar-Liste", () => {
  let a = leer();
  const tabellen = MENUE.find((t) => t.id === "insert").bloecke.find((b) => b.name === "Tabellen");
  for (const e of tabellen.el) a = setzeSicht(a, e.id, false);
  const b = anordnung(MENUE, a, true).find((t) => t.tab.id === "insert").bloecke.find((x) => x.block.id === tabellen.id);
  assert.ok(b);
  assert.deepEqual(b.sichtbar, []);
  assert.equal(b.versteckt.length, tabellen.el.length);
});

test("verschiebe ordnet Blöcke innerhalb des Tabs um", () => {
  const ids = MENUE[0].bloecke.map((b) => b.id);
  const a = verschiebe(leer(), MENUE, "start", ids[3], 0);
  const neu = anordnung(MENUE, a, true)[0].bloecke.map((b) => b.block.id);
  assert.deepEqual(neu, [ids[3], ids[0], ids[1], ids[2]]);
});

test("verschiebe ignoriert Blöcke aus anderen Tabs", () => {
  const fremd = MENUE[1].bloecke[0].id;
  const a = verschiebe(leer(), MENUE, "start", fremd, 0);
  assert.deepEqual(anordnung(MENUE, a, true)[0].bloecke.map((b) => b.block.id), MENUE[0].bloecke.map((b) => b.id));
});

test("unbekannte ids aus alter oder neuer Version werden ignoriert", () => {
  const ids = MENUE[0].bloecke.map((b) => b.id);
  const a = { v: 1, reihenfolge: { start: ["gibts-nicht", ids[2], ids[0]], weg: ["x"] }, sicht: { "gibts-auch-nicht": true } };
  const neu = anordnung(MENUE, a, true)[0].bloecke.map((b) => b.block.id);
  assert.equal(neu.length, ids.length);
  assert.deepEqual([...neu].sort(), [...ids].sort());
  assert.ok(neu.indexOf(ids[2]) < neu.indexOf(ids[0]), "gespeicherte Reihenfolge bleibt");
});

test("neuer Block ohne gespeicherte Position kommt hinter seinen Standard-Vorgänger", () => {
  const ids = MENUE[0].bloecke.map((b) => b.id);
  // gespeichert wurde, als es Block ids[1] noch nicht gab
  const a = { v: 1, reihenfolge: { start: [ids[2], ids[0], ids[3]] }, sicht: {} };
  const neu = anordnung(MENUE, a, true)[0].bloecke.map((b) => b.block.id);
  assert.deepEqual(neu, [ids[2], ids[0], ids[1], ids[3]]);
});

test("zuruecksetzen betrifft nur den einen Tab", () => {
  const s = MENUE[0].bloecke[0].el[0], i = MENUE[1].bloecke[0].el[0];
  let a = setzeSicht(setzeSicht(leer(), s.id, false), i.id, false);
  a = verschiebe(a, MENUE, "start", MENUE[0].bloecke[2].id, 0);
  a = zuruecksetzen(a, MENUE, "start");
  assert.equal(s.id in a.sicht, false);
  assert.equal(a.sicht[i.id], false);
  assert.equal(a.reihenfolge.start, undefined);
});

test("Desktop-Elemente fehlen in der Web-Version", () => {
  const desk = alleEl().filter((e) => e.nur === "desk");
  assert.ok(desk.length > 0);
  const web = anordnung(MENUE, leer(), false).flatMap((t) => t.bloecke.flatMap((b) => [...b.sichtbar, ...b.versteckt]));
  for (const e of desk) assert.equal(web.includes(e), false);
});

test("findeEl findet Tab, Block und Element", () => {
  const e = alleEl().find((x) => x.text === "Merksatz");
  const f = findeEl(MENUE, e.id);
  assert.equal(f.tab.id, "insert");
  assert.equal(f.block.name, "Kästen");
  assert.equal(f.el, e);
  assert.equal(findeEl(MENUE, "nix"), null);
});

test("setzeAbstand: Lücke vor einem Block, gerundet und begrenzt", () => {
  const b = MENUE[0].bloecke[2].id;
  let a = setzeAbstand(leer(), b, 87.6);
  assert.equal(anordnung(MENUE, a, true)[0].bloecke[2].abstand, 88);
  assert.equal(anordnung(MENUE, a, true)[0].bloecke[1].abstand, 0);
  a = setzeAbstand(a, b, 5000);
  assert.equal(a.abstand[b], 1200);
  a = setzeAbstand(a, b, 3); // kleine Lücken rasten auf 0 ein
  assert.equal(b in a.abstand, false);
  assert.equal(setzeAbstand(leer(), "nix", 50).abstand.nix, undefined);
});

test("Abstand bleibt beim Verschieben, zuruecksetzen löscht ihn nur im Tab", () => {
  const s = MENUE[0].bloecke[1].id, i = MENUE[1].bloecke[1].id;
  let a = setzeAbstand(setzeAbstand(leer(), s, 40), i, 60);
  a = verschiebe(a, MENUE, "start", s, 0);
  assert.equal(a.abstand[s], 40);
  a = zuruecksetzen(a, MENUE, "start");
  assert.equal(s in a.abstand, false);
  assert.equal(a.abstand[i], 60);
});

test("Leistenhöhe: 1 bis 4 Zeilen, Standard 2, alte Speicherstände ohne Feld", () => {
  assert.equal(zeilen(leer()), 2);
  assert.equal(zeilen({ v: 1, reihenfolge: {}, sicht: {} }), 2);
  assert.equal(zeilen(setzeZeilen(leer(), 3)), 3);
  assert.equal(zeilen(setzeZeilen(leer(), 9)), 4);
  assert.equal(zeilen(setzeZeilen(leer(), 0)), 1);
  assert.equal(zeilen(zuruecksetzen(setzeZeilen(leer(), 3), MENUE, "start")), 3);
});
