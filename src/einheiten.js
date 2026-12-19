/* TexRay – siunitx im Editor lesbar zeigen: \SI{9.81}{\metre\per\second\squared} → «9.81 m/s²»
   Nur für die Anzeige im Editor; das PDF setzt siunitx selbst. */

const EINHEIT = {
  metre: "m", meter: "m", gram: "g", kilogram: "kg", second: "s", ampere: "A", kelvin: "K", mole: "mol", candela: "cd",
  newton: "N", joule: "J", watt: "W", volt: "V", ohm: "Ω", coulomb: "C", farad: "F", henry: "H", tesla: "T", weber: "Wb",
  siemens: "S", hertz: "Hz", pascal: "Pa", becquerel: "Bq", gray: "Gy", sievert: "Sv", lumen: "lm", lux: "lx", katal: "kat",
  radian: "rad", steradian: "sr", degreeCelsius: "°C", celsius: "°C", litre: "L", liter: "L", tonne: "t", hour: "h",
  minute: "min", day: "d", degree: "°", arcminute: "′", arcsecond: "″", percent: "%", bar: "bar", electronvolt: "eV",
  angstrom: "Å", astronomicalunit: "au", dalton: "Da", hectare: "ha", neper: "Np", bel: "B", decibel: "dB", atomicmassunit: "u",
  kWh: "kWh",
};
const VORSATZ = {
  quecto: "q", ronto: "r", yocto: "y", zepto: "z", atto: "a", femto: "f", pico: "p", nano: "n", micro: "µ", milli: "m",
  centi: "c", deci: "d", deca: "da", deka: "da", hecto: "h", kilo: "k", mega: "M", giga: "G", tera: "T", peta: "P",
  exa: "E", zetta: "Z", yotta: "Y", ronna: "R", quetta: "Q",
};
const HOCH = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "+": "⁺", ".": "·" };
const hoch = (s) => [...String(s)].map((c) => HOCH[c] ?? c).join("");

/** Zahl wie siunitx ungefähr: 1e3 → 1 × 10³, ± bleibt, Leerzeichen weg */
export function zahl(s) {
  let t = String(s).trim().replace(/\s+/g, "");
  t = t.replace(/\\pm|\+-/g, " ± ").replace(/\\times|x(?=\d)/g, " × ");
  t = t.replace(/(\d)[eE]([-+]?\d+)/g, (_, a, e) => `${a} × 10${hoch(e.replace(/^\+/, ""))}`);
  return t.replace(/^\s+|\s+$/g, "");
}

/** Einheit aus Makros (\kilo\metre\per\hour) oder als Text (m/s^2, m.s^{-2}) */
export function einheit(s) {
  const src = String(s).trim();
  if (!/\\[a-zA-Z]/.test(src)) {
    return src
      .replace(/\^\{?([-+]?\d+)\}?/g, (_, e) => hoch(e))
      .replace(/~|\./g, "·").replace(/\s+/g, " ");
  }
  const oben = [], unten = [];
  let vorsatz = "", per = false, quadratVor = "";
  const toks = src.match(/\\[a-zA-Z]+(\{[^{}]*\})?|[^\\\s]+/g) || [];
  let letzte = null; // [liste, index] der zuletzt gesetzten Einheit
  for (const tok of toks) {
    const m = /^\\([a-zA-Z]+)(?:\{([^{}]*)\})?$/.exec(tok);
    if (!m) { (per ? unten : oben).push(tok); letzte = [per ? unten : oben, (per ? unten : oben).length - 1]; per = false; continue; }
    const [, n, arg] = m;
    if (n === "per") { per = true; continue; }
    if (n in VORSATZ) { vorsatz += VORSATZ[n]; continue; }
    if (n === "square" || n === "cubic") { quadratVor = n === "square" ? "²" : "³"; continue; }
    if (n === "squared" || n === "cubed" || n === "tothe" || n === "raiseto") {
      if (letzte) letzte[0][letzte[1]] += n === "squared" ? "²" : n === "cubed" ? "³" : hoch(arg || "");
      continue;
    }
    const e = EINHEIT[n];
    const text = vorsatz + (e ?? n) + quadratVor;
    vorsatz = ""; quadratVor = "";
    const ziel = per ? unten : oben;
    ziel.push(text);
    letzte = [ziel, ziel.length - 1];
    per = false;
  }
  const o = oben.join("·"), u = unten.join("·");
  if (!u) return o;
  return (o || "1") + "/" + (unten.length > 1 ? "(" + u + ")" : u);
}

/** Anzeigetext für einen siunitx-Befehl; args = Inhalte der {}-Argumente */
export function siAnzeige(cmd, args) {
  switch (cmd) {
    case "SI": case "qty": return zahl(args[0] || "") + " " + einheit(args[1] || "");
    case "si": case "unit": return einheit(args[0] || "");
    case "num": return zahl(args[0] || "");
    case "ang": return zahl(args[0] || "") + "°";
    default: return null;
  }
}
