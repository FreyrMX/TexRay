import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

// pdf.js-Worker als Text einbetten (PDF-Grafiken im Editor)
const pdfWorker = fs.readFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "utf8");
const r = await build({ entryPoints: ["src/main.js"], bundle: true, minify: true, format: "iife", write: false, target: "es2022", define: { __PDF_WORKER__: JSON.stringify(pdfWorker) } });
let js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

const kdir = "node_modules/katex/dist";
let kcss = fs.readFileSync(path.join(kdir, "katex.min.css"), "utf8");
kcss = kcss.replace(/src:([^;}]+)/g, (all, srcs) => {
  const m = /url\((fonts\/[^)]+\.woff2)\)/.exec(srcs);
  if (!m) return all;
  const b64 = fs.readFileSync(path.join(kdir, m[1])).toString("base64");
  return `src:url(data:font/woff2;base64,${b64}) format("woff2")`;
});

// Computer Modern (wie im PDF) für die Schreibansicht – damit Zeilen gleich umbrechen
const cmdir = "node_modules/computer-modern/fonts";
const CMU = [["CMU Serif", "cmu-serif-500-roman", 400, "normal"], ["CMU Serif", "cmu-serif-500-italic", 400, "italic"], ["CMU Serif", "cmu-serif-700-roman", 700, "normal"], ["CMU Serif", "cmu-serif-700-italic", 700, "italic"],
  ["CMU Sans Serif", "cmu-sans-serif-500-roman", 400, "normal"], ["CMU Sans Serif", "cmu-sans-serif-700-roman", 700, "normal"]];
const cmfonts = fs.existsSync(cmdir) ? CMU.map(([fam, file, w, st]) => `@font-face{font-family:"${fam}";src:url(data:font/woff2;base64,${fs.readFileSync(path.join(cmdir, file + ".woff2")).toString("base64")}) format("woff2");font-weight:${w};font-style:${st};font-display:block}`).join("\n") : "";
const css = fs.readFileSync("src/app.css", "utf8").replace("/*CMFONTS*/", () => cmfonts);
let html = fs.readFileSync("src/template.html", "utf8");
html = html.replace("/*KATEX*/", () => kcss).replace("/*APPCSS*/", () => css).replace("/*APPJS*/", () => js);
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.html", html);
console.log("dist/index.html", (html.length / 1024).toFixed(0) + " KB");
