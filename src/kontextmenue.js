/* TexRay – Rechtsklick-Menü im TexRay-Stil (ab 0.16)
   Im Dokument: Ausschneiden/Kopieren/Einfügen, Formatieren, Einfügen von Formel, Verweis usw., Lexikon-Suche.
   In Textfeldern: Ausschneiden/Kopieren/Einfügen/Alles auswählen. Sonst: kein Browser-Menü (Neu laden, Drucken … passen nicht in eine App).
   Rechtschreibvorschläge kommen in der Desktop-App von TexRay selbst; Umschalt + Rechtsklick zeigt das Windows-Menü. */

const TEXTFELD = /^(text|search|email|url|tel|number|password|)$/;

export function initKontextmenue({ tr, toast, editorEintraege }) {
  let offen = null, aufruf = 0;
  function zu() {
    if (!offen) return;
    offen.remove(); offen = null;
    document.removeEventListener("mousedown", aussen, true);
    document.removeEventListener("keydown", taste, true);
    removeEventListener("blur", zu);
    removeEventListener("resize", zu);
  }
  const aussen = (e) => { if (offen && !offen.contains(e.target)) zu(); };
  const taste = (e) => {
    if (!offen) return;
    const knoepfe = [...offen.querySelectorAll("button:not(:disabled)")];
    const i = knoepfe.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); zu(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = knoepfe.length, j = e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n;
      knoepfe[j]?.focus();
    }
  };

  /** eintraege: [{ text, kurz?, tun, aus? }] oder "-" (Trennlinie); Trennlinien am Rand und doppelte fallen weg */
  function zeige(x, y, eintraege) {
    zu();
    const liste = eintraege.filter(Boolean).filter((e, i, l) => e !== "-" || (i > 0 && l[i - 1] !== "-" && i < l.length - 1));
    if (!liste.length) return;
    const m = document.createElement("div");
    m.className = "menu kx-menu";
    m.setAttribute("role", "menu");
    for (const e of liste) {
      if (e === "-") { m.appendChild(Object.assign(document.createElement("div"), { className: "kx-trenn" })); continue; }
      const b = document.createElement("button");
      b.className = "mi-row" + (e.art ? " kx-" + e.art : ""); b.type = "button"; b.setAttribute("role", "menuitem");
      b.setAttribute("data-notr", "");
      const t = document.createElement("span"); t.className = "kx-text"; t.textContent = e.text; b.appendChild(t);
      if (e.kurz) { const k = document.createElement("span"); k.className = "kx-kurz"; k.textContent = e.kurz; b.appendChild(k); }
      if (e.aus) b.disabled = true;
      b.addEventListener("mousedown", (ev) => ev.preventDefault()); // Fokus und Auswahl im Dokument bleiben
      b.addEventListener("click", () => { zu(); e.tun(); });
      m.appendChild(b);
    }
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    const rechts = innerWidth - (document.querySelector(".rail")?.offsetWidth || 0); // nicht über die Symbolleiste rechts
    m.style.left = Math.max(6, Math.min(x, rechts - r.width - 6)) + "px";
    m.style.top = Math.max(6, y + r.height > innerHeight - 6 ? (y - r.height >= 6 && y > innerHeight / 2 ? y - r.height : innerHeight - r.height - 6) : y) + "px";
    offen = m;
    setTimeout(() => {
      document.addEventListener("mousedown", aussen, true);
      document.addEventListener("keydown", taste, true);
      addEventListener("blur", zu);
      addEventListener("resize", zu);
    }, 0);
  }

  async function lesen() {
    try { return await navigator.clipboard.readText(); }
    catch { toast(tr("Einfügen hier bitte mit Strg+V")); return null; }
  }
  async function schreiben(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch { toast(tr("Kopieren hat nicht geklappt – bitte Strg+C verwenden")); return false; }
  }

  function feldEintraege(f) {
    const hatAuswahl = f.selectionStart !== f.selectionEnd, nurLesen = f.readOnly || f.disabled;
    const auswahl = () => f.value.slice(f.selectionStart, f.selectionEnd);
    const ersetze = (t) => { f.setRangeText(t, f.selectionStart, f.selectionEnd, "end"); f.dispatchEvent(new Event("input", { bubbles: true })); };
    return [
      { text: tr("Ausschneiden"), kurz: "Strg+X", aus: !hatAuswahl || nurLesen, tun: async () => { if (await schreiben(auswahl())) ersetze(""); } },
      { text: tr("Kopieren"), kurz: "Strg+C", aus: !hatAuswahl, tun: () => schreiben(auswahl()) },
      { text: tr("Einfügen"), kurz: "Strg+V", aus: nurLesen, tun: async () => { const t = await lesen(); if (t != null) { f.focus(); ersetze(t); } } },
      "-",
      { text: tr("Alles auswählen"), kurz: "Strg+A", tun: () => { f.focus(); f.select(); } },
    ];
  }

  document.addEventListener("contextmenu", (e) => {
    if (e.shiftKey || e.defaultPrevented) return; // Umschalt: Windows-Menü; eigene Menüs (Projektliste …) haben Vorrang
    const t = e.target instanceof Element ? e.target : e.target.parentElement;
    if (!t) return;
    if (t.closest(".cm-editor")) {
      e.preventDefault();
      const x = e.clientX, y = e.clientY, nr = ++aufruf;
      Promise.resolve(editorEintraege(e, { lesen, schreiben })).then((l) => { if (nr === aufruf) zeige(x, y, l); }).catch(() => {});
      return;
    }
    const f = t.closest("input, textarea");
    if (f && (f.tagName === "TEXTAREA" || TEXTFELD.test(f.type || ""))) {
      e.preventDefault();
      zeige(e.clientX, e.clientY, feldEintraege(f));
      return;
    }
    if (t.closest("[contenteditable='true'], .pdf-text, .textLayer")) return; // markierbarer Text: Windows-Menü (Kopieren) lassen
    if (getSelection && String(getSelection()).trim()) {
      const s = String(getSelection());
      e.preventDefault();
      zeige(e.clientX, e.clientY, [{ text: tr("Kopieren"), kurz: "Strg+C", tun: () => schreiben(s) }]);
      return;
    }
    e.preventDefault();
  });

  return { zeige, zu };
}
