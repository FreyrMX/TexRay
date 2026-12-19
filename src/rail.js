/* Schmale Symbolleiste ganz rechts (im Hauptmenü und im Editor). Ein Klick auf ein Symbol öffnet
   daneben ein Feld; ein zweiter Klick schliesst es wieder. */
import { BUILTIN_PALETTES, resolveColors } from "./themes.js";
import { griff } from "./groesse.js";
import { LEXIKON, LEXIKON_GRUPPEN, ausMenue, suche } from "./lexikon.js";
import { MENUE } from "./menue.js";

export function initRail(ctx) {
  const { invoke, tr, el, store, toast, social, backstage, design, getLang } = ctx;
  const $ = (id) => document.getElementById(id);

  const S = (d) => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const TOOLS = [
    { id: "chat", label: "Chat & Freunde", icon: S('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>') },
    { id: "shared", label: "Geteilt mit mir", icon: S('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/>') },
    { id: "activity", label: "Aktivität", icon: S('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>') },
    { id: "news", label: "Neuigkeiten", icon: S('<path d="M12 3l2.4 5 5.6.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.6-.8z"/>') },
    { sep: true },
    { id: "cheat", label: "Lexikon", icon: S('<path d="M5.5 19.5V5a2 2 0 0 1 2-2H19v15H7.5a2 2 0 0 0 0 4H19"/><path d="M15.5 7h-5l2.6 3.2-2.6 3.3h5"/>') },
    { id: "search", label: "In allen Projekten suchen", icon: S('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>') },
    { id: "notes", label: "Notizen & Aufgaben", icon: S('<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8.5 9l1.5 1.5 3-3M8.5 15h7"/>') },
    { sep: true, grow: true },
    { id: "admin", label: "Admin", hidden: true, icon: S('<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>') },
    { id: "design", label: "Design", icon: S('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4C21 6.7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7" r="1.1"/><circle cx="14.5" cy="7" r="1.1"/>') },
    { id: "feedback", label: "Feedback senden", icon: S('<path d="M4 6h16v10H8l-4 4z"/><path d="M12 8.5v3.5M12 14.2v.1"/>') },
  ];

  /* ---------- Leiste ---------- */
  const rail = el("nav", "rail");
  rail.setAttribute("aria-label", tr("Werkzeuge"));
  const btns = {};
  for (const t of TOOLS) {
    if (t.sep) { rail.appendChild(el("div", "rail-sep" + (t.grow ? " grow" : ""))); continue; }
    const b = el("button", "rail-btn");
    b.dataset.id = t.id;
    b.hidden = !!t.hidden;
    b.innerHTML = t.icon + '<span class="rail-badge" hidden></span>';
    b.title = tr(t.label);
    b.setAttribute("aria-label", tr(t.label));
    b.onclick = () => toggle(t.id);
    btns[t.id] = b;
    rail.appendChild(b);
  }
  document.body.appendChild(rail);
  document.body.classList.add("has-rail");

  /* ---------- Feld ---------- */
  const drawer = el("aside", "rail-drawer");
  drawer.hidden = true;
  document.body.appendChild(drawer);
  let current = null;

  // Breite: im Hauptmenü bis knapp neben die Liste, im Editor 380 px – ausser man hat sie selbst gezogen
  // (im Editor und im Hauptmenü getrennt gemerkt)
  const eigenKey = () => (backstage.isOpen ? "drawerWBs" : "drawerW");
  const eigen = { drawerW: store.get("drawerW", 0), drawerWBs: store.get("drawerWBs", 0) };
  const maxDrawer = () => Math.max(300, innerWidth - rail.offsetWidth - 240);
  function layout() {
    let w = 380;
    if (backstage.isOpen) {
      const content = document.querySelector(".bs-main > .bs-head") || document.querySelector(".bs-main > *");
      if (content) {
        const right = content.getBoundingClientRect().right + 28;
        w = Math.round(Math.max(340, Math.min(900, innerWidth - rail.offsetWidth - right)));
      }
    }
    const e = eigen[eigenKey()];
    if (e) w = Math.round(Math.max(300, Math.min(e, maxDrawer())));
    document.documentElement.style.setProperty("--drawer-w", w + "px");
  }
  addEventListener("resize", () => { if (current) layout(); });
  document.body.appendChild(griff("tr-griff-drawer", {
    store, tr, key: eigenKey, richtung: -1, laden: false,
    groesse: () => drawer.offsetWidth || document.querySelector(".social-panel:not([hidden])")?.offsetWidth || 380,
    setzen: (w) => { eigen[eigenKey()] = w; layout(); },
    min: 300, max: maxDrawer,
  }));

  function setOn(id) {
    current = id;
    document.body.classList.toggle("drawer-open", !!id && id !== "design-dialog");
    for (const [k, b] of Object.entries(btns)) b.classList.toggle("on", k === id);
  }
  function close() {
    if (current === "chat" || current === "shared") social.closePanel();
    drawer.hidden = true;
    setOn(null);
  }
  function toggle(id) {
    if (current === id) return close();
    close();
    layout();
    setOn(id);
    if (id === "chat" || id === "shared") { social.openPanel(id === "chat" ? "friends" : "shares"); return; }
    drawer.hidden = false;
    drawer.replaceChildren();
    const head = el("div", "rd-head");
    head.appendChild(el("div", "rd-title", tr(TOOLS.find((t) => t.id === id).label)));
    const x = el("button", "rd-close", "×"); x.title = tr("Schliessen"); x.onclick = close;
    head.appendChild(x);
    const body = el("div", "rd-body");
    drawer.append(head, body);
    ({ activity, news, cheat: lexikon, search, notes, design: designPane, feedback, admin: (b) => ctx.adminPane(b) })[id](body);
  }
  // Chat-Panel von woanders geschlossen (× oder Esc): Knopf zurücksetzen
  social.onPanel((open) => {
    if (open) { if (current !== "chat" && current !== "shared") { drawer.hidden = true; layout(); setOn(social.tab === "shares" ? "shared" : "chat"); } }
    else if (current === "chat" || current === "shared") setOn(null);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !drawer.hidden && !document.querySelector(".modal:not([hidden])")) { e.stopPropagation(); close(); }
  }, true);

  /* ---------- Abzeichen ---------- */
  function setBadge(id, n, dot) {
    const b = btns[id] && btns[id].querySelector(".rail-badge");
    if (!b) return;
    b.hidden = !n && !dot;
    b.classList.toggle("dot", !!dot && !n);
    b.textContent = n ? (n > 9 ? "9+" : String(n)) : "";
  }
  function counts(c) {
    setBadge("chat", c.unread);
    setBadge("shared", c.newShares);
    setBadge("activity", c.unread + c.requests + c.newShares);
    if (current === "activity" && !drawer.hidden) { const body = drawer.querySelector(".rd-body"); if (body) activity(body); }
  }
  social.onCounts(counts);
  counts(social.counts);
  function onUpdate(u) {
    setBadge("news", 0, !!u);
    if (current === "news" && !drawer.hidden) { const body = drawer.querySelector(".rd-body"); body.replaceChildren(); news(body); }
  }

  /* ---------- Aktivität ---------- */
  async function activity(body) {
    body.replaceChildren(el("div", "rd-note", tr("Wird geladen …")));
    let fr = null, sh = null;
    try { [fr, sh] = await Promise.all([social.api("GET", "/friends"), social.api("GET", "/shares")]); }
    catch (e) { body.replaceChildren(el("div", "rd-note", e.message)); return; }
    body.replaceChildren();
    const items = [];
    for (const p of fr.incoming || []) items.push({ ico: "👋", text: tr("{0} möchte mit dir befreundet sein", p.nick || "#" + p.nr), act: tr("Ansehen"), go: () => toggle("chat") });
    for (const f of fr.friends || []) if (f.unread) items.push({ ico: "💬", text: tr("{0} neue Nachricht(en) von {1}", f.unread, f.nick || "#" + f.nr), act: tr("Chat öffnen"), go: () => { close(); social.openChatWith(f); setOn("chat"); } });
    for (const s of sh.received || []) if (s.new) items.push({ ico: "📄", text: tr("{0} hat «{1}» mit dir geteilt", s.owner.nick || "#" + s.owner.nr, s.title), act: tr("Ansehen"), go: () => toggle("shared") });
    if (!items.length) body.appendChild(el("div", "rd-empty", tr("Nichts Neues. Freundesanfragen, Nachrichten und geteilte Dokumente erscheinen hier.")));
    for (const it of items) {
      const r = el("div", "rd-item");
      r.append(el("span", "rd-ico", it.ico), el("span", "rd-text", it.text));
      const b = el("button", "rd-btn", it.act); b.onclick = it.go; r.appendChild(b);
      body.appendChild(r);
    }
    const on = (fr.friends || []).filter((f) => f.online);
    body.appendChild(el("h4", "rd-h", tr("Gerade online")));
    if (!on.length) body.appendChild(el("div", "rd-note", tr("Keiner deiner Freunde ist gerade online.")));
    for (const f of on) {
      const r = el("button", "rd-person");
      r.append(el("span", "dot on"), el("span", "", f.nick || "#" + f.nr));
      r.onclick = () => { close(); social.openChatWith(f); setOn("chat"); };
      body.appendChild(r);
    }
  }

  /* ---------- Neuigkeiten ---------- */
  function news(body) {
    const bar = backstage.updateBar();
    if (bar) body.appendChild(bar);
    // Ankündigungen des TexRay-Teams (auch bereits geschlossene, solange sie aktiv sind)
    for (const n of (ctx.getNotices && ctx.getNotices()) || []) {
      const box = el("div", "rd-notice" + (n.art === "warnung" ? " warn" : ""));
      ctx.renderNotice(box, n);
      body.appendChild(box);
    }
    const host = el("div", "rd-news");
    body.appendChild(host);
    backstage.renderNews(host);
  }

  /* ---------- Lexikon (ab 0.16, früher Spickzettel) ---------- */
  const isMac = /Mac/.test(navigator.platform);
  const K = (s) => (isMac ? s.replace(/Strg/g, "⌘") : s);
  const HAEUFIG = ["menue:e-formel", "formeln:\\frac{a}{b}", "formeln:\\sqrt{x}", "formeln:x^{2}", "symbole:\\cdot", "symbole:\\rightarrow",
    "menue:e-bild", "menue:e-tabelle", "menue:e-fussnote", "menue:e-inhalt", "menue:e-merksatz", "chemie:H2O"];
  const ZEIGEN_STD = { vorschau: true, erkl: true, befehl: true, ort: true };
  let lexAlle = null;
  const lexEintraege = () => lexAlle || (lexAlle = [...ausMenue(MENUE, ctx.trEn || ((x) => x)).filter((e) => !e.nur || e.nur === (invoke ? "desk" : "web")), ...LEXIKON]);
  const sp = () => (getLang() === "de" ? "de" : "en");
  const nameVon = (e) => (e.id.startsWith("menue:") ? tr(e.name.de) : e.name[sp()]);
  const erklVon = (e) => (!e.erkl ? "" : e.id.startsWith("menue:") ? tr(e.erkl.de) : e.erkl[sp()]);

  function lexikon(body) {
    let zeigen = { ...ZEIGEN_STD, ...store.get("lexikonZeigen", {}) };
    let gruppe = store.get("lexikonGruppe", "");
    let mehr = false;
    const kopf = el("div", "lx-kopf");
    const q = document.createElement("input");
    q.type = "search"; q.className = "rd-input lx-suche"; q.placeholder = tr("Suchen …"); q.spellcheck = false;
    const rad = el("button", "lx-rad");
    rad.innerHTML = '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/></svg>';
    rad.title = tr("Was die Einträge zeigen");
    const einst = el("div", "lx-einst");
    einst.hidden = true;
    for (const [k, label] of [["vorschau", "Vorschau"], ["erkl", "Erklärung"], ["befehl", "Befehl"], ["ort", "Ort im Menü"]]) {
      const l = el("label", "lx-haken");
      const c = document.createElement("input"); c.type = "checkbox"; c.checked = zeigen[k];
      c.onchange = () => { zeigen = { ...zeigen, [k]: c.checked }; store.set("lexikonZeigen", zeigen); zeichnen(); };
      l.append(c, el("span", "", tr(label)));
      einst.appendChild(l);
    }
    rad.onclick = () => { einst.hidden = !einst.hidden; rad.classList.toggle("on", !einst.hidden); };
    kopf.append(q, rad);
    const chips = el("div", "rd-tabs lx-chips");
    for (const [g, n] of [["", { de: "Alle", en: "All" }], ...Object.entries(LEXIKON_GRUPPEN)]) {
      const c = el("button", "rd-tab", n[sp()]); c.dataset.g = g;
      c.onclick = () => { gruppe = g; store.set("lexikonGruppe", g); mehr = false; zeichnen(); };
      chips.appendChild(c);
    }
    const liste = el("div", "lx-liste");
    body.append(kopf, einst, chips, liste);
    let t0 = 0;
    q.addEventListener("input", () => { clearTimeout(t0); t0 = setTimeout(() => { mehr = false; zeichnen(); }, 80); });
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") liste.querySelector(".lx-tun")?.click(); });
    setTimeout(() => q.focus(), 0);

    function zeile(e) {
      const r = el("div", "lx-eintrag");
      const oben = el("div", "lx-oben");
      if (zeigen.vorschau && (e.vorschau || e.symbol)) {
        const v = el("span", "lx-vorschau");
        if (e.mathe && ctx.katex) ctx.katex(e.vorschau, v);
        else if (e.symbol) v.innerHTML = e.symbol;
        else v.textContent = e.gruppe === "tasten" ? K(e.vorschau) : e.vorschau;
        oben.appendChild(v);
      }
      oben.appendChild(el("b", "lx-name", nameVon(e)));
      const tun = el("button", "lx-tun");
      if (e.elId) { tun.textContent = tr("Ausführen"); tun.onclick = () => { merke(e); if (!ctx.ausfuehren || !ctx.ausfuehren(e.elId)) toast(tr("Diese Funktion gibt es hier nicht.")); }; }
      else if (e.einfuegen) {
        tun.textContent = ctx.canInsert() ? tr("Einfügen") : tr("Kopieren");
        tun.onclick = async () => {
          merke(e);
          if (ctx.canInsert()) { ctx.insert(e.einfuegen); toast(tr("Eingefügt"), "ok"); return; }
          try { await navigator.clipboard.writeText(e.einfuegen); toast(tr("Kopiert: {0}", e.einfuegen), "ok"); } catch { toast(e.einfuegen); }
        };
      } else tun.hidden = true;
      oben.appendChild(tun);
      r.appendChild(oben);
      const erkl = erklVon(e);
      if (zeigen.erkl && erkl) r.appendChild(el("div", "lx-erkl", erkl));
      if (zeigen.befehl && e.befehl && !e.elId) r.appendChild(el(e.gruppe === "tasten" ? "kbd" : "code", "lx-befehl", e.gruppe === "tasten" ? K(e.befehl) : e.befehl));
      if (zeigen.ort && e.ort) r.appendChild(el("div", "lx-ort", e.ortTeile.map((x) => tr(x)).join(" → ")));
      return r;
    }
    function merke(e) {
      const z = [e.id, ...store.get("lexikonZuletzt", []).filter((x) => x !== e.id)].slice(0, 8);
      store.set("lexikonZuletzt", z);
    }
    function abschnitt(titel, eintraege) {
      if (!eintraege.length) return;
      liste.appendChild(el("div", "lx-abschnitt", titel));
      for (const e of eintraege) liste.appendChild(zeile(e));
    }
    function zeichnen() {
      chips.querySelectorAll(".rd-tab").forEach((c) => c.classList.toggle("on", c.dataset.g === gruppe));
      liste.replaceChildren();
      const alle = lexEintraege();
      const nachId = new Map(alle.map((e) => [e.id, e]));
      const text = q.value.trim();
      let treffer;
      if (text) treffer = suche(alle, text);
      else if (gruppe) treffer = alle.filter((e) => e.gruppe === gruppe);
      else {
        abschnitt(tr("Zuletzt benutzt"), store.get("lexikonZuletzt", []).map((id) => nachId.get(id)).filter(Boolean));
        abschnitt(tr("Häufig gebraucht"), HAEUFIG.map((id) => nachId.get(id)).filter(Boolean));
        liste.appendChild(el("div", "rd-note lx-tipp", tr("Tippe oben, was du machen möchtest – zum Beispiel «Bruch», «Pfeil» oder «zwei Spalten».")));
        return;
      }
      if (gruppe) treffer = treffer.filter((e) => e.gruppe === gruppe);
      if (!treffer.length) { liste.appendChild(el("div", "rd-note", tr("Nichts gefunden. Versuch es mit einem anderen Wort."))); return; }
      const n = mehr ? treffer.length : Math.min(treffer.length, 40);
      for (const e of treffer.slice(0, n)) liste.appendChild(zeile(e));
      if (n < treffer.length) {
        const m = el("button", "lx-mehr", tr("Alle {0} Treffer zeigen", treffer.length));
        m.onclick = () => { mehr = true; zeichnen(); };
        liste.appendChild(m);
      }
    }
    zeichnen();
  }

  /* ---------- Suche in allen Projekten ---------- */
  function search(body) {
    const q = document.createElement("input");
    q.type = "search"; q.className = "rd-input"; q.placeholder = tr("Wort oder Satz suchen …");
    const out = el("div", "rd-results");
    body.append(q, out);
    let timer = 0, n = 0;
    q.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const my = ++n, term = q.value.trim();
        if (term.length < 2) { out.replaceChildren(el("div", "rd-note", tr("Mindestens zwei Zeichen eingeben."))); return; }
        out.replaceChildren(el("div", "rd-note", tr("Suche …")));
        let hits = [];
        try { hits = await invoke("search_projects", { query: term }); } catch (e) { out.replaceChildren(el("div", "rd-note", String(e))); return; }
        if (my !== n) return;
        out.replaceChildren();
        if (!hits.length) { out.appendChild(el("div", "rd-empty", tr("Nichts gefunden."))); return; }
        out.appendChild(el("div", "rd-note", hits.length >= 300 ? tr("Mehr als 300 Treffer – die ersten 300:") : tr("{0} Treffer", hits.length)));
        let last = "";
        for (const h of hits) {
          const key = h.project + "/" + h.rel;
          if (key !== last) { out.appendChild(el("div", "rd-hit-file", h.project + " › " + h.rel)); last = key; }
          const r = el("button", "rd-hit");
          r.appendChild(el("span", "rd-hit-line", String(h.line)));
          const t = el("span", "rd-hit-text");
          const i = h.text.toLowerCase().indexOf(term.toLowerCase());
          if (i >= 0) t.append(h.text.slice(0, i), el("mark", "", h.text.slice(i, i + term.length)), h.text.slice(i + term.length));
          else t.textContent = h.text;
          r.appendChild(t);
          r.onclick = async () => { await ctx.openAt(h.path, h.line, term); };
          out.appendChild(r);
        }
      }, 250);
    });
    q.focus();
    out.appendChild(el("div", "rd-note", tr("Sucht in allen .tex- und .bib-Dateien deiner Projekte.")));
  }

  /* ---------- Notizen & Aufgaben (pro Projekt) ---------- */
  function notes(body) {
    const proj = ctx.project();
    const key = "notes:" + (proj ? proj.path.toLowerCase() : "_");
    body.appendChild(el("div", "rd-note", proj ? tr("Für das Projekt «{0}»", proj.name) : tr("Allgemeine Notizen (kein Projekt geöffnet)")));
    const list = el("div", "rd-todos");
    const add = el("div", "rd-add");
    const inp = document.createElement("input"); inp.className = "rd-input"; inp.placeholder = tr("Neue Aufgabe, z.B. Quellen ergänzen …"); inp.maxLength = 300;
    const ab = el("button", "rd-btn", tr("Hinzufügen"));
    add.append(inp, ab);
    body.append(add, list);
    const get = () => store.get(key, []) || [];
    const draw = () => {
      list.replaceChildren();
      const items = get();
      if (!items.length) list.appendChild(el("div", "rd-empty", tr("Noch keine Aufgaben.")));
      items.forEach((it, i) => {
        const r = el("label", "rd-todo" + (it.done ? " done" : ""));
        const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!it.done;
        cb.onchange = () => { const a = get(); a[i].done = cb.checked; store.set(key, a); draw(); };
        const rm = el("button", "rd-rm", "×"); rm.title = tr("Löschen");
        rm.onclick = (e) => { e.preventDefault(); const a = get(); a.splice(i, 1); store.set(key, a); draw(); };
        r.append(cb, el("span", "", it.t), rm);
        list.appendChild(r);
      });
    };
    const go = () => { const t = inp.value.trim(); if (!t) return; store.set(key, [...get(), { t, done: false }]); inp.value = ""; draw(); inp.focus(); };
    ab.onclick = go;
    inp.onkeydown = (e) => { if (e.key === "Enter") go(); };
    draw();
    inp.focus();
  }

  /* ---------- Design (schnell wechseln) ---------- */
  function designPane(body) {
    const grid = el("div", "rd-pals");
    const nameOf = (p) => (p.name && typeof p.name === "object" ? p.name[getLang()] || p.name.en || p.name.de : p.name) || "–";
    const same = (a, b) => { const x = resolveColors(a), y = resolveColors(b); return ["bg", "paper", "ink", "accent"].every((k) => x[k] === y[k]); };
    const draw = () => {
      grid.replaceChildren();
      for (const p of [...BUILTIN_PALETTES, ...(design.own() || [])]) {
        const c = resolveColors(p.colors);
        const b = el("button", "rd-pal" + (same(p.colors, design.current) ? " on" : ""));
        const sw = el("span", "rd-sw");
        sw.style.background = c.bg;
        sw.innerHTML = `<i style="background:${c.paper}"></i><b style="background:${c.accent}"></b>`;
        b.append(sw, el("span", "", nameOf(p)));
        b.onclick = () => { design.use(p.colors); draw(); };
        grid.appendChild(b);
      }
    };
    draw();
    const more = el("button", "rd-btn", tr("Eigene Farben und Vorlagen …"));
    more.onclick = () => design.open();
    body.append(grid, more);
  }

  /* ---------- Feedback ---------- */
  function feedback(body) {
    body.appendChild(el("div", "rd-note", tr("Fehler gefunden oder eine Idee? Schreib es uns – es geht direkt an die Entwickler von TexRay.")));
    const kinds = el("div", "rd-tabs");
    let kind = "fehler";
    for (const [k, l] of [["fehler", tr("Fehler")], ["wunsch", tr("Wunsch")], ["sonstiges", tr("Sonstiges")]]) {
      const b = el("button", "rd-tab" + (k === kind ? " on" : ""), l);
      b.onclick = () => { kind = k; kinds.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); };
      kinds.appendChild(b);
    }
    const ta = document.createElement("textarea"); ta.className = "rd-input rd-ta"; ta.maxLength = 4000;
    ta.placeholder = tr("Was ist passiert, oder was wünschst du dir?");
    const send = el("button", "rd-btn rd-primary", tr("Senden"));
    const ver = ($("about-version").textContent.match(/\d+\.\d+\.\d+/) || [""])[0];
    send.onclick = async () => {
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      send.disabled = true;
      try { await social.api("POST", "/feedback", { kind, text, version: ver }); ta.value = ""; toast(tr("Danke! Dein Feedback wurde gesendet."), "ok"); }
      catch (e) { toast(e.message, "err"); }
      send.disabled = false;
    };
    body.append(kinds, ta, send, el("div", "rd-note", tr("Mitgeschickt werden nur dein Text, die Version ({0}) und deine Installationsnummer.", ver)));
    if (ctx.canReport && ctx.canReport()) {
      body.appendChild(el("h4", "rd-h", tr("Fehlerbericht")));
      body.appendChild(el("div", "rd-note", tr("Etwas funktioniert nicht? Schick uns das Protokoll des letzten PDF-Laufs – du siehst vorher genau, was mitgeht.")));
      const rep = el("button", "rd-btn", tr("Fehlerbericht senden …"));
      rep.onclick = () => { close(); ctx.openReport(); };
      body.appendChild(rep);
    }
    ta.focus();
  }

  /* Admin-Knopf nur für Installationen, die auf der Admin-Seite als Admin markiert sind */
  function setAdmin(on) {
    btns.admin.hidden = !on;
    if (!on && current === "admin") close();
  }

  /* Rechtsklick «Im Lexikon suchen»: Lexikon öffnen und den Begriff suchen */
  function lexikonSuche(text) {
    if (current !== "cheat") toggle("cheat");
    const q = drawer.querySelector(".lx-suche");
    if (!q) return;
    q.value = text;
    q.dispatchEvent(new Event("input", { bubbles: true }));
    q.focus();
  }
  return { close, onUpdate, toggle, setAdmin, lexikonSuche, get current() { return current; } };
}
