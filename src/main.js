import { EditorState, EditorSelection, StateField, StateEffect, Compartment, Transaction, Prec } from "@codemirror/state";
import { EditorView, Decoration, WidgetType, keymap, drawSelection, lineNumbers, ViewPlugin } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab, indentMore, indentLess, isolateHistory } from "@codemirror/commands";
import { StreamLanguage, syntaxHighlighting, defaultHighlightStyle, bracketMatching, indentUnit } from "@codemirror/language";
import { closeBrackets } from "@codemirror/autocomplete";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import katex from "katex";
import "katex/contrib/mhchem";
import { tr, trEn, setLang, getLang, translateDom, LANGS, pickLang } from "./i18n.js";
import { applyColors, validColors } from "./themes.js";
import { initDesign } from "./design.js";
import { initProjects } from "./projects.js";
import { pdfFirstPage } from "./pdfthumb.js";
import { PKG_CATALOG, catalogEntry } from "./pkgcatalog.js";
import { initSocial } from "./social.js";
import { initBackstage } from "./backstage.js";
import { initRail } from "./rail.js";
import { initGroesse } from "./groesse.js";
import { initKontextmenue } from "./kontextmenue.js";
import { woerterIn, neuerSpeicher } from "./rechtschreibung.js";
import { siAnzeige } from "./einheiten.js";
import { initMenueleiste } from "./menueleiste.js";
import { BEFEHLE, NEUE_PKG_RULES, NEUE_MAKROS, NEUE_ENV_LABEL } from "./neue-befehle.js";
import { STANDARD_EINST, praeambelZeilen, klassenOptionen, koerperAnfang, koerperEnde, titelBauen, ausDokument } from "./dokeinstellungen.js";
import { initSteuerung } from "./steuerung.js";
import { initBericht } from "./bericht.js";
import { initAdminApp } from "./admin-app.js";
import { kopfPlatz, hfLine, parseHf, slotHtml, initKopfFuss } from "./kopffuss.js";
import { initUnterschrift } from "./unterschrift.js";
import { initZeichnen, ZeichnungWidget, ZEICHNUNG_SRC, ZEICHNUNG_LINE, ZEICHNUNG_S_LINE } from "./zeichnen.js";
const ZEICHNUNG_G = new RegExp(ZEICHNUNG_SRC, "g");
let zeichnen = null; // Zeichen-Werkzeug (wird unten eingerichtet, sobald der Editor steht)
/* gewählte Farbpalette sofort anwenden (bevor etwas gezeichnet wird) */
{ let p = null; try { p = JSON.parse(localStorage.getItem("texfeder.palette")); } catch {} applyColors(validColors(p) ? p : null); }
import { matchBrace, cssColor, parseTwoArgCmds, colorOf, SIZES, SIZE_OPEN, sizeOpen, sizeEm, parseSizeGroups, findTables, parseTabular, serializeTabular, isComplexTabular, parseTabularRich } from "./formatting.js";

/* ------------------------------------------------------------------ */
/* Beispieldokument                                                    */
/* ------------------------------------------------------------------ */
const SAMPLE = String.raw`\maketitle

\tableofcontents

\section{Einleitung}
Dieser Editor zeigt dein Dokument so, wie es später aussieht. Befehle wie \textbf{fett} oder \emph{kursiv} bleiben unsichtbar – wie in Word. Doppelklicke auf eine Stelle, dann siehst du den Code dieser Zeile; ganz oben unter „Code“ siehst du alles.

Formeln werden direkt angezeigt, zum Beispiel $E = mc^2$ oder $\sqrt{a^2+b^2}$. Doppelklicke auf eine Formel, um sie zu bearbeiten. Während du tippst, siehst du daneben eine Vorschau.

\section{Mathematik}
\subsection{Quadratische Gleichungen}
Die Lösungen von $ax^2+bx+c=0$ sind
\[
  x_{1,2} = \frac{-b \pm \sqrt{b^2-4ac}}{2a}
\]
Für die reellen Zahlen schreibt man $\mathbb{R}$. Das nötige Paket wird links automatisch ergänzt.

\begin{align}
  f(x) &= (x+1)^2 \\
       &= x^2 + 2x + 1
\end{align}

\section{Listen}
\label{sec:listen}
Aufzählungen sehen aus wie in Word:
\begin{itemize}
  \item Erster Punkt
  \item Zweiter Punkt mit Formel $\pi \approx 3.14$
  \item Drücke Enter für einen neuen Punkt, zweimal Enter beendet die Liste
\end{itemize}

Und nummeriert:
\begin{enumerate}
  \item Ideen sammeln
  \item Text schreiben
  \item PDF erstellen
\end{enumerate}

\section{Formatierung}
Text kann \textcolor[HTML]{D32F2F}{farbig}, \hlc{FFF59D}{markiert}, \sout{durchgestrichen} oder {\Large grösser} sein. Hochgestellt: m\textsuperscript{2}, tiefgestellt: H\textsubscript{2}O. Links sehen so aus: \href{https://www.overleaf.com}{Overleaf}.

\begin{center}
Dieser Absatz ist zentriert.
\end{center}

\begin{table}[h]
  \centering
  \begin{tabular}{lcr}
    \toprule
    Stoff & Dichte & Preis \\
    \midrule
    Wasser & 1.00 & 0.00 \\
    Eisen & 7.87 & 0.50 \\
    \bottomrule
  \end{tabular}
  \caption{Klicke in eine Zelle, um sie zu bearbeiten}
\end{table}

\section{Verweise}
Wie in Abschnitt \ref{sec:listen} gezeigt, werden Verweise zu kleinen Marken. Ein falscher Verweis wie \ref{sec:gibtsnicht} wird links unter Hinweise gemeldet.\footnote{Fussnoten werden ebenfalls zu Marken.} % Kommentare werden blass angezeigt
`;

const SAMPLE_EN = String.raw`\maketitle

\tableofcontents

\section{Introduction}
This editor shows your document the way it will look later. Commands like \textbf{bold} or \emph{italic} stay invisible – just like in Word. Double-click a spot to see the code of that line; “Code” at the top shows everything.

Formulas are displayed directly, for example $E = mc^2$ or $\sqrt{a^2+b^2}$. Double-click a formula to edit it. While you type, a preview appears next to it.

\section{Mathematics}
\subsection{Quadratic equations}
The solutions of $ax^2+bx+c=0$ are
\[
  x_{1,2} = \frac{-b \pm \sqrt{b^2-4ac}}{2a}
\]
The real numbers are written $\mathbb{R}$. The required package is added automatically.

\begin{align}
  f(x) &= (x+1)^2 \\
       &= x^2 + 2x + 1
\end{align}

\section{Lists}
\label{sec:lists}
Lists look like they do in Word:
\begin{itemize}
  \item First item
  \item Second item with a formula $\pi \approx 3.14$
  \item Press Enter for a new item, press Enter twice to end the list
\end{itemize}

And numbered:
\begin{enumerate}
  \item Collect ideas
  \item Write the text
  \item Create the PDF
\end{enumerate}

\section{Formatting}
Text can be \textcolor[HTML]{D32F2F}{coloured}, \hlc{FFF59D}{highlighted}, \sout{struck through} or {\Large larger}. Superscript: m\textsuperscript{2}, subscript: H\textsubscript{2}O. Links look like this: \href{https://www.overleaf.com}{Overleaf}.

\begin{center}
This paragraph is centred.
\end{center}

\begin{table}[h]
  \centering
  \begin{tabular}{lcr}
    \toprule
    Substance & Density & Price \\
    \midrule
    Water & 1.00 & 0.00 \\
    Iron & 7.87 & 0.50 \\
    \bottomrule
  \end{tabular}
  \caption{Click into a cell to edit it}
\end{table}

\section{References}
As shown in section \ref{sec:lists}, references become small tags. A wrong reference such as \ref{sec:doesnotexist} is reported on the left under Notes.\footnote{Footnotes become tags as well.} % comments are shown faintly
`;
// Beispieldokument: Deutsch oder Englisch (andere Schriften brauchen eigene Schriftarten im PDF)
const sampleFor = (l) => (l === "de" ? SAMPLE : SAMPLE_EN);
/* Dokumentsprache (PDF) passend zur App-Sprache – vorerst Deutsch oder Englisch */
const docLangFor = (l) => (l === "de" ? "de" : "en");
const isSample = (body) => body.trim() === SAMPLE.trim() || body.trim() === SAMPLE_EN.trim();

/* ------------------------------------------------------------------ */
/* Zustand ausserhalb des Editors: Metadaten + Speicher                */
/* ------------------------------------------------------------------ */
/* Breite des nutzbaren Fensters (ohne Symbolleiste rechts) – damit Menüs nicht darunter verschwinden */
const viewW = () => innerWidth - (document.querySelector(".rail")?.offsetWidth || 0);
let backstage = null; // Hauptmenü „Datei“ (backstage.js)
let docClosed = false; // kein Dokument geöffnet (Startbildschirm oder Projekt geschlossen)
const store = {
  get(k, d) { try { const v = localStorage.getItem("texfeder." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("texfeder." + k, JSON.stringify(v)); } catch {} },
};
const meta = Object.assign(
  { title: "Mein erstes Dokument", author: "", date: "\\today", cls: "article", clsOpts: "a4paper", extra: "", page: { fs: 11, m: { t: 2.5, b: 2.5, l: 2.5, r: 2.5 } }, name: "Mein Dokument" },
  store.get("meta", {})
);
const refresh = StateEffect.define();
/* Sprache der App: gespeicherte Wahl, sonst Systemsprache (Installer-Wahl folgt beim ersten Start) */
const firstRun = store.get("body", null) === null;
setLang(store.get("uiLang", null) || pickLang(navigator.language || "de"));
if (firstRun && !store.get("meta", null)) {
  meta.lang = docLangFor(getLang());
  meta.title = meta.lang === "en" ? "My first document" : "Mein erstes Dokument";
}
const docLang = () => (meta.lang === "en" ? "en" : "de");
const DEFAULT_TITLES = { de: "Mein erstes Dokument", en: "My first document" };
const isDefaultTitle = (t) => !t || Object.values(DEFAULT_TITLES).includes(t);
const T = window.__TAURI__;
const invoke = T && T.core && T.core.invoke;
const desk = { path: store.get("path", null), dirty: false, pdfUrl: null, busy: false, raw: false };
let projects = null; // Dateibaum (nur Desktop)
/* App-Steuerung vom Server, Fehlerbericht, Admin-Modus (steuerung.js, bericht.js, admin-app.js) */
let steuerung = null, bericht = null, adminApp = null;
const INSTALL_API = "https://texray.org/api/install";
let lastCompile = null; // letzter PDF-Lauf: { tex, log, ok, ms, at }
const compileTimes = []; // letzte 30 Läufe für den Admin-Modus: { at, ms, ok, preview, pages }
const jsErrors = []; // letzte technische Fehler der App (für den Fehlerbericht, nur auf Klick gesendet)
function merkeJsFehler(msg, stack) {
  const s = String(stack || "").split("\n").slice(0, 4).join("\n").replace(/[A-Za-z]:\\[^\s:)]*\\/g, "…\\").replace(/(https?|tauri):\/\/[^/\s]+/g, "");
  jsErrors.push(`${new Date().toLocaleTimeString()}  ${String(msg).slice(0, 300)}${s ? "\n" + s : ""}`);
  if (jsErrors.length > 10) jsErrors.shift();
}
addEventListener("error", (e) => merkeJsFehler(e.message, e.error && e.error.stack));
addEventListener("unhandledrejection", (e) => merkeJsFehler((e.reason && e.reason.message) || e.reason, e.reason && e.reason.stack));
function merkeLauf(r) { compileTimes.push(r); if (compileTimes.length > 30) compileTimes.shift(); if (adminApp) adminApp.kompiliert(); }
/* Labels und Literatur aus den anderen Dateien des Projekts (references.tex, literatur.bib …) */
let projectKeys = [];
/* Biber (für biblatex): vorhanden? Sonst Ausweichen auf BibTeX */
let biberReady = false, biberAsked = false;
if (invoke) invoke("biber_available").then((v) => { biberReady = !!v; }).catch(() => {});
const usesBiblatex = (tex) => /\{biblatex\}/.test(tex);
async function offerBiber(tex) {
  if (!invoke || biberReady || biberAsked || !usesBiblatex(tex)) return false;
  biberAsked = true;
  const ok = await confirmBox(tr("Literaturverzeichnis mit biblatex"), tr("Für \\printbibliography braucht biblatex das Programm Biber. TexRay lädt es einmalig herunter (ca. 30 MB), danach funktionieren alle biblatex-Stile – auch ohne Internet."), tr("Herunterladen"));
  if (!ok) return false;
  status(tr("Biber wird heruntergeladen …"), "busy"); toast(tr("Biber wird heruntergeladen …"));
  try { await invoke("install_biber"); biberReady = true; toast(tr("Biber ist eingerichtet"), "ok"); return true; }
  catch (e) { toast(String(e)); return false; }
  finally { status("", ""); }
}
let projectText = "";
let projectBibs = [];
let projectTexFiles = [];  // [{ rel, text }] der anderen .tex-Dateien (für Hinweise)      // .bib-Dateien des Projekts (relativ), für automatisches \addbibresource     // Inhalt der anderen .tex-Dateien (Pakete, die Kapitel brauchen)
let mainMetaJSON = null;  // Einstellungen der Hauptdatei, während eine Teildatei offen ist
let keysTimer = null;
function refreshKeys() {
  clearTimeout(keysTimer);
  keysTimer = setTimeout(async () => {
    const pr = projects && projects.project;
    let list = [], texts = [];
    if (pr && invoke) {
      try { list = await invoke("project_keys", { project: pr.path }); } catch {}
      try { texts = await invoke("project_texts", { project: pr.path }); } catch {}
    }
    const bibSet = new Set((Array.isArray(list) ? list : []).filter((k) => k && /\.bib$/i.test(k.rel || "")).map((k) => k.rel));
    if (pr && desk.path && /\.bib$/i.test(desk.path)) bibSet.add(desk.path.slice(pr.path.length + 1).replace(/\\/g, "/"));
    projectBibs = [...bibSet].sort();
    projectTexFiles = (Array.isArray(texts) ? texts : []).filter((t) => t && !samePathJs(t.file, desk.path)).map((t) => ({ rel: pr ? t.file.slice(pr.path.length + 1).replace(/\\/g, "/") : t.file, text: t.text }));
    projectText = (Array.isArray(texts) ? texts : []).filter((t) => t && !samePathJs(t.file, desk.path)).map((t) => t.text).join("\n");
    projectKeys = (Array.isArray(list) ? list : []).filter((k) => k && !samePathJs(k.file, desk.path));
    view.dispatch({ effects: refresh.of(null) });
    updateSidebar();
  }, 150);
}
/* Ist die Datei eingebunden? Projekt-Info von der Festplatte oder \input im gerade bearbeiteten Text */
function includedHere(k, text) {
  if (k.included !== false) return true;
  // .bib-Dateien bindet TexRay bei biblatex ohne \addbibresource automatisch ein
  if (/\.bib$/i.test(k.rel || "") && /\\printbibliography/.test(text) && !/\\addbibresource/.test(text + "\n" + (meta.extra || ""))) return true;
  const name = (k.rel || "").replace(/\.(tex|bib)$/i, "");
  const re = new RegExp("\\\\(?:input|include|subfile|bibliography|addbibresource)\\{[^}]*\\b" + name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "(?:\\.(?:tex|bib))?\\s*[,}]");
  return re.test(text);
}
const CITE_RE = /\\(?:cite|citep|citet|parencite|textcite|autocite|footcite|nocite)\*?(?:\[[^\]]*\]){0,2}\{([^}]*)\}/g;
/* Bekannte Literatur-Schlüssel: \bibitem im eigenen Text + alle Projektdateien */
function citeKeys(text) {
  const map = new Map();
  for (const k of projectKeys) if (k.kind !== "label") map.set(k.key, k);
  for (const b of text.matchAll(/\\bibitem(?:\[[^\]]*\])?\{([^}]*)\}/g)) map.set(b[1].trim(), { key: b[1].trim(), included: true, title: "" });
  return map;
}
/* Basis für Bilder: Hauptdatei des Projekts, sonst die geöffnete Datei */
function imgBase() { return (projects && projects.project && projects.project.main) || desk.path; }

/* ------------------------------------------------------------------ */
/* Hilfsfunktionen zum Parsen                                          */
/* ------------------------------------------------------------------ */
const MATH_ENV = /^\\begin\{(equation|align|gather|multline|alignat|eqnarray)(\*?)\}/;

function findMath(text) {
  const res = [], errs = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "%") { const nl = text.indexOf("\n", i); i = nl < 0 ? text.length : nl; continue; }
    if (c === "\\") {
      const n = text[i + 1];
      if (n === "[" || n === "(") {
        const close = n === "[" ? "\\]" : "\\)";
        const e = text.indexOf(close, i + 2);
        if (e < 0) { errs.push({ pos: i, msg: tr("Formel wird nicht geschlossen ({0} fehlt)", close) }); i += 2; continue; }
        res.push({ from: i, to: e + 2, src: text.slice(i + 2, e), display: n === "[", inner: i + 2 });
        i = e + 2; continue;
      }
      if (text.startsWith("\\begin{", i)) {
        const m = MATH_ENV.exec(text.slice(i, i + 40));
        if (m) {
          const endTag = "\\end{" + m[1] + m[2] + "}";
          const e = text.indexOf(endTag, i);
          if (e < 0) { errs.push({ pos: i, msg: tr("{0} fehlt", endTag) }); i += m[0].length; continue; }
          res.push({ from: i, to: e + endTag.length, src: text.slice(i, e + endTag.length), display: true, inner: i + m[0].length });
          i = e + endTag.length; continue;
        }
      }
      i += 2; continue;
    }
    if (c === "$") {
      if (text[i + 1] === "$") {
        const e = text.indexOf("$$", i + 2);
        if (e < 0) { errs.push({ pos: i, msg: tr("Formel mit $$ wird nicht geschlossen") }); i += 2; continue; }
        res.push({ from: i, to: e + 2, src: text.slice(i + 2, e), display: true, inner: i + 2 });
        i = e + 2; continue;
      }
      let j = i + 1, found = -1;
      while (j < text.length) {
        if (text[j] === "\\") { j += 2; continue; }
        if (text[j] === "$") { found = j; break; }
        if (text[j] === "\n" && /^\n\s*\n/.test(text.slice(j, j + 40))) break;
        j++;
      }
      if (found < 0) { errs.push({ pos: i, msg: tr("Formel mit $ wird nicht geschlossen") }); i++; continue; }
      res.push({ from: i, to: found + 1, src: text.slice(i + 1, found), display: false, inner: i + 1 });
      i = found + 1; continue;
    }
    i++;
  }
  return { res, errs };
}

function findComments(text) {
  const out = [];
  const re = /(^|[^\\])(%.*)$/gm;
  let m;
  while ((m = re.exec(text))) {
    const from = m.index + m[1].length;
    out.push([from, from + m[2].length]);
  }
  return out;
}

/* Nummern von Aufzählungen wie im PDF: 1. → (a) → i. → A., enumitem-«label=» und «start=» */
const ROMAN = (n, up) => { let s = ""; for (const [v, r] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]]) while (n >= v) { s += r; n -= v; } return up ? s.toUpperCase() : s; };
const ALPH = (n, up) => { const c = String.fromCharCode(96 + Math.min(26, Math.max(1, n))); return up ? c.toUpperCase() : c; };
const ENUM_STYLE = [(n) => String(n), (n) => ALPH(n), (n) => ROMAN(n), (n) => ALPH(n, true)];
const ENUM_LABEL = [(s) => s + ".", (s) => "(" + s + ")", (s) => s + ".", (s) => s + "."];
function listOpts(rest) {
  const o = /^\s*\[(.*)\]\s*$/.exec(rest || "");
  if (!o) return {};
  const out = {};
  const lab = /(?:^|,)\s*label\s*=\s*(\{((?:[^{}]|\{[^{}]*\})*)\}|[^,]*)/.exec(o[1]);
  if (lab) out.label = (lab[2] !== undefined ? lab[2] : lab[1]).trim();
  const st = /(?:^|,)\s*start\s*=\s*(-?\d+)/.exec(o[1]);
  if (st) out.start = +st[1];
  return out;
}
function enumLabel(entry, enumDepth) {
  const n = entry.n + (entry.start != null ? entry.start - 1 : 0);
  const k = Math.min(3, Math.max(0, enumDepth - 1));
  if (entry.label) {
    const s = entry.label
      .replace(/\\arabic\*/g, String(n)).replace(/\\alph\*/g, ALPH(n)).replace(/\\Alph\*/g, ALPH(n, true))
      .replace(/\\roman\*/g, ROMAN(n)).replace(/\\Roman\*/g, ROMAN(n, true))
      .replace(/\\(textbf|textit|emph|textsc)\{([^{}]*)\}/g, "$2").replace(/[{}]/g, "");
    return { label: s, ref: s, own: true }; // enumitem: \ref zeigt das Label
  }
  const v = ENUM_STYLE[k](n);
  return { label: ENUM_LABEL[k](v), ref: v };
}

const HEAD_RE = /^(\s*)\\(chapter|section|subsection|subsubsection)(\*?)\{/;
const LEVEL = { chapter: 0, section: 1, subsection: 2, subsubsection: 3 };

/* Überschriften sammeln. Mit \chapter (report/book) rutscht alles eine Ebene tiefer:
   Kapitel = Ebene 1, \section = 2 (Nummer «1.1») usw. Nach \appendix zählen Kapitel
   (bzw. ohne Kapitel die Abschnitte) mit Buchstaben wie im PDF. */
function collectHeadings(doc) {
  const heads = [];
  const cnt = [0, 0, 0, 0];
  const text = doc.toString();
  const chapters = /^[ \t]*\\chapter\*?\{/m.test(text);
  const top = chapters ? 0 : 1;
  let appendix = false;
  for (let n = 1; n <= doc.lines; n++) {
    const l = doc.line(n);
    if (/^\s*\\appendix\b/.test(l.text)) { appendix = true; cnt[top] = 0; for (let k = top + 1; k < 4; k++) cnt[k] = 0; continue; }
    const m = HEAD_RE.exec(l.text);
    if (!m) continue;
    const open = l.from + m[0].length - 1;
    const close = matchBrace(doc.sliceString(l.from, l.to), m[0].length - 1);
    if (close < 0) continue;
    const real = LEVEL[m[2]];
    const lvl = real - top + 1;
    let num = "";
    if (!m[3]) {
      cnt[real]++;
      for (let k = real + 1; k < 4; k++) cnt[k] = 0;
      const parts = cnt.slice(top, real + 1);
      if (appendix) parts[0] = String.fromCharCode(64 + Math.min(26, Math.max(1, parts[0])));
      num = parts.join(".");
    }
    heads.push({ line: n, pos: l.from, lvl, num, title: l.text.slice(m[0].length, close), open, close: l.from + close });
  }
  return heads;
}

/* ------------------------------------------------------------------ */
/* Widgets                                                             */
/* ------------------------------------------------------------------ */
/* Klick auf ein Element: Cursor dahinter setzen (Code bleibt versteckt) – Doppelklick zeigt den Code */
// pos: Zahl oder Widget (dann relativ zur aktuellen Lage des Widgets – Positionen verschieben sich beim Tippen)
function widgetPos(view, w, dom) {
  if (typeof w === "number") return w;
  if (w.rel != null) { try { return view.posAtDOM(dom) + w.rel; } catch {} }
  return w.cursor;
}
function jump(view, w, onClick) {
  let timer = 0;
  return (e) => {
    e.preventDefault();
    if (e.button !== 0) return;
    const pos = widgetPos(view, w, e.currentTarget);
    clearTimeout(timer);
    if (e.detail >= 2) { revealAt(view, pos); return; }
    if (onClick) {
      // Kurz warten: Kommt noch ein zweiter Klick, wird der Code gezeigt statt gesprungen
      view.dispatch({ selection: { anchor: pos } }); view.focus();
      timer = setTimeout(onClick, 280);
      return;
    }
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true }); view.focus();
  };
}
/* Sanft zu einer Stelle scrollen (statt zu springen) – Ziel landet in der Mitte des Fensters */
function smoothScrollTo(view, pos) {
  const scroller = view.dom.closest(".stage") || view.scrollDOM;
  const block = view.lineBlockAt(pos);
  const r = scroller.getBoundingClientRect();
  const y = scroller.scrollTop + (view.documentTop + block.top - r.top) - (r.height - Math.min(block.height, r.height)) / 2;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollTo({ top: Math.max(0, y), behavior: reduce ? "auto" : "smooth" });
}

/* Eigene Befehle aus der Präambel (\newcommand, \DeclareMathOperator …) auch in der Formel-Vorschau kennen */
let mathMacroSrc = null, mathMacroMap = {};
function mathMacros() {
  const src = meta.extra || "";
  if (src === mathMacroSrc) return mathMacroMap;
  const map = {};
  const arg = "\\{((?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*)\\}";
  // \newcommand{\foo}[2]{…} / \renewcommand\foo{…} (ohne optionales Standard-Argument)
  for (const m of src.matchAll(new RegExp("\\\\(?:re)?newcommand\\*?\\s*\\{?(\\\\[a-zA-Z]+)\\}?\\s*(?:\\[\\d\\])?\\s*" + arg, "g"))) map[m[1]] = m[2];
  for (const m of src.matchAll(new RegExp("\\\\DeclareMathOperator(\\*?)\\s*\\{?(\\\\[a-zA-Z]+)\\}?\\s*" + arg, "g"))) map[m[2]] = `\\operatorname${m[1]}{${m[3]}}`;
  for (const m of src.matchAll(new RegExp("\\\\def\\s*(\\\\[a-zA-Z]+)((?:#\\d)*)\\s*" + arg, "g"))) map[m[1]] = m[3];
  mathMacroSrc = src; mathMacroMap = map;
  return map;
}
/* amsmath-Teile, die KaTeX nicht kennt, für die Vorschau annähern (das PDF bleibt unberührt) */
function katexCompat(src) {
  return src
    .replace(/\\begin\{multline(\*?)\}/g, "\\begin{gather$1}").replace(/\\end\{multline(\*?)\}/g, "\\end{gather$1}")
    .replace(/\\(?:short)?intertext\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*/g, "\\text{$1}\\\\ ");
}
function renderMath(orig, display, el) {
  let src = katexCompat(orig.replace(/\\(label|nonumber|notag)\b(\{[^{}]*\})?/g, "")); // nur für LaTeX wichtig, KaTeX kennt sie nicht
  if (!src.trim()) { el.textContent = tr("Formel"); el.classList.add("cm-math-empty"); return null; }
  try { katex.render(src, el, { displayMode: display, throwOnError: true, strict: "ignore", macros: { ...mathMacros() } }); return null; }
  catch (e) {
    el.textContent = orig; el.classList.add("cm-math-error");
    const msg = String(e.message || e).replace(/^KaTeX parse error: /, "");
    el.title = tr("Formel-Fehler: {0}", msg);
    return msg;
  }
}

class MathWidget extends WidgetType {
  constructor(src, display, cursor) { super(); this.lang = getLang() + docLang() + (meta.extra || "").length; this.src = src; this.display = display; this.cursor = cursor; }
  eq(o) { return o.lang === this.lang && o.src === this.src && o.display === this.display && o.rel === this.rel; }
  toDOM(view) {
    const el = document.createElement(this.display ? "div" : "span");
    el.className = this.display ? "cm-math-block" : "cm-math-inline";
    if (/^\\(ce|pu)\{/.test(this.src)) el.classList.add("cm-ce"); // Chemie im Text: gleiche Grösse wie der Text
    renderMath(this.src, this.display, el);
    if (!el.title) el.title = tr("Doppelklick zeigt den Code");
    el.addEventListener("mousedown", jump(view, this));
    return el;
  }
  ignoreEvent() { return false; }
}

class PreviewWidget extends WidgetType {
  constructor(src, display) { super(); this.lang = getLang() + docLang(); this.src = src; this.display = display; }
  eq(o) { return o.lang === this.lang && o.src === this.src && o.display === this.display; }
  toDOM() {
    const el = document.createElement(this.display ? "div" : "span");
    el.className = this.display ? "cm-preview-block" : "cm-preview-inline";
    el.dataset.label = tr("Vorschau");
    const inner = document.createElement("span");
    renderMath(this.src, this.display, inner);
    el.appendChild(inner);
    if (!this.display) return el;
    const wrap = document.createElement("div");
    wrap.className = "cm-preview-wrap";
    wrap.appendChild(el);
    return wrap;
  }
  ignoreEvent() { return true; }
}

/* Einzelnes Zeichen statt LaTeX-Schreibweise (z.B. ~ → geschütztes Leerzeichen) */
class GlyphWidget extends WidgetType {
  constructor(t) { super(); this.t = t; }
  eq(o) { return o.t === this.t; }
  toDOM(view) { const s = document.createElement("span"); s.className = "cm-glyph"; s.textContent = this.t; dblReveal(view, s); return s; }
  ignoreEvent() { return false; }
}
/* siunitx (\SI, \si, \num, \qty, \unit, \ang): lesbar wie im PDF, Doppelklick zeigt den Code */
class SiWidget extends WidgetType {
  constructor(t, code) { super(); this.t = t; this.code = code; }
  eq(o) { return o.t === this.t && o.code === this.code; }
  toDOM(view) { const s = document.createElement("span"); s.className = "cm-einheit"; s.textContent = this.t; s.title = tr("Zahl mit Einheit – Doppelklick zeigt den Code") + "\n" + this.code; dblReveal(view, s); return s; }
  ignoreEvent() { return false; }
}
/* \indent: sichtbarer Einzug wie im PDF */
class IndentWidget extends WidgetType {
  eq() { return true; }
  toDOM(view) { const s = document.createElement("span"); s.className = "cm-indent"; s.title = tr("Einzug (\\indent) – Doppelklick zeigt den Code"); dblReveal(view, s); return s; }
  ignoreEvent() { return false; }
}
/* Tabulator (\TRtab) wie in Word: springt zum nächsten Tabstopp (alle 1.25 cm ab Zeilenanfang).
   Die Breite hängt vom Text davor ab und wird nach dem Zeichnen gemessen (tabsAusrichten). */
const TAB_CM = 1.25;
/* LaTeX-Seite: \TRtabs{A\TRtab B\TRtab C} (beim Speichern um die Zeile gelegt, siehe addLineBreaks) setzt jedes Stück vor
   einem Tab in eine Box bis zum nächsten Vielfachen von \TRtabw; \TR@tabx zählt mit, wo die Zeile steht. Ginge eine Box über
   die Zeile hinaus: normaler Text mit Abstand, damit er umbrechen kann. Passt das letzte Stück nicht mehr in die Zeile, kommt
   es in eine \parbox ab dem letzten Tabstopp: die Fortsetzung bleibt bündig in der Spalte (wie im Editor, siehe tabsAusrichten).
   Die Box zählt nach unten nur eine Zeile, der Rest kommt per \vadjust dazu – so hält die nächste Zeile den normalen Abstand.
   Mit Fussnote kein \parbox (sie würde beim Ausmessen doppelt gezählt). Ein einzelnes \TRtab (z.B. in {…}) ist ein fester Abstand. */
const TAB_LINE = String.raw`\makeatletter\newdimen\TRtabw\TRtabw=@CM@cm\newdimen\TR@tabx\newcommand\TRtab{\hspace*{\TRtabw}}\newcommand\TRtabs[1]{\leavevmode\TR@tabx\z@\TR@tabs#1\TRtab\TR@tabend}\long\def\TR@tabs#1\TRtab#2\TR@tabend{\if\relax\detokenize{#2}\relax\expandafter\@firstoftwo\else\expandafter\@secondoftwo\fi{\TR@tabrest{#1}}{\setbox\z@\hbox{#1}\@tempcnta\wd\z@\divide\@tempcnta\TRtabw\advance\@tempcnta\@ne\@tempdima\@tempcnta\TRtabw\advance\@tempdima\TR@tabx\ifdim\@tempdima>\linewidth\unhbox\z@\hskip\TRtabw\relax\TR@tabx-\maxdimen\else\hbox to\@tempcnta\TRtabw{\unhbox\z@\hfil}\advance\TR@tabx\@tempcnta\TRtabw\fi\TR@tabs#2\TR@tabend}}\long\def\TR@tabrest#1{\ifdim\TR@tabx>\z@\in@{\footnote}{#1}\ifin@#1\else\setbox\z@\hbox{#1}\@tempdima\linewidth\advance\@tempdima-\TR@tabx\ifdim\wd\z@>\@tempdima\ifdim\@tempdima<2\TRtabw\allowbreak#1\else\edef\TR@rs{\the\rightskip}\setbox\z@\hbox{\parbox[t]{\@tempdima}{\rightskip\TR@rs\relax#1\strut}}\@tempdimb\dp\z@\advance\@tempdimb-\dp\strutbox\dp\z@\dp\strutbox\box\z@\vadjust{\vskip\@tempdimb}\fi\else#1\fi\fi\else#1\fi}\makeatother`.replace("@CM@", TAB_CM);
class TabWidget extends WidgetType {
  constructor(fest) { super(); this.fest = fest; }
  eq(o) { return o.fest === this.fest; }
  toDOM(view) { const s = document.createElement("span"); s.className = "cm-tab"; if (this.fest) s.dataset.fest = ""; s.title = tr("Tabulator – Doppelklick zeigt den Code"); dblReveal(view, s); queueTabs(); return s; }
  ignoreEvent() { return false; }
}
/* Hängender Einzug ab dem letzten Tabstopp: umbrechender Text bleibt in der Spalte (wie im PDF mit \parbox).
   Als Zeilen-Dekoration des Editors – direkt am DOM gesetzt, würde ihn der Editor beim Neuzeichnen wieder entfernen (Flackern).
   Wert: Map Zeilenanfang → { pad, hang } in CSS-Pixeln. */
const setTabHang = StateEffect.define();
const tabHang = StateField.define({
  create: () => ({ map: new Map(), deco: Decoration.none }),
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setTabHang)) {
      const r = [...e.value].sort((a, b) => a[0] - b[0]).map(([pos, h]) => Decoration.line({ attributes: { style: `padding-left:${(h.pad + h.hang).toFixed(2)}px;text-indent:${(-h.hang).toFixed(2)}px` } }).range(pos));
      return { map: e.value, deco: Decoration.set(r) };
    }
    if (!tr.docChanged || !v.map.size) return v;
    // Text geändert: Zeilenanfänge mitverschieben (die Messung danach korrigiert die Werte)
    const map = new Map();
    for (const [pos, h] of v.map) { const p = tr.changes.mapPos(pos, 1); if (tr.state.doc.lineAt(p).from === p && !map.has(p)) map.set(p, h); }
    return { map, deco: v.deco.map(tr.changes) };
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});
let tabsPlan = 0;
function queueTabs() { if (!tabsPlan) tabsPlan = requestAnimationFrame(() => { tabsPlan = 0; tabsAusrichten(); }); }
function tabsAusrichten() {
  const paper = document.querySelector(".paper");
  if (!paper || !view) return;
  let geaendert = false;
  const alt = view.state.field(tabHang, false)?.map || new Map();
  const neu = new Map();
  const tabs = paper.querySelectorAll(".cm-line .cm-tab");
  if (tabs.length) {
    const k = paper.getBoundingClientRect().width / (paper.offsetWidth || 1) || 1;
    // Abstand im Verhältnis zur Schrift (nicht zum Blatt): der Editor zeigt den Text grösser als im PDF,
    // so braucht man hier gleich viele Tabs wie im PDF, bis die Spalten bündig sind
    const fontPx = parseFloat(getComputedStyle(view.contentDOM).fontSize) || 16;
    const step = TAB_CM / (docFs() * 2.54 / 72.27) * fontPx;
    const zeilen = new Map(); // Zeile → { start: linker Rand der ersten Zeile (CSS-Pixel des Blatts), pad0, ende: letzter Tabstopp }
    for (const t of tabs) {
      const line = t.closest(".cm-line");
      let z = zeilen.get(line);
      if (!z) {
        // Rand der ersten Zeile = padding + text-indent: bleibt gleich, ob der hängende Einzug schon da ist oder nicht
        const cs = getComputedStyle(line);
        const pad0 = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.textIndent) || 0);
        z = { start: line.getBoundingClientRect().left / k + pad0, pad0, ende: 0 };
        zeilen.set(line, z);
      }
      const x = t.getBoundingClientRect().left / k - z.start;
      // wie Word: steht der Text genau auf einem Tabstopp, geht es zum nächsten
      const fest = t.hasAttribute("data-fest");
      const w = Math.max(2, fest ? step : (Math.floor((x + 0.5) / step) + 1) * step - x);
      const css = w.toFixed(2) + "px";
      if (t.style.width !== css) { t.style.width = css; geaendert = true; }
      if (!fest) z.ende = x + w;
    }
    for (const [line, z] of zeilen) {
      if (!(z.ende > 0 && z.ende < line.clientWidth - z.pad0 - 2 * step)) continue;
      let pos;
      try { pos = view.state.doc.lineAt(view.posAtDOM(line, 0)).from; } catch { continue; }
      neu.set(pos, { pad: Math.round(z.pad0 * 100) / 100, hang: Math.round(z.ende * 100) / 100 });
    }
  }
  // Zeilen ausserhalb des gezeichneten Bereichs behalten ihren Wert (sonst ginge er beim Scrollen verloren)
  const { from, to } = view.viewport;
  for (const [pos, h] of alt) if ((pos < from || pos > to) && !neu.has(pos) && pos <= view.state.doc.length) neu.set(pos, h);
  const gleich = neu.size === alt.size && [...neu].every(([p, h]) => { const a = alt.get(p); return a && Math.abs(a.hang - h.hang) < 0.5 && Math.abs(a.pad - h.pad) < 0.5; });
  if (!gleich) view.dispatch({ effects: setTabHang.of(neu) });
  // Breiten geändert: der Editor muss neu messen, sonst steht der Cursor neben der richtigen Stelle (mitten im Wort)
  else if (geaendert) view.requestMeasure();
}
/* \hspace{…}: Abstand in der gleichen Breite wie im PDF (Längen relativ zum Blatt über --cm) */
const HS_UNIT = { cm: 1, mm: 0.1, in: 2.54, pt: 2.54 / 72.27, bp: 2.54 / 72, pc: 12 * 2.54 / 72.27, dd: 1238 / 1157 * 2.54 / 72.27, cc: 12 * 1238 / 1157 * 2.54 / 72.27 };
function hspaceCss(arg) {
  const m = /^\s*([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*(cm|mm|in|pt|bp|pc|dd|cc|em|ex)\s*$/.exec(arg);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  if (m[2] === "em") return { n, css: `${Math.abs(n)}em` };
  if (m[2] === "ex") return { n, css: `${Math.abs(n) * 0.43}em` };
  return { n, css: `calc(var(--cm, 37.8px) * ${Math.abs(n * HS_UNIT[m[2]])})` };
}
class HSpaceWidget extends WidgetType {
  constructor(arg) { super(); this.arg = arg; }
  eq(o) { return o.arg === this.arg; }
  toDOM(view) {
    const s = document.createElement("span");
    s.className = "cm-hspace";
    const h = hspaceCss(this.arg);
    if (h && h.n < 0) { s.style.width = "0"; s.style.marginLeft = `calc(-1 * ${h.css})`; }
    else s.style.width = h ? h.css : "1em";
    s.title = tr("Abstand ({0}) – Doppelklick zeigt den Code", this.arg.trim());
    dblReveal(view, s);
    return s;
  }
  ignoreEvent() { return false; }
}
/* \hfill, \hspace{\fill}, \hspace{\stretch{n}}: füllt den Rest der Zeile – Breite wird nach dem Layout gemessen (fillPlugin) */
function fillWeight(arg) {
  const a = arg.replace(/\s+/g, "");
  if (a === "\\fill") return 1;
  const m = /^\\stretch\{(\d+(?:[.,]\d+)?|[.,]\d+)\}$/.exec(a);
  return m ? parseFloat(m[1].replace(",", ".")) || 0 : 0;
}
class FillWidget extends WidgetType {
  constructor(w, code) { super(); this.w = w; this.code = code; }
  eq(o) { return o.w === this.w && o.code === this.code; }
  toDOM(view) {
    const s = document.createElement("span");
    s.className = "cm-hfill"; s.dataset.w = this.w;
    s.title = tr("Füllt den Rest der Zeile ({0}) – Doppelklick zeigt den Code", this.code);
    dblReveal(view, s);
    return s;
  }
  ignoreEvent() { return false; }
}
function layoutFills(root) {
  const lines = new Set([...root.querySelectorAll(".cm-hfill")].map((f) => f.closest(".cm-line")).filter(Boolean));
  for (const ln of lines) {
    const fills = [...ln.querySelectorAll(".cm-hfill")];
    fills.forEach((f) => { f.style.width = "0px"; });
    const cs = getComputedStyle(ln), lr = ln.getBoundingClientRect();
    const left = lr.left + parseFloat(cs.paddingLeft), right = lr.right - parseFloat(cs.paddingRight);
    const rg = document.createRange(); rg.selectNodeContents(ln);
    const rects = [...rg.getClientRects()].filter((r) => r.width > 0 || r.height > 0);
    // Zeilen (visuelle Reihen) bilden und den freien Platz je Reihe auf ihre Füller verteilen
    const rows = new Map();
    for (const f of fills) {
      const fr = f.getBoundingClientRect(), mid = (fr.top + fr.bottom) / 2;
      const key = Math.round(mid);
      if (!rows.has(key)) {
        const inRow = rects.filter((r) => r.top <= mid && r.bottom >= mid && r.width > 0);
        const used = inRow.length ? Math.max(...inRow.map((r) => r.right)) - Math.min(...inRow.map((r) => r.left)) : 0;
        rows.set(key, { free: right - left - used, fills: [] });
      }
      rows.get(key).fills.push(f);
    }
    for (const { free, fills: fs } of rows.values()) {
      const total = fs.reduce((n, f) => n + (parseFloat(f.dataset.w) || 0), 0);
      if (free <= 1 || !total) continue;
      for (const f of fs) f.style.width = Math.max(0, Math.floor(((free - 1) * (parseFloat(f.dataset.w) || 0)) / total)) + "px";
    }
  }
}
const fillPlugin = ViewPlugin.fromClass(class {
  constructor(v) { this.measure(v); }
  update(u) { if (u.docChanged || u.viewportChanged || u.geometryChanged || u.transactions.some((t) => t.effects.length)) this.measure(u.view); }
  measure(v) { v.requestMeasure({ key: "texray-fill", read() {}, write() { layoutFills(v.contentDOM); } }); }
});
function dblReveal(view, dom) {
  dom.addEventListener("mousedown", (e) => { if (e.detail >= 2 && e.button === 0) { e.preventDefault(); try { revealAt(view, view.posAtDOM(dom)); } catch {} } });
}

class Chip extends WidgetType {
  constructor(text, cls, cursor, title, act) { super(); this.lang = getLang() + docLang(); this.text = text; this.cls = cls; this.cursor = cursor; this.title = title || ""; this.act = act || null; this.actKey = JSON.stringify(this.act); }
  eq(o) { return o.lang === this.lang && o.text === this.text && o.cls === this.cls && o.rel === this.rel && o.title === this.title && o.actKey === this.actKey; }
  toDOM(view) {
    const s = document.createElement("span");
    s.className = "cm-chip " + this.cls;
    if (/cm-desclabel/.test(this.cls) && hasMarkup(this.text)) renderInline(this.text, s); // z.B. \item[--] → «–»
    else s.textContent = this.text;
    if (this.title) s.title = this.title;
    const act = this.act;
    if (this.cursor != null || this.rel != null) s.addEventListener("mousedown", jump(view, this, act && (() => (act.ref ? gotoLabel(view, act.ref) : showCite(s, act.cite)))));
    return s;
  }
  ignoreEvent() { return false; }
}

/* Titel wie im PDF: \\\\ (auch \\\\[4pt]) als Zeilenumbruch, \\large usw. als Schriftgrösse */
const TITLE_SIZE = { tiny: 5, scriptsize: 7, footnotesize: 8, small: 9, normalsize: 10, large: 12, Large: 14.4, LARGE: 17.28, huge: 20.74, Huge: 24.88 }; // pt bei 10 pt, Titel selbst ist \\LARGE
function titleHtml(el, t) {
  el.replaceChildren();
  String(t).split(/\\\\\*?(?:\[[^\]]*\])?/).forEach((part, i) => {
    if (i) el.appendChild(document.createElement("br"));
    const m = /^\s*\\(tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge)\b\s*/.exec(part);
    const span = document.createElement("span");
    if (m) span.style.fontSize = (TITLE_SIZE[m[1]] / 17.28).toFixed(3) + "em";
    span.textContent = plainTex(m ? part.slice(m[0].length) : part);
    el.appendChild(span);
  });
}
class TitleWidget extends WidgetType {
  constructor(t, a, d, cursor) { super(); this.lang = getLang() + docLang(); this.t = t; this.a = a; this.d = d; this.cursor = cursor; }
  eq(o) { return o.lang === this.lang && o.t === this.t && o.a === this.a && o.d === this.d && o.rel === this.rel; }
  toDOM(view) {
    const box = document.createElement("div");
    box.className = "cm-titleblock";
    const date = this.d === "\\today" ? new Date().toLocaleDateString(docLang() === "en" ? "en-GB" : "de-CH", { day: "numeric", month: "long", year: "numeric" }) : this.d;
    box.innerHTML = `<div class="tb-title"></div><div class="tb-author"></div><div class="tb-date"></div><div class="tb-hint"></div>`;
    box.querySelector(".tb-hint").textContent = tr("Titel, Autor und Datum stellst du oben unter „Dokument“ ein");
    titleHtml(box.querySelector(".tb-title"), this.t || tr("Ohne Titel"));
    box.querySelector(".tb-author").textContent = this.a || "";
    box.querySelector(".tb-date").textContent = date || "";
    box.addEventListener("mousedown", jump(view, this));
    return box;
  }
  ignoreEvent() { return false; }
}

class TocWidget extends WidgetType {
  constructor(heads, cursor) { super(); this.lang = getLang() + docLang(); this.key = JSON.stringify(heads.map((h) => [h.num, h.title, h.lvl, h.pos])); this.heads = heads; this.cursor = cursor; }
  eq(o) { return o.lang === this.lang && o.key === this.key && o.rel === this.rel; }
  toDOM(view) {
    const wrap = document.createElement("div");
    wrap.className = "cm-toc-wrap";
    const box = document.createElement("div");
    box.className = "cm-toc";
    wrap.appendChild(box);
    const h = document.createElement("div");
    h.className = "toc-head"; h.textContent = docLang() === "en" ? "Contents" : "Inhaltsverzeichnis";
    box.appendChild(h);
    for (const hd of this.heads) {
      const row = document.createElement("div");
      row.className = "toc-row toc-l" + hd.lvl;
      row.innerHTML = `<span class="toc-num"></span><span class="toc-title"></span>`;
      row.querySelector(".toc-num").textContent = hd.num;
      row.querySelector(".toc-title").textContent = plainTitle(hd.title);
      row.addEventListener("mousedown", jump(view, hd.close));
      box.appendChild(row);
    }
    if (!this.heads.length) { const e = document.createElement("div"); e.className = "toc-empty"; e.textContent = tr("Noch keine Abschnitte"); box.appendChild(e); }
    return wrap;
  }
  ignoreEvent() { return false; }
}

/* \printbibliography: Vorschau der zitierten Quellen – fehlende sieht man sofort */
class BibWidget extends WidgetType {
  constructor(items, hasSources, cursor) { super(); this.lang = getLang() + docLang(); this.items = items; this.has = hasSources; this.cursor = cursor; this.key = JSON.stringify(items) + hasSources; }
  eq(o) { return o.lang === this.lang && o.key === this.key && o.rel === this.rel; }
  toDOM(view) {
    const wrap = document.createElement("div"); wrap.className = "cm-toc-wrap";
    const box = document.createElement("div"); box.className = "cm-toc cm-bibbox"; wrap.appendChild(box);
    const h = document.createElement("div"); h.className = "toc-head"; h.textContent = docLang() === "en" ? "References" : "Literatur"; box.appendChild(h);
    this.items.forEach((it, i) => {
      const row = document.createElement("div"); row.className = "bib-row" + (it.ok ? "" : " bib-missing");
      const n = document.createElement("span"); n.className = "toc-num"; n.textContent = "[" + (i + 1) + "]";
      const t = document.createElement("span"); t.className = "toc-title";
      t.textContent = it.ok ? (it.title || it.key) : tr("„{0}“ – nicht in der Literaturdatei gefunden", it.key);
      row.append(n, t); box.appendChild(row);
    });
    if (!this.items.length) { const e = document.createElement("div"); e.className = "toc-empty"; e.textContent = tr("Noch keine Zitate – mit \\cite{schluessel} zitieren"); box.appendChild(e); }
    if (!this.has) { const e = document.createElement("div"); e.className = "bib-note"; e.textContent = tr("Noch keine Einträge in einer .bib-Datei – füge sie in references.bib ein (Dateibaum links)."); box.appendChild(e); }
    wrap.addEventListener("mousedown", jump(view, this));
    return wrap;
  }
  ignoreEvent() { return false; }
}

function plainTitle(t) {
  // Nur den sichtbaren Text: Formatierung wie {\LARGE …}, \textbf{…}, \textcolor{…}{…} oder \color{…} fällt weg
  let x = t.replace(/\\color(\[[^\]]*\])?\{[^{}]*\}/g, "");
  for (let i = 0; i < 6; i++) {
    const y = x.replace(/\\(textcolor|colorbox|hlc)(\[[^\]]*\])?\{[^{}]*\}\{([^{}]*)\}/g, "$3").replace(/\\[a-zA-Z@]+\*?(\[[^\]]*\])?\{([^{}]*)\}/g, "$2");
    if (y === x) break;
    x = y;
  }
  return x.replace(/\$([^$]*)\$/g, "$1").replace(/\\[a-zA-Z@]+\*?/g, " ").replace(/\\(.)/g, "$1").replace(/[{}]/g, "").replace(/~/g, " ").replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------------------------ */
/* Tabellen-Editor                                                     */
/* ------------------------------------------------------------------ */
const ALIGN_ICON = { l: "⇤", c: "↔", r: "⇥" };
const STYLE_LABEL = { booktabs: "Linien: klassisch", grid: "Linien: Gitter", none: "Linien: keine" }; // übersetzt mit tr()

/* Kleiner LaTeX-Text-Darsteller für Tabellenzellen: fett, kursiv, Farbe, Formeln, Sonderzeichen */
const DECL_STYLE = { bfseries: ["fontWeight", "bold"], itshape: ["fontStyle", "italic"], ttfamily: ["fontFamily", "var(--mono)"], scshape: ["fontVariant", "small-caps"], small: ["fontSize", "0.9em"], footnotesize: ["fontSize", "0.8em"], scriptsize: ["fontSize", "0.7em"], tiny: ["fontSize", "0.5em"], large: ["fontSize", "1.2em"], Large: ["fontSize", "1.44em"], LARGE: ["fontSize", "1.73em"], huge: ["fontSize", "2.07em"], Huge: ["fontSize", "2.49em"], centering: null, raggedright: null, raggedleft: null, normalsize: null };
const WRAP_TAG = { textbf: ["b"], textit: ["i"], emph: ["i"], textsl: ["i"], underline: ["u"], uline: ["u"], sout: ["s"], texttt: ["span", "fontFamily", "var(--mono)"], textsc: ["span", "fontVariant", "small-caps"], textsuperscript: ["sup"], textsubscript: ["sub"] };
function renderInline(src, parent) {
  let i = 0, buf = "";
  const flush = () => { if (buf) { parent.appendChild(document.createTextNode(buf)); buf = ""; } };
  const argAt = (j) => { while (src[j] === " ") j++; if (src[j] !== "{") return null; const c = matchBrace(src, j); return c < 0 ? null : { text: src.slice(j + 1, c), end: c + 1 }; };
  while (i < src.length) {
    const ch = src[i];
    if (ch === "$") {
      const dbl = src[i + 1] === "$", open = dbl ? 2 : 1;
      const e = src.indexOf(dbl ? "$$" : "$", i + open);
      if (e > 0) { flush(); const sp = document.createElement("span"); renderMath(src.slice(i + open, e), false, sp); parent.appendChild(sp); i = e + open; continue; }
    }
    if (ch === "{") {
      const c = matchBrace(src, i);
      if (c > 0) { flush(); const sp = document.createElement("span"); renderInline(src.slice(i + 1, c), sp); parent.appendChild(sp); i = c + 1; continue; }
    }
    if (ch === "}") { i++; continue; }
    if (ch === "~") { buf += "\u00a0"; i++; continue; }
    if (ch === "-" && src[i + 1] === "-") { const t = src[i + 2] === "-"; buf += t ? "—" : "–"; i += t ? 3 : 2; continue; }
    if (ch === "\\") {
      const nx = src[i + 1];
      if (nx === "\\") { flush(); parent.appendChild(document.createElement("br")); i += 2; continue; }
      if (nx && /[%&_#${}\s,;!]/.test(nx)) { buf += /[,;!\s]/.test(nx) ? " " : nx; i += 2; continue; }
      const m = /^\\([a-zA-Z@]+)\*?/.exec(src.slice(i));
      if (!m) { i++; continue; }
      const cmd = m[1];
      let j = i + m[0].length;
      if (cmd in DECL_STYLE) { // \bfseries usw. gilt bis zum Ende der Gruppe
        flush();
        const st = DECL_STYLE[cmd];
        const sp = document.createElement("span");
        if (st) sp.style[st[0]] = st[1];
        renderInline(src.slice(j).replace(/^ /, ""), sp); parent.appendChild(sp);
        return;
      }
      if (cmd === "textcolor" || cmd === "colorbox" || cmd === "hlc") {
        const model = /^\[([^\]]*)\]/.exec(src.slice(j)); if (model) j += model[0].length;
        const a1 = argAt(j), a2 = a1 && argAt(a1.end);
        if (a2) {
          flush();
          const sp = document.createElement("span");
          const col = cssColor(a1.text, model ? model[1] : cmd === "hlc" ? "HTML" : "");
          if (col) { if (cmd === "textcolor") sp.style.color = col; else sp.style.background = col; }
          renderInline(a2.text, sp); parent.appendChild(sp); i = a2.end; continue;
        }
      }
      // Tabellenzellen: \cellcolor / \rowcolor färben die Zelle bzw. Zeile, \multirow zeigt nur den Text
      if (cmd === "cellcolor" || cmd === "rowcolor") {
        const model = /^\[([^\]]*)\]/.exec(src.slice(j)); if (model) j += model[0].length;
        const a1 = argAt(j);
        if (a1) {
          const col = cssColor(a1.text, model ? model[1] : "");
          if (col) parent.dataset[cmd === "rowcolor" ? "trRow" : "trCell"] = col;
          i = a1.end; while (src[i] === " ") i++; continue;
        }
      }
      if (cmd === "multirow") {
        let k = j; const a1 = argAt(k);
        if (a1) {
          k = a1.end; const opt = /^\s*\[[^\]]*\]/.exec(src.slice(k)); if (opt) k += opt[0].length;
          const a2 = argAt(k), a3 = a2 && argAt(a2.end);
          if (a3) { flush(); renderInline(a3.text, parent); i = a3.end; continue; }
        }
      }
      if (cmd === "color") { const a = argAt(j); if (a) { flush(); const sp = document.createElement("span"); const col = cssColor(a.text, ""); if (col) sp.style.color = col; renderInline(src.slice(a.end), sp); parent.appendChild(sp); return; } }
      const a = argAt(j);
      if (WRAP_TAG[cmd] && a) {
        flush();
        const w = WRAP_TAG[cmd], t = document.createElement(w[0]);
        if (w[1]) t.style[w[1]] = w[2];
        renderInline(a.text, t); parent.appendChild(t); i = a.end; continue;
      }
      if (/^(ref|eqref|autoref|cite|label|pageref)$/.test(cmd) && a) { if (cmd !== "label") buf += cmd === "cite" ? `[${a.text}]` : "?"; i = a.end; continue; }
      if (a) { flush(); renderInline(a.text, parent); i = a.end; continue; } // unbekannter Befehl: nur den Inhalt zeigen
      i = j; continue;
    }
    buf += ch; i++;
  }
  flush();
}
const hasMarkup = (s) => /[\\${}~]|--/.test(s);

/* Nur-Anzeige für komplexe Tabellen (zusammengefasste Spalten, Teil-Linien, Farben) */
function renderRichTable(dom) {
  const md = parseTabularRich(dom.dataset.src);
  dom.replaceChildren();
  const bar = el("div", "tw-bar");
  bar.appendChild(el("span", "tw-title", tr("Tabelle")));
  bar.appendChild(el("span", "tw-note", tr("mit zusammengefassten Spalten oder Linien – Doppelklick zum Bearbeiten")));
  const code = el("button", "tw-btn tw-code", tr("Als Code"));
  code.addEventListener("mousedown", (e) => e.preventDefault());
  code.addEventListener("click", () => { const v = dom._view; const pos = v.posAtDOM(dom); revealAt(v, pos + dom.dataset.src.indexOf("{") + 1); });
  bar.appendChild(code);
  dom.addEventListener("dblclick", (e) => { if (e.target.closest(".tw-bar")) return; const v = dom._view; const pos = v.posAtDOM(dom); revealAt(v, pos + dom.dataset.src.indexOf("{") + 1); });
  const table = document.createElement("table");
  table.className = "tw-table tw-rich";
  const ncol = md.aligns.length;
  const ruleCss = (r) => (r.type === "thick" ? "2px solid var(--ink)" : "1px solid var(--ink)");
  md.rows.forEach((row, ri) => {
    const trEl = document.createElement("tr");
    let col = 1;
    for (const cell of row.cells) {
      const td = document.createElement("td");
      if (cell.span > 1) td.colSpan = cell.span;
      const k = (cell.align || (md.aligns[col - 1] || "l"))[0];
      td.style.textAlign = k === "c" ? "center" : k === "r" ? "right" : "left";
      if (!/^[pmb]/.test(md.aligns[col - 1] || "")) td.style.whiteSpace = "nowrap";
      const vr = cell.vr || (md.hasV && false);
      if (vr) td.style.borderRight = "1px solid var(--ink)";
      // Linien über dieser Zeile (ganze Breite oder nur bestimmte Spalten)
      const last = col + cell.span - 1;
      for (const r of row.above) if (r.type !== "part" || (r.from <= last && r.to >= col)) td.style.borderTop = ruleCss(r);
      if (ri === md.rows.length - 1) for (const r of md.below) if (r.type !== "part" || (r.from <= last && r.to >= col)) td.style.borderBottom = ruleCss(r);
      renderInline(cell.src, td);
      if (td.dataset.trRow) trEl.style.background = td.dataset.trRow;
      if (td.dataset.trCell) td.style.background = td.dataset.trCell;
      trEl.appendChild(td);
      col += cell.span;
    }
    while (col <= ncol) { trEl.appendChild(document.createElement("td")); col++; }
    table.appendChild(trEl);
  });
  // senkrechte Linien aus der Spaltenangabe (z.B. rcc|cc)
  const spec = /\\begin\{tabular\}(?:\[[^\]]*\])?\{([^}]*)\}/.exec(dom.dataset.src);
  if (spec) {
    const bars = []; let c = 0;
    for (const ch of spec[1]) { if ("lcrpmbX".includes(ch)) c++; else if (ch === "|") bars.push(c); }
    table.querySelectorAll("tr").forEach((trEl) => {
      let cc = 0;
      for (const td of trEl.children) { cc += td.colSpan || 1; if (bars.includes(cc) && cc < ncol) td.style.borderRight = "1px solid var(--ink)"; }
    });
  }
  dom.appendChild(bar);
  dom.appendChild(table);
}

class TableWidget extends WidgetType {
  constructor(src) { super(); this.lang = getLang() + docLang(); this.src = src; }
  eq(o) { return o.lang === this.lang && o.src === this.src; }
  updateDOM(dom) { return dom.dataset.src === this.src && dom.dataset.lang === this.lang; }
  toDOM(view) {
    const dom = document.createElement("div");
    dom.className = "cm-tablew";
    dom.contentEditable = "false";
    dom.dataset.src = this.src;
    dom.dataset.lang = this.lang;
    dom._view = view;
    if (isComplexTabular(this.src)) { dom.classList.add("cm-tablew-rich"); renderRichTable(dom); return dom; }
    dom._model = parseTabular(this.src);
    dom._cur = { r: 0, c: 0 };
    renderTable(dom);
    return dom;
  }
  ignoreEvent() { return true; }
}

function tableStyleKey(md) { return md.style === "hline" && md.hasV ? "grid" : md.style === "booktabs" ? "booktabs" : md.style === "none" ? "none" : "booktabs"; }

function commitTable(dom) {
  const view = dom._view;
  const oldSrc = dom.dataset.src;
  const newSrc = serializeTabular(dom._model);
  if (newSrc === oldSrc) return;
  let from;
  try { from = view.posAtDOM(dom); } catch { return; }
  if (view.state.sliceDoc(from, from + oldSrc.length) !== oldSrc) return;
  dom.dataset.src = newSrc;
  view.dispatch({ changes: { from, to: from + oldSrc.length, insert: newSrc } });
}

function focusCell(dom, atEnd = true) {
  const { r, c } = dom._cur;
  const td = dom.querySelector(`td[data-r="${r}"][data-c="${c}"]`);
  if (!td) return;
  td.focus();
  const range = document.createRange();
  range.selectNodeContents(td);
  range.collapse(!atEnd);
  const sel = window.getSelection();
  sel.removeAllRanges(); sel.addRange(range);
}

/* Zelle bearbeiten: \%, \&, \_ und \# als gewöhnliche Zeichen zeigen, solange sonst kein LaTeX darin steht; beim Tippen wieder zurück
   (_ und # setzt textZeichen beim Speichern um) */
const zelleZeigen = (s) => { const x = s.replace(/\\([%&_#])/g, "$1"); return hasMarkup(x) ? s : x; };
const zelleLesen = (s) => s.replace(/\n/g, " ").replace(/(?<!\\)[%&]/g, "\\$&");
function renderTable(dom) {
  const md = dom._model;
  const cols = md.aligns.length;
  dom.replaceChildren();
  const bar = el("div", "tw-bar");
  bar.appendChild(el("span", "tw-title", tr("Tabelle")));
  const act = (label, title, fn, cls) => {
    const b = el("button", "tw-btn" + (cls ? " " + cls : ""), tr(label));
    b.title = tr(title);
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => { if (fn() === false) return; renderTable(dom); commitTable(dom); focusCell(dom); });
    bar.appendChild(b);
  };
  act("+ Zeile", "Zeile unter der aktuellen einfügen", () => { const r = dom._cur.r; md.rows.splice(r + 1, 0, md.aligns.map(() => "")); dom._cur.r = r + 1; });
  act("+ Spalte", "Spalte rechts der aktuellen einfügen", () => { const c = dom._cur.c; md.aligns.splice(c + 1, 0, "l"); md.rows.forEach((row) => row.splice(c + 1, 0, "")); dom._cur.c = c + 1; });
  act("− Zeile", "Aktuelle Zeile löschen", () => { if (md.rows.length < 2) return false; md.rows.splice(dom._cur.r, 1); dom._cur.r = Math.min(dom._cur.r, md.rows.length - 1); });
  act("− Spalte", "Aktuelle Spalte löschen", () => { if (cols < 2) return false; md.aligns.splice(dom._cur.c, 1); md.rows.forEach((row) => row.splice(dom._cur.c, 1)); dom._cur.c = Math.min(dom._cur.c, md.aligns.length - 1); });
  act(STYLE_LABEL[tableStyleKey(md)], "Linienstil wechseln", () => {
    const k = tableStyleKey(md);
    if (k === "booktabs") { md.style = "hline"; md.hasV = true; }
    else if (k === "grid") { md.style = "none"; md.hasV = false; }
    else { md.style = "booktabs"; md.hasV = false; }
  });
  const code = el("button", "tw-btn tw-code", tr("Als Code"));
  code.title = tr("Tabelle als LaTeX-Code bearbeiten");
  code.addEventListener("mousedown", (e) => e.preventDefault());
  code.addEventListener("click", () => { const v = dom._view; const pos = v.posAtDOM(dom); revealAt(v, pos + dom.dataset.src.indexOf("{") + 1); });
  bar.appendChild(code);

  const table = document.createElement("table");
  table.className = "tw-table" + (" tw-" + tableStyleKey(md));
  const ah = document.createElement("tr");
  ah.className = "tw-alignrow";
  md.aligns.forEach((a, c) => {
    const th = document.createElement("th");
    const k = a[0];
    const b = el("button", "tw-al", ALIGN_ICON[k] || "¶");
    b.title = k === "p" || k === "m" || k === "b" ? tr("Spalte mit fester Breite ({0})", a) : tr("Ausrichtung ändern");
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => { md.aligns[c] = k === "l" ? "c" : k === "c" ? "r" : "l"; dom._cur.c = c; renderTable(dom); commitTable(dom); });
    th.appendChild(b);
    ah.appendChild(th);
  });
  table.appendChild(ah);
  md.rows.forEach((row, r) => {
    const tr = document.createElement("tr");
    if (r === 0 && md.rows.length > 1 && md.style !== "none") tr.className = "tw-head";
    row.forEach((cell, c) => {
      const td = document.createElement("td");
      td.contentEditable = "true";
      td.spellcheck = false;
      const show = () => { td.replaceChildren(); if (hasMarkup(md.rows[r][c])) { td.classList.add("tw-rendered"); renderInline(md.rows[r][c], td); } else { td.classList.remove("tw-rendered"); td.textContent = md.rows[r][c]; } };
      show();
      const k = md.aligns[c][0];
      td.style.textAlign = k === "c" ? "center" : k === "r" ? "right" : "left";
      if (!/^[pmbX]/.test(md.aligns[c])) td.style.whiteSpace = "nowrap";
      td.dataset.r = r; td.dataset.c = c;
      // Beim Bearbeiten den Code der Zelle zeigen (z.B. \textbf{…}), sonst das Ergebnis
      td.addEventListener("focus", () => { dom._cur = { r, c }; dom.classList.add("tw-active"); if (td.classList.contains("tw-rendered")) { td.classList.remove("tw-rendered"); td.textContent = zelleZeigen(md.rows[r][c]); const rg = document.createRange(); rg.selectNodeContents(td); rg.collapse(false); const se = window.getSelection(); se.removeAllRanges(); se.addRange(rg); } });
      td.addEventListener("blur", () => { dom.classList.remove("tw-active"); show(); });
      td.addEventListener("input", () => { md.rows[r][c] = zelleLesen(td.textContent); commitTable(dom); });
      td.addEventListener("paste", (e) => { e.preventDefault(); document.execCommand("insertText", false, (e.clipboardData.getData("text/plain") || "").replace(/\s*\n\s*/g, " ")); });
      td.addEventListener("keydown", (e) => cellKey(e, dom, r, c));
      tr.appendChild(td);
    });
    table.appendChild(tr);
  });
  dom.appendChild(bar);
  dom.appendChild(table);
}

function cellKey(e, dom, r, c) {
  const md = dom._model;
  const rows = md.rows.length, cols = md.aligns.length;
  const go = (nr, nc, atEnd = true) => { dom._cur = { r: nr, c: nc }; focusCell(dom, atEnd); e.preventDefault(); };
  if (e.key === "Tab") {
    if (e.shiftKey) { if (c > 0) go(r, c - 1); else if (r > 0) go(r - 1, cols - 1); else e.preventDefault(); }
    else if (c < cols - 1) go(r, c + 1);
    else if (r < rows - 1) go(r + 1, 0);
    else { md.rows.push(md.aligns.map(() => "")); renderTable(dom); commitTable(dom); go(r + 1, 0); }
  } else if (e.key === "Enter") {
    if (r < rows - 1) go(r + 1, c);
    else { md.rows.push(md.aligns.map(() => "")); renderTable(dom); commitTable(dom); go(r + 1, c); }
  } else if (e.key === "ArrowDown" && r < rows - 1) go(r + 1, c);
  else if (e.key === "ArrowUp" && r > 0) go(r - 1, c);
  else if (e.key === "Escape") { e.preventDefault(); e.target.blur(); dom._view.focus(); }
}

/* ------------------------------------------------------------------ */
/* Bilder                                                              */
/* ------------------------------------------------------------------ */
const imageCache = new Map(); // Name → Data-URL | null (nicht gefunden) | "pdf"
const imagePending = new Set();

function imageKey(name) { return (imgBase() || "") + "|" + name; }

function loadImage(name) {
  const key = imageKey(name);
  if (imageCache.has(key) || imagePending.has(key) || !invoke) return;
  imagePending.add(key);
  invoke("read_image", { path: imgBase(), name })
    .then(async (url) => {
      // PDF-Grafik: erste Seite als Bild zeichnen (wie bei Overleaf)
      if (url.startsWith("data:application/pdf")) {
        try { imageCache.set(key, (await pdfFirstPage(url)).url); } catch { imageCache.set(key, "pdf"); }
      } else imageCache.set(key, url);
    })
    .catch((e) => imageCache.set(key, String(e).includes("PDF") ? "pdf" : null))
    .finally(() => { imagePending.delete(key); view.dispatch({ effects: refresh.of(null) }); });
}

/* ------------------------------------------------------------------ */
/* chemfig: Strukturformeln mit Tectonic zeichnen und im Editor zeigen  */
/* ------------------------------------------------------------------ */
const chemCache = new Map(); // Snippet → { url } | { err }
const chemPending = new Set();
function chemSetup(text) {
  const lines = [];
  for (const l of ((meta.extra || "") + "\n" + text).split("\n")) if (/^\s*\\(setchemfig|definesubmol|setatomsep|setbondoffset|setdoublesep|setcrambond|setlewis|setbondstyle|setarrowdefault)\b/.test(l)) lines.push(l.trim());
  return lines;
}
function chemSnippet(code, setup) {
  return ["\\documentclass[border=2pt]{standalone}", "\\usepackage{chemfig}", ...(/\\ce\{/.test(code) ? ["\\usepackage[version=4]{mhchem}"] : []), ...setup, "\\begin{document}", code, "\\end{document}", ""].join("\n");
}
function loadChem(snip) {
  if (chemCache.has(snip) || chemPending.has(snip) || !invoke) return;
  chemPending.add(snip);
  invoke("render_snippet", { content: snip })
    .then(async (b64) => {
      const url = (await pdfFirstPage("data:application/pdf;base64," + b64, 1400)).url;
      const im = new Image(); im.src = url; await im.decode().catch(() => {});
      // pdf.js zeichnet kleine Seiten 3-fach: zurück auf Schriftgrösse umrechnen
      chemCache.set(snip, { url, pt: im.naturalWidth / 3, w: im.naturalWidth, h: im.naturalHeight }); // Breite in pt wie im PDF
    })
    .catch((e) => chemCache.set(snip, { err: String(e) }))
    .finally(() => { chemPending.delete(snip); view.dispatch({ effects: refresh.of(null) }); });
}
class ChemWidget extends WidgetType {
  constructor(code, snip, cursor) { super(); this.code = code; this.snip = snip; this.cursor = cursor; this.state = JSON.stringify(chemCache.get(snip) || null); }
  eq(o) { return o.snip === this.snip && o.rel === this.rel && o.state === this.state; }
  toDOM(view) {
    const box = el("span", "cm-chem");
    const c = chemCache.get(this.snip);
    if (c && c.url) {
      const img = document.createElement("img");
      img.src = c.url; img.alt = this.code;
      if (c.pt) { img.style.width = `calc(var(--cm, 37.14px) * ${(c.pt * 2.54 / 72.27).toFixed(4)})`; img.style.aspectRatio = c.w + " / " + c.h; } // im Massstab des Blatts (zoomt mit), feste Grösse: kein Springen beim Tippen
      box.appendChild(img);
      box.title = tr("Strukturformel – Doppelklick zeigt den Code");
    } else {
      box.classList.add("cm-chem-ph");
      if (c && c.err) { box.classList.add("cm-chem-err"); box.textContent = tr("Strukturformel: {0}", c.err.replace(/^!\s*/, "")); }
      else { box.textContent = invoke ? tr("Strukturformel wird gezeichnet …") : tr("Strukturformel (Vorschau in der Desktop-App)"); loadChem(this.snip); }
    }
    box.addEventListener("mousedown", jump(view, this));
    return box;
  }
  ignoreEvent() { return false; }
}
/* Alle \chemfig{…} und \schemestart … \schemestop finden */
function findChem(text) {
  const out = [];
  for (const m of text.matchAll(/\\schemestart\b[\s\S]*?\\schemestop\b/g)) out.push({ from: m.index, to: m.index + m[0].length });
  const inScheme = (p) => out.some((o) => p >= o.from && p < o.to);
  const re = /\\chemfig\*?(\[[^\]]*\])?\{/g;
  let m;
  while ((m = re.exec(text))) {
    if (inScheme(m.index)) continue;
    let from = m.index;
    const close = matchBrace(text, m.index + m[0].length - 1);
    if (close < 0) continue;
    let to = close + 1;
    // \chemname{\chemfig{…}}{Name} als Ganzes
    const pre = text.slice(Math.max(0, from - 10), from);
    if (pre.endsWith("\\chemname{")) {
      const nf = from - 10, c2 = to;
      if (text[c2] === "}" && text[c2 + 1] === "{") { const c3 = matchBrace(text, c2 + 1); if (c3 > 0) { from = nf; to = c3 + 1; } }
    }
    out.push({ from, to });
    re.lastIndex = to;
  }
  return out.sort((a, b) => a.from - b.from);
}

/* Zurück in TexRay: Bilder neu laden, falls sie draussen geändert wurden (z.B. neu exportierter Graph) */
let imgReloadAt = 0;
window.addEventListener("focus", () => {
  if (!invoke || Date.now() - imgReloadAt < 3000) return;
  imgReloadAt = Date.now();
  refreshKeys(); // .bib/.tex-Dateien könnten draussen geändert worden sein
  if (!imageCache.size) return;
  imageCache.clear();
  view.dispatch({ effects: refresh.of(null) });
});

const OV_LINE = /^(\s*)\\TR(hinten|vorne)\{([lcr])\}\{(-?[\d.]+)\}\{(-?[\d.]+)\}\{([^{}]*)\}\{([^{}]*)\}\s*$/;
/* Bild hinter/vor dem Text: liegt über den folgenden Zeilen, Verschiebung in cm ab der Stelle im Text */
function placeOverlay(frame, ov) {
  frame.style.position = "absolute";
  frame.style.top = `calc(var(--cm, 37.14px) * ${ov.y})`;
  const x = `var(--cm, 37.14px) * ${ov.x}`;
  if (ov.al === "c") { frame.style.left = `calc(50% + ${x})`; frame.style.translate = "-50% 0"; }
  else if (ov.al === "r") { frame.style.right = `calc(0px - ${x})`; frame.style.left = ""; }
  else frame.style.left = `calc(${x})`;
}
function widthPercent(opts) {
  const m = /width\s*=\s*([\d.]*)\s*\\(textwidth|linewidth|columnwidth)/.exec(opts);
  if (m) return Math.min(100, (parseFloat(m[1] || "1") || 1) * 100);
  const cm = /width\s*=\s*([\d.]+)\s*(cm|mm|in|pt)/.exec(opts);
  if (cm) { const f = { cm: 1, mm: 0.1, in: 2.54, pt: 0.0353 }[cm[2]]; return Math.min(100, (parseFloat(cm[1]) * f / 15) * 100); }
  const sc = /scale\s*=\s*([\d.]+)/.exec(opts);
  if (sc) return Math.min(100, parseFloat(sc[1]) * 60);
  return 60;
}

/* Bild-Optionen lesen: Höhe in cm und Drehwinkel (Breite: widthPercent) */
function heightCm(opts) {
  const m = /(?:^|,)\s*height\s*=\s*([\d.]+)\s*(cm|mm|in|pt)/.exec(opts);
  return m ? parseFloat(m[1]) * { cm: 1, mm: 0.1, in: 2.54, pt: 0.0353 }[m[2]] : 0;
}
function angleOf(opts) { const m = /(?:^|,)\s*angle\s*=\s*(-?[\d.]+)/.exec(opts); return m ? parseFloat(m[1]) || 0 : 0; }
let imgSel = null; // Zeilenanfang des ausgewählten Bilds (Anfasser sichtbar)
const imgRatio = new Map(); // Bildname → Höhe / Breite des Originals
/* Bild im Editor wie im PDF: Breite in % der Zeilenbreite, Höhe in cm, Drehung um die Mitte –
   gedrehte Bilder brauchen Platz wie in LaTeX, darum Ränder ausgleichen (alles in Prozent/cm, zoomt mit) */
function layoutFrame(frame, img, name, wPct, hCm, ang) {
  frame.style.width = wPct + "%";
  img.style.height = hCm ? `calc(var(--cm, 37.14px) * ${hCm})` : "";
  const ratio = imgRatio.get(name);
  if (!ang) { frame.style.transform = ""; frame.style.margin = ""; return; }
  frame.style.transform = `rotate(${-ang}deg)`;
  if (!hCm && !ratio) return;
  const r = (ang * Math.PI) / 180, c = Math.abs(Math.cos(r)), si = Math.abs(Math.sin(r));
  const h = hCm ? `(var(--cm, 37.14px) * ${hCm})` : `${(wPct * ratio).toFixed(3)}%`, w = `${wPct}%`;
  frame.style.margin = `calc((${si.toFixed(4)} * ${w} + ${(c - 1).toFixed(4)} * ${h}) / 2) calc((${(c - 1).toFixed(4)} * ${w} + ${si.toFixed(4)} * ${h}) / 2)`;
}
class ImageWidget extends WidgetType {
  constructor(name, opts, cursor, align, line, ov) {
    super(); this.lang = getLang() + docLang();
    this.name = name; this.opts = opts; this.cursor = cursor; this.align = align || "left"; this.line = line;
    this.ov = ov || null; this.ovKey = ov ? `${ov.mode}|${ov.al}|${ov.x}|${ov.y}` : "";
    this.data = imageCache.get(imageKey(name));
    this.sel = imgSel != null && imgSel === line;
  }
  eq(o) { return o.lang === this.lang && o.name === this.name && o.opts === this.opts && o.data === this.data && o.align === this.align && o.sel === this.sel && o.ovKey === this.ovKey; }
  toDOM(v) {
    const box = document.createElement("div");
    box.className = "cm-imgblock cm-al-" + (this.ov ? "ov cm-ov-" + this.ov.mode + " cm-ova-" + this.ov.al : this.align) + (this.sel ? " img-sel" : "");
    const wPct = widthPercent(this.opts), hCm = heightCm(this.opts), ang = angleOf(this.opts);
    if (this.data && this.data !== "pdf") {
      const frame = el("span", "img-frame");
      if (this.ov) placeOverlay(frame, this.ov);
      const img = document.createElement("img");
      img.src = this.data;
      img.alt = this.name;
      img.draggable = false;
      frame.appendChild(img);
      layoutFrame(frame, img, this.name, wPct, hCm, ang);
      if (this.ov && this.ov.mode === "hinten") {
        // hinter dem Text: kleiner Griff zum Auswählen, weil der Text darüber liegt
        const grip = el("span", "img-ovgrip");
        grip.innerHTML = LAYOUT_ICONS.hinten;
        grip.title = tr("Bild hinter dem Text: klicken zum Auswählen");
        placeOverlay(grip, this.ov);
        box.appendChild(grip);
      }
      img.addEventListener("load", () => {
        if (!imgRatio.has(this.name) && img.naturalWidth) { imgRatio.set(this.name, img.naturalHeight / img.naturalWidth); layoutFrame(frame, img, this.name, wPct, hCm, ang); }
        v.requestMeasure();
      });
      if (this.sel) addImageHandles(v, this, frame, img);
      box.appendChild(frame);
    } else {
      const ph = el("div", "cm-imgph");
      ph.style.width = wPct + "%";
      const msg = this.data === "pdf" ? tr("PDF-Grafik konnte nicht angezeigt werden")
        : this.data === null ? tr("Bild nicht gefunden")
        : invoke ? tr("Bild wird geladen …") : tr("Vorschau in der Desktop-App");
      ph.appendChild(el("div", "cm-imgph-name", this.name));
      ph.appendChild(el("div", "cm-imgph-msg", msg));
      box.appendChild(ph);
      if (this.data === undefined) loadImage(this.name);
    }
    box.title = this.sel ? tr("Ziehen verschiebt das Bild · Entf löscht · Doppelklick zeigt den Code") : tr("Klick wählt das Bild aus · Doppelklick zeigt den Code ({0})", this.name);
    const toCode = jump(v, this);
    box.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      if (e.detail >= 2 || !(this.data && this.data !== "pdf")) { selectImage(v, null); toCode(e); return; }
      e.preventDefault();
      if (!this.sel) selectImage(v, this.line);
    });
    return box;
  }
  ignoreEvent() { return true; }
}

/* ------------------------------------------------------------------ */
/* Dekorationen für die Schreibansicht                                 */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Code aufdecken: nur per Doppelklick (oder wenn man selbst Code tippt) */
/* ------------------------------------------------------------------ */
const setReveal = StateEffect.define();
let lastBlocks = []; // mehrzeilige Bausteine (Tabellen, abgesetzte Formeln) aus dem letzten Durchlauf
const revealField = StateField.define({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setReveal)) return e.value;
    if (v && tr.docChanged) {
      // Am Ende getippter Text gehört zum aufgedeckten Bereich – aber nicht über einen neuen Zeilenumbruch hinaus
      // (sonst bliebe der Code nach Enter dauerhaft sichtbar, weil der Bereich mit jeder neuen Zeile mitwächst)
      const toA = tr.changes.mapPos(v.to, -1), toB = tr.changes.mapPos(v.to, 1);
      const nl = tr.newDoc.sliceString(toA, toB).indexOf("\n");
      v = { from: tr.changes.mapPos(v.from, -1), to: nl < 0 ? toB : toA + nl };
    }
    // Wer selbst einen Befehl (\…) oder eine Formel ($) tippt, sieht den Code dieser Zeile
    if (!v && tr.docChanged && tr.isUserEvent("input.type")) {
      let typed = "";
      tr.changes.iterChanges((a, b, c, d, ins) => { typed += ins.toString(); });
      if (/[\\$]/.test(typed)) { const L = tr.newDoc.lineAt(tr.newSelection.main.head); v = { from: L.from, to: L.to }; }
    }
    if (v && tr.selection) {
      const h = tr.newSelection.main.head;
      if (h < v.from || h > v.to) return null;
    }
    return v;
  },
});
function revealRange(state, pos) {
  const L = state.doc.lineAt(pos);
  let a = L.from, b = L.to, grew = true;
  while (grew) {
    grew = false;
    for (const [x, y] of lastBlocks) if (x <= b && y >= a && (x < a || y > b)) { a = Math.min(a, x); b = Math.max(b, y); grew = true; }
  }
  return { from: a, to: b };
}
function revealAt(view, pos, keepSel) {
  const r = revealRange(view.state, pos);
  const spec = { effects: [setReveal.of(r), EditorView.scrollIntoView(pos, { y: "nearest" })] };
  if (!keepSel) spec.selection = { anchor: Math.min(Math.max(pos, r.from), r.to) };
  view.dispatch(spec);
  view.focus();
}
function hideCode(view) {
  if (!view.state.field(revealField, false)) return false;
  view.dispatch({ effects: setReveal.of(null) });
  return true;
}
/* Verweis anklicken: zum Label springen (auch in anderen Dateien des Projekts) */
function findLabel(text, key) {
  const i = text.indexOf("\\label{" + key + "}");
  return i;
}
async function gotoLabel(view, key) {
  closeCitePop();
  let i = findLabel(view.state.doc.toString(), key);
  if (i < 0) {
    const k = projectKeys.find((x) => x.kind === "label" && x.key === key);
    if (!k) { toast(tr("Unbekanntes Label: {0}", key)); return; }
    await openPath(k.file);
    i = findLabel(view.state.doc.toString(), key);
    if (i < 0) return;
  }
  const L = view.state.doc.lineAt(i);
  view.dispatch({ selection: { anchor: L.to } });
  view.focus({ preventScroll: true });
  smoothScrollTo(view, L.from);
  setTimeout(() => {
    try {
      const d = view.domAtPos(L.from).node;
      const line = (d.nodeType === 1 ? d : d.parentElement).closest(".cm-line, .cm-toc-wrap, .cm-imgblock") || null;
      if (line) { line.classList.remove("cm-flash"); void line.offsetWidth; line.classList.add("cm-flash"); }
    } catch {}
  }, 380);
}
/* Zitat anklicken: Eintrag aus der Literaturdatei zeigen */
let citePop = null;
function closeCitePop() { if (citePop) { citePop.remove(); citePop = null; } }
function showCite(anchor, keys) {
  closeCitePop();
  const map = citeKeys(view.state.doc.toString());
  const box = el("div", "cite-pop");
  for (const k of keys) {
    const c = map.get(k);
    const row = el("div", "cite-row" + (c ? "" : " cite-miss"));
    row.appendChild(el("div", "cite-key", k));
    row.appendChild(el("div", "cite-desc", c ? (c.title || tr("(ohne Titel)")) : tr("Nicht in der Literaturdatei gefunden")));
    if (c && c.file && !samePathJs(c.file, desk.path)) {
      const b = el("button", "cite-open", tr("In {0} öffnen", c.rel || "references.bib"));
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", async () => {
        closeCitePop();
        await openPath(c.file);
        const i = view.state.doc.toString().search(new RegExp("@\\w+\\s*[{(]\\s*" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*,"));
        if (i >= 0) { view.dispatch({ selection: { anchor: i }, effects: EditorView.scrollIntoView(i, { y: "center" }) }); view.focus(); }
      });
      row.appendChild(b);
    }
    box.appendChild(row);
  }
  box.appendChild(el("div", "cite-hint", tr("Doppelklick zeigt den Code")));
  document.body.appendChild(box);
  const r = anchor.getBoundingClientRect();
  box.style.left = Math.max(8, Math.min(r.left, viewW() - box.offsetWidth - 8)) + "px";
  box.style.top = (r.bottom + 6 + box.offsetHeight > innerHeight ? r.top - box.offsetHeight - 6 : r.bottom + 6) + "px";
  citePop = box;
}
document.addEventListener("mousedown", (e) => { if (citePop && !citePop.contains(e.target) && !e.target.closest(".cm-cite")) closeCitePop(); }, true);

let lastMathErrors = [];

const ENV_LABEL = {
  itemize: "Aufzählung", enumerate: "Nummerierte Liste", description: "Beschreibungsliste",
  figure: "Abbildung", table: "Tabelle", center: "Zentriert", flushleft: "Linksbündig", flushright: "Rechtsbündig", abstract: "Zusammenfassung",
  quote: "Zitat", quotation: "Zitat", tabular: "Tabelleninhalt", verbatim: "Unformatierter Text",
  ...NEUE_ENV_LABEL,
};
/* Kästen (0.16): Zeilen in diesen Umgebungen erscheinen im Editor gerahmt wie im PDF */
const KASTEN_ENV = { TRmerksatz: "merk", TRdefinition: "satz", TRsatz: "satz", TRbeispiel: "satz", proof: "beweis" };
// Zeilen, die Struktur sind (kein Fliesstext)
const STRUCT_CMD = /^\\(begin|end|(sub)*section|chapter|paragraph|part|label|caption|centering|raggedright|raggedleft|maketitle|tableofcontents|listoffigures|listoftables|printbibliography|bibliography|bibliographystyle|addbibresource|includegraphics|TRhinten|TRvorne|vspace|newpage|clearpage|pagebreak|item|hline|input|include|newcommand|renewcommand|def|setlength|usepackage|bigskip|medskip|smallskip|par|\[|\]|schemestart|schemestop|setchemfig|definesubmol|addcontentsline|addtocontents|thispagestyle|pagestyle|appendix|setcounter|addtocounter|sisetup|hypersetup|printindex|frontmatter|mainmatter|backmatter|FloatBarrier)\b|^\\[\[\]]|^\$\$|^%/;
const FORMAT_CLS = { textbf: "cm-bold", textit: "cm-italic", emph: "cm-italic", underline: "cm-underline", texttt: "cm-mono", sout: "cm-strike", textsuperscript: "cm-sup", textsubscript: "cm-sub", textsc: "cm-kapit", textsf: "cm-sans", fbox: "cm-fbox" };

/* Code-Blöcke (verbatim, lstlisting, minted): Inhalt ist kein LaTeX – $, %, { usw. darin zählen nicht */
const VERB_ENV = /^(verbatim|Verbatim|lstlisting|minted|comment)\*?$/;
function findVerbatim(text) {
  const out = [];
  const re = /^[ \t]*\\begin\{([A-Za-z]+\*?)\}(\[[^\]\n]*\])?(\{([^}\n]*)\})?[^\n]*$/gm;
  let m;
  while ((m = re.exec(text))) {
    if (!VERB_ENV.test(m[1])) continue;
    const endTag = "\\end{" + m[1] + "}";
    const e = text.indexOf(endTag, m.index + m[0].length);
    if (e < 0) continue;
    const endLineFrom = text.lastIndexOf("\n", e - 1) + 1;
    const nl = text.indexOf("\n", e);
    const to = nl < 0 ? text.length : nl;
    out.push({ name: m[1], lang: m[1] === "minted" ? m[4] || "" : (/language\s*=\s*([^,\]]+)/.exec(m[2] || "") || [])[1] || "", from: m.index, beginTo: m.index + m[0].length, endFrom: endLineFrom, to });
    re.lastIndex = to;
  }
  return out;
}
/* Inhalt der Code-Blöcke durch Leerzeichen ersetzen (Länge und Zeilen bleiben gleich) */
function maskVerbatim(text, verbs = findVerbatim(text)) {
  if (!verbs.length) return text;
  let out = "", last = 0;
  for (const v of verbs) {
    out += text.slice(last, v.beginTo) + text.slice(v.beginTo, v.endFrom).replace(/[^\n]/g, " ");
    last = v.endFrom;
  }
  return out + text.slice(last);
}

/* Belegte Bereiche schnell abfragen (statt bei jeder Frage alle Bereiche durchzugehen – das bremste das Tippen in langen Dokumenten).
   Bereiche sind halboffen [a, b) und nach Anfang sortiert. */
class Ranges {
  constructor(merge) { this.s = []; this.e = []; this.merge = merge; }
  // letzter Index mit Anfang < x (bzw. <= x bei incl)
  last(x, incl) { let lo = 0, hi = this.s.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (incl ? this.s[mid] <= x : this.s[mid] < x) lo = mid + 1; else hi = mid; } return lo - 1; }
  /* Liegt p in einem Bereich? (Bereiche überlappen nie: sie werden beim Eintragen zusammengelegt) */
  has(p) { const i = this.last(p, true); return i >= 0 && p < this.e[i]; }
  /* Überschneidet [a, b) einen Bereich? (gleiche Regel wie früher: a < Ende und b > Anfang) */
  overlaps(a, b) { const i = this.last(b, false); return i >= 0 && this.e[i] > a; }
  add(a, b) {
    if (this.merge) {
      if (!(b > a)) return;
      let i = this.last(a, true);
      if (i >= 0 && this.e[i] >= a) { a = this.s[i]; b = Math.max(b, this.e[i]); } else i++;
      let j = i;
      while (j < this.s.length && this.s[j] <= b) { b = Math.max(b, this.e[j]); j++; }
      this.s.splice(i, j - i, a); this.e.splice(i, j - i, b);
      return;
    }
    // ohne Zusammenlegen (Ersetzungen überschneiden sich nie): gleiche Anfänge nach Ende ordnen
    let lo = 0, hi = this.s.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.s[mid] < a || (this.s[mid] === a && this.e[mid] <= b)) lo = mid + 1; else hi = mid; }
    this.s.splice(lo, 0, a); this.e.splice(lo, 0, b);
  }
}

/* Formel-Fehler merken: sonst würde bei jedem Tastendruck jede Formel des Dokuments neu mit KaTeX gesetzt */
const mathErrCache = new Map();
function mathError(src, display) {
  const k = (display ? "D" : "I") + (meta.extra || "") + "\u0000" + src;
  if (mathErrCache.has(k)) return mathErrCache.get(k);
  if (mathErrCache.size > 3000) mathErrCache.clear();
  const err = renderMath(src, display, document.createElement("span"));
  mathErrCache.set(k, err);
  return err;
}

function buildDecorations(state) {
  const doc = state.doc;
  const full = doc.toString();
  const verbs = findVerbatim(full);
  const text = maskVerbatim(full, verbs);
  const bibKeys = citeKeys(text); // für \printbibliography und \cite
  // Code wird nur gezeigt, wo per Doppelklick aufgedeckt wurde (oder gerade Code getippt wird)
  const rv = state.field(revealField, false);
  const near = (a, b) => !!rv && rv.from <= b && rv.to >= a;
  const blocks = [];
  const guards = []; // versteckte Formatierungs-Teile, die man im Schreibmodus nicht einzeln löschen kann
  const snaps = new Map(); // Klick-Position → bessere Cursor-Position (wie in Word: am Ende eines fetten Worts bleibt man fett)
  const guard = (from, to, ...parts) => { const ps = parts.filter((p) => p && p[1] > p[0]); if (ps.length) guards.push({ from, to, parts: ps }); };
  const decos = [];
  const replaced = [];
  const repSet = new Ranges(false);
  const occSet = new Ranges(true);
  const occ = { push: ([a, b]) => occSet.add(a, b) };
  const inOcc = (p) => occSet.has(p);
  const canReplace = (a, b) => !repSet.overlaps(a, b);
  const addRep = (a, b) => { replaced.push([a, b]); repSet.add(a, b); };
  const hidden = []; // unsichtbare (breitenlose) Code-Teile
  const hide = (a, b) => { if (b > a && canReplace(a, b)) { decos.push(Decoration.replace({}).range(a, b)); addRep(a, b); hidden.push([a, b]); return true; } return false; };
  const put = (a, b, widget, block) => { if (typeof widget.cursor === "number") widget.rel = widget.cursor - a; if (canReplace(a, b)) { decos.push(Decoration.replace({ widget, block: !!block }).range(a, b)); addRep(a, b); return true; } return false; };
  const mark = (a, b, cls) => { if (b > a) decos.push(Decoration.mark({ class: cls }).range(a, b)); };
  const faded = (a, b) => mark(a, b, "cm-markup");
  const mathErrors = [];

  /* Code-Blöcke: Kopfzeile als Hinweis «Code · R», Inhalt in Schreibmaschinenschrift, nichts darin wird umgewandelt */
  for (const v of verbs) {
    occ.push([v.from, v.to]);
    blocks.push([v.from, v.to]);
    const bl = doc.lineAt(v.from), el = doc.lineAt(v.endFrom);
    for (let n = bl.number + 1; n < el.number; n++) decos.push(Decoration.line({ class: "cm-codeblock" }).range(doc.line(n).from));
    if (near(v.from, v.to)) { faded(bl.from, bl.to); faded(el.from, el.to); continue; }
    const label = v.name === "comment" ? tr("Kommentar") : v.lang ? tr("Code · {0}", v.lang) : tr("Code");
    put(bl.from, bl.to, new Chip(label, "cm-envlabel cm-codelabel", bl.to));
    hide(el.from, el.to);
    guard(bl.from, el.to, [bl.from, bl.to], [el.from - 1, el.to]);
  }

  /* Zeichnungen (Stift): der Anker \TRzeichnungS{…} bzw. \TRzeichnung{…} ist unsichtbar, die Zeichnung liegt über dem Text */
  for (const m of text.matchAll(ZEICHNUNG_G)) {
    if (inOcc(m.index)) continue;
    put(m.index, m.index + m[0].length, new ZeichnungWidget(+m[2], +m[3], +m[4], m[1] === "S"));
  }

  /* Tabellen (vor den Formeln, damit Formeln in Zellen nicht doppelt ersetzt werden) */
  for (const tb of findTables(text)) {
    const L1 = doc.lineAt(tb.from), L2 = doc.lineAt(tb.to);
    if (text.slice(L1.from, tb.from).trim() || text.slice(tb.to, L2.to).trim()) continue;
    blocks.push([L1.from, L2.to]);
    if (near(L1.from, L2.to)) continue;
    const src = text.slice(L1.from, L2.to);
    if (!parseTabular(src)) continue;
    occ.push([L1.from, L2.to]);
    put(L1.from, L2.to, new TableWidget(src), true);
  }

  /* Mathe */
  const { res: maths } = findMath(text);
  for (const m of maths) {
    if (inOcc(m.from)) continue;
    occ.push([m.from, m.to]);
    const L1 = doc.lineAt(m.from), L2 = doc.lineAt(m.to);
    const err = mathError(m.src, m.display);
    if (err) mathErrors.push({ pos: m.from, msg: tr("Formel: {0}", err) });
    if (m.display) blocks.push([m.from, m.to]);
    if (near(m.from, m.to)) {
      mark(m.from, m.to, "cm-math-src");
      if (m.display) decos.push(Decoration.widget({ widget: new PreviewWidget(m.src, true), block: true, side: 1 }).range(L2.to));
      else decos.push(Decoration.widget({ widget: new PreviewWidget(m.src, false), side: 1 }).range(m.to));
      continue;
    }
    if (!m.display && /^\s*\\item\[[^\]]*$/.test(text.slice(L1.from, m.from))) continue; // \item[$\star$]: zeigt das Listenzeichen selbst
    const w = new MathWidget(m.src, m.display, m.to);
    if (m.display) {
      const before = text.slice(L1.from, m.from), after = text.slice(m.to, L2.to);
      if (!before.trim() && !after.trim()) { put(L1.from, L2.to, w, true); continue; }
    }
    put(m.from, m.to, w, false);
  }
  lastMathErrors = mathErrors;

  /* Kommentare */
  for (const [a, b] of findComments(text)) {
    if (inOcc(a)) continue;
    occ.push([a, b]);
    mark(a, b, "cm-comment");
  }

  /* chemfig-Strukturformeln */
  const chems = /\\(chemfig|schemestart)/.test(text) ? findChem(text) : [];
  if (chems.length) {
    const setup = chemSetup(text);
    for (const c of chems) {
      if (inOcc(c.from)) continue;
      occ.push([c.from, c.to]);
      const code = text.slice(c.from, c.to);
      const snip = chemSnippet(code, setup);
      if (code.includes("\n")) blocks.push([c.from, c.to]);
      if (near(c.from, c.to)) {
        mark(c.from, c.to, "cm-math-src");
        const pw = new ChemWidget(code, snip, c.to); pw.rel = 0;
        decos.push(Decoration.widget({ widget: pw, side: 1 }).range(c.to));
        continue;
      }
      put(c.from, c.to, new ChemWidget(code, snip, c.to));
    }
  }

  /* Zahlen mit Einheit (siunitx) */
  for (const sm of text.matchAll(/\\(SI|si|num|qty|unit|ang)(\[[^\]\n]*\])?\{/g)) {
    const from = sm.index;
    if (inOcc(from)) continue;
    const zwei = sm[1] === "SI" || sm[1] === "qty";
    const o1 = from + sm[0].length - 1, c1 = matchBrace(text, o1);
    if (c1 < 0) continue;
    let end = c1 + 1;
    const args = [text.slice(o1 + 1, c1)];
    if (zwei) {
      const rest = /^(\[[^\]\n]*\])?\{/.exec(text.slice(end));
      if (!rest) continue;
      const o2 = end + rest[0].length - 1, c2 = matchBrace(text, o2);
      if (c2 < 0) continue;
      args.push(text.slice(o2 + 1, c2)); end = c2 + 1;
    }
    if (text.slice(from, end).includes("\n")) continue;
    if (near(from, end)) continue;
    const t = siAnzeige(sm[1], args);
    if (!t) continue;
    occ.push([from, end]);
    put(from, end, new SiWidget(t, text.slice(from, end)));
  }

  /* Zeilenweise: Überschriften, Listen, Umgebungen */
  const heads = collectHeadings(doc);
  const headByLine = new Map(heads.map((h) => [h.line, h]));
  const listStack = [];
  const itemRef = new Map(); // \label in einem Aufzählungspunkt → Nummer für \ref
  const alignStack = [];
  const envGuards = [];
  const kastenStack = [];
  const curAlign = () => { for (let i = alignStack.length - 1; i >= 0; i--) if (alignStack[i].align) return alignStack[i].align; return null; };
  for (let n = 1; n <= doc.lines; n++) {
    const l = doc.line(n);
    if (inOcc(l.from) && inOcc(Math.max(l.from, l.to - 1))) {
      // z.B. Strukturformel allein auf der Zeile: Ausrichtung trotzdem anwenden
      const al0 = curAlign();
      if (al0 && l.text.trim() && !/^\s*\\(begin|end)\{/.test(l.text)) decos.push(Decoration.line({ class: "cm-al-" + al0 }).range(l.from));
      continue;
    }
    const t = l.text;
    const onLine = near(l.from, l.to);
    {
      const kb = /^\s*\\(begin|end)\{([a-zA-Z]+)\}/.exec(t), art = kb && KASTEN_ENV[kb[2]];
      if (art && kb[1] === "begin") kastenStack.push(art);
      if (kastenStack.length) decos.push(Decoration.line({ class: "cm-kasten cm-kasten-" + kastenStack[kastenStack.length - 1] + (art && kb[1] === "begin" ? " cm-kasten-auf" : art ? " cm-kasten-zu" : "") }).range(l.from));
      if (art && kb[1] === "end") kastenStack.pop();
    }

    // \\ (bzw. \\[2cm]) am Zeilenende: im Editor ist die Zeile ohnehin zu Ende → unsichtbar, Abstand darunter wie im PDF
    const br = !onLine && !/% TexRay: Zeilenumbruch$/.test(t) && /^(.*?[^\\\s])?\s*(\\\\)(\[([^\]]*)\])?\s*$/.exec(t);
    if (br && br[1] !== undefined && !inOcc(l.from + br[1].length)) {
      const at = l.from + t.lastIndexOf("\\\\", br[3] ? t.length - br[3].length : t.length);
      if (at > l.from && !inOcc(at) && hide(at, l.to)) {
        guard(l.from, l.to, [at, l.to]);
        const hc = br[4] && hspaceCss(br[4]);
        if (hc && hc.n > 0) decos.push(Decoration.line({ attributes: { style: `padding-bottom:${hc.css}` } }).range(l.from));
      }
    }

    const h = headByLine.get(n);
    if (h) {
      const hal = curAlign();
      decos.push(Decoration.line({ class: "cm-h cm-h" + h.lvl + (hal ? " cm-al-" + hal : "") }).range(l.from));
      if (onLine) { faded(l.from, h.open + 1); faded(h.close, l.to); }
      else {
        if (h.num) put(l.from, h.open + 1, new Chip(h.num, "cm-hnum", h.open + 1));
        else hide(l.from, h.open + 1);
        hide(h.close, l.to);
        guard(l.from, l.to, [l.from, h.open + 1], [h.close, l.to]);
      }
      continue;
    }

    if (/^\s*\\maketitle\s*$/.test(t)) {
      if (!onLine) put(l.from, l.to, new TitleWidget(meta.title, meta.author, meta.date, l.to), true);
      continue;
    }
    if (/^\s*\\tableofcontents\s*$/.test(t)) {
      // wie im PDF: Überschriften mit * und (bei Kapiteln) \subsubsection stehen nicht im Verzeichnis
      if (!onLine) put(l.from, l.to, new TocWidget(heads.filter((h) => h.num && h.lvl <= 3), l.to), true);
      continue;
    }
    if (/^\s*\\printbibliography\s*(\[[^\]]*\])?\s*$/.test(t)) {
      if (!onLine) {
        const seen = new Set(), items = [];
        for (const cm of text.matchAll(CITE_RE)) for (const k of cm[1].split(",").map((s) => s.trim()).filter(Boolean)) {
          if (seen.has(k)) continue; seen.add(k);
          const c = bibKeys.get(k); items.push({ key: k, ok: !!c, title: c ? c.title : "" });
        }
        put(l.from, l.to, new BibWidget(items, bibKeys.size > 0, l.to), true);
      }
      continue;
    }

    /* Seitenumbruch auf eigener Zeile: gestrichelte Linie mit «Seitenumbruch» wie in Word (sofort, nicht erst nach dem PDF) */
    if (/^\s*\\(newpage|clearpage|cleardoublepage|pagebreak)\s*$/.test(t)) {
      if (onLine) { faded(l.from, l.to); continue; }
      decos.push(Decoration.line({ class: "cm-npline", attributes: { "data-label": tr("Seitenumbruch"), title: tr("Seitenumbruch – Doppelklick zeigt den Code") } }).range(l.from));
      if (!hide(l.from, l.to)) continue;
      guard(l.from, l.to, [l.from, l.to]);
      continue;
    }

    /* Einzelne Deklarationen (\small, \raggedright …), \vfill und \vspace{…} auf eigener Zeile */
    const decl = /^\s*\\(small|footnotesize|scriptsize|tiny|normalsize|large|Large|LARGE|huge|Huge|raggedright|raggedleft|noindent|vfill|par|bigskip|medskip|smallskip)\s*$/.exec(t);
    const vsp = /^\s*\\vspace\*?\{([^}]*)\}\s*$/.exec(t);
    if (decl || vsp) {
      if (decl && alignStack.length && /^ragged/.test(decl[1])) alignStack[alignStack.length - 1].align = decl[1] === "raggedright" ? "left" : "right";
      if (onLine) { faded(l.from, l.to); continue; }
      let h = decl ? ({ bigskip: "1em", medskip: "0.5em", smallskip: "0.25em", vfill: "1.5em" })[decl[1]] || null : null;
      if (vsp) { const hc = hspaceCss(vsp[1]); const bs = /^\s*([\d.]+)?\s*\\baselineskip\s*$/.exec(vsp[1]); h = hc && hc.n > 0 ? hc.css : bs ? `${(+(bs[1] || 1)) * 1.2}em` : "1.5em"; }
      decos.push(Decoration.line({ class: "cm-vspace", attributes: h ? { style: `height:${h}` } : {} }).range(l.from));
      if (!hide(l.from, l.to)) continue;
      guard(l.from, l.to, [l.from, l.to]);
      continue;
    }

    if (/^\s*\\centering\s*$/.test(t)) {
      if (alignStack.length) alignStack[alignStack.length - 1].align = "center";
      decos.push(Decoration.line({ class: "cm-envend" }).range(l.from));
      if (!onLine) { hide(l.from, l.to); guard(l.from, l.to, [Math.max(0, l.from - 1), l.to]); } else faded(l.from, l.to);
      continue;
    }

    const ovm = OV_LINE.exec(t);
    if (ovm) {
      occ.push([l.from, l.to]);
      if (onLine && imgSel !== l.from) { faded(l.from, l.to); continue; }
      put(l.from, l.to, new ImageWidget(ovm[7].trim(), ovm[6], l.to, "ov", l.from, { mode: ovm[2], al: ovm[3], x: +ovm[4], y: +ovm[5] }), true);
      continue;
    }
    // Beschriftung eines Bildes mit Textumbruch: schwebt unter dem Bild statt im Text zu stehen
    const wtop = alignStack.length ? alignStack[alignStack.length - 1] : null;
    if (wtop && wtop.env === "wrapfigure" && wtop.wpct && /^\s*\\(caption|label)\b/.test(t))
      decos.push(Decoration.line({ class: "cm-wrapcap cm-wrapcap-" + (wtop.align === "wrap-l" ? "l" : "r"), attributes: { style: `width:${wtop.wpct}%` } }).range(l.from));
    const ig = /^(\s*)\\includegraphics(\[([^\]]*)\])?\{([^}]*)\}\s*$/.exec(t);
    if (ig) {
      if (wtop && wtop.env === "wrapfigure") wtop.wpct = widthPercent(ig[3] || "");
      occ.push([l.from, l.to]);
      if (onLine && imgSel !== l.from) { faded(l.from, l.to); continue; }
      put(l.from, l.to, new ImageWidget(ig[4].trim(), ig[3] || "", l.to, curAlign(), l.from), true);
      continue;
    }

    const be = /^(\s*)\\(begin|end)\{([a-zA-Z*]+)\}(.*)$/.exec(t);
    if (be && !inOcc(l.from + be[1].length)) {
      const env = be[3], isBegin = be[2] === "begin";
      if (/^(center|flushleft|flushright|figure\*?|table\*?|minipage|titlepage|wrapfigure)$/.test(env)) {
        if (isBegin) alignStack.push({ env, align: env === "center" ? "center" : env === "flushright" ? "right" : env === "flushleft" ? "left" : env === "wrapfigure" ? (/^\s*(\[\d+\])?\{[lLiI]\}/.test(be[4]) ? "wrap-l" : "wrap-r") : null });
        else alignStack.pop();
      }
      const isList = env === "itemize" || env === "enumerate" || env === "description";
      if (isList) {
        if (isBegin) listStack.push({ env, n: 0, ...(env === "enumerate" ? listOpts(be[4]) : {}) }); else listStack.pop();
      }
      const depth = listStack.length;
      if (isBegin) {
        decos.push(Decoration.line({ class: "cm-envline" + (isList ? " cm-listbegin cm-li-d" + depth : "") }).range(l.from));
        const plainBegin = /^\s*(\[[^\]]*\])?\s*$/.test(be[4]) || (env === "wrapfigure" && /^\s*(\[\d+\])?\{[lrLRioIO]\}(\[[^\]]*\])?\{[^{}]*\}\s*$/.test(be[4]));
        envGuards.push({ env, from: l.from, part: !onLine && plainBegin ? [l.from, Math.min(l.to + 1, doc.length)] : null });
        if (!onLine && plainBegin && env === "wrapfigure") { decos.push(Decoration.line({ class: "cm-envend cm-wrapbegin" }).range(l.from)); hide(l.from, l.to); }
        else if (!onLine && plainBegin) put(l.from, l.to, new Chip(ENV_LABEL[env.replace("*", "")] ? tr(ENV_LABEL[env.replace("*", "")]) : env, "cm-envlabel", l.to));
        else if (onLine) faded(l.from, l.to);
      } else {
        decos.push(Decoration.line({ class: "cm-envend" }).range(l.from));
        if (!onLine && !be[4].trim()) hide(l.from, l.to);
        else if (onLine) faded(l.from, l.to);
        const bg = envGuards.length && envGuards[envGuards.length - 1].env === env ? envGuards.pop() : null;
        if (bg) guard(bg.from, l.to, bg.part, !onLine && !be[4].trim() ? [Math.max(0, l.from - 1), l.to] : null);
      }
      continue;
    }

    if (listStack.length) {
      const top = listStack[listStack.length - 1];
      const depth = listStack.length;
      const it = /^(\s*)\\item(\[[^\]]*\])?\s?/.exec(t);
      if (it) {
        top.n++;
        decos.push(Decoration.line({ class: "cm-li cm-li-d" + depth }).range(l.from));
        const end = l.from + it[0].length;
        if (near(l.from + it[1].length, end)) faded(l.from + it[1].length, end);
        // Zeichen wie im PDF: • – ∗ ·
        let label = it[2] ? it[2].slice(1, -1) : ["•", "–", "∗", "·"][Math.min(3, listStack.filter((s) => s.env === "itemize").length - 1)] || "•";
        if (top.env === "enumerate") {
          const enums = listStack.filter((s) => s.env === "enumerate");
          const lab = enumLabel(top, enums.length);
          if (!it[2]) label = lab.label;
          // Verweis (\ref) auf diesen Punkt: verschachtelt wie im PDF «2a»
          const parent = enums.length > 1 ? enums[enums.length - 2].ref || "" : "";
          top.ref = lab.own ? lab.ref : parent + lab.ref;
          const lm = /\\label\{([^}]*)\}/.exec(t);
          if (lm) itemRef.set(lm[1], top.ref);
        }
        if (near(l.from + it[1].length, end)) faded(l.from + it[1].length, end);
        else put(l.from, end, new Chip(label, it[2] ? "cm-bullet cm-desclabel" : "cm-bullet", end));
      } else if (t.trim()) {
        decos.push(Decoration.line({ class: "cm-li-cont cm-li-d" + depth }).range(l.from));
        const ws = /^\s*/.exec(t)[0].length;
        if (ws && !onLine) hide(l.from, l.from + ws);
      }
    }
    const al = curAlign();
    // Absatzanfang wie im PDF eingerückt (nicht nach Überschriften, nicht in Listen oder Ausrichtungen)
    if (!enterBreakOn() && !al && !listStack.length && n > 2 && isTextLine(t) && !doc.line(n - 1).text.trim()) {
      let k = n - 1;
      while (k > 1 && !doc.line(k).text.trim()) k--;
      const pt = doc.line(k).text;
      if (pt.trim() && isTextLine(pt) && !headByLine.has(k) && !inOcc(doc.line(k).from)) decos.push(Decoration.line({ class: "cm-pi" }).range(l.from));
    }
    if (al) { // auch leere Zeilen: der Cursor steht dann schon in der Mitte
      decos.push(Decoration.line({ class: "cm-al-" + al }).range(l.from));
      const ws = /^\s*/.exec(t)[0].length;
      if (ws && !onLine && !listStack.length) hide(l.from, l.from + ws);
    }
  }

  /* Chemische Formeln \ce{…} (mhchem) wie im PDF */
  for (const cm of text.matchAll(/\\(ce|pu)\{/g)) {
    const from = cm.index, open = from + cm[0].length - 1, close = matchBrace(text, open);
    if (close < 0 || inOcc(from) || near(from, close + 1)) continue;
    put(from, close + 1, new MathWidget(text.slice(from, close + 1), false, close + 1));
  }

  /* \captionof{figure}{…} (Bilder in Listen): wie eine Beschriftung zeigen */
  for (const cm of text.matchAll(/\\captionof\{(figure|table)\}\{/g)) {
    const from = cm.index, open = from + cm[0].length - 1, close = matchBrace(text, open);
    if (close < 0 || inOcc(from) || near(from, close + 1)) continue;
    put(from, open + 1, new Chip(tr("Beschriftung"), "cm-caplabel", open + 1));
    hide(close, close + 1);
    guard(from, close + 1, [from, open + 1], [close, close + 1]);
    mark(open + 1, close, "cm-caption");
  }

  /* Inline-Befehle */
  const re = /\\(textbf|textit|emph|underline|texttt|sout|textsuperscript|textsubscript|textsc|textsf|fbox|cite|ref|eqref|autoref|pageref|label|includegraphics|url|footnote|caption)(\[[^\]]*\])?\{/g;
  let m, fn = 0;
  const labels = new Set();
  for (const lm of text.matchAll(/\\label\{([^}]*)\}/g)) labels.add(lm[1]);
  // Labels direkt nach Überschriften: Verweise zeigen den Titel der Überschrift
  const headOf = new Map();
  for (const hm of text.matchAll(HEAD_LABEL_RE)) headOf.set(hm[3], hm[2]);
  // Nummern wie im PDF: Abschnitte (1, 2.1 …), Abbildungen und Tabellen (gezählt nach Beschriftung)
  const numOf = new Map(itemRef);
  for (const h of heads) { const m = /^[ \t]*\n?[ \t]*\\label\{([^}]*)\}/.exec(text.slice(h.close + 1, h.close + 300)); if (m && h.num) numOf.set(m[1], h.num); }
  const capNum = new Map(); // Position der Beschriftung → "Abbildung 1:" usw.
  { let nf = 0, nt = 0;
    for (const fm0 of text.matchAll(/\\begin\{(figure|table|wrapfigure|wraptable)\*?\}/g)) {
      const end = text.indexOf("\\end{" + fm0[1], fm0.index); if (end < 0) continue;
      const fm = { index: fm0.index, 1: /figure/.test(fm0[1]) ? "figure" : "table" }; // umflossene Bilder zählen mit
      let body = text.slice(fm.index, end);
      // Teilbilder/-tabellen (subfigure, subtable): eigene Beschriftung «(a)», Verweis «3a»
      const subs = [];
      for (const sm of body.matchAll(/\\begin\{sub(figure|table)\}/g)) {
        const se = body.indexOf("\\end{sub" + sm[1] + "}", sm.index); if (se < 0) continue;
        subs.push([sm.index, se]);
      }
      const blank = (s) => s.replace(/[^\n]/g, " ");
      for (const [a, b] of subs) body = body.slice(0, a) + blank(body.slice(a, b)) + body.slice(b);
      const cp = body.search(/\\caption(\[[^\]]*\])?\{/);
      const n = fm[1] === "figure" ? ++nf : ++nt;
      if (cp < 0 && !subs.length) { fm[1] === "figure" ? nf-- : nt--; continue; }
      if (cp >= 0) capNum.set(fm.index + cp, (fm[1] === "figure" ? (docLang() === "en" ? "Figure" : "Abbildung") : (docLang() === "en" ? "Table" : "Tabelle")) + " " + n + ":");
      const lm = /\\label\{([^}]*)\}/.exec(body); if (lm) numOf.set(lm[1], String(n));
      subs.forEach(([a, b], k) => {
        const sb = text.slice(fm.index + a, fm.index + b);
        const sc = sb.search(/\\caption(\[[^\]]*\])?\{/);
        if (sc >= 0) capNum.set(fm.index + a + sc, "(" + ALPH(k + 1) + ")");
        const sl = /\\label\{([^}]*)\}/.exec(sb); if (sl) numOf.set(sl[1], n + ALPH(k + 1));
      });
    } }
  const breaksNow = (state.field(pageBreaks, false) || { list: [] }).list;
  const pageAt = (pos) => (breaksNow.length || pageCount === 1 ? 1 + breaksNow.filter((b) => b.pos <= pos).length : null);
  for (const k of projectKeys) if (k.kind === "label") { labels.add(k.key); if (k.title && /section|chapter/.test(k.what) && !headOf.has(k.key)) headOf.set(k.key, k.title); }
  const cites = bibKeys;
  while ((m = re.exec(text))) {
    const from = m.index;
    if (inOcc(from)) continue;
    const open = from + m[0].length - 1;
    const close = matchBrace(text, open);
    if (close < 0) continue;
    const cmd = m[1];
    const arg = text.slice(open + 1, close);
    const end = close + 1;
    if (cmd === "footnote") fn++;
    if (near(from, end)) {
      faded(from, open + 1); faded(close, end);
      if (FORMAT_CLS[cmd]) mark(open + 1, close, FORMAT_CLS[cmd]);
      continue;
    }
    if (FORMAT_CLS[cmd]) {
      hide(from, open + 1); hide(close, end);
      mark(open + 1, close, FORMAT_CLS[cmd]);
      guard(from, end, [from, open + 1], [close, end]); guards[guards.length - 1].inline = true;
      snaps.set(end, close); if (close > open + 1) snaps.set(open + 1, from);
    } else if (cmd === "caption") {
      const cn = capNum.get(from);
      put(from, open + 1, new Chip(cn || tr("Beschriftung"), cn ? "cm-caplabel cm-capnum" : "cm-caplabel", open + 1));
      hide(close, end);
      guard(from, end, [from, open + 1], [close, end]);
      mark(open + 1, close, "cm-caption");
    } else if (cmd === "cite") {
      const ks = arg.split(",").map((s) => s.trim()).filter(Boolean);
      const bad = cites.size > 0 && ks.some((k) => !cites.has(k));
      const tip = ks.map((k) => (cites.get(k) && cites.get(k).title ? k + ": " + cites.get(k).title : k)).join("\n");
      put(from, end, new Chip("[" + arg + "]", "cm-cite" + (bad ? " cm-bad" : ""), end, bad ? tr("Unbekannte Literaturangabe: {0}", arg) : tr("Zitat: {0}", tip), { cite: ks }));
    } else if (cmd === "ref" || cmd === "eqref" || cmd === "autoref") {
      const ok = labels.has(arg);
      const head = headOf.get(arg);
      const num = numOf.get(arg);
      put(from, end, new Chip(num ? "↗ " + num : "↗ " + (head ? plainTitle(head) : arg.replace(/^(sec|eq|fig|tab|chap):/, "")), "cm-ref" + (ok ? "" : " cm-bad"), end, ok ? tr("Verweis auf {0} – klicken zum Hinspringen", head ? plainTitle(head) : arg) : tr("Unbekanntes Label: {0}", arg), { ref: arg }));
    } else if (cmd === "pageref") {
      const ok = labels.has(arg) || arg === "LastPage";
      const head = headOf.get(arg);
      const lp = arg === "LastPage" ? (pageCount || null) : (() => { const i = text.indexOf("\\label{" + arg + "}"); return i < 0 ? null : pageAt(i); })();
      put(from, end, new Chip(lp ? String(lp) : arg === "LastPage" ? tr("Seitenzahl") : tr("Seite von {0}", head ? plainTitle(head) : arg.replace(/^(sec|eq|fig|tab|chap):/, "")), "cm-ref" + (ok ? "" : " cm-bad"), end, tr("Seitenzahl, wird im PDF eingesetzt"), ok && arg !== "LastPage" ? { ref: arg } : undefined));
    } else if (cmd === "label") {
      const lineStart = text.lastIndexOf("\n", from - 1) + 1;
      if (/\\(?:chapter|(?:sub)*section)\*?\{.*\}\s*$/.test(text.slice(lineStart, from)))
        put(from, end, new Chip("#", "cm-label cm-hlabel", end, tr("Label „{0}“ – damit kannst du auf diese Überschrift verweisen", arg)));
      else put(from, end, new Chip("# " + arg, "cm-label", end, tr("Label: {0}", arg)));
    } else if (cmd === "includegraphics") {
      put(from, end, new Chip(tr("Bild: {0}", arg), "cm-img", end));
    } else if (cmd === "url") {
      put(from, end, new Chip(arg, "cm-url", end));
    } else if (cmd === "footnote") {
      put(from, end, new Chip(String(fn), "cm-fn", end, tr("Fussnote: {0}", arg)));
    }
  }

  /* Farben, Markieren, Links */
  for (const c of parseTwoArgCmds(text)) {
    if (inOcc(c.from)) continue;
    let attrs;
    if (c.cmd === "href") attrs = { class: "cm-link", title: c.a1 };
    else {
      const col = colorOf(c);
      attrs = c.cmd === "textcolor" ? { style: col ? `color:${col}` : "" } : { class: "cm-hl", style: col ? `background:${col}` : "" };
    }
    if (near(c.from, c.end)) { faded(c.from, c.contentFrom); faded(c.contentTo, c.end); }
    else if (!(hide(c.from, c.contentFrom) && hide(c.contentTo, c.end))) continue;
    else { guard(c.from, c.end, [c.from, c.contentFrom], [c.contentTo, c.end]); guards[guards.length - 1].inline = true; snaps.set(c.end, c.contentTo); if (c.contentTo > c.contentFrom) snaps.set(c.contentFrom, c.from); }
    if (c.contentTo > c.contentFrom) decos.push(Decoration.mark({ attributes: attrs }).range(c.contentFrom, c.contentTo));
  }

  /* Schriftgrösse {\large ...} */
  for (const g of parseSizeGroups(text)) {
    if (inOcc(g.from)) continue;
    if (near(g.from, g.end)) { faded(g.from, g.contentFrom); faded(g.contentTo, g.end); }
    else if (!(hide(g.from, g.contentFrom) && hide(g.contentTo, g.end))) continue;
    else { guard(g.from, g.end, [g.from, g.contentFrom], [g.contentTo, g.end]); guards[guards.length - 1].inline = true; snaps.set(g.end, g.contentTo); if (g.contentTo > g.contentFrom) snaps.set(g.contentFrom, g.from); }
    if (g.contentTo > g.contentFrom) decos.push(Decoration.mark({ attributes: { style: `font-size:${sizeEm(g.size, docFs())}em` } }).range(g.contentFrom, g.contentTo));
  }

  /* Übrige Befehle leicht abschwächen (nur Farbe) */
  const gen = /\\[a-zA-Z]+\*?|\\\\/g;
  while ((m = gen.exec(text))) {
    if (inOcc(m.index)) continue;
    if (repSet.has(m.index)) continue;
    mark(m.index, m.index + m[0].length, "cm-cmd");
  }

  /* Kleine Satzzeichen: ~ (geschütztes Leerzeichen), \, (schmales Leerzeichen), \% \& \$ \# \_ */
  const ESC = { "~": "\u00a0", "\\,": "\u202f", "\\ ": " ", "\\%": "%", "\\&": "&", "\\$": "$", "\\#": "#", "\\_": "_", "\\{": "{", "\\}": "}", "\\@": "" };
  for (const em of text.matchAll(/\\[,%&$#_{}@ ]|(?<!\\)~/g)) {
    const a = em.index, b = a + em[0].length;
    if (inOcc(a) || near(a, b)) continue;
    const lineStart = text.lastIndexOf("\n", a - 1) + 1;
    if (/(^|[^\\])%/.test(text.slice(lineStart, a))) continue; // Kommentar
    put(a, b, new GlyphWidget(ESC[em[0]] ?? em[0]));
  }

  /* Striche wie im PDF: LaTeX zieht «---» zum langen Strich (—) und «--» zum Halbgeviertstrich (–) zusammen,
     von links nach rechts («----» = — und -, «-----» = — und –). Steht der Cursor daneben, sieht man die Bindestriche. */
  for (const dm of text.matchAll(/-{2,}/g)) {
    const a = dm.index, b = a + dm[0].length;
    if (inOcc(a) || near(a, b)) continue;
    const lineStart = text.lastIndexOf("\n", a - 1) + 1, before = text.slice(lineStart, a);
    if (/(^|[^\\])%/.test(before)) continue;                          // Kommentar
    if (((before.match(/(^|[^\\])\$/g) || []).length) % 2) continue;   // in $…$
    if (/\\(url|href|path|verb|texttt|lstinline|mintinline)\*?\{[^}]*$/.test(before) || /\\verb\*?(.)[^]*$/.test(before)) continue;
    for (let i = a; i < b; ) {
      const n = Math.min(3, b - i);
      if (n >= 2) put(i, i + n, new GlyphWidget(n === 3 ? "—" : "–"));
      i += n;
    }
  }

  /* \indent (Einzug) und \noindent – auch mit leerem {} dahinter */
  // das Leerzeichen dahinter gehört zum Befehl – auch am Zeilenende (sonst steht der Cursor nach Tab eine Stelle zu weit rechts)
  for (const im of text.matchAll(/\\(no)?indent(?![a-zA-Z])(?:\{\}|[ \t])?/g)) {
    const a = im.index, b = a + im[0].length;
    if (inOcc(a) || near(a, b)) continue;
    const lineStart = text.lastIndexOf("\n", a - 1) + 1;
    if (/(^|[^\\])%/.test(text.slice(lineStart, a))) continue;
    if (im[1]) hide(a, b); else put(a, b, new IndentWidget());
  }
  /* \TRtab (Tabulator) – das Leerzeichen dahinter gehört dazu */
  for (const tm of text.matchAll(/\\TRtab(?![a-zA-Z])(?:\{\}|[ \t])?/g)) {
    const a = tm.index, b = a + tm[0].length;
    if (inOcc(a) || near(a, b)) continue;
    const lineStart = text.lastIndexOf("\n", a - 1) + 1;
    if (/(^|[^\\])%/.test(text.slice(lineStart, a))) continue;
    // in {…} oder mit «Enter = Leerzeichen» zählt er im PDF nicht ab dem Zeilenanfang: fester Abstand
    const lineEnd = text.indexOf("\n", b);
    put(a, b, new TabWidget(tabFest(text.slice(lineStart, a), text.slice(a + 6, lineEnd < 0 ? text.length : lineEnd))));
  }

  /* \hspace{2cm} und \hspace*{2cm}: sichtbarer Abstand */
  for (const hm of text.matchAll(/\\hspace\*?\{((?:[^{}\n]|\{[^{}\n]*\})*)\}|\\hfill(?![a-zA-Z])(?:\{\})?/g)) {
    const a = hm.index, b = a + hm[0].length;
    if (inOcc(a) || near(a, b)) continue;
    const lineStart = text.lastIndexOf("\n", a - 1) + 1;
    if (/(^|[^\\])%/.test(text.slice(lineStart, a))) continue;
    const w = hm[1] === undefined ? 1 : fillWeight(hm[1]);
    put(a, b, w ? new FillWidget(w, hm[0]) : new HSpaceWidget(hm[1]));
  }

  lastBlocks = blocks;
  const atomic = Decoration.set(replaced.map(([a, b]) => Decoration.replace({}).range(a, b)), true);
  hidden.sort((p, q) => p[0] - q[0]);
  return { deco: Decoration.set(decos, true), atomic, guards, snaps, hidden };
}

/* Schutz im Schreibmodus: versteckte Formatierung nur als Ganzes löschbar */
const guardFilter = EditorState.changeFilter.of((tr) => {
  if (!(tr.isUserEvent("input") || tr.isUserEvent("delete") || tr.isUserEvent("move"))) return true;
  const f = tr.startState.field(writeDecorations, false);
  if (!f || !f.guards.length) return true;
  const out = [];
  tr.changes.iterChangedRanges((a, b) => {
    for (const g of f.guards) {
      if (a <= g.from && b >= g.to) continue; // ganzer Baustein markiert → darf weg
      for (const [x, y] of g.parts) if (a < y && b > x) out.push([x, y]);
    }
  });
  if (!out.length) return true;
  out.sort((p, q) => p[0] - q[0]);
  const flat = [];
  for (const [x, y] of out) { if (flat.length && x <= flat[flat.length - 1]) flat[flat.length - 1] = Math.max(flat[flat.length - 1], y); else flat.push(x, y); }
  return flat;
});
/* Entf/Rücktaste an einer versteckten Klammer: das nächste sichtbare Zeichen löschen statt nichts zu tun */
const deleteSkip = EditorState.transactionFilter.of((tr) => {
  if (tr.docChanged || !tr.isUserEvent("delete")) return tr;
  const st = tr.startState, sel = st.selection.main;
  const f = st.field(writeDecorations, false);
  if (!f || !sel.empty || st.selection.ranges.length > 1) return tr;
  const fwd = tr.isUserEvent("delete.forward");
  const parts = f.guards.filter((g) => g.inline).flatMap((g) => g.parts);
  let pos = sel.head, moved = true, steps = 0;
  while (moved && steps++ < 20) {
    moved = false;
    for (const [x, y] of parts) if (fwd ? x === pos : y === pos) { pos = fwd ? y : x; moved = true; }
  }
  if (pos === sel.head) return tr;
  const a = fwd ? pos : pos - 1, b = fwd ? pos + 1 : pos;
  if (a < 0 || b > st.doc.length) return tr;
  if (f.guards.some((g) => g.parts.some(([x, y]) => a < y && b > x))) return tr;
  if (/[\uDC00-\uDFFF]/.test(st.doc.sliceString(a, b))) return tr; // Ersatzzeichen-Paare nicht zerreissen
  return { changes: { from: a, to: b }, selection: { anchor: fwd ? sel.head : a }, userEvent: tr.annotation(Transaction.userEvent), scrollIntoView: true };
});
/* Pfeiltasten: unsichtbare Klammern zählen nicht als Schritt (sonst steht man nach „Hallo“ + → plötzlich hinter dem } und schreibt nicht mehr fett) */
function onlyHidden(hidden, lo, hi) {
  let cur = lo;
  for (const [x, y] of hidden) { if (x > cur) break; if (y > cur) cur = y; }
  return cur >= hi;
}
const arrowSkip = EditorState.transactionFilter.of((tr) => {
  if (tr.docChanged || !tr.selection || !tr.isUserEvent("select") || tr.isUserEvent("select.pointer")) return tr;
  const f = tr.startState.field(writeDecorations, false);
  if (!f) return tr;
  const a = tr.startState.selection.main, b = tr.newSelection.main;
  if (!a.empty || !b.empty || tr.newSelection.ranges.length > 1 || tr.startState.selection.ranges.length > 1) return tr;
  const doc = tr.newDoc;
  let pos = b.head;
  const lo = Math.min(a.head, pos), hi = Math.max(a.head, pos);
  if (hi > lo && doc.lineAt(lo).number === doc.lineAt(hi).number && onlyHidden(f.hidden, lo, hi)) {
    // sichtbar hat sich nichts bewegt: noch ein (sichtbares) Zeichen weiter
    const dir = pos > a.head ? 1 : -1;
    let moved = true;
    while (moved) { moved = false; for (const [x, y] of f.hidden) if (dir > 0 ? x === pos : y === pos) { pos = dir > 0 ? y : x; moved = true; } }
    const L = doc.lineAt(pos);
    if (dir > 0 ? pos >= L.to : pos <= L.from) pos = dir > 0 ? (L.to < doc.length ? L.to + 1 : a.head) : (L.from > 0 ? L.from - 1 : a.head); // Zeilenwechsel
    else pos += dir;
    f.atomic.between(pos, pos, (x, y) => { if (x < pos && y > pos) pos = dir > 0 ? y : x; });
  }
  const t = f.snaps.get(pos);
  if (t != null) pos = t;
  return pos === b.head ? tr : [tr, { selection: { anchor: pos }, scrollIntoView: true, sequential: true }];
});
/* Klick direkt hinter ein fettes Wort: Cursor bleibt in der Formatierung (wie in Word) */
const snapFilter = EditorState.transactionFilter.of((tr) => {
  if (tr.docChanged || !tr.selection || !tr.isUserEvent("select.pointer")) return tr;
  const sel = tr.newSelection.main;
  if (!sel.empty || tr.newSelection.ranges.length > 1) return tr;
  const f = tr.startState.field(writeDecorations, false);
  const t = f && f.snaps.get(sel.head);
  if (t == null) return tr;
  return [tr, { selection: { anchor: t }, sequential: true }];
});
/* Letztes Zeichen in fett usw. gelöscht: leere Formatierung gleich mit entfernen */
const FMT_EMPTY_RE = /\\(textbf|textit|emph|underline|texttt|sout|textsuperscript|textsubscript|textsc|textsf|fbox)\{\}/g;
const cleanEmptyFormat = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent("delete") || !tr.startState.field(writeDecorations, false)) return tr;
  const at = [];
  tr.changes.iterChangedRanges((a, b, c) => at.push(c));
  const changes = [];
  for (const p of at) {
    const L = tr.newDoc.lineAt(p);
    for (const m of L.text.matchAll(FMT_EMPTY_RE)) if (L.from + m.index + m[0].length - 1 === p) changes.push({ from: L.from + m.index, to: L.from + m.index + m[0].length });
  }
  return changes.length ? [tr, { changes, sequential: true }] : tr;
});

const writeDecorations = StateField.define({ // { deco, atomic, guards, snaps }
  create: (s) => buildDecorations(s),
  update(v, tr) {
    // Nicht bei jeder Bewegung der Auswahl neu aufbauen (das machte das Markieren langer Texte träge):
    // die Darstellung hängt nur vom Text und vom aufgedeckten Bereich ab
    if (tr.docChanged || tr.effects.some((e) => e.is(refresh) || e.is(setReveal)) || tr.startState.field(revealField, false) !== tr.state.field(revealField, false)) return buildDecorations(tr.state);
    return v;
  },
  provide: (f) => [EditorView.decorations.from(f, (v) => v.deco), EditorView.atomicRanges.of((view) => { const v = view.state.field(f, false); return v ? v.atomic : Decoration.none; })],
});

/* ------------------------------------------------------------------ */
/* Seitenumbrüche (aus der letzten Kompilierung, über SyncTeX)         */
/* ------------------------------------------------------------------ */
const setBreaks = StateEffect.define();
/* Seiten im Editor so hoch wie ein echtes Blatt: Platz bis zum Seitenende auffüllen, letzte Seite ganz zeigen */
const pageExtra = new Map();
let pageCount = 1, fitQueued = false;
let lastInputAt = 0, fitTimer = null, drawPdfTimer = null;
/* Wartet, bis seit dem letzten Tastendruck `ms` Millisekunden vergangen sind (für Arbeiten, die nicht ins Tippen fallen sollen) */
function idleFor(ms) { return new Promise((r) => { const tick = () => { const w = lastInputAt + ms - performance.now(); if (w <= 0) r(); else setTimeout(tick, w + 10); }; tick(); }); }
function queueFitPages() { if (!fitQueued) { fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitPages(); }); } }
function fitPages() {
  const paper = document.querySelector(".paper");
  if (!paper) return;
  paintHF(paper);
  const pbs = [...paper.querySelectorAll(".cm-pagebreak")].sort((a, b) => a.dataset.page - b.dataset.page);
  if (document.querySelector(".app").classList.contains("mode-code") || pageCount <= 1) {
    pbs.forEach((pb) => { pb.style.paddingTop = ""; delete pb.dataset.extra; });
    pageExtra.clear(); paper.style.minHeight = "";
    return;
  }
  const d = paperDims(), pageH = paper.clientWidth * d.h / d.w;
  const cs = getComputedStyle(paper);
  const padT = parseFloat(cs.getPropertyValue("--pad-t")) || 56, padB = parseFloat(cs.getPropertyValue("--pad-b")) || 56;
  const top0 = paper.getBoundingClientRect().top;
  let changed = false, pageTop = null, last = null;
  for (const pb of pbs) {
    const page = +pb.dataset.page;
    const cur = parseFloat(pb.dataset.extra || "0");
    const r0 = pb.getBoundingClientRect();
    if (page === 2) pageTop = 0;
    if (pageTop != null) {
      const natural = r0.top - top0;
      const extra = Math.max(0, Math.round(pageTop + pageH - padB - natural));
      if (Math.abs(extra - cur) > 1) { pb.dataset.extra = extra; pb.style.paddingTop = extra ? `calc(var(--pad-b, 56px) + ${extra}px)` : ""; pageExtra.set(page, extra); changed = true; }
    }
    const r = pb.getBoundingClientRect();
    pageTop = r.bottom - top0 - padT;
    last = page;
  }
  // letzte Seite in voller Höhe (nur wenn ihr Umbruch gerade sichtbar ist – sonst alten Wert behalten)
  if (last === pageCount && pageTop != null) paper.style.minHeight = Math.round(pageTop + pageH) + "px";
  if (changed) view.requestMeasure();
}
/* Linke obere Ecke der Seite, auf der die Stelle pos im Editor steht (Bildschirm-Pixel) – für Zeichnungen fest auf der Seite.
   Seite 1 beginnt oben am Blatt; jede weitere am Ende ihres Seitenumbruchs, abzüglich des oberen Rands (wie in fitPages). */
function pageOrigin(pos) {
  const paper = document.querySelector(".paper");
  if (!paper) return null;
  const pr = paper.getBoundingClientRect();
  const list = view.state.field(pageBreaks, false)?.list || [];
  const doc = view.state.doc;
  let br = null;
  for (const b of list) {
    if (b.pos < 0 || b.pos > doc.length) continue;
    if (doc.lineAt(b.pos).from <= pos && (!br || b.page > br.page)) br = b; // der Umbruch-Balken steht am Zeilenanfang
  }
  if (!br || document.querySelector(".app").classList.contains("mode-code")) return { left: pr.left, top: pr.top };
  const k = pr.width / (paper.offsetWidth || 1) || 1;
  const padT = (parseFloat(getComputedStyle(paper).getPropertyValue("--pad-t")) || 56) * k;
  const el = paper.querySelector(`.cm-pagebreak[data-page="${br.page}"]`);
  let bottom = null;
  if (el) bottom = el.getBoundingClientRect().bottom;
  else {
    // Balken gerade nicht gezeichnet (weit weg vom sichtbaren Bereich): Lage aus den Zeilenhöhen des Editors
    const blk = view.lineBlockAt(doc.lineAt(br.pos).from);
    const teile = Array.isArray(blk.type) ? blk.type : [blk];
    const w = teile.find((t) => t.widget instanceof PageBreakWidget);
    if (!w) return null;
    bottom = view.documentTop + w.bottom * (view.scaleY || 1);
  }
  return { left: pr.left, top: bottom - padT };
}
/* Kopf- und Fusszeilen im Editor andeuten (wie im PDF, nicht bearbeitbar – Doppelklick öffnet die Einstellungen) */
const hfLogo = { name: null, url: null };
function plainTex(s) { return String(s || "").replace(/\\\\(\[[^\]]*\])?/g, " ").replace(/\\and\b/g, ",").replace(/\\(today)\b/g, "").replace(/\\[a-zA-Z]+\*?\s*/g, "").replace(/[{}~]/g, (c) => (c === "~" ? " " : "")).replace(/\s+,/g, ",").replace(/\s+/g, " ").trim(); }
function hfDate() {
  const d = meta.date || "";
  if (/\\today/.test(d) || d === undefined) return new Date().toLocaleDateString(docLang() === "en" ? "en-GB" : "de-CH", { day: "numeric", month: "long", year: "numeric" });
  return plainTex(d);
}
let hfHeads = null;   // Überschriften mit Position, nur während eines Neuzeichnens
function hfChapter(page) {
  const hf = meta.page && meta.page.hf;
  if (!hf || !/\{kapitel\}/.test([...hf.kopf, ...hf.fuss, ...hf.ersteKopf, ...hf.ersteFuss].join(" "))) return "";
  if (!hfHeads) {
    const chapters = /^(report|book|scrreprt|scrbook)$/.test(meta.cls || "");
    let n = 0;
    hfHeads = [...view.state.doc.toString().matchAll(chapters ? /\\chapter(\*?)\{([^{}]*)\}/g : /\\section(\*?)\{([^{}]*)\}/g)].map((m) => {
      if (!m[1]) n++;
      return { pos: m.index, text: chapters || m[1] ? plainTex(m[2]) : n + "\u2003" + plainTex(m[2]) };
    });
  }
  // wie im PDF: erste Überschrift, die auf dieser Seite beginnt, sonst die von vorher weiterlaufende
  const list = view.state.field(pageBreaks, false)?.list || [];
  const cur = list.find((b) => b.page === page);
  const nxt = list.find((b) => b.page === page + 1);
  const start = page <= 1 ? 0 : cur ? cur.pos : 0;
  const end = nxt ? nxt.pos : Infinity;
  let last = "";
  for (const h of hfHeads) {
    if (h.pos >= end) break;
    if (h.pos >= start) return h.text;
    last = h.text;
  }
  return last;
}
function hfSlot(parent, cls, kopf, page) {
  let el = parent.querySelector(":scope > ." + cls);
  const r = slotHtml(meta.page && meta.page.hf, kopf, { page, pages: pageCount, title: plainTex(String(meta.title || "").split("\\\\")[0]), author: plainTex(meta.author), date: hfDate(), chapter: hfChapter(page), lang: docLang(), logoUrl: hfLogo.url });
  if (!r || r.leer) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("div"); el.className = "hf-slot " + cls + (kopf ? " hf-kopf" : " hf-fuss");
    el.title = kopf ? tr("Kopfzeile – nach unten ziehen schiebt den Text nach unten, Doppelklick: bearbeiten") : tr("Fusszeile – nach oben ziehen gibt unten mehr Rand, Doppelklick: bearbeiten");
    el.addEventListener("dblclick", () => kopfFuss.open());
    el.addEventListener("pointerdown", (e) => hfZiehen(e, kopf));
    parent.appendChild(el);
  }
  if (el.dataset.html !== r.html + r.css + r.linie) { el.innerHTML = r.html; el.style.cssText = r.css; el.dataset.html = r.html + r.css + r.linie; }
  el.classList.toggle("hf-linie", r.linie);
}
/* Kopfzeile nach unten (Fusszeile nach oben) ziehen: ändert den oberen (unteren) Seitenrand – Kopfzeile und Text rücken zusammen,
   wie im PDF (fancyhdr setzt die Kopfzeile immer knapp über den Text). Während des Ziehens nur die Anzeige, beim Loslassen speichern. */
function hfZiehen(e, kopf) {
  if (e.button !== 0) return;
  const paper = document.querySelector(".paper");
  if (!paper) return;
  e.preventDefault();
  const el = e.currentTarget;
  const k = paper.getBoundingClientRect().width / (paper.offsetWidth || 1) || 1;
  const pxPerCm = paper.clientWidth / paperDims().w;
  const m0 = { ...effectiveMargins() };
  const key = kopf ? "t" : "b", start = m0[key], y0 = e.clientY;
  let wert = start, gezogen = false;
  const tip = document.createElement("div");
  tip.className = "hf-tip";
  const zeigen = () => {
    paper.style.setProperty(kopf ? "--pad-t" : "--pad-b", Math.max(16, wert * pxPerCm) + "px");
    tip.textContent = tr(kopf ? "Rand oben: {0} cm" : "Rand unten: {0} cm", fmtCm(wert));
    const r = el.getBoundingClientRect();
    tip.style.left = r.left + r.width / 2 + "px"; tip.style.top = (kopf ? r.bottom + 6 : r.top - 30) + "px";
  };
  const move = (ev) => {
    const dy = (ev.clientY - y0) / k;
    if (!gezogen && Math.abs(dy) < 3) return;
    if (!gezogen) { gezogen = true; document.body.appendChild(tip); document.body.classList.add("hf-drag"); }
    // in Millimeterschritten, zwischen 1.5 cm (Kopfzeile bleibt auf dem Blatt) und 10 cm
    wert = Math.min(10, Math.max(1.5, Math.round((start + (kopf ? dy : -dy) / pxPerCm) * 10) / 10));
    zeigen(); view.requestMeasure(); queueFitPages();
  };
  const up = () => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    tip.remove(); document.body.classList.remove("hf-drag");
    if (!gezogen) return;
    if (Math.abs(wert - start) < 0.05) { applyMargins(); view.requestMeasure(); return; }
    setMargins({ ...m0, [key]: wert });
    status(tr(kopf ? "Rand oben: {0} cm" : "Rand unten: {0} cm", fmtCm(wert)), "ok");
  };
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
}
function paintHF(paper) {
  const hf = meta.page && meta.page.hf;
  const off = !hf || document.querySelector(".app").classList.contains("mode-code");
  if (off) { paper.querySelectorAll(".hf-slot").forEach((x) => x.remove()); return; }
  if (hf.logo && hfLogo.name !== hf.logo.name) {
    hfLogo.name = hf.logo.name; hfLogo.url = null;
    if (invoke) invoke("read_image", { path: imgBase(), name: hf.logo.name }).then((u) => { hfLogo.url = u; paper.querySelectorAll(".hf-slot").forEach((x) => delete x.dataset.html); queueFitPages(); }).catch(() => {});
  }
  hfHeads = null;
  hfSlot(paper, "hf-top", true, 1);
  hfSlot(paper, "hf-bottom", false, pageCount);
  for (const pb of paper.querySelectorAll(".cm-pagebreak")) {
    const p = +pb.dataset.page;
    hfSlot(pb, "hf-pfoot", false, p - 1);
    hfSlot(pb, "hf-phead", true, p);
  }
}
class PageBreakWidget extends WidgetType {
  constructor(page) { super(); this.lang = getLang() + docLang(); this.page = page; }
  eq(o) { return o.lang === this.lang && o.page === this.page; }
  toDOM() {
    const d = document.createElement("div");
    d.className = "cm-pagebreak";
    d.dataset.page = this.page;
    const ex = pageExtra.get(this.page);
    if (ex) { d.dataset.extra = ex; d.style.paddingTop = `calc(var(--pad-b, 56px) + ${ex}px)`; }
    const band = document.createElement("div");
    band.className = "pb-band";
    const lab = document.createElement("span");
    lab.className = "pb-label";
    lab.textContent = tr("Seite {0}", this.page);
    band.appendChild(lab);
    d.appendChild(band);
    return d;
  }
  ignoreEvent() { return true; }
}
function makeBreaks(list, state) {
  const decos = [];
  for (const b of list) {
    if (b.pos < 0 || b.pos > state.doc.length) continue;
    decos.push(Decoration.widget({ widget: new PageBreakWidget(b.page), block: true, side: -1 }).range(state.doc.lineAt(b.pos).from));
  }
  return { list, deco: Decoration.set(decos, true) };
}
const pageBreaks = StateField.define({
  create: () => ({ list: [], deco: Decoration.none }),
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setBreaks)) return makeBreaks(e.value, tr.state);
    if (tr.docChanged && v.list.length) return makeBreaks(v.list.map((b) => ({ ...b, pos: tr.changes.mapPos(b.pos, -1) })), tr.state);
    return v;
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});
/* Änderungen während einer laufenden Kompilierung mitschreiben, damit die Umbrüche passen */
const changeTrackers = new Set();

/* ------------------------------------------------------------------ */
/* Befehle (Toolbar + Tastenkürzel)                                   */
/* ------------------------------------------------------------------ */
/* Steht die Auswahl schon in \cmd{…}? Dann wie in Word ausschalten statt verschachteln */
function enclosingCmd(text, cmd, from, to) {
  const re = new RegExp("\\\\" + cmd + "\\{", "g");
  let m, best = null;
  while ((m = re.exec(text)) && m.index < from) {
    const open = m.index + m[0].length - 1, close = matchBrace(text, open);
    if (close >= 0 && from >= open + 1 && to <= close) best = { from: m.index, open, close };
  }
  return best;
}
function wrap(view, cmd) {
  const sel = view.state.selection.main;
  if (FORMAT_CLS[cmd]) {
    const enc = enclosingCmd(view.state.doc.toString(), cmd, sel.from, sel.to);
    if (enc) {
      const pre = `\\${cmd}{`;
      if (sel.empty && sel.head === enc.close) view.dispatch({ selection: { anchor: enc.close + 1 } });
      else if (sel.empty && sel.head === enc.open + 1) view.dispatch({ selection: { anchor: enc.from } });
      else if (sel.from === enc.open + 1 && sel.to === enc.close) // ganzer Inhalt: Formatierung entfernen
        view.dispatch({ changes: [{ from: enc.from, to: enc.open + 1 }, { from: enc.close, to: enc.close + 1 }], selection: { anchor: enc.from, head: enc.from + (sel.to - sel.from) } });
      else if (sel.empty) // mitten drin: hier aufteilen, Cursor dazwischen ohne Formatierung
        view.dispatch({ changes: { from: sel.head, insert: "}" + pre }, selection: { anchor: sel.head + 1 } });
      else if (sel.from === enc.open + 1) // Anfang markiert
        view.dispatch({ changes: [{ from: enc.from, to: enc.open + 1 }, { from: sel.to, insert: pre }], selection: { anchor: enc.from, head: enc.from + (sel.to - sel.from) } });
      else if (sel.to === enc.close) // Ende markiert
        view.dispatch({ changes: [{ from: sel.from, insert: "}" }, { from: enc.close, to: enc.close + 1 }], selection: { anchor: sel.from + 1, head: sel.to + 1 } });
      else // Teil in der Mitte: nur diesen Teil ausnehmen
        view.dispatch({ changes: [{ from: sel.from, insert: "}" }, { from: sel.to, insert: pre }], selection: { anchor: sel.from + 1, head: sel.to + 1 } });
      view.focus();
      return true;
    }
  }
  const t = view.state.sliceDoc(sel.from, sel.to);
  const pre = `\\${cmd}{`;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: pre + t + "}" },
    selection: t ? { anchor: sel.from + pre.length, head: sel.from + pre.length + t.length } : { anchor: sel.from + pre.length },
  });
  view.focus();
  return true;
}

/* Überschrift einer Zeile zerlegen: {\LARGE \section{…}} und \section{{\LARGE …}} werden gleich behandelt */
const SIZE_GROUP_RE = new RegExp("^" + SIZE_OPEN);
function unwrapSize(t) {
  const m = SIZE_GROUP_RE.exec(t);
  if (m && matchBrace(t, 0) === t.length - 1) return { size: m[1] || +m[2], inner: t.slice(m[0].length, -1) };
  return { size: null, inner: t };
}
function parseHeadingLine(text) {
  const lead = /^\s*/.exec(text)[0];
  let t = text.slice(lead.length).replace(/\s+$/, "");
  let size = null, kind = null, star = "", suffix = "";
  let u = unwrapSize(t);
  if (u.size) { size = u.size; t = u.inner.trim(); }
  const m = /^\\(chapter|section|subsection|subsubsection)(\*?)\{/.exec(t);
  if (m) {
    const c = matchBrace(t, m[0].length - 1);
    if (c > 0) {
      kind = m[1]; star = m[2]; suffix = t.slice(c + 1);
      t = t.slice(m[0].length, c);
      u = unwrapSize(t.trim());
      if (u.size) { size = u.size; t = u.inner; }
    }
  }
  return { lead, kind, star, size: size === "normalsize" ? null : size, title: t.trim(), suffix };
}
function buildHeadingLine(h) {
  const title = h.size ? sizeOpen(h.size) + h.title + "}" : h.title;
  return h.lead + (h.kind ? `\\${h.kind}${h.star}{${title}}${h.suffix}` : title);
}
function setHeading(view, kind) {
  const s = view.state;
  const line = s.doc.lineAt(s.selection.main.head);
  const h = parseHeadingLine(line.text);
  const wasHead = !!h.kind;
  h.kind = kind; if (!kind) { h.star = ""; h.suffix = wasHead ? "" : h.suffix; }
  const ins = buildHeadingLine(h);
  const close = kind ? ins.length - h.suffix.length - 1 - (h.size ? 1 : 0) : ins.length;
  view.dispatch({ changes: { from: line.from, to: line.to, insert: ins }, selection: { anchor: line.from + close } });
  view.focus();
  return true;
}

function insertInlineMath(view) {
  const sel = view.state.selection.main;
  const t = view.state.sliceDoc(sel.from, sel.to);
  const ins = "$" + (t || " ") + "$";
  view.dispatch({ changes: { from: sel.from, to: sel.to, insert: ins }, selection: { anchor: sel.from + 1, head: sel.from + 1 + (t || " ").length } });
  view.focus();
  return true;
}

function insertBlock(view, before, middle, after, opts = {}) {
  const s = view.state;
  const line = s.doc.lineAt(s.selection.main.head);
  const filled = !!line.text.trim();
  const lead = filled ? "\n" : "";
  const from = filled ? line.to : line.from;
  const ins = lead + before + middle + after;
  const mid = from + lead.length + before.length;
  const selection = opts.cursorEnd ? { anchor: from + ins.length } : { anchor: mid, head: mid + middle.length };
  view.dispatch({ changes: { from, to: line.to, insert: ins }, selection, scrollIntoView: true });
  view.focus();
  return true;
}

/* Befehl um die Auswahl finden (innerster Treffer) */
function enclosing(list, sel) {
  let best = null;
  for (const c of list) if (c.from <= sel.from && sel.to <= c.end && (!best || c.from >= best.from)) best = c;
  return best;
}

function colorPrefix(kind, arg) {
  const html = arg.startsWith("HTML:") ? arg.slice(5) : null;
  if (kind === "hl") return html ? `\\hlc{${html}}{` : `\\colorbox{${arg}}{`;
  return html ? `\\textcolor[HTML]{${html}}{` : `\\textcolor{${arg}}{`;
}

/* Farbe wie in Word: ein- und ausschalten beim Schreiben, Teile umfärben, Schwarz = Farbe entfernen (kein Code-Müll) */
function bracesBalanced(t) {
  let d = 0;
  for (const ch of t.replace(/\\./g, "")) { if (ch === "{") d++; else if (ch === "}" && --d < 0) return false; }
  return d === 0;
}
function isDefaultColor(kind, arg) {
  if (!arg) return true;
  return kind !== "hl" && /^(HTML:000000|black|HTML:000)$/i.test(arg);
}
function applyColor(view, kind, arg) {
  const st = view.state, sel = st.selection.main, text = st.doc.toString();
  const cmds = kind === "hl" ? ["hlc", "colorbox"] : ["textcolor"];
  const all = parseTwoArgCmds(text).filter((c) => cmds.includes(c.cmd));
  const off = isDefaultColor(kind, arg);
  const newPre = off ? "" : colorPrefix(kind, arg);
  // innerste Farbe, in deren Inhalt die Auswahl liegt
  let enc = null;
  for (const c of all) if (c.contentFrom <= sel.from && sel.to <= c.contentTo && (!enc || c.from >= enc.from)) enc = c;
  // Farbbefehle innerhalb eines Textstücks entfernen (gegen verschachtelten Farb-Müll)
  const strip = (from, to) => {
    let t = text.slice(from, to);
    const cuts = [];
    for (const c of all) if (c.from >= from && c.end <= to) cuts.push([c.from, c.contentFrom], [c.contentTo, c.end]);
    cuts.sort((p, q) => q[0] - p[0]); // von hinten nach vorn, damit die Positionen stimmen (auch verschachtelt)
    for (const [x, y] of cuts) t = t.slice(0, x - from) + t.slice(y - from);
    return t;
  };
  if (enc) {
    const oldPre = text.slice(enc.from, enc.contentFrom);
    const A = text.slice(enc.contentFrom, sel.from), M = strip(sel.from, sel.to), B = text.slice(sel.to, enc.contentTo);
    if (bracesBalanced(A) && bracesBalanced(M) && bracesBalanced(B)) {
      const left = A ? oldPre + A + "}" : "";
      const mid = off ? M : newPre + M + "}";
      const right = B ? oldPre + B + "}" : "";
      const midFrom = enc.from + left.length + (off ? 0 : newPre.length);
      view.dispatch({ changes: { from: enc.from, to: enc.end, insert: left + mid + right }, selection: { anchor: midFrom, head: midFrom + M.length } });
      view.focus();
      return true;
    }
    // Auswahl schneidet andere Befehle: ganze Farbe ändern bzw. entfernen
    if (off) view.dispatch({ changes: [{ from: enc.from, to: enc.contentFrom }, { from: enc.contentTo, to: enc.end }] });
    else view.dispatch({ changes: { from: enc.from, to: enc.contentFrom, insert: newPre } });
    view.focus();
    return true;
  }
  const M = strip(sel.from, sel.to);
  if (off) {
    // Standardfarbe: vorhandene Farben in der Auswahl entfernen, sonst nichts einfügen
    if (M !== text.slice(sel.from, sel.to)) view.dispatch({ changes: { from: sel.from, to: sel.to, insert: M }, selection: { anchor: sel.from, head: sel.from + M.length } });
  } else {
    view.dispatch({ changes: { from: sel.from, to: sel.to, insert: newPre + M + "}" }, selection: { anchor: sel.from + newPre.length, head: sel.from + newPre.length + M.length } });
  }
  view.focus();
  return true;
}

function applySize(view, size) {
  const st = view.state, sel = st.selection.main;
  if (typeof size === "number" && size === docFs()) size = "normalsize"; // Grundschrift: keine eigene Angabe nötig
  // In einer Überschrift gilt die Grösse für den ganzen Titel – ohne leere oder doppelte Gruppen
  const line = st.doc.lineAt(sel.from);
  if (sel.to <= line.to) {
    const h = parseHeadingLine(line.text);
    if (h.kind && h.title) {
      h.size = size === "normalsize" ? null : size;
      const ins = buildHeadingLine(h);
      view.dispatch({ changes: { from: line.from, to: line.to, insert: ins }, selection: { anchor: line.from + Math.min(ins.length, Math.max(0, sel.head - line.from)) } });
      view.focus();
      return true;
    }
  }
  const enc = enclosing(parseSizeGroups(st.doc.toString()), sel);
  if (enc) {
    if (size === "normalsize") view.dispatch({ changes: [{ from: enc.from, to: enc.contentFrom }, { from: enc.contentTo, to: enc.end }] });
    else view.dispatch({ changes: { from: enc.from, to: enc.contentFrom, insert: sizeOpen(size) } });
  } else if (size !== "normalsize") {
    const pre = sizeOpen(size);
    const t = st.sliceDoc(sel.from, sel.to);
    view.dispatch({ changes: { from: sel.from, to: sel.to, insert: pre + t + "}" }, selection: t ? { anchor: sel.from + pre.length + t.length + 1 } : { anchor: sel.from + pre.length } });
  }
  view.focus();
  return true;
}

function applyAlign(view, align) {
  const st = view.state, doc = st.doc, text = doc.toString(), sel = st.selection.main;
  const envName = { left: "flushleft", center: "center", right: "flushright" }[align];
  // bestehende Ausrichtungs-Umgebung um den Cursor suchen
  const envs = [];
  for (const m of text.matchAll(/\\begin\{(center|flushleft|flushright)\}/g)) {
    const endTag = `\\end{${m[1]}}`;
    const e = text.indexOf(endTag, m.index);
    if (e > 0) envs.push({ env: m[1], from: m.index, beginTo: m.index + m[0].length, endFrom: e, end: e + endTag.length });
  }
  const enc = enclosing(envs, sel);
  if (enc) {
    if (!envName) {
      const b = doc.lineAt(enc.from), e = doc.lineAt(enc.endFrom);
      view.dispatch({ changes: [{ from: b.from, to: Math.min(b.to + 1, doc.length) }, { from: Math.max(e.from - 1, 0), to: e.to }] });
    } else {
      view.dispatch({ changes: [{ from: enc.from, to: enc.beginTo, insert: `\\begin{${envName}}` }, { from: enc.endFrom, to: enc.end, insert: `\\end{${envName}}` }] });
    }
    view.focus();
    return true;
  }
  if (!envName) { toast(tr("Blocksatz ist schon eingestellt – so setzt LaTeX normalen Text.")); view.focus(); return true; }
  // Absatz um den Cursor bestimmen
  const stop = (L) => !L.text.trim() || /^\s*\\(begin|end|section|subsection|subsubsection|maketitle|tableofcontents)\b/.test(L.text);
  let a = doc.lineAt(sel.from), b = doc.lineAt(sel.to);
  if (sel.empty && stop(a)) {
    // Überschrift: nur diese Zeile ausrichten
    if (/^\s*\\(chapter|section|subsection|subsubsection|paragraph)\*?\{/.test(a.text)) {
      view.dispatch({ changes: [{ from: a.from, insert: `\\begin{${envName}}\n` }, { from: a.to, insert: `\n\\end{${envName}}` }] });
      view.focus();
      return true;
    }
    // Leere Zeile: Umgebung einfügen und direkt darin weiterschreiben
    if (a.text.trim()) { view.focus(); return true; }
    const ins = `\\begin{${envName}}\n\n\\end{${envName}}`;
    view.dispatch({ changes: { from: a.from, to: a.to, insert: ins }, selection: { anchor: a.from + envName.length + 9 }, scrollIntoView: true });
    view.focus();
    return true;
  }
  while (a.number > 1 && !stop(doc.line(a.number - 1))) a = doc.line(a.number - 1);
  while (b.number < doc.lines && !stop(doc.line(b.number + 1))) b = doc.line(b.number + 1);
  view.dispatch({ changes: [{ from: a.from, insert: `\\begin{${envName}}\n` }, { from: b.to, insert: `\n\\end{${envName}}` }] });
  view.focus();
  return true;
}

/* \maketitle an den Anfang, \tableofcontents nach dem Titel – nur einmal */
/* Seitenumbruch wie in Word (Strg+Enter): \newpage auf eine eigene Zeile, der Text nach dem Cursor beginnt auf der neuen Seite */
function insertPageBreak(view) {
  const doc = view.state.doc, sel = view.state.selection.main, line = doc.lineAt(sel.from);
  const before = doc.sliceString(line.from, sel.from);
  const mitText = !!before.trim();
  // Leerzeichen rund um die Stelle fallen weg, damit keine Zeile mit einem Leerzeichen beginnt oder endet
  const from = mitText ? sel.from - (/[ \t]+$/.exec(before) || [""])[0].length : line.from;
  const to = sel.to + (/^[ \t]+/.exec(doc.sliceString(sel.to, doc.lineAt(sel.to).to)) || [""])[0].length;
  const ins = (mitText ? "\n" : "") + "\\newpage\n";
  view.dispatch({ changes: { from, to, insert: ins }, selection: { anchor: from + ins.length }, scrollIntoView: true, userEvent: "input" });
  view.focus();
  return true;
}
function insertSpecial(view, cmd) {
  const text = view.state.doc.toString();
  const exists = new RegExp("^\\s*" + cmd.replace(/\\/g, "\\\\") + "\\s*$", "m").exec(text);
  if (exists) { view.dispatch({ selection: { anchor: exists.index }, scrollIntoView: true }); view.focus(); return true; }
  let at = 0;
  if (cmd === "\\tableofcontents") {
    const mt = /^\s*\\maketitle\s*$/m.exec(text);
    if (mt) at = view.state.doc.lineAt(mt.index).to + 1;
  }
  at = Math.min(at, text.length);
  view.dispatch({ changes: { from: at, insert: cmd + "\n\n" }, selection: { anchor: at + cmd.length + 2 }, scrollIntoView: true });
  view.focus();
  return true;
}

function insertLink(view) {
  const st = view.state, sel = st.selection.main;
  const t = st.sliceDoc(sel.from, sel.to) || tr("Linktext");
  const pre = "\\href{";
  const url = "https://";
  view.dispatch({ changes: { from: sel.from, to: sel.to, insert: pre + url + "}{" + t + "}" }, selection: { anchor: sel.from + pre.length, head: sel.from + pre.length + url.length } });
  view.focus();
  return true;
}

function insertTable(view) {
  return insertBlock(view,
    "\\begin{table}[h]\n  \\centering\n  \\begin{tabular}{lll}\n    \\toprule\n    " + tr("Spalte 1") + " & " + tr("Spalte 2") + " & " + tr("Spalte 3") + " \\\\\n    \\midrule\n     &  &  \\\\\n     &  &  \\\\\n    \\bottomrule\n  \\end{tabular}\n  \\caption{",
    tr("Tabelle"), "}\n\\end{table}\n", { cursorEnd: true });
}

async function insertImage(view) {
  let name;
  if (invoke) {
    try {
      const r = await invoke("pick_image", { path: imgBase() });
      if (!r) return true;
      name = r.name;
      imageCache.delete(imageKey(name));
      if (imageHook) invoke("read_image", { path: imgBase(), name }).then((u) => imageHook(name, u)).catch(() => {});
    } catch (e) { status && status(tr("Bild: {0}", e), "err"); return true; }
  } else {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "image/png,image/jpeg";
    const file = await new Promise((res) => { input.onchange = () => res(input.files[0]); input.click(); });
    if (!file) return true;
    name = file.name.replace(/\s+/g, "_");
    const url = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(file); });
    imageCache.set(imageKey(name), url);
  }
  const li = listIndentAt(view.state, view.state.selection.main.head);
  if (li != null) {
    // In einer Liste darf keine gleitende Abbildung stehen – dort kommt das Bild zentriert direkt an diese Stelle
    const i = li + "    ";
    insertBlock(view, `${i}\\begin{center}\n${i}    \\includegraphics[width=0.6\\linewidth]{${name}}\n${i}    \\captionof{figure}{`, tr("Beschriftung"), `}\n${i}\\end{center}`);
    return true;
  }
  insertBlock(view, `\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{${name}}\n  \\caption{`, tr("Beschriftung"), "}\n\\end{figure}\n");
  return true;
}
/* Einrückung des Listenelements an einer Stelle (null = nicht in einer Liste) */
function listIndentAt(state, pos) {
  const text = state.doc.toString();
  const list = enclosingEnv(text, pos, LIST_ENV);
  if (!list) return null;
  for (let n = state.doc.lineAt(pos).number; n >= 1; n--) {
    const L = state.doc.line(n);
    const m = /^(\s*)\\item\b/.exec(L.text);
    if (m) return m[1];
    if (L.from <= list.from) break;
  }
  return /^\s*/.exec(state.doc.lineAt(list.from).text)[0] + "  ";
}
/* Bild-Code für das Projekt-Panel: in Listen ohne gleitende Abbildung */
function imageSnippet(rel, slug) {
  const li = listIndentAt(view.state, view.state.selection.main.head);
  if (li == null) return `\\begin{figure}[h]\n    \\centering\n    \\includegraphics[width=0.5\\linewidth]{${rel}}\n    \\caption{}\n    \\label{fig:${slug}}\n\\end{figure}\n`;
  const i = li + "    ";
  return `${i}\\begin{center}\n${i}    \\includegraphics[width=0.5\\linewidth]{${rel}}\n${i}    \\captionof{figure}{}\n${i}    \\label{fig:${slug}}\n${i}\\end{center}\n`;
}

/* Innerste Umgebung um eine Stelle (nur die genannten Namen) */
function enclosingEnv(text, pos, names) {
  const re = /\\(begin|end)\{([a-zA-Z*]+)\}/g;
  const stack = [];
  let m;
  while ((m = re.exec(text))) {
    if (m[1] === "begin") stack.push({ name: m[2], from: m.index, beginTo: m.index + m[0].length });
    else {
      let i = stack.length - 1;
      while (i >= 0 && stack[i].name !== m[2]) i--;
      if (i < 0) continue;
      const b = stack[i];
      stack.length = i;
      if (b.from < pos && m.index >= pos && names.test(b.name)) return { ...b, endFrom: m.index, endTo: m.index + m[0].length };
    }
  }
  return null;
}
/* Enter am Ende einer Abbildung/Tabelle (nach Beschriftung) oder auf einer leeren letzten Zeile einer Umgebung:
   weiter unterhalb der Umgebung schreiben statt darin – wie bei Listen */
const EXIT_ENV = /^(figure|table|center|flushleft|flushright|minipage|quote|quotation|abstract)\*?$/;
function envEnter(view) {
  if (app.classList.contains("mode-code")) return false;
  const s = view.state, sel = s.selection.main;
  if (!sel.empty) return false;
  const text = s.doc.toString();
  const env = enclosingEnv(text, sel.head, EXIT_ENV);
  if (!env) return false;
  const line = s.doc.lineAt(sel.head);
  const rest = text.slice(sel.head, env.endFrom);
  const isFloat = /^(figure|table)/.test(env.name) || /\\includegraphics/.test(text.slice(env.beginTo, env.endFrom));
  const emptyLast = !line.text.trim() && !rest.replace(/^[^\n]*\n?/, "").trim();
  // In Abbildungen/Tabellen: nach dem Bild oder der Beschriftung kommt nur noch Verwaltung (\caption, \label …)
  const afterCaption = isFloat && !rest.replace(/^\}/, "").replace(/\\captionof\{[a-z]+\}\{(?:[^{}]|\{[^{}]*\})*\}/g, "").replace(/\\caption(\[[^\]]*\])?\{(?:[^{}]|\{[^{}]*\})*\}/g, "").replace(/\\(label|includegraphics)(\[[^\]]*\])?\{[^}]*\}/g, "").replace(/\\centering\b/g, "").trim();
  if (!emptyLast && !afterCaption) return false;
  const endLine = s.doc.lineAt(env.endFrom);
  const changes = [];
  let shift = 0;
  // Leere Zeile entfernen – samt dem Zeilenwechsel davor (der danach gehört zur geschützten \end-Zeile)
  if (emptyLast && line.from > 0) { changes.push({ from: line.from - 1, to: line.to }); shift = line.to - line.from + 1; }
  const ws = /^\s*/.exec(endLine.text)[0];
  changes.push({ from: endLine.to, insert: "\n" + ws });
  view.dispatch({ changes, selection: { anchor: endLine.to + 1 + ws.length - shift }, scrollIntoView: true, userEvent: "input" });
  return true;
}
/* Tab in der Schreibansicht: in Listen eine Ebene tiefer/höher (Shift+Tab), sonst Tabulator (\TRtab) wie in Word */
const LIST_ENV = /^(itemize|enumerate|description)$/;
function tabKey(view, back) {
  if (app.classList.contains("mode-code")) return back ? indentLess(view) : indentMore(view);
  const s = view.state, sel = s.selection.main, doc = s.doc;
  const line = doc.lineAt(sel.head);
  const it = /^(\s*)\\item\b/.exec(line.text);
  const text = doc.toString();
  const list = it && enclosingEnv(text, line.from, LIST_ENV);
  if (it && list) {
    const ind = it[1], col = sel.head - line.from;
    if (!back) {
      // Vorheriges Element in derselben Liste nötig – eine Liste darf nicht mit einer Unterliste beginnen
      const before = text.slice(list.beginTo, line.from);
      if (!/\\item\b/.test(before)) { toast(tr("Das erste Element einer Liste kann nicht eingerückt werden.")); return true; }
      const prev = line.number > 1 ? doc.line(line.number - 1) : null;
      const pe = prev && /^(\s*)\\end\{(itemize|enumerate|description)\}\s*$/.exec(prev.text);
      if (pe) {
        // direkt darüber endet schon eine Unterliste: dort anhängen
        const ins = pe[1] + "    " + line.text.trimStart();
        view.dispatch({ changes: [{ from: prev.from, insert: ins + "\n" }, { from: prev.to, to: line.to }], selection: { anchor: prev.from + Math.max(pe[1].length + 4, col - ind.length + pe[1].length + 4) } });
        return true;
      }
      const ins = `${ind}\\begin{${list.name}}\n${ind}    ${line.text.trimStart()}\n${ind}\\end{${list.name}}`;
      const head = line.from + ind.length + list.name.length + 8 + 1 + ind.length + 4 + Math.max(0, col - ind.length);
      view.dispatch({ changes: { from: line.from, to: line.to, insert: ins }, selection: { anchor: head } });
      return true;
    }
    // Shift+Tab: aus der Unterliste heraus
    const outer = enclosingEnv(text, list.from, LIST_ENV);
    if (!outer) return true;
    const bl = doc.lineAt(list.from), el = doc.lineAt(list.endFrom);
    const outerInd = /^\s*/.exec(bl.text)[0];
    const moved = outerInd + line.text.trimStart();
    const afterItems = doc.sliceString(Math.min(line.to + 1, doc.length), el.from);
    const beforeItems = doc.sliceString(bl.to + 1, line.from);
    const hasBefore = /\\item\b/.test(beforeItems), hasAfter = /\\item\b/.test(afterItems);
    let changes, anchor;
    if (!hasBefore && !hasAfter) { // einziges Element: Unterliste auflösen
      changes = [{ from: bl.from, to: el.to, insert: moved }];
      anchor = bl.from + outerInd.length + Math.max(0, col - ind.length);
    } else if (!hasAfter) { // letztes Element: hinter die Unterliste
      changes = [{ from: line.from - 1, to: line.to }, { from: el.to, insert: "\n" + moved }];
      anchor = el.to - (line.to - line.from + 1) + 1 + outerInd.length + Math.max(0, col - ind.length);
    } else if (!hasBefore) { // erstes Element: vor die Unterliste
      changes = [{ from: bl.from, insert: moved + "\n" }, { from: line.from - 1, to: line.to }];
      anchor = bl.from + outerInd.length + Math.max(0, col - ind.length);
    } else { // mittendrin: Unterliste teilen, die folgenden Elemente bleiben unter diesem
      const ins = `${outerInd}\\end{${list.name}}\n${moved}\n${outerInd}\\begin{${list.name}}`;
      changes = [{ from: line.from, to: line.to, insert: ins }];
      anchor = line.from + outerInd.length + list.name.length + 6 + 1 + outerInd.length + Math.max(0, col - ind.length);
    }
    view.dispatch({ changes, selection: { anchor } });
    return true;
  }
  if (!sel.empty) return back ? indentLess(view) : indentMore(view);
  if (back) {
    const m = /\\(?:indent|TRtab)(?:\{\}|[ \t])?$/.exec(doc.sliceString(line.from, sel.head)) || /^\s*\\(?:indent|TRtab)(?:\{\}|[ \t])?/.exec(line.text);
    if (!m) return true;
    const from = m.index + line.from;
    view.dispatch({ changes: { from, to: from + m[0].length }, selection: { anchor: sel.head > from ? Math.max(from, sel.head - m[0].length) : sel.head } });
    return true;
  }
  // Tabulator wie in Word (nächster Tabstopp). Mit «Enter = Leerzeichen» gibt es keine festen Zeilen: dort ein Einzug wie bisher.
  const ins = enterBreakOn() ? "\\TRtab " : "\\indent ";
  view.dispatch({ changes: { from: sel.head, insert: ins }, selection: { anchor: sel.head + ins.length }, userEvent: "input" });
  return true;
}
/* Enter in einer Überschrift (wie in Word): Überschrift endet, der Rest nach dem Cursor wird ein normaler Absatz
   darunter – statt dass der Zeilenwechsel in \section{…} landet und das PDF kaputt geht */
function headingEnter(view) {
  const s = view.state, sel = s.selection.main;
  if (!sel.empty) return false;
  const pos = sel.head, doc = s.doc;
  const from = Math.max(0, doc.lineAt(pos).from - 400);
  const before = doc.sliceString(from, pos);
  const re = /\\(?:part|chapter|section|subsection|subsubsection|paragraph)\*?(?:\[[^\]]*\])?\{/g;
  let open = -1;
  for (let m; (m = re.exec(before)); ) {
    // ist diese Klammer vor dem Cursor schon wieder geschlossen?
    let d = 0;
    for (const ch of before.slice(m.index + m[0].length).replace(/\\./g, "")) { if (ch === "{") d++; else if (ch === "}") d--; if (d < 0) break; }
    if (d >= 0) open = from + m.index + m[0].length;
  }
  if (open < 0) return false;
  // passende schliessende Klammer suchen (höchstens bis zu einer Leerzeile)
  let d = 0, close = -1;
  const tail = doc.sliceString(pos, Math.min(doc.length, pos + 2000));
  for (let i = 0; i < tail.length; i++) {
    const ch = tail[i];
    if (ch === "\\") { i++; continue; }
    if (ch === "\n" && tail[i + 1] === "\n") break;
    if (ch === "{") d++;
    else if (ch === "}") { if (d === 0) { close = pos + i; break; } d--; }
  }
  if (close < 0) {
    // Überschrift war nicht geschlossen: hier schliessen, Rest der Zeile wird ein Absatz
    const lineEnd = doc.lineAt(pos).to;
    const rest = doc.sliceString(pos, lineEnd).trim();
    const ins = "}\n\n" + rest;
    view.dispatch({ changes: { from: pos, to: lineEnd, insert: ins }, selection: { anchor: pos + 3 }, scrollIntoView: true, userEvent: "input" });
    return true;
  }
  const rest = doc.sliceString(pos, close).replace(/\s*\n\s*/g, " ").trim();
  let after = close + 1;
  const lab = /^[ \t]*\n?[ \t]*\\label\{[^}]*\}/.exec(doc.sliceString(after, after + 300));
  if (lab) after += lab[0].length;
  const keepEnd = doc.sliceString(Math.max(open, pos - 1), pos) === " " ? pos - 1 : pos; // Leerzeichen am Ende der Überschrift weg
  const ins = "\n\n" + rest;
  view.dispatch({
    changes: [{ from: keepEnd, to: close }, { from: after, insert: ins }],
    selection: { anchor: after - (close - keepEnd) + 2 },
    scrollIntoView: true, userEvent: "input",
  });
  return true;
}
/* Enter in einer Zeile, die zu einem Listenpunkt gehört, aber selbst kein \item hat (z.B. Text nach einem Bild
   im Listenpunkt): neuer Listenpunkt statt dass die Liste scheinbar aufhört */
function listContinue(view, line, pos) {
  const s = view.state;
  if (!line.text.trim() || /^\s*\\(begin|end)\{/.test(line.text) || /\\(begin|end)\{(center|figure|table|tabular|equation|align)/.test(line.text)) return false;
  let depth = 0, indent = null;
  for (let n = line.number - 1; n >= 1 && n > line.number - 400; n--) {
    const t = s.doc.line(n).text;
    if (/^\s*\\end\{(itemize|enumerate|description)\}/.test(t)) depth++;
    else if (/^\s*\\begin\{(itemize|enumerate|description)\}/.test(t)) { if (depth === 0) break; depth--; }
    else if (depth === 0 && indent == null) { const im = /^(\s*)\\item\b/.exec(t); if (im) indent = im[1]; }
    if (n === 1) return false;
  }
  if (indent == null || depth !== 0) return false;
  // nur innerhalb einer Liste (nicht nach \end{itemize})
  let inside = false;
  for (let n = line.number + 1; n <= s.doc.lines && n < line.number + 400; n++) {
    const t = s.doc.line(n).text;
    if (/^\s*\\begin\{(itemize|enumerate|description)\}/.test(t)) break;
    if (/^\s*\\end\{(itemize|enumerate|description)\}/.test(t)) { inside = true; break; }
  }
  if (!inside) return false;
  const ins = "\n" + indent + "\\item ";
  view.dispatch({ changes: { from: pos, insert: ins }, selection: { anchor: pos + ins.length }, scrollIntoView: true, userEvent: "input" });
  return true;
}
function listEnter(view) {
  const s = view.state, sel = s.selection.main;
  if (!sel.empty) return false;
  const line = s.doc.lineAt(sel.head);
  const m = /^(\s*)\\item(\[[^\]]*\])?\s?/.exec(line.text);
  if (!m) return listContinue(view, line, sel.head);
  if (!line.text.slice(m[0].length).trim()) {
    let endLine = null;
    for (let n = line.number + 1; n <= s.doc.lines; n++) {
      const L = s.doc.line(n);
      if (/^\s*\\end\{(itemize|enumerate|description)\}/.test(L.text)) { endLine = L; break; }
    }
    if (!endLine) return false;
    const delFrom = line.from, delTo = Math.min(line.to + 1, s.doc.length);
    view.dispatch({ changes: [{ from: delFrom, to: delTo }, { from: endLine.to, insert: "\n" }], selection: { anchor: endLine.to + 1 - (delTo - delFrom) }, scrollIntoView: true });
    return true;
  }
  const ins = "\n" + m[1] + "\\item ";
  view.dispatch({ changes: { from: sel.head, insert: ins }, selection: { anchor: sel.head + ins.length }, scrollIntoView: true });
  return true;
}

/* ------------------------------------------------------------------ */
/* Automatische Labels für Überschriften (\label{sec:…})               */
/* ------------------------------------------------------------------ */
const HEAD_LABEL_RE = /\\(chapter|section|subsection|subsubsection)\{((?:[^{}]|\{[^{}]*\})*)\}[ \t]*\n?[ \t]*\\label\{([^}]*)\}/g;
const REF_CMDS = "ref|eqref|autoref|cref|Cref|pageref|nameref|vref";
function slugify(title) {
  return plainTitle(title).toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
}
/* Bildnamen wie «Screenshot_2026-11-19_105309» oder «IMG_4711» sagen nichts aus – daraus wird «bild» bzw. «image» */
const AUTO_FIG_LABEL = /^(fig|tab):(screenshot|screen-shot|bildschirmfoto|bild|image|img|foto|photo|pxl|dsc|pasted|tabelle|table)?(-\d+)*$/;
function fileLabelSlug(file) {
  const base = String(file).split(/[\\/]/).pop().replace(/\.[^.]+$/, "");
  const s = slugify(base).split("-").filter((w) => w && !/^\d+$/.test(w) && !/^(screenshot|screen|shot|bildschirmfoto|img|image|dsc|pxl|photo|foto|pasted|von|um|at|und)$/.test(w)).join("-");
  return s || (docLang() === "de" ? "bild" : "image");
}
function autoLabelsOn() { return store.get("autoLabels", true); }
function ensureHeadingLabels(v) {
  if (!autoLabelsOn()) return;
  const st = v.state, text = st.doc.toString(), sel = st.selection.main;
  const existing = new Set([...text.matchAll(/\\label\{([^}]*)\}/g)].map((x) => x[1]));
  const referenced = new Set([...text.matchAll(new RegExp("\\\\(?:" + REF_CMDS + ")\\{([^}]*)\\}", "g"))].flatMap((x) => x[1].split(",").map((s) => s.trim())));
  const mine = new Set(store.get("autoLabelNames", []));
  const unique = (base) => { let s = base, n = 2; while (existing.has(s)) s = base + "-" + n++; existing.add(s); return s; };
  const changes = [];
  const re = /\\(chapter|section|subsection|subsubsection)(\*?)\{/g;
  let h;
  while ((h = re.exec(text))) {
    if (h[2]) continue; // ohne Nummer: kein Verweis möglich
    const lineStart = text.lastIndexOf("\n", h.index - 1) + 1;
    if (/(^|[^\\])%/.test(text.slice(lineStart, h.index))) continue; // auskommentiert
    const open = h.index + h[0].length - 1, close = matchBrace(text, open);
    if (close < 0) continue;
    const lineEnd = text.indexOf("\n", close) < 0 ? text.length : text.indexOf("\n", close);
    if (sel.head >= lineStart && sel.head <= lineEnd) continue; // wird gerade bearbeitet
    const title = text.slice(open + 1, close);
    const slug = slugify(title);
    if (!slug) continue;
    const prefix = h[1] === "chapter" ? "chap:" : "sec:";
    const after = /^[ \t]*\n?[ \t]*\\label\{([^}]*)\}/.exec(text.slice(close + 1, close + 200));
    if (after) {
      // Selbst erzeugtes Label nachführen, wenn der Titel geändert wurde und noch niemand darauf verweist
      const old = after[1];
      if (mine.has(old) && !referenced.has(old) && old !== prefix + slug && !old.startsWith(prefix + slug + "-")) {
        existing.delete(old);
        const nu = unique(prefix + slug);
        const at = close + 1 + after[0].indexOf("{") + 1;
        changes.push({ from: at, to: at + old.length, insert: nu });
        mine.delete(old); mine.add(nu);
      }
      continue;
    }
    const nu = unique(prefix + slug);
    changes.push({ from: close + 1, insert: "\\label{" + nu + "}" });
    mine.add(nu);
  }
  /* Abbildungen und Tabellen: Label folgt der Beschriftung (\caption), solange es automatisch ist und niemand darauf verweist */
  const envRe = /\\begin\{(figure|table)(\*?)\}/g;
  const seen = new Set();
  let f;
  while ((f = envRe.exec(text))) {
    const endTag = "\\end{" + f[1] + f[2] + "}";
    const end = text.indexOf(endTag, f.index);
    if (end < 0) continue;
    const lineStart = text.lastIndexOf("\n", f.index - 1) + 1;
    if (/(^|[^\\])%/.test(text.slice(lineStart, f.index))) continue;
    const body = text.slice(f.index, end);
    const prefix = f[1] === "table" ? "tab:" : "fig:";
    const cm = /\\caption(\[[^\]]*\])?\{/.exec(body);
    let capEnd = -1, slug = "";
    if (cm) {
      const open = f.index + cm.index + cm[0].length - 1;
      capEnd = matchBrace(text, open);
      if (capEnd < 0 || capEnd > end) continue;
      const capLine0 = text.lastIndexOf("\n", open) + 1, capLine1 = text.indexOf("\n", capEnd) < 0 ? text.length : text.indexOf("\n", capEnd);
      if (sel.head >= capLine0 && sel.head <= capLine1) continue; // Beschriftung wird gerade getippt
      slug = slugify(text.slice(open + 1, capEnd));
    }
    const lm = /\\label\{([^}]*)\}/.exec(body);
    if (!lm) {
      if (!slug) continue;
      const nu = unique(prefix + slug);
      changes.push({ from: capEnd + 1, insert: "\\label{" + nu + "}" });
      mine.add(nu); seen.add(nu);
      continue;
    }
    const old = lm[1];
    const img = /\\includegraphics(?:\[[^\]]*\])?\{([^}]*)\}/.exec(body);
    const auto = mine.has(old) || AUTO_FIG_LABEL.test(old) || (img && old === prefix + fileLabelSlug(img[1]));
    const dup = seen.has(old);
    seen.add(old);
    if (!auto || referenced.has(old)) continue;
    let base = "";
    if (slug && old !== prefix + slug && !old.startsWith(prefix + slug + "-")) base = prefix + slug;
    else if (!slug && img && old !== prefix + fileLabelSlug(img[1]) && !old.startsWith(prefix + fileLabelSlug(img[1]) + "-")) base = prefix + fileLabelSlug(img[1]);
    else if (dup) base = old.replace(/-\d+$/, "");
    if (!base) continue;
    if (!dup) existing.delete(old);
    const nu = unique(base);
    const at = f.index + lm.index + "\\label{".length;
    changes.push({ from: at, to: at + old.length, insert: nu });
    mine.delete(old); mine.add(nu); seen.add(nu);
  }
  if (!changes.length) return;
  changes.sort((a, b) => a.from - b.from);
  store.set("autoLabelNames", [...mine].slice(-500));
  v.dispatch({ changes, annotations: [Transaction.addToHistory.of(false), Transaction.userEvent.of("input.autolabel")] });
}
const autoLabel = ViewPlugin.fromClass(class {
  constructor(v) { this.t = setTimeout(() => ensureHeadingLabels(v), 800); }
  update(u) {
    if (!u.docChanged && !u.selectionSet) return;
    if (u.transactions.some((t) => t.isUserEvent("input.autolabel"))) return;
    clearTimeout(this.t);
    this.t = setTimeout(() => ensureHeadingLabels(u.view), 700);
  }
  destroy() { clearTimeout(this.t); }
});

/* Verweis/Zitat aus einer anderen Datei einfügen – nicht eingebundene Datei in der Hauptdatei ergänzen */
function insertCrossRef(ins, k) {
  closeMenus();
  const sel = view.state.selection.main;
  const changes = [{ from: sel.from, to: sel.to, insert: ins }];
  let note = "";
  const isMainOpen = !desk.raw && projects && projects.project && samePathJs(projects.project.main, desk.path);
  if (k && k.included === false) {
    const name = k.rel.replace(/\.(tex|bib)$/i, "");
    if (isMainOpen) {
      const add = /\.bib$/i.test(k.rel) ? "\n\n\\bibliographystyle{plain}\n\\bibliography{" + name + "}\n" : "\n\n\\input{" + name + "}\n";
      changes.push({ from: view.state.doc.length, insert: add });
      note = tr("{0} wurde am Ende des Dokuments eingebunden", k.rel);
    } else note = tr("Hinweis: {0} ist noch nicht in der Hauptdatei eingebunden", k.rel);
  }
  view.dispatch({ changes, selection: { anchor: sel.from + ins.length }, scrollIntoView: true });
  view.focus();
  if (note) { toast(note, "ok"); refreshKeys(); }
}

/* Verweis einfügen: Auswahl aller Labels im Dokument */
function showRefMenu(anchor) {
  ensureHeadingLabels(view);
  const text = view.state.doc.toString();
  const m = document.getElementById("m-ref");
  m.replaceChildren();
  const heads = new Map([...text.matchAll(HEAD_LABEL_RE)].map((x) => [x[3], { kind: x[1], title: plainTitle(x[2]) }]));
  const all = [...new Set([...text.matchAll(/\\label\{([^}]*)\}/g)].map((x) => x[1]))];
  const lbl = el("div", "m-label", tr("Verweis einfügen auf …")); m.appendChild(lbl);
  if (all.length && projectKeys.some((k) => k.kind === "label")) m.appendChild(el("div", "m-label ref-file", tr("Diese Datei")));
  if (!all.length && !projectKeys.length) m.appendChild(el("div", "m-note", tr("Noch keine Überschriften oder Labels im Dokument.")));
  const KIND = { chapter: "Kapitel", section: "Abschnitt", subsection: "Unterabschnitt", subsubsection: "Unterabschnitt" };
  const PFX = { fig: "Abbildung", tab: "Tabelle", eq: "Formel" };
  for (const l of all) {
    const h = heads.get(l);
    const b = el("button", "mi-row ref-row");
    const kind = h ? tr(KIND[h.kind]) : tr(PFX[l.split(":")[0]] || "Label");
    b.appendChild(el("span", "ref-kind", kind));
    b.appendChild(el("span", "ref-title", h ? h.title : l));
    b.onclick = () => {
      closeMenus();
      const pos = view.state.selection.main.head;
      const ins = "\\ref{" + l + "}";
      view.dispatch({ changes: { from: pos, to: view.state.selection.main.to, insert: ins }, selection: { anchor: pos + ins.length } });
      view.focus();
    };
    m.appendChild(b);
  }
  // Labels aus anderen Dateien des Projekts
  const KIND2 = { chapter: "Kapitel", section: "Abschnitt", subsection: "Unterabschnitt", subsubsection: "Unterabschnitt", figure: "Abbildung", table: "Tabelle", equation: "Formel" };
  const own = new Set(all);
  const byFile = new Map();
  for (const k of projectKeys) if (k.kind === "label" && !own.has(k.key)) { if (!byFile.has(k.rel)) byFile.set(k.rel, []); byFile.get(k.rel).push(k); }
  for (const [rel, list] of byFile) {
    m.appendChild(el("div", "m-label ref-file", rel + (list[0].included ? "" : " · " + tr("nicht eingebunden"))));
    for (const k of list) {
      const b = el("button", "mi-row ref-row");
      b.appendChild(el("span", "ref-kind", tr(KIND2[k.what] || PFX[k.key.split(":")[0]] || "Label")));
      b.appendChild(el("span", "ref-title", k.title || k.key));
      b.onclick = () => insertCrossRef("\\ref{" + k.key + "}", k);
      m.appendChild(b);
    }
  }
  // Literatur (\bibitem und .bib) → \cite
  const lit = [...citeKeys(text).values()];
  if (lit.length) {
    m.appendChild(el("div", "m-label ref-file", tr("Literatur – Zitat einfügen")));
    for (const k of lit) {
      const b = el("button", "mi-row ref-row");
      b.appendChild(el("span", "ref-kind", k.rel ? k.rel.split("/").pop() : tr("dieses Dokument")));
      b.appendChild(el("span", "ref-title", (k.title ? k.title : k.key) + (k.included === false ? " · " + tr("nicht eingebunden") : "")));
      b.title = k.key;
      b.onclick = () => insertCrossRef("\\cite{" + k.key + "}", k.rel ? k : null);
      m.appendChild(b);
    }
  }
  const auto = el("label", "ref-auto");
  const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = autoLabelsOn();
  cb.onchange = () => { store.set("autoLabels", cb.checked); if (cb.checked) ensureHeadingLabels(view); };
  auto.append(cb, document.createTextNode(" " + tr("Überschriften automatisch mit Labels versehen")));
  m.appendChild(auto);
  const r = anchor.getBoundingClientRect();
  m.style.left = Math.min(r.left, viewW() - 330) + "px"; m.style.top = r.bottom + 4 + "px";
  m.hidden = false; openMenu = m;
}

/* Nach dem Einfügen von Formeln/Fussnoten: Code dieser Stelle zeigen, damit man direkt tippen kann */
function withReveal(v, fn) {
  const r = fn(v);
  revealAt(v, v.state.selection.main.head, true);
  return r === undefined ? true : r;
}
const ACTIONS = {
  h1: (v) => setHeading(v, "section"),
  h2: (v) => setHeading(v, "subsection"),
  h3: (v) => setHeading(v, "subsubsection"),
  p: (v) => setHeading(v, null),
  bold: (v) => wrap(v, "textbf"),
  italic: (v) => wrap(v, "emph"),
  math: (v) => withReveal(v, insertInlineMath),
  mathblock: (v) => withReveal(v, (w) => insertBlock(w, "\\[\n  ", "", "\n\\]\n")),
  list: (v) => insertBlock(v, "\\begin{itemize}\n  \\item ", "", "\n\\end{itemize}\n"),
  enum: (v) => insertBlock(v, "\\begin{enumerate}\n  \\item ", "", "\n\\end{enumerate}\n"),
  joinlines: (v) => joinLines(v),
  footnote: (v) => withReveal(v, (w) => wrap(w, "footnote")),
  underline: (v) => wrap(v, "underline"),
  strike: (v) => wrap(v, "sout"),
  sup: (v) => wrap(v, "textsuperscript"),
  sub: (v) => wrap(v, "textsubscript"),
  color: (v, a) => applyColor(v, "text", a || ""),
  hl: (v, a) => hlPick(v, a || ""),
  size: (v, a) => applySize(v, /^pt:/.test(a) ? +a.slice(3) : a),
  align: (v, a) => applyAlign(v, a),
  link: insertLink,
  table: insertTable,
  image: (v) => { insertImage(v); return true; },
  maketitle: (v) => insertSpecial(v, "\\maketitle"),
  toc: (v) => insertSpecial(v, "\\tableofcontents"),
  newpage: (v) => insertPageBreak(v),
  emoji: (v, e) => { const sel = v.state.selection.main; v.dispatch({ changes: { from: sel.from, to: sel.to, insert: e }, selection: { anchor: sel.from + e.length }, userEvent: "input" }); v.focus(); return true; },
};

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */
/* Format-Knöpfe zeigen, was an der Cursor-Stelle aktiv ist (grau hinterlegt) – ein Klick schaltet es wieder aus */
const FMT_BTN = { bold: ["textbf"], italic: ["emph", "textit"], underline: ["underline", "uline"], strike: ["sout"], sup: ["textsuperscript"], sub: ["textsubscript"] };
let fmtActive = { color: false, hl: false, size: false };
function activeFormats(state) {
  const text = state.doc.toString(), sel = state.selection.main;
  const out = {};
  for (const [act, cmds] of Object.entries(FMT_BTN)) out[act] = cmds.some((c) => enclosingCmd(text, c, sel.from, sel.to));
  const two = parseTwoArgCmds(text);
  out.color = two.some((c) => c.cmd === "textcolor" && c.contentFrom <= sel.from && sel.to <= c.contentTo);
  out.hl = two.some((c) => (c.cmd === "hlc" || c.cmd === "colorbox") && c.contentFrom <= sel.from && sel.to <= c.contentTo);
  out.size = !!enclosing(parseSizeGroups(text), sel);
  return out;
}
function syncFormatButtons(state) {
  const code = app.classList.contains("mode-code");
  const on = code ? {} : activeFormats(state);
  for (const act of Object.keys(FMT_BTN)) document.querySelectorAll(`.tools [data-act="${act}"]`).forEach((b) => b.classList.toggle("on", !!on[act]));
  fmtActive = { color: !!on.color, hl: !!on.hl, size: !!on.size };
  for (const [k, menu] of [["color", "m-color"], ["hl", "m-hl"], ["size", "m-size"]]) {
    const b = document.querySelector(`.tools [data-menu="${menu}"]`);
    if (!b) continue;
    b.classList.toggle("on", fmtActive[k]);
    if (!b.classList.contains("fmt-tip")) b.dataset.t0 = b.title;
    b.classList.toggle("fmt-tip", fmtActive[k]);
    b.title = fmtActive[k] ? b.dataset.t0 + " – " + tr("Klick entfernt, ▾ öffnet die Auswahl") : b.dataset.t0;
  }
}
const formatButtons = ViewPlugin.fromClass(class {
  constructor(v) { this.raf = 0; this.sched(v); }
  update(u) { if (u.docChanged || u.selectionSet) this.sched(u.view); }
  sched(v) {
    cancelAnimationFrame(this.raf); clearTimeout(this.tm);
    // während des Markierens mit der Maus nicht bei jedem Schritt das ganze Dokument durchsuchen
    if (v.state.selection.main.empty) this.raf = requestAnimationFrame(() => syncFormatButtons(v.state));
    else this.tm = setTimeout(() => syncFormatButtons(v.state), 140);
  }
  destroy() { cancelAnimationFrame(this.raf); clearTimeout(this.tm); }
});

/* Smileys wie in Word: «:)» wird beim Tippen zu 🙂 (Strg+Z macht es rückgängig) */
const SMILEYS = { ":)": "🙂", ":-)": "🙂", ":(": "🙁", ":-(": "🙁", ";)": "😉", ";-)": "😉", ":D": "😄", ":-D": "😄", ":P": "😛", ":-P": "😛", ":O": "😮" };
const smileyInput = EditorView.inputHandler.of((view, from, to, text) => {
  if (app.classList.contains("mode-code") || from !== to || !/^[)(DPO]$/.test(text)) return false;
  const line = view.state.doc.lineAt(from);
  const before = line.text.slice(0, from - line.from);
  const m = /(^|\s)([:;]-?)$/.exec(before);
  if (!m || !SMILEYS[m[2] + text]) return false;
  if (((before.match(/(^|[^\\])\$/g) || []).length) % 2) return false; // in einer Formel
  if (/\\[a-zA-Z]*\{[^}]*$/.test(before) && !/\\(textbf|textit|emph|underline|sout|textcolor|hlc)\{[^}]*$/.test(before)) return false; // in einem Befehl
  autoReplace(view, from - m[2].length, from, text, SMILEYS[m[2] + text]);
  return true;
});

/* Autokorrektur beim Tippen (abschaltbar unter Seite): «->» wird zum Pfeil, «- » und «1. » am Zeilenanfang zur Liste.
   Die Rücktaste direkt danach stellt das Getippte wieder her. In Formeln, Code und aufgedecktem LaTeX passiert nichts. */
const autoOn = () => store.get("autokorr", true);
let lastAuto = null, autoBusy = 0;
function autoReplace(view, start, from, typed, repl, end, cursor) {
  // erst das getippte Zeichen (eigener Rückgängig-Schritt), dann der Ersatz
  view.dispatch({ changes: { from, insert: typed }, selection: { anchor: from + typed.length }, userEvent: "input.type" });
  const to = end == null ? from + typed.length : end + typed.length;
  const orig = view.state.doc.sliceString(start, to);
  autoBusy++;
  try {
    view.dispatch({ changes: { from: start, to, insert: repl }, selection: { anchor: cursor == null ? start + repl.length : cursor }, annotations: isolateHistory.of("before"), userEvent: "texray.auto", scrollIntoView: true });
  } finally { autoBusy--; }
  lastAuto = { from: start, repl, orig, head: view.state.selection.main.head, back: from + typed.length };
}
function autoUndo(view) {
  const a = lastAuto;
  if (!a) return false;
  lastAuto = null;
  const s = view.state, sel = s.selection.main;
  if (!sel.empty || sel.head !== a.head || s.doc.sliceString(a.from, a.from + a.repl.length) !== a.repl) return false;
  view.dispatch({ changes: { from: a.from, to: a.from + a.repl.length, insert: a.orig }, selection: { anchor: a.back }, userEvent: "texray.auto" });
  return true;
}
const NOAUTO_ENV = /^(equation|align|gather|multline|alignat|flalign|eqnarray|displaymath|math|verbatim|Verbatim|lstlisting|minted|comment|tikzpicture|tabular|tabularx|longtable|array|thebibliography|filecontents)\*?$/;
/* Steht die Stelle in gewöhnlichem Text (nicht in Formel, Code, Kommentar, Befehls-Argument oder aufgedecktem LaTeX)? */
function inPlainText(state, pos, auchAufgedeckt) {
  const rv = state.field(revealField, false);
  if (!auchAufgedeckt && rv && pos >= rv.from && pos <= rv.to) return false;
  const line = state.doc.lineAt(pos), before = line.text.slice(0, pos - line.from);
  if (/(^|[^\\])%/.test(before)) return false;
  if (((before.match(/(^|[^\\])\$/g) || []).length) % 2) return false;
  if (/\\[a-zA-Z]*\{[^}]*$/.test(before) && !/\\(textbf|textit|emph|underline|uline|sout|textcolor|hlc|footnote|chapter|section|subsection|subsubsection|paragraph|caption)\*?\{[^}]*$/.test(before)) return false;
  const head = state.doc.sliceString(0, pos);
  if ((head.match(/(?<!\\)\\\[/g) || []).length > (head.match(/(?<!\\)\\\]/g) || []).length) return false;
  return !enclosingEnv(state.doc.toString(), pos, NOAUTO_ENV);
}
/* Anführungszeichen je nach Dokumentsprache: Deutsch „…“ ‚…‘, Deutsch (Schweiz) «…» ‹…›, Englisch “…” ‘…’.
   Ein gerades " wäre mit babel (ngerman) ein Kürzel-Zeichen und käme im PDF falsch heraus. */
const QUOTES = { de: ["„", "“"], "de-CH": ["«", "»"], en: ["“", "”"] };
const QUOTES1 = { de: ["‚", "‘"], "de-CH": ["‹", "›"], en: ["‘", "’"] };
const OPEN_BEFORE = /(^|[\s([{–—/\-„«“‚‹‘])$/;
/* Ersatz für ein gerades " oder ' (before/after: Text der Zeile davor/danach) – oder null, wenn es bleiben soll.
   Am Anfang (Zeilenanfang, Leerzeichen, Klammer, Strich) das öffnende Zeichen, sonst das schliessende.
   ' nach einem Buchstaben ist ein Apostroph (geht’s, don’t) – ausser ein einfaches Anführungszeichen ist noch offen.
   typing: beim Tippen ist «after» unbekannt. */
function quoteFor(ch, before, after, lang, typing) {
  if (/\\$/.test(before)) return null; // \" (Umlaut-Befehl) oder \'
  if (!typing) {
    // LaTeX-Schreibweisen nicht anfassen: ``…'' , "` "' (babel-Kürzel), Gr"o"sse
    if (/[`']$/.test(before) || /^[`'=~|\-]/.test(after) || (ch === '"' && /\p{L}$/u.test(before) && /^\p{L}/u.test(after))) return null;
  }
  if (ch === '"') {
    const [auf, zu] = QUOTES[lang];
    return OPEN_BEFORE.test(before) ? auf : zu;
  }
  const [auf, zu] = QUOTES1[lang];
  if (OPEN_BEFORE.test(before)) return auf;
  // noch ein einfaches Anführungszeichen offen (in dieser Zeile)? Dann schliessen, sonst Apostroph
  // (Englisch: ’ ist zugleich Apostroph und Schlusszeichen – ein ’ zwischen zwei Buchstaben schliesst nichts)
  const rest = before.slice(before.lastIndexOf(auf) + 1);
  const offen = before.lastIndexOf(auf) >= 0 && !rest.replace(/\p{L}’\p{L}/gu, "").includes(zu);
  return offen ? zu : "’";
}
/* Gerade Anführungszeichen in einem Textstück umwandeln (Dokument korrigieren, Einfügen). Nur gewöhnlicher Text:
   isPlain(pos) prüft Formeln, Befehle, Code. Gibt die Änderungen für CodeMirror zurück. */
function quoteChanges(text, offset, lang, isPlain) {
  const changes = [];
  let pos = offset;
  for (const l of text.split("\n")) {
    let fertig = ""; // Zeile bis hier, mit den schon umgewandelten Zeichen (fürs Erkennen offener Anführungszeichen)
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      const q = (c === '"' || c === "'") && isPlain(pos + i) ? quoteFor(c, fertig, l.slice(i + 1), lang, false) : null;
      if (q) changes.push({ from: pos + i, to: pos + i + 1, insert: q });
      fertig += q || c;
    }
    pos += l.length + 1;
  }
  return changes;
}
const AUTO_ARROWS = [["←", ">", "↔"], ["<=", ">", "⇔"], ["-", ">", "→"], ["<", "-", "←"], ["=", ">", "⇒"]];
const autoInput = EditorView.inputHandler.of((view, from, to, text) => {
  if (from !== to || text.length !== 1 || !autoOn() || app.classList.contains("mode-code")) return false;
  const line = view.state.doc.lineAt(from);
  const before = line.text.slice(0, from - line.from);
  if (text === '"' || text === "'") {
    if (!inPlainText(view.state, from)) return false;
    const q = quoteFor(text, before, "", langKey(), true);
    if (!q) return false;
    autoReplace(view, from, from, text, q);
    return true;
  }
  if (text === ">" || text === "-") {
    const rule = AUTO_ARROWS.find((r) => r[1] === text && before.endsWith(r[0]));
    if (!rule || !inPlainText(view.state, from)) return false;
    autoReplace(view, from - rule[0].length, from, text, rule[2]);
    return true;
  }
  if (text === " ") {
    // «- » oder «1. » am Zeilenanfang: Liste beginnen (der Rest der Zeile wird der erste Punkt)
    const m = /^([ \t]*)(-|1[.)])$/.exec(before);
    if (!m) return false;
    const rest = line.text.slice(from - line.from);
    if (/\\(begin|end|item|chapter|section|subsection|subsubsection)\b/.test(rest) || !inPlainText(view.state, from)) return false;
    const env = m[2] === "-" ? "itemize" : "enumerate", ind = m[1];
    const pre = `${ind}\\begin{${env}}\n${ind}  \\item `;
    autoReplace(view, line.from, from, text, `${pre}${rest.trimStart()}\n${ind}\\end{${env}}`, line.to, line.from + pre.length);
    return true;
  }
  return false;
});

/* «%» ist beim Schreiben ein Prozentzeichen (\%), kein LaTeX-Kommentar: sonst fehlt bei «50 % der Klasse» der Rest der Zeile im PDF.
   Kommentare schreibt man in der Code-Ansicht oder in aufgedecktem Code (Doppelklick). */
const PROZENT = /(?<!\\)%/g;
const prozentInput = EditorView.inputHandler.of((view, from, to, text) => {
  // meist ein einzelnes Zeichen, beim Diktieren oder mit Wortvorschlägen auch ein ganzes Stück Text
  if (!text.includes("%") || /[\\$]/.test(text) || app.classList.contains("mode-code")) return false;
  if ((text[0] === "%" && view.state.doc.sliceString(Math.max(0, from - 1), from) === "\\") || !inPlainText(view.state, from)) return false;
  const insert = text.replace(PROZENT, "\\%");
  view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: "input.prozent", scrollIntoView: true });
  return true;
});
const pasteProzent = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent("input.paste")) return tr;
  const changes = [];
  tr.changes.iterChanges((fa, ta, fb, tb, ins) => {
    const text = ins.toString();
    if (!text.includes("%") || /\\[a-zA-Z]+|\$[^$]*\$/.test(text) || !inPlainText(tr.startState, fa)) return; // LaTeX-Code: unverändert
    for (const m of text.matchAll(PROZENT)) changes.push({ from: fb + m.index, insert: "\\" });
  });
  return changes.length ? [tr, { changes, sequential: true }] : tr;
});

/* Leuchtstift: merkt sich die letzte Farbe (Symbol zeigt sie) und kennt einen Markier-Modus wie in Word:
   Farbe wählen, dann Text mit der Maus überstreichen – so oft man will. Esc oder Klick auf den Leuchtstift beendet ihn. */
let hlLast = store.get("hlColor", "HTML:FFF59D"), markMode = null;
const hlCss = (arg) => (arg.startsWith("HTML:") ? "#" + arg.slice(5) : cssColor(arg) || "#FFF59D");
function setHlLast(arg) {
  hlLast = arg; store.set("hlColor", arg);
  document.documentElement.style.setProperty("--hl-last", hlCss(arg));
}
function setMarkMode(arg) {
  const was = markMode;
  markMode = arg || null;
  if (markMode) {
    // Mauszeiger: Leuchtstift in der gewählten Farbe
    const c = encodeURIComponent(hlCss(markMode));
    const svg = `%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 20 20' fill='${c}' stroke='%23222' stroke-width='1.4' stroke-linejoin='round'%3E%3Cpath d='M11.5 3.5l5 5-6.5 6.5H5v-5z'/%3E%3Cpath d='M3 18h7' stroke-width='3.6' stroke='%23222'/%3E%3Cpath d='M3.6 18h5.8' stroke-width='2.2' stroke='${c}'/%3E%3C/svg%3E`;
    document.documentElement.style.setProperty("--hl-cursor", `url("data:image/svg+xml,${svg}") 4 21`);
  }
  app.classList.toggle("marking", !!markMode);
  document.querySelector('.tools [data-menu="m-hl"]')?.classList.toggle("armed", !!markMode);
  if (markMode && !was) toast(tr("Markier-Modus: Text mit der Maus überstreichen. Beenden mit Esc oder Klick auf den Leuchtstift."));
}
/* Helle Tönung der Akzentfarbe des gewählten Designs (als Markierfarbe gut lesbar) */
function themeHl() {
  const probe = document.createElement("span");
  probe.style.color = "var(--accent)";
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe).color;
  probe.remove();
  let c = (cs.match(/-?[\d.]+/g) || []).slice(0, 3).map(Number);
  if (c.length < 3 || c.some(isNaN)) return "HTML:C5E1A5";
  if (/^color\(/.test(cs)) c = c.map((x) => x * 255);
  return "HTML:" + c.map((x) => Math.max(0, Math.min(255, Math.round(x * 0.4 + 255 * 0.6))).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function syncThemeHl() {
  const b = document.getElementById("hl-theme");
  if (!b) return;
  b.dataset.arg = themeHl();
  b.style.background = hlCss(b.dataset.arg);
}
/* Teil einer Zeile, der sich markieren lässt: ohne Listenpunkt, Einzug und Zeilenende-Befehl; nichts, was \hlc zerbrechen würde */
const NO_MARK = /\\(begin|end|item|part|chapter|section|subsection|subsubsection|paragraph|caption|captionof|label|includegraphics|maketitle|tableofcontents|printbibliography|bibliography|newpage|clearpage|pagebreak|vspace|input|include|footnote|par)(?![a-zA-Z])|(?<!\\)\\[\[\]]|(?<!\\)%/;
function markable(state, L, a, b) {
  if (b <= a) return null;
  if (/\\(part|chapter|section|subsection|subsubsection|paragraph|caption|captionof)\*?(\[[^\]]*\])?\{/.test(L.text)) return null;
  let t = L.text.slice(a - L.from, b - L.from);
  const lead = /^(?:\s*\\item(?![a-zA-Z])(?:\[[^\]]*\])?[ \t]*|\s*\\(?:no)?indent(?![a-zA-Z])(?:\{\}|[ \t])?|\s+)*/.exec(t)[0];
  a += lead.length; t = t.slice(lead.length);
  const tail = /(?:\s|\\\\(?:\[[^\]]*\])?)*$/.exec(t)[0];
  b -= tail.length; t = t.slice(0, t.length - tail.length);
  if (!t || !bracesBalanced(t) || NO_MARK.test(t)) return null;
  if (((t.match(/(^|[^\\])\$/g) || []).length) % 2) return null;
  if (lastBlocks.some(([x, y]) => a < y && b > x)) return null;
  const head = L.text.slice(0, a - L.from);
  if (((head.match(/(^|[^\\])\$/g) || []).length) % 2 || /(^|[^\\])%/.test(head)) return null;
  if (enclosingEnv(state.doc.toString(), a, NOAUTO_ENV)) return null;
  return [a, b];
}
/* Auswahl markieren – zeilenweise, damit \hlc nie über einen Absatz oder Listenpunkt hinausreicht */
function markRanges(v, arg) {
  const st = v.state, sel = st.selection.main, doc = st.doc;
  if (sel.empty) return false;
  const segs = [];
  let skipped = false;
  for (let n = doc.lineAt(sel.from).number, last = doc.lineAt(sel.to).number; n <= last; n++) {
    const L = doc.line(n), a = Math.max(L.from, sel.from), b = Math.min(L.to, sel.to);
    const s = markable(st, L, a, b);
    if (s) segs.push(s);
    else if (L.text.slice(a - L.from, b - L.from).trim()) skipped = true;
  }
  let end = null;
  for (let i = segs.length - 1; i >= 0; i--) { // von hinten, damit die Positionen davor gültig bleiben
    const len0 = v.state.doc.length;
    v.dispatch({ selection: { anchor: segs[i][0], head: segs[i][1] } });
    applyColor(v, "hl", arg);
    if (end == null) end = v.state.selection.main.to;
    else end += v.state.doc.length - len0;
  }
  if (end != null) v.dispatch({ selection: { anchor: Math.min(end, v.state.doc.length) } });
  if (skipped) toast(tr("Überschriften, Formelblöcke und Stellen, an denen eine Formatierung mittendrin beginnt oder endet, wurden ausgelassen."));
  v.focus();
  return true;
}
function hlPick(v, arg) {
  if (!arg) { setMarkMode(null); return applyColor(v, "hl", ""); }
  setHlLast(arg);
  if (!v.state.selection.main.empty) return markRanges(v, arg);
  setMarkMode(arg);
  v.focus();
  return true;
}

/* Rechtschreibprüfung (Windows/WebView2): rote Wellenlinie, Rechtsklick zeigt Vorschläge – nur in der Schreibansicht */
const spellComp = new Compartment();
const spellOn = () => store.get("spell", true);
let spellKey = "";
function spellAttrs(code) {
  // In der Desktop-App prüft TexRay selbst (rsPlugin unten); die Prüfung von Windows bleibt dort aus
  return EditorView.contentAttributes.of({ spellcheck: spellOn() && !code && !invoke ? "true" : "false", autocorrect: "on" });
}
/* Eigene Rechtschreibprüfung (Desktop, rechtschreibung.rs + rechtschreibung.js): sofort, bleibt beim Neuzeichnen stehen,
   nur Fliesstext (Maske der Wortzählung), Sprache = Dokumentsprache. Eigene Wörter bleiben gespeichert, «Ignorieren» bis zum Neustart. */
const rsSpeicher = neuerSpeicher((sprache, woerter) => invoke("rs_pruefe", { sprache, woerter }));
const rsEigene = new Set(store.get("eigeneWoerter", []));
const rsIgnoriert = new Set();
const rsSprache = () => docLang();
const rsMark = Decoration.mark({ class: "cm-tippfehler" });
let rsMaske = { doc: null, text: "" };
function rsMaskeFuer(st) {
  if (rsMaske.doc !== st.doc) rsMaske = { doc: st.doc, text: wcMask(st.doc.toString(), WC_ALL) };
  return rsMaske.text;
}
const rsAnstoss = StateEffect.define(), rsFertig = StateEffect.define();
const rsPlugin = ViewPlugin.fromClass(class {
  constructor(v) { this.deco = Decoration.none; this.t = 0; this.tippt = false; this.plan(v, 300); }
  update(u) {
    if (u.docChanged) { this.deco = this.deco.map(u.changes); this.tippt = u.transactions.some((t) => t.isUserEvent("input") || t.isUserEvent("delete")); }
    else if (u.selectionSet) this.tippt = false;
    const anstoss = u.transactions.some((t) => t.effects.some((e) => e.is(rsAnstoss)));
    if (u.docChanged || u.viewportChanged || anstoss || (u.selectionSet && !u.docChanged)) this.plan(u.view, u.docChanged ? 350 : 120);
  }
  plan(v, ms) { clearTimeout(this.t); this.t = setTimeout(() => this.lauf(v).catch(() => {}), ms); }
  destroy() { clearTimeout(this.t); }
  async lauf(v) {
    const sp = rsSprache(), st = v.state;
    if (!invoke || !spellOn() || docClosed || app.classList.contains("mode-code")) {
      if (this.deco.size) { this.deco = Decoration.none; v.dispatch({ effects: rsFertig.of(null) }); }
      return;
    }
    const maske = rsMaskeFuer(st), ws = [], schon = new Set();
    for (const { from, to } of v.visibleRanges)
      for (const w of woerterIn(maske, Math.max(0, from - 300), Math.min(maske.length, to + 300))) if (!schon.has(w.von)) { schon.add(w.von); ws.push(w); }
    await rsSpeicher.nachfragen(sp, ws.map((w) => w.wort));
    if (v.state.doc !== st.doc) return this.plan(v, 150);
    const kopf = v.state.selection.main.head;
    const marks = ws.filter((w) => rsSpeicher.falsch(sp, w.wort) && !rsEigene.has(w.wort) && !rsIgnoriert.has(w.wort)
      && !(this.tippt && kopf >= w.von && kopf <= w.bis)) // das Wort, das gerade getippt wird, noch nicht anstreichen
      .map((w) => rsMark.range(w.von, w.bis));
    this.deco = Decoration.set(marks, true);
    v.dispatch({ effects: rsFertig.of(null) });
  }
}, { decorations: (p) => p.deco });
/** Ist das Wort an dieser Stelle angestrichen? → {von, bis, wort} */
function rsWortBei(pos) {
  const p = view.plugin(rsPlugin);
  let treffer = null;
  p && p.deco.between(Math.max(0, pos - 1), pos + 1, (a, b) => { if (a <= pos && pos <= b) treffer = { von: a, bis: b, wort: view.state.sliceDoc(a, b) }; });
  return treffer;
}
function rsNeuPruefen() { view.dispatch({ effects: rsAnstoss.of(null) }); }
function rsHinzufuegen(wort) {
  rsEigene.add(wort);
  store.set("eigeneWoerter", [...rsEigene].slice(-5000));
  rsNeuPruefen();
}
function spellSync() {
  setTimeout(() => { try { rsNeuPruefen(); } catch {} }, 0); // Sprache, Modus oder Schalter geändert
  setTimeout(() => { // nie mitten in einem Editor-Update umkonfigurieren
    const code = document.querySelector(".app").classList.contains("mode-code");
    const key = `${spellOn()}|${code}|${docLang()}`;
    if (key === spellKey) return;
    spellKey = key;
    view.dispatch({ effects: spellComp.reconfigure(spellAttrs(code)) });
  }, 0);
}

/* ------------------------------------------------------------------ */
/* Wörter zählen                                                       */
/* Gezählt wird nur gewöhnlicher Text: keine Formeln, Befehle, Code,   */
/* Kommentare, kein Literaturverzeichnis. Überschriften, Abstract und  */
/* Anhang zählen in der Gesamtzahl standardmässig nicht mit (unten in  */
/* den Details einstellbar); in einer Auswahl zählt alles Markierte    */
/* ausser Formeln und Befehlen.                                        */
/* ------------------------------------------------------------------ */
const WC_DEF = { head: false, abstract: false, appendix: false, foot: true, tab: false };
const WC_ALL = { head: true, abstract: true, appendix: true, foot: true, tab: true };
const wcOpts = () => Object.assign({}, WC_DEF, store.get("wc", {}));
const WC_DROP = /^(label|ref|eqref|autoref|pageref|nameref|cite[a-zA-Z]*|nocite|includegraphics|input|include|bibliography|bibliographystyle|addbibresource|printbibliography|usepackage|vspace|hspace|setlength|addtolength|setcounter|addtocounter|addcontentsline|url|ce|chemfig|SI|si|num|qty|unit|TRhinten|TRvorne|TRemoji|rule|pagestyle|thispagestyle|pagenumbering|newcommand|renewcommand|begin|end|rowcolor|cellcolor|columncolor|fontsize|color|hypersetup|sisetup|setstretch|linespread|phantom|hphantom|vphantom)$/;
const WC_FIRST = { textcolor: 1, colorbox: 1, hlc: 1, href: 1, multicolumn: 2, multirow: 2, captionof: 1, parbox: 1, raisebox: 1 };
const WC_HEAD = /^(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)$/;
function wcMask(text, o) {
  const n = text.length, keep = new Uint8Array(n).fill(1);
  const blank = (a, b) => { if (b > a) keep.fill(0, Math.max(0, a), Math.min(n, b)); };
  const src = maskVerbatim(text).replace(/(?<!\\)%[^\n]*/g, (m) => " ".repeat(m.length));
  const env = (names) => {
    const re = new RegExp("\\\\begin\\{(?:" + names + ")\\*?\\}", "g");
    for (let m; (m = re.exec(src)); ) {
      const endTag = "\\end{" + m[0].slice(7);
      const e = src.indexOf(endTag, m.index);
      if (e < 0) continue;
      blank(m.index, e + endTag.length);
      re.lastIndex = e;
    }
  };
  env("equation|align|gather|multline|alignat|flalign|eqnarray|displaymath|math|tikzpicture|thebibliography|filecontents|verbatim|Verbatim|lstlisting|minted|comment");
  if (!o.tab) env("tabular|tabularx|longtable|array");
  if (!o.abstract) env("abstract");
  for (const m of src.matchAll(/(?<!\\)\\\[[\s\S]*?(?<!\\)\\\]|(?<!\\)\\\([\s\S]*?(?<!\\)\\\)|(?<!\\)\$\$[\s\S]*?(?<!\\)\$\$|(?<!\\)\$(?:[^$\n]|\n(?!\s*\n))*?(?<!\\)\$/g)) blank(m.index, m.index + m[0].length);
  if (!o.appendix) { const ap = /\\appendix(?![a-zA-Z])/.exec(src); if (ap) blank(ap.index, n); }
  // Befehle: Name weg; je nach Befehl auch seine Argumente
  const skipOpt = (p) => { while (src[p] === "[") { const c = src.indexOf("]", p); if (c < 0 || c - p > 200) break; p = c + 1; } return p; };
  const skipArgs = (p, max) => {
    for (let i = 0; i < max; i++) {
      p = skipOpt(p);
      if (src[p] !== "{") break;
      const c = matchBrace(src, p);
      if (c < 0) break;
      p = c + 1;
    }
    return p;
  };
  const re = /\\(?:([a-zA-Z@]+)\*?|[^a-zA-Z])/g;
  for (let m; (m = re.exec(src)); ) {
    const name = m[1];
    let p = m.index + m[0].length;
    if (!name) { if (m[0] === "\\\\") p = skipOpt(p); blank(m.index, p); re.lastIndex = p; continue; } // \\, \%, \& …
    if (WC_DROP.test(name)) p = skipArgs(p, 9);
    else if (WC_FIRST[name] != null) p = skipArgs(p, WC_FIRST[name]);
    else if (WC_HEAD.test(name)) p = o.head ? skipOpt(p) : skipArgs(p, 1);
    else if (name === "caption") p = o.tab ? skipOpt(p) : skipArgs(p, 1);
    else if (name === "footnote" || name === "footnotetext") p = o.foot ? skipOpt(p) : skipArgs(p, 1);
    else p = skipOpt(p);
    if (name === "captionof" && !o.tab) p = skipArgs(p, 1);
    blank(m.index, p);
    re.lastIndex = p;
  }
  let out = "";
  for (let i = 0; i < n; i++) { const ch = src[i]; out += ch === "\n" ? "\n" : !keep[i] || ch === "{" || ch === "}" || ch === "~" ? " " : ch; }
  return out;
}
function wcCount(masked) {
  const words = (masked.match(/\S+/g) || []).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const vis = masked.replace(/\s+/g, " ").trim();
  const hasWord = (s) => /[\p{L}\p{N}]/u.test(s);
  const paras = (enterBreakOn() ? masked.split("\n") : masked.split(/\n[ \t]*\n/)).filter(hasWord).length;
  return { words, chars: [...vis].length, charsNo: [...vis.replace(/ /g, "")].length, paras };
}
const fmtInt = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
let wcCache = null, wcTimer = 0, wcNow = null;
function wcCompute() {
  const st = view.state, key = JSON.stringify(wcOpts()) + enterBreakOn();
  if (!wcCache || wcCache.doc !== st.doc || wcCache.key !== key) {
    const text = st.doc.toString();
    const def = wcMask(text, wcOpts());
    wcCache = { doc: st.doc, key, all: wcMask(text, WC_ALL), total: wcCount(def) };
  }
  const sel = st.selection.main;
  return { total: wcCache.total, sel: sel.empty ? null : wcCount(wcCache.all.slice(sel.from, sel.to)) };
}
function updateWc() {
  const b = document.getElementById("wc-info");
  if (!b) return;
  wcNow = wcCompute();
  const t = wcNow.total.words;
  b.textContent = wcNow.sel ? tr("{0} von {1} Wörtern", fmtInt(wcNow.sel.words), fmtInt(t)) : t === 1 ? tr("1 Wort") : tr("{0} Wörter", fmtInt(t));
  if (!document.getElementById("m-wc").hidden) fillWcMenu();
}
function queueWc(docChanged) { clearTimeout(wcTimer); wcTimer = setTimeout(updateWc, docChanged ? 350 : 150); }
function fillWcMenu() {
  const box = document.getElementById("wc-rows");
  const d = wcNow || wcCompute();
  box.textContent = "";
  const row = (label, a, b, cls) => {
    const r = el("div", "wc-row" + (cls ? " " + cls : ""));
    r.appendChild(el("span", "wc-k", label));
    if (d.sel) r.appendChild(el("span", "wc-v", b == null ? "" : b));
    r.appendChild(el("span", "wc-v", a));
    box.appendChild(r);
  };
  if (d.sel) row("", tr("Dokument"), tr("Auswahl"), "wc-head");
  row(tr("Wörter"), fmtInt(d.total.words), d.sel && fmtInt(d.sel.words));
  row(tr("Zeichen (mit Leerzeichen)"), fmtInt(d.total.chars), d.sel && fmtInt(d.sel.chars));
  row(tr("Zeichen (ohne Leerzeichen)"), fmtInt(d.total.charsNo), d.sel && fmtInt(d.sel.charsNo));
  row(tr("Absätze"), fmtInt(d.total.paras), d.sel && fmtInt(d.sel.paras));
  row(tr("Seiten"), fmtInt(pageCount || 1), d.sel && "");
  const o = wcOpts();
  document.querySelectorAll("#m-wc [data-wc]").forEach((c) => { c.checked = !!o[c.dataset.wc]; });
}

const verlauf = new Compartment(); // Rückgängig-Verlauf (beginnt beim Öffnen einer Datei neu)
const modeComp = new Compartment();
/* Eingefügter Text (Strg+V): gerade Anführungszeichen gleich in die richtigen der Dokumentsprache umwandeln (mit Autokorrektur) */
const pasteQuotes = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent("input.paste") || !autoOn()) return tr;
  const st = tr.state, changes = [];
  tr.changes.iterChangedRanges((fa, ta, fb, tb) => {
    const text = st.doc.sliceString(fb, tb);
    if (/["']/.test(text)) changes.push(...quoteChanges(text, fb, langKey(), (p) => inPlainText(st, p, true)));
  });
  return changes.length ? [tr, { changes, sequential: true }] : tr;
});
// autoInput vor closeBrackets: sonst macht dieses aus " sofort "" und die Anführungszeichen-Automatik kommt nie dran
const writeMode = [writeDecorations, fillPlugin, formatButtons, smileyInput, Prec.high(prozentInput), Prec.high(autoInput), pasteQuotes, pasteProzent, guardFilter, deleteSkip, snapFilter, arrowSkip, cleanEmptyFormat];
const codeMode = [lineNumbers(), StreamLanguage.define(stex), syntaxHighlighting(defaultHighlightStyle), bracketMatching()];

let sideTimer = null;
const view = new EditorView({
  parent: document.getElementById("editor"),
  state: EditorState.create({
    doc: store.get("body", sampleFor(getLang())),
    selection: { anchor: store.get("body", sampleFor(getLang())).length },
    extensions: [
      verlauf.of(history()),
      drawSelection(),
      closeBrackets(),
      EditorView.lineWrapping,
      EditorView.clipboardInputFilter.of((text) => unwrapPaste(text)),
      revealField,
      indentUnit.of("    "),
      EditorState.tabSize.of(4),
      keymap.of([
        { key: "Escape", run: (v) => (markMode ? (setMarkMode(null), true) : hideCode(v)) },
        { key: "Backspace", run: autoUndo },
        { key: "Enter", run: (v) => headingEnter(v) || listEnter(v) || envEnter(v) },
        { key: "Mod-b", run: ACTIONS.bold },
        { key: "Mod-i", run: ACTIONS.italic },
        { key: "Mod-m", run: ACTIONS.math },
        { key: "Mod-Shift-m", run: ACTIONS.mathblock },
        { key: "Mod-u", run: ACTIONS.underline },
        { key: "Mod-k", run: ACTIONS.link },
        { key: "Mod-Enter", run: ACTIONS.newpage },
        ...historyKeymap,
        ...defaultKeymap,
        { key: "Tab", run: (v) => tabKey(v, false), shift: (v) => tabKey(v, true) },
      ]),
      modeComp.of(writeMode),
      spellComp.of([]),
      rsPlugin,
      pageBreaks,
      tabHang,
      autoLabel,
      EditorView.updateListener.of((u) => {
        // Beim Tippen nichts Teures sofort: Seitenhöhen erst in einer kurzen Pause nachmessen (das Messen erzwingt ein Neu-Layout)
        if (u.docChanged) { lastInputAt = performance.now(); clearTimeout(fitTimer); fitTimer = setTimeout(queueFitPages, 350); }
        else if (u.geometryChanged || u.viewportChanged) { if (performance.now() - lastInputAt > 350) queueFitPages(); }
        // Zeichnungen fest auf der Seite: bleiben stehen, während der Text darunter wandert
        if ((u.docChanged || u.geometryChanged || u.viewportChanged) && zeichnen) zeichnen.lage();
        // nach jeder Änderung: der Editor zeichnet Zeilen auch ohne Textänderung neu und nimmt dabei den hängenden Einzug weg
        queueTabs();
        if ((u.docChanged || u.selectionSet) && !autoBusy) lastAuto = null;
        if (u.docChanged || u.selectionSet) queueWc(u.docChanged);
        if (u.docChanged) {
          for (const t of changeTrackers) t.changes = t.changes ? t.changes.compose(u.changes) : u.changes;
          schedulePreview();
          markDirty();
          clearTimeout(sideTimer);
          sideTimer = setTimeout(() => { updateSidebar(); store.set("body", view.state.doc.toString()); }, 400);
        }
      }),
    ],
  }),
});
/* Doppelklick auf Text zeigt den Code dieser Zeile (Wort wird wie gewohnt markiert) */
view.contentDOM.addEventListener("dblclick", (e) => {
  if (app.classList.contains("mode-code") || markMode) return;
  const t = e.target;
  if (!t.isConnected || (t.nodeType === 1 && t.closest("[contenteditable=false]"))) return; // Bausteine regeln das selbst
  const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
  if (pos == null) return;
  const rv = view.state.field(revealField, false);
  if (rv && pos >= rv.from && pos <= rv.to) return;
  revealAt(view, pos, true);
});

/* ------------------------------------------------------------------ */
/* Seitenleiste: Gliederung, Pakete, Hinweise                          */
/* ------------------------------------------------------------------ */
const PKG_RULES = [
  { pkg: "biblatex", get line() { return biberReady ? "\\usepackage{biblatex}" : "\\usepackage[backend=bibtex]{biblatex}"; }, re: /\\(printbibliography|addbibresource)\b/, why: "Literaturverzeichnis (biblatex)" },
  { pkg: "amsmath", re: /\\begin\{(align|gather|multline|alignat)\*?\}|\\(text|dfrac|tfrac|binom|eqref|operatorname)\b|\\begin\{equation\*\}/, why: "Formel-Umgebungen" },
  { pkg: "amssymb", re: /\\(mathbb|mathfrak|therefore|because|varnothing|leqslant|geqslant)\b/, why: "Symbole wie ℝ" },
  { pkg: "graphicx", re: /\\includegraphics|\\TR(hinten|vorne|zeichnungS?)\{/, why: "Bilder" },
  { pkg: "wrapfig", re: /\\begin\{wrapfigure\}/, why: "Text neben Bildern" },
  { pkg: "xcolor", re: /\\(textcolor|color|colorbox|hlc)\b/, why: "Farben" },  { pkg: "ulem", line: "\\usepackage[normalem]{ulem}", re: /\\(sout|uline|uwave|xout)\{/, why: "Durchgestrichen" },
  { pkg: "booktabs", re: /\\(toprule|midrule|bottomrule)\b/, why: "schöne Tabellen" },
  { pkg: "siunitx", re: /\\(SI|si|num|qty|unit)\{/, why: "Einheiten" },
  { pkg: "enumitem", re: /\\begin\{(itemize|enumerate)\}\[/, why: "Listen-Optionen" },
  { pkg: "caption", re: /\\captionof\{/, why: "Bildbeschriftung in Listen" },
  { pkg: "chemfig", re: /\\(chemfig|schemestart|setchemfig|definesubmol)\b/, why: "Strukturformeln" },
  { pkg: "mhchem", line: "\\usepackage[version=4]{mhchem}", re: /\\ce\{/, why: "Chemische Formeln" },
  ...NEUE_PKG_RULES,
  { pkg: "hyperref", line: "\\usepackage[hidelinks]{hyperref}", re: /\\(href|url|autoref)\b/, why: "Links" },
];
const HLC_OLD = "\\newcommand{\\hlc}[2]{{\\setlength{\\fboxsep}{1pt}\\colorbox[HTML]{#1}{\\strut #2}}}";
/* Markieren: Wort für Wort hinterlegt, damit der Text normal umbrechen kann (Formeln bleiben ganz, farbige Lücken dazwischen) */
const HLC_LINE = "\\makeatletter\\newcommand{\\hlc}[2]{\\begingroup\\def\\TR@hlc{#1}\\TR@hlm#2$\\TR@nil$\\TR@hlend\\endgroup}\\def\\TR@nilm{\\TR@nil}"
  + "\\def\\TR@hlm#1$#2$#3\\TR@hlend{\\TR@hlw#1 \\TR@hlend\\def\\TR@tmp{#2}\\ifx\\TR@tmp\\TR@nilm\\else\\TR@hlbox{$#2$}\\TR@hlm#3\\TR@hlend\\fi}"
  + "\\def\\TR@hlbox#1{{\\setlength{\\fboxsep}{0pt}\\colorbox[HTML]{\\TR@hlc}{\\strut#1}}}"
  + "\\def\\TR@hlgap{\\leaders\\hbox{{\\color[HTML]{\\TR@hlc}\\vrule\\@height\\ht\\strutbox\\@depth\\dp\\strutbox}}\\hskip\\fontdimen2\\font\\@plus\\fontdimen3\\font\\@minus\\fontdimen4\\font\\relax}"
  + "\\def\\TR@hlw#1 #2\\TR@hlend{\\if\\relax\\detokenize{#1}\\relax\\else\\TR@hlbox{#1}\\fi\\if\\relax\\detokenize{#2}\\relax\\else\\TR@hlgap\\TR@hlw#2\\TR@hlend\\fi}\\makeatother";
const INDENT_LINE = "\\AtBeginDocument{\\renewcommand{\\indent}{\\ifvmode\\noindent\\fi\\hspace*{1.5em}\\ignorespaces}}";
/* Emojis: im PDF mit der Windows-Emoji-Schrift (schwarz-weiss); fehlt sie, bleibt der Text ohne Fehler */
const EMOJI_RE = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
const isEmoji = (e) => e.codePointAt(0) >= 0x2300 || e.includes("\uFE0F"); // ©, ®, ™, Pfeile usw. bleiben normale Zeichen
function hasEmoji(text) { for (const m of text.matchAll(EMOJI_RE)) if (isEmoji(m[0])) return true; return false; }
function wrapEmoji(text) { return text.replace(EMOJI_RE, (e) => (isEmoji(e) ? `\\TRemoji{${e}}` : e)); }
function unwrapEmoji(text) { return text.replace(/\\TRemoji\{([^{}\\]*)\}/g, "$1"); }
const EMOJI_LINE = "\\makeatletter\\DeclareRobustCommand{\\TRemoji}[1]{{\\suppressfontnotfounderror=1\\font\\TRemojifont=\"Segoe UI Emoji\" at \\f@size pt\\relax\\ifx\\TRemojifont\\nullfont\\else\\TRemojifont\\fi#1}}\\makeatother";
/* Bilder hinter/vor dem Text: Position der Stelle merken (zref-savepos), beim Ausgeben der Seite darüber oder darunter zeichnen (eso-pic) */
const OVERLAY_LINE = "\\usepackage{eso-pic}\\usepackage{zref-savepos}\\makeatletter\\newcounter{TR@ov}"
  + "\\def\\TR@ov#1#2#3#4#5#6{\\stepcounter{TR@ov}\\edef\\TR@n{TRov\\arabic{TR@ov}}\\ifvmode\\else\\par\\fi\\zsavepos{\\TR@n}"
  + "\\edef\\TR@x{\\the\\numexpr\\zposx{\\TR@n}\\ifx l#2\\else\\ifx c#2+\\textwidth/2\\else+\\textwidth\\fi\\fi+\\dimexpr#3cm\\relax\\relax}"
  + "\\edef\\TR@y{\\the\\numexpr\\zposy{\\TR@n}-\\dimexpr#4cm+\\parskip+.3\\baselineskip\\relax\\relax}"
  + "\\edef\\TR@a{\\ifx l#2tl\\else\\ifx c#2t\\else tr\\fi\\fi}"
  + "\\edef\\TR@do{\\expandafter\\noexpand\\csname AddToShipoutPicture#1\\endcsname*{\\noexpand\\setlength\\noexpand\\unitlength{1sp}\\noexpand\\put(\\TR@x,\\TR@y){\\noexpand\\makebox(0,0)[\\TR@a]{\\noexpand\\includegraphics[\\unexpanded{#5}]{\\unexpanded{#6}}}}}}\\TR@do}"
  + "\\newcommand\\TRhinten{\\TR@ov{BG}}\\newcommand\\TRvorne{\\TR@ov{FG}}\\makeatother";
/* Text neben Bildern: wrapfig zählt eine abgesetzte Formel immer als 3 Zeilen und schmälert nach einem Seitenumbruch weiter.
   Nach jeder Formel und jedem Absatz wird nachgemessen, wie weit das Bild noch reicht (auch mehr Zeilen als wrapfig meint,
   sonst läuft der Text in eine lange Bildunterschrift); auf der nächsten Seite endet der Umfluss. */
const WRAP_FIX = "\\makeatletter\\AtBeginDocument{\\@ifpackageloaded{wrapfig}{\\newcount\\TR@wfp\\newdimen\\TR@wfe\\newif\\ifTR@wfo\\let\\TR@wfput\\WF@putfigmaybe\\def\\WF@putfigmaybe{\\ifinner\\global\\TR@wfofalse\\else\\global\\TR@wfotrue\\fi\\TR@wfput}\\let\\TR@wfstart\\WF@startwrapping\\def\\WF@startwrapping{\\TR@wfstart\\ifTR@wfo\\global\\TR@wfp\\c@page\\global\\TR@wfe\\pagetotal\\global\\advance\\TR@wfe\\c@WF@wrappedlines\\baselineskip\\global\\advance\\TR@wfe-\\baselineskip\\fi}\\let\\TR@wfpar\\WF@mypar\\def\\WF@mypar{\\TR@wfpar\\ifTR@wfo\\ifnum\\c@WF@wrappedlines>\\@ne\\TR@wfchk\\fi\\fi}\\def\\TR@wfchk{\\ifnum\\c@page>\\TR@wfp\\TR@wfend\\else\\@tempdima\\TR@wfe\\advance\\@tempdima-\\pagetotal\\advance\\@tempdima\\baselineskip\\advance\\@tempdima-1sp\\@tempcnta\\@tempdima\\divide\\@tempcnta\\baselineskip\\@tempdimb\\pagegoal\\advance\\@tempdimb-\\pagetotal\\@tempcntb\\@tempdimb\\divide\\@tempcntb\\baselineskip\\ifnum\\@tempcntb<\\@tempcnta\\@tempcnta\\@tempcntb\\fi\\ifnum\\@tempcnta<\\@ne\\TR@wfend\\else\\advance\\@tempcnta\\@ne\\global\\c@WF@wrappedlines\\@tempcnta\\fi\\fi}\\def\\TR@wfend{\\global\\c@WF@wrappedlines\\z@\\WF@finale}\\everydisplay\\expandafter{\\the\\everydisplay\\aftergroup\\TR@wfdisp}\\def\\TR@wfdisp{\\ifTR@wfo\\ifnum\\c@WF@wrappedlines>\\@ne\\ifhmode\\par\\edef\\TR@wfps{\\the\\parskip}\\parskip\\z@\\noindent\\parskip\\TR@wfps\\relax\\ifnum\\c@WF@wrappedlines>\\@ne\\ifx\\WF@pspars\\@empty\\global\\@@parshape\\c@WF@wrappedlines\\WF@ps\\WF@noil\\fi\\else\\global\\@@parshape\\z@\\fi\\fi\\fi\\fi}}{}}\\makeatother";
const WRAP_FIX_OLD = WRAP_FIX.replace("\\advance\\@tempcnta\\@ne\\global\\c@WF@wrappedlines\\@tempcnta\\fi\\fi}", "\\advance\\@tempcnta\\@ne\\ifnum\\@tempcnta<\\c@WF@wrappedlines\\global\\c@WF@wrappedlines\\@tempcnta\\fi\\fi\\fi}"); // bis 0.12.x, beim Öffnen weg
/* Pfeile aus der Autokorrektur (→ ← ↔ ⇒ ⇔): die Textschriften kennen sie nicht, darum als Mathe-Zeichen setzen */
const ARROWS = [["2190", "←", "leftarrow"], ["2192", "→", "rightarrow"], ["2194", "↔", "leftrightarrow"], ["21D2", "⇒", "Rightarrow"], ["21D4", "⇔", "Leftrightarrow"]];
const ARROW_LINE = "\\ifdefined\\XeTeXrevision" + ARROWS.map((a) => `\\catcode"${a[0]}=13 `).join("") + ARROWS.map((a) => `\\protected\\def${a[1]}{\\ensuremath{\\${a[2]}}}`).join("")
  + "\\else" + ARROWS.map((a) => `\\DeclareUnicodeCharacter{${a[0]}}{\\ensuremath{\\${a[2]}}}`).join("") + "\\fi % TexRay: Pfeile";
/* Gerade Anführungszeichen: babel (ngerman) macht aus "E ein Ë und aus " z ein ß. Darum ist " im Dokument ein gewöhnliches
   Zeichen und sieht im PDF aus wie im Editor – ausser jemand schreibt wirklich mit den babel-Kürzeln (Gr"o"sse, "`…"', "=). */
const QUOTE_LINE = "\\ifdefined\\AddToHook\\AddToHook{begindocument/before}{\\catcode34=12 }\\AddToHook{begindocument/end}{\\catcode34=12 \\begingroup\\lccode126=34 \\lowercase{\\endgroup\\def~{\\string~}}}\\else\\AtBeginDocument{\\catcode34=12 }\\fi % TexRay: gerade Anf\u00fchrungszeichen";
function geradeQuotes(scan) {
  let t = (scan + "\n\n" + (meta.title || "") + "\n\n" + (meta.author || "")).replace(/\r/g, "")
    .replace(/\\begin\{(verbatim|Verbatim|lstlisting|minted|comment)\*?\}[\s\S]*?\\end\{\1\*?\}/g, " ")
    .replace(/\\(?:verb\*?|lstinline(?:\[[^\]]*\])?)([^a-zA-Z\s{*])[^\n]*?\1/g, " ")
    .replace(/\\(?:lstinline(?:\[[^\]]*\])?|mintinline(?:\[[^\]]*\])?\{[^}]*\})\{[^}]*\}/g, " ")
    .replace(/\\["\\]/g, " "); // \"o ist ein Umlaut-Befehl, kein Anführungszeichen
  if (!t.includes('"')) return false;
  // normale Zitate "…" innerhalb eines Absatzes weglassen; was übrig bleibt, kann ein Kürzel sein
  t = t.replace(/(^|[^\p{L}\p{N}"])"(?![\s`'=~|"-])(?:[^"\n]|\n(?![ \t]*\n))*?(?<!\s)"(?![\p{L}'`])/gmu, "$1 ");
  if (/"[`'=~|-]|\p{L}"\p{L}/u.test(t)) return false;
  // "Ubung am Wortanfang: nur in Texten ohne echte Umlaute ein Kürzel
  return /[äöüÄÖÜß]/.test(t) || !/"[aouAOU]\p{L}/u.test(t);
}
const DISPBREAK_LINE = "\\allowdisplaybreaks[1] % TexRay: Formeln umbrechen";
const MACROS = [
  { name: "Gerade Anführungszeichen", line: QUOTE_LINE, re: { test: geradeQuotes }, def: /% TexRay: gerade Anf|\\shorthandoff\*?\{[^}]*"/, why: "Anführungszeichen wie im Editor" },
  { name: "Pfeile", line: ARROW_LINE, re: /[←→↔⇒⇔]/, def: /% TexRay: Pfeile/, why: "Pfeile im Text" },
  { name: "Zeichnungen", line: ZEICHNUNG_LINE, re: /\\TRzeichnung\{/, def: /\\(newcommand|def|DeclareRobustCommand)\*?\s*\{?\\TRzeichnung\b/, why: "Zeichnungen mit dem Stift" },
  { name: "Tabulator", line: TAB_LINE, re: /\\TRtab/, def: /\\(newcommand|def|DeclareRobustCommand)\*?\s*\{?\\TRtab\b/, why: "Tabulator (Tab-Taste)" },
  { name: "Zeichnungen auf der Seite", line: ZEICHNUNG_S_LINE, re: /\\TRzeichnungS\{/, def: /\\(newcommand|def|DeclareRobustCommand)\*?\s*\{?\\TRzeichnungS\b/, why: "Zeichnungen mit dem Stift" },
  { name: "Bild hinter/vor dem Text", line: OVERLAY_LINE, re: /\\TR(hinten|vorne)\{/, def: /\\newcommand\s*\{?\\TRhinten\b/, why: "Bilder hinter oder vor dem Text" },
  { name: "Emoji", line: EMOJI_LINE, re: { test: hasEmoji }, def: /\\(newcommand|def|DeclareRobustCommand)\s*\{?\\TRemoji\b/, why: "Emojis im PDF" },
  { name: "Textumfluss", line: WRAP_FIX, re: /\\begin\{wrapfigure\}/, def: /\\TR@wfchk\b/, why: "Text neben Bildern" },
  // amsmath bricht align & Co. sonst nie um: ein langer Rechenweg springt als Ganzes auf die nächste Seite und lässt ein Loch.
  // [1] = nur umbrechen, wenn es sein muss.
  { name: "\\allowdisplaybreaks", line: DISPBREAK_LINE, re: /\\begin\{(align|alignat|gather|flalign)\*?\}/, def: /\\allowdisplaybreaks\b/, why: "Lange Rechenwege über mehrere Seiten" },
  { name: "\\hlc", line: HLC_LINE, re: /\\hlc\{/, def: /\\(newcommand|def|renewcommand)\s*\{?\\hlc\b/, why: "Markieren" },
  // \indent wirkt in LaTeX nach Überschriften nicht (der erste Absatz wird dort nie eingerückt). TexRay sorgt dafür, dass \indent immer einrückt.
  { name: "\\indent", line: INDENT_LINE, re: /\\indent(?![a-zA-Z])/, def: /\\(renewcommand|let|def)\s*\{?\\indent\b/, why: "Einzug" },
  ...NEUE_MAKROS,
];
/* Schriften, die auf jedem Windows-PC installiert sind. TexRay liefert sie nicht mit (das erlaubt Microsoft nicht), das PDF nimmt sie
   direkt aus dem Windows-Ordner. Zuerst über die Datei (schnell), sonst über den Namen (durchsucht alle Schriften des PCs);
   «/Windows» ohne Laufwerk, weil XeTeX den Doppelpunkt in «C:» falsch liest. ersatz: für pdfLaTeX, z.B. bei Overleaf.
   Gerade Anführungszeichen: XeTeX macht aus " sonst immer ” → um jedes " herum ist diese Ersetzung ausgeschaltet. */
const WIN_FONTS = {
  mstimes: { name: "Times New Roman", d: ["times.ttf", "timesbd.ttf", "timesi.ttf", "timesbi.ttf"], mathe: "mathptmx", ersatz: "mathptmx", css: "'Times New Roman', Times, serif" },
  msarial: { name: "Arial", d: ["arial.ttf", "arialbd.ttf", "ariali.ttf", "arialbi.ttf"], sans: true, ersatz: "helvet", css: "Arial, Helvetica, sans-serif" },
  mscalibri: { name: "Calibri", d: ["calibri.ttf", "calibrib.ttf", "calibrii.ttf", "calibriz.ttf"], sans: true, ersatz: "helvet", css: "Calibri, Carlito, sans-serif" },
  mscambria: { name: "Cambria", d: ["cambria.ttc", "cambriab.ttf", "cambriai.ttf", "cambriaz.ttf"], ersatz: "charter", css: "Cambria, Georgia, serif" },
  msgeorgia: { name: "Georgia", d: ["georgia.ttf", "georgiab.ttf", "georgiai.ttf", "georgiaz.ttf"], ersatz: "charter", css: "Georgia, serif" },
  msverdana: { name: "Verdana", d: ["verdana.ttf", "verdanab.ttf", "verdanai.ttf", "verdanaz.ttf"], sans: true, ersatz: "helvet", css: "Verdana, sans-serif" },
};
function winFontLine({ name, d, mathe, sans, ersatz }) {
  const setzen = (w) => `\\setmainfont${w}` + (sans ? `\\setsansfont${w}` : "");
  return "\\ifdefined\\XeTeXrevision\\usepackage[no-math]{fontspec}" + (mathe ? `\\usepackage{${mathe}}` : "")
    + `\\IfFileExists{/Windows/Fonts/${d[0]}}{${setzen(`{${d[0]}}[Path=/Windows/Fonts/,BoldFont=${d[1]},ItalicFont=${d[2]},BoldItalicFont=${d[3]}]`)}}`
    + `{\\IfFontExistsTF{${name}}{${setzen(`{${name}}`)}}{}}`
    + "\\makeatletter\\newXeTeXintercharclass\\TR@qk\\XeTeXcharclass34=\\TR@qk\\XeTeXinterchartokenstate=1 \\def\\TR@qa{\\begingroup\\addfontfeatures{Ligatures=TeXReset}}"
    + "\\XeTeXinterchartoks0\\TR@qk={\\TR@qa}\\XeTeXinterchartoks\\e@alloc@intercharclass@top\\TR@qk={\\TR@qa}\\XeTeXinterchartoks\\TR@qk0={\\endgroup}\\XeTeXinterchartoks\\TR@qk\\e@alloc@intercharclass@top={\\endgroup}\\makeatother"
    + `\\else\\usepackage{${ersatz}}${sans ? "\\renewcommand{\\familydefault}{\\sfdefault}" : ""}\\fi % TexRay: Windows-Schrift ${name}`;
}
const PAGE = {
  spacing: { "1.15": ["\\usepackage{setspace}", "\\setstretch{1.15}"], "1.5": ["\\usepackage{setspace}", "\\onehalfspacing"], "2": ["\\usepackage{setspace}", "\\doublespacing"] },
  font: {
    lmodern: ["\\usepackage{lmodern}"],
    times: ["\\usepackage{mathptmx}"],
    palatino: ["\\usepackage{mathpazo}"],
    charter: ["\\usepackage{charter}"],
    bookman: ["\\usepackage{bookman}"],
    newcent: ["\\usepackage{newcent}"],
    utopia: ["\\usepackage{fourier}"],
    libertine: ["\\usepackage{libertine}"],
    garamond: ["\\usepackage{ebgaramond}"],
    sans: ["\\usepackage[scaled]{helvet}", "\\renewcommand{\\familydefault}{\\sfdefault}"],
    avant: ["\\usepackage{avant}", "\\renewcommand{\\familydefault}{\\sfdefault}"],
    cmsans: ["\\renewcommand{\\familydefault}{\\sfdefault}"],
    ...Object.fromEntries(Object.entries(WIN_FONTS).map(([k, f]) => [k, [winFontLine(f)]])),
  },
};
/* Ränder: meta.page.m = { t, b, l, r } in cm, oder nichts = LaTeX-Standard */
const fmtCm = (x) => String(Math.round(x * 100) / 100);
function marginLine(m) {
  if (!m) return null;
  const { t, b, l, r } = m;
  if (t === b && b === l && l === r) return `\\usepackage[margin=${fmtCm(t)}cm]{geometry}`;
  return `\\usepackage[top=${fmtCm(t)}cm,bottom=${fmtCm(b)}cm,left=${fmtCm(l)}cm,right=${fmtCm(r)}cm]{geometry}`;
}
function parseMarginLine(line) {
  let x = /^\\usepackage\[margin=([\d.]+)cm\]\{geometry\}$/.exec(line);
  if (x) { const v = +x[1]; return { t: v, b: v, l: v, r: v }; }
  x = /^\\usepackage\[top=([\d.]+)cm,bottom=([\d.]+)cm,left=([\d.]+)cm,right=([\d.]+)cm\]\{geometry\}$/.exec(line);
  return x ? { t: +x[1], b: +x[2], l: +x[3], r: +x[4] } : null;
}
function pageLines(extraPkgs) {
  const pg = meta.page || {};
  const out = [];
  if (pg.m && !extraPkgs.has("geometry")) out.push(marginLine(pg.m));
  // anderes Papier oder Querformat: geometry sorgt dafür, dass auch die PDF-Seite diese Grösse hat
  else if (!extraPkgs.has("geometry") && (paperKey() !== "a4" || isLandscape())) out.push(marginLine(effectiveMargins()));
  for (const k of ["spacing", "font"]) {
    const lines = PAGE[k][pg[k]];
    if (!lines) continue;
    const pkgs = lines.map(pkgName).filter(Boolean);
    if (pkgs.some((x) => extraPkgs.has(x))) continue;
    out.push(...lines);
  }
  const kf = hfLine(pg.hf, docLang(), extraPkgs);
  if (kf) out.push(kf);
  return out;
}
/* Schriftgrösse: meta.page.fs (pt). 10/11/12 über die Klasse, andere über scrextend, KOMA über fontsize= */
const STD_SIZES = [10, 11, 12];
const isKoma = () => /^scr/.test(meta.cls || "");
function docFs() { return (meta.page && meta.page.fs) || (isKoma() ? 11 : 10); }
function stripSizeOpts(opts) { return (opts || "").split(",").map((x) => x.trim()).filter((x) => x && !/^\d+(\.\d+)?pt$/.test(x) && !/^fontsize=/.test(x)); }
function sizeFromOpts(opts) { const m = /(?:^|,)\s*(?:fontsize=)?(\d+(?:\.\d+)?)pt\s*(?:,|$)/.exec(opts || ""); return m ? +m[1] : null; }
/* Papierformat: meta.page.paper / meta.page.landscape (ältere Dokumente: aus den Klassenoptionen) */
const PAPERS = { a4: { w: 21, h: 29.7 }, a5: { w: 14.8, h: 21 }, b5: { w: 17.6, h: 25 }, letter: { w: 21.59, h: 27.94 }, legal: { w: 21.59, h: 35.56 } };
function paperKey() {
  const pg = meta.page || {};
  if (pg.paper && PAPERS[pg.paper]) return pg.paper;
  const m = /(?:^|,)\s*(?:paper=)?(a4|a5|b5|letter|legal)(?:paper)?\s*(?:,|$)/.exec(meta.clsOpts || "");
  return m ? m[1] : "a4";
}
function isLandscape() {
  const pg = meta.page || {};
  return pg.landscape != null ? !!pg.landscape : /(?:^|,)\s*(?:paper=)?landscape\s*(?:,|$)/.test(meta.clsOpts || "");
}
function paperDims() { const p = PAPERS[paperKey()]; return isLandscape() ? { w: p.h, h: p.w } : p; }
function classOptsAndSizeLine() {
  const opts = stripSizeOpts(meta.clsOpts).filter((x) => !/^(paper=)?((a4|a5|b5|letter|legal)(paper)?|landscape)$/.test(x));
  if (isKoma()) { opts.push("paper=" + paperKey()); if (isLandscape()) opts.push("paper=landscape"); }
  else { opts.push(paperKey() + "paper"); if (isLandscape()) opts.push("landscape"); }
  const fs = docFs();
  let sizeLine = null;
  if (isKoma()) { if (fs !== 11) opts.unshift(`fontsize=${fs}pt`); }
  else if (STD_SIZES.includes(fs)) { if (fs !== 10) opts.unshift(`${fs}pt`); }
  else sizeLine = `\\usepackage[fontsize=${fs}pt]{scrextend}`;
  for (const o of klassenOptionen(einst())) if (!opts.includes(o)) opts.push(o);
  return { opts: opts.join(","), sizeLine };
}
/* Einstellungen aus Layout/Dokument (dokeinstellungen.js), fehlende Werte = Standard */
const einst = () => ({ ...STANDARD_EINST, ...(meta.ein || {}) });
const BABEL = { de: "\\usepackage[ngerman]{babel}", "de-CH": "\\usepackage[nswissgerman]{babel}", en: "\\usepackage[english]{babel}" };
/* Dokumentsprache genau (Deutsch (Schweiz) zählt sonst überall als Deutsch) */
const langKey = () => (meta.lang === "en" ? "en" : meta.lang === "de-CH" ? "de-CH" : "de");
/* Tectonic ist XeTeX: dort wirkt inputenc nicht, und T1-Schriften kennen „ “ – … € nicht bzw. zeigen ß/« falsch.
   Diese Zeile übersetzt die Zeichen wie pdfLaTeX (auch in \label und PDF-Lesezeichen); unter pdfLaTeX passiert nichts.
   Während \begin{document} (Hooks der Pakete) sind die Zeichen wieder normal: siunitx erzeugt dort z.B. ° mit dem
   aktuellen catcode und liefe sonst in eine Endlosschleife (\textdegree, TS1 noch nicht geladen).
   siunitx setzt µ (\micro) unter XeTeX als Zeichen in die T1-Schrift, dort steht an dieser Stelle «ţ» → \textmu verwenden. */
const UNI_XE_HEAD = "\\ifdefined\\XeTeXrevision\\makeatletter\\begingroup\\catcode`\\~=13\\gdef\\TR@one#1#2#3{#1}\\gdef\\TR@two#1#2#3{#2}\\gdef\\TR@three#1#2#3{#3}\\gdef\\TR@uc{\\ifincsname\\expandafter\\TR@two\\else\\expandafter\\TR@ucb\\fi}\\gdef\\TR@ucb{\\ifx\\protect\\@typeset@protect\\expandafter\\TR@one\\else\\expandafter\\TR@three\\fi}\\def\\DeclareUnicodeCharacter#1#2{\\begingroup\\lccode`\\~=\"#1\\relax\\lccode`\\!=\"#1\\relax\\lowercase{\\endgroup\\def\\TR@a{~}\\def\\TR@n{!}}\\expandafter\\xdef\\TR@a{\\noexpand\\TR@uc{\\unexpanded{#2}}{\\TR@n}{\\unexpanded\\expandafter{\\expandafter\\noexpand\\TR@a}}}\\global\\catcode\"#1=13\\relax";
const UNI_XE_TAIL = " % TexRay: Umlaute, \u201eAnf\u00fchrungszeichen\u201c, \u2013, \u20ac usw. mit T1-Schriften";
const UNI_XE_15 = UNI_XE_HEAD + "\\xdef\\TR@ucl{\\unexpanded\\expandafter{\\TR@ucl}\\noexpand\\TR@ucc{\"#1}}}\\gdef\\TR@ucl{}\\input{t1enc.dfu}\\input{ts1enc.dfu}\\DeclareUnicodeCharacter{2026}{\\textellipsis}\\endgroup"
  + "\\gdef\\TR@ucXII#1{\\global\\catcode#1=12\\relax}\\gdef\\TR@ucXIII#1{\\global\\catcode#1=13\\relax}"
  + "\\ifdefined\\AddToHook\\AddToHook{begindocument/before}{\\let\\TR@ucc\\TR@ucXII\\TR@ucl}\\AddToHook{begindocument/end}{\\let\\TR@ucc\\TR@ucXIII\\TR@ucl\\@ifpackageloaded{siunitx}{\\DeclareSIPrefix\\micro{\\mbox{\\textmu}}{-6}}{}}\\fi\\makeatother\\fi" + UNI_XE_TAIL;
/* \textellipsis setzt auch nach dem letzten Punkt einen Abstand: «[…]» stand schief in der Klammer */
const UNI_XE = UNI_XE_15.replace("{2026}{\\textellipsis}", "{2026}{.\\kern\\fontdimen3\\font.\\kern\\fontdimen3\\font.}");
const UNI_XE_MID = UNI_XE_15.replace("\\@ifpackageloaded{siunitx}{\\DeclareSIPrefix\\micro{\\mbox{\\textmu}}{-6}}{}", ""); // kurz im Test (ohne µ-Korrektur)
const UNI_XE_OLD = UNI_XE_HEAD + "}\\input{t1enc.dfu}\\input{ts1enc.dfu}\\DeclareUnicodeCharacter{2026}{\\textellipsis}\\endgroup\\makeatother\\fi" + UNI_XE_TAIL; // bis 0.12.x: beim Öffnen ebenfalls entfernen
function basePkgs() {
  return [
    { line: "\\usepackage[utf8]{inputenc}", why: "Umlaute" },
    { line: "\\usepackage[T1]{fontenc}", why: "Schrift" },
    { line: BABEL[langKey()], why: docLang() === "en" ? "Englisch" : langKey() === "de-CH" ? "Deutsch (Schweiz)" : "Deutsch" },
  ];
}

function lineOf(pos) { return view.state.doc.lineAt(Math.min(pos, view.state.doc.length)).number; }

function analyse() {
  const text = maskVerbatim(view.state.doc.toString());
  const noComments = text.replace(/(^|[^\\])%.*$/gm, "$1");
  const hints = [];
  const { errs } = findMath(text);
  hints.push(...errs.map((e) => ({ ...e, level: "error" })));
  hints.push(...lastMathErrors.map((e) => ({ ...e, level: "error" })));

  // Klammern
  const stack = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") { i++; continue; }
    if (c === "%") { const nl = text.indexOf("\n", i); if (nl < 0) break; i = nl; continue; }
    if (c === "{") stack.push(i);
    else if (c === "}") { if (!stack.length) hints.push({ pos: i, msg: tr("Schliessende Klammer } ohne öffnende"), level: "error" }); else stack.pop(); }
  }
  for (const p of stack) hints.push({ pos: p, msg: tr("Klammer { wird nicht geschlossen"), level: "error" });

  // Umgebungen
  const envs = [];
  for (const m of noComments.matchAll(/\\(begin|end)\{([^}]*)\}/g)) {
    if (m[1] === "begin") envs.push({ env: m[2], pos: m.index });
    else {
      const top = envs.pop();
      if (!top) hints.push({ pos: m.index, msg: tr("\\end{{0}} ohne passendes \\begin", m[2]), level: "error" });
      else if (top.env !== m[2]) hints.push({ pos: m.index, msg: tr("\\end{{0}} passt nicht zu \\begin{{1}}", m[2], top.env), level: "error" });
    }
  }
  for (const e of envs) hints.push({ pos: e.pos, msg: tr("\\begin{{0}} wird nicht beendet", e.env), level: "error" });

  // Verweise
  const labels = new Set([...noComments.matchAll(/\\label\{([^}]*)\}/g)].map((m) => m[1]));
  const other = new Map(projectKeys.filter((k) => k.kind === "label").map((k) => [k.key, k]));
  for (const m of noComments.matchAll(/\\(?:ref|eqref|autoref|cref|Cref|pageref)\{([^}]*)\}/g)) {
    if (labels.has(m[1])) continue;
    const o = other.get(m[1]);
    if (!o) hints.push({ pos: m.index, msg: tr("Verweis auf unbekanntes Label „{0}“", m[1]), level: "warn" });
    else if (!includedHere(o, noComments)) hints.push({ pos: m.index, msg: tr("„{0}“ steht in {1} – diese Datei ist nicht eingebunden (\\input fehlt)", m[1], o.rel), level: "warn" });
  }
  // Literatur
  const cites = citeKeys(noComments);
  if (cites.size) for (const m of noComments.matchAll(CITE_RE)) for (const k of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
    const c = cites.get(k);
    if (!c) hints.push({ pos: m.index, msg: tr("Unbekannte Literaturangabe „{0}“", k), level: "warn" });
    else if (!includedHere(c, noComments)) hints.push({ pos: m.index, msg: tr("„{0}“ steht in {1} – diese Datei ist nicht eingebunden", k, c.rel), level: "warn" });
  }

  hints.push(...compileHints);

  const seen = new Set();
  const uniq = hints.filter((h) => { const k = h.pos + h.msg; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.pos - b.pos);

  // Zitate ohne Literaturverzeichnis
  const allText = noComments + "\n" + projectText;
  const firstCite = CITE_RE.exec(noComments); CITE_RE.lastIndex = 0;
  if (firstCite && !/\\bibliography\{|\\printbibliography|\\begin\{thebibliography\}/.test(allText))
    uniq.push({ pos: firstCite.index, msg: tr("Zitate ohne Literaturverzeichnis: füge \\bibliography{datei} (für eine .bib-Datei) oder \\printbibliography ein"), level: "warn" });

  // Literatur in einer .tex-Datei statt in einer .bib-Datei?
  if (/\\printbibliography/.test(noComments)) for (const f of projectTexFiles) {
    if (/^\s*@[A-Za-z]+\s*[{(]/m.test(f.text))
      uniq.push({ pos: noComments.indexOf("\\printbibliography"), msg: tr("{0} enthält BibTeX-Einträge – biblatex liest sie nur aus einer .bib-Datei. Benenne sie im Dateibaum um (Rechtsklick → Umbenennen) in {1}", f.rel, f.rel.replace(/\.tex$/i, ".bib")), level: "warn" });
    else if (/\\begin\{thebibliography\}/.test(f.text))
      uniq.push({ pos: noComments.indexOf("\\printbibliography"), msg: tr("{0} enthält ein fertiges Literaturverzeichnis (thebibliography) – schreibe dort statt \\printbibliography einfach \\input{{1}}", f.rel, f.rel.replace(/\.tex$/i, "")), level: "warn" });
  }
  if (/\\printbibliography/.test(noComments) && !/\\addbibresource/.test(allText + "\n" + (meta.extra || "")) && (!invoke || !projectBibs.length))
    uniq.push({ pos: noComments.indexOf("\\printbibliography"), msg: tr("Keine Literaturdatei: lade eine .bib-Datei ins Projekt hoch (TexRay bindet sie automatisch ein) oder schreibe \\addbibresource{datei.bib}"), level: "warn" });
  if (invoke && !biberReady && /\\printbibliography/.test(noComments))
    uniq.push({ pos: noComments.indexOf("\\printbibliography"), msg: tr("biblatex braucht das Programm Biber – klicke auf „PDF erstellen“, um es einmalig einzurichten"), level: "warn" });

  const scan = noComments + "\n" + (meta.extra || "").replace(/(^|[^\\])%.*$/gm, "$1") + "\n" + projectText;
  const pkgs = PKG_RULES.filter((r) => r.re.test(scan));
  const macros = MACROS.filter((mc) => mc.re.test(scan));
  return { hints: uniq, pkgs, macros };
}

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

function goTo(pos) { view.dispatch({ selection: { anchor: pos }, scrollIntoView: true }); view.focus(); }

function updateSidebar() {
  spellSync();
  const heads = collectHeadings(view.state.doc);
  const ol = document.getElementById("outline");
  ol.replaceChildren();
  if (!heads.length) ol.appendChild(el("li", "empty", tr("Noch keine Abschnitte")));
  for (const h of heads) {
    const li = el("li", "ol-l" + h.lvl);
    li.appendChild(el("span", "ol-num", h.num));
    li.appendChild(el("span", "ol-title", plainTitle(h.title) || tr("(leer)")));
    li.onclick = () => goTo(h.close);
    ol.appendChild(li);
  }

  const { hints, pkgs, macros } = analyse();
  currentMacros = macros;
  const pl = document.getElementById("pkgs");
  pl.replaceChildren();
  for (const b of basePkgs()) { const li = el("li", "base"); li.appendChild(el("code", "", b.line.match(/\{(.*)\}/)[1])); li.appendChild(el("span", "why", tr(b.why))); pl.appendChild(li); }
  for (const p of pkgs) { const li = el("li", "auto"); li.appendChild(el("code", "", p.pkg)); li.appendChild(el("span", "why", tr(p.why))); pl.appendChild(li); }
  for (const mc of macros) { const li = el("li", "auto"); li.appendChild(el("code", "", mc.name)); li.appendChild(el("span", "why", tr(mc.why))); pl.appendChild(li); }
  const seenPg = new Set();
  for (const line of pageLines(new Set())) { const n = pkgName(line); if (!n || seenPg.has(n)) continue; seenPg.add(n); const li = el("li", "auto"); li.appendChild(el("code", "", n)); li.appendChild(el("span", "why", tr("Seite"))); pl.appendChild(li); }

  renderOwnPkgs(pkgs);

  const hl = document.getElementById("hints");
  hl.replaceChildren();
  document.getElementById("hint-count").textContent = hints.length ? String(hints.length) : "";
  if (!hints.length) hl.appendChild(el("li", "ok", tr("Alles in Ordnung")));
  for (const h of hints) {
    const li = el("li", h.level);
    li.appendChild(el("span", "hl-line", tr("Zeile {0}", lineOf(h.pos))));
    li.appendChild(el("span", "hl-msg", h.msg));
    li.onclick = () => revealAt(view, Math.min(h.pos, view.state.doc.length)); // Hinweis: Code an der Stelle zeigen
    hl.appendChild(li);
  }
  // Letzter PDF-Lauf mit Fehlern: Fehlerbericht mit einem Klick anbieten
  if (bericht && lastCompile && !lastCompile.ok && hints.some((h) => h.level === "error")) {
    const li = el("li", "hl-report");
    const b = el("button", "rd-btn rp-btn", tr("Kommst du nicht weiter? Fehler melden …"));
    b.onclick = (e) => { e.stopPropagation(); bericht.open(); };
    li.appendChild(b);
    hl.appendChild(li);
  }
  currentPkgs = pkgs;
}
let currentPkgs = [];
let compileHints = [];
let currentMacros = [];

/* ------------------------------------------------------------------ */
/* Eigene Pakete: \usepackage-Zeilen in meta.extra                     */
/* ------------------------------------------------------------------ */
const USEPKG_LINE = /^\s*\\usepackage(?:\[([^\]]*)\])?\{([^}]*)\}\s*(?:%.*)?$/;
function ownPkgLines() {
  return (meta.extra || "").split("\n").map((l, i) => ({ i, m: USEPKG_LINE.exec(l) })).filter((x) => x.m)
    .map((x) => ({ i: x.i, opts: (x.m[1] || "").trim(), names: x.m[2].split(",").map((s) => s.trim()).filter(Boolean) }));
}
function setExtra(text) {
  meta.extra = text.replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "");
  store.set("meta", meta); fillMetaInputs(); markDirty(); updateSidebar(); schedulePreview();
  view.dispatch({ effects: refresh.of(null) });
}
function renderOwnPkgs(auto) {
  const ul = document.getElementById("own-pkgs");
  if (!ul) return;
  ul.replaceChildren();
  const own = ownPkgLines();
  if (!own.length) ul.appendChild(el("li", "none", tr("Noch keine – unten hinzufügen.")));
  for (const p of own) {
    const li = el("li");
    li.appendChild(el("code", "", p.names.join(", ")));
    if (p.opts) li.appendChild(el("span", "opts", "[" + p.opts + "]"));
    const rm = el("button", "rm", "×"); rm.title = tr("Entfernen");
    rm.onclick = (e) => {
      e.stopPropagation();
      const lines = (meta.extra || "").split("\n"); lines.splice(p.i, 1); setExtra(lines.join("\n"));
    };
    li.appendChild(rm); ul.appendChild(li);
  }
}
/* Paket-Auswahl: Dropdown mit Gruppen und Beschreibung, Varianten in verständlichen Worten */
const L2 = (o) => (getLang() === "de" ? o.de : o.en || o.de);
function includedPkgs() {
  return new Set([...ownPkgLines().flatMap((p) => p.names), ...basePkgs().map((b) => pkgName(b.line)), ...currentPkgs.map((p) => p.pkg)]);
}
/* Paket-Auswahl: Liste mit Häkchen (mehrere gleichzeitig), Varianten in verständlichen Worten */
const pkgChecked = new Map(); // Name → gewählte Variante (Optionen)
function fillPkgPick() {
  const list = document.getElementById("pkg-list");
  if (!list) return;
  const have = includedPkgs(), ready = prepReady(), y = list.scrollTop;
  for (const n of [...pkgChecked.keys()]) if (have.has(n)) pkgChecked.delete(n);
  list.replaceChildren();
  for (const g of PKG_CATALOG) {
    list.appendChild(el("div", "pkg-group", L2(g.group)));
    for (const it of g.items) {
      const done = have.has(it.name), on = pkgChecked.has(it.name);
      const row = el("label", "pkg-item" + (done ? " done" : "") + (on ? " on" : ""));
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = done || on; cb.disabled = done; cb.dataset.pkg = it.name;
      row.appendChild(cb);
      const txt = el("span", "pkg-txt");
      txt.appendChild(el("code", "", it.name));
      txt.appendChild(el("span", "pkg-d", L2(it)));
      if (done) txt.appendChild(el("span", "pkg-have", tr("Schon eingebunden")));
      else if (pkgIsReady(it.name, ready)) txt.appendChild(el("span", "pkg-have pkg-inst", tr("Installiert")));
      row.appendChild(txt);
      if (done) row.title = tr("Schon eingebunden");
      cb.addEventListener("change", () => {
        if (cb.checked) pkgChecked.set(it.name, it.variants ? it.variants[0].opts : ""); else pkgChecked.delete(it.name);
        fillPkgPick();
      });
      list.appendChild(row);
      if (on && it.variants) {
        const vr = el("div", "pkg-var");
        vr.appendChild(el("span", "", tr("Variante")));
        const vs = document.createElement("select");
        for (const va of it.variants) vs.appendChild(new Option(L2(va), va.opts));
        vs.value = pkgChecked.get(it.name);
        vs.addEventListener("change", () => pkgChecked.set(it.name, vs.value));
        vr.appendChild(vs); list.appendChild(vr);
      }
    }
  }
  list.scrollTop = y;
  pkgPickChanged();
}
function pkgOpen() { // Pakete aus der Liste, die dieses Dokument noch nicht einbindet (installiert oder nicht)
  const have = includedPkgs();
  return PKG_CATALOG.flatMap((g) => g.items).filter((it) => !have.has(it.name));
}
function pkgPickChanged() {
  const open = pkgOpen(), n = pkgChecked.size + (document.getElementById("pkg-name").value.trim() ? 1 : 0);
  const all = open.length > 0 && open.every((it) => pkgChecked.has(it.name));
  const btn = document.getElementById("pkg-all");
  btn.textContent = all ? tr("Alle abwählen") : tr("Alle auswählen");
  btn.disabled = !open.length;
  document.getElementById("pkg-count").textContent = n ? tr("{0} ausgewählt", n) : "";
  const add = document.getElementById("pkg-add");
  add.disabled = !n;
  add.textContent = n > 1 ? tr("{0} Pakete hinzufügen und laden", n) : tr("Hinzufügen und laden");
  document.getElementById("pkg-msg").textContent = "";
}
function togglePkgAll() {
  const open = pkgOpen();
  if (open.every((it) => pkgChecked.has(it.name))) pkgChecked.clear();
  else for (const it of open) if (!pkgChecked.has(it.name)) pkgChecked.set(it.name, it.variants ? it.variants[0].opts : "");
  fillPkgPick();
}
function addOwnPkg() {
  const nameEl = document.getElementById("pkg-name"), optsEl = document.getElementById("pkg-opts"), msg = document.getElementById("pkg-msg");
  const other = nameEl.value.trim().replace(/^\\usepackage(\[[^\]]*\])?\{|\}$/g, "");
  const otherOpts = optsEl.value.trim().replace(/^\[|\]$/g, "");
  msg.textContent = "";
  const have = new Set([...ownPkgLines().flatMap((p) => p.names), ...basePkgs().map((b) => pkgName(b.line))]);
  const add = []; // {names, opts}
  for (const [n, o] of pkgChecked) if (!have.has(n)) add.push({ names: [n], opts: o || "" });
  if (other) {
    if (!/^[A-Za-z0-9_.\-]+(\s*,\s*[A-Za-z0-9_.\-]+)*$/.test(other)) { msg.textContent = tr("Ungültiger Paketname"); nameEl.focus(); return; }
    if (/[\]\n{}]/.test(otherOpts)) { msg.textContent = tr("Die Optionen dürfen keine Klammern enthalten"); optsEl.focus(); return; }
    const names = other.split(",").map((s) => s.trim());
    const dup = names.find((n) => have.has(n) || pkgChecked.has(n));
    if (dup) { msg.textContent = tr("„{0}“ ist schon eingebunden", dup); return; }
    add.push({ names, opts: otherOpts, custom: true });
  }
  if (!add.length) { msg.textContent = tr("Bitte zuerst ein Paket auswählen"); return; }
  const lines = (meta.extra || "").split("\n").filter((l, i, a) => l.trim() || i < a.length - 1);
  let at = -1; lines.forEach((l, i) => { if (USEPKG_LINE.test(l)) at = i; });
  const jobs = [];
  const ready = prepReady();
  for (const a of add) {
    const line = `\\usepackage${a.opts ? `[${a.opts}]` : ""}{${a.names.join(",")}}`;
    lines.splice(++at, 0, line);
    // schon installiert (mit diesen Einstellungen geprüft, oder schon einmal ohne Fehler im PDF) → nicht nochmals prüfen
    for (const n of a.names) {
      const known = a.custom ? ready.has(n + "[" + (a.opts || "") + "]") || (!a.opts && pkgIsReady(n, ready)) : pkgIsReady(n, ready);
      if (!known) jobs.push({ name: n, opts: a.opts, line });
    }
  }
  setExtra(lines.join("\n").replace(/^\n+|\n+$/g, ""));
  nameEl.value = ""; optsEl.value = ""; document.getElementById("pkg-adv").open = false;
  pkgChecked.clear();
  fillPkgPick();
  closeMenus();
  if (jobs.length) preparePkgs(jobs, { title: jobs.length > 1 ? tr("Pakete werden geladen") : tr("Paket wird geladen"), modal: true, offerRemove: true });
  else status(add.length > 1 ? tr("{0} Pakete eingebunden – waren schon installiert", add.length) : tr("Paket eingebunden – war schon installiert"), "ok");
}
document.getElementById("pkg-add").addEventListener("click", addOwnPkg);
document.getElementById("pkg-all").addEventListener("click", (e) => { e.preventDefault(); togglePkgAll(); });
document.getElementById("pkg-name").addEventListener("input", pkgPickChanged);
for (const id of ["pkg-name", "pkg-opts"]) document.getElementById(id).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addOwnPkg(); } });
document.querySelector('[data-menu="m-pkgs"]')?.addEventListener("click", () => fillPkgPick());
{
  const rb = document.getElementById("btn-ref"), rm = document.getElementById("m-ref");
  rb.addEventListener("mousedown", () => (rb._was = !rm.hidden), true);
  rb.addEventListener("click", () => { if (rb._was) closeMenus(); else showRefMenu(rb); });
}

/* ------------------------------------------------------------------ */
/* Pakete laden: Fenster mit Status je Paket (lädt … / fertig / Fehler) */
/* ------------------------------------------------------------------ */
const PREP_HEAD = "\\documentclass{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n";
const prepReady = () => new Set(store.get("pkgReady", []));
function markReady(...keys) { const s = prepReady(); for (const k of keys) { s.delete(k); s.add(k); } store.set("pkgReady", [...s].slice(-400)); }
/* Ist ein Paket schon auf diesem Computer (heruntergeladen)? – egal mit welchen Optionen */
function pkgIsReady(name, ready = prepReady()) {
  for (const k of ready) if (k === "pkg:" + name || k.startsWith(name + "[")) return true;
  return false;
}
/* Nach einem erfolgreichen PDF: alle Pakete dieses Dokuments sind offensichtlich vorhanden */
function markDocPkgsReady(tex) {
  const names = [...tex.matchAll(/\\usepackage(?:\[[^\]]*\])?\{([^}]*)\}/g)].flatMap((m) => m[1].split(",").map((x) => x.trim())).filter(Boolean);
  if (names.length) markReady(...names.map((n) => "pkg:" + n));
}
function pkgTex(name, opts) {
  // minted braucht ein externes Programm (-shell-escape) – TexRay ersetzt es beim Erstellen durch listings, darum hier genauso testen
  if (name === "minted") return PREP_HEAD + mintedShim("\\begin{minted}{python}") + "\n\\begin{document}\n\\begin{minted}{python}\nx = 1\n\\end{minted}\n\\end{document}\n";
  if (name === "biblatex") opts = [opts.replace(/(^|,)\s*backend=[^,]*/g, ""), "backend=bibtex"].filter(Boolean).join(",").replace(/^,/, "");
  return PREP_HEAD + `\\usepackage${opts ? `[${opts}]` : ""}{${name}}\n\\begin{document}\nTest\n\\end{document}\n`;
}
/* Tectonic-Meldungen in verständliche Worte */
function prepError(err, job) {
  const e = err || "";
  let m = /File [`'"]?([^`'"]+?)\.(sty|cls)['"]? not found/.exec(e);
  if (m) return tr("Das Paket „{0}“ gibt es nicht – Tippfehler im Namen?", m[1]);
  m = /Unknown option [`'"]?([^`'"]+)['"]? for package [`'"]?([^`'"]+)/.exec(e);
  if (m) return tr("Die Einstellung „{0}“ kennt das Paket „{1}“ nicht.", m[1], m[2]);
  if (/Option clash/.test(e)) return tr("Das Paket ist schon mit anderen Einstellungen eingebunden.");
  if (/(connect|network|dns|resolve|timed out|request|download).*(fail|error)|failed to (fetch|connect|download)/i.test(e)) return tr("Keine Verbindung zum Paket-Archiv – bist du online?");
  if (e === "TECTONIC_MISSING") return tr("Tectonic wurde nicht gefunden. Führe setup.bat erneut aus.");
  return tr("LaTeX meldet: {0}", e.replace(/^!\s*/, "").replace(/^error:\s*/, ""));
}
function prepLineText(line) {
  const d = /downloading\s+(.+?)\s*$/.exec(line);
  if (d) return tr("lädt {0}", d[1].replace(/^.*[\\/]/, ""));
  if (/^note: connecting|bundle/.test(line)) return tr("verbindet mit dem Paket-Archiv …");
  if (/Running (TeX|xdvipdfmx)|^Rerun/i.test(line)) return tr("prüft …");
  return null;
}
let prepBusy = Promise.resolve();
function preparePkgs(jobs, { title, modal = true, offerRemove = false, onDone } = {}) {
  prepBusy = prepBusy.then(() => runPrep(jobs, { title, modal, offerRemove, onDone })).catch(() => {});
  return prepBusy;
}
async function runPrep(jobs, { title, modal, offerRemove, onDone }) {
  if (!invoke || !jobs.length) return;
  const box = document.getElementById("pkgload"), list = box.querySelector(".pl-list"), sum = box.querySelector(".pl-sum"), ok = box.querySelector(".pl-done");
  box.querySelector(".pl-title").textContent = title;
  box.classList.toggle("pl-corner", !modal);
  box.classList.remove("pl-mini");
  list.replaceChildren(); ok.hidden = true; box.hidden = false;
  sum.textContent = tr("{0} von {1}", 0, jobs.length);
  const rows = jobs.map((j) => {
    const li = el("li", "pl-row pl-wait");
    li.appendChild(el("span", "pl-ico"));
    const main = el("div", "pl-main");
    main.appendChild(el("div", j.label ? "pl-name pl-label" : "pl-name", j.label || j.name + (j.opts ? ` [${j.opts}]` : "")));
    main.appendChild(el("div", "pl-status", tr("wartet …")));
    li.appendChild(main);
    li.appendChild(el("span", "pl-time", ""));
    list.appendChild(li);
    return li;
  });
  let current = null;
  const unlisten = T.event && T.event.listen ? await T.event.listen("pkg-progress", (ev) => {
    const p = ev.payload || {};
    if (!current || p.id !== current.id) return;
    const t = prepLineText(p.line || "");
    if (t) current.row.querySelector(".pl-status").textContent = t;
    if (/downloading/.test(p.line || "")) current.n++;
  }) : null;
  let done = 0, failed = 0;
  try {
    for (let k = 0; k < jobs.length; k++) {
      const j = jobs[k], row = rows[k];
      row.className = "pl-row pl-run";
      row.scrollIntoView({ block: "nearest" });
      row.querySelector(".pl-status").textContent = tr("startet …");
      const id = "p" + Date.now().toString(36) + k;
      current = { id, row, n: 0 };
      const t0 = Date.now();
      const tick = setInterval(() => { row.querySelector(".pl-time").textContent = Math.round((Date.now() - t0) / 1000) + " s"; }, 500);
      let r;
      try { r = await invoke("prepare_packages", { id, tex: j.tex || pkgTex(j.name, j.opts || "") }); }
      catch (e) { r = { ok: false, error: String(e), log: String(e), secs: (Date.now() - t0) / 1000, downloads: 0 }; }
      clearInterval(tick);
      row.querySelector(".pl-time").textContent = (Math.round(r.secs * 10) / 10) + " s";
      const st = row.querySelector(".pl-status");
      if (r.ok) {
        row.className = "pl-row pl-ok";
        st.textContent = r.downloads ? tr("fertig – {0} Dateien heruntergeladen", r.downloads) : tr("fertig – war schon bereit");
        markReady(j.key || j.name + "[" + (j.opts || "") + "]");
      } else {
        failed++;
        row.className = "pl-row pl-err";
        st.textContent = prepError(r.error, j);
        const det = document.createElement("details"); det.className = "pl-log";
        const su = document.createElement("summary"); su.textContent = tr("Details"); det.appendChild(su);
        det.appendChild(el("pre", "", r.log || r.error || ""));
        row.querySelector(".pl-main").appendChild(det);
        if (offerRemove && j.line) {
          const rm = el("button", "pl-rm", tr("Wieder entfernen"));
          rm.onclick = () => { const lines = (meta.extra || "").split("\n"); const i = lines.findIndex((l) => l.trim() === j.line); if (i >= 0) { lines.splice(i, 1); setExtra(lines.join("\n")); } rm.disabled = true; rm.textContent = tr("Entfernt"); };
          row.querySelector(".pl-main").appendChild(rm);
        }
      }
      done++;
      sum.textContent = tr("{0} von {1}", done, jobs.length) + (failed ? " · " + tr("{0} mit Fehler", failed) : "");
    }
  } finally { if (unlisten) unlisten(); }
  sum.textContent = failed ? tr("Fertig – {0} mit Fehler", failed) : tr("Alles bereit ✓");
  ok.hidden = false;
  if (onDone) onDone(failed === 0);
  if (!failed && !modal) setTimeout(() => { if (!box.matches(":hover")) box.hidden = true; }, 4000);
  if (!failed && modal) setTimeout(() => { box.hidden = true; }, 1600);
}
document.querySelector("#pkgload .pl-done").addEventListener("click", () => { document.getElementById("pkgload").hidden = true; });
document.querySelector("#pkgload .pl-min").addEventListener("click", () => { const b = document.getElementById("pkgload"); b.classList.add("pl-corner"); b.classList.toggle("pl-mini"); });

/* Beim ersten Start: alle Pakete, die TexRay automatisch einbindet, im Hintergrund herunterladen */
const WARM_VERSION = 3;
const WARM_FONTS = [["mathptmx", "Times"], ["mathpazo", "Palatino"], ["charter", "Charter"], ["bookman", "Bookman"], ["newcent", "New Century Schoolbook"], ["fourier", "Utopia"], ["libertine", "Linux Libertine"], ["ebgaramond", "EB Garamond"], ["helvet", "Helvetica"], ["avant", "Avant Garde"]];
function warmJobs() {
  const body = "\\begin{document}\n\\section{Test}\nÄÖÜ äöü ß « » \\textbf{fett} \\emph{kursiv} $x^2+\\alpha$ \\[\\int_0^1 x\\,dx\\]\n\\end{document}\n";
  const core = ["\\usepackage[english,ngerman]{babel}", "\\usepackage{lmodern}", "\\usepackage{amsmath}", "\\usepackage{amssymb}", "\\usepackage{graphicx}", "\\usepackage[table]{xcolor}", "\\usepackage[normalem]{ulem}", "\\usepackage{booktabs}", "\\usepackage{siunitx}", "\\usepackage{enumitem}", "\\usepackage{caption}", "\\usepackage{geometry}", "\\usepackage{setspace}", "\\usepackage{listings}", "\\usepackage[hidelinks]{hyperref}"].join("\n");
  return [
    { key: "warm:basis", label: tr("Grundpakete (Formeln, Bilder, Tabellen, Links)"), tex: PREP_HEAD + core + "\n" + body },
    { key: "warm:chemie", label: tr("Chemie (chemfig, mhchem)"), tex: PREP_HEAD + "\\usepackage{chemfig}\n\\usepackage[version=4]{mhchem}\n\\begin{document}\n\\chemfig{*6(=-=-=-)} \\ce{H2O}\n\\end{document}\n" },
    { key: "warm:literatur", label: tr("Literaturverzeichnis (biblatex)"), tex: PREP_HEAD + "\\usepackage[backend=bibtex]{biblatex}\n\\begin{document}\nTest\n\\end{document}\n" },
    { key: "warm:report", label: tr("Dokumentart Bericht"), tex: PREP_HEAD.replace("{article}", "{report}") + body },
    { key: "warm:koma", label: tr("Dokumentart KOMA-Artikel"), tex: PREP_HEAD.replace("{article}", "{scrartcl}") + body },
    { key: "warm:scrextend", label: tr("Schriftgrössen ausserhalb von 10–12 pt"), tex: PREP_HEAD + "\\usepackage[fontsize=13pt]{scrextend}\n" + body },
    ...WARM_FONTS.map(([p, n]) => ({ key: "warm:" + p, label: tr("Schriftart {0}", n), tex: PREP_HEAD + `\\usepackage{${p}}\n` + body })),
    { key: "warm:fontspec", label: tr("Schriftart {0}", "Times New Roman"), tex: PREP_HEAD + winFontLine(WIN_FONTS.mstimes) + "\n" + body },
  ];
}
function warmUp() {
  if (!invoke || store.get("pkgWarm", 0) >= WARM_VERSION) return;
  const ready = prepReady();
  const jobs = warmJobs().filter((j) => !ready.has(j.key));
  if (!jobs.length) { store.set("pkgWarm", WARM_VERSION); return; }
  preparePkgs(jobs, { title: tr("Pakete werden vorbereitet"), modal: false, onDone: (allOk) => { if (allOk) store.set("pkgWarm", WARM_VERSION); } });
}
setTimeout(warmUp, 2500);

/* Dokument mit eigenen Paketen geöffnet: noch nicht geladene Pakete gleich vorbereiten */
function prepareDocPkgs() {
  const ready = prepReady();
  const jobs = [];
  for (const p of ownPkgLines()) for (const n of p.names) {
    const key = n + "[" + p.opts + "]";
    if (!ready.has(key) && !ready.has("pkg:" + n) && n !== "minted") jobs.push({ name: n, opts: p.opts, key });
  }
  if (jobs.length) preparePkgs(jobs, { title: tr("Pakete dieses Dokuments werden geladen"), modal: true });
}

/* ------------------------------------------------------------------ */
/* Ganze LaTeX-Datei erzeugen                                          */
/* ------------------------------------------------------------------ */
/* Leerzeilen wie in Word: eine leere Zeile = neuer Absatz (LaTeX), jede weitere = eine Zeile Abstand.
   Beim Speichern wird die zweite leere Zeile durch \vspace ersetzt (Zeilenzahl bleibt gleich), beim Laden zurückverwandelt. */
const BLANK_TAG = " % TexRay: Leerzeilen";
const BLANK_RE = /^(\\par)?\\vspace\*?\{\d*\\baselineskip\} % TexRay: Leerzeilen$/;
const NOBLANK_ENV = /^(verbatim|lstlisting|minted|comment|equation|align|gather|multline|alignat|eqnarray|displaymath|math|tabular|tabularx|tabu|longtable|array|[pbBvV]?matrix|cases|tikzpicture|chemfig)\*?$/;
/* Leere Zeilen in Formeln sind in LaTeX ein Fehler («Missing $ inserted») – beim Übersetzen werden sie zu einem
   markierten Kommentar (Zeilenzahl bleibt gleich), beim Laden wieder zu leeren Zeilen */
const MATH_BLANK = "% TexRay: Leerzeile in Formel";
const BLANK_MATH_ENV = /^(equation|align|gather|multline|alignat|flalign|eqnarray|displaymath|math|split|aligned|gathered|cases|[pbBvV]?matrix|array)\*?$/;
/* Wie viele \[ minus \] stehen in der Zeile? \\[6pt] (Zeilenumbruch mit Abstand) ist kein Formelbeginn */
function displayDelta(code) {
  const c = code.replace(/\\\\/g, "");
  return (c.match(/\\\[/g) || []).length - (c.match(/\\\]/g) || []).length;
}
function blanksToSpace(text, word = enterBreakOn()) {
  const L = text.split("\n");
  let depth = 0, math = 0, dmath = 0;
  for (let i = 0; i < L.length; i++) {
    if (L[i].trim() !== "") {
      const code = L[i].replace(/(^|[^\\])%.*$/, "$1");
      for (const m of code.matchAll(/\\(begin|end)\{([^}]*)\}/g)) {
        const d = m[1] === "begin" ? 1 : -1;
        if (NOBLANK_ENV.test(m[2])) depth = Math.max(0, depth + d);
        if (BLANK_MATH_ENV.test(m[2])) math = Math.max(0, math + d);
      }
      dmath = Math.max(0, dmath + displayDelta(code));
      if ((code.match(/\$\$/g) || []).length % 2) dmath = dmath ? 0 : 1;
      continue;
    }
    if (math || dmath) { L[i] = MATH_BLANK; continue; }
    let j = i;
    while (j < L.length && L[j].trim() === "") j++;
    const k = j - i;
    if (depth === 0 && i > 0 && j < L.length) {
      // direkt nach \newpage verwirft LaTeX einen gewöhnlichen Abstand – mit Stern bleiben die Leerzeilen oben auf der Seite
      const st = PAGE_END_RE.test(L[i - 1].replace(/(^|[^\\])%.*$/, "$1")) ? "*" : "";
      // Word-Modus: jede leere Zeile = eine leere Zeile im PDF; klassisch: erste = neuer Absatz, weitere = Abstand
      if (word) L[i] = `\\par\\vspace${st}{${k === 1 ? "" : k}\\baselineskip}` + BLANK_TAG;
      else if (k >= 2) L[i + 1] = `\\vspace${st}{${k - 1 === 1 ? "" : k - 1}\\baselineskip}` + BLANK_TAG;
    }
    i = j - 1;
  }
  return L.join("\n");
}
/* Markierte Zeilen zu einem Absatz verbinden (z.B. nach Einfügen aus einem PDF); Leerzeilen, Aufzählungspunkte und Befehle bleiben */
function joinLines(v) {
  const st = v.state, r = st.selection.main;
  const a = st.doc.lineAt(r.from), b = st.doc.lineAt(r.empty ? r.from : r.to);
  let from = a.number, to = b.number;
  const isItem = (t) => /^\s*\\item\b/.test(t);
  const txt = (t) => isTextLine(t) || isItem(t);
  if (r.empty) { // ohne Markierung: der ganze Absatz um den Cursor
    const leer = (n) => !txt(st.doc.line(n).text);
    if (leer(from)) return;
    while (from > 1 && !leer(from - 1) && !/^\s*\\item\b/.test(st.doc.line(from).text)) from--;
    while (to < st.doc.lines && !leer(to + 1) && !/^\s*\\item\b/.test(st.doc.line(to + 1).text)) to++;
  }
  if (from === to) { status(tr("Hier gibt es keine Zeilenumbrüche zum Entfernen")); return; }
  const lines = [];
  for (let n = from; n <= to; n++) lines.push(st.doc.line(n).text);
  const res = [];
  for (const raw of lines) {
    const l = raw.trim();
    const neu = !res.length || !l || !res[res.length - 1].trim() || !txt(raw) || !txt(res[res.length - 1]) || isItem(raw) || BULLET.test(l);
    if (neu) { res.push(raw.replace(/\s+$/, "")); continue; }
    const prev = res[res.length - 1];
    if (/[a-zäöüß]-$/.test(prev) && /^[a-zäöüß]/.test(l)) res[res.length - 1] = prev.slice(0, -1) + l;
    else res[res.length - 1] = prev.replace(/\s+$/, "") + " " + l;
  }
  const f = st.doc.line(from).from, t = st.doc.line(to).to, ins = res.join("\n");
  if (ins === st.doc.sliceString(f, t)) return;
  v.dispatch({ changes: { from: f, to: t, insert: ins }, selection: { anchor: f + ins.length }, userEvent: "input" });
  status(tr("{0} Zeilenumbrüche entfernt", lines.length - res.length));
}
const ENTER_OFF = "% TexRay: Enter = Leerzeichen";
const EMERG = "\\setlength{\\emergencystretch}{3em} % TexRay: keine Zeilen über den Rand";
/* Eingefügter Text aus PDFs, Webseiten usw. hat oft harte Zeilenumbrüche mitten im Satz.
   Sieht ein Absatz so aus, werden die Zeilen wieder zu einem Absatz verbunden (Leerzeilen und Aufzählungspunkte bleiben). */
const BULLET = /^\s*([•▪◦‣–\-*]|\d{1,2}[.)]|[a-z][.)])\s+/;
function unwrapPaste(text) {
  if (document.querySelector(".app")?.classList.contains("mode-code")) return text;
  if (!/\n/.test(text) || /\\[a-zA-Z]+[{\[]|\$.*\$/.test(text)) return text; // LaTeX-Code oder Formeln: unverändert
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const paras = text.replace(/\r\n/g, "\n").split(/\n[ \t]*\n/);
  const out = paras.map((par) => {
    const lines = par.split("\n");
    if (lines.length < 2) return par;
    const inner = lines.slice(0, -1);
    const lang = inner.filter((l) => l.trim().length >= 35).length;
    const offen = inner.filter((l) => !/[.!?:;]["»«”’)]*\s*$/.test(l.trim())).length;
    // nur wenn es nach umbrochenem Fliesstext aussieht (lange Zeilen, die mitten im Satz enden)
    if (lang < inner.length * 0.6 || offen < inner.length * 0.5) return par;
    const res = [];
    for (const raw of lines) {
      const l = raw.trim();
      if (!l) continue;
      if (!res.length || BULLET.test(l)) { res.push(l); continue; }
      const prev = res[res.length - 1];
      // Silbentrennung «konzen-» + «trierten» wieder zusammenfügen
      if (/[a-zäöüß]-$/.test(prev) && /^[a-zäöüß]/.test(l)) res[res.length - 1] = prev.slice(0, -1) + l;
      else res[res.length - 1] = prev + " " + l;
    }
    return res.join("\n");
  });
  return out.join("\n\n").replace(/\n/g, nl);
}
const WORD_PAR = "\\setlength{\\parindent}{0pt} % TexRay: Absätze wie in Word (ohne Einzug)";
/* Enter = neue Zeile (wie Word): zwischen zwei Textzeilen ein \\ einfügen (beim Laden wieder entfernt) */
const BREAK_TAG = " \\\\ % TexRay: Zeilenumbruch";
const BREAK_RE = / \\\\ % TexRay: Zeilenumbruch$/;
/* Neue Seite (\newpage usw.): steht danach noch Text auf der Zeile, ist sie eine Textzeile; davor und danach gehört kein \\ hin
   (\newpage \\ bricht ab: «There's no line here to end») */
const PAGE_START_RE = new RegExp(String.raw`^\s*\\(?:newpage|clearpage|cleardoublepage|pagebreak)(?![a-zA-Z])(?:\[\d\])?`);
const PAGE_END_RE = new RegExp(String.raw`\\(?:newpage|clearpage|cleardoublepage|pagebreak)(?![a-zA-Z])(?:\[\d\])?\s*$`);
function isTextLine(t) {
  const x = t.trim();
  if (!x) return false;
  if (PAGE_START_RE.test(x)) return !!x.replace(PAGE_START_RE, "").replace(/(^|[^\\])%.*$/, "$1").trim();
  return !STRUCT_CMD.test(x);
}
function enterBreakOn() { return !(meta.page && meta.page.enterBreak === false); }
/* Eigene Makros, die eine abgesetzte Formel setzen (z.B. \newcommand{\formula}[1]{\[#1\]}):
   Nach einer solchen Zeile steht LaTeX nicht mehr in einer Zeile, ein \\ bricht dort ab («There's no line here to end») */
const DISPLAY_IN = /\\\[|\$\$|\\begin\{(?:equation|align|gather|multline|flalign|alignat|displaymath|eqnarray|math)\*?\}/;
const DEF_RE = /\\(?:(?:re|provide)?newcommand\*?\s*\{?\s*\\([a-zA-Z@]+)\s*\}?(?:\s*\[\d\])?(?:\s*\[[^\]]*\])?|(?:Declare|New|Renew|Provide)DocumentCommand\s*\{?\s*\\([a-zA-Z@]+)\s*\}?\s*\{[^}]*\}|[gex]?def\s*\\([a-zA-Z@]+)[^{]*)\s*\{/g;
function displayMacros(src) {
  const names = new Set();
  for (let runde = 0; runde < 3; runde++) { // Makros, die andere Formel-Makros aufrufen, auch erkennen
    const vorher = names.size;
    const inner = names.size ? new RegExp(String.raw`\\(?:${[...names].join("|")})(?![a-zA-Z@])`) : null;
    for (const m of src.matchAll(DEF_RE)) {
      const name = m[1] || m[2] || m[3];
      let d = 1, i = m.index + m[0].length;
      for (; i < src.length && d; i++) { const c = src[i]; if (c === "\\") i++; else if (c === "{") d++; else if (c === "}") d--; }
      const body = src.slice(m.index + m[0].length, i - 1);
      if (DISPLAY_IN.test(body) || (inner && inner.test(body))) names.add(name);
    }
    if (names.size === vorher) break;
  }
  return names;
}
function addLineBreaks(text) {
  const L = text.split("\n");
  let depth = 0, brace = 0, dmath = 0;
  const dm = displayMacros(text + "\n" + (meta.extra || "") + "\n" + (projectText || ""));
  const dmRe = dm.size ? new RegExp(String.raw`\\(?:${[...dm].join("|")})(?![a-zA-Z@])`) : null;
  const dmStart = dm.size ? new RegExp(String.raw`^\s*\\(?:${[...dm].join("|")})(?![a-zA-Z@])`) : null;
  for (let i = 0; i < L.length; i++) {
    let code = L[i].replace(/(^|[^\\])%.*$/, "$1");
    for (const m of code.matchAll(/\\(begin|end)\{([^}]*)\}/g)) if (NOBLANK_ENV.test(m[2]) || /^(figure|table|thebibliography)\*?$/.test(m[2])) depth = Math.max(0, depth + (m[1] === "begin" ? 1 : -1));
    const startBrace = brace;
    for (const ch of code.replace(/\\./g, "")) { if (ch === "{") brace++; else if (ch === "}") brace = Math.max(0, brace - 1); }
    dmath = Math.max(0, dmath + displayDelta(code));
    if ((code.match(/\$\$/g) || []).length % 2) dmath = dmath ? 0 : 1;
    // Zeile mit Tabulatoren: in \TRtabs{…} legen, damit die Tabstopps ab dem Zeilenanfang zählen (beim Laden wieder entfernt)
    if (!depth && !brace && !startBrace && !dmath && code === L[i] && code.includes("\\TRtab") && !/\\verb|\\\\|\$\$|\\[[\]]|\\(begin|end)\{/.test(code) && tabOben(tabsRaus(code))) {
      L[i] = code = tabsRaus(L[i]).replace(TAB_ZEILE, (all, pre, rest, sp) => pre + "\\TRtabs{" + rest + "}" + sp);
    }
    if (i + 1 >= L.length || depth || brace || startBrace || dmath > 0) continue;
    if (!isTextLine(L[i]) || !isTextLine(L[i + 1]) || /^\s*[[*]/.test(L[i + 1])) continue;
    // Zeile öffnet oder schliesst eine Umgebung (z.B. \noindent\begin{minipage}): dort endet keine Textzeile
    if (/\\(begin|end)\{/.test(code)) continue;
    if (/\\\\\s*(\[[^\]]*\])?\s*$/.test(code) || code !== L[i]) continue; // schon Umbruch oder Kommentar
    if (PAGE_END_RE.test(code) || PAGE_START_RE.test(L[i + 1])) continue; // an einer neuen Seite endet die Zeile ohnehin
    if (/\$\$|\\[[\]]/.test(code.replace(/\\\\/g, ""))) continue; // abgesetzte Formel: kein \\ danach
    if (dmRe && (dmRe.test(code) || dmStart.test(L[i + 1]))) continue; // eigenes Formel-Makro: kein \\ danach und keins davor
    L[i] = L[i].replace(/\s+$/, "") + BREAK_TAG;
    // LaTeX verwirft \hspace am Anfang einer umgebrochenen Zeile – mit Stern bleibt der Abstand wie im Editor
    L[i + 1] = L[i + 1].replace(/^(\s*)\\hspace\{/, "$1\\hspace*{").replace(/^(\s*)\\hfill(?![a-zA-Z])(?:\{\})?/, "$1\\hspace*{\\fill}");
  }
  return L.join("\n");
}
const TAB_ZEILE = /^(\s*(?:\\item(?:\[[^\]\n]*\])?\s*)?)(.*?)(\s*)$/;
const TAB_ZURUECK = /^(\s*(?:\\item(?:\[[^\]\n]*\])?\s*)?)\\TRtabs\{(.*)\}(\s*)$/;
/* Tabs am Ende oder Anfang einer Formatierung gehören nicht in sie hinein: Wer mit Fett «Ort:» tippt und dann Tab drückt,
   bekommt \textbf{Ort:\TRtab }. Beim Speichern rücken sie nach draussen (\textbf{Ort:}\TRtab ), sonst zählten sie im PDF
   nicht ab dem Zeilenanfang. \u0001 markiert einen Tab für tabFest (Editor) und wandert mit. */
const TAB_T = String.raw`\\TRtab(?![a-zA-Z])\u0001?[ \t]*`;
const TAB_ENDE_RE = new RegExp(`((?:${TAB_T})+)\\}`, "g");
const TAB_ANFANG_RE = new RegExp(String.raw`(\\(?:textbf|textit|textsl|emph|underline|uline|sout|textsc|texttt|textsf|textrm|textup|textmd|textnormal)\{)((?:${TAB_T})+)`, "g");
function tabsRaus(code) {
  if (!code.includes("\\TRtab")) return code;
  for (let i = 0, prev = null; i < 10 && prev !== code; i++) {
    prev = code;
    code = code.replace(TAB_ENDE_RE, "}$1").replace(TAB_ANFANG_RE, "$2$1");
  }
  return code;
}
/* Editor: zählt dieser Tab (in der Zeile vor/nach ihm steht before/after) im PDF als fester Abstand? */
function tabFest(before, after) {
  if (!enterBreakOn()) return true;
  const z = tabsRaus(before + "\\TRtab\u0001" + after);
  return !tabOben(z.slice(0, z.indexOf("\\TRtab\u0001")) + "\\TRtab");
}
/* Steht ein \TRtab ausserhalb von {…}? Nur dann zählt er ab dem Zeilenanfang */
function tabOben(code) {
  let d = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === "\\") { if (d === 0 && /^\\TRtab(?![a-zA-Z])/.test(code.slice(i, i + 7))) return true; i++; continue; }
    if (c === "{") d++; else if (c === "}") d = Math.max(0, d - 1);
  }
  return false;
}
function spaceToBlanks(text) { return unwrapEmoji(text).split("\n").map((l) => (BLANK_RE.test(l) || l === MATH_BLANK ? "" : l.replace(BREAK_RE, "").replace(TAB_ZURUECK, "$1$2$3"))).join("\n"); }
function pkgName(line) { const m = /\\usepackage(?:\[[^\]]*\])?\{([^}]*)\}/.exec(line); return m ? m[1].trim() : null; }

/* _, # und & im gewöhnlichen Text (z.B. «4cNP_23») sind in LaTeX ein Fehler: beim Speichern wird daraus \_, \# und \& (der Editor zeigt
   das wieder als _, # und &). Nur dort, wo sicher Text steht: Formeln, Code, Kommentare, Dateinamen, Labels, Chemie und unbekannte
   Befehle oder Umgebungen bleiben unverändert. & trennt in Tabellen die Spalten und bleibt dort. */
const TEXT_ARG = (() => {
  const o = { hlc: 1, textcolor: 1, colorbox: 1, fcolorbox: 2, href: 1, parbox: 1, captionof: 1, multicolumn: 2, multirow: 2 };
  for (const c of "textbf textit emph underline uline texttt textsf textsc textrm textsl textup textmd textnormal sout textsuperscript textsubscript mbox fbox part chapter section subsection subsubsection paragraph subparagraph caption footnote footnotetext enquote centerline MakeUppercase".split(" ")) o[c] = 0;
  return o;
})();
const TEXT_ENVS = /^(document|itemize|enumerate|description|center|flushleft|flushright|quote|quotation|verse|abstract|figure|table|tabular|tabularx|tabulary|longtable|minipage|wrapfigure|wraptable|multicols|titlepage|small|footnotesize|large)\*?$/;
const TAB_ENVS = /^(tabular|tabularx|tabulary|longtable)\*?$/;
function textZeichen(text) {
  if (!/(^|[^\\])[_#&]/.test(text)) return text;
  const code = maskVerbatim(text);
  const { res, errs } = findMath(code);
  if (errs.length) return text; // angefangene Formel: nichts anfassen
  const eigenes = /\{underscore\}|\\catcode`\\?_/.test(meta.extra || "");
  const aus = [...res.map((r) => [r.from, r.to]), ...findVerbatim(text).map((v) => [v.from, v.to]), ...findComments(code)].sort((a, b) => a[0] - b[0]);
  const gruppen = [], envs = []; // gruppen: { zu, ok, cmd, n }
  let out = "", last = 0, k = 0, cmd = null, n = 0; // cmd/n: Befehl, dessen nächstes Argument direkt folgen kann
  const ok = () => (!gruppen.length || gruppen[gruppen.length - 1].ok) && envs.every((x) => TEXT_ENVS.test(x));
  for (let i = 0; i < text.length; ) {
    while (k < aus.length && aus[k][1] <= i) k++;
    if (k < aus.length && aus[k][0] <= i) { i = aus[k][1]; cmd = null; continue; }
    const c = text[i];
    if (c === "\\") {
      const be = /^\\(begin|end)\{([^}\n]*)\}/.exec(text.slice(i, i + 60));
      if (be) {
        if (be[1] === "begin") envs.push(be[2]);
        else { const j = envs.lastIndexOf(be[2]); if (j >= 0) envs.length = j; }
        i += be[0].length; cmd = be[1] === "begin" ? "begin" : null; n = 0; continue;
      }
      const w = /^\\([a-zA-Z@]+)\*?/.exec(text.slice(i, i + 60));
      if (!w) { i += 2; cmd = null; continue; }
      if (/^(verb|lstinline|mintinline)$/.test(w[1])) { // \verb|a_b|: bis zum gleichen Zeichen
        let j = i + w[0].length;
        if (w[1] === "mintinline") j = text.indexOf("}", j) + 1 || j;
        if (w[1] !== "verb" && text[j] === "[") j = text.indexOf("]", j) + 1 || j;
        const z = text[j] === "{" ? "}" : text[j], e = text.indexOf(z, j + 1);
        i = e < 0 ? text.length : e + 1; cmd = null; continue;
      }
      cmd = w[1]; n = 0; i += w[0].length; continue;
    }
    if (c === "{" || (c === "[" && cmd)) {
      const arg = c === "{" && cmd ? TEXT_ARG[cmd] === n : c === "{" || cmd === "item";
      gruppen.push({ zu: c === "{" ? "}" : "]", ok: (!gruppen.length || gruppen[gruppen.length - 1].ok) && arg, cmd, n: c === "{" ? n + 1 : n });
      cmd = null; i++; continue;
    }
    if (gruppen.length && (c === "}" || c === "]")) {
      const j = gruppen.findLastIndex((g) => g.zu === "}");
      if (c === gruppen[gruppen.length - 1].zu || (c === "}" && j >= 0)) {
        if (c === "}") gruppen.length = j + 1;
        const g = gruppen.pop(); cmd = g.cmd; n = g.n; i++; continue;
      }
    }
    if ((c === "_" && !eigenes || c === "#" || c === "&") && !cmd && ok() && !(c === "&" && envs.some((x) => TAB_ENVS.test(x)))) {
      const a = text.lastIndexOf("\n", i) + 1;
      if (!(c === "#" && /\\(def|edef|gdef|xdef|newcommand|renewcommand|providecommand|newenvironment|DeclareRobustCommand)(?![a-zA-Z])/.test(text.slice(a, i)))) { out += text.slice(last, i) + "\\"; last = i; }
    }
    cmd = null; i++;
  }
  return out + text.slice(last);
}
const metaRaus = (t) => textZeichen(String(t ?? "").replace(/(?<!\\)%/g, "\\%"));
const metaRein = (t) => (/\$/.test(t) ? t : t.replace(/(^|[^\\])\\([_#&%])/g, "$1$2"));

function neededPkgs(scan) {
  return { pkgs: PKG_RULES.filter((r) => r.re.test(scan)), macros: MACROS.filter((mc) => mc.re.test(scan)) };
}
function buildTex(body) {
  const bodyText = body === undefined ? view.state.doc.toString() : body;
  let pkgsNow = currentPkgs, macrosNow = currentMacros;
  if (body !== undefined) ({ pkgs: pkgsNow, macros: macrosNow } = neededPkgs(body + "\n" + (meta.extra || "") + "\n" + projectText + "\n" + (desk.raw ? view.state.doc.toString() : "")));
  // biblatex: Tectonic hat kein Biber → BibTeX als Backend verwenden
  const extra = (meta.extra || "").split("\n").map((l) => l.replace(/\s+$/, "")).map((l) => biberReady ? l : l.replace(/^(\s*\\usepackage)(?:\[([^\]]*)\])?\{biblatex\}/, (all, u, o) => (o && /backend\s*=/.test(o) ? all.replace(/backend\s*=\s*biber/, "backend=bibtex") : `${u}[${o ? o + "," : ""}backend=bibtex]{biblatex}`)));
  // minted braucht ein externes Programm (Pygments), das Tectonic nicht starten kann → gleichwertiger Ersatz mit listings.
  // Die Zeile ist markiert und wird beim Öffnen wieder zu \usepackage{minted}.
  for (let i = 0; i < extra.length; i++) if (/^\s*\\usepackage(\[[^\]]*\])?\{minted\}\s*$/.test(extra[i])) extra[i] = mintedShim(bodyText + "\n" + projectText) + " % TexRay: statt " + extra[i].trim();
  // \addbibresource darf nur in der Präambel stehen: dorthin verschieben (Zeilenzahl bleibt gleich)
  const moved = [];
  const bodySicher = textZeichen(bodyText);
  const bodyOut = wrapEmoji(enterBreakOn() ? addLineBreaks(blanksToSpace(bodySicher)) : blanksToSpace(bodySicher)).replace(/^([ \t]*)(\\addbibresource(?:\[[^\]]*\])?\{[^}]*\})[ \t]*$/gm, (all, sp, cmd) => { moved.push(cmd); return sp + "% " + cmd + " (TexRay: in die Präambel verschoben)"; });
  const extraPkgs = new Set(extra.map(pkgName).filter(Boolean).flatMap((s) => s.split(",").map((x) => x.trim())));
  const { opts: clsOpts, sizeLine } = classOptsAndSizeLine();
  const head = [`\\documentclass${clsOpts ? `[${clsOpts}]` : ""}{${meta.cls}}`];
  if (sizeLine && !extraPkgs.has("scrextend")) head.push(sizeLine);
  for (const b of basePkgs()) if (!extraPkgs.has(pkgName(b.line))) head.push(b.line);
  for (const p of pkgsNow) if (!extraPkgs.has(p.pkg)) head.push(p.line || `\\usepackage{${p.pkg}}`);
  head.push(...pageLines(extraPkgs));
  head.push(...praeambelZeilen(einst(), { cls: meta.cls, lang: docLang() }));
  if (!/emergencystretch/.test(meta.extra || "")) head.push(EMERG);
  if (!enterBreakOn()) head.push(ENTER_OFF);
  else head.push(WORD_PAR);
  for (const mc of macrosNow) if (!mc.def.test(meta.extra || "") && mc.line !== ARROW_LINE) head.push(mc.line);
  const extraTrim = extra.join("\n").trim();
  if (extraTrim) head.push(extraTrim);
  head.push(...moved);
  // biblatex ohne \addbibresource: alle .bib-Dateien des Projekts einbinden (wie man es bei Overleaf in die Präambel schreibt)
  const usesBiblatexHere = /\\printbibliography/.test(bodyOut + "\n" + projectText) || /\{biblatex\}/.test(extraTrim);
  if (usesBiblatexHere && !moved.length && !/\\addbibresource/.test(extraTrim + "\n" + projectText)) head.push(...projectBibs.map((r) => `\\addbibresource{${r}}`));
  // BibTeX braucht einen Stil – fehlt \bibliographystyle, „plain“ verwenden
  if (/\\bibliography\{/.test(bodyOut + projectText) && !/\\bibliographystyle\{/.test(bodyOut + extraTrim + projectText)) head.push("\\bibliographystyle{plain}");
  // erst nach allen Paketen: sonst lesen Pakete (z.B. siunitx) ihre eigenen Sonderzeichen falsch ein
  // (mit einer Windows-Schrift kennt XeTeX die Zeichen schon selbst)
  if (!extraPkgs.has("fontspec") && !WIN_FONTS[(meta.page || {}).font] && (!extraPkgs.has("fontenc") || /\\usepackage\[T1\]\{fontenc\}/.test(extra.join("\n")))) head.push(UNI_XE);
  // Pfeile erst danach: die Zeile davor legt ← und → auf Textzeichen, die in Formeln falsch herauskämen
  if (macrosNow.some((mc) => mc.line === ARROW_LINE) && !/% TexRay: Pfeile/.test(meta.extra || "")) head.push(ARROW_LINE);
  head.push("", `\\title{${titelBauen(metaRaus(meta.title), { untertitel: metaRaus(einst().untertitel) })}}`, `\\author{${metaRaus(meta.author)}}`, `\\date{${metaRaus(meta.date)}}`, "", "\\begin{document}", ...koerperAnfang(einst()));
  const before = head.join("\n") + "\n";
  const bodyLine = before.split("\n").length; // erste Zeile des Inhalts (1-basiert)
  const ende = koerperEnde(einst());
  return { tex: before + bodyOut.trimEnd() + "\n" + (ende.length ? ende.join("\n") + "\n" : "") + "\\end{document}\n", bodyLine };
}
function fullTex() { return buildTex().tex; }
const LST_LANG = { python: "Python", python3: "Python", py: "Python", r: "R", s: "R", splus: "R", c: "C", cpp: "C++", "c++": "C++", java: "Java", bash: "bash", sh: "bash", shell: "bash", console: "bash", html: "HTML", xml: "XML", sql: "SQL", matlab: "Matlab", octave: "Octave", perl: "Perl", php: "PHP", ruby: "Ruby", tex: "TeX", latex: "TeX", fortran: "Fortran", haskell: "Haskell", lisp: "Lisp", csharp: "[Sharp]C", cs: "[Sharp]C", gnuplot: "Gnuplot", vhdl: "VHDL", verilog: "Verilog", pascal: "Pascal", prolog: "Prolog", tcl: "tcl", lua: "Lua" };
function mintedShim(src) {
  const used = new Set([...src.matchAll(/\\begin\{minted\}(?:\[[^\]]*\])?\{([^}]*)\}/g)].map((m) => m[1].trim()));
  const defs = [...used].filter((l) => LST_LANG[l.toLowerCase()]).map((l) => `\\expandafter\\def\\csname TRlang@${l}\\endcsname{\\lstset{language=${LST_LANG[l.toLowerCase()]}}}`).join("");
  return "\\usepackage{listings}\\lstset{basicstyle=\\ttfamily\\small,breaklines=true,columns=fullflexible,keepspaces=true,upquote=true,showstringspaces=false,keywordstyle=\\bfseries,commentstyle=\\itshape}"
    + "\\lstnewenvironment{minted}[2][]{\\csname TRlang@#2\\endcsname}{}\\newcommand{\\mintinline}[2]{\\texttt{\\detokenize{#2}}}\\newcommand{\\inputminted}[3][]{\\lstinputlisting{#3}}\\newcommand{\\usemintedstyle}[2][]{}\\newcommand{\\setminted}[2][]{}" + defs;
}

/* Eine bestehende .tex-Datei in Präambel, Metadaten und Inhalt zerlegen */
function grabArg(src, cmd) {
  const i = src.indexOf("\\" + cmd + "{");
  if (i < 0) return null;
  const open = i + cmd.length + 1;
  const close = matchBrace(src, open);
  return close < 0 ? null : { value: src.slice(open + 1, close), from: i, to: close + 1 };
}
function parseTex(src) {
  src = src.replace(/\r\n/g, "\n");
  const b = src.indexOf("\\begin{document}");
  const e = src.lastIndexOf("\\end{document}");
  if (b < 0) return { body: src, meta: {} };
  let pre = src.slice(0, b);
  let body = spaceToBlanks(src.slice(b + "\\begin{document}".length, e < 0 ? undefined : e).replace(/^\s*\n/, "").trimEnd()) + "\n";
  const m = {};
  const dc = /\\documentclass(?:\[([^\]]*)\])?\{([^}]*)\}[^\n]*\n?/.exec(pre);
  let fsFound = null;
  if (dc) { fsFound = sizeFromOpts(dc[1] || ""); m.clsOpts = stripSizeOpts(dc[1] || "").join(","); m.cls = dc[2]; pre = pre.replace(dc[0], ""); }
  for (const k of ["title", "author", "date"]) {
    const a = grabArg(pre, k);
    if (a) { m[k] = metaRein(a.value); pre = pre.slice(0, a.from) + pre.slice(a.to); }
    else m[k] = "";
  }
  // Eigene Präambel bleibt vollständig erhalten; nur exakt gleiche Standardzeilen entfallen
  // Sprache aus babel lesen
  const bab = /^\s*\\usepackage\[([^\]]*)\]\{babel\}\s*$/m.exec(pre);
  if (bab) m.lang = /english|british|american|UKenglish|USenglish/i.test(bab[1]) ? "en" : /swiss/i.test(bab[1]) ? "de-CH" : /german/i.test(bab[1]) ? "de" : undefined;
  else {
    // Ohne babel (z.B. aus Overleaf): Sprache am Text erkennen, damit Silbentrennung und Rechtschreibprüfung stimmen
    const words = body.replace(/\\[a-zA-Z]+/g, " ").toLowerCase().match(/[a-zäöüß]+/g) || [];
    let en = 0, de = 0;
    for (const w of words) { if (/^(the|and|of|to|is|that|with|this|for|are|which|was)$/.test(w)) en++; else if (/^(der|die|das|und|ist|nicht|mit|ein|eine|von|zu|den|für|auf)$/.test(w)) de++; }
    if (en + de >= 10) m.lang = en > de * 1.5 ? "en" : de > en * 1.5 ? "de" : undefined;
  }
  pre = pre.replace(/^[^\n]*% TexRay: statt (\\usepackage(?:\[[^\]]*\])?\{minted\})[ \t]*$/gm, "$1");
  // \usepackage[…] über mehrere Zeilen (z.B. biblatex-Optionen) zu einer Zeile zusammenfassen, damit es erkannt wird
  pre = pre.replace(/\\usepackage\[([^\]]*)\]/g, (a, o) => (o.includes("\n") ? "\\usepackage[" + o.split("\n").map((x) => x.trim()).filter(Boolean).join(" ").replace(/,\s*/g, ",") + "]" : a));
  const drop = new Set([UNI_XE, UNI_XE_15, UNI_XE_MID, UNI_XE_OLD, "\\usepackage[utf8]{inputenc}", "\\usepackage[T1]{fontenc}", BABEL.de, BABEL["de-CH"], BABEL.en, HLC_LINE, HLC_OLD, WRAP_FIX, WRAP_FIX_OLD, "\\usepackage[normalem]{ulem}", ...MACROS.map((mc) => mc.line)]);
  let lines = pre.split("\n").map((l) => l.trim()).filter((l) => l && !drop.has(l));
  // Pakete, die TexRay ohnehin automatisch erkennt, nicht doppelt in den eigenen Zeilen führen
  const scanSrc = body + "\n" + lines.join("\n");
  for (const r of PKG_RULES) {
    const gen = r.line || `\\usepackage{${r.pkg}}`;
    if (r.re.test(scanSrc)) lines = lines.filter((l) => l !== gen);
  }
  // Von TexRay erzeugte Seiteneinstellungen wiedererkennen
  m.page = {};
  const kfp = parseHf(lines);
  if (kfp.hf) m.page.hf = kfp.hf;
  lines = kfp.lines;
  const sx = lines.find((l) => /^\\usepackage\[fontsize=[\d.]+pt\]\{scrextend\}$/.test(l));
  if (sx) { fsFound = +/fontsize=([\d.]+)pt/.exec(sx)[1]; lines = lines.filter((l) => l !== sx); }
  m.page.fs = fsFound || (/^scr/.test(m.cls || "") ? 11 : 10);
  const ml = lines.find((l) => parseMarginLine(l));
  if (ml) { m.page.m = parseMarginLine(ml); lines = lines.filter((l) => l !== ml); }
  for (const k of ["spacing", "font"]) {
    for (const [val, pl] of Object.entries(PAGE[k])) {
      if (pl.every((x) => lines.includes(x))) { m.page[k] = val; lines = lines.filter((x) => !pl.includes(x)); break; }
    }
  }
  lines = lines.filter((l) => l !== WORD_PAR && l !== EMERG);
  // Fremde Dateien (z.B. aus Overleaf) öffnen immer mit «Enter = neue Zeile» (Word-Stil); umstellen lässt es sich unter Seite
  if (lines.includes(ENTER_OFF)) { m.page.enterBreak = false; lines = lines.filter((l) => l !== ENTER_OFF); }
  // Einstellungen aus Layout/Dokument wiedererkennen (Spalten, Nummerierung, Links, Untertitel …)
  const de = ausDokument({ praeambel: lines, klassenOpt: (m.clsOpts || "").split(",").map((x) => x.trim()).filter(Boolean), koerper: body, titel: m.title });
  lines = de.praeambel; m.clsOpts = de.klassenOpt.join(","); body = de.koerper; m.title = de.titel;
  if (Object.keys(STANDARD_EINST).some((k) => de.e[k] !== STANDARD_EINST[k])) m.ein = de.e;
  m.extra = lines.join("\n");
  return { body, meta: m };
}

/* Menüleiste aus der Liste in menue.js (ab 0.16): hängt die bestehenden Knöpfe in Blöcke um,
   bevor sie unten ihre Klick-Behandlung bekommen */
/* Neue Bausteine (neue-befehle.js) mit den bestehenden Helfern einsetzen */
function bausteinEinsetzen(v, b) {
  if (b.art === "wrap") return wrap(v, b.cmd);
  if (b.art === "block") return insertBlock(v, b.vor, tr(b.mitte), b.nach, { cursorEnd: !b.mitte });
  // inline: an der Cursorstelle; eine Auswahl wird zum Inhalt
  const sel = v.state.selection.main, mitte = sel.empty ? tr(b.mitte) : v.state.sliceDoc(sel.from, sel.to);
  const from = sel.from + b.vor.length;
  v.dispatch({ changes: { from: sel.from, to: sel.to, insert: b.vor + mitte + b.nach }, selection: { anchor: from, head: from + mitte.length }, scrollIntoView: true, userEvent: "input" });
  v.focus();
  return true;
}
/* Auswahl-Bausteine (Listenstil, Abstand, Spalten ab hier): kleines Menü unter dem Knopf */
function bausteinWahl(v, b, knopf) {
  document.getElementById("m-baustein")?.remove();
  const m = document.createElement("div");
  m.id = "m-baustein"; m.className = "menu";
  for (const o of b.optionen) {
    const k = document.createElement("button");
    k.className = "mi-row"; k.textContent = tr(o.text);
    k.addEventListener("mousedown", (e) => e.preventDefault());
    k.addEventListener("click", () => { closeMenus(); m.remove(); bausteinEinsetzen(v, o.baustein); });
    m.appendChild(k);
  }
  document.body.appendChild(m);
  const r = (knopf && knopf.getBoundingClientRect().width ? knopf : document.querySelector(".mb-modal .mb-fenster") || document.body).getBoundingClientRect();
  menuUnter(m, r);
  m.style.left = Math.max(8, Math.min(r.left, viewW() - m.offsetWidth - 8)) + "px";
  m.hidden = false;
  openMenu = m;
}
/* Menü unter dem Knopf; passt es unten nicht, darüber – oder so hoch wie Platz ist (scrollt dann) */
function menuUnter(m, r) {
  m.style.maxHeight = "";
  const h = m.offsetHeight, unten = innerHeight - r.bottom - 12, oben = r.top - 12;
  if (h <= unten || unten >= oben) { m.style.top = r.bottom + 4 + "px"; if (h > unten) m.style.maxHeight = unten + "px"; }
  else { m.style.top = Math.max(8, r.top - 4 - Math.min(h, oben)) + "px"; if (h > oben) m.style.maxHeight = oben + "px"; }
}
const BEFEHL_AKTIONEN = Object.fromEntries(Object.entries(BEFEHLE).map(([id, b]) => [id, (v, knopf) => (b.art === "wahl" ? bausteinWahl(v, b, knopf) : bausteinEinsetzen(v, b))]));
function menueBefehl(id, knopf) {
  closeMenus();
  const f = BEFEHL_AKTIONEN[id];
  if (f) f(view, knopf); else toast(tr("Diese Funktion kommt in einer der nächsten Vorabversionen."));
}
const menue = initMenueleiste({ store, tr, istDesk: !!invoke, befehl: menueBefehl, translate: translateDom });
// Nach dem Update auf 0.16 einmal zeigen, wo man das neue Menü einstellt (nicht bei einer neuen Installation)
if (firstRun) store.set("menueHinweis016", true);
else if (!store.get("menueHinweis016", false)) setTimeout(() => { store.set("menueHinweis016", true); menue.hinweis(tr("Das Menü ist neu geordnet – mit ✎ Menü anpassen stellst du es dir ein.")); }, 1500);

/* ------------------------------------------------------------------ */
/* UI-Verdrahtung                                                      */
/* ------------------------------------------------------------------ */
let openMenu = null;
function closeMenus() { document.querySelectorAll(".menu").forEach((m) => (m.hidden = true)); document.querySelectorAll("[data-menu].open").forEach((b) => b.classList.remove("open")); openMenu = null; }
document.querySelectorAll("[data-act]").forEach((b) => {
  b.addEventListener("mousedown", (e) => e.preventDefault());
  b.addEventListener("click", () => { closeMenus(); ACTIONS[b.dataset.act](view, b.dataset.arg); });
});
/* Ausschalten per Klick: Cursor am Ende → nur weiter ohne Format tippen; Cursor mitten drin → ganzes Stück entfernen */
function formatOff(v, kind) {
  const st = v.state, sel = st.selection.main, text = st.doc.toString();
  if (sel.empty) {
    const list = kind === "size" ? parseSizeGroups(text).map((g) => ({ contentFrom: g.contentFrom, contentTo: g.contentTo, end: g.end }))
      : parseTwoArgCmds(text).filter((c) => (kind === "hl" ? c.cmd === "hlc" || c.cmd === "colorbox" : c.cmd === "textcolor")).map((c) => ({ contentFrom: c.contentFrom, contentTo: c.contentTo, end: c.contentTo + 1 }));
    let enc = null;
    for (const c of list) if (c.contentFrom <= sel.head && sel.head <= c.contentTo && (!enc || c.contentFrom >= enc.contentFrom)) enc = c;
    if (enc && sel.head === enc.contentTo) { v.dispatch({ selection: { anchor: enc.end } }); v.focus(); return true; }
    if (enc) v.dispatch({ selection: { anchor: enc.contentFrom, head: enc.contentTo } });
  }
  return kind === "size" ? applySize(v, "normalsize") : applyColor(v, kind === "hl" ? "hl" : "text", "");
}
const FMT_OFF = { "m-color": ["color", (v) => formatOff(v, "color")], "m-hl": ["hl", (v) => formatOff(v, "hl")], "m-size": ["size", (v) => formatOff(v, "size")] };
document.querySelectorAll("[data-menu]").forEach((b) => {
  b.addEventListener("mousedown", (e) => e.preventDefault());
  b.addEventListener("click", (e) => {
    // Aktive Farbe/Markierung/Grösse: Klick auf den Knopf schaltet sie aus, der Pfeil ▾ öffnet weiterhin das Menü
    const off = FMT_OFF[b.dataset.menu];
    const onCaret = !!e.target.closest(".caret");
    // Leuchtstift: Klick beendet den Markier-Modus, markiert die Auswahl in der letzten Farbe oder startet den Markier-Modus
    if (b.dataset.menu === "m-hl" && !onCaret && !app.classList.contains("mode-code")) {
      if (markMode) { closeMenus(); setMarkMode(null); view.focus(); return; }
      if (!fmtActive.hl) {
        closeMenus();
        if (view.state.selection.main.empty) { setMarkMode(hlLast); view.focus(); } else markRanges(view, hlLast);
        return;
      }
    }
    if (off && fmtActive[off[0]] && !onCaret) { closeMenus(); off[1](view); return; }
    const m = document.getElementById(b.dataset.menu);
    const wasOpen = !m.hidden;
    closeMenus();
    if (wasOpen) return;
    if (b.dataset.menu === "m-hl") syncThemeHl();
    if (b.dataset.menu === "m-size") fillSizeMenu();
    const r = b.getBoundingClientRect();
    m.hidden = false;
    menuUnter(m, r);
    m.style.left = Math.min(r.left, viewW() - m.offsetWidth - 8) + "px";
    b.classList.add("open");
    openMenu = m;
  });
});
document.addEventListener("mousedown", (e) => { if (openMenu && !openMenu.contains(e.target) && !e.target.closest("[data-menu]")) closeMenus(); });
for (const [id, kind] of [["custom-color", "color"], ["custom-hl", "hl"]]) {
  const inp = document.getElementById(id);
  inp.addEventListener("change", () => { closeMenus(); ACTIONS[kind](view, "HTML:" + inp.value.slice(1).toUpperCase()); });
}
/* Markier-Modus: nach dem Überstreichen mit der Maus (auch Doppelklick auf ein Wort) wird die Auswahl gleich markiert */
setHlLast(hlLast);
syncThemeHl();
let markDrag = false;
view.contentDOM.addEventListener("mousedown", (e) => { markDrag = !!markMode && e.button === 0; });
document.addEventListener("mouseup", () => {
  if (!markDrag) return;
  markDrag = false;
  setTimeout(() => { if (markMode && !document.querySelector(".app").classList.contains("mode-code") && !view.state.selection.main.empty) markRanges(view, markMode); }, 0);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && markMode && !view.hasFocus) setMarkMode(null); });

/* Schriftgrösse in pt (Menü «Aa»): eigene Zahl oder Schnellwahl; die LaTeX-Grössen (\small, \large …) stehen darunter */
const NAMED_PT = { 10: [5, 7, 8, 9, 10, 12, 14.4, 17.28, 20.74, 24.88], 11: [6, 8, 9, 10, 10.95, 12, 14.4, 17.28, 20.74, 24.88], 12: [6, 8, 10, 10.95, 12, 14.4, 17.28, 20.74, 24.88, 24.88] };
function namedPt(name) {
  const fs = docFs(), i = Object.keys(SIZES).indexOf(name);
  return NAMED_PT[fs] ? NAMED_PT[fs][i] : Math.round(SIZES[name] * fs * 10) / 10;
}
const fmtNum = (x) => String(Math.round(x * 100) / 100).replace(".", getLang() === "de" ? "," : ".");
function fillSizeMenu() {
  const st = view.state;
  const enc = enclosing(parseSizeGroups(st.doc.toString()), st.selection.main);
  const cur = !enc ? docFs() : typeof enc.size === "number" ? enc.size : namedPt(enc.size);
  document.getElementById("size-pt").value = Math.round(cur * 100) / 100;
  document.querySelectorAll("#m-size [data-sz]").forEach((s) => { s.textContent = "\\" + s.dataset.sz + " · " + fmtNum(namedPt(s.dataset.sz)) + " pt"; });
  document.querySelectorAll("#m-size .ptb").forEach((b) => b.classList.toggle("on", +b.dataset.arg.slice(3) === cur));
}
function applyPtInput() {
  const v = parseFloat(String(document.getElementById("size-pt").value).replace(",", "."));
  if (!(v >= 4 && v <= 120)) { toast(tr("Bitte eine Grösse zwischen 4 und 120 pt eingeben.")); return; }
  closeMenus();
  applySize(view, Math.round(v * 100) / 100);
}
document.getElementById("size-pt").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); applyPtInput(); } else if (e.key === "Escape") { closeMenus(); view.focus(); } });
document.getElementById("size-pt-ok").addEventListener("mousedown", (e) => e.preventDefault());
document.getElementById("size-pt-ok").addEventListener("click", applyPtInput);

/* Wortzähler unten rechts: Klick zeigt die Details (öffnet nach oben) */
{
  const b = document.getElementById("wc-info"), m = document.getElementById("m-wc");
  let wasOpen = false;
  b.addEventListener("mousedown", (e) => { e.preventDefault(); wasOpen = !m.hidden; });
  b.addEventListener("click", () => {
    closeMenus();
    if (wasOpen) return;
    updateWc();
    m.hidden = false;
    fillWcMenu();
    const r = b.getBoundingClientRect();
    m.style.top = Math.max(8, r.top - m.offsetHeight - 6) + "px";
    m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + "px";
    openMenu = m;
  });
  m.querySelectorAll("[data-wc]").forEach((c) => c.addEventListener("change", () => {
    store.set("wc", Object.assign(wcOpts(), { [c.dataset.wc]: c.checked }));
    updateWc();
  }));
  setTimeout(updateWc, 0);
}

/* Reiter der oberen Leiste */
function showTab(name) {
  document.querySelectorAll(".rtab").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
  document.querySelectorAll(".rpanel").forEach((p) => (p.hidden = p.dataset.panel !== name));
  closeMenus();
  store.set("tab", name);
}
document.querySelectorAll(".rtab[data-tab]").forEach((b) => {
  b.addEventListener("mousedown", (e) => e.preventDefault());
  b.addEventListener("click", () => showTab(b.dataset.tab));
});
{ const t = ({ page: "layout" })[store.get("tab", "start")] || store.get("tab", "start"); showTab(document.querySelector(`.rtab[data-tab="${t}"]`) ? t : "start"); }

/* Seiteneinstellungen */
const FONT_CSS = {
  "": "'CMU Serif', 'Latin Modern Roman', serif", lmodern: "'CMU Serif', 'Latin Modern Roman', serif", times: "'Times New Roman', Times, serif", palatino: "'Palatino Linotype', Palatino, 'Book Antiqua', serif",
  charter: "Charter, 'Bitstream Charter', Cambria, Georgia, serif", bookman: "'Bookman Old Style', Bookman, Georgia, serif",
  newcent: "'Century Schoolbook', 'New Century Schoolbook', Georgia, serif", utopia: "Utopia, 'Adobe Utopia', Cambria, Georgia, serif",
  libertine: "'Linux Libertine', 'Linux Libertine O', 'Libertinus Serif', Georgia, serif", garamond: "'EB Garamond', Garamond, 'Adobe Garamond Pro', serif",
  sans: "Arial, Helvetica, sans-serif", avant: "'Century Gothic', 'Avant Garde', 'URW Gothic', sans-serif", cmsans: "'CMU Sans Serif', 'Latin Modern Sans', Verdana, sans-serif",
  ...Object.fromEntries(Object.entries(WIN_FONTS).map(([k, f]) => [k, f.css])),
};
// Zeilenabstand wie im PDF (\baselineskip ≈ 1,2 × Schriftgrösse; setspace streckt entsprechend)
const LH = { "": 1.22, "1.15": 1.4, "1.5": 1.5, "2": 2.0 };
/* LaTeX-Standardränder (article, A4) je Schriftgrösse, in cm */
const LATEX_DEFAULT_M = { "10pt": { t: 3.6, b: 4.2, l: 4.4, r: 4.4 }, "11pt": { t: 3.6, b: 4.0, l: 4.2, r: 4.2 }, "12pt": { t: 3.6, b: 3.8, l: 3.6, r: 3.6 } };
function effectiveMargins() {
  const fs = Math.min(12, Math.max(10, Math.round(docFs())));
  return (meta.page && meta.page.m) || LATEX_DEFAULT_M[fs + "pt"];
}
function applyMargins() {
  const paper = document.querySelector(".paper");
  const d = paperDims();
  paper.style.setProperty("--pw", d.w); paper.style.setProperty("--ph", d.h);
  const pxPerCm = paper.clientWidth / d.w;
  paper.style.setProperty("--cm", pxPerCm + "px");
  paper.style.setProperty("--pt", pxPerCm / 28.4528 + "px");
  // Schrift im gleichen Massstab wie das Blatt: so bricht der Text an denselben Stellen um wie im PDF
  // («11pt» ist in LaTeX genau genommen 10.95 pt)
  const fsPx = Math.round((docFs() === 11 ? 10.95 : docFs()) * (pxPerCm * 2.54 / 72.27) * 100) / 100;
  paper.style.setProperty("--doc-fs", fsPx + "px");
  const m = effectiveMargins();
  const k = kopfPlatz(meta.page && meta.page.hf, m.t);
  paper.style.setProperty("--pad-t", Math.max(16, k.oben * pxPerCm) + "px");
  paper.style.setProperty("--kopf-ab", k.abstand);
  paper.style.setProperty("--pad-b", Math.max(16, m.b * pxPerCm) + "px");
  paper.style.setProperty("--pad-l", Math.max(12, m.l * pxPerCm) + "px");
  paper.style.setProperty("--pad-r", Math.max(12, m.r * pxPerCm) + "px");
}
new ResizeObserver(() => { applyMargins(); view.requestMeasure(); }).observe(document.querySelector(".paper"));

/* Zoom im Editor: Strg + Mausrad, Touchpad-Pinch, zwei Finger auf dem Touchscreen, Strg + Plus/Minus/0 oder die Knöpfe unten rechts. Das Blatt wird grösser,
   der Umbruch bleibt gleich wie im PDF (alles skaliert mit). */
const ZOOMS = [0.25, 0.33, 0.4, 0.5, 0.6, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4];
const ZMIN = 0.25, ZMAX = 4;
let zoom = +store.get("zoom", 1) || 1;
/* Zeile unter einer Bildschirmhöhe über das DOM bestimmen (stimmt auch, während das Blatt per CSS skaliert ist) */
function zoomAnchorAt(cy, visZoom) {
  const cr = view.contentDOM.getBoundingClientRect();
  if (cy < cr.top || cy > cr.bottom) return null;
  const pos = view.posAtCoords({ x: cr.left + cr.width / 2, y: cy }, false);
  if (pos == null) return null;
  const blk = view.lineBlockAt(pos), a = view.coordsAtPos(blk.from, 1), e = view.coordsAtPos(blk.to, -1);
  if (!a || !e) return null;
  const h = Math.max(1, e.bottom - a.top);
  return { from: blk.from, frac: Math.min(1, Math.max(0, (cy - a.top) / h)), cy, h, z: visZoom };
}
function setZoom(z, anchorY, pre, anchorX) {
  z = Math.min(ZMAX, Math.max(ZMIN, Math.round(z * 100) / 100));
  const stage = document.querySelector(".stage"), paperEl = document.getElementById("editor");
  // Waagrecht: welche Stelle des Blatts liegt unter dem Zeiger (ohne Zeiger: Mitte des Fensters)? Die bleibt dort.
  const sr0 = stage.getBoundingClientRect(), pr0 = paperEl.getBoundingClientRect();
  const ax = anchorX == null ? sr0.left + stage.clientWidth / 2 : sr0.left + anchorX;
  const fx = pre && pre.fx != null ? pre.fx : (ax - pr0.left) / Math.max(1, pr0.width);
  // Ankerpunkt exakt halten: welche Zeile (und wo darin) steht gerade unter dem Mauszeiger/den Fingern?
  // (ohne Zeiger, z.B. Strg+Plus: die Fenstermitte)
  const ay = anchorY == null ? stage.clientHeight / 2 : anchorY;
  const anchor = pre && !pre.none ? pre : zoomAnchorAt(sr0.top + ay, zoom);
  const rel = (stage.scrollTop + ay) / Math.max(1, stage.scrollHeight);
  zoom = z; store.set("zoom", z);
  document.documentElement.style.setProperty("--zoom", z);
  document.querySelector(".app").classList.toggle("zoom-wide", z > 1);
  document.getElementById("zoom-val").textContent = Math.round(z * 100) + " %";
  // Alles im selben Bild erledigen (neu messen, nachscrollen), damit nie eine falsche Stelle
  // oder eine leere Fläche aufblitzt
  applyMargins();
  if (anchor) {
    const yMargin = anchor.cy - stage.getBoundingClientRect().top - anchor.frac * anchor.h * (z / anchor.z);
    view.dispatch({ effects: EditorView.scrollIntoView(anchor.from, { y: "start", yMargin }) });
  }
  view.measure();
  if (!anchor) stage.scrollTop = rel * stage.scrollHeight - ay;
  const pr1 = paperEl.getBoundingClientRect();
  const sl = stage.scrollWidth > stage.clientWidth + 1 ? stage.scrollLeft + pr1.left + fx * pr1.width - ax : null;
  // CodeMirror scrollt beim senkrechten Anker auch waagrecht (zum Zeilenanfang) – danach nochmals setzen
  const keepX = () => { if (sl != null) stage.scrollLeft = sl; };
  keepX(); requestAnimationFrame(() => { keepX(); requestAnimationFrame(keepX); });
  queueFitPages();
}
function stepZoom(dir, anchorY) { setZoom(nextZoomStep(zoom, dir), anchorY); }
function nextZoomStep(z, dir) {
  const i = ZOOMS.findIndex((v) => v >= z - 0.001);
  return dir > 0 ? ZOOMS[Math.min(ZOOMS.length - 1, (ZOOMS[i] > z + 0.001 ? i : i + 1))] : ZOOMS[Math.max(0, (i < 0 ? ZOOMS.length : i) - 1)];
}
/* Flüssiges Zoomen: Während der Geste (Touchpad, Finger, Mausrad) wird das Blatt nur per CSS skaliert –
   das erledigt die Grafikkarte, auch mit vielen Bildern. Erst wenn die Bewegung kurz ruht, wird das
   Blatt einmal in der neuen Grösse neu aufgebaut (scharfe Schrift, richtige Seitenumbrüche). */
let zp = null;
function zoomPreview(goal, anchorY, anchorX) {
  goal = Math.min(ZMAX, Math.max(ZMIN, goal));
  const paper = document.getElementById("editor"), stage = document.querySelector(".stage");
  if (!zp) {
    const pr = paper.getBoundingClientRect(), sr = stage.getBoundingClientRect(), cy = sr.top + anchorY;
    const cx = anchorX == null ? sr.left + stage.clientWidth / 2 : sr.left + anchorX;
    zp = { base: zoom, anchorY, anchorX: cx - sr.left, timer: 0, pre: zoomAnchorAt(cy, zoom) }; // Anker vor dem Skalieren merken
    if (zp.pre) zp.pre.fx = (cx - pr.left) / Math.max(1, pr.width);
    else zp.fx = (cx - pr.left) / Math.max(1, pr.width);
    paper.style.transformOrigin = `${cx - pr.left}px ${cy - pr.top}px`;
    paper.style.willChange = "transform";
  }
  zp.goal = goal;
  paper.style.transform = `scale(${goal / zp.base})`;
  document.getElementById("zoom-val").textContent = Math.round(goal * 100) + " %";
  clearTimeout(zp.timer);
  zp.timer = setTimeout(commitZoomPreview, 240);
}
function commitZoomPreview() {
  if (!zp) return;
  const g = zp; zp = null;
  const paper = document.getElementById("editor"), stage = document.querySelector(".stage");
  paper.style.transform = ""; paper.style.willChange = ""; paper.style.transformOrigin = "";
  setZoom(g.goal, g.anchorY, g.pre || { fx: g.fx, none: true }, g.anchorX);
}
const zoomNow = () => (za ? za.ziel : zp ? zp.goal : zoom);
/* Mausrad-Stufen weich überblenden statt springen (etwa 130 ms, mit Abbremsen am Ende) */
let za = null;
function zoomAnimiert(ziel, anchorY, anchorX) {
  ziel = Math.min(ZMAX, Math.max(ZMIN, ziel));
  const von = zp ? zp.goal : zoom;
  if (za) { za.von = za.aktuell; za.t0 = performance.now(); za.ziel = ziel; return; }
  za = { von, ziel, aktuell: von, t0: performance.now() };
  // nächstes Bild: requestAnimationFrame, mit Zeitgeber als Rückfall (falls das Fenster gerade keine Bilder zeichnet)
  const weiter = () => { let los = false; const go = () => { if (!los) { los = true; schritt(); } }; requestAnimationFrame(go); setTimeout(go, 40); };
  const schritt = () => {
    if (!za) return;
    const t = Math.min(1, (performance.now() - za.t0) / 130), e = 1 - (1 - t) ** 3;
    za.aktuell = za.von * Math.pow(za.ziel / za.von, e);
    zoomPreview(za.aktuell, anchorY, anchorX);
    if (t < 1) weiter(); else za = null;
  };
  weiter();
}
const stageEl = document.querySelector(".stage");
stageEl.addEventListener("wheel", (e) => {
  if (!e.ctrlKey && !e.metaKey) return; // Touchpad-Pinch kommt als Mausrad mit Strg
  e.preventDefault();
  const r = e.currentTarget.getBoundingClientRect();
  const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  // Mausrad (grosse, ganze Schritte) → eine Zoomstufe; Touchpad (viele kleine Werte) → stufenlos
  if (Math.abs(dy) >= 50 && Number.isInteger(e.deltaY)) zoomAnimiert(nextZoomStep(zoomNow(), dy < 0 ? 1 : -1), e.clientY - r.top, e.clientX - r.left);
  // Touchpad-Pinch: Chromium meldet deltaY = −100·ln(Faktor) – mit 0.01 folgt das Blatt also genau den Fingern
  else { za = null; zoomPreview(zoomNow() * Math.exp(-dy * 0.01), e.clientY - r.top, e.clientX - r.left); }
}, { passive: false });
/* Touchscreen: mit zwei Fingern auseinander-/zusammenziehen */
const touchPts = new Map();
let pinch = null;
const ptDist = () => { const [a, b] = [...touchPts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
stageEl.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2) {
    const r = stageEl.getBoundingClientRect(), [a, b] = [...touchPts.values()];
    pinch = { d: Math.max(20, ptDist()), z: zoomNow(), y: (a.y + b.y) / 2 - r.top, x: (a.x + b.x) / 2 - r.left };
  }
}, true);
stageEl.addEventListener("pointermove", (e) => {
  if (!touchPts.has(e.pointerId)) return;
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touchPts.size === 2) { e.preventDefault(); zoomPreview(pinch.z * ptDist() / pinch.d, pinch.y, pinch.x); }
}, true);
const touchEnd = (e) => { touchPts.delete(e.pointerId); if (touchPts.size < 2 && pinch) { pinch = null; clearTimeout(zp?.timer); commitZoomPreview(); } };
stageEl.addEventListener("pointerup", touchEnd, true);
stageEl.addEventListener("pointercancel", touchEnd, true);
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") { e.preventDefault(); stepZoom(1); }
  else if (e.key === "-" || e.code === "NumpadSubtract") { e.preventDefault(); stepZoom(-1); }
  else if (e.key === "0" || e.code === "Numpad0") { e.preventDefault(); setZoom(1); }
});
document.getElementById("zoom-in").onclick = () => stepZoom(1);
document.getElementById("zoom-out").onclick = () => stepZoom(-1);
document.getElementById("zoom-val").onclick = () => setZoom(1);
setZoom(zoom);
function applyPageLook() {
  const pg = meta.page || {};
  const paper = document.querySelector(".paper");
  applyMargins();
  paper.style.setProperty("--doc-font", FONT_CSS[pg.font || ""] || "var(--serif)");
  paper.style.setProperty("--doc-lh", LH[pg.spacing || ""] || 1.22);
  view.requestMeasure();
}
function fillPageInputs() {
  const pg = meta.page || {};
  const m = pg.m;
  const preset = !m ? "" : m.t === m.b && m.b === m.l && m.l === m.r && ["2", "2.5", "3"].includes(fmtCm(m.t)) ? fmtCm(m.t) + "cm" : "custom";
  document.getElementById("pg-margin").value = preset;
  const eff = effectiveMargins();
  for (const k of ["t", "b", "l", "r"]) document.getElementById("pg-m" + k).value = fmtCm(eff[k]);
  document.getElementById("pg-mbox").classList.toggle("is-default", !m);
  document.getElementById("pg-spacing").value = pg.spacing || "";
  document.getElementById("pg-enter").checked = enterBreakOn();
  document.getElementById("pg-paper").value = paperKey();
  document.getElementById("pg-orient").value = isLandscape() ? "landscape" : "portrait";
  document.getElementById("pg-font").value = pg.font || "";
  document.getElementById("pg-size").value = String(docFs());
  applyPageLook();
}
function setMargins(m) {
  meta.page = Object.assign({}, meta.page, { m });
  store.set("meta", meta); markDirty(); fillPageInputs(); updateSidebar(); schedulePreview();
}
document.getElementById("pg-margin").addEventListener("change", (e) => {
  const v = e.target.value;
  if (v === "") setMargins(undefined);
  else if (v === "custom") setMargins({ ...effectiveMargins() });
  else { const x = parseFloat(v); setMargins({ t: x, b: x, l: x, r: x }); }
});
for (const k of ["t", "b", "l", "r"]) {
  document.getElementById("pg-m" + k).addEventListener("change", (e) => {
    const v = parseFloat(String(e.target.value).replace(",", "."));
    if (!(v >= 0 && v <= 10)) { fillPageInputs(); return; }
    setMargins({ ...effectiveMargins(), [k]: v });
  });
}
for (const k of ["spacing", "font"]) {
  document.getElementById("pg-" + k).addEventListener("change", (e) => {
    meta.page = Object.assign({}, meta.page, { [k]: e.target.value });
    store.set("meta", meta); markDirty(); applyPageLook(); updateSidebar(); schedulePreview();
  });
}
document.getElementById("pg-spell").checked = spellOn();
document.getElementById("pg-spell").addEventListener("change", (e) => { store.set("spell", e.target.checked); spellSync(); view.focus(); });
document.getElementById("pg-auto").checked = autoOn();
document.getElementById("pg-auto").addEventListener("change", (e) => { store.set("autokorr", e.target.checked); view.focus(); });
/* Gerade Anführungszeichen im ganzen Dokument korrigieren (ein Rückgängig-Schritt) */
document.getElementById("btn-quotes").addEventListener("click", () => {
  const st = view.state;
  const changes = quoteChanges(st.doc.toString(), 0, langKey(), (p) => inPlainText(st, p, true));
  if (!changes.length) { status(tr("Keine geraden Anführungszeichen gefunden"), "ok"); view.focus(); return; }
  view.dispatch({ changes, userEvent: "texray.quotes" });
  status(changes.length === 1 ? tr("1 Anführungszeichen korrigiert") : tr("{0} Anführungszeichen korrigiert", changes.length), "ok");
  view.focus();
});
document.getElementById("pg-enter").addEventListener("change", (e) => {
  meta.page = Object.assign({}, meta.page, { enterBreak: e.target.checked });
  store.set("meta", meta); markDirty(); updateSidebar(); schedulePreview(); view.dispatch({ effects: refresh.of(null) });
});
document.getElementById("pg-paper").addEventListener("change", (e) => {
  meta.page = Object.assign({}, meta.page, { paper: e.target.value });
  store.set("meta", meta); markDirty(); fillPageInputs(); updateSidebar(); schedulePreview();
});
document.getElementById("pg-orient").addEventListener("change", (e) => {
  meta.page = Object.assign({}, meta.page, { landscape: e.target.value === "landscape" });
  store.set("meta", meta); markDirty(); fillPageInputs(); updateSidebar(); schedulePreview();
});
document.getElementById("pg-size").addEventListener("change", (e) => {
  // jede Grösse von 6 bis 40 pt (auch halbe); 10/11/12 über die Klasse, andere über scrextend
  const fs = Math.round(parseFloat(String(e.target.value).replace(",", ".")) * 2) / 2;
  if (!(fs >= 6 && fs <= 40)) { fillPageInputs(); toast(tr("Bitte eine Grösse zwischen 6 und 40 pt eingeben.")); return; }
  meta.page = Object.assign({}, meta.page, { fs });
  store.set("meta", meta); markDirty(); fillPageInputs(); updateSidebar(); schedulePreview(); view.dispatch({ effects: refresh.of(null) });
});
/* Ältere Einstellungen: Grösse stand in clsOpts */
if (!meta.page || !meta.page.fs) {
  const fs = sizeFromOpts(meta.clsOpts);
  meta.page = Object.assign({}, meta.page, { fs: fs || (isKoma() ? 11 : 10) });
  meta.clsOpts = stripSizeOpts(meta.clsOpts).join(",");
  store.set("meta", meta);
}
fillPageInputs();

const app = document.querySelector(".app");
function setMode(code) {
  view.dispatch({ effects: modeComp.reconfigure(code ? codeMode : writeMode) });
  app.classList.toggle("mode-code", code);
  spellSync();
  queueFitPages();
  document.getElementById("m-write").classList.toggle("on", !code);
  document.getElementById("m-code").classList.toggle("on", code);
  view.focus();
}
document.getElementById("m-write").onclick = () => setMode(false);
document.getElementById("m-code").onclick = () => setMode(true);

const META_KEYS = ["title", "author", "date", "cls", "name", "extra", "lang"];
function fillMetaInputs() {
  if (typeof fillEinstInputs === "function") try { fillEinstInputs(); } catch {}
  for (const k of META_KEYS) {
    const input = document.getElementById("meta-" + k);
    if (k === "cls" && ![...input.options].some((o) => o.value === meta.cls)) input.add(new Option(meta.cls, meta.cls));
    input.value = meta[k] ?? (k === "lang" ? "de" : "");
  }
}
for (const k of META_KEYS) {
  const input = document.getElementById("meta-" + k);
  input.addEventListener("input", () => { meta[k] = input.value; store.set("meta", meta); markDirty(); view.dispatch({ effects: refresh.of(null) }); schedulePreview(); if (k === "cls") fillPageInputs(); if (k === "lang") {
      if (isDefaultTitle(meta.title)) { meta.title = DEFAULT_TITLES[docLang()]; store.set("meta", meta); document.getElementById("meta-title").value = meta.title; view.dispatch({ effects: refresh.of(null) }); }
      updateSidebar();
    } });
}
fillMetaInputs();

/* Neue Einstellungen in Layout und Dokument (0.16): Feld → meta.ein → Präambel (dokeinstellungen.js) */
const EINST_FELDER = {
  "pg-druck": ["druck", (v) => v], "pg-spalten": ["spalten", (v) => +v], "pg-absatz": ["absatz", (v) => v], "pg-seitenzahlen": ["seitenzahlen", (v) => v],
  "meta-subtitle": ["untertitel", (v) => v], "doc-nummer": ["nummerTiefe", (v) => (v === "" ? null : +v)], "doc-toctiefe": ["tocTiefe", (v) => (v === "" ? null : +v)],
  "doc-prokapitel": ["proKapitel", (v) => v === "1"], "doc-links": ["links", (v) => v || null],
  "doc-wasserzeichen": ["wasserzeichen", null], "doc-zeilennummern": ["zeilennummern", null],
};
function fillEinstInputs() {
  const e = einst();
  for (const [id, [k]] of Object.entries(EINST_FELDER)) {
    const f = document.getElementById(id);
    if (!f) continue;
    if (f.type === "checkbox") f.checked = !!e[k];
    else f.value = e[k] === null ? "" : typeof e[k] === "boolean" ? (e[k] ? "1" : "") : String(e[k]);
  }
}
for (const [id, [k, wert]] of Object.entries(EINST_FELDER)) {
  const f = document.getElementById(id);
  if (!f) continue;
  f.addEventListener(f.tagName === "INPUT" && f.type !== "checkbox" ? "input" : "change", () => {
    const e = { ...einst(), [k]: f.type === "checkbox" ? f.checked : wert(f.value) };
    meta.ein = Object.keys(STANDARD_EINST).some((x) => e[x] !== STANDARD_EINST[x]) ? e : undefined;
    store.set("meta", meta); markDirty(); updateSidebar(); schedulePreview(); view.dispatch({ effects: refresh.of(null) });
  });
}
fillEinstInputs();

const modal = document.getElementById("modal");
document.getElementById("show-tex").onclick = () => {
  document.getElementById("tex-out").textContent = fullTex();
  modal.hidden = false;
};
document.getElementById("modal-close").onclick = () => (modal.hidden = true);
modal.addEventListener("mousedown", (e) => { if (e.target === modal) modal.hidden = true; });
document.getElementById("tex-copy").onclick = async (e) => {
  try { await navigator.clipboard.writeText(fullTex()); e.target.textContent = tr("Kopiert ✓"); }
  catch { e.target.textContent = tr("Bitte manuell markieren"); }
  setTimeout(() => (e.target.textContent = tr("Kopieren")), 1600);
};
document.getElementById("reset-sample").onclick = () => {
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: sampleFor(getLang()) } });
  meta.lang = docLangFor(getLang());
  meta.title = DEFAULT_TITLES[meta.lang];
  store.set("meta", meta);
  fillMetaInputs();
  updateSidebar();
  view.dispatch({ effects: refresh.of(null) });
};
document.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.hidden = true; });

/* ------------------------------------------------------------------ */
/* Desktop (Tauri): Dateien und PDF                                    */
/* ------------------------------------------------------------------ */

function fileName(p) { return p ? p.split(/[\\/]/).pop() : null; }
function markDirty() {
  if (!invoke) return;
  scheduleAutosave();
  if (desk.dirty) return;
  desk.dirty = true; updateTitle();
}
/* Inhalt der geöffneten Datei: Teildateien (ohne \documentclass) roh, sonst ganze LaTeX-Datei */
function docText() { if (!desk.raw) return fullTex(); const roh = view.state.doc.toString(), t = blanksToSpace(/\.tex$/i.test(desk.path || "") ? textZeichen(roh) : roh); return wrapEmoji(enterBreakOn() ? addLineBreaks(t) : t); }
const inProject = () => !!(projects && projects.project && desk.path);
/* Autosave: Projektdateien 1 Sekunde nach der letzten Änderung speichern */
let autosaveTimer = null;
function scheduleAutosave() {
  if (!inProject()) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(autoSave, 1000);
}
let autosaving = null;
async function autoSave() {
  clearTimeout(autosaveTimer);
  if (!desk.dirty || !desk.path) return true;
  if (autosaving) { await autosaving; if (!desk.dirty) return true; }
  const path = desk.path, text = docText(), ver = view.state.doc;
  autosaving = (async () => {
    try {
      await invoke("write_project_file", { path, content: text });
      await saveMainSettings();
      if (desk.path === path && view.state.doc === ver) { desk.dirty = false; updateTitle(); }
      return true;
    } catch (e) { status(tr("Automatisches Speichern fehlgeschlagen: {0}", e), "err"); return false; }
  })();
  const ok = await autosaving; autosaving = null;
  return ok;
}
/* Teildatei offen und Einstellungen geändert → Präambel der Hauptdatei neu schreiben */
async function saveMainSettings() {
  const main = projects && projects.project && projects.project.main;
  if (!desk.raw || !main || mainMetaJSON === null || JSON.stringify(meta) === mainMetaJSON) return;
  const src = await invoke("read_path", { path: main });
  if (!/\\begin\{document\}/.test(src)) return;
  await invoke("write_project_file", { path: main, content: buildTex(parseTex(src).body).tex });
  mainMetaJSON = JSON.stringify(meta);
}

/* Alles sichern, bevor eine andere Datei geöffnet oder ein Update installiert wird */
async function flushSave() {
  if (!invoke || !desk.dirty) return true;
  if (inProject()) return autoSave();
  if (desk.path) return saveDoc(false);
  return true;
}
function updateTitle() {
  if (!invoke) return;
  const n = fileName(desk.path) || tr("Unbenannt");
  document.getElementById("file-state").textContent = desk.dirty ? (inProject() ? tr("wird gespeichert …") : tr("nicht gespeichert")) : desk.path ? tr("gespeichert") : "";
  document.title = (desk.dirty ? "• " : "") + n + " – TexRay";
  document.getElementById("file-name").textContent = n;
}
function status(msg, kind) {
  const s = document.getElementById("pdf-status");
  s.textContent = msg; s.className = "pdf-status " + (kind || "");
}

const ERR_DE = [
  [/Undefined control sequence/i, "Unbekannter Befehl"],
  [/Missing \$ inserted/i, "Ein $ fehlt (Formelzeichen ausserhalb einer Formel?)"],
  [/Missing \} inserted/i, "Eine schliessende Klammer } fehlt"],
  [/Missing \{ inserted/i, "Eine öffnende Klammer { fehlt"],
  [/Extra \}, or forgotten/i, "Eine Klammer } zu viel"],
  [/File `([^']+)' not found/i, "Datei nicht gefunden: $1"],
  [/Environment (\S+) undefined/i, "Unbekannte Umgebung: $1"],
  [/There's no line here to end/i, "\\\\ an einer Stelle ohne Zeile"],
];
function germanize(msg) {
  if (getLang() !== "de") return msg;   // andere Sprachen: Originalmeldung (Englisch)
  for (const [re, de] of ERR_DE) if (re.test(msg)) return msg.replace(re, de);
  return msg;
}
const GENERIC_ERR = /^(halted on potentially-recoverable error|the (TeX|XeTeX) engine had an (unrecoverable )?error|something bad happened inside (TeX|XeTeX))/i;
function parseLog(log, bodyLine) {
  const out = [];
  let generic = false;
  const doc = view.state.doc;
  for (const m of log.matchAll(/^(error|warning): (?:[^\n]*?\.tex:(\d+): )?(.*)$/gm)) {
    if (m[1] === "warning" && !m[2]) continue;
    // Harmlos: Paketdateien mit Latin-1-Zeichen in Kommentaren (Zeilennummer gehört zur Paketdatei)
    if (/Invalid UTF-8 byte or sequence/i.test(m[3])) continue;
    if (!m[3].trim()) continue;
    // Underfull: nur Schönheitsfehler. Overfull: verständlich erklären, Kleinigkeiten (< 1 pt) weglassen
    if (/^Underfull \\[hv]box/.test(m[3])) continue;
    const of = /^Overfull \\hbox \(([\d.]+)pt too wide\)/.exec(m[3]);
    if (of) {
      if (parseFloat(of[1]) < 1) continue;
      let ln = m[2] ? +m[2] - bodyLine + 1 : 0;
      out.push({ pos: ln >= 1 && ln <= doc.lines ? doc.line(ln).from : 0, msg: tr("Hier ragt etwas {0} pt über den rechten Rand – meist ein sehr langes Wort, eine breite Formel oder Grafik", Math.round(parseFloat(of[1]))), level: "warn" });
      continue;
    }
    if (GENERIC_ERR.test(m[3].trim())) { generic = true; continue; }
    let pos = 0, line = m[2] ? +m[2] - bodyLine + 1 : 0;
    if (line >= 1 && line <= doc.lines) pos = doc.line(line).from;
    out.push({ pos, msg: tr("PDF: {0}", germanize(m[3].trim())), level: m[1] === "error" ? "error" : "warn" });
  }
  // Nur allgemeine Meldungen («something bad happened inside XeTeX» …): eine verständliche Notiz statt Fachchinesisch
  if (generic && !out.some((h) => h.level === "error")) out.unshift({ pos: 0, msg: tr("PDF: LaTeX ist abgebrochen. Details stehen im Protokoll unter dem PDF."), level: "error" });
  return out.slice(0, 20);
}

async function saveDoc(saveAs) {
  if (!invoke) return false;
  if (!saveAs && inProject()) { desk.dirty = true; return autoSave(); }
  const alt = desk.path, inhalt = docText();
  const res = await invoke("save_file", { path: saveAs ? null : desk.path, content: inhalt });
  if (!res) return false;
  // in einen anderen Ordner gespeichert: Bilder, Logo, Zeichnungen und .bib mitnehmen
  if (res !== alt) { try { await invoke("bring_files", { from: alt || null, to: res, content: inhalt }); } catch (e) { console.warn(e); } }
  desk.path = res; desk.dirty = false; store.set("path", res); updateTitle();
  return true;
}

async function compileDoc() {
  if (!invoke || desk.busy) return;
  desk.busy = true;
  showPdfPane(true);
  const btn = document.getElementById("btn-pdf");
  btn.classList.add("busy");
  status(store.get("compiledOnce", false) ? tr("PDF wird erstellt …") : tr("Erstes Mal: LaTeX-Pakete werden heruntergeladen, das kann 1–2 Minuten dauern …"));
  try {
    let tg = await compileTarget();
    if (await offerBiber(tg.tex)) tg = await compileTarget(); // mit Biber neu zusammensetzen
    const { tex, bodyLine } = tg;
    if (tg.path && tg.path === desk.path) { desk.dirty = false; updateTitle(); }
    const tracker = { changes: null, doc: view.state.doc };
    changeTrackers.add(tracker);
    let r;
    const t0 = performance.now();
    try { r = await invoke("compile", { content: tex, path: tg.path, search: imgBase() || null }); }
    finally { changeTrackers.delete(tracker); }
    if (r.log !== "TECTONIC_MISSING") {
      const ms = Math.round(performance.now() - t0);
      const ok = !!r.pdf && !/^error: /m.test(r.log || "");
      lastCompile = { tex, log: r.log || "", ok, ms, at: Date.now() };
      merkeLauf({ at: Date.now(), ms, ok, preview: false, pages: r.pages || 0 });
      if (steuerung) steuerung.countCompile({ ms, ok, log: r.log });
    }
    if (r.log !== "TECTONIC_MISSING") { if (tg.other) setPageInfo(r.pages === 1 ? tr("1 Seite") : tr("{0} Seiten", r.pages), "ok"); else applyBreaks(r, bodyLine, tracker); }
    if (r.log === "TECTONIC_MISSING") {
      status(tr("Tectonic wurde nicht gefunden. Führe setup.bat erneut aus."), "err");
      return;
    }
    compileHints = tg.other ? parseLog(r.log, 1e9) : parseLog(r.log, bodyLine);
    updateSidebar();
    document.getElementById("pdf-log").textContent = r.log;
    if (r.pdf) {
      store.set("compiledOnce", true);
      desk.pdfOkAt = Date.now();
      if (!/^!|TeX capacity exceeded|Emergency stop/m.test(r.log || "")) markDocPkgsReady(tex);
      const bytes = Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0));
      if (desk.pdfUrl) URL.revokeObjectURL(desk.pdfUrl);
      desk.pdfUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      document.getElementById("pdf-frame").src = desk.pdfUrl;
      desk.pdfPath = r.pdf_path;
      if (zeichnen) zeichnen.pdfNeu();
      status(compileHints.some((h) => h.level === "error") ? tr("PDF erstellt, aber mit Fehlern") : tr("PDF aktuell ✓"), compileHints.length ? "warn" : "ok");
    } else {
      status(tr("PDF konnte nicht erstellt werden. Siehe Hinweise links."), "err");
    }
  } catch (e) {
    status(tr("Fehler: {0}", e), "err");
  } finally {
    desk.busy = false; btn.classList.remove("busy");
  }
}

function applyBreaks(r, bodyLine, tracker) {
  if (!r.pages) return;
  const list = [];
  (r.page_starts || []).forEach((L, i) => {
    const n = L - bodyLine + 1;
    if (n > tracker.doc.lines) return;
    let pos = n < 1 ? 0 : tracker.doc.line(n).from;
    if (tracker.changes) pos = tracker.changes.mapPos(pos, -1);
    list.push({ pos, page: i + 2 });
  });
  pageCount = r.pages;
  for (const k of [...pageExtra.keys()]) if (k > r.pages) pageExtra.delete(k);
  view.dispatch({ effects: setBreaks.of(list) });
  view.dispatch({ effects: refresh.of(null) }); // Seitenzahlen in Verweisen (\pageref) aktualisieren
  queueFitPages();
  setPageInfo(r.pages === 1 ? tr("1 Seite") : tr("{0} Seiten", r.pages), "ok");
}

/* Live-Vorschau: nach einer Tipp-Pause im Hintergrund kompilieren (Temp-Ordner) */
let previewTimer = null, previewBusy = false, previewAgain = false;
function liveOn() { return store.get("live", true); }
function setPageInfo(text, kind) {
  const e = document.getElementById("page-info-text");
  if (!e) return;
  e.textContent = text;
  document.getElementById("page-info").className = "page-info desk-only " + (kind || "");
}
function schedulePreview() {
  if (!invoke || !liveOn() || (steuerung && !steuerung.feature("livevorschau"))) return;
  clearTimeout(previewTimer);
  setPageInfo(tr("Wird aktualisiert …"), "stale");
  previewTimer = setTimeout(runPreview, 700);
}
async function runPreview() {
  if (previewBusy || desk.busy) { previewAgain = true; return; }
  previewBusy = true; previewAgain = false;
  setPageInfo(tr("Seitenumbrüche werden berechnet …"), "busy");
  const tracker = { changes: null, doc: view.state.doc };
  changeTrackers.add(tracker);
  try {
    const tg = await compileTarget(true);
    const { tex, bodyLine } = tg;
    const t0 = performance.now();
    const r = await invoke("compile", { content: tex, path: tg.path, preview: true, search: imgBase() || null });
    if (r.log === "TECTONIC_MISSING") { setPageInfo(tr("Tectonic fehlt"), "err"); return; }
    merkeLauf({ at: Date.now(), ms: Math.round(performance.now() - t0), ok: !!r.pages && !/^error: /m.test(r.log || ""), preview: true, pages: r.pages || 0 });
    await idleFor(600); // Ergebnis erst in einer Tipp-Pause einarbeiten (Seitenumbrüche, Hinweise), damit das Tippen nicht stockt
    // Vorschau rechnet nur einen Durchlauf: fehlende Verweise/Zitate sind dort normal, nicht melden
    compileHints = (tg.other ? parseLog(r.log, 1e9) : parseLog(r.log, bodyLine)).filter((h) => !/undefined|nicht definiert|Unbekannt|unbekannt|There were undefined/i.test(h.msg));
    updateSidebar();
    if (r.pages && tg.other) setPageInfo((r.pages === 1 ? tr("1 Seite") : tr("{0} Seiten", r.pages)) + " · " + tr("ganzes Projekt"), "ok");
    else if (r.pages) applyBreaks(r, bodyLine, tracker);
    else setPageInfo(tr("Vorschau fehlgeschlagen – siehe Hinweise"), "err");
  } catch (e) {
    setPageInfo(tr("Vorschau-Fehler"), "err");
  } finally {
    changeTrackers.delete(tracker);
    previewBusy = false;
    if (previewAgain) schedulePreview();
  }
}

/* Was wird kompiliert? Bei Teildateien (Kapitel, .bib …) die Hauptdatei des Projekts */
async function compileTarget(preview) {
  const main = projects && projects.project && projects.project.main;
  if (desk.raw && main && !samePathJs(main, desk.path)) {
    if (!preview) await flushSave(); else if (desk.dirty) await autoSave();
    // Hauptdatei mit den aktuellen Einstellungen und den Paketen aller Dateien neu zusammensetzen
    const src = await invoke("read_path", { path: main });
    const p = parseTex(src);
    const tex = /\\begin\{document\}/.test(src) ? buildTex(p.body).tex : src;
    return { tex, bodyLine: 1, path: main, other: true };
  }
  // Teildatei ohne Projekt: in einem Temp-Ordner kompilieren, die Datei selbst nie überschreiben
  if (desk.raw) return { ...buildTex(), path: null, other: false };
  return { ...buildTex(), path: desk.path, other: false };
}
function samePathJs(a, b) { return !!a && !!b && a.replace(/\//g, "\\").toLowerCase() === b.replace(/\//g, "\\").toLowerCase(); }
function isFullDoc(src) { return /\\documentclass|\\begin\{document\}/.test(src); }
/* Nach dem Laden einer Datei beginnt der Rückgängig-Verlauf neu: Sonst holt Ctrl+Z den Text der vorher geöffneten Datei
   in die neue zurück (und in geteilten Dokumenten an alle anderen) */
function verlaufLeeren() {
  view.dispatch({ effects: verlauf.reconfigure([]) });
  view.dispatch({ effects: verlauf.reconfigure(history()) });
}
let docHookBefore = null, docHookAfter = null, imageHook = null; // für geteilte Dokumente (social.js)
function loadDoc(path, content) {
  if (zeichnen) zeichnen.aus();
  if (path) { docClosed = false; if (backstage) { backstage.remember(path); backstage.docLoaded(); } if (adminApp) setTimeout(() => adminApp.dokument(), 0); }
  if (docHookBefore) docHookBefore(); // gemeinsames Bearbeiten zuerst beenden, sonst würde das Laden als Änderung verschickt
  const isMain = !!(path && projects && projects.project && samePathJs(projects.project.main, path));
  desk.raw = !!path && !isFullDoc(content) && !(isMain && content.trim() === "");
  document.body.classList.toggle("raw-file", desk.raw);
  if (desk.raw) {
    mainMetaJSON = null;
    const mainPath = projects && projects.project && projects.project.main;
    if (mainPath && invoke) invoke("read_path", { path: mainPath }).then((src) => {
      // Einstellungen (Pakete, Seite, Titel …) gehören zur Hauptdatei
      const p = parseTex(src);
      Object.assign(meta, { title: "", author: "", date: "", cls: "article", clsOpts: "", extra: "", page: {}, lang: "de", ein: undefined }, p.meta, { name: meta.name });
      store.set("meta", meta); fillMetaInputs(); fillPageInputs(); updateSidebar();
      mainMetaJSON = JSON.stringify(meta);
    }).catch(() => {});
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: spaceToBlanks(content.replace(/\r\n/g, "\n")) }, selection: { anchor: 0 } });
    verlaufLeeren();
    desk.path = path; desk.dirty = false; store.set("path", path); compileHints = []; updateTitle(); updateSidebar();
    view.dispatch({ effects: setBreaks.of([]) });
    schedulePreview();
    if (zeichnen) zeichnen.laden();
    if (docHookAfter) setTimeout(docHookAfter, 0);
    return;
  }
  const p = parseTex(content);
  Object.assign(meta, { title: "", author: "", date: "", cls: "article", clsOpts: "", extra: "", page: {}, lang: "de", ein: undefined }, p.meta, { name: meta.name });
  store.set("meta", meta);
  fillMetaInputs();
  fillPageInputs();
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: p.body }, selection: { anchor: p.body.length } });
  verlaufLeeren();
  desk.path = path; desk.dirty = false; store.set("path", path); compileHints = []; updateTitle(); updateSidebar();
  view.dispatch({ effects: setBreaks.of([]) });
  schedulePreview();
  if (zeichnen) zeichnen.laden();
  setTimeout(prepareDocPkgs, 600);
  if (docHookAfter) setTimeout(docHookAfter, 0);
}

function showPdfPane(on) {
  app.classList.toggle("with-pdf", on);
  document.getElementById("btn-pane").classList.toggle("on", on);
}

if (invoke) {
  document.body.classList.add("desktop");
  /* Neues Projekt im Projektordner (Dokumente\TexRay) */
  document.getElementById("btn-new").onclick = () => backstage.open("start");
  document.getElementById("btn-open").onclick = async () => {
    const r = await invoke("open_file");
    if (!r) return;
    await flushSave();
    loadDoc(r.path, r.content);
    if (projects) projects.setProjectFor(r.path).then(updateTitle);
  };
  document.getElementById("btn-save").onclick = () => saveDoc(false);
  document.getElementById("btn-pdf").onclick = compileDoc;
  document.getElementById("btn-pane").onclick = () => showPdfPane(!app.classList.contains("with-pdf"));
  /* PDF-Fenster breiter/schmaler ziehen */
  const rz = document.getElementById("pdf-resize");
  const setPdfW = (px, save = true) => {
    if (!px) { app.style.removeProperty("--pdfw"); if (save) store.set("pdfW", 0); return; }
    const side = document.querySelector(".side"), sw = side && getComputedStyle(side).display !== "none" ? side.offsetWidth : 0;
    const max = Math.max(240, viewW() - sw - 320), w = Math.round(Math.min(max, Math.max(240, px)));
    app.style.setProperty("--pdfw", w + "px"); if (save) store.set("pdfW", w);
  };
  if (store.get("pdfW", 0)) setPdfW(store.get("pdfW", 0), false);
  /* Fenster kleiner gemacht: gewünschte PDF-Breite so weit nötig einschränken (die Einstellung selbst bleibt) */
  let pdfWT = null;
  addEventListener("resize", () => { clearTimeout(pdfWT); pdfWT = setTimeout(() => { const p = store.get("pdfW", 0); if (p) setPdfW(p, false); }, 60); });
  rz.addEventListener("pointerdown", (e) => {
    e.preventDefault(); rz.setPointerCapture(e.pointerId); document.body.classList.add("pdf-resizing");
    const move = (ev) => setPdfW(document.documentElement.dir === "rtl" ? ev.clientX : viewW() - ev.clientX);
    const up = () => { rz.removeEventListener("pointermove", move); rz.removeEventListener("pointerup", up); document.body.classList.remove("pdf-resizing"); applyMargins(); view.requestMeasure(); };
    rz.addEventListener("pointermove", move); rz.addEventListener("pointerup", up);
  });
  rz.addEventListener("dblclick", () => { setPdfW(0); applyMargins(); view.requestMeasure(); });
  document.getElementById("btn-extern").onclick = () => desk.pdfPath && invoke("open_external", { path: desk.pdfPath });
  document.getElementById("btn-log").onclick = () => document.getElementById("pdf-log").classList.toggle("open");
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); (async () => { if (await saveDoc(e.shiftKey)) compileDoc(); })(); }
    else if (mod && e.key === "Enter") { e.preventDefault(); compileDoc(); }
    else if (mod && e.key.toLowerCase() === "o") { e.preventDefault(); document.getElementById("btn-open").click(); }
  });
  const liveBtn = document.getElementById("live-toggle");
  const syncLive = (syncLiveLabel = () => { liveBtn.textContent = liveOn() ? tr("Live an") : tr("Live aus"); liveBtn.classList.toggle("on", liveOn()); });
  liveBtn.addEventListener("mousedown", (e) => e.preventDefault());
  liveBtn.onclick = () => { store.set("live", !liveOn()); syncLive(); if (liveOn()) schedulePreview(); else { clearTimeout(previewTimer); setPageInfo(tr("Live-Vorschau aus")); } };
  syncLive();
  setTimeout(() => { if (liveOn()) schedulePreview(); else setPageInfo(tr("Live-Vorschau aus")); }, 300);
  projects = initProjects({
    labelSlug: fileLabelSlug,
    imageSnippet,
    invoke, store, $: (id) => document.getElementById(id),
    openFile: openPath,
    insertText: (t) => { const at = view.state.selection.main.head; const line = view.state.doc.lineAt(at); const pos = line.text.trim() ? line.to : line.from; const ins = (line.text.trim() ? "\n" : "") + t; view.dispatch({ changes: { from: pos, insert: ins }, selection: { anchor: pos + ins.length }, scrollIntoView: true }); view.focus(); },
    onRenamed: (from, to) => {
      // Gemerkte Pfade nachführen: «Zuletzt geöffnet» und Verknüpfungen zu geteilten Projekten
      const f0 = from.toLowerCase();
      const moved = (p) => { if (!p) return p; const l = p.toLowerCase(); return l === f0 ? to : (l.startsWith(f0 + "\\") || l.startsWith(f0 + "/")) ? to + p.slice(from.length) : p; };
      store.set("recent", (store.get("recent", []) || []).map((r) => (r && r.path ? { ...r, path: moved(r.path) } : r)));
      const links = store.get("shareLinks", {}) || {};
      if (Object.values(links).some((v) => v && moved(v.path) !== v.path)) {
        const nl = {};
        for (const [k, v] of Object.entries(links)) { const p = v && v.path ? moved(v.path) : null; nl[p ? p.replace(/\//g, "\\").toLowerCase() : k] = p ? { ...v, path: p } : v; }
        store.set("shareLinks", nl);
      }
      if (!desk.path) return;
      const a = desk.path.toLowerCase(), f = from.toLowerCase();
      if (a === f) desk.path = to;
      else if (a.startsWith(f + "\\") || a.startsWith(f + "/")) desk.path = to + desk.path.slice(from.length);
      else return;
      store.set("path", desk.path); updateTitle();
    },
    onDeleted: async (path, project) => {
      const a = (desk.path || "").toLowerCase(), f = path.toLowerCase();
      if (!(a === f || a.startsWith(f + "\\") || a.startsWith(f + "/"))) return;
      desk.dirty = false; desk.path = null;
      if (project && project.main && project.main.toLowerCase() !== f) return openPath(project.main);
      const list = await invoke("list_projects").catch(() => []);
      const next = list.find((p) => p.main);
      if (next) return openPath(next.main);
      const p = await invoke("create_project", { name: tr("Mein erstes Projekt"), content: fullTex(), bib: bibTemplate() });
      return openPath(p.main);
    },
    flush: flushSave,
    getCurrent: () => desk.path,
    onRefresh: refreshKeys,
    ask: askText, confirmBox, toast,
  });
  /* Freunde, Chat, geteilte Dokumente */
  const metaFrom = (m) => { const c = JSON.parse(JSON.stringify(Object.assign({ title: "", author: "", date: "", cls: "article", clsOpts: "", extra: "", page: {}, lang: "de", ein: null }, m || {}))); delete c.name; return c; };
  const social = initSocial({
    view, store, tr, el, toast, askText, confirmBox, invoke,
    getProject: () => projects && projects.project,
    getDesk: () => desk,
    flushSave, openPath, parseTex, spaceToBlanks, metaFrom, verlaufLeeren,
    diskText: (t) => { const x = blanksToSpace(t); return wrapEmoji(enterBreakOn() ? addLineBreaks(x) : x); },
    getMeta: () => meta,
    setMeta: (m) => { Object.assign(meta, metaFrom(m), { name: meta.name }); store.set("meta", meta); fillMetaInputs(); fillPageInputs(); applyMargins(); updateSidebar(); schedulePreview(); if (desk.raw) mainMetaJSON = null; else { desk.dirty = true; autoSave(); } },
    refreshProjects: () => projects && projects.refresh && projects.refresh(),
    reloadImages: () => { imageCache.clear(); view.dispatch({ effects: refresh.of(null) }); },
    setDocHooks: (before, after) => { docHookBefore = before; docHookAfter = after; },
    setImageHook: (fn) => { imageHook = fn; },
  });
  /* Hauptmenü „Datei“ */
  backstage = initBackstage({
    invoke, tr, el, store, toast, askText, confirmBox, getLang,
    openPath, flush: flushSave,
    hasDoc: () => !docClosed,
    onUpdate: (u) => backstage && backstage.onUpdateHook && backstage.onUpdateHook(u),
    closeDoc: () => closeDocument(),
    focusEditor: () => view.focus(),
    openDialog: () => document.getElementById("btn-open").click(),
    save: (as) => saveDoc(as),
    inProject: () => inProject(),
    renameProject: (p) => projects.renameProject(p),
    deleteProject: (p) => projects.deleteProject(p),
    // Projekt aus der Liste teilen: erst öffnen (geteilt wird immer das offene Projekt), dann den Teilen-Dialog zeigen
    shareProject: async (p) => {
      const cur = projects && projects.project;
      if (!cur || cur.path.toLowerCase() !== p.path.toLowerCase()) await openPath(p.main);
      social.openShareDialog();
    },
    project: () => projects && projects.project,
    docName: () => (projects && projects.project && projects.project.name) || meta.title || tr("Dokument"),
    fullTex: () => fullTex(),
    exportTex: () => fullTex(),
    exportDocx: () => exportDocx(),
    makePdf: async () => { const t0 = Date.now(); await compileDoc(); return desk.pdfOkAt >= t0 ? desk.pdfPath : null; },
    newProject: (name, body, m) => newProjectWith(name, body, m),
    newProjectFromTex: async (name, tex) => {
      await flushSave();
      const t = tex.replace(/\\title\{[^\n]*\}/, () => `\\title{${name.replace(/[\\{}]/g, "")}}`);
      try { const p = await invoke("create_project", { name, content: t, bib: bibTemplate() }); await openPath(p.main); } catch (e) { toast(String(e)); }
    },
    share: () => document.querySelector(".share-btn")?.click(),
    people: () => social.openPanel(),
    design: () => design.open(),
    packages: () => { showTab("doc"); setTimeout(() => menue.ausfuehren("e-pakete"), 0); },
  });
  /* Symbolleiste rechts */
  // Seitenleiste, Hauptmenü, Protokoll und Dialoge in der Grösse ziehen (gemerkt)
  initGroesse({ store, tr, nachher: () => { applyMargins(); view.requestMeasure(); } });
  const rail = initRail({
    invoke, tr, el, store, toast, getLang, social, backstage,
    design: { open: () => design.open(), use: (c) => design.use(c), own: () => design.own(), get current() { return design.current; } },
    canInsert: () => !docClosed && !backstage.isOpen,
    adminPane: (b) => adminApp && adminApp.pane(b),
    getNotices: () => (steuerung ? steuerung.getNotices() : []),
    renderNotice: (box, n) => steuerung && steuerung.renderNotice(box, n),
    canReport: () => !!bericht && (!steuerung || steuerung.feature("fehlerbericht")),
    openReport: () => bericht && bericht.open(),
    insert: (text) => { view.focus(); view.dispatch(view.state.replaceSelection(text), { userEvent: "input" }); },
    trEn, ausfuehren: (elId) => menue.ausfuehren(elId),
    katex: (tex, node) => { try { katex.render(tex, node, { throwOnError: false }); } catch { node.textContent = tex; } },
    project: () => projects && projects.project,
    openAt: async (path, line, term) => {
      await openPath(path);
      // Stelle suchen: das Vorkommen, das der Zeile in der Datei am nächsten liegt
      const doc = view.state.doc, txt = doc.toString().toLowerCase(), t = term.toLowerCase();
      let best = -1, bestD = Infinity;
      const shift = Math.max(0, (desk.lastFileLines || doc.lines) - doc.lines);
      for (let i = txt.indexOf(t); i >= 0; i = txt.indexOf(t, i + 1)) {
        const d = Math.abs(doc.lineAt(i).number - (line - shift));
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) view.dispatch({ selection: { anchor: best, head: best + t.length }, effects: EditorView.scrollIntoView(best, { y: "center" }) });
      view.focus();
    },
  });
  /* Rechtsklick im Dokument: eigenes Menü (Umschalt + Rechtsklick = Windows-Menü mit Rechtschreibvorschlägen) */
  initKontextmenue({ tr, toast, editorEintraege: async (e, { lesen, schreiben }) => {
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    const s0 = view.state.selection.main;
    if (pos != null && (s0.empty || pos < s0.from || pos > s0.to)) view.dispatch({ selection: { anchor: pos } });
    view.focus();
    const sel = view.state.selection.main, hat = !sel.empty, code = app.classList.contains("mode-code"), zu = docClosed;
    const wort = hat ? view.state.sliceDoc(sel.from, sel.to) : (() => { const w = view.state.wordAt(sel.head); return w ? view.state.sliceDoc(w.from, w.to) : ""; })();
    const such = wort.replace(/\s+/g, " ").trim().slice(0, 40);
    const act = (a) => () => { view.focus(); ACTIONS[a](view); };
    // Angestrichenes Wort: Vorschläge der eigenen Rechtschreibprüfung zuoberst
    const fehler = !code && !zu && invoke ? rsWortBei(sel.empty ? sel.head : sel.from) : null;
    let rs = [];
    if (fehler) {
      let vs = [];
      try { vs = await invoke("rs_vorschlaege", { sprache: rsSprache(), wort: fehler.wort }); } catch {}
      const ersetze = (t) => () => { view.focus(); view.dispatch({ changes: { from: fehler.von, to: fehler.bis, insert: t }, selection: { anchor: fehler.von + t.length }, userEvent: "input" }); };
      rs = [
        ...(vs.length ? vs.map((v) => ({ text: v, art: "vorschlag", tun: ersetze(v) })) : [{ text: tr("Keine Vorschläge"), aus: true, tun: () => {} }]),
        "-",
        { text: tr("Zum Wörterbuch hinzufügen"), tun: () => rsHinzufuegen(fehler.wort) },
        { text: tr("Ignorieren"), tun: () => { rsIgnoriert.add(fehler.wort); rsNeuPruefen(); } },
        "-",
      ];
    }
    const text = (t) => view.dispatch(view.state.replaceSelection(t), { userEvent: "input" });
    return [
      ...rs,
      { text: tr("Ausschneiden"), kurz: "Strg+X", aus: !hat || zu, tun: async () => { if (await schreiben(view.state.sliceDoc(sel.from, sel.to))) text(""); } },
      { text: tr("Kopieren"), kurz: "Strg+C", aus: !hat, tun: () => schreiben(view.state.sliceDoc(sel.from, sel.to)) },
      { text: tr("Einfügen"), kurz: "Strg+V", aus: zu, tun: async () => { const t = await lesen(); if (t != null) { view.focus(); text(t); } } },
      { text: tr("Alles auswählen"), kurz: "Strg+A", tun: () => { view.focus(); view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } }); } },
      "-",
      ...(hat && !code && !zu ? [
        { text: tr("Fett"), kurz: "Strg+B", tun: act("bold") },
        { text: tr("Kursiv"), kurz: "Strg+I", tun: act("italic") },
        { text: tr("Unterstrichen"), kurz: "Strg+U", tun: act("underline") },
        { text: tr("Als Formel"), kurz: "Strg+M", tun: act("math") },
        { text: tr("Link"), kurz: "Strg+K", tun: act("link") },
        "-",
      ] : []),
      ...(!code && !zu ? [
        { text: tr("Formel einfügen"), tun: act("math") },
        { text: tr("Fussnote"), tun: act("footnote") },
        { text: tr("Verweis …"), tun: () => menue.ausfuehren("e-verweis") },
        { text: tr("Bild …"), tun: act("image") },
        { text: tr("Tabelle"), tun: act("table") },
        "-",
      ] : []),
      ...(such ? [{ text: tr("Im Lexikon suchen: «{0}»", such.length > 22 ? such.slice(0, 21) + "…" : such), tun: () => rail.lexikonSuche(such) }] : []),
      ...(!code && !invoke && store.get("spell", true) ? [{ text: tr("Rechtschreibvorschläge: Umschalt + Rechtsklick"), aus: true, tun: () => {} }] : []),
    ];
  } });
  backstage.onUpdateHook = (u) => rail.onUpdate(u);
  /* App-Steuerung vom Server, Fehlerbericht, Admin-Modus */
  const appVersion = () => (document.getElementById("about-version").textContent.match(/\d+\.\d+\.\d+(-pre\.\d+)?/) || [""])[0];
  bericht = initBericht({
    tr, toast, social,
    version: () => store.get("lastVersion", null) || appVersion(),
    installNr: () => store.get("installNr", null),
    lastCompile: () => lastCompile,
    jsErrors: () => jsErrors,
    getTex: async () => (await compileTarget()).tex,
  });
  adminApp = initAdminApp({
    tr, el, store, toast, getLang,
    getTex: async () => (await compileTarget()).tex,
    compileTimes: () => compileTimes,
    lastCompile: () => lastCompile,
    info: () => steuerung && steuerung.info,
    installNr: () => store.get("installNr", null),
    docOffen: () => !docClosed,
    version: () => invoke("app_version"),
    // Links in Wünschen: texray.org im Browser öffnen, andere Adressen kopieren (die App öffnet nur texray.org)
    openUrl: (u) => {
      if (/^https:\/\/texray\.org\//.test(u)) invoke("open_web", { path: u.replace(/^https:\/\/texray\.org\//, "").replace(/[?].*$/, "") }).catch((e) => toast(String(e), "err"));
      else navigator.clipboard.writeText(u).then(() => toast(tr("Link kopiert – im Browser einfügen"), "ok")).catch(() => toast(u));
    },
    openAdminPage: () => invoke("open_web", { path: "admin" }).catch((e) => toast(String(e), "err")),
  });
  steuerung = initSteuerung({
    store, tr, getLang, renderNotes,
    installApi: INSTALL_API,
    setAdmin: (on) => rail.setAdmin(on),
    openUrl: (u) => invoke("open_web", { path: u.replace(/^https:\/\/texray\.org\//, "") }).catch((e) => toast(String(e), "err")),
    openDownloadPage: () => openDownloadPage(),
    forceUpdate: (st, btn) => forceUpdate(st, btn),
    checkPre: () => { if (document.getElementById("update-banner").hidden) checkForUpdate(false, true); },
    version: () => invoke("app_version"),
  });
  for (const id of ["btn-file", "logo-btn"]) document.getElementById(id)?.addEventListener("click", (e) => { e.preventDefault(); closeMenus(); backstage.open("start"); });
  // Mit Startbildschirm wird beim Start kein Dokument geöffnet – man wählt es dort aus
  const startScreen = store.get("startScreen", true);
  if (startScreen) {
    docClosed = true;
    backstage.open("start");
  }
  // Zuletzt geöffnete Datei wieder laden – ohne Datei: aktuelles Dokument als erstes Projekt speichern
  (async () => {
    if (startScreen) {
      // allererster Start: Beispielprojekt anlegen, damit die Übersicht nicht leer ist
      try {
        const list = await invoke("list_projects");
        if (!list.length) { await invoke("create_project", { name: tr("Mein erstes Projekt"), content: fullTex(), bib: bibTemplate() }); if (backstage.isOpen) backstage.open("start"); }
      } catch {}
      updateTitle();
      return;
    }
    if (desk.path) {
      try { const c = await invoke("read_path", { path: desk.path }); loadDoc(desk.path, c); await projects.setProjectFor(desk.path); updateTitle(); refreshKeys(); return; }
      catch { desk.path = null; }
    }
    try {
      const p = await invoke("create_project", { name: tr("Mein erstes Projekt"), content: fullTex(), bib: bibTemplate() });
      await openPath(p.main);
    } catch (e) { updateTitle(); }
  })();
  updateTitle();
}
/* Projekt schliessen: alles sichern, dann zurück ins Hauptmenü (dort öffnet man das nächste) */
async function closeDocument() {
  await flushSave();
  loadDoc(null, BABEL[docLangFor(getLang())] + "\n\\begin{document}\n\n\\end{document}");
  docClosed = true;
  if (adminApp) adminApp.dokument();
  desk.path = null; desk.dirty = false; store.set("path", null);
  try { await projects.setProjectFor(null); } catch {}
  updateTitle();
}
/* Neues Projekt aus einer Vorlage (Inhalt zwischen \begin{document} und \end{document}) */
async function newProjectWith(name, body, m = {}) {
  await flushSave();
  loadDoc(null, BABEL[docLangFor(getLang())] + "\n\\begin{document}\n" + body + "\\end{document}");
  meta.title = m.title != null ? m.title : name;
  if (m.author != null) meta.author = m.author;
  meta.cls = m.cls || "article";
  meta.page = Object.assign({ fs: 11, m: { t: 2.5, b: 2.5, l: 2.5, r: 2.5 } }, m.page || {});
  store.set("meta", meta); fillMetaInputs(); fillPageInputs(); applyMargins();
  try {
    const p = await invoke("create_project", { name, content: fullTex(), bib: bibTemplate() });
    await openPath(p.main);
  } catch (e) { toast(String(e)); }
}
/* Inhalt der references.bib, die jedes neue Projekt bekommt (kein „@“ im Kommentar, sonst liest BibTeX es als Eintrag) */
function bibTemplate() {
  return "% " + tr("Literatur für dieses Projekt – Einträge im BibTeX-Format hier einfügen (z.B. aus Zotero oder Google Scholar).") + "\n% " + tr("Zitieren mit \\cite{schluessel}, Verzeichnis mit \\printbibliography – TexRay bindet diese Datei automatisch ein.") + "\n\n";
}
/* Datei öffnen (aus dem Dateibaum oder Projektmenü); vorher die aktuelle sichern */
async function openPath(path) {
  if (!path) return;
  if (desk.path && desk.path.toLowerCase() !== path.toLowerCase()) await flushSave();
  let c;
  try { c = await invoke("read_path", { path }); } catch (e) { toast(tr("Datei konnte nicht geöffnet werden: {0}", e)); return; }
  desk.lastFileLines = c.split("\n").length;
  const before = projects && projects.project && projects.project.path;
  await projects.setProjectFor(path); // zuerst, damit die Hauptdatei bekannt ist
  loadDoc(path, c);
  projects.render();
  updateTitle();
  refreshKeys();
}

/* ------------------------------------------------------------------ */
/* Word-Export (.docx) mit Pandoc                                       */
/* ------------------------------------------------------------------ */
async function exportDocx() {
  if (!invoke) return;
  await flushSave();
  const btn = document.getElementById("btn-docx");
  try {
    if (!(await invoke("pandoc_available"))) {
      const ok = await confirmBox(tr("Word-Export einrichten"), tr("Für den Word-Export lädt TexRay einmalig das Programm Pandoc herunter (ca. 40 MB). Danach geht der Export auch ohne Internet."), tr("Herunterladen"));
      if (!ok) return;
      btn.disabled = true; status(tr("Pandoc wird heruntergeladen …"), "busy"); toast(tr("Pandoc wird heruntergeladen …"));
      await invoke("install_pandoc");
    }
    btn.disabled = true; status(tr("Word-Datei wird erstellt …"), "busy");
    const tg = await compileTarget(false);
    let content = tg.tex;
    // TexRay-Hervorhebung als normalen Text (Word-Export kennt \colorbox nicht)
    content = content.replace(/\\newcommand\{\\hlc\}\[2\]\{[^\n]*/, "\\newcommand{\\hlc}[2]{#2}");
    content = unwrapEmoji(content).replace(EMOJI_LINE, ""); // Word kann Emojis direkt
    // Schrift-Anpassungen nur für XeLaTeX (Umlaute mit T1-Schriften, Pfeile): Pandoc bricht an den \catcode-Tricks ab
    // («unexpected end of input»), und Word kann diese Zeichen ohnehin direkt
    content = content.replace(/^\\ifdefined\\XeTeXrevision.*$/gm, "");
    // PDF-Grafiken kann Word nicht anzeigen → erste Seite als PNG
    const images = [];
    const pdfs = [...new Set([...content.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+\.pdf)\}/gi)].map((x) => x[1]))];
    for (const [i, name] of pdfs.entries()) {
      try {
        const url = await invoke("read_image", { path: imgBase(), name });
        const png = (await pdfFirstPage(url, 1600)).url;
        const tmp = `.texray-bild-${i + 1}.png`;
        images.push({ name: tmp, data: png.slice(png.indexOf(",") + 1) });
        content = content.split("{" + name + "}").join("{" + tmp + "}");
      } catch {}
    }
    const base = (projects && projects.project && projects.project.name) || fileName(desk.path).replace(/\.tex$/i, "") || "Dokument";
    const out = await invoke("export_docx", { content, path: tg.path || desk.path, name: base, images });
    status("", "");
    if (out && (await confirmBox(tr("Word-Datei gespeichert"), out, tr("Öffnen")))) invoke("open_external", { path: out });
  } catch (e) {
    status("", ""); toast(String(e));
  } finally { btn.disabled = false; }
}
document.getElementById("btn-docx").addEventListener("click", exportDocx);

/* Kleine Dialoge (window.prompt/confirm gibt es in der App nicht) */
function askText(title, text, value, select) {
  return new Promise((resolve) => {
    const dlg = document.getElementById("ask"), inp = document.getElementById("ask-input");
    document.getElementById("ask-title").textContent = title;
    document.getElementById("ask-text").textContent = text || "";
    inp.hidden = false; inp.value = value || "";
    document.getElementById("ask-ok").textContent = tr("OK");
    dlg.hidden = false;
    setTimeout(() => { inp.focus(); if (select && /\.[^.]+$/.test(inp.value)) inp.setSelectionRange(0, inp.value.lastIndexOf(".")); else inp.select(); }, 0);
    finishAsk = (ok) => { dlg.hidden = true; finishAsk = null; resolve(ok ? inp.value.trim() || null : null); view.focus(); };
  });
}
function confirmBox(title, text, okLabel) {
  return new Promise((resolve) => {
    const dlg = document.getElementById("ask");
    document.getElementById("ask-title").textContent = title;
    document.getElementById("ask-text").textContent = text || "";
    document.getElementById("ask-input").hidden = true;
    document.getElementById("ask-ok").textContent = okLabel || tr("OK");
    dlg.hidden = false;
    setTimeout(() => document.getElementById("ask-ok").focus(), 0);
    finishAsk = (ok) => { dlg.hidden = true; finishAsk = null; resolve(!!ok); view.focus(); };
  });
}
var finishAsk = null;
document.getElementById("ask-ok").onclick = () => finishAsk && finishAsk(true);
document.getElementById("ask-cancel").onclick = () => finishAsk && finishAsk(false);
document.getElementById("ask").addEventListener("mousedown", (e) => { if (e.target.id === "ask" && finishAsk) finishAsk(false); });
document.getElementById("ask").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); finishAsk && finishAsk(true); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finishAsk && finishAsk(false); }
});
let toastTimer = null;
function toast(msg, kind) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.className = "toast " + (kind || ""); t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 4000);
}
var syncLiveLabel; // wird im Desktop-Teil gesetzt
function confirmDiscard() { return true; } // Platzhalter: Dialog folgt

/* ------------------------------------------------------------------ */
/* Updates                                                             */
/* ------------------------------------------------------------------ */
/* Versionshinweise: Zeilen mit "-", "•" oder "*" werden zur Liste */
/* **fett**, `Code` und Links auf texray.org; alles andere bleibt gewöhnlicher Text */
function notizText(ziel, text) {
  let last = 0;
  for (const m of text.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|https:\/\/texray\.org(?:\/[\w\-./#]*[\w\-/])?/g)) {
    ziel.append(text.slice(last, m.index));
    last = m.index + m[0].length;
    const x = document.createElement(m[1] ? "b" : m[2] ? "code" : "a");
    if (m[1]) notizText(x, m[1]);
    else x.textContent = m[2] || m[0];
    if (!m[1] && !m[2]) {
      x.href = "#";
      x.onclick = (e) => { e.preventDefault(); if (invoke) invoke("open_web", { path: m[0].replace(/^https:\/\/texray\.org\/?/, "") }).catch((er) => toast(String(er), "err")); };
    }
    ziel.append(x);
  }
  ziel.append(text.slice(last));
}
function renderNotes(el, text) {
  el.replaceChildren();
  let ul = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { ul = null; continue; }
    const m = /^[-•*]\s+(.*)$/.exec(line);
    if (m) {
      if (!ul) { ul = document.createElement("ul"); el.appendChild(ul); }
      const li = document.createElement("li"); notizText(li, m[1]); ul.appendChild(li);
    } else {
      ul = null;
      const p = document.createElement("div"); notizText(p, line); el.appendChild(p);
    }
  }
}
let lastUpdateInfo = null;
/* Versionshinweise in der Sprache der App – sonst Englisch, zuletzt das deutsche Original */
function pickNotes(info) {
  const i = (info && info.notes_i18n) || {};
  const order = getLang() === "de" ? ["de"] : [getLang(), "en"];
  for (const l of order) if (typeof i[l] === "string" && i[l].trim()) return i[l];
  return (info && info.notes) || "";
}
function showWhatsNew(info) {
  document.getElementById("wn-version").textContent = /-pre\./.test(info.version) ? tr("Vorabversion {0}", vName(info.version)) : tr("Version {0}", info.version);
  const box = document.getElementById("wn-notes");
  const notes = pickNotes(info);
  if (notes.trim()) renderNotes(box, notes);
  else box.textContent = tr("TexRay wurde auf Version {0} aktualisiert.", info.version);
  const dlg = document.getElementById("whatsnew");
  dlg.hidden = false;
  document.getElementById("wn-ok").focus();
}
function closeWhatsNew() { document.getElementById("whatsnew").hidden = true; view.focus(); }
/* Vorabversionen: intern 0.14.1-pre.1, angezeigt wie auf der Webseite als «pre-0.14.1-v1» */
function vName(v) { const m = /^(\d+\.\d+\.\d+)-pre\.(\d+)$/.exec(v || ""); return m ? `pre-${m[1]}-v${m[2]}` : v; }
function showUpdateBanner(u) {
  lastUpdateInfo = u;
  document.getElementById("upd-title").textContent = u.pre
    ? tr("Vorabversion {0} zum Testen (du hast {1}) – kann noch Fehler haben", vName(u.version), vName(u.current))
    : tr("TexRay {0} ist verfügbar (du hast {1})", vName(u.version), vName(u.current));
  delete document.getElementById("upd-notes").dataset.err;
  delete document.getElementById("upd-notes").dataset.net;
  renderNotes(document.getElementById("upd-notes"), pickNotes(u));
  const btn = document.getElementById("upd-install");
  btn.disabled = false; btn.textContent = tr("Jetzt aktualisieren");
  document.getElementById("update-banner").hidden = false;
  if (backstage) backstage.setUpdate(u); // auch im Hauptmenü zeigen (es liegt über dem Dokument)
}
/* Verbindung unterwegs abgebrochen (typisch für Web-Filter in Schul- und Firmennetzen, die texray.org sperren):
   Der Browser kommt dort meist trotzdem durch, darum auf die Download-Seite verweisen. */
const NET_BLOCKED = /os error 1005[34]|connection reset|reset by peer|zurückgesetzt|unexpected eof|handshake|connection closed/i;
function netBlockedHint(box) {
  box.textContent = tr("Dein Netz (z.B. in der Schule oder Firma) blockiert die Verbindung zu texray.org. Lade das Update im Browser herunter: Der Installer ersetzt die alte Version, deine Dokumente bleiben erhalten.");
  box.dataset.net = "1";
  const a = document.createElement("a");
  a.href = "#"; a.className = "upd-web"; a.textContent = tr("Download-Seite öffnen");
  a.onclick = (ev) => { ev.preventDefault(); openDownloadPage(); };
  box.append(" ", a);
}
function openDownloadPage() { invoke("open_web", { path: "" }).catch((e) => toast(String(e), "err")); }
/* pre = true: nur auf Knopfdruck nach einer Vorabversion suchen (latest-pre.json); sie wird nie von selbst angeboten */
async function checkForUpdate(manual, pre = false) {
  const st = document.getElementById("upd-status");
  if (manual) { delete st.dataset.net; st.textContent = pre ? tr("Suche nach einer Vorabversion …") : tr("Suche nach Updates …"); }
  try {
    const u = await invoke("check_update", { install: store.get("installId", null), pre });
    if (u) {
      // eine angebotene normale Version nicht durch die Suche nach einer Vorabversion verdecken
      if (pre && lastUpdateInfo && !lastUpdateInfo.pre && !document.getElementById("update-banner").hidden) { st.textContent = tr("Vorabversion {0} gibt es, aber zuerst steht ein normales Update bereit.", vName(u.version)); return; }
      u.pre = pre;
      showUpdateBanner(u);
      if (manual) st.textContent = pre ? tr("Vorabversion {0} ist verfügbar.", vName(u.version)) : tr("Version {0} ist verfügbar.", vName(u.version));
    } else if (manual) st.textContent = pre ? tr("Es gibt keine neuere Vorabversion.") : tr("Du hast die neueste Version.");
  } catch (e) {
    if (!manual) return;
    if (pre && /404|not found|status code|valid release/i.test(String(e))) st.textContent = tr("Es gibt keine neuere Vorabversion.");
    else if (String(e).includes("NOT_CONFIGURED")) st.textContent = tr("Für diese Version sind keine Updates eingerichtet.");
    else if (NET_BLOCKED.test(String(e))) netBlockedHint(st);
    else st.textContent = tr("Update-Server nicht erreichbar: {0}", e);
  }
}
async function installUpdate() {
  const btn = document.getElementById("upd-install");
  const notes = document.getElementById("upd-notes");
  // Autosave vor dem Update: alles sichern, ungespeicherte Dokumente als Projekt ablegen
  if ((desk.dirty && desk.path) || (!desk.path && !docClosed)) {
    let ok = false;
    try {
      if (desk.path) ok = await flushSave();
      else { const p = await invoke("create_project", { name: tr("Ungespeichert {0}", new Date().toLocaleDateString()), content: docText() }); desk.path = p.main; store.set("path", p.main); desk.dirty = false; ok = true; }
    } catch (e) { ok = false; }
    if (!ok) { delete notes.dataset.net; notes.textContent = tr("Dein Dokument konnte nicht gespeichert werden – das Update wurde abgebrochen."); notes.dataset.err = "1"; return; }
  }
  btn.disabled = true; btn.textContent = tr("Wird heruntergeladen …");
  let unlisten = null;
  try {
    unlisten = await T.event.listen("update-progress", (ev) => {
      const [done, total] = ev.payload || [];
      btn.textContent = total ? tr("Lade … {0} %", Math.round((done / total) * 100)) : tr("Lade … {0} MB", Math.round(done / 1e6));
    });
  } catch {}
  // Hinweise merken, damit TexRay sie nach dem Neustart zeigen kann
  if (lastUpdateInfo) store.set("pendingWhatsNew", { version: lastUpdateInfo.version, notes: lastUpdateInfo.notes || "", notes_i18n: lastUpdateInfo.notes_i18n || null });
  try {
    await invoke("install_update", { install: store.get("installId", null), pre: !!(lastUpdateInfo && lastUpdateInfo.pre) });
    btn.textContent = tr("Wird installiert …");
  } catch (e) {
    if (NET_BLOCKED.test(String(e))) netBlockedHint(notes);
    else { delete notes.dataset.net; notes.textContent = tr("Update fehlgeschlagen: {0}", e); }
    notes.dataset.err = "1";
    btn.disabled = false; btn.textContent = tr("Nochmals versuchen");
  } finally { if (unlisten) unlisten(); }
}
/* Installations-Nummer: der Server zählt jede Installation durch (1, 2, 3 …).
   Gespeichert wird nur eine zufällige Kennung, die der Server vergibt – keine persönlichen Daten. */
function showInstallNr() {
  const e = document.getElementById("about-inst");
  const n = store.get("installNr", null);
  if (e) { e.textContent = n ? tr("Installation Nr. {0}", n) : ""; e.hidden = !n; }
}
async function registerInstall(version) {
  let id = store.get("installId", null);
  try {
    if (id) {
      // Antwort ab 0.15 auch mit Rolle (Admin/Tester) und App-Steuerung (Ankündigungen, Mindestversion, Schalter)
      const r = await fetch(INSTALL_API + "/" + encodeURIComponent(id), { cache: "no-store", headers: { "X-TexRay-Version": version } });
      if (r.status === 404) { id = null; store.set("installId", null); }
      else if (r.ok) { const d = await r.json(); if (d && d.nr) store.set("installNr", d.nr); if (steuerung) steuerung.apply(d, true, version); }
    }
    if (!id) {
      const r = await fetch(INSTALL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version }) });
      if (r.ok) {
        const d = await r.json();
        if (d && d.id && d.nr) {
          store.set("installId", d.id); store.set("installNr", d.nr);
          // gleich die Steuerung holen (zählt beim Server als Start)
          if (store.get("preAuto", false)) fetch(INSTALL_API + "/" + encodeURIComponent(d.id) + "/tester", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ an: true }) }).catch(() => {});
        }
      }
    }
  } catch {}
  showInstallNr();
}
/* Mindestversion: Update aus dem Sperr-Dialog starten */
async function forceUpdate(st, btn) {
  btn.disabled = true;
  st.textContent = tr("Suche nach Updates …");
  try {
    const u = await invoke("check_update", { install: store.get("installId", null), pre: false });
    if (!u) { st.textContent = tr("Kein Update gefunden. Bitte lade TexRay von der Download-Seite neu herunter."); btn.disabled = false; return; }
    u.pre = false;
    lastUpdateInfo = u;
    document.getElementById("update-banner").hidden = true;
    const ub = document.getElementById("upd-install"), un = document.getElementById("upd-notes");
    // installUpdate zeigt den Fortschritt im Update-Banner – hier spiegeln
    const sync = setInterval(() => { st.textContent = un.dataset.err ? un.textContent : ub.textContent; if (un.dataset.err) { clearInterval(sync); btn.disabled = false; } }, 300);
    await installUpdate();
  } catch (e) {
    if (NET_BLOCKED.test(String(e))) netBlockedHint(st); else st.textContent = tr("Update-Server nicht erreichbar: {0}", e);
    btn.disabled = false;
  }
}
showInstallNr();
if (invoke) {
  invoke("app_version").then((v) => {
    document.getElementById("about-version").textContent = /-pre\./.test(v) ? tr("Vorabversion {0}", vName(v)) : tr("Version {0}", v);
    registerInstall(v);
    // Nach einem Update: „Was ist neu“ einmal anzeigen
    const pending = store.get("pendingWhatsNew", null);
    const last = store.get("lastVersion", null);
    store.set("lastVersion", v);
    if (pending && pending.version === v) {
      store.set("pendingWhatsNew", null);
      setTimeout(() => showWhatsNew(pending), 600);
    } else if (!firstRun && last !== v) {
      // Version hat sich geändert (z.B. Update aus einer älteren Version oder von Hand installiert):
      // Hinweise zur installierten Version vom Update-Server holen
      invoke("current_release_notes").then((info) => { if (info && info.version === v) showWhatsNew(info); }).catch(() => {});
    }
  }).catch(() => {});
  document.getElementById("wn-ok").addEventListener("click", closeWhatsNew);
  document.getElementById("whatsnew").addEventListener("mousedown", (e) => { if (e.target.id === "whatsnew") closeWhatsNew(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.getElementById("whatsnew").hidden) closeWhatsNew(); });
  document.getElementById("btn-check-update").addEventListener("click", () => checkForUpdate(true));
  document.getElementById("btn-check-pre").addEventListener("click", () => checkForUpdate(true, true));
  document.getElementById("upd-install").addEventListener("click", installUpdate);
  // „Später“ blendet die Meldung nur bis zum nächsten Start aus
  document.getElementById("upd-later").addEventListener("click", () => { document.getElementById("update-banner").hidden = true; });
  // Tester (vom Team eingetragen oder selbst eingeschaltet): ohne normales Update auch nach einer Vorabversion suchen
  setTimeout(async () => {
    await checkForUpdate(false);
    if (steuerung && steuerung.istTester() && document.getElementById("update-banner").hidden) checkForUpdate(false, true);
  }, 4000);
}

/* ------------------------------------------------------------------ */
/* Sprache der App umschalten                                          */
/* ------------------------------------------------------------------ */
function applyUiLang(l, opts = {}) {
  const before = getLang();
  setLang(l);
  store.set("uiLang", getLang());
  if (window.__design) window.__design.refresh();
  // Unverändertes Beispieldokument gleich in der neuen Sprache zeigen
  const body = view.state.doc.toString();
  if (before !== getLang() && isSample(body) && !desk.path) {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: sampleFor(getLang()) } });
    meta.lang = docLangFor(getLang());
    if (isDefaultTitle(meta.title) || opts.first) meta.title = DEFAULT_TITLES[meta.lang];
    store.set("meta", meta);
    fillMetaInputs();
    desk.dirty = false;
  }
  translateDom();
  menue.beschriften();
  document.querySelectorAll(".lang-select").forEach((sel) => { sel.value = getLang(); });
  if (!invoke) document.getElementById("about-version").textContent = tr("Online-Prototyp");
  if (!desk.pdfPath) status(tr("Noch kein PDF. Drücke „PDF erstellen“ oder Strg+S."));
  if (typeof syncLiveLabel === "function") syncLiveLabel();
  if (typeof projects !== "undefined" && projects && projects.render) projects.render();
  if (document.getElementById("page-info")?.classList.contains("ok") && !document.getElementById("page-info-text").textContent.includes("·")) setPageInfo(pageCount === 1 ? tr("1 Seite") : tr("{0} Seiten", pageCount), "ok");
  updateTitle();
  updateSidebar();
  view.dispatch({ effects: refresh.of(null) });
}
/* Sprachauswahl (Dropdown oben und im Menü „Über TexRay“) */
document.querySelectorAll(".lang-select").forEach((sel) => {
  for (const [code, name] of LANGS) { const o = document.createElement("option"); o.value = code; o.textContent = name; sel.appendChild(o); }
  sel.value = getLang();
  sel.addEventListener("change", () => { store.set("uiLangChosen", true); applyUiLang(sel.value); closeMenus(); view.focus(); });
});
const design = (window.__design = initDesign(store, () => view.focus()));
document.getElementById("btn-design").addEventListener("click", () => { closeMenus(); design.open(); });
/* Kopf- und Fusszeile, Seitenzahlen */
const kopfFuss = initKopfFuss({
  getMeta: () => ({ hf: meta.page && meta.page.hf, extraHasFancy: /\{fancyhdr\}/.test(meta.extra || "") }),
  apply: (hf) => {
    const pg = { ...(meta.page || {}) };
    if (hf) pg.hf = hf; else delete pg.hf;
    meta.page = pg;
    store.set("meta", meta); markDirty(); updateSidebar(); schedulePreview(); queueFitPages();
    view.focus();
  },
  pickLogo: async () => {
    if (!invoke) return null;
    try { const r = await invoke("pick_image", { path: imgBase() }); return r ? r.name : null; }
    catch (e) { status(tr("Bild: {0}", e), "err"); return null; }
  },
  readImage: (name) => (invoke ? invoke("read_image", { path: imgBase(), name }) : Promise.reject()),
  docLang,
});
document.getElementById("btn-kf").addEventListener("click", () => { closeMenus(); kopfFuss.open(); });
/* Unterschrift */
function insertSignature(name, fileUrl, previewUrl, w) {
  imageCache.delete(imageKey(name));
  imageCache.set(imageKey(name), previewUrl);
  if (imageHook) imageHook(name, fileUrl);
  const st = view.state, pos = st.selection.main.head, L = st.doc.lineAt(pos);
  const li = listIndentAt(st, pos);
  const ind = li != null ? li + "    " : /^\s*/.exec(L.text)[0];
  const code = `${ind}\\includegraphics[width=${w}cm]{${name}}`;
  const leer = !L.text.trim();
  const ins = leer ? code : (enterBreakOn() ? "\n" : "\n\n") + code;
  const at = leer ? L.from : L.to;
  view.dispatch({ changes: { from: at, to: L.to, insert: ins }, selection: { anchor: at + ins.length }, userEvent: "input", scrollIntoView: true });
  view.dispatch({ effects: refresh.of(null) });
  view.focus();
}
const unterschrift = initUnterschrift({
  store, invoke, imgBase, insert: insertSignature, docLang,
  docFont: () => getComputedStyle(document.querySelector(".paper")).getPropertyValue("--doc-font") || "serif",
  author: () => plainTex(meta.author),
  preview: async (u) => (u.startsWith("data:application/pdf") ? (await pdfFirstPage(u, 600)).url : u),
});
document.getElementById("btn-sig").addEventListener("click", () => { closeMenus(); unterschrift.open(); });
/* Zeichnen direkt im Dokument (Stift, Touchpad, Maus) – alle Zeichnungen in einer Datei zeichnungen.pdf */
zeichnen = initZeichnen({
  view, store, invoke, imgBase, tr, toast, refresh, inPlainText,
  noHistory: Transaction.addToHistory.of(false),
  onFileCreated: () => { if (projects && projects.refresh) projects.refresh(); },
  onSaved: () => {
    schedulePreview();
    // Ist das PDF offen, die Zeichnungen gleich hineinbauen (früher erschienen sie erst beim nächsten «PDF erstellen»)
    clearTimeout(drawPdfTimer);
    drawPdfTimer = setTimeout(() => {
      const pane = document.querySelector(".pdfpane");
      if (desk.pdfUrl && pane && pane.offsetParent && !(zeichnen && zeichnen.aktiv && store.get("drawTarget", "editor") === "pdf")) idleFor(800).then(() => compileDoc());
    }, 600);
  },
  onToggle: (on) => { document.getElementById("btn-draw").classList.toggle("on", on); app.classList.toggle("drawing", on); },
  showPdf: () => showPdfPane(true),
  compile: () => compileDoc(),
  busy: () => desk.busy,
  pdfBytes: async () => (desk.pdfUrl ? new Uint8Array(await (await fetch(desk.pdfUrl)).arrayBuffer()) : null),
  pdfPath: () => desk.pdfPath,
  bodyLine: () => buildTex().bodyLine,
  seitenUrsprung: pageOrigin,
});
document.getElementById("btn-draw").addEventListener("click", () => { closeMenus(); zeichnen.toggle(); });
zeichnen.laden();
applyUiLang(getLang());
/* Beim allerersten Start: im Installer gewählte Sprache übernehmen */
if (invoke && !store.get("uiLangChosen", false)) {
  invoke("installer_language").then((l) => {
    store.set("uiLangChosen", true);
    if (l && l !== getLang()) applyUiLang(l, { first: firstRun });
  }).catch(() => {});
}

/* Nach dem Laden von Schriften neu vermessen, damit Klickpositionen stimmen */
try { document.fonts.ready.then(() => view.requestMeasure()); } catch {}

updateSidebar();
view.focus();
window.__view = view;
window.__setZoom = (z) => setZoom(z);

/* ================================================================== */
/* Bilder direkt bearbeiten: Auswählen, Grösse, Verzerren, Drehen,     */
/* Verschieben. Eine HTML-Ebene mit Anfassern liegt über dem Bild;     */
/* während des Ziehens ändert sich nur das CSS (flüssig), erst beim    */
/* Loslassen wird der LaTeX-Code geschrieben (ein Schritt Rückgängig). */
/* ================================================================== */
/* Klick ans Zeilenende (oder Ende-Taste): Der Cursor landet nicht hinter dem unsichtbaren Leerschlag am Umbruch,
   sondern direkt hinter dem letzten Buchstaben – wie in Word. Löschen geht mit Entf am Zeilenende oder Rücktaste am nächsten Zeilenanfang. */
const wrapSpaceFilter = EditorState.transactionFilter.of((tr) => {
  if (tr.docChanged || !tr.selection) return tr;
  const s = tr.selection, r = s.main;
  if (s.ranges.length !== 1 || !r.empty || r.head < 1 || r.assoc >= 0) return tr;
  if (tr.newDoc.sliceString(r.head - 1, r.head) !== " " || !wrapBreakAt(view, r.head)) return tr;
  return [tr, { selection: EditorSelection.cursor(r.head - 1, -1), sequential: true }];
});

/* Klick rechts neben den Text (in den Seitenrand): Cursor ans Ende dieser Bildschirmzeile, wie in Word */
document.querySelector(".stage").addEventListener("mousedown", (e) => {
  if (e.button !== 0 || e.shiftKey || e.detail > 1 || view.contentDOM.contains(e.target) || !(e.target === e.currentTarget || e.target.closest(".paper"))) return;
  const cr = view.contentDOM.getBoundingClientRect();
  if (e.clientX <= cr.right || e.clientY < cr.top || e.clientY > cr.bottom) return;
  const pos = view.posAtCoords({ x: cr.right - 1, y: e.clientY }, false);
  if (pos == null) return;
  e.preventDefault(); view.focus();
  const end = pos > 0 && view.state.doc.sliceString(pos - 1, pos) === " " && wrapBreakAt(view, pos) ? pos - 1 : pos;
  view.dispatch({ selection: EditorSelection.cursor(end, -1), userEvent: "select.pointer" });
}, true);
const IMG_LINE = /^(\s*)\\includegraphics(\[([^\]]*)\])?\{([^}]*)\}\s*$/;
/* Bildzeile: normales \includegraphics oder ein Bild hinter/vor dem Text (\TRhinten / \TRvorne) */
function imgLine(text) {
  let m = IMG_LINE.exec(text);
  if (m) return { ind: m[1], opts: m[3] || "", name: m[4].trim() };
  m = OV_LINE.exec(text);
  if (m) return { ind: m[1], ov: { mode: m[2], al: m[3], x: +m[4], y: +m[5] }, opts: m[6], name: m[7].trim() };
  return null;
}
function selectImage(v, pos) {
  if (imgSel === pos) return;
  imgSel = pos;
  v.dispatch({ effects: refresh.of(null) });
  if (pos != null) v.focus();
}
// Auswahl bleibt an ihrem Bild hängen, wenn sich der Text ändert; jede andere Cursorbewegung hebt sie auf
view.dispatch({ effects: StateEffect.appendConfig.of([
  EditorView.updateListener.of((u) => {
    if (imgSel == null) return;
    if (u.docChanged) imgSel = u.changes.mapPos(imgSel, 1);
    const user = u.transactions.some((t) => t.selection && (t.isUserEvent("select") || t.isUserEvent("input") || t.isUserEvent("delete")));
    const line = imgSel <= u.state.doc.length ? u.state.doc.lineAt(imgSel) : null;
    if (user || !line || line.from !== imgSel || !imgLine(line.text)) { imgSel = null; setTimeout(() => u.view.dispatch({ effects: refresh.of(null) })); }
  }),
  wrapSpaceFilter,
  Prec.highest(keymap.of([
    { key: "ArrowRight", run: (v) => wrapSkipRight(v) },
    { key: "Escape", run: (v) => { if (imgSel == null) return false; selectImage(v, null); return true; } },
    { key: "Delete", run: (v) => deleteSelectedImage(v) },
    { key: "Backspace", run: (v) => deleteSelectedImage(v) },
  ])),
]) });
document.addEventListener("mousedown", (e) => { if (imgSel != null && !e.target.closest(".img-sel")) selectImage(view, null); }, true);

/* Wie in Word: Steht am automatischen Zeilenumbruch ein Leerschlag, springt Pfeil-rechts vom Zeilenende
   direkt an den Anfang der nächsten Zeile (vor den ersten Buchstaben) statt dahinter. */
function wrapBreakAt(v, pos) {
  const a = v.coordsAtPos(pos, -1), b = v.coordsAtPos(pos, 1);
  return !!(a && b && b.top > a.top + 2);
}
function wrapSkipRight(v) {
  const sel = v.state.selection, r = sel.main;
  if (sel.ranges.length !== 1 || !r.empty) return false;
  const h = r.head, doc = v.state.doc;
  let to = null;
  if (h < doc.length && doc.sliceString(h, h + 1) === " " && wrapBreakAt(v, h + 1)) to = h + 1;          // vor dem Leerschlag
  else if (h > 0 && r.assoc < 0 && doc.sliceString(h - 1, h) === " " && wrapBreakAt(v, h)) to = h;      // hinter dem Leerschlag, noch am Zeilenende angezeigt
  if (to == null) return false;
  v.dispatch({ selection: EditorSelection.cursor(to, 1), scrollIntoView: true, userEvent: "select" });
  return true;
}

/* Bereich eines Bilds: ganze Abbildung (figure/center mit nur Bild, Beschriftung, Label) oder nur die Bildzeile */
function imageBlock(state, linePos) {
  const text = state.doc.toString();
  const line = state.doc.lineAt(linePos);
  const env = enclosingEnv(text, linePos, /^(figure\*?|center|wrapfigure|flushleft|flushright)$/);
  if (env) {
    const inner = text.slice(env.beginTo, env.endFrom)
      .replace(env.name === "wrapfigure" ? /^(\[\d+\])?\{[^{}]*\}(\[[^\]]*\])?\{[^{}]*\}/ : /^\[[^\]]*\]/, "")
      .replace(/\\(captionof\{[a-z]+\}|caption(\[[^\]]*\])?)\{(?:[^{}]|\{[^{}]*\})*\}/g, "")
      .replace(/\\(label|includegraphics)(\[[^\]]*\])?\{[^}]*\}/g, "")
      .replace(/\\centering\b/g, "").trim();
    if (!inner) {
      const a = state.doc.lineAt(env.from).from, bL = state.doc.lineAt(env.endTo);
      return { from: a, to: bL.to, text: text.slice(a, bL.to), isFigure: /^\\begin\{(figure|wrapfigure)/.test(text.slice(env.from)), env: env.name, inner: text.slice(env.beginTo, env.endFrom) };
    }
  }
  return { from: line.from, to: line.to, text: line.text, isFigure: false };
}
function deleteSelectedImage(v) {
  if (imgSel == null) return false;
  const b = imageBlock(v.state, imgSel), len = v.state.doc.length;
  // mit Zeilenumbruch löschen, damit keine leere Zeile übrig bleibt (am Dokumentende den davor)
  const from = b.to >= len && b.from > 0 ? b.from - 1 : b.from, to = Math.min(len, b.to + 1);
  imgSel = null;
  v.dispatch({ changes: { from, to }, userEvent: "delete.image", effects: refresh.of(null) });
  return true;
}
/* neue Optionen in die Bildzeile schreiben (andere Optionen wie trim, page bleiben) */
function writeImageOpts(v, linePos, upd) {
  const line = v.state.doc.lineAt(linePos), m = IMG_LINE.exec(line.text);
  if (!m) {
    const o = imgLine(line.text);
    if (!o || !o.ov) return;
    const keep = o.opts.split(",").map((x) => x.trim()).filter((x) => x && !/^(width|height|angle|scale|keepaspectratio)\b/.test(x));
    const parts = [];
    if (upd.w != null) parts.push(`width=${+(upd.w / 100).toFixed(2)}\\textwidth`);
    if (upd.h) parts.push(`height=${+upd.h.toFixed(1)}cm`);
    if (upd.a) parts.push(`angle=${Math.round(upd.a)}`);
    const ov = { ...o.ov, ...(upd.ov || {}) };
    const ins = `${o.ind}\\TR${ov.mode}{${ov.al}}{${+ov.x.toFixed(2)}}{${+ov.y.toFixed(2)}}{${[...parts, ...keep].join(",")}}{${o.name}}`;
    v.dispatch({ changes: { from: line.from, to: line.to, insert: ins }, userEvent: "input.image" });
    return;
  }
  const old = m[3] || "";
  const keep = old.split(",").map((x) => x.trim()).filter((x) => x && !/^(width|height|angle|scale|keepaspectratio)\b/.test(x));
  const unit = (/\\(textwidth|columnwidth)/.exec(old) || [0, "linewidth"])[1];
  const parts = [];
  if (upd.w != null) parts.push(`width=${+(upd.w / 100).toFixed(2)}\\${unit}`);
  if (upd.h) parts.push(`height=${+upd.h.toFixed(1)}cm`);
  if (upd.a) parts.push(`angle=${Math.round(upd.a)}`);
  const opts = [...parts, ...keep].join(",");
  const start = line.from + m[1].length;
  const ins = `\\includegraphics${opts ? `[${opts}]` : ""}{${m[4]}}`;
  if (ins === line.text.slice(m[1].length).trimEnd()) { v.dispatch({ effects: refresh.of(null) }); return; }
  v.dispatch({ changes: { from: start, to: start + line.text.slice(m[1].length).trimEnd().length, insert: ins }, userEvent: "input.image" });
}
const pxPerCmNow = () => parseFloat(getComputedStyle(document.querySelector(".paper")).getPropertyValue("--cm")) || 37.14;
const HANDLES = [["nw", -1, -1], ["n", 0, -1], ["ne", 1, -1], ["e", 1, 0], ["se", 1, 1], ["s", 0, 1], ["sw", -1, 1], ["w", -1, 0]];
function addImageHandles(v, w, frame, img) {
  const tip = el("span", "img-tip");
  frame.appendChild(tip);
  const showTip = (t) => { tip.textContent = t; tip.style.display = t ? "" : "none"; };
  showTip("");
  for (const [k, sx, sy] of HANDLES) {
    const h = el("span", "img-h img-h-" + k);
    h.title = sx && sy ? tr("Ziehen: Grösse ändern (Seitenverhältnis bleibt)") : tr("Ziehen: Bild strecken oder stauchen");
    h.addEventListener("pointerdown", (e) => startResize(e, sx, sy));
    frame.appendChild(h);
  }
  const lay = el("button", "img-layout");
  lay.type = "button";
  lay.title = tr("Layoutoptionen: Textumbruch");
  lay.innerHTML = LAYOUT_ICONS.knopf;
  lay.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); });
  lay.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openLayoutMenu(v, w.line, lay); });
  frame.appendChild(lay);
  const rot = el("span", "img-rot");
  rot.title = tr("Ziehen: Bild drehen (Umschalt: in 15°-Schritten)");
  rot.addEventListener("pointerdown", startRotate);
  frame.appendChild(rot);
  frame.addEventListener("pointerdown", startMove);

  const state0 = () => {
    const ppc = pxPerCmNow(), boxW = frame.parentElement.clientWidth || 1;
    return { ppc, boxW, wPct: widthPercent(w.opts), hCm: heightCm(w.opts), ang: angleOf(w.opts), hPx: img.offsetHeight, wPx: frame.offsetWidth };
  };
  const drag = (e, onMove, onUp) => {
    e.preventDefault(); e.stopPropagation();
    const id = e.pointerId, tgt = e.currentTarget;
    try { tgt.setPointerCapture(id); } catch {}
    const mv = (ev) => { if (ev.pointerId === id) onMove(ev); };
    const up = (ev) => { if (ev.pointerId !== id) return; tgt.removeEventListener("pointermove", mv); tgt.removeEventListener("pointerup", up); tgt.removeEventListener("pointercancel", up); onUp(ev); };
    tgt.addEventListener("pointermove", mv); tgt.addEventListener("pointerup", up); tgt.addEventListener("pointercancel", up);
  };
  function startResize(e, sx, sy) {
    const s0 = state0(), x0 = e.clientX, y0 = e.clientY, center = frame.parentElement.classList.contains("cm-al-center") ? 2 : 1;
    const th = (-s0.ang * Math.PI) / 180;
    let res = null;
    drag(e, (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      const lx = dx * Math.cos(th) + dy * Math.sin(th), ly = -dx * Math.sin(th) + dy * Math.cos(th);
      let wPx = s0.wPx, hPx = s0.hPx;
      if (sx) wPx = Math.max(20, s0.wPx + sx * lx * center);
      if (sy) hPx = Math.max(12, s0.hPx + sy * ly);
      if (sx && sy) { // Ecke: proportional – Bewegung entlang der Bilddiagonale
        const L = Math.hypot(s0.wPx, s0.hPx) || 1;
        const f = Math.max(0.05, 1 + (sx * lx * center * s0.wPx + sy * ly * s0.hPx) / (L * L));
        wPx = s0.wPx * f; hPx = s0.hPx * f;
      }
      const wPct = Math.min(100, Math.max(5, (wPx / s0.boxW) * 100));
      let hCm = 0;
      if (sx && sy) hCm = s0.hCm ? s0.hCm * (wPct / s0.wPct) : 0;
      else if (sx) hCm = s0.hCm || s0.hPx / s0.ppc; // Seite: Höhe festhalten → Bild wird gestreckt
      else hCm = Math.min(25, Math.max(0.5, hPx / s0.ppc));
      res = { w: wPct, h: hCm, a: s0.ang };
      layoutFrame(frame, img, w.name, wPct, hCm, s0.ang);
      showTip(`${Math.round(wPct)} %` + (hCm ? ` × ${hCm.toFixed(1)} cm` : ""));
    }, () => { showTip(""); if (res) writeImageOpts(v, w.line, res); });
  }
  function startRotate(e) {
    const s0 = state0(), r = frame.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const at = (ev) => (Math.atan2(ev.clientX - cx, cy - ev.clientY) * 180) / Math.PI; // 0° = oben, im Uhrzeigersinn
    const a0 = at(e), css0 = -s0.ang;
    let res = null;
    drag(e, (ev) => {
      let css = css0 + at(ev) - a0;
      let a = -css;
      a = ((a % 360) + 540) % 360 - 180; // (-180, 180]
      if (ev.shiftKey) a = Math.round(a / 15) * 15;
      else { const n = Math.round(a / 90) * 90; if (Math.abs(a - n) < 4) a = n; else { const f = Math.round(a / 15) * 15; if (Math.abs(a - f) < 1.5) a = f; } }
      if (a === -180) a = 180;
      res = { w: s0.wPct, h: s0.hCm, a };
      layoutFrame(frame, img, w.name, s0.wPct, s0.hCm, a);
      showTip(`${Math.round(a)}°`);
    }, () => { showTip(""); if (res) writeImageOpts(v, w.line, { ...res, w: res.w }); });
  }
  function startMove(e) {
    if (e.target !== img && e.target !== frame && !e.target.classList.contains("img-ovgrip")) return;
    if (e.button !== 0) return;
    const x0 = e.clientX, y0 = e.clientY;
    if (w.ov) { // hinter/vor dem Text: frei verschieben (Abstand in cm zur Stelle im Text)
      const ppc = pxPerCmNow() * zoomScale(), ov0 = { ...w.ov };
      let res = null;
      drag(e, (ev) => {
        const dx = (ev.clientX - x0) / ppc, dy = (ev.clientY - y0) / ppc;
        res = { ...ov0, x: Math.round((ov0.x + dx) * 20) / 20, y: Math.round((ov0.y + dy) * 20) / 20 };
        placeOverlay(frame, res);
        showTip(`${res.x.toFixed(1)} / ${res.y.toFixed(1)} cm`);
      }, () => { showTip(""); if (res) writeImageOpts(v, w.line, { w: widthPercent(w.opts), h: heightCm(w.opts), a: angleOf(w.opts), ov: res }); });
      return;
    }
    let moving = false, target = null;
    const caret = el("div", "img-caret");
    const snapLine = /^wrap-/.test(w.align); // Textumbruch: Bild steht immer vor einem Absatz
    drag(e, (ev) => {
      if (!moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!moving) { moving = true; frame.classList.add("img-moving"); document.body.appendChild(caret); }
      target = dropCaret(v, ev.clientX, ev.clientY, snapLine);
      if (target) { caret.style.display = ""; caret.style.top = target.top + "px"; caret.style.left = target.left + "px"; caret.style.height = target.height + "px"; }
      else caret.style.display = "none";
    }, () => {
      caret.remove(); frame.classList.remove("img-moving");
      if (moving && target) moveImageBlock(v, w.line, target.pos);
    });
  }
}
const zoomScale = () => { const p = document.querySelector(".paper"); return p ? p.getBoundingClientRect().width / (p.offsetWidth || 1) : 1; };
/* Ablageort beim Verschieben: senkrechter Strich an der Textstelle unter dem Mauszeiger */
function dropCaret(v, x, y, snapLine) {
  const cr = v.contentDOM.getBoundingClientRect();
  let pos = v.posAtCoords({ x: Math.min(Math.max(x, cr.left + 2), cr.right - 2), y }, false);
  if (pos == null) return null;
  const line = v.state.doc.lineAt(pos);
  if (imgLine(line.text) || /^\s*\\(begin|end)\{/.test(line.text)) { // auf einem Bild/Baustein: davor oder danach
    const blk = v.lineBlockAt(pos);
    pos = y > v.documentTop + blk.top + blk.height / 2 ? blk.to : blk.from;
  } else if (snapLine || !line.text.trim()) pos = line.from + /^\s*/.exec(line.text)[0].length;
  const c = v.coordsAtPos(pos, 1) || v.coordsAtPos(pos, -1);
  if (!c) return null;
  const h = Math.max(14, c.bottom - c.top);
  return { pos: snapLine || !line.text.trim() ? line.from : pos, left: c.left - 1, top: c.top, height: h };
}
const LAYOUT_ICONS = {
  knopf: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 4h14M3 16h14M3 8h4M3 12h4M13 8h4M13 12h4"/><path d="M8 13.5a2 2 0 0 1 4 0" /><rect x="8" y="7" width="4" height="7" rx="1" opacity=".0"/><path d="M8.2 13V9.5a1.8 1.8 0 0 1 3.6 0V13"/></svg>',
  oben: '<svg viewBox="0 0 32 24"><g stroke="currentColor" stroke-width="1.6"><path d="M3 3h26M3 21h26"/></g><rect x="11" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>',
  links: '<svg viewBox="0 0 32 24"><g stroke="currentColor" stroke-width="1.6"><path d="M3 3h26M18 8h11M18 12h11M18 16h11M3 21h26"/></g><rect x="3" y="7" width="12" height="10" rx="2" fill="currentColor"/></svg>',
  rechts: '<svg viewBox="0 0 32 24"><g stroke="currentColor" stroke-width="1.6"><path d="M3 3h26M3 8h11M3 12h11M3 16h11M3 21h26"/></g><rect x="17" y="7" width="12" height="10" rx="2" fill="currentColor"/></svg>',
  hinten: '<svg viewBox="0 0 32 24"><rect x="9" y="5" width="14" height="14" rx="2" fill="currentColor" opacity=".35"/><g stroke="currentColor" stroke-width="1.6"><path d="M3 4h26M3 9h26M3 14h26M3 19h26"/></g></svg>',
  vorne: '<svg viewBox="0 0 32 24"><g stroke="currentColor" stroke-width="1.6" opacity=".55"><path d="M3 4h26M3 9h26M3 14h26M3 19h26"/></g><rect x="9" y="5" width="14" height="14" rx="2" fill="currentColor"/></svg>',
};
const LAYOUTS = [
  { id: "oben", name: "Oben und unten", hint: "Bild auf eigener Zeile, Text darüber und darunter" },
  { id: "links", name: "Quadrat: Bild links", hint: "Text fliesst rechts am Bild vorbei" },
  { id: "rechts", name: "Quadrat: Bild rechts", hint: "Text fliesst links am Bild vorbei" },
  { id: "hinten", name: "Hinter den Text", hint: "Bild liegt unter dem Text, frei verschiebbar" },
  { id: "vorne", name: "Vor den Text", hint: "Bild liegt über dem Text, frei verschiebbar" },
];
function currentLayout(state, linePos) {
  const o = imgLine(state.doc.lineAt(linePos).text);
  if (o && o.ov) return o.ov.mode;
  const b = imageBlock(state, linePos);
  if (b.env === "wrapfigure") return /\\begin\{wrapfigure\}(\[\d+\])?\{[lLiI]\}/.test(b.text) ? "links" : "rechts";
  return "oben";
}
let layoutMenu = null;
function openLayoutMenu(v, linePos, anchor) {
  closeLayoutMenu();
  const cur = currentLayout(v.state, linePos);
  const m = el("div", "img-laymenu");
  m.innerHTML = `<div class="ilm-h"><span>${tr("Layoutoptionen")}</span><button type="button" class="ilm-x" title="${tr("Schliessen")}">×</button></div>
    <div class="ilm-t">${tr("Mit Textumbruch")}</div><div class="ilm-g"></div>`;
  const g = m.querySelector(".ilm-g");
  for (const L of LAYOUTS) {
    const b = el("button", "ilm-b" + (L.id === cur ? " on" : ""));
    b.type = "button";
    b.innerHTML = LAYOUT_ICONS[L.id] + `<span>${tr(L.name)}</span>`;
    b.title = tr(L.hint);
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.onclick = () => { closeLayoutMenu(); setImageLayout(v, linePos, L.id); };
    g.appendChild(b);
  }
  m.querySelector(".ilm-x").onclick = closeLayoutMenu;
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.min(window.innerWidth - mw - 8, r.right + 8) + "px";
  m.style.top = Math.max(8, Math.min(window.innerHeight - mh - 8, r.top)) + "px";
  layoutMenu = m;
  setTimeout(() => document.addEventListener("mousedown", layoutOutside, true));
}
function layoutOutside(e) { if (layoutMenu && !layoutMenu.contains(e.target)) closeLayoutMenu(); }
function closeLayoutMenu() { if (layoutMenu) { layoutMenu.remove(); layoutMenu = null; } document.removeEventListener("mousedown", layoutOutside, true); }
/* Bild in ein anderes Layout umbauen (Abbildung mit Beschriftung bleibt beim Textumbruch erhalten) */
function setImageLayout(v, linePos, mode) {
  const st = v.state, b = imageBlock(st, linePos), o = imgLine(st.doc.lineAt(linePos).text);
  if (!o) return;
  if (currentLayout(st, linePos) === mode) return;
  const ind = /^\s*/.exec(st.doc.lineAt(b.from).text)[0];
  const keepOpts = o.opts.split(",").map((x) => x.trim()).filter((x) => x && !/^(width|scale)\b/.test(x));
  let wp = widthPercent(o.opts);
  const extra = []; // Beschriftung und Label einer Abbildung
  if (b.inner) for (const m of b.inner.matchAll(/\\(caption(\[[^\]]*\])?\{(?:[^{}]|\{[^{}]*\})*\}|label\{[^}]*\})/g)) extra.push(m[0]);
  const lines = [];
  if (mode === "oben") {
    const opts = [`width=${+(wp / 100).toFixed(2)}\\linewidth`, ...keepOpts].join(",");
    if (extra.length) lines.push(`${ind}\\begin{figure}[h]`, `${ind}    \\centering`, `${ind}    \\includegraphics[${opts}]{${o.name}}`, ...extra.map((x) => `${ind}    ${x}`), `${ind}\\end{figure}`);
    else lines.push(`${ind}\\begin{center}`, `${ind}    \\includegraphics[${opts}]{${o.name}}`, `${ind}\\end{center}`);
  } else if (mode === "links" || mode === "rechts") {
    if (enclosingEnv(st.doc.toString(), b.from, LIST_ENV)) { status(tr("Textumbruch geht nicht in einer Aufzählung"), "err"); return; }
    wp = Math.min(wp, 55);
    const opts = [`width=${+(wp / 100).toFixed(2)}\\textwidth`, ...keepOpts].join(",");
    lines.push(`${ind}\\begin{wrapfigure}{${mode === "links" ? "l" : "r"}}{0pt}`, `${ind}    \\includegraphics[${opts}]{${o.name}}`, ...extra.map((x) => `${ind}    ${x}`), `${ind}\\end{wrapfigure}`);
  } else {
    const opts = [`width=${+(wp / 100).toFixed(2)}\\textwidth`, ...keepOpts].join(",");
    const ov = o.ov || { al: b.env === "flushleft" ? "l" : b.env === "flushright" ? "r" : "c", x: 0, y: 0 };
    lines.push(`${ind}\\TR${mode}{${ov.al}}{${ov.x}}{${ov.y}}{${opts}}{${o.name}}`);
    if (extra.some((x) => x.startsWith("\\caption"))) status(tr("Die Bildbeschriftung wurde entfernt – Bilder hinter oder vor dem Text haben keine Beschriftung"));
  }
  const ins = lines.join("\n");
  // Textumbruch braucht danach einen Absatz: steht keiner da, eine leere Zeile für den Text anhängen
  let tail = "";
  if (mode === "links" || mode === "rechts") {
    const nxt = b.to < st.doc.length ? st.doc.lineAt(b.to + 1) : null;
    if (!nxt || !nxt.text.trim() || /^\s*\\(section|subsection|chapter|begin|end)/.test(nxt.text)) tail = "\n" + ind;
  }
  imgSel = null;
  v.dispatch({ changes: { from: b.from, to: b.to, insert: ins + tail }, userEvent: "input.image" });
  const idx = lines.findIndex((x) => /\\(includegraphics|TRhinten|TRvorne)/.test(x));
  let p = b.from;
  for (let i = 0; i < idx; i++) p += lines[i].length + 1;
  if (imgLine(v.state.doc.lineAt(p).text)) { imgSel = v.state.doc.lineAt(p).from; }
  v.dispatch({ effects: refresh.of(null) });
  v.focus();
  schedulePreview();
}
/* Ablageort unter dem Mauszeiger: vor oder nach dem Absatz/Baustein (nie mitten in eine Zeile) */
function dropTarget(v, x, y) {
  const cr = v.contentDOM.getBoundingClientRect();
  const pos = v.posAtCoords({ x: Math.min(Math.max(x, cr.left + 2), cr.right - 2), y }, false);
  if (pos == null) return null;
  const blk = v.lineBlockAt(pos);
  const top = v.documentTop + blk.top, bottom = top + blk.height;
  const after = y > (top + bottom) / 2;
  const pr = v.contentDOM.querySelector(".cm-line") ? cr : cr;
  const cs = getComputedStyle(document.querySelector(".paper"));
  const padL = parseFloat(cs.getPropertyValue("--pad-l")) || 0, padR = parseFloat(cs.getPropertyValue("--pad-r")) || 0;
  return { pos: after ? blk.to : blk.from, after, y: after ? bottom : top, left: pr.left + padL, width: pr.width - padL - padR };
}
function moveImageBlock(v, linePos, to) {
  const st = v.state, b = imageBlock(st, linePos);
  if (to >= b.from && to <= b.to + 1) return; // auf sich selbst
  if (b.isFigure && enclosingEnv(st.doc.toString(), to, LIST_ENV)) { status(tr("Eine Abbildung kann nicht in eine Aufzählung verschoben werden"), "err"); return; }
  const delTo = Math.min(st.doc.length, b.to + 1);
  const tl = st.doc.lineAt(to);
  // mitten im Text: Absatz an dieser Stelle teilen, das Bild kommt dazwischen
  if (to > tl.from && to < tl.to && st.doc.sliceString(tl.from, to).trim()) {
    const before = st.doc.sliceString(tl.from, to).replace(/\s+$/, ""), after = st.doc.sliceString(to, tl.to).replace(/^\s+/, "");
    const ind = /^\s*/.exec(tl.text)[0];
    const sep = enterBreakOn() ? "\n" : "\n\n";
    const insText = before + sep + b.text + sep + ind + after;
    const changes = [{ from: b.from, to: delTo }, { from: tl.from, to: tl.to, insert: insText }].sort((p, q) => p.from - q.from);
    if (b.from < tl.to && delTo > tl.from) return;
    const offs = linePos - b.from;
    const tr1 = st.update({ changes, userEvent: "move.image", scrollIntoView: false });
    const start = tr1.changes.mapPos(tl.from, -1) + before.length + sep.length;
    imgSel = null;
    v.dispatch(tr1);
    const p1 = Math.min(v.state.doc.length, start + offs);
    if (imgLine(v.state.doc.lineAt(p1).text)) { imgSel = v.state.doc.lineAt(p1).from; v.dispatch({ effects: refresh.of(null) }); }
    return;
  }
  const atLineStart = to === tl.from;
  const ins = atLineStart ? b.text + "\n" : "\n" + b.text;
  const changes = [{ from: b.from, to: delTo }, { from: to, insert: ins }].sort((p, q) => p.from - q.from);
  const offs = linePos - b.from; // Bildzeile innerhalb des Blocks
  const tr0 = st.update({ changes, userEvent: "move.image", scrollIntoView: false });
  const newStart = tr0.changes.mapPos(to, -1) + (atLineStart ? 0 : 1);
  imgSel = null;
  v.dispatch(tr0);
  const p = Math.min(v.state.doc.length, newStart + offs);
  if (imgLine(v.state.doc.lineAt(p).text)) { imgSel = v.state.doc.lineAt(p).from; v.dispatch({ effects: refresh.of(null) }); }
}

/* ------------------------------------------------------------------ */
/* Bilddateien aus dem Explorer ins Dokument ziehen                    */
/* (HTML5-Ziehen ist im Fenster eingeschaltet – damit funktioniert     */
/*  auch das Verschieben von markiertem Text)                          */
/* ------------------------------------------------------------------ */
const isFileDrag = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
const IMG_EXT = /\.(png|jpe?g|pdf)$/i;
let fileDropLine = null, fileDragDepth = 0;
function showFileDrop(t) {
  if (!fileDropLine) { fileDropLine = el("div", "img-drop"); document.body.appendChild(fileDropLine); }
  if (!t) { fileDropLine.style.display = "none"; return; }
  Object.assign(fileDropLine.style, { display: "", top: t.y + "px", left: t.left + "px", width: t.width + "px" });
}
function endFileDrag() { fileDragDepth = 0; app.classList.remove("file-over"); if (fileDropLine) { fileDropLine.remove(); fileDropLine = null; } }
function figureSnippet(state, pos, name) {
  const slug = name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bild";
  const li = listIndentAt(state, pos);
  if (li == null) return `\\begin{figure}[h]\n    \\centering\n    \\includegraphics[width=0.6\\linewidth]{${name}}\n    \\caption{}\n    \\label{fig:${slug}}\n\\end{figure}`;
  const i = li + "    ";
  return `${i}\\begin{center}\n${i}    \\includegraphics[width=0.6\\linewidth]{${name}}\n${i}    \\captionof{figure}{}\n${i}    \\label{fig:${slug}}\n${i}\\end{center}`;
}
function insertFigureAt(v, name, pos) {
  const st = v.state, L = st.doc.lineAt(pos);
  const atStart = pos === L.from && L.text.trim() !== "";
  const snip = figureSnippet(st, pos, name);
  const ins = atStart ? snip + "\n" : (L.text.trim() ? "\n" : "") + snip;
  const at = atStart ? pos : (L.text.trim() ? L.to : L.from);
  v.dispatch({ changes: { from: at, to: L.text.trim() || atStart ? at : L.to, insert: ins }, userEvent: "input.drop", scrollIntoView: true });
  const p = at + ins.indexOf("\\includegraphics");
  imgSel = v.state.doc.lineAt(p).from;
  v.dispatch({ effects: refresh.of(null) });
  return v.state.doc.lineAt(p).to;
}
async function dropImageFiles(v, files, x, y) {
  const imgs = files.filter((f) => IMG_EXT.test(f.name));
  if (!imgs.length) { status(tr("Nur Bilder (PNG, JPG oder PDF) können hier abgelegt werden"), "err"); return; }
  const t = dropTarget(v, x, y);
  let pos = t ? t.pos : v.state.selection.main.head;
  for (const f of imgs) {
    if (f.size > 40 * 1024 * 1024) { status(tr("Das Bild ist zu gross (höchstens 40 MB)"), "err"); continue; }
    const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(f); });
    let name = f.name.replace(/\s+/g, "_");
    try {
      if (invoke) name = (await invoke("import_image", { name: f.name, data: String(url).split(",")[1] || "", path: imgBase() })).name;
    } catch (e) { status(tr("Bild: {0}", e), "err"); continue; }
    imageCache.delete(imageKey(name));
    if (!invoke || /^data:image\//.test(url)) imageCache.set(imageKey(name), url);
    if (imageHook) imageHook(name, url);
    pos = insertFigureAt(v, name, pos);
  }
}
const stageBox = document.querySelector(".stage");
stageBox.addEventListener("dragenter", (e) => { if (!isFileDrag(e)) return; e.preventDefault(); fileDragDepth++; app.classList.add("file-over"); }, true);
stageBox.addEventListener("dragover", (e) => {
  if (!isFileDrag(e)) return;
  e.preventDefault(); e.stopPropagation();
  e.dataTransfer.dropEffect = "copy";
  app.classList.add("file-over");
  showFileDrop(app.classList.contains("mode-code") ? null : dropTarget(view, e.clientX, e.clientY));
}, true);
stageBox.addEventListener("dragleave", (e) => { if (!isFileDrag(e)) return; if (--fileDragDepth <= 0) endFileDrag(); }, true);
stageBox.addEventListener("drop", (e) => {
  if (!isFileDrag(e)) return;
  e.preventDefault(); e.stopPropagation();
  const files = [...e.dataTransfer.files];
  endFileDrag();
  dropImageFiles(view, files, e.clientX, e.clientY);
}, true);
// Dateien neben dem Blatt fallen lassen: nicht als Seite im Fenster öffnen
window.addEventListener("dragover", (e) => { if (isFileDrag(e)) e.preventDefault(); });
window.addEventListener("drop", (e) => { if (isFileDrag(e)) { e.preventDefault(); endFileDrag(); } });

/* ------------------------------------------------------------------ */
/* Markierten Text verschieben – mit Formatierung                      */
/* Beim Ziehen wird die Auswahl an Formatierungsgrenzen angepasst:     */
/* ganz markiertes Fett/Kursiv/Farbe … wandert mit seinem Befehl,      */
/* ein Teilstück bekommt die Formatierung mit, verdeckte Bausteine     */
/* (Formeln, Verweise …) werden nie zerschnitten.                      */
/* ------------------------------------------------------------------ */
const FMT_ONE = /\\(textbf|textit|emph|underline|uline|sout|texttt|textsc|textsf|textrm|textsuperscript|textsubscript)\{|\\(textcolor(?:\[[^\]]*\])?\{[^{}]*\}|hlc\{[^{}]*\}|colorbox\{[^{}]*\})\{|\{\\(tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge|fontsize\{[^{}]*\}\{[^{}]*\}\\selectfont)\b\s*/g;
function fmtGroups(text, lo, hi) {
  const out = [];
  const start = Math.max(0, text.lastIndexOf("\n\n", lo)), stop = text.indexOf("\n\n", hi);
  const part = text.slice(start, stop < 0 ? text.length : stop);
  for (const m of part.matchAll(FMT_ONE)) {
    const from = start + m.index, cf = from + m[0].length;
    const openBrace = m[3] ? from : cf - 1;
    const close = matchBrace(text, openBrace);
    if (close < 0) continue;
    out.push({ from, cf, ct: close, end: close + 1, open: m[0] });
  }
  return out;
}
function dragRange(state, a, b) {
  const text = state.doc.toString(), groups = fmtGroups(text, a, b);
  const atomic = state.field(writeDecorations, false)?.atomic;
  for (let round = 0, changed = true; changed && round < 8; round++) {
    changed = false;
    for (const g of groups) {
      const inA = a > g.from && a < g.end, inB = b > g.from && b < g.end;
      if (inA !== inB) { if (g.from < a) a = g.from; if (g.end > b) b = g.end; changed = true; }
      else if (inA && inB) {
        if (a <= g.cf && b >= g.ct) { a = g.from; b = g.end; changed = true; }
        else { if (a < g.cf) { a = g.cf; changed = true; } if (b > g.ct) { b = g.ct; changed = true; } }
      }
    }
    if (atomic) atomic.between(Math.max(0, a - 1), Math.min(text.length, b + 1), (f, t) => {
      if (f < a && a < t) { a = f; changed = true; }
      if (f < b && b < t) { b = t; changed = true; }
    });
  }
  const wraps = groups.filter((g) => g.cf <= a && b <= g.ct).sort((p, q) => p.from - q.from);
  const frag = wraps.map((g) => g.open).join("") + text.slice(a, b) + "}".repeat(wraps.length);
  return { a, b, frag };
}
let dragFrag = null;
view.dom.addEventListener("dragstart", (e) => {
  dragFrag = null;
  if (app.classList.contains("mode-code") || e.target.closest?.(".img-frame")) return;
  const sel = view.state.selection.main;
  if (sel.empty) return;
  const r = dragRange(view.state, sel.from, sel.to);
  if (r.a !== sel.from || r.b !== sel.to) view.dispatch({ selection: { anchor: r.a, head: r.b }, userEvent: "select.drag" });
  dragFrag = r.frag;
}, true);
view.contentDOM.addEventListener("dragstart", (e) => { if (dragFrag != null && e.dataTransfer) e.dataTransfer.setData("text/plain", dragFrag); });
/* nach dem Verschieben Leerzeichen wie in Word richten: keine doppelten, keine vor Satzzeichen, zwischen Wörtern eins */
view.dispatch({ effects: StateEffect.appendConfig.of(EditorView.updateListener.of((u) => {
  if (!u.docChanged || !u.transactions.some((t) => t.isUserEvent("move.drop"))) return;
  const doc = u.state.doc, fix = [];
  const ch = (p) => (p >= 0 && p < doc.length ? doc.sliceString(p, p + 1) : "");
  const word = (c) => /[\p{L}\p{N}}$\\]/u.test(c);
  u.changes.iterChanges((fa, ta, fb, tb, ins) => {
    if (ins.length) {
      const first = ch(fb), last = ch(tb - 1);
      if (word(ch(fb - 1)) && /[\p{L}\p{N}\\]/u.test(first)) fix.push({ from: fb, insert: " " });
      if (word(last) && /[\p{L}\p{N}\\]/u.test(ch(tb))) fix.push({ from: tb, insert: " " });
    } else if (ta > fa) {
      if (ch(fb - 1) === " " && (ch(fb) === " " || /[.,;:!?)]/.test(ch(fb)) || ch(fb) === "}" && ch(fb + 1) === " ")) fix.push({ from: fb - 1, to: fb });
      else if ((fb === 0 || ch(fb - 1) === "\n") && ch(fb) === " ") fix.push({ from: fb, to: fb + 1 });
    }
  });
  if (fix.length) setTimeout(() => u.view.dispatch({ changes: fix.sort((p, q) => p.from - q.from), userEvent: "move.drop" }));
})) });

/* Menüband bei schmalem Fenster: mit dem Mausrad seitlich verschieben; am Rand ausblenden, wenn noch mehr kommt */
for (const t of document.querySelectorAll(".ribbon .tools")) {
  const upd = () => {
    const more = t.scrollWidth > t.clientWidth + 1;
    t.classList.toggle("more-r", more && t.scrollLeft + t.clientWidth < t.scrollWidth - 2);
    t.classList.toggle("more-l", more && t.scrollLeft > 2);
  };
  t.addEventListener("wheel", (e) => {
    if (t.scrollWidth <= t.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    t.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive: false });
  t.addEventListener("scroll", upd, { passive: true });
  new ResizeObserver(upd).observe(t);
  new MutationObserver(upd).observe(t, { attributes: true, attributeFilter: ["hidden", "class"] });
}

/* Alles aufgebaut (Hauptmenü liegt schon darüber): Oberfläche zeigen, siehe body.booting in app.css */
document.body.classList.remove("booting");
