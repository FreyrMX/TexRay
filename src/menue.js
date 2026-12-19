/* TexRay – Editor-Menü als Liste (ab 0.16)
   Tabs → Blöcke → Elemente. Daraus entstehen die Menüleiste, das ↘-Fenster jedes Blocks,
   die Ablage im Anpassen-Modus und die Menü-Einträge im Lexikon.
   Element: { id, art: "knopf"|"auswahl"|"feld"|"haken", text, symbol?, tip?, standard,
              act?/arg? (ACTIONS in main.js) | menu? (Aufklapp-Menü #m-…) | knopfId? (bestehender Knopf)
              | feldId? (bestehendes Feld) | befehl? (neue-befehle.js), nur?: "desk"|"web" }
   Die gespeicherte Anpassung enthält nur Abweichungen vom Standard:
   { v: 1, reihenfolge: { [tabId]: blockId[] }, sicht: { [elId]: boolean } } */

const K = (id, text, x) => ({ id, art: "knopf", text, standard: true, ...x });
const A = (id, text, x) => ({ id, art: "auswahl", text, standard: true, ...x });
const F = (id, text, feldId, x) => ({ id, art: "feld", text, feldId, standard: true, ...x });
const H = (id, text, feldId, x) => ({ id, art: "haken", text, feldId, standard: true, ...x });
const aus = { standard: false };

