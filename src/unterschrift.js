/* Unterschrift zeichnen (Stift, Finger oder Maus) und als Bild ins Dokument einfügen.
 * Gespeichert wird sie als unterschrift.png im Ordner des Dokuments – so ist sie im selben Projekt wieder verwendbar. */
import { tr } from "./i18n.js";

const FARBEN = { blau: "#1c3f94", schwarz: "#1b1b1b" };

export function initUnterschrift({ store, invoke, imgBase, insert, docLang, docFont, author, preview }) {
  let dlg = null, cv = null, ctx = null, striche = [], aktiv = null, farbe = store.get("sigColor", "blau");
  const $ = (s) => dlg.querySelector(s);

  function bauen() {
    dlg = document.createElement("div");
    dlg.className = "modal sig-modal";
    dlg.hidden = true;
    dlg.innerHTML = `<div class="ds-dialog sig-dialog" role="dialog" aria-modal="true">
      <div class="ds-head"><div class="ds-title">${tr("Unterschrift")}</div><button class="ds-x" data-x title="${tr("Schliessen")}">×</button></div>
      <div class="ds-body">
        <div class="sig-alt" hidden><div class="sig-h">${tr("In diesem Projekt gespeichert – zum Einfügen anklicken")}</div><div class="sig-liste"></div></div>
        <div class="sig-h">${tr("Neue Unterschrift – mit Stift, Finger oder Maus")}</div>
        <div class="sig-flaeche"><canvas></canvas><div class="sig-linie"></div><div class="sig-leer">${tr("Hier unterschreiben")}</div></div>
        <div class="sig-werkzeug">
          <span class="sig-farben">${Object.entries(FARBEN).map(([k, c]) => `<button type="button" data-farbe="${k}" title="${tr(k === "blau" ? "Blau" : "Schwarz")}" style="--c:${c}"></button>`).join("")}</span>
          <button type="button" class="rbtn" id="sig-undo">${tr("Rückgängig")}</button>
          <button type="button" class="rbtn" id="sig-clear">${tr("Neu beginnen")}</button>
          <span class="sp"></span>
          <label class="sig-breite">${tr("Breite im Dokument")} <select id="sig-w"><option value="4">4 cm</option><option value="5">5 cm</option><option value="6">6 cm</option><option value="7">7 cm</option><option value="8">8 cm</option></select></label>
        </div>
        <label class="sig-chk"><input type="checkbox" id="sig-zeile"> ${tr("Linie mit Name, Ort und Datum darunter")}</label>
        <div class="sig-felder" hidden>
          <label>${tr("Name")}<input id="sig-name" maxlength="60"></label>
          <label>${tr("Ort")}<input id="sig-ort" maxlength="40"></label>
          <label>${tr("Datum")}<input id="sig-datum" maxlength="40"></label>
        </div>
      </div>
      <div class="kf-actions"><span class="sig-msg" id="sig-msg"></span><span class="sp"></span><button class="rbtn" data-x>${tr("Abbrechen")}</button><button class="primary" id="sig-ok" disabled>${tr("Einfügen")}</button></div>
    </div>`;
    document.body.appendChild(dlg);
    cv = $("canvas");
    ctx = cv.getContext("2d");
    dlg.querySelectorAll("[data-x]").forEach((b) => (b.onclick = zu));
    dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) zu(); });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.stopPropagation(); zu(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); rueck(); }
    });
    dlg.querySelectorAll("[data-farbe]").forEach((b) => (b.onclick = () => { farbe = b.dataset.farbe; store.set("sigColor", farbe); markFarbe(); zeichnen(); }));
    $("#sig-undo").onclick = rueck;
    $("#sig-clear").onclick = () => { striche = []; zeichnen(); };
    $("#sig-zeile").onchange = () => { $(".sig-felder").hidden = !$("#sig-zeile").checked; store.set("sigLine", $("#sig-zeile").checked); };
    $("#sig-w").onchange = () => store.set("sigWidth", $("#sig-w").value);
    $("#sig-ok").onclick = einfuegen;
    // Zeichnen: Pointer Events decken Stift (mit Druck), Finger und Maus ab
    cv.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      aktiv = { id: e.pointerId, pts: [punkt(e)] };
      striche.push(aktiv.pts);
      zeichnen();
    });
    cv.addEventListener("pointermove", (e) => {
      if (!aktiv || e.pointerId !== aktiv.id) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const x of evs.length ? evs : [e]) aktiv.pts.push(punkt(x));
      zeichnen();
    });
    const ende = (e) => { if (aktiv && e.pointerId === aktiv.id) aktiv = null; };
    cv.addEventListener("pointerup", ende);
    cv.addEventListener("pointercancel", ende);
    new ResizeObserver(() => groesse()).observe(cv);
  }
  function punkt(e) {
    const r = cv.getBoundingClientRect();
    // Druck: Stift liefert echte Werte, Maus/Finger 0.5 (oder 0) → gleichmässige Linie
    const p = e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5;
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, p };
  }
  function groesse() {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    if (!r.width) return;
    cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
    zeichnen();
  }
  /* Striche mit weichen Kurven, Strichstärke folgt dem Druck */
  function striche_malen(c, w, h, scale, dx = 0, dy = 0) {
    c.strokeStyle = c.fillStyle = FARBEN[farbe];
    c.lineCap = "round"; c.lineJoin = "round";
    const basis = 2.6 * scale;
    for (const pts of striche) {
      if (pts.length === 1) { c.beginPath(); c.arc(pts[0].x * w + dx, pts[0].y * h + dy, basis * 0.6, 0, Math.PI * 2); c.fill(); continue; }
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], m0 = i > 1 ? mid(pts[i - 2], a) : a, m1 = mid(a, b);
        c.lineWidth = basis * (0.55 + (a.p + b.p) * 0.6);
        c.beginPath();
        c.moveTo(m0.x * w + dx, m0.y * h + dy);
        c.quadraticCurveTo(a.x * w + dx, a.y * h + dy, m1.x * w + dx, m1.y * h + dy);
        c.stroke();
      }
    }
  }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: (a.p + b.p) / 2 });
  function zeichnen() {
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    striche_malen(ctx, cv.width, cv.height, window.devicePixelRatio || 1);
    $(".sig-leer").hidden = striche.length > 0;
    $("#sig-ok").disabled = !striche.length;
    markFarbe();
  }
  function markFarbe() { dlg.querySelectorAll("[data-farbe]").forEach((b) => b.classList.toggle("on", b.dataset.farbe === farbe)); }
  function rueck() { striche.pop(); zeichnen(); }

  /* Fertiges Bild: Unterschrift eng zugeschnitten, optional mit Linie und Name/Ort/Datum (in der Schrift des Dokuments) */
  function bild() {
    const W = cv.width, H = cv.height, scale = 1500 / W;
    // Grenzen der Unterschrift
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const pts of striche) for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    const rand = 0.025;
    x0 = Math.max(0, x0 - rand); y0 = Math.max(0, y0 - rand * 2); x1 = Math.min(1, x1 + rand); y1 = Math.min(1, y1 + rand * 2);
    const zeile = $("#sig-zeile").checked;
    const name = $("#sig-name").value.trim(), ort = $("#sig-ort").value.trim(), datum = $("#sig-datum").value.trim();
    const sw = Math.round((x1 - x0) * W * scale), sh = Math.round((y1 - y0) * H * scale);
    const breite = zeile ? Math.max(sw, 1200) : sw;
    const zeilen = zeile ? [name, [ort, datum].filter(Boolean).join(", ")].filter(Boolean) : [];
    // Schrift so gross wie normaler Text bei 5 cm Breite, aber höchstens so breit wie die Linie
    const mess = document.createElement("canvas").getContext("2d");
    let text = Math.round(breite * 0.062);
    mess.font = `${text}px ${docFont()}`;
    const breitest = Math.max(1, ...zeilen.map((z) => mess.measureText(z).width));
    if (breitest > breite) text = Math.floor(text * breite / breitest);
    const unten = zeile ? Math.round(text * (0.9 + 1.25 * zeilen.length)) : 0;
    const out = document.createElement("canvas");
    out.width = breite; out.height = sh + unten;
    const c = out.getContext("2d");
    striche_malen(c, W * scale, H * scale, (window.devicePixelRatio || 1) * scale, -x0 * W * scale, -y0 * H * scale);
    if (zeile) {
      const y = sh + Math.round(text * 0.3);
      c.fillStyle = "#222"; c.fillRect(0, y, breite, Math.max(2, Math.round(breite / 700)));
      c.font = `${text}px ${docFont()}`;
      c.textBaseline = "top";
      zeilen.forEach((z, i) => c.fillText(z, 0, y + text * (0.45 + 1.25 * i)));
    }
    return out.toDataURL("image/png");
  }
  /* Vektorgrafik: kleines PDF mit echten Kurven (scharf in jeder Grösse); Text in Times, Linie als Rechteck */
  function pdf() {
    const W = cv.width, H = cv.height, k = 400 / W; // ganze Zeichenfläche = 400 pt
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const pts of striche) for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    const rand = 0.025;
    x0 = Math.max(0, x0 - rand); y0 = Math.max(0, y0 - rand * 2); x1 = Math.min(1, x1 + rand); y1 = Math.min(1, y1 + rand * 2);
    const sw = (x1 - x0) * W * k, sh = (y1 - y0) * H * k;
    const zeile = $("#sig-zeile").checked;
    const zeilen = zeile ? [$("#sig-name").value.trim(), [$("#sig-ort").value.trim(), $("#sig-datum").value.trim()].filter(Boolean).join(", ")].filter(Boolean) : [];
    const breite = zeile ? Math.max(sw, 320) : sw;
    const mess = document.createElement("canvas").getContext("2d");
    let fs = breite * 0.062;
    mess.font = `100px "Times New Roman", Times, serif`;
    const breitest = Math.max(1, ...zeilen.map((z) => (mess.measureText(z).width / 100) * fs));
    if (breitest > breite) fs *= breite / breitest;
    const unten = zeile ? fs * (0.9 + 1.25 * zeilen.length) : 0;
    const Ht = sh + unten;
    const f = (n) => (+n.toFixed(2)).toString();
    const X = (q) => (q.x - x0) * W * k, Y = (q) => Ht - (q.y - y0) * H * k;
    const c = FARBEN[farbe], rgb = [1, 3, 5].map((i) => f(parseInt(c.slice(i, i + 2), 16) / 255)).join(" ");
    const ops = [`${rgb} RG ${rgb} rg 1 J 1 j`];
    const basis = 2.6 * (window.devicePixelRatio || 1) * k;
    for (const pts of striche) {
      if (pts.length === 1) { const r = basis * 0.6, cx = X(pts[0]), cy = Y(pts[0]), m = r * 0.5523; ops.push(`${f(cx + r)} ${f(cy)} m ${f(cx + r)} ${f(cy + m)} ${f(cx + m)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c ${f(cx - m)} ${f(cy + r)} ${f(cx - r)} ${f(cy + m)} ${f(cx - r)} ${f(cy)} c ${f(cx - r)} ${f(cy - m)} ${f(cx - m)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c ${f(cx + m)} ${f(cy - r)} ${f(cx + r)} ${f(cy - m)} ${f(cx + r)} ${f(cy)} c f`); continue; }
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], m0 = i > 1 ? mid(pts[i - 2], a) : a, m1 = mid(a, b);
        // quadratische Kurve (m0 → a → m1) als kubische für PDF
        const P0 = [X(m0), Y(m0)], Q = [X(a), Y(a)], P2 = [X(m1), Y(m1)];
        const C1 = [P0[0] + (2 / 3) * (Q[0] - P0[0]), P0[1] + (2 / 3) * (Q[1] - P0[1])], C2 = [P2[0] + (2 / 3) * (Q[0] - P2[0]), P2[1] + (2 / 3) * (Q[1] - P2[1])];
        ops.push(`${f(basis * (0.55 + (a.p + b.p) * 0.6))} w ${f(P0[0])} ${f(P0[1])} m ${f(C1[0])} ${f(C1[1])} ${f(C2[0])} ${f(C2[1])} ${f(P2[0])} ${f(P2[1])} c S`);
      }
    }
    if (zeile) {
      const y = Ht - sh - fs * 0.3;
      ops.push(`0.13 0.13 0.13 rg 0 ${f(y - Math.max(0.5, breite / 700))} ${f(breite)} ${f(Math.max(0.5, breite / 700))} re f`);
      const esc = (t) => t.replace(/[\\()]/g, (m) => "\\" + m).replace(/[^\x20-\xff]/g, "?");
      zeilen.forEach((z, i) => ops.push(`BT /F1 ${f(fs)} Tf 0 ${f(y - fs * (0.45 + 1.25 * i) - fs * 0.8)} Td (${esc(z)}) Tj ET`));
    }
    const content = ops.join("\n");
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(breite)} ${f(Ht)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>",
    ];
    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return "data:application/pdf;base64," + btoa(out);
  }
  async function einfuegen() {
    const vorschau = bild(), datei = pdf();
    $("#sig-ok").disabled = true;
    try {
      store.set("sigName", $("#sig-name").value.trim());
      store.set("sigOrt", $("#sig-ort").value.trim());
      let name = "unterschrift.pdf";
      if (invoke) name = (await invoke("import_image", { name, data: datei.split(",")[1], path: imgBase() })).name;
      else { window.__sigPdf = datei; }
      insert(name, datei, vorschau, $("#sig-w").value);
      zu();
    } catch (e) { $("#sig-msg").textContent = String(e); $("#sig-ok").disabled = false; }
  }
  async function alteLaden() {
    const box = $(".sig-alt"), liste = $(".sig-liste");
    liste.replaceChildren(); box.hidden = true;
    if (!invoke) return;
    let namen = [];
    try { namen = await invoke("list_images", { path: imgBase(), prefix: "unterschrift" }); } catch { return; }
    for (const n of namen) {
      try {
        const datei = await invoke("read_image", { path: imgBase(), name: n });
        const u = await preview(datei);
        const b = document.createElement("button");
        b.type = "button"; b.className = "sig-alt-b"; b.title = n;
        b.innerHTML = `<img src="${u}" alt="">`;
        b.onclick = () => { insert(n, datei, u, $("#sig-w").value); zu(); };
        liste.appendChild(b);
        box.hidden = false;
      } catch {}
    }
  }
  function zu() { dlg.hidden = true; }
  return {
    open() {
      if (!dlg) bauen();
      striche = []; aktiv = null;
      $("#sig-msg").textContent = "";
      $("#sig-w").value = store.get("sigWidth", "5");
      $("#sig-zeile").checked = store.get("sigLine", false);
      $(".sig-felder").hidden = !$("#sig-zeile").checked;
      $("#sig-name").value = store.get("sigName", "") || author();
      $("#sig-ort").value = store.get("sigOrt", "");
      $("#sig-datum").value = new Date().toLocaleDateString(docLang() === "en" ? "en-GB" : "de-CH", { day: "numeric", month: "long", year: "numeric" });
      dlg.hidden = false;
      groesse();
      zeichnen();
      alteLaden();
    },
  };
}
