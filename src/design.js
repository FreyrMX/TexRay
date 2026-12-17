/* Design-Fenster: Paletten (fertig + eigene) und Vorlagen von anderen (Server) */
import { tr, getLang } from "./i18n.js";
import { BUILTIN_PALETTES, DEFAULT_COLORS, ALL_KEYS, applyColors, validColors, resolveColors } from "./themes.js";

export const PALETTE_API = "https://texray.org/api/palettes";
const KEYS = ALL_KEYS;

export function initDesign(store, onClose) {
  const $ = (id) => document.getElementById(id);
  const dlg = $("design");
  let current = store.get("palette", null);
  if (!validColors(current)) current = { ...DEFAULT_COLORS };
  let before = null;          // Palette beim Öffnen (für „Abbrechen“ im Editor)
  let remote = null;          // Vorlagen vom Server (Cache für diese Sitzung)
  let tab = "pal";

  const nameOf = (p) => (p.name && typeof p.name === "object" ? p.name[getLang()] || p.name.en || p.name.de : p.name) || "–";
  const same = (a, b) => { if (!a || !b) return false; const x = resolveColors(a), y = resolveColors(b); return KEYS.every((k) => x[k] === y[k]); };
  const own = () => store.get("ownPalettes", []);
  const tokens = () => store.get("paletteTokens", {});

  function use(colors) {
    current = { ...colors };
    store.set("palette", current);
    applyColors(current);
    render();
  }

  function card(p, opts = {}) {
    const el = document.createElement("div");
    el.className = "pal-card" + (same(p.colors, current) ? " active" : "");
    el.tabIndex = 0;
    const sw = document.createElement("div");
    sw.className = "pal-sw";
    const c = resolveColors(p.colors);
    sw.innerHTML = `<div class="pv-top" style="background:${c.top}"><b style="background:${c.accent}"></b><u style="background:${c.topInk}"></u></div>`
      + `<div class="pv-rib" style="background:${c.ribbon}"></div>`
      + `<div class="pv-side" style="background:${c.side}"><span style="background:${c.sideInk}"></span><span style="background:${c.sideInk};width:70%"></span></div>`
      + `<div class="pv-desk" style="background:${c.bg}"><div class="pal-paper" style="background:${c.sheet}"><span style="background:${c.sheetInk}"></span><span style="background:${c.sheetInk};width:60%"></span><i style="background:${c.accent}"></i></div></div>`;
    const nm = document.createElement("div");
    nm.className = "pal-name";
    nm.textContent = nameOf(p);
    el.append(sw, nm);
    if (opts.sub) { const s = document.createElement("div"); s.className = "pal-sub"; s.textContent = opts.sub; el.append(s); }
    if (opts.onDelete) {
      const x = document.createElement("button");
      x.className = "pal-del"; x.title = tr("Löschen"); x.textContent = "×";
      x.addEventListener("click", (e) => { e.stopPropagation(); opts.onDelete(); });
      el.append(x);
    }
    const pick = () => use(p.colors);
    el.addEventListener("click", pick);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    return el;
  }

  function grid(list) { const g = document.createElement("div"); g.className = "pal-grid"; list.forEach((c) => g.append(c)); return g; }

  function renderPalettes() {
    const box = $("ds-pal"); box.textContent = "";
    box.append(grid(BUILTIN_PALETTES.map((p) => card(p))));
    const h = document.createElement("div"); h.className = "ds-h"; h.textContent = tr("Eigene Paletten"); box.append(h);
    const mine = own();
    if (!mine.length) { const n = document.createElement("div"); n.className = "ds-empty"; n.textContent = tr("Noch keine eigenen Paletten – erstelle unten eine."); box.append(n); }
    else box.append(grid(mine.map((p, i) => card(p, {
      sub: p.shared ? tr("geteilt") : tr("nur auf diesem Gerät"),
      onDelete: () => deleteOwn(i),
    }))));
    const add = document.createElement("button");
    add.className = "rbtn ds-new"; add.textContent = "+ " + tr("Eigene Palette erstellen");
    add.addEventListener("click", openEditor);
    box.append(add);
  }

  async function loadRemote(force) {
    const box = $("ds-tpl");
    if (remote && !force) return renderTemplates();
    // Vom TexRay-Team ausgeschaltet (App-Steuerung)
    if (document.body.classList.contains("ft-off-paletten")) { box.innerHTML = `<div class="ds-empty">${tr("Geteilte Vorlagen sind im Moment nicht verfügbar.")}</div>`; return; }
    box.innerHTML = `<div class="ds-empty">${tr("Lade Vorlagen …")}</div>`;
    try {
      const r = await fetch(PALETTE_API, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      remote = (d.palettes || []).filter((p) => validColors(p.colors));
    } catch {
      remote = null;
      box.innerHTML = "";
      const n = document.createElement("div"); n.className = "ds-empty"; n.textContent = tr("Vorlagen konnten nicht geladen werden. Bist du online?");
      const b = document.createElement("button"); b.className = "rbtn"; b.textContent = tr("Nochmals versuchen"); b.addEventListener("click", () => loadRemote(true));
      box.append(n, b);
      return;
    }
    renderTemplates();
  }

  function renderTemplates() {
    const box = $("ds-tpl"); box.textContent = "";
    const q = document.createElement("input");
    q.className = "ds-search"; q.placeholder = tr("Suchen …"); q.value = renderTemplates.q || "";
    q.addEventListener("input", () => { renderTemplates.q = q.value; drawList(); q.focus(); });
    box.append(q);
    const list = document.createElement("div"); box.append(list);
    function drawList() {
      list.textContent = "";
      const term = (renderTemplates.q || "").toLowerCase();
      const items = remote.filter((p) => !term || (p.name + " " + (p.author || "")).toLowerCase().includes(term));
      if (!items.length) { const n = document.createElement("div"); n.className = "ds-empty"; n.textContent = remote.length ? tr("Nichts gefunden.") : tr("Noch keine Vorlagen – teile die erste!"); list.append(n); return; }
      list.append(grid(items.map((p) => card(p, {
        sub: p.author ? tr("von {0}", p.author) : "",
        onDelete: tokens()[p.id] ? () => unshare(p.id) : null,
      }))));
    }
    drawList();
  }

  function render() {
    document.querySelectorAll(".ds-tab").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    $("ds-pal").hidden = tab !== "pal";
    $("ds-tpl").hidden = tab !== "tpl";
    if (tab === "pal") renderPalettes(); else if (remote) renderTemplates();
  }

  /* ---------- Editor für eigene Palette ---------- */
  function openEditor() {
    before = { ...current };
    const full = resolveColors(current);
    KEYS.forEach((k) => { $("de-" + k).value = full[k]; });
    $("de-name").value = "";
    $("de-author").value = store.get("paletteAuthor", "");
    $("de-msg").textContent = "";
    $("ds-main").hidden = true; $("ds-edit").hidden = false;
    $("de-name").focus();
  }
  function editorColors() { const c = {}; KEYS.forEach((k) => (c[k] = $("de-" + k).value.toLowerCase())); return c; }
  function closeEditor(keep) {
    if (!keep && before) applyColors(current = before);
    before = null;
    $("ds-edit").hidden = true; $("ds-main").hidden = false;
    render();
  }
  async function saveEditor() {
    const name = $("de-name").value.trim().slice(0, 40);
    const author = $("de-author").value.trim().slice(0, 30);
    const msg = $("de-msg");
    if (!name) { msg.textContent = tr("Bitte gib der Palette einen Namen."); $("de-name").focus(); return; }
    const colors = editorColors();
    store.set("paletteAuthor", author);
    const entry = { name, colors, shared: false };
    const btn = $("de-save"); btn.disabled = true; msg.textContent = tr("Speichern und teilen …");
    try {
      const r = await fetch(PALETTE_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, author, colors }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || r.status);
      entry.shared = true; entry.id = d.id;
      if (d.token) store.set("paletteTokens", { ...tokens(), [d.id]: d.token });
      remote = null; // beim nächsten Öffnen neu laden
    } catch (e) {
      const why = String(e.message || e);
      msg.textContent = /^\d+$/.test(why) || why === "Failed to fetch" ? tr("Server nicht erreichbar – Palette nur auf diesem Gerät gespeichert.") : tr("Nicht geteilt: {0}", why);
    }
    btn.disabled = false;
    store.set("ownPalettes", [...own(), entry]);
    current = colors; store.set("palette", current); applyColors(current);
    const wasShared = entry.shared;
    before = null;
    if (wasShared) closeEditor(true);
    else { setTimeout(() => { if (!$("ds-edit").hidden) closeEditor(true); }, 2200); }
  }
  async function deleteOwn(i) {
    const list = own(); const p = list[i];
    if (!p) return;
    list.splice(i, 1); store.set("ownPalettes", list);
    if (p.id && tokens()[p.id]) await unshare(p.id, true);
    render();
  }
  async function unshare(id, silent) {
    const t = tokens()[id];
    try {
      const r = await fetch(PALETTE_API + "/" + encodeURIComponent(id), { method: "DELETE", headers: { "X-Palette-Token": t } });
      if (r.ok || r.status === 404) {
        const all = tokens(); delete all[id]; store.set("paletteTokens", all);
        store.set("ownPalettes", own().map((p) => (p.id === id ? { ...p, shared: false, id: undefined } : p)));
        if (remote) remote = remote.filter((p) => p.id !== id);
      }
    } catch {}
    if (!silent) render();
  }

  KEYS.forEach((k) => {
    const inp = $("de-" + k);
    inp.addEventListener("input", () => applyColors(editorColors()));
  });
  $("de-save").addEventListener("click", saveEditor);
  $("de-cancel").addEventListener("click", () => closeEditor(false));
  $("de-reset").addEventListener("click", () => { const full = resolveColors(before); KEYS.forEach((k) => ($("de-" + k).value = full[k])); applyColors(before); });
  document.querySelectorAll(".ds-tab").forEach((b) => b.addEventListener("click", () => {
    tab = b.dataset.tab; render(); if (tab === "tpl") loadRemote(false);
  }));

  function open() { tab = "pal"; $("ds-edit").hidden = true; $("ds-main").hidden = false; render(); dlg.hidden = false; }
  function close() { if (!$("ds-edit").hidden) closeEditor(false); dlg.hidden = true; onClose && onClose(); }
  $("ds-close").addEventListener("click", close);
  dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !dlg.hidden) { e.stopPropagation(); close(); } }, true);

  applyColors(current);
  return { open, close, use, get current() { return current; }, own, refresh: () => { if (!dlg.hidden) render(); } };
}