export const MENUE = [
  { id: "start", name: "Start", bloecke: [
    { id: "b-absatz", name: "Absatz", el: [
      A("e-format", "Absatzformat", { menu: "m-para", tip: "Überschriften und normaler Text" }),
      A("e-ausrichtung", "Ausrichtung", { menu: "m-align", tip: "Links, zentriert, rechts, Blocksatz" }),
      K("e-aufzaehlung", "Aufzählung", { act: "list", symbol: "•≡" }),
      K("e-nummeriert", "Nummerierte Liste", { act: "enum", symbol: "1≡" }),
      K("e-zitat", "Zitat", { befehl: "zitat", symbol: "❝", tip: "Eingerückter Absatz für Zitate" }),
      K("e-begriffe", "Begriffsliste", { befehl: "begriffe", symbol: "☰", tip: "Begriff fett, Erklärung daneben", ...aus }),
      A("e-listenstil", "Listenstil", { befehl: "listenstil", symbol: "a)", tip: "1. · a) · i) · – · ✓", ...aus }),
      K("e-code", "Code-Block", { befehl: "code", symbol: "{ }", tip: "Programmcode mit Farben", ...aus }),
      K("e-ohnenummer", "Überschrift ohne Nummer", { befehl: "ohneNummer", symbol: "§", tip: "Diese Überschrift bekommt keine Nummer", ...aus }),
    ] },
    { id: "b-schrift", name: "Schrift", el: [
      K("e-fett", "Fett", { act: "bold", symbol: "<b>F</b>", tip: "Strg+B" }),
      K("e-kursiv", "Kursiv", { act: "italic", symbol: '<i style="font-family:var(--serif)">K</i>', tip: "Strg+I" }),
      K("e-unterstrichen", "Unterstrichen", { act: "underline", symbol: "<u>U</u>", tip: "Strg+U" }),
      K("e-durchgestrichen", "Durchgestrichen", { act: "strike", symbol: "<s>S</s>" }),
      K("e-hoch", "Hochgestellt", { act: "sup", symbol: "x<sup>2</sup>" }),
      K("e-tief", "Tiefgestellt", { act: "sub", symbol: "x<sub>2</sub>" }),
      K("e-kapitaelchen", "Kapitälchen", { befehl: "kapitaelchen", symbol: "Kᴀᴘ", ...aus }),
      K("e-mono", "Schreibmaschine", { befehl: "mono", symbol: "<tt>Tt</tt>", ...aus }),
      K("e-serifenlos", "Serifenlos", { befehl: "serifenlos", symbol: '<span style="font-family:Arial,sans-serif">Ss</span>', ...aus }),
    ] },
    { id: "b-farbe", name: "Farbe & Grösse", el: [
      A("e-farbe", "Schriftfarbe", { menu: "m-color" }),
      A("e-markieren", "Markieren", { menu: "m-hl", tip: "Klick: Markier-Modus, ▾: Farbe wählen" }),
      A("e-groesse", "Schriftgrösse", { menu: "m-size", tip: "Mit «Wörter zählen»" }),
      K("e-umrahmen", "Umrahmen", { befehl: "umrahmen", symbol: '<span style="border:1px solid;padding:0 3px">ab</span>', tip: "Rahmen um den Text", ...aus }),
    ] },
    { id: "b-abstand", name: "Abstand", el: [
      A("e-abstand", "Abstand einfügen", { befehl: "abstand", symbol: "↕", tip: "Klein, mittel, gross oder eigener Wert" }),
      K("e-ohneeinzug", "Ohne Einzug beginnen", { befehl: "ohneEinzug", symbol: "⇤", tip: "Dieser Absatz beginnt ohne Einzug", ...aus }),
    ] },
  ] },
  { id: "insert", name: "Einfügen", bloecke: [
    { id: "b-formeln", name: "Formeln", el: [
      K("e-formel", "Formel", { act: "math", symbol: "x²", tip: "Formel im Text (Strg+M)" }),
      K("e-formelblock", "Formelblock", { act: "mathblock", symbol: "∫", tip: "Strg+Shift+M" }),
      K("e-gleichung", "Nummerierte Gleichung", { befehl: "gleichung", symbol: "(1)", tip: "Mit Nummer rechts, man kann darauf verweisen" }),
      K("e-rechenweg", "Mehrzeiliger Rechenweg", { befehl: "rechenweg", symbol: "⇉", tip: "Zeilen am = ausgerichtet" }),
      K("e-einheit", "Zahl mit Einheit", { befehl: "einheit", symbol: "m/s", tip: "Zum Beispiel 9,81 m/s² sauber gesetzt", ...aus }),
      K("e-einrahmen", "Formel einrahmen", { befehl: "einrahmen", symbol: "▢", tip: "Ein Resultat hervorheben", ...aus }),
    ] },
    { id: "b-bilder", name: "Bilder & Zeichnen", el: [
      K("e-bild", "Bild", { act: "image", symbol: "🖼" }),
      K("e-zeichnen", "Zeichnen", { knopfId: "btn-draw", symbol: "✎", tip: "Mit Stift, Touchpad oder Maus direkt ins Dokument zeichnen" }),
      K("e-unterschrift", "Unterschrift", { knopfId: "btn-sig", symbol: "✍", tip: "Unterschrift zeichnen und einfügen", ...aus }),
      K("e-nebeneinander", "Bilder nebeneinander", { befehl: "nebeneinander", symbol: "◫", tip: "Mit Beschriftung (a), (b)", ...aus }),
    ] },
    { id: "b-tabellen", name: "Tabellen", el: [
      K("e-tabelle", "Tabelle", { act: "table", symbol: "▦" }),
      K("e-langetabelle", "Tabelle über mehrere Seiten", { befehl: "langeTabelle", symbol: "▤", tip: "Die Kopfzeile wiederholt sich auf jeder Seite", ...aus }),
    ] },
    { id: "b-kaesten", name: "Kästen", el: [
      K("e-merksatz", "Merksatz", { befehl: "merksatz", symbol: "💡", tip: "Farbiger Kasten für Merksätze und Hinweise" }),
      K("e-definition", "Definition", { befehl: "definition", symbol: "Def.", tip: "Nummeriert: Definition 1.1", ...aus }),
      K("e-satz", "Satz / Lemma / Beweis", { befehl: "satz", symbol: "Satz", tip: "Nummerierter Satz, Beweis endet mit ∎", ...aus }),
      K("e-beispiel", "Beispiel", { befehl: "beispiel", symbol: "Bsp.", tip: "Nummeriertes Beispiel", ...aus }),
    ] },
    { id: "b-verweise", name: "Verweise", el: [
      K("e-link", "Link", { act: "link", symbol: "🔗", tip: "Strg+K" }),
      K("e-fussnote", "Fussnote", { act: "footnote", symbol: "¹" }),
      K("e-verweis", "Verweis", { knopfId: "btn-ref", symbol: "↪", tip: "Auf eine Überschrift, Abbildung oder Tabelle" }),
      K("e-zitieren", "Quelle zitieren", { befehl: "zitieren", symbol: "[1]", tip: "Eine Quelle aus der .bib-Datei", nur: "desk" }),
      K("e-randnotiz", "Randnotiz", { befehl: "randnotiz", symbol: "✎", tip: "Text am Seitenrand", ...aus }),
      A("e-emoji", "Emoji", { menu: "m-emoji", symbol: "🙂", tip: "Auch mit Windows-Taste + Punkt", ...aus }),
    ] },
    { id: "b-aufbau", name: "Aufbau", el: [
      K("e-titelblock", "Titelblock", { act: "maketitle" }),
      K("e-inhalt", "Inhaltsverzeichnis", { act: "toc" }),
      K("e-seitenumbruch", "Seitenumbruch", { act: "newpage", tip: "Der Text danach beginnt auf einer neuen Seite (Strg+Enter)" }),
      K("e-literatur", "Literaturverzeichnis", { befehl: "literatur", tip: "Aus der .bib-Datei", nur: "desk" }),
      K("e-zusammenfassung", "Zusammenfassung", { befehl: "zusammenfassung", tip: "Abstract am Anfang", ...aus }),
      K("e-abbverz", "Abbildungsverzeichnis", { befehl: "abbVerz", ...aus }),
      K("e-tabverz", "Tabellenverzeichnis", { befehl: "tabVerz", ...aus }),
      K("e-anhang", "Anhang beginnen", { befehl: "anhang", tip: "Kapitel danach heissen A, B, C", ...aus }),
    ] },
  ] },
  { id: "layout", name: "Layout", bloecke: [
    { id: "b-seite", name: "Seite", el: [
      F("e-papier", "Papierformat", "pg-paper"),
      F("e-lage", "Seitenlage", "pg-orient"),
      K("e-querseite", "Einzelne Seite quer", { befehl: "querSeite", symbol: "⟲", tip: "Für breite Tabellen", ...aus }),
      F("e-druck", "Ein- oder beidseitig", "pg-druck", aus),
    ] },
    { id: "b-raender", name: "Ränder", el: [
      F("e-raender", "Seitenränder", "pg-margin"),
      A("e-raender-einzeln", "Ränder anpassen", { menu: "m-margins", tip: "Jeden Rand einzeln einstellen" }),
    ] },
    { id: "b-spalten", name: "Spalten", el: [
      F("e-spalten", "Spalten", "pg-spalten", { tip: "Ganzes Dokument in 1, 2 oder 3 Spalten" }),
    ] },
    { id: "b-schriftabstand", name: "Schrift & Abstand", el: [
      F("e-grundschrift", "Grundschrift", "pg-size"),
      F("e-schriftart", "Schriftart", "pg-font"),
      F("e-zeilenabstand", "Zeilenabstand", "pg-spacing"),
      F("e-absaetze", "Absätze trennen", "pg-absatz", { tip: "Mit Einzug oder mit Leerzeile" }),
    ] },
    { id: "b-kopffuss", name: "Kopf & Fuss", el: [
      K("e-kopffuss", "Kopf- & Fusszeile", { knopfId: "btn-kf", tip: "Kopf- und Fusszeile, Seitenzahlen, Logo" }),
      F("e-seitenzahlen", "Seitenzahlen", "pg-seitenzahlen", { tip: "1, 2, 3 · i, ii, iii · keine", ...aus }),
    ] },
  ] },
  { id: "doc", name: "Dokument", bloecke: [
    { id: "b-angaben", name: "Angaben", el: [
      F("e-titel", "Titel", "meta-title"),
      F("e-autor", "Autor", "meta-author"),
      F("e-datum", "Datum", "meta-date"),
      F("e-untertitel", "Untertitel / Schule", "meta-subtitle", { tip: "Erscheint im Titelblock", ...aus }),
    ] },
    { id: "b-sprache", name: "Sprache & Art", el: [
      F("e-doksprache", "Dokumentsprache", "meta-lang"),
      F("e-art", "Art", "meta-cls"),
    ] },
    { id: "b-nummerierung", name: "Nummerierung", el: [
      F("e-nummertiefe", "Überschriften nummerieren", "doc-nummer"),
      F("e-toctiefe", "Tiefe im Inhaltsverzeichnis", "doc-toctiefe", aus),
      F("e-prokapitel", "Nummern pro Kapitel", "doc-prokapitel", { tip: "Gleichungen und Abbildungen pro Kapitel nummerieren: (2.3)", ...aus }),
    ] },
    { id: "b-links", name: "Links", el: [
      F("e-links", "Links im PDF", "doc-links", { tip: "Farbig, umrandet oder unsichtbar", ...aus }),
    ] },
    { id: "b-fortgeschritten", name: "Für Fortgeschrittene", el: [
      A("e-praeambel", "Präambel", { menu: "m-preamble", tip: "Eigene Befehle in der Präambel", ...aus }),
      A("e-pakete", "Pakete", { menu: "m-pkgs", tip: "Automatisch eingebundene Pakete", ...aus }),
    ] },
  ] },
  { id: "check", name: "Prüfen", bloecke: [
    { id: "b-rechtschreibung", name: "Rechtschreibung", el: [
      H("e-rechtschreibung", "Rechtschreibung prüfen", "pg-spell"),
    ] },
    { id: "b-schreibhilfen", name: "Schreibhilfen", el: [
      H("e-autokorrektur", "Autokorrektur", "pg-auto"),
      H("e-enter", "Enter = neue Zeile", "pg-enter"),
    ] },
    { id: "b-aufraeumen", name: "Aufräumen", el: [
      K("e-anfuehrung", "Anführungszeichen umwandeln", { knopfId: "btn-quotes", symbol: "„ “", tip: "Im ganzen Dokument" }),
      K("e-zeilenverbinden", "Zeilenumbrüche entfernen", { act: "joinlines", symbol: "⤶", tip: "Zum Beispiel nach dem Einfügen aus einem PDF" }),
    ] },
    { id: "b-ueberarbeiten", name: "Überarbeiten", el: [
      H("e-wasserzeichen", "Wasserzeichen «Entwurf»", "doc-wasserzeichen", aus),
      H("e-zeilennummern", "Zeilennummern", "doc-zeilennummern", aus),
      K("e-notiz", "Notiz im PDF", { befehl: "notiz", symbol: "💬", tip: "Farbiger Zettel am Rand", ...aus }),
    ] },
  ] },
];

