/* Grössen ziehen: Seitenleiste, Navigation im Hauptmenü, Feld neben der Symbolleiste rechts (Chat usw.),
   Protokoll unter dem PDF und Dialoge lassen sich mit der Maus grösser und kleiner ziehen.
   TexRay merkt sich jede Grösse; ein Doppelklick auf den Griff stellt die Standardgrösse wieder her.
   (Das PDF-Fenster hat seinen eigenen Griff in main.js, die Fenstergrösse der App merkt sich Tauri.) */

const TIP = "Ziehen, um die Grösse zu ändern (Doppelklick: zurücksetzen)";

/* Ein Griff zum Ziehen.
   achse "x" (Breite) oder "y" (Höhe); richtung: +1 = Ziehen nach rechts/unten macht grösser, −1 umgekehrt (auch als Funktion).
   groesse(): aktuelle Grösse in px · setzen(px | 0): anwenden (0 = Standard) · min / max(): Grenzen
   key: Name im Speicher (auch als Funktion) · laden: gespeicherte Grösse beim Start und bei Fensteränderungen selbst anwenden */
export function griff(cls, { store, tr, key, achse = "x", richtung = 1, groesse, setzen, min = 120, max = () => 4000, ende, laden = true }) {
  const g = document.createElement("div");
  g.className = `tr-griff tr-griff-${achse} ${cls}`;
  g.title = tr(TIP);
  const name = () => (typeof key === "function" ? key() : key);
  const klemmen = (px) => Math.round(Math.min(Math.max(min, max()), Math.max(min, px)));
  const anwenden = (px) => { if (!px) { setzen(0); return 0; } const w = klemmen(px); setzen(w); return w; };
  const fertig = () => { if (ende) ende(); dispatchEvent(new Event("resize")); };

  g.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    const p0 = achse === "x" ? e.clientX : e.clientY, s0 = groesse();
    const r = typeof richtung === "function" ? richtung() : richtung;
    let zuletzt = 0;
    document.body.classList.add("tr-ziehen", "tr-ziehen-" + achse);
    const move = (ev) => { zuletzt = anwenden(s0 + r * ((achse === "x" ? ev.clientX : ev.clientY) - p0)); };
    const up = () => {
      g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", up); g.removeEventListener("pointercancel", up);
      document.body.classList.remove("tr-ziehen", "tr-ziehen-" + achse);
      if (zuletzt) store.set(name(), zuletzt);
      fertig();
    };
    g.addEventListener("pointermove", move); g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up);
  });
  g.addEventListener("dblclick", () => { anwenden(0); store.set(name(), 0); fertig(); });

  if (laden) {
    const gespeichert = () => store.get(name(), 0);
    if (gespeichert()) anwenden(gespeichert());
    // Fenster kleiner gemacht: Grösse so weit nötig einschränken (die gespeicherte Einstellung bleibt)
    let t = null;
    addEventListener("resize", () => {
      if (document.body.classList.contains("tr-ziehen")) return;
      clearTimeout(t); t = setTimeout(() => { if (gespeichert()) anwenden(gespeichert()); }, 60);
    });
  }
  return g;
}

export function initGroesse({ store, tr, nachher }) {
  const rtl = () => document.documentElement.dir === "rtl";
  const ctx = { store, tr };

  /* ---------- Seitenleiste links (Projektdateien, Gliederung, Hinweise) ---------- */
  const app = document.querySelector(".app"), side = document.querySelector(".side");
  if (app && side) {
    const g = griff("tr-griff-side", {
      ...ctx, key: "sideW", richtung: () => (rtl() ? -1 : 1),
      groesse: () => side.offsetWidth,
      setzen: (w) => (w ? app.style.setProperty("--sidew", w + "px") : app.style.removeProperty("--sidew")),
      min: 170, max: () => Math.min(560, Math.round(innerWidth * 0.4)),
      ende: nachher,
    });
    app.appendChild(g);
    const sichtbar = () => { g.hidden = getComputedStyle(side).display === "none"; };
    addEventListener("resize", sichtbar);
    new MutationObserver(sichtbar).observe(app, { attributes: true, attributeFilter: ["class"] });
    sichtbar();
  }

  /* ---------- Protokoll unter dem PDF ---------- */
  const log = document.getElementById("pdf-log");
  if (log) {
    const pane = log.closest(".pdfpane");
    const g = griff("tr-griff-log", {
      ...ctx, key: "pdfLogH", achse: "y", richtung: -1,
      groesse: () => log.offsetHeight,
      setzen: (h) => { if (h) { log.style.setProperty("--logh", h + "px"); log.classList.add("tr-fest"); } else { log.style.removeProperty("--logh"); log.classList.remove("tr-fest"); } },
      min: 60, max: () => Math.max(60, (pane ? pane.offsetHeight : innerHeight) - 140),
    });
    log.before(g);
  }

  /* ---------- Navigation im Hauptmenü «Datei» ---------- */
  const bs = document.getElementById("backstage"), nav = bs && bs.querySelector(".bs-nav");
  if (bs && nav) {
    bs.appendChild(griff("tr-griff-bs", {
      ...ctx, key: "bsNavW", richtung: () => (rtl() ? -1 : 1),
      groesse: () => nav.offsetWidth,
      setzen: (w) => (w ? bs.style.setProperty("--bsnavw", w + "px") : bs.style.removeProperty("--bsnavw")),
      min: 150, max: () => Math.min(420, Math.round(innerWidth * 0.35)),
    }));
  }

  /* ---------- Dialoge: an der Ecke unten rechts ziehen ---------- */
  const groessen = () => store.get("dlgSizes", {});
  const ECKE = 18;
  function dialog(wrap) {
    if (!(wrap instanceof HTMLElement) || !wrap.classList.contains("modal") && !wrap.classList.contains("share-modal")) return;
    const card = wrap.firstElementChild;
    if (!card || card.classList.contains("tr-dlg")) return;
    const key = wrap.id || [...wrap.classList].find((c) => c !== "modal") || card.className.split(" ")[0];
    if (!key) return;
    card.classList.add("tr-dlg");
    const s = groessen()[key];
    if (s) { card.style.width = s.w + "px"; card.style.height = s.h + "px"; }
    const inEcke = (e) => { const r = card.getBoundingClientRect(); return (rtl() ? e.clientX < r.left + ECKE : e.clientX > r.right - ECKE) && e.clientY > r.bottom - ECKE; };
    card.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !inEcke(e)) return;
      const w0 = card.offsetWidth, h0 = card.offsetHeight;
      const up = () => {
        removeEventListener("pointerup", up, true);
        if (card.offsetWidth === w0 && card.offsetHeight === h0) return;
        const alle = groessen(); alle[key] = { w: card.offsetWidth, h: card.offsetHeight }; store.set("dlgSizes", alle);
      };
      addEventListener("pointerup", up, true);
    });
    card.addEventListener("dblclick", (e) => {
      if (!inEcke(e)) return;
      card.style.width = ""; card.style.height = "";
      const alle = groessen(); delete alle[key]; store.set("dlgSizes", alle);
    });
  }
  document.querySelectorAll("body > .modal, body > .share-modal").forEach(dialog);
  new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach(dialog); }).observe(document.body, { childList: true });
}
