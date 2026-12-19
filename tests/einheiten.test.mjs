import { test } from "node:test";
import assert from "node:assert/strict";
import { siAnzeige, einheit, zahl } from "../src/einheiten.js";

test("SI mit Makro-Einheiten wie im Fehlerbild", () => {
  assert.equal(siAnzeige("SI", ["9.81", "\\metre\\per\\second\\squared"]), "9.81 m/s²");
});

test("Vorsätze, square, mehrere Einheiten unter dem Bruch", () => {
  assert.equal(einheit("\\kilo\\metre\\per\\hour"), "km/h");
  assert.equal(einheit("\\square\\metre"), "m²");
  assert.equal(einheit("\\joule\\per\\kilogram\\per\\kelvin"), "J/(kg·K)");
  assert.equal(einheit("\\newton\\metre"), "N·m");
  assert.equal(einheit("\\micro\\ohm"), "µΩ");
  assert.equal(einheit("\\metre\\tothe{4}"), "m⁴");
});

test("Einheit als Text und Zahlen mit Exponent", () => {
  assert.equal(einheit("m/s^2"), "m/s²");
  assert.equal(einheit("m.s^{-2}"), "m·s⁻²");
  assert.equal(zahl("6.022e23"), "6.022 × 10²³");
  assert.equal(siAnzeige("num", ["1.5e-3"]), "1.5 × 10⁻³");
  assert.equal(siAnzeige("qty", ["3", "\\degreeCelsius"]), "3 °C");
  assert.equal(siAnzeige("si", ["\\percent"]), "%");
});