export const leer = () => ({ v: 1, reihenfolge: {}, sicht: {}, abstand: {} });

const kopie = (a) => {
  const n = { v: 1, reihenfolge: { ...(a && a.reihenfolge) }, sicht: { ...(a && a.sicht) }, abstand: { ...(a && a.abstand) } };
  if (a && a.zeilen) n.zeilen = a.zeilen;
  return n;
};
const passt = (e, istDesk) => !e.nur || e.nur === (istDesk ? "desk" : "web");

/** Reihenfolge der Blöcke eines Tabs: gespeicherte zuerst, unbekannte ids weg,
    fehlende (z.B. neu in einem Update) hinter ihrem Standard-Vorgänger */
function blockFolge(tab, gespeichert) {
  const std = tab.bloecke.map((b) => b.id);
  const folge = (Array.isArray(gespeichert) ? gespeichert : []).filter((id, i, l) => std.includes(id) && l.indexOf(id) === i);
  std.forEach((id, i) => {
    if (folge.includes(id)) return;
    let pos = 0;
    for (let j = i - 1; j >= 0; j--) { const k = folge.indexOf(std[j]); if (k >= 0) { pos = k + 1; break; } }
    folge.splice(pos, 0, id);
  });
  return folge.map((id) => tab.bloecke.find((b) => b.id === id));
}

