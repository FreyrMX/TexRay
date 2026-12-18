/* Hauptmenü „Datei“ (wie in Word): Ansicht über das ganze Fenster mit Start, Öffnen, Speichern,
   Exportieren, Teilen, Einstellungen und Info. Erscheint auch beim Start der App (abschaltbar). */

export function initBackstage(ctx) {
  const { invoke, tr, el, store, toast, askText, confirmBox } = ctx;
  const $ = (id) => document.getElementById(id);

  /* ---------- Gerüst ---------- */
  const root = el("div", "bs");
  root.id = "backstage";
  root.hidden = true;
  const nav = el("nav", "bs-nav");
  const back = el("button", "bs-back");
  back.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  back.title = tr("Zurück zum Dokument (Esc)");
  back.onclick = () => close();
  const brand = el("div", "bs-brand");
  brand.innerHTML = '<svg class="skull" aria-hidden="true"><use href="#tr-skull"/></svg><span>TexRay</span>';
  const wm = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  wm.setAttribute("class", "bs-wm"); wm.setAttribute("aria-hidden", "true");
  wm.innerHTML = '<use href="#tr-skull"/>';
  nav.append(wm, back, brand);
  const main = el("main", "bs-main");
  root.append(nav, main);
  document.body.appendChild(root);

  const SECTIONS = [
    ["start", "Start"], ["open", "Öffnen"], ["save", "Speichern", true], ["export", "Exportieren", true],
    ["share", "Teilen"], ["close", "Schliessen", true], ["-"], ["settings", "Einstellungen"], ["info", "Info"],
  ];
  const needDoc = new Set(SECTIONS.filter((x) => x[2]).map((x) => x[0]));
  let current = "start";
  const navBtns = {};
  for (const [id, label] of SECTIONS) {
    if (id === "-") { nav.appendChild(el("div", "bs-sep")); continue; }
    const b = el("button", "bs-item", tr(label));
    b.onclick = () => (id === "close" ? closeProject() : show(id));
    navBtns[id] = b;
    nav.appendChild(b);
  }

  const hasDoc = () => ctx.hasDoc();
  function syncNav() {
    const doc = hasDoc();
    back.hidden = !doc; brand.hidden = doc;
    for (const id of needDoc) if (navBtns[id]) navBtns[id].hidden = !doc;
  }
  function open(section = "start") {
    root.hidden = false;
    document.body.classList.add("bs-open");
    if (!hasDoc() && needDoc.has(section)) section = "start";
    syncNav();
    show(section);
  }
  /* Ein Dokument wurde geöffnet (auch aus dem Chat oder einer Freigabe heraus): Menü weg */
  function docLoaded() { syncNav(); if (!root.hidden) close(true); }
  async function closeProject() {
    await ctx.closeDoc();
    open("start");
  }
  function close(force) {
    if (root.hidden || (!force && !hasDoc())) return;
    root.hidden = true;
    document.body.classList.remove("bs-open");
    ctx.focusEditor();
  }
  function show(id) {
    current = id;
    for (const [k, b] of Object.entries(navBtns)) b.classList.toggle("on", k === id);
    main.replaceChildren();
    main.scrollTop = 0;
    if (update) main.appendChild(updateBar());
    ({ start: renderStart, open: renderOpen, save: renderSave, export: renderExport, share: renderShare, settings: renderSettings, info: renderInfo })[id]();
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !root.hidden && !document.querySelector(".modal:not([hidden])")) { e.preventDefault(); close(); }
  });

  /* ---------- Hilfen ---------- */
  function h1(t, eyebrow) {
    const head = main.appendChild(el("header", "bs-head"));
    head.appendChild(el("div", "bs-eyebrow", eyebrow || "TexRay"));
    head.appendChild(el("h1", "bs-h1", t));
    return head;
  }
  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? tr("Gute Nacht") : h < 11 ? tr("Guten Morgen") : h < 18 ? tr("Guten Tag") : tr("Guten Abend");
  }
  /* schwebende Blätter wie auf der Website */
  function floaters(parent) {
    const f = parent.appendChild(el("div", "bs-floaters"));
    f.setAttribute("aria-hidden", "true");
    [["-8deg", "0s", "8%", "26%"], ["5deg", "-3s", "44%", "12%"], ["-3deg", "-6s", "70%", "40%"]].forEach(([rot, d, x, y], i) => {
      const doc = el("div", "bs-doc");
      doc.style.cssText = `--rot:${rot};--d:${d};left:${x};top:${y}`;
      for (let k = 0; k < 4 - (i % 2); k++) doc.appendChild(el("i"));
      doc.appendChild(el("b"));
      f.appendChild(doc);
    });
  }
  const h2 = (t) => main.appendChild(el("h2", "bs-h2", t));
  const note = (t, parent = main) => parent.appendChild(el("p", "bs-note", t));
  function card(parent, { icon, title, text, onClick, cls = "" }) {
    const c = el("button", "bs-card " + cls);
    if (icon) { const i = el("span", "bs-ico"); i.innerHTML = icon; c.appendChild(i); }
    const t = el("span", "bs-ctext");
    t.dataset.notr = ""; // Titel kommen schon übersetzt (tr) oder sind Namen der Nutzer (eigene Vorlagen): nicht nochmals übersetzen
    t.appendChild(el("span", "bs-ctitle", title));
    if (text) t.appendChild(el("span", "bs-csub", text));
    c.appendChild(t);
    c.onclick = onClick;
    parent.appendChild(c);
    return c;
  }
  const baseName = (p) => (p || "").split(/[\\/]/).pop();
  const dirName = (p) => { const a = (p || "").split(/[\\/]/); a.pop(); return a.pop() || ""; };
  function when(sec) {
    if (!sec) return "";
    const d = new Date(sec * 1000), now = new Date();
    const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
    const hm = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    if (days === 0) return tr("heute, {0}", hm);
    if (days === 1) return tr("gestern, {0}", hm);
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  }
  const ICON = {
    doc: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    tpl: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z M14 3v4h4 M9 11h6 M9 14h6 M9 17h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3 6h6l2 2h10v11H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    pdf: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="17" text-anchor="middle" font-size="6" font-weight="700" fill="currentColor">PDF</text></svg>',
    word: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="17" text-anchor="middle" font-size="6.5" font-weight="700" fill="currentColor">W</text></svg>',
    tex: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="17" text-anchor="middle" font-size="5" font-weight="700" fill="currentColor">TeX</text></svg>',
    zip: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18H6z M11 3v2h2v2h-2v2h2v2h-2v2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6 M16 6.2a3 3 0 1 1 0 5.6 M17 14.6c2 .4 3.3 2 3.6 4.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="6" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="18" cy="19" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.2 10.8l7.6-4.4 M8.2 13.2l7.6 4.4" stroke="currentColor" stroke-width="1.6"/></svg>',
  };

  /* ---------- Zuletzt geöffnet ---------- */
  function recent() { return (store.get("recent", []) || []).filter((r) => r && r.path); }
  function remember(path) {
    if (!path) return;
    const list = recent().filter((r) => r.path.toLowerCase() !== path.toLowerCase());
    list.unshift({ path, t: Math.floor(Date.now() / 1000) });
    store.set("recent", list.slice(0, 20));
    // Startbildschirm offen, während im Hintergrund das letzte Dokument geladen wird: Liste auffrischen
    if (!root.hidden && current === "start") { clearTimeout(remember.t); remember.t = setTimeout(() => { if (!root.hidden && current === "start") show("start"); }, 300); }
  }
  function forget(path) { store.set("recent", recent().filter((r) => r.path.toLowerCase() !== path.toLowerCase())); }

  async function openFile(path) {
    try { await invoke("read_path", { path }); }
    catch {
      forget(path);
      toast(tr("„{0}“ gibt es nicht mehr – aus der Liste entfernt", baseName(path)));
      if (current === "start" || current === "open") show(current);
      return;
    }
    close();
    await ctx.openPath(path);
  }

  /* ---------- Vorlagen ---------- */
  const T = (k) => tr(k);
  function builtinTemplates() {
    return [
      { id: "blank", name: T("Leeres Dokument"), text: T("Titel und eine erste Überschrift"),
        body: () => `\\maketitle\n\n\\section{${T("Einleitung")}}\n\n` },
      { id: "report", name: T("Bericht / Facharbeit"), text: T("Titelseite, Inhaltsverzeichnis, Kapitel"),
        meta: { cls: "article" },
        body: () => `\\maketitle\n\\thispagestyle{empty}\n\\newpage\n\\tableofcontents\n\\newpage\n\n\\section{${T("Einleitung")}}\n${T("Worum geht es, und warum ist das Thema wichtig?")}\n\n\\section{${T("Hauptteil")}}\n\\subsection{${T("Erster Abschnitt")}}\n\n\\subsection{${T("Zweiter Abschnitt")}}\n\n\\section{${T("Fazit")}}\n${T("Die wichtigsten Ergebnisse in wenigen Sätzen.")}\n\n` },
      { id: "lab", name: T("Laborbericht"), text: T("Ziel, Material, Durchführung, Resultate, Diskussion"),
        body: () => `\\maketitle\n\n\\section{${T("Ziel")}}\n\n\\section{${T("Theorie")}}\n\n\\section{${T("Material und Methoden")}}\n\\begin{itemize}\n  \\item \n\\end{itemize}\n\n\\section{${T("Durchführung")}}\n\n\\section{${T("Resultate")}}\n\\begin{table}[h]\n\\centering\n\\begin{tabular}{lll}\n\\hline\n${T("Messung")} & ${T("Wert")} & ${T("Einheit")} \\\\\n\\hline\n1 &  &  \\\\\n2 &  &  \\\\\n\\hline\n\\end{tabular}\n\\caption{${T("Messwerte")}}\n\\end{table}\n\n\\section{${T("Diskussion")}}\n\n\\section{${T("Fazit")}}\n\n` },
      { id: "summary", name: T("Zusammenfassung"), text: T("Für Prüfungen: Begriffe, Formeln, Merksätze"),
        meta: { page: { fs: 10, m: { t: 1.5, b: 1.5, l: 1.5, r: 1.5 } } },
        body: () => `\\section*{${T("Thema 1")}}\n\\begin{itemize}\n  \\item \\textbf{${T("Begriff")}}: ${T("Erklärung")}\n  \\item \n\\end{itemize}\n\n\\section*{${T("Wichtige Formeln")}}\n\\[ a^2 + b^2 = c^2 \\]\n\n\\section*{${T("Merksätze")}}\n\n` },
      { id: "letter", name: T("Brief"), text: T("Absender, Empfänger, Datum, Betreff"),
        meta: { title: "", author: "" },
        body: () => `\\begin{flushright}\n${T("Vorname Nachname")}\\\\\n${T("Strasse Nr.")}\\\\\n${T("PLZ Ort")}\n\\end{flushright}\n\n${T("Empfänger")}\\\\\n${T("Strasse Nr.")}\\\\\n${T("PLZ Ort")}\n\n\\begin{flushright}\n\\today\n\\end{flushright}\n\n\\textbf{${T("Betreff")}}\n\n${T("Sehr geehrte Damen und Herren")}\n\n\n\n${T("Freundliche Grüsse")}\n\n${T("Vorname Nachname")}\n` },
    ];
  }
  const ownTemplates = () => store.get("templates", []) || [];

  async function newFrom(tpl) {
    const name = await askText(tr("Neues Dokument"), tr("Name des Projekts"), tpl.id === "blank" || !tpl.name ? tr("Neues Projekt") : tpl.name);
    if (!name) return;
    close();
    if (tpl.tex) await ctx.newProjectFromTex(name, tpl.tex);
    else await ctx.newProject(name, tpl.body(), tpl.meta || {});
  }
  async function saveAsTemplate() {
    const name = await askText(tr("Als Vorlage speichern"), tr("Name der Vorlage"), ctx.docName() || tr("Meine Vorlage"));
    if (!name) return;
    const list = ownTemplates().filter((t) => t.name !== name);
    list.unshift({ name, tex: ctx.fullTex(), t: Math.floor(Date.now() / 1000) });
    store.set("templates", list.slice(0, 30));
    toast(tr("Vorlage „{0}“ gespeichert – du findest sie unter Datei → Start", name), "ok");
    show(current);
  }

  /* ---------- Start ---------- */
  async function renderStart() {
    const head = h1(greeting());
    head.classList.add("bs-hero");
    head.appendChild(el("p", "bs-lead", hasDoc() ? tr("Weiter am aktuellen Dokument arbeiten, etwas Neues anfangen oder ein Projekt öffnen.") : tr("Fang etwas Neues an oder öffne ein Projekt.")));
    floaters(head);
    h2(tr("Neu"));
    const grid = main.appendChild(el("div", "bs-tiles"));
    for (const t of builtinTemplates()) card(grid, { icon: t.id === "blank" ? ICON.doc : ICON.tpl, title: t.name, text: t.text, onClick: () => newFrom(t), cls: "bs-tile" });
    for (const t of ownTemplates()) {
      const c = card(grid, { icon: ICON.tpl, title: t.name, text: tr("Eigene Vorlage"), onClick: () => newFrom(t), cls: "bs-tile bs-own" });
      const rm = el("span", "bs-rm", "×");
      rm.title = tr("Vorlage löschen");
      rm.onclick = async (e) => {
        e.stopPropagation();
        if (!(await confirmBox(tr("Vorlage löschen?"), tr("Die Vorlage „{0}“ wird gelöscht. Dokumente, die daraus entstanden sind, bleiben.", t.name), tr("Löschen")))) return;
        store.set("templates", ownTemplates().filter((x) => x.name !== t.name)); show("start");
      };
      c.appendChild(rm);
    }
    const tipRow = main.appendChild(el("div", "bs-row"));
    note(tr("Eigene Vorlage: ein Dokument öffnen und unter „Speichern“ → „Als Vorlage speichern“ ablegen."), tipRow);

    const rec = recent();
    h2(tr("Zuletzt geöffnet"));
    if (!rec.length) note(tr("Noch nichts geöffnet."));
    else {
      const ul = main.appendChild(el("div", "bs-list"));
      for (const r of rec.slice(0, 10)) listRow(ul, { icon: ICON.doc, title: dirName(r.path) || baseName(r.path), sub: baseName(r.path), right: when(r.t), onClick: () => openFile(r.path), onRemove: () => { forget(r.path); show("start"); } });
    }
    await projectList(6);
  }
  /* Kleines Menü (z.B. «⋯» bei einem Projekt): items = [[Text, Funktion, "danger"?], …] */
  function popMenu(x, y, items) {
    document.querySelector(".bs-pmenu")?.remove();
    const m = el("div", "menu pj-menu bs-pmenu");
    for (const [label, fn, cls] of items) {
      const b = el("button", "mi-row" + (cls ? " " + cls : ""), label);
      b.onclick = (e) => { e.stopPropagation(); m.remove(); fn(); };
      m.appendChild(b);
    }
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
    m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    const off = (ev) => { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener("mousedown", off, true); document.removeEventListener("keydown", esc, true); } };
    const esc = (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); m.remove(); document.removeEventListener("mousedown", off, true); document.removeEventListener("keydown", esc, true); } };
    setTimeout(() => { document.addEventListener("mousedown", off, true); document.addEventListener("keydown", esc, true); }, 0);
  }
  function listRow(parent, { icon, title, sub, right, onClick, onRemove, onRename, menu }) {
    const row = el("button", "bs-li");
    const i = el("span", "bs-ico"); i.innerHTML = icon; row.appendChild(i);
    const t = el("span", "bs-ctext");
    // Projekt- und Dateinamen nie übersetzen (ein Projekt «Protokoll» hiess sonst auf der Startseite «Log»)
    t.dataset.notr = "";
    t.appendChild(el("span", "bs-ctitle", title));
    if (sub) t.appendChild(el("span", "bs-csub", sub));
    row.appendChild(t);
    if (right) row.appendChild(el("span", "bs-when", right));
    if (menu) {
      // «⋯» und Rechtsklick: Teilen, Umbenennen, Löschen
      const mb = el("span", "bs-rm bs-ren bs-more", "⋯"); mb.title = tr("Teilen, umbenennen, löschen …");
      mb.onclick = (e) => { e.stopPropagation(); const r = mb.getBoundingClientRect(); popMenu(r.right - 180, r.bottom + 4, menu()); };
      row.appendChild(mb);
      row.oncontextmenu = (e) => { e.preventDefault(); popMenu(e.clientX, e.clientY, menu()); };
    } else if (onRename) {
      const rn = el("span", "bs-rm bs-ren", "✎"); rn.title = tr("Umbenennen …");
      rn.onclick = (e) => { e.stopPropagation(); onRename(); };
      row.appendChild(rn);
      row.oncontextmenu = (e) => { e.preventDefault(); onRename(); };
    }
    if (onRemove) {
      const rm = el("span", "bs-rm", "×"); rm.title = tr("Aus der Liste entfernen");
      rm.onclick = (e) => { e.stopPropagation(); onRemove(); };
      row.appendChild(rm);
    }
    row.onclick = onClick;
    parent.appendChild(row);
    return row;
  }
  async function projectList(limit, filterInput) {
    let list = [];
    try { list = await invoke("list_projects"); } catch {}
    list.sort((a, b) => (b.modified || 0) - (a.modified || 0));
    h2(limit ? tr("Projekte") : tr("Alle Projekte"));
    const box = main.appendChild(el("div", "bs-list"));
    const draw = (q = "") => {
      box.replaceChildren();
      const ql = q.trim().toLowerCase();
      const shown = list.filter((p) => !ql || p.name.toLowerCase().includes(ql));
      if (!shown.length) { note(ql ? tr("Kein Projekt gefunden.") : tr("Noch keine Projekte."), box); return; }
      for (const p of limit ? shown.slice(0, limit) : shown) {
        listRow(box, { icon: ICON.folder, title: p.name, sub: p.main ? baseName(p.main) : tr("ohne Hauptdatei"), right: when(p.modified), onClick: () => p.main ? openFile(p.main) : toast(tr("Dieses Projekt hat keine Hauptdatei")),
          menu: () => [
            [tr("Teilen …"), () => { if (!p.main) { toast(tr("Dieses Projekt hat keine Hauptdatei")); return; } close(); ctx.shareProject(p); }],
            [tr("Umbenennen …"), async () => { if (await ctx.renameProject(p)) show(current); }],
            [tr("Löschen …"), async () => {
              if (!(await ctx.deleteProject(p))) return;
              if (p.main) forget(p.main);
              show(current);
            }, "danger"],
          ] });
      }
      if (limit && shown.length > limit) {
        const more = el("button", "bs-link", tr("Alle {0} Projekte anzeigen", shown.length));
        more.onclick = () => show("open");
        box.appendChild(more);
      }
    };
    if (filterInput) filterInput.addEventListener("input", () => draw(filterInput.value));
    draw();
  }

  /* ---------- Öffnen ---------- */
  async function renderOpen() {
    h1(tr("Öffnen"));
    const row = main.appendChild(el("div", "bs-tiles"));
    card(row, { icon: ICON.doc, title: tr("Datei vom Computer …"), text: tr("Eine .tex-Datei auswählen"), onClick: async () => { close(); await ctx.openDialog(); } });
    card(row, { icon: ICON.folder, title: tr("Projektordner anzeigen"), text: tr("Dokumente\\TexRay im Explorer"), onClick: openRoot });
    const q = document.createElement("input");
    q.type = "search"; q.className = "bs-search"; q.placeholder = tr("Projekt suchen …");
    main.appendChild(q);
    await projectList(0, q);
    q.focus();
  }
  async function openRoot() {
    try { await invoke("open_external", { path: await invoke("projects_root") }); } catch (e) { toast(String(e)); }
  }

  /* ---------- Speichern ---------- */
  function renderSave() {
    h1(tr("Speichern"));
    note(ctx.inProject() ? tr("Dokumente in Projekten speichert TexRay automatisch. Strg+S speichert sofort.") : tr("Strg+S speichert das Dokument."));
    const grid = main.appendChild(el("div", "bs-tiles"));
    card(grid, { icon: ICON.doc, title: tr("Jetzt speichern"), text: tr("Strg+S"), onClick: async () => { await ctx.save(false); toast(tr("Gespeichert"), "ok"); } });
    card(grid, { icon: ICON.doc, title: tr("Speichern unter …"), text: tr("Eine Kopie als .tex-Datei an einem anderen Ort"), onClick: async () => { if (await ctx.save(true)) close(); } });
    card(grid, { icon: ICON.tpl, title: tr("Als Vorlage speichern …"), text: tr("Dieses Dokument als Ausgangspunkt für neue Dokumente"), onClick: saveAsTemplate });
  }

  /* ---------- Exportieren ---------- */
  function renderExport() {
    h1(tr("Exportieren"));
    const grid = main.appendChild(el("div", "bs-tiles"));
    card(grid, { icon: ICON.pdf, title: tr("PDF"), text: tr("Erstellt das PDF und speichert eine Kopie, wo du willst"), onClick: exportPdf });
    card(grid, { icon: ICON.word, title: tr("Word (.docx)"), text: tr("Zum Weitergeben an Leute ohne LaTeX"), onClick: () => { close(); ctx.exportDocx(); } });
    card(grid, { icon: ICON.tex, title: tr("LaTeX-Datei (.tex)"), text: tr("Das ganze Dokument als normale LaTeX-Datei"), onClick: exportTex });
    card(grid, { icon: ICON.zip, title: tr("Für Overleaf (.zip)"), text: tr("Das ganze Projekt mit Bildern und Literatur – in Overleaf „Neues Projekt → Projekt hochladen“"), onClick: exportZip });
  }
  async function exportPdf() {
    toast(tr("PDF wird erstellt …"));
    const p = await ctx.makePdf();
    if (!p) { toast(tr("Das PDF konnte nicht erstellt werden – siehe Hinweise links"), "err"); return; }
    try { const r = await invoke("save_export", { name: ctx.docName(), ext: "pdf", label: "PDF", from: p }); if (r) toast(tr("Gespeichert: {0}", r), "ok"); }
    catch (e) { toast(String(e), "err"); }
  }
  async function exportTex() {
    try { const r = await invoke("save_export", { name: ctx.docName(), ext: "tex", label: "LaTeX (.tex)", text: ctx.exportTex() }); if (r) toast(tr("Gespeichert: {0}", r), "ok"); }
    catch (e) { toast(String(e), "err"); }
  }
  async function exportZip() {
    const proj = ctx.project();
    let files = [];
    if (proj) {
      await ctx.flush();
      try { files = await invoke("read_project_files", { project: proj.path }); } catch (e) { toast(String(e), "err"); return; }
    }
    // Hauptdatei als vollständiges LaTeX (wie TexRay es übersetzt), damit Overleaf es ohne TexRay versteht
    const mainRel = proj && proj.main ? baseName(proj.main) : "main.tex";
    const entries = [];
    let hasMain = false;
    for (const f of files) {
      if (f.rel.toLowerCase() === mainRel.toLowerCase()) { entries.push([f.rel, enc(ctx.exportTex())]); hasMain = true; }
      else if (f.text != null) entries.push([f.rel, enc(f.text)]);
      else if (f.data != null) entries.push([f.rel, b64(f.data)]);
    }
    if (!hasMain) entries.unshift([mainRel, enc(ctx.exportTex())]);
    const zip = makeZip(entries);
    try { const r = await invoke("save_export", { name: ctx.docName(), ext: "zip", label: "ZIP", data: toB64(zip) }); if (r) toast(tr("Gespeichert: {0}", r), "ok"); }
    catch (e) { toast(String(e), "err"); }
  }
  const enc = (s) => new TextEncoder().encode(s);
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  function toB64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  /* Einfache ZIP-Datei (ohne Kompression) – reicht für Overleaf und jedes Entpackprogramm */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function makeZip(entries) {
    const parts = [], central = [];
    let off = 0;
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    for (const [name, data] of entries) {
      const nm = enc(name.replace(/\\/g, "/")), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dt, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nm, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dt, true); ch.setUint16(14, dd, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), nm);
      off += 30 + nm.length + data.length;
    }
    const csize = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, off, true);
    const all = [...parts, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
    let o = 0; for (const p of all) { out.set(p, o); o += p.length; }
    return out;
  }

  /* ---------- Teilen ---------- */
  function renderShare() {
    h1(tr("Teilen"));
    const grid = main.appendChild(el("div", "bs-tiles"));
    card(grid, { icon: ICON.share, title: tr("Dieses Projekt teilen …"), text: tr("Mit Freunden oder per Nickname – ansehen, kommentieren oder bearbeiten"), onClick: () => hasDoc() ? ctx.share() : toast(tr("Öffne zuerst das Projekt, das du teilen möchtest")), cls: hasDoc() ? "" : "bs-off" });
    card(grid, { icon: ICON.people, title: tr("Freunde & Chat"), text: tr("Freundesanfragen, Chat und Dokumente, die mit dir geteilt wurden"), onClick: () => ctx.people() });
  }

  /* ---------- Einstellungen ---------- */
  function setRow(label, ctrl, help) {
    const row = main.appendChild(el("div", "bs-set"));
    const l = el("div", "bs-set-l");
    l.appendChild(el("div", "bs-set-t", label));
    if (help) l.appendChild(el("div", "bs-csub", help));
    row.append(l, ctrl);
    return row;
  }
  function toggle(checked, onChange) {
    const lab = el("label", "bs-switch");
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = checked;
    cb.addEventListener("change", () => onChange(cb.checked));
    lab.append(cb, el("span", "bs-knob"));
    return lab;
  }
  function btn(label, onClick) { const b = el("button", "bs-btn", label); b.onclick = onClick; return b; }
  async function renderSettings() {
    h1(tr("Einstellungen"));
    h2(tr("Allgemein"));
    const orig = document.querySelector(".lang-select");
    const ls = document.createElement("select"); ls.className = "bs-select";
    for (const o of orig.options) ls.appendChild(new Option(o.textContent, o.value));
    ls.value = orig.value;
    ls.addEventListener("change", () => { orig.value = ls.value; orig.dispatchEvent(new Event("change")); show("settings"); open("settings"); });
    setRow(tr("Sprache der App"), ls);
    setRow(tr("Design"), btn(tr("Farben und Aussehen …"), () => ctx.design()), tr("Hell, dunkel oder eigene Farben"));
    setRow(tr("Startbildschirm"), toggle(store.get("startScreen", true), (v) => store.set("startScreen", v)), tr("Beim Öffnen von TexRay zuerst diese Übersicht zeigen (sonst direkt das letzte Dokument)"));
    h2(tr("Schreiben"));
    const sp = $("pg-spell");
    setRow(tr("Rechtschreibung prüfen"), toggle(sp.checked, (v) => { sp.checked = v; sp.dispatchEvent(new Event("change")); }), tr("Rote Wellenlinie unter Tippfehlern"));
    const en = $("pg-enter");
    if (en && hasDoc()) setRow(tr("Enter = neue Zeile"), toggle(en.checked, (v) => { en.checked = v; en.dispatchEvent(new Event("change")); }), tr("Gilt für das geöffnete Dokument. Aus: klassisches LaTeX (einzelne Zeilenwechsel sind ein Leerzeichen)."));
    if (hasDoc()) setRow(tr("Pakete"), btn(tr("Pakete verwalten …"), () => { close(); ctx.packages(); }), tr("LaTeX-Pakete hinzufügen und sehen, welche installiert sind"));
    h2(tr("Speicherort"));
    let rootPath = "";
    try { rootPath = await invoke("projects_root"); } catch {}
    setRow(tr("Projektordner"), btn(tr("Im Explorer öffnen"), openRoot), rootPath);
    h2(tr("Konto"));
    setRow(tr("Nickname und Freunde"), btn(tr("Öffnen …"), () => ctx.people()), tr("Unter diesem Namen finden dich Freunde"));
  }

  /* ---------- Info ---------- */
  function renderInfo() {
    h1(tr("Info"));
    const top = main.appendChild(el("div", "bs-about"));
    const logo = el("div", "bs-logo");
    logo.innerHTML = '<svg class="skull" aria-hidden="true"><use href="#tr-skull"/></svg>';
    const txt = el("div");
    txt.appendChild(el("div", "bs-about-name", "TexRay"));
    txt.appendChild(el("div", "bs-csub", $("about-version").textContent));
    const inst = $("about-inst");
    if (inst && !inst.hidden && inst.textContent) txt.appendChild(el("div", "bs-csub", inst.textContent));
    top.append(logo, txt);
    // Updates gleich neben Name und Version (spart Platz)
    // Meldung ohne den Link dahinter übernehmen; blockiert das Netz texray.org, gibt es dafür einen eigenen Knopf
    const ust = $("upd-status");
    const st = el("div", "bs-csub", "");
    const web = btn(tr("Download-Seite öffnen"), () => invoke("open_web", { path: "" }).catch((e) => toast(String(e), "err")));
    const syncSt = () => { st.textContent = ust.firstChild ? ust.firstChild.textContent : ""; web.hidden = !ust.dataset.net; };
    syncSt();
    new MutationObserver(syncSt).observe(ust, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["data-net"] });
    const upd = el("div", "bs-about-upd");
    const pre = btn(tr("Vorabversion suchen"), () => $("btn-check-pre").click());
    pre.title = tr("Vorabversionen sind zum Testen da und können noch Fehler haben. Von selbst angeboten werden sie nur, wenn unten «Vorabversionen automatisch anbieten» eingeschaltet ist.");
    upd.append(btn(tr("Nach Updates suchen"), () => $("btn-check-update").click()), pre, web, st);
    top.appendChild(upd);
    // Schalter aus dem alten Menü «Über TexRay»: die Kästchen dort bleiben die Quelle (steuerung.js hört darauf)
    const spiegel = (cb) => toggle(cb.checked, (v) => { cb.checked = v; cb.dispatchEvent(new Event("change")); });
    const preCb = $("set-pre-auto");
    if (preCb) {
      const vomTeam = preCb.disabled;
      const row = setRow(tr("Vorabversionen automatisch anbieten"), spiegel(preCb), vomTeam ? tr("Vom TexRay-Team als Tester eingetragen.") : tr("Zum Testen, kann noch Fehler haben"));
      if (vomTeam) row.querySelector("input").disabled = true;
    }
    const statsCb = $("set-stats");
    if (statsCb) setRow(tr("Anonyme Fehlerstatistik senden"), spiegel(statsCb), tr("Nur Zähler und Fehlerarten, ohne Inhalte und ohne Installationsnummer"));
    renderNews();
    // Weitere Seiten als kompakte Knöpfe
    const links = main.appendChild(el("div", "bs-row bs-links"));
    for (const [title, path] of [[tr("Website"), ""], [tr("Datenschutz"), "datenschutz"], [tr("Impressum"), "impressum"]]) {
      links.appendChild(btn(title, () => invoke("open_web", { path }).catch((e) => toast(String(e), "err"))));
    }
  }



  /* ---------- Update verfügbar: Leiste oben in jedem Bereich ---------- */
  let update = null;
  function updateBar() {
    const bar = el("div", "bs-upd");
    const t = el("div", "bs-ctext");
    const vn = (v) => { const m = /^(\d+\.\d+\.\d+)-pre\.(\d+)$/.exec(v || ""); return m ? `pre-${m[1]}-v${m[2]}` : v; };
    t.appendChild(el("span", "bs-ctitle", update.pre
      ? tr("Vorabversion {0} zum Testen (du hast {1}) – kann noch Fehler haben", vn(update.version), vn(update.current))
      : tr("TexRay {0} ist verfügbar (du hast {1})", vn(update.version), vn(update.current))));
    const sub = el("span", "bs-csub", "");
    t.appendChild(sub);
    // Schlägt das Update fehl, steht der Grund in der Meldung über dem Dokument – hier auch zeigen
    const notes = $("upd-notes");
    const web = el("button", "bs-btn", tr("Download-Seite öffnen"));
    web.onclick = () => invoke("open_web", { path: "" }).catch((e) => toast(String(e), "err"));
    const syncSub = () => {
      sub.textContent = notes.dataset.err ? (notes.firstChild ? notes.firstChild.textContent : "") : tr("Deine Dokumente werden vorher gespeichert. TexRay startet danach neu.");
      web.hidden = !(notes.dataset.err && notes.dataset.net);
    };
    syncSub();
    new MutationObserver(syncSub).observe(notes, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["data-err", "data-net"] });
    const orig = $("upd-install");
    const b = el("button", "bs-btn bs-primary", orig.textContent);
    const sync = () => { b.textContent = orig.textContent; b.disabled = orig.disabled; };
    new MutationObserver(sync).observe(orig, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    b.onclick = () => orig.click();
    const more = el("button", "bs-btn", tr("Was ist neu?"));
    more.onclick = () => show("info");
    bar.append(t, web, more, b);
    return bar;
  }
  function setUpdate(u) { update = u; if (!root.hidden) show(current); if (ctx.onUpdate) ctx.onUpdate(u); }
  /* ---------- Neuigkeiten: nur das neuste Update, mit Bild ---------- */
  const SITE = "https://texray.org";
  const isMajor = (v) => /^\d+\.\d+\.0$/.test(v || "");
  function notesFor(e) {
    const n = e && e.notes; if (!n) return "";
    // im Changelog sind die Notizen Listen (eine Zeile je Punkt), in latest.json ein Text
    const text = (x) => (Array.isArray(x) ? x.join("\n") : typeof x === "string" ? x : "");
    const t = typeof n === "string" ? n : text(n[ctx.getLang()]) || text(n.en) || text(n.de) || text(Object.values(n)[0]);
    return t.split("\n").filter((l) => l.trim() && !/^\s*#/.test(l)).map((l) => l.replace(/^\s*[-*•]\s*/, "")).filter(Boolean);
  }
  /* Standardmotiv für kleine Updates: dunkles Raster wie auf der Website, T-Rex und Versionsnummer */
  function standardArt(v) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 600 340"); svg.setAttribute("preserveAspectRatio", "xMinYMid slice"); svg.setAttribute("class", "bs-art"); svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `<defs>
      <radialGradient id="bsg1" gradientUnits="userSpaceOnUse" cx="432" cy="136" r="360"><stop offset="0" stop-color="#2f6b62" stop-opacity=".75"/><stop offset="1" stop-color="#2f6b62" stop-opacity="0"/></radialGradient>
      <radialGradient id="bsg2" gradientUnits="userSpaceOnUse" cx="72" cy="0" r="300"><stop offset="0" stop-color="#5fc2ad" stop-opacity=".22"/><stop offset="1" stop-color="#5fc2ad" stop-opacity="0"/></radialGradient>
      <pattern id="bsgrid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#5fc2ad" stroke-opacity=".09"/></pattern>
    </defs>
    <rect width="600" height="4000" fill="#0c1013"/><rect width="600" height="4000" fill="url(#bsgrid)"/>
    <g class="bs-art-inhalt"><rect x="-300" y="-400" width="1200" height="1140" fill="url(#bsg1)"/><rect x="-300" y="-400" width="1200" height="1140" fill="url(#bsg2)"/>
    <g transform="rotate(-7 470 210)" opacity=".55"><rect x="410" y="150" width="120" height="150" rx="8" fill="#f4f1ea" opacity=".12"/><rect x="426" y="172" width="80" height="5" rx="2.5" fill="#f4f1ea" opacity=".35"/><rect x="426" y="186" width="64" height="5" rx="2.5" fill="#f4f1ea" opacity=".25"/><rect x="426" y="200" width="72" height="5" rx="2.5" fill="#f4f1ea" opacity=".25"/><rect x="426" y="222" width="30" height="9" rx="3" fill="#5fc2ad" opacity=".7"/></g>
    <line x1="0" y1="262" x2="600" y2="262" stroke="#5fc2ad" stroke-opacity=".35"/>
    <use href="#tr-skull" x="40" y="42" width="150" height="110" color="#e8f3f0" style="color:#e8f3f0"/>
    <text x="44" y="210" font-family="Inter, Segoe UI, sans-serif" font-size="15" font-weight="600" letter-spacing="3" fill="#5fc2ad">TEXRAY UPDATE</text>
    <text x="40" y="250" font-family="Inter, Segoe UI, sans-serif" font-size="46" font-weight="800" fill="#f3fffb">${v.replace(/[<&]/g, "")}</text>
    <text x="44" y="300" font-family="Inter, Segoe UI, sans-serif" font-size="13" fill="#9fb3ae">${tr("Verbesserungen und Fehlerbehebungen").replace(/[<&]/g, "")}</text></g>`;
    // Aufgeklappt (höher als das Original): bis 1,9-mal so hoch rechts abschneiden (dort ist das Motiv fast leer),
    // darüber das Raster nach unten verlängern und den Inhalt senkrecht in die Mitte setzen. 0, 0 = Original.
    svg.strecken = (w, h) => {
      const inhalt = svg.querySelector(".bs-art-inhalt");
      const r = w && h ? (h / w) * (600 / 340) : 0;
      if (r <= 1.9) { svg.setAttribute("viewBox", "0 0 600 340"); inhalt.removeAttribute("transform"); return; }
      const vw = 600 / 1.9, vh = (vw * h) / w;
      svg.setAttribute("viewBox", `0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}`);
      inhalt.setAttribute("transform", `translate(0 ${((vh - 340) / 2).toFixed(1)})`);
    };
    return svg;
  }
  /* Viele Punkte: der Text bekommt nur so viel Höhe wie das Bild, der Rest steckt hinter «Mehr».
     Aufgeklappt wächst das Bild mit: das Standardbild der kleinen Updates wird erst rechts abgeschnitten (dort ist es fast leer),
     bei noch mehr Text läuft sein Raster nach unten weiter und der Inhalt rückt in die Mitte (standardArt → strecken).
     Grosse Updates haben ein eigenes Motiv bis an den Rand – es bleibt ganz sichtbar oben stehen, darunter geht es
     unscharf in seinen eigenen Farben weiter. */
  function kuerzen(box, pic, body, ul, gross) {
    const items = [...ul.children];
    const btn = el("button", "bs-news-more");
    let offen = false;
    const nebeneinander = () => getComputedStyle(box).gridTemplateColumns.trim().split(/\s+/).length > 1;
    function messen() {
      box.classList.remove("offen", "gross-offen");
      const art0 = pic.querySelector(".bs-art"); if (art0 && art0.strecken) art0.strecken(0, 0);
      pic.style.removeProperty("--bs-news-h");
      items.forEach((li) => (li.hidden = false));
      btn.remove();
      if (!nebeneinander()) return; // untereinander (schmales Feld): alles zeigen
      const hoch = pic.offsetHeight;
      if (body.offsetHeight <= hoch + 1) return;
      if (offen) {
        box.classList.add("offen");
        body.appendChild(btn); btn.textContent = tr("Weniger");
        // Standardbild: rechts abschneiden bzw. nach unten verlängern (strecken); eigenes Motiv eines grossen Updates: ganz oben, darunter unscharf
        const art = pic.querySelector(".bs-art");
        if (art && art.strecken) { art.strecken(pic.clientWidth, pic.clientHeight); return; } // selbst gezeichnetes Standardbild
        if (gross) {
          box.classList.add("gross-offen"); pic.style.setProperty("--bs-news-h", hoch + "px");
          if (art && !pic.querySelector(".bs-art-bg")) { const bg = art.cloneNode(true); bg.setAttribute("class", "bs-art-bg"); bg.setAttribute("aria-hidden", "true"); if (bg.tagName === "svg") bg.setAttribute("preserveAspectRatio", "xMidYMid slice"); pic.prepend(bg); }
        }
        return;
      }
      body.appendChild(btn); btn.textContent = tr("Mehr");
      const unten = body.getBoundingClientRect().top + hoch - parseFloat(getComputedStyle(body).paddingBottom) - btn.offsetHeight - 6;
      let n = 0;
      for (const li of items) if (n || li.getBoundingClientRect().bottom > unten) { li.hidden = true; n++; }
      if (n === items.length && items.length) { items[0].hidden = false; n--; } // mindestens ein Punkt bleibt sichtbar
      btn.textContent = tr("Mehr") + ` (${n})`;
    }
    btn.onclick = () => { offen = !offen; messen(); };
    messen();
    let t = null;
    const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { if (!box.isConnected) return ro.disconnect(); messen(); }, 80); });
    ro.observe(box.parentElement || box);
  }
  async function renderNews(parent = main) {
    const head = parent.appendChild(el("div", "bs-news-head"));
    const title = head.appendChild(el("h2", "bs-h2", tr("Neuigkeiten")));
    const all = el("button", "bs-btn", tr("Alle anzeigen"));
    all.onclick = () => invoke("open_web", { path: "changelog" }).catch((e) => toast(String(e), "err"));
    head.appendChild(all);
    const box = parent.appendChild(el("div", "bs-news"));
    const pic = box.appendChild(el("div", "bs-news-pic"));
    const body = box.appendChild(el("div", "bs-news-body"));
    body.appendChild(el("div", "bs-csub", tr("Wird geladen …")));
    let e = null;
    try {
      const r = await fetch(SITE + "/changelog.json", { cache: "no-store" });
      const d = await r.json();
      e = (Array.isArray(d) ? d : d.releases || []).find((x) => x && !x.pre) || null; // Vorabversionen gehören nicht in die Neuigkeiten
    } catch {}
    const cur = ($("about-version").textContent.match(/\d+\.\d+\.\d+/) || [""])[0];
    if (!e) e = { version: cur, date: "", notes: null, offline: true };
    const v = e.version || cur;
    const dt = e.date ? new Date(e.date + "T12:00:00") : null;
    if (dt) title.textContent = tr("Letztes Update: {0}", dt.toLocaleDateString(undefined, { day: "numeric", month: "short" }));
    // Bild: grosse Updates (0.xy.0) haben ein eigenes Motiv auf der Website, sonst das Standardmotiv
    pic.replaceChildren(standardArt(v));
    if (isMajor(v)) {
      try {
        // Bildpfad aus dem Changelog (kann nachträglich ersetzt werden), sonst der übliche Name
        const bild = typeof e.image === "string" && /^\/assets\/update-[\w-]+\.svg$/.test(e.image) ? e.image : `/assets/update-${v.replace(/\./g, "-")}.svg`;
        const r = await fetch(SITE + bild, { cache: "no-cache" });
        if (r.ok) { const img = document.createElement("img"); img.className = "bs-art"; img.alt = ""; img.src = URL.createObjectURL(await r.blob()); pic.replaceChildren(img); }
      } catch {}
    }
    body.replaceChildren();
    body.appendChild(el("div", "bs-news-title", tr("Version {0}", v) + (cur && v === cur ? " · " + tr("installiert") : "")));
    const meta = body.appendChild(el("div", "bs-news-meta"));
    meta.appendChild(el("span", "bs-news-tag", isMajor(v) ? tr("Grosses Update / Neue Funktionen") : tr("Kleines Update / Patch Notes")));
    if (dt) meta.appendChild(el("span", "bs-csub", dt.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "long", year: "numeric" })));
    const lines = notesFor(e);
    if (lines.length) { const ul = body.appendChild(el("ul", "bs-news-list")); for (const l of lines) ul.appendChild(el("li", "", l)); kuerzen(box, pic, body, ul, isMajor(v)); }
    else body.appendChild(el("p", "bs-note", e.offline ? tr("Die Neuigkeiten konnten nicht geladen werden – keine Verbindung zur TexRay-Website.") : tr("Keine Beschreibung vorhanden.")));
  }
  return { open, close, remember, docLoaded, setUpdate, renderNews, updateBar: () => (update ? updateBar() : null), get update() { return update; }, get isOpen() { return !root.hidden; } };
}
