/* Steuerung vom TexRay-Server (ab 0.15): Ankündigungen, Mindestversion, Feature-Schalter, Tester-Kanal
   und die anonyme Fehlerstatistik. Die Daten kommen mit der Antwort auf GET /api/install/<id>,
   die die App ohnehin bei jedem Start abfragt (registerInstall in main.js). */

const STATS_API = "https://texray.org/api/stats";

/* Versionen vergleichen: 0.14.1-pre.2 < 0.14.1 < 0.14.2 */
export function cmpVer(a, b) {
  const p = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-pre\.(\d+))?/.exec(v || ""); return m ? [+m[1], +m[2], +m[3], m[4] ? +m[4] : 1e6] : null; };
  const x = p(a), y = p(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

/* LaTeX-Fehlermeldung → Fehlerart ohne Inhalte (Dateinamen, Befehle in Anführungszeichen, Zahlen entfernt) */
export function fehlerArt(msg) {
  return String(msg || "")
    .split("\n")[0]
    .replace(/`[^']*'|"[^"]*"|«[^»]*»|‘[^’]*’/g, "…")
    .replace(/\\[A-Za-z@]+/g, "\\…")
    .replace(/\d+(\.\d+)?/g, "#")
    .replace(/[^\w .,:;!?'`$\\\-()…#/=+*[\]{}@&%^~|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function initSteuerung(ctx) {
  const { store, tr, getLang, renderNotes } = ctx;
  const $ = (id) => document.getElementById(id);
  let info = store.get("serverInfo", null); // zuletzt bekannte Antwort (nur Schalter und Ankündigungen werden offline verwendet)

  /* ---------------- Schalter ---------------- */
  function feature(name, standard = true) {
    const s = info && info.steuerung && info.steuerung.schalter;
    return s && typeof s[name] === "boolean" ? s[name] : standard;
  }
  function applySwitches() {
    for (const name of ["teilen", "feedback", "fehlerbericht", "statistik", "paletten", "livevorschau"])
      document.body.classList.toggle("ft-off-" + name, !feature(name));
  }

  /* ---------------- Ankündigungen ---------------- */
  const noticeText = (n) => (getLang() === "de" ? n.text : n.text_en || n.text) || "";
  function renderNotice(box, n) {
    box.replaceChildren();
    const t = document.createElement("div");
    t.className = "nb-notes";
    renderNotes(t, noticeText(n));
    box.appendChild(t);
    if (n.link && /^https:\/\/texray\.org\//.test(n.link)) {
      const a = document.createElement("a");
      a.href = "#"; a.className = "nb-link"; a.textContent = tr("Mehr erfahren");
      a.onclick = (e) => { e.preventDefault(); ctx.openUrl(n.link); };
      box.appendChild(a);
    }
  }
  const notices = () => (info && info.steuerung && info.steuerung.ankuendigungen) || [];
  function showNotices() {
    const seen = store.get("noticesSeen", []);
    const n = notices().find((x) => !seen.includes(x.id));
    const bar = $("notice-banner");
    if (!bar) return;
    if (!n) { bar.hidden = true; return; }
    bar.classList.toggle("warn", n.art === "warnung");
    renderNotice($("nb-text"), n);
    $("nb-close").onclick = () => {
      const s = store.get("noticesSeen", []);
      if (!s.includes(n.id)) s.push(n.id);
      store.set("noticesSeen", s.slice(-200));
      showNotices(); // die nächste, falls es mehrere gibt
    };
    bar.hidden = false;
  }

  /* ---------------- Mindestversion ---------------- */
  function checkMinVersion(mv, version) {
    const dlg = $("force-update");
    if (!dlg || !mv || !mv.version || !version || cmpVer(version, mv.version) >= 0) return false;
    const text = (getLang() === "de" ? mv.text : mv.text_en || mv.text) || "";
    $("fu-text").textContent = text || tr("Diese Version von TexRay wird nicht mehr unterstützt. Bitte aktualisiere auf die neueste Version – deine Dokumente bleiben erhalten.");
    $("fu-ver").textContent = tr("Du hast {0}, nötig ist mindestens {1}.", version, mv.version);
    $("fu-status").textContent = "";
    dlg.hidden = false;
    $("fu-update").onclick = () => ctx.forceUpdate($("fu-status"), $("fu-update"));
    $("fu-web").onclick = () => ctx.openDownloadPage();
    return true;
  }

  /* ---------------- Tester ---------------- */
  const istTester = () => !!((info && info.tester) || store.get("preAuto", false));
  function syncTesterBox() {
    const cb = $("set-pre-auto"), note = $("pre-auto-note");
    if (!cb) return;
    const vomTeam = !!(info && info.tester_admin);
    cb.checked = vomTeam || store.get("preAuto", false);
    cb.disabled = vomTeam;
    if (note) note.hidden = !vomTeam;
  }
  $("set-pre-auto")?.addEventListener("change", (e) => {
    const an = e.target.checked;
    store.set("preAuto", an);
    if (info) info.tester = an || !!info.tester_admin;
    const id = store.get("installId", null);
    if (id) fetch(ctx.installApi + "/" + encodeURIComponent(id) + "/tester", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ an }) }).catch(() => {});
    if (an) ctx.checkPre();
  });

  /* ---------------- Anonyme Fehlerstatistik ---------------- */
  const statsOn = () => store.get("statsOn", true) && feature("statistik");
  const heute = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const leer = (tag) => ({ tag, sitzungen: 0, kompiliert: 0, fehlgeschlagen: 0, dauer: {}, fehler: {} });
  function statsPaket() { const p = store.get("statsPending", null); return p && p.tag ? p : leer(heute()); }
  function countCompile({ ms, ok, log }) {
    if (!statsOn()) return;
    const p = statsPaket();
    p.kompiliert++;
    if (!ok) p.fehlgeschlagen++;
    const k = ms < 2000 ? "<2s" : ms < 5000 ? "2-5s" : ms < 15000 ? "5-15s" : ">15s";
    p.dauer[k] = (p.dauer[k] || 0) + 1;
    const arten = new Set();
    for (const m of String(log || "").matchAll(/^error: (?:[^\n]*?\.tex:\d+: )?(.*)$/gm)) {
      const a = fehlerArt(m[1]);
      if (a && !/^(halted on potentially-recoverable error|the (TeX|XeTeX) engine had an|something bad happened inside)/i.test(a)) arten.add(a);
    }
    for (const a of arten) if (a in p.fehler || Object.keys(p.fehler).length < 30) p.fehler[a] = (p.fehler[a] || 0) + 1;
    store.set("statsPending", p);
  }
  /* Einmal pro Tag senden: Pakete von früheren Tagen gehen beim nächsten Start (oder nach 30 Minuten) raus */
  async function flushStats(version, force) {
    const p = store.get("statsPending", null);
    if (!p || !p.tag) return;
    if (!statsOn()) { store.set("statsPending", null); return; }
    if (p.tag === heute() && !force) return;
    if (!p.kompiliert && !p.sitzungen) { store.set("statsPending", null); return; }
    try {
      const r = await fetch(STATS_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version, ...p }) });
      if (r.ok || r.status === 400) store.set("statsPending", null); // 400: ungültig, nicht ewig wiederholen
    } catch {}
  }
  function countSession() {
    if (!statsOn()) return;
    const p = statsPaket();
    p.sitzungen++;
    store.set("statsPending", p);
  }
  const statsBox = $("set-stats");
  if (statsBox) {
    statsBox.checked = store.get("statsOn", true);
    statsBox.addEventListener("change", () => { store.set("statsOn", statsBox.checked); if (!statsBox.checked) store.set("statsPending", null); });
  }

  /* ---------------- Antwort des Servers ---------------- */
  /* fresh = gerade vom Server; sonst aus dem Speicher (dann ohne Mindestversion) */
  function apply(d, fresh, version) {
    if (fresh && d) {
      info = { admin: d.admin || null, tester: !!d.tester, tester_admin: !!d.tester_admin, steuerung: d.steuerung || null, t: Date.now() };
      store.set("serverInfo", info);
    }
    applySwitches();
    ctx.setAdmin(!!(info && info.admin));
    syncTesterBox();
    showNotices();
    if (fresh && d && d.steuerung) checkMinVersion(d.steuerung.mindestversion, version);
  }
  // Alte Antwort aus dem Speicher sofort anwenden (Schalter, Ankündigungen), bevor der Server antwortet
  if (info) apply(null, false);

  // Statistik: alte Pakete jetzt senden, neue Sitzung zählen, nach 30 min nochmals prüfen
  ctx.version().then((v) => { if (!v) return; flushStats(v).then(countSession); setTimeout(() => flushStats(v), 30 * 60 * 1000); }).catch(() => {});

  return {
    apply, feature, istTester, countCompile, flushStats, renderNotice,
    getNotices: notices,
    get info() { return info; },
  };
}
