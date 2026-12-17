/* Farbpaletten
 * Grundfarben (Pflicht, auch für ältere Versionen):  bg = Arbeitsfläche, paper = Menüs & Fenster,
 *   ink = Text in Menüs & Fenstern, accent = Akzent.
 * Bereiche (optional, je Hintergrund + Text):  top/topInk = Kopfleiste, ribbon/ribbonInk = Werkzeugleiste,
 *   side/sideInk = Seitenleiste, sheet/sheetInk = Blatt.
 * Alle abgeleiteten Töne werden hier als deckende Farben berechnet (keine Transparenz, kein Mischen im Browser). */

export const BUILTIN_PALETTES = [
  { id: "standard", name: { de: "Standard", en: "Standard" }, colors: { bg: "#efece5", paper: "#fffdf8", ink: "#23211d", accent: "#2f6b62" } },
  { id: "rot-grau", name: { de: "Rot-Grau", en: "Red & grey" }, colors: { bg: "#e4e4e7", paper: "#ffffff", ink: "#212226", accent: "#b3261e", top: "#2b2c31", topInk: "#f1f1f3", side: "#f4f4f5" } },
  { id: "ozean", name: { de: "Ozean", en: "Ocean" }, colors: { bg: "#e4ecf3", paper: "#fbfdff", ink: "#1a2632", accent: "#1f5f99" } },
  { id: "lavendel", name: { de: "Lavendel", en: "Lavender" }, colors: { bg: "#ebe8f2", paper: "#fdfcff", ink: "#25212e", accent: "#6b4fa3" } },
  { id: "sand", name: { de: "Sand", en: "Sand" }, colors: { bg: "#efe6d6", paper: "#fffaf1", ink: "#2b241a", accent: "#a65d1c" } },
  { id: "wald", name: { de: "Wald", en: "Forest" }, colors: { bg: "#e5ebe2", paper: "#fbfdf8", ink: "#1e261c", accent: "#3f7a2e" } },
  { id: "nacht", name: { de: "Nacht (dunkel)", en: "Night (dark)" }, colors: { bg: "#15171b", paper: "#1f2228", ink: "#e6e3dc", accent: "#5fb3a3" } },
  { id: "graphit", name: { de: "Graphit (dunkel)", en: "Graphite (dark)" }, colors: { bg: "#19191b", paper: "#252528", ink: "#ececec", accent: "#e0645c" } },
  { id: "nacht-weiss", name: { de: "Dunkel mit weissem Blatt", en: "Dark with white sheet" }, colors: { bg: "#1b1d22", paper: "#24272e", ink: "#e6e3dc", accent: "#5fb3a3", sheet: "#ffffff", sheetInk: "#1d1d1f" } },
];

export const DEFAULT_COLORS = BUILTIN_PALETTES[0].colors;
export const BASE_KEYS = ["bg", "paper", "ink", "accent"];
export const AREA_KEYS = ["top", "topInk", "ribbon", "ribbonInk", "side", "sideInk", "sheet", "sheetInk"];
export const ALL_KEYS = [...BASE_KEYS, ...AREA_KEYS];

