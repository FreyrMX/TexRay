/* Reine Parser-Funktionen für Formatierungen (ohne Editor-Abhängigkeiten) */

export function matchBrace(text, open) {
  let d = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") { i++; continue; }
    if (c === "%") { const nl = text.indexOf("\n", i); if (nl < 0) return -1; i = nl; continue; }
    if (c === "{") d++;
    else if (c === "}") { d--; if (d === 0) return i; }
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Farben                                                              */
/* ------------------------------------------------------------------ */
const XC = {
  red: [255, 0, 0], green: [0, 255, 0], blue: [0, 0, 255], cyan: [0, 255, 255], magenta: [255, 0, 255],
  yellow: [255, 255, 0], black: [0, 0, 0], white: [255, 255, 255], gray: [128, 128, 128], darkgray: [64, 64, 64],
  lightgray: [191, 191, 191], brown: [191, 128, 64], lime: [191, 255, 0], olive: [128, 128, 0], orange: [255, 128, 0],
  pink: [255, 191, 191], purple: [191, 0, 64], teal: [0, 128, 128], violet: [128, 0, 128],
};

function hexToRgb(h) {
  h = h.replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** LaTeX-Farbangabe (Name, Name!50, Name!30!Name2, HTML-Hex, rgb) → CSS-Farbe oder null */
export function cssColor(spec, model) {
  if (!spec) return null;
  spec = spec.trim();
  if (model === "HTML") { const c = hexToRgb(spec); return c ? `rgb(${c.join(",")})` : null; }
  if (model === "rgb") { const v = spec.split(",").map(Number); return v.length === 3 && v.every((x) => x >= 0 && x <= 1) ? `rgb(${v.map((x) => Math.round(x * 255)).join(",")})` : null; }
  if (model === "RGB") { const v = spec.split(",").map(Number); return v.length === 3 ? `rgb(${v.join(",")})` : null; }
  const parts = spec.split("!");
  let c = XC[parts[0]];
  if (!c) return null;
  for (let i = 1; i < parts.length; i += 2) {
    const pct = Number(parts[i]);
    const other = parts[i + 1] ? XC[parts[i + 1]] : XC.white;
    if (isNaN(pct) || !other) break;
    c = c.map((x, k) => Math.round((x * pct + other[k] * (100 - pct)) / 100));
  }
  return `rgb(${c.join(",")})`;
}

/**
 * Findet \textcolor, \colorbox, \hlc und \href mit zwei Argumenten.
 * Rückgabe: { cmd, from, opt, a1, contentFrom, contentTo, end }
 */
export function parseTwoArgCmds(text) {
  const out = [];
  const re = /\\(textcolor|colorbox|hlc|href)(\[[^\]]*\])?\{/g;
  let m;
  while ((m = re.exec(text))) {
    const from = m.index;
    const o1 = from + m[0].length - 1;
    const c1 = matchBrace(text, o1);
    if (c1 < 0) continue;
    const o2 = c1 + 1;
    if (text[o2] !== "{") continue;
    const c2 = matchBrace(text, o2);
    if (c2 < 0) continue;
    out.push({ cmd: m[1], from, opt: m[2] ? m[2].slice(1, -1) : null, a1: text.slice(o1 + 1, c1), contentFrom: o2 + 1, contentTo: c2, end: c2 + 1 });
  }
  return out;
}

export function colorOf(c) {
  if (c.cmd === "hlc") return cssColor(c.a1, "HTML");
  return cssColor(c.a1, c.opt);
}

/* ------------------------------------------------------------------ */
/* Schriftgrössen  {\large ...}                                        */
/* ------------------------------------------------------------------ */
export const SIZES = {
  tiny: 0.5, scriptsize: 0.7, footnotesize: 0.8, small: 0.9, normalsize: 1,
  large: 1.2, Large: 1.44, LARGE: 1.73, huge: 2.07, Huge: 2.49,
};
/* Grösse in pt: {\fontsize{14pt}{16.8pt}\selectfont …} – als «Grösse» gilt dann die Zahl (14) statt eines Namens */
export const SIZE_OPEN = "\\{\\\\(?:(tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge)(?:[ \\t]+|(?=\\\\))|fontsize\\{(\\d+(?:\\.\\d+)?)(?:pt)?\\}\\{[^{}]*\\}\\\\selectfont(?:[ \\t]+|(?=[\\\\}])))";
const fmtPt = (x) => String(Math.round(x * 100) / 100);
/** Öffnender Teil einer Grössen-Gruppe: Name (large …) oder Zahl in pt */
export function sizeOpen(size) {
  return typeof size === "number" ? `{\\fontsize{${fmtPt(size)}pt}{${fmtPt(size * 1.2)}pt}\\selectfont ` : `{\\${size} `;
}
/** Grösse relativ zur Grundschrift (für die Anzeige im Editor) */
export function sizeEm(size, basePt) { return typeof size === "number" ? size / (basePt || 10) : SIZES[size] || 1; }
export function parseSizeGroups(text) {
  const out = [];
  const re = new RegExp(SIZE_OPEN, "g");
  let m;
  while ((m = re.exec(text))) {
    if (m.index > 0 && text[m.index - 1] === "\\") continue;
    const close = matchBrace(text, m.index);
    if (close < 0) continue;
    out.push({ size: m[1] || +m[2], from: m.index, contentFrom: m.index + m[0].length, contentTo: close, end: close + 1 });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Tabellen                                                            */
/* ------------------------------------------------------------------ */
export function findTables(text) {
  const out = [];
  const re = /\\begin\{tabular\}/g;
  let m;
  while ((m = re.exec(text))) {
    const e = text.indexOf("\\end{tabular}", m.index);
    if (e < 0) break;
    out.push({ from: m.index, to: e + "\\end{tabular}".length });
    re.lastIndex = e;
  }
  return out;
}

function splitTop(s, isSep) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\") {
      const len = depth === 0 ? isSep(s, i) : 0;
      if (len) { parts.push(s.slice(start, i)); i += len - 1; start = i + 1; continue; }
      i++; continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (depth === 0 && ch === "&" && isSep === cellSep) { parts.push(s.slice(start, i)); start = i + 1; }
  }
  parts.push(s.slice(start));
  return parts;
}
function rowSep(s, i) {
  if (s[i + 1] !== "\\") return 0;
  const opt = /^\[[^\]]*\]/.exec(s.slice(i + 2));
  return 2 + (opt ? opt[0].length : 0);
}
function cellSep() { return 0; }

export function parseTabular(src) {
  const b = /\\begin\{tabular\}(\[[^\]]*\])?\{/.exec(src);
  if (!b) return null;
  const so = b.index + b[0].length - 1;
  const sc = matchBrace(src, so);
  if (sc < 0) return null;
  const spec = src.slice(so + 1, sc);
  const ei = src.lastIndexOf("\\end{tabular}");
  if (ei < sc) return null;
  const indent = /^[ \t]*/.exec(src)[0];
  const body = src.slice(sc + 1, ei);
  const style = /\\(toprule|midrule|bottomrule)/.test(body) ? "booktabs" : /\\hline/.test(body) ? "hline" : "none";
  const hasV = spec.includes("|");
  const aligns = [];
  for (let i = 0; i < spec.length; i++) {
    const ch = spec[i];
    if ("lcrX".includes(ch)) aligns.push(ch);
    else if ("pmb".includes(ch) && spec[i + 1] === "{") { const c = matchBrace(spec, i + 1); if (c < 0) return null; aligns.push(spec.slice(i, c + 1)); i = c; }
    else if ("@<>!".includes(ch) && spec[i + 1] === "{") { const c = matchBrace(spec, i + 1); if (c < 0) return null; i = c; }
    else if (ch === "*") return null; // *{3}{c} wird nicht unterstützt → Code-Ansicht
  }
  if (!aligns.length) return null;
  const rows = [];
  for (let chunk of splitTop(body, rowSep)) {
    chunk = chunk.replace(/(^|[^\\])%.*$/gm, "$1").replace(/\\(hline|toprule|midrule|bottomrule)\b/g, "").replace(/\\cline\{[^}]*\}/g, "");
    if (!chunk.trim()) continue;
    rows.push(splitTop(chunk, cellSep).map((c) => c.trim()));
  }
  if (!rows.length) rows.push(aligns.map(() => ""));
  const maxc = Math.max(aligns.length, ...rows.map((r) => r.length));
  while (aligns.length < maxc) aligns.push("l");
  for (const r of rows) while (r.length < maxc) r.push("");
  return { aligns, rows, style, hasV, indent, opt: b[1] || "" };
}

