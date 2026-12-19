/* Admin-Modus in der App (nur für Installationen, die auf der Admin-Seite einem Admin zugeordnet sind):
   erzeugtes LaTeX, Kompilierzeiten, Wünsche lesen und beantworten, Stand der App-Steuerung. */

const API = "https://texray.org/api/app-admin";
const STATUS = [["offen", "Offen"], ["rueckfrage", "Rückfrage"], ["in_arbeit", "In Arbeit"], ["erledigt", "Erledigt"], ["abgelehnt", "Abgelehnt"]];

export function initAdminApp(ctx) {
  const { tr, el, store, toast } = ctx;
  let tab = "latex";
  let neuZeigen = null; // zeichnet den offenen Bereich neu (Dokument geöffnet/geschlossen, neues PDF)
  const bildUrls = new Map(); // Wunsch-Bild → Object-URL (einmal laden)
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // Markdown light wie auf der Admin-Seite: `code`, **fett**, Links (öffnen im Browser)
  function textMitFormat(t) {
    const d = el("div", "adm-text");
    d.innerHTML = esc(t).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" data-link>$1</a>');
    d.querySelectorAll("a[data-link]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); ctx.openUrl(a.getAttribute("href")); }));
    return d;
  }
  // Bild gross ansehen (window.open geht in der App nicht)
  function grossesBild(src) {
    const w = el("div", "modal adm-lightbox");
    const i = el("img"); i.src = src;
    w.appendChild(i);
    w.addEventListener("click", () => w.remove());
    const esc2 = (e) => { if (e.key === "Escape") { w.remove(); removeEventListener("keydown", esc2, true); } };
    addEventListener("keydown", esc2, true);
    document.body.appendChild(w);
  }
  // Screenshots mit Strg+V an ein Textfeld hängen (höchstens 4, je 6 MB)
  function bilderEinfuegen(ta, bilder, vorschau) {
    ta.addEventListener("paste", (e) => {
      for (const it of e.clipboardData.items) {
        if (!it.type.startsWith("image/") || bilder.length >= 4) continue;
        const f = it.getAsFile();
        if (!f || f.size > 6 * 1024 * 1024) { toast(tr("Das Bild ist zu gross (höchstens 6 MB)"), "err"); continue; }
        const rd = new FileReader();
        rd.onload = () => {
          bilder.push(rd.result);
          const i = el("img", "adm-thumb"); i.src = rd.result; i.title = tr("Klick entfernt das Bild");
          i.onclick = () => { bilder.splice(bilder.indexOf(rd.result), 1); i.remove(); };
          vorschau.appendChild(i);
        };
        rd.readAsDataURL(f);
        e.preventDefault();
      }
    });
  }

  async function api(method, path, body, raw) {
    const id = store.get("installId", null);
    let r;
    try {
      r = await fetch(API + path, { method, headers: { "X-TexRay-Install": id || "", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch { throw new Error(tr("Keine Verbindung zum TexRay-Server")); }
    if (raw && r.ok) return r.blob();
    let d = {};
    try { d = await r.json(); } catch {}
    if (!r.ok) throw new Error(d.error || tr("Fehler {0}", r.status));
    return d;
  }
  const zeit = (t) => new Date(t * 1000).toLocaleString(ctx.getLang() === "de" ? "de-CH" : undefined, { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  const statusName = (s) => tr((STATUS.find((x) => x[0] === s) || [s, s])[1]);

  function pane(body) {
    const tabs = el("div", "rd-tabs");
    const inhalt = el("div", "adm-body");
    for (const [k, l] of [["latex", "LaTeX"], ["zeiten", "Kompilieren"], ["wuensche", "Wünsche"], ["info", "Stand"]]) {
      const b = el("button", "rd-tab" + (k === tab ? " on" : ""), tr(l));
      b.onclick = () => { tab = k; tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); zeige(); };
      tabs.appendChild(b);
    }
    body.append(tabs, inhalt);
    const zeige = () => { inhalt.replaceChildren(); ({ latex, zeiten, wuensche, info })[tab](inhalt); };
    neuZeigen = (welche) => { if (!inhalt.isConnected) { neuZeigen = null; return; } if (!welche || welche.includes(tab)) zeige(); };
    zeige();
  }

  /* ---------- LaTeX ---------- */
  async function latex(box) {
    const leiste = el("div", "adm-row");
    const neu = el("button", "rd-btn", tr("Neu laden"));
    const kopie = el("button", "rd-btn", tr("Kopieren"));
    const info = el("span", "rd-note");
    leiste.append(neu, kopie, info);
    const pre = el("pre", "adm-tex");
    box.append(leiste, pre);
    let tex = "";
    const laden = async () => {
      if (!ctx.docOffen()) { // Hauptmenü ohne offenes Dokument: nichts anzeigen
        tex = "";
        pre.replaceChildren(el("div", "rd-empty", tr("Kein Dokument geöffnet.")));
        info.textContent = ""; kopie.disabled = true;
        return;
      }
      kopie.disabled = false;
      try { tex = await ctx.getTex(); } catch (e) { tex = String(e); }
      pre.replaceChildren();
      tex.split("\n").forEach((z, i) => { const l = el("div", "adm-ln"); l.append(el("span", "adm-nr", String(i + 1)), document.createTextNode(z || " ")); pre.appendChild(l); });
      info.textContent = tr("{0} Zeilen", tex.split("\n").length);
    };
    neu.onclick = laden;
    kopie.onclick = () => navigator.clipboard.writeText(tex).then(() => toast(tr("Kopiert"), "ok")).catch(() => {});
    laden();
  }

  /* ---------- Kompilierzeiten ---------- */
  function zeiten(box) {
    const neu = el("button", "rd-btn", tr("Neu laden"));
    neu.onclick = () => { box.replaceChildren(); zeiten(box); };
    box.appendChild(el("div", "adm-row")).appendChild(neu);
    const liste = ctx.compileTimes();
    if (!liste.length) { box.appendChild(el("div", "rd-empty", tr("In dieser Sitzung wurde noch nichts kompiliert."))); return; }
    const schnitt = (f) => { const x = liste.filter(f); return x.length ? Math.round(x.reduce((s, r) => s + r.ms, 0) / x.length) : null; };
    const pdf = schnitt((r) => !r.preview), vor = schnitt((r) => r.preview);
    box.appendChild(el("div", "rd-note", [pdf != null ? tr("PDF im Schnitt: {0} ms", pdf) : "", vor != null ? tr("Vorschau im Schnitt: {0} ms", vor) : ""].filter(Boolean).join(" · ")));
    const t = el("table", "adm-table");
    t.innerHTML = `<thead><tr><th>${tr("Zeit")}</th><th>${tr("Art")}</th><th>${tr("Dauer")}</th><th>${tr("Seiten")}</th><th></th></tr></thead>`;
    const tb = el("tbody");
    for (const r of [...liste].reverse()) {
      const z = el("tr");
      z.append(el("td", "", new Date(r.at).toLocaleTimeString()), el("td", "", r.preview ? tr("Vorschau") : "PDF"), el("td", "", r.ms + " ms"), el("td", "", r.pages ? String(r.pages) : "–"),
        el("td", r.ok ? "adm-ok" : "adm-err", r.ok ? "✓" : tr("mit Fehlern")));
      tb.appendChild(z);
    }
    t.appendChild(tb);
    box.appendChild(t);
    const lc = ctx.lastCompile();
    if (lc && lc.log) {
      const b = el("button", "rd-btn", tr("Protokoll des letzten PDF-Laufs"));
      const pre = el("pre", "adm-tex"); pre.hidden = true; pre.textContent = lc.log;
      b.onclick = () => { pre.hidden = !pre.hidden; };
      box.append(b, pre);
    }
  }

  /* ---------- Wünsche ---------- */
  async function wuensche(box, offen) {
    box.replaceChildren(el("div", "rd-note", tr("Wird geladen …")));
    let d;
    try { d = await api("GET", "/wuensche"); } catch (e) { box.replaceChildren(el("div", "rd-note", e.message)); return; }
    if (offen) { const w = d.wuensche.find((x) => x.id === offen); if (w) return wunsch(box, w, d.ich); }
    box.replaceChildren();
    const neu = el("button", "rd-btn rd-primary", tr("Neuer Wunsch"));
    neu.onclick = () => eingabe(box, null);
    box.appendChild(neu);
    let filter = "aktiv";
    const chips = el("div", "rd-tabs");
    const liste = el("div", "adm-list");
    for (const [k, l] of [["aktiv", "Aktiv"], ["erledigt", "Erledigt"], ["alle", "Alle"]]) {
      const c = el("button", "rd-tab" + (k === filter ? " on" : ""), tr(l));
      c.onclick = () => { filter = k; chips.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === c)); zeichne(); };
      chips.appendChild(c);
    }
    box.append(chips, liste);
    const zeichne = () => {
      liste.replaceChildren();
      const sicht = d.wuensche.filter((w) => filter === "alle" || (filter === "erledigt" ? ["erledigt", "abgelehnt"].includes(w.status) : !["erledigt", "abgelehnt"].includes(w.status)));
      if (!sicht.length) liste.appendChild(el("div", "rd-empty", tr("Keine Wünsche.")));
      for (const w of sicht) {
        const r = el("button", "adm-wish" + (w.neu ? " neu" : ""));
        r.append(el("span", "adm-st st-" + w.status, statusName(w.status)), el("span", "adm-wt", w.titel), el("span", "rd-note", `${w.von} · ${zeit(w.zuletzt)}`));
        r.onclick = () => wunsch(box, w, d.ich);
        liste.appendChild(r);
      }
    };
    zeichne();
  }

  async function bild(name) {
    if (!bildUrls.has(name)) bildUrls.set(name, URL.createObjectURL(await api("GET", "/wuensche/bild/" + encodeURIComponent(name), null, true)));
    return bildUrls.get(name);
  }

  function wunsch(box, w, ich) {
    box.replaceChildren();
    const zurueck = el("button", "rd-btn", "‹ " + tr("Alle Wünsche"));
    zurueck.onclick = () => wuensche(box);
    box.append(zurueck, el("h4", "adm-title", w.titel));
    box.appendChild(el("div", "rd-note", `#${w.id} · ${w.von} · ${zeit(w.erstellt)}${w.version ? " · " + tr("Version {0}", w.version) : ""}`));
    for (const e of w.verlauf || []) {
      const k = el("div", "adm-msg" + (e.system ? " sys" : "") + (e.von === ich ? " ich" : ""));
      k.appendChild(el("div", "rd-note", `${e.von} · ${zeit(e.t)}`));
      if (e.text) k.appendChild(textMitFormat(e.text));
      for (const b of e.bilder || []) {
        const img = el("img", "adm-img");
        bild(b).then((u) => { img.src = u; }).catch(() => { img.alt = b; });
        img.onclick = () => img.src && grossesBild(img.src);
        k.appendChild(img);
      }
      box.appendChild(k);
    }
    if (w.neu) api("POST", `/wuensche/${w.id}/gelesen`).catch(() => {});
    // Status, Version, Antwort
    const zeile = el("div", "adm-row");
    const st = el("select", "adm-sel");
    for (const [k] of STATUS) { const o = el("option", "", statusName(k)); o.value = k; o.selected = k === w.status; st.appendChild(o); }
    const ver = el("input", "adm-in"); ver.placeholder = tr("Version"); ver.value = w.version || ""; ver.style.width = "90px";
    zeile.append(st, ver);
    const ta = el("textarea", "rd-input rd-ta"); ta.placeholder = tr("Antwort schreiben … (Bilder mit Strg+V einfügen)");
    const bilder = [], vorschau = el("div", "adm-row");
    bilderEinfuegen(ta, bilder, vorschau);
    const senden = el("button", "rd-btn rd-primary", tr("Senden"));
    // Erledigt ohne Version: die Version dieser App vorschlagen
    st.addEventListener("change", async () => { if (st.value === "erledigt" && !ver.value.trim()) { try { ver.value = String((await ctx.version()) || "").replace(/^(\d+\.\d+\.\d+)-pre\.(\d+)$/, "pre-$1-v$2"); } catch {} } });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); senden.click(); } });
    senden.onclick = async () => {
      if (!ta.value.trim() && !bilder.length && st.value === w.status && ver.value.trim() === (w.version || "")) { toast(tr("Nichts geändert – schreib eine Antwort oder ändere den Status")); ta.focus(); return; }
      senden.disabled = true;
      try {
        await api("POST", `/wuensche/${w.id}`, { status: st.value, version: ver.value.trim(), text: ta.value.trim(), bilder });
        toast(tr("Gespeichert"), "ok");
        wuensche(box, w.id);
      } catch (e) { toast(e.message, "err"); senden.disabled = false; }
    };
    box.append(zeile, ta, vorschau, senden);
  }

  function eingabe(box) {
    box.replaceChildren();
    const zurueck = el("button", "rd-btn", "‹ " + tr("Alle Wünsche"));
    zurueck.onclick = () => wuensche(box);
    const titel = el("input", "adm-in"); titel.placeholder = tr("Titel"); titel.maxLength = 120;
    const ta = el("textarea", "rd-input rd-ta"); ta.placeholder = tr("Beschreibung (Bilder mit Strg+V einfügen)");
    const bilder = [];
    const vorschau = el("div", "adm-row");
    bilderEinfuegen(ta, bilder, vorschau);
    const senden = el("button", "rd-btn rd-primary", tr("Wunsch eintragen"));
    senden.onclick = async () => {
      if (!titel.value.trim()) { titel.focus(); return; }
      senden.disabled = true;
      try {
        const d = await api("POST", "/wuensche", { titel: titel.value.trim(), text: ta.value.trim(), bilder });
        toast(tr("Gespeichert"), "ok");
        wuensche(box, d.id);
      } catch (e) { toast(e.message, "err"); senden.disabled = false; }
    };
    box.append(zurueck, titel, ta, vorschau, senden);
    titel.focus();
  }

  /* ---------- Info ---------- */
  function info(box) {
    const i = ctx.info() || {};
    const s = (i.steuerung && i.steuerung.schalter) || {};
    const zeilen = [
      [tr("Installation"), "#" + (ctx.installNr() || "?")],
      [tr("Admin"), i.admin || "–"],
      [tr("Tester"), i.tester ? tr("ja") : tr("nein")],
      [tr("Ausgeschaltet"), Object.keys(s).filter((k) => !s[k]).join(", ") || "–"],
      [tr("Ankündigungen"), String(((i.steuerung && i.steuerung.ankuendigungen) || []).length)],
      [tr("Mindestversion"), (i.steuerung && i.steuerung.mindestversion && i.steuerung.mindestversion.version) || "–"],
    ];
    const t = el("table", "adm-table");
    for (const [k, v] of zeilen) { const r = el("tr"); r.append(el("th", "", k), el("td", "", v)); t.appendChild(r); }
    box.appendChild(t);
    const b = el("button", "rd-btn", tr("Admin-Seite öffnen"));
    b.onclick = () => ctx.openAdminPage();
    box.appendChild(b);
    box.appendChild(el("div", "rd-note", tr("Ankündigungen, Mindestversion, Schalter und Tester stellst du auf der Admin-Seite ein.")));
  }

  /* Dokument geöffnet oder geschlossen, PDF fertig: offenen Bereich auffrischen */
  function dokument() { if (neuZeigen) neuZeigen(["latex"]); }
  function kompiliert() { if (neuZeigen) neuZeigen(["zeiten"]); }
  return { pane, dokument, kompiliert };
}