const HEX = /^#[0-9a-fA-F]{6}$/;
export function validColors(c) { return !!c && BASE_KEYS.every((k) => HEX.test(c[k] || "")); }

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
/** a zu Anteil t über b legen → deckende Farbe */
export function mix(a, b, t) { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v * t + y[i] * (1 - t))); }
function luminance(h) {
  const v = rgb(h).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
const dark = (h) => luminance(h) < 0.3;
export function isDark(colors) { return dark(resolveColors(colors).sheet); }

/** Fehlende Bereichsfarben aus den Grundfarben ergänzen → vollständige Palette */
export function resolveColors(c) {
  if (!validColors(c)) c = DEFAULT_COLORS;
  const r = {};
  BASE_KEYS.forEach((k) => (r[k] = c[k].toLowerCase()));
  const def = {
    top: r.paper, topInk: r.ink,
    ribbon: mix(r.paper, r.bg, 0.72), ribbonInk: r.ink,
    side: mix(r.paper, r.bg, 0.55), sideInk: r.ink,
    sheet: r.paper, sheetInk: r.ink,
  };
  AREA_KEYS.forEach((k) => (r[k] = HEX.test(c[k] || "") ? c[k].toLowerCase() : def[k]));
  return r;
}

/** Alle Töne eines Bereichs aus Fläche + Text (+ Akzent) */
function areaVars(surface, ink, accent) {
  const d = dark(surface);
  return {
    "--paper": surface,
    "--ink": ink,
    "--ink-2": mix(ink, surface, 0.72),
    "--ink-3": mix(ink, surface, 0.5),
    "--cmd": mix(ink, surface, 0.58),
    "--line": mix(ink, surface, d ? 0.2 : 0.14),
    "--bg": mix(ink, surface, d ? 0.1 : 0.07),        // Hover / Schaltergruppen
    "--soft2": mix(ink, surface, d ? 0.09 : 0.06),
    "--field": d ? mix(ink, surface, 0.06) : mix("#ffffff", surface, 0.6),
    "--accent-soft": mix(accent, surface, d ? 0.24 : 0.14),
    "--sel": mix(accent, surface, d ? 0.38 : 0.26),
    "--warn-soft": mix("#b7791f", surface, d ? 0.25 : 0.14),
    "--err-soft": mix("#b4442f", surface, d ? 0.25 : 0.12),
    "--link": d ? mix("#7fb2ef", ink, 0.85) : mix("#2a74c9", ink, 0.82),
    "--link-line": mix(d ? "#7fb2ef" : "#2a74c9", surface, 0.45),
    "--cite-bg": mix("#6a55a8", surface, d ? 0.3 : 0.15),
    "--cite-ink": d ? mix("#b9a8ec", ink, 0.8) : mix("#6a55a8", ink, 0.75),
    "--img-bg": mix("#3d6aa0", surface, d ? 0.3 : 0.13),
    "--img-ink": d ? mix("#9cc0ec", ink, 0.8) : mix("#3d6aa0", ink, 0.75),
    "color-scheme": d ? "dark" : "light",
  };
}
const block = (sel, vars) => sel + " {" + Object.entries(vars).map(([k, v]) => k + ":" + v).join(";") + "}";

/** Schwarz oder Weiss, je nachdem was auf der Farbe besser lesbar ist: der Kontrast ist so bei jeder Farbe mindestens 4.5 : 1 */
export function bestInk(h) { const l = luminance(h); return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? "#ffffff" : "#000000"; }

/** Palette auf die ganze Oberfläche anwenden */
export function applyColors(colors) {
  const r = resolveColors(colors);
  const onAccent = luminance(r.accent) > 0.45 ? "#111111" : "#ffffff";
  const css = [
    block(":root", { "--desk": r.bg, "--accent": r.accent, "--on-accent": onAccent, "--chat-ink": bestInk(r.accent), ...areaVars(r.paper, r.ink, r.accent) }),
    block(".topbar", areaVars(r.top, r.topInk, r.accent)),
    block(".ribbon", areaVars(r.ribbon, r.ribbonInk, r.accent)),
    block(".side", areaVars(r.side, r.sideInk, r.accent)),
    block(".paper", areaVars(r.sheet, r.sheetInk, r.accent)),
    // Menüs und Fenster immer in ihren eigenen Farben, egal wo sie im Dokument hängen
    block(".menu, .modal, .tw-bar", areaVars(r.paper, r.ink, r.accent)),
    // Formel-Vorschau steht im Dokument: Farben des Blatts, damit sie immer lesbar ist
    block(".cm-preview-inline, .cm-preview-block", areaVars(r.sheet, r.sheetInk, r.accent)),
  ].join("\n");
  let el = document.getElementById("palette-css");
  if (!el) { el = document.createElement("style"); el.id = "palette-css"; document.head.appendChild(el); }
  el.textContent = css;
  document.documentElement.classList.toggle("theme-dark", dark(r.sheet));
}