const escAmp = (s) => s.replace(/(^|[^\\])&/g, "$1\\&").replace(/\n/g, " ");

export function serializeTabular(md) {
  const I = md.indent, I2 = I + "  ";
  const spec = md.hasV ? "|" + md.aligns.join("|") + "|" : md.aligns.join("");
  const L = [I + "\\begin{tabular}" + md.opt + "{" + spec + "}"];
  const rule = md.style === "booktabs" ? ["\\toprule", "\\midrule", "\\bottomrule"] : md.style === "hline" ? ["\\hline", "\\hline", "\\hline"] : null;
  if (rule) L.push(I2 + rule[0]);
  md.rows.forEach((r, i) => {
    L.push(I2 + r.map(escAmp).join(" & ") + " \\\\");
    if (i < md.rows.length - 1) {
      if (rule && i === 0) L.push(I2 + rule[1]);
      else if (md.style === "hline" && md.hasV) L.push(I2 + "\\hline");
    }
  });
  if (rule) L.push(I2 + rule[2]);
  L.push(I + "\\end{tabular}");
  return L.join("\n");
}

/* Tabellen mit \multicolumn, \cmidrule, Farben usw.: nur anzeigen (bearbeiten per Doppelklick im Code),
   damit beim Speichern nichts davon verloren geht */
