/* ================================================================== */
/* Freunde, Chat und gemeinsam bearbeitete Dokumente                   */
/*                                                                     */
/* Server: https://texray.org/api/social (Anmeldung mit der    */
/* geheimen Installationskennung). Gleichzeitiges Bearbeiten über      */
/* @codemirror/collab: der Server ordnet alle Änderungen, jede App     */
/* baut fremde Änderungen in ihre eigenen ein.                         */
/* ================================================================== */
import { ChangeSet, StateEffect, StateField, EditorState, Annotation, Transaction, Compartment } from "@codemirror/state";
import { EditorView, Decoration, WidgetType, ViewPlugin } from "@codemirror/view";
import { collab, receiveUpdates, sendableUpdates, getSyncedVersion, getClientID } from "./collab.js";

const API = "https://texray.org/api/social";
const ROLES = ["view", "comment", "edit"];

export function initSocial(ctx) {
  const { view, store, tr, el, toast, askText, confirmBox, invoke } = ctx;
  const $ = (id) => document.getElementById(id);
  const remote = Annotation.define(); // Änderung kam vom Server (nicht zurückschicken, auch bei «nur ansehen» erlaubt)
  const roleLabel = (r) => ({ view: tr("Ansehen"), comment: tr("Ansehen und kommentieren"), edit: tr("Bearbeiten"), owner: tr("Besitzer") })[r] || r;
  const colorOf = (nr) => `hsl(${(nr * 137) % 360} 65% 45%)`;

  /* ---------------- Server ---------------- */
  async function api(method, path, body) {
    const id = store.get("installId", null);
    if (!id) throw new Error(tr("Diese Installation ist noch nicht registriert – bitte kurz warten und nochmals versuchen"));
    let r;
    try {
      r = await fetch(API + path, { method, headers: { "X-TexRay-Install": id, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch { throw Object.assign(new Error(tr("Keine Verbindung zum TexRay-Server")), { offline: true }); }
    let d = {};
    try { d = await r.json(); } catch {}
    if (!r.ok) throw Object.assign(new Error(d.error || tr("Fehler {0}", r.status)), { status: r.status });
    return d;
  }

  /* ---------------- Oberfläche: Knöpfe oben rechts ---------------- */
  const right = document.querySelector(".topbar .right");
  const pill = el("button", "share-pill desk-only");
  pill.hidden = true;
  const shareBtn = el("button", "ghost desk-only share-btn", tr("Teilen"));
  shareBtn.title = tr("Dieses Projekt mit anderen teilen");
  const peopleBtn = el("button", "tbtn ico desk-only people-btn");
  peopleBtn.title = tr("Freunde, Chat und geteilte Dokumente");
  peopleBtn.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="7" r="3"/><path d="M2 16.5c.6-2.8 2.8-4.5 5.5-4.5s4.9 1.7 5.5 4.5"/><circle cx="14" cy="6.5" r="2.3"/><path d="M14.2 11c2 .2 3.4 1.6 3.8 3.8"/></svg><span class="people-badge" hidden></span>';
  const anchor = $("btn-pane");
  right.insertBefore(pill, anchor); right.insertBefore(shareBtn, anchor); right.insertBefore(peopleBtn, anchor);

  const panel = el("aside", "social-panel");
  panel.hidden = true;
  document.body.appendChild(panel);
  peopleBtn.onclick = () => { panel.hidden ? openPanel() : closePanel(); };
  shareBtn.onclick = () => openShareDialog();
  pill.onclick = () => openShareDialog();

  let me = { nr: store.get("installNr", null), nick: null };
  let counts = { unread: 0, requests: 0, newShares: 0 };
  let tab = "friends", chatWith = null;

  function badge() {
    const n = counts.unread + counts.requests + counts.newShares;
    const b = peopleBtn.querySelector(".people-badge");
    b.hidden = !n; b.textContent = n > 9 ? "9+" : String(n);
  }

  /* Neue Zähler übernehmen: alle Abzeichen (oben und in der Leiste rechts) sofort nachführen */
  function setCounts(c, melden) {
    const neu = c.unread > counts.unread || c.requests > counts.requests || c.newShares > counts.newShares;
    const anders = c.unread !== counts.unread || c.requests !== counts.requests || c.newShares !== counts.newShares;
    counts = { unread: c.unread, requests: c.requests, newShares: c.newShares };
    badge();
    if (neu && panel.hidden) peopleBtn.classList.add("pulse");
    if (!counts.unread && !counts.requests && !counts.newShares) peopleBtn.classList.remove("pulse");
    if (anders || melden) for (const f of listeners) { try { f(counts); } catch {} }
    return anders;
  }

  /* ---------------- Lebenszeichen (online) ---------------- */
  async function ping() {
    if (!store.get("installId", null)) return;
    try {
      const anders = setCounts(await api("POST", "/ping", {}));
      if (!panel.hidden && !chatWith && anders && !panelBusy()) render();
    } catch {}
  }
  /* Live: der Server meldet jede Änderung sofort (neue Nachricht, gelesen, Freund online/offline,
     Anfrage, Freigabe) – statt alle 30 Sekunden nachzufragen */
  const listeners = new Set();
  let seq = -1;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function panelBusy() { // nicht neu aufbauen, während jemand im Panel tippt
    const a = document.activeElement;
    return a && panel.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && (a.value || "").length > 0;
  }
  async function eventLoop() {
    await sleep(1500);
    while (true) {
      if (!store.get("installId", null)) { await sleep(3000); continue; }
      try {
        const c = await api("GET", `/events?since=${seq}${seq >= 0 ? "&wait=1" : ""}`);
        const changed = c.seq !== seq;
        seq = c.seq;
        const anders = setCounts(c, changed);
        if ((changed || anders) && !panel.hidden && !chatWith && !panelBusy()) render();
      } catch { await sleep(4000); }
    }
  }
  // Beim Start den eigenen Stand holen; hat diese Installation noch keinen Nickname, gleich danach fragen
  (async () => {
    await sleep(1200);
    for (let i = 0; i < 30 && !store.get("installId", null); i++) await sleep(1000); // neue Installation: Nummer wird gerade vergeben
    try { me = await api("GET", "/me"); } catch { return; }
    if (!me.nick && !document.body.classList.contains("ft-off-teilen")) askNickOnStart(); // nicht, wenn Teilen vom Team ausgeschaltet ist
  })();
  eventLoop();

  /* Erster Start: Nickname in einem eigenen Fenster abfragen (statt erst beim Öffnen von «Freunde & Teilen») */
  function askNickOnStart() {
    if (document.getElementById("nick-start")) return;
    const wrap = el("div", "modal nick-modal"); wrap.id = "nick-start";
    const box = el("div", "ask-dialog"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.appendChild(el("div", "ask-title", tr("Willkommen bei TexRay!")));
    box.appendChild(el("div", "ask-text", tr("Wähle einen Nickname. Unter diesem Namen finden dich Freunde, und er steht bei deinen Nachrichten und Kommentaren.")));
    const inp = el("input"); inp.maxLength = 20; inp.placeholder = tr("username"); inp.spellcheck = false; inp.autocomplete = "off";
    const msg = el("div", "sp-hint nick-msg", tr("3–20 Zeichen: Buchstaben, Zahlen, Punkt, Bindestrich oder Unterstrich. Gross-/Kleinschreibung wird angezeigt, zählt aber beim Prüfen nicht."));
    const later = el("button", "ghost", tr("Später"));
    const ok = el("button", "primary", tr("Speichern"));
    const actions = el("div", "wn-actions"); actions.append(later, ok);
    box.append(inp, msg, actions);
    if (me.nr) box.appendChild(el("p", "sp-hint", tr("Deine Installationsnummer: #{0}", me.nr)));
    wrap.appendChild(box);
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    const go = async () => {
      if (!inp.value.trim()) { inp.focus(); return; }
      ok.disabled = true;
      try { me = await api("POST", "/nick", { nick: inp.value.trim() }); toast(tr("Du heisst jetzt {0}", me.nick)); close(); if (!panel.hidden) render(); }
      catch (e) { msg.textContent = e.message; msg.classList.add("bad"); ok.disabled = false; inp.focus(); }
    };
    ok.onclick = go;
    later.onclick = close; // fragt beim nächsten Start wieder
    inp.onkeydown = (e) => { if (e.key === "Enter") go(); else if (e.key === "Escape") close(); };
    setTimeout(() => inp.focus(), 50);
  }
  // Beim Schliessen der App sofort als offline zeigen
  window.addEventListener("beforeunload", () => {
    const id = store.get("installId", null);
    if (id) try { fetch(API + "/bye", { method: "POST", keepalive: true, headers: { "X-TexRay-Install": id } }); } catch {}
  });

  /* ---------------- Panel ---------------- */
  function openPanel(which) { if (which) { tab = which; chatWith = null; } panel.hidden = false; peopleBtn.classList.remove("pulse"); render(); for (const f of openHooks) f(true); }
  function closePanel() { panel.hidden = true; chatWith = null; stopChatPoll(); for (const f of openHooks) f(false); }
  const openHooks = new Set();
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden && !document.querySelector(".modal:not([hidden])")) closePanel(); });

  function head(title, back) {
    const h = el("div", "sp-head");
    if (back) { const b = el("button", "sp-back", "‹"); b.title = tr("Zurück"); b.onclick = back; h.appendChild(b); }
    h.appendChild(el("div", "sp-title", title));
    const x = el("button", "sp-close", "×"); x.title = tr("Schliessen"); x.onclick = closePanel;
    h.appendChild(x);
    return h;
  }
  function errBox(e) { return el("div", "sp-err", e.message || String(e)); }

  async function render() {
    if (chatWith) return renderChat();
    panel.replaceChildren(head(tr("Freunde & Teilen")));
    const body = el("div", "sp-body");
    panel.appendChild(body);
    try { me = await api("GET", "/me"); } catch (e) { body.appendChild(errBox(e)); return; }
    if (!me.nick) return renderNick(body);
    const meRow = el("div", "sp-me");
    meRow.append(el("span", "dot on"), el("b", "", me.nick), el("span", "sp-nr", "#" + me.nr));
    const edit = el("button", "link", tr("ändern")); edit.onclick = () => renderNick(body, true);
    meRow.appendChild(edit);
    body.appendChild(meRow);
    const tabs = el("div", "sp-tabs");
    for (const [k, label, n] of [["friends", tr("Freunde"), counts.unread + counts.requests], ["shares", tr("Geteilt"), counts.newShares]]) {
      const t = el("button", "sp-tab" + (tab === k ? " on" : ""), label);
      if (n) t.appendChild(el("span", "sp-count", String(n)));
      t.onclick = () => { tab = k; render(); };
      tabs.appendChild(t);
    }
    body.appendChild(tabs);
    const box = el("div", "sp-list");
    body.appendChild(box);
    if (tab === "friends") renderFriends(box); else renderShares(box);
  }

  function renderNick(body, change) {
    body.replaceChildren();
    body.appendChild(el("p", "sp-intro", change ? tr("Neuer Nickname:") : tr("Wähle einen Nickname. Unter diesem Namen finden dich Freunde, und er steht bei deinen Nachrichten und Kommentaren.")));
    const inp = el("input", "sp-input"); inp.maxLength = 20; inp.placeholder = tr("z.B. Sonnenblume_7"); inp.value = me.nick || ""; inp.spellcheck = false;
    const msg = el("div", "sp-hint", tr("3–20 Zeichen: Buchstaben, Zahlen, Punkt, Bindestrich oder Unterstrich. Gross-/Kleinschreibung wird angezeigt, zählt aber beim Prüfen nicht."));
    const ok = el("button", "primary", tr("Speichern"));
    const go = async () => {
      ok.disabled = true;
      try { me = await api("POST", "/nick", { nick: inp.value.trim() }); toast(tr("Du heisst jetzt {0}", me.nick)); render(); }
      catch (e) { msg.textContent = e.message; msg.classList.add("bad"); ok.disabled = false; }
    };
    ok.onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") go(); };
    body.append(inp, msg, ok);
    if (me.nr) body.appendChild(el("p", "sp-hint", tr("Deine Installationsnummer: #{0}", me.nr)));
    if (change) { const c = el("button", "link", tr("Abbrechen")); c.onclick = render; body.appendChild(c); }
    inp.focus();
  }

  async function renderFriends(box) {
    const add = el("div", "sp-add");
    const inp = el("input", "sp-input"); inp.placeholder = tr("Nickname oder #Nummer"); inp.spellcheck = false;
    const b = el("button", "primary", tr("Anfrage senden"));
    const send = async () => {
      if (!inp.value.trim()) return;
      b.disabled = true;
      try { await api("POST", "/friends/request", { to: inp.value.trim() }); toast(tr("Freundesanfrage gesendet")); inp.value = ""; renderFriends(box); }
      catch (e) { toast(e.message, "err"); }
      b.disabled = false;
    };
    b.onclick = send; inp.onkeydown = (e) => { if (e.key === "Enter") send(); };
    add.append(inp, b);
    box.replaceChildren(add);
    let d;
    try { d = await api("GET", "/friends"); } catch (e) { box.appendChild(errBox(e)); return; }
    if (d.incoming.length) {
      box.appendChild(el("h4", "", tr("Anfragen")));
      for (const p of d.incoming) {
        const r = el("div", "sp-row");
        r.append(el("span", "sp-name", p.nick || "#" + p.nr), el("span", "sp-nr", "#" + p.nr));
        const yes = el("button", "mini ok", tr("Annehmen")), no = el("button", "mini", tr("Ablehnen"));
        yes.onclick = async () => { await api("POST", "/friends/answer", { nr: p.nr, accept: true }).catch((e) => toast(e.message, "err")); ping(); renderFriends(box); };
        no.onclick = async () => { await api("POST", "/friends/answer", { nr: p.nr, accept: false }).catch((e) => toast(e.message, "err")); ping(); renderFriends(box); };
        r.append(yes, no);
        box.appendChild(r);
      }
    }
    box.appendChild(el("h4", "", tr("Freunde") + (d.friends.length ? ` (${d.friends.filter((f) => f.online).length} ${tr("online")})` : "")));
    if (!d.friends.length) box.appendChild(el("p", "sp-hint", tr("Noch keine Freunde. Sende eine Anfrage mit dem Nickname oder der Installationsnummer.")));
    for (const f of d.friends) {
      const r = el("div", "sp-row friend");
      const dot = el("span", "dot" + (f.online ? " on" : "")); dot.title = f.online ? tr("online") : tr("offline");
      r.append(dot, el("span", "sp-name", f.nick || "#" + f.nr), el("span", "sp-nr", "#" + f.nr));
      if (f.unread) r.appendChild(el("span", "sp-count", String(f.unread)));
      const more = el("button", "sp-more", "⋯"); more.title = tr("Mehr");
      more.onclick = (e) => { e.stopPropagation(); friendMenu(f, more, box); };
      r.appendChild(more);
      r.onclick = () => { chatWith = f; render(); };
      box.appendChild(r);
    }
    if (d.outgoing.length) {
      box.appendChild(el("h4", "", tr("Gesendete Anfragen")));
      for (const p of d.outgoing) {
        const r = el("div", "sp-row muted");
        r.append(el("span", "sp-name", p.nick || "#" + p.nr), el("span", "sp-nr", tr("wartet …")));
        const c = el("button", "mini", tr("Zurückziehen"));
        c.onclick = async () => { await api("POST", "/friends/remove", { nr: p.nr }).catch(() => {}); renderFriends(box); };
        r.appendChild(c); box.appendChild(r);
      }
    }
    if (d.blocked.length) {
      box.appendChild(el("h4", "", tr("Blockiert")));
      for (const p of d.blocked) {
        const r = el("div", "sp-row muted");
        r.append(el("span", "sp-name", p.nick || "#" + p.nr));
        const u = el("button", "mini", tr("Freigeben"));
        u.onclick = async () => { await api("POST", "/block", { nr: p.nr, on: false }).catch(() => {}); renderFriends(box); };
        r.appendChild(u); box.appendChild(r);
      }
    }
  }
  function friendMenu(f, at, box) {
    const m = el("div", "sp-menu");
    const item = (label, fn) => { const b = el("button", "", label); b.onclick = () => { m.remove(); fn(); }; m.appendChild(b); };
    item(tr("Chat öffnen"), () => { chatWith = f; render(); });
    item(tr("Dieses Projekt teilen …"), () => openShareDialog(f.nick || "#" + f.nr));
    item(tr("Freundschaft beenden"), async () => { if (await confirmBox(tr("Freundschaft beenden?"), tr("{0} wird aus deiner Freundesliste entfernt. Euer Chat bleibt gespeichert, bis ihr wieder befreundet seid.", f.nick))) { await api("POST", "/friends/remove", { nr: f.nr }).catch(() => {}); renderFriends(box); } });
    item(tr("Blockieren"), async () => { if (await confirmBox(tr("{0} blockieren?", f.nick), tr("Ihr seid dann keine Freunde mehr. {0} kann dir keine Anfragen, Nachrichten oder Dokumente mehr schicken.", f.nick), tr("Blockieren"))) { await api("POST", "/block", { nr: f.nr, on: true }).catch(() => {}); renderFriends(box); } });
    const r = at.getBoundingClientRect();
    Object.assign(m.style, { top: r.bottom + 4 + "px", left: Math.max(8, r.right - 200) + "px" });
    document.body.appendChild(m);
    setTimeout(() => document.addEventListener("mousedown", function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener("mousedown", off); } }), 0);
  }

  /* ---------------- Chat ---------------- */
  let chatPoll = 0, chatLast = 0;
  function stopChatPoll() { chatPoll++; }
  async function renderChat() {
    const f = chatWith;
    stopChatPoll();
    const myPoll = ++chatPoll;
    panel.replaceChildren(head(f.nick || "#" + f.nr, () => { chatWith = null; stopChatPoll(); ping(); render(); }));
    const st = el("div", "chat-state", f.online ? tr("online") : tr("offline"));
    panel.appendChild(st);
    const list = el("div", "chat-list");
    const form = el("div", "chat-form");
    const inp = el("textarea", "chat-input"); inp.rows = 1; inp.placeholder = tr("Nachricht …"); inp.maxLength = 4000;
    const send = el("button", "primary", tr("Senden"));
    form.append(inp, send);
    panel.append(list, form);
    chatLast = 0;
    let readUpTo = 0, fremd = 0, gemeldet = 0; // fremd: neueste Nachricht der anderen Person, gemeldet: bis hier als gelesen gemeldet
    /* Gelesen ist eine Nachricht erst, wenn der Chat offen und das TexRay-Fenster im Vordergrund ist */
    const gelesen = async () => {
      if (myPoll !== chatPoll || panel.hidden || fremd <= gemeldet || !document.hasFocus()) return;
      const vorher = gemeldet;
      gemeldet = fremd;
      try { setCounts(await api("POST", "/chat/seen", { with: f.nr, upTo: gemeldet })); } catch { gemeldet = vorher; }
    };
    const fmt = (t) => new Date(t * 1000).toLocaleString(undefined, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    const add = (msgs) => {
      for (const m of msgs) {
        if (m.id <= chatLast) continue;
        chatLast = m.id;
        const mine = m.from === me.nr;
        if (!mine) fremd = m.id;
        const b = el("div", "chat-msg" + (mine ? " mine" : ""));
        b.dataset.id = m.id;
        b.appendChild(el("div", "chat-text", m.text));
        const zeit = el("div", "chat-time", fmt(m.t));
        if (mine) {
          const h = el("span", "chat-haken");
          h.setAttribute("role", "img");
          h.innerHTML = '<svg viewBox="0 0 17 11" aria-hidden="true"><path class="zwei" d="M1 6l3.2 3.4L11 1.6"/><path d="M5.8 7.6l1.7 1.8 7.5-7.8"/></svg>';
          zeit.appendChild(h);
        }
        b.appendChild(zeit);
        list.appendChild(b);
      }
      list.querySelectorAll(".chat-msg.mine").forEach((b) => {
        const g = +b.dataset.id <= readUpTo, h = b.querySelector(".chat-haken");
        b.classList.toggle("read", g);
        h.title = g ? tr("Gelesen") : tr("Gesendet");
        h.setAttribute("aria-label", h.title);
      });
      if (msgs.length) list.scrollTop = list.scrollHeight;
    };
    const go = async () => {
      const t = inp.value.trim();
      if (!t) return;
      send.disabled = true;
      try { await api("POST", "/chat", { to: f.nr, text: t }); inp.value = ""; inp.style.height = ""; }
      catch (e) { toast(e.message, "err"); }
      send.disabled = false; inp.focus();
    };
    send.onclick = go;
    inp.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } };
    inp.oninput = () => { inp.style.height = "auto"; inp.style.height = Math.min(120, inp.scrollHeight) + "px"; };
    inp.focus();
    let wait = false, stand = null; // stand: Ereignis-Zähler, damit zwischen zwei Abfragen nichts verloren geht
    addEventListener("focus", gelesen);
    panel.addEventListener("pointerdown", gelesen);
    try { while (myPoll === chatPoll && !panel.hidden) {
      try {
        const d = await api("GET", `/chat?with=${f.nr}&after=${chatLast}&peek=1${wait ? "&wait=1" : ""}${stand != null ? "&since=" + stand : ""}`);
        if (myPoll !== chatPoll) return;
        readUpTo = d.readUpTo || readUpTo;
        stand = d.seq ?? null;
        add(d.messages);
        gelesen();
        st.textContent = d.online ? tr("online") : tr("offline");
        st.classList.toggle("on", !!d.online);
        wait = true;
      } catch (e) {
        if (myPoll !== chatPoll) return;
        st.textContent = e.message;
        await new Promise((r) => setTimeout(r, 4000));
      }
    } } finally { removeEventListener("focus", gelesen); panel.removeEventListener("pointerdown", gelesen); }
  }

  /* ---------------- Geteilte Dokumente (Liste) ---------------- */
  async function renderShares(box) {
    box.replaceChildren();
    let d;
    try { d = await api("GET", "/shares"); } catch (e) { box.appendChild(errBox(e)); return; }
    box.appendChild(el("h4", "", tr("Mit mir geteilt")));
    if (!d.received.length) box.appendChild(el("p", "sp-hint", tr("Noch nichts. Wenn dir jemand ein Dokument freigibt, erscheint es hier.")));
    for (const s of d.received) {
      const r = el("div", "sp-share" + (s.new ? " new" : ""));
      const t = el("div", "sp-stitle", s.title);
      if (s.new) t.appendChild(el("span", "sp-new", tr("neu")));
      const sub = el("div", "sp-sub");
      sub.append(el("span", "dot" + (s.ownerOnline ? " on" : "")), el("span", "", tr("von {0}", s.owner.nick || "#" + s.owner.nr)), el("span", "sp-role", roleLabel(s.role)));
      const acts = el("div", "sp-acts");
      const open = el("button", "primary mini", tr("Öffnen")); open.onclick = () => openReceived(s);
      const leave = el("button", "mini", tr("Entfernen"));
      leave.onclick = async () => {
        if (!(await confirmBox(tr("Freigabe entfernen?"), tr("«{0}» verschwindet aus deiner Liste. Eine lokale Kopie auf deinem Computer bleibt erhalten, wird aber nicht mehr abgeglichen.", s.title)))) return;
        await api("POST", `/shares/${s.sid}/members/remove`, {}).catch((e) => toast(e.message, "err"));
        unlinkSid(s.sid); renderShares(box); ping();
      };
      acts.append(open, leave);
      r.append(t, sub, acts);
      box.appendChild(r);
    }
    box.appendChild(el("h4", "", tr("Von mir geteilt")));
    if (!d.own.length) box.appendChild(el("p", "sp-hint", tr("Öffne ein Projekt und klicke oben auf «Teilen».")));
    for (const s of d.own) {
      const r = el("div", "sp-share");
      r.appendChild(el("div", "sp-stitle", s.title));
      const sub = el("div", "sp-sub");
      sub.textContent = s.members.length ? s.members.map((m) => `${m.nick || "#" + m.nr} (${roleLabel(m.role)})`).join(", ") : tr("noch mit niemandem");
      const acts = el("div", "sp-acts");
      const open = el("button", "primary mini", tr("Öffnen")); open.onclick = () => openOwn(s);
      const del = el("button", "mini danger", tr("Nicht mehr teilen"));
      del.onclick = async () => {
        if (!(await confirmBox(tr("Nicht mehr teilen?"), tr("«{0}» wird vom Server gelöscht. Alle Personen verlieren den Zugriff; dein Projekt auf diesem Computer bleibt.", s.title), tr("Nicht mehr teilen")))) return;
        await api("DELETE", `/shares/${s.sid}`).catch((e) => toast(e.message, "err"));
        unlinkSid(s.sid); renderShares(box); updatePill();
      };
      acts.append(open, del);
      r.append(sub, acts);
      box.appendChild(r);
    }
  }

  /* ---------------- Verknüpfung Projekt ↔ Freigabe ---------------- */
  const links = () => store.get("shareLinks", {});
  const key = (p) => (p || "").replace(/\//g, "\\").toLowerCase();
  function linkOf(projectPath) { return projectPath ? links()[key(projectPath)] || null : null; }
  function setLink(projectPath, v) { const l = links(); if (v) l[key(projectPath)] = { ...v, path: projectPath }; else delete l[key(projectPath)]; store.set("shareLinks", l); }
  function unlinkSid(sid) {
    const l = links();
    for (const k of Object.keys(l)) if (l[k].sid === sid) delete l[k];
    store.set("shareLinks", l);
    if (session && session.sid === sid) stopSession();
  }
  const project = () => ctx.getProject();
  const relOf = (path) => { const p = project(); return p && path ? path.slice(p.path.length + 1).replace(/\\/g, "/") : null; };

  /* ---------------- Teilen-Dialog ---------------- */
  let dlg = null;
  async function openShareDialog(prefill) {
    if (!invoke) return;
    const p = project();
    if (!p) { toast(tr("Nur Dateien in TexRay-Projekten können geteilt werden"), "err"); return; }
    if (!me.nick) { openPanel(); toast(tr("Wähle zuerst einen Nickname")); return; }
    dlg && dlg.remove();
    dlg = el("div", "modal share-modal");
    const card = el("div", "modal-card");
    dlg.appendChild(card);
    document.body.appendChild(dlg);
    dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) dlg.remove(); });
    const link = linkOf(p.path);
    card.appendChild(el("div", "ds-title", link && link.role !== "owner" ? tr("Geteiltes Dokument") : tr("«{0}» teilen", p.name)));
    if (link && link.role !== "owner") {
      let info;
      try { info = await api("GET", `/shares/${link.sid}`); } catch (e) { card.appendChild(errBox(e)); return closeBtn(card); }
      card.appendChild(el("p", "sp-hint", tr("Geteilt von {0}. Deine Rechte: {1}.", info.owner.nick, roleLabel(info.role))));
      card.appendChild(el("p", "sp-hint", tr("Änderungen werden automatisch abgeglichen, solange du online bist.")));
      return closeBtn(card);
    }
    const row = el("div", "sh-add");
    const who = el("input", "sp-input"); who.placeholder = tr("Nickname oder #Nummer"); who.value = prefill || ""; who.spellcheck = false;
    const role = el("select", "sp-input");
    for (const r of ROLES) role.appendChild(new Option(roleLabel(r), r));
    role.value = "edit";
    const go = el("button", "primary", link ? tr("Hinzufügen") : tr("Teilen"));
    row.append(who, role, go);
    card.appendChild(row);
    const note = el("p", "sp-hint", link ? tr("Alle Dateien des Projekts (Text, Bilder, .bib) liegen auf dem TexRay-Server und werden abgeglichen.") : tr("Das ganze Projekt (Text, Bilder, .bib) wird auf den TexRay-Server geladen. Wer «Bearbeiten» darf, kann gleichzeitig mit dir schreiben."));
    card.appendChild(note);
    const members = el("div", "sh-members");
    card.appendChild(members);
    const showMembers = async () => {
      const l = linkOf(p.path);
      if (!l) return;
      let info;
      try { info = await api("GET", `/shares/${l.sid}`); } catch (e) { members.replaceChildren(errBox(e)); return; }
      members.replaceChildren(el("h4", "", tr("Personen mit Zugriff")));
      if (!info.members.length) members.appendChild(el("p", "sp-hint", tr("Noch niemand.")));
      for (const m of info.members) {
        const r = el("div", "sp-row");
        r.append(el("span", "dot" + (m.online ? " on" : "")), el("span", "sp-name", m.nick || "#" + m.nr));
        const sel = el("select", "mini");
        for (const x of ROLES) sel.appendChild(new Option(roleLabel(x), x));
        sel.value = m.role;
        sel.onchange = () => api("POST", `/shares/${l.sid}/members`, { to: "#" + m.nr, role: sel.value }).then(() => toast(tr("Rechte geändert"))).catch((e) => toast(e.message, "err"));
        const rm = el("button", "mini", tr("Entfernen"));
        rm.onclick = async () => { await api("POST", `/shares/${l.sid}/members/remove`, { nr: m.nr }).catch((e) => toast(e.message, "err")); showMembers(); };
        r.append(sel, rm);
        members.appendChild(r);
      }
      const stop = el("button", "link danger", tr("Nicht mehr teilen"));
      stop.onclick = async () => {
        if (!(await confirmBox(tr("Nicht mehr teilen?"), tr("«{0}» wird vom Server gelöscht. Alle Personen verlieren den Zugriff; dein Projekt auf diesem Computer bleibt.", p.name), tr("Nicht mehr teilen")))) return;
        await api("DELETE", `/shares/${l.sid}`).catch((e) => toast(e.message, "err"));
        unlinkSid(l.sid); updatePill(); dlg.remove();
      };
      members.appendChild(stop);
    };
    go.onclick = async () => {
      const to = who.value.trim();
      if (!to) { who.focus(); return; }
      go.disabled = true; go.textContent = tr("Wird hochgeladen …");
      try {
        let l = linkOf(p.path);
        if (!l) {
          const sid = await uploadProject(p, to, role.value);
          setLink(p.path, { sid, role: "owner", title: p.name });
          await startSessionForCurrent();
          toast(tr("Geteilt mit {0}", to));
        } else {
          await api("POST", `/shares/${l.sid}/members`, { to, role: role.value });
          toast(tr("{0} hat jetzt Zugriff", to));
        }
        who.value = "";
        note.textContent = tr("Alle Dateien des Projekts (Text, Bilder, .bib) liegen auf dem TexRay-Server und werden abgeglichen.");
        await showMembers();
      } catch (e) { toast(e.message, "err"); }
      go.disabled = false; go.textContent = linkOf(p.path) ? tr("Hinzufügen") : tr("Teilen");
    };
    who.onkeydown = (e) => { if (e.key === "Enter") go.click(); };
    showMembers();
    closeBtn(card);
    who.focus();
  }
  function closeBtn(card) { const b = el("button", "ghost sh-close", tr("Schliessen")); b.onclick = () => dlg.remove(); card.appendChild(b); }

  /* Projekt hochladen: Text so, wie der Editor ihn zeigt (Hauptdatei: Inhalt + Einstellungen getrennt), Bilder als Base64 */
  async function uploadProject(p, to, role) {
    await ctx.flushSave();
    const files = await invoke("read_project_files", { project: p.path });
    const mainRel = relOf(p.main);
    const out = files.map((f) => {
      if (f.text == null) return { path: f.rel, data: f.data };
      const t = f.text.replace(/\r\n/g, "\n");
      if (f.rel === mainRel) { const parsed = ctx.parseTex(t); return { path: f.rel, text: parsed.body, meta: ctx.metaFrom(parsed.meta) }; }
      return { path: f.rel, text: ctx.spaceToBlanks(t) };
    });
    const r = await api("POST", "/shares", { title: p.name, main: mainRel, files: out, to, role });
    store.set(fileKey(r.sid), Object.fromEntries(files.filter((f) => f.text == null).map((f) => [f.rel, 1])));
    return r.sid;
  }
  const fileKey = (sid) => "shareFiles:" + sid;

  /* Erhaltene Freigabe öffnen: beim ersten Mal als Projekt auf diesem Computer anlegen */
  async function openReceived(s) {
    try {
      const existing = Object.values(links()).find((l) => l.sid === s.sid);
      if (existing) {
        const list = await invoke("list_projects").catch(() => []);
        const pr = list.find((x) => key(x.path) === key(existing.path));
        if (pr && pr.main) { setLink(pr.path, { ...existing, role: s.role }); closePanel(); await ctx.openPath(pr.main); return; }
        unlinkSid(s.sid);
      }
      toast(tr("Dokument wird geladen …"));
      const info = await api("GET", `/shares/${s.sid}`);
      const name = `${info.title} (${info.owner.nick || "#" + info.owner.nr})`;
      const pr = await invoke("create_project", { name, content: "\\documentclass{article}\n\\begin{document}\n\\end{document}\n", bib: "" });
      const known = {};
      for (const f of info.files) {
        const d = await api("GET", `/shares/${s.sid}/file?path=${encodeURIComponent(f.path)}`);
        if (d.data != null) { await invoke("write_shared_file", { project: pr.path, rel: f.path, text: null, data: d.data }); known[f.path] = f.rev; }
        else if (f.path === info.main) await invoke("write_shared_file", { project: pr.path, rel: f.path, text: "\\documentclass{article}\n\\begin{document}\n" + ctx.diskText(d.text) + "\n\\end{document}\n", data: null });
        else await invoke("write_shared_file", { project: pr.path, rel: f.path, text: ctx.diskText(d.text), data: null });
      }
      store.set(fileKey(s.sid), known);
      const mainPath = pr.path + "\\" + info.main.replace(/\//g, "\\");
      if (info.main !== "main.tex") await invoke("set_main", { project: pr.path, path: mainPath }).catch(() => {});
      setLink(pr.path, { sid: s.sid, role: info.role, title: info.title });
      closePanel();
      await ctx.openPath(mainPath);
      ctx.refreshProjects();
    } catch (e) { toast(e.message || String(e), "err"); }
  }
  async function openOwn(s) {
    const l = Object.values(links()).find((x) => x.sid === s.sid);
    if (!l) { toast(tr("Dieses Projekt ist auf diesem Computer nicht verknüpft"), "err"); return; }
    const list = await invoke("list_projects").catch(() => []);
    const pr = list.find((x) => key(x.path) === key(l.path));
    if (!pr || !pr.main) { toast(tr("Das Projekt wurde auf diesem Computer nicht gefunden"), "err"); return; }
    closePanel();
    await ctx.openPath(pr.main);
  }

  /* ================================================================ */
  /* Gemeinsames Bearbeiten der geöffneten Datei                       */
  /* ================================================================ */
  const comp = new Compartment();
  const setRemote = StateEffect.define(); // Cursor der anderen
  const setComments = StateEffect.define();
  class Caret extends WidgetType {
    constructor(p) { super(); this.p = p; }
    eq(o) { return o.p.nr === this.p.nr && o.p.nick === this.p.nick; }
    toDOM() {
      const s = el("span", "rc-caret"); s.style.setProperty("--c", colorOf(this.p.nr));
      s.appendChild(el("span", "rc-name", this.p.nick || "#" + this.p.nr));
      return s;
    }
    ignoreEvent() { return true; }
  }
  const remoteField = StateField.define({
    create: () => Decoration.none,
    update(v, t) {
      v = v.map(t.changes);
      for (const e of t.effects) if (e.is(setRemote)) {
        const len = t.state.doc.length, ds = [];
        for (const p of e.value) {
          const h = Math.min(len, Math.max(0, p.head)), a = Math.min(len, Math.max(0, p.anchor));
          if (a !== h) ds.push(Decoration.mark({ class: "rc-sel", attributes: { style: `--c:${colorOf(p.nr)}` } }).range(Math.min(a, h), Math.max(a, h)));
          ds.push(Decoration.widget({ widget: new Caret(p), side: 1 }).range(h));
        }
        v = Decoration.set(ds, true);
      }
      return v;
    },
    provide: (f) => EditorView.decorations.from(f),
  });
  const istVorschlag = (c) => typeof c.neu === "string";
  /* Vorgeschlagener neuer Text, grün hinter der Stelle */
  class Einfuegung extends WidgetType {
    constructor(c, on) { super(); this.id = c.id; this.neu = c.neu; this.on = on; }
    eq(o) { return o.id === this.id && o.neu === this.neu && o.on === this.on; }
    toDOM() {
      const x = el("span", "cm-sug-ins" + (this.on ? " on" : ""), this.neu.replace(/\n/g, " ⏎ "));
      x.dataset.cmt = String(this.id);
      return x;
    }
    ignoreEvent() { return false; }
  }
  const commentField = StateField.define({
    create: () => Decoration.none,
    update(v, t) {
      v = v.map(t.changes);
      for (const e of t.effects) if (e.is(setComments)) {
        const len = t.state.doc.length;
        const ds = [];
        for (const c of e.value) {
          const a = Math.min(len, c.from), b = Math.min(len, c.to), an = c.id === activeComment ? " on" : "";
          if (b > a) ds.push(Decoration.mark({ class: (istVorschlag(c) ? "cm-sug-del" : "cm-cmt") + an, attributes: { "data-cmt": String(c.id) } }).range(a, b));
          if (istVorschlag(c) && c.neu) ds.push(Decoration.widget({ widget: new Einfuegung(c, !!an), side: 1 }).range(b));
        }
        v = Decoration.set(ds, true);
      }
      return v;
    },
    provide: (f) => EditorView.decorations.from(f),
  });
  view.dispatch({ effects: StateEffect.appendConfig.of([comp.of([]), remoteField, commentField]) });

  let session = null; // { sid, rel, role, main, rev, token, ... }
  let token = 0;
  ctx.setDocHooks(() => stopSession(), () => startSessionForCurrent());

  function readOnlyExt(role) {
    if (role === "edit" || role === "owner") return [];
    return [EditorState.readOnly.of(true), EditorState.transactionFilter.of((t) => (t.docChanged && !t.annotation(remote) ? [] : t))];
  }
  async function startSessionForCurrent() {
    const desk = ctx.getDesk();
    const p = project();
    const l = p && linkOf(p.path);
    if (!l || !desk.path) { stopSession(); updatePill(); return; }
    await startSession(l, p, relOf(desk.path));
  }
  function stopSession() {
    token++;
    if (!session) return;
    session = null;
    view.dispatch({ effects: [comp.reconfigure([]), setRemote.of([]), setComments.of([])] });
    document.body.classList.remove("share-ro");
    renderComments([]);
  }
  async function startSession(l, p, rel) {
    stopSession();
    const my = ++token;
    let d, info;
    try {
      info = await api("GET", `/shares/${l.sid}`);
      d = await api("GET", `/shares/${l.sid}/doc?path=${encodeURIComponent(rel)}`);
    } catch (e) {
      if (e.status === 403 || e.status === 404) { toast(tr("Dieses Dokument ist nicht mehr geteilt – es bleibt als normale Kopie auf deinem Computer"), "err"); setLink(p.path, null); updatePill(); return; }
      if (e.status === 404) return; // Datei (noch) nicht auf dem Server
      updatePill(tr("offline")); toast(tr("Geteiltes Dokument: {0} – du arbeitest offline weiter, es wird später abgeglichen", e.message)); return;
    }
    if (my !== token) return;
    const role = info.role;
    if (role !== l.role) setLink(p.path, { ...l, role });
    // Was lokal ohne Verbindung geändert wurde, nicht verlieren
    const local = view.state.doc.toString();
    const lsKey = `shareSync:${l.sid}:${rel}`, last = store.get(lsKey, null);
    let pending = null;
    if (local !== d.text) {
      if (last && local === last.t) pending = null; // lokal unverändert → Stand vom Server
      else if (last && last.v === d.version && (role === "edit" || role === "owner")) pending = local; // nur lokal geändert → hochladen
      else if (local.trim() && last) {
        const name = rel.replace(/(\.[^./]+)?$/, "-lokale-Kopie$1");
        await invoke("write_shared_file", { project: p.path, rel: name, text: ctx.diskText(local), data: null }).catch(() => {});
        toast(tr("Deine Änderungen ohne Verbindung wurden als «{0}» gesichert, weil andere inzwischen auch geändert haben", name));
      }
    }
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: d.text },
      annotations: [remote.of(true), Transaction.addToHistory.of(false)],
    });
    // Erst danach, in einem eigenen Schritt: sonst zählt das Laden oben als eigene Änderung und wird als Ersetzung des ganzen
    // Dokuments an alle verschickt (Kommentare verlieren dabei ihre Stelle)
    view.dispatch({
      effects: comp.reconfigure([collab({ startVersion: d.version, clientID: `${me.nr}-${Math.random().toString(36).slice(2, 8)}` }), readOnlyExt(role), pushPlugin]),
    });
    ctx.verlaufLeeren();
    session = { sid: l.sid, rel, role, main: info.main, rev: -1, token: my, project: p.path, metaJSON: null, files: store.get(fileKey(l.sid), {}), pushing: false, owner: info.owner };
    document.body.classList.toggle("share-ro", role === "view" || role === "comment");
    if (d.meta && rel === info.main) applyMeta(d.meta);
    session.metaJSON = JSON.stringify(ctx.metaFrom(ctx.getMeta()));
    if (pending != null) {
      const a = d.text, b = pending;
      let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
      let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
      view.dispatch({ changes: { from: s, to: a.length - e, insert: b.slice(s, b.length - e) } });
      toast(tr("Deine Änderungen ohne Verbindung werden hochgeladen"));
    }
    updatePill();
    pullLoop(my);
    loadComments();
  }
  function applyMeta(m) {
    const cur = JSON.stringify(ctx.metaFrom(ctx.getMeta()));
    if (cur === JSON.stringify(m)) return;
    ctx.setMeta(m);
    if (session) session.metaJSON = JSON.stringify(m);
  }

  /* Eigene Änderungen schicken (kurz gebündelt) */
  let pushTimer = 0;
  const pushPlugin = ViewPlugin.fromClass(class {
    update(u) {
      if (!session) return;
      if (u.docChanged && u.transactions.some((t) => !t.annotation(remote))) { clearTimeout(pushTimer); pushTimer = setTimeout(push, 120); }
      if (u.selectionSet || u.docChanged) schedulePresence();
    }
  });
  async function push() {
    const s = session;
    if (!s || s.pushing || !(s.role === "edit" || s.role === "owner")) return;
    const ups = sendableUpdates(view.state);
    if (!ups.length) return;
    s.pushing = true;
    try {
      const r = await api("POST", `/shares/${s.sid}/push`, { path: s.rel, version: getSyncedVersion(view.state), updates: ups.map((u) => ({ clientID: u.clientID, changes: u.changes.toJSON() })) });
      if (r.ok) s.offline = false;
      updatePill();
    } catch (e) { s.offline = !!e.offline; updatePill(); }
    s.pushing = false;
    // Abgelehnt (andere waren schneller) oder in der Zwischenzeit neu getippt: nach dem nächsten Abholen erneut
    if (sendableUpdates(view.state).length) { clearTimeout(pushTimer); pushTimer = setTimeout(push, session && session.offline ? 3000 : 400); }
  }
  /* Einstellungen der Hauptdatei (Titel, Pakete, Seite …) abgleichen */
  setInterval(() => {
    const s = session;
    if (!s || !(s.role === "edit" || s.role === "owner")) return;
    const j = JSON.stringify(ctx.metaFrom(ctx.getMeta()));
    if (s.metaJSON && j !== s.metaJSON) { s.metaJSON = j; api("POST", `/shares/${s.sid}/meta`, { path: s.main, meta: JSON.parse(j) }).catch(() => {}); }
  }, 1500);
  let presTimer = 0;
  function schedulePresence() {
    if (presTimer) return;
    presTimer = setTimeout(() => {
      presTimer = 0;
      const s = session; if (!s) return;
      const sel = view.state.selection.main;
      api("POST", `/shares/${s.sid}/presence`, { path: s.rel, head: sel.head, anchor: sel.anchor }).catch(() => {});
    }, 700);
  }

  /* Änderungen der anderen abholen (lange Abfrage: der Server antwortet, sobald es etwas Neues gibt) */
  async function pullLoop(my) {
    let fails = 0, lastSave = 0;
    while (session && session.token === my) {
      const s = session;
      try {
        const r = await api("GET", `/shares/${s.sid}/pull?path=${encodeURIComponent(s.rel)}&version=${getSyncedVersion(view.state)}&rev=${s.rev}&wait=1`);
        if (!session || session.token !== my) return;
        fails = 0; if (s.offline) { s.offline = false; updatePill(); }
        if (r.reset) { stopSession(); return startSessionForCurrent(); }
        if (r.updates.length) {
          view.dispatch(receiveUpdates(view.state, r.updates.map((u) => ({ changes: ChangeSet.fromJSON(u.changes), clientID: u.clientID }))), { annotations: remote.of(true) });
          if (sendableUpdates(view.state).length) push();
        }
        if (r.rev !== s.rev) {
          s.rev = r.rev;
          if (r.meta && s.main) applyMeta(r.meta);
          if (r.presence) {
            const here = r.presence.filter((p) => p.path === s.rel);
            view.dispatch({ effects: setRemote.of(here) });
            s.present = r.presence;
          }
          if (r.files) syncFiles(r.files);
          loadComments();
          updatePill();
        }
        // Zuletzt abgeglichenen Stand merken (für Änderungen ohne Verbindung)
        if (!sendableUpdates(view.state).length && Date.now() - lastSave > 3000) {
          lastSave = Date.now();
          try { store.set(`shareSync:${s.sid}:${s.rel}`, { v: getSyncedVersion(view.state), t: view.state.doc.toString() }); } catch {}
        }
      } catch (e) {
        if (!session || session.token !== my) return;
        if (e.status === 403 || e.status === 404) { toast(tr("Dieses Dokument ist nicht mehr geteilt – es bleibt als normale Kopie auf deinem Computer"), "err"); setLink(s.project, null); stopSession(); updatePill(); return; }
        s.offline = true; updatePill();
        await new Promise((res) => setTimeout(res, Math.min(15000, 2000 * ++fails)));
      }
    }
  }
  /* Bilder & Co., die andere hinzugefügt haben, herunterladen */
  async function syncFiles(list) {
    const s = session; if (!s) return;
    let changed = false;
    for (const f of list) {
      if (f.kind !== "bin" || s.files[f.path] === f.rev) continue;
      try {
        const d = await api("GET", `/shares/${s.sid}/file?path=${encodeURIComponent(f.path)}`);
        await invoke("write_shared_file", { project: s.project, rel: f.path, text: null, data: d.data });
        s.files[f.path] = f.rev; changed = true;
      } catch {}
    }
    for (const f of list) if (f.kind === "text" && !(f.path in s.files)) {
      // neue Textdatei eines anderen: lokal anlegen
      try {
        const d = await api("GET", `/shares/${s.sid}/file?path=${encodeURIComponent(f.path)}`);
        await invoke("write_shared_file", { project: s.project, rel: f.path, text: ctx.diskText(d.text), data: null });
        s.files[f.path] = f.rev; changed = true;
      } catch {}
    }
    if (changed) { store.set(fileKey(s.sid), s.files); ctx.refreshProjects(); ctx.reloadImages(); }
  }
  /* Bild ins geteilte Projekt aufgenommen (Explorer/Einfügen) → auch hochladen */
  ctx.setImageHook(async (name, dataUrl) => {
    const s = session;
    if (!s || !(s.role === "edit" || s.role === "owner") || !dataUrl) return;
    const rel = (s.rel.includes("/") ? s.rel.replace(/[^/]+$/, "") : "") + name;
    try { await api("POST", `/shares/${s.sid}/file`, { path: rel, data: String(dataUrl).split(",")[1] }); s.files[rel] = (s.files[rel] || 0) + 1; store.set(fileKey(s.sid), s.files); } catch (e) { toast(e.message, "err"); }
  });

  /* ---------------- Anzeige: wer ist da ---------------- */
  function updatePill(extra) {
    const s = session;
    pill.hidden = !s;
    shareBtn.hidden = !!(s && s.role !== "owner");
    if (!s) return;
    const others = (s.present || []);
    pill.replaceChildren();
    pill.appendChild(el("span", "dot" + (s.offline ? "" : " on")));
    pill.appendChild(el("span", "", s.offline ? tr("Geteilt · offline") : s.role === "owner" ? tr("Geteilt") : roleLabel(s.role)));
    const av = el("span", "share-avatars");
    for (const p of others.slice(0, 4)) { const a = el("span", "share-av", (p.nick || "?").slice(0, 1).toUpperCase()); a.style.background = colorOf(p.nr); a.title = (p.nick || "#" + p.nr) + (p.path !== s.rel ? " – " + p.path : ""); av.appendChild(a); }
    if (others.length) pill.appendChild(av);
    pill.title = s.role === "owner" ? tr("Personen verwalten") : tr("Geteilt von {0} – deine Rechte: {1}", s.owner && s.owner.nick, roleLabel(s.role));
  }

  /* ---------------- Kommentare und Änderungsvorschläge ---------------- */
  let comments = [], activeComment = null, kann = [];
  const side = document.querySelector(".side");
  const sec = el("section", "cmt-sec");
  sec.hidden = true;
  const cmtHead = el("h3", "", tr("Kommentare"));
  const addCmt = el("button", "link cmt-add", tr("+ Kommentar"));
  addCmt.title = tr("Text markieren, dann hier kommentieren");
  const addSug = el("button", "link cmt-add", tr("+ Vorschlag"));
  addSug.title = tr("Text markieren und eine Änderung vorschlagen. Ohne Markierung: Text an der Stelle des Cursors einfügen.");
  const addRow = el("div", "cmt-addrow"); addRow.append(addCmt, addSug);
  const sugAll = el("div", "cmt-all");
  const cmtList = el("ul", "cmt-list");
  sec.append(cmtHead, addRow, sugAll, cmtList);
  side.insertBefore(sec, side.querySelector("#reset-sample"));
  const schrieb = (s) => s.role === "edit" || s.role === "owner";
  const kurz = (t, n = 80) => (t.length > n ? t.slice(0, n) + " …" : t);

  /* Markierte Stelle, die mitwandert, während ein Fenster offen ist und andere weiterschreiben */
  const stellen = new Set();
  view.dispatch({ effects: StateEffect.appendConfig.of(EditorView.updateListener.of((u) => {
    if (u.docChanged) for (const x of stellen) { x.from = u.changes.mapPos(x.from, x.from === x.to ? -1 : 1); x.to = Math.max(x.from, u.changes.mapPos(x.to, -1)); }
  })) });
  function merken() { const r = view.state.selection.main, x = { from: r.from, to: r.to }; stellen.add(x); return x; }
  /* Zuerst eigene Änderungen hochladen: die Position gilt für den Stand auf dem Server */
  async function senden(s, x, daten, pfad = "/comments") {
    for (let i = 0; i < 25 && sendableUpdates(view.state).length; i++) { push(); await sleep(120); if (session !== s) return; }
    if (sendableUpdates(view.state).length) throw new Error(tr("Keine Verbindung zum TexRay-Server"));
    await api("POST", `/shares/${s.sid}${pfad}`, { path: s.rel, from: x.from, to: x.to, version: getSyncedVersion(view.state), ...daten });
  }
  const aendern = (s, c, daten) => api("POST", `/shares/${s.sid}/comments/${c.id}`, daten).catch((er) => toast(er.message, "err")).then(() => loadComments());

  /* Fenster für einen Vorschlag: neuer Text (mehrzeilig) und eine Begründung */
  function frageVorschlag(titel, alt, neu, notiz) {
    return new Promise((resolve) => {
      const wrap = el("div", "modal sug-modal"), box = el("div", "ask-dialog");
      box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", titel);
      box.appendChild(el("div", "ask-title", titel));
      if (alt) { box.appendChild(el("div", "sug-lab", tr("Bisher"))); box.appendChild(el("div", "sug-alt", alt)); }
      const feld = (label, wert, zeilen, ph) => {
        const l = el("label", "sug-lab", label), t = document.createElement("textarea");
        t.value = wert; t.rows = zeilen; t.spellcheck = false; if (ph) t.placeholder = ph;
        l.appendChild(t); box.appendChild(l); return t;
      };
      const a = feld(alt ? tr("Neu") : tr("Text einfügen"), neu, Math.min(8, Math.max(3, Math.ceil(neu.length / 45))), alt ? tr("Leer lassen = Text löschen") : "");
      const b = feld(tr("Begründung (freiwillig)"), notiz, 2);
      const acts = el("div", "wn-actions"), ab = el("button", "ghost", tr("Abbrechen")), ok = el("button", "primary", tr("Vorschlagen"));
      acts.append(ab, ok); box.appendChild(acts); wrap.appendChild(box); document.body.appendChild(wrap);
      const pruef = () => { ok.disabled = a.value === alt; };
      a.oninput = pruef; pruef();
      const ende = (x) => { wrap.remove(); resolve(x); view.focus(); };
      ab.onclick = () => ende(null);
      ok.onclick = () => ende({ neu: a.value, text: b.value.trim() });
      wrap.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); ende(null); }
        else if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !ok.disabled) { e.preventDefault(); ok.click(); }
      });
      setTimeout(() => { a.focus(); a.select(); }, 0);
    });
  }

  addCmt.onclick = async () => {
    const s = session; if (!s) return;
    if (view.state.selection.main.empty) { toast(tr("Markiere zuerst den Text, den du kommentieren möchtest")); return; }
    const x = merken();
    try {
      const text = await askText(tr("Kommentar"), "«" + kurz(view.state.sliceDoc(x.from, x.to)) + "»", "");
      if (!text || session !== s) return;
      await senden(s, x, { text }); loadComments();
    } catch (e) { toast(e.message, "err"); } finally { stellen.delete(x); }
  };
  addSug.onclick = async () => {
    const s = session; if (!s) return;
    const x = merken();
    try {
      const alt = view.state.sliceDoc(x.from, x.to);
      const r = await frageVorschlag(tr("Änderung vorschlagen"), alt, alt, "");
      if (!r || session !== s) return;
      if (view.state.sliceDoc(x.from, x.to) !== alt) throw new Error(tr("Der Text an dieser Stelle wurde inzwischen geändert"));
      await senden(s, x, { ...r, alt }); loadComments();
    } catch (e) { toast(e.message, "err"); } finally { stellen.delete(x); }
  };
  async function entscheiden(list, annehmen) {
    const s = session; if (!s || !list.length) return;
    if (list.length > 1 && !(await confirmBox(annehmen ? tr("Alle Vorschläge annehmen") : tr("Alle Vorschläge ablehnen"), annehmen ? tr("{0} Vorschläge werden in den Text übernommen.", list.length) : tr("{0} Vorschläge werden abgelehnt. Der Text bleibt, wie er ist.", list.length), annehmen ? tr("Alle annehmen") : tr("Alle ablehnen")))) return;
    if (session !== s) return;
    try {
      for (let i = 0; i < 25 && sendableUpdates(view.state).length; i++) { push(); await sleep(120); }
      const r = await api("POST", `/shares/${s.sid}/suggestions`, { annehmen, ids: list.map((c) => c.id) });
      if (r.konflikte.length) toast(list.length === 1 ? tr("Der Text an dieser Stelle wurde inzwischen geändert. Übernimm den Vorschlag von Hand oder lehne ihn ab.") : r.konflikte.length === 1 ? tr("Ein Vorschlag konnte nicht übernommen werden, weil der Text dort inzwischen geändert wurde") : tr("{0} Vorschläge konnten nicht übernommen werden, weil der Text dort inzwischen geändert wurde", r.konflikte.length), "err");
    } catch (e) { toast(e.message, "err"); }
    loadComments();
  }
  async function loadComments() {
    const s = session; if (!s) return;
    try { const d = await api("GET", `/shares/${s.sid}/comments`); if (session === s) { comments = d.comments; kann = d.kann || []; renderComments(comments); } } catch {}
  }
  /* Hat der Kommentar seine Textstelle verloren (Text gelöscht)? */
  const verloren = (c) => !istVorschlag(c) && c.from >= c.to;
  function renderComments(list) {
    const s = session;
    sec.hidden = !s;
    if (!s) { view.dispatch({ effects: setComments.of([]) }); return; }
    const neuerServer = kann.includes("vorschlag");
    addCmt.hidden = s.role === "view";
    addSug.hidden = s.role === "view" || !neuerServer;
    // Reihenfolge wie im Text; was keine Stelle mehr hat, kommt ans Ende (dort in der Reihenfolge der Erstellung)
    const here = list.filter((c) => c.path === s.rel && !c.parent)
      .sort((a, b) => verloren(a) - verloren(b) || (verloren(a) ? a.id - b.id : a.from - b.from || a.to - b.to || a.id - b.id));
    view.dispatch({ effects: setComments.of(here.filter((c) => !c.resolved)) });
    const offen = here.filter((c) => istVorschlag(c) && c.status === "offen");
    cmtHead.textContent = here.some(istVorschlag) ? tr("Kommentare und Vorschläge") : tr("Kommentare");
    sugAll.replaceChildren(); sugAll.hidden = !(schrieb(s) && offen.length > 1);
    if (!sugAll.hidden) {
      const ja = el("button", "link", tr("Alle annehmen")), nein = el("button", "link danger", tr("Alle ablehnen"));
      ja.onclick = () => entscheiden(offen, true); nein.onclick = () => entscheiden(offen, false);
      sugAll.append(el("span", "", tr("{0} Vorschläge", offen.length)), ja, nein);
    }
    const oben = cmtList.scrollTop;
    cmtList.replaceChildren();
    if (!here.length) cmtList.appendChild(el("li", "cmt-empty", s.role === "view" ? tr("Keine Kommentare") : tr("Text markieren und «+ Kommentar» klicken")));
    const knopf = (acts, text, f, cls = "") => { const b = el("button", "link " + cls, text); b.onclick = (e) => { e.stopPropagation(); f(); }; acts.appendChild(b); return b; };
    let trenner = false;
    for (const c of here) {
      if (verloren(c) && !trenner) { trenner = true; cmtList.appendChild(el("li", "cmt-sep", tr("Ohne Textstelle"))); }
      const vs = istVorschlag(c), meins = c.author.nr === me.nr;
      const li = el("li", "cmt" + (vs ? " sug" : "") + (c.resolved ? " resolved" : "") + (c.id === activeComment ? " on" : ""));
      const h = el("div", "cmt-h");
      const who = el("b", "", c.author.nick || "#" + c.author.nr); who.style.color = colorOf(c.author.nr);
      h.append(who, el("span", "cmt-t", new Date(c.t * 1000).toLocaleDateString() + (c.edited ? " · " + tr("bearbeitet") : "")));
      li.append(h);
      if (vs) {
        const d = el("div", "sug-diff");
        if (c.alt) d.appendChild(el("del", "", kurz(c.alt, 300)));
        if (c.alt && c.neu) d.appendChild(document.createTextNode(" "));
        if (c.neu) d.appendChild(el("ins", "", kurz(c.neu, 300)));
        li.appendChild(d);
        if (c.status !== "offen") li.appendChild(el("div", "sug-status " + (c.status === "angenommen" ? "ja" : "nein"), c.status === "angenommen" ? tr("Angenommen") : tr("Abgelehnt")));
      }
      if (c.text) li.append(el("div", "cmt-text", c.text));
      for (const r of list.filter((x) => x.parent === c.id)) {
        const rr = el("div", "cmt-reply"); const rw = el("b", "", (r.author.nick || "#" + r.author.nr) + ": "); rw.style.color = colorOf(r.author.nr);
        rr.append(rw, document.createTextNode(r.text + (r.edited ? " (" + tr("bearbeitet") + ")" : "")));
        if (r.author.nr === me.nr && s.role !== "view" && kann.includes("bearbeiten")) {
          rr.appendChild(document.createTextNode(" "));
          knopf(rr, tr("Bearbeiten"), async () => { const t = await askText(tr("Antwort bearbeiten"), kurz(c.text), r.text); if (t && t !== r.text) await aendern(s, r, { text: t }); });
        }
        li.appendChild(rr);
      }
      const acts = el("div", "cmt-acts");
      if (vs && c.status === "offen" && schrieb(s)) {
        knopf(acts, tr("Annehmen"), () => entscheiden([c], true), "ja");
        knopf(acts, tr("Ablehnen"), () => entscheiden([c], false), "danger");
      }
      if (s.role !== "view") {
        knopf(acts, tr("Antworten"), async () => { const t = await askText(tr("Antwort"), kurz(c.text || c.neu || c.alt || ""), ""); if (t) { await api("POST", `/shares/${s.sid}/comments`, { path: c.path, from: c.from, to: c.to, text: t, parent: c.id }).catch((er) => toast(er.message, "err")); loadComments(); } });
        if (meins && kann.includes("bearbeiten") && (!vs || c.status === "offen")) knopf(acts, tr("Bearbeiten"), async () => {
          if (!vs) { const t = await askText(tr("Kommentar bearbeiten"), "", c.text); if (t && t !== c.text) await aendern(s, c, { text: t }); return; }
          const r = await frageVorschlag(tr("Vorschlag bearbeiten"), c.alt, c.neu, c.text);
          if (r) await aendern(s, c, r);
        });
        if (verloren(c) && neuerServer && (meins || schrieb(s))) knopf(acts, tr("Stelle neu setzen"), async () => {
          if (view.state.selection.main.empty) { toast(tr("Markiere zuerst im Text die Stelle, zu der der Kommentar gehört, und klicke dann nochmals hier")); return; }
          const x = merken();
          try { await senden(s, x, {}, `/comments/${c.id}`); loadComments(); } catch (e) { toast(e.message, "err"); } finally { stellen.delete(x); }
        }).title = tr("Text markieren, dann hier klicken");
      }
      if (schrieb(s) || meins) {
        if (!vs) knopf(acts, c.resolved ? tr("Wieder öffnen") : tr("Erledigt"), () => aendern(s, c, { resolved: !c.resolved }));
        if (!vs || c.status !== "offen" || meins) knopf(acts, vs && c.status === "offen" ? tr("Zurückziehen") : tr("Löschen"), () => aendern(s, c, { delete: true }), "danger");
      }
      li.appendChild(acts);
      li.onclick = () => { activeComment = c.id; renderComments(comments); if (verloren(c)) return; const len = view.state.doc.length; view.dispatch({ selection: { anchor: Math.min(len, c.from), head: Math.min(len, c.to) }, scrollIntoView: true }); view.focus(); };
      cmtList.appendChild(li);
    }
    cmtList.scrollTop = oben;
  }
  view.dom.addEventListener("click", (e) => {
    const m = e.target.closest && e.target.closest("[data-cmt]");
    if (!m || !session) return;
    activeComment = +m.dataset.cmt; renderComments(comments);
    const li = cmtList.querySelector(".cmt.on"); if (li) li.scrollIntoView({ block: "nearest" });
  });

  return {
    api, openPanel, closePanel, openShareDialog,
    get session() { return session; }, get counts() { return counts; }, get me() { return me; },
    get panelOpen() { return !panel.hidden; }, get tab() { return tab; },
    onCounts: (f) => listeners.add(f), onPanel: (f) => openHooks.add(f),
    openChatWith: (f) => { chatWith = f; panel.hidden = false; render(); for (const g of openHooks) g(true); },
  };
}
