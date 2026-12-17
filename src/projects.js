/* Projekte und Dateibaum (Overleaf-Stil) – nur in der Desktop-App */
import { tr } from "./i18n.js";
import { pdfFirstPage } from "./pdfthumb.js";

const TEXT_EXT = ["tex", "bib", "sty", "cls", "txt", "md", "bst", "csv", "dat"];
const IMG_EXT = ["png", "jpg", "jpeg", "gif", "svg"];
const ext = (n) => (/\.([^.]+)$/.exec(n) || [, ""])[1].toLowerCase();
const sep = (p) => (p.includes("\\") ? "\\" : "/");
const parentOf = (p) => p.slice(0, Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/")));
const baseName = (p) => p.split(/[\\/]/).pop();
const samePath = (a, b) => !!a && !!b && a.replace(/\//g, "\\").toLowerCase() === b.replace(/\//g, "\\").toLowerCase();
/** Pfad relativ zum Projekt, mit / (für \input und \includegraphics) */
export function relPath(project, p) {
  if (!project) return baseName(p);
  return p.slice(project.length + 1).replace(/\\/g, "/");
}

const ICON = {
  folder: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2.5 5.5v10h15V7.5H9.5L8 5.5z"/></svg>',
  folderOpen: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2.5 15.5v-10H8l1.5 2h6v2"/><path d="M2.5 15.5l2.2-6h13l-2.2 6z"/></svg>',
  tex: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 2.5h7l3 3v12H5z"/><path d="M7.5 9.5h5M7.5 12.5h5M7.5 15h3"/></svg>',
  img: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="1.5"/><circle cx="7.5" cy="8.3" r="1.3"/><path d="M4 15l4-4 3 3 2-2 3 3"/></svg>',
  file: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 2.5h7l3 3v12H5z"/><path d="M12 2.5v3h3"/></svg>',
};

export function initProjects({ invoke, store, $, openFile, insertText, labelSlug, imageSnippet, onRenamed, onDeleted, flush, getCurrent, ask, confirmBox, toast, onRefresh }) {
  let project = null;          // { name, path, main }
  let tree = [];
  let selectedDir = null;       // Ziel für „Neue Datei/Ordner“
  const openDirs = new Set(store.get("treeOpen", []));
  const saveOpen = () => store.set("treeOpen", [...openDirs].slice(-200));

  const listEl = $("pj-tree");

  async function setProjectFor(path) {
    project = path ? await invoke("project_of", { path }).catch(() => null) : null;
    $("pj-name").textContent = project ? project.name : tr("Kein Projekt");
    $("pj-files").classList.toggle("no-project", !project);
    await refresh();
    return project;
  }

  async function refresh() {
    if (!project) { tree = []; render(); return; }
    try {
      const fresh = await invoke("list_projects");
      const me = fresh.find((p) => samePath(p.path, project.path));
      if (me) project = me;
      tree = await invoke("project_tree", { project: project.path });
    } catch (e) { tree = []; toast(String(e)); }
    render();
    if (onRefresh) onRefresh();
  }

  function kind(e) {
    if (e.dir) return "folder";
    const x = ext(e.name);
    return x === "tex" ? "tex" : IMG_EXT.includes(x) || x === "pdf" ? "img" : "file";
  }

  function row(e, depth) {
    const li = document.createElement("li");
    const r = document.createElement("div");
    r.className = "tr-row";
    r.style.paddingLeft = 6 + depth * 14 + "px";
    r.dataset.path = e.path;
    r.draggable = true;
    const isOpen = e.dir && openDirs.has(e.path);
    const isMain = project && samePath(project.main, e.path);
    if (samePath(getCurrent(), e.path)) r.classList.add("current");
    if (e.dir && samePath(selectedDir, e.path)) r.classList.add("target");
    r.innerHTML = `<span class="tr-caret">${e.dir ? (isOpen ? "▾" : "▸") : ""}</span><span class="tr-ico k-${kind(e)}">${e.dir ? (isOpen ? ICON.folderOpen : ICON.folder) : ICON[kind(e)]}</span>`;
    const nm = document.createElement("span"); nm.className = "tr-name"; nm.textContent = e.name; r.append(nm);
    if (isMain) { const m = document.createElement("span"); m.className = "tr-main"; m.textContent = tr("Haupt"); m.title = tr("Hauptdatei – daraus wird das PDF erstellt"); r.append(m); }
    const more = document.createElement("button"); more.className = "tr-more"; more.textContent = "⋯"; more.title = tr("Weitere Aktionen");
    r.append(more);
    r.addEventListener("click", (ev) => {
      if (ev.target === more) return;
      if (e.dir) {
        selectedDir = e.path;
        if (openDirs.has(e.path)) openDirs.delete(e.path); else openDirs.add(e.path);
        saveOpen(); render();
      } else { selectedDir = parentOf(e.path); activate(e); }
    });
    r.addEventListener("dblclick", (ev) => { if (!e.dir) return; ev.preventDefault(); });
    const menu = (ev) => { ev.preventDefault(); ev.stopPropagation(); showMenu(e, ev.clientX, ev.clientY); };
    more.addEventListener("click", menu);
    r.addEventListener("contextmenu", menu);
    // Ziehen und Ablegen
    r.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/texray-path", e.path); ev.dataTransfer.effectAllowed = "move"; });
    if (e.dir) dropTarget(r, e.path);
    li.append(r);
    if (e.dir && isOpen) {
      const ul = document.createElement("ul");
      e.children.forEach((c) => ul.append(row(c, depth + 1)));
      if (!e.children.length) { const em = document.createElement("li"); em.className = "tr-empty"; em.style.paddingLeft = 26 + depth * 14 + "px"; em.textContent = tr("leer"); ul.append(em); }
      li.append(ul);
    }
    return li;
  }

  function dropTarget(el, dirOf) {
    el.addEventListener("dragover", (ev) => { if (ev.dataTransfer.types.includes("text/texray-path")) { ev.preventDefault(); el.classList.add("drop"); } });
    el.addEventListener("dragleave", () => el.classList.remove("drop"));
    el.addEventListener("drop", async (ev) => {
      ev.preventDefault(); ev.stopPropagation(); el.classList.remove("drop");
      const dir = typeof dirOf === "function" ? dirOf() : dirOf;
      const from = ev.dataTransfer.getData("text/texray-path");
      if (!dir) return;
      if (!from || samePath(parentOf(from), dir)) return;
      await flush();
      try {
        const to = await invoke("move_entry", { path: from, targetDir: dir });
        openDirs.add(dir); saveOpen();
        onRenamed(from, to);
      } catch (e) { toast(String(e)); }
      refresh();
    });
  }

  function render() {
    listEl.replaceChildren();
    if (!project) return;
    if (!tree.length) { const li = document.createElement("li"); li.className = "tr-empty"; li.textContent = tr("Noch keine Dateien"); listEl.append(li); }
    tree.forEach((e) => listEl.append(row(e, 0)));
    $("pj-root").classList.toggle("target", !selectedDir || samePath(selectedDir, project.path));
  }

  async function activate(e) {
    const x = ext(e.name);
    if (TEXT_EXT.includes(x)) { await openFile(e.path); render(); }
    else if (IMG_EXT.includes(x) || x === "pdf") showImage(e);
    else invoke("open_external", { path: e.path }).catch((err) => toast(String(err)));
  }

  /* ---------- Bildvorschau ---------- */
  async function showImage(e) {
    const dlg = $("pj-view");
    $("pj-view-title").textContent = e.name;
    const img = $("pj-view-img"); img.removeAttribute("src");
    $("pj-view-msg").textContent = tr("Lade …");
    dlg.hidden = false;
    try {
      let src = await invoke("preview_file", { path: e.path });
      let note = "";
      if (src.startsWith("data:application/pdf")) {
        const r = await pdfFirstPage(src, 1200);
        src = r.url;
        if (r.pages > 1) note = tr("Seite 1 von {0} – LaTeX nimmt ohne Angabe die erste Seite", r.pages);
      }
      img.src = src; $("pj-view-msg").textContent = note;
    }
    catch (err) { $("pj-view-msg").textContent = String(err); }
    $("pj-view-insert").onclick = () => { dlg.hidden = true; insertImage(e.path); };
    $("pj-view-open").onclick = () => invoke("open_external", { path: e.path });
  }
  function insertImage(p) {
    const rel = relPath(project && project.path, p);
    const slug = labelSlug(p);
    insertText(imageSnippet(rel, slug));
  }

  /* ---------- Kontextmenü ---------- */
  function showMenu(e, x, y) {
    const m = $("m-tree");
    m.replaceChildren();
    const item = (label, fn, cls) => { const b = document.createElement("button"); b.className = "mi-row" + (cls ? " " + cls : ""); b.textContent = label; b.onclick = () => { m.hidden = true; fn(); }; m.append(b); };
    const x2 = ext(e.name);
    if (!e.dir) item(tr("Öffnen"), () => activate(e));
    if (e.dir) {
      item(tr("Neue Datei hier …"), () => newEntry(false, e.path));
      item(tr("Neuer Ordner hier …"), () => newEntry(true, e.path));
      item(tr("Dateien hochladen …"), () => upload(e.path));
    }
    if (x2 === "tex" && !(project && samePath(project.main, e.path))) item(tr("Als Hauptdatei festlegen"), () => setMain(e.path));
    if (x2 === "tex" && !samePath(getCurrent(), e.path)) item(tr("Im Dokument einbinden (\\input)"), () => insertText(`\\input{${relPath(project.path, e.path).replace(/\.tex$/, "")}}\n`));
    if (IMG_EXT.includes(x2) || x2 === "pdf") item(tr("Als Bild einfügen"), () => insertImage(e.path));
    item(tr("Umbenennen …"), () => rename(e));
    item(tr("Im Explorer zeigen"), () => invoke("open_external", { path: e.dir ? e.path : parentOf(e.path) }));
    item(tr("Löschen …"), () => remove(e), "danger");
    m.hidden = false;
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.min(x, innerWidth - w - 8) + "px";
    m.style.top = Math.min(y, innerHeight - h - 8) + "px";
    setTimeout(() => document.addEventListener("mousedown", function off(ev) { if (!m.contains(ev.target)) { m.hidden = true; document.removeEventListener("mousedown", off); } }), 0);
  }

  /* ---------- Aktionen ---------- */
  async function newEntry(dir, parent) {
    if (!project) return;
    parent = parent || selectedDir || project.path;
    const name = await ask(dir ? tr("Neuer Ordner") : tr("Neue Datei"), dir ? tr("Ordnername") : tr("Dateiname (ohne Endung wird .tex angehängt)"), dir ? tr("Bilder") : tr("kapitel.tex"));
    if (!name) return;
    try {
      const p = await invoke("create_entry", { parent, name, dir });
      openDirs.add(parent); if (dir) openDirs.add(p); saveOpen();
      await refresh();
      if (!dir && TEXT_EXT.includes(ext(p))) await openFile(p);
      render();
    } catch (e) { toast(String(e)); }
  }
  async function upload(dir) {
    if (!project) return;
    dir = dir || selectedDir || project.path;
    try {
      const got = await invoke("import_files", { targetDir: dir });
      if (got.length) { openDirs.add(dir); saveOpen(); toast(got.length === 1 ? tr("1 Datei hinzugefügt") : tr("{0} Dateien hinzugefügt", got.length), "ok"); }
    } catch (e) { toast(String(e)); }
    refresh();
  }
  async function rename(e) {
    const name = await ask(tr("Umbenennen"), tr("Neuer Name"), e.name, true);
    if (!name || name === e.name) return;
    await flush();
    try {
      const to = await invoke("rename_entry", { path: e.path, name });
      if (openDirs.delete(e.path)) openDirs.add(to);
      onRenamed(e.path, to);
    } catch (err) { toast(String(err)); }
    refresh();
  }
  async function remove(e) {
    const ok = await confirmBox(tr("„{0}“ löschen?", e.name), e.dir ? tr("Der Ordner und alles darin kommt in den Papierkorb.") : tr("Die Datei kommt in den Papierkorb."), tr("Löschen"));
    if (!ok) return;
    try {
      await invoke("delete_entry", { path: e.path });
      await refresh();
      onDeleted(e.path, project);
    } catch (err) { toast(String(err)); }
  }
  async function setMain(p) {
    try { await invoke("set_main", { project: project.path, path: p }); } catch (e) { toast(String(e)); }
    refresh();
  }

  /* ---------- Projektmenü ---------- */
  async function showProjects() {
    const m = $("m-projects");
    m.replaceChildren();
    let list = [];
    try { list = await invoke("list_projects"); } catch {}
    const head = document.createElement("div"); head.className = "m-label"; head.textContent = tr("Projekte"); m.append(head);
    const box = document.createElement("div"); box.className = "pj-list";
    for (const p of list) {
      const b = document.createElement("button");
      b.className = "mi-row" + (project && samePath(p.path, project.path) ? " on" : "");
      b.innerHTML = `<span>${ICON.folder}</span>`;
      const s = document.createElement("span"); s.className = "pj-li-name"; s.textContent = p.name; b.append(s);
      b.onclick = async () => { m.hidden = true; if (!p.main) { toast(tr("Dieses Projekt hat keine .tex-Datei.")); return; } await openFile(p.main); };
      box.append(b);
    }
    if (!list.length) { const n = document.createElement("div"); n.className = "m-note"; n.textContent = tr("Noch keine Projekte"); box.append(n); }
    m.append(box);
    const hr = document.createElement("div"); hr.className = "m-sep"; m.append(hr);
    const item = (label, fn, cls) => { const b = document.createElement("button"); b.className = "mi-row" + (cls ? " " + cls : ""); b.textContent = label; b.onclick = () => { m.hidden = true; fn(); }; m.append(b); };
    item(tr("Neues Projekt …"), () => $("btn-new").click());
    item(tr("Projektordner öffnen"), async () => invoke("open_external", { path: await invoke("projects_root") }));
    if (project) item(tr("Dieses Projekt umbenennen …"), () => renameProject(project));
    if (project) item(tr("Dieses Projekt löschen …"), () => deleteProject(), "danger");
    const r = $("pj-switch").getBoundingClientRect();
    m.style.left = r.left + "px"; m.style.top = r.bottom + 4 + "px";
    m.hidden = false;
    setTimeout(() => document.addEventListener("mousedown", function off(ev) { if (!m.contains(ev.target) && ev.target !== $("pj-switch")) { m.hidden = true; document.removeEventListener("mousedown", off); } }), 0);
  }
  /* Projekt umbenennen = Projektordner umbenennen (die Dateien darin behalten ihre Namen) */
  async function renameProject(p) {
    if (!p) return false;
    const name = await ask(tr("Projekt umbenennen"), tr("Neuer Name des Projekts"), p.name, true);
    if (!name || name.trim() === p.name) return false;
    await flush();
    try {
      const to = await invoke("rename_entry", { path: p.path, name: name.trim() });
      for (const d of [...openDirs]) if (samePath(d, p.path) || d.toLowerCase().startsWith(p.path.toLowerCase() + "\\")) { openDirs.delete(d); openDirs.add(to + d.slice(p.path.length)); }
      saveOpen();
      onRenamed(p.path, to);
      if (project && samePath(project.path, p.path)) await setProjectFor(getCurrent() || to);
      toast(tr("Projekt heisst jetzt „{0}“", name.trim()), "ok");
      return true;
    } catch (err) { toast(String(err)); return false; }
  }
  /* Projekt löschen (in den Papierkorb) – das offene oder eines aus der Liste auf der Startseite */
  async function deleteProject(p = project) {
    if (!p) return false;
    const ok = await confirmBox(tr("Projekt „{0}“ löschen?", p.name), tr("Das ganze Projekt kommt in den Papierkorb."), tr("Löschen"));
    if (!ok) return false;
    try {
      if (project && samePath(project.path, p.path)) await flush();
      await invoke("delete_project", { project: p.path });
      await onDeleted(p.path, null);
      toast(tr("Projekt „{0}“ ist im Papierkorb", p.name), "ok");
      return true;
    } catch (e) { toast(String(e)); return false; }
  }

  $("pj-switch").addEventListener("click", () => ($("m-projects").hidden ? showProjects() : ($("m-projects").hidden = true)));
  $("pj-new-file").addEventListener("click", () => newEntry(false));
  $("pj-new-folder").addEventListener("click", () => newEntry(true));
  $("pj-upload").addEventListener("click", () => upload());
  $("pj-root").addEventListener("click", () => { selectedDir = project && project.path; render(); });
  dropTarget($("pj-root"), () => project && project.path); // Ablegen auf „Projekt“ = oberste Ebene
  $("pj-view-close").onclick = () => ($("pj-view").hidden = true);
  $("pj-view").addEventListener("mousedown", (e) => { if (e.target === $("pj-view")) $("pj-view").hidden = true; });

  return {
    setProjectFor, refresh, render, renameProject, deleteProject,
    get project() { return project; },
  };
}