export function isComplexTabular(src) {
  if (/\\(multicolumn|multirow|cmidrule|cline|rowcolor|cellcolor|columncolor|addlinespace|specialrule|hhline|makecell|shortstack|newline|parbox)\b|\\\\\s*\[/.test(src)) return true;
  return (src.match(/\\midrule\b/g) || []).length > 1;
}
const RULE_RE = /^\s*\\(toprule|midrule|bottomrule|hline|cmidrule|cline|specialrule|addlinespace)\b(\([^)]*\))?(\[[^\]]*\])?(\{([^}]*)\})?(\{[^}]*\})?(\{[^}]*\})?/;
export function parseTabularRich(src) {
  const md = parseTabular(src);
  if (!md) return null;
  const b = /\\begin\{tabular\}(\[[^\]]*\])?\{/.exec(src);
  const sc = matchBrace(src, b.index + b[0].length - 1);
  const body = src.slice(sc + 1, src.lastIndexOf("\\end{tabular}"));
  const rows = [];
  let pending = [];
  const takeRules = (chunk) => {
    let m;
    while ((m = RULE_RE.exec(chunk))) {
      const t = m[1];
      if (t === "cmidrule" || t === "cline") {
        const r = /(\d+)\s*-\s*(\d+)/.exec(m[5] || "");
        if (r) pending.push({ type: "part", from: +r[1], to: +r[2] });
      } else if (t !== "addlinespace") pending.push({ type: t === "toprule" || t === "bottomrule" ? "thick" : "thin" });
      chunk = chunk.slice(m[0].length);
    }
    return chunk;
  };
  for (let chunk of splitTop(body, rowSep)) {
    chunk = chunk.replace(/(^|[^\\])%.*$/gm, "$1");
    chunk = takeRules(chunk);
    if (!chunk.trim()) continue;
    const cells = splitTop(chunk, cellSep).map((c) => {
      c = c.trim();
      const mc = /^\\multicolumn\{(\d+)\}\{([^}]*)\}\{/.exec(c);
      if (mc) {
        const close = matchBrace(c, mc[0].length - 1);
        const al = (/[lcr]/.exec(mc[2]) || ["l"])[0];
        return { src: c.slice(mc[0].length, close < 0 ? undefined : close), span: +mc[1], align: al, vr: /\|\s*$/.test(mc[2]) };
      }
      return { src: c, span: 1 };
    });
    rows.push({ cells, above: pending });
    pending = [];
  }
  return { aligns: md.aligns, hasV: md.hasV, rows, below: pending };
}
