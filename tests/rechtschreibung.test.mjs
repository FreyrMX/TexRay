import { test } from "node:test";
import assert from "node:assert/strict";
import { woerterIn, neuerSpeicher } from "../src/rechtschreibung.js";

const nur = (t) => woerterIn(t).map((w) => w.wort);

test("Wörter mit Umlauten, Lage stimmt", () => {
  const t = "Die Körper fallen schneler.";
  const w = woerterIn(t);
  assert.deepEqual(w.map((x) => x.wort), ["Die", "Körper", "fallen", "schneler"]);
  assert.equal(t.slice(w[3].von, w[3].bis), "schneler");
});

test("Abkürzungen, einzelne Buchstaben, Zahlen und Adressen werden ausgelassen", () => {
  assert.deepEqual(nur("Das PDF der ETH, Variable x und 3D-Druck"), ["Das", "der", "Variable", "und", "Druck"]);
  assert.deepEqual(nur("siehe www.texray.org oder z.B. hier"), ["siehe", "oder", "hier"]);
});

test("Bindestrich-Wörter in Teilen, Apostroph bleibt im Wort", () => {
  assert.deepEqual(nur("Newton-Gesetz it's"), ["Newton", "Gesetz", "it's"]);
});

test("Speicher fragt jedes Wort nur einmal nach", async () => {
  const fragen = [];
  const sp = neuerSpeicher(async (s, w) => { fragen.push([s, w]); return w.map((x) => x !== "schneler"); });
  assert.equal(await sp.nachfragen("de", ["Die", "schneler", "Die"]), true);
  assert.equal(await sp.nachfragen("de", ["schneler"]), false);
  assert.equal(sp.falsch("de", "schneler"), true);
  assert.equal(sp.falsch("de", "Die"), false);
  assert.equal(sp.falsch("en", "schneler"), false);
  assert.deepEqual(fragen, [["de", ["Die", "schneler"]]]);
});

test("Bereich mitten im Wort: das ganze Wort wird genommen", () => {
  const t = "Die Fallbeschleunigung ist gross";
  assert.deepEqual(woerterIn(t, 8, 15).map((w) => w.wort), ["Fallbeschleunigung"]);
});