export function anordnung(menue, a, istDesk) {
  const sicht = (a && a.sicht) || {};
  return menue.map((tab) => ({
    tab,
    bloecke: blockFolge(tab, a && a.reihenfolge && a.reihenfolge[tab.id]).map((block) => {
      const el = block.el.filter((e) => passt(e, istDesk));
      const zeigt = (e) => (e.id in sicht ? !!sicht[e.id] : e.standard);
      return { block, sichtbar: el.filter(zeigt), versteckt: el.filter((e) => !zeigt(e)), abstand: (a && a.abstand && a.abstand[block.id]) || 0 };
    }),
  }));
}

export function findeEl(menue, elId) {
  for (const tab of menue) for (const block of tab.bloecke) for (const el of block.el) if (el.id === elId) return { tab, block, el };
  return null;
}

export function setzeSicht(a, elId, sichtbar) {
  const n = kopie(a), f = findeEl(MENUE, elId);
  if (!f) return n;
  if (f.el.standard === !!sichtbar) delete n.sicht[elId];
  else n.sicht[elId] = !!sichtbar;
  return n;
}

export function verschiebe(a, menue, tabId, blockId, zielIndex) {
  const n = kopie(a), tab = menue.find((t) => t.id === tabId);
  if (!tab || !tab.bloecke.some((b) => b.id === blockId)) return n;
  const folge = blockFolge(tab, n.reihenfolge[tabId]).map((b) => b.id).filter((id) => id !== blockId);
  folge.splice(Math.max(0, Math.min(folge.length, zielIndex)), 0, blockId);
  n.reihenfolge[tabId] = folge;
  return n;
}

export function zuruecksetzen(a, menue, tabId) {
  const n = kopie(a), tab = menue.find((t) => t.id === tabId);
  delete n.reihenfolge[tabId];
  if (tab) for (const b of tab.bloecke) { delete n.abstand[b.id]; for (const e of b.el) delete n.sicht[e.id]; }
  return n;
}

/** Freie Lücke (in px) links vor einem Block – so lassen sich Blöcke frei in der Leiste verteilen */
export function setzeAbstand(a, blockId, px) {
  const n = kopie(a);
  if (!MENUE.some((t) => t.bloecke.some((b) => b.id === blockId))) return n;
  const w = Math.round(Math.min(1200, Math.max(0, +px || 0)));
  if (w < 8) delete n.abstand[blockId]; else n.abstand[blockId] = w;
  return n;
}

/** Leistenhöhe: Anzahl Knopf-Zeilen pro Block (1–4, Standard 2) */
export const zeilen = (a) => (a && a.zeilen) || 2;
export function setzeZeilen(a, z) {
  const n = kopie(a);
  const r = Math.round(+z);
  n.zeilen = Number.isFinite(r) ? Math.min(4, Math.max(1, r)) : 2;
  return n;
}
