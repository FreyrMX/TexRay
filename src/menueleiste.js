/* TexRay – Menüleiste aus der Liste in menue.js (ab 0.16)
   Die bestehenden Knöpfe und Felder liegen in #menue-teile (template.html) und werden nur
   umgehängt, nie neu erzeugt – so bleiben alle Klick-Behandlungen aus main.js erhalten.
   Neue Funktionen (el.befehl) bekommen hier einen eigenen Knopf. */
import { MENUE, anordnung, setzeSicht, verschiebe, zuruecksetzen, findeEl, leer, setzeAbstand, setzeZeilen, zeilen } from "./menue.js";

const ICO_BLOECKE = new Set(["b-absatz", "b-schrift", "b-farbe"]);
const html = (tag, cls, inner) => { const e = document.createElement(tag); if (cls) e.className = cls; if (inner != null) e.innerHTML = inner; return e; };

export function initMenueleiste({ store, tr, istDesk, befehl, translate }) {
  const leiste = document.getElementById("menue-leiste");
  const teile = document.getElementById("menue-teile");
  const tabsNav = document.getElementById("menue-tabs");
  let a = store.get("menue", null) || leer();
  let anpassen = false;
  const knoten = new Map(), zellen = new Map(), bloecke = new Map(), panels = new Map();
  const eigene = []; // [Knoten, Element] der selbst erzeugten Knöpfe – Texte setzt beschriften()

  /* ---------- Knoten der Elemente ---------- */
  function knotenFuer(el) {
    if (knoten.has(el.id)) return knoten.get(el.id);
    let n = null;
    if (el.knopfId) n = document.getElementById(el.knopfId);
    else if (el.feldId) { const f = document.getElementById(el.feldId); n = f && (f.closest("label") || f); }
    else if (el.act) n = teile.querySelector(`[data-act="${el.act}"]`);
    else if (el.menu) n = teile.querySelector(`[data-menu="${el.menu}"]`);
    else if (el.befehl) {
      const ico = ICO_BLOECKE.has(findeEl(MENUE, el.id).block.id) && el.symbol;
      n = html("button", ico ? "ico" : "lbl" + (el.art === "auswahl" ? " dd" : ""));
      n.setAttribute("data-notr", "");
      n.innerHTML = ico ? el.symbol : (el.symbol ? `<span class="mb-sym">${el.symbol}</span> ` : "") + '<span class="mb-txt"></span>' + (el.art === "auswahl" ? ' <span class="caret">▾</span>' : "");
      n.dataset.befehl = el.befehl;
      eigene.push([n, el]);
      n.addEventListener("mousedown", (e) => e.preventDefault());
      n.addEventListener("click", (e) => { if (!anpassen) befehl(el.befehl, n, e); });
    }
    if (n) { n.dataset.el = el.id; knoten.set(el.id, n); }
    return n;
  }
  function zelleFuer(el) {
    if (zellen.has(el.id)) return zellen.get(el.id);
    const n = knotenFuer(el);
    if (!n) return null;
    const z = html("span", "mb-zelle" + (el.art === "feld" ? " mb-feld" : ""));
    z.dataset.el = el.id;
    const x = html("button", "mb-x", "×");
    x.setAttribute("data-notr", "");
    x.addEventListener("click", (e) => { e.stopPropagation(); setze(el.id, false); });
    z.append(n, x);
    zellen.set(el.id, z);
    return z;
  }

  /* ---------- Blöcke ---------- */
  function blockFuer(block, tabId) {
    if (bloecke.has(block.id)) return bloecke.get(block.id);
    const b = html("div", "mb");
    b.dataset.block = block.id; b.dataset.tab = tabId;
    const zu = html("button", "mb-zu", '<span class="mb-bname"></span> <span class="caret">▾</span>');
    zu.setAttribute("data-notr", "");
    zu.addEventListener("mousedown", (e) => e.preventDefault());
    zu.addEventListener("click", () => {
      const auf = !b.classList.contains("auf");
      leiste.querySelectorAll(".mb.auf").forEach((x) => x.classList.remove("auf"));
      if (!auf) return;
      const r = zu.getBoundingClientRect(), inh = b.querySelector(".mb-inhalt");
      b.classList.add("auf");
      inh.style.top = r.bottom + 4 + "px";
      inh.style.left = Math.max(8, Math.min(r.left, innerWidth - inh.offsetWidth - 8)) + "px";
    });
    const inhalt = html("div", "mb-inhalt");
    // «Alle Funktionen»: im leeren Block und im aufgeklappten schmalen Block (dort fehlt der ↘-Pfeil unten)
    const alle = html("button", "mb-alle", '<svg viewBox="0 0 10 10" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M2 2l6 6M8 4v4H4"/></svg> <span></span>');
    alle.setAttribute("data-notr", "");
    alle.addEventListener("mousedown", (e) => e.preventDefault());
    alle.addEventListener("click", () => { b.classList.remove("auf"); fenster(block.id); });
    b._alle = alle;
    const fuss = html("div", "mb-fuss", '<span class="mb-name mb-bname"></span>');
    fuss.setAttribute("data-notr", "");
    const pfeil = html("button", "mb-pfeil", '<svg viewBox="0 0 10 10" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M2 2l6 6M8 4v4H4"/></svg>');
    pfeil.addEventListener("mousedown", (e) => e.preventDefault());
    pfeil.addEventListener("click", () => fenster(block.id));
    fuss.appendChild(pfeil);
    b.append(zu, inhalt, fuss);
    // Blöcke frei verschieben: am Namen unten jederzeit, im Anpassen-Modus am ganzen Block
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(".mb-pfeil, .mb-x")) return;
      if (!anpassen && !e.target.closest(".mb-fuss")) return;
      ziehen(e, b, block, tabId);
    });
    bloecke.set(block.id, b);
    return b;
  }

  /* ---------- Zeichnen ---------- */
  const rechts = html("div", "mb-rechts");
  const knopfAnpassen = html("button", "mb-anpassen", '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.5l3 3L7 16H4v-3z"/></svg> <span>Menü anpassen</span>');
  const knopfZurueck = html("button", "mb-anpassen mb-zurueck", "<span>Zurücksetzen</span>");
  knopfAnpassen.addEventListener("click", () => { anpassen = !anpassen; zeichnen(); });
  knopfZurueck.addEventListener("click", () => { a = zuruecksetzen(a, MENUE, aktuellerTab()); speichern(); zeichnen(); });
  rechts.append(knopfZurueck, knopfAnpassen);
  const ablage = html("div", "mb-ablage");
  ablage.hidden = true;
  leiste.after(ablage);

  /* ---------- Ziehen: neue Stelle und freie Lücke ---------- */
  const px = (v) => parseFloat(v) || 0;
  function zielFuer(p, b, links) {
    const rb = b.getBoundingClientRect(), cb = getComputedStyle(b);
    const breite = rb.width + px(cb.marginLeft) + px(cb.marginRight);
    const alle = [...p.querySelectorAll(":scope > .mb")];
    const ib = alle.indexOf(b);
    const andere = alle.filter((x) => x !== b).map((x) => {
      const r = x.getBoundingClientRect(), c = getComputedStyle(x), weg = alle.indexOf(x) > ib ? breite : 0;
      return { x, l: r.left - weg, r: r.right - weg + px(c.marginRight) };
    });
    const mitte = links + rb.width / 2;
    let index = 0;
    while (index < andere.length && (andere[index].l + andere[index].r) / 2 < mitte) index++;
    const rp = p.getBoundingClientRect();
    const vorher = index > 0 ? andere[index - 1].r : rp.left + px(getComputedStyle(p).paddingLeft);
    const rand = anpassen ? px(getComputedStyle(b).marginRight) : 0;
    return { index, luecke: links - vorher - rand, x: Math.max(vorher, links) };
  }
  let nachZiehen = false;
  function ziehen(e, b, block, tabId) {
    const p = panels.get(tabId), sx = e.clientX, sy = e.clientY, r0 = b.getBoundingClientRect();
    let aktiv = false, marke = null, ziel = null;
    const bewegt = (ev) => {
      const dx = ev.clientX - sx;
      if (!aktiv) {
        if (Math.abs(dx) < 5 && Math.abs(ev.clientY - sy) < 5) return;
        aktiv = true;
        b.classList.add("zieht"); leiste.classList.add("zieht-block");
        marke = html("div", "mb-marke"); document.body.appendChild(marke);
        leiste.querySelectorAll(".mb.auf").forEach((x) => x.classList.remove("auf"));
      }
      b.style.transform = `translateX(${dx}px)`;
      ziel = zielFuer(p, b, r0.left + dx);
      const rp = p.getBoundingClientRect();
      Object.assign(marke.style, { left: ziel.x - 1 + "px", top: rp.top + 2 + "px", height: rp.height - 4 + "px" });
    };
    const los = () => {
      removeEventListener("pointermove", bewegt); removeEventListener("pointerup", los); removeEventListener("pointercancel", los);
      if (!aktiv) return;
      marke.remove(); b.classList.remove("zieht"); leiste.classList.remove("zieht-block"); b.style.transform = "";
      nachZiehen = true; setTimeout(() => (nachZiehen = false), 0);
      if (!ziel) return;
      a = verschiebe(a, MENUE, tabId, block.id, ziel.index);
      a = setzeAbstand(a, block.id, ziel.luecke);
      speichern(); zeichnen();
    };
    addEventListener("pointermove", bewegt); addEventListener("pointerup", los); addEventListener("pointercancel", los);
  }
  leiste.addEventListener("click", (e) => { if (nachZiehen) { e.stopPropagation(); e.preventDefault(); } }, true);

  /* ---------- Leistenhöhe: unteren Rand ziehen (1–4 Zeilen), Doppelklick = Standard ---------- */
  const griff = html("div", "mb-griff");
  griff.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const sy = e.clientY, z0 = zeilen(a);
    let z = z0;
    leiste.classList.add("hoehe-zieht");
    const bewegt = (ev) => {
      const n = Math.min(4, Math.max(1, z0 + Math.round((ev.clientY - sy) / 32)));
      if (n !== z) { z = n; setzeHoehe(z); }
    };
    const los = () => {
      removeEventListener("pointermove", bewegt); removeEventListener("pointerup", los);
      leiste.classList.remove("hoehe-zieht");
      if (z !== z0) { a = setzeZeilen(a, z); speichern(); zeichnen(); }
    };
    addEventListener("pointermove", bewegt); addEventListener("pointerup", los);
  });
  griff.addEventListener("dblclick", () => { a = setzeZeilen(a, 2); speichern(); zeichnen(); });
  function setzeHoehe(z) {
    leiste.style.setProperty("--mb-zeilen", z);
    leiste.classList.toggle("z1", z === 1);
    passen();
  }

  function aktuellerTab() {
    const p = [...panels.values()].find((x) => !x.hidden);
    return p ? p.dataset.panel : "start";
  }

  function zeichnen() {
    const ord = anordnung(MENUE, a, istDesk);
    for (const { tab, bloecke: bl } of ord) {
      if (!panels.has(tab.id)) {
        const t = html("button", "rtab", tab.name); t.dataset.tab = tab.id;
        tabsNav.appendChild(t);
        const p = html("div", "rpanel tools"); p.dataset.panel = tab.id; p.hidden = true;
        panels.set(tab.id, p);
        leiste.appendChild(p);
      }
      const p = panels.get(tab.id);
      for (const { block, sichtbar, versteckt, abstand } of bl) {
        const b = blockFuer(block, tab.id);
        b.style.marginLeft = abstand ? abstand + "px" : "";
        const inhalt = b.querySelector(".mb-inhalt");
        const zs = sichtbar.map(zelleFuer).filter(Boolean);
        inhalt.replaceChildren(...zs, b._alle);
        for (const el of versteckt) { const z = zelleFuer(el); if (z) teile.appendChild(z); }
        b.classList.toggle("mb-leer", !zs.length);
        p.appendChild(b);
      }
    }
    leiste.append(rechts, griff);
    setzeHoehe(zeilen(a));
    leiste.classList.toggle("anpassen", anpassen);
    knopfAnpassen.classList.toggle("an", anpassen);
    knopfAnpassen.querySelector("span").textContent = tr(anpassen ? "Fertig" : "Menü anpassen");
    knopfZurueck.hidden = !anpassen;
    zeichneAblage(ord);
    beschriften();
    if (translate) translate(leiste);
    passen();
  }

  /* Texte der selbst erzeugten Teile in der aktuellen Sprache */
  function beschriften() {
    for (const [n, el] of eigene) {
      const t = n.querySelector(".mb-txt");
      if (t) t.textContent = tr(el.text);
      n.title = el.tip ? tr(el.text) + " – " + tr(el.tip) : tr(el.text);
    }
    for (const [id, b] of bloecke) {
      const block = MENUE.flatMap((t) => t.bloecke).find((x) => x.id === id);
      b.querySelectorAll(".mb-bname").forEach((s) => (s.textContent = tr(block.name)));
      b.querySelector(".mb-pfeil").title = tr("Alle Funktionen: {0}", tr(block.name));
      b._alle.querySelector("span").textContent = tr("Alle Funktionen …");
    }
    for (const z of zellen.values()) z.querySelector(".mb-x").title = tr("Ausblenden");
    knopfAnpassen.title = tr("Blöcke umordnen und Knöpfe aus- oder einblenden");
    griff.title = tr("Ziehen ändert die Höhe der Leiste (Doppelklick: Standard)");
    for (const b of bloecke.values()) b.querySelector(".mb-fuss").title = tr("Ziehen verschiebt den Block");
  }

  function zeichneAblage(ord = anordnung(MENUE, a, istDesk)) {
    ablage.hidden = !anpassen;
    if (!anpassen) return;
    const t = ord.find((x) => x.tab.id === aktuellerTab());
    const weg = t ? t.bloecke.flatMap((b) => b.versteckt) : [];
    ablage.replaceChildren(html("b", "", tr("Ausgeblendet:")));
    for (const el of weg) {
      if (!knotenFuer(el)) continue;
      const k = html("button", "mb-zurueckholen", "+ " + tr(el.text));
      k.addEventListener("click", () => setze(el.id, true));
      ablage.appendChild(k);
    }
    if (!weg.length) ablage.appendChild(html("span", "mb-hinweis", tr("nichts – mit × blendest du Knöpfe aus")));
    else ablage.appendChild(html("span", "mb-hinweis", tr("Klicken holt es zurück. Blöcke kannst du frei an eine andere Stelle ziehen.")));
  }

  function setze(elId, sichtbar) { a = setzeSicht(a, elId, sichtbar); speichern(); zeichnen(); }
  function speichern() { store.set("menue", a); }

  /* ---------- Schmales Fenster: Blöcke von rechts zuklappen ---------- */
  function passen() {
    const p = panels.get(aktuellerTab());
    if (!p) return;
    p.querySelectorAll(".mb.zu").forEach((b) => b.classList.remove("zu", "auf"));
    p.classList.remove("eng");
    if (anpassen) return;
    if (p.scrollWidth > p.clientWidth + 1) p.classList.add("eng"); // zu schmal: zuerst die freien Lücken weglassen
    const offen = [...p.querySelectorAll(":scope > .mb")];
    let i = offen.length - 1;
    while (i >= 0 && p.scrollWidth > p.clientWidth + 1) offen[i--].classList.add("zu");
  }
  new ResizeObserver(() => passen()).observe(leiste);
  tabsNav.addEventListener("click", (e) => { if (e.target.closest(".rtab[data-tab]")) setTimeout(() => { passen(); zeichneAblage(); }, 0); });
  document.addEventListener("mousedown", (e) => { if (!e.target.closest(".mb.auf") && !e.target.closest(".menu")) leiste.querySelectorAll(".mb.auf").forEach((x) => x.classList.remove("auf")); });

  /* ---------- ↘-Fenster: alle Funktionen eines Blocks ---------- */
  let offenesFenster = null;
  function fenster(blockId, markiere) {
    schliesseFenster();
    const f = MENUE.flatMap((t) => t.bloecke.map((b) => ({ t, b }))).find((x) => x.b.id === blockId);
    if (!f) return;
    const ord = anordnung(MENUE, a, istDesk).find((x) => x.tab.id === f.t.id).bloecke.find((x) => x.block.id === blockId);
    const wrap = html("div", "modal mb-modal");
    const box = html("div", "ask-dialog mb-fenster");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.appendChild(html("div", "ask-title", "")).textContent = tr(f.b.name);
    box.appendChild(html("div", "ask-text", "")).textContent = tr("Alle Funktionen dieses Blocks. Das Auge legt fest, ob sie oben im Menü steht.");
    const liste = html("div", "mb-liste");
    const geliehen = [];
    for (const el of [...ord.sichtbar, ...ord.versteckt].sort((x, y) => f.b.el.indexOf(x) - f.b.el.indexOf(y))) {
      const n = knotenFuer(el);
      if (!n) continue;
      const sicht = ord.sichtbar.includes(el);
      const z = html("div", "mb-zeile" + (el.id === markiere ? " markiert" : ""));
      const name = html("div", "mb-zname");
      name.appendChild(html("b", "", "")).textContent = tr(el.text);
      if (el.tip) name.appendChild(html("small", "", "")).textContent = tr(el.tip);
      const tun = html("div", "mb-ztun");
      if (sicht) {
        // im Menü sichtbar: hier nur ein Knopf, der das Original bedient
        if (el.art === "feld" || el.art === "haken") {
          const k = html("button", "ghost", tr("Im Menü zeigen"));
          k.addEventListener("click", () => { schliesseFenster(); const inp = n.querySelector("input,select") || n; inp.focus(); });
          tun.appendChild(k);
        } else {
          const k = html("button", "ghost", tr("Ausführen"));
          k.addEventListener("click", () => { schliesseFenster(); n.click(); });
          tun.appendChild(k);
        }
      } else {
        // ausgeblendet: das Original-Element wird für die Dauer des Fensters hierher geliehen
        geliehen.push(el);
        tun.appendChild(n);
      }
      const auge = html("button", "mb-auge" + (sicht ? " an" : ""), "");
      auge.textContent = sicht ? tr("im Menü") : tr("ausgeblendet");
      auge.title = sicht ? tr("Im Menü ausblenden") : tr("Im Menü anzeigen");
      auge.addEventListener("click", () => { gibZurueck(); setze(el.id, !sicht); fenster(blockId, el.id); });
      z.append(name, tun, auge);
      liste.appendChild(z);
    }
    const knoepfe = html("div", "wn-actions");
    const zu = html("button", "primary", tr("Schliessen"));
    zu.addEventListener("click", schliesseFenster);
    knoepfe.appendChild(zu);
    box.append(liste, knoepfe);
    wrap.appendChild(box);
    wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) schliesseFenster(); });
    document.body.appendChild(wrap);
    function gibZurueck() { for (const el of geliehen) { const z = zellen.get(el.id); if (z) z.prepend(knoten.get(el.id)); } geliehen.length = 0; }
    offenesFenster = { wrap, gibZurueck };
    if (markiere) liste.querySelector(".markiert")?.scrollIntoView({ block: "nearest" });
  }
  function schliesseFenster() {
    if (!offenesFenster) return;
    offenesFenster.gibZurueck();
    offenesFenster.wrap.remove();
    offenesFenster = null;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && offenesFenster && !document.querySelector(".menu:not([hidden])")) schliesseFenster(); });

  /* Für das Lexikon: eine Menüfunktion ausführen, auch wenn sie ausgeblendet ist */
  function ausfuehren(elId) {
    const f = findeEl(MENUE, elId);
    if (!f) return false;
    const n = knotenFuer(f.el);
    if (!n) return false;
    const sichtbar = zellen.get(elId)?.parentElement?.classList.contains("mb-inhalt");
    if (f.el.art === "knopf" || f.el.befehl) { n.click(); return true; }
    if (sichtbar && f.el.art === "auswahl") { document.querySelector(`.rtab[data-tab="${f.tab.id}"]`)?.click(); setTimeout(() => n.click(), 0); return true; }
    fenster(f.block.id, elId);
    return true;
  }

  /* Einmaliger Hinweis nach dem Update: Sprechblase unter «Menü anpassen» */
  function hinweis(text) {
    const r = knopfAnpassen.getBoundingClientRect();
    if (!r.width) return;
    const b = html("div", "mb-tipp");
    b.appendChild(html("span", "", "")).textContent = text;
    const ok = html("button", "primary", "");
    ok.textContent = tr("OK");
    ok.addEventListener("click", () => b.remove());
    b.appendChild(ok);
    document.body.appendChild(b);
    b.style.top = r.bottom + 10 + "px";
    b.style.left = Math.max(8, r.right - b.offsetWidth) + "px";
    setTimeout(() => b.remove(), 20000);
  }

  zeichnen();
  return { neuZeichnen: zeichnen, beschriften, hinweis, oeffneBlockFenster: fenster, ausfuehren, aktuellerTab };
}
