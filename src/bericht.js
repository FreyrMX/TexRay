/* Fehlerbericht mit einem Klick: Protokoll, (auf Wunsch) LaTeX-Quelltext und technische Fehlermeldungen
   ans TexRay-Team schicken. Der Dialog zeigt vorher genau, was mitgeht. */

export function initBericht(ctx) {
  const { tr, toast } = ctx;
  const $ = (id) => document.getElementById(id);
  const dlg = $("report");
  const kb = (s) => (s ? `(${Math.max(1, Math.round(s.length / 1024))} KB)` : "");
  let daten = { log: "", tex: "", js: "" };

  function inhalt() {
    const d = { msg: $("rp-msg").value.trim(), version: ctx.version() };
    if ($("rp-log").checked && daten.log) d.log = daten.log;
    if ($("rp-tex").checked && daten.tex) d.tex = daten.tex;
    if ($("rp-js").checked && daten.js) d.js = daten.js;
    return d;
  }
  function vorschau() {
    const d = inhalt();
    const teile = [tr("Version: {0}", d.version || "?"), tr("Installationsnummer: {0}", ctx.installNr() || "?")];
    if (d.msg) teile.push(tr("Beschreibung:") + "\n" + d.msg);
    if (d.log) teile.push(tr("Protokoll:") + "\n" + d.log);
    if (d.js) teile.push(tr("Technische Fehlermeldungen:") + "\n" + d.js);
    if (d.tex) teile.push(tr("LaTeX-Quelltext:") + "\n" + d.tex);
    $("rp-preview").textContent = teile.join("\n\n");
  }

  async function open(msg = "") {
    const lc = ctx.lastCompile();
    let tex = (lc && lc.tex) || "";
    if (!tex) try { tex = await ctx.getTex(); } catch {}
    daten = { log: ((lc && lc.log) || "").slice(-60000), tex: tex.slice(0, 300000), js: ctx.jsErrors().join("\n\n").slice(0, 10000) };
    $("rp-msg").value = msg;
    for (const k of ["log", "tex", "js"]) {
      const cb = $("rp-" + k);
      cb.disabled = !daten[k];
      if (!daten[k]) cb.checked = false;
      else if (k !== "tex") cb.checked = true;
      $(`rp-${k}-size`).textContent = daten[k] ? kb(daten[k]) : tr("(nichts vorhanden)");
    }
    $("rp-tex").checked = false; // Inhalt des Dokuments nur, wenn man es ausdrücklich ankreuzt
    vorschau();
    dlg.hidden = false;
    $("rp-msg").focus();
  }
  const close = () => { dlg.hidden = true; };

  for (const id of ["rp-msg", "rp-log", "rp-tex", "rp-js"]) $(id).addEventListener("input", vorschau);
  $("rp-cancel").addEventListener("click", close);
  dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
  $("rp-send").addEventListener("click", async () => {
    const d = inhalt();
    if (!d.msg && !d.log && !d.js) { $("rp-msg").focus(); return; }
    const btn = $("rp-send");
    btn.disabled = true;
    try {
      await ctx.social.api("POST", "/report", d);
      close();
      toast(tr("Danke! Der Bericht wurde gesendet."), "ok");
    } catch (e) { toast(e.message, "err"); }
    btn.disabled = false;
  });

  return { open };
}
